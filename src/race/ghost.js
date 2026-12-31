// ghost.js — AC hotlap best-lap ghost: record / playback / persistence.
//
// Pure module: no three.js, no DOM (localStorage access is guarded), safe to
// import in Node for tests. Rendering the ghost car is the caller's job: feed
// playback() output into the same car-mesh sync used for real cars (it carries
// x/z/heading/steeringAngle/wheelSpin, so wheels steer and spin correctly).
//
// ALL times are milliseconds. Two clocks are supported, do not mix them:
//   a) lap-elapsed ms (preferred; what core/game.js uses):
//        ghost.startLap(0);
//        ghost.record(state, lapElapsedMs);        // every frame, throttled inside
//        ghost.recordElapsed(state, lapElapsedMs); // same, explicit name
//   b) wall clock ms (performance.now() / Date.now()):
//        ghost.startLap(performance.now());
//        ghost.record(state, performance.now());
// playback(lapElapsedMs) is always lap-elapsed, clock-independent.
//
// Usage:
//   const key = ghostStorageKey(trackId, carId);     // per car/track PB
//   const ghost = new Ghost({ advantageMs: 0 });     // AC/CM head-start offset
//   ghost.loadBest(key);                             // persisted PB, if any
//   ghost.startLap(0);
//   ghost.record(vehicle.state, lapElapsedMs);
//   const isBest = ghost.finishLap(lapTimeMs);       // valid laps only
//   if (isBest) ghost.saveBest(key);                 // never overwrites a faster PB
//   const pose = ghost.playback(lapElapsedMs);       // interpolated state | null
//   const opacity = ghostFadeOpacity(distToPlayerM); // 12 m -> 4 m fade (GhostLab)
//
// AC rules baked in: ghost is the personal-best valid lap for that car/track;
// an invalid / messed-up lap never becomes the ghost (finishLap(ms,
// { valid:false }) or cancelLap()); a slower lap never replaces the stored
// PB, in memory or in localStorage; the ghost vanishes once it has crossed
// the line (playback past bestLapMs -> null) instead of freezing on track.
//
// Recorded state shape (subset of the contract vehicle state):
//   { x, y, z, heading, vx, vz, speedKmh, gear, rpm, steeringAngle,
//     wheelSpin:[fl,fr,rl,rr] }
// y is elevation (default 0); vx/vz/wheelSpin are optional on input (derived
// from speedKmh+heading when absent) but always present on playback output.
// Heading convention matches physics/carMesh: 0 = facing -Z,
// forward = (sin h, -cos h).

export const GHOST_SAMPLE_HZ = 20;
export const GHOST_MAX_LAP_MS = 10 * 60 * 1000; // laps up to 10 minutes
export const GHOST_MAX_SAMPLES = GHOST_SAMPLE_HZ * (GHOST_MAX_LAP_MS / 1000); // 12,000
export const DEFAULT_GHOST_KEY = 'web-ac:ghost:best';
export const GHOST_DEFAULT_OPACITY = 0.45; // AC MAX_OPACITY-style default
export const GHOST_FADE_START_M = 12; // fade begins this far from the player
export const GHOST_FADE_END_M = 4; // fully invisible at/under this distance
export const GHOST_MIN_PERSISTED_LAP_MS = 3000; // shorter "laps" are glitches, never a PB

const TAU = Math.PI * 2;
const SERIALIZE_VERSION = 3; // v3 appends y at index 14; v1/v2 still readable (y=0)
const FIRST_SAMPLE_GRACE_MS = 250; // show the start pose slightly before sample[0]
const EXTRAPOLATE_MAX_MS = 750; // past the last sample, coast on velocity at most this long
const COVERAGE_HEAD_MS = 2000; // recording must start within this of the line...
const COVERAGE_TAIL_MS = 2000; // ...and end within max(this, 5% of lap) of it
const WHEEL_RADIUS_M = 0.34; // only for deriving wheelSpin when the caller omits it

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

function sanitizeWheelSpin(raw, fallback) {
  if (!Array.isArray(raw)) return fallback.slice();
  const out = [0, 0, 0, 0];
  for (let i = 0; i < 4; i += 1) {
    out[i] = isFiniteNumber(raw[i]) ? clamp(raw[i], -400, 400) : fallback[i];
  }
  return out;
}

/**
 * Validate/coerce a vehicle state into the recorded shape.
 * Returns null when the pose itself is unusable (non-finite x/z/heading);
 * secondary fields fall back rather than rejecting the sample. Missing
 * vx/vz are derived from speedKmh along the heading (ignores slip angle,
 * good enough as an interpolation tangent); missing wheelSpin likewise.
 */
function sanitizeState(state) {
  if (!state || typeof state !== 'object') return null;
  if (!isFiniteNumber(state.x) || !isFiniteNumber(state.z) || !isFiniteNumber(state.heading)) {
    return null;
  }
  const heading = normalizeAngle(state.heading);
  const speedKmh = isFiniteNumber(state.speedKmh) ? clamp(state.speedKmh, 0, 1000) : 0;
  const gear = isFiniteNumber(state.gear) ? clamp(Math.round(state.gear), -1, 12) : 0;

  let vx;
  let vz;
  if (isFiniteNumber(state.vx) && isFiniteNumber(state.vz)) {
    vx = clamp(state.vx, -200, 200);
    vz = clamp(state.vz, -200, 200);
  } else {
    const v = (speedKmh / 3.6) * (gear === -1 ? -1 : 1);
    vx = v * Math.sin(heading);
    vz = -v * Math.cos(heading);
  }
  const vFwd = vx * Math.sin(heading) - vz * Math.cos(heading);
  const spin = -vFwd / WHEEL_RADIUS_M; // signed for rotation.x += spin*dt

  return {
    x: state.x,
    y: isFiniteNumber(state.y) ? clamp(state.y, -500, 5000) : 0,
    z: state.z,
    heading,
    vx,
    vz,
    speedKmh,
    gear,
    rpm: isFiniteNumber(state.rpm) ? clamp(state.rpm, 0, 30000) : 0,
    steeringAngle: isFiniteNumber(state.steeringAngle)
      ? clamp(state.steeringAngle, -TAU, TAU)
      : 0,
    wheelSpin: sanitizeWheelSpin(state.wheelSpin, [spin, spin, spin, spin]),
  };
}

/**
 * Validate one serialized sample. Accepts the compact array forms written by
 * serialize() — v3 [t,x,z,heading,speedKmh,gear,rpm,steeringAngle,vx,vz,
 * ws0,ws1,ws2,ws3,y], v2 (first 14 fields) and v1 (first 8 fields) — and the
 * object form { t, x, y, z, ... } for forward compatibility. Returns
 * { t, ...state } | null.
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
      vx: raw[8],
      vz: raw[9],
      wheelSpin: raw.length > 10 ? [raw[10], raw[11], raw[12], raw[13]] : undefined,
      y: raw.length > 14 ? raw[14] : 0,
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
    y: sample.y ?? 0,
    z: sample.z,
    heading: sample.heading,
    vx: sample.vx,
    vz: sample.vz,
    speedKmh: sample.speedKmh,
    gear: sample.gear,
    rpm: sample.rpm,
    steeringAngle: sample.steeringAngle,
    wheelSpin: sample.wheelSpin.slice(),
  };
}

function validKey(key) {
  return typeof key === 'string' && key.trim().length > 0 ? key : null;
}

function getStorage() {
  try {
    const storage = globalThis.localStorage;
    return storage && typeof storage.getItem === 'function' ? storage : null;
  } catch {
    return null; // privacy mode / Node
  }
}

/**
 * Does this sample list actually cover a lap of lapMs, start line to finish
 * line? A recording that started late or stopped early (pit, reset, messed-up
 * lap) must not become the PB ghost.
 */
function coversLap(samples, lapMs) {
  if (samples.length < 2 || !isFiniteNumber(lapMs) || lapMs <= 0) return false;
  if (samples[0].t > COVERAGE_HEAD_MS) return false;
  const tail = Math.max(COVERAGE_TAIL_MS, lapMs * 0.05);
  const lastT = samples[samples.length - 1].t;
  // Ends at the line: not stopped early, and not recorded far past it
  // (which would mean the lap time and the samples disagree).
  return lastT >= lapMs - tail && lastT <= lapMs + tail;
}

/**
 * Time-parameterized Catmull-Rom / cubic Hermite interpolation across four
 * samples (u0..u3) at normalised progress f in [0, 1] inside [u1, u2].
 * Fritsch-Carlson slope limiting keeps straight segments exact and prevents
 * overshoot on flat plateaus, crests and steep elevation transitions.
 */
function cubicHermiteSample(u0, u1, u2, u3, dt01, dt12, dt23, f) {
  const sec = (u2 - u1) / dt12;
  if (sec === 0) return u1;
  const s01 = (u1 - u0) / dt01;
  const s23 = (u3 - u2) / dt23;

  let m1 = (s01 * dt12 + sec * dt01) / (dt01 + dt12);
  let m2 = (sec * dt23 + s23 * dt12) / (dt12 + dt23);

  if (s01 * sec <= 0) m1 = 0;
  if (sec * s23 <= 0) m2 = 0;
  const a = m1 / sec;
  const b = m2 / sec;
  const magSq = a * a + b * b;
  if (magSq > 9) {
    const tau = 3 / Math.sqrt(magSq);
    m1 = tau * a * sec;
    m2 = tau * b * sec;
  }

  const f2 = f * f;
  const f3 = f2 * f;
  const h00 = 2 * f3 - 3 * f2 + 1;
  const h10 = f3 - 2 * f2 + f;
  const h01 = -2 * f3 + 3 * f2;
  const h11 = f3 - f2;
  return h00 * u1 + h10 * dt12 * m1 + h01 * u2 + h11 * dt12 * m2;
}

/** True when [p, q] is a plausible driving segment rather than a teleport. */
function segmentContinuous(p, q, dt) {
  if (!(dt > 0)) return false;
  const segDist = Math.hypot(q.x - p.x, (q.y ?? 0) - (p.y ?? 0), q.z - p.z);
  const maxSpeedKmh = Math.max(p.speedKmh, q.speedKmh);
  const maxDist = maxSpeedKmh > 1
    ? (maxSpeedKmh / 3.6) * dt * 1.5 + 5
    : 130 * dt + 5;
  return segDist <= maxDist;
}

// ---------------------------------------------------------------------------
// Standalone helpers
// ---------------------------------------------------------------------------

/**
 * localStorage key for a car/track(/layout) personal-best ghost.
 * Matches the format core/game.js already uses: web-ac:ghost:<track>:<car>.
 * Missing ids fall back to DEFAULT_GHOST_KEY.
 */
export function ghostStorageKey(trackId, carId, layoutId) {
  const clean = (v) => {
    if (v === null || v === undefined) return '';
    return String(v).trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  };
  const track = clean(trackId);
  const car = clean(carId);
  if (!track || !car) return DEFAULT_GHOST_KEY;
  const layout = clean(layoutId);
  return layout ? `web-ac:ghost:${track}:${car}:${layout}` : `web-ac:ghost:${track}:${car}`;
}

/**
 * Ghost opacity at a distance from the player: full maxOpacity at/over
 * GHOST_FADE_START_M, fading smoothly to 0 at/under GHOST_FADE_END_M so the
 * ghost never blocks the view when you catch it. Unknown distance = visible.
 */
export function ghostFadeOpacity(distanceM, maxOpacity = GHOST_DEFAULT_OPACITY) {
  const max = isFiniteNumber(maxOpacity) ? clamp(maxOpacity, 0, 1) : GHOST_DEFAULT_OPACITY;
  if (!isFiniteNumber(distanceM)) return max;
  if (distanceM <= GHOST_FADE_END_M) return 0;
  if (distanceM >= GHOST_FADE_START_M) return max;
  const f = (distanceM - GHOST_FADE_END_M) / (GHOST_FADE_START_M - GHOST_FADE_END_M);
  return max * f * f * (3 - 2 * f); // smoothstep
}

// ---------------------------------------------------------------------------
// Ghost
// ---------------------------------------------------------------------------

export class Ghost {
  /**
   * @param {object} [options]
   * @param {number} [options.sampleHz=20]    Recording rate (clamped 1..120).
   * @param {number} [options.maxSamples]     Sample cap (clamped 2..GHOST_MAX_SAMPLES).
   * @param {number} [options.advantageMs=0]  Head start: playback is shifted
   *        this many ms ahead of the player's lap clock (CM/CSP advantage
   *        slider; 2000-3000 typical so the ghost does not clip the view).
   */
  constructor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const hz = isFiniteNumber(opts.sampleHz) ? clamp(opts.sampleHz, 1, 120) : GHOST_SAMPLE_HZ;
    this._baseIntervalMs = 1000 / hz;
    this._intervalMs = this._baseIntervalMs;
    this._maxSamples = isFiniteNumber(opts.maxSamples)
      ? Math.round(clamp(opts.maxSamples, 2, GHOST_MAX_SAMPLES))
      : GHOST_MAX_SAMPLES;
    this._advantageMs = isFiniteNumber(opts.advantageMs)
      ? clamp(opts.advantageMs, -30000, 30000)
      : 0;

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

  get advantageMs() {
    return this._advantageMs;
  }

  /** Set the playback head-start offset (ms, clamped ±30 s). Returns it. */
  setAdvantageMs(ms) {
    if (isFiniteNumber(ms)) this._advantageMs = clamp(ms, -30000, 30000);
    return this._advantageMs;
  }

  /**
   * Begin recording a lap. Discards any in-progress recording; the stored
   * best lap is untouched. Pass 0 for lap-elapsed recording, or a wall-clock
   * timestamp and feed record() from that same clock.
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
   * @param {object} state  Vehicle state (see header for the recorded shape).
   * @param {number} nowMs  Lap-elapsed ms if startLap(0), else same clock as startLap().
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
   * record() with an explicitly lap-elapsed timestamp, regardless of how the
   * lap was started (rebases an empty recording to a 0 origin). Preferred
   * when the caller tracks lap time itself, as core/game.js does.
   */
  recordElapsed(state, lapElapsedMs, options) {
    if (!isFiniteNumber(lapElapsedMs)) return false;
    if (!this._recording || (this._current.length === 0 && this._lapStartMs !== 0)) {
      this.startLap(0);
    }
    return this.record(state, lapElapsedMs, options);
  }

  /**
   * End the current lap. If it is valid, covers the whole lap, and beats the
   * stored best (or none exists), its samples become the ghost. The
   * in-progress recording is always cleared.
   *
   * @param {number} lapTimeMs  Official lap time; when missing/invalid it is
   *        derived from the last sample's timestamp.
   * @param {{valid?: boolean}} [options]  valid:false = invalidated lap
   *        (cut / pit / reset): discarded, never becomes the ghost.
   * @returns {boolean} true when this lap became the new best.
   */
  finishLap(lapTimeMs, options) {
    const samples = this._current;
    const invalid = options != null && options.valid === false;
    this._current = [];
    this._recording = false;
    this._lapStartMs = null;
    this._intervalMs = this._baseIntervalMs;

    if (invalid || samples.length < 2) return false;
    let lap = isFiniteNumber(lapTimeMs) && lapTimeMs > 0 ? lapTimeMs : samples[samples.length - 1].t;
    if (!isFiniteNumber(lap) || lap <= 0) return false;
    lap = roundTo(lap, 3);
    if (!coversLap(samples, lap)) return false;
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

  /** Forget everything in memory: stored best lap and any recording. */
  reset() {
    this.cancelLap();
    this._best = [];
    this._bestLapMs = null;
  }

  /**
   * Interpolated ghost pose at a lap-elapsed time.
   * Position (x, y, z) uses monotone cubic Hermite / Catmull-Rom
   * interpolation across four neighboring samples so the ghost glides
   * smoothly through corners and elevation changes (Spa / Bathurst), falling
   * back cleanly to linear near start/end frames, with < 4 samples, or across
   * large teleports; heading takes the short way around the circle;
   * speed/rpm/steering/wheelSpin/vx/vz lerp; gear steps at the segment
   * midpoint.
   *
   * Returns null when there is no ghost, before the recording starts, or
   * once the ghost has crossed the line (elapsed + advantage > bestLapMs) —
   * the caller should hide the ghost mesh, AC-style. Just past the last
   * sample it coasts on velocity for up to 750 ms (the run to the line).
   *
   * @param {number} lapElapsedMs
   * @param {number|{advantageMs?: number}} [options]  Per-call advantage
   *        override (ms); defaults to the constructor/setAdvantageMs value.
   * @returns {object|null} Fresh state object the caller may mutate.
   */
  playback(lapElapsedMs, options) {
    if (!this.hasGhost || !isFiniteNumber(lapElapsedMs)) return null;
    let advantage = this._advantageMs;
    if (isFiniteNumber(options)) advantage = clamp(options, -30000, 30000);
    else if (options != null && isFiniteNumber(options.advantageMs)) {
      advantage = clamp(options.advantageMs, -30000, 30000);
    }
    const t = lapElapsedMs + advantage;
    if (t > this._bestLapMs) return null; // ghost already finished its lap

    const samples = this._best;
    const first = samples[0];
    const last = samples[samples.length - 1];
    if (t < first.t - FIRST_SAMPLE_GRACE_MS) return null;
    if (t <= first.t) return copyState(first);
    if (t >= last.t) {
      const overMs = t - last.t;
      if (overMs > EXTRAPOLATE_MAX_MS) return null; // recording stopped early
      const pose = copyState(last);
      pose.x += last.vx * (overMs / 1000);
      pose.z += last.vz * (overMs / 1000);
      return pose;
    }

    // Binary search for the segment [a, b] with a.t <= t < b.t.
    let lo = 0;
    let hi = samples.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = samples[lo];
    const b = samples[hi];
    const spanMs = b.t - a.t;
    const f = spanMs > 0 ? clamp((t - a.t) / spanMs, 0, 1) : 0;
    const dt = spanMs / 1000;

    // Cubic Hermite / Catmull-Rom position (x, y, z), with linear fallback
    // near start/end frames, with < 4 frames, or across teleports.
    let x;
    let y;
    let z;
    const hasNeighbors = samples.length >= 4 && lo >= 1 && hi <= samples.length - 2;
    if (hasNeighbors && dt > 0) {
      const p0 = samples[lo - 1];
      const p3 = samples[hi + 1];
      const dt01 = (a.t - p0.t) / 1000;
      const dt23 = (p3.t - b.t) / 1000;
      if (
        segmentContinuous(p0, a, dt01) &&
        segmentContinuous(a, b, dt) &&
        segmentContinuous(b, p3, dt23)
      ) {
        x = cubicHermiteSample(p0.x, a.x, b.x, p3.x, dt01, dt, dt23, f);
        y = cubicHermiteSample(p0.y ?? 0, a.y ?? 0, b.y ?? 0, p3.y ?? 0, dt01, dt, dt23, f);
        z = cubicHermiteSample(p0.z, a.z, b.z, p3.z, dt01, dt, dt23, f);
      } else {
        x = lerp(a.x, b.x, f);
        y = lerp(a.y ?? 0, b.y ?? 0, f);
        z = lerp(a.z, b.z, f);
      }
    } else {
      x = lerp(a.x, b.x, f);
      y = lerp(a.y ?? 0, b.y ?? 0, f);
      z = lerp(a.z, b.z, f);
    }

    return {
      x,
      y,
      z,
      heading: angleLerp(a.heading, b.heading, f),
      vx: lerp(a.vx, b.vx, f),
      vz: lerp(a.vz, b.vz, f),
      speedKmh: lerp(a.speedKmh, b.speedKmh, f),
      gear: f < 0.5 ? a.gear : b.gear,
      rpm: lerp(a.rpm, b.rpm, f),
      steeringAngle: lerp(a.steeringAngle, b.steeringAngle, f),
      wheelSpin: [
        lerp(a.wheelSpin[0], b.wheelSpin[0], f),
        lerp(a.wheelSpin[1], b.wheelSpin[1], f),
        lerp(a.wheelSpin[2], b.wheelSpin[2], f),
        lerp(a.wheelSpin[3], b.wheelSpin[3], f),
      ],
    };
  }

  /**
   * JSON-safe snapshot of the best lap. Samples are compact arrays
   * [t,x,z,heading,speedKmh,gear,rpm,steeringAngle,vx,vz,ws0..ws3,y] with
   * values rounded (mm precision) to keep localStorage size sane: a full
   * 10-minute lap serializes to roughly 0.7 MB worst case, a typical
   * 90-second lap to ~100 KB.
   */
  serialize() {
    return this._serializeSamples(this._best);
  }

  _serializeSamples(samples) {
    return {
      version: SERIALIZE_VERSION,
      bestLapMs: this._bestLapMs,
      sampleHz: roundTo(1000 / this._baseIntervalMs, 3),
      samples: samples.map((s) => [
        s.t,
        roundTo(s.x, 3),
        roundTo(s.z, 3),
        roundTo(s.heading, 5),
        roundTo(s.speedKmh, 2),
        s.gear,
        Math.round(s.rpm),
        roundTo(s.steeringAngle, 4),
        roundTo(s.vx, 3),
        roundTo(s.vz, 3),
        roundTo(s.wheelSpin[0], 2),
        roundTo(s.wheelSpin[1], 2),
        roundTo(s.wheelSpin[2], 2),
        roundTo(s.wheelSpin[3], 2),
        roundTo(s.y ?? 0, 3),
      ]),
    };
  }

  /**
   * Rebuild a Ghost from serialize() output (object or JSON string, v1 or
   * v2). Untrusted input is sanitized sample-by-sample; anything unusable —
   * including implausibly short laps and recordings that do not cover the
   * lap — yields an empty Ghost. Never throws.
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
      if (samples.length < 2) return new Ghost();

      const bestLapMs =
        isFiniteNumber(data.bestLapMs) && data.bestLapMs > 0
          ? roundTo(data.bestLapMs, 3)
          : samples[samples.length - 1].t;
      // A persisted PB must be a plausible, fully-covered lap. This also
      // evicts glitch ghosts saved by older builds, letting saveBest()
      // overwrite them instead of being blocked by a fake fast time.
      if (bestLapMs < GHOST_MIN_PERSISTED_LAP_MS || !coversLap(samples, bestLapMs)) {
        return new Ghost();
      }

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
   * (use ghostStorageKey(trackId, carId)).
   *
   * PB protection: refuses to overwrite an equal-or-faster stored ghost, so
   * a fresh session's slower first lap can never erase the all-time PB even
   * if the caller never loadBest()ed it into the recording instance. Pass
   * { force:true } to replace unconditionally. On quota errors it retries
   * at half, quarter, ... sample resolution before giving up.
   *
   * @returns {boolean} false when there is no ghost, the lap is implausibly
   *          short, a faster PB is already stored, the key is invalid, or
   *          localStorage is unavailable (Node, privacy mode) / full.
   */
  saveBest(key = DEFAULT_GHOST_KEY, options) {
    try {
      const k = validKey(key);
      if (!k || !this.hasGhost || this._bestLapMs < GHOST_MIN_PERSISTED_LAP_MS) return false;
      const storage = getStorage();
      if (!storage || typeof storage.setItem !== 'function') return false;

      const force = options === true || (options != null && options.force === true);
      if (!force) {
        const existingRaw = storage.getItem(k);
        if (typeof existingRaw === 'string' && existingRaw.length > 0) {
          const existing = Ghost.deserialize(existingRaw);
          if (existing.hasGhost && existing.bestLapMs <= this._bestLapMs) return false;
        }
      }

      let samples = this._best;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          storage.setItem(k, JSON.stringify(this._serializeSamples(samples)));
          return true;
        } catch {
          if (samples.length <= 2) return false;
          samples = decimate(samples); // quota: retry coarser, same lap/time
        }
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Load a previously saved best lap from localStorage. Adopts it only when
   * there is no in-memory best or the stored lap is faster (a PB is never
   * downgraded); pass { force:true } to replace unconditionally. On any
   * failure the existing ghost is left untouched.
   * @returns {boolean} true when a ghost was loaded.
   */
  loadBest(key = DEFAULT_GHOST_KEY, options) {
    try {
      const k = validKey(key);
      if (!k) return false;
      const storage = getStorage();
      if (!storage) return false;
      const raw = storage.getItem(k);
      if (typeof raw !== 'string' || raw.length === 0) return false;
      const loaded = Ghost.deserialize(raw);
      if (!loaded.hasGhost) return false;
      const force = options === true || (options != null && options.force === true);
      if (!force && this.hasGhost && loaded.bestLapMs >= this._bestLapMs) return false;
      this.cancelLap();
      this._best = loaded._best;
      this._bestLapMs = loaded._bestLapMs;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Delete the persisted PB under `key` (AC lets you delete ghost records
   * per car/track). In-memory state is untouched; call reset() for that.
   * @returns {boolean} true when the entry was removed.
   */
  clearBest(key = DEFAULT_GHOST_KEY) {
    return Ghost.clearBest(key);
  }

  static clearBest(key = DEFAULT_GHOST_KEY) {
    try {
      const k = validKey(key);
      if (!k) return false;
      const storage = getStorage();
      if (!storage || typeof storage.removeItem !== 'function') return false;
      storage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  }
}

export default Ghost;
