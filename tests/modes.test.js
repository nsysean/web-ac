// Modes scoring tests: drift / time attack / drag / special-event medals.
// Anchors from recon/modes/* (fitted constants, not Kunos internals):
// drift C(19)~19.3k, C(50)~120-125k, gold 25k; TA +819pt gate anchor,
// flat-out ~60pt/gate; drag NHRA tree/RT/ET/trap; medal ratios per family.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DriftScorer, TimeAttackScorer, DragScorer, createModeScorer,
  driftRate, driftLevelCumPts, driftComboMult, timeAttackGate,
  defaultThresholds, normalizeThresholds, evaluateMedal, bestResult,
  isBetterResult, SPECIAL_EVENT_SEED, DRAG_DISTANCES,
} from '../src/race/modes.js';

const DT = 0.1;
function drive(scorer, seconds, state, dt = DT) {
  const events = [];
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const s = typeof state === 'function' ? state(scorer, i) : state;
    events.push(...scorer.update(dt, s));
  }
  return events;
}
const types = (events) => events.map((e) => e.type);

// ---------------------------------------------------------------- drift ---

test('drift: rate grows with angle and speed, zero below thresholds', () => {
  assert.equal(driftRate(5, 80), 0);          // slip too small
  assert.equal(driftRate(40, 10), 0);         // too slow
  const base = driftRate(30, 60);
  assert.ok(driftRate(45, 60) > base, 'more angle, more points');
  assert.ok(driftRate(30, 90) > base, 'more speed, more points');
  assert.ok(driftRate(90, 60) === driftRate(60, 60), 'angle capped at 60deg');
  assert.ok(Math.abs(driftRate(45, 60) - 23.3) < 0.5, 'recon fitted rate ~23pt/s');
  assert.equal(driftComboMult(1), 1);
  assert.equal(driftComboMult(5), 2);
  assert.equal(driftComboMult(100), 10, 'multiplier capped');
});

test('drift: level curve reproduces recon anchors', () => {
  assert.ok(Math.abs(driftLevelCumPts(6) - 2140) < 150);
  assert.ok(Math.abs(driftLevelCumPts(19) - 19300) < 600, 'LEVEL 19 at 19,242 banked');
  const c50 = driftLevelCumPts(50);
  assert.ok(c50 >= 115000 && c50 <= 130000, `L50 ${c50} in guide range 120-125k`);
});

test('drift: chain accrues unbanked, banks on controlled straighten', () => {
  const d = new DriftScorer({ startTimeSec: 120 });
  const ev = drive(d, 4, { slipDeg: 45, speedKmh: 60 });
  assert.ok(types(ev).includes('driftStart'));
  assert.equal(d.phase, 'drifting');
  assert.ok(d.chain > 80 && d.chain < 110, `chain ${d.chain}`);
  assert.equal(d.points, 0, 'nothing banked yet');
  const bankEv = drive(d, 1, { slipDeg: 0, speedKmh: 60 });
  assert.ok(types(bankEv).includes('bank'));
  assert.ok(d.points > 80);
  assert.equal(d.chain, 0);
  assert.equal(d.combo, 0);
  assert.equal(d.phase, 'idle');
});

test('drift: hysteresis holds chain between slipOff and slipOn', () => {
  const d = new DriftScorer({ startTimeSec: 120 });
  drive(d, 2, { slipDeg: 40, speedKmh: 60 });
  const held = d.chain;
  drive(d, 2, { slipDeg: 10, speedKmh: 60 }); // 8 < 10 < 12: no growth, no bank
  assert.equal(d.chain, held);
  assert.equal(d.phase, 'drifting');
  drive(d, 1, { slipDeg: 40, speedKmh: 60 }); // resumes growing
  assert.ok(d.chain > held);
});

test('drift: combo increments on direction change, debounced', () => {
  const d = new DriftScorer({ startTimeSec: 120 });
  drive(d, 1, { slipDeg: 35, speedKmh: 60 });
  assert.equal(d.combo, 1);
  const ev = drive(d, 0.2, { slipDeg: -35, speedKmh: 60 });
  assert.equal(d.combo, 2);
  assert.ok(types(ev).includes('combo'));
  drive(d, 0.2, { slipDeg: 35, speedKmh: 60 }); // flip back too soon (<0.4s on side)
  assert.equal(d.combo, 2, 'rapid wiggle does not farm combo');
  drive(d, 1, { slipDeg: 35, speedKmh: 60 });
  drive(d, 0.5, { slipDeg: -35, speedKmh: 60 });
  assert.equal(d.combo, 3);
  assert.equal(d.bestCombo, 3);
});

test('drift: spin, crash and off-track each void the whole chain', () => {
  for (const [state, reason] of [
    [{ slipDeg: 120, speedKmh: 40 }, 'spin'],
    [{ slipDeg: 40, speedKmh: 60, impactKmh: 30 }, 'crash'],
    [{ slipDeg: 40, speedKmh: 60, wheelsOff: 3 }, 'offTrack'],
    [{ slipDeg: 40, speedKmh: 60, offTrack: true }, 'offTrack'],
    [{ slipDeg: 40, speedKmh: 60, spun: true }, 'spin'],
  ]) {
    const d = new DriftScorer({ startTimeSec: 120 });
    drive(d, 3, { slipDeg: 45, speedKmh: 60 });
    const chain = d.chain;
    assert.ok(chain > 0);
    const ev = d.update(DT, state);
    const voidEv = ev.find((e) => e.type === 'void');
    assert.ok(voidEv, `void on ${reason}`);
    assert.equal(voidEv.reason, reason);
    assert.equal(voidEv.lost, Math.floor(chain));
    assert.equal(d.chain, 0);
    assert.equal(d.combo, 0);
    assert.equal(d.points, 0, 'voided chain never reaches points');
  }
  // 2 wheels off / light tap do not void.
  const d = new DriftScorer({ startTimeSec: 120 });
  drive(d, 2, { slipDeg: 45, speedKmh: 60 });
  d.update(DT, { slipDeg: 45, speedKmh: 60, wheelsOff: 2, impactKmh: 5 });
  assert.ok(d.chain > 0);
  assert.equal(d.phase, 'drifting');
});

test('drift: banking past the level bar levels up and adds time', () => {
  const d = new DriftScorer({ startTimeSec: 60, k: 5 }); // fast accrual for test
  drive(d, 3, { slipDeg: 45, speedKmh: 60 });
  assert.ok(d.bankWouldLevelUp);
  const timeBefore = d.timeLeftSec;
  const ev = drive(d, 1, { slipDeg: 0, speedKmh: 30 });
  const up = ev.find((e) => e.type === 'levelUp');
  assert.ok(up, 'levelUp fired');
  assert.ok(d.level >= 2);
  assert.ok(up.bonusTimeSec >= 10);
  assert.ok(d.timeLeftSec > timeBefore, 'level-up restored time');
});

test('drift: timer zero mid-chain survives; bank without level-up ends run', () => {
  const d = new DriftScorer({ startTimeSec: 2 });
  const ev = drive(d, 3, { slipDeg: 30, speedKmh: 50 });
  assert.ok(types(ev).includes('overtime'));
  assert.equal(d.phase, 'drifting', 'run survives while chain alive');
  assert.equal(d.timeLeftSec, 0);
  const endEv = drive(d, 1, { slipDeg: 0, speedKmh: 50 });
  assert.ok(types(endEv).includes('finished'));
  assert.equal(d.phase, 'finished');
  assert.ok(d.points > 0, 'final chain still banked');
});

test('drift: overtime bank that levels up restores time and continues', () => {
  const d = new DriftScorer({ startTimeSec: 2, k: 5 });
  drive(d, 3, { slipDeg: 45, speedKmh: 60 });
  assert.equal(d.overtime, true);
  drive(d, 1, { slipDeg: 0, speedKmh: 50 });
  assert.equal(d.phase, 'idle');
  assert.equal(d.overtime, false);
  assert.ok(d.timeLeftSec > 0);
});

test('drift: idle timer expiry finishes; NaN state is ignored', () => {
  const d = new DriftScorer({ startTimeSec: 1 });
  d.update(DT, { slipDeg: NaN, speedKmh: Infinity });
  assert.equal(d.chain, 0);
  drive(d, 2, { slipDeg: 0, speedKmh: 0 });
  assert.equal(d.phase, 'finished');
  assert.deepEqual(d.update(DT, { slipDeg: 45, speedKmh: 60 }), []);
});

// ----------------------------------------------------------- time attack ---

function calibrate(ta, sectors = [30, 30, 30]) {
  const ev = [];
  for (const s of sectors) ev.push(...ta.update(DT, { checkpointCrossed: true, sectorTimeSec: s }));
  return ev;
}

test('TA: gate formula anchors (improvement pts, early/late factors)', () => {
  assert.equal(timeAttackGate({ improveSec: 2, clockAtGateSec: 5 }).points, 820); // +819 anchor
  assert.equal(timeAttackGate({ improveSec: 1.5, clockAtGateSec: 5 }).points, 630);
  assert.equal(timeAttackGate({ improveSec: 0, clockAtGateSec: 5 }).points, 60);  // flat-out
  assert.equal(timeAttackGate({ improveSec: -2, clockAtGateSec: 5 }).points, 0);
  assert.equal(timeAttackGate({ improveSec: 2, clockAtGateSec: 1 }).points, Math.round(820 * 0.6));
  assert.equal(timeAttackGate({ improveSec: 2, clockAtGateSec: 20 }).points, Math.round(820 * 0.7));
  const award = timeAttackGate({ improveSec: 2, clockAtGateSec: 5, prevNextSectorSec: 30 });
  assert.ok(Math.abs(award.budgetNextSec - 29.4) < 1e-9, '2% budget shave');
  assert.ok(Math.abs(award.clockAfterSec - (29.4 + 2)) < 1e-9, 'top-up + improvement bonus');
  assert.ok(award.bonusTimeSec > 0);
});

test('TA: lap 1 calibrates (no points), then gates pay for improvement', () => {
  const ta = new TimeAttackScorer({ initialClockSec: 5 });
  assert.equal(ta.phase, 'calibration');
  assert.equal(ta.clockSec, null);
  const ev = calibrate(ta);
  assert.ok(types(ev).includes('calibrated'));
  assert.equal(ta.phase, 'running');
  assert.equal(ta.lap, 2);
  assert.equal(ta.lapsCompleted, 1);
  assert.equal(ta.points, 0, 'calibration earns nothing');
  assert.equal(ta.clockSec, 5);
  assert.equal(ta.bestLapSec, 90);

  const gate = ta.update(DT, { checkpointCrossed: true, sectorTimeSec: 28 });
  const cp = gate.find((e) => e.type === 'checkpoint');
  assert.equal(cp.improveSec, 2);
  assert.equal(cp.points, 820);
  assert.ok(cp.bonusTimeSec > 20, 'clock topped up for next sector');
  assert.equal(ta.points, 820);
  assert.equal(ta.sector, 1);
});

test('TA: default clock is calibration lap x1.1; laps counted, best tracked', () => {
  const ta = new TimeAttackScorer();
  calibrate(ta, [20, 20, 20]);
  assert.ok(Math.abs(ta.clockSec - 66) < 1e-9);
  for (const s of [19, 19, 19]) ta.update(DT, { checkpointCrossed: true, sectorTimeSec: s });
  assert.equal(ta.lapsCompleted, 2);
  assert.equal(ta.lap, 3);
  assert.equal(ta.lastLapSec, 57);
  assert.equal(ta.bestLapSec, 57);
  assert.deepEqual(ta.prevSectorTimesSec, [19, 19, 19]);
});

test('TA: progress feed detects the 3 gates in order', () => {
  const ta = new TimeAttackScorer();
  const ev = [];
  // Two laps at constant pace, progress in 1% steps.
  for (let i = 0; i <= 200; i++) {
    ev.push(...ta.update(0.25, { progress: (i % 100) / 100, speedKmh: 150 }));
  }
  const checkpoints = ev.filter((e) => e.type === 'checkpoint');
  assert.equal(checkpoints.length, 6, '3 gates x 2 laps');
  assert.deepEqual(checkpoints.map((c) => c.sector), [0, 1, 2, 0, 1, 2]);
  assert.equal(ta.lapsCompleted, 2);
  assert.ok(ta.points > 0);
});

test('TA: clock reaching zero before a gate ends the run', () => {
  const ta = new TimeAttackScorer({ initialClockSec: 1 });
  calibrate(ta);
  const ev = drive(ta, 2, { speedKmh: 150 });
  assert.ok(types(ev).includes('finished'));
  assert.equal(ta.phase, 'finished');
  assert.equal(ta.clockSec, 0);
  assert.deepEqual(ta.update(DT, { checkpointCrossed: true, sectorTimeSec: 10 }), []);
});

test('TA: penalties — off-track/contact edge-triggered, too-slow bleeds', () => {
  const ta = new TimeAttackScorer({ initialClockSec: 600 });
  calibrate(ta);
  drive(ta, 1, { speedKmh: 150, offTrack: true });
  assert.equal(ta.penaltyPoints, -50, 'one offence while held off-track');
  drive(ta, 0.5, { speedKmh: 150, offTrack: false });
  drive(ta, 0.5, { speedKmh: 150, wheelsOff: 4 });
  assert.equal(ta.penaltyPoints, -100, 're-armed after returning');
  ta.update(DT, { speedKmh: 150, impactKmh: 40 });
  assert.equal(ta.penaltyPoints, -200, 'contact -100');
  const before = ta.penaltyPoints;
  drive(ta, 4, { speedKmh: 50, onStraight: true }); // grace 2s, then -10/s
  assert.ok(ta.penaltyPoints <= before - 15, `slow bleed ${ta.penaltyPoints}`);
  const afterSlow = ta.penaltyPoints;
  drive(ta, 2, { speedKmh: 50, onStraight: false }); // slow in corners is fine
  assert.equal(ta.penaltyPoints, afterSlow);
  assert.equal(ta.score, ta.points + ta.penaltyPoints);
});

// ------------------------------------------------------------------ drag ---

// Drive a drag round: each lane launches `rt` s after green (or at absolute
// `launchAt` for false starts) and accelerates at constant `accel` m/s^2.
function runDrag(scorer, lanes, maxSec = 40) {
  const events = [];
  let greenAt = null;
  for (let t = 0; t < maxSec && scorer.phase !== 'finished'; t += DT) {
    if (greenAt === null && scorer.phase === 'green') greenAt = scorer.elapsedSec;
    const now = scorer.elapsedSec + DT;
    const state = { lanes: {} };
    for (const [id, spec] of Object.entries(lanes)) {
      const launchAt = spec.launchAt !== undefined ? spec.launchAt
        : greenAt === null ? Infinity : greenAt + (spec.rt ?? 0.2);
      const since = now - launchAt;
      const distanceM = since <= 0 ? 0 : 0.5 * spec.accel * since * since;
      state.lanes[id] = {
        distanceM,
        speedKmh: since <= 0 ? 0 : spec.accel * since * 3.6,
        staged: true, preStaged: true,
      };
    }
    events.push(...scorer.update(DT, state));
  }
  return { events, greenAt };
}

test('drag: sportsman tree, RT/ET/trap/splits, winner by RT+ET', () => {
  const drag = new DragScorer({ holdSec: 0, distanceM: DRAG_DISTANCES.quarterMileM });
  const { events } = runDrag(drag, {
    player: { rt: 0.15, accel: 6 },
    opponent: { rt: 0.35, accel: 6 },
  });
  assert.equal(drag.phase, 'finished');
  assert.ok(types(events).includes('amber'));
  assert.ok(types(events).includes('green'));
  const snap = drag.snapshot();
  const p = snap.lanes.player;
  const o = snap.lanes.opponent;
  assert.ok(Math.abs(p.reactionSec - 0.15) < 0.06, `RT ${p.reactionSec}`);
  assert.ok(Math.abs(o.reactionSec - 0.35) < 0.06, `RT ${o.reactionSec}`);
  const expectedEt = Math.sqrt(2 * DRAG_DISTANCES.quarterMileM / 6); // ~11.58s
  assert.ok(Math.abs(p.etSec - expectedEt) < 0.15, `ET ${p.etSec} vs ${expectedEt}`);
  assert.ok(Math.abs(p.etSec - o.etSec) < 0.1, 'ET excludes reaction time');
  assert.equal(snap.winner, 'player', 'same ET, better RT wins');
  // Trap speed = average over final 66ft, just under finish speed.
  const finishKmh = 6 * expectedEt * 3.6;
  assert.ok(p.trapSpeedKmh < finishKmh && p.trapSpeedKmh > finishKmh * 0.9,
    `trap ${p.trapSpeedKmh} vs finish ${finishKmh}`);
  assert.ok(p.trapSpeedMph > 0);
  assert.deepEqual(p.splits.map((s) => s.distanceM),
    [18.288, 100.584, 201.168, 304.8, 402.336]);
  assert.ok(p.splits[0].etSec < p.splits[4].etSec);
});

test('drag: false start red-lights, clean lane wins, RT negative', () => {
  const drag = new DragScorer({ holdSec: 0, distanceM: 400 });
  // Player leaves at t=1.0; green is ~1.6 (first tick + 1.5 sportsman tree).
  const { events } = runDrag(drag, {
    player: { launchAt: 1.0, accel: 8 },
    opponent: { rt: 0.3, accel: 5 },
  });
  assert.ok(types(events).includes('falseStart'));
  assert.ok(types(events).includes('redLight'));
  const snap = drag.snapshot();
  assert.equal(snap.lanes.player.foul, true);
  assert.ok(snap.lanes.player.reactionSec < 0, 'negative RT = red');
  assert.equal(snap.winner, 'opponent');
  assert.ok(snap.lanes.opponent.etSec > 0, 'clean lane still completes its run');
});

test('drag: both foul — later foul wins (NHRA)', () => {
  const drag = new DragScorer({ holdSec: 0, distanceM: 400 });
  runDrag(drag, {
    player: { launchAt: 0.8, accel: 8 },
    opponent: { launchAt: 1.2, accel: 8 },
  });
  assert.equal(drag.snapshot().winner, 'opponent');
});

test('drag: pro tree greens 0.4s after all ambers together', () => {
  const drag = new DragScorer({ holdSec: 0, tree: 'pro', lanes: ['player'] });
  let amberAt = null; let greenAt = null;
  for (let i = 0; i < 40 && greenAt === null; i++) {
    const ev = drag.update(DT, { lanes: { player: { distanceM: 0, staged: true } } });
    if (amberAt === null && ev.some((e) => e.type === 'amber')) {
      amberAt = drag.elapsedSec;
      assert.equal(drag.ambersLit, 3, 'pro tree: all ambers at once');
    }
    if (ev.some((e) => e.type === 'green')) greenAt = drag.elapsedSec;
  }
  assert.ok(amberAt !== null && greenAt !== null);
  assert.ok(greenAt - amberAt <= 0.4 + DT, `pro delay ${greenAt - amberAt}`);
});

test('drag: stage timeout disqualifies the unstaged lane', () => {
  const drag = new DragScorer({ holdSec: 0, stageTimeoutSec: 2, distanceM: 400 });
  const events = [];
  let greenAt = null;
  for (let t = 0; t < 30 && drag.phase !== 'finished'; t += DT) {
    if (greenAt === null && drag.phase === 'green') greenAt = drag.elapsedSec;
    const since = greenAt === null ? -1 : drag.elapsedSec + DT - (greenAt + 0.2);
    events.push(...drag.update(DT, {
      lanes: {
        player: {
          distanceM: since <= 0 ? 0 : 0.5 * 8 * since * since,
          speedKmh: since <= 0 ? 0 : 8 * since * 3.6, staged: true,
        },
        opponent: { distanceM: -5, staged: false, preStaged: false },
      },
    }));
  }
  assert.ok(types(events).includes('stageTimeout'));
  const snap = drag.snapshot();
  assert.equal(snap.lanes.opponent.disqualified, true);
  assert.equal(snap.winner, 'player');
});

test('drag: series best-of-3, nextRound keeps wins', () => {
  const drag = new DragScorer({ holdSec: 0, bestOf: 3, distanceM: 201.168 });
  runDrag(drag, { player: { rt: 0.1, accel: 8 }, opponent: { rt: 0.4, accel: 6 } });
  assert.equal(drag.wins.player, 1);
  assert.equal(drag.seriesWinner, null);
  drag.nextRound();
  assert.equal(drag.round, 2);
  assert.equal(drag.phase, 'staging');
  assert.equal(drag.wins.player, 1, 'wins survive round reset');
  const { events } = runDrag(drag, { player: { rt: 0.1, accel: 8 }, opponent: { rt: 0.4, accel: 6 } });
  assert.equal(drag.seriesWinner, 'player');
  assert.ok(types(events).includes('seriesWinner'));
});

// ---------------------------------------------------------------- medals ---

test('medals: family threshold derivation matches recon ratios', () => {
  assert.deepEqual(defaultThresholds('drift', 25000), { bronze: 7500, silver: 15000, gold: 25000 });
  assert.deepEqual(defaultThresholds('timeattack', 12000), { bronze: 4800, silver: 7800, gold: 12000 });
  assert.deepEqual(defaultThresholds('hotlap', 84000), { bronze: 87360, silver: 85680, gold: 84000 });
  assert.deepEqual(defaultThresholds('race', 1), { bronze: 3, silver: 2, gold: 1 });
  assert.deepEqual(normalizeThresholds('drift', { gold: 25000 }),
    { bronze: 7500, silver: 15000, gold: 25000 }, '{gold} shorthand expands');
  assert.throws(() => normalizeThresholds('drift', { bronze: 20000, silver: 15000, gold: 25000 }),
    /mis-ordered/);
  assert.throws(() => normalizeThresholds('hotlap', { bronze: 80000, silver: 85000, gold: 84000 }),
    /mis-ordered/);
  assert.throws(() => evaluateMedal({ family: 'nope', gold: 1 }, 1), /unknown/);
});

test('medals: evaluation across families, gaps and invalid results', () => {
  const driftEvent = { family: 'drift', thresholds: defaultThresholds('drift', 25000) };
  assert.equal(evaluateMedal(driftEvent, 26000).medal, 'gold');
  const silver = evaluateMedal(driftEvent, { points: 16000 });
  assert.equal(silver.medal, 'silver');
  assert.equal(silver.nextMedal, 'gold');
  assert.equal(silver.gapToNext, 9000);
  assert.equal(evaluateMedal(driftEvent, 100).medal, null);
  assert.equal(evaluateMedal(driftEvent, 100).nextMedal, 'bronze');

  const hotlap = { family: 'hotlap', thresholds: { gold: 84000, silver: 85000, bronze: 87000 } };
  assert.equal(evaluateMedal(hotlap, { bestLapMs: 83900 }).medal, 'gold');
  const bronze = evaluateMedal(hotlap, { lapSec: 85.5 });
  assert.equal(bronze.medal, 'bronze');
  assert.equal(bronze.gapToNext, 500);
  assert.equal(evaluateMedal(hotlap, { bestLapMs: 80000, valid: false }).medal, null,
    'invalid lap earns no medal');
  assert.equal(evaluateMedal(hotlap, null).medal, null);

  assert.equal(evaluateMedal({ family: 'race', gold: 1 }, { position: 2 }).medal, 'silver');
  assert.equal(evaluateMedal({ family: 'drag', gold: 10 }, { etSec: 10.1 }).medal, 'silver');
  assert.equal(evaluateMedal({ family: 'drag', gold: 10 }, { etSec: 9, foul: true }).medal, null,
    'red light earns no medal');
  assert.equal(evaluateMedal({ family: 'timeattack', gold: 12000 }, { score: 12500 }).medal, 'gold');
});

test('medals: best-result keeping respects direction', () => {
  assert.ok(isBetterResult('drift', 20000, 15000));
  assert.ok(!isBetterResult('drift', 10000, 15000));
  assert.ok(isBetterResult('hotlap', { bestLapMs: 84000 }, { bestLapMs: 85000 }));
  assert.ok(isBetterResult('hotlap', { bestLapMs: 84000 }, null));
  assert.ok(!isBetterResult('hotlap', { bestLapMs: 84000, valid: false }, { bestLapMs: 90000 }));
  assert.equal(bestResult('drift', { points: 100 }, { points: 200 }).points, 200);
  assert.equal(bestResult('drift', { points: 300 }, { points: 200 }).points, 300);
});

test('medals: seed events evaluate; factory builds each scorer', () => {
  for (const event of SPECIAL_EVENT_SEED) {
    const r = evaluateMedal(event, event.thresholds.gold);
    assert.equal(r.medal, 'gold', `${event.id} gold target earns gold`);
    assert.ok(event.thresholdProvenance, 'provenance labelled');
  }
  assert.ok(createModeScorer('drift') instanceof DriftScorer);
  assert.ok(createModeScorer('time-attack') instanceof TimeAttackScorer);
  assert.ok(createModeScorer('drag') instanceof DragScorer);
  assert.throws(() => createModeScorer('race'), /unknown mode/);
  // Scorer snapshots feed medal evaluation directly.
  const d = new DriftScorer({ startTimeSec: 120, k: 50 });
  drive(d, 10, { slipDeg: 45, speedKmh: 80 });
  drive(d, 1, { slipDeg: 0, speedKmh: 80 });
  assert.equal(evaluateMedal(SPECIAL_EVENT_SEED[0], d.snapshot()).medal, 'gold');
});
