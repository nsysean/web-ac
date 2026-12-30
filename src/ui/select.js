// src/ui/select.js — WEB-AC car / track / race-setup screen.
// Exact-clone pass (Wave2 W2-2b): Content Manager Quick Drive + CM modal
// car picker + CM-Linux track grid, per recon/ui/car-select-showroom-deep.md,
// track-select-deep.md, race-setup-session.md and screenshots
// car-select-06-cm-quick-drive / track-select-deep-03-cm-linux-grid.
// DOM only, injects its own <style> (removed on unmount).
//
// Fidelity tokens: CM window #252525 / recess #1B1B1B, hero void #000,
// car-row selection blue #3A8CBC, bookmark #DD5911, tag chips #333331,
// power #E53935 / torque #F5E216 graph, track cards #1B1B20 on #0F1012
// with outline chip + red start dot + 3px #F83150 selected border,
// green "Go!" bottom-right. CM surfaces are square-cornered; the
// CM-Linux track grid is the rounded exception (cards/photos/chip).
//
// Contract: mount(root, game, opts) -> { unmount }, CARS/TRACKS imports,
// game.previewCar/previewTrack hooks, settings.lastConfig + assists
// persistence, keyboard (arrows / Enter / Esc / "/" track search / X sort).
// startRace config (canonical): { mode: practice|timetrial|timeattack|
// drift|drag|race|quali, carId, trackId, color, opponents, laps,
// timeOfDay: dawn|noon|dusk, weather: clear|overcast|rain|fog,
// gridPosition } plus the exact AC form values — timeClock ("HH:MM"),
// weatherPreset, aiStrength/aiVariation/aiAggression (%), gridType,
// penalties, qualiMinutes, gripPreset, ambientC — so Heavy Fog ≠
// Light Fog and 16:30 ≠ 18:00 in the race, not just on the form
// (game._normalizeConfig keeps them; environment/director consume them).
// Round-3 mode formats: drift adds driftTimeSec (0 = open clock), drag
// adds dragDistanceM / tree / bestOf and is always heads-up (1 opponent).
// Mode row is labelled CM-style PRACTICE / HOTLAP / TIME ATTACK / DRIFT /
// DRAG / RACE / WEEKEND over those canonical ids. Opponents are capped
// live at min(11 engine grid, pitBoxes-1); solo modes (practice, hotlap,
// drift, time attack) send opponents 0; drag sends opponents 1.

import * as THREE from 'three';
import { buildCarMesh, disposeCarMesh } from '../world/carMesh.js';
import { CARS } from '../data/cars.js';
import { TRACKS } from '../data/tracks.js';
// Single source of truth for assist presets (round-3 FIDELITY #11/#12):
// Gamer stability 1.0 / Racer 0.5 / Pro 0, Pro keeps factory ABS/TC, and
// applyAssistPreset() syncs the full matrix + abs/tc booleans + preset id.
import { ASSIST_PRESETS, applyAssistPreset, assistPresetFor } from '../core/settings.js';

// ---------------------------------------------------------------------------
// Constants / normalisation
// ---------------------------------------------------------------------------

// Canonical mode ids, CM Quick Drive labels (screenshot mode row).
// Round-3: Drift / Time Attack / Drag are first-class session modes (the
// director + game normalizeMode understand them), no longer aliased to
// practice/timetrial.
const MODES = [
  { id: 'practice',  label: 'Practice', blurb: 'Practice — free running. Learn the circuit, no pressure.' },
  { id: 'timetrial', label: 'Hotlap',   blurb: 'Hotlap (time trial) — you, the clock and a ghost. No traffic.' },
  { id: 'timeattack', label: 'Time Attack', blurb: 'Time Attack — solo scoring run over three gates per lap. Lap 1 calibrates; later sector improvements pay points.' },
  { id: 'drift',     label: 'Drift',     blurb: 'Drift — solo drift trial on a 60-second clock (or open). Chain angle, combo and transitions for points.' },
  { id: 'drag',      label: 'Drag',      blurb: 'Drag — heads-up over two lanes. Stage, react to the tree and post the lowest reaction + elapsed time.' },
  { id: 'race',      label: 'Race',      blurb: 'Race — lights out against the grid.' },
  { id: 'quali',     label: 'Weekend',   blurb: 'Weekend (qualifying) — set a lap to earn your grid slot, then race.' },
];
const MODE_ALIASES = {
  practice: 'practice', timetrial: 'timetrial', timeTrial: 'timetrial',
  'time-trial': 'timetrial', hotlap: 'timetrial', race: 'race',
  'quick-race': 'race', quickRace: 'race', quali: 'quali',
  qualifying: 'quali', weekend: 'quali', 'race-weekend': 'quali',
  drift: 'drift', drifting: 'drift',
  timeattack: 'timeattack', timeAttack: 'timeattack',
  'time-attack': 'timeattack', ta: 'timeattack',
  drag: 'drag', 'drag-race': 'drag', dragRace: 'drag',
};
const aliasMode = (m) => (typeof m === 'string'
  ? (MODE_ALIASES[m] || MODE_ALIASES[m.toLowerCase()] || null) : null);
// Solo sessions have no grid (opponents 0). Drag is NOT solo: it is a
// two-car heads-up run, so it is handled separately (opponents locked 1).
const SOLO_MODES = new Set(['practice', 'timetrial', 'drift', 'timeattack']);

// Drag format options (round-3), values matching game/director config keys:
// dragDistanceM (1/8 mile, 400 m, 1/4 mile, 1000 m), tree (pro = 0.400 s
// all ambers, sportsman = 0.500 s steps), bestOf (single run / best of 3/5).
// DRIFT_CLOCKS: drift session clock in seconds; 0 = open-ended (director
// treats 0 as no clock).
const DRAG_DISTANCES = [201.168, 400, 402.336, 1000];
const DRAG_TREES = ['pro', 'sportsman'];
const DRAG_BESTOF = [1, 3, 5];
const DRIFT_CLOCKS = [60, 90, 120, 0];
const pickAllowedNumber = (v, allowed, fallback) => {
  const n = typeof v === 'number' ? v
    : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  if (!Number.isFinite(n)) return fallback;
  const hit = allowed.find((a) => Math.abs(a - n) < 1e-6);
  return hit === undefined ? fallback : hit;
};
const dragDistanceLabel = (m) => {
  if (Math.abs(m - 201.168) < 1e-6) return '1/8 mile';
  if (Math.abs(m - 402.336) < 1e-6) return '1/4 mile';
  return `${Math.round(m)} m`;
};
const dragDistanceOption = (m) => {
  if (Math.abs(m - 201.168) < 1e-6) return '1/8 mile — 201 m';
  if (Math.abs(m - 402.336) < 1e-6) return '1/4 mile — 402 m';
  return `${Math.round(m)} m`;
};

// AC vanilla weather presets (fog -> heavy clouds, no rain) + Rain (CSP/CM).
// `value` is the canonical engine weather enum handed to startRace.
const WEATHER_PRESETS = [
  ['heavyFog', 'Heavy Fog', 'fog'],
  ['lightFog', 'Light Fog', 'fog'],
  ['clear', 'Clear', 'clear'],
  ['midClear', 'Mid Clear', 'clear'],
  ['lightClouds', 'Light Clouds', 'overcast'],
  ['midClouds', 'Mid Clouds', 'overcast'],
  ['heavyClouds', 'Heavy Clouds', 'overcast'],
  ['rain', 'Rain (CSP)', 'rain'],
];
const WEATHER_BY_VALUE = {
  clear: 'midClear', cloudy: 'midClouds', overcast: 'heavyClouds',
  fog: 'lightFog', lightRain: 'rain', rain: 'rain', heavyRain: 'rain', storm: 'rain',
};
// Clock (08:00–18:00, AC SUN_ANGLE range) <-> engine timeOfDay enum.
const CLOCK_BY_ENUM = { dawn: 8, morning: 10, noon: 13, afternoon: 15, sunset: 17, dusk: 18, night: 18, midnight: 18 };
const enumForClock = (h) => (h < 10 ? 'dawn' : h < 16.5 ? 'noon' : 'dusk');
const clockLabel = (h) => {
  const hh = Math.floor(h); const mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

// AC track-surface grip presets (CM "Track:" row), dusty -> optimum.
// environment.js SURFACE_GRIP_PRESETS owns the %/rubbering numbers.
const GRIP_PRESETS = [
  ['dusty', 'Dusty'], ['old', 'Old'], ['slow', 'Slow'],
  ['green', 'Green'], ['fast', 'Fast'], ['optimum', 'Optimum'],
];

const ASSISTS = [
  ['abs', 'ABS'],
  ['tc', 'Traction control'],
  ['autoGear', 'Automatic gearbox'],
];
// AC assists presets (Gamer / Racer / Pro / Custom) over settings.assists
// are imported from ../core/settings.js (single source of truth) — the
// select screen no longer keeps its own stability/ABS matrix. The preset
// list is built from ASSIST_PRESETS (label/abs/tc/autoGear/stability and
// the rest of the matrix all live there) and derived via assistPresetFor().

const ENGINE_MAX_OPPONENTS = 11; // game._normalizeConfig grid cap (12 cars)

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback) => (Number.isFinite(+v) ? +v : fallback);
const titleCase = (s) => String(s || '').replace(/[-_]+/g, ' ')
  .replace(/\b\w/g, (c) => c.toUpperCase());

// Tolerant field accessors — render whatever the data files give.
// Missing-field fallback in list/detail rendering is '--' (round2 T9-A4).
const MISSING = '--';
// Search normalisation: case- and diacritic-insensitive, so "nurburgring"
// finds Nürburgring and "coupe" finds the 1M Coupé; multi-token queries
// are ANDed ("bmw gt3", "italy monza") instead of one literal substring.
const fold = (s) => String(s ?? '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const matchesQuery = (haystack, query) => {
  const hay = fold(haystack);
  return fold(query).split(/\s+/).filter(Boolean).every((tok) => hay.includes(tok));
};
// Class ids are normalised (case/spacing/aliases) so a new roster entry
// written 'GT3', 'street' or 'open-wheel' groups with its peers instead
// of spawning a duplicate heading — or vanishing from Categories.
const CLASS_ALIAS = {
  street: 'road', historic: 'classic', vintage: 'classic',
  f1: 'formula', 'formula-1': 'formula', openwheel: 'formula',
  'open-wheel': 'formula', 'single-seater': 'formula',
};
const carClass = (c) => {
  const raw = String(c?.class || c?.category || c?.cls || '')
    .trim().toLowerCase().replace(/[\s_]+/g, '-');
  return CLASS_ALIAS[raw] || raw;
};
const carPower = (c) => num(c?.powerHp ?? c?.bhp ?? c?.power, 0);
const carTorque = (c) => num(c?.torqueNm ?? c?.nm ?? c?.torque, 0);
const carMass = (c) => num(c?.massKg ?? c?.weightKg ?? c?.kg, 0);
const carTop = (c) => num(c?.topSpeedKmh ?? c?.topKmh ?? c?.topSpeed, 0);
const carAccel = (c) => num(c?.accel0_100 ?? c?.accel0100 ?? c?.accel, 0);
const carDesc = (c) => c?.desc || c?.description || '';
const carName = (c) => [c?.brand, c?.name].filter(Boolean).join(' ') || c?.id || MISSING;

// CM picker metadata the roster does not carry yet (recon/ui/
// car-select-showroom-deep.md §6-7): brand country, CM class vocabulary
// (street/race), DLC pack for the two DLC cars in the roster (Abarth 500
// Assetto Corse = Dream Pack 3, SF15-T = Red Pack; recon/cars/
// roster-classes-dlc.md), everything else base game. Brand map covers
// the round2 expansion brands (Mazda/Toyota/Audi/Porsche/Lamborghini)
// plus likely AC marques, so new cars don't group under '--' country.
const BRAND_COUNTRY = {
  Abarth: 'Italy', 'Alfa Romeo': 'Italy', Ferrari: 'Italy', Lamborghini: 'Italy',
  Maserati: 'Italy', Pagani: 'Italy', Tatuus: 'Italy', Dallara: 'Italy',
  BMW: 'Germany', 'Mercedes-Benz': 'Germany', Mercedes: 'Germany',
  Audi: 'Germany', Porsche: 'Germany', Volkswagen: 'Germany',
  Nissan: 'Japan', Mazda: 'Japan', Toyota: 'Japan', Honda: 'Japan',
  Subaru: 'Japan', Mitsubishi: 'Japan',
  McLaren: 'United Kingdom', Lotus: 'United Kingdom',
  'Aston Martin': 'United Kingdom', Bentley: 'United Kingdom',
  Jaguar: 'United Kingdom', Caterham: 'United Kingdom', Radical: 'United Kingdom',
  Ginetta: 'United Kingdom', Mini: 'United Kingdom',
  KTM: 'Austria', Ford: 'United States', Chevrolet: 'United States',
  Dodge: 'United States', Tesla: 'United States',
  Peugeot: 'France', Renault: 'France', 'Citroën': 'France', Bugatti: 'France',
  Alpine: 'France', Ligier: 'France', Oreca: 'France',
  Hyundai: 'South Korea', Kia: 'South Korea', Volvo: 'Sweden',
  Koenigsegg: 'Sweden', Spyker: 'Netherlands', Donkervoort: 'Netherlands',
  Seat: 'Spain', Cupra: 'Spain', Holden: 'Australia',
};
const CLASS_LABEL = {
  road: 'Street', gt2: 'GT2', gt3: 'GT3', gt4: 'GT4', gte: 'GTE',
  formula: 'Formula', classic: 'Classic', drift: 'Drift', cup: 'Cup',
  touring: 'Touring', tcr: 'TCR', rally: 'Rally', prototype: 'Prototype',
  lmp: 'LMP', hypercar: 'Hypercar', race: 'Race',
};
const classLabel = (c) => {
  const cls = carClass(c);
  if (!cls) return MISSING;
  // Unknown class (future roster): 'gt5' -> 'GT5', 'track-day' -> 'Track Day'.
  return CLASS_LABEL[cls]
    || (/^[a-z]+\d/.test(cls) ? cls.toUpperCase() : titleCase(cls));
};
// Class filter pills: the five shipped roster classes lead in this order;
// any future class in the data is appended alphabetically so the pills never
// hide a runnable group. Counts are computed live on every render.
const CLASS_FILTER_ORDER = ['road', 'gt3', 'formula', 'classic', 'drift'];
const classFilterLabel = (id) => (id === 'all' ? 'All'
  : CLASS_LABEL[id] || (/^[a-z]+\d/.test(id) ? id.toUpperCase() : titleCase(id)));
const carCountry = (c) => c?.country || BRAND_COUNTRY[c?.brand] || '';
const PACK_BY_ID = { 'abarth-500-assetto-corse': 'Dream Pack 3', 'ferrari-sf15-t': 'Red Pack' };
const packOf = (c) => c?.pack || (typeof c?.dlc === 'string' ? c.dlc : '')
  || PACK_BY_ID[c?.id] || 'Base game';
// CM tag chips (§6) derived from real fields only — no engine audio key,
// no invented transmission (the old road->'manual' tag was wrong for the
// DCT 458/GT-R; transmission now only when the data carries it, 'race'
// only for known race classes). Data-carried c.tags are merged in.
// First tag carries the '#'.
const RACE_CLASSES = new Set(['gt2', 'gt3', 'gt4', 'gte', 'formula',
  'classic', 'cup', 'touring', 'tcr', 'prototype', 'lmp', 'race']);
function carTags(c) {
  const cls = carClass(c);
  const tags = [cls ? `#${classLabel(c)}` : '',
    String(c?.drivetrain || '').toLowerCase(),
    String(c?.transmission || c?.gearbox || '').toLowerCase(),
    RACE_CLASSES.has(cls) ? 'race' : '',
    carCountry(c).toLowerCase().replace('united kingdom', 'uk')
      .replace('united states', 'usa')];
  if (c?.year && c.year < 1990) tags.push('vintage');
  if (Array.isArray(c?.tags)) {
    for (const t of c.tags) if (t) tags.push(String(t).toLowerCase());
  }
  return [...new Set(tags.filter(Boolean))];
}
// CM grouping tabs (§7 exact): selecting one re-groups the list.
const GROUP_MODES = [
  ['brands', 'Brands'], ['countries', 'Countries'], ['categories', 'Categories'],
  ['dlcs', 'DLCs'], ['tags', 'Tags'], ['ratings', 'Ratings & Favourites'], ['all', 'All'],
];
// Favourites + star rating are the player's own (CM bookmark/stars), stored
// locally; never faked — unrated cars show empty stars and no row dots.
const storeGet = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
const storeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
function carColors(c) {
  if (Array.isArray(c?.colors) && c.colors.length) return c.colors;
  if (Array.isArray(c?.liveries) && c.liveries.length) {
    return c.liveries.map((l) => (typeof l === 'string' ? l : l?.base || l?.color)).filter(Boolean);
  }
  return ['#c8102e'];
}
const trackLengthM = (t) => {
  const km = num(t?.lengthKm, 0);
  const m = num(t?.lengthM ?? t?.length, 0);
  // A sub-100 'lengthM' is really kilometres (5.793, not 6 m); prefer the
  // explicit lengthKm then, so a mis-scaled new entry still sorts/shows.
  if (m >= 100) return Math.round(m);
  if (km > 0) return Math.round(km * 1000);
  return m > 0 ? Math.round(m * 1000) : 0;
};
const fmtM = (m) => (m > 0 ? `${Math.round(m).toLocaleString('en-GB')} m` : MISSING);
const trackPitBoxes = (t) => num(t?.pitBoxes ?? t?.pitboxes ?? t?.gridSlots, 0);
// CM card name is the layout name (Monza), not the venue long name.
const trackName = (t) => t?.shortName || t?.name || t?.id || MISSING;
// This entry's layout label ('GP', 'Indy', ...) when the data names it.
const trackLayout = (t) => t?.layout || t?.layoutName || '';
const directionLabel = (t) => {
  const run = String(t?.run || t?.direction || '').trim().toLowerCase();
  if (!run) return '';
  if (/anti|counter|ccw/.test(run)) return 'Anti-clockwise';
  if (/clock|cw/.test(run)) return 'Clockwise';
  return titleCase(run);
};
// Centreline relief (m) from whichever field the entry carries:
// reliefM/elevationM scalar, elevation[] of numbers or {progress,y},
// or [x,z,y] control points. 0 = unknown/flat (detail shows '--').
function trackReliefM(t) {
  const scalar = num(t?.reliefM ?? t?.elevationM, 0);
  if (scalar > 0) return Math.round(scalar);
  const ys = [];
  if (Array.isArray(t?.elevation)) {
    for (const e of t.elevation) {
      const y = typeof e === 'number' ? e : num(e?.y, NaN);
      if (Number.isFinite(y)) ys.push(y);
    }
  }
  if (!ys.length && Array.isArray(t?.controlPoints)) {
    for (const p of t.controlPoints) {
      if (Array.isArray(p) && p.length > 2 && Number.isFinite(+p[2])) ys.push(+p[2]);
    }
  }
  return ys.length > 1 ? Math.round(Math.max(...ys) - Math.min(...ys)) : 0;
}

// ---------------------------------------------------------------------------
// Module state (single mounted instance)
// ---------------------------------------------------------------------------

let current = null; // { teardown() }

export function unmount() {
  if (!current) return;
  const c = current;
  current = null;
  c.teardown();
}

// ---------------------------------------------------------------------------
// Showroom studio helpers — procedural softbox environment + satin turntable
// ---------------------------------------------------------------------------

/** Soft-edged white softbox card (alpha falloff), tinted HDR by material color. */
function makeSoftboxTexture() {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    if (!g) return null;
    g.clearRect(0, 0, 128, 128);
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.52, 'rgba(255,255,255,.96)');
    grad.addColorStop(0.8, 'rgba(255,255,255,.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  } catch { return null; }
}

/** Dark satin studio disc: radial pool + subtle concentric rings, alpha rim. */
function makeTurntableTexture(maxAniso = 1) {
  if (typeof document === 'undefined') return null;
  try {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    if (!g) return null;
    const mid = size / 2;
    g.clearRect(0, 0, size, size);
    const base = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
    base.addColorStop(0, 'rgba(34,40,52,0.98)');
    base.addColorStop(0.30, 'rgba(22,27,36,0.96)');
    base.addColorStop(0.60, 'rgba(12,15,21,0.92)');
    base.addColorStop(0.82, 'rgba(6,8,12,0.74)');
    base.addColorStop(0.93, 'rgba(3,5,8,0.3)');
    base.addColorStop(1, 'rgba(3,5,8,0)');
    g.fillStyle = base;
    g.fillRect(0, 0, size, size);
    // Subtle concentric machining rings catch specular sheen while orbiting.
    for (let i = 1; i <= 22; i++) {
      const r = (i / 22) * (mid * 0.9);
      g.beginPath();
      g.arc(mid, mid, r, 0, Math.PI * 2);
      g.lineWidth = i % 4 === 0 ? 1.4 : 0.8;
      g.strokeStyle = i % 2
        ? `rgba(214,228,248,${(0.028 + (i % 4) * 0.009).toFixed(3)})`
        : 'rgba(0,0,0,0.11)';
      g.stroke();
    }
    g.beginPath();
    g.arc(mid, mid, mid * 0.9, 0, Math.PI * 2);
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(190,208,232,0.1)';
    g.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
    return tex;
  } catch { return null; }
}

/**
 * Build the procedural studio env scene (bright overhead key strip, warm/cool
 * side softboxes, dark matte room) and compile it once through PMREMGenerator.
 * Returns references for disposal; envRT is null if PMREM fails (headless).
 */
function buildStudioEnvironment(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x04060a);
  const softboxTex = makeSoftboxTexture();
  // Matte studio shell (inverted box): dark walls/floor keep reflections
  // contrasty around the bright softbox panels.
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(42, 24, 42),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(0.032, 0.039, 0.052),
      side: THREE.BackSide,
      toneMapped: false,
    }));
  room.position.set(0, 8, 0);
  envScene.add(room);
  // Low horizon band adds a faint cool gradient behind the car silhouette.
  const horizon = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 16, 1.7, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(0.06, 0.075, 0.11),
      side: THREE.BackSide,
      toneMapped: false,
    }));
  horizon.position.set(0, 1.5, 0);
  envScene.add(horizon);

  const addSoftbox = (w, h, pos, rgb, level = 1) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(rgb[0] * level, rgb[1] * level, rgb[2] * level),
      map: softboxTex || null,
      transparent: !!softboxTex,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0.8, 0);
    mesh.renderOrder = 2;
    envScene.add(mesh);
  };
  // Overhead key strip + crisp cool overhead line.
  addSoftbox(9.5, 2.1, [0, 7.2, 0.4], [1.0, 0.94, 0.84], 5.6);
  addSoftbox(7.6, 0.55, [0, 6.9, -2.8], [0.84, 0.93, 1.0], 4.2);
  // Cool left-rear softbox, warm right-front softbox, front fill, rear rim.
  addSoftbox(5.4, 3.6, [-8.6, 3.2, 2.2], [0.44, 0.68, 1.0], 3.7);
  addSoftbox(4.8, 3.0, [8.2, 2.9, -3.4], [1.0, 0.78, 0.55], 2.35);
  addSoftbox(6.4, 2.2, [0.5, 1.9, -9.0], [0.68, 0.82, 1.0], 1.55);
  addSoftbox(5.6, 2.4, [0, 3.5, 8.6], [0.58, 0.77, 1.0], 2.1);

  let pmrem = null;
  let envRT = null;
  try {
    if (typeof THREE.PMREMGenerator === 'function') {
      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(envScene, 0.04);
    }
  } catch {
    envRT = null;
    try { pmrem?.dispose?.(); } catch { /* ignore */ }
    pmrem = null;
  }
  return { envScene, envRT, pmrem, softboxTex };
}

// Hook the async GLB swap on a built car mesh: the stage renders on demand, so
// mark it dirty once the real model lands (guarded against stale meshes /
// disposed stages) and let the rAF loop draw the next frame.
function hookGlbRefresh(st, mesh) {
  const glb = mesh?.userData?.glbPromise;
  if (!glb || typeof glb.then !== 'function') return;
  glb.then(() => {
    if (!st || st.disposed || st.mesh !== mesh) return;
    // The loader hides sibling fallback parts (including the blob contact
    // shadow) when the GLB attaches; restore the shadow so the real model
    // stays planted on the showroom turntable.
    if (mesh.userData?.hasRealGLB) {
      const shadow = mesh.getObjectByName?.('blobShadow');
      if (shadow) shadow.visible = true;
    }
    st.dirty = true;
  }).catch(() => {});
}

// ---------------------------------------------------------------------------
// mount(rootEl, game, opts={mode,carId,trackId,...}) -> { unmount() }
// ---------------------------------------------------------------------------

export function mount(rootEl, game, opts = {}) {
  unmount(); // never stack two instances
  if (!rootEl) return { unmount() {} };
  game = game || {};
  if (!game.settings || typeof game.settings !== 'object') game.settings = {};
  const settings = game.settings;
  if (!settings.assists || typeof settings.assists !== 'object') {
    // Fallback only when the host passes no validated settings at all:
    // start from the canonical Racer preset (full matrix + preset id).
    settings.assists = applyAssistPreset({}, 'racer');
  }
  const last = (settings.lastConfig && typeof settings.lastConfig === 'object')
    ? settings.lastConfig : {};

  // Dedupe by id (first wins): a duplicated roster entry would otherwise
  // render two rows/cards sharing one selection state. Entries without
  // an id cannot be selected/started, so they are dropped from the list.
  const dedupeById = (list) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).filter((e) => {
      if (!e?.id || seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    });
  };
  const cars = dedupeById(CARS);
  const tracks = dedupeById(TRACKS);

  // ---- initial state: opts > lastConfig > first entries -------------------
  const pickCar = cars.find((c) => c.id === (opts.carId ?? last.carId)) || cars[0] || null;
  const pickTrack = tracks.find((t) => t.id === (opts.trackId ?? last.trackId)) || tracks[0] || null;
  const preset0 = WEATHER_PRESETS.some(([id]) => id === (opts.weatherPreset ?? last.weatherPreset))
    ? (opts.weatherPreset ?? last.weatherPreset)
    : (WEATHER_BY_VALUE[opts.weather ?? last.weather] || 'midClear');
  // lastConfig.timeClock persists as "HH:MM" string or numeric hours.
  const clockRaw = opts.timeClock ?? last.timeClock;
  const clockParsed = typeof clockRaw === 'string' && clockRaw.includes(':')
    ? num(clockRaw.split(':')[0], 13) + num(clockRaw.split(':')[1], 0) / 60
    : num(clockRaw, CLOCK_BY_ENUM[opts.timeOfDay ?? last.timeOfDay] ?? 13);

  const state = {
    mode: aliasMode(opts.mode) || aliasMode(last.mode) || 'race',
    carId: pickCar ? pickCar.id : null,
    trackId: pickTrack ? pickTrack.id : null,
    color: null,
    opponents: clamp(Math.round(num(opts.opponents ?? last.opponents, ENGINE_MAX_OPPONENTS)), 0, ENGINE_MAX_OPPONENTS),
    laps: clamp(Math.round(num(opts.laps ?? last.laps, 5)), 1, 50),
    // Round-3 mode formats (persisted through lastConfig; validated against
    // the option lists so a junk/hand-edited save falls back cleanly).
    driftTimeSec: pickAllowedNumber(opts.driftTimeSec ?? last.driftTimeSec, DRIFT_CLOCKS, 60),
    dragDistanceM: pickAllowedNumber(opts.dragDistanceM ?? last.dragDistanceM, DRAG_DISTANCES, 402.336),
    tree: DRAG_TREES.includes(opts.tree ?? last.tree) ? (opts.tree ?? last.tree) : 'pro',
    bestOf: pickAllowedNumber(opts.bestOf ?? last.bestOf, DRAG_BESTOF, 1),
    timeClock: Math.round(clamp(clockParsed, 8, 18) * 2) / 2,
    weatherPreset: preset0,
    startPos: ['last', 'random', 'pole'].includes(opts.startPos ?? last.startPos)
      ? (opts.startPos ?? last.startPos) : 'last',
    // CM Quick Drive opponent/conditions rows. Defaults = recon suggested
    // (race-setup-session.md Replicate): strength 90%, aggression 50%,
    // 22 °C, Fast grip, Same-car grid; variation ±5% spreads the field
    // below strength (game.js skill = strength − U(0, variation)).
    aiStrength: clamp(num(opts.aiStrength ?? last.aiStrength, 90), 80, 100),
    aiVariation: clamp(num(opts.aiVariation ?? last.aiVariation, 5), 0, 15),
    aiAggression: clamp(num(opts.aiAggression ?? last.aiAggression, 50), 0, 100),
    aiAggressionVariation: clamp(num(opts.aiAggressionVariation ?? last.aiAggressionVariation, 10), 0, 25),
    startRule: ['locked', 'driveThrough', 'time5', 'teleport'].includes(opts.startRule ?? last.startRule)
      ? (opts.startRule ?? last.startRule) : 'driveThrough',
    windKmh: clamp(num(opts.windKmh ?? last.windKmh, 16), 0, 40),
    windDirDeg: clamp(Math.round(num(opts.windDirDeg ?? last.windDirDeg, 225) / 45) * 45, 0, 315),
    gridType: ['sameCar', 'sameClass'].includes(opts.gridType ?? last.gridType)
      ? (opts.gridType ?? last.gridType) : 'sameCar',
    penalties: (opts.penalties ?? last.penalties) === 'off'
      || (opts.penalties ?? last.penalties) === false ? 'off' : 'casual',
    qualiMinutes: clamp(Math.round(num(opts.qualiMinutes ?? last.qualiMinutes, 10)), 1, 60),
    gripPreset: GRIP_PRESETS.some(([id]) => id === (opts.gripPreset ?? last.gripPreset))
      ? (opts.gripPreset ?? last.gripPreset) : 'fast',
    ambientC: clamp(num(opts.ambientC ?? last.ambientC, 22), 10, 36),
    groupMode: 'categories', // CM grouping tab (§7)
    carQuery: '',
    classFilter: 'all', // class filter pill (all | road | gt3 | formula | classic | drift)
    trackQuery: '',
    trackSort: storeGet('webac.trackSort','name')==='length'?'length':'name', // name|length, persisted (deep §9)
    trackCols: clamp(Math.round(num(storeGet('webac.trackCols', 2), 2)), 1, 3),
  };
  state.color = validColor(pickCar, opts.color ?? last.color);
  const favCars = new Set(storeGet('webac.favCars', []));
  const carRatings = storeGet('webac.carRatings', {});
  // Class filter pill ids are built once from the live roster in the five
  // shipped class order (extras appended alphabetically); their counts are
  // refreshed on every renderCars() pass so the 48-car roster stays accurate.
  const rosterClasses = [...new Set(cars.map((c) => carClass(c)).filter(Boolean))];
  const classFilterIds = [
    ...CLASS_FILTER_ORDER.filter((id) => rosterClasses.includes(id)),
    ...rosterClasses.filter((id) => !CLASS_FILTER_ORDER.includes(id))
      .sort((a, b) => a.localeCompare(b)),
  ];
  let stage = null;       // hero/showroom 3D stage (lazy, one renderer)
  let showroomEl = null;  // full-screen showroom overlay (lazy)
  const showroom = { open: false, env: 'standard' };

  function validColor(car, color) {
    const palette = carColors(car);
    return palette.includes(color) ? color : palette[0];
  }
  const car = () => cars.find((c) => c.id === state.carId) || cars[0] || null;
  const track = () => tracks.find((t) => t.id === state.trackId) || tracks[0] || null;
  const weatherValue = () =>
    (WEATHER_PRESETS.find(([id]) => id === state.weatherPreset) || [])[2] || 'clear';
  const oppCap = () => {
    const pits = trackPitBoxes(track());
    return pits > 1 ? Math.min(ENGINE_MAX_OPPONENTS, pits - 1) : ENGINE_MAX_OPPONENTS;
  };

  // ---- persistence + preview hooks (all defensive) ------------------------
  function persist() {
    settings.lastConfig = {
      mode: state.mode, carId: state.carId, trackId: state.trackId,
      color: state.color, opponents: state.opponents, laps: state.laps,
      timeOfDay: enumForClock(state.timeClock), weather: weatherValue(),
      // Extras so the exact AC form restores as left (settings.js validates
      // and keeps every one of these across reload).
      timeClock: clockLabel(state.timeClock), weatherPreset: state.weatherPreset,
      startPos: state.startPos,
      aiStrength: state.aiStrength, aiVariation: state.aiVariation,
      aiAggression: state.aiAggression, aiAggressionVariation: state.aiAggressionVariation,
      startRule: state.startRule, windKmh: state.windKmh, windDirDeg: state.windDirDeg,
      gridType: state.gridType,
      penalties: state.penalties, qualiMinutes: state.qualiMinutes,
      gripPreset: state.gripPreset, ambientC: state.ambientC,
      // Round-3 mode formats (drift clock / drag distance, tree, series
      // length). settings.js keeps extra lastConfig keys through its
      // bounded unknown-key pass, so they restore across reloads.
      driftTimeSec: state.driftTimeSec, dragDistanceM: state.dragDistanceM,
      tree: state.tree, bestOf: state.bestOf,
    };
    try { game.saveSettings?.(); } catch { /* persistence is best-effort */ }
  }
  function previewCar() {
    try { game.previewCar?.(state.carId, state.color); } catch { /* optional hook */ }
  }
  function previewTrack() {
    try { game.previewTrack?.(state.trackId); } catch { /* optional hook */ }
  }

  // ---- DOM ----------------------------------------------------------------
  const style = document.createElement('style');
  style.dataset.webacSelect = '1';
  style.textContent = CSS;
  document.head.appendChild(style);

  rootEl.innerHTML = `
  <div class="sel-root" role="region" aria-label="Car, track and race setup">
    <header class="sel-chrome">
      <button type="button" class="sel-back" data-act="back"
        aria-label="Back to main menu">&larr;</button>
      <div class="sel-crumb"><strong>single</strong> <span>quick drive</span></div>
      <nav class="sel-micro" aria-label="Sections">
        <span class="is-on">Drive</span><span>Lap Times</span><span>Results</span>
        <span>Media</span><span>Content</span><span>Server</span>
        <span>Settings</span><span>About</span>
      </nav>
      <div class="sel-counts">${cars.length} cars &middot; ${tracks.length} layouts</div>
    </header>

    <main class="sel-main">
      <!-- Cars: CM modal picker — hero panel over grouped list -->
      <section class="sel-col sel-cars" aria-label="Cars">
        <div class="sel-hero" data-role="hero"></div>
        <div class="sel-filter-row">
          <div class="sel-filter-cats" role="group" aria-label="Group cars by">
            ${GROUP_MODES.map(([id, label]) => `
              <button type="button" class="sel-group-tab" data-group="${id}"
                aria-pressed="${id === 'categories'}">${label}</button>`).join('')}
          </div>
          <div class="sel-class-pills" data-role="class-pills" role="group"
            aria-label="Filter cars by class">
            ${['all', ...classFilterIds].map((id) => `
              <button type="button" class="sel-class-pill${id === 'all' ? ' is-on' : ''}"
                data-class-filter="${esc(id)}" data-label="${esc(classFilterLabel(id))}"
                aria-pressed="${id === 'all'}">${esc(classFilterLabel(id))} (${id === 'all' ? cars.length : 0})</button>`).join('')}
          </div>
          <label class="sel-car-filter">Filter:
            <input type="search" data-role="car-search"
              aria-label="Filter cars by name, brand, class, year or id">
          </label>
        </div>
        <div class="sel-scroll sel-car-list" data-role="car-list" role="listbox"
          aria-label="Car list"></div>
        <p class="sel-foot-count" data-role="car-count"></p>
      </section>

      <!-- Tracks: CM-Linux card grid + detail strip -->
      <section class="sel-col sel-tracks" aria-label="Tracks">
        <div class="sel-track-head">
          <h2 class="sel-choose">Choose a track</h2>
          <input type="search" class="sel-search" data-role="track-search"
            placeholder="Search tracks..." aria-label="Search tracks">
          <span class="sel-layouts" data-role="track-count"></span>
          <button type="button" class="sel-head-btn" data-act="view"
            data-role="view-btn" aria-label="Cycle track grid columns">View: Grid &middot; 2 &#9662;</button>
          <button type="button" class="sel-head-btn" data-act="sort"
            data-role="sort-btn" aria-label="Cycle track sort">Sort: Name &uarr;</button>
          <button type="button" class="sel-head-btn" data-act="back">Close</button>
        </div>
        <div class="sel-scroll sel-track-grid" data-role="track-grid"></div>
        <div class="sel-track-detail" data-role="track-detail"></div>
      </section>

      <!-- Race setup: CM Quick Drive rows -->
      <aside class="sel-col sel-setup" aria-label="Race setup">
        <h2 class="sel-setup-title">Quick Drive</h2>
        <div class="sel-modes" role="tablist" aria-label="Race mode">
          ${MODES.map((m) => `
            <button type="button" role="tab" class="sel-mode" data-mode="${m.id}"
              aria-selected="false">${esc(m.label)}</button>`).join('')}
        </div>
        <p class="sel-blurb" data-role="mode-blurb"></p>
        <div class="sel-scroll sel-setup-body">
          <div class="sel-group" data-role="race-fields">
            <div class="sel-field" data-role="laps-field">
              <label class="sel-field-label" for="sel-laps"
                data-role="laps-label">Race duration: 5 laps</label>
              <input id="sel-laps" class="sel-range" type="range" min="1" max="50" step="1"
                data-role="laps" aria-label="Race duration in laps">
            </div>
            <!-- Drag format (round-3): replaces the laps row; opponents are
                 locked to 1 (heads-up) in renderSetup/start. -->
            <div class="sel-group" data-role="drag-fields" hidden>
              <div class="sel-field">
                <label class="sel-field-label" for="sel-drag-distance">Distance:</label>
                <select id="sel-drag-distance" class="sel-select" data-role="drag-distance"
                  aria-label="Drag distance">
                  ${DRAG_DISTANCES.map((m) =>
                    `<option value="${m}">${esc(dragDistanceOption(m))}</option>`).join('')}
                </select>
              </div>
              <div class="sel-field">
                <label class="sel-field-label" for="sel-drag-tree">Start tree:</label>
                <select id="sel-drag-tree" class="sel-select" data-role="drag-tree"
                  aria-label="Start tree">
                  <option value="pro">Pro tree — 0.400 s ambers</option>
                  <option value="sportsman">Sportsman tree — 0.500 s steps</option>
                </select>
              </div>
              <div class="sel-field">
                <label class="sel-field-label" for="sel-drag-bestof">Series:</label>
                <select id="sel-drag-bestof" class="sel-select" data-role="drag-bestof"
                  aria-label="Drag series length">
                  ${DRAG_BESTOF.map((n) =>
                    `<option value="${n}">${n === 1 ? '1 — single run' : `Best of ${n}`}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="sel-field" data-role="quali-field" hidden>
              <label class="sel-field-label" for="sel-quali"
                data-role="quali-label">Qualifying duration: 10 min</label>
              <input id="sel-quali" class="sel-range" type="range" min="1" max="60" step="1"
                data-role="quali-minutes" aria-label="Qualifying duration in minutes">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-ai-strength"
                data-role="ai-strength-label">Opponents strength: 90.0&plusmn;5.0%</label>
              <input id="sel-ai-strength" class="sel-range" type="range" min="80" max="100" step="0.5"
                data-role="ai-strength" aria-label="Opponents strength percent, 80 to 100">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-ai-variation"
                data-role="ai-variation-label">Strength variation: &plusmn;5.0%</label>
              <input id="sel-ai-variation" class="sel-range" type="range" min="0" max="15" step="0.5"
                data-role="ai-variation" aria-label="Opponents strength variation percent">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-opp"
                data-role="opp-label">11 opponents</label>
              <input id="sel-opp" class="sel-range" type="range" min="0"
                max="${ENGINE_MAX_OPPONENTS}" step="1"
                data-role="opp" aria-label="Number of opponents">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-ai-aggression"
                data-role="ai-aggression-label">Opponents aggression: 50%</label>
              <input id="sel-ai-aggression" class="sel-range" type="range" min="0" max="100" step="1"
                data-role="ai-aggression" aria-label="Opponents aggression percent">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-ai-agg-var"
                data-role="ai-aggression-variation-label">Aggression variation: &plusmn;10%</label>
              <input id="sel-ai-agg-var" class="sel-range" type="range" min="0" max="25" step="1"
                data-role="ai-aggression-variation" aria-label="Opponents aggression variation percent">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-gridtype">Grid type:</label>
              <select id="sel-gridtype" class="sel-select" data-role="grid-type"
                aria-label="Grid type">
                <option value="sameCar">Same car</option>
                <option value="sameClass">Same class</option>
              </select>
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-startpos">Starting position:</label>
              <select id="sel-startpos" class="sel-select" data-role="startpos"
                aria-label="Starting position">
                <option value="last">Last</option>
                <option value="random">Random</option>
                <option value="pole">Pole position</option>
              </select>
            </div>
            <button type="button" class="sel-toggle" data-penalties aria-pressed="true">
              <span class="sel-check" aria-hidden="true"></span>
              <span>Penalties</span>
            </button>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-jumpstart">Penalty for jump start</label>
              <select id="sel-jumpstart" class="sel-select" data-role="jump-start"
                aria-label="Penalty for jump start">
                <option value="locked">Disabled</option>
                <option value="driveThrough">Drive-through</option>
                <option value="time5">+5 seconds</option>
                <option value="teleport">Teleport to pits</option>
              </select>
            </div>
          </div>
          <p class="sel-solo-note" data-role="solo-note" hidden>
            Solo session — open running, no grid. Quit from the pause menu when done.</p>
          <div class="sel-field" data-role="drift-field" hidden>
            <label class="sel-field-label" for="sel-drift-clock"
              data-role="drift-clock-label">Drift clock: 60 seconds</label>
            <select id="sel-drift-clock" class="sel-select" data-role="drift-clock"
              aria-label="Drift session clock">
              ${DRIFT_CLOCKS.map((s) =>
                `<option value="${s}">${s === 0 ? 'Open (no clock)' : `${s} seconds`}</option>`).join('')}
            </select>
          </div>

          <div class="sel-group">
            <div class="sel-field">
              <label class="sel-field-label" for="sel-time"
                data-role="time-label">Time: 13:00</label>
              <input id="sel-time" class="sel-range" type="range" min="8" max="18" step="0.5"
                data-role="time" aria-label="Time of day, 08:00 to 18:00">
              <div class="sel-ticks" aria-hidden="true"><span>08:00</span><span>13:00</span><span>18:00</span></div>
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-weather">Weather:</label>
              <select id="sel-weather" class="sel-select" data-role="weather"
                aria-label="Weather preset">
                ${WEATHER_PRESETS.map(([id, label]) =>
                  `<option value="${id}">${label}</option>`).join('')}
              </select>
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-grip">Track:</label>
              <select id="sel-grip" class="sel-select" data-role="grip"
                aria-label="Track surface grip preset">
                ${GRIP_PRESETS.map(([id, label]) =>
                  `<option value="${id}">${label}</option>`).join('')}
              </select>
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-air-temp"
                data-role="air-temp-label">Temperature: 22.0 &deg;C</label>
              <input id="sel-air-temp" class="sel-range" type="range" min="10" max="36" step="0.5"
                data-role="air-temp" aria-label="Air temperature in degrees Celsius">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-wind"
                data-role="wind-label">Wind: 16.0 km/h SW</label>
              <input id="sel-wind" class="sel-range" type="range" min="0" max="40" step="0.5"
                data-role="wind" aria-label="Wind speed in kilometres per hour">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-wind-dir">Wind direction:</label>
              <select id="sel-wind-dir" class="sel-select" data-role="wind-dir"
                aria-label="Wind direction">
                ${['N','NE','E','SE','S','SW','W','NW'].map((d, i) =>
                  `<option value="${i * 45}">${d}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="sel-group">
            <span class="sel-group-label">Assists</span>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-preset">Preset:</label>
              <select id="sel-preset" class="sel-select" data-role="assist-preset"
                aria-label="Assists preset">
                ${Object.entries(ASSIST_PRESETS).map(([id, p]) =>
                  `<option value="${id}">${p.label}</option>`).join('')}
                <option value="custom">Custom</option>
              </select>
            </div>
            ${ASSISTS.map(([key, label]) => `
              <button type="button" class="sel-toggle" data-assist="${key}" aria-pressed="false">
                <span class="sel-check" aria-hidden="true"></span>
                <span>${label}</span>
              </button>`).join('')}
            <div class="sel-field">
              <label class="sel-field-label" for="sel-stab"
                data-role="stab-label">Stability control: 50%</label>
              <input id="sel-stab" class="sel-range" type="range" min="0" max="100" step="5"
                data-role="stability" aria-label="Stability control percent">
            </div>
          </div>
        </div>
      </aside>
    </main>

    <footer class="sel-foot">
      <div class="sel-summary" data-role="summary" aria-live="polite"></div>
      <div class="sel-keys" aria-hidden="true">
        <kbd>Enter</kbd> Pick &nbsp;<kbd>Esc</kbd> Close &nbsp;<kbd>X</kbd> Sort
        &nbsp;<kbd>/</kbd> Search &nbsp;<kbd>V</kbd> View
      </div>
      <button type="button" class="sel-go" data-act="start">Go!</button>
    </footer>
  </div>`;

  const q = (sel) => rootEl.querySelector(sel);
  const qa = (sel) => [...rootEl.querySelectorAll(sel)];
  const heroEl = q('[data-role="hero"]');
  const carList = q('[data-role="car-list"]');
  const trackGrid = q('[data-role="track-grid"]');

  // ---- hero: selected-car panel (CM modal picker) ---------------------------
  function renderHero() {
    const c = car();
    if (!c) { heroEl.innerHTML = '<p class="sel-empty">No cars available.</p>'; return; }
    const power = carPower(c); const torque = carTorque(c);
    const mass = carMass(c); const top = carTop(c); const accel = carAccel(c);
    // CM modal one-line spec string, units glued: "570bhp, 540Nm, 1573kg, …"
    const specBits = [
      power ? `${Math.round(power)}bhp` : '',
      torque ? `${Math.round(torque)}Nm` : '',
      mass ? `${Math.round(mass)}kg` : '',
      power && mass ? `${(power / mass).toFixed(2)} hp/kg` : '',
      top ? `${Math.round(top)}km/h` : '',
      accel ? `${accel.toFixed(1)}s 0-100` : '',
    ].filter(Boolean).join(', ');
    const tags = carTags(c);
    const fav = favCars.has(c.id);
    const rating = Math.round(carRatings[c.id] || 0);
    // Colour swatches (CM livery strip form; roster carries colours, not
    // named skins yet — labelled Colour, no invented number plates).
    const swatches = carColors(c).map((hex, i) => `
      <button type="button" class="sel-swatch${hex === state.color ? ' is-on' : ''}"
        data-swatch="${esc(hex)}" style="background:${esc(hex)}"
        aria-label="Colour ${i + 1}, ${esc(hex)}" aria-pressed="${hex === state.color}"></button>`).join('');
    const kv = (k, v) => `<div class="sel-kv"><span>${k}:</span><strong>${esc(v === '' || v == null ? MISSING : v)}</strong></div>`;
    const stars = [1, 2, 3, 4, 5].map((n) => `
      <button type="button" class="sel-star${n <= rating ? ' is-on' : ''}" data-rate="${n}"
        aria-label="Rate ${n} star${n > 1 ? 's' : ''}" aria-pressed="${n === rating}">&#9733;</button>`).join('');
    heroEl.innerHTML = `
      <div class="sel-hero-head">
        <span class="sel-brand-badge" aria-hidden="true">${esc(String(c.brand || c.name || '?')[0])}</span>
        <h1 class="sel-hero-name">${esc(carName(c))}</h1>
        <button type="button" class="sel-bookmark${fav ? ' is-fav' : ''}" data-fav
          aria-pressed="${fav}" aria-label="${fav ? 'Remove from' : 'Add to'} favourites"
          title="Favourite"></button>
      </div>
      <div class="sel-livery-strip" role="group" aria-label="Colour">${swatches}</div>
      <div class="sel-hero-void" data-role="hero-void">
        ${carSilhouette(carClass(c), state.color, 'sel-hero-svg')}
        <button type="button" class="sel-hero-nav is-prev" data-camera-cycle
          aria-label="Cycle camera angle" title="Camera">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.6"/><path d="M8.5 7l1.6-2.6h3.8L15.5 7"/></svg>
        </button>
        <button type="button" class="sel-hero-nav is-next" data-showroom-open
          aria-label="Open showroom" title="Showroom">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16l1.8-5.2A2 2 0 0 1 6.7 9.4h10.6a2 2 0 0 1 1.9 1.4L21 16v3.4h-2.6v-1.9H5.6v1.9H3z"/><circle cx="7.4" cy="14.6" r="1.15"/><circle cx="16.6" cy="14.6" r="1.15"/></svg>
        </button>
      </div>
      <div class="sel-tags">${tags.map((t) => `<span class="sel-tag">${esc(t)}</span>`).join('')}
        <span class="sel-rating"><span>Rating:</span><span class="sel-stars" role="group"
          aria-label="Your rating">${stars}</span></span></div>
      <div class="sel-spec-band">
        <div class="sel-kv-grid">
          ${kv('Brand', c.brand)}${kv('Country', carCountry(c))}
          ${kv('Class', classLabel(c).toLowerCase())}${kv('Year', c.year)}
          ${kv('Parent', 'None')}${kv('Author', 'WEB-AC')}
        </div>
        ${specBits ? `<div class="sel-spec-line"><span>Specs:</span><strong>${esc(specBits)}</strong></div>` : ''}
        <p class="sel-hero-desc">${esc(carDesc(c))}</p>
        <div class="sel-graph-wrap">
          <span class="sel-graph-label">Power graph:</span>
          ${powerGraph(c)}
        </div>
      </div>`;
    syncStage(); // mount/refresh the 3D hero over the SVG fallback
    if (showroom.open) renderShowroomInfo();
  }

  // ---- car list (CM picker rail: group headings, blue selected bar) ---------
  function carRow(c) {
    const selected = c.id === state.carId;
    const rating = Math.round(carRatings[c.id] || 0);
    // CM row: name only; rating dots + bookmark glyph, green owned dot on
    // unselected rows only (deep §2).
    const meta = [classLabel(c), c.year || '', carPower(c) ? `${Math.round(carPower(c))} bhp` : '']
      .filter(Boolean).join(' · ');
    return `
    <div class="sel-car-row${selected ? ' is-selected' : ''}" data-car-card="${esc(c.id)}"
      data-nav="cars" tabindex="0" role="option" aria-selected="${selected}"
      title="${esc(carName(c))} — ${esc(meta)}"
      aria-label="${esc(carName(c))}, ${esc(meta)}${favCars.has(c.id) ? ', favourite' : ''}">
      <span class="sel-car-row-name">${esc(carName(c))}</span>
      ${rating ? `<span class="sel-car-row-dots" aria-hidden="true">${'•'.repeat(rating)}</span>` : ''}
      ${favCars.has(c.id) ? '<span class="sel-row-bookmark" aria-hidden="true"></span>' : ''}
      <span class="sel-owned" aria-hidden="true"></span>
    </div>`;
  }

  function groupKeysFor(c) {
    switch (state.groupMode) {
      case 'brands': return [c.brand || MISSING];
      case 'countries': return [carCountry(c) || MISSING];
      case 'dlcs': return [packOf(c)];
      case 'tags': return carTags(c).map((t) => t.replace(/^#/, ''));
      case 'ratings':
        if (favCars.has(c.id)) return ['Favourites'];
        return [carRatings[c.id] ? `${Math.round(carRatings[c.id])} stars` : 'Unrated'];
      case 'all': return ['All cars'];
      default: return [classLabel(c)]; // categories
    }
  }

  function filteredCarSets() {
    const searchMatches = cars.filter((c) => matchesQuery(
      [carName(c), c.brand, c.name, c.id, classLabel(c), carClass(c), carCountry(c),
       c.year, c.drivetrain, packOf(c), carTags(c).join(' ')].join(' '),
      state.carQuery));
    if (state.classFilter !== 'all' && !classFilterIds.includes(state.classFilter)) {
      state.classFilter = 'all';
    }
    const visible = state.classFilter === 'all'
      ? searchMatches
      : searchMatches.filter((c) => carClass(c) === state.classFilter);
    return { searchMatches, visible };
  }

  function renderCars({ resetScroll = false } = {}) {
    const prevTop = carList.scrollTop;
    // Search first: the class pills show live counts for the current query
    // (All (48) on the unfiltered roster; per-class totals while typing).
    const { searchMatches, visible } = filteredCarSets();
    const classCounts = new Map();
    for (const c of searchMatches) {
      const cls = carClass(c);
      classCounts.set(cls, (classCounts.get(cls) || 0) + 1);
    }
    qa('[data-class-filter]').forEach((b) => {
      const id = b.dataset.classFilter;
      const count = id === 'all' ? searchMatches.length : (classCounts.get(id) || 0);
      b.textContent = `${b.dataset.label} (${count})`;
      const on = id === state.classFilter;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (!visible.length) {
      const filtered = !!state.carQuery.trim() || state.classFilter !== 'all';
      const target = state.carQuery.trim()
        ? `&ldquo;${esc(state.carQuery)}&rdquo;`
        : (state.classFilter !== 'all' ? 'this class' : '');
      carList.innerHTML = `<p class="sel-empty sel-empty-cars">${filtered
        ? `No cars match ${target}.`
        : 'No cars available.'}${filtered
        ? '<button type="button" class="sel-head-btn" data-act="clear-car-filters">Clear filters</button>'
        : ''}</p>`;
    } else {
      const groups = new Map();
      for (const c of visible) for (const k of groupKeysFor(c)) {
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(c);
      }
      // Known category/rating order first, then any group the roster
      // actually produced (new class, '--', ...) alphabetically — the old
      // fixed order silently dropped cars of an unlisted class.
      const known = state.groupMode === 'categories'
        ? ['Street', 'GT3', 'GT2', 'GT4', 'GTE', 'Cup', 'Touring', 'TCR',
           'Prototype', 'LMP', 'Hypercar', 'Formula', 'Classic', 'Drift', 'Rally']
        : state.groupMode === 'ratings'
          ? ['Favourites', '5 stars', '4 stars', '3 stars', '2 stars', '1 stars', 'Unrated']
          : [];
      const order = [...known.filter((k) => groups.has(k)),
        ...[...groups.keys()].filter((k) => !known.includes(k))
          .sort((a, b) => a.localeCompare(b))];
      carList.innerHTML = order.map((k) => {
        const rows = [...groups.get(k)].sort((a, b) =>
          carName(a).localeCompare(carName(b), undefined, { sensitivity: 'base' }));
        return `<div class="sel-group-head">${esc(k)} (${rows.length})</div>${rows.map(carRow).join('')}`;
      }).join('');
    }
    qa('[data-group]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.group === state.groupMode)));
    q('[data-role="car-count"]').textContent = visible.length === cars.length
      ? `${cars.length} car${cars.length === 1 ? '' : 's'}`
      : `${visible.length} of ${cars.length} cars`;
    if (resetScroll) carList.scrollTop = 0;
    else if (carList.scrollTop !== prevTop) carList.scrollTop = prevTop;
  }

  // ---- track cards (CM-Linux grid) + detail strip ---------------------------
  // Layouts of this venue actually in the roster (same folder/venue):
  // the badge must reflect selectable content, not the venue's AC layout
  // count — Silverstone layoutCount 4 with one entry shipped is not
  // "4 layouts" here. The venue count stays in the detail strip.
  function rosterLayouts(t) {
    const key = t.folder || t.venue || t.id;
    return tracks.filter((x) => (x.folder || x.venue || x.id) === key).length;
  }

  function trackCard(t) {
    const selected = t.id === state.trackId;
    const pts = trackPoints(t);
    const lengthM = trackLengthM(t) || Math.round(perimeterKm(pts) * 1000);
    const layouts = rosterLayouts(t);
    const meta = [t.country || MISSING, fmtM(lengthM),
      trackLayout(t), directionLabel(t)].filter(Boolean).join(' · ');
    return `
    <article class="sel-track${selected ? ' is-selected' : ''}" data-track-card="${esc(t.id)}"
      data-nav="tracks" tabindex="0" role="button" aria-pressed="${selected}"
      title="${esc(t.name || trackName(t))} — ${esc(meta)}"
      aria-label="${esc(trackName(t))}, ${esc(meta)}">
      <div class="sel-track-preview">
        ${trackPreview(t)}
        ${layouts > 1 ? `<span class="sel-layout-badge">${layouts} layouts</span>` : ''}
        <span class="sel-outline-chip">${trackSvg(pts, t.outlineOrient, t.startProgress)}</span>
      </div>
      <div class="sel-track-name">${esc(trackName(t))}</div>
      <div class="sel-track-meta">${esc(t.country || MISSING)} &middot; ${esc(fmtM(lengthM))}</div>
    </article>`;
  }

  function renderTracks() {
    const visible = tracks.filter((t) => matchesQuery(
      [t.name, t.shortName, t.venue, t.country, t.city, t.folder, t.id,
       trackLayout(t), directionLabel(t), t.scenery,
       ...(Array.isArray(t.tags) ? t.tags : []),
       ...(Array.isArray(t.corners) ? t.corners.map((c) => c?.name) : [])]
        .join(' '),
      state.trackQuery));
    // Length sort: longest first, missing length last, name tie-break.
    // Name sort is accent-insensitive (Nürburgring under N).
    const byName = (a, b) =>
      trackName(a).localeCompare(trackName(b), undefined, { sensitivity: 'base' });
    visible.sort(state.trackSort === 'length'
      ? (a, b) => (trackLengthM(b) || -1) - (trackLengthM(a) || -1) || byName(a, b)
      : byName);
    trackGrid.innerHTML = visible.length
      ? visible.map(trackCard).join('')
      : `<p class="sel-empty">No tracks match &ldquo;${esc(state.trackQuery)}&rdquo;.
           <button type="button" class="sel-head-btn" data-act="clear-track-search">Clear search</button></p>`;
    // CM-Linux count is the library total, not the filtered count (deep §4).
    q('[data-role="track-count"]').textContent =
      `${tracks.length} layout${tracks.length === 1 ? '' : 's'}`;
    trackGrid.style.gridTemplateColumns = `repeat(${state.trackCols},minmax(0,1fr))`;
    q('[data-role="view-btn"]').innerHTML = `View: Grid &middot; ${state.trackCols} &#9662;`;
    q('[data-role="sort-btn"]').innerHTML =
      state.trackSort === 'length' ? 'Sort: Length &darr;' : 'Sort: Name &uarr;';
    renderTrackDetail();
  }

  function renderTrackDetail() {
    const t = track();
    const el = q('[data-role="track-detail"]');
    if (!t) { el.innerHTML = ''; return; }
    const lengthM = trackLengthM(t);
    const pits = trackPitBoxes(t);
    const width = num(t.width, 0);
    const relief = trackReliefM(t);
    const inGame = rosterLayouts(t);
    const venueLayouts = num(t.layoutCount, 0);
    const corners = Array.isArray(t.corners) ? t.corners.map((c) => c.name).filter(Boolean) : [];
    const tags = Array.isArray(t.tags) ? t.tags : [];
    // Stat boxes / detail rows always render; missing fields show '--'
    // instead of collapsing the strip (round2 T9-A4).
    const box = (label, value) =>
      `<div class="sel-stat-box"><span>${label}</span><strong>${esc(value || MISSING)}</strong></div>`;
    const row = (label, value) =>
      `<div class="sel-detail-row"><span>${label}</span><strong>${esc(value || MISSING)}</strong></div>`;
    const cityCountry = [t.city, t.country].filter(Boolean).join(', ');
    const banking = Array.isArray(t.banking) && t.banking.length
      ? t.banking.map((b) => `${b.corner || 'corner'} ${num(b.degrees, 0)}°`).join(' · ')
      : '';
    el.innerHTML = `
      <div class="sel-detail-head">
        <span class="sel-detail-label">Track</span>
        <strong>${esc(trackName(t))}</strong>
      </div>
      <div class="sel-detail-sub">${esc(cityCountry || MISSING)}</div>
      <div class="sel-detail-sub">${esc(fmtM(lengthM))} &middot; ${pits ? `${pits} pit boxes` : `${MISSING} pit boxes`}</div>
      <div class="sel-stat-boxes">
        ${box('Length', fmtM(lengthM))}
        ${box('Pit Boxes', pits || '')}
        ${box('Width', width ? `${width} m` : '')}
        ${box('Direction', directionLabel(t))}
      </div>
      <div class="sel-detail-section">Details</div>
      ${t.venue && t.venue !== trackName(t) ? row('Venue', t.venue) : ''}
      ${row('Country', t.country)}${row('City', t.city)}
      ${row('Layouts', `${inGame} in game${trackLayout(t) ? ` (${trackLayout(t)})` : ''}`
        + (venueLayouts > inGame ? ` · ${venueLayouts} at venue` : ''))}
      ${row('Relief', relief ? `${relief} m` : '')}
      ${banking ? row('Banking', banking) : ''}
      ${row('Folder', t.folder)}
      ${tags.length ? `<div class="sel-tags">${tags.map((n) =>
        `<span class="sel-tag">${esc(n)}</span>`).join('')}</div>` : ''}
      ${t.desc ? `<div class="sel-detail-section">About</div>
        <p class="sel-detail-desc">${esc(t.desc)}</p>` : ''}
      <div class="sel-detail-section">Corners</div>
      <p class="sel-detail-corners">${corners.length
        ? corners.map(esc).join(' &middot; ') : MISSING}</p>`;
  }

  // ---- setup / summary --------------------------------------------------------
  function renderSetup() {
    qa('[data-mode]').forEach((b) => {
      const on = b.dataset.mode === state.mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    q('[data-role="mode-blurb"]').textContent =
      (MODES.find((m) => m.id === state.mode) || {}).blurb || '';

    const solo = SOLO_MODES.has(state.mode);
    const drag = state.mode === 'drag';
    q('[data-role="race-fields"]').hidden = solo;
    q('[data-role="solo-note"]').hidden = !solo;
    // Solo note text per mode: drift and time attack are scored runs that
    // end on the clock / completion, not open hotlap-style sessions.
    q('[data-role="solo-note"]').textContent = state.mode === 'drift'
      ? 'Solo drift trial — no grid, no traffic. The drift clock, lap cap or '
        + 'finishing the run ends the session; quit from the pause menu when done.'
      : state.mode === 'timeattack'
        ? 'Solo time attack — no grid, no traffic. Three scoring gates per lap; '
          + 'lap 1 calibrates. Quit from the pause menu when done.'
        : 'Solo session — open running, no grid. Quit from the pause menu when done.';
    q('[data-role="drift-field"]').hidden = state.mode !== 'drift';
    q('[data-role="drift-clock"]').value = String(state.driftTimeSec);
    q('[data-role="drift-clock-label"]').textContent = state.driftTimeSec > 0
      ? `Drift clock: ${state.driftTimeSec} seconds`
      : 'Drift clock: open (no clock)';

    // Drag: the laps row is replaced by Distance / Start tree / Series; the
    // opponents slider stays visible but locked to 1 (heads-up, two cars).
    q('[data-role="laps-field"]').hidden = drag;
    q('[data-role="drag-fields"]').hidden = !drag;
    q('[data-role="drag-distance"]').value = String(state.dragDistanceM);
    q('[data-role="drag-tree"]').value = state.tree;
    q('[data-role="drag-bestof"]').value = String(state.bestOf);

    state.opponents = clamp(state.opponents, 0, oppCap());
    const pits = trackPitBoxes(track());
    const opp = q('[data-role="opp"]');
    opp.max = String(oppCap());
    opp.disabled = drag;
    opp.value = String(drag ? 1 : state.opponents);
    q('[data-role="opp-label"]').textContent = drag
      ? '1 opponent (locked — heads-up drag)'
      : `${state.opponents} opponent${state.opponents === 1 ? '' : 's'}`
        + ` (max ${oppCap()}${pits ? ` · ${pits} pit boxes` : ''})`;

    q('[data-role="laps"]').value = String(state.laps);
    q('[data-role="laps-label"]').textContent =
      `Race duration: ${state.laps} lap${state.laps === 1 ? '' : 's'}`;
    // Weekend = qualifying session (director qualiMinutes) then the race
    // above; the row only exists in that mode, CM-contextual style.
    q('[data-role="quali-field"]').hidden = state.mode !== 'quali';
    q('[data-role="quali-minutes"]').value = String(state.qualiMinutes);
    q('[data-role="quali-label"]').textContent =
      `Qualifying duration: ${state.qualiMinutes} min`;
    q('[data-role="ai-strength"]').value = String(state.aiStrength);
    q('[data-role="ai-strength-label"]').textContent =
      `Opponents strength: ${state.aiStrength.toFixed(1)}±${state.aiVariation.toFixed(1)}%`;
    q('[data-role="ai-variation"]').value = String(state.aiVariation);
    q('[data-role="ai-variation-label"]').textContent =
      `Strength variation: ±${state.aiVariation.toFixed(1)}%`;
    q('[data-role="ai-aggression"]').value = String(state.aiAggression);
    q('[data-role="ai-aggression-label"]').textContent =
      `Opponents aggression: ${Math.round(state.aiAggression)}±${Math.round(state.aiAggressionVariation)}%`;
    q('[data-role="ai-aggression-variation"]').value = String(state.aiAggressionVariation);
    q('[data-role="ai-aggression-variation-label"]').textContent =
      `Aggression variation: ±${Math.round(state.aiAggressionVariation)}%`;
    q('[data-role="jump-start"]').value = state.startRule;
    q('[data-role="grid-type"]').value = state.gridType;
    q('[data-role="startpos"]').value = state.startPos;
    const pen = q('[data-penalties]');
    pen.classList.toggle('is-on', state.penalties !== 'off');
    pen.setAttribute('aria-pressed', String(state.penalties !== 'off'));

    q('[data-role="time"]').value = String(state.timeClock);
    q('[data-role="time-label"]').textContent = `Time: ${clockLabel(state.timeClock)}`;
    q('[data-role="weather"]').value = state.weatherPreset;
    q('[data-role="grip"]').value = state.gripPreset;
    q('[data-role="air-temp"]').value = String(state.ambientC);
    q('[data-role="air-temp-label"]').textContent =
      `Temperature: ${state.ambientC.toFixed(1)} °C`;
    q('[data-role="wind"]').value = String(state.windKmh);
    q('[data-role="wind-label"]').textContent =
      `Wind: ${state.windKmh.toFixed(1)} km/h ${['N','NE','E','SE','S','SW','W','NW'][Math.round(state.windDirDeg / 45) % 8]}`;
    q('[data-role="wind-dir"]').value = String(state.windDirDeg);

    // Derived from the canonical matrix imported from core/settings.js:
    // any manual row change that stops matching a preset shows Custom.
    q('[data-role="assist-preset"]').value = assistPresetFor(settings.assists);
    qa('[data-assist]').forEach((b) => {
      const on = !!settings.assists[b.dataset.assist];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const stab = Math.round(clamp(num(settings.assists.stability, 0.5), 0, 1) * 100);
    q('[data-role="stability"]').value = String(stab);
    q('[data-role="stab-label"]').textContent =
      `Stability control: ${stab ? `${stab}%` : 'Off'}`;

    const c = car(); const t = track();
    const modeLabel = (MODES.find((m) => m.id === state.mode) || {}).label || state.mode;
    const wxLabel = (WEATHER_PRESETS.find(([id]) => id === state.weatherPreset) || [])[1] || '';
    q('[data-role="summary"]').innerHTML =
      `<span class="sel-sum-dot" style="background:${esc(state.color)}"></span>` +
      `<strong>${esc(c ? carName(c) : '—')}</strong>` +
      `<span class="sel-sum-sep">/</span>${esc(t ? trackName(t) : '—')}` +
      `<span class="sel-sum-sep">/</span>${esc(modeLabel)}` +
      (solo
        ? ` &middot; solo${state.mode === 'drift'
          ? ` &middot; ${state.driftTimeSec > 0 ? `${state.driftTimeSec}s clock` : 'open clock'}`
          : ''}`
        : drag
          ? ` &middot; ${esc(dragDistanceLabel(state.dragDistanceM))} &middot; 2 cars`
            + ` &middot; ${state.bestOf > 1 ? `best of ${state.bestOf}` : 'single run'}`
            + ` &middot; ${esc(state.tree === 'sportsman' ? 'Sportsman tree' : 'Pro tree')}`
          : ` &middot; ${state.laps} laps &middot; ${state.opponents + 1} cars`
            + ` &middot; AI ${state.aiStrength.toFixed(0)}%`) +
      ` &middot; ${clockLabel(state.timeClock)} &middot; ${esc(wxLabel)}` +
      ` &middot; ${esc((GRIP_PRESETS.find(([id]) => id === state.gripPreset) || [])[1] || '')}` +
      ` &middot; ${state.ambientC.toFixed(0)}&deg;C`;
    q('[data-act="start"]').disabled = !c || !t;
  }

  function renderAll() { renderHero(); renderCars(); renderTracks(); renderSetup(); }

  // ---- 3D hero stage + showroom -------------------------------------------
  // CM hero: front-3/4 car in a black void (deep §2; hero camera ~39°
  // azimuth, 35° vFOV, damped orbit). One procedural studio PMREM per stage
  // lights the car and satin turntable. Vanilla showroom envs (§9): Standard
  // showroom / The Beach / Hangar / Industrial / Sunset as gradient + light
  // rigs over the same renderer/canvas (reparented). game.previewCar() swaps
  // a mesh in the main scene behind this opaque screen, so the visible hero
  // needs its own stage here. SVG silhouette stays underneath as no-WebGL
  // fallback; async GLB swaps dirty the on-demand stage when they land.
  const SHOWROOM_ENVS = [
    { id: 'standard', label: 'Standard showroom',
      hemi: [0xdfe8ff, 0x12151c, 0.52], key: [0xfff2e2, 2.15],
      rim: [0x86bcff, 1.55], fill: [0xffca94, 0.52],
      floor: 0xffffff, exposure: 1.05, env: 0.95 },
    { id: 'beach', label: 'The Beach',
      hemi: [0xcfe8ff, 0xd8c39a, 0.82], key: [0xfff2d8, 2.3],
      rim: [0xbfe0ff, 0.95], fill: [0xffd7a8, 0.7],
      floor: 0xd9c39c, exposure: 1.08, env: 0.82 },
    { id: 'hangar', label: 'Hangar',
      hemi: [0xe8ecf2, 0x2a2d33, 0.66], key: [0xffffff, 2.05],
      rim: [0xc8d4e8, 1.25], fill: [0xe4ecff, 0.55],
      floor: 0xb9c2cf, exposure: 1.02, env: 0.92 },
    { id: 'industrial', label: 'Industrial',
      hemi: [0xf2e2cc, 0x241c14, 0.58], key: [0xffd9a8, 2.15],
      rim: [0xff9a5c, 1.3], fill: [0xffc07a, 0.62],
      floor: 0xcbb292, exposure: 1.01, env: 0.88 },
    { id: 'sunset', label: 'Sunset',
      hemi: [0xffc9a3, 0x2c1a24, 0.55], key: [0xffa668, 2.25],
      rim: [0x7a86ff, 1.15], fill: [0xff8f6a, 0.64],
      floor: 0xc9a3ae, exposure: 1.02, env: 0.88 },
  ];
  const CAMERA_FOV = 35;
  const CAMERA_DIST = 5.7;
  const SHOWROOM_DIST = 6.2;
  const CAMERA_PRESETS = [ // az/el around nose=-Z; +az = front-right, nose-right
    { az: 0.68, el: 0.15 }, { az: 1.45, el: 0.12 },
    { az: 2.38, el: 0.24 }, { az: 0.08, el: 0.17 },
  ];

  function ensureStage() {
    if (stage) return stage;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true, alpha: true, powerPreference: 'high-performance',
      });
    } catch { return null; }
    const dpr = (typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio))
      ? window.devicePixelRatio : 1;
    renderer.setPixelRatio(clamp(dpr, 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    // One procedural studio PMREM per stage: metallic/clearcoat paint and the
    // satin floor pick up crisp softbox reflections instead of going flat.
    const studio = buildStudioEnvironment(renderer);
    if (studio.envRT?.texture) {
      scene.environment = studio.envRT.texture;
      if ('environmentIntensity' in scene) scene.environmentIntensity = 0.95;
    }
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 2, 0.1, 120);
    const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x12151c, 0.52);
    const key = new THREE.DirectionalLight(0xfff2e2, 2.15);
    key.position.set(4.8, 6.8, -4.2);
    const rim = new THREE.DirectionalLight(0x86bcff, 1.55);
    rim.position.set(-5.6, 3.8, 4.6);
    const fill = new THREE.DirectionalLight(0xffca94, 0.52);
    fill.position.set(-4.2, 2.4, -5.6);
    scene.add(hemi, key, rim, fill);
    const floorTex = makeTurntableTexture(
      renderer.capabilities?.getMaxAnisotropy?.() || 1);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 72),
      new THREE.MeshStandardMaterial({
        color: floorTex ? 0xffffff : 0x12161d,
        map: floorTex,
        transparent: true,
        opacity: 1,
        roughness: 0.42,
        metalness: 0.34,
        envMapIntensity: 0.7,
      }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.012;
    scene.add(floor);
    const canvas = renderer.domElement;
    canvas.className = 'sel-hero-canvas';
    canvas.setAttribute('aria-label', 'Car preview — drag to orbit, scroll to zoom');
    const st = {
      renderer, scene, camera, hemi, key, rim, fill, floor, canvas,
      envScene: studio.envScene, envRT: studio.envRT, pmrem: studio.pmrem,
      softboxTex: studio.softboxTex,
      mesh: null, meshKey: '', camIdx: 0, lights: false, dirty: true,
      raf: 0, w: 0, h: 0, disposed: false,
      az: CAMERA_PRESETS[0].az, el: CAMERA_PRESETS[0].el, dist: CAMERA_DIST,
      azTarget: CAMERA_PRESETS[0].az, elTarget: CAMERA_PRESETS[0].el,
      distTarget: CAMERA_DIST,
    };
    stage = st;
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (st.disposed) return;
      drag = { x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture?.(e.pointerId); } catch { /* optional */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || st.disposed) return;
      st.azTarget -= (e.clientX - drag.x) * 0.0075;
      st.elTarget = clamp(st.elTarget + (e.clientY - drag.y) * 0.005, 0.03, 1.15);
      drag = { x: e.clientX, y: e.clientY };
      st.dirty = true;
    });
    const endDrag = () => { drag = null; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', (e) => {
      if (st.disposed) return;
      e.preventDefault();
      st.distTarget = clamp(st.distTarget * (e.deltaY > 0 ? 1.08 : 0.93), 4.3, 12.5);
      st.dirty = true;
    }, { passive: false });
    let lastTs = 0;
    const loop = (ts) => {
      if (st.disposed || stage !== st) return;
      st.raf = requestAnimationFrame(loop);
      const host = canvas.parentElement;
      if (!host || !canvas.isConnected) return;
      const w = host.clientWidth; const h = host.clientHeight;
      if (!w || !h) return;
      if (w !== st.w || h !== st.h) {
        st.w = w; st.h = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        st.dirty = true;
      }
      // Smooth orbit / zoom damping toward the pointer or preset target.
      const now = Number.isFinite(ts) ? ts : performance.now();
      const dt = clamp((now - (lastTs || now)) / 1000, 0, 0.05);
      lastTs = now;
      const k = 1 - Math.exp(-dt * 13);
      const dAz = st.azTarget - st.az;
      const dEl = st.elTarget - st.el;
      const dDist = st.distTarget - st.dist;
      if (Math.abs(dAz) > 1e-4 || Math.abs(dEl) > 1e-4 || Math.abs(dDist) > 1e-3) {
        st.az += dAz * k; st.el += dEl * k; st.dist += dDist * k;
        if (Math.abs(st.azTarget - st.az) < 1e-4) st.az = st.azTarget;
        if (Math.abs(st.elTarget - st.el) < 1e-4) st.el = st.elTarget;
        if (Math.abs(st.distTarget - st.dist) < 1e-3) st.dist = st.distTarget;
        st.dirty = true;
      }
      if (!st.dirty) return; // static hero: render on demand only
      st.dirty = false;
      const dist = st.dist * clamp(Math.sqrt(1.6 / camera.aspect), 0.82, 1.4);
      camera.position.set(
        Math.sin(st.az) * Math.cos(st.el) * dist,
        Math.sin(st.el) * dist + 0.46,
        -Math.cos(st.az) * Math.cos(st.el) * dist);
      camera.lookAt(0, 0.46, 0);
      renderer.render(scene, camera);
    };
    loop(0);
    return stage;
  }

  function applyEnv() {
    const st = stage; if (!st) return;
    const env = SHOWROOM_ENVS.find((e) => e.id === (showroom.open ? showroom.env : 'standard'))
      || SHOWROOM_ENVS[0];
    st.hemi.color.setHex(env.hemi[0]); st.hemi.groundColor.setHex(env.hemi[1]);
    st.hemi.intensity = env.hemi[2];
    st.key.color.setHex(env.key[0]); st.key.intensity = env.key[1];
    st.rim.color.setHex(env.rim[0]); st.rim.intensity = env.rim[1];
    st.fill.color.setHex(env.fill[0]); st.fill.intensity = env.fill[1];
    st.floor.material.color.setHex(env.floor ?? 0xffffff);
    st.floor.material.envMapIntensity = 0.7 * (env.env ?? 1);
    st.renderer.toneMappingExposure = env.exposure ?? 1.05;
    if ('environmentIntensity' in st.scene) st.scene.environmentIntensity = env.env ?? 0.95;
    st.dirty = true;
  }

  function syncStage() {
    const st = ensureStage();
    if (!st) return;
    const c = car(); if (!c) return;
    const meshKey = `${c.id}|${state.color}`;
    if (meshKey !== st.meshKey) {
      const old = st.mesh;
      let next = null;
      try {
        next = buildCarMesh(c, state.color, { quality: 'medium', headlights: st.lights });
        st.scene.add(next);
        st.meshKey = meshKey;
      } catch { next = null; }
      st.mesh = next;
      if (old) { st.scene.remove(old); disposeCarMesh(old); }
      // Real GLB model attaches asynchronously after the procedural base is
      // shown; mark the on-demand stage dirty when it lands so both the hero
      // and the full-screen showroom swap away from the fallback mesh.
      if (next) hookGlbRefresh(st, next);
    }
    const host = showroom.open
      ? showroomEl?.querySelector('[data-role="showroom-stage"]')
      : q('[data-role="hero-void"]');
    if (host && st.canvas.parentElement !== host) host.prepend(st.canvas);
    // Alpha canvas over the SVG fallback would double-draw the car; hide the
    // silhouette only once a real mesh is mounted (keep it if WebGL/mesh fails).
    const svg = q('[data-role="hero-void"] .sel-hero-svg');
    if (svg) svg.style.display = st.mesh ? 'none' : '';
    applyEnv();
    st.dirty = true;
  }

  function ensureShowroom() {
    if (showroomEl) return showroomEl;
    showroomEl = document.createElement('div');
    showroomEl.className = 'sel-showroom';
    showroomEl.dataset.env = showroom.env;
    showroomEl.hidden = true;
    showroomEl.innerHTML = `
      <div class="sel-showroom-stage" data-role="showroom-stage"></div>
      <div class="sel-showroom-crumb">Showroom <span data-role="showroom-env"></span></div>
      <div class="sel-showroom-info" data-role="showroom-info"></div>
      <div class="sel-showroom-hint">Drag to orbit &middot; scroll to zoom &middot;
        L lights &middot; PgUp/PgDn colour &middot; Esc back</div>
      <div class="sel-showroom-bar">
        <button type="button" data-env-cycle>Environment</button>
        <button type="button" data-lights-toggle aria-pressed="false">Lights</button>
        <button type="button" data-colour-cycle>Colour</button>
        <button type="button" data-camera-cycle>Camera</button>
        <button type="button" class="is-confirm" data-showroom-close>Confirm</button>
      </div>`;
    q('.sel-root').appendChild(showroomEl);
    return showroomEl;
  }

  function renderShowroomInfo() {
    if (!showroomEl) return;
    const c = car(); if (!c) return;
    const env = SHOWROOM_ENVS.find((e) => e.id === showroom.env) || SHOWROOM_ENVS[0];
    showroomEl.dataset.env = env.id;
    showroomEl.querySelector('[data-role="showroom-env"]').textContent = `/ ${env.label}`;
    const power = carPower(c); const mass = carMass(c);
    showroomEl.querySelector('[data-role="showroom-info"]').innerHTML = `
      <strong>${esc(carName(c))}</strong>
      <span>${esc(classLabel(c))} &middot; ${esc(c.year ?? '')} &middot; ${esc(carCountry(c))}</span>
      <span>${power ? `${Math.round(power)}bhp` : ''}${mass ? ` &middot; ${Math.round(mass)}kg` : ''}</span>`;
    showroomEl.querySelector('[data-lights-toggle]')
      ?.setAttribute('aria-pressed', String(!!stage?.lights));
  }

  function openShowroom() {
    ensureShowroom();
    showroom.open = true;
    showroomEl.hidden = false;
    renderShowroomInfo();
    syncStage();
    if (stage) { stage.distTarget = SHOWROOM_DIST; stage.dirty = true; }
  }
  function closeShowroom() {
    showroom.open = false;
    if (showroomEl) showroomEl.hidden = true;
    syncStage();
    if (stage) { stage.distTarget = CAMERA_DIST; stage.dirty = true; }
  }
  function cycleColour(delta) {
    const palette = carColors(car());
    if (!palette.length) return;
    const i = Math.max(0, palette.indexOf(state.color));
    selectCar(state.carId, palette[(i + delta + palette.length) % palette.length]);
  }
  function cycleCamera() {
    const st = ensureStage(); if (!st) return;
    st.camIdx = (st.camIdx + 1) % CAMERA_PRESETS.length;
    st.azTarget = CAMERA_PRESETS[st.camIdx].az;
    st.elTarget = CAMERA_PRESETS[st.camIdx].el;
    st.dirty = true;
  }
  function toggleLights() {
    const st = ensureStage(); if (!st) return;
    st.lights = !st.lights;
    try { st.mesh?.userData?.setHeadlights?.(st.lights); } catch { /* optional */ }
    st.dirty = true;
    renderShowroomInfo();
  }
  function disposeStage() {
    const st = stage;
    if (!st) return;
    stage = null;
    st.disposed = true;
    cancelAnimationFrame(st.raf);
    if (st.mesh) {
      try { st.scene.remove(st.mesh); } catch { /* ignore */ }
      try { disposeCarMesh(st.mesh); } catch { /* ignore */ }
      st.mesh = null;
    }
    // Turntable floor: canvas texture, material and geometry.
    try { st.floor?.material?.map?.dispose?.(); } catch { /* ignore */ }
    try { st.floor?.material?.dispose?.(); } catch { /* ignore */ }
    try { st.floor?.geometry?.dispose?.(); } catch { /* ignore */ }
    // Studio env scene geometries/materials + softbox canvas texture.
    try {
      st.envScene?.traverse?.((o) => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) m.dispose();
      });
    } catch { /* ignore */ }
    try { st.softboxTex?.dispose?.(); } catch { /* ignore */ }
    try { if (st.scene) st.scene.environment = null; } catch { /* ignore */ }
    try { if (st.envScene) st.envScene.background = null; } catch { /* ignore */ }
    // PMREM render target + generator, then renderer/context teardown.
    try { st.envRT?.dispose?.(); } catch { /* ignore */ }
    try { st.pmrem?.dispose?.(); } catch { /* ignore */ }
    try { st.renderer?.dispose?.(); } catch { /* ignore */ }
    try { st.renderer?.forceContextLoss?.(); } catch { /* ignore */ }
    try { st.canvas?.remove(); } catch { /* ignore */ }
  }

  // ---- actions ----------------------------------------------------------------
  function selectCar(id, color, { focus = false } = {}) {
    const c = cars.find((x) => x.id === id);
    if (!c) return;
    const changed = state.carId !== id;
    state.carId = id;
    state.color = validColor(c, color ?? (changed ? null : state.color));
    renderHero(); renderCars(); renderSetup(); persist(); previewCar();
    if (focus) {
      // NB: bare CSS here is the stylesheet string, not window.CSS.
      const el = [...carList.querySelectorAll('[data-car-card]')]
        .find((e) => e.dataset.carCard === id);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'nearest' });
    }
  }
  function stepCar(delta) {
    const { visible } = filteredCarSets();
    const pool = visible.length ? visible : cars;
    if (!pool.length) return;
    const idx = pool.findIndex((c) => c.id === state.carId);
    const nextIdx = idx < 0
      ? (delta >= 0 ? 0 : pool.length - 1)
      : (idx + delta + pool.length) % pool.length;
    selectCar(pool[nextIdx].id);
  }
  function selectTrack(id, { focus = false } = {}) {
    if (!tracks.some((t) => t.id === id)) return;
    state.trackId = id;
    renderTracks(); renderSetup(); persist(); previewTrack();
    if (focus) {
      // NB: bare CSS here is the stylesheet string, not window.CSS.
      const el = [...trackGrid.querySelectorAll('[data-track-card]')]
        .find((e) => e.dataset.trackCard === id);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'nearest' });
    }
  }
  function start() {
    const c = car(); const t = track();
    if (!c || !t) return;
    persist();
    const solo = SOLO_MODES.has(state.mode);
    const drag = state.mode === 'drag';
    // Solo sessions send 0 opponents; drag is always heads-up (1 opponent).
    const opponents = solo ? 0 : drag ? 1 : clamp(state.opponents, 0, oppCap());
    const cfg = {
      mode: state.mode, // canonical: practice|timetrial|timeattack|drift|drag|race|quali
      carId: state.carId,
      trackId: state.trackId,
      color: state.color,
      opponents,
      // Solo sessions keep the open-ended 999 sentinel (director + game both
      // treat it as "no lap cap"); drag is a single-run format.
      laps: drag ? 1 : solo ? 999 : state.laps,
      timeOfDay: enumForClock(state.timeClock),
      weather: weatherValue(),
      // Exact AC form values (not just the coarse enums above).
      timeClock: clockLabel(state.timeClock),
      weatherPreset: state.weatherPreset,
      aiStrength: state.aiStrength,
      aiVariation: state.aiVariation,
      aiAggression: state.aiAggression,
      aiAggressionVariation: state.aiAggressionVariation,
      startRule: state.startRule,
      windKmh: state.windKmh, windDirDeg: state.windDirDeg,
      gridType: state.gridType,
      penalties: state.penalties,
      qualiMinutes: state.qualiMinutes,
      gripPreset: state.gripPreset,
      ambientC: state.ambientC,
      startPos: state.startPos,
      gridPosition: solo ? 0
        : state.startPos === 'pole' ? 0
        : state.startPos === 'random' ? Math.floor(Math.random() * (opponents + 1))
        : opponents, // Last
    };
    // Round-3 mode formats: only sent with the mode that consumes them.
    if (state.mode === 'drift') cfg.driftTimeSec = state.driftTimeSec;
    if (drag) {
      cfg.dragDistanceM = state.dragDistanceM;
      cfg.tree = state.tree;
      cfg.bestOf = state.bestOf;
    }
    game.startRace?.(cfg);
  }
  function back() {
    persist();
    if (typeof game.openMenu === 'function') game.openMenu();
    else game.toMenu?.();
  }

  // ---- events (delegated; one listener set, removed on unmount) ---------------
  function onClick(e) {
    if (e.target.closest('[data-showroom-open]')) { openShowroom(); return; }
    if (e.target.closest('[data-showroom-close]')) { closeShowroom(); return; }
    if (e.target.closest('[data-env-cycle]')) {
      const i = SHOWROOM_ENVS.findIndex((x) => x.id === showroom.env);
      showroom.env = SHOWROOM_ENVS[(i + 1) % SHOWROOM_ENVS.length].id;
      renderShowroomInfo(); applyEnv(); return;
    }
    if (e.target.closest('[data-lights-toggle]')) { toggleLights(); return; }
    if (e.target.closest('[data-colour-cycle]')) { cycleColour(1); return; }
    if (e.target.closest('[data-camera-cycle]')) { cycleCamera(); return; }
    if (e.target.closest('[data-fav]')) {
      if (favCars.has(state.carId)) favCars.delete(state.carId);
      else favCars.add(state.carId);
      storeSet('webac.favCars', [...favCars]);
      renderHero(); renderCars(); return;
    }
    const rateBtn = e.target.closest('[data-rate]');
    if (rateBtn) {
      const n = +rateBtn.dataset.rate;
      if (Math.round(carRatings[state.carId] || 0) === n) delete carRatings[state.carId];
      else carRatings[state.carId] = n;
      storeSet('webac.carRatings', carRatings);
      renderHero(); renderCars(); return;
    }
    const classBtn = e.target.closest('[data-class-filter]');
    if (classBtn) {
      const id = classBtn.dataset.classFilter;
      state.classFilter = id === 'all' || classFilterIds.includes(id) ? id : 'all';
      renderCars({ resetScroll: true });
      return;
    }
    const groupBtn = e.target.closest('[data-group]');
    if (groupBtn) { state.groupMode = groupBtn.dataset.group; renderCars({ resetScroll: true }); return; }
    const swatch = e.target.closest('[data-swatch]');
    if (swatch) { selectCar(state.carId, swatch.dataset.swatch); return; }
    const step = e.target.closest('[data-car-step]');
    if (step) { stepCar(+step.dataset.carStep); return; }

    const carEl = e.target.closest('[data-car-card]');
    if (carEl) { selectCar(carEl.dataset.carCard, null, { focus: true }); return; }
    const trackEl = e.target.closest('[data-track-card]');
    if (trackEl) { selectTrack(trackEl.dataset.trackCard, { focus: true }); return; } // focus so Enter=Pick, not launch

    const modeBtn = e.target.closest('[data-mode]');
    if (modeBtn) { state.mode = modeBtn.dataset.mode; renderSetup(); persist(); return; }
    const penBtn = e.target.closest('[data-penalties]');
    if (penBtn) {
      state.penalties = state.penalties === 'off' ? 'casual' : 'off';
      renderSetup(); persist(); return;
    }
    const assistBtn = e.target.closest('[data-assist]');
    if (assistBtn) {
      const k = assistBtn.dataset.assist;
      settings.assists[k] = !settings.assists[k];
      // Keep the tri-state mode in sync: settings.js treats absMode/tcMode as
      // the source of truth and re-derives the boolean on validate/save, so
      // toggling only the boolean here would be reverted on persist.
      if (k === 'abs') settings.assists.absMode = settings.assists.abs ? 'on' : 'off';
      else if (k === 'tc') settings.assists.tcMode = settings.assists.tc ? 'on' : 'off';
      settings.assists.preset = assistPresetFor(settings.assists);
      renderSetup(); persist(); return;
    }
    const act = e.target.closest('[data-act]');
    if (act?.dataset.act === 'start') start();
    else if (act?.dataset.act === 'back') back();
    else if (act?.dataset.act === 'sort') {
      state.trackSort = state.trackSort === 'name' ? 'length' : 'name';
      storeSet('webac.trackSort', state.trackSort);
      renderTracks();
    } else if (act?.dataset.act === 'view') {
      state.trackCols = state.trackCols >= 3 ? 1 : state.trackCols + 1;
      storeSet('webac.trackCols', state.trackCols);
      renderTracks();
    } else if (act?.dataset.act === 'clear-track-search') {
      state.trackQuery = '';
      q('[data-role="track-search"]').value = '';
      renderTracks();
    } else if (act?.dataset.act === 'clear-car-filters') {
      state.carQuery = '';
      state.classFilter = 'all';
      const input = q('[data-role="car-search"]');
      if (input) input.value = '';
      renderCars({ resetScroll: true });
    }
  }

  function onInput(e) {
    const role = e.target.dataset?.role;
    if (role === 'car-search') {
      state.carQuery = e.target.value;
      renderCars({ resetScroll: true });
      return;
    }
    if (role === 'opp') {
      // Drag locks opponents to 1 (heads-up); ignore slider input there.
      if (state.mode !== 'drag') {
        state.opponents = clamp(Math.round(+e.target.value), 0, oppCap());
        renderSetup(); persist();
      }
    } else if (role === 'laps') {
      state.laps = clamp(Math.round(+e.target.value), 1, 50);
      renderSetup(); persist();
    } else if (role === 'drag-distance') {
      state.dragDistanceM = pickAllowedNumber(e.target.value, DRAG_DISTANCES, 402.336);
      renderSetup(); persist();
    } else if (role === 'drag-tree') {
      state.tree = e.target.value === 'sportsman' ? 'sportsman' : 'pro';
      renderSetup(); persist();
    } else if (role === 'drag-bestof') {
      state.bestOf = pickAllowedNumber(e.target.value, DRAG_BESTOF, 1);
      renderSetup(); persist();
    } else if (role === 'drift-clock') {
      state.driftTimeSec = pickAllowedNumber(e.target.value, DRIFT_CLOCKS, 60);
      renderSetup(); persist();
    } else if (role === 'time') {
      state.timeClock = clamp(Math.round(+e.target.value * 2) / 2, 8, 18);
      renderSetup(); persist();
    } else if (role === 'stability') {
      settings.assists.stability = clamp(+e.target.value, 0, 100) / 100;
      settings.assists.preset = assistPresetFor(settings.assists);
      renderSetup(); persist();
    } else if (role === 'ai-strength') {
      state.aiStrength = clamp(+e.target.value, 80, 100);
      renderSetup(); persist();
    } else if (role === 'ai-variation') {
      state.aiVariation = clamp(+e.target.value, 0, 15);
      renderSetup(); persist();
    } else if (role === 'ai-aggression') {
      state.aiAggression = clamp(Math.round(+e.target.value), 0, 100);
      renderSetup(); persist();
    } else if (role === 'ai-aggression-variation') {
      state.aiAggressionVariation = clamp(Math.round(+e.target.value), 0, 25);
      renderSetup(); persist();
    } else if (role === 'jump-start') {
      state.startRule = e.target.value;
      renderSetup(); persist();
    } else if (role === 'wind') {
      state.windKmh = clamp(+e.target.value, 0, 40);
      renderSetup(); persist();
    } else if (role === 'wind-dir') {
      state.windDirDeg = clamp(Math.round(+e.target.value), 0, 315);
      renderSetup(); persist();
    } else if (role === 'quali-minutes') {
      state.qualiMinutes = clamp(Math.round(+e.target.value), 1, 60);
      renderSetup(); persist();
    } else if (role === 'grid-type') {
      state.gridType = e.target.value;
      renderSetup(); persist();
    } else if (role === 'grip') {
      state.gripPreset = e.target.value;
      renderSetup(); persist();
    } else if (role === 'air-temp') {
      state.ambientC = clamp(+e.target.value, 10, 36);
      renderSetup(); persist();
    } else if (role === 'weather') {
      state.weatherPreset = e.target.value;
      renderSetup(); persist();
    } else if (role === 'startpos') {
      state.startPos = e.target.value;
      renderSetup(); persist();
    } else if (role === 'assist-preset') {
      // Canonical presets from core/settings.js: applyAssistPreset mutates
      // settings.assists in place with the full matrix (Gamer stability 1.0,
      // Racer 0.5, Pro 0; Pro keeps factory ABS/TC), syncing abs/tc booleans
      // and the derived preset id. 'custom' leaves the rows untouched.
      applyAssistPreset(settings.assists, e.target.value);
      renderSetup(); persist();
    } else if (role === 'track-search') {
      state.trackQuery = e.target.value;
      renderTracks();
    }
  }

  function onKeydown(e) {
    if (showroom.open) { // vanilla showroom keys (deep §9)
      if (e.key === 'Escape') { e.preventDefault(); closeShowroom(); }
      else if (e.key === 'l' || e.key === 'L') toggleLights();
      else if (e.key === 'PageDown') { e.preventDefault(); cycleColour(1); }
      else if (e.key === 'PageUp') { e.preventDefault(); cycleColour(-1); }
      else if (e.key.startsWith('Arrow') && stage) {
        e.preventDefault();
        if (e.key === 'ArrowLeft') stage.azTarget += 0.14;
        if (e.key === 'ArrowRight') stage.azTarget -= 0.14;
        if (e.key === 'ArrowUp') stage.elTarget = clamp(stage.elTarget + 0.06, 0.03, 1.15);
        if (e.key === 'ArrowDown') stage.elTarget = clamp(stage.elTarget - 0.06, 0.03, 1.15);
        stage.dirty = true;
      }
      return;
    }
    const inSearch = e.target?.dataset?.role === 'track-search';
    const inField = /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '');
    if (e.key === 'Escape') {
      e.preventDefault();
      if (inSearch && state.trackQuery) {
        state.trackQuery = ''; e.target.value = ''; renderTracks();
      } else if (e.target?.dataset?.role === 'car-search' && state.carQuery) {
        state.carQuery = ''; e.target.value = ''; renderCars({ resetScroll: true });
      } else back();
      return;
    }
    if (e.key === '/' && !inField) {
      e.preventDefault();
      q('[data-role="track-search"]')?.focus();
      return;
    }
    if ((e.key === 'x' || e.key === 'X') && !inField) {
      state.trackSort = state.trackSort === 'name' ? 'length' : 'name';
      storeSet('webac.trackSort', state.trackSort);
      renderTracks();
      return;
    }
    if ((e.key === 'v' || e.key === 'V') && !inField) {
      state.trackCols = state.trackCols >= 3 ? 1 : state.trackCols + 1;
      storeSet('webac.trackCols', state.trackCols);
      renderTracks();
      return;
    }
    if (e.key === 'Enter') {
      if (e.target?.dataset?.role === 'car-search') { // Enter picks first visible car
        e.preventDefault();
        const first = carList.querySelector('[data-car-card]');
        if (first) selectCar(first.dataset.carCard, null, { focus: true });
        return;
      }
      if (inSearch) { // Enter picks the first matching track, CM-style
        e.preventDefault();
        const first = trackGrid.querySelector('[data-track-card]');
        if (first) selectTrack(first.dataset.trackCard, { focus: true });
      } else if (document.activeElement?.closest?.('[data-track-card]')) {
        // Enter = Pick in the track picker (deep §4); Go! launches.
        e.preventDefault();
        selectTrack(document.activeElement.closest('[data-track-card]').dataset.trackCard,
          { focus: true });
      } else if (!/BUTTON|SELECT/.test(e.target?.tagName || '')) {
        e.preventDefault(); start();
      }
      return;
    }
    if (!e.key.startsWith('Arrow')) return;

    const cardEl = document.activeElement?.closest?.('[data-nav]');
    if (!cardEl || !rootEl.contains(cardEl)) return; // sliders keep native arrows
    e.preventDefault();

    const group = cardEl.dataset.nav;
    const items = qa(`[data-nav="${group}"]`);
    const i = items.indexOf(cardEl);
    if (i < 0) return;
    // Grid column count from layout: items sharing the first row's offsetTop
    // (car list rows are 1-wide, so Up/Down step one car).
    const cols = Math.max(1, items.filter((el) => el.offsetTop === items[0].offsetTop).length);
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    const next = items[clamp(i + delta, 0, items.length - 1)];
    if (!next || next === cardEl) return;
    if (group === 'cars') selectCar(next.dataset.carCard, null, { focus: true });
    else selectTrack(next.dataset.trackCard, { focus: true });
  }

  rootEl.addEventListener('click', onClick);
  rootEl.addEventListener('input', onInput);
  rootEl.addEventListener('change', onInput);
  document.addEventListener('keydown', onKeydown);

  renderAll();
  persist();
  previewCar();
  previewTrack();
  // Land keyboard focus on the selected car so arrows work immediately.
  carList.querySelector('.sel-car-row.is-selected')?.focus({ preventScroll: true });

  const instance = {
    unmount: () => unmount(),
    teardown() {
      disposeStage();
      rootEl.removeEventListener('click', onClick);
      rootEl.removeEventListener('input', onInput);
      rootEl.removeEventListener('change', onInput);
      document.removeEventListener('keydown', onKeydown);
      style.remove();
      rootEl.innerHTML = '';
    },
  };
  current = instance;
  return instance;
}

// ---------------------------------------------------------------------------
// Procedural art: car silhouettes, power graph, track preview + outline
// (original drawing only, no game assets)
// ---------------------------------------------------------------------------

function carSilhouette(cls, color, extraClass = '') {
  const fill = esc(color || '#c8102e');
  const wheel = (cx, r = 11) =>
    `<circle cx="${cx}" cy="50" r="${r}" fill="#0a0a0c"/>` +
    `<circle cx="${cx}" cy="50" r="${r * 0.45}" fill="#3a3a42"/>`;
  const bodies = {
    gt3: `<path d="M8 46 L30 40 L58 38 L84 22 L128 20 L152 36 L196 34 L196 26 L212 26 L212 46 L196 48 A16 16 0 0 0 164 48 L76 48 A16 16 0 0 0 44 48 L10 48 Z" fill="${fill}"/>` +
         `<path d="M86 24 L124 22 L144 35 L98 36 Z" fill="#101418" opacity=".85"/>`,
    formula: `<path d="M6 48 L52 44 L96 40 L112 24 L124 24 L132 38 L168 40 L196 34 L196 24 L210 24 L210 48 L182 48 L150 48 L84 48 L40 48 Z" fill="${fill}"/>` +
             `<path d="M100 40 L114 27 L122 27 L128 40 Z" fill="#101418"/>` +
             `<rect x="4" y="44" width="34" height="5" fill="#15151a"/>`,
    classic: `<path d="M10 46 C14 36 34 33 58 32 C78 20 104 16 126 24 C150 27 190 32 206 40 C212 43 212 48 204 48 L188 48 A16 16 0 0 0 156 48 L78 48 A16 16 0 0 0 46 48 L16 48 C10 48 8 48 10 46 Z" fill="${fill}"/>` +
             `<path d="M84 30 C96 21 112 20 124 27 L128 31 Z" fill="#101418" opacity=".85"/>`,
    drift: `<path d="M10 47 L16 36 L52 33 L76 19 L132 18 L156 32 L198 34 L206 28 L212 28 L210 47 L192 48 A16 16 0 0 0 160 48 L78 48 A16 16 0 0 0 46 48 L12 48 Z" fill="${fill}"/>` +
           `<path d="M82 22 L128 21 L148 32 L94 33 Z" fill="#101418" opacity=".85"/>`,
    road: `<path d="M10 47 C16 38 38 35 60 33 C80 20 108 16 134 22 C162 27 192 34 206 41 C212 44 211 48 203 48 L188 48 A16 16 0 0 0 156 48 L78 48 A16 16 0 0 0 46 48 L16 48 C11 48 8 48 10 47 Z" fill="${fill}"/>` +
          `<path d="M84 31 C98 22 118 20 134 25 L148 32 Z" fill="#101418" opacity=".85"/>`,
  };
  const bigWheels = cls === 'formula';
  const body = bodies[cls] || bodies.road;
  const wheels = wheel(60, bigWheels ? 13 : 11) + wheel(172, bigWheels ? 13 : 11);
  return `<svg viewBox="0 0 220 72" class="sel-car-svg ${extraClass}" aria-hidden="true" focusable="false">
    <ellipse cx="110" cy="62" rx="100" ry="4" fill="#000" opacity=".6"/>
    <g opacity=".16" transform="translate(0 124) scale(1 -1)">${body}${wheels}</g>
    ${body}${wheels}
  </svg>`;
}

/**
 * CM dual-axis power/torque graph: torque yellow (#F5E216, left Nm axis),
 * power red (#E53935, right BHP axis), dotted gridlines at ticks, RPM
 * x-axis, legend inside bottom-right. Curves are a smooth model anchored
 * on the car's real peak power/torque/redline (torque peaks ~60% of
 * redline, power ~92%), not measured dyno data.
 */
function powerGraph(c) {
  const power = carPower(c); const torque = carTorque(c);
  const redline = Math.max(4000, num(c?.redlineRpm, 8000));
  if (!power || !torque) return '<p class="sel-empty">No power data.</p>';
  const W = 300; const H = 150;
  const L = 34; const R = W - 34; const T = 8; const B = H - 22;
  const niceCeil = (v) => {
    const step = v > 600 ? 200 : v > 300 ? 100 : 50;
    return Math.ceil(v / step) * step;
  };
  const maxT = niceCeil(torque * 1.05); const maxP = niceCeil(power * 1.05);
  const x = (rpm) => L + (rpm / redline) * (R - L);
  const yT = (v) => B - (v / maxT) * (B - T);
  const yP = (v) => B - (v / maxP) * (B - T);

  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const f = 0.12 + (i / 40) * 0.88; // fraction of redline
    // Torque shape: rises to a plateau/peak near 60%, falls to redline.
    const tqShape = Math.min(1, 0.55 + f * 0.9) * (1 - 0.38 * Math.max(0, f - 0.6) / 0.4);
    const tq = torque * tqShape;
    // Power shape anchored so its peak lands on the quoted bhp near 92%.
    const pwShape = Math.pow(Math.min(1, f / 0.92), 1.35)
      * (1 - 0.1 * Math.max(0, f - 0.92) / 0.08);
    pts.push([f * redline, tq, power * pwShape]);
  }
  const line = (idx, y) => pts.map((p, i) =>
    `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[idx]).toFixed(1)}`).join(' ');

  let grid = '';
  for (let i = 0; i <= 3; i++) {
    const frac = i / 3; const yy = B - frac * (B - T);
    grid += `<line x1="${L}" y1="${yy}" x2="${R}" y2="${yy}" stroke="#4a4a46"
      stroke-width="1" stroke-dasharray="2 3"/>`
      + `<text x="${L - 4}" y="${yy + 3}" text-anchor="end" fill="#f5e216"
        font-size="9">${Math.round(maxT * frac)}</text>`
      + `<text x="${R + 4}" y="${yy + 3}" fill="#e53935"
        font-size="9">${Math.round(maxP * frac)}</text>`;
  }
  let xTicks = '';
  for (let rpm = 0; rpm <= redline; rpm += 2000) {
    xTicks += `<text x="${x(rpm)}" y="${B + 13}" text-anchor="middle"
      fill="#9a9a96" font-size="9">${rpm}</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="sel-graph" role="img"
    aria-label="Power ${Math.round(power)} bhp, torque ${Math.round(torque)} Nm, redline ${redline} rpm">
    ${grid}${xTicks}
    <text x="${(L + R) / 2}" y="${H - 1}" text-anchor="middle" fill="#6e6e6a" font-size="9">RPM</text>
    <path d="${line(1, yT)}" fill="none" stroke="#f5e216" stroke-width="1.5"/>
    <path d="${line(2, yP)}" fill="none" stroke="#e53935" stroke-width="1.5"/>
    <g font-size="10">
      <line x1="${R - 92}" y1="${B - 16}" x2="${R - 76}" y2="${B - 16}" stroke="#e53935" stroke-width="2"/>
      <text x="${R - 72}" y="${B - 13}" fill="#e8e8e6">Power</text>
      <line x1="${R - 92}" y1="${B - 4}" x2="${R - 76}" y2="${B - 4}" stroke="#f5e216" stroke-width="2"/>
      <text x="${R - 72}" y="${B - 1}" fill="#e8e8e6">Torque</text>
    </g>
  </svg>`;
}

/** Normalise controlPoints ([[x,z],...] or [{x,z},...]) to [[x,z],...]. */
function trackPoints(t) {
  const raw = Array.isArray(t?.controlPoints) ? t.controlPoints
    : Array.isArray(t?.outline) ? t.outline
    : Array.isArray(t?.points) ? t.points : [];
  const pts = [];
  for (const p of raw) {
    const x = Array.isArray(p) ? +p[0] : +p?.x;
    const z = Array.isArray(p) ? +p[1] : +(p?.z ?? p?.y);
    if (Number.isFinite(x) && Number.isFinite(z)) pts.push([x, z]);
  }
  return pts;
}

function perimeterKm(pts) {
  if (pts.length < 2) return 0;
  let m = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    m += Math.hypot(x2 - x1, z2 - z1);
  }
  return m / 1000;
}

/** Outline chip art: white smoothed loop + red start dot (CM-Linux style). */
function trackSvg(pts, orient, startProgress = 0) {
  if (pts.length < 3) {
    return '<svg viewBox="0 0 100 100" class="sel-track-svg" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="32" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3"/>' +
      '<circle cx="50" cy="18" r="4" fill="#f83150"/></svg>';
  }
  // Map orientation (east right, south down) per track data: shipped world
  // geometry is not consistently north-up (Monza z=south, Brands mirrored,
  // Spa long axis north-south), so orient the chip to the real circuit map
  // (Monza pit straight bottom, Spa La Source right, Brands Druids top-right).
  // Accepted forms: degrees (number or numeric string), 'flipX'/'flipZ'/
  // 'flipXZ', 'rot'/'rot90'/'cw', 'rot-90'/'ccw', 'rot180'. Unknown values
  // fall back to unrotated rather than breaking the chip.
  const o = typeof orient === 'string' ? orient.trim() : orient;
  const deg = typeof o === 'number' ? o
    : o !== '' && o != null && Number.isFinite(+o) ? +o : null;
  const rad = deg != null ? deg * Math.PI / 180 : 0;
  const map = pts.map(([x, z]) =>
    o === 'flipZ' ? [x, -z] : o === 'flipX' ? [-x, z]
    : o === 'flipXZ' || o === 'rot180' ? [-x, -z]
    : o === 'rot' || o === 'rot90' || o === 'cw' ? [-z, x]
    : o === 'rot-90' || o === 'ccw' ? [z, -x]
    : rad ? [x * Math.cos(rad) - z * Math.sin(rad), x * Math.sin(rad) + z * Math.cos(rad)]
    : [x, z]);
  const xs = map.map((p) => p[0]); const zs = map.map((p) => p[1]);
  const minX = Math.min(...xs); const maxX = Math.max(...xs);
  const minZ = Math.min(...zs); const maxZ = Math.max(...zs);
  const pad = 10; const W = 100; const H = 100;
  const scale = Math.min((W - pad * 2) / Math.max(1, maxX - minX),
                         (H - pad * 2) / Math.max(1, maxZ - minZ));
  const ox = (W - (maxX - minX) * scale) / 2;
  const oy = (H - (maxZ - minZ) * scale) / 2;
  const P = map.map(([x, z]) => [
    ox + (x - minX) * scale,
    oy + (z - minZ) * scale,
  ]);
  // Decimate dense centrelines (Monza 290 pts) for the 48px chip: shape
  // is unchanged at this size, path stays small. Start dot is placed by
  // arc-length fraction (startProgress), not assumed to be point 0.
  const step = Math.max(1, Math.ceil(P.length / 140));
  const Q = P.filter((_, i) => i % step === 0);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M ${mid(Q[Q.length - 1], Q[0]).map((v) => v.toFixed(1)).join(' ')}`;
  for (let i = 0; i < Q.length; i++) {
    const m = mid(Q[i], Q[(i + 1) % Q.length]);
    d += ` Q ${Q[i][0].toFixed(1)} ${Q[i][1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  }
  d += ' Z';
  let start = P[0];
  const frac = ((num(startProgress, 0) % 1) + 1) % 1;
  if (frac > 0) {
    const segs = P.map((p, i) => {
      const n = P[(i + 1) % P.length];
      return Math.hypot(n[0] - p[0], n[1] - p[1]);
    });
    let target = frac * segs.reduce((a, b) => a + b, 0);
    for (let i = 0; i < P.length; i++) {
      if (target <= segs[i] || i === P.length - 1) {
        const n = P[(i + 1) % P.length];
        const f = segs[i] > 0 ? target / segs[i] : 0;
        start = [P[i][0] + (n[0] - P[i][0]) * f, P[i][1] + (n[1] - P[i][1]) * f];
        break;
      }
      target -= segs[i];
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="sel-track-svg" aria-hidden="true" focusable="false">
    <path d="${d}" fill="none" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="${start[0].toFixed(1)}" cy="${start[1].toFixed(1)}" r="6.5"
      fill="#f83150" stroke="#101014" stroke-width="1"/>
  </svg>`;
}

/**
 * Procedural preview "photo": sky, tree line (density by scenery) and a
 * perspective asphalt ribbon with red/white kerbs. Deterministic per id.
 */
function trackPreview(t) {
  const seed = [...String(t?.id || t?.name || '')]
    .reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7);
  const rnd = (i) => ((seed * (i + 13) * 2654435761) % 1000) / 1000;
  // Scenery palettes: round2 tracks added coastal (Zandvoort), alpine
  // (Red Bull Ring) and desert (Laguna Seca), which previously rendered
  // as generic green parkland. Unknown scenery keeps the parkland look.
  const SCENERY = {
    forest:   { sky: ['#7fa8c9', '#c3d4de'], ground: ['#4a6b3a', '#2e4a26'], hill: '#38522f', tree: '#1d3320', trees: 26 },
    parkland: { sky: ['#7fa8c9', '#c3d4de'], ground: ['#4a6b3a', '#2e4a26'], hill: '#38522f', tree: '#27402a', trees: 14 },
    coastal:  { sky: ['#6fb3d9', '#d9ecf2'], ground: ['#c9b489', '#a98f5f'], hill: '#b7a06e', tree: '#5c6b3a', trees: 6 },
    alpine:   { sky: ['#7d9fc4', '#dfe9f2'], ground: ['#55703f', '#33482a'], hill: '#6b7d8a', tree: '#223d2a', trees: 18 },
    desert:   { sky: ['#8fc3e0', '#f2e3c2'], ground: ['#c2a468', '#96793f'], hill: '#a8894f', tree: '#6b6b35', trees: 4 },
    urban:    { sky: ['#8a97a8', '#ccd2d9'], ground: ['#5a5e63', '#3c3f44'], hill: '#4c5057', tree: '#2e4034', trees: 5 },
  };
  const pal = SCENERY[t?.scenery] || SCENERY.parkland;
  let trees = '';
  for (let i = 0; i < pal.trees; i++) {
    const tx = rnd(i) * 320; const th = 16 + rnd(i + 40) * (pal.trees > 20 ? 30 : 20);
    trees += `<path d="M${tx.toFixed(0)} 92 L${(tx + 7).toFixed(0)} ${(92 - th).toFixed(0)} L${(tx + 14).toFixed(0)} 92 Z"
      fill="${pal.tree}" opacity=".9"/>`;
  }
  let kerbs = '';
  for (let i = 0; i < 7; i++) {
    const y = 96 + i * 9; const w = 26 + i * 15;
    kerbs += `<rect x="${160 - w - 9}" y="${y}" width="9" height="7"
        fill="${i % 2 ? '#e8e8e6' : '#c8102e'}"/>`
      + `<rect x="${160 + w}" y="${y}" width="9" height="7"
        fill="${i % 2 ? '#c8102e' : '#e8e8e6'}"/>`;
  }
  const uid = esc(String(t?.id || 't').replace(/[^a-z0-9-]/gi, ''));
  return `<svg viewBox="0 0 320 160" class="sel-preview-svg" aria-hidden="true"
    preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="sel-sky-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${pal.sky[0]}"/><stop offset=".62" stop-color="${pal.sky[1]}"/>
      <stop offset=".63" stop-color="${pal.ground[0]}"/><stop offset="1" stop-color="${pal.ground[1]}"/>
    </linearGradient></defs>
    <rect width="320" height="160" fill="url(#sel-sky-${uid})"/>
    <circle cx="${40 + rnd(3) * 220}" cy="26" r="13" fill="#fff6d8" opacity=".85"/>
    <path d="M0 92 Q80 ${64 + rnd(5) * 14} 170 84 T320 78 L320 96 L0 96 Z" fill="${pal.hill}"/>
    ${trees}
    <path d="M128 92 L192 92 L292 160 L28 160 Z" fill="#33363b"/>
    <path d="M158 94 L162 94 L166 160 L154 160 Z" fill="#e8e8e6" opacity=".55"/>
    ${kerbs}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Styles — CM palette: window #252525, recess #1B1B1B, hero void #000,
// selected car row #3A8CBC, bookmark #DD5911, chips #333331, power
// #E53935 / torque #F5E216, track cards #1B1B20 on #0F1012, selected
// 3px #F83150 (2px in 720p source, deep §4), Go! green #8BC34A text. Square CM chrome; rounded
// CM-Linux track cards/photos/outline chip only.
// ---------------------------------------------------------------------------

const CSS = `
.sel-root{position:absolute;inset:0;display:flex;flex-direction:column;
  color:#e8e8e6;overflow:hidden;background:#252525;
  font-family:Inter,Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:13px}
.sel-root *{box-sizing:border-box}
.sel-root [hidden]{display:none!important}
.sel-root button{font:inherit;color:inherit}
.sel-root :focus-visible{outline:2px solid #3a8cbc;outline-offset:1px}
.sel-empty{color:#9a9a96;font-size:13px;padding:10px 2px}
.sel-empty-cars{display:flex;flex-wrap:wrap;align-items:center;gap:8px}

/* top chrome: CM micro-nav */
.sel-chrome{display:flex;align-items:center;gap:20px;padding:7px 16px;
  border-bottom:1px solid #333331;background:#1b1b1b;flex:none}
.sel-back{background:transparent;border:1px solid #3a3a3a;border-radius:50%;
  width:28px;height:28px;cursor:pointer;color:#e8e8e6;line-height:1}
.sel-back:hover{background:#333331;color:#fff}
.sel-crumb{font-size:19px;font-weight:300;color:#6e6e6a;white-space:nowrap}
.sel-crumb strong{color:#fff;font-weight:300}
.sel-micro{display:flex;gap:16px;margin-left:auto;font-size:10.5px;
  letter-spacing:.07em;text-transform:uppercase;color:#6e6e6a;white-space:nowrap}
.sel-micro .is-on{color:#fff}
.sel-counts{color:#9a9a96;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}

/* columns */
.sel-main{flex:1;min-height:0;display:grid;
  grid-template-columns:minmax(0,1.65fr) minmax(0,0.9fr) 300px}
.sel-col{display:flex;flex-direction:column;min-height:0;padding:12px 14px}
.sel-cars{background:#252525;border-right:1px solid #333331}
.sel-tracks{background:#0f1012;border-right:1px solid #26272c}
.sel-setup{background:#1e1e1c}
.sel-scroll{flex:1;min-height:0;overflow-y:auto;padding-right:4px;scrollbar-width:thin;
  scrollbar-color:#444 transparent;overscroll-behavior:contain}
.sel-scroll::-webkit-scrollbar{width:8px}
.sel-scroll::-webkit-scrollbar-thumb{background:#3d3d3a}

/* hero selected-car panel (CM modal picker) */
.sel-hero{flex:none;display:grid;column-gap:16px;
  grid-template-columns:minmax(0,1.45fr) minmax(0,1fr)}
.sel-hero-head,.sel-livery-strip{grid-column:1/-1}
.sel-hero-void{grid-column:1}
.sel-tags{grid-column:1}
.sel-spec-band{grid-column:2;grid-row:3/5}
.sel-hero-head{display:flex;align-items:center;gap:10px}
.sel-brand-badge{flex:none;width:34px;height:34px;display:grid;place-items:center;
  background:#333331;color:#fff;font-weight:800;font-size:17px}
.sel-hero-name{margin:0;font-size:clamp(24px,2.4vw,40px);font-weight:300;
  letter-spacing:.01em;color:#e8e8e6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sel-bookmark{margin-left:auto;flex:none;width:16px;height:24px;padding:0;border:0;
  background:#55554f;cursor:pointer;
  clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%)}
.sel-bookmark.is-fav{background:#dd5911}
.sel-bookmark:hover{background:#dd5911}
.sel-livery-strip{display:flex;flex-wrap:wrap;gap:3px;margin:8px 0}
.sel-swatch{width:34px;height:34px;padding:0;cursor:pointer;position:relative;
  border:1px solid rgba(255,255,255,.22)}
.sel-swatch:hover{border-color:#fff}
.sel-swatch.is-on{outline:2px solid #3a8cbc;outline-offset:-2px;border-color:#fff}
.sel-hero-void{position:relative;background:#000;overflow:hidden;
  background-image:radial-gradient(ellipse 74% 48% at 50% 84%,#1a1e24 0%,#0d1114 55%,#000 80%);
  height:clamp(180px,26vh,260px)}
.sel-hero-svg{position:absolute;left:9%;right:9%;bottom:9%;width:82%;height:auto;display:block}
.sel-hero-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;
  cursor:grab;touch-action:none}
.sel-hero-canvas:active{cursor:grabbing}
.sel-hero-nav{position:absolute;bottom:12px;width:44px;height:44px;border-radius:50%;
  background:rgba(0,0,0,.25);border:1.5px solid rgba(255,255,255,.6);color:#fff;
  display:grid;place-items:center;cursor:pointer;z-index:2}
.sel-hero-nav svg{width:23px;height:23px;fill:none;stroke:#fff;stroke-width:1.7;
  stroke-linejoin:round;stroke-linecap:round}
.sel-hero-nav:hover{border-color:#fff;background:rgba(255,255,255,.08)}
.sel-hero-nav.is-prev{left:10px}.sel-hero-nav.is-next{right:10px}
.sel-tags{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:8px 0}
.sel-tag{background:#333331;color:#d8d8d4;font-size:11px;padding:3px 8px;border-radius:3px}
.sel-spec-band{display:flex;flex-direction:column;gap:5px;min-width:0}
.sel-kv-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:12px}
.sel-kv-grid .sel-kv{grid-template-columns:50px 1fr}
.sel-rating{display:inline-flex;align-items:center;gap:7px;font-size:12px;margin-left:auto}
.sel-rating>span:first-child{color:#9a9a96;font-weight:600}
.sel-stars{display:inline-flex;gap:1px}
.sel-star{background:none;border:0;padding:0 1px;cursor:pointer;font-size:17px;
  line-height:1;color:#55554f}
.sel-star.is-on{color:#f5e216}
.sel-star:hover{color:#f5e216}
.sel-kv,.sel-spec-line{display:grid;grid-template-columns:74px 1fr;gap:8px;
  font-size:12px;line-height:1.7}
.sel-kv span,.sel-spec-line span{color:#9a9a96;font-weight:600}
.sel-kv strong,.sel-spec-line strong{font-weight:400;color:#e8e8e6;
  font-variant-numeric:tabular-nums}
.sel-hero-desc{margin:6px 0 0;font-size:11.5px;line-height:1.45;color:#b9b9b4;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sel-graph-label{font-size:12px;color:#9a9a96;font-weight:600}
.sel-graph{width:100%;height:88px;display:block}

/* class filter row + car list (CM picker rail) */
.sel-filter-row{display:flex;align-items:center;justify-content:space-between;
  gap:6px 10px;flex-wrap:wrap;margin:10px 0 6px;flex:none}
.sel-filter-cats{display:flex;flex-wrap:wrap;gap:2px 5px}
.sel-group-tab{background:none;border:0;padding:2px 0;cursor:pointer;
  font-size:9.5px;letter-spacing:.02em;text-transform:uppercase;color:#6e6e6a}
.sel-group-tab:hover{color:#d8d8d4}
.sel-group-tab[aria-pressed="true"]{color:#fff;font-weight:700}
.sel-class-pills{display:flex;flex-wrap:wrap;gap:4px;min-width:0}
.sel-class-pill{background:#1b1b1b;border:1px solid #343432;border-radius:999px;
  padding:2px 8px;font-size:10px;line-height:1.4;letter-spacing:.02em;
  color:#a9a9a4;cursor:pointer;white-space:nowrap;font-variant-numeric:tabular-nums}
.sel-class-pill:hover{color:#fff;border-color:#5b5b56;background:#2a2a28}
.sel-class-pill.is-on,.sel-class-pill[aria-pressed="true"]{background:#3a8cbc;
  border-color:#3a8cbc;color:#fff;font-weight:700}
.sel-class-pill:focus-visible{outline-color:#fff}
.sel-car-filter{display:flex;align-items:center;gap:7px;font-size:12px;color:#9a9a96}
.sel-car-filter input{width:84px;background:#1b1b1b;border:1px solid #3a3a3a;
  color:#e8e8e6;padding:4px 8px;font:inherit;font-size:12.5px}
.sel-car-list{scroll-padding:30px 0 12px;overscroll-behavior:contain;
  padding:2px 4px 10px 0;scrollbar-gutter:stable}
.sel-group-head{position:sticky;top:0;z-index:1;background:#252525;
  font-size:12px;font-weight:700;letter-spacing:.05em;
  text-transform:uppercase;color:#fff;padding:9px 8px 4px}
.sel-car-row{display:flex;align-items:center;gap:10px;min-height:31px;
  padding:4px 8px;cursor:pointer;font-size:13px;color:#e8e8e6;
  scroll-margin-block:4px}
.sel-car-row:hover{background:#2e2e2c}
.sel-car-row.is-selected{background:#3a8cbc;color:#fff}
.sel-car-row:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.sel-car-row-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sel-car-row-dots{margin-left:auto;color:#fff;font-size:10px;letter-spacing:2.5px}
.sel-row-bookmark{flex:none;width:9px;height:13px;background:#dd5911;
  clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%)}
.sel-owned{flex:none;width:6px;height:6px;border-radius:50%;background:#8bc34a;margin-left:auto}
.sel-car-row-dots~.sel-owned,.sel-row-bookmark~.sel-owned{margin-left:0}
.sel-car-row.is-selected .sel-owned{visibility:hidden}
.sel-foot-count{flex:none;margin:8px 0 0;color:#6e6e6a;font-size:11.5px}


/* showroom overlay: vanilla envs + ACC studio bar (deep §5/§9) */
.sel-showroom{position:fixed;inset:0;z-index:40;background:#000;color:#fff}
.sel-showroom[data-env="standard"]{background:radial-gradient(ellipse 90% 62% at 50% 82%,#232830 0%,#0d1114 46%,#000 78%)}
.sel-showroom[data-env="beach"]{background:linear-gradient(#8fc3e8 0%,#cfe6f4 44%,#e9e2cc 62%,#d9c49c 63%,#c9ae7e 100%)}
.sel-showroom[data-env="hangar"]{background:linear-gradient(#3c4149 0%,#26292f 58%,#17181c 59%,#101114 100%)}
.sel-showroom[data-env="industrial"]{background:linear-gradient(#33291f 0%,#211a13 56%,#14100c 57%,#0d0a08 100%)}
.sel-showroom[data-env="sunset"]{background:linear-gradient(#3a2c52 0%,#8a4460 38%,#e07a4e 56%,#5c3630 63%,#241a1c 100%)}
.sel-showroom-stage{position:absolute;inset:0}
.sel-showroom-stage::before{content:"";position:absolute;left:20%;right:20%;top:66%;
  height:14%;border-radius:50%;
  background:radial-gradient(ellipse,rgba(255,255,255,.14),rgba(255,255,255,0) 70%)}
.sel-showroom-crumb{position:absolute;left:3%;top:4%;font-size:15px;font-weight:600;
  letter-spacing:.14em;text-transform:uppercase;text-shadow:0 1px 8px rgba(0,0,0,.55)}
.sel-showroom-crumb span{color:rgba(255,255,255,.72);font-weight:400}
.sel-showroom-info{position:absolute;left:3%;bottom:13%;display:flex;
  flex-direction:column;gap:2px;text-shadow:0 1px 8px rgba(0,0,0,.6)}
.sel-showroom-info strong{font-size:clamp(24px,3vw,40px);font-weight:300;line-height:1.1}
.sel-showroom-info span{font-size:13.5px;color:rgba(255,255,255,.85);
  font-variant-numeric:tabular-nums}
.sel-showroom-hint{position:absolute;right:3%;bottom:13%;font-size:12px;
  color:rgba(255,255,255,.66);text-shadow:0 1px 6px rgba(0,0,0,.6)}
.sel-showroom-bar{position:absolute;left:3%;right:3%;bottom:3.5%;height:6.5%;
  min-height:44px;display:flex;gap:10px}
.sel-showroom-bar button{flex:1;background:rgba(0,0,0,.55);color:#fff;
  border:1px solid rgba(255,255,255,.28);font-size:14px;font-weight:700;
  letter-spacing:.07em;text-transform:uppercase;cursor:pointer}
.sel-showroom-bar button:hover{background:rgba(0,0,0,.78);border-color:#fff}
.sel-showroom-bar button[aria-pressed="true"]{border-color:#f5e216;color:#f5e216}
.sel-showroom-bar button.is-confirm{color:#8bc34a}
.sel-showroom-bar button.is-confirm:hover{color:#a4c639}

/* track grid (CM-Linux) */
.sel-track-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;
  margin-bottom:8px;flex:none}
.sel-choose{margin:0;font-size:17px;font-weight:600;color:#f2f2f5;white-space:nowrap}
.sel-search{flex:1;min-width:120px;background:#101114;border:1px solid #2e2f36;
  border-radius:8px;color:#f2f2f5;padding:7px 10px;font:inherit;font-size:13px}
.sel-search::placeholder{color:#8a8d94}
.sel-layouts{color:#9a9da5;font-size:12.5px;font-variant-numeric:tabular-nums;white-space:nowrap}
.sel-head-btn{background:#1b1c21;border:1px solid #2e2f36;border-radius:8px;
  padding:5px 7px;cursor:pointer;font-size:11.5px;color:#f2f2f5;white-space:nowrap}
.sel-head-btn:hover{background:#202125}
.sel-track-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
  gap:10px;align-content:start;min-height:170px}
.sel-track{background:#1b1b20;border:3px solid transparent;border-radius:15px;
  padding:10px;cursor:pointer}
.sel-track:hover{background:#202125}
.sel-track.is-selected{border:3px solid #f83150;box-shadow:0 0 16px rgba(248,49,80,.4)}
.sel-track-preview{position:relative;aspect-ratio:2.15/1;overflow:hidden;border-radius:12px;
  background:#17181c}
.sel-preview-svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.sel-layout-badge{position:absolute;top:6px;left:6px;background:rgba(10,10,12,.72);
  color:#fff;font-size:11px;padding:3px 8px;border-radius:999px}
.sel-outline-chip{position:absolute;right:6px;bottom:6px;width:48px;height:48px;
  background:rgba(12,12,14,.78);border-radius:10px;padding:5px}
.sel-track-svg{width:100%;height:100%;display:block}
.sel-track-name{font-size:13px;font-weight:600;color:#f2f2f5;margin-top:7px;letter-spacing:-.01em;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sel-track-meta{font-size:12px;color:#9a9da5;margin-top:2px;
  font-variant-numeric:tabular-nums}
.sel-track-detail{flex:none;max-height:37%;overflow-y:auto;margin-top:10px;
  background:#17181c;border-radius:14px;padding:10px 12px;scrollbar-width:thin;
  scrollbar-color:#444 transparent}
.sel-detail-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.sel-detail-label{font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:#9a9da5}
.sel-detail-head strong{font-size:22px;color:#f2f2f5;font-weight:600}
.sel-detail-sub{color:#9a9da5;font-size:14px;margin-top:2px;font-variant-numeric:tabular-nums}
.sel-stat-boxes{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}
.sel-stat-box{flex:1 1 40%;background:#101114;border-radius:10px;padding:8px 10px}
.sel-stat-box span{display:block;font-size:11px;letter-spacing:.09em;
  text-transform:uppercase;color:#9a9da5}
.sel-stat-box strong{font-size:20px;font-weight:600;color:#f2f2f5;
  font-variant-numeric:tabular-nums}
.sel-detail-section{font-size:11px;letter-spacing:.09em;text-transform:uppercase;
  color:#9a9da5;margin:14px 0 6px}
.sel-detail-row{display:grid;grid-template-columns:90px 1fr;gap:10px;
  font-size:13.5px;line-height:1.7}
.sel-detail-row span{color:#9a9da5}
.sel-detail-row strong{font-weight:400;color:#f2f2f5}
.sel-detail-desc{margin:0;font-size:13px;line-height:1.5;color:#b9bcc4;
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.sel-detail-corners{margin:0;font-size:12.5px;line-height:1.55;color:#b9bcc4}
.sel-track-detail .sel-tags{margin:10px 0 0}
.sel-track-detail .sel-tag{background:#202125;color:#d8d8d4;border-radius:8px}

/* race setup rows (CM Quick Drive) */
.sel-setup-title{margin:0;font-size:21px;font-weight:300;color:#fff}
.sel-modes{display:flex;flex-wrap:wrap;gap:4px 18px;margin:10px 0 2px}
.sel-mode{background:none;border:0;padding:2px 0;cursor:pointer;font-size:13px;
  font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:#6e6e6a}
.sel-mode:hover{color:#d8d8d4}
.sel-mode.is-on{color:#fff}
.sel-blurb{margin:2px 0 12px;color:#9a9a96;font-size:12px;min-height:1.2em}
.sel-setup [hidden]{display:none!important}
.sel-setup-body{display:flex;flex-direction:column;gap:14px}
.sel-group{display:flex;flex-direction:column;gap:8px}
.sel-group-label{font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;
  color:#6e6e6a;border-bottom:1px solid #333331;padding-bottom:4px}
.sel-field{display:flex;flex-direction:column;gap:3px}
.sel-field-label{font-size:12.5px;color:#e8e8e6;font-variant-numeric:tabular-nums}
.sel-solo-note{margin:0;color:#9a9a96;font-size:12.5px;line-height:1.5}
.sel-select{width:100%;background:#2a2a2a;border:1px solid #3a3a3a;color:#e8e8e6;
  padding:7px 9px;font:inherit;font-size:13px;cursor:pointer}
.sel-range{width:100%;margin:0;cursor:pointer;height:18px;background:transparent;
  -webkit-appearance:none;appearance:none}
.sel-range:disabled{opacity:.4;cursor:not-allowed}
.sel-range::-webkit-slider-runnable-track{height:3px;background:#3d3d3a}
.sel-range::-webkit-slider-thumb{-webkit-appearance:none;width:11px;height:17px;
  margin-top:-7px;background:#c8c8c4;border:1px solid #101014}
.sel-range::-moz-range-track{height:3px;background:#3d3d3a}
.sel-range::-moz-range-thumb{width:10px;height:16px;border:1px solid #101014;
  background:#c8c8c4;border-radius:0}
.sel-ticks{display:flex;justify-content:space-between;color:#6e6e6a;font-size:10.5px;
  font-variant-numeric:tabular-nums}
.sel-toggle{display:flex;align-items:center;gap:10px;width:100%;text-align:left;
  cursor:pointer;padding:3px 0;background:none;border:0;font-size:12.5px;color:#e8e8e6}
.sel-check{flex:none;width:16px;height:16px;border:1px solid #55554f;background:#141512;
  position:relative}
.sel-toggle.is-on .sel-check{background:#3a8cbc;border-color:#3a8cbc}
.sel-toggle.is-on .sel-check::after{content:"✓";position:absolute;inset:0;
  display:grid;place-items:center;color:#fff;font-size:12px;font-weight:900}

/* footer: summary + key hints + green Go! bottom-right */
.sel-foot{display:flex;align-items:stretch;gap:18px;flex:none;
  padding:10px 16px;border-top:1px solid #333331;background:#1b1b1b}
.sel-summary{display:flex;align-items:center;gap:8px;flex:1;min-width:220px;
  font-size:13px;flex-wrap:wrap;color:#d8d8d4}
.sel-summary strong{color:#fff;font-weight:600}
.sel-sum-dot{width:13px;height:13px;flex:none;border:1px solid rgba(255,255,255,.5)}
.sel-sum-sep{color:#f83150;font-weight:700}
.sel-keys{display:flex;align-items:center;font-size:11.5px;color:#9a9a96;white-space:nowrap}
.sel-keys kbd{background:#252525;border:1px solid #3a3a3a;border-bottom-width:2px;
  border-radius:4px;padding:1px 6px;font-family:inherit;font-size:11px;color:#e8e8e6}
/* #ui-root prefix: ui.css #ui-root button color:inherit (1,0,1) otherwise
   beats .sel-root .sel-go and Go! renders white, not CM green (T2-A2 verify) */
#ui-root .sel-root .sel-go{flex:none;margin-left:auto;background:#2a2a2a;border:1px solid #3a3a3a;
  cursor:pointer;color:#8bc34a;font-size:21px;font-weight:800;letter-spacing:.02em;
  padding:10px 58px}
#ui-root .sel-root .sel-go:hover:not(:disabled){background:#333331;color:#a4c639}
.sel-go:disabled{opacity:.4;cursor:not-allowed}

/* 5-column Quick Drive layout (round2 T9-A3, layout-only): full-viewport
   car list / hero / track / setup / summary. Proportions are the recon
   fusion, not any single source surface: hero is the largest column
   (CM modal hero 64%w + list rail 29.5%w, car-select-showroom-deep S2;
   Content browser 21/51/24), track next (CM-Linux card 18.7%w in a
   full-width 5-col grid, track-select-deep S4), then the Quick Drive
   setup rail (clone right rail ~35%w incl. conditions,
   multiplayer-content-manager-deep S2), car list rail, and the narrow
   summary/Go! column (Go! ~7%w bottom-right, same S2). Normalised to
   13.5 / 27.5 / 26.5 / 19.5 / 13 = 100%w. CSS-only: .sel-main is
   display:contents so the existing sections become grid items (cars
   spans list+hero and sub-grids them, footer becomes the summary
   column); no DOM/JS/setup-row changes. Every track is minmax(0,Nfr)
   and every column min-width:0, so columns shrink/ellipsis/wrap
   instead of clipping at 1280x720. */
.sel-root{display:grid;
  grid-template-columns:minmax(0,13.5fr) minmax(0,27.5fr) minmax(0,26.5fr)
    minmax(0,19.5fr) minmax(0,13fr);
  grid-template-rows:auto minmax(0,1fr)}
.sel-chrome{grid-column:1/-1;grid-row:1;min-width:0}
.sel-main{display:contents}
.sel-col{min-width:0}
.sel-cars{grid-column:1/3;grid-row:2;display:grid;padding:12px;
  grid-template-columns:minmax(0,13.5fr) minmax(0,27.5fr);
  grid-template-rows:auto minmax(0,1fr) auto;column-gap:12px}
.sel-tracks{grid-column:3;grid-row:2}
.sel-setup{grid-column:4;grid-row:2;border-right:1px solid #333331}
.sel-showroom{grid-column:1/-1;grid-row:1/-1}
/* hero column: void over spec band (was side-by-side inside the old
   wide cars column, which starved the car list to ~143px at 720p) */
.sel-hero{grid-column:2;grid-row:1/-1;min-width:0;min-height:0;
  overflow-y:auto;align-content:start;padding-left:12px;
  border-left:1px solid #333331;grid-template-columns:minmax(0,1fr);
  scrollbar-width:thin;scrollbar-color:#444 transparent}
.sel-hero-name{min-width:0}
.sel-hero-void{height:clamp(160px,26vh,280px)}
.sel-spec-band{grid-column:1;grid-row:auto;min-width:0}
/* car list column */
.sel-filter-row{grid-column:1;grid-row:1;flex-direction:column;
  align-items:stretch;margin:0 0 6px;min-width:0}
.sel-car-filter{min-width:0}
.sel-car-filter input{flex:1;min-width:0;width:auto}
.sel-car-list{grid-column:1;grid-row:2;min-width:0;min-height:0}
.sel-foot-count{grid-column:1;grid-row:3}
/* track column: header wraps, grid/detail share the column height */
.sel-track-head{min-width:0}
.sel-search{flex:1 1 110px;min-width:0}
.sel-track-grid{min-height:0;min-width:0}
.sel-track-detail{min-height:0;min-width:0}
/* summary column: former footer, Go! pinned to its bottom (CM
   bottom-right), summary/keys wrap instead of forcing 220px+nowrap */
.sel-foot{grid-column:5;grid-row:2;flex-direction:column;
  align-items:stretch;gap:12px;padding:12px;border-top:0;
  border-left:1px solid #333331;min-width:0;min-height:0;overflow-y:auto;
  scrollbar-width:thin;scrollbar-color:#444 transparent}
.sel-summary{flex:none;min-width:0;align-content:flex-start}
.sel-keys{white-space:normal;flex-wrap:wrap;gap:4px 6px;line-height:1.9}
.sel-root .sel-go{margin:auto 0 0;width:100%;padding:12px 8px}

/* responsive: 5 columns hold to 1100px, then collapse to one
   scrolling column (hero, list, tracks, setup, summary/Go! row) */
@media (max-width:1400px){ .sel-micro{display:none} }
@media (max-width:1240px){
  .sel-hero-void{height:clamp(150px,24vh,200px)}
  .sel-col{padding:10px}
  .sel-cars{padding:10px}
  .sel-foot{padding:10px}
}
@media (max-width:1100px){
  .sel-root{display:flex;flex-direction:column;overflow-y:auto}
  .sel-main{display:flex;flex-direction:column;flex:none}
  .sel-cars{display:flex;flex-direction:column}
  .sel-hero{border-left:0;padding-left:0;overflow:visible;flex:none}
  .sel-filter-row{flex-direction:row;align-items:center;margin:10px 0 6px}
  .sel-car-filter input{flex:none;width:84px}
  .sel-car-list{flex:none;max-height:320px}
  .sel-col{border-right:0;border-bottom:1px solid #333331;flex:none}
  .sel-track-grid,.sel-setup-body{overflow:visible;flex:none}
  .sel-track-detail{max-height:320px}
  .sel-foot{flex-direction:row;align-items:center;flex:none;
    border-left:0;border-top:1px solid #333331;overflow:visible}
  .sel-summary{flex:1}
  .sel-keys{display:none}
  .sel-root .sel-go{width:auto;margin:0 0 0 auto;padding:10px 42px}
}
@media (max-width:620px){
  .sel-spec-band{grid-template-columns:1fr}
  .sel-counts{display:none}
  .sel-foot{flex-wrap:wrap}
  .sel-go{flex:1}
}
`;
