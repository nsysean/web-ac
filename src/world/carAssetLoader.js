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

// Fallback ID -> local GLB mapping (mirrors assets/cars/manifest.json for main's 24-car roster).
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
  'bmw-m3-e30-drift':          { path: './assets/cars/bmw-e30-drift.glb', yawOffset: Math.PI },
  'lotus-elise-sc':            { path: './assets/cars/alfa-romeo-4c.glb', yawOffset: 0 },
  'ktm-x-bow-r':               { path: './assets/cars/pagani-huayra.glb', yawOffset: Math.PI },
  'mazda-mx-5-na':             { path: './assets/cars/mazda-mx5.glb', yawOffset: Math.PI, groundByLargest: true },
  'toyota-gt86':               { path: './assets/cars/toyota-ae86.glb', yawOffset: Math.PI },
  'bmw-m3-e30':                { path: './assets/cars/bmw-e30-drift.glb', yawOffset: Math.PI },
  'audi-sport-quattro':        { path: './assets/cars/nissan-skyline-r34.glb', yawOffset: Math.PI },
  'bmw-1m-coupe':              { path: './assets/cars/bmw-m3-e92.glb', yawOffset: Math.PI },
  'lotus-exige-s-v6':          { path: './assets/cars/alfa-romeo-4c.glb', yawOffset: 0 },
  'ferrari-488-gt3':           { path: './assets/cars/ferrari-458.glb', yawOffset: 0 },
  'porsche-911-gt3-r':         { path: './assets/cars/porsche-911-gt3.glb', yawOffset: Math.PI },
  'audi-r8-lms':               { path: './assets/cars/audi-r8-lms.glb', yawOffset: Math.PI },
  'lamborghini-huracan-gt3':   { path: './assets/cars/lamborghini-huracan-gt3.glb', yawOffset: Math.PI },
  'lotus-49':                  { path: './assets/cars/classic-gp.glb', yawOffset: Math.PI },
  'mazda-787b':                { path: './assets/cars/classic-gp.glb', yawOffset: Math.PI },
  'mclaren-650s-gt3':          { path: './assets/cars/mclaren-650s-gt3.glb', yawOffset: Math.PI },
};

const CLASS_FALLBACK_MODEL = {
  road: './assets/cars/ferrari-458.glb',
  gt3: './assets/cars/porsche-911-gt3.glb',
  formula: './assets/cars/ferrari-sf15t.glb',
  classic: './assets/cars/classic-gp.glb',
  drift: './assets/cars/toyota-ae86.glb',
};

const PAINT_NAME_RE = /(body|paint|carpaint|coat|exterior|chassis|shell|bonnet|hood|fender|bumper|door|roof|wing|aero|side)/i;
const SKIP_PAINT_RE = /(glass|window|windshield|windscreen|light|lamp|head|tail|brake|disc|caliper|tyre|tire|wheel|rim|rubber|carbon|interior|seat|dash|steer|mirror|chrome|exhaust|grille|grill|net|decal|sticker|badge|logo|plate|num|emblem|shadow|ao|ground|plane)/i;
const WHEEL_NAME_RE = /(wheel|rim|tyre|tire)[_\s\-]*(fl|fr|rl|rr|lf|rf|lr|rear_l|rear_r|front_l|front_r)|^(fl|fr|rl|rr|lf|rf|lr)[_\s\-]*(wheel|rim|tyre|tire)/i;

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
    ['quattro', 'nissan-skyline-r34.glb'],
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
    ['elise', 'alfa-romeo-4c.glb'],
    ['exige', 'alfa-romeo-4c.glb'],
    ['exos', 'lotus-exos-125.glb'],
    ['type 49', 'classic-gp.glb'],
    ['lotus-49', 'classic-gp.glb'],
    ['ae86', 'toyota-ae86.glb'],
    ['gt86', 'toyota-ae86.glb'],
    ['r34', 'nissan-skyline-r34.glb'],
    ['skyline', 'nissan-skyline-r34.glb'],
    ['gt-r', 'nissan-gtr.glb'],
    ['gtr', 'nissan-gtr.glb'],
    ['huayra', 'pagani-huayra.glb'],
    ['x-bow', 'pagani-huayra.glb'],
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
  const glassRe = /(glass|window|windshield|windscreen|visor|canopy)/i;
  const tyreRe = /(tyre|tire|rubber|sidewall)/i;
  const rimRe = /(rim|wheel|caliper|disc|brake|chrome|metal|exhaust)/i;
  const paintRe = /(body|paint|carpaint|coat|exterior|chassis|shell|bonnet|hood|fender|bumper|door|roof|wing|aero|side)/i;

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
        if ('roughness' in m) m.roughness = Math.min(m.roughness ?? 0.08, 0.08);
        if ('envMapIntensity' in m) m.envMapIntensity = 1.85;
        m.transparent = true;
        m.opacity = Math.min(Number.isFinite(m.opacity) ? m.opacity : 0.2, 0.2);
        m.depthWrite = false;
      } else if (tyreRe.test(tag)) {
        if ('roughness' in m) m.roughness = Math.max(m.roughness ?? 0.85, 0.82);
        if ('metalness' in m) m.metalness = Math.min(m.metalness ?? 0.05, 0.06);
        if ('envMapIntensity' in m) m.envMapIntensity = 0.42;
      } else if (paintRe.test(tag) || (m.clearcoat && m.clearcoat > 0.15)) {
        if ('envMapIntensity' in m) m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, 1.55);
        if ('clearcoat' in m) {
          m.clearcoat = Math.max(m.clearcoat || 0, 0.85);
          m.clearcoatRoughness = Math.min(m.clearcoatRoughness ?? 0.12, 0.12);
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

function normalizeScene(rawScene, yawOffset = 0, opts = {}) {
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
  const key = `${path}::${yawOffset.toFixed(4)}`;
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

const EXACT_WHEEL_ROOT_RE = /^(wheel|whl)[_\s\-]*(fl|fr|rl|rr|lf|rf|lr)$|^(fl|fr|rl|rr|lf|rf|lr)[_\s\-]*(wheel|whl)$/i;
const SKIP_WHEEL_RE = /(caliper|brake|disc|disk|susp|arch|well|hub|knuckle|arm|liner|steer|shadow|dummy|spacer|bolt|lug|nut)/i;

function isAncestorOrSame(a, b) {
  let cur = b;
  while (cur) {
    if (cur === a) return true;
    cur = cur.parent;
  }
  return false;
}

function slotFromName(name) {
  if (/(fl|lf|front_l)/.test(name)) return 0;
  if (/(fr|rf|front_r)/.test(name)) return 1;
  if (/(rl|lr|rear_l)/.test(name)) return 2;
  if (/(rr|rear_r)/.test(name)) return 3;
  return null;
}

function extractWheels(clonedRoot) {
  clonedRoot.updateMatrixWorld(true);
  const rootBox = computeVisibleBounds(clonedRoot);
  if (rootBox.isEmpty()) return null;
  const center = rootBox.getCenter(new THREE.Vector3());
  const exact = [null, null, null, null];
  const loose = [null, null, null, null];

  const worldCenter = (obj) => {
    const b = computeVisibleBounds(obj);
    if (!b.isEmpty()) return b.getCenter(new THREE.Vector3());
    return obj.getWorldPosition(new THREE.Vector3());
  };

  clonedRoot.traverse((obj) => {
    if (obj === clonedRoot || !obj.parent || !isChainVisible(obj, clonedRoot)) return;
    const name = (obj.name || '').trim().toLowerCase();
    if (!name || SKIP_WHEEL_RE.test(name)) return;
    if (EXACT_WHEEL_ROOT_RE.test(name)) {
      const slot = slotFromName(name);
      if (slot !== null && (!exact[slot] || (!obj.isMesh && exact[slot].isMesh))) {
        exact[slot] = obj;
      }
      return;
    }
    if (WHEEL_NAME_RE.test(name)) {
      let slot = slotFromName(name);
      if (slot === null) {
        const p = worldCenter(obj);
        slot = (p.z < center.z ? 0 : 2) + (p.x > center.x ? 1 : 0);
      }
      if (slot !== null && !loose[slot]) loose[slot] = obj;
    }
  });

  const validate = (slots) => {
    if (!slots.every(Boolean)) return false;
    // Reject ancestor/descendant overlaps (e.g. classic-gp g_Tyre_RF_002 inside WHEEL_LF).
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        if (isAncestorOrSame(slots[i], slots[j]) || isAncestorOrSame(slots[j], slots[i])) {
          return false;
        }
      }
    }
    // Validate spatial quadrants against the car's visible center (nose is -Z).
    const pts = slots.map(worldCenter);
    const eps = 0.03;
    if (!(pts[0].x < center.x - eps && pts[2].x < center.x - eps)) return false;
    if (!(pts[1].x > center.x + eps && pts[3].x > center.x + eps)) return false;
    if (!(pts[0].z < center.z - eps && pts[1].z < center.z - eps)) return false;
    if (!(pts[2].z > center.z + eps && pts[3].z > center.z + eps)) return false;
    return true;
  };

  if (validate(exact)) return exact;
  const merged = exact.map((w, i) => w || loose[i]);
  if (validate(merged)) return merged;
  if (validate(loose)) return loose;
  return null;
}

function applyPaintColor(clonedRoot, colorHex) {
  if (!colorHex || typeof colorHex !== 'string') return;
  let targetColor;
  try {
    targetColor = new THREE.Color(colorHex);
  } catch {
    return;
  }

  const candidateMaterials = new Map();
  clonedRoot.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    const meshName = obj.name || '';
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat || !mat.color) continue;
      const matName = mat.name || '';
      const combined = `${meshName} ${matName}`;
      if (SKIP_PAINT_RE.test(combined)) continue;
      if (PAINT_NAME_RE.test(combined) || (mat.clearcoat && mat.clearcoat > 0.25)) {
        if (!candidateMaterials.has(mat)) candidateMaterials.set(mat, mat);
      }
    }
  });

  if (candidateMaterials.size === 0) return;

  for (const mat of candidateMaterials.values()) {
    // Only tint untextured paint materials or clearcoat paints so textured racing liveries stay intact.
    const hasDiffuseTex = Boolean(mat.map);
    if (hasDiffuseTex && !(mat.clearcoat > 0.25)) continue;
    const clone = mat.clone();
    clone.userData = { ...(mat.userData || {}), shared: false, __sharedMaterial: false };
    clone.color.copy(targetColor);
    clonedRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => (m === mat ? clone : m));
      } else if (obj.material === mat) {
        obj.material = clone;
      }
    });
  }
}

function hideProceduralExterior(carGroup) {
  const keepSet = new Set();
  if (carGroup.userData?.glbRoot) keepSet.add(carGroup.userData.glbRoot);
  if (Array.isArray(carGroup.userData?._headlightSpots)) {
    for (const s of carGroup.userData._headlightSpots) keepSet.add(s);
  }
  if (carGroup.userData?.cockpit) keepSet.add(carGroup.userData.cockpit);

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
    if (isKept(child)) continue;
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

      // Apply requested body paint unless the user wants stock GLB appearance untouched.
      if (paintHex && !entry.preserveOriginalPaint) {
        applyPaintColor(clone, paintHex);
      }

      clone.name = `glbCar_${carDef.id || 'car'}`;
      clone.userData = { ...(clone.userData || {}), isRealGLB: true, modelPath: entry.path };

      carGroup.userData.glbRoot = clone;
      carGroup.add(clone);
      hideProceduralExterior(carGroup);

      // Only swap wheel references when all 4 distinct named wheel nodes exist.
      const wheels = extractWheels(clone);
      if (wheels && wheels.length === 4) {
        carGroup.userData.glbWheels = wheels;
      }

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
