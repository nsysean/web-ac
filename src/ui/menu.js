/**
 * WEB-AC — main menu (B6-1, UI/Menu).
 *
 * DOM only; no three.js import. The 3D scene (owned by the game/coordinator)
 * shows through this transparent overlay.
 *
 * API (per CONTRACT.md):
 *   mount(rootEl, game) -> { unmount() }
 *   unmount()
 *
 * Navigation is defensive because the coordinator/game teammate owns the
 * screen state machine. A mode button resolves, in order:
 *   1. game.openSelect(mode)
 *   2. game.uiNavigate('select', { mode })
 *   3. events 'ui:screen' { screen:'select', mode } + game.showSelect(mode)
 *   4. game.startRace({ ...settings.lastConfig, mode })   (last-resort fallback)
 * Settings resolves similarly via openSettings / uiNavigate('settings') /
 * showSettings / an emitted 'ui:screen' event.
 *
 * Styling: shared classes from ui.css (ac-panel, ac-title, ac-btn, primary)
 * plus `acm-` prefixed classes from a <style> element injected here and
 * removed on unmount (ui.css is teammate-owned).
 */

const STYLE_ID = 'acm-menu-style';

const MENU_ITEMS = [
  {
    id: 'quick-race',
    kind: 'mode',
    mode: 'quick-race',
    label: 'Quick Race',
    sub: 'Grid start against AI — first to the flag',
    tag: 'RACE',
    primary: true,
  },
  {
    id: 'time-trial',
    kind: 'mode',
    mode: 'time-trial',
    label: 'Time Trial',
    sub: 'Hotlap against the clock and your ghost',
    tag: 'HOTLAP',
  },
  {
    id: 'practice',
    kind: 'mode',
    mode: 'practice',
    label: 'Practice',
    sub: 'Free running — learn the circuit, no pressure',
    tag: 'FREE',
  },
  {
    id: 'race-weekend',
    kind: 'mode',
    mode: 'race-weekend',
    label: 'Race Weekend',
    sub: 'Qualifying session, then the main event',
    tag: 'QUALI + RACE',
  },
  {
    id: 'settings',
    kind: 'settings',
    label: 'Settings',
    sub: 'Assists, camera, audio and controls',
    tag: 'SYSTEM',
    groupBreak: true,
  },
  {
    id: 'how-to-play',
    kind: 'help',
    label: 'How to Play',
    sub: 'Controls and driving basics',
    tag: 'GUIDE',
  },
];

const TIPS = [
  'Brake in a straight line, then ease off as you turn in — the tyres only have so much grip to share.',
  'Apex late on fast corners: a slower entry usually means a much faster exit.',
  'Watch the delta bar. Green means the lap is coming to you — protect it, don\u2019t chase it.',
  'Cold tyres are slippery tyres. Give it a lap before you lean on them.',
  'Kerbs are usable, grass is not. Two wheels on the painted stuff is plenty.',
  'Short-shift out of slow corners if the rear keeps stepping out under power.',
  'Time Trial keeps your best ghost — race yourself, corner by corner.',
  'Rain rewards patience: earlier braking, gentler throttle, wider lines.',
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
.acm-root{position:absolute;inset:0;overflow:hidden;pointer-events:none;
  font-family:"Arial Narrow","Helvetica Neue Condensed",Inter,system-ui,-apple-system,"Segoe UI",sans-serif;
  color:var(--ac-text,#f2f2f2);z-index:10}
.acm-root *{box-sizing:border-box}
.acm-vignette{position:absolute;inset:0;pointer-events:none;background:
  linear-gradient(90deg,rgba(5,5,8,.88) 0%,rgba(5,5,8,.62) 34%,rgba(5,5,8,.08) 62%,rgba(5,5,8,.28) 100%),
  linear-gradient(0deg,rgba(5,5,8,.82) 0%,rgba(5,5,8,0) 26%),
  linear-gradient(180deg,rgba(5,5,8,.55) 0%,rgba(5,5,8,0) 22%)}
.acm-slash{position:absolute;top:-12%;bottom:-12%;width:5px;pointer-events:none;
  background:linear-gradient(180deg,transparent,var(--ac-red,#e10600) 22%,var(--ac-red,#e10600) 78%,transparent);
  transform:skewX(-14deg);opacity:.85}
.acm-slash-a{left:min(560px,58vw)}
.acm-slash-b{left:calc(min(560px,58vw) + 14px);width:2px;opacity:.45}
.acm-layout{position:relative;height:100%;display:flex;flex-direction:column;
  padding:clamp(18px,4.5vh,46px) clamp(18px,4vw,56px) 58px;pointer-events:none}

/* ---- logo block ---- */
.acm-head{pointer-events:none;animation:acm-in .55s cubic-bezier(.2,.9,.25,1) both}
.acm-eyebrow{display:flex;align-items:center;gap:10px;font-size:11px;font-weight:800;
  letter-spacing:.42em;text-transform:uppercase;color:var(--ac-muted,rgba(242,242,242,.62))}
.acm-eyebrow::before{content:"";width:34px;height:3px;background:var(--ac-red,#e10600);
  transform:skewX(-24deg)}
.acm-logo{margin:2px 0 0;font-size:clamp(56px,10.5vw,124px);line-height:.92;font-weight:900;
  font-style:italic;letter-spacing:-.015em;text-transform:uppercase;transform:skewX(-6deg);
  transform-origin:left bottom;text-shadow:0 6px 34px rgba(0,0,0,.65);white-space:nowrap}
.acm-logo .acm-logo-web{color:#fff}
.acm-logo .acm-logo-dash{color:var(--ac-red2,#ff2a1f)}
.acm-logo .acm-logo-ac{color:transparent;-webkit-text-stroke:2.5px #fff}
@supports not (-webkit-text-stroke:1px #fff){.acm-logo .acm-logo-ac{color:#fff}}
.acm-redbar{margin-top:12px;height:6px;width:min(430px,72vw);
  background:linear-gradient(90deg,var(--ac-red,#e10600) 0 62%,rgba(225,6,0,0) 100%);
  transform:skewX(-24deg);transform-origin:left}
.acm-tagline{margin:12px 0 0;font-size:clamp(13px,1.5vw,16px);font-style:italic;
  letter-spacing:.08em;color:var(--ac-muted,rgba(242,242,242,.62));text-transform:uppercase}
.acm-tagline b{color:#fff}

/* ---- menu column ---- */
.acm-menu{margin-top:clamp(16px,3.4vh,34px);width:min(440px,88vw);pointer-events:auto;
  display:flex;flex-direction:column;gap:7px}
.acm-group-label{margin:2px 0 1px 14px;font-size:10px;font-weight:800;letter-spacing:.4em;
  text-transform:uppercase;color:rgba(242,242,242,.45);animation:acm-in .5s ease both}
.acm-group-label.acm-group-gap{margin-top:14px}
.acm-item{position:relative;display:flex;align-items:center;gap:14px;width:100%;text-align:left;
  padding:11px 34px 11px 18px;cursor:pointer;pointer-events:auto;
  background:linear-gradient(90deg,rgba(16,16,20,.92),rgba(16,16,20,.55) 78%,rgba(16,16,20,.18));
  border:1px solid rgba(255,255,255,.10);border-left:none;color:var(--ac-text,#f2f2f2);
  clip-path:polygon(0 0,100% 0,calc(100% - 16px) 100%,0 100%);
  font:inherit;transition:transform .16s ease,background .16s ease,border-color .16s ease;
  animation:acm-in .5s cubic-bezier(.2,.9,.25,1) both}
.acm-item::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;
  background:rgba(255,255,255,.22);transition:width .16s ease,background .16s ease}
.acm-item:hover,.acm-item:focus-visible{outline:none}
.acm-item.is-selected{transform:translateX(12px);border-color:rgba(255,255,255,.28);
  background:linear-gradient(90deg,rgba(225,6,0,.96),rgba(150,4,0,.82) 68%,rgba(120,3,0,.35))}
.acm-item.is-selected::before{width:7px;background:#fff}
.acm-item.is-primary:not(.is-selected){background:linear-gradient(90deg,rgba(225,6,0,.55),rgba(90,3,0,.35) 75%,rgba(16,16,20,.15))}
.acm-item.is-primary:not(.is-selected)::before{background:var(--ac-red,#e10600)}
.acm-item:active{transform:translateX(12px) scale(.992)}
.acm-item-index{font-size:11px;font-weight:900;font-style:italic;letter-spacing:.08em;
  color:rgba(255,255,255,.5);min-width:20px}
.acm-item.is-selected .acm-item-index{color:rgba(255,255,255,.85)}
.acm-item-main{flex:1;min-width:0}
.acm-item-label{display:block;font-size:clamp(19px,2.3vw,24px);font-weight:900;font-style:italic;
  letter-spacing:.045em;text-transform:uppercase;line-height:1.05;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
.acm-item-sub{display:block;margin-top:2px;font-size:12px;letter-spacing:.05em;
  color:var(--ac-muted,rgba(242,242,242,.62));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-item.is-selected .acm-item-sub{color:rgba(255,255,255,.82)}
.acm-item-tag{flex:none;font-size:9px;font-weight:900;letter-spacing:.22em;padding:4px 7px;
  border:1px solid rgba(255,255,255,.28);color:rgba(255,255,255,.75);transform:skewX(-12deg)}
.acm-item.is-selected .acm-item-tag{border-color:rgba(255,255,255,.65);color:#fff}
.acm-item-chev{position:absolute;right:16px;font-size:18px;font-weight:900;font-style:italic;
  opacity:0;transform:translateX(-6px);transition:opacity .16s ease,transform .16s ease}
.acm-item.is-selected .acm-item-chev{opacity:1;transform:translateX(0)}
.acm-keys-hint{margin:12px 0 0 14px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;
  color:rgba(242,242,242,.42);animation:acm-in .5s ease both}
.acm-keys-hint kbd{font:inherit;font-weight:800;color:rgba(255,255,255,.75);
  border:1px solid rgba(255,255,255,.25);border-bottom-width:2px;padding:0 5px;border-radius:3px}

/* ---- player card (top right) ---- */
.acm-player{position:absolute;top:clamp(18px,4.5vh,46px);right:clamp(18px,4vw,56px);
  width:min(300px,80vw);pointer-events:auto;padding:14px 16px 13px;
  clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px);
  animation:acm-in-r .55s cubic-bezier(.2,.9,.25,1) .08s both}
.acm-player-top{display:flex;align-items:center;gap:12px}
.acm-avatar{flex:none;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;
  font-size:17px;font-weight:900;font-style:italic;color:#fff;
  background:radial-gradient(circle at 32% 28%,#3a3a44,#141418 70%);
  border:2px solid var(--ac-red,#e10600);box-shadow:0 0 0 3px rgba(225,6,0,.22)}
.acm-player-name{font-size:21px;line-height:1}
.acm-player-status{display:flex;align-items:center;gap:6px;margin-top:4px;font-size:10px;
  font-weight:800;letter-spacing:.26em;text-transform:uppercase;color:var(--ac-muted,rgba(242,242,242,.62))}
.acm-dot{width:7px;height:7px;border-radius:50%;background:var(--ac-green,#2ee66b);
  box-shadow:0 0 8px var(--ac-green,#2ee66b);animation:acm-pulse 2.2s ease-in-out infinite}
.acm-player-rows{margin-top:12px;border-top:1px solid rgba(255,255,255,.12);padding-top:10px;
  display:flex;flex-direction:column;gap:6px}
.acm-player-row{display:flex;justify-content:space-between;gap:14px;font-size:11px;
  letter-spacing:.12em;text-transform:uppercase}
.acm-player-row span:first-child{color:rgba(242,242,242,.48);font-weight:800}
.acm-player-row span:last-child{font-weight:800;text-align:right;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
.acm-player-row .acm-on{color:var(--ac-green,#2ee66b)}
.acm-player-row .acm-off{color:rgba(242,242,242,.4)}

/* ---- footer + ticker ---- */
.acm-footer{position:absolute;left:clamp(18px,4vw,56px);bottom:52px;pointer-events:auto;
  font-size:11px;letter-spacing:.1em;color:rgba(242,242,242,.5);text-transform:uppercase;
  animation:acm-in .5s ease .25s both}
.acm-footer button{background:none;border:none;padding:0;font:inherit;color:rgba(255,255,255,.78);
  letter-spacing:.1em;text-transform:uppercase;cursor:pointer;text-decoration:underline;
  text-underline-offset:3px;text-decoration-color:rgba(225,6,0,.8)}
.acm-footer button:hover,.acm-footer button:focus-visible{color:#fff;outline:none}
.acm-ticker{position:absolute;left:0;right:0;bottom:0;height:38px;pointer-events:none;
  display:flex;align-items:center;gap:16px;padding:0 clamp(18px,4vw,56px);
  background:linear-gradient(90deg,rgba(8,8,10,.94),rgba(8,8,10,.78) 60%,rgba(8,8,10,.55));
  border-top:1px solid rgba(255,255,255,.10)}
.acm-ticker-label{flex:none;font-size:10px;font-weight:900;font-style:italic;letter-spacing:.3em;
  color:#fff;background:var(--ac-red,#e10600);padding:4px 10px 4px 12px;
  clip-path:polygon(0 0,100% 0,calc(100% - 8px) 100%,0 100%)}
.acm-ticker-text{font-size:13px;letter-spacing:.04em;color:rgba(242,242,242,.85);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .35s ease,transform .35s ease}
.acm-ticker-text.is-fading{opacity:0;transform:translateY(5px)}
.acm-ticker-dots{margin-left:auto;flex:none;display:flex;gap:5px}
.acm-ticker-dots i{width:14px;height:3px;background:rgba(255,255,255,.22);transform:skewX(-24deg)}
.acm-ticker-dots i.is-on{background:var(--ac-red2,#ff2a1f)}

/* ---- overlay (how to play / credits) ---- */
.acm-overlay{position:absolute;inset:0;pointer-events:auto;display:grid;place-items:center;
  padding:20px;background:rgba(4,4,6,.66);backdrop-filter:blur(3px);
  opacity:0;transition:opacity .2s ease;z-index:5}
.acm-overlay.is-open{opacity:1}
.acm-overlay[hidden]{display:none}
.acm-sheet{width:min(560px,94vw);max-height:min(82vh,760px);overflow:auto;padding:26px 28px 24px;
  clip-path:polygon(18px 0,100% 0,100% calc(100% - 18px),calc(100% - 18px) 100%,0 100%,0 18px);
  transform:translateY(14px) skewX(-1deg);transition:transform .22s cubic-bezier(.2,.9,.25,1)}
.acm-overlay.is-open .acm-sheet{transform:none}
.acm-sheet-kicker{font-size:10px;font-weight:900;letter-spacing:.4em;text-transform:uppercase;
  color:var(--ac-red2,#ff2a1f)}
.acm-sheet-title{margin:4px 0 0;font-size:34px;line-height:1}
.acm-sheet-bar{margin:12px 0 16px;height:4px;width:150px;background:var(--ac-red,#e10600);
  transform:skewX(-24deg);transform-origin:left}
.acm-sheet p{margin:0 0 12px;font-size:14px;line-height:1.55;color:var(--ac-muted,rgba(242,242,242,.72))}
.acm-controls{width:100%;border-collapse:collapse;margin:2px 0 14px}
.acm-controls td{padding:7px 6px;border-bottom:1px solid rgba(255,255,255,.08);font-size:13.5px}
.acm-controls td:first-child{width:150px;white-space:nowrap}
.acm-controls kbd{font:inherit;font-size:12px;font-weight:800;letter-spacing:.04em;color:#fff;
  background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.28);border-bottom-width:3px;
  border-radius:4px;padding:2px 8px}
.acm-sheet-actions{display:flex;gap:10px;justify-content:flex-end;margin-top:6px}

@keyframes acm-in{from{opacity:0;transform:translateX(-26px)}to{opacity:1;transform:none}}
@keyframes acm-in-r{from{opacity:0;transform:translateX(26px)}to{opacity:1;transform:none}}
@keyframes acm-pulse{0%,100%{opacity:1}50%{opacity:.45}}

/* ---- responsive ---- */
@media (max-width:900px){
  .acm-player{display:none}
  .acm-slash{display:none}
  .acm-vignette{background:linear-gradient(180deg,rgba(5,5,8,.72),rgba(5,5,8,.28) 42%,rgba(5,5,8,.86))}
}
@media (max-width:560px){
  .acm-layout{padding:18px 14px 52px}
  .acm-menu{width:100%}
  .acm-item{padding:10px 30px 10px 14px}
  .acm-item-tag{display:none}
  .acm-item-sub{white-space:normal}
  .acm-footer{display:none}
  .acm-ticker-dots{display:none}
  .acm-controls td:first-child{width:112px}
}
@media (max-height:640px){
  .acm-logo{font-size:clamp(42px,8vh,64px)}
  .acm-tagline{display:none}
  .acm-menu{margin-top:12px;gap:5px}
  .acm-item{padding-top:8px;padding-bottom:8px}
  .acm-item-sub{display:none}
  .acm-keys-hint{display:none}
}
@media (prefers-reduced-motion:reduce){
  .acm-root *, .acm-root *::before, .acm-root *::after{
    animation-duration:.001s !important;transition-duration:.001s !important}
}
`;

let current = null; // active mount handle, for the module-level unmount()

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
  } catch (_) {
    /* a broken listener must never break menu navigation */
  }
}

function titleCase(value) {
  return String(value)
    .replace(/[-_]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function onOff(value) {
  if (value == null) return null;
  return value ? 'ON' : 'OFF';
}

/** Defensive read of whatever shape settings.js settled on. */
function settingsSummary(game) {
  const s = (game && game.settings) || {};
  const a = s.assists || {};
  const pick = (...vals) => vals.find((v) => v !== undefined && v !== null);

  const abs = onOff(pick(a.abs, s.abs, s.ABS));
  const tc = onOff(pick(a.tc, a.tractionControl, s.tc, s.tractionControl));
  const auto = onOff(pick(a.autoGear, a.automatic, s.autoGear, s.automaticGearbox));
  const assists = [
    abs && `ABS ${abs}`,
    tc && `TC ${tc}`,
    auto && `AUTO ${auto}`,
  ].filter(Boolean).join('  ·  ') || 'DEFAULT';

  const cameraRaw = pick(s.cameraMode, s.camera, s.view, s.defaultCamera);
  const qualityRaw = pick(s.quality, s.graphicsQuality, s.preset);
  const last = s.lastConfig || (game && game.lastConfig) || null;

  let lastText = null;
  if (last && typeof last === 'object') {
    const bits = [
      last.mode && titleCase(last.mode),
      last.laps != null && `${last.laps} laps`,
      last.opponents != null && `${last.opponents} rivals`,
      last.weather && titleCase(last.weather),
    ].filter(Boolean);
    if (bits.length) lastText = bits.join('  ·  ');
  }

  return {
    assists,
    camera: cameraRaw ? titleCase(cameraRaw) : 'CHASE',
    quality: qualityRaw ? titleCase(qualityRaw) : null,
    last: lastText,
  };
}

export function mount(rootEl, game = {}) {
  if (!rootEl || typeof rootEl.appendChild !== 'function') {
    throw new TypeError('menu.mount(rootEl, game): rootEl must be a DOM element');
  }
  if (current) current.unmount();

  /* ---- injected stylesheet (removed on unmount) ---- */
  let styleEl = document.getElementById(STYLE_ID);
  const ownsStyle = !styleEl;
  if (!styleEl) {
    styleEl = el('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
  }

  /* ---- DOM ---- */
  const root = el('div', 'acm-root');
  root.setAttribute('role', 'presentation');
  root.appendChild(el('div', 'acm-vignette'));
  root.appendChild(el('div', 'acm-slash acm-slash-a'));
  root.appendChild(el('div', 'acm-slash acm-slash-b'));

  const layout = el('div', 'acm-layout');

  // Logo block
  const head = el('header', 'acm-head');
  head.appendChild(el('div', 'acm-eyebrow', 'Browser Racing Simulator'));
  const logo = el('h1', 'acm-logo ac-title');
  logo.setAttribute('aria-label', 'WEB-AC');
  logo.append(
    el('span', 'acm-logo-web', 'WEB'),
    el('span', 'acm-logo-dash', '-'),
    el('span', 'acm-logo-ac', 'AC'),
  );
  head.appendChild(logo);
  head.appendChild(el('div', 'acm-redbar'));
  const tagline = el('p', 'acm-tagline');
  tagline.append('Pick a mode. ', Object.assign(el('b'), { textContent: 'Chase the apex.' }));
  head.appendChild(tagline);
  layout.appendChild(head);

  // Menu column
  const nav = el('nav', 'acm-menu');
  nav.setAttribute('aria-label', 'Main menu');
  nav.appendChild(el('div', 'acm-group-label', 'Drive'));

  const buttons = [];
  MENU_ITEMS.forEach((item, i) => {
    if (item.groupBreak) {
      const label = el('div', 'acm-group-label acm-group-gap', 'Garage');
      label.style.animationDelay = `${0.1 + i * 0.055}s`;
      nav.appendChild(label);
    }
    const btn = el('button', `acm-item${item.primary ? ' is-primary primary' : ''}`);
    btn.type = 'button';
    btn.dataset.itemId = item.id;
    btn.style.animationDelay = `${0.12 + i * 0.055}s`;
    btn.setAttribute('aria-label', `${item.label} — ${item.sub}`);

    const main = el('span', 'acm-item-main');
    main.append(
      el('span', 'acm-item-label', item.label),
      el('span', 'acm-item-sub', item.sub),
    );
    btn.append(
      el('span', 'acm-item-index', String(i + 1).padStart(2, '0')),
      main,
      el('span', 'acm-item-tag', item.tag),
      el('span', 'acm-item-chev', '\u203A'),
    );
    nav.appendChild(btn);
    buttons.push(btn);
  });

  const hint = el('div', 'acm-keys-hint');
  hint.style.animationDelay = '0.5s';
  const kbd = (t) => el('kbd', null, t);
  hint.append(kbd('\u2191'), ' ', kbd('\u2193'), ' navigate   ', kbd('Enter'), ' select');
  nav.appendChild(hint);
  layout.appendChild(nav);
  root.appendChild(layout);

  // Player card
  const player = el('aside', 'acm-player ac-panel');
  player.setAttribute('aria-label', 'Driver profile and current settings');
  const playerTop = el('div', 'acm-player-top');
  const playerMeta = el('div');
  playerMeta.appendChild(el('div', 'acm-player-name ac-title', 'Driver'));
  const status = el('div', 'acm-player-status');
  status.append(el('span', 'acm-dot'), el('span', null, 'Ready to drive'));
  playerMeta.appendChild(status);
  playerTop.append(el('div', 'acm-avatar', 'DR'), playerMeta);
  const playerRows = el('div', 'acm-player-rows');
  player.append(playerTop, playerRows);
  root.appendChild(player);

  function refreshPlayerCard() {
    const sum = settingsSummary(game);
    const rows = [
      ['Assists', sum.assists],
      ['Camera', sum.camera],
    ];
    if (sum.quality) rows.push(['Quality', sum.quality]);
    if (sum.last) rows.push(['Last session', sum.last]);
    playerRows.replaceChildren(...rows.map(([k, v]) => {
      const row = el('div', 'acm-player-row');
      row.append(el('span', null, k), el('span', null, v));
      return row;
    }));
  }
  refreshPlayerCard();

  // Footer / credits
  const footer = el('footer', 'acm-footer');
  const version = (game && (game.version || game.buildVersion)) || 'v1.0';
  footer.append(el('span', null, `WEB-AC ${version}  ·  Original procedural sim  ·  `));
  const creditsBtn = el('button', null, 'Credits');
  creditsBtn.type = 'button';
  footer.appendChild(creditsBtn);
  root.appendChild(footer);

  // Tips ticker
  const ticker = el('div', 'acm-ticker');
  ticker.setAttribute('aria-hidden', 'true');
  const tickerText = el('div', 'acm-ticker-text', TIPS[0]);
  const tickerDots = el('div', 'acm-ticker-dots');
  const dots = TIPS.map((_, i) => {
    const d = el('i', i === 0 ? 'is-on' : null);
    tickerDots.appendChild(d);
    return d;
  });
  ticker.append(el('div', 'acm-ticker-label', 'Tip'), tickerText, tickerDots);
  root.appendChild(ticker);

  // Overlay sheet (How to Play / Credits share it)
  const overlay = el('div', 'acm-overlay');
  overlay.hidden = true;
  const sheet = el('section', 'acm-sheet ac-panel');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  const sheetKicker = el('div', 'acm-sheet-kicker');
  const sheetTitle = el('h2', 'acm-sheet-title ac-title');
  sheet.setAttribute('aria-label', 'Information');
  const sheetBody = el('div', 'acm-sheet-body');
  const sheetActions = el('div', 'acm-sheet-actions');
  const closeBtn = el('button', 'ac-btn primary', 'Back to menu');
  closeBtn.type = 'button';
  sheetActions.appendChild(closeBtn);
  sheet.append(sheetKicker, sheetTitle, el('div', 'acm-sheet-bar'), sheetBody, sheetActions);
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

  function listen(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  function setSelected(index, { focus = false } = {}) {
    selected = ((index % buttons.length) + buttons.length) % buttons.length;
    buttons.forEach((btn, i) => {
      btn.classList.toggle('is-selected', i === selected);
      if (i === selected) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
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
      // Surface, don't swallow silently — but never leave the menu dead.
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
        el('p', null, 'Every car, track and menu in WEB-AC is fictional and made for this game. Any resemblance to real machinery is the point of the genre, not the badge on the nose.'),
        el('p', null, `Build ${version}. Thanks for playing — see you at the apex.`),
      );
    } else {
      sheetKicker.textContent = 'Before you roll out';
      sheetTitle.textContent = 'How to Play';
      sheet.setAttribute('aria-label', 'How to play');
      sheetBody.appendChild(el('p', null,
        'Pick a mode, choose your car and circuit, then drive. '
        + 'Brake before the corner, turn in smoothly, and feed the throttle back '
        + 'as the wheel unwinds. Assists (ABS, traction control, automatic gears) '
        + 'can be tuned any time in Settings.'));
      const table = el('table', 'acm-controls');
      for (const [keys, action] of CONTROLS) {
        const tr = el('tr');
        const keyCell = el('td');
        keyCell.appendChild(el('kbd', null, keys));
        tr.append(keyCell, el('td', null, action));
        table.appendChild(tr);
      }
      sheetBody.append(
        table,
        el('p', null, 'Gamepad and touch controls are supported too — steer, throttle and brake map to the usual sticks, triggers and on-screen pedals. Key bindings can be changed in Settings.'),
      );
    }
    overlay.hidden = false;
    overlayOpen = true;
    // Next frame so the CSS transition runs from the hidden state.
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
  listen(creditsBtn, 'click', () => openSheet('credits'));
  listen(closeBtn, 'click', closeSheet);
  listen(overlay, 'click', (e) => { if (e.target === overlay) closeSheet(); });

  listen(document, 'keydown', (e) => {
    if (destroyed || !root.isConnected) return;
    if (overlayOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
      return;
    }
    // Only steer the menu when focus is in it (or nowhere specific), so we
    // never fight another screen that happens to share the document.
    const active = document.activeElement;
    const focusInMenu = !active || active === document.body || root.contains(active);
    if (!focusInMenu) return;

    switch (e.key) {
      case 'ArrowDown':
      case 's':
      case 'S':
        e.preventDefault();
        setSelected(selected + 1, { focus: true });
        break;
      case 'ArrowUp':
      case 'w':
      case 'W':
        e.preventDefault();
        setSelected(selected - 1, { focus: true });
        break;
      case 'Home':
        e.preventDefault();
        setSelected(0, { focus: true });
        break;
      case 'End':
        e.preventDefault();
        setSelected(buttons.length - 1, { focus: true });
        break;
      case 'Enter':
      case ' ':
        // A focused button fires its own click; only handle the
        // focus-nowhere case ourselves, so activation happens once.
        if (!buttons.includes(active)) {
          e.preventDefault();
          activate(selected);
        }
        break;
      default: {
        const n = Number.parseInt(e.key, 10);
        if (n >= 1 && n <= buttons.length) {
          e.preventDefault();
          setSelected(n - 1, { focus: true });
        }
      }
    }
  });

  // Keep the driver card honest if settings change under us.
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

  // Rotating tips.
  tipTimer = setInterval(() => {
    if (destroyed || document.hidden) return;
    tickerText.classList.add('is-fading');
    tipFadeTimer = setTimeout(() => {
      if (destroyed) return;
      tipIndex = (tipIndex + 1) % TIPS.length;
      tickerText.textContent = TIPS[tipIndex];
      dots.forEach((d, i) => d.classList.toggle('is-on', i === tipIndex));
      tickerText.classList.remove('is-fading');
    }, 360);
  }, 6000);

  setSelected(0);
  // Focus the first item so keyboard navigation works immediately, without
  // scrolling the page or stealing focus from an overlay another screen owns.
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
