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
// AC transport model (recon/modes/replay-photo-dlc.md): slow-motion to
// fast-forward, rewind as negative speed; discrete UI transport rates are
// 0.25, 0.5, 1, 2, 4 (REPLAY_SPEEDS), while setSpeed() also accepts AC's
// 0.1x slow-motion floor and 5x fast-forward ceiling. Green lap markers with
// prev/next-lap jumps (lap start - 2 s lead), prev/next/player car focus.
// Recorder is auto-record friendly: opt-in circular buffer overwrites the
// oldest frames like AC's session replay, otherwise recording truncates at
// the cap. Either way memory is hard-bounded by duration, frame count, car
// count AND an estimated byte budget, whichever binds first; the player
// decimates oversized foreign data to the same budget instead of trusting it.
//   recorder.markLap(tSec, carIndex);  // or auto-detected from state.lap
//   player.seekNextLap(); player.rewind(); player.nextCar();
//
// Recorded frame shape (compact plain arrays, JSON-safe):
//   { t, cars: [ [x, z, heading, speedKmh, gear, rpm,
//                 steeringAngle, throttle, brake, y], ... ] }
// Times are seconds relative to the first stored frame (which is t = 0),
// whatever clock the caller fed record() — race time, performance-based, etc.
// y is elevation in metres (default 0; older 9-field frames load as y = 0).
//
// Input states are contract vehicle states; throttle/brake are read from
// state.throttle / state.brake, falling back to state.input.* /
// state.controls.* (snapshots without them record 0). Heading convention
// matches the rest of the game: forward = (sin(heading), -cos(heading)).
//
// Memory is bounded by construction: at most sampleHz * maxSeconds + 1
// frames are ever stored (default 36,001), each holding carCount * 9 numbers,
// and never more than REPLAY_MAX_FRAMES frames, REPLAY_MAX_CARS cars, or the
// maxBytes estimated budget. Recording past a cap is dropped and flagged via
// recorder.truncated (or, with circular: true, the oldest frames are
// overwritten and counted in recorder.droppedFrames) rather than growing
// without limit. Playback positions use cubic Hermite interpolation with
// finite-difference tangents (exact for uniform linear motion, smoother than
// linear at 10-20 Hz); a respawn/teleport-sized jump snaps instead of
// smearing the car across the circuit.
//
// Playback states add computed vx/vz (m/s, the Hermite position derivative)
// and wheelSpin [fl, fr, rl, rr] in rad/s (forward speed /
// 0.33 m tyre radius, signed so += spin * dt rolls forward; all four wheels
// share one value since per-wheel spin is not recorded). vx/vz/wheelSpin are
// in replay-time units, like speedKmh: at player.speed !== 1, a caller
// syncing meshes with real dt should pass dt * player.speed (or scale
// wheelSpin) so the wheels turn at the visual rate.

export const REPLAY_SAMPLE_HZ = 20;
export const REPLAY_MAX_SECONDS = 1800; // 30 minutes
export const REPLAY_MIN_SPEED = 0.1; // AC slow-motion floor
export const REPLAY_MAX_SPEED = 5; // AC fast-forward / rewind ceiling
/** Discrete transport rates for stepSpeed()/UI buttons (sign = direction). */
export const REPLAY_SPEEDS = Object.freeze([0.25, 0.5, 1, 2, 4]);
export const REPLAY_MAX_CARS = 64;
export const REPLAY_MAX_FRAMES = 360000; // 5 h at 20 Hz, before byte budget
export const REPLAY_MAX_BYTES = 128 * 1024 * 1024; // estimated, see below
export const REPLAY_MAX_MARKERS = 10000;
export const REPLAY_LAP_LEAD_SECONDS = 2; // AC prev/next lap: start - 2 s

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
const F_Y = 9; // elevation (m), appended after the original 9-field layout
const FIELD_COUNT = 10;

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
 * Estimated resident bytes of one stored frame: frame object + cars array +
 * per car a packed 9-double array with header. Deliberately pessimistic so
 * the byte budget binds before real memory does.
 */
function frameBytes(carCount) {
  return 64 + Math.max(0, carCount) * (FIELD_COUNT * 8 + 56);
}

/** Frame cap implied by a byte budget at a given car count (at least 2). */
function framesForBytes(maxBytes, carCount) {
  return Math.max(2, Math.floor(maxBytes / frameBytes(carCount)));
}

/**
 * Shallow, JSON-safe replay metadata (trackId, carIds, date, ...): primitive
 * values and short primitive arrays only, capped in count and length, so a
 * saved replay can carry a CM-style list entry without unbounded baggage.
 */
function sanitizeMeta(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let kept = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (kept >= 32 || key.length > 64) continue;
    if (typeof value === 'string') out[key] = value.slice(0, 256);
    else if (isFiniteNumber(value) || typeof value === 'boolean') out[key] = value;
    else if (Array.isArray(value)) {
      out[key] = value
        .slice(0, 64)
        .filter((v) => typeof v === 'string' || isFiniteNumber(v))
        .map((v) => (typeof v === 'string' ? v.slice(0, 128) : v));
    } else continue;
    kept++;
  }
  return out;
}

/**
 * Normalize markers [{t, type, car}] against a time origin: finite times in
 * [0, duration], short type strings, sorted, exact duplicates removed,
 * capped. Lap markers drive the timeline's green ticks + lap jumps.
 */
function sanitizeMarkers(raw, origin, duration) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object' || !isFiniteNumber(m.t)) continue;
    const t = roundTo(m.t - origin, 4);
    if (t < 0 || t > duration + EPS) continue;
    out.push({
      t: clamp(t, 0, duration),
      type: typeof m.type === 'string' && m.type ? m.type.slice(0, 32) : 'lap',
      car: isFiniteNumber(m.car) ? clamp(Math.round(m.car), 0, REPLAY_MAX_CARS - 1) : 0,
    });
    if (out.length >= REPLAY_MAX_MARKERS * 2) break; // pre-sort safety cap
  }
  out.sort((a, b) => a.t - b.t || a.car - b.car);
  const deduped = [];
  for (const m of out) {
    const last = deduped[deduped.length - 1];
    if (last && last.type === m.type && last.car === m.car && m.t - last.t <= EPS) continue;
    deduped.push(m);
    if (deduped.length >= REPLAY_MAX_MARKERS) break;
  }
  return deduped;
}

/**
 * Coerce one car (contract state object, or an already-compact 10-array /
 * legacy 9-array) into a compact recorded array. An unusable pose (non-finite
 * x/z/heading) falls back to `prev` (the car's last recorded array) or zeros,
 * so one bad frame never poisons the replay with NaNs; secondary fields
 * default to 0. y elevation defaults to 0 (or the previous frame's y when a
 * legacy frame without y is appended to a newer recording).
 */
function sanitizeCar(raw, prev) {
  let x, z, heading, speedKmh, gear, rpm, steering, throttle, brake, y;
  if (Array.isArray(raw)) {
    [x, z, heading, speedKmh, gear, rpm, steering, throttle, brake] = raw;
    y = raw[F_Y];
  } else if (raw && typeof raw === 'object') {
    x = raw.x;
    z = raw.z;
    y = raw.y;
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
    if (!isFiniteNumber(y)) y = prev[F_Y];
  }
  if (!isFiniteNumber(y)) y = prev ? prev[F_Y] : 0;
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
    roundTo(clamp(y, -500, 5000), 3),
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
   *                                        frames past it are dropped (or, if
   *                                        circular, overwrite the oldest).
   * @param {number} [opts.maxCars=64]      Cars kept per frame (clamped 1..64);
   *                                        extra states are ignored.
   * @param {number} [opts.maxBytes]        Estimated memory budget (clamped
   *                                        64 KiB..1 GiB); binds before the
   *                                        duration cap for large fields.
   * @param {boolean} [opts.circular=false] AC auto-record ring buffer: keep
   *                                        the most recent maxSeconds instead
   *                                        of truncating at the cap.
   * @param {object} [opts.meta]            Shallow metadata (trackId, carIds,
   *                                        ...) carried into the replay data.
   */
  constructor(opts = {}) {
    const o = opts && typeof opts === 'object' ? opts : {};
    this.sampleHz = isFiniteNumber(o.sampleHz)
      ? clamp(o.sampleHz, 1, 120)
      : REPLAY_SAMPLE_HZ;
    this.maxSeconds = isFiniteNumber(o.maxSeconds)
      ? clamp(o.maxSeconds, 1, 86400)
      : REPLAY_MAX_SECONDS;
    this.maxCars = isFiniteNumber(o.maxCars)
      ? clamp(Math.round(o.maxCars), 1, REPLAY_MAX_CARS)
      : REPLAY_MAX_CARS;
    this.maxBytes = isFiniteNumber(o.maxBytes)
      ? clamp(o.maxBytes, 64 * 1024, 1024 * 1024 * 1024)
      : REPLAY_MAX_BYTES;
    this.circular = o.circular === true;
    this._meta = sanitizeMeta(o.meta);
    this._interval = 1 / this.sampleHz;
    this._maxFrames = Math.min(
      Math.floor(this.maxSeconds * this.sampleHz) + 2,
      REPLAY_MAX_FRAMES,
    );
    this._mode = 'idle'; // 'idle' | 'recording' | 'stopped'
    this._frames = [];
    this._markers = [];
    this._carCount = 0;
    this._originT = null; // caller-clock time of the first stored frame
    this._nextDue = 0; // next relative time a frame is due
    this._truncated = false;
    this._droppedFrames = 0; // circular overwrites
    this._lastLap = []; // per-car lap number, for auto lap markers
  }

  /** Seconds covered so far (span of stored frames; < elapsed if circular). */
  get duration() {
    return this._frames.length > 1
      ? this._frames[this._frames.length - 1].t - this._frames[0].t
      : 0;
  }

  /** Estimated resident bytes of the stored frames + markers. */
  get estimatedBytes() {
    return this._frames.length * frameBytes(this._carCount) + this._markers.length * 64;
  }

  get memoryBytes() {
    return this.estimatedBytes;
  }

  /** Frames overwritten by the circular buffer (0 unless circular). */
  get droppedFrames() {
    return this._droppedFrames;
  }

  /** Copy of the recorded markers, times relative to the first kept frame. */
  get markers() {
    const origin = this._frames.length ? this._frames[0].t : 0;
    return sanitizeMarkers(this._markers, origin, this.duration);
  }

  get meta() {
    return sanitizeMeta(this._meta);
  }

  /** Merge shallow metadata (trackId, carIds, ...) into the replay. */
  setMeta(meta) {
    this._meta = sanitizeMeta({ ...this._meta, ...(meta && typeof meta === 'object' ? meta : {}) });
    return this;
  }

  /**
   * Mark a lap start (green timeline tick) at caller-clock tSec, or at the
   * latest stored frame when omitted. Also auto-recorded when a state
   * carries an incrementing lap/currentLap. Capped + deduped on export.
   */
  markLap(tSec, carIndex = 0) {
    return this.markEvent('lap', tSec, carIndex);
  }

  markEvent(type, tSec, carIndex = 0) {
    if (this._mode === 'stopped' || this._markers.length >= REPLAY_MAX_MARKERS) return false;
    let rel;
    if (isFiniteNumber(tSec) && this._originT !== null) rel = tSec - this._originT;
    else if (this._frames.length) rel = this._frames[this._frames.length - 1].t;
    else return false;
    if (!isFiniteNumber(rel) || rel < 0) return false;
    this._markers.push({
      t: roundTo(rel, 4),
      type: typeof type === 'string' && type ? type.slice(0, 32) : 'lap',
      car: isFiniteNumber(carIndex) ? clamp(Math.round(carIndex), 0, REPLAY_MAX_CARS - 1) : 0,
    });
    return true;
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
    this._markers = [];
    this._carCount = 0;
    this._originT = null;
    this._nextDue = 0;
    this._truncated = false;
    this._droppedFrames = 0;
    this._lastLap = [];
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
    this._markers = [];
    this._carCount = 0;
    this._originT = null;
    this._nextDue = 0;
    this._truncated = false;
    this._droppedFrames = 0;
    this._lastLap = [];
    this._mode = 'idle';
    return this;
  }

  /** Effective frame cap at a prospective car count (duration/frames/bytes). */
  _frameCap(carCount) {
    return Math.min(this._maxFrames, framesForBytes(this.maxBytes, carCount));
  }

  /**
   * Make room for a frame at relative time `rel`: circular mode drops the
   * oldest frames past the duration/frame/byte caps; otherwise reports
   * whether any cap is already reached. Returns false when the new frame
   * must be dropped (truncation).
   */
  _makeRoom(rel, carCount) {
    const cap = this._frameCap(carCount);
    if (!this.circular) {
      return rel <= this.maxSeconds && this._frames.length < cap;
    }
    let drop = 0;
    while (
      drop < this._frames.length &&
      (rel - this._frames[drop].t > this.maxSeconds ||
        this._frames.length - drop >= cap)
    ) {
      drop++;
    }
    if (drop > 0) {
      this._frames.splice(0, drop);
      this._droppedFrames += drop;
      // Markers older than the kept window can never be exported again.
      const keptFrom = this._frames.length ? this._frames[0].t : rel;
      this._markers = this._markers.filter((m) => m.t >= keptFrom - EPS);
    }
    return true;
  }

  /** Auto lap markers from incrementing state.lap / state.currentLap. */
  _detectLaps(list, rel) {
    for (let i = 0; i < Math.min(list.length, this.maxCars); i++) {
      const s = list[i];
      if (!s || typeof s !== 'object' || Array.isArray(s)) continue;
      const lap = isFiniteNumber(s.lap) ? s.lap : s.currentLap;
      if (!isFiniteNumber(lap)) continue;
      if (this._lastLap[i] !== undefined && lap > this._lastLap[i]) {
        this.markEvent('lap', this._originT + rel, i);
      }
      this._lastLap[i] = lap;
    }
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
    if (!this.circular && rel > this.maxSeconds) {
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
        this._detectLaps(list, rel);
        return true;
      }
      // Throttle, with a quarter-interval early tolerance so a 60 fps loop
      // lands cleanly on 20 Hz instead of slipping to ~15 Hz on float jitter.
      if (rel + this._interval * 0.25 < this._nextDue) return false;
    }

    // Caps bind on the prospective car count, so a growing field cannot
    // backfill earlier frames past the byte budget.
    const prospectiveCars = Math.min(this.maxCars, Math.max(this._carCount, list.length));
    if (!this._makeRoom(rel, prospectiveCars)) {
      this._truncated = true;
      return false;
    }
    const prev = this._frames[this._frames.length - 1];
    const cars = this._buildCars(list, prev ? prev.cars : null);
    this._frames.push({ t: roundTo(rel, 4), cars });
    this._detectLaps(list, rel);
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
    const count = Math.min(list.length, this.maxCars);
    if (count > this._carCount) {
      const cars = sanitizeCars(list, count, prevCars);
      for (const frame of this._frames) {
        for (let i = this._carCount; i < count; i++) {
          frame.cars.push(cars[i].slice());
        }
      }
      this._carCount = count;
      return cars;
    }
    return sanitizeCars(list, this._carCount, prevCars);
  }

  /**
   * Deep-copied, JSON-safe replay data; safe to keep or serialize (e.g.
   * IndexedDB saved-replay list). Frame/marker times are rebased so the
   * first kept frame is t = 0 — a no-op unless circular overwrote the start.
   */
  toData() {
    const origin = this._frames.length ? this._frames[0].t : 0;
    return {
      version: 1,
      duration: roundTo(this.duration, 4),
      carCount: this._carCount,
      sampleHz: roundTo(this.sampleHz, 3),
      truncated: this._truncated,
      droppedFrames: this._droppedFrames,
      meta: this.meta,
      markers: this.markers,
      frames: this._frames.map((f) => ({
        t: roundTo(f.t - origin, 4),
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
  const empty = { frames: [], carCount: 0, duration: 0, markers: [], meta: {}, truncated: false, decimated: false };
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
    carCount = Math.max(carCount, Math.min(rawCars.length, REPLAY_MAX_CARS));
    collected.push({ t: frame.t, rawCars });
  }
  if (collected.length === 0 || carCount === 0) return empty;
  if (isFiniteNumber(raw.carCount)) {
    carCount = clamp(
      Math.max(carCount, Math.round(raw.carCount)),
      0,
      REPLAY_MAX_CARS,
    );
  }

  collected.sort((a, b) => a.t - b.t);
  // Dedupe equal timestamps, keeping the last frame offered at that instant.
  let deduped = [];
  for (const frame of collected) {
    if (deduped.length && frame.t - deduped[deduped.length - 1].t <= EPS) {
      deduped[deduped.length - 1] = frame;
    } else {
      deduped.push(frame);
    }
  }

  // Memory cap for foreign/saved data: decimate (stride, keeping first and
  // last so duration survives) down to the frame/byte budget rather than
  // materializing an unbounded sanitized copy.
  let decimated = false;
  const frameCap = Math.min(
    REPLAY_MAX_FRAMES,
    framesForBytes(REPLAY_MAX_BYTES, carCount),
  );
  if (deduped.length > frameCap) {
    decimated = true;
    const stride = Math.ceil(deduped.length / frameCap);
    const kept = [];
    for (let i = 0; i < deduped.length; i += stride) kept.push(deduped[i]);
    if (kept[kept.length - 1] !== deduped[deduped.length - 1]) {
      if (kept.length < frameCap) kept.push(deduped[deduped.length - 1]);
      else kept[kept.length - 1] = deduped[deduped.length - 1];
    }
    deduped = kept;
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
  return {
    frames,
    carCount,
    duration,
    markers: sanitizeMarkers(raw.markers, origin, duration),
    meta: sanitizeMeta(raw.meta),
    truncated: raw.truncated === true,
    decimated,
  };
}

/**
 * A segment is a teleport/respawn when the implied speed is impossible for
 * a car (>130 m/s) and the jump is large in absolute terms, so coarse
 * sampling of a fast car on a straight is never mistaken for one.
 */
function isTeleport(ca, cb, span) {
  if (!(span > EPS)) return false;
  const dist = Math.hypot(cb[F_X] - ca[F_X], cb[F_Z] - ca[F_Z]);
  return dist > Math.max(60, 130 * span);
}

/**
 * Cubic Hermite position + velocity for one axis. Tangents m0/m1 are m/s;
 * exact for uniform linear motion, C1 across segments with finite-
 * difference tangents. Returns [position, velocityPerSecond].
 */
function hermite(p0, p1, m0, m1, f, span) {
  const f2 = f * f;
  const f3 = f2 * f;
  const pos =
    (2 * f3 - 3 * f2 + 1) * p0 +
    (f3 - 2 * f2 + f) * span * m0 +
    (-2 * f3 + 3 * f2) * p1 +
    (f3 - f2) * span * m1;
  const vel =
    ((6 * f2 - 6 * f) * p0 +
      (3 * f2 - 4 * f + 1) * span * m0 +
      (-6 * f2 + 6 * f) * p1 +
      (3 * f2 - 2 * f) * span * m1) /
    span;
  return [pos, vel];
}

/** Limit a tangent so Hermite cannot overshoot wildly on stops/starts. */
function limitTangent(m, segmentVel) {
  const cap = 2.5 * Math.abs(segmentVel) + 2;
  return clamp(m, -cap, cap);
}

export class ReplayPlayer {
  /**
   * @param {object|Array|string} [data]  ReplayRecorder.stop() output (or any
   *        shape normalizeReplayData accepts). Empty/invalid data is safe:
   *        duration 0, update() returns no states with ended: true.
   * @param {object} [opts]
   * @param {function} [opts.onEnded] Called once when playback reaches the
   *        end (direction +1) or rewinds to the start (direction -1).
   * @param {number} [opts.playerIndex=0] Car focusPlayerCar() returns to.
   * @param {number} [opts.focusIndex]    Initial focused car.
   */
  constructor(data, opts = {}) {
    const o = opts && typeof opts === 'object' ? opts : {};
    this._onEnded = typeof o.onEnded === 'function' ? o.onEnded : null;
    this._playerIndex = isFiniteNumber(o.playerIndex)
      ? Math.max(0, Math.round(o.playerIndex))
      : 0;
    this._focusIndex = isFiniteNumber(o.focusIndex)
      ? Math.max(0, Math.round(o.focusIndex))
      : this._playerIndex;
    this._speed = 1;
    this._preSlowSpeed = null;
    this.load(data);
  }

  /** Replace the loaded replay (saved-replay list); resets transport. */
  load(data) {
    const normalized = normalizeReplayData(data);
    this._frames = normalized.frames;
    this._carCount = normalized.carCount;
    this._duration = normalized.duration;
    this._markers = normalized.markers;
    this._meta = normalized.meta;
    this._truncated = normalized.truncated;
    this._decimated = normalized.decimated;
    this._time = 0;
    this._playing = false;
    this._ended = this._frames.length === 0 || this._duration <= 0;
    this._seg = 0; // cached segment index for sequential playback
    this._focusIndex = this._carCount
      ? clamp(this._focusIndex, 0, this._carCount - 1)
      : 0;
    return this;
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

  /** Estimated resident bytes of the loaded frames + markers. */
  get estimatedBytes() {
    return this._frames.length * frameBytes(this._carCount) + this._markers.length * 64;
  }

  /** True if recording hit a cap; decimated if load() thinned foreign data. */
  get truncated() {
    return this._truncated;
  }

  get decimated() {
    return this._decimated;
  }

  get meta() {
    return sanitizeMeta(this._meta);
  }

  /** All markers (copy), sorted by time: [{t, type, car}]. */
  get markers() {
    return this._markers.map((m) => ({ ...m }));
  }

  /** Lap-start times for the timeline's green ticks (focused car if marked). */
  get lapTimes() {
    const laps = this._markers.filter((m) => m.type === 'lap');
    const focused = laps.filter((m) => m.car === this._focusIndex);
    return (focused.length ? focused : laps).map((m) => m.t);
  }

  /** Focused car for cameras/HUD (AC prev/next/player car). */
  get focusIndex() {
    return this._focusIndex;
  }

  set focusIndex(i) {
    this.focusCar(i);
  }

  get playerIndex() {
    return this._playerIndex;
  }

  /** Focus car i (clamped, no wrap); returns the focused index. */
  focusCar(i) {
    if (isFiniteNumber(i) && this._carCount > 0) {
      this._focusIndex = clamp(Math.round(i), 0, this._carCount - 1);
    }
    return this._focusIndex;
  }

  /** Cycle focus toward the front of the field, wrapping. */
  nextCar() {
    if (this._carCount > 0) this._focusIndex = (this._focusIndex + 1) % this._carCount;
    return this._focusIndex;
  }

  prevCar() {
    if (this._carCount > 0) {
      this._focusIndex = (this._focusIndex - 1 + this._carCount) % this._carCount;
    }
    return this._focusIndex;
  }

  focusPlayerCar() {
    return this.focusCar(this._playerIndex);
  }

  /** Playback position as 0..1 (timeline scrubber). Assigning seeks. */
  get progress() {
    return this._duration > 0 ? this._time / this._duration : 0;
  }

  set progress(f) {
    this.seekFraction(f);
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

  /** Signed rate: magnitude 0.1..5, negative = rewind. Assigning clamps. */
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
    // Restart from the far end when playing off the near one, either way.
    if (this._speed >= 0 && this._time >= this._duration) this.seek(0);
    else if (this._speed < 0 && this._time <= 0) this.seek(this._duration);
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

  /** Seek by a signed offset (timeline arrow keys). Returns the new time. */
  seekRelative(deltaSec) {
    return isFiniteNumber(deltaSec) ? this.seek(this._time + deltaSec) : this._time;
  }

  /** Seek to a 0..1 fraction of the duration (scrubber). Returns new time. */
  seekFraction(f) {
    return isFiniteNumber(f) ? this.seek(clamp(f, 0, 1) * this._duration) : this._time;
  }

  /**
   * Step to the adjacent recorded frame (frame-by-frame inspection while
   * paused). dir >= 0 forward, else backward. Returns the new time.
   */
  stepFrame(dir = 1) {
    const frames = this._frames;
    if (!frames.length) return this._time;
    if (dir >= 0) {
      const next = frames.find((fr) => fr.t > this._time + EPS);
      return this.seek(next ? next.t : this._duration);
    }
    let prev = null;
    for (const fr of frames) {
      if (fr.t < this._time - EPS) prev = fr;
      else break;
    }
    return this.seek(prev ? prev.t : 0);
  }

  /** Next lap-start time strictly after t (default: now), or null. */
  nextLapTime(t = this._time) {
    const at = isFiniteNumber(t) ? t : this._time;
    return this.lapTimes.find((lt) => lt > at + EPS) ?? null;
  }

  /** Previous lap-start time strictly before t (default: now), or null. */
  prevLapTime(t = this._time) {
    const at = isFiniteNumber(t) ? t : this._time;
    let found = null;
    for (const lt of this.lapTimes) {
      if (lt < at - EPS) found = lt;
      else break;
    }
    return found;
  }

  /**
   * AC Ctrl+N / Ctrl+P: jump between lap-start-minus-lead points (default
   * lead 2 s, so the crossing itself is watched, not landed on): next goes
   * to the first such point ahead, prev to the last one behind (so prev
   * from mid-lap restarts that lap's lead-in). With no lap marker in that
   * direction, seeks to end/start.
   * Play state is preserved unless the jump lands on the end. Returns time.
   */
  seekNextLap(lead = REPLAY_LAP_LEAD_SECONDS) {
    const l = isFiniteNumber(lead) ? Math.max(0, lead) : REPLAY_LAP_LEAD_SECONDS;
    const next = this.nextLapTime(this._time + l);
    return this.seek(next === null ? this._duration : next - l);
  }

  seekPrevLap(lead = REPLAY_LAP_LEAD_SECONDS) {
    const l = isFiniteNumber(lead) ? Math.max(0, lead) : REPLAY_LAP_LEAD_SECONDS;
    const prev = this.prevLapTime(this._time + l - EPS);
    return this.seek(prev === null ? 0 : prev - l);
  }

  /**
   * Set signed playback rate: magnitude clamped to 0.1..5, negative rewinds.
   * Zero/non-finite is ignored (pause() is the stop control, so a stray 0
   * from a UI slider cannot wedge the transport). Returns applied speed.
   */
  setSpeed(s) {
    if (isFiniteNumber(s) && s !== 0) {
      const mag = clamp(Math.abs(s), REPLAY_MIN_SPEED, REPLAY_MAX_SPEED);
      this._speed = s < 0 ? -mag : mag;
      if (mag > REPLAY_MIN_SPEED) this._preSlowSpeed = null;
    }
    return this._speed;
  }

  /**
   * Step through REPLAY_SPEEDS (keeping direction); dir >= 0 faster.
   * Stays inside the discrete transport rates (0.25, 0.5, 1, 2, 4) and
   * clamps at the ends instead of jumping to an off-list rate.
   */
  stepSpeed(dir = 1) {
    const mag = Math.abs(this._speed);
    let target;
    if (dir >= 0) {
      target = REPLAY_SPEEDS.find((s) => s > mag + EPS)
        ?? REPLAY_SPEEDS[REPLAY_SPEEDS.length - 1];
    } else {
      target = [...REPLAY_SPEEDS].reverse().find((s) => s < mag - EPS)
        ?? REPLAY_SPEEDS[0];
    }
    return this.setSpeed((this._speed < 0 ? -1 : 1) * target);
  }

  /** AC Ctrl+S: toggle 0.1x slow-motion, restoring the previous rate. */
  toggleSlowMotion() {
    if (Math.abs(this._speed) <= REPLAY_MIN_SPEED + EPS) {
      const restore = this._preSlowSpeed ?? (this._speed < 0 ? -1 : 1);
      this._preSlowSpeed = null;
      return this.setSpeed(restore);
    }
    this._preSlowSpeed = this._speed;
    return this.setSpeed((this._speed < 0 ? -1 : 1) * REPLAY_MIN_SPEED);
  }

  /** AC Ctrl+F: cycle fast-forward 1x -> 2x -> 5x -> 1x, and play. */
  fastForward() {
    const next = this._speed >= 5 ? 1 : this._speed >= 2 ? 5 : 2;
    this.setSpeed(next);
    this.play();
    return this._speed;
  }

  /** AC Ctrl+D: cycle rewind -2x -> -5x -> 1x (forward), and play. */
  rewind() {
    const next = this._speed <= -5 ? 1 : this._speed <= -2 ? -5 : -2;
    this.setSpeed(next);
    this.play();
    return this._speed;
  }

  /**
   * Advance playback by dt real seconds (scaled by signed speed) when
   * playing, and return the interpolated car states at the new position.
   * Safe to call while paused / scrubbing: dt is then ignored and current
   * states are returned. Negative or non-finite dt counts as 0 (rewind is
   * negative speed, not negative dt). Reaching either end pauses and fires
   * onEnded(direction) once.
   *
   * @returns {{ t: number, ended: boolean, playing: boolean, speed: number,
   *   progress: number, focusIndex: number, states: Array<{
   *   x, y, z, heading, speedKmh, gear, rpm, steeringAngle, throttle, brake,
   *   wheelSpin: number[], vx, vy, vz }> }}
   */
  update(dt) {
    if (this._playing && isFiniteNumber(dt) && dt > 0) {
      this._time += dt * this._speed;
      if (this._speed >= 0 && this._time >= this._duration) {
        this._time = this._duration;
        this._playing = false;
        this._ended = true;
        this._fireEnded(1);
      } else if (this._speed < 0 && this._time <= 0) {
        this._time = 0;
        this._playing = false;
        this._fireEnded(-1);
      }
    }
    return {
      t: this._time,
      states: this._statesAt(this._time),
      ended: this._ended,
      playing: this._playing,
      speed: this._speed,
      progress: this.progress,
      focusIndex: this._focusIndex,
    };
  }

  _fireEnded(direction) {
    if (!this._onEnded) return;
    try {
      this._onEnded(direction);
    } catch {
      // A broken UI callback must not kill playback.
    }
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
    let seg = -1; // index of a; -1 = clamped to an endpoint / single frame
    let velA; // segment used for the vx/vz derivative at the endpoints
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
      seg = lo;
      velA = a;
      velB = b;
      const span = b.t - a.t;
      f = span > 0 ? clamp((t - a.t) / span, 0, 1) : 0;
    }

    const span = b.t - a.t;
    const velSpan = velB.t - velA.t;
    const prevFrame = seg > 0 ? frames[seg - 1] : null;
    const nextFrame = seg >= 0 && seg + 2 < frames.length ? frames[seg + 2] : null;
    const states = new Array(this._carCount);
    for (let i = 0; i < this._carCount; i++) {
      const ca = a.cars[i] || zeroCar();
      const cb = b.cars[i] || ca;
      // Respawn/teleport segment: hold the old pose, snap at b (next
      // segment), never smear across the circuit or report a huge velocity.
      const teleport = seg >= 0 && isTeleport(ca, cb, span);
      const ef = teleport ? 0 : f;
      const heading = angleLerp(ca[F_HEADING], cb[F_HEADING], ef);
      const gear = ef < 0.5 ? ca[F_GEAR] : cb[F_GEAR];
      const speedKmh = lerp(ca[F_SPEED_KMH], cb[F_SPEED_KMH], ef);

      let x;
      let y;
      let z;
      let vx;
      let vy;
      let vz;
      if (seg >= 0 && span > EPS && !teleport) {
        // Hermite with finite-difference tangents from neighbouring frames
        // (falling back to the segment velocity at the ends / teleports).
        const segVx = (cb[F_X] - ca[F_X]) / span;
        const segVy = (cb[F_Y] - ca[F_Y]) / span;
        const segVz = (cb[F_Z] - ca[F_Z]) / span;
        let mAx = segVx;
        let mAy = segVy;
        let mAz = segVz;
        let mBx = segVx;
        let mBy = segVy;
        let mBz = segVz;
        const cp = prevFrame && prevFrame.cars[i];
        if (cp && !isTeleport(cp, ca, a.t - prevFrame.t)) {
          const dt = b.t - prevFrame.t;
          if (dt > EPS) {
            mAx = (cb[F_X] - cp[F_X]) / dt;
            mAy = (cb[F_Y] - cp[F_Y]) / dt;
            mAz = (cb[F_Z] - cp[F_Z]) / dt;
          }
        }
        const cn = nextFrame && nextFrame.cars[i];
        if (cn && !isTeleport(cb, cn, nextFrame.t - b.t)) {
          const dt = nextFrame.t - a.t;
          if (dt > EPS) {
            mBx = (cn[F_X] - ca[F_X]) / dt;
            mBy = (cn[F_Y] - ca[F_Y]) / dt;
            mBz = (cn[F_Z] - ca[F_Z]) / dt;
          }
        }
        [x, vx] = hermite(ca[F_X], cb[F_X], limitTangent(mAx, segVx), limitTangent(mBx, segVx), f, span);
        [y, vy] = hermite(ca[F_Y], cb[F_Y], limitTangent(mAy, segVy), limitTangent(mBy, segVy), f, span);
        [z, vz] = hermite(ca[F_Z], cb[F_Z], limitTangent(mAz, segVz), limitTangent(mBz, segVz), f, span);
      } else {
        x = lerp(ca[F_X], cb[F_X], ef);
        y = lerp(ca[F_Y], cb[F_Y], ef);
        z = lerp(ca[F_Z], cb[F_Z], ef);
        vy = 0;
        if (
          !teleport &&
          velSpan > EPS &&
          velA.cars[i] &&
          velB.cars[i] &&
          !isTeleport(velA.cars[i], velB.cars[i], velSpan)
        ) {
          vx = (velB.cars[i][F_X] - velA.cars[i][F_X]) / velSpan;
          vz = (velB.cars[i][F_Z] - velA.cars[i][F_Z]) / velSpan;
          vy = (velB.cars[i][F_Y] - velA.cars[i][F_Y]) / velSpan;
        } else {
          // Single frame / teleport: velocity from heading + recorded speed.
          const vf = ((gear < 0 ? -1 : 1) * speedKmh) / 3.6;
          vx = Math.sin(heading) * vf;
          vz = -Math.cos(heading) * vf;
        }
      }
      // Forward component of velocity -> wheel angular velocity (rad/s).
      const forwardSpeed = vx * Math.sin(heading) - vz * Math.cos(heading);
      const spin = forwardSpeed / TYRE_RADIUS_M;

      states[i] = {
        x,
        y,
        z,
        heading,
        speedKmh,
        gear,
        rpm: lerp(ca[F_RPM], cb[F_RPM], ef),
        steeringAngle: lerp(ca[F_STEERING], cb[F_STEERING], ef),
        throttle: lerp(ca[F_THROTTLE], cb[F_THROTTLE], ef),
        brake: lerp(ca[F_BRAKE], cb[F_BRAKE], ef),
        wheelSpin: [spin, spin, spin, spin],
        vx,
        vy,
        vz,
      };
    }
    return states;
  }
}

export default ReplayPlayer;
