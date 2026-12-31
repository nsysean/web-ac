// tyres.js — tyre grip, surface grip/drag, temperature & wear model.
//
// Pure module: no imports (in particular no three.js), node-testable.
// Everything here is finite/NaN-safe: non-finite inputs are replaced with
// documented fallbacks and every return value is a finite number (or an
// object of finite numbers), so a bad frame can never poison the vehicle
// state with NaN/Infinity.
//
// Units & sign conventions
// ------------------------
// - Angles are radians, loads/forces are newtons (N), speeds are m/s,
//   temperatures are degrees Celsius, wear is a dimensionless 0..1.
// - Slip angle alpha > 0 means the tyre's velocity vector points to the
//   left of where the tyre is aimed (lateral velocity component positive
//   in the tyre frame). Lateral force opposes slip, so
//   tyreGripForce(alpha > 0, ...) < 0.
// - Slip ratio kappa > 0 means driving (wheel surface speed exceeds ground
//   speed, wheelspin); kappa < 0 means braking (towards lock-up).
//   Longitudinal force follows the slip ratio:
//   longitudinalGrip(kappa > 0, ...) > 0 (forward drive force),
//   longitudinalGrip(kappa < 0, ...) < 0 (braking force).
// - gripCoeff is the dimensionless peak friction coefficient mu of the
//   tyre/surface combination (roughly 0.4 for grass up to ~1.5 for a warm
//   slick on asphalt). Callers typically pass
//   carDef.tyreGrip * surfaceGrip(surface) * tyreState.gripMult.
// - Load sensitivity: peak force grows sub-linearly with vertical load, so
//   doubling the load yields strictly less than double the grip (see
//   peakForceN). Peak force never exceeds gripCoeff * loadN.

// ---------------------------------------------------------------------------
// Small numeric helpers (all NaN-safe)
// ---------------------------------------------------------------------------

/** Return x if it is a finite number, otherwise the fallback. */
function finiteOr(x, fallback) {
  return typeof x === 'number' && Number.isFinite(x) ? x : fallback;
}

/** Clamp x into [lo, hi]; non-finite x becomes lo..hi-safe via fallback. */
function clamp(x, lo, hi) {
  const v = finiteOr(x, lo);
  return v < lo ? lo : v > hi ? hi : v;
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

/**
 * Grip multiplier per surface name, relative to dry asphalt (1.0).
 * Keys match the surface names in CONTRACT.md's surface sample.
 */
// Values are aligned with world/track.js SURFACE_GRIP (kerb 0.85,
// gravel 0.30) to within vehicle.js's de-duplication tolerance, so a
// surface sample carrying track grip is never penalised twice
// (previously gravel 0.30 x 0.55 = 0.165 effective). Dry painted kerb
// is only mildly slippery, but wet paint loses half its grip.
export const SURFACE_GRIP = Object.freeze({
  asphalt: 1.0,
  kerb: 0.88,
  pit: 0.95,
  grass: 0.45,
  gravel: 0.35,
});

/**
 * Extra rolling/terrain deceleration per surface, in m/s^2. This is the
 * additional drag a car feels just for being on that surface (soft grass
 * and gravel bog the car down), on top of aero drag and braking. Applied
 * by the vehicle opposite the direction of travel.
 */
export const SURFACE_DRAG = Object.freeze({
  asphalt: 0,
  kerb: 0.15,
  pit: 0.05,
  grass: 2.2,
  gravel: 3.0,
});

/** Normalise a surface name for lookup; returns '' for non-strings. */
function surfaceKey(surfaceName) {
  return typeof surfaceName === 'string'
    ? surfaceName.trim().toLowerCase()
    : '';
}

/**
 * Grip multiplier for a surface.
 * @param {string} surfaceName 'asphalt' | 'kerb' | 'pit' | 'grass' | 'gravel'
 * @param {number} wetness fraction from dry (0) to saturated (1)
 */
export function surfaceGrip(surfaceName, wetness = 0) {
  const key = surfaceKey(surfaceName);
  const grip = SURFACE_GRIP[key];
  if (!Number.isFinite(grip)) return 1;
  return grip * (1 - clamp(wetness, 0, 1) * (key === 'kerb' ? 0.5 : 0.12));
}

/**
 * Extra deceleration (m/s^2) caused by rolling over a surface.
 * @param {string} surfaceName as above
 * @returns {number} m/s^2, >= 0: asphalt 0, kerb 0.15, pit 0.05,
 *   grass 2.2, gravel 3.0, anything unknown 0.
 */
export function surfaceDrag(surfaceName) {
  const drag = SURFACE_DRAG[surfaceKey(surfaceName)];
  return drag === undefined ? 0 : drag;
}

// ---------------------------------------------------------------------------
// Peak force with load sensitivity
// ---------------------------------------------------------------------------

/** Reference vertical load (N) at which the load-sensitivity curve is tuned. */
const REFERENCE_LOAD_N = 3200; // FZ0, slick-medium recon value
// AC load-sensitivity exponents (LS_EXP): F_peak ~ Fz^LS_EXP, i.e.
// mu(Fz) = mu_ref * (Fz/Fz0)^(LS_EXP-1). Slick-medium recon: 0.76 lat /
// 0.78 long (street ~0.80-0.82, formula ~0.58-0.62). This API has no
// compound argument, so the slick/GT values are the default tune.
const LOAD_SENS_LAT = 0.76;
const LOAD_SENS_LONG = 0.78;

/**
 * Peak force (N) a tyre can generate at the given vertical load.
 *
 * Load sensitivity, AC exponent form: mu(Fz) = mu*(Fz/Fz0)^(LS-1) with
 * Fz0 = 3200 N, LS = 0.76 lateral / 0.78 longitudinal. At Fz0 the peak
 * is exactly mu*load; doubling load from Fz0 multiplies peak by
 * 2^0.76 = 1.69 (lat), not 2 -- that shortfall is why weight transfer
 * costs axle grip. Below Fz0 the AC form would give mu_eff > mu; here
 * it is capped at mu*load so gripCoeff stays a true peak coefficient
 * for callers (vehicle friction ellipse, combinedGrip). 0 when load or
 * mu is 0/negative/non-finite.
 *
 * @param {number} loadN vertical load on the tyre, N (>= 0)
 * @param {number} gripCoeff dimensionless friction coefficient mu (>= 0)
 * @returns {number} peak force magnitude, N (>= 0)
 */
function peakForceN(loadN, gripCoeff, loadSens = LOAD_SENS_LAT) {
  const load = clamp(loadN, 0, 1e6);
  const mu = clamp(gripCoeff, 0, 4);
  if (load <= 0 || mu <= 0) return 0;
  const muEff = mu * Math.min(1, Math.pow(load / REFERENCE_LOAD_N, loadSens - 1));
  return muEff * load;
}

// ---------------------------------------------------------------------------
// Pacejka-lite ("magic formula") shape
// ---------------------------------------------------------------------------

// Magic-formula coefficients from recon/physics/tyre-model.md SS7
// (verified shapes), replacing the old B=8/C=1.9/E=0.95 curve which
// peaked at ~12.6 degrees and barely fell off (0.97 at 25 degrees) --
// far too late/flat vs AC FRICTION_LIMIT_ANGLE 7-7.9 deg slick/street
// (5.5 deg F1, see TYRE_COMPOUNDS). Lateral B=10/C=1.6/E=-0.6 peaks at
// 7.3 deg, 0.94 at 5 deg, 0.88 at 15 deg, ~0.86 falloff plateau: the
// progressive falloff that makes AC slides catchable. Longitudinal
// B=14/C=1.5/E=-0.3 peaks at kappa=0.111, 0.97 at kappa=0.08 (TC
// limit), 0.99 at 0.14-0.15 (ABS band), 0.76 at full lock (kappa=1).
const PACEJKA_LAT = Object.freeze({ B: 10, C: 1.6, E: -0.6 });
const PACEJKA_LONG = Object.freeze({ B: 14, C: 1.5, E: -0.3 });

/** Peak lateral slip angle of the default (slick/street) tune, rad. */
export const PEAK_SLIP_ANGLE_RAD = 0.1275; // 7.3 deg
/** Peak longitudinal slip ratio (kappa) of the default tune. */
export const PEAK_SLIP_RATIO = 0.111;
/**
 * ABS slip-ratio limit: Kunos guidance 0.14-0.20 for optimum ABS
 * (recon/physics/assists.md SS4.1); 0.15 sits just past the kappa peak
 * where longitudinal force is still ~0.99 of peak. Exported for
 * vehicle.js, which owns the ABS intervention itself.
 */
export const ABS_SLIP_LIMIT = 0.15;
export const ABS_SLIP_LIMIT_RANGE = Object.freeze([0.14, 0.2]);
/**
 * TC slip-ratio limit (AC electronics.ini SLIP_RATIO_LIMIT ~0.08,
 * assists.md SS4.2), active above ~25-30 km/h. At kappa=0.08 the tyre
 * already makes ~0.97 of peak longitudinal force, so cutting there
 * costs almost no drive. Exported for vehicle.js (TC owner).
 */
export const TC_SLIP_LIMIT = 0.08;
export const TC_MIN_SPEED_KMH = 27;
/**
 * Per-compound recon presets (tyre-model.md SS7).
 * Current force functions use the slick-medium
 * shape/load-sensitivity with caller-supplied mu. fla = peak slip
 * angle (deg): formula 5.5, street 7.5, slicks 7.2-7.9.
 */
export const TYRE_COMPOUNDS = Object.freeze({
  street:  { muX: 1.02, muY: 1.00, Fz0: 3400, lsX: 0.82, lsY: 0.80, fla: 7.5, fall: 0.86, tLo: 75, tHi: 85,  pIdeal: 31.5, wear: 0.6 },
  semi:    { muX: 1.22, muY: 1.20, Fz0: 3400, lsX: 0.80, lsY: 0.78, fla: 7.4, fall: 0.87, tLo: 75, tHi: 100, pIdeal: 29,   wear: 1.0 },
  slickM:  { muX: 1.43, muY: 1.45, Fz0: 3200, lsX: 0.78, lsY: 0.76, fla: 7.6, fall: 0.88, tLo: 75, tHi: 105, pIdeal: 27,   wear: 1.0 },
  slickS:  { muX: 1.50, muY: 1.52, Fz0: 3200, lsX: 0.78, lsY: 0.76, fla: 7.9, fall: 0.86, tLo: 90, tHi: 105, pIdeal: 27,   wear: 2.2 },
  slickH:  { muX: 1.38, muY: 1.40, Fz0: 3200, lsX: 0.80, lsY: 0.78, fla: 7.2, fall: 0.90, tLo: 70, tHi: 100, pIdeal: 27,   wear: 0.45 },
  formula: { muX: 1.65, muY: 1.70, Fz0: 2600, lsX: 0.62, lsY: 0.58, fla: 5.5, fall: 0.92, tLo: 90, tHi: 115, pIdeal: 22.5, wear: 1.4 },
  wet:     { muX: 0.82, muY: 0.80, Fz0: 3200, lsX: 0.85, lsY: 0.85, fla: 8.5, fall: 0.90, tLo: 40, tHi: 70,  pIdeal: 30,   wear: 1.2 },
});

const DEFAULT_PROFILE = Object.freeze({
  id: 'default', mu: 1, optTempMin: 70, optTempMax: 105, wearMult: 1, wetMult: 0.72,
});
const profiles = new Map();
for (const [id, label, wetMult] of [
  ['street', 'street', 0.82], ['semi', 'semislick', 0.72],
  ['slickS', 'slick soft', 0.6], ['slickM', 'slick medium', 0.6],
  ['slickH', 'slick hard', 0.6], ['formula', 'formula slick', 0.6],
  ['wet', 'wet', 1],
]) {
  const { muY, tLo, tHi, wear } = TYRE_COMPOUNDS[id];
  const profile = Object.freeze({
    id, mu: muY, optTempMin: tLo, optTempMax: tHi, wearMult: wear, wetMult,
  });
  profiles.set(id, profile);
  profiles.set(id.toLowerCase(), profile);
  profiles.set(label, profile);
}

/** Resolve a setup key or display label, including optional tyre codes. */
export function compoundProfile(compoundId) {
  if (profiles.has(compoundId)) return profiles.get(compoundId);
  if (typeof compoundId !== 'string') return DEFAULT_PROFILE;
  const key = compoundId.replace(/\([^)]*\)/g, '').trim().toLowerCase();
  return profiles.get(key) ?? DEFAULT_PROFILE;
}

export function tyreTempGripFactor(tempC, compoundId) {
  const { optTempMin, optTempMax } = compoundProfile(compoundId);
  const t = finiteOr(tempC, AMBIENT_TEMP_C);
  const loss = Math.max(0, (optTempMin - t) * 0.003, (t - optTempMax) * 0.004);
  return clamp(1 - loss, 0.78, 1.02);
}

/**
 * Normalised magic-formula curve: odd function of x, ~0 at 0, peaks at
 * value 1 (x = 0.1275 rad lateral / kappa = 0.111 longitudinal), then
 * falls off progressively. Output clamped to [-1, 1].
 * @param {number} x slip angle in radians, or slip ratio kappa
 * @param {{B:number,C:number,E:number}} coeff Pacejka coefficients
 * @returns {number} dimensionless, -1..1
 */
function pacejkaShape(x, coeff) {
  const bx = coeff.B * x;
  const inner = bx - coeff.E * (bx - Math.atan(bx));
  const y = Math.sin(coeff.C * Math.atan(inner));
  return clamp(y, -1, 1);
}

/**
 * Lateral tyre force from slip angle (Pacejka-lite, saturating).
 *
 * @param {number} slipAngleRad slip angle alpha, radians. Positive alpha
 *   (velocity angled left of the tyre's heading) produces a negative
 *   (rightward, slip-opposing) force, and vice versa.
 * @param {number} loadN vertical load on the tyre, N.
 * @param {number} gripCoeff dimensionless friction coefficient mu
 *   (fold surface/temperature/wear multipliers in before calling).
 * @returns {number} lateral force, N. Zero at zero slip angle, peaks in
 *   magnitude at |alpha| ~= 7.3 degrees (AC slick/street peak), 0.88x
 *   at 15 degrees, and is
 *   bounded by the load-sensitive peak (see peakForceN). Non-finite
 *   inputs yield 0.
 */
export function tyreGripForce(slipAngleRad, loadN, gripCoeff) {
  const alpha = clamp(slipAngleRad, -Math.PI, Math.PI);
  const peak = peakForceN(loadN, gripCoeff);
  if (peak <= 0 || alpha === 0) return 0;
  // AC FALLOFF_LEVEL: far past the peak a sliding tyre retains
  // 0.85-0.88 of peak (GT/Huayra recon), whereas the raw Pacejka curve
  // decays toward sin(C*pi/2) = 0.59. Floor the shape at the falloff
  // plateau (tanh ramp so small angles are untouched): verified points
  // stay 1.0 @ 7.3 deg, 0.88 @ 15 deg, then ~0.86 plateau in a big
  // slide instead of 0.77 @ 25 deg / 0.70 @ 40 deg. That retained rear
  // force is what makes AC slides catchable rather than divergent.
  const shape = pacejkaShape(alpha, PACEJKA_LAT);
  const falloffFloor =
    0.86 * Math.tanh(Math.abs(alpha) / PEAK_SLIP_ANGLE_RAD);
  const magnitude = Math.max(Math.abs(shape), falloffFloor);
  return -peak * Math.sign(alpha) * magnitude;
}


/**
 * Longitudinal tyre force from slip ratio (saturating, Pacejka-lite).
 *
 * @param {number} slipRatio kappa, dimensionless: (wheelSurfaceSpeed -
 *   groundSpeed) / max(|groundSpeed|, small). Positive = driving
 *   wheelspin, negative = braking towards lock-up. Peak grip at
 *   |kappa| ~= 0.11 (AC dry 0.10-0.15); a fully locked wheel
 *   (kappa = -1) keeps ~76% of peak, spinning ~82% at kappa = 0.5.
 * @param {number} loadN vertical load on the tyre, N.
 * @param {number} gripCoeff dimensionless friction coefficient mu.
 * @returns {number} longitudinal force, N: positive (forward) for driving
 *   slip, negative (braking) for braking slip, bounded by the
 *   load-sensitive peak. Non-finite inputs yield 0.
 */
export function longitudinalGrip(slipRatio, loadN, gripCoeff) {
  const kappa = clamp(slipRatio, -2, 2);
  const peak = peakForceN(loadN, gripCoeff, LOAD_SENS_LONG);
  if (peak <= 0 || kappa === 0) return 0;
  return peak * pacejkaShape(kappa, PACEJKA_LONG);
}

/**
 * Friction-ellipse (friction-circle) combination of lateral and
 * longitudinal force demands. If the combined demand vector exceeds
 * maxForce, both components are scaled down by the same factor so the
 * result lies exactly on the ellipse; demands inside the ellipse pass
 * through unchanged. This is what makes braking-while-turning (or
 * accelerating out of a corner) trade off against cornering grip.
 *
 * @param {number} latDemand demanded lateral force, N (signed).
 * @param {number} longDemand demanded longitudinal force, N (signed).
 * @param {number} maxForce peak combined force the tyre can deliver, N
 *   (e.g. gripCoeff * loadN, or the peak from the curves above).
 * @returns {{lat: number, long: number}} achievable forces, N, with
 *   sqrt(lat^2 + long^2) <= maxForce. Non-finite demands are treated as
 *   0; a non-positive/non-finite maxForce yields {lat: 0, long: 0}.
 */
export function combinedGrip(latDemand, longDemand, maxForce) {
  const max = finiteOr(maxForce, 0);
  if (max <= 0) return { lat: 0, long: 0 };
  const lat = finiteOr(latDemand, 0);
  const long = finiteOr(longDemand, 0);
  const magnitude = Math.hypot(lat, long);
  if (magnitude <= max || magnitude === 0) return { lat, long };
  const scale = max / magnitude;
  return { lat: lat * scale, long: long * scale };
}

// ---------------------------------------------------------------------------
// Slip angle from velocity
// ---------------------------------------------------------------------------

// Softening speed (m/s) in the slip-angle denominator. Keeps the result
// well-behaved at walking pace / standstill instead of snapping to
// +/-90 degrees on numerical noise, while barely affecting real speeds
// (at 10 m/s longitudinal, a true 45-degree slip reads ~44.97 degrees).
const SLIP_ANGLE_SOFTENING_MS = 0.5;

/**
 * Slip angle from the tyre contact patch's velocity components.
 *
 * @param {number} vLat lateral velocity in the tyre frame, m/s
 *   (positive = sliding left, matching the alpha sign convention above).
 * @param {number} vLong longitudinal velocity in the tyre frame, m/s
 *   (positive = rolling forwards; the sign is ignored so the slip-angle
 *   sign follows vLat in reverse too).
 * @returns {number} slip angle, radians, in (-pi/2, pi/2). Exactly 0 when
 *   vLat is 0 (including at standstill); finite for all inputs, with
 *   non-finite components treated as 0.
 */
export function slipAngleFromVelocity(vLat, vLong) {
  const lat = finiteOr(vLat, 0);
  const long = finiteOr(vLong, 0);
  if (lat === 0) return 0;
  const denom = Math.hypot(long, SLIP_ANGLE_SOFTENING_MS);
  return Math.atan2(lat, denom);
}

// ---------------------------------------------------------------------------
// Temperature grip curve
// ---------------------------------------------------------------------------

// Grip multiplier vs tyre temperature (degC): cold tyres are hard and
// slippery, grip plateaus at 1.0 across the 80-105 degC operating window,
// then falls away as the tyre overheats and the rubber goes greasy.
// Interpolated with smoothstep between knots so the curve is C1-smooth.
// Default tune = GT3-medium/slick window 75-105 degC (recon SS4; street
// 75-85 and slick-soft 90-105 are narrower -- see TYRE_COMPOUNDS).
// Cold slicks are properly slippery (~0.78 at 20 degC, recon plateau
// cold factor ~0.82) and overheated rubber goes greasy (~0.82 at
// 140 degC, recon ~0.78 well past the window).
const TEMP_GRIP_KNOTS = Object.freeze([
  [-20, 0.62],
  [0, 0.7],
  [20, 0.78],
  [40, 0.86],
  [60, 0.94],
  [75, 0.985],
  [82, 1.0],
  [105, 1.0],
  [115, 0.97],
  [125, 0.91],
  [140, 0.82],
  [170, 0.7],
  [220, 0.6],
]);

/** Ambient temperature (degC) assumed for cooling / bad inputs. */
export const AMBIENT_TEMP_C = 25;

/**
 * Extra cooling multiplier on wet surfaces (spray / evaporative heat loss).
 * Returns 1.0 at or below 0.1 wetness, rising smoothly to 1.6 at full
 * wetness and high speed (40+ m/s).
 */
export function wetThermalCoolingFactor(wetness = 0, speedMs = 0) {
  const wet = clamp(wetness, 0, 1);
  if (wet <= 0.1) return 1;
  const speed = clamp(Math.abs(finiteOr(speedMs, 0)), 0, 120);
  const wetExcess = (wet - 0.1) / 0.9;
  return 1 + wetExcess * (0.25 + 0.35 * clamp(speed / 40, 0, 1));
}

/**
 * Grip multiplier from tyre temperature.
 * @param {number} tempC tyre temperature, degrees Celsius. Non-finite
 *   input is treated as ambient (25 degC).
 * @returns {number} dimensionless multiplier, 0.6..1.0: ~0.78 stone cold
 *   (20 degC), 1.0 in the 82-105 degC plateau (0.985 at 75), ~0.82
 *   overheated at 140 degC, floored at 0.6 for extreme heat.
 */
export function tyreTempGrip(tempC) {
  const t = finiteOr(tempC, AMBIENT_TEMP_C);
  const knots = TEMP_GRIP_KNOTS;
  if (t <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) {
    if (t <= knots[i][0]) {
      const [t0, g0] = knots[i - 1];
      const [t1, g1] = knots[i];
      const u = (t - t0) / (t1 - t0);
      const smooth = u * u * (3 - 2 * u); // smoothstep
      return g0 + (g1 - g0) * smooth;
    }
  }
  return knots[knots.length - 1][1];
}

// ---------------------------------------------------------------------------
// Tyre temperature / wear state (one instance per tyre; feeds the HUD app)
// ---------------------------------------------------------------------------

// Per-surface heating/wear character: kerbs scrub and wear the tyre,
// grass/gravel run cooler (less grip, less energy into the rubber) but
// gravel chews the tread.
const SURFACE_HEAT_FACTOR = Object.freeze({
  asphalt: 1,
  kerb: 1.05,
  pit: 0.9,
  grass: 0.6,
  gravel: 0.7,
});
const SURFACE_WEAR_FACTOR = Object.freeze({
  asphalt: 1,
  kerb: 1.3,
  pit: 0.8,
  grass: 1.2,
  gravel: 1.8,
});

/**
 * Thermal + wear state for a single tyre.
 *
 * Temperature model (degC): rolling at speed warms the tyre towards its
 * operating window, slip (cornering scrub, wheelspin, lock-ups) adds heat
 * fast, and airflow cools it towards ambient. Sustained hard cornering
 * or drifting overheats it; cruising gently lets it cool.
 *
 * Wear model: wear 0 (fresh) .. 1 (worn out) accumulates slowly with
 * rolling and much faster with slip, kerb strikes, gravel running and
 * overheating. A fully worn tyre keeps ~72% of its temperature grip
 *   (recon wear factor 0.72 + 0.28 * treadRemaining).
 *
 * gripMult combines temperature and wear only; the vehicle multiplies in
 * surfaceGrip() separately.
 */
export class TyreState {
  /**
   * @param {object} [options]
   * @param {number} [options.tempC=70] starting temperature, degC
   *   (70 = off the blankets, ACC blanket core ~65-70 degC; not yet
 *   in the 75-105 degC window).
   * @param {number} [options.wear=0] starting wear, 0..1.
   */
  constructor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    /** Tyre temperature, degrees Celsius. */
    this.tempC = clamp(finiteOr(opts.tempC, 70), -30, 250);
    /** Tyre wear, 0 (fresh) .. 1 (worn out). */
    this.wear = clamp(finiteOr(opts.wear, 0), 0, 1);
    /** Current combined temperature+wear grip multiplier, ~0.4..1. */
    this.gripMult = this.#computeGripMult();
  }

  /** Reset to a fresh tyre (e.g. pit stop / session restart). */
  reset(tempC = 70) {
    this.tempC = clamp(finiteOr(tempC, 70), -30, 250);
    this.wear = 0;
    this.gripMult = this.#computeGripMult();
    return this.snapshot();
  }

  /** Current state as a plain object (same shape update() returns). */
  snapshot() {
    return { tempC: this.tempC, wear: this.wear, gripMult: this.gripMult };
  }

  #computeGripMult() {
    const wearFactor = 1 - 0.28 * Math.pow(this.wear, 1.5);
    return tyreTempGrip(this.tempC) * wearFactor;
  }

  /**
   * Advance the tyre by one physics step.
   *
   * @param {number} dt timestep, seconds. Clamped to 0..5 s and substepped
   *   internally, so both 240 Hz physics and coarse test steps are stable.
   *   Non-finite/negative dt is a no-op.
   * @param {number} slipAngle current slip angle alpha, radians (sign
   *   ignored; magnitude drives scrub heating/wear).
   * @param {number} slipRatio current slip ratio kappa, dimensionless
   *   (sign ignored; wheelspin and lock-ups both heat/wear the tyre).
   * @param {number} speedMs ground speed, m/s (sign ignored).
   * @param {string} [surface] surface name, for heating/wear character.
   * @param {number} [wetness=0] track wetness fraction (0 dry .. 1 saturated);
   *   above 0.1 tyres shed heat faster via spray/evaporative cooling.
   * @returns {{tempC: number, wear: number, gripMult: number}} updated
   *   state: temperature degC, wear 0..1, grip multiplier ~0.4..1.
   */
  update(dt, slipAngle, slipRatio, speedMs, surface, wetness = 0) {
    const step = clamp(dt, 0, 5);
    if (step <= 0) return this.snapshot();

    const alpha = Math.abs(clamp(slipAngle, -Math.PI, Math.PI));
    const kappa = Math.abs(clamp(slipRatio, -2, 2));
    const speed = clamp(Math.abs(finiteOr(speedMs, 0)), 0, 120);
    const key = surfaceKey(surface);
    const heatFactor = SURFACE_HEAT_FACTOR[key] ?? 1;
    const wearFactor = SURFACE_WEAR_FACTOR[key] ?? 1;
    const wetCool = wetThermalCoolingFactor(wetness, speed);

    // Slip intensity: 0 when rolling cleanly (small alpha/kappa are just
    // normal cornering/acceleration), ~1 at the grip peak, up to 2 for a
    // full drift / burnout. Scaled down at low speed, where there is
    // little energy to put into the rubber.
    const speedFactor = clamp(speed / 20, 0, 1);
    // Normalised to the recon peaks: alpha 0.1275 rad / kappa 0.111
    // both read as slip intensity ~1.
    const latSlip = clamp((alpha - 0.03) / 0.1, 0, 1.5);
    const longSlip = clamp((kappa - 0.03) / 0.08, 0, 1.5);
    const slipIntensity = clamp((latSlip + longSlip) * speedFactor, 0, 2);

    // Substep so large dt values integrate the cooling ODE stably.
    const subSteps = Math.min(200, Math.max(1, Math.ceil(step / 0.05)));
    const h = step / subSteps;
    for (let i = 0; i < subSteps; i++) {
      // Heating, degC/s: rolling resistance warms the tyre towards the
      // window; slip energy heats it much faster.
      const rollingHeat = 2.2 * clamp(speed / 25, 0, 1.2);
      // Core-ish temp, not surface flash: sustained hard cornering
      // (intensity ~1 at 30 m/s) settles ~115 degC, a sustained drift
      // (intensity ~2) overheats toward ~145; cruising settles ~91.
      const slipHeat = 1.1 * slipIntensity;
      const heating = (rollingHeat + slipHeat) * heatFactor;
      // Cooling, 1/s: still-air loss plus airflow at speed, boosted on
      // wet surfaces (>0.1 wetness) and gently tapered at extreme heat.
      // Rolling dry at 30 m/s with no slip settles around 80 degC; parked,
      // the tyre drifts back to ambient.
      const overheatCool = this.tempC > 130
        ? 1 + clamp((this.tempC - 130) / 150, 0, 0.3)
        : 1;
      const coolingRate = (0.012 + 0.0009 * speed) * wetCool * overheatCool;
      this.tempC += (heating - coolingRate * (this.tempC - AMBIENT_TEMP_C)) * h;
      this.tempC = clamp(this.tempC, -30, 250);

      // Wear, 1/s: gentle rolling wear plus slip-driven wear (superlinear
      // in slip intensity), accelerated by abrasive surfaces, cold
      // graining and overheating. Hard driving wears a tyre out in
      // roughly 25-40 minutes; gentle driving barely touches it.
      const tempWearFactor =
        this.tempC > 120 ? 1.5 : this.tempC < 40 ? 1.2 : 1;
      const wearRate =
        (2e-5 * clamp(speed / 30, 0, 1) +
          4.5e-4 * Math.pow(slipIntensity, 1.6)) *
        wearFactor *
        tempWearFactor;
      this.wear = clamp(this.wear + wearRate * h, 0, 1);
    }

    this.gripMult = this.#computeGripMult();
    return this.snapshot();
  }
}
