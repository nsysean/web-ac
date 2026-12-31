// src/ui/touchControls.js — on-screen touch driving controls (W2-3d).
//
//   import { createTouchControls } from './touchControls.js';
//   const touch = createTouchControls(game.input, game); // game optional
//   hudRoot.appendChild(touch.element);   // position:fixed, any parent works
//   touch.setVisible(true);               // force show; false = hide; null = auto
//   touch.unmount();                      // removes DOM + listeners, clears inputs
//
// Controls (all multi-touch: every control tracks its own pointerIds with
// setPointerCapture, so steer + throttle + handbrake + gear can be held by
// different fingers at once; sliding a finger never loses its control):
//   Steer pad (bottom-left)  analogue: thumb X vs pad centre -> left/right
//                            0..1 (deadzone + expo at centre, full lock at
//                            the edges, slide across centre to reverse).
//   Pedals (bottom-right)    analogue: finger Y in the pedal -> 0..1
//                            (top = full, bottom = feather, slide below the
//                            pedal to reach a true 0 without lifting).
//   Gear − / Gear +          momentary booleans, latched >=90 ms so a quick
//                            tap is never missed between input polls.
//   Handbrake                held boolean.
//   Pause / Camera           top corners, fire on press (see routing below).
//
// Input contract: every control writes through one helper that sets BOTH
//   input.touchState[name] = value        (and game.input.touchState if distinct)
//   input.setTouch?.(name, value)
// for throttle|brake|left|right (0..1 numbers) and
// handbrake|gearUp|gearDown|pause|camera (booleans). Release clears to 0/false.
//
// Pause / camera routing — exactly ONE route fires per press, first match:
//   1. game.togglePause()/pauseToggle()/onPause()/pause()
//      resp. game.cycleCamera()/nextCamera()/toggleCamera()/onCamera()/
//      game.cameraRig.cycle()/next()
//   2. input._pushEdge('pause'|'camera') — core/input.js edge queue, which
//      game._actionPressed() consumes. This is the route that makes the
//      buttons work when the HUD constructs us with only `input`.
//   3. game.events.emit('pause'|'camera', { reason:'touch', source:'touchControls' })
//   4. bubbling CustomEvent 'web-ac:pause' / 'web-ac:camera' on the root.
// Integrator: wire ONE of those routes, not several, or pause double-toggles.
//
// Visibility: auto-shows only on coarse-pointer / touch devices
// (matchMedia '(pointer: coarse)' / '(any-pointer: coarse)', or the first
// touch pointerdown on a hybrid device). setVisible(true|false) overrides
// until setVisible(null) returns to auto. Hiding always clears held inputs.
// Note: the HUD currently only constructs this module when its own coarse
// check matches, so on hybrid devices the first-touch reveal here only
// applies once constructed. index.html needs viewport-fit=cover for the
// safe-area insets below to be non-zero on notched phones.
//
// DOM only, no imports. Injects its own <style> inside the root element;
// all classes are prefixed `wtc-`.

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

const GEAR_LATCH_MS = 90; // min held time so input.poll() sees the edge
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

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
  -webkit-tap-highlight-color:transparent;overscroll-behavior:none}
.wtc[hidden]{display:none!important}
.wtc-cluster{position:absolute;display:flex;gap:12px;pointer-events:none}
.wtc-top-left{top:12px;left:12px;
  top:calc(env(safe-area-inset-top,0px) + 12px);
  left:calc(env(safe-area-inset-left,0px) + 12px)}
.wtc-top-right{top:12px;right:12px;
  top:calc(env(safe-area-inset-top,0px) + 12px);
  right:calc(env(safe-area-inset-right,0px) + 12px)}
.wtc-bottom-left{bottom:16px;left:16px;
  bottom:calc(env(safe-area-inset-bottom,0px) + 16px);
  left:calc(env(safe-area-inset-left,0px) + 16px);align-items:flex-end}
.wtc-bottom-right{bottom:16px;right:16px;
  bottom:calc(env(safe-area-inset-bottom,0px) + 16px);
  right:calc(env(safe-area-inset-right,0px) + 16px);
  flex-direction:column;align-items:flex-end;gap:12px}
.wtc-row{display:flex;gap:12px;align-items:flex-end}
.wtc-btn{pointer-events:auto;touch-action:none;position:relative;overflow:hidden;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  margin:0;padding:6px;box-sizing:border-box;cursor:pointer;color:#fff;
  --wtc-glow:rgba(255,255,255,.95);--wtc-shadow:rgba(255,255,255,.32);
  background:rgba(8,12,18,.46);border:1.5px solid rgba(255,255,255,.36);
  border-radius:18px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
  box-shadow:0 4px 16px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.14);
  font:inherit;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
  -webkit-font-smoothing:antialiased;
  transition:background .08s ease,border-color .08s ease,transform .08s ease,box-shadow .08s ease}
.wtc-btn::before{content:"";position:absolute;left:0;right:0;bottom:0;
  height:calc(var(--fill,0)*100%);background:var(--wtc-accent,rgba(255,255,255,.28));
  opacity:.58;pointer-events:none}
.wtc-btn>*{position:relative;z-index:1}
.wtc-btn *{pointer-events:none}
.wtc-btn svg{width:44%;height:auto;max-height:52%;display:block;
  filter:drop-shadow(0 1px 2px rgba(0,0,0,.55))}
.wtc-label{font-size:9.5px;font-weight:750;letter-spacing:.08em;text-transform:uppercase;
  color:rgba(255,255,255,.94);text-shadow:0 1px 3px rgba(0,0,0,.85);
  line-height:1.05;white-space:nowrap}
.wtc-val{font-size:11px;font-weight:750;font-variant-numeric:tabular-nums;
  letter-spacing:.02em;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.85);
  line-height:1;min-height:11px}
.wtc-btn.is-active{background:rgba(20,28,42,.76);
  border-color:var(--wtc-glow,rgba(255,255,255,.95));
  box-shadow:0 0 0 2px var(--wtc-shadow,rgba(255,255,255,.3)),
    0 0 18px var(--wtc-shadow,rgba(255,255,255,.3)),
    inset 0 0 12px var(--wtc-shadow,rgba(255,255,255,.22))}
.wtc-btn.is-active:not(.wtc-steerpad){transform:scale(.94)}
.wtc-btn.is-active .wtc-label,.wtc-btn.is-active .wtc-val{color:#fff;
  text-shadow:0 0 8px var(--wtc-shadow,rgba(255,255,255,.4)),0 1px 2px rgba(0,0,0,.85)}
/* analogue steering pad */
.wtc-steerpad{width:clamp(168px,46vw,272px);height:clamp(92px,24vmin,122px);
  border-radius:26px;justify-content:center;--steer:0;
  --wtc-glow:rgba(130,198,255,.95);--wtc-shadow:rgba(120,190,255,.4)}
.wtc-steerpad.is-active{transform:scale(.985)}
.wtc-steerpad::before{display:none}
.wtc-steer-track{position:absolute;left:12%;right:12%;top:50%;height:6px;
  transform:translateY(-50%);border-radius:3px;background:rgba(255,255,255,.22)}
.wtc-steer-fill{position:absolute;top:0;bottom:0;left:50%;width:50%;
  border-radius:3px;background:rgba(120,190,255,.88);transform-origin:left center;
  transform:scaleX(var(--steer,0))}
.wtc-steer-centre{position:absolute;left:50%;top:50%;width:2px;height:26px;
  transform:translate(-50%,-50%);background:rgba(255,255,255,.65);border-radius:1px}
.wtc-steer-knob{position:absolute;top:50%;left:calc(50% + var(--steer,0)*36%);
  width:46px;height:46px;border-radius:50%;transform:translate(-50%,-50%);
  background:rgba(16,24,36,.78);border:2px solid rgba(255,255,255,.85);
  box-shadow:0 2px 8px rgba(0,0,0,.5);
  display:flex;align-items:center;justify-content:center;
  transition:border-color .08s ease,box-shadow .08s ease,transform .08s ease}
.wtc-steerpad.is-active .wtc-steer-knob{border-color:#fff;
  box-shadow:0 0 14px rgba(120,190,255,.72),0 2px 8px rgba(0,0,0,.55);
  transform:translate(-50%,-50%) scale(1.06)}
.wtc-steer-knob::after{content:"";width:8px;height:8px;border-radius:50%;
  background:#fff}
.wtc-steer-chev{position:absolute;top:50%;transform:translateY(-50%);width:26px;
  opacity:.85}
.wtc-steer-chev svg{width:100%;max-height:none}
.wtc-steer-chev-l{left:8px}.wtc-steer-chev-r{right:8px}
.wtc-steerpad .wtc-label{position:absolute;bottom:8px;left:0;right:0;text-align:center}
.wtc-pedal{width:clamp(66px,17vw,96px);height:clamp(122px,34vmin,176px);
  justify-content:flex-end;padding-bottom:12px;border-radius:16px}
.wtc-pedal svg{width:52%}
.wtc-pedal .wtc-label{font-size:9px;letter-spacing:.07em}
.wtc-brake{--wtc-accent:rgba(232,48,48,.88);--wtc-glow:rgba(255,96,96,.95);--wtc-shadow:rgba(232,48,48,.48)}
.wtc-throttle{--wtc-accent:rgba(46,204,96,.88);--wtc-glow:rgba(96,240,140,.95);--wtc-shadow:rgba(46,204,96,.48)}
.wtc-small{width:clamp(54px,14vmin,68px);height:clamp(54px,14vmin,68px)}
.wtc-small svg{width:46%}
.wtc-handbrake{--wtc-accent:rgba(245,180,40,.88);--wtc-glow:rgba(255,206,96,.95);--wtc-shadow:rgba(245,180,40,.46)}
.wtc-corner{width:54px;height:54px;border-radius:50%}
.wtc-corner svg{width:50%}
.wtc-corner .wtc-label{font-size:8px;letter-spacing:.06em}
.wtc-small .wtc-label{font-size:8.5px;letter-spacing:.04em}
@media (max-height:500px){
  .wtc-steerpad{height:clamp(80px,30vmin,104px)}
  .wtc-pedal{height:clamp(96px,42vmin,150px)}
  .wtc-small{width:50px;height:50px}
  .wtc-corner{width:46px;height:46px}
  .wtc-cluster,.wtc-row{gap:9px}
  .wtc-bottom-right{gap:9px}
}
@media (orientation:portrait){
  .wtc-steerpad{width:clamp(156px,48vw,240px)}
  /* shorter pedals: portrait HUD (speedo/delta) lives above the clusters */
  .wtc-pedal{height:clamp(112px,26vmin,150px)}
  .wtc-bottom-right{gap:10px}
}
`;

/**
 * @param {object} input  core Input instance (has touchState / setTouch)
 * @param {object} [game] game object; game.input is also written if distinct,
 *                        and pause/camera are routed through it (see header)
 * @returns {{element:HTMLElement, unmount:()=>void, destroy:()=>void,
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
  // every target, so whichever the integrator reads stays in sync. Direct
  // assignment runs last so pause/camera stay booleans (core setTouch would
  // coerce unknown-to-it names to 0..1 numbers).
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

  // {name, el, kind:'steer'|'analogue'|'bool'|'action', pointers:Map<id,value>,
  //  valEl?, latchTimer?, pressedAt?}
  const buttons = [];

  function makeButton({ name, label, ariaLabel, icon, className, kind, showVal = false }) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `wtc-btn ${className}`;
    el.tabIndex = -1; // never steal keyboard focus mid-race
    el.setAttribute('aria-label', ariaLabel || label);
    el.setAttribute('aria-pressed', 'false');
    el.dataset.control = name;
    el.innerHTML = `${icon}${showVal ? '<span class="wtc-val"></span>' : ''}<span class="wtc-label">${label}</span>`;
    const btn = { name, el, kind, pointers: new Map(), valEl: el.querySelector('.wtc-val') };
    buttons.push(btn);
    return btn;
  }

  function makeSteerPad() {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'wtc-btn wtc-steerpad';
    el.tabIndex = -1;
    el.setAttribute('role', 'slider');
    el.setAttribute('aria-label', 'Steering — slide thumb left or right');
    el.setAttribute('aria-valuemin', '-100');
    el.setAttribute('aria-valuemax', '100');
    el.setAttribute('aria-valuenow', '0');
    el.dataset.control = 'steer';
    el.innerHTML =
      `<span class="wtc-steer-track"><span class="wtc-steer-fill"></span></span>` +
      `<span class="wtc-steer-centre"></span>` +
      `<span class="wtc-steer-chev wtc-steer-chev-l">${ICONS.left}</span>` +
      `<span class="wtc-steer-chev wtc-steer-chev-r">${ICONS.right}</span>` +
      `<span class="wtc-steer-knob"></span>` +
      `<span class="wtc-label">Steer</span>`;
    const btn = { name: 'steer', el, kind: 'steer', pointers: new Map() };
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

  const pauseBtn = makeButton({ name: 'pause', label: 'Pause', ariaLabel: 'Pause', icon: ICONS.pause, className: 'wtc-corner', kind: 'action' });
  const cameraBtn = makeButton({ name: 'camera', label: 'Cam', ariaLabel: 'Cycle camera', icon: ICONS.camera, className: 'wtc-corner', kind: 'action' });
  const steerPad = makeSteerPad();
  const gearDownBtn = makeButton({ name: 'gearDown', label: 'Gear −', ariaLabel: 'Gear down', icon: ICONS.gearDown, className: 'wtc-small', kind: 'bool' });
  const gearUpBtn = makeButton({ name: 'gearUp', label: 'Gear +', ariaLabel: 'Gear up', icon: ICONS.gearUp, className: 'wtc-small', kind: 'bool' });
  const handbrakeBtn = makeButton({ name: 'handbrake', label: 'H-Brake', ariaLabel: 'Handbrake', icon: ICONS.handbrake, className: 'wtc-small wtc-handbrake', kind: 'bool' });
  const brakeBtn = makeButton({ name: 'brake', label: 'Brake', ariaLabel: 'Brake', icon: ICONS.gearDown, className: 'wtc-pedal wtc-brake', kind: 'analogue', showVal: true });
  const throttleBtn = makeButton({ name: 'throttle', label: 'Throttle', ariaLabel: 'Throttle', icon: ICONS.gearUp, className: 'wtc-pedal wtc-throttle', kind: 'analogue', showVal: true });

  cluster('wtc-top-left', [pauseBtn]);
  cluster('wtc-top-right', [cameraBtn]);
  cluster('wtc-bottom-left', [steerPad]);
  const rightCluster = cluster('wtc-bottom-right', []);
  const auxRow = document.createElement('div');
  auxRow.className = 'wtc-row';
  auxRow.append(gearDownBtn.el, gearUpBtn.el, handbrakeBtn.el);
  const pedalRow = document.createElement('div');
  pedalRow.className = 'wtc-row';
  pedalRow.append(brakeBtn.el, throttleBtn.el);
  rightCluster.append(auxRow, pedalRow);

  // ---- analogue mappings
  // Pedal: finger Y -> 0..1. Top 8% saturates, bottom edge feathers to ~0,
  // and sliding below the pedal (pointer capture keeps tracking) reaches 0,
  // so the driver can trail-brake / feather throttle without lifting.
  // Slight expo gives finer control at small openings.
  function pedalValue(el, clientY) {
    const r = el.getBoundingClientRect();
    if (!r.height) return 1;
    const rel = (clientY - r.top) / r.height; // 0 top .. 1 bottom, unclamped
    const raw = clamp01((0.94 - rel) / 0.86);
    return Math.pow(raw, 1.12);
  }

  // Steer: finger X vs pad centre -> -1..1. 6% deadzone (rescaled), expo
  // blend for fine centre control, full lock before the pad edge so the
  // thumb doesn't have to reach the very rim.
  function steerValue(el, clientX) {
    const r = el.getBoundingClientRect();
    if (!r.width) return 0;
    const half = r.width / 2;
    const x = clamp((clientX - (r.left + half)) / (half * 0.82), -1, 1);
    const mag = Math.abs(x);
    if (mag <= 0.06) return 0;
    const m = (mag - 0.06) / 0.94;
    return Math.sign(x) * (0.62 * m + 0.38 * m * m);
  }

  // ---- value application
  function applyButton(btn) {
    const held = btn.pointers.size > 0;
    btn.el.classList.toggle('is-active', held);
    if (btn.kind === 'steer') {
      // Strongest finger wins if two thumbs land on the pad.
      let steer = 0;
      for (const v of btn.pointers.values()) {
        if (Math.abs(v) > Math.abs(steer)) steer = v;
      }
      btn.el.style.setProperty('--steer', steer.toFixed(3));
      btn.el.setAttribute('aria-valuenow', String(Math.round(steer * 100)));
      write('left', steer < 0 ? -steer : 0);
      write('right', steer > 0 ? steer : 0);
    } else if (btn.kind === 'analogue') {
      const v = held ? Math.max(...btn.pointers.values()) : 0;
      btn.el.style.setProperty('--fill', String(v));
      btn.el.setAttribute('aria-pressed', held ? 'true' : 'false');
      if (btn.valEl) {
        const pct = held ? `${Math.round(v * 100)}%` : '';
        if (btn.valEl.textContent !== pct) btn.valEl.textContent = pct;
      }
      write(btn.name, v);
    } else { // 'bool' | 'action'
      btn.el.style.setProperty('--fill', held ? '1' : '0');
      btn.el.setAttribute('aria-pressed', held ? 'true' : 'false');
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
        const self = g.cameraRig && (fn === g.cameraRig.cycle || fn === g.cameraRig.next) ? g.cameraRig : g;
        try { fn.call(self); } catch { /* integrator error: don't break input */ }
        return;
      }
    }
    // No game handle (the HUD's construction): queue the edge on the input
    // itself — game._actionPressed() consumes 'pause'/'camera' from there.
    for (const t of targets) {
      if (typeof t._pushEdge === 'function') {
        try { t._pushEdge(name); } catch { /* fall through */ }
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

  // ---- pointer handling (per-control pointerId tracking = multi-touch)
  const disposers = [];
  function on(el, type, fn, opts) {
    el.addEventListener(type, fn, opts);
    disposers.push(() => el.removeEventListener(type, fn, opts));
  }

  const isGear = (btn) => btn.name === 'gearUp' || btn.name === 'gearDown';

  for (const btn of buttons) {
    const el = btn.el;
    const valueAt = (e) => (btn.kind === 'analogue' ? pedalValue(el, e.clientY)
      : btn.kind === 'steer' ? steerValue(el, e.clientX) : 1);

    on(el, 'pointerdown', (e) => {
      e.preventDefault();
      if (btn.pointers.has(e.pointerId)) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* mouse/old browser */ }
      if (btn.latchTimer) { clearTimeout(btn.latchTimer); btn.latchTimer = null; }
      const firstPress = btn.pointers.size === 0;
      if (firstPress) btn.pressedAt = performance.now();
      btn.pointers.set(e.pointerId, valueAt(e));
      applyButton(btn);
      if (firstPress && btn.kind === 'action') { buzz(); fireAction(btn.name); }
      else if (firstPress && (isGear(btn) || btn.name === 'handbrake')) buzz();
    });

    on(el, 'pointermove', (e) => {
      if (!btn.pointers.has(e.pointerId)) return;
      e.preventDefault();
      if (btn.kind === 'analogue' || btn.kind === 'steer') {
        btn.pointers.set(e.pointerId, valueAt(e));
        applyButton(btn);
      }
    });

    const release = (e) => {
      if (!btn.pointers.has(e.pointerId)) return;
      e.preventDefault();
      btn.pointers.delete(e.pointerId);
      try { el.releasePointerCapture(e.pointerId); } catch { /* already released */ }
      if (btn.pointers.size > 0) { applyButton(btn); return; }
      // Gear taps: hold the boolean a minimum time so a sub-frame tap still
      // registers as an edge in input.poll(). Visual state clears at once;
      // only the touchState write is deferred.
      if (isGear(btn) && btn.pressedAt != null) {
        const remain = GEAR_LATCH_MS - (performance.now() - btn.pressedAt);
        if (remain > 0) {
          el.classList.remove('is-active');
          el.setAttribute('aria-pressed', 'false');
          el.style.setProperty('--fill', '0');
          btn.latchTimer = setTimeout(() => { btn.latchTimer = null; applyButton(btn); }, remain);
          return;
        }
      }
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
  on(root, 'selectstart', (e) => e.preventDefault());
  on(root, 'gesturestart', (e) => e.preventDefault()); // iOS pinch-zoom guard

  function clearAll() {
    for (const btn of buttons) {
      if (btn.latchTimer) { clearTimeout(btn.latchTimer); btn.latchTimer = null; }
      btn.pointers.clear();
      applyButton(btn);
    }
  }

  const onBlur = () => clearAll();
  const onVisibility = () => { if (document.hidden) clearAll(); };
  on(window, 'blur', onBlur);
  on(window, 'pagehide', onBlur);
  on(document, 'visibilitychange', onVisibility);

  // ---- visibility: auto (coarse pointer) with manual override
  let override = null; // null = auto, true/false = forced
  let sawTouch = false;
  const mqs = [];
  if (typeof window.matchMedia === 'function') {
    for (const q of ['(pointer: coarse)', '(any-pointer: coarse)']) {
      try { mqs.push(window.matchMedia(q)); } catch { /* unsupported query */ }
    }
  }

  function autoVisible() {
    if (sawTouch) return true;
    if (mqs.some((mq) => mq.matches)) return true;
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
  for (const mq of mqs) {
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onMqChange);
      disposers.push(() => mq.removeEventListener('change', onMqChange));
    } else if (typeof mq.addListener === 'function') {
      mq.addListener(onMqChange);
      disposers.push(() => mq.removeListener(onMqChange));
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
  function unmount() {
    if (unmounted) return;
    unmounted = true;
    clearAll();
    for (const dispose of disposers.splice(0)) {
      try { dispose(); } catch { /* ignore */ }
    }
    root.remove();
  }

  return {
    element: root,
    get visible() { return visible; },
    /** true = force show, false = force hide, null/undefined = back to auto. */
    setVisible(v) {
      override = v === null || v === undefined ? null : !!v;
      refreshVisibility();
    },
    unmount,
    destroy: unmount,
  };
}

export default createTouchControls;
