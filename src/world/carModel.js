// carModel.js — real GLB car body (assets/models/ferrari.glb via assetLoader).
//
// IDENTITY GATE (round2 T1-A4): ferrari.glb is a Ferrari 458 Italia, so it
// is used ONLY for the 458 Italia (and a closed-body Ferrari GT3 if the
// roster ever gains one — it currently has none: GT3 is BMW/McLaren/
// Mercedes). Every other car returns null here and carMesh builds it
// procedurally. The gate lives in this export, so carMesh's broader
// useModelPath check cannot put the 458 body under another car's label
// (the Abarth-in-showroom bug) even though carMesh is owned separately.
//
// buildCarFromModel(carDef, colorHex, opts) clones the parsed template,
// normalizes it into car space (nose -Z, origin ground centre, dimensions
// from carDef), upgrades materials for the PMREM environment, extracts the
// four wheel nodes into steer/spin pivots and returns the same light/material
// contract the procedural builder does. Returns null when the template is
// unavailable or anything throws, so carMesh falls back to procedural.
//
// Model facts (ferrari.glb, verified against the GLB): nose already -Z,
// tire bottoms already y=0, wheel hubs at |x|≈0.83, front z≈-1.155, rear
// z≈+1.496, wheel node rotation -90deg about X (axle = car X).
//
// Shared model geometries and static material replacements are cached and
// flagged (__sharedGeometry / __sharedMaterial) so disposeCarMesh never frees
// them; per-car paint/light materials and aero geometry stay per-car owned.

import * as THREE from 'three';
import { getCarGLTF } from './assetLoader.js';
import * as parts from './carMeshParts.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

const CLASS_DIMS = {
  road:    { lengthM: 4.35, widthM: 1.85, wheelbaseM: 2.55, wheelRadius: 0.335 },
  gt3:     { lengthM: 4.56, widthM: 2.01, wheelbaseM: 2.62, wheelRadius: 0.35 },
  formula: { lengthM: 4.99, widthM: 1.80, wheelbaseM: 3.30, wheelRadius: 0.33 },
  classic: { lengthM: 4.49, widthM: 1.93, wheelbaseM: 2.56, wheelRadius: 0.34 },
  drift:   { lengthM: 4.35, widthM: 1.75, wheelbaseM: 2.57, wheelRadius: 0.32 },
};

/**
 * carModelAppliesTo(carDef) -> bool
 * True only for cars the 458 GLB can honestly represent: the 458 Italia
 * itself, or a closed-body Ferrari GT3 (458/488/296 GT3 class) if one is
 * added to the roster. Open-wheel Ferraris (SF15-T, 312T), drift/classic
 * cars and every non-Ferrari are procedural. Exported so carMesh can
 * tighten its own check to this one line if its owner wishes:
 *   const useModelPath = carModel.carModelAppliesTo?.(carDef) ?? false;
 * (Not required: buildCarFromModel enforces the same gate and returns
 * null, which carMesh already treats as "build procedural".)
 */
export function carModelAppliesTo(carDef) {
  if (!carDef || carDef.noModel) return false;
  const cls = String(carDef.class || 'road').toLowerCase();
  if (cls === 'formula' || cls === 'classic' || cls === 'drift') return false;
  const id = String(carDef.id || '').toLowerCase();
  if (id === 'ferrari-458-italia') return true;
  const brand = String(carDef.brand || '').toLowerCase();
  const name = String(carDef.name || '').toLowerCase();
  // Closed-body Ferrari GT3 (none in the current roster).
  if (cls === 'gt3' && (brand === 'ferrari' || id.startsWith('ferrari-'))) return true;
  // Id-less defs (previews/tests): accept only an explicit 458 identity,
  // never a bare class/brand match.
  if (!id && brand === 'ferrari' && cls === 'road' && name.includes('458')) return true;
  return false;
}

function dimsOf(carDef) {
  const base = CLASS_DIMS[carDef?.class] || CLASS_DIMS.road;
  const lengthM = clamp(num(carDef?.lengthM, base.lengthM), 2.5, 6.5);
  return {
    lengthM,
    widthM: clamp(num(carDef?.widthM, base.widthM), 1.2, 2.6),
    wheelbaseM: clamp(num(carDef?.wheelbaseM, base.wheelbaseM), 1.6, Math.min(4.2, lengthM * 0.92)),
    wheelRadius: clamp(num(carDef?.wheelRadius, base.wheelRadius), 0.2, 0.55),
  };
}

function parseColor(carDef, colorHex) {
  const raw = colorHex ?? carDef?.colors?.[0] ?? 0xc0c4cc;
  const c = new THREE.Color();
  try { c.set(raw); } catch { c.set(0xc0c4cc); }
  return c;
}

function physical(opts) {
  try { return new THREE.MeshPhysicalMaterial(opts); }
  catch {
    const o = { ...opts };
    for (const k of [
      'clearcoat', 'clearcoatRoughness', 'ior', 'specularIntensity',
      'sheen', 'sheenColor', 'sheenRoughness', 'anisotropy', 'anisotropyRotation',
    ]) delete o[k];
    return new THREE.MeshStandardMaterial(o);
  }
}

// -------------------------------------------------------- shared materials

const staticMatCache = new Map(); // src.material.uuid -> replacement
let sharedCarbon = null;

function markSharedMat(m) {
  if (m) m.userData.__sharedMaterial = true;
  return m;
}

function carbonMat() {
  if (!sharedCarbon) {
    sharedCarbon = markSharedMat(physical({
      color: 0x1a1c20, roughness: 0.34, metalness: 0.35,
      clearcoat: 1.0, clearcoatRoughness: 0.06,
      anisotropy: 0.4, envMapIntensity: 1.3,
    }));
  }
  return sharedCarbon;
}

function cachedStatic(src, tag, make) {
  const key = `${src?.uuid || 'anon'}|${tag}`;
  let m = staticMatCache.get(key);
  if (!m) {
    m = markSharedMat(make());
    staticMatCache.set(key, m);
  }
  return m;
}

function srcColor(src, fallback) {
  try { return src && src.color ? src.color.clone() : new THREE.Color(fallback); }
  catch { return new THREE.Color(fallback); }
}

/**
 * Resolve a source GLTF material into the upgraded material + category.
 * ctx carries the per-car paint/brake/headlight materials.
 */
function resolveMaterial(src, ctx) {
  if (!src) return { mat: null, cat: 'default' };
  const n = String(src.name || '').toLowerCase();
  const nm = n.replace(/\s+/g, '_');

  if (nm.includes('body_color') || nm === 'body') {
    return { mat: ctx.paint, cat: 'paint' };
  }
  if (nm.includes('taillight') || nm.includes('lights_red') || nm.includes('light_red')) {
    return { mat: ctx.brake, cat: 'brake' };
  }
  if (nm.includes('projector')) {
    return { mat: ctx.headlight, cat: 'headlight' };
  }
  if (nm.includes('turn_signal') || nm.includes('signal')) {
    return {
      mat: cachedStatic(src, 'amber', () => physical({
        color: 0xcc7711, emissive: 0xcc6600, emissiveIntensity: 0.55,
        roughness: 0.18, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.05,
        ior: 1.5, specularIntensity: 1.0, envMapIntensity: 1.25,
      })),
      cat: 'amber',
    };
  }
  if (nm.includes('glass')) {
    return {
      mat: cachedStatic(src, 'glass', () => physical({
        // 0.62 (was 0.8 over near-black): with the interior shells stripped
        // the cabin/seats should read through the glass instead of the
        // greenhouse rendering as a solid black box.
        color: 0x16222e, metalness: 0.0, roughness: 0.04,
        transparent: true, opacity: 0.62, depthWrite: false,
        clearcoat: 1.0, clearcoatRoughness: 0.02,
        ior: 1.5, specularIntensity: 1.0, envMapIntensity: 1.6,
      })),
      cat: 'glass',
    };
  }
  if (nm.includes('tire') || nm.includes('tyre')) {
    return {
      mat: cachedStatic(src, 'tire', () => new THREE.MeshStandardMaterial({
        color: 0x141516, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.35,
      })),
      cat: 'tire',
    };
  }
  if (nm.includes('chrome') || nm.includes('mirror')) {
    return {
      mat: cachedStatic(src, 'chrome', () => physical({
        color: 0xdfe6ea, roughness: 0.13, metalness: 1.0,
        anisotropy: 0.35, envMapIntensity: 1.45,
      })),
      cat: 'chrome',
    };
  }
  if (nm.includes('carbon')) {
    return {
      mat: cachedStatic(src, 'carbon', () => physical({
        color: 0x1a1c20, roughness: 0.34, metalness: 0.35,
        clearcoat: 1.0, clearcoatRoughness: 0.06,
        anisotropy: 0.4, envMapIntensity: 1.3,
      })),
      cat: 'carbon',
    };
  }
  if (nm.includes('leather_red')) {
    return {
      mat: cachedStatic(src, 'leatherRed', () => physical({
        color: srcColor(src, 0x5a2020), roughness: 0.78, metalness: 0.02,
        sheen: 0.5, sheenRoughness: 0.65, sheenColor: new THREE.Color(0xb04a4a),
        envMapIntensity: 0.45,
      })),
      cat: 'leather',
    };
  }
  if (nm.includes('leather')) {
    return {
      mat: cachedStatic(src, 'leather', () => physical({
        color: srcColor(src, 0x24242a), roughness: 0.82, metalness: 0.02,
        sheen: 0.45, sheenRoughness: 0.7, sheenColor: new THREE.Color(0x40444e),
        envMapIntensity: 0.5,
      })),
      cat: 'leather',
    };
  }
  if (nm.includes('carpet')) {
    return {
      mat: cachedStatic(src, 'carpet', () => physical({
        color: srcColor(src, 0x2a2b2f), roughness: 0.95, metalness: 0.0,
        sheen: 0.6, sheenRoughness: 0.85, sheenColor: new THREE.Color(0x55585f),
        envMapIntensity: 0.3,
      })),
      cat: 'carpet',
    };
  }
  if (nm.includes('interior')) {
    return {
      mat: cachedStatic(src, 'interior', () => physical({
        color: srcColor(src, 0x1a1c20), roughness: 0.84, metalness: 0.05,
        sheen: 0.25, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x3a3d44),
        envMapIntensity: 0.45,
      })),
      cat: 'interior',
    };
  }
  if (nm.includes('metal')) {
    return {
      mat: cachedStatic(src, 'metal', () => physical({
        color: 0x9aa0a8, roughness: 0.34, metalness: 0.92,
        anisotropy: 0.45, envMapIntensity: 1.25,
      })),
      cat: 'metal',
    };
  }
  if (nm.includes('plastic')) {
    return {
      mat: cachedStatic(src, 'plastic', () => new THREE.MeshStandardMaterial({
        color: srcColor(src, 0x232426), roughness: 0.72, metalness: 0.06,
        envMapIntensity: 0.55,
      })),
      cat: 'plastic',
    };
  }
  if (nm.includes('yellow') || nm.includes('dodgerblue') || nm.includes('blue')) {
    return {
      mat: cachedStatic(src, 'accent', () => physical({
        color: srcColor(src, 0xf0c000), roughness: 0.28, metalness: 0.35,
        clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.3,
      })),
      cat: 'accent',
    };
  }
  return {
    mat: cachedStatic(src, 'default', () => new THREE.MeshStandardMaterial({
      color: srcColor(src, 0x8a8d93), roughness: 0.62, metalness: 0.18,
      envMapIntensity: 0.8,
    })),
    cat: 'default',
  };
}

// ---------------------------------------------------------------- geometry

function markSharedGeometry(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.userData) o.geometry.userData = {};
    o.geometry.userData.__sharedGeometry = true;
  });
}

function boxBounds(node, target) {
  const box = target || new THREE.Box3();
  box.makeEmpty();
  node.traverse((o) => {
    // Skip hidden meshes (stripped interior shells): Box3.setFromObject
    // would still count them, skewing scale/centre/roof height.
    if (!o.isMesh || !o.geometry || o.visible === false) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    box.union(b);
  });
  return box;
}

/**
 * Hide the GLB's whole-car interior shells. ferrari.glb merges interior
 * trim by material into meshes named interior_dark / interior_light whose
 * bounds span ~4.48m of the car's 4.52m length and ~1.8-2.24m of width —
 * rendered opaque behind the glass they read as a huge black box filling
 * the cabin (car-select reviewer, round 2). Real interior pieces (seats,
 * dash, carpet, steering column, wheel nuts) are far smaller and stay.
 * A mesh is stripped only if an interior material covers >70% of the
 * model's length AND width, so scattered exterior merged meshes
 * (plastic/metal/chrome/glass, similar spans, non-interior materials)
 * are untouched. Returns the number hidden.
 */
function stripInteriorShells(modelRoot) {
  modelRoot.updateMatrixWorld(true);
  const whole = new THREE.Box3().setFromObject(modelRoot);
  const wholeSize = whole.getSize(new THREE.Vector3());
  if (!(wholeSize.x > 0.1 && wholeSize.z > 0.1)) return 0;
  let hidden = 0;
  const size = new THREE.Vector3();
  modelRoot.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const isInterior = mats.some((m) => /interior/i.test(String(m?.name || '')))
      || /^interior(_|$)/i.test(String(o.name || ''));
    if (!isInterior) return;
    boxBounds(o).getSize(size);
    if (size.z > wholeSize.z * 0.70 && size.x > wholeSize.x * 0.70) {
      o.visible = false;
      o.castShadow = false;
      o.receiveShadow = false;
      o.userData.noShadow = true;
      o.userData.__hiddenInteriorShell = true;
      hidden += 1;
    }
  });
  return hidden;
}

function isUnder(node, ancestor) {
  if (!ancestor) return false;
  let p = node;
  while (p) {
    if (p === ancestor) return true;
    p = p.parent;
  }
  return false;
}

// ------------------------------------------------------------------- aero

function addAero(group, carDef, dims, topY, carbon) {
  const cls = carDef?.class || 'road';
  if (cls !== 'gt3' && cls !== 'drift') return;
  const L = dims.lengthM;
  const W = dims.widthM;
  const halfL = L / 2;
  const drift = cls === 'drift';
  const addBox = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, name = 'aero') => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), carbon);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // Front splitter + fence + diffuser.
  addBox(W * 0.94, 0.045, 0.44, 0, 0.095, -halfL + 0.17, 0, 0, 0, 'aeroSplitter');
  for (const s of [-1, 1]) {
    addBox(0.028, 0.14, 0.36, s * W * 0.46, 0.16, -halfL + 0.17, 0, 0, 0, 'splitterFence');
    addBox(0.26, 0.016, 0.16, s * (W / 2 - 0.06), 0.30, -halfL + 0.34,
      0, s * 0.42, s * -0.36, 'aeroCanard');
  }
  addBox(W * 0.70, 0.05, 0.40, 0, 0.18, halfL - 0.15, 0.34, 0, 0, 'aeroDiffuser');
  for (let i = 0; i < 5; i++) {
    const fx = (i / 4 - 0.5) * W * 0.64;
    addBox(0.018, 0.15, 0.34, fx, 0.17, halfL - 0.14, 0.34, 0, 0, 'diffuserFin');
  }

  // Rear wing: deck-mounted (GT3) or swan-neck (drift).
  const deckY = clamp(topY * 0.72, 0.72, 1.0);
  const wingY = clamp(topY * 0.86, 0.86, 1.18);
  const wingZ = halfL - 0.20;
  const span = W * (drift ? 0.92 : 0.86);
  const chord = drift ? 0.40 : 0.34;
  const angle = drift ? 0.26 : 0.20;
  addBox(span, 0.035, chord, 0, wingY, wingZ, -angle, 0, 0, 'aeroWingMain');
  addBox(span * 0.97, 0.028, chord * 0.70, 0, wingY + chord * 0.26, wingZ + chord * 0.34,
    -angle - 0.22, 0, 0, 'aeroWingFlap');
  addBox(span, 0.045, 0.015, 0, wingY + chord * 0.40, wingZ + chord * 0.60,
    -angle - 0.22, 0, 0, 'aeroGurney');
  const endH = drift ? 0.38 : 0.34;
  for (const s of [-1, 1]) {
    addBox(0.026, endH, chord * 1.42, s * span / 2, wingY + 0.03, wingZ + chord * 0.12,
      0, 0, 0, 'aeroWingEndplate');
    if (drift) {
      const pylonH = Math.max(wingY + 0.10 - deckY, 0.10);
      addBox(0.042, pylonH, 0.09, s * span * 0.30, deckY + pylonH / 2, wingZ + 0.05,
        0.10, 0, 0, 'swanNeckPylon');
      addBox(0.042, 0.05, 0.24, s * span * 0.30, wingY + 0.085, wingZ - 0.02,
        0, 0, 0, 'swanNeckArm');
    } else {
      const pylonH = Math.max(wingY - deckY, 0.08);
      addBox(0.05, pylonH, 0.16, s * span * 0.22, deckY + pylonH / 2, wingZ - 0.05,
        -0.16, 0, 0, 'aeroWingPylon');
    }
  }
  if (drift) {
    addBox(W * 0.74, 0.05, 0.16, 0, deckY + 0.015, halfL - 0.10, -0.30, 0, 0, 'ducktail');
  }
}

// ------------------------------------------------------------ surface sample

function doorSurfaceX(modelRoot, paintMeshes, targetY, halfW, maxAbsZ) {
  let best = 0;
  const v = new THREE.Vector3();
  for (const o of paintMeshes) {
    const pos = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    if (!pos) continue;
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (v.y < targetY - 0.10 || v.y > targetY + 0.10) continue;
      if (Math.abs(v.z) > maxAbsZ) continue;
      const ax = Math.abs(v.x);
      if (ax < halfW * 1.02 && ax > best) best = ax;
    }
  }
  return best;
}

// ------------------------------------------------------------------ build

/**
 * buildCarFromModel(carDef, colorHex, opts?) -> result | null
 * opts: { quality: 'low'|'medium'|'high', number }
 * result: { group, brakeLights, headlights, materials, wheels, steerPivots,
 *           steeringWheel }
 */
export function buildCarFromModel(carDef, colorHex, opts = {}) {
  carDef = carDef || {};
  // Identity gate first: non-matching cars never touch the GLB loader and
  // return null, so carMesh builds them procedurally (see header).
  if (!carModelAppliesTo(carDef)) return null;
  let template = null;
  try { template = typeof getCarGLTF === 'function' ? getCarGLTF() : null; }
  catch { template = null; }
  if (!template) return null;

  try {
    const lowQuality = opts.quality === 'low';
    const dims = dimsOf(carDef);
    const paintColor = parseColor(carDef, colorHex);

    const group = new THREE.Group();
    group.name = `carModel:${carDef.id || carDef.class || 'road'}`;

    // Per-car materials (cloned/created per build, disposable).
    const paint = physical({
      color: paintColor,
      ...(typeof parts.paintFinish === 'function'
        ? parts.paintFinish(paintColor)
        : { metalness: 0.35, roughness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.04 }),
      ior: 1.5, specularIntensity: 1.0, envMapIntensity: 1.3,
    });
    const brakeMat = physical({
      color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.25,
      roughness: 0.12, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.04,
      ior: 1.52, specularIntensity: 1.0, envMapIntensity: 1.5,
    });
    const headMat = physical({
      color: 0xdfe8f2, emissive: 0xcfe4ff, emissiveIntensity: 0.15,
      roughness: 0.10, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.04,
      ior: 1.52, specularIntensity: 1.0, envMapIntensity: 1.6,
    });

    const modelRoot = template.clone(true);
    modelRoot.name = 'modelRoot';
    group.add(modelRoot);
    markSharedGeometry(modelRoot);
    // Before any bounds/scale maths, so the shells cannot skew length,
    // centre, grounding or roof height.
    const hiddenInteriorShells = stripInteriorShells(modelRoot);

    const WHEEL_NAMES = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
    const wheelsByName = {};
    for (const n of WHEEL_NAMES) wheelsByName[n] = modelRoot.getObjectByName(n);
    if (WHEEL_NAMES.some((n) => !wheelsByName[n])) {
      console.warn('[carModel] wheel nodes missing from car model');
      return null;
    }

    // --- orientation: nose must point -Z (front wheel z < rear wheel z) ---
    group.updateMatrixWorld(true);
    const posOf = (o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    const frontZ0 = (posOf(wheelsByName.wheel_fl).z + posOf(wheelsByName.wheel_fr).z) / 2;
    const rearZ0 = (posOf(wheelsByName.wheel_rl).z + posOf(wheelsByName.wheel_rr).z) / 2;
    if (frontZ0 > rearZ0) {
      modelRoot.rotation.y = Math.PI;
      group.updateMatrixWorld(true);
    }

    // --- uniform scale to length, mild x correction to width ---
    // boxBounds (not Box3.setFromObject) so stripped interior shells are
    // excluded. For the 458: model ~4.53m long, tyre outer width ~1.91m,
    // carDef 4.53 x 1.94m, so s ~= 1.00 and xExtra ~= 1.02 (no distortion);
    // scaled roof lands ~1.24m, tyre bottoms grounded at y = 0 below.
    group.updateMatrixWorld(true);
    let box = boxBounds(modelRoot);
    const modelLen = box.max.z - box.min.z;
    const modelHeight = box.max.y - box.min.y;
    if (!(modelLen > 0.2) || !Number.isFinite(modelHeight)
        || modelHeight < 0.4 || modelHeight > modelLen * 0.6) {
      console.warn('[carModel] implausible model bounds, using procedural fallback');
      return null;
    }
    const s = dims.lengthM / modelLen;
    const wheelBoxes = {};
    let wMinX = Infinity;
    let wMaxX = -Infinity;
    for (const n of WHEEL_NAMES) {
      wheelBoxes[n] = boxBounds(wheelsByName[n]);
      wMinX = Math.min(wMinX, wheelBoxes[n].min.x);
      wMaxX = Math.max(wMaxX, wheelBoxes[n].max.x);
    }
    const modelWidth = wMaxX - wMinX;
    const xExtra = modelWidth > 0.1
      ? clamp((dims.widthM / modelWidth) / s, 0.86, 1.14) : 1;
    const sx = s * xExtra;
    modelRoot.scale.set(sx, s, s);
    group.updateMatrixWorld(true);

    // --- centre x/z, sit tire bottoms exactly on y = 0 ---
    box = boxBounds(modelRoot);
    let wheelMinY = Infinity;
    for (const n of WHEEL_NAMES) {
      wheelBoxes[n] = boxBounds(wheelsByName[n]);
      wheelMinY = Math.min(wheelMinY, wheelBoxes[n].min.y);
    }
    if (!Number.isFinite(wheelMinY)) wheelMinY = box.min.y;
    modelRoot.position.x -= (box.min.x + box.max.x) / 2;
    modelRoot.position.z -= (box.min.z + box.max.z) / 2;
    modelRoot.position.y -= wheelMinY;
    group.updateMatrixWorld(true);
    box = boxBounds(modelRoot);
    const topY = box.max.y;
    if (!Number.isFinite(topY) || topY < 0.5 || topY > 2.2) {
      console.warn('[carModel] implausible scaled height, using procedural fallback');
      return null;
    }
    group.userData.__carModel = 'ferrari-458-glb';
    group.userData.__hiddenInteriorShells = hiddenInteriorShells;
    group.userData.__modelDims = { ...dims, topY };

    // --- materials / lights ---
    const ctx = { paint, brake: brakeMat, headlight: headMat };
    const brakeLights = [];
    const headlights = [];
    const paintMeshes = [];
    let glassMat = null;
    let carbonFiberMat = null;
    const steeringNode = modelRoot.getObjectByName('steering_wheel');

    modelRoot.traverse((o) => {
      if (!o.isMesh) return;
      const isArray = Array.isArray(o.material);
      const srcs = isArray ? o.material : [o.material];
      const cats = [];
      const next = srcs.map((src) => {
        const r = resolveMaterial(src, ctx);
        cats.push(r.cat);
        if (r.cat === 'glass' && !glassMat) glassMat = r.mat;
        if (r.cat === 'carbon' && !carbonFiberMat) carbonFiberMat = r.mat;
        return r.mat;
      });
      o.material = isArray ? next : next[0];
      const has = (c) => cats.includes(c);

      if (has('paint')) {
        paintMeshes.push(o);
        o.userData.__isPaint = true;
      }
      if (has('brake') || has('headlight') || has('amber') || has('glass')) {
        o.userData.noShadow = true;
        if (has('glass')) o.receiveShadow = false;
      }
      if (has('interior') || has('leather') || has('carpet')) {
        o.userData.noShadow = true;
        if (lowQuality) o.visible = false;
      }
      // Tail lights = Taillight_Glass outside the steering wheel.
      if (has('brake') && !isUnder(o, steeringNode)) brakeLights.push(o);
      if (has('headlight')) headlights.push(o);
    });
    if (lowQuality && steeringNode) steeringNode.visible = false;

    // --- extract wheel nodes into steer/spin pivots ---
    group.updateMatrixWorld(true);
    const entries = [];
    for (const n of WHEEL_NAMES) {
      const node = wheelsByName[n];
      if (!node || !node.parent) continue;
      const worldPos = posOf(node);
      const worldQuat = new THREE.Quaternion();
      node.getWorldQuaternion(worldQuat);
      const wb = boxBounds(node).getSize(new THREE.Vector3());
      let axis = 'x';
      if (wb.z <= wb.x && wb.z <= wb.y) axis = 'z';
      else if (wb.y <= wb.x && wb.y <= wb.z) axis = 'y';

      node.parent.remove(node);
      node.position.set(0, 0, 0);
      node.quaternion.copy(worldQuat);

      const holder = new THREE.Group();
      holder.name = `${n}_holder`;
      holder.scale.set(sx, s, s);
      if (axis === 'z') holder.rotation.y = Math.PI / 2;
      else if (axis === 'y') holder.rotation.x = -Math.PI / 2;
      holder.add(node);

      const spin = new THREE.Group();
      spin.name = `${n}_spin`;
      spin.add(holder);

      const pivot = new THREE.Group();
      pivot.name = `${n}_pivot`;
      pivot.rotation.order = 'YXZ';
      pivot.position.copy(worldPos);
      pivot.userData.side = Math.sign(worldPos.x) || 1;
      pivot.userData.camber = 0;
      pivot.add(spin);
      group.add(pivot);
      entries.push({ pivot, spin, front: worldPos.z < 0, x: worldPos.x, z: worldPos.z });
    }
    if (entries.length !== 4 || entries.filter((e) => e.front).length !== 2) {
      console.warn('[carModel] wheel extraction failed');
      return null;
    }
    entries.sort((a, b) => {
      if (a.front !== b.front) return a.front ? -1 : 1;
      return a.x - b.x;
    });
    const wheels = entries.map((e) => e.spin);
    const steerPivots = entries.filter((e) => e.front).map((e) => e.pivot);

    // --- class aero add-ons & number roundels ---
    const carbon = carbonMat();
    addAero(group, carDef, dims, topY, carbon);

    // Race classes carry door roundels even without an explicit number
    // (per-skin number from makeLiveryTexture); road cars stay plain.
    const raceClass = ['gt3', 'drift', 'formula', 'classic'].includes(carDef.class);
    if ((opts.number != null || raceClass) && typeof parts.makeLiveryTexture === 'function') {
      try {
        const tex = parts.makeLiveryTexture(carDef, paintColor, opts.number);
        if (tex) {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          if (!tex.userData) tex.userData = {};
          tex.userData.__shared = true;
          const roundelMat = physical({
            map: tex, transparent: true, alphaTest: 0.04, depthWrite: false,
            roughness: 0.32, metalness: 0.15,
            clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.1,
            polygonOffset: true, polygonOffsetFactor: -2,
          });
          const size = 0.52;
          const ry = clamp(topY * 0.45, 0.42, 0.66);
          const sideX = doorSurfaceX(modelRoot, paintMeshes, ry, dims.widthM / 2, dims.lengthM * 0.16);
          const px = (sideX > 0.15 ? sideX : dims.widthM / 2 - 0.03) + 0.006;
          for (const sd of [-1, 1]) {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), roundelMat);
            m.name = 'doorRoundel';
            m.position.set(sd * px, ry, 0.02);
            m.rotation.y = sd * Math.PI / 2;
            m.renderOrder = 2;
            m.userData.noShadow = true;
            group.add(m);
          }
        }
      } catch { /* roundels are cosmetic */ }
    }

    return {
      group,
      brakeLights,
      headlights,
      materials: {
        paint,
        glass: glassMat,
        carbon: carbonFiberMat || carbon,
        brake: brakeMat,
        headlight: headMat,
      },
      wheels,
      steerPivots,
      steeringWheel: steeringNode || null,
    };
  } catch (err) {
    console.warn('[carModel] build failed, using procedural fallback', err);
    return null;
  }
}

export default buildCarFromModel;
