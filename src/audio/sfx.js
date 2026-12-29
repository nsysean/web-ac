// sfx.js — original synthesized sound effects (WebAudio only, no samples).
//
// Continuous loops (started by start(), driven by update()):
//   tyre scrub/skid  bandpassed noise, gain from slip angles & speed, pitch by slip
//   wind             lowpassed noise, gain ~ speed^2
//   kerb rumble      amplitude-modulated noise while surface === 'kerb'
//   off-track rumble low, crunching AM noise on grass / gravel
// One-shots: click / hover UI blips, countdown beeps, gear-shift clunk,
// crash thud + noise burst, kerb thump, off-track burst, barrier scrape.
//
// Everything is defensive: with no AudioContext (headless, blocked, old
// browser) every method is a silent no-op. One-shots are rate-limited and
// all continuous parameters are smoothed to avoid zipper noise / clicks.

import { getAudioContext, masterGain, sfxGain, unlockAudio } from './audioContext.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth a parameter toward a target without clicks. */
function smooth(param, value, ctx, tau = 0.08) {
  if (!param || !Number.isFinite(value)) return;
  try {
    param.setTargetAtTime(value, ctx.currentTime, tau);
  } catch {
    param.value = value;
  }
}

export class Sfx {
  constructor() {
    this.ctx = null;
    this.out = null; // per-Sfx volume gain -> masterGain()
    this.volume = 0.9;
    this.running = false;
    this._loops = []; // {src, nodes:[...]} for teardown
    this._noiseBuffer = null;
    this._lastShot = Object.create(null); // name -> ctx time of last one-shot
    // Smoothed driving values (avoid jitter from raw physics state).
    this._speedKmh = 0;
    this._slip = 0;
    this._offTrackBoost = 0; // seconds of extra rumble after offTrack()
    this._nodes = null;
    this._userStopped = false; // update() auto-starts unless stop() was explicit
    this._lastAutoStart = 0;
    this._prevGear = null;
    this._prevSurface = null;
  }

  // ---------------------------------------------------------------- lifecycle

  /** Create/resume the context and start the continuous loops. Idempotent. */
  start() {
    this._userStopped = false;
    if (this.running) {
      this._resume();
      return true;
    }
    const ctx = this._context();
    if (!ctx) return false;
    try {
      this._buildGraph(ctx);
    } catch {
      this._teardown();
      return false;
    }
    this.running = true;
    this._resume();
    return true;
  }

  /** Fade the loops out and release every node. Safe to start() again. */
  stop() {
    this._userStopped = true;
    this._prevGear = null;
    this._prevSurface = null;
    if (!this.running && !this._nodes) return;
    this.running = false;
    const ctx = this.ctx;
    if (ctx && this.out) {
      // Short fade, then tear down so stop() never clicks.
      smooth(this.out.gain, 0, ctx, 0.03);
      const nodes = this._nodes;
      const loops = this._loops;
      const out = this.out;
      this._nodes = null;
      this._loops = [];
      this.out = null;
      setTimeout(() => this._disconnect(nodes, loops, out), 160);
    } else {
      this._teardown();
    }
    this._speedKmh = 0;
    this._slip = 0;
    this._offTrackBoost = 0;
  }

  /** Master SFX volume, 0..1 (values above 1 are clamped). */
  setVolume(v) {
    this.volume = clamp01(v);
    if (this.ctx && this.out) smooth(this.out.gain, this.volume, this.ctx, 0.03);
  }

  // ------------------------------------------------------------ continuous

  /**
   * Drive the loops from vehicle state.
   * @param {object} state  contract vehicle state (speedKmh, slipAngleF/R, ...)
   * @param {object|string} surface  surface sample {surface, grip, ...} or a name
   * @param {number} dt  frame delta, seconds
   */
  /** Resume after a gesture / tab switch (game calls this generically). */
  resume() {
    this._resume();
    try { unlockAudio().catch(() => {}); } catch { /* ignore */ }
  }

  update(state, surface, dt) {
    if (!this.running || !this.ctx || !this._nodes) {
      // The game drives update() in-race but never start()s SFX: bring the
      // loops up here (throttled, and never after an explicit stop()).
      const nowMs = Date.now();
      if (!this._userStopped && nowMs - this._lastAutoStart > 600) {
        this._lastAutoStart = nowMs;
        this.start();
      }
      if (!this.running || !this.ctx || !this._nodes) return;
    }
    const ctx = this.ctx;
    const step = clamp(Number.isFinite(dt) && dt > 0 ? dt : 1 / 60, 0.001, 0.1);
    const s = state || {};
    const surfaceName =
      typeof surface === 'string' ? surface : (surface && surface.surface) || 'asphalt';

    // --- raw inputs, defensively derived ---
    let speedKmh = Number.isFinite(s.speedKmh) ? Math.abs(s.speedKmh) : NaN;
    if (!Number.isFinite(speedKmh)) {
      const vx = Number.isFinite(s.vx) ? s.vx : 0;
      const vz = Number.isFinite(s.vz) ? s.vz : 0;
      speedKmh = Math.hypot(vx, vz) * 3.6;
    }
    const slipF = Math.abs(Number.isFinite(s.slipAngleF) ? s.slipAngleF : 0);
    const slipR = Math.abs(Number.isFinite(s.slipAngleR) ? s.slipAngleR : 0);
    // Longitudinal slip (wheelspin / lock-up) if a build provides it.
    const slipRatio = Math.abs(Number.isFinite(s.slipRatio) ? s.slipRatio : 0);
    const slip = Math.max(slipF, slipR, slipRatio * 0.35);

    // --- smooth toward raw values (fast attack, slower release for slip) ---
    const speedAlpha = 1 - Math.exp(-step / 0.12);
    this._speedKmh = lerp(this._speedKmh, speedKmh, speedAlpha);
    const slipTau = slip > this._slip ? 0.03 : 0.14;
    this._slip = lerp(this._slip, slip, 1 - Math.exp(-step / slipTau));
    if (this._offTrackBoost > 0) this._offTrackBoost = Math.max(0, this._offTrackBoost - step);

    const kmh = this._speedKmh;
    const speedNorm = clamp01(kmh / 300); // ~top speed of the fastest class
    const rolling = clamp01(kmh / 35); // sounds fade in once actually moving
    const n = this._nodes;

    // --- tyre scrub / skid ---
    // Silent below ~2 degrees of slip, saturating around 12 degrees.
    const slipAmt = clamp01((this._slip - 0.035) / 0.18);
    const surfaceTyre =
      surfaceName === 'grass' || surfaceName === 'gravel' ? 0.25
      : surfaceName === 'kerb' ? 0.8
      : 1;
    const tyreGain = 0.24 * Math.pow(slipAmt, 1.4) * rolling * surfaceTyre;
    // Pitch climbs with slip (scrub -> squeal) and a little with speed.
    const tyreFreq = clamp(520 + this._slip * 3400 + speedNorm * 320, 420, 2100);
    smooth(n.tyreGain.gain, tyreGain, ctx, 0.05);
    smooth(n.tyreFilter.frequency, tyreFreq, ctx, 0.06);
    smooth(n.tyreFilter.Q, 2.2 + slipAmt * 5, ctx, 0.1);
    smooth(n.tyreHarmonic.frequency, tyreFreq * 2.02, ctx, 0.06);
    smooth(n.tyreHarmonicGain.gain, tyreGain * 0.35, ctx, 0.05);
    // Scrub sits toward the loaded side; signed slip / lateral g drive pan.
    const signedSlip = (Number.isFinite(s.slipAngleR) ? s.slipAngleR : 0)
      - (Number.isFinite(s.slipAngleF) ? s.slipAngleF : 0);
    const gLat = Number.isFinite(s.gLat) ? s.gLat : 0;
    if (n.tyrePan) smooth(n.tyrePan.pan, clamp(signedSlip * 1.6 - gLat * 0.05, -0.55, 0.55), ctx, 0.09);

    // --- rolling road noise + wet spray (always there once moving) ---
    const wet = surfaceName === 'wet' || surfaceName === 'rain'
      || (surface && typeof surface === 'object' && Number(surface.grip) > 0 && Number(surface.grip) < 0.8
        && surfaceName === 'asphalt');
    const roadBase = surfaceName === 'gravel' ? 0.16 : surfaceName === 'grass' ? 0.07
      : surfaceName === 'kerb' ? 0.13 : wet ? 0.1 : 0.055;
    smooth(n.roadGain.gain, roadBase * Math.pow(speedNorm, 0.7) * rolling, ctx, 0.12);
    smooth(n.roadFilter.frequency, 150 + speedNorm * 520, ctx, 0.15);
    smooth(n.sprayGain.gain, wet ? 0.11 * speedNorm * speedNorm * rolling : 0, ctx, wet ? 0.1 : 0.25);

    // --- gear-change clunk + surface-entry thumps (edges, rate-limited) ---
    const gear = Number.isFinite(s.gear) ? s.gear : null;
    if (gear !== null && this._prevGear !== null && gear !== this._prevGear && kmh > 6) this.shift();
    if (gear !== null) this._prevGear = gear;
    if (surfaceName !== this._prevSurface) {
      if (surfaceName === 'kerb' && kmh > 12) this.kerbRumble(clamp01(kmh / 160));
      else if ((surfaceName === 'grass' || surfaceName === 'gravel') && kmh > 18) this.offTrack();
      this._prevSurface = surfaceName;
    }

    // --- wind: gain ~ speed^2, brighter as speed rises ---
    smooth(n.windGain.gain, 0.3 * speedNorm * speedNorm, ctx, 0.15);
    smooth(n.windFilter.frequency, 280 + speedNorm * 1050, ctx, 0.2);
    // Aero whistle only wakes up at real speed; buffeting depth grows with it.
    const whistleAmt = clamp01((kmh - 150) / 130);
    smooth(n.whistleGain.gain, 0.035 * whistleAmt * whistleAmt, ctx, 0.25);
    smooth(n.whistleFilter.frequency, 950 + speedNorm * 1500, ctx, 0.3);
    if (n.windLfoDepth) smooth(n.windLfoDepth.gain, 0.3 * speedNorm * speedNorm * 0.55, ctx, 0.4);

    // --- kerb rumble: AM noise, thump rate from speed over kerb blocks ---
    const onKerb = surfaceName === 'kerb' && kmh > 4;
    const kerbGain = onKerb ? 0.2 * clamp01(kmh / 90) * (0.45 + 0.55 * rolling) : 0;
    smooth(n.kerbGain.gain, kerbGain, ctx, onKerb ? 0.03 : 0.07);
    // ~1 m kerb blocks: thumps at speed(m/s), capped to a rumble.
    smooth(n.kerbLfo.frequency, clamp(kmh / 3.6, 5, 30), ctx, 0.08);

    // --- off-track rumble: grass is soft/low, gravel is louder/crunchier ---
    const offTrack = surfaceName === 'grass' || surfaceName === 'gravel';
    const boost = this._offTrackBoost > 0 ? 0.6 : 0;
    let rumbleGain = 0;
    if (kmh > 3 && (offTrack || boost > 0)) {
      const base = surfaceName === 'gravel' ? 0.22 : surfaceName === 'grass' ? 0.11 : 0.14;
      rumbleGain = base * clamp01(kmh / 70) * rolling + boost * 0.05 * rolling;
    }
    smooth(n.rumbleGain.gain, rumbleGain, ctx, offTrack ? 0.04 : 0.09);
    smooth(
      n.rumbleFilter.frequency,
      surfaceName === 'gravel' ? 750 : 320,
      ctx,
      0.1,
    );
    smooth(n.rumbleLfo.frequency, clamp(7 + kmh / 9, 7, 22), ctx, 0.1);
  }

  // -------------------------------------------------------------- one-shots

  /** UI confirm click: short filtered blip. */
  click() {
    if (!this._shot('click', 0.04)) return;
    this._tone({ type: 'triangle', from: 1350, to: 860, dur: 0.055, gain: 0.14 });
    this._noiseBurst({
      dur: 0.03, type: 'highpass', freq: 3200, gain: 0.05,
    });
  }

  /** UI hover tick: quieter, softer than click(). */
  hover() {
    if (!this._shot('hover', 0.06)) return;
    this._tone({ type: 'sine', from: 880, to: 990, dur: 0.035, gain: 0.045 });
  }

  /** Countdown beep: 440 Hz, or the longer 880 Hz "go" beep when final. */
  countdownBeep(final = false) {
    if (!this._shot(final ? 'beepFinal' : 'beep', 0.18)) return;
    const freq = final ? 880 : 440;
    const dur = final ? 0.55 : 0.22;
    this._tone({ type: 'sine', from: freq, to: freq, dur, gain: final ? 0.26 : 0.2, attack: 0.008 });
    this._tone({ type: 'sine', from: freq * 2, to: freq * 2, dur: dur * 0.7, gain: 0.05, attack: 0.008 });
    if (final) this._tone({ type: 'sine', from: 110, to: 110, dur: 0.5, gain: 0.09, attack: 0.01 });
  }

  /** Gear-shift clunk: low thump + mechanical noise tick. */
  shift() {
    if (!this._shot('shift', 0.12)) return;
    this._tone({ type: 'sine', from: 150, to: 68, dur: 0.1, gain: 0.22 });
    this._noiseBurst({ dur: 0.07, type: 'lowpass', freq: 900, freqEnd: 300, gain: 0.16 });
    this._noiseBurst({
      dur: 0.03, type: 'bandpass', freq: 2400, q: 3, gain: 0.06, delay: 0.015,
    });
  }

  /**
   * Crash: sub thud + broadband burst + delayed crunch, scaled by intensity.
   * @param {number} intensity 0..1 (clamped)
   */
  crash(intensity = 0.6) {
    const i = clamp01(intensity);
    if (i <= 0.01 || !this._shot('crash', 0.16)) return;
    const g = 0.25 + 0.75 * i;
    this._tone({ type: 'sine', from: 95 + 35 * i, to: 34, dur: 0.32 + 0.3 * i, gain: 0.55 * g });
    this._noiseBurst({
      dur: 0.3 + 0.45 * i, type: 'lowpass',
      freq: 2600 + 2400 * i, freqEnd: 180, gain: 0.5 * g,
    });
    // Secondary crunches as bodywork settles.
    this._noiseBurst({
      dur: 0.16, type: 'bandpass', freq: 700, freqEnd: 320, q: 1.2,
      gain: 0.22 * g, delay: 0.07 + 0.05 * i,
    });
    if (i > 0.45) {
      this._noiseBurst({
        dur: 0.22, type: 'bandpass', freq: 1500, freqEnd: 500, q: 2,
        gain: 0.16 * g, delay: 0.16,
      });
    }
    // Bent-metal partials (inharmonic, fast decay) + settling debris ticks.
    for (const [f, d] of [[317, 0], [523, 0.012], [891, 0.03]]) {
      this._tone({
        type: 'triangle', from: f * (0.9 + 0.3 * i), to: f * 0.82,
        dur: 0.16 + 0.2 * i, gain: 0.05 * g, delay: d,
      });
    }
    if (i > 0.3) {
      for (let k = 0; k < 3; k++) {
        this._noiseBurst({
          dur: 0.035, type: 'highpass', freq: 4200, gain: 0.05 * g,
          delay: 0.22 + k * 0.13 + Math.random() * 0.06,
        });
      }
    }
  }

  /**
   * Kerb strike thump (one-shot companion to the continuous kerb loop).
   * @param {number} intensity 0..1 (clamped)
   */
  kerbRumble(intensity = 0.5) {
    const i = clamp01(intensity);
    if (i <= 0.01 || !this._shot('kerb', 0.2)) return;
    this._tone({ type: 'sine', from: 110, to: 55, dur: 0.14, gain: 0.2 * (0.4 + 0.6 * i) });
    this._noiseBurst({
      dur: 0.22, type: 'bandpass', freq: 240, freqEnd: 140, q: 0.9,
      gain: 0.28 * (0.35 + 0.65 * i),
    });
  }

  /**
   * Leaving the track: gravel/grass burst now, plus a brief boost to the
   * continuous off-track rumble while update() keeps reporting speed.
   */
  offTrack() {
    this._offTrackBoost = 0.8;
    if (!this._shot('offTrack', 0.35)) return;
    this._noiseBurst({
      dur: 0.45, type: 'lowpass', freq: 1100, freqEnd: 380, gain: 0.2,
    });
    this._noiseBurst({
      dur: 0.3, type: 'bandpass', freq: 1900, freqEnd: 900, q: 0.8, gain: 0.08, delay: 0.03,
    });
  }

  /**
   * Barrier / wall scrape: resonant bandpassed noise sweeping upward.
   * @param {number} intensity 0..1 (clamped)
   */
  scrape(intensity = 0.5) {
    const i = clamp01(intensity);
    if (i <= 0.01 || !this._shot('scrape', 0.25)) return;
    this._noiseBurst({
      dur: 0.22 + 0.25 * i, type: 'bandpass',
      freq: 850, freqEnd: 2300, q: 7, gain: 0.1 + 0.16 * i,
    });
    this._noiseBurst({
      dur: 0.18 + 0.2 * i, type: 'highpass', freq: 3800, gain: 0.05 * i,
    });
  }

  /**
   * Name dispatcher — the game's generic route: play('collision'),
   * play('countdown'), play('go'), play('lap'), play('finish'),
   * play('reset'), play('click')... Unknown names are silent no-ops.
   * @param {string} name @param {number} [arg] intensity where relevant
   */
  play(name, arg) {
    const i = Number.isFinite(arg) ? arg : undefined;
    switch (String(name || '').toLowerCase()) {
      case 'click': case 'select': case 'confirm': this.click(); break;
      case 'hover': this.hover(); break;
      case 'back': case 'cancel': this.back(); break;
      case 'error': case 'denied': this.error(); break;
      case 'countdown': case 'beep': this.countdownBeep(false); break;
      case 'go': case 'green': this.countdownBeep(true); break;
      case 'collision': case 'crash': case 'hit': this.crash(i ?? 0.65); break;
      case 'scrape': this.scrape(i ?? 0.5); break;
      case 'kerb': case 'curb': this.kerbRumble(i ?? 0.5); break;
      case 'offtrack': case 'off-track': this.offTrack(); break;
      case 'shift': case 'gear': this.shift(); break;
      case 'lap': this.lap(); break;
      case 'finish': case 'win': this.finish(); break;
      case 'reset': case 'respawn': this.reset(); break;
      default: break;
    }
  }

  /** Aliases matching the names the game actually emits. */
  collision(intensity = 0.65) { this.crash(intensity); }
  countdown() { this.countdownBeep(false); }
  go() { this.countdownBeep(true); }

  /** UI back/cancel: falling counterpart to click(). */
  back() {
    if (!this._shot('back', 0.05)) return;
    this._tone({ type: 'triangle', from: 720, to: 460, dur: 0.07, gain: 0.11 });
  }

  /** UI denied: short low double-buzz, unmistakably not a confirm. */
  error() {
    if (!this._shot('error', 0.15)) return;
    this._tone({ type: 'square', from: 196, to: 185, dur: 0.09, gain: 0.05 });
    this._tone({ type: 'square', from: 165, to: 156, dur: 0.12, gain: 0.05, delay: 0.1 });
  }

  /** Lap crossed: bright two-note chime (original pitches). */
  lap() {
    if (!this._shot('lap', 0.4)) return;
    this._tone({ type: 'sine', from: 784, to: 784, dur: 0.16, gain: 0.13, attack: 0.006 });
    this._tone({ type: 'sine', from: 1175, to: 1175, dur: 0.28, gain: 0.13, attack: 0.006, delay: 0.11 });
  }

  /** Finish: small rising arpeggio over a soft sub, no sample fanfare. */
  finish() {
    if (!this._shot('finish', 0.8)) return;
    [523, 659, 784, 1047].forEach((f, k) => {
      this._tone({ type: 'triangle', from: f, to: f, dur: 0.42, gain: 0.14, attack: 0.008, delay: k * 0.13 });
      this._tone({ type: 'sine', from: f * 2, to: f * 2, dur: 0.3, gain: 0.035, delay: k * 0.13 });
    });
    this._tone({ type: 'sine', from: 131, to: 131, dur: 0.8, gain: 0.1, attack: 0.02 });
  }

  /** Reset/respawn: downward whoosh + soft re-entry blip. */
  reset() {
    if (!this._shot('reset', 0.3)) return;
    this._noiseBurst({ dur: 0.32, type: 'bandpass', freq: 2400, freqEnd: 420, q: 1.4, gain: 0.13 });
    this._tone({ type: 'sine', from: 440, to: 660, dur: 0.14, gain: 0.08, delay: 0.22 });
  }

  // ---------------------------------------------------------------- internals

  _context() {
    if (this.ctx && this.ctx.state !== 'closed') return this.ctx;
    let ctx = null;
    try {
      ctx = getAudioContext();
    } catch {
      ctx = null;
    }
    if (!ctx || typeof ctx.createGain !== 'function') {
      this.ctx = null;
      return null;
    }
    this.ctx = ctx;
    this._noiseBuffer = null; // buffer belongs to the old context, if any
    return ctx;
  }

  _resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* stays suspended until a user gesture */ }
    }
  }

  _destination(ctx) {
    try {
      const bus = sfxGain() || masterGain(); // proper SFX bus -> limiter
      if (bus && typeof bus.connect === 'function') return bus;
    } catch { /* fall through to the context destination */ }
    return ctx.destination;
  }

  _noise(ctx) {
    if (this._noiseBuffer) return this._noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // White noise with a touch of low-frequency body (simple one-pole blend).
    let low = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      low = low * 0.72 + white * 0.28;
      data[i] = clamp(white * 0.78 + low * 0.55, -1, 1);
    }
    this._noiseBuffer = buffer;
    return buffer;
  }

  /** Looping noise source through a filter into a gain; returns the pieces. */
  _loop(ctx, { type, freq, q = 0.7, gain = 0, playbackRate = 1 }) {
    const src = ctx.createBufferSource();
    src.buffer = this._noise(ctx);
    src.loop = true;
    // Stagger start offsets so loops never phase-lock into a repeating pattern.
    src.playbackRate.value = playbackRate;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.out);
    src.start(0, Math.random() * 1.8);
    this._loops.push(src);
    return { src, filter, gain: g };
  }

  /**
   * Amplitude modulation: insert an AM gain (base 0.55, LFO depth 0.45) in
   * front of a loop's output gain so the sound pulses instead of droning.
   */
  _amLoop(ctx, opts, lfoFreq, lfoType = 'triangle') {
    const loop = this._loop(ctx, opts);
    // Re-route: filter -> am -> gain -> out (was filter -> gain -> out).
    loop.filter.disconnect();
    const am = ctx.createGain();
    am.gain.value = 0.55;
    loop.filter.connect(am).connect(loop.gain);
    const lfo = ctx.createOscillator();
    lfo.type = lfoType;
    lfo.frequency.value = lfoFreq;
    const depth = ctx.createGain();
    depth.gain.value = 0.45;
    lfo.connect(depth).connect(am.gain);
    lfo.start();
    this._loops.push(lfo);
    return { ...loop, am, lfo };
  }

  _buildGraph(ctx) {
    this.out = ctx.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(this._destination(ctx));
    this._loops = [];

    const tyre = this._loop(ctx, { type: 'bandpass', freq: 700, q: 3 });
    // Harmonic squeal layer sharing the tyre's character an octave up.
    const tyreHarmonicFilter = ctx.createBiquadFilter();
    tyreHarmonicFilter.type = 'bandpass';
    tyreHarmonicFilter.frequency.value = 1400;
    tyreHarmonicFilter.Q.value = 6;
    const tyreHarmonicGain = ctx.createGain();
    tyreHarmonicGain.gain.value = 0;
    const harmonicSrc = ctx.createBufferSource();
    harmonicSrc.buffer = this._noise(ctx);
    harmonicSrc.loop = true;
    harmonicSrc.playbackRate.value = 1.31;
    harmonicSrc.connect(tyreHarmonicFilter).connect(tyreHarmonicGain).connect(this.out);
    harmonicSrc.start(0, Math.random() * 1.8);
    this._loops.push(harmonicSrc);

    // Pan the scrub pair together (inserted between gains and out).
    let tyrePan = null;
    if (typeof ctx.createStereoPanner === 'function') {
      tyrePan = ctx.createStereoPanner();
      tyre.gain.disconnect(); tyreHarmonicGain.disconnect();
      tyre.gain.connect(tyrePan); tyreHarmonicGain.connect(tyrePan);
      tyrePan.connect(this.out);
      this._loops.push(tyrePan);
    }
    const road = this._loop(ctx, { type: 'bandpass', freq: 220, q: 0.6, playbackRate: 0.61 });
    const spray = this._loop(ctx, { type: 'highpass', freq: 2600, q: 0.4, playbackRate: 1.17 });
    const wind = this._loop(ctx, { type: 'lowpass', freq: 400, playbackRate: 0.83 });
    const whistle = this._loop(ctx, { type: 'bandpass', freq: 1400, q: 9, playbackRate: 1.43 });
    // Slow buffeting: LFO wobbles wind gain (depth driven in update()).
    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine'; windLfo.frequency.value = 0.37;
    const windLfoDepth = ctx.createGain(); windLfoDepth.gain.value = 0.05;
    windLfo.connect(windLfoDepth).connect(wind.gain.gain);
    windLfo.start();
    this._loops.push(windLfo);
    const kerb = this._amLoop(
      ctx, { type: 'bandpass', freq: 210, q: 0.8, playbackRate: 0.67 }, 12, 'square',
    );
    const rumble = this._amLoop(
      ctx, { type: 'lowpass', freq: 340, playbackRate: 0.53 }, 11, 'triangle',
    );

    this._nodes = {
      tyreFilter: tyre.filter,
      tyreGain: tyre.gain,
      tyreHarmonic: tyreHarmonicFilter,
      tyreHarmonicGain,
      tyrePan,
      roadFilter: road.filter,
      roadGain: road.gain,
      sprayGain: spray.gain,
      windFilter: wind.filter,
      windGain: wind.gain,
      windLfoDepth,
      whistleFilter: whistle.filter,
      whistleGain: whistle.gain,
      kerbGain: kerb.gain,
      kerbLfo: kerb.lfo,
      rumbleFilter: rumble.filter,
      rumbleGain: rumble.gain,
      rumbleLfo: rumble.lfo,
    };
  }

  _disconnect(nodes, loops, out) {
    for (const src of loops || []) {
      try { src.stop(); } catch { /* already stopped */ }
      try { src.disconnect(); } catch { /* already gone */ }
    }
    if (nodes) {
      for (const node of Object.values(nodes)) {
        try { node.disconnect(); } catch { /* already gone */ }
      }
    }
    if (out) {
      try { out.disconnect(); } catch { /* already gone */ }
    }
  }

  _teardown() {
    this._disconnect(this._nodes, this._loops, this.out);
    this._nodes = null;
    this._loops = [];
    this.out = null;
    this.running = false;
  }

  /**
   * Gate for one-shots: ensures the graph exists (a click is a user gesture,
   * so starting here is autoplay-safe) and enforces a per-sound rate limit.
   */
  _shot(name, minInterval) {
    if (!this.running && !this.start()) return false;
    this._resume();
    const now = this.ctx.currentTime;
    const last = this._lastShot[name];
    if (last !== undefined && now - last < minInterval) return false;
    this._lastShot[name] = now;
    return true;
  }

  _tone({ type = 'sine', from, to, dur, gain, attack = 0.004, delay = 0 }) {
    const ctx = this.ctx;
    if (!ctx || !this.out) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), t0);
    if (to && to !== from) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    osc.onended = () => {
      try { osc.disconnect(); g.disconnect(); } catch { /* already gone */ }
    };
  }

  _noiseBurst({ dur, type = 'lowpass', freq, freqEnd, q = 0.7, gain, delay = 0, attack = 0.005 }) {
    const ctx = this.ctx;
    if (!ctx || !this.out) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this._noise(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(clamp(freq, 30, 16000), t0);
    if (freqEnd && freqEnd !== freq) {
      filter.frequency.exponentialRampToValueAtTime(clamp(freqEnd, 30, 16000), t0 + dur);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.out);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
    src.onended = () => {
      try { src.disconnect(); filter.disconnect(); g.disconnect(); } catch { /* already gone */ }
    };
  }
}

export default Sfx;
