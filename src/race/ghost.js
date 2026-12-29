// ghost.js — best-lap ghost recording / playback for time-trial & hotlap modes.
//
// Pure module: no three.js, no DOM (localStorage access is guarded), safe to
// import in Node for tests. All rendering of the ghost car is the caller's job:
// feed playback() output into the same car-mesh sync used for real cars.
//
// Usage:
//   const ghost = new Ghost();
//   ghost.loadBest('web-ac:ghost:<trackId>:<carId>');   // optional, persisted best
//   ghost.startLap(performance.now());                  // at lap start
//   ghost.record(vehicle.state, performance.now());     // every frame; throttled inside
//   const isBest = ghost.finishLap(lapTimeMs);          // at lap end
//   if (isBest) ghost.saveBest('web-ac:ghost:<trackId>:<carId>');
//   // while driving the next lap:
//   const pose = ghost.playback(lapElapsedMs);          // -> state | null
//
// Clock note: startLap()/record() must use the same clock (e.g. performance.now()
// or Date.now()). playback() takes lap-elapsed milliseconds, clock-independent.
//
// Recorded state shape (subset of the contract vehicle state):
//   { x, z, heading, speedKmh, gear, rpm, steeringAngle }

export const GHOST_SAMPLE_HZ = 20;
export const GHOST_MAX_LAP_MS = 10 * 60 * 1000; // laps up to 10 minutes
export const GHOST_MAX_SAMPLES = GHOST_SAMPLE_HZ * (GHOST_MAX_LAP_MS / 1000); // 12,000
export const DEFAULT_GHOST_KEY = 'web-ac:ghost:best';

const TAU = Math.PI * 2;
const SERIALIZE_VERSION = 1;

// ---------------------------------------------------------------------------
// Small defensive helpers (everything here is NaN-safe)
// ---------------------------------------------------------------------------

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, f) {
  return a + (b - a) * f;
}

/** Normalize an angle to [-PI, PI]. */
function normalizeAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Interpolate angles the short way around the circle. */
function angleLerp(a, b, f) {
  return normalizeAngle(a + normalizeAngle(b - a) * f);
}

/** Round for compact serialization; also avoids -0 in JSON output. */
function roundTo(v, decimals) {
  const p = 10 ** decimals;
  const r = Math.round(v * p) / p;
  return r === 0 ? 0 : r;
}

/**
 * Validate/coerce a vehicle state into the recorded shape.
 * Returns null when the pose itself is unusable (non-finite x/z/heading);
 * secondary fields fall back to 0 rather than rejecting the sample.
 */
function sanitizeState(state) {
  if (!state || typeof state !== 'object') return null;
  if (!isFiniteNumber(state.x) || !isFiniteNumber(state.z) || !isFiniteNumber(state.heading)) {
    return null;
  }
  return {
    x: state.x,
    z: state.z,
    heading: normalizeAngle(state.heading),
    speedKmh: isFiniteNumber(state.speedKmh) ? clamp(state.speedKmh, 0, 1000) : 0,
    gear: isFiniteNumber(state.gear) ? clamp(Math.round(state.gear), -1, 12) : 0,
    rpm: isFiniteNumber(state.rpm) ? clamp(state.rpm, 0, 30000) : 0,
    steeringAngle: isFiniteNumber(state.steeringAngle)
      ? clamp(state.steeringAngle, -TAU, TAU)
      : 0,
  };
}

/**
 * Validate one serialized sample. Accepts the compact array form written by
 * serialize() — [t, x, z, heading, speedKmh, gear, rpm, steeringAngle] —
 * and the object form { t, x, z, ... } for forward compatibility.
 * Returns an internal sample { t, ...state } or null.
 */
function sanitizeSample(raw) {
  let t;
  let state;
  if (Array.isArray(raw)) {
    [t] = raw;
    state = sanitizeState({
      x: raw[1],
      z: raw[2],
      heading: raw[3],
      speedKmh: raw[4],
      gear: raw[5],
      rpm: raw[6],
      steeringAngle: raw[7],
    });
  } else if (raw && typeof raw === 'object') {
    t = raw.t;
    state = sanitizeState(raw);
  } else {
    return null;
  }
  if (!state || !isFiniteNumber(t) || t < 0) return null;
  return { t: Math.round(t), ...state };
}

/**
 * Halve a sample list (keep every other sample, plus the final one so the
 * lap's end pose survives). Timestamps are untouched, so interpolation and
 * delta timing stay correct — just at half the temporal resolution.
 */
function decimate(samples) {
  const out = samples.filter((_, i) => i % 2 === 0);
  const last = samples[samples.length - 1];
  if (samples.length > 2 && out[out.length - 1] !== last) out.push(last);
  return out;
}

/** Strip the timestamp, returning a fresh state object the caller may mutate. */
function copyState(sample) {
  return {
    x: sample.x,
    z: sample.z,
    heading: sample.heading,
    speedKmh: sample.speedKmh,
    gear: sample.gear,
    rpm: sample.rpm,
    steeringAngle: sample.steeringAngle,
  };
}

function validKey(key) {
  return typeof key === 'string' && key.trim().length > 0 ? key : null;
}

// ---------------------------------------------------------------------------
// Ghost
// ---------------------------------------------------------------------------

export class Ghost {
  /**
   * @param {object} [options]
   * @param {number} [options.sampleHz=20]  Recording rate (clamped 1..120).
   * @param {number} [options.maxSamples]   Sample cap (clamped 2..GHOST_MAX_SAMPLES).
   */
  constructor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const hz = isFiniteNumber(opts.sampleHz) ? clamp(opts.sampleHz, 1, 120) : GHOST_SAMPLE_HZ;
    this._baseIntervalMs = 1000 / hz;
    this._intervalMs = this._baseIntervalMs;
    this._maxSamples = isFiniteNumber(opts.maxSamples)
      ? Math.round(clamp(opts.maxSamples, 2, GHOST_MAX_SAMPLES))
      : GHOST_MAX_SAMPLES;

    this._current = []; // samples of the lap being recorded
    this._best = []; // samples of the best completed lap
    this._bestLapMs = null;
    this._lapStartMs = null;
    this._recording = false;
  }

  /** True when a best lap is stored and playback() can return poses. */
  get hasGhost() {
    return this._best.length > 0 && this._bestLapMs !== null;
  }

  /** Best lap time in ms, or null when no lap has been stored. */
  get bestLapMs() {
    return this._bestLapMs;
  }

  get isRecording() {
    return this._recording;
  }

  /** Number of samples in the stored best lap. */
  get sampleCount() {
    return this._best.length;
  }

  /** Number of samples recorded so far in the current lap. */
  get currentSampleCount() {
    return this._current.length;
  }

  /**
   * Begin recording a lap. Discards any in-progress recording; the stored
   * best lap is untouched. Call record() with timestamps from the same clock.
   */
  startLap(nowMs) {
    this._current = [];
    this._intervalMs = this._baseIntervalMs;
    this._lapStartMs = isFiniteNumber(nowMs) ? nowMs : Date.now();
    this._recording = true;
  }

  /**
   * Offer a vehicle state for recording. Internally throttled to ~20 Hz, so
   * call it every frame. If no lap is in progress, one is started implicitly
   * at this timestamp. Invalid states and out-of-order timestamps are ignored.
   *
   * @param {object} state  { x, z, heading, speedKmh, gear, rpm, steeringAngle }
   * @param {number} nowMs  Timestamp on the same clock as startLap().
   * @param {boolean|{force?: boolean}} [options]  force: record even inside
   *        the throttle window (e.g. the exact finish-line pose).
   * @returns {boolean} true when a sample was stored.
   */
  record(state, nowMs, options) {
    const clean = sanitizeState(state);
    if (!clean) return false;
    const force = options === true || (options != null && options.force === true);
    const now = isFiniteNumber(nowMs) ? nowMs : Date.now();

    if (!this._recording) this.startLap(now);
    const elapsed = Math.round(now - this._lapStartMs);
    if (elapsed < 0) return false; // clock went backwards; drop the sample

    const last = this._current[this._current.length - 1];
    if (last) {
      if (elapsed < last.t) return false; // out of order
      if (elapsed === last.t) {
        if (!force) return false;
        this._current[this._current.length - 1] = { t: elapsed, ...clean };
        return true;
      }
      if (!force && elapsed - last.t < this._intervalMs) return false; // throttled
    }

    // Enforce the sample cap (10 min at 20 Hz). Rather than truncating the
    // lap, decimate what we have and double the interval, so even an
    // over-long lap keeps full-span coverage at reduced resolution.
    let guard = 0;
    while (this._current.length >= this._maxSamples && guard < 64) {
      this._current = decimate(this._current);
      this._intervalMs *= 2;
      guard += 1;
    }

    this._current.push({ t: elapsed, ...clean });
    return true;
  }

  /**
   * End the current lap. If it beats the stored best (or none exists), its
   * samples become the ghost. The in-progress recording is always cleared.
   *
   * @param {number} lapTimeMs  Official lap time; when missing/invalid it is
   *        derived from the last sample's timestamp.
   * @returns {boolean} true when this lap became the new best.
   */
  finishLap(lapTimeMs) {
    const samples = this._current;
    this._current = [];
    this._recording = false;
    this._lapStartMs = null;
    this._intervalMs = this._baseIntervalMs;

    if (samples.length === 0) return false;
    let lap = isFiniteNumber(lapTimeMs) && lapTimeMs > 0 ? lapTimeMs : samples[samples.length - 1].t;
    if (!isFiniteNumber(lap) || lap <= 0) return false;
    lap = roundTo(lap, 3);

    if (this.hasGhost && lap >= this._bestLapMs) return false;
    this._best = samples;
    this._bestLapMs = lap;
    return true;
  }

  /** Abandon the in-progress lap (e.g. invalidated for cutting). Best is kept. */
  cancelLap() {
    this._current = [];
    this._recording = false;
    this._lapStartMs = null;
    this._intervalMs = this._baseIntervalMs;
  }

  /** Forget everything: stored best lap and any in-progress recording. */
  reset() {
    this.cancelLap();
    this._best = [];
    this._bestLapMs = null;
  }

  /**
   * Interpolated ghost pose at a lap-elapsed time.
   * x/z/speed/rpm/steering are linearly interpolated, heading takes the
   * short way around the circle, gear steps at the segment midpoint.
   * Times before the first / after the last sample clamp to those poses.
   *
   * @param {number} lapElapsedMs
   * @returns {{x:number,z:number,heading:number,speedKmh:number,gear:number,
   *            rpm:number,steeringAngle:number}|null}
   *          null when there is no ghost or the time is not finite.
   */
  playback(lapElapsedMs) {
    if (!this.hasGhost || !isFiniteNumber(lapElapsedMs)) return null;
    const samples = this._best;
    const first = samples[0];
    const last = samples[samples.length - 1];
    if (lapElapsedMs <= first.t) return copyState(first);
    if (lapElapsedMs >= last.t) return copyState(last);

    // Binary search for the segment [a, b] with a.t <= elapsed < b.t.
    let lo = 0;
    let hi = samples.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].t <= lapElapsedMs) lo = mid;
      else hi = mid;
    }
    const a = samples[lo];
    const b = samples[hi];
    const span = b.t - a.t;
    const f = span > 0 ? clamp((lapElapsedMs - a.t) / span, 0, 1) : 0;

    return {
      x: lerp(a.x, b.x, f),
      z: lerp(a.z, b.z, f),
      heading: angleLerp(a.heading, b.heading, f),
      speedKmh: lerp(a.speedKmh, b.speedKmh, f),
      gear: f < 0.5 ? a.gear : b.gear,
      rpm: lerp(a.rpm, b.rpm, f),
      steeringAngle: lerp(a.steeringAngle, b.steeringAngle, f),
    };
  }

  /**
   * JSON-safe snapshot of the best lap. Samples are compact arrays
   * [t, x, z, heading, speedKmh, gear, rpm, steeringAngle] with values
   * rounded (mm / ~0.001 deg precision) to keep localStorage size sane:
   * a full 10-minute lap serializes to roughly 0.5 MB worst case.
   */
  serialize() {
    return {
      version: SERIALIZE_VERSION,
      bestLapMs: this._bestLapMs,
      sampleHz: roundTo(1000 / this._baseIntervalMs, 3),
      samples: this._best.map((s) => [
        s.t,
        roundTo(s.x, 3),
        roundTo(s.z, 3),
        roundTo(s.heading, 5),
        roundTo(s.speedKmh, 2),
        s.gear,
        Math.round(s.rpm),
        roundTo(s.steeringAngle, 4),
      ]),
    };
  }

  /**
   * Rebuild a Ghost from serialize() output (object or JSON string).
   * Untrusted input is sanitized sample-by-sample; anything unusable
   * yields an empty Ghost. Never throws.
   */
  static deserialize(obj) {
    try {
      const data = typeof obj === 'string' ? JSON.parse(obj) : obj;
      if (!data || typeof data !== 'object' || !Array.isArray(data.samples)) {
        return new Ghost();
      }

      let samples = [];
      for (const raw of data.samples) {
        const s = sanitizeSample(raw);
        if (s) samples.push(s);
      }
      samples.sort((a, b) => a.t - b.t);
      samples = samples.filter((s, i) => i === 0 || s.t > samples[i - 1].t);

      let guard = 0;
      while (samples.length > GHOST_MAX_SAMPLES && guard < 64) {
        samples = decimate(samples);
        guard += 1;
      }
      if (samples.length === 0) return new Ghost();

      const bestLapMs =
        isFiniteNumber(data.bestLapMs) && data.bestLapMs > 0
          ? roundTo(data.bestLapMs, 3)
          : samples[samples.length - 1].t;
      if (!isFiniteNumber(bestLapMs) || bestLapMs <= 0) return new Ghost();

      const ghost = new Ghost(
        isFiniteNumber(data.sampleHz) ? { sampleHz: data.sampleHz } : undefined,
      );
      ghost._best = samples;
      ghost._bestLapMs = bestLapMs;
      return ghost;
    } catch {
      return new Ghost();
    }
  }

  /**
   * Persist the best lap to localStorage under `key`
   * (suggested: `web-ac:ghost:<trackId>:<carId>`).
   * @returns {boolean} false when there is no ghost, the key is invalid,
   *          localStorage is unavailable (Node, privacy mode) or quota is hit.
   */
  saveBest(key = DEFAULT_GHOST_KEY) {
    try {
      const k = validKey(key);
      if (!k || !this.hasGhost) return false;
      const storage = globalThis.localStorage;
      if (!storage || typeof storage.setItem !== 'function') return false;
      storage.setItem(k, JSON.stringify(this.serialize()));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Load a previously saved best lap from localStorage, replacing the
   * current best. On any failure the existing ghost is left untouched.
   * @returns {boolean} true when a ghost was loaded.
   */
  loadBest(key = DEFAULT_GHOST_KEY) {
    try {
      const k = validKey(key);
      if (!k) return false;
      const storage = globalThis.localStorage;
      if (!storage || typeof storage.getItem !== 'function') return false;
      const raw = storage.getItem(k);
      if (typeof raw !== 'string' || raw.length === 0) return false;
      const loaded = Ghost.deserialize(raw);
      if (!loaded.hasGhost) return false;
      this.cancelLap();
      this._best = loaded._best;
      this._bestLapMs = loaded._bestLapMs;
      return true;
    } catch {
      return false;
    }
  }
}

export default Ghost;
