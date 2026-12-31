// src/ui/settingsScreen.js — WEB-AC Options screen, stock Assetto Corsa
// launcher clone (recon/ui/settings-controls-graphics.md + settings-deep.md,
// screenshots settings-01/06/07/08): dark backdrop, left red-square icon
// rail with the white-gear Options tile selected/offset, light "Options"
// title + "Video | Sound | Controls | more", icon sub-rail
// (Video/Audio/Controls/Profile/General as stock, plus Realism — WEB-AC
// has no Drive-setup screen to host assists), translucent-black panel at
// stock %-anchors (x34.5-89.5%), hairline rows with the control LEFT of
// its label, solid-red dropdowns/checkboxes, red-fill sliders with white
// bar thumb + value text right of the track. Square corners except panel.
//
// DOM only, no three.js. Injects its own <style> (ac-set-* classes) and
// removes it on unmount. Every row persists via src/core/settings.js;
// rows the renderer/input/game do not consume yet are noted in
// qa/reviewers/settings/REPORT.md.
//
// API (CONTRACT.md): mount(rootEl, game) -> { unmount() }, unmount().
// Every change mutates game.settings in place (preserving object identity
// for anything holding a reference), persists via saveSettings(), then
// game.applySettings?.() and game.events.emit('settings:changed', settings).
// Back / Esc: game.openMenu?.() if present, else game.toMenu().

import {
  saveSettings, resetSettings, validateSettings, DEFAULT_SETTINGS,
  ASSIST_PRESETS, assistPresetFor, applyAssistPreset,
} from '../core/settings.js';

// ---------------------------------------------------------------------------
// Option lists (mirror src/core/settings.js enums)
// ---------------------------------------------------------------------------

const UNITS = [['kmh', 'km/h'], ['mph', 'mph']];
const MODES = [['off', 'Off'], ['factory', 'Factory'], ['on', 'On']];
const LANGUAGES = [['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'],
  ['it', 'Italiano'], ['es', 'Español']];
const NATIONALITIES = ['', 'Hong Kong', 'China', 'United Kingdom', 'Germany',
  'Italy', 'France', 'Spain', 'Japan', 'Australia', 'United States', 'Canada',
  'Netherlands', 'Brazil', 'Finland'].map((n) => [n, n || '—']);

// Assists presets (AC Realism tabs: Custom | Gamer | Racer | Pro) come from
// ../core/settings.js — the single canonical matrix (round-3 FIDELITY
// #11/#12): Gamer stability 1.0 / Racer 0.5 / Pro 0, Pro keeps factory
// ABS/TC. applyAssistPreset() mutates settings.assists in place (full
// matrix + abs/tc booleans synced to mode !== 'off' + preset id) and
// assistPresetFor() derives Custom whenever the rows stop matching.
// ABS/TC stay tri-state Off/Factory/On here; booleans abs/tc sync to
// mode !== 'off' for game.js/physics. Default settings = Racer.
const PRESET_ORDER = ['custom', 'gamer', 'racer', 'pro'];
const presetLabel = (id) => (id === 'custom' ? 'Custom' : (ASSIST_PRESETS[id]?.label || id));

// Fixed session keys handled outside settings.bindings (camera rig + HUD
// apps read these KeyboardEvent.code values directly; input.js does not
// consume a binding for them yet), so the Controls tab lists them as a
// read-only reference instead of fake rebind slots.
const FIXED_KEYS = [
  ['Glance Left', 'Z', 'Hold — cockpit/camera look left (cameras.js self-listens KeyZ)'],
  ['Glance Right', 'X', 'Hold — look right (KeyX); Z + X together glance back'],
  ['Virtual Mirror', 'F11 / V', 'Toggle — F11 is the AC default, V is the browser-safe fallback'],
  ['Quick-Pit', 'M', 'Toggle the HUD quick-pit menu (apps.js toggleKey); M is also game Mute today'],
  ['Seat Adjust', 'U / O / I / K / Y', 'Hold U/O = fore/aft, I/K = up/down; Y resets — cockpit view only'],
];

// [action, label] per Controls panel (AC Main | Shifters | Secondary).
const BINDING_GROUPS = {
  main: [
    ['throttle', 'Throttle'], ['brake', 'Brake'], ['left', 'Steer Left'],
    ['right', 'Steer Right'], ['gearUp', 'Gear Up'], ['gearDown', 'Gear Down'],
    ['clutch', 'Clutch'], ['handbrake', 'Handbrake'],
    ['lookLeft', 'Look Left'], ['lookRight', 'Look Right'],
    ['lookBack', 'Look Back'], ['headlights', 'Headlights'], ['horn', 'Horn'],
    ['camera', 'Change Camera'], ['reset', 'Reset Car'], ['pause', 'Pause'],
    ['photo', 'Photo Mode'],
  ],
  shifters: [
    ['gear1', 'Gear 1'], ['gear2', 'Gear 2'], ['gear3', 'Gear 3'],
    ['gear4', 'Gear 4'], ['gear5', 'Gear 5'], ['gear6', 'Gear 6'],
    ['gear7', 'Gear 7'], ['reverse', 'Reverse'],
  ],
  secondary: [
    ['pitLimiter', 'Pit Limiter'], ['kers', 'KERS activation'],
    ['drs', 'DRS activation'], ['brakeBalanceFront', 'Brake Balance Front'],
    ['brakeBalanceRear', 'Brake Balance Rear'], ['turboUp', 'Turbo Pressure +'],
    ['turboDown', 'Turbo Pressure −'], ['absUp', 'ABS Level +'],
    ['absDown', 'ABS Level −'], ['tcUp', 'Traction Control Level +'],
    ['tcDown', 'Traction Control Level −'], ['engineBrakeUp', 'Engine Brake Level +'],
    ['engineBrakeDown', 'Engine Brake Level −'],
    ['mgukRecoveryUp', 'MGU-K Recovery Level +'],
    ['mgukRecoveryDown', 'MGU-K Recovery Level −'],
    ['mgukDeliveryUp', 'MGU-K Delivery Mode +'],
    ['mgukDeliveryDown', 'MGU-K Delivery Mode −'],
    ['mguhUp', 'MGU-H Mode +'], ['mguhDown', 'MGU-H Mode −'],
  ],
};
const BINDINGS = Object.values(BINDING_GROUPS).flat();
const DEFAULT_BINDINGS = DEFAULT_SETTINGS.bindings;

// Sub-rail (AC: Video/Audio/Controls/Profile/General; Realism kept as an
// extra tab — WEB-AC has no Drive-setup screen to host assists).
const TABS = [
  ['video', 'Video'],
  ['audio', 'Audio'],
  ['controls', 'Controls'],
  ['profile', 'Profile'],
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
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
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

/** Fill any missing/invalid fields of game.settings from the schema
 *  defaults, mutating in place so existing references stay valid. Unknown
 *  live keys (e.g. photoMode's) are preserved. */
function ensureSettings(game) {
  if (!isObj(game.settings)) game.settings = {};
  const s = game.settings;
  const cleaned = validateSettings(s);
  for (const [k, v] of Object.entries(cleaned)) {
    if (isObj(v) && isObj(s[k])) Object.assign(s[k], v);
    else s[k] = v;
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
  padding:0;box-sizing:border-box;animation:ac-set-in .22s ease-out}
@keyframes ac-set-in{from{opacity:0}to{opacity:1}}
.ac-set *{box-sizing:border-box;border-radius:0}
.ac-set button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.ac-set button:focus-visible,.ac-set select:focus-visible,.ac-set input:focus-visible{
  outline:2px solid #fff;outline-offset:2px}
/* --- left main rail: logo, red tiles, Options title --- */
.ac-set-left{position:relative;flex:none;width:26.5vw}
.ac-set-logo{position:absolute;left:15.75vw;top:6vh;transform:translateX(-50%);text-align:center;
  font-style:italic;font-weight:900;letter-spacing:.06em;line-height:.95;color:#fff;
  font-size:11px;white-space:nowrap}
.ac-set-logo b{display:block;font-size:2.6vw;color:#c00000;letter-spacing:-.04em;
  text-shadow:2px 0 0 rgba(255,255,255,.85)}
.ac-set-rail{position:absolute;right:6.5vw;top:16vh;display:flex;flex-direction:column;gap:2.375vh}
.ac-set-tile{width:7.5vw;height:12.5vh;background:#c00000;
  display:flex;align-items:center;justify-content:center;position:relative}
.ac-set-tile svg{width:52%;height:52%;fill:none;stroke:#5a0d10;stroke-width:1.5;
  stroke-linecap:square}
.ac-set-tile.sel{transform:translateX(5.3vw)}
.ac-set-tile.sel svg{stroke:#fff;stroke-width:1.9}
.ac-set-tile.sel::after{content:"";position:absolute;right:-14px;top:50%;
  transform:translateY(-50%);border:7px solid transparent;border-left:7px solid #c00000}
.ac-set-opts{position:absolute;left:3.8vw;top:62vh}
.ac-set-opts h1{margin:0;font-size:3.75vw;font-weight:300;letter-spacing:.01em;
  line-height:1}
.ac-set-opts p{margin:7px 0 0;font-size:clamp(11px,.83vw,16px);color:rgba(255,255,255,.85);white-space:nowrap}
.ac-set-saved{display:none}
.ac-set-saved.on{opacity:1}
.ac-set-back{position:absolute;left:3.8vw;bottom:3vh;display:flex;align-items:center;gap:9px;
  text-align:left;padding:6px 0}
.ac-set-back .circ{width:30px;height:30px;flex:none;border:2px solid #fff;border-radius:50%;
  display:flex;align-items:center;justify-content:center;font-size:16px;line-height:1}
.ac-set-back b{display:block;font-size:17px;font-weight:400}
.ac-set-back span{display:block;font-size:11px;color:rgba(255,255,255,.75)}
.ac-set-back:hover b{text-decoration:underline}
/* --- sub-rail --- */
.ac-set-sub{flex:none;width:6vw;display:flex;flex-direction:column;justify-content:flex-start;
  gap:0;padding:36vh 0 0 0}
.ac-set-subtab{text-align:left;padding:0;color:#fff;height:9.5vh}
.ac-set-subtab svg{width:1.875vw;height:1.875vw;min-width:22px;min-height:22px;display:block;fill:none;stroke:#fff;
  stroke-width:1.6;stroke-linecap:square;margin-left:5px}
.ac-set-subtab i{display:block;height:11px;background:#3d4a52;margin:3px 0 4px}
.ac-set-subtab span{font-size:clamp(12px,1.04vw,20px)}
.ac-set-subtab[aria-selected="true"] i{background:#c00000}
.ac-set-subtab:hover span{text-decoration:underline}
/* --- panel --- */
.ac-set-panelwrap{position:absolute;left:34.5vw;width:55vw;top:3vh;height:90vh;display:flex;flex-direction:column}
.ac-set-panel{flex:1;min-height:0;overflow-y:auto;background:rgba(10,12,14,.72);
  border-radius:9px;padding:2.4vh 2.8vw 3vh;scrollbar-width:thin;
  scrollbar-color:#c00000 transparent}
.ac-set-panel[hidden]{display:none}
.ac-set-panel h2{margin:0 0 1.2vh;font-size:1.6vw;font-weight:300}
.ac-set-toptabs{display:flex;gap:1.6vw;margin:0 0 1.6vh;flex-wrap:wrap}
.ac-set-toptabs button{font-size:1.6vw;font-weight:300;
  color:#a8b0b5;padding:.6vh .8vw}
.ac-set-toptabs button[aria-selected="true"]{color:#fff;background:rgba(0,0,0,.55)}
.ac-set-toptabs button:hover{color:#fff}
.ac-set-advisory{background:rgba(0,0,0,.6);border-radius:9px;padding:1.3vh 1vw;
  font-size:clamp(12px,.94vw,18px);line-height:1.35;margin:0 auto 2vh;max-width:40.6vw}
.ac-set-row{display:grid;grid-template-columns:minmax(0,19vw) 1fr;align-items:center;
  column-gap:2.6vw;padding:.8vh 2px;border-bottom:1px solid rgba(255,255,255,.13);
  min-height:6.2vh}
.ac-set-lab{min-width:0}
.ac-set-name{font-size:clamp(13px,1.1vw,21px)}
.ac-set-desc{font-size:11.5px;color:rgba(255,255,255,.55);margin-top:2px;line-height:1.35}
.ac-set-ctl{display:flex;align-items:center;gap:14px;min-width:0}
.ac-set-ctl.right{justify-content:flex-end}
/* red dropdown */
#ui-root .ac-set .ac-set-select{appearance:none;width:100%;height:3.7vh;min-height:30px;background-color:#c00000;color:#fff;border:0;
  font:inherit;font-size:clamp(13px,1.04vw,20px);padding:0 34px 0 12px;cursor:pointer;
  background-image:linear-gradient(45deg,transparent 50%,#fff 50%),
                   linear-gradient(135deg,#fff 50%,transparent 50%);
  background-position:calc(100% - 19px) 55%,calc(100% - 13px) 55%;
  background-size:6px 6px;background-repeat:no-repeat}
#ui-root .ac-set .ac-set-select option{background:#1d2226;color:#fff}
/* red checkbox: filled both states, white tick only when on */
#ui-root .ac-set .ac-set-check{flex:none;width:30px;height:30px;background:#c00000;color:#fff;
  font-size:19px;line-height:1;display:flex;align-items:center;justify-content:center;
  margin-left:auto}
#ui-root .ac-set .ac-set-check:hover{filter:brightness(1.2)}
/* red-fill slider, white bar thumb, value right of track */
#ui-root .ac-set .ac-set-slider{-webkit-appearance:none;appearance:none;flex:none;width:8.85vw;min-width:90px;height:7px;
  cursor:pointer;background:linear-gradient(90deg,#bd0000 var(--fill,50%),#000 var(--fill,50%))}
#ui-root .ac-set .ac-set-slider::-webkit-slider-runnable-track{height:7px;
  background:linear-gradient(90deg,#bd0000 var(--fill,50%),#000 var(--fill,50%))}
#ui-root .ac-set .ac-set-slider::-webkit-slider-thumb{-webkit-appearance:none;width:6px;height:23px;
  background:#fff;cursor:grab}
#ui-root .ac-set .ac-set-slider::-moz-range-thumb{width:6px;height:23px;border:0;background:#fff;cursor:grab}
#ui-root .ac-set .ac-set-slider::-moz-range-track{height:7px;background:transparent}
.ac-set-val{flex:none;min-width:2.7vw;text-align:right;font-size:clamp(13px,1vw,19px);
  font-variant-numeric:tabular-nums}
.ac-set-iconcirc{flex:none;width:2.5vw;height:2.5vw;min-width:34px;min-height:34px;border:2px solid #fff;border-radius:50%;
  display:flex;align-items:center;justify-content:center}
.ac-set-iconcirc svg{width:22px;height:22px;fill:none;stroke:#fff;stroke-width:1.7;
  stroke-linecap:square}
/* controls */
.ac-set-inputmethod{display:flex;justify-content:flex-end;gap:4px;margin-bottom:14px;flex-wrap:wrap}
.ac-set-inputmethod small{width:100%;text-align:right;color:rgba(255,255,255,.65);
  font-size:11.5px;margin-bottom:2px}
.ac-set-inputmethod button{padding:9px 18px;font-size:13px;background:rgba(255,255,255,.06);
  color:rgba(255,255,255,.75)}
#ui-root .ac-set .ac-set-inputmethod button[aria-pressed="true"]{background:#c00000;color:#fff}
.ac-set-inputmethod button:disabled{cursor:default;opacity:.55}
.ac-set-pillrow{display:flex;gap:22px;border-bottom:1px solid rgba(255,255,255,.2);
  padding-bottom:10px;margin-bottom:6px;flex-wrap:wrap}
.ac-set-pillrow button{font-size:clamp(13px,1vw,19px);padding:5px 14px;color:rgba(255,255,255,.8)}
#ui-root .ac-set .ac-set-pillrow button.on{background:#c00000;color:#fff}
#ui-root .ac-set .ac-set-key{width:100%;padding:8px 12px;text-align:left;font-size:14.5px;background:#222528;
  border:1px solid rgba(255,255,255,.18);color:#fff}
#ui-root .ac-set .ac-set-key:hover{border-color:#c00000}
#ui-root .ac-set .ac-set-key.listening{background:#c00000;border-color:transparent;
  animation:ac-set-pulse .8s ease-in-out infinite alternate}
/* read-only key reference chips (fixed session keys: glance/mirror/pit/seat) */
.ac-set-keyref{display:inline-flex;align-items:center;justify-content:center;
  width:100%;min-height:34px;padding:8px 12px;text-align:center;font-size:14.5px;
  letter-spacing:.04em;background:#222528;border:1px dashed rgba(255,255,255,.22);
  color:#fff;font-variant-numeric:tabular-nums}
.ac-set-keyref.is-fixed{color:rgba(255,255,255,.9);cursor:default}
@keyframes ac-set-pulse{from{filter:brightness(.85)}to{filter:brightness(1.25)}}
.ac-set-cols{display:grid;grid-template-columns:1fr 1fr;column-gap:44px}
.ac-set-cols .ac-set-row{grid-template-columns:minmax(0,1fr) 1fr;column-gap:18px}
#ui-root .ac-set .ac-set-cols .ac-set-slider{flex:1;width:auto}
.ac-set-cols .ac-set-row{min-height:4.8vh;padding:.4vh 2px}
/* realism presets */
.ac-set-presets{display:flex;gap:2px;margin-bottom:8px;flex-wrap:wrap}
.ac-set-presets button{font-size:clamp(14px,1.25vw,24px);font-weight:300;padding:8px 22px;
  background:rgba(255,255,255,.07);color:rgba(255,255,255,.85)}
#ui-root .ac-set .ac-set-presets button[aria-pressed="true"]{background:#c00000;color:#fff}
.ac-set-presets button:hover{color:#fff}
.ac-set-note{font-size:12.5px;color:rgba(255,255,255,.6);line-height:1.55;margin:16px 2px 0}
.ac-set-note b{color:#fff;font-weight:600}
#ui-root .ac-set .ac-set-redbtn{background:#c00000;color:#fff;font-size:clamp(13px,1vw,19px);padding:9px 18px;width:100%}
#ui-root .ac-set .ac-set-text{width:100%;height:3.7vh;min-height:30px;background:#222528;color:#fff;
  border:1px solid rgba(255,255,255,.18);font:inherit;font-size:clamp(13px,1.04vw,20px);padding:0 12px}
#ui-root .ac-set .ac-set-redbtn:hover{filter:brightness(1.2)}
#ui-root .ac-set .ac-set-redbtn.armed{background:#fff;color:#c00000;font-weight:700}
.ac-set-foot{flex:none;display:flex;justify-content:space-between;gap:16px;
  padding:12px 4px 0;font-size:12px;color:rgba(255,255,255,.6)}
.ac-set-foot kbd{font:inherit;font-weight:700;color:#fff;border:1px solid rgba(255,255,255,.35);
  border-bottom-width:2px;padding:0 6px}
@media (max-width:1020px){.ac-set-cols{grid-template-columns:1fr}}
@media (max-width:860px){
  .ac-set{flex-direction:column;padding:14px}
  .ac-set-panelwrap{position:static;width:auto;height:auto;flex:1;min-height:0}
  .ac-set-subtab{height:auto}
  #ui-root .ac-set .ac-set-slider{flex:1;width:auto}
  .ac-set-left{width:auto;height:64px}
  .ac-set-rail,.ac-set-logo{display:none}
  .ac-set-opts{top:0}.ac-set-opts h1{font-size:34px}
  .ac-set-back{left:auto;right:0;bottom:auto;top:0}
  .ac-set-sub{width:auto;flex-direction:row;overflow-x:auto;padding:8px 0;gap:22px;
    justify-content:flex-start}
  .ac-set-subtab svg{width:24px;height:24px}
  .ac-set-row{grid-template-columns:1fr;row-gap:7px}
  #ui-root .ac-set .ac-set-check{margin-left:0}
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
  opts.append(el('h1', null, 'Options'),
    el('p', null, 'Video | Sound | Controls | more'));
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
    ' back · changes save automatically');
  foot.append(hint, el('span', null, 'WEB-AC'));
  panelWrap.appendChild(foot);
  overlay.append(left, sub, panelWrap);

  // --- commit pipeline: every change goes through here --------------------
  function commit() {
    // Keep the derived preset id in step with the rows before persisting;
    // settings.js re-derives it as well, so a stored id can never contradict
    // the matrix rows.
    try { if (isObj(s.assists)) s.assists.preset = assistPresetFor(s.assists); } catch { /* derive only */ }
    if (typeof game.applySettings === 'function') {
      // game.applySettings() owns persistence, audio bus sync and the
      // settings:changed emission. Do not duplicate those side effects here.
      try { game.applySettings(); } catch { /* game-side hook */ }
      return;
    }
    try { saveSettings(s); } catch { /* persistence must never break the UI */ }
    try { if (isObj(game.audio)) game.audio.muted = !!s.muted; } catch { /* audio bus */ }
    try { game._applyVolumes?.(); } catch { /* audio bus refresh */ }
    try { game.events?.emit?.('settings:changed', s); } catch { /* bus */ }
  }

  // --- control builders (AC order: control left, label right) --------------
  function row(name, desc, control) {
    const r = el('div', 'ac-set-row');
    const lab = el('div', 'ac-set-lab');
    lab.appendChild(el('div', 'ac-set-name', name));
    // desc is the honesty label: rows the engine does not consume yet say
    // so here instead of pretending (round-2 breadth, T8-A3).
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

  function select(options, get, set, label, onChange) {
    const sel = el('select', 'ac-set-select');
    sel.setAttribute('aria-label', label);
    for (const [id, text] of options) {
      const o = el('option', null, text);
      o.value = id;
      sel.appendChild(o);
    }
    sel.value = get();
    sel.addEventListener('change', () => { set(sel.value); commit(); onChange?.(); });
    return ctl(sel);
  }

  function discrete(options, get, set, label, onChange) {
    return slider({
      min: 0, max: options.length - 1, step: 1, label, onChange,
      get: () => Math.max(0, options.findIndex(([id]) => id === get())),
      set: (v) => set(options[Math.round(v)][0]),
      format: () => options.find(([id]) => id === get())?.[1] ?? '',
    });
  }
  function textInput(get, set, label) {
    const input = el('input', 'ac-set-text');
    input.type = 'text'; input.value = get() ?? ''; input.maxLength = 64;
    input.setAttribute('aria-label', label);
    input.addEventListener('input', () => { set(input.value); commit(); });
    return ctl(input);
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

  let controlsTab = 'main';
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
    const v = s.video;

    // Video — AC top tabs Display | Effects | View | Reflections, plus
    // CM Display/System extras and engine-backed rows (round-2 breadth
    // T8-A3). Rows that can act live do so via applyLiveVideo() below
    // (render scale, shadow toggle + map size, texture anisotropy, smoke
    // rate, skidmarks, camera rows); post quality/CSS fallback and
    // exposure are owned by Game.applyQuality()/applySettings(). Rows the
    // engine cannot honour yet carry a placeholder desc instead of faking
    // it. Everything persists through settings.video (schema in settings.js).
    const video = panel('video');
    const vTabs = el('div', 'ac-set-toptabs');
    vTabs.setAttribute('role', 'tablist');
    vTabs.setAttribute('aria-label', 'Video');
    const vBodies = {};
    for (const [id, label] of [['display', 'Display'], ['effects', 'Effects'],
      ['view', 'View'], ['reflections', 'Reflections']]) {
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
    const benchBtn = el('button', 'ac-set-redbtn', 'Start Benchmark');
    benchBtn.type = 'button';
    benchBtn.addEventListener('click', () => {
      benchBtn.disabled = true;
      benchBtn.textContent = 'Benchmarking…';
      let frames = 0; const t0 = performance.now();
      const tick = () => {
        frames++;
        if (performance.now() - t0 < 2000) requestAnimationFrame(tick);
        else {
          benchBtn.disabled = false;
          benchBtn.textContent = `Start Benchmark — ${Math.round(frames / 2)} FPS`;
        }
      };
      requestAnimationFrame(tick);
    });
    const QUALITY_BY_WORLD = { minimum: 'low', low: 'low', medium: 'medium', high: 'high', maximum: 'ultra' };
    // Live-apply for video rows. Runs after commit() (setTimeout 0 in the
    // setters) because game.applySettings()->applyQuality() resets pixel
    // ratio / shadow state from the quality tier; this re-asserts the
    // finer-grained video choices on top. PostFX quality and the canvas CSS
    // fallback are owned by Game.applyQuality()/applySettings(), so they are
    // deliberately not overridden here. Every step is guarded: menu backdrop
    // may have no particles/skidmarks yet, in which case the persisted value
    // is re-applied next settings visit.
    const applyLiveVideo = (opts = {}) => {
      try {
        // game.js applyQuality reads top-level settings.shadows.
        s.shadows = v.shadows;
        const r = game.renderer;
        if (r) {
          if (opts.renderScale) {
            const cap = { low: 0.6, medium: 1, high: 1.5, ultra: 2 }[s.quality] || 1;
            const base = Math.min(window.devicePixelRatio || 1, cap);
            r.setPixelRatio(Math.max(0.25, base * v.renderScale / 100));
            game.resize?.(true);
          }
        }
        if (opts.camera && game.cameraRig && typeof game.cameraRig.applySettings === 'function') {
          game.cameraRig.applySettings(s);
        }
        if ((opts.shadows || opts.anisotropic) && game.scene?.traverse) {
          const px = { low: 512, medium: 1024, high: 2048, ultra: 4096 }[v.shadowResolution];
          game.scene.traverse((o) => {
            if (opts.shadows && o.isLight && o.shadow) {
              if (px && o.shadow.mapSize.x !== px) {
                o.shadow.mapSize.set(px, px);
                if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
              }
            }
            if (opts.anisotropic && o.material) {
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              for (const m of mats) {
                if (m.map && m.map.anisotropy !== v.anisotropic) {
                  m.map.anisotropy = v.anisotropic; m.map.needsUpdate = true;
                }
              }
            }
          });
          if (opts.shadows && r) {
            r.shadowMap.enabled = v.shadows && s.quality !== 'low';
            r.shadowMap.needsUpdate = true;
          }
        }
        if (opts.smoke && game.particles) {
          game.particles.rateScale = { off: 0, low: 0.36, medium: 0.62,
            high: 1, maximum: 1.28 }[v.smoke] ?? 0.62;
        }
        if (opts.skidmarks && game.skidmarks) {
          const on = v.skidmarks !== 'off';
          game.skidmarks.marksEnabled = on;
          if (game.skidmarks.group) game.skidmarks.group.visible = on;
          game.skidmarks.markLifetimeS = v.skidmarkLifetime;
        }
      } catch { /* live-apply must never break the settings UI */ }
    };
    const live = (opts) => () => setTimeout(() => applyLiveVideo(opts), 0);
    // Restore persisted live choices (shadows/smoke/skidmarks).
    setTimeout(() => applyLiveVideo(
      { smoke: true, skidmarks: true }), 0);
    vBodies.display.body.append(
      el('p', 'ac-set-advisory',
        'We advise you to check your video card control panel and set all ' +
        'anti-aliasing and anisotropic filtering settings to "let the ' +
        'application decide" or "use application settings" in order to not ' +
        'experience low framerates with Assetto Corsa. Use only the game\'s ' +
        'anti-aliasing and anisotropic filtering settings.'),
      row('Run benchmark with current settings', '', ctl(benchBtn)),
      row('Resolution', 'Placeholder — the browser window sets the real size; use Render scale below', select(
        [['native', 'Native'], ['1280x720', '1280 x 720'], ['1366x768', '1366 x 768'],
         ['1600x900', '1600 x 900'], ['1920x1080', '1920 x 1080'],
         ['2560x1440', '2560 x 1440'], ['3440x1440', '3440 x 1440']],
        () => v.resolution, (x) => { v.resolution = x; }, 'Resolution')),
      row('Rendering Mode', 'Placeholder — single screen only; triple/VR not supported yet', select(
        [['single', 'Single Screen'], ['triple', 'Triple Screen'],
         ['oculus', 'Oculus Rift'], ['openvr', 'OpenVR']],
        () => v.renderingMode, (x) => { v.renderingMode = x; }, 'Rendering Mode')),
      row('Fullscreen Rendering', 'Applies immediately (browser fullscreen)',
        checkbox(() => v.fullscreen, (x) => {
          v.fullscreen = x;
          try {
            if (x) document.documentElement.requestFullscreen?.();
            else if (document.fullscreenElement) document.exitFullscreen?.();
          } catch { /* fullscreen is best-effort */ }
        }, 'Fullscreen Rendering')),
      row('Vertical Sync', 'Placeholder — the browser compositor controls sync',
        checkbox(() => v.vsync, (x) => { v.vsync = x; }, 'Vertical Sync')),
      row('Framerate limit', 'Placeholder — not enforced by the render loop yet', slider({
        min: 0, max: 240, step: 10, label: 'Framerate limit',
        get: () => v.framerateLimit, set: (x) => { v.framerateLimit = Math.round(x); },
        format: (x) => (x <= 0 ? 'Off' : `${Math.round(x)} FPS`),
      })),
      row('Anisotropic Filtering', 'Applies to loaded track/car textures', discrete(
        [[0, 'Off'], [2, '2x'], [4, '4x'], [8, '8x'], [16, '16x']],
        () => v.anisotropic, (x) => { v.anisotropic = x; },
        'Anisotropic Filtering', live({ anisotropic: true }))),
      row('Anti-Aliasing Samples', 'Placeholder — MSAA is fixed when the WebGL context is created', discrete(
        [[0, 'Off'], [2, '2x'], [4, '4x'], [8, '8x']],
        () => v.msaa, (x) => { v.msaa = x; }, 'Anti-Aliasing Samples')),
      row('World detail', '', discrete(
        [['minimum', 'Minimum'], ['low', 'Low'], ['medium', 'Medium'],
         ['high', 'High'], ['maximum', 'Maximum']],
        () => v.worldDetail,
        (x) => { v.worldDetail = x; s.quality = QUALITY_BY_WORLD[x]; },
        'World detail')),
      row('Shadow Resolution', '512 / 1024 / 2048 / 4096 px shadow map, applies live', discrete(
        [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']],
        () => v.shadowResolution, (x) => { v.shadowResolution = x; },
        'Shadow Resolution', live({ shadows: true }))),
      row('Shadows', 'Master shadow toggle (off at Low world detail regardless)',
        checkbox(() => v.shadows, (x) => { v.shadows = x; s.shadows = x; },
          'Shadows', live({ shadows: true }))),
      row('Render scale', 'Multiplies the quality-tier pixel ratio', slider({
        min: 50, max: 200, step: 5, label: 'Render scale',
        get: () => v.renderScale, set: (x) => { v.renderScale = Math.round(x); },
        format: (x) => `${Math.round(x)}%`, onChange: live({ renderScale: true }),
      })),
      row('Refresh rate', 'Placeholder — the display/browser sets the real rate', select(
        [['0', 'Display default'], ['60', '60 Hz'], ['75', '75 Hz'],
         ['120', '120 Hz'], ['144', '144 Hz'], ['165', '165 Hz'], ['240', '240 Hz']],
        () => String(v.refreshRateHz),
        (x) => { v.refreshRateHz = parseInt(x, 10) || 0; }, 'Refresh rate')),
      row('Fix resolution automatically', 'Placeholder (Content Manager row)',
        checkbox(() => v.fixResolutionAutomatically,
          (x) => { v.fixResolutionAutomatically = x; },
          'Fix resolution automatically')),
      row('Max. frame latency', 'Placeholder (Content Manager row)', discrete(
        [[0, 'Auto'], [1, '1 frame'], [2, '2 frames'], [3, '3 frames']],
        () => v.maxFrameLatency, (x) => { v.maxFrameLatency = x; },
        'Max. frame latency')),
      row('Mip LOD bias', 'Placeholder (Content Manager row)', slider({
        min: -2, max: 2, step: 0.1, label: 'Mip LOD bias',
        get: () => v.mipLodBias, set: (x) => { v.mipLodBias = Math.round(x * 10) / 10; },
        format: (x) => String(Math.round(x * 10) / 10),
      })),
    );
    const QUAL5 = [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['veryHigh', 'Very High']];
    vBodies.effects.body.append(
      row('Smoke generation', 'Tyre-smoke emission rate, applies live in session', discrete(
        [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['maximum', 'Maximum']],
        () => v.smoke, (x) => { v.smoke = x; }, 'Smoke generation',
        live({ smoke: true }))),
      row('Show smoke in mirrors', 'Placeholder — mirror pass does not render particles yet',
        checkbox(() => v.smokeInMirrors, (x) => { v.smokeInMirrors = x; }, 'Show smoke in mirrors')),
      row('Enable post-processing effects', 'Master switch for the post pipeline (AO/SSGI/god rays/glare), applies live',
        checkbox(() => v.postProcessing, (x) => { v.postProcessing = x; },
          'Enable post-processing effects', live({ post: true }))),
      row('Effect preset', 'Colour grade applied live to the rendered frame', select(
        [['default', 'Default'], ['photographic', 'Photographic'],
         ['natural', 'Natural'], ['sepia', 'Sepia']],
        () => v.effectPreset, (x) => { v.effectPreset = x; },
        'Effect preset', live({ post: true }))),
      row('Overall effect quality', 'Post-pipeline quality (Low = direct render), applies live', discrete(
        [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['veryHigh', 'Very High'], ['ultra', 'Ultra']],
        () => v.overallQuality, (x) => { v.overallQuality = x; },
        'Overall effect quality', live({ post: true }))),
      row('Glare quality', 'Sun glare and veil halo quality in the post pipeline, applies live', discrete(QUAL5,
        () => v.glareQuality, (x) => { v.glareQuality = x; }, 'Glare quality',
        live({ post: true }))),
      row('Depth of field quality', 'Placeholder — no DOF pass yet (photo mode aside)', discrete(QUAL5,
        () => v.dofQuality, (x) => { v.dofQuality = x; }, 'Depth of field quality')),
      row('Color saturation', 'Colour saturation of the rendered image (100% neutral), applies live', slider({
        min: 0, max: 200, step: 1, label: 'Color saturation',
        get: () => v.saturation, set: (x) => { v.saturation = Math.round(x); },
        format: (x) => `${Math.round(x)}%`, onChange: live({}),
      })),
      row('Motion Blur', 'Placeholder — no motion-blur pass yet', slider({
        min: 0, max: 1, step: 0.1, label: 'Motion Blur',
        get: () => v.motionBlur, set: (x) => { v.motionBlur = x; },
        format: (x) => (x <= 0 ? 'Off' : String(Math.round(x * 10) / 10)),
      })),
      row('Crepuscular rays', 'Sun god rays through the post pipeline, applies live',
        checkbox(() => v.crepuscularRays, (x) => { v.crepuscularRays = x; }, 'Crepuscular rays',
          live({ post: true }))),
      row('Heat shimmering effects', 'Placeholder — no heat-haze pass yet',
        checkbox(() => v.heatShimmering, (x) => { v.heatShimmering = x; }, 'Heat shimmering effects')),
      row('Fast Approximate Anti-Aliasing', 'Post-process FXAA anti-aliasing, applies live when post-processing is on',
        checkbox(() => v.fxaa, (x) => { v.fxaa = x; }, 'Fast Approximate Anti-Aliasing',
          live({ post: true }))),
      row('Skidmarks', 'Tyre marks on the surface, applies live in session', discrete(
        [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['maximum', 'Maximum']],
        () => v.skidmarks, (x) => { v.skidmarks = x; }, 'Skidmarks',
        live({ skidmarks: true }))),
      row('Skidmark lifetime', 'How long marks stay before fading, applies live', slider({
        min: 30, max: 600, step: 30, label: 'Skidmark lifetime',
        get: () => v.skidmarkLifetime,
        set: (x) => { v.skidmarkLifetime = Math.round(x); },
        format: (x) => `${Math.round(x)} s`, onChange: live({ skidmarks: true }),
      })),
      row('Exposure', 'Tone-mapping exposure, applies live (AC: PgUp / PgDn in session)', slider({
        min: 50, max: 150, step: 5, label: 'Exposure',
        get: () => v.exposure, set: (x) => { v.exposure = Math.round(x); },
        format: (x) => `${Math.round(x)}%`, onChange: live({ exposure: true }),
      })),
    );
    const gSlider = (label, key) => slider({
      min: 0, max: 3, step: 0.1, label, onChange: live({ camera: true }),
      get: () => v[key], set: (x) => { v[key] = x; },
      format: (x) => `${Math.round(x * 10) / 10}x`,
    });
    vBodies.view.body.append(
      row('Field of View', '', slider({
        min: 10, max: 120, step: 1, label: 'Field of view',
        get: () => s.fov, set: (x) => { s.fov = Math.round(x); },
        format: (x) => `${Math.round(x)}°`,
      })),
      row('Glancing left/right speed', 'Camera glance transition speed, applies live', slider({
        min: 0, max: 1, step: 0.05, label: 'Glancing left/right speed',
        get: () => v.glanceSpeed, set: (x) => { v.glanceSpeed = x; },
        format: (x) => String(Math.round(x * 100) / 100), onChange: live({ camera: true }),
      })),
      row('G-force effects — Lateral', 'Lateral g-force camera lean, applies live', gSlider('G-force effects Lateral', 'gForceLateral')),
      row('G-force effects — Vertical', 'Vertical g-force camera movement, applies live', gSlider('G-force effects Vertical', 'gForceVertical')),
      row('G-force effects — Longitudinal', 'Acceleration and braking g-force movement, applies live', gSlider('G-force effects Longitudinal', 'gForceLongitudinal')),
      row('Camera shake at high speed', 'High-speed camera vibration intensity, applies live', gSlider('Camera shake at high speed', 'cameraShake')),
      row('Units', '', select(UNITS, () => s.units, (x) => { s.units = x; }, 'Units')),
      row('Allow in-game app overlapping', 'Placeholder — apps desktop owns overlap',
        checkbox(() => v.appOverlapping, (x) => { v.appOverlapping = x; }, 'Allow in-game app overlapping')),
      row('Display time gap to opponents', 'Show opponent gaps and intervals in Standings and Relative, applies live',
        checkbox(() => v.timeGap, (x) => { v.timeGap = x; }, 'Display time gap to opponents',
          live({ hud: true }))),
      row('Lock onboard camera to horizon', 'Keep the onboard camera level with the horizon, applies live',
        checkbox(() => v.lockHorizon, (x) => { v.lockHorizon = x; }, 'Lock onboard camera to horizon',
          live({ camera: true }))),
      row('Hide driver arms', 'Placeholder — current procedural interiors have no driver arms mesh yet',
        checkbox(() => v.hideArms, (x) => { v.hideArms = x; }, 'Hide driver arms',
          live({ camera: true }))),
      row('Lock virtual steering wheel', 'Keep the virtual steering wheel fixed while steering, applies live',
        checkbox(() => v.lockVirtualWheel, (x) => { v.lockVirtualWheel = x; }, 'Lock virtual steering wheel',
          live({ camera: true }))),
      row('Hide virtual steering wheel', 'Hide the virtual steering wheel in cockpit view, applies live',
        checkbox(() => v.hideVirtualWheel, (x) => { v.hideVirtualWheel = x; }, 'Hide virtual steering wheel',
          live({ camera: true }))),
      row('Virtual steering wheel rotation limit', 'Maximum visual rotation of the virtual wheel, applies live', slider({
        min: 0, max: 900, step: 10, label: 'Virtual steering wheel rotation limit',
        get: () => v.virtualWheelLimit, set: (x) => { v.virtualWheelLimit = Math.round(x); },
        format: (x) => `${Math.round(x)}°`, onChange: live({ camera: true }),
      })),
      row('Default camera', 'Camera at session start (F1 cycles in session)', select(
        [['chase', 'Chase'], ['chaseFar', 'Chase Far'], ['cockpit', 'Cockpit'],
         ['hood', 'Hood'], ['bumper', 'Bumper'], ['tv', 'TV']],
        () => s.camera, (x) => { s.camera = x; }, 'Default camera')),
      row('Show HUD', 'Speedo, timing tower and minimap in session',
        checkbox(() => s.showHud, (x) => { s.showHud = x; }, 'Show HUD')),
      row('Virtual mirror', 'Rear-view strip in session (F11 toggles it live)',
        checkbox(() => v.virtualMirror, (x) => { v.virtualMirror = x; },
          'Virtual mirror', live({ camera: true }))),
      // Minimap prefs live in settings.minimap {size, opacity, rotationMode,
      // sectorColors}; hud.js fingerprints them and minimap.js applySettings()
      // resizes/redraws the mounted map immediately.
      row('Minimap size', 'Track map panel size (0.5–1.5× of the 180 px base), applies live', slider({
        min: 0.5, max: 1.5, step: 0.1, label: 'Minimap size',
        get: () => s.minimap.size,
        set: (x) => { s.minimap.size = Math.round(x * 10) / 10; },
        format: (x) => `${Math.round(x * 10) / 10}x`, onChange: live({ hud: true }),
      })),
      row('Minimap opacity', 'Track map panel opacity, applies live', slider({
        min: 0.2, max: 1, step: 0.1, label: 'Minimap opacity',
        get: () => s.minimap.opacity,
        set: (x) => { s.minimap.opacity = Math.round(x * 10) / 10; },
        format: (x) => `${Math.round(x * 100)}%`, onChange: live({ hud: true }),
      })),
      row('Minimap rotation', 'North up stays fixed; heading up rotates with your car, applies live', select(
        [['north', 'North up'], ['heading', 'Heading up']],
        () => s.minimap.rotationMode,
        (x) => { s.minimap.rotationMode = x; }, 'Minimap rotation', live({ hud: true }))),
      row('Minimap sector colours', 'Tint track map sectors and S1–Sn labels, applies live',
        checkbox(() => s.minimap.sectorColors, (x) => { s.minimap.sectorColors = x; },
          'Minimap sector colours', live({ hud: true }))),
      row('Triple screen — screen width', 'Placeholder — triple rendering not supported yet', slider({
        min: 30, max: 120, step: 1, label: 'Triple screen width',
        get: () => v.tripleScreenWidth,
        set: (x) => { v.tripleScreenWidth = Math.round(x); },
        format: (x) => `${Math.round(x)} cm`,
      })),
      row('Triple screen — bezel width', 'Placeholder — triple rendering not supported yet', slider({
        min: 0, max: 10, step: 0.5, label: 'Triple bezel width',
        get: () => v.tripleBezel, set: (x) => { v.tripleBezel = x; },
        format: (x) => `${x} cm`,
      })),
      row('Triple screen — side angle', 'Placeholder — triple rendering not supported yet', slider({
        min: 0, max: 90, step: 1, label: 'Triple side angle',
        get: () => v.tripleSideAngle,
        set: (x) => { v.tripleSideAngle = Math.round(x); },
        format: (x) => `${Math.round(x)}°`,
      })),
      row('Triple screen — distance to screen', 'Placeholder — triple rendering not supported yet', slider({
        min: 30, max: 200, step: 5, label: 'Triple distance to screen',
        get: () => v.tripleDistance,
        set: (x) => { v.tripleDistance = Math.round(x); },
        format: (x) => `${Math.round(x)} cm`,
      })),
    );
    vBodies.reflections.body.append(
      row('Mirror Resolution', 'Placeholder — virtual mirror renders at a fixed capped size', select(
        [['128x512', '128x512'], ['256x1024', '256x1024'], ['512x2048', '512x2048']],
        () => v.mirrorResolution, (x) => { v.mirrorResolution = x; }, 'Mirror Resolution')),
      row('High Quality Mirror Reflection', 'Placeholder — see Mirror Resolution',
        checkbox(() => v.highQualityMirror, (x) => { v.highQualityMirror = x; }, 'High Quality Mirror Reflection')),
      row('Reflection resolution', 'Placeholder — no cubemap reflection pass yet', discrete(
        [[256, '256x256'], [512, '512x512'], [1024, '1024x1024'], [2048, '2048x2048']],
        () => v.reflectionResolution, (x) => { v.reflectionResolution = x; }, 'Reflection resolution')),
      row('Rendering frequency', 'Placeholder — no cubemap reflection pass yet', discrete(
        [[1, 'One face per frame'], [2, 'Two faces per frame'], [3, 'Three faces per frame'],
         [4, 'Four faces per frame'], [5, 'Five faces per frame'], [6, 'Six faces per frame']],
        () => v.renderingFrequency, (x) => { v.renderingFrequency = x; }, 'Rendering frequency')),
      row('Rendering distance', 'Placeholder — no cubemap reflection pass yet', slider({
        min: 50, max: 2000, step: 50, label: 'Rendering distance',
        get: () => v.renderingDistance, set: (x) => { v.renderingDistance = Math.round(x); },
        format: (x) => `${Math.round(x)} m`,
      })),
      row('Skybox reflection', 'Placeholder (Content Manager row)', slider({
        min: 0, max: 200, step: 5, label: 'Skybox reflection',
        get: () => v.skyboxReflection,
        set: (x) => { v.skyboxReflection = Math.round(x); },
        format: (x) => `${Math.round(x)}%`,
      })),
      row('Car reflections', 'Placeholder — paint/env reflection follows quality tier',
        checkbox(() => v.carReflections, (x) => { v.carReflections = x; },
          'Car reflections')),
      row('Mirror field of view', 'Field of view of the virtual rear-view mirror, applies live', slider({
        min: 20, max: 120, step: 5, label: 'Mirror field of view',
        get: () => v.mirrorFov, set: (x) => { v.mirrorFov = Math.round(x); },
        format: (x) => `${Math.round(x)}°`, onChange: live({ camera: true }),
      })),
    );
    for (const [id, { btn, body }] of Object.entries(vBodies)) {
      btn.setAttribute('aria-selected', String(id === videoTab));
      body.hidden = id !== videoTab;
    }
    video.append(vTabs, ...Object.values(vBodies).map((b) => b.body));

    // Audio — AC 9 rows, 0-1 step 0.1 readout, circled icon per row, plus
    // Mute (breadth; stock AC has no mute row, game.js toggles it with M).
    // Every bus pushes live: when present, commit() calls game.applySettings()
    // which re-reads settings.*Volume, tyreSkidOnset and muted; liveAudio()
    // is only a fallback for standalone mounts without applySettings().
    if (typeof game.applySettings !== 'function' && isObj(game.audio)) {
      game.audio.muted = !!s.muted;
    }
    const syncAudio = () => {
      try {
        if (isObj(game.audio)) game.audio.muted = !!s.muted;
        if (typeof game._applyVolumes === 'function') game._applyVolumes();
      } catch { /* live-apply must never break the settings UI */ }
    };
    const liveAudio = () => {
      if (typeof game.applySettings === 'function') return;
      syncAudio();
    };
    const audio = panel('audio');
    const dec = (x) => String(Math.round(x * 10) / 10);
    const volRow = (label, key, desc, iconName = 'speaker') => row(label, desc, slider({
      min: 0, max: 1, step: 0.1, label, iconName, onChange: liveAudio,
      get: () => s[key], set: (x) => { s[key] = Math.round(x * 10) / 10; }, format: dec,
    }));
    audio.append(
      el('h2', null, 'Audio'),
      volRow('Master volume', 'volume', 'Master output level for every audio bus, applies live'),
      row('Mute', 'Silences all audio without changing the volume sliders (M in session), applies live',
        checkbox(() => s.muted, (x) => { s.muted = x; }, 'Mute', liveAudio)),
      volRow('Tyres', 'sfxVolume', 'Tyre squeal and scrubbing volume, applies live'),
      row('Tyre skid volume onset', 'Slip level at which tyre skid audio starts, applies live', slider({
        min: 50, max: 200, step: 1, label: 'Tyre skid volume onset', onChange: liveAudio,
        get: () => s.tyreSkidOnset, set: (x) => { s.tyreSkidOnset = Math.round(x); },
        format: (x) => `${Math.round(x)}%`,
      })),
      volRow('Engine', 'engineVolume', 'Engine and exhaust volume, applies live'),
      volRow('Surfaces', 'surfacesVolume', 'Surface and kerb rumble volume, applies live'),
      volRow('Wind', 'ambientVolume', 'Wind and ambient volume, applies live'),
      volRow('Opponents', 'opponentsVolume', 'Placeholder — opponent car engine audio is not synthesised separately yet'),
      volRow('UI music and video cutscenes', 'musicVolume', 'Menu music and cutscene volume, applies live', 'music'),
      volRow('UI Sounds', 'uiVolume', 'Interface click and notification volume, applies live', 'music'),
      el('p', 'ac-set-note',
        'Mute silences every bus without touching the volume sliders ' +
        '(M toggles it in session; opening Options re-applies this row).'),
    );

    // Controls — input method + Main/Shifters/Secondary/Advanced panels,
    // click-to-bind slots ("waiting for input", as in AC).
    const controls = panel('controls');
    const method = el('div', 'ac-set-inputmethod');
    method.appendChild(el('small', null, 'input method'));
    for (const [id, label] of [['wheel', 'wheel / custom'],
      ['gamepad', 'xbox 360 gamepad'], ['keyboard', 'keyboard / mouse']]) {
      const b = el('button', null, label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(s.input.method === id));
      b.addEventListener('click', () => { s.input.method = id; rebuild(); commit(); });
      method.appendChild(b);
    }
    const pills = el('div', 'ac-set-pillrow');
    const cBodies = {};
    for (const [id, label] of [['main', 'Main Controls'], ['shifters', 'Shifters'],
      ['secondary', 'Secondary'], ['advanced', 'Advanced'], ['fixed', 'Fixed Keys']]) {
      const b = el('button', id === controlsTab ? 'on' : null, label);
      b.type = 'button';
      b.addEventListener('click', () => {
        controlsTab = id; stopListening();
        for (const [tid, tb] of Object.entries(cBodies)) {
          tb.btn.classList.toggle('on', tid === id);
          tb.body.hidden = tid !== id;
        }
      });
      pills.appendChild(b);
      cBodies[id] = { btn: b, body: el('div') };
      cBodies[id].body.hidden = id !== controlsTab;
    }
    for (const group of ['main', 'shifters', 'secondary']) {
      const cols = el('div', 'ac-set-cols');
      for (const [action, label] of BINDING_GROUPS[group]) {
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
          btn.blur();
        });
        keyBtns.set(action, btn);
        cols.appendChild(row(label, '', ctl(btn)));
      }
      cBodies[group].body.appendChild(cols);
    }
    const inp = s.input;
    // Advanced breadth rows (recon SS3.4 wheel / SS3.5 gamepad / SS3.6
    // keyboard): deadzones, gamma, filter, speed sensitivity and the full
    // FFB block. Every key here is schema-validated in src/core/settings.js
    // (INPUT_BREADTH_NUMERIC / INPUT_BREADTH_BOOLEAN, same ranges as the
    // sliders below), so rows bind straight to s.input and persist through
    // commit(); the legacy localStorage sidecar is gone. input.js already consumes
    // triggerDeadzone/triggerSaturation/pedalRate live from settings.input;
    // the FFB/deadzone/gamma rows have no consumer yet (no wheel FFB path).
    const advSlider = (label, key, min, max, step, format) => row(label, '', slider({
      min, max, step, label,
      get: () => inp[key], set: (x) => { inp[key] = x; }, format,
    }));
    const advPct01 = (label, key) => advSlider(label, key, 0, 1, 0.01,
      (x) => `${Math.round(x * 100)}%`);
    const advDz = (label, key, max = 0.5) => advSlider(label, key, 0, max, 0.01,
      (x) => `${Math.round(x * 100)}%`);
    const advGamma = (label, key) => advSlider(label, key, 0.2, 3, 0.05,
      (x) => (Math.round(x * 100) / 100).toFixed(2));
    const FFB_DESC = 'Placeholder — no physical wheel force-feedback output in the browser';
    const advFfb = (label, key, max = 100) => row(label, FFB_DESC, slider({
      min: 0, max, step: 1, label,
      get: () => inp[key], set: (x) => { inp[key] = x; },
      format: (x) => `${Math.round(x)}%`,
    }));
    const advFfbTog = (label, key) => row(label, FFB_DESC, checkbox(
      () => inp[key], (x) => { inp[key] = x; }, label));
    const advTog = (label, key) => row(label, '', checkbox(
      () => inp[key], (x) => { inp[key] = x; }, label));
    const advCols = el('div', 'ac-set-cols');
    advCols.append(
      row('Keyboard steering speed', '', slider({
        min: 0.5, max: 1.8, step: 0.05, label: 'Keyboard steering speed',
        get: () => inp.steerRate, set: (x) => { inp.steerRate = x; },
        format: (x) => `${Math.round(x * 100) / 100}x`,
      })),
      advSlider('Opposite lock speed', 'oppositeLockSpeed', 0.5, 5, 0.1,
        (x) => `${Math.round(x * 100) / 100}x`),
      advSlider('Steering return rate', 'steerReturnRate', 0.5, 4, 0.1,
        (x) => `${Math.round(x * 100) / 100}x`),
      row('Steering sensitivity', '', slider({
        min: 0.2, max: 2, step: 0.05, label: 'Steering sensitivity',
        get: () => inp.steerSensitivity, set: (x) => { inp.steerSensitivity = x; },
        format: (x) => `${Math.round(x * 100) / 100}x`,
      })),
      row('Steering gamma', '', slider({
        min: 0, max: 1, step: 0.05, label: 'Steering gamma',
        get: () => inp.steerExpo, set: (x) => { inp.steerExpo = x; },
        format: (x) => String(Math.round(x * 100) / 100),
      })),
      advPct01('Steering filter', 'steerFilter'),
      advPct01('Speed sensitivity', 'speedSensitivity'),
      advDz('Steering deadzone', 'steerDeadzone'),
      row('Gamepad steering deadzone', '', slider({
        min: 0, max: 0.5, step: 0.01, label: 'Gamepad steering deadzone',
        get: () => inp.gamepadDeadzone, set: (x) => { inp.gamepadDeadzone = x; },
        format: (x) => `${Math.round(x * 100)}%`,
      })),
      advDz('Throttle deadzone', 'throttleDeadzone'),
      advDz('Brake deadzone', 'brakeDeadzone'),
      advDz('Trigger deadzone', 'triggerDeadzone', 0.4),
      advSlider('Trigger saturation', 'triggerSaturation', 0.5, 1, 0.01,
        (x) => `${Math.round(x * 100)}%`),
      advGamma('Brake gamma', 'brakeGamma'),
      advGamma('Throttle gamma', 'throttleGamma'),
      advSlider('Pedal rate', 'pedalRate', 0.5, 2, 0.05,
        (x) => `${Math.round(x * 100) / 100}x`),
      advSlider('Wheel rotation', 'wheelRotation', 180, 1080, 10,
        (x) => `${Math.round(x)}°`),
      row('Rumble intensity', '', slider({
        min: 0, max: 1, step: 0.1, label: 'Rumble intensity',
        get: () => inp.rumble, set: (x) => { inp.rumble = Math.round(x * 10) / 10; },
        format: dec,
      })),
      row('Mouse steering', '',
        checkbox(() => inp.mouseSteering, (x) => { inp.mouseSteering = x; }, 'Mouse steering')),
      row('Mouse speed', '', slider({
        min: 0.01, max: 1, step: 0.01, label: 'Mouse speed',
        get: () => inp.mouseSpeed, set: (x) => { inp.mouseSpeed = x; },
        format: (x) => String(Math.round(x * 100) / 100),
      })),
      advTog('Mouse accelerator/brake', 'mousePedals'),
      advTog('Combine with keyboard input', 'combineKeyboard'),
      advFfb('FFB gain', 'ffbGain', 150),
      advFfb('FFB filter', 'ffbFilter'),
      advFfb('FFB damper', 'ffbDamper'),
      advFfb('Minimum force', 'ffbMinForce'),
      advFfb('Kerb effects', 'ffbKerb'),
      advFfb('Road effects', 'ffbRoad'),
      advFfb('Slip effects', 'ffbSlip'),
      advFfb('ABS effects', 'ffbAbs'),
      advFfbTog('Force Feedback: invert', 'ffbInvert'),
      advFfbTog('Enhanced understeer effect', 'ffbEnhancedUndersteer'),
      advFfbTog('Half FFB update rate', 'ffbHalfRate'),
    );
    cBodies.advanced.body.append(advCols);
    // Fixed session keys (glance / virtual mirror / quick-pit / seat) are
    // read directly by the camera rig and HUD apps, not through
    // settings.bindings — listed read-only so the reference is honest and
    // not a set of fake rebind slots.
    const fixedCols = el('div', 'ac-set-cols');
    for (const [label, keys, desc] of FIXED_KEYS) {
      const chip = el('span', 'ac-set-keyref is-fixed', keys);
      chip.setAttribute('role', 'note');
      chip.setAttribute('aria-label', `${label}: ${keys} — fixed key`);
      fixedCols.appendChild(row(label, desc, ctl(chip)));
    }
    cBodies.fixed.body.append(fixedCols, el('p', 'ac-set-note',
      'Fixed session keys handled by the camera rig and HUD apps — reference only, '
      + 'not rebindable yet. Rebinding above covers throttle, brake, steering, gears, '
      + 'camera, reset, pause, photo mode and the secondary slots.'));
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
    controls.append(method, pills,
      ...Object.values(cBodies).map((b) => b.body),
      row('Defaults', '', ctl(resetBindBtn)), cNote);

    // Profile — driver name / nationality / team (persisted).
    const profile = panel('profile');
    profile.append(
      el('h2', null, 'Profile'),
      row('Driver name', '', textInput(
        () => s.profile.name, (x) => { s.profile.name = x; }, 'Driver name')),
      row('Nationality', '', select(NATIONALITIES,
        () => s.profile.nationality, (x) => { s.profile.nationality = x; }, 'Nationality')),
      row('Team', '', textInput(
        () => s.profile.team, (x) => { s.profile.team = x; }, 'Team')),
    );

    // Realism — preset tabs + full assists rows; manual change -> Custom.
    const realism = panel('realism');
    const presetBar = el('div', 'ac-set-presets');
    presetBar.setAttribute('role', 'group');
    presetBar.setAttribute('aria-label', 'Realism preset');
    const presetBtns = new Map();
    // Presets come from core/settings.js (single source): assistPresetFor()
    // returns 'custom' unless every matrix row matches a named preset, so
    // any manual change below flips the highlighted button to Custom.
    const syncPresets = () => {
      const cur = assistPresetFor(s.assists);
      for (const [id, b] of presetBtns) {
        b.setAttribute('aria-pressed', String(id === cur));
      }
    };
    for (const id of PRESET_ORDER) {
      const b = el('button', null, presetLabel(id));
      b.type = 'button';
      if (id !== 'custom') {
        b.addEventListener('click', () => {
          // applyAssistPreset mutates s.assists in place: full matrix +
          // abs/tc booleans synced + preset id (Custom leaves rows alone).
          applyAssistPreset(s.assists, id);
          rebuild();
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
    const a = s.assists;
    const tri = (label, key, boolKey) => discrete(MODES,
      () => a[key], (x) => { a[key] = x; a[boolKey] = x !== 'off'; }, label, syncPresets);
    const pct = (label, key) => slider({
      min: 0, max: 1, step: 0.05, label, onChange: syncPresets,
      get: () => a[key], set: (x) => { a[key] = x; },
      format: (x) => (x <= 0 ? 'Off' : `${Math.round(x * 100)}%`),
    });
    const tog = (label, key) => checkbox(
      () => a[key], (x) => { a[key] = x; }, label, syncPresets);
    // Breadth multipliers (CM-style, recon SS4): finer scaling on top of
    // the stock damage % / fuel on-off / tyre-wear discrete rows. They are
    // independent fields (not in the preset matrix, so they do not flip
    // the preset to Custom — assistPresetFor() ignores them) and persist
    // through commit() on their canonical assists.* keys.
    const mult = (label, key, max, step) => slider({
      min: 0, max, step, label, onChange: syncPresets,
      get: () => a[key], set: (x) => { a[key] = Math.round(x * 100) / 100; },
      format: (x) => (x <= 0 ? 'Off' : `${Math.round(x * 100) / 100}x`),
    });
    const aCols = el('div', 'ac-set-cols');
    aCols.append(
      row('Automatic gearbox', '', tog('Automatic gearbox', 'autoGear')),
      row('Automatic clutch', '', tog('Automatic clutch', 'autoClutch')),
      row('Automatic throttle blip', '', tog('Automatic throttle blip', 'autoBlip')),
      row('Ideal racing line', '', tog('Ideal racing line', 'idealLine')),
      row('Traction control', '', tri('Traction control', 'tcMode', 'tc')),
      row('ABS', '', tri('ABS', 'absMode', 'abs')),
      row('Stability control', '', pct('Stability control', 'stability')),
      row('Fuel consumption', '', discrete([['off', 'Off'], ['on', 'On']],
        () => (a.fuelConsumption ? 'on' : 'off'),
        (x) => { a.fuelConsumption = x === 'on'; }, 'Fuel consumption', syncPresets)),
      row('Fuel consumption multiplier', '',
        mult('Fuel consumption multiplier', 'fuelMultiplier', 3, 0.25)),
      row('Mechanical damage', '', pct('Mechanical damage', 'damage')),
      row('Damage multiplier', '', mult('Damage multiplier', 'damageMultiplier', 2, 0.1)),
      row('Tyre wear', '', discrete([[0, 'Off'], [1, '1x'], [2, '2x'], [3, '3x']],
        () => a.tyreWear, (x) => { a.tyreWear = x; }, 'Tyre wear', syncPresets)),
      row('Tyre wear multiplier', '',
        mult('Tyre wear multiplier', 'tyreWearMultiplier', 3, 0.25)),
      row('Tyre blankets', '', discrete([['off', 'Off'], ['on', 'On']],
        () => (a.tyreBlankets ? 'on' : 'off'),
        (x) => { a.tyreBlankets = x === 'on'; }, 'Tyre blankets', syncPresets)),
      row('Slipstream effect', '', discrete(
        [[1, '1x'], [2, '2x'], [3, '3x'], [4, '4x'], [5, '5x']],
        () => a.slipstream, (x) => { a.slipstream = x; }, 'Slipstream effect', syncPresets)),
      row('Penalties', '', tog('Penalties', 'penalties')),
    );
    const rNote = el('p', 'ac-set-note',
      'Gamer: every assist on, ABS/TC On, full stability. Racer: ABS/TC ' +
      'Factory, manual gearbox, 50% stability. Pro: ABS/TC Factory, ' +
      'stability off, full damage. Touching a preset row switches the ' +
      'preset to Custom. Factory = active only if the real car is fitted. ' +
      'The damage/fuel/tyre-wear multipliers scale their stock rows and ' +
      'sit outside the preset matrix.');
    realism.append(el('h2', null, 'Realism'), presetBar, aCols, rNote);

    // General — language, UI Modules (AC python.ini list, settings-deep
    // SS6), driver names, display scaling, reset everything. Module
    // toggles persist in general.uiModules and apply live: hud.js passes
    // the new fingerprint to apps.applySettings(), which syncs visibility.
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
      try { fresh = resetSettings(); } catch { /* fall through */ }
      if (isObj(fresh)) {
        for (const [k, val] of Object.entries(fresh)) {
          if (isObj(val) && isObj(s[k])) Object.assign(s[k], val);
          else s[k] = val;
        }
      }
      ensureSettings(game);
      stopListening(false);
      rebuild();
      commit();
    });
    const UI_MODULES = [['standings', 'Standings'], ['relative', 'Relative'],
      ['tyres', 'Tyres'], ['damage', 'Damage'], ['pedals', 'Pedals'],
      ['session', 'Session'], ['gears', 'Gears'], ['inputs', 'Inputs'],
      ['radar', 'Proximity Radar']];
    general.append(
      el('h2', null, 'General'),
      row('Language', 'Placeholder — interface stays in English for now',
        select(LANGUAGES,
          () => s.general.language, (x) => { s.general.language = x; }, 'Language')),
      ...UI_MODULES.map(([id, label]) => row(`UI Module — ${label}`,
        'Show this app in the HUD app stack, applies live',
        checkbox(() => s.general.uiModules[id],
          (x) => { s.general.uiModules[id] = x; }, `UI Module ${label}`,
          live({ hud: true })))),
      row('Show driver names', 'Show driver names on the F9 position stripe (Ctrl+L toggles live)',
        checkbox(() => s.general.showDriverNames,
          (x) => { s.general.showDriverNames = x; }, 'Show driver names')),
      row('Ignore Windows display scaling', 'Placeholder — the browser handles scaling',
        checkbox(
          () => s.general.ignoreDisplayScaling,
          (x) => { s.general.ignoreDisplayScaling = x; },
          'Ignore Windows display scaling')),
      row('Reset Everything', '', ctl(resetAllBtn)),
      el('p', 'ac-set-note',
        'Settings are stored in this browser and save automatically. ' +
        'Rows marked placeholder persist their value but the engine does ' +
        'not consume it yet.'),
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
