// sfx.js — original synthesized sound effects (WebAudio only, no samples).
//
// Continuous loops (started by start(), driven by update()):
//   tyre scrub/squeal  three noise layers: coarse scrub -> narrow squeal ->
//                      harmonic squeal, gain from slip angles & speed, pitch
//                      climbs with slip (progressive scrub -> squeal)
//   road / spray       rolling road noise + wet spray hiss
//   wind               lowpassed noise, gain ~ speed^1.8, aero whistle, plus
//                      a bandpass aero rush that fades in smoothly above 80 km/h
//   kerb rumble        AM noise with square/triangle harmonics plus a low
//                      FIA kerb-block thump pulse (on 'kerb' or kerbVib > 0)
//   off-track rumble   low AM rumble + gravel crunch + crisp pebble rattle
//   gearbox whine      quiet straight-cut triangle/sine whisper for gt3/formula
// One-shots: UI click / hover / back / deny blips, countdown red-light beeps
// and a distinct GO chord, gear-shift clunk, impact thud + noise burst scaled
// by impulse, kerb thump, off-track burst, barrier scrape, lap/finish chimes.
//
// Car class for the gearbox whine can be supplied via start(carDef),
// update(state, surface, dt, carDef), state.carClass/class, or setCar().
//
// Bus routing (audioContext.js): tyre layers -> tyreGain(); wind layers ->
// windGain(); UI blips -> uiGain(); everything else -> sfxGain(). All buses
// are flat siblings into masterGain(), so each family is attenuated once.
// `this.volume` is only a subsystem trim (default 1.0; settings live on the
// buses).
//
// Everything is defensive: with no AudioContext (headless, blocked, old
// browser) every method is a silent no-op. One-shots are rate-limited and
// all continuous parameters are smoothed to avoid zipper noise / clicks.
// stop() fades the loops, kills every tracked one-shot voice, and releases
// the whole graph (idempotent, and start()/update() can bring it back).

import {
  getAudioContext, masterGain, sfxGain, tyreGain, windGain, uiGain, unlockAudio,
} from './audioContext.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth a parameter toward a target without clicks. */
function smooth(param, value, ctx, tau = 0.08) {
  if (!param || !Number.isFinite(value)) return;
  try {
    param.setTargetAtTime(value, ctx.currentTime, tau);
  } catch {
    try { param.value = value; } catch { /* gone */ }
  }
}

export class Sfx {
  constructor() {
    this.ctx = null;
    this.out = null;       // general SFX trim -> sfxGain()
    this.tyreOut = null;   // tyre loop trim -> tyreGain()
    this.windOut = null;   // wind loop trim -> windGain()
    this.uiOut = null;     // UI blip trim -> uiGain()
    this.volume = 1;       // subsystem trim (keep 1.0; user levels live on buses)
    this.tyreSkidOnset = 133; // AC "tyre skid onset" percent, 50..200 (133 = stock)
    this.carClass = '';    // 'gt3' / 'formula' enables the straight-cut whine
    this.running = false;
    this._loops = [];      // loop sources + loop-stage nodes for teardown
    this._oneShots = new Set(); // live one-shot voices (sources, filters, gains)
    this._noiseBuffer = null;
    this._lastShot = Object.create(null); // name -> ctx time of last one-shot
    // Smoothed driving values (avoid jitter from raw physics state).
    this._speedKmh = 0;
    this._slip = 0;
    this._offTrackBoost = 0; // seconds of extra rumble after offTrack()
    this._gravelTimer = 0;   // countdown to next gravel pebble burst
    this._nodes = null;
    this._userStopped = false; // legacy flag; update() still auto-restarts after stop()
    this._lastAutoStart = 0;
    this._prevGear = null;
    this._prevSurface = null;
  }

  // ---------------------------------------------------------------- lifecycle

  /** Create/resume the context and start the continuous loops. Idempotent. */
  start(carDef) {
    if (carDef !== undefined && carDef !== null) this.setCar(carDef);
    this._userStopped = false;
    if (this.running && this._nodes) {
      this._resume();
      return true;
    }
    const ctx = this._context();
    if (!ctx) return false;
    // Drop anything left from a half-built graph or a previous context.
    this._releaseGraph({
      loops: this._loops,
      nodes: this._nodes,
      outs: [this.out, this.tyreOut, this.windOut, this.uiOut],
      oneShots: [...this._oneShots],
    });
    this._loops = [];
    this._nodes = null;
    this._oneShots.clear();
    this.out = this.tyreOut = this.windOut = this.uiOut = null;
    try {
      this._buildGraph(ctx);
    } catch {
      this._teardownNow();
      return false;
    }
    this.running = true;
    this._resume();
    return true;
  }

  /**
   * Fade the loops out and release every node, including one-shots still in
   * flight. Idempotent and safe to call from Game.destroy(); start() (or the
   * next update()) can bring SFX back afterwards.
   */
  stop() {
    this._userStopped = true;
    this._prevGear = null;
    this._prevSurface = null;
    this._speedKmh = 0;
    this._slip = 0;
    this._offTrackBoost = 0;
    this._gravelTimer = 0;
    if (!this.running && !this._nodes && !this._loops.length) {
      // Still release any stray one-shot voices.
      if (this._oneShots.size) {
        const stray = [...this._oneShots];
        this._oneShots.clear();
        this._releaseGraph({ loops: [], nodes: null, outs: [], oneShots: stray });
      }
      return this;
    }
    this.running = false;
    const ctx = this.ctx;
    const graph = {
      loops: this._loops,
      nodes: this._nodes,
      outs: [this.out, this.tyreOut, this.windOut, this.uiOut].filter(Boolean),
      oneShots: [...this._oneShots],
    };
    this._nodes = null;
    this._loops = [];
    this._oneShots.clear();
    this.out = null;
    this.tyreOut = null;
    this.windOut = null;
    this.uiOut = null;

    if (ctx && ctx.state !== 'closed' && graph.outs.length) {
      // Short fade, then tear down so stop() never clicks.
      for (const g of graph.outs) smooth(g.gain, 0, ctx, 0.018);
      if (typeof setTimeout === 'function') setTimeout(() => this._releaseGraph(graph), 140);
      else this._releaseGraph(graph);
    } else {
      this._releaseGraph(graph);
    }
    return this;
  }

  /** Alias for stop(), for teardown callers. */
  dispose() { return this.stop(); }

  /** Subsystem SFX trim, 0..1 (settings live on the audioContext buses). */
  setVolume(v) {
    this.volume = clamp01(v);
    if (this.ctx) {
      for (const g of [this.out, this.tyreOut, this.windOut, this.uiOut]) {
        if (g) smooth(g.gain, this.volume, this.ctx, 0.03);
      }
    }
  }

  /**
   * Tyre scrub/squeal onset percent (50..200; 133 = stock baseline).
   * Scales the slip-angle threshold in update(); safe without Web Audio.
   */
  setTyreSkidOnset(pct) {
    const n = Number(pct);
    if (Number.isFinite(n)) this.tyreSkidOnset = clamp(n, 50, 200);
    return this.tyreSkidOnset;
  }

  /**
   * Set the car class that drives the straight-cut gearbox whine. Safe to
   * call without Web Audio; unrecognised classes simply disable the whine.
   */
  setCarClass(cls) {
    if (typeof cls === 'string') this.carClass = cls.trim().toLowerCase();
    return this.carClass;
  }

  /** Convenience: pass a car definition (or bare class string). Node-safe. */
  setCar(carDef) {
    let cls = '';
    if (typeof carDef === 'string') cls = carDef;
    else if (carDef && typeof carDef === 'object') {
      cls = typeof carDef.class === 'string' ? carDef.class : '';
    }
    return this.setCarClass(cls);
  }

  // ------------------------------------------------------------ continuous

  /** Resume after a gesture / tab switch (game calls this generically). */
  resume() {
    this._resume();
    try { unlockAudio().catch(() => {}); } catch { /* ignore */ }
  }

  /**
   * Drive the loops from vehicle state.
   * @param {object} state  contract vehicle state (speedKmh, slipAngleF/R, ...)
   * @param {object|string} surface  surface sample {surface, grip, ...} or a name
   * @param {number} dt  frame delta, seconds
   */
  update(state, surface, dt, carDef) {
    if (!this.running || !this.ctx || !this._nodes) {
      // The game drives update() in-race and may not call start() itself:
      // bring the loops up here (throttled; also restarts after stop()).
      const nowMs = Date.now();
      if (nowMs - this._lastAutoStart > 300) {
        this._lastAutoStart = nowMs;
        this.start();
      }
      if (!this.running || !this.ctx || !this._nodes) return;
    }
    const ctx = this.ctx;
    const step = clamp(Number.isFinite(dt) && dt > 0 ? dt : 1 / 60, 0.001, 0.1);
    const s = state || {};
    const surfObj = surface && typeof surface === 'object' ? surface : null;
    const surfaceName =
      typeof surface === 'string' ? surface
      : (surfObj && surfObj.surface) || (typeof s.surface === 'string' ? s.surface : 'asphalt');

    // --- raw inputs, defensively derived ---
    let speedKmh = Number.isFinite(s.speedKmh) ? Math.abs(s.speedKmh) : NaN;
    if (!Number.isFinite(speedKmh)) {
      const vx = Number.isFinite(s.vx) ? s.vx : 0;
      const vz = Number.isFinite(s.vz) ? s.vz : 0;
      speedKmh = Math.hypot(vx, vz) * 3.6;
    }
    const travelKmh = speedKmh;
    const slipF = Math.abs(Number.isFinite(s.slipAngleF) ? s.slipAngleF : 0);
    const slipR = Math.abs(Number.isFinite(s.slipAngleR) ? s.slipAngleR : 0);
    // Longitudinal slip (wheelspin / lock-up) if a build provides it.
    const slipRatio = Math.abs(Number.isFinite(s.slipRatio) ? s.slipRatio : 0);
    // Handbrake locks the rear axle: audible scrub whenever rolling.
    const handbrakeSkid = s.handbrake && travelKmh > 10 ? 0.2 : 0;
    const slip = Math.max(slipF, slipR, slipRatio * 0.35, handbrakeSkid);

    // --- smooth toward raw values (fast attack, slower release for slip) ---
    const speedAlpha = 1 - Math.exp(-step / 0.12);
    this._speedKmh = lerp(this._speedKmh, speedKmh, speedAlpha);
    const slipTau = slip > this._slip ? 0.03 : 0.14;
    this._slip = lerp(this._slip, slip, 1 - Math.exp(-step / slipTau));
    if (this._offTrackBoost > 0) this._offTrackBoost = Math.max(0, this._offTrackBoost - step);

    const kmh = this._speedKmh;
    const speedNorm = clamp01(kmh / 300); // ~top speed of the fastest class
    const rolling = clamp01(kmh / 30); // sounds fade in once actually moving
    const n = this._nodes;
    const offRoad = surfaceName === 'grass' || surfaceName === 'gravel';

    // Car class: explicit setter, 4th arg, or state fields (first wins).
    let clsRaw = '';
    if (typeof carDef === 'string') clsRaw = carDef;
    else if (carDef && typeof carDef === 'object' && typeof carDef.class === 'string') {
      clsRaw = carDef.class;
    }
    if (!clsRaw) {
      const fromState = [s.carClass, s.vehicleClass, s.class, s.carDef && s.carDef.class];
      for (const c of fromState) {
        if (typeof c === 'string' && c) { clsRaw = c; break; }
      }
    }
    if (!clsRaw) clsRaw = this.carClass;
    const clsNorm = String(clsRaw || '').trim().toLowerCase();
    const straightCut = clsNorm === 'gt3' || clsNorm === 'formula';

    // Wetness: explicit wet surfaces, or reduced grip on asphalt (the
    // environment folds weather grip in: dry ~0.86-1.0, wet ~0.6-0.8).
    let wetness = (surfaceName === 'wet' || surfaceName === 'rain') ? 1 : 0;
    if (wetness === 0 && surfaceName === 'asphalt' && surfObj) {
      const grip = Number(surfObj.grip);
      if (Number.isFinite(grip) && grip > 0 && grip < 0.8) {
        wetness = clamp01((0.86 - grip) / 0.16);
      }
    }

    // --- tyre scrub -> squeal ------------------------------------------
    // Onset scales with the tyreSkidOnset percent: 50% starts around
    // 0.011 rad, stock 133% keeps 0.03 rad, 200% starts around 0.045 rad.
    // Ramp stays smooth over 0.22 rad above the onset.
    const skidPctRaw = Number(this.tyreSkidOnset);
    const skidPct = clamp(Number.isFinite(skidPctRaw) ? skidPctRaw : 133, 50, 200);
    const skidOnset = 0.03 * (skidPct / 133);
    const slipN = clamp01((this._slip - skidOnset) / 0.22);
    const surfaceTyre =
      offRoad ? (surfaceName === 'gravel' ? 0.2 : 0.13)
      : surfaceName === 'kerb' ? 0.78
      : surfaceName === 'pit' ? 0.82
      : 1;
    const scrubAmt = Math.pow(slipN, 0.8) * rolling * surfaceTyre;
    const squealAmt = Math.pow(slipN, 1.9) * rolling * surfaceTyre;
    const harmonicAmt = Math.pow(slipN, 2.5) * rolling * surfaceTyre;
    // Coarse scrub band stays low; squeal band climbs with slip into a tone.
    const scrubFreq = clamp(360 + this._slip * 1250 + speedNorm * 240, 320, 1400);
    const squealFreq = clamp(720 + this._slip * 2900 + speedNorm * 560, 640, 2650)
      * (1 - 0.06 * wetness);
    smooth(n.tyreGain.gain, 0.21 * scrubAmt, ctx, 0.05);
    smooth(n.tyreFilter.frequency, scrubFreq, ctx, 0.06);
    smooth(n.tyreFilter.Q, 1.2 + slipN * 2.6, ctx, 0.1);
    smooth(n.tyreSquealGain.gain, 0.16 * squealAmt, ctx, 0.045);
    smooth(n.tyreSquealFilter.frequency, squealFreq, ctx, 0.06);
    smooth(n.tyreSquealFilter.Q, 4.5 + slipN * 9, ctx, 0.1);
    smooth(n.tyreHarmonic.frequency, squealFreq * 2.03, ctx, 0.06);
    smooth(n.tyreHarmonic.Q, 6 + slipN * 8, ctx, 0.1);
    smooth(n.tyreHarmonicGain.gain, 0.08 * harmonicAmt, ctx, 0.05);
    // Scrub sits toward the loaded side; signed slip / lateral g drive pan.
    const signedSlip = (Number.isFinite(s.slipAngleR) ? s.slipAngleR : 0)
      - (Number.isFinite(s.slipAngleF) ? s.slipAngleF : 0);
    const gLat = Number.isFinite(s.gLat) ? s.gLat : 0;
    if (n.tyrePan) smooth(n.tyrePan.pan, clamp(signedSlip * 1.6 - gLat * 0.05, -0.55, 0.55), ctx, 0.09);

    // --- rolling road noise + wet spray (always there once moving) -----
    const roadBase = surfaceName === 'gravel' ? 0.15 : surfaceName === 'grass' ? 0.065
      : surfaceName === 'kerb' ? 0.12 : surfaceName === 'pit' ? 0.06
      : wetness > 0.3 ? 0.08 : 0.05;
    smooth(n.roadGain.gain, roadBase * Math.pow(speedNorm, 0.7) * rolling, ctx, 0.12);
    smooth(n.roadFilter.frequency, 140 + speedNorm * 560 + (surfaceName === 'gravel' ? 140 : 0), ctx, 0.15);
    smooth(n.sprayGain.gain, wetness * 0.085 * Math.pow(speedNorm, 1.2) * rolling, ctx, wetness > 0 ? 0.1 : 0.25);

    // --- gear-change clunk + surface-entry thumps (edges, rate-limited) -
    const gear = Number.isFinite(s.gear) ? s.gear : null;
    if (gear !== null && this._prevGear !== null && gear !== this._prevGear && kmh > 6) this.shift();
    if (gear !== null) this._prevGear = gear;
    if (surfaceName !== this._prevSurface) {
      if (surfaceName === 'kerb' && kmh > 12) this.kerbRumble(clamp01(kmh / 160));
      else if (offRoad && kmh > 18) this.offTrack();
      this._prevSurface = surfaceName;
    }

    // --- wind: smooth speed rush (gain ~ speed^1.8, brighter with speed) -
    const windLevel = 0.24 * Math.pow(speedNorm, 1.8) + 0.004 * rolling;
    smooth(n.windGain.gain, windLevel, ctx, 0.18);
    smooth(n.windFilter.frequency, 220 + 1500 * Math.pow(speedNorm, 1.15), ctx, 0.2);
    // Aero whistle only wakes up at real speed; buffeting depth grows with it.
    const whistleAmt = clamp01((kmh - 140) / 140);
    smooth(n.whistleGain.gain, 0.03 * whistleAmt * whistleAmt, ctx, 0.25);
    smooth(n.whistleFilter.frequency, 900 + speedNorm * 1700, ctx, 0.3);
    if (n.windLfoDepth) smooth(n.windLfoDepth.gain, windLevel * 0.42, ctx, 0.4);
    // Aero rush: extra bandpass air noise that only appears above ~80 km/h
    // and rises smoothly with speed (subtle, wind bus).
    const aeroAmt = clamp01((kmh - 80) / 170);
    smooth(n.aeroGain.gain, 0.07 * Math.pow(aeroAmt, 1.35), ctx, 0.25);
    smooth(n.aeroFilter.frequency, 480 + aeroAmt * 1650 + speedNorm * 220, ctx, 0.3);

    // --- straight-cut gearbox whine (gt3/formula only, whisper quiet) ---
    const rpmRaw = Number.isFinite(s.rpm) ? Math.max(0, s.rpm) : 0;
    const gearRaw = Number.isFinite(s.gear) ? Math.max(0, s.gear) : 0;
    const whineDrive = straightCut
      ? clamp01((rpmRaw - 900) / 8500) * clamp01((kmh - 25) / 130)
        * (0.55 + 0.45 * rolling)
      : 0;
    const whineFreq = clamp(
      rpmRaw * 0.5 * (1 + 0.025 * Math.min(gearRaw, 7)),
      420,
      5600,
    );
    smooth(n.gearboxOsc.frequency, whineFreq, ctx, 0.045);
    smooth(n.gearboxHarm.frequency, whineFreq * 2.015, ctx, 0.045);
    smooth(n.gearboxFilter.frequency, clamp(whineFreq * 0.6, 380, 3200), ctx, 0.12);
    smooth(n.gearboxGain.gain, straightCut ? 0.022 * whineDrive : 0, ctx, straightCut ? 0.09 : 0.16);

    // --- kerb rumble: AM noise + harmonics + low FIA thump pulses -------
    const kerbVib = Number.isFinite(s.kerbVib) && s.kerbVib > 0 ? clamp01(s.kerbVib) : 0;
    const onKerbSurface = surfaceName === 'kerb';
    const onKerb = (onKerbSurface || kerbVib > 0) && kmh > 4;
    const kerbMix = onKerbSurface ? 1 : kerbVib;
    const kerbAmt = onKerb ? kerbMix * clamp01(kmh / 90) * (0.45 + 0.55 * rolling) : 0;
    smooth(n.kerbGain.gain, 0.19 * kerbAmt, ctx, onKerb ? 0.03 : 0.07);
    smooth(n.kerbHarmGain.gain, 0.085 * kerbAmt * (0.55 + 0.45 * speedNorm), ctx, onKerb ? 0.035 : 0.07);
    smooth(n.kerbHighGain.gain, 0.04 * kerbAmt * speedNorm, ctx, onKerb ? 0.035 : 0.07);
    // ~1 m FIA kerb blocks: thumps at speed(m/s), capped to a fast buzz.
    const kerbRate = clamp(kmh / 3.2, 5, 34);
    const kerbThumpAmt = onKerb
      ? kerbMix * Math.pow(clamp01(kmh / 180), 0.7) * (0.5 + 0.5 * rolling)
      : 0;
    smooth(n.kerbLfo.frequency, kerbRate, ctx, 0.08);
    smooth(n.kerbHarmLfo.frequency, kerbRate * 1.01, ctx, 0.08);
    smooth(n.kerbHighLfo.frequency, kerbRate * 0.995, ctx, 0.08);
    smooth(n.kerbThumpLfo.frequency, kerbRate, ctx, 0.06);
    smooth(n.kerbThumpGain.gain, 0.26 * kerbThumpAmt, ctx, onKerb ? 0.025 : 0.08);
    smooth(n.kerbSubLfo.frequency, kerbRate, ctx, 0.06);
    smooth(n.kerbSubOsc.frequency, clamp(70 + kerbRate * 0.75, 70, 118), ctx, 0.12);
    smooth(n.kerbSubGain.gain, 0.12 * kerbThumpAmt, ctx, onKerb ? 0.03 : 0.08);

    // --- off-track rumble: grass is soft/low, gravel is louder/crunchier
    const boost = this._offTrackBoost > 0 ? 0.6 : 0;
    let rumbleGain = 0;
    let crunchGain = 0;
    if (kmh > 2 && (offRoad || boost > 0)) {
      const speedR = clamp01(kmh / 70);
      if (surfaceName === 'gravel') {
        rumbleGain = 0.21 * speedR * rolling;
        crunchGain = 0.075 * Math.pow(speedR, 0.7) * rolling;
      } else if (surfaceName === 'grass') {
        rumbleGain = 0.10 * speedR * rolling;
        crunchGain = 0.014 * speedR * rolling;
      } else {
        rumbleGain = boost * 0.055 * rolling;
        crunchGain = boost * 0.02 * rolling;
      }
    }
    smooth(n.rumbleGain.gain, rumbleGain, ctx, offRoad ? 0.04 : 0.09);
    smooth(n.crunchGain.gain, crunchGain, ctx, offRoad ? 0.04 : 0.09);
    smooth(
      n.rumbleFilter.frequency,
      surfaceName === 'gravel' ? 620 : surfaceName === 'grass' ? 280 : 360,
      ctx,
      0.1,
    );
    const rumbleRate = clamp(7 + kmh / 8, 7, 24);
    smooth(n.rumbleLfo.frequency, rumbleRate, ctx, 0.1);
    smooth(n.crunchLfo.frequency, rumbleRate * 1.35 + 2, ctx, 0.1);

    // --- gravel: crisp speed-scaled pebble rattle bed + discrete bursts --
    const onGravel = surfaceName === 'gravel' && kmh > 6;
    const gravelSpeed = clamp01(kmh / 140);
    const gravelRattleAmt = onGravel
      ? Math.pow(gravelSpeed, 0.85) * (0.45 + 0.55 * rolling)
      : 0;
    smooth(n.gravelRattleGain.gain, 0.085 * gravelRattleAmt, ctx, onGravel ? 0.035 : 0.08);
    smooth(n.gravelRattleLfo.frequency, clamp(16 + kmh / 5.5, 16, 46), ctx, 0.1);
    if (onGravel && kmh > 12) {
      this._gravelTimer -= step;
      if (this._gravelTimer <= 0) {
        this._pebbleRattle(clamp01(kmh / 170));
        this._gravelTimer = clamp(0.3 / Math.sqrt(Math.max(kmh, 25) / 20), 0.035, 0.2)
          * (0.7 + Math.random() * 0.6);
      }
    } else {
      this._gravelTimer = 0;
    }
  }

  // -------------------------------------------------------------- one-shots

  /** UI confirm click: short filtered blip on the UI bus. */
  click() {
    if (!this._shot('click', 0.04)) return;
    this._tone({ type: 'triangle', from: 1350, to: 860, dur: 0.055, gain: 0.14, ui: true });
    this._noiseBurst({
      dur: 0.03, type: 'highpass', freq: 3200, gain: 0.05, ui: true,
    });
  }

  /** UI hover tick: quieter, softer than click(). */
  hover() {
    if (!this._shot('hover', 0.06)) return;
    this._tone({ type: 'sine', from: 880, to: 990, dur: 0.035, gain: 0.045, ui: true });
  }

  /**
   * Countdown beep. Red lights (final=false): crisp short beep, `step` 1..5
   * may step the pitch slightly for successive lights. GO (final=true): a
   * distinct, longer bright fifth chord over a low root.
   */
  countdownBeep(final = false, step) {
    if (final) {
      if (!this._shot('beepFinal', 0.18)) return;
      this._tone({ type: 'sine', from: 880, to: 880, dur: 0.62, gain: 0.24, attack: 0.004 });
      this._tone({ type: 'triangle', from: 1318.51, to: 1318.51, dur: 0.56, gain: 0.085, attack: 0.004 });
      this._tone({ type: 'sine', from: 1760, to: 1760, dur: 0.42, gain: 0.05, attack: 0.004 });
      this._tone({ type: 'sine', from: 110, to: 110, dur: 0.55, gain: 0.1, attack: 0.01 });
      this._tone({ type: 'sine', from: 220, to: 220, dur: 0.35, gain: 0.05, attack: 0.008 });
      return;
    }
    if (!this._shot('beep', 0.12)) return;
    const s = Number.isFinite(step) ? clamp(Math.round(step), 1, 5) : 1;
    const freq = 640 + (s - 1) * 16;
    this._tone({ type: 'sine', from: freq, to: freq, dur: 0.2, gain: 0.2, attack: 0.004 });
    this._tone({ type: 'triangle', from: freq * 2, to: freq * 2, dur: 0.14, gain: 0.06, attack: 0.004 });
    this._tone({ type: 'sine', from: freq * 3, to: freq * 3, dur: 0.09, gain: 0.022, attack: 0.003 });
    this._noiseBurst({ dur: 0.018, type: 'highpass', freq: 4800, gain: 0.018, attack: 0.002 });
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
   * Crash: sub thud + broadband burst + delayed crunch, scaled by impulse.
   * @param {number} intensity 0..1 (impulse; clamped)
   */
  crash(intensity = 0.6) {
    const i = clamp01(intensity);
    if (i <= 0.01 || !this._shot('crash', 0.16)) return;
    const g = 0.25 + 0.75 * i;
    this._tone({ type: 'sine', from: 98 + 38 * i, to: 32, dur: 0.32 + 0.32 * i, gain: 0.58 * g });
    this._noiseBurst({
      dur: 0.3 + 0.45 * i, type: 'lowpass',
      freq: 2600 + 2400 * i, freqEnd: 170, gain: 0.5 * g,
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
    this._noiseBurst({
      dur: 0.12, type: 'bandpass', freq: 560, freqEnd: 380, q: 1.4,
      gain: 0.1 * (0.35 + 0.65 * i),
    });
  }

  /**
   * Short crisp gravel pebble bursts (2-5 kHz bandpassed noise ticks).
   * update() gates the cadence by speed; each burst scales with intensity.
   */
  _pebbleRattle(intensity = 0.5) {
    if (!this.ctx || !this.out) return;
    const i = clamp01(intensity);
    if (i <= 0.02) return;
    const bursts = 1 + Math.floor(Math.random() * (i > 0.55 ? 3 : 2));
    let delay = 0;
    for (let k = 0; k < bursts; k++) {
      const f0 = 2100 + Math.random() * 2600;
      this._noiseBurst({
        dur: 0.016 + Math.random() * 0.026,
        type: 'bandpass',
        freq: f0,
        freqEnd: f0 * (0.55 + Math.random() * 0.4),
        q: 2.4 + Math.random() * 2.6,
        gain: (0.022 + 0.052 * i) * (0.65 + Math.random() * 0.55) * Math.pow(0.7, k),
        delay,
        attack: 0.0015,
      });
      delay += 0.011 + Math.random() * 0.026;
    }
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
   * @param {string} name @param {number} [arg] intensity / countdown step
   */
  play(name, arg) {
    const i = Number.isFinite(arg) ? arg : undefined;
    switch (String(name || '').toLowerCase()) {
      case 'click': case 'select': case 'confirm': this.click(); break;
      case 'hover': this.hover(); break;
      case 'back': case 'cancel': this.back(); break;
      case 'error': case 'denied': this.error(); break;
      case 'countdown': case 'beep': this.countdownBeep(false, i); break;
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
    this._tone({ type: 'triangle', from: 720, to: 460, dur: 0.07, gain: 0.11, ui: true });
  }

  /** UI denied: short low double-buzz, unmistakably not a confirm. */
  error() {
    if (!this._shot('error', 0.15)) return;
    this._tone({ type: 'square', from: 196, to: 185, dur: 0.09, gain: 0.05, ui: true });
    this._tone({ type: 'square', from: 165, to: 156, dur: 0.12, gain: 0.05, delay: 0.1, ui: true });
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
      if (bus && typeof bus.connect === 'function' && (!bus.context || bus.context === ctx)) return bus;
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
  _loop(ctx, { type, freq, q = 0.7, gain = 0, playbackRate = 1 }, dest = this.out) {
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
    src.connect(filter).connect(g).connect(dest);
    src.start(0, Math.random() * 1.8);
    this._loops.push(src, filter, g);
    return { src, filter, gain: g };
  }

  /**
   * Amplitude modulation: insert an AM gain (base 0.55, LFO depth 0.45) in
   * front of a loop's output gain so the sound pulses instead of droning.
   */
  _amLoop(ctx, opts, lfoFreq, lfoType = 'triangle', dest = this.out) {
    const loop = this._loop(ctx, opts, dest);
    // Re-route: filter -> am -> gain -> dest (was filter -> gain -> dest).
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
    this._loops.push(am, lfo, depth);
    return { ...loop, am, lfo, depth };
  }

  _buildGraph(ctx) {
    const sfxDest = this._destination(ctx);
    const fallbackDest = () => {
      try {
        const mg = masterGain();
        if (mg && typeof mg.connect === 'function' && (!mg.context || mg.context === ctx)) return mg;
      } catch { /* ignore */ }
      return ctx.destination;
    };
    const resolveBus = (getter) => {
      try {
        const b = getter();
        if (b && typeof b.connect === 'function' && (!b.context || b.context === ctx)) return b;
      } catch { /* ignore */ }
      return sfxDest || fallbackDest();
    };
    this.out = ctx.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(sfxDest);
    this.tyreOut = ctx.createGain();
    this.tyreOut.gain.value = this.volume;
    this.tyreOut.connect(resolveBus(tyreGain));
    this.windOut = ctx.createGain();
    this.windOut.gain.value = this.volume;
    this.windOut.connect(resolveBus(windGain));
    this.uiOut = ctx.createGain();
    this.uiOut.gain.value = this.volume;
    this.uiOut.connect(resolveBus(uiGain));
    this._loops = [];

    // --- tyre layers (tyre bus): coarse scrub, narrow squeal, harmonic ---
    const tyre = this._loop(ctx, { type: 'bandpass', freq: 520, q: 1.6 }, this.tyreOut);
    const tyreSqueal = this._loop(ctx, { type: 'bandpass', freq: 1100, q: 6, playbackRate: 1.19 }, this.tyreOut);
    const harmonicSrc = ctx.createBufferSource();
    harmonicSrc.buffer = this._noise(ctx);
    harmonicSrc.loop = true;
    harmonicSrc.playbackRate.value = 1.31;
    const tyreHarmonic = ctx.createBiquadFilter();
    tyreHarmonic.type = 'bandpass';
    tyreHarmonic.frequency.value = 2200;
    tyreHarmonic.Q.value = 9;
    const tyreHarmonicGain = ctx.createGain();
    tyreHarmonicGain.gain.value = 0;
    harmonicSrc.connect(tyreHarmonic).connect(tyreHarmonicGain).connect(this.tyreOut);
    harmonicSrc.start(0, Math.random() * 1.8);
    this._loops.push(harmonicSrc, tyreHarmonic, tyreHarmonicGain);

    // Pan the squeal pair together (scrub core stays centred for body).
    let tyrePan = null;
    if (typeof ctx.createStereoPanner === 'function') {
      tyrePan = ctx.createStereoPanner();
      tyre.gain.disconnect();
      tyreSqueal.gain.disconnect();
      tyreHarmonicGain.disconnect();
      tyre.gain.connect(tyrePan);
      tyreSqueal.gain.connect(tyrePan);
      tyreHarmonicGain.connect(tyrePan);
      tyrePan.connect(this.tyreOut);
      this._loops.push(tyrePan);
    }

    // --- wind layers (wind bus): rush + aero whistle + slow buffeting ---
    const wind = this._loop(ctx, { type: 'lowpass', freq: 320, q: 0.5, playbackRate: 0.83 }, this.windOut);
    const whistle = this._loop(ctx, { type: 'bandpass', freq: 1300, q: 9, playbackRate: 1.43 }, this.windOut);
    const aeroRush = this._loop(
      ctx, { type: 'bandpass', freq: 650, q: 0.6, playbackRate: 0.92 }, this.windOut,
    );
    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine'; windLfo.frequency.value = 0.37;
    const windLfoDepth = ctx.createGain(); windLfoDepth.gain.value = 0.04;
    windLfo.connect(windLfoDepth).connect(wind.gain.gain);
    windLfo.start();
    this._loops.push(windLfo, windLfoDepth);

    // --- general SFX layers (sfx bus) -----------------------------------
    const road = this._loop(ctx, { type: 'bandpass', freq: 220, q: 0.6, playbackRate: 0.61 });
    const spray = this._loop(ctx, { type: 'highpass', freq: 2600, q: 0.4, playbackRate: 1.17 });

    // Kerb rumble with two harmonic layers (fundamental + 2nd + 4th partials).
    const kerb = this._amLoop(
      ctx, { type: 'bandpass', freq: 205, q: 0.8, playbackRate: 0.67 }, 12, 'square',
    );
    const kerbHarm = this._amLoop(
      ctx, { type: 'bandpass', freq: 430, q: 1.1, playbackRate: 0.79 }, 12.12, 'square',
    );
    const kerbHigh = this._amLoop(
      ctx, { type: 'bandpass', freq: 880, q: 1.4, playbackRate: 0.91 }, 11.94, 'triangle',
    );
    // FIA kerb-block thump: lowpassed noise pulse + sub sine knock, both
    // chopped at the speed-proportional kerb block rate in update().
    const kerbThump = this._amLoop(
      ctx, { type: 'lowpass', freq: 150, q: 1.6, playbackRate: 0.46 }, 16, 'square',
    );
    const kerbSubOsc = ctx.createOscillator();
    kerbSubOsc.type = 'sine';
    kerbSubOsc.frequency.value = 82;
    const kerbSubPulse = ctx.createGain();
    kerbSubPulse.gain.value = 0.55;
    const kerbSubLfo = ctx.createOscillator();
    kerbSubLfo.type = 'square';
    kerbSubLfo.frequency.value = 16;
    const kerbSubLfoDepth = ctx.createGain();
    kerbSubLfoDepth.gain.value = 0.45;
    const kerbSubGain = ctx.createGain();
    kerbSubGain.gain.value = 0;
    kerbSubLfo.connect(kerbSubLfoDepth).connect(kerbSubPulse.gain);
    kerbSubOsc.connect(kerbSubPulse).connect(kerbSubGain).connect(this.out);
    kerbSubOsc.start();
    kerbSubLfo.start();
    this._loops.push(kerbSubOsc, kerbSubLfo, kerbSubPulse, kerbSubLfoDepth, kerbSubGain);

    // Off-track: low rumble + brighter gravel crunch layer + crisp pebble bed.
    const rumble = this._amLoop(
      ctx, { type: 'lowpass', freq: 340, playbackRate: 0.53 }, 11, 'triangle',
    );
    const crunch = this._amLoop(
      ctx, { type: 'bandpass', freq: 1500, q: 0.8, playbackRate: 1.27 }, 15, 'triangle',
    );
    const gravelRattle = this._amLoop(
      ctx, { type: 'bandpass', freq: 3400, q: 1.6, playbackRate: 1.37 }, 24, 'triangle',
    );

    // Straight-cut gearbox whine (gt3/formula only): triangle fundamental
    // plus a quiet sine overtone, faded in/out by update().
    const gearboxOsc = ctx.createOscillator();
    gearboxOsc.type = 'triangle';
    gearboxOsc.frequency.value = 1400;
    const gearboxHarm = ctx.createOscillator();
    gearboxHarm.type = 'sine';
    gearboxHarm.frequency.value = 2800;
    const gearboxHarmGain = ctx.createGain();
    gearboxHarmGain.gain.value = 0.28;
    const gearboxFilter = ctx.createBiquadFilter();
    gearboxFilter.type = 'highpass';
    gearboxFilter.frequency.value = 700;
    gearboxFilter.Q.value = 0.5;
    const gearboxGain = ctx.createGain();
    gearboxGain.gain.value = 0;
    gearboxOsc.connect(gearboxFilter);
    gearboxHarm.connect(gearboxHarmGain).connect(gearboxFilter);
    gearboxFilter.connect(gearboxGain).connect(this.out);
    gearboxOsc.start();
    gearboxHarm.start();
    this._loops.push(
      gearboxOsc, gearboxHarm, gearboxHarmGain, gearboxFilter, gearboxGain,
    );

    this._nodes = {
      tyreFilter: tyre.filter,
      tyreGain: tyre.gain,
      tyreSquealFilter: tyreSqueal.filter,
      tyreSquealGain: tyreSqueal.gain,
      tyreHarmonic,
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
      aeroFilter: aeroRush.filter,
      aeroGain: aeroRush.gain,
      gearboxOsc,
      gearboxHarm,
      gearboxFilter,
      gearboxGain,
      kerbGain: kerb.gain,
      kerbHarmGain: kerbHarm.gain,
      kerbHighGain: kerbHigh.gain,
      kerbLfo: kerb.lfo,
      kerbHarmLfo: kerbHarm.lfo,
      kerbHighLfo: kerbHigh.lfo,
      kerbThumpGain: kerbThump.gain,
      kerbThumpLfo: kerbThump.lfo,
      kerbSubOsc,
      kerbSubLfo,
      kerbSubGain,
      rumbleFilter: rumble.filter,
      rumbleGain: rumble.gain,
      rumbleLfo: rumble.lfo,
      crunchGain: crunch.gain,
      crunchLfo: crunch.lfo,
      gravelRattleGain: gravelRattle.gain,
      gravelRattleLfo: gravelRattle.lfo,
    };
  }

  /** Stop + disconnect every node in a captured graph (loops, one-shots, outs). */
  _releaseGraph(graph) {
    if (!graph) return;
    const all = [];
    if (graph.loops) for (const n of graph.loops) if (n) all.push(n);
    if (graph.nodes) for (const n of Object.values(graph.nodes)) if (n) all.push(n);
    if (graph.oneShots) for (const n of graph.oneShots) if (n) all.push(n);
    if (graph.outs) for (const n of graph.outs) if (n) all.push(n);
    for (const n of all) {
      if (typeof n.stop === 'function') { try { n.stop(); } catch { /* already stopped */ } }
    }
    for (const n of all) {
      if (typeof n.disconnect === 'function') { try { n.disconnect(); } catch { /* already gone */ } }
    }
  }

  _teardownNow() {
    const graph = {
      loops: this._loops,
      nodes: this._nodes,
      outs: [this.out, this.tyreOut, this.windOut, this.uiOut].filter(Boolean),
      oneShots: [...this._oneShots],
    };
    this._loops = [];
    this._nodes = null;
    this._oneShots.clear();
    this.out = this.tyreOut = this.windOut = this.uiOut = null;
    this.running = false;
    this._releaseGraph(graph);
  }

  /** Track a one-shot voice so stop() can always release it. */
  _track(src, ...nodes) {
    const list = [src, ...nodes].filter(Boolean);
    for (const n of list) this._oneShots.add(n);
    const cleanup = () => {
      for (const n of list) {
        this._oneShots.delete(n);
        try { n.disconnect(); } catch { /* already gone */ }
      }
    };
    if (src && 'onended' in src) src.onended = cleanup;
    else if (typeof setTimeout === 'function') setTimeout(cleanup, 2500);
  }

  /**
   * Gate for one-shots: ensures the graph exists (a click is a user gesture,
   * so starting here is autoplay-safe) and enforces a per-sound rate limit.
   */
  _shot(name, minInterval) {
    if (!this.running && !this.start()) return false;
    this._resume();
    if (!this.ctx) return false;
    const now = this.ctx.currentTime;
    const last = this._lastShot[name];
    if (last !== undefined && now - last < minInterval && now >= last) return false;
    this._lastShot[name] = now;
    return true;
  }

  _pickDest(ui) {
    const dest = ui ? (this.uiOut || this.out) : this.out;
    return dest || null;
  }

  _tone({ type = 'sine', from, to, dur, gain, attack = 0.004, delay = 0, ui = false }) {
    const ctx = this.ctx;
    const dest = this._pickDest(ui);
    if (!ctx || !dest) return;
    try {
      const t0 = ctx.currentTime + delay;
      const d = Math.max(0.01, Number.isFinite(dur) ? dur : 0.1);
      const a = clamp(Number.isFinite(attack) ? attack : 0.004, 0.001, d * 0.5);
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, from), t0);
      if (to && to !== from) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + d);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      osc.connect(g).connect(dest);
      osc.start(t0);
      osc.stop(t0 + d + 0.05);
      this._track(osc, g);
    } catch { /* ignore */ }
  }

  _noiseBurst({ dur, type = 'lowpass', freq, freqEnd, q = 0.7, gain, delay = 0, attack = 0.005, ui = false }) {
    const ctx = this.ctx;
    const dest = this._pickDest(ui);
    if (!ctx || !dest) return;
    try {
      const t0 = ctx.currentTime + delay;
      const d = Math.max(0.01, Number.isFinite(dur) ? dur : 0.1);
      const a = clamp(Number.isFinite(attack) ? attack : 0.005, 0.001, d * 0.5);
      const src = ctx.createBufferSource();
      src.buffer = this._noise(ctx);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(clamp(freq, 30, 16000), t0);
      if (freqEnd && freqEnd !== freq) {
        filter.frequency.exponentialRampToValueAtTime(clamp(freqEnd, 30, 16000), t0 + d);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      src.connect(filter).connect(g).connect(dest);
      src.start(t0, Math.random() * 1.5);
      src.stop(t0 + d + 0.05);
      this._track(src, filter, g);
    } catch { /* ignore */ }
  }
}

export default Sfx;
