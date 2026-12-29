// Headless director probe (reviewer8 R2): verifies the lapInfo fields the
// HUD delta/flag/sector/minimap channels consume, incl. live inPit update.
import { RaceDirector } from '../../../src/race/director.js';

const track = { checkpoints: [0.25, 0.5, 0.75], lengthM: 1929, width: 12 };
const entries = [
  { index: 0, name: 'Player', isPlayer: true, skill: 1 },
  { index: 1, name: 'Rival', isPlayer: false, skill: 0.9 },
];
const d = new RaceDirector(
  { mode: 'race', laps: 3, totalLaps: 3, opponents: 1, countdownSec: 0 },
  track, entries);
const mk = (progress, surface = 'asphalt', speedKmh = 140) => ({
  x: 0, z: 0, heading: 0, vx: 30, vz: 0, speedKmh,
  progress, lateral: 0, surface,
});
// Grid behind line, run countdown out, then drive laps at 0.02 progress/step.
let p = [0.97, 0.955];
const step = (dt = 0.25, surf = ['asphalt', 'asphalt']) => {
  p = p.map((v, i) => (v + (i === 0 ? 0.005 : 0.0045)) % 1);
  d.update(dt, [mk(p[0], surf[0]), mk(p[1], surf[1])]);
};
for (let i = 0; i < 60; i++) step(); // countdown + into lap 1
console.log('phase', d.phase, 'lapInfo lap1:', JSON.stringify((() => {
  const li = d.lapInfo(0);
  return { lap: li.lap, deltaMs: li.deltaMs, pacing: li.pacingMsPerSec,
    awaitingStart: li.awaitingStart, sector: li.sector,
    sectorCount: li.sectorCount, flag: li.flag, sessionFlag: li.sessionFlag,
    inPit: li.inPit, position: li.position, gapSec: li.gapSec,
    intervalSec: li.intervalSec };
})()));
for (let i = 0; i < 260; i++) step(); // complete lap 1+, into lap 2/3
const li2 = d.lapInfo(0);
console.log('after lap1:', JSON.stringify({
  lap: li2.lap, lastLapMs: li2.lastLapMs, bestLapMs: li2.bestLapMs,
  deltaMs: li2.deltaMs, pacing: li2.pacingMsPerSec,
  currentSectorsMs: li2.currentSectorsMs, bestSectorsMs: li2.bestSectorsMs,
  theoreticalBestMs: li2.theoreticalBestMs, lastLapValid: li2.lastLapValid,
  sector: li2.sector, sectorCount: li2.sectorCount, flag: li2.flag }));
// inPit live update: player enters pit surface mid-race
step(0.25, ['pit', 'asphalt']);
console.log('inPit after pit surface:', d.lapInfo(0).inPit,
  'standings inPit:', d.standings.find((s) => s.isPlayer)?.inPit);
step(0.25, ['asphalt', 'asphalt']);
console.log('inPit after leaving pit:', d.lapInfo(0).inPit);
// Yellow: rival stopped >2s
const e1 = d.entries[1]; e1.stoppedSec = 5;
d._refreshStandings?.(); const liY = d.lapInfo(0);
console.log('yellow seed:', JSON.stringify({
  flag: liY.flag, sessionFlag: liY.sessionFlag, flagSector: liY.flagSector }));
e1.stoppedSec = 0;
// Chequered: leader finished
d._leaderFinishMs = d.raceTimeMs; d._refreshStandings?.();
const liC = d.lapInfo(0);
console.log('chequered seed:', JSON.stringify({
  flag: liC.flag, sessionFlag: liC.sessionFlag }));
console.log('standings rows:', d.standings.map((s) =>
  `${s.position} ${s.name} gap=${s.gapSec} int=${s.intervalSec} prog=${s.progress?.toFixed(3)} tot=${s.totalProgress?.toFixed(3)}`).join(' | '));
