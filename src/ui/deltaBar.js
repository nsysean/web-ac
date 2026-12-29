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
//   delta.update(456, { invalid: true });   // greyed + INVALID tag (cut lap)
//   delta.update(456, { outLap: true });    // hide (out lap: no delta shown)
//   delta.update(-123, { reference: 'PB' });// label the reference (default 'Best')
//   delta.unmount();
//
//   const toasts = createToasts();
//   hudRoot.append(toasts.element);         // self-positions centre-top of its
//                                           // nearest positioned ancestor
//   toasts.show('Invalid lap — track limits', 'warn');
//   toasts.show('New personal best!', 'success', 4000);
//   toasts.show('Session best!', 'best');   // purple, dominant-event styling
//   toasts.unmount();
//
// Colours come from ui.css custom properties when present, with matching
// fallbacks so the module also works standalone.

const SCALE_MS = 1000; // bar saturates at ±1.000 s (number stays unclamped)
const EVEN_MS = 30; // |delta| below this reads as "even" (white, no red/green flicker)
const GRADIENT_MS = 500; // numeric colour saturates green/red by ±0.5 s (Sidekick clone)
const SNAP_MS = 750; // jump larger than this = discontinuity (line/reference
// switch/teleport): snap instead of sweeping through zero. Real delta moves
// at most ~1 s per second, so per-frame updates never trip this.
const TOAST_CAP = 3; // max simultaneously visible (exiting toasts still count)
const TOAST_QUEUE_CAP = 6; // max waiting; lowest-priority queued dropped beyond this
// priority: higher jumps the queue (dominant events must not wait behind info).
// ms: default dwell when the caller does not pass one.
const TOAST_KINDS = {
  info: { glyph: 'i', label: 'Info', priority: 0, ms: 3000 },
  success: { glyph: '✓', label: 'Success', priority: 1, ms: 4000 },
  warn: { glyph: '!', label: 'Warning', priority: 2, ms: 3500 },
  error: { glyph: '✕', label: 'Error', priority: 3, ms: 4500 },
  best: { glyph: '★', label: 'Best', priority: 3, ms: 4500 },
};
const TOAST_ALIASES = {
  good: 'success', pb: 'success',
  warning: 'warn', caution: 'warn',
  bad: 'error', danger: 'error', invalid: 'error',
  purple: 'best', sessionbest: 'best',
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
  --wac-purple:var(--ac-purple,#b537f2);
  --wac-delta-mix:0%;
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
  letter-spacing:.18em;text-transform:uppercase;color:var(--wac-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;
}
.wac-delta-num{
  font-size:24px;font-weight:800;font-style:italic;line-height:1;
  font-variant-numeric:tabular-nums;letter-spacing:.02em;
  text-shadow:0 1px 6px rgba(0,0,0,.65);
  transition:color .15s ease;
}
/* Numeric colour is the CUMULATIVE sign, gradient white->green/red across
   ±0.5 s (--wac-delta-mix set from JS), solid beyond. */
.wac-delta.is-faster .wac-delta-num{color:color-mix(in srgb,var(--wac-green) var(--wac-delta-mix),var(--wac-text))}
.wac-delta.is-slower .wac-delta-num{color:color-mix(in srgb,var(--wac-red) var(--wac-delta-mix),var(--wac-text))}
.wac-delta.is-even   .wac-delta-num{color:var(--wac-text)}
/* Invalid (cut) lap: delta keeps counting vs the old reference but greys
   out with an INVALID tag, so it never reads as a live gain/loss. */
.wac-delta.is-invalid .wac-delta-num{color:var(--wac-muted)}
.wac-delta.is-invalid .wac-delta-label{color:var(--wac-red)}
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
/* Pacing (d(delta)/dt) colours the FILL, cumulative sign colours the NUMBER
   (Sidekick/DeltaBar recon): green fill = gaining right now even if the
   number is still red, and vice versa. Deadband ±10 ms/s = yellow/grey. */
.wac-delta.is-gaining:not(.is-invalid) .wac-delta-fill{
  background:linear-gradient(90deg,#0d7a38,var(--wac-green));
  box-shadow:0 0 10px rgba(46,230,107,.55);}
.wac-delta.is-losing:not(.is-invalid) .wac-delta-fill{
  background:linear-gradient(90deg,#8f0d08,var(--wac-red));
  box-shadow:0 0 10px rgba(255,42,31,.55);}
.wac-delta.is-evenpace:not(.is-invalid) .wac-delta-fill{background:#ffd400;box-shadow:none}
.wac-delta.is-invalid .wac-delta-fill{
  background:repeating-linear-gradient(45deg,rgba(255,255,255,.35) 0 6px,rgba(255,255,255,.14) 6px 12px);
  box-shadow:none;filter:none;
}
/* saturated past ±1 s: bright end cap so "off the scale" reads at a glance */
.wac-delta.is-clamped:not(.is-invalid) .wac-delta-fill{filter:brightness(1.35) saturate(1.2)}
/* Labels centred on their ticks (25/50/75% of the track; endpoints
   edge-aligned so they cannot clip), so +0.5/0/-0.5 sit exactly under
   the quarter/centre ticks. */
.wac-delta-scale{
  position:relative;height:11px;margin-top:3px;
  font-size:9px;font-weight:700;letter-spacing:.12em;
  font-variant-numeric:tabular-nums;color:var(--wac-muted);
}
.wac-delta-scale span{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap}
.wac-delta-scale span:nth-child(1){left:0;transform:none}
.wac-delta-scale span:nth-child(2){left:25%}
.wac-delta-scale span:nth-child(3){left:50%;color:var(--wac-text)}
.wac-delta-scale span:nth-child(4){left:75%}
.wac-delta-scale span:nth-child(5){left:100%;transform:translateX(-100%)}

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
/* Session best: purple + slightly larger — the dominant-event splash. */
.wac-toast--best{border-left-color:var(--wac-purple);padding-top:12px;padding-bottom:12px}
.wac-toast--best .wac-toast-icon{background:var(--wac-purple);color:#fff}
.wac-toast--best .wac-toast-msg{font-size:19px;color:var(--wac-purple)}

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
  const total = Math.round(Math.abs(ms));
  const sign = ms < 0 && total > 0 ? '-' : ''; // never "-0:00.000"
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
 * delta), saturating at ±1 s — Sidekick/AC Sectors convention (the
 * opposite, iRacing, orientation is deliberately not used). The signed
 * number is the cumulative delta, coloured on a white->green/red
 * gradient saturating at ±0.5 s; the reference is always labelled
 * (default "Best", matching timing.js's best-lap trace).
 * The displayed value is smoothed with a frame-rate-independent lerp
 * (tau ≈ 90 ms) driven by an internal rAF loop that only runs while the
 * bar is visible and still settling. Discontinuities (>0.75 s jump,
 * reappearing after a hide, reduced-motion) snap instead of sweeping.
 *
 * @returns {{element: HTMLElement,
 *            update: (deltaMs: number|null,
 *                     opts?: {invalid?: boolean, outLap?: boolean,
 *                             reference?: string}) => void,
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
  label.textContent = 'Delta · Best';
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
  let invalid = false;
  let pacing = null; // ms/s, negative = gaining right now
  let reference = 'Best';
  let target = 0; // latest delta from update(), ms
  let shown = 0; // smoothed value actually rendered, ms
  let rafId = 0;
  let lastTs = 0;
  let lastAria = '';
  let lastLabel = label.textContent;
  let lastNum = num.textContent;
  let lastGeom = '';
  let lastMix = -1;
  const reducedMotion =
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;

  function render() {
    const clamped = Math.max(-SCALE_MS, Math.min(SCALE_MS, shown));
    const frac = clamped / SCALE_MS; // -1..1, negative = faster
    // Gaining (frac<0): green grows rightward from centre.
    // Losing  (frac>0): red grows leftward from centre.
    const width = Math.abs(frac) * 50;
    const left = frac <= 0 ? 50 : 50 - width;
    const geom = `${left.toFixed(2)}|${width.toFixed(2)}`;
    if (geom !== lastGeom) {
      lastGeom = geom;
      fill.style.left = `${left}%`;
      fill.style.width = `${width}%`;
    }
    const text = formatDeltaMs(shown);
    if (text !== lastNum) {
      lastNum = text;
      num.textContent = text;
    }
    // Gradient saturation: 0% (white) inside ±EVEN_MS, 100% by ±0.5 s.
    const mix = Math.round(
      Math.min(1, Math.max(0, (Math.abs(shown) - EVEN_MS) / (GRADIENT_MS - EVEN_MS))) * 100,
    );
    if (mix !== lastMix) {
      lastMix = mix;
      element.style.setProperty('--wac-delta-mix', `${mix}%`);
    }
    element.classList.toggle('is-faster', shown <= -EVEN_MS);
    element.classList.toggle('is-slower', shown >= EVEN_MS);
    element.classList.toggle('is-even', Math.abs(shown) < EVEN_MS);
    element.classList.toggle('is-clamped', Math.abs(shown) > SCALE_MS);
    element.classList.toggle('is-invalid', invalid);
    element.classList.toggle('is-gaining', pacing !== null && pacing < -10);
    element.classList.toggle('is-losing', pacing !== null && pacing > 10);
    element.classList.toggle('is-evenpace', pacing !== null && Math.abs(pacing) <= 10);
    const paceTag = pacing === null ? '' : pacing < -10 ? ' ▲ gaining'
      : pacing > 10 ? ' ▼ losing' : ' ● even pace';
    const labelText = `Delta · ${reference}${invalid ? ' · Invalid' : paceTag}`;
    if (labelText !== lastLabel) {
      lastLabel = labelText;
      label.textContent = labelText;
    }
    // Screen-reader label, only touched when the spoken value changes.
    const aria =
      `Delta ${formatDeltaMs(target)} ${target < 0 ? 'faster' : target > 0 ? 'slower' : 'even'}` +
      ` than ${reference}${invalid ? ', lap invalid' : ''}`;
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
    if (!mounted || !visible) return;
    if (reducedMotion) {
      shown = target; // no animated sweep for reduced-motion users
      render();
      return;
    }
    if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  return {
    element,

    /**
     * @param {number|null} deltaMs  ms vs reference (negative = faster).
     *   null/undefined/NaN hides the bar (no reference / not timing —
     *   timing.js already returns null on the out lap).
     * @param {object} [opts]  Pass on every update while it applies:
     *   outLap: hide even if a number is supplied (out/pit lap);
     *   invalid: grey the bar + INVALID tag (cut lap, delta still shown);
     *   reference: label for the reference trace (default 'Best').
     */
    update(deltaMs, opts) {
      if (!mounted) return;
      const o = opts && typeof opts === 'object' ? opts : null;
      const outLap = !!(o && (o.outLap || o.outlap || o.hidden));
      if (outLap || deltaMs == null || !Number.isFinite(deltaMs)) {
        if (visible) {
          visible = false;
          element.classList.add('is-hidden');
          element.setAttribute(
            'aria-label',
            outLap ? 'Delta: out lap' : 'Delta: no reference lap',
          );
          lastAria = '';
          if (rafId) cancelAnimationFrame(rafId);
          rafId = 0;
        }
        return;
      }
      const wasInvalid = invalid;
      invalid = !!(o && o.invalid);
      pacing = o && Number.isFinite(o.pacingMsPerSec) ? o.pacingMsPerSec : null;
      const ref =
        o && typeof o.reference === 'string' ? o.reference.trim().slice(0, 24) : '';
      reference = ref || 'Best';
      // Discontinuity (crossing the line onto a new reference, teleport,
      // long stall): snap rather than sweep through misleading values.
      const jump = visible && Math.abs(deltaMs - target) > SNAP_MS;
      target = deltaMs;
      if (!visible) {
        // Reappearing: snap to the true value instead of sweeping from a
        // stale one, then fade in.
        visible = true;
        shown = target;
        render();
        element.classList.remove('is-hidden');
      } else { // render() is change-cached; pacing/label must land live
        if (jump) shown = target;
        render(); // label/invalid state must land even when settled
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
 * Stacked centre-top toast messages. At most 3 are on screen at once
 * (a toast still animating out keeps its slot); extras wait in a queue
 * ordered by kind priority — error/best, then warn, success, info, FIFO
 * within a priority — so a dominant event (invalid lap, session best)
 * never waits behind routine info. The queue is capped; the
 * lowest-priority waiter is dropped beyond the cap. Re-showing an
 * identical message+kind refreshes its timer (and pulses it) instead of
 * stacking a duplicate — handy for repeated warnings like track-limits.
 * Kind aliases: good/pb, warning, bad/invalid, purple (= best).
 *
 * @returns {{element: HTMLElement,
 *            show: (message: string,
 *                   kind?: 'info'|'warn'|'error'|'success'|'best',
 *                   ms?: number) => number,
 *            unmount: () => void}}
 *   show() returns a toast id; omitted ms uses the kind's default dwell
 *   (info 3 s … error/best 4.5 s); ms <= 0 keeps the toast until unmount.
 */
export function createToasts() {
  acquireStyles();

  const element = document.createElement('div');
  element.className = 'wac-toasts';
  element.setAttribute('aria-live', 'polite');

  let mounted = true;
  let nextId = 1;
  let exiting = 0; // toasts animating out; they still hold a slot
  const visible = []; // entries currently on screen
  const queue = []; // entries waiting for a free slot, priority-ordered

  function armTimer(entry) {
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = 0;
    if (entry.ms > 0) {
      entry.timer = setTimeout(() => dismiss(entry), entry.ms);
    }
  }

  function promote() {
    while (mounted && visible.length + exiting < TOAST_CAP && queue.length > 0) {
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
      exiting += 1;
      setTimeout(() => {
        exiting -= 1;
        el.remove();
        promote(); // slot frees once the exit animation clears space
      }, 230);
    } else {
      promote();
    }
  }

  return {
    element,

    show(message, kind = 'info', ms) {
      if (!mounted) return -1;
      const text = String(message ?? '').trim();
      if (!text) return -1;
      const key = String(kind).toLowerCase();
      const safeKind = Object.hasOwn(TOAST_KINDS, key)
        ? key
        : (TOAST_ALIASES[key] ?? 'info');
      const duration = Number.isFinite(ms) ? ms : TOAST_KINDS[safeKind].ms;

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
      // Insert by priority (stable: behind equal-priority waiters).
      const priority = TOAST_KINDS[safeKind].priority;
      const at = queue.findIndex((e) => TOAST_KINDS[e.kind].priority < priority);
      if (at === -1) queue.push(entry);
      else queue.splice(at, 0, entry);
      // Over cap: drop from the tail (lowest priority, latest of those) —
      // never an error/best waiting at the front.
      while (queue.length > TOAST_QUEUE_CAP) queue.pop();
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
