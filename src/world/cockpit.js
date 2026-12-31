// cockpit.js — procedural car interior (WEB-AC, original geometry, no ripped assets).
//
// Coordinate convention (per CONTRACT / build brief):
//   car nose = -Z, origin = ground centre of the car, left-hand drive.
//   Driver eye ≈ (-0.36, 1.12, 0.15) looking down -Z; everything here is
//   placed so it reads convincingly from that eye point without blocking it:
//   dash top ~y0.97, A-pillars out at |x|≈0.7, roof frame at y≈1.44,
//   seats/console behind and below the eye line.
//
// API:
//   buildCockpit(carDef, colorHex) -> { group, steeringWheel, arms, display, update(state, opts?) }
//   group is positioned AT the eye point; its child 'cockpitCarSpace' is
//   offset by -eye, so all geometry below is authored in car space and
//   lands exactly where authored (callers must not re-offset the group).
//   Per class (recon/cars/cockpit-dash-deep.md): GT3 flocked slab + wide TFT
//   + rectangular yoke + 12 shift LEDs + cage/net/rear-cam; formula no dash,
//   butterfly wheel with in-wheel LCD + 15 LEDs (5G/5R/5B) + halo; classic
//   analogue dials only (centre tach, no speedo) + thin wood wheel +
//   aeroscreen + single red warning lamp; road twin analogue dials + centre
//   LCD, no shift LEDs, full trim/infotainment; drift dominant tach + pod
//   gauges + deep-dish wheel/yellow marker + hydro handbrake + accent cage.
//   - steeringWheel is a spin group whose local +Z is the wheel's rotation
//     axis; syncCarMesh can simply set steeringWheel.rotation.z = angle.
//     (The tilt/position live on a parent mount, so even rotation.set(0,0,a)
//     on the returned wheel keeps the correct tilt.)
//   - display is the digital dash plane mesh (CanvasTexture when a DOM
//     canvas is available, plain dark screen material otherwise).
//   - update(state, opts?) accepts the CONTRACT vehicle state ({speedKmh, rpm,
//     gear, ...}) plus optional extras (deltaMs, lap, position, fuel,
//     throttle, brake). The canvas redraws at most 10 Hz; analogue needles
//     and shift LEDs (cheap) update every call. Fully defensive: missing /
//     non-finite fields and a missing canvas are all handled.
//   - opts (all optional): hideVirtualWheel (keeps display/LEDs visible),
//     hideArms (toggles the driver-arms group), lockVirtualWheel (visual
//     wheel angle pinned to 0), virtualWheelLimit (degrees of total visual
//     wheel travel, clamped to [-limit/2, +limit/2]).

import * as THREE from 'three';

/** Driver eye point this interior is composed around (metres, car space). */
export const COCKPIT_EYE = { x: -0.38, y: 1.10, z: 0.15 };
/** Per-class driver eye (recon cockpit-dash-deep §1 seat table). */
export const COCKPIT_EYES = {
  road: { x: -0.38, y: 1.18, z: 0.50 },
  gt3: { x: -0.35, y: 1.14, z: 0.50 },
  formula: { x: 0, y: 1.02, z: 0.55 },
  classic: { x: 0, y: 1.08, z: 0.50 },
  drift: { x: -0.38, y: 1.14, z: 0.50 },
};

const KNOWN_CLASSES = ['road', 'gt3', 'formula', 'classic', 'drift'];
// Visual steering wheel travel (total degrees lock-to-lock) and road-wheel
// lock used when update(state, opts) drives the wheel itself (for example
// when cockpit.update is called standalone with virtualWheelLimit).
const WHEEL_HALF_DEG = { road: 450, gt3: 270, formula: 135, classic: 270, drift: 450 };
const WHEEL_LOCK_DEG = { road: 31, gt3: 24, formula: 16, classic: 22, drift: 50 };

// ---------------------------------------------------------------- utilities

function num(v, fallback) {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

const PHYSICAL_ONLY = [
  'clearcoat', 'clearcoatRoughness', 'clearcoatNormalScale', 'clearcoatNormalMap',
  'ior', 'specularIntensity', 'specularColor', 'specularIntensityMap', 'specularColorMap',
  'sheen', 'sheenColor', 'sheenRoughness', 'sheenColorMap', 'sheenRoughnessMap',
  'anisotropy', 'anisotropyRotation', 'anisotropyMap',
];

/** MeshPhysicalMaterial with a MeshStandardMaterial fallback for degradation. */
function physical(opts) {
  try { return new THREE.MeshPhysicalMaterial(opts); }
  catch {
    const o = { ...opts };
    for (const k of PHYSICAL_ONLY) delete o[k];
    return new THREE.MeshStandardMaterial(o);
  }
}

function nowMs() {
  return typeof performance !== 'undefined' && performance && performance.now
    ? performance.now()
    : Date.now();
}

/** Create a 2D canvas, or return null where no DOM/canvas exists (node tests). */
function makeCanvas(w, h) {
  try {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext ? canvas.getContext('2d') : null;
    return ctx ? { canvas, ctx } : null;
  } catch (e) {
    return null;
  }
}

/** Small procedural texture (carbon weave / wood grain); null without canvas. */
function makeTexture(w, h, draw, repeatX, repeatY) {
  const made = makeCanvas(w, h);
  if (!made) return null;
  try {
    draw(made.ctx, w, h);
    const tex = new THREE.CanvasTexture(made.canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  } catch (e) {
    return null;
  }
}

function carbonTexture() {
  return makeTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#101215';
    ctx.fillRect(0, 0, w, h);
    const s = 8;
    for (let y = 0; y < h / s; y++) {
      for (let x = 0; x < w / s; x++) {
        const over = (x + y) % 2 === 0;
        ctx.fillStyle = over ? '#23262c' : '#171a1f';
        ctx.fillRect(x * s, y * s, s - 1, s - 1);
        ctx.fillStyle = over ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.03)';
        if (over) ctx.fillRect(x * s, y * s, s - 1, 2);
        else ctx.fillRect(x * s, y * s, 2, s - 1);
      }
    }
  }, 10, 4);
}

function woodTexture() {
  return makeTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#7a4e28';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const y = (i / 46) * h + Math.sin(i * 2.7) * 1.6;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(46,26,10,0.55)' : 'rgba(150,98,50,0.5)';
      ctx.lineWidth = i % 4 === 0 ? 2 : 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const yy = y + Math.sin(x * 0.045 + i * 1.3) * 1.8;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,220,170,0.08)';
    ctx.fillRect(0, 0, w, 10);
  }, 2, 1);
}

// ------------------------------------------------------------------- builder

export function buildCockpit(carDef, colorHex) {
  const def = carDef && typeof carDef === 'object' ? carDef : {};
  let cls = typeof def.class === 'string' ? def.class.toLowerCase() : 'road';
  if (!KNOWN_CLASSES.includes(cls)) cls = 'road';
  const isFormula = cls === 'formula';
  const isClassic = cls === 'classic';
  const isGT3 = cls === 'gt3';
  const isDrift = cls === 'drift';
  const isRoad = cls === 'road';
  const enclosed = !isFormula && !isClassic; // classic = open aeroscreen tub

  const redline = Math.max(3000, num(def.redlineRpm, isFormula ? 13500 : 7500));
  const idle = Math.min(redline - 500, Math.max(600, num(def.idleRpm, 950)));
  // Dial full-scale sits past the limit so the redline arc has room to
  // read (needle at redline ≈ 82–86% of sweep, arc from there to max).
  const tachMax = Math.ceil(redline * 1.15 / 1000) * 1000;
  const speedMax = Math.ceil(Math.max(120, num(def.topSpeedKmh, 280)) * 1.15 / 20) * 20;

  let accent;
  try {
    accent = new THREE.Color(
      colorHex !== undefined && colorHex !== null ? colorHex : 0xc8102e
    );
  } catch (e) {
    accent = new THREE.Color(0xc8102e);
  }
  const accentDark = accent.clone().multiplyScalar(0.5);

  // ---- shared materials (one set per call, reused by every part) ----
  const carbonTex = (isGT3 || isFormula || isDrift) ? carbonTexture() : null;
  const woodTex = isClassic ? woodTexture() : null;
  const std = (opts) => new THREE.MeshStandardMaterial(opts);
  const trim = (opts) => std({ envMapIntensity: 0.45, ...opts });
  const M = {
    trim: trim({ color: 0x17191d, roughness: 0.95, metalness: 0.0 }),
    dashTop: trim({ color: 0x131518, roughness: 0.98, metalness: 0.0 }),
    plastic: trim({ color: 0x262a30, roughness: 0.85, metalness: 0.05 }),
    plasticLight: trim({ color: 0x353a42, roughness: 0.8, metalness: 0.05 }),
    carpet: physical({
      color: 0x0f1013, roughness: 1.0, metalness: 0.0,
      sheen: 0.3, sheenRoughness: 0.9, sheenColor: new THREE.Color(0x2c2f36),
      envMapIntensity: 0.25,
    }),
    headliner: physical({
      color: 0x2b2e34, roughness: 1.0, metalness: 0.0,
      sheen: 0.25, sheenRoughness: 0.9, sheenColor: new THREE.Color(0x4a4e57),
      envMapIntensity: 0.3,
    }),
    // Seats / inserts / harness read as cloth or leather thanks to sheen.
    seat: physical({
      color: isClassic ? 0x6e4a2e : 0x1b1d21,
      roughness: isClassic ? 0.72 : 0.92, metalness: 0.0,
      sheen: isClassic ? 0.35 : 0.6, sheenRoughness: 0.65,
      sheenColor: new THREE.Color(isClassic ? 0x9a7a56 : 0x4a4e5c),
      envMapIntensity: 0.55,
    }),
    seatInsert: physical({
      color: isClassic ? 0x8a6238 : accentDark.getHex(),
      roughness: 0.88, metalness: 0.0,
      sheen: 0.5, sheenRoughness: 0.6,
      sheenColor: new THREE.Color(isClassic ? 0xbf9a6c : 0x5a5e6e),
      envMapIntensity: 0.5,
    }),
    harness: physical({
      color: accent.getHex(), roughness: 0.82, metalness: 0.0,
      sheen: 0.45, sheenRoughness: 0.7, sheenColor: accent.clone().lerp(new THREE.Color(0xffffff), 0.35),
      envMapIntensity: 0.45,
    }),
    accent: physical({
      color: accent.getHex(), roughness: 0.38, metalness: 0.15,
      clearcoat: 0.7, clearcoatRoughness: 0.08,
      emissive: accent.getHex(), emissiveIntensity: 0.18, envMapIntensity: 1.1,
    }),
    body: physical({
      color: accent.getHex(), roughness: 0.26, metalness: 0.3,
      clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.35,
    }),
    chrome: physical({
      color: 0xc9ced6, roughness: 0.16, metalness: 1.0,
      anisotropy: 0.35, envMapIntensity: 1.45,
    }),
    alu: physical({
      color: 0x8b919a, roughness: 0.36, metalness: 0.9,
      anisotropy: 0.5, envMapIntensity: 1.3,
    }),
    steelDark: physical({
      color: 0x3a3f47, roughness: 0.42, metalness: 0.85,
      anisotropy: 0.45, envMapIntensity: 1.2,
    }),
    carbon: physical({
      color: carbonTex ? 0xffffff : 0x16181c, map: carbonTex || null,
      roughness: 0.38, metalness: 0.3,
      clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.25,
    }),
    wood: physical({
      color: woodTex ? 0xffffff : 0x7a4e28, map: woodTex || null,
      roughness: 0.48, metalness: 0.0,
      clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.0,
    }),
    wheelRim: isClassic
      ? physical({
        color: woodTex ? 0xffffff : 0x7a4e28, map: woodTex || null,
        roughness: 0.45, metalness: 0.0,
        clearcoat: 0.85, clearcoatRoughness: 0.07, envMapIntensity: 1.0,
      })
      : physical({
        color: 0x141519, roughness: 0.88, metalness: 0.0,
        sheen: 0.4, sheenRoughness: 0.7, sheenColor: new THREE.Color(0x3a3d46),
        envMapIntensity: 0.45,
      }),
    dialFace: physical({
      color: 0xe9e1c9, roughness: 0.42, metalness: 0.0,
      clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 0.7,
    }),
    dialDark: trim({ color: 0x101216, roughness: 0.5, metalness: 0.1 }),
    needle: std({ color: 0xd8232a, roughness: 0.5, emissive: 0x550000, emissiveIntensity: 0.6 }),
    mirror: physical({
      color: 0xcfe4ee, roughness: 0.03, metalness: 1.0,
      emissive: 0x1d2b33, emissiveIntensity: 0.7, envMapIntensity: 1.6,
    }),
    flock: std({ color: 0x0b0c0e, roughness: 1.0, metalness: 0.0 }),
    crackle: std({ color: 0x14161a, roughness: 0.92, metalness: 0.05 }),
    aluPanel: physical({
      color: 0x9aa0a6, roughness: 0.48, metalness: 0.75,
      anisotropy: 0.4, envMapIntensity: 1.2,
    }),
    glass: physical({
      color: 0xbdd6e2, roughness: 0.05, metalness: 0.0, transparent: true,
      opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4,
    }),
    btnWhite: std({ color: 0xededed, roughness: 0.4, emissive: 0x333333, emissiveIntensity: 0.7 }),
    btnBlack: std({ color: 0x1a1c20, roughness: 0.45, emissive: 0x000000, emissiveIntensity: 0 }),
    screenOff: physical({
      color: 0x05080c, roughness: 0.06, metalness: 0.3,
      clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.5,
    }),
    cage: physical({
      color: isDrift ? accent.getHex() : 0x2e3238, roughness: 0.45, metalness: 0.6,
      anisotropy: 0.35, envMapIntensity: 1.2,
    }),
    cagePad: std({ color: 0x101114, roughness: 0.95, metalness: 0.0 }),
    btnRed: std({ color: 0xc81e1e, roughness: 0.4, emissive: 0x440000, emissiveIntensity: 0.8 }),
    btnYellow: std({ color: 0xe8b400, roughness: 0.4, emissive: 0x443300, emissiveIntensity: 0.8 }),
    btnGreen: std({ color: 0x1ea84a, roughness: 0.4, emissive: 0x003d16, emissiveIntensity: 0.8 }),
    btnBlue: std({ color: 0x1e5fd8, roughness: 0.4, emissive: 0x001a44, emissiveIntensity: 0.8 }),
    tyre: trim({ color: 0x16171b, roughness: 0.90, metalness: 0.04 }),
    glove: isClassic
      ? physical({
        color: 0x6f4324, roughness: 0.62, metalness: 0.0,
        clearcoat: 0.25, clearcoatRoughness: 0.55, envMapIntensity: 0.55,
      })
      : physical({
        color: 0x1c1f25, roughness: 0.84, metalness: 0.02,
        sheen: 0.55, sheenRoughness: 0.65, sheenColor: new THREE.Color(0x464b58),
        envMapIntensity: 0.5,
      }),
    glovePad: isClassic
      ? std({ color: 0x4c2d17, roughness: 0.72, metalness: 0.0 })
      : physical({
        color: 0x111318, roughness: 0.42, metalness: 0.35,
        clearcoat: 0.65, clearcoatRoughness: 0.2, envMapIntensity: 0.95,
      }),
    suitSleeve: isClassic
      ? physical({
        color: 0xc8c0ae, roughness: 0.92, metalness: 0.0,
        sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xe6e0d2),
        envMapIntensity: 0.4,
      })
      : physical({
        color: 0x20242c, roughness: 0.92, metalness: 0.0,
        sheen: 0.45, sheenRoughness: 0.78, sheenColor: new THREE.Color(0x474e5e),
        envMapIntensity: 0.42,
      }),
  };
  // Dash face material is the class signature.
  M.dash = isClassic ? M.crackle
    : isGT3 ? M.flock
    : isFormula ? M.carbon
    : trim({ color: 0x202329, roughness: 0.92, metalness: 0.0 });

  // ---- shared geometries (cached by dimension key) ----
  const geoCache = new Map();
  function cached(key, make) {
    let g = geoCache.get(key);
    if (!g) { g = make(); geoCache.set(key, g); }
    return g;
  }
  const boxGeo = (w, h, d) => cached(
    'b' + w + ',' + h + ',' + d, () => new THREE.BoxGeometry(w, h, d));
  const cylGeo = (rt, rb, h, seg) => cached(
    'c' + rt + ',' + rb + ',' + h + ',' + seg,
    () => new THREE.CylinderGeometry(rt, rb, h, seg));
  const sphGeo = (r) => cached('s' + r, () => new THREE.SphereGeometry(r, 12, 9));

  const eye = COCKPIT_EYES[cls];
  const driverX = eye.x;
  // Wheel centres lowered ~0.08-0.10 m (round2 T3-A1): iter7 centres read
  // y~58-66%screen vs recon wheel boxes centred 71-77% (road 74, GT3 77,
  // formula 75, classic 71, drift 73); ~0.09 m at the eye distance is
  // ~8-10 screen points. Column/shroud/stalks derive from wheelY below.
  const wheelY = isFormula ? 0.75 : isClassic ? 0.82 : isGT3 ? 0.80 : 0.85;
  const group = new THREE.Group();          // car-space authoring group
  group.name = 'cockpitCarSpace';
  group.position.set(-eye.x, -eye.y, -eye.z);
  const root = new THREE.Group();           // returned group, at the eye
  root.name = 'cockpit';
  root.position.set(eye.x, eye.y, eye.z);
  root.add(group);

  function place(mesh, parent, x, y, z, rx, ry, rz) {
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.rotation.set(rx || 0, ry || 0, rz || 0);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    (parent || group).add(mesh);
    return mesh;
  }
  function box(parent, w, h, d, mat, x, y, z, rx, ry, rz) {
    return place(new THREE.Mesh(boxGeo(w, h, d), mat), parent, x, y, z, rx, ry, rz);
  }
  function cyl(parent, rt, rb, h, mat, x, y, z, rx, ry, rz, seg) {
    return place(
      new THREE.Mesh(cylGeo(rt, rb, h, seg || 14), mat),
      parent, x, y, z, rx, ry, rz);
  }
  function ball(parent, r, mat, x, y, z, sx, sy, sz) {
    const m = place(new THREE.Mesh(sphGeo(r), mat), parent, x, y, z);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    return m;
  }
  const UP = new THREE.Vector3(0, 1, 0);
  function bar(parent, ax, ay, az, bx, by, bz, r, mat, seg) {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(cylGeo(r, r, len, seg || 10), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, b.sub(a).normalize());
    m.castShadow = false;
    m.receiveShadow = true;
    (parent || group).add(m);
    return m;
  }

  // ============================================================ floor / tub
  box(group, 1.56, 0.06, 2.05, M.carpet, 0, 0.30, -0.02);              // floor pan
  box(group, 0.30, 0.20, 1.55, M.trim, 0, 0.40, 0.02);                 // tunnel
  box(group, 1.56, 1.05, 0.08, M.trim, 0, 0.82, 0.99);                 // rear bulkhead
  box(group, 1.50, 0.55, 0.10, M.trim, 0, 0.58, -1.02);                // firewall / footwell back
  if (isFormula || isClassic) {
    // Narrow tub walls instead of doors (carbon monocoque / riveted ally).
    for (const s of [-1, 1]) {
      box(group, 0.09, 0.46, 1.70, isClassic ? M.aluPanel : M.carbon, s * 0.63, 0.56, -0.05);
      box(group, 0.05, 0.10, 1.70, M.body, s * 0.63, 0.82, -0.05);
      if (isClassic) { // rivet row along the tub top edge
        for (let i = 0; i < 9; i++) {
          ball(group, 0.008, M.chrome, s * 0.585, 0.845, -0.78 + i * 0.18);
        }
      } else { // cockpit side padding: headrest-surround cheeks framing the
        // lower corners (recon §4 sides/headrest y55-100%, x<18%/>82%).
        // Taller/inboard/longer than iter7 (top 0.88, front z-0.245 barely
        // read); top 0.94 stays below the 1.02 eye, front end z-0.40.
        box(group, 0.06, 0.20, 1.00, M.cagePad, s * 0.56, 0.84, 0.10);
      }
    }
  } else {
    for (const s of [-1, 1]) {
      // Door card + armrest + pull + speaker: closes the cockpit sides.
      box(group, 0.06, 0.58, 1.60, isGT3 ? M.carbon : M.plastic, s * 0.79, 0.72, -0.04);
      box(group, 0.05, 0.07, 1.55, M.accent, s * 0.775, 0.94, -0.04);
      box(group, 0.11, 0.07, 0.72, M.trim, s * 0.735, 0.78, 0.08);
      box(group, 0.04, 0.035, 0.30, M.chrome, s * 0.75, 0.88, -0.28);
      cyl(group, 0.085, 0.085, 0.03, M.dialDark, s * 0.755, 0.55, -0.55, 0, 0, Math.PI / 2, 18);
      cyl(group, 0.05, 0.05, 0.035, M.plasticLight, s * 0.75, 0.55, -0.55, 0, 0, Math.PI / 2, 14);
    }
  }

  // Pedals (driver footwell) + dead pedal.
  const pedalXs = (isClassic || isRoad ? [-0.14, -0.025, 0.09] : [-0.10, 0.06])
    .map((o) => driverX + o);
  for (const px of pedalXs) {
    bar(group, px, 0.66, -0.98, px, 0.50, -0.93, 0.011, M.steelDark, 8);
    box(group, 0.075, 0.13, 0.018, M.alu, px, 0.47, -0.925, -0.45, 0, 0);
  }
  box(group, 0.09, 0.16, 0.02, M.plastic, -0.62, 0.46, -0.93, -0.45, 0, 0);

  // ================================================================= seats
  function buildSeat(x, driver) {
    const seat = new THREE.Group();
    seat.position.set(x, 0, 0);
    group.add(seat);
    const narrow = (isFormula || isClassic) ? 0.86 : 1;
    const baseY = isFormula ? 0.40 : 0.47;
    // Cushion + front roll + side bolsters.
    box(seat, 0.52 * narrow, 0.13, 0.52, M.seat, 0, baseY, 0.38, 0.07, 0, 0);
    cyl(seat, 0.065, 0.065, 0.46 * narrow, M.seat, 0, baseY + 0.02, 0.13, 0, 0, Math.PI / 2, 12);
    box(seat, 0.30 * narrow, 0.035, 0.44, M.seatInsert, 0, baseY + 0.07, 0.40, 0.07, 0, 0);
    for (const s of [-1, 1]) {
      box(seat, 0.11, 0.17, 0.50, M.seat, s * 0.255 * narrow, baseY + 0.05, 0.38, 0.07, 0, -s * 0.18);
    }
    // Shell rails.
    box(seat, 0.40, 0.10, 0.44, M.trim, 0, baseY - 0.11, 0.40);
    // Backrest, reclined so its top sits behind the eye point.
    const back = new THREE.Group();
    back.position.set(0, baseY + 0.03, 0.60);
    back.rotation.x = isFormula ? 0.42 : isClassic ? 0.22 : 0.30;
    seat.add(back);
    box(back, 0.50 * narrow, 0.70, 0.13, M.seat, 0, 0.33, 0);
    box(back, 0.28 * narrow, 0.60, 0.025, M.seatInsert, 0, 0.32, -0.072);
    for (const s of [-1, 1]) {
      box(back, 0.12, 0.64, 0.21, M.seat, s * 0.245 * narrow, 0.33, -0.02, 0, 0, -s * 0.14);
      // Shoulder wing.
      box(back, 0.15, 0.20, 0.18, M.seat, s * 0.26 * narrow, 0.62, -0.01, 0, 0, -s * 0.3);
    }
    if (isClassic) {
      box(back, 0.30, 0.16, 0.11, M.seat, 0, 0.80, 0.01);              // separate headrest
      bar(back, -0.08, 0.66, 0.03, -0.08, 0.74, 0.03, 0.012, M.chrome, 8);
      bar(back, 0.08, 0.66, 0.03, 0.08, 0.74, 0.03, 0.012, M.chrome, 8);
    } else if (isFormula) {
      // F1 U-shaped headrest surround (SF15-T moulded pad, not the narrow
      // 0.31 m slab iter7 shared with road/GT3): wide back pad + side ears
      // wrapping the helmet, total ~0.56 m wide, behind the eye plane.
      box(back, 0.44, 0.26, 0.15, M.seat, 0, 0.74, 0);
      for (const s of [-1, 1]) {
        box(back, 0.08, 0.24, 0.30, M.seat, s * 0.24, 0.72, -0.05);
        box(back, 0.085, 0.045, 0.02, M.dialDark, s * 0.11, 0.66, -0.082);
      }
    } else {
      box(back, 0.36 * narrow, 0.24, 0.15, M.seat, 0, 0.74, 0);        // integrated headrest
      for (const s of [-1, 1]) {                                        // harness slots
        box(back, 0.085, 0.045, 0.02, M.dialDark, s * 0.11, 0.66, -0.082);
      }
    }
    if (!isClassic) {
      // Harness straps down the insert + central buckle.
      for (const s of [-1, 1]) {
        box(back, 0.07, 0.56, 0.016, M.harness, s * 0.11, 0.38, -0.092);
      }
      box(back, 0.09, 0.09, 0.03, M.chrome, 0, 0.10, -0.10);
    }
    if (driver && isGT3) {
      // Head-surround ears, kept behind the eye plane.
      for (const s of [-1, 1]) {
        box(back, 0.06, 0.26, 0.34, M.carbon, s * 0.30, 0.74, -0.10);
      }
    }
    return seat;
  }
  buildSeat(driverX, true);
  if (isRoad || isDrift) buildSeat(0.36, false);

  // ============================================================== dashboard
  // Display geometry per class (also drives binnacle / bezel size).
  // Cluster/LCD centres dropped with the wheel (T3-A1) toward recon box
  // centres: GT3 TFT 60.5%screen, road cluster 62, drift 60. Classic tach
  // already projects ~57.5 (recon panel centre 58) — left alone.
  const disp = isGT3 ? { w: 0.44, h: 0.24, x: driverX, y: 0.92, z: -0.72 } // recon TFT 38,52,24,17: was ~14x15%screen, now ~19x19%
    // In-wheel LCD: recon 43,60,14,13%screen. Iter7 read ~9% wide inside a
    // ~20%-wide wheel; 0.168x0.110 (+bezel) fills the plate between the
    // button columns, nudged up/flush (z 0.040 floated proud of buttons).
    : isFormula ? { w: 0.168, h: 0.110, x: 0, y: 0.008, z: 0.034 }
    : isClassic ? { w: 0.20, h: 0.09, x: 0.44, y: 0.79, z: -0.84 }
    : isDrift ? { w: 0.26, h: 0.16, x: -0.18, y: 0.90, z: -0.85 }
    : { w: 0.31, h: 0.18, x: driverX, y: 0.93, z: -0.85 };

  const needles = { rpm: null, speed: null, aux: null };

  // ---- analogue dial faces: original canvas artwork per dial (numbers,
  // major/minor ticks, redline arc, unit). Sweep 270°, zero at 225°
  // (lower-left), matching needleAngle() in update(). Classic = warm
  // black face + cream numerals (recon §5); road/drift = dark face,
  // white numerals, orange needle (recon §2). No canvas (node) falls
  // back to tick boxes in a contrasting colour.
  function dialSpec(kind, opts) {
    if (kind === 'rpm') {
      const labels = [];
      for (let v = 0; v <= tachMax; v += 1000) labels.push({ f: v / tachMax, t: String(v / 1000) });
      return { labels, minors: tachMax / 500, majorEvery: 2,
        redFrom: redline / tachMax, redTo: 1, unit: 'RPM x1000', label: '' };
    }
    if (kind === 'speed') {
      const step = speedMax > 240 ? 40 : 20;
      const labels = [];
      for (let v = 0; v <= speedMax; v += step) labels.push({ f: v / speedMax, t: String(v) });
      return { labels, minors: speedMax / (step / 2), majorEvery: 2,
        redFrom: null, unit: 'km/h', label: '' };
    }
    // Aux gauge: end letters only (E/F, C/H, 0/max), red zone at one end.
    return {
      labels: [{ f: 0, t: opts.lo || '0' }, { f: 0.5, t: opts.mid || '' },
        { f: 1, t: opts.hi || '' }],
      minors: 10, majorEvery: 5,
      redFrom: opts.red === 'high' ? 0.82 : null,
      redTo: opts.red === 'low' ? 0.14 : 1,
      unit: opts.unit || '', label: opts.label || '',
    };
  }

  function dialFaceTexture(spec) {
    const made = makeCanvas(256, 256);
    if (!made) return null;
    const ctx = made.ctx;
    const cx = 128;
    const cy = 128;
    const R = 124;
    const ink = isClassic ? '#e8e0c8' : '#f2f5f7';
    const dimInk = isClassic ? '#a99f83' : '#8a949c';
    const grad = ctx.createRadialGradient(cx, cy - 30, 20, cx, cy, R);
    grad.addColorStop(0, isClassic ? '#211c15' : '#191d22');
    grad.addColorStop(0.75, isClassic ? '#14110c' : '#101214');
    grad.addColorStop(1, '#08090b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = isClassic ? 'rgba(232,224,200,0.35)' : 'rgba(242,245,247,0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, R - 4, 0, Math.PI * 2); ctx.stroke();
    const pt = (f, rad) => {
      const a = (225 - 270 * f) * Math.PI / 180;
      return [cx + Math.cos(a) * rad, cy - Math.sin(a) * rad];
    };
    // Redline / danger arc, under the ticks.
    const arc = (f0, f1, color, width, rad) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const p = pt(f0 + (f1 - f0) * i / 24, rad);
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    };
    if (spec.redFrom !== null && spec.redFrom !== undefined) {
      arc(spec.redFrom, 1, '#c8102e', 15, R * 0.80);
    } else if (spec.redTo !== undefined && spec.redTo < 1) {
      arc(0, spec.redTo, '#c8102e', 15, R * 0.80);
    }
    // Ticks: minor + longer/wider major, red inside the danger zone.
    for (let i = 0; i <= spec.minors; i++) {
      const f = i / spec.minors;
      const major = i % spec.majorEvery === 0;
      const inRed = (spec.redFrom != null && f >= spec.redFrom)
        || (spec.redTo !== undefined && spec.redTo < 1 && f <= spec.redTo);
      const p0 = pt(f, R * (major ? 0.74 : 0.80));
      const p1 = pt(f, R * 0.885);
      ctx.strokeStyle = inRed ? '#ff4653' : ink;
      ctx.lineWidth = major ? 6 : 3;
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    }
    // Numerals / end letters.
    const longest = Math.max(...spec.labels.map((l) => l.t.length), 1);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + (longest >= 3 ? 26 : 32) + 'px Arial, sans-serif';
    for (const l of spec.labels) {
      if (!l.t) continue;
      const inRed = spec.redFrom != null && l.f >= spec.redFrom;
      ctx.fillStyle = inRed ? '#ff4653' : ink;
      const p = pt(l.f, R * 0.585);
      ctx.fillText(l.t, p[0], p[1]);
    }
    if (spec.label) {
      ctx.fillStyle = dimInk;
      ctx.font = '700 19px Arial, sans-serif';
      ctx.fillText(spec.label, cx, cy - R * 0.33);
    }
    if (spec.unit) {
      ctx.fillStyle = dimInk;
      ctx.font = '700 20px Arial, sans-serif';
      ctx.fillText(spec.unit, cx, cy + R * 0.36);
    }
    const tex = new THREE.CanvasTexture(made.canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  // opts: {kind:'rpm'|'speed'|'aux', label, lo, mid, hi, red, unit}
  // (a bare number is still accepted as a legacy redline fraction).
  function buildDial(parent, x, y, z, r, faceMat, tickCount, opts) {
    const o = typeof opts === 'object' && opts ? opts : {};
    const spec = dialSpec(o.kind || 'aux', o);
    if (typeof opts === 'number') spec.redFrom = opts;
    const dial = new THREE.Group();
    dial.position.set(x, y, z);
    parent.add(dial);
    cyl(dial, r, r, 0.035, M.chrome, 0, 0, 0, Math.PI / 2, 0, 0, 28);
    const tex = dialFaceTexture(spec);
    const face = new THREE.Mesh(
      cached('circ' + (r * 0.92), () => new THREE.CircleGeometry(r * 0.92, 32)),
      tex ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : faceMat);
    place(face, dial, 0, 0, 0.019);
    face.receiveShadow = false;
    // Bezel ring over the face edge.
    const bezel = new THREE.Mesh(
      cached('bezel' + r, () => new THREE.TorusGeometry(r * 0.93, r * 0.055, 8, 36)),
      isClassic ? M.chrome : M.dialDark);
    place(bezel, dial, 0, 0, 0.020);
    if (!tex) { // no-canvas fallback: contrasting tick boxes
      const tickMat = std({ color: 0xe8e4d8, roughness: 0.5 });
      const redMat = std({ color: 0xc8102e, roughness: 0.5 });
      for (let i = 0; i < tickCount; i++) {
        const f = i / (tickCount - 1);
        const a = (225 - 270 * f) * Math.PI / 180;
        const major = i % 3 === 0;
        box(dial, Math.max(0.003, r * 0.05), major ? r * 0.20 : r * 0.12, 0.004,
          spec.redFrom != null && f >= spec.redFrom ? redMat : tickMat,
          Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, 0.021, 0, 0, a - Math.PI / 2);
      }
    }
    // Needle: tapered-look blade + counterweight tail, class colour.
    const needle = new THREE.Group();
    needle.position.set(0, 0, 0.027);
    dial.add(needle);
    const needleMat = std({
      color: isClassic ? 0xf2f5f7 : 0xff6a00, roughness: 0.45,
      emissive: isClassic ? 0x222222 : 0x571f00, emissiveIntensity: 0.7,
    });
    const nw = Math.max(0.0035, r * 0.065);
    box(needle, nw, r * 0.82, 0.004, needleMat, 0, r * 0.29, 0);
    box(needle, nw * 0.55, r * 0.16, 0.004, needleMat, 0, r * 0.74, 0); // tip
    box(needle, nw * 1.5, r * 0.26, 0.004, M.dialDark, 0, -r * 0.15, 0); // tail
    // Hub: chrome ring, dark cap, needle-colour centre dot.
    cyl(dial, r * 0.17, r * 0.17, 0.012, M.chrome, 0, 0, 0.029, Math.PI / 2, 0, 0, 20);
    cyl(dial, r * 0.115, r * 0.115, 0.016, M.dialDark, 0, 0, 0.031, Math.PI / 2, 0, 0, 16);
    cyl(dial, r * 0.045, r * 0.045, 0.018, needleMat, 0, 0, 0.032, Math.PI / 2, 0, 0, 12);
    needle.rotation.z = 135 * Math.PI / 180;
    return needle;
  }

  function vent(x, y, z) {
    box(group, 0.17, 0.065, 0.025, M.dialDark, x, y, z);
    for (let i = -1; i <= 1; i++) {
      box(group, 0.15, 0.008, 0.006, M.plasticLight, x, y + i * 0.018, z + 0.014);
    }
  }

  function switchRow(cx, cy, cz, n, spacing, mats, r) {
    for (let i = 0; i < n; i++) {
      cyl(group, r, r, 0.02, mats[i % mats.length],
        cx + (i - (n - 1) / 2) * spacing, cy, cz, Math.PI / 2, 0, 0, 10);
    }
  }

  if (isFormula) {
    // Minimal carbon cowl, body-colour top, sloping cheeks. No full dash.
    box(group, 0.95, 0.20, 0.58, M.carbon, 0, 0.72, -0.96, -0.08, 0, 0);
    box(group, 0.85, 0.05, 0.50, M.body, 0, 0.835, -0.98, -0.08, 0, 0);
    for (const s of [-1, 1]) {
      box(group, 0.34, 0.16, 0.52, M.carbon, s * 0.52, 0.78, -0.94, -0.08, 0, s * 0.38);
    }
    box(group, 0.30, 0.10, 0.06, M.carbon, 0.28, 0.86, -0.80, -0.35, 0, 0); // switch pod
    switchRow(0.28, 0.885, -0.765, 4, 0.055,
      [M.btnRed, M.btnYellow, M.btnGreen, M.btnBlue], 0.013);
  } else if (isClassic) {
    // Wood-faced dash, leather top pad, chrome strip, round dials.
    box(group, 1.54, 0.36, 0.26, M.wood, 0, 0.85, -0.94);
    box(group, 1.56, 0.09, 0.42, M.dashTop, 0, 1.005, -0.93, -0.07, 0, 0);
    box(group, 1.50, 0.30, 0.16, M.trim, 0, 0.63, -0.95);
    box(group, 1.46, 0.022, 0.02, M.chrome, 0, 0.745, -0.805);
    needles.rpm = buildDial(group, 0, 0.93, -0.80, 0.095, M.dialFace, 14, { kind: 'rpm' });
    needles.aux = buildDial(group, -0.24, 0.92, -0.80, 0.060, M.dialFace, 10,
      { label: 'OIL P', lo: '0', hi: '8', red: 'low' });
    buildDial(group, 0.24, 0.92, -0.80, 0.060, M.dialFace, 10,
      { label: 'WATER', lo: 'C', hi: 'H', red: 'high' });
    buildDial(group, -0.42, 0.92, -0.80, 0.052, M.dialFace, 9,
      { label: 'OIL T', lo: 'C', hi: 'H', red: 'high' });
    buildDial(group, 0.42, 0.92, -0.80, 0.052, M.dialFace, 9,
      { label: 'FUEL', lo: 'E', mid: '1/2', hi: 'F', red: 'low' });
    // Toggle switches + glovebox.
    for (let i = 0; i < 5; i++) {
      const tx = -0.12 + i * 0.07;
      cyl(group, 0.011, 0.011, 0.018, M.chrome, tx, 0.80, -0.80, Math.PI / 2, 0, 0, 10);
      bar(group, tx, 0.80, -0.79, tx, 0.765, -0.765, 0.005, M.chrome, 6);
    }
    box(group, 0.52, 0.24, 0.03, M.wood, 0.45, 0.80, -0.80);
    ball(group, 0.018, M.chrome, 0.45, 0.80, -0.775);
    vent(-0.68, 0.92, -0.80);
    vent(0.68, 0.92, -0.80);
  } else if (isGT3) {
    // Carbon slab dash, switch panel, cage dash-bar, co-driver foot plate.
    box(group, 1.52, 0.17, 0.46, M.flock, 0, 0.93, -0.93, -0.06, 0, 0);
    box(group, 1.52, 0.34, 0.22, M.carbon, 0, 0.72, -0.97);
    box(group, 1.44, 0.03, 0.02, M.accent, 0, 0.845, -0.845);
    const panel = box(group, 0.42, 0.30, 0.05, M.carbon, 0.30, 0.84, -0.83, -0.30, 0, 0);
    panel.name = 'switchPanel';
    switchRow(0.30, 0.925, -0.795, 5, 0.07,
      [M.btnRed, M.btnYellow, M.btnGreen, M.btnBlue, M.btnRed], 0.016);
    switchRow(0.30, 0.845, -0.815, 5, 0.07,
      [M.plasticLight, M.btnBlue, M.plasticLight, M.btnYellow, M.plasticLight], 0.016);
    cyl(group, 0.032, 0.032, 0.035, M.alu, 0.16, 0.755, -0.815, Math.PI / 2 - 0.3, 0, 0, 14);
    cyl(group, 0.032, 0.032, 0.035, M.btnRed, 0.44, 0.755, -0.815, Math.PI / 2 - 0.3, 0, 0, 14);
    box(group, 0.44, 0.03, 0.34, M.alu, 0.38, 0.46, -0.88, -0.5, 0, 0);   // foot plate
    vent(-0.66, 0.90, -0.83);
    vent(0.66, 0.90, -0.83);
    // Rear-camera monitor centre above dash + red FIRE flip cover.
    box(group, 0.28, 0.14, 0.03, M.dialDark, -0.08, 1.14, -0.86, -0.10, 0, 0);
    box(group, 0.255, 0.115, 0.008, M.mirror, -0.08, 1.14, -0.842, -0.10, 0, 0);
    box(group, 0.055, 0.075, 0.02, M.btnRed, 0.30, 0.755, -0.80, -0.30, 0, 0);
  } else {
    // Road / drift: full sculpted dash, centre stack, glovebox, vents.
    box(group, 1.54, 0.32, 0.32, M.dash, 0, 0.84, -0.94);
    box(group, 1.56, 0.10, 0.44, M.dashTop, 0, 0.985, -0.93, -0.08, 0, 0);
    box(group, 1.50, 0.32, 0.18, M.trim, 0, 0.62, -0.95);
    // Trim strip sits between the lowered cluster rows (main dials y0.93,
    // aux y~0.79) so it no longer paints across the dial faces (T3-A1).
    box(group, 1.46, 0.035, 0.02, isDrift ? M.carbon : M.accent, 0, 0.84, -0.775);
    for (const s of [-1, 1]) {
      box(group, 0.16, 0.34, 0.36, M.dash, s * 0.72, 0.82, -0.90, 0, -s * 0.35, 0);
    }
    // Centre stack with infotainment screen + climate knobs.
    box(group, 0.36, 0.40, 0.10, M.plastic, 0.10, 0.80, -0.82, -0.14, 0, 0);
    box(group, 0.30, 0.17, 0.02, M.screenOff, 0.10, 0.885, -0.775, -0.14, 0, 0);
    { // infotainment face: original nav/radio sketch on canvas
      const infoTex = makeTexture(256, 144, (ctx, w, h) => {
        ctx.fillStyle = '#0a1016'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(120,170,200,0.5)'; ctx.lineWidth = 5;
        for (let i = 0; i < 5; i++) {
          ctx.beginPath(); ctx.moveTo(-10, 20 + i * 30);
          ctx.bezierCurveTo(70, 5 + i * 34, 170, 45 + i * 24, w + 10, 15 + i * 30); ctx.stroke();
        }
        ctx.strokeStyle = '#35d6ff'; ctx.lineWidth = 7; ctx.beginPath();
        ctx.moveTo(30, h - 18); ctx.lineTo(105, 82); ctx.lineTo(150, 92); ctx.lineTo(215, 34); ctx.stroke();
        ctx.fillStyle = '#f2f5f7'; ctx.font = '700 21px Arial'; ctx.fillText('NAV', 14, 28);
        ctx.font = '600 16px Arial'; ctx.fillStyle = '#8a949c';
        ctx.fillText(isDrift ? 'STAGE  ·  LAP TIMER' : 'RADIO  ·  MEDIA', 14, h - 12);
      }, 1, 1);
      if (infoTex) {
        const scr = new THREE.Mesh(boxGeo(0.285, 0.155, 0.006),
          new THREE.MeshBasicMaterial({ map: infoTex }));
        place(scr, group, 0.10, 0.885, -0.763, -0.14, 0, 0);
        scr.receiveShadow = false;
      }
    }
    if (isRoad) { // twin analogue cluster flanking the centre LCD
      needles.speed = buildDial(group, -0.545, 0.93, -0.845, 0.078, M.dialDark, 13,
        { kind: 'speed' });
      needles.rpm = buildDial(group, -0.175, 0.93, -0.845, 0.078, M.dialDark, 13,
        { kind: 'rpm' });
      needles.aux = buildDial(group, -0.545, 0.785, -0.845, 0.034, M.dialDark, 7,
        { label: 'FUEL', lo: 'E', hi: 'F', red: 'low' });
      buildDial(group, -0.175, 0.785, -0.845, 0.034, M.dialDark, 7,
        { label: 'TEMP', lo: 'C', hi: 'H', red: 'high' });
    } else { // drift: dominant tach, speedo deleted on pro cars
      needles.rpm = buildDial(group, -0.52, 0.93, -0.845, 0.088, M.dialDark, 14,
        { kind: 'rpm' });
      needles.speed = buildDial(group, -0.52, 0.79, -0.845, 0.040, M.dialDark, 9,
        { kind: 'speed' });
    }
    for (let i = 0; i < 3; i++) {
      cyl(group, 0.030, 0.030, 0.03, M.alu, 0.005 + i * 0.095, 0.72, -0.775,
        Math.PI / 2 - 0.14, 0, 0, 16);
    }
    switchRow(0.10, 0.655, -0.785, 4, 0.07,
      [M.plasticLight, M.btnRed, M.plasticLight, M.plasticLight], 0.012);
    // Glovebox.
    box(group, 0.56, 0.28, 0.03, M.plastic, 0.46, 0.76, -0.80);
    box(group, 0.18, 0.025, 0.02, M.chrome, 0.46, 0.855, -0.78);
    vent(-0.64, 0.93, -0.79);
    vent(-0.10, 0.93, -0.79);
    vent(0.68, 0.93, -0.79);
    if (isDrift) {
      // Auxiliary gauge pod on the dash top.
      box(group, 0.34, 0.05, 0.12, M.carbon, -0.02, 1.045, -0.88, -0.3, 0, 0);
      buildDial(group, -0.12, 1.06, -0.845, 0.038, M.dialDark, 9,
        { label: 'WATER', lo: 'C', hi: 'H', red: 'high' });
      needles.aux = buildDial(group, -0.02, 1.07, -0.85, 0.042, M.dialDark, 9,
        { label: 'BOOST', lo: '0', hi: '2', red: 'high' });
      buildDial(group, 0.08, 1.06, -0.845, 0.038, M.dialDark, 9,
        { label: 'OIL P', lo: '0', hi: '8', red: 'low' });
      cyl(group, 0.018, 0.018, 0.02, M.btnRed, -0.66, 0.80, -0.80, Math.PI / 2, 0, 0, 12); // kill
    }
  }

  // Instrument binnacle hood (not classic — its dials sit in the wood).
  if (isRoad || isDrift) {
    const bw = isRoad ? 0.52 : 0.46;
    box(group, bw, 0.045, 0.24, M.dashTop,
      isRoad || isDrift ? -0.36 : disp.x, disp.y + disp.h / 2 + 0.045, disp.z + 0.03, -0.28, 0, 0);
    for (const s of [-1, 1]) {
      box(group, 0.04, disp.h + 0.06, 0.20, M.dashTop,
        (isRoad || isDrift ? -0.36 : disp.x) + s * (bw / 2 - 0.02), disp.y + 0.01, disp.z + 0.02, -0.1, 0, 0);
    }
  }

  // ========================================================= centre console
  if (isGT3 || isFormula) {
    box(group, 0.26, 0.18, 0.78, M.carbon, 0, 0.55, -0.32);
    box(group, 0.22, 0.04, 0.60, M.carbon, 0, 0.655, -0.32, 0.10, 0, 0);
    switchRow(0, 0.69, -0.48, 3, 0.065, [M.btnRed, M.btnYellow, M.btnGreen], 0.015);
    cyl(group, 0.028, 0.028, 0.03, M.alu, 0, 0.685, -0.30, 0.1, 0, 0, 14);
    box(group, 0.10, 0.05, 0.03, M.btnRed, 0, 0.67, -0.12);              // kill switch guard
  } else if (isClassic) {
    // Exposed H-pattern lever in an open gate, right of the seat.
    box(group, 0.16, 0.10, 0.42, M.aluPanel, 0.34, 0.52, -0.18);
    box(group, 0.10, 0.02, 0.34, M.dialDark, 0.34, 0.575, -0.18);
    bar(group, 0.34, 0.56, -0.20, 0.34, 0.86, -0.13, 0.010, M.chrome, 8);
    ball(group, 0.030, M.wood, 0.34, 0.885, -0.125, 1, 1.1, 1);
    bar(group, 0.34, 0.56, -0.20, 0.20, 0.44, -0.55, 0.008, M.steelDark, 6); // linkage
  } else {
    box(group, 0.32, 0.24, 1.10, M.plastic, 0, 0.57, -0.24);
    box(group, 0.27, 0.04, 1.00, M.carbon, 0, 0.70, -0.24, 0.035, 0, 0);
    // Gear lever + boot + knob.
    cyl(group, 0.052, 0.078, 0.11, M.trim, 0, 0.74, -0.42, 0, 0, 0, 14);
    bar(group, 0, 0.76, -0.42, 0, 0.905, -0.385, 0.011, M.chrome, 8);
    ball(group, 0.033, M.trim, 0, 0.925, -0.38, 1, 1.15, 1);
    if (isDrift) { // tall sequential lever beside the hydro handbrake
      bar(group, -0.02, 0.70, -0.30, -0.02, 1.00, -0.34, 0.012, M.alu, 8);
      ball(group, 0.028, M.trim, -0.02, 1.02, -0.345, 1, 1.25, 1);
    }
    // Handbrake (tall hydraulic lever on drift cars).
    if (isDrift) {
      bar(group, 0.13, 0.66, -0.10, 0.13, 0.98, -0.16, 0.014, M.alu, 8);
      bar(group, 0.13, 0.98, -0.16, 0.13, 0.98, -0.02, 0.017, M.trim, 8);
      cyl(group, 0.035, 0.035, 0.16, M.alu, -0.11, 0.72, -0.05, 0, 0, 0, 12);
    } else {
      bar(group, 0.09, 0.68, 0.10, 0.09, 0.78, -0.06, 0.016, M.trim, 8);
      ball(group, 0.022, M.chrome, 0.09, 0.785, -0.07);
    }
    // Cupholders + armrest lid.
    for (const cz of [0.02, 0.20]) {
      cyl(group, 0.042, 0.042, 0.015, M.dialDark, -0.07, 0.715, cz, 0, 0, 0, 16);
    }
    box(group, 0.28, 0.06, 0.42, M.trim, 0, 0.71, 0.42);
  }

  // ================================================ pillars / roof / halo
  if (isFormula) {
    // Halo (modern-formula template; SF15-T itself is pre-halo, recon
    // formula-classic §68). Iter7 arcs were fat red diagonals across the
    // upper frame (r 0.026-0.027, junction 1.17 m from eye). Slimmer tube,
    // junction pushed forward/up and arcs out to x±0.63/y1.34 so they hug
    // the top corners; centre strut stays x=50%, recon y8-45%screen.
    bar(group, 0, 0.80, -1.18, 0, 1.26, -0.78, 0.016, M.body, 12);
    for (const s of [-1, 1]) {
      const pts = [
        [0, 1.26, -0.78], [s * 0.40, 1.33, -0.62], [s * 0.63, 1.34, -0.16],
        [s * 0.63, 1.30, 0.40], [s * 0.42, 1.12, 0.72],
      ];
      for (let i = 0; i < pts.length - 1; i++) {
        bar(group, pts[i][0], pts[i][1], pts[i][2],
          pts[i + 1][0], pts[i + 1][1], pts[i + 1][2], 0.018, M.body, 12);
        ball(group, 0.019, M.body, pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
      }
    }
    bar(group, -0.42, 1.12, 0.72, 0.42, 1.12, 0.72, 0.017, M.body, 12);
    // Marshalling-light pod on the halo strut (lit from state.flag), shrunk
    // and seated on the slimmer strut line (was a 0.11 m black slab).
    box(group, 0.075, 0.035, 0.025, M.dialDark, 0, 1.14, -0.88, -0.5, 0, 0);
    // Airbox hint behind the headrest.
    box(group, 0.30, 0.34, 0.55, M.body, 0, 1.12, 0.95, 0.15, 0, 0);
    cyl(group, 0.09, 0.11, 0.10, M.dialDark, 0, 1.30, 0.78, Math.PI / 2 - 0.15, 0, 0, 16);
  } else if (isClassic) {
    // Small curved aeroscreen over the scuttle + headrest fairing hint.
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.42;
      const seg = box(group, 0.30, 0.20, 0.006, M.glass,
        driverX + Math.sin(a) * 0.62, 1.04, -0.72 - Math.cos(a) * 0.10 + 0.10, -0.32, a, 0);
      seg.receiveShadow = false;
    }
    box(group, 0.34, 0.30, 0.50, M.body, driverX, 0.98, 0.88, 0.18, 0, 0);
  } else {
    const caged = isGT3 || isDrift;
    const pillarMat = caged ? M.cage : M.headliner;
    const pr = isGT3 ? 0.021 : caged ? 0.026 : 0.032; // GT3 cage tube 42mm dia, was 52
    for (const s of [-1, 1]) {
      bar(group, s * 0.74, 0.94, -1.00, s * 0.64, 1.44, -0.30, pr, pillarMat, 12); // A-pillar
      bar(group, s * 0.64, 1.44, -0.30, s * 0.64, 1.44, 0.85, pr, pillarMat, 12);  // roof rail
      bar(group, s * 0.71, 0.82, 0.80, s * 0.64, 1.44, 0.85, pr, pillarMat, 12);   // B-pillar
      if (caged) {
        bar(group, s * 0.74, 0.94, -1.00, s * 0.70, 1.20, -0.62, isGT3 ? 0.016 : 0.020, M.cage, 10);
        bar(group, s * 0.73, 0.84, -0.62, s * 0.73, 0.84, 0.62, 0.022, M.cage, 10); // door bar
        bar(group, s * 0.73, 0.62, -0.62, s * 0.73, 0.84, 0.62, 0.020, M.cage, 10);
        bar(group, s * 0.64, 1.44, 0.85, s * 0.70, 0.62, 1.00, 0.020, M.cage, 10);  // rear stay
        // Helmet-height padding on the A-pillar / roof rail (driver side).
        if (s < 0) {
          bar(group, s * 0.665, 1.32, -0.44, s * 0.64, 1.44, -0.10, isGT3 ? 0.028 : 0.040, M.cagePad, 10);
          bar(group, s * 0.64, 1.44, -0.10, s * 0.64, 1.44, 0.45, isGT3 ? 0.028 : 0.040, M.cagePad, 10);
        }
      }
    }
    bar(group, -0.64, 1.44, -0.30, 0.64, 1.44, -0.30, pr, pillarMat, 12);  // header
    bar(group, -0.64, 1.44, 0.85, 0.64, 1.44, 0.85, pr, pillarMat, 12);    // rear header
    if (caged) {
      bar(group, -0.74, 1.03, -0.99, 0.74, 1.03, -0.99, isGT3 ? 0.019 : 0.023, M.cage, 12); // dash bar
      bar(group, -0.64, 1.44, 0.30, 0.64, 1.44, 0.30, 0.020, M.cage, 10);   // roof bar
      bar(group, -0.64, 1.44, 0.85, 0.64, 1.44, 0.30, 0.017, M.cage, 10);   // roof diagonal
      bar(group, -0.64, 1.44, 0.85, 0.64, 1.10, 0.88, 0.018, M.cage, 10);   // harness bar diag
      if (isGT3) { // driver window net: alpha-grid canvas plane
        const netTex = makeTexture(128, 128, (ctx, w, h) => {
          ctx.clearRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(20,22,26,0.95)'; ctx.lineWidth = 7;
          for (let i = 0; i <= 4; i++) {
            ctx.beginPath(); ctx.moveTo(i * 32, 0); ctx.lineTo(i * 32, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * 32); ctx.lineTo(w, i * 32); ctx.stroke();
          }
        }, 3, 2);
        if (netTex) {
          const net = new THREE.Mesh(
            cached('plane0.85,0.42', () => new THREE.PlaneGeometry(0.85, 0.42)),
            new THREE.MeshStandardMaterial({
              map: netTex, transparent: true, alphaTest: 0.25,
              side: THREE.DoubleSide, roughness: 0.9,
            }));
          place(net, group, -0.735, 1.16, 0.05, 0, Math.PI / 2, 0);
          net.receiveShadow = false;
        }
      }
    } else {
      box(group, 1.30, 0.025, 1.20, M.headliner, 0, 1.455, 0.28); // roof lining
      // Sun visors tucked up against the header, clear of the view.
      for (const s of [-1, 1]) {
        box(group, 0.44, 0.018, 0.17, M.headliner, s * 0.35, 1.40, -0.24, 0.55, 0, 0);
      }
      box(group, 0.16, 0.05, 0.04, M.plastic, 0, 1.415, -0.30);           // overhead console
    }
  }

  // ================================================ exterior bonnet / nose
  // Visible straight out the windshield when glbRoot hides in cockpit view.
  // Tagged isExteriorBonnet so it keeps normal depth testing & renderOrder.
  const exterior = new THREE.Group();
  exterior.name = 'cockpitExterior';
  group.add(exterior);

  if (isFormula) {
    // Sleek tapered Formula nose cone connected directly to the cowl / halo base.
    box(exterior, 0.56, 0.14, 0.50, M.body, 0, 0.765, -1.32, -0.09, 0, 0);
    box(exterior, 0.40, 0.12, 0.56, M.body, 0, 0.705, -1.78, -0.13, 0, 0);
    box(exterior, 0.28, 0.10, 0.54, M.body, 0, 0.625, -2.26, -0.16, 0, 0);
    cyl(exterior, 0.055, 0.115, 0.36, M.body, 0, 0.565, -2.62, -Math.PI / 2 + 0.14, 0, 0, 16);
    // Centre accent stripe & vanity panel along the nose crest.
    box(exterior, 0.10, 0.015, 1.48, M.accent, 0, 0.755, -1.86, -0.13, 0, 0);
    box(exterior, 0.22, 0.016, 0.44, M.carbon, 0, 0.822, -1.28, -0.09, 0, 0);
    // Pitot tube / aerial mast ahead of the halo base.
    bar(exterior, 0, 0.80, -1.46, 0, 0.90, -1.46, 0.004, M.chrome, 6);
    bar(exterior, 0, 0.895, -1.46, 0, 0.895, -1.52, 0.003, M.chrome, 6);
    for (const s of [-1, 1]) {
      // Twin nose camera pods.
      box(exterior, 0.09, 0.024, 0.14, M.carbon, s * 0.19, 0.65, -2.06, -0.14, 0, 0);
      // Exposed front double-wishbone suspension arms + pushrod + track rod.
      bar(exterior, s * 0.20, 0.70, -1.52, s * 0.62, 0.61, -1.78, 0.013, M.carbon, 8);
      bar(exterior, s * 0.24, 0.71, -1.36, s * 0.62, 0.61, -1.78, 0.013, M.carbon, 8);
      bar(exterior, s * 0.18, 0.53, -1.62, s * 0.62, 0.45, -1.80, 0.013, M.carbon, 8);
      bar(exterior, s * 0.24, 0.54, -1.38, s * 0.62, 0.45, -1.80, 0.013, M.carbon, 8);
      bar(exterior, s * 0.59, 0.49, -1.79, s * 0.22, 0.73, -1.68, 0.011, M.steelDark, 8);
      bar(exterior, s * 0.22, 0.62, -1.72, s * 0.62, 0.54, -1.82, 0.009, M.alu, 8);
      // Inner brake duct / carbon wheel brow deflector.
      box(exterior, 0.03, 0.14, 0.34, M.carbon, s * 0.60, 0.60, -1.78, -0.12, s * 0.06, 0);
      // Front tyre-top shoulder (curved sidewall torus bevels over rubber cylinder).
      cyl(exterior, 0.34, 0.34, 0.34, M.tyre, s * 0.80, 0.34, -1.80, 0, 0, Math.PI / 2, 28);
      for (const sideOff of [-0.155, 0.155]) {
        const bevel = new THREE.Mesh(
          cached('tyreBev0.315,0.032', () => new THREE.TorusGeometry(0.315, 0.032, 10, 28)),
          M.tyre);
        place(bevel, exterior, s * 0.80 + sideOff, 0.34, -1.80, 0, Math.PI / 2, 0);
      }
      // Subtle compound stripe around inner tyre shoulder visible from cockpit.
      const stripe = new THREE.Mesh(
        cached('tyreStripe0.341,0.008', () => new THREE.TorusGeometry(0.341, 0.008, 6, 28)),
        M.accent);
      place(stripe, exterior, s * 0.80 - s * 0.11, 0.34, -1.80, 0, Math.PI / 2, 0);
      // Front wing endplate tips peeking low ahead as width markers.
      box(exterior, 0.025, 0.22, 0.42, M.carbon, s * 0.89, 0.32, -2.56, 0, 0, 0);
      box(exterior, 0.24, 0.02, 0.28, M.body, s * 0.77, 0.35, -2.56, -0.18, 0, 0);
    }
  } else if (isClassic) {
    // Classic rounded long bonnet + raised round fender humps + chrome rib & straps.
    box(exterior, 1.54, 0.07, 0.22, M.trim, 0, 0.99, -1.06, -0.04, 0, 0);
    box(exterior, 1.24, 0.08, 1.26, M.body, 0, 0.975, -1.68, -0.055, 0, 0);
    ball(exterior, 0.62, M.body, 0, 0.935, -1.66, 0.96, 0.16, 1.08);
    // Chrome centre bonnet rib + subtle dark nose drop.
    box(exterior, 0.032, 0.018, 1.20, M.chrome, 0, 1.032, -1.66, -0.055, 0, 0);
    box(exterior, 1.58, 0.42, 0.12, M.body, 0, 0.73, -2.26);
    for (const s of [-1, 1]) {
      // Sculpted rounded fender humps for classic corner apex visibility.
      ball(exterior, 0.24, M.body, s * 0.69, 0.985, -1.68, 0.95, 0.34, 2.55);
      cyl(exterior, 0.016, 0.016, 0.045, M.chrome, s * 0.69, 1.05, -2.08, Math.PI / 2, 0, 0, 10);
      // Classic leather/chrome bonnet strap.
      box(exterior, 0.036, 0.014, 0.42, M.seat, s * 0.44, 1.005, -1.96, -0.055, 0, 0);
      box(exterior, 0.048, 0.018, 0.035, M.chrome, s * 0.44, 1.015, -1.86, -0.055, 0, 0);
      // Inner fender skirt closing the side gap below eye level.
      box(exterior, 0.12, 0.46, 1.18, M.body, s * 0.77, 0.74, -1.64);
    }
  } else {
    // Sculpted car-coloured bonnet + flared fender shoulders (road, gt3, drift).
    const hoodY = isGT3 ? 0.96 : isDrift ? 0.985 : 0.975;
    const hoodTilt = isGT3 ? -0.062 : isDrift ? -0.038 : -0.052;
    const hoodW = isGT3 ? 1.40 : isDrift ? 1.36 : 1.34;
    const hoodLen = isGT3 ? 1.26 : 1.20;
    const hoodZ = isGT3 ? -1.68 : -1.64;
    const fenderX = isGT3 ? 0.785 : isDrift ? 0.76 : 0.75;
    // Windshield cowl sealing dash top to hood leading edge.
    box(exterior, 1.58, 0.08, 0.24, M.trim, 0, hoodY + 0.01, -1.08, -0.05, 0, 0);
    // Main clearcoat body-colour bonnet.
    box(exterior, hoodW, 0.07, hoodLen, M.body, 0, hoodY, hoodZ, hoodTilt, 0, 0);
    // Front nose fascia & inner side aprons so no void peeks under the fenders.
    box(exterior, 1.58, 0.44, 0.12, M.body, 0, hoodY - 0.24, hoodZ - hoodLen / 2 + 0.03);
    for (const s of [-1, 1]) {
      // Sculpted front fender shoulder curving over the wheel arch.
      box(exterior, 0.22, 0.10, hoodLen - 0.04, M.body, s * fenderX, hoodY + 0.025, hoodZ + 0.02, hoodTilt, -s * 0.03, -s * 0.08);
      ball(exterior, 0.17, M.body, s * fenderX, hoodY + 0.035, hoodZ + 0.04, 0.85, 0.34, 3.05);
      box(exterior, 0.10, 0.44, hoodLen - 0.04, M.body, s * (fenderX + 0.04), hoodY - 0.22, hoodZ + 0.02);
      // Subtle sculpted crease line framing the bonnet centre.
      box(exterior, 0.022, 0.014, hoodLen - 0.18, M.body, s * (isGT3 ? 0.36 : 0.31), hoodY + 0.041, hoodZ + 0.02, hoodTilt, 0, 0);
    }
    if (isGT3) {
      // GT3 recessed carbon bonnet aero extractor + louvers + hood pins.
      box(exterior, 0.56, 0.022, 0.44, M.dialDark, 0, hoodY + 0.036, hoodZ + 0.05, hoodTilt, 0, 0);
      for (let i = 0; i < 4; i++) {
        box(exterior, 0.52, 0.012, 0.045, M.carbon, 0, hoodY + 0.046 - i * 0.006, hoodZ - 0.10 + i * 0.095, hoodTilt - 0.22, 0, 0);
      }
      box(exterior, 0.60, 0.010, 0.022, M.accent, 0, hoodY + 0.033, hoodZ - 0.175, hoodTilt, 0, 0);
      for (const s of [-1, 1]) {
        cyl(exterior, 0.020, 0.020, 0.014, M.chrome, s * 0.46, hoodY + 0.020, hoodZ - 0.40, hoodTilt, 0, 0, 12);
        // Fender crown carbon aero louvres.
        for (let i = 0; i < 3; i++) {
          box(exterior, 0.12, 0.012, 0.035, M.carbon, s * fenderX, hoodY + 0.075 - i * 0.005, hoodZ - 0.12 + i * 0.08, hoodTilt - 0.2, 0, -s * 0.08);
        }
      }
      // Single centre motorsport wiper arm parked at the cowl.
      bar(exterior, 0.02, hoodY + 0.055, -1.11, -0.06, hoodY + 0.09, -1.18, 0.008, M.dialDark, 6);
    } else if (isDrift) {
      // Drift raised power-bulge + twin vents + pins + nose lip stripe.
      box(exterior, 0.50, 0.028, 0.86, M.body, 0, hoodY + 0.042, hoodZ + 0.08, hoodTilt, 0, 0);
      box(exterior, 1.32, 0.012, 0.04, M.accent, 0, hoodY + 0.018, hoodZ - hoodLen / 2 + 0.06, hoodTilt, 0, 0);
      for (const s of [-1, 1]) {
        box(exterior, 0.20, 0.018, 0.28, M.carbon, s * 0.42, hoodY + 0.038, hoodZ + 0.04, hoodTilt, 0, 0);
        cyl(exterior, 0.019, 0.019, 0.014, M.chrome, s * 0.46, hoodY + 0.025, hoodZ - 0.38, hoodTilt, 0, 0, 12);
        bar(exterior, s * 0.22 - 0.12, hoodY + 0.052, -1.10, s * 0.22 + 0.24, hoodY + 0.058, -1.14, 0.007, M.dialDark, 6);
      }
    } else {
      // Road subtle power dome + washer jets + resting twin wipers.
      ball(exterior, 0.36, M.body, 0, hoodY + 0.022, hoodZ + 0.08, 1.0, 0.09, 1.35);
      for (const s of [-1, 1]) {
        box(exterior, 0.024, 0.014, 0.028, M.dialDark, s * 0.24, hoodY + 0.044, -1.32, hoodTilt, 0, 0);
        bar(exterior, s * 0.22 - 0.14, hoodY + 0.052, -1.10, s * 0.22 + 0.24, hoodY + 0.058, -1.14, 0.007, M.dialDark, 6);
      }
    }
  }
  exterior.traverse((o) => {
    if (o.isMesh) {
      o.userData.isExteriorBonnet = true;
      o.castShadow = false;
      o.receiveShadow = true;
    }
  });

  // ================================================================= mirrors
  function sideMirror(s) {
    // Formula (recon 4,42,8,7 / 88,42,8,7): iter7 centres ~18/82% x, low.
    // Out to x±0.82, forward z-0.72, up y1.08 on cockpit-edge stalks ->
    // centres ~15/85% (physical limit; 8/92 needs x>1.0 m at this eye).
    const mx = isFormula ? s * 0.82 : isClassic ? s * 0.72 : s * 0.87;
    const my = isFormula ? 1.08 : isClassic ? 1.00 : 1.04;
    const mz = isFormula ? -0.72 : isClassic ? -0.78 : -0.68;
    if (isFormula) {
      bar(group, s * 0.60, 0.99, -0.66, mx - s * 0.06, my - 0.02, mz,
        0.009, M.trim, 8);
    } else {
      bar(group, (isFormula || isClassic) ? s * 0.55 : s * 0.78, my - 0.05, mz + 0.02,
        mx, my, mz, 0.013, isClassic ? M.chrome : M.trim, 8);
    }
    if (isClassic) { // bullet mirror: round chrome shell + convex glass
      const shell = cyl(group, 0.058, 0.045, 0.055, M.chrome, mx, my, mz, Math.PI / 2, 0, 0, 18);
      shell.name = s < 0 ? 'mirrorL' : 'mirrorR';
      ball(group, 0.052, M.mirror, mx, my, mz + 0.022, 1, 1, 0.35);
      return;
    }
    const mh = isFormula ? 0.085 : isRoad ? 0.125 : 0.115;
    const mw2 = isFormula ? 0.16 : isRoad ? 0.22 : 0.20;
    if (isFormula) {
      // Width along x, glass facing the driver. (Shared code below authors
      // housing/glass depth-long in z, so formula mirrors read edge-on and
      // near-invisible in iter7; left as-is for road/GT3/drift owners.)
      const housing = box(group, mw2, mh, 0.05, M.body, mx, my, mz, 0, -s * 0.15, 0);
      housing.name = s < 0 ? 'mirrorL' : 'mirrorR';
      box(group, mw2 * 0.98, mh * 0.32, 0.052, M.accent,
        mx, my + mh * 0.34, mz, 0, -s * 0.15, 0); // cap stripe
      const glass = new THREE.Mesh(boxGeo(mw2 - 0.025, mh - 0.02, 0.01), M.mirror);
      place(glass, group, mx, my, mz + 0.028, 0, -s * 0.15, 0);
      return;
    }
    const housing = box(group, 0.055, mh, mw2, M.body, mx, my, mz, 0, -s * 0.18, 0);
    housing.name = s < 0 ? 'mirrorL' : 'mirrorR';
    box(group, 0.058, mh * 0.45, mw2 * 0.98, M.accent, mx, my + mh * 0.30, mz, 0, -s * 0.18, 0); // cap stripe
    const glass = new THREE.Mesh(boxGeo(0.012, mh - 0.02, mw2 - 0.025), M.mirror);
    place(glass, group, mx - s * 0.012, my, mz + 0.045, 0, -s * 0.42, 0);
  }
  sideMirror(-1);
  sideMirror(1);
  if (enclosed) {
    // GT3 centre mirror recon 41,4,18,7: was 0.36 wide at y1.315/z-0.375
    // (~22x9%screen, centre x~71 from LHD eye, oversized top-right iter7).
    const mw = isGT3 ? 0.30 : 0.27;
    const cmx = isGT3 ? -0.10 : 0, cmy = isGT3 ? 1.38 : 1.315;
    const cmz = isGT3 ? -0.48 : -0.375, cmh = isGT3 ? 0.070 : 0.085;
    bar(group, cmx, 1.44, -0.30, cmx, cmy + (isGT3 ? 0.04 : 0.03), cmz + (isGT3 ? 0.02 : 0.015), 0.011, M.trim, 8);
    box(group, mw, cmh, 0.025, M.trim, cmx, cmy, cmz, -0.08, 0, 0);
    box(group, mw - 0.025, cmh - 0.020, 0.008, M.mirror, cmx, cmy, cmz + 0.015, -0.08, 0, 0);
  }

  // ============================================================ steering wheel
  // Column + shroud + stalks (static), then a tilted mount whose child is
  // the returned spin group: steeringWheel.rotation.z steers the rim.
  // Column/shroud reach the mount (GT3 mount sits closer, z-0.46).
  bar(group, driverX, wheelY - 0.08, -0.88, driverX, wheelY - 0.005, isGT3 ? -0.50 : -0.58, 0.032, M.trim, 12);
  box(group, 0.13, 0.11, 0.24, M.plastic, driverX, wheelY - 0.045, isGT3 ? -0.64 : -0.72, -0.22, 0, 0);
  if (isRoad || isDrift) {
    bar(group, -0.41, wheelY - 0.03, -0.66, -0.53, wheelY, -0.63, 0.009, M.trim, 8); // indicator stalk
    ball(group, 0.016, M.trim, -0.545, wheelY + 0.002, -0.628);
    bar(group, -0.31, wheelY - 0.03, -0.66, -0.20, wheelY - 0.05, -0.63, 0.009, M.trim, 8); // wiper stalk
    ball(group, 0.016, M.trim, -0.19, wheelY - 0.052, -0.628);
  }

  const wheelMount = new THREE.Group();
  wheelMount.name = 'steeringWheelMount';
  wheelMount.position.set(driverX, wheelY, isGT3 ? -0.46 : -0.55);
  wheelMount.rotation.x = isFormula || isGT3 ? 0.38 : 0.30;   // top toward driver
  group.add(wheelMount);

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'steeringWheel';
  wheelMount.add(steeringWheel);
  // Formula cars carry their LCD and shift LEDs on the wheel. They live in a
  // dedicated sub-group so hiding the virtual wheel can park the electronics
  // on the static mount and keep the display/LEDs visible.
  const wheelElectronics = isFormula ? new THREE.Group() : null;
  if (wheelElectronics) {
    wheelElectronics.name = 'steeringWheelElectronics';
    wheelElectronics.userData = { part: 'steeringWheelElectronics' };
    steeringWheel.add(wheelElectronics);
  }

  const wheelR = isClassic ? 0.205 : isGT3 ? 0.20 : isFormula ? 0.175 : 0.19; // GT3 yoke recon 30,58,40,38: was ~20% wide
  const tube = isClassic ? 0.0145 : 0.021;
  if (isGT3 || isFormula) {
    // Rectangular yoke / butterfly: suede grip arcs at 9/3 joined by flat
    // top and bottom bars (no round rim) — the AC race-wheel silhouette.
    const arc = 1.95;
    for (const sgn of [-1, 1]) {
      const grip = new THREE.Mesh(
        cached('grip' + wheelR + ',' + tube,
          () => new THREE.TorusGeometry(wheelR, tube + 0.004, 10, 24, arc)),
        M.wheelRim);
      place(grip, steeringWheel, 0, 0, 0, 0, 0,
        sgn > 0 ? -arc / 2 : Math.PI - arc / 2);
      grip.scale.set(1, isGT3 ? 0.82 : 0.88, 1);
      ball(steeringWheel, 0.034, M.wheelRim, sgn * wheelR * 0.98, 0.02, 0, 0.75, 1.6, 0.9);
    }
    const ex = wheelR * Math.cos(arc / 2);
    const ey = wheelR * Math.sin(arc / 2) * (isGT3 ? 0.82 : 0.88);
    box(steeringWheel, ex * 2 + 0.03, 0.034, 0.036, M.carbon, 0, ey, 0);   // flat top
    box(steeringWheel, ex * 2 + 0.03, 0.034, 0.036, M.carbon, 0, -ey, 0);  // flat bottom
    box(steeringWheel, 0.030, 0.038, 0.042, M.accent, 0, ey, 0);           // centre stripe
  } else {
    const rim = new THREE.Mesh(
      cached('torus' + wheelR + ',' + tube,
        () => new THREE.TorusGeometry(wheelR, tube, 10, 36)),
      M.wheelRim);
    place(rim, steeringWheel, 0, 0, 0);
  }

  function spoke(angle, len, width, mat, z) {
    const m = box(steeringWheel, len, width, 0.016, mat,
      Math.cos(angle) * len / 2, Math.sin(angle) * len / 2, z || 0, 0, 0, angle);
    return m;
  }
  if (isClassic) {
    spoke(0, wheelR, 0.030, M.chrome);
    spoke(Math.PI, wheelR, 0.030, M.chrome);
    spoke(-Math.PI / 2, wheelR, 0.030, M.chrome);
    cyl(steeringWheel, 0.045, 0.045, 0.05, M.chrome, 0, 0, 0.01, Math.PI / 2, 0, 0, 18);
    cyl(steeringWheel, 0.026, 0.026, 0.02, M.wood, 0, 0, 0.04, Math.PI / 2, 0, 0, 14);
  } else if (isGT3 || isFormula) {
    // Carbon button plate with printed functional labels (original layout),
    // colour-coded buttons, 12-position rotaries along the bottom edge.
    const plateW = isFormula ? 0.27 : 0.29;
    const plateH = isFormula ? 0.17 : 0.17;
    box(steeringWheel, plateW, plateH, 0.032, M.carbon, 0, 0, 0.010);
    const controls = isFormula ? [
      // x±0.118 (was 0.112): clears the wider in-wheel LCD bezel.
      [-0.118, 0.052, 'DRS', M.btnYellow], [-0.118, 0.0, 'RADIO', M.btnBlue],
      [-0.118, -0.052, 'PIT', M.btnRed], [0.118, 0.052, 'NEUT', M.btnGreen],
      [0.118, 0.0, 'DRINK', M.btnWhite], [0.118, -0.052, 'FLASH', M.btnBlue],
    ] : [
      [-0.115, 0.052, 'NEUT', M.btnGreen], [-0.115, 0.0, 'RADIO', M.btnBlue],
      [-0.115, -0.052, 'WIPER', M.btnWhite], [0.115, 0.052, 'START', M.btnRed],
      [0.115, 0.0, 'PIT', M.btnYellow], [0.115, -0.052, 'FLASH', M.btnBlue],
      [-0.052, 0.056, 'DRINK', M.btnWhite], [0.052, 0.056, 'PAGE', M.btnWhite],
      [-0.052, 0.0, 'TC+', M.btnBlack], [0.052, 0.0, 'ABS+', M.btnBlack],
    ];
    const rotaries = isFormula
      ? [[-0.082, 'STRAT'], [-0.028, 'DIFF'], [0.028, 'BBAL'], [0.082, 'HPP']]
      : [[-0.095, 'TC'], [-0.032, 'ABS'], [0.032, 'BB'], [0.095, 'MAP']];
    const plateTex = makeTexture(512, 320, (ctx, w, h) => {
      ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 3;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#e8e4d8'; ctx.textAlign = 'center';
      ctx.font = '700 19px Arial, sans-serif';
      const px = (x) => (x / plateW + 0.5) * w;
      const py = (y) => (0.5 - y / plateH) * h;
      for (const c of controls) ctx.fillText(c[2], px(c[0]), py(c[1]) - 26);
      ctx.font = '700 17px Arial, sans-serif'; ctx.fillStyle = '#8a949c';
      for (const r of rotaries) ctx.fillText(r[1], px(r[0]), py(-plateH / 2 + 0.018) + 27);
    }, 1, 1);
    if (plateTex) {
      const face = new THREE.Mesh(
        cached('plane' + plateW + ',' + plateH,
          () => new THREE.PlaneGeometry(plateW, plateH)),
        new THREE.MeshBasicMaterial({ map: plateTex }));
      place(face, steeringWheel, 0, 0, 0.027);
      face.receiveShadow = false;
    }
    for (const c of controls) {
      cyl(steeringWheel, 0.0125, 0.0125, 0.016, c[3], c[0], c[1], 0.034, Math.PI / 2, 0, 0, 12);
    }
    const ringMats = [M.btnRed, M.btnBlue, M.btnYellow, M.btnGreen];
    rotaries.forEach((r, i) => {
      cyl(steeringWheel, 0.019, 0.019, 0.020, ringMats[i], r[0], -plateH / 2 + 0.018, 0.030, Math.PI / 2, 0, 0, 16);
      cyl(steeringWheel, 0.014, 0.014, 0.026, M.dialDark, r[0], -plateH / 2 + 0.018, 0.034, Math.PI / 2, 0, 0, 14);
      box(steeringWheel, 0.004, 0.013, 0.004, M.btnWhite,
        r[0] + Math.sin(i * 1.7) * 0.008, -plateH / 2 + 0.018 + Math.cos(i * 1.7) * 0.008, 0.049,
        0, 0, -i * 1.7);
    });
    if (isFormula) { // thumb wheels inside the grips
      for (const sgn of [-1, 1]) {
        cyl(steeringWheel, 0.016, 0.016, 0.012, M.alu,
          sgn * (plateW / 2 + 0.012), 0.045, 0.02, 0, 0, Math.PI / 2, 14);
      }
    }
    // Paddles behind: shift pair (+ clutch pair on formula).
    for (const sgn of [-1, 1]) {
      box(steeringWheel, 0.040, 0.120, 0.012, M.carbon,
        sgn * (wheelR - 0.012), 0.035, -0.052, 0, 0, -sgn * 0.16);
      box(steeringWheel, 0.075, 0.026, 0.032, M.carbon, sgn * 0.10, 0.025, -0.038);
      if (isFormula) {
        box(steeringWheel, 0.036, 0.085, 0.010, M.steelDark,
          sgn * (wheelR - 0.030), -0.075, -0.052, 0, 0, -sgn * 0.22);
      }
    }
    cyl(steeringWheel, 0.030, 0.030, 0.022, M.alu, 0, -0.01, -0.02, Math.PI / 2, 0, 0, 16); // QR hub
  } else {
    spoke(0, wheelR, 0.055, M.trim, -0.008);
    spoke(Math.PI, wheelR, 0.055, M.trim, -0.008);
    spoke(-Math.PI / 2, wheelR, 0.05, M.trim, -0.008);
    box(steeringWheel, 0.175, 0.155, 0.075, M.trim, 0, 0, 0.015);       // airbag hub
    cyl(steeringWheel, 0.028, 0.028, 0.012, M.accent, 0, 0.01, 0.058, Math.PI / 2, 0, 0, 16);
    if (isDrift) box(steeringWheel, 0.032, 0.05, 0.05, M.btnYellow, 0, wheelR, 0);
    if (isRoad) { // spoke media/cruise buttons
      for (const sgn of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          cyl(steeringWheel, 0.009, 0.009, 0.010, M.plasticLight,
            sgn * (0.105 + i * 0.028), 0.012 - i * 0.004, 0.012, Math.PI / 2, 0, 0, 10);
        }
      }
    }
    for (const s of [-1, 1]) {                                           // paddle hints
      box(steeringWheel, 0.032, 0.09, 0.01, M.plasticLight,
        s * (wheelR - 0.02), 0.025, -0.045, 0, 0, -s * 0.18);
    }
  }
  cyl(steeringWheel, 0.035, 0.035, 0.07, M.steelDark, 0, 0, -0.045, Math.PI / 2, 0, 0, 14);

  // =================================================== driver arms & gloves
  // Sculpted racing gloves + wrist cuffs + tapered forearm sleeves gripping
  // the steering wheel rim at 9-and-3 and tracking steering rotation smoothly.
  const arms = new THREE.Group();
  arms.name = 'driverArms';
  group.add(arms);

  const armRigs = [];
  const wheelZ = wheelMount.position.z;
  const wheelTilt = wheelMount.rotation.x;
  const cosTilt = Math.cos(wheelTilt);
  const sinTilt = Math.sin(wheelTilt);
  const gripR = isGT3 ? wheelR * 0.96 : isFormula ? wheelR * 0.95 : wheelR * 0.98;
  const handLocal = new THREE.Vector3();
  const wristLocal = new THREE.Vector3();
  const armDir = new THREE.Vector3();

  for (const sgn of [-1, 1]) {
    const elbowAnchor = new THREE.Vector3(
      driverX + sgn * (isFormula ? 0.23 : 0.29),
      wheelY - (isFormula ? 0.12 : 0.17),
      wheelZ + (isFormula ? 0.50 : 0.54),
    );
    const hand = new THREE.Group();
    hand.name = sgn < 0 ? 'driverHandL' : 'driverHandR';
    arms.add(hand);

    // Outer palm wrapping around the rim grip shoulder.
    ball(hand, 0.044, M.glove, sgn * 0.012, -0.004, 0.014, 0.90, 1.15, 0.85);
    // Reinforced knuckle armor / vintage stitched pad across the back of the hand.
    box(hand, 0.030, 0.068, 0.022, M.glovePad, sgn * 0.022, 0.004, 0.036, 0.08, -sgn * 0.35, 0);
    // Team accent racing stripe on glove back.
    box(hand, 0.012, 0.064, 0.008, M.accent, sgn * 0.028, 0.004, 0.044, 0.08, -sgn * 0.35, 0);
    // Four curled fingers wrapping over the back side of the rim.
    for (let f = 0; f < 4; f++) {
      const fy = 0.030 - f * 0.020;
      box(hand, 0.036, 0.016, 0.026, M.glove, -sgn * 0.006, fy, 0.008, 0.08, sgn * 0.18, 0);
      ball(hand, 0.011, M.glove, -sgn * 0.020, fy, -0.014, 1.0, 0.9, 1.25);
    }
    // Opposed thumb gripping the front/inboard rim pocket.
    box(hand, 0.030, 0.018, 0.022, M.glove, -sgn * 0.022, 0.036, 0.028, -0.22, -sgn * 0.45, -sgn * 0.35);
    ball(hand, 0.011, M.glove, -sgn * 0.035, 0.038, 0.022, 1.1, 0.88, 0.92);
    // Gauntlet cuff + velcro strap encircling the wrist.
    cyl(hand, 0.037, 0.041, 0.070, M.glove, sgn * 0.026, -0.030, 0.074, Math.PI / 2 - 0.18, 0, -sgn * 0.16, 12);
    cyl(hand, 0.040, 0.040, 0.014, M.accent, sgn * 0.026, -0.026, 0.068, Math.PI / 2 - 0.18, 0, -sgn * 0.16, 12);

    // Tapered forearm sleeve connecting elbow anchor dynamically to the wrist.
    const sleeve = new THREE.Mesh(cylGeo(0.038, 0.052, 1.0, 12), M.suitSleeve);
    sleeve.name = sgn < 0 ? 'driverForearmL' : 'driverForearmR';
    sleeve.castShadow = false;
    sleeve.receiveShadow = true;
    arms.add(sleeve);

    // Accent racing stripe along outer forearm sleeve.
    const sleeveStripe = new THREE.Mesh(boxGeo(0.010, 0.92, 0.016), M.accent);
    sleeveStripe.position.set(sgn * 0.041, 0, 0);
    sleeveStripe.castShadow = false;
    sleeveStripe.receiveShadow = false;
    sleeve.add(sleeveStripe);

    armRigs.push({ sgn, hand, sleeve, elbowAnchor });
  }

  arms.traverse((o) => {
    if (o.isMesh) {
      o.userData.isArm = true;
      o.userData.isGlove = !!(o.parent && o.parent.name && o.parent.name.startsWith('driverHand'));
      o.castShadow = false;
      o.receiveShadow = true;
    }
  });

  function updateArms(angleRad) {
    // Clamp grip orbit so forearms cross naturally without clipping inside the hub.
    const a = Math.max(-1.65, Math.min(1.65, num(angleRad, 0)));
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let i = 0; i < armRigs.length; i++) {
      const rig = armRigs[i];
      const sgn = rig.sgn;
      const lx = sgn * gripR * ca;
      const ly = sgn * gripR * sa;
      const lz = 0.010;
      handLocal.set(
        driverX + lx,
        wheelY + ly * cosTilt - lz * sinTilt,
        wheelZ + ly * sinTilt + lz * cosTilt,
      );
      rig.hand.position.copy(handLocal);
      rig.hand.rotation.order = 'XYZ';
      rig.hand.rotation.set(wheelTilt, 0, a);

      // Wrist cuff anchor slightly behind/below the palm center toward the elbow.
      const wx = lx + sgn * 0.024 * ca + 0.030 * sa;
      const wy = ly + sgn * 0.024 * sa - 0.030 * ca;
      const wz = lz + 0.088;
      wristLocal.set(
        driverX + wx,
        wheelY + wy * cosTilt - wz * sinTilt,
        wheelZ + wy * sinTilt + wz * cosTilt,
      );
      armDir.copy(wristLocal).sub(rig.elbowAnchor);
      const len = Math.max(0.18, armDir.length());
      rig.sleeve.position.copy(rig.elbowAnchor).addScaledVector(armDir, 0.5);
      rig.sleeve.scale.set(1, len, 1);
      rig.sleeve.quaternion.setFromUnitVectors(UP, armDir.normalize());
    }
  }
  updateArms(0);

  // ============================================================ digital display
  // Formula LCD is parented to the wheel (rotates with it, as in AC);
  // every other class has a dash-mounted screen.
  const dispGroup = new THREE.Group();
  dispGroup.name = 'displayGroup';
  if (isFormula) {
    dispGroup.position.set(disp.x, disp.y, disp.z);
    wheelElectronics.add(dispGroup);
  } else {
    dispGroup.position.set(disp.x, disp.y, disp.z);
    dispGroup.rotation.x = -0.16;                   // face tipped up to the eye
    group.add(dispGroup);
  }
  box(dispGroup, disp.w + 0.035, disp.h + 0.035, 0.028, M.dialDark, 0, 0, -0.010);

  // 2x backing store, drawn in 512-wide logical units (drawDisplay
  // scales the ctx): text stays crisp at glancing angles / close eye.
  const CANVAS_W = 1024;
  const CANVAS_H = Math.max(280, Math.min(1024, Math.round(1024 * disp.h / disp.w)));
  const made = makeCanvas(CANVAS_W, CANVAS_H);
  let displayTexture = null;
  let displayMat;
  if (made) {
    displayTexture = new THREE.CanvasTexture(made.canvas);
    if (THREE.SRGBColorSpace) displayTexture.colorSpace = THREE.SRGBColorSpace;
    displayTexture.anisotropy = 8;
    displayMat = new THREE.MeshBasicMaterial({ map: displayTexture, toneMapped: false });
  } else {
    displayMat = M.screenOff;
  }
  const display = new THREE.Mesh(
    cached('plane' + disp.w + ',' + disp.h,
      () => new THREE.PlaneGeometry(disp.w, disp.h)),
    displayMat);
  display.name = 'display';
  place(display, dispGroup, 0, 0, 0.006);
  display.receiveShadow = false;

  // Shift LEDs per class (recon §2/§5): GT3 12 G>Y>R above TFT, formula
  // 15 = 5G+5R+5B across the wheel top, drift/classic single red lamp,
  // road none. Stage boundaries 82/92/98% of shift RPM, 8 Hz flash at
  // the limiter (see update()).
  const ledSpec = isGT3
    ? { n: 12, colors: [0x22e06c, 0x22e06c, 0x22e06c, 0x22e06c, 0x22e06c,
        0xffb000, 0xffb000, 0xffb000, 0xffb000, 0xff2a2a, 0xff2a2a, 0xff2a2a] }
    : isFormula
      ? { n: 15, colors: [...Array(5).fill(0x22e06c), ...Array(5).fill(0xff2a2a),
          ...Array(5).fill(0x2a7fff)] }
      : (isDrift || isClassic) ? { n: 1, colors: [0xff2a2a] }
      : { n: 0, colors: [] };
  const leds = [];
  if (ledSpec.n > 1) {
    const parent = isFormula ? wheelElectronics : dispGroup;
    const ly = isFormula ? 0.128 : disp.h / 2 + 0.034;
    const lz = isFormula ? 0.024 : 0.002;
    const span = isFormula ? 0.19 : 0.36; // GT3 12 LEDs across TFT top edge (recon S3)
    if (!isFormula) box(dispGroup, span + 0.04, 0.026, 0.018, M.dialDark, 0, ly, -0.006);
    for (let i = 0; i < ledSpec.n; i++) {
      const lm = std({
        color: 0x14161a, roughness: 0.35,
        emissive: ledSpec.colors[i], emissiveIntensity: 0.04,
      });
      const led = ball(parent, isGT3 ? 0.0115 : 0.0095, lm,
        (i / (ledSpec.n - 1) - 0.5) * span, ly, lz);
      led.receiveShadow = false;
      leds.push(lm);
    }
  } else if (ledSpec.n === 1) {
    const lm = std({
      color: 0x2a0d0d, roughness: 0.35, emissive: 0xff2a2a, emissiveIntensity: 0.04,
    });
    const lamp = isClassic
      ? ball(group, 0.014, lm, 0, 1.045, -0.82)               // dash warning lamp
      : ball(dispGroup, 0.013, lm, 0, disp.h / 2 + 0.028, 0.075); // drift shift light
    lamp.receiveShadow = false;
    if (isDrift) box(dispGroup, 0.05, 0.032, 0.02, M.dialDark, 0, disp.h / 2 + 0.028, 0.062);
    leds.push(lm);
  }
  // Formula marshalling lights on the halo pod (red/yellow/blue).
  const flagLights = [];
  if (isFormula) {
    [0xff2a2a, 0xffd400, 0x2a7fff].forEach((c, i) => {
      const fm = std({ color: 0x14161a, roughness: 0.35, emissive: c, emissiveIntensity: 0.04 });
      const dot = ball(group, 0.0085, fm, (i - 1) * 0.024, 1.145, -0.862);
      dot.receiveShadow = false;
      flagLights.push(fm);
    });
  }

  // ------------------------------------------------------------ display draw
  // Recon §2 palette.
  const C = {
    bg: '#050607', fg: '#f2f5f7', dim: '#8a949c', accent: '#35d6ff',
    good: '#22e06c', warn: '#ffb000', bad: '#ff2a2a', blue: '#2a7fff',
    amber: '#f2d492',
  };
  const tankL = isGT3 || isFormula ? 110 : isClassic ? 60 : 55;

  function fmtDelta(state) {
    let d = num(state.deltaMs, NaN);
    if (!Number.isFinite(d)) {
      const sec = num(state.deltaSec !== undefined ? state.deltaSec : state.delta, NaN);
      if (Number.isFinite(sec)) d = sec * 1000;
    }
    if (!Number.isFinite(d)) return null;
    const sec = d / 1000;
    return { text: (sec > 0 ? '+' : sec < 0 ? '-' : '') + Math.abs(sec).toFixed(3),
      color: sec < -0.001 ? C.good : sec > 0.001 ? C.bad : C.warn };
  }
  function fuelLitres(state) {
    const f = num(state.fuel, NaN);
    if (!Number.isFinite(f)) return null;
    return f <= 1 ? f * tankL : f;
  }

  function drawDisplay(state, rpm, gear, speedKmh, frac) {
    if (!made) return;
    const ctx = made.ctx;
    ctx.setTransform(CANVAS_W / 512, 0, 0, CANVAS_W / 512, 0, 0);
    const W = 512;
    const H = CANVAS_H / (CANVAS_W / 512);
    const gearText = gear < 0 ? 'R' : gear === 0 ? 'N' : String(Math.round(gear));
    const delta = fmtDelta(state);
    const fuelL = fuelLitres(state);
    const pit = !!(state.pitLimiter || state.pit);
    const flag = typeof state.flag === 'string' ? state.flag.toLowerCase() : '';
    const flash = frac >= 0.98 && Math.floor(nowMs() / 62.5) % 2 === 0;
    ctx.fillStyle = isClassic ? '#120d06' : C.bg;
    ctx.fillRect(0, 0, W, H);
    const border = pit ? C.warn
      : flag === 'yellow' ? '#ffd400' : flag === 'blue' ? C.blue
      : flag === 'red' ? C.bad : flash ? C.bad : 'rgba(255,255,255,0.16)';
    ctx.strokeStyle = border;
    ctx.lineWidth = pit || flag || flash ? 8 : 3;
    ctx.strokeRect(3, 3, W - 6, H - 6);

    const field = (label, value, x, y, align, color, size) => {
      ctx.textAlign = align || 'left';
      ctx.fillStyle = '#aeb9c2';
      ctx.font = '700 ' + Math.max(17, Math.round((size || 30) * 0.58)) + 'px Arial, sans-serif';
      ctx.fillText(label, x, y - (size || 30) * 0.92);
      ctx.fillStyle = color || C.fg;
      ctx.font = '800 ' + (size || 30) + 'px Arial, sans-serif';
      ctx.fillText(value, x, y);
    };
    const rpmBar = (y, hgt) => {
      const segs = 32;
      const bw = (W - 40) / segs;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(18, y - 2, W - 36, hgt + 4);
      for (let i = 0; i < segs; i++) {
        const f = i / (segs - 1);
        const lit = frac >= f;
        let col = 'rgba(255,255,255,0.12)';
        if (lit) {
          if (flash) col = '#ff4b55';
          else if (f > 0.86) col = C.bad;
          else if (f > 0.68) col = C.warn;
          else col = C.good;
          ctx.shadowColor = col;
          ctx.shadowBlur = 7;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.fillStyle = col;
        ctx.fillRect(20 + i * bw, y, Math.max(2, bw - 3), hgt);
      }
      ctx.shadowBlur = 0;
    };
    const pill = (text, x, y, w, hgt, fg, bg) => {
      ctx.fillStyle = bg;
      ctx.fillRect(x - w / 2, y - hgt / 2, w, hgt);
      ctx.strokeStyle = fg;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - w / 2, y - hgt / 2, w, hgt);
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.round(hgt * 0.66) + 'px Arial, sans-serif';
      ctx.fillText(text, x, y + 1);
      ctx.textBaseline = 'alphabetic';
    };
    const divider = (y) => {
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(18, y, W - 36, 2);
    };
    const lap = num(state.lap !== undefined ? state.lap : state.lapNumber, NaN);
    const pos = num(state.position, NaN);
    const water = Math.round(num(state.waterTemp, 82 + frac * 16));
    const oil = Math.round(num(state.oilTemp, 90 + frac * 28));
    const bbRaw = num(state.brakeBias !== undefined ? state.brakeBias : state.bb, NaN);
    const bb = Number.isFinite(bbRaw) ? (bbRaw <= 1 ? bbRaw * 100 : bbRaw)
      : isFormula ? 56.0 : 54.5;

    if (isClassic) {
      // Timing tag only — the dials carry rpm; no period digital dash.
      ctx.textAlign = 'center';
      ctx.fillStyle = C.amber;
      ctx.font = '800 76px Arial, sans-serif';
      ctx.fillText(gearText, 90, H / 2 + 28);
      ctx.font = '800 60px Arial, sans-serif';
      ctx.fillText(String(Math.round(Math.abs(speedKmh))), 250, H / 2 + 24);
      ctx.fillStyle = '#c9b98f'; ctx.font = '700 21px Arial, sans-serif';
      ctx.fillText('GEAR', 90, H - 14);
      ctx.fillText('km/h', 250, H - 14);
      ctx.fillText('DELTA', 415, H - 14);
      ctx.font = '800 44px Arial, sans-serif';
      ctx.fillStyle = delta ? delta.color : C.dim;
      ctx.fillText(delta ? delta.text : '--.---', 415, H / 2 + 16);
    } else if (isFormula) {
      rpmBar(16, 22);
      divider(46);
      // Highlighted gear box.
      ctx.fillStyle = flash ? 'rgba(255,42,42,0.22)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(54, 58, 148, 166);
      ctx.strokeStyle = flash ? C.bad : 'rgba(255,255,255,0.20)';
      ctx.lineWidth = 2;
      ctx.strokeRect(54, 58, 148, 166);
      ctx.textAlign = 'center';
      ctx.fillStyle = gear < 0 ? C.warn : C.fg;
      ctx.font = '800 148px Arial, sans-serif';
      ctx.fillText(gearText, 128, 194);
      field('SPEED', String(Math.round(Math.abs(speedKmh))), 324, 146, 'center', C.fg, 76);
      if (delta) {
        const bg = delta.color === C.good ? 'rgba(34,224,108,0.18)'
          : delta.color === C.bad ? 'rgba(255,42,42,0.20)' : 'rgba(255,176,0,0.18)';
        pill(delta.text, 324, 200, 174, 42, delta.color, bg);
      } else {
        field('DELTA', '--.---', 324, 218, 'center', C.dim, 38);
      }
      const ersRaw = num(state.ers !== undefined ? state.ers
        : state.kers !== undefined ? state.kers : state.soc, NaN);
      const ers = Number.isFinite(ersRaw) ? (ersRaw <= 1 ? ersRaw * 100 : ersRaw) : null;
      field('ERS', ers === null ? '--%' : Math.round(ers) + '%', 462, 146, 'center',
        ers !== null && ers < 20 ? C.warn : C.accent, 38);
      if (ers !== null) {
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(422, 158, 80, 10);
        ctx.fillStyle = C.accent; ctx.fillRect(422, 158, 80 * clamp01(ers / 100), 10);
      }
      divider(H - 66);
      field('BBAL', bb.toFixed(1), 70, H - 16, 'center', C.fg, 32);
      field('DIFF', String(Math.round(num(state.diff, 4))), 180, H - 16, 'center', C.fg, 32);
      field('STRAT', String(Math.round(num(state.strat, 6))), 290, H - 16, 'center', C.fg, 32);
      field('FUEL', fuelL === null ? '--' : fuelL.toFixed(1) + 'L', 410, H - 16, 'center',
        fuelL !== null && fuelL < 8 ? C.warn : C.fg, 32);
      if (pit) {
        pill('PIT LIMITER', W / 2, 74, 224, 38, C.warn, 'rgba(255,176,0,0.20)');
      }
    } else if (isGT3) {
      rpmBar(12, 24);
      divider(44);
      field('LAP', Number.isFinite(lap) ? 'L' + Math.round(lap) : '--', 26, 108, 'left', C.fg, 40);
      if (delta) {
        const bg = delta.color === C.good ? 'rgba(34,224,108,0.18)'
          : delta.color === C.bad ? 'rgba(255,42,42,0.20)' : 'rgba(255,176,0,0.18)';
        pill(delta.text, 94, 162, 146, 44, delta.color, bg);
      } else {
        field('DELTA', '--.---', 26, 174, 'left', C.dim, 38);
      }
      // Highlighted centre gear box.
      ctx.fillStyle = flash ? 'rgba(255,42,42,0.24)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(184, 54, 144, 152);
      ctx.strokeStyle = flash ? C.bad : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(184, 54, 144, 152);
      ctx.textAlign = 'center';
      ctx.fillStyle = gear < 0 ? C.warn : C.fg;
      ctx.font = '800 152px Arial, sans-serif';
      ctx.fillText(gearText, 256, 184);
      field('SPEED', String(Math.round(Math.abs(speedKmh))), 486, 122, 'right', C.fg, 74);
      ctx.fillStyle = C.dim; ctx.font = '700 19px Arial, sans-serif';
      ctx.textAlign = 'right'; ctx.fillText('km/h', 486, 148);
      if (Number.isFinite(pos)) field('POS', 'P' + Math.round(pos), 486, 198, 'right', C.accent, 38);
      divider(H - 64);
      const tc = Math.round(num(state.tc !== undefined ? state.tc : state.tcLevel, 4));
      const abs = Math.round(num(state.abs !== undefined ? state.abs : state.absLevel, 3));
      const map = Math.round(num(state.map !== undefined ? state.map : state.engineMap, 1));
      field('FUEL', fuelL === null ? '--' : fuelL.toFixed(1) + 'L', 24, H - 14, 'left',
        fuelL !== null && fuelL < 8 ? C.warn : C.fg, 32);
      field('TC', String(tc), 162, H - 14, 'center', state.tcActive ? C.good : C.fg, 32);
      field('ABS', String(abs), 226, H - 14, 'center', state.absActive ? C.warn : C.fg, 32);
      field('MAP', String(map), 290, H - 14, 'center', C.fg, 32);
      field('BB', bb.toFixed(1) + '%', 362, H - 14, 'center', C.fg, 32);
      field('OIL/WTR', oil + '/' + water, 488, H - 14, 'right',
        oil > 125 ? C.bad : C.fg, 28);
      if (pit) {
        pill('PIT LIMITER', W / 2, 72, 232, 38, C.warn, 'rgba(255,176,0,0.20)');
      }
    } else if (isDrift) {
      rpmBar(14, 22);
      divider(44);
      ctx.fillStyle = flash ? 'rgba(255,42,42,0.22)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(46, 58, 144, 158);
      ctx.strokeStyle = flash ? C.bad : 'rgba(255,255,255,0.20)';
      ctx.lineWidth = 2;
      ctx.strokeRect(46, 58, 144, 158);
      ctx.textAlign = 'center';
      ctx.fillStyle = gear < 0 ? C.warn : C.fg;
      ctx.font = '800 138px Arial, sans-serif';
      ctx.fillText(gearText, 118, 188);
      field('SPEED', String(Math.round(Math.abs(speedKmh))), 324, 138, 'center', C.fg, 68);
      if (delta) {
        const bg = delta.color === C.good ? 'rgba(34,224,108,0.18)'
          : delta.color === C.bad ? 'rgba(255,42,42,0.20)' : 'rgba(255,176,0,0.18)';
        pill(delta.text, 324, 194, 166, 40, delta.color, bg);
      } else {
        field('DELTA', '--.---', 324, 208, 'center', C.dim, 38);
      }
      const boost = (num(state.throttle, 0) * frac * 1.4).toFixed(2);
      field('BOOST', boost, 462, 138, 'center', C.accent, 36);
      divider(H - 64);
      field('WATER', water + 'C', 90, H - 14, 'center', water > 105 ? C.bad : C.fg, 32);
      field('OIL', oil + 'C', 220, H - 14, 'center', oil > 130 ? C.bad : C.fg, 32);
      field('FUEL', fuelL === null ? '--' : Math.round(fuelL / tankL * 100) + '%',
        350, H - 14, 'center', C.fg, 32);
      field('LAP', Number.isFinite(lap) ? 'L' + Math.round(lap) : '--', 462, H - 14, 'center', C.fg, 32);
    } else { // road centre LCD: gear/speed, fuel, trip/clock, warnings + crisp mini RPM bar.
      // Layout fits H≈298 (0.31x0.18 screen).
      rpmBar(48, 12);
      ctx.textAlign = 'center';
      ctx.fillStyle = gear < 0 ? C.warn : C.fg;
      ctx.font = '800 84px Arial, sans-serif';
      ctx.fillText(gearText, W / 2, 138);
      ctx.fillStyle = '#aeb9c2'; ctx.font = '700 18px Arial, sans-serif';
      ctx.fillText('GEAR', W / 2, 160);
      field('SPEED', Math.round(Math.abs(speedKmh)) + ' km/h', W / 2, 212, 'center', C.fg, 40);
      divider(H - 80);
      const fuelFrac = fuelL === null ? null : clamp01(fuelL / tankL);
      const rowY = H - 36;
      field('FUEL', fuelFrac === null ? '--' : Math.round(fuelFrac * 100) + '%',
        84, rowY, 'center', fuelFrac !== null && fuelFrac < 0.12 ? C.warn : C.fg, 32);
      if (fuelFrac !== null) {
        ctx.fillStyle = 'rgba(255,255,255,0.17)'; ctx.fillRect(28, rowY + 8, 112, 8);
        ctx.fillStyle = fuelFrac < 0.12 ? C.warn : C.accent;
        ctx.fillRect(28, rowY + 8, 112 * fuelFrac, 8);
      }
      field('COOLANT', water + 'C', W - 84, rowY, 'center', water > 110 ? C.bad : C.fg, 32);
      if (delta) {
        const bg = delta.color === C.good ? 'rgba(34,224,108,0.18)'
          : delta.color === C.bad ? 'rgba(255,42,42,0.20)' : 'rgba(255,176,0,0.18)';
        pill(delta.text, W / 2, rowY - 12, 152, 36, delta.color, bg);
      } else {
        const now = new Date();
        const clock = String(now.getHours()).padStart(2, '0') + ':'
          + String(now.getMinutes()).padStart(2, '0');
        field('CLOCK', clock, W / 2, rowY, 'center', C.fg, 32);
      }
      // Warning-lamp row.
      ctx.font = '800 24px Arial, sans-serif';
      const lamps = [
        ['ABS', !!state.absActive, C.warn], ['TC', !!state.tcActive, C.warn],
        ['OIL', oil > 135, C.bad], ['FUEL', fuelFrac !== null && fuelFrac < 0.08, C.warn],
        ['!', (num(state.damage, 0) > 0.5), C.bad],
      ];
      // Top row, clear of the mini RPM bar and gear numeral.
      lamps.forEach((l, i) => {
        ctx.fillStyle = l[1] ? l[2] : 'rgba(255,255,255,0.22)';
        ctx.fillText(l[0], 62 + i * 97, 34);
      });
    }
    if (displayTexture) displayTexture.needsUpdate = true;
  }

  // ------------------------------------------------------------------ update
  let lastDraw = -Infinity;
  let lastGear = null;
  function update(state, opts) {
    const s = state && typeof state === 'object' ? state : {};
    const o = opts && typeof opts === 'object' ? opts : null;

    // Virtual wheel / arms controls: applied on every call, before the
    // canvas redraw throttle below can return early.
    const hideWheel = !!(o && o.hideVirtualWheel);
    if (wheelElectronics) {
      const home = hideWheel ? wheelMount : steeringWheel;
      if (wheelElectronics.parent !== home) home.add(wheelElectronics);
    }
    steeringWheel.visible = !hideWheel;
    steeringWheel.userData.hidden = hideWheel;
    const hideArms = !!(o && o.hideArms);
    arms.visible = !hideArms && !hideWheel;
    arms.userData.hidden = hideArms;
    const hasLockKey = !!o && Object.prototype.hasOwnProperty.call(o, 'lockVirtualWheel');
    const hasLimit = !!o && o.virtualWheelLimit !== undefined && o.virtualWheelLimit !== null;
    const halfDeg = WHEEL_HALF_DEG[cls] || 270;
    const lockDeg = WHEEL_LOCK_DEG[cls] || 24;
    const half = THREE.MathUtils.degToRad(halfDeg);
    let computedAngle = null;
    if (hasLockKey || hasLimit) {
      let angle = 0;
      if (!(o && o.lockVirtualWheel)) {
        const steer = num(s.steeringAngle, 0);
        angle = Math.max(-half, Math.min(half, -steer * (halfDeg / lockDeg)));
        if (hasLimit) {
          const limDeg = Number(o.virtualWheelLimit);
          if (Number.isFinite(limDeg)) {
            const limHalf = THREE.MathUtils.degToRad(Math.max(0, Math.min(900, limDeg)) / 2);
            angle = Math.max(-limHalf, Math.min(limHalf, angle));
          }
        }
      }
      steeringWheel.rotation.z = angle === 0 ? 0 : angle;
      computedAngle = steeringWheel.rotation.z;
    } else if (Number.isFinite(s.steeringAngle)) {
      computedAngle = Math.max(-half, Math.min(half, -s.steeringAngle * (halfDeg / lockDeg)));
    } else {
      computedAngle = num(steeringWheel.rotation.z, 0);
    }
    updateArms(computedAngle);

    const rpm = Math.max(0, num(s.rpm, idle));
    const gear = num(s.gear, 0);
    let speedKmh = num(s.speedKmh, NaN);
    if (!Number.isFinite(speedKmh)) {
      const ms = num(s.speedMs, NaN);
      speedKmh = Number.isFinite(ms) ? ms * 3.6 : num(s.speed, 0);
    }
    const rl = Math.max(3000, num(s.redlineRpm, redline));
    const frac = clamp01(rpm / rl);

    // Analogue needles — every call.
    const needleAngle = (f) => (135 - 270 * clamp01(f)) * Math.PI / 180;
    // Needles read against the printed full-scale (tachMax/speedMax),
    // so the tach needle enters the red arc exactly at redline.
    if (needles.rpm) needles.rpm.rotation.z = needleAngle(rpm / tachMax);
    if (needles.speed) {
      needles.speed.rotation.z = needleAngle(Math.abs(speedKmh) / speedMax);
    }
    if (needles.aux) {
      const auxF = isClassic ? 0.22 + frac * 0.68          // oil pressure
        : isDrift ? clamp01(num(s.throttle, 0)) * frac     // boost
        : clamp01(num(s.fuel, 0.65));                      // road fuel gauge
      needles.aux.rotation.z = needleAngle(auxF);
    }

    // Shift LEDs: bands 70-82 / 82-92 / 92-98% light successive thirds;
    // >=98% all flash at 8 Hz. Single lamp lights at 92%.
    if (leds.length === 1) {
      leds[0].emissiveIntensity = frac >= 0.98
        ? (Math.floor(nowMs() / 62.5) % 2 === 0 ? 3.2 : 0.1)
        : frac >= 0.92 ? 3.0 : 0.04;
    } else if (leds.length > 1) {
      const n = leds.length;
      let lit = 0;
      if (frac >= 0.98) lit = Math.floor(nowMs() / 62.5) % 2 === 0 ? n : 0;
      else if (frac >= 0.92) lit = n;
      else if (frac >= 0.82) lit = Math.ceil(n * (2 / 3 + (frac - 0.82) / 0.10 / 3));
      else if (frac >= 0.70) lit = Math.ceil(n * ((frac - 0.70) / 0.12 / 3));
      const intensity = frac >= 0.98 ? 3.0 : 2.6;
      for (let i = 0; i < n; i++) leds[i].emissiveIntensity = i < lit ? intensity : 0.04;
    }
    if (flagLights.length) {
      const flag = typeof s.flag === 'string' ? s.flag.toLowerCase() : '';
      flagLights[0].emissiveIntensity = flag === 'red' ? 2.4 : 0.04;
      flagLights[1].emissiveIntensity = flag === 'yellow' ? 2.4 : 0.04;
      flagLights[2].emissiveIntensity = flag === 'blue' ? 2.4 : 0.04;
    }

    // Canvas redraw ~12 Hz, immediately on a gear change.
    const t = nowMs();
    if (t - lastDraw < 80 && gear === lastGear) return;
    lastDraw = t;
    lastGear = gear;
    drawDisplay(s, rpm, gear, speedKmh, frac);
  }

  Object.assign(steeringWheel.userData, {
    part: 'steeringWheel', virtual: true, hidden: false,
  });
  Object.assign(arms.userData, { part: 'arms', virtual: true, hidden: false });

  // Paint an initial frame so the screen is never blank before first update.
  update({ gear: 0, speedKmh: 0, rpm: idle });

  // Closed-body cars wear a scaled GLB shell whose cabin/roofline does not
  // match this interior (short road cars scale the shell to ~0.90 m roof,
  // under the eye), so from the driver eye the shell occluded the dash and
  // wheel (perf5-cockpit: white bodywork, dash/wheel barely visible).
  // When the camera is at the eye (cockpit cam only; hood is ~1.65 m away,
  // chase far more) draw the interior depth-prioritised over the shell,
  // painter-ordered far->near by authored z so dials/needles/LCD layer
  // correctly. From any external camera depth testing is untouched.
  root.updateMatrixWorld(true);
  const _eyeW = new THREE.Vector3();
  const _meshW = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData?.isExteriorBonnet) {
      o.renderOrder = 0;
      const extMats = Array.isArray(o.material) ? o.material : [o.material];
      o.onBeforeRender = () => {
        for (const m of extMats) if (m) m.depthTest = true;
      };
      return;
    }
    o.getWorldPosition(_meshW);
    // Forward interior only (dash/wheel/pillars/mirrors/arms, authored z<-0.25):
    // seat/floor/console behind the eye must keep depth testing, or with
    // depthTest off they project across the frame and paint over the dash
    // (iter3: white seat slab road/GT3, black slab formula/classic).
    const isArm = !!o.userData?.isArm;
    const forward = isArm || (_meshW.z < -0.25 && _meshW.y > 0.60); // exclude pedals/footwell
    if (isArm) o.renderOrder = o.userData.isGlove ? 1085 : 1072;
    else if (forward) o.renderOrder = 1000 + Math.round((_meshW.z + 1.2) * 100);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    o.onBeforeRender = (renderer, scene, camera) => {
      if (!forward) { for (const m of mats) if (m) m.depthTest = true; return; }
      root.getWorldPosition(_eyeW);
      const nearEye = camera.position.distanceToSquared(_eyeW) < 0.64;
      for (const m of mats) if (m) m.depthTest = !nearEye;
    };
  });

  root.userData = {
    steeringWheel, arms, display, update, wheelMount,
    eye: { x: eye.x, y: eye.y, z: eye.z },
    carClass: cls,
    ledCount: leds.length,
  };
  display.userData = {
    part: 'display', canvas: made ? made.canvas : null,
    texture: displayTexture, update,
  };

  return { group: root, steeringWheel, arms, display, update };
}
