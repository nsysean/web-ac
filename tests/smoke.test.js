// tests/smoke.test.js — WEB-AC integration smoke gate (Team B10).
//
// Headless, node:test + assert only. Imports ONLY pure modules (no three.js,
// nothing that imports three.js): data, physics, race, settings, utils.
//
// This is the coordinator's key gate, so tolerances are deliberately generous:
// bands and floors, not exact values. Teammate tuning (grip, AI pace, gearing
// tweaks, countdown length, lap-time units) should not flake these tests —
// but a car that cannot drive, an AI that leaves the circuit, NaNs, broken
// data, or a director that never finishes a race must fail loudly, with the
// measured numbers in the assertion message.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CARS, carById } from '../src/data/cars.js';
import { TRACKS, trackById } from '../src/data/tracks.js';
import { Vehicle } from '../src/physics/vehicle.js';
import { AIController } from '../src/race/ai.js';
import { RaceDirector } from '../src/race/director.js';
import { LapTimer } from '../src/race/timing.js';
import {
  DEFAULT_SETTINGS,
  validateSettings,
  loadSettings,
  saveSettings,
  resetSettings,
} from '../src/core/settings.js';
import { formatTime, angleWrap, angleDelta, clamp, lerp } from '../src/core/utils.js';

// ------------------------------------------------------------------ helpers

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** First finite numeric field among `keys` on `obj`, else null. */
function pickNum(obj, keys) {
  if (!obj || typeof obj !== 'object') return null;
  for (const k of keys) if (finite(obj[k])) return obj[k];
  return null;
}

function assertInBand(value, lo, hi, label) {
  assert.ok(finite(value), `${label}: expected a finite number, got ${value}`);
  assert.ok(value >= lo && value <= hi,
    `${label}: ${value} outside generous band [${lo}, ${hi}]`);
}

// ------------------------------------------------------------- circle fixture
// A simple circular circuit used for the headless drive and the director /
// timing integration. Conventions per CONTRACT.md + game.js: heading 0 faces
// -Z, forward = (sin h, -cos h), steer + = right, heading grows turning
// right, surface lateral + = right of travel.
//
// Param a (0..2PI): pos = (R sin a, -R cos a), tangent = (cos a, sin a),
// heading = PI/2 + a (constant right turn), progress = a / 2PI.
// The right-hand side of travel points toward the circle centre, so
// lateral = R - radialDistance.

const CIRCLE_R = 450; // metres; circumference ~2.83 km
const CIRCLE_LENGTH_M = 2 * Math.PI * CIRCLE_R;
const CIRCLE_WIDTH = 14;

function circlePoint(progress, lateral = 0) {
  const a = progress * Math.PI * 2;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  // Centreline point plus right-vector offset (right = (-sin a, cos a)).
  return {
    x: CIRCLE_R * sin - sin * lateral,
    z: -CIRCLE_R * cos + cos * lateral,
    heading: angleWrap(Math.PI / 2 + a),
    progress: ((progress % 1) + 1) % 1,
  };
}

function circleSampleSurface(x, z) {
  const radial = Math.hypot(x, z);
  const lateral = CIRCLE_R - radial; // + = right (toward centre)
  const absLat = Math.abs(lateral);
  const a = Math.atan2(x, -z); // inverse of the parametrisation above
  const progress = ((a / (Math.PI * 2)) % 1 + 1) % 1;
  let surface = 'grass';
  let grip = 0.55;
  if (absLat <= CIRCLE_WIDTH / 2 + 5) { surface = 'asphalt'; grip = 1.0; }
  else if (absLat <= CIRCLE_WIDTH / 2 + 8) { surface = 'kerb'; grip = 0.85; }
  return {
    surface,
    grip,
    progress,
    lateral,
    heading: angleWrap(Math.PI / 2 + a),
    curvature: 1 / CIRCLE_R,
    distance: absLat,
    s: progress * CIRCLE_LENGTH_M,
  };
}

function circleRacingLine(targetSpeedMs = 52) {
  const n = 240; // ~11.8 m spacing
  const line = [];
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    const p = circlePoint(progress, 0);
    line.push({
      x: p.x,
      z: p.z,
      speed: targetSpeedMs, // m/s, per world/track.js racingLine
      speedKmh: targetSpeedMs * 3.6,
      heading: p.heading,
      progress,
      curvature: 1 / CIRCLE_R,
      lateral: 0,
    });
  }
  return line;
}

/** Built-track-shaped fake (mirrors world/track.js buildTrack's return). */
function circleTrack() {
  const racingLine = circleRacingLine();
  const gridSlots = (count) => Array.from({ length: count }, (_, i) => {
    const behind = 14 + Math.floor(i / 2) * 8 + (i % 2) * 4;
    const p = circlePoint(1 - behind / CIRCLE_LENGTH_M, (i % 2 === 0 ? -1 : 1) * 3.4);
    return { x: p.x, z: p.z, heading: p.heading };
  });
  return {
    id: 'smoke-circle',
    name: 'Smoke Circle',
    lengthM: CIRCLE_LENGTH_M,
    lengthKm: CIRCLE_LENGTH_M / 1000,
    width: CIRCLE_WIDTH,
    halfWidth: CIRCLE_WIDTH / 2,
    barrierLateral: CIRCLE_WIDTH / 2 + 13,
    checkpoints: [0.25, 0.5, 0.75],
    racingLine,
    samples: racingLine,
    sampleSurface: circleSampleSurface,
    pointAt: (progress, lateral = 0) => ({
      ...circlePoint(progress, lateral),
      curvature: 1 / CIRCLE_R,
      s: (((progress % 1) + 1) % 1) * CIRCLE_LENGTH_M,
    }),
    gridSlots,
    startPose: gridSlots(1)[0],
    pitBox: { ...circlePoint(20 / CIRCLE_LENGTH_M, CIRCLE_WIDTH / 2 + 5), progress: 20 / CIRCLE_LENGTH_M },
    trackDef: {
      id: 'smoke-circle', name: 'Smoke Circle', country: 'Test',
      lengthKm: CIRCLE_LENGTH_M / 1000, width: CIRCLE_WIDTH, startProgress: 0,
      controlPoints: racingLine.filter((_, i) => i % 20 === 0).map((p) => [p.x, p.z]),
      desc: 'Circular smoke-test circuit.',
    },
  };
}

// --------------------------------------------------------------------- cars

test('cars: roster has >=6 cars, every class, unique ids, sane specs', () => {
  assert.ok(Array.isArray(CARS), 'CARS must be an array');
  assert.ok(CARS.length >= 6, `expected >=6 cars, got ${CARS.length}`);

  const classes = new Set(CARS.map((c) => c.class));
  for (const cls of ['road', 'gt3', 'formula', 'classic', 'drift']) {
    assert.ok(classes.has(cls),
      `class '${cls}' missing from roster (have: ${[...classes].join(', ')})`);
  }

  const ids = CARS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length,
    `car ids must be unique, got: ${ids.join(', ')}`);

  for (const car of CARS) {
    const tag = `car ${car.id || '(no id)'}`;
    assert.ok(typeof car.id === 'string' && car.id.length > 0, `${tag}: id`);
    for (const k of ['name', 'brand', 'desc']) {
      assert.ok(typeof car[k] === 'string' && car[k].trim().length > 0, `${tag}: ${k}`);
    }
    assert.ok(['road', 'gt3', 'formula', 'classic', 'drift'].includes(car.class),
      `${tag}: class ${car.class}`);
    assert.ok(['RWD', 'FWD', 'AWD'].includes(car.drivetrain),
      `${tag}: drivetrain ${car.drivetrain}`);
    assertInBand(car.year, 1950, 2035, `${tag} year`);
    assertInBand(car.powerHp, 60, 1400, `${tag} powerHp`);
    assertInBand(car.torqueNm, 60, 1800, `${tag} torqueNm`);
    assertInBand(car.massKg, 400, 2800, `${tag} massKg`);
    assertInBand(car.topSpeedKmh, 130, 400, `${tag} topSpeedKmh`);
    assertInBand(car.accel0_100, 1.5, 16, `${tag} accel0_100`);
    assertInBand(car.redlineRpm, 3500, 22000, `${tag} redlineRpm`);
    // Formula cars genuinely idle high (SF15-T: 4000 rpm against a 13500
    // redline); other classes idling that high would be a data typo.
    const idleHi = car.class === 'formula' ? 5000 : 3000;
    assertInBand(car.idleRpm, 400, idleHi, `${tag} idleRpm`);
    assert.ok(car.idleRpm < car.redlineRpm * 0.6,
      `${tag}: idle ${car.idleRpm} too close to redline ${car.redlineRpm}`);
    // Grip/aero/brake scales are team-tuned; only demand positive + bounded.
    assertInBand(car.tyreGrip, 0.3, 2.5, `${tag} tyreGrip`);
    assertInBand(car.downforce, 0, 2.5, `${tag} downforce`);
    assertInBand(car.brakePower, 0.1, 40, `${tag} brakePower`);
    assert.ok(Array.isArray(car.colors) && car.colors.length >= 1 &&
      car.colors.every((c) => typeof c === 'string' && c.length > 0),
      `${tag}: colors must be a non-empty string array`);
    // Power-to-weight must be able to explain the claimed 0-100, loosely:
    // even a traction-limited car is not 3x slower than physics suggests.
    const hpPerTonne = car.powerHp / (car.massKg / 1000);
    assert.ok(car.accel0_100 > 900 / Math.max(hpPerTonne, 1),
      `${tag}: accel0_100 ${car.accel0_100}s implausibly fast for ${hpPerTonne.toFixed(0)} hp/t`);
    // Lookup round-trip.
    assert.equal(carById(car.id), car, `${tag}: carById must return the roster entry`);
  }
  assert.ok(!carById('__no_such_car__'), 'carById(unknown) must be falsy');
});

test('cars: gearing is monotonic and reaches near topSpeed at redline', () => {
  for (const car of CARS) {
    const tag = `car ${car.id}`;
    assert.ok(Array.isArray(car.gears) && car.gears.length >= 4,
      `${tag}: expected >=4 gear ratios, got ${JSON.stringify(car.gears)}`);
    for (let i = 0; i < car.gears.length; i++) {
      assertInBand(car.gears[i], 0.3, 6, `${tag} gears[${i}]`);
      if (i > 0) {
        assert.ok(car.gears[i] < car.gears[i - 1],
          `${tag}: gears must strictly decrease (${car.gears.join(', ')})`);
      }
    }
    assertInBand(car.finalDrive, 1.5, 8, `${tag} finalDrive`);

    // Road speed at redline in top gear:
    //   kmh = rpm/60 * 2*PI*wheelRadius / (gear * finalDrive) * 3.6
    const wheelRadius = finite(car.wheelRadius) && car.wheelRadius > 0.15 && car.wheelRadius < 0.6
      ? car.wheelRadius : 0.33;
    const topGear = car.gears[car.gears.length - 1];
    const gearedKmh = (car.redlineRpm / 60) * 2 * Math.PI * wheelRadius /
      (topGear * car.finalDrive) * 3.6;
    const ratio = gearedKmh / car.topSpeedKmh;
    assert.ok(ratio >= 0.8 && ratio <= 1.22,
      `${tag}: top gear reaches ${gearedKmh.toFixed(0)} km/h at redline vs ` +
      `topSpeedKmh ${car.topSpeedKmh} (ratio ${ratio.toFixed(2)}, want ~1)`);
    // First gear must be usable: redline in 1st is a sane launch speed.
    const firstKmh = (car.redlineRpm / 60) * 2 * Math.PI * wheelRadius /
      (car.gears[0] * car.finalDrive) * 3.6;
    assertInBand(firstKmh, 35, 160, `${tag} first-gear redline speed km/h`);
  }
});

test('cars: expanded 48-car fleet has engine, rev-range and gearbox integrity', () => {
  assert.ok(Array.isArray(CARS), 'CARS must be an array');
  assert.ok(CARS.length >= 40,
    `expected >=40 cars in the expanded fleet, got ${CARS.length}`);

  for (const car of CARS) {
    const tag = `car ${car.id || '(no id)'}`;
    assert.ok(typeof car.engine === 'string' && car.engine.trim().length > 0,
      `${tag}: engine must be a non-empty profile key, got ${JSON.stringify(car.engine)}`);
    assert.ok(finite(car.redlineRpm) && car.redlineRpm > 0,
      `${tag}: redlineRpm must be finite and positive, got ${car.redlineRpm}`);
    assert.ok(finite(car.idleRpm) && car.idleRpm >= 400 && car.idleRpm <= 3000,
      `${tag}: idleRpm ${car.idleRpm} must be within [400, 3000]`);
    assert.ok(car.redlineRpm > car.idleRpm,
      `${tag}: redlineRpm ${car.redlineRpm} must exceed idleRpm ${car.idleRpm}`);
    assert.ok(Array.isArray(car.gears) && car.gears.length > 0,
      `${tag}: gears must be a non-empty array, got ${JSON.stringify(car.gears)}`);
    for (let i = 0; i < car.gears.length; i++) {
      const g = car.gears[i];
      assert.ok(finite(g) && g > 0,
        `${tag}: gears[${i}] = ${g} must be finite and positive`);
      if (i > 0) {
        assert.ok(g < car.gears[i - 1],
          `${tag}: gears must strictly descend, got ${JSON.stringify(car.gears)}`);
      }
    }
    assert.ok(finite(car.finalDrive) && car.finalDrive > 0,
      `${tag}: finalDrive must be finite and positive, got ${car.finalDrive}`);
  }
});

// ------------------------------------------------------------------- tracks

test('tracks: >=3 circuits, sane width/length, non-degenerate loops', () => {
  assert.ok(Array.isArray(TRACKS), 'TRACKS must be an array');
  assert.ok(TRACKS.length >= 3, `expected >=3 tracks, got ${TRACKS.length}`);

  const ids = TRACKS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length,
    `track ids must be unique, got: ${ids.join(', ')}`);

  for (const track of TRACKS) {
    const tag = `track ${track.id || '(no id)'}`;
    assert.ok(typeof track.id === 'string' && track.id.length > 0, `${tag}: id`);
    for (const k of ['name', 'country', 'desc']) {
      assert.ok(typeof track[k] === 'string' && track[k].trim().length > 0, `${tag}: ${k}`);
    }
    assertInBand(track.lengthKm, 0.7, 14, `${tag} lengthKm`);
    assertInBand(track.width, 6, 30, `${tag} width`);
    assertInBand(track.startProgress ?? 0, 0, 1, `${tag} startProgress`);

    const pts = track.controlPoints;
    assert.ok(Array.isArray(pts) && pts.length >= 8,
      `${tag}: expected >=8 controlPoints, got ${pts && pts.length}`);

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let perimeter = 0;
    let area2 = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      const [nx, nz] = pts[(i + 1) % pts.length];
      assert.ok(finite(x) && finite(z), `${tag}: controlPoints[${i}] = ${JSON.stringify(pts[i])}`);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      const seg = Math.hypot(nx - x, nz - z);
      assert.ok(seg > 8, `${tag}: segment ${i} only ${seg.toFixed(1)} m (duplicate point?)`);
      assert.ok(seg < 900, `${tag}: segment ${i} is ${seg.toFixed(0)} m (spline would kink)`);
      perimeter += seg;
      area2 += x * nz - nx * z;
    }
    const boxW = maxX - minX;
    const boxH = maxZ - minZ;
    assert.ok(Math.max(boxW, boxH) > 500,
      `${tag}: bounding box ${boxW.toFixed(0)}x${boxH.toFixed(0)} m, want >500 m across`);
    assert.ok(Math.min(boxW, boxH) > 200,
      `${tag}: bounding box ${boxW.toFixed(0)}x${boxH.toFixed(0)} m looks degenerate`);
    assert.ok(Math.abs(area2) / 2 > 20000,
      `${tag}: enclosed area ${(Math.abs(area2) / 2).toFixed(0)} m^2 looks degenerate`);
    // Control polygon vs claimed lap length: spline is longer than the
    // polygon through its points, but not wildly so.
    const ratio = perimeter / (track.lengthKm * 1000);
    assert.ok(ratio >= 0.55 && ratio <= 1.5,
      `${tag}: control polygon ${perimeter.toFixed(0)} m vs lengthKm ${track.lengthKm} ` +
      `(ratio ${ratio.toFixed(2)})`);

    assert.equal(trackById(track.id), track, `${tag}: trackById round-trip`);
  }
  assert.ok(!trackById('__no_such_track__'), 'trackById(unknown) must be falsy');
});

// ----------------------------------------------------------------- settings

test('settings: defaults validate, junk is clamped, save/load round-trips', () => {
  const defaults = validateSettings(DEFAULT_SETTINGS);
  assert.ok(defaults && typeof defaults === 'object', 'validateSettings(defaults) -> object');
  assertInBand(defaults.fov, 30, 140, 'default fov');
  assertInBand(defaults.volume, 0, 1, 'default volume');
  assert.ok(typeof defaults.camera === 'string' && defaults.camera.length > 0,
    `default camera ${defaults.camera}`);
  assert.ok(defaults.assists && typeof defaults.assists === 'object', 'default assists');
  for (const k of ['abs', 'tc', 'autoGear']) {
    assert.equal(typeof defaults.assists[k], 'boolean', `assists.${k} must be boolean`);
  }
  assertInBand(defaults.assists.stability, 0, 1, 'assists.stability');
  assert.ok(defaults.bindings && typeof defaults.bindings === 'object' &&
    Object.keys(defaults.bindings).length >= 4, 'default bindings present');

  // Garbage in -> complete, sane settings out (never throws).
  for (const junk of [null, undefined, 42, 'nope', [], { fov: 'wide' }]) {
    const cleaned = validateSettings(junk);
    assertInBand(cleaned.fov, 30, 140, `validate(${JSON.stringify(junk)}).fov`);
    assertInBand(cleaned.volume, 0, 1, 'validate(junk).volume');
    assert.ok(cleaned.assists && cleaned.bindings, 'validate(junk) fills nested defaults');
  }

  // Out-of-range values are clamped, not passed through.
  const clamped = validateSettings({
    fov: 9999,
    volume: 5,
    musicVolume: -3,
    camera: '__bogus_camera__',
    assists: { stability: 9 },
    lastConfig: { opponents: 9999, laps: 9999 },
  });
  assert.ok(clamped.fov < 9999 && clamped.fov <= 140, `fov clamped, got ${clamped.fov}`);
  assertInBand(clamped.volume, 0, 1, 'volume clamped');
  assertInBand(clamped.musicVolume, 0, 1, 'musicVolume clamped');
  assert.notEqual(clamped.camera, '__bogus_camera__', 'bogus camera replaced');
  assertInBand(clamped.assists.stability, 0, 1, 'stability clamped');
  if (clamped.lastConfig) {
    assert.ok(clamped.lastConfig.opponents <= 32,
      `opponents clamped, got ${clamped.lastConfig.opponents}`);
    assert.ok(clamped.lastConfig.laps <= 200,
      `laps clamped, got ${clamped.lastConfig.laps}`);
  }

  // Validation returns a fresh object; mutating it must not poison defaults.
  const mutated = validateSettings(DEFAULT_SETTINGS);
  mutated.fov = 1;
  if (mutated.assists) mutated.assists.stability = 1;
  assert.notEqual(DEFAULT_SETTINGS.fov, 1, 'DEFAULT_SETTINGS must not be mutated via validate');

  // Save -> load round-trip (in-memory fallback under Node), then clean up.
  try {
    const saved = saveSettings({ ...validateSettings(DEFAULT_SETTINGS), fov: 83, volume: 0.33 });
    assert.ok(Math.abs(saved.fov - 83) < 0.001, `saveSettings returns cleaned fov, got ${saved.fov}`);
    const loaded = loadSettings();
    assert.ok(Math.abs(loaded.fov - 83) < 0.001,
      `loadSettings after save: fov ${loaded.fov}, want 83`);
    assert.ok(Math.abs(loaded.volume - 0.33) < 0.001,
      `loadSettings after save: volume ${loaded.volume}, want 0.33`);
  } finally {
    resetSettings();
  }
  const afterReset = loadSettings();
  assertInBand(afterReset.fov, 30, 140, 'fov after resetSettings');
});

// -------------------------------------------------------------------- utils

test('utils: formatTime and angleWrap behave', () => {
  assert.equal(formatTime(0), '0:00.000');
  assert.equal(formatTime(83456), '1:23.456');
  assert.equal(formatTime(60000), '1:00.000');
  assert.match(formatTime(3723004), /^\d+:\d{2}\.\d{3}$/,
    `formatTime(3723004) = ${formatTime(3723004)}`);
  for (const bad of [null, undefined, NaN, Infinity]) {
    const s = formatTime(bad);
    assert.ok(typeof s === 'string' && s.length > 0,
      `formatTime(${bad}) must be a placeholder string, got ${s}`);
  }

  const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
  assert.ok(near(angleWrap(0), 0), 'angleWrap(0)');
  assert.ok(near(angleWrap(Math.PI * 2), 0), 'angleWrap(2PI)');
  assert.ok(near(Math.abs(angleWrap(Math.PI)), Math.PI), 'angleWrap(PI) is +-PI');
  assert.ok(near(Math.abs(angleWrap(3 * Math.PI)), Math.PI), 'angleWrap(3PI) is +-PI');
  assert.ok(near(angleWrap(7), 7 - Math.PI * 2, 1e-9), `angleWrap(7) = ${angleWrap(7)}`);
  assert.ok(near(angleWrap(-7), -(7 - Math.PI * 2), 1e-9), `angleWrap(-7) = ${angleWrap(-7)}`);
  for (const a of [-100, -10.5, -Math.PI, 0.3, 4.2, 25, 1000]) {
    const w = angleWrap(a);
    assert.ok(w >= -Math.PI - 1e-9 && w <= Math.PI + 1e-9,
      `angleWrap(${a}) = ${w} outside [-PI, PI]`);
  }
  // Shortest-arc delta across the wrap.
  assert.ok(near(angleDelta(3.0, -3.0), Math.PI * 2 - 6, 1e-9),
    `angleDelta(3, -3) = ${angleDelta(3.0, -3.0)}`);

  assert.equal(clamp(5, 0, 1), 1);
  assert.equal(clamp(-5, 0, 1), 0);
  assert.equal(lerp(0, 10, 0.25), 2.5);
});

// ------------------------------------------------------------- headless drive

test('headless drive: AI laps the circle for 120 s without leaving it', () => {
  // A GT3 is the most forgiving fast car; fall back to the grippiest entry.
  const carDef = CARS.find((c) => c.class === 'gt3') ||
    [...CARS].sort((a, b) => (b.tyreGrip || 0) - (a.tyreGrip || 0))[0];
  const assists = { abs: true, tc: true, autoGear: true, stability: 0.5 };
  const vehicle = new Vehicle(carDef, { ...assists });
  const start = circlePoint(0, 0);
  vehicle.reset(start.x, start.z, start.heading);

  const ai = new AIController(0.9, circleRacingLine(52), {
    carDef, seed: 1234, startDelay: 0, lineOffset: 0, trackWidth: CIRCLE_WIDTH,
  });

  const dt = 1 / 60;
  const steps = Math.round(120 / dt);
  let prevX = vehicle.state.x;
  let prevZ = vehicle.state.z;
  let distance = 0;
  let distanceAt90s = 0;
  let maxSpeedKmh = 0;
  let maxGear = -Infinity;
  let maxAbsLateral = 0;
  let nanAt = -1;

  for (let i = 0; i < steps; i++) {
    const s = vehicle.state;
    const surface = circleSampleSurface(s.x, s.z);
    const raw = ai.update(
      { ...s, progress: surface.progress, lateral: surface.lateral }, [], dt);
    assert.ok(raw && typeof raw === 'object', `AI input at step ${i} must be an object`);
    // Sanitise like game.js does (merge over neutral, clamp ranges), but a
    // present-but-NaN field is an AI bug and must fail here, not be hidden.
    const input = {
      throttle: 0, brake: 0, steer: 0, clutch: 0,
      handbrake: false, gearUp: false, gearDown: false, lookBack: false,
    };
    for (const k of ['throttle', 'brake', 'steer', 'clutch']) {
      if (raw[k] !== undefined) {
        assert.ok(finite(raw[k]), `AI input.${k} not finite at step ${i}: ${raw[k]}`);
        input[k] = k === 'steer'
          ? Math.max(-1, Math.min(1, raw[k]))
          : Math.max(0, Math.min(1, raw[k]));
      }
    }
    for (const k of ['handbrake', 'gearUp', 'gearDown', 'lookBack']) {
      if (raw[k] !== undefined) input[k] = !!raw[k];
    }

    vehicle.step(dt, input, surface);

    const st = vehicle.state;
    for (const k of ['x', 'z', 'heading', 'vx', 'vz', 'speedKmh', 'rpm', 'gear']) {
      if (!finite(st[k]) && nanAt < 0) nanAt = i;
    }
    if (nanAt >= 0) break;
    distance += Math.hypot(st.x - prevX, st.z - prevZ);
    prevX = st.x;
    prevZ = st.z;
    if (i === Math.round(90 / dt)) distanceAt90s = distance;
    maxSpeedKmh = Math.max(maxSpeedKmh, Math.hypot(st.vx, st.vz) * 3.6, st.speedKmh || 0);
    maxGear = Math.max(maxGear, st.gear);
    maxAbsLateral = Math.max(maxAbsLateral, Math.abs(Math.hypot(st.x, st.z) - CIRCLE_R));
  }

  const summary = `car=${carDef.id} distance=${distance.toFixed(0)}m ` +
    `maxSpeed=${maxSpeedKmh.toFixed(0)}km/h maxGear=${maxGear} ` +
    `maxAbsLateral=${maxAbsLateral.toFixed(1)}m final=(${vehicle.state.x.toFixed(0)},` +
    `${vehicle.state.z.toFixed(0)}) speed=${(vehicle.state.speedKmh || 0).toFixed(0)}km/h`;
  assert.equal(nanAt, -1, `vehicle state went non-finite at step ${nanAt} (${summary})`);
  assert.ok(distance > 3000, `AI travelled only ${distance.toFixed(0)} m in 120 s (${summary})`);
  assert.ok(distance - distanceAt90s > 500,
    `AI covered only ${(distance - distanceAt90s).toFixed(0)} m in the last 30 s — ` +
    `it stopped or got stuck (${summary})`);
  assert.ok(maxSpeedKmh > 120,
    `AI never exceeded 120 km/h (max ${maxSpeedKmh.toFixed(0)}) (${summary})`);
  assert.ok(maxSpeedKmh < carDef.topSpeedKmh * 1.2 + 30,
    `speed ${maxSpeedKmh.toFixed(0)} km/h implausibly above topSpeed ${carDef.topSpeedKmh}`);
  assert.ok(maxAbsLateral < 40,
    `AI strayed ${maxAbsLateral.toFixed(1)} m from the circle (band is 40 m) (${summary})`);
  assert.ok(maxGear >= 2, `auto gearbox never left 1st (maxGear=${maxGear}) (${summary})`);
  assert.ok(vehicle.state.rpm <= carDef.redlineRpm * 1.2 + 500,
    `rpm ${vehicle.state.rpm.toFixed(0)} far above redline ${carDef.redlineRpm}`);
});

// --------------------------------------------------------- LapTimer over fake
// progress

test('timing: LapTimer counts laps/sectors over fake progress', () => {
  const timer = new LapTimer();
  // 60 s laps, fed at 10 Hz starting on the out lap at progress 0.90:
  // line crossed at t=6 s (lap 1 starts), laps complete at t=66 s, 126 s.
  const dtMs = 100;
  const lapMs = 60000;
  let sectorEvents = 0;
  let lapEvents = 0;
  for (let tMs = 0; tMs <= 130000; tMs += dtMs) {
    const progress = (0.9 + tMs / lapMs) % 1;
    const events = timer.update(progress, tMs);
    if (Array.isArray(events)) {
      for (const e of events) {
        if (e && e.type === 'sector') sectorEvents++;
        if (e && e.type === 'lap') lapEvents++;
      }
    }
  }

  const lapsCompleted = pickNum(timer, ['lapsCompleted', 'completedLaps', 'laps']);
  assert.ok(lapsCompleted !== null && lapsCompleted >= 2,
    `LapTimer lapsCompleted=${lapsCompleted} after 2 full laps (lapEvents=${lapEvents})`);
  assert.ok(lapEvents >= 2, `expected >=2 lap events, got ${lapEvents}`);
  assert.ok(sectorEvents >= 4, `expected sector events, got ${sectorEvents}`);

  const best = pickNum(timer, ['bestLapMs', 'bestLapTimeMs', 'bestLap']);
  const last = pickNum(timer, ['lastLapMs', 'lastLapTimeMs', 'lastLap']);
  for (const [label, value] of [['bestLap', best], ['lastLap', last]]) {
    assert.ok(value !== null, `LapTimer ${label} missing`);
    // Accept ms (expected) or seconds, but it must be ~60 s either way.
    const seconds = value > 1000 ? value / 1000 : value;
    assert.ok(seconds >= 55 && seconds <= 65,
      `LapTimer ${label}=${value} -> ${seconds.toFixed(2)} s, want ~60 s`);
  }
  const currentLap = pickNum(timer, ['currentLap', 'lap']);
  assert.ok(currentLap === null || currentLap >= 3,
    `LapTimer currentLap=${currentLap} after 2 completed laps`);
});

// ------------------------------------------------- director + timing together

test('director: fake-progress race runs, orders standings, and finishes', () => {
  const track = circleTrack();
  const carDef = CARS.find((c) => c.class === 'gt3') || CARS[0];
  const config = {
    mode: 'race',
    laps: 2, totalLaps: 2, raceLaps: 2,
    opponents: 1,
    carId: carDef.id,
    trackId: TRACKS[0].id,
    countdown: 0, countdownSec: 0, countdownSeconds: 0, countdownMs: 0,
    timeOfDay: 'noon', weather: 'clear',
  };
  const entries = [
    { index: 0, id: 0, name: 'Alpha', isPlayer: true, carId: carDef.id, carDef, skill: 1 },
    { index: 1, id: 1, name: 'Bravo', isPlayer: false, carId: carDef.id, carDef, skill: 0.8 },
  ];
  const director = new RaceDirector(config, track, entries);
  assert.ok(director && typeof director.update === 'function', 'RaceDirector.update exists');
  if (director.phase !== undefined) {
    assert.ok(['countdown', 'running', 'finished'].includes(director.phase),
      `initial director.phase=${director.phase}`);
  }

  // Two fake cars circulating at constant speed, gridded BEHIND the start
  // line (progress > 0.5) like a real grid: the first crossing begins lap 1,
  // so a 2-lap race finishes after ~2.03 laps of travel. Alpha is faster
  // and starts ahead, so Alpha must lead throughout and finish first.
  // State objects are mutated in place, exactly as game.js feeds vehicle
  // states to director.update(dt, states).
  const racers = [
    { progress: 0.97, speed: 38 },
    { progress: 0.955, speed: 30 },
  ];
  const states = racers.map((r, i) => ({
    index: i, x: 0, z: 0, heading: 0, vx: 0, vz: 0,
    speedKmh: r.speed * 3.6, rpm: 6000, gear: 4,
    steeringAngle: 0, slipAngleF: 0, slipAngleR: 0,
    wheelSpin: [0, 0, 0, 0], gLat: 0, gLong: 0, fuel: 50, damage: 0,
    progress: r.progress, lateral: 0, surface: 'asphalt', grip: 1,
  }));
  const place = (i) => {
    const r = racers[i];
    const p = circlePoint(r.progress, 0);
    const a = r.progress * Math.PI * 2;
    const s = states[i];
    s.x = p.x; s.z = p.z; s.heading = p.heading;
    s.vx = Math.cos(a) * r.speed;
    s.vz = Math.sin(a) * r.speed;
    s.progress = ((r.progress % 1) + 1) % 1;
  };
  racers.forEach((_, i) => place(i));

  const standingsOf = () => {
    const s = typeof director.standings === 'function'
      ? director.standings() : director.standings;
    return Array.isArray(s) ? s : null;
  };
  const leaderIndex = (rows) => {
    if (!rows || rows.length === 0) return null;
    const row = rows[0];
    const idx = pickNum(row, ['index', 'carIndex', 'entryIndex', 'i', 'id']);
    if (idx !== null) return idx;
    if (row.name === 'Alpha') return 0;
    if (row.name === 'Bravo') return 1;
    return null;
  };

  const dt = 0.1;
  const duration = 200; // Alpha: ~2.7 laps; 2-lap race must be done well before
  let midLeader = null;
  let sawRunning = director.phase === 'running';
  for (let t = 0; t < duration; t += dt) {
    for (let i = 0; i < racers.length; i++) {
      racers[i].progress += (racers[i].speed * dt) / CIRCLE_LENGTH_M;
      place(i);
    }
    director.update(dt, states);
    if (director.phase === 'running') sawRunning = true;
    if (midLeader === null && t >= 60) midLeader = leaderIndex(standingsOf());
  }

  assert.ok(sawRunning || director.phase === 'finished',
    `director never reached running/finished (phase=${director.phase})`);
  assert.equal(midLeader, 0,
    `faster car Alpha must lead at t=60 s (leader index=${midLeader})`);

  const rows = standingsOf();
  assert.ok(rows && rows.length === 2,
    `standings must list both entries, got ${JSON.stringify(rows)}`);
  assert.equal(leaderIndex(rows), 0,
    `Alpha must win; standings=${JSON.stringify(rows)}`);
  const positions = rows.map((r) => pickNum(r, ['position', 'pos']));
  if (positions.every((p) => p !== null)) {
    assert.ok(positions[0] < positions[1],
      `standings positions not ordered: ${positions.join(', ')}`);
  }

  assert.equal(typeof director.lapInfo, 'function', 'RaceDirector.lapInfo exists');
  const info = director.lapInfo(0);
  assert.ok(info && typeof info === 'object',
    `lapInfo(0) must return an object, got ${JSON.stringify(info)}`);
  const lap = pickNum(info, ['lap', 'currentLap']);
  const lapsDone = pickNum(info, ['lapsCompleted', 'completedLaps', 'laps']) ??
    pickNum(rows[0], ['lapsCompleted', 'completedLaps', 'laps']);
  const finished = director.phase === 'finished' || info.finished === true ||
    rows[0].finished === true || (lapsDone !== null && lapsDone >= 2) ||
    (lap !== null && lap > 2);
  assert.ok(finished,
    `2-lap race not finished after ${duration} s of fake progress: ` +
    `phase=${director.phase} lapInfo=${JSON.stringify(info)} leader=${JSON.stringify(rows[0])}`);
  assert.ok(lap === null || lap >= 2, `lapInfo lap=${lap}, want >=2 by the finish`);

  // A lap time must have been recorded somewhere (seconds or ms).
  const lapTime = pickNum(info, ['bestLapMs', 'bestLapTimeMs', 'lastLapMs', 'lastLapTimeMs',
    'bestLapTime', 'lastLapTime', 'bestLap', 'lastLap']) ??
    pickNum(rows[0], ['bestLapMs', 'bestLapTimeMs', 'lastLapMs', 'lastLapTimeMs',
      'bestLapTime', 'lastLapTime', 'bestLap', 'lastLap', 'totalTimeMs', 'totalTime']);
  assert.ok(lapTime !== null && lapTime > 0,
    `no positive lap/total time recorded: lapInfo=${JSON.stringify(info)} ` +
    `leader=${JSON.stringify(rows[0])}`);
  const lapSeconds = lapTime > 1000 ? lapTime / 1000 : lapTime;
  // Alpha's lap is CIRCLE_LENGTH_M / 38 ~= 74 s; total race ~149 s. Wide band
  // covers either quantity in either unit.
  assert.ok(lapSeconds >= 30 && lapSeconds <= 400,
    `recorded time ${lapTime} -> ${lapSeconds.toFixed(1)} s is implausible`);
});

// ------------------------------------------- assets + pure-data (round 3)

test('assets: GLB manifest maps every car to a real, valid glTF-binary model', () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const carsDir = join(repoRoot, 'assets', 'cars');
  const manifest = JSON.parse(readFileSync(join(carsDir, 'manifest.json'), 'utf8'));
  assert.ok(manifest && typeof manifest === 'object', 'manifest.json must parse to an object');
  assert.ok(manifest.cars && typeof manifest.cars === 'object' && !Array.isArray(manifest.cars),
    'manifest.cars must be an object keyed by roster car id');
  assert.ok(manifest.models && typeof manifest.models === 'object' && !Array.isArray(manifest.models),
    'manifest.models must be an object keyed by .glb filename');

  const inCarsDir = (absPath) => {
    const rel = relative(carsDir, absPath);
    return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel);
  };
  const assertGlbHeader = (absPath, tag) => {
    const size = statSync(absPath).size;
    assert.ok(size >= 12, `${tag}: file is ${size} bytes, need >= 12 for a GLB header`);
    const header = Buffer.alloc(12);
    const fd = openSync(absPath, 'r');
    try { readSync(fd, header, 0, 12, 0); } finally { closeSync(fd); }
    const magic = header.readUInt32LE(0);
    const version = header.readUInt32LE(4);
    const declaredLength = header.readUInt32LE(8);
    assert.equal(magic, 0x46546c67,
      `${tag}: bad GLB magic 0x${magic.toString(16)} (want 0x46546c67 = 'glTF' little-endian)`);
    assert.equal(header.toString('latin1', 0, 4), 'glTF',
      `${tag}: first four bytes must spell glTF`);
    assert.equal(version, 2, `${tag}: glTF binary container version ${version}, want 2`);
    assert.ok(declaredLength >= 12,
      `${tag}: declared GLB length ${declaredLength} must be >= 12 bytes`);
  };

  // Every roster car has a complete mapping whose .glb exists under assets/cars/.
  for (const car of CARS) {
    const entry = manifest.cars[car.id];
    assert.ok(entry && typeof entry === 'object',
      `car ${car.id}: missing from manifest.cars`);
    assert.ok(typeof entry.path === 'string' && entry.path.trim().length > 0,
      `car ${car.id}: manifest mapping needs a non-empty path`);
    assert.ok(Number.isFinite(entry.yawOffset),
      `car ${car.id}: manifest mapping needs a finite yawOffset, got ${entry.yawOffset}`);
    const abs = resolve(repoRoot, entry.path);
    assert.ok(inCarsDir(abs),
      `car ${car.id}: mapped path ${entry.path} resolves outside assets/cars/`);
    assert.match(abs, /\.glb$/i, `car ${car.id}: mapped path ${entry.path} is not a .glb`);
    const st = statSync(abs, { throwIfNoEntry: false });
    assert.ok(st && st.isFile(),
      `car ${car.id}: mapped model ${entry.path} does not exist under assets/cars/`);
    const fileName = entry.path.split('/').pop();
    assert.ok(manifest.models[fileName] && typeof manifest.models[fileName] === 'object',
      `car ${car.id}: ${fileName} has no manifest.models metadata entry`);
    assertGlbHeader(abs, `car ${car.id}`);
  }

  // No dead metadata rows: every manifest.models entry has a file on disk.
  for (const [file, meta] of Object.entries(manifest.models)) {
    assert.ok(meta && typeof meta === 'object', `manifest.models["${file}"] must be an object`);
    const st = statSync(join(carsDir, file), { throwIfNoEntry: false });
    assert.ok(st && st.isFile(), `manifest.models["${file}"] has no file under assets/cars/`);
  }

  // Every .glb file in assets/cars/ carries a valid glTF-binary header,
  // including models not currently mapped to a roster car.
  const glbFiles = readdirSync(carsDir).filter((f) => /\.glb$/i.test(f)).sort();
  const uniqueMappedFiles = new Set(CARS.map((c) => manifest.cars[c.id].path.split('/').pop()));
  assert.ok(glbFiles.length >= uniqueMappedFiles.size && glbFiles.length >= 40,
    `expected >= ${Math.max(40, uniqueMappedFiles.size)} .glb files under assets/cars/, found ${glbFiles.length}`);
  for (const file of glbFiles) {
    assert.ok(manifest.models[file], `${file}: present on disk but missing from manifest.models`);
    assertGlbHeader(join(carsDir, file), file);
  }
});

test('assets: manifest paths, model references and all GLB headers are valid', () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const carsDir = join(repoRoot, 'assets', 'cars');
  const manifest = JSON.parse(readFileSync(join(carsDir, 'manifest.json'), 'utf8'));
  assert.ok(manifest && typeof manifest === 'object', 'manifest.json must parse to an object');
  assert.ok(manifest.cars && typeof manifest.cars === 'object' && !Array.isArray(manifest.cars),
    'manifest.cars must be an object keyed by roster car id');
  assert.ok(manifest.models && typeof manifest.models === 'object' && !Array.isArray(manifest.models),
    'manifest.models must be an object keyed by .glb filename');

  const underCarsDir = (absPath) => {
    const rel = relative(carsDir, absPath);
    return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel);
  };
  const assertValidRelPath = (value, tag) => {
    assert.ok(typeof value === 'string' && value.trim().length > 0,
      `${tag}: expected a non-empty relative model path, got ${JSON.stringify(value)}`);
    assert.ok(value.startsWith('./assets/cars/'),
      `${tag}: path ${JSON.stringify(value)} must start with './assets/cars/'`);
    assert.ok(!value.includes('\\'),
      `${tag}: path ${JSON.stringify(value)} must use forward slashes`);
    assert.ok(!value.split('/').includes('..'),
      `${tag}: path ${JSON.stringify(value)} must not contain '..' segments`);
    assert.match(value, /\.glb$/i, `${tag}: path ${JSON.stringify(value)} must end in .glb`);
    const abs = resolve(repoRoot, value);
    assert.ok(underCarsDir(abs),
      `${tag}: path ${JSON.stringify(value)} resolves outside assets/cars/`);
    return abs;
  };
  const glbCache = new Map();
  const assertValidGlb = (absPath, tag) => {
    if (glbCache.has(absPath)) return;
    const st = statSync(absPath, { throwIfNoEntry: false });
    assert.ok(st && st.isFile(),
      `${tag}: expected a real .glb file under assets/cars/`);
    const size = st.size;
    assert.ok(size >= 12,
      `${tag}: file is ${size} bytes, need >= 12 for a GLB header`);
    const header = Buffer.alloc(12);
    const fd = openSync(absPath, 'r');
    try { readSync(fd, header, 0, 12, 0); } finally { closeSync(fd); }
    assert.equal(header.toString('latin1', 0, 4), 'glTF',
      `${tag}: bytes 0-3 must be ASCII 'glTF'`);
    assert.equal(header.readUInt32LE(0), 0x46546c67,
      `${tag}: bad GLB magic 0x${header.readUInt32LE(0).toString(16)}`);
    assert.equal(header.readUInt32LE(4), 2,
      `${tag}: glTF binary version must be 2, got ${header.readUInt32LE(4)}`);
    const declaredLength = header.readUInt32LE(8);
    assert.ok(declaredLength > 0 && declaredLength >= 12,
      `${tag}: declared GLB byte length must be non-zero and >= 12, got ${declaredLength}`);
    assert.ok(Math.abs(declaredLength - size) <= 64,
      `${tag}: declared GLB byte length ${declaredLength} does not match file size ${size}`);
    glbCache.set(absPath, true);
  };

  // Roster coverage: every car id maps to a ./assets/cars/*.glb file, a
  // finite yawOffset and matching manifest.models metadata.
  for (const car of CARS) {
    const tag = `car ${car.id}`;
    const entry = manifest.cars[car.id];
    assert.ok(entry && typeof entry === 'object',
      `${tag}: missing from manifest.cars`);
    const abs = assertValidRelPath(entry.path, tag);
    assert.ok(Number.isFinite(entry.yawOffset),
      `${tag}: yawOffset must be finite, got ${entry.yawOffset}`);
    const fileName = entry.path.split('/').pop();
    const meta = manifest.models[fileName];
    assert.ok(meta && typeof meta === 'object',
      `${tag}: manifest.models["${fileName}"] must exist and be an object`);
    if (meta.yawOffset !== undefined) {
      assert.ok(Number.isFinite(meta.yawOffset),
        `${tag}: manifest.models["${fileName}"].yawOffset must be finite`);
    }
    assertValidGlb(abs, tag);
  }

  // Every manifest.cars entry (including non-roster rows) references a real,
  // valid GLB under assets/cars/ and has matching model metadata.
  for (const [carId, entry] of Object.entries(manifest.cars)) {
    const tag = `manifest.cars["${carId}"]`;
    assert.ok(entry && typeof entry === 'object', `${tag}: must be an object`);
    const abs = assertValidRelPath(entry.path, tag);
    assert.ok(Number.isFinite(entry.yawOffset),
      `${tag}: yawOffset must be finite, got ${entry.yawOffset}`);
    const fileName = entry.path.split('/').pop();
    assert.ok(manifest.models[fileName] && typeof manifest.models[fileName] === 'object',
      `${tag}: ${fileName} missing from manifest.models`);
    assertValidGlb(abs, tag);
  }

  // Every manifest.models key is a bare .glb filename backed by a real file
  // on disk with a valid glTF 2.0 binary header (no dead metadata rows).
  for (const [file, meta] of Object.entries(manifest.models)) {
    const tag = `manifest.models["${file}"]`;
    assert.ok(/^[^/\\]+\.glb$/i.test(file),
      `${tag}: key must be a bare .glb filename`);
    assert.ok(meta && typeof meta === 'object', `${tag}: must be an object`);
    assertValidGlb(join(carsDir, file), tag);
  }
});

test('pure data imports: modes, career and specialEvents load in Node with non-empty exports', async () => {
  const [modes, career, special] = await Promise.all([
    import('../src/race/modes.js'),
    import('../src/data/career.js'),
    import('../src/data/specialEvents.js'),
  ]);

  // --- race/modes.js: Drift / Time Attack / Drag scorers + medal helpers.
  assert.ok(Object.keys(modes).length > 0, 'src/race/modes.js must export members');
  for (const name of ['DriftScorer', 'TimeAttackScorer', 'DragScorer', 'createModeScorer', 'evaluateMedal']) {
    assert.equal(typeof modes[name], 'function', `modes.${name} must be a function export`);
  }
  assert.ok(Array.isArray(modes.MODE_IDS) && modes.MODE_IDS.length >= 3,
    `modes.MODE_IDS must list the scorers, got ${JSON.stringify(modes.MODE_IDS)}`);
  const driftSnap = modes.createModeScorer('drift').snapshot();
  assert.equal(driftSnap.mode, 'drift', 'DriftScorer snapshot mode');
  assert.ok(finite(driftSnap.points) && finite(driftSnap.timeLeftSec),
    `DriftScorer snapshot needs finite points/timeLeftSec, got ${JSON.stringify(driftSnap)}`);
  for (const id of modes.MODE_IDS) {
    const scorer = modes.createModeScorer(id);
    assert.equal(typeof scorer.update, 'function', `createModeScorer('${id}').update`);
    assert.ok(Array.isArray(scorer.update(1 / 60, {})),
      `createModeScorer('${id}').update must return an events array`);
  }

  // --- data/career.js: series/events present and valid against the live roster.
  assert.ok(Object.keys(career).length > 0, 'src/data/career.js must export members');
  assert.ok(Array.isArray(career.CAREER_SERIES) && career.CAREER_SERIES.length > 0,
    'career.CAREER_SERIES must be a non-empty array');
  assert.ok(Array.isArray(career.CAREER_EVENTS) && career.CAREER_EVENTS.length > 0,
    'career.CAREER_EVENTS must be a non-empty array');
  const careerCheck = career.validateCareerData(CARS.map((c) => c.id), TRACKS.map((t) => t.id));
  assert.equal(careerCheck.ok, true,
    `career.validateCareerData against the live roster failed: ${JSON.stringify(careerCheck.errors)}`);

  // --- data/specialEvents.js: seeded events, type counts and id lookup.
  assert.ok(Object.keys(special).length > 0, 'src/data/specialEvents.js must export members');
  assert.ok(Array.isArray(special.SPECIAL_EVENTS) && special.SPECIAL_EVENTS.length > 0,
    'special.SPECIAL_EVENTS must be a non-empty array');
  assert.ok(Array.isArray(special.SPECIAL_EVENT_TYPES) && special.SPECIAL_EVENT_TYPES.length >= 4,
    'special.SPECIAL_EVENT_TYPES must be a non-empty array');
  const typeCounts = special.countsByType();
  const counted = Object.values(typeCounts).reduce((a, b) => a + b, 0);
  assert.equal(counted, special.SPECIAL_EVENTS.length,
    `countsByType total ${counted} != SPECIAL_EVENTS.length ${special.SPECIAL_EVENTS.length}`);
  for (const ev of special.SPECIAL_EVENTS) {
    assert.ok(typeof ev.id === 'string' && ev.id.length > 0, 'every special event needs an id');
    assert.ok(special.SPECIAL_EVENT_TYPES.includes(ev.type),
      `special event ${ev.id} has unknown type ${ev.type}`);
    assert.equal(special.specialEventById(ev.id), ev, `specialEventById('${ev.id}') round-trip`);
  }
});
