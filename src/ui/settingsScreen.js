// src/ui/settingsScreen.js — WEB-AC Options screen, stock Assetto Corsa
// launcher clone (recon/ui/settings-controls-graphics.md + settings-deep.md,
// screenshots settings-01/06/07/08): dark backdrop, left red-square icon
// rail with the white-gear Options tile selected/offset, light "Options"
// title + "Video | Sound | Controls | more", icon sub-rail
// (Video/Audio/Controls/Realism/General — Realism takes Profile's slot, as
// WEB-AC has no profile fields but does have assists), translucent-black
// panel, hairline rows with the control LEFT of its label, solid-red
// dropdowns/checkboxes, red-fill sliders with white bar thumb + value text
// right of the track. Square corners everywhere except the panel (~6px).
//
// DOM only, no three.js. Injects its own <style> (ac-set-* classes) and
// removes it on unmount. Only fields that exist in src/core/settings.js are
// exposed — no fake AC rows (resolution/MSAA/FFB/…) that would not persist.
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

// Assists presets (AC Drive-setup Realism tabs: Custom | Gamer | Racer |
// Pro), mapped onto the only assists fields WEB-AC persists
// {abs, tc, autoGear, stability}. AC's ABS/TC "Factory" has no boolean
// equivalent, so Pro approximates it as off. Custom is derived: any manual
// change that stops matching a preset selects it, exactly as in AC.
const ASSIST_PRESETS = [
  ['custom', 'Custom', null],
  ['gamer', 'Gamer', { abs: true, tc: true, autoGear: true, stability: 1 }],
  ['racer', 'Racer', { abs: true, tc: true, autoGear: false, stability: 0.5 }],
  ['pro', 'Pro', { abs: false, tc: false, autoGear: false, stability: 0 }],
];
function activePreset(a) {
  for (const [id, , v] of ASSIST_PRESETS) {
    if (v && a.abs === v.abs && a.tc === v.tc && a.autoGear === v.autoGear &&
        Math.abs(a.stability - v.stability) < 1e-9) return id;
  }
  return 'custom';
}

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

// Sub-rail (AC: Video/Audio/Controls/Profile/General; Realism for Profile).
const TABS = [
  ['video', 'Video'],
  ['audio', 'Audio'],
  ['controls', 'Controls'],
  ['realism', 'Realism'],
  ['general', 'General'],
];

// Inline stroke icons (white on the sub-rail, dark on the red main tiles).
const ICONS = {
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6"/><path d="M3.4 10.5h6M14.6 10.5h6M12 14.6V21"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 5H4a3 3 0 0 0 3.2 3M17 5h3a3 3 0 0 1-3.2 3M12 14v3M8.5 20h7M10 17h4l.6 3H9.4z"/>',
  film: '<rect x="4" y="5" width="16" height="14"/><path d="M8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  power: '<path d="M12 3v8"/><path d="M6.3 6.5a8 8 0 1 0 11.4 0"/>',
  video: '<rect x="3" y="5" width="18" height="12"/><path d="M9 21h6M12 17v4"/>',
  audio: '<path d="M6 4v16M12 4v16M18 4v16"/><rect x="3.8" y="8" width="4.4" height="3"/><rect x="9.8" y="13" width="4.4" height="3"/><rect x="15.8" y="6" width="4.4" height="3"/>',
  controls: '<circle cx="8" cy="12" r="5.5"/><circle cx="8" cy="12" r="1.6"/><path d="M13 8l6-3M14.5 13.5L20 17"/><circle cx="20" cy="5" r="1.8"/><circle cx="20" cy="17" r="1.8"/>',
  realism: '<path d="M4 19a9 9 0 1 1 16 0"/><path d="M12 15l4.5-6"/><circle cx="12" cy="15" r="1.6"/>',
  general: '<circle cx="9" cy="9" r="3"/><path d="M9 2.5v2.4M9 13.1v2.4M2.5 9h2.4M13.1 9h2.4M4.4 4.4l1.7 1.7M11.9 11.9l1.7 1.7M13.6 4.4l-1.7 1.7M6.1 11.9l-1.7 1.7"/><circle cx="17" cy="17" r="2.2"/><path d="M17 12.6v1.8M17 19.6v1.8M12.6 17h1.8M19.6 17h1.8"/>',
  speaker: '<path d="M4 10v4h3l5 4V6l-5 4z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/>',
  music: '<path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>',
};
function icon(name, cls) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  s.innerHTML = ICONS[name] || '';
  return s;
}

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
.ac-set{position:fixed;inset:0;z-index:60;display:flex;align-items:stretch;
  background:radial-gradient(130% 100% at 50% 38%,#2b3034 0%,#1b2126 46%,#10151a 78%,#0a0e12 100%);
  color:#fff;font-family:"Segoe UI",system-ui,-apple-system,sans-serif;
  padding:2.5vh 3.5vw;box-sizing:border-box;animation:ac-set-in .22s ease-out}
@keyframes ac-set-in{from{opacity:0}to{opacity:1}}
.ac-set *{box-sizing:border-box;border-radius:0}
.ac-set button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.ac-set button:focus-visible,.ac-set select:focus-visible,.ac-set input:focus-visible{
  outline:2px solid #fff;outline-offset:2px}
/* --- left main rail: logo, red tiles, Options title --- */
.ac-set-left{position:relative;flex:none;width:min(300px,26vw)}
.ac-set-logo{position:absolute;left:44%;top:0;transform:translateX(-50%);text-align:center;
  font-style:italic;font-weight:900;letter-spacing:.06em;line-height:.95;color:#fff;
  font-size:11px;white-space:nowrap}
.ac-set-logo b{display:block;font-size:34px;color:#c00000;letter-spacing:-.04em;
  text-shadow:2px 0 0 rgba(255,255,255,.85)}
.ac-set-rail{position:absolute;right:26px;top:11%;display:flex;flex-direction:column;gap:3px}
.ac-set-tile{width:min(92px,11.5vh);height:min(92px,11.5vh);background:#c00000;
  display:flex;align-items:center;justify-content:center;position:relative}
.ac-set-tile svg{width:52%;height:52%;fill:none;stroke:#5a0d10;stroke-width:1.5;
  stroke-linecap:square}
.ac-set-tile.sel{transform:translateX(26px)}
.ac-set-tile.sel svg{stroke:#fff;stroke-width:1.9}
.ac-set-tile.sel::after{content:"";position:absolute;right:-11px;top:50%;
  transform:translateY(-50%);border:6px solid transparent;border-left:6px solid #c00000}
.ac-set-opts{position:absolute;left:0;top:61%}
.ac-set-opts h1{margin:0;font-size:clamp(32px,4.2vw,54px);font-weight:300;letter-spacing:.01em;
  line-height:1}
.ac-set-opts p{margin:7px 0 0;font-size:12px;color:rgba(255,255,255,.85);white-space:nowrap}
.ac-set-saved{margin-top:14px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;
  color:#7ee787;opacity:0;transition:opacity .25s}
.ac-set-saved.on{opacity:1}
.ac-set-back{position:absolute;left:0;bottom:0;display:flex;align-items:center;gap:9px;
  text-align:left;padding:6px 0}
.ac-set-back .circ{width:30px;height:30px;flex:none;border:2px solid #fff;border-radius:50%;
  display:flex;align-items:center;justify-content:center;font-size:16px;line-height:1}
.ac-set-back b{display:block;font-size:17px;font-weight:400}
.ac-set-back span{display:block;font-size:11px;color:rgba(255,255,255,.75)}
.ac-set-back:hover b{text-decoration:underline}
/* --- sub-rail --- */
.ac-set-sub{flex:none;width:104px;display:flex;flex-direction:column;justify-content:center;
  gap:clamp(14px,4.5vh,44px);padding:12vh 14px 4vh 22px}
.ac-set-subtab{text-align:left;padding:0;color:#fff}
.ac-set-subtab svg{width:32px;height:32px;display:block;fill:none;stroke:#fff;
  stroke-width:1.6;stroke-linecap:square;margin-left:5px}
.ac-set-subtab i{display:block;height:11px;background:#3d4a52;margin:3px 0 4px}
.ac-set-subtab span{font-size:13.5px}
.ac-set-subtab[aria-selected="true"] i{background:#c00000}
.ac-set-subtab:hover span{text-decoration:underline}
/* --- panel --- */
.ac-set-panelwrap{flex:1;min-width:0;display:flex;flex-direction:column}
.ac-set-panel{flex:1;min-height:0;overflow-y:auto;background:rgba(10,12,14,.72);
  border-radius:6px;padding:26px clamp(20px,3.4vw,54px) 30px;scrollbar-width:thin;
  scrollbar-color:#c00000 transparent}
.ac-set-panel[hidden]{display:none}
.ac-set-panel h2{margin:0 0 18px;font-size:23px;font-weight:300}
.ac-set-toptabs{display:flex;gap:clamp(18px,3.4vw,58px);margin:-6px 0 20px;flex-wrap:wrap}
.ac-set-toptabs button{font-size:clamp(17px,1.7vw,23px);font-weight:300;
  color:#a8b0b5;padding:7px 16px}
.ac-set-toptabs button[aria-selected="true"]{color:#fff;background:rgba(0,0,0,.55)}
.ac-set-toptabs button:hover{color:#fff}
.ac-set-advisory{background:rgba(0,0,0,.6);border-radius:6px;padding:14px 20px;
  font-size:14.5px;line-height:1.45;margin:0 auto 22px;max-width:780px}
.ac-set-row{display:grid;grid-template-columns:minmax(190px,300px) 1fr;align-items:center;
  column-gap:26px;padding:11px 2px;border-bottom:1px solid rgba(255,255,255,.13);
  min-height:52px}
.ac-set-lab{min-width:0}
.ac-set-name{font-size:14.5px}
.ac-set-desc{font-size:11.5px;color:rgba(255,255,255,.55);margin-top:2px;line-height:1.35}
.ac-set-ctl{display:flex;align-items:center;gap:14px;min-width:0}
.ac-set-ctl.right{justify-content:flex-end}
/* red dropdown */
.ac-set-select{appearance:none;width:100%;background-color:#c00000;color:#fff;border:0;
  font:inherit;font-size:15px;padding:8px 34px 8px 12px;cursor:pointer;
  background-image:linear-gradient(45deg,transparent 50%,#fff 50%),
                   linear-gradient(135deg,#fff 50%,transparent 50%);
  background-position:calc(100% - 19px) 55%,calc(100% - 13px) 55%;
  background-size:6px 6px;background-repeat:no-repeat}
.ac-set-select option{background:#1d2226;color:#fff}
/* red checkbox: filled both states, white tick only when on */
.ac-set-check{flex:none;width:27px;height:27px;background:#c00000;color:#fff;
  font-size:19px;line-height:1;display:flex;align-items:center;justify-content:center;
  margin-left:auto}
.ac-set-check:hover{filter:brightness(1.2)}
/* red-fill slider, white bar thumb, value right of track */
.ac-set-slider{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:7px;
  cursor:pointer;background:linear-gradient(90deg,#bd0000 var(--fill,50%),#000 var(--fill,50%))}
.ac-set-slider::-webkit-slider-thumb{-webkit-appearance:none;width:6px;height:23px;
  background:#fff;cursor:grab}
.ac-set-slider::-moz-range-thumb{width:6px;height:23px;border:0;background:#fff;cursor:grab}
.ac-set-slider::-moz-range-track{height:7px;background:transparent}
.ac-set-val{flex:none;min-width:52px;text-align:right;font-size:14.5px;
  font-variant-numeric:tabular-nums}
.ac-set-iconcirc{flex:none;width:40px;height:40px;border:2px solid #fff;border-radius:50%;
  display:flex;align-items:center;justify-content:center}
.ac-set-iconcirc svg{width:22px;height:22px;fill:none;stroke:#fff;stroke-width:1.7;
  stroke-linecap:square}
/* controls */
.ac-set-inputmethod{display:flex;justify-content:flex-end;gap:4px;margin-bottom:14px;flex-wrap:wrap}
.ac-set-inputmethod small{width:100%;text-align:right;color:rgba(255,255,255,.65);
  font-size:11.5px;margin-bottom:2px}
.ac-set-inputmethod button{padding:9px 18px;font-size:13px;background:rgba(255,255,255,.06);
  color:rgba(255,255,255,.75)}
.ac-set-inputmethod button[aria-pressed="true"]{background:#c00000;color:#fff}
.ac-set-inputmethod button:disabled{cursor:default;opacity:.55}
.ac-set-pillrow{display:flex;gap:22px;border-bottom:1px solid rgba(255,255,255,.2);
  padding-bottom:10px;margin-bottom:6px;flex-wrap:wrap}
.ac-set-pillrow span{font-size:14.5px;padding:5px 14px;color:rgba(255,255,255,.8)}
.ac-set-pillrow span.on{background:#c00000;color:#fff}
.ac-set-key{width:100%;padding:8px 12px;text-align:left;font-size:14.5px;background:#222528;
  border:1px solid rgba(255,255,255,.18);color:#fff}
.ac-set-key:hover{border-color:#c00000}
.ac-set-key.listening{background:#c00000;border-color:transparent;
  animation:ac-set-pulse .8s ease-in-out infinite alternate}
@keyframes ac-set-pulse{from{filter:brightness(.85)}to{filter:brightness(1.25)}}
.ac-set-cols{display:grid;grid-template-columns:1fr 1fr;column-gap:44px}
.ac-set-cols .ac-set-row{grid-template-columns:minmax(120px,1fr) 1fr;column-gap:18px}
/* realism presets */
.ac-set-presets{display:flex;gap:2px;margin-bottom:8px;flex-wrap:wrap}
.ac-set-presets button{font-size:16px;font-weight:300;padding:8px 22px;
  background:rgba(255,255,255,.07);color:rgba(255,255,255,.85)}
.ac-set-presets button[aria-pressed="true"]{background:#c00000;color:#fff}
.ac-set-presets button:hover{color:#fff}
.ac-set-note{font-size:12.5px;color:rgba(255,255,255,.6);line-height:1.55;margin:16px 2px 0}
.ac-set-note b{color:#fff;font-weight:600}
.ac-set-redbtn{background:#c00000;color:#fff;font-size:14.5px;padding:9px 18px;width:100%}
.ac-set-redbtn:hover{filter:brightness(1.2)}
.ac-set-redbtn.armed{background:#fff;color:#c00000;font-weight:700}
.ac-set-foot{flex:none;display:flex;justify-content:space-between;gap:16px;
  padding:12px 4px 0;font-size:12px;color:rgba(255,255,255,.6)}
.ac-set-foot kbd{font:inherit;font-weight:700;color:#fff;border:1px solid rgba(255,255,255,.35);
  border-bottom-width:2px;padding:0 6px}
@media (max-width:1020px){.ac-set-cols{grid-template-columns:1fr}}
@media (max-width:860px){
  .ac-set{flex-direction:column;padding:14px}
  .ac-set-left{width:auto;height:64px}
  .ac-set-rail,.ac-set-logo{display:none}
  .ac-set-opts{top:0}.ac-set-opts h1{font-size:34px}
  .ac-set-back{left:auto;right:0;bottom:auto;top:0}
  .ac-set-sub{width:auto;flex-direction:row;overflow-x:auto;padding:8px 0;gap:22px;
    justify-content:flex-start}
  .ac-set-subtab svg{width:24px;height:24px}
  .ac-set-row{grid-template-columns:1fr;row-gap:7px}
  .ac-set-check{margin-left:0}
  .ac-set-foot{display:none}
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
  overlay.setAttribute('aria-label', 'Options');

  // --- left main rail (decorative tiles; Options selected) -----------------
  const left = el('div', 'ac-set-left');
  const logo = el('div', 'ac-set-logo');
  logo.append(Object.assign(el('b'), { textContent: 'AC' }), 'ASSETTO CORSA');
  const rail = el('div', 'ac-set-rail');
  rail.setAttribute('aria-hidden', 'true');
  for (const name of ['wheel', 'trophy', 'film', 'gear', 'power']) {
    const tile = el('div', 'ac-set-tile' + (name === 'gear' ? ' sel' : ''));
    tile.appendChild(icon(name));
    rail.appendChild(tile);
  }
  const opts = el('div', 'ac-set-opts');
  const saved = el('div', 'ac-set-saved', 'Saved ✓');
  opts.append(el('h1', null, 'Options'),
    el('p', null, 'Video | Sound | Controls | more'), saved);
  const backBtn = el('button', 'ac-set-back');
  backBtn.type = 'button';
  const backText = el('span');
  backText.append(el('b', null, 'Back'), el('span', null, 'return to main menu'));
  backBtn.append(el('span', 'circ', '←'), backText);
  left.append(logo, rail, opts, backBtn);

  // --- sub-rail + panel ------------------------------------------------------
  const sub = el('div', 'ac-set-sub');
  sub.setAttribute('role', 'tablist');
  sub.setAttribute('aria-label', 'Options sections');
  const panelWrap = el('div', 'ac-set-panelwrap');
  const foot = el('div', 'ac-set-foot');
  const hint = el('span');
  hint.append(Object.assign(el('kbd'), { textContent: 'Esc' }),
    ' back · changes save automatically and apply immediately');
  foot.append(hint, el('span', null, 'WEB-AC'));
  panelWrap.appendChild(foot);
  overlay.append(left, sub, panelWrap);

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

  // --- control builders (AC order: control left, label right) --------------
  function row(name, desc, control) {
    const r = el('div', 'ac-set-row');
    const lab = el('div', 'ac-set-lab');
    lab.appendChild(el('div', 'ac-set-name', name));
    if (desc) lab.appendChild(el('div', 'ac-set-desc', desc));
    r.append(control, lab);
    return r;
  }
  const ctl = (...kids) => {
    const c = el('div', 'ac-set-ctl');
    c.append(...kids);
    return c;
  };

  function checkbox(get, set, label, onChange) {
    const b = el('button', 'ac-set-check');
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-label', label);
    const sync = () => {
      b.setAttribute('aria-checked', String(!!get()));
      b.textContent = get() ? '✓' : '';
    };
    b.addEventListener('click', () => { set(!get()); sync(); onChange?.(); commit(); });
    sync();
    return ctl(b);
  }

  function slider({ min, max, step, get, set, format, label, onChange, iconName }) {
    const input = el('input', 'ac-set-slider');
    input.type = 'range';
    input.min = min; input.max = max; input.step = step;
    input.setAttribute('aria-label', label);
    const val = el('div', 'ac-set-val');
    const sync = () => {
      const v = clamp(get(), min, max);
      input.value = v;
      input.style.setProperty('--fill', `${((v - min) / (max - min)) * 100}%`);
      val.textContent = format(get());
    };
    input.addEventListener('input', () => {
      set(parseFloat(input.value)); sync(); onChange?.(); commit();
    });
    sync();
    if (!iconName) return ctl(input, val);
    const circ = el('span', 'ac-set-iconcirc');
    circ.appendChild(icon(iconName));
    return ctl(circ, input, val);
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
    return ctl(sel);
  }

  // --- panels ---------------------------------------------------------------
  let listening = null; // { action, btn } while rebinding
  const keyBtns = new Map();
  let videoTab = 'display';

  function stopListening(restore = true) {
    if (!listening) return;
    listening.btn.classList.remove('listening');
    if (restore) listening.btn.textContent = prettyKey(s.bindings[listening.action]);
    listening = null;
  }

  function buildPanels() {
    for (const n of panelWrap.querySelectorAll('.ac-set-panel')) n.remove();
    keyBtns.clear();
    const panels = {};
    const panel = (id) => {
      const p = el('section', 'ac-set-panel');
      p.id = `ac-set-panel-${id}`;
      p.setAttribute('role', 'tabpanel');
      panels[id] = p;
      return p;
    };

    // Video — AC top tabs Display | View (Effects/Reflections rows have no
    // persisted WEB-AC equivalent, so they are not faked).
    const video = panel('video');
    const vTabs = el('div', 'ac-set-toptabs');
    vTabs.setAttribute('role', 'tablist');
    vTabs.setAttribute('aria-label', 'Video');
    const vBodies = {};
    for (const [id, label] of [['display', 'Display'], ['view', 'View']]) {
      const b = el('button', null, label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => {
        videoTab = id;
        for (const [tid, tb] of Object.entries(vBodies)) {
          tb.btn.setAttribute('aria-selected', String(tid === id));
          tb.body.hidden = tid !== id;
        }
      });
      vTabs.appendChild(b);
      vBodies[id] = { btn: b, body: el('div') };
    }
    const advisory = el('p', 'ac-set-advisory',
      'Quality drives shadows, reflections and scenery density in one ' +
      'step, like World detail and Shadow Resolution combined. Lower it ' +
      'if the framerate drops; changes apply immediately.');
    vBodies.display.body.append(
      advisory,
      row('Quality', 'Low / Medium / High / Ultra.',
        slider({
          min: 0, max: QUALITIES.length - 1, step: 1, label: 'Quality',
          get: () => Math.max(0, QUALITIES.findIndex(([id]) => id === s.quality)),
          set: (v) => { s.quality = QUALITIES[Math.round(v)][0]; },
          format: () => QUALITIES.find(([id]) => id === s.quality)?.[1] ?? '',
        })),
      row('Time of Day', 'Default lighting for new sessions.',
        select(TIMES, () => s.timeOfDay, (v) => { s.timeOfDay = v; }, 'Time of day')),
      row('Weather', 'Default conditions for new sessions. Rain reduces grip.',
        select(WEATHERS, () => s.weather, (v) => { s.weather = v; }, 'Weather')),
    );
    vBodies.view.body.append(
      row('Field of View', 'Camera FOV in degrees.',
        slider({
          min: 40, max: 120, step: 1, label: 'Field of view',
          get: () => s.fov, set: (v) => { s.fov = Math.round(v); },
          format: (v) => `${Math.round(v)}°`,
        })),
      row('Default Camera', 'Camera used when a session starts.',
        select(CAMERAS, () => s.camera, (v) => { s.camera = v; }, 'Default camera')),
      row('Units', '', select(UNITS, () => s.units, (v) => { s.units = v; }, 'Units')),
      row('Show HUD', 'Speedometer, timing and position overlays while driving.',
        checkbox(() => s.showHud, (v) => { s.showHud = v; }, 'Show HUD')),
    );
    for (const [id, { btn, body }] of Object.entries(vBodies)) {
      btn.setAttribute('aria-selected', String(id === videoTab));
      body.hidden = id !== videoTab;
    }
    video.append(vTabs, vBodies.display.body, vBodies.view.body);

    // Audio — circled-icon rows, 0–1 sliders with decimal readout (AC style).
    const audio = panel('audio');
    const dec = (v) => String(Math.round(v * 100) / 100);
    audio.append(
      el('h2', null, 'Audio'),
      row('Master volume', 'Engine, tyres, wind and UI sounds.',
        slider({
          min: 0, max: 1, step: 0.01, label: 'Master volume', iconName: 'speaker',
          get: () => s.volume, set: (v) => { s.volume = v; }, format: dec,
        })),
      row('UI music and video cutscenes', 'Menu music. Set to 0 to mute.',
        slider({
          min: 0, max: 1, step: 0.01, label: 'Music volume', iconName: 'music',
          get: () => s.musicVolume, set: (v) => { s.musicVolume = v; }, format: dec,
        })),
    );

    // Controls — input-method segmented control + Main Controls pill, then
    // click-to-bind slots ("waiting for input", as in AC).
    const controls = panel('controls');
    const method = el('div', 'ac-set-inputmethod');
    method.appendChild(el('small', null, 'input method'));
    for (const [label, active] of [
      ['wheel / custom', false], ['xbox 360 gamepad', false], ['keyboard / mouse', true],
    ]) {
      const b = el('button', null, label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(active));
      if (!active) {
        b.disabled = true;
        b.title = 'Gamepad and touch are always active and need no setup';
      }
      method.appendChild(b);
    }
    const pills = el('div', 'ac-set-pillrow');
    pills.append(el('span', 'on', 'Main Controls'),
      el('span', null, 'Shifters'), el('span', null, 'Secondary'),
      el('span', null, 'Advanced'));
    const cols = el('div', 'ac-set-cols');
    for (const [action, label, desc] of BINDINGS) {
      const btn = el('button', 'ac-set-key', prettyKey(s.bindings[action]));
      btn.type = 'button';
      btn.setAttribute('aria-label',
        `Rebind ${label}, currently ${prettyKey(s.bindings[action])}`);
      btn.addEventListener('click', () => {
        if (listening?.action === action) { stopListening(); return; }
        stopListening();
        listening = { action, btn };
        btn.classList.add('listening');
        btn.textContent = 'waiting for input';
        btn.blur(); // keep Space/Enter from re-triggering the button
      });
      keyBtns.set(action, btn);
      cols.appendChild(row(label, desc, ctl(btn)));
    }
    const resetBindBtn = el('button', 'ac-set-redbtn', 'Reset Bindings');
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
    const cNote = el('p', 'ac-set-note');
    cNote.innerHTML = 'Click a slot, then press the new key — <b>Esc</b> cancels. ' +
      'If the key is already used elsewhere, the two bindings swap. ' +
      'Gamepad and touch controls are always active.';
    controls.append(method, pills, cols,
      row('Defaults', 'Restore the original WASD layout.', ctl(resetBindBtn)), cNote);

    // Realism — preset tabs + assists rows; manual change → Custom.
    const realism = panel('realism');
    const presetBar = el('div', 'ac-set-presets');
    presetBar.setAttribute('role', 'group');
    presetBar.setAttribute('aria-label', 'Realism preset');
    const presetBtns = new Map();
    const syncPresets = () => {
      const cur = activePreset(s.assists);
      for (const [id, b] of presetBtns) {
        b.setAttribute('aria-pressed', String(id === cur));
      }
    };
    for (const [id, label, values] of ASSIST_PRESETS) {
      const b = el('button', null, label);
      b.type = 'button';
      if (values) {
        b.addEventListener('click', () => {
          Object.assign(s.assists, values);
          rebuild(); // re-sync every assists control from the preset
          commit();
          overlay.querySelector('.ac-set-presets button[aria-pressed="true"]')
            ?.focus({ preventScroll: true });
        });
      } else {
        b.title = 'Selected automatically when assists match no preset';
      }
      presetBar.appendChild(b);
      presetBtns.set(id, b);
    }
    syncPresets();
    const aCols = el('div', 'ac-set-cols');
    aCols.append(
      row('Automatic gearbox', 'Off = manual shifting with the gear keys.',
        checkbox(() => s.assists.autoGear, (v) => { s.assists.autoGear = v; },
          'Automatic gearbox', syncPresets)),
      row('ABS', 'Anti-lock braking — prevents wheel lock-up.',
        checkbox(() => s.assists.abs, (v) => { s.assists.abs = v; }, 'ABS', syncPresets)),
      row('Traction control', 'Limits wheelspin out of corners.',
        checkbox(() => s.assists.tc, (v) => { s.assists.tc = v; },
          'Traction control', syncPresets)),
      row('Stability control', 'Helps catch slides. Higher is safer.',
        slider({
          min: 0, max: 1, step: 0.05, label: 'Stability control', onChange: syncPresets,
          get: () => s.assists.stability, set: (v) => { s.assists.stability = v; },
          format: (v) => (v <= 0 ? 'Off' : `${Math.round(v * 100)}%`),
        })),
    );
    const rNote = el('p', 'ac-set-note',
      'Gamer: every assist on, full stability. Racer: ABS and traction ' +
      'control on, manual gearbox, 50% stability. Pro: assists off ' +
      '(AC\u2019s Factory ABS/TC approximated as off). Touching any row ' +
      'switches the preset to Custom.');
    realism.append(el('h2', null, 'Realism'), presetBar, aCols, rNote);

    // General — reset everything.
    const general = panel('general');
    const resetAllBtn = el('button', 'ac-set-redbtn', 'Reset All Settings');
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
      rebuild();
      commit();
    });
    general.append(
      el('h2', null, 'General'),
      row('Reset Everything', 'Assists, audio, video and bindings back to defaults.',
        ctl(resetAllBtn)),
      el('p', 'ac-set-note',
        'Settings are stored in this browser and applied immediately.'),
    );

    for (const [id] of TABS) panelWrap.insertBefore(panels[id], foot);
    return panels;
  }

  // --- tabs ------------------------------------------------------------------
  let activeTab = 'video';
  let panels = {};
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
    if (panels[id]) panels[id].scrollTop = 0;
  }
  function rebuild() {
    panels = buildPanels();
    showTab(activeTab);
  }

  for (const [id, label] of TABS) {
    const b = el('button', 'ac-set-subtab');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', `ac-set-panel-${id}`);
    b.append(icon(id), el('i'), el('span', null, label));
    b.addEventListener('click', () => showTab(id));
    sub.appendChild(b);
    tabBtns.set(id, b);
  }
  rebuild();

  // --- navigation / keyboard -------------------------------------------------
  let gone = false;
  function goBack() {
    if (gone) return;
    gone = true;
    unmount();
    if (typeof game.closeSettings === 'function') game.closeSettings();
    else if (typeof game.openMenu === 'function') game.openMenu();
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
