/**
 * WEB-AC — main menu (exact-clone UI pass F3).
 *
 * Layout measured from recon/ui/main-menu-launcher.md (AC PC launcher):
 * dark teal-grey backdrop #172224 vignetted to near-black, content in a
 * centred column (~55-65% of width), solid red left icon rail
 * (#C4000B, bright state #E30613) with thin white line icons and the
 * active section title in large thin type LEFT of the rail, centre column
 * with circular avatar + driver name over a stacked translucent row list
 * (red scrollbar), right column with a Favourites panel over a 16:9 media
 * panel with a 4px red right-edge bar. Panels rgba(18,22,24,.78), square
 * corners everywhere (circles only for avatar/rail focus), 1px hairline
 * top edges, no shadows, no skew/clip-path, light humanist system sans,
 * transitions <=200ms transform/opacity/background only.
 *
 * API (unchanged): mount(rootEl, game) -> { unmount() }, unmount().
 * Navigation: game.openSelect(mode) with canonical mode ids
 * 'race' | 'timetrial' | 'practice' | 'quali'; game.openSettings().
 * Defensive fallbacks (uiNavigate / ui:screen event / startRace) kept.
 */

const STYLE_ID = 'acm-menu-style';

/* Thin white line icons (original paths, 24x24, stroke only). */
const ICONS = {
  home: '<path d="M4 11 12 4l8 7v9h-6v-6h-4v6H4z"/>',
  wheel: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M3.8 10h5.7M14.5 10h5.7M12 14.6v5.6"/>',
  flag: '<path d="M6 21V4"/><path d="M6 5h12l-3 3.5L18 12H6"/>',
  stopwatch: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9 3h6M12 3v3.5"/>',
  cone: '<path d="M12 4l6.5 15h-13z"/><path d="M8.8 13.5h6.4M5.5 19h13"/>',
  calendar: '<rect x="4" y="6" width="16" height="14"/><path d="M4 10.5h16M8.5 3.5V8M15.5 3.5V8"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5a3 3 0 0 0 3.2 3.9M16 5.5h3a3 3 0 0 1-3.2 3.9M12 13v3.5M8.5 20h7M12 16.5V20"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M18 6l-2.1 2.1M8.1 15.9 6 18"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4A2.6 2.6 0 1 1 12 12.4v1.4M12 17h.01"/>',
  replay: '<path d="M4.5 9a8 8 0 1 1-.6 5"/><path d="M4 4v5h5"/>',
  star: '<path d="M12 4l2.3 4.9 5.2.7-3.8 3.7.9 5.2-4.6-2.5-4.6 2.5.9-5.2L4.5 9.6l5.2-.7z"/>',
};

function icon(name, size = 22) {
  const s = document.createElement('span');
  s.className = 'acm-icon';
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" `
    + `stroke="currentColor" stroke-width="1.5" stroke-linecap="square">${ICONS[name] || ''}</svg>`;
  return s;
}

const MENU_ITEMS = [
  { id: 'drive', kind: 'mode', mode: 'race', icon: 'wheel', label: 'Drive', sub: 'Jump straight into a race', primary: true },
  { id: 'race', kind: 'mode', mode: 'race', icon: 'flag', label: 'Quick Race', sub: 'Grid start against AI' },
  { id: 'timetrial', kind: 'mode', mode: 'timetrial', icon: 'stopwatch', label: 'Time Trial', sub: 'Hotlap against the clock' },
  { id: 'practice', kind: 'mode', mode: 'practice', icon: 'cone', label: 'Practice', sub: 'Free running, no pressure' },
  { id: 'quali', kind: 'mode', mode: 'quali', icon: 'calendar', label: 'Race Weekend', sub: 'Qualifying, then the race' },
  { id: 'career', kind: 'mode', mode: 'quali', icon: 'trophy', label: 'Career', sub: 'A series of race weekends' },
  { id: 'settings', kind: 'settings', icon: 'gear', label: 'Settings', sub: 'Assists, camera, audio, controls', groupBreak: true },
  { id: 'how-to-play', kind: 'help', icon: 'help', label: 'How to Play', sub: 'Controls and driving basics' },
];

const TIPS = [
  'Brake in a straight line, then ease off as you turn in.',
  'Apex late on fast corners: a slower entry means a faster exit.',
  'Watch the delta bar. Green means the lap is coming to you.',
  'Cold tyres are slippery tyres. Give it a lap first.',
  'Kerbs are usable, grass is not.',
  'Short-shift out of slow corners if the rear steps out.',
  'Time Trial keeps your best ghost — race yourself.',
  'Rain rewards patience: earlier braking, gentler throttle.',
];

const CONTROLS = [
  ['W / \u2191', 'Throttle'],
  ['S / \u2193', 'Brake / reverse'],
  ['A D / \u2190 \u2192', 'Steer'],
  ['Space', 'Handbrake'],
  ['E / Q', 'Gear up / gear down (manual)'],
  ['C', 'Cycle camera'],
  ['B', 'Look back'],
  ['R', 'Reset car to track'],
  ['Esc / P', 'Pause'],
  ['\u2191 \u2193 + Enter', 'Navigate menus'],
];

const CSS = `
.acm-root{position:absolute;inset:0;overflow:hidden;z-index:10;
  --acm-bg:#172224;--acm-red:#C4000B;--acm-red-bright:#E30613;
  --acm-panel:rgba(18,22,24,.78);--acm-row:#2A2F31;--acm-row-hi:#3A4043;
  --acm-text:#F2F2F2;--acm-muted:#9AA3A6;--acm-line:rgba(255,255,255,.08);
  font-family:system-ui,-apple-system,"Segoe UI","Helvetica Neue",Arial,sans-serif;
  font-weight:300;color:var(--acm-text)}
.acm-root *{box-sizing:border-box;border-radius:0}
.acm-backdrop{position:absolute;inset:0;pointer-events:none;background:
  radial-gradient(120% 90% at 50% 38%,rgba(23,34,36,0) 0%,rgba(5,8,9,.55) 62%,rgba(2,4,5,.94) 100%),
  linear-gradient(180deg,rgba(23,34,36,.72) 0%,rgba(23,34,36,.38) 34%,rgba(6,10,11,.82) 100%)}
.acm-icon{display:inline-flex;flex:none;line-height:0}

/* centred content block: title | rail | centre | right (recon grid) */
.acm-layout{position:relative;height:100%;margin:0 auto;width:min(1180px,94vw);
  display:grid;grid-template-columns:190px 56px 340px 1fr;column-gap:14px;
  padding-top:clamp(64px,13vh,140px);align-content:start}

/* ---- wordmark + section title, left of rail ---- */
.acm-side{text-align:right;padding-top:2px;animation:acm-fade .25s ease both}
.acm-wordmark{font-size:30px;font-weight:200;letter-spacing:.14em;line-height:1;color:#fff;white-space:nowrap}
.acm-wordmark b{font-weight:600}
.acm-wordmark .acm-dash{color:var(--acm-red-bright);font-weight:600}
.acm-wordmark-sub{margin-top:5px;font-size:10px;letter-spacing:.32em;text-transform:uppercase;color:var(--acm-muted)}
.acm-section{margin-top:clamp(38px,8vh,76px)}
.acm-section-title{margin:0;font-size:34px;font-weight:200;line-height:1.08;color:#fff}
.acm-section-sub{margin:6px 0 0;font-size:12px;line-height:1.45;color:var(--acm-muted)}

/* ---- solid red icon rail ---- */
.acm-rail{background:var(--acm-red);height:fit-content;display:flex;flex-direction:column;
  animation:acm-fade .25s ease both}
.acm-rail-btn{position:relative;width:56px;height:56px;border:0;padding:0;cursor:pointer;
  background:transparent;color:rgba(255,255,255,.88);display:grid;place-items:center;
  transition:background .15s ease,color .15s ease,transform .15s ease}
.acm-rail-btn:hover{background:rgba(255,255,255,.14);color:#fff}
.acm-rail-btn:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.acm-rail-btn.is-selected{background:var(--acm-red-bright);color:#fff;transform:translateX(8px)}
.acm-rail-sep{height:1px;margin:0 10px;background:rgba(255,255,255,.35)}

/* ---- centre column: driver card + mode rows ---- */
.acm-centre{min-width:0;animation:acm-fade .25s ease .04s both}
.acm-driver{display:flex;align-items:center;gap:12px;padding:2px 2px 12px}
.acm-avatar{flex:none;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;
  border:2px solid rgba(255,255,255,.85);color:#fff;background:rgba(18,22,24,.55)}
.acm-driver-name{font-size:17px;font-weight:400;color:#fff;line-height:1.15}
.acm-driver-status{display:flex;align-items:center;gap:6px;margin-top:3px;font-size:11px;color:var(--acm-muted)}
.acm-dot{width:7px;height:7px;border-radius:50%;background:#7ac74f}
.acm-driver-rows{margin-left:auto;text-align:right;font-size:11px;line-height:1.7;color:var(--acm-muted)}
.acm-driver-rows b{font-weight:400;color:var(--acm-text)}
.acm-tabs{display:flex;gap:4px;margin-bottom:4px}
.acm-tab{width:44px;height:30px;display:grid;place-items:center;background:var(--acm-panel);
  border-top:1px solid var(--acm-line);color:var(--acm-muted)}
.acm-tab.is-on{background:var(--acm-row-hi);color:#fff}

.acm-menu{display:flex;flex-direction:column;gap:3px;max-height:min(52vh,470px);overflow-y:auto;
  scrollbar-width:thin;scrollbar-color:var(--acm-red) transparent;padding-right:2px}
.acm-menu::-webkit-scrollbar{width:5px}
.acm-menu::-webkit-scrollbar-thumb{background:var(--acm-red)}
.acm-menu::-webkit-scrollbar-track{background:transparent}
.acm-group-label{padding:10px 12px 3px;font-size:10px;letter-spacing:.3em;
  text-transform:uppercase;color:var(--acm-muted)}
.acm-item{display:flex;align-items:center;gap:12px;width:100%;text-align:left;cursor:pointer;
  padding:10px 14px 10px 12px;background:var(--acm-panel);border:0;
  border-top:1px solid var(--acm-line);border-left:4px solid transparent;
  color:var(--acm-text);font:inherit;transition:background .15s ease,border-color .15s ease}
.acm-item:hover{background:var(--acm-row)}
.acm-item:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.acm-item .acm-icon{color:var(--acm-muted);transition:color .15s ease}
.acm-item-main{flex:1;min-width:0}
.acm-item-label{display:block;font-size:16px;font-weight:400;line-height:1.2;color:#fff;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-item-sub{display:block;margin-top:1px;font-size:11.5px;color:var(--acm-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-item.is-selected{background:var(--acm-red);border-left-color:#fff}
.acm-item.is-selected .acm-icon{color:#fff}
.acm-item.is-selected .acm-item-sub{color:rgba(255,255,255,.82)}
.acm-keys-hint{margin:12px 2px 0;font-size:11px;color:var(--acm-muted)}
.acm-keys-hint kbd{font:inherit;color:var(--acm-text);border:1px solid rgba(255,255,255,.28);
  padding:0 5px}

/* ---- right column: favourites + media ---- */
.acm-right{min-width:0;padding-top:56px;animation:acm-fade .25s ease .08s both}
.acm-panel{background:var(--acm-panel);border-top:1px solid var(--acm-line);padding:14px 16px}
.acm-panel-title{margin:0 0 8px;font-size:15px;font-weight:300;color:#fff}
.acm-panel p{margin:0;font-size:12px;line-height:1.55;color:var(--acm-muted)}
.acm-panel p b{font-weight:400;color:var(--acm-text)}
.acm-media{margin-top:26px}
.acm-media-frame{position:relative;aspect-ratio:16/9;overflow:hidden;
  border-right:4px solid var(--acm-red);
  background:
    linear-gradient(180deg,rgba(23,34,36,.05) 40%,rgba(4,7,8,.78) 100%),
    radial-gradient(90% 130% at 72% 18%,#5a6d6e 0%,#2c3a3c 42%,#141d1f 78%),
    linear-gradient(115deg,#243335,#10181a)}
.acm-media-road{position:absolute;left:-10%;right:-10%;bottom:-34%;height:72%;
  background:linear-gradient(180deg,#3a4043,#191f21);
  transform:perspective(320px) rotateX(58deg)}
.acm-media-road::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:5px;margin-left:-2px;
  background:repeating-linear-gradient(180deg,rgba(255,255,255,.85) 0 26px,transparent 26px 52px)}
.acm-media-flag{position:absolute;top:0;right:0;width:64px;height:16px;opacity:.9;
  background:repeating-conic-gradient(#e8e8e8 0 25%,#15181a 0 50%) 0 0/16px 16px}
.acm-media-go{position:absolute;right:18px;bottom:16px;width:52px;height:52px;border-radius:50%;
  background:var(--acm-red);border:3px solid #fff;color:#fff;display:grid;place-items:center;
  font-size:12px;font-weight:600;letter-spacing:.08em}
.acm-media-caption{background:var(--acm-panel);border-top:1px solid var(--acm-line);
  padding:9px 12px;font-size:12px;color:var(--acm-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .2s ease}
.acm-media-caption.is-fading{opacity:0}
.acm-media-caption b{font-weight:400;color:#fff}

/* ---- footer ---- */
.acm-footer{position:absolute;left:50%;transform:translateX(-50%);bottom:18px;
  width:min(1180px,94vw);display:flex;justify-content:space-between;gap:16px;
  font-size:11px;color:var(--acm-muted)}
.acm-footer button{background:none;border:0;padding:0;font:inherit;color:var(--acm-text);
  cursor:pointer;text-decoration:underline;text-underline-offset:3px;
  text-decoration-color:var(--acm-red)}
.acm-footer button:hover,.acm-footer button:focus-visible{color:#fff;outline:none}

/* ---- overlay sheet (how to play / credits) ---- */
.acm-overlay{position:absolute;inset:0;display:grid;place-items:center;padding:20px;
  background:rgba(6,10,11,.72);opacity:0;transition:opacity .2s ease;z-index:5}
.acm-overlay.is-open{opacity:1}
.acm-overlay[hidden]{display:none}
.acm-sheet{width:min(560px,94vw);max-height:min(84vh,760px);overflow:auto;
  background:rgba(18,22,24,.94);border-top:2px solid var(--acm-red);padding:24px 28px 22px;
  scrollbar-width:thin;scrollbar-color:var(--acm-red) transparent}
.acm-sheet-kicker{font-size:10px;letter-spacing:.32em;text-transform:uppercase;color:var(--acm-muted)}
.acm-sheet-title{margin:5px 0 14px;font-size:30px;font-weight:200;color:#fff}
.acm-sheet p{margin:0 0 12px;font-size:13.5px;line-height:1.6;color:var(--acm-muted)}
.acm-controls{width:100%;border-collapse:collapse;margin:2px 0 14px}
.acm-controls td{padding:7px 6px;border-bottom:1px solid var(--acm-line);font-size:13px;color:var(--acm-text)}
.acm-controls td:first-child{width:150px;white-space:nowrap}
.acm-controls kbd{font:inherit;font-size:12px;color:#fff;background:var(--acm-row);
  border:1px solid rgba(255,255,255,.25);padding:2px 8px}
.acm-sheet-actions{display:flex;justify-content:flex-end;margin-top:8px}
.acm-close{background:var(--acm-red);border:0;color:#fff;font:inherit;font-size:13px;
  padding:9px 22px;cursor:pointer;transition:background .15s ease}
.acm-close:hover,.acm-close:focus-visible{background:var(--acm-red-bright);outline:none}

@keyframes acm-fade{from{opacity:0}to{opacity:1}}

@media (max-width:1020px){
  .acm-layout{grid-template-columns:150px 56px minmax(280px,380px);justify-content:center}
  .acm-right{display:none}
}
@media (max-width:680px){
  .acm-layout{grid-template-columns:48px 1fr;column-gap:10px;padding-top:22px;width:94vw}
  .acm-side{display:none}
  .acm-rail-btn{width:48px;height:48px}
  .acm-driver-rows{display:none}
  .acm-footer{display:none}
}
@media (max-height:640px){
  .acm-layout{padding-top:26px}
  .acm-section{margin-top:26px}
  .acm-rail-btn{height:44px}
  .acm-item{padding-top:7px;padding-bottom:7px}
  .acm-item-sub{display:none}
  .acm-right{padding-top:8px}
  .acm-keys-hint{display:none}
}
@media (prefers-reduced-motion:reduce){
  .acm-root *, .acm-root *::before, .acm-root *::after{
    animation-duration:.001s !important;transition-duration:.001s !important}
}
`;

let current = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function emit(game, name, payload) {
  const bus = game && game.events;
  if (!bus) return;
  try {
    if (typeof bus.emit === 'function') bus.emit(name, payload);
    else if (typeof bus.dispatch === 'function') bus.dispatch(name, payload);
    else if (typeof bus.publish === 'function') bus.publish(name, payload);
  } catch (_) { /* never break navigation */ }
}

function titleCase(value) {
  return String(value).replace(/[-_]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function onOff(v) { return v == null ? null : (v ? 'ON' : 'OFF'); }

function settingsSummary(game) {
  const s = (game && game.settings) || {};
  const a = s.assists || {};
  const pick = (...vals) => vals.find((v) => v !== undefined && v !== null);
  const abs = onOff(pick(a.abs, s.abs, s.ABS));
  const tc = onOff(pick(a.tc, a.tractionControl, s.tc, s.tractionControl));
  const auto = onOff(pick(a.autoGear, a.automatic, s.autoGear, s.automaticGearbox));
  const assists = [abs && `ABS ${abs}`, tc && `TC ${tc}`, auto && `AUTO ${auto}`]
    .filter(Boolean).join(' · ') || 'Default';
  const cameraRaw = pick(s.cameraMode, s.camera, s.view, s.defaultCamera);
  const last = s.lastConfig || (game && game.lastConfig) || null;
  let lastText = null;
  if (last && typeof last === 'object') {
    const bits = [
      last.mode && titleCase(last.mode),
      last.laps != null && `${last.laps} laps`,
      last.opponents != null && `${last.opponents} rivals`,
      last.weather && titleCase(last.weather),
    ].filter(Boolean);
    if (bits.length) lastText = bits.join(' · ');
  }
  return { assists, camera: cameraRaw ? titleCase(cameraRaw) : 'Chase', last: lastText };
}

export function mount(rootEl, game = {}) {
  if (!rootEl || typeof rootEl.appendChild !== 'function') {
    throw new TypeError('menu.mount(rootEl, game): rootEl must be a DOM element');
  }
  if (current) current.unmount();

  let styleEl = document.getElementById(STYLE_ID);
  const ownsStyle = !styleEl;
  if (!styleEl) {
    styleEl = el('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
  }

  const root = el('div', 'acm-root');
  root.appendChild(el('div', 'acm-backdrop'));
  const layout = el('div', 'acm-layout');

  /* Wordmark + active section title, left of the rail. */
  const side = el('div', 'acm-side');
  const wordmark = el('div', 'acm-wordmark');
  wordmark.setAttribute('aria-label', 'WEB-AC');
  wordmark.append(el('b', null, 'WEB'), el('span', 'acm-dash', '-'), document.createTextNode('AC'));
  const section = el('div', 'acm-section');
  const sectionTitle = el('h1', 'acm-section-title', MENU_ITEMS[0].label);
  const sectionSub = el('p', 'acm-section-sub', MENU_ITEMS[0].sub);
  section.append(sectionTitle, sectionSub);
  side.append(wordmark, el('div', 'acm-wordmark-sub', 'Racing Simulator'), section);
  layout.appendChild(side);

  /* Solid red rail: one white line icon per menu item. */
  const rail = el('nav', 'acm-rail');
  rail.setAttribute('aria-label', 'Sections');
  const railBtns = MENU_ITEMS.map((item, i) => {
    if (item.groupBreak) rail.appendChild(el('div', 'acm-rail-sep'));
    const btn = el('button', 'acm-rail-btn');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.title = item.label;
    btn.setAttribute('aria-label', item.label);
    btn.appendChild(icon(item.icon, 23));
    rail.appendChild(btn);
    return btn;
  });
  layout.appendChild(rail);

  /* Centre: driver card, icon tabs, mode rows. */
  const centre = el('div', 'acm-centre');
  const driver = el('div', 'acm-driver');
  driver.setAttribute('aria-label', 'Driver profile and current settings');
  const avatar = el('div', 'acm-avatar');
  avatar.appendChild(icon('home', 24));
  const driverMeta = el('div');
  const status = el('div', 'acm-driver-status');
  status.append(el('span', 'acm-dot'), el('span', null, 'Ready to drive'));
  driverMeta.append(el('div', 'acm-driver-name', 'Driver'), status);
  const driverRows = el('div', 'acm-driver-rows');
  driver.append(avatar, driverMeta, driverRows);
  centre.appendChild(driver);

  const tabs = el('div', 'acm-tabs');
  tabs.setAttribute('aria-hidden', 'true');
  ['wheel', 'trophy', 'replay', 'star'].forEach((name, i) => {
    const tab = el('div', `acm-tab${i === 0 ? ' is-on' : ''}`);
    tab.appendChild(icon(name, 17));
    tabs.appendChild(tab);
  });
  centre.appendChild(tabs);

  const nav = el('nav', 'acm-menu');
  nav.setAttribute('aria-label', 'Main menu');
  const buttons = [];
  MENU_ITEMS.forEach((item) => {
    if (item.groupBreak) nav.appendChild(el('div', 'acm-group-label', 'Garage'));
    const btn = el('button', 'acm-item');
    btn.type = 'button';
    btn.dataset.itemId = item.id;
    if (item.mode) btn.dataset.mode = item.mode;
    btn.setAttribute('aria-label', `${item.label} — ${item.sub}`);
    const main = el('span', 'acm-item-main');
    main.append(el('span', 'acm-item-label', item.label), el('span', 'acm-item-sub', item.sub));
    btn.append(icon(item.icon, 20), main);
    nav.appendChild(btn);
    buttons.push(btn);
  });
  centre.appendChild(nav);

  const hint = el('div', 'acm-keys-hint');
  hint.append(el('kbd', null, '\u2191'), ' ', el('kbd', null, '\u2193'),
    ' navigate   ', el('kbd', null, 'Enter'), ' select');
  centre.appendChild(hint);
  layout.appendChild(centre);

  /* Right: Favourites panel + 16:9 media panel (red right edge). */
  const right = el('div', 'acm-right');
  const fav = el('section', 'acm-panel');
  const favBody = el('p');
  fav.append(el('h2', 'acm-panel-title', 'Favourites'), favBody);
  const media = el('div', 'acm-media');
  const frame = el('div', 'acm-media-frame');
  frame.setAttribute('aria-hidden', 'true');
  frame.append(el('div', 'acm-media-road'), el('div', 'acm-media-flag'),
    el('div', 'acm-media-go', 'GO'));
  const caption = el('div', 'acm-media-caption');
  const captionText = el('span', null, TIPS[0]);
  caption.append(el('b', null, 'WEB-AC Channel  ·  '), captionText);
  media.append(frame, caption);
  right.append(fav, media);
  layout.appendChild(right);
  root.appendChild(layout);

  function refreshPlayerCard() {
    const sum = settingsSummary(game);
    driverRows.replaceChildren();
    const line = (k, v) => {
      const d = el('div');
      d.append(document.createTextNode(`${k} `), el('b', null, v));
      return d;
    };
    driverRows.append(line('Assists', sum.assists), line('Camera', sum.camera));
    favBody.replaceChildren();
    if (sum.last) {
      favBody.append(document.createTextNode('Last session  '), el('b', null, sum.last));
    } else {
      favBody.textContent = 'No favourites have been recorded yet.';
    }
  }
  refreshPlayerCard();

  const version = (game && (game.version || game.buildVersion)) || 'v1.0';
  const footer = el('footer', 'acm-footer');
  const creditsBtn = el('button', null, 'Credits');
  creditsBtn.type = 'button';
  const footRight = el('span');
  footRight.append(document.createTextNode('Original procedural sim  ·  '), creditsBtn);
  footer.append(el('span', null, `WEB-AC ${version}`), footRight);
  root.appendChild(footer);

  /* Overlay sheet (How to Play / Credits). */
  const overlay = el('div', 'acm-overlay');
  overlay.hidden = true;
  const sheet = el('section', 'acm-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  const sheetKicker = el('div', 'acm-sheet-kicker');
  const sheetTitle = el('h2', 'acm-sheet-title');
  const sheetBody = el('div');
  const sheetActions = el('div', 'acm-sheet-actions');
  const closeBtn = el('button', 'acm-close', 'Back');
  closeBtn.type = 'button';
  sheetActions.appendChild(closeBtn);
  sheet.append(sheetKicker, sheetTitle, sheetBody, sheetActions);
  overlay.appendChild(sheet);
  root.appendChild(overlay);
  rootEl.appendChild(root);

  /* ---- state + behaviour ---- */
  let selected = 0;
  let overlayOpen = false;
  let lastFocused = null;
  let tipIndex = 0;
  let tipTimer = null;
  let tipFadeTimer = null;
  let destroyed = false;
  const cleanups = [];
  const listen = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  };

  function setSelected(index, { focus = false } = {}) {
    selected = ((index % buttons.length) + buttons.length) % buttons.length;
    buttons.forEach((btn, i) => {
      btn.classList.toggle('is-selected', i === selected);
      if (i === selected) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
    railBtns.forEach((btn, i) => btn.classList.toggle('is-selected', i === selected));
    sectionTitle.textContent = MENU_ITEMS[selected].label;
    sectionSub.textContent = MENU_ITEMS[selected].sub;
    if (focus) buttons[selected].focus({ preventScroll: true });
  }

  function navigateMode(mode) {
    emit(game, 'ui:click', { item: mode });
    try {
      if (typeof game.openSelect === 'function') return game.openSelect(mode);
      if (typeof game.uiNavigate === 'function') return game.uiNavigate('select', { mode });
      emit(game, 'ui:screen', { screen: 'select', mode });
      if (typeof game.showSelect === 'function') return game.showSelect(mode);
      if (typeof game.startRace === 'function') {
        const last = (game.settings && game.settings.lastConfig) || {};
        return game.startRace({ ...last, mode });
      }
    } catch (err) {
      console.error('[web-ac menu] navigation failed for mode', mode, err);
    }
    return undefined;
  }

  function navigateSettings() {
    emit(game, 'ui:click', { item: 'settings' });
    try {
      if (typeof game.openSettings === 'function') return game.openSettings();
      if (typeof game.uiNavigate === 'function') return game.uiNavigate('settings', {});
      emit(game, 'ui:screen', { screen: 'settings' });
      if (typeof game.showSettings === 'function') return game.showSettings();
    } catch (err) {
      console.error('[web-ac menu] settings navigation failed', err);
    }
    return undefined;
  }

  function openSheet(kind) {
    lastFocused = document.activeElement;
    sheetBody.replaceChildren();
    if (kind === 'credits') {
      sheetKicker.textContent = 'WEB-AC';
      sheetTitle.textContent = 'Credits';
      sheet.setAttribute('aria-label', 'Credits');
      sheetBody.append(
        el('p', null, 'An original browser racing simulator: procedural cars, circuits, liveries and sound, built with Three.js and vanilla JavaScript. No downloads — just drive.'),
        el('p', null, 'Every car, track and menu in WEB-AC is fictional and made for this game.'),
        el('p', null, `Build ${version}. Thanks for playing — see you at the apex.`),
      );
    } else {
      sheetKicker.textContent = 'Before you roll out';
      sheetTitle.textContent = 'How to Play';
      sheet.setAttribute('aria-label', 'How to play');
      sheetBody.appendChild(el('p', null,
        'Pick a mode, choose your car and circuit, then drive. Brake before '
        + 'the corner, turn in smoothly, and feed the throttle back as the '
        + 'wheel unwinds. Assists can be tuned any time in Settings.'));
      const table = el('table', 'acm-controls');
      for (const [keys, action] of CONTROLS) {
        const tr = el('tr');
        const keyCell = el('td');
        keyCell.appendChild(el('kbd', null, keys));
        tr.append(keyCell, el('td', null, action));
        table.appendChild(tr);
      }
      sheetBody.append(table, el('p', null,
        'Gamepad and touch controls are supported too — sticks, triggers and '
        + 'on-screen pedals. Key bindings can be changed in Settings.'));
    }
    overlay.hidden = false;
    overlayOpen = true;
    requestAnimationFrame(() => { if (!destroyed) overlay.classList.add('is-open'); });
    closeBtn.focus({ preventScroll: true });
    emit(game, 'ui:overlay', { overlay: kind, open: true });
  }

  function closeSheet() {
    if (!overlayOpen) return;
    overlayOpen = false;
    overlay.classList.remove('is-open');
    overlay.hidden = true;
    emit(game, 'ui:overlay', { open: false });
    const target = (lastFocused && root.contains(lastFocused)) ? lastFocused : buttons[selected];
    if (target) target.focus({ preventScroll: true });
  }

  function activate(index) {
    const item = MENU_ITEMS[index];
    if (!item) return;
    setSelected(index);
    if (item.kind === 'mode') navigateMode(item.mode);
    else if (item.kind === 'settings') navigateSettings();
    else if (item.kind === 'help') openSheet('help');
  }

  buttons.forEach((btn, i) => {
    listen(btn, 'mouseenter', () => { if (!overlayOpen) setSelected(i); });
    listen(btn, 'focus', () => setSelected(i));
    listen(btn, 'click', () => activate(i));
  });
  railBtns.forEach((btn, i) => {
    listen(btn, 'mouseenter', () => { if (!overlayOpen) setSelected(i); });
    listen(btn, 'click', () => activate(i));
  });
  listen(creditsBtn, 'click', () => openSheet('credits'));
  listen(closeBtn, 'click', closeSheet);
  listen(overlay, 'click', (e) => { if (e.target === overlay) closeSheet(); });

  listen(document, 'keydown', (e) => {
    if (destroyed || !root.isConnected) return;
    if (overlayOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
      return;
    }
    const active = document.activeElement;
    const focusInMenu = !active || active === document.body || root.contains(active);
    if (!focusInMenu) return;
    switch (e.key) {
      case 'ArrowDown': case 's': case 'S':
        e.preventDefault(); setSelected(selected + 1, { focus: true }); break;
      case 'ArrowUp': case 'w': case 'W':
        e.preventDefault(); setSelected(selected - 1, { focus: true }); break;
      case 'Home':
        e.preventDefault(); setSelected(0, { focus: true }); break;
      case 'End':
        e.preventDefault(); setSelected(buttons.length - 1, { focus: true }); break;
      case 'Enter': case ' ':
        if (!buttons.includes(active) && !railBtns.includes(active)) {
          e.preventDefault(); activate(selected);
        }
        break;
      default: {
        const n = Number.parseInt(e.key, 10);
        if (n >= 1 && n <= buttons.length) {
          e.preventDefault(); setSelected(n - 1, { focus: true });
        }
      }
    }
  });

  const bus = game && game.events;
  if (bus && typeof bus.on === 'function') {
    for (const name of ['settings:changed', 'settings', 'ui:settings']) {
      try {
        const off = bus.on(name, refreshPlayerCard);
        cleanups.push(() => {
          if (typeof off === 'function') off();
          else if (typeof bus.off === 'function') bus.off(name, refreshPlayerCard);
          else if (typeof bus.removeListener === 'function') bus.removeListener(name, refreshPlayerCard);
        });
      } catch (_) { /* optional */ }
    }
  }

  tipTimer = setInterval(() => {
    if (destroyed || document.hidden) return;
    caption.classList.add('is-fading');
    tipFadeTimer = setTimeout(() => {
      if (destroyed) return;
      tipIndex = (tipIndex + 1) % TIPS.length;
      captionText.textContent = TIPS[tipIndex];
      caption.classList.remove('is-fading');
    }, 210);
  }, 6000);

  setSelected(0);
  if (!document.activeElement || document.activeElement === document.body) {
    buttons[0].focus({ preventScroll: true });
  }

  function unmountInstance() {
    if (destroyed) return;
    destroyed = true;
    if (tipTimer) clearInterval(tipTimer);
    if (tipFadeTimer) clearTimeout(tipFadeTimer);
    for (const fn of cleanups.splice(0)) {
      try { fn(); } catch (_) { /* best effort */ }
    }
    root.remove();
    if (ownsStyle) styleEl.remove();
    if (current === handle) current = null;
  }

  const handle = { unmount: unmountInstance };
  current = handle;
  return handle;
}

export function unmount() {
  if (current) current.unmount();
}

export default { mount, unmount };
