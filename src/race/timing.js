// race/timing.js — pure lap / sector / delta timing. Node-testable, no three.js.
//
// Model
// -----
// `progress` is the car's position around the circuit as a fraction of a lap,
// 0..1, with the start/finish line at 0. Callers feed it once per frame (or per
// physics tick) together with a millisecond clock:
//
//   const timer = new LapTimer();            // sectors split at 33% / 66%
//   const events = timer.update(progress, performance.now());
//
// Out lap: a fresh (or reset) timer is *awaiting start*. Updates before the
// first forward crossing of the start line are the out lap: no lap is timed,
// `currentLapMs()` / `deltaMs()` return null, and no sector/lap events fire.
// The first forward crossing of 0 starts lap 1. (A first-ever update landing
// exactly on progress 0 also starts lap 1, for cars spawned on the line.)
//
// Crossing times are interpolated linearly between the two updates that
// straddle a line, so coarse update rates do not inflate lap/sector times.
//
// Invalid laps: wrong-way driving, a teleport/jump, or an explicit
// `invalidate()` (e.g. track-limits penalty from the race director) mark the
// current lap invalid. An invalid lap still counts in `lapsCompleted` and sets
// `lastLapMs` when the line is crossed (a race must be able to finish), but it
// earns no credit: it can never become `bestLapMs`, its sectors never update
// `bestSectorsMs`, and its progress/time samples never become the delta
// reference. The next lap starts clean. Sector bests set earlier in a lap
// that is later invalidated are rolled back, so an invalid lap earns no
// sector credit either (they are shown live until the invalidation lands).
//
// Wrong way: if progress falls more than WRONG_WAY_DROP (1% of a lap) below
// the furthest point reached this lap, the lap is invalidated once and
// `wrongWay` stays true until the car regains that furthest point ("back on
// course"); the invalidation itself stands for the rest of the lap. Reversing
// back across the start line and re-crossing it forwards restarts the same lap
// number from the line instead of double-counting a lap.
//
// Teleport: a single-update jump of more than TELEPORT_JUMP (20% of a lap,
// measured the short way around the loop, so a normal 0.99 -> 0.01 wrap is
// fine) invalidates the lap and resyncs sector tracking to the new position.
// A teleport forwards across the start line completes the (invalid) lap so lap
// counting stays sane after a respawn; a teleport across the line during the
// out lap does not start a lap.
//
// Delta: during a lap, progress/time samples are recorded every ~0.5% of lap
// progress. When a valid lap becomes the best lap its samples become the
// reference; `deltaMs(nowMs)` interpolates the best lap's elapsed time at the
// car's current progress and returns current-elapsed minus that (negative =
// ahead of best). Null when there is no best lap yet or no lap is being timed
// (never a fake +0.000). Two companion signals, per AC Sidekick/DeltaBar:
// `predictedLapMs(nowMs)` = best + delta, and `pacingMsPerSec(nowMs)` =
// d(delta)/dt over a ~1 s window (negative = gaining right now), which can
// disagree in sign with the cumulative delta. `theoreticalBestMs` is the
// optimal lap: the sum of the best valid sectors, once every sector is set.
//
// Everything is NaN-safe: non-finite progress/clock updates are ignored, and
// the formatters return placeholder strings for null/NaN input.

export const DEFAULT_CHECKPOINTS = [0.33, 0.66];
export const WRONG_WAY_DROP = 0.01; // fraction of a lap fallen behind the peak
export const TELEPORT_JUMP = 0.2; // fraction of a lap in a single update
export const SAMPLE_STEP = 0.005; // delta reference sampling, ~0.5% of a lap

const EPS = 1e-9;

/** Keep finite checkpoints strictly inside (0, 1), sorted, de-duplicated. */
function sanitizeCheckpoints(input) {
  let list = input;
  if (list && !Array.isArray(list) && Array.isArray(list.checkpoints)) {
    list = list.checkpoints; // tolerate new LapTimer({ checkpoints })
  }
  if (list == null) list = DEFAULT_CHECKPOINTS;
  if (!Array.isArray(list)) list = DEFAULT_CHECKPOINTS;
  const clean = [];
  for (const value of list) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0 || n >= 1) continue;
    if (clean.some((c) => Math.abs(c - n) < 1e-9)) continue;
    clean.push(n);
  }
  clean.sort((a, b) => a - b);
  return clean;
}

/**
 * Describe the sectors implied by a checkpoint list.
 * sectorSplits([0.33, 0.66]) ->
 *   [ { index:0, sectorIndex:0, start:0,    end:0.33, length:0.33, fraction:0.33 },
 *     { index:1, sectorIndex:1, start:0.33, end:0.66, length:0.33, fraction:0.33 },
 *     { index:2, sectorIndex:2, start:0.66, end:1,    length:0.34, fraction:0.34 } ]
 * `start`/`end`/`length` are lap-progress fractions.
 */
export function sectorSplits(checkpoints = DEFAULT_CHECKPOINTS) {
  const cps = sanitizeCheckpoints(checkpoints);
  const bounds = [0, ...cps, 1];
  const splits = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = bounds[i];
    const end = bounds[i + 1];
    splits.push({
      index: i,
      sectorIndex: i,
      start,
      end,
      length: end - start,
      fraction: end - start,
    });
  }
  return splits;
}

/**
 * 83456 -> "1:23.456"; 23456 -> "0:23.456"; minutes unbounded (3723250 ->
 * "62:03.250", same shape as core/utils formatTime so the HUD never changes
 * format mid-race); null/NaN/non-number -> "--:--.---". Rounds to the
 * nearest ms before splitting, so 59999.6 -> "1:00.000", never "0:60.000".
 */
export function formatTime(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '--:--.---';
  const sign = ms < 0 ? '-' : '';
  const totalMs = Math.round(Math.abs(ms));
  const minutes = Math.floor(totalMs / 60000);
  const seconds = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${sign}${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * Signed delta, always with sign, ms precision: 1234 -> "+1.234",
 * -500 -> "-0.500", 0 (and anything rounding to zero) -> "+0.000", never
 * "-0.000". Seconds unbounded: 62345 -> "+62.345". null/NaN -> "--.---"
 * (no reference yet; never a fake +0.000).
 */
export function formatDelta(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '--.---';
  const totalMs = Math.round(Math.abs(ms));
  const sign = ms < 0 && totalMs > 0 ? '-' : '+';
  const seconds = Math.floor(totalMs / 1000);
  const millis = totalMs % 1000;
  return `${sign}${seconds}.${String(millis).padStart(3, '0')}`;
}

/** Sector time: 34280 -> "34.280"; >= 60 s falls back to formatTime. */
export function formatSectorTime(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '--.---';
  if (Math.abs(ms) >= 60000) return formatTime(ms);
  const sign = ms < 0 ? '-' : '';
  const totalMs = Math.round(Math.abs(ms));
  return `${sign}${Math.floor(totalMs / 1000)}.${String(totalMs % 1000).padStart(3, '0')}`;
}

/** Wrap any finite progress into [0, 1). 1 -> 0 (the start line). */
function wrapProgress(progress) {
  const p = progress % 1;
  return p < 0 ? p + 1 : p;
}

/** Shortest signed step from `from` to `to` around the loop, in (-0.5, 0.5]. */
function wrappedDelta(from, to) {
  let d = to - from;
  if (d > 0.5) d -= 1;
  else if (d < -0.5) d += 1;
  return d;
}

export class LapTimer {
  /**
   * @param {number[]|{checkpoints:number[]}} [checkpoints=[0.33,0.66]]
   *   Sector boundaries as lap-progress fractions, e.g. [0.33, 0.66] gives
   *   three sectors. Pass [] for a single whole-lap sector.
   */
  constructor(checkpoints = DEFAULT_CHECKPOINTS) {
    this._checkpoints = sanitizeCheckpoints(checkpoints);
    this.reset(null);
  }

  /**
   * Back to the awaiting-start (out lap) state; clears laps, bests and the
   * delta reference. `nowMs` is accepted for call-site symmetry with update()
   * but timing only begins at the first start-line crossing. Returns `this`.
   */
  reset(nowMs = null) {
    this._awaitingStart = true;
    this._behindStart = false; // reversed back across the line mid-lap
    this._lap = 1; // lap in progress (1-based); 1 during the out lap
    this._lapsCompleted = 0;
    this._lastLapMs = null;
    this._lastLapValid = null; // null until a lap completes; false = invalid
    this._bestLapMs = null;
    this._bestLapNumber = null;
    this._bestLapSectorsMs = new Array(this._checkpoints.length + 1).fill(null);
    this._bestSectorsMs = new Array(this._checkpoints.length + 1).fill(null);
    this._lastLapSectorsMs = new Array(this._checkpoints.length + 1).fill(null);
    this._currentSectorsMs = new Array(this._checkpoints.length + 1).fill(null);
    this._lastSectorMs = null;

    this._invalid = false;
    this._invalidReason = null;
    this._wrongWay = false;

    this._prevProgress = null; // last wrapped progress seen
    this._prevNowMs = Number.isFinite(Number(nowMs)) && nowMs != null ? Number(nowMs) : null;
    this._unwrapped = null; // cumulative progress, +1 per lap, can go negative
    this._lapStartUnwrapped = null; // unwrapped coordinate of this lap's line
    this._lapStartMs = null;
    this._sectorStartMs = null;
    this._nextCheckpoint = 0; // index into _checkpoints not yet crossed this lap
    this._sectorTimingValid = true; // false after a teleport resync
    this._peakUnwrapped = null; // furthest unwrapped point this lap

    this._bestSectorsAtLapStart = [...this._bestSectorsMs]; // invalidation rollback
    this._samples = []; // current lap: [{progress, timeMs}] for delta
    this._bestSamples = null; // best lap's samples
    this._deltaHistory = []; // [{nowMs, deltaMs}] ~1 s window for pacing
    this._deltaSuppressed = false; // lap began mid-track (teleport): no delta
    return this;
  }

  // ---- read-only state -----------------------------------------------------

  /** Sector boundary fractions in use (copy). */
  get checkpoints() {
    return [...this._checkpoints];
  }

  /** True before the first start-line crossing (out lap). */
  get awaitingStart() {
    return this._awaitingStart;
  }

  /** Alias for awaitingStart. */
  get outLap() {
    return this._awaitingStart;
  }

  /** Lap in progress, 1-based. 1 during the out lap; lapsCompleted + 1 after. */
  get currentLap() {
    return this._lap;
  }

  /** Laps finished (crossed the line), including invalid ones. */
  get lapsCompleted() {
    return this._lapsCompleted;
  }

  /** Most recent completed lap time in ms (valid or not), or null. */
  get lastLapMs() {
    return this._lastLapMs;
  }

  /** True/false once a lap has completed (was it valid?), else null. Lets the
   *  HUD grey/red an invalid last lap after the flag has reset for the
   *  next lap. */
  get lastLapValid() {
    return this._lastLapValid;
  }

  /** Fastest valid lap time in ms, or null if no valid lap yet. */
  get bestLapMs() {
    return this._bestLapMs;
  }

  /** Lap number that set bestLapMs, or null. */
  get bestLapNumber() {
    return this._bestLapNumber;
  }

  /** Best valid time per sector in ms (copy); entries null until set. */
  get bestSectorsMs() {
    return [...this._bestSectorsMs];
  }

  /** Sector times of the best lap itself (copy); distinct from the best
   *  sector in each slot, which may come from different laps. */
  get bestLapSectorsMs() {
    return [...this._bestLapSectorsMs];
  }

  /**
   * Theoretical / optimal lap in ms: sum of the best valid sector in every
   * slot. Null until every sector has a valid best (invalid laps never
   * contribute). Always <= bestLapMs once both exist.
   */
  get theoreticalBestMs() {
    if (this._bestSectorsMs.some((v) => v == null)) return null;
    return this._bestSectorsMs.reduce((sum, v) => sum + v, 0);
  }

  /** Alias for theoreticalBestMs (DeltaBar's "optimal"). */
  get optimalLapMs() {
    return this.theoreticalBestMs;
  }

  /** Sector times of the last completed lap (copy); entries may be null. */
  get lastLapSectorsMs() {
    return [...this._lastLapSectorsMs];
  }

  /** Sector times completed so far this lap (copy); pending entries null. */
  get currentLapSectorsMs() {
    return [...this._currentSectorsMs];
  }

  /** Most recently completed sector time in ms, or null. */
  get lastSectorMs() {
    return this._lastSectorMs;
  }

  /**
   * Sector the car is currently in, 0-based (0 .. checkpoints.length),
   * derived from the last reported progress.
   */
  get currentSector() {
    if (this._prevProgress == null) return 0;
    let sector = 0;
    while (
      sector < this._checkpoints.length &&
      this._prevProgress >= this._checkpoints[sector]
    ) {
      sector++;
    }
    return sector;
  }

  /** True if the current lap has been invalidated (no best/sector credit). */
  get invalidCurrentLap() {
    return this._invalid;
  }

  /** Alias for invalidCurrentLap. */
  get invalid() {
    return this._invalid;
  }

  /** True while the current lap can still earn best/sector credit. */
  get currentLapValid() {
    return !this._invalid;
  }

  /** Why the current lap was invalidated ('wrong-way' | 'teleport' | …). */
  get invalidReason() {
    return this._invalidReason;
  }

  /** True while the car is significantly behind its furthest point this lap. */
  get wrongWay() {
    return this._wrongWay;
  }

  /** Last reported wrapped progress 0..1, or null before the first update. */
  get progress() {
    return this._prevProgress;
  }

  // ---- live queries --------------------------------------------------------

  /** Elapsed time of the lap in progress in ms, or null on the out lap. */
  currentLapMs(nowMs) {
    if (this._awaitingStart || this._lapStartMs == null) return null;
    if (nowMs == null || !Number.isFinite(Number(nowMs))) return null;
    return Math.max(0, Number(nowMs) - this._lapStartMs);
  }

  /**
   * Ms versus the best lap at the car's current progress (negative = ahead),
   * interpolated from the best lap's recorded progress/time samples.
   * Null if there is no best lap, no lap is being timed, or the car is
   * behind the start line.
   */
  deltaMs(nowMs) {
    const elapsed = this.currentLapMs(nowMs);
    if (elapsed == null || !this._bestSamples || this._bestSamples.length < 2) return null;
    if (this._behindStart || this._deltaSuppressed || this._prevProgress == null) return null;
    const bestAtProgress = interpolateSamples(this._bestSamples, this._prevProgress);
    if (bestAtProgress == null) return null;
    return elapsed - bestAtProgress;
  }

  /** Predicted lap if current pace held to the line: best + delta (ms). */
  predictedLapMs(nowMs) {
    const delta = this.deltaMs(nowMs);
    if (delta == null || this._bestLapMs == null) return null;
    return this._bestLapMs + delta;
  }

  /**
   * Pacing: rate of change of delta over the last ~1 s, in ms per second.
   * Negative = gaining on the best lap right now, positive = losing ground,
   * regardless of the cumulative delta's sign (Sidekick's pacing bar).
   * Null with no reference or < ~0.25 s of delta history this lap.
   */
  pacingMsPerSec(nowMs) {
    const delta = this.deltaMs(nowMs);
    if (delta == null || nowMs == null || !Number.isFinite(Number(nowMs))) return null;
    const now = Number(nowMs);
    let anchor = null;
    for (const sample of this._deltaHistory) {
      const age = now - sample.nowMs;
      if (age < 250 || age > 1250) continue;
      if (!anchor || Math.abs(age - 1000) < Math.abs(now - anchor.nowMs - 1000)) anchor = sample;
    }
    if (!anchor) return null;
    return (delta - anchor.deltaMs) / ((now - anchor.nowMs) / 1000);
  }

  /**
   * Invalidate the current lap (e.g. track limits). It will still count as a
   * completed lap at the line but earns no best-lap/sector/delta credit.
   * Calling this on the out lap marks the flag until the lap starts, where it
   * is cleared. Returns true if this call newly invalidated the lap.
   */
  invalidate(reason = 'manual') {
    if (this._invalid) return false;
    this._invalid = true;
    // No credit for an invalid lap: undo any best-sector updates this lap
    // already made before the offence. (Out lap: nothing to undo, and the
    // snapshot predates legitimately-set bests, so leave them alone.)
    if (!this._awaitingStart && this._bestSectorsAtLapStart) {
      this._bestSectorsMs = [...this._bestSectorsAtLapStart];
    }
    this._invalidReason = typeof reason === 'string' && reason ? reason : 'manual';
    return true;
  }

  // ---- main update ---------------------------------------------------------

  /**
   * Feed the car's lap progress (0..1, start line at 0) and clock (ms).
   * Returns an array of events, in the order they occurred:
   *   { type: 'sector',  sectorIndex, sectorTimeMs, lap, valid,
   *                      isBestSector, deltaToBestSectorMs } sector just finished
   *   { type: 'lap',     lap, lapTimeMs, isBest, valid, invalid,
   *                      deltaToBestMs, sectorsMs }          lap just finished
   *   { type: 'invalid', reason }                          lap invalidated
   * Non-finite progress/clock input is ignored and returns [].
   */
  update(progress, nowMs) {
    if (progress == null || nowMs == null) return [];
    const rawProgress = Number(progress);
    let now = Number(nowMs);
    if (!Number.isFinite(rawProgress) || !Number.isFinite(now)) return [];
    const p = wrapProgress(rawProgress);
    // A clock stepping backwards would corrupt interpolation; hold it still.
    if (this._prevNowMs != null && now < this._prevNowMs) now = this._prevNowMs;

    const events = [];

    // First observation: establish position. Landing exactly on the line
    // starts lap 1; anywhere else is the out lap until the line is crossed.
    if (this._prevProgress == null) {
      this._prevProgress = p;
      this._prevNowMs = now;
      this._unwrapped = p;
      this._peakUnwrapped = p;
      if (p === 0) this._startLap(0, now, p, now);
      return events;
    }

    const prevProgress = this._prevProgress;
    const prevNow = this._prevNowMs;
    const prevUnwrapped = this._unwrapped;
    const step = wrappedDelta(prevProgress, p);
    const newUnwrapped = prevUnwrapped + step;
    const teleport = Math.abs(step) > TELEPORT_JUMP + EPS;

    // Interpolated clock time at an unwrapped-progress target crossed this step.
    const timeAt = (target) => {
      if (teleport || step <= EPS) return now;
      const frac = Math.min(1, Math.max(0, (target - prevUnwrapped) / step));
      return prevNow + frac * (now - prevNow);
    };

    if (teleport) {
      this._handleTeleport(p, prevUnwrapped, newUnwrapped, now, events);
    } else if (step > EPS) {
      this._handleForward(p, prevUnwrapped, newUnwrapped, now, timeAt, events);
    } else if (step < -EPS) {
      this._handleBackward(prevUnwrapped, newUnwrapped, events);
    }
    // step ~ 0: stationary, nothing to detect.

    // Wrong-way bookkeeping (teleports resync the peak instead).
    if (!teleport) this._updateWrongWay(newUnwrapped, events);

    this._prevProgress = p;
    this._prevNowMs = now;
    this._unwrapped = newUnwrapped;
    if (this._peakUnwrapped == null || newUnwrapped > this._peakUnwrapped) {
      if (!teleport || step > 0) this._peakUnwrapped = newUnwrapped;
    }

    this._recordSample(p, now);
    this._recordDelta(now);
    return events;
  }

  // ---- internals -----------------------------------------------------------

  _invalidateWithEvent(reason, events) {
    if (this.invalidate(reason)) events.push({ type: 'invalid', reason: this._invalidReason });
  }

  /** Begin timing `this._lap` at the start line (unwrapped integer boundary). */
  _startLap(lineUnwrapped, startMs, currentProgress, nowMs) {
    this._awaitingStart = false;
    this._behindStart = false;
    this._lapStartUnwrapped = lineUnwrapped;
    this._lapStartMs = startMs;
    this._sectorStartMs = startMs;
    this._nextCheckpoint = 0;
    this._sectorTimingValid = true;
    this._invalid = false;
    this._invalidReason = null;
    this._wrongWay = false;
    this._peakUnwrapped = lineUnwrapped;
    this._currentSectorsMs = new Array(this._checkpoints.length + 1).fill(null);
    this._bestSectorsAtLapStart = [...this._bestSectorsMs];
    this._deltaHistory = []; // delta jumps at the line; trend restarts
    this._deltaSuppressed = false;
    this._samples = [{ progress: 0, timeMs: 0 }];
    if (currentProgress > EPS && currentProgress < 0.5) {
      // The step carried past the line; seed a sample at the current point.
      this._samples.push({
        progress: currentProgress,
        timeMs: Math.max(0, nowMs - startMs),
      });
    }
  }

  /** Complete the sector ending at `crossingMs`; sectorIndex is 0-based. */
  _completeSector(sectorIndex, crossingMs, events) {
    if (!this._sectorTimingValid || this._sectorStartMs == null) {
      // Timing was resynced (teleport): no trustworthy sector time to report,
      // but sector timing is clean again from this line onwards.
      this._sectorTimingValid = true;
      this._sectorStartMs = crossingMs;
      return;
    }
    const sectorTimeMs = crossingMs - this._sectorStartMs;
    this._sectorStartMs = crossingMs;
    if (!(sectorTimeMs >= 0) || !Number.isFinite(sectorTimeMs)) return;
    this._currentSectorsMs[sectorIndex] = sectorTimeMs;
    this._lastSectorMs = sectorTimeMs;
    const prevBest = this._bestSectorsMs[sectorIndex];
    const isBestSector = !this._invalid && (prevBest == null || sectorTimeMs < prevBest);
    if (isBestSector) this._bestSectorsMs[sectorIndex] = sectorTimeMs;
    events.push({
      type: 'sector',
      sectorIndex,
      sectorTimeMs,
      lap: this._lap,
      valid: !this._invalid,
      isBestSector, // provisional: rolled back if the lap is later invalidated
      // Vs the previous best sector (negative = faster); null if none yet.
      deltaToBestSectorMs: prevBest == null ? null : sectorTimeMs - prevBest,
    });
  }

  /** Complete the current lap at `crossingMs`, then start the next lap there. */
  _completeLap(crossingMs, currentProgress, nowMs, events) {
    const finishedLap = this._lap;
    const lapTimeMs = crossingMs - this._lapStartMs;
    const valid = !this._invalid && Number.isFinite(lapTimeMs) && lapTimeMs > 0;
    const isBest = valid && (this._bestLapMs == null || lapTimeMs < this._bestLapMs);
    // Vs the best before this lap (negative = beat it); null if none yet.
    const deltaToBestMs =
      this._bestLapMs == null || !Number.isFinite(lapTimeMs) ? null : lapTimeMs - this._bestLapMs;

    if (Number.isFinite(lapTimeMs) && lapTimeMs >= 0) this._lastLapMs = lapTimeMs;
    this._lastLapValid = valid;
    this._lastLapSectorsMs = [...this._currentSectorsMs];
    this._lapsCompleted += 1;

    if (isBest) {
      this._bestLapMs = lapTimeMs;
      this._bestLapNumber = finishedLap;
      this._bestLapSectorsMs = [...this._currentSectorsMs];
      // Delta reference: this lap's samples, capped with the finish line.
      const samples = this._samples.filter((s) => s.progress < 1);
      samples.push({ progress: 1, timeMs: lapTimeMs });
      this._bestSamples = samples;
    }

    events.push({
      type: 'lap', lap: finishedLap, lapTimeMs, isBest,
      valid, invalid: !valid, deltaToBestMs,
      sectorsMs: [...this._currentSectorsMs],
    });
    this._lap = finishedLap + 1;
    this._startLap(this._lapStartUnwrapped + 1, crossingMs, currentProgress, nowMs);
  }

  _handleForward(p, prevUnwrapped, newUnwrapped, now, timeAt, events) {
    // Out lap: any forward crossing of an integer boundary is the start line.
    if (this._awaitingStart) {
      const line = Math.floor(prevUnwrapped) + 1;
      if (newUnwrapped >= line - EPS) {
        this._startLap(line, timeAt(line), p, now);
        this._crossCheckpoints(prevUnwrapped, newUnwrapped, timeAt, events);
      }
      return;
    }

    // Re-crossing the line forwards after reversing behind it restarts the
    // same lap number cleanly instead of counting a lap.
    if (this._behindStart) {
      const line = this._lapStartUnwrapped;
      if (newUnwrapped >= line - EPS) {
        this._startLap(line, timeAt(line), p, now);
        this._crossCheckpoints(prevUnwrapped, newUnwrapped, timeAt, events);
      }
      return;
    }

    // Normal running: checkpoints first (in order), then the finish line.
    // Targets are unwrapped coordinates, so the 0.99 -> 0.01 wrap is just
    // crossing lapStartUnwrapped + 1. Loop because one step may carry past
    // the line and into the next lap's first checkpoint(s).
    let guard = 0;
    while (guard++ < 8) {
      const finishLine = this._lapStartUnwrapped + 1;
      const nextCp =
        this._nextCheckpoint < this._checkpoints.length
          ? this._lapStartUnwrapped + this._checkpoints[this._nextCheckpoint]
          : Infinity;
      const target = Math.min(nextCp, finishLine);
      if (newUnwrapped < target - EPS) break;
      if (nextCp < finishLine) {
        this._completeSector(this._nextCheckpoint, timeAt(nextCp), events);
        this._nextCheckpoint += 1;
      } else {
        // Final sector ends at the line, then the lap itself.
        this._completeSector(this._checkpoints.length, timeAt(finishLine), events);
        this._completeLap(timeAt(finishLine), p, now, events);
      }
    }
  }

  /** Sector crossings within the step that (re)started a lap. */
  _crossCheckpoints(prevUnwrapped, newUnwrapped, timeAt, events) {
    while (this._nextCheckpoint < this._checkpoints.length) {
      const target = this._lapStartUnwrapped + this._checkpoints[this._nextCheckpoint];
      if (target <= prevUnwrapped + EPS) {
        // Already past it when the lap started (step carried over the line
        // and the checkpoint): count it crossed without a bogus sector time.
        this._nextCheckpoint += 1;
        this._sectorTimingValid = false;
        continue;
      }
      if (newUnwrapped < target - EPS) break;
      this._completeSector(this._nextCheckpoint, timeAt(target), events);
      this._nextCheckpoint += 1;
    }
  }

  _handleBackward(prevUnwrapped, newUnwrapped, events) {
    // Reversing back across the start line: suspend lap credit until the car
    // re-crosses forwards (handled in _handleForward). The wrong-way check
    // in update() decides whether this also invalidates the lap.
    if (
      !this._awaitingStart &&
      !this._behindStart &&
      prevUnwrapped >= this._lapStartUnwrapped - EPS &&
      newUnwrapped < this._lapStartUnwrapped - EPS
    ) {
      this._behindStart = true;
    }
    // Reversing across a checkpoint does not rewind the sector pointer, so
    // driving forwards over it again cannot emit a duplicate sector event.
    void events;
  }

  _handleTeleport(p, prevUnwrapped, newUnwrapped, now, events) {
    const step = newUnwrapped - prevUnwrapped;
    this._invalidateWithEvent('teleport', events);

    if (this._awaitingStart) {
      // No lap credit for teleporting over the line on the out lap; the car
      // must still cross it driving forwards to start lap 1.
      this._peakUnwrapped = newUnwrapped;
      return;
    }

    const finishLine = this._lapStartUnwrapped + 1;
    const crossedFinishForwards =
      !this._behindStart && step > 0 && prevUnwrapped < finishLine && newUnwrapped >= finishLine;

    if (crossedFinishForwards) {
      // Respawn/cut across the line: count the invalid lap, start the next
      // lap clean from now (crossing instant is unknowable for a teleport).
      this._completeLap(now, p, now, events);
      this._resyncSector(p, now);
      this._peakUnwrapped = newUnwrapped;
      // Samples seeded from the line would claim the car is at progress p at
      // time ~0; drop them so delta stays honest until the next lap.
      this._samples = [{ progress: p, timeMs: 0 }];
      this._deltaSuppressed = true;
      return;
    }

    if (newUnwrapped < this._lapStartUnwrapped - EPS) {
      this._behindStart = true;
    } else if (this._behindStart && newUnwrapped >= this._lapStartUnwrapped) {
      // Teleported back onto the course past the line: restart this lap.
      this._startLap(this._lapStartUnwrapped, now, p, now);
      this._resyncSector(p, now);
      this._samples = [{ progress: p, timeMs: 0 }];
      this._deltaSuppressed = true;
      this._peakUnwrapped = newUnwrapped;
      return;
    }

    this._resyncSector(p, now);
    this._peakUnwrapped = newUnwrapped;
  }

  /** Point sector tracking at the sector containing progress `p`. */
  _resyncSector(p, now) {
    let next = 0;
    while (next < this._checkpoints.length && p >= this._checkpoints[next]) next++;
    this._nextCheckpoint = next;
    this._sectorStartMs = now;
    this._sectorTimingValid = false; // next sector time would be partial
  }

  _updateWrongWay(newUnwrapped, events) {
    if (this._peakUnwrapped == null) return;
    const drop = this._peakUnwrapped - newUnwrapped;
    if (drop > WRONG_WAY_DROP) {
      if (!this._wrongWay) {
        this._wrongWay = true;
        // No lap to invalidate on the out lap; flag only, for HUD warnings.
        if (!this._awaitingStart) this._invalidateWithEvent('wrong-way', events);
      }
    } else if (drop <= EPS) {
      this._wrongWay = false; // back at/above the furthest point: on course
    }
  }

  /** Keep a ~1.25 s trail of cumulative delta for pacingMsPerSec(). */
  _recordDelta(now) {
    const delta = this.deltaMs(now);
    if (delta == null) {
      this._deltaHistory.length = 0; // no reference / behind line: no trend
      return;
    }
    const last = this._deltaHistory[this._deltaHistory.length - 1];
    if (last && now - last.nowMs < 20) return; // ~50 Hz is plenty
    this._deltaHistory.push({ nowMs: now, deltaMs: delta });
    while (this._deltaHistory.length > 2 && now - this._deltaHistory[1].nowMs > 1250) {
      this._deltaHistory.shift();
    }
  }

  _recordSample(p, now) {
    if (this._awaitingStart || this._behindStart || this._lapStartMs == null) return;
    const last = this._samples[this._samples.length - 1];
    if (!last) {
      this._samples.push({ progress: p, timeMs: Math.max(0, now - this._lapStartMs) });
      return;
    }
    // Only forward progress extends the reference; wrong-way excursions and
    // the drive back over already-sampled ground add nothing.
    if (p - last.progress >= SAMPLE_STEP) {
      this._samples.push({ progress: p, timeMs: Math.max(0, now - this._lapStartMs) });
    }
  }
}

/** Linear interpolation of elapsed time at `progress` over sorted samples. */
function interpolateSamples(samples, progress) {
  if (!samples.length || !Number.isFinite(progress)) return null;
  if (progress <= samples[0].progress) return samples[0].timeMs;
  const last = samples[samples.length - 1];
  if (progress >= last.progress) return last.timeMs;
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].progress <= progress) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b.progress - a.progress;
  if (span <= EPS) return b.timeMs;
  const frac = (progress - a.progress) / span;
  return a.timeMs + frac * (b.timeMs - a.timeMs);
}
