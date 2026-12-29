// Race timing / director / AI tests (B5).
// Written against CONTRACT.md while src/race/* is being coded in parallel,
// so property-shape accessors below accept the plausible spellings and both
// seconds / milliseconds where the contract does not pin them down. The
// contracted behaviour itself is asserted strictly: delta negative when
// faster, steer + = right, phase 'countdown' -> 'running', standings sorted
// by race progress, out-lap not timed, wrong-way / teleport invalidates.

import test from 'node:test';
import assert from 'node:assert/strict';

import { LapTimer, formatTime, formatDelta } from '../src/race/timing.js';
import { RaceDirector } from '../src/race/director.js';
import { AIController } from '../src/race/ai.js';

// ---------------------------------------------------------------------------
// Helpers: LapTimer driving + shape-tolerant readers
// ---------------------------------------------------------------------------

const CHECKPOINTS = [0.33, 0.66];

function makeTimer() {
  return new LapTimer(CHECKPOINTS, 1000);
}

function updateTimer(timer, progress, nowMs) {
  const fn =
    timer.update || timer.onProgress || timer.updateProgress ||
    timer.sample || timer.addSample || timer.tick;
  assert.equal(typeof fn, 'function', 'LapTimer needs an update(progress, nowMs)-style method');
  return fn.call(timer, progress, nowMs);
}

// One progress step: advance the fake clock, then feed the sample.
function step(timer, clock, progress, stepMs) {
  clock.t += stepMs;
  return updateTimer(timer, progress, clock.t);
}

// Start before the line (progress 0.90), cross it (out-lap ends, timing
// starts), then drive one full lap back to the line. 100 steps of stepMs
// per lap, so stepMs=600 is a 60.0 s lap. onStep(i, progress, ret) with
// i=10 at the start-line crossing and i=110 at lap completion.
function driveOutLapAndLap(timer, clock, stepMs = 600, onStep = null) {
  updateTimer(timer, 0.9, clock.t);
  for (let i = 1; i <= 110; i++) {
    const progress = ((90 + i) % 100) / 100;
    const ret = step(timer, clock, progress, stepMs);
    if (onStep) onStep(i, progress, ret);
  }
}

// Drive one further full lap from the line. onStep(i, progress, ret),
// i=100 at lap completion.
function driveFullLap(timer, clock, stepMs = 600, onStep = null) {
  for (let i = 1; i <= 100; i++) {
    const progress = (i % 100) / 100;
    const ret = step(timer, clock, progress, stepMs);
    if (onStep) onStep(i, progress, ret);
  }
}

// Cross the line only (out-lap), leaving a timed lap just started.
function driveOutLap(timer, clock, stepMs = 600) {
  updateTimer(timer, 0.9, clock.t);
  for (let i = 1; i <= 10; i++) step(timer, clock, ((90 + i) % 100) / 100, stepMs);
}

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

// Lap/sector times may be stored in seconds (60) or ms (60000); normalise.
function toSeconds(v) {
  if (!isNum(v)) return null;
  return Math.abs(v) > 1000 ? v / 1000 : v;
}

function timeFromValue(v) {
  if (isNum(v)) return toSeconds(v);
  if (v && typeof v === 'object') {
    for (const k of ['time', 'total', 'duration', 'lapTime', 'value', 'ms', 'timeMs']) {
      if (isNum(v[k])) return toSeconds(v[k]);
    }
  }
  return null;
}

function firstTime(timer, keys) {
  for (const k of keys) {
    const t = timeFromValue(timer[k]);
    if (t !== null) return t;
  }
  return null;
}

function lastLapSeconds(timer) {
  const direct = firstTime(timer, [
    'lastLapTime', 'lastLap', 'lastLapMs', 'lastLapTimeMs', 'previousLapTime',
  ]);
  if (direct !== null) return direct;
  for (const k of ['lapTimes', 'laps', 'history', 'completedLapTimes']) {
    const arr = timer[k];
    if (Array.isArray(arr) && arr.length) {
      const t = timeFromValue(arr[arr.length - 1]);
      if (t !== null) return t;
    }
  }
  return null;
}

function bestLapSeconds(timer) {
  return firstTime(timer, [
    'bestLapTime', 'bestLap', 'bestLapMs', 'bestLapTimeMs', 'bestTime', 'fastestLap',
  ]);
}

// Completed-lap count, or null when the timer exposes no readable counter.
function explicitLapCount(timer) {
  for (const k of ['completedLaps', 'lapCount', 'lapsCompleted', 'completedLapCount']) {
    if (isNum(timer[k])) return timer[k];
  }
  for (const k of ['lapTimes', 'completedLapTimes']) {
    if (Array.isArray(timer[k])) return timer[k].length;
  }
  if (Array.isArray(timer.laps) && timer.laps.every((l) => timeFromValue(l) !== null)) {
    return timer.laps.length;
  }
  return null;
}

function validLapCount(timer) {
  for (const k of ['lapTimes', 'laps', 'history']) {
    const arr = timer[k];
    if (Array.isArray(arr) && arr.some((l) => l && typeof l === 'object' && 'valid' in l)) {
      return arr.filter((l) => l && l.valid !== false).length;
    }
  }
  return explicitLapCount(timer);
}

// Current-lap validity: true / false / null (not exposed).
function lapValidity(timer) {
  for (const k of ['valid', 'currentLapValid', 'isValid', 'lapValid', 'validLap']) {
    if (typeof timer[k] === 'boolean') return timer[k];
  }
  for (const k of ['invalid', 'invalidated', 'currentLapInvalid']) {
    if (typeof timer[k] === 'boolean') return !timer[k];
  }
  for (const k of ['currentLap', 'lap']) {
    const v = timer[k];
    if (v && typeof v === 'object' && typeof v.valid === 'boolean') return v.valid;
  }
  return null;
}

function deltaSeconds(timer, clock) {
  if (typeof timer.deltaMs === 'function' && clock) { const v = timer.deltaMs(clock.t); if (isNum(v)) return v / 1000; }
  let v = null;
  for (const k of ['delta', 'deltaMs', 'deltaToBest', 'deltaTime', 'currentDelta', 'liveDelta']) {
    if (isNum(timer[k])) { v = timer[k]; break; }
    if (timer[k] && typeof timer[k] === 'object' && isNum(timer[k].delta)) {
      v = timer[k].delta; break;
    }
  }
  if (v === null && typeof timer.getDelta === 'function') {
    const g = timer.getDelta();
    if (isNum(g)) v = g;
  }
  if (v === null) return null;
  return Math.abs(v) > 30 ? v / 1000 : v; // ms vs s
}

// Sector evidence channels: update() return events, callbacks, a sector-times
// array filling up, or a current-sector index advancing.
function sectorSnapshot(timer) {
  let best = { count: 0, times: [] };
  for (const k of ['sectorTimes', 'currentSectorTimes', 'sectors', 'sectorSplits', 'splits', 'currentSectors']) {
    const arr = timer[k];
    if (!Array.isArray(arr)) continue;
    const times = arr.map(timeFromValue).filter((t) => t !== null);
    if (times.length > best.count) best = { count: times.length, times };
  }
  return best;
}

function collectSectorEvents(ret, sink) {
  if (ret === null || ret === undefined) return;
  if (Array.isArray(ret)) { for (const r of ret) collectSectorEvents(r, sink); return; }
  if (typeof ret === 'string') {
    if (/sector/i.test(ret)) sink.push({ index: null });
    return;
  }
  if (typeof ret === 'object') {
    const type = String(ret.type ?? ret.event ?? ret.kind ?? '');
    if (/sector/i.test(type)) {
      const idx = [ret.sector, ret.sectorIndex, ret.index].find(isNum);
      sink.push({ index: idx ?? null });
    }
    if (Array.isArray(ret.events)) collectSectorEvents(ret.events, sink);
  }
}

// ---------------------------------------------------------------------------
// formatTime / formatDelta
// ---------------------------------------------------------------------------

test('formatTime renders sub-minute, minute and hour bands', () => {
  assert.match(formatTime(0), /0\.000/);
  assert.match(formatTime(9125), /9\.125/); // ms input per CONTRACT
  assert.match(formatTime(59500), /59\.500?/);
  assert.doesNotMatch(formatTime(59500), /^1:/);
  assert.match(formatTime(83250), /^1:23\.250?$/);
  assert.match(formatTime(600500), /^10:00\.500?$/);
  const hour = formatTime(3723250); // 1:02:03.250 or 62:03.250
  assert.match(hour, /03\.250?$/);
  assert.match(hour, /^(1:02|62):/);
});

test('formatTime renders a placeholder for null / invalid input', () => {
  for (const bad of [null, undefined, NaN, Infinity, -Infinity]) {
    const out = formatTime(bad);
    assert.equal(typeof out, 'string', `formatTime(${bad}) should be a string`);
    assert.doesNotMatch(out, /NaN|Infinity/);
    assert.doesNotMatch(out, /\d/, `placeholder for ${bad} should carry no digits, got "${out}"`);
  }
});

test('formatDelta keeps the sign and placeholders null', () => {
  const neg = formatDelta(-1250);
  assert.match(neg, /^-/);
  assert.match(neg, /1\.25/);
  const pos = formatDelta(1250);
  assert.doesNotMatch(pos, /^-/);
  assert.match(pos, /1\.25/);
  assert.match(formatDelta(0), /0/);
  for (const bad of [null, undefined, NaN]) {
    const out = formatDelta(bad);
    assert.equal(typeof out, 'string');
    assert.doesNotMatch(out, /NaN/);
    assert.doesNotMatch(out, /\d/);
  }
});

// ---------------------------------------------------------------------------
// LapTimer
// ---------------------------------------------------------------------------

test('LapTimer: out-lap is not timed, full lap time is correct', () => {
  const timer = makeTimer();
  const clock = { t: 0 };
  let countAtLine = 'unset';
  driveOutLapAndLap(timer, clock, 600, (i) => {
    if (i === 10) countAtLine = explicitLapCount(timer); // just crossed the line
  });
  if (countAtLine !== null && countAtLine !== 'unset') {
    assert.equal(countAtLine, 0, 'crossing the line after the out-lap must not record a lap');
  }
  const last = lastLapSeconds(timer);
  assert.notEqual(last, null, 'a completed lap time should be readable');
  assert.ok(Math.abs(last - 60) <= 1.5, `lap time ${last}s, expected ~60s`);
  const count = explicitLapCount(timer);
  if (count !== null) assert.ok(count >= 1, `expected >=1 completed lap, got ${count}`);
  const valid = lapValidity(timer);
  if (valid !== null) assert.equal(valid, true, 'a clean lap should be valid');
});

test('LapTimer: sectors fire in order during a lap', () => {
  const timer = makeTimer();
  const clock = { t: 0 };
  const events = [];
  // Callback channels, if the implementation offers them.
  try { timer.onSector = (...a) => collectSectorEvents({ type: 'sector', sector: a[0] }, events); } catch { /* read-only */ }
  try { timer.onSectorComplete = (...a) => collectSectorEvents({ type: 'sector', sector: a[0] }, events); } catch { /* read-only */ }
  if (typeof timer.on === 'function') {
    for (const name of ['sector', 'sectorComplete']) {
      try { timer.on(name, (e) => collectSectorEvents(e ?? { type: 'sector' }, events)); } catch { /* ignore */ }
    }
  }

  let maxSnapshot = { count: 0, times: [] };
  let lastSectorIndex = null;
  let sectorIndexTransitions = 0;

  driveOutLapAndLap(timer, clock, 600, (i, progress, ret) => {
    if (i <= 10 || i >= 110) return; // timed lap only, before the finish crossing
    collectSectorEvents(ret, events);
    const snap = sectorSnapshot(timer);
    if (snap.count > maxSnapshot.count) maxSnapshot = snap;
    const idx = [timer.currentSector, timer.sectorIndex].find(isNum);
    if (idx !== undefined) {
      if (lastSectorIndex !== null && idx !== lastSectorIndex) sectorIndexTransitions++;
      lastSectorIndex = idx;
    }
  });

  const eventIndices = events.map((e) => e.index).filter(isNum);
  const distinctEventSectors = new Set(eventIndices).size;
  const fired =
    events.length >= 2 || distinctEventSectors >= 2 ||
    maxSnapshot.count >= 2 || sectorIndexTransitions >= 2;
  assert.ok(
    fired,
    `expected >=2 sector completions before lap end; events=${events.length} ` +
    `snapshot=${maxSnapshot.count} indexTransitions=${sectorIndexTransitions}`,
  );
  // Order: sector indices never go backwards.
  for (let i = 1; i < eventIndices.length; i++) {
    assert.ok(eventIndices[i] >= eventIndices[i - 1],
      `sector indices out of order: ${eventIndices.join(',')}`);
  }
  // Sector times, when exposed, are sane fractions of a 60 s lap
  // (durations ~20 s each, or cumulative splits ~20/40 s).
  if (maxSnapshot.times.length >= 2) {
    for (const t of maxSnapshot.times) {
      assert.ok(t > 1 && t < 70, `implausible sector time ${t}s`);
    }
  }
});

test('LapTimer: best lap updates and delta is negative when faster', () => {
  const timer = makeTimer();
  const clock = { t: 0 };
  driveOutLapAndLap(timer, clock, 600); // 60 s lap sets the reference
  const bestBefore = bestLapSeconds(timer);
  assert.notEqual(bestBefore, null, 'best lap should be set after the first timed lap');
  assert.ok(Math.abs(bestBefore - 60) <= 1.5, `best ${bestBefore}s, expected ~60s`);

  // Second lap at 500 ms/step = 50 s: delta must go clearly negative.
  let minDelta = null;
  driveFullLap(timer, clock, 500, (i, progress) => {
    if (progress < 0.35 || progress > 0.95) return;
    const d = deltaSeconds(timer, clock);
    if (d !== null && (minDelta === null || d < minDelta)) minDelta = d;
  });
  assert.notEqual(minDelta, null, 'a live delta should be readable during the lap');
  assert.ok(minDelta < -0.5, `delta ${minDelta}s while ~5s up on the lap, expected negative`);
  assert.ok(minDelta > -20, `delta ${minDelta}s is implausibly large`);

  const bestAfter = bestLapSeconds(timer);
  assert.notEqual(bestAfter, null);
  assert.ok(Math.abs(bestAfter - 50) <= 1.5, `best ${bestAfter}s, expected ~50s after faster lap`);
  assert.ok(bestAfter < bestBefore, 'best lap must improve');
});

// Shared assertion for invalidation: either the lap is flagged invalid as
// soon as the offence happens, or completing it earns no valid-lap credit
// (no new valid lap counted and best lap untouched).
function assertInvalidated(timer, clock, flagAfterOffence, validBefore, bestBefore, completeLap) {
  completeLap();
  const validAfter = validLapCount(timer);
  const bestAfter = bestLapSeconds(timer);
  const noCredit =
    (validBefore !== null && validAfter !== null && validAfter === validBefore) ||
    (bestBefore === null && bestAfter === null) ||
    (bestBefore !== null && bestAfter !== null && Math.abs(bestAfter - bestBefore) < 0.01);
  assert.ok(
    flagAfterOffence === false || noCredit,
    `lap should be invalidated: flag=${flagAfterOffence} valid ${validBefore}->${validAfter} ` +
    `best ${bestBefore}->${bestAfter}`,
  );
}

test('LapTimer: driving the wrong way invalidates the lap', () => {
  const timer = makeTimer();
  const clock = { t: 0 };
  driveOutLap(timer, clock);
  const validBefore = validLapCount(timer);
  const bestBefore = bestLapSeconds(timer);

  for (let i = 1; i <= 40; i++) step(timer, clock, i / 100, 600); // to 0.40
  for (let i = 39; i >= 15; i--) step(timer, clock, i / 100, 600); // backwards to 0.15
  const flag = lapValidity(timer);

  assertInvalidated(timer, clock, flag, validBefore, bestBefore, () => {
    for (let i = 16; i <= 99; i++) step(timer, clock, i / 100, 600);
    step(timer, clock, 0, 600);
  });
});

test('LapTimer: a progress jump (teleport / cut) invalidates the lap', () => {
  const timer = makeTimer();
  const clock = { t: 0 };
  driveOutLap(timer, clock);
  const validBefore = validLapCount(timer);
  const bestBefore = bestLapSeconds(timer);

  for (let i = 1; i <= 5; i++) step(timer, clock, i / 100, 600); // to 0.05
  step(timer, clock, 0.85, 600); // teleport past both checkpoints
  const flag = lapValidity(timer);

  assertInvalidated(timer, clock, flag, validBefore, bestBefore, () => {
    for (let i = 86; i <= 99; i++) step(timer, clock, i / 100, 600);
    step(timer, clock, 0, 600);
  });
});

// ---------------------------------------------------------------------------
// RaceDirector
// ---------------------------------------------------------------------------

function makeDirector() {
  const track = {
    sampleSurface: (x, z) => ({
      progress: ((x % 1000) + 1000) % 1000 / 1000,
      lateral: 0,
      surface: 'asphalt',
    }),
    checkpoints: [0.33, 0.66],
    lengthM: 1000,
  };
  const config = {
    mode: 'race', laps: 3, totalLaps: 3, opponents: 2,
    countdown: 3, countdownSec: 3, countdownSeconds: 3,
    trackId: 'test', carId: 'test', weather: 'clear', timeOfDay: 'day',
  };
  const entries = [
    { id: 0, name: 'Alpha', isPlayer: true, ai: false, skill: 0.8, carId: 'test', color: '#ff0000' },
    { id: 1, name: 'Bravo', isPlayer: false, ai: true, skill: 0.8, carId: 'test', color: '#00ff00' },
    { id: 2, name: 'Charlie', isPlayer: false, ai: true, skill: 0.8, carId: 'test', color: '#0000ff' },
  ];
  // Progress 0.10 / 0.50 / 0.30 on the fake 1000 m track.
  const states = [100, 500, 300].map((x, i) => ({
    x, z: 0, heading: 0, vx: 0, vz: 0, speed: 0, speedKmh: 0,
    rpm: 1000, gear: 1, index: i, id: i, name: entries[i].name,
  }));
  return { director: new RaceDirector(config, track, entries), entries, states };
}

function phaseOf(director) {
  return typeof director.phase === 'function' ? director.phase() : director.phase;
}

function standingsOf(director) {
  const s = typeof director.standings === 'function'
    ? director.standings()
    : director.standings;
  assert.ok(Array.isArray(s), 'standings should be an array');
  return s;
}

function standingEntryIndex(entry, entries) {
  if (isNum(entry)) return entry;
  if (!entry || typeof entry !== 'object') return null;
  for (const k of ['index', 'entryIndex', 'i', 'id']) {
    if (isNum(entry[k]) && entry[k] >= 0 && entry[k] < entries.length) return entry[k];
  }
  const byRef = entries.indexOf(entry.entry ?? entry);
  if (byRef >= 0) return byRef;
  const name = entry.name ?? entry.entry?.name;
  const byName = entries.findIndex((e) => e.name === name);
  return byName >= 0 ? byName : null;
}

function runCountdown(director, states) {
  for (let i = 0; i < 80 && phaseOf(director) !== 'running'; i++) {
    director.update(0.25, states); // up to 20 s of countdown
  }
}

test('RaceDirector: countdown phase, then running after dt steps', () => {
  const { director, states } = makeDirector();
  assert.equal(phaseOf(director), 'countdown');
  runCountdown(director, states);
  assert.equal(phaseOf(director), 'running');
});

test('RaceDirector: standings are ordered by race progress', () => {
  const { director, entries, states } = makeDirector();
  runCountdown(director, states);
  assert.equal(phaseOf(director), 'running');
  for (let i = 0; i < 5; i++) director.update(0.1, states);

  const standings = standingsOf(director);
  assert.equal(standings.length, entries.length);
  const order = standings.map((s) => standingEntryIndex(s, entries));
  assert.deepEqual(order, [1, 2, 0],
    `progress 0.50/0.30/0.10 should rank Bravo, Charlie, Alpha; got ${order}`);
  standings.forEach((s, i) => {
    if (s && typeof s === 'object' && isNum(s.position)) {
      assert.equal(s.position, i + 1, 'position field should match standings order');
    }
  });
});

test('RaceDirector: lapInfo(i) returns a sane timing shape', () => {
  const { director, states } = makeDirector();
  runCountdown(director, states);
  for (let i = 0; i < 5; i++) director.update(0.1, states);

  assert.equal(typeof director.lapInfo, 'function', 'director.lapInfo(i) is in the contract');
  const recognised = [
    'lap', 'currentLap', 'lapCount', 'completedLaps', 'position',
    'lastLapTime', 'lastLap', 'bestLapTime', 'bestLap', 'currentLapTime',
    'delta', 'sector', 'sectorTimes', 'valid', 'progress', 'gap', 'finished',
  ];
  for (let i = 0; i < 3; i++) {
    const info = director.lapInfo(i);
    assert.ok(info && typeof info === 'object', `lapInfo(${i}) should return an object`);
    const present = recognised.filter((k) => k in info);
    assert.ok(present.length >= 2,
      `lapInfo(${i}) should expose timing fields, got keys: ${Object.keys(info).join(',')}`);
    const lap = [info.lap, info.currentLap].find(isNum);
    if (lap !== undefined) assert.ok(lap >= 0 && lap <= 3, `lap ${lap} out of range`);
    for (const k of ['lastLapTime', 'lastLap', 'bestLapTime', 'bestLap', 'currentLapTime']) {
      if (k in info) {
        assert.ok(info[k] === null || isNum(info[k]),
          `lapInfo(${i}).${k} should be null or a number, got ${info[k]}`);
      }
    }
  }
  const leader = director.lapInfo(1); // Bravo, progress 0.50
  if (isNum(leader.position)) assert.equal(leader.position, 1);
});

// ---------------------------------------------------------------------------
// AIController — circular racing line, radius 200 m, points every ~10 m
// ---------------------------------------------------------------------------

function makeCircleLine(speedAt = () => 40) {
  const radius = 200;
  const n = 126; // circumference ~1257 m -> ~10 m spacing
  const line = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    line.push({
      x: Math.cos(a) * radius,
      z: Math.sin(a) * radius,
      speed: speedAt(i, (i / n) * Math.PI * 2 * radius),
    });
  }
  return line;
}

function aiState(x, z, heading, speed, dirX, dirZ) {
  return {
    x, z, heading,
    vx: dirX * speed, vz: dirZ * speed,
    speed, speedKmh: speed * 3.6,
    rpm: 6000, gear: 3, steeringAngle: 0,
    slipAngleF: 0, slipAngleR: 0, wheelSpin: [0, 0, 0, 0],
    gLat: 0, gLong: 0, fuel: 50, damage: 0,
  };
}

function aiInput(ai, state) {
  const input = ai.update(state, [], 1 / 60);
  assert.ok(input && typeof input === 'object', 'AI update should return an input object');
  for (const k of ['throttle', 'brake', 'steer']) {
    assert.ok(isNum(input[k]), `input.${k} should be a number, got ${input[k]}`);
  }
  assert.ok(input.steer >= -1.001 && input.steer <= 1.001, `steer ${input.steer} out of -1..1`);
  assert.ok(input.throttle >= -0.001 && input.throttle <= 1.001, `throttle ${input.throttle} out of 0..1`);
  assert.ok(input.brake >= -0.001 && input.brake <= 1.001, `brake ${input.brake} out of 0..1`);
  return input;
}

// Heading convention is pinned by CONTRACT.md / vehicle.js / ai.js:
// heading 0 faces -Z, forward = (sin h, -cos h), steer + = right. So a
// travel direction (dx, dz) has heading atan2(dx, -dz); at (200, 0) on
// this line (points generated with angle a increasing) travel is +Z and
// heading is PI. Do NOT auto-detect the convention from a single update:
// the AI rate-limits steer output, so on the first step every wrong
// convention saturates at the same |steer| cap and ties with the right
// one (that tie is what made the inside-offset steer come out +0.056 and
// the slow-zone brake read 0 — test bugs, not AI bugs).
function headingFor(dx, dz) {
  return Math.atan2(dx, -dz);
}

// Feed the same state for several steps so output smoothing/rate limits
// settle and the returned input is the AI's actual target, not the
// first-step ramp (steer is capped near 0.056 on step one). The state is
// frozen, which is fine for sign/magnitude assertions: the controller
// targets depend on position/heading/speed, not on elapsed travel.
function aiSettled(ai, state, steps = 30) {
  let input = null;
  for (let i = 0; i < steps; i++) input = aiInput(ai, state);
  return input;
}

test('AI: on the racing line heading tangent -> small steer, throttle on', () => {
  // Regression guard for the pinned convention: +Z travel is heading PI.
  assert.ok(Math.abs(Math.abs(headingFor(0, 1)) - Math.PI) < 1e-9,
    `headingFor(0, 1) should be PI, got ${headingFor(0, 1)}`);
  const ai = new AIController(0.85, makeCircleLine(() => 40), { startDelay: 0, seed: 7 });
  const input = aiSettled(ai, aiState(200, 0, headingFor(0, 1), 10, 0, 1));
  assert.ok(Math.abs(input.steer) < 0.45,
    `steer ${input.steer} should be small on the line`);
  assert.ok(input.throttle > 0, `throttle ${input.throttle} should be > 0 below target speed`);
  assert.ok(input.brake < 0.05,
    `brake ${input.brake} should be off below target speed on a fast line`);
});

test('AI: offset from the line steers back toward it (correct sign)', () => {
  // Travelling +Z at (x, 0) with heading PI; right hand points toward -X
  // (the circle centre). Outside the line (x=212) the line is to the
  // right -> steer > 0 (+ = right). Inside the line (x=188) the line is
  // to the left -> steer < 0. Settled inputs, so magnitudes are the
  // controller target (~0.6), not the first-step rate cap (~0.056).
  const heading = headingFor(0, 1);
  const onLine = aiSettled(
    new AIController(0.85, makeCircleLine(() => 40), { startDelay: 0, seed: 7 }),
    aiState(200, 0, heading, 12, 0, 1),
  );
  const outside = aiSettled(
    new AIController(0.85, makeCircleLine(() => 40), { startDelay: 0, seed: 7 }),
    aiState(212, 0, heading, 12, 0, 1),
  );
  assert.ok(outside.steer > 0.1,
    `outside the line, steer ${outside.steer} should be positive (toward the line)`);
  const inside = aiSettled(
    new AIController(0.85, makeCircleLine(() => 40), { startDelay: 0, seed: 7 }),
    aiState(188, 0, heading, 12, 0, 1),
  );
  assert.ok(inside.steer < -0.1,
    `inside the line, steer ${inside.steer} should be negative (toward the line)`);
  assert.ok(inside.steer < onLine.steer && onLine.steer < outside.steer,
    `steer should order inside < on-line < outside, got ` +
    `${inside.steer} / ${onLine.steer} / ${outside.steer}`);
});

test('AI: slow target speed ahead -> brake', () => {
  // Target speed drops to 6 m/s from ~10 m ahead for the next ~200 m;
  // approaching at 35 m/s the AI must be braking already. A few settled
  // steps (0.1 s, ~3.5 m of travel) let the brake ramp reach its target
  // while still short of the slow zone.
  const line = makeCircleLine((i) => (i >= 1 && i <= 20 ? 6 : 40));
  const ai = new AIController(0.9, line, { startDelay: 0, seed: 7 });
  const input = aiSettled(ai, aiState(200, 0, headingFor(0, 1), 35, 0, 1), 6);
  assert.ok(input.brake > 0.2,
    `brake ${input.brake} should be well > 0 approaching a 6 m/s zone at 35 m/s`);
  assert.ok(input.throttle < 0.05,
    `throttle ${input.throttle} should be off while braking for the slow zone`);
});
