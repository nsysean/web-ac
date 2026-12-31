// environment.js — sky, lighting, weather for WEB-AC (original, procedural).
//
// Fidelity model (recon/physics/weather-time-grip.md):
//   * AC vanilla: 7 static weather presets (heavyFog, lightFog, clear,
//     midClear, lightClouds, midClouds, heavyClouds), clock 08:00–18:00,
//     NO rain, NO night, and weather has ZERO grip effect — grip is the
//     separate track-surface preset (dusty 86% … optimum 100%, see
//     SURFACE_GRIP_PRESETS) that rubber-in raises +1% per lapGain laps.
//   * Extension (CSP Sol/Pure + ACC bar): dawn/dusk/night/midnight clock,
//     rain tiers with a wet-grip factor, headlights, floodlights, spray mist.
//   Legacy coarse enums keep working: weather 'overcast'|'cloudy'|'fog',
//   time 'dawn'|'noon'|'dusk'|'night' (plus 'morning'|'afternoon'|'sunset'|
//   'midnight'). Exact AC selection wins when supplied via opts, e.g.
//   env.set(cfg.timeOfDay, cfg.weather,
//           { timeClock: cfg.timeClock, weatherPreset: cfg.weatherPreset,
//             gripPreset: 'green', laps: 0, ambientC: 26 });
//
// API (CONTRACT / task B4-3, extended backwards-compatibly):
//   const env = new Environment(scene, { quality, startPos?, renderer?,
//                                        timeClock?, weatherPreset?,
//                                        gripPreset?, ambientC?, windMs? });
//   env.set(timeOrClock, weather, opts?); // clock: 8–18 (0–24 ext), '13:30'
//   env.setGripPreset('dusty'|'old'|'slow'|'green'|'fast'|'optimum', {laps?});
//   env.addLaps(n);              // total laps by all cars -> rubber-in
//   env.update(dt, focusPos, camera?);
//   env.dispose();
//   env.sun, env.hemi, env.ambient, env.group,
//   env.timeOfDay, env.clockHour, env.weather (coarse), env.weatherPreset,
//   env.gripFactor = surfaceGrip * wetGripFactor, env.surfaceGrip,
//   env.gripPercent, env.fogDensity, env.visibilityM, env.rainAmount,
//   env.isNight, env.headlightsNeeded, env.headlightFactor (0..1),
//   env.sunElevationDeg, env.ambientC, env.trackC, env.windMs, env.windDirDeg
//
// set() updates gameplay-facing values immediately; visuals lerp over ~2 s
// in update(). Car headlight meshes stay with the car/integrator — read
// headlightsNeeded/headlightFactor here for the on/off + strength decision.

import * as THREE from 'three';
import { getHDRI, ensureHDRI } from './assetLoader.js';

export const TIMES = ['dawn', 'morning', 'noon', 'afternoon', 'sunset', 'dusk', 'night', 'midnight'];
// AC vanilla preset ids (UI select.js spelling) + rain extension tiers.
export const WEATHERS = ['heavyFog', 'lightFog', 'clear', 'midClear', 'lightClouds',
  'midClouds', 'heavyClouds', 'lightRain', 'rain', 'heavyRain', 'storm'];
const WEATHER_ALIASES = { // legacy coarse enum / AC content folder names
  overcast: 'heavyClouds', cloudy: 'midClouds', fog: 'heavyFog',
  '1_heavy_fog': 'heavyFog', '2_light_fog': 'lightFog', '3_clear': 'clear',
  '4_mid_clear': 'midClear', '5_light_clouds': 'lightClouds',
  '6_mid_clouds': 'midClouds', '7_heavy_clouds': 'heavyClouds',
};
// Coarse legacy enum published as env.weather (env.weatherPreset is exact).
const COARSE_WEATHER = {
  heavyFog: 'fog', lightFog: 'fog', clear: 'clear', midClear: 'clear',
  lightClouds: 'overcast', midClouds: 'overcast', heavyClouds: 'overcast',
  lightRain: 'rain', rain: 'rain', heavyRain: 'rain', storm: 'rain',
};

// Track-surface grip presets, recon §2.4 current table (start% / ±random% /
// session-transfer% / total laps per +1%, cap 100%). Separate axis from
// weather: in vanilla AC "heavy fog, optimum grip" is legal.
export const SURFACE_GRIP_PRESETS = Object.freeze({
  dusty:   Object.freeze({ start: 86,  randomness: 1, transfer: 50,  lapGain: 30 }),
  old:     Object.freeze({ start: 89,  randomness: 3, transfer: 80,  lapGain: 50 }),
  slow:    Object.freeze({ start: 96,  randomness: 1, transfer: 80,  lapGain: 300 }),
  green:   Object.freeze({ start: 95,  randomness: 2, transfer: 90,  lapGain: 132 }),
  fast:    Object.freeze({ start: 98,  randomness: 2, transfer: 80,  lapGain: 700 }),
  optimum: Object.freeze({ start: 100, randomness: 0, transfer: 100, lapGain: 1 }),
});

// Sun/moon anchors. AC vanilla clock is 08:00–18:00 (30-min steps): 08:00
// interpolates dawn->morning (el ~22°, warm, long shadows), 18:00 sits
// sunset->dusk (el ~11°, still fully daylit). dawn/dusk/night/midnight are
// the Sol/Pure-style extension outside that window. Colours are sRGB hex.
// Round-5 tuning: stronger direct-sun / hemisphere contrast (lower flat
// ambient wash) so terrain ridges, FIA track lines and clearcoat cars pop;
// fog densities trimmed so the procedural sky + ridge horizon stay readable
// instead of fogging out to flat grey, while fog colour tracks the sky horizon.
// Round-6: dawn/sunset/dusk push warmer direct key vs cooler sky fill.
const TIME_PRESETS = {
  dawn: {
    hour: 6.5, az: 35, el: 9, sun: 0xffad5c, sunI: 2.72,
    top: 0x315590, horizon: 0xf7a45f, bottom: 0x473931,
    hemiSky: 0x7fa9e0, hemiGround: 0x5e4937, hemiI: 0.43,
    amb: 0xffd2a0, ambI: 0.11, fog: 0xdba077, fogBase: 0.0012,
    stars: 0.12, flood: 0.3, disc: 0xffc483, discScale: 150, shadowF: 0.94,
  },
  morning: { // 10:00 — AC late morning, sun climbing, shadows shortening
    hour: 10, az: 82, el: 40, sun: 0xffe9c8, sunI: 3.12,
    top: 0x2a69c6, horizon: 0xc9def2, bottom: 0x66755f,
    hemiSky: 0xb4d4f5, hemiGround: 0x6a7a5c, hemiI: 0.7,
    amb: 0xfff4e2, ambI: 0.12, fog: 0xc2d8ea, fogBase: 0.0007,
    stars: 0, flood: 0, disc: 0xfff2d4, discScale: 128, shadowF: 1,
  },
  noon: { // 13:00 — deep blue Rayleigh dome, hard short shadows (AC clear noon)
    hour: 13, az: 125, el: 62, sun: 0xfff2dd, sunI: 3.35,
    top: 0x2768cc, horizon: 0xc2dcf0, bottom: 0x6b7a66,
    hemiSky: 0xbcd8ff, hemiGround: 0x6f7f5e, hemiI: 0.76,
    amb: 0xffffff, ambI: 0.12, fog: 0xbcd3e6, fogBase: 0.00052,
    stars: 0, flood: 0, disc: 0xfff6e0, discScale: 120, shadowF: 1,
  },
  afternoon: { // 15:30 — warming, shadows lengthening across the track
    hour: 15.5, az: 162, el: 42, sun: 0xffe3b8, sunI: 3.08,
    top: 0x2d66bb, horizon: 0xcbdbeb, bottom: 0x655f52,
    hemiSky: 0xaecdf0, hemiGround: 0x6d6c55, hemiI: 0.72,
    amb: 0xffedd6, ambI: 0.12, fog: 0xc6d2de, fogBase: 0.00072,
    stars: 0, flood: 0, disc: 0xffedc8, discScale: 130, shadowF: 1,
  },
  sunset: { // 17:30 — golden hour inside/just past the AC window
    hour: 17.5, az: 192, el: 13, sun: 0xff9846, sunI: 2.86,
    top: 0x2f4f92, horizon: 0xfab066, bottom: 0x4a3a31,
    hemiSky: 0x7e9ede, hemiGround: 0x604a38, hemiI: 0.45,
    amb: 0xffcc98, ambI: 0.11, fog: 0xe2a672, fogBase: 0.001,
    stars: 0.04, flood: 0.15, disc: 0xffb066, discScale: 158, shadowF: 0.96,
  },
  dusk: {
    hour: 19.5, az: 208, el: 7, sun: 0xff7435, sunI: 2.3,
    top: 0x273872, horizon: 0xf5824a, bottom: 0x382d30,
    hemiSky: 0x7089cc, hemiGround: 0x4e3a32, hemiI: 0.4,
    amb: 0xffbe94, ambI: 0.095, fog: 0xca7958, fogBase: 0.0013,
    stars: 0.3, flood: 0.5, disc: 0xff9350, discScale: 165, shadowF: 0.9,
  },
  night: { // "sun" becomes dim blue moonlight from el 38°
    hour: 22, az: 252, el: 38, sun: 0x8fb4ff, sunI: 0.4,
    top: 0x050a1c, horizon: 0x16233f, bottom: 0x05070d,
    hemiSky: 0x2a3d66, hemiGround: 0x141a14, hemiI: 0.32,
    amb: 0x33415e, ambI: 0.18, fog: 0x0d1626, fogBase: 0.002,
    stars: 1, flood: 1, disc: 0xdfe9ff, discScale: 62, shadowF: 0.45,
  },
  midnight: {
    hour: 0, az: 278, el: 46, sun: 0x9db9f2, sunI: 0.34,
    top: 0x03061a, horizon: 0x101c33, bottom: 0x04060c,
    hemiSky: 0x24355a, hemiGround: 0x101410, hemiI: 0.28,
    amb: 0x2c3852, ambI: 0.17, fog: 0x0a1322, fogBase: 0.0022,
    stars: 1, flood: 1, disc: 0xe6efff, discScale: 56, shadowF: 0.4,
  },
};
// Clock interpolation anchors, extended past midnight so 00:00–06:30 wraps
// night -> midnight -> dawn with azimuth still increasing.
const CLOCK_ANCHORS = [
  TIME_PRESETS.dawn, TIME_PRESETS.morning, TIME_PRESETS.noon,
  TIME_PRESETS.afternoon, TIME_PRESETS.sunset, TIME_PRESETS.dusk,
  TIME_PRESETS.night,
  { ...TIME_PRESETS.midnight, hour: 24 },
  { ...TIME_PRESETS.dawn, hour: 30.5, az: TIME_PRESETS.dawn.az + 360 },
];

// Weather modifiers onto the time preset. Vanilla 7: sky/fog/light only,
// wetGrip 1 (zero grip effect). Rain tiers are the extension: wetGrip is
// the ACC-style scalar μ drop (greasy/damp ~.87, wet .75, flooded-ish .6);
// shadowI fades the sun shadow as cloud/fog flatten the light (AC heavy
// clouds / fog = soft, near-shadowless), floodAdd brings track lights up
// in daytime murk. fogAdd is FogExp2 density: visibility ≈ 1.98/density,
// so lightFog ≈ 500 m, heavyFog ≈ 175 m, clear noon ≈ 3 km.
const WEATHER_PRESETS = {
  clear:       { sunF: 1.0,  hemiF: 1.0,  fogAdd: 0,       cloud: 0.1,  cloudOp: 0.5,
                 cloudDark: 0,    rain: 0,    starF: 1, grey: 0,    wetGrip: 1,    shadowI: 1,    floodAdd: 0 },
  midClear:    { sunF: 0.93, hemiF: 0.98, fogAdd: 0.00025, cloud: 0.32, cloudOp: 0.62,
                 cloudDark: 0.05, rain: 0,    starF: 0.7, grey: 0.07, wetGrip: 1,  shadowI: 0.93, floodAdd: 0 },
  lightClouds: { sunF: 0.82, hemiF: 0.94, fogAdd: 0.0004, cloud: 0.55, cloudOp: 0.78,
                 cloudDark: 0.13, rain: 0,    starF: 0.25, grey: 0.18, wetGrip: 1,  shadowI: 0.8,  floodAdd: 0 },
  midClouds:   { sunF: 0.58, hemiF: 0.87, fogAdd: 0.00065, cloud: 0.8,  cloudOp: 0.88,
                 cloudDark: 0.25, rain: 0,    starF: 0, grey: 0.38, wetGrip: 1,    shadowI: 0.55, floodAdd: 0.05 },
  heavyClouds: { sunF: 0.38, hemiF: 0.78, fogAdd: 0.00095, cloud: 0.98, cloudOp: 0.95,
                 cloudDark: 0.34, rain: 0,    starF: 0, grey: 0.54, wetGrip: 1,    shadowI: 0.26, floodAdd: 0.12 },
  lightFog:    { sunF: 0.45, hemiF: 0.78, fogAdd: 0.0028, cloud: 0.55, cloudOp: 0.8,
                 cloudDark: 0.22, rain: 0,    starF: 0, grey: 0.62, wetGrip: 1,    shadowI: 0.3,  floodAdd: 0.2 },
  heavyFog:    { sunF: 0.2,  hemiF: 0.68, fogAdd: 0.0095, cloud: 0.7,  cloudOp: 0.85,
                 cloudDark: 0.3,  rain: 0,    starF: 0, grey: 0.8,  wetGrip: 1,    shadowI: 0.1,  floodAdd: 0.35 },
  lightRain:   { sunF: 0.42, hemiF: 0.72, fogAdd: 0.0015, cloud: 0.95, cloudOp: 0.94,
                 cloudDark: 0.42, rain: 0.45, starF: 0, grey: 0.6,  wetGrip: 0.87, shadowI: 0.3,  floodAdd: 0.2 },
  rain:        { sunF: 0.22, hemiF: 0.58, fogAdd: 0.003, cloud: 1.0,  cloudOp: 0.96,
                 cloudDark: 0.55, rain: 1,    starF: 0, grey: 0.72, wetGrip: 0.75, shadowI: 0.16, floodAdd: 0.35 },
  heavyRain:   { sunF: 0.15, hemiF: 0.5,  fogAdd: 0.0048, cloud: 1.0,  cloudOp: 0.98,
                 cloudDark: 0.65, rain: 1,    starF: 0, grey: 0.8,  wetGrip: 0.66, shadowI: 0.08, floodAdd: 0.5 },
  storm:       { sunF: 0.1,  hemiF: 0.44, fogAdd: 0.0065, cloud: 1.0,  cloudOp: 1.0,
                 cloudDark: 0.75, rain: 1,    starF: 0, grey: 0.86, wetGrip: 0.6,  shadowI: 0.04, floodAdd: 0.65 },
};

const QUALITY = {
  // Sky/cloud counts are near-free (points / 80-tri puffs / 2-tri shadow
  // quads), so even low gets a real cloud layer, stars and fake cloud
  // shadows — low has no shadow map, so the fake shadows matter most there.
  high:   { shadow: 2048, rain: 1500, rainStreaks: 480, stars: 1400, clouds: 160, cloudShadows: 32, shadowExtent: 65 }, // perf: 4K shadow map was a frame killer
  medium: { shadow: 1024, rain: 900,  rainStreaks: 280, stars: 850,  clouds: 110, cloudShadows: 24, shadowExtent: 58 },
  low:    { shadow: 0,    rain: 400,  rainStreaks: 120, stars: 450,  clouds: 70,  cloudShadows: 16, shadowExtent: 0 },
};

// Rain-tier wetness (0..1) driving the instanced 3D rain streaks: dry presets
// are 0, rain tiers ascend lightRain < rain < heavyRain < storm.
const RAIN_WETNESS = {
  lightRain: 0.4, rain: 0.65, heavyRain: 0.85, storm: 1.0,
};

// Instanced rain streak box extents relative to _focus (world-metre offsets,
// so it tracks focus.y identically at Spa ~54 m and Bathurst ~174 m).
const STREAK_HALF_XZ = 24;
const STREAK_BOTTOM = -1.5;
const STREAK_HEIGHT = 22;

// Weather presets that read as full cloud cover / murk for the HDRI pick.
const OVERCAST_WEATHERS = new Set(['midClouds', 'heavyClouds', 'lightFog', 'heavyFog',
  'lightRain', 'rain', 'heavyRain', 'storm']);
// Background look per HDRI (intensity base, blurriness base).
const BG_LOOK = {
  day:      { i: 0.88, blur: 0.0 },
  sunset:   { i: 0.85, blur: 0.06 },
  night:    { i: 0.62, blur: 0.04 },
  overcast: { i: 0.78, blur: 0.26 },
};

const NUM_KEYS = ['sunI', 'hemiI', 'ambI', 'fogDensity', 'stars', 'flood',
  'cloud', 'cloudOp', 'rain', 'wetness', 'discScale', 'discOp', 'envI', 'shadowI',
  'mist', 'bgI', 'bgBlur'];
const COL_KEYS = ['sun', 'top', 'horizon', 'bottom', 'hemiSky', 'hemiGround',
  'amb', 'fog', 'disc', 'cloudCol'];

const WHITE = new THREE.Color(0xffffff);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Deterministic RNG so cloud/star/rain layouts are stable run to run.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Accepts Vector3-like, {x,z} (vehicle state) or null; writes into out.
function readPos(p, out) {
  if (!p) return false;
  const x = p.x, z = p.z;
  if (!isNum(x) || !isNum(z)) return false;
  out.set(x, isNum(p.y) ? p.y : 0, z);
  return true;
}

function parseQuality(q) {
  if (q === 2 || q === 'ultra') return 'high';
  if (q === 1 || q === 'med') return 'medium';
  if (q === 0) return 'low';
  return QUALITY[q] ? q : 'high';
}

// Exact AC preset id from any accepted spelling, or null.
function resolveWeather(w) {
  if (typeof w !== 'string') return null;
  if (WEATHER_PRESETS[w]) return w;
  return WEATHER_ALIASES[w] || null;
}

// Clock hour 0–24 from a number (13.5) or 'HH:MM' string, or null.
function parseClock(v) {
  if (isNum(v)) return ((v % 24) + 24) % 24;
  if (typeof v === 'string') {
    const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(v.trim());
    if (m) return (Number(m[1]) + Number(m[2] || 0) / 60) % 24;
  }
  return null;
}

function labelForClock(h) {
  if (h < 5.5 || h >= 21) return h < 2.5 || h >= 23 ? 'midnight' : 'night';
  if (h < 8.5) return 'dawn';
  if (h < 11.5) return 'morning';
  if (h < 14.5) return 'noon';
  if (h < 16.75) return 'afternoon';
  if (h < 18.5) return 'sunset';
  return 'dusk';
}

const TIME_NUM_KEYS = ['az', 'el', 'sunI', 'hemiI', 'ambI', 'fogBase',
  'stars', 'flood', 'discScale', 'shadowF'];
const TIME_COL_KEYS = ['sun', 'top', 'horizon', 'bottom', 'hemiSky',
  'hemiGround', 'amb', 'fog', 'disc'];

// Interpolated time preset for a clock hour (AC 08–18 + night extension).
function timePresetAtClock(hour) {
  const h = hour < TIME_PRESETS.dawn.hour ? hour + 24 : hour;
  let a = CLOCK_ANCHORS[0], b = CLOCK_ANCHORS[CLOCK_ANCHORS.length - 1];
  for (let i = 0; i < CLOCK_ANCHORS.length - 1; i++) {
    if (h >= CLOCK_ANCHORS[i].hour && h <= CLOCK_ANCHORS[i + 1].hour) {
      a = CLOCK_ANCHORS[i]; b = CLOCK_ANCHORS[i + 1]; break;
    }
  }
  const f = b.hour > a.hour ? clamp((h - a.hour) / (b.hour - a.hour), 0, 1) : 0;
  const out = { hour };
  for (const k of TIME_NUM_KEYS) out[k] = a[k] + (b[k] - a[k]) * f;
  for (const k of TIME_COL_KEYS) {
    out[k] = new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), f).getHex();
  }
  return out;
}

// Grip % for a surface preset after `laps` total laps (all cars), with an
// optional deterministic randomness roll in [-1, 1] × ±randomness%.
function gripPercentFor(preset, laps, roll = 0) {
  const g = SURFACE_GRIP_PRESETS[preset] || SURFACE_GRIP_PRESETS.optimum;
  const start = g.start + clamp(roll, -1, 1) * g.randomness;
  return clamp(start + Math.floor(Math.max(0, laps || 0) / g.lapGain), 50, 100);
}

// Soft radial disc texture without needing a DOM canvas (node-safe).
function discTexture() {
  const s = 128, data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x / (s - 1)) * 2 - 1, dy = (y / (s - 1)) * 2 - 1;
    const d = Math.sqrt(dx * dx + dy * dy);
    // Small core + tight halo: the old 0.34 core at discScale 120-165 m /
    // 820 m read as a big grey disc washing out the pre-HDRI sky. The crisp
    // sun disc itself now lives in the sky shader; this sprite is halo only
    // (and doubles as the soft alpha for mist + fake cloud shadows).
    const core = clamp((0.16 - d) / 0.05, 0, 1);
    const halo = Math.pow(clamp(1 - d, 0, 1), 3.2) * 0.42; // glow falloff
    const a = clamp(core + halo, 0, 1);
    const i = (y * s + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(a * 255);
  }
  const tex = new THREE.DataTexture(data, s, s);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Build an equirectangular canvas of the current sky/weather/sun for IBL.
// Returns a CanvasTexture, or null when there is no DOM (node tests).
function buildEnvTexture(c) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const W = 512, H = 256;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    if (!g) return null;
    // THREE.Color components are linear working space; canvases are sRGB.
    const enc = (v) => {
      v = clamp(v, 0, 1);
      return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    };
    const css = (col, a = 1) => {
      const r = Math.round(enc(col.r) * 255);
      const gr = Math.round(enc(col.g) * 255);
      const b = Math.round(enc(col.b) * 255);
      return `rgba(${r},${gr},${b},${a})`;
    };

    // Vertical gradient: zenith -> Rayleigh mid-sky -> uplit horizon -> nadir.
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, css(c.top));
    grad.addColorStop(0.16, css(c.top.clone().lerp(c.horizon, 0.14)));
    grad.addColorStop(0.32, css(c.top.clone().lerp(c.horizon, 0.46)));
    grad.addColorStop(0.43, css(c.horizon.clone().lerp(c.top, 0.12).multiplyScalar(1.06)));
    grad.addColorStop(0.475, css(c.horizon.clone().multiplyScalar(1.26)));
    grad.addColorStop(0.505, css(c.horizon));
    grad.addColorStop(0.545, css(c.bottom));
    grad.addColorStop(1, css(c.bottom.clone().multiplyScalar(0.55)));
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    const rng = mulberry32(0x9e3779b9);
    // High-altitude cirrus veil: long thin streaks with low alpha so even clear
    // presets get subtle ice-cloud structure in reflections.
    const wispN = 18;
    for (let i = 0; i < wispN; i++) {
      const x = rng() * W;
      const y = (0.07 + rng() * 0.30) * H;
      const rx = 34 + rng() * 96, ry = 1.6 + rng() * 4.2;
      const alpha = (0.045 + rng() * 0.075) * (0.55 + 0.45 * c.cloudOp);
      g.save();
      g.translate(x, y);
      g.rotate((rng() - 0.5) * 0.18);
      g.scale(1, ry / rx);
      const wg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      wg.addColorStop(0, css(c.cloudCol.clone().lerp(c.sun, 0.24 + 0.28 * c.discOp), alpha));
      wg.addColorStop(1, css(c.cloudCol, 0));
      g.fillStyle = wg;
      g.beginPath();
      g.arc(0, 0, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // Soft cloud / haze bands in the upper hemisphere for reflections.
    const cloudN = Math.round(14 + c.cloud * 54);
    for (let i = 0; i < cloudN; i++) {
      const x = rng() * W;
      const y = (0.08 + rng() * 0.34) * H;
      const rx = 22 + rng() * 78;
      const ry = 4 + rng() * 11;
      const alpha = (0.08 + rng() * 0.18) * (0.35 + c.cloudOp * 0.65);
      g.save();
      g.translate(x, y);
      g.scale(1, ry / rx);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, css(c.cloudCol, alpha));
      rg.addColorStop(1, css(c.cloudCol, 0));
      g.fillStyle = rg;
      g.beginPath();
      g.arc(0, 0, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // Sun / moon glow near its actual direction so glossy paint catches it.
    const sd = c.sunDir;
    const u = Math.atan2(sd.z, sd.x) / (Math.PI * 2) + 0.5;
    const yc = (0.5 - Math.asin(clamp(sd.y, -1, 1)) / Math.PI) * H;
    const sx = u * W;
    g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(sx, yc, 0, sx, yc, 96);
    glow.addColorStop(0, css(c.sun, 0.55 * c.discOp + 0.12));
    glow.addColorStop(0.35, css(c.sun, 0.18 * c.discOp + 0.04));
    glow.addColorStop(1, css(c.sun, 0));
    g.fillStyle = glow;
    g.fillRect(sx - 96, yc - 96, 192, 192);
    // Tighter warm Mie corona ring so glossy paint catches the sun direction.
    const corona = g.createRadialGradient(sx, yc, 0, sx, yc, 42);
    corona.addColorStop(0, css(c.sun, 0.5 * c.discOp + 0.04));
    corona.addColorStop(0.45, css(c.sun, 0.2 * c.discOp + 0.02));
    corona.addColorStop(1, css(c.sun, 0));
    g.fillStyle = corona;
    g.fillRect(sx - 42, yc - 42, 84, 84);
    const core = g.createRadialGradient(sx, yc, 0, sx, yc, 15);
    core.addColorStop(0, css(new THREE.Color(0xffffff), 0.95 * c.discOp));
    core.addColorStop(0.45, css(c.sun, 0.75 * c.discOp));
    core.addColorStop(1, css(c.sun, 0));
    g.fillStyle = core;
    g.fillRect(sx - 16, yc - 16, 32, 32);
    g.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(cv);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  } catch {
    return null;
  }
}

export class Environment {
  constructor(scene, opts = {}) {
    if (!scene || typeof scene.add !== 'function') {
      throw new TypeError('Environment: a THREE.Scene is required');
    }
    if (typeof opts === 'string') opts = { quality: opts };
    opts = opts || {};
    this.scene = scene;
    this.quality = parseQuality(opts.quality);
    const q = QUALITY[this.quality];
    this._q = q;
    this._renderer = opts.renderer || null;
    this._pmrem = null;
    this._envRT = null;
    this._envTex = null;
    this._envCache = new Map();   // HDRI name -> PMREM RenderTarget
    this._envKey = null;          // selected HDRI key ('day'|'sunset'|'night'|'overcast')
    this._envIsHDRI = false;
    this._hdriTex = null;         // shared, owned by assetLoader — never dispose
    this._disposed = false;
    this._time = 0;
    this._focus = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
    this._hasCam = false;
    this.timeOfDay = 'noon';
    this.clockHour = TIME_PRESETS.noon.hour;
    this._timePreset = TIME_PRESETS.noon;
    this.weatherPreset = 'clear';
    this.weather = 'clear';
    // Grip axis (separate from weather, recon §2.4) + session conditions.
    this.gripPreset = 'optimum';
    this._gripLaps = 0;
    this._gripRoll = 0;
    this.ambientC = 26;          // AC FAQ/server default
    this._roadOffsetC = null;    // null = derive from sun/cloud/wetness
    this.windMs = 6;             // AC server slot default range 3–15
    this.windDirDeg = 225;
    this._select(opts.timeOfDay, opts.weather, opts);

    if (opts.renderer && opts.renderer.shadowMap) {
      opts.renderer.shadowMap.enabled = q.shadow > 0;
      opts.renderer.shadowMap.type = THREE.PCFShadowMap;
    }

    this.group = new THREE.Group();
    this.group.name = 'environment';
    scene.add(this.group);

    // ---- lights -----------------------------------------------------------
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.name = 'sun';
    if (q.shadow > 0) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(q.shadow, q.shadow);
      const c = this.sun.shadow.camera, e = q.shadowExtent;
      c.left = -e; c.right = e; c.top = e; c.bottom = -e;
      c.near = 10; c.far = 320;
      c.updateProjectionMatrix();
      this.sun.shadow.bias = -0.00025;
      this.sun.shadow.normalBias = 0.02;
      this.sun.shadow.radius = 2.5;
    }
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xbcd8ff, 0x6f7f5e, 0.85);
    this.hemi.name = 'hemi';
    scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0xffffff, 0.15);
    scene.add(this.ambient);

    // Floodlights around the start/pit area — only lit at dusk/night.
    const start = new THREE.Vector3();
    readPos(opts.startPos || opts.start || opts.pitBox, start);
    this._floods = [];
    for (const [ox, oz] of [[-28, -14], [28, -14], [-28, 22], [28, 22]]) {
      const p = new THREE.PointLight(0xffe6c4, 0, 110, 1.8);
      p.position.set(start.x + ox, start.y + 18, start.z + oz);
      this.group.add(p);
      this._floods.push(p);
    }

    // ---- fog + background ---------------------------------------------------
    this._bg = new THREE.Color(0xbcd9ef);
    scene.background = this._bg;
    scene.fog = new THREE.FogExp2(0xbcd3e6, 0.0007);

    // ---- sky dome: procedural gradient + sun disc + cloud layer -----------
    // This is what the player sees from race start until the lazy HDRI
    // (5-7 MB) lands, and permanently when offline/headless — so it has to
    // stand on its own: saturated 3-stop gradient, crisp shader sun/moon
    // disc (not the old grey sprite blob), fbm cloud deck with sun-forward
    // scattering, horizon haze band. When the HDRI arrives the dome fades
    // out over ~1.2 s (uOpacity) instead of popping.
    this._hdriFade = 0; // 0 = procedural dome, 1 = HDRI background
    this._skyUniforms = {
      uTop: { value: new THREE.Color(0x2f6fd0) },
      uHorizon: { value: new THREE.Color(0xbcd9ef) },
      uBottom: { value: new THREE.Color(0x6b7a66) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color(0xfff2dd) },
      uCloudCol: { value: new THREE.Color(0xffffff) },
      uGlow: { value: 0.5 },      // sun disc/halo strength (cloud-occluded)
      uCloudAmt: { value: 0.1 },  // 0..1 coverage from weather preset
      uCloudOp: { value: 0.5 },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this._skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      transparent: true,
      fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vDir;
        uniform vec3 uTop, uHorizon, uBottom, uSunCol, uCloudCol;
        uniform vec3 uSunDir;
        uniform float uGlow, uCloudAmt, uCloudOp, uTime, uOpacity;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.52 * vnoise(p);
          v += 0.28 * vnoise(p * 2.13 + 17.3);
          v += 0.14 * vnoise(p * 4.41 + 41.7);
          v += 0.06 * vnoise(p * 8.7 + 73.1);
          return v;
        }
        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, -1.0, 1.0);
          float hUp = max(h, 0.0);
          vec3 sunDir = normalize(uSunDir);
          float mu = clamp(dot(dir, sunDir), -1.0, 1.0);
          float s = max(mu, 0.0);
          // Day factor from linear-space zenith luminance (0 at night, ~1 day).
          float day = clamp(dot(uTop, vec3(1.2, 1.6, 1.1)), 0.0, 1.0);

          // --- Rayleigh / Mie dome anchored to the time-of-day palette ------
          // Rayleigh-like air-mass gradient: saturated blue overhead, luminous
          // cyan/white band near the horizon, never a flat grey wash.
          vec3 mid = mix(uTop, uHorizon, 0.42);
          vec3 sky = mix(uHorizon, mid, smoothstep(0.0, 0.20, hUp));
          sky = mix(sky, uTop, smoothstep(0.08, 0.66, hUp));
          // Spectral lift: cool overhead, warm gold near the horizon toward
          // the sun azimuth; plus a faint ozone/blue-scatter zenith lift.
          sky *= mix(vec3(0.94, 1.0, 1.08), vec3(1.05, 1.0, 0.94), 1.0 - smoothstep(0.0, 0.42, hUp));
          sky += vec3(0.010, 0.024, 0.060) * smoothstep(0.28, 0.9, hUp) * day;
          vec2 dXZ = length(dir.xz) > 1e-4 ? normalize(dir.xz) : vec2(1.0, 0.0);
          vec2 sXZ = length(sunDir.xz) > 1e-4 ? normalize(sunDir.xz) : vec2(1.0, 0.0);
          float az = max(dot(dXZ, sXZ), 0.0);
          float horizonWarm = pow(az, 4.0) * exp(-hUp * 6.0) * uGlow;
          sky += mix(uSunCol, vec3(1.0, 0.55, 0.24), 0.45) * horizonWarm * 0.16;
          // Below horizon: smooth fall into the ground/haze hemisphere.
          vec3 belowCol = mix(uHorizon, uBottom, pow(clamp(-h, 0.0, 1.0), 0.55));
          vec3 col = h >= 0.0 ? sky : belowCol;
          // Ultra-thin horizon haze band the terrain ridges dissolve into.
          col = mix(col, uHorizon, exp(-abs(h) * 20.0) * 0.30);

          // --- Mie solar aureole / corona (warm, low-sun biased) ------------
          float horizonWarmth = 1.0 - clamp(sunDir.y, 0.0, 1.0);
          vec3 aureole = mix(vec3(1.0, 0.93, 0.82), vec3(1.0, 0.56, 0.26),
                             clamp(horizonWarmth * 0.9, 0.0, 0.85));
          float mieWide = pow(s, 5.0) * 0.13 + pow(s, 26.0) * 0.22;
          float mieTight = pow(s, 160.0) * 0.50 + pow(s, 820.0) * 1.0;
          col += aureole * (mieWide + mieTight) * uGlow;

          // --- high-altitude cirrus wisps: faint streaked veil, always a touch -
          if (h > 0.01) {
            vec2 wp = dir.xz / (h + 0.38);
            float w1 = fbm(vec2(wp.x * 0.72 + uTime * 0.0022, wp.y * 2.35 + 5.3));
            float w2 = fbm(vec2(wp.x * 1.95 - uTime * 0.0014, wp.y * 4.1 + 19.7));
            float wispMask = smoothstep(0.54, 0.88, mix(w1, w2, 0.38));
            float wispFade = smoothstep(0.02, 0.24, h) * (1.0 - smoothstep(0.70, 0.98, h) * 0.42);
            float wispAmt = (0.085 + 0.16 * clamp(uCloudAmt, 0.0, 1.0)) * (1.0 - 0.28 * uCloudOp);
            vec3 wispCol = mix(uCloudCol, uSunCol, 0.22 + 0.30 * pow(s, 2.0));
            col = mix(col, wispCol, clamp(wispMask * wispFade * wispAmt, 0.0, 0.55));
          }

          // --- weather cloud deck: layered fbm, lit faces, darker bases, silver
          // lining toward the sun, drifting slowly with uTime. ------------------
          if (h > -0.02 && uCloudAmt > 0.01) {
            vec2 cp = dir.xz / (abs(h) + 0.22);
            vec2 drift = vec2(uTime * 0.004, uTime * 0.0016);
            float n = fbm(cp * 1.32 + drift);
            float n2 = fbm(cp * 2.7 + drift * 1.35 + vec2(7.1, 3.3));
            float shape = n * 0.78 + n2 * 0.22;
            float edge = 1.0 - uCloudAmt * 0.92;
            float cover = smoothstep(edge, edge + 0.30, shape);
            float fade = smoothstep(-0.02, 0.13, h);
            // Cheap directional lighting: sample slightly toward the sun.
            float lit = fbm((cp + sXZ * 0.16) * 1.32 + drift);
            float litBlend = clamp((lit - n) * 2.6 + 0.5, 0.0, 1.0);
            vec3 cloudLit = uCloudCol * (0.88 + 0.62 * pow(s, 2.5));
            vec3 cloudShade = uCloudCol * 0.62 + uHorizon * 0.16;
            vec3 cloudTone = mix(cloudShade, cloudLit, clamp(litBlend * 0.72 + shape * 0.42 - 0.06, 0.0, 1.0));
            cloudTone += uSunCol * pow(s, 10.0) * (1.0 - cover) * 0.5 * uGlow;
            col = mix(col, cloudTone, cover * fade * uCloudOp * 0.9);
          }

          // Sun/moon: crisp disc (~1.1 deg radius, game-exaggerated) over the
          // Mie aureole; uGlow carries cloud occlusion so overcast never blows out.
          float disc = smoothstep(0.99972, 0.99988, s);
          col += uSunCol * disc * 1.55 * uGlow;
          gl_FragColor = vec4(col, uOpacity);
          #include <colorspace_fragment>
        }`,
    });
    this._sky = new THREE.Mesh(new THREE.SphereGeometry(880, 32, 16), skyMat);
    this._sky.frustumCulled = false;
    this._sky.renderOrder = -10;
    this.group.add(this._sky);

    // ---- sun / moon disc sprite ---------------------------------------------
    this._discMat = new THREE.SpriteMaterial({
      map: discTexture(), transparent: true, depthWrite: false,
      fog: false, blending: THREE.AdditiveBlending, opacity: 1,
    });
    this._disc = new THREE.Sprite(this._discMat);
    this._disc.frustumCulled = false;
    this._disc.renderOrder = -9;
    this.group.add(this._disc);

    // ---- stars: per-star size/phase shader points + Milky-Way band ---------
    // Visible at dusk/night/midnight over BOTH the procedural dome and the
    // night HDRI (opacity from the time/weather presets: cloud/fog kill
    // them). ~35% cluster along a tilted great-circle band; sizes follow a
    // bright-few/dim-many distribution; each star twinkles on its own phase.
    const rng = mulberry32(0x5eed);
    const starPos = new Float32Array(q.stars * 3);
    const starCol = new Float32Array(q.stars * 3);
    const starSize = new Float32Array(q.stars);
    const starPhase = new Float32Array(q.stars);
    const tint = new THREE.Color();
    const bandN = new THREE.Vector3(0.45, 0.62, -0.64).normalize(); // band plane normal
    const sv = new THREE.Vector3();
    for (let i = 0; i < q.stars; i++) {
      // Upper hemisphere, biased away from the horizon haze.
      const az = rng() * Math.PI * 2;
      const y = 0.05 + Math.pow(rng(), 0.7) * 0.95;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      sv.set(Math.cos(az) * r, y, Math.sin(az) * r);
      if (rng() < 0.35) { // pull toward the Milky-Way band plane
        sv.addScaledVector(bandN, -sv.dot(bandN) * (0.72 + rng() * 0.2));
        if (sv.y < 0.04) sv.y = 0.04 + rng() * 0.1;
        sv.normalize();
      }
      starPos.set([sv.x * 845, sv.y * 845, sv.z * 845], i * 3);
      // Warm/cool mix, mostly near-white.
      tint.setHSL(rng() < 0.25 ? 0.09 : 0.6 + rng() * 0.08,
        rng() * 0.45, 0.7 + rng() * 0.3);
      starCol.set([tint.r, tint.g, tint.b], i * 3);
      starSize[i] = 1.1 + Math.pow(rng(), 3.2) * 2.6; // px at 1x pixel ratio
      starPhase[i] = rng() * Math.PI * 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
    this._starUniforms = {
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    };
    this._starMat = new THREE.ShaderMaterial({
      uniforms: this._starUniforms,
      transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aPhase;
        varying vec3 vCol;
        varying float vFade;
        uniform float uTime, uPixelRatio;
        void main() {
          vCol = color;
          vFade = smoothstep(0.03, 0.22, normalize(position).y);
          float tw = 0.82 + 0.18 * sin(uTime * (1.4 + fract(aPhase) * 1.8) + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * tw * uPixelRatio;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vCol;
        varying float vFade;
        uniform float uOpacity;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.15, 1.0, d)) * uOpacity * vFade;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vCol, a);
          #include <colorspace_fragment>
        }`,
      vertexColors: true,
    });
    this._stars = new THREE.Points(starGeo, this._starMat);
    this._stars.frustumCulled = false;
    this._stars.renderOrder = -9;
    this._stars.visible = false;
    this.group.add(this._stars);

    // ---- clouds: instanced flattened puffs in clusters -----------------------
    this._cloudData = [];
    {
      let made = 0;
      while (made < q.clouds) {
        const cx = (rng() * 2 - 1) * 640, cz = (rng() * 2 - 1) * 640;
        const cy = 120 + rng() * 70, puffs = 3 + Math.floor(rng() * 3);
        for (let p = 0; p < puffs && made < q.clouds; p++, made++) {
          this._cloudData.push({
            x: cx + (rng() * 2 - 1) * 34, y: cy + (rng() * 2 - 1) * 5,
            z: cz + (rng() * 2 - 1) * 20,
            sx: 30 + rng() * 42, sy: 5.5 + rng() * 5, sz: 17 + rng() * 20,
            rot: rng() * Math.PI,
          });
        }
      }
    }
    // Lambert (sun-shaded tops, darker bellies) + faint emissive lift so
    // puffs read white, not flat grey, over both dome and HDRI. Per-instance
    // tint breaks up the uniform-blob look.
    this._cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, transparent: true, opacity: 0.55,
      depthWrite: false, emissive: 0x2a3038,
    });
    this._clouds = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1), this._cloudMat, q.clouds);
    this._clouds.frustumCulled = false;
    this._clouds.renderOrder = -8;
    {
      const cTint = new THREE.Color();
      for (let i = 0; i < q.clouds; i++) {
        const v = 0.86 + rng() * 0.14;
        cTint.setRGB(v, v * (0.985 + rng() * 0.015), v * (0.96 + rng() * 0.03));
        this._clouds.setColorAt(i, cTint);
      }
      if (this._clouds.instanceColor) this._clouds.instanceColor.needsUpdate = true;
    }
    this._cloudDrift = 0;
    this.group.add(this._clouds);

    // ---- fake cloud shadows: soft dark quads drifting over the ground ----
    // 2 tris each, radial-alpha texture, offset from their cloud along the
    // sun direction (capped), same wind drift/wrap as the puffs. This is
    // the moving light/dark patchwork AC/CSP shows under broken cloud —
    // and on low (no shadow map) it is the only cloud-ground cue. Opacity
    // scales with coverage x shadow strength, so heavy overcast = broad
    // faint murk, light clouds = distinct moving patches, night = off.
    this._cloudShadowMat = new THREE.MeshBasicMaterial({
      map: this._discMat.map, color: 0x0a1018, transparent: true,
      opacity: 0, depthWrite: false, fog: false,
    });
    this._cloudShadows = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(2, 2), this._cloudShadowMat, q.cloudShadows);
    this._cloudShadows.frustumCulled = false;
    this._cloudShadows.renderOrder = 2; // over opaque ground, under HUD/fx
    this._cloudShadows.visible = false;
    this.group.add(this._cloudShadows);

    // ---- rain: slanted line streaks in a box around the camera ---------------
    this._rainMax = q.rain;
    this._rainDrops = new Float32Array(this._rainMax * 4); // x,y,z,speed
    for (let i = 0; i < this._rainMax; i++) {
      this._rainDrops.set([(rng() * 2 - 1) * 32, rng() * 36,
        (rng() * 2 - 1) * 32, 33 + rng() * 13], i * 4); // fall speed m/s
    }
    this._rainPos = new Float32Array(this._rainMax * 2 * 3);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this._rainPos, 3));
    this._rainMat = new THREE.LineBasicMaterial({
      color: 0xc7daec, transparent: true, opacity: 0, depthWrite: false,
    });
    this._rain = new THREE.LineSegments(rainGeo, this._rainMat);
    this._rain.frustumCulled = false;
    this._rain.visible = false;
    this.group.add(this._rain);

    // ---- 3D instanced rain streaks: slim velocity-angled prisms around focus -
    // One instanced draw call when wetness > 0.15; hidden and zero-cost when
    // dry. Count and opacity scale with rain tier and quality.
    this._streakMax = q.rainStreaks;
    this._streakData = new Float32Array(this._streakMax * 6); // x,y,z,speed,len,rad
    for (let i = 0; i < this._streakMax; i++) {
      this._streakData.set([
        (rng() * 2 - 1) * STREAK_HALF_XZ,
        STREAK_BOTTOM + rng() * STREAK_HEIGHT,
        (rng() * 2 - 1) * STREAK_HALF_XZ,
        26 + rng() * 14,
        0.65 + rng() * 0.55,
        0.011 + rng() * 0.009,
      ], i * 6);
    }
    this._streakMat = new THREE.MeshBasicMaterial({
      color: 0xc4d8ec, transparent: true, opacity: 0, depthWrite: false,
      side: THREE.DoubleSide, fog: true,
    });
    const streakGeo = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true);
    this._streaks = new THREE.InstancedMesh(streakGeo, this._streakMat, this._streakMax);
    this._streaks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._streaks.frustumCulled = false;
    this._streaks.renderOrder = 4;
    this._streaks.visible = false;
    this._streaks.count = 0;
    this.group.add(this._streaks);
    this._streakUp = new THREE.Vector3(0, 1, 0);
    this._streakDir = new THREE.Vector3(0, 1, 0);
    this._streakQuat = new THREE.Quaternion();
    this._streakM4 = new THREE.Matrix4();
    this._streakPos = new THREE.Vector3();
    this._streakScale = new THREE.Vector3();

    // ---- ground mist / rain spray haze: big soft sprites hugging the
    // surface, drifting with the wind (ACC spray murk, fog banks). ---------
    this._mistMax = Math.round(q.rain / 7);
    this._mistPos = new Float32Array(this._mistMax * 3);
    for (let i = 0; i < this._mistMax; i++) {
      this._mistPos.set([(rng() * 2 - 1) * 55, 0.8 + rng() * 3.6,
        (rng() * 2 - 1) * 55], i * 3);
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(this._mistPos, 3));
    this._mistMat = new THREE.PointsMaterial({
      map: this._discMat.map, size: 30, sizeAttenuation: true,
      color: 0xc9d6e2, transparent: true, opacity: 0, depthWrite: false,
    });
    this._mist = new THREE.Points(mistGeo, this._mistMat);
    this._mist.frustumCulled = false;
    this._mist.visible = false;
    this.group.add(this._mist);

    // ---- preset state: snap to the initial preset, no transition ------------
    // Environment first so _compute() knows whether HDRI IBL is active.
    this._buildEnvMap();
    this._cur = this._compute();
    this._target = this._compute();
    this._publishGameplay();
    this._apply();
    this._placeSkyAndSun();
    this._updateClouds(0);
    this._updateStreaks(0);
  }

  // ---- HDRI selection --------------------------------------------------------
  _pickHDRIKey() {
    if (this.isNightLike(this._timePreset)
      || this.timeOfDay === 'night' || this.timeOfDay === 'midnight') return 'night';
    if (OVERCAST_WEATHERS.has(this.weatherPreset)) return 'overcast';
    if (this.timeOfDay === 'dawn' || this.timeOfDay === 'sunset'
      || this.timeOfDay === 'dusk') return 'sunset';
    return 'day';
  }

  // ---- image-based lighting + background ------------------------------------
  // Real HDRI (equirect -> background + cached PMREM env) when assetLoader has
  // it; procedural equirect fallback otherwise (headless/node/offline).
  _buildEnvMap() {
    if (this._disposed) return;
    const key = this._pickHDRIKey();
    let hdri = null;
    try { hdri = getHDRI(key); } catch { hdri = null; }
    if (!hdri) {
      // Lazy sky: procedural fallback now, swap in the HDRI when it lands.
      try {
        ensureHDRI(key).then((tex) => {
          if (tex && !this._disposed && this._pickHDRIKey() === key) this._buildEnvMap();
        });
      } catch { /* fallback stays */ }
    }
    if (hdri && hdri.isTexture && this._renderer) {
      if (this._envKey !== key || !this._envIsHDRI || this._hdriTex !== hdri) {
        try {
          let entry = this._envCache.get(key);
          if (!entry || !entry.rt) {
            if (!this._pmrem) this._pmrem = new THREE.PMREMGenerator(this._renderer);
            const rt = this._pmrem.fromEquirectangular(hdri);
            entry = { rt };
            this._envCache.set(key, entry);
          }
          // Drop the procedural fallback texture/RT now that HDRI is active.
          if (this._envTex) { this._envTex.dispose(); this._envTex = null; }
          if (this._envRT && this._envRT !== entry.rt && !this._isCachedRT(this._envRT)) {
            this._envRT.dispose();
          }
          this._envRT = entry.rt;
          this._hdriTex = hdri;
          this._envKey = key;
          this._envIsHDRI = true;
          // HDRI already cached at construction: start faded (no dome
          // flash over the menu sunset sky). Late arrivals crossfade.
          if (!this._cur) this._hdriFade = 1;
          this.scene.environment = entry.rt.texture;
          this.scene.background = hdri;
        } catch (e) {
          // IBL is an enhancement; direct lights keep the scene lit without it.
          this._envIsHDRI = false;
          this._hdriTex = null;
        }
      }
      if (this._envIsHDRI) {
        const c = this._cur || this._target;
        if (c) this._applyBackground(c);
        return;
      }
    }
    // ---- procedural fallback ------------------------------------------------
    this._envIsHDRI = false;
    this._envKey = key;
    if (!this._renderer) {
      if (this.scene.background === this._hdriTex) this.scene.background = this._bg;
      this._hdriTex = null;
      return;
    }
    try {
      const src = this._target || this._compute();
      const tex = buildEnvTexture(src);
      if (!tex) return;
      if (!this._pmrem) this._pmrem = new THREE.PMREMGenerator(this._renderer);
      const rt = this._pmrem.fromEquirectangular(tex);
      if (this._envRT && !this._isCachedRT(this._envRT)) this._envRT.dispose();
      if (this._envTex) this._envTex.dispose();
      this._envTex = tex;
      this._envRT = rt;
      this._hdriTex = null;
      this.scene.environment = rt.texture;
      this.scene.background = this._bg;
      this.scene.environmentIntensity = src.envI;
    } catch (e) {
      this._envRT = null;
    }
  }

  _isCachedRT(rt) {
    for (const entry of this._envCache.values()) {
      if (entry && entry.rt === rt) return true;
    }
    return false;
  }

  _applyBackground(c) {
    if (!this._envIsHDRI || !this._hdriTex) return;
    try {
      this.scene.backgroundIntensity = c.bgI;
      this.scene.backgroundBlurriness = c.bgBlur;
    } catch { /* older three */ }
  }

  // -- preset maths -----------------------------------------------------------

  // Resolve time/weather/grip/conditions selection into fields. Exact AC
  // opts (timeClock, weatherPreset) win over the coarse legacy arguments.
  _select(timeArg, weatherArg, opts = {}) {
    opts = opts || {};
    const clock = parseClock(opts.timeClock ?? opts.clockHour ?? timeArg);
    if (clock !== null) {
      this.clockHour = clock;
      this.timeOfDay = labelForClock(clock);
      this._timePreset = timePresetAtClock(clock);
    } else if (TIMES.includes(timeArg)) {
      this.timeOfDay = timeArg;
      this.clockHour = TIME_PRESETS[timeArg].hour;
      this._timePreset = TIME_PRESETS[timeArg];
    }
    const wp = resolveWeather(opts.weatherPreset) || resolveWeather(weatherArg);
    if (wp) {
      this.weatherPreset = wp;
      this.weather = COARSE_WEATHER[wp];
    }
    const gp = opts.gripPreset ?? opts.surfaceGripPreset ?? opts.trackGrip;
    if (typeof gp === 'string' && SURFACE_GRIP_PRESETS[gp.toLowerCase()]) {
      this.gripPreset = gp.toLowerCase();
      this._gripLaps = 0;
      this._gripRoll = 0;
    }
    if (isNum(opts.laps)) this._gripLaps = Math.max(0, opts.laps);
    if (isNum(opts.gripRandomness)) this._gripRoll = clamp(opts.gripRandomness, -1, 1);
    // AC launcher ambient 10–36 °C (extension allows 5–38 for night/rain).
    if (isNum(opts.ambientC)) this.ambientC = clamp(opts.ambientC, 5, 38);
    if (isNum(opts.roadOffsetC)) this._roadOffsetC = clamp(opts.roadOffsetC, -6, 18);
    if (isNum(opts.windMs)) this.windMs = clamp(opts.windMs, 0, 20);
    if (isNum(opts.windDirDeg)) this.windDirDeg = ((opts.windDirDeg % 360) + 360) % 360;
  }

  _compute() {
    const t = this._timePreset, w = WEATHER_PRESETS[this.weatherPreset];
    const az = THREE.MathUtils.degToRad(t.az), el = THREE.MathUtils.degToRad(t.el);
    const sunDir = new THREE.Vector3(
      Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));

    // Grey-out sky/fog/light colours as weather closes in (wet, flat look).
    const grey = (hex, f = w.grey) => {
      const c = new THREE.Color(hex);
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      const g = new THREE.Color(lum * 0.92, lum * 0.97, lum * 1.05);
      return c.lerp(g, f);
    };
    const horizon = grey(t.horizon);
    const nightLike = this.isNightLike(t);
    // Clouds stay near-white in daylight (sun-lit), only storm/fog presets
    // go properly dark; the old 0x59626e + horizon mix read as grey blobs.
    const cloudCol = new THREE.Color(0xffffff)
      .lerp(new THREE.Color(0x707a87), w.cloudDark)
      .lerp(new THREE.Color(t.horizon), nightLike ? 0.5 : 0.1);

    // HDRI IBL already carries strong diffuse+specular sky light, so direct
    // fill lights are cut back to avoid a washed-out, overbright image.
    const hdri = this._envIsHDRI;
    const key = this._pickHDRIKey();
    const bgLook = BG_LOOK[key] || BG_LOOK.day;
    const bgI = clamp(bgLook.i * (1 - w.grey * 0.32) * (1 - w.rain * 0.12), 0.2, 1.05);
    const bgBlur = clamp(bgLook.blur + w.cloud * 0.1 + w.rain * 0.12
      + Math.max(0, w.fogAdd - 0.002) * 14, 0, 0.6);

    return {
      sunDir,
      sunI: t.sunI * w.sunF * (hdri ? 0.9 : 1),
      // rain = darker hemisphere (wet look)
      hemiI: t.hemiI * w.hemiF * (hdri ? 0.4 : 1),
      ambI: t.ambI * (0.6 + 0.4 * w.hemiF) * (hdri ? 0.35 : 1),
      fogDensity: Math.min(t.fogBase + w.fogAdd, 0.016),
      stars: t.stars * w.starF,
      flood: clamp(t.flood + w.floodAdd, 0, 1),
      cloud: w.cloud, cloudOp: w.cloudOp,
      rain: w.rain,
      wetness: RAIN_WETNESS[this.weatherPreset] || 0,
      discScale: t.discScale,
      // Sun/moon disc is occluded by cloud cover, not just greyed.
      discOp: (1 - w.grey * 0.7) * (1 - w.cloud * 0.88)
        * (nightLike ? 0.95 : 1),
      envI: hdri
        ? clamp((nightLike ? 0.62 : 0.95) * (0.55 + 0.45 * w.hemiF), 0.06, 1.05)
        : clamp(w.hemiF * (nightLike ? 0.35 : 1), 0.1, 1),
      bgI, bgBlur,
      shadowI: clamp(t.shadowF * w.shadowI, 0, 1),
      // Ground mist: rain spray haze, plus fog banks in fog presets.
      mist: clamp(w.rain * 0.07 + Math.max(0, w.fogAdd - 0.002) * 6, 0, 0.11),
      // Zenith keeps most of its blue even under cloud (grey only 50%):
      // full-grey top was the flat grey pre-HDRI sky in the Monza shot.
      sun: grey(t.sun, w.grey * 0.6), top: grey(t.top, w.grey * 0.5), horizon,
      bottom: grey(t.bottom), hemiSky: grey(t.hemiSky, w.grey * 0.5),
      hemiGround: new THREE.Color(t.hemiGround),
      amb: new THREE.Color(t.amb),
      // Fog colour is anchored to the sky horizon (recon §4, now 78% horizon):
      // ridges, treeline and track edge dissolve seamlessly into the dome
      // instead of silhouetting against a mismatched fog grey.
      fog: horizon.clone().lerp(grey(t.fog), 0.22),
      disc: new THREE.Color(t.disc), cloudCol,
    };
  }

  isNightLike(t = this._timePreset) {
    // Moonlight presets only (sunI 0.34-0.40 vs dawn 2.45 / dusk 2.12).
    // Was `el < 20 && sunI < 0.6`, which night/midnight (el 38/46) never
    // satisfied — cloud colour, disc, env intensity and cloud shadows all
    // treated midnight as day.
    return t.sunI < 0.6;
  }

  _publishGameplay() {
    // Immediate, non-lerped values the game/physics read.
    const w = WEATHER_PRESETS[this.weatherPreset];
    const t = this._timePreset;
    this.gripPercent = gripPercentFor(this.gripPreset, this._gripLaps, this._gripRoll);
    this.surfaceGrip = this.gripPercent / 100;
    this.wetGripFactor = w.wetGrip;
    this.gripFactor = this.surfaceGrip * this.wetGripFactor;
    this.fogDensity = this._target.fogDensity;
    this.visibilityM = Math.round(1.98 / Math.max(this.fogDensity, 1e-5));
    this.rainAmount = w.rain;
    this.wetness = RAIN_WETNESS[this.weatherPreset] ?? (w.rain > 0 ? clamp(w.rain, 0, 1) : 0);
    this.sunElevationDeg = Math.round(t.el * 10) / 10;
    this.isNight = this.clockHour < 6 || this.clockHour >= 20.5;
    // Headlights: required at night (ACC), wanted at low sun and in
    // rain/fog murk; factor scales beam strength/glow for the integrator.
    const lowSun = clamp((16 - t.el) / 16, 0, 1);
    const murk = clamp(w.rain * 0.8 + Math.max(0, w.fogAdd - 0.0015) * 90, 0, 1);
    this.headlightFactor = this.isNight ? 1
      : clamp(Math.max(lowSun * 0.85, murk * 0.7), 0, 1);
    this.headlightsNeeded = this.isNight || t.el < 14 || w.rain > 0
      || this.fogDensity >= 0.0035;
    // Road temp: explicit AC server offset if given, else sun-heated
    // (noon clear ≈ +10 °C over ambient, night ≈ −2, wet/cloud kills it).
    const offset = this._roadOffsetC !== null ? this._roadOffsetC
      : this.isNight ? -2
        : 11 * Math.max(0, Math.sin(THREE.MathUtils.degToRad(t.el)))
          * (1 - w.cloud * 0.65) * (1 - w.rain * 0.75);
    this.trackC = Math.round((this.ambientC + offset) * 10) / 10;
    // Wind vector (dir = compass FROM, 0=N/-z, 90=E/+x), visual scale.
    const wr = THREE.MathUtils.degToRad(this.windDirDeg);
    const stormBoost = this.weatherPreset === 'storm' ? 1.8 : 1;
    this._windX = -Math.sin(wr) * this.windMs * 0.45 * stormBoost;
    this._windZ = Math.cos(wr) * this.windMs * 0.45 * stormBoost;
  }

  _apply() {
    const c = this._cur, u = this._skyUniforms;
    this.sun.color.copy(c.sun);
    this.sun.intensity = c.sunI;
    this.hemi.color.copy(c.hemiSky);
    this.hemi.groundColor.copy(c.hemiGround);
    this.hemi.intensity = c.hemiI;
    this.ambient.color.copy(c.amb);
    this.ambient.intensity = c.ambI;

    u.uTop.value.copy(c.top);
    u.uHorizon.value.copy(c.horizon);
    u.uBottom.value.copy(c.bottom);
    u.uSunCol.value.copy(c.sun);
    u.uSunDir.value.copy(c.sunDir);
    u.uCloudCol.value.copy(c.cloudCol);
    u.uCloudAmt.value = clamp(c.cloud, 0, 1);
    u.uCloudOp.value = clamp(c.cloudOp, 0, 1);
    u.uTime.value = this._time;
    u.uOpacity.value = 1 - this._hdriFade;
    u.uGlow.value = clamp(c.discOp, 0, 1) * (this.timeOfDay === 'night' ? 0.25 : 1);

    if (!this.fogColor) this.fogColor = new THREE.Color();
    this.fogColor.copy(c.fog);
    this.fogDensity = c.fogDensity;
    if (this.scene.fog) {
      this.scene.fog.color.copy(c.fog);
      this.scene.fog.density = c.fogDensity;
    }
    // Background: real HDRI when active (intensity/blur lerp with weather),
    // else the gradient colour matching the horizon line.
    if (this._envIsHDRI && this._hdriTex) {
      this._applyBackground(c);
    } else {
      this._bg.copy(c.horizon);
      if (this.scene.background !== this._bg && this.scene.background === this._hdriTex) {
        this.scene.background = this._bg;
      }
      try {
        this.scene.backgroundIntensity = 1;
        this.scene.backgroundBlurriness = 0;
      } catch { /* older three */ }
    }
    // Dome crossfades out as the HDRI lands (update() drives _hdriFade);
    // fully procedural until then, fully HDRI after, no grey pop either way.
    this._sky.visible = this._hdriFade < 0.999;
    try { this.scene.environmentIntensity = c.envI; } catch { /* older three */ }

    this._discMat.color.copy(c.disc);
    // Halo sprite only now (crisp disc is in the sky shader): ~0.42x the
    // old scale, fainter, and faded with the dome so the HDRI's own sun
    // never doubles up.
    this._discMat.opacity = c.discOp * 0.6 * (1 - this._hdriFade);
    this._disc.scale.setScalar(c.discScale * 0.42);
    this._disc.visible = this._discMat.opacity > 0.015;

    this._starUniforms.uOpacity.value = c.stars;
    this._starUniforms.uTime.value = this._time;
    if (this._renderer && this._renderer.getPixelRatio) {
      this._starUniforms.uPixelRatio.value = this._renderer.getPixelRatio();
    }
    this._stars.visible = c.stars > 0.01;

    this._cloudMat.color.copy(c.cloudCol);
    this._cloudMat.emissive.copy(c.cloudCol).multiplyScalar(0.1);
    // Puffs share the sky with the shader cloud deck pre-HDRI (parallax
    // layer, so keep them softer); over an HDRI they are the only clouds.
    this._cloudMat.opacity = c.cloudOp * (0.62 + 0.38 * this._hdriFade);
    const n = Math.round(this._cloudData.length * clamp(c.cloud, 0, 1));
    this._clouds.count = n;
    this._clouds.visible = n > 0 && c.cloudOp > 0.02;

    // Fake cloud shadows: daytime only, strength = coverage x how much
    // direct sun survives the weather (shadowI), capped faint.
    const sunUp = this.isNightLike() ? 0
      : clamp((this._timePreset.el - 6) / 14, 0, 1);
    const csOp = 0.2 * clamp(c.cloud, 0, 1) * Math.sqrt(clamp(c.shadowI, 0, 1)) * sunUp;
    this._cloudShadowMat.opacity = csOp;
    const csN = Math.min(this._q.cloudShadows,
      Math.round(this._q.cloudShadows * clamp(c.cloud * 1.15, 0, 1)));
    this._cloudShadows.count = csN;
    this._cloudShadows.visible = csOp > 0.008 && csN > 0;

    this._rainMat.opacity = 0.46 * c.rain;
    // Instanced 3D rain streaks: only above 0.15 wetness (dry = hidden, no
    // matrix updates, no draw call), scaled by rain tier and quality tier.
    const wet = clamp(c.wetness, 0, 1);
    const streaksOn = wet > 0.15;
    this._streaks.visible = streaksOn;
    if (streaksOn) {
      this._streaks.count = Math.max(1, Math.min(this._streakMax,
        Math.round(this._streakMax * wet)));
      this._streakMat.opacity = 0.16 + 0.30 * wet;
      this._streakMat.color.copy(c.fog).lerp(WHITE, 0.45);
    } else {
      this._streaks.count = 0;
    }
    this._mistMat.opacity = c.mist;
    this._mistMat.color.copy(c.fog).lerp(WHITE, 0.25);
    this._mist.visible = c.mist > 0.004;

    // Shadows: fade + soften as cloud/fog flatten the light; widen the
    // frustum at low sun so long dawn/dusk shadows aren't clipped, and
    // raise normalBias there to avoid acne on grazing angles.
    if (this.sun.castShadow) {
      this.sun.shadow.intensity = c.shadowI;
      this.sun.shadow.radius = 2 + (1 - c.shadowI) * 7;
      const el = Math.max(this._timePreset.el, 4);
      this.sun.shadow.normalBias = 0.02 + clamp((18 - el) / 18, 0, 1) * 0.06;
      const want = (this._q.shadowExtent || 58) * (el < 16 ? 1.3 : 1);
      if (Math.abs(want - (this._shadowExtentCur || 0)) > 2) {
        this._shadowExtentCur = want;
        const cam = this.sun.shadow.camera;
        cam.left = -want; cam.right = want; cam.top = want; cam.bottom = -want;
        cam.updateProjectionMatrix();
      }
    }
    this._rain.visible = c.rain > 0.01;
    if (this._rain.visible) {
      const drops = Math.round(this._rainMax * clamp(c.rain, 0, 1));
      this._rain.geometry.setDrawRange(0, drops * 2);
    }

    // PointLight intensity is in candela (physical lights): ~1400 cd at
    // decay 1.8 gives a useful pool of light under each floodlight.
    for (const f of this._floods) f.intensity = 1400 * c.flood;
  }

  _placeSkyAndSun() {
    const centre = this._hasCam ? this._camPos : this._focus;
    this._sky.position.copy(centre);
    this._stars.position.copy(centre);
    this._disc.position.copy(centre)
      .addScaledVector(this._cur.sunDir, 820);

    // Sun + shadow frustum follow the focus, snapped to shadow-texel steps
    // so shadow edges don't shimmer as the car moves.
    const e = this._shadowExtentCur || this._q.shadowExtent || 58;
    const snap = this._q.shadow ? (e * 2) / this._q.shadow : 1;
    const fx = Math.round(this._focus.x / snap) * snap;
    const fy = Number.isFinite(this._focus.y) ? this._focus.y : 0;
    const fz = Math.round(this._focus.z / snap) * snap;
    this.sun.target.position.set(fx, fy, fz);
    this.sun.position.set(fx, fy, fz).addScaledVector(this._cur.sunDir, 190);
    this.sun.target.updateMatrixWorld();
  }

  _updateClouds(dt) {
    if (!this._clouds.visible && !this._cloudShadows.visible) return;
    this._cloudDrift += dt * (0.8 + this.windMs * 0.35); // wind-driven drift
    const m = new THREE.Matrix4(), p = new THREE.Vector3(),
      s = new THREE.Vector3(), quat = new THREE.Quaternion(),
      axis = new THREE.Vector3(0, 1, 0);
    const wrap = (v, range) => ((v + range / 2) % range + range) % range - range / 2;
    const n = this._clouds.count;
    for (let i = 0; i < n; i++) {
      const c = this._cloudData[i];
      // World-anchored, wrapped into a 1400 m box around the focus.
      p.set(
        this._focus.x + wrap(c.x + this._cloudDrift - this._focus.x, 1400),
        c.y,
        this._focus.z + wrap(c.z + this._cloudDrift * 0.3 - this._focus.z, 1400));
      quat.setFromAxisAngle(axis, c.rot);
      s.set(c.sx, c.sy, c.sz);
      m.compose(p, quat, s);
      this._clouds.setMatrixAt(i, m);
    }
    this._clouds.instanceMatrix.needsUpdate = true;

    // Fake cloud shadows: every ~3rd puff casts a soft ground patch,
    // displaced away from the sun by cloudHeight/tan(el) (capped so dawn
    // shadows don't fly off the circuit), drifting/wrapping with the puffs
    // in a tighter 900 m box so patches actually pass over the track.
    if (this._cloudShadows.visible) {
      const sd = this._cur.sunDir;
      const elTan = Math.max(sd.y, 0.18);
      const flat = new THREE.Quaternion()
        .setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      const yaw = new THREE.Quaternion();
      const csN = this._cloudShadows.count;
      for (let i = 0; i < csN; i++) {
        const c = this._cloudData[(i * 3) % this._cloudData.length];
        // True offset is -sunHoriz/sunY * height; cap the reach at 260 m
        // and soften x0.8 so low-sun patches stay on/near the circuit.
        const reach = Math.min(c.y / elTan, 260) * 0.8;
        const ox = -sd.x * reach, oz = -sd.z * reach;
        p.set(
          this._focus.x + wrap(c.x + this._cloudDrift + ox - this._focus.x, 900),
          this._focus.y + 0.08,
          this._focus.z + wrap(c.z + this._cloudDrift * 0.3 + oz - this._focus.z, 900));
        yaw.setFromAxisAngle(axis, c.rot);
        quat.copy(yaw).multiply(flat);
        s.set(c.sx * 1.5, c.sz * 1.7, 1);
        m.compose(p, quat, s);
        this._cloudShadows.setMatrixAt(i, m);
      }
      this._cloudShadows.instanceMatrix.needsUpdate = true;
    }
  }

  _updateRain(dt) {
    if (!this._rain.visible) return;
    const centre = this._hasCam ? this._camPos : this._focus;
    const pos = this._rainPos, drops = this._rainDrops;
    const count = Math.round(this._rainMax * clamp(this._cur.rain, 0, 1));
    for (let i = 0; i < count; i++) {
      const j = i * 4;
      drops[j + 1] -= drops[j + 3] * dt;
      drops[j] += dt * this._windX; // wind slant (visual scale)
      drops[j + 2] += dt * this._windZ;
      // Wrap each drop inside a 64 x 36 x 64 m box around the camera.
      for (const [k, c, half] of [[0, centre.x, 32], [2, centre.z, 32]]) {
        let d = drops[j + k] - c;
        d = ((d + half) % (half * 2) + half * 2) % (half * 2) - half;
        drops[j + k] = c + d;
      }
      const baseY = centre.y;
      if (drops[j + 1] < baseY - 2) drops[j + 1] = baseY + 30 + (i % 7);
      if (drops[j + 1] > baseY + 36) drops[j + 1] = baseY + 34;
      const o = i * 6, len = 0.7 + drops[j + 3] * 0.022;
      const inv = len / drops[j + 3]; // tail opposite the velocity vector
      pos[o] = drops[j]; pos[o + 1] = drops[j + 1]; pos[o + 2] = drops[j + 2];
      pos[o + 3] = drops[j] - this._windX * inv;
      pos[o + 4] = drops[j + 1] - len;
      pos[o + 5] = drops[j + 2] - this._windZ * inv;
    }
    this._rain.geometry.attributes.position.needsUpdate = true;
  }

  _updateStreaks(dt) {
    if (!this._streaks || !this._streaks.visible) return;
    const count = this._streaks.count;
    if (count <= 0) return;
    const focus = this._focus;
    const fx = focus.x;
    const fy = Number.isFinite(focus.y) ? focus.y : 0;
    const fz = focus.z;
    // Subtle wind tilt: cap horizontal drift so streaks stay near-vertical.
    const wx = clamp(this._windX * 1.8, -6, 6);
    const wz = clamp(this._windZ * 1.8, -6, 6);
    // Shared tilted streak axis (cylinder is symmetric, so point it upwind).
    this._streakDir.set(-wx, 34, -wz).normalize();
    this._streakQuat.setFromUnitVectors(this._streakUp, this._streakDir);
    const spanXZ = STREAK_HALF_XZ * 2;
    const spanY = STREAK_HEIGHT;
    const yBase = fy + STREAK_BOTTOM;
    const data = this._streakData;
    const m = this._streakM4;
    const p = this._streakPos;
    const s = this._streakScale;
    for (let i = 0; i < count; i++) {
      const j = i * 6;
      const x = data[j] + wx * dt;
      const y = data[j + 1] - data[j + 3] * dt;
      const z = data[j + 2] + wz * dt;
      let dx = x - fx;
      dx = ((dx + STREAK_HALF_XZ) % spanXZ + spanXZ) % spanXZ - STREAK_HALF_XZ;
      let dz = z - fz;
      dz = ((dz + STREAK_HALF_XZ) % spanXZ + spanXZ) % spanXZ - STREAK_HALF_XZ;
      let dy = y - yBase;
      dy = ((dy % spanY) + spanY) % spanY;
      data[j] = fx + dx;
      data[j + 1] = yBase + dy;
      data[j + 2] = fz + dz;
      p.set(data[j], data[j + 1], data[j + 2]);
      s.set(data[j + 5], data[j + 4], data[j + 5]);
      m.compose(p, this._streakQuat, s);
      this._streaks.setMatrixAt(i, m);
    }
    this._streaks.instanceMatrix.needsUpdate = true;
  }

  _updateMist(dt) {
    if (!this._mist.visible) return;
    const centre = this._hasCam ? this._camPos : this._focus;
    const pos = this._mistPos;
    for (let i = 0; i < this._mistMax; i++) {
      const j = i * 3;
      pos[j] += this._windX * dt * 0.7;
      pos[j + 2] += this._windZ * dt * 0.7;
      for (const [k, c] of [[0, centre.x], [2, centre.z]]) {
        let d = pos[j + k] - c;
        d = ((d + 55) % 110 + 110) % 110 - 55;
        pos[j + k] = c + d;
      }
      pos[j + 1] = centre.y + 0.8 + ((i * 37) % 36) / 10;
    }
    this._mist.geometry.attributes.position.needsUpdate = true;
  }

  // -- public API ---------------------------------------------------------------

  set(timeOfDay, weather, opts = {}) {
    if (this._disposed) return this;
    const prevTime = this.timeOfDay, prevWeather = this.weather;
    const prevClock = this.clockHour, prevPreset = this.weatherPreset;
    this._select(timeOfDay, weather, opts);
    this._target = this._compute();
    const changed = this.timeOfDay !== prevTime || this.weather !== prevWeather
      || this.clockHour !== prevClock || this.weatherPreset !== prevPreset;
    this._publishGameplay();
    if (changed) {
      const before = `${this._envIsHDRI}|${this._envKey}|${this._hdriTex ? 1 : 0}`;
      this._buildEnvMap();
      if (before !== `${this._envIsHDRI}|${this._envKey}|${this._hdriTex ? 1 : 0}`) {
        // HDRI vs procedural changes the lighting balance; recompute target.
        this._target = this._compute();
      }
    }
    if (opts && opts.instant) {
      this._cur = this._compute();
      this._hdriFade = this._envIsHDRI ? 1 : 0; // snap, no crossfade
      this._apply();
      this._placeSkyAndSun();
    }
    return this;
  }

  // Track-surface grip preset (recon §2.4): dusty 86% … optimum 100%.
  // opts.laps = total laps already run by all cars; opts.gripRandomness
  // is a deterministic roll in [-1, 1] of the preset's ±randomness%.
  setGripPreset(preset, opts = {}) {
    if (this._disposed) return this;
    this._select(null, null, { ...opts, gripPreset: preset });
    this._publishGameplay();
    return this;
  }

  // Rubber-in: +1% grip per lapGain total laps, capped at 100% (AC rule).
  addLaps(n = 1) {
    if (this._disposed || !isNum(n)) return this;
    this._gripLaps = Math.max(0, this._gripLaps + n);
    this._publishGameplay();
    return this;
  }

  update(dt, focusPos, camera) {
    if (this._disposed) return;
    dt = isNum(dt) ? clamp(dt, 0, 0.25) : 1 / 60;
    this._time += dt;
    readPos(focusPos, this._focus);
    this._hasCam = !!(camera && readPos(camera.position || camera, this._camPos));
    if (!focusPos && this._hasCam) this._focus.copy(this._camPos);

    // Exponential approach: ~95% of the way in 2 s.
    const k = 1 - Math.exp(-dt / 0.65);
    if (k > 0) {
      const c = this._cur, t = this._target;
      for (const key of NUM_KEYS) c[key] += (t[key] - c[key]) * k;
      for (const key of COL_KEYS) c[key].lerp(t[key], k);
      c.sunDir.lerp(t.sunDir, k).normalize();
    }
    // HDRI crossfade: dome/disc fade out over ~1.2 s once the lazy HDRI
    // lands (and back in if a later preset's HDRI is still loading).
    const fadeTarget = this._envIsHDRI ? 1 : 0;
    if (this._hdriFade !== fadeTarget) {
      const step = dt / 1.2;
      this._hdriFade = fadeTarget > this._hdriFade
        ? Math.min(fadeTarget, this._hdriFade + step)
        : Math.max(fadeTarget, this._hdriFade - step);
    }
    this._apply(); // star twinkle is per-star in the star shader
    this._placeSkyAndSun();
    this._updateClouds(dt);
    this._updateRain(dt);
    this._updateStreaks(dt);
    this._updateMist(dt);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.scene.remove(this.sun, this.sun.target, this.hemi, this.ambient, this.group);
    if (this.scene.fog && this.scene.fog.isFogExp2) this.scene.fog = null;
    if (this.scene.background === this._bg || this.scene.background === this._hdriTex) {
      this.scene.background = null;
    }
    if (this._envRT && this.scene.environment === this._envRT.texture) {
      this.scene.environment = null;
    }
    // Dispose only resources we own: PMREM render targets, the procedural
    // canvas texture, and the generator. The shared HDRI DataTexture from
    // assetLoader stays cached for other scenes.
    const cached = this._isCachedRT(this._envRT);
    if (this._envRT && !cached) this._envRT.dispose();
    for (const entry of this._envCache.values()) {
      if (entry && entry.rt) entry.rt.dispose();
    }
    this._envCache.clear();
    this._envRT = null;
    if (this._envTex) { this._envTex.dispose(); this._envTex = null; }
    if (this._pmrem) { this._pmrem.dispose(); this._pmrem = null; }
    this._hdriTex = null;
    this._envIsHDRI = false;
    this._envKey = null;
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
    });
    // InstancedMesh releases its per-instance matrix buffer explicitly;
    // geometry + material were already disposed by the traversal above.
    if (this._streaks && typeof this._streaks.dispose === 'function') {
      this._streaks.dispose();
    }
    this._streaks = null;
    this._streakMat = null;
    this._streakData = null;
    if (this.sun.shadow && this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this._floods.length = 0;
  }
}

export default Environment;
