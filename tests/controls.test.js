// Headless game-logic tests for the control path: keyboard -> Input.poll ->
// Vehicle.step. No browser, no Three.js. These pin the player-visible
// contract Cosmic reported broken 30 Dec 2026: W drives, S brakes AND
// reverses (auto gearbox), A/D steer the right way, E/Q shift, Space is
// the handbrake, and holding the brake on the grid must not engage reverse.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Input } from '../src/core/input.js';
import { Vehicle } from '../src/physics/vehicle.js';

const ROAD = {
  id: 'test-road', name: 'Test Road', brand: 'Test', class: 'road', year: 2024,
  powerHp: 420, torqueNm: 500, massKg: 1400, drivetrain: 'RWD',
  gears: [3.6, 2.4, 1.7, 1.3, 1.0, 0.8], finalDrive: 3.2,
  redlineRpm: 8000, idleRpm: 900, topSpeedKmh: 280, accel0_100: 4.5,
  tyreGrip: 1.05, downforce: 0.3, brakePower: 1.1,
  colors: ['#c00000'], desc: 'inline fixture',
};
const AUTO = { abs: true, tc: true, autoGear: true, stability: 0.5 };
const MANUAL = { abs: true, tc: true, autoGear: false, stability: 0.5 };
const SURF = { surface: 'asphalt', grip: 1, progress: 0, lateral: 0, heading: 0, curvature: 0, distance: 0, s: 0 };
const N = { throttle: 0, brake: 0, steer: 0, clutch: 0, handbrake: false, gearUp: false, gearDown: false, lookBack: false };

function drive(v, input, secs) {
  for (let t = 0; t < secs; t += 1 / 120) v.step(1 / 120, input, SURF);
  return v.state;
}
const key = (code, k) => ({ code, key: k ?? code.slice(-1).toLowerCase(), preventDefault() {}, target: null });
function holdPoll(inp, code, secs, speed = 0) {
  inp._keyDown(key(code));
  let out;
  for (let t = 0; t < secs; t += 1 / 60) out = inp.poll(1 / 60, speed);
  inp._keyUp(key(code));
  return out;
}

// ------------------------------------------------------------------ Input

test('Input: W/S/A/D ramp to full throttle/brake/steer with correct signs', () => {
  const inp = new Input({});
  assert.equal(holdPoll(inp, 'KeyW', 0.5).throttle, 1);
  assert.equal(holdPoll(inp, 'KeyS', 0.5).brake, 1);
  assert.equal(holdPoll(inp, 'KeyD', 0.5).steer, 1, 'D = steer right (+1)');
  assert.equal(holdPoll(inp, 'KeyA', 1).steer, -1, 'A = steer left (-1)');
});

test('Input: arrow keys work as fallback', () => {
  const inp = new Input({});
  assert.equal(holdPoll(inp, 'ArrowUp', 0.5).throttle, 1);
  assert.equal(holdPoll(inp, 'ArrowRight', 0.5).steer, 1);
});

test('Input: E/Q are one-frame gear edges, Space is held handbrake', () => {
  const inp = new Input({});
  inp._keyDown(key('KeyE'));
  assert.equal(inp.poll(1 / 60).gearUp, true);
  assert.equal(inp.poll(1 / 60).gearUp, false, 'edge must not repeat while held');
  inp._keyUp(key('KeyE'));
  inp._keyDown(key('Space', ' '));
  assert.equal(inp.poll(1 / 60).handbrake, true);
  assert.equal(inp.poll(1 / 60).handbrake, true, 'handbrake stays held');
  inp._keyUp(key('Space', ' '));
});

test('Input: last-press-wins steering (countersteer tap overrides)', () => {
  const inp = new Input({});
  inp._keyDown(key('KeyA'));
  for (let t = 0; t < 0.5; t += 1 / 60) inp.poll(1 / 60);
  inp._keyDown(key('KeyD')); // A still held
  let out;
  for (let t = 0; t < 0.5; t += 1 / 60) out = inp.poll(1 / 60);
  assert.ok(out.steer > 0.5, `countersteer should win, got ${out.steer}`);
});

test('Input: blur clears held keys (no stuck throttle)', () => {
  const inp = new Input({});
  inp._keyDown(key('KeyW'));
  for (let t = 0; t < 0.5; t += 1 / 60) inp.poll(1 / 60);
  inp._clearHeld();
  let out;
  for (let t = 0; t < 0.5; t += 1 / 60) out = inp.poll(1 / 60);
  assert.equal(out.throttle, 0);
});

// ---------------------------------------------------------------- Vehicle

test('Vehicle: full throttle accelerates and auto-shifts up', () => {
  const v = new Vehicle(ROAD, AUTO);
  const s = drive(v, { ...N, throttle: 1 }, 6);
  assert.ok(s.speedKmh > 100, `expected >100 km/h, got ${s.speedKmh}`);
  assert.ok(s.gear >= 2, `expected auto upshift, gear ${s.gear}`);
  assert.ok(s.z < -50, 'heading 0 drives towards -z');
});

test('Vehicle: brake stops the car from speed', () => {
  const v = new Vehicle(ROAD, AUTO);
  drive(v, { ...N, throttle: 1 }, 5);
  let minKmh = Infinity;
  for (let i = 0; i < 12; i++) {
    minKmh = Math.min(minKmh, drive(v, { ...N, brake: 1 }, 0.5).speedKmh);
  }
  assert.ok(minKmh < 5, `braking should stop the car, min ${minKmh} km/h`);
});

test('Vehicle: holding S at a standstill reverses (auto gearbox)', () => {
  const v = new Vehicle(ROAD, AUTO);
  const s = drive(v, { ...N, brake: 1 }, 4);
  assert.equal(s.gear, -1);
  assert.ok(s.z > 5, `S must drive the car backwards, z=${s.z.toFixed(1)}`);
  assert.ok(s.speedKmh > 5, `reverse speed should build, got ${s.speedKmh}`);
});

test('Vehicle: W stops reverse and drives forward again (auto gearbox)', () => {
  const v = new Vehicle(ROAD, AUTO);
  drive(v, { ...N, brake: 1 }, 3); // reversing
  const s = drive(v, { ...N, throttle: 1 }, 5);
  assert.ok(s.gear >= 1, `W should re-engage forward gear, gear ${s.gear}`);
  assert.ok(s.speedKmh > 30, `and drive forward, got ${s.speedKmh} km/h`);
});

test('Vehicle: steering right/left turns heading right/left symmetrically', () => {
  const mk = (steer) => {
    const v = new Vehicle(ROAD, AUTO);
    drive(v, { ...N, throttle: 0.7 }, 3);
    return drive(v, { ...N, throttle: 0.5, steer }, 3).heading;
  };
  const right = mk(0.5);
  const left = mk(-0.5);
  assert.ok(right > 0.3, `steer + should turn right, dHeading ${right}`);
  assert.ok(left < -0.3, `steer - should turn left, dHeading ${left}`);
  assert.ok(Math.abs(right + left) < 0.05, 'left/right should mirror');
});

test('Vehicle: manual gearbox shifts on gearUp edge and holds gear', () => {
  const v = new Vehicle(ROAD, MANUAL);
  drive(v, { ...N, throttle: 1 }, 3);
  const g0 = v.state.gear;
  v.step(1 / 120, { ...N, throttle: 1, gearUp: true }, SURF);
  const s = drive(v, { ...N, throttle: 1 }, 2);
  assert.equal(s.gear, g0 + 1, 'one edge = one upshift, no auto shift after');
});

test('Vehicle: handbrake slows the car hard', () => {
  const v = new Vehicle(ROAD, AUTO);
  drive(v, { ...N, throttle: 1 }, 5);
  const before = v.state.speedKmh;
  const s = drive(v, { ...N, handbrake: true }, 2);
  assert.ok(s.speedKmh < before - 25, `handbrake ${before.toFixed(0)} -> ${s.speedKmh.toFixed(0)}`);
});

test('Vehicle: grid hold (handbrake, no pedals) never engages reverse', () => {
  // Countdown holds the grid with the handbrake; the old brake=1 hold
  // engaged auto-reverse during the lights, so GO launched cars backwards.
  const v = new Vehicle(ROAD, AUTO);
  const s = drive(v, { ...N, handbrake: true }, 5);
  assert.equal(s.gear, 1);
  assert.ok(Math.abs(s.z) < 0.5 && Math.abs(s.x) < 0.5, 'car must stay on the grid');
  const go = drive(v, { ...N, throttle: 1 }, 3);
  assert.ok(go.z < -10 && go.speedKmh > 40, 'launch goes forwards');
});
