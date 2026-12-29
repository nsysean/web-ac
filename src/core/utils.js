/**
 * utils.js — pure, dependency-free helpers for WEB-AC.
 *
 * No three.js, no DOM: this module is importable from Node tests as-is.
 *
 * Shared heading convention (binding, see CONTRACT.md / task brief):
 *   - heading 0 faces -Z.
 *   - forward vector = (sin h, -cos h) in (x, z).
 *   - right vector   = (cos h,  sin h) in (x, z).
 *   - steering + is to the right; heading increases when turning right.
 *   - tangent heading from a delta = atan2(dx, -dz).
 *
 * Units: angles in radians, distances in metres, times in milliseconds,
 * speeds in km/h unless a parameter says otherwise.
 *
 * Defensive policy: formatting / angle / heading helpers return a safe
 * placeholder or 0 for null/NaN/Infinity rather than propagating NaN into
 * the HUD or physics. Plain arithmetic helpers (clamp/lerp/…) stay exact
 * and predictable; each function documents its edge behaviour.
 */

/** Full turn in radians. */
export const TAU = Math.PI * 2;
/** Multiply degrees by this to get radians. */
export const DEG2RAD = Math.PI / 180;
/** Multiply radians by this to get degrees. */
export const RAD2DEG = 180 / Math.PI;

/** @param {number} deg @returns {number} radians */
export function deg2rad(deg) {
  return deg * DEG2RAD;
}

/** @param {number} rad @returns {number} degrees */
export function rad2deg(rad) {
  return rad * RAD2DEG;
}

/**
 * Clamp `value` into [min, max]. Bounds may be passed in either order.
 * NaN value returns the lower bound (so a bad input degrades to a known
 * state instead of poisoning downstream maths); ±Infinity clamp to the
 * nearest bound.
 *
 * @param {number} value
 * @param {number} [min=0]
 * @param {number} [max=1]
 * @returns {number}
 */
export function clamp(value, min = 0, max = 1) {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (Number.isNaN(value)) return lo;
  if (value < lo) return lo;
  if (value > hi) return hi;
  return value;
}

/** Clamp `value` into [0, 1]. NaN returns 0. @param {number} value @returns {number} */
export function clamp01(value) {
  return clamp(value, 0, 1);
}

/**
 * Linear interpolation from `a` to `b` by `t`.
 * `t` is NOT clamped: t outside [0, 1] extrapolates. Wrap with clamp01
 * first if you want saturation.
 *
 * @param {number} a @param {number} b @param {number} t @returns {number}
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Inverse of lerp: where does `value` sit between `a` and `b`?
 * Result is NOT clamped (values outside [a, b] give t outside [0, 1]).
 * Degenerate range (a === b) acts as a step: 0 below `a`, 1 at/above it.
 *
 * @param {number} a @param {number} b @param {number} value @returns {number}
 */
export function invLerp(a, b, value) {
  if (a === b) return value < a ? 0 : 1;
  return (value - a) / (b - a);
}

/**
 * GLSL-style smoothstep: 0 at/below edge0, 1 at/above edge1, smooth
 * Hermite curve in between. Edges may be in either order (a reversed
 * range gives a falling curve). Degenerate edges act as a step at edge0.
 * Called with a single argument, smoothstep(t) means smoothstep(0, 1, t).
 *
 * @param {number} edge0 @param {number} [edge1] @param {number} [x]
 * @returns {number} in [0, 1]
 */
export function smoothstep(edge0, edge1, x) {
  if (x === undefined) {
    x = edge0;
    edge0 = 0;
    edge1 = 1;
  }
  const t = clamp01(invLerp(edge0, edge1, x));
  return t * t * (3 - 2 * t);
}

/**
 * Frame-rate-independent exponential damping (a.k.a. exp smoothing):
 * moves `current` toward `target` with rate `lambda` (1/seconds) over
 * timestep `dt` (seconds). Equivalent to repeatedly lerping, but the
 * result depends only on total elapsed time, not on frame slicing:
 * damp(damp(x, t, l, dt1), t, l, dt2) === damp(x, t, l, dt1 + dt2).
 * Roughly 63% of the gap closes in 1/lambda seconds; lambda ~4–8 feels
 * like a camera, lambda ~12+ feels snappy. dt <= 0, lambda <= 0, or a
 * non-finite target/dt returns `current` unchanged.
 *
 * @param {number} current @param {number} target
 * @param {number} lambda rate in 1/seconds (higher = faster)
 * @param {number} dt timestep in seconds
 * @returns {number}
 */
export function damp(current, target, lambda, dt) {
  if (!(dt > 0) || !(lambda > 0) || !Number.isFinite(target)) return current;
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Wrap an angle to [-PI, PI]. Non-finite input returns 0.
 * @param {number} a radians @returns {number} radians in [-PI, PI]
 */
export function angleWrap(a) {
  if (!Number.isFinite(a)) return 0;
  // Modulo form keeps full precision for the small angles games produce
  // and maps +PI to -PI (both are the same heading, inside the range).
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
}

/**
 * Shortest signed angular difference from `from` to `to`, in [-PI, PI].
 * Positive means `to` is clockwise/right of `from` (heading increases
 * turning right), so `from + angleDelta(from, to)` reaches `to` by the
 * short way round. Non-finite inputs degrade via angleWrap.
 *
 * @param {number} from radians @param {number} to radians @returns {number}
 */
export function angleDelta(from, to) {
  return angleWrap(to - from);
}

/**
 * Interpolate between headings `a` and `b` along the shortest arc.
 * `t` is not clamped; the result is wrapped to [-PI, PI].
 *
 * @param {number} a radians @param {number} b radians @param {number} t
 * @returns {number} radians in [-PI, PI]
 */
export function angleLerp(a, b, t) {
  return angleWrap(a + angleDelta(a, b) * t);
}

/** Alias for angleLerp. */
export const lerpAngle = angleLerp;

/**
 * Heading that faces along delta (dx, dz): atan2(dx, -dz).
 * E.g. (0, -1) -> 0 (facing -Z), (1, 0) -> +PI/2 (facing +X, a right
 * turn from -Z), (0, 1) -> PI, (-1, 0) -> -PI/2.
 * A zero or non-finite delta returns 0.
 *
 * @param {number} dx @param {number} dz @returns {number} radians in [-PI, PI]
 */
export function headingFromDelta(dx, dz) {
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || (dx === 0 && dz === 0)) return 0;
  return Math.atan2(dx, -dz);
}

/**
 * Unit forward vector for a heading: { x: sin h, z: -cos h }.
 * Heading 0 -> {0, -1}; heading +PI/2 -> {1, 0}.
 * Non-finite heading is treated as 0.
 *
 * @param {number} h radians @returns {{x: number, z: number}}
 */
export function forwardVector(h) {
  const a = Number.isFinite(h) ? h : 0;
  return { x: Math.sin(a), z: -Math.cos(a) };
}

/**
 * Unit right vector for a heading: { x: cos h, z: sin h } — forward
 * rotated a quarter turn toward increasing heading (to the driver's
 * right). Heading 0 -> {1, 0}; heading +PI/2 -> {0, 1}.
 * Non-finite heading is treated as 0.
 *
 * @param {number} h radians @returns {{x: number, z: number}}
 */
export function rightVector(h) {
  const a = Number.isFinite(h) ? h : 0;
  return { x: Math.cos(a), z: Math.sin(a) };
}

/**
 * Squared distance in the ground plane. Two call forms:
 *   dist2(x1, z1, x2, z2)
 *   dist2(a, b)  where a/b are {x, z} (a {x, y} point uses y as z)
 * Prefer this over dist() for comparisons — no sqrt.
 *
 * @returns {number} metres squared (NaN if inputs are NaN)
 */
export function dist2(x1, z1, x2, z2) {
  let ax, az, bx, bz;
  if (x1 !== null && typeof x1 === 'object') {
    const a = x1;
    const b = z1;
    ax = a.x; az = a.z !== undefined ? a.z : a.y;
    bx = b ? b.x : NaN; bz = b ? (b.z !== undefined ? b.z : b.y) : NaN;
  } else {
    ax = x1; az = z1; bx = x2; bz = z2;
  }
  const dx = bx - ax;
  const dz = bz - az;
  return dx * dx + dz * dz;
}

/** Distance in the ground plane; same call forms as dist2. @returns {number} metres */
export function dist(x1, z1, x2, z2) {
  return Math.sqrt(dist2(x1, z1, x2, z2));
}

/**
 * Format a lap/race time as 'M:SS.mmm' (minutes unpadded and unbounded,
 * so 90 minutes is '90:00.000' — the shape never changes mid-race).
 * Rounds to the nearest millisecond before splitting, so 59.9996s shows
 * '1:00.000', never '0:60.000'. Negative times get a leading '-'.
 * null / undefined / NaN / ±Infinity return '--:--.---'.
 *
 * @param {number|null|undefined} ms milliseconds
 * @returns {string} e.g. formatTime(83456) === '1:23.456'
 */
export function formatTime(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--:--.---';
  const total = Math.round(Math.abs(ms));
  const sign = ms < 0 && total > 0 ? '-' : ''; // never '-0:00.000'
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${sign}${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * Format a time delta as signed seconds with milliseconds: '+0.123',
 * '-0.123'. Sign is always shown for finite values; a value that rounds
 * to zero shows '+0.000' (never '-0.000'). Seconds are unbounded
 * ('+62.345'). null / undefined / NaN / ±Infinity return '--.---'.
 *
 * @param {number|null|undefined} ms milliseconds
 * @returns {string}
 */
export function formatDelta(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--.---';
  const total = Math.round(Math.abs(ms));
  const sign = ms < 0 && total > 0 ? '-' : '+';
  const seconds = Math.floor(total / 1000);
  const millis = total % 1000;
  return `${sign}${seconds}.${String(millis).padStart(3, '0')}`;
}

/**
 * Format a speed with its unit label, rounded to a whole number.
 * Input is always km/h; `units` selects the display unit:
 * 'kmh' (default; also 'km/h', 'kph', 'metric') or
 * 'mph' (also 'mi/h', 'imperial'). Unknown units fall back to km/h.
 * Sign is preserved (reverse shows negative). Non-finite input returns
 * '-- km/h' / '-- mph'.
 *
 * @param {number} kmh speed in km/h
 * @param {string} [units='kmh']
 * @returns {string} e.g. '123 km/h' or '76 mph'
 */
export function formatSpeed(kmh, units = 'kmh') {
  const u = String(units).toLowerCase();
  const imperial = u === 'mph' || u === 'mi/h' || u === 'imperial';
  const label = imperial ? 'mph' : 'km/h';
  if (!Number.isFinite(kmh)) return `-- ${label}`;
  const value = imperial ? kmh * 0.621371192237334 : kmh;
  return `${Math.round(value)} ${label}`;
}

/** Hash a string seed to a uint32 (FNV-1a). Internal. */
function hashSeedString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Deterministic PRNG (mulberry32): same seed, same sequence, on every
 * platform. Seed may be a number (coerced to uint32), a string (hashed),
 * or omitted (seed 0). Use for track scenery, AI variation, shuffling
 * grids — anything that must reproduce from a seed. Not cryptographic.
 *
 * The returned function yields floats in [0, 1) and carries two helpers:
 *   rng.range(min, max) -> float in [min, max)
 *   rng.int(min, max)   -> integer in [min, max], both ends inclusive
 *     (bounds may be in either order; a range containing no integer, or
 *     non-finite bounds, returns the ceiling of the lower bound, or 0
 *     if that is not finite)
 *
 * @param {number|string} [seed=0]
 * @returns {(() => number) & {range: Function, int: Function}}
 */
export function seededRandom(seed = 0) {
  let state = (typeof seed === 'string' ? hashSeedString(seed) : (seed >>> 0)) || 0;
  const rng = function () {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (min, max) => min + rng() * (max - min);
  rng.int = (min, max) => {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    if (!(hi >= lo)) return Number.isFinite(lo) ? lo : 0; // no integer in range / NaN
    if (!Number.isFinite(hi)) return Number.isFinite(lo) ? lo : 0;
    return lo + Math.floor(rng() * (hi - lo + 1));
  };
  return rng;
}

/**
 * Pick a random element. `rng` defaults to Math.random; pass a
 * seededRandom() for reproducibility. Empty/non-array input returns
 * undefined. An rng returning exactly 1 is clamped to the last element.
 *
 * @template T
 * @param {T[]} arr @param {() => number} [rng]
 * @returns {T|undefined}
 */
export function pick(arr, rng = Math.random) {
  if (!Array.isArray(arr) || arr.length === 0) return undefined;
  const i = Math.floor(clamp01(rng()) * arr.length);
  return arr[Math.min(i, arr.length - 1)];
}

/**
 * Fisher–Yates shuffle of a COPY of `arr` (input is never mutated).
 * `rng` defaults to Math.random. Non-array input returns [].
 *
 * @template T
 * @param {T[]} arr @param {() => number} [rng]
 * @returns {T[]} new shuffled array
 */
export function shuffle(arr, rng = Math.random) {
  if (!Array.isArray(arr)) return [];
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(clamp01(rng()) * (i + 1));
    const k = Math.min(j, i);
    const tmp = out[i];
    out[i] = out[k];
    out[k] = tmp;
  }
  return out;
}

/**
 * True for plain objects only ({}, Object.create(null)) — not arrays,
 * class instances, Dates, etc.
 * @param {*} v @returns {boolean}
 */
export function isPlainObject(v) {
  if (v === null || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/**
 * Deep-clone plain objects and arrays; anything else (primitives,
 * functions, class instances) is returned by reference. Cycles among
 * plain objects/arrays are preserved rather than recursing forever.
 * @template T @param {T} value @returns {T}
 */
export function deepClone(value) {
  const seen = new WeakMap();
  const clone = (v) => {
    if (Array.isArray(v)) {
      if (seen.has(v)) return seen.get(v);
      const out = [];
      seen.set(v, out);
      for (const item of v) out.push(clone(item));
      return out;
    }
    if (isPlainObject(v)) {
      if (seen.has(v)) return seen.get(v);
      const out = {};
      seen.set(v, out);
      for (const key of Object.keys(v)) out[key] = clone(v[key]);
      return out;
    }
    return v;
  };
  return clone(value);
}

/**
 * Recursively merge `source` into `target`, plain objects only:
 *   - nested plain objects merge key by key;
 *   - everything else (primitives, arrays, class instances, functions,
 *     null) replaces the target value; arrays/plain objects are cloned
 *     in, so later mutation of `source` cannot leak into `target`;
 *   - `source` is never mutated; `target` IS mutated and returned
 *     (pass deepClone(defaults) if you need the original kept);
 *   - '__proto__', 'constructor' and 'prototype' keys are skipped
 *     (prototype-pollution guard for merging stored/user JSON);
 *   - undefined source values are ignored (they don't erase defaults),
 *     but null is a real value and does replace.
 * If `target` is not a plain object, a fresh {} is used. If `source`
 * is not a plain object, `target` is returned unchanged. Cyclic source
 * branches are skipped after their first visit.
 *
 * Typical settings use: deepMerge(deepClone(DEFAULTS), storedJson).
 *
 * @param {object} target @param {object} source @returns {object} target
 */
export function deepMerge(target, source) {
  const out = isPlainObject(target) ? target : {};
  if (!isPlainObject(source)) return out;
  const seen = new WeakSet();
  const merge = (dst, src) => {
    if (seen.has(src)) return dst;
    seen.add(src);
    for (const key of Object.keys(src)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      const srcVal = src[key];
      if (srcVal === undefined) continue;
      if (isPlainObject(srcVal)) {
        dst[key] = merge(isPlainObject(dst[key]) ? dst[key] : {}, srcVal);
      } else {
        dst[key] = deepClone(srcVal);
      }
    }
    seen.delete(src);
    return dst;
  };
  return merge(out, source);
}

/**
 * Debounce: collapse a burst of calls into one invocation `wait` ms
 * after the last call (trailing edge, default). Options:
 *   leading:  also invoke immediately on the first call of a burst
 *             (with leading+trailing, a burst of one call fires once).
 *   trailing: set false for leading-only behaviour.
 * The wrapper preserves `this`/arguments of the most recent call and
 * returns the last invocation's result. It has .cancel() (drop any
 * pending call), .flush() (invoke pending call now, return its result)
 * and .pending() (is a trailing call scheduled?).
 *
 * @param {Function} fn @param {number} [wait=0]
 * @param {{leading?: boolean, trailing?: boolean}} [options]
 * @returns {Function}
 */
export function debounce(fn, wait = 0, options = {}) {
  if (typeof fn !== 'function') throw new TypeError('debounce: fn must be a function');
  const waitMs = Math.min(2147483647, Math.max(0, Number(wait) || 0)); // cap: larger waits overflow setTimeout to ~1ms
  const leading = !!(options && options.leading);
  const trailing = !options || options.trailing !== false;

  let timer = null;
  let lastArgs = null;
  let lastThis = null;
  let pendingTrailing = false;
  let result;

  const invoke = () => {
    const args = lastArgs;
    const thisArg = lastThis;
    lastArgs = null;
    lastThis = null;
    pendingTrailing = false;
    result = fn.apply(thisArg, args);
    return result;
  };
  const onTimer = () => {
    timer = null;
    if (trailing && pendingTrailing) invoke();
    else { lastArgs = null; lastThis = null; pendingTrailing = false; }
  };

  function debounced(...args) {
    lastArgs = args;
    lastThis = this;
    if (timer === null) {
      timer = setTimeout(onTimer, waitMs);
      if (leading) {
        invoke();
        // Keep the cooldown timer running so a burst right after the
        // leading call doesn't immediately re-fire.
      } else if (trailing) {
        pendingTrailing = true;
      }
    } else {
      // Still inside the quiet window: push the deadline out.
      clearTimeout(timer);
      timer = setTimeout(onTimer, waitMs);
      if (trailing) pendingTrailing = true;
    }
    return result;
  }
  debounced.cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    lastArgs = null;
    lastThis = null;
    pendingTrailing = false;
  };
  debounced.flush = () => {
    if (timer !== null && trailing && pendingTrailing) {
      clearTimeout(timer);
      timer = null;
      return invoke();
    }
    return result;
  };
  debounced.pending = () => timer !== null && trailing && pendingTrailing;
  return debounced;
}

/**
 * Throttle: invoke at most once per `wait` ms. Options:
 *   leading:  invoke on the first call immediately (default true);
 *             false delays the first call by `wait`.
 *   trailing: invoke once more at the end of the window with the most
 *             recent arguments if calls arrived during it (default
 *             true); false drops those calls.
 * Preserves `this`/arguments, returns the last invocation's result,
 * and has .cancel() / .flush() / .pending() like debounce.
 *
 * @param {Function} fn @param {number} [wait=0]
 * @param {{leading?: boolean, trailing?: boolean}} [options]
 * @returns {Function}
 */
export function throttle(fn, wait = 0, options = {}) {
  if (typeof fn !== 'function') throw new TypeError('throttle: fn must be a function');
  const waitMs = Math.min(2147483647, Math.max(0, Number(wait) || 0)); // cap: larger waits overflow setTimeout to ~1ms
  const leading = !options || options.leading !== false;
  const trailing = !options || options.trailing !== false;

  let timer = null;
  let lastArgs = null;
  let lastThis = null;
  let pendingTrailing = false;
  let result;

  const invoke = () => {
    const args = lastArgs;
    const thisArg = lastThis;
    lastArgs = null;
    lastThis = null;
    pendingTrailing = false;
    result = fn.apply(thisArg, args);
    return result;
  };
  const startWindow = () => {
    timer = setTimeout(() => {
      timer = null;
      if (trailing && pendingTrailing) {
        invoke();
        startWindow(); // trailing invocation opens a fresh window
      } else {
        lastArgs = null;
        lastThis = null;
        pendingTrailing = false;
      }
    }, waitMs);
  };

  function throttled(...args) {
    lastArgs = args;
    lastThis = this;
    if (timer === null) {
      if (leading) {
        invoke();
        startWindow();
      } else {
        pendingTrailing = true;
        startWindow();
      }
    } else if (trailing) {
      pendingTrailing = true;
    }
    return result;
  }
  throttled.cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    lastArgs = null;
    lastThis = null;
    pendingTrailing = false;
  };
  throttled.flush = () => {
    if (timer !== null && trailing && pendingTrailing) {
      clearTimeout(timer);
      timer = null;
      const r = invoke();
      startWindow();
      return r;
    }
    return result;
  };
  throttled.pending = () => timer !== null && trailing && pendingTrailing;
  return throttled;
}
