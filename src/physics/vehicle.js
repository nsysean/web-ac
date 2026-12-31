// vehicle.js — bicycle-model vehicle physics (pure JS, no three.js, node-testable).
//
// Conventions (per CONTRACT / team brief):
//   heading 0 = facing -Z; forward = (sin h, -cos h); right = (cos h, sin h)
//   in (x, z). steer > 0 = right, heading increases turning right.
//   Body axes: u = longitudinal velocity (forward +), s = lateral velocity
//   (right +), yawRate > 0 = turning right.
//   slipAngleF/R: atan2(axle lateral velocity, |u|) minus steer (front), so a
//   positive slip angle means the tyre is sliding right and the lateral tyre
//   force points left. wheelSpin is rad/s per wheel [fl, fr, rl, rr].
//   state.fuel and state.damage are fractions 0..1. state.speedKmh is the
//   (positive) ground speed; state.speedMs is signed longitudinal speed.
//
// Tyre / drivetrain come from the sibling modules (tyres.js, drivetrain.js).
// The tyre helpers are probed once at load to learn their sign convention and
// stiffness scale, so this file stays correct whichever sign convention the
// tyre model uses; every value coming back is NaN-guarded and clamped to a
// friction ellipse, so a surprising curve can change feel, never stability.

import { surfaceGrip, tyreGripForce, longitudinalGrip, compoundProfile, tyreTempGripFactor, wetThermalCoolingFactor } from './tyres.js';
import { Drivetrain } from './drivetrain.js';

const G = 9.81;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const fin = (v, fallback) => (Number.isFinite(v) ? v : fallback);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------------
// Tyre helper calibration (sign + stiffness), probed once.
// Target: at slip 0.06 rad, 4000 N load, mu 1, an axle/tyre should already
// make ~80% of its peak lateral force; longitudinally ~85% at slip ratio
// 0.08. If the helper already returns Newtons with a sane curve the scale
// lands near 1; if it returns a normalised coefficient the scale fixes units.
// Peak force is separately capped by the friction ellipse in the step, so
// this calibration only sets how eagerly force builds with slip.
// ---------------------------------------------------------------------------
function probe(fn, x, target) {
  try {
    const v = fn(x, 4000, 1);
    if (Number.isFinite(v) && Math.abs(v) > 1e-9) {
      return { sign: v > 0 ? 1 : -1, scale: clamp(target / Math.abs(v), 0.2, 60), ok: true };
    }
  } catch (_) { /* fall through to inline curve */ }
  return { sign: 1, scale: 1, ok: false };
}
// Lateral: desired force opposes our slip angle (F = -K * alpha).
const LAT = probe(tyreGripForce, 0.06, 3200);
const LAT_IN = LAT.sign > 0 ? -1 : 1; // input sign that yields F opposing alpha
// Longitudinal: desired force follows slip ratio (spinning wheel drives fwd).
const LON = probe(longitudinalGrip, 0.08, 3400);
const LON_IN = LON.sign > 0 ? 1 : -1;

function lateralForce(alpha, loadN, mu, stiff = 1) {
  if (!(loadN > 0) || !(mu > 0)) return 0;
  const cap = 1.35 * mu * loadN;
  // The helper is a per-tyre model (Fz0 ~3200 N, peak slip ~7.3 deg per
  // recon tyre-model.md), so evaluate it at half the axle load and double:
  // passing the whole axle load double-counts load sensitivity and costs
  // ~18% of peak force. A mild extra load factor keeps cornering
  // stiffness sub-linear in axle load, so braking load transfer cannot
  // inflate front stiffness far past the rear (a*Cf >> b*Cr is what made
  // the car yaw-unstable above ~140 km/h under brakes: spin on steer).
  const loadFactor = clamp(Math.pow(6500 / Math.max(loadN, 1), 0.12), 0.82, 1.12);
  const k = stiff * loadFactor;
  if (LAT.ok) {
    try {
      const f = 2 * tyreGripForce(LAT_IN * alpha, loadN / 2, mu) * LAT.scale * k;
      if (Number.isFinite(f)) return clamp(f, -cap, cap);
    } catch (_) { /* inline fallback below */ }
  }
  return clamp(-mu * loadN * Math.tanh((16 * alpha) / Math.max(mu, 0.2)) * k, -cap, cap);
}

function longitudinalForce(slipRatio, loadN, mu) {
  if (!(loadN > 0) || !(mu > 0)) return 0;
  const cap = 1.35 * mu * loadN;
  if (LON.ok) {
    try {
      const f = 2 * longitudinalGrip(LON_IN * slipRatio, loadN / 2, mu) * LON.scale;
      if (Number.isFinite(f)) return clamp(f, -cap, cap);
    } catch (_) { /* inline fallback below */ }
  }
  return clamp(mu * loadN * Math.tanh((14 * slipRatio) / Math.max(mu, 0.2)), -cap, cap);
}

// ---------------------------------------------------------------------------
// Surface handling. sampleSurface() may report grip already including the
// surface (grass ~0.45) or a base/weather grip (1 dry, ~0.7 wet) with the
// surface name separate; the heuristic below handles both without squaring
// the grass penalty.
// ---------------------------------------------------------------------------
const SURFACE_FALLBACK = { asphalt: 1, pit: 0.97, kerb: 0.88, grass: 0.45, gravel: 0.38 };
const SURFACE_CRR = { asphalt: 0.012, pit: 0.012, kerb: 0.02, grass: 0.11, gravel: 0.22 };
const SURFACE_PLOUGH = { asphalt: 0, pit: 0, kerb: 0, grass: 0.0035, gravel: 0.006 }; // x mass, v^2 drag

function roadGrade(sample) {
  return clamp(fin(sample?.grade ?? sample?.slope, 0), -0.45, 0.45);
}

function surfaceInfo(surface) {
  const name = (surface && typeof surface.surface === 'string')
    ? surface.surface.toLowerCase() : 'asphalt';
  let nameMult = SURFACE_FALLBACK[name] ?? 1;
  try {
    const v = surfaceGrip(name);
    if (Number.isFinite(v) && v > 0.02) nameMult = clamp(v, 0.05, 1.25);
  } catch (_) { /* fallback map */ }
  let mult;
  const grip = surface ? surface.grip : undefined;
  if (surface?.gripAuthoritative && Number.isFinite(grip) && grip > 0) {
    mult = grip;
    // The sample already includes dry surface grip and the asphalt weather factor.
    if (surface.wetness > 0) {
      const asphaltWet = surfaceGrip('asphalt', surface.wetness) / surfaceGrip('asphalt', 0);
      const surfWet = surfaceGrip(name, surface.wetness) / nameMult;
      mult *= surfWet / Math.max(0.05, asphaltWet);
    }
  } else {
    mult = Number.isFinite(grip) && grip > 0
      ? (Math.abs(grip - nameMult) < 0.08 ? grip : grip * nameMult) : nameMult;
    if (surface?.wetness > 0) mult *= surfaceGrip(name, surface.wetness) / nameMult;
  }
  return {
    name,
    y: fin(surface?.y, 0),
    grade: roadGrade(surface),
    heading: Number.isFinite(surface?.heading) ? surface.heading : null,
    wetness: clamp(fin(surface?.wetness, 0), 0, 1),
    mult: clamp(mult, 0.05, 1.25),
    crr: SURFACE_CRR[name] ?? 0.012,
    plough: SURFACE_PLOUGH[name] ?? 0,
    offTrack: name === 'grass' || name === 'gravel',
    kerb: name === 'kerb',
  };
}

// ---------------------------------------------------------------------------
// Car definition normalisation. CONTRACT fields are used as documented;
// dimensionless fields (tyreGrip / downforce / brakePower) are interpreted
// by magnitude so a coefficient, a percent, or Newtons all behave sanely.
// ---------------------------------------------------------------------------
const CLASS_GEO = {
  road:    { wheelbase: 2.70, cgH: 0.50, track: 1.58, wheelR: 0.33, lock: 0.58, steerRate: 4.2, frontFrac: 0.50, brakeBias: 0.63, tyreGrip: 1.02, downforce: 0.08, latF: 0.89, latR: 1.09 },
  gt3:     { wheelbase: 2.72, cgH: 0.36, track: 1.62, wheelR: 0.34, lock: 0.48, steerRate: 3.8, frontFrac: 0.47, brakeBias: 0.60, tyreGrip: 1.35, downforce: 1.15, latF: 0.85, latR: 1.14 },
  formula: { wheelbase: 3.55, cgH: 0.30, track: 1.80, wheelR: 0.36, lock: 0.38, steerRate: 3.0, frontFrac: 0.45, brakeBias: 0.57, tyreGrip: 1.55, downforce: 2.4, latF: 0.87, latR: 1.11 },
  classic: { wheelbase: 2.45, cgH: 0.55, track: 1.45, wheelR: 0.34, lock: 0.55, steerRate: 3.4, frontFrac: 0.48, brakeBias: 0.62, tyreGrip: 0.95, downforce: 0.02, latF: 0.93, latR: 1.05 },
  drift:   { wheelbase: 2.62, cgH: 0.45, track: 1.56, wheelR: 0.33, lock: 0.68, steerRate: 5.5, frontFrac: 0.52, brakeBias: 0.60, tyreGrip: 1.12, downforce: 0.15, latF: 0.96, latR: 0.98 },
};

function normaliseCarDef(def) {
  const d = (def && typeof def === 'object') ? def : {};
  const cls = String(d.class ?? '').toLowerCase();
  const geo = Object.hasOwn(CLASS_GEO, cls) ? CLASS_GEO[cls] : CLASS_GEO.road;
  const massKg = clamp(fin(d.massKg, 1250), 450, 2600);
  const powerHp = clamp(fin(d.powerHp, 250), 40, 1600);
  const redlineRpm = clamp(fin(d.redlineRpm, 7500), 3000, 18000);
  const idleRpm = clamp(fin(d.idleRpm, 900), 500, Math.min(2000, redlineRpm - 500));
  let tyreGrip = fin(d.tyreGrip, geo.tyreGrip);
  if (tyreGrip > 3 && tyreGrip <= 200) tyreGrip /= 100; // percent form
  tyreGrip = clamp(tyreGrip, 0.55, 1.9);
  const gears = (Array.isArray(d.gears) && d.gears.length)
    ? d.gears.map((g) => clamp(fin(g, 1), 0.3, 6)).filter((g) => g > 0)
    : [3.2, 2.1, 1.5, 1.15, 0.9, 0.72];
  const drivetrain = ['RWD', 'FWD', 'AWD'].includes(String(d.drivetrain).toUpperCase())
    ? String(d.drivetrain).toUpperCase() : 'RWD';
  return {
    ...d,
    class: cls,
    massKg,
    powerHp,
    torqueNm: clamp(fin(d.torqueNm, powerHp * 1.1), 60, 1600),
    drivetrain,
    gears,
    finalDrive: clamp(fin(d.finalDrive, 3.6), 1.5, 6.5),
    redlineRpm,
    idleRpm,
    topSpeedKmh: clamp(fin(d.topSpeedKmh, 240), 120, 380),
    accel0_100: clamp(fin(d.accel0_100, 6), 1.5, 20),
    tyreGrip,
    downforce: fin(d.downforce, geo.downforce),
    brakePower: fin(d.brakePower, 1),
    _geo: geo,
  };
}

export function factoryAssistsForCar(carDef) {
  const cls = String(carDef?.class ?? '').toLowerCase();
  const year = carDef?.year;
  return {
    abs: typeof carDef?.hasAbs === 'boolean' ? carDef.hasAbs : cls === 'road' || cls === 'gt3',
    tc: typeof carDef?.hasTc === 'boolean' ? carDef.hasTc
      : cls === 'gt3' || (cls === 'road' && !(year > 0 && year < 1986)),
  };
}

function normaliseAssists(a, carDef, base) {
  const out = base ? { ...base } : {
    abs: true, tc: true, absMode: 'on', tcMode: 'on', autoGear: true, stability: 0.5,
    fuelConsumption: true, fuelMultiplier: 1, tyreWear: 1, tyreWearMultiplier: 1,
    damage: 1, damageMultiplier: 1, tyreBlankets: true, slipstream: 1,
  };
  if (a && typeof a === 'object') {
    const factory = factoryAssistsForCar(carDef);
    for (const key of ['abs', 'tc']) {
      const modeKey = key + 'Mode';
      const mode = a[modeKey];
      if (mode === 'factory' || mode === 'on' || mode === 'off') {
        out[modeKey] = mode;
        out[key] = mode === 'factory' ? factory[key] : mode === 'on';
      } else if (a[key] !== undefined) {
        out[key] = !!a[key];
        out[modeKey] = out[key] ? 'on' : 'off';
      }
    }
    for (const key of ['fuelConsumption', 'tyreBlankets']) {
      if (a[key] !== undefined) out[key] = a[key] !== false;
    }
    for (const key of ['fuelMultiplier', 'tyreWear', 'tyreWearMultiplier', 'damage', 'damageMultiplier', 'slipstream']) {
      if (a[key] !== undefined) out[key] = fin(a[key], 1);
    }
    if (a.autoGear !== undefined) out.autoGear = !!a.autoGear;
    if (a.stability !== undefined) {
      out.stability = typeof a.stability === 'boolean'
        ? (a.stability ? 0.7 : 0)
        : clamp(fin(a.stability, out.stability), 0, 1);
    }
  }
  return out;
}

export class Vehicle {
  constructor(carDef, assists) {
    this.carDef = normaliseCarDef(carDef);
    this._factoryAssists = factoryAssistsForCar(this.carDef);
    this.assists = normaliseAssists(assists, this.carDef);
    this.setup = this.carDef.setupParams?.setup ?? this.carDef.setup;
    const d = this.carDef;
    const geo = d._geo;

    // Geometry / mass distribution.
    this.wheelbase = clamp(fin(d.wheelbaseM ?? d.wheelbase, geo.wheelbase), 2.0, 4.0);
    this.cgHeight = geo.cgH;
    this.trackWidth = geo.track;
    this.wheelRadius = clamp(fin(d.wheelRadiusM ?? d.wheelRadius, geo.wheelR), 0.25, 0.45);
    let frontFrac = geo.frontFrac;
    if (d.drivetrain === 'FWD') frontFrac = Math.max(frontFrac, 0.60);
    else if (d.drivetrain === 'AWD') frontFrac = 0.53;
    this.frontFrac = frontFrac;
    this.a = this.wheelbase * (1 - frontFrac); // CG -> front axle
    this.b = this.wheelbase * frontFrac;       // CG -> rear axle
    this.yawInertia = d.massKg * this.a * this.b * 1.12;
    this.driveSplitF = d.drivetrain === 'FWD' ? 1 : d.drivetrain === 'AWD' ? 0.42 : 0;
    this.brakeBiasF = d.drivetrain === 'FWD' ? Math.max(geo.brakeBias, 0.68) : geo.brakeBias;
    this.aeroFrontFrac = d.class === 'formula' || d.class === 'gt3' ? 0.45 : frontFrac;
    this.maxLockLow = geo.lock;
    this.steerRate = geo.steerRate;
    this.latStiffF = geo.latF ?? 1;
    this.latStiffR = geo.latR ?? 1;

    // Brake capacity as a target deceleration (tyre ellipse caps the rest).
    const bp = d.brakePower;
    let brakeDecel;
    if (bp <= 2.5) brakeDecel = bp * 11.5;            // coefficient
    else if (bp <= 25) brakeDecel = bp;               // m/s^2 (or coeff x10)
    else if (bp <= 120) brakeDecel = (bp / 100) * 11.5; // percent
    else brakeDecel = bp / d.massKg;                  // Newtons
    this.brakeDecel = clamp(brakeDecel, 5, 22);

    // Aero: drag coefficient calibrated so that, at topSpeedKmh, drag +
    // rolling + downforce-induced drag absorb peak wheel power. That makes
    // the quoted top speed the natural equilibrium of the model.
    this.powerW = d.powerHp * 745.7 * 0.85; // crank -> wheels
    this.topSpeedMs = d.topSpeedKmh / 3.6;
    const dfTop = this._downforce(this.topSpeedMs);
    const resistTop = 0.012 * (d.massKg * G + dfTop) + 0.05 * dfTop;
    this.dragK = clamp(
      (this.powerW / this.topSpeedMs - resistTop) / (this.topSpeedMs ** 2),
      0.08, 3.0,
    );

    // Mild drive-force calibration toward the quoted 0-100 time: estimate
    // from kinetic energy / usable average power, nudge force by at most
    // ~18% so gearing/traction still dominate the character.
    const ke = 0.5 * d.massKg * (100 / 3.6) ** 2;
    const tEst = ke / (0.62 * this.powerW) + 0.6;
    this.driveCalib = clamp(Math.pow(tEst / d.accel0_100, 0.7), 0.82, 1.18);

    this.drivetrain = new Drivetrain(this.carDef);

    // Dynamic internals.
    this._u = 0; this._s = 0; this._yawRate = 0;
    this._steerAngle = 0;
    this._aLong = 0; this._aLat = 0; // smoothed, feeds load transfer + g
    this._time = 0;
    this._prevGearUp = false; this._prevGearDown = false;
    this._shiftCut = 0;
    this._tyreTemp = this.assists.tyreBlankets === false ? 30 : 92;
    this._tyreWear = 0;
    this._wheelSpin = [0, 0, 0, 0];
    this._fuel = 1; this._damage = 0;
    this._gear = this.assists.autoGear ? 1 : 0;
    this._rpm = d.idleRpm;
    this._draftFactor = 0;
    this._kerbPhase = 0;
    this._kerbVib = 0;
    this._prevThrottle = 0;
    this._popCooldown = 0;
    this._exhaustPop = false;

    this.state = {};
    this.reset(0, 0, 0);
  }

  // Downforce in Newtons at longitudinal speed v (m/s).
  _downforce(v) {
    const raw = this.carDef.downforce;
    if (!(raw > 0)) return 0;
    const q = 0.5 * 1.225 * v * v; // dynamic pressure
    if (raw < 6) return raw * 3.0 * q;              // coefficient form
    if (raw <= 100) return (raw / 50) * 3.0 * q;    // 0..100 scale form
    return raw * (v / 50) ** 2;                     // Newtons at 50 m/s form
  }

  setAssists(partial) {
    this.assists = normaliseAssists(partial, this.carDef, this.assists);
    this.state.absMode = this.assists.absMode;
    this.state.tcMode = this.assists.tcMode;
    return this.assists;
  }

  setDraft(factor) {
    const f = Number.isFinite(factor) ? clamp(factor, 0, 1) : 0;
    this._draftFactor = f;
    this.state.draftFactor = f;
    return f;
  }

  // Damage is a fraction 0..1; amounts > 1 are read as percent.
  addDamage(amount, opts) {
    let amt = fin(amount, 0);
    if (amt > 1) amt /= 100;
    if (amt > 0 && opts?.raw !== true) {
      amt *= clamp(fin(this.assists.damage, 1) * fin(this.assists.damageMultiplier, 1), 0, 5);
    }
    this._damage = clamp(this._damage + Math.max(0, amt), 0, 1);
    this.state.damage = this._damage;
    return this._damage;
  }

  setFuel(fraction) {
    this._fuel = clamp(fin(fraction, 1), 0, 1);
    this.state.fuel = this._fuel;
    return this._fuel;
  }

  refuel(amount) {
    if (amount === undefined) return this.setFuel(1);
    let amt = fin(amount, 0);
    if (amt > 1) amt /= 100;
    return this.setFuel(this._fuel + amt);
  }

  // Locked-grid hold (countdown): pin pose + zero velocity WITHOUT
  // touching drivetrain, so the driver can rev against the hold.
  // Handbrake alone creeps ~2 km/h under full throttle, which the
  // director then (correctly, by movement) calls a jump start.
  pinTo(x, z, heading) {
    this._x = fin(x, this._x);
    this._z = fin(z, this._z);
    this._heading = fin(heading, this._heading);
    this._u = 0; this._s = 0; this._yawRate = 0;
    this._aLong = 0; this._aLat = 0;
    this._wheelSpin = [0, 0, 0, 0];
    Object.assign(this.state, {
      x: this._x, z: this._z, heading: this._heading,
      vx: 0, vz: 0, speedKmh: 0, speedMs: 0, lateralMs: 0,
      velocityMs: 0, yawRate: 0, gLat: 0, gLong: 0,
    });
    return this.state;
  }

  // Position reset. Fuel/damage are kept (respawn semantics) unless
  // opts = { fuel, damage } or { fresh: true } is passed.
  reset(x, z, heading, opts) {
    this._x = fin(x, 0);
    this._y = fin(opts?.y, 0);
    this._grade = roadGrade(opts);
    this._z = fin(z, 0);
    this._heading = Math.atan2(Math.sin(fin(heading, 0)), Math.cos(fin(heading, 0)));
    this._u = 0; this._s = 0; this._yawRate = 0;
    this._steerAngle = 0;
    this._aLong = 0; this._aLat = 0;
    this._shiftCut = 0;
    this._draftFactor = 0;
    this._kerbPhase = 0;
    this._kerbVib = 0;
    this._prevThrottle = 0;
    this._popCooldown = 0;
    this._exhaustPop = false;
    this._wheelSpin = [0, 0, 0, 0];
    if (opts?.fresh) {
      this._fuel = 1; this._damage = 0; this._tyreWear = 0;
      this._tyreTemp = this.assists.tyreBlankets === false ? 30 : 92;
    }
    if (opts && opts.fuel !== undefined) this._fuel = clamp(fin(opts.fuel, 1), 0, 1);
    if (opts && opts.damage !== undefined) this._damage = clamp(fin(opts.damage, 0), 0, 1);
    this.drivetrain.reset();
    const g = this.drivetrain.gear;
    this._gear = Number.isFinite(g) ? clamp(Math.round(g), -1, this.carDef.gears.length)
      : (this.assists.autoGear ? 1 : 0);
    const r = this.drivetrain.rpm;
    this._rpm = Number.isFinite(r) ? r : this.carDef.idleRpm;
    this._syncState(null, surfaceInfo(null), {});
    return this.state;
  }

  step(dt, input, surface) {
    const stepDt = clamp(fin(dt, 0), 0, 0.1);
    if (!(stepDt > 0)) return this.state;
    const inp = {
      throttle: clamp(fin(input?.throttle, 0), 0, 1),
      brake: clamp(fin(input?.brake, 0), 0, 1),
      steer: clamp(fin(input?.steer, 0), -1, 1),
      clutch: clamp(fin(input?.clutch, 0), 0, 1),
      handbrake: !!input?.handbrake,
      gearUp: !!input?.gearUp,
      gearDown: !!input?.gearDown,
      lookBack: !!input?.lookBack,
    };
    // Gear requests are edges: holding the key must not walk the box.
    const gearUpEdge = inp.gearUp && !this._prevGearUp;
    const gearDownEdge = inp.gearDown && !this._prevGearDown;
    this._prevGearUp = inp.gearUp;
    this._prevGearDown = inp.gearDown;

    const prevThrottle = this._prevThrottle;
    this._popCooldown = Math.max(0, this._popCooldown - stepDt);
    const surf = surfaceInfo(surface);
    // Internal substeps cap the integration step at 1/240 s, so the stiff
    // lateral tyre dynamics stay stable at caller dt of 1/60 or 1/120 alike.
    const n = Math.min(24, Math.max(1, Math.ceil(stepDt / (1 / 240))));
    const h = stepDt / n;
    let shifted = false;
    let aggressiveDownshift = false;
    for (let i = 0; i < n; i++) {
      const res = this._substep(h, inp, surf, i === 0 && gearUpEdge, i === 0 && gearDownEdge);
      if (res.shifted) {
        shifted = true;
        if (res.aggressiveDownshift) aggressiveDownshift = true;
      }
    }
    const highRpm = this._gear > 0 && this._rpm > this.carDef.redlineRpm * 0.65;
    const sharpLift = prevThrottle > 0.7 && inp.throttle < 0.2 && highRpm;
    let exhaustPop = false;
    if ((aggressiveDownshift || sharpLift) && this._popCooldown <= 0) {
      exhaustPop = true;
      this._popCooldown = 0.35;
    }
    this._prevThrottle = inp.throttle;
    this._exhaustPop = exhaustPop;
    this.state.shifted = shifted;
    this.state.exhaustPop = exhaustPop;
    return this.state;
  }

  _substep(h, rawInp, surf, gearUp, gearDown) {
    const d = this.carDef;
    const assists = this.assists;
    // Arcade auto-gearbox pedals: in reverse, S drives backwards and W
    // brakes the reverse motion, then re-engages 1st at a standstill.
    // (Manual gearbox keeps AC behaviour: select R, throttle drives.)
    // Without this, holding S engaged reverse but never moved the car.
    let inp = rawInp;
    if (assists.autoGear && this._gear < 0) {
      inp = { ...rawInp, throttle: rawInp.brake, brake: rawInp.throttle };
      const wantForward = rawInp.throttle > 0.5 && rawInp.brake < 0.2
        && Math.abs(this._u) < 0.6;
      this._forwardHoldT = wantForward ? (this._forwardHoldT || 0) + h : 0;
      if (this._forwardHoldT > 0.25) {
        this.drivetrain.requestForward();
        this._forwardHoldT = 0;
      }
    } else {
      this._forwardHoldT = 0;
    }
    this._time += h;
    let u = this._u;
    let s = this._s;
    let yaw = this._yawRate;
    const speedAbs = Math.abs(u);

    // --- Steering: speed-sensitive max lock, rate-limited wheel angle. ---
    let maxLock = this.maxLockLow / (1 + Math.pow(speedAbs / 13, 1.35));
    maxLock = Math.max(maxLock, 0.035);
    if (Math.abs(s) > 4) maxLock *= 1 + clamp(Math.abs(s) / 10, 0, 0.5); // countersteer room
    const steerTarget = inp.steer * maxLock + this._damage * 0.015; // damage pull
    const maxDelta = this.steerRate * h;
    this._steerAngle += clamp(steerTarget - this._steerAngle, -maxDelta, maxDelta);
    const delta = this._steerAngle;

    // --- Drivetrain: rpm / gear / drive force at the wheels. ---
    const gearBefore = this._gear;
    const out = this.drivetrain.update(
      h, u, this._fuel > 0 ? inp.throttle : 0, gearUp, gearDown, assists.autoGear, rawInp.brake,
      rawInp.clutch, rawInp.handbrake,
    ) || {};
    const shifted = !!out.shifted;
    if (shifted) this._shiftCut = 0.04;
    this._shiftCut = Math.max(0, this._shiftCut - h);
    if (Number.isFinite(out.gear)) {
      this._gear = clamp(Math.round(out.gear), -1, d.gears.length);
    }
    const gear = this._gear;
    let rpm = fin(out.rpm, this._rpm);
    if (!Number.isFinite(out.rpm)) {
      // Fallback rpm from road speed and the selected ratio.
      if (gear > 0) {
        const ratio = d.gears[gear - 1] * d.finalDrive;
        rpm = clamp((speedAbs / this.wheelRadius) * ratio * (60 / (2 * Math.PI)),
          d.idleRpm, d.redlineRpm);
      } else {
        rpm = d.idleRpm + inp.throttle * (d.redlineRpm - d.idleRpm) * 0.85;
      }
    }
    if (inp.clutch > 0.6) { // free-revving with the clutch in
      rpm = lerp(rpm, d.idleRpm + inp.throttle * (d.redlineRpm - d.idleRpm) * 0.85, inp.clutch);
    }
    if (this._fuel <= 0) rpm = d.idleRpm * 0.9;
    this._rpm = clamp(rpm, d.idleRpm * 0.7, d.redlineRpm * 1.05);
    let aggressiveDownshift = false;
    if (shifted && gear >= 1 && gearBefore > gear) {
      const ratio = d.gears[gear - 1] * d.finalDrive;
      const impliedRpm = (speedAbs / this.wheelRadius) * ratio * (60 / (2 * Math.PI));
      const peakRpm = Math.max(this._rpm, impliedRpm);
      aggressiveDownshift = peakRpm > d.redlineRpm * 0.65
        || (rawInp.brake > 0.4 && peakRpm > d.redlineRpm * 0.58);
    }

    let driveForce = clamp(fin(out.driveForceN, 0), -60000, 60000);
    if (gear === 0 || this._fuel <= 0) driveForce = 0;
    else if (inp.throttle > 0.02) {
      const dir = gear < 0 ? -1 : 1;
      if (driveForce * dir < 0) driveForce = dir * Math.abs(driveForce);
    } else {
      // Off-throttle: keep only engine braking (or a whisper of auto creep).
      const creep = assists.autoGear && gear === 1 && speedAbs < 2 ? d.massKg * 0.5 : 0;
      driveForce = clamp(driveForce, -d.massKg * 1.4, creep);
      if (gear < 0) driveForce = clamp(driveForce, -creep, d.massKg * 1.4);
    }
    driveForce *= Math.pow(1 - inp.clutch, 1.5);
    // driveCalib is a 0-100 launch nudge; applying it at top speed capped
    // traction-limited cars (SF15-T/312T/E30, calib floor 0.82) 15-24km/h
    // under their rated top speed. Fade it out between 100 and 200km/h.
    const calibFade = clamp(1 - (speedAbs * 3.6 - 100) / 100, 0, 1);
    const calibEff = this.driveCalib < 1
      ? 1 + (this.driveCalib - 1) * calibFade : this.driveCalib;
    driveForce *= (1 - 0.25 * this._damage) * calibEff;
    if (this._shiftCut > 0) driveForce *= 0.5;
    if (inp.handbrake) driveForce *= 0.3;
    // Power cap: no gear can deliver more than peak power / speed.
    if (driveForce > 0 && gear > 0) {
      driveForce = Math.min(driveForce, (this.powerW * this.driveCalib * 1.12) / Math.max(u, 7));
      if (u > this.topSpeedMs) { // soft limiter at the quoted top speed
        driveForce *= clamp(1 - (u - this.topSpeedMs) / 4, 0, 1);
      }
    } else if (driveForce < 0 && gear < 0) {
      driveForce = Math.max(driveForce, -(this.powerW * 0.5) / Math.max(speedAbs, 7));
      if (u < -13) driveForce *= clamp(1 - (-u - 13) / 3, 0, 1); // reverse cap ~47 km/h
    }

    // --- Loads: static + downforce + longitudinal/lateral transfer. ---
    const mass = d.massKg - (1 - this._fuel) * 35;
    // Filter sample discontinuities with a 40 ms time constant.
    const blend = 1 - Math.exp(-h / 0.04);
    this._y += (surf.y - this._y) * blend;
    const projGrade = surf.heading !== null
      ? clamp(surf.grade * Math.cos(this._heading - surf.heading), -0.45, 0.45)
      : surf.grade;
    this._grade += (projGrade - this._grade) * blend;
    const theta = Math.atan(this._grade);
    const normalWeight = mass * G * Math.cos(theta);
    const draft = this._draftFactor;
    const downforceBase = this._downforce(speedAbs);
    const dfFront = draft > 0
      ? downforceBase * this.aeroFrontFrac * (1 - 0.08 * draft)
      : downforceBase * this.aeroFrontFrac;
    const dfRear = downforceBase * (1 - this.aeroFrontFrac);
    const downforce = draft > 0 ? dfFront + dfRear : downforceBase;
    const transferLong = mass * clamp(this._aLong, -14, 14) * this.cgHeight / this.wheelbase;
    let fzF = normalWeight * this.frontFrac + dfFront - transferLong;
    let fzR = normalWeight * (1 - this.frontFrac) + dfRear + transferLong;
    fzF = Math.max(fzF, 400);
    fzR = Math.max(fzR, 400);
    const latSide = mass * clamp(this._aLat, -16, 16) * this.cgHeight / this.trackWidth;
    const wheelLoads = [
      Math.max(0, fzF / 2 + latSide * this.frontFrac),
      Math.max(0, fzF / 2 - latSide * this.frontFrac),
      Math.max(0, fzR / 2 + latSide * (1 - this.frontFrac)),
      Math.max(0, fzR / 2 - latSide * (1 - this.frontFrac)),
    ];
    // Lateral transfer unloads one tyre of the pair: net axle grip falls.
    const imbF = clamp(Math.abs(wheelLoads[0] - wheelLoads[1]) / fzF, 0, 1);
    const imbR = clamp(Math.abs(wheelLoads[2] - wheelLoads[3]) / fzR, 0, 1);
    const compound = this.setup?.compound || d.compound;
    const profile = compoundProfile(compound);
    const tempGrip = compound || assists.tyreBlankets === false
      ? tyreTempGripFactor(this._tyreTemp, profile.id) : 1;
    const tyreCond = tempGrip * (1 - 0.12 * this._tyreWear);
    const muBase = d.tyreGrip * surf.mult * (1 - 0.15 * this._damage) * tyreCond;
    const muF = clamp(muBase * (1 - 0.10 * imbF * imbF) / (1 + 0.06 * Math.max(0, fzF / 6500 - 1)), 0.05, 2.2);
    const muR = clamp(muBase * (1 - 0.10 * imbR * imbR) / (1 + 0.06 * Math.max(0, fzR / 6500 - 1)), 0.05, 2.2);

    // --- Slip angles and lateral tyre forces. ---
    // Denominator floor + steer sign smoothing keep low-speed / reverse
    // behaviour sane (steering right in reverse swings the nose left).
    const denom = Math.sqrt(u * u + 9);
    const steerSign = u / Math.sqrt(u * u + 4);
    const alphaF = Math.atan2(s + this.a * yaw, denom) - delta * steerSign;
    const alphaR = Math.atan2(s - this.b * yaw, denom);
    let fyF = lateralForce(alphaF, fzF, muF, this.latStiffF); // steered-wheel axes
    let fyR = lateralForce(alphaR, fzR, muR, this.latStiffR);
    if (inp.handbrake) fyR *= 0.50; // locked rear axle barely grips sideways

    // --- Longitudinal demands per axle: drive, brakes, handbrake. ---
    const brakeTotal = inp.brake * mass * this.brakeDecel * (1 - 0.2 * this._damage);
    const brakeDir = -Math.tanh(u / 1.2);
    let fxDriveF = driveForce * this.driveSplitF;
    let fxDriveR = driveForce * (1 - this.driveSplitF);
    const fxBrakeF = brakeDir * brakeTotal * this.brakeBiasF;
    const fxBrakeR = brakeDir * brakeTotal * (1 - this.brakeBiasF);
    const fxHandR = inp.handbrake
      ? -Math.tanh(u / 1.0) * Math.min(mass * G * 0.85, muR * fzR * 1.1) : 0;
    // Engine braking if the drivetrain did not already model it.
    let fxEngineF = 0;
    let fxEngineR = 0;
    if (inp.throttle < 0.08 && gear !== 0 && inp.clutch < 0.5 && speedAbs > 2
        && driveForce > -200) {
      const eb = -Math.sign(u) * mass
        * (0.35 + 0.55 / Math.max(1, Math.abs(gear)))
        * (0.3 + this._rpm / d.redlineRpm) * (1 - inp.throttle);
      fxEngineF = eb * this.driveSplitF;
      fxEngineR = eb * (1 - this.driveSplitF);
    }

    // Traction control: cut drive force to what the driven axle(s) can
    // transmit given the lateral force already using the friction ellipse.
    const capLongF = clamp(Math.max(Math.abs(longitudinalForce(0.14, fzF, muF)), 0.97 * muF * fzF), 0.55 * muF * fzF, 1.25 * muF * fzF);
    const capLongR = clamp(Math.max(Math.abs(longitudinalForce(0.14, fzR, muR)), 0.97 * muR * fzR), 0.55 * muR * fzR, 1.25 * muR * fzR);
    const remainF = capLongF * Math.sqrt(Math.max(0, 1 - (fyF / (muF * fzF)) ** 2));
    const remainR = capLongR * Math.sqrt(Math.max(0, 1 - (fyR / (muR * fzR)) ** 2));
    let tcActive = false;
    const spinExcessF = Math.max(0, Math.abs(fxDriveF) - remainF);
    const spinExcessR = Math.max(0, Math.abs(fxDriveR) - remainR);
    if (assists.tc && !inp.handbrake && inp.brake < 0.2 && Math.abs(driveForce) > 1) {
      const cap = (this.driveSplitF > 0 ? remainF : 0)
        + (this.driveSplitF < 1 ? remainR : 0);
      if (Math.abs(driveForce) > cap * 0.98 && cap > 0) {
        const k = (cap * 0.98) / Math.abs(driveForce);
        fxDriveF *= k;
        fxDriveR *= k;
        driveForce *= k;
        tcActive = true;
      }
    }

    let fxF = fxDriveF + fxBrakeF + fxEngineF;
    let fxR = fxDriveR + fxBrakeR + fxHandR + fxEngineR;

    // --- Friction ellipse per axle, with combined-slip weighting.
    // ABS (assists.md: slip-ratio limit ~0.11-0.20, per-axle torque cap)
    // holds longitudinal force just under the peak (~0.96 of cap) and the
    // lateral force that remains is what the ellipse + combined-slip
    // weighting leave: steering is retained but reduced, never the full
    // pure-lateral force. The old model preserved fy in full and cut fx
    // to fit, so full braking + slight steer kept full front cornering
    // stiffness while the rear was load-transfer-unloaded -> spin.
    // Unassisted lockup/wheelspin instead collapses lateral force well
    // below ellipse scaling (a locked tyre barely steers; a spinning
    // driven axle loses lateral grip => power over/understeer).
    const capLatF = clamp(Math.abs(lateralForce(0.20, fzF, muF, this.latStiffF)), 0.6 * muF * fzF, 1.25 * muF * fzF);
    const capLatR = clamp(Math.abs(lateralForce(0.20, fzR, muR, this.latStiffR)), 0.6 * muR * fzR, 1.25 * muR * fzR);
    const limitAxle = (fx, fy, capLong, capLat, mode, isFront) => {
      const utilX = Math.abs(fx) / capLong;
      const e = Math.hypot(utilX, fy / capLat);
      if (mode === 'abs' || mode === 'tc') {
        // EBD-style ABS: the rear axle is held further from its longitudinal
        // peak (0.82 vs 0.97 front) so rear lateral force -- the yaw
        // stabiliser -- survives trail braking. Equal caps leave the car
        // near its oversteer critical speed and slight steer amplifies
        // into a slide even though it is linearly stable.
        const fxCap = (mode === 'abs' ? (isFront ? 0.97 : 0.82) : 1.0) * capLong;
        const fxC = clamp(fx, -fxCap, fxCap);
        const utilC = Math.abs(fxC) / capLong;
        const w = Math.sqrt(Math.max(0.12, 1 - (0.78 * utilC) ** 2));
        const fyCap = capLat * Math.sqrt(Math.max(0, 1 - utilC ** 2));
        const fyC = clamp(fy * w, -fyCap, fyCap);
        return [fxC, fyC, e > 1 || Math.abs(fxC) < Math.abs(fx)];
      }
      if (e <= 1) return [fx, fy, false];
      const k = 0.93 / e; // kinetic friction once sliding/spinning
      let fyC = fy * k;
      if (utilX > 0.85) {
        // Locked front plows straight (stable); keep relatively more rear
        // lateral so lockup does not become a spin.
        fyC *= clamp((1.25 - 0.65 * utilX) * (isFront ? 0.72 : 1.18), 0.20, 0.80);
      }
      return [fx * k, fyC, true];
    };
    const modeF = (assists.abs && inp.brake > 0.05) ? 'abs'
      : (assists.tc && Math.abs(fxDriveF) > Math.abs(fxBrakeF)) ? 'tc' : 'none';
    const modeR = inp.handbrake ? 'none'
      : (assists.abs && inp.brake > 0.05) ? 'abs'
      : (assists.tc && Math.abs(fxDriveR) > Math.abs(fxBrakeR)) ? 'tc' : 'none';
    let limitedF;
    let limitedR;
    [fxF, fyF, limitedF] = limitAxle(fxF, fyF, capLongF, capLatF, modeF, true);
    [fxR, fyR, limitedR] = limitAxle(fxR, fyR, capLongR, capLatR, modeR, false);
    const absActive = assists.abs && inp.brake > 0.05 && (limitedF || limitedR) && speedAbs > 2;
    const lockedF = !assists.abs && inp.brake > 0.3 && limitedF && speedAbs > 3;
    const lockedR = (!assists.abs && inp.brake > 0.3 && limitedR && speedAbs > 3) || inp.handbrake;

    // Resolve front-axle forces from steered-wheel axes into body axes.
    const cosD = Math.cos(delta);
    const sinD = Math.sin(delta);
    const fxFrontBody = fxF * cosD - fyF * sinD;
    const fyFrontBody = fxF * sinD + fyF * cosD;

    // --- External forces: aero drag, rolling/surface resistance. ---
    let fx = fxFrontBody + fxR;
    let fy = fyFrontBody + fyR;
    const dragScale = draft > 0 ? 1 - 0.22 * draft : 1;
    fx += -this.dragK * dragScale * u * speedAbs;            // aero drag
    fx += -Math.sign(u) * 0.05 * dragScale * downforce;      // induced drag
    fx -= mass * G * Math.sin(theta);
    fx += -Math.tanh(u / 0.6) * surf.crr * (normalWeight + downforce); // rolling
    fx += -surf.plough * mass * u * speedAbs;               // grass/gravel bogging
    const kSide = 2 + this.dragK * 4;
    fy += -kSide * s * Math.abs(s) - mass * 0.015 * s;      // side aero/damping
    if (surf.offTrack) fy += -Math.tanh(s / 1.0) * mass * G * 0.04;

    // --- Yaw moment: axle lateral forces + assists. ---
    let mz = this.a * fyFrontBody - this.b * fyR;
    mz -= this.yawInertia * yaw * (0.06 + 1.6 / (speedAbs + 5)) * (inp.handbrake ? 0.8 : 1);
    // ABS brake distribution also damps yaw, preserving directional stability
    // under hard braking with steering lock applied. (Sean, dfa6d90)
    if (assists.abs && inp.brake > 0.05 && speedAbs > 2 && !inp.handbrake) {
      mz -= this.yawInertia * 3.0 * yaw;
    }

    // Low-speed kinematic blend: below ~5 m/s the force model alone is
    // mushy, so yaw/lateral velocity are gently pulled to bicycle geometry.
    if (speedAbs > 0.2 && speedAbs < 5 && !inp.handbrake && Math.abs(s) < 4) {
      const wLow = (1 - speedAbs / 5) ** 2;
      const yawKin = clamp(u * Math.tan(delta) / this.wheelbase, -1.3, 1.3);
      mz += wLow * this.yawInertia * 2.5 * (yawKin - yaw);
      fy += wLow * mass * 1.8 * (this.b * yawKin - s);
    }

    // Stability assist: yaw moment toward the driver's steer intent,
    // capped at what the surface can actually deliver, plus ESC-style drag
    // when the error is large. Handbrake turns are left alone.
    if (assists.stability > 0 && speedAbs > 2 && !inp.handbrake) {
      const muAvg = 0.5 * (muF + muR);
      let yawDes = u * Math.tan(delta) / this.wheelbase;
      const yawCap = Math.min(1.4, (muAvg * G * 1.05) / Math.max(speedAbs, 6));
      yawDes = clamp(yawDes, -yawCap, yawCap);
      const err = yawDes - yaw;
      const mCap = assists.stability * mass * G * this.wheelbase * 0.22;
      mz += clamp(assists.stability * this.yawInertia * 3.2 * err, -mCap, mCap);
      if (Math.abs(err) > 0.25) {
        fx += -Math.sign(u) * assists.stability * mass * 0.4 * Math.min(1, Math.abs(err));
      }
    }

    // --- Integrate (semi-implicit Euler in the rotating body frame). ---
    const aLong = fx / mass;
    const aLat = fy / mass;
    u += (aLong + s * yaw) * h;
    s += (aLat - u * yaw) * h;
    yaw += (mz / this.yawInertia) * h;

    // Static hold: brakes / handbrake / neutral keep a stopped car stopped.
    const holding = inp.brake > 0.15 || inp.handbrake || (gear === 0 && inp.throttle < 0.05);
    if (holding && inp.throttle < 0.1 && Math.hypot(u, s) < 0.6) {
      const damp = Math.exp(-8 * h);
      u *= damp; s *= damp; yaw *= damp;
    }
    u = clamp(fin(u, 0), -20, 115);
    s = clamp(fin(s, 0), -45, 45);
    yaw = clamp(fin(yaw, 0), -3.5, 3.5);
    this._u = u; this._s = s; this._yawRate = yaw;

    this._heading += yaw * h;
    this._heading = Math.atan2(Math.sin(this._heading), Math.cos(this._heading));
    const fwdX = Math.sin(this._heading);
    const fwdZ = -Math.cos(this._heading);
    const rightX = Math.cos(this._heading);
    const rightZ = Math.sin(this._heading);
    const vx = u * fwdX + s * rightX;
    const vz = u * fwdZ + s * rightZ;
    this._x = fin(this._x + vx * h, this._x);
    this._z = fin(this._z + vz * h, this._z);

    // Smoothed accelerations for g readout and next-step load transfer.
    const gBlend = 1 - Math.exp(-h / 0.09);
    this._aLong += (clamp(aLong, -25, 25) - this._aLong) * gBlend;
    this._aLat += (clamp(aLat, -25, 25) - this._aLat) * gBlend;

    // Fuel burn: idle + load + revs. A full tank is roughly 40-90 min.
    if (this._fuel > 0 && assists.fuelConsumption !== false) {
      const burn = 0.000015
        + inp.throttle * (d.powerHp / 600) * 0.00030
        + (this._rpm / d.redlineRpm) * 0.00002;
      this._fuel = clamp(this._fuel - burn * h * clamp(fin(assists.fuelMultiplier, 1), 0, 5), 0, 1);
    }

    // Tyre temperature / wear from slip energy (mild, starts in window; wet cooling via tyres.js).
    const slipPower = (Math.abs(alphaF * fyF) + Math.abs(alphaR * fyR)
      + spinExcessF * 4 + spinExcessR * 4) / mass;
    const wetCool = surf.wetness > 0 ? wetThermalCoolingFactor(surf.wetness, speedAbs) : 1;
    const tempTarget = (88 - surf.wetness * 18) + clamp(slipPower * 0.05, 0, 38) / Math.max(wetCool, 1);
    this._tyreTemp += (tempTarget - this._tyreTemp) * (1 - Math.exp(-h * wetCool / 12));
    const wearRate = clamp(fin(assists.tyreWear, 1) * fin(assists.tyreWearMultiplier, 1), 0, 5);
    this._tyreWear = clamp(this._tyreWear + slipPower * h * 2e-7 * wearRate * profile.wearMult, 0, 1);

    // Wheel spin (rad/s, visual): ground speed per side, plus driven-axle
    // wheelspin, minus lockup. Turning right: right wheels travel slower.
    const uLeft = u + yaw * this.trackWidth / 2;
    const uRight = u - yaw * this.trackWidth / 2;
    const spinVelF = assists.tc ? 0
      : clamp(spinExcessF / Math.max(muF * fzF, 1), 0, 1.5) * 9 * Math.sign(driveForce || 1);
    const spinVelR = assists.tc ? 0
      : clamp(spinExcessR / Math.max(muR * fzR, 1), 0, 1.5) * 9 * Math.sign(driveForce || 1);
    const targets = [
      (uLeft + (this.driveSplitF > 0 ? spinVelF : 0)) / this.wheelRadius,
      (uRight + (this.driveSplitF > 0 ? spinVelF : 0)) / this.wheelRadius,
      (uLeft + (this.driveSplitF < 1 ? spinVelR : 0)) / this.wheelRadius,
      (uRight + (this.driveSplitF < 1 ? spinVelR : 0)) / this.wheelRadius,
    ];
    if (lockedF && speedAbs > 2) { targets[0] *= 0.05; targets[1] *= 0.05; }
    if (lockedR && speedAbs > 2) { targets[2] *= 0.05; targets[3] *= 0.05; }
    if (absActive) for (let i = 0; i < 4; i++) targets[i] *= 0.92;
    const spinBlend = 1 - Math.exp(-h * 18);
    for (let i = 0; i < 4; i++) {
      this._wheelSpin[i] += (clamp(fin(targets[i], 0), -400, 400) - this._wheelSpin[i]) * spinBlend;
    }

    if (surf.kerb) {
      this._kerbPhase += h * clamp(speedAbs * 3.2, 6, 90);
      const targetVib = clamp(speedAbs / 28, 0, 1) * (0.55 + 0.45 * Math.sin(this._kerbPhase));
      this._kerbVib += (targetVib - this._kerbVib) * (1 - Math.exp(-h * 50));
    } else {
      this._kerbVib = 0;
    }

    this._syncState(rawInp, surf, {
      vx, vz, alphaF, alphaR, absActive, tcActive, wheelLoads,
      driveForceN: driveForce, downforceN: downforce,
    });
    return { shifted, aggressiveDownshift };
  }

  _syncState(inp, surf, extra) {
    const u = this._u;
    const s = this._s;
    const fwdX = Math.sin(this._heading);
    const fwdZ = -Math.cos(this._heading);
    const rightX = Math.cos(this._heading);
    const rightZ = Math.sin(this._heading);
    const vx = fin(extra.vx, u * fwdX + s * rightX);
    const vz = fin(extra.vz, u * fwdZ + s * rightZ);
    const groundSpeed = Math.hypot(vx, vz);
    const kerbRumble = surf.kerb
      ? clamp(Math.abs(u) / 28, 0, 1) * (0.55 + 0.45 * Math.sin(this._time * 75))
      : 0;
    const rumble = surf.kerb ? kerbRumble
      : surf.offTrack ? 0.35 * clamp(Math.abs(u) / 20, 0, 1) : 0;
    Object.assign(this.state, {
      x: this._x,
      y: this._y,
      grade: this._grade,
      slope: this._grade,
      z: this._z,
      heading: this._heading,
      vx,
      vz,
      speedKmh: groundSpeed * 3.6,
      speedMs: u,               // signed longitudinal speed
      lateralMs: s,
      velocityMs: groundSpeed,
      yawRate: this._yawRate,
      rpm: this._rpm,
      gear: this._gear,
      steeringAngle: this._steerAngle,
      slipAngleF: fin(extra.alphaF, this.state.slipAngleF ?? 0),
      slipAngleR: fin(extra.alphaR, this.state.slipAngleR ?? 0),
      wheelSpin: [...this._wheelSpin],
      gLat: this._aLat / G,
      gLong: this._aLong / G,
      fuel: this._fuel,
      damage: this._damage,
      throttle: inp ? inp.throttle : 0,
      brake: inp ? inp.brake : 0,
      clutch: inp ? inp.clutch : 0,
      handbrake: inp ? inp.handbrake : false,
      lookBack: inp ? inp.lookBack : false,
      surface: surf.name,
      surfaceGrip: surf.mult,
      offTrack: surf.offTrack,
      rumble,
      kerbRumble,
      kerbVib: surf.kerb ? clamp(this._kerbVib, 0, 1) : 0,
      draftFactor: this._draftFactor,
      exhaustPop: this._exhaustPop,
      absActive: !!extra.absActive,
      tcActive: !!extra.tcActive,
      shifted: this.state.shifted ?? false,
      driveForceN: fin(extra.driveForceN, 0),
      downforceN: fin(extra.downforceN, 0),
      wheelLoads: extra.wheelLoads ?? this.state.wheelLoads ?? [0, 0, 0, 0],
      tyreTemp: this._tyreTemp,
      compound: this.setup?.compound || this.carDef.compound || 'default',
      absMode: this.assists.absMode,
      tcMode: this.assists.tcMode,
      factoryAbs: this._factoryAssists.abs,
      factoryTc: this._factoryAssists.tc,
      tyreWear: this._tyreWear,
      time: this._time,
    });
  }
}

export default Vehicle;
