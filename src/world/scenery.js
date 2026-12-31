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

/* --------------------------------------------------- vegetation geometry */
// Tapered conifer tier (unit height 1, base radius 0.5, y in [-0.62, 0.5]):
// apex -> mid -> drooping rim -> dark interior underside -> bottom centre.
// Indexed smooth normals + vertex colours: the underside stays dark while
// three multiplies the vertex colour by the per-instance tint.
function buildPineTierGeometry(radialSeg = 8) {
  const seg = Math.max(5, radialSeg | 0);
  const pos = [], col = [], idx = [];
  const push = (x, y, z, c) => { pos.push(x, y, z); col.push(c, c, c); return pos.length / 3 - 1; };
  const ring = (r, y, c) => {
    const base = pos.length / 3;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      push(Math.cos(a) * r, y, Math.sin(a) * r, c);
    }
    return base;
  };
  const apex = push(0, 0.5, 0, 1.0);
  const rMid = ring(0.24, 0.08, 0.93);
  const rRim = ring(0.5, -0.5, 0.74);
  const rUnder = ring(0.32, -0.56, 0.34);
  const bottom = push(0, -0.62, 0, 0.22);
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    idx.push(apex, rMid + j, rMid + i);                    // apex fan
    idx.push(rMid + i, rMid + j, rRim + i, rMid + j, rRim + j, rRim + i);
    idx.push(rRim + i, rRim + j, rUnder + i, rRim + j, rUnder + j, rUnder + i);
    idx.push(rUnder + i, rUnder + j, bottom);              // underside cap
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Lumpy soft canopy puff (unit diameter 1, radius ~0.5): deterministic radial
// displacement keeps the sphere seam watertight while reading as foliage.
function buildPuffGeometry(widthSeg = 7, heightSeg = 5) {
  const geo = new THREE.SphereGeometry(0.5, Math.max(4, widthSeg | 0), Math.max(4, heightSeg | 0));
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = 1 + 0.11 * Math.sin(x * 14.3 + y * 8.1) * Math.cos(z * 12.7 + y * 5.3)
      + 0.05 * Math.sin(y * 17.0 + x * 6.0);
    p.setXYZ(i, x * d, y * d, z * d);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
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
  bathurst: {
    canopy: [0x5a6b47, 0x677752, 0x4f6140, 0x738057], pine: 0x46583b, trunk: 0x7c6a58,
    hill: [0x8a925e, 0x9b9a63, 0x798454], mountain: 0x9c8e74, rock: 0xa6674a,
    house: [0xf0e4ce, 0xe4d5ba, 0xd9cbb0, 0xede5d6], roof: [0x8d4935, 0x6b5c4d, 0x5c6669, 0xa25a3c],
    bush: 0x63714a, tuft: 0x9a9456, accent: 0xc8432b, sand: 0xd8bd8a, haze: 0xd6ccb8, pineShare: 0.12, treeMul: 0.95,
  },
  fuji: {
    canopy: [0x264b36, 0x315940, 0x3c664a, 0x1e3f2d], pine: 0x1c3d2c, trunk: 0x46382d,
    hill: [0x466351, 0x54705e, 0x3d5748], mountain: 0x5d6a72, rock: 0x5a6168,
    house: [0xe9ecef, 0xdde2e6, 0xe4dfd6], roof: [0x3c454e, 0x4f5a64, 0x62574f],
    bush: 0x305841, tuft: 0x4f7862, accent: 0xd92d27, sand: 0xa5a7a0, haze: 0xc4d5e3, pineShare: 0.78, treeMul: 1.25,
  },
  interlagos: {
    canopy: [0x2e7531, 0x3d883c, 0x4e9b47, 0x26652a], pine: 0x245e2c, trunk: 0x5d442e,
    hill: [0x467b3b, 0x568d45, 0x3b6c33], mountain: 0x68836e, rock: 0x9b745a,
    house: [0xf2ead8, 0xe8dfd0, 0xf5e5d2, 0xe1e6ea], roof: [0xb25438, 0xc76d3b, 0x5b646d, 0x8f4632],
    bush: 0x367a38, tuft: 0x569c46, accent: 0xe0961e, sand: 0xcfb584, haze: 0xc2d5df, pineShare: 0.14, treeMul: 1.05,
  },
  tsukuba: {
    canopy: [0x3c7d3b, 0x4c8f46, 0x5ca052, 0x326d33], pine: 0x2a5a38, trunk: 0x634b36,
    hill: [0x648d56, 0x749c60, 0x567f4c], mountain: 0x7d8f86, rock: 0x8c908b,
    house: [0xf2f4f5, 0xe8ebed, 0xeee9df], roof: [0x4c5864, 0x3f6078, 0x6c5a4d],
    bush: 0x3f7e3d, tuft: 0x5b9e4b, accent: 0x1f72c9, sand: 0xd6d2c4, haze: 0xc2d6e4, pineShare: 0.28, treeMul: 0.9,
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
    pitLabel: 'WEB-AC  •  BRANDS HATCH  •  PIT LANE',
    stands: [{ match: 'paddock', width: 44, rows: 7, label: 'WEB-AC  •  CLUB CIRCUIT' }],
    banks: [
      { match: 'druids', width: 42 }, { match: 'graham hill', width: 40 },
      { match: 'clearways', width: 46 }, { match: 'surtees', width: 38 },
    ],
    bridges: [],
  },
  bathurst: {
    // Sunlit Australian tableland climb: muted olive/eucalyptus bush gums,
    // reddish-sandstone outcrops, warm rolling hillsides, mountain parks.
    theme: 'bathurst',
    treeMul: 0.95, pineShare: 0.12, treeH: 1.08, treeLat: [8, 78],
    hillH: 1.15, mountains: 7, snow: false, houses: 0.35, pond: false,
    flood: 0.25, billboards: 0.65, adBoards: 0.75, marshalM: 480, ground: 1.0,
    blimp: false,
    pitLen: 126, mainStand: 76, crowdAccent: 0.22,
    stands: [
      { match: "murray's", width: 52, rows: 8, label: "WEB-AC  •  MURRAY'S CORNER" },
      { match: 'hell corner', width: 48, rows: 8, label: 'WEB-AC  •  HELL CORNER' },
      { match: 'the chase', width: 54, rows: 8, label: 'WEB-AC  •  THE CHASE' },
    ],
    banks: [
      { match: 'mcphillamy', width: 48 },
      { match: 'skyline', width: 42 },
      { match: 'griffins', width: 42 },
    ],
    bridges: [],
  },
  fuji: {
    // Alpine volcanic circuit beneath Mt. Fuji: dark cedar/pine conifers,
    // slate rock tones, distant snow-capped Mt. Fuji silhouette peak.
    theme: 'fuji', fujiPeak: true,
    treeMul: 1.25, pineShare: 0.78, treeH: 1.22, treeLat: [8, 76],
    hillH: 1.05, mountains: 8, snow: true, houses: 0.15, pond: false,
    flood: 0.35, billboards: 0.75, adBoards: 0.85, marshalM: 460, ground: 0.9,
    blimp: false,
    pitLen: 146, mainStand: 96, crowdAccent: 0.25,
    stands: [
      { match: 'tgr', width: 58, rows: 9, label: 'WEB-AC  •  TGR CORNER' },
      { match: 'advan', width: 48, rows: 8, label: 'WEB-AC  •  ADVAN HAIRPIN' },
      { match: 'panasonic', width: 54, rows: 8, label: 'WEB-AC  •  PANASONIC CORNER' },
    ],
    banks: [
      { match: '100r', width: 48 },
      { match: 'dunlop', width: 44 },
    ],
    bridges: [],
  },
  interlagos: {
    // Lush São Paulo amphitheatre bowl: vibrant tropical foliage, warm
    // gold-amber accents, suburban bowl backdrop and infield lakes.
    theme: 'interlagos',
    treeMul: 1.05, pineShare: 0.14, treeH: 1.05, treeLat: [8, 76],
    hillH: 1.05, mountains: 6, snow: false, houses: 1.0, pond: true,
    flood: 0.45, billboards: 0.85, adBoards: 0.9, marshalM: 460, ground: 1.0,
    blimp: false,
    pitLen: 136, mainStand: 88, crowdAccent: 0.35,
    stands: [
      { match: 'senna s', width: 66, rows: 10, label: 'WEB-AC  •  SENNA S' },
      { match: 'subida', width: 60, rows: 9, label: 'WEB-AC  •  SUBIDA DOS BOXES' },
      { match: 'descida', width: 52, rows: 8, label: 'WEB-AC  •  DESCIDA DO LAGO' },
      { match: 'ferradura', width: 46, rows: 7, label: 'WEB-AC  •  FERRADURA' },
    ],
    banks: [
      { match: 'curva do sol', width: 48 },
      { match: 'junção', width: 46 },
      { match: 'mergulho', width: 44 },
    ],
    bridges: [],
  },
  tsukuba: {
    // Crisp Japanese club parkland circuit: manicured trees, gentle Kanto
    // plain, compact bright paddock and low club pit garages.
    theme: 'tsukuba',
    treeMul: 0.9, pineShare: 0.28, treeH: 0.96, treeLat: [7, 56],
    hillH: 0.35, mountains: 5, snow: false, houses: 0.3, pond: false,
    flood: 0.35, billboards: 0.6, adBoards: 0.8, marshalM: 380, ground: 1.05,
    blimp: false, clubPit: true,
    pitLabel: 'WEB-AC  •  TSUKUBA  •  PIT LANE',
    pitLen: 84, mainStand: 48, crowdAccent: 0.2,
    stands: [
      { match: 'turn 1', width: 42, rows: 7, label: 'WEB-AC  •  TURN 1 HAIRPIN' },
      { match: 'final sweeper', width: 40, rows: 6, label: 'WEB-AC  •  CLUB CIRCUIT' },
    ],
    banks: [
      { match: 'dunlop', width: 40 },
      { match: 'back hairpin', width: 38 },
    ],
    bridges: [],
  },
};
function profileFor(trackDef, themeName) {
  const id = String(trackDef.id ?? '').toLowerCase();
  const ident = `${trackDef.id ?? ''} ${trackDef.name ?? ''}`.toLowerCase();
  if (id.includes('monza')) return { key: 'monza', ...PROFILES.monza };
  if (id.includes('spa')) return { key: 'spa', ...PROFILES.spa };
  if (id.includes('brands')) return { key: 'brands', ...PROFILES.brands };
  if (ident.includes('bathurst') || ident.includes('panorama')) return { key: 'bathurst', ...PROFILES.bathurst };
  if (ident.includes('fuji')) return { key: 'fuji', ...PROFILES.fuji };
  if (ident.includes('interlagos') || ident.includes('sao paulo') || ident.includes('são paulo') || ident.includes('jose carlos')) {
    return { key: 'interlagos', ...PROFILES.interlagos };
  }
  if (ident.includes('tsukuba')) return { key: 'tsukuba', ...PROFILES.tsukuba };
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
  const rawThemeName = String(
    (typeof sceneryDef === 'string' ? sceneryDef : (sceneryDef.theme ?? sceneryDef.type ?? trackDef.theme ?? 'parkland'))
  ).toLowerCase();
  const profile = profileFor(trackDef, rawThemeName);
  const themeName = profile.theme || rawThemeName;
  const base = THEMES[themeName] || THEMES[rawThemeName] || THEMES.parkland;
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
  let length = 0, cx = 0, cz = 0, cySum = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < N; i++) {
    const a = centre[i], b = centre[(i + 1) % N];
    length += Math.hypot(b.x - a.x, b.z - a.z);
    cx += a.x; cz += a.z; cySum += Number.isFinite(a.y) ? a.y : 0;
    minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x);
    minZ = Math.min(minZ, a.z); maxZ = Math.max(maxZ, a.z);
  }
  cx /= N; cz /= N;
  const centroidY = cySum / N;
  const bboxRadius = Math.max(maxX - minX, maxZ - minZ) / 2;
  if (!(length > 50)) length = 3000;

  // Ground elevation at world (x,z): prefer the circuit's terrain sampler
  // (trackObj.sampleTerrainHeight, guarded for absence / throws / non-finite),
  // else the supplied fallback (nearest centreline y / last known elevation),
  // else the circuit's mean centreline elevation.
  function groundY(x, z, fallback = 0) {
    let y = NaN;
    if (trackObj && typeof trackObj.sampleTerrainHeight === 'function') {
      try { y = trackObj.sampleTerrainHeight(x, z); } catch { y = NaN; }
    }
    if (Number.isFinite(y)) return y;
    if (Number.isFinite(fallback)) return fallback;
    return centroidY;
  }
  // Elevation of the nearest sampled centreline point (fallback for far
  // scatter such as treelines and the horizon rings).
  function nearestCentreY(x, z) {
    let best = Infinity, y = centroidY;
    for (let i = 0; i < N; i++) {
      const s = centre[i];
      const dx = x - s.x, dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; if (Number.isFinite(s.y)) y = s.y; }
    }
    return y;
  }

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
    trunk: track(new THREE.CylinderGeometry(qScale < 0.5 ? 0.36 : 0.32, 0.5, 1, qScale < 0.5 ? 5 : 7, 1)),
    pineTier: track(buildPineTierGeometry(qScale < 0.5 ? 5 : 8)),
    puff: track(buildPuffGeometry(qScale < 0.5 ? 5 : 7, qScale < 0.5 ? 4 : 5)),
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
    if (o.map) track(o.map);
    if (o.emissiveMap) track(o.emissiveMap);
    const key = `${color}|${o.rough ?? 0.92}|${o.metal ?? 0}|${o.flat ? 1 : 0}|${o.emissive ?? ''}|${o.ei ?? 0}|${o.side ?? ''}|${o.map ? o.map.uuid : ''}|${o.opacity ?? 1}${o.foliage ? '|f' : ''}${o.vertexColors ? '|vc' : ''}`;
    if (!matCache.has(key)) {
      const material = track(new THREE.MeshStandardMaterial({
        color: toColor(color, 0xffffff), roughness: o.rough ?? 0.92, metalness: o.metal ?? 0,
        flatShading: !!o.flat, map: o.map || null,
        vertexColors: !!o.vertexColors,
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
    length, centroid: { x: cx, z: cz }, centroidY, bboxRadius, centre,
    frameAt, place, isClear, centreDist, findCorners, obstacles,
    groundY, nearestCentreY,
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

// Trees: tapered bark trunks + multi-tiered conifers (3 stacked tapered pine
// tiers with dark interior underside shade) + deciduous/park crowns built from
// asymmetric clusters of soft canopy puffs. Everything is instanced with
// per-tree/per-puff tint; LOD follows qScale (fewer puffs + lower segment
// shared geometry at low quality). Grounded per tree via ctx.groundY.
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
  const { rng, theme, GEO, mat, instanced, tint, isClear, groundY, centroidY } = ctx;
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

  const lowDetail = ctx.qScale < 0.5;
  const shade = (hex, f) => {
    const c = toColor(hex, 0xffffff);
    c.r = clamp(c.r * f, 0, 1); c.g = clamp(c.g * f, 0, 1); c.b = clamp(c.b * f, 0, 1);
    return c.getHex();
  };
  const trunks = [], tiers = [], puffs = [];
  for (const s of spots) {
    const scale = rng.range(0.75, 1.5) * (prof.treeH ?? 1);
    const ry = rng() * Math.PI * 2;
    const trunkH = rng.range(1.8, 2.8) * scale;
    const gy = groundY(s.x, s.z, s.y ?? centroidY);
    // Bury the root collar so sloping terrain never exposes a floating trunk.
    const sink = 0.35 + 0.25 * scale;
    const trunkLen = trunkH + sink;
    const tw = rng.range(0.82, 1.18);
    trunks.push({
      x: s.x, y: gy + (trunkH - sink) / 2, z: s.z, ry,
      sx: 0.46 * scale * tw, sy: trunkLen, sz: 0.46 * scale * tw,
      color: tint(theme.trunk, 0.18),
    });
    const roll = rng();
    const pineShare = prof.pineShare ?? theme.pineShare;
    if (roll < pineShare) {
      // Conifer: three stacked tapered tiers with drooping skirts and a dark
      // interior underside (vertex-coloured pineTier geometry).
      const base = gy + trunkH * 0.5;
      const h = rng.range(6.2, 9.2) * scale;
      const r = rng.range(2.2, 3.25) * scale;
      const pineCol = theme.pine;
      tiers.push({
        x: s.x, y: base + h * 0.16, z: s.z, ry,
        sx: r * 2.0, sy: h * 0.48, sz: r * 2.0,
        color: shade(tint(pineCol, 0.15), 0.86),
      });
      tiers.push({
        x: s.x + rng.gauss() * r * 0.16, y: base + h * 0.42, z: s.z + rng.gauss() * r * 0.16,
        ry: ry + 0.55, rx: rng.gauss() * 0.035,
        sx: r * 1.42, sy: h * 0.44, sz: r * 1.42,
        color: tint(pineCol, 0.16),
      });
      tiers.push({
        x: s.x + rng.gauss() * r * 0.1, y: base + h * 0.69, z: s.z + rng.gauss() * r * 0.1,
        ry: ry + 1.25, rx: rng.gauss() * 0.04,
        sx: r * 0.84, sy: h * 0.38, sz: r * 0.84,
        color: shade(tint(pineCol, 0.14), 1.1),
      });
    } else {
      // Deciduous / park tree: asymmetric multi-puff crown. Tall oval for
      // park trees, wider spreading cluster for broadleaf trees.
      const tall = roll > pineShare + 0.55;
      const r = (tall ? rng.range(1.65, 2.5) : rng.range(2.0, 3.15)) * scale;
      const crownY = gy + trunkH + r * (tall ? 0.72 : 0.56);
      const baseCol = rng.pick(theme.canopy);
      const nPuffs = lowDetail ? (tall ? 2 : 3) : (tall ? 3 : 4 + (rng() < 0.5 ? 1 : 0));
      const squeeze = tall ? 0.74 : 1.0;
      puffs.push({
        x: s.x, y: crownY, z: s.z, ry,
        sx: r * 2.0 * squeeze, sy: r * (tall ? 1.95 : 1.72), sz: r * 2.0 * squeeze,
        color: tint(baseCol, 0.14),
      });
      for (let k = 0; k < nPuffs; k++) {
        const ang = ry + (k / nPuffs) * Math.PI * 2 + rng.gauss() * 0.35;
        const dist = r * rng.range(0.52, 0.88) * squeeze;
        const up = rng.range(-0.32, 0.52) * r;
        const pr = r * rng.range(0.62, 0.86);
        const col = k % 3 === 1 ? rng.pick(theme.canopy) : baseCol;
        // Lower puffs sit in the crown's own shade, top puffs catch the sun.
        const lit = up < -0.05 ? 0.86 : (up > 0.22 ? 1.07 : 0.96);
        puffs.push({
          x: s.x + Math.cos(ang) * dist, y: crownY + up + r * 0.16, z: s.z + Math.sin(ang) * dist,
          ry: ry + k * 1.3 + rng.gauss() * 0.4, rx: rng.gauss() * 0.12, rz: rng.gauss() * 0.12,
          sx: pr * 2.0 * (tall ? 0.9 : 1.0), sy: pr * (tall ? 1.5 : 1.25), sz: pr * 2.0 * (tall ? 0.9 : 1.0),
          color: shade(tint(col, 0.15), lit),
        });
      }
    }
  }
  const white = 0xffffff;
  // 3 instanced draws total (trunks / conifer tiers / canopy puffs) — down
  // from 7 before, and no shadow-map cost added.
  instanced(group, GEO.trunk, mat(white, { rough: 0.95 }), trunks);
  const leafVC = mat(white, { rough: 0.88, foliage: true, vertexColors: true });
  instanced(group, GEO.pineTier, leafVC, tiers);
  const leaf = mat(white, { rough: 0.88, foliage: true });
  instanced(group, GEO.puff, leaf, puffs);
  return spots.length;
}

// Bushes/hedges, grass tufts, flower flecks and rocks — ground-level life
// for the chase camera, all instanced.
function buildGroundCover(ctx, group) {
  const { rng, theme, GEO, mat, instanced, tint, groundY, centroidY } = ctx;
  const stats = {};

  const gMul = ctx.profile.ground ?? 1;
  const bushes = scatterPoints(ctx, ctx.count(340 * gMul), 5, 42, { bias: 1.8 }).map((p) => {
    const r = rng.range(0.7, 1.7);
    const gy = groundY(p.x, p.z, p.y ?? centroidY);
    return {
      x: p.x, y: gy + r * 0.42 - 0.12, z: p.z, ry: rng() * 6.28,
      sx: r * 2, sy: r * 1.05, sz: r * 2, color: tint(theme.bush, 0.2),
    };
  });
  const leaf = mat(0xffffff, { rough: 0.9, foliage: true });
  instanced(group, GEO.puff, leaf, bushes);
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
      const gy = groundY(p.x, p.z, p.y ?? centroidY);
      hedges.push({
        x: p.x, y: gy + 0.52, z: p.z, ry: p.yawAlong,
        sx: 2.9, sy: 1.15, sz: 1.5, color: tint(theme.bush, 0.12),
      });
    }
  }
  instanced(group, GEO.box, leaf, hedges);
  stats.hedges = hedges.length;

  const tufts = scatterPoints(ctx, ctx.count(520 * gMul), 4.5, 30, { bias: 2 }).map((p) => {
    const s = rng.range(0.5, 1.15);
    const gy = groundY(p.x, p.z, p.y ?? centroidY);
    return {
      x: p.x, y: gy + s * 0.32 - 0.04, z: p.z, ry: rng() * 6.28,
      sx: s, sy: s * 0.75, sz: s, color: tint(theme.tuft, 0.22),
    };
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
      const gy = groundY(x, z, c.y ?? centroidY);
      flowers.push({ x, y: gy + 0.2, z, sx: 0.34, sy: 0.3, sz: 0.34, color: tint(col, 0.1) });
    }
  }
  instanced(group, GEO.sphere, mat(0xffffff, { rough: 0.85 }), flowers);
  stats.flowers = flowers.length;

  const rocks = scatterPoints(ctx, ctx.count(170), 5, 70, { bias: 1.4 }).map((p) => {
    const s = rng.range(0.5, 2.6) * (rng() < 0.08 ? 2.2 : 1); // occasional boulder
    const gy = groundY(p.x, p.z, p.y ?? centroidY);
    return {
      x: p.x, y: gy + s * 0.18, z: p.z, ry: rng() * 6.28, rx: rng.gauss() * 0.35, rz: rng.gauss() * 0.35,
      sx: s * rng.range(0.8, 1.4), sy: s * rng.range(0.55, 0.9), sz: s, color: tint(theme.rock, 0.16),
    };
  });
  instanced(group, GEO.rock, mat(0xffffff, { flat: true, rough: 1 }), rocks);
  stats.rocks = rocks.length;
  return stats;
}

/* ------------------------------------------------------ houses and blocks */

function buildHouses(ctx, group) {
  const { rng, theme, GEO, mat, instanced, tint, isClear, groundY, centroidY } = ctx;
  const bodies = [], roofs = [], chimneys = [], blocks = [], foundations = [];
  // Light wall backgrounds so per-instance house colours tint the walls.
  const winTex = ctx.track(windowTexture(rng, 6, 3, 0.18, '#e9e2d2'));
  const blockTex = ctx.track(windowTexture(rng, 10, 8, 0.3, '#dfe2e6'));

  // Terrain under a rotated rectangular footprint: returns lowest / highest
  // sampled elevation so the building seats level on its highest corner and a
  // concrete foundation plinth reaches below the lowest one.
  function seatFootprint(x, z, ry, w, d, fallback) {
    const cos = Math.cos(ry), sin = Math.sin(ry);
    let lo = Infinity, hi = -Infinity;
    for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) {
      const lx = u * (w + 0.9), lz = v * (d + 0.9);
      const gy = groundY(x + lx * cos + lz * sin, z - lx * sin + lz * cos, fallback);
      if (gy < lo) lo = gy;
      if (gy > hi) hi = gy;
    }
    return { lo, hi };
  }

  // Village clusters well away from the circuit + a few lone farmhouses.
  const clusters = scatterPoints(ctx, ctx.themeName === 'urban' ? 5 : 4, 55, 165, { bias: 1 });
  const wanted = ctx.count((ctx.themeName === 'urban' ? 46 : 38) * (ctx.profile.houses ?? 1));
  let guard = wanted * 6;
  while (bodies.length + blocks.length < wanted && clusters.length && guard-- > 0) {
    const c = rng.pick(clusters);
    const x = c.x + rng.gauss() * 55, z = c.z + rng.gauss() * 55;
    if (!isClear(x, z, 12)) continue;
    const fallback = c.y ?? centroidY;
    const ry = rng() * Math.PI; // streets roughly aligned, jittered
    const isBlock = rng() < (ctx.themeName === 'urban' ? 0.4 : 0.14);
    const w = isBlock ? rng.range(16, 26) : rng.range(8, 14);
    const h = isBlock ? rng.range(15, 30) : rng.range(4.5, 8);
    const d = isBlock ? rng.range(12, 18) : rng.range(7, 11);
    const { lo, hi } = seatFootprint(x, z, ry, w, d, fallback);
    const baseY = hi + 0.02;               // level floor above the highest corner
    const footTop = baseY + 0.05;
    const footBottom = lo - 1.1;           // skirt buried below the lowest corner
    foundations.push({
      x, y: (footTop + footBottom) / 2, z, ry,
      sx: w + 0.7, sy: footTop - footBottom, sz: d + 0.7,
      color: tint(0x929598, 0.06),
    });
    if (isBlock) {                                                // apartment block
      blocks.push({ x, y: baseY + h / 2, z, ry, sx: w, sy: h, sz: d, color: tint(rng.pick(theme.house), 0.08) });
      roofs.push({ x, y: baseY + h + 0.4, z, ry, sx: w * 1.02, sy: 0.8, sz: d * 1.02, color: tint(0x4a5058, 0.1), flat: true });
    } else {                                                      // house + pitched roof
      bodies.push({ x, y: baseY + h / 2, z, ry, sx: w, sy: h, sz: d, color: tint(rng.pick(theme.house), 0.07) });
      const rh = rng.range(2.2, 3.8);
      roofs.push({ x, y: baseY + h + rh / 2 - 0.15, z, ry: ry + Math.PI / 4, sx: w * 1.02, sy: rh, sz: d * 1.02, color: tint(rng.pick(theme.roof), 0.1) });
      if (rng() < 0.6) chimneys.push({ x: x + rng.gauss() * w * 0.25, y: baseY + h + rh * 0.72, z: z + rng.gauss() * d * 0.25, ry, sx: 0.8, sy: 1.8, sz: 0.8, color: 0x9c6b58 });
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
  instanced(group, GEO.box, mat(0xffffff, { rough: 0.95 }), foundations, { receive: true });
  return bodies.length + blocks.length;
}

/* --------------------------------------------------- hills and mountains */

// Deterministic harmonic ridge profile over the full 360° circle (integer
// frequencies keep the wrap seamless; no random tables / textures needed).
function makeRidgeProfile(rng, octaves = 5) {
  const waves = [];
  for (let k = 0; k < octaves; k++) {
    const freq = Math.pow(2, k) + (k === 0 ? 0 : 1); // 1, 3, 5, 9, 17
    waves.push({ f: freq, a: 1 / Math.pow(1.72, k), p: rng() * Math.PI * 2 });
  }
  const total = waves.reduce((s, w) => s + w.a, 0) || 1;
  return (angle) => {
    let v = 0;
    for (const w of waves) v += Math.sin(angle * w.f + w.p) * w.a;
    return v / total; // -1..1
  };
}

// One continuous 360° sculpted ridge skirt: a radial heightfield ring with
// buried inner/outer feet, multi-frequency peaks, smooth vertex normals and
// per-vertex theme colour fading into atmospheric haze. 1 mesh, 1 draw call.
function buildHorizonRing(ctx, group, o) {
  const { centroid, groundY, nearestCentreY, mat, track, qScale } = ctx;
  const angSeg = Math.max(64, Math.round(o.angSeg * (qScale < 0.3 ? 0.62 : qScale < 0.6 ? 0.8 : 1)));
  const rows = Math.max(4, Math.round(o.rows * (qScale < 0.3 ? 0.62 : qScale < 0.6 ? 0.82 : 1)));
  const cols = angSeg + 1; // duplicated seam column for clean wrap
  const profile = makeRidgeProfile(o.rng, 5);
  const spur = makeRidgeProfile(o.rng, 4);

  // Circuit reference elevations: mean centreline + median of the terrain
  // sampled under the ring so elevated circuits (Spa, Laguna Seca, RBR…)
  // seat ridges relative to their own elevation, never at world y = 0.
  const centreYs = ctx.centre.map((s) => (Number.isFinite(s.y) ? s.y : 0)).sort((a, b) => a - b);
  const centreMedianY = centreYs[Math.floor(centreYs.length / 2)] || 0;
  const footSamples = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const r = o.innerR + (o.outerR - o.innerR) * 0.16;
    const x = centroid.x + Math.cos(a) * r, z = centroid.z + Math.sin(a) * r;
    footSamples.push(groundY(x, z, Math.max(nearestCentreY(x, z), centreMedianY)));
  }
  footSamples.sort((a, b) => a - b);
  const medianY = footSamples[Math.floor(footSamples.length / 2)];

  // Normalise the harmonic peaks over the sampled ring, then shape them.
  const raw = new Float32Array(angSeg);
  let pMin = Infinity, pMax = -Infinity;
  for (let i = 0; i < angSeg; i++) {
    const v = profile((i / angSeg) * Math.PI * 2);
    raw[i] = v;
    if (v < pMin) pMin = v;
    if (v > pMax) pMax = v;
  }
  const peaks = new Float32Array(angSeg);
  for (let i = 0; i < angSeg; i++) {
    // Clamp before the fractional power: Float32 storage can round a value a
    // hair below pMin, and pow(negative, non-integer) would poison the vertex.
    const t = pMax > pMin ? clamp((raw[i] - pMin) / (pMax - pMin), 0, 1) : 0.5;
    peaks[i] = o.minH + (o.maxH - o.minH) * Math.pow(t, o.sharpness ?? 1.25);
  }

  // Radial split: row `crestRow` is the crest, inner rows climb to it, outer
  // rows fall away behind it. Feet are buried `skirtDrop` below local ground.
  const crestRow = Math.max(2, Math.min(rows - 2, Math.round(rows * 0.58)));
  const crestFrac = crestRow / rows;
  const skirtDrop = o.skirtDrop ?? 12;
  const vCount = cols * (rows + 1);
  const positions = new Float32Array(vCount * 3);
  const colors = new Float32Array(vCount * 3);
  const indices = [];
  const tmp = new THREE.Color(), cBase = new THREE.Color();
  const cAlt = new THREE.Color(o.altColor);
  const cHaze = new THREE.Color(o.hazeColor);
  const cSnow = new THREE.Color(o.snowColor ?? 0xf2f7fc);
  const palette = o.palette.map((c) => toColor(c, 0x808080));
  const hazeLo = o.hazeAmt[0], hazeHi = o.hazeAmt[1];
  const crestRadJitter = 0.015;

  for (let i = 0; i < cols; i++) {
    const ii = i % angSeg;
    const a = (ii / angSeg) * Math.PI * 2;
    const cosA = Math.cos(a), sinA = Math.sin(a);
    const innerX = centroid.x + cosA * o.innerR, innerZ = centroid.z + sinA * o.innerR;
    const sampledFoot = groundY(innerX, innerZ, Math.max(medianY, nearestCentreY(innerX, innerZ)));
    // Floor relative to the circuit so a flat far-field sampler can never
    // drop the ring tens of metres below an elevated circuit.
    const footY = Math.max(sampledFoot, centreMedianY - 55);
    const peak = peaks[ii];
    for (let j = 0; j <= rows; j++) {
      const s = j / rows;
      const u = s <= crestFrac
        ? Math.pow(clamp(s / crestFrac, 0, 1), o.risePower ?? 1.55)
        : Math.pow(clamp((1 - s) / (1 - crestFrac), 0, 1), o.fallPower ?? 0.95);
      const radialJitter = 1 + crestRadJitter * spur(a * 1.6 + s * 3.0);
      const radius = o.innerR + (o.outerR - o.innerR) * clamp(s * radialJitter, 0, 1);
      const x = centroid.x + cosA * radius, z = centroid.z + sinA * radius;
      // Bury both feet and blend the skirt up into the visible slope.
      const emerge = s <= 0 ? 0 : Math.min(1, s / 0.2);
      const buried = 1 - emerge * emerge * (3 - 2 * emerge);
      const spurMul = 1 + 0.085 * spur(a * 2.1 + s * 2.6)
        * Math.sin(Math.PI * clamp(s / Math.max(crestFrac, 1e-3), 0, 1) * 0.5);
      const y = footY + peak * u * spurMul - skirtDrop * buried;
      const idx = (j * cols + i) * 3;
      positions[idx] = x; positions[idx + 1] = y; positions[idx + 2] = z;

      // Vertex colour: palette gradient, lit crest / shaded foot, rock bands,
      // optional snow-dusted crest, then atmospheric haze toward the horizon.
      const hn = clamp((y - footY) / Math.max(peak, 1), 0, 1);
      const rFrac = clamp((radius - o.innerR) / Math.max(o.outerR - o.innerR, 1), 0, 1);
      const patch = 0.5 + 0.5 * Math.sin(a * 9.0 + s * 13.0 + o.seedPhase);
      const patch2 = 0.5 + 0.5 * Math.sin(a * 23.0 - s * 9.0 + o.seedPhase * 1.7);
      const pick = palette[(ii * 3 + (patch > 0.58 ? 1 : 0) + (patch2 > 0.72 ? 1 : 0)) % palette.length];
      cBase.copy(palette[ii % palette.length]).lerp(pick, 0.42 + 0.34 * patch);
      const light = 0.72 + 0.38 * Math.pow(hn, 0.8) + 0.08 * (patch2 - 0.5);
      tmp.copy(cBase).multiplyScalar(light);
      if (peak > o.maxH * 0.5) {
        const rockMix = clamp((hn - 0.52) * 1.6, 0, 1) * (0.32 + 0.4 * patch2);
        tmp.lerp(cAlt, rockMix);
      }
      if (o.snow && peak > o.minH * 1.15) {
        const snowMix = clamp((hn - 0.60) / 0.25, 0, 1) * (0.58 + 0.42 * patch);
        tmp.lerp(cSnow, snowMix * 0.86);
      }
      const haze = clamp(hazeLo + (hazeHi - hazeLo) * (0.42 * hn + 0.58 * rFrac), 0, 0.92);
      tmp.lerp(cHaze, haze);
      colors[idx] = tmp.r; colors[idx + 1] = tmp.g; colors[idx + 2] = tmp.b;
    }
  }
  // Inward-facing triangles (camera sits inside the ring).
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < angSeg; i++) {
      const a = j * cols + i, b = a + 1, c = (j + 1) * cols + i, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Average the duplicated seam column normals so the wrap is invisible.
  const nAttr = geo.getAttribute('normal');
  for (let j = 0; j <= rows; j++) {
    const a = j * cols, b = j * cols + angSeg;
    const nx = nAttr.getX(a) + nAttr.getX(b), ny = nAttr.getY(a) + nAttr.getY(b), nz = nAttr.getZ(a) + nAttr.getZ(b);
    const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
    nAttr.setXYZ(a, nx * inv, ny * inv, nz * inv);
    nAttr.setXYZ(b, nx * inv, ny * inv, nz * inv);
  }
  geo.computeBoundingSphere();
  const material = mat(0xffffff, { vertexColors: true, rough: 1 });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = o.name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  group.add(mesh);
  return { mesh, triangles: indices.length / 3 };
}

// Iconic distant snow-capped Mt. Fuji stratovolcano silhouette peak, placed
// beyond the outer horizon mountain ring and grounded relative to circuit
// median elevation. Smooth concave multi-segment profile with recessed crater
// rim and soft directional atmospheric snow-cap vertex colouring.
function buildMtFujiPeak(ctx, group, R, innerR2, outerR2, hazeColor) {
  const { centroid, mat, track, qScale } = ctx;
  const radSeg = qScale < 0.3 ? 48 : 72;
  const rings = qScale < 0.3 ? 16 : 24;
  const cols = radSeg + 1; // duplicated seam column for clean normal wrap

  const centreYs = ctx.centre.map((s) => (Number.isFinite(s.y) ? s.y : 0)).sort((a, b) => a - b);
  const centreMedianY = centreYs[Math.floor(centreYs.length / 2)] || 0;

  // Frame Mt. Fuji beyond the outer horizon ridge, slightly left of +X so it
  // towers across the main straight vista while staying inside camera.far (4000 m).
  const peakAngle = -0.35;
  const dist = Math.min(outerR2 + 340, 2320);
  const px = centroid.x + Math.cos(peakAngle) * dist;
  const pz = centroid.z + Math.sin(peakAngle) * dist;
  const baseR = 920;
  const craterR = 112;
  const height = 880;
  const skirtDrop = 60;
  const baseY = centreMedianY - 55;

  const sideVerts = cols * (rings + 1);
  const craterCenterIdx = sideVerts;
  const vCount = sideVerts + 1;
  const positions = new Float32Array(vCount * 3);
  const colors = new Float32Array(vCount * 3);
  const indices = [];

  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    // Concave hyperbolic volcanic silhouette tapering to a broad crater rim.
    const rProfile = craterR + (baseR - craterR) * Math.pow(1 - t, 1.85);
    const emerge = t <= 0 ? 0 : Math.min(1, t / 0.14);
    const buried = 1 - emerge * emerge * (3 - 2 * emerge);
    const flankMask = Math.sin(Math.PI * t) * (1 - t * 0.65);
    for (let i = 0; i < cols; i++) {
      const ii = i % radSeg;
      const a = (ii / radSeg) * Math.PI * 2;
      const ridge = 0.026 * Math.sin(a * 7 + 0.6) + 0.015 * Math.sin(a * 13 - 1.2) + 0.008 * Math.sin(a * 19 + 2.1);
      const r = rProfile * (1 + ridge * flankMask);
      const rimRipple = t > 0.85 ? (t - 0.85) / 0.15 * (4.2 * Math.sin(a * 3 + 0.4) + 2.4 * Math.sin(a * 5 - 0.9)) : 0;
      const y = baseY + height * t - skirtDrop * buried + rimRipple;
      const idx = (j * cols + i) * 3;
      positions[idx] = px + Math.cos(a) * r;
      positions[idx + 1] = y;
      positions[idx + 2] = pz + Math.sin(a) * r;
    }
  }
  positions[craterCenterIdx * 3] = px;
  positions[craterCenterIdx * 3 + 1] = baseY + height - 24;
  positions[craterCenterIdx * 3 + 2] = pz;

  // Outward-facing flank quads (a0 -> c0 -> b0, b0 -> c0 -> d0).
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < radSeg; i++) {
      const a0 = j * cols + i;
      const b0 = a0 + 1;
      const c0 = (j + 1) * cols + i;
      const d0 = c0 + 1;
      indices.push(a0, c0, b0, b0, c0, d0);
    }
  }
  // Recessed caldera cap so elevated cameras never see an open rim.
  const rimRow = rings * cols;
  for (let i = 0; i < radSeg; i++) {
    indices.push(rimRow + i, craterCenterIdx, rimRow + i + 1);
  }

  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Average duplicated seam column normals for seamless lighting wrap.
  const nAttr = geo.getAttribute('normal');
  for (let j = 0; j <= rings; j++) {
    const a = j * cols;
    const b = j * cols + radSeg;
    const nx = nAttr.getX(a) + nAttr.getX(b);
    const ny = nAttr.getY(a) + nAttr.getY(b);
    const nz = nAttr.getZ(a) + nAttr.getZ(b);
    const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
    nAttr.setXYZ(a, nx * inv, ny * inv, nz * inv);
    nAttr.setXYZ(b, nx * inv, ny * inv, nz * inv);
  }

  const cBaseLo = new THREE.Color(0x3f4e5b);
  const cBaseHi = new THREE.Color(0x526273);
  const cSnowLit = new THREE.Color(0xf4f8fc);
  const cSnowShade = new THREE.Color(0xc9d9ea);
  const cCrater = new THREE.Color(0x6e7b88);
  const cHaze = new THREE.Color(hazeColor);
  const tmp = new THREE.Color();
  const tmpSnow = new THREE.Color();
  const sunX = 0.42, sunY = 0.64, sunZ = -0.64;

  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    for (let i = 0; i < cols; i++) {
      const ii = i % radSeg;
      const a = (ii / radSeg) * Math.PI * 2;
      const vIdx = j * cols + i;
      const nx = nAttr.getX(vIdx), ny = nAttr.getY(vIdx), nz = nAttr.getZ(vIdx);
      const sunDot = clamp(nx * sunX + ny * sunY + nz * sunZ, 0, 1);
      const lit = 0.56 + 0.52 * sunDot;

      // Iconic undulating snow fingers descending the volcanic gullies.
      const snowLine = 0.49 + 0.075 * Math.sin(a * 7 + 0.8)
        + 0.045 * Math.sin(a * 13 - 1.1) + 0.025 * Math.sin(a * 21 + 2.4);
      const snowMix = clamp((t - (snowLine - 0.13)) / 0.24, 0, 1);
      const smoothSnow = snowMix * snowMix * (3 - 2 * snowMix);

      tmp.copy(cBaseLo).lerp(cBaseHi, clamp(t * 1.4, 0, 1)).multiplyScalar(lit);
      tmpSnow.copy(cSnowShade).lerp(cSnowLit, clamp(0.18 + sunDot * 0.92, 0, 1));
      tmp.lerp(tmpSnow, smoothSnow * 0.95);

      const baseFade = clamp((0.36 - t) / 0.36, 0, 1);
      const haze = clamp(0.14 + baseFade * baseFade * 0.38, 0, 0.6);
      tmp.lerp(cHaze, haze);

      const cIdx = vIdx * 3;
      colors[cIdx] = tmp.r;
      colors[cIdx + 1] = tmp.g;
      colors[cIdx + 2] = tmp.b;
    }
  }
  tmp.copy(cCrater).lerp(cHaze, 0.28);
  colors[craterCenterIdx * 3] = tmp.r;
  colors[craterCenterIdx * 3 + 1] = tmp.g;
  colors[craterCenterIdx * 3 + 2] = tmp.b;

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  const material = mat(0xffffff, { vertexColors: true, rough: 0.96 });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'mt-fuji-peak';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  group.add(mesh);
  return 1;
}

function buildHorizon(ctx, group) {
  const { rng, theme, instanced, tint, centroid, bboxRadius, groundY, nearestCentreY, themeName, profile } = ctx;
  const R = Math.max(bboxRadius, 260);
  const hazeColor = theme.haze ?? (themeName === 'desert' ? 0xd9c6a4
    : themeName === 'coastal' ? 0xc4d6de
      : themeName === 'urban' ? 0xbfcdd8 : 0xb7cde2);
  const hasMountains = (profile.mountains ?? (themeName === 'alpine' ? 10 : 7)) > 0;
  const hillScale = (profile.hillH ?? 1) * (themeName === 'desert' ? 0.72 : 1);
  const mtnRaw = profile.mountains ?? (themeName === 'alpine' ? 10 : 7);
  const mtnScale = clamp(mtnRaw / 10, 0.4, 1.35) * (themeName === 'alpine' ? 1.28 : themeName === 'desert' ? 0.95 : 1);

  // Ring 1 — closer foothills: sculpted rolling ridge seated on local terrain.
  buildHorizonRing(ctx, group, {
    name: 'horizon-foothills',
    innerR: R + 70, outerR: R + Math.min(390, 120 + R * 0.45),
    minH: 20 * hillScale, maxH: 96 * hillScale,
    risePower: 1.35, fallPower: 1.0, sharpness: 1.1, skirtDrop: 10,
    palette: theme.hill, altColor: theme.rock, hazeColor,
    hazeAmt: [0.16, 0.38], snow: false,
    seedPhase: 0.7, rng, angSeg: 152, rows: 10,
  });

  // Ring 2 — taller distant mountain ridge (always present; lower + softer on
  // profiles that previously had zero cone mountains so the horizon is never
  // an empty flat line). Snow-dusted crests on snow-capable themes.
  const innerR2 = R + Math.max(360, 300);
  const outerR2 = Math.min(2900, innerR2 + Math.max(700, R * 0.8));
  buildHorizonRing(ctx, group, {
    name: 'horizon-mountains',
    innerR: innerR2, outerR: outerR2,
    minH: (hasMountains ? 118 : 74) * mtnScale,
    maxH: (hasMountains ? 310 : 152) * mtnScale,
    risePower: 1.7, fallPower: 1.05, sharpness: 1.5, skirtDrop: 14,
    palette: [theme.mountain, theme.mountain, theme.hill[0], theme.rock],
    altColor: theme.rock, hazeColor,
    hazeAmt: [0.38, 0.72], snow: !!profile.snow && hasMountains,
    seedPhase: 2.3, rng, angSeg: 168, rows: 12,
  });

  // Iconic Mt. Fuji volcanic cone silhouette (only on the Fuji circuit).
  const fujiPeak = profile.fujiPeak ? buildMtFujiPeak(ctx, group, R, innerR2, outerR2, hazeColor) : 0;

  // Distant tree-line silhouettes between circuit and foothills (2-tier
  // instanced conifers, grounded on terrain elevation via groundY).
  const lineLow = [], lineHigh = [];
  const lineCount = ctx.count(260 * (ctx.profile.treeMul ?? 1));
  for (let i = 0; i < lineCount; i++) {
    const a = rng() * Math.PI * 2, dist = R + rng.range(80, 190);
    const x = centroid.x + Math.cos(a) * dist, z = centroid.z + Math.sin(a) * dist;
    if (ctx.centreDist(x, z) < ctx.barrier + 34) continue;
    const gy = groundY(x, z, nearestCentreY(x, z));
    const h = rng.range(9, 17) * (ctx.profile.treeH ?? 1);
    const r = h * rng.range(0.27, 0.34);
    lineLow.push({
      x, y: gy + h * 0.28, z, ry: rng() * 6.28,
      sx: r * 2, sy: h * 0.62, sz: r * 2, color: tint(theme.pine, 0.17),
    });
    lineHigh.push({
      x: x + rng.gauss() * 0.35, y: gy + h * 0.70, z: z + rng.gauss() * 0.35, ry: rng() * 6.28,
      sx: r * 1.36, sy: h * 0.56, sz: r * 1.36, color: tint(theme.pine, 0.15),
    });
  }
  const lineMat = ctx.mat(0xffffff, { rough: 0.9, foliage: true, vertexColors: true });
  instanced(group, ctx.GEO.pineTier, lineMat, lineLow);
  instanced(group, ctx.GEO.pineTier, lineMat, lineHigh);
  return { hills: 2, mountains: 2, treeline: lineLow.length, horizonRings: 2, ...(fujiPeak ? { fujiPeak } : {}) };
}

// A pond with a sandy rim, if a clear spot exists away from the circuit.
function buildPond(ctx, group) {
  if (ctx.themeName === 'desert' || ctx.profile.pond === false) return 0;
  const { rng, theme, GEO, mat, mesh, groundY, centroidY } = ctx;
  const spots = scatterPoints(ctx, 6, 42, 95, { bias: 1 });
  for (const p of spots) {
    const r = rng.range(15, 27);
    if (!ctx.isClear(p.x, p.z, r * 0.75)) continue;
    const gy = groundY(p.x, p.z, p.y ?? centroidY);
    mesh(group, GEO.disc, mat(theme.sand, { rough: 1 }), p.x, gy + 0.03, p.z, r * 2.25, r * 1.8, 1, { rx: -Math.PI / 2, ry: rng() * 3 });
    mesh(group, GEO.disc, mat(0x2a6b9c, { rough: 0.12, metal: 0.25 }), p.x, gy + 0.09, p.z, r * 2, r * 1.58, 1, { rx: -Math.PI / 2 });
    ctx.obstacles.push({ x: p.x, z: p.z, r: r * 1.05 });
    return 1;
  }
  return 0;
}

/* --------------------------------------------------------- grandstands */

// Local space: +X along track, +Z away from track, front faces -Z.
// Podium + stepped seating + rear VIP glazed suite + cantilevered trussed
// roof; grounded on a level concrete foundation pad (footprint consumed by
// placeStructure -> seatStructureOnTerrain).
function buildGrandstand(ctx, { width = 72, rows = 10, label = 'WEB-AC  •  GRAND PRIX' } = {}) {
  const { rng, theme, GEO, mat, mesh, box, instanced, tint } = ctx;
  const g = new THREE.Group();
  const rowDepth = 1.15, rowH = 0.78;
  const depth = rows * rowDepth + 3, topY = 2.2 + rows * rowH;
  const concrete = mat(0xb8bcc2, { rough: 0.95 });
  const structure = mat(0x343b44, { rough: 0.62, metal: 0.42 });
  const whiteTrim = mat(0xeef1f4, { rough: 0.55, metal: 0.15 });
  const accentMat = mat(theme.accent, { rough: 0.6 });
  const glazing = mat(0x24425a, { rough: 0.14, metal: 0.55, emissive: 0x8fc4e8, ei: 0.12 });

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
  // Glazed upper VIP / hospitality suite on a rear deck, behind the top row
  // so no spectator is clipped; own white canopy overhangs the back.
  const vipW = width * 0.84, vipH = 3.1, vipD = 4.4;
  const vipZ = depth - 0.2;
  const vipDeckTop = topY + 0.35;
  box(g, concrete, vipW + 0.9, 0.36, vipD + 0.9, 0, topY + 0.17, vipZ, { cast: true, receive: true });
  box(g, glazing, vipW, vipH, vipD, 0, vipDeckTop + vipH / 2, vipZ, { cast: true });
  box(g, whiteTrim, vipW + 1.0, 0.26, vipD + 1.1, 0, vipDeckTop + vipH + 0.13, vipZ, { cast: true });
  const mullions = [];
  const mullN = Math.max(4, Math.round(vipW / 5.4));
  for (let i = 0; i <= mullN; i++) {
    mullions.push({
      x: -vipW / 2 + (i / mullN) * vipW,
      y: vipDeckTop + vipH / 2, z: vipZ - vipD / 2 - 0.05,
      sx: 0.16, sy: vipH, sz: 0.14, color: 0x26303a,
    });
  }
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.5, metal: 0.4 }), mullions);

  // Cantilever roof on rear columns, tilted down towards the track, with a
  // dark gutter beam + accent fascia and dark structural truss arms/struts.
  const roofY = topY + 4.6;
  const colXs = [];
  for (let x = -width / 2 + 4; x <= width / 2 - 3; x += 9) {
    colXs.push(x);
    mesh(g, GEO.cyl, structure, x, roofY / 2, depth - 2.6, 0.55, roofY, 0.55, { cast: true });
  }
  box(g, whiteTrim, width + 5, 0.4, depth + 5, 0, roofY, depth / 2 - 2.6, { rx: 0.07, cast: true });
  // All slim facade pinstripes / trims in one instanced draw (per-instance
  // colour): side-wall pinstripes, VIP accent + transom, roof gutter + fascia.
  const trim = [
    { x: -(width / 2 + 0.31), y: 1.1, z: depth / 2 - 1.5, sx: 0.08, sy: 0.26, sz: depth * 0.86, color: theme.accent },
    { x: width / 2 + 0.31, y: 1.1, z: depth / 2 - 1.5, sx: 0.08, sy: 0.26, sz: depth * 0.86, color: theme.accent },
    { x: -(width / 2 + 0.31), y: 1.48, z: depth / 2 - 1.5, sx: 0.08, sy: 0.12, sz: depth * 0.86, color: 0xeef1f4 },
    { x: width / 2 + 0.31, y: 1.48, z: depth / 2 - 1.5, sx: 0.08, sy: 0.12, sz: depth * 0.86, color: 0xeef1f4 },
    { x: 0, y: vipDeckTop + 0.11, z: vipZ - vipD / 2 - 0.06, sx: vipW * 0.99, sy: 0.16, sz: 0.1, color: theme.accent },
    { x: 0, y: vipDeckTop + vipH * 0.62, z: vipZ - vipD / 2 - 0.04, sx: vipW, sy: 0.14, sz: 0.12, color: 0x30363e },
    { x: 0, y: roofY - 0.02, z: -5.08, rx: 0.07, sx: width + 5.4, sy: 0.34, sz: 0.44, color: 0x30363e },
    { x: 0, y: roofY - 0.1, z: -5.15, rx: 0.07, sx: width + 5, sy: 0.55, sz: 0.4, color: theme.accent },
  ];
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.62, metal: 0.25 }), trim);
  const trusses = [];
  for (const x of colXs) {
    // long cantilever arm under the roof (matches roof tilt)
    trusses.push({
      x, y: roofY - 0.44, z: depth / 2 - 3.7, rx: 0.07,
      sx: 0.26, sy: 0.3, sz: depth + 2.2, color: 0x262c34,
    });
    // diagonal strut from rear column to the cantilever arm
    trusses.push({
      x, y: roofY - 1.32, z: depth - 2.6 - 2.5, rx: 0.337,
      sx: 0.2, sy: 0.24, sz: 5.3, color: 0x262c34,
    });
  }
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.6, metal: 0.4 }), trusses);

  // Fascia banner hung from the roof edge + front-wall banner (fictional).
  const fasciaTex = ctx.track(bannerTexture(label, '#14181f', '#ffffff', '#e63a2e'));
  if (fasciaTex) {
    mesh(g, GEO.plane, mat(0xffffff, { map: fasciaTex }), 0, roofY - 1.15, -4.98, width * 0.92, 1.7, 1, { ry: Math.PI });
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
  // Hospitality tents + food stalls: specs stored on userData and spawned on
  // local terrain after the stand is placed (buildHospitalityTents), keeping
  // the tall stand footprint compact so a hillside behind it never lifts the
  // whole stand above the track.
  const tents = [];
  for (let i = 0; i < 4; i++) {
    tents.push({
      x: -width / 2 + 9 + i * (width - 18) / 3,
      z: depth + rng.range(5, 9),
      body: 0xf2f0e8,
      roof: rng.pick([theme.accent, 0x2a6bd6, 0xf7c81a]),
    });
  }
  g.userData = {
    width, depth, crowd: bodies.length, tents,
    footprint: {
      minX: -(width / 2 + 4.8), maxX: width / 2 + 4.8,
      minZ: -6.4, maxZ: depth + 2.8,
    },
    padColor: 0x9a9da1,
  };
  return g;
}

// Place a grandstand's hospitality tents on local terrain once the stand has
// been seated: converts the stored local tent specs to world coordinates and
// grounds each tent via groundY (never floating, never buried by a level pad).
function buildHospitalityTents(ctx, group, stand) {
  const tents = stand.userData?.tents;
  if (!Array.isArray(tents) || !tents.length) return 0;
  const { GEO, mat, mesh, box, groundY } = ctx;
  const yaw = stand.rotation.y;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const fallback = stand.position.y || 0;
  let made = 0;
  for (const t of tents) {
    const wx = stand.position.x + t.x * cos + t.z * sin;
    const wz = stand.position.z - t.x * sin + t.z * cos;
    const gy = groundY(wx, wz, fallback) - 0.04;
    box(group, mat(t.body), 6, 2.6, 5, wx, gy + 1.3, wz, { ry: yaw, cast: true });
    mesh(group, GEO.cone4, mat(t.roof), wx, gy + 4.1, wz, 6.4, 3, 5.4, { ry: yaw + Math.PI / 4, cast: true });
    made++;
  }
  return made;
}

/* ----------------------------------------------------------- pit complex */

// Local space as grandstand: front (garages) faces -Z towards pit lane.
// club=true builds a lower 1-2 storey club pit / compact race-control tower
// with fewer pit-kit, canopy-column and paddock instances. Upgraded with a
// glazed upper VIP / race-control deck, cantilevered roof canopies carried on
// dark structural trusses, crisp facade striping, and a full level foundation
// pad (footprint in userData) covering garages + tower + paddock apron.
function buildPitBuilding(ctx, { length = 118, club = false, label = null } = {}) {
  const { rng, theme, GEO, mat, mesh, box, instanced, tint } = ctx;
  const g = new THREE.Group();
  g.name = club ? 'pitBuildingClub' : 'pitBuilding';
  const depth = club ? 12 : 17;
  const height = club ? 6.4 : 11.5;
  const walls = mat(0xdfe3e8, { rough: 0.85 });
  const dark = mat(0x2c323a, { rough: 0.62, metal: 0.38 });
  const whiteTrim = mat(0xeef1f4, { rough: 0.5, metal: 0.2 });
  const accentMat = mat(theme.accent, { rough: 0.55 });
  const glazing = mat(0x24425a, { rough: 0.15, metal: 0.55, emissive: 0x8fc4e8, ei: 0.13 });
  const trim = []; // slim beams / pinstripes / bands -> one instanced draw below

  box(g, walls, length, height, depth, 0, height / 2, depth / 2, { cast: true, receive: true });
  const roofT = club ? 0.5 : 0.7;
  box(g, dark, length + 3, roofT, depth + 3, 0, height + roofT / 2, depth / 2, { cast: true }); // roof slab
  trim.push({ x: 0, y: height + roofT + 0.08, z: depth / 2, sx: length + 4.2, sy: 0.16, sz: depth + 4.2, color: 0xeef1f4 }); // roof membrane lip
  trim.push({ x: 0, y: height + roofT - 0.02, z: -1.92, sx: length + 4.4, sy: 0.34, sz: 0.42, color: 0x2c323a });            // front gutter beam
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
    label || (club ? 'WEB-AC  •  CLUB CIRCUIT  •  PIT LANE' : 'WEB-AC  •  PIT LANE  •  PADDOCK'),
    '#14181f', '#ffffff', '#e63a2e'));
  if (signTex) {
    if (club) {
      mesh(g, GEO.plane, mat(0xffffff, { map: signTex }), 0, height + roofT / 2, -1.56, length * 0.52, 0.9, 1, { ry: Math.PI });
    } else {
      mesh(g, GEO.plane, mat(0xffffff, { map: signTex }), 0, height - 1.15, -0.08, length * 0.6, 1.5, 1, { ry: Math.PI });
    }
  }
  // Crisp subtle facade striping: accent band + white pinstripe above the
  // garage doors, dark shadow line, and vertical pilasters at bay joints.
  const stripeY = club ? 5.92 : 5.78;
  trim.push({ x: 0, y: stripeY, z: -0.03, sx: length * 0.98, sy: 0.15, sz: 0.16, color: theme.accent });
  trim.push({ x: 0, y: stripeY + 0.17, z: -0.03, sx: length * 0.98, sy: 0.09, sz: 0.18, color: 0xeef1f4 });
  trim.push({ x: 0, y: club ? 4.36 : 6.55, z: -0.03, sx: length * 0.98, sy: 0.11, sz: 0.2, color: 0x2c323a });
  const pilasters = [];
  for (let i = 0; i <= TEAM_NAMES.length; i++) {
    pilasters.push({
      x: -length / 2 + (i / TEAM_NAMES.length) * length, y: height / 2, z: -0.04,
      sx: 0.42, sy: height, sz: 0.24, color: 0xccd1d8,
    });
  }
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.8 }), pilasters);

  // Glazed upper VIP / hospitality suite above the garage block on a white
  // roof deck, with mullions, dark fascia trusses and its own cantilevered
  // white canopy. Club pits keep it low (1-2 storey club profile).
  const vipW = length * (club ? 0.58 : 0.66);
  const vipH = club ? 2.1 : 3.15;
  const vipD = club ? 7.2 : 9.0;
  const vipX = -length * 0.06;
  const vipZ = depth * 0.54;
  const vipDeckY = height + roofT + 0.2;
  box(g, whiteTrim, vipW + 1.5, 0.32, vipD + 1.5, vipX, vipDeckY, vipZ, { cast: true, receive: true });
  box(g, glazing, vipW, vipH, vipD, vipX, vipDeckY + 0.16 + vipH / 2, vipZ, { cast: true });
  box(g, whiteTrim, vipW + 3.2, 0.3, vipD + 3.6, vipX, vipDeckY + 0.16 + vipH + 0.2, vipZ - 0.3,
    { rx: club ? -0.025 : -0.04, cast: true });
  trim.push({ x: vipX, y: vipDeckY + 0.16 + vipH + 0.02, z: vipZ - vipD / 2 - 1.9, sx: vipW + 3.3, sy: 0.22, sz: 0.34, color: 0x2c323a });
  trim.push({ x: vipX, y: vipDeckY + 0.32, z: vipZ - vipD / 2 - 0.06, sx: vipW * 0.99, sy: 0.14, sz: 0.1, color: theme.accent });
  trim.push({ x: vipX, y: vipDeckY + 0.16 + vipH * 0.62, z: vipZ - vipD / 2 - 0.04, sx: vipW, sy: 0.12, sz: 0.12, color: 0x2c323a });
  const vipMullions = [];
  const vipMullN = Math.max(4, Math.round(vipW / 4.8));
  for (let i = 0; i <= vipMullN; i++) {
    vipMullions.push({
      x: vipX - vipW / 2 + (i / vipMullN) * vipW,
      y: vipDeckY + 0.16 + vipH / 2, z: vipZ - vipD / 2 - 0.05,
      sx: 0.17, sy: vipH, sz: 0.14, color: 0x26303a,
    });
  }
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.5, metal: 0.4 }), vipMullions);
  // VIP canopy cantilever arms (dark structural trusses under the overhang).
  const vipTrusses = [];
  const armStep = vipW / Math.max(3, Math.round(vipW / 9));
  for (let x = vipX - vipW / 2 + 2; x <= vipX + vipW / 2 - 2 + 0.01; x += armStep) {
    vipTrusses.push({
      x, y: vipDeckY + 0.16 + vipH + 0.05, z: vipZ - vipD / 2 - 1.0,
      sx: 0.2, sy: 0.2, sz: 2.5, color: 0x262c34,
    });
  }
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.6, metal: 0.4 }), vipTrusses);

  // Pit-wall canopy on slim columns over the working lane with a cantilevered
  // roof slab, dark front gutter and dark truss arms + diagonals per column.
  const canopyY = club ? 4.35 : 6.1;
  const canopyDepth = club ? 5.2 : 6.5;
  const canopyZ = club ? -2.75 : -3.4;
  const canopyTilt = club ? -0.035 : -0.05;
  const canopyFrontZ = canopyZ - canopyDepth / 2;
  const canopyRearZ = canopyZ + canopyDepth / 2;
  box(g, mat(0xe8ecf0, { rough: 0.5, metal: 0.25 }), length * (club ? 0.94 : 0.98), club ? 0.24 : 0.3,
    canopyDepth, 0, canopyY, canopyZ, { rx: canopyTilt, cast: true });
  trim.push({ x: 0, y: canopyY - 0.04, z: canopyFrontZ - 0.12, rx: canopyTilt, sx: length * (club ? 0.95 : 0.99), sy: club ? 0.3 : 0.36, sz: 0.36, color: 0x2c323a });
  trim.push({ x: 0, y: canopyY - 0.16, z: canopyFrontZ - 0.32, rx: canopyTilt, sx: length * (club ? 0.95 : 0.99), sy: 0.12, sz: 0.12, color: theme.accent });
  const colStep = club ? 14 : 11.5;
  const colR = club ? 0.26 : 0.32;
  const colZ = club ? canopyZ - canopyDepth / 2 + 0.45 : -6.2;
  const colEnd = length / 2 - (club ? 4 : 3);
  const canopyTrusses = [];
  for (let x = -length / 2 + (club ? 5 : 4); x <= colEnd; x += colStep) {
    mesh(g, GEO.cyl, dark, x, canopyY / 2, colZ, colR, canopyY, colR, { cast: true });
    // long truss arm under the canopy, spanning column line to rear edge
    canopyTrusses.push({
      x, y: canopyY - 0.3, z: (colZ + canopyRearZ) / 2 - 0.2, rx: canopyTilt,
      sx: 0.24, sy: 0.26, sz: Math.max(2.4, Math.abs(canopyRearZ - 0.3 - colZ) + 1.2), color: 0x262c34,
    });
    // diagonal strut from column up toward the rear of the canopy
    const dz = Math.max(2.2, (canopyRearZ - 0.5) - colZ);
    const dy = 0.9;
    canopyTrusses.push({
      x, y: canopyY - 0.78, z: colZ + dz / 2, rx: -Math.atan2(dy, dz),
      sx: 0.18, sy: 0.2, sz: Math.hypot(dz, dy), color: 0x262c34,
    });
  }
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.6, metal: 0.4 }), canopyTrusses);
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

  // Timing / race-control tower at the far end (compact race-control box on
  // club circuits): glazed control deck, cantilevered observation canopy on
  // dark corbel trusses, wrapping facade stripes.
  const tx = length / 2 + (club ? 5.2 : 9);
  const tz = club ? 3.0 : 5;
  const tw = club ? 5.2 : 9, td = club ? 5.2 : 9, th = club ? 8.4 : 23;
  box(g, walls, tw, th, td, tx, th / 2, tz, { cast: true });
  const bandH = club ? 2.0 : 4.6;
  const bandOver = club ? 0.35 : 0.8;
  const bandTop = th + bandOver;
  const towerRoofT = club ? 0.45 : 0.6;
  const overhang = club ? 0.85 : 1.7;
  const towerRoofY = bandTop + towerRoofT / 2 + 0.12;
  box(g, glazing, tw + 0.6, bandH, td + 0.6, tx, bandTop - bandH / 2, tz, { cast: true });
  // white cantilevered observation canopy + dark structural frame beneath it
  box(g, whiteTrim, tw + overhang * 2, towerRoofT, td + overhang * 2, tx, towerRoofY + 0.16, tz, { cast: true });
  trim.push({ x: tx, y: towerRoofY - 0.02, z: tz, sx: tw + overhang * 1.5, sy: 0.28, sz: td + overhang * 1.5, color: 0x2c323a });
  trim.push({ x: tx, y: towerRoofY + 0.1, z: tz, sx: tw + overhang * 2 + 0.06, sy: 0.22, sz: td + overhang * 2 + 0.06, color: theme.accent });
  const towerTrusses = [];
  for (const sz of [-1, 1]) for (const sx of [-0.4, 0.4]) {
    towerTrusses.push({
      x: tx + sx * tw, y: towerRoofY - 0.26, z: tz + sz * (td / 2 + overhang * 0.55),
      sx: 0.26, sy: 0.28, sz: overhang * 1.75, color: 0x262c34,
    });
  }
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.6, metal: 0.4 }), towerTrusses);
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.62, metal: 0.28 }), trim);
  // crisp facade striping wrapping the tower shaft
  const towerBands = [];
  const bandYs = club ? [6.45] : [2.6, 5.2, 7.8];
  bandYs.forEach((y, i) => towerBands.push({
    x: tx, y, z: tz, sx: tw + 0.24, sy: 0.24, sz: td + 0.24,
    color: i === 0 ? 0x3a414a : (i % 2 ? 0xeef1f4 : theme.accent),
  }));
  instanced(g, GEO.box, mat(0xffffff, { rough: 0.7 }), towerBands);
  const timingTex = ctx.track(timingTexture(rng));
  if (timingTex) {
    mesh(g, GEO.plane, mat(0xffffff, { map: timingTex, emissive: 0xffffff, ei: 0.35, emissiveMap: timingTex }),
      tx, club ? 3.3 : 14.5, tz - (club ? 2.66 : 4.58),
      club ? 4.0 : 6.4, club ? 5.6 : 9.6, 1, { ry: Math.PI });
  }
  const towerTop = towerRoofY + 0.16 + towerRoofT / 2;
  const antH = club ? 2.6 : 6.5;
  mesh(g, GEO.cyl, dark, tx, towerTop + antH / 2, tz, club ? 0.1 : 0.14, antH, club ? 0.1 : 0.14); // antenna
  mesh(g, GEO.sphere, mat(0xff2a1a, { emissive: 0xff2a1a, ei: 1.6 }),
    tx, towerTop + antH + 0.05, tz, club ? 0.36 : 0.5, club ? 0.36 : 0.5, club ? 0.36 : 0.5);

  // Paddock kit (team trucks, tents, parked cars) is generated in
  // buildPaddock() after placement so each item seats on local terrain.
  g.userData = {
    kind: 'pit', length, depth, height, club,
    towerHeight: towerTop + antH + 0.3,
    footprint: {
      minX: -length / 2 - 2.6,
      maxX: length / 2 + (club ? 9.6 : 15.8),
      minZ: canopyFrontZ - 1.6,
      maxZ: depth + 2.6,
    },
    padColor: 0x8f9295,
  };
  return g;
}

// Paddock behind the pit building: team trucks, hospitality tents, parked
// cars (fewer on club circuits). Called once the pit complex is seated; each
// item's pit-local coordinates are converted to world space and grounded on
// local terrain via groundY, so a hillside behind the pit lane never buries
// or floats the paddock kit (and the pit floor stays level with pit lane).
function buildPaddock(ctx, group, pit) {
  const { rng, theme, GEO, mat, mesh, box, instanced, tint, groundY } = ctx;
  const u = pit.userData || {};
  const length = u.length ?? 118, depth = u.depth ?? 17, club = !!u.club;
  const yaw = pit.rotation.y;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const fallback = pit.position.y || 0;
  const toWorld = (lx, lz) => {
    const x = pit.position.x + lx * cos + lz * sin;
    const z = pit.position.z - lx * sin + lz * cos;
    return { x, z, gy: groundY(x, z, fallback) };
  };
  const clear = 0.32;
  const truckBodies = [], truckCabs = [], truckBases = [], carBodies = [], carCabins = [];
  const truckCount = club ? 3 : 6;
  for (let i = 0; i < truckCount; i++) {
    const lx = -length / 2 + 10 + i * (length - 20) / (truckCount - 1), lz = depth + rng.range(9, 15);
    const w = toWorld(lx, lz);
    const ry = yaw + rng.gauss() * 0.15;
    const bw = club ? 8 : 11, bh = club ? 2.8 : 3.6, bd = club ? 2.6 : 3;
    const cabX = lx + (club ? 4.9 : 6.6), cw = club ? 2.1 : 2.6, ch = club ? 2.1 : 2.6, cd = club ? 2.5 : 2.9;
    const cwW = toWorld(cabX, lz);
    truckBodies.push({
      x: w.x, y: w.gy + clear + bh / 2, z: w.z, ry,
      sx: bw, sy: bh, sz: bd,
      color: tint(new THREE.Color(TEAM_COLORS[i % 8]).getHex(), 0.06),
    });
    truckCabs.push({
      x: cwW.x, y: cwW.gy + clear + ch / 2, z: cwW.z, ry,
      sx: cw, sy: ch, sz: cd, color: 0xe8ecf0,
    });
    // dark chassis / wheel line so the truck body reads planted, not floating
    truckBases.push({
      x: w.x, y: w.gy + 0.22, z: w.z, ry,
      sx: bw * 0.96, sy: 0.44, sz: bd * 0.92, color: 0x20242a,
    });
    // team hospitality tent behind each truck, grounded on its own terrain
    const tx = lx - (club ? 0.6 : 1), tz = lz + (club ? 7 : 8);
    const tw = club ? 5.2 : 7, th = club ? 2.1 : 2.8, td = club ? 4.6 : 6;
    const rw = club ? 5.7 : 7.6, rh = club ? 2.5 : 3.4, rd = club ? 5.1 : 6.6;
    const tp = toWorld(tx, tz);
    const roofCol = rng.pick([theme.accent, 0x2a6bd6, 0xf7c81a, 0xf2f2f0]);
    box(group, mat(0xf2f0e8), tw, th, td, tp.x, tp.gy + th / 2 - 0.04, tp.z, { ry: yaw, cast: true });
    mesh(group, GEO.cone4, mat(roofCol), tp.x, tp.gy + th + rh / 2 - 0.05, tp.z, rw, rh, rd, { ry: yaw + Math.PI / 4, cast: true });
  }
  const carCount = ctx.count(club ? 10 : 16);
  for (let i = 0; i < carCount; i++) {
    const lx = rng.range(-length / 2, length / 2);
    const lz = depth + rng.range(club ? 18 : 24, club ? 28 : 38);
    const ry = yaw + rng.gauss() * 0.3;
    const col = tint(rng.pick(CROWD_COLORS), 0.1);
    const p = toWorld(lx, lz);
    carBodies.push({ x: p.x, y: p.gy + 0.54, z: p.z, ry, sx: 4.3, sy: 0.85, sz: 1.85, color: col });
    carCabins.push({ x: p.x - 0.2 * cos, y: p.gy + 1.16, z: p.z + 0.2 * sin, ry, sx: 2.2, sy: 0.65, sz: 1.7, color: 0x22303e });
  }
  instanced(group, GEO.box, mat(0xffffff, { rough: 0.6 }), truckBodies, { cast: true });
  instanced(group, GEO.box, mat(0xffffff, { rough: 0.5 }), truckCabs, { cast: true });
  instanced(group, GEO.box, mat(0xffffff, { rough: 0.85 }), truckBases);
  instanced(group, GEO.box, mat(0xffffff, { rough: 0.35, metal: 0.4 }), carBodies);
  instanced(group, GEO.box, mat(0xffffff, { rough: 0.25, metal: 0.3 }), carCabins);
  return truckCount + carCount;
}

/* ------------------------------------------- marshal posts, lights, ads */

// Small marshal hut with orange roof, flag and tyre stack. Faces +Z.
function buildMarshalPost(ctx, index) {
  const { GEO, mat, mesh, box } = ctx;
  const g = new THREE.Group();
  box(g, mat(0x9c9f9e, { rough: 1 }), 3.5, 1.6, 2.9, 0, -0.35, 0, { receive: true }); // buried plinth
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
  // Footing block extends below local y = 0 so sloped ground never exposes it.
  box(g, steel, 1.8, 2.2, 1.8, 0, 0.25, 0, { receive: true });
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
  // Posts run ~3 m below local y = 0 so both feet stay planted on cross slopes.
  for (const sx of [-0.32, 0.32]) mesh(g, GEO.cyl, steel, sx * w, 0.85, -0.4, 0.36, 7.6, 0.36, { cast: true });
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
        const gy = ctx.groundY(pos.x, pos.z, pos.y ?? ctx.centroidY);
        const col = stackCols[Math.abs(s + r) % stackCols.length];
        const high = ctx.qScale < 0.2 ? 2 : 3 + (Math.abs(s) % 2); // perf
        for (let t = 0; t < high; t++) {
          items.push({ x: pos.x, y: gy + 0.26 + t * 0.5, z: pos.z, rx: Math.PI / 2, sx: 1.55, sy: 1.55, sz: 1.55, color: t === 1 ? 0x1c1c20 : col });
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
    const bw = rng.range(11, 15), bh = rng.range(3.4, 4.4);
    const bb = buildBillboard(ctx, brandTex[bi], BRANDS[bi], bw, bh);
    const gy = ctx.groundY(pos.x, pos.z, pos.y ?? ctx.centroidY);
    const yaw = faceTrack(pos);
    // Seat at the higher of the two post foot samples (posts run ~3 m deep)
    // so neither leg hovers on a cross slope.
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const gL = ctx.groundY(pos.x - 0.32 * bw * cy, pos.z + 0.32 * bw * sy, gy);
    const gR = ctx.groundY(pos.x + 0.32 * bw * cy, pos.z - 0.32 * bw * sy, gy);
    bb.position.set(pos.x, Math.max(gy, gL, gR) - 0.04, pos.z);
    bb.rotation.y = yaw;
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
    // Feet run to y = -1.68 (buried) so the 7.2 m board sits flush on slopes.
    for (const sx of [-2.6, 2.6]) box(holder, mat(0x555c66), 0.16, 2.0, 0.16, sx, -0.68, -0.15);
    holder.position.set(pos.x, ctx.groundY(pos.x, pos.z, pos.y ?? ctx.centroidY) - 0.04, pos.z);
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
    post.position.set(pos.x, ctx.groundY(pos.x, pos.z, pos.y ?? ctx.centroidY) - 0.04, pos.z);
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
    fl.position.set(pos.x, ctx.groundY(pos.x, pos.z, pos.y ?? ctx.centroidY) - 0.04, pos.z);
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
  g.userData = { width, depth, crowd: bodies.length, noFoundation: true };
  return g;
}

// Footbridge over the circuit: deck well above the cars, supports and
// stair feet validated off-track and extended down to local terrain so both
// banks of a sloped circuit stay planted. Fictional banner both faces.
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
  const baseY = ctx.groundY(f.x, f.z, f.y);
  const steel = mat(o.concrete ? 0x9a9d96 : 0x4a525c, { metal: o.concrete ? 0 : 0.45, rough: o.concrete ? 1 : 0.5 });
  box(g, steel, deckW, o.concrete ? 1.1 : 0.5, span, 0, deckY, 0, { cast: true });
  for (const sx of [-1, 1]) box(g, steel, 0.18, 1.1, span, sx * (deckW / 2), deckY + 0.8, 0); // parapets
  for (const sz of [-1, 1]) {
    const supP = ctx.place(progress, sz, ctx.barrier + 5);
    const footP = ctx.place(progress, sz, ctx.barrier + 14);
    const supG = ctx.groundY(supP.x, supP.z, supP.y ?? baseY);
    const footG = ctx.groundY(footP.x, footP.z, footP.y ?? baseY);
    const supBottom = Math.min(0, supG - baseY) - 1.2;
    const supH = deckY - supBottom;
    box(g, steel, deckW * 0.8, supH, 1.1, 0, supBottom + supH / 2, sz * (ctx.barrier + 5), { cast: true });
    box(g, steel, deckW * 0.85, 0.4, 11, 0, deckY / 2, sz * (ctx.barrier + 11.5), { rx: sz * 0.52 }); // stair ramp
    // grounded stair-foot landing pier
    const footBottom = Math.min(0, footG - baseY) - 1.0;
    const footTop = Math.min(deckY * 0.62, 3.6);
    const footH = Math.max(0.8, footTop - footBottom);
    box(g, steel, 1.3, footH, 1.3, 0, footBottom + footH / 2, sz * (ctx.barrier + 14), { cast: true });
    ctx.obstacles.push({ x: f.x + f.nx * sz * (ctx.barrier + 8), z: f.z + f.nz * sz * (ctx.barrier + 8), r: 6 });
  }
  if (label) {
    const tex = ctx.track(bannerTexture(label, '#14181f', '#ffffff', '#e63a2e'));
    if (tex) for (const sx of [-1, 1]) {
      mesh(g, GEO.plane, mat(0xffffff, { map: tex }), sx * (deckW / 2 + 0.12), deckY - 0.1, 0,
        span * 0.62, 1.7, 1, { ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }
  g.position.set(f.x, baseY, f.z);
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
    box(seg, concrete, 1.4, 16.5, 1.4, 0, 4.2, 6.4, { cast: true });               // tall outer piers (buried)
    box(seg, concrete, 1.2, 8.5, 1.2, 0, 0.9, -4.6);                               // inner piers (buried)
    box(seg, mat(0x6e7268, { rough: 1 }), stepM + 0.6, 0.5, 0.4, 0, 11.9, 7.6);     // crest lip
    seg.position.set(pos.x, ctx.groundY(pos.x, pos.z, pos.y ?? ctx.centroidY), pos.z);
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

// Monza park avenues: poplar rows flanking the pit straight + Serraglio
// (two-tier tapered crowns on grounded trunks).
function buildAvenues(ctx, group) {
  const { rng, GEO, mat, instanced, tint, groundY, centroidY } = ctx;
  const crowns = [], trunks = [];
  let trees = 0;
  const ranges = [[ctx.startProgress * ctx.length - 240, ctx.startProgress * ctx.length + 520]];
  const l2 = cornerProgress(ctx, 'lesmo 2'), asc = cornerProgress(ctx, 'ascari');
  if (l2 != null && asc != null) ranges.push([l2 * ctx.length, asc * ctx.length]);
  for (const [aM, bM] of ranges) {
    for (let d = aM; d <= bM; d += 26) {
      for (const side of [-1, 1]) {
        const pos = ctx.place(d / ctx.length, side, ctx.barrier + 25);
        if (!ctx.isClear(pos.x, pos.z, 4)) continue; // pit/stands keep their gaps
        const gy = groundY(pos.x, pos.z, pos.y ?? centroidY);
        const h = rng.range(13, 17), r = rng.range(1.75, 2.15);
        const trunkH = 4.2;
        const col = tint(rng.pick(ctx.theme.canopy), 0.13);
        trunks.push({
          x: pos.x, y: gy + trunkH / 2 - 0.35, z: pos.z,
          sx: 0.38, sy: trunkH + 0.7, sz: 0.38, color: tint(ctx.theme.trunk, 0.15),
        });
        crowns.push({
          x: pos.x, y: gy + trunkH + h * 0.24, z: pos.z, ry: rng() * 6.28,
          sx: r * 2.0, sy: h * 0.62, sz: r * 2.0, color: col,
        });
        crowns.push({
          x: pos.x + rng.gauss() * 0.25, y: gy + trunkH + h * 0.68, z: pos.z + rng.gauss() * 0.25,
          ry: rng() * 6.28, sx: r * 1.12, sy: h * 0.55, sz: r * 1.12,
          color: col,
        });
        trees++;
      }
    }
  }
  instanced(group, GEO.trunk, mat(0xffffff, { rough: 0.95 }), trunks);
  instanced(group, GEO.pineTier, mat(0xffffff, { rough: 0.88, foliage: true, vertexColors: true }), crowns);
  return trees;
}

// Spa signature: unbroken conifer walls both sides (set back past runoff),
// low mist in the Eau Rouge/Pouhon hollows, reddish stream by Eau Rouge.
function buildForestWall(ctx, group) {
  const { rng, theme, GEO, mat, mesh, box, instanced, tint, groundY, centroidY } = ctx;
  const low = [], high = [];
  const stepM = 17 / Math.max(0.35, ctx.qScale);
  for (let d = 0; d < ctx.length; d += stepM) {
    const p = d / ctx.length;
    if (progDist(p, ctx.startProgress) < 150 / ctx.length) continue; // start complex clearing
    for (const side of [-1, 1]) {
      const pos = ctx.place(p + rng.gauss() * 6 / ctx.length, side, ctx.barrier + rng.range(16, 48));
      if (!ctx.isClear(pos.x, pos.z, 4)) continue;
      const gy = groundY(pos.x, pos.z, pos.y ?? centroidY);
      const h = rng.range(13, 20), r = rng.range(3.2, 4.7);
      low.push({ x: pos.x, y: gy + h * 0.28, z: pos.z, ry: rng() * 6.28, sx: r * 2, sy: h * 0.64, sz: r * 2, color: tint(theme.pine, 0.17) });
      high.push({ x: pos.x, y: gy + h * 0.70, z: pos.z, ry: rng() * 6.28, sx: r * 1.25, sy: h * 0.58, sz: r * 1.25, color: tint(theme.pine, 0.14) });
    }
  }
  const wallLeaf = mat(0xffffff, { rough: 0.9, foliage: true, vertexColors: true });
  instanced(group, GEO.pineTier, wallLeaf, low);
  instanced(group, GEO.pineTier, wallLeaf, high);

  let mist = 0, stream = 0;
  if (ctx.profile.mist) {
    for (const match of ['eau rouge', 'pouhon', 'blanchimont']) {
      const p = cornerProgress(ctx, match);
      if (p == null) continue;
      const side = outsideSide(ctx, p);
      const pos = ctx.place(p, side, ctx.barrier + 20);
      if (ctx.centreDist(pos.x, pos.z) < ctx.barrier + 8) continue;
      const gy = groundY(pos.x, pos.z, pos.y ?? centroidY);
      mesh(group, GEO.plane, mat(0xe8eef2, { opacity: 0.15, side: THREE.DoubleSide, rough: 1 }),
        pos.x, gy + 3.4, pos.z, 70, 7.5, 1,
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
        const gy = groundY(pos.x, pos.z, pos.y ?? centroidY);
        box(group, mat(0x8a5a3c, { rough: 1 }), 52, 0.18, 8.5, pos.x, gy + 0.03, pos.z, { ry: pos.yawAlong }); // iron-red banks
        box(group, mat(0x3a6b8c, { rough: 0.15, metal: 0.2 }), 52, 0.22, 5.6, pos.x, gy + 0.08, pos.z, { ry: pos.yawAlong });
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
        // Seat on terrain: sample a rotation-aware footprint grid via groundY,
        // put the floor at the highest corner (level pad) and drop a concrete
        // foundation plinth past the lowest corner so no corner of a
        // grandstand, tower, pit garage or hospitality tent ever hovers.
        // Seat on terrain: sample a rotation-aware footprint grid via groundY.
        // The floor level follows the highest front-strip sample (where the
        // structure meets the track / pit lane) and never sinks far below the
        // road elevation; a concrete plinth extends from the pad top down past
        // the lowest footprint corner, so downhill corners are carried and any
        // uphill soil behind simply buries the rear wall — no hovering corners
        // and no pit/stand lifted metres above the track by hillside soil.
        const fp = obj.userData?.footprint || { minX: -halfWidth, maxX: halfWidth, minZ: 0, maxZ: depth };
        let gMin = Infinity, gMax = -Infinity, gFrontMax = -Infinity;
        const gridN = 5;
        for (let ix = 0; ix < gridN; ix++) {
          const lx = fp.minX + (ix / (gridN - 1)) * (fp.maxX - fp.minX);
          for (let iz = 0; iz < gridN; iz++) {
            const lz = fp.minZ + (iz / (gridN - 1)) * (fp.maxZ - fp.minZ);
            const wx = pos.x + lx * cos + lz * sin;
            const wz = pos.z - lx * sin + lz * cos;
            const gy = ctx.groundY(wx, wz, pos.y);
            if (gy < gMin) gMin = gy;
            if (gy > gMax) gMax = gy;
            if (lz <= 0.001 && gy > gFrontMax) gFrontMax = gy;
          }
        }
        if (!Number.isFinite(gMin) || !Number.isFinite(gMax)) {
          gMin = Number.isFinite(pos.y) ? pos.y : 0;
          gMax = gMin;
        }
        if (!Number.isFinite(gFrontMax)) gFrontMax = gMax;
        const noPad = !!obj.userData?.noFoundation;
        const trackFloor = Number.isFinite(pos.y) ? pos.y - 0.75 : gMax;
        const baseY = noPad ? gMin - 0.3 : Math.max(gFrontMax + 0.02, trackFloor);
        obj.position.set(pos.x, baseY, pos.z);
        obj.rotation.y = yaw;
        if (!noPad) {
          const fw = fp.maxX - fp.minX, fd = fp.maxZ - fp.minZ;
          const fcx = (fp.minX + fp.maxX) / 2, fcz = (fp.minZ + fp.maxZ) / 2;
          const padTop = 0.12;
          const padH = padTop + (baseY - gMin) + 2.2;
          ctx.box(obj, ctx.mat(obj.userData.padColor ?? 0x9a9da1, { rough: 0.94 }), fw, padH, fd,
            fcx, padTop - padH / 2, fcz, { receive: true });
        }
        obj.userData = {
          ...(obj.userData || {}),
          placedSide: side, placedProgress: prog, placedLateral: lateral + extra,
          placedShiftM: shiftM, placedY: baseY,
          terrainMinY: gMin, terrainMaxY: gMax,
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
    label: ctx.profile.pitLabel ?? null,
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
  // Paddock kit on the terrain behind the pit (only when the pit was placed).
  stats.paddockVehicles = placedPitSide ? buildPaddock(ctx, group, pit) : 0;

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
  stats.hospitalityTents = standSide ? buildHospitalityTents(ctx, group, mainStand) : 0;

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
      if (placed) {
        stats.cornerGrandstands++; stats.crowd += stand.userData.crowd || 0;
        stats.hospitalityTents += buildHospitalityTents(ctx, group, stand);
      }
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
      if (placed) {
        stats.cornerGrandstands++; stats.crowd += stand.userData.crowd || 0;
        stats.hospitalityTents += buildHospitalityTents(ctx, group, stand);
      }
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
