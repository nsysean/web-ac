// Regression tests for W7 cross-model review fixes (pure JS, no DOM/Three).
import test from 'node:test';
import assert from 'node:assert/strict';

import { RaceDirector } from '../src/race/director.js';
import { createModeScorer, evaluateMedal } from '../src/race/modes.js';
import { Vehicle } from '../src/physics/vehicle.js';
import { CARS } from '../src/data/cars.js';
import {
  eventById, seriesByCode, pointsForPosition, isSeriesComplete,
} from '../src/data/career.js';

const CAR = CARS[0];

// Mock curved circuit track where straight-line heading projection would cap
// early (~373 m), so drag distance must use unwrapped circuit progress.
function makeCurvedCircuit(lengthM = 1929) {
  const radius = lengthM / (2 * Math.PI);
  return {
    id: 'brands-hatch-indy',
    length: lengthM,
    lengthM,
    width: 12,
    sampleSurface(x, z) {
      // Circle centered at (radius, 0), progress 0 at (0, 0) heading -Z (angle PI -> decreasing).
      const theta = Math.atan2(z, x - radius);
      const u = ((Math.PI - theta) / (2 * Math.PI) % 1 + 1) % 1;
      return {
        surface: 'asphalt',
        grip: 1,
        progress: u,
        lateral: Math.hypot(x - radius, z) - radius,
        heading: theta - Math.PI / 2,
        y: 0,
        grade: 0,
      };
    },
  };
}

function posOnCircle(radius, distM, laneOffset = 0) {
  const r = radius + laneOffset;
  const theta = Math.PI - distM / radius;
  return {
    x: radius + r * Math.cos(theta),
    z: r * Math.sin(theta),
    heading: theta - Math.PI / 2,
  };
}

test('P1-2: drag measures live distance on a curved circuit and finishes 2-0 best-of-3', () => {
  const lengthM = 1929;
  const radius = lengthM / (2 * Math.PI);
  const track = makeCurvedCircuit(lengthM);
  const targetM = 402.336;
  const scorer = createModeScorer('drag', {
    distanceM: targetM, tree: 'pro', bestOf: 3, holdSec: 0,
  });
  const director = new RaceDirector({
    mode: 'drag', dragDistanceM: targetM, tree: 'pro', bestOf: 3,
    startHoldSec: 0, scorer,
  }, track, [
    { index: 0, name: 'Player', isPlayer: true },
    { index: 1, name: 'AI', isPlayer: false },
  ]);

  const dt = 1 / 60;
  for (let round = 1; round <= 2; round++) {
    let d0 = 0;
    let d1 = 0;
    let v0 = 0;
    let v1 = 0;
    for (let step = 0; step < 1200 && director.phase !== 'finished'; step++) {
      if (director.phase === 'running') {
        v0 += 12 * dt; // fast player
        v1 += 8 * dt;  // slower opponent
        d0 += v0 * dt;
        d1 += v1 * dt;
      }
      const p0 = posOnCircle(radius, d0, -2);
      const p1 = posOnCircle(radius, d1, 2);
      // Deliberately omit explicit distanceM to exercise circuit progress tracking.
      director.update(dt, [
        { x: p0.x, z: p0.z, heading: p0.heading, speedKmh: v0 * 3.6, speedMs: v0 },
        { x: p1.x, z: p1.z, heading: p1.heading, speedKmh: v1 * 3.6, speedMs: v1 },
      ]);
    }
    const me = director.standings.find((r) => r.isPlayer);
    assert.equal(director.phase, 'finished', `round ${round} should finish`);
    assert.ok(me.dragDistanceM >= targetM, `round ${round} distance ${me.dragDistanceM} < ${targetM}`);
    assert.ok(Number.isFinite(me.rtMs) && me.rtMs >= -1e-6, `round ${round} rtMs invalid: ${me.rtMs}`);
    assert.ok(Number.isFinite(me.etMs) && me.etMs > 0, `round ${round} etMs invalid: ${me.etMs}`);
    assert.equal(director.winnerIndex, 0, `round ${round} winner should be player`);
    if (round === 1) {
      assert.equal(director.seriesComplete, false, 'series must continue after 1-0 in best-of-3');
      assert.equal(director.nextRound(), true);
    } else {
      assert.equal(director.seriesComplete, true, 'series must end immediately at 2-0 in best-of-3');
    }
  }
});

test('P2-2: TimeAttackScorer syncs director.modeState.calibrated when running', () => {
  const track = makeCurvedCircuit(2000);
  const scorer = createModeScorer('timeattack', { gates: [0, 1 / 3, 2 / 3] });
  const director = new RaceDirector({
    mode: 'timeattack', scorer,
  }, track, [{ index: 0, name: 'Player', isPlayer: true }]);

  const dt = 0.05;
  // Prime at start line, cross once to start calibration lap.
  director.update(dt, [{ progress: 0.99, speedKmh: 120 }]);
  director.update(dt, [{ progress: 0.01, speedKmh: 120 }]);
  assert.equal(director.modeState.calibrated, false, 'should be calibrating during lap 1');

  // Drive a full clean calibration lap across sectors.
  for (let i = 1; i <= 40; i++) {
    const p = ((0.01 + i * 0.025) % 1);
    director.update(dt, [{ progress: p, speedKmh: 160 }]);
  }
  // Drive into lap 2 so TA scorer enters running phase.
  director.update(dt, [{ progress: 0.05, speedKmh: 160 }]);
  assert.equal(scorer.phase, 'running', 'scorer should enter running after calibration lap');
  assert.equal(director.modeState.calibrated, true, 'director.modeState.calibrated must sync to true');
});

test('P1-3 & P2-3: career TA provisional medal & no fake hotlap gold/championship points', () => {
  const track = makeCurvedCircuit(4000);
  // Special Event uncompleted hotlap: no medal, no championship points.
  const specialDirector = new RaceDirector({
    mode: 'timetrial',
    special: { id: 'se-hotlap', name: 'Hotlap Event' },
  }, track, [{ index: 0, name: 'Player', isPlayer: true }]);
  specialDirector.update(0.05, [{ progress: 0.02, speedKmh: 100 }]);
  assert.equal(specialDirector.medal, null);
  assert.equal(specialDirector.modeState.championshipPoints, null);

  // Career N1 Time Attack with null verified targets awards provisional bronze after calibration.
  const n1 = seriesByCode('N1');
  const taEvent = eventById('N1-1');
  const scorer = createModeScorer('timeattack', { gates: [0, 1 / 3, 2 / 3] });
  const taDir = new RaceDirector({
    mode: 'timeattack',
    scorer,
    career: { seriesCode: n1.code, seriesName: n1.name, kind: n1.kind, eventId: taEvent.id },
  }, track, [{ index: 0, name: 'Player', isPlayer: true }]);
  // Prime before start line and cross once to begin calibration lap.
  taDir.update(0.05, [{ progress: 0.99, speedKmh: 120 }]);
  taDir.update(0.05, [{ progress: 0.01, speedKmh: 120 }]);
  assert.equal(taDir.medal, null);
  assert.equal(taDir.modeState.championshipPoints, null);
  // Drive calibration lap and one faster sector to earn positive TA points.
  for (let i = 1; i <= 40; i++) {
    taDir.update(0.05, [{ progress: (0.01 + i * 0.025) % 1, speedKmh: 140 }]);
  }
  for (let i = 1; i <= 25; i++) {
    taDir.update(0.04, [{ progress: (0.01 + i * 0.025) % 1, speedKmh: 180 }]);
  }
  assert.ok(taDir.score > 0, `expected positive TA score, got ${taDir.score}`);
  assert.equal(taDir.medal, 'bronze');
  assert.equal(taDir.modeState.provisionalMedal, true);
  assert.equal(taDir.modeState.championshipPoints, null);

  // N1 quota (3 bronze): 2 race wins + 1 provisional TA completes N1.
  const progress = { medals: { 'N1-1': taDir.medal, 'N1-2': 'gold', 'N1-4': 'bronze' } };
  assert.equal(isSeriesComplete(n1, progress), true);
  assert.equal(evaluateMedal({ family: 'timetrial', thresholds: { gold: 90000, silver: 95000, bronze: 100000 } }, 92000).medal, 'silver');
});

test('P2-4: career championship race uses series points scale (10, not 25) and only when finished', () => {
  const track = makeCurvedCircuit(1000);
  const t1 = seriesByCode('T1');
  const table = Array.from({ length: 10 }, (_, i) => pointsForPosition(t1, i + 1));
  const dir = new RaceDirector({
    mode: 'race',
    laps: 1,
    countdownSec: 0,
    career: { seriesCode: t1.code, seriesName: t1.name, kind: t1.kind, eventId: 'T1-1' },
    pointsTable: table,
  }, track, [
    { index: 0, name: 'Player', isPlayer: true },
    { index: 1, name: 'AI', isPlayer: false },
  ]);

  // Mid-race (unfinished): prime behind start line, cross into lap 1.
  dir.update(0.1, [{ progress: 0.99, speedKmh: 100 }, { progress: 0.985, speedKmh: 90 }]);
  dir.update(0.1, [{ progress: 0.01, speedKmh: 100 }, { progress: 0.0, speedKmh: 90 }]);
  assert.equal(dir.medal, null);
  assert.equal(dir.modeState.championshipPoints, null);

  // Complete 1 lap cleanly in P1 without triggering progress-jump anti-cheat.
  for (let i = 1; i <= 105; i++) {
    const p0 = (0.01 + i * 0.01) % 1;
    const p1 = (0.0 + i * 0.008) % 1;
    dir.update(0.2, [{ progress: p0, speedKmh: 180 }, { progress: p1, speedKmh: 144 }]);
    if (dir.phase === 'finished') break;
  }
  assert.equal(dir.phase, 'finished');
  assert.equal(dir.medal, 'gold');
  assert.equal(dir.modeState.championshipPoints, 10, 'T1 win must award 10 pts, not 25');
});

test('P2-6 & P2-7: vehicle.reset keeps y/grade and slope gravity projects onto vehicle heading', () => {
  const v = new Vehicle(CAR, { abs: true, tc: true, autoGear: true, stability: 0 });
  const s = v.reset(10, 20, 0, { y: 55, grade: 0.1 });
  assert.equal(s.y, 55);
  assert.equal(s.grade, 0.1);
  // Stepping on the same elevation keeps it at 55 (no pull down to 0).
  const s2 = v.step(1 / 60, { throttle: 0, brake: 1, steer: 0 }, {
    surface: 'asphalt', grip: 1, y: 55, grade: 0.1, heading: 0,
  });
  assert.ok(Math.abs(s2.y - 55) < 0.01, `expected y ~55, got ${s2.y}`);

  // Compare uphill (heading === road heading) vs flat vs downhill (heading === road heading + PI).
  const run = (heading, grade, roadHeading) => {
    const car = new Vehicle(CAR, { abs: true, tc: true, autoGear: true, stability: 0 });
    car.reset(0, 0, heading, { y: 0, grade });
    for (let i = 0; i < 60; i++) {
      car.step(1 / 60, { throttle: 1, brake: 0, steer: 0 }, {
        surface: 'asphalt', grip: 1, y: 0, grade, heading: roadHeading,
      });
    }
    return car.state.speedMs;
  };
  const flat = run(0, 0, 0);
  const uphill = run(0, 0.12, 0);
  const downhill = run(Math.PI, 0.12, 0);
  assert.ok(uphill < flat - 0.5, `uphill (${uphill}) should be slower than flat (${flat})`);
  assert.ok(downhill > flat + 0.5, `downhill (${downhill}) should be faster than flat (${flat})`);
});
