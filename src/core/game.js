// WEB-AC core integrator / state machine.
//
// Conventions (shared by every module):
//   heading 0 = facing -Z, forward = (sin h, -cos h), steer+ = right,
//   heading increases turning right, car mesh nose -Z, rotation.y = -heading.
//
// States: menu -> select -> loading -> countdown -> race <-> paused -> results
//         (+ settings overlay, photo overlay, replay playback)
//
// Optional subsystems (audio, particles, skidmarks, ghost, replay recorder)
// are wrapped defensively: if one throws it is disabled and the core game
// keeps running. A failure in a core path shows an error overlay instead of
// a blank screen.

import * as THREE from 'three';
import { CARS } from '../data/cars.js';
import { TRACKS } from '../data/tracks.js';
import { Vehicle } from '../physics/vehicle.js';
import { resolveCollisions } from '../physics/collision.js';
import { buildTrack, setStartLights } from '../world/track.js';
import { buildScenery } from '../world/scenery.js';
import { buildCarMesh, syncCarMesh } from '../world/carMesh.js';
import { Environment } from '../world/environment.js';
import { PostFX } from '../world/postfx.js';
import { WetReflection } from '../world/wetReflection.js';
import { Skidmarks } from '../world/skidmarks.js';
import { Particles } from '../world/particles.js';
import { AIController } from '../race/ai.js';
import { RaceDirector } from '../race/director.js';
import { ReplayRecorder, ReplayPlayer } from '../race/replay.js';
import { Ghost } from '../race/ghost.js';
import { Input } from './input.js';
import { CameraRig } from './cameras.js';
import { loadSettings, saveSettings as persistSettings, DEFAULT_SETTINGS } from './settings.js';
import { EventBus, events as sharedEvents } from './events.js';
import { AmbientAudio } from '../audio/ambient.js';
import * as engineAudioMod from '../audio/engine.js';
import * as sfxMod from '../audio/sfx.js';
import * as musicMod from '../audio/music.js';
import * as menuUI from '../ui/menu.js';
import * as selectUI from '../ui/select.js';
import * as resultsUI from '../ui/results.js';
import * as settingsUI from '../ui/settingsScreen.js';
import * as hudUI from '../ui/hud.js';
import * as photoUI from '../ui/photoMode.js';
import * as replayUI from '../ui/replayUI.js';

const PHYSICS_DT = 1 / 120;
// Generous frame budget: at low fps the old 0.1 s clamp + 14 steps ran
// the simulation in slow motion (controls felt broken). Physics is cheap
// next to rendering, so simulate up to 0.2 s of real time per frame.
const MAX_FRAME_DT = 0.2;
const MAX_STEPS_PER_FRAME = 28;
const CAMERA_MODES = ['chase', 'cockpit', 'hood', 'bumper', 'chaseFar', 'tv'];
const WEATHER_GRIP = { clear: 1, overcast: 0.98, rain: 0.72, fog: 0.95 };
const AI_NAMES = [
  'M. Voss', 'K. Tanaka', 'L. Moreau', 'J. Novak', 'S. Lindqvist', 'R. Costa',
  'A. Petrov', 'T. Walsh', 'N. Haddad', 'E. Fischer', 'P. Duarte', 'H. Kim',
  'O. Bergman', 'C. Laurent', 'D. Osei', 'F. Marchetti',
];
const NEUTRAL_INPUT = Object.freeze({
  throttle: 0, brake: 0, steer: 0, clutch: 0,
  handbrake: false, gearUp: false, gearDown: false, lookBack: false,
  // Round2 cockpit passthrough: copied from input.poll() when the input
  // team provides them; cameras.js self-listens for the same keys until
  // then, so these default false and never double-drive (see _updateRace).
  glanceLeft: false, glanceRight: false, glanceBack: false,
  seatFore: false, seatAft: false, seatUp: false, seatDown: false,
});
const INPUT_FIELDS = Object.keys(NEUTRAL_INPUT);
const MENU_AMBIENT_STATE = Object.freeze({ speedKmh: 0 });
// Per-quality render caps. Shadow-map size / rain / cloud counts live in
// environment.js and are selected by passing quality through (see _newScene).
const QUALITY_CAPS = {
  low: { pixelRatio: 0.6, shadows: false },
  medium: { pixelRatio: 1, shadows: true },
  high: { pixelRatio: 1.5, shadows: true },
  ultra: { pixelRatio: 2, shadows: true },
};
const QUALITY_RANK = { low: 0, medium: 1, high: 2, ultra: 3 };
const HUD_INTERVAL = 1 / 30; // HUD DOM/canvas refresh; forced on message/countdown

function copyInput(dst, src) {
  for (let i = 0; i < INPUT_FIELDS.length; i++) {
    const k = INPUT_FIELDS[i];
    dst[k] = src && src[k] !== undefined ? src[k] : NEUTRAL_INPUT[k];
  }
  return dst;
}

/** First-run quality: medium everywhere, low on weak hardware. High
 * (SSGI/god-rays/large shadows) is opt-in via Settings — defaulting to it
 * made the game 0-6 fps on modest GPUs / software rendering. */
function detectQuality() {
  try {
    const cores = navigator.hardwareConcurrency || 8;
    const mem = navigator.deviceMemory || 8; // GiB, Chromium only
    if (cores <= 4 || mem <= 4) return 'low';
    return 'medium';
  } catch (e) { return 'medium'; }
}

function hasPersistedQuality() {
  try {
    const raw = localStorage.getItem('webac.settings.v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return !!(parsed && typeof parsed.quality === 'string');
  } catch (e) { return false; }
}

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------------------------------------------------------------- helpers

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function resolveClass(mod, names) {
  for (const n of names) if (typeof mod[n] === 'function') return mod[n];
  if (typeof mod.default === 'function') return mod.default;
  return null;
}

function mountFn(mod) {
  if (typeof mod.mount === 'function') return mod.mount;
  if (mod.default && typeof mod.default.mount === 'function') return mod.default.mount;
  if (typeof mod.default === 'function') return mod.default;
  return null;
}

/** Call the first existing method from `names`; swallow errors. Returns result or undefined. */
function callFirst(obj, names, args = []) {
  if (!obj) return undefined;
  for (const n of names) {
    if (typeof obj[n] === 'function') {
      try { return obj[n](...args); } catch (e) { console.warn(`[web-ac] ${n}() failed`, e); return undefined; }
    }
  }
  return undefined;
}

function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function snapshotState(s) {
  return {
    x: s.x || 0, z: s.z || 0, heading: s.heading || 0,
    vx: s.vx || 0, vz: s.vz || 0, speedKmh: s.speedKmh || 0,
    rpm: s.rpm || 0, gear: s.gear || 0,
    steeringAngle: s.steeringAngle || 0,
    slipAngleF: s.slipAngleF || 0, slipAngleR: s.slipAngleR || 0,
    wheelSpin: Array.isArray(s.wheelSpin) ? s.wheelSpin.slice(0, 4) : [0, 0, 0, 0],
    gLat: s.gLat || 0, gLong: s.gLong || 0,
    fuel: s.fuel, damage: s.damage,
  };
}

function mergeSettings(base, over) {
  const out = { ...(base || {}) };
  for (const [k, v] of Object.entries(over || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') {
      out[k] = { ...out[k], ...v };
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

// ------------------------------------------------------------------- Game

export class Game {
  constructor(canvas, uiRoot) {
    if (!canvas) throw new Error('Game: canvas is required');
    this.canvas = canvas;
    this.uiRoot = uiRoot || canvas.parentElement || document.body;
    this.cars = CARS;
    this.tracks = TRACKS;

    // Settings (persisted by settings.js; tolerate a broken store).
    let loaded = null;
    try { loaded = loadSettings(); } catch (e) { console.warn('[web-ac] loadSettings failed', e); }
    this.settings = mergeSettings(DEFAULT_SETTINGS || {}, loaded || {});
    // Mobile auto-detect: only when the user has never persisted a quality,
    // so an explicit choice in Settings is never overridden on reload.
    this._qualityAuto = null;
    if (!hasPersistedQuality()) {
      const detected = detectQuality();
      if (detected && QUALITY_RANK[detected] < QUALITY_RANK[this.settings.quality || 'medium']) {
        this.settings.quality = detected;
        this._qualityAuto = detected;
      }
    }

    // Event bus: prefer the shared singleton if it looks like a bus.
    this.events = (sharedEvents && (typeof sharedEvents.emit === 'function' || typeof sharedEvents.on === 'function'))
      ? sharedEvents
      : new EventBus();
    this.eventNames = (sharedEvents && sharedEvents !== this.events) ? sharedEvents : null;

    // Renderer / scene / camera.
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // MSAA is fixed at context creation; skip it on the low tier.
      antialias: this.settings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    if (THREE.ACESFilmicToneMapping !== undefined) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;
    }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov || 62, 16 / 9, 0.1, 4000);
    this.camera.position.set(8, 3, 8);

    // Input + camera rig.
    this.input = new Input(this.settings);
    callFirst(this.input, ['attach', 'start'], [canvas]);
    this.cameraRig = new CameraRig(this.camera);
    if (typeof this.cameraRig.setFov === 'function') this.cameraRig.setFov(this.settings.fov || 62);
    this.cameraMode = CAMERA_MODES.includes(this.settings.camera) ? this.settings.camera : 'chase';
    callFirst(this.cameraRig, ['setMode'], [this.cameraMode]);

    // State machine + race data.
    this.state = 'boot';
    this.config = null;
    this.director = null;
    this.track = null;
    this.trackDef = null;
    this.entries = [];       // {index,name,isPlayer,carDef,color,skill,vehicle,mesh,ai}
    this.playerIndex = 0;
    this.raceTime = 0;
    this.countdownT = 0;
    this.message = '';
    this.messageT = 0;
    this.pausedFrom = 'race';
    this.photoActive = false;
    this.photoReturnState = 'race';
    this.settingsReturn = 'menu';
    // Round2 setup/pits wiring state (modules load lazily, see
    // _loadSetupModules; everything degrades to no-op if they are absent).
    this.setup = null;        // nested setup-screen shape (ui/setupScreen.js)
    this.carSetup = null;     // flat physics shape (physics/setup.js, clamped)
    this.setupParams = null;  // last applyToVehicle() params for the player
    this.pitPlan = null;      // queued pit service plan (director shape)
    this.pitState = null;     // last normalised pit state (HUD/prompts)
    this._setupOpen = false;
    this._setupHandle = null;
    this._setupReturn = 'paused';
    this._setupClosedAt = 0;
    this._setupMods = null;   // cached dynamic-import promise
    this._setupUI = null;
    this._setupPhysics = null;
    this._pitPromptKey = '';
    this.menuAngle = 0;
    this.menuCar = null;
    this.menuCarState = null;
    this.environment = null;
    this.skidmarks = null;
    this.particles = null;
    this.wet = null;
    this._sceneFog = null;
    this.post = null;
    try { this.post = new PostFX(this.renderer, { quality: this.settings.quality || 'medium' }); }
    catch (e) { console.warn('[web-ac] postfx init failed', e); this.post = null; }
    this._disabled = new Set(); // optional subsystems that threw once

    // Replay + ghost.
    this.replayFrames = [];     // [{t, states:[snapshot...]}] authoritative buffer
    this.replayRecorder = null;
    this.replayPlayer = null;
    this.replay = { t: 0, duration: 0, playing: false, speed: 1 };
    this.ghostRecorder = null;
    this.ghostPlayer = null;
    this.ghostMesh = null;
    this.ghostKey = null;
    this.bestLapTime = null;
    this._lapStartRaceTime = 0;
    this._lastSeenLap = 1;

    // Audio (created lazily on a user gesture).
    this.audio = { engine: null, sfx: null, ambient: null, music: null, ready: false, muted: false };

    // UI handles.
    this._screenHandle = null;
    this._screenName = null;
    this._hudHandle = null;
    this._photoHandle = null;
    this._replayHandle = null;
    this._pauseEl = null;
    this._loadingEl = null;

    // Loop bookkeeping.
    this._raf = 0;
    this._lastTs = 0;
    this._accumulator = 0;
    this._stepCount = 0;
    this._raceToken = 0;
    this._pendingActions = Object.create(null);
    this._actionAt = Object.create(null);
    this._collisionSfxAt = 0;
    this._surfaces = [];
    this._playerInput = { ...NEUTRAL_INPUT };
    this._aiInputs = [];
    // Reused per-frame buffers (vehicle.state identity is stable across
    // reset/step, so these are rebuilt only when the entry list changes).
    this._states = [];
    this._vehicles = [];
    this._countdownInput = { ...NEUTRAL_INPUT, brake: 1 };
    this._ghostStateObj = { wheelSpin: [0, 0, 0, 0], steeringAngle: 0 };
    this._replayPool = [];
    this._hudDataCache = null;
    this._hudPositions = [];
    this._hudAcc = HUD_INTERVAL;
    this._hudForce = true;
    this._lastCountdownShown = -1;
    this._replayUiAcc = 1;
    this._pauseHandle = null;
    this._pausedRendered = false;
    this._resultsSynced = false;
    this._menuBackdrop = false;
    this._shadowsOn = null;
    this._sizeCache = { w: 0, h: 0, pr: 0 };
    this._focus = new THREE.Vector3();
    this._started = false;

    this._buildDom();
    this._bindDomEvents();
    this.applyQuality();
    this.resize();
  }

  // ------------------------------------------------------------ accessors

  get player() { return this.entries[this.playerIndex] || null; }
  get playerState() { const p = this.player; return p && p.vehicle ? p.vehicle.state : null; }
  get standings() { return this._standings(); }
  get isRacing() { return this.state === 'race' || this.state === 'countdown'; }

  // ----------------------------------------------------------------- DOM

  _buildDom() {
    const root = this.uiRoot;
    try {
      const pos = getComputedStyle(root).position;
      if (pos === 'static') root.style.position = 'relative';
    } catch (e) { /* non-fatal */ }
    root.style.overflow = root.style.overflow || 'hidden';

    const mk = (cls) => {
      const el = document.createElement('div');
      el.className = cls;
      el.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
      root.appendChild(el);
      return el;
    };
    this._screenRoot = mk('web-ac-screen-root');
    this._hudRoot = mk('web-ac-hud-root');
    this._overlayRoot = mk('web-ac-overlay-root');
    this._screenRoot.style.pointerEvents = 'auto';

    // Error overlay: never a blank screen.
    this._errorEl = document.createElement('div');
    this._errorEl.className = 'web-ac-error';
    this._errorEl.style.cssText =
      'position:absolute;inset:0;display:none;align-items:center;justify-content:center;' +
      'background:rgba(8,10,14,.88);color:#e8ecf1;font:15px/1.5 system-ui,sans-serif;z-index:60;pointer-events:auto;';
    this._errorEl.innerHTML =
      '<div style="max-width:520px;padding:28px;background:#141a22;border:1px solid #2b3646;border-radius:10px">' +
      '<h2 style="margin:0 0 10px;font-size:20px">Something went wrong</h2>' +
      '<p class="web-ac-error-msg" style="margin:0 0 18px;color:#aeb9c6;white-space:pre-wrap"></p>' +
      '<button class="web-ac-error-btn" style="background:#d92323;color:#fff;border:0;border-radius:6px;' +
      'padding:10px 20px;font-size:15px;cursor:pointer">Back to main menu</button></div>';
    this._errorEl.querySelector('.web-ac-error-btn').addEventListener('click', () => {
      this.hideError();
      try { this.toMenu(); } catch (e) { console.error(e); }
    });
    root.appendChild(this._errorEl);
  }

  showError(err, context = '') {
    console.error(`[web-ac] ${context}`, err);
    const msg = this._errorEl.querySelector('.web-ac-error-msg');
    if (msg) msg.textContent = `${context ? context + ': ' : ''}${(err && err.message) || err}`;
    this._errorEl.style.display = 'flex';
    this._emit('error', { error: err, context });
  }

  hideError() { this._errorEl.style.display = 'none'; }

  _bindDomEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._onKeyDown = (e) => {
      const tag = e.target && e.target.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
      this._ensureAudio(); // keydown is a user gesture
      if (typing && e.code !== 'Escape') return;
      const map = {
        Escape: 'pause', KeyP: 'pause', KeyC: 'camera', KeyR: 'reset',
        F8: 'photo', KeyM: 'mute', KeyL: 'headlights', KeyT: 'pitStop',
      };
      const action = map[e.code];
      if (action) {
        if (e.code === 'F8' || e.code === 'Escape') e.preventDefault();
        if (!e.repeat) this._pendingActions[action] = true;
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    // Quick-pit menu (apps.js) emits bubbling CustomEvents; queue the plan
    // with the director on edit, confirm with a prompt. Harmless if the
    // HUD never mounts the app.
    this._onQuickPit = (e) => {
      if (!this.isRacing && this.state !== 'paused') return;
      const plan = e && e.detail;
      if (!plan || typeof plan !== 'object') return;
      this.requestPitStop(plan, { quiet: e.type.endsWith('-change') });
    };
    window.addEventListener('web-ac:quick-pit-change', this._onQuickPit);
    window.addEventListener('web-ac:quick-pit-confirm', this._onQuickPit);

    this._onGesture = () => this._ensureAudio();
    window.addEventListener('pointerdown', this._onGesture);

    this._onVisibility = () => {
      if (document.hidden && this.isRacing && !this.photoActive) this.pause();
      this._lastTs = performance.now(); // no dt jump on return
    };
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  resize(force = false) {
    const w = this.canvas.clientWidth || window.innerWidth || 1280;
    const h = this.canvas.clientHeight || window.innerHeight || 720;
    const pr = this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1;
    const c = this._sizeCache;
    // setSize/setPixelRatio reallocates the drawing buffer; skip no-ops
    // (applyQuality + constructor used to resize twice per scene build).
    if (!force && c.w === w && c.h === h && c.pr === pr) {
      if (this.camera.fov !== (this.settings.fov || 62)) {
        this.camera.fov = this.settings.fov || 62;
        this.camera.updateProjectionMatrix();
      }
      return;
    }
    c.w = w; c.h = h; c.pr = pr;
    this._pausedRendered = false;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.fov = this.settings.fov || 62;
    this.camera.updateProjectionMatrix();
    if (this.post) {
      try { this.post.setSize(w, h, this.renderer.getPixelRatio()); }
      catch (e) { console.warn('[web-ac] postfx resize failed', e); }
    }
  }

  _quality() {
    const q = String(this.settings.quality || 'medium').toLowerCase();
    return QUALITY_CAPS[q] ? q : 'medium';
  }

  /** Quality for builders that only know low/medium/high. */
  _builderQuality(cap) {
    let q = this._quality();
    if (q === 'ultra') q = 'high';
    if (cap && QUALITY_RANK[q] > QUALITY_RANK[cap]) q = cap;
    return q;
  }

  // -------------------------------------------------------------- settings

  applyQuality() {
    const q = this._quality();
    const caps = QUALITY_CAPS[q];
    // Menu/select backdrop is a static car on a full circuit: cap its
    // resolution below race quality; restored when the race scene builds.
    const cap = this._menuBackdrop ? Math.min(caps.pixelRatio, 1) : caps.pixelRatio;
    const pr = Math.min(window.devicePixelRatio || 1, cap);
    if (!this.renderer.getPixelRatio || this.renderer.getPixelRatio() !== pr) {
      this.renderer.setPixelRatio(pr);
    }
    const shadows = caps.shadows && this.settings.shadows !== false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const toggled = (this._shadowsOn !== null && this._shadowsOn !== shadows)
      || (this._shadowType !== undefined && this._shadowType !== this.renderer.shadowMap.type);
    this._shadowType = this.renderer.shadowMap.type;
    this._shadowsOn = shadows;
    this.renderer.shadowMap.enabled = shadows;
    // Static menu/results scenes don't need a shadow pass every frame.
    this.renderer.shadowMap.autoUpdate = !(this._menuBackdrop || this.state === 'results');
    if (shadows) this.renderer.shadowMap.needsUpdate = true;
    if (this.post) {
      try { this.post.setQuality(q === 'ultra' ? 'high' : q); }
      catch (e) { console.warn('[web-ac] postfx quality failed', e); }
    }
    if (this.scene) this._syncFogForPost();
    if (this.scene) {
      this.scene.traverse((o) => {
        if (o.isLight) o.castShadow = shadows && (o.isDirectionalLight || o.userData.castShadow === true);
        // Toggling shadowMap.enabled at runtime needs program refresh.
        if (toggled && o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) m.needsUpdate = true;
        }
      });
    }
    this.resize();
  }

  /** Merge + persist + apply settings. UI screens may also mutate game.settings then call this. */
  applySettings(next) {
    if (next && typeof next === 'object') this.settings = mergeSettings(this.settings, next);
    try { persistSettings(this.settings); } catch (e) { console.warn('[web-ac] saveSettings failed', e); }
    if (typeof this.input.setSettings === 'function') {
      try { this.input.setSettings(this.settings); } catch (e) { console.warn(e); }
    } else {
      this.input.settings = this.settings;
    }
    if (CAMERA_MODES.includes(this.settings.camera) && this.settings.camera !== this.cameraMode) {
      this.setCamera(this.settings.camera);
    }
    if (this.cameraRig && typeof this.cameraRig.setFov === 'function') {
      this.cameraRig.setFov(this.settings.fov || 62);
    }
    this.applyQuality();
    this._applyVolumes();
    this._emit('settingsChanged', this.settings);
    return this.settings;
  }

  saveSettings() { return this.applySettings(); }
  updateSettings(partial) { return this.applySettings(partial); }

  _volume(kind) {
    const v = this.settings.volume;
    let master = 1;
    let specific = 1;
    if (typeof v === 'number') master = v;
    else if (v && typeof v === 'object') {
      master = typeof v.master === 'number' ? v.master : 1;
      if (typeof v[kind] === 'number') specific = v[kind];
    }
    if (typeof this.settings[`${kind}Volume`] === 'number') specific = this.settings[`${kind}Volume`];
    if (this.audio.muted) return 0;
    return clamp(master * specific, 0, 1);
  }

  _applyVolumes() {
    const a = this.audio;
    if (!a.ready) return;
    callFirst(a.engine, ['setVolume'], [this._volume('engine')]);
    callFirst(a.sfx, ['setVolume'], [this._volume('sfx')]);
    callFirst(a.ambient, ['setVolume'], [this._volume('ambient')]);
    callFirst(a.music, ['setVolume'], [this._volume('music')]);
  }

  // ---------------------------------------------------------------- events

  _emit(name, payload) {
    const bus = this.events;
    if (!bus) return;
    try {
      if (typeof bus.emit === 'function') bus.emit(name, payload);
      else if (typeof bus.publish === 'function') bus.publish(name, payload);
      else if (typeof bus.dispatch === 'function') bus.dispatch(name, payload);
    } catch (e) { console.warn('[web-ac] event emit failed', e); }
  }

  _setState(next) {
    const prev = this.state;
    this.state = next;
    if (prev !== next) this._emit('stateChange', { from: prev, to: next });
  }

  // ----------------------------------------------------------------- audio

  _ensureAudio() {
    const a = this.audio;
    if (!a.ready) {
      try {
        const EngineAudio = resolveClass(engineAudioMod, ['EngineAudio', 'Engine']);
        const Sfx = resolveClass(sfxMod, ['Sfx', 'SFX', 'SoundEffects']);
        const Music = resolveClass(musicMod, ['Music', 'MusicPlayer']);
        if (EngineAudio) a.engine = new EngineAudio();
        if (Sfx) a.sfx = new Sfx();
        if (Music) a.music = new Music();
        try { a.ambient = new AmbientAudio(); } catch (e) { console.warn('[web-ac] ambient unavailable', e); }
        a.ready = true;
        this._applyVolumes();
      } catch (e) {
        console.warn('[web-ac] audio init failed; continuing silent', e);
        a.ready = true; // do not retry every gesture
        return;
      }
    }
    // Resume any suspended contexts (autoplay policy).
    for (const node of [a.engine, a.sfx, a.ambient, a.music]) {
      const ctx = node && (node.ctx || node.context || node.audioContext);
      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      callFirst(node, ['resume'], []);
    }
    if ((this.state === 'menu' || this.state === 'select' || this.state === 'results') && !a._musicOn) {
      this._startMusic(this.state === 'results' ? 'results' : 'menu');
    }
  }

  _startMusic(mode) {
    const m = this.audio.music;
    if (!m) return;
    const r = callFirst(m, ['start', 'play', 'startMenu'], [mode]);
    if (r !== undefined || typeof m.start === 'function' || typeof m.play === 'function') {
      this.audio._musicOn = true;
    }
    this._applyVolumes();
  }

  _stopMusic() {
    callFirst(this.audio.music, ['stop', 'pause'], []);
    this.audio._musicOn = false;
  }

  _sfx(name) {
    callFirst(this.audio.sfx, ['play', 'trigger', 'emit', name], [name]);
  }

  _startRaceAudio(carDef) {
    this._ensureAudio();
    this._stopMusic();
    const a = this.audio;
    if (a.engine) callFirst(a.engine, ['start'], [carDef]);
    if (a.ambient) {
      try { a.ambient.start(); } catch (e) { this._disable('ambient', e); }
      try { a.ambient.setVolume(this._volume('ambient')); } catch (e) { /* optional */ }
    }
    this._applyVolumes();
  }

  _stopRaceAudio() {
    callFirst(this.audio.engine, ['stop'], []);
    if (this.audio.ambient) { try { this.audio.ambient.stop(); } catch (e) { /* optional */ } }
  }

  _disable(name, err) {
    if (!this._disabled.has(name)) {
      this._disabled.add(name);
      console.warn(`[web-ac] optional subsystem "${name}" disabled`, err);
    }
  }

  // ------------------------------------------------------------ UI mounting

  _mountScreen(name, mod, data) {
    this._unmountScreen();
    const fn = mountFn(mod);
    if (!fn) { console.warn(`[web-ac] UI module "${name}" has no mount()`); return null; }
    const root = document.createElement('div');
    root.className = `web-ac-screen web-ac-screen-${name}`;
    root.style.cssText = 'position:absolute;inset:0;pointer-events:auto;';
    this._screenRoot.appendChild(root);
    try {
      const handle = fn(root, this, data) || {};
      this._screenHandle = { unmount: handle.unmount, root };
      this._screenName = name;
      return handle;
    } catch (e) {
      root.remove();
      this.showError(e, `Failed to open ${name} screen`);
      return null;
    }
  }

  _unmountScreen() {
    if (this._screenHandle) {
      try { if (this._screenHandle.unmount) this._screenHandle.unmount(); } catch (e) { console.warn(e); }
      if (this._screenHandle.root) this._screenHandle.root.remove();
      this._screenHandle = null;
      this._screenName = null;
    }
    this._screenRoot.innerHTML = '';
  }

  _mountHud() {
    this._unmountHud();
    const fn = mountFn(hudUI);
    if (!fn) return;
    const root = document.createElement('div');
    root.className = 'web-ac-hud';
    root.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    this._hudRoot.appendChild(root);
    try {
      const handle = fn(root, this) || {};
      this._hudHandle = { update: handle.update, unmount: handle.unmount, root };
    } catch (e) {
      root.remove();
      console.warn('[web-ac] HUD failed to mount; racing without it', e);
    }
  }

  _unmountHud() {
    if (this._hudHandle) {
      try { if (this._hudHandle.unmount) this._hudHandle.unmount(); } catch (e) { console.warn(e); }
      if (this._hudHandle.root) this._hudHandle.root.remove();
      this._hudHandle = null;
    }
    this._hudRoot.innerHTML = '';
  }

  _mountOverlay(name, mod, slot) {
    this._unmountOverlay(slot);
    const fn = mountFn(mod);
    if (!fn) return null;
    const root = document.createElement('div');
    root.className = `web-ac-overlay web-ac-overlay-${name}`;
    root.style.cssText = 'position:absolute;inset:0;pointer-events:auto;';
    this._overlayRoot.appendChild(root);
    try {
      const handle = fn(root, this) || {};
      this[slot] = { update: handle.update, unmount: handle.unmount, root };
      return this[slot];
    } catch (e) {
      root.remove();
      console.warn(`[web-ac] ${name} overlay failed`, e);
      return null;
    }
  }

  _unmountOverlay(slot) {
    const h = this[slot];
    if (h) {
      try { if (h.unmount) h.unmount(); } catch (e) { console.warn(e); }
      if (h.root) h.root.remove();
      this[slot] = null;
    }
  }

  // ------------------------------------------------------------- lifecycle

  async start() {
    if (this._started) return this;
    this._started = true;
    try {
      this._buildMenuScene();
    } catch (e) {
      // Menu must still appear even if the backdrop fails.
      console.warn('[web-ac] menu backdrop failed', e);
      this._buildFallbackScene();
    }
    this._setState('menu');
    this._mountScreen('menu', menuUI);
    this._lastTs = performance.now();
    this._userQuality = this._quality();
    this._perfWindow = { t: 0, frames: 0, lastDrop: 0 };
    const loop = (ts) => {
      this._raf = requestAnimationFrame(loop);
      const rawDt = (ts - this._lastTs) / 1000;
      const dt = clamp(rawDt, 0, MAX_FRAME_DT);
      this._lastTs = ts;
      // Dynamic quality scaler: sustained slow frames drop a tier (session
      // only, never persisted) so a persisted 'high' can't brick the game
      // on a modest GPU; sustained fast frames climb back to user quality.
      if (rawDt > 0 && rawDt < 2) {
        const pw = this._perfWindow;
        pw.t += rawDt; pw.frames++;
        if (pw.t >= 2.5) {
          const fps = pw.frames / pw.t;
          const rank = QUALITY_RANK[this._quality()];
          const tiers = ['low', 'medium', 'high', 'ultra'];
          if (fps < 22 && rank > 0 && ts - pw.lastDrop > 5000) {
            this.settings.quality = tiers[rank - 1];
            pw.lastDrop = ts;
            console.warn(`[web-ac] perf: ${fps.toFixed(1)}fps, quality -> ${this.settings.quality}`);
            try { this.applyQuality(); } catch (e) { /* keep playing */ }
          } else if (fps > 58 && rank < QUALITY_RANK[this._userQuality]) {
            this.settings.quality = tiers[rank + 1];
            try { this.applyQuality(); } catch (e) { /* keep playing */ }
          }
          pw.t = 0; pw.frames = 0;
        }
      }
      // Menus: 30fps cap — backdrop is a slow orbit, full-rate postfx there
      // was pure waste (menu measured 4-6fps headless at high).
      const menuish = this.state === 'menu' || this.state === 'select'
        || this.state === 'settings' || this.state === 'results';
      if (menuish && ts - (this._lastMenuRender || 0) < 33) return;
      if (menuish) this._lastMenuRender = ts;
      try {
        this._frame(dt);
      } catch (e) {
        // One bad frame must not kill the loop or blank the screen.
        console.error('[web-ac] frame error', e);
        if (!this._frameErrorShown) {
          this._frameErrorShown = true;
          this.showError(e, 'Render loop error (game paused)');
          if (this.isRacing) this.pause();
        }
      }
    };
    this._raf = requestAnimationFrame(loop);
    this._emit('started', this);
    return this;
  }

  destroy() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('pointerdown', this._onGesture);
    document.removeEventListener('visibilitychange', this._onVisibility);
    callFirst(this.input, ['detach', 'destroy', 'dispose'], []);
    this._stopRaceAudio();
    this._stopMusic();
    this._disposeScene();
    if (this.post) { try { this.post.dispose(); } catch { /* ignore */ } this.post = null; }
    this.renderer.dispose();
  }

  // ----------------------------------------------------------- scene utils

  _disposeObject(root) {
    if (!root) return;
    const geos = new Set();
    const mats = new Set();
    const texs = new Set();
    root.traverse((o) => {
      if (o.geometry && !geos.has(o.geometry)) { geos.add(o.geometry); o.geometry.dispose(); }
      if (o.isInstancedMesh && typeof o.dispose === 'function') o.dispose();
      const list = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of list) {
        if (mats.has(m)) continue;
        mats.add(m);
        for (const v of Object.values(m)) {
          if (v && v.isTexture && !texs.has(v)) { texs.add(v); v.dispose(); }
        }
        m.dispose();
      }
      if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose();
    });
  }

  // With post-processing on, the post pipeline applies volumetric fog from
  // environment.fogColor/fogDensity, so the built-in per-material fog is off
  // to avoid doubling. On the low-quality fallback path the built-in fog stays.
  _syncFogForPost() {
    if (!this.scene) return;
    const usePost = !!(this.post && this.post.enabled);
    if (usePost) {
      if (this.scene.fog) this._sceneFog = this.scene.fog;
      this.scene.fog = null;
    } else if (this._sceneFog) {
      this.scene.fog = this._sceneFog;
    }
  }

  _disposeScene() {
    if (!this.scene) return;
    if (this.wet) { try { this.wet.dispose(); } catch { /* ignore */ } this.wet = null; }
    // Owners first: they free pooled/instanced GPU resources and detach
    // themselves; the traverse below then catches anything left over
    // (car meshes, ghost clones, fallback lights). Double-dispose of a
    // three.js resource is a no-op, and shared geo/materials are deduped.
    for (const owner of [this.track, this.scenery, this.environment,
      this.skidmarks, this.particles]) {
      if (owner && typeof owner.dispose === 'function') {
        try { owner.dispose(); } catch (e) { console.warn('[web-ac] dispose failed', e); }
      }
    }
    if (this.scene.background && this.scene.background.isTexture) {
      this.scene.background.dispose();
    }
    this._disposeObject(this.scene);
    this.scene.clear();
    if (this.renderer.renderLists) this.renderer.renderLists.dispose();
    this.environment = null;
    this.skidmarks = null;
    this.particles = null;
    this.menuCar = null;
    this.ghostMesh = null;
    this.track = null;
    this.scenery = null;
    this._states = [];
    this._vehicles = [];
  }

  _newScene(timeOfDay, weather, exactConditions = false) {
    this._disposeScene();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87a5c4);
    this._sceneFog = null;
    try {
      this.environment = new Environment(this.scene, {
        renderer: this.renderer, quality: this._builderQuality(),
      });
      // Exact Quick Drive conditions only for a race build: menu/fallback
      // backdrops must not inherit a stale race's clock/weather/grip.
      const cfg = exactConditions ? (this.config || {}) : {};
      this.environment.set(timeOfDay, weather,
        { timeClock: cfg.timeClock, weatherPreset: cfg.weatherPreset,
          gripPreset: cfg.gripPreset, ambientC: cfg.ambientC,
          windMs: cfg.windKmh !== undefined ? cfg.windKmh / 3.6 : undefined,
          windDirDeg: cfg.windDirDeg });
      this._sceneFog = this.scene.fog || null;
      this._syncFogForPost();
    } catch (e) {
      this._disable('environment', e);
      this.environment = null;
      this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x3a4a3a, 0.9));
      const sun = new THREE.DirectionalLight(0xffffff, 2.2);
      sun.position.set(120, 180, 60);
      sun.castShadow = this._quality() !== 'low';
      sun.shadow.mapSize.set(1024, 1024);
      this.scene.add(sun);
    }
    this.applyQuality();
  }

  _buildFallbackScene() {
    this._menuBackdrop = true;
    this._newScene('noon', 'clear');
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(60, 48),
      new THREE.MeshStandardMaterial({ color: 0x2e3438, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const carDef = CARS[0];
    this.menuCar = buildCarMesh(carDef, carDef.colors && carDef.colors[0], { quality: this._builderQuality('medium') });
    this.scene.add(this.menuCar);
    this.menuCarState = { x: 0, z: 0, heading: 0.6, steeringAngle: 0, wheelSpin: [0, 0, 0, 0], speedKmh: 0, rpm: carDef.idleRpm || 900, gear: 0 };
    this.track = null;
  }

  _buildMenuScene() {
    const trackDef = TRACKS[0];
    const carDef = CARS[Math.min(1, CARS.length - 1)] || CARS[0];
    this._menuBackdrop = true;
    this._newScene('dusk', 'clear');
    this.trackDef = trackDef;
    // Backdrop only: build the menu circuit at low — full scenery+grass
    // behind menu panels was the menu fps killer (4fps headless).
    this.track = buildTrack(trackDef, this.scene, { quality: 'low' });
    try { this.scenery = buildScenery(trackDef, this.track, this.scene, { quality: 'low' }); } catch (e) { this.scenery = null; }
    const pose = this._startPose();
    this.menuCar = buildCarMesh(carDef, carDef.colors && carDef.colors[0], { quality: this._builderQuality('medium') });
    this.menuCarState = {
      x: pose.x, z: pose.z, heading: pose.heading, steeringAngle: 0,
      wheelSpin: [0, 0, 0, 0], speedKmh: 0, rpm: carDef.idleRpm || 900, gear: 0,
      slipAngleF: 0, slipAngleR: 0, gLat: 0, gLong: 0,
    };
    this.scene.add(this.menuCar);
    syncCarMesh(this.menuCar, this.menuCarState, 0);
    this._setHeadlights(this.menuCar, true);
    this.entries = [];
    this.director = null;
  }

  _startPose() {
    const t = this.track;
    if (t) {
      if (t.startPose && isFinite(t.startPose.x)) {
        return { x: t.startPose.x, z: t.startPose.z, heading: t.startPose.heading || 0 };
      }
      if (typeof t.gridSlots === 'function') {
        const slots = t.gridSlots(1);
        if (slots && slots[0]) return slots[0];
      }
      if (Array.isArray(t.racingLine) && t.racingLine.length > 1) {
        const a = t.racingLine[0];
        const b = t.racingLine[1];
        return { x: a.x, z: a.z, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) };
      }
    }
    return { x: 0, z: 0, heading: 0 };
  }

  _setHeadlights(mesh, on) {
    // carMesh owns lens emissive + spot toggling; prefer its API.
    if (mesh && mesh.userData && typeof mesh.userData.setHeadlights === 'function') {
      try { mesh.userData.setHeadlights(!!on); return; } catch (e) { /* fall through */ }
    }
    const lights = mesh && mesh.userData && mesh.userData.headlights;
    if (!Array.isArray(lights)) return;
    for (const l of lights) {
      if (!l) continue;
      l.visible = !!on;
      if ('intensity' in l) {
        if (l.userData.baseIntensity === undefined && l.intensity > 0) l.userData.baseIntensity = l.intensity;
        l.intensity = on ? (l.userData.baseIntensity || 60) : 0;
      }
    }
  }

  // ------------------------------------------------------------ navigation

  toMenu() {
    this._raceToken++;
    this._stopRaceAudio();
    this._unmountHud();
    this._unmountOverlay('_photoHandle');
    this._unmountOverlay('_replayHandle');
    this._hidePause();
    this._closeSetupOverlay();
    this.photoActive = false;
    this.director = null;
    this.entries = [];
    this.config = null;
    try {
      this._buildMenuScene();
    } catch (e) {
      console.warn('[web-ac] menu backdrop failed', e);
      this._buildFallbackScene();
    }
    this._setState('menu');
    this._mountScreen('menu', menuUI);
    if (this.audio.ready) this._startMusic('menu');
    this._emit('menu', this);
  }

  quitToMenu() { this.toMenu(); }
  backToMenu() { this.toMenu(); }

  showSelect(mode) {
    const aliases = { 'quick-race': 'race', quickRace: 'race', 'time-trial': 'timetrial', timeTrial: 'timetrial', hotlap: 'timetrial', qualifying: 'quali', 'race-weekend': 'quali', weekend: 'quali' };
    this._selectMode = aliases[mode] || (['practice', 'timetrial', 'race', 'quali'].includes(mode) ? mode : undefined);
    if (this.isRacing || this.state === 'paused') this._stopRaceAudio();
    this._unmountHud();
    this._hidePause();
    if (!this.menuCar) {
      try { this._buildMenuScene(); } catch (e) { this._buildFallbackScene(); }
    }
    this._setState('select');
    this._mountScreen('select', selectUI, { mode: this._selectMode });
    this._emit('select', this);
  }

  openSelect(mode) { this.showSelect(mode); }
  toSelect(mode) { this.showSelect(mode); }

  showSettings() {
    this.settingsReturn = this.state === 'settings' ? this.settingsReturn : this.state;
    this._hidePause();
    this._setState('settings');
    this._mountScreen('settings', settingsUI);
    this._emit('settings', this);
  }

  openSettings() { this.showSettings(); }

  closeSettings() {
    this.applySettings(); // persist whatever the screen mutated
    const back = this.settingsReturn || 'menu';
    if (back === 'paused') {
      this._unmountScreen();
      this._setState('paused');
      this._showPause();
    } else if (back === 'select') {
      this.showSelect();
    } else if (back === 'race' || back === 'countdown') {
      this._unmountScreen();
      this._setState(back);
    } else {
      this.toMenu();
    }
  }

  back() {
    if (this._setupOpen) this.closeSetup();
    else if (this.state === 'settings') this.closeSettings();
    else if (this.state === 'select') this.toMenu();
    else if (this.state === 'replay') this.exitReplay();
    else if (this.photoActive) this.togglePhoto(false);
    else if (this.state === 'paused') this.resume();
  }

  // -------------------------------------------------------------- race setup

  _normalizeConfig(config = {}) {
    const modeAliases = { 'quick-race': 'race', quickRace: 'race', 'time-trial': 'timetrial', timeTrial: 'timetrial', hotlap: 'timetrial', qualifying: 'quali', 'race-weekend': 'quali', weekend: 'quali' };
    const rawMode = modeAliases[config.mode] || config.mode;
    const mode = ['practice', 'timetrial', 'race', 'quali'].includes(rawMode) ? rawMode : 'race';
    const carDef = CARS.find((c) => c.id === config.carId) || CARS[0];
    const trackDef = TRACKS.find((t) => t.id === config.trackId) || TRACKS[0];
    let opponents = config.opponents;
    if (opponents === undefined || opponents === null) {
      opponents = (mode === 'race' || mode === 'quali') ? 11 : 0;
    }
    opponents = clamp(Math.round(opponents) || 0, 0, 11);
    let laps = config.laps;
    if (!laps || laps < 1) laps = (mode === 'practice' || mode === 'timetrial') ? 999 : 3;
    // AC AI sliders (recon modes/multiplayer-ai.md §3): strength % (presets
    // Easy 88 / Medium 94 / Hard 98 / Alien 100), aggression % separate from
    // pace (recommended ~50), variation % spreads each driver below strength.
    // Accept percents or 0..1 fractions from any UI.
    const pct = (v, dflt, lo, hi) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return dflt;
      return clamp(n > 0 && n <= 1.5 ? n * 100 : n, lo, hi);
    };
    const aiStrength = pct(config.aiStrength ?? config.strength, 94, 70, 105);
    const aiAggression = pct(config.aiAggression ?? config.aggression, 50, 0, 100);
    const aiVariation = pct(config.aiVariation ?? config.variation, 5, 0, 15);
    const aiAggressionVariation = pct(config.aiAggressionVariation, 10, 0, 25);
    const startRule = ['locked', 'driveThrough', 'time5', 'teleport'].includes(config.startRule)
      ? config.startRule : 'driveThrough';
    const windNum = Number(config.windKmh);
    const windKmh = Number.isFinite(windNum) ? clamp(windNum, 0, 40) : 16;
    const windDirNum = Number(config.windDirDeg);
    const windDirDeg = Number.isFinite(windDirNum)
      ? ((Math.round(windDirNum / 45) * 45) % 360 + 360) % 360 : 225;
    // Exact Quick Drive conditions: without these the coarse enums below
    // collapse Heavy Fog ≡ Light Fog and 16:30 ≡ 18:00 in the race
    // (environment.set reads timeClock/weatherPreset/gripPreset/ambientC;
    // director reads penalties/qualiMinutes). Validate, never drop.
    const clockRaw = config.timeClock;
    const clockNum = typeof clockRaw === 'string' && clockRaw.includes(':')
      ? Number(clockRaw.split(':')[0]) + Number(clockRaw.split(':')[1]) / 60
      : Number(clockRaw);
    const timeClock = Number.isFinite(clockNum)
      ? Math.round(clamp(clockNum, 8, 18) * 2) / 2 : undefined;
    const weatherPreset = ['heavyFog', 'lightFog', 'clear', 'midClear',
      'lightClouds', 'midClouds', 'heavyClouds', 'rain'].includes(config.weatherPreset)
      ? config.weatherPreset : undefined;
    const gripPreset = ['dusty', 'old', 'slow', 'green', 'fast', 'optimum']
      .includes(config.gripPreset) ? config.gripPreset : 'fast';
    const ambientNum = Number(config.ambientC);
    const ambientC = Number.isFinite(ambientNum) ? clamp(ambientNum, 10, 36) : 22;
    const penalties = config.penalties === false ? 'off'
      : ['off', 'casual', 'strict'].includes(config.penalties) ? config.penalties : 'casual';
    const gridType = ['sameCar', 'sameClass'].includes(config.gridType)
      ? config.gridType : 'sameCar';
    const qualiNum = Number(config.qualiMinutes);
    const qualiMinutes = Number.isFinite(qualiNum) && qualiNum > 0
      ? clamp(Math.round(qualiNum), 1, 60) : 10;
    return {
      aiStrength, aiAggression, aiVariation, aiAggressionVariation,
      startRule, windKmh, windDirDeg,
      timeClock, weatherPreset, gripPreset, ambientC,
      penalties, gridType, qualiMinutes,
      startPos: ['last', 'random', 'pole'].includes(config.startPos)
        ? config.startPos : undefined,
      mode,
      carId: carDef.id,
      trackId: trackDef.id,
      color: config.color || (carDef.colors && carDef.colors[0]) || '#c8102e',
      opponents,
      laps: Math.round(laps),
      timeOfDay: ['dawn', 'noon', 'dusk', 'night'].includes(config.timeOfDay) ? config.timeOfDay : 'noon',
      weather: ({ cloudy: 'overcast', lightRain: 'rain', heavyRain: 'rain', storm: 'rain' })[config.weather] || (['clear', 'overcast', 'rain', 'fog'].includes(config.weather) ? config.weather : 'clear'),
      playerName: config.playerName || this.settings.playerName || 'You',
      gridPosition: config.gridPosition, // optional 0-based slot for the player
      // Round2 car setup (nested screen shape or flat physics shape) +
      // queued pit plan; carried through restart/nextSession spreads.
      setup: (config.setup && typeof config.setup === 'object') ? config.setup : undefined,
      pitPlan: (config.pitPlan && typeof config.pitPlan === 'object') ? config.pitPlan : undefined,
    };
  }

  async startRace(config = {}) {
    const token = ++this._raceToken;
    const cfg = this._normalizeConfig(config);
    this.config = cfg;
    this.hideError();
    this._setState('loading');
    this._unmountScreen();
    this._unmountHud();
    this._unmountOverlay('_photoHandle');
    this._unmountOverlay('_replayHandle');
    this._hidePause();
    this._closeSetupOverlay();
    this.photoActive = false;
    this._showLoading(cfg);
    // Setup modules are optional/lazy; load (bounded) so _buildRace can
    // apply the setup synchronously. Absent modules -> race starts stock.
    await Promise.race([
      this._loadSetupModules(),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
    // Let the loading screen paint before the synchronous scene build.
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
    if (token !== this._raceToken) { this._hideLoading(); return false; }
    try {
      this._buildRace(cfg);
      this.cameraRig?.setCarClass?.(this.player?.carDef?.class); // cockpit eye per class (rev9)
    } catch (e) {
      this._hideLoading();
      this.showError(e, 'Failed to build race');
      this._setState('menu');
      try { this._buildMenuScene(); } catch (e2) { this._buildFallbackScene(); }
      this._mountScreen('menu', menuUI);
      return false;
    }
    await this._completeLoading();
    if (token !== this._raceToken) { this._hideLoading(); return false; }
    this._hideLoading();
    this._mountHud();
    this._startRaceAudio(this.player.carDef);
    this._setState('countdown');
    this._emit('raceStart', { config: cfg });
    return true;
  }

  restartRace() {
    if (this.config) return this.startRace({ ...this.config });
    return Promise.resolve(false);
  }

  restart() { return this.restartRace(); }

  /** Quali -> race (or results -> race again) keeping car/track/weather. */
  nextSession() {
    if (!this.config) return Promise.resolve(false);
    const mode = this.config.mode === 'quali' ? 'race' : this.config.mode;
    return this.startRace({ ...this.config, mode });
  }

  _buildRace(cfg) {
    const carDef = CARS.find((c) => c.id === cfg.carId) || CARS[0];
    const trackDef = TRACKS.find((t) => t.id === cfg.trackId) || TRACKS[0];
    this.trackDef = trackDef;
    this._menuBackdrop = false;
    this._newScene(cfg.timeOfDay, cfg.weather, true);
    this.track = buildTrack(trackDef, this.scene, { quality: this._builderQuality() });
    try { this.scenery = buildScenery(trackDef, this.track, this.scene, { quality: this.settings.quality || 'high' }); }
    catch (e) { console.warn('[web-ac] scenery failed', e); this.scenery = null; }
    try {
      if (this.track && this.track.materials && this.track.materials.asphalt) {
        this.wet = new WetReflection(this.renderer, this.scene, this.track, {
          quality: this.settings.quality || 'high',
        });
      }
    } catch (e) { console.warn('[web-ac] wet reflection init failed', e); this.wet = null; }

    // Optional world subsystems.
    this._disabled.delete('skidmarks');
    this._disabled.delete('particles');
    try { this.skidmarks = new Skidmarks(this.scene, { quality: this.settings.quality || 'high' }); } catch (e) { this._disable('skidmarks', e); this.skidmarks = null; }
    try {
      this.particles = new Particles(this.scene, { quality: this.settings.quality || 'high' });
    } catch (e) { this._disable('particles', e); this.particles = null; }

    // Grid: player entry is index 0; grid slot defaults to the back of the
    // field in a race (AC quick-race style), pole when alone / in quali front.
    const total = 1 + cfg.opponents;
    let slots = [];
    try { slots = this.track.gridSlots(total) || []; } catch (e) { console.warn('[web-ac] gridSlots failed', e); }
    const start = this._startPose();
    while (slots.length < total) {
      const i = slots.length;
      const back = Math.floor(i / 2) * 8 + 6;
      const side = (i % 2 === 0 ? -1 : 1) * 3;
      const fx = Math.sin(start.heading);
      const fz = -Math.cos(start.heading);
      slots.push({
        x: start.x - fx * back + (-fz) * side,
        z: start.z - fz * back + fx * side,
        heading: start.heading,
      });
    }
    const playerSlot = cfg.gridPosition !== undefined && cfg.gridPosition !== null
      ? clamp(Math.round(cfg.gridPosition), 0, total - 1)
      : (cfg.mode === 'race' && total > 1 ? total - 1 : 0);
    const slotOrder = slots.map((_, i) => i).filter((i) => i !== playerSlot);
    slotOrder.unshift(playerSlot); // entry i -> slots[slotOrder[i]]

    const assists = {
      abs: !!(this.settings.assists && this.settings.assists.abs),
      tc: !!(this.settings.assists && this.settings.assists.tc),
      autoGear: !!(this.settings.assists && this.settings.assists.autoGear),
      stability: (this.settings.assists && typeof this.settings.assists.stability === 'number')
        ? this.settings.assists.stability : 0,
    };
    // Environment owns the exact decision (clock sun elevation + preset
    // rain/fog murk, set in _newScene above); coarse cfg is only a fallback
    // if environment construction failed. Fixes e.g. clear 18:00 (low sun)
    // and heavy-fog presets leaving lamps off.
    const headlightsOn = this.environment && typeof this.environment.headlightsNeeded === 'boolean'
      ? this.environment.headlightsNeeded
      : (cfg.timeOfDay === 'night' || cfg.timeOfDay === 'dusk' || cfg.weather === 'rain' || cfg.weather === 'fog');
    const racingLine = Array.isArray(this.track.racingLine) ? this.track.racingLine : [];

    this.entries = [];
    for (let i = 0; i < total; i++) {
      const isPlayer = i === 0;
      const sameClass = CARS.filter((c) => c.class === carDef.class);
      // CM Grid type: "Same car" (default) = player's model in other
      // liveries; "Same class" = random same-class models.
      const def = isPlayer || cfg.gridType === 'sameCar' ? carDef
        : sameClass[Math.floor(Math.random() * sameClass.length)] || carDef;
      const color = isPlayer
        ? cfg.color
        : (def.colors && def.colors[Math.floor(Math.random() * def.colors.length)]) || '#888888';
      const vehicle = new Vehicle(def, isPlayer ? assists : { abs: true, tc: true, autoGear: true, stability: 0.4 });
      const slot = slots[slotOrder[i]];
      vehicle.reset(slot.x, slot.z, slot.heading);
      // Player always gets a cockpit, even at low quality (carMesh gates
      // it off at low for AI cars; low users had NO cockpit — rev9 blocker).
      const mesh = buildCarMesh(def, color, { quality: this._builderQuality(), cockpit: isPlayer });
      this.scene.add(mesh);
      syncCarMesh(mesh, vehicle.state, 0);
      this._setHeadlights(mesh, headlightsOn);
      // AC variation: strength − U(0, variation), floored at Sean's harder
      // 88% grid minimum (81c66f3) so the field stays near-limit even when
      // the setup slider is low; raising strength still raises the field.
      const skill = isPlayer ? 1
        : clamp((cfg.aiStrength - Math.random() * cfg.aiVariation) / 100, 0.88, 1.05);
      let ai = null;
      if (!isPlayer) {
        try {
          ai = new AIController(skill, racingLine, {
            carDef: def, seed: 1000 + i * 7919,
            // CM exact: aggression ± variation per driver (20±15% in the
            // recon shot). No hidden floor — the setup slider must mean
            // what it says; pace hardness lives in skill, not aggression.
            aggression: clamp((cfg.aiAggression
              + (Math.random() * 2 - 1) * cfg.aiAggressionVariation) / 100, 0, 1),
          });
        } catch (e) { console.warn('[web-ac] AI init failed', e); }
      }
      this.entries.push({
        index: i,
        name: isPlayer ? cfg.playerName : AI_NAMES[(i - 1) % AI_NAMES.length],
        isPlayer,
        carId: def.id,
        carDef: def,
        baseCarDef: def, // un-setup'd def; setup params anchor against it
        color,
        skill,
        vehicle,
        mesh,
        ai,
      });
    }
    this.playerIndex = 0;
    this._aiInputs = this.entries.map(() => ({ ...NEUTRAL_INPUT }));
    this._surfaces = this.entries.map(() => ({ surface: 'asphalt', grip: 1, progress: 0, lateral: 0 }));
    this._refreshEntryCaches();
    this._hudAcc = HUD_INTERVAL;
    this._hudForce = true;
    this._pitPromptKey = '';
    this.pitState = null;
    // Apply car setup to the player at race start: explicit config.setup,
    // else the setup screen's last-applied store for this car. No setup
    // anywhere -> stock car, assists untouched.
    const startSetup = cfg.setup || this._storedSetup(cfg.carId);
    if (startSetup) {
      try { this.applySetup(startSetup, { source: 'raceStart', applyFuel: true }); }
      catch (e) { console.warn('[web-ac] setup apply at race start failed', e); }
    } else {
      this.setup = null; this.carSetup = null; this.setupParams = null;
    }
    if (cfg.pitPlan) this.pitPlan = this._normalisePitPlan(cfg.pitPlan);

    // Director.
    const directorEntries = this.entries.map((e) => ({
      index: e.index, name: e.name, isPlayer: e.isPlayer,
      carId: e.carId, carDef: e.carDef, color: e.color, skill: e.skill,
    }));
    this.director = new RaceDirector(cfg, this.track, directorEntries);
    // Pit/penalty events -> HUD prompts + service application (game owns
    // fuel/tyres/damage). Defensive: older directors have no onEvent.
    try { this.director.onEvent = (ev) => this._onDirectorEvent(ev); }
    catch (e) { /* director without event hook; prompts poll pitState */ }
    if (this.pitPlan) this.requestPitStop(this.pitPlan, { quiet: true });

    // Replay recording (internal buffer is authoritative; recorder is fed too).
    this.replayFrames = [];
    this.replay = { t: 0, duration: 0, playing: false, speed: 1 };
    this.replayRecorder = null;
    this.replayPlayer = null;
    try {
      this.replayRecorder = new ReplayRecorder();
      callFirst(this.replayRecorder, ['reset', 'clear', 'start'], []);
    } catch (e) { this._disable('replayRecorder', e); }

    // Ghost (time trial): separate recorder/player instances so playback
    // shows the stored best lap, not the lap currently being recorded.
    this.ghostMesh = null;
    this.ghostRecorder = null;
    this.ghostPlayer = null;
    this.bestLapTime = null;
    if (cfg.mode === 'timetrial') {
      this.ghostKey = `web-ac:ghost:${cfg.trackId}:${cfg.carId}`;
      try {
        this.ghostRecorder = new Ghost();
        this.ghostPlayer = new Ghost();
        this.ghostPlayer.loadBest(this.ghostKey);
        this.ghostMesh = buildCarMesh(carDef, cfg.color, { quality: this._builderQuality() });
        this.ghostMesh.traverse((o) => {
          if (o.isMesh && o.material) {
            o.material = o.material.clone();
            o.material.transparent = true;
            o.material.opacity = 0.35;
            o.material.depthWrite = false;
            o.castShadow = false;
          }
          if (o.isLight) o.visible = false;
        });
        this.ghostMesh.visible = false;
        this.scene.add(this.ghostMesh);
      } catch (e) {
        this._disable('ghost', e);
        this.ghostRecorder = null;
        this.ghostPlayer = null;
        this.ghostMesh = null;
      }
    }

    this.raceTime = 0;
    this._accumulator = 0;
    this._stepCount = 0;
    this._lastSeenLap = 1;
    this._lapStartRaceTime = 0;
    // Race: director owns the AC start-lights sequence (dark housing, 5 reds
    // at 1 s, random hold, lights out). Other modes spawn in pits in AC —
    // just a brief hold here, no lights.
    this.countdownT = cfg.mode === 'race' && this.director
      ? this.director.countdownRemainingSec : 0.6;
    this._lastLitShown = 0;
    try { setStartLights(this.track, 0); } catch (e) { /* noop */ }
    this.message = '';
    this.messageT = 0;
    this._frameErrorShown = false;
    callFirst(this.cameraRig, ['setMode'], [this.cameraMode]);
    // Snap the camera behind the player for the countdown.
    const ps = this.playerState;
    if (ps) callFirst(this.cameraRig, ['update'], [1 / 60, ps, this.track]);
    this.applyQuality(); // restore race pixel ratio / live shadow updates
  }

  _refreshEntryCaches() {
    this._states = this.entries.map((e) => e.vehicle.state);
    this._vehicles = this.entries.map((e) => e.vehicle);
    this._hudPositions = this.entries.map((e) => ({
      x: 0, z: 0, isPlayer: e.isPlayer, heading: 0, name: e.name,
    }));
    this._replayPool = this.entries.map(() => ({
      x: 0, z: 0, heading: 0, vx: 0, vz: 0, speedKmh: 0, rpm: 0, gear: 0,
      steeringAngle: 0, slipAngleF: 0, slipAngleR: 0, wheelSpin: [0, 0, 0, 0],
      gLat: 0, gLong: 0,
    }));
  }

  _showLoading(cfg) {
    this._hideLoading();
    const el = document.createElement('div');
    el.className = 'web-ac-loading';
    // Vanilla AC loading (recon/ui/loading-pause-results-deep.md \u00a71.1):
    // sparse corner text on a darkened backdrop \u2014 NO panel/card/tips/cancel.
    // Car name top-left large+light, spec line under it, track name + white
    // outline (red start dot), bottom-left "Car (car #n/total)" status,
    // hairline progress along the very bottom. Backdrop is an original
    // procedural gradient + faint circuit outline (no ripped photo).
    const track = TRACKS.find((t) => t.id === cfg.trackId);
    const car = CARS.find((c) => c.id === cfg.carId);
    const carName = car ? `${car.brand || ''} ${car.name || ''}`.trim() : 'Loading';
    const spec = car ? [
      Array.isArray(car.gears) ? `${car.gears.length} gears` : null,
      car.powerHp ? `${car.powerHp} bhp` : null,
      car.torqueNm ? `${car.torqueNm} Nm` : null,
      car.massKg ? `${car.massKg} kg` : null,
    ].filter(Boolean).join('  \u00b7  ') : '';
    const total = 1 + (cfg.opponents || 0);
    // Outline SVG from the shipped spline control points (same geometry the
    // world builds), normalised into a 170x120 box, start dot on point 0.
    let outline = '';
    const pts = track && Array.isArray(track.controlPoints) ? track.controlPoints : [];
    if (pts.length > 2) {
      const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minZ = Math.min(...zs), maxZ = Math.max(...zs);
      const sc = Math.min(158 / Math.max(1, maxX - minX), 108 / Math.max(1, maxZ - minZ));
      const ox = (170 - (maxX - minX) * sc) / 2, oz = (120 - (maxZ - minZ) * sc) / 2;
      const xy = pts.map((q) => [ox + (q[0] - minX) * sc, oz + (q[1] - minZ) * sc]);
      const d = xy.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ') + ' Z';
      outline = `<svg width="170" height="120" viewBox="0 0 170 120" aria-hidden="true">`
        + `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>`
        + `<circle cx="${xy[0][0].toFixed(1)}" cy="${xy[0][1].toFixed(1)}" r="3.5" fill="#e10600"/></svg>`;
    }
    el.style.cssText =
      'position:absolute;inset:0;color:#fff;z-index:40;pointer-events:auto;overflow:hidden;' +
      'background:radial-gradient(120% 90% at 72% 38%,#23272e 0%,#121418 46%,#070809 100%);' +
      'font-family:Inter,Roboto,system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;';
    el.innerHTML =
      '<style>@keyframes web-ac-load{from{width:2%}to{width:86%}}</style>' +
      '<div style="position:absolute;left:3%;top:6%;max-width:62vw;text-shadow:0 1px 8px rgba(0,0,0,.8)">' +
      `<div style="font-size:clamp(26px,3.4vw,44px);font-weight:300;line-height:1.12">${escHtml(carName)}</div>` +
      (spec ? `<div style="margin-top:8px;font-size:15px;color:#9a9a9a">${escHtml(spec)}</div>` : '') +
      '<div style="display:flex;align-items:center;gap:16px;margin-top:18px">' +
      `<div style="font-size:clamp(19px,2.2vw,28px);font-weight:400">${escHtml((track && track.name) || '')}</div>` +
      `<div style="width:clamp(76px,9vw,150px);line-height:0">${outline.replace('<svg ', '<svg style="width:100%;height:auto" ')}</div></div></div>` +
      `<div data-load-status style="position:absolute;left:2%;bottom:4.5%;font-size:14px;color:#e8e8e8">` +
      `${escHtml(carName)} (car #1/${total})</div>` +
      '<div data-load-pct style="position:absolute;right:2%;bottom:4.5%;font-size:14px;color:#e8e8e8"></div>' +
      '<div style="position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.15)">' +
      '<div data-load-bar style="height:100%;width:2%;background:#e10600;animation:web-ac-load 2.6s ease-out forwards"></div></div>';
    this._overlayRoot.appendChild(el);
    this._loadingEl = el;
  }

  // AC shows LOADING COMPLETE at the end of the status line before cutting
  // to the grid/pits; hold it briefly so it is actually readable.
  async _completeLoading() {
    const el = this._loadingEl;
    if (!el) return;
    const status = el.querySelector('[data-load-status]');
    const pct = el.querySelector('[data-load-pct]');
    const bar = el.querySelector('[data-load-bar]');
    if (status) status.textContent = 'LOADING COMPLETE';
    if (pct) pct.textContent = '100%';
    if (bar) { bar.style.animation = 'none'; bar.style.width = '100%'; }
    await new Promise((r) => setTimeout(r, 350));
  }

  _hideLoading() {
    if (this._loadingEl) { this._loadingEl.remove(); this._loadingEl = null; }
  }

  // ------------------------------------------------------------ pause/photo

  pause() {
    if (!this.isRacing || this.photoActive) return; // photo mount pauses via state, not menu
    this._pausedRendered = false;
    this.pausedFrom = this.state;
    this._setState('paused');
    this._showPause();
    callFirst(this.audio.engine, ['update'], [this.playerState ? this.playerState.rpm : 900, 0, 0]);
    this._emit('pause', this);
  }

  resume() {
    if (this.state !== 'paused') return;
    this._hidePause();
    this._accumulator = 0;
    this._setState(this.pausedFrom || 'race');
    this._emit('resume', this);
  }

  togglePause() {
    if (this.state === 'paused') this.resume();
    else this.pause();
  }

  _showPause() {
    this._hidePause();
    // Vanilla-AC pause inventory lives in results.js (Resume / Back to
    // pits / Restart Session / Replay / Exit); it unmounts itself before
    // calling back into the game, and _hidePause() below is idempotent.
    if (typeof resultsUI.mountPause === 'function') {
      const root = document.createElement('div');
      root.className = 'web-ac-pause-root';
      root.style.cssText = 'position:absolute;inset:0;pointer-events:auto;z-index:30;';
      this._overlayRoot.appendChild(root);
      try {
        const handle = resultsUI.mountPause(root, this) || {};
        this._pauseHandle = { unmount: handle.unmount, root };
        this._injectPauseSetupButton(root);
        return;
      } catch (e) {
        console.warn('[web-ac] mountPause failed; using fallback pause menu', e);
        root.remove();
        this._pauseHandle = null;
      }
    }
    this._showPauseFallback();
  }

  // Round2: Car Setup entry in the pause/pit menu. results.js owns the
  // pause list; until it grows a Setup row itself, clone a sibling button
  // (same classes = same theme) after "Back to pits". No-op if a setup
  // button already exists, so a future results.js row wins cleanly.
  _injectPauseSetupButton(root) {
    try {
      const actions = root.querySelector('.ac-pause-actions') || root;
      const buttons = [...actions.querySelectorAll('button')];
      if (!buttons.length) return;
      if (buttons.some((b) => /setup/i.test(b.textContent || ''))) return;
      const ref = buttons.find((b) => /back to pits/i.test(b.textContent || ''))
        || buttons[0];
      const btn = ref.cloneNode(false);
      btn.textContent = 'Car Setup';
      btn.removeAttribute('disabled');
      btn.dataset.act = 'setup';
      btn.addEventListener('click', () => { this._sfx('click'); this.showSetup(); });
      ref.after(btn);
    } catch (e) { console.warn('[web-ac] pause setup button failed', e); }
  }

  _showPauseFallback() {
    const el = document.createElement('div');
    el.className = 'web-ac-pause';
    el.style.cssText =
      'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;' +
      'background:rgba(6,8,12,.55);z-index:30;pointer-events:auto;font:15px system-ui,sans-serif;';
    // Fallback must be the same bare vanilla list as results.mountPause:
    // Resume / Back to pits / Restart Session / Replay / Exit, square
    // corners, near-black panel, red hover — no Settings/Photo entries.
    el.innerHTML =
      '<div style="background:rgba(22,21,27,.94);border:1px solid #2e2e34;width:min(340px,94vw);padding:14px 0;color:#fff">' +
      ['resume:Resume', 'pits:Back to pits', 'setup:Car Setup', 'restart:Restart Session', 'replay:Replay', 'exit:Exit']
        .map((str) => {
          const [act, label] = str.split(':');
          return `<button data-act="${act}" style="display:block;width:100%;padding:12px 22px;` +
            `background:transparent;color:#fff;border:0;border-top:1px solid #26262c;cursor:pointer;text-align:left;font:inherit" ` +
            `onmouseover="this.style.background='#e10600'" onmouseout="this.style.background='transparent'">${label}</button>`;
        }).join('') +
      '</div>';
    el.addEventListener('click', (e) => {
      const act = e.target && e.target.dataset && e.target.dataset.act;
      if (!act) return;
      this._sfx('click');
      if (act === 'resume') this.resume();
      else if (act === 'pits') this.backToPits();
      else if (act === 'setup') this.showSetup();
      else if (act === 'restart') this.restartRace();
      else if (act === 'replay') this.startReplay();
      else if (act === 'exit') this.toMenu();
    });
    this._overlayRoot.appendChild(el);
    this._pauseEl = el;
  }

  _hidePause() {
    if (this._pauseHandle) {
      try { if (this._pauseHandle.unmount) this._pauseHandle.unmount(); } catch (e) { console.warn(e); }
      if (this._pauseHandle.root) this._pauseHandle.root.remove();
      this._pauseHandle = null;
    }
    if (this._pauseEl) { this._pauseEl.remove(); this._pauseEl = null; }
  }

  /** AC "Back to pits": teleport player to the pit box and resume. */
  backToPits() {
    const p = this.player;
    if (!p || !this.track) {
      if (this.state === 'paused' && !this._pauseHandle && !this._pauseEl) this._showPause();
      return false;
    }
    const pose = (this.track.pitBox && isFinite(this.track.pitBox.x))
      ? this.track.pitBox
      : this._startPose();
    p.vehicle.reset(pose.x, pose.z, pose.heading || 0);
    this._refreshEntryCaches(); // in case reset ever swaps the state object
    syncCarMesh(p.mesh, p.vehicle.state, 0);
    callFirst(this.director, ['onBackToPits', 'onPitStop', 'resetEntry'], [this.playerIndex]);
    this._hidePause();
    this._accumulator = 0;
    if (this.state === 'paused') this._setState(this.pausedFrom || 'race');
    const ps = this.playerState;
    if (ps) callFirst(this.cameraRig, ['update'], [1 / 60, ps, this.track]);
    this._setMessage('Back to pits', 1.5);
    this._sfx('reset');
    this._emit('backToPits', { pose });
    return true;
  }

  toPits() { return this.backToPits(); }
  returnToPits() { return this.backToPits(); }

  togglePhoto(force) {
    const want = force !== undefined ? !!force : !this.photoActive;
    if (want === this.photoActive) return;
    if (want) {
      if (!this.isRacing && this.state !== 'paused' && this.state !== 'replay') return;
      this.photoReturnState = this.state === 'paused' ? (this.pausedFrom || 'race') : this.state;
      this.photoActive = true;
      this._hidePause();
      // Photo UI drives game.camera directly; expose scene/renderer on game.
      this._mountOverlay('photo', photoUI, '_photoHandle');
      this._emit('photoMode', { on: true });
    } else {
      this.photoActive = false;
      this._hidePause();
      this._unmountOverlay('_photoHandle');
      this._accumulator = 0;
      if (this.state === 'paused') this._setState(this.photoReturnState || 'race');
      this._emit('photoMode', { on: false });
    }
  }

  // --------------------------------------------------------------- results

  finishSession() {
    if (this.state === 'results') return;
    if (!this.director && !this.entries.length) { this.toMenu(); return; }
    this._hidePause();
    this._unmountHud();
    this._stopRaceAudio();
    this._setState('results');
    this._resultsSynced = false;
    this.applyQuality(); // static backdrop: freeze shadow pass, cap nothing else
    this._mountScreen('results', resultsUI, this._resultsData());
    if (this.audio.ready) this._startMusic('results');
    this._sfx('finish');
    this._emit('results', { standings: this._standings(), config: this.config });
  }

  showResults() { this.finishSession(); }

  _standings() {
    const d = this.director;
    if (d) {
      try {
        const s = typeof d.standings === 'function' ? d.standings() : d.standings;
        if (Array.isArray(s) && s.length) return s;
      } catch (e) { console.warn('[web-ac] director.standings failed', e); }
    }
    return this.entries.map((e, i) => ({
      index: e.index, position: i + 1, name: e.name, isPlayer: e.isPlayer,
      carId: e.carId, lap: 1, finished: false,
    }));
  }

  _resultsData() {
    const standings = this._standings();
    const me = standings.find((r) => r.isPlayer) || standings[this.playerIndex] || {};
    return {
      standings, mode: this.config ? this.config.mode : 'race', config: this.config,
      playerPosition: me.position || null, bestLapMs: me.bestLapMs ?? this.bestLapTime ?? null,
    };
  }

  previewCar(carId, color) {
    const def = CARS.find((c) => c.id === carId);
    if (!def || !this.menuCar) return;
    try {
      const old = this.menuCar;
      this.menuCar = buildCarMesh(def, color || (def.colors && def.colors[0]), { quality: this._builderQuality('medium') });
      this.scene.add(this.menuCar);
      if (old.parent) old.parent.remove(old);
      this._disposeObject(old); // was leaking GPU resources per preview
      if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
      if (this.menuCarState) syncCarMesh(this.menuCar, this.menuCarState, 0);
      this._setHeadlights(this.menuCar, true);
    } catch (e) { console.warn('[web-ac] previewCar failed', e); }
  }

  previewTrack(trackId) { this._previewTrackId = trackId; }
  openPhoto() { this.togglePhoto(true); }
  exitPhoto() { this.togglePhoto(false); }
  renderOnce() { try { this.renderer.render(this.scene, this.camera); } catch (e) { /* noop */ } }

  _lapInfo() {
    const totalLaps = this.config ? this.config.laps : 0;
    if (this.director && typeof this.director.lapInfo === 'function') {
      try {
        const info = this.director.lapInfo(this.playerIndex);
        if (info && typeof info === 'object') return {
          totalLaps, ...info,
          lastLapTime: info.lastLapMs ?? null, bestLapTime: info.bestLapMs ?? null,
          currentLapTime: info.currentLapMs ?? null, delta: info.deltaMs ?? null,
        };
      } catch (e) { console.warn('[web-ac] director.lapInfo failed', e); }
    }
    return {
      lap: 1, totalLaps,
      currentLapTime: this.raceTime, lastLapTime: null, bestLapTime: this.bestLapTime,
      delta: null, position: 1, finished: false,
    };
  }

  // ---------------------------------------------------------------- replay

  startReplay() {
    if (!this.replayFrames.length || !this.entries.length) {
      // Pause menu unmounts itself before calling us; restore it.
      if (this.state === 'paused') this._showPause();
      return false;
    }
    this._hidePause();
    this._unmountScreen();
    this._unmountHud();
    this.replay.t = 0;
    this.replay.duration = this.replayFrames[this.replayFrames.length - 1].t;
    this.replay.playing = true;
    this.replay.speed = 1;
    try {
      this.replayPlayer = new ReplayPlayer(this.replayRecorder || this.replayFrames);
      callFirst(this.replayPlayer, ['play', 'start', 'reset'], []);
    } catch (e) { this._disable('replayPlayer', e); this.replayPlayer = null; }
    if (this.ghostMesh) this.ghostMesh.visible = false;
    this._mountOverlay('replay', replayUI, '_replayHandle');
    this._ensureAudio();
    const p = this.player;
    if (p && this.audio.engine) callFirst(this.audio.engine, ['start'], [p.carDef]);
    this._setState('replay');
    this.applyQuality(); // results froze the shadow pass; replay moves again
    this._replayUiAcc = 1;
    this._emit('replayStart', { duration: this.replay.duration });
    return true;
  }

  exitReplay() {
    if (this.state !== 'replay') return;
    this._unmountOverlay('_replayHandle');
    callFirst(this.replayPlayer, ['stop', 'pause'], []);
    callFirst(this.audio.engine, ['stop'], []);
    this._setState('results');
    this._mountScreen('results', resultsUI, this._resultsData());
    this._emit('replayEnd', this);
  }

  toggleReplayPlay() { this.replay.playing = !this.replay.playing; return this.replay.playing; }
  pauseReplay() { this.replay.playing = false; }
  playReplay() { this.replay.playing = true; }
  seekReplay(t) {
    this.replay.t = clamp(t || 0, 0, this.replay.duration || 0);
    callFirst(this.replayPlayer, ['seek'], [this.replay.t]);
  }
  setReplaySpeed(s) { this.replay.speed = clamp(s || 1, 0.1, 4); }

  _replayStatesAt(t) {
    const frames = this.replayFrames;
    if (!frames.length) return null;
    if (t <= frames[0].t) return frames[0].states;
    const last = frames[frames.length - 1];
    if (t >= last.t) return last.states;
    // Binary search for the bracketing pair.
    let lo = 0;
    let hi = frames.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].t <= t) lo = mid; else hi = mid;
    }
    const a = frames[lo];
    const b = frames[hi];
    const f = (t - a.t) / Math.max(1e-6, b.t - a.t);
    // Pooled output: was a map+spread+wheelSpin.map allocation per frame.
    const pool = this._replayPool;
    for (let i = 0; i < a.states.length; i++) {
      const sa = a.states[i];
      const sb = b.states[i] || sa;
      const out = pool[i] || (pool[i] = { wheelSpin: [0, 0, 0, 0] });
      const ws = out.wheelSpin || [0, 0, 0, 0];
      Object.assign(out, sa);
      out.wheelSpin = ws; // never alias the recorded frame's array
      out.x = sa.x + (sb.x - sa.x) * f;
      out.z = sa.z + (sb.z - sa.z) * f;
      out.heading = angleLerp(sa.heading, sb.heading, f);
      out.steeringAngle = sa.steeringAngle + (sb.steeringAngle - sa.steeringAngle) * f;
      out.speedKmh = sa.speedKmh + (sb.speedKmh - sa.speedKmh) * f;
      out.rpm = sa.rpm + (sb.rpm - sa.rpm) * f;
      for (let k = 0; k < 4; k++) {
        const w = sa.wheelSpin[k] || 0;
        ws[k] = w + ((sb.wheelSpin[k] || w) - w) * f;
      }
    }
    pool.length = a.states.length;
    return pool;
  }

  // ---------------------------------------------------------------- camera

  setCamera(mode) {
    if (!CAMERA_MODES.includes(mode)) return this.cameraMode;
    this.cameraMode = mode;
    callFirst(this.cameraRig, ['setMode'], [mode]);
    this._emit('cameraChange', { mode });
    return mode;
  }

  cycleCamera() {
    const i = CAMERA_MODES.indexOf(this.cameraMode);
    return this.setCamera(CAMERA_MODES[(i + 1) % CAMERA_MODES.length]);
  }

  // ------------------------------------------------------------ car actions

  resetCar() {
    const p = this.player;
    if (!p || !this.track) return;
    const s = p.vehicle.state;
    let pose = null;
    const line = this.track.racingLine;
    if (Array.isArray(line) && line.length > 2) {
      let best = Infinity;
      let bi = 0;
      for (let i = 0; i < line.length; i++) {
        const dx = line[i].x - s.x;
        const dz = line[i].z - s.z;
        const d = dx * dx + dz * dz;
        if (d < best) { best = d; bi = i; }
      }
      const a = line[(bi - 1 + line.length) % line.length];
      const b = line[(bi + 1) % line.length];
      pose = { x: line[bi].x, z: line[bi].z, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) };
    } else {
      pose = this._startPose();
    }
    p.vehicle.reset(pose.x, pose.z, pose.heading);
    syncCarMesh(p.mesh, p.vehicle.state, 0);
    this._setMessage('Back on track', 1.5);
    this._sfx('reset');
    this._emit('carReset', { pose });
  }

  _setMessage(text, seconds = 2.5) {
    this.message = text;
    this.messageT = seconds;
    this._hudForce = true;
  }

  // ---------------------------------------------------------------- actions

  _actionPressed(name) {
    let pressed = !!this._pendingActions[name];
    this._pendingActions[name] = false;
    if (this.input && typeof this.input.consume === 'function') {
      try { if (this.input.consume(name)) pressed = true; } catch (e) { /* optional */ }
    }
    if (!pressed) return false;
    // Debounce toggles so keyboard + gamepad paths cannot double-fire.
    const now = performance.now();
    if (now - (this._actionAt[name] || 0) < 220) return false;
    this._actionAt[name] = now;
    return true;
  }

  _handleActions() {
    if (this._actionPressed('mute')) {
      this.audio.muted = !this.audio.muted;
      this._applyVolumes();
      this._setMessage(this.audio.muted ? 'Muted' : 'Sound on', 1.2);
    }
    if (this.photoActive) {
      if (this._actionPressed('photo') || this._actionPressed('pause')) this.togglePhoto(false);
      return;
    }
    if (this._actionPressed('pause')) {
      if (this.isRacing) this.pause();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'select' || this.state === 'settings' || this.state === 'replay') this.back();
      return;
    }
    if (this._actionPressed('photo')) {
      if (this.isRacing || this.state === 'paused' || this.state === 'replay') this.togglePhoto(true);
      return;
    }
    if (this.isRacing || this.state === 'replay') {
      if (this._actionPressed('camera')) this.cycleCamera();
      if (this._actionPressed('headlights')) {
        const p = this.player;
        if (p) {
          const lights = p.mesh.userData && p.mesh.userData.headlights;
          const on = !(lights && lights[0] && lights[0].visible);
          for (const e of this.entries) this._setHeadlights(e.mesh, on);
        }
      }
    }
    if (this.state === 'race' && this._actionPressed('reset')) this.resetCar();
  }

  // ------------------------------------------------------------------ frame

  _frame(dt) {
    this._handleActions();
    if (this.messageT > 0) {
      this.messageT -= dt;
      if (this.messageT <= 0) this.message = '';
    }

    switch (this.state) {
      case 'menu':
      case 'select':
      case 'settings':
        this._updateMenuBackdrop(dt);
        break;
      case 'countdown':
      case 'race':
        if (!this.photoActive) this._updateRace(dt);
        break;
      case 'paused':
        break; // frozen frame; pause overlay is DOM
      case 'results':
        this._updateResultsBackdrop(dt);
        break;
      case 'replay':
        if (!this.photoActive) this._updateReplay(dt);
        break;
      default:
        break;
    }

    // Paused: render one frozen frame, then idle (overlay is DOM). Photo
    // mode still renders every frame because its camera moves.
    if (this.state === 'paused' && !this.photoActive && this._pausedRendered) return;
    if (this.environment && !this._disabled.has('environment')) {
      try { this.environment.update(dt, this._focus); }
      catch (e) { this._disable('environment', e); }
    }
    if (this.wet) {
      try {
        const weather = this.environment && this.environment.weather;
        const wetness = weather === 'rain' ? 0.88 : weather === 'overcast' ? 0.25
          : weather === 'fog' ? 0.14 : 0;
        this.wet.update(this.camera, wetness);
      } catch (e) { this._disable('wet', e); this.wet = null; }
    }
    const menuish = this.state === 'menu' || this.state === 'select'
      || this.state === 'settings' || this.state === 'results';
    if (this.post && this.post.enabled && !menuish) {
      try {
        this.post.render(this.scene, this.camera, { dt, environment: this.environment });
      } catch (e) {
        this._disable('postfx', e);
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    if (this.state === 'paused') this._pausedRendered = true;
  }

  _updateMenuBackdrop(dt) {
    if (!this.menuCar || !this.menuCarState) return;
    const s = this.menuCarState;
    s.steeringAngle = Math.sin(performance.now() / 2400) * 0.18;
    syncCarMesh(this.menuCar, s, dt);
    this.menuAngle += dt * 0.14;
    const r = 9.5;
    this.camera.position.set(
      s.x + Math.sin(this.menuAngle) * r,
      2.6 + Math.sin(this.menuAngle * 0.7) * 0.5,
      s.z + Math.cos(this.menuAngle) * r,
    );
    this.camera.lookAt(s.x, 0.7, s.z);
    this._focus.set(s.x, 0, s.z);
    if (this.audio.ready && this.audio.ambient && !this._disabled.has('ambient')) {
      try { this.audio.ambient.update(MENU_AMBIENT_STATE, 'clear'); } catch (e) { this._disable('ambient', e); }
    }
  }

  _updateResultsBackdrop(dt) {
    const ps = this.playerState;
    if (!ps) { this._updateMenuBackdrop(dt); return; }
    this.menuAngle += dt * 0.25;
    const r = 10;
    this.camera.position.set(
      ps.x + Math.sin(this.menuAngle) * r, 3.2, ps.z + Math.cos(this.menuAngle) * r,
    );
    this.camera.lookAt(ps.x, 0.7, ps.z);
    this._focus.set(ps.x, 0, ps.z);
    if (!this._resultsSynced) {
      this._resultsSynced = true;
      for (const e of this.entries) syncCarMesh(e.mesh, e.vehicle.state, dt);
    }
  }

  // ------------------------------------------------------------------- race

  _pollInputs(dt = 1 / 60) {
    try {
      const polled = this.input.poll(dt, this.playerState ? this.playerState.speedKmh : 0);
      copyInput(this._playerInput, polled || NEUTRAL_INPUT);
    } catch (e) {
      console.warn('[web-ac] input.poll failed', e);
      copyInput(this._playerInput, NEUTRAL_INPUT);
    }
    // AI holds the grid during countdown (brake input is synthesised in
    // _physicsStep), so don't spend 11 controller updates per frame there.
    const runAi = this.state !== 'countdown';
    for (const e of this.entries) {
      const dst = this._aiInputs[e.index] || (this._aiInputs[e.index] = { ...NEUTRAL_INPUT });
      if (e.isPlayer) { copyInput(dst, this._playerInput); continue; }
      if (!runAi) continue;
      if (e.ai) {
        try {
          copyInput(dst, e.ai.update(e.vehicle.state, this._states, dt, true) || NEUTRAL_INPUT);
        } catch (err) {
          console.warn('[web-ac] AI update failed; car will coast', err);
          e.ai = null;
          copyInput(dst, NEUTRAL_INPUT);
          dst.brake = 0.4;
        }
      }
    }
  }

  _surfaceAt(x, z, out) {
    // track.sampleSurface allocates its result (track.js); copy the fields
    // we keep into the preallocated per-entry surface instead of retaining
    // a fresh object per car per substep.
    let surf = null;
    try { surf = this.track.sampleSurface(x, z); } catch (e) { /* fall through */ }
    // Vanilla AC: weather has no grip effect; environment publishes the
    // surface-grip preset x wet-extension factor. Fallback to legacy map.
    const weatherGrip = (this.environment && Number.isFinite(this.environment.gripFactor))
      ? this.environment.gripFactor
      : (WEATHER_GRIP[this.config ? this.config.weather : 'clear'] || 1);
    if (!surf) {
      out.surface = 'asphalt'; out.grip = weatherGrip;
      out.progress = 0; out.lateral = 0; out.heading = 0;
      out.curvature = 0; out.distance = 0; out.s = 0;
      return out;
    }
    out.surface = surf.surface;
    out.grip = (surf.grip !== undefined ? surf.grip : 1) * weatherGrip;
    out.progress = surf.progress;
    out.lateral = surf.lateral;
    out.heading = surf.heading;
    out.curvature = surf.curvature;
    out.distance = surf.distance;
    out.s = surf.s;
    return out;
  }

  _updateRace(dt) {
    this._pollInputs(dt);
    this._accumulator += dt;
    let steps = 0;
    while (this._accumulator >= PHYSICS_DT && steps < MAX_STEPS_PER_FRAME) {
      this._physicsStep(PHYSICS_DT, steps === 0);
      this._accumulator -= PHYSICS_DT;
      steps++;
    }
    if (steps >= MAX_STEPS_PER_FRAME) this._accumulator = 0; // drop backlog, stay real-time

    const states = this._states;
    for (const e of this.entries) syncCarMesh(e.mesh, e.vehicle.state, dt);
    this._updateGhostMesh();

    if (this.skidmarks && !this._disabled.has('skidmarks')) {
      try { this.skidmarks.update(dt, states); } catch (e) { this._disable('skidmarks', e); }
    }
    if (this.particles && !this._disabled.has('particles')) {
      try { this.particles.update(dt, states, this._surfaces, this.config.weather); }
      catch (e) { this._disable('particles', e); }
    }

    // Camera (+ look-back flip around the player).
    const ps = this.playerState;
    if (ps) {
      // Rig owns look-back (eased flip per mode); no mirror hack here or
      // the two flips cancel.
      if (this.cameraRig && typeof this.cameraRig.setLookBack === 'function') {
        this.cameraRig.setLookBack(!!this._playerInput.lookBack && this.cameraMode !== 'tv');
      }
      callFirst(this.cameraRig, ['update'], [dt, ps, this.track]);
      this._focus.set(ps.x, 0, ps.z);
    }

    this._updateRaceAudio(dt);
    this._updateHud(dt);
  }

  _physicsStep(dt, firstStep) {
    if (this.state !== 'race' && this.state !== 'countdown') return;
    const inCountdown = this.state === 'countdown';
    const states = this._states;
    // Surface (nearest-centreline lookup) at 60 Hz, physics at 120 Hz:
    // grip/progress 8 ms stale is imperceptible and halves the lookups.
    const sampleSurface = firstStep || (this._stepCount & 1) === 0;

    for (const e of this.entries) {
      const s = e.vehicle.state;
      const surface = this._surfaces[e.index];
      if (sampleSurface) this._surfaceAt(s.x, s.z, surface);
      let input = this._aiInputs[e.index] || NEUTRAL_INPUT;
      if (inCountdown) {
        // Hold the grid: brakes on, player may rev, no launch before GO.
        // Shared scratch object; vehicle.step reads it synchronously.
        copyInput(this._countdownInput, e.isPlayer ? input : NEUTRAL_INPUT);
        // Handbrake hold, NOT brake=1: holding the brake at a standstill
        // engages auto-reverse, so the old hold put every car in reverse
        // during the lights and GO launched them backwards.
        this._countdownInput.brake = 0;
        this._countdownInput.handbrake = true;
        this._countdownInput.gearUp = false;
        this._countdownInput.gearDown = false;
        input = this._countdownInput;
      } else if (!firstStep) {
        // Gear edges fire once per rendered frame, not once per substep.
        // Mutating the cached copy is safe: _pollInputs rewrites it.
        input.gearUp = false;
        input.gearDown = false;
      }
      const px = s.x, pz = s.z, ph = s.heading;
      e.vehicle.step(dt, input, surface);
      // Locked grid (AC SP START_RULE 0 behaviour): revving against the
      // handbrake creeps ~2 km/h and trips the jump-start detector, so
      // pin every car to its slot until lights-out. RPM/gear untouched.
      if (inCountdown && typeof e.vehicle.pinTo === 'function') {
        e.vehicle.pinTo(px, pz, ph);
      }
    }

    // Collisions (barriers + car-car), mutating vehicle states.
    try {
      const events = resolveCollisions(this._vehicles, this.track, dt);
      if (Array.isArray(events) && events.length) {
        const now = performance.now();
        if (now - this._collisionSfxAt > 180) {
          this._collisionSfxAt = now;
          this._sfx('collision');
        }
        this._emit('collision', events);
      }
    } catch (e) {
      if (!this._disabled.has('collision')) {
        this._disabled.add('collision');
        console.warn('[web-ac] collision resolution disabled', e);
      }
    }

    if (this.director) {
      try { this.director.update(dt, states); }
      catch (e) { console.warn('[web-ac] director.update failed', e); }
    }

    this._stepCount++;

    if (inCountdown) {
      // Single source of truth: director.startLights drives HUD housing and
      // the track gantry alike. Vanilla AC: reds out together = GO, no green.
      const isRace = this.config && this.config.mode === 'race';
      if (isRace && this.director) {
        this.countdownT = this.director.countdownRemainingSec;
        const lit = this.director.startLights.lit;
        try { setStartLights(this.track, lit); } catch (e) { /* noop */ }
        if (lit > (this._lastLitShown || 0)) this._sfx('countdown');
        this._lastLitShown = lit;
      } else {
        this.countdownT -= dt;
      }
      const directorRunning = this.director && this.director.phase === 'running';
      if ((isRace && directorRunning) || (!isRace && this.countdownT <= 0)) {
        this.countdownT = 0;
        try { setStartLights(this.track, 0); } catch (e) { /* noop */ }
        this._setState('race');
        this._sfx('go');
        this._lapStartRaceTime = this.raceTime;
        if (this.ghostRecorder) { try { this.ghostRecorder.startLap(0); } catch (e) { this._disable('ghost', e); } }
        this._emit('greenFlag', { config: this.config });
      }
      return;
    }

    this.raceTime += dt;

    // Replay recording at 10 Hz.
    if (this._stepCount % 12 === 0) {
      const snapshots = states.map(snapshotState);
      this.replayFrames.push({ t: this.raceTime, states: snapshots });
      if (this.replayFrames.length > 18000) this.replayFrames.splice(0, this.replayFrames.length - 18000);
      if (this.replayRecorder && !this._disabled.has('replayRecorder')) {
        try {
          if (typeof this.replayRecorder.record === 'function') this.replayRecorder.record(this.raceTime, snapshots);
          else if (typeof this.replayRecorder.push === 'function') this.replayRecorder.push(this.raceTime, snapshots);
          else if (typeof this.replayRecorder.addFrame === 'function') this.replayRecorder.addFrame(this.raceTime, snapshots);
        } catch (e) { this._disable('replayRecorder', e); }
      }
    }

    // Ghost recording at 20 Hz (time trial).
    if (this.ghostRecorder && this.playerState && this._stepCount % 6 === 0 && !this._disabled.has('ghost')) {
      try { this.ghostRecorder.record(snapshotState(this.playerState), (this.raceTime - this._lapStartRaceTime) * 1000); }
      catch (e) { this._disable('ghost', e); }
    }

    if ((this._stepCount % 3) === 0) this._checkLapAndFinish();
  }

  _checkLapAndFinish() {
    const info = this._lapInfo();
    const lap = info.lap || 1;
    if (lap !== this._lastSeenLap) {
      const completedLap = this._lastSeenLap;
      this._lastSeenLap = lap;
      this._lapStartRaceTime = this.raceTime;
      const last = typeof info.lastLapTime === 'number' ? info.lastLapTime : null;
      this._emit('lap', { lap: completedLap, lapTime: last, info });
      this._sfx('lap');
      if (this.config && lap === this.config.laps && this.config.laps < 999) {
        this._setMessage('Final lap', 2.5);
      } else if (last) {
        this._setMessage(`Lap ${lap}`, 1.6);
      }
      // Ghost: persist a new best lap, then start recording the next one.
      if (this.ghostRecorder && last && last > 0) {
        try { this.ghostRecorder.finishLap(last); } catch (e) { /* noop */ }
        if (this.bestLapTime === null || last < this.bestLapTime) {
          this.bestLapTime = last;
          try {
            this.ghostRecorder.saveBest(this.ghostKey);
            if (this.ghostPlayer) this.ghostPlayer.loadBest(this.ghostKey);
            this._setMessage('New best lap — ghost updated', 2.5);
          } catch (e) { this._disable('ghost', e); }
        }
      }
      if (this.ghostRecorder) { try { this.ghostRecorder.startLap(0); } catch (e) { this._disable('ghost', e); } }
    }
    if (typeof info.bestLapTime === 'number' && info.bestLapTime > 0) {
      if (this.bestLapTime === null || info.bestLapTime < this.bestLapTime) this.bestLapTime = info.bestLapTime;
    }
    if (info.wrongWay) this._setMessage('Wrong way!', 0.6);
    if (info.penalty) this._setMessage(String(info.penalty), 2.5);

    const directorFinished = this.director && this.director.phase === 'finished';
    if (directorFinished || info.finished) {
      this._setMessage('Finished', 2);
      this.finishSession();
    }
  }

  _updateGhostMesh() {
    if (!this.ghostMesh || !this.ghostPlayer || this._disabled.has('ghost')) return;
    if (this.state !== 'race') { this.ghostMesh.visible = false; return; }
    let ghostState = null;
    try { ghostState = this.ghostPlayer.playback((this.raceTime - this._lapStartRaceTime) * 1000); }
    catch (e) { this._disable('ghost', e); return; }
    if (ghostState && isFinite(ghostState.x)) {
      this.ghostMesh.visible = true;
      const gs = this._ghostStateObj;
      const gws = gs.wheelSpin;
      Object.assign(gs, ghostState);
      gs.wheelSpin = gws;
      gws[0] = gws[1] = gws[2] = gws[3] = 0;
      if (!ghostState.steeringAngle) gs.steeringAngle = 0;
      syncCarMesh(this.ghostMesh, gs, 1 / 60);
    } else {
      this.ghostMesh.visible = false;
    }
  }

  _updateRaceAudio(dt) {
    const a = this.audio;
    if (!a.ready) return;
    const ps = this.playerState;
    if (!ps) return;
    if (a.engine) {
      callFirst(a.engine, ['update'], [ps.rpm || 900, this._playerInput.throttle || 0, Math.abs(ps.gLong || 0)]);
    }
    if (a.sfx) {
      callFirst(a.sfx, ['update'], [ps, this._surfaces[this.playerIndex], dt]);
    }
    if (a.ambient && !this._disabled.has('ambient')) {
      try { a.ambient.update(ps, this.config ? this.config.weather : 'clear'); }
      catch (e) { this._disable('ambient', e); }
    }
  }

  _hudData() {
    // Reused container + positions pool; only lapInfo/standings allocate
    // (director getters), and _updateHud throttles how often we ask.
    if (!this._hudDataCache) this._hudDataCache = {};
    const d = this._hudDataCache;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      const pos = this._hudPositions[i]
        || (this._hudPositions[i] = { x: 0, z: 0, isPlayer: e.isPlayer, heading: 0, name: e.name });
      pos.x = e.vehicle.state.x;
      pos.z = e.vehicle.state.z;
      pos.heading = e.vehicle.state.heading;
      pos.isPlayer = e.isPlayer;
      pos.name = e.name;
    }
    d.state = this.playerState || {};
    d.phase = this.state;
    d.gameState = this.state;
    d.carDef = this.player ? this.player.carDef : null;
    d.input = this._playerInput || null;
    d.lapInfo = this._lapInfo();
    d.standings = this._standings();
    d.playerIndex = this.playerIndex;
    d.positions = this._hudPositions;
    d.countdown = this.state === 'countdown' && this.config && this.config.mode === 'race'
      ? Math.max(0, Math.ceil(this.countdownT)) : 0;
    d.startLights = this.director ? this.director.startLights : null;
    d.message = this.message;
    d.mode = this.config ? this.config.mode : 'race';
    d.totalLaps = this.config ? this.config.laps : 0;
    d.settings = this.settings;
    d.config = this.config;
    d.playerState = this.playerState;
    d.surface = this._surfaces[this.playerIndex] || null;
    d.time = this.raceTime;
    d.cameraMode = this.cameraMode;
    d.track = this.track;
    d.trackDef = this.trackDef;
    return d;
  }

  _updateHud(dt = HUD_INTERVAL) {
    if (!this._hudHandle || typeof this._hudHandle.update !== 'function') return;
    this._hudAcc += dt;
    const countdownShown = this.state === 'countdown'
      ? Math.ceil(this.countdownT) * 10 + (this.director ? this.director.startLights.lit : 0) : 0;
    if (countdownShown !== this._lastCountdownShown) {
      this._lastCountdownShown = countdownShown;
      this._hudForce = true;
    }
    // 30 Hz is plenty for DOM/canvas HUD; messages and countdown force a
    // refresh so nothing time-critical waits for the next slot.
    if (!this._hudForce && this._hudAcc < HUD_INTERVAL) return;
    this._hudAcc = 0;
    this._hudForce = false;
    try { this._hudHandle.update(this._hudData()); }
    catch (e) {
      console.warn('[web-ac] HUD update failed; disabling HUD', e);
      this._unmountHud();
    }
  }

  // ----------------------------------------------------------------- replay

  _updateReplay(dt) {
    if (this.replay.playing) {
      this.replay.t += dt * this.replay.speed;
      if (this.replay.t >= this.replay.duration) {
        this.replay.t = this.replay.duration;
        this.replay.playing = false;
      }
    }
    callFirst(this.replayPlayer, ['update'], [dt]); // player applies speed itself; game t is authoritative
    const states = this._replayStatesAt(this.replay.t);
    if (states) {
      this.entries.forEach((e, i) => {
        if (states[i]) syncCarMesh(e.mesh, states[i], dt);
      });
      const ps = states[this.playerIndex];
      if (ps) {
        callFirst(this.cameraRig, ['update'], [dt, ps, this.track]);
        this._focus.set(ps.x, 0, ps.z);
        if (this.audio.ready && this.audio.engine) {
          callFirst(this.audio.engine, ['update'], [ps.rpm || 900, 0.5, 0]);
        }
      }
      if (this.skidmarks && !this._disabled.has('skidmarks')) {
        try { this.skidmarks.update(dt, states); } catch (e) { this._disable('skidmarks', e); }
      }
    }
    this._replayUiAcc += dt;
    if (this._replayHandle && typeof this._replayHandle.update === 'function'
      && this._replayUiAcc >= 1 / 20) {
      this._replayUiAcc = 0;
      try {
        if (!this._replayUiData) this._replayUiData = {};
        const d = this._replayUiData;
        d.t = this.replay.t;
        d.duration = this.replay.duration;
        d.playing = this.replay.playing;
        d.speed = this.replay.speed;
        d.progress = this.replay.duration > 0 ? this.replay.t / this.replay.duration : 0;
        d.state = this.state;
        d.config = this.config;
        d.settings = this.settings;
        this._replayHandle.update(d);
      } catch (e) {
        console.warn('[web-ac] replay UI update failed', e);
        this._unmountOverlay('_replayHandle');
      }
    }
  }
}

export default Game;
