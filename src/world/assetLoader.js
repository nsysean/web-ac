// assetLoader.js — async preload + synchronous cache for the CC0/MIT real assets.
//
//   await preloadAssets(onProgress)     // called once from main.js before Game.start()
//   getHDRI(name)                       // 'day' | 'sunset' | 'night' | 'overcast' -> equirect Texture
//   getTextureSet(name)                 // 'grass' | 'asphalt' | 'gravel' -> { map, normalMap, arm }
//   getCarGLTF()                        // parsed ferrari.glb scene template (clone before use)
//
// Everything is defensive: on a headless / offline / partial failure the
// getters return null and callers fall back to procedural visuals. No network
// or three.js is needed to import this module in Node tests.

import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/loaders/GLTFLoader.js';
import { DRACOLoader } from '../../vendor/loaders/DRACOLoader.js';
import { HDRLoader } from '../../vendor/loaders/HDRLoader.js';

const HDR_URLS = {
  day: 'assets/sky/day.hdr',
  sunset: 'assets/sky/sunset.hdr',
  night: 'assets/sky/night.hdr',
  overcast: 'assets/sky/overcast.hdr',
};
const TEX_URLS = {
  grass: { diff: 'assets/tex/grass_diff.jpg', nor: 'assets/tex/grass_nor.jpg', arm: 'assets/tex/grass_arm.jpg' },
  asphalt: { diff: 'assets/tex/asphalt_diff.jpg', nor: 'assets/tex/asphalt_nor.jpg', arm: 'assets/tex/asphalt_arm.jpg' },
  gravel: { diff: 'assets/tex/gravel_diff.jpg', nor: 'assets/tex/gravel_nor.jpg', arm: 'assets/tex/gravel_arm.jpg' },
};
const CAR_MODEL_URL = 'assets/models/ferrari.glb';
const DRACO_PATH = 'vendor/draco/';

const _hdrs = new Map();
const _hdrPromises = new Map();
const _texSets = new Map();
let _carGltf = null;
let _carStatus = 'idle'; // idle | loading | ok | failed
let _promise = null;
let _ready = false;

function canLoad() {
  return typeof window !== 'undefined' && typeof document !== 'undefined' && typeof fetch === 'function';
}

function tuneTexture(tex, isColor) {
  if (!tex) return tex;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  if (isColor && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

async function loadHDRI(name, url) {
  const loader = new HDRLoader();
  const tex = await loader.loadAsync(url);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.name = `hdri:${name}`;
  tex.needsUpdate = true;
  _hdrs.set(name, tex);
  return tex;
}

async function loadTextureSet(name, urls) {
  const tl = new THREE.TextureLoader();
  const [map, normalMap, arm] = await Promise.all([
    tl.loadAsync(urls.diff), tl.loadAsync(urls.nor), tl.loadAsync(urls.arm),
  ]);
  tuneTexture(map, true);
  tuneTexture(normalMap, false);
  tuneTexture(arm, false);
  const set = { map, normalMap, arm };
  _texSets.set(name, set);
  return set;
}

async function loadCarModel() {
  _carStatus = 'loading';
  try {
    const draco = new DRACOLoader();
    draco.setDecoderPath(DRACO_PATH);
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(draco);
    const gltf = await gltfLoader.loadAsync(CAR_MODEL_URL);
    try { draco.dispose(); } catch { /* optional */ }
    _carGltf = gltf.scene || (gltf.scenes && gltf.scenes[0]) || null;
    _carStatus = _carGltf ? 'ok' : 'failed';
  } catch (err) {
    console.warn('[web-ac] car model load failed, using procedural cars', err);
    _carStatus = 'failed';
    _carGltf = null;
  }
}

export function preloadAssets(onProgress) {
  if (_promise) return _promise;
  if (!canLoad()) {
    _ready = true;
    _promise = Promise.resolve(false);
    return _promise;
  }
  const report = (p, label) => {
    if (typeof onProgress === 'function') {
      try { onProgress(Math.max(0, Math.min(1, p)), label); } catch { /* ignore */ }
    }
  };
  const jobs = [];
  // Perf: only the menu (dusk/sunset) sky preloads. The other three HDRs
  // (~16MB) load on demand via ensureHDRI() when a race picks them —
  // preloading all four made boot 29.7MB / ~4.9s.
  jobs.push({ label: 'sky sunset', run: () => ensureHDRI('sunset') });
  for (const [name, urls] of Object.entries(TEX_URLS)) {
    jobs.push({ label: `${name} textures`, run: () => loadTextureSet(name, urls) });
  }
  jobs.push({ label: 'car model', run: () => loadCarModel() });

  let done = 0;
  const total = jobs.length;
  report(0.02, 'Loading sky + textures…');
  _promise = Promise.all(jobs.map((job) => Promise.resolve()
    .then(job.run)
    .catch((err) => { console.warn(`[web-ac] asset "${job.label}" failed`, err); return null; })
    .finally(() => {
      done++;
      report(0.05 + 0.9 * (done / total), `Loading ${job.label}…`);
    }))).then(() => {
    _ready = true;
    report(1, 'Ready');
    return true;
  });
  return _promise;
}

/** Load one HDRI on demand (deduped). Resolves to texture or null. */
export function ensureHDRI(name) {
  if (_hdrs.has(name)) return Promise.resolve(_hdrs.get(name));
  if (_hdrPromises.has(name)) return _hdrPromises.get(name);
  const url = HDR_URLS[name];
  if (!url || !canLoad()) return Promise.resolve(null);
  const pr = loadHDRI(name, url).catch((err) => {
    console.warn(`[web-ac] sky "${name}" failed`, err);
    return null;
  });
  _hdrPromises.set(name, pr);
  return pr;
}

export function areAssetsReady() { return _ready; }
export function getHDRI(name) { return _hdrs.get(name) || null; }
export function getTextureSet(name) { return _texSets.get(name) || null; }
export function getCarGLTF() { return _carGltf; }
export function getCarModelStatus() { return _carStatus; }
export function getLoadedHDRIs() { return Array.from(_hdrs.keys()); }
export function getLoadedTextureSets() { return Array.from(_texSets.keys()); }

export default { preloadAssets, getHDRI, getTextureSet, getCarGLTF };
