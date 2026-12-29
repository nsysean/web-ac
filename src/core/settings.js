// src/core/settings.js — persisted user settings + best-lap records.
// Pure module: no three.js import, safe to import in Node (no localStorage
// there — an in-memory fallback keeps save/load round-trips working, and
// every public function is guaranteed never to throw).

export const SETTINGS_STORAGE_KEY = 'webac.settings.v1';
export const BEST_LAP_KEY_PREFIX = 'webac.best.';

// Allowed enum values (exported so menus can build their option lists).
export const CAMERA_MODES = Object.freeze(['chase', 'chaseFar', 'cockpit', 'hood', 'bumper', 'tv']);
export const QUALITY_LEVELS = Object.freeze(['low', 'medium', 'high', 'ultra']);
export const TIMES_OF_DAY = Object.freeze([
  'dawn', 'morning', 'noon', 'afternoon', 'sunset', 'dusk', 'night', 'midnight',
]);
export const WEATHERS = Object.freeze([
  'clear', 'cloudy', 'overcast', 'fog', 'lightRain', 'rain', 'heavyRain', 'storm',
]);
export const UNITS = Object.freeze(['kmh', 'mph']);
// Canonical session modes only (select.js / game.js / race director all
// speak these four). Legacy spellings (timeTrial, hotlap, qualifying,
// weekend, quick-race, ...) are normalised onto them by validateSettings
// instead of being persisted verbatim.
export const RACE_MODES = Object.freeze(['practice', 'timetrial', 'race', 'quali']);
// AC-style weather preset ids used by the race-setup screen; each
// corresponds to one of WEATHERS (the engine enum).
export const WEATHER_PRESETS = Object.freeze([
  'heavyFog', 'lightFog', 'clear', 'midClear',
  'lightClouds', 'midClouds', 'heavyClouds', 'rain',
]);
// AC track-surface grip preset ids (CM "Track:" row, dusty -> optimum).
export const GRIP_PRESETS = Object.freeze([
  'dusty', 'old', 'slow', 'green', 'fast', 'optimum',
]);

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    for (const key of Object.keys(obj)) deepFreeze(obj[key]);
    Object.freeze(obj);
  }
  return obj;
}

export const DEFAULT_SETTINGS = deepFreeze({
  assists: { abs: true, tc: true, autoGear: true, stability: 0.5 },
  camera: 'chase',
  fov: 70,
  volume: 0.8,
  musicVolume: 0.4,
  quality: 'medium', // perf: high (SSGI/4K shadows/god rays) is opt-in
  timeOfDay: 'noon',
  weather: 'clear',
  units: 'kmh',
  showHud: true,
  bindings: {
    throttle: 'KeyW',
    brake: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    handbrake: 'Space',
    gearUp: 'KeyE',
    gearDown: 'KeyQ',
    clutch: 'ShiftLeft',
    lookBack: 'KeyB',
    pause: 'Escape',
    camera: 'KeyC',
    reset: 'KeyR',
    photo: 'F8',
  },
  lastConfig: {
    mode: 'race',
    carId: null,
    trackId: null,
    color: null,
    // Suggested Quick Drive defaults (recon race-setup-session.md):
    // 5 laps, full 11-opponent grid, Mid Clear, 14:00, Fast grip, 22 °C,
    // AI strength 90% ±5, aggression 50%, same-car grid, penalties on.
    opponents: 11,
    laps: 5,
    timeOfDay: 'noon',
    weather: 'clear',
    // Race-setup extras: exact clock (hours, 8–18 in 30-min steps) and
    // weather preset id, so the setup form restores exactly as left.
    // Kept consistent with timeOfDay/weather above (14:00 = noon,
    // midClear -> clear).
    timeClock: 14,
    weatherPreset: 'midClear',
    startPos: 'last',
    aiStrength: 90,
    aiVariation: 5,
    aiAggression: 50,
    gridType: 'sameCar',
    penalties: 'casual',
    qualiMinutes: 10,
    gripPreset: 'fast',
    ambientC: 22,
  },
});

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function cloneDefaults() {
  // DEFAULT_SETTINGS is plain JSON-shaped data, so this is a safe deep clone.
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}

/** Finite number from a number or numeric string, else null. Booleans rejected. */
function toFiniteNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function clampNumber(v, min, max, fallback) {
  const n = toFiniteNumber(v);
  if (n === null) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampInt(v, min, max, fallback) {
  const n = toFiniteNumber(v);
  if (n === null) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function boolOr(v, fallback) {
  return typeof v === 'boolean' ? v : fallback;
}

/** Separator/case-insensitive comparison key: 'light-rain' ~ 'lightRain'. */
function enumKey(v) {
  return v.trim().toLowerCase().replace(/[-_\s]+/g, '');
}

/**
 * Canonical enum value or fallback. Tolerates case/separator variants
 * ('Light Rain', 'chase-far', 'TIMETRIAL') and the alias map (keys are
 * enumKey-normalised), so legacy/hand-edited values persist canonically.
 */
function enumOr(v, allowed, fallback, aliases) {
  if (typeof v !== 'string') return fallback;
  if (allowed.includes(v)) return v;
  const key = enumKey(v);
  if (aliases && Object.prototype.hasOwnProperty.call(aliases, key)) return aliases[key];
  const hit = allowed.find((a) => enumKey(a) === key);
  return hit !== undefined ? hit : fallback;
}

const QUALITY_ALIASES = { med: 'medium', mid: 'medium' };
const UNITS_ALIASES = {
  'km/h': 'kmh', kph: 'kmh', metric: 'kmh', mi: 'mph', imperial: 'mph',
};
// Legacy mode spellings from older menus/configs -> canonical RACE_MODES.
const RACE_MODE_ALIASES = {
  freepractice: 'practice',
  hotlap: 'timetrial', timeattack: 'timetrial',
  quickrace: 'race',
  qualifying: 'quali', qualification: 'quali',
  weekend: 'quali', raceweekend: 'quali',
};

// lastConfig extras derived from engine enums (mirrors src/ui/select.js).
const PRESET_BY_WEATHER = {
  clear: 'midClear', cloudy: 'midClouds', overcast: 'heavyClouds',
  fog: 'lightFog', lightRain: 'rain', rain: 'rain', heavyRain: 'rain',
  storm: 'rain',
};
const CLOCK_BY_TIME_OF_DAY = {
  dawn: 8, morning: 10, noon: 13, afternoon: 15,
  sunset: 17, dusk: 18, night: 18, midnight: 18,
};

/**
 * Validate a lastConfig timeClock: hours as a number (the setup screen's
 * form), a numeric string, or a legacy 'H:MM' string. Result is clamped
 * to the screen's 08:00–18:00 range and snapped to its 30-min steps.
 * Returns null for anything unusable so the caller can derive a value.
 */
function timeClockOrNull(v) {
  let h = null;
  if (typeof v === 'string') {
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(v.trim());
    if (m) h = Number(m[1]) + Number(m[2]) / 60;
  }
  if (h === null) h = toFiniteNumber(v);
  if (h === null) return null;
  return Math.round(Math.min(18, Math.max(8, h)) * 2) / 2;
}

/**
 * Validate a lastConfig weatherPreset against WEATHER_PRESETS; a bare
 * engine weather value ('cloudy', 'fog', ...) maps to its preset.
 * Returns null for anything else so the caller can derive a value.
 */
function weatherPresetOrNull(v) {
  const preset = enumOr(v, WEATHER_PRESETS, null);
  if (preset !== null) return preset;
  const weather = enumOr(v, WEATHERS, null);
  return weather !== null ? PRESET_BY_WEATHER[weather] : null;
}

/** null, or a non-empty trimmed string (ids). Anything else -> fallback. */
function idOrNull(v, fallback) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') {
    const s = v.trim();
    return s !== '' && s.length <= 128 ? s : fallback;
  }
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return fallback;
}

/** Colour: null, a CSS/hex string, or a 0xRRGGBB integer. */
function colorOrNull(v, fallback) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') {
    const s = v.trim();
    return s !== '' && s.length <= 64 ? s : fallback;
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Math.min(0xffffff, Math.max(0, Math.round(v)));
  }
  return fallback;
}

// KeyboardEvent.code values: KeyW, Digit1, ShiftLeft, Space, Escape, F8,
// ArrowUp, Numpad0, Semicolon, ... — alphanumeric, starting with a letter.
const KEY_CODE_RE = /^[A-Za-z][A-Za-z0-9]{0,31}$/;

function bindingOr(v, fallback) {
  if (typeof v !== 'string') return fallback;
  const code = v.trim();
  return KEY_CODE_RE.test(code) ? code : fallback;
}

/**
 * Validate an arbitrary value into a complete, clean settings object.
 * Deep-merges over DEFAULT_SETTINGS: partial nested objects (assists,
 * bindings, lastConfig) keep defaults for the fields they omit, every
 * field is type-checked and clamped, and unknown keys are dropped.
 * Never throws; non-object input yields a fresh copy of the defaults.
 */
export function validateSettings(input) {
  const out = cloneDefaults();
  try {
    if (!isPlainObject(input)) return out;
    const d = DEFAULT_SETTINGS;

    if (isPlainObject(input.assists)) {
      out.assists.abs = boolOr(input.assists.abs, d.assists.abs);
      out.assists.tc = boolOr(input.assists.tc, d.assists.tc);
      out.assists.autoGear = boolOr(input.assists.autoGear, d.assists.autoGear);
      out.assists.stability = clampNumber(input.assists.stability, 0, 1, d.assists.stability);
    }

    out.camera = enumOr(input.camera, CAMERA_MODES, d.camera);
    out.fov = clampNumber(input.fov, 40, 120, d.fov);
    out.volume = clampNumber(input.volume, 0, 1, d.volume);
    out.musicVolume = clampNumber(input.musicVolume, 0, 1, d.musicVolume);
    out.quality = enumOr(input.quality, QUALITY_LEVELS, d.quality, QUALITY_ALIASES);
    out.timeOfDay = enumOr(input.timeOfDay, TIMES_OF_DAY, d.timeOfDay);
    out.weather = enumOr(input.weather, WEATHERS, d.weather);
    out.units = enumOr(input.units, UNITS, d.units, UNITS_ALIASES);
    out.showHud = boolOr(input.showHud, d.showHud);

    if (isPlainObject(input.bindings)) {
      // One key per action (the rebind UI swaps to preserve this): the
      // first action claiming a code keeps it; a later duplicate — or a
      // default already claimed explicitly — falls back to the first
      // still-unused default code, so the result is always unique.
      const actions = Object.keys(d.bindings);
      const used = new Set();
      // Pass 1: explicit valid codes win over defaults (first claim wins).
      for (const action of actions) {
        const code = bindingOr(input.bindings[action], null);
        if (code !== null && !used.has(code)) {
          used.add(code);
          out.bindings[action] = code;
        } else {
          out.bindings[action] = null; // filled in pass 2
        }
      }
      // Pass 2: missing/invalid/duplicate actions get their default, or
      // the first still-unused default if theirs was claimed explicitly.
      for (const action of actions) {
        if (out.bindings[action] !== null) continue;
        let code = d.bindings[action];
        if (used.has(code)) {
          code = actions.map((a) => d.bindings[a]).find((c) => !used.has(c)) || code;
        }
        used.add(code);
        out.bindings[action] = code;
      }
    }

    if (isPlainObject(input.lastConfig)) {
      const c = input.lastConfig;
      const dc = d.lastConfig;
      out.lastConfig.mode = enumOr(c.mode, RACE_MODES, dc.mode, RACE_MODE_ALIASES);
      out.lastConfig.carId = idOrNull(c.carId, dc.carId);
      out.lastConfig.trackId = idOrNull(c.trackId, dc.trackId);
      out.lastConfig.color = colorOrNull(c.color, dc.color);
      out.lastConfig.opponents = clampInt(c.opponents, 0, 23, dc.opponents);
      out.lastConfig.laps = clampInt(c.laps, 1, 99, dc.laps);
      out.lastConfig.timeOfDay = enumOr(c.timeOfDay, TIMES_OF_DAY, dc.timeOfDay);
      out.lastConfig.weather = enumOr(c.weather, WEATHERS, dc.weather);
      // Extras are the exact setup-form state: valid ones are kept as-is
      // (the setup screen prefers them over the enums when restoring);
      // absent/invalid ones are derived from the enums instead of being
      // dropped (older saves) or persisted as junk.
      const clock = timeClockOrNull(c.timeClock);
      out.lastConfig.timeClock = clock !== null
        ? clock
        : (CLOCK_BY_TIME_OF_DAY[out.lastConfig.timeOfDay] ?? dc.timeClock);
      const preset = weatherPresetOrNull(c.weatherPreset);
      out.lastConfig.weatherPreset = preset !== null
        ? preset
        : (PRESET_BY_WEATHER[out.lastConfig.weather] ?? dc.weatherPreset);
      // Opponent/conditions extras (CM Quick Drive rows): clamped to the
      // form's ranges, unknown enums fall back to defaults.
      out.lastConfig.startPos = enumOr(c.startPos, ['last', 'random', 'pole'], dc.startPos);
      out.lastConfig.aiStrength = clampNumber(c.aiStrength, 80, 100, dc.aiStrength);
      out.lastConfig.aiVariation = clampNumber(c.aiVariation, 0, 15, dc.aiVariation);
      out.lastConfig.aiAggression = clampNumber(c.aiAggression, 0, 100, dc.aiAggression);
      out.lastConfig.gridType = enumOr(c.gridType, ['sameCar', 'sameClass'], dc.gridType);
      out.lastConfig.penalties = c.penalties === false
        ? 'off' : enumOr(c.penalties, ['off', 'casual', 'strict'], dc.penalties);
      out.lastConfig.qualiMinutes = clampInt(c.qualiMinutes, 1, 60, dc.qualiMinutes);
      out.lastConfig.gripPreset = enumOr(c.gripPreset, GRIP_PRESETS, dc.gripPreset);
      out.lastConfig.ambientC = clampNumber(c.ambientC, 10, 36, dc.ambientC);
    }
  } catch {
    return cloneDefaults();
  }
  return out;
}

// ---------------------------------------------------------------------------
// Storage backend (localStorage when available, in-memory otherwise)
// ---------------------------------------------------------------------------

const memoryStore = new Map();
// Keys whose localStorage write/remove failed (quota, private mode, no
// removeItem): the in-memory copy/tombstone must win over the stale
// persisted value, or the write would silently resurrect/revert on read.
const memoryAuthoritative = new Set();
const memoryTombstones = new Set();

function getLocalStorage() {
  try {
    const ls = globalThis.localStorage;
    if (!ls || typeof ls.getItem !== 'function' || typeof ls.setItem !== 'function') {
      return null;
    }
    return ls;
  } catch {
    return null; // e.g. access itself throws in some privacy modes
  }
}

function storageGet(key) {
  if (memoryTombstones.has(key)) return null;
  if (memoryAuthoritative.has(key)) {
    return memoryStore.has(key) ? memoryStore.get(key) : null;
  }
  const ls = getLocalStorage();
  if (ls) {
    try {
      const v = ls.getItem(key);
      if (v !== null && v !== undefined) return v;
    } catch {
      /* fall through to memory */
    }
  }
  return memoryStore.has(key) ? memoryStore.get(key) : null;
}

function storageSet(key, value) {
  memoryStore.set(key, value);
  memoryTombstones.delete(key);
  const ls = getLocalStorage();
  if (!ls) return; // Node / no storage: memory copy is the store
  try {
    ls.setItem(key, value);
    memoryAuthoritative.delete(key);
  } catch {
    /* quota / private mode: keep serving the in-memory copy */
    memoryAuthoritative.add(key);
  }
}

function storageRemove(key) {
  memoryStore.delete(key);
  memoryAuthoritative.delete(key);
  const ls = getLocalStorage();
  if (!ls) {
    memoryTombstones.delete(key);
    return;
  }
  try {
    if (typeof ls.removeItem !== 'function') throw new Error('no removeItem');
    ls.removeItem(key);
    memoryTombstones.delete(key);
  } catch {
    /* persisted copy may survive: tombstone it for this session */
    memoryTombstones.add(key);
  }
}

// ---------------------------------------------------------------------------
// Settings persistence
// ---------------------------------------------------------------------------

/**
 * Load persisted settings, deep-merged over the defaults and validated.
 * Corrupt/missing data, or no localStorage (Node), yields the defaults
 * (or whatever was saved earlier this session). Never throws.
 */
export function loadSettings() {
  try {
    const raw = storageGet(SETTINGS_STORAGE_KEY);
    if (raw === null || raw === undefined || raw === '') return cloneDefaults();
    // Tolerate a storage backend that hands back the object itself.
    return validateSettings(typeof raw === 'string' ? JSON.parse(raw) : raw);
  } catch {
    return cloneDefaults();
  }
}

/**
 * Validate `settings`, persist the cleaned object, and return it.
 * The returned object is a fresh copy the caller may freely mutate.
 * Never throws (persistence failure still returns the cleaned settings).
 */
export function saveSettings(settings) {
  const cleaned = validateSettings(settings);
  try {
    storageSet(SETTINGS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    /* validateSettings already cannot throw; storageSet swallows its own */
  }
  return cleaned;
}

/** Clear persisted settings and return a fresh copy of the defaults. */
export function resetSettings() {
  try {
    storageRemove(SETTINGS_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return cloneDefaults();
}

// ---------------------------------------------------------------------------
// Best-lap records: key `webac.best.<trackId>.<carId>`, value = ms (string)
// ---------------------------------------------------------------------------

function bestLapKey(trackId, carId) {
  const t = idOrNull(trackId, null);
  const c = idOrNull(carId, null);
  if (t === null || c === null) return null;
  // encodeURIComponent leaves simple ids untouched but keeps ids containing
  // '.' or other separators unambiguous. Lone surrogates (which make it
  // throw URIError) are replaced first so such ids still get a stable key.
  const enc = (s) => encodeURIComponent(
    s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�'),
  );
  return `${BEST_LAP_KEY_PREFIX}${enc(t)}.${enc(c)}`;
}

function parseLapMs(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  let n = toFiniteNumber(raw);
  if (n === null && typeof raw === 'string') {
    // Tolerate a JSON payload such as {"ms": 83412} from other writers.
    try {
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed)) n = toFiniteNumber(parsed.ms);
    } catch {
      /* not JSON */
    }
  }
  // A lap must be positive and under a day; anything else is corrupt data.
  if (n === null || n <= 0 || n >= 24 * 60 * 60 * 1000) return null;
  return n;
}

/**
 * Record a lap time (ms) for a track/car pair, keeping only the fastest.
 * Returns the stored best in ms, or null if the arguments are invalid.
 * Never throws.
 */
export function saveBestLap(trackId, carId, ms) {
  try {
    const key = bestLapKey(trackId, carId);
    const value = parseLapMs(typeof ms === 'number' || typeof ms === 'string' ? ms : null);
    if (key === null || value === null) return null;
    const existing = parseLapMs(storageGet(key));
    const best = existing === null ? value : Math.min(existing, value);
    storageSet(key, String(best));
    return best;
  } catch {
    return null;
  }
}

/**
 * Fastest recorded lap (ms) for a track/car pair, or null if none.
 * Never throws.
 */
export function loadBestLap(trackId, carId) {
  try {
    const key = bestLapKey(trackId, carId);
    if (key === null) return null;
    return parseLapMs(storageGet(key));
  } catch {
    return null;
  }
}

/** Forget the best lap for a track/car pair. Never throws. */
export function clearBestLap(trackId, carId) {
  try {
    const key = bestLapKey(trackId, carId);
    if (key !== null) storageRemove(key);
  } catch {
    /* ignore */
  }
}
