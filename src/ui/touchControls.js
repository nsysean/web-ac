// src/ui/touchControls.js — on-screen touch driving controls (team B7 HUD).
//
//   import { createTouchControls } from './touchControls.js';
//   const touch = createTouchControls(game.input, game);
//   hudRoot.appendChild(touch.element);   // element is position:fixed, any parent works
//   touch.setVisible(true);               // force show; false = force hide; null = auto
//   touch.unmount();                      // removes DOM + listeners, clears all inputs
//
// Input contract: every control writes through one helper that sets BOTH
//   input.touchState[name] = value        (and game.input.touchState if distinct)
//   input.setTouch?.(name, value)
// for name in throttle|brake|left|right (0..1 numbers) and
// handbrake|gearUp|gearDown (booleans). Releasing a button clears it to 0/false.
//
// Pedals are analogue: value comes from the touch Y position inside the pedal
// (top = 1.0, bottom = 0.25, so any press still moves the car) and updates as
// the finger slides. Steering is binary 0/1 (core/input.js ramps it).
//
// Pause / camera are not part of touchState in core/input.js (its setTouch
// ignores unknown names), so on press this module, in order:
//   1. writes touchState.pause / touchState.camera = true (false on release)
//      and calls setTouch?.('pause'|'camera', ...) for future input support;
//   2. calls exactly ONE of: game.togglePause()/pauseToggle()/onPause()/pause()
//      resp. game.cycleCamera()/nextCamera()/toggleCamera()/onCamera()/
//      game.cameraRig.cycle()/next() — whichever exists first;
//   3. else emits game.events.emit('pause'|'camera', { reason:'touch', source:'touchControls' });
//   4. else dispatches a bubbling CustomEvent 'web-ac:pause' / 'web-ac:camera'
//      on the root element.
// Integrator: wire ONE of those routes, not several, or pause will double-toggle.
//
// Visibility: auto-shows only on coarse-pointer / touch devices
// (matchMedia '(pointer: coarse)' / '(any-pointer: coarse)', or the first
// touch pointerdown on a hybrid device). setVisible(true|false) overrides
// until setVisible(null) returns to auto. Hiding always clears held inputs.
//
// DOM only, no imports. Injects its own <style> inside the root element;
// all classes are prefixed `wtc-`. Multi-touch: each button tracks its own
// set of pointerIds with setPointerCapture, so steer + throttle + handbrake
// can be held simultaneously with different fingers.

const DEFAULT_TOUCH_STATE = {
  throttle: 0,
  brake: 0,
  left: 0,
  right: 0,
  handbrake: false,
  gearUp: false,
  gearDown: false,
  pause: false,
  camera: false,
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Simple original stroke icons (currentColor), drawn inline.
const ICONS = {
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 L7 12 L15 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 L17 12 L9 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 V19 M16 5 V19" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8 h3 l2-2.5 h6 L17 8 h3 a1 1 0 0 1 1 1 v9 a1 1 0 0 1-1 1 H4 a1 1 0 0 1-1-1 V9 a1 1 0 0 1 1-1 Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="13.5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  gearUp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19 V6 M6 11 L12 5 L18 11" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  gearDown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5 V18 M6 13 L12 19 L18 13" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  handbrake: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20 L14 8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><circle cx="15.5" cy="6.5" r="2.6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M4 20 h7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
};

const CSS = `
.wtc{position:fixed;inset:0;z-index:40;pointer-events:none;color:#fff;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
  -webkit-tap-highlight-color:transparent}
.wtc[hidden]{display:none!important}
.wtc-cluster{position:absolute;display:flex;gap:12px;pointer-events:none}
.wtc-top-left{top:calc(12px + env(safe-area-inset-top,0px));
  left:calc(12px + env(safe-area-inset-left,0px))}
.wtc-top-right{top:calc(12px + env(safe-area-inset-top,0px));
  right:calc(12px + env(safe-area-inset-right,0px))}
.wtc-bottom-left{bottom:calc(16px + env(safe-area-inset-bottom,0px));
  left:calc(16px + env(safe-area-inset-left,0px));align-items:flex-end}
.wtc-bottom-right{bottom:calc(16px + env(safe-area-inset-bottom,0px));
  right:calc(16px + env(safe-area-inset-right,0px));
  flex-direction:column;align-items:flex-end;gap:12px}
.wtc-row{display:flex;gap:12px;align-items:flex-end}
.wtc-btn{pointer-events:auto;touch-action:none;position:relative;overflow:hidden;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  margin:0;padding:6px;box-sizing:border-box;cursor:pointer;color:#fff;
  background:rgba(8,12,18,.42);border:1.5px solid rgba(255,255,255,.38);
  border-radius:18px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
  font:inherit;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
  transition:background .08s ease,border-color .08s ease,transform .08s ease}
.wtc-btn::before{content:"";position:absolute;left:0;right:0;bottom:0;
  height:calc(var(--fill,0)*100%);background:var(--wtc-accent,rgba(255,255,255,.28));
  opacity:.55;pointer-events:none}
.wtc-btn>*{position:relative;z-index:1;pointer-events:none}
.wtc-btn svg{width:44%;height:auto;max-height:52%;display:block}
.wtc-label{font-size:10px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;
  text-shadow:0 1px 3px rgba(0,0,0,.7);line-height:1}
.wtc-btn.is-active{background:rgba(20,28,40,.62);border-color:rgba(255,255,255,.95);
  transform:scale(.96)}
.wtc-steer{width:clamp(74px,19vmin,108px);height:clamp(74px,19vmin,108px);border-radius:50%}
.wtc-pedal{width:clamp(74px,17vmin,96px);height:clamp(122px,34vmin,176px);
  justify-content:flex-end;padding-bottom:14px;border-radius:16px}
.wtc-pedal svg{width:52%}
.wtc-brake{--wtc-accent:rgba(232,48,48,.85)}
.wtc-throttle{--wtc-accent:rgba(46,204,96,.85)}
.wtc-small{width:clamp(54px,14vmin,68px);height:clamp(54px,14vmin,68px)}
.wtc-small svg{width:48%}
.wtc-corner{width:54px;height:54px;border-radius:50%}
.wtc-corner svg{width:52%}
.wtc-corner .wtc-label{font-size:8px}
@media (max-height:500px){
  .wtc-steer{width:clamp(62px,24vmin,92px);height:clamp(62px,24vmin,92px)}
  .wtc-pedal{height:clamp(96px,42vmin,150px)}
  .wtc-small{width:50px;height:50px}
  .wtc-corner{width:46px;height:46px}
  .wtc-cluster,.wtc-row{gap:9px}
}
@media (orientation:portrait){
  .wtc-pedal{height:clamp(132px,30vmin,176px)}
}
`;

/**
 * @param {object} input  core Input instance (has touchState / setTouch)
 * @param {object} [game] game object; game.input is also written if distinct,
 *                        and pause/camera are routed through it (see header)
 * @returns {{element:HTMLElement, unmount:()=>void,
 *            setVisible:(v:boolean|null)=>void, visible:boolean}}
 */
export function createTouchControls(input, game) {
  // ---- resolve write targets (input arg, and game.input if a different object)
  const targets = [];
  const addTarget = (obj) => {
    if (obj && typeof obj === 'object' && !targets.includes(obj)) targets.push(obj);
  };
  addTarget(input && (input.touchState || input.setTouch) ? input : null);
  addTarget(game && game.input);
  addTarget(input && input.input); // caller passed the game as first arg
  if (targets.length === 0) addTarget(input || {});
  for (const t of targets) {
    if (!t.touchState || typeof t.touchState !== 'object') t.touchState = {};
    for (const [k, v] of Object.entries(DEFAULT_TOUCH_STATE)) {
      if (!(k in t.touchState)) t.touchState[k] = v;
    }
  }

  // Single write path: setTouch?.() AND direct touchState assignment, on
  // every target, so whichever the integrator reads stays in sync.
  function write(name, value) {
    for (const t of targets) {
      try { if (typeof t.setTouch === 'function') t.setTouch(name, value); } catch { /* keep going */ }
      try { t.touchState[name] = value; } catch { /* frozen state: setTouch already tried */ }
    }
  }

  // ---- DOM
  const root = document.createElement('div');
  root.className = 'wtc';
  root.setAttribute('aria-label', 'Touch driving controls');
  const style = document.createElement('style');
  style.dataset.webacTouch = '';
  style.textContent = CSS;
  root.appendChild(style);

  const buttons = []; // {name, el, kind:'analogue'|'bool'|'action', pointers:Map<id,value>}

  function makeButton({ name, label, icon, className, kind }) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `wtc-btn ${className}`;
    el.tabIndex = -1; // never steal keyboard focus mid-race
    el.setAttribute('aria-label', label);
    el.setAttribute('aria-pressed', 'false');
    el.dataset.control = name;
    el.innerHTML = `${icon}<span class="wtc-label">${label}</span>`;
    const btn = { name, el, kind, pointers: new Map() };
    buttons.push(btn);
    return btn;
  }

  function cluster(className, btns) {
    const c = document.createElement('div');
    c.className = `wtc-cluster ${className}`;
    for (const b of btns) c.appendChild(b.el);
    root.appendChild(c);
    return c;
  }

  const pauseBtn = makeButton({ name: 'pause', label: 'Pause', icon: ICONS.pause, className: 'wtc-corner', kind: 'action' });
  const cameraBtn = makeButton({ name: 'camera', label: 'Cam', icon: ICONS.camera, className: 'wtc-corner', kind: 'action' });
  const leftBtn = makeButton({ name: 'left', label: 'Left', icon: ICONS.left, className: 'wtc-steer', kind: 'bool01' });
  const rightBtn = makeButton({ name: 'right', label: 'Right', icon: ICONS.right, className: 'wtc-steer', kind: 'bool01' });
  const gearDownBtn = makeButton({ name: 'gearDown', label: 'Gear −', icon: ICONS.gearDown, className: 'wtc-small', kind: 'bool' });
  const gearUpBtn = makeButton({ name: 'gearUp', label: 'Gear +', icon: ICONS.gearUp, className: 'wtc-small', kind: 'bool' });
  const handbrakeBtn = makeButton({ name: 'handbrake', label: 'Handbrk', icon: ICONS.handbrake, className: 'wtc-small', kind: 'bool' });
  const brakeBtn = makeButton({ name: 'brake', label: 'Brake', icon: ICONS.gearDown, className: 'wtc-pedal wtc-brake', kind: 'analogue' });
  const throttleBtn = makeButton({ name: 'throttle', label: 'Throttle', icon: ICONS.gearUp, className: 'wtc-pedal wtc-throttle', kind: 'analogue' });

  cluster('wtc-top-left', [pauseBtn]);
  cluster('wtc-top-right', [cameraBtn]);
  cluster('wtc-bottom-left', [leftBtn, rightBtn]);
  const rightCluster = cluster('wtc-bottom-right', []);
  const auxRow = document.createElement('div');
  auxRow.className = 'wtc-row';
  auxRow.append(gearDownBtn.el, gearUpBtn.el, handbrakeBtn.el);
  const pedalRow = document.createElement('div');
  pedalRow.className = 'wtc-row';
  pedalRow.append(brakeBtn.el, throttleBtn.el);
  rightCluster.append(auxRow, pedalRow);

  // ---- value computation / application
  function pedalValue(el, clientY) {
    const r = el.getBoundingClientRect();
    if (!r.height) return 1;
    const rel = clamp01((clientY - r.top) / r.height); // 0 top .. 1 bottom
    return 0.25 + 0.75 * (1 - rel); // top = 1, bottom = 0.25
  }

  function applyButton(btn) {
    const held = btn.pointers.size > 0;
    btn.el.classList.toggle('is-active', held);
    btn.el.setAttribute('aria-pressed', held ? 'true' : 'false');
    if (btn.kind === 'analogue') {
      const v = held ? Math.max(...btn.pointers.values()) : 0;
      btn.el.style.setProperty('--fill', String(v));
      write(btn.name, v);
    } else if (btn.kind === 'bool01') {
      btn.el.style.setProperty('--fill', held ? '1' : '0');
      write(btn.name, held ? 1 : 0);
    } else { // 'bool' | 'action'
      btn.el.style.setProperty('--fill', held ? '1' : '0');
      write(btn.name, held);
    }
  }

  function fireAction(name) {
    // Exactly one route (see header comment) to avoid double-toggling pause.
    const g = game || {};
    const candidates = name === 'pause'
      ? [g.togglePause, g.pauseToggle, g.onPause, g.pause]
      : [g.cycleCamera, g.nextCamera, g.toggleCamera, g.onCamera,
         g.cameraRig && g.cameraRig.cycle, g.cameraRig && g.cameraRig.next];
    for (const fn of candidates) {
      if (typeof fn === 'function') {
        try { fn.call(g.cameraRig && (fn === g.cameraRig.cycle || fn === g.cameraRig.next) ? g.cameraRig : g); } catch { /* integrator error: don't break input */ }
        return;
      }
    }
    if (g.events && typeof g.events.emit === 'function') {
      try { g.events.emit(name, { reason: 'touch', source: 'touchControls' }); } catch { /* ignore */ }
      return;
    }
    root.dispatchEvent(new CustomEvent(`web-ac:${name}`, {
      bubbles: true, detail: { reason: 'touch', source: 'touchControls' },
    }));
  }

  function buzz() {
    try { if (navigator.vibrate) navigator.vibrate(10); } catch { /* unsupported */ }
  }

  // ---- pointer handling (per-button pointerId tracking = multi-touch)
  const disposers = [];
  function on(el, type, fn, opts) {
    el.addEventListener(type, fn, opts);
    disposers.push(() => el.removeEventListener(type, fn, opts));
  }

  for (const btn of buttons) {
    const el = btn.el;

    on(el, 'pointerdown', (e) => {
      e.preventDefault();
      if (btn.pointers.has(e.pointerId)) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* mouse/old browser */ }
      const firstPress = btn.pointers.size === 0;
      btn.pointers.set(e.pointerId, btn.kind === 'analogue' ? pedalValue(el, e.clientY) : 1);
      applyButton(btn);
      if (firstPress && btn.kind === 'action') { buzz(); fireAction(btn.name); }
      else if (firstPress && (btn.name === 'gearUp' || btn.name === 'gearDown')) buzz();
    });

    on(el, 'pointermove', (e) => {
      if (!btn.pointers.has(e.pointerId)) return;
      e.preventDefault();
      if (btn.kind === 'analogue') {
        btn.pointers.set(e.pointerId, pedalValue(el, e.clientY));
        applyButton(btn);
      }
    });

    const release = (e) => {
      if (!btn.pointers.has(e.pointerId)) return;
      e.preventDefault();
      btn.pointers.delete(e.pointerId);
      try { el.releasePointerCapture(e.pointerId); } catch { /* already released */ }
      applyButton(btn); // clears to 0/false when the last finger lifts
    };
    on(el, 'pointerup', release);
    on(el, 'pointercancel', release);
    on(el, 'lostpointercapture', release);

    // Belt-and-braces against scroll / double-tap zoom / long-press callout
    // on browsers where pointer events alone don't suppress them.
    on(el, 'touchstart', (e) => e.preventDefault(), { passive: false });
    on(el, 'touchmove', (e) => e.preventDefault(), { passive: false });
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(el, 'click', (e) => { e.preventDefault(); el.blur(); });
    on(el, 'dragstart', (e) => e.preventDefault());
  }

  function clearAll() {
    for (const btn of buttons) {
      if (btn.pointers.size) btn.pointers.clear();
      applyButton(btn);
    }
  }

  const onBlur = () => clearAll();
  const onVisibility = () => { if (document.hidden) clearAll(); };
  on(window, 'blur', onBlur);
  on(document, 'visibilitychange', onVisibility);

  // ---- visibility: auto (coarse pointer) with manual override
  let override = null; // null = auto, true/false = forced
  let sawTouch = false;
  const coarseMq = typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse), (any-pointer: coarse)')
    : null;

  function autoVisible() {
    if (sawTouch) return true;
    if (coarseMq && coarseMq.matches) return true;
    // Touch-capable with no fine pointer at all (some tablets/embedded).
    const fineMq = typeof window.matchMedia === 'function'
      ? window.matchMedia('(any-pointer: fine)') : null;
    return ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0)
      && !(fineMq && fineMq.matches);
  }

  let visible = false;
  function refreshVisibility() {
    visible = override !== null ? override : autoVisible();
    root.hidden = !visible;
    root.setAttribute('aria-hidden', visible ? 'false' : 'true');
    if (!visible) clearAll();
  }

  const onMqChange = () => { if (override === null) refreshVisibility(); };
  if (coarseMq) {
    if (typeof coarseMq.addEventListener === 'function') {
      coarseMq.addEventListener('change', onMqChange);
      disposers.push(() => coarseMq.removeEventListener('change', onMqChange));
    } else if (typeof coarseMq.addListener === 'function') {
      coarseMq.addListener(onMqChange);
      disposers.push(() => coarseMq.removeListener(onMqChange));
    }
  }
  // Hybrid devices (touchscreen laptop reporting a fine pointer): reveal on
  // the first real touch anywhere, unless the caller forced a state.
  on(window, 'pointerdown', (e) => {
    if (e.pointerType === 'touch' && !sawTouch) {
      sawTouch = true;
      if (override === null) refreshVisibility();
    }
  }, { passive: true });

  clearAll(); // start from a known-clean state
  refreshVisibility();

  let unmounted = false;
  return {
    element: root,
    get visible() { return visible; },
    /** true = force show, false = force hide, null/undefined = back to auto. */
    setVisible(v) {
      override = v === null || v === undefined ? null : !!v;
      refreshVisibility();
    },
    unmount() {
      if (unmounted) return;
      unmounted = true;
      clearAll();
      for (const dispose of disposers.splice(0)) {
        try { dispose(); } catch { /* ignore */ }
      }
      root.remove();
    },
  };
}

export default createTouchControls;
