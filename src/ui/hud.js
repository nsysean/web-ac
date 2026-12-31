// WEB-AC HUD (B7-1) — AC-style in-race overlay. DOM/SVG/canvas only, original art.
// Team modules (minimap / apps / deltaBar) are static ES imports and touch
// controls load on demand for coarse pointers; built-in fallbacks remain so
// the HUD still renders if a child module cannot be constructed.

import { Minimap } from './minimap.js';
import * as appsMod from './apps.js';
import * as deltaMod from './deltaBar.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const has = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(+v);
// General > UI Modules gate for HUD widgets outside the app stack. Missing
// settings/object never throws and leaves the widget enabled (default on).
function uiModulesAllow(settings, ids) {
  const mods = settings && typeof settings === 'object'
    ? settings.general?.uiModules : null;
  if (!mods || typeof mods !== 'object') return true;
  for (const id of ids) if (mods[id] === false) return false;
  return true;
}
// Project a rival into the player's local frame for the proximity radar.
// heading 0 = -Z, forward = (sin h, -cos h), right = (cos h, sin h).
// Returns forward (+ ahead), right (+ to the player's right), distance (m)
// and relative heading wrapped to [-PI, PI].
export function radarRelative(px, pz, ph, rx, rz, rh) {
  const dx = rx - px, dz = rz - pz;
  const sinP = Math.sin(ph), cosP = Math.cos(ph);
  return {
    forward: dx * sinP - dz * cosP,
    right: dx * cosP + dz * sinP,
    distance: Math.hypot(dx, dz),
    rel: Math.atan2(Math.sin(rh - ph), Math.cos(rh - ph)),
  };
}

function fmtTime(ms) {
  if (!has(ms) || +ms <= 0) return '--:--.---';
  ms = Math.round(+ms);
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = ms % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}
function fmtDelta(ms) {
  if (!has(ms)) return '--.---';
  const sign = Math.round(+ms) < 0 ? '-' : '+'; // never -0.000
  const a = Math.abs(+ms);
  if (a >= 60000) return sign + fmtTime(a);
  return `${sign}${(a / 1000).toFixed(3)}`;
}
function fmtGap(sec, position) {
  if (typeof sec === 'string' && sec.trim()) return sec.trim();
  if (!has(sec)) return position === 1 ? '—' : '--';
  if (+sec <= 0.0005) return position === 1 ? '—' : '+0.000';
  return `+${(+sec).toFixed(3)}`; // GAP/INT always 3 decimals (recon)
}
const isInvalid = (lap, data) => !!(lap?.invalidLap || lap?.invalid || lap?.lapInvalid || data?.lapInvalid || data?.invalidLap);
function gearLabel(g) {
  if (!has(g)) return 'N';
  g = Math.round(+g);
  return g < 0 ? 'R' : g === 0 ? 'N' : String(g);
}
// fuel/damage arrive as 0..1, 0..100, or (fuel) litres — normalise to 0..1.
function frac(v, capacity) {
  if (!has(v)) return null;
  v = +v;
  if (v <= 1) return clamp(v, 0, 1);
  if (has(capacity) && +capacity > 1) return clamp(v / +capacity, 0, 1);
  return clamp(v / 100, 0, 1);
}
// ---- round 3 mode overlays (Drift / Time Attack / Drag) ----
function firstFinite(...vals) {
  for (const v of vals) if (has(v)) return +v;
  return null;
}
function fmtInt(v) {
  return has(v) ? Math.round(+v).toLocaleString('en-US') : '—';
}
function normMode(v) {
  return typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s_-]+/g, '') : '';
}
function fmtDriftClock(sec) {
  if (!has(sec)) return '--';
  const s = Math.max(0, +sec);
  if (s >= 10) return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return s.toFixed(1);
}
function fmtTaClock(sec) {
  if (!has(sec)) return '--.-';
  const s = Math.max(0, +sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return m > 0 ? `${m}:${r.toFixed(1).padStart(4, '0')}` : r.toFixed(1);
}
function escHtml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => (
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;'
      : c === '"' ? '&quot;' : '&#39;'
  ));
}
// Cheap per-frame settings fingerprints: only re-apply child prefs when the
// relevant fields actually change (zero DOM work on unchanged frames).
function minimapSettingsSig(settings) {
  const m = settings && typeof settings === 'object' ? settings.minimap : null;
  if (!m || typeof m !== 'object') return '';
  return `${m.size ?? ''}|${m.opacity ?? ''}|${m.rotationMode ?? m.mode ?? ''}|${m.sectorColors ?? ''}`;
}
function appsSettingsSig(settings) {
  if (!settings || typeof settings !== 'object') return '';
  const gap = settings.video?.timeGap === false ? '0' : '1';
  const u = settings.general?.uiModules;
  let mods = '';
  if (u && typeof u === 'object') {
    mods = Object.keys(u).sort().map((k) => `${k}:${u[k] ? 1 : 0}`).join(',');
  }
  return `${gap}|${mods}`;
}

const CSS = `
.ac-hud{position:absolute;inset:0;z-index:30;pointer-events:none;overflow:hidden;
  font-family:"Barlow Condensed","Arial Narrow","Roboto Condensed","Segoe UI",system-ui,Arial,sans-serif;
  color:#f2f4f6;-webkit-font-smoothing:antialiased;user-select:none}
.ac-hud *{box-sizing:border-box}
.ac-hud .ac-num{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}
.ac-panel{background:linear-gradient(160deg,rgba(10,14,20,.72),rgba(10,14,20,.58));
  border:1px solid rgba(255,255,255,.13);border-radius:5px;
  box-shadow:0 6px 24px rgba(0,0,0,.4);backdrop-filter:blur(3px)}
.ac-label{font-size:10px;font-weight:700;letter-spacing:.18em;color:#9aa7b4;text-transform:uppercase}

/* ---- top-left timing + position (MyHud cockpit widget) ---- */
.ac-timing{position:absolute;top:2.2vh;left:1vw;width:min(19.5vw,372px);min-width:272px;padding:0;
  background:none;border:0;box-shadow:none;backdrop-filter:none}
.ac-chip{background:rgba(0,0,0,.72);clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);
  padding:4px 16px 5px 18px}
.ac-timing-main{display:flex;gap:5px;align-items:stretch}
.ac-timing-sub{margin:4px 0 0 26px;padding:5px 16px 6px 18px}
.ac-session{position:absolute;top:0;left:50%;transform:translateX(-50%);display:flex;gap:0;align-items:center;
  background:rgba(0,0,0,.85);clip-path:polygon(0 0,100% 0,calc(100% - 14px) 100%,50% calc(100% - 7px),14px 100%);
  padding:5px 26px 12px;font-size:17px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap}
.ac-session b{color:#00c853;font-weight:900;padding:0 9px}
.ac-session .ac-sess-clock{font-variant-numeric:tabular-nums}
.ac-warning{display:none;margin:0 auto 10px;width:max-content;min-width:230px;text-align:center;
  background:rgba(0,0,0,.85);box-shadow:0 10px 30px rgba(0,0,0,.5)}
.ac-warning.ac-show{display:block}
.ac-warning header{background:#e10600;color:#fff;font-size:14px;font-weight:900;letter-spacing:.22em;padding:3px 0}
.ac-warning .ac-warn-body{padding:7px 18px 9px;font-size:21px;font-weight:800;text-transform:uppercase}
.ac-invalid-tag{display:none;background:#e10600;color:#fff;font-size:9px;font-weight:900;letter-spacing:.06em;
  padding:1px 5px;border-radius:2px;vertical-align:3px;margin-left:5px;white-space:nowrap}
.ac-invalid-tag.ac-show{display:inline-block}
.ac-timing-head{display:flex;gap:10px;align-items:stretch}
.ac-pos-chip{background:#fff;min-width:58px;padding:3px 12px 4px 14px;text-align:center;color:#000;
  display:flex;flex-direction:column;justify-content:center;
  clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.ac-pos-chip.ac-p1{background:#ffd400;color:#000} /* gold P1 chip */
.ac-pos-big{font-size:31px;font-weight:800;font-style:italic;line-height:1}
.ac-pos-big small{font-size:15px;font-style:normal;opacity:.75}
.ac-pos-label{font-size:9px;font-weight:800;letter-spacing:.18em;opacity:.8;text-transform:uppercase}
.ac-lap-block{flex:1;min-width:0;background:rgba(0,0,0,.72);padding:2px 8px 3px 16px;
  clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.ac-delta-chip{flex:none;display:flex;flex-direction:column;justify-content:center;text-align:center;
  background:rgba(0,0,0,.72);padding:2px 14px 3px 16px;min-width:76px;
  clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.ac-delta-chip .ac-delta-val{font-size:21px}
.ac-lap-big{font-size:27px;font-weight:800;font-style:italic;line-height:1.05}
.ac-lap-big small{font-size:15px;color:#9aa7b4;font-style:normal}
.ac-mode-tag{font-size:10px;font-weight:800;letter-spacing:.16em;color:#fff;background:#e10600;
  padding:2px 7px;border-radius:3px;text-transform:uppercase;white-space:nowrap;align-self:flex-start}
.ac-track-name{margin-top:3px;font-size:11px;color:#c7d0da;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-time-row{display:flex;justify-content:space-between;align-items:baseline;margin-top:3px;gap:14px}
.ac-time-row .ac-label{width:46px}
.ac-time-row .ac-val{font-size:17px;font-weight:700}
.ac-time-row.ac-current{margin-top:5px}
.ac-time-row.ac-current .ac-val{font-size:31px;font-weight:800;color:#fff;line-height:1}
.ac-time-row.ac-pred .ac-val{color:#c7d0da}
.ac-time-row.ac-current .ac-val.ac-invalid{color:#ff5546} /* invalid lap red */
.ac-time-row.ac-best .ac-val{color:#c04dff}  /* session best purple */
.ac-time-row.ac-pb .ac-val{color:#2ee66b}    /* personal best green */
.ac-time-row.ac-last .ac-val{color:#dbe4ec}
.ac-time-row.ac-gap-row .ac-val{color:#ff8c1a} /* GAP orange, 3dp */
.ac-delta-val{font-size:17px;font-weight:800}
.ac-good{color:#00e676!important}.ac-bad{color:#ff2a20!important}.ac-neutral{color:#dbe4ec!important}
.ac-neighbours{display:flex;justify-content:space-between;gap:10px;margin-top:2px;
  font-size:11px;color:#aeb9c6;white-space:nowrap;overflow:hidden}
.ac-neighbours span{overflow:hidden;text-overflow:ellipsis}
.ac-sectors{display:flex;gap:5px;margin-top:7px;align-items:center}
.ac-sector-dot{flex:1;text-align:center;font-size:10px;font-weight:800;letter-spacing:.1em;
  padding:2px 0;border-radius:3px;background:rgba(255,255,255,.12);color:#9aa7b4}
.ac-sector-dot.ac-on{background:#ffd400;color:#000}   /* current sector yellow */
.ac-sector-dot.ac-done{background:#00c853;color:#04150a} /* completed: PB sector green */
.ac-sector-dot.ac-slower{background:#ffd400;color:#000;opacity:.75} /* completed slower yellow */
.ac-sector-dot.ac-best{background:#b400ff;color:#fff} /* session-best sector purple */
.ac-time-row.ac-last .ac-val.ac-invalid{color:#ff5546}
.ac-time-row.ac-pred .ac-val.ac-invalid{color:#5c6672}
.ac-toast.ac-toast-best{border-left-color:#b400ff;color:#e6c2ff}
/* Flag banner (MET recon: big flag + title in flag colour, top-centre) */
.ac-flag-banner{display:none;margin:10px auto 0;width:max-content;max-width:92vw;
  align-items:center;gap:14px;padding:10px 26px 10px 18px;border-radius:6px;
  font-size:30px;font-weight:900;font-style:italic;letter-spacing:.08em;text-transform:uppercase;
  box-shadow:0 10px 34px rgba(0,0,0,.55)}
.ac-flag-banner.ac-show{display:flex;animation:ac-pop .22s ease-out}
.ac-flag-glyph{width:44px;height:30px;flex:none;border-radius:2px;position:relative;
  box-shadow:inset 0 0 0 2px rgba(0,0,0,.25)}
.ac-flag-glyph::before{content:"";position:absolute;left:-4px;top:-4px;bottom:-8px;width:3px;background:rgba(0,0,0,.55)}
.ac-flag-yellow{background:#ffd400;color:#111}.ac-flag-yellow .ac-flag-glyph{background:#fff3b0}
.ac-flag-blue{background:#2e7cf6;color:#fff}.ac-flag-blue .ac-flag-glyph{background:#bcd8ff}
.ac-flag-green{background:#00c853;color:#04150a}.ac-flag-green .ac-flag-glyph{background:#b9ffd0}
.ac-flag-black{background:#111;color:#fff;border:2px solid #fff}.ac-flag-black .ac-flag-glyph{background:#333}
.ac-flag-white{background:#f5f5f5;color:#111}.ac-flag-white .ac-flag-glyph{background:#ddd}
.ac-flag-chequered{background:repeating-conic-gradient(#f5f5f5 0% 25%,#111 0% 50%) 0 0/22px 22px;color:#fff}
.ac-flag-chequered .ac-flag-title{background:rgba(0,0,0,.78);padding:2px 14px;border-radius:4px}
.ac-flag-chequered .ac-flag-glyph{background:repeating-conic-gradient(#fff 0% 25%,#111 0% 50%) 0 0/11px 11px}
.ac-pos-gain{animation:ac-pos-gain .9s ease-out}
.ac-pos-loss{animation:ac-pos-loss .9s ease-out}
@keyframes ac-pos-gain{0%{box-shadow:0 0 0 3px #2ee66b}100%{box-shadow:0 0 0 0 transparent}}
@keyframes ac-pos-loss{0%{box-shadow:0 0 0 3px #ff4b42}100%{box-shadow:0 0 0 0 transparent}}

/* ---- delta top-centre / minimap bottom-left / standings tower LEFT ---- */
.ac-delta-slot{position:absolute;top:calc(11vh + 66px); /* below flag-banner zone */left:50%;transform:translateX(-50%);min-width:240px;
  display:flex;justify-content:center;transition:top .18s ease-out}
/* Flag banner (62px) overlaps delta label at default offset (iter1 shot). */
.ac-hud.ac-flag-on .ac-delta-slot{top:calc(11vh + 138px)}
.ac-minimap-slot{position:absolute;right:14px;top:29vh;width:auto;height:auto; /* ACC map right-mid; left column is timing+tower */
  display:flex;align-items:center;justify-content:center}
.ac-minimap-slot>*{flex:none;max-width:none;max-height:none}
.ac-apps-slot{position:absolute;left:1vw;top:calc(2.2vh + 316px);display:flex;flex-direction:column;gap:8px;align-items:flex-start}
/* Real apps module self-positions fixed right; exact-clone tower is LEFT,
   under timing (panel ends ~327px at 720p; 288 overlapped sector chips).
   Inline drag position still wins. */
.ac-hud .ac-apps-slot>*{left:1vw;right:auto;top:calc(2.2vh + 316px);width:min(20vw,300px);min-width:252px;
  max-height:calc(100vh - 348px);min-height:0;font-family:inherit}
.ac-hud .ac-apps-slot .wa-app{background:rgba(10,14,20,.62);border-color:rgba(255,255,255,.1)}
.ac-hud .ac-apps-slot .wa-row:nth-child(even){background:rgba(255,255,255,.07)} /* zebra */
.ac-hud .ac-apps-slot .wa-row.wa-player{background:rgba(22,104,220,.5);color:#fff}
.ac-hud .ac-apps-slot .wa-pos{background:#1668dc;color:#fff;border-radius:3px;width:26px;
  text-align:center;padding:1px 0;font-weight:800} /* blue position chip */
/* gold P1 is class-driven (.wa-p1 in apps.js), not first-child */
.ac-hud .ac-apps-slot .wa-gap{color:#ff8c1a;font-weight:700} /* GAP orange */
.ac-hud .ac-apps-slot .wa-name{font-weight:700}
/* Relative first (driver-critical), then tower; stack scrolls and section
   heads are clickable (apps root is pointer-events:none by default). */
.ac-hud .ac-apps-slot>*{pointer-events:auto;scrollbar-width:thin}
.ac-hud .ac-apps-slot .wa-apps-bar{order:-2}
.ac-hud .ac-apps-slot .wa-app[data-app="relative"]{order:-1}
.ac-hud .ac-apps-slot .wa-row{min-height:18px;padding:0 3px}
.ac-hud .ac-apps-slot .wa-app-head{padding:3px 8px}
.ac-hud .ac-apps-slot .wa-thead{padding:1px 3px}
.ac-hud .ac-apps-slot .wa-gap,.ac-hud .ac-apps-slot .wa-best{width:50px}

/* ---- bottom-right ACC cluster: huge gear, speed right, RPM arc + LEDs ---- */
.ac-speedo{position:absolute;right:0;bottom:0;width:min(32vw,460px);min-width:372px;
  padding:6px 16px 10px 8px;isolation:isolate;color:#fff;box-sizing:border-box}
.ac-speedo-back{position:absolute;inset:-22px 0 0 -34px;z-index:-1;pointer-events:none;
  clip-path:polygon(13% 0,100% 0,100% 100%,0 100%); /* slanted left edge */
  background:linear-gradient(102deg,transparent 0,rgba(0,0,0,.40) 27%,rgba(0,0,0,.60) 62%,rgba(0,0,0,.54)),
    radial-gradient(115% 125% at 72% 58%,rgba(0,0,0,.52),transparent 74%); /* feathered, no hard box */
  -webkit-mask-image:linear-gradient(180deg,transparent,#000 20%,#000 90%,transparent);
  mask-image:linear-gradient(180deg,transparent,#000 20%,#000 90%,transparent)}
.ac-leds{display:flex;gap:4px;justify-content:center;margin:0 6px 0 34px}
.ac-led{flex:1;max-width:23px;height:10px;border-radius:2px;background:#262a30;opacity:.55;
  transform:skewX(-18deg);--led-k:1;
  transition:background-color .09s linear,box-shadow .09s linear,opacity .09s linear,filter .09s linear}
.ac-led.ac-on{opacity:calc(.62 + .38 * var(--led-k));
  filter:brightness(calc(.82 + .18 * var(--led-k)))}
.ac-led.ac-on.ac-led-g{background:#00e676;box-shadow:0 0 9px rgba(0,230,118,.9)}
.ac-led.ac-on.ac-led-r{background:#ff1744;box-shadow:0 0 10px rgba(255,23,68,.95)}
.ac-led.ac-on.ac-led-b{background:#2979ff;box-shadow:0 0 10px rgba(41,121,255,.95)}
.ac-shift-flash .ac-led{animation:ac-led-flash .12s steps(1,end) infinite} /* crisp 8Hz blue flash above ~96% redline */
@keyframes ac-led-flash{
  0%,49%{background:#2f8cff;box-shadow:0 0 14px rgba(47,140,255,1),inset 0 1px 2px rgba(255,255,255,.6);opacity:1;filter:none}
  50%,100%{background:#15325c;box-shadow:0 0 2px rgba(47,140,255,.18);opacity:.5;filter:none}}
.ac-cluster{display:flex;align-items:flex-end;gap:4px}
.ac-fuel-block{width:80px;flex:none;padding-bottom:26px;font-size:14px;font-weight:700;
  text-shadow:0 1px 4px rgba(0,0,0,.7)}
.ac-fuel-block .ac-label{font-size:11px;text-transform:none;letter-spacing:.02em}
.ac-fuel-block .ac-bar{height:5px;margin:3px 0 7px}
.ac-dial{position:relative;width:172px;height:172px;flex:none;margin-left:-4px}
.ac-dial svg{position:absolute;inset:0;width:100%;height:100%}
.ac-rpm-track{stroke:rgba(255,255,255,.28)}
.ac-rpm-arc{stroke:#fff;transition:stroke .08s}
.ac-rpm-arc.ac-hot{stroke:#ff1744}
.ac-rpm-arc.ac-arc-flash{animation:ac-blink .125s steps(2,start) infinite}
.ac-gear{position:absolute;left:50%;top:50%;transform:translate(-50%,-52%);width:1.15ch;text-align:center;
  font-size:clamp(76px,11vh,124px);font-weight:700;line-height:.9;color:#fff;
  text-shadow:0 2px 8px rgba(0,0,0,.6)}
.ac-gear.ac-reverse{color:#ffb300}
.ac-gear.ac-limiter{color:#2979ff} /* blue at shift optimum, matches LED flash */
.ac-gear.ac-pop-up{animation:ac-gear-pop-up .16s ease-out}
.ac-gear.ac-pop-down{animation:ac-gear-pop-down .16s ease-out}
@keyframes ac-gear-pop-up{40%{transform:translate(-50%,-52%) scale(1.14);color:#ff1744}}
@keyframes ac-gear-pop-down{40%{transform:translate(-50%,-52%) scale(1.14);color:#fff}}
.ac-speed-block{flex:1;min-width:82px;text-align:right;padding-bottom:34px;
  text-shadow:0 2px 6px rgba(0,0,0,.6)}
.ac-rpm-num{font-size:19px;font-weight:700;line-height:1.1}
.ac-rpm-num small{display:block;font-size:10px;font-weight:600;letter-spacing:.14em;color:rgba(255,255,255,.65)}
.ac-speed-unit{margin-top:16px;font-size:15px;font-weight:600;color:rgba(255,255,255,.72)}
.ac-speed{font-size:clamp(38px,4.6vh,52px);font-weight:700;line-height:1}
.ac-bar{height:8px;border-radius:2px;background:rgba(255,255,255,.16);overflow:hidden}
.ac-bar-fill{height:100%;width:100%;transform-origin:left center;transform:scaleX(0);border-radius:2px}
.ac-throttle-fill{background:#00c853}
.ac-brake-fill{background:#e10600}
.ac-fuel-fill{background:linear-gradient(90deg,#c98a00,#ffd23e)}
.ac-damage-fill{background:linear-gradient(90deg,#159947,#ffb400 60%,#ff2a20)}
.ac-low{color:#ff4b42!important;animation:ac-blink .7s steps(2,start) infinite}
@keyframes ac-blink{50%{opacity:.25}}
.ac-steer{position:relative;height:4px;margin:2px 84px 4px;border-radius:2px;background:rgba(255,255,255,.18)}
.ac-steer-dot{position:absolute;top:50%;left:50%;width:12px;height:12px;border-radius:50%;
  background:#fff;border:2px solid #1668dc;transform:translate(-50%,-50%)}
/* slanted ACC electronics strip */
.ac-strip{margin-left:44px}
.ac-strip-row{position:relative;display:flex;align-items:center;gap:10px;margin-top:2px;padding:3px 18px 3px 22px;
  background:rgba(0,0,0,.68);clip-path:polygon(11px 0,100% 0,calc(100% - 11px) 100%,0 100%);
  font-size:15px;font-weight:700;min-height:26px;overflow:hidden}
.ac-strip-fill{position:absolute;inset:0;transform-origin:left center;transform:scaleX(0);opacity:.55;pointer-events:none}
.ac-strip-row>*{position:relative}
.ac-strip-row>.ac-strip-fill{position:absolute}
.ac-strip-cell.ac-active{background:#ffb300;color:#000;border-radius:2px;padding:0 5px}
.ac-clutch-fill{background:#5b7fff}
.ac-strip-label{width:66px;flex:none;font-size:13px;font-weight:700;letter-spacing:.02em;
  color:rgba(255,255,255,.88)}
.ac-strip-row .ac-bar{flex:1}
.ac-strip-cell{flex:none;min-width:58px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-assists{display:flex;gap:5px;align-items:center;flex:1;min-height:16px}
.ac-assist{font-size:10px;font-weight:800;letter-spacing:.1em;padding:2px 7px;border-radius:2px;white-space:nowrap;
  background:rgba(255,255,255,.13);color:#8b98a5}
.ac-assist.ac-on{background:rgba(255,255,255,.26);color:#fff}
.ac-assist.ac-map{background:#ffd400;color:#000;font-size:13px;padding:2px 8px} /* ACC MAP cell: only saturated strip element */
.ac-assist.ac-ff{background:rgba(255,255,255,.20);color:#fff;font-size:13px;padding:2px 8px}
/* ui.css .ac-bar-fill (width:var(--val)) must not halve HUD fills */
.ac-speedo .ac-bar-fill{width:100%;transition:none}

/* ---- centre: countdown, toasts, warnings ---- */
.ac-centre{position:absolute;left:50%;top:11%;transform:translateX(-50%);text-align:center;width:max-content;max-width:92vw}
.ac-lights{display:none;gap:11px;justify-content:center;padding:11px 16px;border-radius:6px;
  background:linear-gradient(180deg,rgba(8,9,12,.92),rgba(8,9,12,.78));
  border:1px solid rgba(255,255,255,.16);box-shadow:0 10px 34px rgba(0,0,0,.55)}
.ac-lights.ac-show{display:flex}
.ac-light{width:38px;height:38px;border-radius:50%;background:#2a1214;
  border:3px solid rgba(255,255,255,.14);box-shadow:inset 0 3px 8px rgba(0,0,0,.8)}
.ac-light.ac-red{background:radial-gradient(circle at 38% 34%,#ff8a7a,#e10600 62%,#7d0400);
  box-shadow:0 0 26px rgba(225,6,0,.95),inset 0 2px 6px rgba(255,255,255,.35)}
.ac-light.ac-green{background:radial-gradient(circle at 38% 34%,#a7ffc0,#18c94f 62%,#076b28);
  box-shadow:0 0 26px rgba(24,201,79,.95),inset 0 2px 6px rgba(255,255,255,.35)}
.ac-go{margin-top:10px;font-size:44px;font-weight:900;font-style:italic;letter-spacing:.06em;color:#2ee66b;
  text-shadow:0 0 24px rgba(46,230,107,.75),0 3px 10px rgba(0,0,0,.7);display:none}
.ac-go.ac-show{display:block;animation:ac-pop .28s ease-out}
@keyframes ac-pop{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
.ac-toast{margin:14px auto 0;width:max-content;max-width:92vw;padding:9px 20px;border-radius:5px;
  font-size:19px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;display:none;
  background:rgba(10,12,16,.85);border:1px solid rgba(255,255,255,.2);border-left:5px solid #ffb400;
  box-shadow:0 8px 26px rgba(0,0,0,.5)}
.ac-toast.ac-show{display:block;animation:ac-pop .22s ease-out}
.ac-toast.ac-toast-bad{border-left-color:#e10600;color:#ffb3ad}
.ac-toast.ac-toast-good{border-left-color:#2ee66b;color:#b9ffd0}
.ac-toast.ac-toast-info{border-left-color:#3ea6ff;color:#cfe9ff}
.ac-wrongway{display:none;margin:0 auto;width:max-content;max-width:92vw;padding:10px 26px;border-radius:6px;
  font-size:30px;font-weight:900;font-style:italic;letter-spacing:.05em;color:#fff;background:#c00500;
  border:2px solid #fff;box-shadow:0 0 34px rgba(225,6,0,.8);animation:ac-blink .55s steps(2,start) infinite}
.ac-wrongway.ac-show{display:block}
.ac-paused{display:none;margin:0 auto;width:max-content;padding:10px 30px;font-size:30px;font-weight:900;
  letter-spacing:.22em;background:rgba(10,12,16,.85);border:1px solid rgba(255,255,255,.25);border-radius:6px}
.ac-paused.ac-show{display:block}
.ac-finish-strip{display:none;height:14px;margin:12px auto 0;width:280px;max-width:80vw;border-radius:3px;
  background:repeating-conic-gradient(#f5f5f5 0% 25%,#111 0% 50%) 0 0/18px 14px}
.ac-finish-strip.ac-show{display:block}

/* ---- Helicorsa-style proximity radar (lower-middle, above car rear/hint/F9) ---- */
.ac-radar{position:absolute;left:50%;bottom:188px;transform:translateX(-50%);
  width:136px;height:136px;opacity:0;pointer-events:none;z-index:31;
  transition:opacity .2s ease-out;will-change:opacity}
.ac-radar.ac-show{opacity:1}
.ac-radar canvas{display:block;width:136px;height:136px}
.ac-hud.ac-f9-on .ac-radar{bottom:188px}

/* ---- footer hint / touch slot ---- */
.ac-hint{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);white-space:nowrap;
  font-size:11px;font-weight:600;letter-spacing:.1em;color:#c7d0da;text-transform:uppercase;
  background:rgba(10,12,16,.55);padding:5px 14px;border-radius:20px;transition:opacity 1.2s ease}
.ac-hint.ac-faded{opacity:.22}
.ac-touch-slot{position:absolute;inset:0;pointer-events:none}
.ac-touch-slot>*{pointer-events:auto}

/* ---- AC F9 bottom position stripe (gap to leader / interval ahead) ---- */
.ac-f9-stripe{position:absolute;left:45vw;bottom:10px;transform:translateX(-50%);
  width:min(43vw,600px);display:flex;align-items:center;gap:8px;padding:5px 8px 5px 9px;
  background:linear-gradient(90deg,rgba(8,11,16,.9),rgba(14,18,24,.8));
  border:1px solid rgba(255,255,255,.15);border-top:2px solid #e10600;border-radius:4px;
  box-shadow:0 6px 22px rgba(0,0,0,.45);overflow:hidden;pointer-events:none;z-index:32}
.ac-f9-stripe[hidden]{display:none}
.ac-f9-pill{flex:none;font-size:10px;font-weight:900;letter-spacing:.13em;text-transform:uppercase;
  padding:3px 8px;border-radius:2px;background:#e10600;color:#fff;white-space:nowrap}
.ac-f9-chips{flex:1;min-width:0;display:flex;align-items:stretch;justify-content:space-between;gap:6px}
.ac-f9-chip{flex:1;min-width:0;display:flex;align-items:center;gap:6px;padding:3px 7px;
  background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);border-radius:3px;
  white-space:nowrap}
.ac-f9-chip.ac-f9-me{background:linear-gradient(100deg,#c00500,#e10600);border-color:#fff;
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.25),0 0 10px rgba(225,6,0,.45)}
.ac-f9-pos{flex:none;min-width:22px;text-align:center;font-size:11px;font-weight:900;font-style:italic;
  background:#1668dc;color:#fff;border-radius:2px;padding:1px 4px}
.ac-f9-chip.ac-f9-p1 .ac-f9-pos{background:#ffd400;color:#000}
.ac-f9-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:12px;font-weight:800;
  letter-spacing:.05em;text-transform:uppercase;color:#f2f4f6}
.ac-f9-val{flex:none;font-size:12px;font-weight:800;color:#ffb02e}
.ac-f9-chip.ac-f9-me .ac-f9-val{color:#fff}
.ac-hud.ac-f9-on .ac-hint{bottom:66px}

/* ---- Tab hold: translucent centred full-field classification ---- */
.ac-tab-board{position:absolute;left:50%;top:47%;transform:translate(-50%,-50%);
  width:min(68vw,860px);max-height:82vh;display:flex;flex-direction:column;
  background:linear-gradient(160deg,rgba(8,11,16,.91),rgba(10,13,19,.85));
  border:1px solid rgba(255,255,255,.18);border-radius:6px;
  box-shadow:0 18px 60px rgba(0,0,0,.65);backdrop-filter:blur(8px);
  pointer-events:none;overflow:hidden;z-index:34}
.ac-tab-board[hidden]{display:none}
.ac-tab-head{display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:9px 16px 7px;background:rgba(255,255,255,.04);border-bottom:1px solid rgba(255,255,255,.1)}
.ac-tab-title{font-size:14px;font-weight:900;letter-spacing:.18em;text-transform:uppercase;color:#fff}
.ac-tab-hint{font-size:10px;font-weight:700;letter-spacing:.14em;color:#9aa7b4;text-transform:uppercase}
.ac-tab-cols,.ac-tb-row{display:grid;
  grid-template-columns:54px minmax(0,1.55fr) minmax(0,1.15fr) 64px 104px 88px;
  align-items:center;column-gap:10px;padding:0 16px}
.ac-tab-cols{padding-top:6px;padding-bottom:5px;font-size:10px;font-weight:800;
  letter-spacing:.14em;color:#9aa7b4;text-transform:uppercase;
  border-bottom:1px solid rgba(255,255,255,.12)}
.ac-tab-cols span:nth-child(n+4),.ac-tb-row span:nth-child(n+4){text-align:right}
.ac-tab-rows{overflow:hidden}
.ac-tb-row{min-height:27px;font-size:14px;font-weight:700;color:#e7ecf2;
  border-bottom:1px solid rgba(255,255,255,.06)}
.ac-tb-row:nth-child(even){background:rgba(255,255,255,.045)}
.ac-tb-row.ac-tb-me{background:linear-gradient(90deg,rgba(225,6,0,.42),rgba(225,6,0,.16));
  color:#fff;box-shadow:inset 3px 0 0 #fff}
.ac-tb-pos{display:inline-block;width:30px;text-align:center;padding:1px 0;border-radius:2px;
  background:#1668dc;color:#fff;font-weight:900;font-variant-numeric:tabular-nums}
.ac-tb-pos.ac-tb-p1{background:#ffd400;color:#000}
.ac-tb-driver,.ac-tb-car{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ac-tb-car{color:#b9c3ce;font-weight:600}
.ac-tb-lap,.ac-tb-best,.ac-tb-gap{white-space:nowrap;font-variant-numeric:tabular-nums}
.ac-tb-best{color:#dbe4ec}
.ac-tb-best.ac-tb-fastest{color:#c04dff}
.ac-tb-gap{color:#ff8c1a}
.ac-tb-row.ac-tb-me .ac-tb-gap{color:#fff}

/* ---- built-in fallbacks (only if a team module is absent) ---- */
.ac-fallback-map{background:rgba(10,14,20,.55);border:1px solid rgba(255,255,255,.13);border-radius:6px}
.ac-fallback-delta{width:280px;padding:7px 12px 9px;text-align:center}
.ac-fallback-delta .ac-bar{position:relative;height:9px;margin-top:5px}
.ac-fallback-delta .ac-bar::after{content:"";position:absolute;top:0;bottom:0;left:calc(50% - 1px);
  width:2px;background:rgba(255,255,255,.85)}
.ac-fallback-delta-fill{position:absolute;top:0;bottom:0;left:50%;width:50%;transform-origin:left center;transform:scaleX(0)}
.ac-fallback-apps{padding:8px 10px 9px;background:rgba(10,14,20,.62)}
.ac-fallback-head,.ac-fallback-apps .ac-row{display:flex;align-items:center;gap:7px;padding:2px 4px}
.ac-fallback-head{font-size:9px;font-weight:800;letter-spacing:.16em;color:#9aa7b4;text-transform:uppercase}
.ac-fallback-apps .ac-row{font-size:13px;color:#dbe4ec;border-radius:3px}
.ac-fallback-apps .ac-row:nth-child(even){background:rgba(255,255,255,.07)} /* zebra */
.ac-fallback-apps .ac-row.ac-me{background:rgba(22,104,220,.5);color:#fff;font-weight:800}
.ac-fallback-chip{background:#1668dc;color:#fff;border-radius:3px;min-width:26px;text-align:center;
  padding:1px 0;font-weight:800;font-variant-numeric:tabular-nums}
.ac-fallback-chip.ac-p1{background:#ffd400;color:#000}
.ac-fallback-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
.ac-fallback-gap{color:#ff8c1a;font-weight:700;font-variant-numeric:tabular-nums;min-width:58px;text-align:right}
.ac-fallback-head .ac-fallback-gap{color:#9aa7b4}

@media (max-width:820px){
  .ac-timing{top:8px;left:8px;width:218px;min-width:0}
  .ac-timing-sub{margin-left:12px}.ac-session{display:none}.ac-delta-chip{min-width:62px}
  .ac-delta-chip .ac-delta-val{font-size:16px}
  .ac-pos-chip{min-width:48px}.ac-pos-big{font-size:24px}.ac-lap-big{font-size:21px}
  .ac-time-row .ac-val{font-size:14px}.ac-time-row.ac-current .ac-val{font-size:19px}
  .ac-track-name,.ac-neighbours{display:none}
  .ac-delta-slot{top:auto;bottom:300px;min-width:180px}
  .ac-minimap-slot{left:10px;right:auto;top:auto;bottom:10px;width:112px;height:112px}
  .ac-minimap-slot>*{max-width:100%;max-height:100%}
  .ac-apps-slot{display:none}
  .ac-radar,.ac-hud.ac-f9-on .ac-radar{bottom:248px} /* clear mobile speedo + minimap */
  .ac-speedo{width:min(66vw,348px);min-width:0;padding:4px 10px 8px 4px}
  .ac-leds{margin-left:18px}.ac-led{height:8px}
  .ac-fuel-block{width:62px;padding-bottom:16px;font-size:12px}
  .ac-dial{width:132px;height:132px}
  .ac-gear{font-size:clamp(64px,10.5vh,88px)}
  .ac-speed-block{min-width:70px;padding-bottom:24px}
  .ac-speed{font-size:34px}.ac-rpm-num{font-size:15px}.ac-speed-unit{margin-top:8px;font-size:12px}
  .ac-strip{margin-left:16px}.ac-strip-label{width:50px}.ac-strip-cell{min-width:52px}
  .ac-steer{margin:2px 44px 3px}
  .ac-light{width:34px;height:34px}.ac-lights{gap:9px;padding:12px 15px}
  .ac-wrongway{font-size:21px}.ac-toast{font-size:15px}
  .ac-hint{display:none}
}

/* ---- compact mode overlays: Drift / Time Attack / Drag (round 3) ---- */
.ac-mh{position:absolute;right:14px;top:2.2vh;width:min(256px,34vw);padding:7px 10px 8px;z-index:31}
.ac-mh[hidden],.ac-mh-pane[hidden],.ac-mh-badge[hidden]{display:none}
.ac-mh-head{display:flex;align-items:center;gap:6px;margin-bottom:5px}
.ac-mh-title{font-size:11px;font-weight:900;letter-spacing:.2em;color:#fff;text-transform:uppercase;white-space:nowrap}
.ac-mh-badge{margin-left:auto;flex:none;font-size:9px;font-weight:900;letter-spacing:.13em;padding:1px 6px;border-radius:2px;
  background:rgba(255,255,255,.14);color:#dbe4ec;text-transform:uppercase;white-space:nowrap}
.ac-mh-badge+.ac-mh-badge{margin-left:0}
.ac-mh-badge.ac-mh-amber{background:#ffb300;color:#1a1200}
.ac-mh-badge.ac-mh-danger{background:#e10600;color:#fff}
.ac-mh-badge.ac-mh-cal{background:#2e7cf6;color:#fff}
.ac-mh-badge.ac-mh-ok{background:#18a84a;color:#fff}
.ac-mh-badge.ac-mh-blink{animation:ac-blink .45s steps(2,start) infinite}
.ac-mh-main{display:flex;align-items:flex-end;justify-content:space-between;gap:10px}
.ac-mh-col{display:flex;flex-direction:column;gap:1px;min-width:0}
.ac-mh-col.ac-mh-right{align-items:flex-end;text-align:right}
.ac-mh-sub{font-size:9px;font-weight:800;letter-spacing:.16em;color:#9aa7b4;text-transform:uppercase;white-space:nowrap}
.ac-mh-val{font-size:31px;font-weight:900;font-style:italic;line-height:1;color:#fff}
.ac-mh-val.ac-mh-warn{color:#ffb300}
.ac-mh-val.ac-mh-danger{color:#ff4438;animation:ac-blink .45s steps(2,start) infinite}
.ac-mh-chain{color:#ffd400}
.ac-mh-pos{color:#2ee66b}
.ac-mh-neg{color:#ff5546}
.ac-mh-bar{height:5px;margin-top:6px;border-radius:2px;background:rgba(255,255,255,.16);overflow:hidden}
.ac-mh-bar>i{display:block;height:100%;width:0;border-radius:2px;background:#ffd400}
.ac-mh-bar>i.ac-mh-lvl{background:#2ee66b}
.ac-mh-ind{display:none;margin-top:6px;padding:2px 7px;border-radius:2px;font-size:11px;font-weight:900;letter-spacing:.06em;
  text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-mh-ind.ac-show{display:block}
.ac-mh-ind.ac-mh-ind-good{background:rgba(46,230,107,.18);color:#b9ffd0}
.ac-mh-ind.ac-mh-ind-bad{background:rgba(225,6,0,.25);color:#ffb3ad}
.ac-mh-line{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-top:2px;font-size:15px;font-weight:800;white-space:nowrap}
.ac-mh-line>span:first-child{font-size:9px;font-weight:800;letter-spacing:.16em;color:#9aa7b4;text-transform:uppercase}
/* drag christmas tree: pre/stage pair, 3 amber bulbs, green, red */
.ac-mh-tree{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:1px 0 5px;padding:5px 8px;
  border-radius:4px;background:rgba(0,0,0,.42);border:1px solid rgba(255,255,255,.08)}
.ac-mh-tstage{display:flex;flex-direction:column;gap:4px;align-items:center}
.ac-mh-tambers,.ac-mh-tbig{display:flex;gap:6px;align-items:center}
.ac-mh-bulb{display:block;width:17px;height:17px;border-radius:50%;background:#1b1f25;
  border:1px solid rgba(255,255,255,.16);box-shadow:inset 0 2px 4px rgba(0,0,0,.75);transition:background .05s,box-shadow .05s}
.ac-mh-bulb.ac-mh-pre,.ac-mh-bulb.ac-mh-stg{width:11px;height:11px}
.ac-mh-bulb.ac-mh-pre.ac-on{background:#4da3ff;box-shadow:0 0 8px rgba(77,163,255,.95)}
.ac-mh-bulb.ac-mh-stg.ac-on{background:#ffd400;box-shadow:0 0 8px rgba(255,212,0,.95)}
.ac-mh-bulb.ac-mh-amber.ac-on{background:#ff9f1a;box-shadow:0 0 11px rgba(255,159,26,.95),inset 0 1px 2px rgba(255,255,255,.4)}
.ac-mh-bulb.ac-mh-green.ac-on{background:#18c94f;box-shadow:0 0 12px rgba(24,201,79,.95),inset 0 1px 2px rgba(255,255,255,.4)}
.ac-mh-bulb.ac-mh-red.ac-on{background:#e10600;box-shadow:0 0 12px rgba(225,6,0,.95);animation:ac-blink .3s steps(2,start) infinite}
.ac-mh-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin-top:5px}
.ac-mh-cell{min-width:0;padding:3px 3px 4px;border-radius:3px;background:rgba(255,255,255,.07);text-align:center}
.ac-mh-cell span{display:block;font-size:8px;font-weight:800;letter-spacing:.1em;color:#9aa7b4;text-transform:uppercase;white-space:nowrap}
.ac-mh-cell b{display:block;margin-top:1px;font-size:13px;font-weight:800;color:#fff;white-space:nowrap}
.ac-mh-cell b.ac-mh-neg{color:#ff5546}
.ac-mh-cell b.ac-mh-pos{color:#2ee66b}
@media (max-width:820px){
  .ac-mh{right:8px;top:8px;width:min(216px,46vw);padding:6px 8px 7px}
  .ac-mh-val{font-size:25px}
  .ac-mh-cell b{font-size:11px}
}
@media (max-width:560px){
  .ac-mh{top:206px;right:8px;width:min(200px,54vw)} /* below the mobile timing panel */
}
@media (max-width:1150px) and (min-width:821px){
  .ac-f9-stripe{left:calc(1vw + 264px);right:384px;width:auto;transform:none;
    flex-direction:column;align-items:stretch;gap:4px;padding:4px 6px}
  .ac-f9-pill{align-self:flex-start;font-size:9px;padding:2px 6px;letter-spacing:.09em}
  .ac-f9-chips{gap:4px}
  .ac-f9-chip{gap:4px;padding:2px 5px}
  .ac-f9-pos{min-width:19px;font-size:10px;padding:1px 3px}
  .ac-f9-name{font-size:11px}
  .ac-f9-val{font-size:11px}
  .ac-hud.ac-f9-on .ac-hint{bottom:92px}
  .ac-hud.ac-f9-on .ac-radar{bottom:126px}
}
@media (max-width:950px) and (min-width:821px){
  .ac-f9-chip:not(.ac-f9-me){display:none}
}
@media (max-width:820px){
  .ac-f9-stripe{display:none}
  .ac-hud.ac-f9-on .ac-hint{bottom:14px}
  .ac-tab-board{width:min(92vw,860px);top:50%}
  .ac-tab-cols,.ac-tb-row{grid-template-columns:42px minmax(0,1.4fr) minmax(0,1fr) 42px 82px 72px;
    column-gap:6px;padding:0 9px}
  .ac-tb-row{font-size:12px;min-height:24px}
  .ac-tab-cols{font-size:9px}
}
`;

// ---- Fallbacks (used only if the owning team module fails to load) ----
class FallbackMinimap {
  constructor(trackDef) {
    this.element = document.createElement('canvas');
    this.element.className = 'ac-fallback-map';
    this.element.width = 184; this.element.height = 184;
    this.pts = (trackDef?.controlPoints || []).filter((p) => Array.isArray(p) && p.length >= 2);
    if (this.pts.length > 1) {
      const xs = this.pts.map((p) => p[0]), zs = this.pts.map((p) => p[1]);
      this.minX = Math.min(...xs); this.maxX = Math.max(...xs);
      this.minZ = Math.min(...zs); this.maxZ = Math.max(...zs);
    }
    this.last = '';
  }
  update(positions) {
    const key = (positions || []).map((p) => `${Math.round(p.x)},${Math.round(p.z)}`).join(';');
    if (key === this.last) return;
    this.last = key;
    const c = this.element.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, 184, 184);
    if (this.pts.length < 2) return;
    const pad = 16, w = 184 - pad * 2;
    const sx = w / Math.max(1, this.maxX - this.minX), sz = w / Math.max(1, this.maxZ - this.minZ);
    const s = Math.min(sx, sz);
    const ox = (184 - (this.maxX - this.minX) * s) / 2, oz = (184 - (this.maxZ - this.minZ) * s) / 2;
    const px = (x) => ox + (x - this.minX) * s, pz = (z) => oz + (z - this.minZ) * s;
    c.beginPath();
    this.pts.forEach((p, i) => (i ? c.lineTo(px(p[0]), pz(p[1])) : c.moveTo(px(p[0]), pz(p[1]))));
    c.closePath();
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 7; c.stroke();
    c.strokeStyle = '#e8edf2'; c.lineWidth = 2.5; c.stroke();
    for (const p of positions || []) {
      c.beginPath();
      c.arc(px(num(p.x)), pz(num(p.z)), p.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      c.fillStyle = p.isPlayer ? '#ffd23e' : '#9fc3e8';
      c.fill();
      c.strokeStyle = '#0a0c10'; c.lineWidth = 1.5; c.stroke();
    }
  }
}

function fallbackDeltaBar() {
  const element = document.createElement('div');
  element.className = 'ac-panel ac-fallback-delta';
  element.innerHTML = '<span class="ac-label">Delta</span> ' +
    '<span class="ac-num ac-delta-val ac-neutral">--.---</span>' +
    '<div class="ac-bar"><div class="ac-fallback-delta-fill"></div></div>';
  const val = element.querySelector('.ac-delta-val');
  const fill = element.querySelector('.ac-fallback-delta-fill');
  let last = '';
  return {
    element,
    update(deltaMs) {
      const txt = fmtDelta(deltaMs);
      if (txt !== last) {
        last = txt;
        val.textContent = txt;
        val.className = 'ac-num ac-delta-val ' + (!has(deltaMs) ? 'ac-neutral' : Math.abs(deltaMs) < 20 ? 'ac-neutral' : deltaMs < 0 ? 'ac-good' : 'ac-bad');
      }
      // deltaMs < 0 = faster/gaining -> green extends RIGHT of centre;
      // deltaMs > 0 = losing -> red extends LEFT (scaleX flips the fill).
      const f = has(deltaMs) ? clamp(deltaMs / 2000, -1, 1) : 0;
      fill.style.transform = `scaleX(${-f})`;
      fill.style.background = f <= 0 ? '#00e676' : '#ff2a20';
    },
  };
}

function fallbackApps() {
  const element = document.createElement('div');
  element.className = 'ac-panel ac-fallback-apps';
  element.innerHTML = '<div class="ac-fallback-head"><span class="ac-fallback-chip" style="background:none;color:#9aa7b4">POS</span>' +
    '<span class="ac-fallback-name">Driver</span><span class="ac-fallback-gap">GAP</span></div><div class="ac-rows"></div>';
  const rows = element.querySelector('.ac-rows');
  let last = '';
  return {
    element,
    update(data) {
      const showGaps = data?.settings?.video?.timeGap !== false;
      const st = Array.isArray(data?.standings) ? data.standings : [];
      const me = data?.playerIndex;
      const sig = st.map((e, i) => `${i}:${e?.name || e?.driver || ''}:${has(e?.gapSec) ? (+e.gapSec).toFixed(3) : ''}:${e?.isPlayer ? 1 : 0}`).join('|') + '#' + me + (showGaps ? '' : '#nogaps');
      if (sig === last) return;
      last = sig;
      rows.innerHTML = st.slice(0, 12).map((e, i) => {
        const name = String(e?.name || e?.driver || `Car ${i + 1}`).replace(/[<>&"]/g, '');
        const lapsDown = e?.lapsBehind ?? e?.gapLaps;
        const gap = !showGaps ? '—'
          : has(lapsDown) && +lapsDown > 0 ? `+${Math.round(+lapsDown)} laps`
            : i === 0 ? '—' : fmtGap(e?.gapSec ?? e?.gap, i + 1);
        const isMe = i === me || e?.isPlayer;
        return `<div class="ac-row${isMe ? ' ac-me' : ''}"><span class="ac-fallback-chip${i === 0 ? ' ac-p1' : ''}">${i + 1}</span>` +
          `<span class="ac-fallback-name">${name}</span><span class="ac-fallback-gap ac-num">${gap}</span></div>`;
      }).join('') || '<div class="ac-row"><span class="ac-fallback-name">—</span></div>';
    },
  };
}

const ARC_R = 92;
const ARC_C = 2 * Math.PI * ARC_R;
const ARC_LEN = ARC_C * (200 / 360); // ~200° ACC sweep from ~7 o'clock up the left side

class Hud {
  constructor(rootEl, game) {
    this.root = rootEl;
    this.game = game || {};
    this.cache = Object.create(null);
    this.destroyed = false;
    this.raf = 0;
    this.latest = null;
    this.prevCountdown = null;
    this.prevPhase = null;
    this.goUntil = 0;
    this.toastUntil = 0;
    this.lastMessageKey = '';
    this.finalLapShownFor = null;
    this.wasInvalid = false;
    this.prevFlag = null; this.greenFlagUntil = 0;
    this.prevBestMs = null; this.pbCache = {};
    this.prevPosition = null;
    this.prevGear = null;
    this.fuelAtLapStart = null; this.fuelLapNo = null; this.fuelPerLap = null;
    this.hintShownAt = performance.now();
    this.hintKey = '';
    this.minimap = null; this.minimapKey = undefined; this.MinimapClass = undefined;
    this.apps = null; this.deltaBar = null; this.touch = null; this.touchTried = false;
    this.quickPit = null;
    this.radarVisible = false; this.radarKey = ''; this.radarCtx = null; this.radarDpr = 0;
    this.modeHudState = {
      kind: '', ta: null, taFlashUntil: 0, taFlashText: '', taFlashBad: false, lastNow: 0,
    };
    this.coarse = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;

    this.styleEl = document.createElement('style');
    this.styleEl.id = 'ac-hud-style';
    this.styleEl.textContent = CSS;
    document.head.appendChild(this.styleEl);

    this.el = document.createElement('div');
    this.el.className = 'ac-hud';
    this.el.innerHTML = `
      <div class="ac-session" data-r="session"><span class="ac-sess-clock ac-num" data-r="sessClock">0:00</span><b>|</b><span data-r="sessMode">Race</span><b>|</b><span data-r="sessLap">Lap 1</span></div>
      <section class="ac-panel ac-timing" aria-label="Lap timing and position">
        <div class="ac-timing-main">
          <div class="ac-pos-chip" data-r="posChip">
            <div class="ac-pos-big ac-num"><span data-r="pos">-</span><small data-r="posTotal">/--</small></div>
            <div class="ac-pos-label">Pos</div>
          </div>
          <div class="ac-lap-block">
            <div class="ac-label">Current<span class="ac-invalid-tag" data-r="invalidTag">Invalid</span></div>
            <div class="ac-time-row ac-current" style="margin:0"><span class="ac-val ac-num" data-r="cur">--:--.---</span></div>
          </div>
          <div class="ac-delta-chip"><div class="ac-label">Delta</div>
            <span class="ac-delta-val ac-num ac-neutral" data-r="delta">--.---</span></div>
        </div>
        <div class="ac-chip ac-timing-sub">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
            <span class="ac-lap-big ac-num" style="font-size:19px">Lap <span data-r="lap">1</span><small data-r="lapTotal">/--</small></span>
            <span class="ac-mode-tag" data-r="mode">Race</span></div>
          <div class="ac-track-name" data-r="trackName"></div>
          <div class="ac-time-row ac-best"><span class="ac-label">Best</span><span class="ac-val ac-num" data-r="best">--:--.---</span></div>
          <div class="ac-time-row ac-last"><span class="ac-label">Last</span><span class="ac-val ac-num" data-r="last">--:--.---</span></div>
          <div class="ac-time-row ac-pred"><span class="ac-label">Pred</span><span class="ac-val ac-num" data-r="pred">--:--.---</span></div>
          <div class="ac-time-row ac-pb"><span class="ac-label">PB</span><span class="ac-val ac-num" data-r="pb">--:--.---</span></div>
          <div class="ac-time-row ac-gap-row"><span class="ac-label">Gap</span><span class="ac-val ac-num" data-r="gap">--</span></div>
          <div class="ac-neighbours"><span data-r="ahead"></span><span data-r="behind"></span></div>
          <div class="ac-sectors"><span class="ac-label" data-r="sectorLabel">Sector</span><span data-r="sectorDots" style="display:contents"></span></div>
        </div>
      </section>

      <div class="ac-delta-slot" data-r="deltaSlot"></div>
      <div class="ac-minimap-slot" data-r="minimapSlot"></div>
      <div class="ac-apps-slot" data-r="appsSlot"></div>

      <section class="ac-panel ac-mh" data-r="modeHud" aria-label="Mode status" hidden>
        <!-- Drift: live score, chain + combo, level, drift clock -->
        <div class="ac-mh-pane" data-r="mhDrift" hidden>
          <div class="ac-mh-head">
            <span class="ac-mh-title">Drift</span>
            <span class="ac-mh-badge" data-r="mhDriftLevel">LV 1</span>
            <span class="ac-mh-badge" data-r="mhDriftClock">0:00</span>
          </div>
          <div class="ac-mh-main">
            <div class="ac-mh-col"><span class="ac-mh-sub">Score</span>
              <span class="ac-mh-val ac-num" data-r="mhDriftScore">0</span></div>
            <div class="ac-mh-col ac-mh-right"><span class="ac-mh-sub">Chain</span>
              <span class="ac-mh-val ac-num ac-mh-chain" data-r="mhDriftChain" style="font-size:21px">+0</span>
              <span class="ac-mh-sub ac-mh-chain" data-r="mhDriftCombo">x—</span></div>
          </div>
          <div class="ac-mh-bar" data-r="mhDriftBar"><i data-r="mhDriftProg"></i></div>
        </div>
        <!-- Time Attack: clock, points, calibrating badge, checkpoint/penalty indicator -->
        <div class="ac-mh-pane" data-r="mhTa" hidden>
          <div class="ac-mh-head">
            <span class="ac-mh-title">Time Attack</span>
            <span class="ac-mh-badge ac-mh-cal" data-r="mhTaCal">Calibrating</span>
            <span class="ac-mh-badge" data-r="mhTaLap">Lap 1</span>
          </div>
          <div class="ac-mh-main">
            <div class="ac-mh-col"><span class="ac-mh-sub">Clock</span>
              <span class="ac-mh-val ac-num" data-r="mhTaClock">--.-</span></div>
            <div class="ac-mh-col ac-mh-right"><span class="ac-mh-sub">Points</span>
              <span class="ac-mh-val ac-num" data-r="mhTaPoints" style="font-size:25px">0</span>
              <span class="ac-mh-sub ac-mh-neg" data-r="mhTaPen"></span></div>
          </div>
          <div class="ac-mh-ind" data-r="mhTaInd" role="status"></div>
        </div>
        <!-- Drag: compact christmas tree + distance / RT / ET / trap / series -->
        <div class="ac-mh-pane" data-r="mhDrag" hidden>
          <div class="ac-mh-head">
            <span class="ac-mh-title">Drag</span>
            <span class="ac-mh-badge" data-r="mhDragBadge">Staging</span>
          </div>
          <div class="ac-mh-tree" aria-label="Start tree">
            <div class="ac-mh-tstage">
              <span class="ac-mh-bulb ac-mh-pre" data-r="mhDragPre" title="Pre-stage"></span>
              <span class="ac-mh-bulb ac-mh-stg" data-r="mhDragStg" title="Stage"></span>
            </div>
            <div class="ac-mh-tambers">
              <span class="ac-mh-bulb ac-mh-amber" data-r="mhDragA0"></span>
              <span class="ac-mh-bulb ac-mh-amber" data-r="mhDragA1"></span>
              <span class="ac-mh-bulb ac-mh-amber" data-r="mhDragA2"></span>
            </div>
            <div class="ac-mh-tbig">
              <span class="ac-mh-bulb ac-mh-green" data-r="mhDragGreen" title="Green"></span>
              <span class="ac-mh-bulb ac-mh-red" data-r="mhDragRed" title="Red light"></span>
            </div>
          </div>
          <div class="ac-mh-line"><span>Dist</span><span class="ac-num" data-r="mhDragDist">--</span></div>
          <div class="ac-mh-grid">
            <div class="ac-mh-cell"><span>RT (s)</span><b class="ac-num" data-r="mhDragRt">—</b></div>
            <div class="ac-mh-cell"><span>ET (s)</span><b class="ac-num" data-r="mhDragEt">—</b></div>
            <div class="ac-mh-cell"><span>Trap km/h</span><b class="ac-num" data-r="mhDragTrap">—</b></div>
            <div class="ac-mh-cell"><span>Series</span><b class="ac-num" data-r="mhDragSeries">—</b></div>
          </div>
        </div>
      </section>

      <section class="ac-speedo" data-r="speedo" aria-label="Speedometer">
        <div class="ac-speedo-back" aria-hidden="true"></div>
        <div class="ac-leds" data-r="leds" aria-hidden="true"></div>
        <div class="ac-cluster">
          <div class="ac-fuel-block">
            <div><span class="ac-label">Fuel:</span> <span class="ac-num" data-r="fuelVal">--</span></div>
            <div class="ac-bar"><div class="ac-bar-fill ac-fuel-fill" data-r="fuelBar"></div></div>
            <div><span class="ac-label">Laps:</span> <span class="ac-num" data-r="lapsLeft">--</span></div>
            <div><span class="ac-label">Fuel/Lap:</span> <span class="ac-num" data-r="fuelLap">--</span></div>
            <div style="margin-top:6px"><span class="ac-label">Dmg:</span> <span class="ac-num" data-r="damageVal">--</span></div>
            <div class="ac-bar"><div class="ac-bar-fill ac-damage-fill" data-r="damageBar"></div></div>
          </div>
          <div class="ac-dial">
            <svg viewBox="0 0 220 220" aria-hidden="true">
              <circle class="ac-rpm-track" cx="110" cy="110" r="${ARC_R}" fill="none" stroke-width="8"
                stroke-linecap="round" stroke-dasharray="${ARC_LEN} ${ARC_C}"
                transform="rotate(120 110 110)"/>
              <circle class="ac-rpm-arc" data-r="rpmArc" cx="110" cy="110" r="${ARC_R}" fill="none"
                stroke-width="8" stroke-linecap="round" stroke-dasharray="${ARC_LEN} ${ARC_C}"
                stroke-dashoffset="${ARC_LEN}" transform="rotate(120 110 110)"/>
            </svg>
            <div class="ac-gear ac-num" data-r="gear">N</div>
          </div>
          <div class="ac-speed-block">
            <div class="ac-rpm-num ac-num"><span data-r="rpm">0</span><small>RPM</small></div>
            <div class="ac-speed-unit" data-r="speedUnit">km/h</div>
            <div class="ac-speed ac-num" data-r="speed">0</div>
          </div>
        </div>
        <div class="ac-steer" aria-hidden="true"><div class="ac-steer-dot" data-r="steerDot"></div></div>
        <div class="ac-strip">
          <div class="ac-strip-row"><div class="ac-strip-fill ac-throttle-fill" data-r="throttle"></div>
            <span class="ac-strip-label">Throttle</span><span style="flex:1"></span>
            <span class="ac-strip-cell" data-r="tcCell">TC: --</span></div>
          <div class="ac-strip-row"><div class="ac-strip-fill ac-brake-fill" data-r="brake"></div>
            <span class="ac-strip-label">Brake</span><span style="flex:1"></span>
            <span class="ac-strip-cell" data-r="absCell">ABS: --</span>
            <span class="ac-strip-cell" data-r="bbCell"></span></div>
          <div class="ac-strip-row"><div class="ac-strip-fill ac-clutch-fill" data-r="clutch"></div>
            <span class="ac-strip-label">CL</span>
            <div class="ac-assists" data-r="assists"></div></div>
        </div>
      </section>

      <div class="ac-centre">
        <!-- Lights first: a flag/warning appearing at lights-out must not
             shove the housing down (recon: lights above banner stack). -->
        <div class="ac-lights" data-r="lights" aria-hidden="true">
          ${'<div class="ac-light"></div>'.repeat(5)}
        </div>
        <div class="ac-go" data-r="go">GO!</div>
        <div class="ac-flag-banner" data-r="flagBanner" role="status"><span class="ac-flag-glyph"></span><span class="ac-flag-title" data-r="flagTitle"></span></div>
        <div class="ac-warning" data-r="warning"><header>Warning</header><div class="ac-warn-body" data-r="warnBody"></div></div>
        <div class="ac-wrongway" data-r="wrongWay">! Wrong Way !</div>
        <div class="ac-paused" data-r="paused">Paused</div>
        <div class="ac-finish-strip" data-r="finishStrip"></div>
        <div class="ac-toast" data-r="toast" role="status" aria-live="polite"></div>
      </div>

      <div class="ac-f9-stripe" data-r="f9Stripe" hidden>
        <span class="ac-f9-pill" data-r="f9Pill">F9: LEADER</span>
        <div class="ac-f9-chips" data-r="f9Chips"></div>
      </div>

      <section class="ac-tab-board" data-r="tabBoard" aria-label="Full-field classification" hidden>
        <div class="ac-tab-head"><span class="ac-tab-title">Classification</span><span class="ac-tab-hint">Hold Tab</span></div>
        <div class="ac-tab-cols"><span>POS</span><span>DRIVER</span><span>CAR</span><span>LAP</span><span>BEST</span><span>GAP</span></div>
        <div class="ac-tab-rows" data-r="tabRows"></div>
      </section>

      <div class="ac-radar" data-r="radar" aria-hidden="true"><canvas data-r="radarCanvas" width="272" height="272"></canvas></div>
      <div class="ac-hint" data-r="hint"></div>
      <div class="ac-touch-slot" data-r="touchSlot"></div>`;

    this.r = {};
    this.el.querySelectorAll('[data-r]').forEach((n) => { this.r[n.dataset.r] = n; });
    this.leds = [];
    for (let i = 0; i < 15; i++) {
      const led = document.createElement('div');
      led.className = 'ac-led ' + (i < 5 ? 'ac-led-g' : i < 10 ? 'ac-led-r' : 'ac-led-b');
      this.r.leds.appendChild(led);
      this.leds.push(led);
    }
    this.sectorDots = [];
    this.sectorCount = 0;
    this.lights = [...this.r.lights.children];
    rootEl.appendChild(this.el);

    this.onCoarseChange = () => { this.touchTried = false; this.maybeTouch(); };
    this.coarse?.addEventListener?.('change', this.onCoarseChange);
    this.initChildren();
    this.maybeTouch();
  }

  // ---- team modules (static ES imports, constructed synchronously) ----
  initChildren() {
    try { this.MinimapClass = Minimap || FallbackMinimap; }
    catch { this.MinimapClass = FallbackMinimap; }
    try {
      // Short viewports: cap tower window + collapse tyres/damage so the
      // relative widget and tower both stay on screen at 720p (full stack
      // is ~900px; slot under timing panel is ~396px at 720p).
      const vh = window.innerHeight || 720;
      this.apps = typeof appsMod.createApps === 'function' ? appsMod.createApps({
        visible: ['standings', 'relative', 'tyres', 'damage'],
        collapsed: { tyres: vh < 900, damage: vh < 900 },
        // Iter1 shot: 7-row tower pushed player row below fold at 720p.
        maxStandingRows: vh <= 800 ? 6 : vh <= 1000 ? 10 : 16,
        relativeAhead: vh <= 800 ? 3 : 4,
        relativeBehind: vh <= 800 ? 2 : 3,
      }) : null;
    } catch { this.apps = null; }
    if (!this.apps) {
      try { this.apps = fallbackApps(); } catch { this.apps = null; }
    }
    if (this.apps?.element) this.r.appsSlot.appendChild(this.apps.element);
    try {
      this.deltaBar = typeof deltaMod.createDeltaBar === 'function'
        ? deltaMod.createDeltaBar() : null;
    } catch { this.deltaBar = null; }
    if (!this.deltaBar) {
      try { this.deltaBar = fallbackDeltaBar(); } catch { this.deltaBar = null; }
    }
    if (this.deltaBar?.element) this.r.deltaSlot.appendChild(this.deltaBar.element);
    try {
      // Quick-pit menu (AC1 clone): fixed-position, appended to the HUD root;
      // edits/confirms bubble via web-ac:quick-pit-* events to game.js (avoid
      // passing callbacks too, or each edit/confirm fires twice).
      this.quickPit = typeof appsMod.createQuickPitApp === 'function'
        ? appsMod.createQuickPitApp({})
        : null;
      if (this.quickPit?.element) this.el.appendChild(this.quickPit.element);
    } catch { this.quickPit = null; }
  }

  async maybeTouch() {
    if (this.destroyed || this.touch || this.touchTried) return;
    if (!this.coarse?.matches) return; // touch controls: coarse pointers only
    const input = this.game?.input ?? this.latest?.input ?? null;
    if (!input) return; // retry on first update once game.input exists
    this.touchTried = true;
    try {
      const mod = await import('./touchControls.js');
      if (this.destroyed || !mod?.createTouchControls) return;
      this.touch = mod.createTouchControls(input);
      if (this.touch?.element) this.r.touchSlot.appendChild(this.touch.element);
    } catch { /* no touch module — HUD still works */ }
  }

  ensureMinimap(trackDef, settings) {
    const key = trackDef?.id ?? trackDef?.name ?? (trackDef ? 'track' : 'none');
    if (this.minimap && key === this.minimapKey) return;
    try { this.minimap?.unmount?.(); this.minimap?.destroy?.(); } catch { /* ignore */ }
    this.minimapKey = key;
    try {
      const Ctor = this.MinimapClass || FallbackMinimap;
      this.minimap = settings && typeof settings === 'object'
        ? new Ctor(trackDef, { settings })
        : new Ctor(trackDef);
      try { this.minimap?.applySettings?.(settings); } catch { /* minimap prefs */ }
    } catch {
      try { this.minimap = new FallbackMinimap(trackDef); } catch { this.minimap = null; }
    }
    this.r.minimapSlot.replaceChildren();
    if (this.minimap?.element) this.r.minimapSlot.appendChild(this.minimap.element);
    this.cache.minimapSettings = minimapSettingsSig(settings);
  }

  // ---- cached DOM writes (only touch the DOM when a value changes) ----
  setText(key, el, txt) {
    if (this.cache[key] !== txt) { this.cache[key] = txt; el.textContent = txt; }
  }
  setClass(key, el, cls) {
    if (this.cache[key] !== cls) { this.cache[key] = cls; el.className = cls; }
  }
  toggle(key, el, cls, on) {
    const v = on ? 1 : 0;
    if (this.cache[key] !== v) { this.cache[key] = v; el.classList.toggle(cls, !!on); }
  }
  setScale(key, el, v) {
    const r = Math.round(clamp(v, 0, 1) * 200) / 200;
    if (this.cache[key] !== r) { this.cache[key] = r; el.style.transform = `scaleX(${r})`; }
  }

  update(data) {
    if (this.destroyed) return;
    this.latest = data || {};
    if (this.raf) return; // coalesce bursts into one paint per frame
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      if (!this.destroyed) this.render(this.latest);
    });
  }

  showToast(text, type, now) {
    const kind = /session best|fastest lap/i.test(text) ? 'best'
      : /invalid|penalt|wrong|cut|warn|disqual/i.test(text) ? 'bad'
      : /final|last lap/i.test(text) ? 'warn'
      : /finish|best|personal|record|green|go\b/i.test(text) ? 'good' : 'info';
    const t = type || kind;
    this.setText('toast', this.r.toast, text);
    this.setClass('toastCls', this.r.toast,
      'ac-toast ac-show' + (t === 'bad' ? ' ac-toast-bad' : t === 'good' ? ' ac-toast-good'
        : t === 'best' || t === 'purple' ? ' ac-toast-best' : t === 'info' ? ' ac-toast-info' : ''));
    this.cache.toastOn = 1;
    this.toastUntil = now + 3400;
  }

  render(data) {
    const now = performance.now();
    const settings = data.settings || this.game.settings || {};
    const show = settings.showHud !== false && settings.hud !== false;
    if (this.cache.shown !== show) {
      this.cache.shown = show;
      this.el.style.display = show ? '' : 'none';
    }
    if (!show) return;

    const state = data.state || {};
    const lap = data.lapInfo || {};
    const standings = Array.isArray(data.standings) ? data.standings : [];
    const playerIndex = has(data.playerIndex) ? Math.round(+data.playerIndex) : -1;
    const carDef = data.carDef || this.game.carDef || {};
    const trackDef = data.trackDef || this.game.trackDef || null;
    const phase = data.phase || this.game.phase || '';
    const mode = data.mode || this.game.mode || '';

    this.ensureMinimap(trackDef, settings);
    const mmSig = minimapSettingsSig(settings);
    if (this.cache.minimapSettings !== mmSig) {
      this.cache.minimapSettings = mmSig;
      try { this.minimap?.applySettings?.(settings); } catch { /* minimap prefs */ }
    }
    const appsSig = appsSettingsSig(settings);
    if (this.cache.appsSettings !== appsSig) {
      this.cache.appsSettings = appsSig;
      try { this.apps?.applySettings?.(settings); } catch { /* app prefs */ }
    }
    this.maybeTouch();
    this.renderSpeedo(data, state, settings, carDef, lap);
    this.renderTiming(data, lap, mode, trackDef, carDef);
    this.renderPosition(data, lap, standings, playerIndex);
    this.renderCentre(data, lap, state, phase, now);
    this.renderHint(data, settings, mode, now);
    try { this.renderRadar(data, settings); } catch { /* proximity radar is decorative */ }
    try { this.renderModeHud(data, state, lap, mode, phase, now); } catch { /* mode overlay is decorative */ }
    try { this.renderF9(data, standings, playerIndex, lap); } catch { /* stripe is decorative */ }
    try { this.renderTabBoard(data, standings, playerIndex, lap, carDef); } catch { /* leaderboard is decorative */ }

    // Team children — isolated so a faulty app can never kill the HUD.
    try {
      let positions = Array.isArray(data.positions) ? data.positions : null;
      if (!positions) {
        const src = standings.some((e) => has(e?.x) && has(e?.z)) ? standings
          : (has(state.x) && has(state.z) ? [state] : []);
        positions = src.map((e, i) => ({ x: num(e.x), z: num(e.z), isPlayer: i === playerIndex || src.length === 1 }));
      } else if (positions.some((p) => p && p.isPlayer === undefined)) {
        positions = positions.map((p, i) => ({ ...p, isPlayer: i === playerIndex }));
      }
      // Enrich with classification semantics minimap.js already supports:
      // leader dot, heading tick, yellow-sector arc (flagSector is 0-based).
      const byIndex = new Map(standings.map((e) => [e?.index, e]));
      positions = positions.map((p, i) => {
        const e = byIndex.get(i) || standings.find((s) => s?.isPlayer && p.isPlayer);
        return { ...p, position: e?.position, isLeader: e?.position === 1,
                 color: e?.color, inPit: e?.inPit };
      });
      const yellowSectors = lap.sessionFlag === 'yellow' && has(lap.flagSector)
        ? [Math.round(+lap.flagSector)] : [];
      this.minimap?.update?.(positions,
        { yellowSectors, sectorCount: has(lap.sectorCount) ? +lap.sectorCount : 3 });
    } catch { /* minimap is decorative */ }
    try { this.apps?.update?.(data); } catch { /* apps are decorative */ }
    try { this.quickPit?.update?.(data); } catch { /* quick-pit menu is decorative */ }
    try {
      this.deltaBar?.update?.(has(lap.deltaMs) ? +lap.deltaMs : null, {
        invalid: isInvalid(lap, data),
        outLap: !!(lap.awaitingStart || lap.outLap),
        // Reference always named + timed (recon anti-pattern: unlabelled bar).
        reference: has(lap.bestLapMs) ? `Best ${fmtTime(lap.bestLapMs)}` : 'Best',
        pacingMsPerSec: has(lap.pacingMsPerSec) ? +lap.pacingMsPerSec : null,
        lap, // PB trace / T-cycle modes / lap splash (deltaBar.js)
      });
    } catch { /* decorative */ }
  }

  renderSpeedo(data, state, settings, carDef, lap = {}) {
    const kmh = has(state.speedKmh) ? Math.abs(+state.speedKmh)
      : has(state.speed) ? Math.abs(+state.speed) * 3.6
      : Math.hypot(num(state.vx), num(state.vz)) * 3.6;
    const units = String(settings.units || '').toLowerCase();
    const mph = units.includes('mph') || units.includes('imperial') || units === 'mi';
    this.setText('speed', this.r.speed, String(Math.round(mph ? kmh * 0.621371 : kmh)));
    this.setText('speedUnit', this.r.speedUnit, mph ? 'mph' : 'km/h');

    const gear = gearLabel(state.gear);
    this.setText('gear', this.r.gear, gear);

    const redline = has(carDef.redlineRpm) ? +carDef.redlineRpm
      : has(state.redlineRpm) ? +state.redlineRpm : 8000;
    const shiftRpm = has(carDef.shiftRpm) ? +carDef.shiftRpm
      : has(state.shiftRpm) ? +state.shiftRpm : redline * 0.97;
    const rpm = clamp(num(state.rpm), 0, redline * 1.08);
    const rawFrac = shiftRpm > 0 ? rpm / shiftRpm : 0;
    const redlineFrac = redline > 0 ? rpm / redline : 0;
    const validGear = gear !== 'N' && gear !== 'R';
    // Redline flash is gated on actual redline fraction (~96%), which aligns
    // with 99% of the default shiftRpm (0.97 * redline) without drifting when
    // a car defines a custom shiftRpm.
    const atRedline = validGear && redlineFrac >= 0.96;
    // One fraction drives arc + LEDs + gear (audit: denominators were split).
    // EMA-smoothed for shape cues; numeric RPM stays raw.
    const nowMs = performance.now();
    const dtMs = this.shiftEmaAt === undefined ? 16 : Math.min(250, nowMs - this.shiftEmaAt);
    this.shiftEmaAt = nowMs;
    const alpha = 1 - Math.exp(-dtMs / 50);
    this.shiftEma = this.shiftEma === undefined ? rawFrac
      : this.shiftEma + (rawFrac - this.shiftEma) * alpha;
    const shiftFrac = this.shiftEma;
    this.setText('rpm', this.r.rpm, String(Math.round(rpm)));
    const offset = Math.round(ARC_LEN * (1 - clamp(shiftFrac, 0, 1)) * 100) / 100;
    if (this.cache.arc !== offset) {
      this.cache.arc = offset;
      this.r.rpmArc.style.strokeDashoffset = String(offset);
    }
    this.toggle('arcHot', this.r.rpmArc, 'ac-hot', shiftFrac >= 0.95);
    this.toggle('arcFlash', this.r.rpmArc, 'ac-arc-flash', atRedline);
    // Shift LEDs from 70% of shift point: 5 green -> 5 red -> 5 blue, with a
    // continuous leading LED (--led-k) for a smooth sweep and a crisp 8Hz
    // blue flash above ~96% redline. See recon thresholds table.
    const ledF = shiftFrac < 0.70 ? 0 : clamp((shiftFrac - 0.70) / 0.02 + 1, 0, 15);
    let full = Math.floor(ledF + 1e-9);
    let partial = clamp(ledF - full, 0, 1);
    const prevLit = this.cache.leds || 0;
    // 1.5% falling-edge hysteresis so LEDs don't flicker on the limiter.
    if (full < prevLit && shiftFrac >= 0.70 + (prevLit - 1) * 0.02 - 0.015) {
      full = prevLit;
      partial = 0;
    }
    if (full !== prevLit) this.cache.leds = full;
    this.leds.forEach((led, i) => {
      const k = i < full ? 1 : (i === full ? partial : 0);
      const on = k > 0.02;
      const kq = Math.round(k * 20) / 20;
      const key = (on ? 1 : 0) + '|' + kq;
      const cacheKey = 'ledState' + i;
      if (this.cache[cacheKey] !== key) {
        this.cache[cacheKey] = key;
        led.classList.toggle('ac-on', on);
        led.style.setProperty('--led-k', String(kq));
      }
    });
    this.toggle('shiftFlash', this.r.leds, 'ac-shift-flash', atRedline);
    // Gear glyph: white normal, amber R, blue at optimum; pop on change
    // (red flash upshift, white downshift — MET convention).
    const gearNum = has(state.gear) ? Math.round(+state.gear) : 0;
    const gearCls = 'ac-gear ac-num' + (gear === 'R' ? ' ac-reverse'
      : atRedline ? ' ac-limiter' : '');
    if (this.prevGear !== null && gearNum !== this.prevGear) {
      this.r.gear.className = gearCls;
      void this.r.gear.offsetWidth; // restart pop animation
      this.r.gear.classList.add(gearNum > this.prevGear ? 'ac-pop-up' : 'ac-pop-down');
      this.cache.gearCls = gearCls + '|pop';
    } else if (this.cache.gearCls !== gearCls && !String(this.cache.gearCls || '').endsWith('|pop')) {
      this.cache.gearCls = gearCls;
      this.r.gear.className = gearCls;
    } else if (String(this.cache.gearCls || '').endsWith('|pop')
      && this.cache.gearCls !== gearCls + '|pop') {
      this.cache.gearCls = gearCls;
      this.r.gear.className = gearCls;
    }
    this.prevGear = gearNum;
    const totalLaps = has(lap.totalLaps) ? +lap.totalLaps : 0;
    const lapNo = has(lap.lap) ? Math.max(1, Math.round(+lap.lap)) : 1;
    const fuelNow = frac(state.fuel ?? data.fuel,
      carDef.fuelCapacityL ?? carDef.fuelCapacity ?? carDef.tankCapacityL ?? carDef.tankCapacity);
    if (fuelNow !== null && lapNo !== this.fuelLapNo) {
      if (this.fuelAtLapStart !== null && lapNo > (this.fuelLapNo ?? 0)) {
        const used = (this.fuelAtLapStart - fuelNow) / (lapNo - this.fuelLapNo);
        if (used > 0.0005 && used < 0.5) this.fuelPerLap = used;
      }
      this.fuelAtLapStart = fuelNow; this.fuelLapNo = lapNo;
    }
    const estLaps = fuelNow !== null && this.fuelPerLap ? fuelNow / this.fuelPerLap : null;
    this.setText('lapsLeft', this.r.lapsLeft,
      estLaps !== null ? estLaps.toFixed(1) : '--');
    this.toggle('lapsLow', this.r.lapsLeft, 'ac-low',
      estLaps !== null && totalLaps > 0 && estLaps < totalLaps - lapNo + 1);
    this.setText('fuelLap', this.r.fuelLap,
      this.fuelPerLap ? `${(this.fuelPerLap * 100).toFixed(1)}%` : '--');

    // Pedals: accept input from data, state, or the live game input object.
    const gi = this.game.input || {};
    const inp = [data.input, state.input, gi.current, gi.state, gi.touchState, gi.last, gi.value]
      .find((o) => o && (has(o.throttle) || has(o.brake))) || {};
    const pedal = (v) => (has(v) ? clamp(+v > 1 ? +v / 100 : +v, 0, 1) : 0);
    this.setScale('thr', this.r.throttle, pedal(data.throttle ?? state.throttle ?? inp.throttle));
    this.setScale('brk', this.r.brake, pedal(data.brake ?? state.brake ?? inp.brake));
    this.setScale('clu', this.r.clutch, pedal(data.clutch ?? state.clutch ?? inp.clutch));
    this.toggle('tcActive', this.r.tcCell, 'ac-active', !!state.tcActive);
    this.toggle('absActive', this.r.absCell, 'ac-active', !!state.absActive);

    const steer = has(state.steeringAngle) ? clamp(+state.steeringAngle / 0.55, -1, 1)
      : has(inp.steer) ? clamp(+inp.steer, -1, 1) : 0;
    const steerPct = Math.round(steer * 460) / 10; // % of track width, +-46%
    if (this.cache.steer !== steerPct) {
      this.cache.steer = steerPct;
      this.r.steerDot.style.left = `calc(50% + ${steerPct}%)`;
      this.r.steerDot.style.transform = 'translate(-50%,-50%)';
    }

    const capacity = carDef.fuelCapacityL ?? carDef.fuelCapacity ?? carDef.tankCapacityL ?? carDef.tankCapacity;
    const fuel = frac(state.fuel ?? data.fuel, capacity);
    this.setScale('fuel', this.r.fuelBar, fuel ?? 0);
    this.setText('fuelVal', this.r.fuelVal,
      fuel === null ? '--'
        : has(state.fuel) && +state.fuel > 1 && has(capacity) ? `${(+state.fuel).toFixed(1)} l`
        : `${Math.round(fuel * 100)}%`);
    this.toggle('fuelLow', this.r.fuelVal, 'ac-low', fuel !== null && fuel < 0.1);

    const damage = frac(state.damage ?? data.damage);
    this.setScale('dmg', this.r.damageBar, damage ?? 0);
    this.setText('damageVal', this.r.damageVal, damage === null ? '--' : `${Math.round(damage * 100)}%`);
    this.toggle('dmgBad', this.r.damageVal, 'ac-bad', damage !== null && damage > 0.6);

    const a = data.assists || settings.assists || this.game.settings?.assists || settings;
    // ACC strip format is always n/12. WEB-AC assists are boolean, so ON maps
    // to the ACC mid default 6/12 and OFF to 0/12; numeric levels pass through.
    const cell = (name, v) => (v === undefined ? `${name}: --`
      : typeof v === 'number' ? `${name}: ${clamp(Math.round(v), 0, 12)} / 12`
      : `${name}: ${v ? '6 / 12' : '0 / 12'}`);
    this.setText('tcCell', this.r.tcCell, cell('TC', a.tc ?? a.tractionControl));
    this.setText('absCell', this.r.absCell, cell('ABS', a.abs));
    // BB from data if supplied, else the physics class bias (vehicle.js
    // brakeBias, FWD floored at 0.68) so the cell is never a blank hole.
    const classBias = { road: 0.63, gt3: 0.60, formula: 0.57, classic: 0.62, drift: 0.60 };
    let bb = a.brakeBalance ?? a.bb ?? state.brakeBias;
    if (!has(bb) && classBias[carDef.class] !== undefined) {
      bb = (carDef.drivetrain === 'FWD' ? Math.max(classBias[carDef.class], 0.68)
        : classBias[carDef.class]) * 100;
    }
    if (has(bb) && +bb <= 1) bb = +bb * 100; // fraction or percent both accepted
    this.setText('bbCell', this.r.bbCell, has(bb) ? `BB: ${(+bb).toFixed(1)} %` : '');
    // MAP is a fixed yellow row-3 cell in ACC; default 1/12 when no map data.
    const mapVal = a.map ?? a.ecuMap ?? a.engineMap ?? 1;
    const pills = [
      ['AUTO', a.autoGear ?? a.autoShift],
      ['STM', has(a.stability) ? +a.stability > 0 : a.stability],
    ].filter(([, v]) => v !== undefined);
    const sig = pills.map(([n, v]) => n + (v ? 1 : 0)).join(',') + '|MAP:' + (mapVal ?? '');
    if (this.cache.assists !== sig) {
      this.cache.assists = sig;
      const mapTxt = typeof mapVal === 'number'
        ? `MAP: ${clamp(Math.round(mapVal), 0, 12)} / 12`
        : `MAP: ${String(mapVal).replace(/[<>&"]/g, '')}`;
      this.r.assists.innerHTML = `<span class="ac-assist ac-map">${mapTxt}</span>`
        + '<span class="ac-assist ac-ff">FF</span>'
        + pills.map(([n, v]) => `<span class="ac-assist${v ? ' ac-on' : ''}">${n}</span>`).join('');
    }
  }

  renderTiming(data, lap, mode, trackDef, carDef) {
    const total = has(lap.totalLaps) ? +lap.totalLaps : has(data.totalLaps) ? +data.totalLaps : 0;
    const lapNo = has(lap.lap) ? Math.max(1, Math.round(+lap.lap)) : 1;
    this.setText('lap', this.r.lap, String(total > 0 ? Math.min(lapNo, total) : lapNo));
    this.setText('lapTotal', this.r.lapTotal, total > 0 ? `/${total}` : '');
    this.setText('mode', this.r.mode, String(mode || 'Race').replace(/([a-z])([A-Z])/g, '$1 $2'));
    const names = [trackDef?.name, carDef?.name].filter(Boolean).join('  ·  ');
    this.setText('trackName', this.r.trackName, names);
    if (this.cache.trackNameShow !== !!names) {
      this.cache.trackNameShow = !!names;
      this.r.trackName.style.display = names ? '' : 'none';
    }

    this.setText('cur', this.r.cur, fmtTime(lap.currentLapMs ?? lap.currentMs));
    this.setText('last', this.r.last, fmtTime(lap.lastLapMs ?? lap.lastMs));
    this.toggle('lastInvalid', this.r.last, 'ac-invalid', lap.lastLapValid === false);
    const bestMs = lap.bestLapMs ?? lap.bestMs;
    this.setText('best', this.r.best, fmtTime(bestMs));
    // Purple = session-fastest in the field, not merely own best (recon).
    this.toggle('bestPurple', this.r.best.parentElement, 'ac-best', !!lap.fastestLap);
    // PB: persistent per car+track (localStorage), never worse than session best.
    let pbMs = lap.pbMs ?? lap.personalBestMs ?? data.pbMs ?? null;
    const pbKey = `webac-pb:${trackDef?.id || trackDef?.name || '?'}:${carDef?.id || carDef?.name || '?'}`;
    if (this.pbCache[pbKey] === undefined) {
      try { const v = +localStorage.getItem(pbKey); this.pbCache[pbKey] = v > 0 ? v : null; }
      catch { this.pbCache[pbKey] = null; }
    }
    if (has(bestMs) && (this.pbCache[pbKey] === null || +bestMs < this.pbCache[pbKey])) {
      this.pbCache[pbKey] = +bestMs;
      try { localStorage.setItem(pbKey, String(Math.round(+bestMs))); } catch { /* private mode */ }
    }
    if (!has(pbMs)) pbMs = this.pbCache[pbKey];
    this.setText('pb', this.r.pb, fmtTime(pbMs));
    // New session best -> purple toast (green PB handled by message channel).
    if (has(bestMs) && this.prevBestMs !== null && +bestMs < this.prevBestMs - 0.5) {
      this.showToast(lap.fastestLap ? 'Session Best' : 'Personal Best',
        lap.fastestLap ? 'best' : 'good', performance.now());
    }
    if (has(bestMs)) this.prevBestMs = +bestMs;
    const invalid = isInvalid(lap, data);
    this.toggle('curInvalid', this.r.cur, 'ac-invalid', invalid);
    this.toggle('invalidTag', this.r.invalidTag, 'ac-show', invalid);
    const delta = lap.deltaMs;
    this.setText('pred', this.r.pred,
      has(bestMs) && has(delta) && !invalid ? fmtTime(+bestMs + +delta) : '--:--.---'); // PRED = ref + delta
    this.toggle('predInvalid', this.r.pred, 'ac-invalid', invalid);
    const tSec = has(data.time) ? Math.max(0, +data.time) : null;
    this.setText('sessClock', this.r.sessClock, tSec === null ? '0:00'
      : `${Math.floor(tSec / 60)}:${String(Math.floor(tSec % 60)).padStart(2, '0')}`);
    this.setText('sessMode', this.r.sessMode, String(mode || 'Race'));
    this.setText('sessLap', this.r.sessLap, total > 0 ? `Lap ${Math.min(lapNo, total)}/${total}` : `Lap ${lapNo}`);
    this.setText('delta', this.r.delta, fmtDelta(delta));
    this.setClass('deltaCls', this.r.delta,
      'ac-delta-val ac-num ' + (!has(delta) || Math.abs(+delta) < 30 ? 'ac-neutral' // 30ms even band = deltaBar
        : +delta < 0 ? 'ac-good' : 'ac-bad')); // negative = faster = green

    const sectorCount = clamp(has(lap.sectorCount) ? Math.round(+lap.sectorCount) : 3, 1, 9);
    if (sectorCount !== this.sectorCount) {
      this.sectorCount = sectorCount;
      this.r.sectorDots.replaceChildren();
      this.sectorDots = Array.from({ length: sectorCount }, (_, i) => {
        const d = document.createElement('span');
        d.className = 'ac-sector-dot'; d.textContent = `S${i + 1}`;
        this.r.sectorDots.appendChild(d);
        return d;
      });
      this.cache.sector = null;
    }
    // Director sector is 0-based (0 = S1). Completed chips: purple session-best
    // sector, green PB sector, yellow slower (recon); current chip yellow.
    const sector = has(lap.sector) ? clamp(Math.round(+lap.sector), 0, sectorCount - 1) : 0;
    this.setText('sectorLabel', this.r.sectorLabel, `Sector ${sector + 1}`);
    const curSecs = Array.isArray(lap.currentSectorsMs) ? lap.currentSectorsMs : [];
    const bestSecs = Array.isArray(lap.bestSectorsMs) ? lap.bestSectorsMs : [];
    const sig = `${sector}|${curSecs.map((v) => (has(v) ? Math.round(v) : '')).join(',')}|${lap.fastestLap ? 1 : 0}`;
    if (this.cache.sector !== sig) {
      this.cache.sector = sig;
      this.sectorDots.forEach((dot, i) => {
        let cls = 'ac-sector-dot';
        if (i === sector) cls += ' ac-on';
        else if (i < sector || has(curSecs[i])) {
          const t = curSecs[i], b = bestSecs[i];
          cls += has(t) && has(b) && +t <= +b + 0.5 ? (lap.fastestLap ? ' ac-best' : ' ac-done')
            : has(t) ? ' ac-slower' : ' ac-done';
          if (has(t)) dot.textContent = `S${i + 1} ${(t / 1000).toFixed(1)}`;
        }
        if (i >= sector && !has(curSecs[i])) dot.textContent = `S${i + 1}`;
        dot.className = cls;
      });
    }
  }

  renderPosition(data, lap, standings, playerIndex) {
    const showGaps = data.settings?.video?.timeGap !== false;
    const pos = has(lap.position) ? Math.round(+lap.position)
      : playerIndex >= 0 ? playerIndex + 1 : null;
    const total = standings.length || (has(lap.totalCars) ? +lap.totalCars : 0);
    this.setText('pos', this.r.pos, pos ? String(pos) : '-');
    this.toggle('p1', this.r.posChip, 'ac-p1', pos === 1);
    this.setText('posTotal', this.r.posTotal, total ? `/${total}` : '');
    this.setText('gap', this.r.gap, showGaps ? fmtGap(lap.gapSec ?? lap.gap, pos) : '—');
    const nameOf = (e) => (e ? String(e.name || e.driver || '') : '');
    this.setText('ahead', this.r.ahead, pos && pos > 1 && nameOf(standings[pos - 2]) ? `▲ ${nameOf(standings[pos - 2])}` : '');
    this.setText('behind', this.r.behind, pos && nameOf(standings[pos]) ? `▼ ${nameOf(standings[pos])}` : '');
    if (pos && this.prevPosition && pos !== this.prevPosition) {
      const panel = this.r.posChip;
      panel.classList.remove('ac-pos-gain', 'ac-pos-loss');
      void panel.offsetWidth; // restart the pulse animation
      panel.classList.add(pos < this.prevPosition ? 'ac-pos-gain' : 'ac-pos-loss');
    }
    if (pos) this.prevPosition = pos;
  }

  renderCentre(data, lap, state, phase, now) {
    const countdown = has(data.countdown) ? +data.countdown : null;
    if ((this.prevCountdown !== null && this.prevCountdown > 0 && (countdown === null || countdown <= 0))
      || (this.prevPhase === 'countdown' && (phase === 'running' || phase === 'race'))) {
      this.goUntil = now + 1000; // housing lingers 1s after lights-out
    }
    this.prevCountdown = countdown;
    this.prevPhase = phase;

    // Start lights (vanilla AC): director.startLights is authoritative —
    // dark housing through get-ready, reds 1..5 at 1 s intervals, random
    // hold, ALL OUT together = GO. No green lamps, no GO! splash; housing
    // lingers ~1 s after lights-out with lamps dark, then hides.
    const sl = data.startLights || null;
    const counting = countdown !== null && countdown > 0;
    const go = !counting && now < this.goUntil;
    this.toggle('lightsShow', this.r.lights, 'ac-show', (counting || go) && (!sl || sl.total > 0));
    this.toggle('goShow', this.r.go, 'ac-show', false);
    const lit = counting
      ? (sl ? clamp(Math.round(sl.lit) || 0, 0, 5) : clamp(6 - Math.ceil(countdown), 1, 5))
      : 0;
    const lightKey = lit;
    if (this.cache.lights !== lightKey) {
      this.cache.lights = lightKey;
      this.lights.forEach((l, i) => {
        l.className = 'ac-light' + (i < lit ? ' ac-red' : '');
      });
    }

    // Flags: director lapInfo.flag/sessionFlag/flagSector (0-based sector).
    // Priority black > chequered > blue > yellow > white; green is a brief
    // flash on transition only (vanilla AC: no persistent green widget).
    const flag = lap.flag || lap.sessionFlag || data.flag || null;
    if (flag === 'green' && this.prevFlag !== 'green' && this.prevFlag !== null) {
      this.greenFlagUntil = now + 2500;
    }
    if (flag !== this.prevFlag) this.prevFlag = flag;
    const showFlag = flag && flag !== 'green' ? flag
      : flag === 'green' && now < this.greenFlagUntil ? 'green' : null;
    const flagText = !showFlag ? '' : showFlag === 'yellow'
      ? `Yellow Flag${has(lap.flagSector) ? ` · Sector ${Math.round(+lap.flagSector) + 1}` : ''}`
      : showFlag === 'blue' ? 'Blue Flag'
      : showFlag === 'chequered' ? 'Chequered Flag'
      : showFlag === 'black' ? 'Black Flag'
      : showFlag === 'white' ? 'White Flag' : 'Green Flag';
    this.setText('flagTitle', this.r.flagTitle, flagText);
    this.setClass('flagCls', this.r.flagBanner,
      'ac-flag-banner' + (showFlag ? ` ac-show ac-flag-${showFlag}` : ''));
    this.toggle('flagOn', this.el, 'ac-flag-on', !!showFlag);

    const wrongWay = !!(data.wrongWay || lap.wrongWay || state.wrongWay);
    this.toggle('wrongWay', this.r.wrongWay, 'ac-show', wrongWay);
    this.toggle('paused', this.r.paused, 'ac-show', phase === 'paused' || !!data.paused);
    const finished = phase === 'finished' || phase === 'results' || !!lap.finished;
    this.toggle('finishStrip', this.r.finishStrip, 'ac-show', finished);
    const penalty = lap.penalty ?? data.penalty;
    const warnText = penalty ? String(penalty === true ? 'Penalty' : penalty)
      : data.pitLimiter || state.pitLimiter ? 'Pit limiter' : '';
    this.setText('warnBody', this.r.warnBody, warnText);
    this.toggle('warning', this.r.warning, 'ac-show', !!warnText && !wrongWay);

    // Explicit message from the race director (string or {text,type}).
    const msg = data.message;
    const msgText = typeof msg === 'string' ? msg : msg?.text || msg?.message || '';
    const msgKey = msgText ? `${msgText}|${msg?.type || msg?.kind || ''}` : '';
    if (msgKey && msgKey !== this.lastMessageKey) {
      this.showToast(msgText, msg?.type || msg?.kind, now);
    }
    this.lastMessageKey = msgKey;

    // Derived race events.
    const total = has(lap.totalLaps) ? +lap.totalLaps : has(data.totalLaps) ? +data.totalLaps : 0;
    const lapNo = has(lap.lap) ? Math.round(+lap.lap) : 0;
    if (total > 1 && lapNo === total && !finished && this.finalLapShownFor !== lapNo) {
      this.finalLapShownFor = lapNo;
      if (!msgText) this.showToast('Final Lap', 'warn', now);
    }
    const invalid = isInvalid(lap, data);
    if (invalid && !this.wasInvalid && !msgText) this.showToast('Lap Invalid', 'bad', now);
    this.wasInvalid = invalid;
    if (finished && phase !== 'results' && this.cache.finishToast !== 1) {
      this.cache.finishToast = 1;
      if (!msgText) this.showToast('Finish', 'good', now);
    }
    if (this.cache.toastOn && now > this.toastUntil) {
      this.cache.toastOn = 0;
      this.setClass('toastCls', this.r.toast, 'ac-toast');
    }
  }

  renderHint(data, settings, mode, now) {
    const camera = data.cameraMode || data.camera || settings.camera || this.game.cameraMode || this.game.camera?.mode || '';
    const parts = [mode, camera && `${camera} cam`,
      this.coarse?.matches ? 'Touch controls' : 'C camera · Esc pause · R reset']
      .filter(Boolean).join('  ·  ');
    if (this.hintKey !== parts) {
      this.hintKey = parts;
      this.hintShownAt = now;
      this.setText('hint', this.r.hint, parts);
    }
    this.toggle('hintFaded', this.r.hint, 'ac-faded', now - this.hintShownAt > 7000);
  }

  // ---- Helicorsa-style proximity radar (lower-middle, HiDPI canvas) ----
  // Reads data.cars = [{ x, z, heading, isPlayer, speedKmh }]. Hidden with
  // opacity 0 / pointer-events none when absent, solo or nobody within 14 m;
  // while hidden it does not touch the canvas or its 2D context at all.
  renderRadar(data, settings) {
    const enabled = uiModulesAllow(settings, ['radar', 'proximity', 'proximityRadar']);
    const cars = enabled && Array.isArray(data?.cars) ? data.cars : null;
    let player = null;
    const rivals = [];
    if (cars && cars.length > 1) {
      player = cars.find((c) => c && typeof c === 'object' && c.isPlayer === true) || null;
      if (!player && has(data.playerIndex)) {
        const pi = Math.round(+data.playerIndex);
        const cand = cars[pi];
        if (cand && typeof cand === 'object') player = cand;
      }
      if (player && has(player.x) && has(player.z)) {
        const px = +player.x, pz = +player.z;
        const ph = has(player.heading) ? +player.heading : 0;
        const RANGE = 14;
        for (const c of cars) {
          if (!c || typeof c !== 'object' || c === player || c.isPlayer === true) continue;
          if (!has(c.x) || !has(c.z)) continue;
          const rivalHeading = has(c.heading) ? +c.heading : ph;
          const local = radarRelative(px, pz, ph, +c.x, +c.z, rivalHeading);
          if (!(local.distance <= RANGE)) continue;
          rivals.push({
            dist: local.distance,
            forward: local.forward,
            right: local.right,
            rel: local.rel,
          });
        }
      }
    }
    const show = !!(enabled && player && rivals.length > 0);
    if (!show) {
      if (this.radarVisible) {
        this.radarVisible = false;
        this.radarKey = '';
        this.r.radar?.classList?.remove('ac-show');
      }
      return; // zero canvas redraws while hidden
    }
    if (!this.radarVisible) {
      this.radarVisible = true;
      this.r.radar?.classList?.add('ac-show');
    }
    rivals.sort((a, b) => a.dist - b.dist);
    const key = rivals.map((r) => `${r.right.toFixed(2)},${r.forward.toFixed(2)},${r.rel.toFixed(3)}`).join('|');
    if (key === this.radarKey) return;
    this.radarKey = key;
    this.drawRadar(rivals);
  }

  drawRadar(rivals) {
    const canvas = this.r?.radarCanvas;
    if (!canvas) return;
    const dpr = Math.min(3, Math.max(1,
      (typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio))
        ? window.devicePixelRatio : 1));
    const sizePx = Math.round(136 * dpr);
    if (this.radarDpr !== dpr || canvas.width !== sizePx || canvas.height !== sizePx) {
      this.radarDpr = dpr;
      canvas.width = sizePx;
      canvas.height = sizePx;
      this.radarCtx = null;
    }
    let ctx = this.radarCtx;
    if (!ctx || ctx.canvas !== canvas) {
      try { ctx = canvas.getContext('2d'); } catch { ctx = null; }
      this.radarCtx = ctx;
    }
    if (!ctx) return;
    if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    else if (typeof ctx.scale === 'function') ctx.scale(dpr, dpr);

    const S = 136, cx = S / 2, cy = S / 2;
    const RANGE = 14, R = 62, pxPerM = R / RANGE;
    ctx.clearRect(0, 0, S, S);

    // Subtle translucent dark circular backdrop.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R + 4, 0, Math.PI * 2);
    if (typeof ctx.createRadialGradient === 'function') {
      const bg = ctx.createRadialGradient(cx, cy, 6, cx, cy, R + 4);
      bg.addColorStop(0, 'rgba(10,14,20,.36)');
      bg.addColorStop(0.72, 'rgba(8,11,16,.52)');
      bg.addColorStop(1, 'rgba(6,9,13,.72)');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = 'rgba(8,11,16,.52)';
    }
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.stroke();
    ctx.restore();

    // Clip the playfield to the disc so cars at the 14 m rim stay tidy.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R + 2.5, 0, Math.PI * 2);
    ctx.clip();

    // Thin concentric 5 m / 10 m guide rings + forward tick.
    for (const m of [5, 10]) {
      ctx.beginPath();
      ctx.arc(cx, cy, m * pxPerM, 0, Math.PI * 2);
      ctx.strokeStyle = m === 5 ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.17)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy - R + 1);
    ctx.lineTo(cx, cy - R + 5);
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Curved left/right proximity arcs: faint tracks always, glowing amber
    // (< 8 m) or red (< 4 m) when a rival is alongside.
    let leftBest = null, rightBest = null;
    for (const r of rivals) {
      if (Math.abs(r.forward) <= 3.5 && Math.abs(r.right) >= 1.2) {
        if (r.right < 0) leftBest = leftBest === null ? r.dist : Math.min(leftBest, r.dist);
        else rightBest = rightBest === null ? r.dist : Math.min(rightBest, r.dist);
      }
    }
    const ARC_R = 56.5, ARC_SPAN = 0.5;
    for (const [centre, nearDist] of [[Math.PI, leftBest], [0, rightBest]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, ARC_R, centre - ARC_SPAN, centre + ARC_SPAN);
      ctx.strokeStyle = 'rgba(255,255,255,.08)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.stroke();
      if (nearDist !== null) {
        const col = nearDist < 4 ? '#ff3b30' : '#ffb300';
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, ARC_R, centre - ARC_SPAN, centre + ARC_SPAN);
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 9;
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }
    }

    const roundedRect = (x, y, w, h, rad) => {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, rad);
      else ctx.rect(x, y, w, h);
    };

    // Rival cars (farthest first so the closest sits on top).
    for (let i = rivals.length - 1; i >= 0; i--) {
      const r = rivals[i];
      const sx = cx + r.right * pxPerM;
      const sy = cy - r.forward * pxPerM;
      const hot = r.dist < 4;
      const warm = !hot && r.dist < 8;
      const fill = hot ? '#ff3b30' : warm ? '#ffb300' : 'rgba(232,237,242,.94)';
      const stroke = hot ? 'rgba(80,8,4,.85)' : warm ? 'rgba(60,36,0,.85)' : 'rgba(8,11,16,.85)';
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(r.rel); // rival nose: relative heading, 0 = straight up
      if (hot || warm) {
        ctx.shadowColor = hot ? 'rgba(255,59,48,.95)' : 'rgba(255,179,0,.85)';
        ctx.shadowBlur = hot ? 11 : 7;
      } else {
        ctx.shadowColor = 'rgba(232,237,242,.4)';
        ctx.shadowBlur = 3;
      }
      roundedRect(-3.7, -6.3, 7.4, 12.6, 1.8);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; // nose highlight
      ctx.fillRect(-2.3, -5.4, 4.6, 1.6);
      ctx.fillStyle = 'rgba(0,0,0,.38)';        // windscreen band
      ctx.fillRect(-2.5, -0.9, 5, 1.5);
      ctx.restore();
    }

    // Player car footprint: centered, always pointing straight up.
    ctx.save();
    ctx.translate(cx, cy);
    roundedRect(-4.1, -7.25, 8.2, 14.5, 1.9);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,11,16,.88)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#2f8cff';
    ctx.fillRect(-2.1, -6.3, 4.2, 2.0);
    ctx.fillStyle = 'rgba(8,11,16,.55)';
    ctx.fillRect(-2.6, -1.4, 5.2, 1.6);
    ctx.restore();
    ctx.restore();
  }

  // ---- round 3 compact mode overlays: Drift / Time Attack / Drag ----
  // Driven by data.modeState / data.tree (falls back to lapInfo.modeState /
  // lapInfo.tree, which the director already includes). Standard Race /
  // Practice / Hotlap (timetrial) / Quali hide the overlay completely.
  renderModeHud(data, state, lap, mode, phase, now) {
    const ms = (data.modeState && typeof data.modeState === 'object') ? data.modeState
      : (lap.modeState && typeof lap.modeState === 'object') ? lap.modeState : null;
    const tree = (data.tree && typeof data.tree === 'object') ? data.tree
      : (lap.tree && typeof lap.tree === 'object') ? lap.tree : null;
    const snap = (ms && ms.snapshot && typeof ms.snapshot === 'object') ? ms.snapshot : null;
    const msModeRaw = normMode(ms && ms.mode);
    const msMode = (msModeRaw === 'drift' || msModeRaw === 'timeattack' || msModeRaw === 'drag')
      ? msModeRaw : normMode(snap && snap.mode);
    const declared = normMode(data.mode || mode);
    const kind = msMode || ((!ms && (declared === 'drift' || declared === 'timeattack' || declared === 'drag'))
      ? declared : (!ms && tree) ? 'drag' : '');
    const show = !!kind && (!!ms || !!tree);
    const shownKind = show ? kind : '';
    if (this.cache.mhKind !== shownKind) {
      this.cache.mhKind = shownKind;
      this.r.modeHud.hidden = !show;
      this.r.mhDrift.hidden = shownKind !== 'drift';
      this.r.mhTa.hidden = shownKind !== 'timeattack';
      this.r.mhDrag.hidden = shownKind !== 'drag';
    }
    if (!show) return;
    if (this.modeHudState.kind !== kind) {
      this.modeHudState.kind = kind;
      this.modeHudState.ta = null;
      this.modeHudState.taFlashUntil = 0;
    }
    const dtSec = clamp((now - (this.modeHudState.lastNow || now)) / 1000, 0, 0.5);
    this.modeHudState.lastNow = now;
    const finished = phase === 'finished' || phase === 'results'
      || ms?.phase === 'finished' || snap?.finished === true
      || String(snap?.phase || '').toLowerCase() === 'finished';
    const pIdx = has(data.playerIndex) ? Math.round(+data.playerIndex)
      : Array.isArray(data.standings) ? data.standings.findIndex((e) => e?.isPlayer) : -1;
    const standings = Array.isArray(data.standings) ? data.standings : [];
    const playerRow = standings.find((e) => e?.isPlayer)
      || (pIdx >= 0 ? standings[pIdx] : null) || {};

    if (kind === 'drift') {
      const score = firstFinite(ms?.score, snap?.score, snap?.points, ms?.points,
        data.score, lap.score, data.points);
      const chain = firstFinite(snap?.chain, ms?.chain, ms?.bonus, snap?.bonus,
        lap.chain, data.chain) ?? 0;
      const combo = firstFinite(snap?.combo, ms?.combo, lap.combo, data.combo) ?? 0;
      const level = firstFinite(snap?.level, ms?.level, lap.level, data.level) ?? 1;
      let timeLeft = firstFinite(snap?.timeLeftSec, snap?.timeRemainingSec, ms?.clockSec);
      if (timeLeft === null) {
        const msLeft = firstFinite(ms?.timeRemainingMs, data.timeRemainingMs,
          lap.timeRemainingMs, state.timeRemainingMs);
        if (msLeft !== null) timeLeft = msLeft / 1000;
      }
      if (timeLeft === null) timeLeft = firstFinite(lap.timeRemainingSec, data.timeRemainingSec);
      const overtime = snap?.overtime === true || ms?.overtime === true
        || (timeLeft !== null && timeLeft <= 0 && chain > 0);
      this.setText('mhDriftScore', this.r.mhDriftScore, fmtInt(score ?? 0));
      this.setText('mhDriftChain', this.r.mhDriftChain, `+${fmtInt(Math.max(0, chain))}`);
      this.setText('mhDriftCombo', this.r.mhDriftCombo, combo > 0 ? `x${Math.round(combo)}` : 'x—');
      this.setText('mhDriftLevel', this.r.mhDriftLevel, `LV ${Math.max(1, Math.round(level))}`);
      let clockTxt; let clockCls = 'ac-mh-badge';
      if (finished) { clockTxt = 'FINISHED'; clockCls += ' ac-mh-ok'; }
      else if (overtime) { clockTxt = 'OVERTIME'; clockCls += ' ac-mh-danger ac-mh-blink'; }
      else if (timeLeft === null) clockTxt = 'OPEN';
      else {
        clockTxt = fmtDriftClock(timeLeft);
        if (timeLeft < 5) clockCls += ' ac-mh-danger ac-mh-blink';
        else if (timeLeft < 10) clockCls += ' ac-mh-amber';
      }
      this.setText('mhDriftClock', this.r.mhDriftClock, clockTxt);
      this.setClass('mhDriftClockCls', this.r.mhDriftClock, clockCls);
      const prog = firstFinite(snap?.levelProgress, ms?.levelProgress);
      const progOn = prog !== null;
      if (this.cache.mhDriftProgOn !== progOn) {
        this.cache.mhDriftProgOn = progOn;
        this.r.mhDriftBar.style.display = progOn ? '' : 'none';
      }
      if (progOn) {
        const w = Math.round(clamp(prog, 0, 1) * 100);
        if (this.cache.mhDriftProgW !== w) {
          this.cache.mhDriftProgW = w;
          this.r.mhDriftProg.style.width = `${w}%`;
        }
        this.toggle('mhDriftLvl', this.r.mhDriftProg, 'ac-mh-lvl',
          snap?.bankWouldLevelUp === true || ms?.bankWouldLevelUp === true);
      }
      return;
    }

    if (kind === 'timeattack') {
      const snapPhase = String(snap?.phase || '').toLowerCase();
      const calibrating = snapPhase
        ? snapPhase === 'calibration'
        : (ms?.calibrated === false || (ms?.calibrated === undefined && !!snap && snap.clockSec === null && !snap.finished));
      const score = firstFinite(ms?.score, snap?.score, snap?.points, ms?.points,
        data.score, lap.score);
      const rawPen = firstFinite(snap?.penaltyPoints, ms?.penaltyPoints,
        lap.penaltyPoints, data.penaltyPoints);
      const penAbs = rawPen !== null ? Math.abs(rawPen) : 0;
      let clockSec = firstFinite(snap?.clockSec, snap?.timeLeftSec, ms?.clockSec);
      if (clockSec === null) {
        const msLeft = firstFinite(ms?.timeRemainingMs, data.timeRemainingMs,
          lap.timeRemainingMs);
        if (msLeft !== null) clockSec = msLeft / 1000;
      }
      if (clockSec === null) clockSec = firstFinite(ms?.timeRemainingSec);
      const lapNo = firstFinite(snap?.lap, ms?.lap, lap.lap) ?? 1;
      this.setText('mhTaPoints', this.r.mhTaPoints, fmtInt(score ?? 0));
      this.setText('mhTaPen', this.r.mhTaPen, penAbs > 0 ? `PEN −${fmtInt(penAbs)} pt` : '');
      const calShow = calibrating && !finished;
      if (this.cache.mhTaCalShow !== calShow) {
        this.cache.mhTaCalShow = calShow;
        this.r.mhTaCal.hidden = !calShow;
      }
      this.setText('mhTaLap', this.r.mhTaLap, `LAP ${Math.max(1, Math.round(lapNo))}`);
      let clockTxt; let clockCls = 'ac-mh-val ac-num';
      if (finished) { clockTxt = '0.0'; clockCls += ' ac-mh-danger'; }
      else if (calibrating) clockTxt = 'CAL';
      else if (clockSec === null) clockTxt = '--.-';
      else {
        clockTxt = fmtTaClock(clockSec);
        if (clockSec < 5) clockCls += ' ac-mh-danger';
        else if (clockSec < 10) clockCls += ' ac-mh-warn';
      }
      this.setText('mhTaClock', this.r.mhTaClock, clockTxt);
      this.setClass('mhTaClockCls', this.r.mhTaClock, clockCls);

      // Checkpoint bonus / penalty indicator from score/gate/penalty deltas
      // (HUD frames carry no event log); lasts 2.4 s.
      const gatesHit = firstFinite(snap?.gatesHit, ms?.gatesHit);
      const ptsNow = firstFinite(snap?.points, ms?.points, score);
      const tState = this.modeHudState.ta
        || (this.modeHudState.ta = { points: null, gates: null, pen: 0, clock: null });
      if (tState.points === null) {
        tState.points = ptsNow; tState.gates = gatesHit; tState.pen = penAbs; tState.clock = clockSec;
      } else if (penAbs > tState.pen + 0.5) {
        // Penalty frames can also lower the net score in fallback mode, so
        // handle penalties before any reset-on-score-drop check.
        this.modeHudState.taFlashText = `PENALTY −${Math.round(penAbs - tState.pen)} pt`;
        this.modeHudState.taFlashBad = true;
        this.modeHudState.taFlashUntil = now + 2400;
        tState.points = ptsNow; tState.gates = gatesHit; tState.pen = penAbs; tState.clock = clockSec;
      } else if ((ptsNow !== null && ptsNow < tState.points - 0.5)
          || penAbs < tState.pen - 0.5
          || (gatesHit !== null && tState.gates !== null && gatesHit < tState.gates)) {
        // Session reset / re-arm: re-baseline without flashing.
        tState.points = ptsNow; tState.gates = gatesHit; tState.pen = penAbs; tState.clock = clockSec;
      } else {
        const gateAdvanced = gatesHit !== null && (tState.gates === null || gatesHit > tState.gates);
        const ptsDelta = ptsNow !== null && tState.points !== null ? ptsNow - tState.points : 0;
        if (ptsDelta > 0.5 && (gateAdvanced || gatesHit === null)) {
          let bonusTxt = '';
          if (clockSec !== null && tState.clock !== null) {
            const bonus = clockSec - (tState.clock - dtSec);
            if (bonus > 0.05) bonusTxt = ` · +${bonus.toFixed(1)}s`;
          }
          this.modeHudState.taFlashText = `CHECKPOINT +${Math.round(ptsDelta)} pt${bonusTxt}`;
          this.modeHudState.taFlashBad = false;
          this.modeHudState.taFlashUntil = now + 2400;
        }
        tState.points = ptsNow; tState.gates = gatesHit; tState.pen = penAbs; tState.clock = clockSec;
      }
      const flashOn = now < this.modeHudState.taFlashUntil && !calibrating && !finished;
      this.setText('mhTaInd', this.r.mhTaInd, flashOn ? this.modeHudState.taFlashText : '');
      this.setClass('mhTaIndCls', this.r.mhTaInd, 'ac-mh-ind' + (flashOn
        ? ' ac-show ' + (this.modeHudState.taFlashBad ? 'ac-mh-ind-bad' : 'ac-mh-ind-good') : ''));
      return;
    }

    // Drag: compact christmas tree + live distance / RT / ET / trap / series.
    const msTree = (ms && ms.tree && typeof ms.tree === 'object') ? ms.tree : null;
    const t = tree || msTree || ((snap && snap.tree && typeof snap.tree === 'object') ? snap.tree : null) || {};
    const drag = (ms && ms.drag && typeof ms.drag === 'object') ? ms.drag : {};
    const laneSnap = (snap && snap.lanes && (snap.lanes.player || snap.lanes[0])) || {};
    const oppRow = standings.find((e) => e && e !== playerRow && !e.isPlayer) || null;
    const treeStage = String(t.stage || '').toLowerCase();
    const dragPhase = String(drag.phase || snap?.phase || ms?.phase || '').toLowerCase();
    const laneRtMs = has(laneSnap.reactionSec) ? +laneSnap.reactionSec * 1000 : null;
    const rtMs = firstFinite(drag.rtMs, playerRow.rtMs, laneRtMs, lap.rtMs);
    const etMs = firstFinite(drag.etMs, playerRow.etMs, lap.etMs,
      has(laneSnap.etSec) ? +laneSnap.etSec * 1000 : null);
    const trapKmh = firstFinite(drag.trapSpeedKmh, playerRow.trapSpeedKmh,
      laneSnap.trapSpeedKmh, lap.trapSpeedKmh,
      has(laneSnap.trapSpeedMph) ? +laneSnap.trapSpeedMph * 1.609344 : null);
    const distM = firstFinite(drag.distanceM, playerRow.dragDistanceM, laneSnap.distanceM);
    const targetM = firstFinite(drag.targetDistanceM, ms?.dragDistanceM,
      data.config?.dragDistanceM, 402.336) ?? 402.336;
    const foul = t.red === true || drag.redLight === true || drag.foul === true
      || playerRow.redLight === true || playerRow.foul === true
      || laneSnap.foul === true || laneSnap.redLit === true
      || (rtMs !== null && rtMs < 0);
    const green = !foul && (t.green === true || treeStage === 'green'
      || snap?.greenLit === true || dragPhase === 'green'
      || (finished && dragPhase === 'finished' && ms?.winnerIndex != null));
    const ambers = green || foul ? 0
      : clamp(Math.round(firstFinite(t.ambers, snap?.ambersLit, drag.ambers) ?? 0), 0, 3);
    const lanePre = laneSnap.preStaged === true || playerRow.preStaged === true
      || drag.preStaged === true;
    const laneStaged = laneSnap.staged === true || playerRow.staged === true
      || drag.staged === true;
    const treeLive = t.staged === true || treeStage === 'amber' || treeStage === 'green'
      || treeStage === 'red' || treeStage === 'hold';
    const preOn = lanePre || laneStaged || treeLive || t.staged === true;
    const stgOn = laneStaged || treeLive || t.staged === true;
    this.toggle('mhDragPre', this.r.mhDragPre, 'ac-on', preOn);
    this.toggle('mhDragStg', this.r.mhDragStg, 'ac-on', stgOn);
    this.toggle('mhDragA0', this.r.mhDragA0, 'ac-on', ambers >= 1);
    this.toggle('mhDragA1', this.r.mhDragA1, 'ac-on', ambers >= 2);
    this.toggle('mhDragA2', this.r.mhDragA2, 'ac-on', ambers >= 3);
    this.toggle('mhDragGreen', this.r.mhDragGreen, 'ac-on', green);
    this.toggle('mhDragRed', this.r.mhDragRed, 'ac-on', foul);

    let badgeTxt = 'STAGING'; let badgeCls = 'ac-mh-badge';
    if (foul) { badgeTxt = 'RED LIGHT'; badgeCls += ' ac-mh-danger ac-mh-blink'; }
    else if (green) {
      badgeTxt = finished || dragPhase === 'finished' ? 'FINISHED' : 'GO';
      badgeCls += ' ac-mh-ok';
    } else if (treeStage === 'amber' || ambers > 0) { badgeTxt = 'TREE'; badgeCls += ' ac-mh-amber'; }
    else if (treeStage === 'hold' || dragPhase === 'hold') badgeTxt = 'HOLD';
    else if (stgOn) badgeTxt = 'STAGED';
    else if (treeStage === 'tree' || dragPhase === 'tree') { badgeTxt = 'TREE'; badgeCls += ' ac-mh-amber'; }
    this.setText('mhDragBadge', this.r.mhDragBadge, badgeTxt);
    this.setClass('mhDragBadgeCls', this.r.mhDragBadge, badgeCls);

    this.setText('mhDragDist', this.r.mhDragDist,
      distM === null ? `-- / ${Math.round(targetM)} m`
        : `${Math.round(Math.max(0, distM))} / ${Math.round(targetM)} m`);
    this.setText('mhDragRt', this.r.mhDragRt, rtMs === null ? '—' : (rtMs / 1000).toFixed(3));
    this.setClass('mhDragRtCls', this.r.mhDragRt, 'ac-num'
      + (rtMs !== null && rtMs < 0 ? ' ac-mh-neg' : rtMs !== null && rtMs <= 100 ? ' ac-mh-pos' : ''));
    this.setText('mhDragEt', this.r.mhDragEt, etMs === null ? '—' : (etMs / 1000).toFixed(3));
    this.setText('mhDragTrap', this.r.mhDragTrap, trapKmh === null ? '—' : trapKmh.toFixed(1));

    const wins = (ms && ms.wins && typeof ms.wins === 'object') ? ms.wins : null;
    const safeIdx = pIdx >= 0 ? pIdx : (has(playerRow.index) ? Math.round(+playerRow.index) : -1);
    const oppIdx = oppRow && has(oppRow.index) ? Math.round(+oppRow.index)
      : safeIdx === 0 ? 1 : 0;
    const pW = wins && safeIdx >= 0 ? firstFinite(wins[safeIdx], wins[String(safeIdx)]) : null;
    const oW = wins && safeIdx >= 0 ? firstFinite(wins[oppIdx], wins[String(oppIdx)]) : null;
    const bestOf = firstFinite(ms?.rounds, data.config?.bestOf);
    let seriesTxt = '—';
    if (pW !== null || oW !== null) {
      seriesTxt = `${Math.round(pW ?? 0)}–${Math.round(oW ?? 0)}`
        + (bestOf !== null && bestOf > 1 ? ` / ${Math.round(bestOf)}` : '');
    } else if (bestOf !== null && bestOf > 1) {
      seriesTxt = `0–0 / ${Math.round(bestOf)}`;
    }
    this.setText('mhDragSeries', this.r.mhDragSeries, seriesTxt);
  }

  // ---- AC F9 position stripe (gap to leader / interval to car ahead) ----
  playerDisplayName(data) {
    return String(data?.profile?.name || data?.profileName || data?.config?.playerName
      || this.game?.settings?.profile?.name || 'You');
  }

  shortDriverName(e, fallback) {
    const raw = String(e?.shortName || e?.abbr || e?.code || e?.name || e?.driver
      || e?.driverName || '').trim();
    if (!raw) return fallback || 'CAR';
    const parts = raw.split(/\s+/);
    const last = parts.length > 1 ? parts[parts.length - 1] : raw;
    return last.length > 9 ? last.slice(0, 9) : last;
  }

  sortedStandings(standings) {
    return (Array.isArray(standings) ? standings : [])
      .filter((e) => e && typeof e === 'object')
      .slice()
      .sort((a, b) => num(a.position ?? a.pos ?? a.place, Infinity)
        - num(b.position ?? b.pos ?? b.place, Infinity));
  }

  renderF9(data, standings, playerIndex, lap) {
    const showGaps = data.settings?.video?.timeGap !== false;
    const showNames = data.settings?.general?.showDriverNames !== false;
    const rawMode = data.f9Mode ?? this.game.f9Mode;
    const mode = has(rawMode) ? Math.round(+rawMode) : 0;
    const show = mode === 1 || mode === 2;
    if (this.cache.f9Show !== show) {
      this.cache.f9Show = show;
      this.r.f9Stripe.hidden = !show;
      this.el.classList.toggle('ac-f9-on', show);
    }
    if (!show) return;
    this.setText('f9Pill', this.r.f9Pill, mode === 1 ? 'F9: LEADER' : 'F9: INTERVAL');

    const entries = this.sortedStandings(standings);
    let at = entries.findIndex((e, i) => e.isPlayer === true || e.player === true
      || (playerIndex >= 0 && (has(e.index) ? Math.round(+e.index) === playerIndex : i === playerIndex)));
    if (at < 0 && playerIndex >= 0 && entries[playerIndex]) at = playerIndex;
    if (at < 0) {
      const pos = Math.max(1, Math.round(num(lap.position, 1)));
      entries.length = 0;
      entries.push({
        isPlayer: true, position: pos, name: this.playerDisplayName(data),
        gapSec: lap.gapSec ?? lap.gap, intervalSec: lap.intervalSec,
      });
      at = 0;
    }

    const gapText = (e, i, pos) => {
      const laps = Math.round(num(e.lapsBehind ?? e.gapLaps, 0));
      if (laps >= 1 && i > 0) return `+${laps} LAP${laps > 1 ? 'S' : ''}`;
      return fmtGap(e.gapSec ?? e.gapToLeader ?? e.gapSeconds ?? e.gap, pos);
    };
    const intervalText = (e, i) => {
      if (i === 0) return '—';
      const laps = Math.round(num(e.intervalLaps ?? e.lapsBehind ?? e.gapLaps, 0));
      if (laps >= 1) return `+${laps} LAP${laps > 1 ? 'S' : ''}`;
      let iv = e.intervalSec ?? e.interval ?? e.intSec;
      if (!has(iv)) {
        const ahead = entries[i - 1];
        const g = num(e.gapSec ?? e.gapToLeader ?? e.gapSeconds ?? e.gap, NaN);
        const ga = num(ahead?.gapSec ?? ahead?.gapToLeader ?? ahead?.gapSeconds ?? ahead?.gap, NaN);
        if (Number.isFinite(g) && Number.isFinite(ga)) iv = Math.max(0, g - ga);
        else if (i === at) iv = lap.intervalSec ?? data.intervalSec;
      }
      return has(iv) ? `+${Math.abs(+iv).toFixed(3)}` : '--';
    };

    const from = Math.max(0, at - 1);
    const to = Math.min(entries.length - 1, at + 1);
    const chips = [];
    for (let i = from; i <= to; i++) {
      const e = entries[i] || {};
      const pos = Math.max(1, Math.round(num(e.position ?? e.pos ?? e.place, i + 1)));
      const me = i === at || e.isPlayer === true;
      const val = showGaps ? (mode === 1 ? gapText(e, i, pos) : intervalText(e, i)) : '';
      const short = showNames ? this.shortDriverName(e, `CAR ${pos}`) : `#${pos}`;
      chips.push(`<span class="ac-f9-chip${me ? ' ac-f9-me' : ''}${pos === 1 ? ' ac-f9-p1' : ''}">`
        + `<b class="ac-f9-pos ac-num">${pos}</b>`
        + `<span class="ac-f9-name">${escHtml(short)}</span>`
        + `<span class="ac-f9-val ac-num"${showGaps ? '' : ' hidden'}>${escHtml(val)}</span></span>`);
    }
    const html = chips.join('');
    if (this.cache.f9Chips !== html) {
      this.cache.f9Chips = html;
      this.r.f9Chips.innerHTML = html;
    }
  }

  // ---- Tab hold: full-field classification overlay ----
  renderTabBoard(data, standings, playerIndex, lap, carDef) {
    const showGaps = data.settings?.video?.timeGap !== false;
    const show = data.tabLeaderboard === true;
    if (this.cache.tabBoardShow !== show) {
      this.cache.tabBoardShow = show;
      this.r.tabBoard.hidden = !show;
    }
    if (!show) return;

    const entries = this.sortedStandings(standings);
    const totalLapsFallback = num(lap.totalLaps ?? data.totalLaps, 0);
    const carFallback = carDef?.name || this.game?.carDef?.name || '';
    const rows = [];
    const pushRow = (e, i, isMe) => {
      const pos = Math.max(1, Math.round(num(e.position ?? e.pos ?? e.place, i + 1)));
      const name = String(e.name || e.driver || e.driverName || `Car ${pos}`);
      const ownCar = e.car || e.carName || e.vehicleName || e.vehicle
        || (isMe ? carFallback : '')
        || (e.carId ? String(e.carId).replace(/[_-]+/g, ' ') : '') || '—';
      const lapNo = Math.max(1, Math.round(num(
        e.lap ?? e.currentLap ?? e.completedLaps, lap.lap ?? 1)));
      const totalLaps = num(e.totalLaps ?? totalLapsFallback, 0);
      const lapTxt = totalLaps > 0 ? `${Math.min(lapNo, totalLaps)}/${totalLaps}` : String(lapNo);
      const bestMs = e.bestLapMs ?? e.bestLapTime ?? e.bestMs
        ?? (isMe ? (lap.bestLapMs ?? lap.bestMs) : undefined);
      const bestTxt = fmtTime(bestMs);
      const laps = Math.round(num(e.lapsBehind ?? e.gapLaps, 0));
      const gapTxt = !showGaps ? '—'
        : laps >= 1 && i > 0 ? `+${laps} LAP${laps > 1 ? 'S' : ''}`
          : fmtGap(e.gapSec ?? e.gapToLeader ?? e.gapSeconds ?? e.gap
            ?? (isMe ? (lap.gapSec ?? lap.gap) : undefined), pos);
      const fastest = e.fastestLap === true;
      rows.push(`<div class="ac-tb-row${isMe ? ' ac-tb-me' : ''}">`
        + `<span><b class="ac-tb-pos${pos === 1 ? ' ac-tb-p1' : ''}">${pos}</b></span>`
        + `<span class="ac-tb-driver">${escHtml(name)}</span>`
        + `<span class="ac-tb-car">${escHtml(ownCar)}</span>`
        + `<span class="ac-tb-lap">${escHtml(lapTxt)}</span>`
        + `<span class="ac-tb-best${fastest ? ' ac-tb-fastest' : ''}">${escHtml(bestTxt)}</span>`
        + `<span class="ac-tb-gap">${escHtml(gapTxt)}</span></div>`);
    };

    if (!entries.length) {
      pushRow({
        isPlayer: true, position: lap.position,
        name: this.playerDisplayName(data), gapSec: lap.gapSec ?? lap.gap,
        bestLapMs: lap.bestLapMs ?? lap.bestMs, lap: lap.lap,
      }, 0, true);
    } else {
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const isMe = e.isPlayer === true || e.player === true
          || (playerIndex >= 0 && (has(e.index) ? Math.round(+e.index) === playerIndex : i === playerIndex));
        pushRow(e, i, isMe);
      }
    }
    const html = rows.join('');
    if (this.cache.tabBoardHtml !== html) {
      this.cache.tabBoardHtml = html;
      this.r.tabRows.innerHTML = html;
    }
  }

  unmount() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.coarse?.removeEventListener?.('change', this.onCoarseChange);
    this.radarVisible = false;
    this.radarKey = '';
    this.radarCtx = null;
    try { this.r?.radar?.classList?.remove('ac-show'); } catch { /* ignore */ }
    try { this.quickPit?.unmount?.(); } catch { /* ignore */ }
    for (const child of [this.touch, this.apps, this.deltaBar, this.minimap, this.quickPit]) {
      try { child?.unmount?.(); } catch { /* ignore */ }
      try { child?.destroy?.(); } catch { /* ignore */ }
    }
    this.el.remove();
    this.styleEl.remove();
  }

  destroy() { this.unmount(); }
  dispose() { this.unmount(); }
}

let current = null;

export function mount(rootEl, game) {
  if (!rootEl) throw new TypeError('hud.mount(rootEl, game): rootEl is required');
  unmount();
  const hud = new Hud(rootEl, game);
  current = hud;
  hud.update({ settings: game?.settings, mode: game?.mode, trackDef: game?.trackDef, carDef: game?.carDef });
  return {
    update: (data) => hud.update(data),
    unmount: () => { if (current === hud) unmount(); else hud.unmount(); },
    destroy: () => { if (current === hud) unmount(); else hud.unmount(); },
    dispose: () => { if (current === hud) unmount(); else hud.unmount(); },
  };
}

export function unmount() {
  if (current) { current.unmount(); current = null; }
}

export default { mount, unmount };
