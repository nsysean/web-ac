// Delta bar pure helpers (T5-A4): reference cycling, delta conversion,
// PB trace geometry, lap-end splash model. DOM factories not exercised.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DELTA_MODES, nextDeltaMode, effectiveDeltaMode, deltaModeLabel,
  referenceMsForMode, convertDeltaMs, appendTraceSample, traceScaleMs,
  tracePoints, pointsToPolyline, completeSectors, classifySector,
  lapSplashModel, splashOpacity, formatDeltaMs,
} from '../src/ui/deltaBar.js';

const refs = { bestMs: 60000, lastMs: 62000, sessionMs: 59000 };

test('mode cycle order best -> last -> session -> best, shift reverses', () => {
  assert.deepEqual(DELTA_MODES, ['best', 'last', 'session']);
  assert.equal(nextDeltaMode('best', refs), 'last');
  assert.equal(nextDeltaMode('last', refs), 'session');
  assert.equal(nextDeltaMode('session', refs), 'best');
  assert.equal(nextDeltaMode('best', refs, -1), 'session');
  assert.equal(nextDeltaMode('bogus', refs), 'last'); // unknown treated as best
});

test('cycle skips modes with no reference lap yet', () => {
  const onlyBest = { bestMs: 60000, lastMs: null, sessionMs: null };
  assert.equal(nextDeltaMode('best', onlyBest), 'best');
  assert.equal(nextDeltaMode('last', { bestMs: 60000, sessionMs: 59000 }), 'session');
  assert.equal(effectiveDeltaMode('last', onlyBest), 'best');
  assert.equal(effectiveDeltaMode('session', refs), 'session');
  assert.equal(referenceMsForMode('last', refs), 62000);
  assert.equal(referenceMsForMode('session', {}), null);
  assert.equal(deltaModeLabel('session', refs), 'Session Best 0:59.000');
  assert.equal(deltaModeLabel('last', {}), 'Last --:--.---');
});

test('convertDeltaMs: identity for best/missing, exact at the line', () => {
  assert.equal(convertDeltaMs(-500, { bestMs: 60000, refMs: 60000 }), -500);
  assert.equal(convertDeltaMs(-500, {}), -500);
  assert.equal(convertDeltaMs(null, { bestMs: 60000, refMs: 62000 }), null);
  // At the line elapsed=lap time: delta vs last = 59500-62000.
  assert.equal(convertDeltaMs(-500, {
    elapsedMs: 59500, bestMs: 60000, refMs: 62000, progress: 1,
  }), -2500);
  // Halfway, on best pace (delta 0, elapsed 30000): vs 62s last = -1000.
  assert.equal(convertDeltaMs(0, {
    elapsedMs: 30000, bestMs: 60000, refMs: 62000, progress: 0.5,
  }), -1000);
  // Progress-linear fallback without elapsed.
  assert.equal(convertDeltaMs(0, { bestMs: 60000, refMs: 62000, progress: 0.5 }), -1000);
  // Session best faster than own best: delta grows.
  assert.ok(convertDeltaMs(0, {
    elapsedMs: 30000, bestMs: 60000, refMs: 59000, progress: 0.5,
  }) > 0);
});

test('trace samples only extend forwards, step-gated', () => {
  const t = [];
  assert.equal(appendTraceSample(t, { p: 0.1, d: -100, e: 6000 }), true);
  assert.equal(appendTraceSample(t, { p: 0.102, d: -90 }), false); // < step
  assert.equal(appendTraceSample(t, { p: 0.05, d: 0 }), false); // wrong way
  assert.equal(appendTraceSample(t, { p: 0.2, d: 250, e: 12250 }), true);
  assert.equal(appendTraceSample(t, { p: NaN, d: 0 }), false);
  assert.equal(appendTraceSample(t, { p: 1.2, d: 0 }), false);
  assert.equal(t.length, 2);
});

test('trace geometry: distance x, faster up, clamped, auto scale', () => {
  assert.equal(traceScaleMs([{ d: 100 }]), 500);
  assert.equal(traceScaleMs([{ d: -1200 }], [{ d: 300 }]), 1500);
  const pts = tracePoints(
    [{ p: 0, d: 0 }, { p: 0.5, d: -500 }, { p: 1, d: 5000 }],
    { width: 392, height: 44, scaleMs: 1000 },
  );
  assert.deepEqual(pts[0], { x: 0, y: 22 }); // zero line centre
  assert.equal(pts[1].x, 196);
  assert.ok(pts[1].y < 22); // faster = up
  assert.equal(pts[2].y, 42); // clamped to +scale (height/2 + 20)
  assert.equal(pointsToPolyline(pts).split(' ').length, 3);
  assert.deepEqual(tracePoints(null), []);
});

test('completeSectors fills final sector from lap time only', () => {
  assert.deepEqual(completeSectors([15000, 15000, 15000, null], 60500),
    [15000, 15000, 15000, 15500]);
  assert.deepEqual(completeSectors([15000, null, null, null], 60000),
    [15000, null, null, null]); // earlier gap: no invention
  const input = [15000, null];
  completeSectors(input, 30000);
  assert.deepEqual(input, [15000, null]); // no mutation
});

test('sector classification colours', () => {
  assert.equal(classifySector(14900, 15000), 'green');
  assert.equal(classifySector(14900, 15000, { fastestLap: true }), 'purple');
  assert.equal(classifySector(15000, 15000), 'yellow'); // equal is not a PB
  assert.equal(classifySector(15200, 15000), 'yellow');
  assert.equal(classifySector(14900, null), 'green'); // first recorded
  assert.equal(classifySector(14900, 15000, { valid: false }), 'invalid');
  assert.equal(classifySector(null, 15000), 'grey');
});

test('splash: personal best with sector chips and delta', () => {
  const m = lapSplashModel({
    lap: 3, lapTimeMs: 59500, deltaMs: -500,
    sectorsMs: [14800, 14900, 15000, null],
    bestSectorsMs: [15000, 15000, 15000, 15000],
  });
  assert.equal(m.title, 'Personal Best');
  assert.equal(m.tone, 'best');
  assert.equal(m.lapTimeText, '0:59.500');
  assert.equal(m.deltaText, '-0.500s vs Best');
  assert.equal(m.deltaTone, 'faster');
  // S4 filled from lap time: 59500-44700=14800, also a sector PB.
  assert.deepEqual(m.sectors.map((s) => s.tone),
    ['green', 'green', 'yellow', 'green']);
  assert.equal(m.sectors[3].timeText, '14.800');
});

test('splash: session best purple, first lap, slower lap', () => {
  const s = lapSplashModel({
    lap: 2, lapTimeMs: 59000, deltaMs: -1000, fastestLap: true,
    sectorsMs: [14750, 14750, 14750, 14750],
    bestSectorsMs: [15000, 15000, 15000, 15000],
  });
  assert.equal(s.title, 'Session Best');
  assert.ok(s.sectors.every((x) => x.tone === 'purple'));
  const first = lapSplashModel({ lap: 1, lapTimeMs: 62000, deltaMs: null, sectorsMs: [] });
  assert.equal(first.deltaText, 'First timed lap');
  const slow = lapSplashModel({ lap: 4, lapTimeMs: 61500, deltaMs: 1500 });
  assert.equal(slow.title, 'Lap 4');
  assert.equal(slow.deltaTone, 'slower');
});

test('splash: invalid lap struck through, no credit, red sectors', () => {
  const m = lapSplashModel({
    lap: 2, lapTimeMs: 58000, deltaMs: -2000, valid: false,
    sectorsMs: [14500, 14500, 14500, 14500],
    bestSectorsMs: [15000, 15000, 15000, 15000],
  });
  assert.equal(m.title, 'Lap Invalid');
  assert.equal(m.tone, 'invalid');
  assert.equal(m.isBest, false); // fast but invalid never a best
  assert.equal(m.deltaText, 'Invalid — no credit');
  assert.ok(m.sectors.every((x) => x.tone === 'invalid'));
});

test('splash fade timing', () => {
  assert.equal(splashOpacity(0), 1);
  assert.equal(splashOpacity(3500), 1);
  assert.equal(splashOpacity(3800), 0.5);
  assert.equal(splashOpacity(4100), 0);
  assert.equal(splashOpacity(-1), 0);
  assert.equal(formatDeltaMs(0), '±0.000s');
});
