// environment.js — sky, lighting, weather for WEB-AC (original, procedural).
//
// API (CONTRACT / task B4-3):
//   const env = new Environment(scene, { quality: 'high'|'medium'|'low',
//                                        startPos?: {x,z}|Vector3,   // floodlights
//                                        renderer?: THREE.WebGLRenderer });
//   env.set('dawn'|'noon'|'dusk'|'night', 'clear'|'overcast'|'rain'|'fog');
//   env.update(dt, focusPos, camera?);   // focusPos: Vector3 | {x,z} | vehicle state
//   env.dispose();
//   env.sun (DirectionalLight, shadows), env.hemi (HemisphereLight),
//   env.fogDensity, env.gripFactor (rain .78 / fog .92 / else 1), env.isNight,
//   env.timeOfDay, env.weather, env.ambient, env.group
//
// set() updates gripFactor/fogDensity/isNight immediately (gameplay-facing),
// while all visuals lerp to the new preset over ~2 s inside update().
// Integration note: enable renderer.shadowMap (done for you if you pass
// opts.renderer); car headlights are handled by the car mesh, not here.

import * as THREE from 'three';

const TIMES = ['dawn', 'noon', 'dusk', 'night'];
const WEATHERS = ['clear', 'overcast', 'rain', 'fog'];

// Sun/moon direction from azimuth/elevation (degrees). Colours are sRGB hex.
const TIME_PRESETS = {
  dawn: {
    az: 35, el: 9, sun: 0xffb36b, sunI: 2.3,
    top: 0x3a5a8c, horizon: 0xf2a56b, bottom: 0x4a3b33,
    hemiSky: 0x8fb0d8, hemiGround: 0x5c4a3a, hemiI: 0.55,
    amb: 0xffd9b0, ambI: 0.12, fog: 0xd9a37e, fogBase: 0.0016,
    stars: 0.12, flood: 0.25, disc: 0xffc98a, discScale: 150,
  },
  noon: {
    az: 125, el: 62, sun: 0xfff2dd, sunI: 3.2,
    top: 0x2f6fd0, horizon: 0xbcd9ef, bottom: 0x6b7a66,
    hemiSky: 0xbcd8ff, hemiGround: 0x6f7f5e, hemiI: 0.85,
    amb: 0xffffff, ambI: 0.15, fog: 0xbcd3e6, fogBase: 0.0007,
    stars: 0, flood: 0, disc: 0xfff6e0, discScale: 120,
  },
  dusk: {
    az: 208, el: 7, sun: 0xff7a3c, sunI: 2.0,
    top: 0x2c3a6e, horizon: 0xf07f4a, bottom: 0x3a2f33,
    hemiSky: 0x7d86c0, hemiGround: 0x4c3a34, hemiI: 0.5,
    amb: 0xffc4a0, ambI: 0.11, fog: 0xc47a5e, fogBase: 0.0018,
    stars: 0.3, flood: 0.45, disc: 0xff9a55, discScale: 165,
  },
  night: { // "sun" becomes dim blue moonlight from el 38°
    az: 252, el: 38, sun: 0x8fb4ff, sunI: 0.38,
    top: 0x050a1c, horizon: 0x16233f, bottom: 0x05070d,
    hemiSky: 0x2a3d66, hemiGround: 0x141a14, hemiI: 0.34,
    amb: 0x33415e, ambI: 0.2, fog: 0x0d1626, fogBase: 0.0022,
    stars: 1, flood: 1, disc: 0xdfe9ff, discScale: 62,
  },
};

// Weather modifiers multiplied/added onto the time-of-day preset.
const WEATHER_PRESETS = {
  clear:    { sunF: 1.0,  hemiF: 1.0,  fogAdd: 0,      cloud: 0.22, cloudOp: 0.55,
              cloudDark: 0,    rain: 0, starF: 1, grey: 0,    grip: 1 },
  overcast: { sunF: 0.35, hemiF: 0.78, fogAdd: 0.0012, cloud: 0.95, cloudOp: 0.92,
              cloudDark: 0.35, rain: 0, starF: 0, grey: 0.55, grip: 1 },
  rain:     { sunF: 0.22, hemiF: 0.55, fogAdd: 0.0035, cloud: 1.0,  cloudOp: 0.96,
              cloudDark: 0.55, rain: 1, starF: 0, grey: 0.7,  grip: 0.78 },
  fog:      { sunF: 0.3,  hemiF: 0.7,  fogAdd: 0.011,  cloud: 0.6,  cloudOp: 0.8,
              cloudDark: 0.25, rain: 0, starF: 0, grey: 0.75, grip: 0.92 },
};

const QUALITY = {
  high:   { shadow: 2048, rain: 1500, stars: 900, clouds: 140, shadowExtent: 95 },
  medium: { shadow: 1024, rain: 900,  stars: 550, clouds: 95,  shadowExtent: 80 },
  low:    { shadow: 0,    rain: 400,  stars: 300, clouds: 55,  shadowExtent: 0 },
};

const NUM_KEYS = ['sunI', 'hemiI', 'ambI', 'fogDensity', 'stars', 'flood',
  'cloud', 'cloudOp', 'rain', 'discScale', 'discOp', 'envI'];
const COL_KEYS = ['sun', 'top', 'horizon', 'bottom', 'hemiSky', 'hemiGround',
  'amb', 'fog', 'disc', 'cloudCol'];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Deterministic RNG so cloud/star/rain layouts are stable run to run.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Accepts Vector3-like, {x,z} (vehicle state) or null; writes into out.
function readPos(p, out) {
  if (!p) return false;
  const x = p.x, z = p.z;
  if (!isNum(x) || !isNum(z)) return false;
  out.set(x, isNum(p.y) ? p.y : 0, z);
  return true;
}

function parseQuality(q) {
  if (q === 2 || q === 'ultra') return 'high';
  if (q === 1 || q === 'med') return 'medium';
  if (q === 0) return 'low';
  return QUALITY[q] ? q : 'high';
}

// Soft radial disc texture without needing a DOM canvas (node-safe).
function discTexture() {
  const s = 128, data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x / (s - 1)) * 2 - 1, dy = (y / (s - 1)) * 2 - 1;
    const d = Math.sqrt(dx * dx + dy * dy);
    const core = clamp((0.34 - d) / 0.06, 0, 1);          // hard-ish disc
    const halo = Math.pow(clamp(1 - d, 0, 1), 2.4) * 0.55; // glow falloff
    const a = clamp(core + halo, 0, 1);
    const i = (y * s + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(a * 255);
  }
  const tex = new THREE.DataTexture(data, s, s);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class Environment {
  constructor(scene, opts = {}) {
    if (!scene || typeof scene.add !== 'function') {
      throw new TypeError('Environment: a THREE.Scene is required');
    }
    if (typeof opts === 'string') opts = { quality: opts };
    opts = opts || {};
    this.scene = scene;
    this.quality = parseQuality(opts.quality);
    const q = QUALITY[this.quality];
    this._q = q;
    this._disposed = false;
    this._time = 0;
    this._focus = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
    this._hasCam = false;
    this.timeOfDay = TIMES.includes(opts.timeOfDay) ? opts.timeOfDay : 'noon';
    this.weather = WEATHERS.includes(opts.weather) ? opts.weather : 'clear';

    if (opts.renderer && opts.renderer.shadowMap) {
      opts.renderer.shadowMap.enabled = q.shadow > 0;
      opts.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.group = new THREE.Group();
    this.group.name = 'environment';
    scene.add(this.group);

    // ---- lights -----------------------------------------------------------
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.name = 'sun';
    if (q.shadow > 0) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(q.shadow, q.shadow);
      const c = this.sun.shadow.camera, e = q.shadowExtent;
      c.left = -e; c.right = e; c.top = e; c.bottom = -e;
      c.near = 20; c.far = 480;
      c.updateProjectionMatrix();
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.03;
      this.sun.shadow.radius = 2;
    }
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xbcd8ff, 0x6f7f5e, 0.85);
    this.hemi.name = 'hemi';
    scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0xffffff, 0.15);
    scene.add(this.ambient);

    // Floodlights around the start/pit area — only lit at dusk/night.
    const start = new THREE.Vector3();
    readPos(opts.startPos || opts.start || opts.pitBox, start);
    this._floods = [];
    for (const [ox, oz] of [[-28, -14], [28, -14], [-28, 22], [28, 22]]) {
      const p = new THREE.PointLight(0xffe6c4, 0, 110, 1.8);
      p.position.set(start.x + ox, 18, start.z + oz);
      this.group.add(p);
      this._floods.push(p);
    }

    // ---- fog + background ---------------------------------------------------
    this._bg = new THREE.Color(0xbcd9ef);
    scene.background = this._bg;
    scene.fog = new THREE.FogExp2(0xbcd3e6, 0.0007);

    // ---- sky dome (original gradient + sun-glow shader) --------------------
    this._skyUniforms = {
      uTop: { value: new THREE.Color(0x2f6fd0) },
      uHorizon: { value: new THREE.Color(0xbcd9ef) },
      uBottom: { value: new THREE.Color(0x6b7a66) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color(0xfff2dd) },
      uGlow: { value: 0.5 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this._skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vDir;
        uniform vec3 uTop, uHorizon, uBottom, uSunCol;
        uniform vec3 uSunDir;
        uniform float uGlow;
        void main() {
          float h = clamp(vDir.y, -1.0, 1.0);
          vec3 col = h >= 0.0
            ? mix(uHorizon, uTop, pow(h, 0.55))
            : mix(uHorizon, uBottom, pow(-h, 0.6));
          float s = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
          col += uSunCol * (pow(s, 350.0) * 0.9 + pow(s, 18.0) * 0.28
                            + pow(s, 3.0) * 0.10) * uGlow;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this._sky = new THREE.Mesh(new THREE.SphereGeometry(880, 32, 16), skyMat);
    this._sky.frustumCulled = false;
    this._sky.renderOrder = -10;
    this.group.add(this._sky);

    // ---- sun / moon disc sprite ---------------------------------------------
    this._discMat = new THREE.SpriteMaterial({
      map: discTexture(), transparent: true, depthWrite: false,
      fog: false, blending: THREE.AdditiveBlending, opacity: 1,
    });
    this._disc = new THREE.Sprite(this._discMat);
    this._disc.frustumCulled = false;
    this._disc.renderOrder = -9;
    this.group.add(this._disc);

    // ---- stars ---------------------------------------------------------------
    const rng = mulberry32(0x5eed);
    const starPos = new Float32Array(q.stars * 3);
    const starCol = new Float32Array(q.stars * 3);
    const tint = new THREE.Color();
    for (let i = 0; i < q.stars; i++) {
      // Upper hemisphere, biased away from the horizon haze.
      const az = rng() * Math.PI * 2;
      const y = 0.06 + Math.pow(rng(), 0.7) * 0.94;
      const r = Math.sqrt(Math.max(0, 1 - y * y)) * 845;
      starPos.set([Math.cos(az) * r, y * 845, Math.sin(az) * r], i * 3);
      tint.setHSL(0.6 + rng() * 0.08, rng() * 0.5, 0.72 + rng() * 0.28);
      starCol.set([tint.r, tint.g, tint.b], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    this._starMat = new THREE.PointsMaterial({
      size: 1.6, sizeAttenuation: false, vertexColors: true,
      transparent: true, opacity: 0, depthWrite: false, fog: false,
    });
    this._stars = new THREE.Points(starGeo, this._starMat);
    this._stars.frustumCulled = false;
    this._stars.renderOrder = -9;
    this._stars.visible = false;
    this.group.add(this._stars);

    // ---- clouds: instanced flattened puffs in clusters -----------------------
    this._cloudData = [];
    {
      let made = 0;
      while (made < q.clouds) {
        const cx = (rng() * 2 - 1) * 640, cz = (rng() * 2 - 1) * 640;
        const cy = 120 + rng() * 70, puffs = 3 + Math.floor(rng() * 3);
        for (let p = 0; p < puffs && made < q.clouds; p++, made++) {
          this._cloudData.push({
            x: cx + (rng() * 2 - 1) * 34, y: cy + (rng() * 2 - 1) * 5,
            z: cz + (rng() * 2 - 1) * 20,
            sx: 30 + rng() * 42, sy: 5.5 + rng() * 5, sz: 17 + rng() * 20,
            rot: rng() * Math.PI,
          });
        }
      }
    }
    this._cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, transparent: true, opacity: 0.55,
      depthWrite: false, emissive: 0x222831,
    });
    this._clouds = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1), this._cloudMat, q.clouds);
    this._clouds.frustumCulled = false;
    this._clouds.renderOrder = -8;
    this._cloudDrift = 0;
    this.group.add(this._clouds);

    // ---- rain: slanted line streaks in a box around the camera ---------------
    this._rainMax = q.rain;
    this._rainDrops = new Float32Array(this._rainMax * 4); // x,y,z,speed
    for (let i = 0; i < this._rainMax; i++) {
      this._rainDrops.set([(rng() * 2 - 1) * 32, rng() * 36,
        (rng() * 2 - 1) * 32, 27 + rng() * 12], i * 4);
    }
    this._rainPos = new Float32Array(this._rainMax * 2 * 3);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this._rainPos, 3));
    this._rainMat = new THREE.LineBasicMaterial({
      color: 0xaec6dd, transparent: true, opacity: 0, depthWrite: false,
    });
    this._rain = new THREE.LineSegments(rainGeo, this._rainMat);
    this._rain.frustumCulled = false;
    this._rain.visible = false;
    this.group.add(this._rain);

    // ---- preset state: snap to the initial preset, no transition ------------
    this._cur = this._compute(this.timeOfDay, this.weather);
    this._target = this._compute(this.timeOfDay, this.weather);
    this._publishGameplay();
    this._apply();
    this._placeSkyAndSun();
    this._updateClouds(0);
  }

  // -- preset maths -----------------------------------------------------------

  _compute(time, weather) {
    const t = TIME_PRESETS[time], w = WEATHER_PRESETS[weather];
    const az = THREE.MathUtils.degToRad(t.az), el = THREE.MathUtils.degToRad(t.el);
    const sunDir = new THREE.Vector3(
      Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));

    // Grey-out sky/fog/light colours as weather closes in (wet, flat look).
    const grey = (hex, f = w.grey) => {
      const c = new THREE.Color(hex);
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      const g = new THREE.Color(lum * 0.92, lum * 0.97, lum * 1.05);
      return c.lerp(g, f);
    };
    const cloudCol = new THREE.Color(0xffffff)
      .lerp(new THREE.Color(0x59626e), w.cloudDark)
      .lerp(new THREE.Color(t.horizon), time === 'night' ? 0.55 : 0.22);

    return {
      sunDir,
      sunI: t.sunI * w.sunF,
      hemiI: t.hemiI * w.hemiF,               // rain = darker hemisphere (wet look)
      ambI: t.ambI * (0.6 + 0.4 * w.hemiF),
      fogDensity: Math.min(t.fogBase + w.fogAdd, 0.016),
      stars: t.stars * w.starF,
      flood: t.flood,
      cloud: w.cloud, cloudOp: w.cloudOp,
      rain: w.rain,
      discScale: t.discScale,
      discOp: (1 - w.grey) * (time === 'night' ? 0.95 : 1),
      envI: clamp(w.hemiF * (time === 'night' ? 0.35 : 1), 0.1, 1),
      sun: grey(t.sun, w.grey * 0.6), top: grey(t.top), horizon: grey(t.horizon),
      bottom: grey(t.bottom), hemiSky: grey(t.hemiSky, w.grey * 0.5),
      hemiGround: new THREE.Color(t.hemiGround),
      amb: new THREE.Color(t.amb), fog: grey(t.fog),
      disc: new THREE.Color(t.disc), cloudCol,
    };
  }

  _publishGameplay() {
    // Immediate, non-lerped values the game/physics read.
    this.gripFactor = WEATHER_PRESETS[this.weather].grip;
    this.fogDensity = this._target.fogDensity;
    this.isNight = this.timeOfDay === 'night';
    this.rainAmount = this._target.rain;
  }

  _apply() {
    const c = this._cur, u = this._skyUniforms;
    this.sun.color.copy(c.sun);
    this.sun.intensity = c.sunI;
    this.hemi.color.copy(c.hemiSky);
    this.hemi.groundColor.copy(c.hemiGround);
    this.hemi.intensity = c.hemiI;
    this.ambient.color.copy(c.amb);
    this.ambient.intensity = c.ambI;

    u.uTop.value.copy(c.top);
    u.uHorizon.value.copy(c.horizon);
    u.uBottom.value.copy(c.bottom);
    u.uSunCol.value.copy(c.sun);
    u.uSunDir.value.copy(c.sunDir);
    u.uGlow.value = clamp(c.discOp, 0, 1) * (this.timeOfDay === 'night' ? 0.25 : 1);

    if (this.scene.fog) {
      this.scene.fog.color.copy(c.fog);
      this.scene.fog.density = c.fogDensity;
    }
    this._bg.copy(c.horizon); // background matches the horizon line
    // Wet-look: dim image-based lighting if the integrator set an environment.
    try { this.scene.environmentIntensity = c.envI; } catch { /* older three */ }

    this._discMat.color.copy(c.disc);
    this._discMat.opacity = c.discOp;
    this._disc.scale.setScalar(c.discScale);
    this._disc.visible = c.discOp > 0.02;

    this._starMat.opacity = c.stars;
    this._stars.visible = c.stars > 0.01;

    this._cloudMat.color.copy(c.cloudCol);
    this._cloudMat.emissive.copy(c.cloudCol).multiplyScalar(0.14);
    this._cloudMat.opacity = c.cloudOp;
    const n = Math.round(this._cloudData.length * clamp(c.cloud, 0, 1));
    this._clouds.count = n;
    this._clouds.visible = n > 0 && c.cloudOp > 0.02;

    this._rainMat.opacity = 0.38 * c.rain;
    this._rain.visible = c.rain > 0.01;
    if (this._rain.visible) {
      const drops = Math.round(this._rainMax * clamp(c.rain, 0, 1));
      this._rain.geometry.setDrawRange(0, drops * 2);
    }

    // PointLight intensity is in candela (physical lights): ~1400 cd at
    // decay 1.8 gives a useful pool of light under each floodlight.
    for (const f of this._floods) f.intensity = 1400 * c.flood;
  }

  _placeSkyAndSun() {
    const centre = this._hasCam ? this._camPos : this._focus;
    this._sky.position.copy(centre);
    this._stars.position.copy(centre);
    this._disc.position.copy(centre)
      .addScaledVector(this._cur.sunDir, 820);

    // Sun + shadow frustum follow the focus, snapped to shadow-texel steps
    // so shadow edges don't shimmer as the car moves.
    const e = this._q.shadowExtent || 80;
    const snap = this._q.shadow ? (e * 2) / this._q.shadow : 1;
    const fx = Math.round(this._focus.x / snap) * snap;
    const fz = Math.round(this._focus.z / snap) * snap;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx, 0, fz).addScaledVector(this._cur.sunDir, 220);
    this.sun.target.updateMatrixWorld();
  }

  _updateClouds(dt) {
    if (!this._clouds.visible) return;
    this._cloudDrift += dt * 1.6; // slow wind, +x with a slight +z slant
    const m = new THREE.Matrix4(), p = new THREE.Vector3(),
      s = new THREE.Vector3(), quat = new THREE.Quaternion(),
      axis = new THREE.Vector3(0, 1, 0);
    const wrap = (v, range) => ((v + range / 2) % range + range) % range - range / 2;
    const n = this._clouds.count;
    for (let i = 0; i < n; i++) {
      const c = this._cloudData[i];
      // World-anchored, wrapped into a 1400 m box around the focus.
      p.set(
        this._focus.x + wrap(c.x + this._cloudDrift - this._focus.x, 1400),
        c.y,
        this._focus.z + wrap(c.z + this._cloudDrift * 0.3 - this._focus.z, 1400));
      quat.setFromAxisAngle(axis, c.rot);
      s.set(c.sx, c.sy, c.sz);
      m.compose(p, quat, s);
      this._clouds.setMatrixAt(i, m);
    }
    this._clouds.instanceMatrix.needsUpdate = true;
  }

  _updateRain(dt) {
    if (!this._rain.visible) return;
    const centre = this._hasCam ? this._camPos : this._focus;
    const pos = this._rainPos, drops = this._rainDrops;
    const count = Math.round(this._rainMax * clamp(this._cur.rain, 0, 1));
    for (let i = 0; i < count; i++) {
      const j = i * 4;
      drops[j + 1] -= drops[j + 3] * dt;
      drops[j] += dt * 3.2; // wind slant
      // Wrap each drop inside a 64 x 36 x 64 m box around the camera.
      for (const [k, c, half] of [[0, centre.x, 32], [2, centre.z, 32]]) {
        let d = drops[j + k] - c;
        d = ((d + half) % (half * 2) + half * 2) % (half * 2) - half;
        drops[j + k] = c + d;
      }
      const baseY = centre.y;
      if (drops[j + 1] < baseY - 2) drops[j + 1] = baseY + 30 + (i % 7);
      if (drops[j + 1] > baseY + 36) drops[j + 1] = baseY + 34;
      const o = i * 6, len = 0.55 + drops[j + 3] * 0.02;
      pos[o] = drops[j]; pos[o + 1] = drops[j + 1]; pos[o + 2] = drops[j + 2];
      pos[o + 3] = drops[j] - 0.1 * len;
      pos[o + 4] = drops[j + 1] - len;
      pos[o + 5] = drops[j + 2] - 0.03 * len;
    }
    this._rain.geometry.attributes.position.needsUpdate = true;
  }

  // -- public API ---------------------------------------------------------------

  set(timeOfDay, weather, opts = {}) {
    if (this._disposed) return this;
    if (TIMES.includes(timeOfDay)) this.timeOfDay = timeOfDay;
    if (WEATHERS.includes(weather)) this.weather = weather;
    this._target = this._compute(this.timeOfDay, this.weather);
    this._publishGameplay();
    if (opts && opts.instant) {
      this._cur = this._compute(this.timeOfDay, this.weather);
      this._apply();
      this._placeSkyAndSun();
    }
    return this;
  }

  update(dt, focusPos, camera) {
    if (this._disposed) return;
    dt = isNum(dt) ? clamp(dt, 0, 0.25) : 1 / 60;
    this._time += dt;
    readPos(focusPos, this._focus);
    this._hasCam = !!(camera && readPos(camera.position || camera, this._camPos));
    if (!focusPos && this._hasCam) this._focus.copy(this._camPos);

    // Exponential approach: ~95% of the way in 2 s.
    const k = 1 - Math.exp(-dt / 0.65);
    if (k > 0) {
      const c = this._cur, t = this._target;
      for (const key of NUM_KEYS) c[key] += (t[key] - c[key]) * k;
      for (const key of COL_KEYS) c[key].lerp(t[key], k);
      c.sunDir.lerp(t.sunDir, k).normalize();
    }
    this._apply();
    if (this._stars.visible) { // gentle twinkle
      this._starMat.opacity = this._cur.stars * (0.88 + 0.12 * Math.sin(this._time * 2.1));
    }
    this._placeSkyAndSun();
    this._updateClouds(dt);
    this._updateRain(dt);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.scene.remove(this.sun, this.sun.target, this.hemi, this.ambient, this.group);
    if (this.scene.fog && this.scene.fog.isFogExp2) this.scene.fog = null;
    if (this.scene.background === this._bg) this.scene.background = null;
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
    });
    if (this.sun.shadow && this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this._floods.length = 0;
  }
}

export default Environment;
