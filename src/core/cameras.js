// cameras.js — CameraRig: chase / chaseFar / cockpit / hood / bumper / tv / orbit.
//
// Conventions (CONTRACT.md + team brief):
//   heading 0 = -Z, forward = (sin h, -cos h) in XZ, right = (cos h, sin h).
//   Car nose points along local -Z, so a local point (lx, ly, lz) maps to
//   world = carPos + right*lx + up*ly - forward*lz.
//   State: { x, z, heading, vx, vz, speedKmh, steeringAngle, lookBack?,
//            gLat?, gLong?, y?, surface? }  (metres, radians, m/s, km/h)
//   Track (optional): pointAt(progress 0..1), sampleSurface(x, z).
//
// Feel notes (wave 2):
//   * Smoothed position / look target are kept internally; shake is applied
//     last, in camera-local space, so it never feeds back into smoothing.
//   * One FOV authority per mode: the rig owns the speed curve, CameraEffects
//     owns accel kick / vibration / rumble. Each mode scales the effects
//     kick (0 for TV telephoto and orbit, partial in cockpit) so the two
//     never stack into tunnel vision. FOV widens faster than it relaxes.
//   * Chase heading blends car heading with velocity direction, so a drift
//     shows the car's flank without the camera spinning after it.
//   * Cockpit eye leans/shifts under g load (damped, head-lag), gaze looks
//     into the corner; look-back turns the head over the shoulder.
//   * Glance L/R/back (hold, smooth return), per-class seat fore/aft/up/down
//     (persisted), and an F11 virtual mirror (renderMirror()) — round2 T3-A5.
//     Keys are self-listened (COCKPIT_KEYS) until input.js owns them; pass
//     opts.keys=false and drive setGlance()/adjustSeat() from input instead.
//   * TV cameras are chosen as broadcast shots — prefer a vantage the car is
//     approaching, cut after it passes, pan with distance-scaled lead and
//     zoom that anticipates the approach.
//   * Orbit (menu) blends in from wherever the camera is, breathes in
//     radius/height, and never hard-cuts on entry.

import * as THREE from 'three';

export const CAMERA_MODES = ['chase', 'chaseFar', 'cockpit', 'hood', 'bumper', 'tv'];
/** Per-class cockpit eye + gaze pitch. Seat x from recon cockpit-dash-deep
 *  §1; y/z pulled up/back from the seat table so dash/wheel frame at the
 *  recon %screen boxes (iter6: seat-table eye put wheel centre y~45%,
 *  recon 74%) against the authored interior. Mirrors COCKPIT_EYES in
 *  world/cockpit.js — keep in sync. */
export const COCKPIT_EYES = {
  road: { x: -0.38, y: 1.18, z: 0.50, pitchDeg: 4 },
  gt3: { x: -0.35, y: 1.14, z: 0.50, pitchDeg: 4 },
  formula: { x: 0, y: 1.02, z: 0.55, pitchDeg: 1 },
  classic: { x: 0, y: 1.08, z: 0.50, pitchDeg: 2 },
  drift: { x: -0.38, y: 1.14, z: 0.50, pitchDeg: 4 },
};
export const ALL_CAMERA_MODES = [...CAMERA_MODES, 'orbit'];

/** Round2 glance/mirror/seat keys (KeyboardEvent.code). Chosen free against
 *  input.js DEFAULT_BINDINGS + settings.js bindings + game.js hotkeys
 *  (WASD/Space/Q/E/Shift/B/C/R/F8/Esc, L lights, H horn, M mute, P pause):
 *  settings lookLeft/lookRight (ArrowLeft/Right) collide with input.js
 *  arrow steering fallback, so they are NOT used. F11 = AC virtual mirror;
 *  KeyV is the fallback (browsers may keep F11 for fullscreen). */
export const COCKPIT_KEYS = Object.freeze({
  glanceLeft: 'KeyZ', glanceRight: 'KeyX', // hold; both together = glance back
  virtualMirror: 'F11', virtualMirrorAlt: 'KeyV', // toggle
  seatFore: 'KeyU', seatAft: 'KeyO', seatUp: 'KeyI', seatDown: 'KeyK', // hold, cockpit only
  seatReset: 'KeyY',
});
/** Glance head yaw (rad): ~72° to the mirror/blind spot, back over shoulder. */
export const GLANCE_YAW = 1.26;
export const SEAT_LIMITS = Object.freeze({
  fore: [-0.30, 0.30], // m toward dash (+) / away (-), applied eye.z -= fore
  up: [-0.15, 0.20], // m above (+) / below (-) nominal eye
  pitchDeg: [-6, 6], // extra gaze pitch, API-only (no key)
});
const SEAT_STORE_KEY = 'webac.seat.v1'; // {<carClass>:{fore,up,pitchDeg}}
const MIRROR_STORE_KEY = 'webac.virtualMirror.v1'; // '1' | '0'
const storeGet = (k) => {
  try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; }
};
const storeSet = (k, v) => {
  try { globalThis.localStorage?.setItem(k, v); } catch { /* private mode */ }
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const smoothstep = (e0, e1, v) => {
  const t = clamp((v - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Exponential damping factor: frame-rate independent, never overshoots.
const dampT = (lambda, dt) => 1 - Math.exp(-lambda * dt);

function wrapPi(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
const dampAngle = (a, b, lambda, dt) => a + wrapPi(b - a) * dampT(lambda, dt);

// Normalise whatever track.pointAt() returns into {x, y, z} or null.
// Accepts Vector3-like, {position|point:{...}}, or [x,z] / [x,y,z].
function asPoint(p) {
  if (!p) return null;
  if (Array.isArray(p)) {
    if (p.length >= 3) return { x: finite(p[0]), y: finite(p[1]), z: finite(p[2]) };
    if (p.length === 2) return { x: finite(p[0]), y: 0, z: finite(p[1]) };
    return null;
  }
  const q = p.position || p.point || p;
  if (!Number.isFinite(q.x) || !Number.isFinite(q.z)) return null;
  return { x: q.x, y: finite(q.y), z: q.z };
}

export class CameraRig {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {{fov?:number, mode?:string, orbitRadius?:number,
   *          effects?:object}} [opts]
   */
  constructor(camera, opts = {}) {
    this.camera = camera;
    this.baseFov = clamp(finite(opts.fov, 60) || 60, 10, 120);
    this.mode = ALL_CAMERA_MODES.includes(opts.mode) ? opts.mode : 'chase';
    this.orbitRadius = clamp(finite(opts.orbitRadius, 7) || 7, 3, 30);

    // Internal smoothed transform (shake-free).
    this._pos = new THREE.Vector3(0, 3, 8);
    this._look = new THREE.Vector3(0, 1, 0);
    this._fov = this.baseFov;
    this._chaseHeading = 0; // damped heading the chase cam sits behind
    this._lookBack = false; // set via setLookBack(); state.lookBack also works
    this._lookBackBlend = 0; // 0 = forward view, 1 = looking back (raw)
    this._lbEased = 0; // smoothstepped blend the modes actually use
    this._time = 0;
    this._snap = true; // next update places the camera instantly
    this._appliedMode = null;
    this._lastState = null;
    this._lastCarPos = null; // {x,z} for teleport detection
    this._prevVx = 0;
    this._prevVz = 0;
    this._gLat = 0;
    this._gLong = 0;
    this._shakeImpulse = 0; // internal fallback only (see addShake)
    this._orbitAngle = 0;
    this._orbitRadiusCur = this.orbitRadius;
    // Cockpit head lean (damped offsets from the nominal eye point).
    this._eyeLat = 0;
    this._eyeLong = 0;
    this._eyeDip = 0;
    this._glanceYaw = 0; // seat + virtual-mirror prefs survive reset
    this._glanceActive = 0;
    this._headYaw = 0;
    this.carClass = COCKPIT_EYES[opts.carClass] ? opts.carClass : 'road';

    // Glance (hold L/R/back, smooth return) + seat + virtual mirror.
    this._glanceInput = { left: false, right: false, back: false }; // setGlance()
    this._glanceKeys = new Set(); // COCKPIT_KEYS codes currently held
    this._seatKeys = new Set();
    this._glanceYaw = 0; // smoothed head yaw, rad (+ = right)
    this._glanceActive = 0; // 0..1 blend glance vs legacy look-back
    this._glanceSide = 1; // last glance side, picks back-over-shoulder sign
    this._headYaw = 0; // glance/look-back combined, computed per update
    this._seats = {}; // per-class {fore,up,pitchDeg}, persisted
    try {
      const raw = JSON.parse(storeGet(SEAT_STORE_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        for (const cls of Object.keys(COCKPIT_EYES)) {
          if (raw[cls]) this._seats[cls] = this._clampSeat(raw[cls]);
        }
      }
    } catch { /* corrupt blob -> nominal seats */ }
    this._seatCur = { ...this._seatFor(this.carClass) }; // damped, rendered
    this._seatSaveT = 0;
    this.virtualMirror = opts.virtualMirror != null
      ? !!opts.virtualMirror : storeGet(MIRROR_STORE_KEY) === '1';
    this._mirrorEvery = Math.max(1, Math.round(finite(opts.mirrorEvery, 1)) || 1);
    this._mirrorFrame = 0;
    this._mirror = null; // lazy {cam, rt, quadScene, quadCam, tex} in renderMirror

    // Live View-tab settings (see applySettings); defaults match settings.js.
    this._glanceSpeed = 0.5; // 0 slow .. 1 snappy
    this._gForceLat = 1.4; // 0..3 (1.4 = 1.0x neutral)
    this._gForceVert = 1.4;
    this._gForceLong = 1.4;
    this._cameraShake = 1; // 0..3 high-speed vibration scale
    this._lockHorizon = false; // onboard views only
    this._mirrorFov = 60; // 20..120 deg
    this._lastSettingsVirtualMirror = undefined; // last settings-sourced value
    this._effectsConfig = {
      vibrationScale: this._cameraShake,
      gLatScale: this._gForceLat / 1.4,
      gVertScale: this._gForceVert / 1.4,
      gLongScale: this._gForceLong / 1.4,
    };
    this._configuredEffects = null;
    this._keysEnabled = opts.keys !== false
      && typeof window !== 'undefined' && !!window.addEventListener;
    this._onCockpitKeyDown = (e) => this._cockpitKey(e, true);
    this._onCockpitKeyUp = (e) => this._cockpitKey(e, false);
    this._onCockpitBlur = () => { this._glanceKeys.clear(); this._seatKeys.clear(); };
    if (this._keysEnabled) {
      window.addEventListener('keydown', this._onCockpitKeyDown);
      window.addEventListener('keyup', this._onCockpitKeyUp);
      window.addEventListener('blur', this._onCockpitBlur);
    }

    // TV trackside cameras (built lazily per track object).
    this._tvTrack = null;
    this._tvCams = []; // [{pos:Vector3, progress}]
    this._tvIndex = -1;
    this._tvDwell = 0;
    this._tvFallback = null; // Vector3 when no track.pointAt is available
    this._tvPrevDist = null; // for zoom anticipation
    this._tvCutCount = 0; // alternates fallback vantage side/height

    // Scratch vectors (no per-frame allocation).
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();

    // Team API: cameraEffects.js -> CameraEffects{update(dt,speedKmh,gLat,
    // gLong,surface)->{shakeX,shakeY,shakeRoll,fovKick}, addShake(amount)}.
    // Loaded lazily so a missing/late module can never break the rig;
    // internal shake covers the gap. An instance may be injected via
    // opts.effects.
    this.effects = opts.effects || null;
    if (!this.effects) {
      import('./cameraEffects.js')
        .then((m) => {
          if (m && m.CameraEffects && !this.effects) this.effects = new m.CameraEffects();
        })
        .catch(() => { /* internal shake fallback stays active */ });
    }
  }

  setMode(m) {
    if (!ALL_CAMERA_MODES.includes(m)) return this.mode;
    if (m === this.mode) return this.mode;
    this.mode = m;
    this._tvDwell = 0;
    if (m === 'orbit') {
      // Menu orbit blends in from the current shot instead of cutting:
      // seed the angle where the camera already is and let damping carry
      // it onto the circle. Only snap if we have never seen the car.
      if (this._lastState) {
        const dx = this._pos.x - this._lastState.x;
        const dz = this._pos.z - this._lastState.z;
        if (dx * dx + dz * dz > 0.25) {
          this._orbitAngle = Math.atan2(dx, dz);
          this._orbitRadiusCur = clamp(Math.hypot(dx, dz), 3, 30);
        }
      } else {
        this._snap = true;
      }
    } else {
      this._snap = true; // AC-style hard cut between driving cameras
    }
    return this.mode;
  }

  cycleMode() {
    const i = CAMERA_MODES.indexOf(this.mode);
    // From orbit (menu) cycling drops into chase; otherwise step the list.
    return this.setMode(i < 0 ? 'chase' : CAMERA_MODES[(i + 1) % CAMERA_MODES.length]);
  }

  /** Per-class cockpit eye (formula/classic sit centreline, lower). */
  setCarClass(cls) {
    if (COCKPIT_EYES[cls]) this.carClass = cls;
    return this.carClass;
  }

  setFov(deg) {
    if (Number.isFinite(deg)) this.baseFov = clamp(deg, 10, 120);
    return this.baseFov;
  }

  /**
   * Apply camera/video settings live. Accepts either the full settings
   * object ({ fov, video: {...} }) or a flat video object. Undefined or
   * non-finite numbers keep the current rig value; booleans only apply
   * when actually boolean. Returns this.
   */
  applySettings(settings) {
    if (!settings || typeof settings !== 'object') return this;
    const s = settings;
    const v = s.video && typeof s.video === 'object' ? s.video : s;
    const num = (value) => {
      if (typeof value === 'number') return Number.isFinite(value) ? value : null;
      if (typeof value === 'string' && value.trim() !== '') {
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
      }
      return null;
    };
    const fov = num(s.fov !== undefined ? s.fov : v.fov);
    if (fov !== null) this.setFov(fov);
    const glance = num(v.glanceSpeed);
    if (glance !== null) this._glanceSpeed = clamp(glance, 0, 1);
    const gLat = num(v.gForceLateral);
    if (gLat !== null) this._gForceLat = clamp(gLat, 0, 3);
    const gVert = num(v.gForceVertical);
    if (gVert !== null) this._gForceVert = clamp(gVert, 0, 3);
    const gLong = num(v.gForceLongitudinal);
    if (gLong !== null) this._gForceLong = clamp(gLong, 0, 3);
    const shake = num(v.cameraShake);
    if (shake !== null) this._cameraShake = clamp(shake, 0, 3);
    if (typeof v.lockHorizon === 'boolean') this._lockHorizon = v.lockHorizon;
    // Only act when the settings value itself changed, so an unrelated
    // slider never overrides a runtime F11 virtual-mirror toggle.
    if (typeof v.virtualMirror === 'boolean'
      && v.virtualMirror !== this._lastSettingsVirtualMirror) {
      this._lastSettingsVirtualMirror = v.virtualMirror;
      this.setVirtualMirror(v.virtualMirror);
    }
    const mirrorFov = num(v.mirrorFov);
    if (mirrorFov !== null) this._mirrorFov = clamp(mirrorFov, 20, 120);
    this._effectsConfig = {
      vibrationScale: this._cameraShake,
      gLatScale: this._gForceLat / 1.4,
      gVertScale: this._gForceVert / 1.4,
      gLongScale: this._gForceLong / 1.4,
    };
    this._pushEffectsConfig();
    return this;
  }

  /** Normalised G-force multiplier for an axis ('lat' | 'vert' | 'long'). */
  _gScale(axis) {
    const raw = axis === 'lat' ? this._gForceLat
      : axis === 'vert' ? this._gForceVert : this._gForceLong;
    return clamp(finite(raw, 1.4), 0, 3) / 1.4;
  }

  /** Forward the current effects tuning to CameraEffects (when present). */
  _pushEffectsConfig() {
    const fx = this.effects;
    if (!fx || typeof fx.applyConfig !== 'function') return;
    try {
      fx.applyConfig({ ...this._effectsConfig });
    } catch { /* ignore */ }
    this._configuredEffects = fx;
  }

  /** Glance interpolation time constant (s): 0.28 at 0, 0.12 at 0.5, 0.04 at 1. */
  _glanceTau() {
    const gs = clamp(finite(this._glanceSpeed, 0.5), 0, 1);
    return gs <= 0.5
      ? lerp(0.28, 0.12, gs / 0.5)
      : lerp(0.12, 0.04, (gs - 0.5) / 0.5);
  }

  /**
   * Hold-to-look-back. Preferred over state.lookBack (both are honoured,
   * OR-ed). The rig eases the swing itself — callers must NOT also mirror
   * the camera position, or the two flips cancel out.
   */
  setLookBack(on) {
    this._lookBack = !!on;
    return this._lookBack;
  }

  /**
   * Hold-to-glance. Preferred once input.js owns the keys (then construct
   * with opts.keys=false). state.glanceLeft/Right/Back in update() and the
   * built-in COCKPIT_KEYS are OR-ed with this. Both sides held = back.
   */
  setGlance(g = {}) {
    this._glanceInput.left = !!g.left;
    this._glanceInput.right = !!g.right;
    this._glanceInput.back = !!g.back;
    return { ...this._glanceInput };
  }

  /** Current smoothed glance yaw (rad, + right) — QA/telemetry. */
  get glanceYaw() { return this._glanceYaw; }

  // ---- seat (per car class, persisted to localStorage) ----

  _clampSeat(v = {}) {
    return {
      fore: clamp(finite(v.fore), ...SEAT_LIMITS.fore),
      up: clamp(finite(v.up), ...SEAT_LIMITS.up),
      pitchDeg: clamp(finite(v.pitchDeg), ...SEAT_LIMITS.pitchDeg),
    };
  }

  _seatFor(cls) {
    return this._seats[cls] || (this._seats[cls] = { fore: 0, up: 0, pitchDeg: 0 });
  }

  /** Seat offset for the current class: {fore, up, pitchDeg, carClass}. */
  getSeat() { return { ...this._seatFor(this.carClass), carClass: this.carClass }; }

  setSeat(v = {}) {
    const seat = this._seatFor(this.carClass);
    Object.assign(seat, this._clampSeat({ ...seat, ...v }));
    this._saveSeats();
    return this.getSeat();
  }

  /** Relative adjust (m): +fore toward dash, +up raises eye. */
  adjustSeat(dFore = 0, dUp = 0) {
    const seat = this._seatFor(this.carClass);
    return this.setSeat({ fore: seat.fore + finite(dFore), up: seat.up + finite(dUp) });
  }

  resetSeat() { return this.setSeat({ fore: 0, up: 0, pitchDeg: 0 }); }

  _saveSeats() { storeSet(SEAT_STORE_KEY, JSON.stringify(this._seats)); }

  // ---- virtual mirror (F11 strip, recon cockpit-dash-deep §9: 35,1,30,8) ----

  setVirtualMirror(on) {
    this.virtualMirror = !!on;
    storeSet(MIRROR_STORE_KEY, this.virtualMirror ? '1' : '0');
    return this.virtualMirror;
  }

  toggleVirtualMirror() { return this.setVirtualMirror(!this.virtualMirror); }

  /**
   * Draw the virtual-mirror strip. Coordinator must call once per frame
   * AFTER the main render (post chain included):
   *   rig.renderMirror(renderer, scene);
   * Renders the scene from a rear-facing cam just behind the car into a
   * small RT (<=768x192, opts.mirrorEvery>1 renders it at a lower rate,
   * quad still drawn every frame), then blits it horizontally flipped
   * (true mirror: car on your left appears on the left) into the
   * top-centre strip with a dark border. No-op (false) when toggled off,
   * in tv/orbit, or before the first update(). Restores viewport/scissor/
   * render-target/autoClear. Cost = one extra scene draw at strip res.
   */
  renderMirror(renderer, scene) {
    if (!this.virtualMirror || !renderer || !scene || !this._lastState) return false;
    if (this.mode === 'tv' || this.mode === 'orbit') return false;
    const s = this._lastState;
    const size = renderer.getSize(new THREE.Vector2());
    const W = size.x; const H = size.y;
    if (!(W > 0 && H > 0)) return false;
    const stripW = Math.round(W * 0.30); const stripH = Math.round(H * 0.08);
    const stripX = Math.round(W * 0.35); const stripY = H - Math.round(H * 0.01) - stripH;
    if (!this._mirror) {
      const rt = new THREE.WebGLRenderTarget(640, 160, { depthBuffer: true });
      rt.texture.wrapS = THREE.RepeatWrapping;
      rt.texture.repeat.x = -1; rt.texture.offset.x = 1; // mirror flip
      const quadScene = new THREE.Scene();
      const border = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.MeshBasicMaterial({ color: 0x050607, depthTest: false, depthWrite: false }),
      );
      const img = new THREE.Mesh(
        new THREE.PlaneGeometry(1.97, 1.86),
        new THREE.MeshBasicMaterial({ map: rt.texture, depthTest: false, depthWrite: false, toneMapped: false }),
      );
      img.position.z = 0.01;
      quadScene.add(border, img);
      this._mirror = {
        rt, quadScene,
        cam: new THREE.PerspectiveCamera(
          clamp(finite(this._mirrorFov, 60), 20, 120), stripW / stripH, 0.1, 600),
        quadCam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      };
    }
    const m = this._mirror;
    const prevTarget = renderer.getRenderTarget();
    const prevViewport = renderer.getViewport(new THREE.Vector4());
    const prevScissor = renderer.getScissor(new THREE.Vector4());
    const prevScissorTest = renderer.getScissorTest();
    const prevAutoClear = renderer.autoClear;
    try {
      if ((this._mirrorFrame++ % this._mirrorEvery) === 0) {
        const pr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
        const rtW = clamp(Math.round(stripW * pr), 160, 768);
        const rtH = clamp(Math.round(stripH * pr), 48, 192);
        if (m.rt.width !== rtW || m.rt.height !== rtH) m.rt.setSize(rtW, rtH);
        // Just behind the car (own cockpit/seat would block an eye cam),
        // looking back and slightly down; lens uses the mirrorFov setting.
        m.cam.aspect = stripW / stripH;
        m.cam.fov = clamp(finite(this._mirrorFov, 60), 20, 120);
        m.cam.updateProjectionMatrix();
        this._localToWorld(s, 0, 1.32, 2.35, m.cam.position);
        this._localToWorld(s, 0, 0.85, 34, this._v2);
        m.cam.up.set(0, 1, 0);
        m.cam.lookAt(this._v2);
        renderer.autoClear = true;
        renderer.setRenderTarget(m.rt);
        renderer.render(scene, m.cam);
      }
      renderer.setRenderTarget(null);
      renderer.autoClear = false;
      renderer.setScissorTest(true);
      renderer.setViewport(stripX, stripY, stripW, stripH);
      renderer.setScissor(stripX, stripY, stripW, stripH);
      renderer.render(m.quadScene, m.quadCam);
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.setViewport(prevViewport.x, prevViewport.y, prevViewport.z, prevViewport.w);
      renderer.setScissor(prevScissor.x, prevScissor.y, prevScissor.z, prevScissor.w);
      renderer.setScissorTest(prevScissorTest);
      renderer.autoClear = prevAutoClear;
    }
    return true;
  }

  /** Remove key listeners + mirror RT. Rig is unusable for keys after. */
  dispose() {
    if (this._keysEnabled && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this._onCockpitKeyDown);
      window.removeEventListener('keyup', this._onCockpitKeyUp);
      window.removeEventListener('blur', this._onCockpitBlur);
    }
    this._keysEnabled = false;
    this._glanceKeys.clear();
    this._seatKeys.clear();
    if (this._mirror) {
      const { quadScene, rt } = this._mirror;
      quadScene.traverse((mesh) => {
        if (!mesh.isMesh) return;
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) material?.dispose();
      });
      quadScene.clear();
      rt.dispose();
      this._mirror = null;
    }
  }

  _cockpitKey(e, down) {
    if (!e || !e.code || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || t.tagName === 'INPUT'
      || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    const K = COCKPIT_KEYS;
    if (e.code === K.glanceLeft || e.code === K.glanceRight) {
      if (down) this._glanceKeys.add(e.code); else this._glanceKeys.delete(e.code);
    } else if ([K.seatFore, K.seatAft, K.seatUp, K.seatDown].includes(e.code)) {
      if (down) this._seatKeys.add(e.code);
      else { this._seatKeys.delete(e.code); this._saveSeats(); }
    } else if (down && !e.repeat && (e.code === K.virtualMirror || e.code === K.virtualMirrorAlt)) {
      if (e.code === K.virtualMirror && e.preventDefault) e.preventDefault();
      this.toggleVirtualMirror();
    } else if (down && !e.repeat && e.code === K.seatReset && this.mode === 'cockpit') {
      this.resetSeat();
    }
  }

  /** Impact / kerb thump. Forwarded to CameraEffects when present. */
  addShake(amount) {
    const a = clamp(finite(amount), 0, 2);
    if (this.effects && typeof this.effects.addShake === 'function') {
      try { this.effects.addShake(a); } catch { /* ignore */ }
      return; // effects owns the thump; don't double-apply internally
    }
    this._shakeImpulse = clamp(this._shakeImpulse + a, 0, 2);
  }

  /** Snap behind/inside the car (race start, respawn, teleport). */
  reset(state) {
    if (state) this._lastState = state;
    this._lookBack = false;
    this._lookBackBlend = 0;
    this._lbEased = 0;
    this._shakeImpulse = 0;
    this._eyeLat = 0;
    this._eyeLong = 0;
    this._eyeDip = 0;
    this._tvIndex = -1;
    this._tvFallback = null;
    this._tvPrevDist = null;
    this._fov = this.baseFov;
    this._snap = true;
    if (this.effects && typeof this.effects.reset === 'function') {
      try { this.effects.reset(); } catch { /* ignore */ }
    }
    if (this._lastState) {
      this._chaseHeading = finite(this._lastState.heading);
      this._lastCarPos = { x: finite(this._lastState.x), z: finite(this._lastState.z) };
      // Place immediately so even a paused first frame is framed correctly.
      this.update(1 / 60, this._lastState, null, null);
    }
  }

  /**
   * @param {number} dt seconds (clamped internally)
   * @param {object} state vehicle state (see header)
   * @param {object} [track] may expose pointAt(progress) / sampleSurface(x,z)
   * @param {THREE.Object3D} [carGroup] fallback pose source
   */
  update(dt, state, track = null, carGroup = null) {
    if (!this.camera) return;
    dt = clamp(finite(dt, 1 / 60), 0, 0.05);
    if (dt === 0) dt = 1 / 240; // keep damping maths well-defined when paused-stepping
    this._time += dt;

    const s = this._normaliseState(state, carGroup);
    if (!s) return;
    this._lastState = s;

    // External code may assign rig.mode directly; treat it like setMode().
    if (this._appliedMode !== this.mode) {
      if (this._appliedMode !== null && this.mode !== 'orbit') this._snap = true;
      this._appliedMode = this.mode;
    }

    // Teleport / respawn detection: never swoop across the map.
    if (this._lastCarPos) {
      const dx = s.x - this._lastCarPos.x;
      const dz = s.z - this._lastCarPos.z;
      if (dx * dx + dz * dz > 25 * 25) {
        this._snap = true;
        this._chaseHeading = s.heading;
        this._tvIndex = -1;
        this._tvFallback = null;
        this._tvPrevDist = null;
      }
    }
    this._lastCarPos = { x: s.x, z: s.z };
    if (this._snap) { this._prevVx = s.vx; this._prevVz = s.vz; } // no g spike

    this._updateG(s, dt);

    // Look-back eases around the side of the car instead of cutting through
    // it. Head-turn cameras (cockpit/hood/bumper) flip fast; the chase
    // swing is a touch slower so it reads as a deliberate glance.
    const lbTarget = (s.lookBack || this._lookBack)
      && this.mode !== 'tv' && this.mode !== 'orbit' ? 1 : 0;
    const lbLambda = (this.mode === 'chase' || this.mode === 'chaseFar') ? 6.5 : 11;
    this._lookBackBlend = this._snap
      ? lbTarget
      : lerp(this._lookBackBlend, lbTarget, dampT(lbLambda, dt));
    if (Math.abs(this._lookBackBlend - lbTarget) < 0.001) this._lookBackBlend = lbTarget;
    const b = this._lookBackBlend;
    this._lbEased = b * b * (3 - 2 * b);
    this._updateGlanceSeat(dt, s);

    // Mode handlers return framing + how much of the effects layer applies.
    let fovTarget = this.baseFov;
    let shakeScale = 0.5; // effects shakeX/shakeY multiplier
    let rollScale = 0.6; // effects shakeRoll multiplier
    let fovKickScale = 1; // effects fovKick multiplier (0 = TV/orbit)
    let fovLambda = 0; // 0 = asymmetric default below
    let roll = 0; // rig's own horizon roll (residual when effects present)

    switch (this.mode) {
      case 'cockpit':
        ({ fovTarget, shakeScale, rollScale, fovKickScale, roll } = this._cockpit(dt, s));
        break;
      case 'hood':
        ({ fovTarget, shakeScale, rollScale, fovKickScale } =
          this._rigid(dt, s, 0, 1.18, -1.68, 1.02, 2.5, 0.5, 0.8));
        break;
      case 'bumper':
        ({ fovTarget, shakeScale, rollScale, fovKickScale } =
          this._rigid(dt, s, 0, 0.56, -2.52, 0.50, 5, 0.65, 0.9));
        break;
      case 'tv':
        ({ fovTarget, shakeScale, rollScale, fovKickScale, fovLambda } = this._tv(dt, s, track));
        break;
      case 'orbit':
        ({ fovTarget, shakeScale, rollScale, fovKickScale, fovLambda } = this._orbit(dt, s));
        break;
      case 'chaseFar':
        ({ fovTarget, shakeScale, rollScale, fovKickScale, roll } = this._chase(dt, s, true));
        break;
      case 'chase':
      default:
        this.mode = this.mode === 'chaseFar' ? 'chaseFar' : 'chase';
        ({ fovTarget, shakeScale, rollScale, fovKickScale, roll } = this._chase(dt, s, false));
        break;
    }

    // ---- effects: shake + roll + FOV kick (team module, internal fallback)
    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    let fovKick = 0;
    const hasEffects = !!(this.effects && typeof this.effects.update === 'function');
    if (hasEffects && this.effects !== this._configuredEffects) {
      if (typeof this.effects.applyConfig === 'function') this._pushEffectsConfig();
      else this._configuredEffects = this.effects;
    }
    if (hasEffects) {
      // Surface feeds kerb/grass/gravel rumble. Prefer state.surface; else
      // sample the track once per frame (driving modes only — TV/orbit
      // operators don't feel the kerbs).
      let surface = s.surface;
      if (surface == null && track && typeof track.sampleSurface === 'function'
        && this.mode !== 'tv' && this.mode !== 'orbit') {
        try { surface = track.sampleSurface(s.x, s.z); } catch { surface = null; }
      }
      try {
        const fx = this.effects.update(dt, s.speedKmh, this._gLat, this._gLong, surface) || {};
        shakeX = clamp(finite(fx.shakeX), -0.5, 0.5);
        shakeY = clamp(finite(fx.shakeY), -0.5, 0.5);
        shakeRoll = clamp(finite(fx.shakeRoll), -0.2, 0.2);
        fovKick = clamp(finite(fx.fovKick), -5, 15);
      } catch { /* fall through to internal shake */ }
    }
    if (this._shakeImpulse > 0.001) {
      // Deterministic multi-sine thump (no per-frame random jitter).
      const t = this._time;
      const a = this._shakeImpulse * 0.06;
      shakeX += Math.sin(t * 61.7) * a + Math.sin(t * 37.3 + 1.7) * a * 0.6;
      shakeY += Math.cos(t * 53.9 + 0.6) * a + Math.sin(t * 43.1) * a * 0.6;
      this._shakeImpulse *= Math.exp(-6 * dt);
    }
    shakeX *= shakeScale;
    shakeY *= shakeScale;
    // Lock onboard camera to horizon: drop rig body roll and effects roll
    // (g-roll, rumble, vibration) so the horizon stays level.
    const lockOnboard = this._lockHorizon
      && (this.mode === 'cockpit' || this.mode === 'hood' || this.mode === 'bumper');
    if (lockOnboard) {
      roll = 0;
      shakeRoll = 0;
    }
    // Effects already rolls with lateral g; keep only a residual of the
    // rig's own roll then, or the horizon tilts twice as far.
    const totalRoll = lockOnboard
      ? 0
      : roll * (hasEffects ? 0.4 : 1) + shakeRoll * rollScale;

    // ---- FOV (damped; TV zoom arrives via fovTarget) ----
    // Widening (acceleration / speed) attacks faster than it relaxes, so
    // lifting off doesn't snap the world back to normal.
    const fovGoal = clamp(fovTarget + fovKick * fovKickScale, 8, 120);
    const lambda = fovLambda > 0 ? fovLambda : (fovGoal > this._fov ? 3.4 : 2.0);
    this._fov = this._snap ? fovGoal : lerp(this._fov, fovGoal, dampT(lambda, dt));
    if (Math.abs(this.camera.fov - this._fov) > 0.01) {
      this.camera.fov = this._fov;
      this.camera.updateProjectionMatrix();
    }

    // ---- write rendered transform (internal state stays shake-free) ----
    const fx = Math.sin(s.heading);
    const fz = -Math.cos(s.heading);
    this.camera.position.copy(this._pos);
    this.camera.up.set(0, 1, 0);
    this._v1.copy(this._look);
    // Guard against lookAt degenerating if look == position.
    if (this._v1.distanceToSquared(this.camera.position) < 1e-6) {
      this._v1.set(this.camera.position.x + fx, this.camera.position.y, this.camera.position.z + fz);
    }
    this.camera.lookAt(this._v1);
    if (totalRoll) this.camera.rotateZ(totalRoll);
    // Shake is camera-local (effects contract): translate along the
    // camera's own right/up, correct even looking back or in TV/orbit.
    if (shakeX) this.camera.translateX(shakeX);
    if (shakeY) this.camera.translateY(shakeY);
    const minY = s.y + (this.mode === 'bumper' ? 0.2 : 0.32);
    if (this.camera.position.y < minY) this.camera.position.y = minY;

    this._snap = false;
  }

  // ------------------------------------------------------------------ modes

  // Glance smoothing + held-key seat travel + combined head yaw.
  // Glance interpolation follows the AC glanceSpeed setting via its time
  // constant (slow return reads as the head swinging back, not a cut).
  // Legacy look-back (KeyB) blends out while a glance is active so
  // back+back never sums to 360°.
  _updateGlanceSeat(dt, s) {
    const K = COCKPIT_KEYS;
    const left = this._glanceInput.left || s.glanceLeft || this._glanceKeys.has(K.glanceLeft);
    const right = this._glanceInput.right || s.glanceRight || this._glanceKeys.has(K.glanceRight);
    const back = this._glanceInput.back || s.glanceBack || (left && right);
    if (left && !right) this._glanceSide = -1;
    else if (right && !left) this._glanceSide = 1;
    const driving = this.mode !== 'tv' && this.mode !== 'orbit';
    const target = !driving ? 0
      : back ? this._glanceSide * Math.PI
        : left ? -GLANCE_YAW : right ? GLANCE_YAW : 0;
    const glanceLambda = 1 / Math.max(this._glanceTau(), 0.01);
    if (this._snap) this._glanceYaw = target;
    else {
      this._glanceYaw = dampAngle(this._glanceYaw, target, glanceLambda, dt);
      if (target === 0 && Math.abs(this._glanceYaw) < 0.001) this._glanceYaw = 0;
    }
    const activeTarget = (left || right || back) && driving ? 1 : 0;
    this._glanceActive = this._snap ? activeTarget
      : lerp(this._glanceActive, activeTarget, dampT(glanceLambda, dt));
    this._headYaw = this._glanceYaw * this._glanceActive
      + this._lbEased * Math.PI * (1 - this._glanceActive);

    // Seat keys travel only in cockpit (AC onboard adjust); API any mode.
    if (this.mode === 'cockpit' && this._seatKeys.size) {
      const seat = this._seatFor(this.carClass);
      const dFore = ((this._seatKeys.has(K.seatFore) ? 1 : 0)
        - (this._seatKeys.has(K.seatAft) ? 1 : 0)) * 0.25 * dt;
      const dUp = ((this._seatKeys.has(K.seatUp) ? 1 : 0)
        - (this._seatKeys.has(K.seatDown) ? 1 : 0)) * 0.18 * dt;
      if (dFore || dUp) {
        Object.assign(seat, this._clampSeat({
          ...seat, fore: seat.fore + dFore, up: seat.up + dUp,
        }));
        this._seatSaveT += dt; // throttle localStorage writes while held
        if (this._seatSaveT > 0.25) { this._seatSaveT = 0; this._saveSeats(); }
      }
    }
    const seat = this._seatFor(this.carClass);
    if (this._snap) this._seatCur = { ...seat };
    else {
      const t = dampT(12, dt);
      this._seatCur.fore = lerp(this._seatCur.fore, seat.fore, t);
      this._seatCur.up = lerp(this._seatCur.up, seat.up, t);
      this._seatCur.pitchDeg = lerp(this._seatCur.pitchDeg, seat.pitchDeg, t);
    }
  }

  _chase(dt, s, far) {
    const speedT = clamp(s.speedKmh / 260, 0, 1); // 0..1 across the speed range
    const lb = this._lbEased;
    const signedSpeed = s.vx * Math.sin(s.heading) + s.vz * -Math.cos(s.heading);
    const steer = clamp(finite(s.steeringAngle), -0.7, 0.7);

    // Distance/height breathe with speed and longitudinal load: braking
    // pushes the camera in and down, acceleration lets it fall back and
    // rise. Reversing pulls it away so the car doesn't fill the frame.
    const gLatK = this._gScale('lat');
    const gLongK = this._gScale('long');
    let dist = far ? 10.2 + speedT * 3.6 : 6.2 + speedT * 2.8;
    let height = far ? 3.25 + speedT * 0.70 : 2.05 + speedT * 0.45;
    dist += clamp(this._gLong, -1.2, 1) * (far ? 0.35 : 0.55) * gLongK;
    height += clamp(this._gLong, -1.2, 1) * 0.12 * gLongK;
    if (signedSpeed < -2) {
      const rev = Math.min(-signedSpeed, 12);
      dist += rev * 0.35;
      height += rev * 0.06;
    }
    // Look-back: closer in, arcing up and over the car's shoulder.
    dist *= 1 - lb * 0.15;
    height += Math.sin(lb * Math.PI) * 0.9 + lb * 0.35;

    // Chase heading: blend car heading toward the velocity direction when
    // sliding, capped so the flank stays visible in a drift. Damped, and
    // barely moves at parking speeds / in reverse (no spin).
    let headingTarget = s.heading;
    if (signedSpeed > 8) {
      const velHeading = Math.atan2(s.vx, -s.vz);
      const slip = wrapPi(velHeading - s.heading);
      headingTarget = s.heading + clamp(slip, -0.55, 0.55) * 0.45;
    }
    const headingLambda = (far ? 2.6 : 3.6)
      * clamp(Math.abs(signedSpeed) / 7, 0.15, 1)
      * (1 + Math.min(Math.abs(steer), 0.6) * 0.5);
    if (this._snap) this._chaseHeading = s.heading;
    else if (signedSpeed > -1.5) {
      this._chaseHeading = dampAngle(this._chaseHeading, headingTarget, headingLambda, dt);
    }

    // Swing around the side for look-back.
    // Glance swings the chase cam around the flank (back = look-back arc);
    // legacy look-back already in lb, glance fades out as lb takes over.
    const camHeading = this._chaseHeading + lb * Math.PI
      + this._glanceYaw * this._glanceActive * (1 - lb);
    const cfx = Math.sin(camHeading);
    const cfz = -Math.cos(camHeading);
    const crx = Math.cos(camHeading);
    const crz = Math.sin(camHeading);

    // Slight lateral offset against lateral slide, so the car stays framed
    // (and readable) mid-drift instead of sliding out of shot.
    const latVel = s.vx * Math.cos(s.heading) + s.vz * Math.sin(s.heading);
    const lateral = clamp(-latVel * 0.10, -1.1, 1.1) * (1 - lb);

    const desired = this._v2.set(
      s.x - cfx * dist + crx * lateral,
      s.y + height,
      s.z - cfz * dist + crz * lateral,
    );

    // Look ahead of the car (more at speed), biased toward the inside of
    // the corner so the apex is in frame; looking back, look past the car
    // at what's behind it. Lower-third motorsport framing keeps more road
    // ahead and sculpted 3D hills above the horizon line.
    const ahead = (far ? 9.5 : 7.5) + speedT * (far ? 12 : 11);
    const lookAngle = s.heading + lb * Math.PI
      + this._glanceYaw * this._glanceActive * (1 - lb);
    const lookLat = (clamp(steer * (2 + speedT * 6), -4.5, 4.5)
      + clamp(latVel * 0.06, -1.2, 1.2)) * (1 - lb)
      * (1 - Math.min(1, Math.abs(this._glanceYaw) / GLANCE_YAW) * this._glanceActive);
    const gradeLift = this._lockHorizon ? 0 : finite(s.grade) * ahead * 0.65 * (1 - lb);
    const look = this._v3.set(
      s.x + Math.sin(lookAngle) * ahead + Math.cos(s.heading) * lookLat,
      s.y + (far ? 1.55 : 1.38) - speedT * (far ? 0.12 : 0.10) + lb * 0.18 + gradeLift,
      s.z - Math.cos(lookAngle) * ahead + Math.sin(s.heading) * lookLat,
    );

    if (this._snap) {
      this._pos.copy(desired);
      this._look.copy(look);
    } else {
      // Position damping stiffens with speed (the heading lag already
      // provides the softness); look damping is stiffer still, no swimming.
      this._pos.lerp(desired, dampT(far ? 6.5 : 8 + speedT * 3, dt));
      this._look.lerp(look, dampT(10, dt));
    }
    this._pos.y = Math.max(this._pos.y, s.y + 0.55); // never under the ground

    return {
      // Speed FOV mostly past 90 km/h; effects accel kick adds on top
      // (scaled), total ≈ +10° at full speed in chase.
      fovTarget: this.baseFov + smoothstep(90, 280, s.speedKmh) * (far ? 4.5 : 7),
      shakeScale: far ? 0.35 : 0.55,
      rollScale: far ? 0.4 : 0.6,
      fovKickScale: far ? 0.7 : 1,
      roll: clamp(this._gLat * 0.008 * gLatK, -0.03, 0.03) * (1 - lb),
    };
  }

  _cockpit(dt, s) {
    const speedT = clamp(s.speedKmh / 260, 0, 1);
    const steer = clamp(finite(s.steeringAngle), -0.7, 0.7);
    const lb = this._lbEased;
    const gLatK = this._gScale('lat');
    const gVertK = this._gScale('vert');
    const gLongK = this._gScale('long');
    const gradePitch = this._lockHorizon ? 0 : finite(s.grade) * 30;

    // Head lean, damped so it lags the load like a real neck: thrown
    // outward under lateral g, a touch into the steering, pitched forward
    // under braking (gLong < 0 -> eye moves toward the nose, lz down).
    const latTarget = clamp(-this._gLat * 0.032 * gLatK, -0.07, 0.07)
      + steer * 0.018 * (0.4 + speedT);
    const longTarget = clamp(this._gLong * 0.035 * gLongK, -0.06, 0.05);
    const dipTarget = clamp(-this._gLong * 0.012 * gVertK, -0.02, 0.025);
    const t = dampT(5, dt);
    this._eyeLat = lerp(this._eyeLat, latTarget, t);
    this._eyeLong = lerp(this._eyeLong, longTarget, t);
    this._eyeDip = lerp(this._eyeDip, dipTarget, t);

    // Driver eye, left-hand drive, plus persisted seat offset. Head turn
    // (glance/look-back) pivots the eye around the neck: sideways toward
    // the glance, slightly back, and toward centre/up over the shoulder.
    const eye = COCKPIT_EYES[s.carClass] || COCKPIT_EYES[this.carClass] || COCKPIT_EYES.road;
    const headYaw = this._headYaw;
    const backBlend = smoothstep(1.2, Math.PI, Math.abs(headYaw));
    const lx = lerp(eye.x + this._eyeLat * (1 - backBlend), eye.x * 0.25, backBlend)
      + Math.sin(headYaw) * 0.09;
    const ly = eye.y + this._seatCur.up - this._eyeDip + backBlend * 0.04;
    const lz = eye.z - this._seatCur.fore + this._eyeLong
      + (1 - Math.cos(headYaw)) * 0.09;
    this._localToWorld(s, lx, ly, lz, this._pos);

    // Tiny speed vibration only as fallback — CameraEffects owns it when
    // present, and stacking both doubles the buzz.
    if (!this.effects) {
      const vib = clamp(s.speedKmh / 220, 0, 1) * 0.006 * this._cameraShake;
      if (vib > 0) {
        this._pos.y += Math.sin(this._time * 47.3) * vib
          + Math.sin(this._time * 31.7 + 1.3) * vib * 0.7;
      }
    }

    // Gaze looks into the corner (more at speed) and partly along the
    // velocity vector in a slide; look-back rotates it 180°. Pitch dips
    // under braking, lifts under acceleration.
    let slipGaze = 0;
    const signedSpeed = s.vx * Math.sin(s.heading) + s.vz * -Math.cos(s.heading);
    if (signedSpeed > 8) {
      slipGaze = clamp(wrapPi(Math.atan2(s.vx, -s.vz) - s.heading), -0.4, 0.4) * 0.25;
    }
    const gaze = s.heading + headYaw
      + (steer * (0.16 + speedT * 0.3) + slipGaze)
        * (1 - Math.min(1, Math.abs(headYaw) / 1.2));
    this._look.set(
      this._pos.x + Math.sin(gaze) * 30,
      this._pos.y - Math.tan((eye.pitchDeg + this._seatCur.pitchDeg) * Math.PI / 180) * 30
        + gradePitch * (1 - backBlend)
        + clamp(this._gLong, -1.5, 1) * 0.18 * gLongK * (1 - backBlend),
      this._pos.z - Math.cos(gaze) * 30,
    );

    return {
      fovTarget: this.baseFov + smoothstep(90, 280, s.speedKmh) * 4.5,
      shakeScale: 0.4,
      rollScale: 1,
      fovKickScale: 0.55,
      // Head/body roll against lateral load + a touch of steering lean.
      roll: clamp(this._gLat * 0.014 * gLatK - steer * 0.025, -0.06, 0.06) * (1 - backBlend),
    };
  }

  // Hood / bumper: rigidly attached, low and forward. Rigid is correct here —
  // any damping would let the camera sink into the bodywork under rotation.
  // Look-back still flips the gaze (eye stays bolted to the bodywork).
  _rigid(dt, s, lx, ly, lz, lookY, fovOff, shakeScale, rollScale) {
    this._localToWorld(s, lx, ly, lz, this._pos);
    if (!this.effects) {
      const vib = clamp(s.speedKmh / 220, 0, 1) * 0.004 * this._cameraShake;
      if (vib > 0) this._pos.y += Math.sin(this._time * 43.9 + 0.8) * vib;
    }
    const gaze = s.heading + this._headYaw; // glance + look-back, combined
    // Track grade pitches the view with the road; lockHorizon cancels it.
    const gradeOffset = this._lockHorizon ? 0 : finite(s.grade) * 26;
    this._look.set(
      this._pos.x + Math.sin(gaze) * 26,
      s.y + lookY + gradeOffset,
      this._pos.z - Math.cos(gaze) * 26,
    );
    return {
      // Bumper/hood sit wider than base FOV for speed sensation.
      fovTarget: this.baseFov + fovOff + smoothstep(90, 280, s.speedKmh) * 6,
      shakeScale,
      rollScale,
      fovKickScale: 0.8,
    };
  }

  _tv(dt, s, track) {
    this._buildTvCams(track);
    this._tvDwell += dt;

    // Travel direction for approach/pass judgement: velocity when moving,
    // nose direction when crawling.
    let dirX = Math.sin(s.heading);
    let dirZ = -Math.cos(s.heading);
    const vLen = Math.hypot(s.vx, s.vz);
    if (vLen > 3) { dirX = s.vx / vLen; dirZ = s.vz / vLen; }

    let camPos = null;
    if (this._tvCams.length) {
      // Broadcast choice: score vantages by distance, discounted when the
      // car is approaching them — a camera ahead of the car beats a nearer
      // one it has already passed. Cut when the shot is spent (car well
      // past, or out of range), not on every distance tie-flip.
      let best = -1;
      let bestScore = Infinity;
      let curScore = Infinity;
      let curDist = Infinity;
      let curAhead = 0;
      for (let i = 0; i < this._tvCams.length; i++) {
        const p = this._tvCams[i].pos;
        const dx = p.x - s.x;
        const dz = p.z - s.z;
        const dist = Math.hypot(dx, dz);
        const ahead = dx * dirX + dz * dirZ; // >0: car heading toward cam
        const score = dist - clamp(ahead, -40, 90) * 0.55;
        if (score < bestScore) { bestScore = score; best = i; }
        if (i === this._tvIndex) { curScore = score; curDist = dist; curAhead = ahead; }
      }
      const mustCut = this._tvIndex < 0 || curDist > 210
        || (curAhead < -18 && this._tvDwell > 1.4);
      const worthCut = best !== this._tvIndex
        && bestScore < curScore - 28
        && this._tvDwell > 2.4;
      if (mustCut || worthCut || this._snap) {
        if (best !== this._tvIndex) {
          this._tvDwell = 0;
          this._tvCutCount++;
          this._tvPrevDist = null;
        }
        this._tvIndex = best;
        this._snap = true; // broadcast cut, never a swoop
      }
      camPos = this._tvCams[this._tvIndex].pos;
    } else {
      // No usable track geometry: improvise a trackside vantage ahead-side
      // of the car, alternating side/height per cut, and re-place it once
      // the car has passed it (not merely driven far away from it).
      const fb = this._tvFallback;
      const passed = fb
        && ((fb.x - s.x) * dirX + (fb.z - s.z) * dirZ < -12
          || (fb.x - s.x) ** 2 + (fb.z - s.z) ** 2 > 140 * 140);
      if (!fb || passed || this._snap) {
        const side = this._tvCutCount % 2 === 0 ? 1 : -1;
        const height = this._tvCutCount % 3 === 0 ? 5.5 : 9.5;
        this._tvCutCount++;
        this._tvPrevDist = null;
        const fx = Math.sin(s.heading);
        const fz = -Math.cos(s.heading);
        const rx = Math.cos(s.heading);
        const rz = Math.sin(s.heading);
        this._tvFallback = new THREE.Vector3(
          s.x + fx * 58 + rx * side * 21,
          s.y + height,
          s.z + fz * 58 + rz * side * 21,
        );
        this._snap = true;
      }
      camPos = this._tvFallback;
    }

    this._pos.copy(camPos);
    const dist = Math.hypot(camPos.x - s.x, camPos.z - s.z);

    // Pan: lead the car by a slice of its velocity, less when far away
    // (angular rate is low, operator is calm), and track harder when the
    // car is close and sweeping past.
    const lead = clamp(dist * 0.0035, 0.07, 0.26);
    const look = this._v3.set(s.x + s.vx * lead, s.y + 0.75, s.z + s.vz * lead);
    if (this._snap) this._look.copy(look);
    else this._look.lerp(look, dampT(clamp(150 / Math.max(dist, 10), 4.5, 13), dt));

    // Telephoto zoom by distance, anticipated ~0.35 s ahead so the lens
    // is already tightening as the car arrives: ~34° at 15 m, ~26° at
    // 25 m, ~19° at 50 m, ~13° at 100 m.
    let predDist = dist;
    if (this._tvPrevDist != null && dt > 0) {
      const rate = clamp((dist - this._tvPrevDist) / dt, -80, 80);
      predDist = Math.max(dist + rate * 0.35, 6);
    }
    this._tvPrevDist = dist;
    const fovTarget = clamp(132 / Math.sqrt(Math.max(predDist, 4)), 10.5, 38);
    return {
      fovTarget,
      shakeScale: 0,
      rollScale: 0,
      fovKickScale: 0, // telephoto must not inherit the speed FOV kick
      fovLambda: 5,
    };
  }

  _buildTvCams(track) {
    if (track === this._tvTrack) return;
    this._tvTrack = track || null;
    this._tvCams = [];
    this._tvIndex = -1;
    this._tvPrevDist = null;
    if (!track || typeof track.pointAt !== 'function') return;

    // 24 vantages, deterministic variety: alternating sides, lateral
    // 18–32 m off the centreline (clear of barriers), heights from low
    // hero shots (4.5 m, speed feel) to high establishing shots (13 m).
    const LATERAL = [22, -26, 18, -32, 24, -20, 30, -24];
    const HEIGHT = [7, 11, 4.5, 13, 8, 5.5, 12, 9];
    const N = 24;
    try {
      for (let i = 0; i < N; i++) {
        const p = i / N;
        const c = asPoint(track.pointAt(p));
        if (!c) continue;
        // Tangent from neighbouring samples -> lateral (side) direction.
        const a = asPoint(track.pointAt((p - 0.004 + 1) % 1));
        const b = asPoint(track.pointAt((p + 0.004) % 1));
        let tx = 0;
        let tz = -1;
        if (a && b) {
          tx = b.x - a.x;
          tz = b.z - a.z;
          const len = Math.hypot(tx, tz) || 1;
          tx /= len;
          tz /= len;
        }
        const lateral = LATERAL[i % LATERAL.length];
        const height = HEIGHT[i % HEIGHT.length];
        this._tvCams.push({
          progress: p,
          pos: new THREE.Vector3(
            c.x + -tz * lateral,
            Math.max(c.y, 0) + height,
            c.z + tx * lateral,
          ),
        });
      }
    } catch {
      this._tvCams = []; // malformed track: fallback vantage takes over
    }
    // A "circuit" whose samples all collapse to one spot is not usable.
    if (this._tvCams.length > 1) {
      const p0 = this._tvCams[0].pos;
      const spread = this._tvCams.some(
        (c) => (c.pos.x - p0.x) ** 2 + (c.pos.z - p0.z) ** 2 > 50 * 50,
      );
      if (!spread) this._tvCams = [];
    }
  }

  _orbit(dt, s) {
    // Slow showroom circle with breathing radius/height and a varying
    // angular rate, so it never feels like a turntable on rails. Entry
    // blends in (see setMode); only a snap (first frame / teleport) cuts.
    const t = this._time;
    this._orbitAngle += dt * (0.26 + 0.07 * Math.sin(t * 0.17));
    const radiusTarget = this.orbitRadius * (1 + 0.16 * Math.sin(t * 0.13 + 1.3));
    this._orbitRadiusCur = this._snap
      ? radiusTarget
      : lerp(this._orbitRadiusCur, radiusTarget, dampT(1.6, dt));
    const height = 2.05 + 1.1 * Math.sin(t * 0.09); // 0.95 m hero .. 3.15 m high
    const desired = this._v2.set(
      s.x + Math.sin(this._orbitAngle) * this._orbitRadiusCur,
      s.y + height,
      s.z + Math.cos(this._orbitAngle) * this._orbitRadiusCur,
    );
    const look = this._v3.set(s.x, s.y + 0.6, s.z);
    if (this._snap) {
      this._pos.copy(desired);
      this._look.copy(look);
    } else {
      this._pos.lerp(desired, dampT(3.2, dt));
      this._look.lerp(look, dampT(6, dt));
    }
    return {
      fovTarget: this.baseFov - 4, // flatter, product-shot lens
      shakeScale: 0,
      rollScale: 0,
      fovKickScale: 0,
      fovLambda: 2,
    };
  }

  // ---------------------------------------------------------------- helpers

  _localToWorld(s, lx, ly, lz, out) {
    const fx = Math.sin(s.heading);
    const fz = -Math.cos(s.heading);
    const rx = Math.cos(s.heading);
    const rz = Math.sin(s.heading);
    out.set(s.x + rx * lx - fx * lz, s.y + ly, s.z + rz * lx - fz * lz);
    return out;
  }

  _normaliseState(state, carGroup) {
    let { x, z, heading } = state || {};
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(heading)) {
      if (carGroup && carGroup.position) {
        x = finite(carGroup.position.x);
        z = finite(carGroup.position.z);
        // Group rotation.y maps local -Z to (-sin ry, -cos ry); heading
        // convention needs (sin h, -cos h), hence h = -ry.
        heading = -finite(carGroup.rotation && carGroup.rotation.y);
      } else if (this._lastState) {
        return this._lastState;
      } else {
        return null;
      }
    }
    const vx = finite(state && state.vx);
    const vz = finite(state && state.vz);
    const speedKmh = Number.isFinite(state && state.speedKmh)
      ? Math.abs(state.speedKmh)
      : Math.hypot(vx, vz) * 3.6;
    const rawGrade = state && Number.isFinite(state.grade) ? state.grade
      : state && Number.isFinite(state.slope) ? state.slope : 0;
    return {
      x, z, heading, vx, vz, speedKmh,
      y: finite(state && state.y),
      grade: clamp(rawGrade, -0.45, 0.45),
      steeringAngle: finite(state && state.steeringAngle),
      lookBack: !!(state && state.lookBack),
      glanceLeft: !!(state && state.glanceLeft),
      glanceRight: !!(state && state.glanceRight),
      glanceBack: !!(state && state.glanceBack),
      carClass: state && state.carClass,
      gLat: state && state.gLat,
      gLong: state && state.gLong,
      surface: state && state.surface,
    };
  }

  _updateG(s, dt) {
    if (Number.isFinite(s.gLat) && Number.isFinite(s.gLong)) {
      // Smooth even supplied g: raw physics values jitter the horizon and
      // the cockpit lean if applied directly.
      const t = dampT(9, dt);
      this._gLat = lerp(this._gLat, clamp(s.gLat, -3, 3), t);
      this._gLong = lerp(this._gLong, clamp(s.gLong, -3, 3), t);
    } else if (dt > 0) {
      // Estimate from velocity change, expressed in the car's frame.
      const ax = (s.vx - this._prevVx) / dt / 9.81;
      const az = (s.vz - this._prevVz) / dt / 9.81;
      const fx = Math.sin(s.heading);
      const fz = -Math.cos(s.heading);
      const rx = Math.cos(s.heading);
      const rz = Math.sin(s.heading);
      const t = dampT(6, dt);
      this._gLong = lerp(this._gLong, clamp(ax * fx + az * fz, -2.5, 2.5), t);
      this._gLat = lerp(this._gLat, clamp(ax * rx + az * rz, -2.5, 2.5), t);
    }
    this._prevVx = s.vx;
    this._prevVz = s.vz;
  }
}

export default CameraRig;
