// Round-6 simulation unit tests (pure Node: no DOM, no Three.js).
// Covers glancing car-to-car side-rub collision, drivetrain rev-match blip
// and drift clutch-kick response, tyre wet thermal cooling & contracts, and
// smooth 3D cubic Hermite / Catmull-Rom ghost interpolation.

import test from 'node:test';
import assert from 'node:assert/strict';

import { carCarCollisions, CAR_RESTITUTION } from '../src/physics/collision.js';
import {
  Drivetrain,
  clutchKickMultiplier,
  rpmForSpeed,
} from '../src/physics/drivetrain.js';
import {
  TyreState,
  TYRE_COMPOUNDS,
  compoundProfile,
  surfaceGrip,
  tyreTempGrip,
  tyreTempGripFactor,
  wetThermalCoolingFactor,
} from '../src/physics/tyres.js';
import { Ghost } from '../src/race/ghost.js';

const GT3_DEF = Object.freeze({
  id: 'test-gt3',
  class: 'gt3',
  powerHp: 550,
  torqueNm: 600,
  massKg: 1300,
  drivetrain: 'RWD',
  gears: [3.1, 2.3, 1.8, 1.45, 1.2, 1.0],
  finalDrive: 3.5,
  redlineRpm: 8500,
  idleRpm: 1000,
  topSpeedKmh: 290,
  widthM: 2.0,
  lengthM: 4.6,
});

const DRIFT_DEF = Object.freeze({
  id: 'test-drift',
  class: 'drift',
  powerHp: 450,
  torqueNm: 520,
  massKg: 1220,
  drivetrain: 'RWD',
  gears: [3.4, 2.35, 1.72, 1.32, 1.0, 0.82],
  finalDrive: 3.9,
  redlineRpm: 7600,
  idleRpm: 950,
  topSpeedKmh: 245,
  widthM: 1.9,
  lengthM: 4.5,
});

function carState(over = {}) {
  return {
    x: 0,
    z: 0,
    heading: 0,
    vx: 0,
    vz: 0,
    speedKmh: 0,
    yawRate: 0,
    damage: 0,
    massKg: 1300,
    widthM: 2.0,
    lengthM: 4.6,
    ...over,
  };
}

function recordGhost(samples, lapMs) {
  const ghost = new Ghost({ sampleHz: 20 });
  ghost.startLap(0);
  for (const s of samples) {
    assert.equal(ghost.record(s, s.t, { force: true }), true);
  }
  assert.equal(ghost.finishLap(lapMs), true);
  return ghost;
}

// ---------------------------------------------------------------------------
// 1. Glancing car-to-car side-rub collision
// ---------------------------------------------------------------------------

test('collision: light side-by-side rubbing gives gentle separation and low tangential drag', () => {
  // Equal-mass GT3 cars travelling -Z side-by-side, overlapping by 0.2 m,
  // with 2 m/s lateral closing speed and 4 m/s forward speed difference.
  const a = carState({ x: 0, z: 0, heading: 0, vx: 1.0, vz: -32, speedKmh: 115.2 });
  const b = carState({ x: 1.8, z: 0, heading: 0, vx: -1.0, vz: -28, speedKmh: 100.8 });
  const pX0 = a.vx * a.massKg + b.vx * b.massKg;
  const pZ0 = a.vz * a.massKg + b.vz * b.massKg;

  const events = carCarCollisions([a, b]);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'car');
  assert.ok(Number.isFinite(events[0].impactSpeed));
  assert.ok(events[0].damage < 0.01, `light rub should deal negligible damage, got ${events[0].damage}`);

  // Clean separation beyond door-to-door width (2.0 m) with no NaN.
  assert.ok(b.x - a.x > 2.0, `expected separation > 2.0 m, got ${(b.x - a.x).toFixed(4)}`);
  for (const s of [a, b]) {
    for (const k of ['x', 'z', 'vx', 'vz', 'heading', 'speedKmh', 'yawRate', 'damage']) {
      assert.ok(Number.isFinite(s[k]), `state.${k} must be finite, got ${s[k]}`);
    }
  }

  // Gentle glancing bounce (far below CAR_RESTITUTION pinball rebound).
  const relOut = b.vx - a.vx;
  assert.ok(relOut > 0, `cars should separate laterally, relOut=${relOut}`);
  assert.ok(
    relOut < 2.0 * CAR_RESTITUTION * 0.5,
    `side rub bounced too hard: relOut=${relOut.toFixed(3)} vs full restitution=${(2 * CAR_RESTITUTION).toFixed(3)}`,
  );

  // Low tangential drag keeps forward speed close to pre-rub values.
  assert.ok(Math.abs(a.vz - -32) < 0.2, `a forward speed dragged too much: ${a.vz}`);
  assert.ok(Math.abs(b.vz - -28) < 0.2, `b forward speed dragged too much: ${b.vz}`);

  // Momentum conserved exactly.
  assert.ok(Math.abs(a.vx * a.massKg + b.vx * b.massKg - pX0) < 1e-6);
  assert.ok(Math.abs(a.vz * a.massKg + b.vz * b.massKg - pZ0) < 1e-6);

  // Second check with zero closing speed separates cleanly without velocity jump.
  const c = carState({ x: 0, z: 0, heading: 0, vx: 0, vz: -30, speedKmh: 108 });
  const d = carState({ x: 1.85, z: 0, heading: 0, vx: 0, vz: -30, speedKmh: 108 });
  const ev2 = carCarCollisions([c, d]);
  assert.equal(ev2.length, 1);
  assert.ok(d.x - c.x > 2.0);
  assert.equal(c.vx, 0);
  assert.equal(d.vx, 0);
  assert.equal(c.vz, -30);
  assert.equal(d.vz, -30);
});

// ---------------------------------------------------------------------------
// 2. Drivetrain downshift rev-match blip & drift clutch-kick response
// ---------------------------------------------------------------------------

test('drivetrain: optional downshift rev-match blip pulses RPM safely without stalling', () => {
  const speedMs = 30;
  const matched2nd = rpmForSpeed(GT3_DEF, 2, speedMs);
  assert.ok(matched2nd < GT3_DEF.redlineRpm * 1.15, 'downshift must be within rev-guard');

  const withBlip = new Drivetrain(GT3_DEF, { revMatch: true });
  withBlip.reset(3);
  withBlip.rpm = rpmForSpeed(GT3_DEF, 3, speedMs);
  const firstWith = withBlip.update(1 / 60, speedMs, 0, false, true, false, 0.5);

  const noBlip = new Drivetrain(GT3_DEF, { revMatch: false });
  noBlip.reset(3);
  noBlip.rpm = rpmForSpeed(GT3_DEF, 3, speedMs);
  const firstWithout = noBlip.update(1 / 60, speedMs, 0, false, true, false, 0.5);

  assert.equal(firstWith.gear, 2);
  assert.equal(firstWithout.gear, 2);
  assert.ok(firstWith.revMatchBlip > 0, 'rev-match blip envelope should be active on downshift');
  assert.equal(firstWithout.revMatchBlip, 0, 'rev-match disabled must not trigger blip');
  assert.ok(
    firstWith.rpm > firstWithout.rpm,
    `blip RPM (${firstWith.rpm.toFixed(0)}) should lead non-blip RPM (${firstWithout.rpm.toFixed(0)})`,
  );
  assert.ok(firstWith.rpm <= GT3_DEF.redlineRpm, 'blip must not exceed redline');
  assert.ok(firstWith.rpm >= GT3_DEF.idleRpm, 'blip must not stall below idle');

  // After the brief pulse finishes, blip decays to zero and RPM settles smoothly.
  let settled = firstWith;
  for (let i = 0; i < 30; i += 1) {
    settled = withBlip.update(1 / 60, speedMs, 0, false, false, false, 0);
  }
  assert.equal(settled.revMatchBlip, 0);
  assert.ok(Number.isFinite(settled.rpm) && settled.rpm >= GT3_DEF.idleRpm);
  assert.ok(Math.abs(settled.rpm - matched2nd) < 400, `expected RPM near ${matched2nd.toFixed(0)}, got ${settled.rpm.toFixed(0)}`);
});

test('drivetrain: drift class gets subtle clutch-kick boost on clutch/handbrake release at speed', () => {
  assert.equal(clutchKickMultiplier('gt3', 0.2, 0.28, 1), 1);
  assert.ok(clutchKickMultiplier('drift', 0.28, 0.28, 1) > 1.1);
  assert.ok(clutchKickMultiplier('drift', 0.28, 0.28, 1) <= 1.15);
  assert.equal(clutchKickMultiplier('drift', 0, 0.28, 1), 1);

  const base = new Drivetrain(DRIFT_DEF);
  base.reset(2);
  base.rpm = rpmForSpeed(DRIFT_DEF, 2, 22);
  const normalOut = base.update(1 / 60, 22, 1, false, false, false, 0, 0, false);

  // Clutch release trigger.
  const drift = new Drivetrain(DRIFT_DEF);
  drift.reset(2);
  drift.rpm = rpmForSpeed(DRIFT_DEF, 2, 22);
  drift.update(1 / 60, 22, 1, false, false, false, 0, 0.9, false);
  const kickOut = drift.update(1 / 60, 22, 1, false, false, false, 0, 0.0, false);
  assert.ok(kickOut.clutchKick > 0, 'drift clutch release at speed should trigger clutch kick');
  assert.ok(kickOut.driveForceN > normalOut.driveForceN, 'clutch kick should boost drive force briefly');
  assert.ok(kickOut.driveForceN <= normalOut.driveForceN * 1.16, 'clutch kick boost must stay subtle');

  // Handbrake release trigger.
  const driftHb = new Drivetrain(DRIFT_DEF);
  driftHb.reset(2);
  driftHb.rpm = rpmForSpeed(DRIFT_DEF, 2, 22);
  driftHb.update(1 / 60, 22, 1, false, false, false, 0, 0, true);
  const hbOut = driftHb.update(1 / 60, 22, 1, false, false, false, 0, 0, false);
  assert.ok(hbOut.clutchKick > 0, 'drift handbrake release at speed should trigger clutch kick');

  // Helper check: drift works at speed, rejected when stopped or on non-drift cars.
  const driftLow = new Drivetrain(DRIFT_DEF);
  driftLow.update(1 / 60, 2, 0.5, false, false, false);
  assert.equal(driftLow.triggerClutchKick(1), false);
  const gt3 = new Drivetrain(GT3_DEF);
  gt3.update(1 / 60, 22, 1, false, false, false, 0, 0.9, false);
  const gt3Out = gt3.update(1 / 60, 22, 1, false, false, false, 0, 0.0, false);
  assert.equal(gt3Out.clutchKick, 0);
  assert.equal(gt3.triggerClutchKick(1), false);
});

// ---------------------------------------------------------------------------
// 3. Tyre wet cooling & existing exact contracts
// ---------------------------------------------------------------------------

test('tyres: surfaceGrip, compoundProfile and tyreTempGripFactor contracts stay exact', () => {
  const dryKerb = surfaceGrip('kerb', 0);
  const wetKerb = surfaceGrip('kerb', 1);
  assert.equal(wetKerb, dryKerb * 0.5, 'fully wet kerb must be exactly 0.50x dry grip');

  for (const name of ['asphalt', 'pit', 'grass', 'gravel']) {
    const dry = surfaceGrip(name, 0);
    const wet = surfaceGrip(name, 1);
    assert.ok(Math.abs(wet - dry * 0.88) < 1e-12, `fully wet ${name} must be 0.88x dry grip`);
  }

  const slickM = compoundProfile('slickM');
  assert.equal(slickM.id, 'slickM');
  assert.equal(slickM.mu, TYRE_COMPOUNDS.slickM.muY);
  assert.equal(compoundProfile('unknown').id, 'default');
  assert.equal(tyreTempGripFactor(90, 'slickM'), 1);
  assert.ok(tyreTempGripFactor(20, 'slickM') < 1);
  assert.ok(tyreTempGripFactor(150, 'slickM') < 1);
});

test('tyres: wet surfaces cool tyres faster above 0.1 wetness with gentle overheat taper', () => {
  assert.equal(wetThermalCoolingFactor(0, 30), 1);
  assert.equal(wetThermalCoolingFactor(0.1, 30), 1);
  assert.ok(wetThermalCoolingFactor(0.6, 30) > 1);
  assert.ok(wetThermalCoolingFactor(1, 50) > wetThermalCoolingFactor(1, 10));
  assert.ok(Number.isFinite(wetThermalCoolingFactor(NaN, NaN)));

  const dry = new TyreState({ tempC: 110 });
  const damp = new TyreState({ tempC: 110 });
  const wet = new TyreState({ tempC: 110 });
  dry.update(10, 0.02, 0.01, 35, 'asphalt', 0);
  damp.update(10, 0.02, 0.01, 35, 'asphalt', 0.1);
  wet.update(10, 0.02, 0.01, 35, 'asphalt', 1.0);
  assert.equal(damp.tempC, dry.tempC, 'wetness <= 0.1 matches dry cooling');
  assert.ok(wet.tempC < dry.tempC - 5, `wet tyre (${wet.tempC.toFixed(1)}C) should cool faster than dry (${dry.tempC.toFixed(1)}C)`);

  // Gentle high-temp overheat taper: smooth drop past 105 C, matching anchors.
  assert.equal(tyreTempGrip(105), 1.0);
  assert.ok(tyreTempGrip(115) < 1.0 && tyreTempGrip(115) >= 0.96);
  assert.ok(tyreTempGrip(125) < tyreTempGrip(115));
  assert.equal(tyreTempGrip(140), 0.82);
  assert.equal(tyreTempGrip(220), 0.6);

  // Sustained extreme drift stays finite and overheated without runaway.
  const hot = new TyreState({ tempC: 140 });
  hot.update(60, 0.4, 0.5, 30, 'asphalt', 0);
  assert.ok(Number.isFinite(hot.tempC) && hot.tempC > 125 && hot.tempC < 155,
    `expected bounded overheat equilibrium, got ${hot.tempC.toFixed(1)}C`);
});

// ---------------------------------------------------------------------------
// 4. Smooth 3D ghost cubic Hermite / Catmull-Rom interpolation
// ---------------------------------------------------------------------------

test('ghost: cubic interpolation glides across 3D elevation curves with zero overshoot', () => {
  // Exact quadratic climb y = (t/1000)^2 + (t/1000) across [0, 2, 6, 12].
  const curve = recordGhost([
    { t: 0, x: 0, y: 0, z: 0, heading: 0, speedKmh: 72 },
    { t: 1000, x: 10, y: 2, z: -10, heading: 0, speedKmh: 72 },
    { t: 2000, x: 20, y: 6, z: -20, heading: 0, speedKmh: 72 },
    { t: 3000, x: 30, y: 12, z: -30, heading: 0, speedKmh: 72 },
  ], 3000);

  // Endpoint segments fall back cleanly to linear.
  const firstMid = curve.playback(500);
  assert.ok(Math.abs(firstMid.y - 1.0) < 1e-9, `start segment should be linear, got y=${firstMid.y}`);
  const lastMid = curve.playback(2500);
  assert.ok(Math.abs(lastMid.y - 9.0) < 1e-9, `end segment should be linear, got y=${lastMid.y}`);

  // Interior segment matches the smooth cubic curve (3.75 vs linear 4.0).
  const mid = curve.playback(1500);
  assert.ok(Math.abs(mid.x - 15) < 1e-9, `constant-rate x should stay exact, got ${mid.x}`);
  assert.ok(Math.abs(mid.z - -15) < 1e-9, `constant-rate z should stay exact, got ${mid.z}`);
  assert.ok(Math.abs(mid.y - 3.75) < 1e-6, `interior climb should follow parabola (3.75), got ${mid.y}`);

  // Serialization preserves y elevation across deserialize().
  const roundTrip = Ghost.deserialize(JSON.stringify(curve.serialize()));
  assert.ok(Math.abs(roundTrip.playback(1500).y - 3.75) < 1e-3);

  // Flat plateau has zero overshoot above 10 m.
  const plateau = recordGhost([
    { t: 0, x: 0, y: 0, z: 0, heading: 0, speedKmh: 72 },
    { t: 1000, x: 10, y: 10, z: -10, heading: 0, speedKmh: 72 },
    { t: 2000, x: 20, y: 10, z: -20, heading: 0, speedKmh: 72 },
    { t: 3000, x: 30, y: 0, z: -30, heading: 0, speedKmh: 72 },
  ], 3000);
  for (const ms of [1100, 1250, 1500, 1750, 1900]) {
    assert.equal(plateau.playback(ms).y, 10, `flat plateau must not overshoot at ${ms}ms`);
  }

  // Fewer than 4 frames falls back cleanly to linear.
  const three = recordGhost([
    { t: 0, x: 0, y: 0, z: 0, heading: 3.0, speedKmh: 72 },
    { t: 1000, x: 10, y: 2, z: -10, heading: -3.0, speedKmh: 72 },
    { t: 2000, x: 20, y: 10, z: -20, heading: -3.0, speedKmh: 72 },
  ], 2000);
  assert.ok(Math.abs(three.playback(500).y - 1.0) < 1e-9);
  assert.ok(Math.abs(three.playback(1500).y - 6.0) < 1e-9);
  // Heading takes the shortest arc across +PI / -PI (around +-PI, never 0).
  assert.ok(Math.abs(Math.abs(three.playback(500).heading) - Math.PI) < 0.01);

  // Large teleport inside recording falls back cleanly to linear.
  const teleport = recordGhost([
    { t: 0, x: 0, y: 0, z: 0, heading: 0, speedKmh: 72 },
    { t: 1000, x: 10, y: 5, z: -10, heading: 0, speedKmh: 72 },
    { t: 2000, x: 500, y: 45, z: -200, heading: 0, speedKmh: 72 },
    { t: 3000, x: 510, y: 46, z: -210, heading: 0, speedKmh: 72 },
  ], 3000);
  const jumpMid = teleport.playback(1500);
  assert.ok(Math.abs(jumpMid.x - 255) < 1e-9, `teleport x should lerp linearly, got ${jumpMid.x}`);
  assert.ok(Math.abs(jumpMid.y - 25) < 1e-9, `teleport y should lerp linearly, got ${jumpMid.y}`);
  assert.ok(Math.abs(jumpMid.z - -105) < 1e-9, `teleport z should lerp linearly, got ${jumpMid.z}`);
});
