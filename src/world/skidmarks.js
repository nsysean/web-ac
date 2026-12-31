// skidmarks.js — tyre marks (ribbon strips) + tyre smoke puffs. World team (B4).
//
// API (CONTRACT.md):
//   const fx = new Skidmarks(scene, { quality: 'high', track? });  // quality: low|medium|high|ultra (or 0..3)
//   fx.update(dt, states, surfaces?);  // states: vehicle state or array of them (player + AI)
//   fx.clear();                        // wipe all marks + smoke (race restart / teleport grid)
//   fx.dispose();                      // remove from scene, free GPU resources
// Extra: fx.group, fx.stats -> { capacity, segmentsWritten, smokeAlive, smokeCapacity }
// Elevation: marks follow the road surface (+0.04 lift) per wheel — a per-wheel
// surface sample y, else state.y + state.grade * forward offset (matching the
// track ribbons' grade convention, so front/rear anchors stay on the road on
// steep grades such as Spa and Bathurst), else car-level surface y + grade,
// else opts.track.sampleSurface / opts.sampleSurface at the wheel, with
// this.y (default 0.046) as the no-elevation fallback. Smoke puffs spawn at
// the wheel elevation (+0.25). Every anchor stores its own y and quads carry
// both end elevations, so strips lie on climbing/sloped circuits without
// clipping, cracking or NaN. polygonOffset + depthWrite off keep them above
// the asphalt/pit/kerb ribbons.
//
// State fields read (all optional except x/z/heading):
//   { x, z, heading, vx, vz, speedKmh, slipAngleF, slipAngleR, wheelSpin:[fl,fr,rl,rr],
//     wheelLoads:[fl,fr,rl,rr] (N, optional), gLat, wheelbaseM, trackM, tyreWidthM,
//     tyreRadiusM, surface }
// Conventions / assumptions:
//   - CONTRACT heading: 0 faces -Z, forward = (sin h, -cos h), right = (cos h, sin h)
//     (same as physics/vehicle.js + world/particles.js). Wheelbase ~2.7 m, track ~1.6 m
//     unless the state overrides.
//   - slipAngleF/R in radians (values > 1.2 are treated as degrees, defensively).
//   - wheelSpin may be angular velocity (rad/s) or linear tyre speed (m/s): whichever
//     interpretation is closer to rolling is used, so lockup (~0) and wheelspin (>> road
//     speed) are detected under either unit. If every wheel reports <= 2.5 while moving,
//     the values are treated as slip ratios instead.
//   - surfaces (optional) parallels states: a surface sample {surface:'asphalt'|...}, a bare
//     string, one sample/string for all cars, an array of 4 per-wheel samples per car, or a
//     function (state, index) -> sample. Missing surface = asphalt (game.js passes no
//     surfaces arg; state.surface carries it). Marks are laid on asphalt/pit (full
//     darkness) and kerb (lighter, painted surface); none on grass/gravel, where smoke
//     becomes sparse tinted dust instead.
//
// Behaviour (AC-like): light grey scrub from ~5.5 deg slip, near-black at ~16 deg /
// lockup / hard wheelspin (longitudinal slip from ~22% spin, ~28% lock). Alpha is
// continuous from the threshold (no pop-in), scaled by per-wheel load when reported
// (loaded outside tyre darkest), and slip marks fade in with speed while spin/lock
// marks lay right down to a crawl (burnout launch, lockup to a stop). Mark width is
// contact-patch width (front < rear), widened by patch length projected across travel
// when drifting. The strip texture carries dual-shoulder tread bands, circumferential
// grooves and fine rubber grain. Normal corner scrub stays natural dark charcoal;
// extreme lockups / burnouts shift slightly towards warm dark-amber soot. Marks sit
// at wheel/road elevation + 0.04 (above the track's asphalt 0.02, pit lane 0.025 and
// kerb 0.035 ribbons; flat fallback 0.046) — with polygonOffset + depthWrite off. They
// persist ~4 min (fade from 55% of lifetime, so a full lap later they are still there)
// and are ring-overwritten oldest-first.
// Smoke: capped sprite pool of large, slow, lingering billows. Deliberately sparser
// and more translucent than a standalone system: world/particles.js already emits
// the fine-grained tyre smoke/dust, so these puffs are the big soft cloud behind it
// rather than a second dense emitter doubling the effect.
//
// Performance: one preallocated BufferGeometry (ring buffer, cap by quality), one draw
// call for all marks of all cars; segment length grows with speed so fast sweepers
// don't burn the ring. Smoke sprites are one draw call each while alive, hence the
// modest caps. update() performs no heap allocation in the hot loop (reused records
// only; buffer uploads use update ranges, fade touches colours only).

import * as THREE from 'three';

// quality -> [max mark segments (quads, all cars/wheels), max smoke sprites]
// Marks are one draw call and ~64 B/segment, so caps favour persistence (a lap of
// corner marks for a full grid); smoke sprites cost a draw call each, so stay lean.
const QUALITY_CAPS = {
  low: [2500, 16],
  medium: [5000, 28],
  high: [9000, 40],
  ultra: [16000, 64],
};
const QUALITY_BY_INDEX = ['low', 'medium', 'high', 'ultra'];

const SURFACE_ASPHALT = 0;
const SURFACE_KERB = 1;
const SURFACE_PIT = 2;   // pit lane / concrete: marks, slightly lighter than asphalt
const SURFACE_OTHER = 3; // grass / gravel / unknown-named: no marks, dust only

const SLIP_START_DEG = 5.5;  // scrub marks begin (past peak-grip slip for a slick)
const SLIP_FULL_DEG = 16;    // full darkness
const SPIN_RATIO_START = 1.22; // wheel/road speed ratio: wheelspin marks begin
const LOCK_RATIO_START = 0.72; // wheel/road speed ratio: lockup marks begin
const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function smoothstep(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function fin(v, fallback) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

// Resolve a surface sample / string / undefined to a SURFACE_* code. Exact names
// (the contract set) take the allocation-free path; anything else is normalised once.
function surfaceCode(sample) {
  if (sample == null) return SURFACE_ASPHALT; // unknown -> assume tarmac
  let name = typeof sample === 'string' ? sample : sample.surface;
  if (name == null) return SURFACE_ASPHALT;
  if (name === 'asphalt' || name === 'tarmac' || name === 'road') return SURFACE_ASPHALT;
  if (name === 'kerb' || name === 'curb' || name === 'rumble') return SURFACE_KERB;
  if (name === 'pit' || name === 'concrete' || name === 'runoff') return SURFACE_PIT;
  if (name === 'grass' || name === 'gravel') return SURFACE_OTHER;
  if (typeof name !== 'string') return SURFACE_ASPHALT;
  name = name.trim().toLowerCase();
  if (name === 'asphalt' || name === 'tarmac' || name === 'road') return SURFACE_ASPHALT;
  if (name === 'kerb' || name === 'curb' || name === 'rumble') return SURFACE_KERB;
  if (name === 'pit' || name === 'concrete' || name === 'runoff') return SURFACE_PIT;
  return SURFACE_OTHER;
}

// Strip texture: white RGB; alpha across U (tyre width) models a real contact
// patch rather than a flat band — short feathered edges, two denser shoulder
// bands, circumferential tread grooves (two main grooves + a faint centre rib
// groove) and deterministic fine rubber grain (two-octave value noise + per-
// column streaks + gentle V drift). 128x64 keeps the grain crisp up close.
function makeStripTexture() {
  const w = 128, h = 64;
  const data = new Uint8Array(w * h * 4);
  const hash = (ix, iy) => {
    const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const valueNoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const edge = smoothstep(0, 0.11, u) * smoothstep(1, 0.89, u);
      // Dual shoulder blocks (u ~ 0.18 / 0.82) carry the most rubber.
      const sl = (u - 0.18) / 0.068, sr = (u - 0.82) / 0.068;
      const shL = Math.exp(-sl * sl), shR = Math.exp(-sr * sr);
      const shoulder = shL > shR ? shL : shR;
      // Circumferential grooves between four longitudinal ribs.
      const g1 = (u - 0.35) / 0.031, g2 = (u - 0.65) / 0.031;
      const cg = (u - 0.50) / 0.027;
      const groove1 = Math.exp(-g1 * g1), groove2 = Math.exp(-g2 * g2);
      const centre = Math.exp(-cg * cg);
      const profile = 0.82 + 0.18 * shoulder - 0.19 * (groove1 + groove2)
        - 0.08 * centre;
      // Fine rubber grain: two noise octaves + stable column streak + drift.
      const colHash = hash(x * 0.731 + 3.1, 17.7);
      const grain = 0.78 + 0.14 * valueNoise(x * 0.42, y * 0.85)
        + 0.09 * valueNoise(x * 1.15 + 9.3, y * 2.2 + 4.1)
        + 0.045 * colHash + 0.035 * Math.sin(v * 11.3 + x * 0.9);
      const o = (y * w + x) * 4;
      data[o] = 255; data[o + 1] = 255; data[o + 2] = 255;
      data[o + 3] = Math.round(255 * clamp01(edge * profile * grain));
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter; // distant marks don't shimmer
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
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

// Vertical offsets above the sampled road elevation (metres).
const MARK_Y_OFFSET = 0.04;
const SMOKE_Y_OFFSET = 0.25;

// Rubber vertex tints (linear RGB): natural dark charcoal for normal scrub,
// warm dark-amber sooty tint for extreme lockups / burnouts.
const RUBBER_R = 0.014, RUBBER_G = 0.012, RUBBER_B = 0.011;
const HEAT_R = 0.046, HEAT_G = 0.026, HEAT_B = 0.014;

// One reusable per-wheel tracking record (anchor = last laid strip point).
function makeWheelRecord() {
  return {
    hasAnchor: false, active: false,
    ax: 0, ay: 0, az: 0, aAlpha: 0, aHeat: 0, // anchor position + alpha + heat tint
    lx: 0, lz: 0,                   // last seen wheel position (teleport detection)
    smokeAcc: 0,                    // fractional smoke spawns owed
  };
}
function makeCarRecord() {
  return { ref: null, wheels: [makeWheelRecord(), makeWheelRecord(), makeWheelRecord(), makeWheelRecord()] };
}

export class Skidmarks {
  // opts: { quality, maxSegments, maxSmoke, smoke=true, marks=true, y=0.046,
  //         track?, sampleSurface?(x,z) -> {y} | number,
  //         tyreWidthM=0.29, tyreRadiusM=0.33, wheelbaseM=2.7, trackM=1.6,
  //         markLifetimeS=240 (fade starts at 55% of this), minSegmentM=0.28 }
  constructor(scene, opts = {}) {
    let quality = opts.quality != null ? opts.quality : 'high';
    if (typeof quality === 'number') quality = QUALITY_BY_INDEX[clamp(quality | 0, 0, 3)];
    if (quality === 'med') quality = 'medium';
    const caps = QUALITY_CAPS[quality] || QUALITY_CAPS.high;

    this.capacity = clamp(Math.round(opts.maxSegments != null ? opts.maxSegments : caps[0]), 256, 20000);
    this.smokeCapacity = opts.smoke === false ? 0
      : clamp(Math.round(opts.maxSmoke != null ? opts.maxSmoke : caps[1]), 0, 256);
    this.marksEnabled = opts.marks !== false;
    // Fallback mark height when no state/surface/sampler elevation is
    // available: 0.046 clears the flat track ribbons (0.02 / 0.025 / 0.035).
    this.y = opts.y != null ? opts.y : 0.046;
    // Optional road-elevation source for callers that pass no state.y/surface.y.
    const sampler = typeof opts.sampleSurface === 'function'
      ? opts.sampleSurface
      : (opts.track && typeof opts.track.sampleSurface === 'function'
        ? (x, z) => opts.track.sampleSurface(x, z) : null);
    this.sampleSurface = sampler;
    this.tyreWidthM = opts.tyreWidthM != null ? opts.tyreWidthM : 0.29;
    this.tyreRadiusM = opts.tyreRadiusM != null ? opts.tyreRadiusM : 0.33;
    this.wheelbaseM = opts.wheelbaseM != null ? opts.wheelbaseM : 2.7;
    this.trackM = opts.trackM != null ? opts.trackM : 1.6;
    this.markLifetimeS = opts.markLifetimeS != null ? opts.markLifetimeS : 240;
    this.minSegmentM = opts.minSegmentM != null ? opts.minSegmentM : 0.28;
    this.maxSegmentM = 5; // longer jump = teleport / huge frame: restart the strip

    this._time = 0;
    this._cursor = 0;          // next ring segment to write
    this._written = 0;         // total segments ever written (stats / wrap check)
    this._fadeTimer = 0;
    this._fadeDirty = false;   // fade pass changed alphas: full colour upload needed
    this._fullDirty = false;   // unexpected dirty pattern: full upload of both attrs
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
        // Warm near-black rubber (linear values; ~#1c1a19 once displayed).
        this._colors[c] = RUBBER_R; this._colors[c + 1] = RUBBER_G; this._colors[c + 2] = RUBBER_B;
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
    const step = clamp(fin(dt, 0), 0, 0.25); // tab-switch guard for smoke/fade clocks
    this._time += step;
    this._dirtyA0 = -1; this._dirtyB0 = -1;
    this._fadeDirty = false;
    this._fullDirty = false;

    this._fadePass(step);
    this._updateSmoke(step);

    const isArray = Array.isArray(states);
    const count = isArray ? states.length : 1;
    for (let i = 0; i < count; i++) {
      const state = isArray ? states[i] : states;
      if (state == null) continue;
      this._updateCar(step, i, state, surfaces, count);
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
    this._fadeTimer = 0;
    for (let i = 0; i < this._cars.length; i++) {
      this._cars[i].ref = null;
      for (let w = 0; w < 4; w++) {
        this._cars[i].wheels[w].hasAnchor = false;
        this._cars[i].wheels[w].active = false;
        this._cars[i].wheels[w].smokeAcc = 0;
        this._cars[i].wheels[w].aHeat = 0;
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

  _updateCar(dt, index, state, surfaces, carCount) {
    if (!Number.isFinite(state.x) || !Number.isFinite(state.z)) return; // never poison the ring
    while (index >= this._cars.length) this._cars.push(makeCarRecord());
    const car = this._cars[index];
    // Slots continue across per-frame state copies (callers may pass fresh
    // state literals): the >maxSegmentM jump guard below restarts a strip on
    // respawn/teleport, so identity changes must not discard every quad.
    car.ref = state;

    const heading = fin(state.heading, 0);
    const sinH = Math.sin(heading), cosH = Math.cos(heading);
    // Contract axes: forward = (sinH, -cosH), right = (cosH, sinH).
    const wheelbase = fin(state.wheelbaseM, this.wheelbaseM);
    const track = fin(state.trackM, this.trackM);
    const halfBase = wheelbase * 0.5, halfTrack = track * 0.5;
    const tyreWidth = fin(state.tyreWidthM, this.tyreWidthM);
    const tyreRadius = fin(state.tyreRadiusM, this.tyreRadiusM);

    let speedKmh = fin(state.speedKmh, NaN);
    if (!Number.isFinite(speedKmh)) {
      const vx = fin(state.vx, 0), vz = fin(state.vz, 0);
      speedKmh = Math.sqrt(vx * vx + vz * vz) * 3.6;
    }
    const absKmh = Math.abs(speedKmh);
    const speedMs = absKmh / 3.6;
    // Slip-scrub darkness fades in with speed; spin/lock marks ignore this (below).
    const slipSpeedFactor = smoothstep(6, 20, absKmh);
    // Car velocity for smoke drift (smoke mostly stays where it was made).
    const carVx = fin(state.vx, sinH * speedMs);
    const carVz = fin(state.vz, -cosH * speedMs);
    // Segment length grows with speed: fast, near-straight marks stay smooth with
    // far fewer ring segments, so a lap of marks survives in the cap.
    const segM = clamp(Math.max(this.minSegmentM, speedMs * 0.016),
      this.minSegmentM, Math.max(0.9, this.minSegmentM));
    // Share the smoke budget across a big grid (sprites are draw calls).
    const smokeGridScale = carCount > 8 ? 8 / carCount : 1;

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
    slipF = fin(slipF, 0); slipR = fin(slipR, 0);
    if (Math.abs(slipF) <= 1.2) slipF *= RAD2DEG; // radians -> degrees (deg input passes through)
    if (Math.abs(slipR) <= 1.2) slipR *= RAD2DEG;
    const slipDegF = Math.abs(slipF), slipDegR = Math.abs(slipR);

    // wheelSpin mode: all-tiny values at speed = slip ratios, else rad/s-or-m/s per wheel.
    const spin = state.wheelSpin;
    const loads = state.wheelLoads;
    let spinIsRatio = false;
    if (spin && absKmh > 15) {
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
    const stateY = Number.isFinite(state.y) ? state.y : NaN;
    // Road gradient (dy per horizontal metre forward): clamps junk values and
    // lets each axle follow the slope from the centre elevation on steep grades.
    const gradeRaw = fin(state.grade, NaN);
    const stateGrade = Number.isFinite(gradeRaw) ? clamp(gradeRaw, -0.6, 0.6) : NaN;

    for (let w = 0; w < 4; w++) {
      const front = w < 2;
      const left = (w & 1) === 0;
      // Wheel centre = centre + right*lx + forward*f (f > 0 at the front axle).
      const lx = left ? -halfTrack : halfTrack;
      const f = front ? halfBase : -halfBase;
      const wx = state.x + cosH * lx + sinH * f;
      const wz = state.z + sinH * lx - cosH * f;
      const wheelSurface = carSurfaceIsPerWheel ? carSurface[w] : carSurface;

      const code = surfaceCode(wheelSurface);
      const surfaceOk = code !== SURFACE_OTHER; // asphalt / kerb / pit take rubber

      // Road elevation for this wheel. A per-wheel surface sample y is already
      // local to the wheel; otherwise extrapolate the car's centre elevation
      // along the slope (grade * forward offset f, matching the track ribbon
      // convention) so front/rear anchors stay on the road on steep grades.
      // Then car-level surface y + grade, the optional wheel sampler, and
      // finally the flat fallback this.y.
      let baseY = NaN;
      if (carSurfaceIsPerWheel && wheelSurface != null && typeof wheelSurface === 'object') {
        const wy = Number(wheelSurface.y);
        if (Number.isFinite(wy)) baseY = wy;
      }
      let surfaceGrade = NaN;
      if (wheelSurface != null && typeof wheelSurface === 'object') {
        const sg = Number(wheelSurface.grade);
        if (Number.isFinite(sg)) surfaceGrade = clamp(sg, -0.6, 0.6);
      }
      const slope = Number.isFinite(stateGrade) ? stateGrade
        : (Number.isFinite(surfaceGrade) ? surfaceGrade : 0);
      if (!Number.isFinite(baseY) && Number.isFinite(stateY)) {
        baseY = stateY + slope * f;
      }
      if (!Number.isFinite(baseY) && wheelSurface != null && typeof wheelSurface === 'object') {
        const sy = Number(wheelSurface.y);
        if (Number.isFinite(sy)) baseY = sy + slope * f;
      }
      if (!Number.isFinite(baseY)) baseY = this._sampleWheelY(wx, wz);
      const markY = Number.isFinite(baseY) ? baseY + MARK_Y_OFFSET : this.y;
      const puffY = Number.isFinite(baseY)
        ? baseY + SMOKE_Y_OFFSET
        : this.y + (SMOKE_Y_OFFSET - MARK_Y_OFFSET);

      // --- intensity 0..1 from slip angle and/or wheelspin-lockup ---
      const slipDeg = front ? slipDegF : slipDegR;
      const slipIntensity = smoothstep(SLIP_START_DEG, SLIP_FULL_DEG, slipDeg);
      let spinIntensity = 0;
      const spinW = spin ? fin(spin[w], NaN) : NaN;
      if (Number.isFinite(spinW) && speedMs > 1) {
        spinIntensity = this._spinIntensity(spinW, speedMs, tyreRadius, spinIsRatio);
      } else if (Number.isFinite(spinW) && Math.abs(spinW) > 2.5) {
        // Stationary burnout: no road speed to ratio against, judge absolute wheel
        // speed (conservative rad/s reading).
        spinIntensity = clamp01((Math.abs(spinW) * tyreRadius - 2.5) / 7);
      }
      const intensity = Math.max(slipIntensity, spinIntensity);

      // Per-wheel load (N) when reported: the loaded outside tyre lays the darkest,
      // widest strip; the unloaded inside one barely marks. ~3.4 kN static = 1.0.
      const loadN = loads ? fin(loads[w], NaN) : NaN;
      const hasLoad = Number.isFinite(loadN) && loadN > 0;
      const loadAlpha = hasLoad ? clamp(0.80 + loadN / 17000, 0.82, 1.12) : 1;
      const loadWidth = hasLoad ? clamp(0.88 + loadN / 28000, 0.90, 1.10) : 1;

      // Darkness: continuous from a faint scrub to near-black, no threshold pop.
      // Slip contribution fades in with speed; spin/lock stays dark to a crawl.
      const effIntensity = Math.max(spinIntensity, slipIntensity * slipSpeedFactor);
      const surfaceAlpha = code === SURFACE_KERB ? 0.55
        : code === SURFACE_PIT ? 0.85 : 1;
      const alpha = clamp01((0.10 + 0.80 * Math.pow(effIntensity, 0.85))
        * loadAlpha * surfaceAlpha);
      const marking = this.marksEnabled && surfaceOk
        && ((spinIntensity > 0.04 && absKmh > 2.5)
          || (slipIntensity > 0.03 && absKmh > 8));

      // Width: contact patch (front narrower than rear), load-spread, plus patch
      // length projected across travel as the car drifts sideways over the strip.
      const slipRad = Math.min(slipDeg * DEG2RAD, 0.6);
      const width = (front ? tyreWidth * 0.92 : tyreWidth * 1.07) * loadWidth
        * Math.cos(slipRad) + 0.17 * Math.sin(slipRad);
      // Extreme lockups / burnouts heat the rubber: subtle warm dark-amber soot
      // tint. Normal corner scrubbing (spinIntensity ~0) stays dark charcoal.
      const heat = smoothstep(0.45, 0.95, spinIntensity);

      this._updateWheelMark(car.wheels[w], wx, wz, markY, marking, surfaceOk,
        alpha, width, segM, heat);

      // --- smoke / dust: real slide at speed, or a proper burnout even if slow.
      // Sparse big billows only; particles.js supplies the fine smoke/dust. ---
      if (this.smokeCapacity > 0 && intensity > 0.28
          && (absKmh > 15 || spinIntensity > 0.4)) {
        const rec = car.wheels[w];
        const surfaceRate = code === SURFACE_KERB ? 0.7
          : code === SURFACE_OTHER ? 0.55 : 1;
        rec.smokeAcc += dt * (2.0 + 7.5 * intensity) * surfaceRate * smokeGridScale;
        let spawned = 0;
        while (rec.smokeAcc >= 1 && spawned < 3) { // never dump a hitch backlog
          rec.smokeAcc -= 1;
          spawned++;
          this._spawnPuff(wx, wz, puffY, carVx, carVz, speedMs, intensity, code,
            wheelSurface);
        }
        if (rec.smokeAcc > 1) rec.smokeAcc = 1;
      } else {
        car.wheels[w].smokeAcc = 0;
      }
    }
  }

  // 0 = rolling normally; >0 = wheelspin or lockup, scaled to 1 at extremes.
  _spinIntensity(spinValue, speedMs, tyreRadius, spinIsRatio) {
    const a = Math.abs(spinValue);
    if (spinIsRatio) {
      // Slip ratio: ~0 rolling, |ratio| > ~0.16 = spinning / locking past peak grip.
      return clamp01((a - 0.16) / 0.5);
    }
    if (a < 1e-4) return 1; // dead-stopped wheel while the car moves: full lockup
    // Pick the unit interpretation (m/s vs rad/s) closer to rolling, then judge that ratio.
    const rLinear = a / speedMs;
    const rAngular = (a * tyreRadius) / speedMs;
    const devLinear = Math.abs(Math.log(Math.max(rLinear, 1e-4)));
    const devAngular = Math.abs(Math.log(Math.max(rAngular, 1e-4)));
    const ratio = devLinear <= devAngular ? rLinear : rAngular;
    if (ratio > SPIN_RATIO_START) return clamp01((ratio - SPIN_RATIO_START) / 0.75);
    if (ratio < LOCK_RATIO_START) return clamp01((LOCK_RATIO_START - ratio) / 0.6);
    return 0;
  }

  // Optional road-elevation lookup (opts.track / opts.sampleSurface); NaN when
  // no sampler is supplied or it throws / returns no finite y.
  _sampleWheelY(x, z) {
    const fn = this.sampleSurface;
    if (!fn) return NaN;
    try {
      const sample = fn(x, z);
      const y = typeof sample === 'number'
        ? sample
        : (sample && typeof sample === 'object' ? Number(sample.y) : NaN);
      return Number.isFinite(y) ? y : NaN;
    } catch (e) {
      return NaN;
    }
  }

  _updateWheelMark(rec, wx, wz, wy, marking, surfaceOk, alpha, width, segM, heat) {
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return;
    if (!Number.isFinite(wy)) wy = this.y;
    if (!Number.isFinite(alpha)) alpha = 0;
    else alpha = clamp01(alpha);
    if (!Number.isFinite(width) || width <= 0) width = this.tyreWidthM;
    if (!Number.isFinite(heat)) heat = 0;
    else heat = clamp01(heat);

    if (!rec.hasAnchor) {
      rec.hasAnchor = true;
      rec.ax = wx; rec.ay = wy; rec.az = wz; rec.lx = wx; rec.lz = wz;
      rec.active = marking;
      rec.aAlpha = alpha * 0.35; // soft strip start
      rec.aHeat = heat;
      return;
    }
    const jumpX = wx - rec.lx, jumpZ = wz - rec.lz;
    rec.lx = wx; rec.lz = wz;
    if (jumpX * jumpX + jumpZ * jumpZ > this.maxSegmentM * this.maxSegmentM) {
      // Teleport / respawn / huge hitch: never bridge a quad across the jump.
      rec.ax = wx; rec.ay = wy; rec.az = wz;
      rec.active = marking;
      rec.aAlpha = alpha * 0.35;
      rec.aHeat = heat;
      return;
    }

    const dx = wx - rec.ax, dz = wz - rec.az;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (marking) {
      if (!rec.active) {
        rec.active = true;
        rec.ax = wx; rec.ay = wy; rec.az = wz;
        rec.aAlpha = alpha * 0.35;
        rec.aHeat = heat;
      } else if (dist >= segM) {
        this._emitQuad(rec.ax, rec.az, wx, wz, rec.ay, wy,
          rec.aAlpha, alpha, width, rec.aHeat, heat);
        rec.ax = wx; rec.ay = wy; rec.az = wz;
        rec.aAlpha = alpha;
        rec.aHeat = heat;
      } else if (alpha * 0.6 > rec.aAlpha) {
        rec.aAlpha = alpha * 0.6; // still accumulating length: deepen the pending start
        if (heat > rec.aHeat) rec.aHeat = heat;
      }
    } else {
      // Slide ended on tarmac: one tapering quad so the strip doesn't stop dead.
      if (rec.active && surfaceOk && dist >= segM * 0.5) {
        this._emitQuad(rec.ax, rec.az, wx, wz, rec.ay, wy,
          rec.aAlpha, 0, width, rec.aHeat, 0);
      }
      rec.active = false;
      rec.ax = wx; rec.ay = wy; rec.az = wz;
      rec.aAlpha = 0;
      rec.aHeat = 0;
    }
  }

  // Write one quad (prev -> curr) into the ring buffer, overwriting the oldest segment.
  // y0/y1 are the anchor and current wheel elevations: each pair of vertices
  // sits at its own end's road height, so strips follow sloped hills cleanly.
  // heat0/heat1 (0..1) blend charcoal rubber towards warm dark-amber soot.
  _emitQuad(x0, z0, x1, z1, y0, y1, alpha0, alpha1, width, heat0, heat1) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (!(len >= 1e-5) || !Number.isFinite(len)) return;
    if (!Number.isFinite(width) || width <= 0) width = this.tyreWidthM;
    // Perpendicular to travel (correct width direction even mid-drift).
    const px = (-dz / len) * width * 0.5;
    const pz = (dx / len) * width * 0.5;
    const ya = Number.isFinite(y0) ? y0 : this.y;
    const yb = Number.isFinite(y1) ? y1 : this.y;
    const h0 = Number.isFinite(heat0) ? clamp01(heat0) : 0;
    const h1 = Number.isFinite(heat1) ? clamp01(heat1) : 0;
    const r0 = RUBBER_R + (HEAT_R - RUBBER_R) * h0;
    const g0 = RUBBER_G + (HEAT_G - RUBBER_G) * h0;
    const b0 = RUBBER_B + (HEAT_B - RUBBER_B) * h0;
    const r1 = RUBBER_R + (HEAT_R - RUBBER_R) * h1;
    const g1 = RUBBER_G + (HEAT_G - RUBBER_G) * h1;
    const b1 = RUBBER_B + (HEAT_B - RUBBER_B) * h1;
    if (!Number.isFinite(alpha0)) alpha0 = 0;
    if (!Number.isFinite(alpha1)) alpha1 = 0;

    const seg = this._cursor;
    this._cursor = seg + 1 >= this.capacity ? 0 : seg + 1;
    this._written++;

    const p = seg * 12;
    const pos = this._positions;
    pos[p] = x0 - px; pos[p + 1] = ya; pos[p + 2] = z0 - pz;      // prev-left
    pos[p + 3] = x0 + px; pos[p + 4] = ya; pos[p + 5] = z0 + pz;  // prev-right
    pos[p + 6] = x1 + px; pos[p + 7] = yb; pos[p + 8] = z1 + pz;  // curr-right
    pos[p + 9] = x1 - px; pos[p + 10] = yb; pos[p + 11] = z1 - pz; // curr-left

    const c = seg * 16;
    const col = this._colors;
    col[c] = r0; col[c + 1] = g0; col[c + 2] = b0; col[c + 3] = alpha0;
    col[c + 4] = r0; col[c + 5] = g0; col[c + 6] = b0; col[c + 7] = alpha0;
    col[c + 8] = r1; col[c + 9] = g1; col[c + 10] = b1; col[c + 11] = alpha1;
    col[c + 12] = r1; col[c + 13] = g1; col[c + 14] = b1; col[c + 15] = alpha1;

    this._birth[seg] = this._time;
    this._baseAlphaPrev[seg] = alpha0;
    this._baseAlphaCurr[seg] = alpha1;
    this._fadeFactor[seg] = 1;

    // Track dirty runs (cursor is monotonic modulo capacity: at most two runs/frame).
    if (this._dirtyA0 < 0) { this._dirtyA0 = seg; this._dirtyA1 = seg; }
    else if (seg === this._dirtyA1 + 1) { this._dirtyA1 = seg; }
    else if (this._dirtyB0 < 0) { this._dirtyB0 = seg; this._dirtyB1 = seg; }
    else if (seg === this._dirtyB1 + 1) { this._dirtyB1 = seg; }
    else { this._fullDirty = true; } // unexpected pattern: fall back to full upload
  }

  _flushDirty() {
    // Fade only ever rewrites alphas: full colour upload, positions stay ranged.
    // (Previously a fading segment forced a full position upload too, twice a
    // second, for the whole rest of the session.)
    if (this._fullDirty) {
      if (this._posAttr.updateRanges) this._posAttr.updateRanges.length = 0;
      if (this._colAttr.updateRanges) this._colAttr.updateRanges.length = 0;
      this._posAttr.needsUpdate = true;
      this._colAttr.needsUpdate = true;
      return;
    }
    if (this._fadeDirty) {
      if (this._colAttr.updateRanges) this._colAttr.updateRanges.length = 0;
      this._colAttr.needsUpdate = true;
    }
    if (this._dirtyA0 < 0) return;
    const canRange = typeof this._posAttr.addUpdateRange === 'function';
    if (!canRange) {
      this._posAttr.needsUpdate = true;
      this._colAttr.needsUpdate = true;
      return;
    }
    this._posAttr.addUpdateRange(this._dirtyA0 * 12, (this._dirtyA1 - this._dirtyA0 + 1) * 12);
    if (!this._fadeDirty) {
      this._colAttr.addUpdateRange(this._dirtyA0 * 16, (this._dirtyA1 - this._dirtyA0 + 1) * 16);
    }
    if (this._dirtyB0 >= 0) {
      this._posAttr.addUpdateRange(this._dirtyB0 * 12, (this._dirtyB1 - this._dirtyB0 + 1) * 12);
      if (!this._fadeDirty) {
        this._colAttr.addUpdateRange(this._dirtyB0 * 16, (this._dirtyB1 - this._dirtyB0 + 1) * 16);
      }
    }
    this._posAttr.needsUpdate = true;
    this._colAttr.needsUpdate = true;
  }

  // Slow fade: checked once a second, only segments past 55% of their lifetime
  // change (default: untouched for ~2.2 min, gone by ~4 min — still there a lap on).
  _fadePass(dt) {
    if (this._written === 0 || this.markLifetimeS <= 0) return;
    this._fadeTimer += dt;
    if (this._fadeTimer < 1) return;
    this._fadeTimer = 0;
    const fadeStart = this.markLifetimeS * 0.55;
    const fadeSpan = this.markLifetimeS - fadeStart;
    const limit = Math.min(this._written, this.capacity);
    let changed = false;
    for (let s = 0; s < limit; s++) {
      const age = this._time - this._birth[s];
      if (age <= fadeStart) continue;
      const factor = clamp01(1 - (age - fadeStart) / fadeSpan);
      if (Math.abs(factor - this._fadeFactor[s]) < 0.008) continue;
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

  _spawnPuff(wx, wz, wheelY, carVx, carVz, speedMs, intensity, code, surfaceSample) {
    const puff = this._puffs[this._puffCursor];
    this._puffCursor = this._puffCursor + 1 >= this.smokeCapacity ? 0 : this._puffCursor + 1;
    if (!puff.alive) this._smokeAlive++;
    puff.alive = true;
    puff.age = 0;
    const dust = code === SURFACE_OTHER;
    // Big, slow billows that hang and linger (AC cloud), not a dense jet:
    // particles.js already lays the fine smoke, so peak alpha stays low.
    puff.life = dust ? 1.1 + Math.random() * 0.9 : 1.5 + Math.random() * 1.3;
    // Mostly left behind in world space, slight carry, plus ejection backwards
    // against travel (smoke is thrown off the contact patch, then hangs).
    const eject = speedMs > 3 ? (0.4 + 1.3 * intensity) / speedMs : 0;
    puff.vx = carVx * (0.16 - eject) + (Math.random() - 0.5) * 0.8;
    puff.vz = carVz * (0.16 - eject) + (Math.random() - 0.5) * 0.8;
    puff.vy = 0.55 + Math.random() * 0.7 + intensity * 0.4;
    puff.size0 = 0.7 + Math.random() * 0.45;
    puff.grow = 2.0 + Math.random() * 1.2 + intensity * 0.9;
    puff.rotVel = (Math.random() - 0.5) * 1.2;
    puff.mat.rotation = Math.random() * Math.PI * 2;

    // Tint: pale tyre smoke on tarmac/kerb/pit, dust off it.
    const name = surfaceSample == null ? null
      : (typeof surfaceSample === 'string' ? surfaceSample : surfaceSample.surface);
    if (dust && name === 'grass') {
      puff.mat.color.setRGB(0.52, 0.58, 0.38);
      puff.peak = 0.13 * (0.45 + 0.55 * intensity);
    } else if (dust) { // gravel / dirt dust
      puff.mat.color.setRGB(0.72, 0.64, 0.50);
      puff.peak = 0.16 * (0.45 + 0.55 * intensity);
    } else {
      const shade = 0.82 + Math.random() * 0.13;
      puff.mat.color.setRGB(shade, shade, shade * 1.02);
      puff.peak = 0.20 * (0.45 + 0.55 * intensity);
    }

    puff.sprite.position.set(
      wx + (Math.random() - 0.5) * 0.25,
      Number.isFinite(wheelY) ? wheelY : this.y + (SMOKE_Y_OFFSET - MARK_Y_OFFSET),
      wz + (Math.random() - 0.5) * 0.25);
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
      puff.vy *= (1 - 0.5 * dt);         // rise eases off
      puff.vx *= (1 - 0.9 * dt);         // drag: puff hangs in the air
      puff.vz *= (1 - 0.9 * dt);
      const size = puff.size0 + puff.grow * Math.sqrt(t);
      puff.sprite.scale.set(size, size, 1);
      puff.mat.rotation += puff.rotVel * dt;
      // Quick fade-in, long lingering fade-out.
      puff.mat.opacity = puff.peak * Math.min(1, t * 5) * Math.pow(1 - t, 1.25);
    }
  }
}

export default Skidmarks;
