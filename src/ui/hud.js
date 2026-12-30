// WEB-AC HUD (B7-1) — AC-style in-race overlay. DOM/SVG/canvas only, original art.
// Team modules (minimap / apps / deltaBar / touchControls) are loaded dynamically
// so the HUD still renders (with small built-in fallbacks) if one is missing.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const has = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(+v);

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
.ac-minimap-slot{position:absolute;right:14px;top:29vh;width:168px;height:168px; /* ACC map right-mid; left column is timing+tower */
  display:flex;align-items:center;justify-content:center}
.ac-minimap-slot>*{max-width:100%;max-height:100%}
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
.ac-led{flex:1;max-width:23px;height:10px;border-radius:2px;background:#262a30;
  transform:skewX(-18deg);transition:background .04s}
.ac-led.ac-on.ac-led-g{background:#00e676;box-shadow:0 0 9px rgba(0,230,118,.9)}
.ac-led.ac-on.ac-led-r{background:#ff1744;box-shadow:0 0 10px rgba(255,23,68,.95)}
.ac-led.ac-on.ac-led-b{background:#2979ff;box-shadow:0 0 10px rgba(41,121,255,.95)}
.ac-shift-flash .ac-led{animation:ac-led-flash .125s steps(2,start) infinite} /* 8Hz blue flash at optimum */
@keyframes ac-led-flash{0%,49%{background:#2979ff;box-shadow:0 0 14px rgba(41,121,255,1)}
  50%,100%{background:#12315e;box-shadow:none}}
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

/* ---- footer hint / touch slot ---- */
.ac-hint{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);white-space:nowrap;
  font-size:11px;font-weight:600;letter-spacing:.1em;color:#c7d0da;text-transform:uppercase;
  background:rgba(10,12,16,.55);padding:5px 14px;border-radius:20px;transition:opacity 1.2s ease}
.ac-hint.ac-faded{opacity:.22}
.ac-touch-slot{position:absolute;inset:0;pointer-events:none}
.ac-touch-slot>*{pointer-events:auto}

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
  .ac-apps-slot{display:none}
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
      const st = Array.isArray(data?.standings) ? data.standings : [];
      const me = data?.playerIndex;
      const sig = st.map((e, i) => `${i}:${e?.name || e?.driver || ''}:${has(e?.gapSec) ? (+e.gapSec).toFixed(3) : ''}:${e?.isPlayer ? 1 : 0}`).join('|') + '#' + me;
      if (sig === last) return;
      last = sig;
      rows.innerHTML = st.slice(0, 12).map((e, i) => {
        const name = String(e?.name || e?.driver || `Car ${i + 1}`).replace(/[<>&"]/g, '');
        const lapsDown = e?.lapsBehind ?? e?.gapLaps;
        const gap = has(lapsDown) && +lapsDown > 0 ? `+${Math.round(+lapsDown)} laps`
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
    this.loadChildren();
    this.maybeTouch();
  }

  // ---- team modules (dynamic, failure-tolerant) ----
  async loadChildren() {
    const load = async (path) => { try { return await import(path); } catch { return null; } };
    const [mm, apps, delta] = await Promise.all([
      load('./minimap.js'), load('./apps.js'), load('./deltaBar.js'),
    ]);
    if (this.destroyed) return;
    this.MinimapClass = mm?.Minimap || FallbackMinimap;
    try {
      // Short viewports: cap tower window + collapse tyres/damage so the
      // relative widget and tower both stay on screen at 720p (full stack
      // is ~900px; slot under timing panel is ~396px at 720p).
      const vh = window.innerHeight || 720;
      this.apps = apps?.createApps ? apps.createApps({
        visible: ['standings', 'relative', 'tyres', 'damage'],
        collapsed: { tyres: vh < 900, damage: vh < 900 },
        // Iter1 shot: 7-row tower pushed player row below fold at 720p.
        maxStandingRows: vh <= 800 ? 6 : vh <= 1000 ? 10 : 16,
        relativeAhead: vh <= 800 ? 3 : 4,
        relativeBehind: vh <= 800 ? 2 : 3,
      }) : fallbackApps();
      if (this.apps?.element) this.r.appsSlot.appendChild(this.apps.element);
    } catch { this.apps = fallbackApps(); this.r.appsSlot.appendChild(this.apps.element); }
    try {
      this.deltaBar = delta?.createDeltaBar ? delta.createDeltaBar() : fallbackDeltaBar();
      if (this.deltaBar?.element) this.r.deltaSlot.appendChild(this.deltaBar.element);
    } catch { this.deltaBar = fallbackDeltaBar(); this.r.deltaSlot.appendChild(this.deltaBar.element); }
    if (this.latest) this.render(this.latest);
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

  ensureMinimap(trackDef) {
    if (!this.MinimapClass) return; // still loading; render() runs again after load
    const key = trackDef?.id ?? trackDef?.name ?? (trackDef ? 'track' : 'none');
    if (this.minimap && key === this.minimapKey) return;
    try { this.minimap?.unmount?.(); this.minimap?.destroy?.(); } catch { /* ignore */ }
    this.minimapKey = key;
    try { this.minimap = new this.MinimapClass(trackDef); }
    catch { this.minimap = new FallbackMinimap(trackDef); }
    this.r.minimapSlot.replaceChildren();
    if (this.minimap?.element) this.r.minimapSlot.appendChild(this.minimap.element);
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

    this.ensureMinimap(trackDef);
    this.maybeTouch();
    this.renderSpeedo(data, state, settings, carDef, lap);
    this.renderTiming(data, lap, mode, trackDef, carDef);
    this.renderPosition(lap, standings, playerIndex);
    this.renderCentre(data, lap, state, phase, now);
    this.renderHint(data, settings, mode, now);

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
    const offset = Math.round(ARC_LEN * (1 - clamp(shiftFrac, 0, 1)));
    if (this.cache.arc !== offset) {
      this.cache.arc = offset;
      this.r.rpmArc.style.strokeDashoffset = String(offset);
    }
    this.toggle('arcHot', this.r.rpmArc, 'ac-hot', shiftFrac >= 0.95);
    this.toggle('arcFlash', this.r.rpmArc, 'ac-arc-flash', shiftFrac >= 1 && gear !== 'N' && gear !== 'R');
    // Shift LEDs from 70% of shift point: 5 green -> 5 red -> 5 blue,
    // all-blue 8Hz flash at >=99% (optimum). See recon thresholds table.
    let lit = shiftFrac < 0.70 ? 0 : clamp(Math.floor((shiftFrac - 0.70) / 0.02) + 1, 0, 15);
    // 1.5% falling-edge hysteresis so LEDs don't flicker on the limiter.
    if (lit < (this.cache.leds || 0) && shiftFrac >= 0.70 + (this.cache.leds - 1) * 0.02 - 0.015) {
      lit = this.cache.leds;
    }
    if (this.cache.leds !== lit) {
      this.cache.leds = lit;
      this.leds.forEach((led, i) => led.classList.toggle('ac-on', i < lit));
    }
    this.toggle('shiftFlash', this.r.leds, 'ac-shift-flash',
      shiftFrac >= 0.99 && gear !== 'N' && gear !== 'R');
    // Gear glyph: white normal, amber R, blue at optimum; pop on change
    // (red flash upshift, white downshift — MET convention).
    const gearNum = has(state.gear) ? Math.round(+state.gear) : 0;
    const gearCls = 'ac-gear ac-num' + (gear === 'R' ? ' ac-reverse'
      : shiftFrac >= 0.99 && gear !== 'N' ? ' ac-limiter' : '');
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

  renderPosition(lap, standings, playerIndex) {
    const pos = has(lap.position) ? Math.round(+lap.position)
      : playerIndex >= 0 ? playerIndex + 1 : null;
    const total = standings.length || (has(lap.totalCars) ? +lap.totalCars : 0);
    this.setText('pos', this.r.pos, pos ? String(pos) : '-');
    this.toggle('p1', this.r.posChip, 'ac-p1', pos === 1);
    this.setText('posTotal', this.r.posTotal, total ? `/${total}` : '');
    this.setText('gap', this.r.gap, fmtGap(lap.gapSec ?? lap.gap, pos));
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

  unmount() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.coarse?.removeEventListener?.('change', this.onCoarseChange);
    for (const child of [this.touch, this.apps, this.deltaBar, this.minimap]) {
      try { child?.unmount?.(); } catch { /* ignore */ }
      try { child?.destroy?.(); } catch { /* ignore */ }
    }
    this.el.remove();
    this.styleEl.remove();
  }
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
  };
}

export function unmount() {
  if (current) { current.unmount(); current = null; }
}

export default { mount, unmount };
