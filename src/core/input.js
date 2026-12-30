// src/core/input.js — keyboard + gamepad + touch input (CONTRACT.md, team B1).
//
// poll() returns the shared per-frame shape:
//   { throttle, brake, steer /* -1..1, + = right */, clutch,
//     handbrake:bool, gearUp:bool, gearDown:bool, lookBack:bool }
// gearUp/gearDown in poll() are one-frame edge booleans; the same edges are
// also queued for consume(name), which additionally serves the UI actions
// pause / camera / reset / photo / lookBack / handbrakeToggle.
//
// Touch: HUD buttons write into input.touchState (plain object, booleans or
// 0..1 numbers; touchState.steer is an optional analogue -1..1 slider) or
// call input.setTouch(name, value).
//
// Optional speed sensitivity: call input.setSpeed(kmh) (or poll(dt, kmh))
// and digital steering lock/attack shrink while centring quickens at speed;
// analogue stick/touch steering is scaled only mildly. Without it, speed is
// treated as 0 and steering is full-lock. NOTE: the caller must feed speed —
// poll() alone cannot know it.
//
// Feel notes: left+right held together is last-press-wins (SOCD) so a
// countersteer tap overrides without releasing the first key; digital pedals
// ramp with soft throttle tip-in / firm brake bite, while analogue triggers
// and touch pedals track almost directly.
//
// Defensive throughout: no window/navigator/gamepad API (Node tests), missing
// or partial settings, and live re-binding (settings.bindings is re-read on
// every event/poll, so the settings screen can mutate it in place).

export const DEFAULT_BINDINGS = Object.freeze({
  throttle: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  handbrake: 'Space',
  gearUp: 'KeyE',
  gearDown: 'KeyQ',
  clutch: 'ShiftLeft',
  lookBack: 'KeyB',
  pause: 'Escape',
  camera: 'KeyC',
  reset: 'KeyR',
  photo: 'F8',
});

// Arrow keys always work as a fallback, whatever the bindings say.
const ARROW_FALLBACK = Object.freeze({
  throttle: 'ArrowUp',
  brake: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
});

// Actions whose press is an edge (queued for consume()).
const EDGE_ACTIONS = ['gearUp', 'gearDown', 'pause', 'camera', 'reset', 'photo', 'lookBack'];
// Held actions read from the key set each poll.
const HELD_ACTIONS = ['throttle', 'brake', 'left', 'right', 'handbrake', 'clutch', 'lookBack'];

// TTLs must survive very low fps (headless/weak GPU): edges clear every poll,
// so a long TTL only risks a stale press after a multi-second stall, while a
// short one silently eats gear shifts below ~3 fps (round2 full-race proof).
const EDGE_QUEUE_TTL_MS = 5000; // stale presses (tab hidden, menu) expire
const FRAME_EDGE_TTL_MS = 5000;
const EDGE_QUEUE_MAX = 4;
const EDGE_DEDUP_MS = 40; // same action from 2 devices at once = one press

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 1);
// Booleans or numbers from touchState -> 0..1.
const as01 = (v) => (v === true ? 1 : v === false || v == null ? 0 : clamp01(Number(v)));
const nowMs = () =>
  typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

function moveTowards(current, target, maxDelta) {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return current;
}

function smoothstep(lo, hi, v) {
  const t = clamp01((v - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}

// Explicit unbind (false / 'none' / 'unbound') disables an action entirely,
// including the arrow-key fallback. Missing/empty means "use the default".
function isUnbound(binding) {
  return binding === false || binding === 'none' || binding === 'unbound';
}

// Generic modifier / legacy names from a hand-edited settings blob.
const BINDING_ALIASES = {
  Shift: ['ShiftLeft', 'ShiftRight'],
  Control: ['ControlLeft', 'ControlRight'],
  Ctrl: ['ControlLeft', 'ControlRight'],
  Alt: ['AltLeft', 'AltRight'],
  Meta: ['MetaLeft', 'MetaRight'],
  Spacebar: ['Space'],
  Esc: ['Escape'],
  Return: ['Enter'],
};

// A binding is a KeyboardEvent.code string; tolerate arrays of codes and
// single-character key names ('w') from a hand-edited settings blob.
function bindingMatches(binding, code, key) {
  if (!binding || isUnbound(binding)) return false;
  if (Array.isArray(binding)) return binding.some((b) => bindingMatches(b, code, key));
  if (typeof binding !== 'string') return false;
  if (binding === code) return true;
  const alias = BINDING_ALIASES[binding];
  if (alias && code && alias.includes(code)) return true;
  return binding.length === 1 && key != null && binding.toLowerCase() === String(key).toLowerCase();
}

const lerp = (a, b, t) => a + (b - a) * t;

function isTypingTarget(target) {
  if (!target || typeof target !== 'object') return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
}

export class Input {
  constructor(settings = {}) {
    this.settings = settings && typeof settings === 'object' ? settings : {};

    // HUD touch buttons write here directly (bool or 0..1), or via setTouch().
    this.touchState = {
      throttle: 0,
      brake: 0,
      left: 0,
      right: 0,
      steer: 0, // optional analogue slider, -1..1 (+ = right)
      clutch: 0,
      handbrake: false,
      gearUp: false,
      gearDown: false,
      lookBack: false,
      // pause/camera are stored only, never queued: touchControls routes
      // those directly to the game, so queueing them would double-toggle.
      pause: false,
      camera: false,
      reset: false,
      photo: false,
    };

    this.speedKmh = 0; // optional, via setSpeed()/poll(dt, kmh)
    this._speedTargetKmh = 0;
    this._speedInit = false; // first setSpeed snaps; later changes smooth
    this.lastInputType = 'keyboard'; // 'keyboard' | 'gamepad' | 'touch'

    this._keys = new Set(); // KeyboardEvent.code values currently held
    this._keyChars = new Map(); // code -> e.key, so 'w'-style bindings hold
    this._edges = new Map(); // action -> [timestamps] for consume()
    this._frameEdges = new Map(); // action -> timestamp, reflected in next poll()
    this._prevTouch = {
      gearUp: false, gearDown: false, handbrake: false, lookBack: false,
      reset: false, photo: false, left: false, right: false, active: false,
    };
    this._prevPadButtons = [];
    this._prevPadLookBack = false;
    this._padIndex = null; // last connected pad (preference)
    this._activePadIndex = null; // pad actually being read
    // Last-press-wins steering (SOCD): press sequence per direction/source.
    this._steerSeq = 0;
    this._kbSteerOrder = { left: 0, right: 0 };
    this._touchSteerOrder = { left: 0, right: 0 };
    // Which source last drove each pedal, so release ramps match the source
    // even after the key/trigger is let go.
    this._pedalSource = { throttle: 'digital', brake: 'digital', clutch: 'digital' };

    // Smoothed analogue state.
    this._steer = 0;
    this._steerWasAnalogue = false;
    this._throttle = 0;
    this._brake = 0;
    this._clutch = 0;
    this._lastPollMs = null;

    this._disposed = false;
    this._onKeyDown = (e) => this._keyDown(e);
    this._onKeyUp = (e) => this._keyUp(e);
    this._onBlur = () => this._clearHeld();
    this._onVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) this._clearHeld();
    };
    this._onPadConnected = (e) => {
      if (e && e.gamepad) this._padIndex = e.gamepad.index;
    };
    this._onPadDisconnected = (e) => {
      if (e && e.gamepad && e.gamepad.index === this._padIndex) this._padIndex = null;
      if (e && e.gamepad && e.gamepad.index === this._activePadIndex) {
        this._activePadIndex = null;
        this._prevPadButtons = [];
        this._prevPadLookBack = false;
      }
    };

    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
      window.addEventListener('gamepadconnected', this._onPadConnected);
      window.addEventListener('gamepaddisconnected', this._onPadDisconnected);
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', this._onVisibility);
      }
    }
  }

  // ---- configuration -----------------------------------------------------

  setSettings(settings) {
    this.settings = settings && typeof settings === 'object' ? settings : {};
  }

  setSpeed(kmh) {
    this._speedTargetKmh = Number.isFinite(kmh) ? Math.abs(kmh) : 0;
    if (!this._speedInit) {
      this._speedInit = true;
      this.speedKmh = this._speedTargetKmh;
    }
  }

  _bindings() {
    const b = this.settings && this.settings.bindings;
    return b && typeof b === 'object' ? b : {};
  }

  _bindingFor(action) {
    const b = this._bindings()[action];
    return b == null || b === '' ? DEFAULT_BINDINGS[action] : b;
  }

  _option(name, fallback) {
    return this._optionAny([name], fallback);
  }

  // settings.input.<name> wins over settings.<name>; first finite alias wins.
  _optionAny(names, fallback) {
    const s = this.settings || {};
    const nested = s.input && typeof s.input === 'object' ? s.input : {};
    for (const name of names) {
      if (Number.isFinite(nested[name])) return nested[name];
      if (Number.isFinite(s[name])) return s[name];
    }
    return fallback;
  }

  // ---- touch -------------------------------------------------------------

  setTouch(name, value) {
    if (!Object.prototype.hasOwnProperty.call(this.touchState, name)) return;
    if (name === 'steer') {
      this.touchState.steer = clamp(Number.isFinite(Number(value)) ? Number(value) : 0, -1, 1);
    } else if (typeof this.touchState[name] === 'boolean') {
      this.touchState[name] = !!value;
    } else {
      this.touchState[name] = as01(value);
    }
    if ((name === 'left' || name === 'right') && as01(value) > 0) {
      this._touchSteerOrder[name] = ++this._steerSeq;
    }
    if (value) this.lastInputType = 'touch';
  }

  // ---- edge queue --------------------------------------------------------

  _pushEdge(action, source) {
    const t = nowMs();
    let q = this._edges.get(action);
    if (!q) {
      q = [];
      this._edges.set(action, q);
    }
    // Same press arriving from two devices (key + pad + touch) is one press.
    if (q.length && t - q[q.length - 1] < EDGE_DEDUP_MS) return;
    q.push(t);
    if (q.length > EDGE_QUEUE_MAX) q.splice(0, q.length - EDGE_QUEUE_MAX);
    this._frameEdges.set(action, t);
    // Handbrake press is also available as a toggle edge.
    if (action === 'handbrake') this._pushEdgeAlias('handbrakeToggle', t);
    // Tactile confirmation for pad shifts/handbrake (scaled by rumble opt).
    if (source === 'gamepad') {
      if (action === 'gearUp' || action === 'gearDown') this.vibrate(0.22, 55);
      else if (action === 'handbrake') this.vibrate(0.35, 70);
    }
  }

  _pushEdgeAlias(action, t) {
    let q = this._edges.get(action);
    if (!q) {
      q = [];
      this._edges.set(action, q);
    }
    q.push(t);
    if (q.length > EDGE_QUEUE_MAX) q.splice(0, q.length - EDGE_QUEUE_MAX);
  }

  /**
   * Consume one queued edge press. Supports: gearUp, gearDown, pause,
   * camera, reset, photo, lookBack, handbrakeToggle (alias: handbrake).
   * Returns true exactly once per press; stale presses expire.
   */
  consume(name) {
    const action = this._normaliseAction(name);
    if (!action) return false;
    const q = this._edges.get(action);
    if (!q || q.length === 0) return false;
    const t = nowMs();
    while (q.length && t - q[0] > EDGE_QUEUE_TTL_MS) q.shift();
    if (q.length === 0) return false;
    q.shift();
    return true;
  }

  peek(name) {
    const action = this._normaliseAction(name);
    if (!action) return false;
    const q = this._edges.get(action);
    if (!q) return false;
    const t = nowMs();
    while (q.length && t - q[0] > EDGE_QUEUE_TTL_MS) q.shift();
    return q.length > 0;
  }

  clearEdges() {
    this._edges.clear();
    this._frameEdges.clear();
  }

  _normaliseAction(name) {
    if (typeof name !== 'string') return null;
    const aliases = {
      gearup: 'gearUp',
      geardown: 'gearDown',
      pause: 'pause',
      camera: 'camera',
      reset: 'reset',
      photo: 'photo',
      lookback: 'lookBack',
      handbraketoggle: 'handbrakeToggle',
      handbrake: 'handbrakeToggle',
    };
    return aliases[name.toLowerCase().replace(/[^a-z]/g, '')] || null;
  }

  // ---- keyboard ----------------------------------------------------------

  _actionHeldByKeys(action) {
    const binding = this._bindingFor(action);
    if (isUnbound(binding)) return false;
    const arrow = ARROW_FALLBACK[action];
    for (const code of this._keys) {
      // Pass the stored e.key so single-char bindings ('w') register held,
      // not just on the initial keydown edge.
      if (code === arrow || bindingMatches(binding, code, this._keyChars.get(code))) return true;
    }
    return false;
  }

  _actionsForEvent(e) {
    const matched = [];
    const all = [...HELD_ACTIONS, ...EDGE_ACTIONS];
    for (const action of all) {
      if (matched.includes(action)) continue;
      const binding = this._bindingFor(action);
      if (isUnbound(binding)) continue;
      if (e.code && e.code === ARROW_FALLBACK[action]) matched.push(action);
      else if (bindingMatches(binding, e.code, e.key)) matched.push(action);
    }
    return matched;
  }

  _keyDown(e) {
    if (!e || e.defaultPrevented || isTypingTarget(e.target)) return;
    // Cmd-combos are OS/browser shortcuts, never driving inputs. (Ctrl/Alt
    // stay live: they are plausible clutch bindings, and gear keys must
    // still register while such a clutch is held.)
    if (e.metaKey && e.code && !e.code.startsWith('Meta')) return;
    const actions = this._actionsForEvent(e);
    const isGameKey =
      actions.length > 0 || e.code === 'Space' || (e.code && e.code.startsWith('Arrow'));
    if (isGameKey && e.preventDefault) e.preventDefault(); // stop page scroll etc.
    if (!e.code) return;
    this.lastInputType = 'keyboard';
    if (e.repeat || this._keys.has(e.code)) return;

    // Edge only on the transition from not-held to held for that action, so
    // pressing a second bound key while the first is down doesn't re-fire.
    const wasHeld = {};
    for (const a of actions) wasHeld[a] = this._actionHeldByKeys(a);
    this._keys.add(e.code);
    if (e.key != null) this._keyChars.set(e.code, e.key);
    for (const a of actions) {
      if (a === 'left' || a === 'right') this._kbSteerOrder[a] = ++this._steerSeq;
      if (wasHeld[a]) continue;
      if (EDGE_ACTIONS.includes(a) || a === 'handbrake') this._pushEdge(a, 'keyboard');
    }
  }

  _keyUp(e) {
    if (!e || !e.code) return;
    if (!isTypingTarget(e.target)) {
      const actions = this._actionsForEvent(e);
      if ((actions.length > 0 || e.code === 'Space' || e.code.startsWith('Arrow')) && e.preventDefault) {
        e.preventDefault();
      }
    }
    this._keys.delete(e.code);
    this._keyChars.delete(e.code);
  }

  _clearHeld() {
    this._keys.clear();
    this._keyChars.clear();
    this._prevPadButtons = [];
    this._prevPadLookBack = false;
    this._kbSteerOrder = { left: 0, right: 0 };
    this._touchSteerOrder = { left: 0, right: 0 };
    for (const k of Object.keys(this.touchState)) {
      this.touchState[k] = typeof this.touchState[k] === 'boolean' ? false : 0;
    }
    for (const k of Object.keys(this._prevTouch)) this._prevTouch[k] = false;
    // Queued presses must not fire when focus returns seconds later.
    this.clearEdges();
  }

  // ---- gamepad -----------------------------------------------------------

  _padActivity(pad) {
    let score = 0;
    for (const b of pad.buttons || []) if (b && (b.pressed || b.value > 0.1)) score++;
    for (const a of pad.axes || []) if (Number.isFinite(a) && Math.abs(a) > 0.25) score++;
    return score;
  }

  _gamepad() {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
      const pads = navigator.getGamepads();
      if (!pads) return null;
      // Prefer the last-connected pad, but an idle preferred pad must not
      // shadow a second pad the driver is actually using.
      let preferred = null;
      let active = null;
      let activeScore = 0;
      let fallback = null;
      for (const pad of pads) {
        if (!pad || !pad.connected) continue;
        if (pad.index === this._padIndex) preferred = pad;
        if (!fallback || (fallback.mapping !== 'standard' && pad.mapping === 'standard')) {
          fallback = pad;
        }
        const score = this._padActivity(pad);
        if (score > activeScore) {
          activeScore = score;
          active = pad;
        }
      }
      if (preferred && this._padActivity(preferred) > 0) return preferred;
      return active || preferred || fallback;
    } catch {
      return null;
    }
  }

  get gamepadConnected() {
    return !!this._gamepad();
  }

  _rumbleScale() {
    const s = this.settings || {};
    if (s.rumbleEnabled === false || (s.input && s.input.rumbleEnabled === false)) return 0;
    return clamp01(this._optionAny(['rumble', 'rumbleIntensity'], 1));
  }

  /**
   * Rumble helper; silently no-ops without actuator support. Returns bool.
   * vibrate(intensity, ms) or vibrate({strong, weak, duration, delay}).
   * Scaled by settings(.input).rumble (0..1, default 1).
   */
  vibrate(intensity = 0.5, ms = 120) {
    const pad = this._gamepad();
    if (!pad) return false;
    const scale = this._rumbleScale();
    if (scale <= 0) return false;
    let strong;
    let weak;
    let duration;
    let delay = 0;
    if (intensity && typeof intensity === 'object') {
      const strongRaw = clamp01(intensity.strong != null ? intensity.strong : intensity.intensity);
      strong = strongRaw * scale;
      weak = clamp01(intensity.weak != null ? intensity.weak : strongRaw * 0.6) * scale;
      duration = clamp(Number.isFinite(intensity.duration) ? intensity.duration : 120, 0, 5000);
      delay = clamp(Number.isFinite(intensity.delay) ? intensity.delay : 0, 0, 1000);
    } else {
      strong = clamp01(intensity) * scale;
      weak = strong * 0.6;
      duration = clamp(Number.isFinite(ms) ? ms : 120, 0, 5000);
    }
    if (duration <= 0 || (strong <= 0 && weak <= 0)) return false;
    try {
      const actuator = pad.vibrationActuator;
      if (actuator && actuator.playEffect) {
        const p = actuator.playEffect('dual-rumble', {
          startDelay: delay,
          duration,
          strongMagnitude: strong,
          weakMagnitude: weak,
        });
        if (p && p.catch) p.catch(() => {});
        return true;
      }
      const haptics = pad.hapticActuators;
      if (haptics && haptics[0] && haptics[0].pulse) {
        const p = haptics[0].pulse(Math.max(strong, weak), duration);
        if (p && p.catch) p.catch(() => {});
        return true;
      }
    } catch {
      /* defensive: rumble is best-effort */
    }
    return false;
  }

  /** Stop any running rumble effect. Returns bool. */
  stopVibrate() {
    const pad = this._gamepad();
    try {
      const actuator = pad && pad.vibrationActuator;
      if (actuator && actuator.reset) {
        const p = actuator.reset();
        if (p && p.catch) p.catch(() => {});
        return true;
      }
    } catch {
      /* best-effort */
    }
    return false;
  }

  // Standard mapping: axes[0,1] left stick, axes[2,3] right stick;
  // buttons 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start,
  // 11 R3, 12-15 D-pad up/down/left/right.
  _readGamepad() {
    const out = {
      steer: 0, dpadSteer: 0, throttle: 0, brake: 0, clutch: 0,
      handbrake: false, lookBack: false, active: false,
    };
    const pad = this._gamepad();
    if (!pad) {
      this._prevPadButtons = [];
      this._prevPadLookBack = false;
      this._activePadIndex = null;
      return out;
    }
    // Switching pads (or first sight of one): seed edge state from the
    // buttons already held so connecting mid-press fires no phantom shift.
    const padChanged = pad.index !== this._activePadIndex;
    this._activePadIndex = pad.index;
    const axes = pad.axes || [];
    const buttons = pad.buttons || [];
    const btn = (i) => buttons[i] || { pressed: false, value: 0 };
    const pressed = (i) => !!btn(i).pressed;
    const value = (i) => clamp01(btn(i).value != null ? btn(i).value : btn(i).pressed ? 1 : 0);

    // Left stick steer: deadzone with rescale (no jump at the edge), then
    // cubic expo blend for centre precision at full lock.
    const deadzone = clamp(this._optionAny(['gamepadDeadzone', 'deadzone'], 0.12), 0, 0.5);
    const expo = clamp01(this._optionAny(['steerExpo', 'expo'], 0.6));
    const sensitivity = clamp(this._optionAny(['steerSensitivity', 'sensitivity'], 1), 0.2, 2);
    let sx = Number.isFinite(axes[0]) ? clamp(axes[0], -1, 1) : 0;
    if (Math.abs(sx) <= deadzone) sx = 0;
    else sx = (Math.sign(sx) * (Math.abs(sx) - deadzone)) / (1 - deadzone);
    out.steer = clamp(((1 - expo) * sx + expo * sx * sx * sx) * sensitivity, -1, 1);
    // D-pad left/right is digital steering: poll() ramps it and applies
    // speed-sensitive lock, unlike the analogue stick path.
    out.dpadSteer = (pressed(15) ? 1 : 0) - (pressed(14) ? 1 : 0);

    // Triggers: rest-position deadzone + early saturation so a trigger
    // that tops out at 0.95 still reaches full throttle/brake.
    const trigDz = clamp(this._optionAny(['triggerDeadzone'], 0.05), 0, 0.4);
    const trigSat = clamp(this._optionAny(['triggerSaturation'], 0.98), trigDz + 0.1, 1);
    const trigger = (i) => {
      const v = value(i);
      return v <= trigDz ? 0 : clamp01((v - trigDz) / (trigSat - trigDz));
    };
    out.throttle = trigger(7); // RT analogue
    out.brake = trigger(6); // LT analogue
    out.clutch = pressed(0) ? 1 : 0; // A
    out.handbrake = pressed(1); // B
    // Right stick pulled down / R3 click = look back.
    out.lookBack = (Number.isFinite(axes[3]) && axes[3] > 0.6) || pressed(11);

    // Edge buttons (transition vs previous poll).
    const edgeMap = [
      [5, 'gearUp'], // RB
      [4, 'gearDown'], // LB
      [12, 'gearUp'], // D-pad up
      [13, 'gearDown'], // D-pad down
      [9, 'pause'], // Start
      [3, 'camera'], // Y
      [2, 'reset'], // X
      [8, 'photo'], // Back / Select
    ];
    if (!padChanged) {
      for (const [i, action] of edgeMap) {
        if (pressed(i) && !this._prevPadButtons[i]) this._pushEdge(action, 'gamepad');
      }
      if (out.handbrake && !this._prevPadButtons[1]) this._pushEdge('handbrake', 'gamepad');
      if (out.lookBack && !this._prevPadLookBack) this._pushEdge('lookBack', 'gamepad');
    }
    this._prevPadLookBack = out.lookBack;
    this._prevPadButtons = buttons.map((b) => !!(b && b.pressed));

    out.active =
      Math.abs(out.steer) > 0.01 || out.dpadSteer !== 0 ||
      out.throttle > 0.01 || out.brake > 0.01 ||
      out.handbrake || out.clutch > 0;
    if (out.active) this.lastInputType = 'gamepad';
    return out;
  }

  // ---- poll --------------------------------------------------------------

  /**
   * Merge keyboard + gamepad + touch into the shared input shape.
   * @param {number} [dt] seconds since last poll (measured if omitted)
   * @param {number} [speedKmh] optional, for speed-sensitive steering
   */
  poll(dt, speedKmh) {
    if (Number.isFinite(speedKmh)) this.setSpeed(speedKmh);
    const t = nowMs();
    // Explicit dt (including 0, e.g. paused) is honoured; omitted = measured.
    let step = Number.isFinite(dt) && dt >= 0 ? dt : null;
    if (step == null) {
      step = this._lastPollMs == null ? 1 / 60 : (t - this._lastPollMs) / 1000;
    }
    this._lastPollMs = t;
    step = clamp(step, 0, 0.2); // tab-switch / hitch guard (matches game MAX_FRAME_DT)

    // Smooth speed so a reset/teleport doesn't snap the steering lock.
    // Rates are far above physical accel/braking, so real driving is 1:1.
    this.speedKmh = moveTowards(
      this.speedKmh, this._speedTargetKmh,
      (this._speedTargetKmh > this.speedKmh ? 500 : 700) * step,
    );

    const pad = this._readGamepad();
    const touch = this.touchState;

    // Touch edges (HUD may write touchState directly, bypassing setTouch).
    // pause/camera deliberately excluded — see touchState note.
    for (const a of ['gearUp', 'gearDown', 'handbrake', 'lookBack', 'reset', 'photo']) {
      const held = !!touch[a];
      if (held && !this._prevTouch[a]) this._pushEdge(a, 'touch');
      this._prevTouch[a] = held;
    }
    // Direct touchState steer writes: record press order for last-win.
    for (const a of ['left', 'right']) {
      const held = as01(touch[a]) > 0;
      if (held && !this._prevTouch[a]) this._touchSteerOrder[a] = ++this._steerSeq;
      this._prevTouch[a] = held;
    }
    const touchActive =
      as01(touch.throttle) > 0.01 || as01(touch.brake) > 0.01 ||
      as01(touch.left) > 0.01 || as01(touch.right) > 0.01 ||
      Math.abs(Number(touch.steer) || 0) > 0.01 ||
      !!touch.handbrake || !!touch.gearUp || !!touch.gearDown;
    if (touchActive && !this._prevTouch.active) this.lastInputType = 'touch';
    this._prevTouch.active = touchActive;

    // --- steering ---
    // Last-press-wins when both directions are held (SOCD): a countersteer
    // tap overrides immediately; releasing it hands back to the held key.
    const socd = (leftVal, rightVal, order) => {
      if (leftVal > 0 && rightVal > 0) {
        if (order.left === order.right) return 0;
        return order.left > order.right ? -leftVal : rightVal;
      }
      return rightVal - leftVal;
    };
    const kbSteer = socd(
      this._actionHeldByKeys('left') ? 1 : 0,
      this._actionHeldByKeys('right') ? 1 : 0,
      this._kbSteerOrder,
    );
    const touchBtnSteer = socd(as01(touch.left), as01(touch.right), this._touchSteerOrder);
    // Digital sources: strongest wins; ties/conflicts prefer touch > D-pad
    // > keyboard (the device in the driver's hands right now).
    let digitalSteer = kbSteer;
    if (Math.abs(pad.dpadSteer) >= Math.abs(digitalSteer)) digitalSteer = pad.dpadSteer;
    if (Math.abs(touchBtnSteer) >= Math.abs(digitalSteer)) digitalSteer = touchBtnSteer;
    digitalSteer = clamp(digitalSteer, -1, 1);

    // Speed sensitivity: digital lock shrinks to 55% by ~240 km/h (hairpin
    // speeds keep near-full lock); analogue steering is scaled only mildly.
    const speedT = smoothstep(50, 240, this.speedKmh);
    const digitalTarget = digitalSteer * (1 - 0.45 * speedT);

    const touchAnalogue = clamp(Number(touch.steer) || 0, -1, 1);
    const analogueRaw =
      Math.abs(touchAnalogue) >= Math.abs(pad.steer) ? touchAnalogue : pad.steer;
    const analogueTarget = analogueRaw * (1 - 0.15 * speedT);

    let steerTarget;
    let steerAnalogue = false;
    if (
      digitalTarget !== 0 && analogueTarget !== 0 &&
      Math.sign(digitalTarget) !== Math.sign(analogueTarget)
    ) {
      // Explicit digital countersteer beats a held stick/slider.
      steerTarget = digitalTarget;
    } else if (Math.abs(analogueTarget) >= Math.abs(digitalTarget) && analogueTarget !== 0) {
      steerTarget = analogueTarget;
      steerAnalogue = true;
    } else {
      steerTarget = digitalTarget;
      // Stick/slider just released to centre: keep the fast analogue
      // centring for this settle instead of dropping to digital rates.
      if (steerTarget === 0 && this._steerWasAnalogue) steerAnalogue = true;
    }
    this._steerWasAnalogue = steerAnalogue && analogueTarget !== 0;

    const steerRateScale = clamp(this._optionAny(['steerRate'], 1), 0.5, 1.8);
    if (steerAnalogue) {
      // Track the stick/slider closely, just de-jittered; snap to centre
      // on release (the stick spring already did most of the work).
      const rate = (steerTarget === 0 ? 22 : 18) * steerRateScale;
      this._steer = moveTowards(this._steer, steerTarget, rate * step);
    } else {
      const movingOut =
        Math.sign(steerTarget) === Math.sign(this._steer) &&
        Math.abs(steerTarget) > Math.abs(this._steer);
      const reversing =
        steerTarget !== 0 && this._steer !== 0 && Math.sign(steerTarget) !== Math.sign(this._steer);
      // Attack slower at speed (stability), return-to-centre faster at speed.
      const attackRate = lerp(3.8, 2.6, speedT);
      const centreRate = lerp(5.0, 8.0, speedT);
      const rate =
        (movingOut ? attackRate : reversing ? attackRate + centreRate : centreRate) *
        steerRateScale;
      this._steer = moveTowards(this._steer, steerTarget, rate * step);
    }
    if (steerTarget === 0 && Math.abs(this._steer) < 0.001) this._steer = 0;

    // --- pedals: max of sources; ramp shape depends on the source ---
    // Analogue triggers/touch pedals track almost directly (the driver's
    // finger is the ramp). Digital keys get shaped ramps: soft throttle
    // tip-in that builds, firm initial brake bite, slow clutch release
    // for launch modulation. Throttle+brake together stay live
    // (left-foot braking) — neither cancels the other.
    const pedalRateScale = clamp(this._optionAny(['pedalRate'], 1), 0.5, 2);
    const rampPedal = (name, current, digitalHeld, analogueVal, shape) => {
      const target = Math.max(digitalHeld ? 1 : 0, analogueVal);
      if (target > 0) {
        this._pedalSource[name] =
          digitalHeld && analogueVal < 1 ? 'digital' : 'analogue';
      }
      let rate;
      if (this._pedalSource[name] === 'analogue') {
        rate = shape.analogue;
      } else if (target > current) {
        rate = lerp(shape.attack0, shape.attack1, current) * pedalRateScale;
      } else {
        rate = shape.release * pedalRateScale;
      }
      return moveTowards(current, target, rate * step);
    };
    this._throttle = rampPedal(
      'throttle', this._throttle,
      this._actionHeldByKeys('throttle'),
      Math.max(as01(touch.throttle), pad.throttle),
      { attack0: 5.0, attack1: 9.0, release: 9, analogue: 28 },
    );
    this._brake = rampPedal(
      'brake', this._brake,
      this._actionHeldByKeys('brake'),
      Math.max(as01(touch.brake), pad.brake),
      { attack0: 13, attack1: 8, release: 7.5, analogue: 28 },
    );
    this._clutch = rampPedal(
      'clutch', this._clutch,
      this._actionHeldByKeys('clutch') || pad.clutch > 0,
      as01(touch.clutch),
      { attack0: 12, attack1: 12, release: 5.5, analogue: 20 },
    );

    const handbrake =
      this._actionHeldByKeys('handbrake') || !!touch.handbrake || pad.handbrake;
    const lookBack =
      this._actionHeldByKeys('lookBack') || !!touch.lookBack || pad.lookBack;

    // One-frame gear booleans from edges gathered since the last poll.
    const frameEdge = (action) => {
      const ts = this._frameEdges.get(action);
      return ts != null && t - ts <= FRAME_EDGE_TTL_MS;
    };
    const gearUp = frameEdge('gearUp');
    const gearDown = frameEdge('gearDown');
    this._frameEdges.clear();

    return {
      throttle: clamp01(this._throttle),
      brake: clamp01(this._brake),
      steer: clamp(this._steer, -1, 1),
      clutch: clamp01(this._clutch),
      handbrake,
      gearUp,
      gearDown,
      lookBack,
    };
  }

  /** Zero all smoothed/held state (e.g. on race reset). */
  reset() {
    this._clearHeld();
    this.clearEdges();
    this._steer = 0;
    this._steerWasAnalogue = false;
    this._throttle = 0;
    this._brake = 0;
    this._clutch = 0;
    this._pedalSource = { throttle: 'digital', brake: 'digital', clutch: 'digital' };
    this.speedKmh = 0;
    this._speedTargetKmh = 0;
    this._speedInit = false;
    this._lastPollMs = null;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._onBlur);
      window.removeEventListener('gamepadconnected', this._onPadConnected);
      window.removeEventListener('gamepaddisconnected', this._onPadDisconnected);
      if (typeof document !== 'undefined' && document.removeEventListener) {
        document.removeEventListener('visibilitychange', this._onVisibility);
      }
    }
    this._clearHeld();
    this.clearEdges();
  }
}

export default Input;
