// race/director.js — session/race direction: countdown, laps, checkpoints,
// standings, gaps, wrong-way and cut detection, finish classification.
// Pure logic, node-testable: must NOT import three (CONTRACT.md).
//
//   new RaceDirector(config, track, entries)
//     config  { mode:'race'|'practice'|'timetrial'|'quali', laps, opponents,
//               qualiMinutes (default 5), countdownSec (race, default 3), ... }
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
//
// Modes:
//   race      3-2-1-GO countdown, config.laps laps (default 3). Session ends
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
// Cutting (|lateral| huge while gaining, or a progress jump) invalidates
// the current lap and raises lapInfo.penalty for 5 s — the game applies
// the actual slowdown; the director only flags it.

import { LapTimer } from './timing.js';

const PENALTY_SEC = 5;
const DEFAULT_LENGTH_M = 4000;

function finite(v, fallback = null) {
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
    this.qualiMs = (qualiMin > 0 ? qualiMin : 5) * 60000;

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
        position: i + 1, gapSec: null,
        wrongWay: false, wrongWaySec: 0, cutSec: 0,
      };
    });
    this.hasPlayer = this.entries.some((e) => e.isPlayer);
    this.playerIndex = this.hasPlayer
      ? this.entries.findIndex((e) => e.isPlayer) : 0;

    const cd = finite(this.config.countdownSec ?? this.config.countdownSeconds, 3);
    this._countdownRemaining = this.mode === 'race' && cd > 0 ? cd : 0;
    this.phase = this._countdownRemaining > 0 ? 'countdown' : 'running';
    this._lastCountdownEmitted = null;
    this.raceTimeMs = 0;
    this.onEvent = null;
    this._pending = [];
    this._sessionEndEmitted = false;

    for (const e of this.entries) this._timerReset(e, 0);
    this._refreshStandings();
  }

  get countdownSec() {
    return this.phase === 'countdown'
      ? Math.max(0, Math.ceil(this._countdownRemaining)) : 0;
  }

  get countdownRemainingSec() {
    return this.phase === 'countdown' ? Math.max(0, this._countdownRemaining) : 0;
  }

  get timeRemainingMs() {
    return this.mode === 'quali'
      ? Math.max(0, this.qualiMs - this.raceTimeMs) : null;
  }

  get standings() {
    this._refreshStandings();
    return this._sorted.map((e) => ({
      index: e.index, id: e.id, name: e.name, isPlayer: e.isPlayer,
      carId: e.carId, color: e.color, position: e.position,
      lap: this._displayLap(e), totalLaps: this.totalLaps,
      bestLapMs: e.bestLapMs, lastLapMs: e.lastLapMs,
      currentLapMs: this._currentLapMs(e), deltaMs: this._deltaMs(e),
      sector: this._sector(e), gapSec: e.gapSec,
      finished: e.finished, finishTimeMs: e.finishTimeMs,
      invalidLap: e.invalidLap, penalty: this._penaltyActive(e),
      wrongWay: e.wrongWay, totalProgress: e.totalProgress,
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
      sector: this._sector(e),
      sectorCount: this.checkpoints.length ? this.checkpoints.length + 1 : 3,
      lastSectorMs: e.lastSectorMs,
      position: e.position, gapSec: e.gapSec,
      finished: e.finished, finishTimeMs: e.finishTimeMs,
      invalidLap: e.invalidLap,
      penalty: this._penaltyActive(e),
      penaltySec: Math.max(0, (e.penaltyUntilMs - this.raceTimeMs) / 1000),
      penaltyReason: this._penaltyActive(e) ? e.penaltyReason : null,
      wrongWay: e.wrongWay,
      progress: e.progress, totalProgress: e.totalProgress,
      lateral: e.lateral, surface: e.surface, speedKmh: e.speedKmh,
    };
  }

  update(dt, states) {
    dt = clamp(finite(dt, 0), 0, 0.25);
    if (this.phase === 'finished') return this.standings;
    const list = Array.isArray(states) ? states : [];

    if (this.phase === 'countdown') {
      // Track grid placement so offsets/checkpoints are primed at GO.
      this.entries.forEach((e, i) => {
        const s = this._sample(list[i], e);
        if (s) this._placeOnGrid(e, s);
      });
      const shown = Math.ceil(this._countdownRemaining);
      if (shown !== this._lastCountdownEmitted && shown > 0) {
        this._lastCountdownEmitted = shown;
        this._emit({ type: 'countdown', seconds: shown, value: shown });
      }
      this._countdownRemaining -= dt;
      if (this._countdownRemaining <= 0) {
        this._countdownRemaining = 0;
        this.phase = 'running';
        this.raceTimeMs = 0;
        for (const e of this.entries) {
          e.lapStartMs = null; e.invalidLap = false;
          e.penaltyUntilMs = -Infinity; e.wrongWaySec = 0; e.cutSec = 0;
          this._timerReset(e, 0);
        }
        this._emit({ type: 'countdown', seconds: 0, value: 0 });
        this._emit({ type: 'go', seconds: 0 });
      }
      this._refreshStandings();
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

    if (this.mode === 'quali' && this.raceTimeMs >= this.qualiMs) {
      this._refreshStandings();
      for (const e of this._sorted) {
        if (!e.finished) {
          e.finished = true;
          e.finishTimeMs = this.raceTimeMs;
          this._emit({
            type: 'finish', index: e.index, position: e.position,
            finishTimeMs: e.finishTimeMs, bestLapMs: e.bestLapMs,
          });
        }
      }
      this._endSession();
    } else if (this.mode === 'race') {
      const ai = this.entries.filter((e) => !e.isPlayer);
      const playerDone = this.hasPlayer
        && this.entries[this.playerIndex].finished;
      const allAiDone = ai.length > 0 && ai.every((e) => e.finished);
      const allDone = this.entries.length > 0
        && this.entries.every((e) => e.finished);
      if (playerDone || allAiDone || allDone) this._endSession();
    } else if (this.mode === 'timetrial' && this.totalLaps !== null
      && this.entries.some((e) => e.finished)) {
      this._endSession();
    }

    this._refreshStandings();
    return this.standings;
  }

  // ---- internals -------------------------------------------------------

  _emit(ev) {
    if (typeof this.onEvent === 'function') {
      try { this.onEvent(ev); } catch { /* listener errors must not kill the race */ }
    }
  }

  _endSession() {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    this._refreshStandings();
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

  _placeOnGrid(e, s) {
    e.progress = s.progress;
    e.lateral = s.lateral;
    e.surface = s.surface;
    e.speedKmh = s.speedKmh;
    if (!e.seen) {
      e.seen = true;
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
    if (withPenalty) {
      e.penaltyUntilMs = this.raceTimeMs + PENALTY_SEC * 1000;
      e.penaltyReason = reason;
      this._pending.push({
        type: 'penalty', index: e.index, seconds: PENALTY_SEC, reason,
        lap: this._displayLap(e),
      });
    }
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

    // Sustained huge lateral offset while still gaining progress = cutting
    // across the infield (a spin into the runoff does not gain progress).
    const width = finite(this.track.width ?? this.config.trackWidth, 0);
    const latThreshold = Math.max(24, width * 2);
    if (Math.abs(s.lateral) > latThreshold && du > 0 && s.speedKmh > 30) {
      e.cutSec += dt;
      if (e.cutSec > 0.4) this._invalidate(e, 'cut', true);
    } else {
      e.cutSec = Math.max(0, e.cutSec - dt * 2);
    }

    // Wrong way: progress shrinking at speed, sustained (not a spin/reverse).
    if (du < -1e-6 && s.speedKmh > 15 && !crossedBackward) {
      e.wrongWaySec += dt;
    } else {
      e.wrongWaySec = Math.max(0, e.wrongWaySec - dt * 2);
    }
    const wrongWay = e.wrongWaySec > 1.2;
    if (wrongWay !== e.wrongWay) {
      e.wrongWay = wrongWay;
      this._pending.push({ type: 'wrongWay', index: e.index, wrongWay });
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
          if (!wasInvalid && lapTimeMs > 0
            && (e.bestLapMs === null || lapTimeMs < e.bestLapMs)) {
            e.bestLapMs = lapTimeMs;
          }
          lapEvent = {
            type: 'lap', index: e.index, lap: e.completedLaps,
            lapTimeMs, bestLapMs: e.bestLapMs, invalid: wasInvalid,
          };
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
          this._pending.push({
            type: 'finish', index: e.index,
            finishTimeMs: e.finishTimeMs, bestLapMs: e.bestLapMs,
          });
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
    const sorted = [...this.entries].sort((a, b) => {
      if (this.mode === 'race') {
        if (a.finished && b.finished) {
          return (a.finishTimeMs ?? Infinity) - (b.finishTimeMs ?? Infinity)
            || a.index - b.index;
        }
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalProgress - a.totalProgress || a.index - b.index;
      }
      // practice / timetrial / quali: best valid lap decides.
      const aBest = a.bestLapMs ?? Infinity;
      const bBest = b.bestLapMs ?? Infinity;
      if (aBest !== bBest) return aBest - bBest;
      return b.totalProgress - a.totalProgress || a.index - b.index;
    });
    const leader = sorted[0];
    // Reference lap for progress->seconds gap conversion.
    const refLapMs = clamp(
      leader?.lastLapMs ?? leader?.bestLapMs
        ?? clamp((this.lengthM / 42) * 1000, 30000, 240000),
      20000, 300000);
    sorted.forEach((e, i) => {
      e.position = i + 1;
      if (!leader || e === leader) {
        e.gapSec = this.mode === 'race' || e.bestLapMs !== null ? 0 : null;
      } else if (this.mode === 'race') {
        e.gapSec = e.finished && leader.finished
          ? Math.max(0, (e.finishTimeMs - leader.finishTimeMs) / 1000)
          : Math.max(0, (leader.totalProgress - e.totalProgress)
            * refLapMs / 1000);
      } else {
        e.gapSec = e.bestLapMs !== null && leader.bestLapMs !== null
          ? (e.bestLapMs - leader.bestLapMs) / 1000 : null;
      }
    });
    this._sorted = sorted;
  }
}

export default RaceDirector;
