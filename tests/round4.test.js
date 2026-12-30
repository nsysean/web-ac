// Round-4 unit tests (pure Node: no DOM, no Three.js).
// Covers assists modes, physics assist multipliers, tyre helpers, camera
// effects config, SFX skid onset, audio bus volumes and replay transport.
import test from 'node:test';
import assert from 'node:assert/strict';

import { Vehicle, factoryAssistsForCar } from '../src/physics/vehicle.js';
import { CARS } from '../src/data/cars.js';
import {
  compoundProfile, tyreTempGripFactor, surfaceGrip, TYRE_COMPOUNDS,
} from '../src/physics/tyres.js';
import { CameraEffects } from '../src/core/cameraEffects.js';
import { Sfx } from '../src/audio/sfx.js';
import {
  DEFAULT_VOLUMES,
  setMasterVolume, setMusicVolume, setSfxVolume, setEngineVolume,
  setAmbientVolume, setTyreVolume, setWindVolume, setUiVolume,
} from '../src/audio/audioContext.js';
import { ReplayRecorder, ReplayPlayer } from '../src/race/replay.js';

const carById = (id) => {
  const def = CARS.find((c) => c.id === id);
  assert.ok(def, `car ${id} should exist in CARS`);
  return def;
};

const ASPHALT = Object.freeze({
  surface: 'asphalt', grip: 1, progress: 0, lateral: 0,
  heading: null, y: 0, grade: 0,
});

function makeVehicle(id, assists) {
  return new Vehicle(carById(id), {
    autoGear: true, abs: false, tc: false, stability: 0,
    ...assists,
  });
}

function drive(vehicle, steps, input, dt = 1 / 60, surface = ASPHALT) {
  for (let i = 0; i < steps; i++) {
    vehicle.step(dt, { throttle: 0, brake: 0, steer: 0, ...input }, surface);
  }
  return vehicle.state;
}

// ---------------------------------------------------------------------------
// Tri-state factory ABS / TC
// ---------------------------------------------------------------------------

test('factoryAssistsForCar: class-based factory defaults per marque', () => {
  const expected = {
    'bmw-z4-gt3': { abs: true, tc: true },       // GT3: both on
    'bmw-m3-e92': { abs: true, tc: true },       // modern road: both on
    'ferrari-312t': { abs: false, tc: false },   // classic: neither
    'ferrari-sf15-t': { abs: false, tc: false }, // formula: neither
    'bmw-m3-e30-drift': { abs: false, tc: false }, // drift: neither
    'audi-sport-quattro': { abs: true, tc: false }, // 1984 road: ABS only
  };
  for (const [id, want] of Object.entries(expected)) {
    const def = carById(id);
    const factory = factoryAssistsForCar(def);
    assert.deepEqual(factory, want, `${id} factoryAssistsForCar`);
    const v = new Vehicle(def, { absMode: 'factory', tcMode: 'factory' });
    assert.equal(v.assists.abs, want.abs, `${id} factory abs`);
    assert.equal(v.assists.tc, want.tc, `${id} factory tc`);
    assert.equal(v.assists.absMode, 'factory');
    assert.equal(v.assists.tcMode, 'factory');
    assert.equal(v.state.absMode, 'factory');
    assert.equal(v.state.tcMode, 'factory');
  }
});

test('absMode / tcMode: on forces on, off forces off', () => {
  for (const id of ['ferrari-312t', 'ferrari-sf15-t', 'bmw-m3-e30-drift', 'audi-sport-quattro']) {
    const v = new Vehicle(carById(id), { absMode: 'on', tcMode: 'on' });
    assert.equal(v.assists.abs, true, `${id} abs on`);
    assert.equal(v.assists.tc, true, `${id} tc on`);
  }
  const gt3Off = new Vehicle(carById('bmw-z4-gt3'), { absMode: 'off', tcMode: 'off' });
  assert.equal(gt3Off.assists.abs, false);
  assert.equal(gt3Off.assists.tc, false);
  assert.equal(gt3Off.assists.absMode, 'off');
  assert.equal(gt3Off.assists.tcMode, 'off');

  // Mixed: factory TC but ABS off on a modern road car.
  const mixed = new Vehicle(carById('bmw-m3-e92'), { absMode: 'off', tcMode: 'factory' });
  assert.equal(mixed.assists.abs, false);
  assert.equal(mixed.assists.tc, true);
});

test('legacy boolean-only assists are respected verbatim', () => {
  // The 312T has no factory ABS/TC, so explicit booleans must win.
  const legacy = new Vehicle(carById('ferrari-312t'), { abs: true, tc: false });
  assert.equal(legacy.assists.abs, true);
  assert.equal(legacy.assists.tc, false);
  const legacy2 = new Vehicle(carById('bmw-z4-gt3'), { abs: false, tc: true });
  assert.equal(legacy2.assists.abs, false);
  assert.equal(legacy2.assists.tc, true);
  // Partial legacy object keeps the remaining defaults.
  const partial = new Vehicle(carById('bmw-z4-gt3'), { tc: false });
  assert.equal(partial.assists.abs, true);
  assert.equal(partial.assists.tc, false);
});

// ---------------------------------------------------------------------------
// Vehicle assist multipliers
// ---------------------------------------------------------------------------

test('fuelConsumption: false keeps fuel constant; fuelMultiplier 2 burns faster than 1', () => {
  const off = makeVehicle('bmw-m3-e92', { fuelConsumption: false });
  drive(off, 300, { throttle: 1 });
  assert.equal(off.state.fuel, 1, 'fuel must stay full with consumption disabled');

  const normal = makeVehicle('bmw-m3-e92', { fuelConsumption: true, fuelMultiplier: 1 });
  const fast = makeVehicle('bmw-m3-e92', { fuelConsumption: true, fuelMultiplier: 2 });
  drive(normal, 300, { throttle: 1 });
  drive(fast, 300, { throttle: 1 });
  const burnNormal = 1 - normal.state.fuel;
  const burnFast = 1 - fast.state.fuel;
  assert.ok(burnNormal > 0, 'fuel should be consumed with consumption enabled');
  assert.ok(burnFast > burnNormal, 'fuelMultiplier 2 must burn more than 1');
  const ratio = burnFast / burnNormal;
  assert.ok(ratio > 1.7 && ratio < 2.3, `expected ~2x burn, got ${ratio}`);
});

test('damage assist multiplier scales addDamage: 0 blocks, 0.5 halves, 1 full', () => {
  const none = makeVehicle('bmw-m3-e92', { damage: 0 });
  assert.equal(none.addDamage(0.3), 0);
  assert.equal(none.state.damage, 0);

  const half = makeVehicle('bmw-m3-e92', { damage: 0.5 });
  assert.ok(Math.abs(half.addDamage(0.3) - 0.15) < 1e-12);
  assert.ok(Math.abs(half.state.damage - 0.15) < 1e-12);

  const full = makeVehicle('bmw-m3-e92', { damage: 1 });
  assert.ok(Math.abs(full.addDamage(0.3) - 0.3) < 1e-12);
  assert.ok(Math.abs(full.state.damage - 0.3) < 1e-12);
});

test('tyreWear: 0 keeps tyreWear at 0 while sliding; enabled wear accumulates', () => {
  const run = (assists) => {
    const v = makeVehicle('bmw-m3-e92', assists);
    drive(v, 120, { throttle: 1 });
    drive(v, 120, { throttle: 1, steer: 1, handbrake: true });
    drive(v, 120, { throttle: 1, steer: 1 });
    return v.state;
  };
  const zero = run({ tyreWear: 0 });
  assert.equal(zero.tyreWear, 0, 'tyreWear 0 must keep wear at zero');
  const control = run({ tyreWear: 1 });
  assert.ok(control.tyreWear > 0, 'control run should accumulate wear while sliding');
});

test('tyreBlankets: false starts cold (~30 C) vs true warm (~92 C)', () => {
  const cold = makeVehicle('bmw-m3-e92', { tyreBlankets: false });
  const warm = makeVehicle('bmw-m3-e92', { tyreBlankets: true });
  assert.ok(Math.abs(cold.state.tyreTemp - 30) <= 2, `cold start ${cold.state.tyreTemp}`);
  assert.ok(Math.abs(warm.state.tyreTemp - 92) <= 2, `warm start ${warm.state.tyreTemp}`);
  assert.ok(warm.state.tyreTemp - cold.state.tyreTemp > 50);
});

// ---------------------------------------------------------------------------
// tyres.js helpers
// ---------------------------------------------------------------------------

test('compoundProfile resolves setup keys and labels, unknown falls back safely', () => {
  assert.equal(compoundProfile('street').id, 'street');
  assert.equal(compoundProfile('semi').id, 'semi');
  assert.equal(compoundProfile('slickM').id, 'slickM');
  assert.equal(compoundProfile('slickS').id, 'slickS');
  assert.equal(compoundProfile('slickH').id, 'slickH');
  assert.equal(compoundProfile('formula').id, 'formula');
  assert.equal(compoundProfile('wet').id, 'wet');
  // Display labels.
  assert.equal(compoundProfile('slick medium').id, 'slickM');
  assert.equal(compoundProfile('slick soft').id, 'slickS');
  assert.equal(compoundProfile('slick hard').id, 'slickH');
  // Case-insensitive and optional tyre code suffix.
  assert.equal(compoundProfile('SLICKM').id, 'slickM');
  assert.equal(compoundProfile('slickS (S)').id, 'slickS');
  assert.equal(compoundProfile('semi (M)').id, 'semi');
  // Profile fields agree with TYRE_COMPOUNDS.
  const prof = compoundProfile('slickM');
  assert.equal(prof.mu, TYRE_COMPOUNDS.slickM.muY);
  assert.equal(prof.optTempMin, TYRE_COMPOUNDS.slickM.tLo);
  assert.equal(prof.optTempMax, TYRE_COMPOUNDS.slickM.tHi);
  assert.ok(prof.wearMult > 0 && prof.wetMult > 0);
  // Unknown / missing fall back to the default profile without throwing.
  for (const bad of ['does-not-exist', '', null, undefined, 42, {}]) {
    const p = compoundProfile(bad);
    assert.equal(p.id, 'default');
    assert.ok(p.optTempMin < p.optTempMax);
    assert.equal(p.mu, 1);
  }
});

test('tyreTempGripFactor is 1.0 in the optimal band and < 1.0 when very cold', () => {
  for (const [id, c] of Object.entries(TYRE_COMPOUNDS)) {
    const profile = compoundProfile(id);
    const mid = (c.tLo + c.tHi) / 2;
    assert.equal(tyreTempGripFactor(mid, id), 1, `${id} mid-band grip factor`);
    assert.equal(tyreTempGripFactor(c.tLo, id), 1, `${id} at tLo`);
    assert.equal(tyreTempGripFactor(c.tHi, id), 1, `${id} at tHi`);
    assert.ok(tyreTempGripFactor(-20, id) < 1, `${id} very cold grip factor`);
    assert.ok(tyreTempGripFactor(-20, id) >= 0.7, `${id} cold floor`);
    assert.equal(profile.optTempMin, c.tLo);
  }
  assert.ok(tyreTempGripFactor(0, 'slickM') < 1);
  assert.ok(tyreTempGripFactor(20, 'slickM') < 1);
  assert.ok(tyreTempGripFactor(5, 'street') < 1);
  // Overheated tyres also lose grip.
  assert.ok(tyreTempGripFactor(180, 'slickM') < 1);
  // Non-finite temperature is treated as ambient and stays finite.
  assert.ok(Number.isFinite(tyreTempGripFactor(NaN, 'slickM')));
});

test('surfaceGrip: wet kerb is less grippy than dry kerb', () => {
  const dry = surfaceGrip('kerb', 0);
  const wet = surfaceGrip('kerb', 1.0);
  assert.ok(Number.isFinite(dry) && Number.isFinite(wet));
  assert.ok(wet < dry, `wet kerb ${wet} should be < dry kerb ${dry}`);
  assert.ok(surfaceGrip('asphalt', 0) > surfaceGrip('grass', 0));
  // Clamping: out-of-range wetness stays within dry..saturated bounds.
  assert.equal(surfaceGrip('kerb', -1), dry);
  assert.equal(surfaceGrip('kerb', 2), wet);
});

// ---------------------------------------------------------------------------
// CameraEffects.applyConfig
// ---------------------------------------------------------------------------

function settle(fx, steps, speedKmh, gLat, gLong, surface = 'asphalt') {
  let out = null;
  for (let i = 0; i < steps; i++) {
    out = fx.update(1 / 60, speedKmh, gLat, gLong, surface);
  }
  return out;
}

test('CameraEffects.applyConfig scales outputs and is chainable', () => {
  const fx = new CameraEffects();
  const returned = fx.applyConfig({ gLatScale: 2, gVertScale: 2, gLongScale: 2, vibrationScale: 2 });
  assert.equal(returned, fx);
  assert.equal(fx.gLatScale, 2);
  assert.equal(fx.gVertScale, 2);
  assert.equal(fx.gLongScale, 2);
  assert.equal(fx.vibrationScale, 2);

  // gLatScale doubles the lateral-G roll and shift.
  const lat1 = new CameraEffects({ vibrationScale: 0, rumbleScale: 0 });
  const lat2 = new CameraEffects({ vibrationScale: 0, rumbleScale: 0 })
    .applyConfig({ gLatScale: 2 });
  const a1 = settle(lat1, 150, 0, 1.5, 0);
  const a2 = settle(lat2, 150, 0, 1.5, 0);
  assert.ok(Math.abs(a1.shakeRoll) > 1e-4);
  assert.ok(Math.abs(a2.shakeRoll - a1.shakeRoll * 2) < 1e-9);
  assert.ok(Math.abs(a2.shakeX - a1.shakeX * 2) < 1e-9);

  // gLongScale doubles the longitudinal seat dip (shakeY) at zero speed.
  const long1 = new CameraEffects({ vibrationScale: 0, rumbleScale: 0 });
  const long2 = new CameraEffects({ vibrationScale: 0, rumbleScale: 0 })
    .applyConfig({ gLongScale: 2 });
  const b1 = settle(long1, 150, 0, 0, 1.5);
  const b2 = settle(long2, 150, 0, 0, 1.5);
  assert.ok(Math.abs(b1.shakeY) > 1e-5);
  assert.ok(Math.abs(b2.shakeY - b1.shakeY * 2) < 1e-9);

  // vibrationScale scales the speed-vibration term.
  const vib1 = new CameraEffects();
  const vib2 = new CameraEffects().applyConfig({ vibrationScale: 2 });
  const c1 = settle(vib1, 90, 300, 0, 0);
  const c2 = settle(vib2, 90, 300, 0, 0);
  assert.ok(Math.abs(c1.shakeY) > 1e-5);
  assert.ok(Math.abs(c2.shakeY - c1.shakeY * 2) < 1e-9);

  // gVertScale scales vertical rumble (and not lateral rumble).
  const vert0 = new CameraEffects({ vibrationScale: 0 }).applyConfig({ gVertScale: 0 });
  const vert1 = new CameraEffects({ vibrationScale: 0 });
  settle(vert1, 120, 180, 0, 0, 'gravel');
  settle(vert0, 120, 180, 0, 0, 'gravel');
  const d1 = settle(vert1, 30, 180, 0, 0, 'gravel');
  const d0 = settle(vert0, 30, 180, 0, 0, 'gravel');
  assert.ok(Math.abs(d1.shakeY) > 1e-5, 'gravel rumble should move shakeY');
  assert.ok(Math.abs(d0.shakeY) < 1e-12, 'gVertScale 0 should zero vertical rumble');
});

test('CameraEffects.applyConfig rejects NaN / bad input and clamps ranges', () => {
  const fx = new CameraEffects();
  fx.applyConfig({ gLatScale: 1.5, gVertScale: 1.25, gLongScale: 0.75, vibrationScale: 2 });
  // Non-finite and non-numeric values must leave settings untouched.
  assert.doesNotThrow(() => {
    fx.applyConfig({ gLatScale: NaN, gVertScale: Infinity, gLongScale: -Infinity, vibrationScale: 'abc' });
  });
  assert.equal(fx.gLatScale, 1.5);
  assert.equal(fx.gVertScale, 1.25);
  assert.equal(fx.gLongScale, 0.75);
  assert.equal(fx.vibrationScale, 2);
  // Undefined / null / boolean / non-object calls are ignored safely.
  assert.doesNotThrow(() => {
    fx.applyConfig({ gLatScale: undefined, gVertScale: null, gLongScale: true, vibrationScale: false });
    fx.applyConfig(null);
    fx.applyConfig(undefined);
    fx.applyConfig('nope');
  });
  assert.equal(fx.gLatScale, 1.5);
  assert.equal(fx.gVertScale, 1.25);
  assert.equal(fx.gLongScale, 0.75);
  assert.equal(fx.vibrationScale, 2);
  // Out-of-range finite numbers clamp to documented bounds.
  fx.applyConfig({ gLatScale: 99, gVertScale: -5, gLongScale: 4, vibrationScale: 10 });
  assert.equal(fx.gLatScale, 3);
  assert.equal(fx.gVertScale, 0);
  assert.equal(fx.gLongScale, 3);
  assert.equal(fx.vibrationScale, 3);
  // Outputs stay finite after bad config + updates.
  fx.applyConfig({ gLatScale: NaN, gVertScale: NaN, vibrationScale: NaN });
  const out = settle(fx, 30, 200, 1, 1, 'kerb');
  for (const v of Object.values(out)) assert.ok(Number.isFinite(v));
});

// ---------------------------------------------------------------------------
// Sfx.setTyreSkidOnset
// ---------------------------------------------------------------------------

test('Sfx.setTyreSkidOnset clamps to [50, 200], ignores NaN and is a Node-safe no-op', () => {
  const sfx = new Sfx();
  assert.equal(typeof sfx.setTyreSkidOnset, 'function');
  assert.equal(sfx.setTyreSkidOnset(10), 50);
  assert.equal(sfx.setTyreSkidOnset(-100), 50);
  assert.equal(sfx.setTyreSkidOnset(0), 50);
  assert.equal(sfx.setTyreSkidOnset(999), 200);
  assert.equal(sfx.setTyreSkidOnset(120), 120);
  assert.equal(sfx.tyreSkidOnset, 120);
  // NaN / non-numeric inputs are ignored, keeping the previous value.
  assert.equal(sfx.setTyreSkidOnset(NaN), 120);
  assert.equal(sfx.setTyreSkidOnset('abc'), 120);
  assert.equal(sfx.setTyreSkidOnset(undefined), 120);
  assert.equal(sfx.setTyreSkidOnset(Infinity), 120);
  assert.equal(sfx.tyreSkidOnset, 120);
  // Numeric strings clamp like numbers.
  assert.equal(sfx.setTyreSkidOnset('150'), 150);

  // No AudioContext in Node: lifecycle and update calls must never throw.
  const fresh = new Sfx();
  assert.doesNotThrow(() => {
    fresh.start();
    fresh.setTyreSkidOnset(80);
    fresh.update({
      speedKmh: 90, slipAngleF: 0.12, slipAngleR: 0.15, slipRatio: 0.3,
      throttle: 1, brake: 0, handbrake: false, gear: 3, rpm: 5200,
      gLat: 0.8, gLong: 0.2, surface: 'asphalt',
    }, 'asphalt', 1 / 60);
    fresh.setVolume(0.5);
    fresh.click();
    fresh.stop();
  });
  assert.equal(fresh.tyreSkidOnset, 80);
});

// ---------------------------------------------------------------------------
// audioContext unity defaults + bus setter clamping
// ---------------------------------------------------------------------------

test('DEFAULT_VOLUMES are all unity (1) for the 8 buses', () => {
  assert.deepEqual({ ...DEFAULT_VOLUMES }, {
    master: 1, music: 1, sfx: 1, engine: 1, ambient: 1, tyre: 1, wind: 1, ui: 1,
  });
  for (const [bus, value] of Object.entries(DEFAULT_VOLUMES)) {
    assert.equal(value, 1, `${bus} default volume`);
  }
});

test('all 8 audio bus setters clamp to [0, 1] and never throw in Node', () => {
  const setters = [
    ['master', setMasterVolume],
    ['music', setMusicVolume],
    ['sfx', setSfxVolume],
    ['engine', setEngineVolume],
    ['ambient', setAmbientVolume],
    ['tyre', setTyreVolume],
    ['wind', setWindVolume],
    ['ui', setUiVolume],
  ];
  assert.equal(setters.length, 8);
  for (const [name, set] of setters) {
    assert.equal(typeof set, 'function', `${name} setter exists`);
    assert.doesNotThrow(() => {
      assert.equal(set(-2), 0, `${name} clamps negative to 0`);
      assert.equal(set(0), 0, `${name} accepts 0`);
      assert.equal(set(5), 1, `${name} clamps high to 1`);
      assert.equal(set(0.42), 0.42, `${name} keeps in-range value`);
      assert.equal(set(NaN), 0.42, `${name} ignores NaN`);
      assert.equal(set(Infinity), 0.42, `${name} ignores Infinity`);
      assert.equal(set('0.3'), 0.3, `${name} parses numeric strings`);
      assert.equal(set(1), 1, `${name} returns to unity`);
    });
  }
});

// ---------------------------------------------------------------------------
// ReplayRecorder / ReplayPlayer
// ---------------------------------------------------------------------------

function replayState(over = {}) {
  return {
    x: 0, y: 0, z: 0, heading: 0, speedKmh: 100, gear: 3, rpm: 5000,
    steeringAngle: 0, throttle: 1, brake: 0, ...over,
  };
}

function recordReplay({ seconds = 10, yRate = 0, markers = [] } = {}) {
  const rec = new ReplayRecorder({ sampleHz: 20 });
  rec.start();
  const frames = Math.round(seconds * 20);
  for (let i = 0; i <= frames; i++) {
    const t = i / 20;
    rec.record(t, [replayState({
      x: t * 10, y: 10 + yRate * t, z: -t * 5, heading: t * 0.05,
    })]);
  }
  for (const t of markers) rec.markLap(t, 0);
  return rec.stop();
}

test('ReplayRecorder emits compact frames with lap markers and duration', () => {
  const data = recordReplay({ seconds: 10, markers: [3, 6, 9] });
  assert.equal(data.duration, 10);
  assert.equal(data.carCount, 1);
  assert.equal(data.frames.length, 201);
  assert.deepEqual(data.frames[0], {
    t: 0,
    cars: [[0, 0, 0, 100, 3, 5000, 0, 1, 0, 10]],
  });
  assert.equal(data.frames[data.frames.length - 1].t, 10);
  assert.deepEqual(data.markers.map((m) => m.t), [3, 6, 9]);
  assert.deepEqual(data.markers.map((m) => m.type), ['lap', 'lap', 'lap']);
});

test('ReplayPlayer supports 0.1x slow motion, 5x fast-forward and clamping', () => {
  const data = recordReplay({ seconds: 10 });
  const player = new ReplayPlayer(data);
  assert.equal(player.duration, 10);

  // 0.1x floor.
  player.seek(1);
  assert.equal(player.setSpeed(0.1), 0.1);
  player.play();
  const slow = player.update(1.0);
  assert.ok(Math.abs(slow.t - 1.1) < 1e-9, `0.1x advanced to ${slow.t}`);

  // 5x ceiling.
  player.seek(1);
  assert.equal(player.setSpeed(5), 5);
  player.play();
  const fast = player.update(0.1);
  assert.ok(Math.abs(fast.t - 1.5) < 1e-9, `5x advanced to ${fast.t}`);

  // Out-of-range magnitudes clamp to 0.1..5; zero / NaN are ignored.
  assert.equal(player.setSpeed(0.01), 0.1);
  assert.equal(player.setSpeed(50), 5);
  assert.equal(player.setSpeed(0), 5);
  assert.equal(player.setSpeed(NaN), 5);
  assert.equal(player.setSpeed(-0.01), -0.1);
  assert.equal(player.setSpeed(-50), -5);
  assert.equal(player.speed, -5);
});

test('ReplayPlayer negative speed rewinds and stops at the start', () => {
  const data = recordReplay({ seconds: 10 });
  const ended = [];
  const player = new ReplayPlayer(data, { onEnded: (dir) => ended.push(dir) });

  player.seek(5);
  assert.equal(player.setSpeed(-1), -1);
  player.play();
  const mid = player.update(0.5);
  assert.ok(Math.abs(mid.t - 4.5) < 1e-9, `rewind moved to ${mid.t}`);
  assert.equal(mid.playing, true);
  assert.equal(mid.speed, -1);

  // Player.rewind() cycles -2x -> -5x -> 1x and starts playback.
  player.setSpeed(1);
  assert.equal(player.rewind(), -2);
  assert.equal(player.playing, true);
  assert.equal(player.rewind(), -5);
  assert.equal(player.rewind(), 1);
  player.pause();

  // Rewinding to time 0 pauses and fires onEnded(-1) once.
  player.seek(0.2);
  player.setSpeed(-1);
  player.play();
  const hitStart = player.update(0.5);
  assert.equal(hitStart.t, 0);
  assert.equal(hitStart.playing, false);
  assert.deepEqual(ended, [-1]);
  player.update(0.5);
  assert.deepEqual(ended, [-1], 'onEnded fires only once');
});

test('ReplayPlayer seekNextLap / seekPrevLap use 2 s lead-in and preserve play state', () => {
  const data = recordReplay({ seconds: 10, markers: [3, 6, 9] });
  const player = new ReplayPlayer(data);
  assert.deepEqual(player.lapTimes, [3, 6, 9]);

  player.seek(0);
  player.play();
  assert.ok(Math.abs(player.seekNextLap() - 1) < 1e-9, 'next lap 3 - 2 s lead');
  assert.equal(player.playing, true, 'lap jump keeps playing');
  assert.ok(Math.abs(player.seekNextLap() - 4) < 1e-9, 'next lap 6 - 2 s lead');
  assert.ok(Math.abs(player.seekNextLap() - 7) < 1e-9, 'next lap 9 - 2 s lead');
  assert.ok(Math.abs(player.seekNextLap() - 10) < 1e-9, 'no next lap -> duration');
  assert.equal(player.playing, false, 'landing on the end pauses');

  // Prev from mid-lap restarts that lap's lead-in, then earlier laps, then 0.
  player.seek(7);
  assert.ok(Math.abs(player.seekPrevLap() - 4) < 1e-9);
  assert.ok(Math.abs(player.seekPrevLap() - 1) < 1e-9);
  assert.ok(Math.abs(player.seekPrevLap() - 0) < 1e-9);
  assert.ok(Math.abs(player.seekPrevLap() - 0) < 1e-9, 'no prev lap clamps at 0');

  // Custom lead time.
  player.seek(0);
  assert.ok(Math.abs(player.seekNextLap(1) - 2) < 1e-9);
  player.seek(7);
  assert.ok(Math.abs(player.seekPrevLap(1) - 5) < 1e-9);
});

test('Replay JSON round-trip preserves 3D y elevation (and legacy 9-field loads as y=0)', () => {
  const data = recordReplay({ seconds: 4, yRate: 2 });
  const parsed = JSON.parse(JSON.stringify(data));
  assert.equal(parsed.frames.length, 81);
  // Recorded car arrays keep the 10th elevation slot.
  assert.equal(parsed.frames[0].cars[0].length, 10);
  assert.equal(parsed.frames[0].cars[0][9], 10);
  assert.equal(parsed.frames[20].cars[0][9], 12); // t = 1.0 s

  const player = new ReplayPlayer(parsed);
  const atOne = player.sample(1);
  assert.equal(atOne.length, 1);
  assert.ok(Math.abs(atOne[0].y - 12) < 1e-3, `sampled y ${atOne[0].y}`);
  const atHalf = player.sample(0.5);
  assert.ok(Math.abs(atHalf[0].y - 11) < 1e-3, `interpolated y ${atHalf[0].y}`);
  player.seek(1.5);
  const stepped = player.update(0);
  assert.ok(Math.abs(stepped.states[0].y - 13) < 1e-3, `update y ${stepped.states[0].y}`);

  // Legacy 9-field frames still load and default elevation to 0.
  const legacy = new ReplayPlayer({
    frames: [
      { t: 0, cars: [[0, 0, 0, 80, 3, 4000, 0, 1, 0]] },
      { t: 1, cars: [[10, 0, 0, 80, 3, 4000, 0, 1, 0]] },
    ],
  });
  assert.equal(legacy.duration, 1);
  const legacyState = legacy.sample(0.5)[0];
  assert.equal(legacyState.y, 0);
  assert.ok(Math.abs(legacyState.x - 5) < 0.25);
});
