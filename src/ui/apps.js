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
// ("--" until one lap is done, per ACC/Sidekick behaviour); gears (stock
// A3) as huge gear digit + speed + rev bar flashing at the shift point with
// boost/ERS sub-bars ("--" when the car reports none); input graph as a
// scrolling ~6 s throttle/brake/clutch/steer trace.
//
// Every field of `data` is optional and defensively defaulted; unknown shapes
// degrade to placeholders rather than throwing. DOM only, no imports.
// Stock AC chrome (recon/hud/stock-apps-deep.md §0, default-hud-layout-deep
// §1.1): a right-edge hover app bar toggles each app, Ctrl+U cycles 4 virtual
// desktops (per-desktop visibility / collapse / position), Ctrl+H hides the
// app windows, headers drag apps to move them (double-click resets, x closes,
// plain click collapses). Layout persists in localStorage
// (options.persist=false / options.storageKey / options.resetLayout to opt
// out); a persisted layout wins over options.visible on later loads.
// Updates only touch the DOM when a value actually changes.

export const APP_IDS = ['standings', 'relative', 'tyres', 'damage', 'pedals', 'session', 'gears', 'inputs',
  // Batch 2 (round2 T5-A3): ids deliberately distinct from batch 1's
  // gears/inputs and from the fixed HUD modules (deltaBar/minimap).
  'laphist', 'deltamini', 'fuelers', 'trackmini', 'chatflags', 'setupinfo', 'raceinfo',
  // Round 3: stock A11 G-Meter (g-force friction circle, peak hold).
  'gmeter'];

const STYLE_ID = 'web-ac-apps-style';
const MAX_STANDING_ROWS = 16;

const APP_META = {
  standings: { title: 'Standings', short: 'POS', stock: 'Rankings' },
  relative: { title: 'Relative', short: 'REL', stock: 'Realtime' },
  tyres: { title: 'Tyres', short: 'TYR', stock: 'Tyres' },
  damage: { title: 'Damage', short: 'DMG', stock: 'Damage' },
  pedals: { title: 'Pedals', short: 'PED', stock: 'Pedals' },
  session: { title: 'Session', short: 'SES', stock: 'Session' },
  gears: { title: 'Gears', short: 'GEAR', stock: 'Gears' },
  inputs: { title: 'Input Graph', short: 'INP', stock: 'Input Graph' },
  laphist: { title: 'Lap History', short: 'LAP', stock: 'Lap Times' },
  deltamini: { title: 'Delta', short: 'DLT', stock: 'Performance Delta' },
  fuelers: { title: 'Fuel / ERS', short: 'ERS', stock: 'ERS' },
  trackmini: { title: 'Track Map', short: 'MAP', stock: 'Track Map' },
  chatflags: { title: 'Chat & Flags', short: 'MSG', stock: 'Chat' },
  setupinfo: { title: 'Setup', short: 'SET', stock: 'Setup' },
  raceinfo: { title: 'Race Info', short: 'INFO', stock: 'Race Info' },
  gmeter: { title: 'G-Meter', short: 'G', stock: 'G-Meter' },
};

// Original line glyphs for the app bar (drawn for WEB-AC, not stock art).
const APP_ICONS = {
  standings: '<path d="M5 6h14M5 12h14M5 18h9"/><circle cx="19" cy="18" r="1.6" fill="currentColor" stroke="none"/>',
  relative: '<path d="M12 4v16M12 4L8.5 7.5M12 4l3.5 3.5M12 20l-3.5-3.5M12 20l3.5-3.5"/>',
  tyres: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v5M12 15.5v5M3.5 12h5M15.5 12h5"/>',
  damage: '<path d="M6 20v-6l2-5h8l2 5v6M6 14h12M8.5 17h.01M15.5 17h.01M12 4l-1.5 3 3 2-2 3"/>',
  pedals: '<path d="M6 20V9M12 20V5M18 20v-8"/><path d="M3.5 9h5M9.5 5h5M15.5 12h5"/>',
  session: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 2M9.5 3h5M12 3v2.5"/>',
  gears: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>',
  inputs: '<path d="M3 18l4-9 4 6 4-10 3 7h3"/><path d="M3 21h18"/>',
  laphist: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 2M9.5 3h5"/>',
  deltamini: '<path d="M4 17L20 7M4 7v10M20 7v10"/><path d="M12 4v16"/>',
  fuelers: '<path d="M13 3L6 13h5l-1.5 8L17 11h-5z"/>',
  trackmini: '<path d="M5 19c-1.5-6 3-8 6-8s5.5-1 6.5-5c.8-3.2 3.5-2.5 3 1-.6 4.5-4 5-7 6S8 16 9.5 19c1 2-3.5 2.5-4.5 0z"/>',
  chatflags: '<path d="M5 4v16M5 5h11l-2.5 3.5L16 12H5"/>',
  setupinfo: '<path d="M4 8h10M18 8h2M4 16h4M12 16h8"/><circle cx="16" cy="8" r="2.2"/><circle cx="10" cy="16" r="2.2"/>',
  raceinfo: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.2"/>',
  gmeter: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 3.5v5M12 15.5v5M3.5 12h5M15.5 12h5"/>',
};
function appIconSvg(id) {
  return `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" `
    + `stroke="currentColor" stroke-width="1.8" stroke-linecap="round" `
    + `stroke-linejoin="round" aria-hidden="true">${APP_ICONS[id] || ''}</svg>`;
}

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
/* ---- right-edge hover app bar (stock AC chrome, recon §1.1) ----
   Lives on <body>, outside the hud slot, so slot CSS cannot squash it.
   Parked off-canvas except a 6px sliver with a red divider; hovering the
   sliver (or keyboard-focusing a button) slides the 56px bar in. */
.wa-appbar-wrap{position:fixed;right:0;top:0;height:100vh;height:100dvh;width:56px;z-index:90;
  transform:translateX(calc(100% - 6px));transition:transform .18s ease-out;
  font-family:"Arial Narrow","Segoe UI Condensed","Helvetica Neue",Arial,sans-serif;
  -webkit-user-select:none;user-select:none}
.wa-appbar-wrap:hover,.wa-appbar-wrap:focus-within{transform:none}
.wa-appbar{height:100%;display:flex;flex-direction:column;align-items:center;gap:8px;
  padding:0 0 10px;background:rgba(58,63,68,.94);border-left:1px solid rgba(225,6,0,.55);
  box-shadow:-6px 0 18px rgba(0,0,0,.35)}
/* no overflow clipping here: tooltips extend left out of the bar */
@media (max-height:640px){.wa-appbar{gap:5px}.wa-appbar-btn{width:40px;height:40px}
  .wa-appbar-head{height:30px}.wa-appbar-desk{width:22px;height:22px}}
.wa-appbar *{box-sizing:border-box}
.wa-appbar-head{flex:none;width:100%;height:38px;appearance:none;border:0;cursor:pointer;
  background:#d9040b;color:#fff;font:inherit;font-size:20px;font-weight:800;line-height:1}
.wa-appbar-head:hover{background:${COL.red}}
.wa-appbar-btn{position:relative;flex:none;width:48px;height:48px;border-radius:50%;
  appearance:none;border:3px solid rgba(255,255,255,.85);background:rgba(16,20,24,.35);
  color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;
  transition:background .12s,border-color .12s}
.wa-appbar-btn:hover,.wa-appbar-btn[aria-pressed="true"]{background:#d9040b;border-color:#fff}
.wa-appbar-btn[aria-pressed="false"]{color:rgba(255,255,255,.75);border-color:rgba(255,255,255,.45)}
.wa-appbar-btn .wa-appbar-tip{position:absolute;right:calc(100% + 12px);top:50%;
  transform:translateY(-50%);white-space:nowrap;pointer-events:none;opacity:0;
  background:rgba(90,96,104,.96);color:#fff;font-size:15px;font-weight:600;
  padding:8px 14px;border-right:6px solid ${COL.red};transition:opacity .12s}
.wa-appbar-btn:hover .wa-appbar-tip,.wa-appbar-btn:focus-visible .wa-appbar-tip{opacity:1}
.wa-appbar-desktops{margin-top:auto;flex:none;display:flex;flex-direction:column;gap:5px;
  align-items:center;padding-top:8px}
.wa-appbar-desk{width:26px;height:26px;border-radius:50%;appearance:none;cursor:pointer;padding:0;
  border:2px solid rgba(255,255,255,.5);background:transparent;color:rgba(255,255,255,.8);
  font:inherit;font-size:12px;font-weight:800;line-height:1}
.wa-appbar-desk:hover{border-color:#fff;color:#fff}
.wa-appbar-desk[aria-pressed="true"]{background:#d9040b;border-color:#fff;color:#fff}
.wa-desktop-toast{position:fixed;right:68px;top:14px;z-index:91;pointer-events:none;opacity:0;
  transform:translateX(8px);transition:opacity .18s,transform .18s;
  background:rgba(16,20,24,.88);border:1px solid ${COL.border};border-right:6px solid ${COL.red};
  color:#fff;padding:8px 14px;font-size:14px;font-weight:700;letter-spacing:.08em;
  font-family:"Arial Narrow","Segoe UI Condensed","Helvetica Neue",Arial,sans-serif}
.wa-desktop-toast.wa-show{opacity:1;transform:none}
.wa-app{flex:none;pointer-events:auto;background:${COL.panel};border:1px solid ${COL.border};
  border-radius:6px;overflow:hidden;backdrop-filter:blur(6px);
  box-shadow:0 4px 18px rgba(0,0,0,.45)}
.wa-app[hidden],.wa-row[hidden],.wa-thead[hidden],.wa-sep[hidden],.wa-empty[hidden],
.wa-cls[hidden],.wa-tag[hidden],.wa-lamp[hidden]{display:none}
.wa-app.wa-flash{box-shadow:0 0 0 2px ${COL.red},0 4px 18px rgba(0,0,0,.45)}
.wa-app-head{display:flex;align-items:center;gap:6px;width:100%;appearance:none;border:0;
  background:${COL.title};color:#fff;font:inherit;font-size:11px;font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;padding:5px 8px;cursor:grab;text-align:left;
  touch-action:none}
.wa-app-head:active{cursor:grabbing}
.wa-app.wa-moved{position:relative;z-index:5}
.wa-app.wa-dragging{z-index:60;box-shadow:0 10px 28px rgba(0,0,0,.6)}
.wa-close{margin-left:auto;padding:0 3px;color:${COL.label};font-size:14px;line-height:1;
  letter-spacing:0}
.wa-close:hover{color:#fff}
.wa-close + .wa-chev{margin-left:0}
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
/* ---- gears (stock A3 gear/speed mini) ---- */
.wa-gears-main{display:flex;align-items:center;gap:10px}
.wa-gears-digit{font-size:52px;font-weight:800;line-height:1;min-width:44px;text-align:center;
  font-variant-numeric:tabular-nums}
.wa-gears-digit.wa-reverse{color:#ffb300}
.wa-gears-digit.wa-shift{color:${COL.red}}
.wa-gears-side{flex:1;font-variant-numeric:tabular-nums}
.wa-gears-speed{font-size:26px;font-weight:800;line-height:1.1}
.wa-gears-speed small{font-size:10px;font-weight:700;letter-spacing:.12em;color:${COL.label}}
.wa-gears-rpm{color:${COL.label};font-size:11px;font-weight:700}
.wa-gears-bar{height:9px;margin-top:6px;border-radius:3px;position:relative;overflow:hidden;
  background:rgba(255,255,255,.12)}
.wa-gears-bar i{display:block;height:100%;width:0;background:#fff;border-radius:3px;
  transition:width .09s linear,background-color .09s linear,box-shadow .09s linear}
.wa-gears-bar.wa-flashbar i{animation:wa-shift-flash .12s steps(1,end) infinite}
@keyframes wa-shift-flash{
  0%,49%{background:#ff3b30;box-shadow:0 0 9px rgba(255,59,48,.95)}
  50%,100%{background:#7e1111;box-shadow:none}}
.wa-subbar{display:flex;align-items:center;gap:6px;margin-top:5px;
  font-variant-numeric:tabular-nums}
.wa-subbar label{width:34px;flex:0 0 auto;font-size:9px;font-weight:800;
  letter-spacing:.1em;color:${COL.label}}
.wa-subbar .wa-track2{flex:1;height:6px;border-radius:3px;overflow:hidden;
  background:rgba(255,255,255,.12)}
.wa-subbar .wa-track2 i{display:block;height:100%;width:0;border-radius:3px}
.wa-subbar .wa-subval{width:52px;flex:0 0 auto;text-align:right;font-size:10px;font-weight:700}
/* ---- input graph (scrolling pedal/steer trace) ---- */
.wa-inputs-canvas{display:block;width:100%;height:72px;border-radius:4px;
  background:rgba(0,0,0,.35)}
.wa-inputs-legend{display:flex;gap:8px;margin-top:5px;font-size:10px;font-weight:800;
  letter-spacing:.06em;font-variant-numeric:tabular-nums}
.wa-inputs-legend span{flex:1;text-align:center}
/* ---- batch 2 apps (laphist/deltamini/fuelers/trackmini/chatflags/
   setupinfo/raceinfo) ---- */
.wa-kv[hidden],.wa2-row[hidden],.wa2-msg[hidden],.wa2-note[hidden],
.wa2-canvas[hidden],.wa2-flagrow[hidden]{display:none}
.wa2-row{display:flex;align-items:center;gap:5px;padding:2px 3px;border-radius:3px;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.wa2-row:nth-child(even){background:rgba(255,255,255,.05)}
.wa2-lapno{width:34px;flex:0 0 auto;color:${COL.label};font-weight:700}
.wa2-laptime{flex:1;font-weight:700}
.wa2-lapdelta{width:62px;flex:0 0 auto;text-align:right;font-weight:700}
.wa2-sectors{display:flex;gap:4px;margin:4px 0 2px}
.wa2-sector{flex:1;text-align:center;padding:2px 0;border-radius:3px;
  background:rgba(255,255,255,.07);font-size:10px;font-weight:700;
  font-variant-numeric:tabular-nums;color:${COL.label}}
.wa2-sector b{display:block;color:#fff;font-size:11px}
.wa2-delta-val{font-size:30px;font-weight:800;line-height:1.1;text-align:center;
  font-variant-numeric:tabular-nums}
.wa2-delta-ref{text-align:center;color:${COL.label};font-size:10px;font-weight:700;
  letter-spacing:.1em;text-transform:uppercase}
.wa2-delta-bar{height:9px;margin-top:5px;border-radius:3px;position:relative;
  background:rgba(255,255,255,.12);overflow:hidden}
.wa2-delta-bar::after{content:"";position:absolute;left:50%;top:0;bottom:0;
  width:1px;background:rgba(255,255,255,.55)}
.wa2-delta-fill{position:absolute;top:0;bottom:0;left:50%;width:0}
.wa2-bar{height:8px;margin:3px 0 5px;border-radius:3px;overflow:hidden;
  background:rgba(255,255,255,.12)}
.wa2-bar i{display:block;height:100%;width:0;border-radius:3px;transition:width .2s}
.wa2-canvas{display:block;width:100%;height:150px;border-radius:4px;
  background:rgba(0,0,0,.35)}
.wa2-flagrow{display:flex;align-items:center;gap:7px;padding:3px 4px;
  border-radius:4px;background:rgba(255,255,255,.06);margin-bottom:5px}
.wa2-flagchip{flex:0 0 auto;width:34px;height:22px;border-radius:2px;
  background:#00c853;box-shadow:inset 0 0 0 1px rgba(0,0,0,.45)}
.wa2-flagtext{flex:1;font-weight:700;line-height:1.25}
.wa2-msg{display:flex;gap:5px;padding:1.5px 3px;line-height:1.3}
.wa2-msg-name{flex:0 0 auto;color:${COL.yellow};font-weight:700;max-width:38%;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wa2-msg-text{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wa2-msg.wa2-system{color:${COL.label};font-style:italic}
.wa2-note{color:${COL.label};font-size:10px;font-style:italic;padding:2px 4px}
/* 15 registry apps: shrink bar buttons on short viewports so the desktop
   dots stay on screen (bar has no overflow clipping by design). */
@media (max-height:980px){.wa-appbar{gap:5px}.wa-appbar-btn{width:40px;height:40px}}
@media (max-height:800px){.wa-appbar{gap:4px}.wa-appbar-btn{width:34px;height:34px}
  .wa-appbar-head{height:30px}.wa-appbar-desk{width:22px;height:22px}}
@media (max-width:820px){.wa-appbar-wrap,.wa-desktop-toast{display:none}}
@media (max-width:720px){.wa-apps{width:208px;right:8px;top:64px;font-size:11px}
  .wa-best{display:none}}
/* ---- G-Meter (stock A11): circular g-force plot, peak hold ---- */
.wa-gm{display:flex;flex-direction:column;align-items:center;gap:5px}
.wa-gm-canvas{display:block;width:100%;max-width:196px;aspect-ratio:1/1;border-radius:4px;
  background:rgba(0,0,0,.35);cursor:default;touch-action:manipulation}
.wa-gm-read{display:flex;width:100%;gap:4px;font-variant-numeric:tabular-nums}
.wa-gm-cell{flex:1;min-width:0;text-align:center;padding:2px 1px;border-radius:3px;
  background:rgba(255,255,255,.07);line-height:1.2}
.wa-gm-cell span{display:block;font-size:9px;font-weight:800;letter-spacing:.1em;color:${COL.label};text-transform:uppercase}
.wa-gm-cell b{display:block;font-size:13px;font-weight:800;color:#fff;white-space:nowrap}
.wa-gm-foot{display:flex;align-items:center;justify-content:space-between;width:100%;gap:6px}
.wa-gm-hint{font-size:9px;letter-spacing:.06em;color:${COL.label};text-transform:uppercase}
.wa-gm-reset{appearance:none;border:1px solid rgba(255,255,255,.2);border-radius:3px;
  background:rgba(255,255,255,.08);color:${COL.label};font:inherit;font-size:9px;font-weight:800;
  letter-spacing:.08em;text-transform:uppercase;padding:1px 6px;cursor:pointer}
.wa-gm-reset:hover,.wa-gm-reset:focus-visible{color:#fff;background:rgba(255,255,255,.16);outline:none}
/* 16 registry apps: shrink bar buttons so all apps + desktop dots fit a 720p screen. */
@media (max-height:800px){.wa-appbar{gap:3px}.wa-appbar-btn{width:32px;height:32px}
  .wa-appbar-desktops{gap:4px;padding-top:6px}.wa-appbar-desk{width:20px;height:20px}}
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

  // ---- desktops: 4 layouts, persisted ------------------------------------
  // Each desktop: {visible, collapsed, pos:{id:{x,y} header-drag offsets}}.
  const DESKTOP_COUNT = 4;
  const storageKey = str(options.storageKey, 'web-ac.apps.v1');
  const persist = options.persist !== false;
  function blankDesktop(visibleIds, collapsedMap) {
    const d = { visible: {}, collapsed: {}, pos: {} };
    for (const id of APP_IDS) {
      d.visible[id] = visibleIds.includes(id);
      d.collapsed[id] = isObj(collapsedMap) && collapsedMap[id] === true;
      d.pos[id] = { x: 0, y: 0 };
    }
    return d;
  }
  function defaultDesktops() {
    const optVisible = Array.isArray(options.visible)
      ? options.visible.filter((id) => APP_IDS.includes(id))
      : APP_IDS.filter((id) => !(isObj(options.apps) && options.apps[id] === false));
    return [
      blankDesktop(optVisible, options.collapsed), // race desktop (caller opts)
      blankDesktop(['tyres', 'pedals', 'gears', 'inputs', 'session']), // car / inputs
      blankDesktop(['standings', 'relative', 'session']), // timing
      blankDesktop(['damage', 'pedals', 'tyres', 'gears']), // damage check
    ];
  }
  function sanitiseDesktop(raw, fallback) {
    if (!isObj(raw)) return fallback;
    const d = blankDesktop([], null);
    for (const id of APP_IDS) {
      d.visible[id] = typeof (raw.visible || {})[id] === 'boolean'
        ? raw.visible[id] : fallback.visible[id];
      d.collapsed[id] = (raw.collapsed || {})[id] === true;
      const p = (raw.pos || {})[id];
      d.pos[id] = {
        x: clamp(Math.round(num(p && p.x, 0)) || 0, -4000, 4000),
        y: clamp(Math.round(num(p && p.y, 0)) || 0, -4000, 4000),
      };
    }
    return d;
  }
  let desktops = defaultDesktops();
  let desktop = clamp(Math.round(num(options.desktop, 1)) - 1, 0, DESKTOP_COUNT - 1);
  if (persist && options.resetLayout !== true) {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (isObj(raw) && Array.isArray(raw.desktops)) {
        desktops = desktops.map((fb, i) => sanitiseDesktop(raw.desktops[i], fb));
        if (Number.isFinite(num(raw.desktop))) {
          desktop = clamp(Math.round(num(raw.desktop)), 0, DESKTOP_COUNT - 1);
        }
      }
    } catch { /* private mode / corrupt JSON: defaults stand */ }
  }
  let hudHidden = false; // Ctrl+H; deliberately not persisted
  let timeGapsShown = true; // settings.video.timeGap (false hides gap columns)
  let disabledModules = Object.create(null); // ids globally disabled by settings
  let prevUiModules = null; // previous settings.general.uiModules snapshot
  // Live bindings the update fns read; rebound on desktop switch.
  let visible = desktops[desktop].visible;
  let collapsed = desktops[desktop].collapsed;
  let appPos = desktops[desktop].pos;
  // Tower window cap: hud shrinks it on short viewports so the relative
  // widget below/above it stays on screen (12-row tower + 8-row relative
  // cannot both fit under the timing panel at 720p).
  const maxStandingRows = Math.min(MAX_STANDING_ROWS,
    Math.max(5, Math.round(num(options.maxStandingRows, MAX_STANDING_ROWS))));
  // Relative window (recon 4 ahead / 3 behind; hud shrinks on short screens).
  const relAhead = Math.min(6, Math.max(1, Math.round(num(options.relativeAhead, 4))));
  const relBehind = Math.min(6, Math.max(1, Math.round(num(options.relativeBehind, 3))));

  // ---- DOM skeleton ------------------------------------------------------
  const root = el('div', 'wa-apps');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'HUD apps');

  // Right-edge app bar + desktop toast live on <body>: the hud slot that
  // hosts `root` is a narrow left column and would squash/clip a fixed bar.
  const barWrap = el('div', 'wa-appbar-wrap');
  const bar = el('div', 'wa-appbar');
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'HUD apps');
  const barHead = el('button', 'wa-appbar-head', '‹');
  barHead.type = 'button';
  barHead.dataset.cycleDesktop = '1';
  bar.appendChild(barHead);
  const toggleBtns = {};
  for (const id of APP_IDS) {
    const btn = el('button', 'wa-appbar-btn');
    btn.type = 'button';
    btn.dataset.app = id;
    btn.setAttribute('aria-label', `Toggle ${APP_META[id].stock} app`);
    btn.setAttribute('aria-pressed', String(visible[id]));
    btn.innerHTML = appIconSvg(id); // static, self-drawn glyphs only
    btn.appendChild(el('span', 'wa-appbar-tip', APP_META[id].stock));
    toggleBtns[id] = btn;
    bar.appendChild(btn);
  }
  const deskRow = el('div', 'wa-appbar-desktops');
  const deskBtns = [];
  for (let i = 0; i < DESKTOP_COUNT; i++) {
    const btn = el('button', 'wa-appbar-desk', String(i + 1));
    btn.type = 'button';
    btn.dataset.desktop = String(i);
    btn.title = `Desktop ${i + 1} (Ctrl+U cycles)`;
    deskBtns.push(btn);
    deskRow.appendChild(btn);
  }
  bar.appendChild(deskRow);
  barWrap.appendChild(bar);
  const toast = el('div', 'wa-desktop-toast');
  toast.setAttribute('aria-live', 'polite');
  if (typeof document !== 'undefined' && document.body) {
    document.body.append(barWrap, toast);
  }

  const sections = {}; // id -> {section, head, body}
  function makeSection(id) {
    const section = el('section', 'wa-app');
    section.dataset.app = id;
    const head = el('button', 'wa-app-head');
    head.type = 'button';
    head.dataset.collapse = id;
    head.setAttribute('aria-expanded', String(!collapsed[id]));
    const close = el('span', 'wa-close', '×');
    close.dataset.close = id;
    close.title = `Close ${APP_META[id].stock} (reopen from the right-edge app bar)`;
    head.title = 'Drag to move · click to collapse · double-click resets position';
    head.append(el('span', '', APP_META[id].title), close, el('span', 'wa-chev', '▾'));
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

  // Gears (stock A3): huge gear digit, speed, rev bar (white -> yellow ->
  // red, flash at shift point), boost + ERS charge/lap-allowance sub-bars.
  // Absent telemetry shows "--" with an empty bar rather than faking a value.
  const gearsBody = makeSection('gears');
  const gearsMain = el('div', 'wa-gears-main');
  const gearsDigit = el('div', 'wa-gears-digit', '--');
  const gearsSide = el('div', 'wa-gears-side');
  const gearsSpeed = el('div', 'wa-gears-speed');
  const gearsSpeedVal = el('span', '', '--');
  const gearsSpeedUnit = el('small', '', ' km/h');
  gearsSpeed.append(gearsSpeedVal, gearsSpeedUnit);
  const gearsRpm = el('div', 'wa-gears-rpm', '-- RPM');
  gearsSide.append(gearsSpeed, gearsRpm);
  gearsMain.append(gearsDigit, gearsSide);
  const gearsBar = el('div', 'wa-gears-bar');
  const gearsBarFill = el('i');
  gearsBar.appendChild(gearsBarFill);
  gearsBody.append(gearsMain, gearsBar);
  const gearsSubBars = {};
  for (const [key, label, colour] of [
    ['boost', 'BOOST', COL.red],
    ['ers', 'ERS', '#2ecc71'],
    ['ersLap', 'LAP', COL.blue],
  ]) {
    const row = el('div', 'wa-subbar');
    const track = el('div', 'wa-track2');
    const fill = el('i');
    fill.style.background = colour;
    track.appendChild(fill);
    const val = el('span', 'wa-subval', '--');
    row.append(el('label', '', label), track, val);
    gearsBody.appendChild(row);
    gearsSubBars[key] = { fill, val };
  }

  // Input graph: scrolling ~6 s trace of throttle (green) / brake (red) /
  // clutch (blue) / steering (grey, centre = straight) over a 0/50/100 grid.
  const inputsBody = makeSection('inputs');
  const inputsCanvas = el('canvas', 'wa-inputs-canvas');
  inputsCanvas.width = 464; // 2x for retina; CSS height fixed at 72px
  inputsCanvas.height = 144;
  inputsCanvas.setAttribute('aria-label', 'Pedal and steering input graph');
  inputsBody.appendChild(inputsCanvas);
  const inputsLegend = {};
  const legendRow = el('div', 'wa-inputs-legend');
  for (const [key, label, colour] of [
    ['throttle', 'THR', '#2ecc71'], ['brake', 'BRK', '#ff5a5a'],
    ['clutch', 'CLU', COL.blue], ['steer', 'STR', COL.label],
  ]) {
    const span = el('span', '', `${label} --`);
    span.style.color = colour;
    legendRow.appendChild(span);
    inputsLegend[key] = { span, label };
  }
  inputsBody.appendChild(legendRow);

  // ---- batch 2 sections (round2 T5-A3) -------------------------------------
  // Shared pooled label/value rows for the summary-style apps below.
  function makeKvPool(body, count) {
    const pool = [];
    for (let i = 0; i < count; i++) {
      const row = el('div', 'wa-kv');
      const label = el('span', '', '');
      const value = el('span', '', '—');
      row.append(label, value);
      row.hidden = true;
      body.appendChild(row);
      pool.push({ row, label, value });
    }
    return pool;
  }
  function renderKv(pool, pairs) {
    pool.forEach((slot, i) => {
      const pair = pairs[i];
      slot.row.hidden = !pair;
      if (!pair) return;
      setText(slot.label, pair[0]);
      setText(slot.value, pair[1]);
      setClass(slot.value, 'wa-warn', pair[2] === 'warn');
      setClass(slot.value, 'wa-bad', pair[2] === 'bad');
      setClass(slot.value, 'wa-good', pair[2] === 'good');
    });
  }

  // Lap History (stock A4 Lap Times): current/last/best + sector chips +
  // last-8 completed laps. History comes from lapInfo.lapHistory when a
  // producer sends it, else is accumulated here from lastLapMs transitions
  // (the director sends no history array today).
  const laphistBody = makeSection('laphist');
  const laphistHead = makeKvPool(laphistBody, 4); // Current/Last/Best/Theo
  const sectorChips = [];
  const sectorRow = el('div', 'wa2-sectors');
  for (let i = 0; i < 3; i++) {
    const chip = el('div', 'wa2-sector');
    const val = el('b', '', '—');
    chip.append(el('span', '', `S${i + 1}`), val);
    sectorRow.appendChild(chip);
    sectorChips.push({ chip, val });
  }
  laphistBody.appendChild(sectorRow);
  const laphistRows = [];
  for (let i = 0; i < 8; i++) {
    const row = el('div', 'wa2-row');
    const lapNo = el('span', 'wa2-lapno', '');
    const time = el('span', 'wa2-laptime', '');
    const delta = el('span', 'wa2-lapdelta', '');
    row.append(lapNo, time, delta);
    row.hidden = true;
    laphistBody.appendChild(row);
    laphistRows.push({ row, lapNo, time, delta });
  }
  const laphistEmpty = el('div', 'wa-empty', 'No laps completed yet');
  laphistBody.appendChild(laphistEmpty);

  // Delta mini (stock A5 Performance Delta, compact in-stack version; the
  // big top-centre bar stays deltaBar.js). Negative = gaining, green bar
  // grows right of centre — same convention as the hud fallback delta.
  const deltaminiBody = makeSection('deltamini');
  const deltaVal = el('div', 'wa2-delta-val', '--.---');
  const deltaRef = el('div', 'wa2-delta-ref', 'vs best');
  const deltaBarTrack = el('div', 'wa2-delta-bar');
  const deltaFill = el('div', 'wa2-delta-fill');
  deltaBarTrack.appendChild(deltaFill);
  deltaminiBody.append(deltaVal, deltaRef, deltaBarTrack);
  const deltaminiRows = makeKvPool(deltaminiBody, 2); // Predicted / Best

  // Fuel / ERS (stock B2 ERS management + fuel summary; the measured
  // consumption model stays in the Session app). ERS rows are absent on
  // non-hybrid cars (stock rule: absent hardware = absent UI), with a
  // one-line note so an opened app never looks broken.
  const fuelersBody = makeSection('fuelers');
  const fuelersRows = makeKvPool(fuelersBody, 3); // Fuel / Laps left / Per lap
  const fuelBar = el('div', 'wa2-bar');
  const fuelBarFill = el('i');
  fuelBarFill.style.background = '#ffd23e';
  fuelBar.appendChild(fuelBarFill);
  fuelersBody.appendChild(fuelBar);
  const ersBars = {};
  for (const [key, label, colour] of [
    ['charge', 'ERS', '#2ecc71'], ['lap', 'LAP', COL.blue],
  ]) {
    const row = el('div', 'wa-subbar');
    const track = el('div', 'wa-track2');
    const fill = el('i');
    fill.style.background = colour;
    track.appendChild(fill);
    const val = el('span', 'wa-subval', '--');
    row.append(el('label', '', label), track, val);
    fuelersBody.appendChild(row);
    ersBars[key] = { row, fill, val };
  }
  const ersRows = makeKvPool(fuelersBody, 3); // Deployment / Recovery / Mode
  const ersNote = el('div', 'wa2-note', 'ERS not fitted on this car');
  ersNote.hidden = true;
  fuelersBody.appendChild(ersNote);

  // Track Map mini (stock A9, north-up; the big rotating map stays
  // minimap.js). Outline from trackDef.controlPoints, dots from
  // data.positions or standings x/z.
  const trackminiBody = makeSection('trackmini');
  const trackCanvas = el('canvas', 'wa2-canvas');
  trackCanvas.width = 464; // 2x backing; CSS height fixed at 150px
  trackCanvas.height = 300;
  trackCanvas.setAttribute('aria-label', 'Track map');
  trackminiBody.appendChild(trackCanvas);
  const trackEmpty = el('div', 'wa-empty', 'No track outline data');
  trackEmpty.hidden = true;
  trackminiBody.appendChild(trackEmpty);
  const trackRows = makeKvPool(trackminiBody, 1); // Track name / length

  // Chat & Flags (stock A13 Chat + flag/penalty state; flag banner itself
  // stays a fixed hud.js overlay). No chat input: single-player has no
  // chat producer, messages render when a host sends them.
  const chatflagsBody = makeSection('chatflags');
  const flagRow = el('div', 'wa2-flagrow');
  const flagChip = el('span', 'wa2-flagchip');
  const flagText = el('span', 'wa2-flagtext', 'Green — racing');
  flagRow.append(flagChip, flagText);
  chatflagsBody.appendChild(flagRow);
  const chatRows = [];
  for (let i = 0; i < 6; i++) {
    const row = el('div', 'wa2-msg');
    const name = el('span', 'wa2-msg-name', '');
    const text = el('span', 'wa2-msg-text', '');
    row.append(name, text);
    row.hidden = true;
    chatflagsBody.appendChild(row);
    chatRows.push({ row, name, text });
  }
  const chatEmpty = el('div', 'wa-empty',
    'No chat messages (single-player)');
  chatflagsBody.appendChild(chatEmpty);

  // Setup summary (assists/electronics state at a glance; not a stock app,
  // closest is B1 Electronics whose lamps live in Pedals).
  const setupBody = makeSection('setupinfo');
  const setupRows = makeKvPool(setupBody, 12);
  const setupEmpty = el('div', 'wa-empty', 'No setup data');
  setupEmpty.hidden = true;
  setupBody.appendChild(setupEmpty);

  // Race Info (event summary: track/car/field/gaps/AI; session clock and
  // fuel stay in the Session app).
  const raceBody = makeSection('raceinfo');
  const raceRows = makeKvPool(raceBody, 12);

  // G-Meter (stock A11): dark friction-circle disc (rings 0.5/1.0/1.5/2.0 G,
  // crosshairs), smoothed live dot from state.gLat/gLong with a red/white
  // trail, latched peak ring (slow decay + Reset/double-click), numeric
  // Lat / Long / Peak readout. Missing or NaN g values show "--", never poison
  // the plot or the latched peak.
  const gmeterBody = makeSection('gmeter');
  const gmeterWrap = el('div', 'wa-gm');
  const gmeterCanvas = el('canvas', 'wa-gm-canvas');
  gmeterCanvas.width = 360; // 2x backing for the ~180px CSS square
  gmeterCanvas.height = 360;
  gmeterCanvas.setAttribute('aria-label', 'G-force meter');
  const gmeterRead = el('div', 'wa-gm-read');
  const gmeterVals = {};
  for (const [key, label] of [['lat', 'Lat'], ['long', 'Long'], ['peak', 'Peak']]) {
    const cell = el('div', 'wa-gm-cell');
    const val = el('b', '', '--');
    cell.append(el('span', '', label), val);
    gmeterRead.appendChild(cell);
    gmeterVals[key] = val;
  }
  const gmeterFoot = el('div', 'wa-gm-foot');
  const gmeterHint = el('span', 'wa-gm-hint', 'Double-click resets peak');
  const gmeterReset = el('button', 'wa-gm-reset', 'Reset');
  gmeterReset.type = 'button';
  gmeterReset.title = 'Reset peak G';
  gmeterFoot.append(gmeterHint, gmeterReset);
  gmeterWrap.append(gmeterCanvas, gmeterRead, gmeterFoot);
  gmeterBody.appendChild(gmeterWrap);

  // ---- interactions: app bar / desktops / drag ----------------------------
  let toastTimer = 0;
  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('wa-show');
    if (typeof window !== 'undefined') {
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toast.classList.remove('wa-show'), 1400);
    }
  }
  function saveLayout() {
    if (!persist) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, desktop, desktops }));
    } catch { /* private mode / quota: layout just will not persist */ }
  }
  function applyDesktop() {
    root.dataset.desktop = String(desktop + 1);
    root.style.display = hudHidden ? 'none' : '';
    barHead.title = `Desktop ${desktop + 1} / ${DESKTOP_COUNT} — click or Ctrl+U to cycle`;
    barHead.setAttribute('aria-label', barHead.title);
    deskBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === desktop)));
    for (const id of APP_IDS) {
      const { section, head } = sections[id];
      const show = !hudHidden && !!visible[id] && !disabledModules[id];
      section.hidden = !show;
      section.classList.toggle('wa-collapsed', collapsed[id]);
      head.setAttribute('aria-expanded', String(!collapsed[id]));
      const p = appPos[id];
      section.style.transform = p.x || p.y ? `translate(${p.x}px,${p.y}px)` : '';
      section.classList.toggle('wa-moved', !!(p.x || p.y));
      toggleBtns[id].setAttribute('aria-pressed', String(show));
    }
  }
  function toggleApp(id, force) {
    if (!APP_IDS.includes(id)) return;
    visible[id] = typeof force === 'boolean' ? force : !visible[id];
    if (visible[id]) hudHidden = false; // reopening from the bar un-hides
    applyDesktop();
    saveLayout();
    if (typeof options.onToggle === 'function') options.onToggle(id, visible[id]);
  }
  function setDesktop(next, announce = true) {
    desktop = ((Math.round(num(next, desktop)) % DESKTOP_COUNT) + DESKTOP_COUNT)
      % DESKTOP_COUNT;
    visible = desktops[desktop].visible;
    collapsed = desktops[desktop].collapsed;
    appPos = desktops[desktop].pos;
    hudHidden = false;
    applyDesktop();
    saveLayout();
    if (announce) showToast(`DESKTOP ${desktop + 1} / ${DESKTOP_COUNT}`);
    if (typeof options.onDesktop === 'function') options.onDesktop(desktop + 1);
  }
  function setHudHidden(next) {
    hudHidden = typeof next === 'boolean' ? next : !hudHidden;
    applyDesktop();
    showToast(hudHidden ? 'APPS HIDDEN — CTRL+H' : `DESKTOP ${desktop + 1} / ${DESKTOP_COUNT}`);
    if (typeof options.onHudHidden === 'function') options.onHudHidden(hudHidden);
  }
  function resetLayout() {
    desktops = defaultDesktops();
    try { localStorage.removeItem(storageKey); } catch { /* noop */ }
    setDesktop(0);
  }

  // ---- settings hooks (time gap toggle + UI Modules sync) -----------------
  // Called on fingerprint changes from the HUD, not every frame: unchanged
  // uiModules leaves manual app-bar / close-button toggles alone. A module
  // turned off in settings is globally disabled across every desktop; a
  // module left on keeps each desktop's saved per-desktop visibility.
  function applySettings(settings) {
    if (!isObj(settings)) return;
    const video = isObj(settings.video) ? settings.video : null;
    const showGaps = !(video && video.timeGap === false);
    timeGapsShown = showGaps;

    const general = isObj(settings.general) ? settings.general : null;
    const mods = general && isObj(general.uiModules) ? general.uiModules : null;
    if (!mods) return;
    const first = prevUiModules === null;
    const prev = first ? Object.create(null) : prevUiModules;
    const next = Object.create(null);
    let changed = false;
    for (const id of APP_IDS) {
      const cur = typeof mods[id] === 'boolean' ? mods[id] : undefined;
      if (cur === undefined) {
        next[id] = prev[id];
        continue;
      }
      next[id] = cur;
      if (first) {
        disabledModules[id] = cur === false;
        if (cur === false && visible[id] !== false) {
          visible[id] = false;
          changed = true;
        }
      } else if (prev[id] !== cur) {
        disabledModules[id] = !cur;
        if (visible[id] !== cur) {
          visible[id] = cur;
          changed = true;
        }
      }
    }
    prevUiModules = next;
    if (changed) {
      applyDesktop();
      saveLayout();
    }
  }

  function onBarClick(ev) {
    const t = ev.target.closest ? ev.target : null;
    if (!t) return;
    const deskBtn = t.closest('[data-desktop]');
    if (deskBtn) { setDesktop(Number(deskBtn.dataset.desktop)); return; }
    if (t.closest('[data-cycle-desktop]')) { setDesktop(desktop + 1); return; }
    const btn = t.closest('[data-app]');
    if (btn && APP_IDS.includes(btn.dataset.app)) toggleApp(btn.dataset.app);
  }
  bar.addEventListener('click', onBarClick);

  // Ctrl+U cycles desktops (Shift = backwards), Ctrl+H hides app windows.
  // Stock AC semantics; note photo mode also binds Ctrl+H while active, so
  // there both UIs hide together. Form fields keep their keys.
  function onKeyDown(ev) {
    if (!ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
    if (ev.code !== 'KeyH' && ev.code !== 'KeyU') return;
    const tag = ev.target && ev.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      || (ev.target && ev.target.isContentEditable)) return;
    ev.preventDefault();
    if (ev.code === 'KeyH') setHudHidden();
    else setDesktop(desktop + (ev.shiftKey ? -1 : 1));
  }
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown);

  // Header: drag moves the app (transform offset, placeholder stays in the
  // stack), plain click collapses, double-click resets position, x closes.
  let drag = null;
  let suppressClickUntil = 0;
  const headHandlers = [];
  for (const id of APP_IDS) {
    const { section, head } = sections[id];
    const onClick = (ev) => {
      if (ev.target.closest && ev.target.closest('[data-close]')) {
        toggleApp(id, false);
        return;
      }
      if (performance.now() < suppressClickUntil) return; // was a drag
      collapsed[id] = !collapsed[id];
      applyDesktop();
      saveLayout();
      if (typeof options.onCollapse === 'function') options.onCollapse(id, collapsed[id]);
    };
    const onDblClick = (ev) => {
      if (ev.target.closest && ev.target.closest('[data-close]')) return;
      appPos[id] = { x: 0, y: 0 };
      applyDesktop();
      saveLayout();
    };
    const onPointerDown = (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      if (ev.target.closest && ev.target.closest('[data-close]')) return;
      const rect = section.getBoundingClientRect();
      drag = {
        id, startX: ev.clientX, startY: ev.clientY, moved: false,
        origX: appPos[id].x, origY: appPos[id].y,
        baseLeft: rect.left - appPos[id].x, baseTop: rect.top - appPos[id].y,
        width: rect.width,
      };
    };
    head.addEventListener('click', onClick);
    head.addEventListener('dblclick', onDblClick);
    head.addEventListener('pointerdown', onPointerDown);
    headHandlers.push([head, onClick, onDblClick, onPointerDown]);
  }
  function onDragMove(ev) {
    if (!drag) return;
    const dx = ev.clientX - drag.startX;
    const dy = ev.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    // Keep at least a grabbable slice of the header on screen.
    appPos[drag.id] = {
      x: Math.round(clamp(drag.origX + dx,
        -(drag.baseLeft + drag.width - 60), w - drag.baseLeft - 60)),
      y: Math.round(clamp(drag.origY + dy, -drag.baseTop, h - drag.baseTop - 30)),
    };
    const { section } = sections[drag.id];
    section.classList.add('wa-dragging');
    section.style.transform = `translate(${appPos[drag.id].x}px,${appPos[drag.id].y}px)`;
    section.classList.toggle('wa-moved', !!(appPos[drag.id].x || appPos[drag.id].y));
  }
  function onDragEnd() {
    if (!drag) return;
    sections[drag.id].section.classList.remove('wa-dragging');
    if (drag.moved) {
      suppressClickUntil = performance.now() + 250;
      saveLayout();
    }
    drag = null;
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
  }
  applyDesktop();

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
      const hideGapText = !timeGapsShown && !player;
      setText(row.gap, hideGapText ? '' : fmtGap(gapVal, i === 0, lapDown));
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
        setText(row.int, hideGapText ? '' : intText);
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
      setText(row.gap, isMe ? '—'
        : !timeGapsShown ? ''
          : `${gapSec >= 0 ? '+' : '−'}${Math.abs(gapSec).toFixed(1)}`);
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

  // ---- gears ---------------------------------------------------------------
  const RPM_STOPS = [
    [0, 255, 255, 255], [0.78, 255, 255, 255], [0.9, 255, 210, 31],
    [0.97, 255, 122, 0], [1, 225, 6, 0],
  ];
  function updateGears(data, state, settings) {
    if (!visible.gears || collapsed.gears) return;
    const carDef = isObj(data.carDef) ? data.carDef : {};

    const gearRaw = num(pick(state, ['gear', 'currentGear']));
    const gear = Number.isFinite(gearRaw) ? Math.round(gearRaw) : NaN;
    setText(gearsDigit, !Number.isFinite(gear) ? '--'
      : gear < 0 ? 'R' : gear === 0 ? 'N' : String(gear));
    setClass(gearsDigit, 'wa-reverse', gear < 0);

    let kmh = num(pick(state, ['speedKmh', 'speedKPH']));
    if (!Number.isFinite(kmh) && Number.isFinite(num(state.speed))) {
      kmh = num(state.speed) * 3.6;
    }
    if (!Number.isFinite(kmh)
      && Number.isFinite(num(state.vx)) && Number.isFinite(num(state.vz))) {
      kmh = Math.hypot(num(state.vx), num(state.vz)) * 3.6;
    }
    const units = str(pick(settings, ['units'])).toLowerCase();
    const mph = units.includes('mph') || units.includes('imperial') || units === 'mi';
    setText(gearsSpeedVal, Number.isFinite(kmh)
      ? String(Math.round(Math.abs(mph ? kmh * 0.621371 : kmh))) : '--');
    setText(gearsSpeedUnit, mph ? ' mph' : ' km/h');

    const redline = num(pick(carDef, ['redlineRpm', 'maxRpm'])
      ?? pick(state, ['redlineRpm', 'maxRpm']), 8000);
    const shiftRpm = num(pick(carDef, ['shiftRpm']) ?? pick(state, ['shiftRpm']),
      redline * 0.97);
    const rpm = num(pick(state, ['rpm', 'engineRpm', 'revs']));
    const rpmFrac = Number.isFinite(rpm) && shiftRpm > 0
      ? clamp(rpm / shiftRpm, 0, 1) : 0;
    const redlineFrac = Number.isFinite(rpm) && redline > 0
      ? clamp(rpm / redline, 0, 1.1) : 0;
    setText(gearsRpm, Number.isFinite(rpm) ? `${Math.round(rpm)} RPM` : '-- RPM');
    // 0.1% width steps keep the bar sweep smooth at HUD update rates.
    const wPct = Math.round(rpmFrac * 1000) / 10;
    setStyle(gearsBarFill, 'width', `${wPct}%`);
    setStyle(gearsBarFill, 'background', ramp(RPM_STOPS, rpmFrac));
    // Crisp redline flash above ~96% redline (matches HUD shift-light bar).
    const atShift = Number.isFinite(rpm) && redlineFrac >= 0.96
      && Number.isFinite(gear) && gear > 0;
    setClass(gearsBar, 'wa-flashbar', atShift);
    setClass(gearsDigit, 'wa-shift', atShift);

    // Boost: bar / psi / kPa depending on which field the producer sends;
    // bar scaled to a 2.0 bar gauge, psi to 29, kPa to 200.
    const boostBar = num(pick(state, ['boostBar', 'turboBoostBar']));
    const boostPsi = num(pick(state, ['boostPsi', 'turboBoostPsi']));
    const boostKpa = num(pick(state, ['boostKpa', 'turboBoostKpa']));
    const boostRaw = num(pick(state, ['boost', 'turboBoost']));
    let boostFrac = 0;
    let boostText = '--';
    if (Number.isFinite(boostBar)) {
      boostFrac = clamp(boostBar / 2, 0, 1); boostText = `${boostBar.toFixed(2)} bar`;
    } else if (Number.isFinite(boostPsi)) {
      boostFrac = clamp(boostPsi / 29, 0, 1); boostText = `${boostPsi.toFixed(1)} psi`;
    } else if (Number.isFinite(boostKpa)) {
      boostFrac = clamp(boostKpa / 200, 0, 1); boostText = `${Math.round(boostKpa)} kPa`;
    } else if (Number.isFinite(boostRaw)) {
      boostFrac = frac(boostRaw) || 0; boostText = `${Math.round(boostFrac * 100)}%`;
    }
    setStyle(gearsSubBars.boost.fill, 'width', `${Math.round(boostFrac * 100)}%`);
    setText(gearsSubBars.boost.val, boostText);

    // ERS battery charge + per-lap deployment allowance (0..1 or %).
    const ers = frac(pick(state, ['ersCharge', 'batteryCharge', 'ers', 'batteryPct', 'kersCharge']));
    setStyle(gearsSubBars.ers.fill, 'width',
      Number.isFinite(ers) ? `${Math.round(ers * 100)}%` : '0%');
    setText(gearsSubBars.ers.val,
      Number.isFinite(ers) ? `${Math.round(ers * 100)}%` : '--');
    const ersLap = frac(pick(state,
      ['ersLapAllowance', 'ersLapRemaining', 'lapEnergyRemaining', 'ersAllowance']));
    setStyle(gearsSubBars.ersLap.fill, 'width',
      Number.isFinite(ersLap) ? `${Math.round(ersLap * 100)}%` : '0%');
    setText(gearsSubBars.ersLap.val,
      Number.isFinite(ersLap) ? `${Math.round(ersLap * 100)}%` : '--');
  }

  // ---- input graph -----------------------------------------------------------
  const INPUT_HISTORY = 180; // ~6 s at the 30 Hz sample rate below
  const inputHist = { throttle: [], brake: [], clutch: [], steer: [] };
  let inputLastSample = 0;
  function updateInputs(data, state) {
    if (!visible.inputs || collapsed.inputs) return;
    const input = isObj(data.input) ? data.input
      : isObj(state.input) ? state.input : {};
    const read = (keys) => {
      const v = pick(input, keys);
      const w = v !== undefined ? v : pick(state, keys);
      return frac(w); // NaN when absent -> legend "--", trace holds 0
    };
    const throttle = read(['throttle', 'gas', 'accelerator']);
    const brake = read(['brake']);
    const clutch = read(['clutch']);
    let steer = num(pick(input, ['steer', 'steering']) ?? pick(state, ['steer', 'steering']));
    if (!Number.isFinite(steer) || Math.abs(steer) > 1.2) steer = NaN;
    else steer = clamp(steer, -1, 1);

    const legend = (key, v, isSteer) => setText(inputsLegend[key].span,
      `${inputsLegend[key].label} ${Number.isFinite(v)
        ? `${isSteer && v > 0 ? '+' : ''}${Math.round(v * 100)}%` : '--'}`);
    legend('throttle', throttle, false);
    legend('brake', brake, false);
    legend('clutch', clutch, false);
    legend('steer', steer, true);

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - inputLastSample < 33 && inputHist.throttle.length) return;
    inputLastSample = now;
    const push = (arr, v) => {
      arr.push(Number.isFinite(v) ? v : 0);
      if (arr.length > INPUT_HISTORY) arr.shift();
    };
    push(inputHist.throttle, throttle);
    push(inputHist.brake, brake);
    push(inputHist.clutch, clutch);
    push(inputHist.steer, steer);

    const ctx = inputsCanvas.getContext ? inputsCanvas.getContext('2d') : null;
    if (!ctx) return;
    const W = inputsCanvas.width;
    const H = inputsCanvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.14)';
    ctx.lineWidth = 1;
    for (const f of [0, 0.5, 1]) {
      const y = H - 4 - f * (H - 8);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    const trace = (arr, colour, centre) => {
      if (arr.length < 2) return;
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / (INPUT_HISTORY - 1)) * W
          + (INPUT_HISTORY - arr.length) / (INPUT_HISTORY - 1) * W;
        const y = centre
          ? H / 2 - v * (H / 2 - 4)
          : H - 4 - clamp(v, 0, 1) * (H - 8);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };
    trace(inputHist.steer, 'rgba(154,163,173,.8)', true);
    trace(inputHist.clutch, COL.blue, false);
    trace(inputHist.brake, COL.red, false);
    trace(inputHist.throttle, '#2ecc71', false);
  }

  // ---- batch 2 updates (round2 T5-A3) --------------------------------------
  // All bindings defensive: every field optional, unknown shapes degrade
  // to placeholders. Producer shapes verified against director.lapInfo /
  // director.standings / game._hudData (30 Dec 2026).

  // Lap-time normaliser: producers send ms (lastLapMs) or seconds
  // (lastLapTime in older shapes); a lap is never <10 s or >600 s.
  function lapMsOf(v) {
    const n = num(v);
    if (!Number.isFinite(n) || n <= 0) return NaN;
    return n < 600 ? n * 1000 : n;
  }
  function fmtDeltaMs(ms) {
    if (!Number.isFinite(ms)) return '—';
    return `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${(Math.abs(ms) / 1000).toFixed(3)}`;
  }
  function playerEntry(data) {
    const entries = Array.isArray(data.standings)
      ? data.standings.filter(isObj) : [];
    const idx = num(data.playerIndex, -1);
    return entries.find((e) => e.isPlayer === true)
      || (idx >= 0 ? entries.find((e) => num(e.index, -2) === idx) : undefined)
      || null;
  }
  function prettyMode(raw) {
    const s = str(isObj(raw) ? pick(raw, ['name', 'label', 'id']) : raw, '');
    return s ? s.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : '—';
  }

  // Lap History: accumulated locally when no history array is sent.
  const lapHistState = { laps: [], completed: NaN, lastMs: NaN };
  function updateLapHist(data, lapInfo) {
    if (!visible.laphist || collapsed.laphist) return;
    const currentMs = lapMsOf(pick(lapInfo,
      ['currentLapMs', 'currentLapTime', 'currentLap']));
    const lastMs = lapMsOf(pick(lapInfo, ['lastLapMs', 'lastLapTime', 'lastLap']));
    const bestMs = lapMsOf(pick(lapInfo, ['bestLapMs', 'bestLapTime', 'bestLap']));
    const theoMs = lapMsOf(pick(lapInfo, ['theoreticalBestMs', 'theoreticalBest']));
    const invalid = lapInfo.invalidLap === true || lapInfo.invalid === true;
    const pairs = [
      ['Current', Number.isFinite(currentMs) ? fmtLapTime(currentMs / 1000) : '—',
        invalid ? 'bad' : ''],
      ['Last', Number.isFinite(lastMs) ? fmtLapTime(lastMs / 1000) : '—'],
      ['Best', Number.isFinite(bestMs) ? fmtLapTime(bestMs / 1000) : '—',
        Number.isFinite(bestMs) && bestMs === lastMs ? 'good' : ''],
    ];
    if (Number.isFinite(theoMs)) {
      pairs.push(['Theo. best', fmtLapTime(theoMs / 1000)]);
    }
    renderKv(laphistHead, pairs);

    // Sector chips: live sector times vs best sectors when sent, else the
    // current sector number in the middle chip.
    const curSectors = Array.isArray(lapInfo.currentSectorsMs)
      ? lapInfo.currentSectorsMs : [];
    const bestSectors = Array.isArray(lapInfo.bestSectorsMs)
      ? lapInfo.bestSectorsMs : [];
    const sectorNo = num(lapInfo.sector);
    sectorChips.forEach((slot, i) => {
      const t = lapMsOf(curSectors[i]);
      const b = lapMsOf(bestSectors[i]);
      if (Number.isFinite(t)) {
        setText(slot.val, fmtLapTime(t / 1000));
        setStyle(slot.val, 'color',
          Number.isFinite(b) && t <= b ? '#2ecc71'
            : Number.isFinite(b) ? '#ff8c1a' : '#ffffff');
      } else if (!curSectors.length && Number.isFinite(sectorNo)
        && i === clamp(Math.round(sectorNo) - 1, 0, 2)) {
        // No sector times sent: mark the sector being driven.
        setText(slot.val, '▶');
        setStyle(slot.val, 'color', COL.yellow);
      } else {
        setText(slot.val, '—');
        setStyle(slot.val, 'color', '#ffffff');
      }
    });

    // History: producer array wins; otherwise accumulate lastLapMs as
    // completedLaps advances (reset when it goes backwards = new session).
    const provided = [lapInfo.lapHistory, lapInfo.history, data.lapHistory]
      .find((v) => Array.isArray(v) && v.length);
    let laps;
    if (provided) {
      laps = provided.map((entry, i) => {
        if (isObj(entry)) {
          return {
            lap: Math.round(num(pick(entry, ['lap', 'lapNumber']), i + 1)),
            ms: lapMsOf(pick(entry,
              ['ms', 'timeMs', 'lapTimeMs', 'time', 'lapTime', 'value'])),
            invalid: entry.invalid === true || entry.valid === false,
          };
        }
        return { lap: i + 1, ms: lapMsOf(entry), invalid: false };
      }).filter((l) => Number.isFinite(l.ms));
    } else {
      const completed = num(pick(lapInfo, ['completedLaps']),
        Number.isFinite(num(lapInfo.lap)) ? num(lapInfo.lap) - 1 : NaN);
      if (Number.isFinite(completed)
        && Number.isFinite(lapHistState.completed)
        && completed < lapHistState.completed) {
        lapHistState.laps = [];
        lapHistState.lastMs = NaN;
      }
      if (Number.isFinite(lastMs) && lastMs !== lapHistState.lastMs
        && Number.isFinite(completed) && completed >= 1
        && !lapHistState.laps.some((l) => l.lap === completed)) {
        lapHistState.laps.push({
          lap: completed, ms: lastMs,
          invalid: lapInfo.lastLapValid === false,
        });
        if (lapHistState.laps.length > 60) lapHistState.laps.shift();
      }
      if (Number.isFinite(completed)) lapHistState.completed = completed;
      if (Number.isFinite(lastMs)) lapHistState.lastMs = lastMs;
      laps = lapHistState.laps;
    }
    const recent = laps.slice(-8).reverse(); // most recent first
    laphistRows.forEach((slot, i) => {
      const l = recent[i];
      slot.row.hidden = !l;
      if (!l) return;
      setText(slot.lapNo, `L${l.lap}`);
      setText(slot.time, fmtLapTime(l.ms / 1000) + (l.invalid ? ' ✕' : ''));
      setClass(slot.time, 'wa-bad', l.invalid);
      const d = Number.isFinite(bestMs) ? l.ms - bestMs : NaN;
      setText(slot.delta, Number.isFinite(d)
        ? (Math.abs(d) < 0.5 ? 'BEST' : fmtDeltaMs(d)) : '—');
      setClass(slot.delta, 'wa-good', Number.isFinite(d) && Math.abs(d) < 0.5);
    });
    laphistEmpty.hidden = recent.length > 0;
  }

  function updateDeltaMini(data, lapInfo) {
    if (!visible.deltamini || collapsed.deltamini) return;
    let deltaMs = num(pick(lapInfo, ['deltaMs']) ?? pick(data, ['deltaMs']));
    if (!Number.isFinite(deltaMs)) {
      const raw = num(pick(lapInfo, ['delta']) ?? pick(data, ['delta']));
      // Bare `delta` is ms from the director, seconds from some hosts.
      if (Number.isFinite(raw)) deltaMs = Math.abs(raw) >= 20 ? raw : raw * 1000;
    }
    const bestMs = lapMsOf(pick(lapInfo, ['bestLapMs', 'bestLapTime']));
    const invalid = lapInfo.invalidLap === true || lapInfo.invalid === true;
    const outLap = lapInfo.outLap === true || lapInfo.awaitingStart === true;
    const ref = str(pick(lapInfo, ['deltaReference', 'reference']), 'best');
    if (!Number.isFinite(deltaMs) || outLap) {
      setText(deltaVal, '--.---');
      setStyle(deltaVal, 'color', COL.label);
      setText(deltaRef, outLap ? 'out lap' : `vs ${ref}`);
      setStyle(deltaFill, 'width', '0%');
    } else {
      const even = Math.abs(deltaMs) < 30;
      setText(deltaVal, fmtDeltaMs(deltaMs));
      setStyle(deltaVal, 'color', invalid ? COL.label
        : even ? '#ffffff' : deltaMs < 0 ? '#2ecc71' : '#ff5a5a');
      setText(deltaRef, invalid ? 'invalid lap' : `vs ${ref}`);
      const half = clamp(Math.abs(deltaMs) / 2000, 0, 1) * 50; // ±2 s scale
      setStyle(deltaFill, 'left', deltaMs < 0 ? '50%' : `${50 - half}%`);
      setStyle(deltaFill, 'width', `${half}%`);
      setStyle(deltaFill, 'background', invalid ? '#5a626c'
        : deltaMs < 0 ? '#2ecc71' : COL.red);
    }
    renderKv(deltaminiRows, [
      ['Predicted', Number.isFinite(bestMs) && Number.isFinite(deltaMs) && !outLap
        ? fmtLapTime((bestMs + deltaMs) / 1000) : '—'],
      ['Best', Number.isFinite(bestMs) ? fmtLapTime(bestMs / 1000) : '—'],
    ]);
  }

  function updateFuelErs(data, state, lapInfo, config) {
    if (!visible.fuelers || collapsed.fuelers) return;
    const carDef = isObj(data.carDef) ? data.carDef : {};
    const capacity = num(pick(config, ['fuelCapacity', 'fuelCapacityL'])
      ?? pick(carDef, ['fuelCapacityL', 'fuelCapacity', 'tankCapacityL']), 55);
    const fuelRaw = num(pick(state, ['fuel', 'fuelLitres', 'fuelLevel'])
      ?? pick(data, ['fuel']));
    const isFraction = Number.isFinite(fuelRaw) && fuelRaw <= 1;
    const litres = Number.isFinite(fuelRaw)
      ? (isFraction ? fuelRaw * capacity : fuelRaw) : NaN;
    const fuelFrac = Number.isFinite(litres) && capacity > 0
      ? clamp(litres / capacity, 0, 1) : NaN;
    const perLap = num(pick(config, ['fuelPerLap', 'consumptionPerLap'])
      ?? pick(lapInfo, ['fuelPerLap', 'fuelUsedPerLap'])
      ?? pick(state, ['fuelPerLap']));
    const lapsLeft = Number.isFinite(litres) && perLap > 0
      ? litres / perLap : NaN;
    renderKv(fuelersRows, [
      ['Fuel', Number.isFinite(litres) ? `${litres.toFixed(1)} l` : '—',
        Number.isFinite(litres) && litres <= 0.05 ? 'bad' : ''],
      ['Laps left', Number.isFinite(lapsLeft)
        ? `${Math.floor(lapsLeft)} laps` : '--',
        Number.isFinite(lapsLeft) && lapsLeft < 1 ? 'bad'
          : Number.isFinite(lapsLeft) && lapsLeft < 3 ? 'warn' : ''],
      ['Fuel / lap', perLap > 0 ? `${perLap.toFixed(2)} l` : '--'],
    ]);
    setStyle(fuelBarFill, 'width',
      Number.isFinite(fuelFrac) ? `${Math.round(fuelFrac * 100)}%` : '0%');
    setStyle(fuelBarFill, 'background',
      Number.isFinite(fuelFrac) && fuelFrac < 0.08 ? COL.red
        : Number.isFinite(fuelFrac) && fuelFrac < 0.18 ? '#ffb02e' : '#ffd23e');

    const ersObj = isObj(state.ers) ? state.ers
      : isObj(data.ers) ? data.ers : {};
    const charge = frac(pick(state,
      ['ersCharge', 'batteryCharge', 'ersChargePct', 'batteryPct', 'kersCharge'])
      ?? pick(ersObj, ['charge', 'batteryPct', 'battery', 'chargePct']));
    const lapAllow = frac(pick(state,
      ['ersLapAllowance', 'ersLapRemaining', 'lapEnergyRemaining'])
      ?? pick(ersObj, ['lapAllowance', 'lapRemaining', 'lapEnergyRemaining']));
    const deploy = pick(state, ['ersDeployment', 'mgukDelivery'])
      ?? pick(ersObj, ['deployment', 'delivery', 'mgukDelivery']);
    const recovery = pick(state, ['ersRecovery', 'mgukRecovery'])
      ?? pick(ersObj, ['recovery', 'mgukRecovery']);
    const ersMode = pick(state, ['ersMode', 'mguhMode'])
      ?? pick(ersObj, ['mode', 'mguhMode']);
    const hybrid = carDef.hybrid === true || carDef.ers === true
      || /hybrid|kers/i.test(str(carDef.engine) + ' ' + str(carDef.id))
      || Number.isFinite(charge) || Number.isFinite(lapAllow)
      || deploy !== undefined || recovery !== undefined || ersMode !== undefined;
    ersBars.charge.row.hidden = !hybrid;
    ersBars.lap.row.hidden = !hybrid;
    ersNote.hidden = hybrid;
    if (hybrid) {
      for (const [key, value] of [['charge', charge], ['lap', lapAllow]]) {
        setStyle(ersBars[key].fill, 'width',
          Number.isFinite(value) ? `${Math.round(value * 100)}%` : '0%');
        setText(ersBars[key].val,
          Number.isFinite(value) ? `${Math.round(value * 100)}%` : '--');
      }
      const level = (v) => {
        if (v === undefined || v === null) return null;
        const n = num(v);
        return Number.isFinite(n) ? String(Math.round(n)) : str(v, null);
      };
      const pairs = [];
      if (level(deploy) !== null) pairs.push(['Deployment', level(deploy)]);
      if (level(recovery) !== null) pairs.push(['Recovery', level(recovery)]);
      if (level(ersMode) !== null) pairs.push(['MGU-H mode', level(ersMode)]);
      renderKv(ersRows, pairs);
    } else {
      renderKv(ersRows, []);
    }
  }

  // Track Map mini: outline cached per track, redraw throttled to ~15 Hz.
  const trackMiniState = { key: '', pts: [], bounds: null, lastDraw: 0 };
  function trackOutlineOf(data) {
    const def = isObj(data.trackDef) ? data.trackDef
      : isObj(data.track) ? data.track : {};
    const raw = [def.controlPoints, def.outlinePoints, def.outline,
      data.controlPoints].find((v) => Array.isArray(v) && v.length >= 3);
    if (!raw) return { def, pts: [] };
    const key = `${str(def.id, str(def.name, 'track'))}:${raw.length}`
      + `:${JSON.stringify(raw[0])}:${JSON.stringify(raw[raw.length - 1])}`;
    if (key === trackMiniState.key) return { def, pts: trackMiniState.pts };
    let pts = raw.map((p) => (Array.isArray(p)
      ? [num(p[0]), num(p[1])]
      : [num(p && p.x), num(p && p.z)]))
      .filter(([x, z]) => Number.isFinite(x) && Number.isFinite(z));
    // Chaikin-smooth sparse control polygons; dense sampled centrelines
    // (e.g. Monza's 290 pts) are drawn as-is.
    for (let iter = 0; iter < 2 && pts.length >= 3 && pts.length < 60; iter++) {
      const next = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
        next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      pts = next;
    }
    trackMiniState.key = key;
    trackMiniState.pts = pts;
    trackMiniState.bounds = pts.length ? {
      minX: Math.min(...pts.map((p) => p[0])),
      maxX: Math.max(...pts.map((p) => p[0])),
      minZ: Math.min(...pts.map((p) => p[1])),
      maxZ: Math.max(...pts.map((p) => p[1])),
    } : null;
    return { def, pts };
  }
  function updateTrackMini(data, state) {
    if (!visible.trackmini || collapsed.trackmini) return;
    const { def, pts } = trackOutlineOf(data);
    const hasOutline = pts.length >= 3 && trackMiniState.bounds;
    trackCanvas.hidden = !hasOutline;
    trackEmpty.hidden = !!hasOutline;
    const lengthKm = num(pick(def, ['lengthKm']))
      || (num(pick(def, ['lengthM'])) > 0 ? num(def.lengthM) / 1000 : NaN);
    renderKv(trackRows, [[
      'Track',
      str(pick(def, ['shortName', 'name', 'id']), '—')
        + (Number.isFinite(lengthKm) ? ` · ${lengthKm.toFixed(2)} km` : ''),
    ]]);
    if (!hasOutline) return;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - trackMiniState.lastDraw < 66) return;
    trackMiniState.lastDraw = now;
    const ctx = trackCanvas.getContext && trackCanvas.getContext('2d');
    if (!ctx) return;
    const W = trackCanvas.width;
    const H = trackCanvas.height;
    const pad = 26;
    const b = trackMiniState.bounds;
    const scale = Math.min((W - pad * 2) / Math.max(1, b.maxX - b.minX),
      (H - pad * 2) / Math.max(1, b.maxZ - b.minZ));
    const ox = (W - (b.maxX - b.minX) * scale) / 2;
    const oy = (H - (b.maxZ - b.minZ) * scale) / 2;
    const sx = (x) => ox + (x - b.minX) * scale;
    const sy = (z) => oy + (z - b.minZ) * scale; // north-up: +z is south
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath();
    pts.forEach(([x, z], i) => {
      if (i === 0) ctx.moveTo(sx(x), sy(z));
      else ctx.lineTo(sx(x), sy(z));
    });
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = '#d8dce2';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Start/finish tick at the first outline point.
    ctx.beginPath();
    ctx.arc(sx(pts[0][0]), sy(pts[0][1]), 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    const dots = (Array.isArray(data.positions) && data.positions.length
      ? data.positions
      : Array.isArray(data.standings) ? data.standings : [])
      .filter((p) => isObj(p) && Number.isFinite(num(p.x))
        && Number.isFinite(num(p.z)));
    const drawDot = (x, z, isPlayer, inPit) => {
      ctx.beginPath();
      ctx.arc(sx(x), sy(z), isPlayer ? 8 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = isPlayer ? COL.red : inPit ? '#5a626c' : '#ffffff';
      ctx.fill();
      if (isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    };
    for (const p of dots) {
      if (!p.isPlayer) drawDot(num(p.x), num(p.z), false, p.inPit === true);
    }
    const me = dots.find((p) => p.isPlayer);
    if (me) drawDot(num(me.x), num(me.z), true, false);
    else if (Number.isFinite(num(state.x)) && Number.isFinite(num(state.z))) {
      drawDot(num(state.x), num(state.z), true, false);
    }
  }

  function updateChatFlags(data, lapInfo) {
    if (!visible.chatflags || collapsed.chatflags) return;
    const me = playerEntry(data);
    const flagRaw = str(pick(lapInfo, ['sessionFlag', 'flag'])
      ?? pick(data, ['flag', 'sessionFlag'])
      ?? (me ? me.flag : undefined)).toLowerCase();
    const penaltyText = typeof lapInfo.penalty === 'string'
      ? lapInfo.penalty : '';
    const penaltyOn = lapInfo.penaltyActive === true || penaltyText !== ''
      || num(lapInfo.penaltySec, 0) > 0;
    const warnings = Math.round(num(lapInfo.warnings, 0));
    const sector = num(pick(lapInfo, ['flagSector', 'sector']));
    let chip = '#00c853';
    let text = 'Green — racing';
    if (lapInfo.disqualified === true || flagRaw === 'black') {
      chip = '#111111'; text = 'Black flag — disqualified';
    } else if (lapInfo.wrongWay === true) {
      chip = COL.red; text = 'Wrong way!';
    } else if (penaltyOn) {
      chip = COL.red;
      text = penaltyText || str(lapInfo.penaltyReason, 'Penalty')
        + (num(lapInfo.penaltySec, 0) > 0
          ? ` — ${num(lapInfo.penaltySec).toFixed(1)} s` : '');
    } else if (flagRaw === 'yellow') {
      chip = COL.yellow;
      text = 'Yellow flag' + (Number.isFinite(sector)
        ? ` — sector ${Math.round(sector)}` : '');
    } else if (flagRaw === 'blue') {
      chip = COL.blue; text = 'Blue flag — faster car behind';
    } else if (flagRaw === 'white') {
      chip = '#f5f5f5'; text = 'White flag — slow car ahead';
    } else if (flagRaw === 'chequered' || flagRaw === 'checkered'
      || lapInfo.finished === true) {
      chip = 'repeating-conic-gradient(#f5f5f5 0% 25%,#111 0% 50%) 0 0/11px 11px';
      text = 'Chequered flag — finished';
    } else if (lapInfo.finalLap === true) {
      chip = '#f5f5f5'; text = 'Final lap';
    } else if (lapInfo.invalidLap === true || lapInfo.invalid === true) {
      chip = '#ff8c1a'; text = 'Lap invalid — track limits';
    }
    if (warnings > 0 && !penaltyOn) {
      text += ` · ${warnings} warning${warnings > 1 ? 's' : ''}`;
    }
    setStyle(flagChip, 'background', chip);
    setText(flagText, text);

    const rawMsgs = [data.chat, data.messages, data.chatLog, data.state?.chat]
      .find((v) => Array.isArray(v));
    const msgs = (rawMsgs || []).map((m) => {
      if (typeof m === 'string') return { name: '', text: m, system: true };
      if (!isObj(m)) return null;
      return {
        name: str(pick(m, ['name', 'from', 'author', 'driver'])),
        text: str(pick(m, ['text', 'message', 'msg'])),
        system: m.system === true,
      };
    }).filter((m) => m && m.text);
    // Host banner message (game.message) as a system line, if not already
    // the last chat entry.
    const banner = typeof data.message === 'string' ? data.message
      : isObj(data.message) ? str(pick(data.message, ['text', 'message'])) : '';
    if (banner && (!msgs.length || msgs[msgs.length - 1].text !== banner)) {
      msgs.push({ name: '', text: banner, system: true });
    }
    const recent = msgs.slice(-6);
    chatRows.forEach((slot, i) => {
      const m = recent[i];
      slot.row.hidden = !m;
      if (!m) return;
      setText(slot.name, m.name ? `${m.name}:` : '');
      setText(slot.text, m.text);
      setClass(slot.row, 'wa2-system', m.system || !m.name);
    });
    chatEmpty.hidden = recent.length > 0;
  }

  function updateSetupInfo(data, state, config, settings) {
    if (!visible.setupinfo || collapsed.setupinfo) return;
    const carDef = isObj(data.carDef) ? data.carDef : {};
    const assists = isObj(data.assists) ? data.assists
      : isObj(settings.assists) ? settings.assists
        : isObj(config.assists) ? config.assists : {};
    const pairs = [];
    const push = (label, value) => {
      if (value !== null && value !== undefined && value !== '') {
        pairs.push([label, String(value)]);
      }
    };
    const onOff = (v) => (typeof v === 'boolean' ? (v ? 'On' : 'Off') : null);
    const modeOf = (mode, bool, level) => {
      const base = str(mode) || onOff(bool);
      if (!base) return null;
      const pretty = base.charAt(0).toUpperCase() + base.slice(1);
      return Number.isFinite(num(level))
        ? `${pretty} · lvl ${Math.round(num(level))}` : pretty;
    };
    push('Car', str(pick(carDef, ['name', 'label', 'id'])) || null);
    push('Class', str(pick(carDef, ['class', 'carClass'])) || null);
    push('Drivetrain', str(carDef.drivetrain) || null);
    push('Compound', str(pick(state, ['compound', 'tyreCompound'])
      ?? pick(config, ['compound', 'tyreCompound'])) || null);
    const fuelLoad = num(pick(config, ['fuelLoad', 'startFuel', 'fuelLitres']));
    if (Number.isFinite(fuelLoad)) push('Fuel load', `${fuelLoad.toFixed(1)} l`);
    push('ABS', modeOf(assists.absMode, assists.abs,
      pick(state, ['absLevel']) ?? assists.absLevel));
    push('TC', modeOf(assists.tcMode, assists.tc,
      pick(state, ['tcLevel']) ?? assists.tcLevel));
    const bias = num(pick(state, ['brakeBias', 'brakeBalance'])
      ?? pick(assists, ['brakeBalance', 'bb', 'brakeBias']));
    if (Number.isFinite(bias)) {
      push('Brake bias (F)',
        `${(bias <= 1 ? bias * 100 : bias).toFixed(1)}%`);
    }
    push('Auto gear', onOff(assists.autoGear));
    push('Auto clutch', onOff(assists.autoClutch));
    push('Ideal line', onOff(assists.idealLine));
    const stability = frac(assists.stability);
    if (Number.isFinite(stability)) {
      push('Stability', `${Math.round(stability * 100)}%`);
    }
    const dmg = frac(assists.damage);
    if (Number.isFinite(dmg)) push('Damage', `${Math.round(dmg * 100)}%`);
    if (Number.isFinite(num(assists.tyreWear))) {
      push('Tyre wear', `${num(assists.tyreWear)}×`);
    }
    if (Number.isFinite(num(assists.slipstream))) {
      push('Slipstream', `${num(assists.slipstream)}×`);
    }
    renderKv(setupRows, pairs.slice(0, 12));
    setupEmpty.hidden = pairs.length > 0;
  }

  function updateRaceInfo(data, lapInfo, config, settings) {
    if (!visible.raceinfo || collapsed.raceinfo) return;
    const carDef = isObj(data.carDef) ? data.carDef : {};
    const trackDef = isObj(data.trackDef) ? data.trackDef
      : isObj(data.track) ? data.track : {};
    const entries = Array.isArray(data.standings)
      ? data.standings.filter(isObj) : [];
    const me = playerEntry(data);
    const pairs = [];
    const push = (label, value) => {
      if (value !== null && value !== undefined && value !== '') {
        pairs.push([label, String(value)]);
      }
    };
    push('Mode', prettyMode(data.mode ?? pick(config, ['mode', 'sessionType'])));
    push('Track', str(pick(trackDef, ['name', 'shortName', 'id'])) || null);
    const lengthKm = num(pick(trackDef, ['lengthKm']))
      || (num(pick(trackDef, ['lengthM'])) > 0
        ? num(trackDef.lengthM) / 1000 : NaN);
    if (Number.isFinite(lengthKm)) push('Length', `${lengthKm.toFixed(3)} km`);
    push('Car', str(pick(carDef, ['name', 'label', 'id'])) || null);
    const field = entries.length
      || (Number.isFinite(num(config.opponents))
        ? Math.round(num(config.opponents)) + 1 : NaN);
    if (Number.isFinite(field) && field > 0) push('Field', `${field} cars`);
    const lap = num(pick(lapInfo, ['lap', 'currentLap']));
    const totalLaps = num(pick(lapInfo, ['totalLaps'])
      ?? pick(config, ['laps', 'totalLaps']));
    if (Number.isFinite(lap)) {
      push('Lap', `${Math.max(1, Math.round(lap))}`
        + (Number.isFinite(totalLaps) && totalLaps > 0 && totalLaps < 900
          ? ` / ${Math.round(totalLaps)}` : ''));
    }
    if (Number.isFinite(num(config.qualiMinutes))
      && /quali/i.test(str(data.mode ?? config.mode))) {
      push('Session', `${Math.round(num(config.qualiMinutes))} min`);
    }
    const position = num(me ? me.position : lapInfo.position);
    if (Number.isFinite(position)) {
      push('Position', `P${Math.round(position)}`
        + (entries.length ? ` / ${entries.length}` : ''));
    }
    // Gaps: player's interval to the car ahead; car behind's interval.
    const sorted = entries.slice().sort((a, b) =>
      num(a.position, Infinity) - num(b.position, Infinity));
    const at = me ? sorted.indexOf(me) : -1;
    const gapText = (sec) => (Number.isFinite(sec)
      ? `${sec >= 0 ? '+' : '−'}${Math.abs(sec).toFixed(3)}` : null);
    if (at > 0) {
      push('Gap ahead', gapText(num(pick(me, ['intervalSec', 'interval']))));
    } else if (at === 0) {
      push('Gap ahead', 'Leader');
    }
    if (at >= 0 && sorted[at + 1]) {
      push('Gap behind',
        gapText(num(pick(sorted[at + 1], ['intervalSec', 'interval']))));
    }
    const weather = str(pick(config, ['weatherPreset', 'weather'])
      ?? pick(settings, ['weather']));
    const clock = pick(config, ['timeClock', 'timeOfDay']);
    const conditions = [weather, typeof clock === 'string' ? clock
      : Number.isFinite(num(clock))
        ? `${String(Math.floor(num(clock))).padStart(2, '0')}:`
          + `${String(Math.round((num(clock) % 1) * 60)).padStart(2, '0')}`
        : '']
      .filter(Boolean).join(' · ');
    push('Conditions', conditions || null);
    if (Number.isFinite(num(config.ambientC))) {
      push('Ambient', `${Math.round(num(config.ambientC))} °C`
        + (str(config.gripPreset) ? ` · grip ${str(config.gripPreset)}` : ''));
    }
    if (Number.isFinite(num(config.aiStrength))) {
      push('AI', `${Math.round(num(config.aiStrength))}%`
        + (Number.isFinite(num(config.aiAggression))
          ? ` · agg ${Math.round(num(config.aiAggression))}%` : ''));
    }
    push('Penalties', str(config.penalties) || null);
    renderKv(raceRows, pairs.slice(0, 12));
  }

  // ---- G-Meter (stock A11) ---------------------------------------------------
  const GM_RANGE = 2.0; // outer ring = 2.0 G; rings every 0.5 G
  const gmState = {
    lat: 0, long: 0, has: false,
    peak: 0, peakLat: 0, peakLong: 0, peakAt: 0, peakKnown: false,
    lastT: 0, trail: [],
  };
  function gmClock() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now() : Date.now();
  }
  function gmFmt(v, signed) {
    if (!Number.isFinite(v)) return '--';
    const sign = v < 0 ? '−' : (signed && v > 0 ? '+' : '');
    return `${sign}${Math.abs(v).toFixed(2)} G`;
  }
  function gmResetPeak() {
    gmState.peak = gmState.has ? Math.hypot(gmState.lat, gmState.long) : 0;
    gmState.peakLat = gmState.has ? gmState.lat : 0;
    gmState.peakLong = gmState.has ? gmState.long : 0;
    gmState.peakAt = gmClock();
    gmState.peakKnown = gmState.has;
    setText(gmeterVals.peak, gmState.peakKnown ? gmFmt(gmState.peak, false) : '--');
    gmDraw();
  }
  function gmDraw() {
    const ctx = gmeterCanvas.getContext && gmeterCanvas.getContext('2d');
    if (!ctx) return;
    const W = gmeterCanvas.width;
    const H = gmeterCanvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const R = Math.min(W, H) / 2 - 20;
    const px = (lat) => cx + clamp(lat / GM_RANGE, -1, 1) * R;
    const py = (lon) => cy - clamp(lon / GM_RANGE, -1, 1) * R; // +gLong = accelerating forward (up)
    ctx.clearRect(0, 0, W, H);
    // Dark disc.
    ctx.beginPath();
    ctx.arc(cx, cy, R + 13, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0f13';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.stroke();
    // Concentric 0.5G rings + labels (backing-store pixels: ~1.84x CSS).
    ctx.font = '700 21px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (let g = 0.5; g <= GM_RANGE + 1e-9; g += 0.5) {
      const r = (g / GM_RANGE) * R;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = g === GM_RANGE ? '#4a535e' : '#3a4149';
      ctx.lineWidth = g === 1 || g === 2 ? 2.5 : 2;
      ctx.stroke();
      const lx = cx + r * Math.SQRT1_2 + 3;
      const ly = cy - r * Math.SQRT1_2 - 2;
      ctx.fillStyle = g === GM_RANGE ? '#9aa3ad' : '#6f7b88';
      ctx.fillText(`${g.toFixed(1)}G`, lx, ly);
    }
    // Crosshairs + 0.5G ticks.
    ctx.strokeStyle = 'rgba(255,255,255,.11)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
    ctx.stroke();
    for (let g = 0.5; g <= GM_RANGE + 1e-9; g += 0.5) {
      const d = (g / GM_RANGE) * R;
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - d); ctx.lineTo(cx + 4, cy - d);
      ctx.moveTo(cx - 4, cy + d); ctx.lineTo(cx + 4, cy + d);
      ctx.moveTo(cx - d, cy - 4); ctx.lineTo(cx - d, cy + 4);
      ctx.moveTo(cx + d, cy - 4); ctx.lineTo(cx + d, cy + 4);
      ctx.stroke();
    }
    // Latched peak ring (amber) at the peak-hold point.
    if (gmState.peakKnown && gmState.peak > 0.015) {
      const kx = px(gmState.peakLat);
      const ky = py(gmState.peakLong);
      ctx.beginPath();
      ctx.arc(kx, ky, 17, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,210,31,.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(kx, ky, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd21f';
      ctx.fill();
    }
    if (!gmState.has) {
      ctx.fillStyle = '#6f7b88';
      ctx.font = '700 25px "Arial Narrow", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NO G DATA', cx, cy + R * 0.62);
      return;
    }
    // White -> red fading trail of recent smoothed samples.
    const trail = gmState.trail;
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        const f = i / (trail.length - 1);
        ctx.beginPath();
        ctx.moveTo(px(a.lat), py(a.long));
        ctx.lineTo(px(b.lat), py(b.long));
        ctx.strokeStyle = f > 0.78
          ? `rgba(225,6,0,${(0.25 + f * 0.65).toFixed(3)})`
          : `rgba(255,255,255,${(0.12 + f * 0.5).toFixed(3)})`;
        ctx.lineWidth = 2 + f * 3.5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
    // Live dot: white core with red glow.
    const dx = px(gmState.lat);
    const dy = py(gmState.long);
    ctx.save();
    ctx.shadowColor = 'rgba(255,70,60,.95)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(dx, dy, 11.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(dx, dy, 5.4, 0, Math.PI * 2);
    ctx.fillStyle = COL.red;
    ctx.fill();
  }
  function updateGmeter(state) {
    if (!visible.gmeter || collapsed.gmeter) return;
    const rawLat = num(pick(state, ['gLat', 'latG', 'gForceLat']));
    const rawLong = num(pick(state, ['gLong', 'gLon', 'longG', 'lonG', 'gForceLong']));
    const hasLat = Number.isFinite(rawLat);
    const hasLong = Number.isFinite(rawLong);
    const now = gmClock();
    const dt = gmState.lastT > 0 ? clamp((now - gmState.lastT) / 1000, 0, 0.25) : 1 / 60;
    gmState.lastT = now;
    if (!hasLat && !hasLong) {
      // Missing / NaN telemetry: keep the latched peak, blank the live readout.
      gmState.has = false;
      gmState.trail.length = 0;
      setText(gmeterVals.lat, '--');
      setText(gmeterVals.long, '--');
      setText(gmeterVals.peak, gmState.peakKnown ? gmFmt(gmState.peak, false) : '--');
      gmDraw();
      return;
    }
    const lat = hasLat ? rawLat : 0;
    const lon = hasLong ? rawLong : 0;
    // Exponential smoothing (time-based; ~70 ms lag) keeps the dot readable.
    const alpha = 1 - Math.exp(-dt / 0.07);
    if (!gmState.has) {
      gmState.lat = lat; gmState.long = lon;
    } else {
      gmState.lat += (lat - gmState.lat) * alpha;
      gmState.long += (lon - gmState.long) * alpha;
    }
    gmState.has = true;
    gmState.trail.push({ lat: gmState.lat, long: gmState.long });
    if (gmState.trail.length > 26) gmState.trail.shift();
    // Peak latch: hold 3 s after the high-water mark, then decay slowly
    // toward the current magnitude; Reset / double-click clears immediately.
    const mag = Math.hypot(gmState.lat, gmState.long);
    if (!gmState.peakKnown || mag >= gmState.peak) {
      gmState.peak = mag;
      gmState.peakLat = gmState.lat;
      gmState.peakLong = gmState.long;
      gmState.peakAt = now;
      gmState.peakKnown = true;
    } else if (now - gmState.peakAt > 3000) {
      gmState.peak = Math.max(mag, gmState.peak - 0.08 * dt);
      if (gmState.peak <= mag + 1e-4) {
        gmState.peak = mag;
        gmState.peakLat = gmState.lat;
        gmState.peakLong = gmState.long;
        gmState.peakAt = now;
      } else {
        const pm = Math.hypot(gmState.peakLat, gmState.peakLong);
        if (pm > 1e-6) {
          const k = gmState.peak / pm;
          gmState.peakLat *= k;
          gmState.peakLong *= k;
        }
      }
    }
    setText(gmeterVals.lat, gmFmt(gmState.lat, true));
    setText(gmeterVals.long, gmFmt(gmState.long, true));
    setText(gmeterVals.peak, gmFmt(gmState.peak, false));
    gmDraw();
  }
  // Reset controls: button + double-click on the plot.
  gmeterReset.addEventListener('click', (ev) => {
    if (ev && ev.preventDefault) ev.preventDefault();
    if (ev && ev.stopPropagation) ev.stopPropagation();
    gmResetPeak();
  });
  gmeterCanvas.addEventListener('dblclick', (ev) => {
    if (ev && ev.preventDefault) ev.preventDefault();
    gmResetPeak();
  });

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
    updateGears(d, state, settings);
    updateInputs(d, state);
    updateLapHist(d, lapInfo);
    updateDeltaMini(d, lapInfo);
    updateFuelErs(d, state, lapInfo, config);
    updateTrackMini(d, state);
    updateChatFlags(d, lapInfo);
    updateSetupInfo(d, state, config, settings);
    updateRaceInfo(d, lapInfo, config, settings);
    updateGmeter(state);
  }

  function unmount() {
    if (!mounted) return;
    mounted = false;
    bar.removeEventListener('click', onBarClick);
    for (const [head, onClick, onDblClick, onPointerDown] of headHandlers) {
      head.removeEventListener('click', onClick);
      head.removeEventListener('dblclick', onDblClick);
      head.removeEventListener('pointerdown', onPointerDown);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', onDragMove);
      window.removeEventListener('pointerup', onDragEnd);
      window.removeEventListener('pointercancel', onDragEnd);
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(toastTimer);
    }
    barWrap.remove();
    toast.remove();
    root.remove();
    cache.clear();
    styleCache.clear();
    prevPositions.clear();
    // The shared <style> stays: it is injected once per page by design.
  }

  update({}); // paint placeholders immediately
  return {
    element: root, update, unmount, toggleApp, setDesktop, setHudHidden,
    resetLayout, applySettings, getDesktop: () => desktop + 1,
    isHudHidden: () => hudHidden,
  };
}

export default createApps;

// ============================================================================
// Quick-pit menu app (round2 T6-A5) — appended section, self-contained.
//
// AC1 clone target (recon/hud/flags-penalties-pit-ers-deep.md §3.1): opened
// automatically in the pit lane, also usable on-track; ↑↓ select, ←→ change,
// vanishes on pit-lane exit. Verbatim rows: PRESETS 1/2/3, ADD LITERS,
// COMPOUND (NO CHANGE or a compound), PRESSURE LF/RF/LR/RR (psi),
// REPAIR BODY/SUSPENSION/ENGINE (NO/YES). Geometry per recon §1 [WEB-AC]:
// x=4%, y=28%, w≈325px, rows ≈28px. No driver swap / brake change / tyre
// sets (those are ACC, explicitly not imported).
//
//   import { createQuickPitApp } from './apps.js';
//   const quickPit = createQuickPitApp({
//     presets: [cfg1, cfg2, cfg3],        // optional partial configs
//     compounds: ['slickS', 'slickM'],    // optional; NO CHANGE is prepended
//     onChange: (config, meta) => {},     // every edit / preset switch
//     onConfirm: (config) => {},          // Enter
//   });
//   document.body.appendChild(quickPit.element);
//   quickPit.update(data); // same shape as createApps().update(data):
//                          // { state, standings, playerIndex, carDef, ... }
//                          // auto-shows when a pit-lane state is reported
//                          // (inPit / inPitLane / surface==='pit'), and
//                          // auto-hides again on pit-lane exit.
//   quickPit.getConfig();  // current config object (see qpConfigOf below)
//   quickPit.open(); quickPit.close(); quickPit.toggle(); quickPit.unmount();
//
// Config object emitted via onChange/onConfirm and bubbling CustomEvents
// 'web-ac:quick-pit-change' / 'web-ac:quick-pit-confirm' (detail = config):
//   { preset: 1|2|3, addLitres, addLiters, fuelToAddL,   // aliases, litres
//     compound: id|null, compoundLabel, changeTyres,
//     pressuresPsi: { lf, rf, lr, rr }, pressures: { LF, RF, LR, RR },
//     repair: { body, suspension, engine }, estimatedStopSec }
// Edits amend the active preset's working copy (AC behaviour), so switching
// 1→2→1 keeps preset 1 as edited. Keyboard: ↑↓ select, ←→ change
// (Shift = coarse step), 1/2/3 pick preset, Enter confirm, Esc close,
// KeyM toggles on-track (opts.toggleKey, null disables; arrows are only
// captured while the menu is open, so driving bindings are untouched when
// closed). Mouse: click a row to select, ‹ › to change, chips for presets.
// Unique ids/classes throughout (wa-qp-*, web-ac-quickpit-style) so this
// section cannot collide with the app stack above or parallel appends.

export const QUICK_PIT_COMPOUNDS = [
  // Ids match src/physics/tyres.js TYRE_COMPOUNDS keys.
  { id: 'street', label: 'STREET' },
  { id: 'semi', label: 'SEMI-SLICK' },
  { id: 'slickS', label: 'SLICK SOFT' },
  { id: 'slickM', label: 'SLICK MEDIUM' },
  { id: 'slickH', label: 'SLICK HARD' },
  { id: 'formula', label: 'FORMULA' },
  { id: 'wet', label: 'WET' },
];

export const QUICK_PIT_DEFAULT_PRESETS = [
  // 1: splash-and-go. 2: full service. 3: wet + full repair.
  { addLitres: 10, compound: null,
    pressuresPsi: { lf: 27, rf: 27, lr: 27, rr: 27 },
    repair: { body: false, suspension: false, engine: false } },
  { addLitres: 40, compound: 'slickM',
    pressuresPsi: { lf: 27, rf: 27, lr: 27, rr: 27 },
    repair: { body: true, suspension: false, engine: false } },
  { addLitres: 40, compound: 'wet',
    pressuresPsi: { lf: 30, rf: 30, lr: 30, rr: 30 },
    repair: { body: true, suspension: true, engine: true } },
];

const QP_STYLE_ID = 'web-ac-quickpit-style';
const QP_CSS = `
.wa-qp{position:fixed;left:4%;top:28%;width:min(325px,88vw);z-index:45;
  background:${COL.panel};border:1px solid ${COL.border};border-radius:6px;
  overflow:hidden;backdrop-filter:blur(6px);box-shadow:0 6px 24px rgba(0,0,0,.55);
  color:${COL.text};pointer-events:auto;
  font-family:"Arial Narrow","Segoe UI Condensed","Helvetica Neue",Arial,sans-serif;
  font-size:13px;line-height:1.35;-webkit-user-select:none;user-select:none}
.wa-qp[hidden]{display:none!important}
.wa-qp *{box-sizing:border-box}
.wa-qp-head{display:flex;align-items:center;gap:6px;background:${COL.title};
  font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;
  padding:6px 9px}
.wa-qp-head::before{content:"";width:9px;height:9px;border-radius:2px;
  background:${COL.red};flex:0 0 auto}
.wa-qp-head .wa-qp-est{margin-left:auto;color:${COL.yellow};
  font-variant-numeric:tabular-nums;letter-spacing:.06em}
.wa-qp-body{padding:5px 6px 6px}
.wa-qp-sec{color:${COL.label};font-size:9px;font-weight:800;letter-spacing:.16em;
  text-transform:uppercase;padding:5px 6px 2px}
.wa-qp-row{display:flex;align-items:center;gap:6px;min-height:28px;
  padding:2px 6px;border-radius:3px;cursor:pointer;font-variant-numeric:tabular-nums}
.wa-qp-row.wa-qp-sel{background:rgba(255,210,31,.16);
  box-shadow:inset 3px 0 0 ${COL.yellow}}
.wa-qp-label{flex:1;font-weight:700;letter-spacing:.08em;text-transform:uppercase;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wa-qp-row.wa-qp-sel .wa-qp-label{color:#fff}
.wa-qp-val{min-width:86px;text-align:right;font-weight:800;white-space:nowrap}
.wa-qp-val.wa-qp-yes{color:${COL.yellow}}
.wa-qp-arrow{appearance:none;border:0;background:transparent;color:${COL.label};
  font:inherit;font-size:15px;font-weight:800;line-height:1;padding:2px 3px;
  cursor:pointer;border-radius:3px}
.wa-qp-arrow:hover{color:#fff;background:rgba(255,255,255,.14)}
.wa-qp-chips{display:flex;gap:5px}
.wa-qp-chip{appearance:none;border:1px solid rgba(255,255,255,.2);border-radius:4px;
  background:rgba(255,255,255,.05);color:${COL.label};font:inherit;font-weight:800;
  min-width:34px;padding:3px 0;cursor:pointer}
.wa-qp-chip:hover{color:#fff;background:rgba(255,255,255,.14)}
.wa-qp-chip[aria-pressed="true"]{background:${COL.red};border-color:${COL.red};color:#fff}
.wa-qp-foot{color:${COL.label};font-size:10px;letter-spacing:.05em;
  padding:5px 9px 7px;border-top:1px solid rgba(255,255,255,.08)}
@media (max-width:720px){.wa-qp{left:3%;top:22%;font-size:12px}}
`;

let qpInstanceSeq = 0;

export function createQuickPitApp(opts = {}) {
  const options = isObj(opts) ? opts : {};
  const uid = `wa-qp-${++qpInstanceSeq}`;
  if (typeof document !== 'undefined' && !document.getElementById(QP_STYLE_ID)) {
    const style = document.createElement('style');
    style.id = QP_STYLE_ID;
    style.textContent = QP_CSS;
    document.head.appendChild(style);
  }

  const autoShow = options.autoShow !== false;
  const toggleKey = options.toggleKey === undefined ? 'KeyM' : options.toggleKey;
  let maxAddLitres = clamp(num(options.maxAddLitres, 120), 0, 999);
  const maxAddFixed = Number.isFinite(num(options.maxAddLitres));
  const pressureMin = clamp(num(options.pressureMinPsi, 10), 1, 60);
  const pressureMax = Math.max(pressureMin,
    clamp(num(options.pressureMaxPsi, 45), pressureMin, 80));

  // ---- compounds -----------------------------------------------------------
  function qpNormaliseCompounds(list) {
    const out = [];
    const seen = new Set();
    const push = (id, label) => {
      const key = id === null ? '' : String(id).toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ id, label });
    };
    if (options.includeNoChange !== false) push(null, 'NO CHANGE');
    for (const c of Array.isArray(list) ? list : []) {
      if (typeof c === 'string' && c.trim()) {
        if (/^no[ _-]?change$/i.test(c.trim())) push(null, 'NO CHANGE');
        else push(c.trim(), c.trim().toUpperCase());
      } else if (isObj(c) && (c.id !== undefined || c.label || c.name)) {
        const id = c.id === undefined || c.id === null ? null : String(c.id);
        push(id, str(c.label ?? c.name, id === null ? 'NO CHANGE' : id).toUpperCase());
      }
    }
    if (!out.length) push(null, 'NO CHANGE');
    return out;
  }
  let compounds = qpNormaliseCompounds(
    Array.isArray(options.compounds) ? options.compounds : QUICK_PIT_COMPOUNDS);
  let compoundsSig = compounds.map((c) => String(c.id)).join('|');

  function qpCompoundEntry(id) {
    if (id === null || id === undefined) {
      return compounds.find((c) => c.id === null) || { id: null, label: 'NO CHANGE' };
    }
    const hit = compounds.find(
      (c) => c.id !== null && String(c.id).toLowerCase() === String(id).toLowerCase());
    return hit || { id: String(id), label: String(id).toUpperCase() };
  }

  // ---- config normalisation --------------------------------------------------
  function qpPressuresOf(src, base) {
    const out = { ...base };
    if (Array.isArray(src)) {
      ['lf', 'rf', 'lr', 'rr'].forEach((k, i) => {
        if (Number.isFinite(num(src[i]))) out[k] = num(src[i]);
      });
    } else if (isObj(src)) {
      const aliases = {
        lf: ['lf', 'LF', 'fl', 'FL', 'frontLeft'],
        rf: ['rf', 'RF', 'fr', 'FR', 'frontRight'],
        lr: ['lr', 'LR', 'rl', 'RL', 'rearLeft'],
        rr: ['rr', 'RR', 'rr2', 'rearRight'],
      };
      for (const k of ['lf', 'rf', 'lr', 'rr']) {
        const v = num(pick(src, aliases[k]));
        if (Number.isFinite(v)) out[k] = v;
      }
    }
    for (const k of ['lf', 'rf', 'lr', 'rr']) {
      out[k] = Math.round(clamp(num(out[k], 27), pressureMin, pressureMax) * 10) / 10;
    }
    return out;
  }

  function qpBool(v, fallback) {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') {
      if (/^(yes|true|on|1)$/i.test(v.trim())) return true;
      if (/^(no|false|off|0)$/i.test(v.trim())) return false;
    }
    if (typeof v === 'number' && Number.isFinite(v)) return v !== 0;
    return fallback;
  }

  // Merge a partial config onto `base`; unknown/junk fields degrade safely.
  function qpNormaliseConfig(partial, base) {
    const p = isObj(partial) ? partial : {};
    const out = {
      addLitres: base.addLitres,
      compound: base.compound,
      pressuresPsi: { ...base.pressuresPsi },
      repair: { ...base.repair },
    };
    const litres = num(pick(p, ['addLitres', 'addLiters', 'fuelToAddL',
      'fuelLitres', 'fuelLiters', 'addFuelL', 'addFuel']));
    if (Number.isFinite(litres)) {
      out.addLitres = Math.round(clamp(litres, 0, maxAddLitres));
    }
    if ('compound' in p || 'tyreCompound' in p || 'tireCompound' in p) {
      const raw = pick(p, ['compound', 'tyreCompound', 'tireCompound']);
      out.compound = raw === null || raw === undefined
        || (typeof raw === 'string' && /^no[ _-]?change$/i.test(raw.trim()))
        ? null : qpCompoundEntry(raw).id;
    }
    out.pressuresPsi = qpPressuresOf(
      pick(p, ['pressuresPsi', 'pressures', 'tyrePressuresPsi']), out.pressuresPsi);
    const rep = pick(p, ['repair', 'repairs']);
    if (isObj(rep)) {
      out.repair.body = qpBool(pick(rep, ['body', 'bodywork']), out.repair.body);
      out.repair.suspension = qpBool(rep.suspension, out.repair.suspension);
      out.repair.engine = qpBool(rep.engine, out.repair.engine);
    }
    return out;
  }

  // [WEB-AC] invented service model (recon §3.1): base 3s, fuel 0.35s/L and
  // tyres 8s in parallel (max, not sum), body 10s, suspension 12s, engine 15s.
  function qpEstimatedStopSec(cfg) {
    const work = Math.max(cfg.addLitres * 0.35, cfg.compound !== null ? 8 : 0)
      + (cfg.repair.body ? 10 : 0)
      + (cfg.repair.suspension ? 12 : 0)
      + (cfg.repair.engine ? 15 : 0);
    return work <= 0 ? 0 : Math.round((3 + work) * 10) / 10;
  }

  // ---- state -----------------------------------------------------------------
  let presets = [0, 1, 2].map((i) => qpNormaliseConfig(
    Array.isArray(options.presets) ? options.presets[i] : undefined,
    qpNormaliseConfig(QUICK_PIT_DEFAULT_PRESETS[i], {
      addLitres: 0, compound: null,
      pressuresPsi: { lf: 27, rf: 27, lr: 27, rr: 27 },
      repair: { body: false, suspension: false, engine: false },
    })));
  let activePreset = clamp(Math.round(num(options.activePreset, 1)) || 1, 1, 3);
  if (isObj(options.config)) {
    presets[activePreset - 1] = qpNormaliseConfig(
      options.config, presets[activePreset - 1]);
  }
  let open = options.open === true;
  let openReason = open ? 'manual' : null; // 'manual' | 'pit'
  let inPitNow = null; // true | false | null (no pit state reported yet)
  let seededFromUpdate = false;
  let mounted = true;

  const ROWS = [
    { key: 'presets', section: null, label: 'Presets' },
    { key: 'addLitres', section: 'General', label: 'Add Liters' },
    { key: 'compound', section: 'Tyres', label: 'Compound' },
    { key: 'lf', section: null, label: 'Pressure LF' },
    { key: 'rf', section: null, label: 'Pressure RF' },
    { key: 'lr', section: null, label: 'Pressure LR' },
    { key: 'rr', section: null, label: 'Pressure RR' },
    { key: 'repairBody', section: 'Repair', label: 'Body' },
    { key: 'repairSuspension', section: null, label: 'Suspension' },
    { key: 'repairEngine', section: null, label: 'Engine' },
  ];
  let selected = 0;

  // ---- DOM -------------------------------------------------------------------
  const root = el('div', 'wa-qp');
  root.id = uid;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Quick pit menu');
  root.tabIndex = -1;
  root.hidden = !open;

  const head = el('div', 'wa-qp-head');
  const estEl = el('span', 'wa-qp-est', '');
  head.append(el('span', '', 'Quick Pit'), estEl);
  const body = el('div', 'wa-qp-body');
  body.setAttribute('role', 'listbox');
  body.setAttribute('aria-label', 'Pit stop options');
  const foot = el('div', 'wa-qp-foot',
    '↑↓ select · ←→ change (Shift = coarse) · 1-3 preset · Enter confirm · Esc close');
  root.append(head, body, foot);

  const rowEls = ROWS.map((row, i) => {
    if (row.section) body.appendChild(el('div', 'wa-qp-sec', row.section));
    const node = el('div', 'wa-qp-row');
    node.id = `${uid}-row-${row.key}`;
    node.dataset.qpRow = row.key;
    node.setAttribute('role', 'option');
    node.setAttribute('aria-selected', 'false');
    node.appendChild(el('span', 'wa-qp-label', row.label));
    let value = null;
    let chips = null;
    if (row.key === 'presets') {
      chips = el('span', 'wa-qp-chips');
      for (let n = 1; n <= 3; n++) {
        const chip = el('button', 'wa-qp-chip', String(n));
        chip.type = 'button';
        chip.dataset.qpPreset = String(n);
        chip.title = `Pit preset ${n}`;
        chip.setAttribute('aria-pressed', 'false');
        chips.appendChild(chip);
      }
      node.appendChild(chips);
    } else {
      const dec = el('button', 'wa-qp-arrow', '‹');
      dec.type = 'button';
      dec.dataset.qpDir = '-1';
      dec.title = `Decrease ${row.label}`;
      value = el('span', 'wa-qp-val', '—');
      const inc = el('button', 'wa-qp-arrow', '›');
      inc.type = 'button';
      inc.dataset.qpDir = '1';
      inc.title = `Increase ${row.label}`;
      node.append(dec, value, inc);
    }
    node.addEventListener('mousedown', (ev) => ev.preventDefault());
    node.addEventListener('click', (ev) => {
      selected = i;
      const chip = ev.target.closest ? ev.target.closest('[data-qp-preset]') : null;
      const arrow = ev.target.closest ? ev.target.closest('[data-qp-dir]') : null;
      if (chip) selectPreset(Number(chip.dataset.qpPreset), 'mouse');
      else if (arrow) adjust(row.key, Number(arrow.dataset.qpDir), ev.shiftKey);
      else render();
    });
    body.appendChild(node);
    return { node, value, chips };
  });

  // ---- config out --------------------------------------------------------------
  function getConfig() {
    const cfg = presets[activePreset - 1];
    const entry = qpCompoundEntry(cfg.compound);
    const p = cfg.pressuresPsi;
    return {
      preset: activePreset,
      addLitres: cfg.addLitres,
      addLiters: cfg.addLitres,
      fuelToAddL: cfg.addLitres,
      compound: entry.id,
      compoundLabel: entry.label,
      changeTyres: entry.id !== null,
      pressuresPsi: { lf: p.lf, rf: p.rf, lr: p.lr, rr: p.rr },
      pressures: { LF: p.lf, RF: p.rf, LR: p.lr, RR: p.rr },
      repair: { ...cfg.repair },
      estimatedStopSec: qpEstimatedStopSec(cfg),
    };
  }

  function emit(kind, reason) {
    const config = getConfig();
    const cb = kind === 'confirm' ? options.onConfirm : options.onChange;
    if (typeof cb === 'function') {
      try { cb(config, { reason, preset: activePreset }); } catch { /* host bug */ }
    }
    if (typeof CustomEvent !== 'undefined' && root.dispatchEvent) {
      try {
        root.dispatchEvent(new CustomEvent(
          kind === 'confirm' ? 'web-ac:quick-pit-confirm' : 'web-ac:quick-pit-change',
          { bubbles: true, detail: config }));
      } catch { /* non-DOM host */ }
    }
    return config;
  }

  // ---- render --------------------------------------------------------------------
  function fmtPsi(v) {
    return `${Number.isInteger(v) ? v : v.toFixed(1)} psi`;
  }
  function render() {
    const cfg = presets[activePreset - 1];
    const est = qpEstimatedStopSec(cfg);
    estEl.textContent = est > 0 ? `EST STOP ~${est.toFixed(1)}s` : 'NO SERVICE';
    const values = {
      addLitres: `+${cfg.addLitres} L`,
      compound: qpCompoundEntry(cfg.compound).label,
      lf: fmtPsi(cfg.pressuresPsi.lf),
      rf: fmtPsi(cfg.pressuresPsi.rf),
      lr: fmtPsi(cfg.pressuresPsi.lr),
      rr: fmtPsi(cfg.pressuresPsi.rr),
      repairBody: cfg.repair.body ? 'YES' : 'NO',
      repairSuspension: cfg.repair.suspension ? 'YES' : 'NO',
      repairEngine: cfg.repair.engine ? 'YES' : 'NO',
    };
    ROWS.forEach((row, i) => {
      const { node, value, chips } = rowEls[i];
      node.classList.toggle('wa-qp-sel', i === selected);
      node.setAttribute('aria-selected', String(i === selected));
      if (value) {
        value.textContent = values[row.key];
        value.classList.toggle('wa-qp-yes',
          row.key.startsWith('repair') && values[row.key] === 'YES');
      }
      if (chips) {
        [...chips.children].forEach((chip, n) => {
          chip.setAttribute('aria-pressed', String(n + 1 === activePreset));
        });
      }
    });
    body.setAttribute('aria-activedescendant', rowEls[selected].node.id);
    root.hidden = !open;
  }

  // ---- edits -----------------------------------------------------------------------
  function selectPreset(n, reason = 'preset') {
    const next = clamp(Math.round(num(n, activePreset)) || activePreset, 1, 3);
    if (next === activePreset) { render(); return getConfig(); }
    activePreset = next;
    render();
    return emit('change', reason);
  }

  function adjust(key, dir, coarse = false) {
    const step = dir < 0 ? -1 : 1;
    if (key === 'presets') { selectPreset(activePreset + step, 'preset'); return; }
    const cfg = presets[activePreset - 1];
    if (key === 'addLitres') {
      cfg.addLitres = Math.round(clamp(
        cfg.addLitres + step * (coarse ? 5 : 1), 0, maxAddLitres));
    } else if (key === 'compound') {
      const idx = compounds.findIndex(
        (c) => String(c.id).toLowerCase() === String(cfg.compound).toLowerCase());
      const next = compounds[(idx + step + compounds.length) % compounds.length];
      cfg.compound = next.id;
    } else if (['lf', 'rf', 'lr', 'rr'].includes(key)) {
      cfg.pressuresPsi[key] = Math.round(clamp(
        cfg.pressuresPsi[key] + step * (coarse ? 1 : 0.1),
        pressureMin, pressureMax) * 10) / 10;
    } else if (key.startsWith('repair')) {
      const field = key.slice('repair'.length).toLowerCase();
      cfg.repair[field] = !cfg.repair[field];
    } else {
      return;
    }
    render();
    emit('change', 'edit');
  }

  function setConfig(partial, presetNo) {
    const n = clamp(Math.round(num(presetNo, activePreset)) || activePreset, 1, 3);
    presets[n - 1] = qpNormaliseConfig(partial, presets[n - 1]);
    render();
    if (n === activePreset) emit('change', 'setConfig');
    return getConfig();
  }

  function setPresets(list) {
    if (!Array.isArray(list)) return getConfig();
    presets = [0, 1, 2].map((i) => qpNormaliseConfig(list[i], presets[i]));
    render();
    emit('change', 'setPresets');
    return getConfig();
  }

  function setCompounds(list) {
    if (!Array.isArray(list) || !list.length) return getConfig();
    compounds = qpNormaliseCompounds(list);
    compoundsSig = compounds.map((c) => String(c.id)).join('|');
    render();
    return getConfig();
  }

  // ---- open / close ------------------------------------------------------------------
  function setOpen(next, reason) {
    const was = open;
    open = next === true;
    openReason = open ? (reason || 'manual') : null;
    render();
    if (open && !was && options.focusOnOpen === true && root.focus) root.focus();
    if (open !== was && typeof options.onToggle === 'function') {
      try { options.onToggle(open, openReason); } catch { /* host bug */ }
    }
    return open;
  }
  const openMenu = (reason) => setOpen(true, reason || 'manual');
  const closeMenu = () => setOpen(false);
  const toggleMenu = () => setOpen(!open, 'manual');

  function confirm() {
    const config = emit('confirm', 'confirm');
    if (inPitNow !== true) closeMenu(); // armed on-track; stays up in the lane
    return config;
  }

  // ---- keyboard ------------------------------------------------------------------------
  function onKeyDown(ev) {
    if (!mounted || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const t = ev.target;
    if (t && (t.isContentEditable
      || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
    if (!open) {
      if (toggleKey && ev.code === toggleKey) {
        ev.preventDefault(); ev.stopPropagation(); openMenu('manual');
      }
      return;
    }
    const handled = () => { ev.preventDefault(); ev.stopPropagation(); };
    switch (ev.code) {
      case 'ArrowUp':
        handled(); selected = (selected + ROWS.length - 1) % ROWS.length; render(); break;
      case 'ArrowDown':
        handled(); selected = (selected + 1) % ROWS.length; render(); break;
      case 'ArrowLeft':
        handled(); adjust(ROWS[selected].key, -1, ev.shiftKey); break;
      case 'ArrowRight':
        handled(); adjust(ROWS[selected].key, 1, ev.shiftKey); break;
      case 'Digit1': case 'Digit2': case 'Digit3':
        handled(); selectPreset(Number(ev.code.slice(-1)), 'keyboard'); break;
      case 'Enter': case 'NumpadEnter':
        handled(); confirm(); break;
      case 'Escape':
        handled(); closeMenu(); break;
      default:
        if (toggleKey && ev.code === toggleKey) { handled(); closeMenu(); }
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown, true);
  }

  // ---- update(data): pit-lane auto show/hide + host seeding -----------------------------
  // Returns true/false when a pit state is reported, null when the frame
  // carries none (visibility then stays exactly as the driver left it).
  function qpPitStateOf(data, state) {
    for (const src of [data, state, isObj(data.quickPit) ? data.quickPit : null]) {
      if (!isObj(src)) continue;
      for (const k of ['inPit', 'inPitLane', 'pitLane', 'inPits']) {
        if (typeof src[k] === 'boolean') return src[k];
      }
      if (typeof src.surface === 'string') return src.surface === 'pit';
    }
    const standings = Array.isArray(data.standings) ? data.standings : [];
    const idx = Math.round(num(data.playerIndex, NaN));
    const me = (Number.isInteger(idx) && standings[idx])
      || standings.find((e) => isObj(e) && (e.isPlayer || e.isMe));
    if (isObj(me) && typeof me.inPit === 'boolean') return me.inPit;
    return null;
  }

  function update(data) {
    if (!mounted) return;
    const d = isObj(data) ? data : {};
    const state = isObj(d.state) ? d.state : {};
    const carDef = isObj(d.carDef) ? d.carDef : {};
    const qp = isObj(d.quickPit) ? d.quickPit
      : isObj(state.quickPit) ? state.quickPit : null;

    if (!maxAddFixed) {
      const cap = num(pick(carDef,
        ['fuelCapacityL', 'fuelCapacity', 'tankCapacityL', 'tankCapacity']));
      if (Number.isFinite(cap) && cap > 0) {
        maxAddLitres = clamp(Math.round(cap), 0, 999);
        for (const cfg of presets) {
          cfg.addLitres = Math.min(cfg.addLitres, maxAddLitres);
        }
      }
    }
    const hostCompounds = pick(d, ['compounds']) ?? pick(carDef, ['compounds'])
      ?? (qp ? qp.compounds : undefined);
    if (Array.isArray(hostCompounds) && hostCompounds.length) {
      const sig = qpNormaliseCompounds(hostCompounds)
        .map((c) => String(c.id)).join('|');
      if (sig !== compoundsSig) setCompounds(hostCompounds);
    }
    // One-shot seeding only: per-frame data must never clobber driver edits.
    if (!seededFromUpdate && qp && (qp.presets || qp.config)) {
      seededFromUpdate = true;
      if (Array.isArray(qp.presets)) {
        presets = [0, 1, 2].map((i) => qpNormaliseConfig(qp.presets[i], presets[i]));
      }
      if (isObj(qp.config)) {
        presets[activePreset - 1] = qpNormaliseConfig(
          qp.config, presets[activePreset - 1]);
      }
      render();
    }

    const pit = qpPitStateOf(d, state);
    if (pit !== null) {
      const wasInPit = inPitNow;
      inPitNow = pit;
      if (autoShow && pit && !open) openMenu('pit');
      else if (pit && open) openReason = 'pit'; // vanishes on exit, AC-style
      else if (!pit && wasInPit === true && open && openReason === 'pit') closeMenu();
    }
    render();
  }

  function unmount() {
    if (!mounted) return;
    mounted = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', onKeyDown, true);
    }
    root.remove();
    // The shared <style> stays: injected once per page by design.
  }

  render();
  return {
    element: root,
    update,
    unmount,
    open: openMenu,
    close: closeMenu,
    toggle: toggleMenu,
    confirm,
    isOpen: () => open,
    getConfig,
    setConfig,
    setPresets,
    setCompounds,
    selectPreset,
  };
}

export const createQuickPitMenu = createQuickPitApp;
