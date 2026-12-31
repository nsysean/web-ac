/**
 * WEB-AC — main menu (exact-clone UI pass F3).
 *
 * Layout measured from recon/ui/main-menu-deep.md (supersedes wave 1)
 * + main-menu-launcher.md (AC PC launcher): FIXED 816x664 stage centred
 * horizontally, top-anchored 36px, scaled whole (never reflowed) on
 * small viewports, over a #172224 -> #17181C backdrop (horizon band
 * 24-64%, vignette). Red rail #C4000B (bright #E30613): 5 square cells
 * 74x75, 34px white line icons, logo badge 74x47 above; the active cell
 * pops +74px right leaving a gap, section title 30px/300 right-aligned
 * ending 12px LEFT of the rail with 11px grey subtitle. Centre column
 * x90: driver card (avatar D64, name 17px), 3 icon tabs, 44px mode rows
 * (red 6px scrollbar). Right column x397 w419: Favorites heading 17px,
 * channel thumb 419x159 with 8px red right bar + 11px caption.
 * Panels rgba(18,22,24,.78), square corners (circles only avatar/GO/
 * badges), no shadows, light humanist system sans, 180ms content
 * fade+8px slide / 120ms cell pop.
 *
 * API (unchanged): mount(rootEl, game) -> { unmount() }, unmount().
 * Navigation: game.openSelect(mode) with canonical mode ids
 * 'race' | 'timetrial' | 'practice' | 'quali' | 'drift' | 'timeattack' |
 * 'drag'; game.openSettings(). Defensive fallbacks (uiNavigate /
 * ui:screen event / startRace) kept.
 * Round2 T9-A1: AC start 2x2 tiles (316x164/6px, badge on cross) ->
 * home; Drive row/rail opens Drive strip (10 AC modes, O40 circles,
 * red->chequer band, GO O74) mapping to canonical modes; Online is
 * labelled unavailable (no multiplayer backend), never faked.
 * Round2 T9-A2: footer bar (profile/version chip, tip-of-the-day
 * rotation, key prompts, Credits; hidden on start screen) and Career
 * entry routing to src/data/career.js series/events (dynamic import;
 * honest garage/circuit preview fallback if that module is absent) —
 * Career is never aliased to a quali/race-weekend session.
 * Round3 W4: Drive strip Drift / Time Attack / Drag launch their real
 * mode ids ('drift' | 'timeattack' | 'drag'); start-tile / Drive-strip /
 * GO / Back listeners are registered ONCE per mount (they used to stack
 * inside setSelected() on every selection change); the Special Events
 * sheet renders src/data/specialEvents.js (car/track + Bronze/Silver/Gold
 * targets) with medals/best scores read from localStorage
 * 'webac.special.v1' and launches via game.startRace({ mode: 'special',
 * special: event, event, specialEventId, carId, trackId }); the Replay
 * Theatre watch action is gated on game.hasReplay() (or recorded frames +
 * entries) and disabled with an honest note when unplayable from the menu.
 */

import { CARS } from '../data/cars.js';
import { TRACKS } from '../data/tracks.js';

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
  gear: '<circle cx="12" cy="12" r="6.1"/><circle cx="12" cy="12" r="2.3"/><path d="M12 2.6v3.2M12 18.2v3.2M2.6 12h3.2M18.2 12h3.2M5.4 5.4l2.2 2.2M16.4 16.4l2.2 2.2M18.6 5.4l-2.2 2.2M7.6 16.4l-2.2 2.2"/>',
  person: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20.2c1.2-3.7 3.8-5.5 7-5.5s5.8 1.8 7 5.5"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4A2.6 2.6 0 1 1 12 12.4v1.4M12 17h.01"/>',
  replay: '<path d="M4.5 9a8 8 0 1 1-.6 5"/><path d="M4 4v5h5"/>',
  flame: '<path d="M12 3c1 4-4 6-4 10a4.5 4.5 0 0 0 9 0c0-2-1-3.5-2-5-.3 1.2-1 2-2 2.5C13.5 7.5 13 5 12 3z"/>',
  drift: '<path d="M3 17c5 0 7-2 9-5l3-4"/><path d="M11 5l4 3-5 1M3 21h13"/>',
  bolt: '<path d="M13 2 5 13h5l-1 9 8-11h-5z"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.7 5.2 3.7 8.5s-1.2 6.1-3.7 8.5c-2.5-2.4-3.7-5.2-3.7-8.5S9.5 5.9 12 3.5z"/>',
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
  { id: 'drive', kind: 'drive', mode: 'race', icon: 'wheel', label: 'Drive', sub: 'Choose a session type', primary: true },
  { id: 'race', kind: 'mode', mode: 'race', icon: 'flag', label: 'Quick Race', sub: 'Grid start against AI' },
  { id: 'timetrial', kind: 'mode', mode: 'timetrial', icon: 'stopwatch', label: 'Time Trial', sub: 'Hotlap against the clock' },
  { id: 'practice', kind: 'mode', mode: 'practice', icon: 'cone', label: 'Practice', sub: 'Free running, no pressure' },
  { id: 'quali', kind: 'mode', mode: 'quali', icon: 'calendar', label: 'Race Weekend', sub: 'Qualifying, then the race' },
  { id: 'career', kind: 'career', icon: 'trophy', label: 'Career', sub: 'Series ladder · medals & points' },
  { id: 'settings', kind: 'settings', icon: 'gear', label: 'Settings', sub: 'Assists, camera, controls' },
  { id: 'how-to-play', kind: 'help', icon: 'help', label: 'How to Play', sub: 'Controls and driving basics' },
];

/* AC Drive strip (deep 3.4, Steam order). `mode` = canonical engine id
   handed to openSelect; `sheet` = in-menu sheet opened instead of a race
   setup screen (Special Events). Round-3: Drift, Time Attack and Drag are
   real session modes (director + game normalizeMode understand them), so
   they launch their own ids directly; Online stays honestly unavailable. */
const DRIVE_MODES = [
  { id: 'practice', label: 'Practice', icon: 'cone', mode: 'practice', note: 'Free running. Learn the circuit, no pressure.' },
  { id: 'hotlap', label: 'Hotlap', icon: 'flame', mode: 'timetrial', note: 'Hotlap against the clock, ghost on.' },
  { id: 'time-attack', label: 'Time Attack', icon: 'stopwatch', mode: 'timeattack', note: 'Solo time attack \u2014 three scoring gates per lap; lap 1 calibrates.' },
  { id: 'drift', label: 'Drift', icon: 'drift', mode: 'drift', note: 'Solo drift trial \u2014 60-second clock, chains, combos and a 25,000 pt gold target.' },
  { id: 'drag', label: 'Drag', icon: 'bolt', mode: 'drag', note: 'Heads-up drag \u2014 staging tree, reaction time and elapsed time over 1/8 or 1/4 mile.' },
  { id: 'quick-race', label: 'Quick Race', icon: 'flag', mode: 'race', note: 'Grid start against AI.' },
  { id: 'race-weekend', label: 'Race Weekend', icon: 'calendar', mode: 'quali', note: 'Qualifying, then the race.' },
  { id: 'championship', label: 'Championship', icon: 'trophy', mode: 'quali', note: 'Opens a race weekend \u2014 championship standings are not built yet.' },
  { id: 'online', label: 'Online', icon: 'globe', mode: null, note: 'Online is unavailable \u2014 WEB-AC has no multiplayer servers yet.' },
  { id: 'special-events', label: 'Special Events', icon: 'star', mode: 'special', sheet: 'special', note: 'Curated hotlap, race, drift and time-attack challenges with bronze, silver and gold targets.' },
];

/* Original driving tips (written for WEB-AC, not copied from any game).
   The footer shows the tip of the day first, then rotates through the
   list; the channel caption mirrors the same tip. */
const TIPS = [
  'Brake in a straight line, then ease off as you turn in.',
  'Apex late on fast corners: a slower entry means a faster exit.',
  'Watch the delta bar. Green means the lap is coming to you.',
  'Cold tyres are slippery tyres. Give it a lap first.',
  'Kerbs are usable, grass is not.',
  'Short-shift out of slow corners if the rear steps out.',
  'Time Trial keeps your best ghost — race yourself.',
  'Rain rewards patience: earlier braking, gentler throttle.',
  'Look where you want to go, not at the wall you fear.',
  'One smooth steering input beats three corrections.',
  'If you miss the apex, do not chase it — open the wheel and live.',
  'Downforce is speed you can spend: commit harder in fast corners.',
  'A tidy out-lap buys a brave flying lap.',
  'Trail-brake to the apex, then let the throttle unwind the wheel.',
  'Race the corner in front of you, not the car in your mirrors.',
  'Career medals are P1, P2, P3 — a clean podium beats a heroic DNF.',
];

function tipOfDayIndex(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  const day = Math.floor((date - start) / 86400000);
  return ((day % TIPS.length) + TIPS.length) % TIPS.length;
}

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
  --acm-bg:#172224;--acm-bg-bot:#17181C;--acm-red:#B0050B;--acm-red-bright:#E30613;
  --acm-panel:rgba(18,22,24,.78);--acm-row:#2A2F31;--acm-row-hi:#3A4043;
  --acm-text:#F2F2F2;--acm-muted:#9AA3A6;--acm-line:rgba(255,255,255,.08);
  --acm-scale:1;
  background:linear-gradient(180deg,var(--acm-bg),var(--acm-bg-bot));
  font-family:system-ui,-apple-system,"Segoe UI","Helvetica Neue",Arial,sans-serif;
  font-weight:300;color:var(--acm-text)}
.acm-root *{box-sizing:border-box;border-radius:0;box-shadow:none}
.acm-backdrop{position:absolute;inset:0;pointer-events:none;background:
  radial-gradient(120% 90% at 50% 44%,rgba(23,34,36,0) 55%,rgba(23,24,28,.55) 100%),
  linear-gradient(180deg,#172224 0%,#1A2729 24%,#263336 40%,#1C2628 52%,#141B1D 64%,#17181C 100%)}
.acm-backdrop::after{content:"";position:absolute;inset:0;filter:blur(16px);opacity:.8;background:
  radial-gradient(38% 16% at 18% 46%,rgba(7,11,12,.75) 0%,rgba(7,11,12,0) 70%),
  radial-gradient(30% 13% at 52% 42%,rgba(9,14,15,.7) 0%,rgba(9,14,15,0) 70%),
  radial-gradient(42% 18% at 86% 48%,rgba(7,11,12,.75) 0%,rgba(7,11,12,0) 70%),
  linear-gradient(180deg,transparent 52%,rgba(6,9,10,.5) 60%,transparent 72%)}
.acm-icon{display:inline-flex;flex:none;line-height:0}

/* fixed-size stage (deep correction): 816x664 @1920x1080, x582-1398,
   y36-700; scaled whole on small viewports, never reflowed */
.acm-layout{position:absolute;left:50%;top:36px;width:816px;height:664px;
  transform:translateX(calc(-50% + 30px)) scale(var(--acm-scale));transform-origin:top center}

/* ---- wordmark + section title, left of rail ---- */
/* logo badge above rail (74x47 @ y80-127) + section title left of rail */
.acm-side{position:absolute;left:0;top:44px;width:74px;animation:acm-fade .18s ease-out both}
.acm-wordmark{width:74px;height:24px;display:flex;flex-direction:row;align-items:center;white-space:nowrap;overflow:hidden;
  font-size:15px;font-weight:200;letter-spacing:.02em;line-height:1.05;color:#fff}
.acm-wordmark>*{flex:none}
.acm-wordmark b{font-weight:600}
.acm-wordmark .acm-dash{color:var(--acm-red-bright);font-weight:600}
.acm-wordmark-sub{margin-top:2px;font-size:6.5px;letter-spacing:.16em;white-space:nowrap;text-transform:uppercase;color:var(--acm-muted)}
.acm-section{position:absolute;right:86px;top:91px;width:260px;text-align:right;
  transition:top .12s ease-out}
.acm-section-title{margin:0;font-size:30px;font-weight:300;line-height:1.1;color:#fff;white-space:nowrap}
.acm-section-sub{margin:4px 0 0;font-size:11px;line-height:1.4;color:var(--acm-muted)}

/* ---- solid red icon rail ---- */
/* 5 square cells 74x75 from y127; each cell red so popped cell leaves gap */
.acm-rail{position:absolute;left:0;top:91px;width:74px;display:flex;flex-direction:column;
  animation:acm-fade .18s ease-out both}
.acm-rail-btn{position:relative;width:74px;height:75px;border:0;padding:0;cursor:pointer;
  background:var(--acm-red);color:#fff;display:grid;place-items:center;
  transition:background .14s cubic-bezier(.22,.9,.28,1),transform .14s cubic-bezier(.22,.9,.28,1),box-shadow .14s ease}
.acm-rail-btn:hover{background:var(--acm-red-bright)}
.acm-rail-btn:focus-visible{outline:2px solid #fff;outline-offset:-2px;box-shadow:inset 0 0 0 4px rgba(0,0,0,.35)}
.acm-rail-btn.is-selected{background:var(--acm-red);transform:translateX(74px)}

/* ---- centre column: driver card + mode rows ---- */
/* centre starts x164, clear of popped cell (ends 148); AC home column
   x90 w154 is news-only -- mode rows need the extra width (see report) */
.acm-centre{position:absolute;left:164px;top:94px;width:217px;animation:acm-fade .18s ease-out both}
.acm-driver{display:flex;align-items:center;gap:12px;min-height:64px;padding:0 2px}
.acm-avatar{flex:none;width:64px;height:64px;border-radius:50%;display:grid;place-items:center;
  border:2px solid rgba(255,255,255,.55);color:#fff;background:rgba(18,22,24,.55)}
.acm-driver-name{font-size:17px;font-weight:400;color:#fff;line-height:1.15}
.acm-driver-status{display:flex;align-items:center;gap:6px;margin-top:3px;font-size:11px;color:var(--acm-muted)}
.acm-dot{width:7px;height:7px;border-radius:50%;background:#7ac74f}
.acm-driver-rows{margin-top:10px;font-size:11.5px;line-height:1.5;color:var(--acm-muted)}
.acm-driver-rows>div,.acm-fav-row{background:var(--acm-panel);border-top:1px solid var(--acm-line);
  padding:8px 10px;margin-top:3px}
.acm-driver-rows b{font-weight:400;color:var(--acm-text)}
.acm-tabs{display:flex;gap:4px;margin:11px 0 5px}
.acm-tab{width:50px;height:30px;display:grid;place-items:center;background:var(--acm-panel);
  border-top:1px solid var(--acm-line);color:var(--acm-muted)}
.acm-tab.is-on{background:var(--acm-row-hi);color:#fff}

.acm-menu{display:flex;flex-direction:column;gap:3px;overflow-y:auto;
  scrollbar-width:thin;scrollbar-color:var(--acm-red) transparent;padding-right:2px}
.acm-menu::-webkit-scrollbar{width:6px}
.acm-menu::-webkit-scrollbar-thumb{background:var(--acm-red)}
.acm-menu::-webkit-scrollbar-track{background:transparent}
.acm-item{display:flex;align-items:center;gap:12px;width:100%;text-align:left;cursor:pointer;
  min-height:44px;padding:6px 12px;background:var(--acm-panel);border:0;
  border-top:1px solid var(--acm-line);border-left:4px solid transparent;
  color:var(--acm-text);font:inherit;
  transition:background .15s cubic-bezier(.22,.9,.28,1),border-color .15s ease,transform .12s cubic-bezier(.22,.9,.28,1),filter .15s ease}
.acm-item:hover{background:var(--acm-row);filter:brightness(1.12);transform:translateX(2px)}
.acm-item:focus-visible{outline:2px solid #fff;outline-offset:-2px;box-shadow:inset 0 0 0 4px var(--acm-red)}
.acm-item .acm-icon{color:var(--acm-muted);transition:color .15s ease}
.acm-item-main{flex:1;min-width:0}
.acm-item-label{display:block;font-size:14px;font-weight:400;line-height:1.2;color:#fff;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-item-sub{display:block;margin-top:1px;font-size:11.5px;color:var(--acm-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-item.is-selected{background:var(--acm-row-hi);border-left-color:var(--acm-red-bright)}
.acm-item.is-selected .acm-icon{color:#fff}
.acm-item.is-selected .acm-item-sub{color:#C8CED1}
.acm-keys-hint{margin:12px 2px 0;font-size:11px;color:var(--acm-muted)}
.acm-keys-hint kbd{font:inherit;color:var(--acm-text);border:1px solid rgba(255,255,255,.28);
  padding:0 5px}

/* ---- right column: Favorites + channel media ---- */
/* right x397 w419 (979-1398@1920): Favorites y140, Channel y462 */
.acm-right{position:absolute;left:397px;top:104px;width:419px;height:560px;
  animation:acm-fade .18s ease-out both}
.acm-panel{padding:0}
.acm-panel-title{margin:0 0 8px;font-size:17px;font-weight:400;color:#fff}
.acm-panel p{margin:0;font-size:12px;line-height:1.55;color:var(--acm-muted)}
.acm-panel p b{font-weight:400;color:var(--acm-text)}
.acm-media{position:absolute;left:0;right:0;top:322px} /* heading 426, thumb 450-609, caption 609-664 stage */
.acm-media-frame{position:relative;width:419px;height:159px;overflow:hidden;
  border-right:8px solid var(--acm-red);
  background:
    linear-gradient(180deg,rgba(23,34,36,.05) 40%,rgba(4,7,8,.78) 100%),
    radial-gradient(90% 130% at 72% 18%,#5a6d6e 0%,#2c3a3c 42%,#141d1f 78%),
    linear-gradient(115deg,#243335,#10181a)}
.acm-media-road{position:absolute;left:-10%;right:-10%;bottom:-34%;height:72%;
  background:linear-gradient(180deg,#3a4043,#191f21);
  transform:perspective(320px) rotateX(58deg)}
.acm-media-road::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:5px;margin-left:-2px;
  background:repeating-linear-gradient(180deg,rgba(255,255,255,.85) 0 26px,transparent 26px 52px)}
.acm-media-caption{height:55px;background:var(--acm-panel);border-top:1px solid var(--acm-line);
  padding:9px 12px;font-size:11px;line-height:1.45;color:var(--acm-muted);
  overflow:hidden;transition:opacity .2s ease}
.acm-media-caption.is-fading{opacity:0}
.acm-media-caption b{font-weight:400;color:#fff}

/* ---- footer bar (T9-A2): console-style band rgba(8,10,14,.75),
   version bottom-left (deep S4); hidden on the start screen ---- */
.acm-footer{position:absolute;left:0;right:0;bottom:0;height:44px;z-index:4;
  display:flex;align-items:center;gap:18px;padding:0 18px;
  background:rgba(8,10,14,.75);border-top:1px solid var(--acm-line);
  font-size:11px;color:var(--acm-muted)}
.acm-profile-chip{display:flex;align-items:center;gap:8px;flex:none;cursor:pointer;
  background:var(--acm-panel);border:0;border-left:4px solid var(--acm-red);
  padding:6px 12px 6px 9px;font:inherit;color:#fff}
.acm-profile-chip:hover{background:var(--acm-row-hi)}
.acm-profile-chip:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.acm-profile-chip .acm-icon{color:var(--acm-muted)}
.acm-chip-name{font-size:12.5px;font-weight:400;white-space:nowrap}
.acm-chip-version,.acm-chip-roster{color:var(--acm-muted);white-space:nowrap}
.acm-chip-version::before,.acm-chip-roster::before{content:"·";margin-right:8px;color:var(--acm-red-bright)}
.acm-chip-roster{color:#C8CED1;font-variant-numeric:tabular-nums}
.acm-tip{display:flex;align-items:center;gap:10px;flex:1;min-width:0}
.acm-tip-label{flex:none;font-size:10px;letter-spacing:.22em;text-transform:uppercase;
  color:var(--acm-red-bright)}
.acm-tip-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--acm-text);transition:opacity .2s ease}
.acm-tip-text.is-fading{opacity:0}
.acm-tip-next{flex:none;background:none;border:1px solid rgba(255,255,255,.28);
  width:22px;height:22px;padding:0;font:inherit;font-size:14px;line-height:1;
  color:var(--acm-text);cursor:pointer}
.acm-tip-next:hover{border-color:#fff;color:#fff}
.acm-tip-next:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.acm-footer-right{display:flex;align-items:center;gap:16px;flex:none}
.acm-footer-prompts{white-space:nowrap}
.acm-footer-link{background:none;border:0;padding:0;font:inherit;color:var(--acm-text);
  cursor:pointer;text-decoration:underline;text-underline-offset:3px;
  text-decoration-color:var(--acm-red)}
.acm-footer-link:hover,.acm-footer-link:focus-visible{color:#fff;outline:none}
@media (max-width:960px){.acm-chip-roster{display:none}}
@media (max-width:860px){.acm-footer-prompts{display:none}}
@media (max-width:620px){.acm-tip-label,.acm-chip-version{display:none}}

/* ---- career sheet (T9-A2): series ladder from src/data/career.js ---- */
.acm-sheet.is-wide{width:min(760px,96vw)}
.acm-career-summary{display:flex;justify-content:space-between;gap:16px;
  font-size:12px;color:var(--acm-muted);margin-bottom:8px}
.acm-career-summary b{font-weight:400;color:#fff}
.acm-career-progress{height:6px;background:var(--acm-row);margin:0 0 14px}
.acm-career-progress>div{height:100%;background:var(--acm-red)}
.acm-career-series{margin-top:3px;background:var(--acm-panel);
  border-top:1px solid var(--acm-line)}
.acm-career-head{display:flex;align-items:center;gap:12px;width:100%;text-align:left;
  background:none;border:0;border-left:4px solid transparent;padding:8px 12px;
  font:inherit;color:var(--acm-text);cursor:pointer}
.acm-career-head:hover{background:var(--acm-row)}
.acm-career-head:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.acm-career-series.is-next .acm-career-head{border-left-color:var(--acm-red-bright)}
.acm-career-series.is-locked{opacity:.45}
.acm-career-series.is-locked .acm-career-head{cursor:default}
.acm-career-series.is-locked .acm-career-head:hover{background:none}
.acm-career-code{flex:none;min-width:44px;text-align:center;padding:3px 0;
  background:var(--acm-red);color:#fff;font-size:12px;font-weight:400}
.acm-career-series.is-locked .acm-career-code{background:var(--acm-row-hi)}
.acm-career-main{flex:1;min-width:0}
.acm-career-name{display:block;font-size:14px;font-weight:400;color:#fff;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-career-meta{display:block;margin-top:1px;font-size:11.5px;color:var(--acm-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-career-state{flex:none;font-size:11px;color:var(--acm-muted);white-space:nowrap}
.acm-career-events{padding:2px 12px 10px 68px}
.acm-career-events[hidden]{display:none}
.acm-career-event{display:flex;align-items:center;gap:12px;padding:6px 0;
  border-top:1px solid var(--acm-line);font-size:12.5px}
.acm-career-event-main{flex:1;min-width:0;color:var(--acm-text)}
.acm-career-event-sub{display:block;margin-top:1px;font-size:11px;color:var(--acm-muted)}
.acm-career-medal{flex:none;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.acm-career-medal--gold{color:#E8B33C}.acm-career-medal--silver{color:#C8CED1}
.acm-career-medal--bronze{color:#C47B4A}
.acm-career-drive{flex:none;background:var(--acm-red);border:0;color:#fff;font:inherit;
  font-size:12px;padding:6px 16px;cursor:pointer}
.acm-career-drive:hover,.acm-career-drive:focus-visible{background:var(--acm-red-bright);outline:none}
.acm-career-note{font-size:11.5px;line-height:1.55;color:var(--acm-muted);margin-top:12px}

/* ---- special events sheet (round-3 W4): seeded events + medal targets ---- */
.acm-special-filters{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 10px}
.acm-special-filter{background:var(--acm-panel);border:1px solid var(--acm-line);
  color:var(--acm-muted);font:inherit;font-size:12px;padding:5px 10px;cursor:pointer}
.acm-special-filter:hover{background:var(--acm-row);color:#fff}
.acm-special-filter.is-on{background:var(--acm-red);border-color:var(--acm-red-bright);color:#fff}
.acm-special-filter:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.acm-special-filter b{font-weight:400;margin-left:5px;color:inherit;opacity:.8}
.acm-special-list{display:flex;flex-direction:column;gap:4px}
.acm-special-card{background:var(--acm-panel);border-top:1px solid var(--acm-line);
  border-left:4px solid transparent;padding:9px 12px}
.acm-special-card.is-playable{border-left-color:var(--acm-red-bright)}
.acm-special-head{display:flex;align-items:center;gap:10px}
.acm-special-type{flex:none;font-size:10px;letter-spacing:.08em;text-transform:uppercase;
  padding:2px 7px;background:var(--acm-row);color:#fff}
.acm-special-type--hotlap{background:#2F5C74}
.acm-special-type--race{background:var(--acm-red)}
.acm-special-type--drift{background:#6B4A1E}
.acm-special-type--timeattack{background:#3E5B33}
.acm-special-type--drag{background:#4A3F63}
.acm-special-name{flex:1;min-width:0;font-size:13.5px;font-weight:400;color:#fff;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-special-medal{flex:none;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.acm-special-meta{margin-top:3px;font-size:11.5px;color:var(--acm-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-special-meta b{font-weight:400;color:var(--acm-text)}
.acm-special-meta b.is-missing{color:#D98C5F}
.acm-special-targets{margin-top:5px;font-size:11.5px;color:var(--acm-muted);
  display:flex;flex-wrap:wrap;gap:2px 14px}
.acm-special-target{white-space:nowrap;font-variant-numeric:tabular-nums}
.acm-special-target--bronze{color:#C47B4A}
.acm-special-target--silver{color:#C8CED1}
.acm-special-target--gold{color:#E8B33C}
.acm-special-target.is-missing{color:var(--acm-muted);opacity:.85}
.acm-special-target small{font-size:10px;opacity:.75;margin-left:3px}
.acm-special-sub{margin-top:3px;font-size:11px;color:var(--acm-muted);font-variant-numeric:tabular-nums}
.acm-special-note{margin-top:4px;font-size:11px;line-height:1.45;color:#C8CED1}
.acm-special-foot{display:flex;align-items:center;gap:10px;margin-top:7px}
.acm-special-reason{font-size:11px;color:var(--acm-muted)}
.acm-special-reason.is-blocked{color:#D98C5F}
.acm-special-foot .acm-career-drive:disabled{background:var(--acm-row-hi);color:var(--acm-muted);cursor:not-allowed}
.acm-special-empty{padding:14px 2px;font-size:12.5px;color:var(--acm-muted)}

/* ---- Replay Theatre sheet (round-3 W4, saved list round-4 W6): watch last
   session + saved replays from localStorage with Play/Export/Delete + Import ---- */
.acm-replay-actions{display:flex;align-items:center;gap:14px;margin:2px 0 0}
.acm-replay-watch{flex:none;background:var(--acm-red);border:0;color:#fff;font:inherit;
  font-size:13px;padding:9px 22px;cursor:pointer;transition:background .15s ease}
.acm-replay-watch:hover,.acm-replay-watch:focus-visible{background:var(--acm-red-bright);outline:none}
.acm-replay-watch:disabled{background:var(--acm-row-hi);color:var(--acm-muted);cursor:not-allowed}
.acm-replay-actions .acm-replay-note{flex:1;margin:0;font-size:12px;line-height:1.55;color:var(--acm-muted)}
.acm-replay-heading{margin:18px 0 8px;font-size:15px;font-weight:400;color:#fff;letter-spacing:.03em}
.acm-replay-list{display:flex;flex-direction:column;gap:4px;margin:0 0 10px}
.acm-replay-card{display:flex;align-items:center;gap:12px;background:var(--acm-panel);
  border-top:1px solid var(--acm-line);border-left:4px solid var(--acm-red-bright);
  padding:8px 10px 8px 12px}
.acm-replay-thumb{flex:none;width:42px;height:42px;display:grid;place-items:center;
  background:var(--acm-row);color:#fff}
.acm-replay-info{flex:1;min-width:0}
.acm-replay-title{display:block;font-size:13.5px;color:#fff;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
.acm-replay-meta{display:block;margin-top:2px;font-size:11.5px;color:var(--acm-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acm-replay-btns{flex:none;display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end}
.acm-replay-btn{background:var(--acm-row);border:0;color:var(--acm-text);font:inherit;
  font-size:11.5px;padding:6px 11px;cursor:pointer;transition:background .15s ease}
.acm-replay-btn:hover,.acm-replay-btn:focus-visible{background:var(--acm-row-hi);color:#fff;outline:none}
.acm-replay-btn:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.acm-replay-btn.is-primary{background:var(--acm-red);color:#fff}
.acm-replay-btn.is-primary:hover,.acm-replay-btn.is-primary:focus-visible{background:var(--acm-red-bright)}
.acm-replay-btn.is-danger:hover,.acm-replay-btn.is-danger:focus-visible{background:#7a1a1a;color:#fff}
.acm-sheet .acm-replay-empty{margin:0;padding:14px 14px;background:var(--acm-panel);
  border-top:1px solid var(--acm-line);font-size:12.5px;line-height:1.6;color:var(--acm-muted)}
.acm-replay-import-row{display:flex;align-items:center;gap:10px;margin:4px 0 2px}
.acm-replay-file{display:none}
.acm-sheet .acm-replay-feedback{margin:4px 0 0;min-height:17px;font-size:12px;line-height:1.5;color:var(--acm-muted)}
.acm-sheet .acm-replay-feedback.is-error{color:#E08A5B}
@media (max-width:560px){
  .acm-replay-card{flex-wrap:wrap}
  .acm-replay-btns{width:100%;justify-content:flex-start}
}

/* ---- overlay sheet (how to play / credits) ---- */
.acm-overlay{position:absolute;inset:0;display:grid;place-items:center;padding:20px;
  background:rgba(6,10,11,.72);opacity:0;transition:opacity .2s ease;z-index:5}
.acm-overlay.is-open{opacity:1}
.acm-overlay[hidden]{display:none}
.acm-sheet{width:min(560px,94vw);max-height:min(84vh,760px);overflow:auto;
  background:#23282B;border-top:2px solid var(--acm-red);padding:24px 28px 22px;
  scrollbar-width:thin;scrollbar-color:var(--acm-red) transparent}
.acm-sheet-kicker{font-size:10px;letter-spacing:.32em;text-transform:uppercase;color:var(--acm-muted)}
.acm-sheet-title{margin:5px 0 14px;font-size:30px;font-weight:300;color:#fff}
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


/* ---- start screen: AC 2x2 tiles (deep 3.2) ---- */
.acm-start{position:absolute;left:50%;top:calc(356px * var(--acm-scale));z-index:3;
  transform:translateX(-50%) scale(var(--acm-scale));transform-origin:top center;
  display:grid;grid-template-columns:316px 316px;gap:6px;animation:acm-fade .18s ease-out both}
.acm-start[hidden]{display:none}
.acm-tile{position:relative;width:316px;height:164px;border:0;padding:0;cursor:pointer;
  overflow:hidden;color:#fff;font:inherit;text-align:left;
  transition:filter .16s ease,transform .16s cubic-bezier(.22,.9,.28,1)}
.acm-tile:hover,.acm-tile:focus-visible{filter:brightness(1.16);transform:translateY(-1px);outline:2px solid #fff;outline-offset:-2px}
.acm-tile .acm-icon{position:absolute;right:14px;bottom:10px;opacity:.28}
.acm-tile-label{position:absolute;z-index:1;font-size:13px;font-weight:400;color:#fff;
  text-shadow:0 1px 6px rgba(0,0,0,.8);padding:12px 14px}
.acm-tile[data-pos="tl"] .acm-tile-label{left:0;top:0}
.acm-tile[data-pos="tr"] .acm-tile-label{right:0;top:0}
.acm-tile[data-pos="bl"] .acm-tile-label{left:0;bottom:0}
.acm-tile[data-pos="br"] .acm-tile-label{right:0;bottom:0}
.acm-tile--main{background:linear-gradient(160deg,#3d5157,#172224 62%),#172224}
.acm-tile--career{background:linear-gradient(200deg,#6e1116,#2a0d10 65%),#2a0d10}
.acm-tile--special{background:linear-gradient(20deg,#274046,#10181a 68%),#10181a}
.acm-tile--champ{background:linear-gradient(340deg,#4a3a20,#1c1811 65%),#1c1811}
.acm-tile::after{content:"";position:absolute;left:0;right:0;bottom:0;height:44%;
  background:linear-gradient(180deg,transparent,rgba(4,7,8,.72))}
.acm-start-badge{position:absolute;left:50%;top:50%;width:180px;height:110px;z-index:2;
  transform:translate(-50%,-50%);display:grid;place-items:center;text-align:center;
  background:rgba(18,22,24,.92);border-top:2px solid var(--acm-red);pointer-events:none}
.acm-start-badge b{font-size:30px;font-weight:200;letter-spacing:.04em;color:#fff}
.acm-start-badge b i{font-style:normal;color:var(--acm-red-bright);font-weight:600}
.acm-start-badge span{display:block;margin-top:3px;font-size:8px;letter-spacing:.3em;
  text-transform:uppercase;color:var(--acm-muted)}
.acm-start-badge .acm-start-stats{margin-top:6px;font-size:9px;letter-spacing:.18em;
  color:#d2d7da;font-variant-numeric:tabular-nums}

/* ---- Drive section: mode strip + band + GO (deep 3.4) ---- */
.acm-drive{position:absolute;left:90px;top:94px;width:726px;height:560px;z-index:2;
  animation:acm-fade .18s ease-out both}
.acm-drive[hidden]{display:none}
.acm-drive-band{position:absolute;left:0;right:0;top:46px;height:50px;
  background-image:linear-gradient(90deg,var(--acm-red) 0%,rgba(176,5,11,.72) 58%,rgba(176,5,11,.08) 92%),
  repeating-conic-gradient(#cfcfcf 0% 25%,#14181a 0% 50%);
  background-size:100% 100%,24px 24px;background-repeat:no-repeat,repeat}
.acm-drive-pill{position:absolute;left:0;top:8px;background:var(--acm-red);color:#fff;
  font-size:13px;padding:4px 12px}
.acm-go{position:absolute;right:24px;top:6px;width:74px;height:74px;border-radius:50%;
  border:2px solid #fff;background:var(--acm-red);color:#fff;cursor:pointer;
  font-family:inherit;font-size:17px;font-weight:600;letter-spacing:.06em;transition:background .15s ease,transform .12s ease}
.acm-go:hover,.acm-go:focus-visible{background:var(--acm-red-bright);transform:scale(1.05);outline:none}
.acm-go:disabled{background:#3A4043;color:var(--acm-muted);cursor:not-allowed;transform:none}
.acm-strip{position:absolute;left:0;right:0;top:126px;display:flex;justify-content:space-between}
.acm-strip-btn{width:66px;border:0;background:none;padding:0;cursor:pointer;color:var(--acm-muted);
  display:flex;flex-direction:column;align-items:center;gap:7px;font:inherit}
.acm-strip-btn .acm-strip-dot{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;
  background:var(--acm-panel);border:1px solid var(--acm-line);color:#fff;transition:background .15s ease}
.acm-strip-btn:hover .acm-strip-dot,.acm-strip-btn:focus-visible .acm-strip-dot{background:var(--acm-row-hi)}
.acm-strip-btn:focus-visible{outline:2px solid #fff;outline-offset:2px}
.acm-strip-btn.is-on{color:#fff}
.acm-strip-btn.is-on .acm-strip-dot{background:var(--acm-red);border-color:var(--acm-red-bright)}
.acm-strip-btn.is-off{opacity:.45}
.acm-strip-label{font-size:10.5px;line-height:1.25;text-align:center}
.acm-drive-card{position:absolute;left:0;right:0;top:226px;background:var(--acm-panel);
  border-top:1px solid var(--acm-line);padding:16px 18px}
.acm-drive-card h2{margin:0 0 5px;font-size:17px;font-weight:400;color:#fff}
.acm-drive-card p{margin:0;font-size:12.5px;line-height:1.55;color:var(--acm-muted)}
.acm-drive-meta{margin-top:12px;font-size:11.5px;color:var(--acm-muted)}
.acm-drive-meta b{font-weight:400;color:var(--acm-text)}
.acm-drive-back{position:absolute;left:0;top:368px;background:none;border:0;padding:4px 0;
  font:inherit;font-size:12px;color:var(--acm-muted);cursor:pointer}
.acm-drive-back:hover,.acm-drive-back:focus-visible{color:#fff;outline:none}

@keyframes acm-fade{from{opacity:0;transform:translateX(8px)}to{opacity:1;transform:translateX(0)}}

/* small viewports: whole stage scaled via --acm-scale (JS), no reflow */
@media (prefers-reduced-motion:reduce){
  .acm-root *, .acm-root *::before, .acm-root *::after{
    animation-duration:.001s !important;transition-duration:.001s !important}
}
`;

/* Original channel still: procedural coupe on a circuit at dusk. */
const CHANNEL_ART = `<svg viewBox="0 0 419 159" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
<defs><linearGradient id="acm-sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#33444a"/><stop offset=".55" stop-color="#1d2a2d"/><stop offset="1" stop-color="#10181a"/>
</linearGradient><linearGradient id="acm-body" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#c0161d"/><stop offset=".55" stop-color="#8f0d13"/><stop offset="1" stop-color="#5d070c"/>
</linearGradient></defs>
<rect width="419" height="159" fill="url(#acm-sky)"/>
<path d="M0 84 L60 72 L120 80 L190 66 L270 78 L340 68 L419 80 L419 96 L0 96 Z" fill="#0d1416" opacity=".85"/>
<rect y="96" width="419" height="63" fill="#232a2c"/>
<path d="M0 104 L419 98 L419 106 L0 114 Z" fill="#394144"/>
<path d="M0 148 L419 140 L419 146 L0 156 Z" fill="#14191b"/>
<g fill="#d8d8d8" opacity=".8"><rect x="18" y="146" width="34" height="4" transform="skewX(-24)"/><rect x="120" y="144" width="34" height="4" transform="skewX(-24)"/><rect x="222" y="142" width="34" height="4" transform="skewX(-24)"/><rect x="324" y="140" width="34" height="4" transform="skewX(-24)"/></g>
<ellipse cx="214" cy="134" rx="152" ry="9" fill="#000" opacity=".55"/>
<path d="M66 120 C74 106 98 99 132 95 C160 76 190 67 224 69 C258 71 286 83 305 94 C332 98 350 107 352 117 C353 125 346 130 335 130 L318 130 A21 21 0 0 0 276 130 L170 130 A21 21 0 0 0 128 130 L86 130 C74 130 63 127 66 120 Z" fill="url(#acm-body)"/>
<path d="M146 93 C168 79 192 73 216 74 L214 93 Z M224 74 C248 76 268 84 284 93 L224 93 Z" fill="#0e1518"/>
<path d="M70 114 C120 104 300 102 348 113" stroke="#ff6a5e" stroke-width="2" fill="none" opacity=".65"/>
<rect x="322" y="104" width="24" height="5" fill="#ffe9b0"/><rect x="68" y="108" width="16" height="5" fill="#ff2a20"/>
<circle cx="149" cy="130" r="20" fill="#0a0c0d"/><circle cx="297" cy="130" r="20" fill="#0a0c0d"/>
<circle cx="149" cy="130" r="10" fill="none" stroke="#9aa3a6" stroke-width="3"/><circle cx="297" cy="130" r="10" fill="none" stroke="#9aa3a6" stroke-width="3"/>
</svg>`;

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

/* ---- Saved replays (round-4 W6): shared localStorage helpers ----------- */
const REPLAY_STORAGE_KEY = 'webac.replays.v1';

function readSavedReplays() {
  try {
    const ls = globalThis.localStorage;
    if (!ls || typeof ls.getItem !== 'function') return [];
    const raw = ls.getItem(REPLAY_STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((r) => r && typeof r === 'object'
      && Array.isArray(r.frames) && r.frames.length > 0);
  } catch (_) {
    return [];
  }
}

function writeSavedReplays(list) {
  try {
    const ls = globalThis.localStorage;
    if (!ls || typeof ls.setItem !== 'function') return false;
    ls.setItem(REPLAY_STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch (_) {
    return false;
  }
}

function fmtReplayDuration(sec) {
  const t = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  const tenths = Math.floor(s * 10 + 1e-6) / 10;
  const whole = Math.floor(tenths);
  const frac = Math.round((tenths - whole) * 10);
  return `${m}:${String(whole).padStart(2, '0')}.${frac}`;
}

function fmtReplayDate(value) {
  if (!value) return 'Undated';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 32);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} `
    + `${p(d.getHours())}:${p(d.getMinutes())}`;
}

function replaySummary(r) {
  const m = r.meta && typeof r.meta === 'object' ? r.meta : {};
  const pick = (...vals) => vals.find((v) => v !== undefined && v !== null && v !== '');
  const trackId = pick(r.trackId, m.trackId, r.track);
  const trackName = pick(r.trackName, m.trackName, trackId, 'Unknown track');
  const carName = pick(r.carName, m.carName, r.carId, m.carId, 'Unknown car');
  const dateRaw = pick(r.savedAt, r.recordedAt, r.date, r.createdAt, m.savedAt, m.date);
  let duration = Number(r.duration);
  if (!(duration > 0) && Array.isArray(r.frames) && r.frames.length) {
    const last = r.frames[r.frames.length - 1];
    const lastT = last && Number(last.t);
    if (Number.isFinite(lastT)) duration = lastT;
  }
  if (!(duration > 0)) duration = 0;
  const markers = Array.isArray(r.markers) ? r.markers : [];
  const lapMarkers = markers.filter((mk) => typeof mk === 'number'
    || (mk && typeof mk === 'object' && (mk.type === undefined || mk.type === 'lap')));
  return {
    trackId: trackId || 'replay',
    trackName: String(trackName),
    carName: String(carName),
    dateText: fmtReplayDate(dateRaw),
    durationText: fmtReplayDuration(duration),
    lapCount: lapMarkers.length,
    markerCount: markers.length,
    frameCount: r.frames.length,
  };
}

function downloadReplayJson(replay, trackId) {
  const text = JSON.stringify(replay, null, 2);
  const blob = new Blob([text], { type: 'application/json' });
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Blob URLs unavailable');
  }
  const href = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const base = String(trackId || 'replay').replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'replay';
  const a = document.createElement('a');
  a.href = href;
  a.download = `webac-replay-${base}-${stamp}.json`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(href); } catch (_) { /* ignore */ } }, 1000);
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

  /* Red rail: 5 measured cells (home/drive/career/replay/options).
     Mode items all live under Drive; home cell returns to Drive. */
  const RAIL = [
    { icon: 'home', label: 'Home', item: 0 },
    { icon: 'wheel', label: 'Drive', item: 0 },
    { icon: 'trophy', label: 'Career', item: 5 },
    { icon: 'replay', label: 'Replays', item: -1 },
    { icon: 'gear', label: 'Options', item: 6 },
  ];
  const SECTION_OF = [1, 1, 1, 1, 1, 2, 4, -1]; // menu index -> rail cell (-1 = none)
  const rail = el('nav', 'acm-rail');
  rail.setAttribute('aria-label', 'Sections');
  const railBtns = RAIL.map((cell) => {
    const btn = el('button', 'acm-rail-btn');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.title = cell.label;
    btn.setAttribute('aria-label', cell.label);
    if (cell.item === -1) btn.setAttribute('aria-haspopup', 'dialog');
    btn.appendChild(icon(cell.icon, 34));
    rail.appendChild(btn);
    return btn;
  });
  layout.appendChild(rail);

  /* Centre: driver card, icon tabs, mode rows. */
  const centre = el('div', 'acm-centre');
  const driver = el('div', 'acm-driver');
  driver.setAttribute('aria-label', 'Driver profile and current settings');
  const avatar = el('div', 'acm-avatar');
  avatar.appendChild(icon('person', 34));
  const driverMeta = el('div');
  const status = el('div', 'acm-driver-status');
  status.append(el('span', null, 'Ready to drive'));
  driverMeta.append(el('div', 'acm-driver-name', 'Driver'), status);
  const driverRows = el('div', 'acm-driver-rows');
  driver.append(avatar, driverMeta);
  centre.appendChild(driver);

  const tabs = el('div', 'acm-tabs');
  tabs.setAttribute('aria-hidden', 'true');
  ['wheel', 'trophy', 'replay'].forEach((name, i) => {
    const tab = el('div', `acm-tab${i === 0 ? ' is-on' : ''}`);
    tab.appendChild(icon(name, 17));
    tabs.appendChild(tab);
  });
  centre.appendChild(tabs);

  const nav = el('nav', 'acm-menu');
  nav.setAttribute('aria-label', 'Main menu');
  const buttons = [];
  MENU_ITEMS.forEach((item) => {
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

  layout.appendChild(centre);

  /* Right: Favorites + channel thumb 419x159 (8px red right edge). */
  const right = el('div', 'acm-right');
  const fav = el('section', 'acm-panel');
  const favBody = el('p', 'acm-fav-row');
  fav.append(el('h2', 'acm-panel-title', 'Favorites'), favBody, driverRows);
  const media = el('div', 'acm-media');
  const frame = el('div', 'acm-media-frame');
  frame.setAttribute('aria-hidden', 'true');
  frame.innerHTML = CHANNEL_ART;
  const caption = el('div', 'acm-media-caption');
  const captionText = el('span', null, TIPS[0]);
  caption.appendChild(captionText);
  media.append(el('h2', 'acm-panel-title', 'WEB-AC Channel'), frame, caption);
  right.append(fav, media);
  layout.appendChild(right);
  root.appendChild(layout);

  /* Start screen (AC 2x2): Main Menu -> home; others open Drive strip
     preselected (their dedicated sections do not exist yet). */
  const start = el('div', 'acm-start');
  start.setAttribute('role', 'region');
  start.setAttribute('aria-label', 'Start');
  const rosterStats = `${CARS.length} cars \u00b7 ${TRACKS.length} circuits`;
  const TILES = [
    { id: 'main', pos: 'tl', label: 'Main Menu', icon: 'home' },
    { id: 'career', pos: 'tr', label: 'Career', icon: 'trophy', career: true },
    { id: 'special', pos: 'bl', label: 'Special Events', icon: 'star', drive: 'special-events' },
    { id: 'champ', pos: 'br', label: 'Custom Championships', icon: 'flag', drive: 'championship' },
  ];
  const tileBtns = TILES.map((t) => {
    const b = el('button', `acm-tile acm-tile--${t.id}`);
    b.type = 'button'; b.dataset.pos = t.pos; b.dataset.tile = t.id;
    b.setAttribute('aria-label', t.label);
    b.append(icon(t.icon, 72), el('span', 'acm-tile-label', t.label));
    start.appendChild(b); return b;
  });
  const badge = el('div', 'acm-start-badge');
  badge.setAttribute('aria-hidden', 'true');
  const badgeName = el('b'); badgeName.append(document.createTextNode('WEB'),
    el('i', null, '-'), document.createTextNode('AC'));
  const badgeInner = el('div');
  badgeInner.append(badgeName, el('span', null, 'Racing Simulator'),
    el('span', 'acm-start-stats', rosterStats));
  badge.appendChild(badgeInner); start.appendChild(badge);
  root.appendChild(start);

  /* Drive section: strip of 10 mode circles + GO. */
  const drive = el('section', 'acm-drive');
  drive.hidden = true; drive.setAttribute('aria-label', 'Drive');
  const drivePill = el('div', 'acm-drive-pill', DRIVE_MODES[5].label);
  const goBtn = el('button', 'acm-go', 'GO'); goBtn.type = 'button';
  const strip = el('div', 'acm-strip');
  strip.setAttribute('role', 'radiogroup'); strip.setAttribute('aria-label', 'Session type');
  const stripBtns = DRIVE_MODES.map((m) => {
    const b = el('button', `acm-strip-btn${m.mode ? '' : ' is-off'}`);
    b.type = 'button'; b.dataset.driveMode = m.id;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
    b.setAttribute('aria-label', m.mode ? m.label : `${m.label} \u2014 unavailable`);
    if (!m.mode) b.setAttribute('aria-disabled', 'true');
    const dot = el('span', 'acm-strip-dot'); dot.appendChild(icon(m.icon, 20));
    b.append(dot, el('span', 'acm-strip-label', m.mode ? m.label : `${m.label}\n(unavailable)`));
    strip.appendChild(b); return b;
  });
  const driveCard = el('div', 'acm-drive-card');
  const driveTitle = el('h2', null, DRIVE_MODES[5].label);
  const driveNote = el('p', null, DRIVE_MODES[5].note);
  const driveMeta = el('div', 'acm-drive-meta');
  driveCard.append(driveTitle, driveNote, driveMeta);
  const driveBack = el('button', 'acm-drive-back', '\u2039 Back'); driveBack.type = 'button';
  drive.append(el('div', 'acm-drive-band'), drivePill, goBtn, strip, driveCard, driveBack);
  layout.appendChild(drive);

  function refreshPlayerCard() {
    const sum = settingsSummary(game);
    driverRows.replaceChildren();
    const line = (k, v) => {
      const d = el('div');
      d.append(document.createTextNode(`${k} `), el('b', null, v));
      return d;
    };
    driverRows.append(line('Garage', rosterStats), line('Assists', sum.assists), line('Camera', sum.camera));
    favBody.replaceChildren();
    if (sum.last) {
      favBody.append(document.createTextNode('Last session  '), el('b', null, sum.last));
    } else {
      favBody.textContent = 'No favorites have been recorded yet.';
    }
  }
  function refreshDriveMeta() {
    const sum = settingsSummary(game);
    driveMeta.replaceChildren();
    const bits = ['Garage ', rosterStats, '  \u00b7  Assists ', sum.assists, '  \u00b7  Camera ', sum.camera];
    if (sum.last) bits.push(`  \u00b7  Last session `, sum.last);
    bits.forEach((t, i) => driveMeta.append(i % 2 ? el('b', null, t) : document.createTextNode(t)));
  }
  refreshPlayerCard(); refreshDriveMeta();

  /* Footer bar: profile/version chip (opens Options), tip of the day
     (rotates, mirrored in the channel caption), key prompts + Credits. */
  const version = (game && (game.version || game.buildVersion)) || 'v1.0';
  const profileName = (game && ((game.profile && game.profile.name)
    || (game.settings && (game.settings.driverName || game.settings.playerName
      || game.settings.profileName)))) || 'Driver';
  const initialTip = tipOfDayIndex();
  captionText.textContent = TIPS[initialTip];
  const footer = el('footer', 'acm-footer');
  footer.setAttribute('aria-label', 'Menu status and tips');
  const profileChip = el('button', 'acm-profile-chip');
  profileChip.type = 'button';
  profileChip.setAttribute('aria-label',
    `Profile: ${profileName}, WEB-AC ${version}, ${CARS.length} cars and ${TRACKS.length} circuits. Open options`);
  profileChip.append(icon('person', 16), el('span', 'acm-chip-name', profileName),
    el('span', 'acm-chip-version', `WEB-AC ${version}`),
    el('span', 'acm-chip-roster', rosterStats));
  const tipBox = el('div', 'acm-tip');
  const tipText = el('span', 'acm-tip-text', TIPS[initialTip]);
  const nextTipBtn = el('button', 'acm-tip-next', '\u203a');
  nextTipBtn.type = 'button';
  nextTipBtn.setAttribute('aria-label', 'Next tip');
  tipBox.append(el('span', 'acm-tip-label', 'Tip of the day'), tipText, nextTipBtn);
  const creditsBtn = el('button', 'acm-footer-link', 'Credits');
  creditsBtn.type = 'button';
  const footRight = el('div', 'acm-footer-right');
  footRight.append(el('span', 'acm-footer-prompts', '\u2191\u2193 Navigate  ·  Enter Select'),
    creditsBtn);
  footer.append(profileChip, tipBox, footRight);
  footer.style.visibility = 'hidden';
  root.appendChild(footer);

  /* Overlay sheet (How to Play / Credits). */
  const overlay = el('div', 'acm-overlay');
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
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
  let homeIdle = true; // AC home: no popped rail cell, no left title until interaction
  let overlayOpen = false;
  let startOpen = true;
  let driveOpen = false;
  let driveIndex = 5; // Quick Race default
  layout.style.visibility = 'hidden';
  let lastFocused = null;
  let tipIndex = initialTip;
  let careerToken = 0; // cancels a pending career-data render on close/reopen
  let specialToken = 0; // cancels a pending special-events render on close/reopen
  let tipTimer = null;
  let tipFadeTimer = null;
  let destroyed = false;
  const cleanups = [];
  const listen = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  };

  /* One-time wiring (round-3 fix): start tiles, Drive strip, GO and Back are
     registered ONCE per mount here. They previously lived inside
     setSelected(), which runs on every arrow / hover / selection change, so
     every navigation stacked another copy of every listener (duplicate
     ui:click emits and duplicate activate()/openDrive() calls per click).
     All referenced functions are hoisted declarations, so registering before
     their definitions is safe; cleanups still remove each listener on
     unmount. */
  tileBtns.forEach((btn, i) => listen(btn, 'click', () => {
    emit(game, 'ui:click', { item: `start:${TILES[i].id}` });
    if (TILES[i].career) { enterHome(); activate(MENU_ITEMS.findIndex((m) => m.id === 'career')); }
    else if (TILES[i].drive) openDrive(TILES[i].drive); else enterHome();
  }));
  stripBtns.forEach((btn, i) => {
    listen(btn, 'click', () => setDriveMode(i));
    listen(btn, 'mouseenter', () => { if (driveOpen) setDriveMode(i); });
  });
  listen(goBtn, 'click', () => {
    const m = DRIVE_MODES[driveIndex];
    if (!m.mode) return; // Online: honestly unavailable, GO disabled
    emit(game, 'ui:click', { item: `drive:${m.id}`, mode: m.mode });
    // Special Events opens the in-menu sheet (event list + medals), not a
    // race-setup screen; everything else routes to its canonical mode id.
    if (m.sheet === 'special') { openSheet('special'); return; }
    // Defensive: a future engine may handle the AC mode id directly.
    try {
      if (typeof game.openDriveMode === 'function' && game.openDriveMode(m.id) !== false) return;
    } catch (_) { /* fall through to canonical mode */ }
    navigateMode(m.mode);
  });
  listen(driveBack, 'click', closeDrive);

  /* Selection state only — never registers listeners (see note above). */
  function setSelected(index, { focus = false } = {}) {
    selected = ((index % buttons.length) + buttons.length) % buttons.length;
    buttons.forEach((btn, i) => {
      btn.classList.toggle('is-selected', i === selected);
      if (i === selected) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
    const cell = SECTION_OF[selected];
    railBtns.forEach((btn, i) => {
      const active = !homeIdle && i === cell;
      btn.classList.toggle('is-selected', active);
      if (active) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
    section.style.visibility = homeIdle ? 'hidden' : '';
    sectionTitle.textContent = cell >= 0 ? RAIL[cell].label : MENU_ITEMS[selected].label;
    sectionSub.textContent = MENU_ITEMS[selected].sub;
    section.style.top = `${61 + (cell >= 0 ? cell : 3) * 75}px`; // side top44; cell row +14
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

  /* ---- Career (T9-A2): real series data if src/data/career.js is
     present, else an honest preview ladder built from garage/circuit
     data. Never routes Career to a quali/race-weekend alias. ---- */
  function openCareer() {
    emit(game, 'ui:click', { item: 'career' });
    try {
      if (typeof game.openCareer === 'function' && game.openCareer() !== false) return;
    } catch (_) { /* fall through to the in-menu career sheet */ }
    openSheet('career');
  }

  function careerProgress() {
    try {
      const p = JSON.parse(localStorage.getItem('webac.career.v1'));
      return p && typeof p === 'object' ? p : {};
    } catch (_) { return {}; }
  }

  function careerGoalText(s) {
    if (s.kind === 'championship') return `${s.pointsGoal} pts goal`;
    const q = s.medalQuota || {};
    const bits = [['gold', q.gold], ['silver', q.silver], ['bronze', q.bronze]]
      .filter(([, n]) => n > 0).map(([m, n]) => `${n} ${m}`);
    return bits.length ? `${bits.join(' + ')} goal` : 'Medal quota';
  }

  function launchCareerEvent(series, event, noteEl) {
    const type = event.type || event.typeFallback;
    const mode = type === 'time-attack' ? 'timeattack'
      : type === 'drift' ? 'drift'
        : type === 'drag' ? 'drag'
          : type === 'race-weekend' ? 'quali' : 'race';
    emit(game, 'ui:click', { item: `career:${event.id}`, mode });
    try {
      if (typeof game.openCareerEvent === 'function') {
        return game.openCareerEvent({ series, event, mode });
      }
      if (typeof game.startRace === 'function') {
        return game.startRace({
          mode, carId: event.carId, trackId: event.trackId,
          careerSeriesCode: series.code, careerEventId: event.id,
        });
      }
    } catch (err) {
      console.error('[web-ac menu] career event launch failed', event.id, err);
    }
    emit(game, 'ui:screen', { screen: 'career-event', series: series.code, event: event.id });
    if (noteEl) noteEl.textContent = 'Event launching is not wired up in this build yet.';
    return undefined;
  }

  async function renderCareerFallback(token) {
    let cars = []; let tracks = []; let classes = {};
    try {
      const [c, t] = await Promise.all([
        import('../data/cars.js'), import('../data/tracks.js'),
      ]);
      cars = c.CARS || []; classes = c.CAR_CLASSES || {}; tracks = t.TRACKS || [];
    } catch (_) { /* data modules unavailable: say so below */ }
    if (destroyed || token !== careerToken || !overlayOpen) return;
    sheetBody.replaceChildren(el('p', null,
      'Career series data is not installed in this build, so there is no '
      + 'ladder to progress yet. This preview is built from the garage and '
      + 'circuit lists only — no medals, points or unlocks are recorded.'));
    for (const cls of Object.values(classes)) {
      const inClass = cars.filter((car) => car.class === cls.id);
      if (!inClass.length) continue;
      const row = el('div', 'acm-career-series');
      const head = el('div', 'acm-career-head');
      const main = el('span', 'acm-career-main');
      main.append(el('span', 'acm-career-name', `${cls.label} series (preview)`),
        el('span', 'acm-career-meta',
          `${inClass.map((car) => `${car.brand} ${car.name}`).join(' · ')} — `
          + `${tracks.length} circuits available`));
      head.append(el('span', 'acm-career-code', cls.id.toUpperCase()), main,
        el('span', 'acm-career-state', 'Preview'));
      row.appendChild(head);
      sheetBody.appendChild(row);
    }
  }

  async function renderCareer(token) {
    sheetBody.replaceChildren(el('p', null, 'Loading career series\u2026'));
    let mod = null;
    try { mod = await import('../data/career.js'); } catch (_) { mod = null; }
    if (destroyed || token !== careerToken || !overlayOpen) return;
    if (!mod || !Array.isArray(mod.CAREER_SERIES) || !mod.CAREER_SERIES.length) {
      return renderCareerFallback(token);
    }
    const progress = careerProgress();
    const done = typeof mod.completedSeriesCodes === 'function'
      ? mod.completedSeriesCodes(progress) : [];
    const summary = typeof mod.careerCompletion === 'function'
      ? mod.careerCompletion(progress) : null;
    const next = typeof mod.nextSeries === 'function' ? mod.nextSeries(progress) : null;
    const medals = summary && summary.totalMedals ? summary.totalMedals : null;
    sheetBody.replaceChildren();
    const sumRow = el('div', 'acm-career-summary');
    const sumLeft = el('span');
    sumLeft.append(el('b', null, summary ? `${summary.percent}% completed` : 'Career'),
      document.createTextNode(summary
        ? `  ·  ${summary.completedCount}/${summary.totalSeries} series` : ''));
    const sumRight = el('span', null, medals
      ? `Medals  ${medals.gold} gold · ${medals.silver} silver · ${medals.bronze} bronze`
      : '');
    sumRow.append(sumLeft, sumRight);
    const bar = el('div', 'acm-career-progress');
    const barFill = el('div');
    barFill.style.width = `${summary ? summary.percent : 0}%`;
    bar.appendChild(barFill);
    sheetBody.append(sumRow, bar);
    if (next) {
      sheetBody.appendChild(el('p', null,
        `Continue: ${next.code} — ${next.name} (${next.eventCount} events, `
        + `${careerGoalText(next)}).`));
    }
    for (const s of mod.CAREER_SERIES) {
      const unlocked = typeof mod.isSeriesUnlocked === 'function'
        ? mod.isSeriesUnlocked(s, done) : true;
      const complete = done.includes(s.code);
      const row = el('div', 'acm-career-series'
        + (unlocked ? '' : ' is-locked') + (next && s.code === next.code ? ' is-next' : ''));
      const head = el('button', 'acm-career-head');
      head.type = 'button';
      head.setAttribute('aria-expanded', 'false');
      if (!unlocked) head.setAttribute('aria-disabled', 'true');
      const main = el('span', 'acm-career-main');
      main.append(el('span', 'acm-career-name', s.name),
        el('span', 'acm-career-meta',
          `${s.tier} · ${s.kind === 'championship' ? 'Championship' : 'Single events'}`
          + ` · ${s.eventCount} events · ${careerGoalText(s)}`));
      const requires = (s.requires && s.requires.length ? s.requires : s.fallbackRequires) || [];
      const state = complete ? 'Complete'
        : unlocked ? (next && s.code === next.code ? 'Continue' : 'Open')
          : `Locked${requires.length ? ` · needs ${requires.join(s.requiresAny ? ' or ' : ' + ')}` : ''}`;
      head.append(el('span', 'acm-career-code', s.code), main,
        el('span', 'acm-career-state', state));
      const eventsBox = el('div', 'acm-career-events');
      eventsBox.hidden = true;
      let built = false;
      head.addEventListener('click', () => {
        if (!unlocked) return;
        if (!built) {
          built = true;
          for (const e of s.events) {
            const evRow = el('div', 'acm-career-event');
            const evMain = el('span', 'acm-career-event-main',
              `${e.index}. ${e.reconTypeLabel || e.type || '--'} — `
              + `${e.reconCarLabel || '--'} @ ${e.reconTrackLabel || '--'}`);
            if (e.carFallback || e.trackFallback) {
              evMain.appendChild(el('span', 'acm-career-event-sub',
                `Playable stand-in: ${e.carId} / ${e.trackId} `
                + '(original content is not in the roster yet)'));
            }
            if (!e.type && e.typeFallback) {
              evMain.appendChild(el('span', 'acm-career-event-sub',
                `Event type unverified — runs as ${e.typeFallback} for now`));
            }
            evRow.appendChild(evMain);
            const medal = progress.medals && progress.medals[e.id];
            if (medal) {
              evRow.appendChild(el('span', `acm-career-medal acm-career-medal--${medal}`, medal));
            }
            const drive = el('button', 'acm-career-drive', 'Drive');
            drive.type = 'button';
            drive.setAttribute('aria-label', `Drive ${s.code} event ${e.index}`);
            const note = el('span', 'acm-career-event-sub');
            drive.addEventListener('click', () => launchCareerEvent(s, e, note));
            evRow.append(drive, note);
            eventsBox.appendChild(evRow);
          }
        }
        eventsBox.hidden = !eventsBox.hidden;
        head.setAttribute('aria-expanded', eventsBox.hidden ? 'false' : 'true');
      });
      row.append(head, eventsBox);
      sheetBody.appendChild(row);
    }
    sheetBody.appendChild(el('p', 'acm-career-note',
      'Race medals are gold/silver/bronze for P1/P2/P3. Time Attack medal '
      + 'targets are not verified yet, so they are not shown as numbers. '
      + 'Laps and opponent counts use session defaults until the career '
      + 'data verifies them.'));
    return undefined;
  }

  /* ---- Replay Theatre gate (round-3 W4) ----------------------------------
     A replay is watchable from the menu only when the engine says so
     (game.hasReplay()) or when recorded frames (>1) and a populated entry
     list are actually present. Used by the rail Replays cell AND the sheet's
     Watch button, which stays disabled with an honest note otherwise. */
  function replayReady() {
    if (typeof game.hasReplay === 'function') {
      try { return !!game.hasReplay(); } catch (_) { return false; }
    }
    return Array.isArray(game.replayFrames) && game.replayFrames.length > 1
      && Array.isArray(game.entries) && game.entries.length > 0;
  }

  /* ---- Replay Theatre sheet (round-4 W6): last-session Watch gated on
     real replay data + saved replays list from localStorage
     'webac.replays.v1' (Play / Export / Delete) + Import .json. ---- */
  function renderReplaysSheet() {
    sheetKicker.textContent = 'WEB-AC';
    sheetTitle.textContent = 'Replay Theatre';
    sheet.setAttribute('aria-label', 'Replay Theatre');
    sheetBody.replaceChildren();

    // Last recorded session (in memory): Watch stays gated on real data.
    const ready = replayReady();
    const canWatch = ready && typeof game.startReplay === 'function';
    const actions = el('div', 'acm-replay-actions');
    const watchBtn = el('button', 'acm-replay-watch', 'Watch last replay');
    watchBtn.type = 'button';
    watchBtn.disabled = !canWatch;
    watchBtn.setAttribute('aria-label', canWatch
      ? 'Watch last replay' : 'Watch last replay \u2014 unavailable');
    const replayNote = el('p', 'acm-replay-note', canWatch
      ? 'Your last session is ready to watch back.'
      : ready
        ? 'A replay buffer exists, but replay playback is not wired up from the menu in this build.'
        : 'No replay is ready yet. Finish a session first \u2014 the Watch button only enables once laps have been recorded.');
    watchBtn.addEventListener('click', () => {
      // Re-check at click time: the replay buffer can change while open.
      if (!replayReady()) {
        watchBtn.disabled = true;
        replayNote.textContent = 'No replay is available to watch any more \u2014 it was cleared when a new session started.';
        return;
      }
      const fail = () => {
        if (destroyed) return;
        watchBtn.disabled = typeof game.startReplay !== 'function';
        replayNote.textContent = 'The replay could not be started from the menu.';
      };
      let result;
      try {
        result = typeof game.startReplay === 'function' ? game.startReplay() : false;
      } catch (err) {
        console.error('[web-ac menu] replay playback failed', err);
        result = false;
      }
      if (result && typeof result.then === 'function') {
        result.then((ok) => {
          if (ok === false) fail();
        }, (err) => {
          console.error('[web-ac menu] replay playback failed', err);
          fail();
        });
      } else if (!result) {
        fail();
      }
    });
    actions.append(watchBtn, replayNote);
    sheetBody.append(el('p', null,
      'Replay Theatre plays back the last recorded session from the menu. '
      + 'The replay buffer is cleared whenever a new session starts, so Watch '
      + 'is only live while a recorded replay is still in memory.'),
      actions);

    // Saved replays list + import controls.
    sheetBody.appendChild(el('h3', 'acm-replay-heading', 'Saved replays'));
    const listBox = el('div', 'acm-replay-list');
    const importRow = el('div', 'acm-replay-import-row');
    const importBtn = el('button', 'acm-replay-btn', 'Import .json');
    importBtn.type = 'button';
    const fileInput = el('input', 'acm-replay-file');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.setAttribute('aria-label', 'Import replay JSON file');
    fileInput.tabIndex = -1;
    const feedback = el('p', 'acm-replay-feedback');
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');

    const setFeedback = (msg, isError) => {
      if (!feedback.parentNode) return; // sheet closed or re-rendered
      feedback.textContent = msg || '';
      feedback.classList.toggle('is-error', !!isError);
    };

    const reportLoad = (result) => {
      if (result === false) {
        setFeedback('That replay could not be loaded \u2014 it may be corrupt or from an unsupported version.', true);
        return;
      }
      if (result && typeof result.then === 'function') {
        result.then((ok) => {
          if (ok === false) {
            setFeedback('That replay could not be loaded \u2014 it may be corrupt or from an unsupported version.', true);
          }
        }, (err) => {
          console.error('[web-ac menu] replay load failed', err);
          setFeedback('That replay could not be loaded \u2014 see the console for details.', true);
        });
      }
    };

    const loadReplay = (replay) => {
      if (typeof game.loadSavedReplay !== 'function') {
        setFeedback('Replay loading is not available in this build.', true);
        return;
      }
      let result;
      try {
        result = game.loadSavedReplay(replay);
      } catch (err) {
        console.error('[web-ac menu] replay load failed', err);
        setFeedback('That replay could not be loaded \u2014 see the console for details.', true);
        return;
      }
      reportLoad(result);
    };

    const handleFile = (file) => {
      if (!file) return;
      const MAX_IMPORT_BYTES = 16 * 1024 * 1024;
      if (Number.isFinite(file.size) && file.size > MAX_IMPORT_BYTES) {
        setFeedback('Could not import: replay file is larger than 16 MB.', true);
        return;
      }
      const parse = (text) => {
        if (destroyed || !overlayOpen || !feedback.parentNode) return;
        let data;
        try {
          data = JSON.parse(String(text));
        } catch (_) {
          setFeedback('Could not import: that file is not valid JSON.', true);
          return;
        }
        if (!data || typeof data !== 'object' || Array.isArray(data)
            || !Array.isArray(data.frames) || data.frames.length === 0) {
          setFeedback('Could not import: that file does not contain replay frames.', true);
          return;
        }
        setFeedback('');
        loadReplay(data);
      };
      if (typeof file.text === 'function') {
        file.text().then(parse, () => setFeedback('Could not read that file.', true));
      } else if (typeof FileReader === 'function') {
        const reader = new FileReader();
        reader.onload = () => parse(reader.result);
        reader.onerror = () => setFeedback('Could not read that file.', true);
        reader.readAsText(file);
      } else {
        setFeedback('Could not read that file in this browser.', true);
      }
    };

    importBtn.addEventListener('click', () => {
      fileInput.value = '';
      if (typeof fileInput.click === 'function') fileInput.click();
    });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      handleFile(file);
    });
    importRow.append(importBtn, fileInput);

    function refreshList() {
      const saved = readSavedReplays();
      listBox.replaceChildren();
      if (!saved.length) {
        listBox.appendChild(el('p', 'acm-replay-empty',
          'No saved replays yet. Finish or pause a session and click Save in Replay, or import a .json replay file.'));
        return;
      }
      saved.forEach((replay) => {
        const info = replaySummary(replay);
        const card = el('div', 'acm-replay-card');
        const thumb = el('div', 'acm-replay-thumb');
        thumb.setAttribute('aria-hidden', 'true');
        thumb.appendChild(icon('replay', 22));
        const main = el('div', 'acm-replay-info');
        main.append(
          el('span', 'acm-replay-title', `${info.trackName} \u00b7 ${info.carName}`),
          el('span', 'acm-replay-meta',
            `${info.dateText} \u00b7 ${info.durationText} \u00b7 `
            + `${info.lapCount} ${info.lapCount === 1 ? 'lap' : 'laps'} \u00b7 `
            + `${info.markerCount} ${info.markerCount === 1 ? 'marker' : 'markers'}`));
        card.title = `${info.frameCount} recorded frames`;
        const btns = el('div', 'acm-replay-btns');
        const playBtn = el('button', 'acm-replay-btn is-primary', 'Play');
        playBtn.type = 'button';
        playBtn.setAttribute('aria-label', `Play saved replay ${info.trackName}`);
        playBtn.addEventListener('click', () => loadReplay(replay));
        const exportBtn = el('button', 'acm-replay-btn', 'Export');
        exportBtn.type = 'button';
        exportBtn.setAttribute('aria-label', `Export saved replay ${info.trackName} as JSON`);
        exportBtn.addEventListener('click', () => {
          try {
            downloadReplayJson(replay, info.trackId);
            setFeedback(`Exported ${info.trackName}.`, false);
          } catch (err) {
            console.error('[web-ac menu] replay export failed', err);
            setFeedback('Could not export that replay.', true);
          }
        });
        const deleteBtn = el('button', 'acm-replay-btn is-danger', 'Delete');
        deleteBtn.type = 'button';
        deleteBtn.setAttribute('aria-label', `Delete saved replay ${info.trackName}`);
        deleteBtn.addEventListener('click', () => {
          const current = readSavedReplays();
          const targetId = typeof replay.id === 'string' && replay.id ? replay.id : null;
          let matched = false;
          let next;
          if (targetId) {
            next = current.filter((r) => {
              if (r && r.id === targetId) { matched = true; return false; }
              return true;
            });
          } else {
            const stamp = replay.savedAt;
            const dur = replay.duration;
            const track = replay.trackId;
            const canMatch = stamp != null && dur != null && track != null;
            next = current.filter((r) => {
              if (matched || !canMatch || !r || (typeof r.id === 'string' && r.id)) return true;
              if (r.savedAt === stamp && r.duration === dur && r.trackId === track) {
                matched = true;
                return false;
              }
              return true;
            });
          }
          if (!matched) {
            refreshList();
            setFeedback('That replay is no longer in the saved list.', true);
            return;
          }
          if (!writeSavedReplays(next)) {
            setFeedback('Could not update saved replays in browser storage.', true);
            return;
          }
          refreshList();
          setFeedback('Replay deleted.', false);
        });
        btns.append(playBtn, exportBtn, deleteBtn);
        card.append(thumb, main, btns);
        listBox.appendChild(card);
      });
    }

    refreshList();
    sheetBody.append(listBox, importRow, feedback);
  }

  /* ---- Special Events (round-3 W4): seeded events from
     src/data/specialEvents.js (dynamic import). Progress is written by
     game.js under localStorage['webac.special.v1'] as
     { medals: { [eventId]: 'bronze'|'silver'|'gold' }, bestScores: { [eventId]: number } }.
     The reader also tolerates the data module's older { events: { id: { medal,
     best } } } shape and its 'web-ac.specialEvents.v1' key, and is fully
     guarded (private mode / corrupt JSON / no localStorage never throws). ---- */
  function specialProgress() {
    const out = { medals: {}, bestScores: {} };
    const goodMedal = (m) => (m === 'bronze' || m === 'silver' || m === 'gold' ? m : null);
    const goodBest = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
    let raw = null;
    try {
      const ls = globalThis.localStorage;
      if (!ls || typeof ls.getItem !== 'function') return out;
      let text = null;
      for (const key of ['webac.special.v1', 'web-ac.specialEvents.v1']) {
        try {
          const t = ls.getItem(key);
          if (t) { text = t; break; }
        } catch (_) { /* try the next key */ }
      }
      if (!text) return out;
      raw = JSON.parse(text);
    } catch (_) { return out; }
    if (!raw || typeof raw !== 'object') return out;
    // Shape A (data-module progress): { events: { [id]: { medal, best, ... } } }
    if (raw.events && typeof raw.events === 'object') {
      for (const [id, entry] of Object.entries(raw.events)) {
        if (!entry || typeof entry !== 'object') continue;
        const m = goodMedal(entry.medal);
        if (m) out.medals[id] = m;
        const b = goodBest(entry.best ?? entry.bestScore);
        if (b != null) out.bestScores[id] = b;
      }
    }
    // Shape B (game.js writer, canonical): { medals: { [id]: medal }, bestScores: { [id]: number } }
    if (raw.medals && typeof raw.medals === 'object') {
      for (const [id, m] of Object.entries(raw.medals)) {
        const gm = goodMedal(m);
        if (gm) out.medals[id] = gm;
      }
    }
    if (raw.bestScores && typeof raw.bestScores === 'object') {
      for (const [id, v] of Object.entries(raw.bestScores)) {
        const b = goodBest(v);
        if (b != null) out.bestScores[id] = b;
      }
    }
    return out;
  }

  /* Launch a special event: game.startRace wrapper config consumed by
     game._normalizeConfig (mode 'special' -> sessionKind 'special', event
     type resolves the real session mode, targets = event.medals, and
     _saveEventProgress writes back to 'webac.special.v1'). Only events with
     an exact carId AND trackId may be launched — no silent stand-ins. */
  function launchSpecialEvent(ev, noteEl) {
    if (!ev || !ev.id || !ev.carId || !ev.trackId) return undefined;
    emit(game, 'ui:click', { item: `special:${ev.id}`, mode: 'special', event: ev.id });
    const fail = (msg) => {
      if (!noteEl) return;
      noteEl.textContent = msg;
      noteEl.classList.add('is-blocked');
    };
    try {
      if (typeof game.startRace !== 'function') {
        emit(game, 'ui:screen', { screen: 'special-event', event: ev.id });
        fail('Event launching is not wired up in this build yet.');
        return undefined;
      }
      const result = game.startRace({
        mode: 'special',
        special: ev,
        event: ev,
        specialEventId: ev.id,
        carId: ev.carId,
        trackId: ev.trackId,
      });
      if (result && typeof result.then === 'function') {
        result.then((ok) => {
          if (ok === false) fail('The session could not be started — see the console for details.');
        }, (err) => {
          console.error('[web-ac menu] special event launch failed', ev.id, err);
          fail('The session could not be started — see the console for details.');
        });
      } else if (result === false) {
        fail('The session could not be started — see the console for details.');
      }
      return result;
    } catch (err) {
      console.error('[web-ac menu] special event launch failed', ev.id, err);
      fail('The session could not be started — see the console for details.');
      return undefined;
    }
  }

  async function renderSpecialEvents(token) {
    sheetBody.replaceChildren(el('p', null, 'Loading special events\u2026'));
    let mod = null;
    try { mod = await import('../data/specialEvents.js'); } catch (_) { mod = null; }
    if (destroyed || token !== specialToken || !overlayOpen) return;
    const events = mod && Array.isArray(mod.SPECIAL_EVENTS) ? mod.SPECIAL_EVENTS : null;
    if (!events || !events.length) {
      sheetBody.replaceChildren(el('p', null,
        'Special Events data is not installed in this build, so there is no event list to show yet.'));
      return;
    }
    const progress = specialProgress();
    const typeIds = Array.isArray(mod.SPECIAL_EVENT_TYPES) && mod.SPECIAL_EVENT_TYPES.length
      ? mod.SPECIAL_EVENT_TYPES : [...new Set(events.map((e) => e.type))];
    const typeLabels = mod.SPECIAL_EVENT_TYPE_LABELS || {};
    const typeLabel = (t) => typeLabels[t] || titleCase(t);
    const fmtTarget = (ev, medal) => {
      if (typeof mod.formatMedalTarget === 'function') {
        try { return mod.formatMedalTarget(ev, medal); } catch (_) { /* fallback below */ }
      }
      const v = ev.medals ? ev.medals[medal] : null;
      return `${medal[0].toUpperCase()}${medal.slice(1)} ${v == null ? '\u2014' : v}`;
    };
    const fmtResult = (ev, v) => {
      if (v == null) return null;
      if (typeof mod.formatResult === 'function') {
        try { return mod.formatResult(ev, v); } catch (_) { /* fallback below */ }
      }
      return String(v);
    };
    const fmtLap = (ms) => (typeof mod.formatLapMs === 'function'
      ? mod.formatLapMs(ms) : `${Math.round(ms / 1000)} s`);
    const hasRefs = (ev) => !!ev.carId && !!ev.trackId && !ev.carMissing && !ev.trackMissing;
    let typeFilter = 'all';
    let refsOnly = false;

    sheetBody.replaceChildren();
    // Summary: seeded count / exact car+track count + medal tally from storage.
    const medals = { gold: 0, silver: 0, bronze: 0 };
    for (const ev of events) {
      const m = progress.medals[ev.id];
      if (m && m in medals) medals[m] += 1;
    }
    const withRefs = events.filter(hasRefs).length;
    const medalled = medals.gold + medals.silver + medals.bronze;
    const sumRow = el('div', 'acm-career-summary');
    const sumLeft = el('span');
    sumLeft.append(el('b', null, `${events.length} seeded events`),
      document.createTextNode(`  \u00b7  ${withRefs} with exact car & track in the roster`));
    const sumRight = el('span', null,
      `Medals  ${medals.gold} gold \u00b7 ${medals.silver} silver \u00b7 ${medals.bronze} bronze`);
    sumRow.append(sumLeft, sumRight);
    const bar = el('div', 'acm-career-progress');
    const barFill = el('div');
    barFill.style.width = `${events.length ? Math.round((medalled / events.length) * 100) : 0}%`;
    bar.appendChild(barFill);

    // Filter chips: event type counts + a "car & track in roster" toggle.
    const filterRow = el('div', 'acm-special-filters');
    filterRow.setAttribute('role', 'group');
    filterRow.setAttribute('aria-label', 'Filter special events');
    const listBox = el('div', 'acm-special-list');
    const filterBtns = [];
    const countFor = (id) => (id === 'all' ? events.length : events.filter((e) => e.type === id).length);
    const chips = [['all', 'All'], ...typeIds.map((t) => [t, typeLabel(t)])]
      .filter(([id]) => countFor(id) > 0);
    chips.push(['refs', 'Car + track in roster']);
    for (const [id, label] of chips) {
      const b = el('button', 'acm-special-filter');
      b.type = 'button';
      if (id === 'refs') {
        b.dataset.specialToggle = 'refs';
        b.append(document.createTextNode(label), el('b', null, String(withRefs)));
        b.addEventListener('click', () => { refsOnly = !refsOnly; syncFilters(); renderList(); });
      } else {
        b.dataset.specialType = id;
        b.append(document.createTextNode(label), el('b', null, String(countFor(id))));
        b.addEventListener('click', () => { typeFilter = id; syncFilters(); renderList(); });
      }
      filterRow.appendChild(b);
      filterBtns.push(b);
    }
    function syncFilters() {
      for (const b of filterBtns) {
        const on = b.dataset.specialToggle === 'refs'
          ? refsOnly : b.dataset.specialType === typeFilter;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      }
    }

    function specialCard(ev) {
      const carOk = !!ev.carId && !ev.carMissing;
      const trackOk = !!ev.trackId && !ev.trackMissing;
      const canRun = carOk && trackOk;
      const card = el('div', 'acm-special-card' + (canRun ? ' is-playable' : ''));
      card.dataset.eventId = ev.id;
      const head = el('div', 'acm-special-head');
      const type = ev.type || 'event';
      head.append(
        el('span', `acm-special-type acm-special-type--${type}`, typeLabel(type)),
        el('span', 'acm-special-name', ev.name || ev.id));
      const held = progress.medals[ev.id];
      if (held) head.appendChild(el('span', `acm-special-medal acm-career-medal--${held}`, held));
      card.appendChild(head);

      // Car / track labels exactly as seeded; missing roster refs are flagged
      // inline (never substituted with a different car or circuit).
      const meta = el('div', 'acm-special-meta');
      meta.append(
        el('b', carOk ? null : 'is-missing',
          `${ev.carLabel || '\u2014'}${carOk ? '' : ' (car not in roster)'}`),
        document.createTextNode(' @ '),
        el('b', trackOk ? null : 'is-missing',
          `${ev.trackLabel || '\u2014'}${trackOk ? '' : ' (track not in roster)'}`));
      if (ev.engineMode) meta.append(document.createTextNode(`  \u00b7  engine mode ${ev.engineMode}`));
      card.appendChild(meta);

      // Bronze / Silver / Gold targets from the seeded event — never invented:
      // formatMedalTarget() prints '—' where the source target is unpublished,
      // '25,000 pts' for Drift gold, 'P3/P2/P1' (inferred) for Race.
      const targets = el('div', 'acm-special-targets');
      const src = ev.medals && ev.medals.source;
      for (const medal of ['bronze', 'silver', 'gold']) {
        const raw = ev.medals ? ev.medals[medal] : null;
        const span = el('span', `acm-special-target acm-special-target--${medal}`
          + (raw == null ? ' is-missing' : ''), fmtTarget(ev, medal));
        if (raw == null) span.title = 'Target unpublished in the source data';
        else if (src === 'inferred') span.title = 'Inferred target (not officially verified for special events)';
        else if (src === 'exact-gold-only') span.title = 'Exact target from the source data';
        if (raw != null && src === 'inferred' && medal === 'gold') {
          span.appendChild(el('small', null, 'inferred'));
        }
        targets.appendChild(span);
      }
      card.appendChild(targets);

      // Persisted result lines (best score / medal from webac.special.v1).
      const subBits = [];
      if (ev.achievedGoldMs) {
        subBits.push(`Gold lap seen: ${fmtLap(ev.achievedGoldMs)} (guide bound, not the target)`);
      }
      const best = progress.bestScores[ev.id];
      if (best != null) subBits.push(`Best: ${fmtResult(ev, best) || best}`);
      if (subBits.length) card.appendChild(el('div', 'acm-special-sub', subBits.join('  \u00b7  ')));
      if (ev.note) card.appendChild(el('div', 'acm-special-note', ev.note));

      const foot = el('div', 'acm-special-foot');
      const drive = el('button', 'acm-career-drive', 'Drive');
      drive.type = 'button';
      drive.disabled = !canRun;
      const why = !carOk && !trackOk ? 'Car and track are not in the WEB-AC roster yet'
        : !carOk ? 'Car is not in the WEB-AC roster yet'
          : !trackOk ? 'Track is not in the WEB-AC roster yet' : '';
      drive.setAttribute('aria-label', canRun
        ? `Drive ${ev.name}` : `Drive ${ev.name} — unavailable: ${why}`);
      if (!canRun) drive.title = why;
      const status = el('span', 'acm-special-reason' + (canRun ? '' : ' is-blocked'),
        canRun ? 'Exact car & track match' : why);
      drive.addEventListener('click', () => { if (!drive.disabled) launchSpecialEvent(ev, status); });
      foot.append(drive, status);
      card.appendChild(foot);
      return card;
    }

    function renderList() {
      const visible = events.filter((ev) => (typeFilter === 'all' || ev.type === typeFilter)
        && (!refsOnly || hasRefs(ev)));
      listBox.replaceChildren();
      if (!visible.length) {
        listBox.appendChild(el('p', 'acm-special-empty', refsOnly
          ? 'No events with this filter have both their exact car and track in the roster yet.'
          : 'No events match this filter.'));
        return;
      }
      for (const ev of visible) listBox.appendChild(specialCard(ev));
    }

    sheetBody.append(sumRow, bar, filterRow, listBox, el('p', 'acm-career-note',
      'Medals and best results are read from localStorage \u201cwebac.special.v1\u201d '
      + '(written when a special-event session finishes). Targets are seeded only: '
      + 'Drift Gold is 25,000 pts, Race uses inferred podium positions (P3/P2/P1), '
      + 'and \u201c\u2014\u201d means the target is unpublished \u2014 nothing is invented. '
      + 'Events whose car or track is not in the WEB-AC roster yet are listed for '
      + 'reference but cannot be started (no silent stand-ins).'));
    syncFilters();
    renderList();
  }

  function openSheet(kind) {
    lastFocused = document.activeElement;
    sheetBody.replaceChildren();
    sheet.classList.toggle('is-wide',
      kind === 'career' || kind === 'special' || kind === 'replays');
    if (kind === 'career') {
      sheetKicker.textContent = 'WEB-AC';
      sheetTitle.textContent = 'Career';
      sheet.setAttribute('aria-label', 'Career series');
      careerToken += 1;
      renderCareer(careerToken);
    } else if (kind === 'special') {
      sheetKicker.textContent = 'WEB-AC';
      sheetTitle.textContent = 'Special Events';
      sheet.setAttribute('aria-label', 'Special events');
      specialToken += 1;
      renderSpecialEvents(specialToken);
    } else if (kind === 'credits') {
      sheetKicker.textContent = 'WEB-AC';
      sheetTitle.textContent = 'Credits';
      sheet.setAttribute('aria-label', 'Credits');
      sheetBody.append(
        el('p', null, 'An original browser racing simulator: procedural cars, circuits, liveries and sound, built with Three.js and vanilla JavaScript. No downloads — just drive.'),
        el('p', null, 'Every car, track and menu in WEB-AC is fictional and made for this game.'),
        el('p', null, `Build ${version} · ${rosterStats}. Thanks for playing — see you at the apex.`),
      );
    } else if (kind === 'replays') {
      renderReplaysSheet();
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
    overlay.setAttribute('aria-hidden', 'false');
    overlayOpen = true;
    requestAnimationFrame(() => { if (!destroyed) overlay.classList.add('is-open'); });
    closeBtn.focus({ preventScroll: true });
    emit(game, 'ui:overlay', { overlay: kind, open: true });
  }

  function closeSheet() {
    if (!overlayOpen) return;
    careerToken += 1; // drop any pending career render
    specialToken += 1; // drop any pending special-events render
    overlayOpen = false;
    overlay.classList.remove('is-open');
    overlay.hidden = true;
    overlay.setAttribute('aria-hidden', 'true');
    emit(game, 'ui:overlay', { open: false });
    setSelected(selected); // restore rail pop / section title
    const target = (lastFocused && root.contains(lastFocused)) ? lastFocused : buttons[selected];
    if (target) target.focus({ preventScroll: true });
  }

  function setDriveMode(i, { focus = false } = {}) {
    driveIndex = ((i % DRIVE_MODES.length) + DRIVE_MODES.length) % DRIVE_MODES.length;
    const m = DRIVE_MODES[driveIndex];
    stripBtns.forEach((b, j) => {
      b.classList.toggle('is-on', j === driveIndex);
      b.setAttribute('aria-checked', j === driveIndex ? 'true' : 'false');
    });
    drivePill.textContent = m.mode ? m.label : `${m.label} \u2014 unavailable`;
    driveTitle.textContent = m.label;
    driveNote.textContent = m.note;
    goBtn.disabled = !m.mode;
    goBtn.setAttribute('aria-label', m.mode ? `GO \u2014 ${m.label}` : 'GO unavailable for Online');
    if (focus) stripBtns[driveIndex].focus({ preventScroll: true });
  }
  function openDrive(modeId) {
    startOpen = false; start.hidden = true;
    layout.style.visibility = ''; footer.style.visibility = '';
    driveOpen = true; drive.hidden = false;
    centre.style.visibility = 'hidden'; right.style.visibility = 'hidden';
    homeIdle = false; setSelected(0);
    const i = DRIVE_MODES.findIndex((m) => m.id === modeId);
    setDriveMode(i >= 0 ? i : driveIndex);
    refreshDriveMeta();
    emit(game, 'ui:screen', { screen: 'drive', mode: DRIVE_MODES[driveIndex].id });
  }
  function closeDrive() {
    driveOpen = false; drive.hidden = true;
    centre.style.visibility = ''; right.style.visibility = '';
    setSelected(0, { focus: true });
  }
  function enterHome() {
    startOpen = false; start.hidden = true;
    layout.style.visibility = ''; footer.style.visibility = '';
    homeIdle = true; setSelected(0);
    emit(game, 'ui:screen', { screen: 'home' });
  }

  function activate(index) {
    const item = MENU_ITEMS[index];
    if (!item) return;
    homeIdle = false;
    setSelected(index);
    if (item.kind === 'drive') openDrive();
    else if (item.kind === 'mode') navigateMode(item.mode);
    else if (item.kind === 'settings') navigateSettings();
    else if (item.kind === 'career') openCareer();
    else if (item.kind === 'help') openSheet('help');
  }

  buttons.forEach((btn, i) => {
    listen(btn, 'mouseenter', () => { if (!overlayOpen) { homeIdle = false; setSelected(i); } });
    listen(btn, 'focus', () => { homeIdle = false; setSelected(i); });
    listen(btn, 'click', () => activate(i));
  });
  railBtns.forEach((btn, i) => {
    listen(btn, 'mouseenter', () => { if (overlayOpen || driveOpen) return; if (i === 0) { homeIdle = true; setSelected(selected); } else if (RAIL[i].item > 0) { homeIdle = false; setSelected(RAIL[i].item); } });
    listen(btn, 'click', () => {
      if (i === 0 && driveOpen) { closeDrive(); homeIdle = true; setSelected(0); return; }
      if (RAIL[i].item >= 0) return activate(RAIL[i].item);
      // Replays: open the Replay Theatre sheet, which holds the gated Watch
      // last replay action, the saved replays list (Play/Export/Delete) and
      // JSON import.
      homeIdle = false; section.style.visibility = '';
      railBtns.forEach((b, j) => {
        b.classList.toggle('is-selected', j === i);
        if (j === i) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
      sectionTitle.textContent = 'Replays';
      sectionSub.textContent = 'Watch back or manage saved replays';
      section.style.top = `${61 + i * 75}px`;
      openSheet('replays');
    });
  });
  listen(creditsBtn, 'click', () => openSheet('credits'));
  listen(profileChip, 'click', () => navigateSettings());
  listen(nextTipBtn, 'click', () => advanceTip());
  listen(closeBtn, 'click', closeSheet);
  listen(overlay, 'click', (e) => { if (e.target === overlay) closeSheet(); });

  listen(document, 'keydown', (e) => {
    if (destroyed || !root.isConnected) return;
    if (overlayOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
      return;
    }
    if (startOpen) {
      const cur = Math.max(0, tileBtns.indexOf(document.activeElement));
      const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.key];
      if (move != null) { e.preventDefault(); tileBtns[(cur + move + 4) % 4].focus({ preventScroll: true }); }
      else if ((e.key === 'Enter' || e.key === ' ') && !tileBtns.includes(document.activeElement)) {
        e.preventDefault(); tileBtns[0].click();
      }
      return;
    }
    if (driveOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeDrive(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        let n = driveIndex + (e.key === 'ArrowRight' ? 1 : -1);
        setDriveMode(n, { focus: true });
      } else if ((e.key === 'Enter' || e.key === ' ')
        && !stripBtns.includes(document.activeElement) && document.activeElement !== driveBack) {
        e.preventDefault(); goBtn.click();
      }
      return;
    }
    const active = document.activeElement;
    const focusInMenu = !active || active === document.body || root.contains(active);
    if (!focusInMenu) return;
    if (e.key !== 'Enter' && e.key !== ' ') homeIdle = false;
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

  /* Tip rotation: starts on the tip of the day, advances every 8s
     (footer + channel caption stay in sync), › button advances now. */
  function advanceTip() {
    if (destroyed) return;
    caption.classList.add('is-fading');
    tipText.classList.add('is-fading');
    if (tipFadeTimer) clearTimeout(tipFadeTimer);
    tipFadeTimer = setTimeout(() => {
      if (destroyed) return;
      tipIndex = (tipIndex + 1) % TIPS.length;
      captionText.textContent = TIPS[tipIndex];
      tipText.textContent = TIPS[tipIndex];
      caption.classList.remove('is-fading');
      tipText.classList.remove('is-fading');
    }, 210);
  }
  tipTimer = setInterval(() => {
    if (destroyed || document.hidden) return;
    advanceTip();
  }, 8000);

  const fitStage = () => {
    // Reserve the 44px footer bar so the stage never slides under it.
    const scale = Math.min(1, window.innerWidth / 1360, (window.innerHeight - 36 - 44) / 700);
    root.style.setProperty('--acm-scale', String(Math.max(0.35, scale)));
  };
  fitStage();
  listen(window, 'resize', fitStage);
  setSelected(0); // home idle; no autofocus (AC home has no focus box)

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
