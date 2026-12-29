// carMesh.js — car assembly: body (carMeshParts) + wheels + cockpit + lights,
// plus per-frame sync from vehicle state. Original procedural geometry only.
//
// Conventions (binding, see CONTRACT.md / task spec):
//   heading 0 = facing -Z, car nose points -Z, group.rotation.y = -heading.
//   Car origin is ground centre. Left-hand drive: driver at x = -0.36.
//   State: { x, z, heading, vx, vz, speedKmh, rpm, gear, steeringAngle,
//            wheelSpin:[fl,fr,rl,rr] (rad/s, signed so that += spin*dt rolls
//            the wheel correctly, i.e. negative when driving forwards),
//            gLat, gLong (in g; gLong + = accelerating), brake 0..1, ... }
//   CarDef extras used when present: lengthM, widthM, wheelbaseM,
//   wheelRadius, class ('road'|'gt3'|'formula'|'classic'|'drift'), colors[].
//
// buildCarMesh never returns an empty group: if the parts/cockpit builders
// throw or are missing, a procedural fallback body/wheel/cockpit is used.

import * as THREE from 'three';
import * as parts from './carMeshParts.js';
import * as cockpitModule from './cockpit.js';

// ---------------------------------------------------------------- helpers

const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const CLASS_DIMS = {
  road:    { lengthM: 4.40, widthM: 1.85, wheelbaseM: 2.65, wheelRadius: 0.34 },
  gt3:     { lengthM: 4.70, widthM: 2.00, wheelbaseM: 2.70, wheelRadius: 0.36 },
  formula: { lengthM: 5.30, widthM: 2.00, wheelbaseM: 3.30, wheelRadius: 0.37 },
  classic: { lengthM: 4.30, widthM: 1.75, wheelbaseM: 2.50, wheelRadius: 0.35 },
  drift:   { lengthM: 4.50, widthM: 1.90, wheelbaseM: 2.65, wheelRadius: 0.34 },
};

function dimsOf(carDef) {
  const base = CLASS_DIMS[carDef?.class] || CLASS_DIMS.road;
  return {
    lengthM: clamp(num(carDef?.lengthM, base.lengthM), 2.5, 6.5),
    widthM: clamp(num(carDef?.widthM, base.widthM), 1.2, 2.6),
    wheelbaseM: clamp(num(carDef?.wheelbaseM, base.wheelbaseM), 1.6, 4.2),
    wheelRadius: clamp(num(carDef?.wheelRadius, base.wheelRadius), 0.2, 0.55),
  };
}

function normalizeColor(carDef, colorHex) {
  let c = colorHex ?? carDef?.colors?.[0] ?? 0xc0c4cc;
  if (typeof c === 'string') {
    const parsed = parseInt(c.replace(/^#/, ''), 16);
    c = Number.isFinite(parsed) ? parsed : 0xc0c4cc;
  }
  return Number.isFinite(c) ? c : 0xc0c4cc;
}

function setShadows(root, cast) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast && !o.userData.noShadow;
      o.receiveShadow = true;
    }
  });
}

// ------------------------------------------------- fallback procedural car
// Used only if carMeshParts.buildBody/buildWheel throw or are absent.
// Deliberately decent-looking: extruded side profile, glasshouse, class
// aero (GT3/drift wing + splitter, formula wings + open-wheel bodywork,
// classic rounded roof), working brake/headlight meshes.

function paintMaterial(colorHex) {
  return new THREE.MeshPhysicalMaterial({
    color: colorHex, metalness: 0.15, roughness: 0.32,
    clearcoat: 0.7, clearcoatRoughness: 0.25,
  });
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function fallbackBody(carDef, colorHex, dims) {
  const cls = carDef?.class || 'road';
  const { lengthM: L, widthM: W, wheelRadius: r } = dims;
  const group = new THREE.Group();
  const paint = paintMaterial(colorHex);
  const dark = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.7, metalness: 0.2 });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.45, metalness: 0.4 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x10151c, roughness: 0.08, metalness: 0.1,
    transparent: true, opacity: 0.82,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.25, roughness: 0.3,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xdfe8f2, emissive: 0xcfe4ff, emissiveIntensity: 0.15, roughness: 0.2,
  });
  const brakeLights = [];
  const headlights = [];
  const addLights = (y, z, w, h, spread) => {
    for (const s of [-1, 1]) {
      const b = box(w, h, 0.04, brakeMat, s * spread, y, L / 2 - 0.01);
      group.add(b); brakeLights.push(b);
      const hd = box(w * 1.15, h, 0.04, headMat, s * spread, y + 0.02, -L / 2 + 0.01);
      group.add(hd); headlights.push(hd);
    }
  };

  if (cls === 'formula') {
    // Narrow monocoque, sidepods, airbox, front + rear wings, halo-ish hoop.
    const tub = box(0.55, 0.42, L * 0.62, paint, 0, 0.42, 0.25);
    const nose = box(0.26, 0.18, L * 0.34, paint, 0, 0.34, -L * 0.33);
    nose.rotation.x = 0.06;
    group.add(tub, nose);
    for (const s of [-1, 1]) {
      group.add(box(0.42, 0.34, L * 0.34, paint, s * 0.5, 0.34, 0.55)); // sidepod
      group.add(box(0.05, 0.3, 0.5, carbon, s * (W / 2 - 0.04), 0.18, -L / 2 + 0.25)); // FW endplate
    }
    group.add(box(W - 0.06, 0.04, 0.5, carbon, 0, 0.09, -L / 2 + 0.28)); // front wing
    group.add(box(0.34, 0.3, 0.7, paint, 0, 0.78, 0.55));                 // airbox/engine cover
    group.add(box(0.06, 0.34, 0.9, paint, 0, 0.72, 1.25));                // shark fin
    const rw = box(0.95, 0.05, 0.34, carbon, 0, 0.98, L / 2 - 0.22);
    rw.rotation.x = -0.28;
    group.add(rw, box(0.08, 0.5, 0.08, carbon, 0, 0.7, L / 2 - 0.3));
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 20, Math.PI), dark);
    halo.position.set(0, 0.68, -0.15);
    halo.rotation.set(0, Math.PI / 2, 0);
    group.add(halo);
    const rain = box(0.1, 0.16, 0.04, brakeMat, 0, 0.55, L / 2 - 0.02);
    group.add(rain); brakeLights.push(rain);
    return { group, brakeLights, headlights, materials: { paint, glass, carbon } };
  }

  // Closed-body classes: extruded side profile (shape X = car length axis,
  // nose at -X in shape space; rotated so shape -X becomes car -Z).
  const beltY = cls === 'classic' ? 0.72 : 0.66;
  const shape = new THREE.Shape();
  const hl = L / 2;
  shape.moveTo(-hl, 0.16);
  shape.lineTo(-hl, cls === 'classic' ? 0.52 : 0.44);          // nose face
  shape.quadraticCurveTo(-hl + 0.35, beltY - 0.06, -L * 0.18, beltY); // hood
  shape.lineTo(L * 0.28, beltY + 0.03);                        // deck
  shape.quadraticCurveTo(hl - 0.15, beltY, hl, beltY - 0.14);  // tail
  shape.lineTo(hl, 0.18);
  shape.lineTo(-hl, 0.16);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: W - 0.22, bevelEnabled: true, bevelThickness: 0.09,
    bevelSize: 0.08, bevelSegments: 2, steps: 1,
  });
  bodyGeo.translate(0, 0, -(W - 0.22) / 2);
  const body = new THREE.Mesh(bodyGeo, paint);
  body.rotation.y = -Math.PI / 2; // shape +X (tail) -> car +Z, nose -> -Z
  group.add(body);

  // Glasshouse: tapered cabin (4-sided cylinder scaled), classic = rounder.
  const cabinH = cls === 'classic' ? 0.52 : 0.44;
  const cabin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 1, cabinH, 4, 1), glass);
  cabin.rotation.y = Math.PI / 4;
  cabin.scale.set((W - 0.34) / 1.42, 1, (L * 0.42) / 1.42);
  cabin.position.set(0, beltY + cabinH / 2 - 0.02, L * 0.04);
  group.add(cabin);
  const roof = box(W - 0.52, 0.05, L * 0.26, paint, 0, beltY + cabinH - 0.01, L * 0.05);
  group.add(roof);

  // Bumpers / splitter / skirts / mirrors / exhausts.
  group.add(box(W - 0.1, 0.16, 0.18, dark, 0, 0.22, -hl + 0.05));
  group.add(box(W - 0.1, 0.18, 0.16, dark, 0, 0.24, hl - 0.04));
  for (const s of [-1, 1]) {
    group.add(box(0.06, 0.14, L * 0.5, carbon, s * (W / 2 - 0.03), 0.16, 0));
    group.add(box(0.16, 0.09, 0.05, paint, s * (W / 2 + 0.02), beltY + 0.16, -L * 0.14));
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 }));
    ex.rotation.x = Math.PI / 2;
    ex.position.set(s * W * 0.28, 0.2, hl + 0.02);
    group.add(ex);
  }

  if (cls === 'gt3' || cls === 'drift') {
    group.add(box(W - 0.04, 0.05, 0.42, carbon, 0, 0.09, -hl - 0.02)); // splitter
    group.add(box(W - 0.16, 0.12, 0.3, carbon, 0, 0.13, hl - 0.02));   // diffuser
    const wingY = cls === 'drift' ? 1.12 : 1.02;
    const wing = box(W - 0.12, 0.045, cls === 'drift' ? 0.42 : 0.34, carbon, 0, wingY, hl - 0.12);
    wing.rotation.x = cls === 'drift' ? -0.38 : -0.24;
    group.add(wing);
    for (const s of [-1, 1]) {
      group.add(box(0.05, wingY - beltY, 0.1, carbon, s * W * 0.3, (wingY + beltY) / 2, hl - 0.16));
      group.add(box(0.03, 0.24, 0.44, carbon, s * (W / 2 - 0.08), wingY, hl - 0.12));
    }
    // Bonnet vents + roof scoop hint at the class.
    group.add(box(0.5, 0.03, 0.6, carbon, 0, beltY + 0.005, -L * 0.3));
  }
  if (cls === 'classic') {
    // Chrome bumpers + round lamps read instantly as classic.
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.95, roughness: 0.15 });
    group.add(box(W - 0.06, 0.09, 0.1, chrome, 0, 0.3, -hl - 0.03));
    group.add(box(W - 0.06, 0.09, 0.1, chrome, 0, 0.32, hl + 0.03));
    for (const s of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), headMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(s * W * 0.33, 0.56, -hl - 0.01);
      group.add(lamp); headlights.push(lamp);
    }
  }

  addLights(cls === 'classic' ? 0.5 : 0.56, 0, 0.34, 0.1, W * 0.31);
  // Wheel-arch darkening discs behind wheels (cheap depth cue).
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const arch = new THREE.Mesh(new THREE.CircleGeometry(r + 0.07, 20),
      new THREE.MeshBasicMaterial({ color: 0x0a0b0d }));
    arch.position.set(sx * (W / 2 - 0.005), r, sz * dims.wheelbaseM / 2);
    arch.rotation.y = sx * Math.PI / 2;
    arch.userData.noShadow = true;
    group.add(arch);
  }
  return { group, brakeLights, headlights, materials: { paint, glass, carbon } };
}

function fallbackWheel(carDef, front, dims) {
  const cls = carDef?.class || 'road';
  const r = dims.wheelRadius;
  const width = cls === 'formula' ? (front ? 0.38 : 0.44)
    : front ? 0.26 : (cls === 'drift' || cls === 'gt3' ? 0.34 : 0.30);
  const g = new THREE.Group(); // origin at hub, spins around X
  const tyre = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, width, 28),
    new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.92 }));
  tyre.rotation.z = Math.PI / 2; // cylinder axis Y -> X
  g.add(tyre);
  const rimMat = new THREE.MeshStandardMaterial({
    color: cls === 'classic' ? 0xd8dde2 : 0xb9bec6, metalness: 0.85, roughness: 0.3,
  });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, width + 0.012, 20), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 5; i++) {
    const spoke = box(width + 0.02, r * 0.16, r * 0.95, spokeMat);
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    // offset along its local Z so it spans hub->rim after rotation
    spoke.translateZ(r * 0.28);
    g.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, width + 0.03, 12), spokeMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  return g;
}

function fallbackCockpit(carDef, colorHex) {
  const cls = carDef?.class || 'road';
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.85 });
  const trim = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5 });
  group.add(box(1.5, 0.22, 0.45, dark, 0.36, -0.28, -0.55));      // dash (rel. eye)
  group.add(box(0.34, 0.5, 0.9, dark, 0.36, -0.55, 0.15));        // console
  group.add(box(0.55, 0.75, 0.16, dark, 0, -0.45, 0.42));         // seat back
  group.add(box(0.55, 0.14, 0.55, dark, 0, -0.78, 0.12));         // seat base
  group.add(box(1.5, 0.06, 0.06, trim, 0.36, -0.16, -0.72));      // dash trim strip
  const steeringWheel = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 10, 28), dark);
  steeringWheel.add(rim);
  steeringWheel.add(box(0.32, 0.035, 0.03, dark));
  steeringWheel.add(box(0.035, 0.17, 0.03, dark, 0, -0.08, 0));
  steeringWheel.position.set(0, -0.18, -0.38);
  steeringWheel.rotation.x = -0.32;
  group.add(steeringWheel);
  const display = box(0.3, 0.12, 0.02,
    new THREE.MeshStandardMaterial({ color: 0x05070a, emissive: 0x1a3a5c, emissiveIntensity: 0.7 }),
    0, -0.12, -0.5);
  display.rotation.x = -0.32;
  group.add(display);
  if (cls === 'formula') group.position.set(0, 0.82, 0.1);
  else group.position.set(-0.36, 1.05, 0.1);
  return { group, steeringWheel, display };
}

// ------------------------------------------------------------- light rig

// Normalize brake/headlight entries (Mesh | Material | Object3D | Light)
// into controllable records, cloning materials so one car's brake glow
// never lights up every car sharing the parts material.
function collectLights(entries) {
  const records = [];
  const seen = new Set();
  const visit = (o) => {
    if (!o || seen.has(o)) return;
    seen.add(o);
    if (o.isLight) {
      records.push({ light: o, baseIntensity: num(o.intensity, 1) });
      return;
    }
    if (o.isMaterial) {
      records.push({ mat: o, baseEmissive: num(o.emissiveIntensity, 1) });
      return;
    }
    if (o.isMesh) {
      if (Array.isArray(o.material)) o.material = o.material.map((m) => m.clone());
      else if (o.material) o.material = o.material.clone();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m) records.push({ mat: m, baseEmissive: num(m.emissiveIntensity, 1) });
    }
    if (o.children) for (const c of o.children) visit(c);
  };
  for (const e of entries || []) visit(e);
  return records;
}

let blobTexture = null;
function makeBlobShadow(dims) {
  if (!blobTexture) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const ctx = cv.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(0.65, 'rgba(0,0,0,0.32)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    blobTexture = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(dims.widthM * 1.25, dims.lengthM * 1.08),
    new THREE.MeshBasicMaterial({
      map: blobTexture, transparent: true, depthWrite: false, opacity: 0.85,
    }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.015;
  m.renderOrder = 1;
  m.userData.noShadow = true;
  return m;
}

// ------------------------------------------------------------------ build

/**
 * buildCarMesh(carDef, colorHex, opts?) -> THREE.Group
 * opts: { number, quality: 'low'|'medium'|'high' (default 'high'),
 *         headlights: bool (initial), blobShadow: bool (default true) }
 * userData: { wheels:[fl,fr,rl,rr], steerPivots:[fl,fr], steeringWheel,
 *   brakeLights, headlights, cockpit, display, bodyGroup, carDef, colorHex,
 *   number, dims, materials, headlightsOn, setHeadlights(on),
 *   setCockpitVisible(v) }
 */
export function buildCarMesh(carDef, colorHex, opts = {}) {
  carDef = carDef || {};
  const color = normalizeColor(carDef, colorHex);
  const dims = dimsOf(carDef);
  const quality = opts.quality || 'high';
  const castShadows = quality !== 'low';
  const number = opts.number ?? null;

  const root = new THREE.Group();
  root.name = `car:${carDef.id || carDef.class || 'road'}`;

  // Body group pivots near the roll centre so syncCarMesh can apply
  // roll/pitch/bob to the sprung mass while wheels stay planted.
  const ROLL_PIVOT_Y = 0.35;
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = ROLL_PIVOT_Y;
  const sprung = new THREE.Group();
  sprung.position.y = -ROLL_PIVOT_Y;
  bodyGroup.add(sprung);
  root.add(bodyGroup);

  // --- body via parts team, fallback on any failure ---
  let body = null;
  try {
    if (typeof parts.buildBody === 'function') body = parts.buildBody(carDef, color);
  } catch (err) { console.warn('[carMesh] buildBody failed, using fallback', err); }
  if (!body || !body.group) {
    try { body = fallbackBody(carDef, color, dims); }
    catch (err) { console.warn('[carMesh] fallback body failed', err); body = null; }
  }
  if (!body || !body.group) { // last resort: never return empty
    const g = new THREE.Group();
    g.add(box(dims.widthM, 0.55, dims.lengthM, paintMaterial(color), 0, 0.45, 0));
    body = { group: g, brakeLights: [], headlights: [], materials: {} };
  }
  sprung.add(body.group);

  // --- livery / number roundels (defensive; parts may already liveried) ---
  if (number != null && typeof parts.makeLiveryTexture === 'function') {
    try {
      const tex = parts.makeLiveryTexture(carDef, color, number);
      if (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        const liveryMat = body.materials &&
          (body.materials.livery || body.materials.numberRoundel);
        if (liveryMat && 'map' in liveryMat && !liveryMat.map) {
          liveryMat.map = tex;
          liveryMat.needsUpdate = true;
        } else {
          const roundelMat = new THREE.MeshStandardMaterial({
            map: tex, transparent: true, roughness: 0.4, metalness: 0.05,
            polygonOffset: true, polygonOffsetFactor: -2,
          });
          const size = carDef.class === 'formula' ? 0.42 : 0.58;
          for (const s of [-1, 1]) {
            const p = new THREE.Mesh(new THREE.PlaneGeometry(size, size), roundelMat);
            p.position.set(s * (carDef.class === 'formula' ? 0.72 : dims.widthM / 2 + 0.012),
              carDef.class === 'formula' ? 0.42 : 0.58, 0.05);
            p.rotation.y = s * Math.PI / 2;
            p.userData.noShadow = true;
            sprung.add(p);
          }
        }
      }
    } catch (err) { console.warn('[carMesh] livery failed', err); }
  }

  // --- cockpit (interior; group positioned for driver eye) ---
  let cockpit = null;
  if (quality !== 'low' || opts.cockpit) {
    try {
      if (typeof cockpitModule.buildCockpit === 'function') {
        cockpit = cockpitModule.buildCockpit(carDef, color);
      }
    } catch (err) { console.warn('[carMesh] buildCockpit failed, using fallback', err); }
    if (!cockpit || !cockpit.group) {
      try { cockpit = fallbackCockpit(carDef, color); }
      catch (err) { console.warn('[carMesh] fallback cockpit failed', err); }
    }
  }
  let steeringWheel = null;
  let display = null;
  if (cockpit?.group) {
    // Cockpit team positions the group at the driver eye; only place it
    // ourselves if they left it at the origin (built around eye origin).
    if (cockpit.group.position.lengthSq() < 1e-6) {
      if (carDef.class === 'formula') cockpit.group.position.set(0, 0.82, 0.1);
      else cockpit.group.position.set(-0.36, 1.05, 0.1);
    }
    sprung.add(cockpit.group);
    steeringWheel = cockpit.steeringWheel || null;
    display = cockpit.display || null;
  }
  // Wrap the steering wheel in a pivot so sync can spin it about the column
  // axis without clobbering whatever tilt the cockpit builder applied.
  let steeringPivot = null;
  if (steeringWheel?.parent) {
    try {
      steeringPivot = new THREE.Group();
      steeringPivot.position.copy(steeringWheel.position);
      steeringPivot.rotation.copy(steeringWheel.rotation);
      steeringWheel.parent.add(steeringPivot);
      steeringPivot.add(steeringWheel);
      steeringWheel.position.set(0, 0, 0);
      steeringWheel.rotation.set(0, 0, 0);
    } catch { steeringPivot = null; }
  }

  // --- wheels: steer pivots at the corners, spin groups inside ---
  const trackX = dims.widthM / 2 - 0.16;
  const halfBase = dims.wheelbaseM / 2;
  const corners = [
    { x: -trackX, z: -halfBase, front: true },   // fl
    { x: trackX, z: -halfBase, front: true },    // fr
    { x: -trackX, z: halfBase, front: false },   // rl
    { x: trackX, z: halfBase, front: false },    // rr
  ];
  const wheels = [];
  const steerPivots = [];
  for (const c of corners) {
    const pivot = new THREE.Group();
    pivot.position.set(c.x, dims.wheelRadius, c.z);
    let wheel = null;
    try {
      if (typeof parts.buildWheel === 'function') wheel = parts.buildWheel(carDef, c.front);
    } catch (err) { console.warn('[carMesh] buildWheel failed, using fallback', err); }
    if (!wheel) {
      try { wheel = fallbackWheel(carDef, c.front, dims); }
      catch { wheel = new THREE.Group(); }
    }
    // Mirror right-side wheels so rim faces point outwards.
    if (c.x > 0) wheel.scale.x = -1;
    pivot.add(wheel);
    root.add(pivot);
    wheels.push(wheel);
    if (c.front) steerPivots.push(pivot);
  }

  // --- lights ---
  const brakeRecords = collectLights(body.brakeLights);
  const headRecords = collectLights(body.headlights);
  // Real beams: two shadowless spotlights, off unless toggled on.
  const headlightSpots = [];
  for (const s of [-1, 1]) {
    const spot = new THREE.SpotLight(0xd8e8ff, 0, 70, 0.46, 0.55, 1.4);
    spot.position.set(s * dims.widthM * 0.31, 0.62, -dims.lengthM / 2 + 0.05);
    spot.target.position.set(s * dims.widthM * 0.4, 0.1, -dims.lengthM / 2 - 22);
    spot.visible = false;
    sprung.add(spot, spot.target);
    headlightSpots.push(spot);
  }

  if (opts.blobShadow !== false && typeof document !== 'undefined') {
    try { root.add(makeBlobShadow(dims)); } catch { /* grounding aid only */ }
  }

  setShadows(root, castShadows);
  if (cockpit?.group) { // interior shouldn't cast onto the road
    cockpit.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  }

  const ud = root.userData;
  ud.wheels = wheels;
  ud.steerPivots = steerPivots;
  ud.steeringWheel = steeringWheel;
  ud.steeringPivot = steeringPivot;
  ud.brakeLights = body.brakeLights || [];
  ud.headlights = body.headlights || [];
  ud.cockpit = cockpit?.group || null;
  ud.display = display;
  ud.bodyGroup = bodyGroup;
  ud.carDef = carDef;
  ud.colorHex = color;
  ud.number = number;
  ud.dims = dims;
  ud.materials = body.materials || {};
  ud.headlightsOn = false;
  ud._brakeRecords = brakeRecords;
  ud._headRecords = headRecords;
  ud._headlightSpots = headlightSpots;
  ud._roll = 0; ud._pitch = 0; ud._brakeGlow = 0; ud._t = 0;
  ud._rollPivotY = ROLL_PIVOT_Y;

  ud.setHeadlights = (on) => {
    ud.headlightsOn = !!on;
    for (const r of headRecords) {
      if (r.mat && 'emissiveIntensity' in r.mat) {
        r.mat.emissiveIntensity = on ? Math.max(r.baseEmissive, 2.4) : r.baseEmissive;
      }
      if (r.light) { r.light.visible = !!on; r.light.intensity = on ? Math.max(r.baseIntensity, 1) : 0; }
    }
    for (const spot of headlightSpots) {
      spot.visible = !!on;
      spot.intensity = on ? 140 : 0; // candela-ish (r155+ physical lights)
    }
  };
  ud.setCockpitVisible = (v) => { if (ud.cockpit) ud.cockpit.visible = !!v; };
  if (opts.headlights) ud.setHeadlights(true);

  return root;
}

// ------------------------------------------------------------------- sync

/**
 * syncCarMesh(group, state, dt) — position/heading, smoothed body roll &
 * pitch from gLat/gLong, wheel spin, front steer, steering wheel, brake
 * glow, headlight state (if state.headlights is a boolean), tiny bob.
 * Defensive: any missing/non-finite field falls back to a safe default.
 */
export function syncCarMesh(group, state, dt) {
  if (!group || !state) return;
  const ud = group.userData || {};
  const step = clamp(num(dt, 1 / 60), 0, 0.1);

  group.position.set(num(state.x, group.position.x), num(state.y, 0), num(state.z, group.position.z));
  group.rotation.y = -num(state.heading, 0);

  // --- sprung-mass roll/pitch, exponentially smoothed ---
  const gLat = clamp(num(state.gLat, 0), -2.5, 2.5);
  const gLong = clamp(num(state.gLong, 0), -2.5, 2.5);
  const isFormula = ud.carDef?.class === 'formula';
  const rollTarget = -gLat * (isFormula ? 0.012 : 0.038); // lean out of the corner
  const pitchTarget = gLong * (isFormula ? 0.008 : 0.026); // squat/dive
  const k = step > 0 ? 1 - Math.exp(-step * 7) : 1;
  ud._roll = num(ud._roll, 0) + (rollTarget - num(ud._roll, 0)) * k;
  ud._pitch = num(ud._pitch, 0) + (pitchTarget - num(ud._pitch, 0)) * k;

  ud._t = num(ud._t, 0) + step;
  const speedKmh = Math.abs(num(state.speedKmh, 0));
  const bobAmp = Math.min(speedKmh / 220, 1) * 0.006;
  const bob = Math.sin(ud._t * 23) * bobAmp + Math.sin(ud._t * 37.7) * bobAmp * 0.5;

  if (ud.bodyGroup) {
    ud.bodyGroup.rotation.z = ud._roll;
    ud.bodyGroup.rotation.x = ud._pitch;
    ud.bodyGroup.position.y = num(ud._rollPivotY, 0.35) + bob;
  }

  // --- wheels: spin + front steer ---
  // Steer right (+steeringAngle) with nose -Z => pivot rotation.y negative.
  const steer = clamp(num(state.steeringAngle, 0), -0.75, 0.75);
  if (ud.steerPivots) for (const p of ud.steerPivots) p.rotation.y = -steer;

  const r = ud.dims?.wheelRadius || 0.34;
  let fallbackSpin = null; // rad/s, signed for += (negative = forwards)
  if (ud.wheels) {
    for (let i = 0; i < ud.wheels.length; i++) {
      const w = ud.wheels[i];
      if (!w) continue;
      let spin = Array.isArray(state.wheelSpin) ? state.wheelSpin[i] : undefined;
      if (!Number.isFinite(spin)) {
        if (fallbackSpin === null) {
          const h = num(state.heading, 0);
          // forward vector = (sin h, -cos h) for nose -Z, rotation.y = -h
          const vFwd = Number.isFinite(state.vx) && Number.isFinite(state.vz)
            ? state.vx * Math.sin(h) - state.vz * Math.cos(h)
            : (num(state.speedKmh, 0) / 3.6) * (state.gear === -1 ? -1 : 1);
          fallbackSpin = -vFwd / r;
        }
        spin = fallbackSpin;
      }
      w.rotation.x += spin * step;
    }
  }

  // --- steering wheel: ~2.3:1 visual ratio, clockwise = right turn ---
  const wheelAngle = -steer * 2.3;
  if (ud.steeringPivot) ud.steeringPivot.rotation.z = wheelAngle;
  else if (ud.steeringWheel) ud.steeringWheel.rotation.z = wheelAngle;

  // --- brake glow (smoothed so it doesn't strobe with ABS) ---
  const brake = clamp(num(state.brake, 0), 0, 1);
  const glowTarget = brake > 0.05 ? 0.35 + brake * 0.65 : 0;
  const bk = step > 0 ? 1 - Math.exp(-step * 18) : 1;
  ud._brakeGlow = num(ud._brakeGlow, 0) + (glowTarget - num(ud._brakeGlow, 0)) * bk;
  if (ud._brakeRecords) {
    for (const rec of ud._brakeRecords) {
      if (rec.mat && 'emissiveIntensity' in rec.mat) {
        rec.mat.emissiveIntensity = rec.baseEmissive + ud._brakeGlow * 3.2;
      }
      if (rec.light) rec.light.intensity = rec.baseIntensity * (0.3 + ud._brakeGlow * 2.5);
    }
  }

  // --- headlights follow state only when the field is present ---
  if (typeof state.headlights === 'boolean' && state.headlights !== ud.headlightsOn
      && typeof ud.setHeadlights === 'function') {
    ud.setHeadlights(state.headlights);
  }
}

/** Free geometries/materials/textures owned by a built car group. */
export function disposeCarMesh(group) {
  if (!group) return;
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.map && m.map !== blobTexture) m.map.dispose();
      m.dispose();
    }
  });
}

export default buildCarMesh;
