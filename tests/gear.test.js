// Regression tests for the round2 T10-A1 "gear stuck in 1st at 67 km/h"
// report (qa/reviewers/loading-countdown/REPORT.md iter3, iter3.log:
// gear=1, 67.3-68.7 km/h, 6254-6392 rpm, throttle=1, AI pulling away).
//
// Root cause (qa/round2/drive/REPORT-gear.md): the player car was in
// MANUAL gearbox mode. The default settings preset is AC "Racer"
// (src/core/settings.js: assists.autoGear=false) and the QA drive held
// only W, never the E upshift key, so the Abarth sat bouncing on the
// rev limiter in 1st (6500 rpm redline, 1st tops out ~69 km/h) exactly
// as a manual box should. AI cars are hardcoded autoGear:true
// (src/core/game.js), hence AI 87 -> 170 km/h while the player plateaued.
//
// These tests pin both halves of that diagnosis:
//   1. With autoGear ON, a full-throttle launch (incl. the countdown
//      handbrake/pin hold) shifts 1->2->3 at sane rpm and never sticks,
//      for the reported car and for the whole roster.
//   2. With autoGear OFF, the car holds 1st on the limiter (the exact
//      reported plateau) until a gearUp edge, then shifts and climbs.
// Manual-hold is also pinned by tests/controls.test.js and
// tests/physics.test.js; do not "fix" this by auto-shifting in manual.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CARS } from '../src/data/cars.js';
import { Vehicle } from '../src/physics/vehicle.js';

const SURF = {
  surface: 'asphalt', grip: 1, progress: 0, lateral: 0,
  heading: 0, curvature: 0, distance: 0, s: 0,
};
const AUTO = { abs: true, tc: true, autoGear: true, stability: 0.5 };
const MANUAL = { abs: true, tc: true, autoGear: false, stability: 0.5 };
const FULL = { throttle: 1, brake: 0, steer: 0, clutch: 0, handbrake: false, gearUp: false, gearDown: false };
const ABARTH = CARS.find((c) => c.id === 'abarth-500-assetto-corse');

// Full-throttle launch; returns the shift log [{from,to,t,kmh,preRpm}]
// (preRpm = displayed rpm on the step before the shift) plus end state.
function launch(car, assists, secs, dt = 1 / 120) {
  const v = new Vehicle(car, assists);
  v.reset(0, 0, 0);
  const shifts = [];
  let prev = v.state.gear;
  let maxRpm = 0;
  for (let t = 0; t < secs; t += dt) {
    const preRpm = v.state.rpm;
    const s = v.step(dt, FULL, SURF);
    maxRpm = Math.max(maxRpm, s.rpm);
    if (s.gear !== prev) {
      shifts.push({ from: prev, to: s.gear, t, kmh: s.speedKmh, preRpm });
      prev = s.gear;
    }
  }
  return { v, shifts, maxRpm };
}

test('gear: Abarth auto launch shifts 1->2->3 at sane rpm, never sticks', () => {
  assert.ok(ABARTH, 'reported car present in roster');
  const v = new Vehicle(ABARTH, AUTO);
  v.reset(0, 0, 0);
  // Countdown path from game.js: handbrake held + full throttle rev,
  // pose pinned each frame. Must not engage reverse or pre-shift.
  for (let t = 0; t < 5; t += 1 / 60) {
    v.step(1 / 60, { ...FULL, handbrake: true }, SURF);
    v.pinTo(0, 0, 0);
  }
  assert.equal(v.state.gear, 1, 'still in 1st at lights-out');
  assert.ok(v.state.speedKmh < 1, `pinned on grid, got ${v.state.speedKmh} km/h`);

  const shifts = [];
  let prev = 1;
  let maxRpm = 0;
  for (let t = 0; t < 8; t += 1 / 120) {
    const preRpm = v.state.rpm;
    const s = v.step(1 / 120, FULL, SURF);
    maxRpm = Math.max(maxRpm, s.rpm);
    if (s.gear !== prev) {
      shifts.push({ from: prev, to: s.gear, t, kmh: s.speedKmh, preRpm });
      prev = s.gear;
    }
  }
  // Measured 30 Dec 2026: 1->2 at t=3.92s, 67.8 km/h, pre-shift 6242 rpm
  // (0.960x redline); 2->3 at t=5.49s, 92.6 km/h, 6266 rpm (0.964x).
  assert.deepEqual(shifts.slice(0, 2).map((s) => [s.from, s.to]), [[1, 2], [2, 3]],
    `expected 1->2->3, shifts: ${JSON.stringify(shifts)}`);
  for (const s of shifts.slice(0, 2)) {
    const frac = s.preRpm / ABARTH.redlineRpm;
    assert.ok(frac > 0.88 && frac < 1.0,
      `${s.from}->${s.to} at ${s.preRpm.toFixed(0)} rpm (${frac.toFixed(3)}x redline), want sane full-throttle shift point`);
  }
  assert.ok(shifts[0].kmh > 60 && shifts[0].kmh < 75,
    `1->2 at ${shifts[0].kmh.toFixed(1)} km/h (reported stuck point was 67-69)`);
  assert.ok(shifts[1].t < 7, `2->3 by ${shifts[1].t.toFixed(2)}s`);
  assert.ok(maxRpm < ABARTH.redlineRpm * 1.02,
    `rpm peaked ${maxRpm.toFixed(0)}, no limiter bounce in auto`);
  assert.ok(v.state.gear >= 3 && v.state.speedKmh > 110,
    `after 8s gear=${v.state.gear} ${v.state.speedKmh.toFixed(0)} km/h — not stuck`);
});

test('gear: every roster car auto-shifts 1->2->3 on a full-throttle launch', () => {
  for (const car of CARS) {
    const { shifts } = launch(car, AUTO, 12, 1 / 60);
    const seq = shifts.slice(0, 2).map((s) => [s.from, s.to]);
    assert.deepEqual(seq, [[1, 2], [2, 3]],
      `${car.id}: expected 1->2->3 within 12s, shifts: ${JSON.stringify(shifts)}`);
    for (const s of shifts.slice(0, 2)) {
      const frac = s.preRpm / car.redlineRpm;
      assert.ok(frac > 0.85 && frac < 1.02,
        `${car.id} ${s.from}->${s.to} at ${frac.toFixed(3)}x redline`);
    }
  }
});

test('gear: manual Abarth holds 1st on the limiter (reported plateau) until gearUp', () => {
  // This is the iter3 browser probe, reproduced: gear=1, ~67-69 km/h,
  // rpm bouncing ~6200-6500 at full throttle. Correct manual behaviour;
  // the fix is enabling autoGear / pressing E, not auto-shifting here.
  const { v, shifts } = launch(ABARTH, MANUAL, 9);
  assert.deepEqual(shifts, [], 'manual box must not shift by itself');
  assert.equal(v.state.gear, 1);
  assert.ok(v.state.speedKmh > 62 && v.state.speedKmh < 74,
    `limiter plateau ${v.state.speedKmh.toFixed(1)} km/h (probe: 67.3-68.7)`);
  assert.ok(v.state.rpm > ABARTH.redlineRpm * 0.9,
    `bouncing near redline, rpm=${v.state.rpm.toFixed(0)}`);

  // One E press (gearUp edge) releases it: 2nd, then speed climbs away.
  v.step(1 / 120, { ...FULL, gearUp: true }, SURF);
  assert.equal(v.state.gear, 2, 'gearUp edge shifts 1->2');
  for (let t = 0; t < 3; t += 1 / 120) v.step(1 / 120, FULL, SURF);
  assert.ok(v.state.speedKmh > 85,
    `climbs in 2nd, ${v.state.speedKmh.toFixed(0)} km/h after 3s`);
});
