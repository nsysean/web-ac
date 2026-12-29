// skidmarks.js — tyre marks (ribbon strips) + tyre smoke puffs. World team (B4).
//
// API (CONTRACT.md):
//   const fx = new Skidmarks(scene, { quality: 'high' });   // quality: low|medium|high|ultra (or 0..3)
//   fx.update(dt, states, surfaces?);  // states: vehicle state or array of them (player + AI)
//   fx.clear();                        // wipe all marks + smoke (race restart / teleport grid)
//   fx.dispose();                      // remove from scene, free GPU resources
// Extra: fx.group, fx.stats -> { capacity, segmentsWritten, smokeAlive, smokeCapacity }
//
// State fields read (all optional except x/z/heading):
//   { x, z, heading, vx, vz, speedKmh, slipAngleF, slipAngleR, wheelSpin:[fl,fr,rl,rr],
//     gLat, wheelbaseM, trackM, tyreWidthM, tyreRadiusM, surface }
// Conventions / assumptions:
//   - heading is a Y rotation, car nose = local -Z (forward = (-sin h, -cos h),
//     right = (cos h, -sin h)). Wheelbase ~2.7 m, track ~1.6 m unless the state overrides.
//   - slipAngleF/R in radians (values > 1.2 are treated as degrees, defensively).
//   - wheelSpin may be angular velocity (rad/s) or linear tyre speed (m/s): whichever
//     interpretation is closer to rolling is used, so lockup (~0) and wheelspin (>> road
//     speed) are detected under either unit. If every wheel reports <= 2.5 while moving,
//     the values are treated as slip ratios instead.
//   - surfaces (optional) parallels states: a surface sample {surface:'asphalt'|...}, a bare
//     string, one sample/string for all cars, an array of 4 per-wheel samples per car, or a
//     function (state, index) -> sample. Missing surface = asphalt. Marks are laid only on
//     asphalt/kerb; smoke on grass/gravel becomes tinted dust.
//
// Behaviour: a wheel lays marks when speed > 15 km/h and (|slip angle| > ~6 deg, or
// wheelspin/lockup inferred from wheelSpin vs road speed). Alpha scales with slip/spin
// intensity. Marks sit at y = 0.02 with polygonOffset + depthWrite off (no z-fighting),
// fade out slowly over their lifetime, and are ring-overwritten oldest-first.
// Smoke: capped sprite pool, puffs spawn at sliding wheels, rise + expand + fade.
//
// Performance: one preallocated BufferGeometry (ring buffer, cap by quality), one draw call
// for all marks of all cars; sprite pool preallocated. update() performs no heap allocation
// in the hot loop (scratch fields + reused records only; buffer uploads use update ranges).

import * as THREE from 'three';

// quality -> [max mark segments (quads, all cars/wheels), max smoke sprites]
const QUALITY_CAPS = {
  low: [1200, 24],
  medium: [2500, 48],
  high: [4000, 72],
  ultra: [8000, 120],
};
const QUALITY_BY_INDEX = ['low', 'medium', 'high', 'ultra'];

const SURFACE_ASPHALT = 0;
const SURFACE_KERB = 1;
const SURFACE_OTHER = 2; // grass / gravel / pit / unknown-named: no marks

const MIN_MARK_SPEED_KMH = 15;
const SLIP_START_DEG = 6;    // marks begin
const SLIP_FULL_DEG = 18;    // full darkness
const SPIN_RATIO_START = 1.35; // wheel/road speed ratio: wheelspin begins
const LOCK_RATIO_START = 0.55; // wheel/road speed ratio: lockup begins
const RAD2DEG = 180 / Math.PI;

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function smoothstep(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Resolve a surface sample / string / undefined to a SURFACE_* code. No allocation.
function surfaceCode(sample) {
  if (sample == null) return SURFACE_ASPHALT; // unknown -> assume tarmac
  const name = typeof sample === 'string' ? sample : sample.surface;
  if (name == null) return SURFACE_ASPHALT;
  if (name === 'asphalt' || name === 'tarmac' || name === 'road') return SURFACE_ASPHALT;
  if (name === 'kerb' || name === 'curb' || name === 'rumble') return SURFACE_KERB;
  return SURFACE_OTHER;
}

// Soft-edged strip texture: white RGB, alpha feathered across U (tyre width).
function makeStripTexture() {
  const w = 64;
  const data = new Uint8Array(w * 4);
  for (let i = 0; i < w; i++) {
    const u = i / (w - 1);
    const a = Math.pow(Math.sin(Math.PI * u), 0.65); // 0 at edges, 1 in the middle
    const o = i * 4;
    data[o] = 255; data[o + 1] = 255; data[o + 2] = 255;
    data[o + 3] = Math.round(255 * a);
  }
  const tex = new THREE.DataTexture(data, w, 1, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Puffy smoke sprite texture: a few overlapping radial blobs on a canvas when a DOM is
// available, otherwise a computed radial-gradient DataTexture (headless / node).
function makeSmokeTexture() {
  if (typeof document !== 'undefined' && document.createElement) {
    try {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      // Deterministic blob layout (no Math.random: same texture every load).
      const blobs = [
        [0.50, 0.50, 0.46, 0.55], [0.36, 0.42, 0.30, 0.45], [0.64, 0.44, 0.32, 0.45],
        [0.44, 0.64, 0.30, 0.40], [0.62, 0.62, 0.28, 0.40], [0.50, 0.34, 0.26, 0.35],
      ];
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const cx = b[0] * size, cy = b[1] * size, r = b[2] * size;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, 'rgba(255,255,255,' + b[3] + ')');
        grad.addColorStop(0.55, 'rgba(255,255,255,' + (b[3] * 0.45) + ')');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    } catch (e) { /* fall through to DataTexture */ }
  }
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x / (size - 1)) * 2 - 1;
      const dy = (y / (size - 1)) * 2 - 1;
      const d = Math.sqrt(dx * dx + dy * dy);
      const a = clamp01(1 - d);
      const o = (y * size + x) * 4;
      data[o] = 255; data[o + 1] = 255; data[o + 2] = 255;
      data[o + 3] = Math.round(255 * a * a * (3 - 2 * a) * 0.8);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// One reusable per-wheel tracking record (anchor = last laid strip point).
function makeWheelRecord() {
  return {
    hasAnchor: false, active: false,
    ax: 0, az: 0, aAlpha: 0,     // anchor position + its vertex alpha
    lx: 0, lz: 0,                // last seen wheel position (teleport detection)
    smokeAcc: 0,                 // fractional smoke spawns owed
  };
}
function makeCarRecord() {
  return { ref: null, wheels: [makeWheelRecord(), makeWheelRecord(), makeWheelRecord(), makeWheelRecord()] };
}

export class Skidmarks {
  // opts: { quality, maxSegments, maxSmoke, smoke=true, marks=true, y=0.02,
  //         tyreWidthM=0.29, tyreRadiusM=0.33, wheelbaseM=2.7, trackM=1.6,
  //         markLifetimeS=120 (fade starts at 40% of this), minSegmentM=0.3 }
  constructor(scene, opts = {}) {
    let quality = opts.quality != null ? opts.quality : 'high';
    if (typeof quality === 'number') quality = QUALITY_BY_INDEX[clamp(quality | 0, 0, 3)];
    if (quality === 'med') quality = 'medium';
    const caps = QUALITY_CAPS[quality] || QUALITY_CAPS.high;

    this.capacity = clamp(Math.round(opts.maxSegments != null ? opts.maxSegments : caps[0]), 256, 20000);
    this.smokeCapacity = opts.smoke === false ? 0
      : clamp(Math.round(opts.maxSmoke != null ? opts.maxSmoke : caps[1]), 0, 256);
    this.marksEnabled = opts.marks !== false;
    this.y = opts.y != null ? opts.y : 0.02;
    this.tyreWidthM = opts.tyreWidthM != null ? opts.tyreWidthM : 0.29;
    this.tyreRadiusM = opts.tyreRadiusM != null ? opts.tyreRadiusM : 0.33;
    this.wheelbaseM = opts.wheelbaseM != null ? opts.wheelbaseM : 2.7;
    this.trackM = opts.trackM != null ? opts.trackM : 1.6;
    this.markLifetimeS = opts.markLifetimeS != null ? opts.markLifetimeS : 120;
    this.minSegmentM = opts.minSegmentM != null ? opts.minSegmentM : 0.3;
    this.maxSegmentM = 5; // longer jump = teleport / huge frame: restart the strip

    this._time = 0;
    this._cursor = 0;          // next ring segment to write
    this._written = 0;         // total segments ever written (stats / wrap check)
    this._fadeTimer = 0;
    this._fadeDirty = false;   // fade pass changed alphas: full colour upload needed
    this._dirtyA0 = -1; this._dirtyA1 = -1; // dirty segment runs this frame (<=2, ring wrap)
    this._dirtyB0 = -1; this._dirtyB1 = -1;
    this._disposed = false;

    this.group = new THREE.Group();
    this.group.name = 'skidmarks';
    this.group.matrixAutoUpdate = false;

    // ---- mark ribbon geometry (preallocated ring buffer) ----
    const cap = this.capacity;
    this._positions = new Float32Array(cap * 4 * 3);
    this._colors = new Float32Array(cap * 4 * 4); // RGBA vertex colours (alpha = intensity)
    const uvs = new Float32Array(cap * 4 * 2);
    for (let s = 0; s < cap; s++) {
      const v = s * 4;
      // verts: 0 prev-left, 1 prev-right, 2 curr-right, 3 curr-left; U across the tyre
      uvs[(v + 0) * 2] = 0; uvs[(v + 0) * 2 + 1] = 0;
      uvs[(v + 1) * 2] = 1; uvs[(v + 1) * 2 + 1] = 0;
      uvs[(v + 2) * 2] = 1; uvs[(v + 2) * 2 + 1] = 1;
      uvs[(v + 3) * 2] = 0; uvs[(v + 3) * 2 + 1] = 1;
      for (let k = 0; k < 4; k++) {
        const c = (v + k) * 4;
        this._colors[c] = 0.015; this._colors[c + 1] = 0.015; this._colors[c + 2] = 0.02;
        this._colors[c + 3] = 0; // invisible until written
      }
    }
    const IndexArray = cap * 4 > 65535 ? Uint32Array : Uint16Array;
    const indices = new IndexArray(cap * 6);
    for (let s = 0; s < cap; s++) {
      const v = s * 4, i = s * 6;
      indices[i] = v; indices[i + 1] = v + 1; indices[i + 2] = v + 2;
      indices[i + 3] = v; indices[i + 4] = v + 2; indices[i + 5] = v + 3;
    }
    this._birth = new Float32Array(cap).fill(-1e9);
    this._baseAlphaPrev = new Float32Array(cap);
    this._baseAlphaCurr = new Float32Array(cap);
    this._fadeFactor = new Float32Array(cap).fill(1);

    const geo = new THREE.BufferGeometry();
    this._posAttr = new THREE.BufferAttribute(this._positions, 3);
    this._posAttr.setUsage(THREE.DynamicDrawUsage);
    this._colAttr = new THREE.BufferAttribute(this._colors, 4);
    this._colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this._posAttr);
    geo.setAttribute('color', this._colAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1e6);
    this._geometry = geo;

    this._stripTexture = makeStripTexture();
    this._material = new THREE.MeshBasicMaterial({
      map: this._stripTexture,       // alpha feather across tyre width
      vertexColors: true,            // RGBA: dark rubber, alpha = slip intensity x fade
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this._material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1; // after opaque road, before smoke
    this.mesh.matrixAutoUpdate = false;
    this.group.add(this.mesh);

    // ---- smoke sprite pool (preallocated, round-robin reuse = oldest first) ----
    this._smokeTexture = this.smokeCapacity > 0 ? makeSmokeTexture() : null;
    this._puffs = [];
    this._puffCursor = 0;
    this._smokeAlive = 0;
    for (let i = 0; i < this.smokeCapacity; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this._smokeTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        rotation: 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 2;
      sprite.frustumCulled = false;
      this.group.add(sprite);
      this._puffs.push({
        sprite, mat, alive: false,
        age: 0, life: 1, vx: 0, vy: 0, vz: 0,
        size0: 0.6, grow: 1.6, peak: 0.25, rotVel: 0,
      });
    }

    // Per-car wheel tracking records; 16 preallocated (full grid), grows only if exceeded.
    this._cars = [];
    for (let i = 0; i < 16; i++) this._cars.push(makeCarRecord());

    if (scene && scene.add) scene.add(this.group);
  }

  get stats() {
    return {
      capacity: this.capacity,
      segmentsWritten: this._written,
      smokeAlive: this._smokeAlive,
      smokeCapacity: this.smokeCapacity,
    };
  }

  // dt seconds; states: state | state[]; surfaces: see header. No allocation in here.
  update(dt, states, surfaces) {
    if (this._disposed || states == null) return;
    const step = clamp(dt || 0, 0, 0.25); // tab-switch guard for smoke/fade clocks
    this._time += step;
    this._dirtyA0 = -1; this._dirtyB0 = -1;
    this._fadeDirty = false;

    this._fadePass(step);
    this._updateSmoke(step);

    const isArray = Array.isArray(states);
    const count = isArray ? states.length : 1;
    for (let i = 0; i < count; i++) {
      const state = isArray ? states[i] : states;
      if (state == null) continue;
      this._updateCar(step, i, state, surfaces);
    }
    this._flushDirty();
  }

  clear() {
    if (this._disposed) return;
    for (let s = 0; s < this.capacity; s++) {
      this._birth[s] = -1e9;
      this._baseAlphaPrev[s] = 0;
      this._baseAlphaCurr[s] = 0;
      this._fadeFactor[s] = 1;
      const c = s * 16;
      this._colors[c + 3] = 0; this._colors[c + 7] = 0;
      this._colors[c + 11] = 0; this._colors[c + 15] = 0;
    }
    this._cursor = 0;
    this._written = 0;
    for (let i = 0; i < this._cars.length; i++) {
      this._cars[i].ref = null;
      for (let w = 0; w < 4; w++) {
        this._cars[i].wheels[w].hasAnchor = false;
        this._cars[i].wheels[w].active = false;
        this._cars[i].wheels[w].smokeAcc = 0;
      }
    }
    for (let i = 0; i < this._puffs.length; i++) {
      this._puffs[i].alive = false;
      this._puffs[i].sprite.visible = false;
      this._puffs[i].mat.opacity = 0;
    }
    this._smokeAlive = 0;
    // Full upload next render: drop any pending partial ranges first.
    if (this._posAttr.updateRanges) this._posAttr.updateRanges.length = 0;
    if (this._colAttr.updateRanges) this._colAttr.updateRanges.length = 0;
    this._colAttr.needsUpdate = true;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this.group.parent) this.group.parent.remove(this.group);
    this._geometry.dispose();
    this._material.dispose();
    this._stripTexture.dispose();
    for (let i = 0; i < this._puffs.length; i++) this._puffs[i].mat.dispose();
    if (this._smokeTexture) this._smokeTexture.dispose();
    this._puffs.length = 0;
    this._cars.length = 0;
  }

  // ---- internals ---------------------------------------------------------

  _updateCar(dt, index, state, surfaces) {
    while (index >= this._cars.length) this._cars.push(makeCarRecord());
    const car = this._cars[index];
    if (car.ref !== state) { // new entry in this slot (new race / respawn): restart strips
      car.ref = state;
      for (let w = 0; w < 4; w++) {
        car.wheels[w].hasAnchor = false;
        car.wheels[w].active = false;
        car.wheels[w].smokeAcc = 0;
      }
    }

    const heading = state.heading || 0;
    const sinH = Math.sin(heading), cosH = Math.cos(heading);
    // forward (nose -Z): (-sinH, -cosH); right (+X): (cosH, -sinH)
    const wheelbase = state.wheelbaseM != null ? state.wheelbaseM : this.wheelbaseM;
    const track = state.trackM != null ? state.trackM : this.trackM;
    const halfBase = wheelbase * 0.5, halfTrack = track * 0.5;
    const tyreWidth = state.tyreWidthM != null ? state.tyreWidthM : this.tyreWidthM;
    const tyreRadius = state.tyreRadiusM != null ? state.tyreRadiusM : this.tyreRadiusM;

    let speedKmh = state.speedKmh;
    if (speedKmh == null) {
      const vx = state.vx || 0, vz = state.vz || 0;
      speedKmh = Math.sqrt(vx * vx + vz * vz) * 3.6;
    }
    const speedMs = Math.abs(speedKmh) / 3.6;
    const fastEnough = Math.abs(speedKmh) > MIN_MARK_SPEED_KMH;
    // Car velocity for smoke drift (smoke mostly stays where it was made).
    const carVx = state.vx != null ? state.vx : -sinH * speedMs;
    const carVz = state.vz != null ? state.vz : -cosH * speedMs;

    // Slip angles per axle, degrees. Fall back to gLat if the physics build omits them.
    let slipF = state.slipAngleF, slipR = state.slipAngleR;
    if (slipF == null && slipR == null) {
      if (state.slipAngle != null) { slipF = state.slipAngle; slipR = state.slipAngle; }
      else if (state.gLat != null) {
        const equiv = Math.max(0, (Math.abs(state.gLat) - 0.9) * 14); // rough deg past ~0.9 g
        slipF = equiv; slipR = equiv;
      } else { slipF = 0; slipR = 0; }
    }
    if (slipF == null) slipF = slipR;
    if (slipR == null) slipR = slipF;
    if (Math.abs(slipF) <= 1.2) slipF *= RAD2DEG; // radians -> degrees (deg input passes through)
    if (Math.abs(slipR) <= 1.2) slipR *= RAD2DEG;
    const slipDegF = Math.abs(slipF), slipDegR = Math.abs(slipR);

    // wheelSpin mode: all-tiny values at speed = slip ratios, else rad/s-or-m/s per wheel.
    const spin = state.wheelSpin;
    let spinIsRatio = false;
    if (spin && fastEnough) {
      let maxSpin = 0;
      for (let w = 0; w < 4; w++) {
        const a = Math.abs(spin[w] || 0);
        if (a > maxSpin) maxSpin = a;
      }
      spinIsRatio = maxSpin > 0 && maxSpin <= 2.5;
    }

    // Surface for this car (per-wheel arrays handled inside the wheel loop).
    let carSurface = null;
    if (surfaces != null) {
      if (typeof surfaces === 'function') carSurface = surfaces(state, index);
      else if (Array.isArray(surfaces)) carSurface = surfaces[index];
      else carSurface = surfaces;
    }
    if (carSurface == null && state.surface != null) carSurface = state.surface;
    const carSurfaceIsPerWheel = Array.isArray(carSurface);

    for (let w = 0; w < 4; w++) {
      const front = w < 2;
      const left = (w & 1) === 0;
      // Local wheel offset: x = +/-halfTrack, z = -halfBase (front, nose -Z) / +halfBase.
      const lx = left ? -halfTrack : halfTrack;
      const lz = front ? -halfBase : halfBase;
      const wx = state.x + cosH * lx + sinH * lz;
      const wz = state.z - sinH * lx + cosH * lz;

      const code = surfaceCode(carSurfaceIsPerWheel ? carSurface[w] : carSurface);
      const surfaceOk = code === SURFACE_ASPHALT || code === SURFACE_KERB;

      // --- intensity 0..1 from slip angle and/or wheelspin-lockup ---
      const slipDeg = front ? slipDegF : slipDegR;
      let intensity = smoothstep(SLIP_START_DEG, SLIP_FULL_DEG, slipDeg);
      let spinIntensity = 0;
      if (spin && spin[w] != null && speedMs > 1) {
        spinIntensity = this._spinIntensity(spin[w], speedMs, tyreRadius, spinIsRatio);
        if (spinIntensity > intensity) intensity = spinIntensity;
      } else if (spin && spin[w] != null && Math.abs(spin[w]) > 2.5) {
        // Stationary burnout: no road speed to ratio against, judge absolute wheel
        // speed (conservative rad/s reading). Smoke only; marks still need >15 km/h.
        spinIntensity = clamp01((Math.abs(spin[w]) * tyreRadius - 2) / 8);
        if (spinIntensity > intensity) intensity = spinIntensity;
      }
      const sliding = slipDeg > SLIP_START_DEG || spinIntensity > 0;
      const marking = this.marksEnabled && fastEnough && surfaceOk && sliding;
      let alpha = (0.30 + 0.55 * intensity) * (code === SURFACE_KERB ? 0.7 : 1);

      this._updateWheelMark(car.wheels[w], wx, wz, marking, surfaceOk, alpha,
        front ? tyreWidth : tyreWidth * 1.12);

      // --- smoke / dust: strong slide at speed, or a proper burnout even if slow ---
      if (this.smokeCapacity > 0 && intensity > 0.22 &&
          (fastEnough || spinIntensity > 0.45)) {
        const rec = car.wheels[w];
        rec.smokeAcc += dt * (6 + 16 * intensity); // puffs/sec for this wheel
        while (rec.smokeAcc >= 1) {
          rec.smokeAcc -= 1;
          this._spawnPuff(wx, wz, carVx, carVz, intensity, code,
            carSurfaceIsPerWheel || carSurface != null ? (carSurfaceIsPerWheel ? carSurface[w] : carSurface) : null);
        }
      } else {
        car.wheels[w].smokeAcc = 0;
      }
    }
  }

  // 0 = rolling normally; >0 = wheelspin or lockup, scaled to 1 at extremes.
  _spinIntensity(spinValue, speedMs, tyreRadius, spinIsRatio) {
    const a = Math.abs(spinValue);
    if (spinIsRatio) {
      // Slip ratio: ~0 rolling, |ratio| > ~0.22 = spinning / locking.
      return clamp01((a - 0.22) / 0.55);
    }
    if (a < 1e-4) return 1; // dead-stopped wheel while the car moves: full lockup
    // Pick the unit interpretation (m/s vs rad/s) closer to rolling, then judge that ratio.
    const rLinear = a / speedMs;
    const rAngular = (a * tyreRadius) / speedMs;
    const devLinear = Math.abs(Math.log(Math.max(rLinear, 1e-4)));
    const devAngular = Math.abs(Math.log(Math.max(rAngular, 1e-4)));
    const ratio = devLinear <= devAngular ? rLinear : rAngular;
    if (ratio > SPIN_RATIO_START) return clamp01((ratio - SPIN_RATIO_START) / 1.1);
    if (ratio < LOCK_RATIO_START) return clamp01((LOCK_RATIO_START - ratio) / LOCK_RATIO_START);
    return 0;
  }

  _updateWheelMark(rec, wx, wz, marking, surfaceOk, alpha, width) {
    if (!rec.hasAnchor) {
      rec.hasAnchor = true;
      rec.ax = wx; rec.az = wz; rec.lx = wx; rec.lz = wz;
      rec.active = marking;
      rec.aAlpha = alpha * 0.35; // soft strip start
      return;
    }
    const jumpX = wx - rec.lx, jumpZ = wz - rec.lz;
    rec.lx = wx; rec.lz = wz;
    if (jumpX * jumpX + jumpZ * jumpZ > this.maxSegmentM * this.maxSegmentM) {
      // Teleport / respawn / huge hitch: never bridge a quad across the jump.
      rec.ax = wx; rec.az = wz;
      rec.active = marking;
      rec.aAlpha = alpha * 0.35;
      return;
    }

    const dx = wx - rec.ax, dz = wz - rec.az;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (marking) {
      if (!rec.active) {
        rec.active = true;
        rec.ax = wx; rec.az = wz;
        rec.aAlpha = alpha * 0.35;
      } else if (dist >= this.minSegmentM) {
        this._emitQuad(rec.ax, rec.az, wx, wz, rec.aAlpha, alpha, width);
        rec.ax = wx; rec.az = wz;
        rec.aAlpha = alpha;
      } else if (alpha * 0.6 > rec.aAlpha) {
        rec.aAlpha = alpha * 0.6; // still accumulating length: deepen the pending start
      }
    } else {
      // Slide ended on tarmac: one tapering quad so the strip doesn't stop dead.
      if (rec.active && surfaceOk && dist >= this.minSegmentM * 0.5) {
        this._emitQuad(rec.ax, rec.az, wx, wz, rec.aAlpha, 0, width);
      }
      rec.active = false;
      rec.ax = wx; rec.az = wz;
      rec.aAlpha = 0;
    }
  }

  // Write one quad (prev -> curr) into the ring buffer, overwriting the oldest segment.
  _emitQuad(x0, z0, x1, z1, alpha0, alpha1, width) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len < 1e-5) return;
    // Perpendicular to travel (correct width direction even mid-drift).
    const px = (-dz / len) * width * 0.5;
    const pz = (dx / len) * width * 0.5;
    const y = this.y;

    const seg = this._cursor;
    this._cursor = seg + 1 >= this.capacity ? 0 : seg + 1;
    this._written++;

    const p = seg * 12;
    const pos = this._positions;
    pos[p] = x0 - px; pos[p + 1] = y; pos[p + 2] = z0 - pz;       // prev-left
    pos[p + 3] = x0 + px; pos[p + 4] = y; pos[p + 5] = z0 + pz;   // prev-right
    pos[p + 6] = x1 + px; pos[p + 7] = y; pos[p + 8] = z1 + pz;   // curr-right
    pos[p + 9] = x1 - px; pos[p + 10] = y; pos[p + 11] = z1 - pz; // curr-left

    const c = seg * 16;
    const col = this._colors;
    col[c + 3] = alpha0; col[c + 7] = alpha0;
    col[c + 11] = alpha1; col[c + 15] = alpha1;

    this._birth[seg] = this._time;
    this._baseAlphaPrev[seg] = alpha0;
    this._baseAlphaCurr[seg] = alpha1;
    this._fadeFactor[seg] = 1;

    // Track dirty runs (cursor is monotonic modulo capacity: at most two runs/frame).
    if (this._dirtyA0 < 0) { this._dirtyA0 = seg; this._dirtyA1 = seg; }
    else if (seg === this._dirtyA1 + 1) { this._dirtyA1 = seg; }
    else if (this._dirtyB0 < 0) { this._dirtyB0 = seg; this._dirtyB1 = seg; }
    else if (seg === this._dirtyB1 + 1) { this._dirtyB1 = seg; }
    else { this._fadeDirty = true; } // unexpected pattern: fall back to full upload
  }

  _flushDirty() {
    if (this._fadeDirty) {
      if (this._posAttr.updateRanges) this._posAttr.updateRanges.length = 0;
      if (this._colAttr.updateRanges) this._colAttr.updateRanges.length = 0;
      this._posAttr.needsUpdate = true;
      this._colAttr.needsUpdate = true;
      return;
    }
    if (this._dirtyA0 < 0) return;
    const canRange = typeof this._posAttr.addUpdateRange === 'function';
    if (!canRange) {
      this._posAttr.needsUpdate = true;
      this._colAttr.needsUpdate = true;
      return;
    }
    this._posAttr.addUpdateRange(this._dirtyA0 * 12, (this._dirtyA1 - this._dirtyA0 + 1) * 12);
    this._colAttr.addUpdateRange(this._dirtyA0 * 16, (this._dirtyA1 - this._dirtyA0 + 1) * 16);
    if (this._dirtyB0 >= 0) {
      this._posAttr.addUpdateRange(this._dirtyB0 * 12, (this._dirtyB1 - this._dirtyB0 + 1) * 12);
      this._colAttr.addUpdateRange(this._dirtyB0 * 16, (this._dirtyB1 - this._dirtyB0 + 1) * 16);
    }
    this._posAttr.needsUpdate = true;
    this._colAttr.needsUpdate = true;
  }

  // Slow fade: checked twice a second, only segments past 40% of their lifetime change.
  _fadePass(dt) {
    if (this._written === 0 || this.markLifetimeS <= 0) return;
    this._fadeTimer += dt;
    if (this._fadeTimer < 0.5) return;
    this._fadeTimer = 0;
    const fadeStart = this.markLifetimeS * 0.4;
    const fadeSpan = this.markLifetimeS - fadeStart;
    const limit = Math.min(this._written, this.capacity);
    let changed = false;
    for (let s = 0; s < limit; s++) {
      const age = this._time - this._birth[s];
      if (age <= fadeStart) continue;
      const factor = clamp01(1 - (age - fadeStart) / fadeSpan);
      if (Math.abs(factor - this._fadeFactor[s]) < 0.004) continue;
      this._fadeFactor[s] = factor;
      const c = s * 16;
      this._colors[c + 3] = this._baseAlphaPrev[s] * factor;
      this._colors[c + 7] = this._baseAlphaPrev[s] * factor;
      this._colors[c + 11] = this._baseAlphaCurr[s] * factor;
      this._colors[c + 15] = this._baseAlphaCurr[s] * factor;
      changed = true;
    }
    if (changed) this._fadeDirty = true;
  }

  _spawnPuff(wx, wz, carVx, carVz, intensity, code, surfaceSample) {
    const puff = this._puffs[this._puffCursor];
    this._puffCursor = this._puffCursor + 1 >= this.smokeCapacity ? 0 : this._puffCursor + 1;
    if (!puff.alive) this._smokeAlive++;
    puff.alive = true;
    puff.age = 0;
    puff.life = 0.9 + Math.random() * 0.7;
    // Mostly left behind in world space, slight carry with the car, rising.
    puff.vx = carVx * 0.22 + (Math.random() - 0.5) * 0.9;
    puff.vz = carVz * 0.22 + (Math.random() - 0.5) * 0.9;
    puff.vy = 0.8 + Math.random() * 0.9 + intensity * 0.5;
    puff.size0 = 0.55 + Math.random() * 0.35;
    puff.grow = 1.5 + Math.random() * 1.1 + intensity * 0.7;
    puff.rotVel = (Math.random() - 0.5) * 1.6;
    puff.mat.rotation = Math.random() * Math.PI * 2;

    // Tint: pale tyre smoke on tarmac, dust off it.
    const name = surfaceSample == null ? null
      : (typeof surfaceSample === 'string' ? surfaceSample : surfaceSample.surface);
    if (code === SURFACE_OTHER && name === 'grass') {
      puff.mat.color.setRGB(0.52, 0.58, 0.38);
      puff.peak = 0.20 * (0.4 + 0.6 * intensity);
    } else if (code === SURFACE_OTHER) { // gravel / dirt / pit dust
      puff.mat.color.setRGB(0.72, 0.64, 0.50);
      puff.peak = 0.24 * (0.4 + 0.6 * intensity);
    } else {
      const shade = 0.78 + Math.random() * 0.14;
      puff.mat.color.setRGB(shade, shade, shade * 1.02);
      puff.peak = 0.34 * (0.35 + 0.65 * intensity);
    }

    puff.sprite.position.set(wx, 0.28, wz);
    puff.sprite.scale.set(puff.size0, puff.size0, 1);
    puff.mat.opacity = 0;
    puff.sprite.visible = true;
  }

  _updateSmoke(dt) {
    if (this._smokeAlive === 0 || dt <= 0) return;
    for (let i = 0; i < this._puffs.length; i++) {
      const puff = this._puffs[i];
      if (!puff.alive) continue;
      puff.age += dt;
      if (puff.age >= puff.life) {
        puff.alive = false;
        puff.sprite.visible = false;
        puff.mat.opacity = 0;
        this._smokeAlive--;
        continue;
      }
      const t = puff.age / puff.life;
      const pos = puff.sprite.position;
      pos.x += puff.vx * dt;
      pos.y += puff.vy * dt;
      pos.z += puff.vz * dt;
      puff.vy *= (1 - 0.55 * dt);        // rise eases off
      puff.vx *= (1 - 0.8 * dt);         // drag: puff hangs in the air
      puff.vz *= (1 - 0.8 * dt);
      const size = puff.size0 + puff.grow * Math.sqrt(t);
      puff.sprite.scale.set(size, size, 1);
      puff.mat.rotation += puff.rotVel * dt;
      // Quick fade-in, long fade-out.
      puff.mat.opacity = puff.peak * Math.min(1, t * 6) * (1 - t) * (1 - t * 0.35);
    }
  }
}

export default Skidmarks;
