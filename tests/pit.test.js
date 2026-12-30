// tests/pit.test.js — pit lane / stop machine / DT-SG serving (round2 T6-A3).
// Director is pure logic: states are {progress, lateral, surface, speedKmh}.
// Track: 4000 m, width 12 (half 6), pit band toward-pit lateral 7.5..14.5,
// lane ds -150..+120 from the line, box at ds +20 (world/track.js defaults).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RaceDirector, resolvePitGeometry, normalizePitPlan, pitServiceDurationSec,
} from '../src/race/director.js';

const LEN = 4000;
const DT = 0.25;

function makeDirector(config = {}, track = {}) {
  const events = [];
  const d = new RaceDirector(
    { mode: 'race', laps: 10, countdownSec: 0, ...config },
    { lengthM: LEN, width: 12, checkpoints: [0.33, 0.66], ...track },
    [{ id: 'p', name: 'Player', isPlayer: true }],
  );
  d.onEvent = (ev) => events.push(ev);
  return { d, events };
}

const prog = (ds) => ((ds / LEN) % 1 + 1) % 1;

// Feed one sample at signed ds (metres from line), lateral, speed.
function feed(d, ds, lateral = 0, speedKmh = 72, extra = {}) {
  d.update(DT, [{ progress: prog(ds), lateral, speedKmh, ...extra }]);
}

// Drive ds from->to in steps, speed matched to step size (no jump-cut).
function drive(d, from, to, lateral = 0, stepM = 5) {
  const dir = Math.sign(to - from) || 1;
  const speedKmh = (stepM / DT) * 3.6;
  for (let ds = from; dir > 0 ? ds <= to : ds >= to; ds += dir * stepM) {
    feed(d, ds, lateral, speedKmh);
  }
}

// Hold position (stopped) for `sec` seconds.
function hold(d, ds, lateral, sec) {
  for (let t = 0; t < sec; t += DT) feed(d, ds, lateral, 0);
}

// Spawn on track before the pit entry, then drive the full lane at
// limiter speed (72 km/h) and out the exit blend back to the track.
function traverseLane(d, { stopInBoxSec = 0 } = {}) {
  drive(d, -400, -160, 0); // approach on track
  drive(d, -155, -150, 5); // entry blend, pit side
  drive(d, -145, 10, 10); // in lane to just before the box
  if (stopInBoxSec > 0) {
    drive(d, 15, 20, 10, 5);
    hold(d, 20, 10, stopInBoxSec);
    drive(d, 25, 115, 10);
  } else {
    drive(d, 15, 115, 10);
  }
  drive(d, 120, 145, 5); // exit blend
  drive(d, 150, 300, 0);
}

test('pit geometry: defaults mirror track.js, pitSide spellings, sparse data', () => {
  const g = resolvePitGeometry({ width: 12, pitSide: 'left' }, {}, LEN);
  assert.equal(g.side, -1);
  assert.equal(g.entryDs, -150);
  assert.equal(g.exitDs, 120);
  assert.equal(g.latMin, 7.5);
  assert.equal(g.latMax, 14.5);
  assert.equal(g.boxDs, 20);
  const bare = resolvePitGeometry({}, {}, LEN);
  assert.equal(bare.side, 1);
  assert.equal(bare.entryDs, -150);
  const explicit = resolvePitGeometry(
    { pit: { entryDs: -200, exitDs: 180, lat0: -8, lat1: -16 }, pitSide: -1 },
    {}, LEN);
  assert.equal(explicit.entryDs, -200);
  assert.equal(explicit.latMin, 8);
  assert.equal(explicit.latMax, 16);
});

test('service duration model: base + max(tyres, fuel) + repairs', () => {
  assert.equal(pitServiceDurationSec(null), 11); // 3 + 8 tyres
  assert.equal(pitServiceDurationSec({ tyres: false }), 0); // no work, no stop
  assert.equal(
    pitServiceDurationSec({ tyres: true, fuelLiters: 40, repair: { body: true } }),
    3 + 14 + 10);
  assert.equal(
    pitServiceDurationSec({ compound: 'NO CHANGE', addLiters: 10 }), 3 + 3.5);
  assert.deepEqual(normalizePitPlan({ repair: true }).repair,
    { body: true, suspension: true, engine: true });
});

test('inPit: geometric, pitSide-aware, surface overrides sparse geometry', () => {
  const { d } = makeDirector({}, { pitSide: 'left' });
  feed(d, -400, 0);
  feed(d, -100, -10); // left lane
  assert.equal(d.lapInfo(0).inPit, true);
  assert.equal(d.lapInfo(0).pitLimiter, true);
  assert.equal(d.lapInfo(0).pitSpeedLimitKmh, 80);
  feed(d, -95, 10); // wrong side: not the lane
  assert.equal(d.lapInfo(0).inPit, false);
  // Surface sampler says pit even with no lateral/geometry match.
  feed(d, 0, 0, 72, { surface: 'pit' });
  assert.equal(d.lapInfo(0).inPit, true);
  // Same ds/lateral on a right-side track is not pit.
  const { d: d2 } = makeDirector({}, { pitSide: 1 });
  feed(d2, -400, 0);
  feed(d2, -100, -10);
  assert.equal(d2.lapInfo(0).inPit, false);
  feed(d2, -95, 10);
  assert.equal(d2.lapInfo(0).inPit, true);
});

test('drive-through: full traversal without stopping serves it', () => {
  const { d, events } = makeDirector();
  feed(d, -500, 0);
  const p = d.issuePenalty(0, 'DT', { reason: 'trackLimits' });
  assert.equal(p.type, 'DT');
  assert.equal(d.lapInfo(0).driveThroughPending, true);
  assert.match(d.lapInfo(0).penalty, /Drive-through/);
  traverseLane(d);
  assert.equal(d.lapInfo(0).driveThroughPending, false);
  assert.equal(d.lapInfo(0).pendingPenalty, null);
  assert.equal(d.standings[0].penaltyTimeSec, 0); // served: no time added
  assert.ok(events.some((e) => e.type === 'pitEnter' && e.viaEntry));
  assert.ok(events.some((e) => e.type === 'pitLimiter' && e.active));
  assert.ok(events.some((e) => e.type === 'penaltyServed'
    && e.penaltyType === 'DT' && e.via === 'driveThrough'));
  assert.ok(events.some((e) => e.type === 'pitExit' && e.servedPenalty));
});

test('drive-through voided by stopping; box service runs and releases', () => {
  const { d, events } = makeDirector();
  feed(d, -500, 0);
  d.issuePenalty(0, 'DT', { reason: 'jumpStart' });
  traverseLane(d, { stopInBoxSec: 14 }); // auto tyre service = 11 s
  assert.equal(d.lapInfo(0).driveThroughPending, true); // stop voided it
  assert.equal(d.lapInfo(0).pitStops, 1);
  assert.ok(events.some((e) => e.type === 'pitServiceStart' && e.kind === 'service'));
  assert.ok(events.some((e) => e.type === 'pitServiceComplete'
    && e.service.tyres === true));
  assert.ok(events.some((e) => e.type === 'pitRelease'));
  assert.ok(events.some((e) => e.type === 'pitExit' && e.stopped));
});

test('mid-lane cut-in does not serve a drive-through', () => {
  const { d } = makeDirector();
  feed(d, -500, 0);
  d.issuePenalty(0, 'DT', {});
  drive(d, -400, -60, 0); // stay on track past the entry
  drive(d, -55, 115, 10); // cut into the lane mid-way, drive out
  drive(d, 120, 300, 0);
  assert.equal(d.lapInfo(0).driveThroughPending, true);
});

test('stop-go: hold in box serves it, service only after the hold', () => {
  const { d, events } = makeDirector({ pitAutoService: false });
  feed(d, -500, 0);
  d.issuePenalty(0, 'SG', { seconds: 10, reason: 'trackLimits' });
  assert.match(d.lapInfo(0).penalty, /Stop-go penalty 10s/);
  drive(d, -400, -160, 0);
  drive(d, -155, 20, 10);
  hold(d, 20, 10, 6);
  assert.equal(d.lapInfo(0).pitState, 'stopGo');
  assert.equal(d.lapInfo(0).pitHold, true);
  assert.ok(d.lapInfo(0).pitServiceRemainingSec > 3);
  hold(d, 20, 10, 6);
  assert.equal(d.lapInfo(0).stopGoPending, false);
  assert.equal(d.lapInfo(0).pitRelease, true);
  assert.ok(events.some((e) => e.type === 'penaltyServed'
    && e.penaltyType === 'SG'));
  assert.equal(d.lapInfo(0).pitStops, 0); // hold is not a service stop
});

test('requested plan: fuel+repair duration, consumed on completion', () => {
  const { d, events } = makeDirector();
  const req = d.requestPitStop(0,
    { tyres: true, fuelLiters: 40, repair: { suspension: true } });
  assert.equal(req.durationSec, 3 + 14 + 12);
  feed(d, -500, 0);
  traverseLane(d, { stopInBoxSec: 32 });
  const done = events.find((e) => e.type === 'pitServiceComplete');
  assert.ok(done);
  assert.equal(done.service.fuelLiters, 40);
  assert.equal(done.service.repair.suspension, true);
  assert.equal(d.lapInfo(0).pitPlan, null);
});

test('leaving the box mid-service aborts; plan survives for retry', () => {
  const { d, events } = makeDirector();
  d.requestPitStop(0, { tyres: true });
  feed(d, -500, 0);
  drive(d, -400, -160, 0);
  drive(d, -155, 20, 10);
  hold(d, 20, 10, 4); // servicing, 11 s total
  assert.equal(d.lapInfo(0).pitState, 'servicing');
  drive(d, 25, 80, 10); // drive off mid-service
  assert.ok(events.some((e) => e.type === 'pitStopAborted'));
  assert.equal(d.lapInfo(0).pitStops, 0);
  assert.ok(d.lapInfo(0).pitPlan); // retry still queued
});

test('unserved DT escalates to SG at deadline, then converts to time', () => {
  const { d, events } = makeDirector({ laps: 20, penaltyServeLaps: 1 });
  feed(d, -100, 0, 180);
  d.issuePenalty(0, 'DT', { reason: 'trackLimits' }); // lap 1, serve by lap 2
  // Drive whole laps on track (12.5 m steps at 180 km/h), never pit.
  const lap = () => { for (let ds = -87.5; ds < LEN - 100; ds += 12.5) feed(d, ds, 0, 180); feed(d, -100, 0, 180); };
  lap(); lap(); lap(); // out-lap crossing + laps 1,2 -> deadline lands
  assert.ok(events.some((e) => e.type === 'penaltyEscalated'));
  assert.equal(d.lapInfo(0).stopGoPending, true);
  lap(); lap(); lap(); // SG window (1 lap) also expires unserved
  assert.equal(d.lapInfo(0).pendingPenalty, null);
  assert.equal(d.standings[0].penaltyTimeSec, 30); // SG 10 + 20 conversion
  assert.ok(events.some((e) => e.type === 'penaltyConverted'));
});

test('pending DT converts to +20 s at the finish', () => {
  const { d } = makeDirector({ laps: 1 });
  feed(d, -100, 0, 180);
  d.issuePenalty(0, 'DT', { reason: 'jumpStart' });
  // Cross the line (lap 1 starts), drive the lap, cross again = finish.
  for (let ds = -87.5; ds < LEN - 100; ds += 12.5) feed(d, ds, 0, 180);
  feed(d, -100, 0, 180);
  feed(d, -50, 0, 180);
  feed(d, 50, 0, 180);
  assert.equal(d.phase, 'finished');
  assert.equal(d.standings[0].penaltyTimeSec, 20);
  assert.equal(d.lapInfo(0).pendingPenalty, null);
});

test('jump start: pending DT, no immediate time, no GO slowdown', () => {
  const { d, events } = makeDirector({ laps: 5, countdownSec: 2 });
  feed(d, -40, 0, 0); // grid slot behind the line
  feed(d, -20, 0, 30); // creep 20 m before lights-out
  assert.ok(events.some((e) => e.type === 'jumpStart'));
  assert.equal(d.lapInfo(0).driveThroughPending, true);
  assert.equal(d.standings[0].penaltyTimeSec, 0);
  for (let t = 0; t < 3; t += DT) feed(d, -20, 0, 0); // lights out
  assert.equal(d.phase, 'running');
  assert.equal(d.lapInfo(0).slowdownActive, false);
  assert.match(d.lapInfo(0).penalty, /Drive-through/);
});

test('pit speeding ladder: +5 s first, drive-through second', () => {
  const { d } = makeDirector();
  feed(d, -500, 0);
  // Visit 1: enter then sustain 100 km/h in the lane past the grace.
  drive(d, -400, -160, 0);
  drive(d, -155, -145, 10);
  for (let ds = -140; ds <= -60; ds += 7) feed(d, ds, 10, 100);
  assert.equal(d.standings[0].penaltyTimeSec, 5);
  drive(d, -55, 115, 10);
  drive(d, 120, 300, 0);
  // Around again (ds wraps through the lap on track, lateral 0).
  drive(d, 400, 1900, 0, 25);
  drive(d, -1975, -160, 0, 25);
  drive(d, -155, -145, 10);
  for (let ds = -140; ds <= -60; ds += 7) feed(d, ds, 10, 100);
  assert.equal(d.lapInfo(0).driveThroughPending, true);
  assert.equal(d.standings[0].penaltyTimeSec, 5); // DT pending, not time yet
});

test('back-to-pits teleport earns no drive-through credit', () => {
  const { d } = makeDirector();
  feed(d, -500, 0);
  d.issuePenalty(0, 'DT', {});
  drive(d, -400, 400, 0, 25);
  assert.equal(d.onBackToPits(0), true);
  feed(d, 20, 10, 0); // spawned in the box
  assert.equal(d.lapInfo(0).inPit, true);
  drive(d, 25, 115, 10);
  drive(d, 120, 300, 0);
  assert.equal(d.lapInfo(0).driveThroughPending, true);
});

test('practice: pit stop works, no penalties issued', () => {
  const { d } = makeDirector({ mode: 'practice', laps: 0 });
  assert.equal(d.issuePenalty(0, 'DT', {}), null);
  feed(d, 20, 10, 0); // spawn in the box
  hold(d, 20, 10, 14);
  assert.equal(d.lapInfo(0).pitStops, 1);
  assert.equal(d.lapInfo(0).pitRelease, true);
});
