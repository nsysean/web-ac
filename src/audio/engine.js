// engine.js — original WebAudio engine synthesis (no samples).
//
// Model: a four-stroke engine fires each cylinder once per two crank
// revolutions, so the firing frequency is
//
//     fFire = rpm / 60 * cylinders / 2          (Hz)
//
// Five oscillators sit on that firing frequency (sub-octave square, main saw,
// detuned octave saw, odd-order saw, and a profile-specific auxiliary partial
// — half-order triangle for cross-plane burble, square third for boxer rasp,
// etc.), amplitude-modulated at the firing rate for exhaust "putt"/burble,
// driven through a waveshaper into an RPM/throttle-tracking lowpass, an
// exhaust-resonance peak and a second upper formant peak. Filtered noise adds
// intake hiss (throttle/load driven), exhaust rumble, and — on forced
// induction — a boost rush. Turbo cars get a spooling whistle and a fluttering
// blow-off valve on lift; supercharged cars a belt-driven blower whine;
// hybrids an electric motor whine; the F1 V6 hybrid gets both turbo and MGU
// whine. Lift-off and gear shifts fire exhaust pops (routed past the gates so
// ignition cuts do not swallow them); the rev limiter and pit limiter are
// crisp fuel-cut gates scheduled ahead in audio-clock time. Every parameter
// is smoothed with setTargetAtTime so per-frame updates never zipper.
//
// API (CONTRACT.md + task spec):
//   new EngineAudio(opts?)            opts: { isOpponent, distance, volume }
//   start(carDef, opts?)              idempotent; call from a user gesture
//   update(rpm, throttle, load, distance?, pitLimiter?)
//   update({ rpm, throttle, load, distance, gear, pitLimiter })   (object form)
//   stop()                            idempotent, smooth click-free fade-out
//   setVolume(v)                      0..1 (subsystem trim; keep at 1.0)
//   setGear(gear)                     ignition cut + exhaust pop on change
//   setDistance(m)                    opponent attenuation + air lowpass
//   setPitLimiter(active)             pit-limiter stutter on/off
//
// carDef fields used: engine ('v12'|'v12turbo'|'v10'|'v8'|'v8turbo'|
// 'flat12'|'flat6'|'v6turbo'|'v6hybrid'|'i6'|'i4turbo'|'i4supercharged'|
// 'rotary'), redlineRpm, idleRpm (all optional, sensible defaults).
// Wankel aliases: 'wankel', 'rotary2' (2-rotor) plus 'rotary3'/'rotary4'
// for 3-/4-rotor voicings. Unknown strings in the same grammar (e.g.
// 'i6turbo') are parsed and voiced from the nearest archetype instead of
// silently becoming a V8.

import { getAudioContext, engineGain, masterGain } from './audioContext.js';

// ---------------------------------------------------------------- profiles

// Per-archetype character. `cutoff` is the lowpass ceiling at full song;
// `drive` feeds the waveshaper; `lope` is idle firing-rate AM depth
// (a cross-plane V8 burbles, a V12 barely ripples). `sub/main/octave/odd/aux`
// are the five oscillator mix weights; `oddRatio` / `auxRatio` / `auxWave`
// shape the upper partials; `formantRatio/Gain` add a profile-specific upper
// exhaust peak; `limiterHz` sets the rev-limiter stutter rate and
// `pitLimiterHz` the lower, deeper pit-limiter stutter.
// Firing frequency at 6000 rpm for reference: 4-cyl 200 Hz, 6-cyl
// 300 Hz, 8-cyl 400 Hz, 10-cyl 500 Hz, 12-cyl 600 Hz. Same cylinder
// count therefore shares pitch; layout/induction set the character:
// cross-plane V8 lopes, flat engines are wider/more detuned and metallic,
// an i6 is even-firing silk, turbos muffle the exhaust (lower cutoff) and
// lag, a supercharger whines in lock-step with rpm and never blows off.
const PROFILES = {
  v12: { // silky, dense, high-revving; gentle half-order, strong octave
    cylinders: 12, cutoff: 10200, drive: 1.5, lope: 0.08,
    sub: 0.26, main: 0.52, octave: 0.36, odd: 0.22, oddRatio: 1.5,
    aux: 0.16, auxRatio: 3, auxWave: 'sawtooth',
    intake: 0.055, rumble: 0.09, resonance: 1.6, resonanceGain: 3,
    formantRatio: 2.6, formantGain: 3,
    turbo: false, hybrid: false, supercharged: false,
    pop: 0.65, limiterHz: 20, pitLimiterHz: 9, detune: 3, whistleLevel: 0,
    redline: 8800, idle: 1000,
  },
  v12turbo: { // boosted V12: V12 silk with a mellow turbine edge and boost rush
    cylinders: 12, cutoff: 8800, drive: 1.65, lope: 0.07,
    sub: 0.30, main: 0.52, octave: 0.36, odd: 0.20, oddRatio: 1.5,
    aux: 0.14, auxRatio: 3, auxWave: 'sawtooth',
    intake: 0.10, rumble: 0.11, resonance: 1.45, resonanceGain: 3.5,
    formantRatio: 2.5, formantGain: 3.5,
    turbo: true, hybrid: false, supercharged: false,
    pop: 0.85, limiterHz: 21, pitLimiterHz: 9, detune: 3, whistleLevel: 0.016,
    spoolUp: 2.4, spoolDown: 1.2, redline: 8600, idle: 1000,
  },
  flat12: { // boxer-12: V12 pitch, wider/lower/rougher, metallic third
    cylinders: 12, cutoff: 7800, drive: 2.0, lope: 0.14,
    sub: 0.40, main: 0.54, octave: 0.26, odd: 0.24, oddRatio: 3,
    aux: 0.14, auxRatio: 1.5, auxWave: 'square',
    intake: 0.05, rumble: 0.20, resonance: 1.25, resonanceGain: 4.5,
    formantRatio: 3.0, formantGain: 5.5,
    turbo: false, hybrid: false, supercharged: false,
    pop: 0.85, limiterHz: 15, pitLimiterHz: 8, detune: 12, whistleLevel: 0,
    redline: 8000, idle: 1000,
  },
  v10: { // wailing, hard-edged: prominent fifth partial and 4th-order howl
    cylinders: 10, cutoff: 9200, drive: 1.8, lope: 0.13,
    sub: 0.28, main: 0.55, octave: 0.34, odd: 0.26, oddRatio: 2.5,
    aux: 0.15, auxRatio: 4, auxWave: 'sawtooth',
    intake: 0.07, rumble: 0.13, resonance: 1.5, resonanceGain: 4,
    formantRatio: 2.4, formantGain: 4.5,
    turbo: false, hybrid: false, supercharged: false,
    pop: 0.9, limiterHz: 19, pitLimiterHz: 10, detune: 5, whistleLevel: 0,
    redline: 9200, idle: 1100,
  },
  v8: { // cross-plane: deep uneven burble, half-order triangle, chunky limiter
    cylinders: 8, cutoff: 5600, drive: 2.55, lope: 0.46,
    sub: 0.56, main: 0.58, octave: 0.20, odd: 0.24, oddRatio: 1.5,
    aux: 0.16, auxRatio: 0.5, auxWave: 'triangle',
    intake: 0.04, rumble: 0.26, resonance: 1.1, resonanceGain: 5.5,
    formantRatio: 0.9, formantGain: 6,
    turbo: false, hybrid: false, supercharged: false,
    pop: 1.2, limiterHz: 13, pitLimiterHz: 8, detune: 7, whistleLevel: 0,
    redline: 8500, idle: 1100,
  },
  v8turbo: { // turbines muffle/smooth the burble; lag, surge + blow-off
    cylinders: 8, cutoff: 4800, drive: 2.25, lope: 0.32,
    sub: 0.58, main: 0.55, octave: 0.20, odd: 0.20, oddRatio: 1.5,
    aux: 0.12, auxRatio: 2.0, auxWave: 'triangle',
    intake: 0.085, rumble: 0.25, resonance: 1.05, resonanceGain: 5,
    formantRatio: 1.6, formantGain: 3,
    turbo: true, hybrid: false, supercharged: false,
    pop: 1.0, limiterHz: 14, pitLimiterHz: 8, detune: 6, whistleLevel: 0.018,
    spoolUp: 1.9, spoolDown: 0.85, redline: 7600, idle: 950,
  },
  flat6: { // boxer-6: metallic fifth + square third, wide detune
    cylinders: 6, cutoff: 7600, drive: 1.95, lope: 0.20,
    sub: 0.38, main: 0.56, octave: 0.28, odd: 0.30, oddRatio: 2.5,
    aux: 0.12, auxRatio: 1.5, auxWave: 'square',
    intake: 0.08, rumble: 0.16, resonance: 1.35, resonanceGain: 4.5,
    formantRatio: 3.1, formantGain: 5.5,
    turbo: false, hybrid: false, supercharged: false,
    pop: 1.0, limiterHz: 16, pitLimiterHz: 10, detune: 10, whistleLevel: 0,
    redline: 9000, idle: 1300,
  },
  v6turbo: { // twin-turbo V6: smooth-ish core, strong sub, boost whoosh
    cylinders: 6, cutoff: 5200, drive: 2.15, lope: 0.20,
    sub: 0.46, main: 0.55, octave: 0.24, odd: 0.20, oddRatio: 2.5,
    aux: 0.10, auxRatio: 3.0, auxWave: 'triangle',
    intake: 0.09, rumble: 0.19, resonance: 1.15, resonanceGain: 4.5,
    formantRatio: 2.2, formantGain: 4,
    turbo: true, hybrid: false, supercharged: false,
    pop: 0.9, limiterHz: 15, pitLimiterHz: 9, detune: 5, whistleLevel: 0.020,
    spoolUp: 2.2, spoolDown: 1.0, redline: 7400, idle: 950,
  },
  v6hybrid: { // F1 V6 turbo hybrid: high-revving, electric MGU whine + turbo
    cylinders: 6, cutoff: 8600, drive: 1.7, lope: 0.10,
    sub: 0.30, main: 0.54, octave: 0.34, odd: 0.20, oddRatio: 3.0,
    aux: 0.10, auxRatio: 2.0, auxWave: 'triangle',
    intake: 0.10, rumble: 0.10, resonance: 1.45, resonanceGain: 4,
    formantRatio: 2.8, formantGain: 4.5,
    turbo: true, hybrid: true, supercharged: false,
    pop: 0.55, limiterHz: 24, pitLimiterHz: 11, detune: 4, whistleLevel: 0.016,
    spoolUp: 3.2, spoolDown: 1.6, redline: 15000, idle: 4000,
  },
  i6: { // straight-six: even firing, silky, low lope, soft triple partial
    cylinders: 6, cutoff: 7000, drive: 1.85, lope: 0.11,
    sub: 0.38, main: 0.58, octave: 0.26, odd: 0.16, oddRatio: 1.5,
    aux: 0.10, auxRatio: 3.0, auxWave: 'triangle',
    intake: 0.055, rumble: 0.13, resonance: 1.3, resonanceGain: 3.5,
    formantRatio: 2.0, formantGain: 2.5,
    turbo: false, hybrid: false, supercharged: false,
    pop: 0.65, limiterHz: 17, pitLimiterHz: 9, detune: 3, whistleLevel: 0,
    redline: 8000, idle: 900,
  },
  i4turbo: { // buzzy four, prominent spool whistle + flutter blow-off
    cylinders: 4, cutoff: 4700, drive: 2.25, lope: 0.30,
    sub: 0.48, main: 0.56, octave: 0.22, odd: 0.16, oddRatio: 3,
    aux: 0.08, auxRatio: 2.0, auxWave: 'square',
    intake: 0.10, rumble: 0.18, resonance: 1.0, resonanceGain: 4.5,
    formantRatio: 2.5, formantGain: 3.5,
    turbo: true, hybrid: false, supercharged: false,
    pop: 0.95, limiterHz: 15, pitLimiterHz: 9, detune: 5, whistleLevel: 0.024,
    spoolUp: 2.6, spoolDown: 1.1, redline: 7000, idle: 950,
  },
  i4supercharged: { // brighter than turbo four; rpm-locked blower whine
    cylinders: 4, cutoff: 5600, drive: 2.05, lope: 0.24,
    sub: 0.44, main: 0.56, octave: 0.26, odd: 0.20, oddRatio: 3,
    aux: 0.10, auxRatio: 4.0, auxWave: 'sawtooth',
    intake: 0.12, rumble: 0.14, resonance: 1.0, resonanceGain: 4,
    formantRatio: 3.2, formantGain: 4.5,
    turbo: false, hybrid: false, supercharged: true,
    pop: 0.8, limiterHz: 16, pitLimiterHz: 9, detune: 5, whistleLevel: 0.024,
    redline: 8200, idle: 950,
  },
  rotary: { // Wankel: brap-brap high-lope idle, metallic 9k scream, sharp partials
    // `cylinders: 4` makes fFire = rpm/60 * 2 (a 2-rotor fires twice per
    // eccentric-shaft rev). 3-/4-rotor aliases scale cylinders in resolveProfile.
    cylinders: 4, cutoff: 9800, drive: 2.35, lope: 0.60,
    sub: 0.48, main: 0.58, octave: 0.38, odd: 0.44, oddRatio: 3,
    aux: 0.26, auxRatio: 1.5, auxWave: 'square',
    intake: 0.115, rumble: 0.17, resonance: 1.3, resonanceGain: 5.5,
    formantRatio: 2.9, formantGain: 6,
    turbo: false, hybrid: false, supercharged: false,
    pop: 1.25, limiterHz: 19, pitLimiterHz: 10, detune: 14, whistleLevel: 0,
    redline: 9000, idle: 1000,
  },
};
const DEFAULT_PROFILE = PROFILES.v8;

// Spelling aliases -> canonical profile key (after normalisation:
// lower-case, separators stripped, e.g. 'Flat-12' -> 'flat12').
const PROFILE_ALIASES = {
  boxer12: 'flat12', boxer6: 'flat6',
  inline6: 'i6', straight6: 'i6',
  v6t: 'v6turbo', v8t: 'v8turbo', i4t: 'i4turbo',
  v12t: 'v12turbo', twinturbov12: 'v12turbo',
  i4sc: 'i4supercharged', supercharged4: 'i4supercharged',
  hybridv6: 'v6hybrid', v6h: 'v6hybrid',
  wankel: 'rotary', rotary2: 'rotary', rotary3: 'rotary', rotary4: 'rotary',
};

// ----------------------------------------------------------------- helpers

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finiteOr = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/** Resolve a carDef (or bare engine string / missing def) to a profile. */
export function resolveProfile(carDef) {
  let key = null;
  let cylinders = null;
  if (typeof carDef === 'string') {
    key = carDef;
  } else if (carDef && typeof carDef === 'object') {
    const eng = carDef.engine;
    if (typeof eng === 'string') key = eng;
    else if (eng && typeof eng === 'object') {
      key = eng.type || eng.kind || null;
      cylinders = eng.cylinders;
    }
    if (Number.isFinite(carDef.cylinders)) cylinders = carDef.cylinders;
  }
  const norm = key ? String(key).toLowerCase().replace(/[-_\s]/g, '') : null;
  let base = (norm && (PROFILES[norm] || PROFILES[PROFILE_ALIASES[norm]])) || null;
  if (!base && norm) {
    // Parse e.g. 'i6turbo' / 'v10supercharged' / 'flat4': nearest
    // archetype by layout, then re-voice cylinders + induction.
    const m = norm.match(/^(v|flat|boxer|i|inline|straight)(\d{1,2})(turbo|supercharged|sc|hybrid|t)?$/);
    if (m) {
      const layout = m[1];
      const cyl = clamp(parseInt(m[2], 10), 2, 16);
      const seed = layout === 'v' ? (cyl >= 12 ? 'v12' : cyl >= 10 ? 'v10' : cyl >= 8 ? 'v8' : 'v6turbo')
        : (layout === 'flat' || layout === 'boxer') ? (cyl >= 12 ? 'flat12' : 'flat6')
        : (cyl >= 6 ? 'i6' : 'i4turbo');
      base = { ...PROFILES[seed], cylinders: cyl,
        turbo: false, hybrid: false, supercharged: false, whistleLevel: 0 };
      if (m[3] === 'turbo' || m[3] === 't') {
        base.turbo = true; base.whistleLevel = 0.018;
        base.cutoff *= 0.85; base.lope *= 0.8; base.intake += 0.03;
      } else if (m[3] === 'supercharged' || m[3] === 'sc') {
        base.supercharged = true; base.whistleLevel = 0.022; base.intake += 0.04;
      } else if (m[3] === 'hybrid') {
        base.hybrid = true; base.whistleLevel = 0.012;
      }
    }
  }
  if (!base && norm && /^(rotary[234]?|wankel)$/.test(norm)) base = PROFILES.rotary;
  base = base || DEFAULT_PROFILE;
  // Wankel rotor count: every rotor contributes two firing pulses per
  // eccentric-shaft revolution, so cylinders = rotors * 2 in the 4-stroke
  // firing formula. 3-/4-rotor engines are smoother and more metallic.
  if (norm && /^(rotary[234]?|wankel)$/.test(norm)) {
    const rotors = norm === 'rotary3' ? 3 : norm === 'rotary4' ? 4 : 2;
    base = { ...base, cylinders: rotors * 2 };
    if (rotors > 2) {
      base.lope *= rotors === 3 ? 0.86 : 0.76;
      base.odd = Math.min(0.56, base.odd + 0.05 * (rotors - 2));
      base.aux = Math.min(0.40, base.aux + 0.04 * (rotors - 2));
      base.formantGain = Math.min(7.5, base.formantGain + 0.5 * (rotors - 2));
    }
  }
  const profile = { pop: 1, limiterHz: 16, pitLimiterHz: 9, detune: 5, whistleLevel: 0,
    spoolUp: 2.6, spoolDown: 1.1, supercharged: false, turbo: false, hybrid: false,
    aux: 0, auxRatio: 3, auxWave: 'triangle', formantRatio: 2.4, formantGain: 3, ...base };
  if (Number.isFinite(cylinders) && cylinders >= 2 && cylinders <= 16) {
    profile.cylinders = Math.round(cylinders);
  }
  if (!Number.isFinite(profile.cylinders)) profile.cylinders = 8;
  profile.cylinders = clamp(Math.round(profile.cylinders), 2, 16);
  const idle = finiteOr(carDef?.idleRpm, base.idle);
  profile.idle = Number.isFinite(idle) && idle > 0 ? idle : 1000;
  let redline = finiteOr(carDef?.redlineRpm, base.redline);
  if (!Number.isFinite(redline) || redline <= profile.idle) redline = profile.idle + 4000;
  profile.redline = redline;
  return profile;
}

// Shared white-noise buffer per context (intake / rumble / boost / pops reuse it).
const _noiseBuffers = new WeakMap();
function noiseBuffer(ctx) {
  let buf = _noiseBuffers.get(ctx);
  if (buf) return buf;
  const len = Math.floor(ctx.sampleRate * 2);
  buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Slightly pinkened white noise: less harsh through the intake bandpass.
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.35 + white * 0.65;
    data[i] = last * 0.9;
  }
  _noiseBuffers.set(ctx, buf);
  return buf;
}

// tanh-style soft-clip curve; `drive` baked in, dynamic push comes from
// the gain stage in front of the shaper.
function distortionCurve(drive) {
  const n = 1024;
  const curve = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(drive * x) / norm;
  }
  return curve;
}

// Fallback context if the shared audioContext module is unavailable or
// returns nothing (e.g. called before its own init). Module-level so
// several engines share one fallback instead of spawning contexts.
let _fallbackCtx = null;
let _fallbackMaster = null;
function acquireContext() {
  try {
    const ctx = getAudioContext();
    if (ctx) {
      let dest = null;
      try {
        // Engines belong on the engine bus (never straight onto master), so
        // the engine volume control is applied exactly once.
        const eg = engineGain();
        if (eg && (!eg.context || eg.context === ctx)) dest = eg;
        else {
          const mg = masterGain();
          if (mg && (!mg.context || mg.context === ctx)) dest = mg;
        }
      } catch { /* fall through to destination */ }
      return { ctx, dest: dest || ctx.destination };
    }
  } catch { /* fall through to own context */ }
  if (!_fallbackCtx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    _fallbackCtx = new AC();
    _fallbackMaster = _fallbackCtx.createGain();
    _fallbackMaster.gain.value = 0.8;
    _fallbackMaster.connect(_fallbackCtx.destination);
  }
  return { ctx: _fallbackCtx, dest: _fallbackMaster };
}

// ------------------------------------------------------------------- class

export class EngineAudio {
  /**
   * @param {object} [opts]
   * @param {boolean} [opts.isOpponent] quieter, distance-attenuated variant
   * @param {number}  [opts.distance]   metres from listener (opponents)
   * @param {number}  [opts.volume]     0..1
   */
  constructor(opts = {}) {
    this.isOpponent = !!opts.isOpponent;
    this.distance = finiteOr(opts.distance, 0);
    this.volume = clamp(finiteOr(opts.volume, 1), 0, 1);
    this.gear = 0;
    this.running = false;

    this._carDef = null;
    this._profile = DEFAULT_PROFILE;
    this._ctx = null;
    this._nodes = null;      // live node graph, null when stopped
    this._generation = 0;    // invalidates pending stop() cleanups

    // Last reported state, so update() before start() is not lost and
    // start() can seed oscillator frequencies at idle instead of 440 Hz.
    this._rpm = 0;
    this._throttle = 0;
    this._load = 0;
    this._prevThrottle = 0;
    this._spool = 0;         // turbo spool / supercharger drive 0..1
    this._lastUpdateAt = 0;  // performance.now() ms
    this._lastPopEventAt = -Infinity; // ctx time of last exhaust pop burst
    this._lastBovAt = -Infinity;      // ctx time of last blow-off
    this._lastLimiterPopAt = -Infinity;

    // Limiter fuel-cut gate state (rev limiter and pit limiter share one
    // output gate; the active pattern is scheduled ahead in ctx time).
    this._pitLimiter = false;
    this._limiterPhase = -1;
    this._gateMode = 'off';   // 'off' | 'rev' | 'pit'
    this._gateEngageAt = 0;
    this._gateNextAt = 0;
  }

  get isRunning() { return this.running; }
  get pitLimiterActive() { return this._pitLimiter; }

  /**
   * Build the graph and start sounding at idle. Idempotent: calling
   * again while running just adopts the new carDef/opts. Must be called
   * from (or after) a user gesture so the context can resume.
   */
  start(carDef, opts = {}) {
    if (opts && typeof opts === 'object') {
      if (opts.isOpponent !== undefined) this.isOpponent = !!opts.isOpponent;
      if (opts.distance !== undefined) this.distance = finiteOr(opts.distance, this.distance);
      if (opts.volume !== undefined) this.setVolume(opts.volume);
      if (opts.pitLimiter !== undefined) this._pitLimiter = !!opts.pitLimiter;
    }
    if (carDef !== undefined && carDef !== null) {
      this._carDef = carDef;
      this._profile = resolveProfile(carDef);
    }
    if (this.running && this._nodes) {
      // Already sounding: re-voice for the (possibly new) car in place.
      this._applyProfile();
      this._resume();
      this.update(this._rpm, this._throttle, this._load, this.distance);
      return this;
    }

    const acquired = acquireContext();
    if (!acquired) return this; // no WebAudio available; stay silent
    const { ctx, dest } = acquired;
    this._ctx = ctx;
    this._generation++;
    this._buildGraph(ctx, dest);
    this.running = true;
    this._resume();
    // Seed at idle (or last known rpm) so the first update() is a glide,
    // not a sweep from oscillator defaults.
    const seedRpm = this._rpm > 0 ? this._rpm : this._profile.idle;
    this._prevThrottle = this._throttle;
    this.update(seedRpm, this._throttle, this._load, this.distance);
    return this;
  }

  /**
   * Fade out and tear down. Idempotent; start() may be called again.
   * The output gain is held at its current automated value and ramped to
   * exact zero before any node is stopped or disconnected, so shutdown never
   * produces a DC step or click.
   */
  stop() {
    if (!this.running || !this._nodes) {
      this.running = false;
      this._nodes = null;
      return this;
    }
    const ctx = this._ctx;
    const nodes = this._nodes;
    const gen = ++this._generation;
    this.running = false;
    this._nodes = null;
    this._spool = 0;
    this._limiterPhase = -1;
    this._gateMode = 'off';
    this._gateEngageAt = 0;
    this._gateNextAt = 0;

    const now = ctx.currentTime;
    const fade = 0.1;
    try {
      const outGain = nodes.out.gain;
      if (typeof outGain.cancelAndHoldAtTime === 'function') outGain.cancelAndHoldAtTime(now);
      else {
        const v = outGain.value;
        outGain.cancelScheduledValues(now);
        outGain.setValueAtTime(v, now);
      }
      outGain.linearRampToValueAtTime(0, now + fade);
    } catch { /* node already gone */ }
    // Transient pops/blow-offs bypass `out`; fade their bus too so nothing
    // scheduled for the next few milliseconds survives the shutdown ramp.
    try {
      const popsGain = nodes.pops.gain;
      popsGain.cancelScheduledValues(now);
      popsGain.setValueAtTime(popsGain.value, now);
      popsGain.linearRampToValueAtTime(0, now + 0.04);
    } catch { /* node already gone */ }

    const teardown = () => {
      if (gen !== this._generation && this._nodes === nodes) return;
      for (const src of nodes.sources) {
        try { src.stop(); } catch { /* already stopped */ }
      }
      for (const node of nodes.all) {
        try { node.disconnect(); } catch { /* already disconnected */ }
      }
    };
    if (typeof setTimeout === 'function') setTimeout(teardown, (fade + 0.07) * 1000);
    else teardown();
    return this;
  }

  /** Alias matching common audio-object conventions. */
  dispose() { return this.stop(); }

  setVolume(v) {
    this.volume = clamp(finiteOr(v, this.volume), 0, 1);
    if (this.running) {
      this.update(this._rpm, this._throttle, this._load, this.distance);
    }
    return this;
  }

  setDistance(metres) {
    this.distance = Math.max(0, finiteOr(metres, this.distance));
    if (this.running) {
      this.update(this._rpm, this._throttle, this._load, this.distance);
    }
    return this;
  }

  /**
   * Enable/disable pit-limiter stutter. While active the engine note is
   * gated into short open bursts with deep fuel-cut gaps and soft backfire
   * crackles, independent of the rev limiter. Safe to call before start()
   * or every frame.
   */
  setPitLimiter(active) {
    const on = !!active;
    if (on === this._pitLimiter) return this;
    this._pitLimiter = on;
    if (this.running) this.update(this._rpm, this._throttle, this._load, this.distance);
    return this;
  }

  /** Alias for callers that spell it setPitLimit(). */
  setPitLimit(active) { return this.setPitLimiter(active); }

  /**
   * Note a gear change: crisp ignition cut plus exhaust pops when shifting
   * at speed. Safe to call every frame with the current gear — only actual
   * changes do anything.
   */
  setGear(gear) {
    const g = Math.round(finiteOr(gear, this.gear));
    if (g === this.gear) return this;
    const prev = this.gear;
    this.gear = g;
    if (!this.running || !this._nodes || g === 0 || prev === 0) return this;

    const ctx = this._ctx;
    const now = ctx.currentTime;
    const p = this._profile;
    const cut = this._nodes.shiftCut.gain;
    const rpmNorm = this._rpmNorm(this._rpm);
    const upshift = g > prev;
    const hardShift = rpmNorm > 0.4 && this._throttle > 0.3;
    const popShift = p.pop > 0 && (hardShift || (!upshift && rpmNorm > 0.35));
    const cutTo = hardShift ? 0.06 : 0.24;
    const hold = upshift ? 0.058 : 0.042;
    const edge = 0.006;

    // Ignition cut: quick ramp down, short flat hold, quick recovery.
    try {
      this._holdParam(cut, now);
      cut.linearRampToValueAtTime(cutTo, now + edge);
      cut.setValueAtTime(cutTo, now + edge + hold);
      cut.linearRampToValueAtTime(1, now + edge + hold + 0.05);
    } catch { /* ignore */ }

    if (popShift) {
      const t0 = now + edge + hold;
      const bite = hardShift ? 1 : 0.78;
      // Pops go to the post-gate `pops` bus, so the cut cannot mute them.
      this._pop(t0 + 0.004, (0.40 + rpmNorm * 0.54) * p.pop * bite);
      if (!upshift) {
        // Downshift overrun: bark, then a decaying burble cascade as the
        // over-rev settles. Strengths taper and spacing varies so repeats
        // overlap gently instead of stacking into a clip.
        this._pop(t0 + 0.075, (0.30 + rpmNorm * 0.46) * p.pop * bite);
        const extra = 2 + Math.round(rpmNorm * 2);
        let t = t0 + 0.118 + Math.random() * 0.02;
        for (let i = 0; i < extra; i++) {
          const decay = Math.pow(0.66, i + 1);
          const strength = (0.24 + rpmNorm * 0.4) * p.pop * bite * decay
            * (0.85 + Math.random() * 0.3);
          this._pop(t, strength, 0.75);
          t += 0.041 + Math.random() * 0.052;
        }
      } else if (rpmNorm > 0.7) {
        this._pop(t0 + 0.06, (0.3 + rpmNorm * 0.35) * p.pop);
      }
      this._lastPopEventAt = now;
    }
    return this;
  }

  /**
   * Per-frame update.
   * @param {number|object} rpm  crank rpm (<=0 means "at idle"), or an object
   *                             { rpm, throttle, load, distance, gear, pitLimiter }
   * @param {number} throttle    0..1 driver demand
   * @param {number} [load]      0..1 engine load (defaults to throttle)
   * @param {number} [distance]  metres from listener (opponents)
   * @param {boolean} [pitLimiter] optional pit-limiter override
   */
  update(rpm, throttle, load, distance, pitLimiter) {
    // Also accept update({ rpm, throttle, load, distance, gear, pitLimiter }).
    if (rpm && typeof rpm === 'object') {
      const o = rpm;
      distance = o.distance;
      load = o.load;
      throttle = o.throttle;
      if (o.pitLimiter !== undefined || o.pit !== undefined) {
        this._pitLimiter = !!(o.pitLimiter ?? o.pit);
      }
      rpm = o.rpm;
      if (o.gear !== undefined) this.setGear(o.gear);
    } else if (typeof pitLimiter === 'boolean') {
      this._pitLimiter = pitLimiter;
    }
    const p = this._profile;
    throttle = clamp(finiteOr(throttle, 0), 0, 1);
    load = clamp(finiteOr(load, throttle), 0, 1);
    rpm = finiteOr(rpm, 0);
    if (rpm <= 0) rpm = p.idle;
    rpm = clamp(rpm, p.idle * 0.5, p.redline * 1.12);
    if (distance !== undefined) {
      this.distance = Math.max(0, finiteOr(distance, this.distance));
    }

    const prevThrottle = this._prevThrottle;
    this._rpm = rpm;
    this._throttle = throttle;
    this._load = load;
    if (!this.running || !this._nodes) {
      this._prevThrottle = throttle;
      return this;
    }

    const ctx = this._ctx;
    const now = ctx.currentTime;
    const n = this._nodes;
    const rpmNorm = this._rpmNorm(rpm);
    const effort = clamp(throttle * 0.65 + load * 0.35, 0, 1);
    // Intake roar follows driver demand more than road load; exhaust body
    // follows load. Off-throttle overrun at revs adds a little exhaust bite.
    const intakeDrive = clamp(throttle * 0.8 + load * 0.2, 0, 1);
    const overrun = clamp((1 - throttle / 0.25), 0, 1) * clamp((rpmNorm - 0.35) / 0.5, 0, 1);

    // --- turbo spool integrates toward demand (fast up, slower down) --
    const wallNow = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const dt = clamp((wallNow - this._lastUpdateAt) / 1000, 0, 0.1);
    this._lastUpdateAt = wallNow;
    if (p.turbo || p.supercharged) {
      const target = clamp(effort * (0.3 + rpmNorm * 0.95), 0, 1);
      // Turbo lags (spoolUp/spoolDown); a belt-driven blower does not.
      const rate = p.supercharged ? 9
        : (target > this._spool ? p.spoolUp : p.spoolDown);
      this._spool += (target - this._spool) * (1 - Math.exp(-rate * dt));
    } else {
      this._spool = 0;
    }

    // --- rev limiter + pit limiter: crisp fuel-cut gate -----------------
    const onRev = rpm >= p.redline * 0.985 && throttle > 0.25;
    const gateMode = this._pitLimiter ? 'pit' : (onRev ? 'rev' : 'off');
    const gate = this._updateGate(now, gateMode, p, rpmNorm);

    // --- oscillator stack on the firing frequency ---------------------
    const fFire = (rpm / 60) * (p.cylinders / 2);
    // During a limiter cut the note sags slightly, like fuel cut.
    const sag = gate.cutting ? (gateMode === 'pit' ? 0.94 : 0.965) : 1;
    const tauF = 0.028; // fast enough to track a blip, no zipper
    this._smooth(n.oscSub.frequency, fFire * 0.5 * sag, tauF);
    this._smooth(n.oscMain.frequency, fFire * sag, tauF);
    this._smooth(n.oscOctave.frequency, fFire * 2 * sag, tauF);
    this._smooth(n.oscOdd.frequency, fFire * p.oddRatio * sag, tauF);
    this._smooth(n.oscAux.frequency, fFire * p.auxRatio * sag, tauF);
    // Firing-rate AM: deep burble at idle, smoothing out with revs.
    const lopeDepth = clamp(
      p.lope * (1 - rpmNorm * 0.72) * (1 - effort * 0.35) * (1 + overrun * 0.15),
      0, 0.85,
    );
    this._smooth(n.amLfo.frequency, fFire, tauF);
    this._smooth(n.amDepth.gain, lopeDepth, 0.06);
    this._smooth(n.am.gain, 1 - lopeDepth * 0.55, 0.06);
    // Idle unevenness: slow detune wobble that vanishes with revs.
    this._smooth(n.wobble.frequency, 5.2 + p.lope * 7, 0.2);
    this._smooth(n.wobbleDepth.gain, 14 * (1 - rpmNorm) + 2, 0.1);

    // Harmonic balance shifts with effort: sub dominates lugging, the
    // octave/odd/aux partials arrive as it screams.
    this._smooth(n.gainSub.gain, p.sub * (1.05 - rpmNorm * 0.35), 0.05);
    this._smooth(n.gainMain.gain, p.main * (0.9 + effort * 0.18), 0.05);
    this._smooth(n.gainOctave.gain, p.octave * (0.35 + rpmNorm * 0.85) * (0.5 + effort * 0.6), 0.05);
    this._smooth(n.gainOdd.gain, p.odd * (0.3 + rpmNorm * 0.9) * (0.4 + effort * 0.7), 0.05);
    this._smooth(n.gainAux.gain, p.aux * (0.25 + rpmNorm * 0.75) * (0.35 + effort * 0.75), 0.05);

    // --- drive + filtering ---------------------------------------------
    this._smooth(n.drive.gain, 0.72 + effort * 1.2 + rpmNorm * 0.35 + overrun * 0.12, 0.05);
    // Cutoff opens with revs and throttle: muffled off-throttle cruise,
    // wide open at full chat. Exponential-ish sweep feels right.
    const openness = clamp(0.12 + rpmNorm * 0.62 + effort * 0.38, 0, 1);
    const cutoff = 320 * Math.pow(p.cutoff / 320, openness);
    this._smooth(n.lowpass.frequency, cutoff, 0.055);
    this._smooth(n.lowpass.Q, 0.7 + effort * 1.6, 0.08);
    // Exhaust resonances track multiples of firing frequency.
    this._smooth(n.resonance.frequency, clamp(fFire * p.resonance, 90, 2600), tauF);
    this._smooth(n.resonance.gain, p.resonanceGain * (0.5 + effort * 0.7), 0.08);
    this._smooth(n.formant.frequency, clamp(fFire * p.formantRatio, 140, 5200), tauF);
    this._smooth(n.formant.gain, p.formantGain * (0.45 + effort * 0.75), 0.08);

    // --- intake hiss + exhaust rumble ----------------------------------
    this._smooth(n.intakeFilter.frequency, 480 + rpmNorm * 2700 + intakeDrive * 1100, 0.06);
    this._smooth(n.intakeGain.gain,
      p.intake * Math.pow(intakeDrive, 1.3) * (0.28 + rpmNorm * 0.95), 0.06);
    this._smooth(n.rumbleFilter.frequency, 150 + rpmNorm * 720 + effort * 260, 0.06);
    this._smooth(n.rumbleGain.gain,
      p.rumble * (0.32 + effort * 0.78) * (0.5 + rpmNorm * 0.62) * (1 + overrun * 0.15), 0.06);

    // --- forced induction: boost rush, turbo/blower whistle, MGU whine --
    const boostLevel = (p.turbo || p.supercharged) ? this._spool : 0;
    this._smooth(n.boostFilter.frequency, 1100 + boostLevel * 2600 + rpmNorm * 900, 0.06);
    this._smooth(n.boostGain.gain,
      (p.turbo ? 0.115 : 0.075) * boostLevel * boostLevel * (0.35 + effort * 0.65), 0.06);

    if (p.turbo) {
      this._smooth(n.whistle.frequency, 1050 + boostLevel * 5600 + rpmNorm * 750, 0.05);
      this._smooth(n.whistleGain.gain,
        p.whistleLevel * 1.6 * Math.pow(boostLevel, 1.8) * (0.35 + effort * 0.65), 0.05);
    } else if (p.supercharged) {
      // Blower whine is geared to the crank: pitch tracks rpm directly,
      // loudness follows throttle; no spool lag, no blow-off.
      this._smooth(n.whistle.frequency, clamp(rpm * 0.85, 500, 7800), tauF);
      this._smooth(n.whistleGain.gain,
        p.whistleLevel * 1.5 * boostLevel * (0.35 + rpmNorm * 0.65), 0.04);
    } else {
      this._smooth(n.whistleGain.gain, 0, 0.05);
    }
    if (p.hybrid) {
      // Motor whine rides a high multiple of crank speed (separate from the
      // turbo whistle so the V6 hybrid can sound both at once).
      this._smooth(n.motor.frequency, clamp((rpm / 60) * 14, 380, 9500), tauF);
      this._smooth(n.motorGain.gain,
        p.whistleLevel * 1.9 * (0.28 + effort * 0.72) * (0.25 + rpmNorm * 0.75), 0.06);
    } else {
      this._smooth(n.motorGain.gain, 0, 0.06);
    }

    // --- output level: volume, effort, distance ------------------------
    const dist = this.isOpponent ? this.distance : Math.min(this.distance, 4);
    const attenuation = 1 / (1 + Math.pow(dist / 13, 1.55));
    const base = this.isOpponent ? 0.40 : 0.58;
    const level = this.volume * base * attenuation * (0.38 + effort * 0.62);
    this._smooth(n.out.gain, level, 0.045);
    // Air absorption: distant cars lose their top end first.
    const airCutoff = clamp(17500 / (1 + dist / 16), 650, 17500);
    this._smooth(n.air.frequency, airCutoff, 0.08);

    // --- lift-off: exhaust pops + turbo blow-off flutter ---------------
    const lifted = prevThrottle > 0.55 && throttle < 0.18;
    const hardLift = lifted && rpmNorm > 0.65;
    const popGapMin = hardLift ? 0.3 : 0.4;
    if (lifted && rpm > p.idle + 1500 && p.pop > 0
      && now - this._lastPopEventAt > popGapMin) {
      this._lastPopEventAt = now;
      if (hardLift) {
        // High-throttle lift above ~65% of redline: richer multi-pop burble
        // cascade. A firm initial crack is followed by clustered decaying
        // pops spread over ~0.4-0.7 s; each envelope is smoothed in _pop()
        // and strengths taper so overlapping pops never clip or click.
        const count = 5 + Math.round(rpmNorm * 4 + Math.random() * 2.5);
        let t = now + 0.02;
        for (let i = 0; i < count; i++) {
          const taper = Math.pow(1 - i / (count + 0.6), 0.85);
          const strength = (0.27 + rpmNorm * 0.46) * p.pop * taper
            * (0.82 + Math.random() * 0.36);
          this._pop(t, strength, i % 3 === 0 ? 0.72 : 0.95);
          t += 0.034 + Math.random() * 0.062 + (i % 2 ? 0.014 : 0);
        }
      } else {
        const count = 2 + Math.round(rpmNorm * 3 + Math.random() * 1.5);
        for (let i = 0; i < count; i++) {
          const t = now + 0.02 + i * (0.05 + Math.random() * 0.065);
          this._pop(t, (0.42 + rpmNorm * 0.72) * p.pop * (1 - i / (count + 1)));
        }
      }
    }
    const closed = prevThrottle - throttle;
    const bovLift = (lifted || (closed > 0.3 && throttle < 0.4 && prevThrottle > 0.45))
      && rpm > p.idle + 900 && now - this._lastBovAt > 0.32;
    if (p.turbo && bovLift && this._spool > 0.22) {
      this._lastBovAt = now;
      this._blowOff(now + 0.012, this._spool);
      this._spool *= 0.55; // diverter vents the boost on lift
    }
    this._prevThrottle = throttle;
    return this;
  }

  // -------------------------------------------------------------- internal

  _rpmNorm(rpm) {
    const p = this._profile;
    return clamp((rpm - p.idle) / Math.max(1, p.redline - p.idle), 0, 1);
  }

  _resume() {
    const ctx = this._ctx;
    if (ctx && ctx.state === 'suspended') {
      try {
        const r = ctx.resume();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      } catch { /* will retry on next start/update from a gesture */ }
    }
  }

  _smooth(param, value, tau) {
    if (!param || !Number.isFinite(value)) return;
    try {
      param.setTargetAtTime(value, this._ctx.currentTime, tau);
    } catch { /* param gone during teardown */ }
  }

  /** Hold an automated AudioParam at its current value and cancel what follows. */
  _holdParam(param, now) {
    if (!param) return;
    try {
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
        return;
      }
    } catch { /* fall through to manual hold */ }
    try {
      const v = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(v, now);
    } catch { /* param gone */ }
  }

  /**
   * Drive the shared fuel-cut gate. Schedules crisp open/cut cycles ~0.1 s
   * ahead in audio-clock time so the stutter stays tight even on slow frames.
   * Returns { cutting } for the current instant (used for pitch sag).
   */
  _updateGate(now, mode, p, rpmNorm) {
    const n = this._nodes;
    if (!n) return { cutting: false };
    const g = n.limiter.gain;
    const edge = 0.0025;

    if (mode === 'off') {
      if (this._gateMode !== 'off') {
        this._holdParam(g, now);
        this._smooth(g, 1, 0.012);
        this._gateMode = 'off';
        this._gateEngageAt = 0;
        this._gateNextAt = 0;
        this._limiterPhase = -1;
      }
      return { cutting: false };
    }

    const pit = mode === 'pit';
    if (this._gateMode !== mode) {
      // Engage (or change pattern): hold current value, ramp to open, then
      // start scheduling cycles from the top of that open phase.
      this._holdParam(g, now);
      try {
        g.linearRampToValueAtTime(1, now + edge);
      } catch { /* ignore */ }
      this._gateMode = mode;
      this._gateEngageAt = now + edge;
      this._gateNextAt = now + edge;
    } else if (this._gateNextAt < now - 0.025) {
      // Frame stall / tab throttled: re-anchor instead of bursting old cycles.
      this._holdParam(g, now);
      try { g.linearRampToValueAtTime(1, now + edge); } catch { /* ignore */ }
      this._gateEngageAt = now + edge;
      this._gateNextAt = now + edge;
    }

    const hz = Math.max(4, pit ? (p.pitLimiterHz || 9) : p.limiterHz);
    const period = 1 / hz;
    const openFrac = pit ? 0.34 : 0.55;
    const cutGain = pit ? 0.06 : 0.09;
    const openDur = Math.max(0.01, period * openFrac - edge);
    const cutDur = Math.max(0.012, period * (1 - openFrac) - edge);
    // Cycle: ramp up [0..edge] -> open flat [edge..edge+openDur] ->
    // ramp down [edge+openDur..2edge+openDur] -> cut flat [-cutDur] .
    const cycleLen = openDur + cutDur + 2 * edge;

    try {
      let guard = 0;
      while (this._gateNextAt < now + 0.11 && guard++ < 8) {
        const s = this._gateNextAt; // value is 1 here (open)
        g.setValueAtTime(1, s);
        g.setValueAtTime(1, s + openDur);
        g.linearRampToValueAtTime(cutGain, s + openDur + edge);
        g.setValueAtTime(cutGain, s + openDur + edge + cutDur);
        g.linearRampToValueAtTime(1, s + cycleLen);

        // Exhaust crackle as fuel-cut trims the cylinders (post-gate bus).
        const cutAt = s + openDur + edge;
        const popChance = pit ? 0.45 : 0.6;
        if (cutAt > now - 0.003 && cutAt - this._lastLimiterPopAt > 0.11
          && Math.random() < popChance) {
          this._lastLimiterPopAt = cutAt;
          this._pop(cutAt + 0.004, (0.28 + rpmNorm * 0.3) * p.pop * (pit ? 0.55 : 0.85));
        }
        this._gateNextAt = s + cycleLen;
      }
    } catch { /* ignore */ }

    // Phase within the current cycle for pitch sag / limiter flag.
    const since = now - this._gateEngageAt;
    let cutting = false;
    if (since >= 0) {
      const phase = since % cycleLen;
      // Cut (including ramps) covers the part of the cycle after openDur.
      cutting = phase >= openDur && phase < cycleLen - edge * 0.5;
      this._limiterPhase = cutting ? 1 : 0;
    } else {
      this._limiterPhase = 0;
    }
    return { cutting };
  }

  _buildGraph(ctx, dest) {
    const p = this._profile;
    const all = [];
    const sources = [];
    const track = (node, isSource = false) => {
      all.push(node);
      if (isSource) sources.push(node);
      return node;
    };
    const gain = (v) => { const g = track(ctx.createGain()); g.gain.value = v; return g; };
    const osc = (type, freq) => {
      const o = track(ctx.createOscillator(), true);
      o.type = type;
      o.frequency.value = freq;
      return o;
    };

    const fIdle = (p.idle / 60) * (p.cylinders / 2);

    // Oscillator stack -> per-osc gains -> mix.
    const oscSub = osc('square', fIdle * 0.5);
    const oscMain = osc('sawtooth', fIdle);
    const oscOctave = osc('sawtooth', fIdle * 2);
    oscOctave.detune.value = p.detune; // chorus width: flat > vee > inline
    const oscOdd = osc('sawtooth', fIdle * p.oddRatio);
    oscOdd.detune.value = -p.detune * 0.8;
    const oscAux = osc(p.auxWave || 'triangle', fIdle * (p.auxRatio || 3));
    oscAux.detune.value = p.detune * 0.6;
    const gainSub = gain(p.sub);
    const gainMain = gain(p.main);
    const gainOctave = gain(p.octave * 0.4);
    const gainOdd = gain(p.odd * 0.35);
    const gainAux = gain(p.aux || 0);
    const mix = gain(0.56); // headroom: five oscs sum well under clipping
    oscSub.connect(gainSub).connect(mix);
    oscMain.connect(gainMain).connect(mix);
    oscOctave.connect(gainOctave).connect(mix);
    oscOdd.connect(gainOdd).connect(mix);
    oscAux.connect(gainAux).connect(mix);

    // Firing-rate AM (burble) + slow detune wobble (idle unevenness).
    const am = gain(1 - p.lope * 0.55);
    const amLfo = osc('sine', fIdle);
    const amDepth = gain(p.lope);
    amLfo.connect(amDepth).connect(am.gain);
    mix.connect(am);
    const wobble = osc('sine', 5.2 + p.lope * 7);
    const wobbleDepth = gain(12);
    wobble.connect(wobbleDepth);
    wobbleDepth.connect(oscMain.detune);
    wobbleDepth.connect(oscSub.detune);
    wobbleDepth.connect(oscAux.detune);

    // Drive -> waveshaper -> lowpass -> exhaust resonance -> upper formant.
    const drive = gain(0.9);
    const shaper = track(ctx.createWaveShaper());
    shaper.curve = distortionCurve(p.drive);
    shaper.oversample = '2x';
    const lowpass = track(ctx.createBiquadFilter());
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 700;
    lowpass.Q.value = 0.9;
    const resonance = track(ctx.createBiquadFilter());
    resonance.type = 'peaking';
    resonance.frequency.value = clamp(fIdle * p.resonance, 90, 2600);
    resonance.Q.value = 2.2;
    resonance.gain.value = p.resonanceGain * 0.6;
    const formant = track(ctx.createBiquadFilter());
    formant.type = 'peaking';
    formant.frequency.value = clamp(fIdle * p.formantRatio, 140, 5200);
    formant.Q.value = 1.3;
    formant.gain.value = p.formantGain * 0.5;
    am.connect(drive).connect(shaper).connect(lowpass).connect(resonance).connect(formant);

    // Gates: rev/pit limiter fuel-cut -> shift ignition cut -> output level.
    const limiter = gain(1);
    const shiftCut = gain(1);
    const out = gain(0); // update() ramps it up; no start click
    const air = track(ctx.createBiquadFilter());
    air.type = 'lowpass';
    air.frequency.value = 17500;
    air.Q.value = 0.4;
    formant.connect(limiter).connect(shiftCut).connect(out).connect(air);

    // Exhaust pops / blow-off enter after the gates and after `out`'s effort
    // scaling (their own amplitudes already include volume + distance), then
    // share the air-absorption filter and player compressor.
    const pops = gain(1);
    pops.connect(air);

    // Player car gets a gentle compressor as a final guard against
    // pops + full-throttle stacking; opponents are quiet enough raw.
    if (!this.isOpponent && typeof ctx.createDynamicsCompressor === 'function') {
      const comp = track(ctx.createDynamicsCompressor());
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.24;
      air.connect(comp).connect(dest);
    } else {
      air.connect(dest);
    }

    // Intake hiss: looped noise through a tracking bandpass.
    const noise = noiseBuffer(ctx);
    const intakeSrc = track(ctx.createBufferSource(), true);
    intakeSrc.buffer = noise;
    intakeSrc.loop = true;
    const intakeFilter = track(ctx.createBiquadFilter());
    intakeFilter.type = 'bandpass';
    intakeFilter.frequency.value = 700;
    intakeFilter.Q.value = 0.7;
    const intakeGain = gain(0);
    intakeSrc.connect(intakeFilter).connect(intakeGain).connect(shiftCut);

    // Exhaust rumble: same noise, slower and lowpassed, for body.
    const rumbleSrc = track(ctx.createBufferSource(), true);
    rumbleSrc.buffer = noise;
    rumbleSrc.loop = true;
    rumbleSrc.playbackRate.value = 0.55;
    const rumbleFilter = track(ctx.createBiquadFilter());
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 260;
    rumbleFilter.Q.value = 0.6;
    const rumbleGain = gain(0);
    rumbleSrc.connect(rumbleFilter).connect(rumbleGain).connect(shiftCut);

    // Boost rush: brighter air-rush noise under load for turbos/blowers.
    const boostSrc = track(ctx.createBufferSource(), true);
    boostSrc.buffer = noise;
    boostSrc.loop = true;
    boostSrc.playbackRate.value = 0.72;
    const boostFilter = track(ctx.createBiquadFilter());
    boostFilter.type = 'bandpass';
    boostFilter.frequency.value = 1400;
    boostFilter.Q.value = 0.9;
    const boostGain = gain(0);
    boostSrc.connect(boostFilter).connect(boostGain).connect(limiter);

    // Turbo/blower whistle + hybrid electric whine (always built; gains stay
    // 0 when the profile needs neither, so re-voicing via start() just works).
    const whistle = osc('sine', 1400);
    const whistleGain = gain(0);
    whistle.connect(whistleGain).connect(shiftCut);
    const motor = osc('triangle', 800);
    const motorGain = gain(0);
    motor.connect(motorGain).connect(shiftCut);

    for (const src of sources) {
      try { src.start(); } catch { /* already started */ }
    }

    this._nodes = {
      all, sources, dest,
      oscSub, oscMain, oscOctave, oscOdd, oscAux,
      gainSub, gainMain, gainOctave, gainOdd, gainAux,
      am, amLfo, amDepth, wobble, wobbleDepth,
      drive, shaper, lowpass, resonance, formant,
      limiter, shiftCut, out, air, pops,
      intakeFilter, intakeGain, rumbleFilter, rumbleGain, boostFilter, boostGain,
      whistle, whistleGain, motor, motorGain,
    };
    this._lastUpdateAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    this._lastLimiterPopAt = -Infinity;
    this._lastBovAt = -Infinity;
    this._gateMode = 'off';
    this._gateEngageAt = 0;
    this._gateNextAt = 0;
    this._limiterPhase = -1;
  }

  // Re-voice a running graph for a new profile (start() called again).
  _applyProfile() {
    if (!this._nodes) return;
    const p = this._profile;
    const n = this._nodes;
    try { n.shaper.curve = distortionCurve(p.drive); } catch { /* ignore */ }
    n.oscOctave.detune.value = p.detune;
    n.oscOdd.detune.value = -p.detune * 0.8;
    n.oscAux.detune.value = p.detune * 0.6;
    try { n.oscAux.type = p.auxWave || 'triangle'; } catch { /* ignore */ }
    // A new profile may change limiter rates: release any scheduled gate.
    if (this._gateMode !== 'off' && this._ctx) {
      const now = this._ctx.currentTime;
      this._holdParam(n.limiter.gain, now);
      this._smooth(n.limiter.gain, 1, 0.012);
      this._gateMode = 'off';
      this._gateEngageAt = 0;
      this._gateNextAt = 0;
      this._limiterPhase = -1;
    }
  }

  /**
   * One exhaust pop at ctx time `t`: short bandpassed noise crack plus
   * a low sine thump. `strength` ~0..1.4 scales both; `durScale` (0.5..1.4)
   * shortens or lengthens the envelope for crisp crackles versus deep pops.
   * Routed through the post-gate pops bus so volume/distance/air absorption
   * apply and ignition cuts cannot mute it.
   */
  _pop(t, strength, durScale = 1) {
    if (!this._nodes || !this._ctx) return;
    const ctx = this._ctx;
    const dest = this._nodes.pops;
    if (!dest) return;
    const s = clamp(finiteOr(strength, 0.6), 0, 1.4);
    const scale = clamp(finiteOr(durScale, 1), 0.5, 1.4);
    const dist = this.isOpponent ? this.distance : 0;
    const att = 1 / (1 + Math.pow(dist / 13, 1.55));
    const amp = 0.34 * s * att * this.volume;
    if (amp < 0.004) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx);
      src.playbackRate.value = 0.8 + Math.random() * 0.5;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 260 + Math.random() * 700;
      bp.Q.value = 1.15;
      const g = ctx.createGain();
      const dur = (0.045 + Math.random() * 0.065) * scale;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      src.connect(bp).connect(g).connect(dest);
      src.start(t, Math.random() * 1.5);
      src.stop(t + dur + 0.02);
      src.onended = () => {
        try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch { /* noop */ }
      };

      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(100 + Math.random() * 45, t);
      thump.frequency.exponentialRampToValueAtTime(44, t + 0.085 * scale);
      const tg = ctx.createGain();
      const thumpDur = 0.095 * scale;
      tg.gain.setValueAtTime(0, t);
      tg.gain.linearRampToValueAtTime(amp * 0.85, t + 0.004);
      tg.gain.exponentialRampToValueAtTime(0.0008, t + thumpDur);
      thump.connect(tg).connect(dest);
      thump.start(t);
      thump.stop(t + thumpDur + 0.03);
      thump.onended = () => {
        try { thump.disconnect(); tg.disconnect(); } catch { /* noop */ }
      };
    } catch { /* a missed pop must never break the frame loop */ }
  }

  /**
   * Turbo blow-off with flutter: one bright vent burst followed by 3-5
   * quick decaying "pff" pulses as the diverter valve chatters on lift.
   */
  _blowOff(t, spool) {
    if (!this._nodes || !this._ctx) return;
    const ctx = this._ctx;
    const dest = this._nodes.pops;
    if (!dest) return;
    const s = clamp(finiteOr(spool, 0.5), 0, 1);
    const dist = this.isOpponent ? this.distance : 0;
    const att = 1 / (1 + Math.pow(dist / 13, 1.55));
    const vol = att * this.volume;
    try {
      this._bovBurst(ctx, dest, t, 0.16 * s * vol, 0.24, 3400, 1100, 1.25, 0.012);
      const flutters = 3 + Math.floor(Math.random() * 3);
      const gap = 0.045 + Math.random() * 0.02;
      for (let i = 0; i < flutters; i++) {
        const ft = t + 0.055 + i * gap * (1 + i * 0.12);
        const amp = 0.115 * s * vol * Math.pow(0.62, i);
        if (amp < 0.003) break;
        const f0 = 1950 + Math.random() * 500 - i * 130;
        this._bovBurst(ctx, dest, ft, amp, 0.07, f0, f0 * 0.55, 1.6, 0.006);
      }
    } catch { /* ignore */ }
  }

  _bovBurst(ctx, dest, t, amp, dur, f0, f1, rate, attack) {
    if (!(amp > 0.002)) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    src.playbackRate.value = rate;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 700;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(clamp(f0, 200, 9000), t);
    bp.frequency.exponentialRampToValueAtTime(clamp(f1, 200, 9000), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.05);
    src.connect(hp).connect(bp).connect(g).connect(dest);
    src.start(t, Math.random() * 1.8);
    src.stop(t + dur + 0.09);
    src.onended = () => {
      try { src.disconnect(); hp.disconnect(); bp.disconnect(); g.disconnect(); } catch { /* noop */ }
    };
  }
}

export default EngineAudio;
