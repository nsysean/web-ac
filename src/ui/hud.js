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
  const sign = +ms < 0 ? '-' : '+';
  const a = Math.abs(+ms);
  if (a >= 60000) return sign + fmtTime(a);
  return `${sign}${(a / 1000).toFixed(3)}`;
}
function fmtGap(sec, position) {
  if (typeof sec === 'string' && sec.trim()) return sec.trim();
  if (!has(sec)) return position === 1 ? 'LEADER' : '--';
  if (+sec <= 0.0005) return position === 1 ? 'LEADER' : '+0.000';
  if (+sec >= 90) return `+${Math.floor(+sec / 60)}:${String(Math.floor(+sec % 60)).padStart(2, '0')}`;
  return `+${(+sec).toFixed(3)}`;
}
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
  font-family:"Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif;
  color:#f2f4f6;-webkit-font-smoothing:antialiased;user-select:none}
.ac-hud *{box-sizing:border-box}
.ac-hud .ac-num{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}
.ac-panel{background:linear-gradient(160deg,rgba(10,12,16,.82),rgba(10,12,16,.62));
  border:1px solid rgba(255,255,255,.14);border-top:3px solid #e10600;border-radius:6px;
  box-shadow:0 6px 24px rgba(0,0,0,.45);backdrop-filter:blur(3px)}
.ac-label{font-size:10px;font-weight:700;letter-spacing:.18em;color:#9aa7b4;text-transform:uppercase}

/* ---- top-left timing ---- */
.ac-timing{position:absolute;top:16px;left:16px;min-width:232px;padding:10px 14px 12px}
.ac-timing-head{display:flex;justify-content:space-between;align-items:baseline;gap:14px}
.ac-lap-big{font-size:30px;font-weight:800;font-style:italic;line-height:1}
.ac-lap-big small{font-size:15px;color:#9aa7b4;font-style:normal}
.ac-mode-tag{font-size:10px;font-weight:800;letter-spacing:.16em;color:#fff;background:#e10600;
  padding:2px 7px;border-radius:3px;text-transform:uppercase;white-space:nowrap}
.ac-track-name{margin-top:3px;font-size:11px;color:#c7d0da;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:230px}
.ac-time-row{display:flex;justify-content:space-between;align-items:baseline;margin-top:5px;gap:18px}
.ac-time-row .ac-val{font-size:17px;font-weight:700}
.ac-time-row.ac-current .ac-val{font-size:23px;font-weight:800}
.ac-time-row.ac-best .ac-val{color:#c792ff}
.ac-time-row.ac-last .ac-val{color:#dbe4ec}
.ac-delta-val{font-size:17px;font-weight:800}
.ac-good{color:#2ee66b!important}.ac-bad{color:#ff4b42!important}.ac-neutral{color:#dbe4ec!important}
.ac-sectors{display:flex;gap:6px;margin-top:8px;align-items:center}
.ac-sector-dot{width:26px;height:5px;border-radius:2px;background:rgba(255,255,255,.18)}
.ac-sector-dot.ac-on{background:#ffb400;box-shadow:0 0 8px rgba(255,180,0,.7)}
.ac-sector-dot.ac-done{background:#2ee66b}

/* ---- top-right position ---- */
.ac-position{position:absolute;top:16px;right:16px;min-width:158px;padding:10px 14px 12px;text-align:right}
.ac-pos-big{font-size:40px;font-weight:800;font-style:italic;line-height:1}
.ac-pos-big small{font-size:16px;color:#9aa7b4;font-style:normal}
.ac-gap{margin-top:4px;font-size:16px;font-weight:700;color:#ffd23e}
.ac-neighbour{margin-top:3px;font-size:11px;color:#aeb9c6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}
.ac-pos-gain{animation:ac-pos-gain .9s ease-out}
.ac-pos-loss{animation:ac-pos-loss .9s ease-out}
@keyframes ac-pos-gain{0%{box-shadow:0 0 0 2px #2ee66b,0 6px 24px rgba(0,0,0,.45)}100%{box-shadow:0 6px 24px rgba(0,0,0,.45)}}
@keyframes ac-pos-loss{0%{box-shadow:0 0 0 2px #ff4b42,0 6px 24px rgba(0,0,0,.45)}100%{box-shadow:0 6px 24px rgba(0,0,0,.45)}}

/* ---- centre-top delta / minimap / apps slots ---- */
.ac-delta-slot{position:absolute;top:16px;left:50%;transform:translateX(-50%);min-width:240px;
  display:flex;justify-content:center}
.ac-minimap-slot{position:absolute;left:16px;bottom:16px;width:184px;height:184px;
  display:flex;align-items:center;justify-content:center}
.ac-minimap-slot>*{max-width:100%;max-height:100%}
.ac-apps-slot{position:absolute;right:16px;top:150px;display:flex;flex-direction:column;gap:8px;align-items:flex-end}

/* ---- bottom-right speedo cluster ---- */
.ac-speedo{position:absolute;right:16px;bottom:16px;width:248px;padding:12px 16px 12px;text-align:center}
.ac-shift-lights{display:flex;justify-content:center;gap:5px;margin-bottom:2px}
.ac-led{width:15px;height:9px;border-radius:2px;background:rgba(255,255,255,.13);
  transform:skewX(-14deg);transition:background .04s}
.ac-led.ac-on.ac-led-g{background:#2ee66b;box-shadow:0 0 9px rgba(46,230,107,.9)}
.ac-led.ac-on.ac-led-a{background:#ffb400;box-shadow:0 0 9px rgba(255,180,0,.9)}
.ac-led.ac-on.ac-led-r{background:#ff2a20;box-shadow:0 0 11px rgba(255,42,32,1)}
.ac-shift-flash .ac-led{animation:ac-led-flash .16s steps(2,start) infinite}
@keyframes ac-led-flash{50%{background:#ff2a20;box-shadow:0 0 14px rgba(255,42,32,1)}}
.ac-dial{position:relative;width:196px;height:158px;margin:0 auto}
.ac-dial svg{position:absolute;inset:0;width:100%;height:100%}
.ac-gear{position:absolute;left:0;right:0;top:26px;font-size:86px;font-weight:800;font-style:italic;
  line-height:1;text-shadow:0 3px 14px rgba(0,0,0,.65)}
.ac-gear.ac-reverse{color:#ffb400}
.ac-speed{position:absolute;left:0;right:0;top:116px;font-size:34px;font-weight:800;line-height:1}
.ac-speed small{font-size:12px;font-weight:700;color:#9aa7b4;letter-spacing:.12em;margin-left:4px}
.ac-rpm-num{position:absolute;left:0;right:0;top:6px;font-size:11px;font-weight:700;color:#aeb9c6;letter-spacing:.08em}
.ac-pedals{margin-top:8px;display:grid;grid-template-columns:34px 1fr;gap:5px 8px;align-items:center;text-align:left}
.ac-bar{height:9px;border-radius:2px;background:rgba(255,255,255,.13);overflow:hidden}
.ac-bar-fill{height:100%;width:100%;transform-origin:left center;transform:scaleX(0);border-radius:2px}
.ac-throttle-fill{background:linear-gradient(90deg,#159947,#2ee66b)}
.ac-brake-fill{background:linear-gradient(90deg,#a1120c,#ff4b42)}
.ac-mini-row{margin-top:9px;display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:left}
.ac-mini .ac-bar{height:6px;margin-top:3px}
.ac-fuel-fill{background:linear-gradient(90deg,#c98a00,#ffd23e)}
.ac-damage-fill{background:linear-gradient(90deg,#159947,#ffb400 60%,#ff2a20)}
.ac-mini-head{display:flex;justify-content:space-between;align-items:baseline}
.ac-mini-val{font-size:12px;font-weight:800}
.ac-low{color:#ff4b42!important;animation:ac-blink .7s steps(2,start) infinite}
@keyframes ac-blink{50%{opacity:.25}}
.ac-assists{display:flex;gap:5px;justify-content:center;margin-top:9px;min-height:16px}
.ac-assist{font-size:9px;font-weight:800;letter-spacing:.12em;padding:2px 6px;border-radius:3px;
  background:rgba(255,255,255,.1);color:#7e8b99}
.ac-assist.ac-on{background:#14532d;color:#2ee66b}
.ac-steer{position:relative;height:4px;margin:8px 26px 0;border-radius:2px;background:rgba(255,255,255,.14)}
.ac-steer-dot{position:absolute;top:50%;left:50%;width:12px;height:12px;border-radius:50%;
  background:#fff;border:2px solid #e10600;transform:translate(-50%,-50%)}

/* ---- centre: countdown, toasts, warnings ---- */
.ac-centre{position:absolute;left:50%;top:21%;transform:translateX(-50%);text-align:center;width:max-content;max-width:92vw}
.ac-lights{display:none;gap:14px;justify-content:center;padding:16px 22px;border-radius:10px;
  background:linear-gradient(180deg,rgba(8,9,12,.92),rgba(8,9,12,.78));
  border:1px solid rgba(255,255,255,.16);box-shadow:0 10px 34px rgba(0,0,0,.55)}
.ac-lights.ac-show{display:flex}
.ac-light{width:46px;height:46px;border-radius:50%;background:#2a1214;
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
.ac-fallback-map{background:rgba(10,12,16,.62);border:1px solid rgba(255,255,255,.14);border-radius:8px}
.ac-fallback-delta{width:280px;padding:7px 12px 9px;text-align:center}
.ac-fallback-delta .ac-bar{position:relative;height:8px;margin-top:5px}
.ac-fallback-delta-fill{position:absolute;top:0;bottom:0;left:50%;width:50%;transform-origin:left center;transform:scaleX(0)}
.ac-fallback-apps{width:196px;padding:9px 12px}
.ac-fallback-apps .ac-row{display:flex;justify-content:space-between;font-size:12px;padding:2px 0;color:#c7d0da}
.ac-fallback-apps .ac-row.ac-me{color:#fff;font-weight:800}
.ac-fallback-apps .ac-row.ac-me span:first-child{color:#ffd23e}

@media (max-width:820px){
  .ac-timing{top:10px;left:10px;min-width:178px;padding:8px 11px 9px}
  .ac-lap-big{font-size:23px}.ac-time-row .ac-val{font-size:14px}.ac-time-row.ac-current .ac-val{font-size:18px}
  .ac-track-name{display:none}
  .ac-position{top:10px;right:10px;min-width:116px;padding:8px 11px 9px}
  .ac-pos-big{font-size:30px}.ac-neighbour{display:none}
  .ac-delta-slot{top:auto;bottom:196px;min-width:200px}
  .ac-minimap-slot{left:10px;bottom:10px;width:112px;height:112px}
  .ac-apps-slot{display:none}
  .ac-speedo{right:10px;bottom:10px;width:186px;padding:9px 11px}
  .ac-dial{width:150px;height:122px}.ac-gear{font-size:64px;top:20px}
  .ac-speed{font-size:26px;top:90px}.ac-led{width:11px}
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
        val.className = 'ac-num ac-delta-val ' + (!has(deltaMs) ? 'ac-neutral' : deltaMs <= 0 ? 'ac-good' : 'ac-bad');
      }
      const f = has(deltaMs) ? clamp(deltaMs / 2000, -1, 1) : 0;
      fill.style.transform = `scaleX(${f})`;
      fill.style.background = f <= 0 ? '#2ee66b' : '#ff4b42';
    },
  };
}

function fallbackApps() {
  const element = document.createElement('div');
  element.className = 'ac-panel ac-fallback-apps';
  element.innerHTML = '<div class="ac-label">Standings</div><div class="ac-rows"></div>';
  const rows = element.querySelector('.ac-rows');
  let last = '';
  return {
    element,
    update(data) {
      const st = Array.isArray(data?.standings) ? data.standings : [];
      const me = data?.playerIndex;
      const sig = st.map((e, i) => `${i}:${e?.name || e?.driver || ''}:${has(e?.gapSec) ? (+e.gapSec).toFixed(1) : ''}`).join('|') + '#' + me;
      if (sig === last) return;
      last = sig;
      rows.innerHTML = st.slice(0, 10).map((e, i) => {
        const name = String(e?.name || e?.driver || `Car ${i + 1}`).replace(/[<>&"]/g, '');
        const gap = i === 0 ? 'Leader' : fmtGap(e?.gapSec ?? e?.gap, i + 1);
        return `<div class="ac-row${i === me ? ' ac-me' : ''}"><span>P${i + 1} ${name}</span><span class="ac-num">${gap}</span></div>`;
      }).join('') || '<div class="ac-row"><span>—</span></div>';
    },
  };
}

const ARC_R = 86;
const ARC_C = 2 * Math.PI * ARC_R;
const ARC_LEN = ARC_C * 0.75; // 270° sweep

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
    this.prevPosition = null;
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
      <section class="ac-panel ac-timing" aria-label="Lap timing">
        <div class="ac-timing-head">
          <div><div class="ac-label">Lap</div>
            <div class="ac-lap-big ac-num"><span data-r="lap">1</span><small data-r="lapTotal">/--</small></div></div>
          <div class="ac-mode-tag" data-r="mode">Race</div>
        </div>
        <div class="ac-track-name" data-r="trackName"></div>
        <div class="ac-time-row ac-current"><span class="ac-label">Time</span><span class="ac-val ac-num" data-r="cur">--:--.---</span></div>
        <div class="ac-time-row ac-last"><span class="ac-label">Last</span><span class="ac-val ac-num" data-r="last">--:--.---</span></div>
        <div class="ac-time-row ac-best"><span class="ac-label">Best</span><span class="ac-val ac-num" data-r="best">--:--.---</span></div>
        <div class="ac-time-row"><span class="ac-label">Delta</span><span class="ac-delta-val ac-num ac-neutral" data-r="delta">--.---</span></div>
        <div class="ac-sectors"><span class="ac-label" data-r="sectorLabel">Sector</span>
          <span class="ac-sector-dot" data-sector="1"></span><span class="ac-sector-dot" data-sector="2"></span><span class="ac-sector-dot" data-sector="3"></span></div>
      </section>

      <section class="ac-panel ac-position" data-r="posPanel" aria-label="Race position">
        <div class="ac-label">Position</div>
        <div class="ac-pos-big ac-num"><span data-r="pos">P-</span><small data-r="posTotal">/--</small></div>
        <div class="ac-gap ac-num" data-r="gap">--</div>
        <div class="ac-neighbour" data-r="ahead"></div>
        <div class="ac-neighbour" data-r="behind"></div>
      </section>

      <div class="ac-delta-slot" data-r="deltaSlot"></div>
      <div class="ac-minimap-slot" data-r="minimapSlot"></div>
      <div class="ac-apps-slot" data-r="appsSlot"></div>

      <section class="ac-panel ac-speedo" data-r="speedo" aria-label="Speedometer">
        <div class="ac-shift-lights" data-r="leds" aria-hidden="true"></div>
        <div class="ac-dial">
          <svg viewBox="0 0 196 158" aria-hidden="true">
            <defs><linearGradient id="ac-rpm-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stop-color="#2ee66b"/><stop offset=".62" stop-color="#ffd23e"/>
              <stop offset=".85" stop-color="#ff7a1a"/><stop offset="1" stop-color="#ff2a20"/>
            </linearGradient></defs>
            <circle cx="98" cy="86" r="${ARC_R}" fill="none" stroke="rgba(255,255,255,.13)" stroke-width="9"
              stroke-linecap="round" stroke-dasharray="${ARC_LEN} ${ARC_C}"
              transform="rotate(135 98 86)"/>
            <circle data-r="rpmArc" cx="98" cy="86" r="${ARC_R}" fill="none" stroke="url(#ac-rpm-grad)"
              stroke-width="9" stroke-linecap="round" stroke-dasharray="${ARC_LEN} ${ARC_C}"
              stroke-dashoffset="${ARC_LEN}" transform="rotate(135 98 86)"/>
          </svg>
          <div class="ac-rpm-num ac-num" data-r="rpm">0 RPM</div>
          <div class="ac-gear ac-num" data-r="gear">N</div>
          <div class="ac-speed ac-num"><span data-r="speed">0</span><small data-r="speedUnit">KM/H</small></div>
        </div>
        <div class="ac-pedals">
          <span class="ac-label">Thr</span><div class="ac-bar"><div class="ac-bar-fill ac-throttle-fill" data-r="throttle"></div></div>
          <span class="ac-label">Brk</span><div class="ac-bar"><div class="ac-bar-fill ac-brake-fill" data-r="brake"></div></div>
        </div>
        <div class="ac-steer" aria-hidden="true"><div class="ac-steer-dot" data-r="steerDot"></div></div>
        <div class="ac-mini-row">
          <div class="ac-mini"><div class="ac-mini-head"><span class="ac-label">Fuel</span>
            <span class="ac-mini-val ac-num" data-r="fuelVal">--</span></div>
            <div class="ac-bar"><div class="ac-bar-fill ac-fuel-fill" data-r="fuelBar"></div></div></div>
          <div class="ac-mini"><div class="ac-mini-head"><span class="ac-label">Damage</span>
            <span class="ac-mini-val ac-num" data-r="damageVal">--</span></div>
            <div class="ac-bar"><div class="ac-bar-fill ac-damage-fill" data-r="damageBar"></div></div></div>
        </div>
        <div class="ac-assists" data-r="assists"></div>
      </section>

      <div class="ac-centre">
        <div class="ac-wrongway" data-r="wrongWay">! Wrong Way !</div>
        <div class="ac-paused" data-r="paused">Paused</div>
        <div class="ac-lights" data-r="lights" aria-hidden="true">
          ${'<div class="ac-light"></div>'.repeat(5)}
        </div>
        <div class="ac-go" data-r="go">GO!</div>
        <div class="ac-finish-strip" data-r="finishStrip"></div>
        <div class="ac-toast" data-r="toast" role="status" aria-live="polite"></div>
      </div>

      <div class="ac-hint" data-r="hint"></div>
      <div class="ac-touch-slot" data-r="touchSlot"></div>`;

    this.r = {};
    this.el.querySelectorAll('[data-r]').forEach((n) => { this.r[n.dataset.r] = n; });
    this.leds = [];
    for (let i = 0; i < 10; i++) {
      const led = document.createElement('div');
      led.className = 'ac-led ' + (i < 4 ? 'ac-led-g' : i < 7 ? 'ac-led-a' : 'ac-led-r');
      this.r.leds.appendChild(led);
      this.leds.push(led);
    }
    this.sectorDots = [...this.el.querySelectorAll('[data-sector]')];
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
      this.apps = apps?.createApps ? apps.createApps() : fallbackApps();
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
    const kind = /invalid|penalt|wrong|cut|warn|disqual/i.test(text) ? 'bad'
      : /final|last lap/i.test(text) ? 'warn'
      : /finish|best|personal|record|green|go\b/i.test(text) ? 'good' : 'info';
    const t = type || kind;
    this.setText('toast', this.r.toast, text);
    this.setClass('toastCls', this.r.toast,
      'ac-toast ac-show' + (t === 'bad' ? ' ac-toast-bad' : t === 'good' ? ' ac-toast-good' : t === 'info' ? ' ac-toast-info' : ''));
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
    this.renderSpeedo(data, state, settings, carDef);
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
      this.minimap?.update?.(positions);
    } catch { /* minimap is decorative */ }
    try { this.apps?.update?.(data); } catch { /* apps are decorative */ }
    try { this.deltaBar?.update?.(has(lap.deltaMs) ? +lap.deltaMs : null); } catch { /* decorative */ }
  }

  renderSpeedo(data, state, settings, carDef) {
    const kmh = has(state.speedKmh) ? Math.abs(+state.speedKmh)
      : has(state.speed) ? Math.abs(+state.speed) * 3.6
      : Math.hypot(num(state.vx), num(state.vz)) * 3.6;
    const units = String(settings.units || '').toLowerCase();
    const mph = units.includes('mph') || units.includes('imperial') || units === 'mi';
    this.setText('speed', this.r.speed, String(Math.round(mph ? kmh * 0.621371 : kmh)));
    this.setText('speedUnit', this.r.speedUnit, mph ? 'MPH' : 'KM/H');

    const gear = gearLabel(state.gear);
    this.setText('gear', this.r.gear, gear);
    this.toggle('gearRev', this.r.gear, 'ac-reverse', gear === 'R');

    const redline = has(carDef.redlineRpm) ? +carDef.redlineRpm
      : has(state.redlineRpm) ? +state.redlineRpm : 8000;
    const rpm = clamp(num(state.rpm), 0, redline * 1.08);
    const rpmFrac = redline > 0 ? rpm / redline : 0;
    this.setText('rpm', this.r.rpm, `${Math.round(rpm / 10) * 10} RPM`);
    const offset = Math.round(ARC_LEN * (1 - clamp(rpmFrac, 0, 1)));
    if (this.cache.arc !== offset) {
      this.cache.arc = offset;
      this.r.rpmArc.style.strokeDashoffset = String(offset);
    }
    const lit = rpmFrac < 0.55 ? 0 : clamp(Math.round(((rpmFrac - 0.55) / 0.45) * 10), 0, 10);
    if (this.cache.leds !== lit) {
      this.cache.leds = lit;
      this.leds.forEach((led, i) => led.classList.toggle('ac-on', i < lit));
    }
    this.toggle('shiftFlash', this.r.leds, 'ac-shift-flash', rpmFrac >= 0.97 && gear !== 'N' && gear !== 'R');

    // Pedals: accept input from data, state, or the live game input object.
    const gi = this.game.input || {};
    const inp = [data.input, state.input, gi.current, gi.state, gi.touchState, gi.last, gi.value]
      .find((o) => o && (has(o.throttle) || has(o.brake))) || {};
    const pedal = (v) => (has(v) ? clamp(+v > 1 ? +v / 100 : +v, 0, 1) : 0);
    this.setScale('thr', this.r.throttle, pedal(data.throttle ?? state.throttle ?? inp.throttle));
    this.setScale('brk', this.r.brake, pedal(data.brake ?? state.brake ?? inp.brake));

    const steer = has(state.steeringAngle) ? clamp(+state.steeringAngle / 0.55, -1, 1)
      : has(inp.steer) ? clamp(+inp.steer, -1, 1) : 0;
    const steerPx = Math.round(steer * 52);
    if (this.cache.steer !== steerPx) {
      this.cache.steer = steerPx;
      this.r.steerDot.style.transform = `translate(calc(-50% + ${steerPx}px),-50%)`;
    }

    const capacity = carDef.fuelCapacityL ?? carDef.fuelCapacity ?? carDef.tankCapacityL ?? carDef.tankCapacity;
    const fuel = frac(state.fuel ?? data.fuel, capacity);
    this.setScale('fuel', this.r.fuelBar, fuel ?? 0);
    this.setText('fuelVal', this.r.fuelVal,
      fuel === null ? '--'
        : has(state.fuel) && +state.fuel > 1 && has(capacity) ? `${(+state.fuel).toFixed(1)}L`
        : `${Math.round(fuel * 100)}%`);
    this.toggle('fuelLow', this.r.fuelVal, 'ac-low', fuel !== null && fuel < 0.1);

    const damage = frac(state.damage ?? data.damage);
    this.setScale('dmg', this.r.damageBar, damage ?? 0);
    this.setText('damageVal', this.r.damageVal, damage === null ? '--' : `${Math.round(damage * 100)}%`);
    this.toggle('dmgBad', this.r.damageVal, 'ac-bad', damage !== null && damage > 0.6);

    const a = data.assists || settings.assists || this.game.settings?.assists || settings;
    const pills = [
      ['ABS', a.abs], ['TC', a.tc ?? a.tractionControl],
      ['AUTO', a.autoGear ?? a.autoShift], ['STM', has(a.stability) ? +a.stability > 0 : a.stability],
    ].filter(([, v]) => v !== undefined);
    const sig = pills.map(([n, v]) => n + (v ? 1 : 0)).join(',');
    if (this.cache.assists !== sig) {
      this.cache.assists = sig;
      this.r.assists.innerHTML = pills
        .map(([n, v]) => `<span class="ac-assist${v ? ' ac-on' : ''}">${n}</span>`).join('');
    }
  }

  renderTiming(data, lap, mode, trackDef, carDef) {
    const total = has(lap.totalLaps) ? +lap.totalLaps : has(data.totalLaps) ? +data.totalLaps : 0;
    const lapNo = has(lap.lap) ? Math.max(1, Math.round(+lap.lap)) : 1;
    this.setText('lap', this.r.lap, String(total > 0 ? Math.min(lapNo, total) : lapNo));
    this.setText('lapTotal', this.r.lapTotal, total > 0 ? `/${total}` : '');
    this.setText('mode', this.r.mode, String(mode || 'Race'));
    const names = [trackDef?.name, carDef?.name].filter(Boolean).join('  ·  ');
    this.setText('trackName', this.r.trackName, names);
    if (this.cache.trackNameShow !== !!names) {
      this.cache.trackNameShow = !!names;
      this.r.trackName.style.display = names ? '' : 'none';
    }

    this.setText('cur', this.r.cur, fmtTime(lap.currentLapMs ?? lap.currentMs));
    this.setText('last', this.r.last, fmtTime(lap.lastLapMs ?? lap.lastMs));
    this.setText('best', this.r.best, fmtTime(lap.bestLapMs ?? lap.bestMs));
    const delta = lap.deltaMs;
    this.setText('delta', this.r.delta, fmtDelta(delta));
    this.setClass('deltaCls', this.r.delta,
      'ac-delta-val ac-num ' + (!has(delta) ? 'ac-neutral' : +delta <= 0 ? 'ac-good' : 'ac-bad'));

    const sector = has(lap.sector) ? clamp(Math.round(+lap.sector), 0, 3) : 0;
    this.setText('sectorLabel', this.r.sectorLabel, sector ? `Sector ${sector}` : 'Sector');
    if (this.cache.sector !== sector) {
      this.cache.sector = sector;
      this.sectorDots.forEach((dot, i) => {
        dot.className = 'ac-sector-dot' + (i + 1 < sector ? ' ac-done' : i + 1 === sector ? ' ac-on' : '');
      });
    }
  }

  renderPosition(lap, standings, playerIndex) {
    const pos = has(lap.position) ? Math.round(+lap.position)
      : playerIndex >= 0 ? playerIndex + 1 : null;
    const total = standings.length || (has(lap.totalCars) ? +lap.totalCars : 0);
    this.setText('pos', this.r.pos, pos ? `P${pos}` : 'P-');
    this.setText('posTotal', this.r.posTotal, total ? `/${total}` : '');
    this.setText('gap', this.r.gap, fmtGap(lap.gapSec ?? lap.gap, pos));
    const nameOf = (e) => (e ? String(e.name || e.driver || '') : '');
    this.setText('ahead', this.r.ahead, pos && pos > 1 && nameOf(standings[pos - 2]) ? `▲ ${nameOf(standings[pos - 2])}` : '');
    this.setText('behind', this.r.behind, pos && nameOf(standings[pos]) ? `▼ ${nameOf(standings[pos])}` : '');
    if (pos && this.prevPosition && pos !== this.prevPosition) {
      const panel = this.r.posPanel;
      panel.classList.remove('ac-pos-gain', 'ac-pos-loss');
      void panel.offsetWidth; // restart the pulse animation
      panel.classList.add(pos < this.prevPosition ? 'ac-pos-gain' : 'ac-pos-loss');
    }
    if (pos) this.prevPosition = pos;
  }

  renderCentre(data, lap, state, phase, now) {
    const countdown = has(data.countdown) ? +data.countdown : null;
    if ((this.prevCountdown !== null && this.prevCountdown > 0 && (countdown === null || countdown <= 0))
      || (this.prevPhase === 'countdown' && phase === 'running')) {
      this.goUntil = now + 1500;
    }
    this.prevCountdown = countdown;
    this.prevPhase = phase;

    const counting = countdown !== null && countdown > 0;
    const go = !counting && now < this.goUntil;
    this.toggle('lightsShow', this.r.lights, 'ac-show', counting || go);
    this.toggle('goShow', this.r.go, 'ac-show', go);
    const lit = counting ? clamp(6 - Math.ceil(countdown), 1, 5) : 0;
    const lightKey = go ? 'go' : lit;
    if (this.cache.lights !== lightKey) {
      this.cache.lights = lightKey;
      this.lights.forEach((l, i) => {
        l.className = 'ac-light' + (go ? ' ac-green' : i < lit ? ' ac-red' : '');
      });
    }

    const wrongWay = !!(data.wrongWay || lap.wrongWay || state.wrongWay);
    this.toggle('wrongWay', this.r.wrongWay, 'ac-show', wrongWay);
    this.toggle('paused', this.r.paused, 'ac-show', phase === 'paused' || !!data.paused);
    this.toggle('finishStrip', this.r.finishStrip, 'ac-show', phase === 'finished');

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
    if (total > 1 && lapNo === total && phase !== 'finished' && this.finalLapShownFor !== lapNo) {
      this.finalLapShownFor = lapNo;
      if (!msgText) this.showToast('Final Lap', 'warn', now);
    }
    const invalid = !!(lap.invalid || lap.lapInvalid || data.lapInvalid);
    if (invalid && !this.wasInvalid && !msgText) this.showToast('Lap Invalid', 'bad', now);
    this.wasInvalid = invalid;
    if (phase === 'finished' && this.cache.finishToast !== 1) {
      this.cache.finishToast = 1;
      if (!msgText) this.showToast('Finish', 'good', now);
    }
    if (this.cache.toastOn && now > this.toastUntil) {
      this.cache.toastOn = 0;
      this.setClass('toastCls', this.r.toast, 'ac-toast');
    }
  }

  renderHint(data, settings, mode, now) {
    const camera = data.camera || settings.camera || this.game.cameraMode || this.game.camera?.mode || '';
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
