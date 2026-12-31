// drivetrain.js — engine, gearbox and clutch model (pure, node-testable).
// No three.js import (per CONTRACT.md: physics modules stay pure).
//
// Conventions for the integrator (vehicle.js):
//   * speedMs is SIGNED longitudinal speed (+ forward, - reversing).
//   * driveForceN is SIGNED force at the driven wheels (+ forward,
//     - reverse / engine braking while moving forward). Tyre grip, aero
//     drag and the service brakes are the vehicle's job; this module only
//     produces engine force through the gearbox, plus engine braking.
//   * gear: -1 = reverse, 0 = neutral, 1..n = forward gears.
//   * reset() starts in 1st at idle so throttle launches immediately.
//   * Manual paddles: pass gearUp/gearDown booleans; rising edges are
//     detected internally (holding a paddle shifts once), with a short
//     debounce + a small queue so rapid double-pulses still register.
//     Every shift cuts drive torque for the class shift time
//     (this.shiftTimeS: formula 0.05 s, GT3 sequential 0.07, road DCT
//     0.16, classic 0.28; SHIFT_TIME_S = 0.12 remains the default).
//     NOTE vehicle.js adds its own 0.09 s / 25%-force shift cut on top.
//   * Auto mode: upshift rpm rises with throttle (0.58x redline
//     cruising to 0.97x at full throttle, AC auto-shifter behaviour),
//     downshift at low rpm, earlier sequential downshifts under
//     braking (brake input if passed, else inferred deceleration --
//     vehicle.js currently does not pass brake), kickdown on full
//     throttle. Wide hysteresis + 0.3 s anti-hunt: it cannot hunt.
//     Paddles still work in auto and suppress auto shifting briefly.
//   * Auto reverse: in auto mode, holding the brake at a standstill
//     (throttle off) engages reverse; vehicle.js then swaps the pedals
//     so the brake keeps driving backwards and the throttle brakes /
//     re-engages 1st at a standstill. requestReverse()
//     toggles R<->1 directly (manual mode too) when nearly stopped.
//     In manual mode gearDown steps 1 -> N -> R (R refused while still
//     rolling forward faster than ~2 m/s, likewise 1st while reversing).
//   * Launch: in 1st/reverse the clutch slips from standstill — rpm is
//     held up near a throttle-dependent launch rpm and clutchSlip
//     reports 0..~0.85, decaying to 0 once fully engaged. Higher gears
//     bog down to wheel rpm instead of slipping.
//   * Rev limiter cuts drive torque at redline and re-engages ~300 rpm
//     below it, so free-revving / top-gear running bounces on the limiter.
//   * Top speed is bounded by gearing (redline in top gear) and by a
//     drive-force taper approaching carDef.topSpeedKmh, so the car
//     settles near its rated top speed even before aero drag is added.
//   * Everything is NaN-safe: non-finite inputs fall back to sane values
//     and carDef fields are sanitised/clamped in the constructor.

export const SHIFT_TIME_S = 0.12;
const SHIFT_TIME_BY_CLASS = Object.freeze({
  formula: 0.05,
  gt3: 0.07,
  drift: 0.15,
  road: 0.10,
  classic: 0.28,
});

const HP_TO_W = 745.699872;
const TWO_PI = Math.PI * 2;
const CLUTCH_KICK_DURATION_S = 0.28;
const CLUTCH_KICK_BOOST = 0.14;

// ---------------------------------------------------------------- helpers

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v) {
  return clamp(finiteOr(v, 0), 0, 1);
}

function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

/** Sanitised copy of a car definition with every field this module needs. */
function normalizeCarDef(carDef) {
  const d = carDef && typeof carDef === 'object' ? carDef : {};

  let gears = Array.isArray(d.gears)
    ? d.gears.map((g) => finiteOr(g, NaN)).filter((g) => g > 0.2 && g < 8)
    : [];
  if (gears.length === 0) gears = [3.5, 2.5, 1.8, 1.4, 1.1, 0.9];
  gears = gears.slice(0, 10).sort((a, b) => b - a); // gear 1 = largest ratio

  const redlineRpm = clamp(finiteOr(d.redlineRpm, 7000), 3000, 18000);
  const idleRpm = clamp(
    Math.min(finiteOr(d.idleRpm, 900), redlineRpm * 0.4),
    500,
    2000,
  );
  const torqueNm = clamp(finiteOr(d.torqueNm, 400), 50, 2000);
  // If power is missing, derive a figure consistent with the torque curve
  // (~88% of peak torque at redline) so the power cap stays meaningful.
  const derivedHp = (torqueNm * 0.88 * ((redlineRpm * TWO_PI) / 60)) / HP_TO_W;
  const powerHp = clamp(finiteOr(d.powerHp, derivedHp), 30, 2000);

  const carClass = String(d.class || '').toLowerCase();
  const drivetrain = String(d.drivetrain || 'RWD').toUpperCase();
  const efficiency =
    drivetrain === 'AWD' ? 0.82 : drivetrain === 'FWD' ? 0.9 : 0.88;

  return {
    class: carClass,
    powerHp,
    torqueNm,
    massKg: clamp(finiteOr(d.massKg, 1200), 400, 3500),
    gears,
    finalDrive: clamp(finiteOr(d.finalDrive, 3.5), 1.5, 6),
    redlineRpm,
    idleRpm,
    topSpeedKmh: clamp(finiteOr(d.topSpeedKmh, 280), 80, 450),
    drivetrain,
    efficiency,
    wheelRadius: clamp(
      finiteOr(d.wheelRadius ?? d.wheelRadiusM, 0.33),
      0.2,
      0.5,
    ),
    reverseRatio: clamp(
      finiteOr(d.reverseRatio ?? d.reverseGear, gears[0] * 0.9),
      1.8,
      4.5,
    ),
    // Torque-cut duration per shift by gearbox class (AC feel: F1/GT3
    // sequential is a blink, road DCT a beat, classic H-pattern slow).
    shiftTimeS: clamp(
      finiteOr(d.shiftTimeS, SHIFT_TIME_BY_CLASS[carClass] ?? SHIFT_TIME_S),
      0.03,
      0.6,
    ),
  };
}

/** Gear ratio magnitude for a gear (-1 R, 0 N, 1..n); 0 in neutral. */
function ratioForGear(def, gear) {
  const g = Math.trunc(finiteOr(gear, 0));
  if (g === 0) return 0;
  if (g < 0) return def.reverseRatio;
  return def.gears[clamp(g, 1, def.gears.length) - 1];
}

// Full-throttle torque curve anchors: [rpm/redline, fraction of peak torque].
// Rises to peak torque at ~70% of redline, then falls toward redline.
const TORQUE_CURVE = [
  [0.0, 0.5],
  [0.15, 0.66],
  [0.3, 0.8],
  [0.45, 0.91],
  [0.6, 0.985],
  [0.7, 1.0],
  [0.85, 0.97],
  [1.0, 0.88],
  [1.08, 0.72],
];

function torqueCurveFraction(x) {
  if (x <= TORQUE_CURVE[0][0]) return TORQUE_CURVE[0][1];
  for (let i = 1; i < TORQUE_CURVE.length; i++) {
    const [x1, y1] = TORQUE_CURVE[i];
    if (x <= x1) {
      const [x0, y0] = TORQUE_CURVE[i - 1];
      const t = (x - x0) / (x1 - x0);
      // Cosine interpolation: smooth, preserves monotonic segments and the
      // exact peak at 70% redline.
      const s = 0.5 - 0.5 * Math.cos(t * Math.PI);
      return y0 + (y1 - y0) * s;
    }
  }
  return TORQUE_CURVE[TORQUE_CURVE.length - 1][1];
}

/**
 * Full-throttle engine torque (Nm at the crank) at a given rpm.
 * Curve-shaped, and power-limited at high rpm: above ~70% of redline the
 * torque is progressively capped so crank power never exceeds powerHp.
 */
export function engineTorqueNm(carDef, rpm) {
  const def = normalizeCarDef(carDef);
  return engineTorqueForDef(def, rpm);
}

function engineTorqueForDef(def, rpm) {
  const r = clamp(finiteOr(rpm, def.idleRpm), 0, def.redlineRpm * 1.15);
  let torque = def.torqueNm * torqueCurveFraction(r / def.redlineRpm);

  const x = r / def.redlineRpm;
  if (x > 0.7 && r > 1) {
    const omega = (r * TWO_PI) / 60; // rad/s
    const powerCapTorque = (def.powerHp * HP_TO_W) / omega;
    // Blend the cap in between 70% and 85% of redline so peak torque at
    // 70% is exact even if powerHp/torqueNm are loosely matched, while
    // high-rpm running is genuinely power-limited.
    const blend = smoothstep((x - 0.7) / 0.15);
    const capped = Math.min(torque, powerCapTorque);
    torque = torque * (1 - blend) + capped * blend;
    // High-revving cars (torqueNm small vs powerHp/redline) would otherwise
    // never make rated power: curve torque at redline is 0.88x peak, below
    // the power-cap torque. Blend up to full power-cap torque by redline.
    const topBlend = smoothstep((x - 0.85) / 0.15);
    torque = torque * (1 - topBlend) + Math.max(torque, powerCapTorque) * topBlend;
  }
  return Math.max(0, torque);
}

/**
 * Engine rpm implied by road speed in a gear (clutch fully engaged).
 * Uses |speedMs|; neutral returns idleRpm (engine disconnected).
 */
export function rpmForSpeed(carDef, gear, speedMs) {
  const def = normalizeCarDef(carDef);
  return rpmForSpeedDef(def, gear, speedMs);
}

function rpmForSpeedDef(def, gear, speedMs) {
  const ratio = ratioForGear(def, gear);
  if (ratio === 0) return def.idleRpm;
  const wheelOmega = Math.abs(finiteOr(speedMs, 0)) / def.wheelRadius;
  return (wheelOmega * ratio * def.finalDrive * 60) / TWO_PI;
}

/**
 * Road speed (m/s, signed: negative in reverse, 0 in neutral) at a given
 * engine rpm in a gear. Inverse of rpmForSpeed for engaged gears.
 */
export function speedForRpm(carDef, gear, rpm) {
  const def = normalizeCarDef(carDef);
  return speedForRpmDef(def, gear, rpm);
}

function speedForRpmDef(def, gear, rpm) {
  const g = Math.trunc(finiteOr(gear, 0));
  const ratio = ratioForGear(def, g);
  if (ratio === 0) return 0;
  const engineOmega = (Math.max(0, finiteOr(rpm, 0)) * TWO_PI) / 60;
  const speed = (engineOmega / (ratio * def.finalDrive)) * def.wheelRadius;
  return g < 0 ? -speed : speed;
}

/**
 * Drive-force multiplier for a drift-class clutch-kick release pulse.
 * Returns 1.0 for non-drift cars or when no boost timer is active.
 */
export function clutchKickMultiplier(
  carClass,
  timerRemaining,
  duration = CLUTCH_KICK_DURATION_S,
  strength = 1,
) {
  if (String(carClass || '').toLowerCase() !== 'drift') return 1;
  const rem = finiteOr(timerRemaining, 0);
  const dur = finiteOr(duration, CLUTCH_KICK_DURATION_S);
  if (rem <= 0 || dur <= 0) return 1;
  const frac = clamp01(rem / dur) * clamp01(strength);
  return 1 + CLUTCH_KICK_BOOST * frac;
}

// ---------------------------------------------------------------- class

export class Drivetrain {
  constructor(carDef, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    this.carDef = normalizeCarDef(carDef);
    this.def = this.carDef; // alias
    this.numGears = this.carDef.gears.length;
    this.shiftTimeS = this.carDef.shiftTimeS;
    this.revMatch = opts.revMatch !== undefined
      ? !!opts.revMatch
      : !(carDef && typeof carDef === 'object' && carDef.revMatch === false);
    this.reset();
  }

  /** Back to 1st gear at idle (or a given start gear -1..n). */
  reset(startGear = 1) {
    const g = Math.trunc(finiteOr(startGear, 1));
    this.gear = clamp(g, -1, this.numGears);
    this.rpm = this.carDef.idleRpm;
    this.clutchSlip = 0;
    this.limiter = false;
    this.revMatchBlip = 0;
    this.clutchKick = 0;
    this._shiftTimer = 0; // remaining torque-cut time
    this._manualCooldown = 0; // debounce between manual shifts
    this._autoCooldown = 0; // anti-hunting delay between auto shifts
    this._overrideTimer = 0; // paddle override of auto shifting
    this._pendingManual = 0; // queued manual shift steps (-2..2)
    this._pendingTimer = 0; // queued steps expire if not executed
    this._prevGearUp = false;
    this._prevGearDown = false;
    this._prevBrake = 0;
    this._prevClutch = 0;
    this._prevHandbrake = false;
    this._blipTimer = 0;
    this._blipDuration = 0;
    this._blipTargetRpm = 0;
    this._clutchKickTimer = 0;
    this._clutchKickStrength = 0;
    this._prevSpeedDecel = null; // for inferred-braking downshifts
    this._decelSmooth = 0; // m/s^2, positive when slowing
    this._brakeReverseLatch = false; // brake must release before re-toggle
    this._shiftedPending = false; // shift made outside update() (requestReverse)
    return this;
  }

  /**
   * Manually prime a subtle clutch-kick torque pulse on drift-class cars
   * rolling at speed in a forward gear. Returns true if triggered.
   */
  triggerClutchKick(intensity = 1) {
    if (this.carDef.class !== 'drift' || this.gear < 1) return false;
    if (Math.abs(finiteOr(this._lastSpeedMs, 0)) < 5) return false;
    const strength = clamp01(intensity);
    if (strength <= 0) return false;
    this._clutchKickTimer = CLUTCH_KICK_DURATION_S;
    this._clutchKickStrength = strength;
    this.clutchKick = strength;
    return true;
  }

  /**
   * Toggle reverse <-> 1st (from neutral, engages reverse).
   * Refused while rolling faster than ~1.5 m/s. Returns success.
   */
  requestReverse() {
    if (Math.abs(finiteOr(this._lastSpeedMs, 0)) > 1.5) return false;
    this._shiftTo(this.gear === -1 ? 1 : -1);
    this._shiftedPending = true;
    return true;
  }

  /** Engage 1st from reverse/neutral when nearly stopped. Returns success. */
  requestForward() {
    if (this.gear >= 1) return true;
    if (Math.abs(finiteOr(this._lastSpeedMs, 0)) > 1.5) return false;
    this._shiftTo(1);
    this._shiftedPending = true;
    return true;
  }

  /** Select neutral (always allowed). Returns success. */
  requestNeutral() {
    if (this.gear !== 0) {
      this._shiftTo(0);
      this._shiftedPending = true;
    }
    return true;
  }

  _shiftTo(newGear, speedMs = this._lastSpeedMs) {
    const g = clamp(Math.trunc(newGear), -1, this.numGears);
    if (g === this.gear) return false;
    const prevGear = this.gear;
    this.gear = g;
    this._shiftTimer = this.shiftTimeS;
    this._autoCooldown = Math.max(this._autoCooldown, 0.3); // anti-hunt

    // Optional downshift rev-match blip: brief throttle pulse toward the
    // lower gear's wheel-matched RPM (never over-revving or stalling).
    const speed = finiteOr(speedMs, 0);
    if (this.revMatch && prevGear > g && g >= 1 && Math.abs(speed) > 1.5) {
      const matched = rpmForSpeedDef(this.carDef, g, speed);
      if (matched > Math.max(this.rpm, this.carDef.idleRpm * 1.4)) {
        this._blipTargetRpm = clamp(
          matched * 1.03,
          this.carDef.idleRpm,
          this.carDef.redlineRpm * 0.98,
        );
        this._blipDuration = clamp(Math.max(this.shiftTimeS, 0.14), 0.1, 0.24);
        this._blipTimer = this._blipDuration;
      } else {
        this._blipTimer = 0;
        this._blipDuration = 0;
        this._blipTargetRpm = 0;
      }
    } else {
      this._blipTimer = 0;
      this._blipDuration = 0;
      this._blipTargetRpm = 0;
    }
    return true;
  }

  /** One manual step; returns true if the gear actually changed. */
  _manualStep(dir, speedMs) {
    const target = this.gear + dir;
    if (target < -1 || target > this.numGears) return false;
    // Gearbox protection: no reverse while rolling forward, no 1st while
    // rolling backward (neutral in between is always fine).
    if (target === -1 && speedMs > 2) return false;
    if (target === 1 && this.gear === 0 && speedMs < -2) return false;
    // Refuse a downshift that would massively over-rev the engine.
    if (dir < 0 && target >= 1) {
      const predicted = rpmForSpeedDef(this.carDef, target, speedMs);
      if (predicted > this.carDef.redlineRpm * 1.15) return false;
    }
    return this._shiftTo(target);
  }

  /**
   * Advance one step.
   * @param {number} dt seconds (clamped 0..0.1)
   * @param {number} speedMs signed longitudinal speed, m/s
   * @param {number} throttle 0..1
   * @param {boolean} gearUp paddle (edge-detected internally)
   * @param {boolean} gearDown paddle (edge-detected internally)
   * @param {boolean} autoGear automatic shifting + auto reverse
   * @param {number} [brake] 0..1, only used for auto-reverse engagement
   * @param {number} [clutch] 0..1, optional clutch input for drift clutch-kick
   * @param {boolean} [handbrake] optional handbrake state for drift clutch-kick
   * @returns {{rpm:number, gear:number, driveForceN:number,
   *            shifted:boolean, clutchSlip:number, revMatchBlip:number,
   *            clutchKick:number}}
   */
  update(dt, speedMs, throttle, gearUp, gearDown, autoGear, brake = 0, clutch = 0, handbrake = false) {
    const def = this.carDef;
    const step = clamp(finiteOr(dt, 0), 0, 0.1);
    const speed = finiteOr(speedMs, 0);
    const thr = clamp01(throttle);
    const brk = clamp01(brake);
    const cl = clamp01(clutch);
    const hb = !!handbrake;
    const auto = !!autoGear;
    this._lastSpeedMs = speed;
    let shifted = this._shiftedPending;
    this._shiftedPending = false;

    // ---- timers ------------------------------------------------------
    this._shiftTimer = Math.max(0, this._shiftTimer - step);
    this._manualCooldown = Math.max(0, this._manualCooldown - step);
    this._autoCooldown = Math.max(0, this._autoCooldown - step);
    this._overrideTimer = Math.max(0, this._overrideTimer - step);
    this._blipTimer = Math.max(0, this._blipTimer - step);
    this._clutchKickTimer = Math.max(0, this._clutchKickTimer - step);
    if (this._pendingManual !== 0) {
      this._pendingTimer -= step;
      if (this._pendingTimer <= 0) this._pendingManual = 0;
    }
    if (brk < 0.2) this._brakeReverseLatch = false;

    // ---- auto reverse / auto neutral ---------------------------------
    this._brakeHoldTimer = (Math.abs(speed) < 0.6 && thr < 0.2 && brk > 0.5)
      ? (this._brakeHoldTimer || 0) + step : 0;
    if (auto && this._brakeHoldTimer > 0.25 && this.gear >= 0 && !this._brakeReverseLatch) {
      // Brake held at a standstill: engage reverse. Latch until the
      // brake is released so holding it cannot flip-flop the gearbox.
      // (Back to 1st is vehicle.js: throttle held at a standstill in
      // reverse, since the pedals swap there — a brake tap must NOT
      // toggle, or every fresh S press would select 1st instead.)
      if (this._shiftTo(-1)) shifted = true;
      this._brakeReverseLatch = true;
      this._pendingManual = 0;
    }
    if (auto && this.gear === 0 && thr > 0.05) {
      if (this._shiftTo(1)) shifted = true;
    }

    // ---- manual paddles (edge-triggered + debounce + small queue) ----
    const up = !!gearUp;
    const down = !!gearDown;
    if (up && !this._prevGearUp && !(down && !this._prevGearDown)) {
      this._pendingManual = clamp(this._pendingManual + 1, -2, 2);
      this._pendingTimer = 0.35;
    } else if (down && !this._prevGearDown) {
      this._pendingManual = clamp(this._pendingManual - 1, -2, 2);
      this._pendingTimer = 0.35;
    }
    this._prevGearUp = up;
    this._prevGearDown = down;

    let manualShifted = false;
    if (this._pendingManual !== 0 && this._manualCooldown <= 0) {
      const dir = Math.sign(this._pendingManual);
      if (this._manualStep(dir, speed)) {
        shifted = true;
        manualShifted = true;
        this._pendingManual -= dir;
        this._manualCooldown = Math.max(0.06, this.shiftTimeS * 0.85);
        if (auto) this._overrideTimer = 2.5;
      } else {
        this._pendingManual = 0; // blocked (end of box / protection)
      }
    }

    // ---- automatic shifting ------------------------------------------
    // Inferred braking: vehicle.js does not pass the brake pedal, so
    // strong deceleration at closed throttle counts as braking for
    // downshift purposes (assists.md SS4.3: downshift on braking).
    if (step > 0 && this._prevSpeedDecel !== null) {
      const decel = (this._prevSpeedDecel - speed) / step;
      const blend = 1 - Math.exp(-step / 0.15);
      this._decelSmooth += (clamp(decel, -20, 20) - this._decelSmooth) * blend;
    }
    this._prevSpeedDecel = speed;
    const braking = brk > 0.3 || (thr < 0.08 && this._decelSmooth > 2.0 && speed > 5);

    if (auto && this.gear >= 1 && !manualShifted && this._autoCooldown <= 0) {
      const wheelRpm = rpmForSpeedDef(def, this.gear, speed);
      const override = this._overrideTimer > 0;
      // Upshift point rises with throttle: ~0.58x redline cruising,
      // 0.66x at 30% throttle, 0.97x flat out (was 0.90-0.97x always,
      // so part-throttle auto held gears to near-redline like a
      // stuck sport mode). Lift-off/braking holds the gear for engine
      // braking unless over-revving.
      // Closed throttle never economy-upshifts (lift-off at high rpm
      // holds gear/engine braking; only over-rev protection shifts).
      const upFrac = thr < 0.12
        ? 0.96
        : 0.58 + 0.39 * Math.pow(thr, 1.3);

      if (Math.abs(speed) < 1 && this.gear > 1 && thr < 0.9) {
        // Stopped in a high gear: drop straight to 1st for the launch.
        if (this._shiftTo(1)) shifted = true;
      } else if (
        this.gear < this.numGears &&
        wheelRpm > def.redlineRpm * upFrac &&
        rpmForSpeedDef(def, this.gear + 1, speed) > def.idleRpm * 1.5
      ) {
        // Runs even during paddle override at high rpm: over-rev guard.
        if (this._shiftTo(this.gear + 1)) shifted = true;
      } else if (!override && this.gear > 1) {
        const predictedDown = rpmForSpeedDef(def, this.gear - 1, speed);
        const kickdown =
          thr > 0.85 &&
          wheelRpm < def.redlineRpm * 0.6 &&
          predictedDown < def.redlineRpm * 0.88;
        // Braking downshift: sequential steps keeping rpm in the
        // 0.52-0.88x redline band, so engine braking + corner-exit
        // gear are ready (was: only below ~0.33x redline, i.e. the
        // box sat in 6th until ~90 km/h). Predicted-rpm cap is the
        // over-rev protection; 0.3 s anti-hunt spaces the steps.
        const brakeDown =
          braking &&
          wheelRpm < def.redlineRpm * 0.52 &&
          predictedDown < def.redlineRpm * 0.88;
        const lowRpm =
          wheelRpm <
            Math.max(def.idleRpm * 1.7, def.redlineRpm * (0.32 + 0.12 * thr)) &&
          predictedDown < def.redlineRpm * 0.95;
        // Downshift thresholds (<=0.52x braking, <=0.44x low-rpm,
        // kickdown <=0.65x at full throttle where upshift is 0.97x)
        // sit below the matching upshift points: no hunting.
        if (kickdown || brakeDown || lowRpm) {
          if (this._shiftTo(this.gear - 1)) shifted = true;
        }
      }
    }

    // ---- drift clutch-kick response ----------------------------------
    const clutchReleased = this._prevClutch > 0.55 && cl <= 0.25;
    const hbReleased = this._prevHandbrake && !hb;
    if (
      def.class === 'drift' &&
      (clutchReleased || hbReleased) &&
      this.gear >= 1 &&
      thr > 0.4 &&
      Math.abs(speed) > 5
    ) {
      const releaseAmt = clutchReleased ? clamp01(this._prevClutch - cl) : 0.7;
      this._clutchKickTimer = CLUTCH_KICK_DURATION_S;
      this._clutchKickStrength = clamp01(Math.max(releaseAmt, 0.5) * thr);
    }
    this._prevClutch = cl;
    this._prevHandbrake = hb;
    if (this.gear < 1 || thr < 0.15 || cl > 0.5 || this.limiter) {
      this._clutchKickTimer = 0;
      this._clutchKickStrength = 0;
    }
    this.clutchKick = def.class === 'drift' && this._clutchKickTimer > 0
      ? clamp01(this._clutchKickTimer / CLUTCH_KICK_DURATION_S) * this._clutchKickStrength
      : 0;

    // ---- engine rpm ----------------------------------------------------
    const gear = this.gear;
    const wheelRpm = gear === 0 ? 0 : rpmForSpeedDef(def, gear, speed);
    let targetRpm;
    let rpmRate;
    if (gear === 0) {
      // Free-revving in neutral; limiter target drops so it bounces.
      const freeRev = def.idleRpm + thr * (def.redlineRpm - def.idleRpm) * 0.98;
      targetRpm = this.limiter
        ? Math.min(freeRev, def.redlineRpm - 450)
        : Math.min(freeRev, def.redlineRpm + 50);
      rpmRate = targetRpm > this.rpm ? 9 : 7;
    } else if (gear === 1 || gear === -1) {
      // Launch clutch: rpm held at a throttle-dependent launch speed
      // until the wheels catch up, then locked to wheel rpm.
      const launchCeiling = Math.min(def.redlineRpm * 0.6, def.idleRpm + 3200);
      const launchRpm = def.idleRpm + thr * (launchCeiling - def.idleRpm);
      targetRpm = Math.max(wheelRpm, Math.min(launchRpm, def.redlineRpm));
      rpmRate = targetRpm > wheelRpm + 200 ? 10 : 28;
    } else {
      // Engaged higher gear: rpm locked to the wheels, idle floor so the
      // engine bogs rather than stalls at very low speed.
      targetRpm = Math.max(wheelRpm, def.idleRpm);
      rpmRate = 28;
    }
    if (this._blipTimer > 0 && gear >= 1 && !this.limiter && this._blipTargetRpm > 0) {
      targetRpm = Math.max(targetRpm, this._blipTargetRpm);
      rpmRate = Math.max(rpmRate, 38);
      this.revMatchBlip = this._blipDuration > 0
        ? clamp01(this._blipTimer / this._blipDuration)
        : 0;
    } else {
      this._blipTimer = 0;
      this.revMatchBlip = 0;
    }
    if (this.clutchKick > 0 && gear >= 1 && !this.limiter) {
      const kickTarget = Math.min(def.redlineRpm * 0.9, targetRpm + 350 * this.clutchKick);
      targetRpm = Math.max(targetRpm, kickTarget);
    }
    const alpha = step > 0 ? 1 - Math.exp(-rpmRate * step) : 0;
    this.rpm += (targetRpm - this.rpm) * alpha;
    if (!Number.isFinite(this.rpm)) this.rpm = def.idleRpm;
    this.rpm = clamp(this.rpm, 0, def.redlineRpm * 1.2);

    // Rev limiter with hysteresis (bounce).
    if (this.rpm >= def.redlineRpm - 10) this.limiter = true;
    else if (this.rpm < def.redlineRpm - 300) this.limiter = false;

    // ---- clutch slip ---------------------------------------------------
    let slipBase = 0;
    if (gear === 1 || gear === -1) {
      const engageSpeed = Math.abs(speedForRpmDef(def, gear, def.idleRpm * 2.2));
      slipBase =
        engageSpeed > 0
          ? clamp01(1 - Math.abs(speed) / engageSpeed) * 0.85
          : 0;
    }
    // Reported slip only while actually launching (throttle applied);
    // at a standstill with no throttle the clutch is simply open/idle.
    this.clutchSlip = slipBase * clamp01(thr * 3);

    // ---- drive force ---------------------------------------------------
    let driveForceN = 0;
    if (gear !== 0 && this._shiftTimer <= 0) {
      const ratio = ratioForGear(def, gear);
      const totalRatio = ratio * def.finalDrive;
      const gearSign = gear < 0 ? -1 : 1;
      const effRpm = clamp(this.rpm, def.idleRpm * 0.8, def.redlineRpm);

      // Engine drive component (throttle-driven, limiter cuts it).
      let drive = 0;
      if (thr > 0 && !this.limiter) {
        const engineTorque = engineTorqueForDef(def, effRpm) * thr;
        drive =
          (engineTorque * totalRatio * def.efficiency) / def.wheelRadius;
        drive *= 1 - 0.3 * slipBase; // clutch transmits less while slipping
        if (this.clutchKick > 0) {
          drive *= clutchKickMultiplier(
            def.class,
            this._clutchKickTimer,
            CLUTCH_KICK_DURATION_S,
            this._clutchKickStrength,
          );
        }

        // Top-speed taper: fade drive force out approaching the rated
        // top speed (forward) or a sane reverse limit, so gearing/drag
        // settle the car near topSpeedKmh.
        if (gear > 0 && speed > 0) {
          const speedKmh = speed * 3.6;
          const taper =
            1 -
            smoothstep(
              (speedKmh - def.topSpeedKmh * 0.99) / (def.topSpeedKmh * 0.025),
            );
          drive *= taper;
        } else if (gear < 0 && speed < 0) {
          const revKmh = -speed * 3.6;
          drive *= 1 - smoothstep((revKmh - 35) / 12);
        }
        drive *= gearSign;
      }

      // Engine braking: friction torque through the gearbox, opposite
      // the direction of travel, fading in as the throttle closes and
      // only once the clutch is substantially engaged.
      let engineBraking = 0;
      const engagement = gear === 1 || gear === -1 ? 1 - slipBase : 1;
      const speedFactor = clamp01((Math.abs(speed) - 0.3) / 1.7);
      if (thr < 1 && speedFactor > 0 && wheelRpm > def.idleRpm * 1.2) {
        // Friction/pumping torque ~10% of peak torque at 0.7x redline
        // (trimmed from 0.05+0.16x^2: GT3 3rd@6000rpm lift-off was
        // 1.01 m/s^2 before aero/rolling, now ~0.82; road 3rd ~0.55).
        const frictionTorque =
          def.torqueNm * (0.04 + 0.13 * Math.pow(effRpm / def.redlineRpm, 2));
        engineBraking =
          ((1 - thr) * frictionTorque * totalRatio * def.efficiency) /
          def.wheelRadius;
        engineBraking *= engagement * speedFactor;
        engineBraking = Math.min(engineBraking, def.massKg * 2.8);
        engineBraking *= -Math.sign(speed);
      }

      driveForceN = drive + engineBraking;
    }
    if (!Number.isFinite(driveForceN)) driveForceN = 0;
    this._prevBrake = brk;

    return {
      rpm: this.rpm,
      gear: this.gear,
      driveForceN,
      shifted,
      clutchSlip: this.clutchSlip,
      revMatchBlip: this.revMatchBlip,
      clutchKick: this.clutchKick,
    };
  }
}

/**
 * Standalone form of Drivetrain#requestReverse for callers that prefer a
 * free function: requestReverse(drivetrain) -> bool.
 */
export function requestReverse(drivetrain) {
  return drivetrain && typeof drivetrain.requestReverse === 'function'
    ? drivetrain.requestReverse()
    : false;
}

export default Drivetrain;
