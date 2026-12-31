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
export const RACE_MODES = Object.freeze(['practice', 'timetrial', 'race', 'quali', 'drift', 'timeattack', 'drag']);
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
// AC assists tri-state: Off / Factory (only if the real car is fitted) / On
// (forced). The legacy booleans assists.abs/tc stay in sync (mode !== 'off')
// because game.js/physics read those.
export const ASSIST_MODES = Object.freeze(['off', 'factory', 'on']);
export const LANGUAGES = Object.freeze(['en', 'de', 'fr', 'it', 'es']);
export const INPUT_METHODS = Object.freeze(['wheel', 'gamepad', 'keyboard']);

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    for (const key of Object.keys(obj)) deepFreeze(obj[key]);
    Object.freeze(obj);
  }
  return obj;
}

// ---------------------------------------------------------------------------
// Assists presets — SINGLE SOURCE OF TRUTH (round-2 T8-A5).
//
// FIDELITY Top-30 #11: select.js had Gamer stability 0.5 / Racer 0.25 while
// settingsScreen.js had Gamer 1.0 / Racer 0.5, so the same preset name gave
// different car behaviour per screen. Correct core (recon
// physics/assists-levels-deep.md SS3, settings-deep.md SS4): Gamer stability
// 100%, Racer 50%, Pro 0%; Gamer all aids on, Racer auto clutch/blip + ABS,
// Pro aids off with factory ABS/TC retained. Per-row cells beyond that core
// (ideal line / damage / fuel / wear / blankets) are the WEB-AC matrix from
// settingsScreen.js — recon marks them inferred, not Kunos-exact.
// UI screens MUST import these instead of re-declaring a matrix.
// `abs`/`tc` booleans are included (synced to mode !== 'off') for
// game.js/physics/select.js, which read the booleans.
// ---------------------------------------------------------------------------
export const ASSIST_PRESET_IDS = Object.freeze(['custom', 'gamer', 'racer', 'pro']);
export const ASSIST_PRESETS = deepFreeze({
  gamer: {
    label: 'Gamer',
    abs: true, tc: true, absMode: 'on', tcMode: 'on',
    autoGear: true, autoClutch: true, autoBlip: true, idealLine: true,
    stability: 1, damage: 0, fuelConsumption: false, tyreWear: 0,
    tyreBlankets: true, slipstream: 1, penalties: true,
  },
  racer: {
    label: 'Racer',
    abs: true, tc: true, absMode: 'factory', tcMode: 'factory',
    autoGear: false, autoClutch: true, autoBlip: true, idealLine: false,
    stability: 0.5, damage: 0.5, fuelConsumption: true, tyreWear: 1,
    tyreBlankets: true, slipstream: 1, penalties: true,
  },
  pro: {
    label: 'Pro',
    abs: true, tc: true, absMode: 'factory', tcMode: 'factory',
    autoGear: false, autoClutch: false, autoBlip: false, idealLine: false,
    stability: 0, damage: 1, fuelConsumption: true, tyreWear: 1,
    tyreBlankets: false, slipstream: 1, penalties: true,
  },
});

/** Fresh mutable copy of a preset's assist values (no label), or null. */
export function assistPresetValues(id) {
  const preset = ASSIST_PRESETS[id];
  if (!preset) return null;
  const { label, ...values } = preset;
  return { ...values };
}

/**
 * Apply a named preset onto `target` (a settings.assists object) in place,
 * syncing the abs/tc booleans and the derived `preset` field. Unknown id /
 * 'custom' leaves target untouched. Returns target (a fresh object if the
 * caller passed a non-object). Never throws.
 */
export function applyAssistPreset(target, id) {
  const out = isPlainObject(target) ? target : {};
  const values = assistPresetValues(id);
  if (values) {
    Object.assign(out, values);
    out.abs = out.absMode !== 'off';
    out.tc = out.tcMode !== 'off';
    out.preset = id;
  }
  return out;
}

/**
 * Which named preset an assists object exactly matches, else 'custom'
 * (AC behaviour: any manual row change selects Custom). Only preset-matrix
 * fields are compared; extras (multipliers, preset itself) are ignored.
 * A legacy boolean-only object (select.js's 4-field shape) matches on the
 * fields it carries only if the missing matrix fields also match — in
 * practice validateSettings fills defaults first, then derives this.
 */
export function assistPresetFor(assists) {
  if (!isPlainObject(assists)) return 'custom';
  for (const id of ['gamer', 'racer', 'pro']) {
    const preset = ASSIST_PRESETS[id];
    const match = Object.keys(preset).every((key) => {
      if (key === 'label') return true;
      return typeof preset[key] === 'number'
        ? typeof assists[key] === 'number' && Math.abs(assists[key] - preset[key]) < 1e-9
        : assists[key] === preset[key];
    });
    if (match) return id;
  }
  return 'custom';
}

export const DEFAULT_SETTINGS = deepFreeze({
  // Default = AC "Racer" preset, taken from ASSIST_PRESETS above so the
  // default can never drift from the preset again (FIDELITY #11).
  // `preset` is derived by validateSettings from the rows (rows win);
  // the multipliers are CM-style scaling rows, not part of the matrix.
  assists: {
    ...assistPresetValues('racer'),
    preset: 'racer',
    damageMultiplier: 1, fuelMultiplier: 1, tyreWearMultiplier: 1,
  },
  camera: 'chase',
  // AC vertical FOV: stock ~54-56 deg, slider 10-120 step 1 (settings-deep SS1.3).
  fov: 56,
  // AC audio defaults (settings-deep SS2): master/engine 1, tyres 0.8,
  // surfaces 0.9, wind 0.5, opponents 0.8, UI music 0.5, UI sounds 0.7.
  // engine/sfx/ambient/music keys are read by game.js _volume(kind).
  volume: 1,
  musicVolume: 0.5,
  engineVolume: 1,
  sfxVolume: 0.8,
  ambientVolume: 0.5,
  surfacesVolume: 0.9,
  opponentsVolume: 0.8,
  uiVolume: 0.7,
  tyreSkidOnset: 133,
  // Round-2 breadth audio row (settingsScreen Mute; game.js M key). Stock
  // AC has no mute row; persisted here so Options and session agree.
  muted: false,
  // Read by game.js (`settings.shadows !== false` gates shadow maps).
  shadows: true,
  // Photo mode (photoMode.js reads/writes these flat keys). photoFov null
  // = unset, so photo mode falls back to the driving fov as before.
  photoFov: null, photoRoll: 0, photoGrid: false, photoLetterbox: false,
  photoCaptureScale: 1, photoFlySpeed: 14,
  photoWarmth: 0, photoContrast: 100, photoVignette: 0,
  video: {
    resolution: 'native', renderingMode: 'single', fullscreen: true,
    vsync: false, framerateLimit: 0, anisotropic: 8, msaa: 2,
    // worldDetail medium = perf default quality (AC shot shows Maximum)
    worldDetail: 'medium', shadowResolution: 'ultra',
    smoke: 'medium', smokeInMirrors: false, postProcessing: true,
    effectPreset: 'default', overallQuality: 'high', glareQuality: 'high',
    dofQuality: 'off', saturation: 100, motionBlur: 0,
    crepuscularRays: true, heatShimmering: false, fxaa: false,
    mirrorResolution: '256x1024', highQualityMirror: true,
    reflectionResolution: 512, renderingFrequency: 6, renderingDistance: 500,
    glanceSpeed: 0.5, gForceLateral: 1.4, gForceVertical: 1.4,
    gForceLongitudinal: 1.4, cameraShake: 1, appOverlapping: false,
    timeGap: true, lockHorizon: false, hideArms: false,
    lockVirtualWheel: false, hideVirtualWheel: false, virtualWheelLimit: 270,
    // Round-2 breadth (T8-A3, additive): CM Display/System extras
    // (settings-deep SS1.5), skidmarks/exposure (engine has both),
    // virtual mirror, triple-screen numerics (SS1.3), skybox reflection.
    // settingsScreen applies the ones the engine supports live and
    // labels the rest as placeholders in-row.
    refreshRateHz: 0, fixResolutionAutomatically: false, renderScale: 100,
    shadows: true, maxFrameLatency: 0, mipLodBias: 0,
    skidmarks: 'high', skidmarkLifetime: 240, exposure: 100,
    virtualMirror: false,
    tripleScreenWidth: 60, tripleBezel: 1, tripleSideAngle: 45,
    tripleDistance: 60,
    skyboxReflection: 150, carReflections: true, mirrorFov: 60,
  },
  profile: { name: '', nationality: '', team: '' },
  general: {
    language: 'en', ignoreDisplayScaling: false, showDriverNames: true,
    // AC General > UI Modules (settings-deep SS6): ticked apps load next
    // session. Keys mirror apps.js APP_IDS.
    uiModules: {
      standings: true, relative: true, tyres: true, damage: true,
      pedals: true, session: true, gears: true, inputs: true, radar: true,
    },
  },
  // Minimap prefs (minimap.js applySettings shape: size is a multiplier
  // of its 180px base, opacity 0..1, rotationMode north|heading).
  minimap: { size: 1, opacity: 1, rotationMode: 'north', sectorColors: true },
  // input.js honours steerRate/steerSensitivity/steerExpo/gamepadDeadzone/
  // rumble under settings.input (see _optionAny).
  input: {
    method: 'keyboard', steerRate: 1, steerSensitivity: 1, steerExpo: 0.6,
    gamepadDeadzone: 0.12, rumble: 1, mouseSteering: false, mouseSpeed: 0.1,
    // Round-2 breadth Advanced rows (settingsScreen BREADTH_SPEC; recon
    // settings-deep.md SS3.4 wheel / SS3.5 gamepad / SS3.6 keyboard).
    // Defaults/ranges are exactly the UI spec so the breadth2 sidecar in
    // settingsScreen.js can be deleted: these now persist via saveSettings.
    // input.js already consumes triggerDeadzone/triggerSaturation/pedalRate;
    // FFB/deadzone/gamma rows have no consumer yet (no wheel FFB path).
    steerDeadzone: 0, throttleDeadzone: 0, brakeDeadzone: 0,
    triggerDeadzone: 0.05, triggerSaturation: 0.98, speedSensitivity: 0,
    steerFilter: 0, brakeGamma: 1, throttleGamma: 1, pedalRate: 1,
    oppositeLockSpeed: 2.5, steerReturnRate: 1.8, wheelRotation: 900,
    ffbGain: 100, ffbFilter: 0, ffbDamper: 100, ffbMinForce: 0,
    ffbKerb: 0, ffbRoad: 0, ffbSlip: 0, ffbAbs: 0,
    ffbInvert: false, ffbEnhancedUndersteer: false, ffbHalfRate: false,
    combineKeyboard: true, mousePedals: false,
  },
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
    // AC Main/Shifters/Secondary slots (settings-deep SS3.1-3.3). Persisted
    // and rebindable; input.js does not consume these yet.
    lookLeft: 'ArrowLeft',
    lookRight: 'ArrowRight',
    headlights: 'KeyL',
    horn: 'KeyH',
    gear1: 'Digit1', gear2: 'Digit2', gear3: 'Digit3', gear4: 'Digit4',
    gear5: 'Digit5', gear6: 'Digit6', gear7: 'Digit7', reverse: 'Digit0',
    pitLimiter: 'KeyP', kers: 'KeyK', drs: 'KeyJ',
    brakeBalanceFront: 'BracketLeft', brakeBalanceRear: 'BracketRight',
    turboUp: 'Equal', turboDown: 'Minus',
    absUp: 'Semicolon', absDown: 'Quote',
    tcUp: 'Comma', tcDown: 'Period',
    engineBrakeUp: 'Slash', engineBrakeDown: 'Backslash',
    mgukRecoveryUp: 'Numpad7', mgukRecoveryDown: 'Numpad4',
    mgukDeliveryUp: 'Numpad8', mgukDeliveryDown: 'Numpad5',
    mguhUp: 'Numpad9', mguhDown: 'Numpad6',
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
    aiAggressionVariation: 10,
    startRule: 'driveThrough',
    windKmh: 16,
    windDirDeg: 225,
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
  hotlap: 'timetrial',
  timeattack: 'timeattack', ta: 'timeattack',
  drift: 'drift', drifting: 'drift',
  drag: 'drag', dragrace: 'drag',
  quickrace: 'race',
  qualifying: 'quali', qualification: 'quali',
  weekend: 'quali', raceweekend: 'quali',
};

// Round-2 breadth input rows (settingsScreen Advanced panel). Ranges are
// the UI slider ranges; a future row is one line here + a default above.
const INPUT_BREADTH_NUMERIC = [
  ['steerDeadzone', 0, 0.5], ['throttleDeadzone', 0, 0.5],
  ['brakeDeadzone', 0, 0.5], ['triggerDeadzone', 0, 0.4],
  ['triggerSaturation', 0.5, 1], ['speedSensitivity', 0, 1],
  ['steerFilter', 0, 1], ['brakeGamma', 0.2, 3], ['throttleGamma', 0.2, 3],
  ['pedalRate', 0.5, 2], ['oppositeLockSpeed', 0.5, 5],
  ['steerReturnRate', 0.5, 4], ['wheelRotation', 180, 1080],
  ['ffbGain', 0, 150], ['ffbFilter', 0, 100], ['ffbDamper', 0, 100],
  ['ffbMinForce', 0, 100], ['ffbKerb', 0, 100], ['ffbRoad', 0, 100],
  ['ffbSlip', 0, 100], ['ffbAbs', 0, 100],
];
const INPUT_BREADTH_BOOLEAN = [
  'ffbInvert', 'ffbEnhancedUndersteer', 'ffbHalfRate',
  'combineKeyboard', 'mousePedals',
];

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

// ---------------------------------------------------------------------------
// Defensive merge for rows the schema does not know yet (round-2 T8-A5).
//
// audit-settings P2-9: validateSettings used to DROP unknown keys, so any
// UI row added without a schema field silently failed to persist (the
// round-2 breadth rows needed a localStorage sidecar for exactly this).
// Now unknown keys are preserved — but only JSON-safe, bounded data:
// primitives, short strings, small arrays/plain objects to depth 4, at
// most 128 unknown keys total, no __proto__/constructor/prototype, no
// functions/cycles. Known keys are always validated above and can never
// be overwritten by this pass. When a row graduates into the schema, its
// key becomes known and validation/clamping takes over automatically.
// ---------------------------------------------------------------------------
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const UNKNOWN_KEY_RE = /^[A-Za-z0-9_.-]{1,64}$/;
// Alias keys folded into canonical fields during validation; never stored.
const CONSUMED_ALIASES = new Set([
  'hud', 'minimapSize', 'minimapOpacity', 'minimapRotationMode',
]);

function sanitizeUnknown(v, depth, seen, budget) {
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'string') return v.slice(0, 512);
  if (depth >= 4 || seen.has(v)) return undefined;
  if (Array.isArray(v)) {
    seen.add(v);
    const arr = [];
    for (const item of v.slice(0, 64)) {
      const clean = sanitizeUnknown(item, depth + 1, seen, budget);
      if (clean !== undefined) arr.push(clean);
    }
    seen.delete(v);
    return arr;
  }
  if (isPlainObject(v)) {
    seen.add(v);
    const obj = {};
    for (const key of Object.keys(v)) {
      if (budget.keys <= 0) break;
      if (UNSAFE_KEYS.has(key) || !UNKNOWN_KEY_RE.test(key)) continue;
      budget.keys -= 1;
      const clean = sanitizeUnknown(v[key], depth + 1, seen, budget);
      if (clean !== undefined) obj[key] = clean;
    }
    seen.delete(v);
    return obj;
  }
  return undefined; // functions, symbols, bigint, undefined, class instances
}

function preserveUnknownKeys(out, input) {
  const budget = { keys: 128 };
  const seen = new Set();
  const take = (target, source, known) => {
    for (const key of Object.keys(source)) {
      if (budget.keys <= 0) return;
      if (UNSAFE_KEYS.has(key) || !UNKNOWN_KEY_RE.test(key)) continue;
      if (Object.prototype.hasOwnProperty.call(known, key)) continue;
      budget.keys -= 1;
      const clean = sanitizeUnknown(source[key], 0, seen, budget);
      if (clean !== undefined) target[key] = clean;
    }
  };
  // Top level (minus folded aliases).
  const topSource = { ...input };
  for (const alias of CONSUMED_ALIASES) delete topSource[alias];
  take(out, topSource, DEFAULT_SETTINGS);
  // Inside known nested objects.
  for (const nest of ['assists', 'video', 'profile', 'general', 'input', 'minimap', 'lastConfig']) {
    if (isPlainObject(input[nest])) take(out[nest], input[nest], DEFAULT_SETTINGS[nest]);
  }
  // Unknown binding actions: keep only a valid, still-unused key code so
  // the one-key-per-action invariant survives a future rebind row.
  if (isPlainObject(input.bindings)) {
    const used = new Set(Object.values(out.bindings));
    for (const action of Object.keys(input.bindings)) {
      if (budget.keys <= 0) break;
      if (Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS.bindings, action)) continue;
      if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(action)) continue;
      const code = bindingOr(input.bindings[action], null);
      if (code === null || used.has(code)) continue;
      budget.keys -= 1;
      used.add(code);
      out.bindings[action] = code;
    }
  }
}

/**
 * Validate an arbitrary value into a complete, clean settings object.
 * Deep-merges over DEFAULT_SETTINGS: partial nested objects (assists,
 * bindings, lastConfig) keep defaults for the fields they omit, every
 * known field is type-checked and clamped, and unknown keys are
 * preserved in bounded JSON-safe form (see preserveUnknownKeys) so a
 * UI row added ahead of its schema field still persists.
 * Never throws; non-object input yields a fresh copy of the defaults.
 */
export function validateSettings(input) {
  const out = cloneDefaults();
  try {
    if (!isPlainObject(input)) return out;
    const d = DEFAULT_SETTINGS;

    if (isPlainObject(input.assists)) {
      const a = input.assists;
      // Preset-only input ({preset:'gamer'} with no matrix rows) applies
      // the preset; when rows are present they win and `preset` is
      // re-derived below, so the stored id can never contradict the rows.
      const presetId = enumOr(a.preset, ASSIST_PRESET_IDS, null);
      const rowKeys = Object.keys(assistPresetValues('racer'));
      if (presetId && presetId !== 'custom'
        && !rowKeys.some((k) => Object.prototype.hasOwnProperty.call(a, k))) {
        applyAssistPreset(out.assists, presetId);
      }
      // Fallbacks are the (possibly preset-applied) current values, not
      // the raw defaults, so preset-only input is not overwritten below.
      const base = { ...out.assists };
      // Tri-state wins when present; legacy boolean-only saves (and
      // select.js's 4-field assists object) derive the mode from the bool.
      for (const [modeKey, boolKey] of [['absMode', 'abs'], ['tcMode', 'tc']]) {
        const mode = enumOr(a[modeKey], ASSIST_MODES, null);
        if (mode !== null) {
          out.assists[modeKey] = mode;
          out.assists[boolKey] = mode !== 'off';
        } else if (typeof a[boolKey] === 'boolean') {
          out.assists[boolKey] = a[boolKey];
          out.assists[modeKey] = a[boolKey] ? 'on' : 'off';
        }
      }
      out.assists.autoGear = boolOr(a.autoGear, base.autoGear);
      out.assists.autoClutch = boolOr(a.autoClutch, base.autoClutch);
      out.assists.autoBlip = boolOr(a.autoBlip, base.autoBlip);
      out.assists.idealLine = boolOr(a.idealLine, base.idealLine);
      out.assists.stability = clampNumber(a.stability, 0, 1, base.stability);
      out.assists.damage = clampNumber(a.damage, 0, 1, base.damage);
      out.assists.fuelConsumption = boolOr(a.fuelConsumption, base.fuelConsumption);
      out.assists.tyreWear = clampInt(a.tyreWear, 0, 3, base.tyreWear);
      out.assists.tyreBlankets = boolOr(a.tyreBlankets, base.tyreBlankets);
      out.assists.slipstream = clampInt(a.slipstream, 1, 5, base.slipstream);
      out.assists.penalties = boolOr(a.penalties, base.penalties);
      // CM-style multiplier rows (round-2 breadth; ranges = UI sliders).
      // Independent of the preset matrix: they never flip preset->Custom.
      out.assists.damageMultiplier = clampNumber(
        a.damageMultiplier, 0, 2, base.damageMultiplier);
      out.assists.fuelMultiplier = clampNumber(
        a.fuelMultiplier, 0, 3, base.fuelMultiplier);
      out.assists.tyreWearMultiplier = clampNumber(
        a.tyreWearMultiplier, 0, 3, base.tyreWearMultiplier);
      out.assists.preset = assistPresetFor(out.assists);
    }

    out.camera = enumOr(input.camera, CAMERA_MODES, d.camera);
    // Vertical FOV degrees (AC View tab): default 56, slider 10-120 step 1.
    out.fov = clampInt(input.fov, 10, 120, d.fov);
    out.volume = clampNumber(input.volume, 0, 1, d.volume);
    out.musicVolume = clampNumber(input.musicVolume, 0, 1, d.musicVolume);
    out.engineVolume = clampNumber(input.engineVolume, 0, 1, d.engineVolume);
    out.sfxVolume = clampNumber(input.sfxVolume, 0, 1, d.sfxVolume);
    out.ambientVolume = clampNumber(input.ambientVolume, 0, 1, d.ambientVolume);
    out.surfacesVolume = clampNumber(input.surfacesVolume, 0, 1, d.surfacesVolume);
    out.opponentsVolume = clampNumber(input.opponentsVolume, 0, 1, d.opponentsVolume);
    out.uiVolume = clampNumber(input.uiVolume, 0, 1, d.uiVolume);
    out.tyreSkidOnset = clampNumber(input.tyreSkidOnset, 50, 200, d.tyreSkidOnset);
    out.muted = boolOr(input.muted, d.muted);
    out.shadows = boolOr(input.shadows, d.shadows);
    // Photo mode: photoFov stays null when unset/invalid (fall back to
    // driving fov); ranges mirror photoMode.js clamps (FOV 15-110).
    out.photoFov = (input.photoFov === null || input.photoFov === undefined)
      ? null : clampNumber(input.photoFov, 15, 110, null);
    out.photoRoll = clampNumber(input.photoRoll, -60, 60, d.photoRoll);
    out.photoGrid = boolOr(input.photoGrid, d.photoGrid);
    out.photoLetterbox = boolOr(input.photoLetterbox, d.photoLetterbox);
    out.photoCaptureScale = input.photoCaptureScale === 2 ? 2 : 1;
    out.photoFlySpeed = clampNumber(input.photoFlySpeed, 1, 80, d.photoFlySpeed);
    out.photoWarmth = clampNumber(input.photoWarmth, -100, 100, d.photoWarmth);
    out.photoContrast = clampNumber(input.photoContrast, 50, 180, d.photoContrast);
    out.photoVignette = clampNumber(input.photoVignette, 0, 100, d.photoVignette);
    if (isPlainObject(input.video)) {
      const v = input.video; const dv = d.video; const ov = out.video;
      ov.resolution = enumOr(v.resolution,
        ['native', '1280x720', '1366x768', '1600x900', '1920x1080', '2560x1440', '3440x1440'],
        dv.resolution);
      ov.renderingMode = enumOr(v.renderingMode, ['single', 'triple', 'oculus', 'openvr'], dv.renderingMode);
      ov.fullscreen = boolOr(v.fullscreen, dv.fullscreen);
      ov.vsync = boolOr(v.vsync, dv.vsync);
      ov.framerateLimit = clampInt(v.framerateLimit, 0, 240, dv.framerateLimit);
      ov.anisotropic = [0, 2, 4, 8, 16].includes(v.anisotropic) ? v.anisotropic : dv.anisotropic;
      ov.msaa = [0, 2, 4, 8].includes(v.msaa) ? v.msaa : dv.msaa;
      ov.worldDetail = enumOr(v.worldDetail, ['minimum', 'low', 'medium', 'high', 'maximum'], dv.worldDetail);
      ov.shadowResolution = enumOr(v.shadowResolution, ['low', 'medium', 'high', 'ultra'], dv.shadowResolution);
      ov.smoke = enumOr(v.smoke, ['off', 'low', 'medium', 'high', 'maximum'], dv.smoke);
      ov.smokeInMirrors = boolOr(v.smokeInMirrors, dv.smokeInMirrors);
      ov.postProcessing = boolOr(v.postProcessing, dv.postProcessing);
      ov.effectPreset = enumOr(v.effectPreset, ['default', 'photographic', 'natural', 'sepia'], dv.effectPreset);
      ov.overallQuality = enumOr(v.overallQuality, ['low', 'medium', 'high', 'veryHigh', 'ultra'], dv.overallQuality);
      ov.glareQuality = enumOr(v.glareQuality, ['off', 'low', 'medium', 'high', 'veryHigh'], dv.glareQuality);
      ov.dofQuality = enumOr(v.dofQuality, ['off', 'low', 'medium', 'high', 'veryHigh'], dv.dofQuality);
      ov.saturation = clampNumber(v.saturation, 0, 200, dv.saturation);
      ov.motionBlur = clampNumber(v.motionBlur, 0, 1, dv.motionBlur);
      ov.crepuscularRays = boolOr(v.crepuscularRays, dv.crepuscularRays);
      ov.heatShimmering = boolOr(v.heatShimmering, dv.heatShimmering);
      ov.fxaa = boolOr(v.fxaa, dv.fxaa);
      ov.mirrorResolution = enumOr(v.mirrorResolution, ['128x512', '256x1024', '512x2048'], dv.mirrorResolution);
      ov.highQualityMirror = boolOr(v.highQualityMirror, dv.highQualityMirror);
      ov.reflectionResolution = [256, 512, 1024, 2048].includes(v.reflectionResolution)
        ? v.reflectionResolution : dv.reflectionResolution;
      ov.renderingFrequency = clampInt(v.renderingFrequency, 1, 6, dv.renderingFrequency);
      ov.renderingDistance = clampNumber(v.renderingDistance, 50, 2000, dv.renderingDistance);
      ov.glanceSpeed = clampNumber(v.glanceSpeed, 0, 1, dv.glanceSpeed);
      ov.gForceLateral = clampNumber(v.gForceLateral, 0, 3, dv.gForceLateral);
      ov.gForceVertical = clampNumber(v.gForceVertical, 0, 3, dv.gForceVertical);
      ov.gForceLongitudinal = clampNumber(v.gForceLongitudinal, 0, 3, dv.gForceLongitudinal);
      ov.cameraShake = clampNumber(v.cameraShake, 0, 3, dv.cameraShake);
      ov.appOverlapping = boolOr(v.appOverlapping, dv.appOverlapping);
      ov.timeGap = boolOr(v.timeGap, dv.timeGap);
      ov.lockHorizon = boolOr(v.lockHorizon, dv.lockHorizon);
      ov.hideArms = boolOr(v.hideArms, dv.hideArms);
      ov.lockVirtualWheel = boolOr(v.lockVirtualWheel, dv.lockVirtualWheel);
      ov.hideVirtualWheel = boolOr(v.hideVirtualWheel, dv.hideVirtualWheel);
      ov.virtualWheelLimit = clampNumber(v.virtualWheelLimit, 0, 900, dv.virtualWheelLimit);
      // Round-2 breadth fields (additive, see DEFAULT_SETTINGS note).
      ov.refreshRateHz = clampInt(v.refreshRateHz, 0, 360, dv.refreshRateHz);
      ov.fixResolutionAutomatically = boolOr(
        v.fixResolutionAutomatically, dv.fixResolutionAutomatically);
      ov.renderScale = clampNumber(v.renderScale, 50, 200, dv.renderScale);
      ov.shadows = boolOr(v.shadows, dv.shadows);
      ov.maxFrameLatency = clampInt(v.maxFrameLatency, 0, 3, dv.maxFrameLatency);
      ov.mipLodBias = clampNumber(v.mipLodBias, -2, 2, dv.mipLodBias);
      ov.skidmarks = enumOr(v.skidmarks,
        ['off', 'low', 'medium', 'high', 'maximum'], dv.skidmarks);
      ov.skidmarkLifetime = clampNumber(v.skidmarkLifetime, 30, 600, dv.skidmarkLifetime);
      ov.exposure = clampNumber(v.exposure, 50, 150, dv.exposure);
      ov.virtualMirror = boolOr(v.virtualMirror, dv.virtualMirror);
      ov.tripleScreenWidth = clampNumber(v.tripleScreenWidth, 30, 120, dv.tripleScreenWidth);
      ov.tripleBezel = clampNumber(v.tripleBezel, 0, 10, dv.tripleBezel);
      ov.tripleSideAngle = clampNumber(v.tripleSideAngle, 0, 90, dv.tripleSideAngle);
      ov.tripleDistance = clampNumber(v.tripleDistance, 30, 200, dv.tripleDistance);
      ov.skyboxReflection = clampNumber(v.skyboxReflection, 0, 200, dv.skyboxReflection);
      ov.carReflections = boolOr(v.carReflections, dv.carReflections);
      ov.mirrorFov = clampNumber(v.mirrorFov, 20, 120, dv.mirrorFov);
    }
    // shadows exists top-level (game.js) and as video.shadows (Options
    // row): keep them in sync, explicit top-level wins.
    if (typeof input.shadows === 'boolean') out.video.shadows = out.shadows;
    else if (isPlainObject(input.video) && typeof input.video.shadows === 'boolean') {
      out.shadows = input.video.shadows;
    }

    if (isPlainObject(input.profile)) {
      const str = (v) => (typeof v === 'string' ? v.trim().slice(0, 64) : '');
      out.profile.name = str(input.profile.name);
      out.profile.nationality = str(input.profile.nationality);
      out.profile.team = str(input.profile.team);
    }
    if (isPlainObject(input.general)) {
      out.general.language = enumOr(input.general.language, LANGUAGES, d.general.language);
      out.general.ignoreDisplayScaling = boolOr(
        input.general.ignoreDisplayScaling, d.general.ignoreDisplayScaling);
      out.general.showDriverNames = boolOr(
        input.general.showDriverNames, d.general.showDriverNames);
      if (isPlainObject(input.general.uiModules)) {
        for (const id of Object.keys(d.general.uiModules)) {
          out.general.uiModules[id] = boolOr(
            input.general.uiModules[id], d.general.uiModules[id]);
        }
        // Future app ids (not in defaults yet) persist if boolean.
        for (const id of Object.keys(input.general.uiModules)) {
          if (!(id in d.general.uiModules)
            && typeof input.general.uiModules[id] === 'boolean'
            && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id)) {
            out.general.uiModules[id] = input.general.uiModules[id];
          }
        }
      }
    }
    if (isPlainObject(input.minimap) || input.minimapSize !== undefined
      || input.minimapOpacity !== undefined || input.minimapRotationMode !== undefined) {
      // Nested minimap{...} canonical (size = multiplier of 180px base,
      // UI slider 0.5-1.5); flat minimap* aliases minimap.js accepts fold
      // in (a flat size > 3 is pixels) and are not persisted separately.
      const m = isPlainObject(input.minimap) ? input.minimap : {};
      const nestedSize = toFiniteNumber(m.size);
      const flatSize = toFiniteNumber(input.minimapSize);
      const rawSize = nestedSize ?? (flatSize === null ? null
        : flatSize > 3 ? flatSize / 180 : flatSize);
      out.minimap.size = rawSize === null ? d.minimap.size
        : Math.min(1.5, Math.max(0.5, rawSize));
      out.minimap.opacity = clampNumber(
        m.opacity ?? input.minimapOpacity, 0.2, 1, d.minimap.opacity);
      out.minimap.rotationMode = enumOr(
        m.rotationMode ?? m.mode ?? input.minimapRotationMode,
        ['north', 'heading'], d.minimap.rotationMode);
      out.minimap.sectorColors = boolOr(m.sectorColors, d.minimap.sectorColors);
    }
    if (isPlainObject(input.input)) {
      const i = input.input; const di = d.input;
      out.input.method = enumOr(i.method, INPUT_METHODS, di.method);
      out.input.steerRate = clampNumber(i.steerRate, 0.5, 1.8, di.steerRate);
      out.input.steerSensitivity = clampNumber(i.steerSensitivity, 0.2, 2, di.steerSensitivity);
      out.input.steerExpo = clampNumber(i.steerExpo, 0, 1, di.steerExpo);
      out.input.gamepadDeadzone = clampNumber(i.gamepadDeadzone, 0, 0.5, di.gamepadDeadzone);
      out.input.rumble = clampNumber(i.rumble, 0, 1, di.rumble);
      out.input.mouseSteering = boolOr(i.mouseSteering, di.mouseSteering);
      out.input.mouseSpeed = clampNumber(i.mouseSpeed, 0.01, 1, di.mouseSpeed);
      // Round-2 breadth Advanced rows: [key, min, max] = UI slider ranges
      // (settingsScreen BREADTH_SPEC). Defaults come from DEFAULT_SETTINGS.
      for (const [key, lo, hi] of INPUT_BREADTH_NUMERIC) {
        out.input[key] = clampNumber(i[key], lo, hi, di[key]);
      }
      for (const key of INPUT_BREADTH_BOOLEAN) {
        out.input[key] = boolOr(i[key], di[key]);
      }
    }
    // Quality default 'medium' (perf; high is opt-in). If quality is
    // absent/invalid but the World detail row was set, derive the tier
    // from it (settingsScreen QUALITY_BY_WORLD) instead of resetting.
    out.quality = enumOr(input.quality, QUALITY_LEVELS, null, QUALITY_ALIASES)
      ?? (isPlainObject(input.video)
        ? { minimum: 'low', low: 'low', medium: 'medium', high: 'high', maximum: 'ultra' }[out.video.worldDetail]
        : undefined)
      ?? d.quality;
    out.timeOfDay = enumOr(input.timeOfDay, TIMES_OF_DAY, d.timeOfDay);
    out.weather = enumOr(input.weather, WEATHERS, d.weather);
    out.units = enumOr(input.units, UNITS, d.units, UNITS_ALIASES);
    // hud.js honours `settings.hud !== false` as a second gate; fold that
    // alias into showHud (AND semantics) instead of persisting both.
    out.showHud = boolOr(input.showHud, d.showHud) && input.hud !== false;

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
      out.lastConfig.aiAggressionVariation = clampNumber(c.aiAggressionVariation, 0, 25, dc.aiAggressionVariation);
      out.lastConfig.startRule = enumOr(c.startRule, ['locked', 'driveThrough', 'time5', 'teleport'], dc.startRule);
      out.lastConfig.windKmh = clampNumber(c.windKmh, 0, 40, dc.windKmh);
      out.lastConfig.windDirDeg = clampNumber(c.windDirDeg, 0, 315, dc.windDirDeg);
      out.lastConfig.gridType = enumOr(c.gridType, ['sameCar', 'sameClass'], dc.gridType);
      out.lastConfig.penalties = c.penalties === false
        ? 'off' : enumOr(c.penalties, ['off', 'casual', 'strict'], dc.penalties);
      out.lastConfig.qualiMinutes = clampInt(c.qualiMinutes, 1, 60, dc.qualiMinutes);
      out.lastConfig.gripPreset = enumOr(c.gripPreset, GRIP_PRESETS, dc.gripPreset);
      out.lastConfig.ambientC = clampNumber(c.ambientC, 10, 36, dc.ambientC);
    }

    // Last: bounded preservation of keys the schema does not know yet.
    preserveUnknownKeys(out, input);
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
