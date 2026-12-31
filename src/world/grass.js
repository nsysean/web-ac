// world/grass.js — GPU-instanced 3D grass blades along the circuit.
//
//   buildGrass(trackDef, trackObj, scene, opts={quality}) ->
//     { group, update(dt, elapsed), dispose, count }
//
// Blades are scattered only on grass surfaces (validated with
// trackObj.sampleSurface at build time), biased towards the track edge and
// capped at ~50 m lateral from the centreline. Rendering is split into spatial
// chunks (one InstancedMesh per ~96 m cell) so frustum culling drops most of
// the circuit each frame. A vertex-shader wind term sways blades by world
// position; a fragment scatter term adds subtle backlit translucency from
// directionalLights[0]. Wind is auto-animated from performance.now() in
// onBeforeRender, so no per-frame call is required; update(dt, elapsed) lets
// the owner drive the clock explicitly if it prefers.
import * as THREE from 'three';

const TAU = Math.PI * 2;

function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  const s = String(seed ?? 'web-ac');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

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
  return rng;
}

// Blade budget by quality: 25k-70k blades, scaled by quality.
function bladeBudget(q) {
  if (typeof q === 'number' && Number.isFinite(q)) {
    if (q <= 0.2) return 20000;
    if (q <= 0.7) return 38000;
    if (q <= 1.6) return 58000;
    return 70000;
  }
  switch (String(q ?? 'high').toLowerCase()) {
    case 'low': case 'potato': return 3000; // perf
    case 'medium': case 'med': return 12000; // perf
    case 'ultra': case 'max': return 70000;
    default: return 30000; // high / undefined (perf)
  }
}

// Palette matched to the PBR grass albedo: per-instance tint varies around it,
// and the fragment shader darkens the base towards the root.
const BLADE_PALETTE = [0x4f7e32, 0x5c8b3a, 0x699a43, 0x456f2c, 0x7aa64e, 0x86984a];
// Biome-aware palettes keep the same blade geometry, shader and instance
// budget; only the per-instance tint shifts per circuit biome.
const BIOME_PALETTES = {
  dry: [0x8c8843, 0x9a924c, 0xa69d57, 0x7c7b3c, 0xb2a45e, 0x8e9448],
  coastal: [0x6d8a5b, 0x7b9665, 0x648256, 0x88a171, 0x5d7c53, 0x93a87a],
  lush: [0x2f6b2a, 0x3a7b31, 0x468a39, 0x286024, 0x509540, 0x3d7d35],
  bathurst: [0x7c8647, 0x8f9650, 0x9fa058, 0x6e7840, 0xa89f5c, 0x858b4b],
  fuji: [0x3d6d56, 0x4b7d64, 0x588a70, 0x355e4d, 0x65927c, 0x4d7766],
  interlagos: [0x368034, 0x45923e, 0x56a448, 0x2d6e2c, 0x64b250, 0x4a9840],
  tsukuba: [0x4c8a3c, 0x569644, 0x60a04c, 0x447e36, 0x6aa854, 0x549142],
};
function paletteForTrack(trackDef) {
  const id = `${trackDef?.id ?? ''} ${trackDef?.name ?? ''}`.toLowerCase();
  if (id.includes('bathurst') || id.includes('panorama')) return BIOME_PALETTES.bathurst;
  if (id.includes('fuji')) return BIOME_PALETTES.fuji;
  if (id.includes('interlagos') || id.includes('sao paulo') || id.includes('são paulo') || id.includes('jose carlos')) {
    return BIOME_PALETTES.interlagos;
  }
  if (id.includes('tsukuba')) return BIOME_PALETTES.tsukuba;
  if (id.includes('laguna')) return BIOME_PALETTES.dry;
  if (id.includes('zandvoort')) return BIOME_PALETTES.coastal;
  if (id.includes('spa') || id.includes('nurburgring') || id.includes('red-bull')) {
    return BIOME_PALETTES.lush;
  }
  return BLADE_PALETTE;
}

// Two crossed, tapered, 3-segment curved blades. Unit height 1 (y 0..1),
// unit width 1 (x -0.5..0.5), curved forward along z.
function buildBladeGeometry(segments = 3, bend = 0.3) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  for (const ang of [0, Math.PI / 2]) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const base = pos.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const hw = 0.5 * (1 - t * 0.94);
      const zc = bend * t * t;
      for (const sx of [-hw, hw]) {
        pos.push(sx * ca - zc * sa, t, sx * sa + zc * ca);
        nor.push(0, 1, 0);
        uv.push(sx + 0.5, t);
      }
    }
    for (let i = 0; i < segments; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

const GRASS_MARK = 'webacGrassWind';
const GRASS_PROGRAM_KEY = 'webac-grass-v1';

const GRASS_VERT_PARS = /* glsl */ `
varying float vGrassH;
uniform float uGrassTime;
uniform float uGrassWind;
`;

const GRASS_WIND = /* glsl */ `
	#ifdef USE_INSTANCING
	{
		vec4 grassWorld = modelMatrix * instanceMatrix * vec4( position, 1.0 );
		float grassBend = vGrassH * vGrassH;
		float grassPhase = grassWorld.x * 0.37 + grassWorld.z * 0.29;
		float grassSway = sin( uGrassTime * 1.7 + grassPhase ) * 0.6
			+ sin( uGrassTime * 0.9 + grassPhase * 0.5 + grassWorld.x * 0.11 ) * 0.4;
		float grassGust = sin( uGrassTime * 0.5 + grassWorld.x * 0.045 + grassWorld.z * 0.06 ) * 0.5 + 0.5;
		grassWorld.x += ( grassSway * 0.55 + grassGust * 0.45 ) * grassBend * uGrassWind;
		grassWorld.z += ( grassSway * 0.35 - grassGust * 0.25 ) * grassBend * uGrassWind * 0.6;
		mvPosition = viewMatrix * grassWorld;
		gl_Position = projectionMatrix * mvPosition;
	}
	#endif
`;

const GRASS_FRAG_PARS = /* glsl */ `
varying float vGrassH;
`;

const GRASS_GRADIENT = /* glsl */ `
	diffuseColor.rgb *= mix( vec3( 0.42, 0.5, 0.36 ), vec3( 1.14, 1.18, 1.02 ), smoothstep( 0.05, 1.0, vGrassH ) );
`;

// Blades are two-sided planes with an upward normal; undo three's back-face
// normal flip so both sides receive the same soft grass lighting.
const GRASS_NORMAL = /* glsl */ `
	#ifdef DOUBLE_SIDED
		normal = normalize( vNormal );
	#endif
`;

const GRASS_SCATTER = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
	vec3 webacGrassScatter = vec3( 0.0 );
	{
		vec3 webacGrassLightDir = normalize( directionalLights[ 0 ].direction );
		float webacGrassBack = pow( saturate( dot( - geometryViewDir, webacGrassLightDir ) ), 2.0 );
		float webacGrassTip = mix( 0.25, 1.0, vGrassH );
		webacGrassScatter = diffuseColor.rgb * directionalLights[ 0 ].color
			* ( webacGrassBack * 0.35 + 0.04 ) * webacGrassTip;
	}
#endif
`;

const GRASS_OUTGOING_ANCHOR = 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';

// Idempotent MeshStandardMaterial patch: wind + root/tip gradient + backlit
// translucency. Bails out untouched if any shader anchor is missing.
function applyGrassShader(material, uniforms) {
  if (!material || material.userData?.webacGrassWind) return material;
  material.onBeforeCompile = (shader) => {
    if (!shader) return;
    shader.uniforms.uGrassTime = uniforms.uGrassTime;
    shader.uniforms.uGrassWind = uniforms.uGrassWind;
    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;
    if (typeof vs !== 'string' || typeof fs !== 'string') return;
    if (vs.indexOf(GRASS_MARK) >= 0) return; // never inject twice
    if (vs.indexOf('#include <common>') < 0 || vs.indexOf('#include <begin_vertex>') < 0
      || vs.indexOf('#include <project_vertex>') < 0) return;
    if (fs.indexOf('#include <common>') < 0 || fs.indexOf('#include <color_fragment>') < 0
      || fs.indexOf('#include <normal_fragment_begin>') < 0
      || fs.indexOf('#include <lights_fragment_end>') < 0
      || fs.indexOf(GRASS_OUTGOING_ANCHOR) < 0) return;

    vs = vs
      .replace('#include <common>', `#include <common>\n// ${GRASS_MARK}\n${GRASS_VERT_PARS}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvGrassH = clamp( position.y, 0.0, 1.0 );')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${GRASS_WIND}`);
    fs = fs
      .replace('#include <common>', `#include <common>\n${GRASS_FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${GRASS_GRADIENT}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${GRASS_NORMAL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${GRASS_SCATTER}`)
      .replace(GRASS_OUTGOING_ANCHOR, `${GRASS_OUTGOING_ANCHOR}\n\t#if NUM_DIR_LIGHTS > 0\n\t\toutgoingLight += webacGrassScatter;\n\t#endif`);
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () => GRASS_PROGRAM_KEY;
  if (material.userData) material.userData.webacGrassWind = true;
  return material;
}

/**
 * Build instanced 3D grass beside the circuit.
 * @param {object} trackDef  track definition
 * @param {object} trackObj  built track (needs pointAt, sampleSurface, width…)
 * @param {THREE.Scene} [scene]  added to when provided
 * @param {object} [opts]  { quality, count, seed }
 * @returns {{group:THREE.Group, update:Function, dispose:Function, count:number}}
 */
export function buildGrass(trackDef = {}, trackObj = null, scene = null, opts = {}) {
  const group = new THREE.Group();
  group.name = 'scenery-grass';

  const pointAt = trackObj && typeof trackObj.pointAt === 'function' ? trackObj.pointAt : null;
  const sampleSurface = trackObj && typeof trackObj.sampleSurface === 'function'
    ? trackObj.sampleSurface : null;
  const width = Number(trackObj?.width) || Number(trackDef?.width) || 12;
  const halfWidth = width / 2;
  const barrier = Number(trackObj?.barrierLateral) > 0 ? Number(trackObj.barrierLateral) : halfWidth + 13;
  const lengthM = Number(trackObj?.lengthM) > 0 ? Number(trackObj.lengthM) : 3000;

  const uniforms = {
    uGrassTime: { value: 0 },
    uGrassWind: { value: 0.16 },
  };

  let disposed = false;
  let manualTime = false;
  let geometry = null;
  let material = null;
  let meshes = [];
  let bladeCount = 0;

  function update(dt, elapsed) {
    manualTime = true;
    if (Number.isFinite(elapsed)) uniforms.uGrassTime.value = elapsed;
    else if (Number.isFinite(dt)) uniforms.uGrassTime.value += dt;
  }

  function autoTick() {
    if (manualTime) return;
    const now = (typeof performance !== 'undefined' && typeof performance.now === 'function')
      ? performance.now() : Date.now();
    uniforms.uGrassTime.value = now * 0.001;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    if (geometry) geometry.dispose();
    if (material) material.dispose();
    for (const m of meshes) { if (m.dispose) m.dispose(); }
    meshes = [];
    group.clear();
  }

  if (scene && typeof scene.add === 'function') scene.add(group);

  if (!pointAt || !sampleSurface) {
    return { group, update, dispose, count: 0 };
  }

  const target = Math.max(0, Math.min(70000, Math.round(
    Number.isFinite(opts.count) ? opts.count : bladeBudget(opts.quality ?? trackDef?.quality),
  )));
  if (target === 0) return { group, update, dispose, count: 0 };

  const rng = makeRng(opts.seed ?? trackDef?.id ?? trackDef?.name ?? 'web-ac');
  const palette = paletteForTrack(trackDef);

  // Seat a blade on the local terrain: use trackObj.sampleTerrainHeight when
  // the track exposes it (guarded against absence / throws / non-finite), else
  // fall back to the nearest-centreline elevation stored on the blade item.
  function seatY(x, z, fallback) {
    let gy = NaN;
    if (trackObj && typeof trackObj.sampleTerrainHeight === 'function') {
      try { gy = trackObj.sampleTerrainHeight(x, z); } catch { gy = NaN; }
    }
    if (Number.isFinite(gy)) return gy;
    return Number.isFinite(fallback) ? fallback : 0;
  }

  // Grass band: from just off the asphalt edge out to ~50 m lateral (capped
  // so the strip beyond the barrier tops out around 35 m). sampleSurface
  // rejects asphalt / kerb / gravel / pit; the armco barrier and the start
  // complex (pit building + grandstands) are excluded geometrically.
  const latLo = halfWidth + 0.4;
  const latHi = Math.max(latLo + 6, Math.min(barrier + 44, halfWidth + 48));
  const START_CLEAR_DS = 95;   // metres either side of the start line
  const START_CLEAR_LAT = barrier + 60;

  const signedDs = (progress) => (((progress % 1) + 1) % 1 + 0.5) % 1 * lengthM - lengthM / 2;

  function isGrassSpot(x, z) {
    let s;
    try { s = sampleSurface(x, z); } catch { return null; }
    if (!s || s.surface !== 'grass') return null;
    const lat = Math.abs(Number(s.lateral) || 0);
    if (lat < latLo || lat > latHi + 3) return null;
    if (Math.abs(lat - barrier) < 0.6) return null; // keep clear of the armco
    if (Math.abs(signedDs(s.progress)) < START_CLEAR_DS && lat < START_CLEAR_LAT) return null;
    return s;
  }

  // Scatter clumps of 1-4 blades each; bias density towards the track edge.
  const CELL = 96;
  const cells = new Map();
  const maxAttempts = Math.ceil(target * 2.6);
  let attempts = 0;
  let total = 0;
  while (total < target && attempts < maxAttempts) {
    attempts++;
    const progress = rng();
    const side = rng() < 0.5 ? -1 : 1;
    const lateral = side * (latLo + Math.pow(rng(), 2) * (latHi - latLo));
    const p = pointAt(progress, lateral);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    const spot = isGrassSpot(p.x, p.z);
    if (!spot) continue;
    // Fallback elevation from the nearest track sample (sampleSurface y, else
    // pointAt y) so elevated circuits never plant grass at world y = 0.
    const baseY = Number.isFinite(spot.y) ? spot.y
      : (Number.isFinite(p.y) ? p.y : 0);

    const inClump = Math.min(target - total, 1 + Math.floor(rng() * 4));
    for (let k = 0; k < inClump; k++) {
      const x = p.x + (rng() - 0.5) * 0.32;
      const z = p.z + (rng() - 0.5) * 0.32;
      const h = rng.range(0.18, 0.5) * (rng() < 0.1 ? 1.3 : 1);
      const w = rng.range(0.02, 0.05) * (0.75 + h * 0.7);
      const shade = 0.78 + rng() * 0.42;
      const item = {
        x, z, y: baseY, h, w, shade,
        hue: (rng() - 0.5) * 0.022,
        sat: (rng() - 0.5) * 0.1,
        ry: rng() * TAU,
        rx: (rng() - 0.5) * 0.24,
        rz: (rng() - 0.5) * 0.24,
        ci: Math.floor(rng() * palette.length) % palette.length,
      };
      const key = `${Math.floor(x / CELL)}|${Math.floor(z / CELL)}`;
      let bucket = cells.get(key);
      if (!bucket) cells.set(key, (bucket = []));
      bucket.push(item);
      total++;
    }
  }

  if (total === 0) return { group, update, dispose, count: 0 };

  geometry = buildBladeGeometry();
  material = applyGrassShader(new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.84, metalness: 0, side: THREE.DoubleSide,
  }), uniforms);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (const bucket of cells.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, bucket.length);
    for (let i = 0; i < bucket.length; i++) {
      const it = bucket[i];
      const gy = seatY(it.x, it.z, it.y);
      dummy.position.set(it.x, Number.isFinite(gy) ? gy : (it.y ?? 0), it.z);
      dummy.rotation.set(it.rx, it.ry, it.rz);
      dummy.scale.set(it.w, it.h, it.w);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(palette[it.ci]).offsetHSL(it.hue, it.sat, 0).multiplyScalar(it.shade);
      mesh.setColorAt(i, tmpColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = true;
    if (typeof mesh.computeBoundingSphere === 'function') mesh.computeBoundingSphere();
    mesh.onBeforeRender = autoTick;
    group.add(mesh);
    meshes.push(mesh);
  }
  cells.clear();
  bladeCount = total;

  return { group, update, dispose, count: bladeCount };
}

export default buildGrass;
