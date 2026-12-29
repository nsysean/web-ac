// Physics tests (B2-5). Contract: CONTRACT.md vehicle/input/state/surface shapes.
// Fixtures are inline (do NOT import data/cars.js) so physics is tested against
// known car definitions. Tolerances are deliberately generous (direction/bands,
// not exact values) because the physics modules are being tuned in parallel.
//
// tyres.js / drivetrain.js / collision.js helper names are not pinned by
// CONTRACT.md (only Vehicle is), so those helpers are resolved by candidate
// name + calling-convention probing. If resolution fails, the assertion
// message lists the actual exports so integration can pin the real name.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Vehicle } from '../src/physics/vehicle.js';
import * as tyresNs from '../src/physics/tyres.js';
import * as drivetrainNs from '../src/physics/drivetrain.js';
import * as collisionNs from '../src/physics/collision.js';

// ---------------------------------------------------------------- fixtures

const GT3 = {
  id: 'test-gt3', name: 'Test GT3', brand: 'Test', class: 'gt3', year: 2024,
  powerHp: 550, torqueNm: 600, massKg: 1300, drivetrain: 'RWD',
  gears: [3.1, 2.3, 1.8, 1.45, 1.2, 1.0], finalDrive: 3.5,
  redlineRpm: 8500, idleRpm: 1000, topSpeedKmh: 290, accel0_100: 3.4,
  tyreGrip: 1.3, downforce: 0.9, brakePower: 1.25,
  colors: ['#c00000'], desc: 'inline GT3-like fixture',
};

const ROAD = {
  id: 'test-road', name: 'Test Road', brand: 'Test', class: 'road', year: 2024,
  powerHp: 320, torqueNm: 420, massKg: 1500, drivetrain: 'RWD',
  gears: [3.6, 2.4, 1.7, 1.3, 1.0, 0.8], finalDrive: 3.2,
  redlineRpm: 7000, idleRpm: 850, topSpeedKmh: 250, accel0_100: 5.2,
  tyreGrip: 1.0, downforce: 0.25, brakePower: 1.0,
  colors: ['#2040c0'], desc: 'inline road-car fixture',
};

const ASSISTS = { abs: true, tc: true, autoGear: true, stability: 0.5 };
const DT = 1 / 60;

const input = (over = {}) => ({
  throttle: 0, brake: 0, steer: 0, clutch: 0, handbrake: false,
  gearUp: false, gearDown: false, lookBack: false, ...over,
});

const surface = (name = 'asphalt', grip = 1.0) => ({
  surface: name, grip, progress: 0, lateral: 0,
});
const ASPHALT = surface('asphalt', 1.0);
const GRASS = surface('grass', 0.45);

function makeVehicle(carDef = GT3, assists = ASSISTS, heading = 0) {
  const v = new Vehicle(carDef, { ...assists });
  v.reset(0, 0, heading);
  return v;
}

// Forward unit vector for the contract heading convention: heading 0 faces
// -Z, increasing heading turns right toward +X.
const fwdOf = (heading) => ({ x: Math.sin(heading), z: -Math.cos(heading) });
function forwardSpeed(s) {
  const f = fwdOf(s.heading);
  return s.vx * f.x + s.vz * f.z; // m/s, signed
}
const speedMs = (s) => Math.hypot(s.vx, s.vz);

// Step for `seconds`; inp may be an object or (t, state) => input object.
// onStep(state, t) runs after every step. Returns final state.
function run(v, seconds, inp, surf = ASPHALT, onStep = null) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    const t = i * DT;
    v.step(DT, typeof inp === 'function' ? inp(t, v.state) : inp, surf);
    if (onStep) onStep(v.state, t + DT);
  }
  return v.state;
}

// Full throttle until target kmh (or timeout). Returns elapsed seconds.
function accelTo(v, targetKmh, maxSeconds = 30, surf = ASPHALT) {
  let t = 0;
  while (t < maxSeconds) {
    v.step(DT, input({ throttle: 1 }), surf);
    t += DT;
    if (forwardSpeed(v.state) * 3.6 >= targetKmh) break;
  }
  return t;
}

function assertFiniteState(s, where) {
  for (const k of ['x', 'z', 'heading', 'vx', 'vz', 'speedKmh', 'rpm', 'gear',
    'steeringAngle', 'slipAngleF', 'slipAngleR', 'gLat', 'gLong', 'fuel', 'damage']) {
    assert.ok(Number.isFinite(s[k]), `${where}: state.${k} not finite (${s[k]})`);
  }
  assert.ok(Array.isArray(s.wheelSpin) && s.wheelSpin.length === 4,
    `${where}: wheelSpin should be [fl,fr,rl,rr], got ${JSON.stringify(s.wheelSpin)}`);
  for (const w of s.wheelSpin) {
    assert.ok(Number.isFinite(w), `${where}: wheelSpin entry not finite (${w})`);
  }
}

// ------------------------------------------------- adaptive helper lookup
// Collect callable helpers from a module namespace: plain exported functions,
// methods of exported plain objects / default export, and methods of
// instances of exported classes (constructed with no args, then GT3 fixture).
function collectFunctions(ns) {
  const out = [];
  const addObj = (obj, prefix) => {
    if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return;
    for (const k of Object.keys(obj)) {
      if (typeof obj[k] === 'function') out.push({ name: `${prefix}${k}`, fn: obj[k], thisArg: obj });
    }
  };
  for (const [k, v] of Object.entries(ns)) {
    if (typeof v === 'function') {
      const protoMethods = v.prototype
        ? Object.getOwnPropertyNames(v.prototype).filter((m) => m !== 'constructor')
        : [];
      if (protoMethods.length === 0) {
        out.push({ name: k, fn: v, thisArg: undefined });
      } else {
        // Try both constructor shapes; probing picks whichever instance works.
        for (const args of [[GT3], []]) {
          try {
            const inst = new v(...args);
            for (const m of protoMethods) {
              if (typeof inst[m] === 'function') {
                out.push({ name: `${k}.${m}`, fn: inst[m], thisArg: inst });
              }
            }
          } catch { /* try next constructor shape */ }
        }
        addObj(v, `${k}.`); // statics
      }
    } else if (v && typeof v === 'object') {
      addObj(v, `${k}.`);
    }
  }
  return out;
}

const exportList = (ns) => Object.keys(ns).join(', ') || '(none)';

function tryCall(fn, thisArg, args) {
  try {
    const r = fn.apply(thisArg, args);
    return { ok: true, value: r };
  } catch (e) {
    return { ok: false, error: e };
  }
}

// ------------------------------------------------------------------ vehicle

test('GT3 accelerates 0-100 km/h in a sane band, road car slower', () => {
  const gt3 = makeVehicle(GT3);
  const tGt3 = accelTo(gt3, 100, 12);
  assert.ok(forwardSpeed(gt3.state) * 3.6 >= 100,
    `GT3 never reached 100 km/h (got ${gt3.state.speedKmh.toFixed(1)})`);
  assert.ok(tGt3 >= 2.5 && tGt3 <= 8,
    `GT3 0-100 took ${tGt3.toFixed(2)}s, expected roughly 3-8s`);

  const road = makeVehicle(ROAD);
  const tRoad = accelTo(road, 100, 15);
  assert.ok(forwardSpeed(road.state) * 3.6 >= 100,
    `road car never reached 100 km/h (got ${road.state.speedKmh.toFixed(1)})`);
  assert.ok(tRoad >= 3.5 && tRoad <= 11,
    `road 0-100 took ${tRoad.toFixed(2)}s, expected a sane band`);
  assert.ok(tRoad > tGt3,
    `road car (${tRoad.toFixed(2)}s) should be slower to 100 than GT3 (${tGt3.toFixed(2)}s)`);
});

test('top speed approaches but does not wildly exceed topSpeedKmh', () => {
  const v = makeVehicle(GT3);
  let maxKmh = 0;
  run(v, 60, input({ throttle: 1 }), ASPHALT, (s) => {
    maxKmh = Math.max(maxKmh, forwardSpeed(s) * 3.6);
  });
  assert.ok(maxKmh > 0.72 * GT3.topSpeedKmh,
    `only reached ${maxKmh.toFixed(0)} km/h, expected near ${GT3.topSpeedKmh}`);
  assert.ok(maxKmh < 1.18 * GT3.topSpeedKmh,
    `reached ${maxKmh.toFixed(0)} km/h, wildly above topSpeedKmh ${GT3.topSpeedKmh}`);
  // Still pulling / holding speed at the end, not collapsed.
  assert.ok(forwardSpeed(v.state) * 3.6 > 0.65 * GT3.topSpeedKmh,
    `speed collapsed to ${v.state.speedKmh.toFixed(0)} km/h after 60s full throttle`);
});

test('braking from 200 km/h stops in a sane distance', () => {
  const v = makeVehicle(GT3);
  accelTo(v, 200, 40);
  assert.ok(forwardSpeed(v.state) * 3.6 >= 195,
    `could not reach ~200 km/h to brake from (got ${v.state.speedKmh.toFixed(0)})`);
  let dist = 0;
  let t = 0;
  let maxKmhWhileBraking = 0;
  // Loop threshold and stop assertion must agree: brake all the way down
  // to <= 0.5 m/s (previously the loop stopped at 3 m/s and then asserted
  // <= 0.5 m/s, which could never hold — a test bug, not a physics bug).
  while (forwardSpeed(v.state) > 0.5 && t < 15) {
    v.step(DT, input({ brake: 1 }), ASPHALT);
    dist += speedMs(v.state) * DT;
    t += DT;
    maxKmhWhileBraking = Math.max(maxKmhWhileBraking, forwardSpeed(v.state) * 3.6);
  }
  assert.ok(forwardSpeed(v.state) <= 0.5,
    `still moving at ${v.state.speedKmh.toFixed(1)} km/h after ${t.toFixed(1)}s braking`);
  assert.ok(forwardSpeed(v.state) >= -0.5,
    `braking overshot into reverse at ${forwardSpeed(v.state).toFixed(2)} m/s`);
  assert.ok(maxKmhWhileBraking <= 205,
    `car re-accelerated to ${maxKmhWhileBraking.toFixed(0)} km/h while braking`);
  assert.ok(dist > 40 && dist < 240,
    `200-0 braking distance ${dist.toFixed(0)}m outside sane band 40-240m`);
  assert.ok(t < 12, `200-0 braking took ${t.toFixed(1)}s, too long`);
});

test('steering right increases heading and moves +x when facing -Z', () => {
  const v = makeVehicle(GT3, { ...ASSISTS, stability: 0 });
  accelTo(v, 80, 15);
  const before = { ...v.state };
  assert.ok(before.z < -10,
    `heading 0 should face -Z: z should decrease while accelerating, got z=${before.z.toFixed(1)}`);
  assert.ok(Math.abs(before.x) < 5,
    `straight-line run drifted sideways to x=${before.x.toFixed(1)}`);
  run(v, 2, input({ throttle: 0.4, steer: 1 }));
  const after = v.state;
  assert.ok(after.heading > before.heading + 0.1,
    `steer right should increase heading (${before.heading.toFixed(3)} -> ${after.heading.toFixed(3)})`);
  assert.ok(after.x > before.x + 1,
    `steer right from -Z should move +x (${before.x.toFixed(1)} -> ${after.x.toFixed(1)})`);
});

test('no NaN after 60s of mixed inputs incl. handbrake and reverse', () => {
  const v = makeVehicle(GT3, { ...ASSISTS, autoGear: false });
  const phases = [
    [6, input({ throttle: 1 })],                                   // launch
    [4, input({ throttle: 0.7, steer: 0.8 })],                     // fast right
    [4, input({ throttle: 0.7, steer: -0.8 })],                    // fast left
    [3, input({ throttle: 0.3, steer: 1, handbrake: true })],      // handbrake turn
    [5, input({ brake: 1 })],                                      // brake (may engage reverse)
    [4, input({ throttle: 1 })],                                   // throttle again
    [4, input({ brake: 1, steer: -1 })],                           // brake + full lock
    [3, input({ gearDown: true, clutch: 1 })],                     // held gearDown edge case
    [5, input({ throttle: 1, steer: 0.4 })],
    [4, input({ throttle: 0, brake: 0, steer: 0 })],               // coast
    [4, input({ throttle: 1, handbrake: true })],                  // burnout attempt
    [5, input({ brake: 1 })],
    [5, input({ throttle: 0.8, steer: -0.5 })],
    [4, input({ throttle: 1 })],
  ]; // 64s total
  let elapsed = 0;
  for (const [secs, inp] of phases) {
    run(v, secs, inp, ASPHALT, (s, t) => {
      assertFiniteState(s, `mixed inputs t=${(elapsed + t).toFixed(2)}s`);
      assert.ok(Math.abs(s.speedKmh) < 450,
        `speed blew up to ${s.speedKmh.toFixed(0)} km/h at t=${(elapsed + t).toFixed(1)}s`);
    });
    elapsed += secs;
  }
  assert.ok(elapsed >= 60);
});

test('grass grip < asphalt: slower acceleration and/or more slide', () => {
  const onAsphalt = makeVehicle(GT3);
  run(onAsphalt, 4, input({ throttle: 1 }), ASPHALT);
  const onGrass = makeVehicle(GT3);
  run(onGrass, 4, input({ throttle: 1 }), GRASS);
  const vA = forwardSpeed(onAsphalt.state);
  const vG = forwardSpeed(onGrass.state);
  assert.ok(vG <= vA * 1.02,
    `grass launch (${(vG * 3.6).toFixed(0)} km/h) faster than asphalt (${(vA * 3.6).toFixed(0)} km/h)`);

  // Slide comparison: get to speed on asphalt, then steer on each surface.
  const slide = (surf) => {
    const v = makeVehicle(GT3, { ...ASSISTS, stability: 0 });
    accelTo(v, 90, 15);
    let maxSlip = 0;
    run(v, 1.5, input({ throttle: 0.3, steer: 0.7 }), surf, (s) => {
      maxSlip = Math.max(maxSlip, Math.abs(s.slipAngleF), Math.abs(s.slipAngleR));
    });
    return maxSlip;
  };
  const slipA = slide(ASPHALT);
  const slipG = slide(GRASS);
  assert.ok(vG < vA * 0.97 || slipG > slipA + 0.03,
    `grass should slow acceleration or increase slide: ` +
    `v grass/asphalt = ${(vG * 3.6).toFixed(0)}/${(vA * 3.6).toFixed(0)} km/h, ` +
    `max slip grass/asphalt = ${slipG.toFixed(3)}/${slipA.toFixed(3)} rad`);
});

test('ABS braking is no less stable than no-ABS braking', () => {
  const brakeRun = (abs, steer) => {
    const v = makeVehicle(GT3, { abs, tc: true, autoGear: true, stability: 0 });
    accelTo(v, 160, 30);
    const heading0 = v.state.heading;
    let dist = 0;
    let t = 0;
    let maxSlip = 0;
    let slipSum = 0;
    let samples = 0;
    let maxHeadingDev = 0;
    while (forwardSpeed(v.state) > 3 && t < 15) {
      v.step(DT, input({ brake: 1, steer }), ASPHALT);
      const s = v.state;
      dist += speedMs(s) * DT;
      t += DT;
      const slip = Math.max(Math.abs(s.slipAngleF), Math.abs(s.slipAngleR));
      maxSlip = Math.max(maxSlip, slip);
      slipSum += slip;
      samples++;
      // Heading is wrapped to [-PI, PI]; unwrap the deviation the short way.
      const dev = Math.atan2(Math.sin(s.heading - heading0), Math.cos(s.heading - heading0));
      maxHeadingDev = Math.max(maxHeadingDev, Math.abs(dev));
    }
    return {
      dist, t, maxSlip, meanSlip: slipSum / Math.max(samples, 1), maxHeadingDev,
      finalHeadingDev: Math.atan2(
        Math.sin(v.state.heading - heading0), Math.cos(v.state.heading - heading0)),
      stopped: forwardSpeed(v.state) <= 3.5,
    };
  };

  // Straight-line full braking: ABS must stop at least as short and straight.
  const straightAbs = brakeRun(true, 0);
  const straightNoAbs = brakeRun(false, 0);
  assert.ok(straightAbs.stopped && straightNoAbs.stopped,
    'straight-line braking run did not stop');
  assert.ok(straightAbs.dist <= straightNoAbs.dist * 1.1 + 5,
    `ABS straight stopping distance ${straightAbs.dist.toFixed(0)}m longer than ` +
    `no-ABS ${straightNoAbs.dist.toFixed(0)}m`);
  assert.ok(straightAbs.maxHeadingDev < 0.1 && straightAbs.maxSlip < 0.2,
    `ABS straight braking wandered: heading dev ${straightAbs.maxHeadingDev.toFixed(3)} rad, ` +
    `max slip ${straightAbs.maxSlip.toFixed(3)} rad`);

  // Slight steering held while braking from 160 km/h. The speed-sensitive
  // rack makes steer=0.1 a tiny wheel angle at speed, so the intended
  // heading change over the whole stop is only ~0.4 rad: ABS should turn
  // roughly that much (steerability preserved, not ploughing straight),
  // with tyre slip angles staying in the working range. Slip > ~0.5 rad
  // or heading dev approaching/exceeding ~1 rad is a spin, not steering.
  // (Regression: the pre-fix model spun to 2.32 rad dev / 1.30 rad slip
  // with ABS, worse than no-ABS on both counts.)
  const withAbs = brakeRun(true, 0.1);
  const noAbs = brakeRun(false, 0.1);
  assert.ok(withAbs.stopped, 'ABS car did not stop');
  assert.ok(noAbs.stopped, 'no-ABS car did not stop');
  assert.ok(withAbs.maxSlip < 0.5 && withAbs.meanSlip < 0.25,
    `ABS slip while braking+steering too large: max ${withAbs.maxSlip.toFixed(3)} rad, ` +
    `mean ${withAbs.meanSlip.toFixed(3)} rad (no-ABS max ${noAbs.maxSlip.toFixed(3)})`);
  assert.ok(withAbs.maxSlip <= noAbs.maxSlip + 0.1,
    `ABS max slip ${withAbs.maxSlip.toFixed(3)} worse than no-ABS ${noAbs.maxSlip.toFixed(3)}`);
  assert.ok(withAbs.maxHeadingDev < 0.9 &&
            withAbs.maxHeadingDev <= noAbs.maxHeadingDev + 0.8,
    `ABS heading deviation ${withAbs.maxHeadingDev.toFixed(3)} rad suggests a spin ` +
    `(no-ABS ${noAbs.maxHeadingDev.toFixed(3)} rad)`);
  assert.ok(withAbs.finalHeadingDev > 0.05,
    `ABS car did not steer at all under braking (heading change ` +
    `${withAbs.finalHeadingDev.toFixed(3)} rad, steer was +0.1)`);
  assert.ok(withAbs.dist <= noAbs.dist * 1.25 + 10,
    `ABS stopping distance ${withAbs.dist.toFixed(0)}m much longer than no-ABS ${noAbs.dist.toFixed(0)}m`);
});

test('traction control reduces wheelspin on launch', () => {
  const launch = (tc) => {
    const v = makeVehicle(GT3, { abs: true, tc, autoGear: true, stability: 0 });
    let spinSum = 0;
    let samples = 0;
    run(v, 2.5, input({ throttle: 1 }), ASPHALT, (s, t) => {
      if (t > 0.2) { // skip the initial transient both cars share
        spinSum += Math.max(...s.wheelSpin.map(Math.abs));
        samples++;
      }
    });
    return { meanMaxSpin: spinSum / Math.max(samples, 1), kmh: forwardSpeed(v.state) * 3.6 };
  };
  const tcOn = launch(true);
  const tcOff = launch(false);
  assert.ok(tcOff.meanMaxSpin > 0.001,
    `no wheelspin at all without TC (mean max ${tcOff.meanMaxSpin}) — wheelSpin not modelled?`);
  assert.ok(tcOn.meanMaxSpin <= tcOff.meanMaxSpin * 0.95 + 0.05,
    `TC wheelspin ${tcOn.meanMaxSpin.toFixed(3)} not below no-TC ${tcOff.meanMaxSpin.toFixed(3)}`);
  assert.ok(tcOn.kmh > 30,
    `TC car barely moved on launch (${tcOn.kmh.toFixed(0)} km/h after 2.5s)`);
});

test('automatic gearbox shifts up under full throttle, rpm limited', () => {
  const v = makeVehicle(GT3);
  let maxGear = v.state.gear;
  let maxRpm = 0;
  const gearsSeen = new Set();
  run(v, 14, input({ throttle: 1 }), ASPHALT, (s) => {
    maxGear = Math.max(maxGear, s.gear);
    maxRpm = Math.max(maxRpm, s.rpm);
    gearsSeen.add(s.gear);
  });
  assert.ok(maxGear >= 3,
    `auto gearbox only reached gear ${maxGear} in 14s full throttle (seen: ${[...gearsSeen]})`);
  assert.ok(gearsSeen.size >= 3, `expected several gears, saw ${[...gearsSeen]}`);
  assert.ok(maxRpm <= GT3.redlineRpm * 1.2,
    `rpm ran to ${maxRpm.toFixed(0)}, well past redline ${GT3.redlineRpm}`);
  assert.ok(v.state.rpm >= GT3.idleRpm * 0.5,
    `rpm collapsed to ${v.state.rpm.toFixed(0)} while driving`);
});

test('manual gearUp is edge-triggered: holding it shifts once', () => {
  const v = makeVehicle(ROAD, { abs: true, tc: true, autoGear: false, stability: 0.5 });
  if (v.state.gear <= 0) { // neutral start: one pulse into 1st
    run(v, 0.15, input({ gearUp: true }));
    run(v, 0.15, input());
  }
  assert.equal(v.state.gear, 1, `expected to start driving in 1st, got gear ${v.state.gear}`);
  accelTo(v, 45, 10);
  assert.equal(v.state.gear, 1, 'manual gearbox shifted up by itself');
  run(v, 0.7, input({ throttle: 0.5, gearUp: true })); // held, not pulsed
  assert.equal(v.state.gear, 2,
    `holding gearUp should shift exactly once (1 -> 2), got gear ${v.state.gear}`);
  run(v, 0.3, input({ throttle: 0.5 })); // release
  accelTo(v, 75, 10);
  run(v, 0.15, input({ throttle: 0.5, gearUp: true })); // fresh edge
  run(v, 0.2, input({ throttle: 0.5 }));
  assert.equal(v.state.gear, 3,
    `second gearUp press should shift 2 -> 3, got gear ${v.state.gear}`);
});

test('reverse gear moves the car backwards', () => {
  const v = makeVehicle(ROAD, { abs: true, tc: true, autoGear: false, stability: 0.5 });
  const start = { ...v.state };
  const f = fwdOf(start.heading);
  let sawReverseGear = false;
  let minForwardSpeed = 0;
  const watch = (s) => {
    if (s.gear === -1) sawReverseGear = true;
    minForwardSpeed = Math.min(minForwardSpeed, forwardSpeed(s));
  };

  // Route 1: brake pedal at a standstill engages reverse on some models.
  run(v, 1.5, input({ brake: 1 }), ASPHALT, watch);
  // Route 2: gearDown pulses (1 -> N -> R, or N -> R) then throttle.
  if (v.state.gear !== -1 && minForwardSpeed > -0.5) {
    for (let i = 0; i < 3 && v.state.gear !== -1; i++) {
      run(v, 0.15, input({ gearDown: true, clutch: 1 }), ASPHALT, watch);
      run(v, 0.15, input(), ASPHALT, watch);
    }
  }
  if (v.state.gear === -1) {
    run(v, 3, input({ throttle: 1 }), ASPHALT, watch);
  } else {
    // Route 3: brake pedal doubles as the reverse pedal (also continues
    // route 1 if that is what engaged reverse).
    run(v, 3, input({ brake: 1 }), ASPHALT, watch);
  }

  const s = v.state;
  const alongForward = (s.x - start.x) * f.x + (s.z - start.z) * f.z;
  assert.ok(alongForward < -3,
    `car did not move backwards (displacement along forward = ${alongForward.toFixed(1)}m, gear=${s.gear})`);
  assert.ok(minForwardSpeed < -1,
    `reverse speed never exceeded 1 m/s backwards (min forward speed ${minForwardSpeed.toFixed(2)} m/s)`);
  assert.ok(sawReverseGear, 'gear never showed -1 (reverse) while reversing');
});

// -------------------------------------------------------------------- tyres

function extractForce(r) {
  if (typeof r === 'number') return Math.abs(r);
  if (Array.isArray(r) && typeof r[0] === 'number') return Math.abs(r[0]);
  if (r && typeof r === 'object') {
    const fx = r.fx ?? r.x ?? r.longitudinal ?? 0;
    const fy = r.fy ?? r.y ?? r.lateral ?? r.force ?? 0;
    if (typeof fx === 'number' && typeof fy === 'number') return Math.hypot(fx, fy);
  }
  return NaN;
}

test('tyre force rises, saturates/peaks, then does not keep growing', () => {
  const candidates = collectFunctions(tyresNs).filter(
    (c) => /force|pacejka|slip|grip/i.test(c.name) && !/surfaceGrip/i.test(c.name),
  );
  const slips = [0, 0.02, 0.05, 0.08, 0.12, 0.2, 0.35, 0.6, 1.0];
  const conventions = [
    ['(slip, loadN, grip)', (s) => [s, 4000, 1.0]],
    ['(slip, loadN)', (s) => [s, 4000]],
    ['(slip, grip)', (s) => [s, 1.0]],
    ['(slip)', (s) => [s]],
    ['(loadN, slip, grip)', (s) => [4000, s, 1.0]],
    ['({slipAngle, load, grip})', (s) => [{
      slipAngle: s, slip: s, load: 4000, verticalLoad: 4000, grip: 1.0, mu: 1.0,
    }]],
  ];

  let best = null;
  for (const cand of candidates) {
    for (const [convName, makeArgs] of conventions) {
      const values = slips.map((s) => {
        const r = tryCall(cand.fn, cand.thisArg, makeArgs(s));
        return r.ok ? extractForce(r.value) : NaN;
      });
      if (!values.every(Number.isFinite)) continue;
      const peak = Math.max(...values);
      if (!(peak > 0)) continue;
      let score = 0;
      if (values[0] < 0.15 * peak) score++;              // ~no force at no slip
      if (values[2] > values[0] && values[2] < peak) score++; // rises
      if (values[6] >= 0.6 * peak) score++;              // bent over by 0.35 slip
      if (values[8] <= 1.05 * peak) score++;             // no runaway growth
      if (values[8] >= 0.35 * peak) score++;             // does not collapse to 0
      if (!best || score > best.score) {
        best = { name: cand.name, convName, values, peak, score };
      }
    }
  }

  assert.ok(best && best.score >= 4,
    `no tyre-force helper produced a saturating curve. Candidates tried: ` +
    `${candidates.map((c) => c.name).join(', ') || '(none)'}; exports: ${exportList(tyresNs)}` +
    (best ? `; best was ${best.name}${best.convName} score ${best.score}/5 ` +
      `values=${best.values.map((x) => x.toFixed(1)).join(',')}` : ''));

  const { values, peak } = best;
  const at = (slip) => values[slips.indexOf(slip)];
  assert.ok(at(0) < 0.15 * peak,
    `${best.name}: force at zero slip ${at(0).toFixed(1)} should be ~0 vs peak ${peak.toFixed(1)}`);
  assert.ok(at(0.05) > at(0) && at(0.12) > at(0.05) * 0.9,
    `${best.name}: force should rise with slip at first (${values.map((x) => x.toFixed(0)).join(', ')})`);
  assert.ok(at(0.35) >= 0.6 * peak,
    `${best.name}: force should be near saturation by 0.35 slip (got ${(at(0.35) / peak).toFixed(2)} of peak)`);
  assert.ok(at(1.0) <= 1.05 * peak && at(1.0) >= 0.35 * peak,
    `${best.name}: force at 1.0 slip should saturate/fall from peak, got ${(at(1.0) / peak).toFixed(2)} of peak`);
});

test('surfaceGrip ordering: asphalt > kerb > grass/gravel', () => {
  const names = ['asphalt', 'kerb', 'grass', 'gravel', 'pit'];
  let gripOf = null;
  let how = '';

  // Function form: surfaceGrip(name) or surfaceGrip({surface:name}).
  const fnCands = collectFunctions(tyresNs).filter((c) => /surface.*grip|grip.*surface/i.test(c.name));
  for (const cand of fnCands) {
    for (const argOf of [(n) => [n], (n) => [{ surface: n }]]) {
      const vals = names.map((n) => {
        const r = tryCall(cand.fn, cand.thisArg, argOf(n));
        return r.ok && typeof r.value === 'number' ? r.value : NaN;
      });
      if (vals.slice(0, 4).every(Number.isFinite)) {
        gripOf = (n) => vals[names.indexOf(n)];
        how = `${cand.name}()`;
        break;
      }
    }
    if (gripOf) break;
  }
  // Map form: SURFACE_GRIP = { asphalt: 1.0, grass: {grip: 0.45}, ... }
  if (!gripOf) {
    for (const [k, v] of Object.entries(tyresNs)) {
      if (!v || typeof v !== 'object') continue;
      const read = (n) => {
        const e = v[n];
        if (typeof e === 'number') return e;
        if (e && typeof e.grip === 'number') return e.grip;
        return NaN;
      };
      if (names.slice(0, 4).every((n) => Number.isFinite(read(n)))) {
        gripOf = read;
        how = k;
        break;
      }
    }
  }

  assert.ok(gripOf,
    `no surfaceGrip function/map found in tyres.js; exports: ${exportList(tyresNs)}`);
  const g = Object.fromEntries(names.map((n) => [n, gripOf(n)]));
  for (const n of names.slice(0, 4)) {
    assert.ok(g[n] > 0 && g[n] <= 1.3,
      `${how}: grip(${n})=${g[n]} outside (0, 1.3]`);
  }
  assert.ok(g.asphalt > g.grass, `${how}: asphalt ${g.asphalt} should exceed grass ${g.grass}`);
  assert.ok(g.asphalt > g.gravel, `${how}: asphalt ${g.asphalt} should exceed gravel ${g.gravel}`);
  assert.ok(g.kerb > g.grass, `${how}: kerb ${g.kerb} should exceed grass ${g.grass}`);
  assert.ok(g.grass < 0.85 * g.asphalt,
    `${how}: grass ${g.grass} should be well below asphalt ${g.asphalt}`);
});

// --------------------------------------------------------------- drivetrain

test('drivetrain rpm/speed roundtrip and gear ordering', () => {
  const Drivetrain = drivetrainNs.Drivetrain || drivetrainNs.default;
  assert.equal(typeof Drivetrain, 'function',
    `drivetrain.js should export a Drivetrain class; exports: ${exportList(drivetrainNs)}`);

  const fns = collectFunctions(drivetrainNs);
  const pick = (re) => fns.filter((c) => re.test(c.name));
  const rpmFns = pick(/rpm/i).filter((c) => /speed|for|at|from|to/i.test(c.name));
  const speedFns = pick(/speed/i).filter((c) => /rpm|for|at|from|to/i.test(c.name));

  // Probe units/argument order: 30 m/s = 108 km/h in gear 2 should give a
  // plausible engine rpm; 6000 rpm in gear 2 a plausible road speed.
  let rpmCall = null; // (speedValue, gear) => rpm, with speedValue in probed units
  for (const cand of rpmFns) {
    for (const [speedVal, order] of [[30, 'sg'], [108, 'sg'], [30, 'gs'], [108, 'gs']]) {
      const args = order === 'sg' ? [speedVal, 2] : [2, speedVal];
      const r = tryCall(cand.fn, cand.thisArg, args);
      if (r.ok && Number.isFinite(r.value) &&
          r.value >= GT3.idleRpm * 0.8 && r.value <= GT3.redlineRpm * 1.05) {
        rpmCall = {
          cand, order, speedVal,
          call: (speed, gear) => cand.fn.apply(
            cand.thisArg, order === 'sg' ? [speed, gear] : [gear, speed]),
        };
        break;
      }
    }
    if (rpmCall) break;
  }
  let speedCall = null; // (rpm, gear) => speed in probed units
  for (const cand of speedFns) {
    for (const order of ['rg', 'gr']) {
      const args = order === 'rg' ? [6000, 2] : [2, 6000];
      const r = tryCall(cand.fn, cand.thisArg, args);
      if (r.ok && Number.isFinite(r.value) && r.value >= 10 && r.value <= 220) {
        speedCall = {
          cand, order,
          call: (rpm, gear) => cand.fn.apply(
            cand.thisArg, order === 'rg' ? [rpm, gear] : [gear, rpm]),
        };
        break;
      }
    }
    if (speedCall) break;
  }

  if (rpmCall && speedCall) {
    const rpm = rpmCall.call(rpmCall.speedVal, 2);
    let back = speedCall.call(rpm, 2);
    // Reconcile m/s vs km/h between the two helpers.
    if (rpmCall.speedVal === 30 && back > 60) back /= 3.6;
    if (rpmCall.speedVal === 108 && back < 60) back *= 3.6;
    assert.ok(Math.abs(back - rpmCall.speedVal) <= 0.2 * rpmCall.speedVal,
      `roundtrip speed->rpm->speed: ${rpmCall.speedVal} -> ${rpm.toFixed(0)} rpm -> ` +
      `${back.toFixed(1)} (via ${rpmCall.cand.name} / ${speedCall.cand.name})`);
    // More speed in same gear = more rpm; higher gear at same speed = less rpm.
    assert.ok(rpmCall.call(rpmCall.speedVal * 1.5, 2) > rpm,
      `${rpmCall.cand.name}: rpm should rise with speed in a fixed gear`);
    assert.ok(rpmCall.call(rpmCall.speedVal, 4) < rpm,
      `${rpmCall.cand.name}: rpm in 4th should be below 2nd at the same speed`);
    return;
  }

  // Fallback if the helpers are named differently: with the clutch locked,
  // rpm must be proportional to road speed within one gear (via Vehicle).
  const v = makeVehicle(GT3, { ...ASSISTS, autoGear: false });
  if (v.state.gear <= 0) {
    run(v, 0.15, input({ gearUp: true }));
    run(v, 0.15, input());
  }
  const samples = [];
  run(v, 8, input({ throttle: 1 }), ASPHALT, (s) => {
    if (s.gear === 1 && forwardSpeed(s) > 8) {
      samples.push({ v: forwardSpeed(s), rpm: s.rpm });
    }
  });
  assert.ok(samples.length > 30,
    `no rpm/speed helpers found (${fns.map((c) => c.name).join(', ') || 'none'}) ` +
    `and too few in-gear samples to verify proportionality`);
  const lo = samples[Math.floor(samples.length * 0.25)];
  const hi = samples[samples.length - 1];
  const ratioV = hi.v / lo.v;
  const ratioRpm = hi.rpm / lo.rpm;
  assert.ok(Math.abs(ratioRpm - ratioV) <= 0.3 * ratioV,
    `rpm should track speed in gear: speed x${ratioV.toFixed(2)} but rpm x${ratioRpm.toFixed(2)}`);
});

// ---------------------------------------------------------------- collision

function plainState(over = {}) {
  return {
    x: 0, z: 0, heading: 0, vx: 0, vz: 0, speedKmh: 0, rpm: 5000, gear: 3,
    steeringAngle: 0, slipAngleF: 0, slipAngleR: 0, wheelSpin: [0, 0, 0, 0],
    gLat: 0, gLong: 0, fuel: 50, damage: 0, radius: 1.1, width: 2.0, length: 4.6,
    ...over,
  };
}

// Extract a post-collision state from a return value, if it carries one.
function stateFromReturn(r) {
  if (!r || typeof r !== 'object') return null;
  if (Number.isFinite(r.x) && Number.isFinite(r.z)) return r;
  if (r.state && Number.isFinite(r.state.x)) return r.state;
  if (Array.isArray(r) && r[0] && Number.isFinite(r[0].x)) return r[0];
  return null;
}

test('barrier collision pushes the car back and slows it', () => {
  // Real API (CONTRACT): barrierCollision(state, track) with sampleSurface.
  if (typeof collisionNs.barrierCollision === 'function') {
    const fakeTrack = {
      width: 12, barrierLateral: 10,
      sampleSurface: (x, z) => ({ surface: 'asphalt', grip: 1, progress: 0.5, lateral: x }),
      pointAt: () => ({ x: 0, z: 0, heading: 0 }),
    };
    const s = plainState({ x: 14, z: 0, vx: 25, vz: 0, speedKmh: 90 });
    const ev = collisionNs.barrierCollision(s, fakeTrack);
    assert.ok(ev, 'barrier event expected beyond barrierLateral');
    assert.ok(Math.abs(s.x) <= 10.5, `pushed back inside barrier, x=${s.x}`);
    assert.ok(Math.hypot(s.vx, s.vz) < 25, 'impact slowed the car');
    return;
  }
  const all = collectFunctions(collisionNs);
  let candidates = all.filter((c) => /collid|barrier|separat|resolve|push|impact/i.test(c.name));
  if (candidates.length === 0) candidates = all;

  // Car centre 1m from a barrier line at z=-5, travelling -Z at 25 m/s:
  // nose (half length 2.3m) is well through the barrier.
  const segment = () => ({ x1: -10, z1: -5, x2: 10, z2: -5 });
  const shapes = [
    ['(state, segment)', (s) => [s, segment()]],
    ['(state, [segment])', (s) => [s, [segment()]]],
    ['(state, segment, dt)', (s) => [s, segment(), DT]],
    ['(state, [segment], dt)', (s) => [s, [segment()], DT]],
    ['(state, circle)', (s) => [s, { x: 0, z: -5, radius: 1.5 }]],
    ['(state, [circle])', (s) => [s, [{ x: 0, z: -5, radius: 1.5 }]]],
    ['(state, wallPlane)', (s) => [s, { x: 0, z: -5, nx: 0, nz: 1 }]],
    ['(state, aabb)', (s) => [s, { minX: -10, maxX: 10, minZ: -6, maxZ: -5 }]],
  ];

  const attempts = [];
  let success = null;
  for (const cand of candidates) {
    for (const [shapeName, makeArgs] of shapes) {
      const s = plainState({ x: 0, z: -4, vz: -25, speedKmh: 90 });
      const r = tryCall(cand.fn, cand.thisArg, makeArgs(s));
      if (!r.ok) { attempts.push(`${cand.name}${shapeName} threw`); continue; }
      const post = stateFromReturn(r.value) || s;
      if (![post.x, post.z, post.vx, post.vz].every(Number.isFinite)) continue;
      if (Math.abs(post.z) > 50 || Math.abs(post.x) > 50) continue; // teleported: wrong shape
      const pushedBack = post.z > -4 + 0.05;
      const slowed = post.vz > -25 + 2;
      if (pushedBack || slowed) {
        success = { cand: cand.name, shapeName, post, pushedBack, slowed };
        break;
      }
      attempts.push(`${cand.name}${shapeName} no-op`);
    }
    if (success) break;
  }

  // Vehicle-instance shape, in case collision operates on Vehicle objects.
  if (!success) {
    for (const cand of candidates) {
      const v = makeVehicle(GT3);
      v.reset(0, -4, 0);
      try { v.state.vz = -25; } catch { /* read-only state snapshot */ }
      for (const args of [[v, segment()], [v, [segment()]], [v, segment(), DT]]) {
        const r = tryCall(cand.fn, cand.thisArg, args);
        if (!r.ok) continue;
        const post = stateFromReturn(r.value) || v.state;
        if ([post.x, post.z, post.vx, post.vz].every(Number.isFinite) &&
            Math.abs(post.z) <= 50 && (post.z > -3.95 || post.vz > -23)) {
          success = { cand: cand.name, shapeName: '(vehicle, segment)', post };
          break;
        }
      }
      if (success) break;
    }
  }

  assert.ok(success,
    `no collision helper pushed back / slowed a car hitting a barrier. ` +
    `Exports: ${exportList(collisionNs)}; attempts: ${attempts.slice(0, 12).join('; ')}`);
  assert.ok(success.post.z > -6.5,
    `${success.cand}${success.shapeName}: car ended up through the barrier at z=${success.post.z.toFixed(2)}`);
});

test('car-car collision separates overlapping cars', () => {
  const all = collectFunctions(collisionNs);
  let candidates = all.filter((c) => /collid|separat|resolve|push|impact|car/i.test(c.name));
  if (candidates.length === 0) candidates = all;

  const makePair = () => [
    plainState({ x: 0, z: 0, vz: -10, speedKmh: 36 }),      // A driving -Z
    plainState({ x: 0.8, z: -1.2, vz: 0, speedKmh: 0 }),    // B ahead, overlapping
  ];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const shapes = [
    ['(a, b)', (a, b) => [a, b]],
    ['(a, b, dt)', (a, b) => [a, b, DT]],
    ['([a, b])', (a, b) => [[a, b]]],
    ['(a, [b])', (a, b) => [a, [b]]],
    ['([a, b], dt)', (a, b) => [[a, b], DT]],
  ];

  let success = null;
  const attempts = [];
  for (const cand of candidates) {
    for (const [shapeName, makeArgs] of shapes) {
      const [a, b] = makePair();
      const before = dist(a, b);
      const r = tryCall(cand.fn, cand.thisArg, makeArgs(a, b));
      if (!r.ok) { attempts.push(`${cand.name}${shapeName} threw`); continue; }
      // Post states: mutated a/b, or returned [a, b] / {a, b} / {stateA, stateB}.
      let pa = a;
      let pb = b;
      const ret = r.value;
      if (Array.isArray(ret) && ret[0] && Number.isFinite(ret[0].x) &&
          ret[1] && Number.isFinite(ret[1].x)) {
        [pa, pb] = ret;
      } else if (ret && typeof ret === 'object') {
        if (ret.a && ret.b) { pa = ret.a; pb = ret.b; }
        if (ret.stateA && ret.stateB) { pa = ret.stateA; pb = ret.stateB; }
      }
      if (![pa.x, pa.z, pa.vx, pa.vz, pb.x, pb.z, pb.vx, pb.vz].every(Number.isFinite)) continue;
      if (dist(pa, pb) > 30) continue; // teleported: wrong shape
      const separated = dist(pa, pb) > before + 0.05;
      // Impulse-only models: A slowed and B knocked forward (-Z).
      const impulse = pa.vz > -10 + 1 && pb.vz < -0.5;
      if (separated || impulse) {
        success = { cand: cand.name, shapeName, before, after: dist(pa, pb), separated, impulse };
        break;
      }
      attempts.push(`${cand.name}${shapeName} no-op`);
    }
    if (success) break;
  }

  assert.ok(success,
    `no collision helper separated overlapping cars. Exports: ${exportList(collisionNs)}; ` +
    `attempts: ${attempts.slice(0, 12).join('; ')}`);
});
