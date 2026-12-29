// WEB-AC HUD — delta bar + toast notifications (B7-5).
//
// DOM only, no dependencies. Each factory injects one shared <style> block
// (refcounted, removed when the last instance unmounts) and returns an
// element the caller positions inside the HUD root:
//
//   import { createDeltaBar, createToasts, formatLapMs } from './deltaBar.js';
//
//   const delta = createDeltaBar();
//   hudRoot.append(delta.element);          // caller positions it (block, ~420px wide)
//   delta.update(-123);                     // ms vs reference; negative = faster
//   delta.update(null);                     // hide (no reference / not timing)
//   delta.unmount();
//
//   const toasts = createToasts();
//   hudRoot.append(toasts.element);         // self-positions centre-top of its
//                                           // nearest positioned ancestor
//   toasts.show('Invalid lap — track limits', 'warn');
//   toasts.show('New personal best!', 'success', 4000);
//   toasts.unmount();
//
// Colours come from ui.css custom properties when present, with matching
// fallbacks so the module also works standalone.

const SCALE_MS = 1000; // bar saturates at ±1.000 s
const EVEN_MS = 20; // |delta| below this reads as "even" (neutral, no red/green flicker)
const TOAST_CAP = 3; // max simultaneously visible
const TOAST_QUEUE_CAP = 6; // max waiting; oldest queued is dropped beyond this
const TOAST_KINDS = {
  info: { glyph: 'i', label: 'Info' },
  warn: { glyph: '!', label: 'Warning' },
  error: { glyph: '✕', label: 'Error' },
  success: { glyph: '✓', label: 'Success' },
};

// ---------------------------------------------------------------------------
// Shared styles (injected once, refcounted)
// ---------------------------------------------------------------------------

let styleEl = null;
let styleRefs = 0;

function acquireStyles() {
  styleRefs += 1;
  if (styleEl) return;
  styleEl = document.createElement('style');
  styleEl.dataset.wacDeltaBar = '';
  styleEl.textContent = CSS;
  document.head.append(styleEl);
}

function releaseStyles() {
  styleRefs = Math.max(0, styleRefs - 1);
  if (styleRefs === 0 && styleEl) {
    styleEl.remove();
    styleEl = null;
  }
}

const CSS = `
.wac-delta,.wac-toasts{
  --wac-panel:var(--ac-panel,rgba(18,18,22,.88));
  --wac-border:var(--ac-border,rgba(255,255,255,.12));
  --wac-text:var(--ac-text,#f2f2f2);
  --wac-muted:var(--ac-muted,rgba(242,242,242,.62));
  --wac-red:var(--ac-red2,#ff2a1f);
  --wac-green:var(--ac-green,#2ee66b);
  --wac-amber:var(--ac-amber,#ffb300);
  font-family:"Arial Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif;
  color:var(--wac-text);
  pointer-events:none;
  user-select:none;
  -webkit-user-select:none;
}

/* --- delta bar ----------------------------------------------------------- */
.wac-delta{
  width:min(420px,72vw);
  padding:7px 14px 6px;
  background:linear-gradient(180deg,rgba(28,28,34,.92),var(--wac-panel));
  border:1px solid var(--wac-border);
  border-top:2px solid rgba(255,255,255,.35);
  clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);
  opacity:1;transform:translateY(0);visibility:visible;
  transition:opacity .22s ease,transform .22s ease,visibility 0s;
}
.wac-delta.is-hidden{
  opacity:0;transform:translateY(-8px);visibility:hidden;
  transition:opacity .22s ease,transform .22s ease,visibility 0s .22s;
}
.wac-delta-head{
  display:flex;align-items:baseline;justify-content:space-between;gap:16px;
  margin-bottom:5px;
}
.wac-delta-label{
  font-size:11px;font-weight:800;font-style:italic;
  letter-spacing:.28em;text-transform:uppercase;color:var(--wac-muted);
}
.wac-delta-num{
  font-size:24px;font-weight:800;font-style:italic;line-height:1;
  font-variant-numeric:tabular-nums;letter-spacing:.02em;
  text-shadow:0 1px 6px rgba(0,0,0,.65);
  transition:color .15s ease;
}
.wac-delta.is-faster .wac-delta-num{color:var(--wac-green)}
.wac-delta.is-slower .wac-delta-num{color:var(--wac-red)}
.wac-delta.is-even   .wac-delta-num{color:var(--wac-text)}
.wac-delta-track{
  position:relative;height:12px;
  background:rgba(255,255,255,.07);
  box-shadow:inset 0 1px 3px rgba(0,0,0,.7);
  overflow:hidden;
}
/* quarter ticks (±0.5 s) and the stronger centre tick */
.wac-delta-track::before{
  content:"";position:absolute;inset:0;
  background:
    linear-gradient(90deg,transparent calc(25% - 1px),rgba(255,255,255,.22) calc(25% - 1px),rgba(255,255,255,.22) 25%,transparent 25%),
    linear-gradient(90deg,transparent calc(75% - 1px),rgba(255,255,255,.22) calc(75% - 1px),rgba(255,255,255,.22) 75%,transparent 75%);
}
.wac-delta-track::after{
  content:"";position:absolute;top:0;bottom:0;left:calc(50% - 1px);width:2px;
  background:rgba(255,255,255,.85);
  box-shadow:0 0 5px rgba(255,255,255,.55);
}
.wac-delta-fill{
  position:absolute;top:0;bottom:0;left:50%;width:0;
  will-change:left,width;
}
/* Recon sign convention: green extends RIGHT when gaining (delta < 0),
   red extends LEFT when losing (delta > 0). Numeric delta stays signed:
   negative = faster. */
.wac-delta.is-faster .wac-delta-fill{
  background:linear-gradient(90deg,#0d7a38,var(--wac-green));
  box-shadow:0 0 10px rgba(46,230,107,.55);
}
.wac-delta.is-slower .wac-delta-fill{
  background:linear-gradient(90deg,#8f0d08,var(--wac-red));
  box-shadow:0 0 10px rgba(255,42,31,.55);
}
.wac-delta.is-even .wac-delta-fill{background:rgba(255,255,255,.55)}
/* saturated past ±1 s: bright end cap so "off the scale" reads at a glance */
.wac-delta.is-clamped .wac-delta-fill{filter:brightness(1.35) saturate(1.2)}
.wac-delta-scale{
  display:flex;justify-content:space-between;margin-top:3px;
  font-size:9px;font-weight:700;letter-spacing:.12em;
  font-variant-numeric:tabular-nums;color:var(--wac-muted);
}
.wac-delta-scale span:nth-child(3){color:var(--wac-text)}

/* --- toasts -------------------------------------------------------------- */
.wac-toasts{
  position:absolute;top:16%;left:50%;transform:translateX(-50%);
  z-index:60;
  display:flex;flex-direction:column;align-items:center;gap:8px;
  width:min(520px,88vw);
}
.wac-toast{
  display:flex;align-items:center;gap:11px;
  max-width:100%;padding:9px 18px 9px 12px;
  background:linear-gradient(180deg,rgba(28,28,34,.94),var(--wac-panel));
  border:1px solid var(--wac-border);
  border-left:4px solid var(--wac-muted);
  clip-path:polygon(9px 0,100% 0,calc(100% - 9px) 100%,0 100%);
  box-shadow:0 6px 22px rgba(0,0,0,.5);
  opacity:0;transform:translateY(-14px) scale(.97);
  transition:opacity .24s ease,transform .24s cubic-bezier(.2,.9,.25,1.15);
}
.wac-toast.is-in{opacity:1;transform:translateY(0) scale(1)}
.wac-toast.is-out{
  opacity:0;transform:translateY(-10px) scale(.97);
  transition:opacity .22s ease,transform .22s ease;
}
.wac-toast.is-pulse{animation:wac-toast-pulse .3s ease}
@keyframes wac-toast-pulse{40%{filter:brightness(1.55)}}
.wac-toast-icon{
  flex:0 0 auto;width:20px;height:20px;border-radius:50%;
  display:flex;align-items:center;justify-content:center;
  font-size:12px;font-weight:900;font-style:italic;line-height:1;
  color:#0b0b0d;background:var(--wac-muted);
}
.wac-toast-msg{
  font-size:16px;font-weight:700;font-style:italic;letter-spacing:.03em;
  line-height:1.25;text-align:center;overflow-wrap:anywhere;
  text-shadow:0 1px 4px rgba(0,0,0,.6);
}
.wac-toast--info   {border-left-color:#7db8ff}
.wac-toast--info    .wac-toast-icon{background:#7db8ff}
.wac-toast--warn   {border-left-color:var(--wac-amber)}
.wac-toast--warn    .wac-toast-icon{background:var(--wac-amber)}
.wac-toast--error  {border-left-color:var(--wac-red)}
.wac-toast--error   .wac-toast-icon{background:var(--wac-red);color:#fff}
.wac-toast--success{border-left-color:var(--wac-green)}
.wac-toast--success .wac-toast-icon{background:var(--wac-green)}

@media (prefers-reduced-motion:reduce){
  .wac-delta,.wac-toast{transition:none;animation:none}
}
`;

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

/**
 * Format a lap/sector time in milliseconds as `m:ss.mmm`
 * (e.g. 83456 -> "1:23.456", 45123 -> "0:45.123").
 * Null/undefined/NaN/infinite -> "--:--.---". Negative keeps its sign.
 */
export function formatLapMs(ms) {
  if (ms == null || !Number.isFinite(ms)) return '--:--.---';
  const sign = ms < 0 ? '-' : '';
  const total = Math.round(Math.abs(ms));
  const millis = total % 1000;
  const seconds = Math.floor(total / 1000) % 60;
  const minutes = Math.floor(total / 60000) % 60;
  const hours = Math.floor(total / 3600000);
  const ss = String(seconds).padStart(2, '0');
  const mmm = String(millis).padStart(3, '0');
  return hours > 0
    ? `${sign}${hours}:${String(minutes).padStart(2, '0')}:${ss}.${mmm}`
    : `${sign}${minutes}:${ss}.${mmm}`;
}

/**
 * Format a delta in milliseconds as a signed seconds string,
 * e.g. -123 -> "-0.123s", 45 -> "+0.045s", 0 -> "±0.000s".
 */
export function formatDeltaMs(ms) {
  if (ms == null || !Number.isFinite(ms)) return '±-.---s';
  const rounded = Math.round(ms);
  if (rounded === 0) return '±0.000s';
  const sign = rounded < 0 ? '-' : '+';
  return `${sign}${(Math.abs(rounded) / 1000).toFixed(3)}s`;
}

// ---------------------------------------------------------------------------
// Delta bar
// ---------------------------------------------------------------------------

/**
 * AC-style delta bar: fills green to the RIGHT of centre when gaining
 * (negative delta = faster), red to the LEFT when losing (positive
 * delta), saturating at ±1 s — Sidekick/DeltaBar convention.
 * The displayed value is smoothed with a frame-rate-independent lerp
 * (tau ≈ 90 ms) driven by an internal rAF loop that only runs while the
 * bar is visible and still settling.
 *
 * @returns {{element: HTMLElement,
 *            update: (deltaMs: number|null) => void,
 *            unmount: () => void}}
 */
export function createDeltaBar() {
  acquireStyles();

  const element = document.createElement('div');
  element.className = 'wac-delta is-hidden is-even';
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', 'Delta: no reference lap');

  const head = document.createElement('div');
  head.className = 'wac-delta-head';
  const label = document.createElement('span');
  label.className = 'wac-delta-label';
  label.textContent = 'Delta';
  const num = document.createElement('span');
  num.className = 'wac-delta-num';
  num.textContent = formatDeltaMs(0);
  head.append(label, num);

  const track = document.createElement('div');
  track.className = 'wac-delta-track';
  const fill = document.createElement('div');
  fill.className = 'wac-delta-fill';
  track.append(fill);

  const scale = document.createElement('div');
  scale.className = 'wac-delta-scale';
  // Scale mirrors the bar: losing (+) on the left, gaining (-) on the right.
  for (const text of ['+1.0', '+0.5', '0', '-0.5', '-1.0']) {
    const tick = document.createElement('span');
    tick.textContent = text;
    scale.append(tick);
  }

  element.append(head, track, scale);

  let mounted = true;
  let visible = false;
  let target = 0; // latest delta from update(), ms
  let shown = 0; // smoothed value actually rendered, ms
  let rafId = 0;
  let lastTs = 0;
  let lastAria = '';

  function render() {
    const clamped = Math.max(-SCALE_MS, Math.min(SCALE_MS, shown));
    const frac = clamped / SCALE_MS; // -1..1, negative = faster
    if (frac <= 0) {
      // Gaining: green grows rightward from centre.
      fill.style.left = '50%';
      fill.style.width = `${-frac * 50}%`;
    } else {
      // Losing: red grows leftward from centre.
      fill.style.left = `${50 - frac * 50}%`;
      fill.style.width = `${frac * 50}%`;
    }
    num.textContent = formatDeltaMs(shown);
    element.classList.toggle('is-faster', shown <= -EVEN_MS);
    element.classList.toggle('is-slower', shown >= EVEN_MS);
    element.classList.toggle('is-even', Math.abs(shown) < EVEN_MS);
    element.classList.toggle('is-clamped', Math.abs(shown) > SCALE_MS);
    // Screen-reader label, only touched when the spoken value changes.
    const aria = `Delta ${formatDeltaMs(target)} ${target < 0 ? 'faster' : target > 0 ? 'slower' : 'even'}`;
    if (aria !== lastAria) {
      lastAria = aria;
      element.setAttribute('aria-label', aria);
    }
  }

  function tick(ts) {
    rafId = 0;
    if (!mounted || !visible) return;
    const dt = lastTs ? Math.min(ts - lastTs, 100) : 16.7;
    lastTs = ts;
    const k = 1 - Math.exp(-dt / 90); // frame-rate-independent smoothing
    shown += (target - shown) * k;
    if (Math.abs(target - shown) < 0.05) {
      shown = target;
      render();
      lastTs = 0;
      return; // settled — loop stops until the next update()
    }
    render();
    rafId = requestAnimationFrame(tick);
  }

  function ensureLoop() {
    if (!rafId && mounted && visible) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  return {
    element,

    /**
     * @param {number|null} deltaMs  ms vs reference (negative = faster).
     *   null/undefined/NaN hides the bar.
     */
    update(deltaMs) {
      if (!mounted) return;
      if (deltaMs == null || !Number.isFinite(deltaMs)) {
        if (visible) {
          visible = false;
          element.classList.add('is-hidden');
          element.setAttribute('aria-label', 'Delta: no reference lap');
          lastAria = '';
          if (rafId) cancelAnimationFrame(rafId);
          rafId = 0;
        }
        return;
      }
      target = deltaMs;
      if (!visible) {
        // Reappearing: snap to the true value instead of sweeping from a
        // stale one, then fade in.
        visible = true;
        shown = target;
        render();
        element.classList.remove('is-hidden');
      }
      ensureLoop();
    },

    unmount() {
      if (!mounted) return;
      mounted = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      element.remove();
      releaseStyles();
    },
  };
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------

/**
 * Stacked centre-top toast messages. At most 3 are visible at once; extras
 * wait in a FIFO queue (capped, oldest dropped). Re-showing an identical
 * message+kind refreshes its timer (and pulses it) instead of stacking a
 * duplicate — handy for repeated warnings like track-limits.
 *
 * @returns {{element: HTMLElement,
 *            show: (message: string, kind?: 'info'|'warn'|'error'|'success',
 *                   ms?: number) => number,
 *            unmount: () => void}}
 *   show() returns a toast id; ms <= 0 keeps the toast until displaced by
 *   newer ones or unmount.
 */
export function createToasts() {
  acquireStyles();

  const element = document.createElement('div');
  element.className = 'wac-toasts';
  element.setAttribute('aria-live', 'polite');

  let mounted = true;
  let nextId = 1;
  const visible = []; // entries currently on screen
  const queue = []; // entries waiting for a free slot

  function armTimer(entry) {
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = 0;
    if (entry.ms > 0) {
      entry.timer = setTimeout(() => dismiss(entry), entry.ms);
    }
  }

  function promote() {
    while (mounted && visible.length < TOAST_CAP && queue.length > 0) {
      const entry = queue.shift();
      const kind = TOAST_KINDS[entry.kind];

      const el = document.createElement('div');
      el.className = `wac-toast wac-toast--${entry.kind}`;
      el.setAttribute('role', entry.kind === 'error' ? 'alert' : 'status');
      el.setAttribute('aria-label', `${kind.label}: ${entry.message}`);

      const icon = document.createElement('span');
      icon.className = 'wac-toast-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = kind.glyph;

      const msg = document.createElement('span');
      msg.className = 'wac-toast-msg';
      msg.textContent = entry.message; // textContent: never interpret markup

      el.append(icon, msg);
      entry.el = el;
      visible.push(entry);
      element.append(el);
      // Next frame so the enter transition actually runs.
      requestAnimationFrame(() => {
        if (mounted && entry.el === el) el.classList.add('is-in');
      });
      armTimer(entry);
    }
  }

  function dismiss(entry) {
    const i = visible.indexOf(entry);
    if (i === -1) return;
    visible.splice(i, 1);
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = 0;
    const el = entry.el;
    entry.el = null;
    if (el) {
      el.classList.remove('is-in');
      el.classList.add('is-out');
      setTimeout(() => {
        el.remove();
        promote(); // slot frees once the exit animation clears space
      }, 230);
    } else {
      promote();
    }
  }

  return {
    element,

    show(message, kind = 'info', ms = 3000) {
      if (!mounted) return -1;
      const text = String(message ?? '').trim();
      if (!text) return -1;
      const safeKind = Object.hasOwn(TOAST_KINDS, kind) ? kind : 'info';
      const duration = Number.isFinite(ms) ? ms : 3000;

      // Dedupe: refresh an identical visible/queued toast instead.
      const existing =
        visible.find((e) => e.message === text && e.kind === safeKind) ??
        queue.find((e) => e.message === text && e.kind === safeKind);
      if (existing) {
        existing.ms = duration;
        if (visible.includes(existing)) {
          armTimer(existing);
          if (existing.el) {
            existing.el.classList.remove('is-pulse');
            void existing.el.offsetWidth; // restart the pulse animation
            existing.el.classList.add('is-pulse');
          }
        }
        return existing.id;
      }

      const entry = {
        id: nextId++,
        message: text,
        kind: safeKind,
        ms: duration,
        el: null,
        timer: 0,
      };
      queue.push(entry);
      while (queue.length > TOAST_QUEUE_CAP) queue.shift(); // drop oldest waiting
      promote();
      return entry.id;
    },

    unmount() {
      if (!mounted) return;
      mounted = false;
      for (const entry of visible) {
        if (entry.timer) clearTimeout(entry.timer);
      }
      visible.length = 0;
      queue.length = 0;
      element.remove();
      releaseStyles();
    },
  };
}
