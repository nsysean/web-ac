// engine.js — original WebAudio engine synthesis (no samples).
//
// Model: a four-stroke engine fires each cylinder once per two crank
// revolutions, so the firing frequency is
//
//     fFire = rpm / 60 * cylinders / 2          (Hz)
//
// Four oscillators are stacked on that fundamental (sub-octave square,
// main saw, octave saw, odd-harmonic saw), amplitude-modulated at the
// firing rate for exhaust "putt"/burble, driven through a waveshaper
// into an RPM/throttle-tracking lowpass plus an exhaust-resonance peak.
// Filtered noise adds intake hiss and exhaust rumble; turbo cars get a
// spooling whistle and lift-off blow-off, hybrids an electric whine.
// Lift-off and gear shifts fire short exhaust pops; near the redline a
// rev-limiter stutter gates the output. Every parameter is smoothed
// with setTargetAtTime so per-frame updates never zipper.
//
// API (CONTRACT.md + task spec):
//   new EngineAudio(opts?)            opts: { isOpponent, distance, volume }
//   start(carDef, opts?)              idempotent; call from a user gesture
//   update(rpm, throttle, load, distance?)
//   stop()                            idempotent, short fade-out
//   setVolume(v)                      0..1
//   setGear(gear)                     shift pop / torque-cut dip on change
//   setDistance(m)                    opponent attenuation + air lowpass
//
// carDef fields used: engine ('v12'|'v10'|'v8'|'v8turbo'|'flat12'|
// 'flat6'|'v6turbo'|'v6hybrid'|'i6'|'i4turbo'|'i4supercharged'),
// redlineRpm, idleRpm (all optional, sensible defaults). Unknown
// strings in the same grammar (e.g. 'i6turbo') are parsed and voiced
// from the nearest archetype instead of silently becoming a V8.

import { getAudioContext, masterGain } from './audioContext.js';

// ---------------------------------------------------------------- profiles

// Per-archetype character. `cutoff` is the lowpass ceiling at full song;
// `drive` feeds the waveshaper; `lope` is idle firing-rate AM depth
// (a cross-plane V8 burbles, a V12 barely ripples).
// Firing frequency at 6000 rpm for reference: 4-cyl 200 Hz, 6-cyl
// 300 Hz, 8-cyl 400 Hz, 10-cyl 500 Hz, 12-cyl 600 Hz. Same cylinder
// count therefore shares pitch; layout/induction set the character:
// cross-plane V8 lopes, flat engines are wider/more detuned, an i6 is
// even-firing silk, turbos muffle the exhaust (lower cutoff) and lag,
// a supercharger whines in lock-step with rpm and never blows off.
const PROFILES = {
  v12: {
    cylinders: 12, cutoff: 9500, drive: 1.5, lope: 0.10,
    sub: 0.30, main: 0.55, octave: 0.34, odd: 0.20, oddRatio: 1.5,
    intake: 0.05, rumble: 0.10, resonance: 1.6, resonanceGain: 3,
    turbo: false, hybrid: false, supercharged: false,
    pop: 0.7, limiterHz: 19, detune: 4, whistleLevel: 0,
    redline: 8800, idle: 1000,
  },
  flat12: { // boxer-12: V12 pitch, lower/wider/rougher than a vee-12
    cylinders: 12, cutoff: 7800, drive: 1.9, lope: 0.13,
    sub: 0.42, main: 0.56, octave: 0.28, odd: 0.18, oddRatio: 1.5,
    intake: 0.05, rumble: 0.18, resonance: 1.25, resonanceGain: 4,
    turbo: false, hybrid: false, supercharged: false,
    pop: 0.8, limiterHz: 15, detune: 10, whistleLevel: 0,
    redline: 8000, idle: 1000,
  },
  v10: {
    cylinders: 10, cutoff: 9000, drive: 1.7, lope: 0.14,
    sub: 0.32, main: 0.56, octave: 0.32, odd: 0.22, oddRatio: 1.5,
    intake: 0.05, rumble: 0.12, resonance: 1.5, resonanceGain: 3.5,
    turbo: false, hybrid: false, supercharged: false,
    pop: 0.8, limiterHz: 18, detune: 5, whistleLevel: 0,
    redline: 9200, idle: 1100,
  },
  v8: { // cross-plane: deep uneven burble, chunky limiter
    cylinders: 8, cutoff: 5800, drive: 2.4, lope: 0.42,
    sub: 0.55, main: 0.58, octave: 0.22, odd: 0.26, oddRatio: 1.5,
    intake: 0.04, rumble: 0.22, resonance: 1.1, resonanceGain: 5,
    turbo: false, hybrid: false, supercharged: false,
    pop: 1.15, limiterHz: 13, detune: 6, whistleLevel: 0,
    redline: 8500, idle: 1200,
  },
  v8turbo: { // turbines muffle/smooth the burble; lag + blow-off
    cylinders: 8, cutoff: 5000, drive: 2.3, lope: 0.30,
    sub: 0.58, main: 0.57, octave: 0.20, odd: 0.22, oddRatio: 1.5,
    intake: 0.07, rumble: 0.24, resonance: 1.05, resonanceGain: 5,
    turbo: true, hybrid: false, supercharged: false,
    pop: 0.95, limiterHz: 14, detune: 6, whistleLevel: 0.016,
    spoolUp: 1.9, spoolDown: 0.9, redline: 7500, idle: 950,
  },
  flat6: { // boxer-6: metallic odd harmonic, wide detune
    cylinders: 6, cutoff: 7200, drive: 2.0, lope: 0.22,
    sub: 0.42, main: 0.58, octave: 0.28, odd: 0.20, oddRatio: 2.5,
    intake: 0.06, rumble: 0.16, resonance: 1.35, resonanceGain: 4,
    turbo: false, hybrid: false, supercharged: false,
    pop: 1.0, limiterHz: 16, detune: 9, whistleLevel: 0,
    redline: 9000, idle: 1300,
  },
  v6turbo: {
    cylinders: 6, cutoff: 5400, drive: 2.1, lope: 0.18,
    sub: 0.46, main: 0.56, octave: 0.24, odd: 0.18, oddRatio: 2.5,
    intake: 0.08, rumble: 0.18, resonance: 1.15, resonanceGain: 4.5,
    turbo: true, hybrid: false, supercharged: false,
    pop: 0.85, limiterHz: 15, detune: 5, whistleLevel: 0.018,
    spoolUp: 2.2, spoolDown: 1.0, redline: 7200, idle: 950,
  },
  v6hybrid: { // high-revving V6 + electric-motor whine
    cylinders: 6, cutoff: 8200, drive: 1.8, lope: 0.16,
    sub: 0.38, main: 0.56, octave: 0.30, odd: 0.18, oddRatio: 2.5,
    intake: 0.05, rumble: 0.12, resonance: 1.4, resonanceGain: 3.5,
    turbo: false, hybrid: true, supercharged: false,
    pop: 0.5, limiterHz: 22, detune: 4, whistleLevel: 0.012,
    redline: 15000, idle: 4000,
  },
  i6: { // straight-six: even firing, silky fifth harmonic, low lope
    cylinders: 6, cutoff: 6800, drive: 1.9, lope: 0.12,
    sub: 0.40, main: 0.58, octave: 0.27, odd: 0.17, oddRatio: 1.5,
    intake: 0.05, rumble: 0.13, resonance: 1.3, resonanceGain: 3.5,
    turbo: false, hybrid: false, supercharged: false,
    pop: 0.65, limiterHz: 17, detune: 3, whistleLevel: 0,
    redline: 8000, idle: 900,
  },
  i4turbo: { // buzzy four, prominent spool whistle + blow-off
    cylinders: 4, cutoff: 4600, drive: 2.2, lope: 0.30,
    sub: 0.50, main: 0.56, octave: 0.20, odd: 0.16, oddRatio: 3,
    intake: 0.09, rumble: 0.18, resonance: 1.0, resonanceGain: 4.5,
    turbo: true, hybrid: false, supercharged: false,
    pop: 0.9, limiterHz: 15, detune: 5, whistleLevel: 0.020,
    spoolUp: 2.6, spoolDown: 1.1, redline: 7000, idle: 950,
  },
  i4supercharged: { // brighter than turbo four; rpm-locked blower whine
    cylinders: 4, cutoff: 5200, drive: 2.1, lope: 0.26,
    sub: 0.48, main: 0.56, octave: 0.23, odd: 0.17, oddRatio: 3,
    intake: 0.10, rumble: 0.15, resonance: 1.0, resonanceGain: 4,
    turbo: false, hybrid: false, supercharged: true,
    pop: 0.8, limiterHz: 16, detune: 5, whistleLevel: 0.022,
    redline: 8000, idle: 950,
  },
};
const DEFAULT_PROFILE = PROFILES.v8;

// Spelling aliases -> canonical profile key (after normalisation:
// lower-case, separators stripped, e.g. 'Flat-12' -> 'flat12').
const PROFILE_ALIASES = {
  boxer12: 'flat12', boxer6: 'flat6',
  inline6: 'i6', straight6: 'i6',
  v6t: 'v6turbo', v8t: 'v8turbo', i4t: 'i4turbo',
  i4sc: 'i4supercharged', supercharged4: 'i4supercharged',
  hybridv6: 'v6hybrid', v6h: 'v6hybrid',
};

// ----------------------------------------------------------------- helpers

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finiteOr = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/** Resolve a carDef (or bare engine string / missing def) to a profile. */
function resolveProfile(carDef) {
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
  base = base || DEFAULT_PROFILE;
  const profile = { pop: 1, limiterHz: 16, detune: 5, whistleLevel: 0,
    spoolUp: 2.6, spoolDown: 1.1, supercharged: false, ...base };
  if (Number.isFinite(cylinders) && cylinders >= 2 && cylinders <= 16) {
    profile.cylinders = Math.round(cylinders);
  }
  profile.redline = finiteOr(carDef?.redlineRpm, base.redline);
  profile.idle = finiteOr(carDef?.idleRpm, base.idle);
  if (profile.redline <= profile.idle) profile.redline = profile.idle + 4000;
  return profile;
}

// Shared white-noise buffer per context (intake / rumble / pops reuse it).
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
        const mg = masterGain();
        if (mg && mg.context === ctx) dest = mg;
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
    this._spool = 0;         // turbo spool 0..1, integrated in update()
    this._lastUpdateAt = 0;  // performance.now() ms
    this._lastPopEventAt = -Infinity; // ctx time of last pop burst
    this._limiterPhase = -1;
  }

  get isRunning() { return this.running; }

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

  /** Fade out and tear down. Idempotent; start() may be called again. */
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

    const now = ctx.currentTime;
    const fade = 0.12;
    try {
      nodes.out.gain.cancelScheduledValues(now);
      nodes.out.gain.setValueAtTime(nodes.out.gain.value, now);
      nodes.out.gain.linearRampToValueAtTime(0, now + fade);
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
    if (typeof setTimeout === 'function') setTimeout(teardown, (fade + 0.05) * 1000);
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
   * Note a gear change: brief torque-cut dip plus an exhaust pop when
   * shifting at speed. Safe to call every frame with the current gear —
   * only actual changes do anything.
   */
  setGear(gear) {
    const g = Math.round(finiteOr(gear, this.gear));
    if (g === this.gear) return this;
    const prev = this.gear;
    this.gear = g;
    if (!this.running || !this._nodes || g === 0 || prev === 0) return this;

    const ctx = this._ctx;
    const now = ctx.currentTime;
    const cut = this._nodes.shiftCut.gain;
    // Torque cut: dip to ~35% for ~70 ms, then recover.
    cut.cancelScheduledValues(now);
    cut.setValueAtTime(cut.value, now);
    cut.linearRampToValueAtTime(0.35, now + 0.012);
    cut.setTargetAtTime(1, now + 0.05, 0.035);

    const rpmNorm = this._rpmNorm(this._rpm);
    if (rpmNorm > 0.45 && this._throttle > 0.35) {
      this._pop(now + 0.01, (0.5 + rpmNorm * 0.7) * this._profile.pop);
      if (g < prev) this._pop(now + 0.09, (0.35 + rpmNorm * 0.5) * this._profile.pop); // downshift bark
    }
    return this;
  }

  /**
   * Per-frame update.
   * @param {number} rpm       crank rpm (<=0 means "at idle")
   * @param {number} throttle  0..1 driver demand
   * @param {number} [load]    0..1 engine load (defaults to throttle)
   * @param {number} [distance] metres from listener (opponents)
   */
  update(rpm, throttle, load, distance) {
    // Also accept update({ rpm, throttle, load, distance }).
    if (rpm && typeof rpm === 'object') {
      distance = rpm.distance;
      load = rpm.load;
      throttle = rpm.throttle;
      rpm = rpm.rpm;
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

    // --- turbo spool integrates toward demand (fast up, slower down) --
    const wallNow = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const dt = clamp((wallNow - this._lastUpdateAt) / 1000, 0, 0.1);
    this._lastUpdateAt = wallNow;
    if (p.turbo || p.supercharged) {
      const target = clamp(effort * (0.25 + rpmNorm * 0.95), 0, 1);
      // Turbo lags (spoolUp/spoolDown); a belt-driven blower does not.
      const rate = p.supercharged ? 9
        : (target > this._spool ? p.spoolUp : p.spoolDown);
      this._spool += (target - this._spool) * (1 - Math.exp(-rate * dt));
    } else {
      this._spool = 0;
    }

    // --- rev limiter: hard gate stutter above ~98.5% of redline -------
    const onLimiter = rpm >= p.redline * 0.985 && throttle > 0.3;
    let limiterCut = 1;
    if (onLimiter) {
      const phase = Math.floor(now * p.limiterHz) % 2; // profile stutter rate
      if (phase !== this._limiterPhase) {
        this._limiterPhase = phase;
        limiterCut = phase === 0 ? 1 : 0.18;
        n.limiter.gain.setTargetAtTime(limiterCut, now, 0.004);
      } else {
        limiterCut = phase === 0 ? 1 : 0.18;
      }
    } else if (this._limiterPhase !== -1) {
      this._limiterPhase = -1;
      n.limiter.gain.setTargetAtTime(1, now, 0.01);
    }

    // --- oscillator stack on the firing frequency ---------------------
    const fFire = (rpm / 60) * (p.cylinders / 2);
    // During a limiter cut the note sags slightly, like fuel cut.
    const sag = onLimiter && limiterCut < 1 ? 0.97 : 1;
    const tauF = 0.028; // fast enough to track a blip, no zipper
    this._smooth(n.oscSub.frequency, fFire * 0.5 * sag, tauF);
    this._smooth(n.oscMain.frequency, fFire * sag, tauF);
    this._smooth(n.oscOctave.frequency, fFire * 2 * sag, tauF);
    this._smooth(n.oscOdd.frequency, fFire * p.oddRatio * sag, tauF);
    // Firing-rate AM: deep burble at idle, smoothing out with revs.
    const lopeDepth = p.lope * (1 - rpmNorm * 0.75) * (1 - effort * 0.35);
    this._smooth(n.amLfo.frequency, fFire, tauF);
    this._smooth(n.amDepth.gain, lopeDepth, 0.06);
    this._smooth(n.am.gain, 1 - lopeDepth * 0.55, 0.06);
    // Idle unevenness: slow detune wobble that vanishes with revs.
    this._smooth(n.wobbleDepth.gain, 14 * (1 - rpmNorm) + 2, 0.1);

    // Harmonic balance shifts with effort: sub dominates lugging, the
    // octave/odd harmonics arrive as it screams.
    this._smooth(n.gainSub.gain, p.sub * (1.05 - rpmNorm * 0.35), 0.05);
    this._smooth(n.gainMain.gain, p.main, 0.05);
    this._smooth(n.gainOctave.gain, p.octave * (0.35 + rpmNorm * 0.85) * (0.5 + effort * 0.6), 0.05);
    this._smooth(n.gainOdd.gain, p.odd * (0.3 + rpmNorm * 0.9) * (0.4 + effort * 0.7), 0.05);

    // --- drive + filtering ---------------------------------------------
    this._smooth(n.drive.gain, 0.75 + effort * 1.15 + rpmNorm * 0.35, 0.05);
    // Cutoff opens with revs and throttle: muffled off-throttle cruise,
    // wide open at full chat. Exponential-ish sweep feels right.
    const openness = clamp(0.12 + rpmNorm * 0.62 + effort * 0.38, 0, 1);
    const cutoff = 320 * Math.pow(p.cutoff / 320, openness);
    this._smooth(n.lowpass.frequency, cutoff, 0.055);
    this._smooth(n.lowpass.Q, 0.7 + effort * 1.6, 0.08);
    // Exhaust resonance tracks a multiple of firing frequency.
    this._smooth(n.resonance.frequency, clamp(fFire * p.resonance, 90, 2600), tauF);
    this._smooth(n.resonance.gain, p.resonanceGain * (0.5 + effort * 0.7), 0.08);

    // --- intake hiss + exhaust rumble ----------------------------------
    this._smooth(n.intakeFilter.frequency, 500 + rpmNorm * 2600 + effort * 900, 0.06);
    this._smooth(n.intakeGain.gain,
      p.intake * Math.pow(effort, 1.4) * (0.3 + rpmNorm * 0.9), 0.06);
    this._smooth(n.rumbleFilter.frequency, 160 + rpmNorm * 700 + effort * 250, 0.06);
    this._smooth(n.rumbleGain.gain,
      p.rumble * (0.35 + effort * 0.75) * (0.5 + rpmNorm * 0.6), 0.06);

    // --- turbo whistle / hybrid whine ----------------------------------
    if (n.whistle) {
      if (p.turbo) {
        this._smooth(n.whistle.frequency, 1100 + this._spool * 5400 + rpmNorm * 700, 0.05);
        this._smooth(n.whistleGain.gain, p.whistleLevel * this._spool * this._spool, 0.05);
      } else if (p.supercharged) {
        // Blower whine is geared to the crank: pitch tracks rpm
        // directly, loudness follows throttle; no spool, no blow-off.
        this._smooth(n.whistle.frequency, clamp(rpm * 0.85, 500, 7800), tauF);
        this._smooth(n.whistleGain.gain,
          p.whistleLevel * this._spool * (0.35 + rpmNorm * 0.65), 0.04);
      } else if (p.hybrid) {
        // Motor whine rides a high multiple of crank speed.
        this._smooth(n.whistle.frequency, clamp((rpm / 60) * 14, 400, 9000), tauF);
        this._smooth(n.whistleGain.gain, p.whistleLevel * (0.3 + effort * 0.7) * rpmNorm, 0.06);
      } else {
        this._smooth(n.whistleGain.gain, 0, 0.05);
      }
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

    // --- lift-off: exhaust pops (+ turbo blow-off) ---------------------
    const lifted = this._prevThrottle > 0.55 && throttle < 0.18;
    if (lifted && rpm > p.idle + 1600 && now - this._lastPopEventAt > 0.45) {
      this._lastPopEventAt = now;
      const count = 2 + Math.round(rpmNorm * 3 + Math.random() * 1.5);
      for (let i = 0; i < count; i++) {
        const t = now + 0.02 + i * (0.055 + Math.random() * 0.07);
        this._pop(t, (0.45 + rpmNorm * 0.75) * p.pop * (1 - i / (count + 1)));
      }
      if (p.turbo && this._spool > 0.35) this._blowOff(now + 0.01, this._spool);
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
    const gainSub = gain(p.sub);
    const gainMain = gain(p.main);
    const gainOctave = gain(p.octave * 0.4);
    const gainOdd = gain(p.odd * 0.35);
    const mix = gain(0.62); // headroom: four oscs sum well under clipping
    oscSub.connect(gainSub).connect(mix);
    oscMain.connect(gainMain).connect(mix);
    oscOctave.connect(gainOctave).connect(mix);
    oscOdd.connect(gainOdd).connect(mix);

    // Firing-rate AM (burble) + slow detune wobble (idle unevenness).
    const am = gain(1 - p.lope * 0.55);
    const amLfo = osc('sine', fIdle);
    const amDepth = gain(p.lope);
    amLfo.connect(amDepth).connect(am.gain);
    mix.connect(am);
    const wobble = osc('sine', 6.7);
    const wobbleDepth = gain(12);
    wobble.connect(wobbleDepth);
    wobbleDepth.connect(oscMain.detune);
    wobbleDepth.connect(oscSub.detune);

    // Drive -> waveshaper -> lowpass -> exhaust resonance.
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
    am.connect(drive).connect(shaper).connect(lowpass).connect(resonance);

    // Gates: rev limiter, then shift torque-cut, then output level.
    const limiter = gain(1);
    const shiftCut = gain(1);
    const out = gain(0); // update() ramps it up; no start click
    const air = track(ctx.createBiquadFilter());
    air.type = 'lowpass';
    air.frequency.value = 17500;
    air.Q.value = 0.4;
    resonance.connect(limiter).connect(shiftCut).connect(out).connect(air);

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

    // Turbo whistle / hybrid whine (always built; gain stays 0 if the
    // profile needs neither, so re-voicing via start() just works).
    const whistle = osc('sine', 1400);
    const whistleGain = gain(0);
    whistle.connect(whistleGain).connect(shiftCut);

    for (const src of sources) {
      try { src.start(); } catch { /* already started */ }
    }

    this._nodes = {
      all, sources, dest,
      oscSub, oscMain, oscOctave, oscOdd,
      gainSub, gainMain, gainOctave, gainOdd,
      am, amLfo, amDepth, wobbleDepth,
      drive, shaper, lowpass, resonance,
      limiter, shiftCut, out, air,
      intakeFilter, intakeGain, rumbleFilter, rumbleGain,
      whistle, whistleGain,
    };
    this._lastUpdateAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  }

  // Re-voice a running graph for a new profile (start() called again).
  _applyProfile() {
    if (!this._nodes) return;
    this._nodes.shaper.curve = distortionCurve(this._profile.drive);
    this._nodes.oscOctave.detune.value = this._profile.detune;
    this._nodes.oscOdd.detune.value = -this._profile.detune * 0.8;
  }

  /**
   * One exhaust pop at ctx time `t`: short bandpassed noise crack plus
   * a low sine thump. `strength` ~0..1.2 scales both. Routed through
   * the output gain so volume/distance apply; rate-limited by callers.
   */
  _pop(t, strength) {
    if (!this._nodes || !this._ctx) return;
    const ctx = this._ctx;
    const s = clamp(finiteOr(strength, 0.6), 0, 1.2);
    const dist = this.isOpponent ? this.distance : 0;
    const att = 1 / (1 + Math.pow(dist / 13, 1.55));
    const amp = 0.5 * s * att * this.volume;
    if (amp < 0.004) return;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    src.playbackRate.value = 0.8 + Math.random() * 0.5;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 280 + Math.random() * 650;
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    const dur = 0.05 + Math.random() * 0.07;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(bp).connect(g).connect(this._nodes.shiftCut);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.02);
    src.onended = () => { try { g.disconnect(); } catch { /* noop */ } };

    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(105 + Math.random() * 40, t);
    thump.frequency.exponentialRampToValueAtTime(46, t + 0.09);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(amp * 0.8, t);
    tg.gain.exponentialRampToValueAtTime(0.0008, t + 0.1);
    thump.connect(tg).connect(this._nodes.shiftCut);
    thump.start(t);
    thump.stop(t + 0.12);
    thump.onended = () => { try { tg.disconnect(); } catch { /* noop */ } };
  }

  /** Turbo blow-off: highpassed noise burst sweeping down. */
  _blowOff(t, spool) {
    if (!this._nodes || !this._ctx) return;
    const ctx = this._ctx;
    const amp = 0.10 * clamp(spool, 0, 1) * this.volume;
    if (amp < 0.004) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    src.playbackRate.value = 1.4;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3800, t);
    hp.frequency.exponentialRampToValueAtTime(1400, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.26);
    src.connect(hp).connect(g).connect(this._nodes.shiftCut);
    src.start(t, Math.random());
    src.stop(t + 0.3);
    src.onended = () => { try { g.disconnect(); } catch { /* noop */ } };
  }
}

export default EngineAudio;
