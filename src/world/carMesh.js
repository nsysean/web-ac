// carMesh.js — car assembly: body (carMeshParts) + wheels + cockpit + lights,
// plus per-frame sync from vehicle state. Original procedural geometry only.
//
// Conventions (binding, see CONTRACT.md / task spec):
//   heading 0 = facing -Z, car nose points -Z, group.rotation.y = -heading.
//   Car origin is ground centre. Left-hand drive: driver at x = -0.36.
//   State: { x, z, heading, vx, vz, speedKmh, rpm, gear, steeringAngle
//            (+ = steer right), wheelSpin:[fl,fr,rl,rr] (rad/s, + = rolling
//            forwards, matching physics u/wheelRadius; applied as
//            rotation.x -= spin*dt because the nose is -Z),
//            gLat (+ = lateral accel to the car's right, i.e. turning
//            right, body rolls left), gLong (+ = accelerating, squat;
//            braking dives), brake 0..1, rumble 0..1, ... }
//   CarDef extras used when present: lengthM, widthM, wheelbaseM,
//   wheelRadius, class ('road'|'gt3'|'formula'|'classic'|'drift'), colors[].
//
// buildCarMesh never returns an empty group: if the parts/cockpit builders
// throw or are missing, a procedural fallback body/wheel/cockpit is used.

import * as THREE from 'three';
import * as parts from './carMeshParts.js';
import * as cockpitModule from './cockpit.js';
import * as carModel from './carModel.js';
import { attachRealCarModel } from './carAssetLoader.js';

// ---------------------------------------------------------------- helpers

const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Fallback dims = medians of the 12 real AC cars in src/data/cars.js
// (road spans Abarth 500 3.66m to GT-R 4.67m; GT3 trio ~4.51-4.66 x ~2.0;
// SF15-T 4.99 x 1.80, wb 3.30; 312T 4.49 x 1.93; E30 Drift 4.35 x 1.75).
const CLASS_DIMS = {
  road:    { lengthM: 4.35, widthM: 1.85, wheelbaseM: 2.55, wheelRadius: 0.335 },
  gt3:     { lengthM: 4.56, widthM: 2.01, wheelbaseM: 2.62, wheelRadius: 0.35 },
  formula: { lengthM: 4.99, widthM: 1.80, wheelbaseM: 3.30, wheelRadius: 0.33 },
  classic: { lengthM: 4.49, widthM: 1.93, wheelbaseM: 2.56, wheelRadius: 0.34 },
  drift:   { lengthM: 4.35, widthM: 1.75, wheelbaseM: 2.57, wheelRadius: 0.32 },
};

// Per-class stance / suspension-visual tuning.
//   roll/pitch: rad per g (road ~2.3deg/g soft, GT3 ~0.9, formula ~0.35,
//     classic soft period springs, drift soft + long travel)
//   camber: static negative camber deg [front, rear]
//   inset: outer sidewall tucked inside body half-width, m [front, rear]
//     (0 = flush with arch lip / overall width, open-wheel style)
//   squash: loaded tyre radius / free radius (hub height + arch gap)
//   wheelHalfDeg: steering-wheel travel each way (recon: formula ~270deg
//     lock-to-lock, GT3 ~540, road ~900, classic/drift in between)
//   aero: heave drop (m) at 240 km/h from downforce compression
const CLASS_TUNE = {
  road:    { roll: 0.040, pitch: 0.030, rollTau: 0.20, pitchTau: 0.16, pivotY: 0.32,
             camber: [1.0, 1.4], inset: [0.025, 0.018], squash: 0.982,
             wheelHalfDeg: 450, aero: 0.006, lockDeg: 31 },
  gt3:     { roll: 0.016, pitch: 0.014, rollTau: 0.11, pitchTau: 0.10, pivotY: 0.22,
             camber: [2.6, 2.0], inset: [0.006, 0.002], squash: 0.988,
             wheelHalfDeg: 270, aero: 0.026, lockDeg: 24 },
  formula: { roll: 0.006, pitch: 0.005, rollTau: 0.07, pitchTau: 0.07, pivotY: 0.16,
             camber: [3.2, 1.6], inset: [0.0, 0.0], squash: 0.990,
             wheelHalfDeg: 135, aero: 0.030, lockDeg: 16 },
  classic: { roll: 0.024, pitch: 0.020, rollTau: 0.17, pitchTau: 0.14, pivotY: 0.26,
             camber: [1.2, 0.6], inset: [0.010, 0.0], squash: 0.986,
             wheelHalfDeg: 270, aero: 0.010, lockDeg: 22 },
  drift:   { roll: 0.038, pitch: 0.032, rollTau: 0.19, pitchTau: 0.15, pivotY: 0.30,
             camber: [3.0, 1.0], inset: [0.012, 0.006], squash: 0.984,
             wheelHalfDeg: 450, aero: 0.004, lockDeg: 50 },
};
const tuneOf = (carDef) => CLASS_TUNE[carDef?.class] || CLASS_TUNE.road;

// Tyre width: prefer the parts team's table so fitment maths matches the
// built wheel exactly; mirror it here only for the fallback wheel.
const FALLBACK_TYRE_W = {
  road: [0.24, 0.26], gt3: [0.32, 0.36], formula: [0.38, 0.42],
  classic: [0.18, 0.20], drift: [0.28, 0.32],
};
function tyreWidthOf(carDef, front) {
  try {
    if (typeof parts.wheelWidthFor === 'function') {
      const w = parts.wheelWidthFor(carDef, front);
      if (Number.isFinite(w) && w > 0.05) return w;
    }
  } catch { /* fall through */ }
  const t = FALLBACK_TYRE_W[carDef?.class] || FALLBACK_TYRE_W.road;
  return t[front ? 0 : 1];
}

function dimsOf(carDef) {
  const base = CLASS_DIMS[carDef?.class] || CLASS_DIMS.road;
  // Defensive aliases: dims may arrive under length/width/wheelbase while
  // the data team migrates fields; canonical *M names win when present.
  const pick = (...vals) => vals.find((v) => Number.isFinite(v) && v > 0);
  const lengthM = clamp(num(pick(carDef?.lengthM, carDef?.length), base.lengthM), 2.5, 6.5);
  return {
    lengthM,
    widthM: clamp(num(pick(carDef?.widthM, carDef?.width), base.widthM), 1.2, 2.6),
    // Axles inside the bodywork with real overhangs fore/aft (>=0.3m total
    // beyond the stricter of the parts cap and a 0.7m combined overhang).
    wheelbaseM: clamp(num(pick(carDef?.wheelbaseM, carDef?.wheelbase), base.wheelbaseM),
      1.6, Math.min(4.2, lengthM * 0.92, Math.max(1.6, lengthM - 0.7))),
    wheelRadius: clamp(num(pick(carDef?.wheelRadius, carDef?.tyreRadius), base.wheelRadius), 0.2, 0.55),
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
    if (!o.isMesh) return;
    // Lenses, glass, arch cavities and decals must not cast: the parts
    // builders flag some via castShadow=false, but a blanket traverse
    // would resurrect them as little shadow-casting slabs.
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const seeThrough = mats.some((m) => m && (m.transparent || (m.opacity ?? 1) < 0.95));
    const glowing = mats.some((m) => m && (m.emissiveIntensity ?? 0) > 0.3
      && /light|lens|rain|marker/i.test(o.name || ''));
    const flat = /arch|roundel|decal|blob|greenhouse|glass/i.test(o.name || '');
    o.castShadow = cast && !o.userData.noShadow && !seeThrough && !glowing && !flat;
    o.receiveShadow = !seeThrough && !o.userData.noShadow;
  });
}

// ------------------------------------------------- fallback procedural car
// Used only if carMeshParts.buildBody/buildWheel throw or are absent.
// Deliberately decent-looking: extruded side profile, glasshouse, class
// aero (GT3/drift wing + splitter, formula wings + open-wheel bodywork,
// classic rounded roof), working brake/headlight meshes.

function paintMaterial(colorHex) {
  return new THREE.MeshPhysicalMaterial({
    color: colorHex, metalness: 0.3, roughness: 0.26,
    clearcoat: 1.0, clearcoatRoughness: 0.04,
    ior: 1.5, specularIntensity: 1.0, envMapIntensity: 1.35,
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
  const dark = new THREE.MeshStandardMaterial({
    color: 0x14161a, roughness: 0.7, metalness: 0.2, envMapIntensity: 0.6,
  });
  const carbon = new THREE.MeshPhysicalMaterial({
    color: 0x1c1e22, roughness: 0.36, metalness: 0.4,
    clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.3,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x0c141c, roughness: 0.04, metalness: 0.0,
    transparent: true, opacity: 0.82, clearcoat: 1.0, clearcoatRoughness: 0.02,
    ior: 1.5, specularIntensity: 1.0, envMapIntensity: 1.6,
  });
  const brakeMat = new THREE.MeshPhysicalMaterial({
    color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.25,
    roughness: 0.12, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.04,
    ior: 1.52, specularIntensity: 1.0, envMapIntensity: 1.5,
  });
  const headMat = new THREE.MeshPhysicalMaterial({
    color: 0xdfe8f2, emissive: 0xcfe4ff, emissiveIntensity: 0.15,
    roughness: 0.1, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.04,
    ior: 1.52, specularIntensity: 1.0, envMapIntensity: 1.6,
  });
  const brakeLights = [];
  const headlights = [];
  const addLights = (y, z, w, h, spread) => {
    for (const s of [-1, 1]) {
      const b = box(w, h, 0.04, brakeMat, s * spread, y, L / 2 - 0.01);
      b.name = 'brakeLight';
      group.add(b); brakeLights.push(b);
      const hd = box(w * 1.15, h, 0.04, headMat, s * spread, y + 0.02, -L / 2 + 0.01);
      hd.name = 'headlight';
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
    rain.name = 'rainLight';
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
  const cabinZ = L * (cls === 'gt3' ? 0.10 : cls === 'classic' ? 0.07 : 0.04);
  cabin.position.set(0, beltY + cabinH / 2 - 0.02, cabinZ);
  group.add(cabin);
  const roof = box(W - 0.52, 0.05, L * 0.26, paint, 0, beltY + cabinH - 0.01, cabinZ + L * 0.01);
  group.add(roof);

  // Bumpers / splitter / skirts / mirrors / exhausts.
  group.add(box(W - 0.1, 0.16, 0.18, dark, 0, 0.22, -hl + 0.05));
  group.add(box(W - 0.1, 0.18, 0.16, dark, 0, 0.24, hl - 0.04));
  for (const s of [-1, 1]) {
    group.add(box(0.06, 0.14, L * 0.5, carbon, s * (W / 2 - 0.03), 0.16, 0));
    group.add(box(0.16, 0.09, 0.05, paint, s * (W / 2 + 0.02), beltY + 0.16, -L * 0.14));
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10),
      new THREE.MeshPhysicalMaterial({
        color: 0x9aa0a8, metalness: 0.92, roughness: 0.3,
        anisotropy: 0.45, envMapIntensity: 1.25,
      }));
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
    const chrome = new THREE.MeshPhysicalMaterial({
      color: 0xd8dde2, metalness: 1.0, roughness: 0.13,
      anisotropy: 0.35, envMapIntensity: 1.45,
    });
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
    const arch = new THREE.Mesh(new THREE.CircleGeometry(r + 0.055, 20),
      new THREE.MeshBasicMaterial({ color: 0x0a0b0d }));
    arch.name = 'archCavity';
    arch.position.set(sx * (W / 2 - 0.09), r, sz * dims.wheelbaseM / 2);
    arch.rotation.y = sx * Math.PI / 2;
    arch.userData.noShadow = true;
    group.add(arch);
  }
  return { group, brakeLights, headlights, materials: { paint, glass, carbon } };
}

function fallbackWheel(carDef, front, dims) {
  const cls = carDef?.class || 'road';
  const r = dims.wheelRadius;
  const width = tyreWidthOf(carDef, front);
  const g = new THREE.Group(); // origin at hub, spins around X
  const tyre = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, width, 28),
    new THREE.MeshStandardMaterial({
      color: 0x15161a, roughness: 0.92, envMapIntensity: 0.35,
    }));
  tyre.rotation.z = Math.PI / 2; // cylinder axis Y -> X
  g.add(tyre);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: cls === 'classic' ? 0xd8dde2 : 0xb9bec6, metalness: 0.92, roughness: 0.3,
    anisotropy: 0.45, envMapIntensity: 1.35,
  });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, width + 0.012, 20), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  const spokeMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d33, metalness: 0.85, roughness: 0.42, envMapIntensity: 1.15,
  });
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
  const dark = new THREE.MeshPhysicalMaterial({
    color: 0x1a1c20, roughness: 0.85, sheen: 0.45, sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0x40444e), envMapIntensity: 0.55,
  });
  const trim = new THREE.MeshPhysicalMaterial({
    color: colorHex, roughness: 0.3, metalness: 0.25,
    clearcoat: 0.85, clearcoatRoughness: 0.06, envMapIntensity: 1.25,
  });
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

// ------------------------------------------- exterior assembly sanitation
// Parts/fallback/GLB bodies are normalised here so exterior + showroom
// views never show a black cabin slab, an open-top greenhouse, or missing
// class plates, whatever builder produced the shell.

function plateNumber(carDef, color, explicit) {
  if (Number.isFinite(+explicit) && +explicit > 0) return Math.floor(+explicit) % 1000;
  const seed = `${carDef?.id || carDef?.class || 'web-ac'}|${color.toString(16)}`;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return 2 + (h % 97);
}

function makePlateTexture(text, sub, round) {
  try {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    if (!g) return null;
    g.clearRect(0, 0, 256, 256);
    if (round) {
      g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2);
      g.fillStyle = '#f4f4f0'; g.fill();
      g.lineWidth = 8; g.strokeStyle = '#191b1e'; g.stroke();
      g.fillStyle = '#555a60'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 30px Arial, Helvetica, sans-serif';
      g.fillText(sub, 128, 58);
      g.fillStyle = '#14161a';
      g.font = `900 ${text.length > 2 ? 104 : 132}px Arial, Helvetica, sans-serif`;
      g.fillText(text, 128, 142);
    } else {
      g.fillStyle = 'rgba(14,16,20,0.92)';
      if (g.roundRect) { g.beginPath(); g.roundRect(8, 84, 240, 88, 12); g.fill(); }
      else g.fillRect(8, 84, 240, 88);
      g.fillStyle = '#f4f4f0'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 44px Arial, Helvetica, sans-serif';
      g.fillText(text, 128, 130);
    }
    const tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  } catch { return null; }
}

/** Add class plates only when the body builder left none (fallback/GLB). */
function addAssemblyPlates(group, carDef, color, number, dims) {
  let hasRoundel = false, hasPlate = false;
  group.traverse((o) => {
    if (/roundel/i.test(o.name || '')) hasRoundel = true;
    if (/brandPlate|numberPlate/i.test(o.name || '')) hasPlate = true;
  });
  const cls = carDef?.class || 'road';
  const race = cls === 'gt3' || cls === 'drift' || cls === 'classic' || cls === 'formula';
  const { lengthM: L, widthM: W } = dims;
  const add = (tex, w, h, x, y, z, ry, name) => {
    if (!tex) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({
        map: tex, transparent: true, alphaTest: 0.04, depthWrite: false,
        roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2,
      }));
    m.name = name; m.position.set(x, y, z); m.rotation.y = ry;
    m.renderOrder = 5; m.userData.noShadow = true;
    group.add(m);
  };
  if (race && !hasRoundel) {
    const tex = makePlateTexture(String(plateNumber(carDef, color, number)),
      cls.toUpperCase(), true);
    const size = cls === 'formula' ? 0.34 : cls === 'classic' ? 0.50 : 0.58;
    const y = cls === 'formula' ? 0.44 : cls === 'gt3' ? 0.56 : 0.62;
    const x = cls === 'formula' ? Math.min(W / 2 - 0.18, 0.72) : W / 2 + 0.012;
    const z = cls === 'formula' ? L * 0.10 : L * 0.015;
    for (const s of [-1, 1]) add(tex, size, size, s * x, y, z, s * Math.PI / 2, 'doorRoundel');
    if (cls === 'gt3') { // roof number reads from chase-above / TV
      const roof = makePlateTexture(String(plateNumber(carDef, color, number)), 'GT3', true);
      if (roof) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46),
          new THREE.MeshStandardMaterial({
            map: roof, transparent: true, alphaTest: 0.04, depthWrite: false,
            roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2,
          }));
        m.name = 'roofRoundel'; m.position.set(0, 1.235, L * 0.04);
        m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.userData.noShadow = true;
        group.add(m);
      }
    }
  }
  if (!race && !hasPlate) { // road cars: discreet rear plate, no roundels
    add(makePlateTexture(`WEB-AC ${cls.toUpperCase()}`, '', false),
      0.54, 0.54, 0, 0.55, L / 2 + 0.012, 0, 'rearNumberPlate');
  }
}

function sanitizeExterior(group, carDef, color, number, dims) {
  const cls = carDef?.class || 'road';
  group.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.name || '';
    if (name === 'cabinTub') {
      // Interior floor slab: keep it below the beltline so chase-above /
      // showroom views see seats+dash through glass, not a black box
      // filling the greenhouse.
      o.scale.y *= 0.5;
      o.position.y -= 0.09;
      o.castShadow = false;
    }
    if (/^(dashboard|seatBack|seatBase|headrest|steeringWheel|steeringColumn|rollCage)$/.test(name)) {
      o.castShadow = false; // interior detail, never an exterior shadow slab
    }
    if (/greenhouse|glass|windscreen|windshield/i.test(name)) {
      // Sane glasshouse: dark enough to read as a roof/glass from above,
      // clear enough to hint the interior; drawn after interior+decals
      // ordering is handled by renderOrder, no depth-write sorting holes.
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        m.transparent = true;
        m.opacity = clamp(num(m.opacity, 0.8), 0.74, 0.86);
        m.depthWrite = false;
        if (m.side === THREE.DoubleSide) m.side = THREE.FrontSide;
      }
      o.renderOrder = Math.max(o.renderOrder || 0, 4);
      o.castShadow = false;
      o.receiveShadow = false;
      o.userData.noShadow = true;
    }
    if (/roundel|brandPlate|numberPlate|sideStripe|sidePinstripe/i.test(name)) {
      o.renderOrder = Math.max(o.renderOrder || 0, 5);
      o.castShadow = false;
      o.userData.noShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m) { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; }
    }
  });
  addAssemblyPlates(group, carDef, color, number, dims);
  return cls;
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
    const rain = /rain/i.test(o.name || '');
    if (o.isMesh) {
      if (Array.isArray(o.material)) o.material = o.material.map((m) => m.clone());
      else if (o.material) o.material = o.material.clone();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m) records.push({ mat: m, baseEmissive: num(m.emissiveIntensity, 1), rain });
    }
    if (o.children) for (const c of o.children) visit(c);
  };
  for (const e of entries || []) visit(e);
  return records;
}

// Blob shadow: a soft rounded-rectangle body shadow with four darker
// contact patches under the tyres, drawn per-car (cached by rounded dims)
// so the grounding reads even where the real shadow map is coarse/absent.
// Canvas top = nose (-Z) after the plane's -90deg X rotation.
const blobCache = new Map();
function makeBlobShadow(dims, trackF, trackR) {
  const planeW = dims.widthM * 1.16;
  const planeL = dims.lengthM * 1.05;
  const key = [planeW, planeL, trackF, trackR, dims.wheelbaseM]
    .map((v) => v.toFixed(2)).join(':');
  let tex = blobCache.get(key);
  if (!tex) {
    const cv = document.createElement('canvas');
    cv.width = 192; cv.height = 320;
    const ctx = cv.getContext('2d');
    const px = (x) => (x / planeW + 0.5) * cv.width;   // car x -> canvas
    const pz = (z) => (z / planeL + 0.5) * cv.height;  // car z (nose -) -> canvas y
    // Body shadow: layered rounded rects, softest/widest first.
    for (const [grow, alpha] of [[0.16, 0.10], [0.09, 0.14], [0.03, 0.18], [0, 0.22]]) {
      const w = dims.widthM * 0.94 + grow * 2;
      const l = dims.lengthM * 0.985 + grow * 2;
      ctx.fillStyle = `rgba(0,0,0,${alpha})`;
      ctx.beginPath();
      ctx.roundRect(px(-w / 2), pz(-l / 2), px(w / 2) - px(-w / 2),
        pz(l / 2) - pz(-l / 2), 26 + grow * 120);
      ctx.fill();
    }
    // Contact patches: darkest right under each tyre.
    for (const [tx, tz] of [[-trackF, -dims.wheelbaseM / 2], [trackF, -dims.wheelbaseM / 2],
                            [-trackR, dims.wheelbaseM / 2], [trackR, dims.wheelbaseM / 2]]) {
      const cx = px(tx), cy = pz(tz);
      const rx = (0.30 / planeW) * cv.width, ry = (dims.wheelRadius * 1.15 / planeL) * cv.height;
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(rx, ry));
      grad.addColorStop(0, 'rgba(0,0,0,0.50)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.28)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      ctx.translate(-cx, -cy);
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(rx, ry), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    tex = new THREE.CanvasTexture(cv);
    tex.userData = { ...(tex.userData || {}), shared: true, __shared: true, __sharedTexture: true };
    blobCache.set(key, tex);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(planeW, planeL),
    new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, opacity: 0.92,
      polygonOffset: true, polygonOffsetFactor: -1,
    }));
  m.name = 'blobShadow';
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.renderOrder = 1;
  m.userData.noShadow = true;
  m.userData.isBlobShadow = true;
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
  const tune = tuneOf(carDef);
  const ROLL_PIVOT_Y = tune.pivotY; // approx roll-centre height per class
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = ROLL_PIVOT_Y;
  const sprung = new THREE.Group();
  sprung.position.y = -ROLL_PIVOT_Y;
  bodyGroup.add(sprung);
  root.add(bodyGroup);

  // --- body: real GLB for closed-body cars, procedural otherwise/fallback ---
  // The formula class and the 312T keep their procedural open-wheel bodies.
  // Per-car identity: assemble from procedural parts (per-model silhouettes
  // in carMeshParts) by default. The single shared GLB made every closed
  // car the same mid-engine silhouette under any label (chase-car /
  // car-select reports), so it is explicit opt-in only.
  const useModelPath = (opts.useModel === true || carDef.useModel === true)
    && carDef.class !== 'formula' && carDef.id !== 'ferrari-312t'
    && !carDef.noModel;
  // Builders must see the same normalised dims the wheels/track use, even
  // when carDef dims are missing/aliased (parts fallbacks differ by class).
  const normDef = { ...carDef, ...dims };
  let modelResult = null;
  if (useModelPath) {
    try {
      if (typeof carModel.buildCarFromModel === 'function') {
        modelResult = carModel.buildCarFromModel(normDef, color, { quality, number });
      }
    } catch (err) {
      console.warn('[carMesh] carModel failed, using procedural body', err);
      modelResult = null;
    }
  }
  let body = null;
  if (modelResult && modelResult.group) {
    body = {
      group: modelResult.group,
      brakeLights: modelResult.brakeLights || [],
      headlights: modelResult.headlights || [],
      materials: modelResult.materials || {},
      usedModel: true,
    };
  } else {
    modelResult = null;
    try {
      if (typeof parts.buildBody === 'function') body = parts.buildBody(normDef, color, number);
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
  }
  sanitizeExterior(body.group, normDef, color, number, dims);
  sprung.add(body.group);

  // Livery/roundels are built inside parts.buildBody (number threaded
  // through). The old code pasted a SECOND generic decal over the door
  // roundels whenever opts.number was set (duplicate/z-fight, and roundels
  // on road cars that should have none) — removed.

  // --- cockpit (interior; group positioned for driver eye) ---
  let cockpit = null;
  // Cockpit is an interior overlay: build it only for the player car
  // (opts.cockpit === true, as game.js passes). Menu/showroom/chase/AI
  // cars previously carried the dash/seat boxes inside a near-transparent
  // greenhouse — the black cabin box in the reviewer reports.
  if (opts.cockpit === true) {
    try {
      if (typeof cockpitModule.buildCockpit === 'function') {
        cockpit = cockpitModule.buildCockpit(normDef, color);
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
      // Eye height per class: GT3 seat is low in a ~1.2m roof, road ~1.27m.
      const eyeY = { formula: 0.82, gt3: 1.00, classic: 0.98, drift: 1.06 }[carDef.class] ?? 1.10;
      cockpit.group.position.set(carDef.class === 'formula' ? 0 : -0.36, eyeY, 0.1);
    }
    sprung.add(cockpit.group);
    cockpit.group.visible = opts.cockpitVisible === true;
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
  // Fitment: place each tyre by its real width so the outer sidewall sits
  // flush with the arch lip (minus a small class inset) instead of a fixed
  // track offset that poked GT3 rears out and tucked classic tyres 7cm in.
  const halfBase = dims.wheelbaseM / 2;
  const trackOf = (front) => Math.max(0.3,
    dims.widthM / 2 - tune.inset[front ? 0 : 1] - tyreWidthOf(normDef, front) / 2);
  let trackF = trackOf(true);
  let trackR = trackOf(false);
  const corners = [
    { x: -trackF, z: -halfBase, front: true },   // fl
    { x: trackF, z: -halfBase, front: true },    // fr
    { x: -trackR, z: halfBase, front: false },   // rl
    { x: trackR, z: halfBase, front: false },    // rr
  ];
  const wheels = [];
  const steerPivots = [];
  let modelWheelsWired = false;
  if (body.usedModel && modelResult && Array.isArray(modelResult.wheels)
      && modelResult.wheels.length === 4 && Array.isArray(modelResult.steerPivots)
      && modelResult.steerPivots.length === 2) {
    try {
      const pivots = [];
      for (const w of modelResult.wheels) {
        const pivot = w && w.parent; // spin group -> pivot group
        if (!pivot) throw new Error('wheel missing pivot');
        pivots.push(pivot);
      }
      for (const p of pivots) {
        // Reparent pivots from the sprung body to the car root so the model
        // shell rolls/pitches around the wheels while the tyres stay planted.
        if (p.parent !== root) root.add(p);
        const sign = Math.sign(p.position.x) || 1;
        p.userData = p.userData || {};
        p.userData.side = sign;
        if (!Number.isFinite(p.userData.camber)) p.userData.camber = 0;
      }
      // carModel orders wheels/pivots [fl, fr, rl, rr] (front first, x asc).
      for (const w of modelResult.wheels) wheels.push(w);
      for (const p of modelResult.steerPivots) steerPivots.push(p);
      trackF = Math.max(0.3,
        (Math.abs(pivots[0].position.x) + Math.abs(pivots[1].position.x)) / 2);
      trackR = Math.max(0.3,
        (Math.abs(pivots[2].position.x) + Math.abs(pivots[3].position.x)) / 2);
      modelWheelsWired = true;
    } catch (err) {
      console.warn('[carMesh] model wheel integration failed, using procedural wheels', err);
      for (const w of wheels) {
        try { w.parent?.parent?.removeFromParent?.(); } catch { /* ignore */ }
      }
      wheels.length = 0;
      steerPivots.length = 0;
      modelWheelsWired = false;
    }
  }
  if (!modelWheelsWired) {
    for (const c of corners) {
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ'; // steer yaw outside, camber inside
      // Hub at loaded radius; squash lives on the (non-spinning) pivot so
      // the contact patch stays planted instead of orbiting with the wheel.
      pivot.position.set(c.x, dims.wheelRadius * tune.squash, c.z);
      pivot.scale.y = tune.squash;
      const camber = THREE.MathUtils.degToRad(tune.camber[c.front ? 0 : 1]);
      pivot.rotation.z = Math.sign(c.x) * camber; // top of tyre leans inboard
      pivot.userData.side = Math.sign(c.x);
      pivot.userData.camber = pivot.rotation.z;
      let wheel = null;
      try {
        if (typeof parts.buildWheel === 'function') wheel = parts.buildWheel(normDef, c.front);
      } catch (err) { console.warn('[carMesh] buildWheel failed, using fallback', err); }
      if (!wheel) {
        try { wheel = fallbackWheel(carDef, c.front, dims); }
        catch { wheel = new THREE.Group(); }
      }
      // No mirroring: parts/fallback wheels are finished on both faces, and
      // a -1 scale flips winding/normals for no visual gain.
      pivot.add(wheel);
      pivot.name = c.front ? 'steerPivot' : 'wheelPivot';
      // Caliper belongs to the upright: steer with the pivot, never spin.
      if (wheel.userData && wheel.userData.caliper) pivot.add(wheel.userData.caliper);
      root.add(pivot);
      wheels.push(wheel);
      if (c.front) steerPivots.push(pivot);
    }
  }

  // Visual wheelbase of the real model (scaled), used for Ackermann and the
  // blob-shadow contact patches; physics dims stay authoritative elsewhere.
  let udDims = dims;
  if (modelWheelsWired && steerPivots.length === 2 && wheels.length === 4) {
    const rearPivot = wheels[2]?.parent?.parent;
    if (rearPivot) {
      const wb = Math.abs(rearPivot.position.z - steerPivots[0].position.z);
      if (wb > 1.2 && wb < 4.5) udDims = { ...dims, wheelbaseM: wb };
    }
  }

  // --- lights ---
  const brakeRecords = collectLights(body.brakeLights);
  const headRecords = collectLights(body.headlights);
  // Real beams: two shadowless spotlights, off unless toggled on.
  const headlightSpots = [];
  if (carDef.class !== 'formula') { // single-seaters carry no headlamps
    const lensX = carDef.class === 'classic'
      ? dims.widthM / 2 - 0.16 : dims.widthM * 0.29;
    const lensY = { classic: 0.80, gt3: 0.57, drift: 0.59 }[carDef.class] ?? 0.61;
    for (const s of [-1, 1]) {
      const spot = new THREE.SpotLight(0xdceaff, 0, 80, 0.42, 0.6, 1.35);
      spot.position.set(s * lensX, lensY, -dims.lengthM / 2 + 0.04);
      // Aim slightly down and a touch outward, like a dipped beam.
      spot.target.position.set(s * (lensX + 0.7), 0, -dims.lengthM / 2 - 20);
      spot.visible = false;
      sprung.add(spot, spot.target);
      headlightSpots.push(spot);
    }
  }

  if (opts.blobShadow !== false && typeof document !== 'undefined') {
    try { root.add(makeBlobShadow(udDims, trackF, trackR)); } catch { /* grounding aid only */ }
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
  ud.arms = cockpit?.arms || null;
  ud.brakeLights = body.brakeLights || [];
  ud.headlights = body.headlights || [];
  ud.cockpit = cockpit?.group || null;
  ud.cockpitUpdate = (cockpit && typeof cockpit.update === 'function') ? cockpit.update : null;
  ud.display = display;
  ud.bodyGroup = bodyGroup;
  ud.carDef = carDef;
  ud.colorHex = color;
  ud.number = number;
  ud.dims = udDims;
  ud.usedModel = !!body.usedModel;
  ud.bodySource = body.usedModel ? 'model' : 'parts';
  ud.materials = body.materials || {};
  ud.headlightsOn = false;
  ud._brakeRecords = brakeRecords;
  ud._headRecords = headRecords;
  ud._headlightSpots = headlightSpots;
  ud._roll = 0; ud._pitch = 0; ud._heave = 0; ud._brakeGlow = 0; ud._t = 0;
  ud._tune = tune;
  ud._trackF = trackF; ud._trackR = trackR;
  ud._lockRad = THREE.MathUtils.degToRad(
    clamp(num(carDef.steerLockDeg, tune.lockDeg), 8, 60));
  ud._rollPivotY = ROLL_PIVOT_Y;

  ud.setHeadlights = (on) => {
    ud.headlightsOn = !!on;
    for (const r of headRecords) {
      if (r.mat && 'emissiveIntensity' in r.mat) {
        // Off: faint DRL/lens glint only. On: clearly lit lens.
        r.mat.emissiveIntensity = on ? 3.0 : Math.min(r.baseEmissive, 0.14);
      }
      if (r.light) { r.light.visible = !!on; r.light.intensity = on ? Math.max(r.baseIntensity, 1) : 0; }
    }
    for (const spot of headlightSpots) {
      spot.visible = !!on;
      spot.intensity = on ? 260 : 0; // candela-ish (r155+ physical lights)
    }
  };
  ud.setCockpitVisible = (v) => { if (ud.cockpit) ud.cockpit.visible = !!v; };
  ud.setHeadlights(!!opts.headlights); // normalise lens emissive from birth

  if (!body.usedModel && !opts.proceduralOnly && !carDef.noModel) {
    try { attachRealCarModel(root, normDef, colorHex ?? color); } catch { /* procedural fallback stays visible */ }
  }

  return root;
}

// ------------------------------------------------------------------- sync

/**
 * syncCarMesh(group, state, dt, opts?) — position/heading, smoothed body roll &
 * pitch from gLat/gLong, wheel spin, front steer, steering wheel, brake
 * glow, headlight state (if state.headlights is a boolean), tiny bob.
 * Optional opts (forwarded to the cockpit): hideVirtualWheel, hideArms,
 * lockVirtualWheel, virtualWheelLimit (total visual wheel travel in degrees).
 * Defensive: any missing/non-finite field falls back to a safe default.
 */
export function syncCarMesh(group, state, dt, opts) {
  if (!group || !state) return;
  const ud = group.userData || {};
  const wheelOpts = opts && typeof opts === 'object' ? opts : null;
  // Cockpit dash/LEDs/needles (canvas throttled inside cockpit.js).
  if (ud.cockpitUpdate) {
    try { ud.cockpitUpdate(state, wheelOpts || undefined); } catch (e) { ud.cockpitUpdate = null; }
  }
  const rawDt = num(dt, 1 / 60);
  const spinStep = clamp(rawDt, -0.5, 0.5);
  const step = clamp(Math.abs(rawDt), 0, 0.1);

  const camMode = state.cameraMode || state.mode || state.camera;
  if (ud.cockpit && typeof camMode === 'string') {
    ud.cockpit.visible = camMode === 'cockpit';
  } else if (ud.cockpit && (state.exterior || state.showroom)) {
    ud.cockpit.visible = false;
  }
  group.position.set(num(state.x, group.position.x), num(state.y, 0), num(state.z, group.position.z));
  group.rotation.y = -num(state.heading, 0);

  // --- sprung-mass roll/pitch/heave, exponentially smoothed per class ---
  const tune = ud._tune || CLASS_TUNE.road;
  const gLat = clamp(num(state.gLat, 0), -2.5, 2.5);
  const gLong = clamp(num(state.gLong, 0), -2.5, 2.5);
  const speedKmh = Math.abs(num(state.speedKmh, 0));
  // Turning right (gLat > 0) loads the left tyres: body leans LEFT, top
  // toward -X, which is rotation.z > 0 with the nose at -Z.
  const rollTarget = clamp(gLat * tune.roll, -0.10, 0.10);
  // Accelerating (gLong > 0) squats: nose (-Z) rises = rotation.x > 0.
  // Braking dives. (This sign was already correct; roll was inverted.)
  const pitchTarget = clamp(gLong * tune.pitch, -0.08, 0.08);
  // Heave: aero compression grows with speed^2; longitudinal transfer
  // settles the car slightly either way. Both only ever lower the body.
  const aeroDrop = tune.aero * Math.min((speedKmh / 240) ** 2, 1);
  const heaveTarget = -(aeroDrop + Math.abs(gLong) * tune.pitch * 0.22);
  const smooth = (cur, target, tau) => {
    const c = num(cur, 0);
    return step > 0 ? c + (target - c) * (1 - Math.exp(-step / tau)) : target;
  };
  ud._roll = smooth(ud._roll, rollTarget, tune.rollTau);
  ud._pitch = smooth(ud._pitch, pitchTarget, tune.pitchTau);
  ud._heave = smooth(ud._heave, heaveTarget, 0.22);

  ud._t = num(ud._t, 0) + step;
  // Shake comes from the surface (kerb/off-track rumble), not raw speed:
  // a car at 250 on smooth asphalt sits still, one on a kerb buzzes.
  const rumble = clamp(num(state.rumble, 0), 0, 1);
  const bobAmp = rumble * 0.013 + Math.min(speedKmh / 300, 1) * 0.0012;
  const bob = Math.sin(ud._t * 31) * bobAmp + Math.sin(ud._t * 47.3) * bobAmp * 0.55;

  if (ud.bodyGroup) {
    ud.bodyGroup.rotation.z = ud._roll;
    ud.bodyGroup.rotation.x = ud._pitch;
    ud.bodyGroup.position.y = num(ud._rollPivotY, 0.32) + ud._heave + bob;
    ud.bodyGroup.position.x = -ud._roll * 0.30; // mass shifts to loaded side
  }

  // --- wheels: front steer (Ackermann) + spin ---
  // Steer right (+steeringAngle) with nose -Z => pivot rotation.y negative.
  // Clamp to the car's real lock (E30 drift 50deg was clipped at 43deg).
  const lock = num(ud._lockRad, 0.55);
  const steer = clamp(num(state.steeringAngle, 0), -lock - 0.04, lock + 0.04);
  if (ud.steerPivots) {
    const wb = ud.dims?.wheelbaseM || 2.6;
    const track = (ud._trackF || 0.75) * 2;
    // Turn radius to the rear-axle centre; inner wheel turns tighter.
    // 65% Ackermann: race cars run partial geometry, not full.
    const radius = Math.abs(steer) > 1e-4 ? wb / Math.tan(steer) : Infinity;
    for (const p of ud.steerPivots) {
      const side = p.userData.side || Math.sign(p.position.x) || 1;
      let angle = steer;
      if (Number.isFinite(radius)) {
        const ack = Math.atan(wb / (radius - side * track / 2));
        angle = steer + 0.65 * (ack - steer);
      }
      p.rotation.y = -angle;
      // Caster: steering leans the outer wheel into extra negative camber.
      p.rotation.z = num(p.userData.camber, 0) - Math.sin(steer) * 0.045;
    }
  }

  const r = ud.dims?.wheelRadius || 0.34;
  let fallbackSpin = null; // rad/s, + = rolling forwards (physics sign)
  const wheels = Array.isArray(ud.wheels) ? ud.wheels : [];
  const glbWheels = Array.isArray(ud.glbWheels) ? ud.glbWheels : [];
  const wheelSlots = Math.max(wheels.length, glbWheels.length);
  if (wheelSlots > 0) {
    for (let i = 0; i < wheelSlots; i++) {
      const w = wheels[i] || null;
      const gw = glbWheels[i] || null;
      if (!w && !gw) continue;
      let spin = Array.isArray(state.wheelSpin) ? state.wheelSpin[i] : undefined;
      if (!Number.isFinite(spin)) {
        if (fallbackSpin === null) {
          const h = num(state.heading, 0);
          // forward vector = (sin h, -cos h) for nose -Z, rotation.y = -h
          const vFwd = Number.isFinite(state.vx) && Number.isFinite(state.vz)
            ? state.vx * Math.sin(h) - state.vz * Math.cos(h)
            : Number.isFinite(state.speedMs) ? state.speedMs
            : (num(state.speedKmh, 0) / 3.6) * (state.gear === -1 ? -1 : 1);
          fallbackSpin = vFwd / (Number.isFinite(r) && r > 0.05 ? r : 0.34);
        }
        spin = fallbackSpin;
      }
      // Nose -Z: forward roll is rotation.x DECREASING (top of tyre moves
      // toward -Z). Physics wheelSpin is + forwards, hence -=. The old +=
      // rolled every wheel backwards relative to travel.
      const dSpin = Number.isFinite(spin) ? clamp(spin, -450, 450) * spinStep : 0;
      if (w) w.rotation.x -= dSpin;
      const gwTarget = gw
        ? (gw.userData?.isGLBSpinPivot ? gw
          : (gw.userData?.glbSpinPivot
            || (gw.parent?.userData?.isGLBSpinPivot ? gw.parent : gw)))
        : null;
      if (gwTarget && gwTarget !== w) {
        // GLB wheels are hub-centred spin pivots whose child carries the
        // authored wheel transform/scale; only rotation.x is driven so
        // steering stays owned by ud.steerPivots and scale is untouched.
        gwTarget.rotation.x -= dSpin;
      }
    }
  }

  // --- steering wheel: class travel / real road-wheel lock = ratio ---
  // e.g. GT3 270deg wheel / 24deg lock, SF15-T 150/16, E30 drift 300/50.
  // Clockwise (right turn) viewed by the driver is rotation.z negative.
  const ratio = clamp(tune.wheelHalfDeg / Math.max(THREE.MathUtils.radToDeg(lock), 8), 1.5, 16);
  const wheelHalf = THREE.MathUtils.degToRad(tune.wheelHalfDeg);
  let wheelAngle = clamp(-steer * ratio, -wheelHalf, wheelHalf);
  if (wheelOpts) {
    if (wheelOpts.lockVirtualWheel) {
      wheelAngle = 0;
    } else if (wheelOpts.virtualWheelLimit !== undefined && wheelOpts.virtualWheelLimit !== null) {
      const limDeg = Number(wheelOpts.virtualWheelLimit);
      if (Number.isFinite(limDeg)) {
        const limHalf = THREE.MathUtils.degToRad(clamp(limDeg, 0, 900) / 2);
        wheelAngle = clamp(wheelAngle, -limHalf, limHalf);
      }
    }
  }
  if (wheelAngle === 0) wheelAngle = 0; // normalise -0 from zero-width clamps
  const hideWheel = !!(wheelOpts && wheelOpts.hideVirtualWheel);
  if (ud.steeringPivot) {
    ud.steeringPivot.rotation.z = wheelAngle;
    ud.steeringPivot.visible = !hideWheel;
    // cockpit.update may drive steeringWheel.rotation.z when wheel options
    // are present; in the assembled car the pivot owns the visual angle, so
    // neutralise the inner spin group to avoid compounding the rotation.
    if (wheelOpts && ud.steeringWheel) ud.steeringWheel.rotation.z = 0;
  } else if (ud.steeringWheel) {
    ud.steeringWheel.rotation.z = wheelAngle;
    ud.steeringWheel.visible = !hideWheel;
  }

  // --- brake / tail / rain lights ---
  // Fast attack so the light snaps on with the pedal, slightly slower
  // release; sqrt curve so light braking already reads clearly.
  const brake = clamp(num(state.brake, 0), 0, 1);
  const glowTarget = brake > 0.03 ? Math.sqrt(brake) : 0;
  const bk = step > 0
    ? 1 - Math.exp(-step * (glowTarget > num(ud._brakeGlow, 0) ? 30 : 14)) : 1;
  ud._brakeGlow = num(ud._brakeGlow, 0) + (glowTarget - num(ud._brakeGlow, 0)) * bk;
  // Tail-light idle: dim with lights off, brighter running light with
  // headlights on; brake glow stacks on top either way.
  const tailIdle = ud.headlightsOn ? 0.85 : 0.22;
  // Rain/pit-limiter light blinks ~4 Hz when the state asks for it.
  const rainBlink = (state.rainLight || state.pitLimiter)
    ? (Math.sin(ud._t * Math.PI * 8) > 0 ? 1 : 0.04) : null;
  if (ud._brakeRecords) {
    for (const rec of ud._brakeRecords) {
      const level = rec.rain && rainBlink !== null
        ? Math.max(rainBlink * 2.6, ud._brakeGlow * 3.4)
        : tailIdle + ud._brakeGlow * 3.4;
      if (rec.mat && 'emissiveIntensity' in rec.mat) rec.mat.emissiveIntensity = level;
      if (rec.light) rec.light.intensity = rec.baseIntensity * (0.25 + level);
    }
  }

  // --- headlights: follow state, plus AC-style flash (hold to flash) ---
  if (typeof state.headlights === 'boolean' && state.headlights !== ud.headlightsOn
      && typeof ud.setHeadlights === 'function') {
    ud.setHeadlights(state.headlights);
  }
  if (typeof state.flashHeadlights === 'boolean' && ud._headRecords) {
    const flash = state.flashHeadlights;
    if (flash !== ud._flashing) {
      ud._flashing = flash;
      if (flash) {
        for (const rec of ud._headRecords) {
          if (rec.mat && 'emissiveIntensity' in rec.mat) rec.mat.emissiveIntensity = 4.2;
        }
        for (const spot of ud._headlightSpots || []) { spot.visible = true; spot.intensity = 320; }
      } else if (typeof ud.setHeadlights === 'function') {
        ud.setHeadlights(ud.headlightsOn); // restore steady state
      }
    }
  }
}

/** Free geometries/materials/textures owned by a built car group. */
export function disposeCarMesh(group) {
  if (!group) return;
  if (group.userData) group.userData.disposed = true;
  const blobTextures = new Set(blobCache.values());
  const disposedGeo = new Set();
  const disposedMat = new Set();
  const disposedTex = new Set();
  const disposeGeom = (g) => {
    if (!g || disposedGeo.has(g)) return;
    disposedGeo.add(g);
    // Model geometries are clone-shared with the template: never free them.
    if (g.userData && (g.userData.shared || g.userData.__sharedGeometry)) return;
    g.dispose();
  };
  const disposeMat = (m) => {
    if (!m || disposedMat.has(m)) return;
    disposedMat.add(m);
    // Static upgraded materials are cached across every car on the grid.
    if (m.userData && (m.userData.shared || m.userData.__sharedMaterial)) return;
    const map = m.map;
    if (map && !blobTextures.has(map) && !(map.userData && (map.userData.shared || map.userData.__shared || map.userData.__sharedTexture))
        && !disposedTex.has(map)) {
      disposedTex.add(map);
      try { map.dispose(); } catch { /* ignore */ }
    }
    m.dispose();
  };
  group.traverse((o) => {
    if (o.geometry) disposeGeom(o.geometry);
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) disposeMat(m);
  });
  // Light materials cloned by collectLights replace the original per-car
  // mesh materials, so free the originals through the materials map too.
  const mats = group.userData && group.userData.materials;
  if (mats && typeof mats === 'object') {
    for (const m of Object.values(mats)) disposeMat(m);
  }
}

export default buildCarMesh;
