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
// 0..1 numbers) or call input.setTouch(name, value).
//
// Optional speed sensitivity: call input.setSpeed(kmh) (or poll(dt, kmh))
// and keyboard steering gets calmer / centres faster at speed. Without it,
// speed is treated as 0 and steering is full-lock.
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

const EDGE_QUEUE_TTL_MS = 1500; // stale presses (tab hidden, menu) expire
const FRAME_EDGE_TTL_MS = 1000;
const EDGE_QUEUE_MAX = 4;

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

// A binding is a KeyboardEvent.code string; tolerate arrays of codes and
// single-character key names ('w') from a hand-edited settings blob.
function bindingMatches(binding, code, key) {
  if (!binding) return false;
  if (Array.isArray(binding)) return binding.some((b) => bindingMatches(b, code, key));
  if (typeof binding !== 'string') return false;
  if (binding === code) return true;
  return binding.length === 1 && key != null && binding.toLowerCase() === String(key).toLowerCase();
}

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
      clutch: 0,
      handbrake: false,
      gearUp: false,
      gearDown: false,
      lookBack: false,
    };

    this.speedKmh = 0; // optional, via setSpeed()/poll(dt, kmh)
    this.lastInputType = 'keyboard'; // 'keyboard' | 'gamepad' | 'touch'

    this._keys = new Set(); // KeyboardEvent.code values currently held
    this._edges = new Map(); // action -> [timestamps] for consume()
    this._frameEdges = new Map(); // action -> timestamp, reflected in next poll()
    this._prevTouch = { gearUp: false, gearDown: false, handbrake: false, lookBack: false };
    this._prevPadButtons = [];
    this._padIndex = null;

    // Smoothed analogue state.
    this._steer = 0;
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
      this._prevPadButtons = [];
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
    this.speedKmh = Number.isFinite(kmh) ? Math.abs(kmh) : 0;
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
    const s = this.settings || {};
    const nested = s.input && typeof s.input === 'object' ? s.input[name] : undefined;
    const v = nested !== undefined ? nested : s[name];
    return Number.isFinite(v) ? v : fallback;
  }

  // ---- touch -------------------------------------------------------------

  setTouch(name, value) {
    if (!Object.prototype.hasOwnProperty.call(this.touchState, name)) return;
    if (name === 'handbrake' || name === 'gearUp' || name === 'gearDown' || name === 'lookBack') {
      this.touchState[name] = !!value;
    } else {
      this.touchState[name] = as01(value);
    }
    if (value) this.lastInputType = 'touch';
  }

  // ---- edge queue --------------------------------------------------------

  _pushEdge(action) {
    const t = nowMs();
    let q = this._edges.get(action);
    if (!q) {
      q = [];
      this._edges.set(action, q);
    }
    q.push(t);
    if (q.length > EDGE_QUEUE_MAX) q.splice(0, q.length - EDGE_QUEUE_MAX);
    this._frameEdges.set(action, t);
    // Handbrake press is also available as a toggle edge.
    if (action === 'handbrake') this._pushEdgeAlias('handbrakeToggle', t);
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
    return q.some((ts) => t - ts <= EDGE_QUEUE_TTL_MS);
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
    return aliases[name.toLowerCase()] || null;
  }

  // ---- keyboard ----------------------------------------------------------

  _actionHeldByKeys(action) {
    const binding = this._bindingFor(action);
    const arrow = ARROW_FALLBACK[action];
    for (const code of this._keys) {
      if (code === arrow || bindingMatches(binding, code, null)) return true;
    }
    return false;
  }

  _actionsForEvent(e) {
    const matched = [];
    const all = [...HELD_ACTIONS, ...EDGE_ACTIONS];
    for (const action of all) {
      if (matched.includes(action)) continue;
      if (e.code && e.code === ARROW_FALLBACK[action]) matched.push(action);
      else if (bindingMatches(this._bindingFor(action), e.code, e.key)) matched.push(action);
    }
    return matched;
  }

  _keyDown(e) {
    if (!e || isTypingTarget(e.target)) return;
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
    for (const a of actions) {
      if (wasHeld[a]) continue;
      if (EDGE_ACTIONS.includes(a) || a === 'handbrake') this._pushEdge(a);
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
  }

  _clearHeld() {
    this._keys.clear();
    this._prevPadButtons = [];
    for (const k of Object.keys(this.touchState)) {
      this.touchState[k] = typeof this.touchState[k] === 'boolean' ? false : 0;
    }
    this._prevTouch = { gearUp: false, gearDown: false, handbrake: false, lookBack: false };
  }

  // ---- gamepad -----------------------------------------------------------

  _gamepad() {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
      const pads = navigator.getGamepads();
      if (!pads) return null;
      if (this._padIndex != null && pads[this._padIndex] && pads[this._padIndex].connected) {
        return pads[this._padIndex];
      }
      let fallback = null;
      for (const pad of pads) {
        if (!pad || !pad.connected) continue;
        if (pad.mapping === 'standard') return pad;
        if (!fallback) fallback = pad;
      }
      return fallback;
    } catch {
      return null;
    }
  }

  get gamepadConnected() {
    return !!this._gamepad();
  }

  /** Rumble helper; silently no-ops without actuator support. Returns bool. */
  vibrate(intensity = 0.5, ms = 120) {
    const pad = this._gamepad();
    if (!pad) return false;
    const mag = clamp01(intensity);
    const duration = clamp(Number.isFinite(ms) ? ms : 120, 0, 5000);
    try {
      const actuator = pad.vibrationActuator;
      if (actuator && actuator.playEffect) {
        const p = actuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          strongMagnitude: mag,
          weakMagnitude: mag * 0.6,
        });
        if (p && p.catch) p.catch(() => {});
        return true;
      }
      const haptics = pad.hapticActuators;
      if (haptics && haptics[0] && haptics[0].pulse) {
        const p = haptics[0].pulse(mag, duration);
        if (p && p.catch) p.catch(() => {});
        return true;
      }
    } catch {
      /* defensive: rumble is best-effort */
    }
    return false;
  }

  // Standard mapping: axes[0,1] left stick, axes[2,3] right stick;
  // buttons 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start,
  // 11 R3, 12-15 D-pad up/down/left/right.
  _readGamepad() {
    const out = {
      steer: 0, throttle: 0, brake: 0, clutch: 0,
      handbrake: false, lookBack: false, active: false,
    };
    const pad = this._gamepad();
    if (!pad) {
      this._prevPadButtons = [];
      return out;
    }
    const axes = pad.axes || [];
    const buttons = pad.buttons || [];
    const btn = (i) => buttons[i] || { pressed: false, value: 0 };
    const pressed = (i) => !!btn(i).pressed;
    const value = (i) => clamp01(btn(i).value != null ? btn(i).value : btn(i).pressed ? 1 : 0);

    // Left stick steer: deadzone with rescale, then expo blend.
    const deadzone = clamp(this._option('gamepadDeadzone', 0.12), 0, 0.5);
    const expo = clamp01(this._option('steerExpo', 0.65));
    const sensitivity = clamp(this._option('steerSensitivity', 1), 0.2, 2);
    let sx = Number.isFinite(axes[0]) ? axes[0] : 0;
    if (Math.abs(sx) <= deadzone) sx = 0;
    else sx = (Math.sign(sx) * (Math.abs(sx) - deadzone)) / (1 - deadzone);
    out.steer = clamp(((1 - expo) * sx + expo * Math.sign(sx) * sx * sx) * sensitivity, -1, 1);
    // D-pad left/right as digital steer fallback.
    if (pressed(14)) out.steer = Math.min(out.steer, -1);
    if (pressed(15)) out.steer = Math.max(out.steer, 1);

    out.throttle = value(7); // RT analogue
    out.brake = value(6); // LT analogue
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
    for (const [i, action] of edgeMap) {
      if (pressed(i) && !this._prevPadButtons[i]) this._pushEdge(action);
    }
    if (out.handbrake && !this._prevPadButtons[1]) this._pushEdge('handbrake');
    if (out.lookBack && !this._prevPadLookBack) this._pushEdge('lookBack');
    this._prevPadLookBack = out.lookBack;
    this._prevPadButtons = buttons.map((b) => !!(b && b.pressed));

    out.active =
      Math.abs(out.steer) > 0.01 || out.throttle > 0.01 || out.brake > 0.01 ||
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
    let step = Number.isFinite(dt) && dt > 0 ? dt : null;
    if (step == null) {
      step = this._lastPollMs == null ? 1 / 60 : (t - this._lastPollMs) / 1000;
    }
    this._lastPollMs = t;
    step = clamp(step, 0, 0.1); // tab-switch / hitch guard

    const pad = this._readGamepad();
    const touch = this.touchState;

    // Touch edges (HUD may write touchState directly, bypassing setTouch).
    for (const a of ['gearUp', 'gearDown', 'handbrake', 'lookBack']) {
      const held = !!touch[a];
      if (held && !this._prevTouch[a]) this._pushEdge(a);
      this._prevTouch[a] = held;
    }

    // --- steering ---
    const kbSteer =
      (this._actionHeldByKeys('right') ? 1 : 0) - (this._actionHeldByKeys('left') ? 1 : 0);
    const touchSteer = clamp(as01(touch.right) - as01(touch.left), -1, 1);
    const digitalSteer = Math.abs(touchSteer) > Math.abs(kbSteer) ? touchSteer : kbSteer;

    // Speed sensitivity applies to digital (keyboard/touch) steering only;
    // an analogue stick already gives the driver fine control.
    const speedT = smoothstep(80, 260, this.speedKmh);
    const digitalTarget = digitalSteer * (1 - 0.35 * speedT);

    let steerTarget;
    let steerAnalogue = false;
    if (Math.abs(pad.steer) >= Math.abs(digitalTarget) && Math.abs(pad.steer) > 0.001) {
      steerTarget = pad.steer;
      steerAnalogue = true;
    } else {
      steerTarget = digitalTarget;
    }

    if (steerAnalogue) {
      // Track the stick closely, just de-jittered.
      this._steer = moveTowards(this._steer, steerTarget, 14 * step);
    } else {
      const movingOut =
        Math.sign(steerTarget) === Math.sign(this._steer) &&
        Math.abs(steerTarget) > Math.abs(this._steer);
      const reversing =
        steerTarget !== 0 && this._steer !== 0 && Math.sign(steerTarget) !== Math.sign(this._steer);
      // Attack slower at speed (stability), return-to-centre faster at speed.
      const attackRate = 3.4 - 1.1 * speedT;
      const centreRate = 4.2 + 2.6 * speedT;
      const rate = movingOut ? attackRate : reversing ? attackRate + centreRate : centreRate;
      this._steer = moveTowards(this._steer, steerTarget, rate * step);
    }
    if (steerTarget === 0 && Math.abs(this._steer) < 0.001) this._steer = 0;

    // --- pedals: max of sources, analogue ramps ---
    const throttleTarget = Math.max(
      this._actionHeldByKeys('throttle') ? 1 : 0,
      as01(touch.throttle),
      pad.throttle,
    );
    const brakeTarget = Math.max(
      this._actionHeldByKeys('brake') ? 1 : 0,
      as01(touch.brake),
      pad.brake,
    );
    const clutchTarget = Math.max(
      this._actionHeldByKeys('clutch') ? 1 : 0,
      as01(touch.clutch),
      pad.clutch,
    );
    // Fast attack, slightly softer release; analogue sources track tighter.
    this._throttle = moveTowards(
      this._throttle, throttleTarget,
      (throttleTarget > this._throttle ? 8 : 10) * step,
    );
    this._brake = moveTowards(
      this._brake, brakeTarget,
      (brakeTarget > this._brake ? 10 : 8) * step,
    );
    this._clutch = moveTowards(
      this._clutch, clutchTarget,
      (clutchTarget > this._clutch ? 10 : 6) * step,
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
    this._throttle = 0;
    this._brake = 0;
    this._clutch = 0;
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
