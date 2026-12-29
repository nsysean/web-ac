// Reviewer 13 node-level physics probes (pure modules, no browser).
// Same script every iteration: node sim.mjs <iter>
import { Vehicle } from '../../../src/physics/vehicle.js';
import { barrierCollision } from '../../../src/physics/collision.js';
import { CARS } from '../../../src/data/cars.js';

const ITER = process.argv[2] ?? '1';
const DT = 1 / 60;
const inp = (o = {}) => ({ throttle: 0, brake: 0, steer: 0, clutch: 0, handbrake: false, gearUp: false, gearDown: false, ...o });
const surf = (name = 'asphalt', grip = 1) => ({ surface: name, grip, progress: 0, lateral: 0 });
const ASPHALT = surf(), GRASS = surf('grass', 0.45), GRAVEL = surf('gravel', 0.35);
const DEF = { abs: true, tc: true, autoGear: true, stability: 0.5 };
const out = (k, v) => console.log(`RESULT ${k} ${JSON.stringify(v)}`);
const r1 = (v) => +v.toFixed(1), r2 = (v) => +v.toFixed(2);

function make(car, assists = DEF) { const v = new Vehicle(car, { ...assists }); v.reset(0, 0, 0); return v; }
function run(v, secs, input, surface = ASPHALT, onStep) {
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) {
    v.step(DT, typeof input === 'function' ? input(i * DT, v.state) : input, surface);
    if (onStep && onStep(v.state, (i + 1) * DT) === false) break;
  }
  return v.state;
}
function accelTo(v, kmh, maxS = 60, surface = ASPHALT) {
  let t = 0;
  run(v, maxS, inp({ throttle: 1 }), surface, (s, tt) => { t = tt; return s.speedKmh < kmh; });
  return t;
}
const car = (id) => CARS.find((c) => c.id === id);

console.log(`=== sim iter ${ITER} ===`);

// --- all cars: 0-100, 0-200, top speed (50 s full throttle, flat) ---
for (const c of CARS) {
  const v = make(c);
  let t100 = null, t200 = null, shifts = [];
  let prevGear = v.state.gear;
  const st = run(v, 50, inp({ throttle: 1 }), ASPHALT, (s, t) => {
    if (t100 === null && s.speedKmh >= 100) t100 = t;
    if (t200 === null && s.speedKmh >= 200) t200 = t;
    if (s.gear !== prevGear) { shifts.push(`${prevGear}->${s.gear}@${Math.round(s.speedKmh)}kmh/${Math.round(s.rpm)}rpm`); prevGear = s.gear; }
  });
  out(`car:${c.id}`, { spec0100: c.accel0_100, meas0100: t100 && r2(t100),
    errPct: t100 && Math.round((t100 / c.accel0_100 - 1) * 100),
    specTop: c.topSpeedKmh, measTop50s: r1(st.speedKmh), gear: st.gear, rpm: Math.round(st.rpm),
    redline: c.redlineRpm, t200: t200 && r1(t200), shifts });
}

// --- detailed: M3 E92 road + Z4 GT3 ---
for (const id of ['bmw-m3-e92', 'bmw-z4-gt3', 'ferrari-458-italia']) {
  const c = car(id);
  // braking 200->0 and 100->0 (ABS on, straight)
  for (const from of [200, 100]) {
    const v = make(c); accelTo(v, from);
    const x0 = v.state.x, z0 = v.state.z, h0 = v.state.heading, v0 = v.state.speedKmh;
    let t = 0, absSeen = false, minGear = 99;
    run(v, 30, inp({ brake: 1 }), ASPHALT, (s, tt) => {
      t = tt; absSeen ||= s.absActive; minGear = Math.min(minGear, s.gear);
      return s.speedKmh > 1;
    });
    const dist = Math.hypot(v.state.x - x0, v.state.z - z0);
    out(`brake:${id}:${from}`, { fromKmh: r1(v0), distM: r1(dist), timeS: r2(t),
      avgDecelMs2: r2((v0 / 3.6) ** 2 / (2 * dist)), absSeen, endGear: v.state.gear, minGear,
      headingDeltaDeg: r1((v.state.heading - h0) * 180 / Math.PI) });
  }
  // braking + full steer at 150 (ABS stability): heading/speed after 2s
  {
    const v = make(c); accelTo(v, 150);
    const h0 = v.state.heading;
    run(v, 2, inp({ brake: 1, steer: 1 }));
    out(`brakeSteer:${id}`, { vAfter2s: r1(v.state.speedKmh),
      headingDeltaDeg: r1((v.state.heading - h0) * 180 / Math.PI), gLat: r2(v.state.gLat), slipRdeg: r1(v.state.slipAngleR * 180 / Math.PI) });
  }
  // steer step at 80 and 150, throttle held to maintain-ish
  for (const at of [80, 150]) {
    const v = make(c); accelTo(v, at);
    const h0 = v.state.heading; let maxYaw = 0, maxGLat = 0;
    run(v, 1.5, (t, s) => inp({ steer: 1, throttle: s.speedKmh < at ? 0.6 : 0 }), ASPHALT,
      (s) => { maxYaw = Math.max(maxYaw, Math.abs(s.yawRate)); maxGLat = Math.max(maxGLat, Math.abs(s.gLat)); });
    out(`steerStep:${id}:${at}`, { headingDeltaDeg: r1((v.state.heading - h0) * 180 / Math.PI),
      maxYawDegS: r1(maxYaw * 180 / Math.PI), maxGLat: r2(maxGLat), vEnd: r1(v.state.speedKmh),
      steerAngleDeg: r1(v.state.steeringAngle * 180 / Math.PI),
      slipFdeg: r1(v.state.slipAngleF * 180 / Math.PI), slipRdeg: r1(v.state.slipAngleR * 180 / Math.PI) });
  }
  // slalom 80: steer square wave +-1, 0.8s period x4
  {
    const v = make(c); accelTo(v, 80);
    const h0 = v.state.heading; let maxSlipR = 0;
    run(v, 3.2, (t, s) => inp({ steer: (Math.floor(t / 0.8) % 2 ? 1 : -1), throttle: s.speedKmh < 80 ? 0.7 : 0 }),
      ASPHALT, (s) => { maxSlipR = Math.max(maxSlipR, Math.abs(s.slipAngleR)); });
    out(`slalom:${id}`, { vEnd: r1(v.state.speedKmh), headingDeltaDeg: r1((v.state.heading - h0) * 180 / Math.PI),
      maxSlipRdeg: r1(maxSlipR * 180 / Math.PI), latMs: r2(v.state.lateralMs) });
  }
  // handbrake at 60 + steer
  {
    const v = make(c); accelTo(v, 60);
    const h0 = v.state.heading;
    run(v, 1.2, inp({ handbrake: true, steer: 1 }));
    const mid = { v: r1(v.state.speedKmh), dH: r1((v.state.heading - h0) * 180 / Math.PI) };
    run(v, 1.5, inp({ throttle: 0.5 }));
    out(`handbrake:${id}`, { ...mid, vSettled: r1(v.state.speedKmh),
      totalHeadingDeg: r1((v.state.heading - h0) * 180 / Math.PI) });
  }
  // grass/gravel: coast from 100, and full-throttle from 60
  for (const [nm, sf] of [['grass', GRASS], ['gravel', GRAVEL]]) {
    const v = make(c); accelTo(v, 100);
    run(v, 4, inp({}), sf);
    const coast = r1(v.state.speedKmh);
    const v2 = make(c); accelTo(v2, 60);
    run(v2, 4, inp({ throttle: 1 }), sf);
    out(`surface:${id}:${nm}`, { coast100to4s: coast, fullThrottle60to4s: r1(v2.state.speedKmh) });
  }
  // coast-down asphalt 100 (drag+rolling+engine braking, gear held auto)
  {
    const v = make(c); accelTo(v, 100); run(v, 4, inp({}));
    out(`coast:${id}`, { from100to4s: r1(v.state.speedKmh), gear: v.state.gear });
  }
}

// --- assists: TC off launch (M3), ABS off braking, stability 0 slalom ---
{
  const c = car('bmw-m3-e92');
  for (const tc of [true, false]) {
    const v = make(c, { ...DEF, tc });
    let t100 = null, maxSlipR = 0;
    run(v, 12, inp({ throttle: 1 }), ASPHALT, (s, t) => {
      if (t100 === null && s.speedKmh >= 100) t100 = t;
      maxSlipR = Math.max(maxSlipR, Math.abs(s.slipAngleR));
      return t100 === null;
    });
    out(`tc:${tc ? 'on' : 'off'}`, { t100: t100 && r2(t100), maxSlipRdeg: r1(maxSlipR * 180 / Math.PI) });
  }
  for (const abs of [true, false]) {
    const v = make(c, { ...DEF, abs }); accelTo(v, 150);
    const x0 = v.state.x, z0 = v.state.z, h0 = v.state.heading;
    let t = 0;
    run(v, 30, inp({ brake: 1, steer: 0.5 }), ASPHALT, (s, tt) => { t = tt; return s.speedKmh > 1; });
    out(`absSteer:${abs ? 'on' : 'off'}`, { distM: r1(Math.hypot(v.state.x - x0, v.state.z - z0)), timeS: r2(t),
      headingDeltaDeg: r1((v.state.heading - h0) * 180 / Math.PI) });
  }
  for (const stab of [0, 0.5, 1]) {
    const v = make(c, { ...DEF, stability: stab }); accelTo(v, 100);
    const h0 = v.state.heading; let maxSlipR = 0;
    run(v, 3.2, (t, s) => inp({ steer: (Math.floor(t / 0.8) % 2 ? 1 : -1), throttle: s.speedKmh < 100 ? 0.7 : 0 }),
      ASPHALT, (s) => { maxSlipR = Math.max(maxSlipR, Math.abs(s.slipAngleR)); });
    out(`stability:${stab}`, { vEnd: r1(v.state.speedKmh),
      headingDeltaDeg: r1((v.state.heading - h0) * 180 / Math.PI), maxSlipRdeg: r1(maxSlipR * 180 / Math.PI) });
  }
}

// --- manual gears: limiter in 1st, shift up/down, neutral start ---
{
  const c = car('bmw-m3-e92');
  const v = make(c, { ...DEF, autoGear: false });
  const start = { gear: v.state.gear, rpm: Math.round(v.state.rpm) };
  run(v, 6, inp({ throttle: 1 })); // in N? or 1?
  const inFirst = { gear: v.state.gear, v: r1(v.state.speedKmh), rpm: Math.round(v.state.rpm) };
  // shift up edge then hold
  v.step(DT, inp({ throttle: 1, gearUp: true }), ASPHALT);
  run(v, 3, inp({ throttle: 1 }));
  const afterUp = { gear: v.state.gear, v: r1(v.state.speedKmh), rpm: Math.round(v.state.rpm) };
  v.step(DT, inp({ throttle: 0, gearDown: true }), ASPHALT);
  run(v, 1, inp({ brake: 0.5 }));
  out('manual:M3', { start, after6sFull: inFirst, afterShiftUp3s: afterUp,
    afterShiftDown: { gear: v.state.gear, v: r1(v.state.speedKmh), rpm: Math.round(v.state.rpm) } });
  // auto downshift on braking to stop + reverse
  const v2 = make(c); accelTo(v2, 120);
  run(v2, 15, inp({ brake: 1 }), ASPHALT, (s) => s.speedKmh > 0.5);
  const stopped = { v: r1(v2.state.speedKmh), gear: v2.state.gear };
  run(v2, 4, inp({ brake: 1 })); // hold brake: auto reverse?
  out('autoStopReverse:M3', { stopped, afterHoldBrake4s: { v: r1(v2.state.speedKmh), gear: v2.state.gear, speedMs: r2(v2.state.speedMs) } });
}

// --- barrier: drive at fake wall lateral=20 (barrierLateral 18), 80 & 160 km/h at 30deg ---
{
  const fakeTrack = {
    barrierLateral: 18, halfWidth: 6, width: 12, lengthM: 5000,
    sampleSurface: (x, z) => ({ surface: 'asphalt', grip: 1, progress: 0.5, lateral: x, heading: 0, curvature: 0, s: 2500 }),
  };
  for (const kmh of [80, 160]) {
    const c = car('bmw-m3-e92');
    const v = make(c); accelTo(v, kmh);
    // teleport: heading 30deg toward +x wall, 10m from centreline
    const st = v.state;
    v.reset(10, st.z, Math.PI / 6);
    // restore speed via internals if exposed
    if ('_u' in v) { v._u = kmh / 3.6; }
    let ev = null, maxLat = 0, vBefore = v.state.speedKmh;
    for (let i = 0; i < 60 * 4; i++) {
      v.step(DT, inp({ throttle: 0.3 }), ASPHALT);
      vBefore = v.state.speedKmh;
      const e = barrierCollision(v, fakeTrack, DT);
      maxLat = Math.max(maxLat, v.state.x);
      if (e && !ev) ev = { ...e, vBefore: r1(vBefore), vAfter: r1(v.state.speedKmh) };
      if (ev && i > 60) break;
    }
    out(`barrier:${kmh}`, { event: ev, maxX: r1(maxLat), endV: r1(v.state.speedKmh),
      damage: r2(v.state.damage), headingDeg: r1(v.state.heading * 180 / Math.PI) });
  }
}
console.log('=== sim done ===');
