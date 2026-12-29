// particles.js — pooled particle effects for WEB-AC (World team, B4-5).
//
// Five preallocated THREE.Points pools sharing one soft-round sprite texture
// and one small ShaderMaterial (per-point size + RGBA, size attenuation):
//   smoke    white-grey tyre smoke when sliding / drifting / doing a burnout
//   dust     tan dust kicked up on grass / gravel at speed
//   spray    pale rooster-tail spray behind cars in rain at speed
//   sparks   additive orange sparks, spawned via burst(x, y, z, 'sparks')
//   confetti colourful falling confetti, spawned via burst(..., 'confetti')
//
// Total live-particle cap is set by quality: high 2000 / med 1000 / low 400.
// Spawning uses a ring cursor per pool (oldest particle is recycled first),
// all state lives in preallocated typed arrays, and update() performs no
// allocation. Vehicle states follow CONTRACT.md:
//   state   { x, z, heading, vx, vz, speedKmh, slipAngleF, slipAngleR,
//             wheelSpin: [fl, fr, rl, rr], ... }
//   surface { surface: 'asphalt'|'kerb'|'grass'|'gravel'|'pit', grip, ... }
// Heading convention: 0 faces -Z, forward = (sin h, -cos h),
// right = (cos h, sin h). Ground plane is y = 0.
// Every field is read defensively: missing / non-finite values degrade to
// "no emission" rather than throwing.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Small numeric helpers (no allocation, NaN-safe).
// ---------------------------------------------------------------------------

function fin(v, fallback) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Random in [lo, hi).
function rand(lo, hi) {
  return lo + Math.random() * (hi - lo);
}

// ---------------------------------------------------------------------------
// Soft round sprite texture (canvas radial gradient; DataTexture fallback so
// the module also constructs headlessly, e.g. under node).
// ---------------------------------------------------------------------------

function makeSpriteTexture() {
  const size = 64;
  let tex = null;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(
        size / 2, size / 2, 0, size / 2, size / 2, size / 2,
      );
      g.addColorStop(0.0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.72)');
      g.addColorStop(0.68, 'rgba(255,255,255,0.28)');
      g.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      tex = new THREE.CanvasTexture(canvas);
    }
  }
  if (!tex) {
    const data = new Uint8Array(size * size * 4);
    const half = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5 - half) / half;
        const dy = (y + 0.5 - half) / half;
        const d = Math.sqrt(dx * dx + dy * dy);
        const a = d >= 1 ? 0 : Math.pow(1 - d, 1.8);
        const i = (y * size + x) * 4;
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = Math.round(a * 255);
      }
    }
    tex = new THREE.DataTexture(data, size, size);
    tex.needsUpdate = true;
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Shader: per-point world size + RGBA, attenuated by view depth.
// uScale ~= viewportHeightPx / (2 * tan(fovY / 2)); see Particles.resize().
// ---------------------------------------------------------------------------

const VERT = /* glsl */ `
  attribute float aSize;
  attribute vec4 aColor;
  varying vec4 vColor;
  uniform float uScale;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float px = aSize * uScale / max(0.1, -mv.z);
    gl_PointSize = clamp(px, 0.0, 512.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec4 vColor;
  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    vec4 col = vec4(vColor.rgb, vColor.a * tex.a);
    if (col.a < 0.003) discard;
    gl_FragColor = col;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------------------
// One preallocated pool. All per-particle state is in typed arrays; the
// position / colour / size arrays back the BufferAttributes directly.
// ---------------------------------------------------------------------------

class Pool {
  constructor(scene, texture, capacity, opts) {
    this.capacity = Math.max(1, capacity | 0);
    this.gravity = opts.gravity;       // m/s^2, negative = falls
    this.drag = opts.drag;             // 1/s exponential velocity damping
    this.bounce = opts.bounce || 0;    // ground restitution (sparks)
    this.flutter = opts.flutter || 0;  // sideways sway strength (confetti)
    this.maxFall = opts.maxFall || 0;  // terminal fall speed, 0 = none
    this.cursor = 0;
    this.alive = 0;
    this.time = 0;
    this.dirty = false;

    const n = this.capacity;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);   // r, g, b, current alpha
    this.size = new Float32Array(n);      // current world diameter, metres
    this.vel = new Float32Array(n * 3);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n);      // <= 0 means dead
    this.size0 = new Float32Array(n);
    this.size1 = new Float32Array(n);
    this.alpha0 = new Float32Array(n);
    this.gravScale = new Float32Array(n);
    this.seed = new Float32Array(n);
    // Park dead particles far below ground with zero size/alpha.
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -100;

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.pos, 3);
    const colAttr = new THREE.BufferAttribute(this.col, 4);
    const sizeAttr = new THREE.BufferAttribute(this.size, 1);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aSize', sizeAttr);
    this.posAttr = posAttr;
    this.colAttr = colAttr;
    this.sizeAttr = sizeAttr;

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uMap: { value: texture },
        uScale: { value: 800 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false; // particles roam; never cull the pool
    this.points.renderOrder = opts.renderOrder || 10;
    this.points.matrixAutoUpdate = false;
    if (scene && typeof scene.add === 'function') scene.add(this.points);
    this.scene = scene || null;
    this.disposed = false;
  }

  // Spawn (or recycle the oldest slot). Plain scalar args: no allocation.
  spawn(x, y, z, vx, vy, vz, life, size0, size1, r, g, b, alpha, gravScale) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    if (this.life[i] <= 0) this.alive++;
    const i3 = i * 3;
    const i4 = i * 4;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.col[i4] = r;
    this.col[i4 + 1] = g;
    this.col[i4 + 2] = b;
    this.col[i4 + 3] = 0; // alpha ramps in during update()
    this.age[i] = 0;
    this.life[i] = life > 0.01 ? life : 0.01;
    this.size0[i] = size0;
    this.size1[i] = size1;
    this.size[i] = size0;
    this.alpha0[i] = alpha;
    this.gravScale[i] = gravScale;
    this.seed[i] = Math.random() * Math.PI * 2;
    this.dirty = true;
  }

  update(dt) {
    if (this.alive <= 0 && !this.dirty) return;
    this.time += dt;
    const n = this.capacity;
    const dragK = 1 / (1 + this.drag * dt);
    const grav = this.gravity * dt;
    for (let i = 0; i < n; i++) {
      const life = this.life[i];
      if (life <= 0) continue;
      const age = this.age[i] + dt;
      if (age >= life) {
        this.life[i] = 0;
        this.alive--;
        this.col[i * 4 + 3] = 0;
        this.size[i] = 0;
        this.pos[i * 3 + 1] = -100;
        continue;
      }
      this.age[i] = age;
      const i3 = i * 3;
      let vx = this.vel[i3] * dragK;
      let vy = this.vel[i3 + 1] * dragK + grav * this.gravScale[i];
      let vz = this.vel[i3 + 2] * dragK;
      if (this.flutter > 0) {
        // Confetti sway: sinusoidal sideways push, phase per particle.
        const sway = Math.sin(this.time * 6.0 + this.seed[i]) * this.flutter * dt;
        vx += sway;
        vz += Math.cos(this.time * 5.1 + this.seed[i] * 1.7) * this.flutter * dt;
        if (this.maxFall > 0 && vy < -this.maxFall) vy = -this.maxFall;
      }
      let x = this.pos[i3] + vx * dt;
      let y = this.pos[i3 + 1] + vy * dt;
      let z = this.pos[i3 + 2] + vz * dt;
      if (y < 0.03) {
        y = 0.03;
        if (this.bounce > 0 && vy < -0.6) {
          vy = -vy * this.bounce;
          vx *= 0.72;
          vz *= 0.72;
        } else if (vy < 0) {
          vy = 0; // settle / skim along the ground
        }
      }
      this.vel[i3] = vx;
      this.vel[i3 + 1] = vy;
      this.vel[i3 + 2] = vz;
      this.pos[i3] = x;
      this.pos[i3 + 1] = y;
      this.pos[i3 + 2] = z;
      // Size grows size0 -> size1 (ease-out); alpha fades in fast, out slow.
      const t = age / life;
      this.size[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * Math.sqrt(t);
      const fadeIn = t < 0.12 ? t / 0.12 : 1;
      const fadeOut = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      this.col[i * 4 + 3] = this.alpha0[i] * fadeIn * fadeOut;
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.dirty = false;
  }

  clear() {
    this.life.fill(0);
    this.col.fill(0);
    this.size.fill(0);
    for (let i = 0; i < this.capacity; i++) this.pos[i * 3 + 1] = -100;
    this.alive = 0;
    this.cursor = 0;
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.dirty = false;
  }

  setScale(scale) {
    this.material.uniforms.uScale.value = scale;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.scene && typeof this.scene.remove === 'function') {
      this.scene.remove(this.points);
    }
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

// ---------------------------------------------------------------------------
// Weather parsing: accepts 'rain' | 'storm' | 'wet' | 'clear' | ... strings
// or objects like { type, condition, rain, intensity, precipitation,
// wetness }. Returns rain intensity 0..1 (0 = dry).
// ---------------------------------------------------------------------------

function rainIntensity(weather) {
  if (!weather) return 0;
  if (typeof weather === 'string') {
    const s = weather.toLowerCase();
    if (s.indexOf('storm') >= 0 || s.indexOf('heavy') >= 0) return 1;
    if (s.indexOf('rain') >= 0) return 0.75;
    if (s.indexOf('drizzle') >= 0 || s.indexOf('wet') >= 0) return 0.4;
    return 0;
  }
  if (typeof weather === 'object') {
    const label = weather.type || weather.condition || weather.name || weather.kind;
    let base = typeof label === 'string' ? rainIntensity(label) : 0;
    if (weather.rain === true) base = Math.max(base, 0.75);
    else if (typeof weather.rain === 'number') base = Math.max(base, clamp(weather.rain, 0, 1));
    const inten = fin(weather.intensity, NaN);
    if (Number.isFinite(inten)) {
      // Intensity only counts if something says it is actually raining.
      if (base > 0 || weather.rain) base = Math.max(base, clamp(inten, 0, 1));
    }
    const precip = fin(weather.precipitation, NaN);
    if (Number.isFinite(precip) && precip > 0) base = Math.max(base, clamp(precip, 0, 1));
    const wet = fin(weather.wetness, NaN);
    if (Number.isFinite(wet) && wet > 0.55) base = Math.max(base, (wet - 0.55) * 0.9);
    return clamp(base, 0, 1);
  }
  return 0;
}

// Confetti palette (linear-ish vivid colours, RGB triples).
const CONFETTI = [
  0.95, 0.25, 0.30, // red
  0.20, 0.55, 0.95, // blue
  0.25, 0.85, 0.40, // green
  0.98, 0.80, 0.20, // gold
  0.90, 0.40, 0.90, // magenta
  0.25, 0.85, 0.90, // cyan
  0.98, 0.55, 0.20, // orange
  0.95, 0.95, 0.95, // white
];

const MAX_CARS = 64; // emission accumulators are sized for this many cars

export class Particles {
  // opts: { quality: 'high'|'med'|'medium'|'low' } (default 'high').
  // A numeric quality is treated as an explicit total particle cap.
  constructor(scene, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    let quality = o.quality !== undefined ? o.quality : 'high';
    let cap;
    if (typeof quality === 'number' && Number.isFinite(quality)) {
      cap = clamp(Math.round(quality), 40, 8000);
      quality = cap >= 1500 ? 'high' : cap >= 700 ? 'med' : 'low';
    } else {
      const q = String(quality).toLowerCase();
      if (q === 'low') { cap = 400; quality = 'low'; }
      else if (q === 'med' || q === 'medium') { cap = 1000; quality = 'med'; }
      else { cap = 2000; quality = 'high'; }
    }
    this.quality = quality;
    this.capacity = cap;
    // Emission rate scale so smaller pools are not churned to nothing.
    this.rateScale = quality === 'high' ? 1 : quality === 'med' ? 0.62 : 0.34;
    this.scene = scene || null;
    this.disposed = false;

    this.texture = makeSpriteTexture();
    // Pool split of the total cap (sums to 100%).
    this.smoke = new Pool(scene, this.texture, Math.round(cap * 0.36), {
      gravity: 0.55, drag: 1.15, renderOrder: 10, // hot smoke rises, billows
    });
    this.dust = new Pool(scene, this.texture, Math.round(cap * 0.20), {
      gravity: 0.25, drag: 0.9, renderOrder: 10,
    });
    this.spray = new Pool(scene, this.texture, Math.round(cap * 0.26), {
      gravity: -3.2, drag: 0.55, renderOrder: 11, // droplets arc and fall
    });
    this.sparks = new Pool(scene, this.texture, Math.round(cap * 0.06), {
      gravity: -17, drag: 0.25, bounce: 0.45, additive: true, renderOrder: 12,
    });
    this.confetti = new Pool(scene, this.texture, Math.round(cap * 0.12), {
      gravity: -3.4, drag: 1.6, flutter: 2.6, maxFall: 2.1, renderOrder: 13,
    });
    this.pools = [this.smoke, this.dust, this.spray, this.sparks, this.confetti];

    // Per-car fractional emission accumulators + wheel alternation toggles
    // for [smoke, dust, spray]. Preallocated; cars beyond MAX_CARS still
    // share the last slot rather than allocating.
    this.acc = new Float32Array(MAX_CARS * 3);
    this.toggle = new Uint8Array(MAX_CARS * 3);

    if (Number.isFinite(o.pixelScale)) this.setPixelScale(o.pixelScale);
  }

  // Optional: tell the shader the real viewport size so world-sized points
  // are exact. heightPx should include devicePixelRatio. fovY in degrees.
  resize(heightPx, fovYDeg) {
    const h = fin(heightPx, 0);
    if (h <= 0) return;
    const fov = clamp(fin(fovYDeg, 60), 20, 120) * Math.PI / 180;
    this.setPixelScale(h / (2 * Math.tan(fov / 2)));
  }

  setPixelScale(scale) {
    const s = clamp(fin(scale, 800), 50, 8000);
    for (let i = 0; i < this.pools.length; i++) this.pools[i].setScale(s);
  }

  get activeCount() {
    let n = 0;
    for (let i = 0; i < this.pools.length; i++) n += this.pools[i].alive;
    return n;
  }

  // -------------------------------------------------------------------------
  // Per-frame update. states / surfaces are aligned arrays (a single state
  // object is also accepted). weather: see rainIntensity().
  // -------------------------------------------------------------------------
  update(dt, states, surfaces, weather) {
    if (this.disposed) return;
    dt = clamp(fin(dt, 0), 0, 0.05); // clamp tab-switch hitches
    if (dt <= 0) return;

    for (let i = 0; i < this.pools.length; i++) this.pools[i].update(dt);

    const isArr = Array.isArray(states);
    const count = isArr ? states.length : states ? 1 : 0;
    if (count === 0) return;
    const rain = rainIntensity(weather);
    // Share the emission budget when the grid is large.
    const gridScale = count > 10 ? 10 / count : 1;
    const rateMul = this.rateScale * gridScale;

    for (let ci = 0; ci < count; ci++) {
      const st = isArr ? states[ci] : states;
      if (!st || typeof st !== 'object') continue;
      const x = fin(st.x, NaN);
      const z = fin(st.z, NaN);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;

      const surfRaw = Array.isArray(surfaces) ? surfaces[ci] : surfaces;
      const surfName = typeof surfRaw === 'string'
        ? surfRaw
        : surfRaw && typeof surfRaw === 'object' ? surfRaw.surface : null;
      const offRoad = surfName === 'grass' || surfName === 'gravel';

      // Velocity / speed, with fallbacks between the two representations.
      let vx = fin(st.vx, NaN);
      let vz = fin(st.vz, NaN);
      let speed = fin(st.speedKmh, NaN);
      speed = Number.isFinite(speed) ? Math.abs(speed) / 3.6 : NaN;
      let heading = fin(st.heading, NaN);
      if (!Number.isFinite(heading)) {
        heading = Number.isFinite(vx) && Number.isFinite(vz) && (vx !== 0 || vz !== 0)
          ? Math.atan2(vx, -vz)
          : 0;
      }
      const fx = Math.sin(heading);   // forward
      const fz = -Math.cos(heading);
      const rx = Math.cos(heading);   // right
      const rz = Math.sin(heading);
      if (!Number.isFinite(vx) || !Number.isFinite(vz)) {
        const s = Number.isFinite(speed) ? speed : 0;
        vx = fx * s;
        vz = fz * s;
      }
      if (!Number.isFinite(speed)) speed = Math.sqrt(vx * vx + vz * vz);
      const vFwd = vx * fx + vz * fz;   // signed forward speed
      const vLat = vx * rx + vz * rz;   // signed lateral speed

      const slot = (ci < MAX_CARS ? ci : MAX_CARS - 1) * 3;

      // --- Tyre smoke: sliding (slip angles / drift angle) or burnout ---
      let smokeI = 0;
      let frontAxle = false;
      const slipF = Math.abs(fin(st.slipAngleF, 0));
      const slipR = Math.abs(fin(st.slipAngleR, 0));
      const slip = Math.max(slipF, slipR);
      if (speed > 6 && slip > 0.10) {
        smokeI = clamp((slip - 0.10) / 0.32, 0, 1);
        frontAxle = slipF > slipR + 0.08;
      }
      if (speed > 7 && vFwd > 3) {
        // Drift angle of the velocity vector vs. where the car points.
        const drift = Math.atan2(Math.abs(vLat), vFwd);
        if (drift > 0.13) {
          smokeI = Math.max(smokeI, clamp((drift - 0.13) / 0.30, 0, 1));
        }
      }
      // Burnout / wheelspin: tyre surface speed well above road speed.
      // wheelSpin is assumed rad/s (tyre radius ~0.33 m); small normalised
      // values simply never reach the threshold, so this stays safe.
      const ws = st.wheelSpin;
      if (Array.isArray(ws) && ws.length >= 4) {
        const spinF = (Math.abs(fin(ws[0], 0)) + Math.abs(fin(ws[1], 0))) * 0.5 * 0.33;
        const spinR = (Math.abs(fin(ws[2], 0)) + Math.abs(fin(ws[3], 0))) * 0.5 * 0.33;
        const excessF = spinF - Math.max(vFwd, 0);
        const excessR = spinR - Math.max(vFwd, 0);
        const excess = Math.max(excessF, excessR);
        if (excess > 3.5) {
          const bi = clamp((excess - 3.5) / 14, 0.25, 1);
          if (bi > smokeI) {
            smokeI = bi;
            frontAxle = excessF > excessR;
          }
        }
      }
      if (offRoad) smokeI *= 0.2; // dust takes over off the asphalt
      this.emitSmoke(slot, dt, smokeI * 95 * rateMul, x, z, fx, fz, rx, rz,
        vx, vz, frontAxle, smokeI);

      // --- Dust on grass / gravel ---
      let dustRate = 0;
      if (offRoad && speed > 5) {
        const base = surfName === 'gravel' ? 85 : 65;
        dustRate = base * clamp((speed - 5) / 22, 0.15, 1) * rateMul;
      }
      this.emitDust(slot + 1, dt, dustRate, x, z, fx, fz, rx, rz, vx, vz,
        surfName === 'gravel');

      // --- Rain spray behind the car ---
      let sprayRate = 0;
      if (rain > 0 && speed > 9) {
        sprayRate = 120 * rain * clamp((speed - 9) / 26, 0.1, 1) * rateMul;
      }
      this.emitSpray(slot + 2, dt, sprayRate, x, z, fx, fz, rx, rz, vx, vz, speed);
    }
  }

  // Shared accumulator step: returns how many particles to spawn this frame
  // for accumulator `idx` at `rate` particles/second.
  take(idx, dt, rate) {
    if (rate <= 0) {
      this.acc[idx] = 0;
      return 0;
    }
    let a = this.acc[idx] + rate * dt;
    let n = Math.floor(a);
    a -= n;
    if (n > 16) { n = 16; a = 0; } // never dump a backlog in one frame
    this.acc[idx] = a;
    return n;
  }

  emitSmoke(idx, dt, rate, x, z, fx, fz, rx, rz, vx, vz, frontAxle, intensity) {
    const n = this.take(idx, dt, rate);
    const axle = frontAxle ? 1.35 : -1.35;
    for (let k = 0; k < n; k++) {
      const side = (this.toggle[idx] ^= 1) ? 0.82 : -0.82;
      const px = x + fx * axle + rx * side + rand(-0.15, 0.15);
      const pz = z + fz * axle + rz * side + rand(-0.15, 0.15);
      const grey = rand(0.72, 0.94);
      this.smoke.spawn(
        px, rand(0.10, 0.30), pz,
        vx * 0.28 + rand(-0.7, 0.7) - fx * rand(0, 1.2),
        rand(0.7, 1.9),
        vz * 0.28 + rand(-0.7, 0.7) - fz * rand(0, 1.2),
        rand(0.9, 1.9),
        rand(0.45, 0.8), rand(1.7, 2.7),
        grey, grey, grey * rand(0.97, 1.02),
        0.16 + 0.30 * clamp(intensity, 0, 1),
        rand(0.7, 1.3),
      );
    }
  }

  emitDust(idx, dt, rate, x, z, fx, fz, rx, rz, vx, vz, gravel) {
    const n = this.take(idx, dt, rate);
    for (let k = 0; k < n; k++) {
      const side = (this.toggle[idx] ^= 1) ? 0.82 : -0.82;
      const px = x - fx * 1.35 + rx * side + rand(-0.2, 0.2);
      const pz = z - fz * 1.35 + rz * side + rand(-0.2, 0.2);
      // Tan for grass, paler grey-tan for gravel.
      const shade = rand(0.85, 1.12);
      const r = (gravel ? 0.68 : 0.63) * shade;
      const g = (gravel ? 0.61 : 0.54) * shade;
      const b = (gravel ? 0.49 : 0.36) * shade;
      this.dust.spawn(
        px, rand(0.10, 0.35), pz,
        vx * 0.32 + rand(-0.9, 0.9) - fx * rand(0.5, 2.0),
        rand(0.8, 2.4),
        vz * 0.32 + rand(-0.9, 0.9) - fz * rand(0.5, 2.0),
        rand(1.0, 2.3),
        rand(0.55, 0.95), rand(2.0, 3.2),
        r, g, b,
        rand(0.20, 0.34),
        rand(0.6, 1.2),
      );
    }
  }

  emitSpray(idx, dt, rate, x, z, fx, fz, rx, rz, vx, vz, speed) {
    const n = this.take(idx, dt, rate);
    for (let k = 0; k < n; k++) {
      // Alternate rear wheels, every third particle from the centre rear.
      const t = (this.toggle[idx] = (this.toggle[idx] + 1) % 3);
      const side = t === 0 ? -0.82 : t === 1 ? 0.82 : rand(-0.4, 0.4);
      const px = x - fx * 1.85 + rx * side + rand(-0.15, 0.15);
      const pz = z - fz * 1.85 + rz * side + rand(-0.15, 0.15);
      const back = 2.0 + speed * rand(0.10, 0.22);
      const pale = rand(0.85, 1.05);
      this.spray.spawn(
        px, rand(0.08, 0.30), pz,
        vx * 0.30 - fx * back + rx * rand(-1.4, 1.4),
        rand(1.2, 3.6) + speed * 0.04,
        vz * 0.30 - fz * back + rz * rand(-1.4, 1.4),
        rand(0.45, 1.05),
        rand(0.35, 0.65), rand(1.0, 1.7),
        0.76 * pale, 0.83 * pale, 0.92 * pale,
        rand(0.18, 0.34),
        rand(0.8, 1.25),
      );
    }
  }

  // -------------------------------------------------------------------------
  // One-shot bursts. kind: 'sparks' (collision; aliases 'spark', 'impact',
  // 'collision') or 'confetti' (finish). 'smoke' / 'dust' / 'spray' puffs
  // are also accepted. count is optional. Returns particles spawned.
  // -------------------------------------------------------------------------
  burst(x, y, z, kind, count) {
    if (this.disposed) return 0;
    x = fin(x, 0);
    y = fin(y, 0.4);
    z = fin(z, 0);
    const k = typeof kind === 'string' ? kind.toLowerCase() : '';

    if (k === 'sparks' || k === 'spark' || k === 'impact' || k === 'collision') {
      const n = clamp(Math.round(fin(count, 28)), 0, this.sparks.capacity);
      for (let i = 0; i < n; i++) {
        // Random direction, biased upward, fast and short-lived.
        const theta = Math.random() * Math.PI * 2;
        const up = rand(-0.15, 1.0);
        const horiz = Math.sqrt(Math.max(0, 1 - up * up * 0.6));
        const spd = rand(2.5, 11);
        const heat = Math.random(); // 0 = deep orange, 1 = near-white
        this.sparks.spawn(
          x + rand(-0.1, 0.1), Math.max(0.05, y + rand(-0.1, 0.1)), z + rand(-0.1, 0.1),
          Math.cos(theta) * horiz * spd,
          up * spd * 0.85 + rand(0.5, 2.0),
          Math.sin(theta) * horiz * spd,
          rand(0.25, 0.85),
          rand(0.05, 0.10), 0.015,
          1.0, 0.45 + 0.5 * heat, 0.12 + 0.65 * heat * heat,
          rand(0.75, 1.0),
          rand(0.85, 1.15),
        );
      }
      return n;
    }

    if (k === 'confetti') {
      const n = clamp(Math.round(fin(count, 140)), 0, this.confetti.capacity);
      for (let i = 0; i < n; i++) {
        const theta = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * 2.6;
        const c = ((Math.random() * 8) | 0) * 3;
        this.confetti.spawn(
          x + Math.cos(theta) * rad,
          Math.max(0.4, y) + rand(0, 1.2),
          z + Math.sin(theta) * rad,
          Math.cos(theta) * rand(0.5, 3.2),
          rand(3.5, 8.5),
          Math.sin(theta) * rand(0.5, 3.2),
          rand(2.6, 4.6),
          rand(0.11, 0.20), rand(0.11, 0.20),
          CONFETTI[c], CONFETTI[c + 1], CONFETTI[c + 2],
          0.95,
          rand(0.75, 1.25),
        );
      }
      return n;
    }

    if (k === 'smoke' || k === 'dust' || k === 'spray') {
      const pool = k === 'smoke' ? this.smoke : k === 'dust' ? this.dust : this.spray;
      const n = clamp(Math.round(fin(count, 24)), 0, pool.capacity);
      for (let i = 0; i < n; i++) {
        const theta = Math.random() * Math.PI * 2;
        const spd = rand(0.4, 2.4);
        const shade = rand(0.8, 1.05);
        const r = (k === 'dust' ? 0.64 : k === 'spray' ? 0.78 : 0.85) * shade;
        const g = (k === 'dust' ? 0.55 : k === 'spray' ? 0.85 : 0.85) * shade;
        const b = (k === 'dust' ? 0.38 : k === 'spray' ? 0.93 : 0.86) * shade;
        pool.spawn(
          x + rand(-0.3, 0.3), Math.max(0.1, y + rand(-0.15, 0.3)), z + rand(-0.3, 0.3),
          Math.cos(theta) * spd, rand(0.6, 2.2), Math.sin(theta) * spd,
          rand(0.8, 1.8),
          rand(0.5, 0.9), rand(1.8, 2.8),
          r, g, b,
          rand(0.22, 0.4),
          1,
        );
      }
      return n;
    }

    return 0; // unknown kind: ignore rather than throw
  }

  clear() {
    for (let i = 0; i < this.pools.length; i++) this.pools[i].clear();
    this.acc.fill(0);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (let i = 0; i < this.pools.length; i++) this.pools[i].dispose();
    this.texture.dispose();
  }
}

export default Particles;
