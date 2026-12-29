// src/ui/settingsScreen.js — WEB-AC settings screen (B6 UI menus).
//
// DOM only, no three.js. Injects its own <style> (ac-set-* classes, layered
// on the shared ac-* theme vars from ui.css) and removes it on unmount.
//
// API (CONTRACT.md): mount(rootEl, game) -> { unmount() }, unmount().
// Every change mutates game.settings in place (preserving object identity
// for anything holding a reference), persists via saveSettings(), then
// game.applySettings?.() and game.events.emit('settings:changed', settings).
// Back / Esc: game.openMenu?.() if present, else game.toMenu().

import { saveSettings, resetSettings } from '../core/settings.js';

// ---------------------------------------------------------------------------
// Option lists (mirror src/core/settings.js enums)
// ---------------------------------------------------------------------------

const CAMERAS = [
  ['chase', 'Chase'],
  ['chaseFar', 'Chase — Far'],
  ['cockpit', 'Cockpit'],
  ['hood', 'Hood'],
  ['bumper', 'Bumper'],
  ['tv', 'TV / Trackside'],
];
const QUALITIES = [
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
  ['ultra', 'Ultra'],
];
const TIMES = [
  ['dawn', 'Dawn'], ['morning', 'Morning'], ['noon', 'Noon'],
  ['afternoon', 'Afternoon'], ['sunset', 'Sunset'], ['dusk', 'Dusk'],
  ['night', 'Night'], ['midnight', 'Midnight'],
];
const WEATHERS = [
  ['clear', 'Clear'], ['cloudy', 'Cloudy'], ['overcast', 'Overcast'],
  ['fog', 'Fog'], ['lightRain', 'Light Rain'], ['rain', 'Rain'],
  ['heavyRain', 'Heavy Rain'], ['storm', 'Storm'],
];
const UNITS = [['kmh', 'km/h'], ['mph', 'mph']];

// [action, label, hint] — order shown in the Controls tab.
const BINDINGS = [
  ['throttle', 'Throttle', 'Accelerate'],
  ['brake', 'Brake', 'Brake / reverse'],
  ['left', 'Steer Left', ''],
  ['right', 'Steer Right', ''],
  ['gearUp', 'Gear Up', 'Manual shifting'],
  ['gearDown', 'Gear Down', 'Manual shifting'],
  ['clutch', 'Clutch', ''],
  ['handbrake', 'Handbrake', 'Drift / launch'],
  ['lookBack', 'Look Back', 'Hold to glance behind'],
  ['camera', 'Change Camera', 'Cycle camera modes'],
  ['reset', 'Reset Car', 'Back to track'],
  ['pause', 'Pause', 'Pause menu'],
  ['photo', 'Photo Mode', ''],
];
const DEFAULT_BINDINGS = {
  throttle: 'KeyW', brake: 'KeyS', left: 'KeyA', right: 'KeyD',
  handbrake: 'Space', gearUp: 'KeyE', gearDown: 'KeyQ', clutch: 'ShiftLeft',
  lookBack: 'KeyB', pause: 'Escape', camera: 'KeyC', reset: 'KeyR',
  photo: 'F8',
};

const TABS = [
  ['driving', 'Driving'],
  ['audio', 'Audio'],
  ['graphics', 'Graphics'],
  ['controls', 'Controls'],
  ['general', 'General'],
];

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** Human label for a KeyboardEvent.code. */
export function prettyKey(code) {
  if (!code) return '—';
  const special = {
    Space: 'Space', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab',
    Backspace: '⌫', Delete: 'Del', ShiftLeft: 'L Shift', ShiftRight: 'R Shift',
    ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt',
    AltRight: 'R Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←',
    ArrowRight: '→', CapsLock: 'Caps', Semicolon: ';', Quote: "'",
    Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[',
    BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
  };
  if (special[code]) return special[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return 'Num ' + code.slice(6);
  return code.replace(/([a-z])([A-Z])/g, '$1 $2');
}

/** Fill any missing/invalid fields of game.settings with sane defaults,
 *  mutating in place so existing references stay valid. */
function ensureSettings(game) {
  if (!isObj(game.settings)) game.settings = {};
  const s = game.settings;
  if (!isObj(s.assists)) s.assists = {};
  for (const k of ['abs', 'tc', 'autoGear']) {
    if (typeof s.assists[k] !== 'boolean') s.assists[k] = true;
  }
  if (!Number.isFinite(s.assists.stability)) s.assists.stability = 0.5;
  s.assists.stability = clamp(s.assists.stability, 0, 1);

  const pick = (v, list, fallback) =>
    (list.some(([id]) => id === v) ? v : fallback);
  s.camera = pick(s.camera, CAMERAS, 'chase');
  s.quality = pick(s.quality === 'med' ? 'medium' : s.quality, QUALITIES, 'high');
  s.timeOfDay = pick(s.timeOfDay, TIMES, 'noon');
  s.weather = pick(s.weather, WEATHERS, 'clear');
  s.units = pick(s.units, UNITS, 'kmh');
  if (!Number.isFinite(s.fov)) s.fov = 70;
  if (!Number.isFinite(s.volume)) s.volume = 0.8;
  if (!Number.isFinite(s.musicVolume)) s.musicVolume = 0.4;
  s.volume = clamp(s.volume, 0, 1);
  s.musicVolume = clamp(s.musicVolume, 0, 1);
  if (typeof s.showHud !== 'boolean') s.showHud = true;

  if (!isObj(s.bindings)) s.bindings = {};
  for (const [action] of BINDINGS) {
    if (typeof s.bindings[action] !== 'string' || !s.bindings[action]) {
      s.bindings[action] = DEFAULT_BINDINGS[action];
    }
  }
  return s;
}

// ---------------------------------------------------------------------------
// Styles (injected once per mount, removed on unmount)
// ---------------------------------------------------------------------------

const STYLE_ID = 'ac-settings-style';
const CSS = `
.ac-set{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(120% 90% at 80% 0%,rgba(225,6,0,.14),transparent 55%),
             linear-gradient(160deg,rgba(5,5,8,.72),rgba(5,5,8,.92));
  color:var(--ac-text,#f2f2f2);font-family:"Segoe UI",system-ui,-apple-system,sans-serif;
  padding:20px;box-sizing:border-box;animation:ac-set-in .22s ease-out}
@keyframes ac-set-in{from{opacity:0}to{opacity:1}}
.ac-set *{box-sizing:border-box}
.ac-set-card{width:min(920px,100%);max-height:100%;display:flex;flex-direction:column;
  background:var(--ac-panel,rgba(18,18,22,.92));border:1px solid var(--ac-border,rgba(255,255,255,.12));
  box-shadow:0 30px 80px rgba(0,0,0,.65);clip-path:polygon(18px 0,100% 0,100% calc(100% - 18px),calc(100% - 18px) 100%,0 100%,0 18px)}
.ac-set-head{display:flex;align-items:baseline;gap:16px;padding:22px 28px 14px;
  border-bottom:1px solid var(--ac-border,rgba(255,255,255,.12));flex:none}
.ac-set-kicker{color:var(--ac-red2,#ff2a1f);font-weight:800;font-style:italic;letter-spacing:.22em;
  font-size:11px;text-transform:uppercase}
.ac-set-title{margin:0;font-size:34px;line-height:1;font-style:italic;font-weight:800;
  letter-spacing:.03em;text-transform:uppercase}
.ac-set-title em{color:var(--ac-red,#e10600);font-style:italic}
.ac-set-saved{margin-left:auto;font-size:12px;font-weight:700;letter-spacing:.12em;
  text-transform:uppercase;color:var(--ac-green,#2ee66b);opacity:0;transition:opacity .25s}
.ac-set-saved.on{opacity:1}
.ac-set-body{display:flex;min-height:0;flex:1}
.ac-set-tabs{flex:none;width:196px;display:flex;flex-direction:column;gap:2px;padding:18px 0 18px 14px;
  border-right:1px solid var(--ac-border,rgba(255,255,255,.12))}
.ac-set-tab{appearance:none;border:0;background:transparent;color:var(--ac-muted,rgba(242,242,242,.62));
  font:inherit;font-weight:800;font-style:italic;letter-spacing:.08em;text-transform:uppercase;
  font-size:15px;text-align:left;padding:12px 16px;cursor:pointer;position:relative;
  clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.ac-set-tab:hover{color:var(--ac-text,#f2f2f2);background:rgba(255,255,255,.06)}
.ac-set-tab:focus-visible{outline:2px solid var(--ac-red,#e10600);outline-offset:-2px}
.ac-set-tab[aria-selected="true"]{color:#fff;background:var(--ac-red,#e10600)}
.ac-set-panels{flex:1;min-width:0;overflow-y:auto;padding:10px 28px 22px;scrollbar-width:thin}
.ac-set-panel[hidden]{display:none}
.ac-set-sect{margin:20px 0 4px;font-size:12px;font-weight:800;font-style:italic;letter-spacing:.2em;
  text-transform:uppercase;color:var(--ac-muted,rgba(242,242,242,.62))}
.ac-set-sect:first-child{margin-top:12px}
.ac-set-row{display:flex;align-items:center;gap:18px;padding:13px 2px;
  border-bottom:1px solid rgba(255,255,255,.06)}
.ac-set-row:last-child{border-bottom:0}
.ac-set-lab{flex:1;min-width:0}
.ac-set-name{font-weight:700;font-size:15px;letter-spacing:.02em}
.ac-set-desc{font-size:12.5px;color:var(--ac-muted,rgba(242,242,242,.62));margin-top:2px;line-height:1.35}
.ac-set-toggle{flex:none;width:76px;height:32px;border:1px solid var(--ac-border,rgba(255,255,255,.18));
  background:rgba(255,255,255,.05);color:var(--ac-muted,rgba(242,242,242,.62));cursor:pointer;
  font:inherit;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;
  display:flex;align-items:center;justify-content:center;gap:7px;
  clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%);transition:background .15s,color .15s}
.ac-set-toggle::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.55}
.ac-set-toggle[aria-checked="true"]{background:var(--ac-red,#e10600);border-color:transparent;color:#fff}
.ac-set-toggle[aria-checked="true"]::before{opacity:1;background:#fff}
.ac-set-toggle:hover{filter:brightness(1.18)}
.ac-set-toggle:focus-visible,.ac-set-seg button:focus-visible,.ac-set-key:focus-visible,
.ac-set-select:focus-visible{outline:2px solid var(--ac-red2,#ff2a1f);outline-offset:2px}
.ac-set-sliderwrap{flex:none;display:flex;align-items:center;gap:14px;width:min(320px,52%)}
.ac-set-val{flex:none;width:58px;text-align:right;font-variant-numeric:tabular-nums;
  font-weight:800;font-size:15px}
.ac-set-val small{color:var(--ac-muted,rgba(242,242,242,.62));font-weight:600;font-size:11px;margin-left:2px}
.ac-set-slider{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:6px;cursor:pointer;
  background:linear-gradient(90deg,var(--ac-red,#e10600) var(--fill,50%),rgba(255,255,255,.16) var(--fill,50%))}
.ac-set-slider::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;background:#fff;
  border:3px solid var(--ac-red,#e10600);transform:rotate(45deg);cursor:grab}
.ac-set-slider::-moz-range-thumb{width:12px;height:12px;border-radius:0;background:#fff;
  border:3px solid var(--ac-red,#e10600);transform:rotate(45deg);cursor:grab}
.ac-set-select{flex:none;appearance:none;background:var(--ac-panel2,rgba(28,28,34,.95));
  color:var(--ac-text,#f2f2f2);border:1px solid var(--ac-border,rgba(255,255,255,.18));
  font:inherit;font-weight:700;font-size:14px;padding:9px 38px 9px 14px;cursor:pointer;min-width:196px;
  background-image:linear-gradient(45deg,transparent 50%,var(--ac-red2,#ff2a1f) 50%),
                   linear-gradient(135deg,var(--ac-red2,#ff2a1f) 50%,transparent 50%);
  background-position:calc(100% - 20px) 55%,calc(100% - 14px) 55%;
  background-size:6px 6px;background-repeat:no-repeat}
.ac-set-select option{background:#17171c;color:#f2f2f2}
.ac-set-seg{flex:none;display:flex;border:1px solid var(--ac-border,rgba(255,255,255,.18));
  clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%)}
.ac-set-seg button{appearance:none;border:0;background:rgba(255,255,255,.04);
  color:var(--ac-muted,rgba(242,242,242,.62));font:inherit;font-size:13px;font-weight:800;
  letter-spacing:.06em;text-transform:uppercase;padding:9px 16px;cursor:pointer}
.ac-set-seg button:hover{color:#fff;background:rgba(255,255,255,.1)}
.ac-set-seg button[aria-pressed="true"]{background:var(--ac-red,#e10600);color:#fff}
.ac-set-key{flex:none;min-width:118px;padding:9px 14px;cursor:pointer;font:inherit;
  font-weight:800;font-size:13.5px;letter-spacing:.05em;color:var(--ac-text,#f2f2f2);
  background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.03));
  border:1px solid var(--ac-border,rgba(255,255,255,.22));border-bottom-width:3px;border-radius:5px}
.ac-set-key:hover{border-color:var(--ac-red2,#ff2a1f)}
.ac-set-key.listening{background:var(--ac-red,#e10600);border-color:transparent;color:#fff;
  animation:ac-set-pulse .8s ease-in-out infinite alternate}
@keyframes ac-set-pulse{from{filter:brightness(.85)}to{filter:brightness(1.25)}}
.ac-set-note{font-size:12.5px;color:var(--ac-muted,rgba(242,242,242,.62));line-height:1.5;margin:14px 2px 0}
.ac-set-note b{color:var(--ac-text,#f2f2f2)}
.ac-set-foot{flex:none;display:flex;align-items:center;gap:14px;padding:16px 28px;
  border-top:1px solid var(--ac-border,rgba(255,255,255,.12))}
.ac-set-hint{font-size:12px;color:var(--ac-muted,rgba(242,242,242,.62));letter-spacing:.04em}
.ac-set-hint kbd{font:inherit;font-weight:800;color:var(--ac-text,#f2f2f2);
  border:1px solid rgba(255,255,255,.25);border-bottom-width:2px;border-radius:4px;padding:1px 6px}
.ac-set-foot .ac-btn{margin-left:auto}
.ac-set-danger{margin-left:0!important}
.ac-set-danger.armed{background:var(--ac-red,#e10600)!important;color:#fff}
@media (max-width:680px){
  .ac-set{padding:0}.ac-set-card{height:100%;clip-path:none}
  .ac-set-body{flex-direction:column}
  .ac-set-tabs{width:auto;flex-direction:row;overflow-x:auto;padding:10px 12px 0;border-right:0}
  .ac-set-tab{white-space:nowrap;padding:10px 14px}
  .ac-set-panels{padding:6px 18px 18px}
  .ac-set-row{flex-wrap:wrap;gap:10px}
  .ac-set-sliderwrap{width:100%}
  .ac-set-title{font-size:26px}
  .ac-set-hint{display:none}
}
`;

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

let current = null; // { teardown } of the live mount, if any

export function mount(rootEl, game) {
  unmount();
  if (!rootEl || !game) return { unmount };
  const s = ensureSettings(game);

  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = el('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const overlay = el('div', 'ac-set');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Settings');
  const card = el('div', 'ac-set-card ac-panel');
  overlay.appendChild(card);

  // Header
  const head = el('div', 'ac-set-head');
  const headText = el('div');
  headText.appendChild(el('div', 'ac-set-kicker', 'Web-AC'));
  const title = el('h1', 'ac-set-title ac-title');
  title.append('Set', Object.assign(el('em'), { textContent: 'tings' }));
  headText.appendChild(title);
  const saved = el('div', 'ac-set-saved', 'Saved ✓');
  head.append(headText, saved);
  card.appendChild(head);

  const body = el('div', 'ac-set-body');
  const tabBar = el('div', 'ac-set-tabs');
  tabBar.setAttribute('role', 'tablist');
  tabBar.setAttribute('aria-label', 'Settings sections');
  const panelsWrap = el('div', 'ac-set-panels');
  body.append(tabBar, panelsWrap);
  card.appendChild(body);

  // Footer
  const foot = el('div', 'ac-set-foot');
  const hint = el('div', 'ac-set-hint');
  hint.append(Object.assign(el('kbd'), { textContent: 'Esc' }), ' back · changes save automatically');
  const backBtn = el('button', 'ac-btn primary', '← Back');
  backBtn.type = 'button';
  foot.append(hint, backBtn);
  card.appendChild(foot);

  // --- commit pipeline: every change goes through here --------------------
  let savedTimer = 0;
  function commit() {
    try { saveSettings(s); } catch { /* persistence must never break the UI */ }
    try { game.applySettings?.(); } catch { /* game-side hook */ }
    try { game.events?.emit?.('settings:changed', s); } catch { /* bus */ }
    saved.classList.add('on');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => saved.classList.remove('on'), 1400);
  }

  // --- control builders ----------------------------------------------------
  function row(name, desc, control) {
    const r = el('div', 'ac-set-row');
    const lab = el('div', 'ac-set-lab');
    lab.appendChild(el('div', 'ac-set-name', name));
    if (desc) lab.appendChild(el('div', 'ac-set-desc', desc));
    r.append(lab, control);
    return r;
  }
  const sect = (text) => el('div', 'ac-set-sect', text);

  function toggle(get, set, label) {
    const b = el('button', 'ac-set-toggle');
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-label', label);
    const sync = () => {
      const on = !!get();
      b.setAttribute('aria-checked', String(on));
      b.textContent = on ? 'On' : 'Off';
    };
    b.addEventListener('click', () => { set(!get()); sync(); commit(); });
    sync();
    return b;
  }

  function slider({ min, max, step, get, set, format, label }) {
    const wrap = el('div', 'ac-set-sliderwrap');
    const input = el('input', 'ac-set-slider');
    input.type = 'range';
    input.min = min; input.max = max; input.step = step;
    input.setAttribute('aria-label', label);
    const val = el('div', 'ac-set-val');
    const sync = () => {
      const v = clamp(get(), min, max);
      input.value = v;
      input.style.setProperty('--fill', `${((v - min) / (max - min)) * 100}%`);
      val.innerHTML = format(get());
    };
    input.addEventListener('input', () => { set(parseFloat(input.value)); sync(); commit(); });
    wrap.append(input, val);
    sync();
    return wrap;
  }

  function select(options, get, set, label) {
    const sel = el('select', 'ac-set-select');
    sel.setAttribute('aria-label', label);
    for (const [id, text] of options) {
      const o = el('option', null, text);
      o.value = id;
      sel.appendChild(o);
    }
    sel.value = get();
    sel.addEventListener('change', () => { set(sel.value); commit(); });
    return sel;
  }

  function segmented(options, get, set, label) {
    const wrap = el('div', 'ac-set-seg');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', label);
    const btns = options.map(([id, text]) => {
      const b = el('button', null, text);
      b.type = 'button';
      b.addEventListener('click', () => { set(id); sync(); commit(); });
      wrap.appendChild(b);
      return [id, b];
    });
    const sync = () => {
      for (const [id, b] of btns) b.setAttribute('aria-pressed', String(get() === id));
    };
    sync();
    return wrap;
  }

  // --- panels ---------------------------------------------------------------
  const pct = (v) => `${Math.round(v * 100)}<small>%</small>`;
  let listening = null; // { action, btn, prevText } while rebinding
  const keyBtns = new Map();

  function stopListening(restore = true) {
    if (!listening) return;
    listening.btn.classList.remove('listening');
    if (restore) listening.btn.textContent = prettyKey(s.bindings[listening.action]);
    listening = null;
  }

  function buildPanels() {
    panelsWrap.textContent = '';
    keyBtns.clear();
    const panels = {};

    // Driving
    const driving = el('section', 'ac-set-panel');
    driving.append(
      sect('Assists'),
      row('ABS', 'Anti-lock braking — prevents wheel lock-up under heavy braking.',
        toggle(() => s.assists.abs, (v) => { s.assists.abs = v; }, 'ABS')),
      row('Traction Control', 'Limits wheelspin when accelerating out of corners.',
        toggle(() => s.assists.tc, (v) => { s.assists.tc = v; }, 'Traction control')),
      row('Automatic Gearbox', 'Off = manual shifting with the gear up / down keys.',
        toggle(() => s.assists.autoGear, (v) => { s.assists.autoGear = v; }, 'Automatic gearbox')),
      row('Stability Control', 'Helps catch slides. Higher is safer, lower is faster.',
        slider({
          min: 0, max: 1, step: 0.05, label: 'Stability control',
          get: () => s.assists.stability, set: (v) => { s.assists.stability = v; },
          format: pct,
        })),
      sect('Camera'),
      row('Default Camera', 'Camera used when a session starts. Cycle in-game with the camera key.',
        select(CAMERAS, () => s.camera, (v) => { s.camera = v; }, 'Default camera')),
      row('Field of View', 'Horizontal FOV. Higher feels faster but distorts edges.',
        slider({
          min: 50, max: 100, step: 1, label: 'Field of view',
          get: () => s.fov, set: (v) => { s.fov = Math.round(v); },
          format: (v) => `${Math.round(v)}<small>°</small>`,
        })),
    );
    panels.driving = driving;

    // Audio
    const audio = el('section', 'ac-set-panel');
    audio.append(
      sect('Volume'),
      row('Master Volume', 'Engine, tyres, wind and UI sounds.',
        slider({
          min: 0, max: 1, step: 0.01, label: 'Master volume',
          get: () => s.volume, set: (v) => { s.volume = v; }, format: pct,
        })),
      row('Music Volume', 'Menu music. Set to 0 to mute.',
        slider({
          min: 0, max: 1, step: 0.01, label: 'Music volume',
          get: () => s.musicVolume, set: (v) => { s.musicVolume = v; }, format: pct,
        })),
    );
    panels.audio = audio;

    // Graphics
    const graphics = el('section', 'ac-set-panel');
    graphics.append(
      sect('Rendering'),
      row('Quality', 'Shadows, reflections and scenery density. Lower it if the frame rate drops.',
        segmented(QUALITIES, () => s.quality, (v) => { s.quality = v; }, 'Graphics quality')),
      sect('Session Defaults'),
      row('Time of Day', 'Default lighting for new sessions.',
        select(TIMES, () => s.timeOfDay, (v) => { s.timeOfDay = v; }, 'Time of day')),
      row('Weather', 'Default conditions for new sessions. Rain reduces grip.',
        select(WEATHERS, () => s.weather, (v) => { s.weather = v; }, 'Weather')),
    );
    panels.graphics = graphics;

    // Controls
    const controls = el('section', 'ac-set-panel');
    controls.appendChild(sect('Keyboard Bindings'));
    for (const [action, label, desc] of BINDINGS) {
      const btn = el('button', 'ac-set-key', prettyKey(s.bindings[action]));
      btn.type = 'button';
      btn.setAttribute('aria-label', `Rebind ${label}, currently ${prettyKey(s.bindings[action])}`);
      btn.addEventListener('click', () => {
        if (listening?.action === action) { stopListening(); return; }
        stopListening();
        listening = { action, btn };
        btn.classList.add('listening');
        btn.textContent = 'Press a key…';
        btn.blur(); // keep Space/Enter from re-triggering the button
      });
      keyBtns.set(action, btn);
      controls.appendChild(row(label, desc, btn));
    }
    const resetBindBtn = el('button', 'ac-btn ac-set-danger', 'Reset Bindings');
    resetBindBtn.type = 'button';
    resetBindBtn.addEventListener('click', () => {
      stopListening(false);
      Object.assign(s.bindings, DEFAULT_BINDINGS);
      for (const [action, btn] of keyBtns) {
        btn.textContent = prettyKey(s.bindings[action]);
        btn.classList.remove('listening');
      }
      commit();
    });
    const note = el('p', 'ac-set-note');
    note.innerHTML = 'Click a key, then press the new one — <b>Esc</b> cancels. ' +
      'If the key is already used elsewhere, the two bindings swap. ' +
      'Gamepad and touch controls are always active and need no setup.';
    controls.append(row('Defaults', 'Restore the original WASD layout.', resetBindBtn), note);
    panels.controls = controls;

    // General
    const general = el('section', 'ac-set-panel');
    const resetAllBtn = el('button', 'ac-btn ac-set-danger', 'Reset All Settings');
    resetAllBtn.type = 'button';
    let armed = false;
    let armTimer = 0;
    resetAllBtn.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        resetAllBtn.classList.add('armed');
        resetAllBtn.textContent = 'Click again to confirm';
        armTimer = setTimeout(() => {
          armed = false;
          resetAllBtn.classList.remove('armed');
          resetAllBtn.textContent = 'Reset All Settings';
        }, 3000);
        return;
      }
      clearTimeout(armTimer);
      let fresh = null;
      try { fresh = resetSettings(); } catch { /* fall through to defaults below */ }
      if (isObj(fresh)) {
        // Copy into the live objects so references held elsewhere stay valid.
        const { assists, bindings, ...rest } = fresh;
        Object.assign(s, rest);
        if (isObj(assists)) Object.assign(s.assists, assists);
        if (isObj(bindings)) Object.assign(s.bindings, bindings);
      }
      ensureSettings(game);
      stopListening(false);
      buildPanels();
      showTab(activeTab);
      commit();
    });
    general.append(
      sect('Display'),
      row('Speed Units', 'Units shown on the HUD speedometer.',
        segmented(UNITS, () => s.units, (v) => { s.units = v; }, 'Speed units')),
      row('Show HUD', 'Speedometer, timing and position overlays while driving.',
        toggle(() => s.showHud, (v) => { s.showHud = v; }, 'Show HUD')),
      sect('Danger Zone'),
      row('Reset Everything', 'Assists, audio, graphics and bindings back to defaults.',
        resetAllBtn),
    );
    panels.general = general;

    for (const [id] of TABS) {
      panels[id].id = `ac-set-panel-${id}`;
      panels[id].setAttribute('role', 'tabpanel');
      panelsWrap.appendChild(panels[id]);
    }
    return panels;
  }

  // --- tabs ------------------------------------------------------------------
  let activeTab = 'driving';
  let panels = buildPanels();
  const tabBtns = new Map();
  function showTab(id) {
    activeTab = id;
    stopListening();
    for (const [tid, btn] of tabBtns) {
      btn.setAttribute('aria-selected', String(tid === id));
    }
    for (const [tid] of TABS) {
      if (panels[tid]) panels[tid].hidden = tid !== id;
    }
    panelsWrap.scrollTop = 0;
  }
  // buildPanels() replaces panel nodes (reset-all); keep the map fresh.
  const rebuild = buildPanels;
  buildPanels = () => { panels = rebuild(); return panels; };

  for (const [id, label] of TABS) {
    const b = el('button', 'ac-set-tab', label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', `ac-set-panel-${id}`);
    b.addEventListener('click', () => showTab(id));
    tabBar.appendChild(b);
    tabBtns.set(id, b);
  }
  showTab(activeTab);

  // --- navigation / keyboard -------------------------------------------------
  let gone = false;
  function goBack() {
    if (gone) return;
    gone = true;
    unmount();
    if (typeof game.openMenu === 'function') game.openMenu();
    else game.toMenu?.();
  }
  backBtn.addEventListener('click', goBack);

  function onKeyDown(e) {
    // Modal screen: don't let keys leak through to the game underneath.
    e.stopPropagation();
    if (listening) {
      e.preventDefault();
      const { action, btn } = listening;
      if (e.code === 'Escape' && action !== 'pause') { stopListening(); return; }
      if (!e.code) { stopListening(); return; }
      // Swap with whichever action currently owns this key (no duplicates).
      const other = Object.keys(s.bindings).find(
        (a) => a !== action && s.bindings[a] === e.code,
      );
      if (other) {
        s.bindings[other] = s.bindings[action];
        const ob = keyBtns.get(other);
        if (ob) ob.textContent = prettyKey(s.bindings[other]);
      }
      s.bindings[action] = e.code;
      btn.classList.remove('listening');
      btn.textContent = prettyKey(e.code);
      btn.setAttribute('aria-label', `Rebind ${action}, currently ${prettyKey(e.code)}`);
      listening = null;
      commit();
      return;
    }
    if (e.code === 'Escape' || e.key === 'Escape') {
      // First Esc just leaves a focused dropdown; second one goes back.
      if (document.activeElement?.tagName === 'SELECT') {
        document.activeElement.blur();
        return;
      }
      e.preventDefault();
      goBack();
    }
  }
  document.addEventListener('keydown', onKeyDown, true);

  rootEl.appendChild(overlay);
  tabBtns.get(activeTab)?.focus({ preventScroll: true });

  current = {
    teardown() {
      clearTimeout(savedTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      overlay.remove();
      document.getElementById(STYLE_ID)?.remove();
    },
  };
  return { unmount };
}

export function unmount() {
  if (!current) return;
  const { teardown } = current;
  current = null;
  teardown();
}
