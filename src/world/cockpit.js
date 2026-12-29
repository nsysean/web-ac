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
//   buildCockpit(carDef, colorHex) -> { group, steeringWheel, display, update(state) }
//   - steeringWheel is a spin group whose local +Z is the wheel's rotation
//     axis; syncCarMesh can simply set steeringWheel.rotation.z = angle.
//     (The tilt/position live on a parent mount, so even rotation.set(0,0,a)
//     on the returned wheel keeps the correct tilt.)
//   - display is the digital dash plane mesh (CanvasTexture when a DOM
//     canvas is available, plain dark screen material otherwise).
//   - update(state) accepts the CONTRACT vehicle state ({speedKmh, rpm,
//     gear, ...}) plus optional extras (deltaMs, lap, position, fuel,
//     throttle, brake). The canvas redraws at most 10 Hz; analogue needles
//     and shift LEDs (cheap) update every call. Fully defensive: missing /
//     non-finite fields and a missing canvas are all handled.

import * as THREE from 'three';

/** Driver eye point this interior is composed around (metres, car space). */
export const COCKPIT_EYE = { x: -0.36, y: 1.12, z: 0.15 };

const KNOWN_CLASSES = ['road', 'gt3', 'formula', 'classic', 'drift'];

// ---------------------------------------------------------------- utilities

function num(v, fallback) {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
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
  const enclosed = !isFormula;

  const redline = Math.max(3000, num(def.redlineRpm, isFormula ? 13500 : 7500));
  const idle = Math.min(redline - 500, Math.max(600, num(def.idleRpm, 950)));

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
  const M = {
    trim: std({ color: 0x17191d, roughness: 0.95, metalness: 0.0 }),
    dashTop: std({ color: 0x131518, roughness: 0.98, metalness: 0.0 }),
    plastic: std({ color: 0x262a30, roughness: 0.85, metalness: 0.05 }),
    plasticLight: std({ color: 0x353a42, roughness: 0.8, metalness: 0.05 }),
    carpet: std({ color: 0x0f1013, roughness: 1.0, metalness: 0.0 }),
    headliner: std({ color: 0x2b2e34, roughness: 1.0, metalness: 0.0 }),
    seat: std({
      color: isClassic ? 0x6e4a2e : 0x1b1d21,
      roughness: isClassic ? 0.75 : 0.95, metalness: 0.0,
    }),
    seatInsert: std({
      color: isClassic ? 0x8a6238 : accentDark.getHex(),
      roughness: 0.9, metalness: 0.0,
    }),
    harness: std({ color: accent.getHex(), roughness: 0.85, metalness: 0.0 }),
    accent: std({
      color: accent.getHex(), roughness: 0.45, metalness: 0.15,
      emissive: accent.getHex(), emissiveIntensity: 0.18,
    }),
    body: std({ color: accent.getHex(), roughness: 0.35, metalness: 0.35 }),
    chrome: std({ color: 0xc9ced6, roughness: 0.22, metalness: 0.9 }),
    alu: std({ color: 0x8b919a, roughness: 0.4, metalness: 0.8 }),
    steelDark: std({ color: 0x3a3f47, roughness: 0.45, metalness: 0.75 }),
    carbon: std({
      color: carbonTex ? 0xffffff : 0x16181c, map: carbonTex || null,
      roughness: 0.5, metalness: 0.25,
    }),
    wood: std({
      color: woodTex ? 0xffffff : 0x7a4e28, map: woodTex || null,
      roughness: 0.55, metalness: 0.0,
    }),
    wheelRim: isClassic
      ? std({ color: woodTex ? 0xffffff : 0x7a4e28, map: woodTex || null, roughness: 0.5 })
      : std({ color: 0x141519, roughness: 0.9, metalness: 0.0 }),
    dialFace: std({ color: 0xe9e1c9, roughness: 0.6, metalness: 0.0 }),
    dialDark: std({ color: 0x101216, roughness: 0.6, metalness: 0.1 }),
    needle: std({ color: 0xd8232a, roughness: 0.5, emissive: 0x550000, emissiveIntensity: 0.6 }),
    mirror: std({
      color: 0xcfe4ee, roughness: 0.06, metalness: 0.95,
      emissive: 0x1d2b33, emissiveIntensity: 0.7,
    }),
    screenOff: std({ color: 0x05080c, roughness: 0.15, metalness: 0.4 }),
    cage: std({ color: isGT3 ? 0x2e3238 : 0x1d1f24, roughness: 0.45, metalness: 0.6 }),
    btnRed: std({ color: 0xc81e1e, roughness: 0.4, emissive: 0x440000, emissiveIntensity: 0.8 }),
    btnYellow: std({ color: 0xe8b400, roughness: 0.4, emissive: 0x443300, emissiveIntensity: 0.8 }),
    btnGreen: std({ color: 0x1ea84a, roughness: 0.4, emissive: 0x003d16, emissiveIntensity: 0.8 }),
    btnBlue: std({ color: 0x1e5fd8, roughness: 0.4, emissive: 0x001a44, emissiveIntensity: 0.8 }),
  };
  // Dash face material is the class signature.
  M.dash = isClassic ? M.wood
    : (isGT3 || isFormula) ? M.carbon
    : std({ color: 0x202329, roughness: 0.92, metalness: 0.0 });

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

  const group = new THREE.Group();
  group.name = 'cockpit';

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
  if (isFormula) {
    // Narrow carbon tub walls instead of doors.
    for (const s of [-1, 1]) {
      box(group, 0.09, 0.46, 1.70, M.carbon, s * 0.63, 0.56, -0.05);
      box(group, 0.05, 0.10, 1.70, M.body, s * 0.63, 0.82, -0.05);
    }
  } else {
    for (const s of [-1, 1]) {
      // Door card + armrest + pull + speaker: closes the cockpit sides.
      box(group, 0.06, 0.58, 1.60, M.plastic, s * 0.79, 0.72, -0.04);
      box(group, 0.05, 0.07, 1.55, isClassic ? M.wood : M.accent, s * 0.775, 0.94, -0.04);
      box(group, 0.11, 0.07, 0.72, M.trim, s * 0.735, 0.78, 0.08);
      box(group, 0.04, 0.035, 0.30, M.chrome, s * 0.75, 0.88, -0.28);
      cyl(group, 0.085, 0.085, 0.03, M.dialDark, s * 0.755, 0.55, -0.55, 0, 0, Math.PI / 2, 18);
      cyl(group, 0.05, 0.05, 0.035, M.plasticLight, s * 0.75, 0.55, -0.55, 0, 0, Math.PI / 2, 14);
    }
  }

  // Pedals (driver footwell) + dead pedal.
  const pedalXs = isClassic || cls === 'road' ? [-0.50, -0.385, -0.27] : [-0.46, -0.30];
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
    const narrow = isFormula ? 0.86 : 1;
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
  buildSeat(-0.36, true);
  buildSeat(0.36, false);

  // ============================================================== dashboard
  // Display geometry per class (also drives binnacle / bezel size).
  const disp = isGT3 ? { w: 0.36, h: 0.21, x: -0.36, y: 1.00, z: -0.84 }
    : isFormula ? { w: 0.29, h: 0.17, x: -0.36, y: 0.98, z: -0.81 }
    : isClassic ? { w: 0.23, h: 0.135, x: 0.02, y: 0.90, z: -0.845 }
    : { w: 0.31, h: 0.18, x: -0.36, y: 0.99, z: -0.85 };

  const needles = { rpm: null, speed: null, aux: null };

  function buildDial(parent, x, y, z, r, faceMat, tickCount) {
    const dial = new THREE.Group();
    dial.position.set(x, y, z);
    parent.add(dial);
    cyl(dial, r, r, 0.035, M.chrome, 0, 0, 0, Math.PI / 2, 0, 0, 24);
    const face = new THREE.Mesh(
      cached('circ' + (r * 0.88), () => new THREE.CircleGeometry(r * 0.88, 24)), faceMat);
    place(face, dial, 0, 0, 0.019);
    for (let i = 0; i < tickCount; i++) {
      const f = i / (tickCount - 1);
      const a = (225 - 270 * f) * Math.PI / 180;
      const major = i % 3 === 0;
      box(dial, 0.006, major ? 0.02 : 0.012, 0.004, M.dialDark,
        Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, 0.021, 0, 0, a - Math.PI / 2);
    }
    const needle = new THREE.Group();
    needle.position.set(0, 0, 0.026);
    dial.add(needle);
    box(needle, 0.007, r * 0.78, 0.004, M.needle, 0, r * 0.30, 0);
    cyl(dial, r * 0.14, r * 0.14, 0.012, M.dialDark, 0, 0, 0.028, Math.PI / 2, 0, 0, 12);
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
    box(group, 0.95, 0.20, 0.58, M.carbon, -0.10, 0.84, -0.96, -0.08, 0, 0);
    box(group, 0.85, 0.05, 0.50, M.body, -0.10, 0.955, -0.98, -0.08, 0, 0);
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
    needles.speed = buildDial(group, -0.53, 0.92, -0.80, 0.082, M.dialFace, 13);
    needles.rpm = buildDial(group, -0.36, 0.94, -0.80, 0.088, M.dialFace, 13);
    needles.aux = buildDial(group, -0.19, 0.92, -0.80, 0.082, M.dialFace, 10);
    buildDial(group, 0.34, 0.92, -0.80, 0.052, M.dialFace, 9);
    buildDial(group, 0.48, 0.92, -0.80, 0.052, M.dialFace, 9);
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
    box(group, 1.52, 0.17, 0.46, M.carbon, 0, 0.93, -0.93, -0.06, 0, 0);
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
  } else {
    // Road / drift: full sculpted dash, centre stack, glovebox, vents.
    box(group, 1.54, 0.32, 0.32, M.dash, 0, 0.84, -0.94);
    box(group, 1.56, 0.10, 0.44, M.dashTop, 0, 0.985, -0.93, -0.08, 0, 0);
    box(group, 1.50, 0.32, 0.18, M.trim, 0, 0.62, -0.95);
    box(group, 1.46, 0.035, 0.02, isDrift ? M.carbon : M.accent, 0, 0.905, -0.775);
    for (const s of [-1, 1]) {
      box(group, 0.16, 0.34, 0.36, M.dash, s * 0.72, 0.82, -0.90, 0, -s * 0.35, 0);
    }
    // Centre stack with infotainment screen + climate knobs.
    box(group, 0.36, 0.40, 0.10, M.plastic, 0.10, 0.80, -0.82, -0.14, 0, 0);
    box(group, 0.30, 0.17, 0.02, M.screenOff, 0.10, 0.885, -0.775, -0.14, 0, 0);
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
      box(group, 0.34, 0.05, 0.12, M.carbon, 0.18, 1.045, -0.88, -0.3, 0, 0);
      buildDial(group, 0.08, 1.06, -0.845, 0.038, M.dialDark, 9);
      needles.aux = buildDial(group, 0.18, 1.07, -0.85, 0.042, M.dialDark, 9);
      buildDial(group, 0.28, 1.06, -0.845, 0.038, M.dialDark, 9);
    }
  }

  // Instrument binnacle hood (not classic — its dials sit in the wood).
  if (!isClassic) {
    const bw = disp.w + 0.16;
    box(group, bw, 0.045, 0.24, M.dashTop,
      disp.x, disp.y + disp.h / 2 + 0.045, disp.z + 0.03, -0.28, 0, 0);
    for (const s of [-1, 1]) {
      box(group, 0.04, disp.h + 0.06, 0.20, M.dashTop,
        disp.x + s * (bw / 2 - 0.02), disp.y + 0.01, disp.z + 0.02, -0.1, 0, 0);
    }
  }

  // ========================================================= centre console
  if (isGT3 || isFormula) {
    box(group, 0.26, 0.18, 0.78, M.carbon, 0, 0.55, -0.32);
    box(group, 0.22, 0.04, 0.60, M.carbon, 0, 0.655, -0.32, 0.10, 0, 0);
    switchRow(0, 0.69, -0.48, 3, 0.065, [M.btnRed, M.btnYellow, M.btnGreen], 0.015);
    cyl(group, 0.028, 0.028, 0.03, M.alu, 0, 0.685, -0.30, 0.1, 0, 0, 14);
    box(group, 0.10, 0.05, 0.03, M.btnRed, 0, 0.67, -0.12);              // kill switch guard
  } else {
    box(group, 0.32, 0.24, 1.10, M.plastic, 0, 0.57, -0.24);
    box(group, 0.27, 0.04, 1.00, isClassic ? M.wood : M.carbon, 0, 0.70, -0.24, 0.035, 0, 0);
    // Gear lever + boot + knob.
    cyl(group, 0.052, 0.078, 0.11, M.trim, 0, 0.74, -0.42, 0, 0, 0, 14);
    bar(group, 0, 0.76, -0.42, 0, 0.905, -0.385, 0.011, M.chrome, 8);
    ball(group, 0.033, isClassic ? M.wood : M.trim, 0, 0.925, -0.38, 1, 1.15, 1);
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
    // Halo: front strut (offset from the eye line) splitting into two arcs
    // that pass above/beside the driver's head to a rear crossbar.
    bar(group, 0, 0.82, -1.10, 0, 1.20, -0.62, 0.026, M.body, 12);
    for (const s of [-1, 1]) {
      const pts = [
        [0, 1.20, -0.62], [s * 0.34, 1.28, -0.48], [s * 0.57, 1.28, -0.08],
        [s * 0.57, 1.24, 0.44], [s * 0.40, 1.08, 0.74],
      ];
      for (let i = 0; i < pts.length - 1; i++) {
        bar(group, pts[i][0], pts[i][1], pts[i][2],
          pts[i + 1][0], pts[i + 1][1], pts[i + 1][2], 0.027, M.body, 12);
        ball(group, 0.028, M.body, pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
      }
    }
    bar(group, -0.40, 1.08, 0.74, 0.40, 1.08, 0.74, 0.026, M.body, 12);
    // Airbox hint behind the headrest.
    box(group, 0.30, 0.34, 0.55, M.body, 0, 1.12, 0.95, 0.15, 0, 0);
    cyl(group, 0.09, 0.11, 0.10, M.dialDark, 0, 1.30, 0.78, Math.PI / 2 - 0.15, 0, 0, 16);
  } else {
    const pillarMat = isGT3 ? M.cage : M.headliner;
    const pr = isGT3 ? 0.026 : 0.032;
    for (const s of [-1, 1]) {
      bar(group, s * 0.74, 0.94, -1.00, s * 0.64, 1.44, -0.30, pr, pillarMat, 12); // A-pillar
      bar(group, s * 0.64, 1.44, -0.30, s * 0.64, 1.44, 0.85, pr, pillarMat, 12);  // roof rail
      bar(group, s * 0.71, 0.82, 0.80, s * 0.64, 1.44, 0.85, pr, pillarMat, 12);   // B-pillar
      if (isGT3) {
        bar(group, s * 0.74, 0.94, -1.00, s * 0.70, 1.20, -0.62, 0.020, M.cage, 10);
        bar(group, s * 0.73, 0.84, -0.62, s * 0.73, 0.84, 0.62, 0.022, M.cage, 10); // door bar
        bar(group, s * 0.73, 0.62, -0.62, s * 0.73, 0.84, 0.62, 0.020, M.cage, 10);
      }
    }
    bar(group, -0.64, 1.44, -0.30, 0.64, 1.44, -0.30, pr, pillarMat, 12);  // header
    bar(group, -0.64, 1.44, 0.85, 0.64, 1.44, 0.85, pr, pillarMat, 12);    // rear header
    if (isGT3) {
      bar(group, -0.74, 1.03, -0.99, 0.74, 1.03, -0.99, 0.023, M.cage, 12); // dash bar
      bar(group, -0.64, 1.44, 0.30, 0.64, 1.44, 0.30, 0.020, M.cage, 10);   // roof bar
    } else {
      // Sun visors tucked up against the header, clear of the view.
      for (const s of [-1, 1]) {
        box(group, 0.44, 0.018, 0.17, M.headliner, s * 0.35, 1.40, -0.24, 0.55, 0, 0);
      }
      box(group, 0.16, 0.05, 0.04, M.plastic, 0, 1.415, -0.30);           // overhead console
    }
  }

  // ================================================================= mirrors
  function sideMirror(s) {
    const mx = isFormula ? s * 0.72 : s * 0.87;
    const my = isFormula ? 1.06 : 1.04;
    const mz = isFormula ? -0.62 : -0.68;
    bar(group, isFormula ? s * 0.55 : s * 0.78, my - 0.05, mz + 0.02,
      mx, my, mz, 0.013, M.trim, 8);
    const housing = box(group, 0.055, 0.115, 0.20, isClassic ? M.chrome : M.body,
      mx, my, mz, 0, -s * 0.18, 0);
    housing.name = s < 0 ? 'mirrorL' : 'mirrorR';
    const glass = new THREE.Mesh(boxGeo(0.012, 0.095, 0.175), M.mirror);
    place(glass, group, mx - s * 0.012, my, mz + 0.045, 0, -s * 0.42, 0);
  }
  sideMirror(-1);
  sideMirror(1);
  if (enclosed) {
    const mw = isGT3 ? 0.36 : 0.27;
    bar(group, 0, 1.44, -0.30, 0, 1.345, -0.36, 0.011, M.trim, 8);
    box(group, mw, 0.085, 0.025, M.trim, 0, 1.315, -0.375, -0.08, 0, 0);
    box(group, mw - 0.025, 0.065, 0.008, M.mirror, 0, 1.315, -0.36, -0.08, 0, 0);
  }

  // ============================================================ steering wheel
  // Column + shroud + stalks (static), then a tilted mount whose child is
  // the returned spin group: steeringWheel.rotation.z steers the rim.
  bar(group, -0.36, 0.87, -0.88, -0.36, 0.945, -0.58, 0.032, M.trim, 12);
  box(group, 0.13, 0.11, 0.24, M.plastic, -0.36, 0.905, -0.72, -0.22, 0, 0);
  bar(group, -0.41, 0.92, -0.66, -0.53, 0.95, -0.63, 0.009, M.trim, 8);   // indicator stalk
  ball(group, 0.016, M.trim, -0.545, 0.952, -0.628);
  bar(group, -0.31, 0.92, -0.66, -0.20, 0.90, -0.63, 0.009, M.trim, 8);   // wiper stalk
  ball(group, 0.016, M.trim, -0.19, 0.898, -0.628);

  const wheelMount = new THREE.Group();
  wheelMount.name = 'steeringWheelMount';
  wheelMount.position.set(-0.36, 0.95, -0.55);
  wheelMount.rotation.x = isFormula || isGT3 ? 0.38 : 0.30;   // top toward driver
  group.add(wheelMount);

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'steeringWheel';
  wheelMount.add(steeringWheel);

  const wheelR = isClassic ? 0.205 : (isGT3 || isFormula) ? 0.175 : 0.19;
  const tube = isClassic ? 0.0145 : 0.021;
  const rim = new THREE.Mesh(
    cached('torus' + wheelR + ',' + tube,
      () => new THREE.TorusGeometry(wheelR, tube, 10, 36)),
    M.wheelRim);
  place(rim, steeringWheel, 0, 0, 0);
  if (isGT3 || isFormula) rim.scale.set(1, 0.90, 1);          // flattened race rim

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
    spoke(0, wheelR, 0.045, M.carbon, -0.005);
    spoke(Math.PI, wheelR, 0.045, M.carbon, -0.005);
    spoke(-Math.PI / 2, wheelR * 0.92, 0.04, M.carbon, -0.005);
    box(steeringWheel, 0.21, 0.14, 0.035, M.carbon, 0, 0, 0.012);       // button plate
    const btnMats = [M.btnRed, M.btnYellow, M.btnGreen, M.btnBlue, M.btnYellow, M.btnRed];
    for (let i = 0; i < 6; i++) {
      const bx = (i % 3 - 1) * 0.062;
      const by = i < 3 ? 0.038 : -0.038;
      cyl(steeringWheel, 0.013, 0.013, 0.014, btnMats[i], bx, by, 0.036, Math.PI / 2, 0, 0, 10);
    }
    cyl(steeringWheel, 0.021, 0.021, 0.02, M.alu, 0, 0, 0.038, Math.PI / 2, 0, 0, 14);
    // Grip bulges + top centre stripe.
    for (const s of [-1, 1]) {
      ball(steeringWheel, 0.032, M.wheelRim, s * wheelR * 0.97, 0.035, 0, 0.8, 1.5, 0.9);
    }
    box(steeringWheel, 0.032, 0.05, 0.048, M.accent, 0, wheelR * 0.90, 0);
    // Paddle shifters behind the rim.
    for (const s of [-1, 1]) {
      box(steeringWheel, 0.038, 0.115, 0.012, M.carbon,
        s * (wheelR - 0.015), 0.03, -0.05, 0, 0, -s * 0.18);
      box(steeringWheel, 0.07, 0.025, 0.03, M.carbon, s * 0.10, 0.02, -0.035);
    }
  } else {
    spoke(0, wheelR, 0.055, M.trim, -0.008);
    spoke(Math.PI, wheelR, 0.055, M.trim, -0.008);
    spoke(-Math.PI / 2, wheelR, 0.05, M.trim, -0.008);
    box(steeringWheel, 0.175, 0.155, 0.075, M.trim, 0, 0, 0.015);       // airbag hub
    cyl(steeringWheel, 0.028, 0.028, 0.012, M.accent, 0, 0.01, 0.058, Math.PI / 2, 0, 0, 16);
    if (isDrift) box(steeringWheel, 0.032, 0.05, 0.05, M.accent, 0, wheelR, 0);
    for (const s of [-1, 1]) {                                           // paddle hints
      box(steeringWheel, 0.032, 0.09, 0.01, M.plasticLight,
        s * (wheelR - 0.02), 0.025, -0.045, 0, 0, -s * 0.18);
    }
  }
  cyl(steeringWheel, 0.035, 0.035, 0.07, M.steelDark, 0, 0, -0.045, Math.PI / 2, 0, 0, 14);

  // ============================================================ digital display
  const dispGroup = new THREE.Group();
  dispGroup.name = 'displayGroup';
  dispGroup.position.set(disp.x, disp.y, disp.z);
  dispGroup.rotation.x = -0.16;                     // face tipped up to the eye
  group.add(dispGroup);
  box(dispGroup, disp.w + 0.045, disp.h + 0.045, 0.032,
    isClassic ? M.chrome : M.dialDark, 0, 0, -0.012);

  const CANVAS_W = 512;
  const CANVAS_H = 300;
  const made = makeCanvas(CANVAS_W, CANVAS_H);
  let displayTexture = null;
  let displayMat;
  if (made) {
    displayTexture = new THREE.CanvasTexture(made.canvas);
    if (THREE.SRGBColorSpace) displayTexture.colorSpace = THREE.SRGBColorSpace;
    displayTexture.anisotropy = 4;
    displayMat = new THREE.MeshBasicMaterial({ map: displayTexture });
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

  // Shift-light LEDs above the screen (own materials so they can light up).
  const ledColors = [0x1ea84a, 0x1ea84a, 0xe8b400, 0xd8232a, 0xd8232a];
  const ledThresholds = [0.55, 0.70, 0.82, 0.90, 0.96];
  const leds = [];
  box(dispGroup, 0.20, 0.028, 0.02, M.dialDark, 0, disp.h / 2 + 0.045, -0.004);
  for (let i = 0; i < 5; i++) {
    const lm = std({
      color: 0x14161a, roughness: 0.35,
      emissive: ledColors[i], emissiveIntensity: 0.05,
    });
    const led = ball(dispGroup, 0.0115, lm, (i - 2) * 0.04, disp.h / 2 + 0.045, 0.008);
    led.receiveShadow = false;
    leds.push(lm);
  }

  // ------------------------------------------------------------ display draw
  const palette = isClassic
    ? { bg: '#120d06', fg: '#f2d492', dim: '#8a713f', bar: '#e8b400' }
    : isGT3 || isFormula
      ? { bg: '#04070b', fg: '#eaf6ff', dim: '#5d7d94', bar: '#22c8e8' }
      : { bg: '#06080b', fg: '#f2f5f8', dim: '#6d7a88', bar: '#e8eef4' };

  function drawDisplay(state, rpm, gear, speedKmh, frac) {
    if (!made) return;
    const ctx = made.ctx;
    const W = CANVAS_W;
    const H = CANVAS_H;
    const flash = frac > 0.93 && Math.floor(nowMs() / 140) % 2 === 0;
    ctx.fillStyle = flash ? '#3d0608' : palette.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = flash ? '#ff2a30' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // Segmented RPM bar across the top.
    const segs = 26;
    const bw = (W - 48) / segs;
    for (let i = 0; i < segs; i++) {
      const f = i / (segs - 1);
      const lit = frac >= f;
      ctx.fillStyle = !lit ? 'rgba(255,255,255,0.10)'
        : f > 0.90 ? '#ff2a30' : f > 0.75 ? '#ffb400' : '#22c85e';
      ctx.fillRect(24 + i * bw, 18, bw - 3, 26);
    }
    ctx.fillStyle = palette.dim;
    ctx.font = '600 19px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('RPM x1000', 24, 68);
    ctx.textAlign = 'right';
    ctx.fillStyle = palette.fg;
    ctx.fillText((rpm / 1000).toFixed(1), W - 24, 68);

    // Gear, huge, left of centre.
    const gearText = gear < 0 ? 'R' : gear === 0 ? 'N' : String(Math.round(gear));
    ctx.textAlign = 'center';
    ctx.fillStyle = gear < 0 ? '#ffb400' : palette.fg;
    ctx.font = '800 168px Arial, sans-serif';
    ctx.fillText(gearText, 128, 228);
    ctx.fillStyle = palette.dim;
    ctx.font = '600 18px Arial, sans-serif';
    ctx.fillText('GEAR', 128, 258);

    // Speed, right.
    ctx.fillStyle = palette.fg;
    ctx.font = '800 104px Arial, sans-serif';
    ctx.fillText(String(Math.round(Math.abs(speedKmh))), 372, 208);
    ctx.fillStyle = palette.dim;
    ctx.font = '600 20px Arial, sans-serif';
    ctx.fillText('km/h', 372, 240);

    // Divider.
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(238, 84, 2, 168);

    // Bottom strip: lap / position left, delta centre, fuel right.
    ctx.font = '700 24px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = palette.dim;
    const lap = num(state.lap !== undefined ? state.lap : state.lapNumber, NaN);
    const pos = num(state.position, NaN);
    let leftText = '';
    if (Number.isFinite(lap)) leftText += 'LAP ' + Math.round(lap);
    if (Number.isFinite(pos)) leftText += (leftText ? '   ' : '') + 'P' + Math.round(pos);
    if (leftText) ctx.fillText(leftText, 24, H - 18);

    const deltaMs = num(state.deltaMs, NaN);
    if (Number.isFinite(deltaMs)) {
      const secs = deltaMs / 1000;
      ctx.textAlign = 'center';
      ctx.font = '800 34px Arial, sans-serif';
      ctx.fillStyle = secs <= 0 ? '#22c85e' : '#ff4545';
      ctx.fillText((secs > 0 ? '+' : '') + secs.toFixed(2), W / 2, H - 14);
    }

    const fuel = num(state.fuel, NaN);
    if (Number.isFinite(fuel)) {
      ctx.textAlign = 'right';
      ctx.font = '700 24px Arial, sans-serif';
      ctx.fillStyle = palette.dim;
      ctx.fillText(fuel <= 1 ? 'FUEL ' + Math.round(fuel * 100) + '%'
        : 'FUEL ' + fuel.toFixed(0) + 'L', W - 24, H - 18);
    }

    // Throttle / brake traces when the caller supplies them.
    const thr = num(state.throttle, NaN);
    const brk = num(state.brake, NaN);
    if (Number.isFinite(thr) || Number.isFinite(brk)) {
      const tx = 262;
      const tw = 220;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(tx, 252, tw, 9);
      ctx.fillRect(tx, 266, tw, 9);
      if (Number.isFinite(thr)) {
        ctx.fillStyle = '#22c85e';
        ctx.fillRect(tx, 252, tw * clamp01(thr), 9);
      }
      if (Number.isFinite(brk)) {
        ctx.fillStyle = '#ff4545';
        ctx.fillRect(tx, 266, tw * clamp01(brk), 9);
      }
    }
    if (displayTexture) displayTexture.needsUpdate = true;
  }

  // ------------------------------------------------------------------ update
  let lastDraw = -Infinity;
  function update(state) {
    const s = state && typeof state === 'object' ? state : {};
    const rpm = Math.max(0, num(s.rpm, idle));
    const gear = num(s.gear, 0);
    let speedKmh = num(s.speedKmh, NaN);
    if (!Number.isFinite(speedKmh)) {
      const ms = num(s.speedMs, NaN);
      speedKmh = Number.isFinite(ms) ? ms * 3.6 : num(s.speed, 0);
    }
    const rl = Math.max(3000, num(s.redlineRpm, redline));
    const frac = clamp01(rpm / rl);

    // Analogue needles (classic dials / drift aux gauge) — every call.
    const needleAngle = (f) => (135 - 270 * clamp01(f)) * Math.PI / 180;
    if (needles.rpm) needles.rpm.rotation.z = needleAngle(frac);
    if (needles.speed) {
      const top = Math.max(120, num(def.topSpeedKmh, 280));
      needles.speed.rotation.z = needleAngle(Math.abs(speedKmh) / top);
    }
    if (needles.aux) needles.aux.rotation.z = needleAngle(clamp01(num(s.fuel, 0.65)));

    // Shift LEDs — every call, five material tweaks.
    for (let i = 0; i < leds.length; i++) {
      leds[i].emissiveIntensity = frac >= ledThresholds[i] ? 2.2 : 0.05;
    }

    // Canvas redraw at most 10 Hz.
    const t = nowMs();
    if (t - lastDraw < 100) return;
    lastDraw = t;
    drawDisplay(s, rpm, gear, speedKmh, frac);
  }

  // Paint an initial frame so the screen is never blank before first update.
  update({ gear: 0, speedKmh: 0, rpm: idle });

  group.userData = {
    steeringWheel, display, update,
    eye: { x: COCKPIT_EYE.x, y: COCKPIT_EYE.y, z: COCKPIT_EYE.z },
    carClass: cls,
  };
  display.userData = { canvas: made ? made.canvas : null, texture: displayTexture, update };

  return { group, steeringWheel, display, update };
}
