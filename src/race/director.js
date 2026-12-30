// race/director.js — session/race direction: countdown, laps, checkpoints,
// standings, gaps, wrong-way and cut detection, finish classification.
// Pure logic, node-testable: must NOT import three (CONTRACT.md).
//
//   new RaceDirector(config, track, entries)
//     config  { mode:'race'|'practice'|'timetrial'|'quali', laps, opponents,
//               qualiMinutes (default 5), countdownSec (race; default = AC lights sequence), ... }
//               aliases accepted: quickRace, hotlap/timeTrial, qualifying.
//     track   built track { sampleSurface(x,z)->{progress,lateral,surface},
//               checkpoints:[progress...], lengthM, width? }
//               progress is 0..1 around the lap, 0 = start/finish line.
//     entries [{ id, name, isPlayer, carId, color }]  (grid order)
//
//   director.update(dt, states)   states aligned with entries:
//               { x, z, speedKmh, progress?, lateral?, surface? }
//               Missing progress/lateral are sampled from the track.
//               Returns standings. dt is seconds (clamped to 0.25).
//   director.phase          'countdown' | 'running' | 'finished'
//   director.countdownSec   integer 3..0 during countdown, else 0
//   director.startLights    { lit, total, state } dark housing 1.2 s, then
//                           5 reds at 1.0 s intervals, random hold 0.2-1.5 s,
//                           all out together = GO (no green, vanilla AC).
//                           Explicit countdownSec instead fixes the total
//                           (reds fill evenly, hold capped inside it).
//                           state: 'red'|'hold'|'out'|'off'.
//                           config: startHoldSec (fixed), holdMinSec/
//                           holdMaxSec, randomHold:false, seed/rng,
//                           startRule:'driveThrough'(default)|'locked'|
//                           'time5'|'teleport', penalties:'casual'(default)
//                           |'strict'|'off', raceOverTimeSec (default 180),
//                           qualiOvertimePct (default 120), pitSpeedKmh (80).
//   director.flag           session flag: 'green'|'yellow'|'chequered'|null
//   director.sessionBestLapMs / sessionBestIndex   fastest valid lap
//   director.classification final-order rows (= standings once finished;
//                           time penalties applied, DSQ last, DNF/status)
//   director.raceTimeMs     session clock (runs only in 'running')
//   director.timeRemainingMs  quali only, else null
//   director.standings      [{ index,id,name,isPlayer,carId,color,position,
//               lap,totalLaps,bestLapMs,lastLapMs,currentLapMs,deltaMs,
//               sector,gapSec,finished,finishTimeMs,invalidLap,penalty,
//               wrongWay,totalProgress }]
//   director.lapInfo(i)     per-entry detail (i defaults to the player):
//               { index,name,isPlayer,lap,totalLaps,currentLapMs,lastLapMs,
//                 bestLapMs,deltaMs,sector,sectorCount,position,gapSec,
//                 finished,finishTimeMs,invalidLap,penalty,penaltySec,
//                 wrongWay,progress,totalProgress,lateral,surface,speedKmh,
//                 completedLaps }   times/gap are null until known.
//   director.onEvent        assignable callback; receives
//               {type:'countdown',seconds} {type:'go'} {type:'lap',index,lap,
//               lapTimeMs,bestLapMs,invalid} {type:'sector',index,sector,
//               sectorTimeMs} {type:'invalid',index,reason,lap}
//               {type:'penalty',index,seconds,reason}
//               {type:'wrongWay',index,wrongWay}
//               {type:'finish',index,position,finishTimeMs}
//               {type:'sessionEnd',mode,standings}
//               {type:'lights',lit,total,state} {type:'jumpStart',index}
//               {type:'flag',flag,sector,index?} {type:'finalLap',index}
//               {type:'chequered',index} {type:'fastestLap',index,lapTimeMs}
//               {type:'penaltyCleared',index} {type:'disqualified',index,reason}
//               {type:'qualiOvertime',deadlineMs}
//
// Modes:
//   race      start-lights countdown, config.laps laps (default 3). Session ends
//             when the player finishes or every AI has finished; unfinished
//             cars are classified by total progress at that moment.
//   practice  no countdown, no finish, free laps; leaderboard by best lap.
//   timetrial no countdown; best lap is the point. Finishes after
//             config.laps counted laps if laps > 0, else runs open-ended.
//   quali     no countdown; timed session (config.qualiMinutes, default 5),
//             best valid lap decides the order; ends when the clock expires.
//
// Lap counting: progress is unwrapped per entry (totalProgress =
// lapsOffset + progress). Cars gridded behind the line (progress > 0.5)
// start at offset -1, so crossing the line begins lap 1; a lap is only
// counted (and timed) once a full lap from the line is completed, so
// out-laps from the pits / mid-track spawns never pollute best laps.
// A lap whose checkpoints were skipped (progress jump / cut across the
// infield) is not counted at the line: the car must do the lap again.
// Cutting (off-track surface / beyond track edge at speed while gaining,
// or a progress jump) invalidates the current lap. In a race it also
// raises a 5 s slowdown (lapInfo.penalty text / slowdownSec; cleared early
// by slowing right down — the give-back) and a track-limits warning;
// every 4th warning (3rd in strict) adds a drive-through converted to
// +20 s on the classification. Practice/quali/TT: lap invalid only, as AC.
// Movement >0.5 m before lights-out is a jump start (penalty per startRule).
// Sustained wrong-way (>100 m and >5 s in a race) is a black flag / DSQ.
// Quali: at the clock, cars on a flying lap get 120% of the session-best
// lap to finish it. Race: leader's finish starts the overtime window;
// classification then applies time penalties, DSQ last.

import { LapTimer } from './timing.js';

const PENALTY_SEC = 5;
const DEFAULT_LENGTH_M = 4000;

function finite(v, fallback = null) {
  // Number(null) === 0 would turn "no value" into a real zero: timer
  // delta/pacing nulls became fake 0 (delta stuck at ±0.000, pacing
  // "even"), and config defaults (startLights etc.) never applied.
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function frac(v) { return ((v % 1) + 1) % 1; }

function normalizeMode(mode) {
  const m = String(mode || 'race').toLowerCase().replace(/[\s_-]/g, '');
  if (m === 'practice' || m === 'freepractice') return 'practice';
  if (m === 'timetrial' || m === 'hotlap' || m === 'timeattack') return 'timetrial';
  if (m === 'quali' || m === 'qualifying' || m === 'qualification') return 'quali';
  return 'race'; // 'race', 'quickrace', anything unknown
}

// Checkpoints as sorted unique progress values strictly inside the lap.
// Values > 1.5 are read as metres along the lap. The start line itself
// (0 / 1) is not a checkpoint.
function sanitizeCheckpoints(raw, lengthM) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const c of raw) {
    let v = finite(c);
    if (v === null) continue;
    if (v > 1.5) v = v / lengthM;
    v = frac(v);
    if (v < 0.02 || v > 0.98) continue;
    if (!out.some((o) => Math.abs(o - v) < 1e-4)) out.push(v);
  }
  return out.sort((a, b) => a - b);
}

export class RaceDirector {
  constructor(config = {}, track = {}, entries = []) {
    this.config = config || {};
    this.track = track || {};
    this.mode = normalizeMode(this.config.mode);

    const lapsCfg = Math.floor(finite(this.config.laps, 0));
    this.totalLaps = this.mode === 'race' ? (lapsCfg > 0 ? lapsCfg : 3)
      : this.mode === 'timetrial' ? (lapsCfg > 0 ? lapsCfg : null)
        : null; // practice / quali: open-ended laps

    const qualiMin = finite(
      this.config.qualiMinutes ?? this.config.qualifyingMinutes
      ?? this.config.timeLimitMinutes ?? this.config.sessionMinutes, 5);
    // Explicit 0 = open-ended quali; absent/invalid = 5 min.
    this.qualiMs = qualiMin === 0 ? null : (qualiMin > 0 ? qualiMin : 5) * 60000;
    const practiceMin = finite(this.config.practiceMinutes, 0);
    this.practiceMs = practiceMin > 0 ? practiceMin * 60000 : null; // open by default
    this.qualiOvertimePct = clamp(finite(this.config.qualiOvertimePct, 120), 100, 300);
    this.raceOverTimeMs = Math.max(0, finite(this.config.raceOverTimeSec, 180)) * 1000;
    this.pitSpeedKmh = clamp(finite(this.config.pitSpeedKmh, 80), 30, 120);
    this.penaltiesMode = ['off', 'strict'].includes(this.config.penalties)
      ? this.config.penalties : 'casual';
    this.startRule = ['locked', 'time5', 'teleport'].includes(this.config.startRule)
      ? this.config.startRule : 'driveThrough';
    this.sessionBestLapMs = null;
    this.sessionBestIndex = null;
    this.flag = null;
    this.flagSector = null;
    this._leaderFinishMs = null;
    this._qualiOvertimeDeadlineMs = null;

    let lengthM = finite(this.track.lengthM ?? this.config.trackLengthM);
    if (lengthM === null && finite(this.track.lengthKm) !== null) {
      lengthM = this.track.lengthKm * 1000;
    }
    if (lengthM === null) lengthM = finite(this.track.length);
    if (lengthM !== null && lengthM > 0 && lengthM < 100) lengthM *= 1000; // km
    this.lengthM = lengthM > 100 ? lengthM : DEFAULT_LENGTH_M;

    this.checkpoints = sanitizeCheckpoints(this.track.checkpoints, this.lengthM);
    // Sector timing still wants splits on a track with no checkpoints;
    // the checkpoint gate (lap not counted) only applies to real ones.
    const timerCheckpoints = this.checkpoints.length
      ? this.checkpoints : [1 / 3, 2 / 3];

    const list = Array.isArray(entries) ? entries : [];
    this.entries = list.map((e, i) => {
      let timer = null;
      try { timer = new LapTimer(timerCheckpoints); } catch { timer = null; }
      return {
        index: i,
        id: e?.id ?? i,
        name: e?.name ?? `Car ${i + 1}`,
        isPlayer: !!e?.isPlayer,
        carId: e?.carId ?? null,
        color: e?.color ?? null,
        timer,
        seen: false,
        progress: 0, lateral: 0, surface: null, speedKmh: 0,
        offset: 0, totalProgress: 0,
        completedLaps: 0, lapStartMs: null, prevLapStartMs: null,
        lastCrossingMs: -Infinity, lastCrossingCompleted: false,
        nextCpAbs: Infinity, sectorHits: 0, lastSectorMs: null,
        lastLapMs: null, bestLapMs: null,
        invalidLap: false, penaltyUntilMs: -Infinity, penaltyReason: null,
        finished: false, finishTimeMs: null, timerDone: false,
        position: i + 1, gapSec: null, intervalSec: null,
        lapsBehind: 0, intervalLaps: 0, gridPosition: i + 1,
        x: null, z: null, gridProgress: null,
        wrongWay: false, wrongWaySec: 0, wrongWayDistM: 0, cutSec: 0,
        cuts: 0, warnings: 0, penaltyTimeSec: 0, penalties: [],
        jumpStart: false, reactionMs: null,
        disqualified: false, dsqReason: null, status: 'running',
        lapHistory: [], flag: null, blueUntilMs: -Infinity,
        inPit: false, pitSpeedingSec: 0,
        slowSec: 0, stoppedSec: 0, maxSpeedKmh: 0, qualiDone: false,
        finalLapAnnounced: false,
      };
    });
    this.hasPlayer = this.entries.some((e) => e.isPlayer);
    this.playerIndex = this.hasPlayer
      ? this.entries.findIndex((e) => e.isPlayer) : 0;

    this._lightsTotal = this.config.startLights === false ? 0
      : clamp(Math.round(finite(this.config.startLights, 5)), 0, 5);
    // Start lights (vanilla AC, recon hud/minimap-flags-penalties-pit §6):
    // dark housing get-ready, 5 reds at 1.0 s intervals, random hold
    // 0.2-3.0 s (recon hud §6) with all five lit, all extinguish together = GO (no green).
    // An explicit countdownSec (tests/tools) keeps the old contract: total
    // is exactly that, reds fill evenly, hold carved out (capped at 40%).
    const cdExplicit = finite(this.config.countdownSec ?? this.config.countdownSeconds);
    let hold = 0;
    if (this.mode === 'race' && this._lightsTotal > 0) {
      const fixed = finite(this.config.startHoldSec);
      if (fixed !== null) hold = Math.max(0, fixed);
      else if (this.config.randomHold !== false) {
        const lo = Math.max(0, finite(this.config.holdMinSec, 0.2));
        const hi = Math.max(lo, finite(this.config.holdMaxSec, 3.0));
        hold = lo + this._rng() * (hi - lo);
      }
    }
    if (cdExplicit !== null) {
      this._countdownRemaining = this.mode === 'race' && cdExplicit > 0 ? cdExplicit : 0;
      this._lightsReadySec = null; // legacy even-fill pacing
      if (this._countdownRemaining > 0) hold = Math.min(hold, this._countdownRemaining * 0.4);
      else hold = 0;
    } else if (this.mode === 'race' && this._lightsTotal > 0) {
      this._lightsReadySec = Math.max(0, finite(this.config.lightsReadySec, 1.2));
      this._lightsIntervalSec = Math.max(0.1, finite(this.config.lightsIntervalSec, 1.0));
      this._countdownRemaining = this._lightsReadySec
        + (this._lightsTotal - 1) * this._lightsIntervalSec + hold;
    } else {
      this._lightsReadySec = null;
      this._countdownRemaining = 0;
      hold = 0;
    }
    this._countdownTotal = this._countdownRemaining;
    this._holdSec = hold;
    this._lightsLit = 0;
    this._lightsState = this._countdownTotal > 0 && this._lightsTotal > 0 ? 'red' : 'off';
    this.phase = this._countdownRemaining > 0 ? 'countdown' : 'running';
    this._lastCountdownEmitted = null;
    this.raceTimeMs = 0;
    this.onEvent = null;
    this._pending = [];
    this._sessionEndEmitted = false;

    for (const e of this.entries) this._timerReset(e, 0);
    this._refreshStandings();
  }

  _rng() {
    if (typeof this.config.rng === 'function') {
      const v = Number(this.config.rng());
      return Number.isFinite(v) ? clamp(v, 0, 1) : 0.5;
    }
    if (this._rngState === undefined) {
      const seedCfg = finite(this.config.seed);
      let seed = Math.floor(seedCfg !== null ? seedCfg : Math.random() * 4294967296) >>> 0;
      if (!seed) seed = 0x9e3779b9;
      this._rngState = seed;
    }
    // mulberry32; unseeded = random hold each start, config.seed/rng pins it.
    this._rngState = (this._rngState + 0x6d2b79f5) >>> 0;
    let t = this._rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  get startLights() {
    return { lit: this._lightsLit, total: this._lightsTotal, state: this._lightsState };
  }

  get lightsLit() { return this._lightsLit; }

  get countdownSec() {
    return this.phase === 'countdown'
      ? Math.max(0, Math.ceil(this._countdownRemaining)) : 0;
  }

  get countdownRemainingSec() {
    return this.phase === 'countdown' ? Math.max(0, this._countdownRemaining) : 0;
  }

  get timeRemainingMs() {
    if (this.mode === 'quali' && this.qualiMs !== null) {
      return Math.max(0, this.qualiMs - this.raceTimeMs);
    }
    if (this.mode === 'practice' && this.practiceMs !== null) {
      return Math.max(0, this.practiceMs - this.raceTimeMs);
    }
    return null;
  }

  get overtimeRemainingMs() {
    return this._qualiOvertimeDeadlineMs !== null
      ? Math.max(0, this._qualiOvertimeDeadlineMs - this.raceTimeMs) : null;
  }

  get classification() { return this.standings; }

  // Grid order for the next session (quali result -> race grid).
  get gridOrder() { return this.standings.map((r) => r.index); }

  get standings() {
    this._refreshStandings();
    return this._sorted.map((e) => ({
      index: e.index, id: e.id, name: e.name, isPlayer: e.isPlayer,
      carId: e.carId, color: e.color, position: e.position,
      lap: this._displayLap(e), totalLaps: this.totalLaps,
      bestLapMs: e.bestLapMs, lastLapMs: e.lastLapMs,
      currentLapMs: this._currentLapMs(e), deltaMs: this._deltaMs(e),
      sector: this._sector(e), gapSec: e.gapSec,
      intervalSec: e.intervalSec, lapsBehind: e.lapsBehind,
      gapLaps: e.lapsBehind, intervalLaps: e.intervalLaps,
      gridPosition: e.gridPosition,
      positionDelta: e.gridPosition - e.position,
      completedLaps: e.completedLaps, laps: e.completedLaps,
      totalTimeMs: e.finishTimeMs !== null
        ? e.finishTimeMs + e.penaltyTimeSec * 1000 : null,
      finished: e.finished, finishTimeMs: e.finishTimeMs,
      invalidLap: e.invalidLap, invalid: e.invalidLap,
      penalty: this._penaltyActive(e),
      penaltyText: this._penaltyText(e),
      penaltySec: Math.max(0, (e.penaltyUntilMs - this.raceTimeMs) / 1000),
      penaltyTimeSec: e.penaltyTimeSec,
      warnings: e.warnings, cuts: e.cuts,
      jumpStart: e.jumpStart, disqualified: e.disqualified,
      dnf: e.status === 'dnf' || e.status === 'dsq',
      status: e.status, flag: e.flag, inPit: e.inPit,
      fastestLap: this.sessionBestIndex === e.index
        && this.sessionBestLapMs !== null,
      wrongWay: e.wrongWay, totalProgress: e.totalProgress,
      progress: e.progress, lateral: e.lateral, surface: e.surface,
      speedKmh: e.speedKmh, x: e.x, z: e.z,
    }));
  }

  get results() { return this.standings; }

  lapInfo(i) {
    const e = this.entries[i ?? this.playerIndex];
    if (!e) return null;
    this._refreshStandings();
    return {
      index: e.index, name: e.name, isPlayer: e.isPlayer,
      lap: this._displayLap(e), totalLaps: this.totalLaps,
      completedLaps: e.completedLaps,
      currentLapMs: this._currentLapMs(e),
      lastLapMs: e.lastLapMs, bestLapMs: e.bestLapMs,
      deltaMs: this._deltaMs(e),
      // Reviewer8: pacing = d(delta)/dt (bar colour), awaitingStart = out lap
      // (hide delta), sector times for purple/green/yellow sector chips.
      pacingMsPerSec: this._timerValue(e, 'deltaMs') !== null
        ? this._timerValue(e, 'pacingMsPerSec') : null,
      awaitingStart: e.lapStartMs === null,
      outLap: e.lapStartMs === null,
      lastLapValid: e.timer ? e.timer.lastLapValid : null,
      currentSectorsMs: e.timer ? [...e.timer.currentLapSectorsMs] : [],
      bestSectorsMs: e.timer ? [...e.timer.bestSectorsMs] : [],
      theoreticalBestMs: e.timer ? e.timer.theoreticalBestMs : null,
      sector: this._sector(e),
      sectorCount: this.checkpoints.length ? this.checkpoints.length + 1 : 3,
      lastSectorMs: e.lastSectorMs,
      position: e.position, gapSec: e.gapSec,
      finished: e.finished, finishTimeMs: e.finishTimeMs,
      totalTimeMs: e.finishTimeMs !== null
        ? e.finishTimeMs + e.penaltyTimeSec * 1000 : null,
      invalidLap: e.invalidLap, invalid: e.invalidLap, lapInvalid: e.invalidLap,
      // penalty is the banner text while a slowdown runs, else false
      // (standings.penalty stays boolean). Slow down to clear it early.
      penalty: this._penaltyActive(e) ? this._penaltyText(e) : false,
      penaltyActive: this._penaltyActive(e),
      slowdownActive: this._penaltyActive(e),
      slowdownSec: Math.max(0, (e.penaltyUntilMs - this.raceTimeMs) / 1000),
      penaltySec: Math.max(0, (e.penaltyUntilMs - this.raceTimeMs) / 1000),
      penaltyReason: this._penaltyActive(e) ? e.penaltyReason : null,
      penaltyTimeSec: e.penaltyTimeSec, penalties: [...e.penalties],
      warnings: e.warnings, cuts: e.cuts,
      jumpStart: e.jumpStart, reactionMs: e.reactionMs,
      disqualified: e.disqualified, status: e.status,
      flag: e.flag, sessionFlag: this.flag, flagSector: this.flagSector,
      inPit: e.inPit, pitSpeedKmh: this.pitSpeedKmh,
      finalLap: this.mode === 'race' && this.totalLaps !== null
        && !e.finished && e.completedLaps === this.totalLaps - 1
        && e.lapStartMs !== null,
      sessionBestLapMs: this.sessionBestLapMs,
      fastestLap: this.sessionBestIndex === e.index
        && this.sessionBestLapMs !== null,
      intervalSec: e.intervalSec, lapsBehind: e.lapsBehind,
      gridPosition: e.gridPosition,
      positionDelta: e.gridPosition - e.position,
      lapHistory: [...e.lapHistory],
      timeRemainingMs: this.timeRemainingMs,
      overtimeRemainingMs: this.overtimeRemainingMs,
      startLights: this.startLights,
      wrongWay: e.wrongWay, wrongWayDistM: Math.round(e.wrongWayDistM),
      progress: e.progress, totalProgress: e.totalProgress,
      lateral: e.lateral, surface: e.surface, speedKmh: e.speedKmh,
      x: e.x, z: e.z,
    };
  }

  update(dt, states) {
    dt = clamp(finite(dt, 0), 0, 0.25);
    if (this.phase === 'finished') return this.standings;
    this._collectEvents = true;
    const list = Array.isArray(states) ? states : [];

    if (this.phase === 'countdown') {
      // Track grid placement so offsets/checkpoints are primed at GO.
      this.entries.forEach((e, i) => {
        const s = this._sample(list[i], e);
        if (s) {
          this._placeOnGrid(e, s);
          this._checkJumpStart(e, s);
        }
      });
      const shown = Math.ceil(this._countdownRemaining);
      if (shown !== this._lastCountdownEmitted && shown > 0) {
        this._lastCountdownEmitted = shown;
        this._emit({ type: 'countdown', seconds: shown, value: shown });
      }
      this._countdownRemaining -= dt;
      this._updateLights();
      if (this._countdownRemaining <= 0) {
        this._countdownRemaining = 0;
        this.phase = 'running';
        this.raceTimeMs = 0;
        this._lightsLit = 0;
        this._lightsState = 'out';
        for (const e of this.entries) {
          e.lapStartMs = null; e.invalidLap = false;
          e.wrongWaySec = 0; e.cutSec = 0;
          // Jump-start slowdown runs from lights-out; others start clean.
          e.penaltyUntilMs = e.jumpStart && this.penaltiesMode !== 'off'
            && this.startRule !== 'locked' ? PENALTY_SEC * 1000 : -Infinity;
          if (e.jumpStart) e.penaltyReason = 'jumpStart';
          this._timerReset(e, 0);
        }
        this._emit({
          type: 'lights', lit: 0, total: this._lightsTotal, state: 'out',
        });
        this._emit({ type: 'countdown', seconds: 0, value: 0 });
        this._emit({ type: 'go', seconds: 0, holdSec: this._holdSec });
        this._emit({ type: 'flag', flag: 'green', sector: null });
      }
      this._refreshStandings();
      this._collectEvents = false;
      return this.standings;
    }

    this.raceTimeMs += dt * 1000;
    this._pending = [];
    this.entries.forEach((e, i) => this._process(e, list[i], dt));
    this._refreshStandings();
    // Flush events after standings so finish/lap carry a fresh position.
    const pending = this._pending;
    this._pending = [];
    for (const ev of pending) {
      const e = this.entries[ev.index];
      if (e && ev.position === undefined) ev.position = e.position;
      this._emit(ev);
    }

    if (this.mode === 'quali' && this.qualiMs !== null
      && this.raceTimeMs >= this.qualiMs) {
      // AC quali overtime: cars on a flying lap get 120% of the
      // session-best lap to finish it; everyone else is done at the clock.
      if (this._qualiOvertimeDeadlineMs === null) {
        for (const e of this.entries) {
          if (e.lapStartMs === null) e.qualiDone = true;
        }
        this._qualiOvertimeDeadlineMs = this.sessionBestLapMs !== null
          ? this.qualiMs + (this.qualiOvertimePct / 100) * this.sessionBestLapMs
          : this.raceTimeMs;
        if (this._qualiOvertimeDeadlineMs > this.raceTimeMs
          && this.entries.some((e) => !e.qualiDone)) {
          this._emit({
            type: 'qualiOvertime',
            deadlineMs: this._qualiOvertimeDeadlineMs,
          });
        }
      }
      const allDone = this.entries.every((e) => e.qualiDone);
      if (allDone || this.raceTimeMs >= this._qualiOvertimeDeadlineMs) {
        this._finishTimedSession();
      }
    } else if (this.mode === 'practice' && this.practiceMs !== null
      && this.raceTimeMs >= this.practiceMs) {
      this._finishTimedSession();
    } else if (this.mode === 'race') {
      const playerDone = this.hasPlayer
        && this.entries[this.playerIndex].finished;
      const allDone = this.entries.length > 0
        && this.entries.every((e) => e.finished || e.disqualified);
      // After the leader's chequered flag, the rest get the overtime
      // window to finish their lap before being classified as they run.
      const overtimeDone = this._leaderFinishMs !== null
        && this.raceTimeMs >= this._leaderFinishMs + this.raceOverTimeMs;
      if (playerDone || allDone || overtimeDone) this._endSession();
    } else if (this.mode === 'timetrial' && this.totalLaps !== null
      && this.entries.some((e) => e.finished)) {
      this._endSession();
    }

    this._refreshStandings();
    this._collectEvents = false;
    return this.standings;
  }

  // ---- internals -------------------------------------------------------

  _emit(ev) {
    if (typeof this.onEvent === 'function') {
      try { this.onEvent(ev); } catch { /* listener errors must not kill the race */ }
    }
  }

  _finishTimedSession() {
    this._refreshStandings();
    for (const e of this._sorted) {
      if (!e.finished) {
        e.finished = true;
        e.finishTimeMs = this.raceTimeMs;
        if (!e.disqualified) e.status = 'finished';
        this._emit({
          type: 'finish', index: e.index, position: e.position,
          finishTimeMs: e.finishTimeMs, bestLapMs: e.bestLapMs,
        });
      }
    }
    this._endSession();
  }

  _endSession() {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    // Classification status: DSQ / finished / classified (still running
    // when the session ended, e.g. a lap down) / DNF (<50% distance).
    for (const e of this.entries) {
      if (e.disqualified) e.status = 'dsq';
      else if (e.finished) e.status = 'finished';
      else if (this.mode === 'race' && this.totalLaps !== null
        && e.totalProgress < this.totalLaps * 0.5) e.status = 'dnf';
      else e.status = 'classified';
    }
    this._refreshStandings();
    const pending = this._pending;
    this._pending = [];
    for (const ev of pending) this._emit(ev);
    if (!this._sessionEndEmitted) {
      this._sessionEndEmitted = true;
      this._emit({ type: 'sessionEnd', mode: this.mode, standings: this.standings });
    }
  }

  _displayLap(e) {
    const lap = e.completedLaps + 1;
    return this.totalLaps !== null ? Math.min(lap, this.totalLaps) : lap;
  }

  _penaltyActive(e) { return this.raceTimeMs < e.penaltyUntilMs; }

  _penaltyText(e) {
    if (!this._penaltyActive(e)) return null;
    const left = Math.ceil((e.penaltyUntilMs - this.raceTimeMs) / 1000);
    return e.penaltyReason === 'jumpStart'
      ? `Jump start — slow down (${left}s)`
      : `Track limits — slow down (${left}s)`;
  }

  _sector(e) {
    if (this.checkpoints.length) {
      return clamp(e.sectorHits, 0, this.checkpoints.length);
    }
    return Math.floor(frac(e.progress) * 3) % 3;
  }

  _timerReset(e, nowMs) {
    try { e.timer?.reset?.(nowMs); } catch { /* timer is advisory */ }
  }

  _timerValue(e, name) {
    const t = e.timer;
    if (!t) return null;
    try {
      const v = typeof t[name] === 'function' ? t[name](this.raceTimeMs) : t[name];
      return finite(v);
    } catch { return null; }
  }

  _currentLapMs(e) {
    if (this.phase === 'countdown') return 0;
    if (e.lapStartMs !== null) return Math.max(0, this.raceTimeMs - e.lapStartMs);
    // Out-lap / run from grid to the line: timer's count, else session clock.
    const fromTimer = this._timerValue(e, 'currentLapMs');
    return fromTimer !== null && fromTimer > 0 ? fromTimer : this.raceTimeMs;
  }

  _deltaMs(e) {
    if (e.bestLapMs === null || e.lapStartMs === null) return null;
    const fromTimer = this._timerValue(e, 'deltaMs');
    if (fromTimer !== null) return clamp(fromTimer, -30000, 30000);
    // Fallback: elapsed vs best lap scaled by progress through the lap.
    return clamp(
      this._currentLapMs(e) - e.bestLapMs * frac(e.progress), -30000, 30000);
  }

  // Normalise one vehicle state; sample the track for anything missing.
  _sample(state, e) {
    if (!state || typeof state !== 'object') return null;
    let progress = finite(state.progress ?? state.surface?.progress
      ?? state.sample?.progress);
    let lateral = finite(state.lateral ?? state.surface?.lateral
      ?? state.sample?.lateral);
    let surface = typeof state.surface === 'string' ? state.surface
      : (state.surface?.surface ?? state.sample?.surface ?? null);
    if ((progress === null || lateral === null)
      && finite(state.x) !== null && finite(state.z) !== null
      && typeof this.track.sampleSurface === 'function') {
      try {
        const s = this.track.sampleSurface(state.x, state.z);
        if (s) {
          if (progress === null) progress = finite(s.progress);
          if (lateral === null) lateral = finite(s.lateral);
          if (surface === null) surface = s.surface ?? null;
        }
      } catch { /* keep whatever the state carried */ }
    }
    if (progress === null) return null;
    if (progress > 1.5) progress /= this.lengthM; // metres, not fraction
    let speedKmh = finite(state.speedKmh);
    if (speedKmh === null && finite(state.speedMs) !== null) {
      speedKmh = state.speedMs * 3.6;
    }
    if (speedKmh === null && finite(state.vx) !== null && finite(state.vz) !== null) {
      speedKmh = Math.hypot(state.vx, state.vz) * 3.6;
    }
    return {
      progress: frac(progress),
      lateral: lateral ?? 0,
      surface,
      speedKmh: speedKmh ?? e.speedKmh,
      x: finite(state.x), z: finite(state.z),
    };
  }

  _nextCheckpointAfter(totalProgress) {
    // Smallest checkpoint position (absolute, unwrapped) ahead of here.
    let best = Infinity;
    for (const cp of this.checkpoints) {
      const k = Math.floor(totalProgress - cp) + 1;
      const cand = cp + k;
      if (cand > totalProgress + 1e-4 && cand < best) best = cand;
    }
    return best;
  }

  _updateLights() {
    if (this._lightsTotal <= 0 || this.phase !== 'countdown') return;
    const elapsed = this._countdownTotal - Math.max(0, this._countdownRemaining);
    let lit, state;
    if (this._lightsReadySec !== null && this._lightsReadySec !== undefined) {
      // AC pacing: housing dark through get-ready, then one red per interval.
      const t = elapsed - this._lightsReadySec;
      lit = t < 0 ? 0 : clamp(Math.floor(t / this._lightsIntervalSec) + 1, 1, this._lightsTotal);
      state = lit >= this._lightsTotal
        && t >= (this._lightsTotal - 1) * this._lightsIntervalSec ? 'hold' : 'red';
    } else {
      const lightsPhase = Math.max(0.01, this._countdownTotal - this._holdSec);
      // Explicit countdownSec: reds fill evenly; all lit through the hold.
      lit = clamp(
        Math.floor((elapsed / lightsPhase) * this._lightsTotal) + 1,
        1, this._lightsTotal);
      state = elapsed >= lightsPhase ? 'hold' : 'red';
    }
    if (lit !== this._lightsLit || state !== this._lightsState) {
      this._lightsLit = lit;
      this._lightsState = state;
      this._emit({ type: 'lights', lit, total: this._lightsTotal, state });
    }
  }

  _checkJumpStart(e, s) {
    if (e.jumpStart || e.gridProgress === null) return;
    let du = s.progress - e.gridProgress;
    if (du < -0.5) du += 1;
    else if (du > 0.5) du -= 1;
    // Forward creep >0.5 m before lights-out (AC/ACC tolerance ~0.3 m;
    // 0.5 keeps a held car settling on its brakes out of trouble).
    if (du * this.lengthM <= 0.5) return;
    e.jumpStart = true;
    let seconds = 0;
    if (this.penaltiesMode !== 'off') {
      if (this.startRule === 'driveThrough') {
        seconds = this.totalLaps !== null && this.totalLaps <= 3 ? 10 : 20;
      } else if (this.startRule === 'time5') seconds = 5;
      else if (this.startRule === 'teleport') seconds = 30;
    }
    if (seconds > 0) {
      e.penaltyTimeSec += seconds;
      e.penalties.push({
        type: this.startRule === 'driveThrough' ? 'DT' : 'TIME',
        seconds, reason: 'jumpStart', lap: 1,
      });
    }
    this._emit({ type: 'jumpStart', index: e.index, seconds });
    if (seconds > 0) {
      this._emit({
        type: 'penalty', index: e.index, seconds, reason: 'jumpStart', lap: 1,
      });
    }
  }

  _placeOnGrid(e, s) {
    e.progress = s.progress;
    e.lateral = s.lateral;
    e.surface = s.surface;
    e.speedKmh = s.speedKmh;
    e.x = s.x; e.z = s.z;
    e.maxSpeedKmh = Math.max(e.maxSpeedKmh, Math.abs(s.speedKmh));
    if (this.mode === 'race' && e.reactionMs === null
      && Math.abs(s.speedKmh) > 8) {
      e.reactionMs = this.raceTimeMs;
    }
    e.inPit = s.surface === 'pit';
    e.x = s.x; e.z = s.z;
    if (!e.seen) {
      e.seen = true;
      e.gridProgress = s.progress;
      e.offset = s.progress > 0.5 ? -1 : 0; // gridded behind the line
      e.sectorHits = e.offset < 0 ? 0
        : this.checkpoints.filter((cp) => cp < s.progress).length;
    }
    e.totalProgress = e.offset + e.progress;
    e.nextCpAbs = this._nextCheckpointAfter(e.totalProgress);
  }

  _invalidate(e, reason, withPenalty) {
    const fresh = !e.invalidLap || this.raceTimeMs >= e.penaltyUntilMs;
    e.invalidLap = true;
    if (!fresh) return;
    this._pending.push({
      type: 'invalid', index: e.index, reason, lap: this._displayLap(e),
    });
    if (!withPenalty) return;
    e.cuts += 1;
    // AC: gas-cut slowdown is a race penalty; P/Q/TT just lose the lap.
    if (this.mode !== 'race' || this.penaltiesMode === 'off') return;
    e.warnings += 1;
    e.penaltyUntilMs = this.raceTimeMs + PENALTY_SEC * 1000;
    e.penaltyReason = reason;
    e.slowSec = 0;
    this._pending.push({
      type: 'penalty', index: e.index, seconds: PENALTY_SEC, reason,
      slowdown: true, warnings: e.warnings, lap: this._displayLap(e),
    });
    // Track-limits ladder: every 4th warning (3rd strict) = drive-through,
    // converted to +20 s here (no pit serving in the director).
    const threshold = this.penaltiesMode === 'strict' ? 3 : 4;
    if (e.warnings % threshold === 0) {
      e.penaltyTimeSec += 20;
      e.penalties.push({
        type: 'DT', seconds: 20, reason: 'trackLimits',
        lap: this._displayLap(e),
      });
      this._pending.push({
        type: 'penalty', index: e.index, seconds: 20,
        reason: 'trackLimits', driveThrough: true,
        warnings: e.warnings, lap: this._displayLap(e),
      });
    }
  }

  _disqualify(e, reason) {
    if (e.disqualified) return;
    e.disqualified = true;
    e.dsqReason = reason;
    e.status = 'dsq';
    e.flag = 'black';
    this._pending.push({ type: 'disqualified', index: e.index, reason });
    this._pending.push({
      type: 'flag', flag: 'black', index: e.index, sector: null,
    });
  }

  _process(e, state, dt) {
    const s = this._sample(state, e);
    if (!s) return;
    if (!e.seen) {
      this._placeOnGrid(e, s);
      this._feedTimer(e, s.progress);
      return;
    }

    const prev = e.progress;
    const p = s.progress;
    let du = p - prev; // wrapped delta in (-0.5, 0.5]
    if (du < -0.5) du += 1;
    else if (du > 0.5) du -= 1;
    const crossedForward = prev - p > 0.5;
    const crossedBackward = p - prev > 0.5;

    e.lateral = s.lateral;
    e.surface = s.surface;
    // inPit must track the live surface, not the spawn surface: pit-speed
    // penalty, cut exemption and standings/relative PIT tags all read it.
    e.inPit = s.surface === 'pit';
    e.speedKmh = s.speedKmh;

    // A progress jump far beyond what the car's speed explains is a cut
    // (or a teleport): the lap is invalid and any checkpoint inside the
    // jumped interval does NOT count as hit.
    const speedMs = Math.abs(s.speedKmh) / 3.6;
    const expected = dt > 0 ? (speedMs * dt) / this.lengthM : 0;
    const jumpThreshold = Math.max(0.01, expected * 2.5 + 0.002);
    const jumpForward = du > jumpThreshold;
    const jumpBackward = du < -jumpThreshold;
    if (jumpForward) this._invalidate(e, 'jump', true);
    else if (jumpBackward) this._invalidate(e, 'jump', false); // respawn: no gain

    // Checkpoint hits on normal forward movement only.
    if (du > 0 && !jumpForward && this.checkpoints.length) {
      const target = e.totalProgress + du;
      while (e.nextCpAbs <= target + 1e-9) {
        e.sectorHits = Math.min(e.sectorHits + 1, this.checkpoints.length);
        e.nextCpAbs = this._nextCheckpointAfter(e.nextCpAbs + 1e-4);
      }
    }

    // Track limits: beyond the edge (kerbs are track; ~2 tyres out allowed,
    // so centre past halfWidth + ~1 m) or on grass/gravel, at speed while
    // still gaining progress. A spin into the runoff gains nothing and a
    // slow excursion has already surrendered the advantage — neither counts.
    // The pit lane is never a cut.
    const width = finite(this.track.width ?? this.config.trackWidth, 0);
    const latThreshold = width > 0 ? width / 2 + 1.0 : 24;
    const offSurface = s.surface === 'grass' || s.surface === 'gravel'
      || s.surface === 'sand' || s.surface === 'runoff';
    const offTrack = !e.inPit
      && (offSurface || Math.abs(s.lateral) > latThreshold);
    if (offTrack && du > 0 && s.speedKmh > 50) {
      e.cutSec += dt;
      if (e.cutSec > 0.4) this._invalidate(e, 'cut', true);
    } else {
      e.cutSec = Math.max(0, e.cutSec - dt * 2);
    }

    // Give-back: slowing right down clears the slowdown early (advantage
    // surrendered), as AC's gas-cut releasing once you have slowed enough.
    if (this._penaltyActive(e) && e.penaltyReason !== 'jumpStart'
      && Math.abs(s.speedKmh) < 55) {
      e.slowSec += dt;
      if (e.slowSec > 0.6 && this.raceTimeMs > 1000) {
        e.penaltyUntilMs = this.raceTimeMs;
        e.slowSec = 0;
        this._pending.push({ type: 'penaltyCleared', index: e.index });
      }
    } else {
      e.slowSec = 0;
    }

    // Pit-lane speeding (forced limiter is the game's job; director flags
    // a sustained breach and adds time in a race).
    if (e.inPit && s.speedKmh > this.pitSpeedKmh + 5) {
      e.pitSpeedingSec += dt;
      if (e.pitSpeedingSec > 0.5) {
        e.pitSpeedingSec = -5; // refractory: once per pit visit-ish
        if (this.mode === 'race' && this.penaltiesMode !== 'off') {
          e.penaltyTimeSec += 5;
          e.penalties.push({
            type: 'TIME', seconds: 5, reason: 'pitSpeeding',
            lap: this._displayLap(e),
          });
        }
        this._pending.push({
          type: 'penalty', index: e.index, seconds: 5,
          reason: 'pitSpeeding', lap: this._displayLap(e),
        });
      }
    } else if (!e.inPit) {
      e.pitSpeedingSec = 0;
    }

    // Stopped/spun car on track -> yellow sector (not at the start, not
    // in the pits, only after the car has actually been up to speed).
    if (!e.finished && !e.inPit && this.raceTimeMs > 20000
      && e.maxSpeedKmh > 80 && Math.abs(s.speedKmh) < 10) {
      e.stoppedSec += dt;
    } else {
      e.stoppedSec = Math.max(0, e.stoppedSec - dt * 2);
    }

    // Wrong way: progress shrinking at speed, sustained (not a spin/reverse).
    if (du < -1e-6 && s.speedKmh > 15 && !crossedBackward) {
      e.wrongWaySec += dt;
      e.wrongWayDistM += -du * this.lengthM;
    } else {
      e.wrongWaySec = Math.max(0, e.wrongWaySec - dt * 2);
      if (du > 0) e.wrongWayDistM = Math.max(0, e.wrongWayDistM - du * this.lengthM);
    }
    const wrongWay = e.wrongWaySec > 1.2;
    if (wrongWay !== e.wrongWay) {
      e.wrongWay = wrongWay;
      this._pending.push({ type: 'wrongWay', index: e.index, wrongWay });
      if (wrongWay) this._invalidate(e, 'wrongWay', false);
    }
    // Black flag: still going the wrong way after 100 m / 5 s in a race.
    if (this.mode === 'race' && this.penaltiesMode !== 'off'
      && e.wrongWayDistM > 100 && e.wrongWaySec > 5) {
      this._disqualify(e, 'wrongWay');
    }

    let lapEvent = null;
    if (crossedForward) {
      const lineAbs = e.offset + 1;
      const missedCheckpoint = this.checkpoints.length > 0
        && e.nextCpAbs <= lineAbs + 1e-9;
      if (missedCheckpoint) {
        // Lap not counted: offset stays, totalProgress drops back a lap,
        // timing restarts from the line for a clean attempt.
        this._invalidate(e, 'checkpoint', true);
        e.totalProgress = e.offset + p;
        e.sectorHits = this.checkpoints.filter((cp) => cp < p).length;
        e.nextCpAbs = this._nextCheckpointAfter(e.totalProgress);
        e.prevLapStartMs = e.lapStartMs;
        e.lapStartMs = this.raceTimeMs;
        e.lastCrossingMs = this.raceTimeMs;
        e.lastCrossingCompleted = false;
        e.invalidLap = false; // new lap starts clean; penalty still runs
        e.cutSec = 0;
      } else {
        e.offset += 1;
        e.totalProgress = e.offset + p;
        const wasInvalid = e.invalidLap;
        let lapTimeMs = null;
        if (e.lapStartMs !== null) {
          lapTimeMs = this.raceTimeMs - e.lapStartMs;
          e.completedLaps += 1;
          e.lastLapMs = lapTimeMs;
          const isBest = !wasInvalid && lapTimeMs > 0
            && (e.bestLapMs === null || lapTimeMs < e.bestLapMs);
          if (isBest) e.bestLapMs = lapTimeMs;
          e.lapHistory.push({
            lap: e.completedLaps, lapTimeMs, invalid: wasInvalid,
            best: isBest,
          });
          if (!wasInvalid && lapTimeMs > 0
            && (this.sessionBestLapMs === null
              || lapTimeMs < this.sessionBestLapMs)) {
            this.sessionBestLapMs = lapTimeMs;
            this.sessionBestIndex = e.index;
            this._pending.push({
              type: 'fastestLap', index: e.index, lapTimeMs,
              lap: e.completedLaps,
            });
          }
          lapEvent = {
            type: 'lap', index: e.index, lap: e.completedLaps,
            lapTimeMs, bestLapMs: e.bestLapMs, invalid: wasInvalid,
          };
          // Quali overtime: crossing after the clock ends your session.
          if (this.mode === 'quali' && this.qualiMs !== null
            && this.raceTimeMs >= this.qualiMs) {
            e.qualiDone = true;
          }
          if (this.mode === 'race' && this.totalLaps !== null
            && e.completedLaps === this.totalLaps - 1
            && !e.finalLapAnnounced) {
            e.finalLapAnnounced = true;
            this._pending.push({ type: 'finalLap', index: e.index });
          }
        }
        e.prevLapStartMs = e.lapStartMs;
        e.lapStartMs = this.raceTimeMs;
        e.lastCrossingMs = this.raceTimeMs;
        e.lastCrossingCompleted = lapTimeMs !== null;
        e.invalidLap = false;
        e.sectorHits = 0;
        e.cutSec = 0;
        e.nextCpAbs = this._nextCheckpointAfter(e.totalProgress);

        if (!e.finished && this.totalLaps !== null
          && (this.mode === 'race' || this.mode === 'timetrial')
          && e.completedLaps >= this.totalLaps) {
          e.finished = true;
          e.finishTimeMs = this.raceTimeMs;
          if (!e.disqualified) e.status = 'finished';
          this._pending.push({
            type: 'finish', index: e.index,
            finishTimeMs: e.finishTimeMs, bestLapMs: e.bestLapMs,
          });
          if (this.mode === 'race' && this._leaderFinishMs === null) {
            // Chequered flag: overtime window for the rest to finish.
            this._leaderFinishMs = this.raceTimeMs;
            this._pending.push({ type: 'chequered', index: e.index });
            this._pending.push({
              type: 'flag', flag: 'chequered', index: e.index, sector: null,
            });
          }
        }
      }
    } else if (crossedBackward) {
      e.offset -= 1;
      e.totalProgress = e.offset + p;
      if (e.lastCrossingCompleted
        && this.raceTimeMs - e.lastCrossingMs < 15000) {
        // Reversed back over the line just after crossing: un-complete it.
        e.completedLaps = Math.max(0, e.completedLaps - 1);
        e.lapStartMs = e.prevLapStartMs;
        if (e.finished) { e.finished = false; e.finishTimeMs = null; }
      } else {
        e.lapStartMs = null; // timing restarts at the next crossing
        e.invalidLap = true;
      }
      e.lastCrossingCompleted = false;
      e.sectorHits = this.checkpoints.filter((cp) => cp < p).length;
      e.nextCpAbs = this._nextCheckpointAfter(e.totalProgress);
    } else {
      e.totalProgress = e.offset + p;
    }
    e.progress = p;

    // LapTimer is advisory for sector splits / delta; the director's own
    // validated crossing above is authoritative for lap/best/finish, so a
    // cut lap can never pollute bestLapMs through the timer.
    const timerEvents = this._feedTimer(e, p);
    for (const ev of timerEvents) {
      if (!ev || typeof ev !== 'object') continue;
      if (ev.type === 'sector') {
        e.lastSectorMs = finite(ev.sectorTimeMs, e.lastSectorMs);
        this._pending.push({
          type: 'sector', index: e.index,
          sector: finite(ev.sectorIndex, this._sector(e)),
          sectorTimeMs: e.lastSectorMs, lap: this._displayLap(e),
        });
      } else if (ev.type === 'invalid') {
        if (!e.invalidLap) {
          e.invalidLap = true;
          this._pending.push({
            type: 'invalid', index: e.index, reason: 'timer',
            lap: this._displayLap(e),
          });
        }
      }
      // Timer 'lap' events are intentionally not re-emitted: lapEvent
      // below is the single, checkpoint-validated lap notification.
    }
    if (lapEvent) this._pending.push(lapEvent);
    if (e.finished) e.timerDone = true;
  }

  _feedTimer(e, progress) {
    if (!e.timer || e.timerDone || typeof e.timer.update !== 'function') return [];
    try {
      const evs = e.timer.update(progress, this.raceTimeMs);
      return Array.isArray(evs) ? evs : [];
    } catch { return []; }
  }

  _refreshStandings() {
    const refLapMs = clamp(
      this.sessionBestLapMs
        ?? clamp((this.lengthM / 42) * 1000, 30000, 240000),
      20000, 300000);
    const adjustedMs = (e) => (e.finishTimeMs ?? Infinity)
      + e.penaltyTimeSec * 1000;
    // Estimated adjusted finish for a car still running at the flag:
    // remaining distance at reference pace, plus its time penalties.
    const estimatedMs = (e) => this.raceTimeMs
      + Math.max(0, (this.totalLaps ?? e.totalProgress) - e.totalProgress)
        * refLapMs
      + e.penaltyTimeSec * 1000;
    const sorted = [...this.entries].sort((a, b) => {
      if (a.disqualified !== b.disqualified) return a.disqualified ? 1 : -1;
      if (this.mode === 'race') {
        if (this.phase === 'finished') {
          // Final classification: penalties applied, DSQ last (above).
          const aMs = a.finished ? adjustedMs(a) : estimatedMs(a);
          const bMs = b.finished ? adjustedMs(b) : estimatedMs(b);
          if (aMs !== bMs) return aMs - bMs;
          return b.totalProgress - a.totalProgress || a.index - b.index;
        }
        if (a.finished && b.finished) {
          return adjustedMs(a) - adjustedMs(b) || a.index - b.index;
        }
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalProgress - a.totalProgress || a.index - b.index;
      }
      // practice / timetrial / quali: best valid lap decides; quali
      // no-time cars go to the back in entry order (AC grid rule).
      const aBest = a.bestLapMs ?? Infinity;
      const bBest = b.bestLapMs ?? Infinity;
      if (aBest !== bBest) return aBest - bBest;
      if (this.mode === 'quali' && aBest === Infinity) return a.index - b.index;
      return b.totalProgress - a.totalProgress || a.index - b.index;
    });
    const leader = sorted[0];
    const leaderRefMs = clamp(
      leader?.lastLapMs ?? leader?.bestLapMs ?? refLapMs, 20000, 300000);
    sorted.forEach((e, i) => {
      e.position = i + 1;
      const ahead = i > 0 ? sorted[i - 1] : null;
      if (!leader || e === leader) {
        e.gapSec = this.mode === 'race' || e.bestLapMs !== null ? 0 : null;
        e.intervalSec = e.gapSec;
        e.lapsBehind = 0;
        e.intervalLaps = 0;
      } else if (this.mode === 'race') {
        const penDiff = e.penaltyTimeSec - leader.penaltyTimeSec;
        e.gapSec = e.finished && leader.finished
          ? Math.max(0, (adjustedMs(e) - adjustedMs(leader)) / 1000)
          : Math.max(0, (leader.totalProgress - e.totalProgress)
            * leaderRefMs / 1000
            + (this.phase === 'finished' ? penDiff : 0));
        e.lapsBehind = Math.max(0,
          Math.floor(leader.totalProgress - e.totalProgress));
        if (ahead.finished && e.finished) {
          e.intervalSec = Math.max(0, (adjustedMs(e) - adjustedMs(ahead)) / 1000);
        } else {
          e.intervalSec = Math.max(0, (ahead.totalProgress - e.totalProgress)
            * leaderRefMs / 1000);
        }
        e.intervalLaps = Math.max(0,
          Math.floor(ahead.totalProgress - e.totalProgress));
      } else {
        e.gapSec = e.bestLapMs !== null && leader.bestLapMs !== null
          ? (e.bestLapMs - leader.bestLapMs) / 1000 : null;
        e.intervalSec = e.bestLapMs !== null && ahead.bestLapMs !== null
          ? (e.bestLapMs - ahead.bestLapMs) / 1000 : null;
        e.lapsBehind = 0;
        e.intervalLaps = 0;
      }
    });
    this._sorted = sorted;
    this._refreshFlags(sorted);
  }

  _refreshFlags(sorted) {
    // Session flag: chequered once the leader/session is done, yellow for
    // a stopped car, else green while running.
    let session = null;
    let sector = null;
    if (this.phase === 'finished' || this._leaderFinishMs !== null) {
      session = 'chequered';
    } else if (this.phase === 'running') {
      const stopped = this.entries.find((e) => e.stoppedSec > 2
        && !e.finished && !e.disqualified);
      if (stopped) {
        session = 'yellow';
        sector = this._sector(stopped);
      } else {
        session = 'green';
      }
    }
    if (session !== this.flag || sector !== this.flagSector) {
      const prev = this.flag;
      this.flag = session;
      this.flagSector = sector;
      // GO already emits green; avoid a duplicate on the same transition.
      if (session && this._collectEvents
        && !(session === 'green' && prev === null && this.raceTimeMs === 0)) {
        this._pending.push({ type: 'flag', flag: session, sector });
      }
    }
    for (const e of sorted) {
      let flag = session;
      if (e.disqualified) flag = 'black';
      else if (e.finished && this.mode === 'race') flag = 'chequered';
      else if (this.mode === 'race' && this.phase === 'running') {
        // Blue: a car a lap ahead is right behind you physically.
        const lapping = this.entries.some((o) => o !== e && !o.finished
          && o.totalProgress - e.totalProgress >= 0.9
          && frac(e.progress - o.progress) > 0
          && frac(e.progress - o.progress) <= 0.03);
        // Latch blue 4 s: the 3%-of-lap window passes in ~1 s at speed,
        // too briefly for the driver (or a slow HUD frame) to ever see it.
        if (lapping) e.blueUntilMs = this.raceTimeMs + 4000;
        if ((lapping || this.raceTimeMs < e.blueUntilMs)
          && session !== 'chequered') flag = 'blue';
        else if (session === 'yellow' && this._sector(e) === sector) {
          flag = 'yellow';
        }
      }
      if (flag !== e.flag) {
        const prev = e.flag;
        e.flag = flag;
        if (this._collectEvents
          && (flag === 'blue' || flag === 'black') && prev !== flag) {
          this._pending.push({
            type: 'flag', flag, index: e.index, sector: null,
          });
        }
      }
    }
  }

}

export default RaceDirector;
