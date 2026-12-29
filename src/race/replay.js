// replay.js — whole-race replay recording + playback (all cars).
//
// Pure module: no three.js, no DOM, safe to import in Node for tests.
// Rendering is the caller's job: feed ReplayPlayer.update() states into the
// same car-mesh sync used for live cars (they carry x/z/heading/steeringAngle/
// wheelSpin in the contract vehicle-state shape).
//
// Usage:
//   const recorder = new ReplayRecorder();          // 20 Hz, up to 30 min
//   recorder.start();                               // optional; see below
//   recorder.record(raceTimeSec, states);           // every frame; throttled
//   const data = recorder.stop();                   // { duration, carCount, frames }
//   const player = new ReplayPlayer(data);
//   player.play();
//   const { t, states, ended } = player.update(dt); // dt = real seconds
//   player.seek(42.5); player.setSpeed(0.5); player.pause();
//
// Recorded frame shape (compact plain arrays, JSON-safe):
//   { t, cars: [ [x, z, heading, speedKmh, gear, rpm,
//                 steeringAngle, throttle, brake], ... ] }
// Times are seconds relative to the first stored frame (which is t = 0),
// whatever clock the caller fed record() — race time, performance-based, etc.
//
// Input states are contract vehicle states; throttle/brake are read from
// state.throttle / state.brake, falling back to state.input.* /
// state.controls.* (snapshots without them record 0). Heading convention
// matches the rest of the game: forward = (sin(heading), -cos(heading)).
//
// Memory is bounded by construction: at most sampleHz * maxSeconds + 1
// frames are ever stored (default 36,001), each holding carCount * 9 numbers.
// Recording past maxSeconds is dropped and flagged via recorder.truncated
// rather than growing without limit or silently decimating.
//
// Playback states add computed vx/vz (m/s, from the frame-to-frame position
// derivative) and wheelSpin [fl, fr, rl, rr] in rad/s (forward speed /
// 0.33 m tyre radius, signed so += spin * dt rolls forward; all four wheels
// share one value since per-wheel spin is not recorded). vx/vz/wheelSpin are
// in replay-time units, like speedKmh: at player.speed !== 1, a caller
// syncing meshes with real dt should pass dt * player.speed (or scale
// wheelSpin) so the wheels turn at the visual rate.

export const REPLAY_SAMPLE_HZ = 20;
export const REPLAY_MAX_SECONDS = 1800; // 30 minutes
export const REPLAY_MIN_SPEED = 0.25;
export const REPLAY_MAX_SPEED = 4;

// Field indices inside a compact per-car array.
const F_X = 0;
const F_Z = 1;
const F_HEADING = 2;
const F_SPEED_KMH = 3;
const F_GEAR = 4;
const F_RPM = 5;
const F_STEERING = 6;
const F_THROTTLE = 7;
const F_BRAKE = 8;
const FIELD_COUNT = 9;

const TYRE_RADIUS_M = 0.33;
const TAU = Math.PI * 2;
const EPS = 1e-9;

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

/** Round for compact storage; also avoids -0 in JSON output. */
function roundTo(v, decimals) {
  const p = 10 ** decimals;
  const r = Math.round(v * p) / p;
  return r === 0 ? 0 : r;
}

/** First finite number among the candidates, else undefined. */
function firstFinite(...values) {
  for (const v of values) {
    if (isFiniteNumber(v)) return v;
    if (v === true) return 1; // boolean throttle/brake from simple inputs
    if (v === false) return 0;
  }
  return undefined;
}

function zeroCar() {
  return new Array(FIELD_COUNT).fill(0);
}

/**
 * Coerce one car (contract state object, or an already-compact 9-array) into
 * a compact recorded array. An unusable pose (non-finite x/z/heading) falls
 * back to `prev` (the car's last recorded array) or zeros, so one bad frame
 * never poisons the replay with NaNs; secondary fields default to 0.
 */
function sanitizeCar(raw, prev) {
  let x, z, heading, speedKmh, gear, rpm, steering, throttle, brake;
  if (Array.isArray(raw)) {
    [x, z, heading, speedKmh, gear, rpm, steering, throttle, brake] = raw;
  } else if (raw && typeof raw === 'object') {
    x = raw.x;
    z = raw.z;
    heading = raw.heading;
    speedKmh = raw.speedKmh;
    if (!isFiniteNumber(speedKmh) && isFiniteNumber(raw.vx) && isFiniteNumber(raw.vz)) {
      speedKmh = Math.hypot(raw.vx, raw.vz) * 3.6;
    }
    gear = raw.gear;
    rpm = raw.rpm;
    steering = raw.steeringAngle;
    throttle = firstFinite(raw.throttle, raw.input?.throttle, raw.controls?.throttle);
    brake = firstFinite(raw.brake, raw.input?.brake, raw.controls?.brake);
  } else {
    return prev ? prev.slice() : zeroCar();
  }

  if (!isFiniteNumber(x) || !isFiniteNumber(z) || !isFiniteNumber(heading)) {
    if (!prev) return zeroCar();
    // Keep the last good pose, but still take any valid secondary fields.
    x = prev[F_X];
    z = prev[F_Z];
    heading = prev[F_HEADING];
  }
  return [
    roundTo(x, 3),
    roundTo(z, 3),
    roundTo(normalizeAngle(heading), 5),
    isFiniteNumber(speedKmh) ? roundTo(clamp(speedKmh, 0, 1000), 2) : 0,
    isFiniteNumber(gear) ? clamp(Math.round(gear), -1, 12) : 0,
    isFiniteNumber(rpm) ? Math.round(clamp(rpm, 0, 30000)) : 0,
    isFiniteNumber(steering) ? roundTo(clamp(steering, -TAU, TAU), 4) : 0,
    isFiniteNumber(throttle) ? roundTo(clamp(throttle, 0, 1), 3) : 0,
    isFiniteNumber(brake) ? roundTo(clamp(brake, 0, 1), 3) : 0,
  ];
}

/** Sanitize a frame's car list, padding/truncating to exactly `carCount`. */
function sanitizeCars(rawCars, carCount, prevCars) {
  const cars = new Array(carCount);
  for (let i = 0; i < carCount; i++) {
    const prev = prevCars && prevCars[i] ? prevCars[i] : null;
    cars[i] = sanitizeCar(Array.isArray(rawCars) ? rawCars[i] : undefined, prev);
  }
  return cars;
}

// ---------------------------------------------------------------------------
// ReplayRecorder
// ---------------------------------------------------------------------------

export class ReplayRecorder {
  /**
   * @param {object} [opts]
   * @param {number} [opts.sampleHz=20]     Recording rate (clamped 1..120).
   * @param {number} [opts.maxSeconds=1800] Hard duration cap (clamped 1..86400);
   *                                        frames past it are dropped.
   */
  constructor(opts = {}) {
    const o = opts && typeof opts === 'object' ? opts : {};
    this.sampleHz = isFiniteNumber(o.sampleHz)
      ? clamp(o.sampleHz, 1, 120)
      : REPLAY_SAMPLE_HZ;
    this.maxSeconds = isFiniteNumber(o.maxSeconds)
      ? clamp(o.maxSeconds, 1, 86400)
      : REPLAY_MAX_SECONDS;
    this._interval = 1 / this.sampleHz;
    this._maxFrames = Math.floor(this.maxSeconds * this.sampleHz) + 2;
    this._mode = 'idle'; // 'idle' | 'recording' | 'stopped'
    this._frames = [];
    this._carCount = 0;
    this._originT = null; // caller-clock time of the first stored frame
    this._nextDue = 0; // next relative time a frame is due
    this._truncated = false;
  }

  /** Seconds covered so far (timestamp of the last stored frame). */
  get duration() {
    return this._frames.length ? this._frames[this._frames.length - 1].t : 0;
  }

  get carCount() {
    return this._carCount;
  }

  get frameCount() {
    return this._frames.length;
  }

  get recording() {
    return this._mode === 'recording';
  }

  get isRecording() {
    return this.recording;
  }

  /** True once frames were dropped for exceeding maxSeconds / the frame cap. */
  get truncated() {
    return this._truncated;
  }

  /**
   * Begin a fresh recording, discarding any previous one. Optional: after
   * construction or clear(), the first record() starts implicitly. After
   * stop(), record() is ignored until start() is called again, so a game
   * loop that keeps feeding frames during teardown cannot wipe the replay.
   */
  start() {
    this._frames = [];
    this._carCount = 0;
    this._originT = null;
    this._nextDue = 0;
    this._truncated = false;
    this._mode = 'recording';
    return this;
  }

  /** Alias for start() (fresh recording). */
  reset() {
    return this.start();
  }

  /** Discard everything and go idle; the next record() starts implicitly. */
  clear() {
    this._frames = [];
    this._carCount = 0;
    this._originT = null;
    this._nextDue = 0;
    this._truncated = false;
    this._mode = 'idle';
    return this;
  }

  /**
   * Offer one frame of car states for recording. Internally throttled to
   * sampleHz, so call it every rendered/physics frame.
   *
   * @param {number} tSec   Timestamp in seconds on any monotonic clock;
   *                        stored relative to the first frame.
   * @param {Array|object} states  Contract vehicle states, one per car
   *                        (a single state object is treated as one car).
   * @returns {boolean} true when a frame was stored (or replaced in place).
   */
  record(tSec, states) {
    if (!isFiniteNumber(tSec)) return false;
    const list = Array.isArray(states)
      ? states
      : states && typeof states === 'object'
        ? [states]
        : null;
    if (!list || list.length === 0) return false;
    if (this._mode === 'stopped') return false;
    if (this._mode === 'idle') this.start();

    if (this._originT === null) this._originT = tSec;
    let rel = tSec - this._originT;
    if (rel < -EPS) return false; // clock went backwards before frame zero
    if (rel < 0) rel = 0;
    if (rel > this.maxSeconds) {
      this._truncated = true;
      return false;
    }

    const last = this._frames[this._frames.length - 1];
    if (last) {
      if (rel < last.t - EPS) return false; // out of order
      if (rel - last.t <= EPS) {
        // Same instant offered again (e.g. a final pose at the stop time):
        // replace in place rather than storing a zero-length segment.
        last.cars = this._buildCars(list, last.cars);
        return true;
      }
      // Throttle, with a quarter-interval early tolerance so a 60 fps loop
      // lands cleanly on 20 Hz instead of slipping to ~15 Hz on float jitter.
      if (rel + this._interval * 0.25 < this._nextDue) return false;
      if (this._frames.length >= this._maxFrames) {
        this._truncated = true;
        return false;
      }
    }

    const cars = this._buildCars(list, last ? last.cars : null);
    this._frames.push({ t: roundTo(rel, 4), cars });
    while (this._nextDue <= rel + this._interval * 0.25) {
      this._nextDue += this._interval;
    }
    return true;
  }

  /**
   * Build a frame's compact car arrays, keeping carCount consistent: cars
   * missing from this frame repeat their last pose, and a car appearing for
   * the first time mid-recording is backfilled into earlier frames at its
   * first pose (parked at spawn) so every frame has the same shape.
   */
  _buildCars(list, prevCars) {
    if (list.length > this._carCount) {
      const cars = sanitizeCars(list, list.length, prevCars);
      for (const frame of this._frames) {
        for (let i = this._carCount; i < list.length; i++) {
          frame.cars.push(cars[i].slice());
        }
      }
      this._carCount = list.length;
      return cars;
    }
    return sanitizeCars(list, this._carCount, prevCars);
  }

  /** Deep-copied replay data; safe for the caller to keep or serialize. */
  toData() {
    return {
      duration: this.duration,
      carCount: this._carCount,
      sampleHz: roundTo(this.sampleHz, 3),
      frames: this._frames.map((f) => ({
        t: f.t,
        cars: f.cars.map((c) => c.slice()),
      })),
    };
  }

  /** Same as toData(). */
  get data() {
    return this.toData();
  }

  /**
   * End recording and return the replay data
   * { duration, carCount, sampleHz, frames: [{ t, cars: [[...9], ...] }] }.
   * Idempotent; the recording is kept, so duration/toData() still work.
   */
  stop() {
    this._mode = 'stopped';
    return this.toData();
  }
}

// ---------------------------------------------------------------------------
// ReplayPlayer
// ---------------------------------------------------------------------------

/**
 * Normalize anything replay-like into { frames, carCount, duration } with
 * sanitized compact cars and times rebased so the first frame is t = 0.
 * Accepts: recorder.stop() data, a ReplayRecorder (or anything with
 * toData()/stop()), a bare frames array, frames whose cars are state
 * objects ({ t, states: [...] } as the game buffers internally), or a JSON
 * string of any of those. Anything unusable yields an empty replay.
 */
function normalizeReplayData(data) {
  const empty = { frames: [], carCount: 0, duration: 0 };
  let raw = data;
  try {
    if (typeof raw === 'string') raw = JSON.parse(raw);
    if (raw && typeof raw === 'object' && !Array.isArray(raw) && !Array.isArray(raw.frames)) {
      if (typeof raw.toData === 'function') raw = raw.toData();
      else if (typeof raw.stop === 'function' && typeof raw.record === 'function') {
        raw = raw.stop();
      } else if (Array.isArray(raw.cars) || Array.isArray(raw.states)) {
        raw = { frames: [raw] }; // a single frame
      }
    }
  } catch {
    return empty;
  }

  const rawFrames = Array.isArray(raw) ? raw : raw && Array.isArray(raw.frames) ? raw.frames : null;
  if (!rawFrames || rawFrames.length === 0) return empty;

  // Collect usable frames (finite t, at least one car slot).
  const collected = [];
  let carCount = 0;
  for (const frame of rawFrames) {
    if (!frame || typeof frame !== 'object' || !isFiniteNumber(frame.t)) continue;
    const rawCars = Array.isArray(frame.cars)
      ? frame.cars
      : Array.isArray(frame.states)
        ? frame.states
        : null;
    if (!rawCars || rawCars.length === 0) continue;
    carCount = Math.max(carCount, rawCars.length);
    collected.push({ t: frame.t, rawCars });
  }
  if (collected.length === 0 || carCount === 0) return empty;
  if (isFiniteNumber(raw.carCount)) {
    carCount = Math.max(carCount, clamp(Math.round(raw.carCount), 0, 256));
  }

  collected.sort((a, b) => a.t - b.t);
  // Dedupe equal timestamps, keeping the last frame offered at that instant.
  const deduped = [];
  for (const frame of collected) {
    if (deduped.length && frame.t - deduped[deduped.length - 1].t <= EPS) {
      deduped[deduped.length - 1] = frame;
    } else {
      deduped.push(frame);
    }
  }

  const origin = deduped[0].t;
  const frames = [];
  let prevCars = null;
  for (const frame of deduped) {
    const cars = sanitizeCars(frame.rawCars, carCount, prevCars);
    frames.push({ t: roundTo(frame.t - origin, 4), cars });
    prevCars = cars;
  }
  // Cars that only appear partway through were padded with zeros above;
  // backfill them at their first real pose instead of the world origin.
  for (let i = 0; i < carCount; i++) {
    let firstReal = -1;
    for (let f = 0; f < deduped.length; f++) {
      if (deduped[f].rawCars[i] !== undefined) {
        firstReal = f;
        break;
      }
    }
    if (firstReal > 0) {
      for (let f = 0; f < firstReal; f++) frames[f].cars[i] = frames[firstReal].cars[i].slice();
    }
  }

  let duration = frames[frames.length - 1].t;
  // A declared duration longer than the frame span (recording stopped after
  // the last sample) holds the final pose; only trust it when frame times
  // already start at 0, so an absolute-clock duration is not misread.
  if (origin <= EPS && isFiniteNumber(raw.duration) && raw.duration > duration) {
    duration = roundTo(raw.duration, 4);
  }
  return { frames, carCount, duration };
}

export class ReplayPlayer {
  /**
   * @param {object|Array|string} [data]  ReplayRecorder.stop() output (or any
   *        shape normalizeReplayData accepts). Empty/invalid data is safe:
   *        duration 0, update() returns no states with ended: true.
   */
  constructor(data) {
    const normalized = normalizeReplayData(data);
    this._frames = normalized.frames;
    this._carCount = normalized.carCount;
    this._duration = normalized.duration;
    this._time = 0;
    this._playing = false;
    this._speed = 1;
    this._ended = this._frames.length === 0 || this._duration <= 0;
    this._seg = 0; // cached segment index for sequential playback
  }

  get duration() {
    return this._duration;
  }

  get carCount() {
    return this._carCount;
  }

  get frameCount() {
    return this._frames.length;
  }

  /** Current playback position in seconds (0..duration). Assigning seeks. */
  get time() {
    return this._time;
  }

  set time(t) {
    this.seek(t);
  }

  get playing() {
    return this._playing;
  }

  set playing(v) {
    if (v) this.play();
    else this.pause();
  }

  /** Playback rate, always within 0.25..4. Assigning clamps like setSpeed. */
  get speed() {
    return this._speed;
  }

  set speed(s) {
    this.setSpeed(s);
  }

  /** True when there is nothing (left) to play: empty data or at the end. */
  get ended() {
    return this._ended;
  }

  /**
   * Start/resume playback. Playing from the end restarts at 0, so a replay
   * UI's play button doubles as "watch again". No-op on empty data.
   */
  play() {
    if (this._frames.length === 0 || this._duration <= 0) {
      this._playing = false;
      return this;
    }
    if (this._time >= this._duration) this.seek(0);
    this._playing = true;
    this._ended = false;
    return this;
  }

  pause() {
    this._playing = false;
    return this;
  }

  /** Pause and rewind to 0. */
  stop() {
    this._playing = false;
    this.seek(0);
    return this;
  }

  toggle() {
    return this._playing ? this.pause() : this.play();
  }

  /**
   * Jump to t seconds (clamped to 0..duration; non-finite input is ignored).
   * Seeking to the end ends playback; seeking back from the end clears the
   * ended flag without auto-resuming. Returns the new time.
   */
  seek(t) {
    if (!isFiniteNumber(t)) return this._time;
    this._time = clamp(t, 0, this._duration);
    this._seg = 0;
    if (this._duration > 0 && this._time >= this._duration) {
      this._ended = true;
      this._playing = false;
    } else if (this._frames.length > 0 && this._duration > 0) {
      this._ended = false;
    }
    return this._time;
  }

  /** Set playback rate, clamped to 0.25..4. Returns the applied speed. */
  setSpeed(s) {
    if (isFiniteNumber(s)) this._speed = clamp(s, REPLAY_MIN_SPEED, REPLAY_MAX_SPEED);
    return this._speed;
  }

  /**
   * Advance playback by dt real seconds (scaled by speed) when playing, and
   * return the interpolated car states at the new position. Safe to call
   * while paused / scrubbing: dt is then ignored and current states are
   * returned. Negative or non-finite dt counts as 0 (use seek to rewind).
   *
   * @returns {{ t: number, ended: boolean, states: Array<{
   *   x, z, heading, speedKmh, gear, rpm, steeringAngle, throttle, brake,
   *   wheelSpin: number[], vx, vz }> }}
   */
  update(dt) {
    if (this._playing && isFiniteNumber(dt) && dt > 0) {
      this._time += dt * this._speed;
      if (this._time >= this._duration) {
        this._time = this._duration;
        this._playing = false;
        this._ended = true;
      }
    }
    return { t: this._time, states: this._statesAt(this._time), ended: this._ended };
  }

  /** Interpolated states at t without moving the playback clock. */
  sample(t) {
    const at = isFiniteNumber(t) ? clamp(t, 0, this._duration) : this._time;
    return this._statesAt(at);
  }

  _statesAt(t) {
    const frames = this._frames;
    if (frames.length === 0) return [];
    const first = frames[0];
    const last = frames[frames.length - 1];

    let a;
    let b;
    let f;
    let velA; // segment used for the vx/vz derivative
    let velB;
    if (frames.length === 1 || t <= first.t) {
      a = b = first;
      f = 0;
      velA = first;
      velB = frames.length > 1 ? frames[1] : first;
    } else if (t >= last.t) {
      a = b = last;
      f = 0;
      velA = frames[frames.length - 2];
      velB = last;
    } else {
      // Reuse the cached segment during sequential playback; binary-search
      // after seeks or when the cache misses.
      let lo = this._seg;
      if (
        lo < 0 ||
        lo >= frames.length - 1 ||
        frames[lo].t > t ||
        frames[lo + 1].t <= t
      ) {
        lo = 0;
        let hi = frames.length - 1;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (frames[mid].t <= t) lo = mid;
          else hi = mid;
        }
        this._seg = lo;
      }
      a = frames[lo];
      b = frames[lo + 1];
      velA = a;
      velB = b;
      const span = b.t - a.t;
      f = span > 0 ? clamp((t - a.t) / span, 0, 1) : 0;
    }

    const velSpan = velB.t - velA.t;
    const states = new Array(this._carCount);
    for (let i = 0; i < this._carCount; i++) {
      const ca = a.cars[i] || zeroCar();
      const cb = b.cars[i] || ca;
      const heading = angleLerp(ca[F_HEADING], cb[F_HEADING], f);
      const gear = f < 0.5 ? ca[F_GEAR] : cb[F_GEAR];
      const speedKmh = lerp(ca[F_SPEED_KMH], cb[F_SPEED_KMH], f);

      let vx;
      let vz;
      if (velSpan > EPS && velA.cars[i] && velB.cars[i]) {
        vx = (velB.cars[i][F_X] - velA.cars[i][F_X]) / velSpan;
        vz = (velB.cars[i][F_Z] - velA.cars[i][F_Z]) / velSpan;
      } else {
        // Single frame: derive velocity from heading + recorded speed.
        const vf = ((gear < 0 ? -1 : 1) * speedKmh) / 3.6;
        vx = Math.sin(heading) * vf;
        vz = -Math.cos(heading) * vf;
      }
      // Forward component of velocity -> wheel angular velocity (rad/s).
      const forwardSpeed = vx * Math.sin(heading) - vz * Math.cos(heading);
      const spin = forwardSpeed / TYRE_RADIUS_M;

      states[i] = {
        x: lerp(ca[F_X], cb[F_X], f),
        z: lerp(ca[F_Z], cb[F_Z], f),
        heading,
        speedKmh,
        gear,
        rpm: lerp(ca[F_RPM], cb[F_RPM], f),
        steeringAngle: lerp(ca[F_STEERING], cb[F_STEERING], f),
        throttle: lerp(ca[F_THROTTLE], cb[F_THROTTLE], f),
        brake: lerp(ca[F_BRAKE], cb[F_BRAKE], f),
        wheelSpin: [spin, spin, spin, spin],
        vx,
        vz,
      };
    }
    return states;
  }
}

export default ReplayPlayer;
