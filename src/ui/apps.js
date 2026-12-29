// WEB-AC HUD apps — AC-style toggleable app stack (right-edge app bar model).
//
//   import { createApps } from './apps.js';
//   const apps = createApps({ visible: ['standings', 'tyres'] }); // opts optional
//   document.body.appendChild(apps.element);
//   apps.update({ state, standings, lapInfo, mode, settings, config, carDef, input });
//   apps.unmount();
//
// Fidelity targets (recon/hud/stock-apps-deep.md, tyres-damage-fuel-deep.md,
// standings-position-gaps.md): translucent near-black panels (#101418CC),
// AC red #E10600, label grey #9AA3AD, tabular condensed numerals; standings
// tower (blue pos chip, gold P1, orange +gap, leader "—", INT+GAP in race,
// BEST+GAP-to-pole in quali/practice, PIT/PEN tags, player row highlighted,
// top-3 pinned when the player is deep in the field); tyre colours normalised
// to compound ideal (blue <98% of ideal, green ~100%, red >102%) with three
// tread bars + inboard brake bar per corner and pressure-ratio psi colour;
// damage silhouette pale -> yellow -> orange -> red; pedals as vertical
// clutch/brake/throttle/FFB bars (stock Input monitor order) with ABS/TC
// intervention lamps; session/fuel as Fuel l / Fuel-per-lap / laps-left
// (floored) / top-up-to-finish, consumption measured over completed laps
// ("--" until one lap is done, per ACC/Sidekick behaviour).
//
// Every field of `data` is optional and defensively defaulted; unknown shapes
// degrade to placeholders rather than throwing. DOM only, no imports.
// The stack can be dragged by its toolbar grip (double-click grip to reset),
// each app toggles from the toolbar buttons, and each app header collapses
// its body on click. Updates only touch the DOM when a value actually changes.

export const APP_IDS = ['standings', 'relative', 'tyres', 'damage', 'pedals', 'session'];

const STYLE_ID = 'web-ac-apps-style';
const MAX_STANDING_ROWS = 16;

const APP_META = {
  standings: { title: 'Standings', short: 'POS' },
  relative: { title: 'Relative', short: 'REL' },
  tyres: { title: 'Tyres', short: 'TYR' },
  damage: { title: 'Damage', short: 'DMG' },
  pedals: { title: 'Pedals', short: 'PED' },
  session: { title: 'Session', short: 'SES' },
};

// Canonical clone palette (recon tyres-damage-fuel-deep §2.2 / stock-apps §0).
const COL = {
  panel: 'rgba(16,20,24,.80)', // #101418CC
  title: 'rgba(28,33,41,.80)', // #1C2129CC
  border: 'rgba(255,255,255,.12)', // ~#FFFFFF1F
  text: '#ffffff',
  label: '#9aa3ad',
  red: '#e10600',
  green: '#00c533',
  yellow: '#ffd21f',
  blue: '#2e7cf6',
  orange: '#ff8c1a',
  purple: '#b26bff',
};

const CSS = `
.wa-apps{position:fixed;right:12px;top:76px;width:252px;max-height:calc(100vh - 96px);
  z-index:40;display:flex;flex-direction:column;gap:6px;overflow-y:auto;overflow-x:hidden;
  scrollbar-width:none;pointer-events:none;color:${COL.text};
  font-family:"Arial Narrow","Segoe UI Condensed","Helvetica Neue",Arial,sans-serif;
  font-size:12px;line-height:1.35;-webkit-user-select:none;user-select:none}
.wa-apps::-webkit-scrollbar{display:none}
.wa-apps *{box-sizing:border-box}
.wa-apps-bar{flex:none;pointer-events:auto;display:flex;align-items:center;gap:4px;padding:4px 6px;
  background:${COL.panel};border:1px solid ${COL.border};border-radius:6px;
  backdrop-filter:blur(6px)}
.wa-apps-grip{cursor:grab;touch-action:none;color:${COL.label};font-size:13px;padding:0 2px;
  letter-spacing:1px}
.wa-apps-grip:active{cursor:grabbing;color:#fff}
.wa-apps-toggle{flex:1;appearance:none;border:1px solid rgba(255,255,255,.16);border-radius:4px;
  background:rgba(255,255,255,.05);color:${COL.label};font:inherit;font-size:10px;font-weight:700;
  letter-spacing:.08em;padding:4px 0;cursor:pointer;transition:background .12s,color .12s}
.wa-apps-toggle:hover{color:#fff;background:rgba(255,255,255,.14)}
.wa-apps-toggle[aria-pressed="true"]{background:${COL.red};border-color:${COL.red};color:#fff}
.wa-app{flex:none;pointer-events:auto;background:${COL.panel};border:1px solid ${COL.border};
  border-radius:6px;overflow:hidden;backdrop-filter:blur(6px);
  box-shadow:0 4px 18px rgba(0,0,0,.45)}
.wa-app[hidden],.wa-row[hidden],.wa-thead[hidden],.wa-sep[hidden],.wa-empty[hidden],
.wa-cls[hidden],.wa-tag[hidden],.wa-lamp[hidden]{display:none}
.wa-app.wa-flash{box-shadow:0 0 0 2px ${COL.red},0 4px 18px rgba(0,0,0,.45)}
.wa-app-head{display:flex;align-items:center;gap:6px;width:100%;appearance:none;border:0;
  background:${COL.title};color:#fff;font:inherit;font-size:11px;font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;padding:5px 8px;cursor:pointer;text-align:left}
.wa-app-head::before{content:"";width:9px;height:9px;border-radius:2px;background:${COL.red};
  flex:0 0 auto}
.wa-app-head:hover{background:rgba(42,49,60,.85)}
.wa-app-head .wa-chev{margin-left:auto;color:${COL.label};font-size:10px;transition:transform .15s}
.wa-app.wa-collapsed .wa-chev{transform:rotate(-90deg)}
.wa-app-body{padding:6px 7px 7px}
.wa-app.wa-collapsed .wa-app-body{display:none}
/* ---- standings tower ---- */
.wa-thead,.wa-row{display:flex;align-items:center;gap:5px;padding:2px 3px;border-radius:3px;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.wa-thead{color:${COL.label};font-size:9px;font-weight:700;letter-spacing:.12em;
  text-transform:uppercase;padding-bottom:3px}
.wa-row{min-height:21px}
.wa-row:nth-child(even){background:rgba(255,255,255,.05)}
.wa-row.wa-player{background:rgba(22,104,220,.52);color:#fff;font-weight:700;
  box-shadow:inset 3px 0 0 #fff}
.wa-row.wa-dim{opacity:.62}
.wa-pos{width:26px;flex:0 0 auto;text-align:center;padding:1px 0;border-radius:3px;
  background:${COL.blue};color:#fff;font-weight:800}
.wa-pos.wa-p1{background:${COL.yellow};color:#000}
.wa-name{flex:1;overflow:hidden;text-overflow:ellipsis;font-weight:600}
.wa-row.wa-player .wa-name::before{content:"› "}
.wa-cls{display:inline-block;margin-right:4px;padding:0 4px;border-radius:3px;color:#000;
  font-size:9px;font-weight:800;letter-spacing:.04em;vertical-align:1px}
.wa-tag{display:inline-block;margin-left:4px;padding:0 4px;border-radius:3px;font-size:9px;
  font-weight:800;letter-spacing:.05em;vertical-align:1px}
.wa-tag-pit{background:${COL.yellow};color:#000}
.wa-tag-pen{background:${COL.red};color:#fff}
.wa-tag-ret{background:#5a626c;color:#fff}
.wa-delta{font-size:9px;font-weight:800}
.wa-delta-up{color:#2ecc71}.wa-delta-down{color:#ff5a5a}
.wa-gap{width:54px;flex:0 0 auto;text-align:right;color:${COL.orange};font-weight:700}
.wa-best{width:56px;flex:0 0 auto;text-align:right;color:#ff8c1a;font-weight:700}
.wa-best.wa-bestlap{color:#c7cedb;font-weight:400}
.wa-best.wa-fastest{color:${COL.purple};font-weight:800}
.wa-rel-gap{width:54px;flex:0 0 auto;text-align:right;font-weight:800}
.wa-rel-ahead{color:#ff8c1a}.wa-rel-behind{color:#35c4e8}.wa-rel-me{color:#fff}
.wa-sep{text-align:center;color:${COL.label};font-size:10px;line-height:1.1;padding:1px 0}
.wa-empty{color:${COL.label};font-style:italic;padding:2px 4px}
/* ---- tyres ---- */
.wa-tyres{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.wa-compound{grid-column:1/-1;text-align:center;font-size:11px;font-weight:800;
  letter-spacing:.22em;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.8);line-height:1.2}
.wa-tyre{border-radius:6px;padding:5px 7px;color:#fff;background:#2456e6;
  transition:background .25s;font-variant-numeric:tabular-nums;
  text-shadow:0 1px 2px rgba(0,0,0,.65)}
.wa-tyre-head{display:flex;align-items:baseline;justify-content:space-between}
.wa-tyre b{font-size:10px;letter-spacing:.1em}
.wa-tyre .wa-temp{font-size:16px;font-weight:800;line-height:1.15}
.wa-bars{display:flex;align-items:center;gap:2px;height:38px;margin:3px 0 2px}
.wa-tread{flex:1;border-radius:3px;height:34px;transition:height .2s}
.wa-brake{width:8px;flex:0 0 auto;height:24px;border-radius:2px;background:#1b3fae;
  transition:background .2s}
.wa-tyre .wa-sub{font-size:10px;font-weight:700;white-space:nowrap}
.wa-wear{height:4px;margin-top:4px;border-radius:2px;background:rgba(0,0,0,.4);overflow:hidden}
.wa-wear i{display:block;height:100%;background:#2ecc71;border-radius:2px;transition:width .3s}
/* ---- damage ---- */
.wa-damage{display:flex;gap:8px;align-items:center}
.wa-damage svg{flex:0 0 auto}
.wa-damage-info{flex:1;font-variant-numeric:tabular-nums}
.wa-damage-pct{font-size:20px;font-weight:800;line-height:1.1}
.wa-damage-zone{color:#c7cedb;font-size:11px}
.wa-damage-hint{color:${COL.label};font-size:10px;margin-top:2px}
/* ---- pedals (stock Input monitor: vertical C / B / T / FFB) ---- */
.wa-pedals{display:flex;gap:8px;align-items:flex-end;padding:2px 4px 0}
.wa-pedal{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;
  font-variant-numeric:tabular-nums}
.wa-pedal .wa-val{font-size:10px;font-weight:700}
.wa-track{width:100%;max-width:30px;height:64px;border-radius:3px;position:relative;
  background:rgba(255,255,255,.1);overflow:hidden}
.wa-fill{position:absolute;left:0;right:0;bottom:0;height:0;border-radius:3px}
.wa-pedal label{font-size:9px;font-weight:800;letter-spacing:.1em;color:${COL.label}}
.wa-lamps{display:flex;gap:5px;margin-top:7px}
.wa-lamp{flex:1;text-align:center;font-size:9px;font-weight:800;letter-spacing:.1em;
  padding:2px 0;border-radius:3px;background:rgba(255,255,255,.07);color:#5a626c}
.wa-lamp.wa-on{background:${COL.yellow};color:#000}
.wa-lamp.wa-on-red{background:${COL.red};color:#fff}
.wa-steer{display:flex;align-items:center;gap:8px;margin-top:7px}
.wa-wheel{width:34px;height:34px;border:3px solid #c7cedb;border-radius:50%;position:relative;
  flex:0 0 auto;transition:transform .05s linear}
.wa-wheel::before{content:"";position:absolute;left:50%;top:50%;width:26px;height:3px;
  background:#c7cedb;transform:translate(-50%,-50%)}
.wa-wheel::after{content:"";position:absolute;left:50%;top:1px;width:4px;height:9px;
  background:${COL.red};transform:translateX(-50%);border-radius:2px}
.wa-steer-track{flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.12);position:relative}
.wa-steer-track::before{content:"";position:absolute;left:50%;top:-2px;width:1px;height:10px;
  background:rgba(255,255,255,.45)}
.wa-steer-dot{position:absolute;top:50%;left:50%;width:12px;height:12px;border-radius:50%;
  background:#fff;border:2px solid ${COL.red};transform:translate(-50%,-50%)}
.wa-steer-val{width:40px;text-align:right;font-variant-numeric:tabular-nums}
/* ---- session / fuel ---- */
.wa-kv{display:flex;justify-content:space-between;gap:8px;padding:2px 0;
  font-variant-numeric:tabular-nums}
.wa-kv span:first-child{color:${COL.label};font-size:10px;font-weight:700;letter-spacing:.1em;
  text-transform:uppercase;padding-top:1px}
.wa-kv span:last-child{text-align:right;font-weight:700;overflow:hidden;text-overflow:ellipsis;
  white-space:nowrap}
.wa-warn{color:#ffb02e!important}
.wa-bad{color:#ff5a5a!important}
.wa-good{color:#2ecc71!important}
.wa-blink{animation:wa-blink .6s steps(2,start) infinite}
@keyframes wa-blink{50%{opacity:.25}}
@media (max-width:720px){.wa-apps{width:208px;right:8px;top:64px;font-size:11px}
  .wa-best{display:none}}
`;

// ---------------------------------------------------------------- helpers

function isObj(v) { return v !== null && typeof v === 'object'; }

function num(v, fallback = NaN) {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function pick(obj, keys) {
  if (!isObj(obj)) return undefined;
  for (const k of keys) if (obj[k] !== undefined && obj[k] !== null) return obj[k];
  return undefined;
}

function str(v, fallback = '') {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return fallback;
}

// Seconds (or ms when implausibly large) -> "1:23.456"; junk -> em dash.
function fmtLapTime(v) {
  if (typeof v === 'string' && /[:.]/.test(v)) return v;
  let s = num(v);
  if (!Number.isFinite(s) || s <= 0) return '—';
  if (s > 1800) s /= 1000; // milliseconds
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec.toFixed(3).padStart(6, '0')}`;
}

function fmtClock(v) {
  let s = num(v);
  if (!Number.isFinite(s) || s < 0) return '—';
  if (s > 86400) s /= 1000;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

// Gap to leader / pole: leader is "—", never "+0.000" (recon standings).
function fmtGap(v, isLeader, lapsDown = 0) {
  if (isLeader) return '—';
  if (lapsDown >= 1) return `+${lapsDown} lap${lapsDown > 1 ? 's' : ''}`;
  if (typeof v === 'string' && v.trim()) return v.trim();
  const s = num(v);
  if (!Number.isFinite(s) || s === 0) return '—';
  // Laps-down only from producer progress data (lapsDown arg), never from
  // a time threshold: 90 s is not a lap on short or long circuits.
  return `${s > 0 ? '+' : ''}${s.toFixed(3)}`;
}

// 0..1 fraction, tolerating 0..100 percentages.
function frac(v) {
  const n = num(v);
  if (!Number.isFinite(n)) return NaN;
  return clamp(n > 1 && n <= 100 ? n / 100 : n, 0, 1);
}

// Colour ramp through [stop, r, g, b] entries, smooth RGB interpolation.
function ramp(stops, t) {
  t = clamp(t, stops[0][0], stops[stops.length - 1][0]);
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, r0, g0, b0] = stops[i - 1];
      const [t1, r1, g1, b1] = stops[i];
      const f = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
      const c = (a, b) => Math.round(a + (b - a) * f);
      return `rgb(${c(r0, r1)},${c(g0, g1)},${c(b0, b1)})`;
    }
  }
  const [, r, g, b] = stops[stops.length - 1];
  return `rgb(${r},${g},${b})`;
}

// Tyre temperature normalised to compound ideal: r = composite / idealTemp.
// r < 0.98 blue, 0.98-1.00 blue->green (via teal), ~1.00 optimum green,
// 1.00-1.02 green->red through yellow/orange, r > 1.02 red.
// (Live Telemetry / proTyres model, recon tyres-damage-fuel-deep §2.3.)
const TEMP_RATIO_STOPS = [
  [0.88, 27, 63, 174],    // #1B3FAE stone cold
  [0.98, 36, 86, 230],    // #2456E6 below window
  [0.995, 0, 194, 168],   // #00C2A8 warming teal
  [1.00, 0, 197, 51],     // #00C533 optimum
  [1.008, 119, 203, 19],  // #77CB13 hot yellow-green
  [1.014, 232, 200, 50],  // #E8C832 initial overheating
  [1.02, 255, 122, 0],    // #FF7A00 too hot
  [1.03, 225, 6, 0],      // #E10600 cooked
];
export function tyreColourForRatio(r) {
  return Number.isFinite(r) ? ramp(TEMP_RATIO_STOPS, r) : '#2456e6';
}

// Pressure ratio p = psi / idealPsi: blue <0.95, green at 1.00, red >1.05.
const PRESSURE_RATIO_STOPS = [
  [0.92, 36, 86, 230], [0.98, 0, 194, 168], [1.00, 0, 197, 51],
  [1.03, 232, 200, 50], [1.05, 225, 6, 0],
];

// Brake disc: blue <~150 °C, green operating window (peak ~400), red >600.
const BRAKE_STOPS = [
  [80, 27, 63, 174], [200, 30, 155, 216], [400, 0, 197, 51],
  [550, 255, 210, 31], [650, 225, 6, 0],
];

// Damage 0..1: undamaged pale outline -> light yellow -> bad orange -> kaput
// red (recon §6 thresholds: susp/gearbox >0-0.25 yellow, 0.25-0.60 orange,
// >0.60 red; light values only tint toward yellow).
const DAMAGE_STOPS = [
  [0, 216, 220, 226],     // #D8DCE2 undamaged
  [0.12, 255, 210, 31],   // #FFD21F light
  [0.45, 255, 122, 0],    // #FF7A00 bad
  [0.75, 225, 6, 0],      // #E10600 kaput
  [1, 140, 4, 0],
];
export function damageColourFor(v) {
  return ramp(DAMAGE_STOPS, clamp(num(v, 0), 0, 1));
}

// Class-chip palette (recon standings: P1 purple, P2 green, GT3 orange,
// TCR pink, CUP cyan; unknown class = grey, absent class = no chip).
const CLASS_COLOURS = {
  P1: '#9b30ff', P2: '#2ecc71', GT3: '#ff7a00', GT4: '#ffb02e',
  TCR: '#ff4fa3', CUP: '#22c3d6', LMP: '#9b30ff', F1: '#e10600',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function injectStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

// ---------------------------------------------------------------- factory

export function createApps(opts = {}) {
  const options = isObj(opts) ? opts : {};
  injectStyle();

  // Changed-value cache so per-frame update() only touches the DOM on change.
  const cache = new Map();
  function setText(node, text) {
    if (cache.get(node) !== text) { cache.set(node, text); node.textContent = text; }
  }
  const styleCache = new Map(); // node -> {prop: lastValue}
  function setStyle(node, prop, value) {
    let rec = styleCache.get(node);
    if (!rec) { rec = {}; styleCache.set(node, rec); }
    if (rec[prop] !== value) { rec[prop] = value; node.style[prop] = value; }
  }
  function setClass(node, className, on) {
    const recKey = `class:${className}`;
    let rec = styleCache.get(node);
    if (!rec) { rec = {}; styleCache.set(node, rec); }
    if (rec[recKey] !== on) { rec[recKey] = on; node.classList.toggle(className, on); }
  }
  function setAttr(node, name, value) {
    const recKey = `attr:${name}`;
    let rec = styleCache.get(node);
    if (!rec) { rec = {}; styleCache.set(node, rec); }
    if (rec[recKey] !== value) {
      rec[recKey] = value;
      if (value === null) node.removeAttribute(name);
      else node.setAttribute(name, value);
    }
  }

  // ---- visibility / collapse state --------------------------------------
  const visible = {};
  const collapsed = {};
  // Tower window cap: hud shrinks it on short viewports so the relative
  // widget below/above it stays on screen (12-row tower + 8-row relative
  // cannot both fit under the timing panel at 720p).
  const maxStandingRows = Math.min(MAX_STANDING_ROWS,
    Math.max(5, Math.round(num(options.maxStandingRows, MAX_STANDING_ROWS))));
  // Relative window (recon 4 ahead / 3 behind; hud shrinks on short screens).
  const relAhead = Math.min(6, Math.max(1, Math.round(num(options.relativeAhead, 4))));
  const relBehind = Math.min(6, Math.max(1, Math.round(num(options.relativeBehind, 3))));
  const visibleOpt = options.visible;
  for (const id of APP_IDS) {
    visible[id] = Array.isArray(visibleOpt)
      ? visibleOpt.includes(id)
      : !(isObj(options.apps) && options.apps[id] === false);
    collapsed[id] = isObj(options.collapsed) ? options.collapsed[id] === true : false;
  }

  // ---- DOM skeleton ------------------------------------------------------
  const root = el('div', 'wa-apps');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'HUD apps');

  const bar = el('div', 'wa-apps-bar');
  const grip = el('span', 'wa-apps-grip', '⠿');
  grip.title = 'Drag to move apps · double-click to reset';
  bar.appendChild(grip);
  const toggleBtns = {};
  for (const id of APP_IDS) {
    const btn = el('button', 'wa-apps-toggle', APP_META[id].short);
    btn.type = 'button';
    btn.dataset.app = id;
    btn.title = `Toggle ${APP_META[id].title} app`;
    btn.setAttribute('aria-pressed', String(visible[id]));
    toggleBtns[id] = btn;
    bar.appendChild(btn);
  }
  root.appendChild(bar);

  const sections = {}; // id -> {section, head, body}
  function makeSection(id) {
    const section = el('section', 'wa-app');
    section.dataset.app = id;
    const head = el('button', 'wa-app-head');
    head.type = 'button';
    head.dataset.collapse = id;
    head.setAttribute('aria-expanded', String(!collapsed[id]));
    head.append(el('span', '', APP_META[id].title), el('span', 'wa-chev', '▾'));
    const body = el('div', 'wa-app-body');
    section.append(head, body);
    section.hidden = !visible[id];
    section.classList.toggle('wa-collapsed', collapsed[id]);
    root.appendChild(section);
    sections[id] = { section, head, body };
    return body;
  }

  // Standings tower: micro-header + pooled rows. Rows live in their own
  // wrapper so the first row stays :first-child (P1) under external CSS.
  const standingsBody = makeSection('standings');
  const towerHead = el('div', 'wa-thead');
  const headPos = el('span', 'wa-pos', 'POS');
  headPos.style.background = 'transparent';
  headPos.style.color = COL.label;
  const headName = el('span', 'wa-name', 'Driver');
  const headInt = el('span', 'wa-best', 'Int');
  const headGap = el('span', 'wa-gap', 'Gap');
  headGap.style.color = COL.label;
  towerHead.append(headPos, headName, headInt, headGap);
  standingsBody.appendChild(towerHead);
  const tower = el('div', 'wa-tower');
  standingsBody.appendChild(tower);
  const standingRows = [];
  let standingsSep = null;
  for (let i = 0; i < MAX_STANDING_ROWS; i++) {
    const row = el('div', 'wa-row');
    const pos = el('span', 'wa-pos');
    const name = el('span', 'wa-name');
    const cls = el('span', 'wa-cls');
    cls.hidden = true;
    const nameText = el('span', 'wa-name-text');
    const delta = el('span', 'wa-delta');
    const tag = el('span', 'wa-tag');
    tag.hidden = true;
    name.append(cls, nameText, delta, tag);
    const int = el('span', 'wa-best');
    const gap = el('span', 'wa-gap');
    row.append(pos, name, int, gap);
    row.hidden = true;
    tower.appendChild(row);
    standingRows.push({ row, pos, name, cls, nameText, delta, tag, int, gap });
    if (i === 2) { // separator between pinned top-3 and the player window
      standingsSep = el('div', 'wa-sep', '···');
      standingsSep.hidden = true;
      tower.appendChild(standingsSep);
    }
  }
  const standingsEmpty = el('div', 'wa-empty', 'No standings yet');
  standingsBody.appendChild(standingsEmpty);

  // Relative: physical order around the player (recon P0), 4 ahead / 3 behind,
  // orange + ahead / cyan - behind (MyHud convention, stated in header).
  const relativeBody = makeSection('relative');
  const relHead = el('div', 'wa-thead');
  const relHeadPos = el('span', 'wa-pos', 'POS');
  relHeadPos.style.background = 'transparent'; relHeadPos.style.color = COL.label;
  const relHeadName = el('span', 'wa-name', 'Driver');
  const relHeadGap = el('span', 'wa-rel-gap', '+ ahead');
  relHeadGap.style.color = COL.label;
  relHead.append(relHeadPos, relHeadName, relHeadGap);
  relativeBody.appendChild(relHead);
  const relRows = [];
  for (let i = 0; i < 8; i++) {
    const row = el('div', 'wa-row');
    const pos = el('span', 'wa-pos');
    const name = el('span', 'wa-name');
    const tag = el('span', 'wa-tag'); tag.hidden = true;
    const nameText = el('span', 'wa-name-text');
    name.append(nameText, tag);
    const gap = el('span', 'wa-rel-gap');
    row.append(pos, name, gap);
    row.hidden = true;
    relativeBody.appendChild(row);
    relRows.push({ row, pos, nameText, tag, gap });
  }
  const relEmpty = el('div', 'wa-empty', 'No cars nearby');
  relativeBody.appendChild(relEmpty);

  // Tyres: FL FR / compound / RL RR. Each corner = 3 tread bars (I/M/O)
  // + 1 brake bar inboard (ACC widget geometry, scaled to the app stack).
  const tyresBody = makeSection('tyres');
  const tyreGrid = el('div', 'wa-tyres');
  tyresBody.appendChild(tyreGrid);
  const compoundLabel = el('div', 'wa-compound', 'DRY');
  const tyreBoxes = [];
  ['FL', 'FR', 'RL', 'RR'].forEach((label, i) => {
    if (i === 2) tyreGrid.appendChild(compoundLabel); // between the axles
    const box = el('div', 'wa-tyre');
    const head = el('div', 'wa-tyre-head');
    const temp = el('span', 'wa-temp', '—°');
    head.append(el('b', '', label), temp);
    const bars = el('div', 'wa-bars');
    const treads = [el('div', 'wa-tread'), el('div', 'wa-tread'), el('div', 'wa-tread')];
    const brake = el('div', 'wa-brake');
    brake.title = 'Brake disc';
    const inboardRight = i % 2 === 0; // left corners: brake bar on the right
    if (inboardRight) bars.append(...treads, brake);
    else bars.append(brake, ...treads);
    const sub = el('div', 'wa-sub', '— psi · life —');
    const wearTrack = el('div', 'wa-wear');
    const wearFill = el('i');
    wearTrack.appendChild(wearFill);
    box.append(head, bars, sub, wearTrack);
    tyreGrid.appendChild(box);
    tyreBoxes.push({ box, temp, sub, wearFill, treads, brake });
  });

  // Damage: top-down car silhouette SVG with colourable zones
  // (front/rear wings, nose, sides, cockpit, engine, gearbox, suspension).
  const damageBody = makeSection('damage');
  const damageWrap = el('div', 'wa-damage');
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 112');
  svg.setAttribute('width', '52');
  svg.setAttribute('height', '91');
  svg.setAttribute('aria-label', 'Car damage diagram');
  const zoneShapes = {};
  function zone(name, tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.setAttribute('fill', damageColourFor(0));
    node.setAttribute('stroke', 'rgba(0,0,0,.55)');
    node.setAttribute('stroke-width', '1');
    svg.appendChild(node);
    zoneShapes[name] = node;
    return node;
  }
  // Wheels/suspension first (under body edges), then body zones nose -> tail.
  zone('wheelFL', 'rect', { x: 2, y: 18, width: 10, height: 20, rx: 3 });
  zone('wheelFR', 'rect', { x: 52, y: 18, width: 10, height: 20, rx: 3 });
  zone('wheelRL', 'rect', { x: 2, y: 76, width: 10, height: 20, rx: 3 });
  zone('wheelRR', 'rect', { x: 52, y: 76, width: 10, height: 20, rx: 3 });
  zone('frontWing', 'rect', { x: 8, y: 2, width: 48, height: 6, rx: 2 });
  zone('front', 'path', { d: 'M18 36 L24 10 Q32 6 40 10 L46 36 Z' }); // nose / front clip
  zone('left', 'path', { d: 'M14 36 L24 36 L24 78 L14 78 Q11 57 14 36 Z' });
  zone('right', 'path', { d: 'M50 36 L40 36 L40 78 L50 78 Q53 57 50 36 Z' });
  zone('cockpit', 'path', { d: 'M24 36 L40 36 L40 62 L24 62 Z' });
  zone('engine', 'path', { d: 'M24 62 L40 62 L40 74 L24 74 Z' });
  zone('gearbox', 'path', { d: 'M24 74 L40 74 L40 80 L24 80 Z' });
  zone('rear', 'path', { d: 'M14 78 L50 78 L54 98 L10 98 Z' }); // rear clip
  zone('wing', 'rect', { x: 6, y: 100, width: 52, height: 6, rx: 2 }); // rear wing
  const damageInfo = el('div', 'wa-damage-info');
  const damagePct = el('div', 'wa-damage-pct', '0%');
  const damageZone = el('div', 'wa-damage-zone', 'No damage');
  const damageHint = el('div', 'wa-damage-hint', '');
  damageInfo.append(damagePct, damageZone, damageHint);
  damageWrap.append(svg, damageInfo);
  damageBody.appendChild(damageWrap);

  // Pedals: vertical bars in stock Input-monitor order C / B / T / FFB.
  const pedalsBody = makeSection('pedals');
  const pedalsRow = el('div', 'wa-pedals');
  pedalsBody.appendChild(pedalsRow);
  const pedalBars = {};
  for (const [key, label, colour] of [
    ['clutch', 'CLU', COL.blue],
    ['brake', 'BRK', COL.red],
    ['throttle', 'THR', '#2ecc71'],
    ['ffb', 'FFB', COL.label],
  ]) {
    const col = el('div', 'wa-pedal');
    const val = el('span', 'wa-val', '0%');
    const track = el('div', 'wa-track');
    const fill = el('div', 'wa-fill');
    fill.style.background = colour;
    track.appendChild(fill);
    col.append(val, track, el('label', '', label));
    pedalsRow.appendChild(col);
    pedalBars[key] = { fill, val, colour };
  }
  // Intervention lamps (Electronics app): yellow only while actually active.
  const lampsRow = el('div', 'wa-lamps');
  const lamps = {};
  for (const [key, label] of [['abs', 'ABS'], ['tc', 'TC'], ['drs', 'DRS'], ['hb', 'HB']]) {
    const lamp = el('span', 'wa-lamp', label);
    if (key === 'drs') lamp.hidden = true; // absent hardware = absent UI
    lampsRow.appendChild(lamp);
    lamps[key] = lamp;
  }
  pedalsBody.appendChild(lampsRow);
  const steerRow = el('div', 'wa-steer');
  const wheel = el('div', 'wa-wheel');
  const steerTrack = el('div', 'wa-steer-track');
  const steerDot = el('div', 'wa-steer-dot');
  steerTrack.appendChild(steerDot);
  const steerVal = el('span', 'wa-steer-val', '0°');
  steerRow.append(wheel, steerTrack, steerVal);
  pedalsBody.appendChild(steerRow);

  // Session / fuel: ACC field set (Fuel l, Fuel/Lap, Laps, to-finish).
  const sessionBody = makeSection('session');
  const sessionRows = {};
  const sessionLabels = {};
  for (const [key, label] of [
    ['mode', 'Mode'], ['conditions', 'Conditions'], ['lap', 'Lap'],
    ['fuel', 'Fuel'], ['perLap', 'Fuel / lap'], ['range', 'Laps left'],
    ['toFinish', 'To finish'], ['clock', 'Session'],
  ]) {
    const row = el('div', 'wa-kv');
    const labelEl = el('span', '', label);
    const value = el('span', '', '—');
    row.append(labelEl, value);
    sessionBody.appendChild(row);
    sessionRows[key] = value;
    sessionLabels[key] = labelEl;
  }

  // ---- interactions --------------------------------------------------------
  let offsetX = num(options.offsetX, 0) || 0;
  let offsetY = num(options.offsetY, 0) || 0;
  function applyOffset() {
    root.style.transform = offsetX || offsetY
      ? `translate(${Math.round(offsetX)}px,${Math.round(offsetY)}px)` : '';
  }
  applyOffset();

  function onBarClick(ev) {
    const btn = ev.target.closest ? ev.target.closest('[data-app]') : null;
    if (!btn || btn === grip) return;
    const id = btn.dataset.app;
    if (!APP_IDS.includes(id)) return;
    visible[id] = !visible[id];
    sections[id].section.hidden = !visible[id];
    btn.setAttribute('aria-pressed', String(visible[id]));
    if (typeof options.onToggle === 'function') options.onToggle(id, visible[id]);
  }
  bar.addEventListener('click', onBarClick);

  const headHandlers = [];
  for (const id of APP_IDS) {
    const { section, head } = sections[id];
    const handler = () => {
      collapsed[id] = !collapsed[id];
      section.classList.toggle('wa-collapsed', collapsed[id]);
      head.setAttribute('aria-expanded', String(!collapsed[id]));
      if (typeof options.onCollapse === 'function') options.onCollapse(id, collapsed[id]);
    };
    head.addEventListener('click', handler);
    headHandlers.push([head, handler]);
  }

  // Drag the whole stack by the grip; clamp so it stays reachable.
  let drag = null;
  function onGripDown(ev) {
    drag = { x: ev.clientX - offsetX, y: ev.clientY - offsetY };
    if (grip.setPointerCapture && ev.pointerId !== undefined) {
      try { grip.setPointerCapture(ev.pointerId); } catch { /* noop */ }
    }
    ev.preventDefault();
  }
  function onDragMove(ev) {
    if (!drag) return;
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    offsetX = clamp(ev.clientX - drag.x, -(w - 280), 0);
    offsetY = clamp(ev.clientY - drag.y, -64, h - 160);
    applyOffset();
  }
  function onDragEnd() { drag = null; }
  function onGripReset() { offsetX = 0; offsetY = 0; applyOffset(); }
  grip.addEventListener('pointerdown', onGripDown);
  grip.addEventListener('dblclick', onGripReset);
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
  }

  // ---- standings tower -----------------------------------------------------
  const prevPositions = new Map(); // entry key -> {pos, delta}
  function entryKey(e, i) {
    return e.id ?? e.index ?? str(pick(e, ['name', 'driver', 'driverName']), `row${i}`);
  }
  function lapsDownOf(e, leader) {
    if (!leader || e === leader) return 0;
    const prog = num(pick(e, ['totalProgress', 'progressTotal']));
    const leadProg = num(pick(leader, ['totalProgress', 'progressTotal']));
    if (Number.isFinite(prog) && Number.isFinite(leadProg)) {
      return Math.max(0, Math.floor(leadProg - prog + 0.02));
    }
    const lap = num(pick(e, ['lap', 'currentLap']));
    const leadLap = num(pick(leader, ['lap', 'currentLap']));
    const gap = num(pick(e, ['gapSec', 'gapToLeader', 'gapSeconds', 'gap']));
    // Display-lap difference alone can just be the start/finish line.
    if (Number.isFinite(lap) && Number.isFinite(leadLap)
      && leadLap - lap >= 1 && Number.isFinite(gap) && gap >= 75) {
      return Math.floor(leadLap - lap);
    }
    return 0;
  }

  function updateStandings(data, config, lapInfo) {
    if (!visible.standings || collapsed.standings) return;
    const raw = Array.isArray(data.standings) ? data.standings
      : Array.isArray(lapInfo && lapInfo.standings) ? lapInfo.standings : [];
    const entries = raw.filter(isObj).slice();
    entries.sort((a, b) => {
      const pa = num(pick(a, ['position', 'pos', 'place']), Infinity);
      const pb = num(pick(b, ['position', 'pos', 'place']), Infinity);
      return pa - pb;
    });
    const mode = str(data.mode ?? pick(config, ['mode', 'sessionType']), 'race').toLowerCase();
    const isRace = mode === 'race' || mode === 'quick-race' || mode === 'quickrace';
    setText(headInt, isRace ? 'Int' : 'Best');
    setText(headGap, 'Gap');

    const playerName = str(pick(config, ['playerName', 'driverName']) || options.playerName);
    const playerIndex = num(pick(data, ['playerIndex']), -1);
    const isPlayerEntry = (e) => e.isPlayer === true || e.player === true
      || e.isHuman === true || e.id === 'player'
      || (playerIndex >= 0 && num(e.index, -2) === playerIndex)
      || (playerName !== '' && str(pick(e, ['name', 'driver', 'driverName'])) === playerName);
    const playerAt = entries.findIndex(isPlayerEntry);

    // Fastest best lap (purple) across the whole field.
    let fastest = Infinity;
    for (const e of entries) {
      const b = num(pick(e, ['bestLapMs', 'bestLap', 'bestLapTime', 'fastestLap', 'best']));
      if (Number.isFinite(b) && b > 0) fastest = Math.min(fastest, b);
    }

    // Window: all rows if they fit; else top-3 pinned + separator + a
    // window around the player (or the next rows when no player is known).
    let indices;
    let showSep = false;
    if (entries.length <= maxStandingRows) {
      indices = entries.map((_, i) => i);
    } else if (playerAt >= maxStandingRows) {
      const tailCount = maxStandingRows - 3;
      let start = clamp(playerAt - Math.floor(tailCount / 2), 3,
        entries.length - tailCount);
      indices = [0, 1, 2];
      for (let i = start; i < start + tailCount; i++) indices.push(i);
      showSep = start > 3;
    } else {
      indices = Array.from({ length: maxStandingRows }, (_, i) => i);
    }
    if (standingsSep.hidden === showSep) standingsSep.hidden = !showSep;

    const leader = entries[0];
    for (let r = 0; r < MAX_STANDING_ROWS; r++) {
      const row = standingRows[r];
      if (r >= indices.length) {
        if (!row.row.hidden) row.row.hidden = true;
        continue;
      }
      if (row.row.hidden) row.row.hidden = false;
      const i = indices[r];
      const e = entries[i];
      const position = Math.round(num(pick(e, ['position', 'pos', 'place']), i + 1));
      const name = str(pick(e, ['name', 'driver', 'driverName', 'carName', 'id']),
        `Car ${position}`);
      const player = isPlayerEntry(e);
      const retired = e.retired === true || e.dnf === true || e.dsq === true;
      const inPit = e.inPit === true || e.pit === true || e.inPitLane === true;
      const penalty = e.penalty === true || num(e.penaltySec, 0) > 0;
      const lapDown = lapsDownOf(e, leader);

      setText(row.pos, String(position));
      setClass(row.pos, 'wa-p1', position === 1);
      setText(row.nameText, name);
      setAttr(row.name, 'title', name);

      const clsRaw = str(pick(e, ['class', 'carClass', 'className'])).toUpperCase();
      const clsText = clsRaw ? clsRaw.slice(0, 4) : '';
      if (row.cls.hidden === !!clsText) row.cls.hidden = !clsText;
      if (clsText) {
        setText(row.cls, clsText);
        setStyle(row.cls, 'background', CLASS_COLOURS[clsText] || '#8b94a3');
      }

      // Position-change badge, suppressed until lap 1 is complete
      // (grid shuffling would otherwise flash false deltas).
      const key = entryKey(e, i);
      const lapNo = num(pick(e, ['lap', 'currentLap']), 1);
      let rec = prevPositions.get(key);
      if (!rec) { rec = { pos: position, delta: 0 }; prevPositions.set(key, rec); }
      if (rec.pos !== position) {
        rec.delta = lapNo > 1 ? rec.pos - position : 0;
        rec.pos = position;
      }
      setText(row.delta, rec.delta > 0 ? ` ▲${rec.delta}`
        : rec.delta < 0 ? ` ▼${-rec.delta}` : '');
      setClass(row.delta, 'wa-delta-up', rec.delta > 0);
      setClass(row.delta, 'wa-delta-down', rec.delta < 0);

      const tagText = retired ? 'RET' : penalty ? 'PEN' : inPit ? 'PIT'
        : e.finished === true && isRace ? 'FIN' : '';
      if (row.tag.hidden === !!tagText) row.tag.hidden = !tagText;
      if (tagText) {
        setText(row.tag, tagText);
        setClass(row.tag, 'wa-tag-pit', tagText === 'PIT' || tagText === 'FIN');
        setClass(row.tag, 'wa-tag-pen', tagText === 'PEN');
        setClass(row.tag, 'wa-tag-ret', tagText === 'RET');
      }

      const gapVal = pick(e, ['gapSec', 'gapToLeader', 'gapSeconds', 'gap']);
      setText(row.gap, fmtGap(gapVal, i === 0, lapDown));
      if (isRace) {
        // Interval to the car directly ahead in classification order.
        let intText = '—';
        if (i > 0) {
          const ahead = entries[i - 1];
          const lapDiff = lapsDownOf(e, ahead);
          const iv = num(pick(e, ['intervalSec', 'interval', 'intSec']));
          const g = num(gapVal);
          const ga = num(pick(ahead, ['gapSec', 'gapToLeader', 'gapSeconds', 'gap']));
          if (lapDiff >= 1) intText = `+${lapDiff} lap${lapDiff > 1 ? 's' : ''}`;
          else if (Number.isFinite(iv)) intText = `${iv >= 0 ? '+' : ''}${iv.toFixed(3)}`;
          else if (Number.isFinite(g) && Number.isFinite(ga)) {
            const d = g - ga;
            intText = `${d >= 0 ? '+' : ''}${d.toFixed(3)}`;
          }
        }
        setText(row.int, intText);
        setClass(row.int, 'wa-fastest', false);
        setClass(row.int, 'wa-bestlap', false);
      } else {
        const best = pick(e, ['bestLapMs', 'bestLap', 'bestLapTime', 'fastestLap', 'best']);
        setText(row.int, fmtLapTime(best));
        setClass(row.int, 'wa-bestlap', true);
        setClass(row.int, 'wa-fastest',
          Number.isFinite(fastest) && num(best) === fastest);
      }
      setClass(row.row, 'wa-player', player);
      setClass(row.row, 'wa-dim', (inPit || retired || lapDown >= 1) && !player);
    }
    const empty = indices.length === 0;
    if (standingsEmpty.hidden === empty) standingsEmpty.hidden = !empty;
    if (towerHead.hidden === !empty) towerHead.hidden = empty;
  }

  function updateRelative(data, lapInfo) {
    if (!visible.relative || collapsed.relative) return;
    const raw = Array.isArray(data.standings) ? data.standings : [];
    const entries = raw.filter(isObj);
    const playerIndex = num(pick(data, ['playerIndex']), -1);
    const me = entries.find((e) => e.isPlayer === true
      || (playerIndex >= 0 && num(e.index, -2) === playerIndex));
    const myProg = me ? num(pick(me, ['progress'])) : NaN;
    if (!me || !Number.isFinite(myProg) || entries.length < 2) {
      relRows.forEach((r) => { r.row.hidden = true; });
      relEmpty.hidden = false;
      return;
    }
    relEmpty.hidden = true;
    // Signed spline distance to player, wrapped to [-0.5, 0.5): + = ahead.
    const wrap = (d) => d - Math.round(d);
    const scaleSec = (() => {
      const b = num(pick(me, ['bestLapMs'])) || num(pick(lapInfo, ['bestLapMs', 'sessionBestLapMs']));
      if (Number.isFinite(b) && b > 10000) return b / 1000;
      // No lap time yet: estimate from track length at ~45 m/s average
      // (Brands 1.93km -> ~43s, Monza 5.79km -> ~129s) instead of flat 90s,
      // which inflated short-circuit relative gaps ~2x on lap 1.
      const len = num(pick(data.trackDef, ['lengthM']))
        || (num(pick(data.trackDef, ['lengthKm'])) * 1000);
      return Number.isFinite(len) && len > 500
        ? Math.min(200, Math.max(30, len / 45)) : 90;
    })();
    const rel = entries.map((e) => ({
      e, d: e === me ? 0 : wrap(num(pick(e, ['progress']), myProg) - myProg),
      laps: Math.round(num(pick(e, ['totalProgress']), 0) - num(pick(me, ['totalProgress']), 0)),
    })).sort((a, b) => b.d - a.d);
    const at = rel.findIndex((r) => r.e === me);
    const win = rel.slice(Math.max(0, at - relAhead), at + relBehind + 1);
    relRows.forEach((row, i) => {
      const r = win[i];
      if (!r) { row.row.hidden = true; return; }
      row.row.hidden = false;
      const e = r.e, isMe = e === me;
      setText(row.pos, String(Math.round(num(pick(e, ['position']), 0)) || '–'));
      setClass(row.pos, 'wa-p1', num(pick(e, ['position'])) === 1);
      setText(row.nameText, str(pick(e, ['name', 'driver', 'driverName']), 'Car'));
      const tagText = e.inPit ? 'PIT' : r.laps !== 0 ? `${r.laps > 0 ? '+' : ''}${r.laps}L` : '';
      row.tag.hidden = !tagText;
      if (tagText) setText(row.tag, tagText);
      setClass(row.tag, 'wa-tag-pit', tagText === 'PIT');
      const gapSec = r.d * scaleSec;
      setText(row.gap, isMe ? '—' : `${gapSec >= 0 ? '+' : '−'}${Math.abs(gapSec).toFixed(1)}`);
      setClass(row.gap, 'wa-rel-ahead', !isMe && gapSec > 0);
      setClass(row.gap, 'wa-rel-behind', !isMe && gapSec <= 0);
      setClass(row.gap, 'wa-rel-me', isMe);
      setClass(row.row, 'wa-player', isMe);
      setClass(row.row, 'wa-dim', !!e.inPit && !isMe);
    });
  }

  // ---- tyres ---------------------------------------------------------------
  // Per-corner value from array [fl,fr,rl,rr], object {fl,fr,rl,rr}, or scalar.
  // Corner entries may themselves be {core,inner,middle,outer} / [i,m,o].
  function cornerEntry(v) {
    if (Array.isArray(v)) {
      const [inner, middle, outer] = v.map((x) => num(x));
      const core = num(v[3], middle);
      return { core, inner, middle, outer };
    }
    if (isObj(v)) {
      const core = num(pick(v, ['core', 'temp', 'temperature', 'value']));
      const inner = num(pick(v, ['inner', 'i', 'inside']), core);
      const middle = num(pick(v, ['middle', 'm', 'centre', 'center']), core);
      const outer = num(pick(v, ['outer', 'o', 'outside']), core);
      // Composite temp = 0.75*core + 0.25*mean(I,M,O) when core is known.
      const composite = Number.isFinite(core)
        && [inner, middle, outer].every(Number.isFinite)
        ? 0.75 * core + 0.25 * ((inner + middle + outer) / 3) : core;
      return { core: composite, inner, middle, outer };
    }
    const s = num(v);
    return { core: s, inner: s, middle: s, outer: s };
  }
  function cornerTemps(v) {
    if (Array.isArray(v)) return [0, 1, 2, 3].map((i) => cornerEntry(v[i]));
    if (isObj(v)) {
      return [
        cornerEntry(pick(v, ['fl', 'FL', 'frontLeft', 'lf'])),
        cornerEntry(pick(v, ['fr', 'FR', 'frontRight', 'rf'])),
        cornerEntry(pick(v, ['rl', 'RL', 'rearLeft', 'lr'])),
        cornerEntry(pick(v, ['rr', 'RR', 'rearRight'])),
      ];
    }
    const s = cornerEntry(v);
    return [s, s, s, s];
  }
  function cornerValues(v) {
    if (Array.isArray(v)) return [0, 1, 2, 3].map((i) => num(v[i]));
    if (isObj(v)) {
      return [
        num(pick(v, ['fl', 'FL', 'frontLeft', 'lf'])),
        num(pick(v, ['fr', 'FR', 'frontRight', 'rf'])),
        num(pick(v, ['rl', 'RL', 'rearLeft', 'lr'])),
        num(pick(v, ['rr', 'RR', 'rearRight'])),
      ];
    }
    const s = num(v);
    return [s, s, s, s];
  }

  // Compound ideals: only applied when the caller actually reports a
  // compound (and real temps) — otherwise the vehicle model's scalar
  // temperature is centred on its 92 °C start / in-window value.
  const COMPOUND_IDEALS = [
    [/wet|rain/, { temp: 40, psi: 30.0, label: 'WET' }],
    [/inter/, { temp: 55, psi: 29.0, label: 'INT' }],
    [/soft/, { temp: 95, psi: 26.5, label: 'SOFT' }],
    [/medium/, { temp: 90, psi: 26.5, label: 'MED' }],
    [/hard/, { temp: 85, psi: 26.5, label: 'HARD' }],
    [/street|road/, { temp: 72, psi: 31.5, label: 'ROAD' }],
  ];

  function updateTyres(data, state, config) {
    if (!visible.tyres || collapsed.tyres) return;
    const carDef = isObj(data.carDef) ? data.carDef : {};
    const compoundRaw = str(pick(state, ['compound', 'tyreCompound', 'tireCompound'])
      ?? pick(config, ['compound', 'tyreCompound'])
      ?? pick(carDef, ['compound'])).toLowerCase();
    const compound = COMPOUND_IDEALS.find(([re]) => re.test(compoundRaw));
    const rawTemps = pick(state, ['tyreTemps', 'tireTemps', 'tyreTemperature', 'tyreTemp']);
    const hasRealTemps = Array.isArray(rawTemps) || isObj(rawTemps);
    const idealTemp = num(pick(state, ['tyreIdealTemp', 'idealTyreTemp', 'idealTemp'])
      ?? pick(config, ['tyreIdealTemp', 'idealTyreTemp'])
      ?? pick(carDef, ['tyreIdealTemp', 'idealTyreTemp'])
      ?? options.idealTyreTemp,
    compound && hasRealTemps ? compound[1].temp : 92);
    const idealPsi = num(pick(state, ['tyreIdealPsi', 'idealPressurePsi', 'idealPsi'])
      ?? pick(config, ['tyreIdealPsi', 'idealPsi'])
      ?? options.idealTyrePsi,
    compound ? compound[1].psi : 26.5);
    setText(compoundLabel, compound ? compound[1].label
      : compoundRaw ? compoundRaw.toUpperCase().slice(0, 6) : 'DRY');

    const slipF = Math.abs(num(state.slipAngleF, 0));
    const slipR = Math.abs(num(state.slipAngleR, 0));
    const slipDeg = (s) => (s < 1.5 ? s * 57.2958 : s); // radians, tolerate degrees
    const gLat = num(state.gLat, 0);
    const gLong = num(state.gLong, 0);
    const speed = Math.abs(num(state.speedKmh, 0));
    const temps = cornerTemps(rawTemps);
    const scalarTemp = !hasRealTemps && Number.isFinite(num(rawTemps));
    const realPressures = cornerValues(
      pick(state, ['tyrePressures', 'tyrePressure', 'tirePressures', 'pressuresPsi']));
    const brakeTemps = cornerValues(
      pick(state, ['brakeTemps', 'brakeTemp', 'brakeDiscTemps']));
    // tyreWear: 0 = new, 1 = fully worn (percentages tolerated).
    const wear = cornerValues(pick(state, ['tyreWear', 'tireWear', 'tyreWear01']));
    const hasWear = wear.some((w) => Number.isFinite(w));
    const brakeInput = clamp(frac(pick(state, ['brake']) ?? pick(data.input, ['brake'])) || 0, 0, 1);
    // Load transfer proxy: braking loads the front, cornering loads the
    // outside pair (gLat > 0 = accelerating right = load on the left).
    const frontLoad = clamp(-gLong, -1, 1.5);
    const sideLoad = clamp(gLat, -2, 2);
    const loads = [
      frontLoad + sideLoad, frontLoad - sideLoad,
      -frontLoad * 0.6 + sideLoad, -frontLoad * 0.6 - sideLoad,
    ];
    const slips = [slipDeg(slipF), slipDeg(slipF), slipDeg(slipR), slipDeg(slipR)];
    const pressureOffsets = [0, 0.1, -0.2, -0.1]; // stable per-corner stagger

    for (let i = 0; i < 4; i++) {
      const box = tyreBoxes[i];
      let entry = temps[i];
      let temp = entry.core;
      if (!Number.isFinite(temp)) {
        // Proxy: rolling baseline + slip heat + load heat, capped sane.
        temp = clamp(idealTemp - 14 + Math.min(12, speed * 0.05)
          + Math.min(38, slips[i] * 2.4)
          + Math.max(-6, loads[i] * 5), 35, idealTemp * 1.25);
        entry = { core: temp, inner: temp + 3, middle: temp + 1, outer: temp - 3 };
      } else if (scalarTemp) {
        // One scalar model temp: spread corners by load/slip around it.
        temp = clamp(temp + clamp(loads[i] * 2.2, -5, 6)
          + Math.min(6, slips[i] * 0.35), 35, idealTemp * 1.3);
        entry = { core: temp, inner: temp + 3, middle: temp + 1, outer: temp - 3 };
      }
      const ratio = idealTemp > 0 ? temp / idealTemp : NaN;
      const pressure = Number.isFinite(realPressures[i])
        ? realPressures[i]
        : idealPsi + (temp - idealTemp) * 0.02 + pressureOffsets[i];
      const life = hasWear && Number.isFinite(wear[i])
        ? clamp(1 - frac(wear[i]), 0, 1) : NaN;

      setStyle(box.box, 'background', tyreColourForRatio(ratio));
      setText(box.temp, `${Math.round(temp)}°`);
      // Tread bars: surface caps over core colour; middle bar grows/shrinks
      // with pressure error (raised = over, sunken = under, flush = ideal).
      const spread = [entry.inner, entry.middle, entry.outer];
      for (let b = 0; b < 3; b++) {
        const bt = Number.isFinite(spread[b]) ? spread[b] : temp;
        const core = tyreColourForRatio(bt / idealTemp);
        const surface = tyreColourForRatio((bt - idealTemp * 0.008) / idealTemp);
        setStyle(box.treads[b], 'background',
          `linear-gradient(180deg,${surface},${core} 35%,${core} 65%,${surface})`);
      }
      const midOffset = clamp((pressure - idealPsi) / 1.0, -1.2, 1.2) * 5;
      setStyle(box.treads[1], 'height', `${Math.round(34 + midOffset * 2)}px`);
      // Brake bar: disc temp if reported, else pedal-load estimate
      // (blue on straights, green under braking, yellow at zone end).
      const brakeTemp = Number.isFinite(brakeTemps[i]) ? brakeTemps[i]
        : 110 + brakeInput * (i < 2 ? 430 : 300) + Math.min(60, speed * 0.15);
      setStyle(box.brake, 'background', ramp(BRAKE_STOPS, brakeTemp));
      // Psi coloured by pressure ratio; signed delta vs ideal alongside.
      const deltaPsi = pressure - idealPsi;
      setText(box.sub, `${pressure.toFixed(1)} psi ${deltaPsi >= 0 ? '+' : ''}${deltaPsi.toFixed(1)}`
        + ` · life ${Number.isFinite(life) ? `${Math.round(life * 100)}%` : '—'}`);
      setStyle(box.sub, 'color', ramp(PRESSURE_RATIO_STOPS,
        idealPsi > 0 ? pressure / idealPsi : 1));
      setStyle(box.wearFill, 'width',
        Number.isFinite(life) ? `${Math.round(life * 100)}%` : '0%');
      setStyle(box.wearFill, 'background', !Number.isFinite(life) ? '#5a626c'
        : life >= 0.98 ? '#2ecc71' : life >= 0.96 ? COL.yellow : COL.red);
    }
  }

  // ---- damage --------------------------------------------------------------
  function damageZones(state) {
    const d = pick(state, ['damage', 'damage01', 'carDamage']);
    const zones = {
      front: 0, frontWing: 0, rear: 0, left: 0, right: 0, cockpit: 0,
      engine: 0, gearbox: 0, wing: 0,
      wheelFL: 0, wheelFR: 0, wheelRL: 0, wheelRR: 0,
    };
    if (isObj(d) && !Array.isArray(d)) {
      zones.front = frac(pick(d, ['front', 'nose', 'frontClip'])) || 0;
      zones.frontWing = frac(pick(d, ['frontWing', 'splitter']), NaN);
      if (!Number.isFinite(zones.frontWing)) zones.frontWing = zones.front;
      zones.rear = frac(pick(d, ['rear', 'rearClip', 'back'])) || 0;
      zones.left = frac(pick(d, ['left', 'sideLeft'])) || 0;
      zones.right = frac(pick(d, ['right', 'sideRight'])) || 0;
      zones.cockpit = frac(pick(d, ['cockpit', 'chassis', 'body', 'aero'])) || 0;
      zones.engine = frac(pick(d, ['engine', 'powertrain'])) || 0;
      zones.gearbox = frac(pick(d, ['gearbox', 'transmission']), NaN);
      if (!Number.isFinite(zones.gearbox)) zones.gearbox = zones.engine * 0.8;
      zones.wing = frac(pick(d, ['wing', 'rearWing', 'spoiler']), NaN);
      if (!Number.isFinite(zones.wing)) zones.wing = zones.rear;
      const wheels = cornerValues(pick(d, ['wheels', 'suspension', 'tyres', 'tires']));
      [zones.wheelFL, zones.wheelFR, zones.wheelRL, zones.wheelRR] =
        wheels.map((w) => frac(w) || 0);
      const overall = frac(pick(d, ['overall', 'total', 'value']));
      return { zones, overall: Number.isFinite(overall)
        ? overall : Math.max(...Object.values(zones)) };
    }
    if (Array.isArray(d)) {
      // [front, rear, left, right]; values >1.5 read as BODY_DAMAGE km/h
      // (yellow >0-15, orange 15-35, red >35 -> normalised by /50).
      const body = (v) => {
        const n = num(v, 0);
        return n > 1.5 ? clamp(n / 50, 0, 1) : frac(n) || 0;
      };
      zones.front = body(d[0]);
      zones.rear = body(d[1]);
      zones.left = body(d[2]);
      zones.right = body(d[3]);
      zones.frontWing = zones.front;
      zones.cockpit = Math.max(zones.left, zones.right) * 0.6;
      zones.engine = zones.front * 0.7;
      zones.gearbox = zones.rear * 0.5;
      zones.wing = zones.rear;
      return { zones, overall: Math.max(...Object.values(zones)) };
    }
    // Scalar overall damage (CONTRACT shape): front takes the brunt,
    // the rest only tints until damage is genuinely severe.
    const overall = frac(d) || 0;
    zones.front = overall;
    zones.frontWing = overall * 0.9;
    zones.left = overall * 0.55;
    zones.right = overall * 0.55;
    zones.rear = overall * 0.35;
    zones.wing = overall * 0.35;
    zones.engine = overall * 0.45;
    zones.gearbox = overall * 0.3;
    zones.cockpit = overall * 0.25;
    zones.wheelFL = zones.wheelFR = overall * 0.5;
    zones.wheelRL = zones.wheelRR = overall * 0.3;
    return { zones, overall };
  }

  const ZONE_LABELS = {
    front: 'Front clip', frontWing: 'Front wing', rear: 'Rear clip',
    left: 'Left side', right: 'Right side', cockpit: 'Chassis',
    engine: 'Engine', gearbox: 'Gearbox', wing: 'Rear wing',
    wheelFL: 'Front-left suspension', wheelFR: 'Front-right suspension',
    wheelRL: 'Rear-left suspension', wheelRR: 'Rear-right suspension',
  };
  const ZONE_HINTS = [
    [/suspension/, 'Steering pull / vibration likely'],
    [/engine|gearbox/, 'Power loss likely'],
    [/wing|front|rear/, 'Aero balance / top speed affected'],
    [/side|chassis/, 'Aero drag increased'],
  ];
  let lastDamageOverall = 0;
  let damageFlashUntil = 0;

  function updateDamage(state) {
    if (!visible.damage || collapsed.damage) return;
    const { zones, overall } = damageZones(state);
    // Pop on impact: flash the panel border briefly when damage jumps;
    // severe (red) damage keeps the warning state via the % colour.
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (overall - lastDamageOverall > 0.02) damageFlashUntil = now + 1400;
    lastDamageOverall = overall;
    setClass(sections.damage.section, 'wa-flash', now < damageFlashUntil);

    let worst = null;
    let worstVal = 0;
    for (const [name, value] of Object.entries(zones)) {
      const shape = zoneShapes[name];
      if (shape) {
        const fill = damageColourFor(value);
        let rec = styleCache.get(shape);
        if (!rec) { rec = {}; styleCache.set(shape, rec); }
        if (rec.fill !== fill) { rec.fill = fill; shape.setAttribute('fill', fill); }
      }
      if (value > worstVal) { worstVal = value; worst = name; }
    }
    setText(damagePct, `${Math.round(overall * 100)}%`);
    setClass(damagePct, 'wa-warn', overall >= 0.25 && overall < 0.6);
    setClass(damagePct, 'wa-bad', overall >= 0.6);
    setText(damageZone, overall < 0.02
      ? 'No damage'
      : `Worst: ${ZONE_LABELS[worst] || worst} ${Math.round(worstVal * 100)}%`);
    let hint = '';
    if (worstVal >= 0.6) hint = 'Severe — pit for repair';
    else if (worstVal >= 0.25 && worst) {
      const hit = ZONE_HINTS.find(([re]) => re.test(ZONE_LABELS[worst] || ''));
      hint = hit ? hit[1] : '';
    }
    setText(damageHint, hint);
  }

  // ---- pedals --------------------------------------------------------------
  function updatePedals(data, state) {
    if (!visible.pedals || collapsed.pedals) return;
    const input = isObj(data.input) ? data.input
      : isObj(state.input) ? state.input : {};
    const read = (keys) => {
      const v = pick(input, keys);
      const w = v !== undefined ? v : pick(state, keys);
      const f = frac(w);
      return Number.isFinite(f) ? f : 0;
    };
    // FFB: reported force if present, else steering-load estimate from
    // lateral g; grey bar turns red at clipping (>=98%).
    let ffb = frac(pick(state, ['ffb', 'forceFeedback', 'ffbForce'])
      ?? pick(input, ['ffb', 'forceFeedback']));
    if (!Number.isFinite(ffb)) {
      ffb = clamp(Math.abs(num(state.gLat, 0)) * 0.42
        + Math.min(0.18, Math.abs(num(state.speedKmh, 0)) * 0.0006), 0, 1);
    }
    const values = {
      clutch: read(['clutch']),
      brake: read(['brake']),
      throttle: read(['throttle', 'gas', 'accelerator']),
      ffb,
    };
    for (const key of Object.keys(pedalBars)) {
      const pct = Math.round(values[key] * 100);
      setStyle(pedalBars[key].fill, 'height', `${pct}%`);
      setText(pedalBars[key].val, `${pct}%`);
      if (key === 'ffb') {
        setStyle(pedalBars[key].fill, 'background',
          values.ffb >= 0.98 ? COL.red : pedalBars[key].colour);
      }
    }
    // ABS/TC lamps light yellow only while intervening, not merely enabled.
    const absOn = state.absActive === true || data.absActive === true;
    const tcOn = state.tcActive === true || data.tcActive === true;
    setClass(lamps.abs, 'wa-on', absOn);
    setClass(lamps.tc, 'wa-on', tcOn);
    const drs = pick(state, ['drsOpen', 'drs', 'drsActive']);
    if (drs !== undefined && lamps.drs.hidden) lamps.drs.hidden = false;
    setClass(lamps.drs, 'wa-on', drs === true || drs === 'open');
    setClass(lamps.hb, 'wa-on-red',
      state.handbrake === true || input.handbrake === true);

    // Steering: prefer normalised steer (-1..1), else steeringAngle radians.
    let steer = num(pick(input, ['steer', 'steering']));
    if (!Number.isFinite(steer)) steer = num(pick(state, ['steer', 'steering']));
    let degrees;
    if (Number.isFinite(steer) && Math.abs(steer) <= 1.2) {
      degrees = clamp(steer, -1, 1) * 180;
    } else {
      const angle = num(pick(state, ['steeringAngle', 'wheelAngle']), 0);
      // Radians at the road wheel (~±0.55) or at the rim (~±3.1): scale up.
      degrees = Math.abs(angle) <= 0.8 ? angle * 57.2958 * 4.5 : angle * 57.2958;
      degrees = clamp(degrees, -270, 270);
    }
    const norm = clamp(degrees / 180, -1, 1);
    setStyle(wheel, 'transform', `rotate(${Math.round(degrees)}deg)`);
    setStyle(steerDot, 'left', `${(50 + norm * 46).toFixed(1)}%`);
    setText(steerVal, `${degrees > 0 ? '+' : ''}${Math.round(degrees)}°`);
  }

  // ---- session / fuel --------------------------------------------------------
  const WEATHER_ICONS = [
    [/thunder|storm/, '⛈'], [/rain|wet|shower|drizzle/, '☂'],
    [/snow|ice/, '❄'], [/fog|mist|haze/, '≋'],
    [/overcast|cloud/, '☁'], [/clear|sun|dry/, '☀'],
  ];
  function weatherText(config, settings) {
    const raw = str(pick(config, ['weather', 'conditions'])
      || pick(settings, ['weather', 'conditions']), 'Clear');
    const lower = raw.toLowerCase();
    const hit = WEATHER_ICONS.find(([re]) => re.test(lower));
    const label = raw.charAt(0).toUpperCase() + raw.slice(1);
    return `${hit ? hit[1] : '☀'} ${label}`;
  }

  function timeText(config, settings) {
    const raw = pick(config, ['timeOfDay', 'time', 'startTime'])
      ?? pick(settings, ['timeOfDay', 'time']);
    if (typeof raw === 'string' && raw.trim()) {
      const s = raw.trim();
      const lower = s.toLowerCase();
      const icon = /night|midnight/.test(lower) ? '☾'
        : /dawn|sunrise|morning/.test(lower) ? '☀'
        : /dusk|sunset|evening/.test(lower) ? '◐' : '◷';
      return `${icon} ${s.charAt(0).toUpperCase() + s.slice(1)}`;
    }
    const hour = num(raw);
    if (Number.isFinite(hour) && hour >= 0 && hour <= 24) {
      const h = Math.floor(hour);
      const m = Math.floor((hour - h) * 60);
      const icon = h < 5 || h >= 20 ? '☾' : h < 8 || h >= 17 ? '◐' : '☀';
      return `${icon} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return '◷ Day';
  }

  // Measured consumption: fuel used over completed laps (rolling mean of
  // the last 5). Kept in the fuel value's own units (fraction or litres)
  // so laps-left is exact even when tank capacity is only an estimate.
  const fuelTrack = { lap: NaN, fuel: NaN, samples: [] };
  function measureConsumption(lap, fuelRaw) {
    if (!Number.isFinite(lap) || !Number.isFinite(fuelRaw)) return;
    if (!Number.isFinite(fuelTrack.lap)) {
      fuelTrack.lap = lap; fuelTrack.fuel = fuelRaw; return;
    }
    if (fuelRaw > fuelTrack.fuel + 1e-9) { // refuel / reset: re-baseline
      fuelTrack.lap = lap; fuelTrack.fuel = fuelRaw; return;
    }
    if (lap > fuelTrack.lap) {
      const used = (fuelTrack.fuel - fuelRaw) / (lap - fuelTrack.lap);
      if (used > 0) {
        fuelTrack.samples.push(used);
        if (fuelTrack.samples.length > 5) fuelTrack.samples.shift();
      }
      fuelTrack.lap = lap; fuelTrack.fuel = fuelRaw;
    }
  }

  function updateSession(data, state, lapInfo, config, settings) {
    if (!visible.session || collapsed.session) return;
    const carDef = isObj(data.carDef) ? data.carDef : {};
    const modeRaw = data.mode ?? pick(config, ['mode', 'sessionType', 'raceMode'])
      ?? pick(lapInfo, ['mode', 'phase']);
    const modeName = isObj(modeRaw)
      ? str(pick(modeRaw, ['name', 'label', 'id']), 'Practice')
      : str(modeRaw, 'Practice');
    setText(sessionRows.mode,
      modeName.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
    setText(sessionRows.conditions,
      `${weatherText(config, settings)} · ${timeText(config, settings)}`);

    const completed = num(pick(lapInfo, ['completedLaps']));
    const lap = num(pick(lapInfo, ['lap', 'currentLap', 'lapNumber'])
      ?? pick(state, ['lap', 'currentLap']));
    const totalLaps = num(pick(lapInfo, ['totalLaps', 'laps'])
      ?? pick(config, ['laps', 'totalLaps', 'lapCount']));
    setText(sessionRows.lap, Number.isFinite(lap)
      ? `${Math.max(1, Math.round(lap))}${Number.isFinite(totalLaps) && totalLaps > 0
        ? ` / ${Math.round(totalLaps)}` : ''}`
      : '—');

    // Fuel: state.fuel is litres, or a 0..1 fraction of capacity (CONTRACT).
    const fuelRaw = num(pick(state, ['fuel', 'fuelLitres', 'fuelLevel'])
      ?? pick(data, ['fuel']));
    const capacity = num(pick(config, ['fuelCapacity', 'fuelCapacityL', 'tankCapacity'])
      ?? pick(carDef, ['fuelCapacity', 'fuelCapacityL', 'tankCapacity', 'tankCapacityL'])
      ?? pick(state, ['fuelCapacity']), 55);
    const lapForFuel = Number.isFinite(completed) ? completed
      : Number.isFinite(lap) ? lap - 1 : NaN;
    measureConsumption(lapForFuel, fuelRaw);

    // Consumption per lap: caller-provided wins, else measured, else "--"
    // until one completed lap (ACC/Sidekick show no figure before that).
    const providedPerLapL = num(pick(config, ['fuelPerLap', 'consumptionPerLap'])
      ?? pick(lapInfo, ['fuelPerLap', 'fuelUsedPerLap'])
      ?? pick(state, ['fuelPerLap']));
    const measured = fuelTrack.samples.length
      ? fuelTrack.samples.reduce((a, b) => a + b, 0) / fuelTrack.samples.length
      : NaN;
    const isFraction = Number.isFinite(fuelRaw) && fuelRaw <= 1;
    const perLapUnits = Number.isFinite(providedPerLapL) && providedPerLapL > 0
      ? (isFraction ? providedPerLapL / capacity : providedPerLapL)
      : measured;

    if (Number.isFinite(fuelRaw) && fuelRaw >= 0) {
      const litres = isFraction ? fuelRaw * capacity : fuelRaw;
      const perLapL = Number.isFinite(perLapUnits)
        ? (isFraction ? perLapUnits * capacity : perLapUnits) : NaN;
      const lapsLeft = Number.isFinite(perLapUnits) && perLapUnits > 0
        ? fuelRaw / perLapUnits : NaN;
      setText(sessionRows.fuel, `${litres.toFixed(1)} l`);
      setText(sessionRows.perLap, Number.isFinite(perLapL)
        ? `${perLapL.toFixed(2)} l` : '--');
      // ACC shows integer laps floored (35.0 l / 1.88 = 18.6 -> 18).
      setText(sessionRows.range, Number.isFinite(lapsLeft)
        ? `${Math.floor(lapsLeft)} laps` : '--');
      setClass(sessionRows.range, 'wa-warn',
        Number.isFinite(lapsLeft) && lapsLeft < 3 && lapsLeft >= 1);
      setClass(sessionRows.range, 'wa-bad',
        Number.isFinite(lapsLeft) && lapsLeft < 1);
      setClass(sessionRows.range, 'wa-blink',
        Number.isFinite(lapsLeft) && lapsLeft < 1 && lapsLeft > 0);
      setClass(sessionRows.fuel, 'wa-bad', litres <= 0.05);

      // Top-up needed to finish (race with a lap count + known consumption).
      const progress = clamp(num(pick(lapInfo, ['progress']), 0), 0, 1);
      const lapsToRun = Number.isFinite(totalLaps) && totalLaps > 0
        && Number.isFinite(lap)
        ? Math.max(0, totalLaps - (lap - 1) - progress) : NaN;
      if (Number.isFinite(lapsToRun) && Number.isFinite(perLapUnits)
        && perLapUnits > 0) {
        const shortUnits = perLapUnits * lapsToRun - fuelRaw;
        const shortL = isFraction ? shortUnits * capacity : shortUnits;
        setText(sessionRows.toFinish, shortL > 0.05
          ? `+${shortL.toFixed(1)} l` : 'OK');
        setClass(sessionRows.toFinish, 'wa-bad', shortL > 0.05);
        setClass(sessionRows.toFinish, 'wa-good', shortL <= 0.05);
      } else {
        setText(sessionRows.toFinish, '—');
        setClass(sessionRows.toFinish, 'wa-bad', false);
        setClass(sessionRows.toFinish, 'wa-good', false);
      }
    } else {
      setText(sessionRows.fuel, '—');
      setText(sessionRows.perLap, '--');
      setText(sessionRows.range, '--');
      setText(sessionRows.toFinish, '—');
    }

    // Session clock: time remaining (quali) beats elapsed when reported.
    const remainingMs = num(pick(lapInfo, ['timeRemainingMs', 'remainingMs'])
      ?? pick(data, ['timeRemainingMs']));
    const remaining = Number.isFinite(remainingMs) ? remainingMs / 1000
      : pick(lapInfo, ['timeRemaining', 'remaining']) ?? pick(data, ['timeRemaining']);
    if (remaining !== undefined && remaining !== null
      && Number.isFinite(num(remaining))) {
      setText(sessionLabels.clock, 'Time left');
      setText(sessionRows.clock, fmtClock(remaining));
    } else {
      const clock = pick(lapInfo, ['sessionTime', 'elapsed'])
        ?? pick(data, ['sessionTime', 'elapsed', 'raceTime'])
        ?? pick(state, ['sessionTime', 'elapsed', 'time']);
      setText(sessionLabels.clock, 'Session');
      setText(sessionRows.clock, fmtClock(clock));
    }
  }

  // ---- public API ------------------------------------------------------------

  let mounted = true;
  function update(data) {
    if (!mounted) return;
    const d = isObj(data) ? data : {};
    const state = isObj(d.state) ? d.state : {};
    const lapInfo = isObj(d.lapInfo) ? d.lapInfo : {};
    const config = isObj(d.config) ? d.config : {};
    const settings = isObj(d.settings) ? d.settings : {};
    updateStandings(d, config, lapInfo);
    updateRelative(d, lapInfo);
    updateTyres(d, state, config);
    updateDamage(state);
    updatePedals(d, state);
    updateSession(d, state, lapInfo, config, settings);
  }

  function unmount() {
    if (!mounted) return;
    mounted = false;
    bar.removeEventListener('click', onBarClick);
    for (const [head, handler] of headHandlers) head.removeEventListener('click', handler);
    grip.removeEventListener('pointerdown', onGripDown);
    grip.removeEventListener('dblclick', onGripReset);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', onDragMove);
      window.removeEventListener('pointerup', onDragEnd);
    }
    root.remove();
    cache.clear();
    styleCache.clear();
    prevPositions.clear();
    // The shared <style> stays: it is injected once per page by design.
  }

  update({}); // paint placeholders immediately
  return { element: root, update, unmount };
}

export default createApps;
