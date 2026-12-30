import test from 'node:test';
import assert from 'node:assert/strict';
import { RaceDirector } from '../src/race/director.js';

function race(config = {}) {
  return new RaceDirector({ mode: 'race', laps: 3, rng: () => 0.5, ...config },
    { lengthM: 1000 }, [{ id: 'player', isPlayer: true }]);
}

const sample = (metres = 0, speedKmh = 0) => [{ progress: metres / 1000, speedKmh }];
const near = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-7, `${a} vs ${b}`);

function advance(d, seconds, dt = 0.1) {
  const ticks = Math.floor(seconds / dt);
  for (let i = 0; i < ticks; i++) d.update(dt, sample());
  const tail = seconds - ticks * dt;
  if (tail > 1e-10) d.update(tail, sample());
}

for (const dt of [0.05, 0.1, 1 / 120]) {
  test(`red boundaries and GO at dt=${dt}`, () => {
    const d = race();
    const events = [];
    d.onEvent = e => {
      if (e.type === 'lights' || e.type === 'go') events.push(e);
    };
    assert.deepEqual(d.startLights, { lit: 0, total: 5, state: 'ready' });
    assert.equal(d.countdownSec, 7);
    const probe = race();
    advance(probe, 1.19, dt);
    assert.equal(probe.startLights.state, 'ready');
    assert.equal(probe.lightsLit, 0);
    for (let red = 1; red <= 5; red++) {
      advance(d, (red === 1 ? 1.2 : 1) - dt, dt);
      assert.equal(d.lightsLit, red - 1);
      d.update(dt, sample());
      assert.equal(d.lightsLit, red);
      assert.equal(d.startLights.state, red === 5 ? 'hold' : 'red');
      near(d.countdownElapsedSec, red + 0.2);
    }
    advance(d, 1.6 - dt, dt);
    assert.equal(d.goAtMs, null);
    d.update(dt, sample());
    assert.equal(d.phase, 'running');
    assert.deepEqual(events.map(e => e.type === 'go' ? 'go' : [e.state, e.lit]), [
      ['ready', 0], ['red', 1], ['red', 2], ['red', 3], ['red', 4],
      ['hold', 5], ['out', 0], 'go',
    ]);
    [0, 1200, 2200, 3200, 4200, 5200, 6800, 6800].forEach((ms, i) => near(events[i].atMs, ms));
    assert.equal(events.at(-2).atMs, d.goAtMs);
    assert.equal(events.at(-1).atMs, d.goAtMs);
  });
}

test('hold endpoints, midpoint and seeded range', () => {
  for (const [rng, total] of [[0, 5.4], [0.5, 6.8], [1, 8.2]]) {
    const d = race({ rng: () => rng });
    near(d.startHoldSec, total - 5.2);
    near(d.countdownTotalSec, total);
    advance(d, total - 0.1);
    assert.equal(d.phase, 'countdown');
    d.update(0.1, sample());
    assert.equal(d.phase, 'running');
    near(d.goAtMs, total * 1000);
  }
  for (let seed = 1; seed <= 256; seed++) {
    const hold = race({ rng: undefined, seed }).startHoldSec;
    assert.ok(hold >= 0.2 && hold <= 3);
  }
});

test('GO carries overshoot and ignores legal motion in the crossing tick', () => {
  const d = race();
  advance(d, 6.79);
  d.update(0.25, sample(1, 12));
  near(d.raceTimeMs, 240);
  near(d.countdownElapsedSec, 6.8);
  assert.equal(d.entries[0].jumpStart, false);
});

for (const [startRule, laps, seconds] of [
  ['locked', 3, 0], ['time5', 3, 5], ['teleport', 3, 30],
  ['driveThrough', 3, 10], ['driveThrough', 4, 20],
]) {
  test(`jump threshold and penalty for ${startRule}, ${laps} laps`, () => {
    const d = race({ startRule, laps });
    const events = [];
    d.onEvent = e => events.push(e);
    d.update(0.1, sample());
    d.update(0.1, sample(0.49));
    assert.equal(d.entries[0].jumpStart, false);
    d.update(0.1, sample(0.51));
    assert.equal(d.entries[0].jumpStart, true);
    assert.equal(events.find(e => e.type === 'jumpStart').seconds, seconds);
    assert.deepEqual(events.filter(e => e.type === 'penalty').map(e => e.seconds),
      seconds ? [seconds] : []);
    assert.equal(d.entries[0].penaltyTimeSec, startRule === 'driveThrough' ? 0 : seconds);
  });
}

test('reaction is the first running sample above 8 km/h', () => {
  const d = race({ countdownSec: 3 });
  const e = d.entries[0];
  d.update(0.1, sample(0, 15));
  assert.equal(e.reactionMs, null);
  advance(d, 2.9);
  assert.equal(d.phase, 'running');
  near(d.goAtMs, 3000);
  d.update(0.1, sample(0, 8));
  assert.equal(e.reactionMs, null);
  d.update(0.1, sample(0, 9));
  assert.equal(e.reactionMs, d.raceTimeMs);
  d.update(0.1, sample(0, 25));
  near(e.reactionMs, 200);
});

test('immediate starts have no lights', () => {
  for (const config of [{ mode: 'practice' }, { mode: 'quali' }, { mode: 'timetrial' },
    { startLights: false }]) {
    const d = race(config);
    assert.equal(d.phase, 'running');
    assert.deepEqual(d.startLights, { lit: 0, total: 0, state: 'off' });
    assert.equal(d.countdownTotalSec, 0);
    assert.equal(d.goAtMs, null);
  }
});
