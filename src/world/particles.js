// particles.js — pooled particle effects for WEB-AC (World team, B4-5, W2-5e).
//
// Six preallocated THREE.Points pools (one draw call each, hidden while
// empty), tuned towards Assetto Corsa's look:
//   smoke    dense white tyre smoke, emitted per axle from slip angle,
//            drift angle, wheelspin AND lockup (|tyre surface speed - road
//            speed|); a small opaque core + a large faint billow per puff,
//            low velocity inheritance so the cloud is left behind, dark at
//            birth lightening as it expands, suppressed in rain.
//   dust     tan/olive dust on grass and warm amber rooster tails with
//            loose pebble kick-up on gravel, speed-scaled, suppressed when
//            wet, settles back to the ground.
//   spray    fuller rain rooster tail: speed-scaled trailing mist wake,
//            rising plumes + ballistic droplets from the rear contact
//            patches, height/density scale with speed and rain intensity
//            (lightRain < rain < heavyRain < storm).
//   sparks   additive sparks that stay white-hot -> bright orange -> deep
//            red, bounce off the ground, spawned via burst(..., 'sparks').
//   flames   additive exhaust backfire: blue-white core flash + fiery
//            orange-amber flame, short-lived, via burst(..., 'backfire')
//            or automatically on a rising edge of state.exhaustPop.
//   confetti tumbling (size-oscillating) fluttering confetti via
//            burst(..., 'confetti').
//
// Rendering fidelity: irregular multi-blob smoke sprite (not a smooth fog
// ball), per-particle sprite rotation in the shader (seed attribute +
// uTime, no CPU cost), scene fog, near-camera fade (no screen-filling blob
// when the camera is inside the cloud) and a ground-intersection fade so
// puffs do not slice hard into the tarmac. Point size is clamped per
// quality tier to bound transparent fill rate.
//
// Total live-particle cap by quality: ultra 3200 / high 2000 / medium 1000 /
// low 400 (a numeric quality is an explicit cap). Lower tiers emit fewer
// but slightly larger/more opaque particles so density still reads.
// Emission also throttles as a pool fills, so a full grid recycles the
// oldest smoke slowly instead of churning the whole trail away.
//
// Performance: all state in preallocated typed arrays, an alive-index list
// so update() touches only live particles (never scans capacity), buffer
// uploads limited to the touched slot span via reused update-range objects,
// and update()/burst() perform no per-frame allocation (weather strings are
// cached, no object/array literals in the hot path).
//
// API (unchanged): new Particles(scene, { quality }), update(dt, states,
// surfaces, weather), burst(x, y, z, kind, count?), resize(heightPx, fovY),
// setPixelScale(s), clear(), dispose(), activeCount, quality, capacity.
// If resize() is never called, the point scale auto-fits the viewport
// height (assuming the default 70 deg FOV); resize() overrides that.
// Vehicle states follow CONTRACT.md; heading 0 faces -Z,
// forward = (sin h, -cos h), right = (cos h, sin h). Ground height is
// state.y > surface.y > 0 + 0.05; every particle stores its own groundY so
// dust/spray/sparks settle on elevated hills instead of the flat y = 0.03
// plane, and the sprite ground-fade uses the same local height.
// Every field is read defensively: missing/non-finite values degrade to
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

// Smooth 0..1 ramp of slip angle (rad): nothing below ~7 deg (fast cornering
// at the limit stays clean, as in AC), full smoke by ~26 deg.
function slipIntensity(slip) {
  const i = clamp((slip - 0.12) / 0.33, 0, 1);
  return i * i * (3 - 2 * i);
}

// ---------------------------------------------------------------------------
// Sprite textures (generated once). Three flavours:
//   smoke  irregular overlapping blobs, radially masked — billowy puffs
//   soft   smooth radial falloff — spray mist/droplets
//   hard   near-solid disc with a soft rim — sparks and confetti
// Canvas when a DOM exists, computed DataTexture otherwise (headless/node).
// ---------------------------------------------------------------------------

function finishTexture(tex) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

// Deterministic blob layout for the smoke sprite (same texture every load).
function smokeBlobs() {
  let s = 987654321;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
  const blobs = [];
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 0.30;          // clustered near centre
    blobs.push([
      0.5 + Math.cos(a) * d,
      0.5 + Math.sin(a) * d,
      0.16 + rnd() * 0.26,                     // radius (fraction of size)
      0.16 + rnd() * 0.30,                     // alpha
    ]);
  }
  return blobs;
}

function makeSmokeTexture() {
  const size = 128;
  const blobs = smokeBlobs();
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const x = b[0] * size;
        const y = b[1] * size;
        const r = b[2] * size;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,' + b[3].toFixed(3) + ')');
        g.addColorStop(0.6, 'rgba(255,255,255,' + (b[3] * 0.45).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
      }
      // Radial mask: alpha must reach 0 before the inscribed circle so the
      // shader can rotate the sprite without revealing square edges.
      ctx.globalCompositeOperation = 'destination-in';
      const m = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.49);
      m.addColorStop(0, 'rgba(255,255,255,1)');
      m.addColorStop(0.75, 'rgba(255,255,255,0.85)');
      m.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = m;
      ctx.fillRect(0, 0, size, size);
      return finishTexture(new THREE.CanvasTexture(canvas));
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      let a = 0;
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const dx = u - b[0];
        const dy = v - b[1];
        const d = Math.sqrt(dx * dx + dy * dy) / b[2];
        if (d < 1) a += b[3] * (1 - d) * (1 - d);
      }
      const dx = u - 0.5;
      const dy = v - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy) * 2;
      const mask = clamp((0.98 - r) / 0.55, 0, 1);
      a = clamp(a, 0, 1) * mask * mask * (3 - 2 * mask);
      const o = (y * size + x) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.needsUpdate = true;
  return finishTexture(tex);
}

function makeRadialTexture(hard) {
  const size = 64;
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      if (hard) {
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.7, 'rgba(255,255,255,1)');
        g.addColorStop(0.92, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
      } else {
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.32, 'rgba(255,255,255,0.74)');
        g.addColorStop(0.66, 'rgba(255,255,255,0.26)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      return finishTexture(new THREE.CanvasTexture(canvas));
    }
  }
  const data = new Uint8Array(size * size * 4);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const d = Math.sqrt(dx * dx + dy * dy);
      let a;
      if (hard) {
        a = clamp((1 - d) / 0.22, 0, 1);
        a = a * a * (3 - 2 * a);
      } else {
        a = d >= 1 ? 0 : Math.pow(1 - d, 1.8);
      }
      const o = (y * size + x) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.needsUpdate = true;
  return finishTexture(tex);
}

// 1x1 opaque white map used only if a pool was handed no texture, so uMap
// is never an undefined sampler.
let _fallbackMap = null;
function fallbackMap() {
  if (!_fallbackMap) {
    _fallbackMap = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    _fallbackMap.needsUpdate = true;
  }
  return _fallbackMap;
}

// ---------------------------------------------------------------------------
// Shader: per-point world size + RGBA + rotation seed, size attenuation,
// scene fog, near-camera and ground-intersection fades.
// uScale ~= viewportHeightPx / (2 * tan(fovY / 2)); see Particles.resize().
// ---------------------------------------------------------------------------

const VERT = /* glsl */ `
  attribute float aSize;
  attribute vec4 aColor;
  attribute float aSeed;
  attribute float aGroundY;
  varying vec4 vColor;
  varying float vSeed;
  varying float vSize;
  varying float vCenterY;
  varying float vGroundY;
  varying float vNear;
  uniform float uScale;
  uniform float uMaxPx;
  uniform float uNearFade;
  #include <fog_pars_vertex>
  void main() {
    vColor = aColor;
    vSeed = aSeed;
    vSize = aSize;
    vCenterY = position.y;
    vGroundY = aGroundY;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(0.1, -mvPosition.z);
    gl_PointSize = clamp(aSize * uScale / dist, 0.0, uMaxPx);
    vNear = mix(1.0, smoothstep(0.2, 1.0 + aSize * 0.85, dist), uNearFade);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uSpin;
  uniform float uGroundFade;
  varying vec4 vColor;
  varying float vSeed;
  varying float vSize;
  varying float vCenterY;
  varying float vGroundY;
  varying float vNear;
  #include <fog_pars_fragment>
  void main() {
    // Rotate the sprite per particle (direction/speed derived from the
    // seed) so repeated puffs do not show the same blob pattern.
    vec2 pc = gl_PointCoord - 0.5;
    float ang = vSeed + uTime * uSpin * (fract(vSeed * 0.31831) - 0.5) * 2.0;
    float ca = cos(ang);
    float sa = sin(ang);
    vec2 uv = vec2(ca * pc.x - sa * pc.y, sa * pc.x + ca * pc.y) + 0.5;
    // The sprite map is white with a soft radial alpha falloff.
    float sprite = texture2D(uMap, uv).a;
    float a = vColor.a * sprite * vNear;
    // Soften where the sprite would slice into the local ground plane.
    float fragY = (vCenterY - vGroundY) + (0.5 - gl_PointCoord.y) * vSize;
    a *= mix(1.0, smoothstep(-0.4 * vSize, 0.02, fragY), uGroundFade);
    if (a < 0.003) discard;
    // Brighter, denser core while the texture keeps the soft edge falloff.
    // Output stays linear; values above 1.0 are kept by the HDR buffer and
    // tonemapped by the renderer / post chain.
    float core = sprite * sprite;
    gl_FragColor = vec4(vColor.rgb * (1.0 + 0.35 * core), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

// ---------------------------------------------------------------------------
// One preallocated pool. All per-particle state is in typed arrays; the
// position / colour / size / seed arrays back the BufferAttributes directly.
// An alive-index list (with slot->list position map) keeps update() O(alive)
// and swap-removes the dead in O(1). Uploads cover only the touched slot
// span, using preallocated update-range objects (no per-frame allocation).
// ---------------------------------------------------------------------------

class Pool {
  constructor(scene, texture, capacity, opts) {
    this.capacity = Math.max(1, capacity | 0);
    this.gravity = opts.gravity;         // m/s^2, negative = falls
    this.drag = opts.drag;               // 1/s exponential velocity damping
    this.bounce = opts.bounce || 0;      // ground restitution (sparks)
    this.flutter = opts.flutter || 0;    // sideways sway strength (confetti)
    this.maxFall = opts.maxFall || 0;    // terminal fall speed, 0 = none
    this.tumble = !!opts.tumble;         // size oscillation (confetti)
    this.turbulence = opts.turbulence || 0;
    this.fadeIn = opts.fadeIn !== undefined ? opts.fadeIn : 0.1;
    this.fadeOut = opts.fadeOut !== undefined ? opts.fadeOut : 0.5;
    this.colSqrt = !!opts.colSqrt;       // colour lerp curve: sqrt vs linear
    this.sizeScale = 1;                  // set by Particles per quality
    this.alphaScale = 1;
    this.cursor = 0;
    this.alive = 0;
    this.time = 0;
    this.dirty = false;
    this.dirtyMin = 0;
    this.dirtyMax = -1;

    const n = this.capacity;
    this.pos = new Float32Array(n * 3);
    this.groundY = new Float32Array(n);    // per-particle local road height
    this.groundY.fill(0.03);
    this.col = new Float32Array(n * 4);    // r, g, b, current alpha
    this.col0 = new Float32Array(n * 3);   // birth colour
    this.col1 = new Float32Array(n * 3);   // death colour (smoke lightens,
                                           // sparks cool, dust pales)
    this.size = new Float32Array(n);       // current world diameter, metres
    this.vel = new Float32Array(n * 3);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n);       // <= 0 means dead
    this.size0 = new Float32Array(n);
    this.size1 = new Float32Array(n);
    this.alpha0 = new Float32Array(n);
    this.gravScale = new Float32Array(n);
    this.seed = new Float32Array(n);
    this.aliveList = new Uint32Array(n);
    this.aliveIndex = new Int32Array(n);
    this.aliveIndex.fill(-1);
    // Park dead particles far below ground with zero size/alpha.
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -100;

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.pos, 3);
    const colAttr = new THREE.BufferAttribute(this.col, 4);
    const sizeAttr = new THREE.BufferAttribute(this.size, 1);
    const seedAttr = new THREE.BufferAttribute(this.seed, 1);
    const groundAttr = new THREE.BufferAttribute(this.groundY, 1);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    seedAttr.setUsage(THREE.DynamicDrawUsage);
    groundAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aSize', sizeAttr);
    geo.setAttribute('aSeed', seedAttr);
    geo.setAttribute('aGroundY', groundAttr);
    this.posAttr = posAttr;
    this.colAttr = colAttr;
    this.sizeAttr = sizeAttr;
    this.seedAttr = seedAttr;
    this.groundAttr = groundAttr;
    // Reused update-range objects: pushed into each attribute's
    // updateRanges, consumed (and the array cleared) by the renderer.
    this._rangePos = { start: 0, count: 0 };
    this._rangeCol = { start: 0, count: 0 };
    this._rangeSize = { start: 0, count: 0 };
    this._rangeSeed = { start: 0, count: 0 };
    this._rangeGround = { start: 0, count: 0 };

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uMap: { value: texture || fallbackMap() },
        uScale: { value: 800 },
        uMaxPx: { value: 512 },
        uTime: { value: 0 },
        uSpin: { value: opts.spin || 0 },
        uGroundFade: { value: opts.groundFade ? 1 : 0 },
        uNearFade: { value: opts.nearFade !== undefined ? opts.nearFade : 1 },
        // Fog uniforms (refreshed by the renderer when material.fog and
        // scene.fog are set; harmless otherwise).
        fogColor: { value: new THREE.Color(0xffffff) },
        fogNear: { value: 1 },
        fogFar: { value: 1000 },
        fogDensity: { value: 0.0007 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: opts.fog !== false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false; // particles roam; never cull the pool
    this.points.renderOrder = opts.renderOrder || 10;
    this.points.matrixAutoUpdate = false;
    this.points.visible = false;       // no draw call while empty
    if (scene && typeof scene.add === 'function') scene.add(this.points);
    this.scene = scene || null;
    this.disposed = false;
  }

  _touch(i) {
    if (!this.dirty) {
      this.dirty = true;
      this.dirtyMin = i;
      this.dirtyMax = i;
    } else {
      if (i < this.dirtyMin) this.dirtyMin = i;
      if (i > this.dirtyMax) this.dirtyMax = i;
    }
  }

  // Spawn (or recycle the oldest slot). Plain scalar args: no allocation.
  // (r,g,b) is the birth colour, (r1,g1,b1) the colour at death.
  // groundY is the local road height this particle settles/bounces on.
  spawn(x, y, z, vx, vy, vz, life, size0, size1, r, g, b, alpha, gravScale, r1, g1, b1, groundY) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    if (this.life[i] <= 0) {
      this.aliveIndex[i] = this.alive;
      this.aliveList[this.alive] = i;
      this.alive++;
    }
    const i3 = i * 3;
    const i4 = i * 4;
    const gy = typeof groundY === 'number' && Number.isFinite(groundY) ? groundY : 0.03;
    this.groundY[i] = gy;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y < gy ? gy : y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.col[i4] = r;
    this.col[i4 + 1] = g;
    this.col[i4 + 2] = b;
    this.col[i4 + 3] = 0; // alpha ramps in during update()
    this.col0[i3] = r;
    this.col0[i3 + 1] = g;
    this.col0[i3 + 2] = b;
    this.col1[i3] = r1 !== undefined ? r1 : r;
    this.col1[i3 + 1] = g1 !== undefined ? g1 : g;
    this.col1[i3 + 2] = b1 !== undefined ? b1 : b;
    this.age[i] = 0;
    this.life[i] = life > 0.01 ? life : 0.01;
    this.size0[i] = size0 * this.sizeScale;
    this.size1[i] = size1 * this.sizeScale;
    this.size[i] = this.size0[i];
    this.alpha0[i] = alpha * this.alphaScale;
    this.gravScale[i] = gravScale;
    this.seed[i] = Math.random() * Math.PI * 2;
    this.points.visible = true;
    this._touch(i);
  }

  // Upload the touched span. If a previous upload has not been consumed by
  // a render yet (updateRanges still queued), widen to the full buffer so
  // no earlier span is lost; the reused range objects make this free.
  _upload() {
    let lo = this.dirtyMin;
    let hi = this.dirtyMax;
    if (hi < lo) return;
    const queued = (Array.isArray(this.posAttr.updateRanges) && this.posAttr.updateRanges.length > 0) ||
      (Array.isArray(this.colAttr.updateRanges) && this.colAttr.updateRanges.length > 0);
    if (queued || hi - lo + 1 > this.capacity * 0.75) {
      lo = 0;
      hi = this.capacity - 1;
    }
    const span = hi - lo + 1;
    if (Array.isArray(this.posAttr.updateRanges)) {
      this._rangePos.start = lo * 3;
      this._rangePos.count = span * 3;
      this.posAttr.updateRanges.push(this._rangePos);
      this._rangeCol.start = lo * 4;
      this._rangeCol.count = span * 4;
      this.colAttr.updateRanges.push(this._rangeCol);
      this._rangeSize.start = lo;
      this._rangeSize.count = span;
      this.sizeAttr.updateRanges.push(this._rangeSize);
      this._rangeSeed.start = lo;
      this._rangeSeed.count = span;
      this.seedAttr.updateRanges.push(this._rangeSeed);
      this._rangeGround.start = lo;
      this._rangeGround.count = span;
      this.groundAttr.updateRanges.push(this._rangeGround);
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.seedAttr.needsUpdate = true;
    this.groundAttr.needsUpdate = true;
  }

  update(dt) {
    this.time += dt;
    if (this.alive <= 0) {
      if (this.dirty) {
        this._upload();
        this.dirty = false;
        this.points.visible = false;
      }
      return;
    }
    this.material.uniforms.uTime.value = this.time;
    const dragK = 1 / (1 + this.drag * dt);
    const grav = this.gravity * dt;
    const fadeIn = this.fadeIn;
    const fadeOutSpan = 1 - this.fadeOut;
    // Backwards over the alive list: swap-remove of the dead stays safe.
    for (let k = this.alive - 1; k >= 0; k--) {
      const i = this.aliveList[k];
      const life = this.life[i];
      const age = this.age[i] + dt;
      this._touch(i);
      if (age >= life) {
        this.life[i] = 0;
        this.alive--;
        const last = this.aliveList[this.alive];
        this.aliveList[k] = last;
        this.aliveIndex[last] = k;
        this.aliveIndex[i] = -1;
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
      if (this.turbulence > 0) {
        // Slow billow wander so puffs do not travel on rails.
        const ph = this.seed[i];
        vx += Math.sin(this.time * 1.6 + ph) * this.turbulence * dt;
        vz += Math.cos(this.time * 1.3 + ph * 1.7) * this.turbulence * dt;
      }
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
      const gy = this.groundY[i];
      if (y < gy) {
        y = gy;
        if (this.bounce > 0 && vy < -0.6) {
          vy = -vy * this.bounce;
          vx *= 0.72;
          vz *= 0.72;
        } else if (vy < 0) {
          vy = 0; // settle / skim along the local road height
        }
      }
      this.vel[i3] = vx;
      this.vel[i3 + 1] = vy;
      this.vel[i3 + 2] = vz;
      this.pos[i3] = x;
      this.pos[i3 + 1] = y;
      this.pos[i3 + 2] = z;
      // Size grows size0 -> size1 (ease-out); alpha in fast, out smooth.
      const t = age / life;
      let sz = this.size0[i] + (this.size1[i] - this.size0[i]) * (t * (2 - t));
      if (this.tumble) {
        // Paper flipping edge-on: projected size oscillates.
        sz *= 0.30 + 0.70 * Math.abs(Math.sin(this.time * 7.0 + this.seed[i] * 3.1));
      }
      this.size[i] = sz;
      const ct = this.colSqrt ? Math.sqrt(t) : t;
      const i4 = i * 4;
      this.col[i4] = this.col0[i3] + (this.col1[i3] - this.col0[i3]) * ct;
      this.col[i4 + 1] = this.col0[i3 + 1] + (this.col1[i3 + 1] - this.col0[i3 + 1]) * ct;
      this.col[i4 + 2] = this.col0[i3 + 2] + (this.col1[i3 + 2] - this.col0[i3 + 2]) * ct;
      let aIn = t / fadeIn;
      if (aIn > 1) aIn = 1;
      let aOut = (1 - t) / fadeOutSpan;
      if (aOut > 1) aOut = 1;
      aOut = aOut * aOut * (3 - 2 * aOut);
      this.col[i4 + 3] = this.alpha0[i] * aIn * aOut;
    }
    this._upload();
    this.dirty = false;
    if (this.alive <= 0) this.points.visible = false;
  }

  clear() {
    this.life.fill(0);
    this.col.fill(0);
    this.size.fill(0);
    this.groundY.fill(0.03);
    for (let i = 0; i < this.capacity; i++) this.pos[i * 3 + 1] = -100;
    this.alive = 0;
    this.aliveIndex.fill(-1);
    this.cursor = 0;
    this.dirty = true;
    this.dirtyMin = 0;
    this.dirtyMax = this.capacity - 1;
    this._upload();
    this.dirty = false;
    this.points.visible = false;
  }

  setScale(scale, maxPx) {
    this.material.uniforms.uScale.value = scale;
    if (maxPx !== undefined) this.material.uniforms.uMaxPx.value = maxPx;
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
// Weather parsing: accepts 'clear'|'cloudy'|'fog'|'lightRain'|'rain'|
// 'heavyRain'|'storm'|'wet'|... strings or objects like { type, condition,
// rain, intensity, precipitation, wetness }. Returns rain intensity 0..1.
// Exact matches first so the common per-frame call allocates nothing.
// ---------------------------------------------------------------------------

function rainIntensity(weather) {
  if (!weather) return 0;
  if (typeof weather === 'string') {
    switch (weather) {
      case 'clear': case 'cloudy': case 'overcast': case 'fog': return 0;
      case 'lightRain': case 'drizzle': return 0.35;
      case 'rain': return 0.7;
      case 'heavyRain': return 0.95;
      case 'storm': return 1;
      case 'wet': return 0.3;
      default: break;
    }
    const s = weather.toLowerCase();
    if (s.indexOf('storm') >= 0) return 1;
    if (s.indexOf('heavy') >= 0) return 0.95;
    if (s.indexOf('light') >= 0 || s.indexOf('drizzle') >= 0) return 0.35;
    if (s.indexOf('rain') >= 0) return 0.7;
    if (s.indexOf('wet') >= 0) return 0.3;
    return 0;
  }
  if (typeof weather === 'object') {
    const label = weather.type || weather.condition || weather.name || weather.kind;
    let base = typeof label === 'string' ? rainIntensity(label) : 0;
    if (weather.rain === true) base = Math.max(base, 0.7);
    else if (typeof weather.rain === 'number') base = Math.max(base, clamp(weather.rain, 0, 1));
    const inten = fin(weather.intensity, NaN);
    if (Number.isFinite(inten) && (base > 0 || weather.rain)) {
      base = Math.max(base, clamp(inten, 0, 1));
    }
    const precip = fin(weather.precipitation, NaN);
    if (Number.isFinite(precip) && precip > 0) base = Math.max(base, clamp(precip, 0, 1));
    const wet = fin(weather.wetness, NaN);
    if (Number.isFinite(wet) && wet > 0.55) base = Math.max(base, (wet - 0.55) * 0.9);
    return clamp(base, 0, 1);
  }
  return 0;
}

// Extract a road elevation from a surface sample (object {y}, number, or
// per-wheel array of samples). Returns NaN when none is present.
function surfaceElevation(v) {
  if (v == null) return NaN;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const y = surfaceElevation(v[i]);
      if (Number.isFinite(y)) return y;
    }
    return NaN;
  }
  if (typeof v === 'object') {
    const y = Number(v.y);
    return Number.isFinite(y) ? y : NaN;
  }
  return NaN;
}

// Confetti palette (vivid RGB triples).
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
// Accumulator slots per car: [smokeFront, smokeRear, dust, spray].
const ACC_STRIDE = 4;

export class Particles {
  // opts: { quality: 'low'|'medium'|'med'|'high'|'ultra' } (default 'high'),
  // a bare quality string/number, or a numeric total particle cap.
  constructor(scene, opts) {
    const o = opts && typeof opts === 'object' ? opts : { quality: opts };
    let quality = o.quality !== undefined ? o.quality : 'high';
    let cap;
    if (typeof quality === 'number' && Number.isFinite(quality)) {
      cap = clamp(Math.round(quality), 40, 6000);
      quality = cap >= 2600 ? 'ultra' : cap >= 1500 ? 'high' : cap >= 700 ? 'medium' : 'low';
    } else {
      const q = String(quality).toLowerCase();
      if (q === 'low') { cap = 400; quality = 'low'; }
      else if (q === 'med' || q === 'medium') { cap = 1000; quality = 'medium'; }
      else if (q === 'ultra') { cap = 3200; quality = 'ultra'; }
      else { cap = 2000; quality = 'high'; }
    }
    this.quality = quality;
    // Emission rate scale so smaller pools are not churned to nothing;
    // lower tiers compensate with larger, more opaque particles and a
    // tighter point-size clamp (fill rate is the real cost).
    this.rateScale = quality === 'ultra' ? 1.28 : quality === 'high' ? 1 :
      quality === 'medium' ? 0.62 : 0.36;
    const sizeScale = quality === 'ultra' ? 0.96 : quality === 'high' ? 1 :
      quality === 'medium' ? 1.10 : 1.22;
    const alphaScale = quality === 'ultra' ? 0.96 : quality === 'high' ? 1 :
      quality === 'medium' ? 1.12 : 1.28;
    this.maxPointPx = quality === 'ultra' ? 640 : quality === 'high' ? 512 :
      quality === 'medium' ? 384 : 256;
    this.scene = scene || null;
    this.disposed = false;
    this._manualScale = false;
    this._autoHeightPx = 0;
    this._wxKey = undefined;   // cached weather string -> rain intensity
    this._wxRain = 0;

    this.smokeTexture = makeSmokeTexture();
    this.softTexture = makeRadialTexture(false);
    this.hardTexture = makeRadialTexture(true);
    this.texture = this.smokeTexture; // back-compat alias

    // Pool split of the total cap; remainder goes to smoke (the hero pool).
    const dustCap = Math.max(4, Math.floor(cap * 0.20));
    const sprayCap = Math.max(4, Math.floor(cap * 0.30));
    const sparksCap = Math.max(4, Math.floor(cap * 0.04));
    const flameCap = Math.max(8, Math.floor(cap * 0.05));
    const confettiCap = Math.max(4, Math.floor(cap * 0.08));
    const smokeCap = Math.max(8,
      cap - dustCap - sprayCap - sparksCap - flameCap - confettiCap);

    this.smoke = new Pool(scene, this.smokeTexture, smokeCap, {
      gravity: 0.38, drag: 0.80, turbulence: 0.5, spin: 0.55,
      fadeIn: 0.07, fadeOut: 0.42, colSqrt: true,
      groundFade: true, nearFade: 1, renderOrder: 10,
    });
    this.dust = new Pool(scene, this.smokeTexture, dustCap, {
      gravity: -0.50, drag: 0.75, turbulence: 0.4, spin: 0.40,
      fadeIn: 0.08, fadeOut: 0.40, colSqrt: true,
      groundFade: true, nearFade: 1, renderOrder: 10,
    });
    this.spray = new Pool(scene, this.softTexture, sprayCap, {
      gravity: -4.2, drag: 0.65, turbulence: 0.3, spin: 0.25,
      fadeIn: 0.06, fadeOut: 0.45, colSqrt: true,
      groundFade: true, nearFade: 1, renderOrder: 11,
    });
    this.sparks = new Pool(scene, this.hardTexture, sparksCap, {
      gravity: -13, drag: 0.12, bounce: 0.38, additive: true, fog: false,
      fadeIn: 0.02, fadeOut: 0.55, colSqrt: true, nearFade: 0.35,
      renderOrder: 12,
    });
    this.flames = new Pool(scene, this.softTexture, flameCap, {
      gravity: 1.0, drag: 3.0, additive: true, fog: false,
      fadeIn: 0.05, fadeOut: 0.18, colSqrt: true, nearFade: 0.35,
      renderOrder: 14,
    });
    this.confetti = new Pool(scene, this.hardTexture, confettiCap, {
      gravity: -3.2, drag: 1.7, flutter: 2.4, maxFall: 1.9, tumble: true,
      fadeIn: 0.03, fadeOut: 0.82, nearFade: 0.6, renderOrder: 13,
    });
    this.pools = [this.smoke, this.dust, this.spray, this.sparks, this.flames, this.confetti];
    this.capacity = 0;
    for (let i = 0; i < this.pools.length; i++) {
      this.pools[i].sizeScale = sizeScale;
      this.pools[i].alphaScale = alphaScale;
      this.pools[i].material.uniforms.uMaxPx.value = this.maxPointPx;
      this.capacity += this.pools[i].capacity;
    }

    // Per-car fractional emission accumulators + pattern counters.
    // Preallocated; cars beyond MAX_CARS share the last slot.
    this.acc = new Float32Array(MAX_CARS * ACC_STRIDE);
    this.toggle = new Uint8Array(MAX_CARS * ACC_STRIDE);
    this._backfirePrev = new Uint8Array(MAX_CARS); // rising-edge latch per car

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
    this._manualScale = true;
    this._applyScale(clamp(fin(scale, 800), 50, 8000));
  }

  _applyScale(scale) {
    for (let i = 0; i < this.pools.length; i++) {
      this.pools[i].setScale(scale, this.maxPointPx);
    }
  }

  // Nobody calls resize() in the current integration, so until they do,
  // fit the point scale to the viewport height (default 70 deg FOV)
  // instead of leaving the fixed 800 default, which oversizes every puff
  // by ~55% at 720p. resize()/setPixelScale() take over permanently.
  _autoScale() {
    if (this._manualScale || typeof window === 'undefined') return;
    const h = Math.round((window.innerHeight || 0) * (window.devicePixelRatio || 1));
    if (h > 0 && h !== this._autoHeightPx) {
      this._autoHeightPx = h;
      this._applyScale(clamp(h / (2 * Math.tan(35 * Math.PI / 180)), 50, 8000));
    }
  }

  get activeCount() {
    let n = 0;
    for (let i = 0; i < this.pools.length; i++) n += this.pools[i].alive;
    return n;
  }

  // Pool-occupancy throttle: as a pool fills, emit less so existing
  // particles live out their life instead of being recycled early.
  _occupancy(pool) {
    return clamp(1.2 - pool.alive / pool.capacity, 0.3, 1);
  }

  // -------------------------------------------------------------------------
  // Per-frame update. states / surfaces are aligned arrays (a single state
  // object is also accepted; surfaces may be per-car or per-wheel arrays).
  // Emission runs before integration so fresh particles are visible this
  // frame instead of one frame late.
  // -------------------------------------------------------------------------
  update(dt, states, surfaces, weather) {
    if (this.disposed) return;
    dt = clamp(fin(dt, 0), 0, 0.05); // clamp tab-switch hitches
    if (dt <= 0) return;
    this._autoScale();

    const isArr = Array.isArray(states);
    const count = isArr ? states.length : states ? 1 : 0;

    if (count > 0) {
      let rain;
      if (typeof weather === 'string' || weather === null || weather === undefined) {
        if (weather === this._wxKey) {
          rain = this._wxRain;
        } else {
          rain = rainIntensity(weather);
          this._wxKey = weather;
          this._wxRain = rain;
        }
      } else {
        rain = rainIntensity(weather);
      }
      // Share the emission budget when the grid is large.
      const gridScale = count > 10 ? 10 / count : 1;
      const rateMul = this.rateScale * gridScale;
      const smokeOcc = this._occupancy(this.smoke);
      const dustOcc = this._occupancy(this.dust);
      const sprayOcc = this._occupancy(this.spray);
      const wetSmoke = 1 - 0.45 * rain; // wet tyres smoke less, spray more

      for (let ci = 0; ci < count; ci++) {
        const st = isArr ? states[ci] : states;
        if (!st || typeof st !== 'object') continue;
        const x = fin(st.x, NaN);
        const z = fin(st.z, NaN);
        if (!Number.isFinite(x) || !Number.isFinite(z)) continue;

        // Surface: aligned sample/string, per-wheel array, or state field.
        let surfRaw = Array.isArray(surfaces) ? surfaces[ci] : surfaces;
        // Local road height: state.y > surface.y > 0, +0.05 clearance.
        let surfY = surfaceElevation(surfRaw);
        if (!Number.isFinite(surfY)) surfY = surfaceElevation(st.surface);
        const groundElev = Number.isFinite(st.y) ? st.y : (Number.isFinite(surfY) ? surfY : 0);
        const groundY = groundElev + 0.05;
        let surfName = null;
        if (Array.isArray(surfRaw)) {
          for (let w = 0; w < surfRaw.length; w++) {
            const e = surfRaw[w];
            const nm = typeof e === 'string' ? e : e && typeof e === 'object' ? e.surface : null;
            if (nm === 'grass' || nm === 'gravel' || nm === 'sand' || nm === 'dirt') {
              surfName = nm;
              break;
            }
            if (surfName === null) surfName = nm;
          }
        } else if (typeof surfRaw === 'string') {
          surfName = surfRaw;
        } else if (surfRaw && typeof surfRaw === 'object') {
          surfName = surfRaw.surface;
        }
        if (surfName === null || surfName === undefined) surfName = st.surface;
        const gravel = surfName === 'gravel' || surfName === 'sand';
        const offRoad = gravel || surfName === 'grass' || surfName === 'dirt';

        // Velocity / speed, with fallbacks between the representations.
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
        const slot = (ci < MAX_CARS ? ci : MAX_CARS - 1) * ACC_STRIDE;

        // --- Tyre smoke, per axle ---
        const slipF = Math.abs(fin(st.slipAngleF, 0));
        const slipR = Math.abs(fin(st.slipAngleR, 0));
        const speedGate = clamp((speed - 2.5) / 7, 0, 1);
        let frontI = slipIntensity(slipF) * speedGate;
        let rearI = slipIntensity(slipR) * speedGate;
        if (speed > 7 && vFwd > 3) {
          // Drift angle of the velocity vector vs. where the car points.
          const drift = Math.atan2(Math.abs(vLat), vFwd);
          const driftI = slipIntensity(drift + 0.02);
          if (driftI > rearI) rearI = driftI;
          if (driftI * 0.45 > frontI) frontI = driftI * 0.45;
        }
        // Wheelspin and lockup are the same signal: |tyre surface speed -
        // road speed|. wheelSpin is rad/s, tyre radius ~0.33 m.
        let diffMax = 0;
        const ws = st.wheelSpin;
        if (Array.isArray(ws) && ws.length >= 4) {
          const spinF = (fin(ws[0], 0) + fin(ws[1], 0)) * 0.5 * 0.33;
          const spinR = (fin(ws[2], 0) + fin(ws[3], 0)) * 0.5 * 0.33;
          const diffF = Math.abs(spinF - vFwd);
          const diffR = Math.abs(spinR - vFwd);
          diffMax = diffF > diffR ? diffF : diffR;
          if (diffF > 3) {
            const bi = 0.3 + 0.7 * clamp((diffF - 3) / 13, 0, 1);
            if (bi > frontI) frontI = bi;
          }
          if (diffR > 3) {
            const bi = 0.3 + 0.7 * clamp((diffR - 3) / 13, 0, 1);
            if (bi > rearI) rearI = bi;
          }
        }
        if (offRoad) {
          frontI *= 0.2; // dust takes over off the asphalt
          rearI *= 0.2;
        }
        const smokeRate = 60 * rateMul * smokeOcc * wetSmoke;
        this.emitSmoke(slot, dt, frontI > 0.03 ? smokeRate * frontI : 0,
          x, z, fx, fz, rx, rz, vx, vz, vLat, 1.35, frontI, groundY);
        this.emitSmoke(slot + 1, dt, rearI > 0.03 ? smokeRate * rearI : 0,
          x, z, fx, fz, rx, rz, vx, vz, vLat, -1.35, rearI, groundY);

        // --- Dust on grass / gravel (also from a stationary wheelspin) ---
        let dustRate = 0;
        const dustSpeed = Math.max(speed, Math.min(diffMax, 18));
        if (offRoad && dustSpeed > 4) {
          const base = gravel ? 128 : 75;
          const curve = clamp((dustSpeed - 4) / 20, 0.12, 1);
          const slipBoost = 1 + 0.5 * Math.max(frontI, rearI);
          dustRate = base * curve * slipBoost * rateMul * dustOcc *
            (1 - (gravel ? 0.55 : 0.75) * rain);
        }
        this.emitDust(slot + 2, dt, dustRate, x, z, fx, fz, rx, rz, vx, vz, speed, gravel, groundY);

        // --- Rain spray behind the car ---
        let sprayRate = 0;
        if (rain > 0 && speed > 7) {
          const curve = clamp((speed - 7) / 30, 0, 1);
          sprayRate = 185 * rain * (0.15 + 0.85 * curve) * rateMul * sprayOcc;
        }
        this.emitSpray(slot + 3, dt, sprayRate, x, z, fx, fz, rx, rz,
          vx, vz, speed, groundY, rain);

        // --- Exhaust backfire on a rising edge of state.exhaustPop ---
        const bSlot = ci < MAX_CARS ? ci : MAX_CARS - 1;
        const pop = st.exhaustPop === true ? 1 : 0;
        if (pop && this._backfirePrev[bSlot] === 0) {
          // Rear tailpipe offset for heading 0 facing -Z:
          // (-sin h * 2.15, y + 0.34, +cos h * 2.15); rear dir = (-fx, -fz).
          this._emitBackfire(
            x - fx * 2.15, groundElev + 0.34, z - fz * 2.15,
            -fx, -fz, 9, groundY,
          );
        }
        this._backfirePrev[bSlot] = pop;
      }
    }

    for (let i = 0; i < this.pools.length; i++) this.pools[i].update(dt);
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

  _next(idx) {
    const c = this.toggle[idx];
    this.toggle[idx] = (c + 1) & 255;
    return c;
  }

  emitSmoke(idx, dt, rate, x, z, fx, fz, rx, rz, vx, vz, vLat, axle, intensity, groundY) {
    const n = this.take(idx, dt, rate);
    const baseAlpha = 0.13 + 0.30 * clamp(intensity, 0, 1);
    const gy = Number.isFinite(groundY) ? groundY : 0.05;
    for (let k = 0; k < n; k++) {
      const c = this._next(idx);
      const side = (c & 1) ? 0.82 : -0.82;
      // Spawn at the contact patch, slightly behind the axle line.
      const along = axle - 0.25;
      const px = x + fx * along + rx * side + rand(-0.14, 0.14);
      const pz = z + fz * along + rz * side + rand(-0.14, 0.14);
      const lat = -vLat * 0.10 + rand(-0.55, 0.55);
      const back = rand(0.2, 1.4);
      const pvx = vx * 0.16 - fx * back + rx * lat;
      const pvz = vz * 0.16 - fz * back + rz * lat;
      const grey0 = rand(0.58, 0.78);        // darker, denser at birth
      const grey1 = rand(0.88, 0.98);        // pale as it expands/dilutes
      if (c % 3 === 0) {
        // Dense core hugging the tyre.
        this.smoke.spawn(
          px, gy + rand(0.0, 0.18), pz,
          pvx, rand(0.35, 1.0), pvz,
          rand(0.9, 1.6),
          rand(0.32, 0.55), rand(1.5, 2.3),
          grey0, grey0, grey0 * 1.02,
          baseAlpha * 1.55,
          rand(0.6, 1.2),
          grey1, grey1, grey1,
          gy,
        );
      } else {
        // Large faint billow that forms the lingering cloud.
        this.smoke.spawn(
          px, gy + rand(0.03, 0.29), pz,
          pvx, rand(0.45, 1.25), pvz,
          rand(1.5, 2.8),
          rand(0.55, 0.90), rand(2.6, 4.0),
          grey0, grey0, grey0 * 1.02,
          baseAlpha * 0.75,
          rand(0.6, 1.2),
          grey1, grey1, grey1,
          gy,
        );
      }
    }
  }

  emitDust(idx, dt, rate, x, z, fx, fz, rx, rz, vx, vz, speed, gravel, groundY) {
    const n = this.take(idx, dt, rate);
    const gy = Number.isFinite(groundY) ? groundY : 0.05;
    const speedK = clamp(speed / 45, 0, 1);
    for (let k = 0; k < n; k++) {
      const c = this._next(idx) % 9;
      if (gravel) {
        // Warm amber rooster tail from the rear wheels + loose pebble kick-up.
        const pebble = c >= 6;
        const wheel = pebble ? c - 6 : c;
        // Rear-biased wheel order: RL RR RL RR FL FR; pebbles rear only.
        const axle = (pebble || (wheel !== 4 && wheel !== 5)) ? -1.35 : 1.35;
        const side = (wheel & 1) === 0 ? -0.82 : 0.82;
        const along = axle - (pebble ? 0.38 : 0.25);
        const px = x + fx * along + rx * side + rand(-0.22, 0.22);
        const pz = z + fz * along + rz * side + rand(-0.22, 0.22);
        const shade = rand(0.86, 1.14);
        const back = rand(0.8, 2.8) + speed * (0.045 + 0.03 * speedK);
        const lat = rand(-1.25, 1.25);
        const carry = pebble ? 0.26 : 0.22;
        const pvx = vx * carry - fx * back + rx * lat;
        const pvz = vz * carry - fz * back + rz * lat;
        if (pebble) {
          // Coarse chips and grit flung up in the rooster tail.
          const pr = rand(0.46, 0.62) * shade;
          const pg = rand(0.35, 0.48) * shade;
          const pb = rand(0.22, 0.32) * shade;
          this.dust.spawn(
            px, gy + rand(0.02, 0.20), pz,
            pvx, rand(2.4, 4.6) + speed * 0.045, pvz,
            rand(0.45, 0.95),
            rand(0.12, 0.22), rand(0.30, 0.52),
            pr, pg, pb,
            rand(0.38, 0.58),
            rand(1.15, 1.75),
            pr + (0.72 - pr) * 0.35, pg + (0.58 - pg) * 0.35, pb + (0.38 - pb) * 0.35,
            gy,
          );
        } else {
          const r0 = rand(0.78, 0.92) * shade;
          const g0 = rand(0.62, 0.74) * shade;
          const b0 = rand(0.40, 0.50) * shade;
          this.dust.spawn(
            px, gy + rand(0.0, 0.30), pz,
            pvx, rand(1.0, 2.6) + speed * (0.025 + 0.045 * speedK), pvz,
            rand(1.2, 2.8),
            rand(0.55, 0.98), rand(2.6, 4.8),
            r0, g0, b0,
            rand(0.20, 0.33),
            rand(0.35, 0.9),
            r0 + (0.88 - r0) * 0.55, g0 + (0.78 - g0) * 0.55, b0 + (0.60 - b0) * 0.55,
            gy,
          );
        }
      } else {
        // Grass / dirt: olive-brown dust from all four wheels, rear-biased.
        const wheel = c % 6;
        const axle = (wheel === 3 || wheel === 5) ? 1.35 : -1.35;
        const side = (wheel & 1) === 0 ? -0.82 : 0.82;
        const along = axle - 0.25;
        const px = x + fx * along + rx * side + rand(-0.2, 0.2);
        const pz = z + fz * along + rz * side + rand(-0.2, 0.2);
        const shade = rand(0.85, 1.12);
        const r0 = 0.55 * shade;
        const g0 = 0.48 * shade;
        const b0 = 0.30 * shade;
        const back = rand(0.5, 2.2) + speed * 0.03;
        const lat = rand(-0.9, 0.9);
        this.dust.spawn(
          px, gy + rand(0.0, 0.25), pz,
          vx * 0.22 - fx * back + rx * lat,
          rand(0.7, 2.2) + speed * 0.02,
          vz * 0.22 - fz * back + rz * lat,
          rand(1.1, 2.6),
          rand(0.50, 0.90), rand(2.4, 4.2),
          r0, g0, b0,
          rand(0.14, 0.26),
          rand(0.4, 1.0),
          r0 + (0.82 - r0) * 0.55, g0 + (0.78 - g0) * 0.55, b0 + (0.68 - b0) * 0.55,
          gy,
        );
      }
    }
  }

  emitSpray(idx, dt, rate, x, z, fx, fz, rx, rz, vx, vz, speed, groundY, rain) {
    const n = this.take(idx, dt, rate);
    const gy = Number.isFinite(groundY) ? groundY : 0.05;
    const wet = clamp(fin(rain, 0.7), 0.35, 1);
    const speedK = clamp(speed / 55, 0, 1);
    for (let k = 0; k < n; k++) {
      const c = this._next(idx) % 7;
      const pale = rand(0.86, 1.06);
      if (c === 0 || c === 1 || c === 6) {
        // Rooster-tail plume off each rear tyre (plus centre diffuser mist):
        // weak gravity, grows large, rises higher with speed and rain.
        const side = c === 0 ? -0.82 : c === 1 ? 0.82 : rand(-0.38, 0.38);
        const along = (c === 6 ? -1.80 : -1.60) - rand(0, 0.22);
        const px = x + fx * along + rx * side + rand(-0.16, 0.16);
        const pz = z + fz * along + rz * side + rand(-0.16, 0.16);
        const back = 1.4 + speed * rand(0.10, 0.22);
        const lat = rand(-1.1, 1.1) + (c === 0 ? -0.35 : c === 1 ? 0.35 : 0);
        this.spray.spawn(
          px, gy + rand(0.0, 0.26), pz,
          vx * 0.30 - fx * back + rx * lat,
          (rand(1.3, 2.7) + speed * (0.075 + 0.04 * speedK)) * (0.78 + 0.22 * wet),
          vz * 0.30 - fz * back + rz * lat,
          rand(0.95, 1.65),
          rand(0.62, 1.02), rand(2.6, 4.1),
          0.74 * pale, 0.82 * pale, 0.92 * pale,
          rand(0.11, 0.21) * (0.85 + 0.15 * wet),
          0.22,
          0.88 * pale, 0.92 * pale, 0.97 * pale,
          gy,
        );
      } else if (c === 2 || c === 3) {
        // Ballistic droplets thrown up and back by the tread.
        const side = c === 2 ? -0.82 : 0.82;
        const along = -1.62 - rand(0, 0.18);
        const px = x + fx * along + rx * side + rand(-0.16, 0.16);
        const pz = z + fz * along + rz * side + rand(-0.16, 0.16);
        const back = 1.2 + speed * rand(0.11, 0.23);
        const lat = rand(-1.6, 1.6);
        this.spray.spawn(
          px, gy + rand(0.0, 0.24), pz,
          vx * 0.34 - fx * back + rx * lat,
          rand(2.0, 4.6) + speed * (0.055 + 0.035 * speedK),
          vz * 0.34 - fz * back + rz * lat,
          rand(0.55, 1.0),
          rand(0.16, 0.32), rand(0.46, 0.88),
          0.80 * pale, 0.87 * pale, 0.96 * pale,
          rand(0.28, 0.46) * (0.85 + 0.15 * wet),
          2.25,
          0.88 * pale, 0.92 * pale, 0.98 * pale,
          gy,
        );
      } else {
        // Trailing mist wake left hanging behind the car: a fuller, lower
        // plume that stretches further back with speed.
        const side = c === 4 ? rand(-0.76, -0.12) : rand(0.12, 0.76);
        const along = -1.95 - rand(0, 0.65) - speedK * 0.35;
        const px = x + fx * along + rx * side;
        const pz = z + fz * along + rz * side;
        const back = 0.6 + speed * rand(0.04, 0.10);
        const lat = rand(-0.9, 0.9);
        this.spray.spawn(
          px, gy + rand(0.02, 0.34) + speedK * 0.10, pz,
          vx * 0.24 - fx * back + rx * lat,
          rand(0.55, 1.45) + speed * 0.028,
          vz * 0.24 - fz * back + rz * lat,
          rand(1.15, 2.05),
          rand(0.76, 1.25), rand(3.0, 4.9),
          0.76 * pale, 0.83 * pale, 0.92 * pale,
          rand(0.09, 0.17) * (0.85 + 0.15 * wet),
          0.16,
          0.87 * pale, 0.91 * pale, 0.97 * pale,
          gy,
        );
      }
    }
  }

  // Additive exhaust backfire flash shared by burst('backfire') and the
  // automatic state.exhaustPop path. dirX/dirZ = backward tailpipe axis when
  // known; zero falls back to a radial fan. Scalar args: no allocation.
  _emitBackfire(x, y, z, dirX, dirZ, count, gy) {
    const pool = this.flames;
    if (!pool) return 0;
    const n = clamp(Math.round(fin(count, 8)), 0, pool.capacity);
    const hasDir = dirX !== 0 || dirZ !== 0;
    for (let i = 0; i < n; i++) {
      // Alternate blue-white cores and fiery orange-amber flashes.
      const core = (i & 1) === 0;
      const spd = core ? rand(3.6, 7.8) : rand(2.8, 6.8);
      let vx;
      let vz;
      if (hasDir) {
        const lat = rand(-0.78, 0.78);
        vx = (dirX - dirZ * lat) * spd;
        vz = (dirZ + dirX * lat) * spd;
      } else {
        const theta = Math.random() * Math.PI * 2;
        vx = Math.cos(theta) * spd;
        vz = Math.sin(theta) * spd;
      }
      const vy = rand(-0.5, 1.5) + (core ? 0 : 0.35);
      const px = x + rand(-0.08, 0.08);
      const py = y + rand(-0.08, 0.10);
      const pz = z + rand(-0.08, 0.08);
      if (core) {
        this.flames.spawn(
          px, py, pz, vx, vy, vz,
          rand(0.12, 0.15),
          rand(0.14, 0.26), rand(0.30, 0.52),
          0.72, 0.88, 1.25,
          rand(0.85, 1.0),
          rand(0.7, 1.1),
          0.22, 0.42, 1.0,
          gy,
        );
      } else {
        this.flames.spawn(
          px, py, pz, vx, vy, vz,
          rand(0.13, 0.16),
          rand(0.22, 0.40), rand(0.62, 1.05),
          1.25, 0.82, 0.28,
          rand(0.80, 1.0),
          rand(0.7, 1.1),
          0.85, 0.16, 0.02,
          gy,
        );
      }
    }
    return n;
  }

  // -------------------------------------------------------------------------
  // One-shot bursts. kind: 'sparks' (collision; aliases 'spark', 'impact',
  // 'collision'), 'backfire' (exhaust flame flash) or 'confetti' (finish).
  // 'smoke' / 'dust' / 'spray' puffs are also accepted. count is optional;
  // optional groundY sets the local road height particles settle/bounce on
  // (default 0.03). Returns spawned.
  // -------------------------------------------------------------------------
  burst(x, y, z, kind, count, groundY) {
    if (this.disposed) return 0;
    x = fin(x, 0);
    y = fin(y, 0.4);
    z = fin(z, 0);
    const gy = typeof groundY === 'number' && Number.isFinite(groundY) ? groundY : 0.03;
    const k = typeof kind === 'string' ? kind.toLowerCase() : '';

    if (k === 'sparks' || k === 'spark' || k === 'impact' || k === 'collision') {
      const n = clamp(Math.round(fin(count, 36)), 0, this.sparks.capacity);
      for (let i = 0; i < n; i++) {
        // Fast, mostly horizontal fan; brighter cooling curve:
        // white-hot -> bright orange -> deep red.
        const theta = Math.random() * Math.PI * 2;
        const up = rand(-0.10, 0.85);
        const horiz = Math.sqrt(Math.max(0, 1 - up * up * 0.6));
        const spd = rand(2.5, 11);
        const heat = Math.random(); // 0 = bright orange, 1 = white-hot
        const glow = i % 5 === 4;   // every fifth is a larger soft glow
        this.sparks.spawn(
          x + rand(-0.1, 0.1), Math.max(gy + 0.02, y + rand(-0.1, 0.1)), z + rand(-0.1, 0.1),
          Math.cos(theta) * horiz * spd,
          up * spd * 0.8 + rand(0.5, 2.0),
          Math.sin(theta) * horiz * spd,
          rand(0.32, 1.05),
          glow ? rand(0.10, 0.17) : rand(0.035, 0.075), 0.012,
          1.0, 0.62 + 0.38 * heat, 0.20 + 0.74 * heat * heat,
          glow ? rand(0.34, 0.50) : rand(0.84, 1.0),
          rand(0.85, 1.15),
          0.62, 0.10, 0.015,
          gy,
        );
      }
      return n;
    }

    if (k === 'backfire') {
      const n = clamp(Math.round(fin(count, 8)), 0, this.flames.capacity);
      return this._emitBackfire(x, y, z, 0, 0, n, gy);
    }

    if (k === 'confetti') {
      const n = clamp(Math.round(fin(count, 160)), 0, this.confetti.capacity);
      for (let i = 0; i < n; i++) {
        const theta = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * 1.8;
        const c = ((Math.random() * 8) | 0) * 3;
        this.confetti.spawn(
          x + Math.cos(theta) * rad,
          Math.max(gy + 0.2, y) + rand(0, 1.2),
          z + Math.sin(theta) * rad,
          Math.cos(theta) * rand(0.5, 3.5),
          rand(4.0, 9.0),
          Math.sin(theta) * rand(0.5, 3.5),
          rand(3.0, 5.0),
          rand(0.09, 0.16), rand(0.09, 0.16),
          CONFETTI[c], CONFETTI[c + 1], CONFETTI[c + 2],
          0.95,
          rand(0.75, 1.25),
          CONFETTI[c], CONFETTI[c + 1], CONFETTI[c + 2],
          gy,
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
        const r = (k === 'dust' ? 0.62 : k === 'spray' ? 0.76 : 0.70) * shade;
        const g = (k === 'dust' ? 0.55 : k === 'spray' ? 0.83 : 0.70) * shade;
        const b = (k === 'dust' ? 0.40 : k === 'spray' ? 0.92 : 0.72) * shade;
        pool.spawn(
          x + rand(-0.3, 0.3), Math.max(gy + 0.02, y + rand(-0.15, 0.3)), z + rand(-0.3, 0.3),
          Math.cos(theta) * spd, rand(0.6, 2.2), Math.sin(theta) * spd,
          rand(0.8, 1.8),
          rand(0.5, 0.9), rand(1.8, 3.0),
          r, g, b,
          rand(0.22, 0.40),
          1,
          Math.min(1, r * 1.25), Math.min(1, g * 1.25), Math.min(1, b * 1.25),
          gy,
        );
      }
      return n;
    }

    return 0; // unknown kind: ignore rather than throw
  }

  clear() {
    for (let i = 0; i < this.pools.length; i++) this.pools[i].clear();
    this.acc.fill(0);
    this._backfirePrev.fill(0);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (let i = 0; i < this.pools.length; i++) this.pools[i].dispose();
    this.smokeTexture.dispose();
    this.softTexture.dispose();
    this.hardTexture.dispose();
  }
}

export default Particles;
