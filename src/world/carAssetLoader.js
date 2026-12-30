// carAssetLoader.js — cached real 3D .glb car loader & normalizer for WEB-AC.
//
// Lazily initializes Three.js r188 GLTFLoader + DRACOLoader + MeshoptDecoder
// using relative ./vendor/ paths so the app runs cleanly both at / and under
// the GitHub Pages subpath /web-ac/.
//
// Safe in Node unit tests and offline mode: if window/document/fetch are absent
// or a model fails to load, the procedural car built by carMesh.js remains visible.

import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/loaders/GLTFLoader.js';
import { DRACOLoader } from '../../vendor/loaders/DRACOLoader.js';
import { MeshoptDecoder } from '../../vendor/libs/meshopt_decoder.module.js';

const MANIFEST_URL = './assets/cars/manifest.json';
const DRACO_PATH = './vendor/draco/';
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

// Fallback ID -> local GLB mapping (mirrors assets/cars/manifest.json for the
// full 48-car roster). Paths stay relative for GitHub Pages /web-ac/.
const DEFAULT_MODEL_MAP = {
  'abarth-500-assetto-corse':  { path: './assets/cars/abarth-500.glb', yawOffset: Math.PI },
  'bmw-m3-e92':                { path: './assets/cars/bmw-m3-e92.glb', yawOffset: Math.PI },
  'ferrari-458-italia':        { path: './assets/cars/ferrari-458.glb', yawOffset: 0 },
  'nissan-gt-r-nismo':         { path: './assets/cars/nissan-gtr.glb', yawOffset: Math.PI },
  'bmw-z4-gt3':                { path: './assets/cars/bmw-z4-gt3.glb', yawOffset: 0 },
  'mclaren-mp4-12c-gt3':       { path: './assets/cars/mclaren-mp4-12c.glb', yawOffset: Math.PI },
  'mercedes-benz-sls-amg-gt3': { path: './assets/cars/mercedes-amg-gt3.glb', yawOffset: Math.PI, hideNodes: ['Plane_4', 'Object_4'] },
  'ferrari-sf15-t':            { path: './assets/cars/ferrari-sf15t.glb', yawOffset: Math.PI },
  'ferrari-312t':              { path: './assets/cars/ferrari-312t.glb', yawOffset: Math.PI },
  'bmw-m3-e30-drift':          { path: './assets/cars/bmw-e30-drift.glb', yawOffset: Math.PI, hideNodes: ['Object_18'] },
  'lotus-elise-sc':            { path: './assets/cars/lotus-elise.glb', yawOffset: Math.PI },
  'ktm-x-bow-r':               { path: './assets/cars/lotus-elise.glb', yawOffset: Math.PI },
  'mazda-mx-5-na':             { path: './assets/cars/mazda-mx5.glb', yawOffset: Math.PI, groundByLargest: true },
  'toyota-gt86':               { path: './assets/cars/toyota-gt86.glb', yawOffset: Math.PI, hideNodes: ['Circle_0'] },
  'bmw-m3-e30':                { path: './assets/cars/bmw-e30-drift.glb', yawOffset: Math.PI, hideNodes: ['Object_18'] },
  'audi-sport-quattro':        { path: './assets/cars/audi-quattro.glb', yawOffset: Math.PI },
  'bmw-1m-coupe':              { path: './assets/cars/bmw-m3-e92.glb', yawOffset: Math.PI },
  'lotus-exige-s-v6':          { path: './assets/cars/lotus-elise.glb', yawOffset: Math.PI },
  'ferrari-488-gt3':           { path: './assets/cars/ferrari-488-gt3.glb', yawOffset: 0 },
  'porsche-911-gt3-r':         { path: './assets/cars/porsche-911-gt3.glb', yawOffset: Math.PI },
  'audi-r8-lms':               { path: './assets/cars/audi-r8-lms.glb', yawOffset: Math.PI },
  'lamborghini-huracan-gt3':   { path: './assets/cars/lamborghini-huracan-gt3.glb', yawOffset: Math.PI },
  'lotus-49':                  { path: './assets/cars/ferrari-312t.glb', yawOffset: Math.PI },
  'mazda-787b':                { path: './assets/cars/classic-gp.glb', yawOffset: Math.PI },
  'ferrari-laferrari':         { path: './assets/cars/ferrari-laferrari.glb', yawOffset: Math.PI },
  'mclaren-p1':                { path: './assets/cars/mclaren-p1.glb', yawOffset: Math.PI },
  'porsche-911-gt3-rs':        { path: './assets/cars/porsche-gt3-rs.glb', yawOffset: Math.PI },
  'pagani-huayra':             { path: './assets/cars/pagani-huayra.glb', yawOffset: Math.PI },
  'alfa-romeo-4c':             { path: './assets/cars/alfa-romeo-4c.glb', yawOffset: 0 },
  'nissan-skyline-r34':        { path: './assets/cars/nissan-skyline-r34.glb', yawOffset: Math.PI },
  'toyota-ae86-drift':         { path: './assets/cars/toyota-ae86.glb', yawOffset: Math.PI },
  'ferrari-f40':               { path: './assets/cars/ferrari-f40.glb', yawOffset: Math.PI },
  'toyota-supra-mk4':          { path: './assets/cars/toyota-supra-mk4.glb', yawOffset: Math.PI },
  'honda-nsx-r':               { path: './assets/cars/honda-nsx.glb', yawOffset: Math.PI },
  'mazda-rx-7-fd':             { path: './assets/cars/mazda-rx-7-fd.glb', yawOffset: Math.PI },
  'nissan-silvia-s15-drift':   { path: './assets/cars/nissan-silvia-s15.glb', yawOffset: Math.PI },
  'ford-mustang-gt3':          { path: './assets/cars/ford-mustang-gt3.glb', yawOffset: Math.PI },
  'aston-martin-vantage-gt3':  { path: './assets/cars/aston-martin-vantage.glb', yawOffset: Math.PI },
  'lamborghini-aventador-svj': { path: './assets/cars/lamborghini-aventador-svj.glb', yawOffset: Math.PI },
  'porsche-918-spyder':        { path: './assets/cars/porsche-918-spyder.glb', yawOffset: Math.PI },
  'mclaren-senna':             { path: './assets/cars/mclaren-senna.glb', yawOffset: Math.PI },
  'audi-r18-lmp1':             { path: './assets/cars/audi-r18.glb', yawOffset: Math.PI },
  'aston-martin-amr23':        { path: './assets/cars/aston-martin-f1-amr23.glb', yawOffset: Math.PI },
  'mclaren-mcl60':             { path: './assets/cars/mclaren-mcl60-f1.glb', yawOffset: Math.PI },
  'ford-gt40-mk2':             { path: './assets/cars/ford-gt40-mark.glb', yawOffset: Math.PI },
  'mercedes-190e-evo2':        { path: './assets/cars/mercedes-benz-190e-evo.glb', yawOffset: Math.PI },
  'bmw-m4-csl':                { path: './assets/cars/bmw-m4-csl.glb', yawOffset: Math.PI },
  'corvette-c8':               { path: './assets/cars/chevrolet-corvette-c8.glb', yawOffset: 0 },
};

const CLASS_FALLBACK_MODEL = {
  road: './assets/cars/ferrari-458.glb',
  gt3: './assets/cars/porsche-911-gt3.glb',
  formula: './assets/cars/ferrari-sf15t.glb',
  classic: './assets/cars/classic-gp.glb',
  drift: './assets/cars/toyota-ae86.glb',
};

const GLASS_RE = /(glass|window|windshield|windscreen|visor|canopy)/i;
const TYRE_RE = /(tyre|tire|rubber|sidewall)/i;
const RIM_RE = /(rim|wheel|caliper|disc|brake|metal|chrome|exhaust)/i;
const PAINT_NAME_RE = /(paint|body|car_paint|carpaint|chassis|exterior|coat|lacquer|metal|color|primary|shell|fender|hood|bonnet|door|roof|bumper|panel|main|livery|wing|aero|side)/i;
const SKIP_PAINT_RE = /(glass|window|windshield|windscreen|light|lamp|head|tail|brake|disc|disk|caliper|tyre|tire|wheel|rim|rubber|carbon|interior|seat|dash|steer|mirror|chrome|exhaust|grille|grill|net|decal|sticker|badge|logo|plate|num|emblem|shadow|ao|ground|plane|plastic)/i;
const WHEEL_NAME_RE = /(wheel|rim|tyre|tire)[_\s\-]*(fl|fr|rl|rr|lf|rf|lr|rear_l|rear_r|front_l|front_r)|^(fl|fr|rl|rr|lf|rf|lr)[_\s\-]*(wheel|rim|tyre|tire)/i;
const EXACT_WHEEL_ROOT_RE = /^(wheel|whl)[_\s\-]*(fl|fr|rl|rr|lf|rf|lr)$|^(fl|fr|rl|rr|lf|rf|lr)[_\s\-]*(wheel|whl)$/i;
const SKIP_WHEEL_RE = /(caliper|brake|disc|disk|susp|arch|well|hub|knuckle|arm|liner|steer|shadow|dummy|spacer|bolt|lug|nut)/i;

const BRAKE_HARDWARE_RE = /(caliper|disc|disk|brake[\s_\-]*(pad|line|pedal|pipe|fluid|reservoir|duct|vent|cooling|hose)|brakelines?|brakepedal|rotor|drum|tailgate|grille|grill|license[\s_\-]*plate|plate|mirror|windshield|windscreen|window|tint|frame|hub|knuckle|susp|arch|liner|seat|interior|dash|gauge|dial|display|screen|button|switch|exhaust|tyre|tire|wheel|rims?|undercarriage|underbody|engine|muffler|radiator|spring|shock|strut|sway|control[\s_\-]*arm|halfshaft|driveshaft|axle|detail|details|body|skirt|sideskirt|side[\s_\-]*skirt|wing|spoiler|hood|bonnet|roof|fender|door|bumper|panel|chassis|trim|alcantara|alc)/i;
const BRAKE_LIGHT_RE = /\b(brake[\s_\-]*(light|lamp)|tail[\s_\-]*(light|lamp)|stop[\s_\-]*(light|lamp)|rear[\s_\-]*(light|lamp)|taillight|taillamp|brakelight|brakelamp|stoplight|backlight|red[\s_\-]*light|redlight|lamp_r|light_r|lanterna|freio|rearlight|rearlamp|luci[\s_]*posteriori|farois?[\s_]*tras|farol[\s_]*tras)\b/i;
const BRAKE_EXPLICIT_RE = /\b(taillight|taillamp|brakelight|brakelamp|stoplight|backlight|rearlight|rearlamp|lanterna|freio)\b/i;
const HEADLIGHT_RE = /\b(headlight|head[\s_\-]*light|headlamp|front[\s_\-]*light|front[\s_\-]*lamp|light[\s_\-]*front|lamp[\s_\-]*front|drl|xenon|led_f|lamp_f|light_f|farol|farois?[\s_]*frent|fari[\s_]*anter|koplamp|phare)\b/i;
const ANY_LIGHT_RE = /\b(light|lamp|drl|xenon|farol|farois|fanale|faro|koplamp|phare)\b/i;

let _loader = null;
let _manifestPromise = null;
let _manifest = null;
const _modelCache = new Map(); // url -> Promise<{ template: THREE.Group, wheelInfo, bodyMaterials }>

function canLoadInEnv() {
  return typeof window !== 'undefined' && typeof document !== 'undefined' && typeof fetch === 'function';
}

function getLoader() {
  if (_loader) return _loader;
  const loader = new GLTFLoader();
  try {
    const draco = new DRACOLoader();
    draco.setDecoderPath(DRACO_PATH);
    loader.setDRACOLoader(draco);
  } catch (err) {
    console.warn('[carAssetLoader] DRACOLoader init skipped:', err?.message || err);
  }
  try {
    if (MeshoptDecoder) loader.setMeshoptDecoder(MeshoptDecoder);
  } catch (err) {
    console.warn('[carAssetLoader] MeshoptDecoder init skipped:', err?.message || err);
  }
  _loader = loader;
  return loader;
}

function loadManifest() {
  if (_manifestPromise) return _manifestPromise;
  if (!canLoadInEnv()) {
    _manifestPromise = Promise.resolve(null);
    return _manifestPromise;
  }
  _manifestPromise = fetch(MANIFEST_URL)
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      _manifest = json;
      return json;
    })
    .catch(() => null);
  return _manifestPromise;
}

function buildEntryMeta(path, carDef, manEntry, defEntry) {
  const file = String(path || '').trim().split('/').pop();
  const modMeta = _manifest?.models?.[file];
  const hideNodes = [
    ...(Array.isArray(modMeta?.hideNodes) ? modMeta.hideNodes : []),
    ...(Array.isArray(defEntry?.hideNodes) ? defEntry.hideNodes : []),
    ...(Array.isArray(manEntry?.hideNodes) ? manEntry.hideNodes : []),
  ];
  return {
    path: String(path).trim(),
    yawOffset: Number.isFinite(carDef?.modelYawOffset)
      ? carDef.modelYawOffset
      : Number.isFinite(manEntry?.yawOffset)
        ? manEntry.yawOffset
        : Number.isFinite(modMeta?.yawOffset)
          ? modMeta.yawOffset
          : (Number.isFinite(defEntry?.yawOffset) ? defEntry.yawOffset : 0),
    hideNodes: [...new Set(hideNodes)],
    groundByLargest: Boolean(modMeta?.groundByLargest || defEntry?.groundByLargest || manEntry?.groundByLargest),
    yOffset: Number.isFinite(manEntry?.yOffset)
      ? manEntry.yOffset
      : Number.isFinite(modMeta?.yOffset)
        ? modMeta.yOffset
        : (Number.isFinite(defEntry?.yOffset) ? defEntry.yOffset : 0),
  };
}

function resolveEntry(carDef) {
  if (!carDef) return null;
  const id = String(carDef.id || '').toLowerCase();
  const manEntry = _manifest?.cars?.[id];
  const defEntry = DEFAULT_MODEL_MAP[id];
  if (typeof carDef.modelPath === 'string' && carDef.modelPath.trim()) {
    return buildEntryMeta(carDef.modelPath, carDef, manEntry, defEntry);
  }
  if (manEntry?.path) {
    return buildEntryMeta(manEntry.path, carDef, manEntry, defEntry);
  }
  if (defEntry?.path) {
    return buildEntryMeta(defEntry.path, carDef, manEntry, defEntry);
  }

  // Fuzzy match on name/brand if new roster ID differs slightly.
  const hay = `${id} ${carDef.brand || ''} ${carDef.name || ''}`.toLowerCase();
  const fuzzy = [
    ['458', 'ferrari-458.glb'],
    ['488', 'ferrari-458.glb'],
    ['laferrari', 'ferrari-laferrari.glb'],
    ['sf15', 'ferrari-sf15t.glb'],
    ['312t', 'ferrari-312t.glb'],
    ['abarth', 'abarth-500.glb'],
    ['500 ', 'abarth-500.glb'],
    ['m3 e92', 'bmw-m3-e92.glb'],
    ['1m', 'bmw-m3-e92.glb'],
    ['e30', 'bmw-e30-drift.glb'],
    ['z4', 'bmw-z4-gt3.glb'],
    ['gt3 rs', 'porsche-gt3-rs.glb'],
    ['911 gt3', 'porsche-911-gt3.glb'],
    ['917', 'classic-gp.glb'],
    ['787b', 'classic-gp.glb'],
    ['r8', 'audi-r8-lms.glb'],
    ['quattro', 'audi-quattro.glb'],
    ['p1', 'mclaren-p1.glb'],
    ['650s', 'mclaren-650s-gt3.glb'],
    ['720s', 'mclaren-650s-gt3.glb'],
    ['mp4-12c', 'mclaren-mp4-12c.glb'],
    ['huracan', 'lamborghini-huracan-gt3.glb'],
    ['gallardo', 'lamborghini-huracan-gt3.glb'],
    ['sls', 'mercedes-amg-gt3.glb'],
    ['amg gt', 'mercedes-amg-gt3.glb'],
    ['mx-5', 'mazda-mx5.glb'],
    ['mx5', 'mazda-mx5.glb'],
    ['miata', 'mazda-mx5.glb'],
    ['4c', 'alfa-romeo-4c.glb'],
    ['elise', 'lotus-elise.glb'],
    ['exige', 'lotus-elise.glb'],
    ['exos', 'lotus-exos-125.glb'],
    ['type 49', 'ferrari-312t.glb'],
    ['lotus-49', 'ferrari-312t.glb'],
    ['ae86', 'toyota-ae86.glb'],
    ['gt86', 'toyota-gt86.glb'],
    ['r34', 'nissan-skyline-r34.glb'],
    ['skyline', 'nissan-skyline-r34.glb'],
    ['gt-r', 'nissan-gtr.glb'],
    ['gtr', 'nissan-gtr.glb'],
    ['huayra', 'pagani-huayra.glb'],
    ['x-bow', 'lotus-elise.glb'],
  ];
  for (const [needle, file] of fuzzy) {
    if (hay.includes(needle)) {
      return buildEntryMeta(`./assets/cars/${file}`, carDef, null, null);
    }
  }
  const fallbackPath = CLASS_FALLBACK_MODEL[carDef.class] || CLASS_FALLBACK_MODEL.road;
  return buildEntryMeta(fallbackPath, carDef, null, null);
}

export function resolveCarModelPath(carDef) {
  return resolveEntry(carDef)?.path || null;
}

function enhanceCarMaterials(root) {
  const glassRe = GLASS_RE;
  const tyreRe = TYRE_RE;
  const rimRe = RIM_RE;
  const paintRe = PAINT_NAME_RE;

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    const meshName = obj.name || '';
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (!m || !m.isMaterial) continue;
      // Ensure texture color spaces are accurate (color maps sRGB, data maps Linear)
      if (m.map && 'colorSpace' in m.map) m.map.colorSpace = THREE.SRGBColorSpace;
      if (m.emissiveMap && 'colorSpace' in m.emissiveMap) m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      for (const dataKey of ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
        if (m[dataKey] && 'colorSpace' in m[dataKey]) m[dataKey].colorSpace = THREE.NoColorSpace;
      }

      const tag = `${meshName} ${m.name || ''}`;
      if (glassRe.test(tag)) {
        if ('roughness' in m) m.roughness = Math.min(m.roughness ?? 0.08, 0.12);
        if ('envMapIntensity' in m) m.envMapIntensity = 1.6;
        m.transparent = true;
        m.opacity = Math.min(Number.isFinite(m.opacity) ? m.opacity : 0.2, 0.2);
        m.depthWrite = false;
      } else if (tyreRe.test(tag)) {
        if ('roughness' in m) m.roughness = Math.max(m.roughness ?? 0.85, 0.82);
        if ('metalness' in m) m.metalness = Math.min(m.metalness ?? 0.05, 0.06);
        if ('envMapIntensity' in m) m.envMapIntensity = 0.42;
      } else if (paintRe.test(tag) || (m.clearcoat && m.clearcoat > 0.15)) {
        // Baseline template preparation only; per-car clearcoat paint is
        // cloned onto MeshPhysicalMaterial in applyCarPaint() below so the
        // cached template materials are never mutated per car.
        if ('envMapIntensity' in m) m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, 1.35);
        if ('clearcoat' in m) {
          m.clearcoat = Math.max(m.clearcoat || 0, 0.92);
          m.clearcoatRoughness = Math.min(m.clearcoatRoughness ?? 0.12, 0.09);
        }
      } else if (rimRe.test(tag)) {
        if ('envMapIntensity' in m) m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, 1.35);
      } else if ('envMapIntensity' in m) {
        m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, 1.15);
      }
      m.needsUpdate = true;
    }
  });
}

function tagShared(root) {
  root.traverse((obj) => {
    obj.userData = obj.userData || {};
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.geometry) {
        obj.geometry.userData = obj.geometry.userData || {};
        obj.geometry.userData.shared = true;
        obj.geometry.userData.__sharedGeometry = true;
      }
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of mats) {
        m.userData = m.userData || {};
        m.userData.shared = true;
        m.userData.__sharedMaterial = true;
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
          if (m[k]) {
            m[k].userData = m[k].userData || {};
            m[k].userData.shared = true;
            m[k].userData.__shared = true;
          }
        }
      }
    }
  });
}

function isChainVisible(obj, stopAt = null) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    if (cur === stopAt) break;
    cur = cur.parent;
  }
  return true;
}

function computeVisibleBounds(root, filterFn = null) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const corner = new THREE.Vector3();
  root.traverse((obj) => {
    if (!obj.isMesh || !isChainVisible(obj, root)) return;
    if (filterFn && !filterFn(obj)) return;
    const geom = obj.geometry;
    // Skinned meshes have bind-pose vertex data that can lie far outside the
    // posed silhouette; use their posed bounding box instead of raw positions.
    if (obj.isSkinnedMesh && typeof obj.computeBoundingBox === 'function') {
      obj.computeBoundingBox();
      const bb = obj.boundingBox;
      if (bb && !bb.isEmpty()) {
        for (let ix = 0; ix < 2; ix++) {
          for (let iy = 0; iy < 2; iy++) {
            for (let iz = 0; iz < 2; iz++) {
              corner.set(
                ix ? bb.max.x : bb.min.x,
                iy ? bb.max.y : bb.min.y,
                iz ? bb.max.z : bb.min.z,
              ).applyMatrix4(obj.matrixWorld);
              if (Number.isFinite(corner.x) && Number.isFinite(corner.y) && Number.isFinite(corner.z)) {
                box.expandByPoint(corner);
              }
            }
          }
        }
      }
      return;
    }
    const pos = geom?.attributes?.position;
    if (pos && pos.count > 0) {
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
        if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
          box.expandByPoint(v);
        }
      }
      return;
    }
    if (geom) {
      if (!geom.boundingBox) geom.computeBoundingBox();
      const bb = geom.boundingBox;
      if (bb && !bb.isEmpty()) {
        for (let ix = 0; ix < 2; ix++) {
          for (let iy = 0; iy < 2; iy++) {
            for (let iz = 0; iz < 2; iz++) {
              corner.set(
                ix ? bb.max.x : bb.min.x,
                iy ? bb.max.y : bb.min.y,
                iz ? bb.max.z : bb.min.z,
              ).applyMatrix4(obj.matrixWorld);
              if (Number.isFinite(corner.x) && Number.isFinite(corner.y) && Number.isFinite(corner.z)) {
                box.expandByPoint(corner);
              }
            }
          }
        }
      }
    }
  });
  return box;
}

function isFlatGroundHelper(mesh, overallSize) {
  const name = `${mesh.name || ''} ${mesh.material?.name || ''}`;
  if (/(shadow|ground|plane|floor|ao_plane)/i.test(name)) {
    const b = computeVisibleBounds(mesh);
    if (b.isEmpty()) return false;
    const sz = b.getSize(new THREE.Vector3());
    if (sz.y < Math.max(0.05, overallSize.y * 0.04)) return true;
  }
  return false;
}

export function normalizeScene(rawScene, yawOffset = 0, opts = {}) {
  const holder = new THREE.Group();
  holder.name = 'glbNormalizedRoot';

  const model = rawScene;
  const hideNames = new Set(Array.isArray(opts.hideNodes) ? opts.hideNodes : []);
  if (hideNames.size > 0) {
    model.traverse((obj) => {
      if (hideNames.has(obj.name)) obj.visible = false;
    });
  }
  model.updateMatrixWorld(true);

  const box0 = computeVisibleBounds(model);
  const size0 = box0.getSize(new THREE.Vector3());
  if (box0.isEmpty() || !Number.isFinite(size0.x) || size0.length() < 1e-4) {
    throw new Error('GLB bounding box is empty/invalid');
  }

  // Drop giant studio shadow planes and groundByLargest helper tools baked into GLBs.
  const toRemove = [];
  model.traverse((obj) => {
    if (!obj.isMesh || !isChainVisible(obj, model)) return;
    if (opts.groundByLargest && /(wrench|tool|disc\.00|dummy|helper|empty)/i.test(obj.name || '')) {
      toRemove.push(obj);
      return;
    }
    if (isFlatGroundHelper(obj, size0)) {
      toRemove.push(obj);
      return;
    }
    const b = computeVisibleBounds(obj);
    if (b.isEmpty()) return;
    const sz = b.getSize(new THREE.Vector3());
    if (sz.y < 0.06 && Math.max(sz.x, sz.z) > 6.5) toRemove.push(obj);
  });
  for (const obj of toRemove) obj.visible = false;

  const box = computeVisibleBounds(model);
  const size = (box.isEmpty() ? box0 : box).getSize(new THREE.Vector3());

  // Orient length axis along Z, plus explicit manifest/carDef yawOffset.
  let autoYaw = 0;
  if (size.x > size.z * 1.15) {
    autoYaw = Math.PI / 2;
  }
  // Apply rotation via an inner pivot so centering/grounding stays exact.
  const rotPivot = new THREE.Group();
  rotPivot.add(model);
  rotPivot.rotation.y = autoYaw + (Number.isFinite(yawOffset) ? yawOffset : 0);
  rotPivot.updateMatrixWorld(true);

  const boxRot = computeVisibleBounds(rotPivot);
  const sizeRot = boxRot.getSize(new THREE.Vector3());
  const centerRot = boxRot.getCenter(new THREE.Vector3());

  // Normalize to unit-length = 1.0 along Z (caller scales per carDef.lengthM).
  const normScale = 1 / Math.max(0.001, sizeRot.z);
  rotPivot.scale.setScalar(normScale);
  rotPivot.position.set(
    -centerRot.x * normScale,
    -boxRot.min.y * normScale + (Number.isFinite(opts.yOffset) ? opts.yOffset : 0),
    -centerRot.z * normScale,
  );
  rotPivot.updateMatrixWorld(true);

  holder.add(rotPivot);
  holder.userData.normAspect = {
    xOverZ: sizeRot.x / Math.max(0.001, sizeRot.z),
    yOverZ: sizeRot.y / Math.max(0.001, sizeRot.z),
  };

  enhanceCarMaterials(holder);
  tagShared(holder);
  return holder;
}

function fetchModel(path, yawOffset, opts = {}) {
  const hideKey = Array.isArray(opts.hideNodes) && opts.hideNodes.length
    ? [...opts.hideNodes].sort().join(',')
    : '';
  const key = `${path}::${yawOffset.toFixed(4)}::${hideKey}::${opts.groundByLargest ? 1 : 0}::${num(opts.yOffset, 0).toFixed(4)}`;
  if (_modelCache.has(key)) return _modelCache.get(key);

  const p = new Promise((resolve, reject) => {
    const loader = getLoader();
    loader.load(
      path,
      (gltf) => {
        try {
          const normalized = normalizeScene(gltf.scene, yawOffset, opts);
          resolve(normalized);
        } catch (err) {
          reject(err);
        }
      },
      undefined,
      (err) => reject(err || new Error(`Failed to load GLB: ${path}`)),
    );
  }).catch((err) => {
    _modelCache.delete(key);
    throw err;
  });

  _modelCache.set(key, p);
  return p;
}

// ------------------------------------------------------- per-car GLB helpers

// Per-mesh triangle surface area in the cloned root's local (normalized) space,
// used to find the body shell material when a GLB has only generic names.
function computeMeshSurfaceArea(mesh, invRootWorld) {
  const geom = mesh.geometry;
  const pos = geom?.attributes?.position;
  if (!pos || pos.count < 3) return 0;
  const index = geom.index;
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  if (triCount <= 0) return 0;
  const rel = new THREE.Matrix4().multiplyMatrices(invRootWorld, mesh.matrixWorld);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cr = new THREE.Vector3();
  let area = 0;
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    if (i0 >= pos.count || i1 >= pos.count || i2 >= pos.count) continue;
    a.fromBufferAttribute(pos, i0).applyMatrix4(rel);
    b.fromBufferAttribute(pos, i1).applyMatrix4(rel);
    c.fromBufferAttribute(pos, i2).applyMatrix4(rel);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    cr.crossVectors(ab, ac);
    area += cr.length() * 0.5;
  }
  return area;
}

// Axis-aligned bounds of every node in the cloned root's own local space
// (normalized length=1, ground y=0, nose -Z), independent of scene placement.
export function buildCloneBoundsMap(root) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const boxes = new Map();
  const rel = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const visit = (obj, chainVisible) => {
    const visible = chainVisible && obj.visible !== false;
    const box = new THREE.Box3();
    if (obj.isMesh && visible) {
      const geom = obj.geometry;
      if (geom) {
        let bb = null;
        if (obj.isSkinnedMesh && typeof obj.computeBoundingBox === 'function') {
          obj.computeBoundingBox();
          bb = obj.boundingBox;
        } else {
          if (!geom.boundingBox) geom.computeBoundingBox();
          bb = geom.boundingBox;
        }
        if (bb && !bb.isEmpty()) {
          rel.multiplyMatrices(invRoot, obj.matrixWorld);
          const mb = new THREE.Box3();
          for (let ix = 0; ix < 2; ix++) {
            for (let iy = 0; iy < 2; iy++) {
              for (let iz = 0; iz < 2; iz++) {
                v.set(
                  ix ? bb.max.x : bb.min.x,
                  iy ? bb.max.y : bb.min.y,
                  iz ? bb.max.z : bb.min.z,
                ).applyMatrix4(rel);
                if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
                  mb.expandByPoint(v);
                }
              }
            }
          }
          box.union(mb);
        }
      }
    }
    if (visible && obj.children) {
      for (const child of obj.children) {
        const cb = visit(child, visible);
        if (!cb.isEmpty()) box.union(cb);
      }
    }
    boxes.set(obj, box);
    return box;
  };
  const rootBox = visit(root, true);
  return { boxes, rootBox };
}

function replaceMaterialRefs(root, fromMat, toMat) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    if (Array.isArray(obj.material)) {
      let changed = false;
      const next = obj.material.map((m) => {
        if (m === fromMat) { changed = true; return toMat; }
        return m;
      });
      if (changed) obj.material = next;
    } else if (obj.material === fromMat) {
      obj.material = toMat;
    }
  });
}

/**
 * Per-car paint & glass pass. Never mutates cached/template GLB materials:
 * untextured body paint is cloned into a MeshPhysicalMaterial with studio
 * clearcoat; textured liveries are preserved untouched; glass is cloned and
 * tuned to roughness <= 0.12 / envMapIntensity 1.6.
 */
export function applyCarPaint(clonedRoot, colorHex) {
  if (!clonedRoot) return;
  let targetColor = null;
  if (typeof colorHex === 'string' && colorHex) {
    try { targetColor = new THREE.Color(colorHex); } catch { targetColor = null; }
  } else if (typeof colorHex === 'number' && Number.isFinite(colorHex)) {
    try { targetColor = new THREE.Color(colorHex); } catch { targetColor = null; }
  }

  clonedRoot.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(clonedRoot.matrixWorld).invert();

  const glassCandidates = new Set();
  const namedPaint = new Set();
  const fallbackEntries = [];

  clonedRoot.traverse((obj) => {
    if (!obj.isMesh || !isChainVisible(obj, clonedRoot)) return;
    const meshName = obj.name || '';
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat || !mat.isMaterial || !mat.color) continue;
      const matName = mat.name || '';
      const combined = `${meshName} ${matName}`;
      if (GLASS_RE.test(combined)) {
        glassCandidates.add(mat);
        continue;
      }
      if (SKIP_PAINT_RE.test(combined)) continue;
      if (mat.transparent && (mat.opacity ?? 1) < 0.9) continue;
      if (mat.map) continue; // preserve textured liveries
      const nameHit = PAINT_NAME_RE.test(combined)
        || (Number.isFinite(mat.clearcoat) && mat.clearcoat > 0.25);
      if (nameHit) {
        namedPaint.add(mat);
      } else {
        fallbackEntries.push({ mesh: obj, mat });
      }
    }
  });

  // If no body-paint material was identified by name, use the largest-surface
  // -area untextured colored exterior mesh that survives the exclusion list.
  let selectedPaint = namedPaint;
  if (selectedPaint.size === 0 && fallbackEntries.length > 0) {
    const areaCache = new Map();
    let best = null;
    let bestArea = 0;
    for (const { mesh, mat } of fallbackEntries) {
      let area = areaCache.get(mesh);
      if (area === undefined) {
        area = computeMeshSurfaceArea(mesh, invRoot);
        areaCache.set(mesh, area);
      }
      if (area > bestArea) {
        bestArea = area;
        best = mat;
      }
    }
    if (best && bestArea > 0) selectedPaint = new Set([best]);
  }

  const ownedClones = new Map();
  const applyClone = (orig, next) => {
    ownedClones.set(orig, next);
    replaceMaterialRefs(clonedRoot, orig, next);
  };

  for (const mat of selectedPaint) {
    if (ownedClones.has(mat)) continue;
    let next = null;
    try {
      if (mat.isMeshPhysicalMaterial) {
        next = mat.clone();
      } else {
        next = new THREE.MeshPhysicalMaterial();
        if (mat.isMeshStandardMaterial) {
          THREE.MeshStandardMaterial.prototype.copy.call(next, mat);
        } else {
          if (mat.color) next.color.copy(mat.color);
          if (mat.name) next.name = mat.name;
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap']) {
            if (mat[k] !== undefined) next[k] = mat[k];
          }
          if (Number.isFinite(mat.roughness)) next.roughness = mat.roughness;
          if (Number.isFinite(mat.metalness)) next.metalness = mat.metalness;
          if (mat.emissive && next.emissive) next.emissive.copy(mat.emissive);
          if (Number.isFinite(mat.emissiveIntensity)) next.emissiveIntensity = mat.emissiveIntensity;
          if (Number.isFinite(mat.opacity)) next.opacity = mat.opacity;
          next.transparent = !!mat.transparent;
          if (Number.isFinite(mat.alphaTest)) next.alphaTest = mat.alphaTest;
          if (mat.side !== undefined) next.side = mat.side;
        }
      }
    } catch {
      try { next = mat.clone(); } catch { continue; }
    }
    if (!next) continue;
    next.name = mat.name || next.name;
    next.userData = { ...(mat.userData || {}), shared: false, __sharedMaterial: false };
    if (targetColor && next.color) next.color.copy(targetColor);
    next.clearcoat = 0.92;
    next.clearcoatRoughness = 0.09;
    if ('envMapIntensity' in next) next.envMapIntensity = 1.35;
    next.needsUpdate = true;
    applyClone(mat, next);
  }

  for (const mat of glassCandidates) {
    let next;
    try { next = mat.clone(); } catch { continue; }
    next.userData = { ...(mat.userData || {}), shared: false, __sharedMaterial: false };
    if ('roughness' in next) {
      next.roughness = Math.min(Number.isFinite(next.roughness) ? next.roughness : 0.08, 0.12);
    }
    if ('envMapIntensity' in next) next.envMapIntensity = 1.6;
    next.needsUpdate = true;
    applyClone(mat, next);
  }
}

// ------------------------------------------------------ GLB light harvesting

function isClearlyRedLamp(mat) {
  if (!mat) return false;
  const redDom = (col) => {
    if (!col || !Number.isFinite(col.r)) return false;
    return col.r > 0.22 && col.r > (col.g ?? 0) * 1.65 && col.r > (col.b ?? 0) * 1.65;
  };
  const e = mat.emissive;
  const eOn = num(mat.emissiveIntensity, 1) > 0.05;
  if (e && redDom(e) && eOn) return true;
  if ((mat.transmission > 0 || (mat.transparent && (mat.opacity ?? 1) < 0.9)) && redDom(mat.color)) return true;
  return false;
}

function hasEmissiveSignal(mat) {
  if (!mat) return false;
  if (mat.emissiveMap) return true;
  const e = mat.emissive;
  const intensity = num(mat.emissiveIntensity, 1);
  if (e && intensity > 0.02) {
    const lum = (e.r ?? 0) * 0.299 + (e.g ?? 0) * 0.587 + (e.b ?? 0) * 0.114;
    if (lum > 0.04) return true;
  }
  return false;
}

/**
 * Scan GLB meshes/materials for brake/tail and head lamps, clone their
 * materials per-car and append records to the same arrays carMesh.syncCarMesh
 * drives: { mat, baseEmissive, rain }.
 */
export function collectGlbLightRecords(clonedRoot, carGroup, boundsMap) {
  if (!clonedRoot || !carGroup) return { brake: [], head: [] };
  const map = boundsMap || buildCloneBoundsMap(clonedRoot);
  const rootBox = map.rootBox;
  if (rootBox.isEmpty()) return { brake: [], head: [] };
  const rootCenter = rootBox.getCenter(new THREE.Vector3());
  const rootSize = rootBox.getSize(new THREE.Vector3());
  const rootDiag = Math.max(0.1, rootSize.length());
  const rearLimit = rootCenter.z + Math.max(0.05, rootSize.z * 0.30);
  const frontLimit = rootCenter.z - Math.max(0.05, rootSize.z * 0.30);

  const brakeCache = new Map();
  const headCache = new Map();
  const brakeRecords = [];
  const headRecords = [];
  const supersededOwned = new Set();

  const getLightClone = (orig, kind, cache, records) => {
    if (cache.has(orig)) return cache.get(orig);
    let clone;
    try { clone = orig.clone(); } catch { return null; }
    const baseEmissive = Math.max(0.6, num(orig.emissiveIntensity, 1));
    clone.userData = { ...(orig.userData || {}), shared: false, __sharedMaterial: false };
    if (clone.emissive && typeof clone.emissive.setHex === 'function') {
      clone.emissive.setHex(kind === 'brake' ? 0xff1f1f : 0xdceaff);
    }
    if ('emissiveIntensity' in clone) {
      clone.emissiveIntensity = kind === 'brake' ? 0.22 : 0;
    }
    clone.needsUpdate = true;
    cache.set(orig, clone);
    if (orig.userData?.shared === false && orig.userData?.__sharedMaterial === false) {
      supersededOwned.add(orig);
    }
    records.push({ mat: clone, baseEmissive, rain: false });
    return clone;
  };

  clonedRoot.traverse((obj) => {
    if (!obj.isMesh || !isChainVisible(obj, clonedRoot)) return;
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    if (mats.length === 0) return;
    const box = map.boxes.get(obj);
    const hasBox = Boolean(box && !box.isEmpty());
    const center = hasBox ? box.getCenter(new THREE.Vector3()) : null;
    const meshSize = hasBox ? box.getSize(new THREE.Vector3()) : null;
    // Reject large body/panel/skirt meshes that happen to share a lamp material name.
    if (meshSize && (meshSize.length() > rootDiag * 0.45 || meshSize.z > rootSize.z * 0.36)) return;
    const nearRear = Boolean(center && center.z > rearLimit);
    const nearFront = Boolean(center && center.z < frontLimit);
    const tags = [obj.name || ''];
    let p = obj.parent;
    let depth = 0;
    while (p && p !== clonedRoot && depth < 2) {
      if (p.name) tags.push(p.name);
      p = p.parent;
      depth++;
    }

    let changed = false;
    const nextMats = mats.map((mat) => {
      if (!mat || !mat.isMaterial) return mat;
      if (!('emissive' in mat) || !('emissiveIntensity' in mat)) return mat;
      const combined = `${tags.join(' ')} ${mat.name || ''}`;
      if (!combined.trim()) return mat;
      if (BRAKE_HARDWARE_RE.test(combined)) return mat;
      const isBrakeName = BRAKE_LIGHT_RE.test(combined);
      const isHeadName = HEADLIGHT_RE.test(combined);
      const anyLight = ANY_LIGHT_RE.test(combined);
      const red = isClearlyRedLamp(mat);
      const emissive = hasEmissiveSignal(mat);

      let brakeMatch = false;
      if (nearRear && !isHeadName) {
        if (isBrakeName && (BRAKE_EXPLICIT_RE.test(combined) || red || emissive)) {
          brakeMatch = true;
        } else if (red) {
          brakeMatch = true;
        }
      }

      let headMatch = false;
      if (!brakeMatch && nearFront && !red && !isBrakeName) {
        if (isHeadName || (anyLight && (emissive || (mat.transparent && (mat.opacity ?? 1) < 0.95)))) {
          headMatch = true;
        }
      }

      if (brakeMatch) {
        const clone = getLightClone(mat, 'brake', brakeCache, brakeRecords);
        if (clone) { changed = true; return clone; }
      } else if (headMatch) {
        const clone = getLightClone(mat, 'head', headCache, headRecords);
        if (clone) { changed = true; return clone; }
      }
      return mat;
    });
    if (changed) {
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    }
  });

  if (supersededOwned.size > 0) {
    const stillUsed = new Set();
    clonedRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      const ms = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of ms) if (supersededOwned.has(m)) stillUsed.add(m);
    });
    for (const m of supersededOwned) {
      if (!stillUsed.has(m)) {
        try { m.dispose?.(); } catch { /* ignore */ }
      }
    }
  }

  carGroup.userData = carGroup.userData || {};
  if (brakeRecords.length > 0) {
    if (!Array.isArray(carGroup.userData._brakeRecords)) carGroup.userData._brakeRecords = [];
    carGroup.userData._brakeRecords.push(...brakeRecords);
  }
  if (headRecords.length > 0) {
    if (!Array.isArray(carGroup.userData._headRecords)) carGroup.userData._headRecords = [];
    carGroup.userData._headRecords.push(...headRecords);
    if (typeof carGroup.userData.setHeadlights === 'function') {
      // Normalise the new GLB records to the current switch state (off at
      // birth, or bright if state.headlights was already true before load).
      carGroup.userData.setHeadlights(!!carGroup.userData.headlightsOn);
    }
  }
  return { brake: brakeRecords, head: headRecords };
}

// ------------------------------------------------------- wheel extraction

function tokenizeName(name) {
  return String(name || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function isWheelToken(token) {
  return /^(wheel|wheels|whl|rim|rims|tyre|tyres|tire|tires)/.test(token);
}

function slotFromWheelTokens(tokens) {
  let front = null;
  let side = null;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'front' || t === 'fwd' || t === 'ft') front = true;
    else if (t === 'rear' || t === 'back' || t === 'bk') front = false;
    else if (t === 'left' || t === 'l') side = -1;
    else if (t === 'right' || t === 'r') side = 1;
    else if (/^(fl|lf|fr|rf|rl|lr|rr)$/.test(t)) {
      if (t.includes('f')) front = true;
      else if (t.includes('r')) front = false;
      const codeSide = t.includes('l') ? -1 : 1;
      if (side === null) side = codeSide;
    }
  }
  if (front === null || side === null) return null;
  return (front ? 0 : 2) + (side > 0 ? 1 : 0);
}

function isAncestorOrSame(a, b) {
  let cur = b;
  while (cur) {
    if (cur === a) return true;
    cur = cur.parent;
  }
  return false;
}

export function extractWheels(clonedRoot, carGroup, boundsMap) {
  if (!clonedRoot || !carGroup) return null;
  const map = boundsMap || buildCloneBoundsMap(clonedRoot);
  const rootBox = map.rootBox;
  if (rootBox.isEmpty()) return null;
  const center = rootBox.getCenter(new THREE.Vector3());
  const size = rootBox.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.x + size.y + size.z) || size.z <= 1e-6) return null;

  const boxOf = (obj) => map.boxes.get(obj) || new THREE.Box3();
  const centerOf = (obj) => {
    const b = boxOf(obj);
    return b.isEmpty() ? null : b.getCenter(new THREE.Vector3());
  };

  const exact = [null, null, null, null];
  const loose = [null, null, null, null];

  clonedRoot.traverse((obj) => {
    if (obj === clonedRoot || !obj.parent || !isChainVisible(obj, clonedRoot)) return;
    const rawName = (obj.name || '').trim();
    if (!rawName) return;
    const tokens = tokenizeName(rawName);
    if (!tokens.some(isWheelToken)) return;
    if (tokens.includes('steering') || tokens.includes('driving')) return;
    const low = rawName.toLowerCase();
    if (SKIP_WHEEL_RE.test(low)) return;
    let nameSlot = slotFromWheelTokens(tokens);
    if (nameSlot === null) return;
    if (EXACT_WHEEL_ROOT_RE.test(low)) {
      if (!exact[nameSlot] || (!obj.isMesh && exact[nameSlot].isMesh)) exact[nameSlot] = obj;
      return;
    }
    if (WHEEL_NAME_RE.test(low) || /(wheel|whl|rim|tyre|tire)/i.test(low)) {
      if (!loose[nameSlot]) loose[nameSlot] = obj;
    }
  });

  const validate = (slots) => {
    if (!slots.every(Boolean)) return false;
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        if (isAncestorOrSame(slots[i], slots[j]) || isAncestorOrSame(slots[j], slots[i])) {
          return false;
        }
      }
    }
    const pts = slots.map(centerOf);
    if (pts.some((p) => !p)) return false;
    const epsX = Math.max(1e-3, size.x * 0.02);
    const epsZ = Math.max(1e-3, size.z * 0.02);
    if (!(pts[0].x < center.x - epsX && pts[2].x < center.x - epsX)) return false;
    if (!(pts[1].x > center.x + epsX && pts[3].x > center.x + epsX)) return false;
    if (!(pts[0].z < center.z - epsZ && pts[1].z < center.z - epsZ)) return false;
    if (!(pts[2].z > center.z + epsZ && pts[3].z > center.z + epsZ)) return false;
    return true;
  };

  // Geometric corner-quadrant detection fallback for GLBs without wheel names.
  const detectCornerWheels = () => {
    const buckets = [[], [], [], []];
    const minSpan = size.z * 0.06;
    const maxSpan = size.z * 0.26;
    const epsX = Math.max(1e-3, size.x * 0.02);
    const epsZ = Math.max(1e-3, size.z * 0.02);
    clonedRoot.traverse((obj) => {
      if (obj === clonedRoot || !obj.parent || !isChainVisible(obj, clonedRoot)) return;
      const b = map.boxes.get(obj);
      if (!b || b.isEmpty()) return;
      const s = b.getSize(new THREE.Vector3());
      const c = b.getCenter(new THREE.Vector3());
      if (!Number.isFinite(s.x + s.y + s.z) || !Number.isFinite(c.x + c.y + c.z)) return;
      const span = Math.max(s.x, s.y, s.z);
      const dia = Math.max(s.y, s.z);
      if (span < minSpan || span > maxSpan) return;
      if (dia > maxSpan) return;
      if (Math.min(s.y, s.z) < dia * 0.5) return;
      if (s.x < size.z * 0.015 || s.x > dia * 1.25) return;
      const dx = c.x - center.x;
      const dz = c.z - center.z;
      if (Math.abs(dx) < size.x * 0.20) return;
      if (Math.abs(dz) < size.z * 0.15) return;
      const relY = (c.y - rootBox.min.y) / Math.max(size.y, 1e-6);
      if (relY < 0.10 || relY > 0.48) return;
      if (b.min.y - rootBox.min.y > size.y * 0.38) return;
      if (b.max.y > rootBox.min.y + size.y * 0.80) return;
      const nm = obj.name || '';
      const wheelishName = /(wheel|whl|rim|tyre|tire)/i.test(nm);
      if (SKIP_WHEEL_RE.test(nm.toLowerCase())) return;
      if (!wheelishName && /(light|lamp|head|tail|brake|caliper|disc|disk|mirror|glass|window|door|bumper|fender|hood|bonnet|trunk|boot|wing|spoiler|exhaust|seat|dash|steer|engine|radiator|susp|frame|panel|grille|grill|badge|logo|plate|undercarriage|floor|exhaust)/i.test(nm)) return;
      const slot = (dz < 0 ? 0 : 2) + (dx > 0 ? 1 : 0);
      buckets[slot].push({ obj, box: b, center: c, size: s, span });
    });
    const chosen = buckets.map((list) => {
      if (list.length === 0) return null;
      list.sort((a, b) => {
        if (Math.abs(b.span - a.span) > 1e-4) return b.span - a.span;
        return (a.obj.isMesh ? 1 : 0) - (b.obj.isMesh ? 1 : 0);
      });
      return list[0];
    });
    if (chosen.some((cand) => !cand)) return null;
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const a = chosen[i];
        const b = chosen[j];
        if (isAncestorOrSame(a.obj, b.obj) || isAncestorOrSame(b.obj, a.obj)) return null;
        const inter = a.box.clone().intersect(b.box);
        if (!inter.isEmpty()) {
          const is = inter.getSize(new THREE.Vector3());
          const minVol = Math.min(a.size.x * a.size.y * a.size.z, b.size.x * b.size.y * b.size.z);
          const interVol = is.x * is.y * is.z;
          if (minVol > 1e-9 && interVol / minVol > 0.35) return null;
        }
      }
    }
    const pts = chosen.map((cand) => cand.center);
    if (!(pts[0].x < center.x - epsX && pts[2].x < center.x - epsX)) return null;
    if (!(pts[1].x > center.x + epsX && pts[3].x > center.x + epsX)) return null;
    if (!(pts[0].z < center.z - epsZ && pts[1].z < center.z - epsZ)) return null;
    if (!(pts[2].z > center.z + epsZ && pts[3].z > center.z + epsZ)) return null;
    return chosen.map((cand) => cand.obj);
  };

  let wheels = null;
  if (validate(exact)) wheels = [...exact];
  else {
    const merged = exact.map((w, i) => w || loose[i]);
    if (validate(merged)) wheels = merged;
    else if (validate(loose)) wheels = [...loose];
    else wheels = detectCornerWheels();
  }
  if (!wheels || wheels.length !== 4) return null;

  // Compute the rest-pose transform of each wheel (clone-local -> car rest
  // coordinates = S(scale)) before detaching anything.
  const scale = num(clonedRoot.scale?.x, 1) || 1;
  const invCloneWorld = new THREE.Matrix4().copy(clonedRoot.matrixWorld).invert();
  const entries = wheels.map((wheelObj, slot) => {
    const box = boxOf(wheelObj);
    if (box.isEmpty()) return null;
    const cLocal = box.getCenter(new THREE.Vector3());
    if (!Number.isFinite(cLocal.x + cLocal.y + cLocal.z)) return null;
    const cCar = cLocal.clone().multiplyScalar(scale);
    const M_local = new THREE.Matrix4().multiplyMatrices(invCloneWorld, wheelObj.matrixWorld);
    return { wheelObj, slot, cLocal, cCar, M_local };
  });
  if (entries.some((e) => !e)) return null;

  // Mount extracted wheels on the unsprung carGroup root (not bodyGroup) so
  // tyres stay planted at y=0 while the sprung body rolls, pitches and heaves.
  const parent = carGroup;
  const slotNames = ['fl', 'fr', 'rl', 'rr'];

  // Pre-validate all four local decompositions before mutating the scene tree
  // so a bad transform never leaves partially detached wheels behind.
  const prepared = [];
  for (const e of entries) {
    const { wheelObj, slot, cCar, M_local } = e;
    const M_child = new THREE.Matrix4()
      .makeTranslation(-cCar.x, -cCar.y, -cCar.z)
      .multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
      .multiply(M_local);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    try { M_child.decompose(pos, quat, scl); } catch { return null; }
    if (![pos.x, pos.y, pos.z, quat.x, quat.y, quat.z, quat.w, scl.x, scl.y, scl.z].every(Number.isFinite)) {
      return null;
    }
    prepared.push({ wheelObj, slot, cCar, pos, quat, scl });
  }

  const spinPivots = [];
  const steerPivots = [];
  const boxes = [];
  const createdRoots = [];
  const savedOriginals = [];

  for (const item of prepared) {
    const { wheelObj, slot, cCar, pos, quat, scl } = item;
    savedOriginals.push({
      wheelObj,
      parent: wheelObj.parent,
      pos: wheelObj.position.clone(),
      quat: wheelObj.quaternion.clone(),
      scl: wheelObj.scale.clone(),
    });

    const spinPivot = new THREE.Group();
    spinPivot.name = `glbSpin_${slotNames[slot]}`;
    spinPivot.userData = {
      isGLBSpinPivot: true,
      slot,
      wheel: wheelObj,
    };
    spinPivot.position.set(cCar.x, cCar.y, cCar.z);

    let steerPivot = null;
    if (slot < 2) {
      steerPivot = new THREE.Group();
      steerPivot.name = `glbSteer_${slotNames[slot]}`;
      steerPivot.rotation.order = 'YXZ';
      steerPivot.position.set(cCar.x, cCar.y, cCar.z);
      steerPivot.userData = {
        isGLBSteerPivot: true,
        slot,
        side: cCar.x < 0 ? -1 : 1,
        camber: 0,
      };
      parent.add(steerPivot);
      steerPivot.add(spinPivot);
      spinPivot.position.set(0, 0, 0);
      steerPivots.push(steerPivot);
      createdRoots.push(steerPivot);
    } else {
      parent.add(spinPivot);
      createdRoots.push(spinPivot);
    }

    try {
      spinPivot.add(wheelObj);
      wheelObj.matrixAutoUpdate = true;
      wheelObj.position.copy(pos);
      wheelObj.quaternion.copy(quat);
      wheelObj.scale.copy(scl);
      wheelObj.updateMatrix();
    } catch {
      for (const orig of savedOriginals) {
        try {
          orig.parent?.add?.(orig.wheelObj);
          orig.wheelObj.position.copy(orig.pos);
          orig.wheelObj.quaternion.copy(orig.quat);
          orig.wheelObj.scale.copy(orig.scl);
          orig.wheelObj.updateMatrix();
        } catch { /* ignore */ }
      }
      for (const root of createdRoots) {
        try { root.removeFromParent?.(); } catch { /* ignore */ }
      }
      return null;
    }
    wheelObj.userData = wheelObj.userData || {};
    wheelObj.userData.isGLBWheel = true;
    wheelObj.userData.glbSpinPivot = spinPivot;
    spinPivots.push(spinPivot);
    boxes.push(cCar);
  }

  carGroup.updateMatrixWorld(true);
  return {
    wheels: entries.map((e) => e.wheelObj),
    spinPivots,
    steerPivots,
    boxes,
  };
}

function hideProceduralExterior(carGroup) {
  const keepSet = new Set();
  if (carGroup.userData?.glbRoot) keepSet.add(carGroup.userData.glbRoot);
  if (Array.isArray(carGroup.userData?._headlightSpots)) {
    for (const s of carGroup.userData._headlightSpots) keepSet.add(s);
  }
  if (carGroup.userData?.cockpit) keepSet.add(carGroup.userData.cockpit);
  // Every real GLB car keeps its grounded contact shadow.
  carGroup.traverse((obj) => {
    if (obj?.userData?.isBlobShadow === true) keepSet.add(obj);
  });
  for (const child of carGroup.children) {
    if (child?.userData?.isBlobShadow === true) keepSet.add(child);
  }
  // Keep only extracted GLB wheel pivots (never pre-existing procedural pivots).
  if (Array.isArray(carGroup.userData?.glbWheels)) {
    for (const w of carGroup.userData.glbWheels) {
      if (w && (w.userData?.isGLBSpinPivot || w.userData?.isGLBWheel)) {
        keepSet.add(w);
        if (w.userData?.glbSpinPivot) keepSet.add(w.userData.glbSpinPivot);
      }
    }
  }
  if (Array.isArray(carGroup.userData?.steerPivots)) {
    for (const p of carGroup.userData.steerPivots) {
      if (p?.userData?.isGLBSteerPivot) keepSet.add(p);
    }
  }

  const isKept = (obj) => {
    let cur = obj;
    while (cur && cur !== carGroup) {
      if (keepSet.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  for (const child of carGroup.children) {
    if (child === carGroup.userData?.glbRoot) continue;
    if (keepSet.has(child) || isKept(child)) continue;
    // Keep cockpit/light carriers visible; hide body, wing, and procedural wheel placeholders.
    let containsKept = false;
    child.traverse((desc) => {
      if (keepSet.has(desc)) containsKept = true;
    });
    if (!containsKept) {
      child.visible = false;
    } else {
      child.traverse((desc) => {
        if (desc === child || isKept(desc)) return;
        let hasKeptDesc = false;
        desc.traverse((sub) => { if (keepSet.has(sub)) hasKeptDesc = true; });
        if (!hasKeptDesc && desc.isMesh) desc.visible = false;
      });
    }
  }
}

/**
 * Attach a real downloaded .glb car model asynchronously onto `carGroup`.
 * Leaves the procedural mesh visible until the GLB resolves cleanly.
 * Safe no-op in Node or when offline.
 */
export function attachRealCarModel(carGroup, carDef, colorOrLivery) {
  if (!canLoadInEnv() || !carGroup || !carDef) return null;
  if (carGroup.userData?.glbRequested) return carGroup.userData.glbPromise || null;

  carGroup.userData = carGroup.userData || {};
  carGroup.userData.glbRequested = true;

  const paintHex = typeof colorOrLivery === 'string'
    ? colorOrLivery
    : (typeof colorOrLivery === 'number' && Number.isFinite(colorOrLivery)
      ? `#${(colorOrLivery >>> 0).toString(16).padStart(6, '0')}`
      : (colorOrLivery?.base || null));

  const promise = loadManifest()
    .then(() => {
      const entry = resolveEntry(carDef);
      if (!entry?.path) return null;
      return fetchModel(entry.path, entry.yawOffset, entry).then((template) => ({ template, entry }));
    })
    .then((loaded) => {
      if (!loaded || carGroup.userData?.disposed) return null;
      const { template, entry } = loaded;
      const clone = template.clone(true);

      const lengthM = Number.isFinite(carDef.lengthM) ? carDef.lengthM : 4.5;
      const widthM = Number.isFinite(carDef.widthM) ? carDef.widthM : 1.9;
      const asp = template.userData?.normAspect || { xOverZ: 0.42, yOverZ: 0.28 };
      let scale = lengthM;
      // Guard unusually wide/boxy meshes so they don't clip neighbouring grid slots.
      if (asp.xOverZ * scale > widthM * 1.25) {
        scale = (widthM * 1.15) / Math.max(0.01, asp.xOverZ);
      }
      clone.scale.setScalar(scale);

      // Apply requested body paint + clearcoat/glass upgrade unless the entry
      // explicitly wants stock paint colours untouched.
      applyCarPaint(clone, entry.preserveOriginalPaint ? null : paintHex);

      clone.name = `glbCar_${carDef.id || 'car'}`;
      clone.userData = { ...(clone.userData || {}), isRealGLB: true, modelPath: entry.path };

      // Mount inside the sprung roll pivot (bodyGroup) so the real GLB body
      // rolls/pitches/heaves with suspension physics while resting on y=0.
      const bodyGroup = carGroup.userData?.bodyGroup && carGroup.userData.bodyGroup.isObject3D
        ? carGroup.userData.bodyGroup
        : null;
      const rollPivotY = Number.isFinite(carGroup.userData?._rollPivotY)
        ? carGroup.userData._rollPivotY
        : (bodyGroup ? num(bodyGroup.position.y, 0) : 0);
      clone.position.set(0, bodyGroup ? -rollPivotY : 0, 0);

      carGroup.userData.glbRoot = clone;
      (bodyGroup || carGroup).add(clone);

      // Bounds in clone-local space are computed before wheels are detached.
      const boundsMap = buildCloneBoundsMap(clone);
      collectGlbLightRecords(clone, carGroup, boundsMap);

      const extracted = extractWheels(clone, carGroup, boundsMap);
      if (extracted && extracted.wheels && extracted.wheels.length === 4) {
        // Keep ud.glbWheels as the 4 hub-centred spin pivots syncCarMesh
        // rotates; front steering goes through ud.steerPivots (2 pivots).
        carGroup.userData.glbWheels = extracted.spinPivots;
        carGroup.userData.steerPivots = extracted.steerPivots;
        carGroup.userData._glbWheelPivots = extracted;
        const ud = carGroup.userData;
        const trackFront = (Math.abs(extracted.boxes[0].x) + Math.abs(extracted.boxes[1].x)) / 2;
        const trackRear = (Math.abs(extracted.boxes[2].x) + Math.abs(extracted.boxes[3].x)) / 2;
        if (Number.isFinite(trackFront) && trackFront > 0.3) ud._trackF = trackFront;
        if (Number.isFinite(trackRear) && trackRear > 0.3) ud._trackR = trackRear;
        const zFront = (extracted.boxes[0].z + extracted.boxes[1].z) / 2;
        const zRear = (extracted.boxes[2].z + extracted.boxes[3].z) / 2;
        const wb = Math.abs(zRear - zFront);
        if (Number.isFinite(wb) && wb > 1.2 && wb < 4.5 && ud.dims) {
          ud.dims = { ...ud.dims, wheelbaseM: wb };
        }
      }

      // Hide procedural exterior AFTER wheel extraction so only GLB pivots
      // (and never the procedural front steer pivots) stay visible.
      hideProceduralExterior(carGroup);

      carGroup.userData.hasRealGLB = true;
      return clone;
    })
    .catch((err) => {
      console.warn(`[carAssetLoader] Using procedural fallback for ${carDef.id}:`, err?.message || err);
      return null;
    });

  carGroup.userData.glbPromise = promise;
  return promise;
}

export function preloadCarModels(carDefs = []) {
  if (!canLoadInEnv()) return Promise.resolve([]);
  return loadManifest().then(() =>
    Promise.allSettled(
      carDefs.map((d) => {
        const entry = resolveEntry(d);
        return entry?.path ? fetchModel(entry.path, entry.yawOffset, entry) : Promise.resolve(null);
      }),
    ),
  );
}
