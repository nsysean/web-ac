// WEB-AC HUD apps — AC-style toggleable app stack pinned to the right edge.
//
//   import { createApps } from './apps.js';
//   const apps = createApps({ visible: ['standings', 'tyres'] }); // opts optional
//   document.body.appendChild(apps.element);
//   apps.update({ state, standings, lapInfo, mode, settings, config });
//   apps.unmount();
//
// Every field of `data` is optional and defensively defaulted; unknown shapes
// degrade to placeholders rather than throwing. DOM only, no imports.
// The stack can be dragged by its toolbar grip (double-click grip to reset),
// each app toggles from the toolbar buttons, and each app header collapses
// its body on click. Updates only touch the DOM when a value actually changes.

export const APP_IDS = ['standings', 'tyres', 'damage', 'pedals', 'session'];

const STYLE_ID = 'web-ac-apps-style';
const MAX_STANDING_ROWS = 16;

const APP_META = {
  standings: { title: 'Standings', short: 'POS' },
  tyres: { title: 'Tyres', short: 'TYR' },
  damage: { title: 'Damage', short: 'DMG' },
  pedals: { title: 'Pedals', short: 'PED' },
  session: { title: 'Session', short: 'SES' },
};

const CSS = `
.wa-apps{position:fixed;right:12px;top:76px;width:236px;max-height:calc(100vh - 96px);
  z-index:40;display:flex;flex-direction:column;gap:6px;overflow-y:auto;overflow-x:hidden;
  scrollbar-width:none;pointer-events:none;color:#eef1f5;
  font-family:"Segoe UI","Helvetica Neue",Arial,sans-serif;font-size:12px;line-height:1.35;
  -webkit-user-select:none;user-select:none}
.wa-apps::-webkit-scrollbar{display:none}
.wa-apps *{box-sizing:border-box}
.wa-apps-bar{pointer-events:auto;display:flex;align-items:center;gap:4px;padding:4px 6px;
  background:rgba(10,12,16,.82);border:1px solid rgba(255,255,255,.14);border-radius:6px;
  backdrop-filter:blur(6px)}
.wa-apps-grip{cursor:grab;touch-action:none;color:#8b94a3;font-size:13px;padding:0 2px;
  letter-spacing:1px}
.wa-apps-grip:active{cursor:grabbing;color:#fff}
.wa-apps-toggle{flex:1;appearance:none;border:1px solid rgba(255,255,255,.16);border-radius:4px;
  background:rgba(255,255,255,.05);color:#9aa3b2;font:inherit;font-size:10px;font-weight:700;
  letter-spacing:.08em;padding:4px 0;cursor:pointer;transition:background .12s,color .12s}
.wa-apps-toggle:hover{color:#fff;background:rgba(255,255,255,.14)}
.wa-apps-toggle[aria-pressed="true"]{background:#c8102e;border-color:#c8102e;color:#fff}
.wa-app{pointer-events:auto;background:rgba(10,12,16,.78);border:1px solid rgba(255,255,255,.13);
  border-radius:6px;overflow:hidden;backdrop-filter:blur(6px);
  box-shadow:0 4px 18px rgba(0,0,0,.45)}
.wa-app[hidden]{display:none}
.wa-app-head{display:flex;align-items:center;gap:6px;width:100%;appearance:none;border:0;
  border-left:3px solid #c8102e;background:linear-gradient(90deg,rgba(255,255,255,.09),transparent);
  color:#fff;font:inherit;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;
  padding:6px 8px;cursor:pointer;text-align:left}
.wa-app-head:hover{background:linear-gradient(90deg,rgba(255,255,255,.16),transparent)}
.wa-app-head .wa-chev{margin-left:auto;color:#9aa3b2;font-size:10px;transition:transform .15s}
.wa-app.wa-collapsed .wa-chev{transform:rotate(-90deg)}
.wa-app-body{padding:7px 8px 8px}
.wa-app.wa-collapsed .wa-app-body{display:none}
.wa-row{display:flex;align-items:baseline;gap:6px;padding:2px 4px;border-radius:3px;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.wa-row:nth-child(even){background:rgba(255,255,255,.045)}
.wa-row.wa-player{background:rgba(200,16,46,.32);color:#fff;font-weight:700}
.wa-pos{width:20px;text-align:right;color:#ffb3c0;font-weight:700}
.wa-name{flex:1;overflow:hidden;text-overflow:ellipsis}
.wa-gap{width:52px;text-align:right;color:#c7cedb}
.wa-best{width:62px;text-align:right;color:#8fd0ff}
.wa-empty{color:#8b94a3;font-style:italic;padding:2px 4px}
.wa-tyres{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.wa-tyre{border-radius:5px;padding:5px 7px;color:#10131a;background:#5da85f;
  transition:background .25s;font-variant-numeric:tabular-nums}
.wa-tyre b{display:block;font-size:10px;letter-spacing:.1em}
.wa-tyre .wa-temp{font-size:16px;font-weight:800;line-height:1.15}
.wa-tyre .wa-sub{font-size:10px;opacity:.85}
.wa-wear{height:4px;margin-top:4px;border-radius:2px;background:rgba(0,0,0,.35);overflow:hidden}
.wa-wear i{display:block;height:100%;background:#10131a;border-radius:2px;transition:width .3s}
.wa-damage{display:flex;gap:8px;align-items:center}
.wa-damage svg{flex:0 0 auto}
.wa-damage-info{flex:1;font-variant-numeric:tabular-nums}
.wa-damage-pct{font-size:20px;font-weight:800;line-height:1.1}
.wa-damage-zone{color:#c7cedb;font-size:11px}
.wa-pedal{display:flex;align-items:center;gap:7px;margin:3px 0;font-variant-numeric:tabular-nums}
.wa-pedal label{width:52px;font-size:10px;font-weight:700;letter-spacing:.1em;color:#c7cedb}
.wa-track{flex:1;height:10px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}
.wa-fill{height:100%;width:0;border-radius:3px}
.wa-pedal .wa-val{width:34px;text-align:right}
.wa-steer{display:flex;align-items:center;gap:8px;margin-top:6px}
.wa-wheel{width:34px;height:34px;border:3px solid #c7cedb;border-radius:50%;position:relative;
  flex:0 0 auto;transition:transform .05s linear}
.wa-wheel::before{content:"";position:absolute;left:50%;top:50%;width:26px;height:3px;
  background:#c7cedb;transform:translate(-50%,-50%)}
.wa-wheel::after{content:"";position:absolute;left:50%;top:1px;width:4px;height:9px;
  background:#c8102e;transform:translateX(-50%);border-radius:2px}
.wa-steer-track{flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.12);position:relative}
.wa-steer-track::before{content:"";position:absolute;left:50%;top:-2px;width:1px;height:10px;
  background:rgba(255,255,255,.45)}
.wa-steer-dot{position:absolute;top:50%;left:50%;width:12px;height:12px;border-radius:50%;
  background:#fff;border:2px solid #c8102e;transform:translate(-50%,-50%)}
.wa-kv{display:flex;justify-content:space-between;gap:8px;padding:2px 0;
  font-variant-numeric:tabular-nums}
.wa-kv span:first-child{color:#9aa3b2;font-size:10px;font-weight:700;letter-spacing:.1em;
  text-transform:uppercase;padding-top:1px}
.wa-kv span:last-child{text-align:right;font-weight:600;overflow:hidden;text-overflow:ellipsis;
  white-space:nowrap}
.wa-warn{color:#ffb02e!important}
.wa-bad{color:#ff5a5a!important}
@media (max-width:720px){.wa-apps{width:188px;right:8px;top:64px;font-size:11px}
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

function fmtGap(v, isLeader) {
  if (isLeader) return 'Leader';
  if (typeof v === 'string' && v.trim()) return v.trim();
  const s = num(v);
  if (!Number.isFinite(s)) return '—';
  if (s === 0) return '—';
  if (Math.abs(s) >= 90) return `+${Math.round(s / 90)} lap${Math.abs(s) >= 180 ? 's' : ''}`;
  return `${s > 0 ? '+' : ''}${s.toFixed(3)}`;
}

// 0..1 fraction, tolerating 0..100 percentages.
function frac(v) {
  const n = num(v);
  if (!Number.isFinite(n)) return NaN;
  return clamp(n > 1 && n <= 100 ? n / 100 : n, 0, 1);
}

// Colour ramp through [stop, r, g, b] entries.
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

// Tyre temperature °C: cold blue -> green optimum -> yellow -> hot red.
const TEMP_STOPS = [[40, 70, 120, 220], [70, 70, 170, 200], [85, 80, 190, 95],
  [100, 240, 210, 60], [118, 240, 120, 40], [135, 220, 40, 40]];
// Damage 0..1: healthy green -> yellow -> orange -> red.
const DAMAGE_STOPS = [[0, 70, 175, 90], [0.35, 235, 205, 60],
  [0.65, 240, 130, 40], [1, 215, 35, 35]];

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
  // ---- visibility / collapse state --------------------------------------
  const visible = {};
  const collapsed = {};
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

  // Standings: pooled rows, reused across updates.
  const standingsBody = makeSection('standings');
  const standingRows = [];
  for (let i = 0; i < MAX_STANDING_ROWS; i++) {
    const row = el('div', 'wa-row');
    const pos = el('span', 'wa-pos');
    const name = el('span', 'wa-name');
    const gap = el('span', 'wa-gap');
    const best = el('span', 'wa-best');
    row.append(pos, name, gap, best);
    row.hidden = true;
    standingsBody.appendChild(row);
    standingRows.push({ row, pos, name, gap, best });
  }
  const standingsEmpty = el('div', 'wa-empty', 'No standings yet');
  standingsBody.appendChild(standingsEmpty);

  // Tyres: FL FR / RL RR boxes.
  const tyresBody = makeSection('tyres');
  const tyreGrid = el('div', 'wa-tyres');
  tyresBody.appendChild(tyreGrid);
  const tyreBoxes = ['FL', 'FR', 'RL', 'RR'].map((label) => {
    const box = el('div', 'wa-tyre');
    const title = el('b', '', label);
    const temp = el('span', 'wa-temp', '—°');
    const sub = el('div', 'wa-sub', '— psi · life —');
    const wearTrack = el('div', 'wa-wear');
    const wearFill = el('i');
    wearTrack.appendChild(wearFill);
    box.append(title, temp, sub, wearTrack);
    tyreGrid.appendChild(box);
    return { box, temp, sub, wearFill };
  });

  // Damage: top-down car silhouette SVG with colourable zones.
  const damageBody = makeSection('damage');
  const damageWrap = el('div', 'wa-damage');
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 110');
  svg.setAttribute('width', '52');
  svg.setAttribute('height', '90');
  svg.setAttribute('aria-label', 'Car damage diagram');
  const zoneShapes = {};
  function zone(name, tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.setAttribute('fill', ramp(DAMAGE_STOPS, 0));
    node.setAttribute('stroke', 'rgba(0,0,0,.55)');
    node.setAttribute('stroke-width', '1');
    svg.appendChild(node);
    zoneShapes[name] = node;
    return node;
  }
  // Wheels first (under body edges), then body zones nose -> tail.
  zone('wheelFL', 'rect', { x: 2, y: 16, width: 10, height: 20, rx: 3 });
  zone('wheelFR', 'rect', { x: 52, y: 16, width: 10, height: 20, rx: 3 });
  zone('wheelRL', 'rect', { x: 2, y: 74, width: 10, height: 20, rx: 3 });
  zone('wheelRR', 'rect', { x: 52, y: 74, width: 10, height: 20, rx: 3 });
  zone('front', 'path', { d: 'M18 34 L24 8 Q32 2 40 8 L46 34 Z' }); // nose / front clip
  zone('left', 'path', { d: 'M14 34 L24 34 L24 76 L14 76 Q11 55 14 34 Z' });
  zone('right', 'path', { d: 'M50 34 L40 34 L40 76 L50 76 Q53 55 50 34 Z' });
  zone('cockpit', 'path', { d: 'M24 34 L40 34 L40 64 L24 64 Z' });
  zone('engine', 'path', { d: 'M24 64 L40 64 L40 76 L24 76 Z' });
  zone('rear', 'path', { d: 'M14 76 L50 76 L54 96 L10 96 Z' }); // rear clip / wing
  zone('wing', 'rect', { x: 6, y: 98, width: 52, height: 6, rx: 2 });
  const damageInfo = el('div', 'wa-damage-info');
  const damagePct = el('div', 'wa-damage-pct', '0%');
  const damageZone = el('div', 'wa-damage-zone', 'No damage');
  damageInfo.append(damagePct, damageZone);
  damageWrap.append(svg, damageInfo);
  damageBody.appendChild(damageWrap);

  // Pedals + steering.
  const pedalsBody = makeSection('pedals');
  const pedalBars = {};
  for (const [key, label, colour] of [
    ['throttle', 'THROTTLE', '#3ecf5a'],
    ['brake', 'BRAKE', '#e5383b'],
    ['clutch', 'CLUTCH', '#4da3ff'],
  ]) {
    const row = el('div', 'wa-pedal');
    const track = el('div', 'wa-track');
    const fill = el('div', 'wa-fill');
    fill.style.background = colour;
    track.appendChild(fill);
    const val = el('span', 'wa-val', '0%');
    row.append(el('label', '', label), track, val);
    pedalsBody.appendChild(row);
    pedalBars[key] = { fill, val };
  }
  const steerRow = el('div', 'wa-steer');
  const wheel = el('div', 'wa-wheel');
  const steerTrack = el('div', 'wa-steer-track');
  const steerDot = el('div', 'wa-steer-dot');
  steerTrack.appendChild(steerDot);
  const steerVal = el('span', 'wa-val', '0°');
  steerVal.style.width = '40px';
  steerVal.style.textAlign = 'right';
  steerRow.append(wheel, steerTrack, steerVal);
  pedalsBody.appendChild(steerRow);

  // Session: key/value rows.
  const sessionBody = makeSection('session');
  const sessionRows = {};
  for (const [key, label] of [
    ['mode', 'Mode'], ['conditions', 'Conditions'], ['lap', 'Lap'],
    ['fuel', 'Fuel'], ['range', 'Est. range'], ['clock', 'Session'],
  ]) {
    const row = el('div', 'wa-kv');
    const value = el('span', '', '—');
    row.append(el('span', '', label), value);
    sessionBody.appendChild(row);
    sessionRows[key] = value;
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

  // ---- per-app updates -----------------------------------------------------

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
    const playerName = str(pick(config, ['playerName', 'driverName']) || options.playerName);
    const shown = Math.min(entries.length, MAX_STANDING_ROWS);
    for (let i = 0; i < MAX_STANDING_ROWS; i++) {
      const r = standingRows[i];
      if (i >= shown) {
        if (!r.row.hidden) r.row.hidden = true;
        continue;
      }
      if (r.row.hidden) r.row.hidden = false;
      const e = entries[i];
      const position = num(pick(e, ['position', 'pos', 'place']), i + 1);
      const name = str(pick(e, ['name', 'driver', 'driverName', 'carName', 'id']),
        `Car ${position}`);
      const isPlayer = e.isPlayer === true || e.player === true || e.isHuman === true
        || e.id === 'player' || (playerName !== '' && name === playerName)
        || num(pick(data, ['playerIndex']), -1) === i;
      setText(r.pos, String(Math.round(position)));
      setText(r.name, name);
      setText(r.gap, fmtGap(pick(e, ['gap', 'gapToLeader', 'interval', 'delta', 'gapSeconds']),
        position === 1 || i === 0));
      setText(r.best, fmtLapTime(pick(e,
        ['bestLap', 'bestLapTime', 'fastestLap', 'best', 'bestTime'])));
      setClass(r.row, 'wa-player', isPlayer);
    }
    const empty = shown === 0;
    if (standingsEmpty.hidden === empty) standingsEmpty.hidden = !empty;
  }

  // Per-corner value from array [fl,fr,rl,rr], object {fl,fr,rl,rr}, or scalar.
  function cornerValues(v) {
    if (Array.isArray(v)) return [0, 1, 2, 3].map((i) => num(v[i]));
    if (isObj(v)) {
      return [
        num(pick(v, ['fl', 'FL', 'frontLeft', 'lf'])),
        num(pick(v, ['fr', 'FR', 'frontRight', 'rf'])),
        num(pick(v, ['rl', 'RL', 'rearLeft', 'lr'])),
        num(pick(v, ['rr', 'RR', 'rearRight', 'rr2'])),
      ];
    }
    const s = num(v);
    return [s, s, s, s];
  }

  function updateTyres(state) {
    if (!visible.tyres || collapsed.tyres) return;
    const slipF = Math.abs(num(state.slipAngleF, 0));
    const slipR = Math.abs(num(state.slipAngleR, 0));
    // Slip angles arrive in radians; tolerate degrees.
    const slipDeg = (s) => (s < 1.5 ? s * 57.2958 : s);
    const gLat = num(state.gLat, 0);
    const gLong = num(state.gLong, 0);
    const speed = Math.abs(num(state.speedKmh, 0));
    const realTemps = cornerValues(pick(state, ['tyreTemps', 'tyreTemp', 'tireTemps', 'tyreTemperature']));
    const realPressures = cornerValues(pick(state, ['tyrePressures', 'tyrePressure', 'tirePressures']));
    // tyreWear: 0 = new, 1 = fully worn (percentages tolerated).
    const wear = cornerValues(pick(state, ['tyreWear', 'tireWear', 'tyreWear01']));
    const hasWear = wear.some((w) => Number.isFinite(w));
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
      let temp = realTemps[i];
      if (!Number.isFinite(temp)) {
        // Proxy: rolling baseline + slip heat + load heat, capped sane.
        temp = 62 + Math.min(16, speed * 0.06)
          + Math.min(42, slips[i] * 2.4)
          + Math.max(-6, loads[i] * 5);
        temp = clamp(temp, 40, 135);
      }
      const pressure = Number.isFinite(realPressures[i])
        ? realPressures[i]
        : 26.4 + (temp - 85) * 0.02 + pressureOffsets[i]; // fake-stable
      const life = hasWear && Number.isFinite(wear[i])
        ? clamp(1 - frac(wear[i]), 0, 1) : NaN;
      setStyle(box.box, 'background', ramp(TEMP_STOPS, temp));
      setText(box.temp, `${Math.round(temp)}°`);
      setText(box.sub, `${pressure.toFixed(1)} psi · life ${
        Number.isFinite(life) ? `${Math.round(life * 100)}%` : '—'}`);
      setStyle(box.wearFill, 'width',
        Number.isFinite(life) ? `${Math.round(life * 100)}%` : '0%');
      setStyle(box.wearFill, 'opacity', Number.isFinite(life) ? '1' : '0.25');
    }
  }

  function damageZones(state) {
    const d = pick(state, ['damage', 'damage01', 'carDamage']);
    const zones = {
      front: 0, rear: 0, left: 0, right: 0, cockpit: 0, engine: 0, wing: 0,
      wheelFL: 0, wheelFR: 0, wheelRL: 0, wheelRR: 0,
    };
    if (isObj(d) && !Array.isArray(d)) {
      zones.front = frac(pick(d, ['front', 'nose', 'frontClip'])) || 0;
      zones.rear = frac(pick(d, ['rear', 'rearClip', 'back'])) || 0;
      zones.left = frac(pick(d, ['left', 'sideLeft'])) || 0;
      zones.right = frac(pick(d, ['right', 'sideRight'])) || 0;
      zones.cockpit = frac(pick(d, ['cockpit', 'chassis', 'body', 'aero'])) || 0;
      zones.engine = frac(pick(d, ['engine', 'powertrain', 'gearbox'])) || 0;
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
      // [front, rear, left, right] convention.
      zones.front = frac(d[0]) || 0;
      zones.rear = frac(d[1]) || 0;
      zones.left = frac(d[2]) || 0;
      zones.right = frac(d[3]) || 0;
      zones.cockpit = Math.max(zones.left, zones.right) * 0.6;
      zones.engine = zones.front * 0.7;
      zones.wing = zones.rear;
      return { zones, overall: Math.max(...Object.values(zones)) };
    }
    // Scalar overall damage (CONTRACT shape): front takes the brunt.
    const overall = frac(d) || 0;
    zones.front = overall;
    zones.left = overall * 0.8;
    zones.right = overall * 0.8;
    zones.rear = overall * 0.6;
    zones.wing = overall * 0.6;
    zones.engine = overall * 0.5;
    zones.cockpit = overall * 0.4;
    zones.wheelFL = zones.wheelFR = overall * 0.7;
    zones.wheelRL = zones.wheelRR = overall * 0.5;
    return { zones, overall };
  }

  const ZONE_LABELS = {
    front: 'Front clip', rear: 'Rear clip', left: 'Left side', right: 'Right side',
    cockpit: 'Chassis', engine: 'Engine', wing: 'Rear wing',
    wheelFL: 'Front-left suspension', wheelFR: 'Front-right suspension',
    wheelRL: 'Rear-left suspension', wheelRR: 'Rear-right suspension',
  };

  function updateDamage(state) {
    if (!visible.damage || collapsed.damage) return;
    const { zones, overall } = damageZones(state);
    let worst = null;
    let worstVal = 0;
    for (const [name, value] of Object.entries(zones)) {
      const shape = zoneShapes[name];
      if (shape) {
        const fill = ramp(DAMAGE_STOPS, value);
        let rec = styleCache.get(shape);
        if (!rec) { rec = {}; styleCache.set(shape, rec); }
        if (rec.fill !== fill) { rec.fill = fill; shape.setAttribute('fill', fill); }
      }
      if (value > worstVal) { worstVal = value; worst = name; }
    }
    setText(damagePct, `${Math.round(overall * 100)}%`);
    setClass(damagePct, 'wa-warn', overall >= 0.35 && overall < 0.65);
    setClass(damagePct, 'wa-bad', overall >= 0.65);
    setText(damageZone, overall < 0.02
      ? 'No damage'
      : `Worst: ${ZONE_LABELS[worst] || worst} ${Math.round(worstVal * 100)}%`);
  }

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
    const values = {
      throttle: read(['throttle', 'gas', 'accelerator']),
      brake: read(['brake']),
      clutch: read(['clutch']),
    };
    for (const key of Object.keys(pedalBars)) {
      const pct = Math.round(values[key] * 100);
      setStyle(pedalBars[key].fill, 'width', `${pct}%`);
      setText(pedalBars[key].val, `${pct}%`);
    }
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

  function updateSession(data, state, lapInfo, config, settings) {
    if (!visible.session || collapsed.session) return;
    const modeRaw = data.mode ?? pick(config, ['mode', 'sessionType', 'raceMode'])
      ?? pick(lapInfo, ['mode', 'phase']);
    const modeName = isObj(modeRaw)
      ? str(pick(modeRaw, ['name', 'label', 'id']), 'Practice')
      : str(modeRaw, 'Practice');
    setText(sessionRows.mode,
      modeName.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
    setText(sessionRows.conditions,
      `${weatherText(config, settings)} · ${timeText(config, settings)}`);

    const lap = num(pick(lapInfo, ['lap', 'currentLap', 'lapNumber'])
      ?? pick(state, ['lap', 'currentLap']));
    const totalLaps = num(pick(lapInfo, ['totalLaps', 'laps'])
      ?? pick(config, ['laps', 'totalLaps', 'lapCount']));
    setText(sessionRows.lap, Number.isFinite(lap)
      ? `${Math.max(1, Math.round(lap))}${Number.isFinite(totalLaps) && totalLaps > 0
        ? ` / ${Math.round(totalLaps)}` : ''}`
      : '—');

    // Fuel: state.fuel is litres, or a 0..1 fraction of capacity.
    const fuelRaw = num(pick(state, ['fuel', 'fuelLitres', 'fuelLevel']));
    const capacity = num(pick(config, ['fuelCapacity', 'tankCapacity'])
      ?? pick(state, ['fuelCapacity']), 55);
    const perLap = num(pick(config, ['fuelPerLap', 'consumptionPerLap'])
      ?? pick(lapInfo, ['fuelPerLap', 'fuelUsedPerLap'])
      ?? pick(state, ['fuelPerLap']), 2.6);
    if (Number.isFinite(fuelRaw) && fuelRaw >= 0) {
      const litres = fuelRaw <= 1 ? fuelRaw * capacity : fuelRaw;
      const lapsLeft = perLap > 0 ? litres / perLap : NaN;
      setText(sessionRows.fuel, `${litres.toFixed(1)} L`);
      setText(sessionRows.range, Number.isFinite(lapsLeft)
        ? `≈ ${lapsLeft.toFixed(1)} laps` : '—');
      setClass(sessionRows.range, 'wa-warn',
        Number.isFinite(lapsLeft) && lapsLeft < 5 && lapsLeft >= 2);
      setClass(sessionRows.range, 'wa-bad',
        Number.isFinite(lapsLeft) && lapsLeft < 2);
      setClass(sessionRows.fuel, 'wa-bad', litres <= 0.05);
    } else {
      setText(sessionRows.fuel, '—');
      setText(sessionRows.range, '—');
    }

    const clock = pick(lapInfo, ['sessionTime', 'elapsed', 'timeRemaining', 'remaining'])
      ?? pick(data, ['sessionTime', 'elapsed'])
      ?? pick(state, ['sessionTime', 'elapsed']);
    setText(sessionRows.clock, fmtClock(clock));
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
    updateTyres(state);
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
    // The shared <style> stays: it is injected once per page by design.
  }

  update({}); // paint placeholders immediately
  return { element: root, update, unmount };
}

export default createApps;
