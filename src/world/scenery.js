// world/scenery.js — procedural trackside scenery for WEB-AC.
// Trees, grandstands + crowd, pit building/garages, marshal posts, tyre
// stacks, billboards, floodlights, hills/mountains, houses, rocks, bushes.
// Per-circuit dressing profiles (by trackDef.id, falling back to
// trackDef.scenery theme): Monza = flat royal-park avenues/oaks, big
// bleachers at the chicanes/Ascari/Parabolica, footbridges and a weathered
// banked-oval wall over the Serraglio; Spa = dense Ardennes conifer walls,
// forested ridges, mist + stream at Eau Rouge, stands only near the start;
// Brands Hatch Indy = compact parkland club circuit, grass spectator banks
// at Paddock/Druids/Clearways, low hills, small pit complex. All original
// procedural geometry; every board/banner brand is fictional.
// Everything repeated is an InstancedMesh; materials/geometries are shared.
// Placement is seeded (stable per track) and never on the racing surface:
// random scatter is validated with trackObj.sampleSurface() when available
// (|lateral| must exceed barrierLateral + 4), otherwise by exact distance
// to the sampled centreline segments. All branding is fictional.
import * as THREE from 'three';
import { buildGrass } from './grass.js';

/* ------------------------------------------------------------------ utils */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrap01 = (p) => ((p % 1) + 1) % 1;
// Circular distance between two progress values, in progress units.
const progDist = (a, b) => { const d = Math.abs(wrap01(a) - wrap01(b)); return Math.min(d, 1 - d); };

function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  const s = String(seed ?? 'web-ac');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// mulberry32 — small deterministic RNG so a track always looks the same.
function makeRng(seed) {
  let a = hashSeed(seed) || 1;
  const rng = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (lo, hi) => lo + rng() * (hi - lo);
  rng.int = (lo, hi) => Math.floor(rng.range(lo, hi + 1));
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];
  rng.sign = () => (rng() < 0.5 ? -1 : 1);
  rng.gauss = () => (rng() + rng() + rng()) / 1.5 - 1; // roughly gaussian in [-1,1]
  return rng;
}

function qualityScale(q) {
  if (typeof q === 'number') return q > 1.5 ? clamp(q / 3, 0.25, 1.5) : clamp(q, 0.2, 1.5);
  switch (String(q ?? 'high').toLowerCase()) {
    // Perf: scenery was 722k tris/885 meshes at low, 1.7M at high —
    // the frame killer. Tiers now actually scale density down.
    // Round2 T10-A4 claim (low-tier density constant only): 0.12 -> 0.16.
    // Low read sparse (Monza Grande shot); measured node probe excl. grass:
    // Monza low 105,160 -> 113,084 tris (+7.5%), still 46% under medium, and
    // qScale<0.5 low-detail GEO / no-shadow thresholds are untouched.
    case 'low': case 'potato': return 0.16;
    case 'medium': case 'med': return 0.35;
    case 'ultra': case 'max': return 1.0;
    default: return 0.7; // high
  }
}

function toColor(v, fallback) {
  if (v == null) return new THREE.Color(fallback);
  try { return new THREE.Color(v); } catch { return new THREE.Color(fallback); }
}

// +1 = right of travel (default), -1 = left; accepts numeric or 'left'/'right'
// spellings used across src/data/tracks.js (same rule as track.js).
function pitSideOf(trackDef = {}) {
  const raw = trackDef?.pitSide;
  return (Number(raw) < 0 || String(raw ?? '').trim().toLowerCase() === 'left') ? -1 : 1;
}

/* ------------------------------------------------- foliage translucency */
// Cheap backlit/wrap SSS for foliage (canopies, bushes, hedges, tufts).
// Injected after <lights_fragment_end> in MeshStandardMaterial: directional
// light direction is view-space in three r188 and the scatter term uses the
// existing diffuseColor (already tinted by per-instance colour), the light
// colour and geometryViewDir / geometryNormal from <lights_fragment_begin>.
const FOLIAGE_MARK = 'webacFoliageScatter';
const FOLIAGE_LIGHTS_ANCHOR = '#include <lights_fragment_end>';
const FOLIAGE_OUTGOING_ANCHOR = 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';
const FOLIAGE_PROGRAM_KEY = 'webac-foliage-sss-v1';
const FOLIAGE_SCATTER_GLSL = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
	vec3 webacFoliageScatter = vec3( 0.0 );
	{
		vec3 webacFoliageLightDir = normalize( directionalLights[ 0 ].direction );
		// Light from behind the leaf seen through it (view ray vs. light dir).
		float webacFoliageTrans = pow( saturate( dot( - geometryViewDir, webacFoliageLightDir ) ), 2.5 ) * 0.45;
		// Subtle rim on silhouettes so canopy edges catch the sun.
		float webacFoliageRim = pow( saturate( 1.0 - dot( geometryNormal, geometryViewDir ) ), 3.0 ) * 0.12;
		webacFoliageScatter = diffuseColor.rgb * directionalLights[ 0 ].color * ( webacFoliageTrans + webacFoliageRim );
	}
#endif
`;

// Install the foliage shader patch on a MeshStandardMaterial. Idempotent;
// leaves the material untouched if the anchors are not where we expect them.
function applyFoliageScatter(material) {
  if (!material || material.userData?.webacFoliageScatter) return material;
  material.onBeforeCompile = (shader) => {
    if (!shader || typeof shader.fragmentShader !== 'string') return;
    const src = shader.fragmentShader;
    if (src.indexOf(FOLIAGE_MARK) >= 0) return; // never inject twice
    if (src.indexOf(FOLIAGE_LIGHTS_ANCHOR) < 0 || src.indexOf(FOLIAGE_OUTGOING_ANCHOR) < 0) return;
    shader.fragmentShader = src
      .replace(FOLIAGE_LIGHTS_ANCHOR, `${FOLIAGE_LIGHTS_ANCHOR}\n${FOLIAGE_SCATTER_GLSL}`)
      .replace(FOLIAGE_OUTGOING_ANCHOR,
        `${FOLIAGE_OUTGOING_ANCHOR}\n\t#if NUM_DIR_LIGHTS > 0\n\t\toutgoingLight += webacFoliageScatter;\n\t#endif`);
  };
  material.customProgramCacheKey = () => FOLIAGE_PROGRAM_KEY;
  if (material.userData) material.userData.webacFoliageScatter = true;
  return material;
}

/* ------------------------------------------------------------------ theme */

const THEMES = {
  parkland: {
    canopy: [0x3e7d33, 0x4c9140, 0x5da24a, 0x2f6b2e], pine: 0x2c5f34, trunk: 0x6b4a2f,
    hill: [0x5d8a4c, 0x6d9a55, 0x527a44], mountain: 0x7d8b7a, rock: 0x8a8578,
    house: [0xf2e8d5, 0xe8dcc4, 0xdfe6ea, 0xf5efe2], roof: [0x9c4a38, 0x5b6570, 0x7a4a34, 0x44586b],
    bush: 0x477f3a, tuft: 0x5c9a45, accent: 0xd63a2f, sand: 0xd9c69a, pineShare: 0.3, treeMul: 1,
  },
  forest: {
    canopy: [0x27512e, 0x2f6136, 0x3a7340, 0x1f4527], pine: 0x1e4a2a, trunk: 0x54402c,
    hill: [0x3c6340, 0x466f47, 0x33573a], mountain: 0x66766a, rock: 0x7a766c,
    house: [0xd8c6a8, 0xc9b28c, 0xe2d4b8], roof: [0x5b4632, 0x4a3a2c, 0x6b4a34],
    bush: 0x356b38, tuft: 0x477f42, accent: 0xe07b2a, sand: 0xc9b891, pineShare: 0.75, treeMul: 1.25,
  },
  desert: {
    canopy: [0x7a8a4a, 0x8a9a55, 0x6d7f42, 0x97a860], pine: 0x5d7040, trunk: 0x8a6b48,
    hill: [0xc2a06b, 0xb08d58, 0xcdb07c], mountain: 0xa67c52, rock: 0xa08a6d,
    house: [0xf5ead2, 0xeeddc0, 0xe6d3ae], roof: [0xb06a44, 0x9c5a38, 0xc07a4e],
    bush: 0x7d8f52, tuft: 0xa8a05e, accent: 0xe08a2a, sand: 0xe0c896, pineShare: 0.1, treeMul: 0.4,
  },
  alpine: {
    canopy: [0x2a5a38, 0x356b42, 0x407a4c, 0x224e30], pine: 0x1f4d30, trunk: 0x5d4630,
    hill: [0x5a7d55, 0x688a5e, 0x4d6f4c], mountain: 0x8b95a0, rock: 0x8d9299,
    house: [0xe8dcc8, 0xdccbb0, 0xf0e6d4], roof: [0x6b4a34, 0x54402e, 0x7a5540],
    bush: 0x3d7045, tuft: 0x5d9455, accent: 0x2a6bd6, sand: 0xd9c69a, pineShare: 0.8, treeMul: 1.1,
  },
  coastal: {
    canopy: [0x3f8a4a, 0x52a055, 0x67b05e, 0x357a42], pine: 0x2c6b42, trunk: 0x7a5a3d,
    hill: [0x6d9a5e, 0x7da86a, 0x5f8a52], mountain: 0x85958a, rock: 0x99958a,
    house: [0xffffff, 0xf2f0e8, 0xdfeaf2, 0xf7e8d8], roof: [0x2a6b9c, 0xb04a38, 0x3d7ab0, 0x8a4a3a],
    bush: 0x4d8f4d, tuft: 0x6daa52, accent: 0x1a8ab0, sand: 0xe8d8ae, pineShare: 0.15, treeMul: 0.85,
  },
  urban: {
    canopy: [0x477f3a, 0x559248, 0x3d7034, 0x63a04e], pine: 0x2f6038, trunk: 0x63503c,
    hill: [0x66855a, 0x728f62, 0x5a7850], mountain: 0x7d8b7a, rock: 0x8a8578,
    house: [0xe6e0d4, 0xd8dce2, 0xece2d2, 0xd2d8de], roof: [0x5b6570, 0x4a525c, 0x6b5a4a],
    bush: 0x4d8442, tuft: 0x63a04e, accent: 0xd63a2f, sand: 0xd9c69a, pineShare: 0.2, treeMul: 0.7,
  },
};

/* Per-circuit dressing profiles. Corner-anchored items match
   trackDef.corners[].name by substring; labels stay fictional. */
const PROFILES = {
  monza: {
    // Walled royal park (recon monza-deep): no houses/village, no blimp,
    // sparse hoardings, floodlight poles only around Ascari/Parabolica.
    treeMul: 1.3, pineShare: 0.16, treeH: 1.28, treeLat: [7, 82],
    hillH: 0.26, mountains: 0, snow: false, houses: 0, pond: true,
    flood: 0.12, billboards: 0.5, adBoards: 0.55, marshalM: 480, ground: 0.9,
    blimp: false,
    pitLen: 152, mainStand: 94, crowdAccent: 0.45, avenues: true, banking: true,
    // Ordered by visual importance: quality tiers keep only the head of
    // this list (medium/default qScale 0.35 keeps 2, high keeps 3), so
    // Parabolica + Lesmo 1 must come first or they never render.
    stands: [
      { match: 'parabolica', width: 66, rows: 9, label: 'WEB-AC  •  PARABOLIC CURVE' },
      // Lesmo stands (recon deep): 34 outside Lesmo 1, 10-bis INSIDE Lesmo 2.
      { match: 'lesmo 1', width: 48, rows: 8, label: 'WEB-AC  •  LESMO' },
      { match: 'rettifilo', width: 64, rows: 9, label: 'WEB-AC  •  FIRST CHICANE' },
      { match: 'ascari', width: 60, rows: 9, label: 'WEB-AC  •  ESSE COMPLEX' },
      { match: 'lesmo 2', width: 40, rows: 7, label: 'WEB-AC  •  LESMO INTERNO', inside: true },
      { match: 'roggia', width: 52, rows: 8, label: 'WEB-AC  •  CANAL CHICANE' },
    ],
    // No spectator bank at Curva Grande (no bowl there, recon deep T3);
    // grass bank only at Lesmo 1.
    banks: [{ match: 'lesmo 1', width: 46 }],
    bridges: [{ match: 'roggia', backM: 70, label: 'WEB-AC' }, { atStart: 0.028, label: 'GRAND PRIX' }],
  },
  spa: {
    // Ardennes forest walls, villages hidden, stands only at the pit complex
    // + Raidillon/Les Combes/Pouhon/Bus Stop clusters (recon spa-corners-deep).
    treeMul: 1.55, pineShare: 0.74, treeH: 1.38, treeLat: [8, 60],
    hillH: 1.2, mountains: 0, snow: false, houses: 0.05, pond: false,
    flood: 0.15, billboards: 0.55, adBoards: 0.6, marshalM: 520, ground: 0.8,
    pitLen: 134, mainStand: 72, crowdAccent: 0.18, forestWall: true, mist: true, stream: true,
    blimp: false,
    stands: [
      { match: 'la source', width: 54, rows: 9, label: 'WEB-AC  •  HAIRPIN' },
      { match: 'eau rouge', width: 72, rows: 11, label: 'WEB-AC  •  RED WATER' },
      { match: 'les combes', width: 48, rows: 8, label: 'WEB-AC  •  THE VALLEYS' },
      { match: 'pouhon', width: 44, rows: 7, label: 'WEB-AC  •  DOUBLE LEFT' },
      { match: 'bus stop', width: 48, rows: 8, label: 'WEB-AC  •  FINAL CHICANE' },
    ],
    banks: [
      { match: 'les combes', width: 48 },
      { match: 'pouhon', width: 52 }, { match: 'blanchimont', width: 46 },
    ],
    bridges: [], // bridge inventory unverified in recon; none invented
  },
  brands: {
    // Compact Kent woodland club circuit: small stands + grass spectator
    // banks (Southbank/Hailwood), no village/blimp/floodlight farm (recon
    // remaining-tracks-scenery-deep §4, gap-shipped-circuits §1c).
    treeMul: 0.95, pineShare: 0.12, treeH: 0.92, treeLat: [7, 54],
    hillH: 0.45, mountains: 0, snow: false, houses: 0.05, pond: false,
    flood: 0.1, billboards: 0.4, adBoards: 0.6, marshalM: 380, ground: 1.15,
    pitLen: 86, mainStand: 44, crowdAccent: 0.12, blimp: false,
    clubPit: true, // low 1-2 storey garages + compact race-control tower
    stands: [{ match: 'paddock', width: 44, rows: 7, label: 'WEB-AC  •  CLUB CIRCUIT' }],
    banks: [
      { match: 'druids', width: 42 }, { match: 'graham hill', width: 40 },
      { match: 'clearways', width: 46 }, { match: 'surtees', width: 38 },
    ],
    bridges: [],
  },
};
function profileFor(trackDef, themeName) {
  const id = String(trackDef.id ?? '').toLowerCase();
  if (id.includes('monza')) return { key: 'monza', ...PROFILES.monza };
  if (id.includes('spa')) return { key: 'spa', ...PROFILES.spa };
  if (id.includes('brands')) return { key: 'brands', ...PROFILES.brands };
  // Unknown circuit: dress by scenery theme alone.
  return {
    key: themeName, treeMul: 1, treeH: 1, treeLat: [6, 95], hillH: 1,
    mountains: themeName === 'alpine' ? 10 : 7, snow: true, houses: 1, pond: true,
    flood: 1, billboards: 1, adBoards: 1, marshalM: 500, ground: 1,
    pitLen: 118, mainStand: 78, crowdAccent: 0, stands: null, banks: [], bridges: [],
  };
}

// Fictional sponsors only — no real logos anywhere.
const BRANDS = [
  { name: 'WEB-AC', sub: 'GRAND PRIX', bg: '#14181f', fg: '#ffffff', accent: '#e63a2e' },
  { name: 'APEXA', sub: 'TYRES', bg: '#e63a2e', fg: '#ffffff', accent: '#14181f' },
  { name: 'NOVAFUEL', sub: 'RACE ENERGY', bg: '#0d3b8c', fg: '#ffffff', accent: '#39c2ff' },
  { name: 'VELOCE', sub: 'MOTORSPORT', bg: '#f2f2f0', fg: '#14181f', accent: '#e63a2e' },
  { name: 'ORBITAL', sub: 'SATELLITE NET', bg: '#1c1440', fg: '#ffffff', accent: '#8a6bff' },
  { name: 'PULSE', sub: 'ENERGY DRINK', bg: '#0a7a4a', fg: '#ffffff', accent: '#c8ff3d' },
  { name: 'KITE', sub: 'AERODYNAMICS', bg: '#ff8a1a', fg: '#1a1206', accent: '#ffffff' },
  { name: 'ONYX', sub: 'WATCHES', bg: '#101014', fg: '#f0e6d2', accent: '#c8a24a' },
  { name: 'SOLARIS', sub: 'SOLAR POWER', bg: '#f7c81a', fg: '#201804', accent: '#e63a2e' },
  { name: 'HYDRA', sub: 'COOLING SYSTEMS', bg: '#0a5a7a', fg: '#ffffff', accent: '#5ee0ff' },
];
const TEAM_NAMES = ['APEXA', 'NOVA', 'VELOCE', 'ORBIT', 'PULSE', 'KITE', 'ONYX', 'SOLAR'];
const TEAM_COLORS = ['#e63a2e', '#0d3b8c', '#f2f2f0', '#5a3dc8', '#0a7a4a', '#ff8a1a', '#22222a', '#f7c81a'];
const CROWD_COLORS = [0xe63a2e, 0x2a6bd6, 0xf7c81a, 0xf2f2f0, 0x2aa84a, 0xff8a1a, 0x8a4ac8,
  0x1a1a20, 0xff6b9c, 0x39c2d6, 0xd8d8d8, 0x7a4a2a];
const SKIN_TONES = [0xf2c9a0, 0xe0aa7e, 0xc68642, 0x8d5524, 0xffdbac, 0xa0663a];

/* ------------------------------------------------------- canvas textures */

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c;
}
function canvasTexture(canvas) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Bold sponsor board: brand name, sub-line, accent stripe + corner motif.
function brandTexture(brand, w = 512, h = 160) {
  const c = makeCanvas(w, h); if (!c) return null;
  const g = c.getContext('2d');
  g.fillStyle = brand.bg; g.fillRect(0, 0, w, h);
  g.fillStyle = brand.accent;
  g.fillRect(0, h - h * 0.14, w, h * 0.14);                       // bottom stripe
  g.beginPath();                                                   // corner wedge
  g.moveTo(w, 0); g.lineTo(w - w * 0.22, 0); g.lineTo(w, h * 0.72); g.closePath(); g.fill();
  g.fillStyle = brand.fg;
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(h * 0.44)}px Arial, Helvetica, sans-serif`;
  g.fillText(brand.name, w * 0.05, h * 0.4);
  g.globalAlpha = 0.85;
  g.font = `700 ${Math.round(h * 0.17)}px Arial, Helvetica, sans-serif`;
  g.fillText(brand.sub, w * 0.055, h * 0.72);
  g.globalAlpha = 1;
  return canvasTexture(c);
}

// Long fascia banner, e.g. "WEB-AC  •  GRAND PRIX  •  WEB-AC".
function bannerTexture(text, bg, fg, accent) {
  const c = makeCanvas(1024, 96); if (!c) return null;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 96);
  g.fillStyle = accent; g.fillRect(0, 84, 1024, 12); g.fillRect(0, 0, 1024, 6);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 54px Arial, Helvetica, sans-serif';
  g.fillText(text, 512, 48);
  return canvasTexture(c);
}

// Pit garage front: shutter doors, bay numbers, team colour stripes.
function garageTexture(rng) {
  const c = makeCanvas(1024, 160); if (!c) return null;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3f46'; g.fillRect(0, 0, 1024, 160);
  const bays = TEAM_NAMES.length, bw = 1024 / bays;
  for (let i = 0; i < bays; i++) {
    const x = i * bw;
    g.fillStyle = TEAM_COLORS[i]; g.fillRect(x + 4, 6, bw - 8, 30);          // team stripe
    g.fillStyle = TEAM_COLORS[i] === '#f2f2f0' || TEAM_COLORS[i] === '#f7c81a' ? '#14181f' : '#ffffff';
    g.font = '900 22px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(TEAM_NAMES[i], x + bw / 2, 22);
    g.fillStyle = '#22262c'; g.fillRect(x + 8, 44, bw - 16, 108);            // shutter door
    g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 2;
    for (let y = 56; y < 150; y += 12) { g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + bw - 8, y); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = '900 30px Arial, sans-serif';
    g.fillText(String(i + 1), x + bw / 2, 96);
    void rng;
  }
  return canvasTexture(c);
}

// Window strip for pit building / houses / blocks (some panes lit).
function windowTexture(rng, cols, rows, litShare = 0.25, bg = '#232a33') {
  const c = makeCanvas(512, 128); if (!c) return null;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  const cw = 512 / cols, ch = 128 / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    g.fillStyle = rng() < litShare ? '#ffd98a' : (rng() < 0.5 ? '#3d5a74' : '#2e4256');
    g.fillRect(x * cw + 3, y * ch + 3, cw - 6, ch - 6);
  }
  return canvasTexture(c);
}

// Timing tower board: fictional running order.
function timingTexture(rng) {
  const c = makeCanvas(256, 384); if (!c) return null;
  const g = c.getContext('2d');
  g.fillStyle = '#101318'; g.fillRect(0, 0, 256, 384);
  g.fillStyle = '#e63a2e'; g.fillRect(0, 0, 256, 52);
  g.fillStyle = '#fff'; g.font = '900 30px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('WEB-AC', 128, 28);
  g.textAlign = 'left'; g.font = '700 24px Arial, sans-serif';
  const names = ['KOVAC', 'REYES', 'TANAKA', 'MOREAU', 'LINDQVIST', 'OKAFOR', 'PETROV', 'HAYASHI'];
  names.forEach((n, i) => {
    const y = 84 + i * 37;
    g.fillStyle = TEAM_COLORS[i]; g.fillRect(12, y - 13, 10, 26);
    g.fillStyle = '#f2f2f2'; g.fillText(`${i + 1}  ${n}`, 34, y);
    g.fillStyle = '#9fb4c8'; g.textAlign = 'right';
    g.fillText(i === 0 ? 'LAP 24' : `+${(rng() * 18 + i).toFixed(1)}`, 244, y);
    g.textAlign = 'left';
  });
  return canvasTexture(c);
}

/* ------------------------------------------------------------ track frame */

// Extract {x,y,z} from whatever pointAt() returns (Vector3, {x,z},
// {position}, {point}, [x,z], ...).
function extractPoint(v) {
  if (!v) return null;
  if (Array.isArray(v)) return { x: v[0] ?? 0, y: v.length > 2 ? (v[1] ?? 0) : 0, z: v.length > 2 ? (v[2] ?? 0) : (v[1] ?? 0) };
  const p = (typeof v.x === 'number') ? v : (v.position || v.point || v.pos || v);
  if (typeof p.x !== 'number' || typeof p.z !== 'number') return null;
  return { x: p.x, y: typeof p.y === 'number' ? p.y : 0, z: p.z };
}

// Build the placement context: centreline sampling, frames, clearance tests,
// theme palette, shared geometries/materials and obstacle registry.
function makeContext(trackDef = {}, trackObj = {}, opts = {}) {
  const rng = makeRng(opts.seed ?? trackDef.seed ?? trackDef.id ?? trackDef.name ?? 'web-ac');
  const qScale = qualityScale(opts.quality ?? trackDef.quality);
  const shadows = qScale > 0.4;

  // --- theme: trackDef.scenery may be a string or {theme, colors:{...}} ---
  const sceneryDef = trackDef.scenery ?? {};
  const themeName = String(
    (typeof sceneryDef === 'string' ? sceneryDef : (sceneryDef.theme ?? sceneryDef.type ?? trackDef.theme ?? 'parkland'))
  ).toLowerCase();
  const base = THEMES[themeName] || THEMES.parkland;
  const profile = profileFor(trackDef, themeName);
  const namedCorners = Array.isArray(trackDef.corners)
    ? trackDef.corners.filter((c) => c && typeof c.progress === 'number')
    : [];
  const overrides = (typeof sceneryDef === 'object' && (sceneryDef.colors || sceneryDef.colours || sceneryDef.palette)) || {};
  const theme = { ...base };
  const pickCol = (...keys) => { for (const k of keys) if (overrides[k] != null) return overrides[k]; return null; };
  const canopyOv = pickCol('canopy', 'tree', 'trees', 'foliage', 'leaf');
  if (canopyOv != null) theme.canopy = (Array.isArray(canopyOv) ? canopyOv : [canopyOv]).map((c) => toColor(c, base.canopy[0]).getHex());
  const hillOv = pickCol('hill', 'hills');
  if (hillOv != null) theme.hill = (Array.isArray(hillOv) ? hillOv : [hillOv]).map((c) => toColor(c, base.hill[0]).getHex());
  for (const [key, aliases] of [['trunk', ['trunk']], ['pine', ['pine']], ['mountain', ['mountain', 'mountains']],
    ['rock', ['rock', 'rocks']], ['bush', ['bush', 'hedge']], ['accent', ['accent', 'banner', 'primary']],
    ['sand', ['sand', 'gravel']]]) {
    const v = pickCol(...aliases);
    if (v != null) theme[key] = toColor(v, base[key]).getHex();
  }
  const roofOv = pickCol('roof', 'roofs');
  if (roofOv != null) theme.roof = (Array.isArray(roofOv) ? roofOv : [roofOv]).map((c) => toColor(c, base.roof[0]).getHex());
  const houseOv = pickCol('house', 'houses', 'building', 'buildings');
  if (houseOv != null) theme.house = (Array.isArray(houseOv) ? houseOv : [houseOv]).map((c) => toColor(c, base.house[0]).getHex());

  // --- centreline access ---
  let pointAt = null;
  if (trackObj && typeof trackObj.pointAt === 'function') pointAt = (p) => extractPoint(trackObj.pointAt(wrap01(p)));
  else if (typeof trackDef.pointAt === 'function') pointAt = (p) => extractPoint(trackDef.pointAt(wrap01(p)));
  else if (Array.isArray(trackDef.controlPoints) && trackDef.controlPoints.length >= 3) {
    const pts = trackDef.controlPoints.map((c) => new THREE.Vector3(c[0], 0, c[1]));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    pointAt = (p) => { const v = curve.getPointAt(wrap01(p)); return { x: v.x, y: v.y, z: v.z }; };
  } else if (Array.isArray(trackObj?.racingLine) && trackObj.racingLine.length >= 8) {
    const line = trackObj.racingLine;
    pointAt = (p) => {
      const f = wrap01(p) * line.length, i = Math.floor(f) % line.length, j = (i + 1) % line.length, t = f - Math.floor(f);
      return { x: lerp(line[i].x, line[j].x, t), y: 0, z: lerp(line[i].z, line[j].z, t) };
    };
  }
  if (!pointAt) { // last resort: a plain oval so scenery still renders
    pointAt = (p) => { const a = wrap01(p) * Math.PI * 2; return { x: Math.cos(a) * 420, y: 0, z: Math.sin(a) * 300 }; };
  }

  const width = trackObj?.width ?? trackDef.width ?? 12;
  const barrierRaw = trackObj?.barrierLateral ?? trackDef.barrierLateral ?? (width / 2 + 7);
  const barrierAt = typeof barrierRaw === 'function'
    ? (p) => { const v = barrierRaw(wrap01(p)); return typeof v === 'number' && v > 0 ? v : width / 2 + 7; }
    : () => barrierRaw;
  const barrier = barrierAt(0);
  const startProgress = wrap01(trackObj?.startProgress ?? trackDef.startProgress ?? 0);
  const pitSide = pitSideOf(trackDef);

  // Sampled centreline: length, centroid, bbox, segment-distance clearance.
  const N = 320, centre = [];
  for (let i = 0; i < N; i++) centre.push(pointAt(i / N));
  let length = 0, cx = 0, cz = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < N; i++) {
    const a = centre[i], b = centre[(i + 1) % N];
    length += Math.hypot(b.x - a.x, b.z - a.z);
    cx += a.x; cz += a.z;
    minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x);
    minZ = Math.min(minZ, a.z); maxZ = Math.max(maxZ, a.z);
  }
  cx /= N; cz /= N;
  const bboxRadius = Math.max(maxX - minX, maxZ - minZ) / 2;
  if (!(length > 50)) length = 3000;

  // Exact distance to the nearest centreline segment (fallback clearance).
  function centreDist(x, z) {
    let best = Infinity;
    for (let i = 0; i < N; i++) {
      const a = centre[i], b = centre[(i + 1) % N];
      const abx = b.x - a.x, abz = b.z - a.z;
      const t = clamp(((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1), 0, 1);
      const dx = x - (a.x + abx * t), dz = z - (a.z + abz * t);
      const d2 = dx * dx + dz * dz;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  }

  const sampleSurface = (trackObj && typeof trackObj.sampleSurface === 'function')
    ? trackObj.sampleSurface.bind(trackObj) : null;

  const obstacles = []; // {x,z,r} circles structures occupy; scatter avoids them
  // Is (x,z) safely off-track? Random scatter must clear barrier + 4.
  function isClear(x, z, extra = 4) {
    for (const o of obstacles) {
      const dx = x - o.x, dz = z - o.z;
      if (dx * dx + dz * dz < o.r * o.r) return false;
    }
    if (sampleSurface) {
      try {
        const s = sampleSurface(x, z);
        if (s && typeof s.lateral === 'number' && Number.isFinite(s.lateral)) {
          const b = typeof s.progress === 'number' ? barrierAt(s.progress) : barrier;
          return Math.abs(s.lateral) > b + extra;
        }
      } catch { /* fall through to geometric test */ }
    }
    return centreDist(x, z) > barrier + extra;
  }

  // Frame at a progress value: position, tangent, left normal, yaw helpers.
  // Local convention for structures: +X along track, +Z = outward (side +1).
  function frameAt(progress) {
    const p = wrap01(progress);
    const pos = pointAt(p);
    const e = 1.5 / length; // ~1.5 m either side
    const a = pointAt(p - e), b = pointAt(p + e);
    let tx = b.x - a.x, tz = b.z - a.z;
    const m = Math.hypot(tx, tz) || 1; tx /= m; tz /= m;
    return {
      progress: p, x: pos.x, y: pos.y || 0, z: pos.z, tx, tz,
      nx: -tz, nz: tx,                       // left-hand normal
      yawAlong: Math.atan2(-tz, tx),         // local +X -> tangent, +Z -> normal
      heading: Math.atan2(tx, tz),           // local +Z -> tangent
      barrier: barrierAt(p),
    };
  }
  // World position at (progress, side, lateral metres from centreline).
  function place(progress, side, lateral) {
    const f = frameAt(progress);
    return { ...f, x: f.x + f.nx * side * lateral, z: f.z + f.nz * side * lateral, side, lateral };
  }

  // Corners: local maxima of heading change, strongest first.
  function findCorners(maxCount = 8) {
    const M = 240, heads = [];
    for (let i = 0; i < M; i++) { const f = frameAt(i / M); heads.push(Math.atan2(f.tx, f.tz)); }
    const curve = [];
    const win = 4; // ~ (4/240) of lap either side
    for (let i = 0; i < M; i++) {
      let d = heads[(i + win) % M] - heads[(i - win + M) % M];
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      curve.push(Math.abs(d));
    }
    const order = curve.map((c, i) => [c, i]).sort((a, b) => b[0] - a[0]);
    const picked = [];
    for (const [c, i] of order) {
      if (c < 0.12) break; // not really a corner
      const p = i / M;
      if (picked.some((q) => progDist(q.progress, p) < 0.045)) continue;
      // Outside of the corner = away from the chord midpoint.
      const f = frameAt(p), before = pointAt(p - 0.012), after = pointAt(p + 0.012);
      const ox = f.x - (before.x + after.x) / 2, oz = f.z - (before.z + after.z) / 2;
      const outside = (ox * f.nx + oz * f.nz) >= 0 ? 1 : -1;
      picked.push({ progress: p, strength: c, outside });
      if (picked.length >= maxCount) break;
    }
    return picked;
  }

  /* ---------------- shared geometry / materials / instancing ---------------- */
  const disposables = new Set();
  const track = (o) => { if (o) disposables.add(o); return o; };
  const GEO = {
    box: track(new THREE.BoxGeometry(1, 1, 1)),
    cyl: track(new THREE.CylinderGeometry(0.5, 0.5, 1, 10)),
    cyl6: track(new THREE.CylinderGeometry(0.5, 0.62, 1, 6)),
    cone: track(new THREE.ConeGeometry(0.5, 1, qScale < 0.5 ? 7 : 9)),
    cone4: track(new THREE.ConeGeometry(0.72, 1, 4)),
    sphere: track(qScale < 0.5
      ? new THREE.SphereGeometry(0.5, 7, 5)
      : new THREE.SphereGeometry(0.5, 10, 8)),
    blob: track(new THREE.IcosahedronGeometry(0.55, qScale < 0.5 ? 0 : 1)),
    rock: track(new THREE.DodecahedronGeometry(0.55, 0)),
    tyre: track(new THREE.TorusGeometry(0.34, 0.17, qScale < 0.5 ? 5 : 7, qScale < 0.5 ? 10 : 14)),
    plane: track(new THREE.PlaneGeometry(1, 1)),
    disc: track(new THREE.CircleGeometry(0.5, qScale < 0.5 ? 16 : 28)),
  };
  const matCache = new Map();
  // o.foliage marks leaf/foliage materials (canopies, bushes, hedges, tufts):
  // they get the backlit SSS term via onBeforeCompile. The flag only extends
  // the cache key when set, so non-foliage keys stay exactly as before.
  function mat(color, o = {}) {
    const key = `${color}|${o.rough ?? 0.92}|${o.metal ?? 0}|${o.flat ? 1 : 0}|${o.emissive ?? ''}|${o.ei ?? 0}|${o.side ?? ''}|${o.map ? o.map.uuid : ''}|${o.opacity ?? 1}${o.foliage ? '|f' : ''}`;
    if (!matCache.has(key)) {
      const material = track(new THREE.MeshStandardMaterial({
        color: toColor(color, 0xffffff), roughness: o.rough ?? 0.92, metalness: o.metal ?? 0,
        flatShading: !!o.flat, map: o.map || null,
        emissive: o.emissive != null ? toColor(o.emissive, 0x000000) : 0x000000,
        emissiveIntensity: o.ei ?? 1, emissiveMap: o.emissiveMap || null,
        side: o.side ?? THREE.FrontSide,
        transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1,
        depthWrite: (o.opacity ?? 1) >= 1,
      }));
      if (o.foliage) applyFoliageScatter(material);
      matCache.set(key, material);
    }
    return matCache.get(key);
  }
  // One scaled unit-geometry mesh. y is the centre height.
  function mesh(parent, geo, material, x, y, z, sx, sy, sz, o = {}) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    if (o.ry) m.rotation.y = o.ry;
    if (o.rx) m.rotation.x = o.rx;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = !!o.cast && shadows;
    m.receiveShadow = !!o.receive && shadows;
    parent.add(m);
    return m;
  }
  const box = (parent, material, w, h, d, x, y, z, o) => mesh(parent, GEO.box, material, x, y, z, w, h, d, o);

  // InstancedMesh from transforms [{x,y,z,ry,rx,rz,sx,sy,sz,color}].
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  function instanced(parent, geo, material, items, o = {}) {
    if (!items.length) return null;
    const im = new THREE.InstancedMesh(geo, material, items.length);
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      dummy.scale.set(it.sx ?? 1, it.sy ?? it.sx ?? 1, it.sz ?? it.sx ?? 1);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      if (it.color != null) im.setColorAt(i, tmpColor.set(it.color));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = !!o.cast && shadows;
    im.receiveShadow = !!o.receive && shadows;
    // Perf: cull whole instanced sets when off-screen (bounds computed
    // from instance matrices; sets span the circuit but stands/crowd don't).
    try { im.computeBoundingSphere(); im.frustumCulled = true; }
    catch { im.frustumCulled = false; }
    track(im);
    parent.add(im);
    return im;
  }
  // Vary a base colour's lightness for per-instance tinting.
  function tint(base, amt = 0.14) {
    const c = toColor(base, 0xffffff);
    const f = 1 + rng.gauss() * amt;
    c.r = clamp(c.r * f, 0, 1); c.g = clamp(c.g * f, 0, 1); c.b = clamp(c.b * f, 0, 1);
    return c.getHex();
  }

  return {
    rng, qScale, shadows, theme, themeName, profile, namedCorners, width, barrier, startProgress, pitSide,
    length, centroid: { x: cx, z: cz }, bboxRadius, centre,
    frameAt, place, isClear, centreDist, findCorners, obstacles,
    GEO, mat, mesh, box, instanced, tint, disposables, track,
    count: (n) => Math.max(0, Math.round(n * qScale)),
  };
}

/* ------------------------------------------------------------- vegetation */

// Scatter candidate points beside the track. Bounded attempts; every point
// is validated off-track (sampleSurface |lateral| > barrier + 4) and clear
// of registered structure obstacles.
function scatterPoints(ctx, wanted, latLo, latHi, o = {}) {
  const { rng, place, isClear, barrier, startProgress } = ctx;
  const pts = [];
  const maxAttempts = wanted * 5 + 40;
  for (let attempt = 0; attempt < maxAttempts && pts.length < wanted; attempt++) {
    const progress = rng();
    if (o.avoidStart && progDist(progress, startProgress) < o.avoidStart) continue;
    const side = o.side ?? rng.sign();
    // Bias towards the track so the chase camera always has foreground.
    const lateral = barrier + latLo + Math.pow(rng(), o.bias ?? 1.5) * (latHi - latLo);
    const p = place(progress, side, lateral);
    if (!isClear(p.x, p.z, 4)) continue;
    pts.push({ ...p, progress, side, lateral });
  }
  return pts;
}

// Trees: trunk + three canopy variants (pine = stacked cones, broadleaf =
// twin blobs, round = single sphere), all instanced with per-tree tint.
// Exported standalone: scatterTrees(trackDef, trackObj, opts?) ->
// {group, dispose, count}; pass a THREE.Object3D as 3rd arg to parent it.
export function scatterTrees(trackDef, trackObj, optsOrParent = {}, maybeOpts = {}) {
  const parent = (optsOrParent && optsOrParent.isObject3D) ? optsOrParent : null;
  const opts = parent ? maybeOpts : optsOrParent;
  const ctx = opts._ctx || makeContext(trackDef, trackObj, opts);
  const group = new THREE.Group();
  group.name = 'scenery-trees';
  const n = buildTrees(ctx, group, opts.count);
  if (parent) parent.add(group);
  let disposed = false;
  return {
    group, count: n,
    dispose() {
      if (disposed) return; disposed = true;
      group.removeFromParent();
      if (!opts._ctx) for (const d of ctx.disposables) d.dispose?.();
    },
  };
}

function buildTrees(ctx, group, countOverride) {
  const { rng, theme, GEO, mat, instanced, tint, place, isClear } = ctx;
  const prof = ctx.profile;
  const wanted = countOverride ?? ctx.count(Math.round(680 * theme.treeMul * (prof.treeMul ?? 1)));
  if (wanted <= 0) return 0;

  // 55% scattered along the lap, 45% in woodland clusters for natural clumps.
  const [latLo, latHi] = prof.treeLat ?? [6, 95];
  const spots = scatterPoints(ctx, Math.round(wanted * 0.55), latLo, latHi, { bias: 1.6 });
  const clusters = scatterPoints(ctx, Math.max(4, Math.round(wanted / 55)), Math.max(14, latLo + 8), latHi, { bias: 1.2 });
  let guard = wanted * 4;
  while (spots.length < wanted && clusters.length && guard-- > 0) {
    const c = rng.pick(clusters);
    const x = c.x + rng.gauss() * 26, z = c.z + rng.gauss() * 26;
    if (!isClear(x, z, 4)) continue;
    spots.push({ x, y: c.y, z, progress: c.progress, side: c.side });
  }
  // Top up with plain scatter if clusters kept landing on the circuit.
  if (spots.length < wanted * 0.8) {
    spots.push(...scatterPoints(ctx, wanted - spots.length, latLo, latHi + 18, { bias: 1.3 }));
  }

  const trunks = [], pineLow = [], pineMid = [], pineTop = [], blobA = [], blobB = [], round = [];
  for (const s of spots) {
    const scale = rng.range(0.75, 1.5) * (prof.treeH ?? 1);
    const ry = rng() * Math.PI * 2;
    const trunkH = rng.range(1.6, 2.6) * scale;
    trunks.push({ x: s.x, y: s.y + trunkH / 2, z: s.z, ry, sx: 0.42 * scale, sy: trunkH, sz: 0.42 * scale, color: tint(theme.trunk, 0.18) });
    const roll = rng();
    const pineShare = prof.pineShare ?? theme.pineShare;
    if (roll < pineShare) {                       // pine: 3 stacked cones
      const base = trunkH * 0.55, h = rng.range(5.5, 8.5) * scale, r = rng.range(2.6, 3.6) * scale;
      const col = tint(theme.pine, 0.16);
      pineLow.push({ x: s.x, y: s.y + base + h * 0.22, z: s.z, ry, sx: r * 2, sy: h * 0.52, sz: r * 2, color: col });
      pineMid.push({ x: s.x, y: s.y + base + h * 0.52, z: s.z, ry: ry + 0.6, sx: r * 1.45, sy: h * 0.46, sz: r * 1.45, color: tint(theme.pine, 0.16) });
      pineTop.push({ x: s.x, y: s.y + base + h * 0.82, z: s.z, ry: ry + 1.2, sx: r * 0.85, sy: h * 0.42, sz: r * 0.85, color: tint(theme.pine, 0.12) });
    } else if (roll < pineShare + 0.55) {          // broadleaf: twin blobs
      const r = rng.range(2.2, 3.4) * scale, cy = s.y + trunkH + r * 0.72;
      const col = tint(rng.pick(theme.canopy), 0.15);
      blobA.push({ x: s.x, y: cy, z: s.z, ry, sx: r * 2, sy: r * 1.7, sz: r * 2, color: col });
      blobB.push({
        x: s.x + rng.gauss() * r * 0.55, y: cy + r * rng.range(0.35, 0.7), z: s.z + rng.gauss() * r * 0.55,
        ry: ry + 1, sx: r * 1.35, sy: r * 1.15, sz: r * 1.35, color: tint(rng.pick(theme.canopy), 0.15),
      });
    } else {                                             // round / park tree
      const r = rng.range(1.7, 2.6) * scale;
      round.push({ x: s.x, y: s.y + trunkH + r * 0.8, z: s.z, ry, sx: r * 2, sy: r * 1.85, sz: r * 2, color: tint(rng.pick(theme.canopy), 0.13) });
    }
    void place;
  }
  const white = 0xffffff;
  instanced(group, GEO.cyl6, mat(white, { flat: true }), trunks);
  const leaf = mat(white, { flat: true, foliage: true });
  instanced(group, GEO.cone, leaf, pineLow);
  instanced(group, GEO.cone, leaf, pineMid);
  instanced(group, GEO.cone, leaf, pineTop);
  instanced(group, GEO.blob, leaf, blobA);
  instanced(group, GEO.blob, leaf, blobB);
  instanced(group, GEO.sphere, leaf, round);
  return spots.length;
}

// Bushes/hedges, grass tufts, flower flecks and rocks — ground-level life
// for the chase camera, all instanced.
function buildGroundCover(ctx, group) {
  const { rng, theme, GEO, mat, instanced, tint } = ctx;
  const stats = {};

  const gMul = ctx.profile.ground ?? 1;
  const bushes = scatterPoints(ctx, ctx.count(340 * gMul), 5, 42, { bias: 1.8 }).map((p) => {
    const r = rng.range(0.7, 1.7);
    return { x: p.x, y: p.y + r * 0.42, z: p.z, ry: rng() * 6.28, sx: r * 2, sy: r * 1.05, sz: r * 2, color: tint(theme.bush, 0.2) };
  });
  const leaf = mat(0xffffff, { flat: true, foliage: true });
  instanced(group, GEO.blob, leaf, bushes);
  stats.bushes = bushes.length;

  // Hedge runs hugging the outside of the barrier on some straights.
  const hedges = [];
  const hedgeRuns = ctx.count(14);
  for (let i = 0; i < hedgeRuns; i++) {
    const start = rng(), side = rng.sign(), lenM = rng.range(24, 60);
    const steps = Math.floor(lenM / 2.6);
    for (let s = 0; s <= steps; s++) {
      const p = ctx.place(start + (s * 2.6) / ctx.length, side, ctx.barrier + 5.2);
      if (!ctx.isClear(p.x, p.z, 4)) continue;
      hedges.push({ x: p.x, y: p.y + 0.55, z: p.z, ry: p.yawAlong, sx: 2.9, sy: 1.15, sz: 1.5, color: tint(theme.bush, 0.12) });
    }
  }
  instanced(group, GEO.blob, leaf, hedges);
  stats.hedges = hedges.length;

  const tufts = scatterPoints(ctx, ctx.count(520 * gMul), 4.5, 30, { bias: 2 }).map((p) => {
    const s = rng.range(0.5, 1.15);
    return { x: p.x, y: p.y + s * 0.32, z: p.z, ry: rng() * 6.28, sx: s, sy: s * 0.75, sz: s, color: tint(theme.tuft, 0.22) };
  });
  instanced(group, GEO.cone, leaf, tufts);
  stats.tufts = tufts.length;

  // Flower patches: bright flecks clustered near the barrier.
  const flowers = [];
  const patches = scatterPoints(ctx, ctx.count(26), 5, 26, { bias: 1.6 });
  const flowerCols = [0xff5a7a, 0xffd23d, 0xffffff, 0xb07aff, 0xff8a3d];
  for (const c of patches) {
    const col = rng.pick(flowerCols), n = ctx.count(14) + 4;
    for (let i = 0; i < n; i++) {
      const x = c.x + rng.gauss() * 3.2, z = c.z + rng.gauss() * 3.2;
      if (!ctx.isClear(x, z, 4)) continue;
      flowers.push({ x, y: c.y + 0.22, z, sx: 0.34, sy: 0.3, sz: 0.34, color: tint(col, 0.1) });
    }
  }
  instanced(group, GEO.sphere, mat(0xffffff, { flat: true }), flowers);
  stats.flowers = flowers.length;

  const rocks = scatterPoints(ctx, ctx.count(170), 5, 70, { bias: 1.4 }).map((p) => {
    const s = rng.range(0.5, 2.6) * (rng() < 0.08 ? 2.2 : 1); // occasional boulder
    return {
      x: p.x, y: p.y + s * 0.22, z: p.z, ry: rng() * 6.28, rx: rng.gauss() * 0.35, rz: rng.gauss() * 0.35,
      sx: s * rng.range(0.8, 1.4), sy: s * rng.range(0.55, 0.9), sz: s, color: tint(theme.rock, 0.16),
    };
  });
  instanced(group, GEO.rock, mat(0xffffff, { flat: true, rough: 1 }), rocks);
  stats.rocks = rocks.length;
  return stats;
}

/* ------------------------------------------------------ houses and blocks */

function buildHouses(ctx, group) {
  const { rng, theme, GEO, mat, instanced, tint, isClear } = ctx;
  const bodies = [], roofs = [], chimneys = [], blocks = [];
  // Light wall backgrounds so per-instance house colours tint the walls.
  const winTex = ctx.track(windowTexture(rng, 6, 3, 0.18, '#e9e2d2'));
  const blockTex = ctx.track(windowTexture(rng, 10, 8, 0.3, '#dfe2e6'));

  // Village clusters well away from the circuit + a few lone farmhouses.
  const clusters = scatterPoints(ctx, ctx.themeName === 'urban' ? 5 : 4, 55, 165, { bias: 1 });
  const wanted = ctx.count((ctx.themeName === 'urban' ? 46 : 38) * (ctx.profile.houses ?? 1));
  let guard = wanted * 6;
  while (bodies.length + blocks.length < wanted && clusters.length && guard-- > 0) {
    const c = rng.pick(clusters);
    const x = c.x + rng.gauss() * 55, z = c.z + rng.gauss() * 55;
    if (!isClear(x, z, 12)) continue;
    const ry = rng() * Math.PI; // streets roughly aligned, jittered
    if (rng() < (ctx.themeName === 'urban' ? 0.4 : 0.14)) {   // apartment block
      const w = rng.range(16, 26), h = rng.range(15, 30), d = rng.range(12, 18);
      blocks.push({ x, y: c.y + h / 2, z, ry, sx: w, sy: h, sz: d, color: tint(rng.pick(theme.house), 0.08) });
      roofs.push({ x, y: c.y + h + 0.4, z, ry, sx: w * 1.02, sy: 0.8, sz: d * 1.02, color: tint(0x4a5058, 0.1), flat: true });
    } else {                                                  // house + pitched roof
      const w = rng.range(8, 14), h = rng.range(4.5, 8), d = rng.range(7, 11);
      bodies.push({ x, y: c.y + h / 2, z, ry, sx: w, sy: h, sz: d, color: tint(rng.pick(theme.house), 0.07) });
      const rh = rng.range(2.2, 3.8);
      roofs.push({ x, y: c.y + h + rh / 2 - 0.15, z, ry: ry + Math.PI / 4, sx: w * 1.02, sy: rh, sz: d * 1.02, color: tint(rng.pick(theme.roof), 0.1) });
      if (rng() < 0.6) chimneys.push({ x: x + rng.gauss() * w * 0.25, y: c.y + h + rh * 0.72, z: z + rng.gauss() * d * 0.25, ry, sx: 0.8, sy: 1.8, sz: 0.8, color: 0x9c6b58 });
    }
    ctx.obstacles.push({ x, z, r: 11 });
  }
  // Bodies carry a subtle window texture tinted per instance.
  instanced(group, GEO.box, mat(0xffffff, { map: winTex }), bodies, { cast: true });
  instanced(group, GEO.box, mat(0xffffff, { map: blockTex }), blocks, { cast: true });
  const pitched = roofs.filter((r) => !r.flat), flatRoofs = roofs.filter((r) => r.flat);
  instanced(group, GEO.cone4, mat(0xffffff, { flat: true }), pitched, { cast: true });
  instanced(group, GEO.box, mat(0xffffff), flatRoofs);
  instanced(group, GEO.box, mat(0xffffff), chimneys);
  return bodies.length + blocks.length;
}

/* --------------------------------------------------- hills and mountains */

function buildHorizon(ctx, group) {
  const { rng, theme, GEO, mat, mesh, instanced, tint, centroid, bboxRadius } = ctx;
  const R = Math.max(bboxRadius, 260);
  let hills = 0, mountains = 0;

  // Rolling hills ring.
  const hillCount = 18;
  for (let i = 0; i < hillCount; i++) {
    const a = (i / hillCount) * Math.PI * 2 + rng.gauss() * 0.14;
    const dist = R + rng.range(190, 420);
    const x = centroid.x + Math.cos(a) * dist, z = centroid.z + Math.sin(a) * dist;
    const r = rng.range(150, 300), h = rng.range(38, 105) * (ctx.themeName === 'desert' ? 0.7 : 1) * (ctx.profile.hillH ?? 1);
    mesh(group, GEO.cone, mat(rng.pick(theme.hill), { flat: true, rough: 1 }),
      x, h / 2 - 6, z, r * 2, h, r * rng.range(1.3, 2), { ry: rng() * 6.28 });
    hills++;
  }
  // Far mountains with snow caps (taller in alpine themes).
  const mtnCount = ctx.profile.mountains ?? (ctx.themeName === 'alpine' ? 10 : 7);
  for (let i = 0; i < mtnCount; i++) {
    const a = (i / mtnCount) * Math.PI * 2 + rng.range(0.1, 0.5);
    const dist = R + rng.range(520, 820);
    const x = centroid.x + Math.cos(a) * dist, z = centroid.z + Math.sin(a) * dist;
    const r = rng.range(240, 420);
    const h = rng.range(150, 280) * (ctx.themeName === 'alpine' ? 1.35 : 1);
    mesh(group, GEO.cone, mat(tint(theme.mountain, 0.1), { flat: true, rough: 1 }),
      x, h / 2 - 8, z, r * 2, h, r * 1.7, { ry: rng() * 6.28 });
    if (ctx.profile.snow) {
      const capH = h * 0.34;
      mesh(group, GEO.cone, mat(0xf4f8fc, { flat: true, rough: 0.85 }),
        x, h - capH / 2 - 8, z, r * 2 * 0.34, capH, r * 1.7 * 0.34, { ry: 0 });
    }
    mountains++;
  }
  // Distant tree-line silhouettes between circuit and hills.
  const line = [];
  const lineCount = ctx.count(260 * (ctx.profile.treeMul ?? 1));
  for (let i = 0; i < lineCount; i++) {
    const a = rng() * Math.PI * 2, dist = R + rng.range(80, 190);
    const x = centroid.x + Math.cos(a) * dist, z = centroid.z + Math.sin(a) * dist;
    if (ctx.centreDist(x, z) < ctx.barrier + 34) continue;
    const h = rng.range(9, 17) * (ctx.profile.treeH ?? 1);
    line.push({ x, y: h / 2 - 1, z, ry: rng() * 6.28, sx: h * 0.62, sy: h, sz: h * 0.62, color: tint(theme.pine, 0.18) });
  }
  instanced(group, GEO.cone, mat(0xffffff, { flat: true, foliage: true }), line);
  return { hills, mountains, treeline: line.length };
}

// A pond with a sandy rim, if a clear spot exists away from the circuit.
function buildPond(ctx, group) {
  if (ctx.themeName === 'desert' || ctx.profile.pond === false) return 0;
  const { rng, theme, GEO, mat, mesh } = ctx;
  const spots = scatterPoints(ctx, 6, 42, 95, { bias: 1 });
  for (const p of spots) {
    const r = rng.range(15, 27);
    if (!ctx.isClear(p.x, p.z, r * 0.75)) continue;
    mesh(group, GEO.disc, mat(theme.sand, { rough: 1 }), p.x, p.y + 0.04, p.z, r * 2.25, r * 1.8, 1, { rx: -Math.PI / 2, ry: rng() * 3 });
    mesh(group, GEO.disc, mat(0x2a6b9c, { rough: 0.12, metal: 0.25 }), p.x, p.y + 0.09, p.z, r * 2, r * 1.58, 1, { rx: -Math.PI / 2 });
    ctx.obstacles.push({ x: p.x, z: p.z, r: r * 1.05 });
    return 1;
  }
  return 0;
}

/* --------------------------------------------------------- grandstands */

// Local space: +X along track, +Z away from track, front faces -Z.
function buildGrandstand(ctx, { width = 72, rows = 10, label = 'WEB-AC  •  GRAND PRIX' } = {}) {
  const { rng, theme, GEO, mat, mesh, box, instanced, tint } = ctx;
  const g = new THREE.Group();
  const rowDepth = 1.15, rowH = 0.78;
  const depth = rows * rowDepth + 3, topY = 2.2 + rows * rowH;
  const concrete = mat(0xb8bcc2, { rough: 0.95 });
  const structure = mat(0x39404a, { rough: 0.7, metal: 0.35 });
  const accentMat = mat(theme.accent, { rough: 0.6 });

  box(g, concrete, width, 2.2, depth, 0, 1.1, depth / 2 - 1.5, { cast: true, receive: true }); // podium
  for (let r = 0; r < rows; r++) {                                                              // stepped rows
    const y = 2.2 + r * rowH, z = r * rowDepth;
    box(g, mat(r % 2 ? 0xc4c8ce : 0xaeb4bc), width, rowH + 0.5, rowDepth + 0.25, 0, y, z, { receive: true });
    box(g, r % 3 === 0 ? accentMat : mat(0x2a4a7a), width, 0.16, 0.3, 0, y + rowH / 2 + 0.28, z - rowDepth / 2 + 0.18); // seat strip
  }
  box(g, concrete, width, topY, 0.6, 0, topY / 2, depth - 1.8, { cast: true });                 // back wall
  for (const sx of [-1, 1]) {                                                                   // side walls + stairs towers
    box(g, concrete, 0.6, topY * 0.82, depth, sx * (width / 2), topY * 0.41, depth / 2 - 1.5, { cast: true });
    box(g, structure, 3.4, topY + 2.4, 3.4, sx * (width / 2 + 2.2), (topY + 2.4) / 2, depth - 3.4, { cast: true });
    box(g, accentMat, 3.8, 0.5, 3.8, sx * (width / 2 + 2.2), topY + 2.65, depth - 3.4);
  }
  // Cantilever roof on rear columns, tilted down towards the track.
  const roofY = topY + 4.6;
  for (let x = -width / 2 + 4; x <= width / 2 - 3; x += 9) {
    mesh(g, GEO.cyl, structure, x, roofY / 2, depth - 2.6, 0.55, roofY, 0.55, { cast: true });
  }
  box(g, mat(0xe8ecf0, { rough: 0.55, metal: 0.2 }), width + 5, 0.4, depth + 5, 0, roofY, depth / 2 - 2.6, { rx: 0.07, cast: true });
  box(g, accentMat, width + 5, 0.55, 0.4, 0, roofY - 0.1, -5.05, { rx: 0.07 });
  // Fascia banner hung from the roof edge + front-wall banner (fictional).
  const fasciaTex = ctx.track(bannerTexture(label, '#14181f', '#ffffff', '#e63a2e'));
  if (fasciaTex) {
    mesh(g, GEO.plane, mat(0xffffff, { map: fasciaTex }), 0, roofY - 1.15, -4.9, width * 0.92, 1.7, 1, { ry: Math.PI });
  }
  const frontTex = ctx.track(bannerTexture('WEB-AC  •  APEXA  •  NOVAFUEL  •  VELOCE', '#e63a2e', '#ffffff', '#14181f'));
  if (frontTex) {
    mesh(g, GEO.plane, mat(0xffffff, { map: frontTex }), 0, 1.15, -1.56, width * 0.96, 1.9, 1, { ry: Math.PI });
  }
  // Crowd: instanced bodies + heads, aisles left empty, occupancy by quality.
  const bodies = [], heads = [];
  const occupancy = 0.12 + ctx.qScale * 0.55; // perf: crowd was ~1600 at low
  for (let r = 0; r < rows; r++) {
    const y = 2.2 + r * rowH + rowH / 2 + 0.25, z = r * rowDepth + 0.18;
    for (let x = -width / 2 + 1; x < width / 2 - 1; x += 0.64) {
      if (Math.abs(((x + width / 2) % 9.6) - 4.8) < 0.55) continue;   // aisle
      if (rng() > occupancy) continue;
      const jx = x + rng.gauss() * 0.09;
      const shirt = rng() < (ctx.profile.crowdAccent ?? 0) ? theme.accent : rng.pick(CROWD_COLORS);
      bodies.push({ x: jx, y: y + 0.34, z, ry: rng.gauss() * 0.25, sx: 0.44, sy: 0.68, sz: 0.32, color: tint(shirt, 0.12) });
      heads.push({ x: jx, y: y + 0.86, z, sx: 0.34, sy: 0.38, sz: 0.34, color: tint(rng.pick(SKIN_TONES), 0.08) });
    }
  }
  instanced(g, GEO.box, mat(0xffffff), bodies);
  instanced(g, GEO.sphere, mat(0xffffff), heads);
  // Flags along the roofline.
  const flagCols = [theme.accent, 0x2a6bd6, 0xf7c81a, 0xf2f2f0, 0x2aa84a];
  for (let i = 0; i < 7; i++) {
    const x = -width / 2 + 5 + i * (width - 10) / 6;
    mesh(g, GEO.cyl, structure, x, roofY + 1.7, depth - 3, 0.09, 3.6, 0.09);
    mesh(g, GEO.plane, mat(flagCols[i % flagCols.length], { side: THREE.DoubleSide }),
      x + 0.85, roofY + 2.95, depth - 3, 1.7, 0.95, 1, { ry: rng.gauss() * 0.5, rz: rng.gauss() * 0.12 });
  }
  // Hospitality tents + food stalls behind the stand.
  for (let i = 0; i < 4; i++) {
    const x = -width / 2 + 9 + i * (width - 18) / 3, z = depth + rng.range(5, 9);
    box(g, mat(0xf2f0e8), 6, 2.6, 5, x, 1.3, z, { cast: true });
    mesh(g, GEO.cone4, mat(rng.pick([theme.accent, 0x2a6bd6, 0xf7c81a])), x, 4.1, z, 6.4, 3, 5.4, { ry: Math.PI / 4, cast: true });
  }
  g.userData = { width, depth, crowd: bodies.length };
  return g;
}

/* ----------------------------------------------------------- pit complex */

// Local space as grandstand: front (garages) faces -Z towards pit lane.
// club=true builds a lower 1-2 storey club pit / compact race-control tower
// with fewer pit-kit, canopy-column and paddock instances (no extra tris).
function buildPitBuilding(ctx, { length = 118, club = false } = {}) {
  const { rng, theme, GEO, mat, mesh, box, instanced, tint } = ctx;
  const g = new THREE.Group();
  g.name = club ? 'pitBuildingClub' : 'pitBuilding';
  const depth = club ? 12 : 17;
  const height = club ? 6.4 : 11.5;
  const walls = mat(0xdfe3e8, { rough: 0.85 });
  const dark = mat(0x2c323a, { rough: 0.65, metal: 0.3 });
  const accentMat = mat(theme.accent, { rough: 0.55 });

  box(g, walls, length, height, depth, 0, height / 2, depth / 2, { cast: true, receive: true });
  const roofT = club ? 0.5 : 0.7;
  box(g, dark, length + 3, roofT, depth + 3, 0, height + roofT / 2, depth / 2, { cast: true }); // roof slab
  box(g, accentMat, length + 3, 0.5, 0.5, 0, height - 0.4, -0.4);                              // accent line
  // Garage doors front + window strip above + signage.
  const garageTex = ctx.track(garageTexture(rng));
  const doorH = club ? 4.0 : 5.4;
  if (garageTex) mesh(g, GEO.plane, mat(0xffffff, { map: garageTex, rough: 0.7 }), 0, doorH / 2 + 0.05, -0.06, length * 0.97, doorH, 1, { ry: Math.PI });
  const winTex = ctx.track(club ? windowTexture(rng, 22, 1, 0.35) : windowTexture(rng, 36, 2, 0.35));
  if (winTex) {
    if (club) {
      mesh(g, GEO.plane, mat(0xffffff, { map: winTex, emissive: 0xffd98a, ei: 0.18, emissiveMap: winTex }),
        0, 5.15, -0.06, length * 0.68, 1.2, 1, { ry: Math.PI });
    } else {
      mesh(g, GEO.plane, mat(0xffffff, { map: winTex, emissive: 0xffd98a, ei: 0.18, emissiveMap: winTex }),
        0, 8.6, -0.06, length * 0.97, 3.4, 1, { ry: Math.PI });
    }
  }
  const signTex = ctx.track(bannerTexture(
    club ? 'WEB-AC  •  BRANDS HATCH  •  PIT LANE' : 'WEB-AC  •  PIT LANE  •  PADDOCK',
    '#14181f', '#ffffff', '#e63a2e'));
  if (signTex) {
    if (club) {
      mesh(g, GEO.plane, mat(0xffffff, { map: signTex }), 0, height + roofT / 2, -1.56, length * 0.52, 0.85, 1, { ry: Math.PI });
    } else {
      mesh(g, GEO.plane, mat(0xffffff, { map: signTex }), 0, height - 1.15, -0.08, length * 0.6, 1.5, 1, { ry: Math.PI });
    }
  }
  // Pit-wall canopy on slim columns over the working lane.
  const canopyY = club ? 4.35 : 6.1;
  const canopyDepth = club ? 5.2 : 6.5;
  const canopyZ = club ? -2.75 : -3.4;
  box(g, mat(0xe8ecf0, { rough: 0.5, metal: 0.25 }), length * (club ? 0.94 : 0.98), club ? 0.24 : 0.3,
    canopyDepth, 0, canopyY, canopyZ, { rx: club ? -0.035 : -0.05, cast: true });
  const colStep = club ? 14 : 11.5;
  const colR = club ? 0.26 : 0.32;
  const colZ = club ? canopyZ - canopyDepth / 2 + 0.45 : -6.2;
  const colEnd = length / 2 - (club ? 4 : 3);
  for (let x = -length / 2 + (club ? 5 : 4); x <= colEnd; x += colStep) {
    mesh(g, GEO.cyl, dark, x, canopyY / 2, colZ, colR, canopyY, colR, { cast: true });
  }
  // Team kit in the pit boxes: tyre stacks, crates, pit boards.
  const bays = club ? 4 : TEAM_NAMES.length;
  const kitTyres = [], crates = [];
  for (let i = 0; i < bays; i++) {
    const teamIdx = club ? i * 2 : i;
    const teamColor = new THREE.Color(TEAM_COLORS[teamIdx]).getHex();
    const x = -length / 2 + (i + 0.5) * (length / bays);
    // Two-tyre stacks keep the paddock kit lean on every tier (the previous
    // third torus per bay cost ~800 tris low/medium across the grid).
    for (let s = 0; s < 2; s++) {
      const ts = club ? 1.25 : 1.5;
      kitTyres.push({
        x: x - (club ? 3.2 : 4.6), y: 0.28 + s * 0.5, z: club ? -2.0 : -2.2,
        rx: Math.PI / 2, sx: ts, sy: ts, sz: ts, color: s === 1 ? 0xe63a2e : 0x1c1c20,
      });
    }
    crates.push({
      x: x + (club ? 3.0 : 4.4), y: club ? 0.45 : 0.55, z: club ? -2.1 : -2.4, ry: rng.gauss() * 0.4,
      sx: club ? 1.25 : 1.6, sy: club ? 0.9 : 1.1, sz: club ? 0.9 : 1.1,
      color: tint(teamColor, 0.08),
    });
    const poleX = x + (club ? 1.8 : 2.6), poleZ = club ? -4.6 : -5.6;
    box(g, dark, 0.18, club ? 2.0 : 2.6, 0.18, poleX, club ? 1.0 : 1.3, poleZ);                 // pit board pole
    box(g, mat(teamColor), club ? 1.2 : 1.5, club ? 0.8 : 1, 0.08, poleX, club ? 2.2 : 2.9, poleZ, { ry: Math.PI });
  }
  instanced(g, GEO.tyre, mat(0xffffff, { rough: 0.95 }), kitTyres);
  instanced(g, GEO.box, mat(0xffffff), crates);

  // Timing tower at the far end (compact race-control box on club circuits).
  const tx = length / 2 + (club ? 5.2 : 9);
  const tz = club ? 3.0 : 5;
  const tw = club ? 5.2 : 9, td = club ? 5.2 : 9, th = club ? 8.4 : 23;
  box(g, walls, tw, th, td, tx, th / 2, tz, { cast: true });
  const bandH = club ? 2.0 : 4.6;
  const bandOver = club ? 0.35 : 0.8;
  const bandTop = th + bandOver;
  const towerRoofT = club ? 0.45 : 0.6;
  const towerRoofY = bandTop + towerRoofT / 2;
  box(g, mat(0x22384e, { rough: 0.25, metal: 0.4, emissive: 0x9fd4ff, ei: 0.12 }),
    tw + 0.6, bandH, td + 0.6, tx, bandTop - bandH / 2, tz, { cast: true });
  box(g, dark, tw + (club ? 0.6 : 1.4), towerRoofT, td + (club ? 0.6 : 1.4), tx, towerRoofY, tz, { cast: true });
  const timingTex = ctx.track(timingTexture(rng));
  if (timingTex) {
    mesh(g, GEO.plane, mat(0xffffff, { map: timingTex, emissive: 0xffffff, ei: 0.35, emissiveMap: timingTex }),
      tx, club ? 3.3 : 14.5, tz - (club ? 2.66 : 4.58),
      club ? 4.0 : 6.4, club ? 5.6 : 9.6, 1, { ry: Math.PI });
  }
  const towerTop = towerRoofY + towerRoofT / 2;
  const antH = club ? 2.6 : 6.5;
  mesh(g, GEO.cyl, dark, tx, towerTop + antH / 2, tz, club ? 0.1 : 0.14, antH, club ? 0.1 : 0.14); // antenna
  mesh(g, GEO.sphere, mat(0xff2a1a, { emissive: 0xff2a1a, ei: 1.6 }),
    tx, towerTop + antH + 0.05, tz, club ? 0.36 : 0.5, club ? 0.36 : 0.5, club ? 0.36 : 0.5);

  // Paddock behind: team trucks, tents, parked cars (fewer on club circuits).
  const truckBodies = [], truckCabs = [], carBodies = [], carCabins = [];
  const truckCount = club ? 3 : 6;
  for (let i = 0; i < truckCount; i++) {
    const x = -length / 2 + 10 + i * (length - 20) / (truckCount - 1), z = depth + rng.range(9, 15);
    truckBodies.push({
      x, y: club ? 1.7 : 2.1, z, ry: rng.gauss() * 0.15,
      sx: club ? 8 : 11, sy: club ? 2.8 : 3.6, sz: club ? 2.6 : 3,
      color: tint(new THREE.Color(TEAM_COLORS[i % 8]).getHex(), 0.06),
    });
    truckCabs.push({ x: x + (club ? 4.9 : 6.6), y: club ? 1.2 : 1.5, z, ry: 0,
      sx: club ? 2.1 : 2.6, sy: club ? 2.1 : 2.6, sz: club ? 2.5 : 2.9, color: 0xe8ecf0 });
    if (club) {
      box(g, mat(0xf2f0e8), 5.2, 2.1, 4.6, x - 0.6, 1.05, z + 7, { cast: true });
      mesh(g, GEO.cone4, mat(rng.pick([theme.accent, 0x2a6bd6, 0xf7c81a, 0xf2f2f0])),
        x - 0.6, 3.35, z + 7, 5.7, 2.5, 5.1, { ry: Math.PI / 4, cast: true });
    } else {
      box(g, mat(0xf2f0e8), 7, 2.8, 6, x - 1, 1.4, z + 8, { cast: true });
      mesh(g, GEO.cone4, mat(rng.pick([theme.accent, 0x2a6bd6, 0xf7c81a, 0xf2f2f0])),
        x - 1, 4.5, z + 8, 7.6, 3.4, 6.6, { ry: Math.PI / 4, cast: true });
    }
  }
  const carCount = ctx.count(club ? 10 : 16);
  for (let i = 0; i < carCount; i++) {
    const x = rng.range(-length / 2, length / 2);
    const z = depth + rng.range(club ? 18 : 24, club ? 28 : 38);
    const ry = rng.gauss() * 0.3;
    const col = tint(rng.pick(CROWD_COLORS), 0.1);
    carBodies.push({ x, y: 0.55, z, ry, sx: 4.3, sy: 0.85, sz: 1.85, color: col });
    carCabins.push({ x: x - 0.2, y: 1.18, z, ry, sx: 2.2, sy: 0.65, sz: 1.7, color: 0x22303e });
  }
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.6 }), truckBodies, { cast: true });
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.5 }), truckCabs, { cast: true });
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.35, metal: 0.4 }), carBodies);
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.25, metal: 0.3 }), carCabins);
  g.userData = {
    kind: 'pit', length, depth, height, club,
    towerHeight: towerTop + antH + 0.3,
  };
  return g;
}

/* ------------------------------------------- marshal posts, lights, ads */

// Small marshal hut with orange roof, flag and tyre stack. Faces +Z.
function buildMarshalPost(ctx, index) {
  const { GEO, mat, mesh, box } = ctx;
  const g = new THREE.Group();
  box(g, mat(0xf0f0ea), 3, 2.5, 2.4, 0, 1.25, 0, { cast: true });
  box(g, mat(0xe06a1a), 3.5, 0.35, 2.9, 0, 2.7, 0, { cast: true });
  box(g, mat(0x22384e, { rough: 0.3, metal: 0.3 }), 2.4, 0.9, 0.1, 0, 1.75, 1.22);   // window
  box(g, mat(0xe06a1a), 3.02, 0.5, 2.42, 0, 0.55, 0);                               // skirt stripe
  mesh(g, GEO.cyl, mat(0x8a9099, { metal: 0.5, rough: 0.4 }), 2, 2.4, 0.6, 0.08, 4.8, 0.08);
  const flagCol = index % 3 === 0 ? 0xf7c81a : 0x2aa84a;
  mesh(g, GEO.plane, mat(flagCol, { side: THREE.DoubleSide }), 2.62, 4.35, 0.6, 1.25, 0.8, 1, { ry: 0.4, rz: 0.08 });
  for (let s = 0; s < 3; s++) {
    mesh(g, GEO.tyre, mat(s === 1 ? 0xf2f2f0 : 0x1c1c20), -2.1, 0.28 + s * 0.5, 0.9, 1.5, 1.5, 1.5, { rx: Math.PI / 2 });
  }
  return g;
}

// Floodlight pylon; head tilted towards +Z (the track).
function buildFloodlight(ctx) {
  const { GEO, mat, mesh, box } = ctx;
  const g = new THREE.Group();
  const steel = mat(0x6b727c, { metal: 0.55, rough: 0.45 });
  mesh(g, GEO.cyl, steel, 0, 10, 0, 0.55, 20, 0.55, { cast: true });
  box(g, steel, 1.6, 1.2, 1.6, 0, 0.6, 0);
  const head = new THREE.Group();
  head.position.set(0, 20.4, 0.5); head.rotation.x = 0.5;
  box(head, mat(0x2c323a, { metal: 0.4, rough: 0.5 }), 3.6, 1.5, 0.4, 0, 0, 0, { cast: true });
  mesh(head, GEO.plane, mat(0xfff6d8, { emissive: 0xfff0c0, ei: 0.9 }), 0, 0, 0.22, 3.3, 1.25, 1);
  g.add(head);
  return g;
}

// Billboard on twin posts; face towards +Z. Brand texture shared per brand.
function buildBillboard(ctx, brandTex, brand, w = 13, h = 4) {
  const { GEO, mat, mesh, box } = ctx;
  const g = new THREE.Group();
  const steel = mat(0x555c66, { metal: 0.5, rough: 0.5 });
  for (const sx of [-0.32, 0.32]) mesh(g, GEO.cyl, steel, sx * w, 2.2, -0.4, 0.34, 4.4, 0.34, { cast: true });
  box(g, mat(0x22262c), w + 0.4, h + 0.4, 0.35, 0, 4.2 + h / 2, -0.2, { cast: true });
  if (brandTex) mesh(g, GEO.plane, mat(0xffffff, { map: brandTex, rough: 0.6 }), 0, 4.2 + h / 2, 0.0, w, h, 1);
  else box(g, mat(new THREE.Color(brand.bg).getHex()), w, h, 0.1, 0, 4.2 + h / 2, 0);
  return g;
}

// Tyre stacks on the outside of the strongest corners (instanced globally).
function buildTyreStacks(ctx, group, corners) {
  const { GEO, mat, instanced } = ctx;
  const items = [];
  const stackCols = [0xf2f2f0, 0xe63a2e, 0x1c1c20, 0x2a6bd6];
  for (const corner of corners) {
    const arcM = 26 + corner.strength * 30;                    // metres of stack run
    const spacing = ctx.qScale < 0.2 ? 6.8 : ctx.qScale < 0.5 ? 4.6 : 3.4; // perf
    const steps = Math.floor(arcM / spacing);
    for (let s = -steps; s <= steps; s++) {
      const p = corner.progress + (s * spacing) / ctx.length;
      const rows = Math.abs(s) < steps * 0.45 ? 2 : 1;         // double row at apex
      for (let r = 0; r < rows; r++) {
        const pos = ctx.place(p, corner.outside, ctx.barrier + 2.3 + r * 1.35);
        const col = stackCols[Math.abs(s + r) % stackCols.length];
        const high = ctx.qScale < 0.2 ? 2 : 3 + (Math.abs(s) % 2); // perf
        for (let t = 0; t < high; t++) {
          items.push({ x: pos.x, y: pos.y + 0.28 + t * 0.5, z: pos.z, rx: Math.PI / 2, sx: 1.55, sy: 1.55, sz: 1.55, color: t === 1 ? 0x1c1c20 : col });
        }
      }
    }
  }
  instanced(group, GEO.tyre, mat(0xffffff, { rough: 0.95 }), items);
  return items.length;
}

// Advertising boards + billboards + marshal posts + floodlights around lap.
function buildTrackside(ctx, group, corners) {
  const { rng, GEO, mat, mesh, box } = ctx;
  const stats = { billboards: 0, adBoards: 0, marshalPosts: 0, floodlights: 0 };
  const brandTex = BRANDS.map((b) => ctx.track(brandTexture(b)));
  const cornerProgress = corners.map((c) => c.progress);
  const nearCorner = (p, tol) => cornerProgress.some((c) => progDist(c, p) < tol);
  const faceTrack = (pos) => Math.atan2(-pos.nx * pos.side, -pos.nz * pos.side); // local +Z -> centreline

  // Big billboards, biased to corner exits where cameras look.
  const boardSpots = [];
  corners.forEach((c, i) => boardSpots.push({ p: c.progress + 34 / ctx.length, side: c.outside, i }));
  const extra = ctx.count(12 * (ctx.profile.billboards ?? 1));
  for (let i = 0; i < extra; i++) boardSpots.push({ p: (i + rng.range(0.15, 0.85)) / extra, side: rng.sign(), i: i + 3 });
  for (const spot of boardSpots) {
    if (progDist(spot.p, ctx.startProgress) < 85 / ctx.length) continue;   // keep start complex clear
    const pos = ctx.place(spot.p, spot.side, ctx.barrier + rng.range(9, 15));
    if (!ctx.isClear(pos.x, pos.z, 6)) continue;
    const bi = spot.i % BRANDS.length;
    const bb = buildBillboard(ctx, brandTex[bi], BRANDS[bi], rng.range(11, 15), rng.range(3.4, 4.4));
    bb.position.set(pos.x, pos.y, pos.z);
    bb.rotation.y = faceTrack(pos);
    group.add(bb);
    ctx.obstacles.push({ x: pos.x, z: pos.z, r: 8 });
    stats.billboards++;
  }

  // Low sponsor boards along the barrier.
  const boardCount = Math.max(6, ctx.count(30 * (ctx.profile.adBoards ?? 1) * clamp(ctx.length / 5000, 0.45, 1.4)));
  for (let i = 0; i < boardCount; i++) {
    const p = (i + 0.5) / boardCount + rng.gauss() * 0.004;
    if (progDist(p, ctx.startProgress) < 95 / ctx.length) continue;
    const side = i % 2 ? 1 : -1;
    const pos = ctx.place(p, side, ctx.barrier + 5.4);
    if (!ctx.isClear(pos.x, pos.z, 4.5)) continue;
    const bi = i % BRANDS.length;
    const holder = new THREE.Group();
    box(holder, mat(0x22262c), 7.2, 1.15, 0.18, 0, 0.72, -0.1);
    if (brandTex[bi]) mesh(holder, GEO.plane, mat(0xffffff, { map: brandTex[bi], rough: 0.6 }), 0, 0.72, 0.0, 7, 1.05, 1);
    for (const sx of [-2.6, 2.6]) box(holder, mat(0x555c66), 0.16, 0.5, 0.16, sx, 0.25, -0.15);
    holder.position.set(pos.x, pos.y, pos.z);
    holder.rotation.y = faceTrack(pos);
    group.add(holder);
    ctx.obstacles.push({ x: pos.x, z: pos.z, r: 4.2 });
    stats.adBoards++;
  }

  // Marshal posts at a real-circuit spacing, alternating sides.
  const marshalCount = clamp(Math.round(ctx.length / (ctx.profile.marshalM ?? 500)), 5, 18);
  for (let i = 0; i < marshalCount; i++) {
    const p = (i + 0.37) / marshalCount;
    if (progDist(p, ctx.startProgress) < 60 / ctx.length) continue;
    const side = i % 2 ? 1 : -1;
    const pos = ctx.place(p, side, ctx.barrier + 6.5);
    if (!ctx.isClear(pos.x, pos.z, 4.5)) continue;
    const post = buildMarshalPost(ctx, i);
    post.position.set(pos.x, pos.y, pos.z);
    post.rotation.y = faceTrack(pos);
    group.add(post);
    ctx.obstacles.push({ x: pos.x, z: pos.z, r: 4.5 });
    stats.marshalPosts++;
  }

  // Floodlights, alternating, kept away from corner apex stacks.
  const lightCount = ctx.count(14 * (ctx.profile.flood ?? 1)) + 2;
  for (let i = 0; i < lightCount; i++) {
    const p = (i + 0.12) / lightCount;
    if (nearCorner(p, 18 / ctx.length)) continue;
    const side = i % 2 ? -1 : 1;
    const pos = ctx.place(p, side, ctx.barrier + rng.range(10, 14));
    if (!ctx.isClear(pos.x, pos.z, 6)) continue;
    const fl = buildFloodlight(ctx);
    fl.position.set(pos.x, pos.y, pos.z);
    fl.rotation.y = faceTrack(pos);
    group.add(fl);
    ctx.obstacles.push({ x: pos.x, z: pos.z, r: 3 });
    stats.floodlights++;
  }
  return stats;
}

// Advertising blimp drifting (statically) over the start complex.
function buildBlimp(ctx, group) {
  const { GEO, mat, mesh, box } = ctx;
  const pos = ctx.place(ctx.startProgress + 0.02, 1, ctx.barrier + 130);
  const g = new THREE.Group();
  const tex = ctx.track(bannerTexture('WEB-AC', '#f2f2f0', '#14181f', '#e63a2e'));
  mesh(g, GEO.sphere, mat(0xffffff, { map: tex, rough: 0.5 }), 0, 0, 0, 34, 11, 11);
  box(g, mat(0xe63a2e), 5, 6.5, 0.5, -15.5, 2.4, 0);                       // tail fins
  box(g, mat(0xe63a2e), 5, 0.5, 7.5, -15.5, 0, 0);
  box(g, mat(0x2c323a), 7, 2.2, 3, 1, -6.2, 0);                            // gondola
  g.position.set(pos.x, pos.y + 88, pos.z);
  g.rotation.y = pos.heading - Math.PI / 2;                                // nose along track
  group.add(g);
  return 1;
}


/* ------------------------------------------- per-circuit identity dressing */

// Progress of a named corner (substring match), or null.
function cornerProgress(ctx, match) {
  const m = String(match).toLowerCase();
  const c = ctx.namedCorners.find((k) => String(k.name ?? '').toLowerCase().includes(m));
  return c ? wrap01(c.progress) : null;
}
// Which side is the outside of the corner at this progress?
function outsideSide(ctx, progress) {
  const f = ctx.frameAt(progress);
  const a = ctx.frameAt(progress - 55 / ctx.length), b = ctx.frameAt(progress + 55 / ctx.length);
  const ox = f.x - (a.x + b.x) / 2, oz = f.z - (a.z + b.z) / 2;
  return (ox * f.nx + oz * f.nz) >= 0 ? 1 : -1;
}
// Side pointing away from the circuit centroid (outer edge of the venue).
function outerSide(ctx, progress) {
  const f = ctx.frameAt(progress);
  return ((f.x - ctx.centroid.x) * f.nx + (f.z - ctx.centroid.z) * f.nz) >= 0 ? 1 : -1;
}

// Grass spectator bank: stepped mound, crowd, flags. Local space as
// grandstand (+X along track, +Z away, front faces -Z).
function buildSpectatorBank(ctx, { width = 46 } = {}) {
  const { rng, theme, GEO, mat, mesh, box, instanced, tint } = ctx;
  const g = new THREE.Group();
  const steps = 5, stepD = 2.6, depth = steps * stepD + 3;
  for (let i = 0; i < steps; i++) {
    box(g, mat(tint(theme.hill[i % theme.hill.length], 0.05), { flat: true, rough: 1 }),
      width, 1.1 + i * 0.95, stepD + 0.4, 0, (1.1 + i * 0.95) / 2, i * stepD, { receive: true });
  }
  const bodies = [], heads = [];
  const occupancy = 0.1 + ctx.qScale * 0.5; // perf
  for (let i = 1; i < steps; i++) {
    const y = 1.1 + i * 0.95, z = i * stepD - 0.5;
    for (let x = -width / 2 + 1.2; x < width / 2 - 1; x += 0.85) {
      if (rng() > occupancy) continue;
      const jx = x + rng.gauss() * 0.14;
      const shirt = rng() < (ctx.profile.crowdAccent ?? 0) ? theme.accent : rng.pick(CROWD_COLORS);
      bodies.push({ x: jx, y: y + 0.42, z, ry: rng.gauss() * 0.3, sx: 0.44, sy: 0.8, sz: 0.32, color: tint(shirt, 0.12) });
      heads.push({ x: jx, y: y + 1.02, z, sx: 0.34, sy: 0.38, sz: 0.34, color: tint(rng.pick(SKIN_TONES), 0.08) });
    }
  }
  instanced(g, GEO.box, mat(0xffffff), bodies);
  instanced(g, GEO.sphere, mat(0xffffff), heads);
  for (let i = 0; i < 5; i++) { // flags on the crest
    const x = -width / 2 + 5 + i * (width - 10) / 4;
    mesh(g, GEO.cyl, mat(0x8a9099, { metal: 0.5, rough: 0.4 }), x, 6.6, depth - 3.4, 0.08, 4.4, 0.08);
    mesh(g, GEO.plane, mat(rng.pick([theme.accent, 0xf7c81a, 0x2a6bd6, 0xf2f2f0]), { side: THREE.DoubleSide }),
      x + 0.8, 8.2, depth - 3.4, 1.6, 0.9, 1, { ry: rng.gauss() * 0.5 });
  }
  g.userData = { width, depth, crowd: bodies.length };
  return g;
}

// Footbridge over the circuit: deck well above the cars, supports and
// stair feet validated off-track. Fictional banner both faces.
function buildFootbridge(ctx, group, progress, label, o = {}) {
  const { GEO, mat, mesh, box } = ctx;
  const f = ctx.frameAt(progress);
  const span = ctx.barrier * 2 + 22, deckY = o.height ?? 6.4, deckW = o.width ?? 4.2;
  for (const sz of [-1, 1]) {
    const sup = ctx.place(progress, sz, ctx.barrier + 5);
    const foot = ctx.place(progress, sz, ctx.barrier + 14);
    if (ctx.centreDist(sup.x, sup.z) < ctx.barrier + 2.5) return false;
    if (ctx.centreDist(foot.x, foot.z) < ctx.barrier + 2.5) return false;
  }
  const g = new THREE.Group();
  const steel = mat(o.concrete ? 0x9a9d96 : 0x4a525c, { metal: o.concrete ? 0 : 0.45, rough: o.concrete ? 1 : 0.5 });
  box(g, steel, deckW, o.concrete ? 1.1 : 0.5, span, 0, deckY, 0, { cast: true });
  for (const sx of [-1, 1]) box(g, steel, 0.18, 1.1, span, sx * (deckW / 2), deckY + 0.8, 0); // parapets
  for (const sz of [-1, 1]) {
    box(g, steel, deckW * 0.8, deckY, 1.1, 0, deckY / 2, sz * (ctx.barrier + 5), { cast: true });
    box(g, steel, deckW * 0.85, 0.4, 11, 0, deckY / 2, sz * (ctx.barrier + 11.5), { rx: sz * 0.52 }); // stair ramp
    ctx.obstacles.push({ x: f.x + f.nx * sz * (ctx.barrier + 8), z: f.z + f.nz * sz * (ctx.barrier + 8), r: 6 });
  }
  if (label) {
    const tex = ctx.track(bannerTexture(label, '#14181f', '#ffffff', '#e63a2e'));
    if (tex) for (const sx of [-1, 1]) {
      mesh(g, GEO.plane, mat(0xffffff, { map: tex }), sx * (deckW / 2 + 0.12), deckY - 0.1, 0,
        span * 0.62, 1.7, 1, { ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }
  g.position.set(f.x, f.y, f.z);
  g.rotation.y = f.yawAlong;
  group.add(g);
  return true;
}

// Monza signature: weathered concrete banked-oval wall looming through the
// trees beside the Serraglio, crossed by a concrete bridge. Not drivable,
// set well back from the barrier, weeds on the crest.
function buildOldBanking(ctx, group) {
  const { rng, GEO, mat, mesh, box, instanced, tint } = ctx;
  const from = cornerProgress(ctx, 'lesmo 2');
  const to = cornerProgress(ctx, 'ascari');
  const p0 = from != null ? from + 60 / ctx.length : 0.46;
  const p1 = to != null ? to - 90 / ctx.length : 0.54;
  const mid = (p0 + p1) / 2, side = outerSide(ctx, mid);
  const weeds = [];
  let segs = 0;
  const stepM = 13;
  for (let d = 0; d <= (p1 - p0) * ctx.length; d += stepM) {
    const pos = ctx.place(p0 + d / ctx.length, side, ctx.barrier + 31);
    if (ctx.centreDist(pos.x, pos.z) < ctx.barrier + 16) continue; // folded-back section
    const seg = new THREE.Group();
    const concrete = mat(tint(0x8f928c, 0.07), { flat: true, rough: 1 });
    box(seg, concrete, stepM + 0.6, 1.3, 17, 0, 6.8, 0, { rx: -0.62, cast: true }); // banked slab, outer edge up
    box(seg, concrete, 1.4, 11.5, 1.4, 0, 5.7, 6.4, { cast: true });               // tall outer piers
    box(seg, concrete, 1.2, 4.2, 1.2, 0, 2.1, -4.6);
    box(seg, mat(0x6e7268, { rough: 1 }), stepM + 0.6, 0.5, 0.4, 0, 11.9, 7.6);     // crest lip
    seg.position.set(pos.x, pos.y, pos.z);
    seg.rotation.y = side > 0 ? pos.yawAlong : pos.yawAlong + Math.PI;
    group.add(seg);
    seg.updateMatrix();
    for (let i = 0; i < 3; i++) {
      const v = new THREE.Vector3(rng.range(-6, 6), rng.range(8.5, 11.6), rng.range(2, 7.4)).applyMatrix4(seg.matrix);
      weeds.push({ x: v.x, y: v.y, z: v.z, sx: rng.range(1.2, 2.4), sy: 0.9, sz: rng.range(1.2, 2.4), color: tint(ctx.theme.bush, 0.2) });
    }
    ctx.obstacles.push({ x: pos.x, z: pos.z, r: 12 });
    segs++;
  }
  instanced(group, GEO.blob, mat(0xffffff, { flat: true }), weeds);
  const bridged = buildFootbridge(ctx, group, mid, '', { concrete: true, width: 7.5, height: 8.2 });
  return { bankingSegments: segs, bankingBridge: bridged ? 1 : 0 };
}

// Monza park avenues: poplar rows flanking the pit straight + Serraglio.
function buildAvenues(ctx, group) {
  const { rng, GEO, mat, instanced, tint } = ctx;
  const crowns = [], trunks = [];
  const ranges = [[ctx.startProgress * ctx.length - 240, ctx.startProgress * ctx.length + 520]];
  const l2 = cornerProgress(ctx, 'lesmo 2'), asc = cornerProgress(ctx, 'ascari');
  if (l2 != null && asc != null) ranges.push([l2 * ctx.length, asc * ctx.length]);
  for (const [aM, bM] of ranges) {
    for (let d = aM; d <= bM; d += 26) {
      for (const side of [-1, 1]) {
        const pos = ctx.place(d / ctx.length, side, ctx.barrier + 25);
        if (!ctx.isClear(pos.x, pos.z, 4)) continue; // pit/stands keep their gaps
        const h = rng.range(13, 17);
        trunks.push({ x: pos.x, y: pos.y + 2, z: pos.z, sx: 0.4, sy: 4, sz: 0.4, color: tint(ctx.theme.trunk, 0.15) });
        crowns.push({ x: pos.x, y: pos.y + 3.4 + h / 2, z: pos.z, ry: rng() * 6.28, sx: 3.4, sy: h, sz: 3.4, color: tint(rng.pick(ctx.theme.canopy), 0.13) });
      }
    }
  }
  instanced(group, GEO.cyl6, mat(0xffffff, { flat: true }), trunks);
  instanced(group, GEO.cone, mat(0xffffff, { flat: true }), crowns);
  return crowns.length;
}

// Spa signature: unbroken conifer walls both sides (set back past runoff),
// low mist in the Eau Rouge/Pouhon hollows, reddish stream by Eau Rouge.
function buildForestWall(ctx, group) {
  const { rng, theme, GEO, mat, mesh, box, instanced, tint } = ctx;
  const low = [], high = [];
  const stepM = 17 / Math.max(0.35, ctx.qScale);
  for (let d = 0; d < ctx.length; d += stepM) {
    const p = d / ctx.length;
    if (progDist(p, ctx.startProgress) < 150 / ctx.length) continue; // start complex clearing
    for (const side of [-1, 1]) {
      const pos = ctx.place(p + rng.gauss() * 6 / ctx.length, side, ctx.barrier + rng.range(16, 48));
      if (!ctx.isClear(pos.x, pos.z, 4)) continue;
      const h = rng.range(13, 20), r = rng.range(3.4, 5);
      low.push({ x: pos.x, y: pos.y + h * 0.34, z: pos.z, ry: rng() * 6.28, sx: r * 2, sy: h * 0.68, sz: r * 2, color: tint(theme.pine, 0.17) });
      high.push({ x: pos.x, y: pos.y + h * 0.72, z: pos.z, ry: rng() * 6.28, sx: r * 1.25, sy: h * 0.58, sz: r * 1.25, color: tint(theme.pine, 0.14) });
    }
  }
  instanced(group, GEO.cone, mat(0xffffff, { flat: true }), low);
  instanced(group, GEO.cone, mat(0xffffff, { flat: true }), high);

  let mist = 0, stream = 0;
  if (ctx.profile.mist) {
    for (const match of ['eau rouge', 'pouhon', 'blanchimont']) {
      const p = cornerProgress(ctx, match);
      if (p == null) continue;
      const side = outsideSide(ctx, p);
      const pos = ctx.place(p, side, ctx.barrier + 20);
      if (ctx.centreDist(pos.x, pos.z) < ctx.barrier + 8) continue;
      mesh(group, GEO.plane, mat(0xe8eef2, { opacity: 0.15, side: THREE.DoubleSide, rough: 1 }),
        pos.x, pos.y + 3.4, pos.z, 70, 7.5, 1,
        { ry: Math.atan2(-pos.nx * side, -pos.nz * side) });
      mist++;
    }
  }
  if (ctx.profile.stream) {
    const p = cornerProgress(ctx, 'eau rouge');
    if (p != null) {
      const side = outsideSide(ctx, p);
      const pos = ctx.place(p - 30 / ctx.length, side, ctx.barrier + 13);
      if (ctx.isClear(pos.x, pos.z, 6)) {
        box(group, mat(0x8a5a3c, { rough: 1 }), 52, 0.18, 8.5, pos.x, pos.y + 0.05, pos.z, { ry: pos.yawAlong }); // iron-red banks
        box(group, mat(0x3a6b8c, { rough: 0.15, metal: 0.2 }), 52, 0.22, 5.6, pos.x, pos.y + 0.1, pos.z, { ry: pos.yawAlong });
        ctx.obstacles.push({ x: pos.x, z: pos.z, r: 14 });
        stream = 1;
      }
    }
  }
  return { forestWallTrees: low.length, mistBands: mist, stream };
}

// Banks + bridges + signature features for the active profile. Runs before
// scatter so trees/houses respect the obstacle registry.
function buildIdentity(ctx, group) {
  const stats = { spectatorBanks: 0, footbridges: 0 };
  for (const bank of ctx.profile.banks ?? []) {
    const p = cornerProgress(ctx, bank.match);
    if (p == null) continue;
    const obj = buildSpectatorBank(ctx, { width: bank.width });
    const placed = placeStructure(ctx, group, obj, p, outsideSide(ctx, p),
      ctx.barrier + 10, bank.width / 2 + 3, obj.userData.depth + 4);
    if (placed) { stats.spectatorBanks++; stats.bankCrowd = (stats.bankCrowd || 0) + obj.userData.crowd; }
  }
  for (const br of ctx.profile.bridges ?? []) {
    const p = br.atStart != null ? ctx.startProgress + br.atStart
      : (() => { const c = cornerProgress(ctx, br.match); return c == null ? null : c - (br.backM ?? 0) / ctx.length; })();
    if (p != null && buildFootbridge(ctx, group, p, br.label)) stats.footbridges++;
  }
  if (ctx.profile.banking) Object.assign(stats, buildOldBanking(ctx, group));
  if (ctx.profile.avenues) stats.avenuePoplars = buildAvenues(ctx, group);
  if (ctx.profile.forestWall) Object.assign(stats, buildForestWall(ctx, group));
  return stats;
}

/* ------------------------------------------------------------- main entry */

// Try to seat a structure beside the track: preferred side first, then the
// other side (unless o.strictSide), stepping further out if the circuit folds
// back on itself. o.shiftsM lets the start complex slide a little along the
// straight when a footprint would otherwise clip a neighbouring section.
// Local space: +X along track, +Z away from track, origin at front centre.
function placeStructure(ctx, group, obj, progress, preferredSide, lateral, halfWidth, depth, o = {}) {
  const sides = o.strictSide ? [preferredSide] : [preferredSide, -preferredSide];
  const extras = o.lateralSteps || [0, 9, 18, 30];
  const shifts = o.shiftsM || [0];
  for (const side of sides) {
    for (const shiftM of shifts) {
      const prog = wrap01(progress + shiftM / ctx.length);
      for (const extra of extras) {
        const pos = ctx.place(prog, side, lateral + extra);
        const yaw = side > 0 ? pos.yawAlong : pos.yawAlong + Math.PI;
        const cos = Math.cos(yaw), sin = Math.sin(yaw);
        let ok = true;
        for (const lx of [-halfWidth, 0, halfWidth]) {
          for (const lz of [0, depth * 0.55, depth]) {
            const wx = pos.x + lx * cos + lz * sin;
            const wz = pos.z - lx * sin + lz * cos;
            if (ctx.centreDist(wx, wz) < ctx.barrier + 1.2) { ok = false; break; }
            for (const obs of ctx.obstacles) {
              const dx = wx - obs.x, dz = wz - obs.z;
              if (dx * dx + dz * dz < (obs.r * 0.72) ** 2) { ok = false; break; }
            }
            if (!ok) break;
          }
          if (!ok) break;
        }
        if (!ok) continue;
        obj.position.set(pos.x, pos.y, pos.z);
        obj.rotation.y = yaw;
        obj.userData = {
          ...(obj.userData || {}),
          placedSide: side, placedProgress: prog, placedLateral: lateral + extra,
          placedShiftM: shiftM, placedY: pos.y,
        };
        group.add(obj);
        // Register obstacle circles along the footprint so scatter keeps out.
        for (const lx of [-halfWidth * 0.7, 0, halfWidth * 0.7]) {
          const lz = depth * 0.45;
          ctx.obstacles.push({
            x: pos.x + lx * cos + lz * sin,
            z: pos.z - lx * sin + lz * cos,
            r: Math.max(halfWidth * 0.42, depth * 0.62),
          });
        }
        return side;
      }
    }
  }
  return 0; // nowhere safe — caller drops the structure
}

/**
 * Build all trackside scenery for a circuit.
 * @param {object} trackDef  track definition (width, startProgress, scenery…)
 * @param {object} trackObj  built track (pointAt, width, barrierLateral,
 *                           racingLine, sampleSurface…)
 * @param {THREE.Scene} [scene]  added to when provided
 * @param {object} [opts]  {quality:'low'|'medium'|'high'|'ultra'|number, seed}
 * @returns {{group:THREE.Group, dispose:Function, update:Function, stats:object, theme:string}}
 */
export function buildScenery(trackDef = {}, trackObj = {}, scene = null, opts = {}) {
  const ctx = makeContext(trackDef, trackObj, opts);
  const group = new THREE.Group();
  group.name = 'scenery';
  const stats = { theme: ctx.themeName, profile: ctx.profile.key, qualityScale: ctx.qScale };
  const corners = ctx.findCorners(8);
  stats.corners = corners.length;

  /* Start complex: pit building on trackDef.pitSide, main grandstand opposite. */
  const pitDesignSide = ctx.pitSide;
  const pit = buildPitBuilding(ctx, {
    length: ctx.profile.pitLen ?? 118,
    club: !!ctx.profile.clubPit,
  });
  const pitProgress = ctx.startProgress + 26 / ctx.length;
  // Strict side: the pit complex must stay on pitSide. Sliding back toward the
  // start line lets tight circuits (Zandvoort) keep the full paddock clear.
  const placedPitSide = placeStructure(ctx, group, pit, pitProgress, pitDesignSide,
    ctx.barrier + 9, 64, 46, {
      strictSide: true,
      shiftsM: [0, -26, -40, 20, 40],
      lateralSteps: [0, 9, 18, 30, 45],
    });
  stats.pitBuilding = placedPitSide !== 0;
  stats.pitSide = pitDesignSide;
  stats.pitBuildingSide = placedPitSide;
  stats.pitBuildingY = pit.position.y;
  stats.pitBuildingProgress = pit.userData.placedProgress ?? pitProgress;
  stats.pitClub = !!ctx.profile.clubPit;

  const mainStand = buildGrandstand(ctx, { width: ctx.profile.mainStand ?? 78, rows: 11, label: 'WEB-AC  •  GRAND PRIX' });
  mainStand.name = 'mainGrandstand';
  const standSide = placeStructure(ctx, group, mainStand, ctx.startProgress,
    -pitDesignSide, ctx.barrier + 10, (ctx.profile.mainStand ?? 78) / 2 + 5, 30, {
      strictSide: true,
      shiftsM: [0, -15, 15],
      lateralSteps: [0, 9, 18, 30, 45, 60],
    });
  stats.mainGrandstand = standSide !== 0;
  stats.mainGrandstandSide = standSide;
  stats.mainGrandstandY = mainStand.position.y;
  stats.crowd = mainStand.userData.crowd || 0;

  /* Corner grandstands: anchored to named corners per profile (Monza
     chicanes/Ascari/Parabolica, Spa La Source/Bus Stop, Brands Paddock),
     else the strongest corners. Quality trims the tail of the list. */
  stats.cornerGrandstands = 0;
  const profileStands = (ctx.profile.stands ?? [])
    .map((st) => ({ ...st, progress: cornerProgress(ctx, st.match) }))
    .filter((st) => st.progress != null);
  if (profileStands.length) {
    const keep = ctx.qScale >= 0.9 ? profileStands.length : ctx.qScale >= 0.55 ? Math.min(3, profileStands.length) : Math.min(2, profileStands.length);
    for (const st of profileStands.slice(0, keep)) {
      const stand = buildGrandstand(ctx, { width: st.width, rows: st.rows, label: st.label });
      const prefSide = st.inside ? -outsideSide(ctx, st.progress) : outsideSide(ctx, st.progress);
      const placed = placeStructure(ctx, group, stand, st.progress, prefSide,
        ctx.barrier + 11, st.width / 2 + 5, 27);
      if (placed) { stats.cornerGrandstands++; stats.crowd += stand.userData.crowd || 0; }
    }
  } else {
    const standCorners = corners.filter((c) => progDist(c.progress, ctx.startProgress) > 130 / ctx.length);
    const wantedStands = ctx.qScale >= 0.9 ? 2 : 1;
    for (let i = 0; i < Math.min(wantedStands, standCorners.length); i++) {
      const c = standCorners[i];
      const stand = buildGrandstand(ctx, {
        width: i === 0 ? 60 : 44, rows: i === 0 ? 9 : 7,
        label: i === 0 ? 'WEB-AC  •  APEXA CORNER' : 'WEB-AC  •  VELOCE TURN',
      });
      const placed = placeStructure(ctx, group, stand, c.progress, c.outside,
        ctx.barrier + 11, (i === 0 ? 60 : 44) / 2 + 5, 27);
      if (placed) { stats.cornerGrandstands++; stats.crowd += stand.userData.crowd || 0; }
    }
  }

  /* Trackside furniture (registers its own obstacles for the scatter). */
  Object.assign(stats, buildTrackside(ctx, group, corners));
  stats.tyreStackTyres = buildTyreStacks(ctx, group, corners.slice(0, 6));
  Object.assign(stats, buildIdentity(ctx, group));
  if (stats.bankCrowd) stats.crowd += stats.bankCrowd;

  /* Settlements, water, vegetation, horizon — scatter respects obstacles. */
  stats.houses = buildHouses(ctx, group);
  stats.pond = buildPond(ctx, group);
  const trees = scatterTrees(trackDef, trackObj, { _ctx: ctx });
  group.add(trees.group);
  stats.trees = trees.count;
  Object.assign(stats, buildGroundCover(ctx, group));
  Object.assign(stats, buildHorizon(ctx, group));
  stats.blimp = ctx.profile.blimp === false ? 0 : buildBlimp(ctx, group);

  /* Instanced 3D grass blades on the grass runoff (self-animating wind; the
     returned update(dt, elapsed) can drive the wind clock explicitly). */
  let grass = null;
  try {
    grass = buildGrass(trackDef, trackObj, null, { quality: opts.quality, seed: `${trackDef?.id ?? 'web-ac'}:grass` });
    group.add(grass.group);
    stats.grass = grass.count;
  } catch (e) {
    console.warn('[web-ac] grass build failed', e);
    grass = null;
    stats.grass = 0;
  }
  function update(dt, elapsed) {
    if (grass) grass.update(dt, elapsed);
  }

  if (scene && typeof scene.add === 'function') scene.add(group);

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    if (grass) { try { grass.dispose(); } catch { /* ignore */ } grass = null; }
    const done = new Set();
    const kill = (o) => { if (o && !done.has(o)) { done.add(o); o.dispose?.(); } };
    for (const d of ctx.disposables) kill(d);
    group.traverse((o) => {
      kill(o.geometry);
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        kill(m.map); kill(m.normalMap); kill(m.roughnessMap); kill(m.metalnessMap);
        kill(m.aoMap); kill(m.emissiveMap); kill(m);
      }
      if (o.isInstancedMesh) kill(o);
    });
    group.clear();
  }
  return { group, dispose, update, stats, theme: ctx.themeName };
}

export default buildScenery;
