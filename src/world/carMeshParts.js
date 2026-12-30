// carMeshParts.js — procedural car body / wheel / livery builders.
// Exact-clone silhouettes for the shipped roster (MODEL_CUES, keyed by
// carDef.id with class fallbacks), all geometry/textures original procedural.
//
// Conventions (CONTRACT.md + task spec):
//   * Car nose points -Z, tail +Z, origin at ground centre (y = 0 is the road).
//   * Dimensions come from carDef: lengthM / widthM / wheelbaseM / wheelRadius,
//     with fallbacks 4.5 / 1.9 / 2.7 / 0.33 metres. Optional heightM (overall,
//     drives hScale), cabin{widthM,lengthM,zM}/cabinWidthM/... and
//     wing{spanM,chordM,heightM,angleDeg}/wingSpanM/... plus bodyStyle
//     ('hatch'|'coupe'|'roadster'|'open'|'mid'|'muscle'|'boxy'|'gt'|...)
//     are honoured defensively when present (see carDimensions/bodyStyleCue);
//     absent or malformed fields fall back to the archetype cues.
//   * Axles sit at z = -wheelbaseM/2 (front) and +wheelbaseM/2 (rear), hub height
//     = wheelRadius. The caller (carMesh.js) positions buildWheel() groups there.
//   * Low-poly, castShadow on solid parts, shared geometries / static materials
//     cached across cars. Paint, glass, carbon and light materials are per-car
//     instances so brake/headlight flashing or paint tweaks never leak between
//     cars on a grid.
//
// Body shells are lofted BufferGeometries: a symmetric cross-section profile is
// swept through stations along the car, which gives a genuinely tapered nose,
// waist, haunches over the rear axle and a separate glass greenhouse instead of
// a stack of boxes. Bolt-on aero / trim is boxes, cylinders, spheres and tori,
// with repetitive small parts (spokes, diffuser fins, vent slats, suspension
// arms) merged into single meshes to keep draw calls down on a full grid.

import * as THREE from 'three';

/* ------------------------------------------------------------------ utils */

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback) => (Number.isFinite(+v) && +v > 0 ? +v : fallback);

export function carClassOf(carDef) {
  const c = String((carDef && (carDef.class || carDef.carClass || carDef.type)) || 'road')
    .toLowerCase();
  return ['road', 'gt3', 'formula', 'classic', 'drift'].includes(c) ? c : 'road';
}

/**
 * Defensive field lookup: teammate data may carry dims flat on carDef
 * (lengthM/heightM/cabinWidthM/wingSpanM...), under short aliases
 * (length/height/wheelbase), or nested (dimensions{}, cabin{}, wing{},
 * aero{}). First finite positive value wins; anything else is ignored so
 * a half-landed data change can never NaN the geometry.
 */
function pickNum(sources, keys) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const k of keys) {
      const v = +src[k];
      if (Number.isFinite(v) && v > 0) return v;
    }
  }
  return undefined;
}
function dimSources(d) {
  return [d, d.dimensions, d.dims, d.body, d.size];
}
/** Authored overall top (m, before hScale) for the car's archetype. */
function authoredTopOf(d) {
  const cue = MODEL_CUES[String((d && d.id) || '')] || {};
  if (cue.roofY) return cue.roofY;
  const styled = bodyStyleCue(d); // function declaration, hoisted
  if (styled && styled.roofY) return styled.roofY;
  const arch = (styled && styled.arch) || cue.arch
    || (CLASS_CUES[carClassOf(d)] || {}).arch;
  const archTop = { formula: 1.12, classicFormula: 1.16, openTub: 1.16 }[arch];
  if (archTop) return archTop;
  return (CLASS_CUES[carClassOf(d)] || {}).roofY || 1.27;
}

export function carDimensions(carDef) {
  const d = carDef || {};
  const src = dimSources(d);
  const lengthM = clamp(pickNum(src, ['lengthM', 'length', 'overallLengthM']) ?? 4.5, 2.5, 6.5);
  const widthM = clamp(pickNum(src, ['widthM', 'width', 'overallWidthM']) ?? 1.9, 1.2, 2.6);
  const wheelbaseM = clamp(
    pickNum(src, ['wheelbaseM', 'wheelbase']) ?? 2.7, 1.6, Math.min(4.2, lengthM * 0.92));
  const wheelDia = pickNum(src, ['wheelDiameterM', 'tyreDiameterM', 'tireDiameterM']);
  const wheelRadius = clamp(
    pickNum(src, ['wheelRadius', 'wheelRadiusM', 'tyreRadiusM', 'tireRadiusM'])
      ?? (wheelDia ? wheelDia / 2 : 0.33), 0.2, 0.55);
  // Overall height, when the data provides it, is authoritative: scale all
  // authored heights so the roof/airbox lands on it. Otherwise heights are
  // authored for a ~4.5 m car and stretched gently with length (legacy).
  const heightRaw = pickNum(src, ['heightM', 'height', 'overallHeightM', 'roofHeightM']);
  const authoredTop = authoredTopOf(d);
  const hScale = heightRaw
    ? clamp(heightRaw / authoredTop, 0.72, 1.30)
    : clamp(lengthM / 4.5, 0.9, 1.12);
  const heightM = heightRaw ? clamp(heightRaw, 0.7, 2.2) : authoredTop * hScale;

  // Cabin overrides (all optional): width/length in m or fraction of the
  // car, centre as absolute z in metres (cabinCenterZM, nose -Z) or a
  // fore/aft shift fraction. Silhouette heights (nose/beltline/roof/deck)
  // are absolute metres when present.
  const sil = (d.silhouette && typeof d.silhouette === 'object') ? d.silhouette : {};
  const cabinSrc = [d, d.cabin, d.dimensions, d.dims];
  const cabinWidthM = pickNum(cabinSrc, ['cabinWidthM'])
    ?? pickNum([d.cabin], ['widthM', 'width']);
  const cabinWidthFrac = pickNum(cabinSrc, ['cabinWidthFrac', 'cabinWidthFraction']);
  const cabinLengthM = pickNum(cabinSrc, ['cabinLengthM'])
    ?? pickNum([d.cabin], ['lengthM', 'length']);
  const cabinLengthFrac = pickNum(cabinSrc, ['cabinLengthFrac', 'cabinLengthFraction']);
  const cabinCenterZM = (() => {
    const v = +(d.cabinCenterZM ?? d.cabinCentreZM
      ?? (d.cabin && (d.cabin.centerZM ?? d.cabin.centreZM)));
    return Number.isFinite(v) ? clamp(v, -lengthM * 0.35, lengthM * 0.35) : undefined;
  })();
  const cabinZRaw = (() => {
    const v = +(d.cabinZM ?? d.cabinOffsetM ?? d.cabinZ
      ?? (d.cabin && (d.cabin.zM ?? d.cabin.offsetM ?? d.cabin.z)));
    return Number.isFinite(v) && v !== 0 ? v : undefined;
  })();
  const cabin = {
    widthFrac: cabinWidthM ? clamp(cabinWidthM / widthM, 0.45, 0.95)
      : cabinWidthFrac ? clamp(cabinWidthFrac, 0.45, 0.95) : undefined,
    lengthFrac: cabinLengthM ? clamp(cabinLengthM / lengthM, 0.18, 0.75)
      : cabinLengthFrac ? clamp(cabinLengthFrac, 0.18, 0.75) : undefined,
    centerZM: cabinCenterZM,
    zFrac: cabinZRaw === undefined ? undefined
      : clamp(Math.abs(cabinZRaw) > 1.5 ? cabinZRaw / lengthM : cabinZRaw, -0.25, 0.25),
    beltYM: pickNum(cabinSrc, ['beltHeightM', 'beltYM', 'beltlineHeightM'])
      ?? pickNum([sil], ['beltlineHeightM', 'beltHeightM']),
    roofYM: pickNum(cabinSrc, ['roofYM']) ?? pickNum([sil], ['roofHeightM']),
    noseYM: pickNum([d, sil], ['noseHeightM', 'noseYM']),
    deckYM: pickNum([d, sil], ['rearDeckHeightM', 'deckHeightM', 'deckYM']),
  };
  // Rear-wing overrides (all optional, absolute metres / degrees).
  const wingSrc = [d, d.wing, d.aero, d.rearWing, sil];
  const wingSpanM = pickNum(wingSrc, ['wingSpanM', 'spanM', 'rearWingSpanM']);
  const wingSpanFrac = pickNum(wingSrc, ['wingSpanFrac', 'spanFrac']);
  const wing = {
    spanM: wingSpanM ? clamp(wingSpanM, 0.5, widthM * 1.05)
      : wingSpanFrac ? clamp(wingSpanFrac, 0.3, 1.05) * widthM : undefined,
    chordM: (() => { const v = pickNum(wingSrc, ['wingChordM', 'chordM', 'rearWingChordM']);
      return v ? clamp(v, 0.12, 0.7) : undefined; })(),
    heightM: (() => { const v = pickNum(wingSrc, ['wingHeightM', 'rearWingHeightM']);
      return v ? clamp(v, 0.5, 1.9) : undefined; })(),
    angleDeg: (() => { const v = +(d.wingAngleDeg ?? (d.wing && d.wing.angleDeg)
      ?? (d.aero && d.aero.wingAngleDeg));
      return Number.isFinite(v) && v !== 0 ? clamp(v, -5, 45) : undefined; })(),
    frontSpanM: (() => { const v = pickNum(wingSrc, ['frontWingSpanM']);
      return v ? clamp(v, 0.6, widthM * 1.05) : undefined; })(),
    type: sil.wingType || d.wingType || undefined,
  };
  const groundClearanceM = (() => {
    const v = pickNum([d, sil], ['groundClearanceM']);
    return v ? clamp(v, 0.03, 0.20) : undefined;
  })();
  return {
    lengthM, widthM, wheelbaseM, wheelRadius, heightM, cabin, wing,
    groundClearanceM,
    halfL: lengthM / 2, halfW: widthM / 2,
    frontAxleZ: -wheelbaseM / 2, rearAxleZ: wheelbaseM / 2,
    hScale,
    cls: carClassOf(d),
  };
}

/** Tyre width (m) by class and axle — formula/GT3 run wide rubber. */
export function wheelWidthFor(carDef, front) {
  const cls = carClassOf(carDef);
  const table = {
    road:    [0.24, 0.26],
    gt3:     [0.32, 0.36],
    formula: [0.38, 0.42],
    classic: [0.18, 0.20],
    drift:   [0.28, 0.32],
  };
  const cue = modelOf(carDef).wheel;
  // Explicit tyre widths from the data (wheelWidthFrontM/RearM) win over
  // the authored cue/table so arch/tyre fitment tracks the roster.
  const dataW = pickNum([carDef || {}],
    front ? ['wheelWidthFrontM', 'tyreWidthFrontM'] : ['wheelWidthRearM', 'tyreWidthRearM']);
  const w = dataW ?? (cue && cue.w ? cue.w[front ? 0 : 1] : table[cls][front ? 0 : 1]);
  const widthM = num(carDef && carDef.widthM, 1.9);
  return clamp(w, 0.14, Math.max(widthM * 0.34, 0.20));
}

function parseColor(colorHex, carDef) {
  const raw = colorHex ?? (carDef && Array.isArray(carDef.colors) ? carDef.colors[0] : undefined);
  try {
    if (raw === undefined || raw === null) return new THREE.Color(0xb02020);
    return new THREE.Color(raw);
  } catch {
    return new THREE.Color(0xb02020);
  }
}

function accentColor(carDef, paint) {
  const raw = carDef && (carDef.accentColor || carDef.liveryColor || carDef.accent);
  if (raw !== undefined && raw !== null) {
    try { return new THREE.Color(raw); } catch { /* fall through */ }
  }
  const cueAccent = modelOf(carDef).accent;
  if (cueAccent !== undefined) {
    const c = new THREE.Color(cueAccent);
    // Keep the stripe legible if the user picked a matching paint colour.
    if (Math.abs(c.r - paint.r) + Math.abs(c.g - paint.g) + Math.abs(c.b - paint.b) > 0.35) return c;
  }
  const lum = 0.2126 * paint.r + 0.7152 * paint.g + 0.0722 * paint.b;
  return new THREE.Color(lum < 0.45 ? 0xf2f2ee : 0x14161a);
}

function racingNumber(carDef, explicit, paintHex) {
  const n = explicit ?? (carDef && (carDef.number ?? carDef.racingNumber ?? carDef.carNumber));
  if (Number.isFinite(+n) && +n > 0) return Math.floor(+n) % 1000;
  // Seed by model + paint: colour choice IS the skin/livery here, so the
  // same model in different liveries carries different numbers (AC skins
  // have fixed numbers), while hero/preview/race of one skin agree.
  const seed = String((carDef && (carDef.id || carDef.name || carDef.brand)) || 'web-ac')
    + '|' + String(paintHex || '');
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return 2 + (h % 97); // deterministic 2..98
}

/* ------------------------------------------------------- per-model cues */
// Exact-clone silhouettes for the shipped roster (src/data/cars.js), built
// from original procedural geometry only — no manufacturer/Kunos assets.
// Heights are authored metres before hScale (see carDimensions); cabinZ
// shifts the greenhouse fore/aft so layout reads at a glance: mid-engine
// cars sit forward over a long rear deck, front-engine GTs sit back behind
// a long bonnet. Unknown ids fall back to their class archetype.
const MODEL_CUES = {
  'abarth-500-assetto-corse': {
    arch: 'hatch', beltY: 0.86, roofY: 1.58, deckY: 0.98, hoodY: 0.78,
    cabinZ: 0.02, cabinW: 0.80, noseY: 0.62, tailW: 0.88,
    lights: 'round2', tail: 'round1', grille: 'abarth', exhaust: 'dualCentre',
    spoiler: 'roof', roundels: true, stripes: 'side', accent: 0xc8102e,
    wheel: { w: [0.23, 0.23], spokes: 10, rim: 0xf0eee8, slick: false, ring: 0xc8102e },
  },
  'bmw-m3-e92': {
    arch: 'coupe', beltY: 0.82, roofY: 1.38, deckY: 0.94, hoodY: 0.76,
    cabinZ: 0.03, cabinW: 0.78, noseY: 0.60, tailW: 0.92, carbonRoof: true,
    lights: 'angel', tail: 'bar', grille: 'kidney', exhaust: 'quad2x2',
    spoiler: 'lip', roundels: false, stripes: 'mSide', accent: 0x2e7fc2,
    wheel: { w: [0.25, 0.27], spokes: 10, rim: 0xb9bec6, slick: false },
  },
  'ferrari-458-italia': {
    arch: 'mid', beltY: 0.74, roofY: 1.20, deckY: 0.90, hoodY: 0.70,
    cabinZ: -0.055, cabinW: 0.76, noseY: 0.50, tailW: 0.96, engineGlass: true,
    lights: 'vertical', tail: 'round1', grille: 'wideMouth', exhaust: 'tripleCentre',
    spoiler: 'ducktail', roundels: false, stripes: 'none', accent: 0xf4f4f0, sideIntake: 'scoop',
    wheel: { w: [0.24, 0.29], spokes: 5, rim: 0x3a3d42, slick: false },
  },
  'nissan-gt-r-nismo': {
    arch: 'muscle', beltY: 0.84, roofY: 1.34, deckY: 0.98, hoodY: 0.77,
    cabinZ: 0.015, cabinW: 0.78, noseY: 0.62, tailW: 0.97, carbonRoof: true,
    lights: 'swept', tail: 'round2', grille: 'gtr', exhaust: 'quad',
    spoiler: 'gtWing', roundels: false, stripes: 'pinstripe', accent: 0xc8102e, sideIntake: 'fenderVent',
    wheel: { w: [0.26, 0.29], spokes: 6, rim: 0x232528, slick: false, ring: 0xc8102e },
  },
  'bmw-z4-gt3': {
    arch: 'gtFront', beltY: 0.72, roofY: 1.24, deckY: 0.88, hoodY: 0.70,
    cabinZ: 0.055, cabinW: 0.72, noseY: 0.54, tailW: 0.95,
    lights: 'angular', tail: 'slim', grille: 'kidney', exhaust: 'side',
    spoiler: 'gt3Wing', roundels: true, stripes: 'mSide', accent: 0x2e7fc2, sideIntake: 'louvres',
    wheel: { w: [0.32, 0.35], spokes: 10, rim: 0x2b2e33, slick: true, ring: 0xf5b301 },
  },
  'mclaren-mp4-12c-gt3': {
    arch: 'gtMid', beltY: 0.70, roofY: 1.18, deckY: 0.86, hoodY: 0.64,
    cabinZ: -0.045, cabinW: 0.72, noseY: 0.50, tailW: 0.96, engineGlass: true,
    lights: 'swoosh', tail: 'slim', grille: 'wideMouth', exhaust: 'dualHigh',
    spoiler: 'gt3Wing', roundels: true, stripes: 'slash', accent: 0x14161a, sideIntake: 'scoop',
    wheel: { w: [0.32, 0.35], spokes: 10, rim: 0x17191c, slick: true, ring: 0xff8000 },
  },
  'mercedes-benz-sls-amg-gt3': {
    arch: 'gtFront', beltY: 0.74, roofY: 1.26, deckY: 0.90, hoodY: 0.72,
    cabinZ: 0.07, cabinW: 0.72, noseY: 0.56, tailW: 0.95, gullwing: true,
    lights: 'vertical', tail: 'slim', grille: 'singleBar', exhaust: 'side',
    spoiler: 'gt3Wing', roundels: true, stripes: 'slash', accent: 0x00a19a, sideIntake: 'fenderVent',
    wheel: { w: [0.32, 0.35], spokes: 10, rim: 0x4a4238, slick: true, ring: 0xf4f4f0 },
  },
  'ferrari-sf15-t': {
    arch: 'formula', halo: false, accent: 0xf4f4f0, stripes: 'formulaWhite',
    wheel: { w: [0.36, 0.40], spokes: 10, rim: 0x2b2e33, slick: true, ring: 0xf4f4f0 },
  },
  'ferrari-312t': {
    arch: 'classicFormula', accent: 0xf4f4f0, stripes: 'heritage', roundels: true,
    wheel: { w: [0.26, 0.40], spokes: 5, rim: 0xc9a86a, slick: true, ring: null },
  },
  'bmw-m3-e30-drift': {
    arch: 'boxy', beltY: 0.80, roofY: 1.42, deckY: 0.96, hoodY: 0.73,
    cabinZ: 0.01, cabinW: 0.78, noseY: 0.62, tailW: 0.94, boxFlares: true,
    lights: 'quadRound', tail: 'e30bar', grille: 'kidney', exhaust: 'dualLeft',
    spoiler: 'driftWing', roundels: true, stripes: 'mSide', accent: 0xe10600,
    wheel: { w: [0.26, 0.30], spokes: 5, rim: 0xe8e6e0, slick: false, deepDish: true },
  },
  'lotus-elise-sc': {
    arch: 'tinyMid', beltY: 0.72, roofY: 1.26, deckY: 0.86, hoodY: 0.69,
    cabinZ: -0.03, cabinW: 0.74, noseY: 0.52, tailW: 0.94, targa: true, roadster: true,
    lights: 'round2', tail: 'round2', grille: 'oval', exhaust: 'dualCentre',
    spoiler: 'lip', roundels: false, stripes: 'centre', accent: 0x355e3b, sideIntake: 'scoop',
    wheel: { w: [0.20, 0.23], spokes: 7, rim: 0x8a8d93, slick: false },
  },
  'ktm-x-bow-r': {
    arch: 'openTub', accent: 0x14161a, stripes: 'slash', roundels: true,
    wheel: { w: [0.24, 0.28], spokes: 5, rim: 0x17191c, slick: false, ring: 0xff6a00 },
  },
};
const CLASS_CUES = {
  road: { arch: 'coupe', beltY: 0.70, roofY: 1.27, deckY: 0.86, hoodY: 0.70, cabinZ: 0, cabinW: 0.79, noseY: 0.55, tailW: 0.90, lights: 'swept', tail: 'bar', grille: 'wideMouth', exhaust: 'dual', spoiler: 'lip', roundels: false, stripes: 'centre' },
  gt3: { arch: 'gtFront', beltY: 0.66, roofY: 1.21, deckY: 0.83, hoodY: 0.65, cabinZ: 0, cabinW: 0.75, noseY: 0.50, tailW: 0.94, lights: 'angular', tail: 'slim', grille: 'wideMouth', exhaust: 'dualCentre', spoiler: 'gt3Wing', roundels: true, stripes: 'slash', sideIntake: 'scoop' },
  formula: { arch: 'formula', halo: true, stripes: 'slash' },
  classic: { arch: 'classicRoad', beltY: 0.82, roofY: 1.41, deckY: 0.79, hoodY: 0.84, cabinZ: 0, cabinW: 0.76, noseY: 0.68, tailW: 0.78, lights: 'round2', tail: 'round1', grille: 'oval', exhaust: 'dual', spoiler: 'none', roundels: true, stripes: 'centre' },
  drift: { arch: 'boxy', beltY: 0.70, roofY: 1.25, deckY: 0.84, hoodY: 0.67, cabinZ: 0, cabinW: 0.79, noseY: 0.53, tailW: 0.92, lights: 'swept', tail: 'bar', grille: 'wideMouth', exhaust: 'dualLeft', spoiler: 'driftWing', roundels: true, stripes: 'slash' },
};
/**
 * Silhouette archetype from an explicit body-style field, for cars with no
 * MODEL_CUES entry (or a data-side restyle). Returns cue overrides or null.
 * Known roster ids keep their authored cues; only the arch is restyled.
 */
function bodyStyleCue(carDef) {
  const sil = (carDef && carDef.silhouette && typeof carDef.silhouette === 'object')
    ? carDef.silhouette : {};
  const raw = String((carDef && (carDef.bodyStyle || carDef.bodyType
    || sil.bodyStyle || sil.style
    || (typeof carDef.silhouette === 'string' ? carDef.silhouette : '')
    || carDef.arch || (carDef.body && carDef.body.style))) || '').toLowerCase();
  if (!raw) return null;
  const engine = String(sil.enginePosition || (carDef && carDef.enginePosition) || '')
    .toLowerCase();
  if (/hatch/.test(raw)) return { arch: 'hatch', beltY: 0.86, roofY: 1.52, deckY: 0.98,
    hoodY: 0.78, cabinW: 0.80, noseY: 0.62, spoiler: 'roof' };
  if (/roadster|convertible|cabrio|spyder|spider|targa/.test(raw)) return { arch: 'tinyMid',
    roadster: true, targa: true, beltY: 0.72, roofY: 1.22, deckY: 0.86, hoodY: 0.68,
    cabinZ: -0.03, cabinW: 0.74, noseY: 0.52, spoiler: 'lip' };
  if (/opentub|open|tub|track.?day|exo/.test(raw)) return { arch: 'openTub' };
  if (/classicformula/.test(raw)) return { arch: 'classicFormula' };
  if (/boxy|wedge|e30/.test(raw)) return { arch: 'boxy', boxFlares: true, beltY: 0.80,
    roofY: 1.42, deckY: 0.96, hoodY: 0.73, cabinW: 0.78, noseY: 0.62 };
  if (/gtcoupe|gt|widebody|wide-body/.test(raw)) return {
    arch: engine === 'mid' ? 'gtMid' : 'gtFront', beltY: 0.72, roofY: 1.24,
    deckY: 0.88, hoodY: 0.70, cabinZ: engine === 'mid' ? -0.045 : 0.05,
    cabinW: 0.72, noseY: 0.54, spoiler: 'gt3Wing', roundels: true,
    sideIntake: engine === 'mid' ? 'scoop' : 'louvres',
    engineGlass: engine === 'mid' };
  if (/mid|supercar/.test(raw)) return { arch: 'mid', beltY: 0.74, roofY: 1.20, deckY: 0.90,
    hoodY: 0.70, cabinZ: -0.055, cabinW: 0.76, noseY: 0.50, engineGlass: true,
    sideIntake: 'scoop', spoiler: 'ducktail' };
  if (/muscle|gt-?r|fastback/.test(raw)) return { arch: 'muscle', beltY: 0.84, roofY: 1.34,
    deckY: 0.98, hoodY: 0.77, cabinW: 0.78, noseY: 0.62, spoiler: 'gtWing' };
  if (/coupe|coupé|saloon|sedan/.test(raw)) return { arch: 'coupe', beltY: 0.82, roofY: 1.38,
    deckY: 0.94, hoodY: 0.76, cabinZ: 0.03, cabinW: 0.78, noseY: 0.60, spoiler: 'lip' };
  if (/classic|vintage|historic/.test(raw)) return { arch: 'classicRoad' };
  if (/formula|single.?seat/.test(raw)) return { arch: 'formula' };
  return null;
}

function modelOf(carDef) {
  const cls = carClassOf(carDef);
  const cue = MODEL_CUES[String((carDef && carDef.id) || '')] || {};
  const styled = bodyStyleCue(carDef);
  // Roster cue wins over a generic style string; style fills unknown cars.
  const merged = { ...CLASS_CUES[cls], ...(styled || {}), ...cue };
  if (styled && !cue.arch) merged.arch = styled.arch;
  return { ...merged, cls, id: String((carDef && carDef.id) || '') };
}

/** Public: which silhouette archetype a carDef will build as. */
export function silhouetteOf(carDef) {
  return modelOf(carDef).arch;
}

/* ------------------------------------------------- cached shared resources */

const geoCache = new Map();
function cachedGeo(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
const unitBox = () => cachedGeo('box', () => new THREE.BoxGeometry(1, 1, 1));
const unitSphere = () => cachedGeo('sphere', () => new THREE.SphereGeometry(0.5, 18, 12));
const unitCyl = () => cachedGeo('cyl', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 20));
const unitCylLow = () => cachedGeo('cylLow', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
const unitPlane = () => cachedGeo('plane', () => new THREE.PlaneGeometry(1, 1));
const halfDisc = () => cachedGeo('halfDisc',
  () => new THREE.CircleGeometry(1, 24, 0, Math.PI)); // upper half, XY plane
const torusGeo = (r, tube, arc = Math.PI * 2) => cachedGeo(
  `torus:${r.toFixed(3)}:${tube.toFixed(3)}:${arc.toFixed(2)}`,
  () => new THREE.TorusGeometry(r, tube, 8, 28, arc));

const matCache = new Map();
function cachedMat(key, make) {
  let m = matCache.get(key);
  if (!m) { m = make(); matCache.set(key, m); }
  return m;
}
const std = (opts) => new THREE.MeshStandardMaterial(opts);
const PHYSICAL_ONLY = [
  'clearcoat', 'clearcoatRoughness', 'clearcoatNormalScale', 'clearcoatNormalMap',
  'ior', 'specularIntensity', 'specularColor', 'specularIntensityMap', 'specularColorMap',
  'sheen', 'sheenColor', 'sheenRoughness', 'sheenColorMap', 'sheenRoughnessMap',
  'anisotropy', 'anisotropyRotation', 'anisotropyMap',
];
/** MeshPhysicalMaterial with a standard-material fallback for safe degradation. */
function physical(opts) {
  try { return new THREE.MeshPhysicalMaterial(opts); }
  catch {
    const o = { ...opts };
    for (const k of PHYSICAL_ONLY) delete o[k];
    return std(o);
  }
}

// envMapIntensity takes effect automatically once scene.environment is set by
// Environment; no explicit envMap is assigned to any car material.
const trimMat = () => cachedMat('trim', () => std({
  color: 0x101214, roughness: 0.8, metalness: 0.1, envMapIntensity: 0.5,
}));
const intakeMat = () => cachedMat('intake', () => std({
  color: 0x050607, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.2,
}));
const archMat = () => cachedMat('arch', () => std({
  color: 0x0a0b0c, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.15,
}));
// Brushed / polished metals use slight anisotropy so highlights stretch
// along the part like spun or grained metal instead of reading as plastic.
const chromeMat = () => cachedMat('chrome', () => physical({
  color: 0xdfe6ea, roughness: 0.13, metalness: 1.0,
  anisotropy: 0.35, anisotropyRotation: 0.0, envMapIntensity: 1.45,
}));
const steelMat = () => cachedMat('steel', () => physical({
  color: 0x9aa1a6, roughness: 0.36, metalness: 0.92,
  anisotropy: 0.45, anisotropyRotation: 0.0, envMapIntensity: 1.25,
}));
const darkMetalMat = () => cachedMat('darkMetal', () => physical({
  color: 0x2b2e33, roughness: 0.42, metalness: 0.85,
  anisotropy: 0.4, anisotropyRotation: 0.0, envMapIntensity: 1.15,
}));
const interiorMat = () => cachedMat('interior', () => physical({
  color: 0x2a2c33, roughness: 0.92, metalness: 0.0,
  sheen: 0.25, sheenRoughness: 0.85, sheenColor: new THREE.Color(0x565b66),
  envMapIntensity: 0.6,
}));
const seatMat = () => cachedMat('seat', () => physical({
  color: 0x3a3d4a, roughness: 0.86, metalness: 0.0,
  sheen: 0.55, sheenRoughness: 0.65, sheenColor: new THREE.Color(0x767c8f),
  envMapIntensity: 0.7,
}));
const redTrimMat = () => cachedMat('redTrim', () => physical({
  color: 0xc01818, roughness: 0.38, metalness: 0.15,
  clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.2,
}));
// Amber lens: glossy clearcoat + IOR/specular approximates a backlit plastic
// lens without paying for transmission; emissive keeps the indicator glowing.
const amberMat = () => cachedMat('amber', () => physical({
  color: 0xcc7711, emissive: 0xcc6600, emissiveIntensity: 0.55,
  roughness: 0.18, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.05,
  ior: 1.5, specularIntensity: 1.0, envMapIntensity: 1.25,
}));
const mirrorMat = () => cachedMat('mirror', () => physical({
  color: 0xcfe0e8, roughness: 0.03, metalness: 1.0, envMapIntensity: 1.6,
}));

function carbonTexture() {
  return cachedMat('carbonTex', () => {
    try {
      if (typeof document === 'undefined') return null;
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      g.fillStyle = '#17191c'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#22262b';
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        if ((x + y) % 2 === 0) g.fillRect(x * 8, y * 8, 8, 4);
        else g.fillRect(x * 8, y * 8 + 4, 8, 4);
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(6, 6);
      if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    } catch { return null; }
  });
}

export function paintFinish(color) {
  // Finish inferred from the colour itself (roster has no finish field):
  // near-neutral mid/light = metallic, near-white = pearl, near-black =
  // satin, saturated = solid gloss. Judged in sRGB, not linear working space.
  const srgb = (color && color.isColor ? color.clone() : new THREE.Color(color))
    .convertLinearToSRGB();
  const mx = Math.max(srgb.r, srgb.g, srgb.b), mn = Math.min(srgb.r, srgb.g, srgb.b);
  const lum = 0.2126 * srgb.r + 0.7152 * srgb.g + 0.0722 * srgb.b;
  const sat = mx - mn;
  if (lum > 0.82 && sat < 0.10) {
    return { metalness: 0.10, roughness: 0.26, clearcoat: 1.0, clearcoatRoughness: 0.04,
             iridescence: 0.35, iridescenceIOR: 1.3 };
  }
  if (sat < 0.09 && lum > 0.16) {
    return { metalness: 0.85, roughness: 0.30, clearcoat: 0.7, clearcoatRoughness: 0.10 };
  }
  if (lum <= 0.09 && sat < 0.06) {
    return { metalness: 0.30, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.14 };
  }
  return { metalness: 0.27, roughness: 0.26, clearcoat: 1.0, clearcoatRoughness: 0.04 };
}

function makePaintMaterial(color) {
  const opts = {
    color, ...paintFinish(color), envMapIntensity: 1.35,
    ior: 1.5, specularIntensity: 1.0,
  };
  try { return new THREE.MeshPhysicalMaterial(opts); }
  catch { return std({ color, metalness: 0.15, roughness: 0.32 }); }
}
function makeGlassMaterial() {
  // Blue-grey and genuinely see-through: seats/dash/pillars must read
  // through it, otherwise the greenhouse is just a black cabin box.
  const opts = {
    color: 0x33505f, metalness: 0.0, roughness: 0.05,
    transparent: true, opacity: 0.55, envMapIntensity: 1.7,
    clearcoat: 1.0, clearcoatRoughness: 0.02, ior: 1.5, specularIntensity: 1.0,
    depthWrite: false,
  };
  try { return new THREE.MeshPhysicalMaterial(opts); }
  catch {
    return std({
      color: 0x33505f, metalness: 0.0, roughness: 0.06,
      transparent: true, opacity: 0.55, depthWrite: false,
    });
  }
}
function makeCarbonMaterial() {
  const map = carbonTexture();
  const opts = {
    color: map ? 0xffffff : 0x1a1c20, roughness: 0.36, metalness: 0.35,
    clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.3,
  };
  if (map) opts.map = map;
  return physical(opts);
}

/* ------------------------------------------------------- mesh constructors */

function finish(mesh, name, cast = true) {
  mesh.name = name;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

/** Scaled unit box. size/pos are [x,y,z], rot is Euler [x,y,z]. */
function box(parent, mat, size, pos, rot, name) {
  const m = new THREE.Mesh(unitBox(), mat);
  m.scale.set(size[0], size[1], size[2]);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  parent.add(finish(m, name || 'box'));
  return m;
}
/** Scaled unit sphere (diameter 1) — bevel-ish blobs: fenders, mirror shells. */
function blob(parent, mat, size, pos, rot, name) {
  const m = new THREE.Mesh(unitSphere(), mat);
  m.scale.set(size[0], size[1], size[2]);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  parent.add(finish(m, name || 'blob'));
  return m;
}
/** Cylinder of given radius/length; axis 'x' | 'y' | 'z'. */
function cyl(parent, mat, radius, length, pos, axis = 'y', name, low = false) {
  const m = new THREE.Mesh(low ? unitCylLow() : unitCyl(), mat);
  m.scale.set(radius * 2, length, radius * 2);
  m.position.set(pos[0], pos[1], pos[2]);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  else if (axis === 'z') m.rotation.x = Math.PI / 2;
  parent.add(finish(m, name || 'cyl'));
  return m;
}
/** Beam (thin cylinder) between two points — suspension arms, stalks, struts. */
function beam(parent, mat, a, b, radius, name) {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = vb.clone().sub(va);
  const len = Math.max(dir.length(), 1e-4);
  const m = new THREE.Mesh(unitCylLow(), mat);
  m.scale.set(radius * 2, len, radius * 2);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(finish(m, name || 'beam'));
  return m;
}

/**
 * Merge transformed copies of simple geometries into one mesh.
 * parts: [{geo, pos:[x,y,z], rot:[x,y,z], scale:[x,y,z]}]
 */
function mergedMesh(parts, mat, name) {
  const pos = [], nor = [], uv = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    e.set(...(p.rot || [0, 0, 0]));
    q.setFromEuler(e);
    m4.compose(
      new THREE.Vector3(...(p.pos || [0, 0, 0])), q,
      new THREE.Vector3(...(p.scale || [1, 1, 1])));
    g.applyMatrix4(m4);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    if (g.attributes.uv) uv.push(...g.attributes.uv.array);
    else uv.push(...new Float32Array(g.attributes.position.count * 2));
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return finish(new THREE.Mesh(geo, mat), name || 'merged');
}

/* ------------------------------------------------------------- lofted shell */

// Cross-section profiles: [xFractionOfHalfWidth, yFractionBottomToTop],
// ordered from bottom-centre, up the left side, over the crown, down the right.
const PROFILE_BODY = [
  [0, 0], [-0.74, 0.015], [-0.95, 0.16], [-1, 0.44], [-0.985, 0.70],
  [-0.90, 0.89], [-0.62, 0.99], [-0.30, 1.02], [0, 1.03], [0.30, 1.02],
  [0.62, 0.99], [0.90, 0.89], [0.985, 0.70], [1, 0.44], [0.95, 0.16],
  [0.74, 0.015],
];
const PROFILE_CABIN = [
  [0, 0], [-0.80, 0.02], [-0.98, 0.22], [-1, 0.52], [-0.92, 0.80],
  [-0.72, 0.96], [-0.40, 1.0], [0, 1.01], [0.40, 1.0], [0.72, 0.96],
  [0.92, 0.80], [1, 0.52], [0.98, 0.22], [0.80, 0.02],
];
const PROFILE_ROUND = [ // monocoque / airbox / fin slabs
  [0, 0], [-0.72, 0.04], [-0.97, 0.28], [-1, 0.55], [-0.88, 0.82],
  [-0.55, 0.97], [0, 1.0], [0.55, 0.97], [0.88, 0.82], [1, 0.55],
  [0.97, 0.28], [0.72, 0.04],
];

/** One Chaikin corner-cut pass over a closed profile (keeps bottom centre). */
function smoothProfile(profile) {
  const out = [];
  for (let i = 0; i < profile.length; i++) {
    const [ax, ay] = profile[i];
    const [bx, by] = profile[(i + 1) % profile.length];
    out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
    out.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
  }
  return out;
}

/**
 * Catmull-Rom midpoint between stations i and i+1, clamped to the segment's
 * own range (plus a hair) so smoothing can never bulge past the authored
 * width/height or dip under the floor. This turns the faceted station-to-
 * station shell into a continuous nose/roofline/deck curve.
 */
function stationMidpoint(stations, i) {
  const p0 = stations[Math.max(i - 1, 0)], p1 = stations[i];
  const p2 = stations[i + 1], p3 = stations[Math.min(i + 2, stations.length - 1)];
  const mid = {};
  for (const k of ['z', 'w', 'y0', 'y1']) {
    const cr = 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * 0.5
      + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * 0.25
      + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * 0.125);
    const lo = Math.min(p1[k], p2[k]), hi = Math.max(p1[k], p2[k]);
    const pad = (hi - lo) * 0.12 + 1e-4;
    mid[k] = clamp(cr, lo - pad, hi + pad);
  }
  mid.z = (p1.z + p2.z) / 2; // keep z strictly monotonic for the sweep
  return mid;
}

/**
 * Sweep `profile` through stations [{z, w (half width), y0, y1}].
 * Stations are Catmull-Rom subdivided and the profile Chaikin-smoothed,
 * then indexed + computeVertexNormals => genuinely smooth shading along
 * and around the shell. End caps use duplicated ring vertices so their
 * flat normals never smear into the nose/tail shading.
 */
function loftGeometry(stations, profile) {
  const key = 'loft2:' + profile.length + ':' + stations
    .map((s) => [s.z, s.w, s.y0, s.y1].map((v) => v.toFixed(3)).join(',')).join('|');
  return cachedGeo(key, () => {
    const ringPts = smoothProfile(profile);
    const ring = ringPts.length;
    const swept = [];
    stations.forEach((s, i) => {
      swept.push(s);
      if (i < stations.length - 1) swept.push(stationMidpoint(stations, i));
    });
    const positions = [], uvs = [], index = [];
    swept.forEach((s, i) => {
      for (const [fx, fy] of ringPts) {
        positions.push(fx * s.w, s.y0 + (s.y1 - s.y0) * fy, s.z);
        uvs.push((fx + 1) / 2, i / Math.max(swept.length - 1, 1));
      }
    });
    for (let i = 0; i < swept.length - 1; i++) {
      for (let j = 0; j < ring; j++) {
        const a = i * ring + j, b = i * ring + (j + 1) % ring;
        const c = a + ring, d = b + ring;
        index.push(a, c, b, b, c, d);
      }
    }
    // End caps (fan around each end ring's centroid, duplicated ring).
    for (const end of [0, swept.length - 1]) {
      const s = swept[end];
      const base = positions.length / 3;
      for (const [fx, fy] of ringPts) {
        positions.push(fx * s.w, s.y0 + (s.y1 - s.y0) * fy, s.z);
        uvs.push((fx + 1) / 2, end === 0 ? 0 : 1);
      }
      const ci = positions.length / 3;
      positions.push(0, (s.y0 + s.y1) / 2, s.z);
      uvs.push(0.5, end === 0 ? 0 : 1);
      for (let j = 0; j < ring; j++) {
        const a = base + j, b = base + (j + 1) % ring;
        if (end === 0) index.push(ci, a, b); else index.push(ci, b, a);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  });
}

function loft(parent, mat, stations, profile, name, cast = true) {
  const m = new THREE.Mesh(loftGeometry(stations, profile), mat);
  parent.add(finish(m, name, cast));
  return m;
}

/** Station helper: zFrac of length, wFrac of half width, heights in metres. */
function stationMaker(dims) {
  const { lengthM, halfW, hScale } = dims;
  return (zFrac, wFrac, y0, y1) => ({
    z: zFrac * lengthM, w: wFrac * halfW, y0: y0 * hScale, y1: y1 * hScale,
  });
}

/* ------------------------------------------------------------ livery decal */

const liveryCache = new Map();

/**
 * 512x512 transparent decal: diagonal accent stripes, white number roundel,
 * racing number, generic WEB-AC class plate (no manufacturer lettering).
 * Returns a CanvasTexture, or null if canvas is unavailable (e.g. Node).
 */
export function makeLiveryTexture(carDef, colorHex, number) {
  try {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const paint = parseColor(colorHex, carDef);
    const accent = accentColor(carDef, paint);
    const numText = String(racingNumber(carDef, number, paint.getHexString()));
    const cls = carClassOf(carDef).toUpperCase();
    // Generic plate only — no manufacturer/model lettering on the bodywork.
    const plateText = `WEB-AC ${cls}`;
    const pattern = modelOf(carDef).stripes || 'slash';
    const key = [plateText, cls, pattern, numText, paint.getHexString(), accent.getHexString()].join('|');
    if (liveryCache.has(key)) return liveryCache.get(key);

    const S = 512;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = S;
    const g = canvas.getContext('2d');
    if (!g) return null;
    const accentCss = '#' + accent.getHexString();
    const paintCss = '#' + paint.getHexString();

    // Stripe motif behind the roundel, per model (original geometry).
    g.save();
    g.translate(S / 2, S / 2);
    if (pattern === 'mSide') { // three parallel slashes, light→dark→red
      g.rotate(-0.42);
      // On a blue/red base one stripe would vanish: lay a contrast band
      // behind the trio only when the paint is close to a stripe colour.
      const srgb = paint.clone().convertLinearToSRGB();
      const nearStripe = ['#5aa7d6', '#1c3f77', '#d22630'].some((h) => {
        const c = new THREE.Color(h).convertLinearToSRGB();
        return Math.abs(c.r - srgb.r) + Math.abs(c.g - srgb.g) + Math.abs(c.b - srgb.b) < 0.55;
      });
      if (nearStripe) {
        const lum = 0.2126 * srgb.r + 0.7152 * srgb.g + 0.0722 * srgb.b;
        g.fillStyle = lum < 0.45 ? '#f2f2ee' : '#14161a'; g.globalAlpha = 0.92;
        g.fillRect(-S, 128, S * 2, 132);
      }
      ['#5aa7d6', '#1c3f77', '#d22630'].forEach((c, i) => {
        g.fillStyle = c; g.globalAlpha = 0.95;
        g.fillRect(-S, 138 + i * 40, S * 2, 30);
      });
    } else if (pattern === 'heritage' || pattern === 'formulaWhite') {
      g.fillStyle = '#f4f4f0'; g.globalAlpha = 0.96; // broad white band
      g.fillRect(-S / 2, 132, S, 74);
      g.fillStyle = accentCss === '#f4f4f0' ? '#14161a' : accentCss;
      g.fillRect(-S / 2, 206, S, 14);
    } else if (pattern === 'side' || pattern === 'pinstripe') {
      g.fillStyle = accentCss; g.globalAlpha = 0.95; // low side band + pinstripe
      g.fillRect(-S / 2, 150, S, pattern === 'side' ? 56 : 20);
      g.globalAlpha = 0.6; g.fillRect(-S / 2, 222, S, 12);
    } else if (pattern === 'centre') {
      g.fillStyle = accentCss; g.globalAlpha = 0.9; // twin centre stripes
      g.fillRect(-52, -S / 2, 40, S); g.fillRect(12, -S / 2, 40, S);
    } else if (pattern !== 'none') { // slash (GT3 / drift / X-Bow)
      g.rotate(-0.42);
      g.fillStyle = accentCss; g.globalAlpha = 0.92;
      g.fillRect(-S, -196, S * 2, 34);
      g.fillRect(-S, 150, S * 2, 52);
      g.globalAlpha = 0.55;
      g.fillRect(-S, 214, S * 2, 18);
    }
    g.restore();
    g.globalAlpha = 1;

    // Roundel.
    const cx = S / 2, cy = S / 2 - 14, r = 158;
    g.beginPath(); g.arc(cx, cy, r + 10, 0, Math.PI * 2);
    g.fillStyle = paintCss; g.fill();
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = '#f4f4f0'; g.fill();
    g.lineWidth = 7; g.strokeStyle = '#191b1e'; g.stroke();
    g.beginPath(); g.arc(cx, cy, r - 20, 0, Math.PI * 2);
    g.lineWidth = 3; g.strokeStyle = accentCss; g.stroke();

    // Class tag above the number.
    g.fillStyle = '#555a60';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 34px Arial, Helvetica, sans-serif';
    g.fillText(cls, cx, cy - 96);

    // Number, shrunk to fit the roundel.
    let fontPx = numText.length > 2 ? 150 : 196;
    g.fillStyle = '#14161a';
    do {
      g.font = `900 ${fontPx}px Arial, Helvetica, sans-serif`;
      fontPx -= 8;
    } while (g.measureText(numText).width > r * 1.55 && fontPx > 60);
    g.fillText(numText, cx, cy + 8);

    // Brand + model under the roundel, dark plate for legibility on any paint.
    let brandPx = 44;
    do {
      g.font = `800 ${brandPx}px Arial, Helvetica, sans-serif`;
      brandPx -= 3;
    } while (g.measureText(plateText).width > 400 && brandPx > 16);
    const bw = Math.min(g.measureText(plateText).width + 44, 460);
    g.fillStyle = 'rgba(16,18,22,0.88)';
    g.beginPath();
    if (g.roundRect) g.roundRect(cx - bw / 2, cy + r + 26, bw, 62, 12);
    else g.rect(cx - bw / 2, cy + r + 26, bw, 62);
    g.fill();
    g.fillStyle = '#f4f4f0';
    g.fillText(plateText, cx, cy + r + 58);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    liveryCache.set(key, tex);
    return tex;
  } catch {
    return null;
  }
}

/** Number-roundel decal plane; silently skipped if the texture failed. */
function roundel(parent, carDef, colorHex, number, size, pos, rotY, name) {
  const tex = makeLiveryTexture(carDef, colorHex, number);
  if (!tex) return null;
  const mat = cachedMat('roundel:' + tex.uuid, () => physical({
    map: tex, transparent: true, alphaTest: 0.04, depthWrite: false,
    roughness: 0.32, metalness: 0.15,
    clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.1,
    polygonOffset: true, polygonOffsetFactor: -2,
  }));
  const m = new THREE.Mesh(unitPlane(), mat);
  m.scale.set(size, size, 1);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.y = rotY;
  m.renderOrder = 2;
  parent.add(finish(m, name || 'roundel', false));
  return m;
}

/** Small dark brand+model plate (rear deck / wing endplate / nose). */
function brandPlate(parent, carDef, w, pos, rot, name) {
  try {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const text = `WEB-AC ${carClassOf(carDef).toUpperCase()}`;
    const key = 'plate:' + text;
    let tex = liveryCache.get(key);
    if (!tex) {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 96;
      const g = c.getContext('2d');
      if (!g) return null;
      g.fillStyle = 'rgba(14,16,20,0.92)'; g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#f4f4f0'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let px = 52;
      do { g.font = `800 ${px}px Arial, Helvetica, sans-serif`; px -= 3; }
      while (g.measureText(text).width > 470 && px > 16);
      g.fillText(text, 256, 50);
      tex = new THREE.CanvasTexture(c);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      liveryCache.set(key, tex);
    }
    const mat = cachedMat('plateMat:' + tex.uuid, () => std({
      map: tex, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2,
    }));
    const m = new THREE.Mesh(unitPlane(), mat);
    m.scale.set(w, w * 96 / 512, 1);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    m.renderOrder = 2;
    parent.add(finish(m, name || 'brandPlate', false));
    return m;
  } catch { return null; }
}

/* ------------------------------------------------------------------- wheel */

function treadTexture() {
  return cachedMat('treadTex', () => {
    try {
      if (typeof document === 'undefined') return null;
      const c = document.createElement('canvas');
      c.width = 256; c.height = 64;
      const g = c.getContext('2d');
      g.fillStyle = '#1a1b1d'; g.fillRect(0, 0, 256, 64);
      g.strokeStyle = '#0c0d0e'; g.lineWidth = 7; g.lineCap = 'round';
      for (let x = -32; x < 288; x += 32) { // chevron grooves
        g.beginPath(); g.moveTo(x, 4); g.lineTo(x + 16, 32); g.lineTo(x, 60); g.stroke();
      }
      g.strokeStyle = '#26282b'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 10); g.lineTo(256, 10); g.stroke();
      g.beginPath(); g.moveTo(0, 54); g.lineTo(256, 54); g.stroke();
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(14, 1);
      t.anisotropy = 4;
      if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    } catch { return null; }
  });
}

const tyreTreadMat = () => cachedMat('tyreTread', () => std({
  color: 0xffffff, map: treadTexture() || undefined, roughness: 0.96, metalness: 0.0,
  envMapIntensity: 0.35,
}));
const tyreSideMat = () => cachedMat('tyreSide', () => std({
  color: 0x1c1d1f, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.35,
}));
const discMat = () => cachedMat('brakeDisc', () => physical({
  color: 0xb9bec4, roughness: 0.30, metalness: 0.95,
  anisotropy: 0.5, anisotropyRotation: 0.0, envMapIntensity: 1.3,
}));
const caliperMat = () => cachedMat('caliper', () => physical({
  color: 0xd8a012, roughness: 0.4, metalness: 0.3,
  clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 1.1,
}));
function rimMaterial(cls, carDef) {
  const colors = {
    road: 0xc8ccd2, gt3: 0x4a4238, formula: 0x232528,
    classic: 0xe2e8ec, drift: 0xe8e6e0,
  };
  const cue = carDef ? modelOf(carDef).wheel : null;
  const color = cue && cue.rim !== undefined ? cue.rim : colors[cls];
  const painted = cls === 'drift' || color === 0xf0eee8 || color === 0xe8e6e0;
  return cachedMat('rim:' + cls + ':' + color, () => physical({
    color,
    roughness: cls === 'classic' ? 0.16 : painted ? 0.34 : 0.32,
    metalness: painted ? 0.3 : 0.92,
    anisotropy: painted ? 0.2 : 0.45, anisotropyRotation: 0.0,
    clearcoat: painted ? 0.8 : 0.0, clearcoatRoughness: 0.08,
    envMapIntensity: painted ? 1.15 : 1.35,
  }));
}
const slickMat = () => cachedMat('tyreSlick', () => std({
  color: 0x17181a, roughness: 0.88, metalness: 0.0,
}));

/**
 * One wheel, origin at the hub centre, axle along X, rolling direction -Z
 * (so spinning is rotation.x, steering is a parent group's rotation.y).
 * Spokes are modelled on both faces, so the same group works on either side
 * of the car however the caller mirrors it.
 */
export function buildWheel(carDef, front) {
  const dims = carDimensions(carDef);
  const { wheelRadius: R, cls } = dims;
  const width = wheelWidthFor(carDef, front);
  const group = new THREE.Group();
  group.name = front ? 'wheelFront' : 'wheelRear';

  const model = modelOf(carDef);
  const wcue = model.wheel || {};
  const slick = wcue.slick !== undefined ? wcue.slick
    : (cls === 'gt3' || cls === 'formula' || cls === 'classic');
  const rimR = R * (cls === 'formula' || cls === 'classic' ? 0.48
    : model.arch === 'hatch' || model.arch === 'tinyMid' ? 0.62 : 0.58);

  // Tyre: slicks are plain matte; road tyres get the chevron tread band.
  const tyreGeo = cachedGeo(`tyre:${R.toFixed(3)}:${width.toFixed(3)}`,
    () => new THREE.CylinderGeometry(R, R, width, 28, 1, false));
  const tyre = new THREE.Mesh(tyreGeo,
    [slick ? slickMat() : tyreTreadMat(), tyreSideMat(), tyreSideMat()]);
  tyre.rotation.z = Math.PI / 2; // cylinder Y axis -> axle X
  group.add(finish(tyre, 'tyre'));

  for (const s of [-1, 1]) {
    const shoulder = new THREE.Mesh(torusGeo(R * 0.955, width * 0.16), tyreSideMat());
    shoulder.rotation.y = Math.PI / 2;
    shoulder.position.x = s * width * 0.40;
    group.add(finish(shoulder, 'tyreShoulder'));
    // Sidewall ring: per-model accent (SF15-T white, GT3 lettering tint,
    // Nismo/X-Bow pinstripe); 312T period slicks stay plain.
    const ringColor = wcue.ring !== undefined ? wcue.ring
      : cls === 'formula' ? 0xd8232a : 0x2c2e30;
    if (ringColor !== null) {
      const ringMat = cachedMat('tyreRing:' + ringColor,
        () => std({ color: ringColor, roughness: 0.7, envMapIntensity: 0.35 }));
      const ring = new THREE.Mesh(
        torusGeo(R * 0.80, slick ? 0.014 : 0.008), ringMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = s * (width / 2 + 0.002);
      group.add(finish(ring, 'sidewallRing', false));
    }
    if (cls === 'classic' && !slick) { // whitewall (generic classic only)
      const ww = new THREE.Mesh(
        torusGeo(R * 0.80, R * 0.075),
        cachedMat('whitewall', () => std({ color: 0xe9e6da, roughness: 0.85, envMapIntensity: 0.35 })));
      ww.rotation.y = Math.PI / 2;
      ww.position.x = s * (width / 2 - 0.004);
      ww.scale.x = 0.35;
      group.add(finish(ww, 'whitewall', false));
    }
  }

  // Rim barrel + brake disc + caliper (visible through the spokes).
  cyl(group, darkMetalMat(), rimR, width * 0.86, [0, 0, 0], 'x', 'rimBarrel');
  cyl(group, discMat(), R * 0.42, 0.028, [0, 0, 0], 'x', 'brakeDisc');
  const caliper = box(group, caliperMat(), [width * 0.5, R * 0.30, R * 0.20],
    [0, R * 0.10, R * 0.34], null, 'brakeCaliper');
  // A caliper is fixed to the upright — it must NOT orbit with the spinning
  // wheel. carMesh reparents this to the (steering, non-spinning) pivot.
  group.userData.caliper = caliper;

  // Spokes per face + outer lip, merged. Count/width per model; drift
  // deep-dish sits the spoke face inboard of a polished lip.
  const spokeParts = [];
  const spokeLen = rimR * 0.98;
  const nSpokes = wcue.spokes || 5;
  const faceX = wcue.deepDish ? width * 0.26 : width * 0.44;
  for (const s of [-1, 1]) {
    for (let i = 0; i < nSpokes; i++) {
      const a = (i / nSpokes) * Math.PI * 2 + 0.3;
      spokeParts.push({
        geo: unitBox(),
        pos: [s * faceX, Math.cos(a) * spokeLen * 0.48, Math.sin(a) * spokeLen * 0.48],
        rot: [a, 0, 0], // local +Y (spoke length) -> radial direction (cos a, sin a) in YZ
        scale: [0.035, spokeLen, R * (nSpokes >= 10 ? 0.075 : nSpokes >= 7 ? 0.10 : 0.15)],
      });
    }
    spokeParts.push({
      geo: torusGeo(rimR, wcue.deepDish ? 0.030 : 0.018),
      pos: [s * width * 0.46, 0, 0],
      rot: [0, Math.PI / 2, 0],
      scale: [1, 1, 1],
    });
  }
  group.add(mergedMesh(spokeParts, rimMaterial(cls, carDef), 'rimSpokes'));

  // Hub + centre nut / classic chrome hubcap.
  cyl(group, rimMaterial(cls, carDef), R * 0.16, width * 0.98, [0, 0, 0], 'x', 'hub');
  if (cls === 'classic' && !slick) {
    for (const s of [-1, 1]) {
      blob(group, chromeMat(), [0.07, R * 0.52, R * 0.52],
        [s * width * 0.50, 0, 0], null, 'hubcap');
    }
  } else {
    cyl(group, slick ? redTrimMat() : darkMetalMat(),
      R * 0.075, width * 1.04, [0, 0, 0], 'x', 'centreNut', true);
  }

  group.userData.wheelRadius = R; group.userData.width = width; group.userData.front = !!front;
  return group;
}

/* ------------------------------------------------------- shared body detail */

function mergedBeams(parent, mat, beams, name) {
  const parts = beams.map(([a, b, r]) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const q = new THREE.Quaternion()
      .setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    // Reuse mergedMesh by baking the quaternion into an Euler.
    const e = new THREE.Euler().setFromQuaternion(q);
    return {
      geo: unitCylLow(),
      pos: va.add(vb).multiplyScalar(0.5).toArray(),
      rot: [e.x, e.y, e.z],
      scale: [r * 2, Math.max(dir.length(), 1e-4), r * 2],
    };
  });
  const m = mergedMesh(parts, mat, name);
  parent.add(m);
  return m;
}

/** Body half-width at a given z, interpolated from loft stations. */
function bodyHalfWidthAt(stations, z, fallback) {
  if (!stations || !stations.length) return fallback;
  if (z <= stations[0].z) return stations[0].w;
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    if (z <= b.z) {
      const t = (z - a.z) / Math.max(b.z - a.z, 1e-6);
      return a.w + (b.w - a.w) * t;
    }
  }
  return stations[stations.length - 1].w;
}

/**
 * Dark arch cavity discs + optional flare rings over each wheel.
 * Placement is derived, not fixed: centre on the hub (axle z from the
 * wheelbase, hub height = loaded radius ~0.985R, matching carMesh squash),
 * radius = tyre + a 35-55 mm arch gap, and x from the body's actual
 * half-width at that axle (stations when given) so flares sit on the
 * fender surface on narrow hatch and widebody GT3 alike, with the cavity
 * disc tucked inboard of the tyre's outer face.
 */
function wheelArches(ctx, flareTube, flareMat, rivets, bodyStations) {
  const { group, dims } = ctx;
  const { halfW, wheelRadius: R } = dims;
  const hubY = R * 0.985;
  for (const [axleZ, front] of [[dims.frontAxleZ, true], [dims.rearAxleZ, false]]) {
    const archR = R + clamp(R * (front ? 0.12 : 0.14), 0.035, 0.055);
    const bodyW = clamp(bodyHalfWidthAt(bodyStations, axleZ, halfW), halfW * 0.8, halfW * 1.04);
    const tyreOuter = halfW - 0.01; // carMesh inset tucks the tyre just inside
    for (const s of [-1, 1]) {
      const disc = new THREE.Mesh(halfDisc(), archMat());
      disc.scale.set(archR, archR, 1);
      disc.position.set(s * Math.min(bodyW - 0.07, tyreOuter - 0.05), hubY, axleZ);
      disc.rotation.y = s * Math.PI / 2;
      group.add(finish(disc, 'archCavity', false));
      if (flareTube > 0) {
        const flare = new THREE.Mesh(torusGeo(archR, flareTube, Math.PI), flareMat);
        // Lip centre just inboard of the fender surface: the tube crowns
        // ~0.65 tube proud of the body instead of floating a full tube out.
        flare.position.set(s * (bodyW - flareTube * 0.35), hubY, axleZ);
        flare.rotation.y = Math.PI / 2; // arc becomes the top half, in the YZ plane
        group.add(finish(flare, 'archFlare'));
      }
      if (rivets) {
        const parts = [];
        for (let i = 0; i < 7; i++) {
          const a = (i / 6) * Math.PI;
          parts.push({
            geo: unitSphere(),
            pos: [s * (bodyW + flareTube * 0.45),
              hubY + Math.sin(a) * archR, axleZ + Math.cos(a) * archR],
            scale: [0.024, 0.024, 0.024],
          });
        }
        group.add(mergedMesh(parts, steelMat(), 'flareRivets'));
      }
    }
  }
}

function mirrors(ctx, y, z, housingMat, round) {
  const { group, dims } = ctx;
  for (const s of [-1, 1]) {
    beam(group, trimMat(),
      [s * (dims.halfW - 0.10), y - 0.05, z + 0.03],
      [s * (dims.halfW + 0.06), y + 0.02, z], 0.016, 'mirrorStalk');
    if (round) {
      cyl(group, housingMat, 0.062, 0.035, [s * (dims.halfW + 0.09), y + 0.03, z], 'x', 'mirror');
    } else {
      blob(group, housingMat, [0.075, 0.115, 0.17],
        [s * (dims.halfW + 0.085), y + 0.03, z], null, 'mirror');
      box(group, mirrorMat(), [0.014, 0.09, 0.135],
        [s * (dims.halfW + 0.125), y + 0.03, z], null, 'mirrorGlass');
    }
  }
}

function exhaustTip(ctx, x, y, z, radius, mat, tilt) {
  const pipe = cyl(ctx.group, mat || steelMat(), radius, 0.18, [x, y, z], 'z', 'exhaust');
  if (tilt) { pipe.rotation.x = Math.PI / 2 + tilt[0]; pipe.rotation.y = tilt[1] || 0; }
  cyl(ctx.group, intakeMat(), radius * 0.78, 0.02,
    [x + (tilt ? Math.sin(tilt[1] || 0) * 0.09 : 0), y - (tilt ? tilt[0] * 0.09 : 0), z + 0.095],
    'z', 'exhaustBore', true);
  return pipe;
}

function diffuser(ctx, widthFrac, finCount, y, zOff) {
  const { group, dims, carbon } = ctx;
  const z = dims.halfL - zOff;
  box(group, carbon, [dims.widthM * widthFrac, 0.04, 0.38], [0, y, z], [0.38, 0, 0], 'diffuser');
  const parts = [];
  for (let i = 0; i < finCount; i++) {
    const x = (i / Math.max(finCount - 1, 1) - 0.5) * dims.widthM * widthFrac * 0.92;
    parts.push({
      geo: unitBox(), pos: [x, y - 0.01, z + 0.02], rot: [0.38, 0, 0],
      scale: [0.018, 0.17, 0.34],
    });
  }
  group.add(mergedMesh(parts, carbon, 'diffuserFins'));
}

/** Effective rear-wing span (m): carDef wingSpanM override or archetype. */
function wingSpanOf(ctx, spanFrac) {
  return (ctx.dims.wing && ctx.dims.wing.spanM) || ctx.dims.widthM * spanFrac;
}
/** Endplate centre height matching rearWing()'s wingHeightM handling. */
function wingPlateY(ctx, fallbackY, endplateH) {
  const h = ctx.dims.wing && ctx.dims.wing.heightM;
  return h ? Math.max(h - endplateH * 0.45, 0.55) : fallbackY;
}

/** Rear wing: two elements, endplates, pylons, gurney flap.
 *  Explicit wing dims on carDef (wingSpanM/chord/height/angle, see
 *  carDimensions) override the archetype's span/chord/height/angle. */
function rearWing(ctx, oIn) {
  const { group, dims, paint, carbon } = ctx;
  const w = dims.wing || {};
  const o = { ...oIn };
  if (w.chordM) o.chord = w.chordM;
  // wingHeightM is the top of the wing assembly; the main element sits
  // below it by part of the endplate/flap stack.
  if (w.heightM) o.y = Math.max(w.heightM - o.endplateH * 0.45, o.deckY + 0.06);
  if (w.angleDeg !== undefined) o.angle = w.angleDeg * Math.PI / 180;
  const span = w.spanM || dims.widthM * o.spanFrac;
  const mat = o.paintWing ? paint : carbon;
  box(group, mat, [span, 0.035, o.chord], [0, o.y, o.z], [-o.angle, 0, 0], 'wingMain');
  box(group, mat, [span * 0.98, 0.028, o.chord * 0.72],
    [0, o.y + o.chord * 0.30, o.z + o.chord * 0.34], [-o.angle - 0.22, 0, 0], 'wingFlap');
  box(group, carbon, [span, 0.05, 0.015],
    [0, o.y + o.chord * 0.46, o.z + o.chord * 0.62], [-o.angle - 0.22, 0, 0], 'gurneyFlap');
  for (const s of [-1, 1]) {
    box(group, o.paintWing ? carbon : paint,
      [0.025, o.endplateH, o.chord * 1.45],
      [s * span / 2, o.y + 0.02, o.z + o.chord * 0.12], null, 'wingEndplate');
    const pylonH = Math.max(o.y - o.deckY, 0.05);
    box(group, carbon, [0.05, pylonH, 0.17],
      [s * span * o.pylonSpread, o.deckY + pylonH / 2, o.z - 0.04],
      [o.pylonLean || 0.22, 0, 0], 'wingPylon');
  }
}

function canards(ctx, yBase, zOff) {
  const { group, dims, carbon } = ctx;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      box(group, carbon, [0.28, 0.014, 0.15],
        [s * (dims.halfW - 0.05), yBase + i * 0.11, -dims.halfL + zOff + i * 0.05],
        [0, s * 0.45, s * -0.38], 'canard');
    }
  }
}

/** Twin accent stripes over hood / roof / deck (segments follow the slopes). */
function topStripes(ctx, hoodY, roofY, deckY, single) {
  const { group, dims, accentMat } = ctx;
  const L = dims.lengthM;
  const offsets = single ? [0] : [-0.115, 0.115];
  const w = single ? 0.20 : 0.13;
  for (const x of offsets) {
    box(group, accentMat, [w, 0.014, L * 0.20], [x, hoodY, -L * 0.29], [-0.06, 0, 0], 'stripeHood');
    if (roofY !== null) { // null on open roadsters: no roof to stripe
      box(group, accentMat, [w, 0.014, L * 0.16], [x, roofY, L * 0.04], null, 'stripeRoof');
    }
    if (deckY !== null) {
      box(group, accentMat, [w, 0.014, L * 0.14], [x, deckY, L * 0.42], [-0.02, 0, 0], 'stripeDeck');
    }
  }
}

function interior(ctx, beltY, roofY, cage) {
  const { group, dims } = ctx;
  const W = dims.widthM, L = dims.lengthM;
  // Low, narrow tub well below the beltline — the old tall/wide box filled
  // the whole greenhouse and read as a solid black cabin through the glass.
  box(group, interiorMat(), [W * 0.54, 0.22, L * 0.40], [0, beltY - 0.20, L * 0.04], null, 'cabinTub');
  box(group, interiorMat(), [W * 0.56, 0.13, 0.28], [0, beltY + 0.08, -L * 0.145], [0.25, 0, 0], 'dashboard');
  box(group, interiorMat(), [0.20, 0.16, L * 0.22], [0, beltY - 0.06, L * 0.02], null, 'centreConsole');
  // Seat-back height scales with cabin height so low roofs (Elise/GT3)
  // never have seat tops poking through the glass/above the windscreen.
  const seatH = clamp((roofY - beltY) * 0.92, 0.32, 0.58);
  for (const s of [-1, 1]) {
    box(group, seatMat(), [0.44, seatH, 0.13],
      [s * W * 0.19, beltY + seatH / 2 - 0.17, L * 0.15], [0.20, 0, 0], 'seatBack');
    // Accent insert + bolsters so the seats read as seats through glass.
    box(group, ctx.accentMat, [0.20, seatH * 0.7, 0.03],
      [s * W * 0.19, beltY + seatH / 2 - 0.15, L * 0.15 - 0.075], [0.20, 0, 0], 'seatInsert');
    for (const b of [-1, 1]) {
      box(group, seatMat(), [0.09, seatH * 0.75, 0.16],
        [s * W * 0.19 + b * 0.20, beltY + seatH / 2 - 0.19, L * 0.15], [0.20, 0, 0], 'seatBolster');
    }
    box(group, seatMat(), [0.26, 0.17, 0.11], [s * W * 0.19, roofY - 0.20, L * 0.185],
      [0.20, 0, 0], 'headrest');
    box(group, seatMat(), [0.46, 0.12, 0.46], [s * W * 0.19, beltY - 0.08, L * 0.07], null, 'seatBase');
  }
  const wheel = new THREE.Mesh(torusGeo(0.17, 0.02), interiorMat());
  wheel.position.set(-W * 0.19, beltY + 0.14, -L * 0.085);
  wheel.rotation.x = 1.15;
  group.add(finish(wheel, 'steeringWheel'));
  beam(group, interiorMat(), [-W * 0.19, beltY + 0.08, -L * 0.13],
    [-W * 0.19, beltY + 0.14, -L * 0.085], 0.025, 'steeringColumn');
  if (cage) { // roll cage hoop + diagonals, visible through the glass
    const beams = [];
    for (const s of [-1, 1]) {
      beams.push([[s * W * 0.30, beltY - 0.15, L * 0.20],
        [s * W * 0.30, roofY - 0.10, L * 0.20], 0.028]);
      beams.push([[s * W * 0.30, roofY - 0.10, L * 0.20],
        [s * W * 0.28, beltY - 0.05, L * 0.34], 0.024]);
    }
    beams.push([[-W * 0.30, roofY - 0.10, L * 0.20], [W * 0.30, roofY - 0.10, L * 0.20], 0.028]);
    mergedBeams(group, darkMetalMat(), beams, 'rollCage');
  }
}

/* ------------------------------------------- closed-body classes (non-formula) */

function baseClosedStations(ctx) {
  const S = stationMaker(ctx.dims);
  const cls = ctx.dims.cls;
  const hatch = ctx.model.arch === 'hatch'
    || /hatch/i.test(String(ctx.carDef.bodyStyle || ctx.carDef.style || ctx.carDef.name || ''));
  if (cls === 'gt3') {
    return {
      beltY: 0.66, roofY: 1.205, deckY: 0.83, hoodY: 0.645,
      body: [S(-0.50, 0.78, 0.30, 0.50), S(-0.46, 0.94, 0.24, 0.56), S(-0.38, 1.00, 0.24, 0.63),
        S(-0.30, 1.00, 0.26, 0.65), S(-0.16, 0.97, 0.26, 0.68), S(0, 0.98, 0.26, 0.70),
        S(0.16, 1.00, 0.26, 0.73), S(0.30, 1.02, 0.26, 0.78), S(0.42, 1.00, 0.28, 0.82),
        S(0.50, 0.94, 0.34, 0.83)],
      cabin: [S(-0.18, 0.62, 0.66, 0.72), S(-0.10, 0.72, 0.66, 1.02), S(0, 0.75, 0.66, 1.16),
        S(0.10, 0.75, 0.66, 1.18), S(0.20, 0.72, 0.66, 1.12), S(0.32, 0.64, 0.68, 0.88),
        S(0.38, 0.56, 0.70, 0.82)],
      roof: [S(-0.05, 0.66, 1.10, 1.175), S(0.04, 0.68, 1.13, 1.20), S(0.14, 0.66, 1.10, 1.175),
        S(0.22, 0.60, 1.02, 1.09)],
    };
  }
  if (cls === 'classic') {
    return {
      beltY: 0.82, roofY: 1.41, deckY: 0.785, hoodY: 0.835,
      body: [S(-0.50, 0.62, 0.40, 0.68), S(-0.45, 0.80, 0.36, 0.76), S(-0.36, 0.88, 0.36, 0.82),
        S(-0.28, 0.90, 0.38, 0.84), S(-0.14, 0.88, 0.38, 0.85), S(0.02, 0.88, 0.38, 0.85),
        S(0.18, 0.90, 0.38, 0.84), S(0.30, 0.92, 0.38, 0.82), S(0.42, 0.88, 0.40, 0.78),
        S(0.50, 0.78, 0.44, 0.72)],
      cabin: [S(-0.16, 0.68, 0.82, 0.90), S(-0.10, 0.74, 0.82, 1.22), S(-0.02, 0.76, 0.82, 1.36),
        S(0.10, 0.76, 0.82, 1.38), S(0.20, 0.74, 0.82, 1.30), S(0.28, 0.68, 0.82, 1.02),
        S(0.33, 0.60, 0.82, 0.88)],
      roof: [S(-0.06, 0.68, 1.30, 1.385), S(0.04, 0.70, 1.33, 1.41), S(0.14, 0.68, 1.30, 1.385),
        S(0.22, 0.62, 1.20, 1.27)],
    };
  }
  if (cls === 'drift') {
    return {
      beltY: 0.70, roofY: 1.245, deckY: 0.84, hoodY: 0.665,
      body: [S(-0.50, 0.74, 0.32, 0.53), S(-0.46, 0.92, 0.27, 0.59), S(-0.38, 0.99, 0.27, 0.65),
        S(-0.30, 1.00, 0.29, 0.67), S(-0.16, 0.96, 0.29, 0.70), S(0, 0.97, 0.29, 0.72),
        S(0.16, 0.99, 0.29, 0.75), S(0.30, 1.02, 0.29, 0.79), S(0.42, 1.00, 0.31, 0.83),
        S(0.50, 0.92, 0.36, 0.84)],
      cabin: [S(-0.20, 0.66, 0.70, 0.76), S(-0.12, 0.76, 0.70, 1.03), S(-0.03, 0.79, 0.70, 1.20),
        S(0.08, 0.79, 0.70, 1.23), S(0.18, 0.76, 0.70, 1.17), S(0.30, 0.70, 0.72, 0.92),
        S(0.36, 0.62, 0.74, 0.85)],
      roof: [S(-0.06, 0.70, 1.13, 1.215), S(0.02, 0.72, 1.17, 1.24), S(0.12, 0.70, 1.15, 1.215),
        S(0.20, 0.64, 1.07, 1.14)],
    };
  }
  // road coupe / hatch
  return {
    beltY: 0.70, roofY: 1.27, deckY: 0.86, hoodY: 0.695, hatch,
    body: [S(-0.50, 0.70, 0.36, 0.55), S(-0.46, 0.89, 0.31, 0.61), S(-0.38, 0.97, 0.30, 0.67),
      S(-0.30, 1.00, 0.32, 0.69), S(-0.18, 0.96, 0.32, 0.72), S(-0.02, 0.97, 0.32, 0.74),
      S(0.16, 0.99, 0.32, 0.77), S(0.30, 1.02, 0.32, 0.81), S(0.42, 0.99, 0.33, 0.85),
      S(0.50, 0.90, 0.38, 0.86)],
    cabin: hatch
      ? [S(-0.20, 0.66, 0.70, 0.76), S(-0.12, 0.76, 0.70, 1.06), S(-0.03, 0.79, 0.70, 1.25),
        S(0.14, 0.79, 0.70, 1.27), S(0.30, 0.77, 0.70, 1.24), S(0.42, 0.72, 0.72, 1.05),
        S(0.47, 0.64, 0.74, 0.88)]
      : [S(-0.20, 0.66, 0.70, 0.76), S(-0.12, 0.76, 0.70, 1.05), S(-0.03, 0.79, 0.70, 1.23),
        S(0.08, 0.79, 0.70, 1.26), S(0.18, 0.76, 0.70, 1.20), S(0.30, 0.70, 0.72, 0.94),
        S(0.36, 0.62, 0.74, 0.86)],
    roof: hatch
      ? [S(-0.06, 0.70, 1.18, 1.265), S(0.08, 0.72, 1.21, 1.285), S(0.24, 0.70, 1.19, 1.265),
        S(0.36, 0.64, 1.12, 1.19)]
      : [S(-0.06, 0.70, 1.16, 1.245), S(0.02, 0.72, 1.20, 1.27), S(0.12, 0.70, 1.18, 1.245),
        S(0.20, 0.64, 1.10, 1.17)],
  };
}

/**
 * Per-archetype plan/profile shaping, applied by station z-fraction:
 *   noseW  width multiplier at the tip (pointed mid-engine nose vs blunt
 *          muscle/hatch face), noseDrop extra tip height drop (authored m),
 *   haunch rear-axle width multiplier (GT3/mid widebody hips),
 *   deckDrop how far the rear deck falls from belt to tail (fastback coupe
 *          vs flat hatch/boxy deck), waist mid-door pinch.
 */
const ARCH_SHAPE = {
  hatch:    { noseW: 0.92, noseDrop: 0.02, haunch: 1.00, deckDrop: 0.00, waist: 0.99 },
  coupe:    { noseW: 0.88, noseDrop: 0.05, haunch: 1.01, deckDrop: 0.06, waist: 0.97 },
  mid:      { noseW: 0.78, noseDrop: 0.10, haunch: 1.03, deckDrop: 0.03, waist: 0.95 },
  tinyMid:  { noseW: 0.80, noseDrop: 0.08, haunch: 1.02, deckDrop: 0.02, waist: 0.94 },
  muscle:   { noseW: 0.98, noseDrop: 0.00, haunch: 1.02, deckDrop: 0.02, waist: 0.99 },
  gtFront:  { noseW: 0.90, noseDrop: 0.04, haunch: 1.03, deckDrop: 0.04, waist: 0.96 },
  gtMid:    { noseW: 0.80, noseDrop: 0.09, haunch: 1.03, deckDrop: 0.03, waist: 0.95 },
  boxy:     { noseW: 0.96, noseDrop: 0.01, haunch: 1.01, deckDrop: 0.00, waist: 1.00 },
  classicRoad: { noseW: 0.82, noseDrop: 0.03, haunch: 0.99, deckDrop: 0.08, waist: 0.96 },
};
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Reshape the class template into the model's silhouette (see MODEL_CUES). */
function closedBodyStations(ctx) {
  const st = baseClosedStations(ctx);
  const m = { ...ctx.model };
  if (!m.beltY) return st;
  const { lengthM: L, halfW, hScale: hs } = ctx.dims;
  // Absolute cabin heights from carDef override the authored cue (converted
  // back into authored units so every downstream Y() stays consistent).
  const cab = ctx.dims.cabin || {};
  if (cab.beltYM) m.beltY = clamp(cab.beltYM / hs, 0.45, 1.15);
  if (cab.roofYM) m.roofY = clamp(cab.roofYM / hs, m.beltY + 0.18, 1.95);
  if (cab.noseYM) m.noseY = clamp(cab.noseYM / hs, 0.25, 1.05);
  if (cab.deckYM) m.deckY = clamp(cab.deckYM / hs, 0.45, 1.35);
  // Bonnet line follows an overridden beltline (headlights/grille hang off
  // hoodY); keep the authored belt-to-hood drop, bounded.
  if (cab.beltYM) m.hoodY = clamp(m.beltY - clamp(ctx.model.beltY - ctx.model.hoodY, 0.04, 0.14),
    0.35, m.beltY - 0.03);
  const shape = ARCH_SHAPE[m.arch] || ARCH_SHAPE.coupe;
  const kBody = m.beltY / st.beltY;
  const rearAxleFrac = ctx.dims.rearAxleZ / L;
  st.body = st.body.map((s, i, arr) => {
    const zf = s.z / L; // -0.5 nose .. +0.5 tail
    // Width: nose taper + waist pinch + rear haunch, all smooth in z.
    const noseK = 1 - (1 - shape.noseW) * smoothstep(-0.34, -0.50, zf);
    const waistK = 1 - (1 - shape.waist)
      * Math.exp(-((zf + 0.02) ** 2) / (2 * 0.16 ** 2));
    const haunchK = 1 + (shape.haunch - 1)
      * Math.exp(-((zf - rearAxleFrac) ** 2) / (2 * 0.13 ** 2));
    let y1 = i === 0 ? (m.noseY - shape.noseDrop) * hs
      : s.y0 + (s.y1 - s.y0) * kBody;
    // Deck fall toward the tail (fastback) / flat deck (hatch, boxy).
    y1 -= shape.deckDrop * hs * smoothstep(0.18, 0.50, zf);
    // Nose profile: blend the first stations down toward the tip height so
    // mid-engine cars get a genuinely low, sloping nose, not a step.
    if (zf < -0.30) {
      const t = smoothstep(-0.30, -0.50, zf);
      y1 = y1 * (1 - t * 0.55) + (m.noseY - shape.noseDrop) * hs * t * 0.55;
    }
    return {
      ...s, y1,
      w: i === arr.length - 1 ? m.tailW * halfW
        : Math.min(s.w * noseK * waistK * haunchK, halfW * 1.035),
    };
  });
  // Cabin length: archetype factor, or explicit cabinLength from carDef
  // (fraction of car length spanned by the greenhouse stations).
  let cabinLenK = { hatch: 1.18, tinyMid: 0.88, gtFront: 0.92, mid: 0.95, gtMid: 0.95, boxy: 1.05 }[m.arch] || 1;
  const cabinSpan = Math.max(...st.cabin.map((s) => s.z)) - Math.min(...st.cabin.map((s) => s.z));
  if (cab.lengthFrac && cabinSpan > 0) cabinLenK = (cab.lengthFrac * L) / cabinSpan;
  // cue cabinW is cabin width as a fraction of body width (max cabin
  // half-width = cabinW * halfW), same convention as dims.cabin.widthFrac.
  const cabinW = cab.widthFrac !== undefined ? cab.widthFrac : m.cabinW;
  const zc = st.cabin.reduce((a, s) => a + s.z, 0) / st.cabin.length;
  // Absolute cabin centre (cabinCenterZM) beats a fractional shift; the
  // authored cabinZ cue is the fallback. Shift is in metres either way.
  const cabinShiftM = cab.centerZM !== undefined ? cab.centerZM - zc
    : (cab.zFrac !== undefined ? cab.zFrac : (m.cabinZ || 0)) * L;
  const maxCabinW = Math.max(...st.cabin.map((s) => s.w));
  const reshape = (list) => list.map((s) => ({
    z: zc + (s.z - zc) * cabinLenK + cabinShiftM,
    w: s.w * (cabinW * halfW) / maxCabinW,
    y0: m.beltY * hs + (s.y0 - st.beltY * hs)
      * ((m.roofY - m.beltY) / Math.max(st.roofY - st.beltY, 0.01)),
    y1: m.beltY * hs + (s.y1 - st.beltY * hs)
      * ((m.roofY - m.beltY) / Math.max(st.roofY - st.beltY, 0.01)),
  }));
  st.cabin = reshape(st.cabin);
  st.roof = reshape(st.roof);
  return { ...st, beltY: m.beltY, roofY: m.roofY, deckY: m.deckY, hoodY: m.hoodY,
    noseY: m.noseY, cabinShift: cabinShiftM };
}

function buildClosedBody(ctx) {
  const { group, dims, paint, glass, carbon, carDef, colorHex } = ctx;
  const { lengthM: L, widthM: W, halfL, halfW, hScale: hs, cls } = dims;
  const Y = (v) => v * hs;
  const st = closedBodyStations(ctx);
  const S = stationMaker(dims);

  // Main shell, lower tub, underbody, greenhouse, painted roof.
  loft(group, paint, st.body, PROFILE_BODY, 'bodyShell');
  loft(group, trimMat(), [
    S(-0.44, 0.78, 0.13, 0.40), S(-0.20, 0.82, 0.11, 0.42), S(0.10, 0.82, 0.11, 0.42),
    S(0.44, 0.78, 0.13, 0.40),
  ], PROFILE_BODY, 'lowerTub');
  box(group, carbon, [W * 0.84, 0.05, L * 0.88],
    [0, clamp(dims.groundClearanceM ?? 0.09, 0.045, 0.16), 0], null, 'underbody');
  interior(ctx, Y(st.beltY), Y(st.roofY), cls === 'gt3' || cls === 'drift');
  const m = ctx.model;
  if (m.roadster) {
    // Open roadster (Elise): windscreen only — the front cabin stations as
    // a raked screen — then exposed seats, twin roll hoops and a tonneau
    // deck. No roof panel, no glass box.
    const screenStations = st.cabin.slice(0, 3).map((s, i) => ({
      ...s, w: s.w * 0.98, y1: i === 2 ? s.y0 + (s.y1 - s.y0) * 0.92 : s.y1,
    }));
    const screen = loft(group, glass, screenStations, PROFILE_CABIN, 'windscreen', false);
    screen.receiveShadow = false;
    const hoopZ = L * 0.16 + (st.cabinShift || 0);
    for (const s of [-1, 1]) {
      const hoop = new THREE.Mesh(torusGeo(0.20, 0.030, Math.PI), carbon);
      hoop.position.set(s * W * 0.19, Y(st.beltY) + 0.10, hoopZ);
      group.add(finish(hoop, 'rollHoop'));
      // Painted buttress from hoop down to the rear deck.
      beam(group, paint, [s * W * 0.19, Y(st.roofY) - 0.06, hoopZ + 0.02],
        [s * W * 0.24, Y(st.deckY) + 0.02, L * 0.34], 0.045, 'rollHoopButtress');
    }
    box(group, paint, [W * 0.62, 0.05, L * 0.16], [0, Y(st.deckY) + 0.01, L * 0.30],
      [-0.06, 0, 0], 'tonneauDeck');
  } else {
    const glassMesh = loft(group, glass, st.cabin, PROFILE_CABIN, 'greenhouse', false);
    glassMesh.receiveShadow = false;
    glassMesh.renderOrder = 3; // after interior, before decals
    loft(group, m.carbonRoof || m.targa ? carbon : paint, st.roof, PROFILE_CABIN, 'roofPanel');
    // Painted A/C pillars + slim B-pillar + beltline trim break the glass
    // into separate windows instead of one black cabin box.
    const cab = st.cabin, roof = st.roof;
    const pillarMat = cls === 'gt3' ? carbon : paint;
    const cThick = m.arch === 'hatch' ? 0.075 : m.arch === 'boxy' ? 0.065 : 0.05;
    const pillars = [];
    for (const s of [-1, 1]) {
      pillars.push( // A-pillar: belt at screen base -> roof front corner
        [[s * cab[1].w * 0.96, cab[1].y0 + 0.02, cab[1].z],
         [s * roof[0].w * 0.94, roof[0].y1 - 0.03, roof[0].z], 0.038],
        // C-pillar: roof rear corner -> deck (thick on hatch/boxy)
        [[s * roof[roof.length - 1].w * 0.94, roof[roof.length - 1].y1 - 0.03,
          roof[roof.length - 1].z],
         [s * cab[cab.length - 1].w * 1.02, cab[cab.length - 1].y0 + 0.03,
          cab[cab.length - 1].z], cThick]);
    }
    mergedBeams(group, pillarMat, pillars, 'cabinPillars');
    const bPillars = [];
    for (const s of [-1, 1]) {
      const mid = cab[Math.floor(cab.length / 2)];
      bPillars.push([[s * mid.w * 0.99, mid.y0 + 0.02, mid.z + L * 0.03],
        [s * mid.w * 0.90, mid.y1 - 0.04, mid.z + L * 0.03], 0.022]);
      // Beltline trim along the glass base.
      box(group, cls === 'classic' ? chromeMat() : trimMat(),
        [0.025, 0.035, (cab[cab.length - 1].z - cab[0].z) * 0.92],
        [s * (Math.max(...cab.map((c) => c.w)) + 0.005), Y(st.beltY) + 0.01,
          (cab[0].z + cab[cab.length - 1].z) / 2], null, 'beltlineTrim');
    }
    mergedBeams(group, trimMat(), bPillars, 'bPillars');
  }
  if (m.engineGlass) { // mid-engine glass deck + vent slats behind the cabin
    box(group, glass, [W * 0.52, 0.03, L * 0.20], [0, Y(st.deckY) + 0.005, L * 0.30],
      [-0.10, 0, 0], 'engineCoverGlass');
    const slats = [];
    for (let i = 0; i < 5; i++) {
      slats.push({
        geo: unitBox(), pos: [0, Y(st.deckY) + 0.03 - i * 0.008, L * (0.24 + i * 0.035)],
        rot: [-0.10, 0, 0], scale: [W * 0.40, 0.014, 0.04],
      });
    }
    group.add(mergedMesh(slats, intakeMat(), 'engineCoverVents'));
  }
  if (m.gullwing) { // door shut-lines sweeping over the roof rails
    for (const s of [-1, 1]) {
      box(group, trimMat(), [0.018, 0.02, L * 0.30],
        [s * W * 0.30, Y(st.roofY) - 0.06, L * 0.10], [0, 0, s * 0.5], 'gullwingShutLine');
    }
  }

  // Wheel arches + side skirts / running boards.
  if (cls === 'classic') {
    wheelArches(ctx, 0, paint, false, st.body);
    for (const axleZ of [dims.frontAxleZ, dims.rearAxleZ]) {
      for (const s of [-1, 1]) { // separate rounded fenders over each wheel
        blob(group, paint, [0.34, 0.30, dims.wheelRadius * 2.9],
          [s * (halfW - 0.13), dims.wheelRadius + Y(0.30), axleZ], null, 'classicFender');
      }
    }
    for (const s of [-1, 1]) {
      box(group, trimMat(), [0.24, 0.05, dims.wheelbaseM - dims.wheelRadius * 2.1],
        [s * (halfW - 0.12), Y(0.36), 0], null, 'runningBoard');
      box(group, chromeMat(), [0.02, 0.035, L * 0.52],
        [s * (halfW * 0.90 + 0.01), Y(0.62), L * 0.02], null, 'chromeSideTrim');
    }
  } else {
    const flare = m.arch === 'hatch' ? 0.055 : m.boxFlares ? 0.045
      : cls === 'gt3' ? 0.065 : cls === 'drift' ? 0.075
      : m.arch === 'tinyMid' || m.arch === 'mid' ? 0.02 : 0.032;
    wheelArches(ctx, flare, cls === 'gt3' || m.arch === 'hatch' ? carbon : paint,
      cls === 'drift', st.body);
    if (cls === 'gt3') { // widebody: smooth painted haunches over both axles
      for (const axleZ of [dims.frontAxleZ, dims.rearAxleZ]) {
        for (const s of [-1, 1]) {
          blob(group, paint, [0.30, 0.34, dims.wheelRadius * 3.1],
            [s * (halfW - 0.10), dims.wheelRadius + Y(0.26), axleZ], null, 'widebodyHaunch');
        }
      }
    }
    if (m.boxFlares) { // E30 M3 box arches: flat-topped blisters, not round flares
      for (const axleZ of [dims.frontAxleZ, dims.rearAxleZ]) {
        for (const s of [-1, 1]) {
          box(group, paint, [0.10, 0.16, dims.wheelRadius * 2.55],
            [s * (halfW - 0.02), dims.wheelRadius + Y(0.30), axleZ], null, 'boxFlare');
          box(group, paint, [0.10, dims.wheelRadius * 1.5, 0.14],
            [s * (halfW - 0.02), dims.wheelRadius + Y(0.05), axleZ - dims.wheelRadius * 1.22],
            [0.5, 0, 0], 'boxFlareFront');
          box(group, paint, [0.10, dims.wheelRadius * 1.5, 0.14],
            [s * (halfW - 0.02), dims.wheelRadius + Y(0.05), axleZ + dims.wheelRadius * 1.22],
            [-0.5, 0, 0], 'boxFlareRear');
        }
      }
    }
    const skirtH = cls === 'road' ? 0.16 : 0.24;
    for (const s of [-1, 1]) {
      box(group, carbon, [0.07, skirtH, dims.wheelbaseM - dims.wheelRadius * 2.25],
        [s * (halfW - 0.04), skirtH / 2 + 0.06, 0], null, 'sideSkirt');
      if (cls !== 'road') {
        box(group, carbon, [0.16, 0.025, dims.wheelbaseM - dims.wheelRadius * 2.25],
          [s * (halfW - 0.02), 0.07, 0], null, 'skirtBlade');
      }
    }
  }

  // Front splitter / lip and rear diffuser.
  if (cls === 'gt3' || cls === 'drift') {
    box(group, carbon, [W * 0.98, 0.04, 0.52], [0, 0.10, -halfL + 0.10], null, 'frontSplitter');
    for (const s of [-1, 1]) {
      box(group, carbon, [0.025, 0.16, 0.44], [s * W * 0.47, 0.18, -halfL + 0.12], null, 'splitterFence');
    }
    canards(ctx, Y(0.34), 0.18);
    diffuser(ctx, 0.80, 7, 0.20, 0.10);
  } else if (cls === 'road') {
    const raceRoad = m.arch === 'hatch' || m.spoiler === 'gtWing' || m.arch === 'tinyMid';
    box(group, carbon, [W * (raceRoad ? 0.98 : 0.92), 0.045, raceRoad ? 0.46 : 0.34],
      [0, 0.12, -halfL + 0.10], null, raceRoad ? 'frontSplitter' : 'frontLip');
    if (m.stripes === 'pinstripe') { // Nismo red splitter / skirt pinstripe
      box(group, redTrimMat(), [W * 0.98, 0.025, 0.03], [0, 0.13, -halfL - 0.12], null, 'splitterPinstripe');
      for (const s of [-1, 1]) {
        box(group, redTrimMat(), [0.03, 0.025, dims.wheelbaseM - dims.wheelRadius * 2.2],
          [s * (halfW - 0.01), 0.10, 0], null, 'skirtPinstripe');
      }
    }
    if (m.arch === 'mid') { // 458-style deformable front winglets in the mouth
      for (const s of [-1, 1]) {
        box(group, carbon, [0.30, 0.02, 0.12], [s * W * 0.24, Y(0.34), -halfL + 0.02],
          [0.15, s * -0.2, s * 0.18], 'frontWinglet');
      }
    }
    diffuser(ctx, m.arch === 'hatch' ? 0.78 : 0.66, m.arch === 'hatch' ? 6 : 5, 0.20, 0.10);
  }

  // Grille / intakes.
  if (cls === 'classic') {
    box(group, chromeMat(), [0.66, 0.48, 0.07], [0, Y(0.62), -halfL + 0.03], [0.08, 0, 0], 'grilleFrame');
    box(group, intakeMat(), [0.56, 0.40, 0.05], [0, Y(0.62), -halfL - 0.005], [0.08, 0, 0], 'grille');
    const slats = [];
    for (let i = 0; i < 7; i++) {
      slats.push({
        geo: unitBox(), pos: [(i - 3) * 0.075, Y(0.62), -halfL - 0.035], rot: [0.08, 0, 0],
        scale: [0.018, 0.38, 0.015],
      });
    }
    group.add(mergedMesh(slats, chromeMat(), 'grilleSlats'));
  } else {
    const gy = Y(st.hoodY - 0.16); // grille centre just under the bonnet line
    if (m.grille === 'kidney') { // BMW twin kidneys + lower mouth
      for (const s of [-1, 1]) {
        blob(group, chromeMat(), [W * 0.17, Y(0.20), 0.06], [s * W * 0.105, gy, -halfL + 0.015],
          [0.10, 0, 0], 'kidneyFrame');
        blob(group, intakeMat(), [W * 0.135, Y(0.165), 0.06], [s * W * 0.105, gy, -halfL - 0.005],
          [0.10, 0, 0], 'kidneyGrille');
      }
      box(group, intakeMat(), [W * 0.62, Y(0.17), 0.07], [0, Y(0.34), -halfL + 0.02], [0.10, 0, 0], 'mainIntake');
      if (cls === 'drift') {
        box(group, steelMat(), [W * 0.48, Y(0.12), 0.04], [0, Y(0.34), -halfL - 0.01], [0.08, 0, 0], 'intercooler');
      }
    } else if (m.grille === 'singleBar') { // SLS: wide mouth, one chrome bar
      box(group, intakeMat(), [W * 0.58, Y(0.24), 0.07], [0, gy, -halfL + 0.02], [0.10, 0, 0], 'mainIntake');
      box(group, chromeMat(), [W * 0.56, 0.045, 0.03], [0, gy, -halfL - 0.02], [0.10, 0, 0], 'grilleBar');
      blob(group, chromeMat(), [0.11, 0.11, 0.04], [0, gy, -halfL - 0.04], null, 'grilleBadge');
    } else if (m.grille === 'gtr') { // GT-R: trapezoidal mouth + DRL blades
      box(group, intakeMat(), [W * 0.56, Y(0.30), 0.07], [0, Y(0.46), -halfL + 0.02], [0.08, 0, 0], 'mainIntake');
      box(group, carbon, [W * 0.56, 0.04, 0.03], [0, Y(0.60), -halfL - 0.01], [0.08, 0, 0], 'grilleBar');
      for (const s of [-1, 1]) {
        const drl = box(group, ctx.headMat, [0.22, 0.03, 0.04],
          [s * W * 0.36, Y(0.42), -halfL + 0.03], [0.08, s * -0.35, 0], 'drl');
        drl.castShadow = false; ctx.headlights.push(drl);
      }
    } else if (m.grille === 'abarth' || m.grille === 'oval') {
      blob(group, intakeMat(), [W * 0.52, Y(0.20), 0.07], [0, Y(0.42), -halfL + 0.02],
        [0.10, 0, 0], 'mainIntake');
      box(group, chromeMat(), [W * 0.40, 0.025, 0.02], [0, Y(0.42), -halfL - 0.02], [0.10, 0, 0], 'grilleBar');
    } else { // wideMouth: 458 / MP4-12C / generic GT3
      box(group, intakeMat(), [W * (cls === 'gt3' ? 0.62 : 0.68), Y(0.24), 0.07],
        [0, Y(0.38), -halfL + 0.02], [0.10, 0, 0], 'mainIntake');
    }
    for (const s of [-1, 1]) { // corner brake ducts + tow strap on racers
      box(group, intakeMat(), [W * 0.20, Y(0.17), 0.07],
        [s * W * 0.38, Y(0.34), -halfL + 0.07], [0.10, s * -0.35, 0], 'brakeDuct');
      if (cls === 'gt3' || m.roundels) {
        box(group, redTrimMat(), [0.05, 0.14, 0.02], [s * W * 0.20, Y(0.24), -halfL - 0.01],
          [0.3, 0, 0], 'towStrap');
      }
    }
    // Side intakes / vents — the mid-engine tell.
    for (const s of [-1, 1]) {
      if (m.sideIntake === 'scoop') {
        blob(group, intakeMat(), [0.07, Y(0.30), L * 0.16],
          [s * (halfW - 0.01), Y(st.beltY - 0.10), dims.rearAxleZ - L * 0.13],
          [0, 0, s * 0.15], 'sideIntakeScoop');
        box(group, paint, [0.05, 0.05, L * 0.17],
          [s * (halfW + 0.005), Y(st.beltY + 0.06), dims.rearAxleZ - L * 0.13],
          [0.12, 0, 0], 'sideIntakeLip');
      } else if (m.sideIntake === 'fenderVent') {
        box(group, intakeMat(), [0.04, Y(0.16), 0.30],
          [s * (halfW - 0.005), Y(st.beltY - 0.12), dims.frontAxleZ + L * 0.14],
          [0, 0, s * 0.2], 'fenderVent');
        box(group, chromeMat(), [0.02, 0.03, 0.26],
          [s * (halfW + 0.01), Y(st.beltY - 0.06), dims.frontAxleZ + L * 0.14], null, 'fenderVentBar');
      } else if (m.sideIntake === 'louvres') { // Z4 GT3 fender-top louvres
        const parts = [];
        for (let i = 0; i < 4; i++) {
          parts.push({
            geo: unitBox(),
            pos: [s * (halfW - 0.14), Y(st.hoodY) + 0.015, dims.frontAxleZ - 0.18 + i * 0.11],
            rot: [-0.2, 0, 0], scale: [0.22, 0.016, 0.06],
          });
        }
        group.add(mergedMesh(parts, intakeMat(), 'fenderLouvres'));
      }
    }
    if (m.id === 'bmw-m3-e92') { // M side gills behind the front wheels
      for (const s of [-1, 1]) {
        box(group, chromeMat(), [0.025, 0.05, 0.24],
          [s * (halfW + 0.002), Y(st.beltY - 0.08), dims.frontAxleZ + L * 0.13], null, 'sideGill');
      }
    }
    if (m.id === 'ferrari-458-italia') { // rear mesh panels flanking the tail
      for (const s of [-1, 1]) {
        box(group, intakeMat(), [W * 0.30, Y(0.18), 0.05],
          [s * W * 0.30, Y(st.deckY - 0.16), halfL - 0.01], null, 'rearMesh');
      }
    }
  }

  // Hood vents (GT3 / drift).
  if (cls === 'gt3' || cls === 'drift') {
    const parts = [];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        parts.push({
          geo: unitBox(),
          pos: [s * W * 0.21, Y(st.hoodY) + 0.012 + i * 0.008, -L * (0.36 - i * 0.028)],
          rot: [-0.10, 0, 0], scale: [W * 0.24, 0.016, 0.055],
        });
      }
    }
    group.add(mergedMesh(parts, intakeMat(), 'hoodVents'));
  }
  if (m.id === 'bmw-m3-e92') { // bonnet power dome
    blob(group, paint, [0.52, 0.09, L * 0.24], [0, Y(st.hoodY) + 0.01, -L * 0.30], null, 'powerDome');
  }
  if (m.arch === 'hatch') { // Abarth bonnet vents
    for (const s of [-1, 1]) {
      box(group, intakeMat(), [0.20, 0.02, 0.26], [s * W * 0.20, Y(st.hoodY) + 0.01, -L * 0.33],
        [-0.08, 0, 0], 'hoodVent');
    }
  }

  // Headlights + indicators, styled per model.
  const hy = st.hoodY - 0.07;
  for (const s of [-1, 1]) {
    const pushHead = (lens) => { lens.castShadow = false; ctx.headlights.push(lens); return lens; };
    if (cls === 'classic') {
      cyl(group, chromeMat(), 0.105, 0.10,
        [s * (halfW - 0.16), Y(0.80), -halfL + 0.34], 'z', 'headlightBucket');
      pushHead(blob(group, ctx.headMat, [0.175, 0.175, 0.08],
        [s * (halfW - 0.16), Y(0.80), -halfL + 0.28], null, 'headlight'));
      blob(group, amberMat(), [0.07, 0.07, 0.05],
        [s * (halfW - 0.16), Y(0.64), -halfL + 0.30], null, 'indicator');
    } else if (m.lights === 'round2' || m.lights === 'quadRound') {
      // Abarth/Elise twin round lamps; E30 quad round lamps.
      const lamps = m.lights === 'quadRound'
        ? [[0.24, 0.085], [0.37, 0.085]] : [[0.30, 0.105], [0.40, 0.065]];
      box(group, trimMat(), [W * 0.30, Y(0.20), 0.06],
        [s * W * 0.31, Y(hy), -halfL + 0.05], [0.10, s * -0.18, 0], 'headlightHousing');
      for (const [fx, r] of lamps) {
        cyl(group, chromeMat(), r + 0.018, 0.05, [s * W * fx, Y(hy), -halfL + 0.03], 'z', 'headlightBucket');
        pushHead(blob(group, ctx.headMat, [r * 2, r * 2, 0.06],
          [s * W * fx, Y(hy), -halfL + 0.005], null, 'headlight'));
      }
      blob(group, amberMat(), [0.06, 0.06, 0.04],
        [s * W * 0.43, Y(hy - 0.14), -halfL + 0.06], null, 'indicator');
    } else if (m.lights === 'angel') { // E92 twin corona rings in a swept housing
      box(group, trimMat(), [0.38, 0.12, 0.08],
        [s * W * 0.29, Y(hy), -halfL + 0.07], [0.10, s * -0.35, s * 0.06], 'headlightHousing');
      for (const dx of [-0.085, 0.085]) {
        const ring = new THREE.Mesh(torusGeo(0.052, 0.014), ctx.headMat);
        ring.position.set(s * W * 0.29 + dx, Y(hy), -halfL + 0.015);
        ring.rotation.y = s * -0.35;
        group.add(finish(ring, 'angelEye', false));
        ctx.headlights.push(ring);
      }
    } else if (m.lights === 'vertical') { // 458 / SLS upright swept lamps
      box(group, trimMat(), [0.16, Y(0.34), 0.30],
        [s * W * 0.34, Y(hy + 0.02), -halfL + 0.16], [0.45, s * -0.25, s * 0.12], 'headlightHousing');
      pushHead(box(group, ctx.headMat, [0.11, Y(0.28), 0.24],
        [s * W * 0.34, Y(hy + 0.03), -halfL + 0.13], [0.45, s * -0.25, s * 0.12], 'headlight'));
      const drl = box(group, ctx.headMat, [0.035, Y(0.30), 0.05],
        [s * W * 0.27, Y(hy + 0.02), -halfL + 0.05], [0.3, 0, s * 0.15], 'drlBlade');
      drl.castShadow = false; ctx.headlights.push(drl);
    } else { // swept / angular / swoosh
      const tall = m.lights === 'swoosh' ? 0.16 : 0.105;
      box(group, trimMat(), [0.36, tall, 0.10],
        [s * W * 0.30, Y(hy), -halfL + 0.09], [0.12, s * -0.42, s * 0.10], 'headlightHousing');
      pushHead(box(group, ctx.headMat, [0.32, tall * 0.72, 0.06],
        [s * W * 0.30, Y(hy), -halfL + 0.06], [0.12, s * -0.42, s * 0.10], 'headlight'));
      box(group, amberMat(), [0.16, 0.035, 0.04],
        [s * W * 0.37, Y(hy - 0.10), -halfL + 0.07], [0.10, s * -0.38, 0], 'indicator');
    }
  }

  // Taillights (the brake-light meshes the caller flashes), per model.
  const ty = st.deckY - 0.14;
  for (const s of [-1, 1]) {
    const pushTail = (lens) => { lens.castShadow = false; ctx.brakeLights.push(lens); return lens; };
    if (m.tail === 'round1' || m.tail === 'round2') {
      // 458/Abarth single round lamp; GT-R/Elise signature quad rounds.
      const lamps = m.tail === 'round2' ? [[0.24, 0.075], [0.36, 0.09]] : [[0.36, 0.095]];
      for (const [fx, r] of lamps) {
        cyl(group, trimMat(), r + 0.02, 0.05, [s * W * fx, Y(ty), halfL - 0.01], 'z', 'tailBucket');
        pushTail(blob(group, ctx.brakeMat, [r * 2, r * 2, 0.06],
          [s * W * fx, Y(ty), halfL + 0.015], null, 'brakeLight'));
      }
    } else if (m.tail === 'e30bar') {
      box(group, trimMat(), [0.42, 0.13, 0.05], [s * W * 0.28, Y(ty), halfL - 0.01], null, 'tailHousing');
      pushTail(box(group, ctx.brakeMat, [0.38, 0.09, 0.04],
        [s * W * 0.28, Y(ty), halfL + 0.01], null, 'brakeLight'));
      box(group, amberMat(), [0.12, 0.09, 0.04], [s * W * 0.42, Y(ty), halfL + 0.01], null, 'indicator');
    } else { // bar / slim
      box(group, trimMat(), [0.42, m.tail === 'slim' ? 0.08 : 0.11, 0.06],
        [s * W * 0.29, Y(ty), halfL - 0.015], null, 'tailHousing');
      pushTail(box(group, ctx.brakeMat, [0.38, m.tail === 'slim' ? 0.05 : 0.075, 0.045],
        [s * W * 0.29, Y(ty), halfL + 0.005], null, 'brakeLight'));
    }
  }
  if (cls === 'gt3' || m.roundels) { // centre rain light on racers
    const rain = box(group, ctx.brakeMat, [0.09, 0.16, 0.04], [0, Y(0.52), halfL + 0.01],
      null, 'rainLight');
    rain.castShadow = false;
    ctx.brakeLights.push(rain);
  }

  // Exhausts per model + rear brand plate / number plate.
  const exY = Y(0.30);
  if (m.exhaust === 'tripleCentre') { // 458 signature triple pipes
    for (const dx of [-0.11, 0, 0.11]) exhaustTip(ctx, dx, exY, halfL - 0.03, 0.042, darkMetalMat());
  } else if (m.exhaust === 'dualCentre') {
    exhaustTip(ctx, -0.09, exY, halfL - 0.03, 0.045, steelMat());
    exhaustTip(ctx, 0.09, exY, halfL - 0.03, 0.045, steelMat());
  } else if (m.exhaust === 'dualHigh') { // MP4-12C GT3 high centre pair
    exhaustTip(ctx, -0.10, Y(0.52), halfL - 0.03, 0.045, darkMetalMat());
    exhaustTip(ctx, 0.10, Y(0.52), halfL - 0.03, 0.045, darkMetalMat());
  } else if (m.exhaust === 'quad') { // GT-R quad tips
    for (const s of [-1, 1]) for (const dx of [-0.07, 0.07]) {
      exhaustTip(ctx, s * W * 0.32 + dx, exY, halfL - 0.03, 0.048, darkMetalMat());
    }
  } else if (m.exhaust === 'quad2x2') { // M3 paired quads
    for (const s of [-1, 1]) for (const dx of [-0.055, 0.055]) {
      exhaustTip(ctx, s * W * 0.30 + dx, exY, halfL - 0.03, 0.040, chromeMat());
    }
  } else if (m.exhaust === 'side') { // Z4 / SLS GT3 side-exit exhausts
    for (const s of [-1, 1]) {
      const pipe = cyl(group, steelMat(), 0.045, 0.20,
        [s * (halfW - 0.02), Y(0.26), L * 0.30], 'x', 'sideExhaust');
      pipe.rotation.y = s * 0.25;
      cyl(group, intakeMat(), 0.034, 0.02, [s * (halfW + 0.07), Y(0.26), L * 0.30 + 0.025],
        'x', 'exhaustBore', true);
    }
  } else if (m.exhaust === 'dualLeft') { // drift angled cannon
    exhaustTip(ctx, -W * 0.27, Y(0.31), halfL - 0.02, 0.062, steelMat(), [0.14, -0.20]);
  } else if (cls === 'classic') {
    exhaustTip(ctx, W * 0.26, Y(0.28), halfL - 0.02, 0.040, chromeMat());
  } else {
    exhaustTip(ctx, -W * 0.30, exY, halfL - 0.04, 0.042);
    exhaustTip(ctx, W * 0.30, exY, halfL - 0.04, 0.042);
  }
  if (cls !== 'gt3') {
    box(group, cachedMat('plate', () => physical({
      color: 0xeceee8, roughness: 0.8, metalness: 0.0,
      clearcoat: 0.4, clearcoatRoughness: 0.2, envMapIntensity: 0.5,
    })), [0.46, 0.12, 0.02], [0, Y(0.52), halfL + 0.008], null, 'numberPlate');
  }
  brandPlate(group, carDef, 0.62, [0, Y(st.deckY - 0.05), halfL + 0.012], [0, 0, 0], 'rearBrandPlate');

  // Chrome bumpers (generic classic only; 312T has its own builder).
  if (cls === 'classic') {
    for (const e of [-1, 1]) {
      cyl(group, chromeMat(), 0.045, W * 0.94, [0, Y(0.40), e * (halfL + 0.09)], 'x', 'chromeBumper');
      for (const s of [-1, 1]) {
        box(group, chromeMat(), [0.09, 0.16, 0.06],
          [s * W * 0.28, Y(0.42), e * (halfL + 0.10)], null, 'bumperOverrider');
        beam(group, darkMetalMat(), [s * W * 0.30, Y(0.38), e * (halfL - 0.05)],
          [s * W * 0.30, Y(0.40), e * (halfL + 0.08)], 0.022, 'bumperMount');
      }
    }
  }

  // Rear aero per model.
  if (m.spoiler === 'lip') {
    box(group, carbon, [W * 0.74, 0.035, 0.18], [0, Y(st.deckY) + 0.015, halfL - 0.09],
      [-0.22, 0, 0], 'lipSpoiler');
  } else if (m.spoiler === 'ducktail') { // 458 integrated tail lip, no wing
    box(group, paint, [W * 0.80, 0.05, 0.16], [0, Y(st.deckY) + 0.01, halfL - 0.07],
      [-0.30, 0, 0], 'ducktail');
  } else if (m.spoiler === 'roof') { // Abarth cup roof spoiler
    box(group, carbon, [W * 0.72, 0.035, 0.30], [0, Y(st.roofY) - 0.04, L * 0.42],
      [-0.38, 0, 0], 'roofSpoiler');
    for (const s of [-1, 1]) {
      box(group, carbon, [0.03, 0.12, 0.24], [s * W * 0.34, Y(st.roofY) - 0.08, L * 0.42],
        null, 'roofSpoilerEndplate');
    }
  } else if (m.spoiler === 'gtWing') { // GT-R Nismo swan-neck wing
    rearWing(ctx, {
      spanFrac: 0.88, chord: 0.30, y: Y(st.deckY + 0.34), z: halfL - 0.14, angle: 0.18,
      endplateH: 0.26, deckY: Y(st.deckY), pylonSpread: 0.24, paintWing: false, pylonLean: -0.3,
    });
  } else if (m.spoiler === 'gt3Wing') {
    rearWing(ctx, {
      spanFrac: 0.92, chord: 0.36, y: Y(1.06), z: halfL - 0.16, angle: 0.20,
      endplateH: 0.34, deckY: Y(st.deckY), pylonSpread: m.arch === 'gtMid' ? 0.14 : 0.22,
      paintWing: false, pylonLean: m.arch === 'gtMid' ? -0.3 : 0.22,
    });
    for (const s of [-1, 1]) { // brand plate on each wing endplate
      brandPlate(group, carDef, 0.44,
        [s * (wingSpanOf(ctx, 0.92) / 2 + 0.016), wingPlateY(ctx, Y(1.08), 0.34), halfL - 0.12], [0, s * Math.PI / 2, 0], 'wingBrandPlate');
    }
    if (m.arch === 'gtMid') { // MP4 roof intake snorkel
      blob(group, carbon, [0.30, 0.10, 0.44], [0, Y(st.roofY) + 0.03, L * 0.08], null, 'roofScoop');
      box(group, intakeMat(), [0.20, 0.07, 0.04], [0, Y(st.roofY) + 0.035, L * 0.08 - 0.21],
        null, 'roofScoopIntake');
    }
  } else if (m.spoiler === 'driftWing') {
    box(group, paint, [W * 0.78, 0.06, 0.18], [0, Y(st.deckY) + 0.02, halfL - 0.10],
      [-0.35, 0, 0], 'ducktail');
    rearWing(ctx, {
      spanFrac: 0.96, chord: 0.42, y: Y(1.28), z: halfL - 0.14, angle: 0.26,
      endplateH: 0.40, deckY: Y(st.deckY), pylonSpread: 0.30, paintWing: true,
      pylonLean: -0.35,
    });
    for (const s of [-1, 1]) {
      brandPlate(group, carDef, 0.46,
        [s * (wingSpanOf(ctx, 0.96) / 2 + 0.016), wingPlateY(ctx, Y(1.30), 0.40), halfL - 0.10], [0, s * Math.PI / 2, 0], 'wingBrandPlate');
    }
  }

  // Mirrors, door furniture, antenna, fuel cap.
  const cabinShift = st.cabinShift || 0;
  mirrors(ctx, Y(st.beltY) + 0.07, -L * 0.135 + cabinShift,
    cls === 'classic' ? chromeMat() : m.arch === 'hatch' ? ctx.accentMat : paint,
    cls === 'classic');
  for (const s of [-1, 1]) {
    const sideX = s * (halfW * (cls === 'classic' ? 0.90 : 0.985) + 0.004);
    box(group, trimMat(), [0.012, Y(0.34), 0.018],
      [sideX, Y(st.beltY - 0.22), L * 0.155 + cabinShift], null, 'doorShutLine');
    box(group, cls === 'classic' ? chromeMat() : trimMat(), [0.02, 0.028, 0.14],
      [sideX, Y(st.beltY) - 0.03, L * 0.10 + cabinShift], null, 'doorHandle');
    box(group, amberMat(), [0.015, 0.04, 0.10],
      [s * (halfW + 0.002), Y(st.beltY - 0.18), -L * 0.20], null, 'sideIndicator');
  }
  if (cls !== 'classic' && m.arch !== 'hatch' && !m.roadster) {
    box(group, carbon, [0.025, 0.10, 0.22],
      [0, Y(st.roofY) - 0.055, L * 0.155 + cabinShift], [-0.35, 0, 0], 'sharkFinAntenna');
  }
  cyl(group, cls === 'classic' ? chromeMat() : darkMetalMat(), 0.055, 0.02,
    [halfW * 0.86, Y(st.deckY) - 0.06, L * 0.36], 'x', 'fuelCap', true);

  // Livery: stripes per model; number roundels on racers/cup/drift only
  // (road cars carry the rear brand plate instead, per recon).
  if (m.stripes === 'centre') {
    topStripes(ctx, Y(st.hoodY) + 0.012, m.roadster ? null : Y(st.roofY) - 0.004,
      Y(st.deckY) + 0.010, false);
  } else if (m.stripes === 'side' || m.stripes === 'mSide' || m.stripes === 'slash') {
    for (const s of [-1, 1]) {
      if (m.stripes === 'mSide') {
        ['#5aa7d6', '#1c3f77', '#d22630'].forEach((c, i) => {
          const mat = cachedMat('mStripe:' + c, () => std({ color: c, roughness: 0.45 }));
          box(group, mat, [0.016, 0.055, L * 0.52],
            [s * (halfW + 0.006), Y(0.42) + i * 0.065, L * 0.02], [0.10, 0, 0], 'sideStripe');
        });
      } else {
        box(group, ctx.accentMat, [0.016, m.stripes === 'side' ? 0.13 : 0.09, L * 0.56],
          [s * (halfW + 0.006), Y(0.44), L * 0.02], [m.stripes === 'slash' ? 0.16 : 0.04, 0, 0],
          'sideStripe');
        box(group, ctx.accentMat, [0.016, 0.035, L * 0.56],
          [s * (halfW + 0.006), Y(0.32), L * 0.02], [m.stripes === 'slash' ? 0.16 : 0.04, 0, 0],
          'sidePinstripe');
      }
    }
  }
  if (m.roundels) {
    const roundelSize = cls === 'gt3' ? 0.62 : cls === 'drift' ? 0.60 : 0.54;
    for (const s of [-1, 1]) {
      roundel(group, carDef, colorHex, ctx.number, roundelSize,
        [s * (halfW + 0.016), Y(st.beltY - 0.14), L * 0.015 + cabinShift],
        s * Math.PI / 2, 'doorRoundel');
    }
    if (cls === 'gt3' || m.arch === 'hatch') {
      const hood = roundel(group, carDef, colorHex, ctx.number, 0.54,
        [0, Y(st.hoodY) + 0.02, -L * 0.30], 0, 'hoodRoundel');
      if (hood) hood.rotation.set(-Math.PI / 2 + 0.10, 0, 0);
    }
  }
}

/* ------------------------------------------------------------- formula car */

function buildFormulaBody(ctx) {
  const { group, dims, paint, carbon, accentMat, carDef, colorHex } = ctx;
  const { lengthM: L, widthM: W, halfL, halfW, wheelRadius: R, hScale: hs } = dims;
  const Y = (v) => v * hs;
  const S = stationMaker(dims);

  // Floor + narrow monocoque with long tapered nose cone.
  box(group, carbon, [W * 0.92, 0.04, L * 0.80], [0, 0.07, L * 0.02], null, 'floor');
  box(group, carbon, [W * 0.70, 0.03, L * 0.30], [0, 0.05, -L * 0.30], null, 'frontFloor');
  loft(group, paint, [
    S(-0.50, 0.07, 0.30, 0.40), S(-0.44, 0.11, 0.27, 0.44), S(-0.34, 0.17, 0.24, 0.50),
    S(-0.22, 0.24, 0.22, 0.56), S(-0.10, 0.30, 0.20, 0.62), S(0.02, 0.34, 0.20, 0.66),
    S(0.14, 0.33, 0.22, 0.68), S(0.26, 0.29, 0.26, 0.72), S(0.38, 0.22, 0.32, 0.76),
    S(0.48, 0.13, 0.42, 0.80),
  ], PROFILE_ROUND, 'monocoque');

  // Sidepods with inlets, bargeboards and cooling louvres.
  loft(group, paint, [
    S(-0.08, 0.52, 0.16, 0.40), S(0.02, 0.72, 0.14, 0.50), S(0.16, 0.76, 0.14, 0.52),
    S(0.30, 0.68, 0.16, 0.50), S(0.42, 0.48, 0.22, 0.48),
  ], PROFILE_BODY, 'sidepods');
  for (const s of [-1, 1]) {
    box(group, intakeMat(), [W * 0.30, Y(0.24), 0.06],
      [s * W * 0.27, Y(0.35), -L * 0.078], null, 'sidepodInlet');
    box(group, carbon, [0.02, Y(0.27), 0.44],
      [s * W * 0.35, Y(0.26), -L * 0.155], [0, s * -0.42, 0], 'bargeboard');
    box(group, carbon, [0.16, 0.02, 0.30],
      [s * W * 0.38, Y(0.50), L * 0.10], [0, 0, s * 0.25], 'sidepodWinglet');
  }
  const louvres = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      louvres.push({
        geo: unitBox(), pos: [s * W * 0.24, Y(0.525), L * (0.10 + i * 0.045)],
        rot: [-0.15, 0, 0], scale: [W * 0.26, 0.014, 0.05],
      });
    }
  }
  group.add(mergedMesh(louvres, intakeMat(), 'coolingLouvres'));

  // Cockpit opening, driver helmet, headrest, halo.
  blob(group, interiorMat(), [0.48, 0.17, L * 0.20], [0, Y(0.645), L * 0.045], null, 'cockpitOpening');
  box(group, seatMat(), [0.40, 0.22, 0.14], [0, Y(0.72), L * 0.135], [0.25, 0, 0], 'headrest');
  const helmet = blob(group, accentMat, [0.33, 0.35, 0.36], [0, Y(0.79), L * 0.055], null, 'helmet');
  helmet.castShadow = true;
  blob(group, intakeMat(), [0.27, 0.11, 0.10], [0, Y(0.81), L * 0.055 - 0.145], null, 'visor');
  box(group, paint, [0.09, 0.03, 0.30], [0, Y(0.955), L * 0.055], [0.12, 0, 0], 'helmetStripe');
  if (ctx.model.halo) { // SF15-T is pre-halo (2015); generic formula keeps it
    const halo = new THREE.Mesh(torusGeo(0.36, 0.034), carbon);
    halo.position.set(0, Y(0.855), L * 0.035);
    halo.rotation.x = Math.PI / 2;
    halo.scale.set(0.95, 1.45, 1);
    group.add(finish(halo, 'halo'));
    mergedBeams(group, carbon, [
      [[0, Y(0.83), -L * 0.085], [0, Y(0.60), -L * 0.19], 0.030],
      [[-0.26, Y(0.85), L * 0.14], [-0.20, Y(0.72), L * 0.20], 0.028],
      [[0.26, Y(0.85), L * 0.14], [0.20, Y(0.72), L * 0.20], 0.028],
    ], 'haloMounts');
  } else { // cockpit side headrest pads + nose camera pods (2015 spec)
    for (const s of [-1, 1]) {
      box(group, paint, [0.09, 0.16, L * 0.16], [s * 0.27, Y(0.72), L * 0.05],
        [0, 0, s * 0.15], 'headrestPad');
      blob(group, carbon, [0.07, 0.07, 0.16], [s * 0.24, Y(0.56), -L * 0.20], null, 'cameraPod');
      // White slash panel sweeping the engine cover / sidepod shoulder.
      box(group, accentMat, [0.02, 0.30, L * 0.26], [s * W * 0.335, Y(0.58), L * 0.24],
        [0.35, 0, s * 0.10], 'engineCoverSlash');
      box(group, carbon, [0.02, 0.10, L * 0.34], [s * W * 0.375, Y(0.20), L * 0.16],
        null, 'sidepodSkirt');
    }
  }

  // Airbox, engine-cover fin, T-cam, antenna.
  loft(group, paint, [
    S(0.10, 0.20, 0.76, 1.04), S(0.18, 0.22, 0.78, 1.09), S(0.27, 0.17, 0.76, 1.02),
  ], PROFILE_ROUND, 'airbox');
  blob(group, intakeMat(), [0.25, 0.21, 0.07], [0, Y(0.95), L * 0.095], null, 'airboxIntake');
  loft(group, ctx.model.halo ? accentMat : paint, [
    S(0.16, 0.035, 0.70, 1.01), S(0.30, 0.035, 0.72, 1.00),
    S(0.43, 0.035, 0.76, 0.98), S(0.50, 0.035, 0.80, 0.96),
  ], PROFILE_ROUND, 'engineFin');
  box(group, carbon, [0.30, 0.045, 0.09], [0, Y(1.115), L * 0.17], null, 'tCam');
  cyl(group, carbon, 0.006, 0.22, [0.10, Y(0.98), L * 0.13], 'y', 'antenna', true);
  beam(group, steelMat(), [0, Y(0.52), -L * 0.30], [0, Y(0.66), -L * 0.30], 0.008, 'pitotTube');

  // Front wing: three elements, endplates, cascade winglets, nose pylons.
  const fwSpan = (dims.wing && dims.wing.frontSpanM) || W * 0.96;
  box(group, carbon, [fwSpan, 0.03, 0.44], [0, 0.10, -halfL + 0.23], [0.05, 0, 0], 'frontWingMain');
  box(group, carbon, [fwSpan * 0.94, 0.025, 0.30], [0, 0.175, -halfL + 0.36], [-0.28, 0, 0], 'frontWingFlap');
  box(group, paint, [fwSpan * 0.84, 0.022, 0.20], [0, 0.245, -halfL + 0.45], [-0.48, 0, 0], 'frontWingFlap2');
  for (const s of [-1, 1]) {
    box(group, carbon, [0.025, 0.24, 0.56], [s * fwSpan * 0.495, 0.17, -halfL + 0.28], null, 'frontWingEndplate');
    box(group, carbon, [0.20, 0.018, 0.16], [s * fwSpan * 0.44, 0.30, -halfL + 0.30],
      [-0.35, s * 0.25, s * 0.15], 'cascadeWinglet');
    beam(group, carbon, [s * 0.05, Y(0.36), -halfL + 0.10],
      [s * 0.05, 0.13, -halfL + 0.24], 0.022, 'nosePylon');
    // Pale marker light so headlights[] is meaningful on a formula car.
    const marker = blob(group, ctx.headMat, [0.055, 0.055, 0.055],
      [s * fwSpan * 0.495, 0.26, -halfL + 0.06], null, 'markerLight');
    marker.castShadow = false;
    ctx.headlights.push(marker);
  }

  // Rear wing + beam wing + diffuser.
  rearWing(ctx, {
    spanFrac: 0.62, chord: 0.34, y: Y(1.02), z: halfL - 0.20, angle: 0.34,
    endplateH: 0.44, deckY: Y(0.82), pylonSpread: 0.10, paintWing: true, pylonLean: 0.1,
  });
  for (const s of [-1, 1]) {
    brandPlate(group, carDef, 0.40, [s * (wingSpanOf(ctx, 0.62) / 2 + 0.016), wingPlateY(ctx, Y(1.04), 0.44), halfL - 0.16],
      [0, s * Math.PI / 2, 0], 'wingBrandPlate');
  }
  box(group, carbon, [W * 0.55, 0.03, 0.22], [0, Y(0.78), halfL - 0.12], [-0.30, 0, 0], 'beamWing');
  diffuser(ctx, 0.58, 6, 0.17, 0.10);

  // Exposed suspension: upper/lower wishbones, track rods, pushrods, ducts.
  const arms = [];
  for (const front of [true, false]) {
    const axleZ = front ? dims.frontAxleZ : dims.rearAxleZ;
    const hubX = halfW - wheelWidthFor(ctx.carDef, front) * 0.72;
    const chassisX = front ? 0.23 : 0.30;
    for (const s of [-1, 1]) {
      arms.push(
        [[s * chassisX, Y(0.53), axleZ - 0.27], [s * hubX, R + 0.13, axleZ], 0.020],
        [[s * chassisX, Y(0.53), axleZ + 0.27], [s * hubX, R + 0.13, axleZ], 0.020],
        [[s * (chassisX + 0.03), Y(0.25), axleZ - 0.29], [s * hubX, R - 0.13, axleZ], 0.022],
        [[s * (chassisX + 0.03), Y(0.25), axleZ + 0.29], [s * hubX, R - 0.13, axleZ], 0.022],
        [[s * chassisX, Y(0.43), axleZ + (front ? 0.31 : -0.31)], [s * hubX, R + 0.02, axleZ], 0.016],
        [[s * 0.17, Y(0.63), axleZ + 0.04], [s * hubX, R + 0.11, axleZ], 0.016],
      );
      box(group, carbon, [0.11, 0.32, 0.38],
        [s * (halfW - wheelWidthFor(ctx.carDef, front) - 0.03), R, axleZ], null, 'brakeDuct');
    }
  }
  mergedBeams(group, carbon, arms, 'suspensionArms');

  // Mirrors on stalks, exhaust, rain/brake light.
  for (const s of [-1, 1]) {
    beam(group, carbon, [s * 0.30, Y(0.68), -L * 0.055], [s * 0.43, Y(0.76), -L * 0.06],
      0.014, 'mirrorStalk');
    blob(group, paint, [0.06, 0.09, 0.15], [s * 0.46, Y(0.77), -L * 0.06], null, 'mirror');
  }
  exhaustTip(ctx, 0, Y(0.72), halfL - 0.05, 0.048, steelMat());
  exhaustTip(ctx, -0.09, Y(0.66), halfL - 0.05, 0.022, darkMetalMat());
  exhaustTip(ctx, 0.09, Y(0.66), halfL - 0.05, 0.022, darkMetalMat());
  const rain = box(group, ctx.brakeMat, [0.08, 0.18, 0.035], [0, Y(0.56), halfL + 0.01],
    null, 'rainLight');
  rain.castShadow = false;
  ctx.brakeLights.push(rain);

  // Livery: nose stripe, sidepod + airbox roundels, nose-top roundel.
  box(group, accentMat, [0.16, 0.014, L * 0.28], [0, Y(0.55), -L * 0.27], [-0.12, 0, 0], 'noseStripe');
  for (const s of [-1, 1]) {
    roundel(group, carDef, colorHex, ctx.number, 0.40,
      [s * (halfW * 0.76 + 0.012), Y(0.35), L * 0.17], s * Math.PI / 2, 'sidepodRoundel');
    roundel(group, carDef, colorHex, ctx.number, 0.30,
      [s * (halfW * 0.22 + 0.012), Y(0.93), L * 0.185], s * Math.PI / 2, 'airboxRoundel');
  }
  const nose = roundel(group, carDef, colorHex, ctx.number, 0.30, [0, Y(0.59), -L * 0.17], 0, 'noseRoundel');
  if (nose) nose.rotation.set(-Math.PI / 2 + 0.22, 0, 0);
}

/* ------------------------------------------- 312T classic formula (1975) */

function buildClassicFormulaBody(ctx) {
  const { group, dims, paint, glass, carbon, accentMat, carDef, colorHex } = ctx;
  const { lengthM: L, widthM: W, halfL, halfW, wheelRadius: R, hScale: hs } = dims;
  const Y = (v) => v * hs;
  const S = stationMaker(dims);

  box(group, carbon, [W * 0.62, 0.04, L * 0.78], [0, 0.08, L * 0.02], null, 'floor');
  // Wide flat nose widening into the cockpit tub (312T, not a cigar car).
  loft(group, paint, [
    S(-0.50, 0.34, 0.28, 0.44), S(-0.42, 0.40, 0.24, 0.48), S(-0.30, 0.42, 0.22, 0.54),
    S(-0.16, 0.44, 0.20, 0.62), S(-0.02, 0.46, 0.20, 0.68), S(0.12, 0.45, 0.22, 0.72),
    S(0.26, 0.42, 0.26, 0.76), S(0.40, 0.34, 0.34, 0.80), S(0.49, 0.22, 0.46, 0.84),
  ], PROFILE_ROUND, 'monocoque');
  // Boxy side radiators with the white heritage band.
  loft(group, paint, [
    S(-0.06, 0.62, 0.18, 0.46), S(0.08, 0.72, 0.16, 0.54),
    S(0.24, 0.72, 0.16, 0.56), S(0.38, 0.58, 0.22, 0.56),
  ], PROFILE_BODY, 'sidepods');
  for (const s of [-1, 1]) {
    box(group, intakeMat(), [W * 0.26, Y(0.24), 0.06], [s * W * 0.24, Y(0.38), -L * 0.062],
      null, 'radiatorInlet');
    box(group, accentMat, [0.02, 0.14, L * 0.40], [s * W * 0.365, Y(0.47), L * 0.16],
      null, 'heritageBand');
    roundel(group, carDef, colorHex, ctx.number, 0.42, [s * (halfW * 0.73 + 0.014), Y(0.38), L * 0.15],
      s * Math.PI / 2, 'sidepodRoundel');
  }
  // White nose stripe + nose-top roundel.
  box(group, accentMat, [0.20, 0.014, L * 0.34], [0, Y(0.53), -L * 0.30], [-0.10, 0, 0], 'noseStripe');
  const nose = roundel(group, carDef, colorHex, ctx.number, 0.34, [0, Y(0.60), -L * 0.18], 0, 'noseRoundel');
  if (nose) nose.rotation.set(-Math.PI / 2 + 0.18, 0, 0);

  // Open cockpit, helmet, small deflector, tall airbox scoop.
  blob(group, interiorMat(), [0.52, 0.18, L * 0.20], [0, Y(0.66), L * 0.03], null, 'cockpitOpening');
  box(group, seatMat(), [0.42, 0.24, 0.14], [0, Y(0.74), L * 0.125], [0.25, 0, 0], 'headrest');
  blob(group, accentMat, [0.34, 0.36, 0.37], [0, Y(0.82), L * 0.04], null, 'helmet');
  blob(group, intakeMat(), [0.28, 0.11, 0.10], [0, Y(0.84), L * 0.04 - 0.15], null, 'visor');
  box(group, paint, [0.10, 0.03, 0.30], [0, Y(0.99), L * 0.04], [0.12, 0, 0], 'helmetStripe');
  const screen = box(group, glass, [0.52, 0.16, 0.02], [0, Y(0.72), -L * 0.085],
    [-0.5, 0, 0], 'windDeflector');
  screen.castShadow = false;
  loft(group, paint, [
    S(0.10, 0.17, 0.78, 1.10), S(0.18, 0.19, 0.80, 1.16), S(0.28, 0.15, 0.78, 1.06),
  ], PROFILE_ROUND, 'airbox');
  blob(group, intakeMat(), [0.22, 0.24, 0.07], [0, Y(1.02), L * 0.095], null, 'airboxIntake');
  box(group, accentMat, [0.06, 0.02, L * 0.16], [0, Y(1.15), L * 0.19], [-0.12, 0, 0], 'airboxStripe');
  // Exposed flat-12 cam covers + upswept exhausts.
  for (const s of [-1, 1]) {
    box(group, steelMat(), [0.16, 0.12, L * 0.20], [s * 0.24, Y(0.72), L * 0.32],
      [0, 0, s * 0.2], 'camCover');
    exhaustTip(ctx, s * 0.20, Y(0.58), halfL - 0.06, 0.038, steelMat(), [-0.35, s * 0.15]);
    exhaustTip(ctx, s * 0.30, Y(0.52), halfL - 0.06, 0.038, steelMat(), [-0.35, s * 0.15]);
    beam(group, carbon, [s * 0.30, Y(0.68), -L * 0.06], [s * 0.44, Y(0.76), -L * 0.065],
      0.013, 'mirrorStalk');
    blob(group, paint, [0.06, 0.09, 0.15], [s * 0.47, Y(0.77), -L * 0.065], null, 'mirror');
  }

  // Full-width front wing, tall rear wing on struts, diffuser.
  const fwSpan = (dims.wing && dims.wing.frontSpanM) || W * 0.94;
  box(group, paint, [fwSpan, 0.03, 0.34], [0, 0.12, -halfL + 0.18], [0.06, 0, 0], 'frontWing');
  box(group, accentMat, [fwSpan, 0.02, 0.08], [0, 0.145, -halfL + 0.06], [0.06, 0, 0], 'frontWingStripe');
  for (const s of [-1, 1]) {
    box(group, paint, [0.025, 0.20, 0.42], [s * fwSpan * 0.49, 0.18, -halfL + 0.20], null, 'frontWingEndplate');
    const marker = blob(group, ctx.headMat, [0.05, 0.05, 0.05],
      [s * fwSpan * 0.49, 0.26, -halfL + 0.02], null, 'markerLight');
    marker.castShadow = false; ctx.headlights.push(marker);
  }
  rearWing(ctx, {
    spanFrac: 0.72, chord: 0.38, y: Y(1.08), z: halfL - 0.18, angle: 0.30,
    endplateH: 0.42, deckY: Y(0.84), pylonSpread: 0.16, paintWing: true, pylonLean: 0.15,
  });
  for (const s of [-1, 1]) {
    brandPlate(group, carDef, 0.42, [s * (wingSpanOf(ctx, 0.72) / 2 + 0.016), wingPlateY(ctx, Y(1.10), 0.42), halfL - 0.14],
      [0, s * Math.PI / 2, 0], 'wingBrandPlate');
  }
  diffuser(ctx, 0.50, 5, 0.16, 0.10);
  const rain = box(group, ctx.brakeMat, [0.08, 0.16, 0.035], [0, Y(0.54), halfL + 0.01],
    null, 'rainLight');
  rain.castShadow = false; ctx.brakeLights.push(rain);

  // Exposed suspension arms to the wide rear slicks.
  const arms = [];
  for (const front of [true, false]) {
    const axleZ = front ? dims.frontAxleZ : dims.rearAxleZ;
    const hubX = halfW - wheelWidthFor(carDef, front) * 0.72;
    for (const s of [-1, 1]) {
      arms.push(
        [[s * 0.30, Y(0.52), axleZ - 0.26], [s * hubX, R + 0.12, axleZ], 0.018],
        [[s * 0.30, Y(0.52), axleZ + 0.26], [s * hubX, R + 0.12, axleZ], 0.018],
        [[s * 0.32, Y(0.26), axleZ - 0.28], [s * hubX, R - 0.12, axleZ], 0.020],
        [[s * 0.32, Y(0.26), axleZ + 0.28], [s * hubX, R - 0.12, axleZ], 0.020],
      );
    }
  }
  mergedBeams(group, darkMetalMat(), arms, 'suspensionArms');
}

/* ------------------------------------------------- X-Bow R open carbon tub */

function buildOpenTubBody(ctx) {
  const { group, dims, paint, glass, carbon, carDef, colorHex } = ctx;
  const { lengthM: L, widthM: W, halfL, halfW, wheelRadius: R, hScale: hs } = dims;
  const Y = (v) => v * hs;
  const S = stationMaker(dims);

  box(group, carbon, [W * 0.80, 0.05, L * 0.86], [0, 0.09, 0], null, 'floor');
  // Exposed carbon tub: low nose, wide cockpit sides, haunched rear deck.
  loft(group, carbon, [
    S(-0.50, 0.42, 0.30, 0.46), S(-0.42, 0.62, 0.22, 0.52), S(-0.30, 0.78, 0.18, 0.58),
    S(-0.14, 0.88, 0.16, 0.64), S(0.02, 0.92, 0.16, 0.68), S(0.18, 0.96, 0.16, 0.72),
    S(0.32, 1.00, 0.18, 0.78), S(0.44, 0.97, 0.24, 0.82), S(0.50, 0.88, 0.34, 0.84),
  ], PROFILE_BODY, 'carbonTub');
  // Painted nose / sidepod panels over the tub.
  loft(group, paint, [
    S(-0.50, 0.36, 0.40, 0.50), S(-0.38, 0.54, 0.42, 0.58), S(-0.24, 0.66, 0.44, 0.64),
    S(-0.12, 0.70, 0.46, 0.68),
  ], PROFILE_BODY, 'nosePanel');
  for (const s of [-1, 1]) {
    box(group, paint, [0.06, 0.30, L * 0.42], [s * (halfW - 0.06), Y(0.52), L * 0.16],
      [0.06, 0, s * 0.08], 'sidepodPanel');
    box(group, intakeMat(), [0.05, 0.20, L * 0.18], [s * (halfW - 0.03), Y(0.52), L * 0.24],
      null, 'sideIntake');
    roundel(group, carDef, colorHex, ctx.number, 0.46, [s * (halfW + 0.014), Y(0.52), L * 0.02],
      s * Math.PI / 2, 'doorRoundel');
    // Cycle fenders over the exposed wheels.
    blob(group, carbon, [0.32, 0.13, R * 2.5], [s * (halfW - 0.15), R + Y(0.34), dims.frontAxleZ],
      null, 'frontCycleFender');
    blob(group, paint, [0.34, 0.15, R * 2.6], [s * (halfW - 0.14), R + Y(0.36), dims.rearAxleZ],
      null, 'rearHaunch');
    beam(group, carbon, [s * (halfW - 0.28), Y(0.55), -L * 0.16],
      [s * (halfW + 0.02), Y(0.66), -L * 0.17], 0.014, 'mirrorStalk');
    blob(group, paint, [0.06, 0.10, 0.16], [s * (halfW + 0.05), Y(0.68), -L * 0.17], null, 'mirror');
  }
  wheelArches(ctx, 0, paint, false);

  // Open cockpit: seats, deflector, twin roll hoops — no windscreen/roof.
  interior(ctx, Y(0.62), Y(1.02), false);
  const screen = box(group, glass, [W * 0.52, 0.18, 0.02], [0, Y(0.74), -L * 0.14],
    [-0.55, 0, 0], 'windDeflector');
  screen.castShadow = false;
  for (const s of [-1, 1]) {
    const hoop = new THREE.Mesh(torusGeo(0.21, 0.028, Math.PI), carbon);
    hoop.position.set(s * W * 0.19, Y(0.78), L * 0.20);
    group.add(finish(hoop, 'rollHoop'));
  }
  box(group, carbon, [W * 0.44, 0.10, L * 0.18], [0, Y(0.82), L * 0.32], [-0.08, 0, 0], 'engineCover');
  const vents = [];
  for (let i = 0; i < 4; i++) {
    vents.push({
      geo: unitBox(), pos: [0, Y(0.88) - i * 0.006, L * (0.27 + i * 0.04)],
      rot: [-0.08, 0, 0], scale: [W * 0.34, 0.014, 0.045],
    });
  }
  group.add(mergedMesh(vents, intakeMat(), 'engineCoverVents'));

  // Nose intake, twin round headlight pods, splitter + canards.
  blob(group, intakeMat(), [W * 0.44, Y(0.18), 0.07], [0, Y(0.40), -halfL + 0.02],
    [0.10, 0, 0], 'mainIntake');
  for (const s of [-1, 1]) {
    for (const [fx, r] of [[0.28, 0.075], [0.39, 0.055]]) {
      cyl(group, carbon, r + 0.02, 0.07, [s * W * fx, Y(0.54), -halfL + 0.10], 'z', 'headlightPod');
      const lens = blob(group, ctx.headMat, [r * 2, r * 2, 0.05],
        [s * W * fx, Y(0.54), -halfL + 0.06], null, 'headlight');
      lens.castShadow = false; ctx.headlights.push(lens);
    }
    box(group, redTrimMat(), [0.05, 0.13, 0.02], [s * W * 0.18, Y(0.24), -halfL - 0.01],
      [0.3, 0, 0], 'towStrap');
  }
  box(group, carbon, [W * 0.96, 0.04, 0.48], [0, 0.10, -halfL + 0.10], null, 'frontSplitter');
  canards(ctx, Y(0.30), 0.16);
  diffuser(ctx, 0.80, 7, 0.20, 0.10);

  // Exposed front suspension.
  const arms = [];
  for (const s of [-1, 1]) {
    const hubX = halfW - wheelWidthFor(carDef, true) * 0.72;
    arms.push(
      [[s * 0.34, Y(0.52), dims.frontAxleZ - 0.24], [s * hubX, R + 0.11, dims.frontAxleZ], 0.017],
      [[s * 0.34, Y(0.52), dims.frontAxleZ + 0.24], [s * hubX, R + 0.11, dims.frontAxleZ], 0.017],
      [[s * 0.36, Y(0.28), dims.frontAxleZ - 0.26], [s * hubX, R - 0.11, dims.frontAxleZ], 0.019],
      [[s * 0.36, Y(0.28), dims.frontAxleZ + 0.26], [s * hubX, R - 0.11, dims.frontAxleZ], 0.019],
    );
  }
  mergedBeams(group, carbon, arms, 'suspensionArms');

  // Rear wing, slim tail bar, dual centre exhaust, brand plate.
  rearWing(ctx, {
    spanFrac: 0.86, chord: 0.32, y: Y(1.04), z: halfL - 0.16, angle: 0.22,
    endplateH: 0.32, deckY: Y(0.84), pylonSpread: 0.20, paintWing: false, pylonLean: -0.25,
  });
  for (const s of [-1, 1]) {
    brandPlate(group, carDef, 0.42, [s * (wingSpanOf(ctx, 0.86) / 2 + 0.016), wingPlateY(ctx, Y(1.06), 0.32), halfL - 0.12],
      [0, s * Math.PI / 2, 0], 'wingBrandPlate');
    const lens = box(group, ctx.brakeMat, [0.34, 0.06, 0.045],
      [s * W * 0.28, Y(0.72), halfL + 0.005], null, 'brakeLight');
    lens.castShadow = false; ctx.brakeLights.push(lens);
  }
  exhaustTip(ctx, -0.09, Y(0.42), halfL - 0.03, 0.048, steelMat());
  exhaustTip(ctx, 0.09, Y(0.42), halfL - 0.03, 0.048, steelMat());
  brandPlate(group, carDef, 0.60, [0, Y(0.60), halfL + 0.012], [0, 0, 0], 'rearBrandPlate');
}

/* ------------------------------------------------------------------ public */

/**
 * Build a complete car body (no wheels — see buildWheel).
 * @param {object} carDef  roster entry; class/lengthM/widthM/wheelbaseM/
 *                         wheelRadius/brand/number/colors are read if present.
 * @param {string|number} [colorHex] paint colour (defaults to carDef.colors[0]).
 * @returns {{group: THREE.Group, brakeLights: THREE.Mesh[],
 *            headlights: THREE.Mesh[],
 *            materials: {paint: THREE.Material, glass: THREE.Material,
 *                        carbon: THREE.Material}}}
 *   brakeLights/headlights use per-car emissive materials: drive
 *   mesh.material.emissiveIntensity to flash them.
 */
export function buildBody(carDef, colorHex, number) {
  const def = carDef || {};
  const dims = carDimensions(def);
  const paintColor = parseColor(colorHex, def);
  const accent = accentColor(def, paintColor);

  const paint = makePaintMaterial(paintColor);
  const glass = makeGlassMaterial();
  const carbon = makeCarbonMaterial();
  const accentMat = physical({
    color: accent, roughness: 0.30, metalness: 0.25,
    clearcoat: 0.85, clearcoatRoughness: 0.06, envMapIntensity: 1.25,
  });
  // Lamp lenses: glossy clearcoat + IOR/specular give a glassy, slightly
  // backlit look; emissive stays the per-car flash hook the caller drives.
  const brakeMat = physical({
    color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.6,
    roughness: 0.12, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.04,
    ior: 1.52, specularIntensity: 1.0, envMapIntensity: 1.5,
  });
  const headMat = physical({
    color: 0xf5ecd2, emissive: 0xfff0c8, emissiveIntensity: 1.0,
    roughness: 0.10, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.04,
    ior: 1.52, specularIntensity: 1.0, envMapIntensity: 1.6,
  });

  const group = new THREE.Group();
  group.name = 'carBody:' + dims.cls;
  const ctx = {
    group, dims, carDef: def, colorHex, number, model: modelOf(def),
    paint, glass, carbon, accentMat, brakeMat, headMat,
    brakeLights: [], headlights: [],
  };

  if (dims.cls === 'formula' || ctx.model.arch === 'formula') buildFormulaBody(ctx);
  else if (ctx.model.arch === 'classicFormula') buildClassicFormulaBody(ctx);
  else if (ctx.model.arch === 'openTub') buildOpenTubBody(ctx);
  else buildClosedBody(ctx);

  group.userData = {
    carClass: dims.cls, silhouette: ctx.model.arch,
    lengthM: dims.lengthM, widthM: dims.widthM, heightM: dims.heightM,
    wheelbaseM: dims.wheelbaseM, wheelRadius: dims.wheelRadius,
    frontAxleZ: dims.frontAxleZ, rearAxleZ: dims.rearAxleZ,
    brakeLights: ctx.brakeLights, headlights: ctx.headlights,
    materials: { paint, glass, carbon },
  };
  return {
    group,
    brakeLights: ctx.brakeLights,
    headlights: ctx.headlights,
    materials: { paint, glass, carbon },
  };
}
