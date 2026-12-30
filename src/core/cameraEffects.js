// cameraEffects.js — camera shake / rumble / FOV-kick / g-force hints.
//
// Pure math, no three.js import, no Math.random: all "noise" is summed sines
// with integrated phase, so motion is smooth, deterministic for a given input
// sequence, and free of per-frame jitter.
//
// How the camera rig should apply the result (offsets are camera-local):
//   const fx = effects.update(dt, state.speedKmh, state.gLat, state.gLong, surface);
//   camera.position.addScaledVector(camRight, fx.shakeX); // metres, + = right
//   camera.position.addScaledVector(camUp,    fx.shakeY); // metres, + = up
//   camera.rotateZ(fx.shakeRoll);                          // radians, + = CCW from behind
//   camera.fov = baseFov + fx.fovKick;                     // degrees, 0..3 default
//   camera.updateProjectionMatrix(); // only when fov changed meaningfully
//
// Tuning is deliberately restrained, AC-like: the rig already adds its own
// speed-FOV and g-roll, so these defaults are the subtle top-up (a degree or
// two of FOV at speed, <1 degree of g-roll), not an arcade kick. Raise
// maxFovKick / the *Scale options if a rig applies nothing of its own.
//
// Sign conventions (flip the matching *Scale option negative if your physics
// uses the opposite sign):
//   gLat  > 0  lateral acceleration toward the car's right (turning right).
//              The camera rolls outward (top leaning left, +roll) and shifts
//              slightly left, like an occupant being thrown outward.
//   gLong > 0  accelerating (FOV widens, slight seat squat);
//              gLong < 0  braking (FOV kick eases off).
//
// `surface` accepts either a string ('asphalt' | 'kerb' | 'grass' | 'gravel'
// | 'pit') or a contract surface-sample object ({ surface: 'kerb', ... }).

// ---------------------------------------------------------------------------
// Small numeric helpers (all NaN-safe)
// ---------------------------------------------------------------------------

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

// 0 at/below edge0, 1 at/above edge1, smooth S-curve between.
function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Frame-rate independent exponential smoothing factor for time constant tau.
function expAlpha(dt, tau) {
  return tau <= 0 ? 1 : 1 - Math.exp(-dt / tau);
}

// Summed-sine pseudo-noise in [-1, 1]. `phase` is an integrated phase in
// radians; incommensurate multipliers + fixed offsets decorrelate channels
// (pass different offsets for x / y / roll) without any randomness.
function sineNoise(phase, offset) {
  return (
    Math.sin(phase + offset) +
    0.6 * Math.sin(phase * 1.73 + offset * 2.17 + 1.3) +
    0.35 * Math.sin(phase * 2.91 + offset * 3.71 + 4.1)
  ) / 1.95;
}

// Per-surface rumble character: amplitudes in metres / radians, base Hz.
// Asphalt and pit lane are smooth; kerbs buzz fast, grass thumps slow,
// gravel is the roughest. Unknown surfaces fall back to asphalt.
const SURFACE_RUMBLE = {
  asphalt: { ampX: 0, ampY: 0, ampRoll: 0, freqHz: 16 },
  pit: { ampX: 0, ampY: 0, ampRoll: 0, freqHz: 16 },
  // Frequencies stay below ~17 Hz: faster buzz aliases against a 60 Hz
  // frame into visible judder rather than reading as vibration.
  kerb: { ampX: 0.0055, ampY: 0.0095, ampRoll: 0.0045, freqHz: 17 },
  grass: { ampX: 0.011, ampY: 0.016, ampRoll: 0.008, freqHz: 7.5 },
  gravel: { ampX: 0.014, ampY: 0.021, ampRoll: 0.01, freqHz: 11.5 },
  // Aliases, in case a track sampler grows extra surface names.
  curb: { ampX: 0.0055, ampY: 0.0095, ampRoll: 0.0045, freqHz: 17 },
  dirt: { ampX: 0.011, ampY: 0.016, ampRoll: 0.008, freqHz: 7.5 },
  sand: { ampX: 0.013, ampY: 0.018, ampRoll: 0.009, freqHz: 10 },
};

const MAX_SHAKE_M = 0.09; // hard bound on shakeX / shakeY, metres
const MAX_ROLL_RAD = 0.14; // hard bound on shakeRoll, ~8 degrees
const GOLDEN_ANGLE = 2.399963229728653; // deterministic impact directions

export class CameraEffects {
  /**
   * @param {object} [opts]
   * @param {boolean} [opts.enabled=true]
   * @param {number} [opts.intensity=1]       Global shake/roll scale (0..3).
   * @param {number} [opts.vibrationScale=1]  Speed-vibration scale.
   * @param {number} [opts.rumbleScale=1]     Kerb/off-track rumble scale.
   * @param {number} [opts.impactScale=1]     addShake() spring scale.
   * @param {number} [opts.fovScale=1]        FOV-kick scale.
   * @param {number} [opts.maxFovKick=3]      FOV-kick ceiling, degrees (0..8).
   * @param {number} [opts.gRollScale=1]      G-force roll hint scale (signed).
   * @param {number} [opts.gShiftScale=1]     G-force lateral shift scale (signed).
   * @param {number} [opts.gDipScale=1]       Accel/brake seat-dip scale (signed).
   * @param {number} [opts.gLatScale=1]       Lateral G (roll + shift) scale (0..3).
   * @param {number} [opts.gVertScale=1]      Vertical G (rumble + bounce) scale (0..3).
   * @param {number} [opts.gLongScale=1]      Longitudinal G (dip + FOV kick) scale (0..3).
   */
  constructor(opts = {}) {
    const o = opts && typeof opts === 'object' ? opts : {};
    this.enabled = o.enabled !== false;
    this.intensity = clamp(finiteOr(o.intensity, 1), 0, 3);
    this.vibrationScale = clamp(finiteOr(o.vibrationScale, 1), 0, 3);
    this.rumbleScale = clamp(finiteOr(o.rumbleScale, 1), 0, 3);
    this.impactScale = clamp(finiteOr(o.impactScale, 1), 0, 3);
    this.fovScale = clamp(finiteOr(o.fovScale, 1), 0, 3);
    this.maxFovKick = clamp(finiteOr(o.maxFovKick, 3), 0, 8);
    this.gRollScale = clamp(finiteOr(o.gRollScale, 1), -3, 3);
    this.gShiftScale = clamp(finiteOr(o.gShiftScale, 1), -3, 3);
    this.gDipScale = clamp(finiteOr(o.gDipScale, 1), -3, 3);
    this.gLatScale = clamp(finiteOr(o.gLatScale, 1), 0, 3);
    this.gVertScale = clamp(finiteOr(o.gVertScale, 1), 0, 3);
    this.gLongScale = clamp(finiteOr(o.gLongScale, 1), 0, 3);
    this.reset();
  }

  /** Clear all motion state (keeps options and enabled flag). */
  reset() {
    this._vibPhase = 0; // integrated phase, speed vibration
    this._rumblePhase = 0; // integrated phase, surface rumble
    this._rumbleAmpX = 0; // smoothed rumble envelope (metres / radians)
    this._rumbleAmpY = 0;
    this._rumbleAmpRoll = 0;
    this._rumbleFreqHz = 16; // smoothed rumble frequency
    this._speedSmooth = 0; // smoothed inputs, for FOV / g hints
    this._gLatSmooth = 0;
    this._gLongSmooth = 0;
    this._fovKick = 0;
    // Impact springs: position + velocity per channel.
    this._impact = {
      x: { pos: 0, vel: 0, omega: 2 * Math.PI * 9 },
      y: { pos: 0, vel: 0, omega: 2 * Math.PI * 11 },
      roll: { pos: 0, vel: 0, omega: 2 * Math.PI * 7 },
    };
    this._impactCount = 0;
    return this;
  }

  /**
   * Enable/disable all effects. While disabled, update() still integrates
   * (so springs/FOV decay away) but returns zeros, and addShake() is ignored
   * — re-enabling never produces a stale jump.
   */
  setEnabled(enabled) {
    this.enabled = !!enabled;
    return this;
  }

  /**
   * Live-update tuning options. Undefined keys are ignored and non-finite
   * numeric values leave the current setting untouched, so bad input can
   * never poison the state; finite values are clamped to their ranges.
   * @param {object} [cfg]
   * @returns {this}
   */
  applyConfig(cfg = {}) {
    if (!cfg || typeof cfg !== 'object') return this;
    if (cfg.enabled !== undefined) this.enabled = !!cfg.enabled;
    const numeric = [
      ['intensity', 0, 3],
      ['vibrationScale', 0, 3],
      ['rumbleScale', 0, 3],
      ['impactScale', 0, 3],
      ['fovScale', 0, 3],
      ['gRollScale', -3, 3],
      ['gShiftScale', -3, 3],
      ['gDipScale', -3, 3],
      ['gLatScale', 0, 3],
      ['gVertScale', 0, 3],
      ['gLongScale', 0, 3],
    ];
    for (const [key, lo, hi] of numeric) {
      const raw = cfg[key];
      if (raw === undefined || raw === null || typeof raw === 'boolean') continue;
      const n = Number(raw);
      if (!Number.isFinite(n)) continue;
      this[key] = clamp(n, lo, hi);
    }
    return this;
  }

  /**
   * Inject an impact (wall tap, car contact, hard landing).
   * @param {number} amount ~0..1 (1 = hard hit); values above 1 are allowed
   *   up to 2 for extreme crashes. Negative / NaN amounts are ignored.
   * Successive hits push in different directions (golden-angle sequence),
   * so repeated contact doesn't shake along one axis only.
   */
  addShake(amount) {
    const a = clamp(finiteOr(amount, 0), 0, 2);
    if (!this.enabled || a <= 0 || this.impactScale <= 0) return this;
    const angle = this._impactCount * GOLDEN_ANGLE;
    this._impactCount += 1;
    const s = a * this.impactScale;
    // Impulse velocity chosen so peak displacement is ~0.035 m (x/y) and
    // ~0.03 rad (roll) for amount = 1: peak ~= vel / omega. A thump, not a
    // jelly wobble — the rig adds its own impulse shake on top of this.
    this._impact.x.vel += Math.cos(angle) * 2.2 * s;
    this._impact.y.vel += Math.sin(angle) * 2.7 * s;
    this._impact.roll.vel += Math.sin(angle + 0.9) * 1.35 * s;
    // Bound the springs so spammed impacts can't explode the camera.
    for (const key of ['x', 'y', 'roll']) {
      const spring = this._impact[key];
      spring.vel = clamp(spring.vel, -6.5, 6.5);
    }
    return this;
  }

  /**
   * Advance one frame.
   * @param {number} dt        Frame time, seconds (clamped to 0..0.1).
   * @param {number} speedKmh  Vehicle speed; negative (reverse) vibrates by
   *                           magnitude but earns no FOV kick.
   * @param {number} gLat      Lateral g (see sign conventions above).
   * @param {number} gLong     Longitudinal g: + accelerating, - braking.
   * @param {string|object} surface  Surface name or { surface } sample.
   * @returns {{shakeX:number, shakeY:number, shakeRoll:number, fovKick:number}}
   *   shakeX/shakeY in metres (camera-local right/up), shakeRoll in radians,
   *   fovKick in degrees (0..maxFovKick) to add to the base FOV. Fresh object.
   */
  update(dt, speedKmh, gLat, gLong, surface) {
    const step = clamp(finiteOr(dt, 0), 0, 0.1);
    const speedRaw = clamp(finiteOr(speedKmh, 0), -60, 420);
    const speed = Math.abs(speedRaw); // for vibration / rumble magnitude
    const forwardSpeed = Math.max(0, speedRaw); // for FOV kick
    const gLatIn = clamp(finiteOr(gLat, 0), -4, 4);
    const gLongIn = clamp(finiteOr(gLong, 0), -4, 4);
    const surfaceName =
      typeof surface === 'string'
        ? surface
        : surface && typeof surface === 'object'
          ? surface.surface
          : 'asphalt';
    const rumbleDef = SURFACE_RUMBLE[surfaceName] || SURFACE_RUMBLE.asphalt;

    // --- Smoothed inputs (g hints and FOV must not jitter with raw physics).
    // G attacks faster than it releases, so roll builds with the corner but
    // doesn't snap off on a mid-corner correction or a kerb strike.
    this._speedSmooth += (forwardSpeed - this._speedSmooth) * expAlpha(step, 0.45);
    const latTau = Math.abs(gLatIn) > Math.abs(this._gLatSmooth) ? 0.14 : 0.3;
    const longTau = Math.abs(gLongIn) > Math.abs(this._gLongSmooth) ? 0.16 : 0.28;
    this._gLatSmooth += (gLatIn - this._gLatSmooth) * expAlpha(step, latTau);
    this._gLongSmooth += (gLongIn - this._gLongSmooth) * expAlpha(step, longTau);

    // --- Speed vibration: barely-there at road speeds, growing past 210.
    // ~0.8 mm at 190, ~1.3 mm at 250, ~4.6 mm at 300, ~6.5 mm at 350 (Y).
    const vibAmpY =
      0.0008 * smoothstep(40, 190, speed) +
      0.006 * Math.pow(smoothstep(210, 360, speed), 1.5);
    const vibFreqHz = 10 + speed * 0.022; // ~14 Hz @ 200, ~17 Hz @ 320
    this._vibPhase += step * 2 * Math.PI * vibFreqHz;
    const vibX = sineNoise(this._vibPhase, 0.0) * vibAmpY * 0.6;
    const vibY = sineNoise(this._vibPhase, 2.4) * vibAmpY;
    const vibRoll = sineNoise(this._vibPhase, 4.9) * vibAmpY * 0.18;

    // --- Surface rumble: envelope ramps in fast, releases slower, so
    // clipping a kerb edge doesn't pop. Scales with speed; zero at a stop.
    const rumbleSpeedFactor =
      smoothstep(5, 60, speed) * (0.65 + 0.45 * smoothstep(60, 220, speed));
    const targetAmpX = rumbleDef.ampX * rumbleSpeedFactor;
    const targetAmpY = rumbleDef.ampY * rumbleSpeedFactor;
    const targetAmpRoll = rumbleDef.ampRoll * rumbleSpeedFactor;
    const envTau = targetAmpY > this._rumbleAmpY ? 0.025 : 0.11;
    const envAlpha = expAlpha(step, envTau);
    this._rumbleAmpX += (targetAmpX - this._rumbleAmpX) * envAlpha;
    this._rumbleAmpY += (targetAmpY - this._rumbleAmpY) * envAlpha;
    this._rumbleAmpRoll += (targetAmpRoll - this._rumbleAmpRoll) * envAlpha;
    this._rumbleFreqHz += (rumbleDef.freqHz - this._rumbleFreqHz) * expAlpha(step, 0.08);
    this._rumblePhase += step * 2 * Math.PI * this._rumbleFreqHz;
    const rumbleX = sineNoise(this._rumblePhase, 1.1) * this._rumbleAmpX;
    const rumbleY = sineNoise(this._rumblePhase, 3.6) * this._rumbleAmpY;
    const rumbleRoll = sineNoise(this._rumblePhase, 5.8) * this._rumbleAmpRoll;

    // --- Impact springs: under-damped oscillators, sub-stepped so a long
    // frame (tab switch, hitch) stays stable. zeta 0.14 -> settled ~0.45 s.
    if (step > 0) {
      const subSteps = Math.max(1, Math.ceil(step / (1 / 240)));
      const h = step / subSteps;
      for (const key of ['x', 'y', 'roll']) {
        const spring = this._impact[key];
        const stiffness = spring.omega * spring.omega;
        const damping = 2 * 0.14 * spring.omega;
        for (let i = 0; i < subSteps; i += 1) {
          const accel = -stiffness * spring.pos - damping * spring.vel;
          spring.vel += accel * h;
          spring.pos += spring.vel * h;
        }
        // Snap fully-settled springs to exact zero (no endless micro-shake).
        if (Math.abs(spring.pos) < 1e-5 && Math.abs(spring.vel) < 1e-3) {
          spring.pos = 0;
          spring.vel = 0;
        }
      }
    }

    // --- G-force hints: outward roll + lateral shift under cornering,
    // slight seat dip under acceleration (rise under braking). A small
    // deadzone keeps straights/banking noise still, and tanh saturation
    // means 2 g is not simply twice 1 g: roll is ~0.5 deg at 1 g,
    // ~0.75 deg at 2 g, capped under a degree — a hint, not a tilt.
    const deadzone = (g) => Math.sign(g) * Math.max(0, Math.abs(g) - 0.07);
    const latSat = Math.tanh(deadzone(clamp(this._gLatSmooth, -3, 3)) / 1.2);
    const longSat = Math.tanh(deadzone(clamp(this._gLongSmooth, -2.5, 2.5)) / 0.9);
    const gRoll = latSat * 0.014 * this.gRollScale * this.gLatScale;
    const gShiftX = -latSat * 0.005 * this.gShiftScale * this.gLatScale;
    const gDipY = -longSat * 0.0025 * this.gDipScale * this.gLongScale;

    // --- FOV kick: a whisper of speed widening from ~90 km/h, topped up
    // slightly by acceleration once rolling (never on launch), eased off
    // under braking. Slow attack/release so throttle blips don't pump it.
    // ~1 deg at a 200 km/h cruise, ~3 deg flat-out at 300+ (the ceiling).
    const speedPart = 2.4 * Math.pow(smoothstep(90, 310, this._speedSmooth), 1.3);
    const accelPart =
      0.7 * clamp(this._gLongSmooth / 0.7, -0.5, 1) * smoothstep(25, 80, this._speedSmooth);
    const fovTarget = clamp(
      (speedPart + accelPart * this.gLongScale) * this.fovScale, 0, this.maxFovKick);
    // gLongScale scales the accel/brake part only; speed FOV stays put.
    const fovTau = fovTarget > this._fovKick ? 0.9 : 1.5;
    this._fovKick += (fovTarget - this._fovKick) * expAlpha(step, fovTau);
    this._fovKick = clamp(this._fovKick, 0, this.maxFovKick);

    if (!this.enabled) {
      return { shakeX: 0, shakeY: 0, shakeRoll: 0, fovKick: 0 };
    }

    const shakeX =
      (vibX * this.vibrationScale + rumbleX * this.rumbleScale + this._impact.x.pos + gShiftX) *
      this.intensity;
    const shakeY =
      (vibY * this.vibrationScale +
        rumbleY * this.rumbleScale * this.gVertScale +
        this._impact.y.pos * this.gVertScale +
        gDipY) *
      this.intensity;
    const shakeRoll =
      (vibRoll * this.vibrationScale +
        rumbleRoll * this.rumbleScale +
        this._impact.roll.pos +
        gRoll) *
      this.intensity;

    return {
      shakeX: clamp(finiteOr(shakeX, 0), -MAX_SHAKE_M, MAX_SHAKE_M),
      shakeY: clamp(finiteOr(shakeY, 0), -MAX_SHAKE_M, MAX_SHAKE_M),
      shakeRoll: clamp(finiteOr(shakeRoll, 0), -MAX_ROLL_RAD, MAX_ROLL_RAD),
      fovKick: finiteOr(this._fovKick, 0),
    };
  }
}

export default CameraEffects;
