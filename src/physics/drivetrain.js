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
//     Every shift cuts drive torque for ~0.12 s (SHIFT_TIME_S).
//   * Auto mode: upshift near redline, downshift at low rpm (wide
//     hysteresis so it cannot hunt), kickdown on full throttle.
//     Paddles still work in auto and suppress auto shifting briefly.
//   * Auto reverse: in auto mode, holding the brake at a standstill
//     (throttle off) engages reverse; the THROTTLE then drives the car
//     backwards and the brake still brakes. A fresh brake tap at a
//     standstill in reverse toggles back to 1st. requestReverse()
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

const HP_TO_W = 745.699872;
const TWO_PI = Math.PI * 2;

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

  const drivetrain = String(d.drivetrain || 'RWD').toUpperCase();
  const efficiency =
    drivetrain === 'AWD' ? 0.82 : drivetrain === 'FWD' ? 0.9 : 0.88;

  return {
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

// ---------------------------------------------------------------- class

export class Drivetrain {
  constructor(carDef) {
    this.carDef = normalizeCarDef(carDef);
    this.def = this.carDef; // alias
    this.numGears = this.carDef.gears.length;
    this.reset();
  }

  /** Back to 1st gear at idle (or a given start gear -1..n). */
  reset(startGear = 1) {
    const g = Math.trunc(finiteOr(startGear, 1));
    this.gear = clamp(g, -1, this.numGears);
    this.rpm = this.carDef.idleRpm;
    this.clutchSlip = 0;
    this.limiter = false;
    this._shiftTimer = 0; // remaining torque-cut time
    this._manualCooldown = 0; // debounce between manual shifts
    this._autoCooldown = 0; // anti-hunting delay between auto shifts
    this._overrideTimer = 0; // paddle override of auto shifting
    this._pendingManual = 0; // queued manual shift steps (-2..2)
    this._pendingTimer = 0; // queued steps expire if not executed
    this._prevGearUp = false;
    this._prevGearDown = false;
    this._prevBrake = 0;
    this._brakeReverseLatch = false; // brake must release before re-toggle
    this._shiftedPending = false; // shift made outside update() (requestReverse)
    return this;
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

  _shiftTo(newGear) {
    const g = clamp(Math.trunc(newGear), -1, this.numGears);
    if (g === this.gear) return false;
    this.gear = g;
    this._shiftTimer = SHIFT_TIME_S;
    this._autoCooldown = Math.max(this._autoCooldown, 0.4);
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
   * @returns {{rpm:number, gear:number, driveForceN:number,
   *            shifted:boolean, clutchSlip:number}}
   */
  update(dt, speedMs, throttle, gearUp, gearDown, autoGear, brake = 0) {
    const def = this.carDef;
    const step = clamp(finiteOr(dt, 0), 0, 0.1);
    const speed = finiteOr(speedMs, 0);
    const thr = clamp01(throttle);
    const brk = clamp01(brake);
    const auto = !!autoGear;
    this._lastSpeedMs = speed;
    let shifted = this._shiftedPending;
    this._shiftedPending = false;

    // ---- timers ------------------------------------------------------
    this._shiftTimer = Math.max(0, this._shiftTimer - step);
    this._manualCooldown = Math.max(0, this._manualCooldown - step);
    this._autoCooldown = Math.max(0, this._autoCooldown - step);
    this._overrideTimer = Math.max(0, this._overrideTimer - step);
    if (this._pendingManual !== 0) {
      this._pendingTimer -= step;
      if (this._pendingTimer <= 0) this._pendingManual = 0;
    }
    if (brk < 0.2) this._brakeReverseLatch = false;

    // ---- auto reverse / auto neutral ---------------------------------
    if (auto && Math.abs(speed) < 0.6 && thr < 0.2 && brk > 0.5) {
      if (this.gear >= 0 && !this._brakeReverseLatch) {
        // Brake held at a standstill: engage reverse. Latch until the
        // brake is released so holding it cannot flip-flop the gearbox.
        if (this._shiftTo(-1)) shifted = true;
        this._brakeReverseLatch = true;
        this._pendingManual = 0;
      } else if (
        this.gear === -1 &&
        !this._brakeReverseLatch &&
        this._prevBrake <= 0.5
      ) {
        // Fresh brake tap at a standstill in reverse: back to 1st.
        // (Requiring a rising edge means braking to a stop while
        // reversing does not toggle you into 1st.)
        if (this._shiftTo(1)) shifted = true;
        this._brakeReverseLatch = true;
        this._pendingManual = 0;
      }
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
        this._manualCooldown = 0.09;
        if (auto) this._overrideTimer = 2.5;
      } else {
        this._pendingManual = 0; // blocked (end of box / protection)
      }
    }

    // ---- automatic shifting ------------------------------------------
    if (auto && this.gear >= 1 && !manualShifted && this._autoCooldown <= 0) {
      const wheelRpm = rpmForSpeedDef(def, this.gear, speed);
      const override = this._overrideTimer > 0;

      if (Math.abs(speed) < 1 && this.gear > 1 && thr < 0.9) {
        // Stopped in a high gear: drop straight to 1st for the launch.
        if (this._shiftTo(1)) shifted = true;
      } else if (
        this.gear < this.numGears &&
        wheelRpm > def.redlineRpm * (0.9 + 0.07 * thr) &&
        rpmForSpeedDef(def, this.gear + 1, speed) > def.idleRpm * 1.5
      ) {
        // Upshift near redline (earlier at part throttle). Runs even
        // during paddle override: it is also the over-rev protection.
        if (this._shiftTo(this.gear + 1)) shifted = true;
      } else if (!override && this.gear > 1) {
        const kickdown =
          thr > 0.85 &&
          wheelRpm < def.redlineRpm * 0.62 &&
          rpmForSpeedDef(def, this.gear - 1, speed) < def.redlineRpm * 0.92;
        const lowRpm =
          wheelRpm <
            Math.max(def.idleRpm * 1.7, def.redlineRpm * (0.3 + 0.1 * thr)) &&
          rpmForSpeedDef(def, this.gear - 1, speed) < def.redlineRpm * 0.95;
        // Downshift threshold (<=~0.4 redline, kickdown <=0.62) sits far
        // below the upshift threshold (>=0.9 redline): hysteresis means
        // the box cannot hunt between two gears. Kickdown repeats on
        // successive cooldowns if one step is not enough.
        if (kickdown || lowRpm) {
          if (this._shiftTo(this.gear - 1)) {
            shifted = true;
            if (kickdown) this._autoCooldown = 0.3;
          }
        }
      }
    }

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

        // Top-speed taper: fade drive force out approaching the rated
        // top speed (forward) or a sane reverse limit, so gearing/drag
        // settle the car near topSpeedKmh.
        if (gear > 0 && speed > 0) {
          const speedKmh = speed * 3.6;
          const taper =
            1 -
            smoothstep(
              (speedKmh - def.topSpeedKmh * 0.95) / (def.topSpeedKmh * 0.06),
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
        const frictionTorque =
          def.torqueNm * (0.05 + 0.16 * Math.pow(effRpm / def.redlineRpm, 2));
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
