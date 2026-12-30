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
//   delta.update(-123, { lap });            // lapInfo: enables PB trace graph,
//                                           // T-key reference cycling
//                                           // (best/last/session-best),
//                                           // lap-end splash + invalid pill
//   delta.cycleMode(); delta.mode;          // programmatic cycling / current mode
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


/* --- PB trace graph (delta vs lap distance) ------------------------------ */
.wac-delta{position:relative}
.wac-delta-invalid-tag{display:none;background:var(--wac-red);color:#fff;
  font-size:9px;font-weight:900;letter-spacing:.1em;text-transform:uppercase;
  padding:1px 6px;border-radius:2px;white-space:nowrap}
.wac-delta.is-invalid .wac-delta-invalid-tag{display:inline-block}
.wac-delta-trace{display:none;margin-top:5px}
.wac-delta.has-trace .wac-delta-trace{display:block}
.wac-delta-trace svg{display:block;width:100%;height:44px;
  background:rgba(255,255,255,.045);box-shadow:inset 0 1px 3px rgba(0,0,0,.6)}
.wac-trace-zero{stroke:rgba(255,255,255,.5);stroke-width:1}
.wac-trace-sector{stroke:rgba(255,255,255,.16);stroke-width:1;stroke-dasharray:2 3}
.wac-trace-ghost{fill:none;stroke:rgba(255,255,255,.35);stroke-width:1.2}
.wac-trace-line{fill:none;stroke:var(--wac-green);stroke-width:1.8;
  stroke-linejoin:round;stroke-linecap:round}
.wac-delta.is-slower .wac-trace-line{stroke:var(--wac-red)}
.wac-delta.is-even .wac-trace-line{stroke:rgba(255,255,255,.75)}
.wac-delta.is-invalid .wac-trace-line{stroke:var(--wac-muted);stroke-dasharray:4 3}
.wac-trace-dot{fill:#fff;stroke:rgba(0,0,0,.6);stroke-width:1}
.wac-delta-trace-cap{display:flex;justify-content:space-between;gap:12px;margin-top:2px;
  font-size:9px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;
  color:var(--wac-muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.wac-delta-modes b{color:var(--wac-text)}
/* --- lap-end splash ------------------------------------------------------- */
.wac-lap-splash{position:absolute;left:50%;top:calc(100% + 10px);
  transform:translate(-50%,-6px);width:max-content;max-width:88vw;text-align:center;
  padding:10px 26px 9px;background:linear-gradient(180deg,rgba(28,28,34,.95),var(--wac-panel));
  border:1px solid var(--wac-border);border-top:3px solid var(--wac-muted);
  clip-path:polygon(12px 0,100% 0,calc(100% - 12px) 100%,0 100%);
  opacity:0;visibility:hidden;pointer-events:none;
  transition:opacity .45s ease,transform .45s ease,visibility 0s .45s}
.wac-lap-splash.is-in{opacity:1;visibility:visible;transform:translate(-50%,0);
  transition:opacity .18s ease,transform .18s ease,visibility 0s}
.wac-lap-splash.tone-best{border-top-color:var(--wac-green)}
.wac-lap-splash.tone-session{border-top-color:var(--wac-purple)}
.wac-lap-splash.tone-invalid{border-top-color:var(--wac-red)}
.wac-splash-title{font-size:12px;font-weight:900;font-style:italic;
  letter-spacing:.22em;text-transform:uppercase;color:var(--wac-muted)}
.wac-lap-splash.tone-best .wac-splash-title{color:var(--wac-green)}
.wac-lap-splash.tone-session .wac-splash-title{color:var(--wac-purple)}
.wac-lap-splash.tone-invalid .wac-splash-title{color:var(--wac-red)}
.wac-splash-time{font-size:34px;font-weight:800;font-style:italic;line-height:1.05;
  font-variant-numeric:tabular-nums;text-shadow:0 1px 8px rgba(0,0,0,.7)}
.wac-lap-splash.tone-invalid .wac-splash-time{color:var(--wac-muted);
  text-decoration:line-through;text-decoration-color:var(--wac-red);text-decoration-thickness:3px}
.wac-splash-delta{font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}
.wac-splash-delta.is-faster{color:var(--wac-green)}
.wac-splash-delta.is-slower{color:var(--wac-red)}
.wac-splash-delta.is-even,.wac-splash-delta.is-invalid{color:var(--wac-muted)}
.wac-splash-sectors{display:flex;gap:5px;justify-content:center;margin-top:7px}
.wac-splash-sector{font-size:11px;font-weight:800;font-variant-numeric:tabular-nums;
  padding:2px 8px;border-radius:3px;background:rgba(255,255,255,.12);color:var(--wac-muted)}
.wac-splash-sector.tone-purple{background:var(--wac-purple);color:#fff}
.wac-splash-sector.tone-green{background:#00c853;color:#04150a}
.wac-splash-sector.tone-yellow{background:#ffd400;color:#000}
.wac-splash-sector.tone-invalid{background:rgba(255,42,31,.25);color:#ff8a80;
  text-decoration:line-through}
.wac-splash-note{margin-top:5px;font-size:10px;font-weight:700;letter-spacing:.14em;
  text-transform:uppercase;color:var(--wac-muted)}
/* Splash must show even when the bar itself is hidden (e.g. invalid first
   lap: no reference, delta null) — keep the box, hide the bar parts. */
.wac-delta.is-hidden.is-splash-only{opacity:1;transform:none;visibility:visible;
  background:none;border-color:transparent;box-shadow:none}
.wac-delta.is-splash-only .wac-delta-head,.wac-delta.is-splash-only .wac-delta-track,
.wac-delta.is-splash-only .wac-delta-scale,.wac-delta.is-splash-only .wac-delta-trace{
  visibility:hidden}
@media (prefers-reduced-motion:reduce){.wac-lap-splash{transition:none}}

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
// Pure helpers: reference modes, trace geometry, lap splash (node-tested)
// ---------------------------------------------------------------------------

/** Delta reference modes, in T-key cycle order. */
export const DELTA_MODES = ['best', 'last', 'session'];
export const DELTA_MODE_LABELS = { best: 'Best', last: 'Last', session: 'Session Best' };
/** Key that cycles the delta reference (free in-race; photo mode reuses it). */
export const DELTA_CYCLE_KEY = 'KeyT';

const finiteMs = (v) => (v != null && Number.isFinite(+v) && +v > 0 ? +v : null);

/** Reference lap time (ms) for a mode from {bestMs,lastMs,sessionMs}, or null. */
export function referenceMsForMode(mode, refs) {
  if (!refs || typeof refs !== 'object') return null;
  if (mode === 'last') return finiteMs(refs.lastMs ?? refs.lastLapMs);
  if (mode === 'session') return finiteMs(refs.sessionMs ?? refs.sessionBestLapMs);
  return finiteMs(refs.bestMs ?? refs.bestLapMs);
}

/**
 * Next mode in the cycle, skipping modes with no reference lap yet
 * (e.g. 'last' before any lap completes). With no refs argument every
 * mode is considered available. Unknown mode -> 'best'.
 */
export function nextDeltaMode(mode, refs, dir = 1) {
  const start = DELTA_MODES.indexOf(mode);
  const step = dir < 0 ? -1 : 1;
  for (let i = 1; i <= DELTA_MODES.length; i++) {
    const cand = DELTA_MODES[(((start < 0 ? 0 : start) + step * i) % 3 + 3) % 3];
    if (!refs || referenceMsForMode(cand, refs) !== null) return cand;
  }
  return 'best';
}

/** Mode actually displayed: chosen mode if it has a reference, else best/first. */
export function effectiveDeltaMode(mode, refs) {
  if (referenceMsForMode(mode, refs) !== null) return mode;
  if (referenceMsForMode('best', refs) !== null) return 'best';
  return DELTA_MODES.find((m) => referenceMsForMode(m, refs) !== null) ?? 'best';
}

/** 'Best 1:00.000' / 'Last 1:02.345' / 'Session Best --:--.---'. */
export function deltaModeLabel(mode, refs) {
  const m = DELTA_MODES.includes(mode) ? mode : 'best';
  return `${DELTA_MODE_LABELS[m]} ${formatLapMs(referenceMsForMode(m, refs))}`;
}

/**
 * Re-express a delta measured vs the best lap as a delta vs another
 * reference lap. Only the best lap has a recorded trace (timing.js), so
 * other references are scaled proportionally: refElapsed(p) is estimated
 * as bestElapsed(p) * refMs/bestMs, where bestElapsed = elapsed - delta.
 * Exact at the line (progress 1) and when ref == best. Without elapsed,
 * falls back to progress-linear: delta + (bestMs-refMs)*progress.
 * Missing/invalid inputs return the delta unchanged (never invent one).
 */
export function convertDeltaMs(deltaBestMs, { elapsedMs, bestMs, refMs, progress } = {}) {
  if (deltaBestMs == null || !Number.isFinite(deltaBestMs)) return null;
  const best = finiteMs(bestMs); const ref = finiteMs(refMs);
  if (best === null || ref === null || ref === best) return deltaBestMs;
  if (elapsedMs != null && Number.isFinite(elapsedMs)) {
    const bestAtProgress = Math.max(0, elapsedMs - deltaBestMs);
    return Math.round((elapsedMs - bestAtProgress * (ref / best)) * 10) / 10;
  }
  if (progress != null && Number.isFinite(progress)) {
    return Math.round((deltaBestMs + (best - ref) * Math.min(1, Math.max(0, progress))) * 10) / 10;
  }
  return deltaBestMs;
}

/**
 * Append a {p:0..1 progress, d:deltaMs, e:elapsedMs} sample to a trace.
 * Only forward progress (step, default 0.5% of lap) extends the trace, so
 * wrong-way excursions never scribble backwards. Returns true if added.
 */
export function appendTraceSample(samples, sample, step = 0.005) {
  if (!Array.isArray(samples) || !sample) return false;
  const p = +sample.p; const d = +sample.d;
  if (!Number.isFinite(p) || !Number.isFinite(d) || p < 0 || p > 1) return false;
  const last = samples[samples.length - 1];
  if (last && p - last.p < step) return false;
  samples.push({ p, d, e: Number.isFinite(+sample.e) ? +sample.e : null });
  return true;
}

/** Trace y-scale: at least ±0.5 s, rounded up to the next 0.5 s. */
export function traceScaleMs(samples, ghost) {
  let max = 500;
  for (const list of [samples, ghost]) {
    if (!Array.isArray(list)) continue;
    for (const s of list) if (Number.isFinite(s?.d)) max = Math.max(max, Math.abs(s.d));
  }
  return Math.ceil(max / 500) * 500;
}

/**
 * Map trace samples to SVG points in a width x height box: x = lap
 * distance (progress), y = delta (positive/slower down, negative/faster
 * up, zero line at mid-height), clamped to ±scaleMs.
 */
export function tracePoints(samples, { width = 392, height = 44, scaleMs } = {}) {
  if (!Array.isArray(samples)) return [];
  const scale = Number.isFinite(scaleMs) && scaleMs > 0 ? scaleMs : traceScaleMs(samples);
  return samples
    .filter((s) => Number.isFinite(s?.p) && Number.isFinite(s?.d))
    .map((s) => ({
      x: Math.min(1, Math.max(0, s.p)) * width,
      y: height / 2 + (Math.min(scale, Math.max(-scale, s.d)) / scale) * (height / 2 - 2),
    }));
}

export const pointsToPolyline = (points) =>
  points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');

/**
 * Fill the final sector from the lap time when every earlier sector is
 * known (the last sector completes at the line, after the HUD's last
 * pre-crossing snapshot). Returns a new array; never mutates input.
 */
export function completeSectors(sectorsMs, lapTimeMs) {
  const out = Array.isArray(sectorsMs) ? [...sectorsMs] : [];
  if (!out.length || !Number.isFinite(lapTimeMs)) return out;
  const last = out.length - 1;
  if (finiteMs(out[last]) !== null) return out;
  let sum = 0;
  for (let i = 0; i < last; i++) {
    if (finiteMs(out[i]) === null) return out;
    sum += out[i];
  }
  const rest = lapTimeMs - sum;
  if (rest > 0) out[last] = rest;
  return out;
}

/**
 * Sector chip tone for the splash: purple = session-fastest lap + sector
 * improved own best, green = improved/no prior best sector, yellow =
 * slower than (or equal to) own best sector, invalid/grey otherwise.
 * (Session sector bests are not supplied by the director; purple is the
 * fastestLap approximation the timing panel already uses.)
 */
export function classifySector(sectorMs, bestSectorMs, { valid = true, fastestLap = false } = {}) {
  if (!valid) return finiteMs(sectorMs) !== null ? 'invalid' : 'grey';
  if (finiteMs(sectorMs) === null) return 'grey';
  const best = finiteMs(bestSectorMs);
  if (best === null || sectorMs < best - 0.5) return fastestLap ? 'purple' : 'green';
  return 'yellow';
}

/**
 * Pure lap-end splash model. deltaMs is vs the best lap *before* this lap
 * (negative = beat it); null when there was no prior best.
 */
export function lapSplashModel({
  lap = null, lapTimeMs = null, deltaMs = null, sectorsMs = [],
  bestSectorsMs = [], valid = true, fastestLap = false,
} = {}) {
  const isBest = valid && finiteMs(lapTimeMs) !== null &&
    (deltaMs === null || deltaMs < -0.5);
  const tone = !valid ? 'invalid' : fastestLap && isBest ? 'session'
    : isBest ? 'best' : 'normal';
  const title = !valid ? 'Lap Invalid'
    : tone === 'session' ? 'Session Best'
    : tone === 'best' ? 'Personal Best'
    : lap != null ? `Lap ${lap}` : 'Lap Complete';
  const sectors = completeSectors(sectorsMs, lapTimeMs).map((t, i) => ({
    label: `S${i + 1}`,
    timeText: finiteMs(t) !== null ? formatLapMs(t).replace(/^0:/, '') : '--.---',
    tone: classifySector(t, bestSectorsMs?.[i], { valid, fastestLap: tone === 'session' }),
  }));
  return {
    title, tone, isBest, valid: !!valid,
    lapTimeText: formatLapMs(lapTimeMs),
    deltaText: !valid ? 'Invalid — no credit'
      : deltaMs === null || !Number.isFinite(deltaMs) ? 'First timed lap'
      : `${formatDeltaMs(deltaMs)} vs Best`,
    deltaTone: !valid ? 'invalid'
      : deltaMs === null || !Number.isFinite(deltaMs) || Math.abs(deltaMs) < 30 ? 'even'
      : deltaMs < 0 ? 'faster' : 'slower',
    sectors,
    note: !valid ? 'Track limits / invalid lap' : '',
  };
}

/** Splash fade: 1 during hold, linear to 0 over fade, then 0. */
export function splashOpacity(ageMs, holdMs = 3500, fadeMs = 600) {
  if (!Number.isFinite(ageMs) || ageMs < 0) return 0;
  if (ageMs <= holdMs) return 1;
  if (fadeMs <= 0 || ageMs >= holdMs + fadeMs) return 0;
  return 1 - (ageMs - holdMs) / fadeMs;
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
  const invalidTag = document.createElement('span');
  invalidTag.className = 'wac-delta-invalid-tag';
  invalidTag.textContent = '✕ Invalid lap';
  head.append(label, invalidTag, num);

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

  // PB trace: delta (y, faster up) vs lap distance (x), ghost = last lap.
  const traceWrap = document.createElement('div');
  traceWrap.className = 'wac-delta-trace';
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 392 44');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const mkSvg = (tag, cls) => {
    const el = document.createElementNS(SVGNS, tag);
    el.setAttribute('class', cls);
    svg.append(el);
    return el;
  };
  const sectorLines = mkSvg('g', 'wac-trace-sectors');
  const zeroLine = mkSvg('line', 'wac-trace-zero');
  zeroLine.setAttribute('x1', '0'); zeroLine.setAttribute('x2', '392');
  zeroLine.setAttribute('y1', '22'); zeroLine.setAttribute('y2', '22');
  const ghostLine = mkSvg('polyline', 'wac-trace-ghost');
  const traceLine = mkSvg('polyline', 'wac-trace-line');
  const traceDot = mkSvg('circle', 'wac-trace-dot');
  traceDot.setAttribute('r', '3');
  const traceCap = document.createElement('div');
  traceCap.className = 'wac-delta-trace-cap';
  const modeCap = document.createElement('span');
  modeCap.className = 'wac-delta-modes';
  const scaleCap = document.createElement('span');
  traceCap.append(modeCap, scaleCap);
  traceWrap.append(svg, traceCap);

  // Lap-end splash (lap time, delta vs prior best, sector chips, fade).
  const splash = document.createElement('div');
  splash.className = 'wac-lap-splash';
  splash.setAttribute('aria-live', 'polite');
  const splashTitle = document.createElement('div'); splashTitle.className = 'wac-splash-title';
  const splashTime = document.createElement('div'); splashTime.className = 'wac-splash-time';
  const splashDelta = document.createElement('div'); splashDelta.className = 'wac-splash-delta';
  const splashSectors = document.createElement('div'); splashSectors.className = 'wac-splash-sectors';
  const splashNote = document.createElement('div'); splashNote.className = 'wac-splash-note';
  splash.append(splashTitle, splashTime, splashDelta, splashSectors, splashNote);

  element.append(head, track, scale, traceWrap, splash);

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
  // Reference cycling / trace / splash state (lapInfo-driven; inert without it).
  let mode = 'best'; // chosen mode; effective mode may fall back (no ref yet)
  let refs = { bestMs: null, lastMs: null, sessionMs: null };
  let hasLap = false;
  let trace = []; // current lap samples {p,d,e} vs best
  let ghost = []; // previous lap's trace
  let ghostBestMs = null; // best the ghost was measured against
  let lastTraceSig = '';
  let lastModeCap = '';
  let prevCompleted = null;
  let prevLapNo = null;
  let prevBestMs = null; // best before the lap in progress (splash delta)
  let lapStartBestSectors = [];
  let sectorSnapshot = []; // sectors completed so far this lap
  let sectorCountSeen = 0;
  let splashTimer = 0;
  let splashHideTimer = 0;
  let splashOn = false;


  // --- reference modes / trace / splash -----------------------------------
  const effMode = () => effectiveDeltaMode(mode, refs);
  const effRefMs = () => referenceMsForMode(effMode(), refs);
  const convertSample = (sm, againstBestMs = refs.bestMs) =>
    (effMode() === 'best' ? sm : {
      ...sm,
      d: convertDeltaMs(sm.d, {
        elapsedMs: sm.e, bestMs: againstBestMs, refMs: effRefMs(), progress: sm.p,
      }),
    });

  function drawTrace(force = false) {
    if (!hasLap) return;
    const sig = `${trace.length}|${ghost.length}|${effMode()}|${effRefMs()}|${invalid}`;
    if (!force && sig === lastTraceSig) return;
    lastTraceSig = sig;
    const cur = trace.map(convertSample);
    const old = ghost.map((sm) => convertSample(sm, ghostBestMs ?? refs.bestMs));
    const scaleMs = traceScaleMs(cur, old);
    const curPts = tracePoints(cur, { scaleMs });
    traceLine.setAttribute('points', pointsToPolyline(curPts));
    ghostLine.setAttribute('points',
      pointsToPolyline(tracePoints(old, { scaleMs })));
    const dot = curPts[curPts.length - 1];
    traceDot.style.display = dot ? '' : 'none';
    if (dot) {
      traceDot.setAttribute('cx', dot.x.toFixed(1));
      traceDot.setAttribute('cy', dot.y.toFixed(1));
    }
    scaleCap.textContent = `±${(scaleMs / 1000).toFixed(1)}s · distance →`;
    const capSig = effMode();
    if (capSig !== lastModeCap) {
      lastModeCap = capSig;
      modeCap.replaceChildren();
      DELTA_MODES.forEach((m, i) => {
        if (i) modeCap.append(document.createTextNode(' · '));
        const el = document.createElement(m === effMode() ? 'b' : 'span');
        el.textContent = DELTA_MODE_LABELS[m];
        modeCap.append(el);
      });
      modeCap.append(document.createTextNode(' — T cycles'));
    }
  }

  function showSplash(model, holdMs = 3500) {
    splashTitle.textContent = model.title;
    splashTime.textContent = model.lapTimeText;
    splashDelta.textContent = model.deltaText;
    splashDelta.className = `wac-splash-delta is-${model.deltaTone}`;
    splashNote.textContent = model.note || '';
    splashNote.style.display = model.note ? '' : 'none';
    splashSectors.replaceChildren();
    for (const sec of model.sectors || []) {
      const chip = document.createElement('span');
      chip.className = `wac-splash-sector tone-${sec.tone}`;
      chip.textContent = `${sec.label} ${sec.timeText}`;
      splashSectors.append(chip);
    }
    splash.className = `wac-lap-splash tone-${model.tone} is-in`;
    splashOn = true;
    element.classList.toggle('is-splash-only', !visible);
    clearTimeout(splashTimer); clearTimeout(splashHideTimer);
    const hold = reducedMotion ? Math.min(holdMs, 2500) : holdMs;
    splashTimer = setTimeout(() => { // fade out (CSS .45s), then release box
      splash.classList.remove('is-in');
      splashHideTimer = setTimeout(() => {
        splashOn = false;
        element.classList.remove('is-splash-only');
      }, 500);
    }, hold);
  }

  function cycleMode(dir = 1) {
    mode = nextDeltaMode(mode, hasLap ? refs : null, dir);
    if (hasLap) reference = deltaModeLabel(effMode(), refs);
    lastTraceSig = '';
    if (visible) { render(); drawTrace(true); }
    else if (hasLap) {
      showSplash({
        title: 'Delta Reference', tone: 'normal',
        lapTimeText: formatLapMs(effRefMs()),
        deltaText: `${DELTA_MODE_LABELS[effMode()]} · T cycles Best / Last / Session`,
        deltaTone: 'even', sectors: [], note: '',
      }, 1400);
    }
    return mode;
  }

  const onCycleKey = (e) => {
    if (!mounted || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code !== DELTA_CYCLE_KEY) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName || ''))) return;
    cycleMode(e.shiftKey ? -1 : 1);
  };
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', onCycleKey);
  }

  // Consume director lapInfo: refs, trace samples, lap-end splash.
  // Runs even when delta is null (invalid first lap still splashes).
  function processLap(lap, deltaBestMs) {
    if (!lap || typeof lap !== 'object') return;
    hasLap = true;
    element.classList.add('has-trace');
    refs = {
      bestMs: finiteMs(lap.bestLapMs ?? lap.bestMs),
      lastMs: finiteMs(lap.lastLapMs ?? lap.lastMs),
      sessionMs: finiteMs(lap.sessionBestLapMs ?? lap.sessionMs),
    };
    const sectorCount = Math.max(1, Math.round(
      lap.sectorCount || lap.bestSectorsMs?.length ||
      lap.currentSectorsMs?.length || 3));
    if (sectorCount !== sectorCountSeen) {
      sectorCountSeen = sectorCount;
      sectorLines.replaceChildren();
      for (let i = 1; i < sectorCount; i++) {
        const line = document.createElementNS(SVGNS, 'line');
        line.setAttribute('class', 'wac-trace-sector');
        const x = (i / sectorCount) * 392;
        line.setAttribute('x1', x); line.setAttribute('x2', x);
        line.setAttribute('y1', '0'); line.setAttribute('y2', '44');
        sectorLines.append(line);
      }
    }
    const completed = Number.isFinite(+lap.completedLaps) && lap.completedLaps != null
      ? Math.round(+lap.completedLaps) : null;
    const lastLapMs = finiteMs(lap.lastLapMs ?? lap.lastMs);
    if (prevCompleted === null) {
      prevBestMs = refs.bestMs;
      lapStartBestSectors = [...(lap.bestSectorsMs || [])];
    } else if (completed !== null && completed > prevCompleted && lastLapMs !== null) {
      const sectors = [...sectorSnapshot];
      while (sectors.length < sectorCount) sectors.push(null);
      showSplash(lapSplashModel({
        lap: completed, lapTimeMs: lastLapMs,
        deltaMs: prevBestMs !== null ? lastLapMs - prevBestMs : null,
        sectorsMs: sectors, bestSectorsMs: lapStartBestSectors,
        valid: lap.lastLapValid !== false, fastestLap: !!lap.fastestLap,
      }));
      ghost = trace; ghostBestMs = prevBestMs; trace = []; sectorSnapshot = [];
      lapStartBestSectors = [...(lap.bestSectorsMs || [])];
      prevBestMs = refs.bestMs;
      lastTraceSig = '';
    }
    if (completed !== null) prevCompleted = completed;
    (lap.currentSectorsMs || []).forEach((v, i) => {
      if (finiteMs(v) !== null) sectorSnapshot[i] = +v;
    });
    const progress = lap.progress != null && Number.isFinite(+lap.progress)
      ? ((+lap.progress % 1) + 1) % 1 : null;
    if (progress !== null && Number.isFinite(deltaBestMs) &&
        !lap.awaitingStart && !lap.outLap) {
      if (appendTraceSample(trace, {
        p: progress, d: deltaBestMs, e: lap.currentLapMs,
      })) lastTraceSig = '';
    }
  }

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
    // Invalid state is the red pill in the head; label keeps the reference.
    const labelText = `Delta · ${reference}${invalid ? '' : paceTag}`;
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
    drawTrace();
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
     *   reference: label for the reference trace (default 'Best');
     *   lap: director lapInfo — enables trace graph, T-key cycling
     *     (best/last/session-best; deltaMs is vs best and is converted),
     *     lap-end splash. Flat lap fields on opts work too.
     */
    update(deltaMs, opts) {
      if (!mounted) return;
      const o = opts && typeof opts === 'object' ? opts : null;
      const outLap = !!(o && (o.outLap || o.outlap || o.hidden));
      // Lap context first: splash/trace must land even when delta is null
      // (invalid first lap) or the bar is about to hide.
      const lapCtx = o?.lap || (o && ['bestLapMs', 'lastLapMs', 'sessionBestLapMs',
        'completedLaps', 'progress', 'currentSectorsMs'].some((k) => k in o) ? o : null);
      processLap(lapCtx, Number.isFinite(deltaMs) ? deltaMs : null);
      if (outLap || deltaMs == null || !Number.isFinite(deltaMs)) {
        invalid = !!(o && o.invalid);
        element.classList.toggle('is-invalid', invalid);
        element.classList.toggle('is-splash-only', splashOn);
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
      // With lapInfo the T-key mode owns the label; else caller's reference.
      reference = hasLap && effRefMs() !== null
        ? deltaModeLabel(effMode(), refs) : (ref || 'Best');
      // deltaMs arrives vs best; convert when cycling to last/session.
      const lap = lapCtx;
      const displayMs = hasLap && effMode() !== 'best'
        ? convertDeltaMs(deltaMs, {
          elapsedMs: lap?.currentLapMs, bestMs: refs.bestMs,
          refMs: effRefMs(), progress: lap?.progress,
        })
        : deltaMs;
      // Discontinuity (crossing the line onto a new reference, teleport,
      // long stall): snap rather than sweep through misleading values.
      const jump = visible && Math.abs(displayMs - target) > SNAP_MS;
      target = displayMs;
      if (!visible) {
        // Reappearing: snap to the true value instead of sweeping from a
        // stale one, then fade in.
        visible = true;
        shown = target;
        element.classList.remove('is-splash-only');
        render();
        element.classList.remove('is-hidden');
      } else { // render() is change-cached; pacing/label must land live
        if (jump) shown = target;
        render(); // label/invalid state must land even when settled
      }
      ensureLoop();
    },

    /** Cycle delta reference best -> last -> session-best (T key). */
    cycleMode,
    get mode() { return effMode(); },

    unmount() {
      if (!mounted) return;
      mounted = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      clearTimeout(splashTimer); clearTimeout(splashHideTimer);
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('keydown', onCycleKey);
      }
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
