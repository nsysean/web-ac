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
export const SURFACE_GRIP = Object.freeze({
  asphalt: 1.0,
  kerb: 0.92,
  pit: 0.95,
  grass: 0.45,
  gravel: 0.55,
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
 * @returns {number} dimensionless multiplier: asphalt 1, kerb 0.92,
 *   pit 0.95, grass 0.45, gravel 0.55, anything unknown 1.
 */
export function surfaceGrip(surfaceName) {
  const grip = SURFACE_GRIP[surfaceKey(surfaceName)];
  return grip === undefined ? 1 : grip;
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
const REFERENCE_LOAD_N = 3500;

/**
 * Peak force (N) a tyre can generate at the given vertical load.
 *
 * Load sensitivity: real tyres lose efficiency as load rises, modelled as
 *   peak = mu * load / (1 + 0.15 * load / REFERENCE_LOAD_N)
 * At the reference load the tyre keeps ~87% of mu*load; doubling the load
 * from there multiplies peak force by ~1.77, not 2. Peak is always
 * <= mu * load, and 0 when load or mu is 0/negative/non-finite.
 *
 * @param {number} loadN vertical load on the tyre, N (>= 0)
 * @param {number} gripCoeff dimensionless friction coefficient mu (>= 0)
 * @returns {number} peak force magnitude, N (>= 0)
 */
function peakForceN(loadN, gripCoeff) {
  const load = clamp(loadN, 0, 1e6);
  const mu = clamp(gripCoeff, 0, 4);
  if (load <= 0 || mu <= 0) return 0;
  return (mu * load) / (1 + 0.15 * (load / REFERENCE_LOAD_N));
}

// ---------------------------------------------------------------------------
// Pacejka-lite ("magic formula") shape
// ---------------------------------------------------------------------------

// Magic-formula coefficients tuned so the normalised curve:
//   - rises steeply (cornering stiffness ~15x peak force per radian),
//   - peaks at a slip angle of ~0.20 rad (~11.5 degrees),
//   - falls off gently beyond the peak (~0.96 of peak at 29 degrees,
//     ~0.91 at 57 degrees) instead of collapsing, like a real sliding tyre.
const PACEJKA_B = 8; // stiffness factor
const PACEJKA_C = 1.9; // shape factor (controls peak position/falloff)
const PACEJKA_E = 0.95; // curvature factor

/**
 * Normalised magic-formula curve: odd function of x, ~0 at 0, peaks at
 * |x| ~= 0.20 rad with value ~1, then saturates/falls off. Output is
 * clamped to [-1, 1] so forces can never exceed the peak.
 * @param {number} x slip angle in radians (or scaled slip ratio)
 * @returns {number} dimensionless, -1..1
 */
function pacejkaShape(x) {
  const bx = PACEJKA_B * x;
  const inner = bx - PACEJKA_E * (bx - Math.atan(bx));
  const y = Math.sin(PACEJKA_C * Math.atan(inner));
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
 *   magnitude at |alpha| ~= 8-12 degrees, falls off beyond that, and is
 *   bounded by the load-sensitive peak (see peakForceN). Non-finite
 *   inputs yield 0.
 */
export function tyreGripForce(slipAngleRad, loadN, gripCoeff) {
  const alpha = clamp(slipAngleRad, -Math.PI, Math.PI);
  const peak = peakForceN(loadN, gripCoeff);
  if (peak <= 0 || alpha === 0) return 0;
  return -peak * pacejkaShape(alpha);
}

// Slip ratio at which longitudinal force peaks (~15% wheelspin/lock).
const PEAK_SLIP_RATIO = 0.15;
// The magic-formula shape peaks at ~0.20 rad of input; scale slip ratio so
// its peak lands at PEAK_SLIP_RATIO.
const LONGITUDINAL_SCALE = 0.2 / PEAK_SLIP_RATIO;

/**
 * Longitudinal tyre force from slip ratio (saturating, Pacejka-lite).
 *
 * @param {number} slipRatio kappa, dimensionless: (wheelSurfaceSpeed -
 *   groundSpeed) / max(|groundSpeed|, small). Positive = driving
 *   wheelspin, negative = braking towards lock-up. Typical peak grip at
 *   |kappa| ~= 0.15; a fully locked/spinning wheel (|kappa| >= ~0.5)
 *   keeps ~90% of peak force.
 * @param {number} loadN vertical load on the tyre, N.
 * @param {number} gripCoeff dimensionless friction coefficient mu.
 * @returns {number} longitudinal force, N: positive (forward) for driving
 *   slip, negative (braking) for braking slip, bounded by the
 *   load-sensitive peak. Non-finite inputs yield 0.
 */
export function longitudinalGrip(slipRatio, loadN, gripCoeff) {
  const kappa = clamp(slipRatio, -2, 2);
  const peak = peakForceN(loadN, gripCoeff);
  if (peak <= 0 || kappa === 0) return 0;
  return peak * pacejkaShape(kappa * LONGITUDINAL_SCALE);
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
const TEMP_GRIP_KNOTS = Object.freeze([
  [-20, 0.68],
  [0, 0.76],
  [20, 0.83],
  [40, 0.9],
  [60, 0.96],
  [80, 1.0],
  [105, 1.0],
  [120, 0.95],
  [140, 0.85],
  [170, 0.7],
  [220, 0.6],
]);

/** Ambient temperature (degC) assumed for cooling / bad inputs. */
export const AMBIENT_TEMP_C = 25;

/**
 * Grip multiplier from tyre temperature.
 * @param {number} tempC tyre temperature, degrees Celsius. Non-finite
 *   input is treated as ambient (25 degC).
 * @returns {number} dimensionless multiplier, 0.6..1.0: ~0.83 stone cold
 *   (20 degC), 1.0 in the 80-105 degC window, ~0.85 overheated at
 *   140 degC, floored at 0.6 for extreme heat.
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
 * overheating. A fully worn tyre keeps ~65% of its temperature grip.
 *
 * gripMult combines temperature and wear only; the vehicle multiplies in
 * surfaceGrip() separately.
 */
export class TyreState {
  /**
   * @param {object} [options]
   * @param {number} [options.tempC=60] starting temperature, degC
   *   (60 = off the blankets / out-lap warm, not yet in the window).
   * @param {number} [options.wear=0] starting wear, 0..1.
   */
  constructor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    /** Tyre temperature, degrees Celsius. */
    this.tempC = clamp(finiteOr(opts.tempC, 60), -30, 250);
    /** Tyre wear, 0 (fresh) .. 1 (worn out). */
    this.wear = clamp(finiteOr(opts.wear, 0), 0, 1);
    /** Current combined temperature+wear grip multiplier, ~0.4..1. */
    this.gripMult = this.#computeGripMult();
  }

  /** Reset to a fresh tyre (e.g. pit stop / session restart). */
  reset(tempC = 60) {
    this.tempC = clamp(finiteOr(tempC, 60), -30, 250);
    this.wear = 0;
    this.gripMult = this.#computeGripMult();
    return this.snapshot();
  }

  /** Current state as a plain object (same shape update() returns). */
  snapshot() {
    return { tempC: this.tempC, wear: this.wear, gripMult: this.gripMult };
  }

  #computeGripMult() {
    const wearFactor = 1 - 0.35 * Math.pow(this.wear, 1.5);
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
   * @returns {{tempC: number, wear: number, gripMult: number}} updated
   *   state: temperature degC, wear 0..1, grip multiplier ~0.4..1.
   */
  update(dt, slipAngle, slipRatio, speedMs, surface) {
    const step = clamp(dt, 0, 5);
    if (step <= 0) return this.snapshot();

    const alpha = Math.abs(clamp(slipAngle, -Math.PI, Math.PI));
    const kappa = Math.abs(clamp(slipRatio, -2, 2));
    const speed = clamp(Math.abs(finiteOr(speedMs, 0)), 0, 120);
    const key = surfaceKey(surface);
    const heatFactor = SURFACE_HEAT_FACTOR[key] ?? 1;
    const wearFactor = SURFACE_WEAR_FACTOR[key] ?? 1;

    // Slip intensity: 0 when rolling cleanly (small alpha/kappa are just
    // normal cornering/acceleration), ~1 at the grip peak, up to 2 for a
    // full drift / burnout. Scaled down at low speed, where there is
    // little energy to put into the rubber.
    const speedFactor = clamp(speed / 20, 0, 1);
    const latSlip = clamp((alpha - 0.03) / 0.15, 0, 1.5);
    const longSlip = clamp((kappa - 0.03) / 0.15, 0, 1.5);
    const slipIntensity = clamp((latSlip + longSlip) * speedFactor, 0, 2);

    // Substep so large dt values integrate the cooling ODE stably.
    const subSteps = Math.min(200, Math.max(1, Math.ceil(step / 0.05)));
    const h = step / subSteps;
    for (let i = 0; i < subSteps; i++) {
      // Heating, degC/s: rolling resistance warms the tyre towards the
      // window; slip energy heats it much faster.
      const rollingHeat = 2.2 * clamp(speed / 25, 0, 1.2);
      const slipHeat = 5.0 * slipIntensity;
      const heating = (rollingHeat + slipHeat) * heatFactor;
      // Cooling, 1/s: still-air loss plus airflow at speed. Rolling at
      // 30 m/s with no slip settles around 80 degC; parked, the tyre
      // drifts back to ambient.
      const coolingRate = 0.012 + 0.0009 * speed;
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
