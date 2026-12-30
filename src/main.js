// WEB-AC entry point — fast boot, visible failures, QA handle.
//
// Boot order is deliberate:
//   1. Error handlers + boot status first (nothing fails silently).
//   2. Cheap WebGL probe BEFORE importing the game graph, so a browser
//      without WebGL fails in milliseconds instead of after downloading
//      and parsing Three.js + the whole simulator.
//   3. Dynamic relative import('./core/game.js') — a failed/blocked module
//      load (404, offline, bad deploy under a subpath) lands in the fatal
//      panel instead of leaving the loading spinner up forever, which is
//      what a static import would do. All paths stay relative so the site
//      works from any subpath (e.g. GitHub Pages project sites).
//   4. Construct, expose window.__webac, start, then drop the boot screen
//      only once a frame has had a chance to paint behind it.

const bootStartedAt = performance.now();
performance.mark?.('webac:boot-start');

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');
const bootEl = document.getElementById('boot');
const bootStatusEl = bootEl?.querySelector('.sub') ?? null;

// QA/diagnostics handle, available from the very start of boot (unlike
// __webac, which only exists once the Game does). Poll `status`:
// 'probing' -> 'loading' -> 'starting' -> 'ready' | 'failed'.
const bootInfo = {
  status: 'probing',
  webgl: null, // { version: 1|2, maxTextureSize } once probed
  timingsMs: {}, // stage -> ms since this module started executing
  error: null,
};
if (!window.__webacBoot) window.__webacBoot = bootInfo; // keep first on double-load

function markStage(status) {
  bootInfo.status = status;
  bootInfo.timingsMs[status] = Math.round(performance.now() - bootStartedAt);
  performance.mark?.(`webac:${status}`);
}

function setBootStatus(text) {
  if (bootStatusEl) bootStatusEl.textContent = text;
}

let fatalShown = false;

// --- Non-fatal error toast ---------------------------------------------------
// Runtime failures after boot are visible, not silent. Deduped and
// rate-limited so a per-frame error can't churn the DOM.
let toastEl = null;
let toastTextEl = null;
let toastTimer = 0;
let lastToastMsg = '';
let lastToastAt = 0;

function showToast(message) {
  if (fatalShown || !message) return;
  const msg = String(message).slice(0, 300);
  const now = performance.now();
  if (msg === lastToastMsg && now - lastToastAt < 5000) return;
  lastToastMsg = msg;
  lastToastAt = now;
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.setAttribute('role', 'alert');
    toastEl.style.cssText =
      'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9999;' +
      'max-width:min(640px,92vw);display:flex;gap:12px;align-items:flex-start;' +
      'background:rgba(20,8,8,.94);color:#ffd9d4;border:1px solid #e10600;' +
      'padding:10px 14px;font:13px/1.45 system-ui,sans-serif;' +
      'box-shadow:0 8px 30px rgba(0,0,0,.6)';
    toastTextEl = document.createElement('span');
    toastTextEl.style.cssText = 'flex:1;word-break:break-word';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '✕';
    close.setAttribute('aria-label', 'Dismiss error');
    close.style.cssText =
      'background:none;border:0;color:inherit;font-size:14px;cursor:pointer;padding:0 2px';
    close.addEventListener('click', hideToast);
    toastEl.append(toastTextEl, close);
    document.body.append(toastEl);
  }
  toastTextEl.textContent = `⚠ ${msg}`;
  toastEl.style.display = 'flex';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 15000);
}

function hideToast() {
  if (toastEl) toastEl.style.display = 'none';
  lastToastMsg = '';
}

// Benign browser noise that should never alarm the player.
const BENIGN_ERRORS = /ResizeObserver loop|Script error\.?$/;

window.addEventListener('error', (e) => {
  const message = e.message || 'Unexpected error — see console for details.';
  console.error(e.error ?? message);
  if (!BENIGN_ERRORS.test(message)) showToast(message);
});
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  const r = e.reason;
  showToast((r && r.message) || String(r || 'Unhandled promise rejection'));
});

// --- Fatal boot error panel --------------------------------------------------
function showFatal(err) {
  if (fatalShown) return;
  fatalShown = true;
  bootInfo.error = String((err && err.message) || err);
  markStage('failed');
  hideToast();
  console.error('[web-ac] failed to start:', err);

  const host = bootEl ?? document.body.appendChild(document.createElement('div'));
  host.setAttribute('role', 'alert');
  host.setAttribute('aria-busy', 'false');
  if (!bootEl) {
    host.style.cssText =
      'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
      'background:#0b0b0d;z-index:50;color:#f2f2f2;' +
      'font-family:system-ui,sans-serif;padding:24px';
  }
  // #boot is a centring flex row, so the panel needs its own column wrapper
  // (reusing .boot-inner keeps the page's boot styling when present).
  const inner = document.createElement('div');
  inner.className = 'boot-inner';
  inner.style.cssText =
    'display:flex;flex-direction:column;gap:14px;align-items:center;text-align:center';

  const title = document.createElement('div');
  title.textContent = 'WEB-AC failed to start';
  title.style.cssText = 'font-size:26px;font-weight:800;font-style:italic';

  const msg = document.createElement('div');
  msg.textContent = bootInfo.error;
  msg.style.cssText =
    'max-width:min(560px,90vw);opacity:.85;font-size:14px;line-height:1.5;word-break:break-word';

  const hint = document.createElement('div');
  hint.textContent = 'Check your connection and the browser console, then reload.';
  hint.style.cssText = 'opacity:.55;font-size:12px;letter-spacing:.08em;text-transform:uppercase';

  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'Reload';
  reload.style.cssText =
    'background:#e10600;color:#fff;border:0;padding:10px 28px;font-size:15px;' +
    'font-weight:700;font-style:italic;letter-spacing:.06em;cursor:pointer';
  reload.addEventListener('click', () => location.reload());

  inner.append(title, msg, hint, reload);

  if (err && err.stack) {
    const details = document.createElement('details');
    details.style.cssText = 'max-width:min(560px,90vw);font-size:12px;opacity:.7;text-align:left';
    const summary = document.createElement('summary');
    summary.textContent = 'Technical details';
    summary.style.cssText = 'cursor:pointer;text-align:center';
    const pre = document.createElement('pre');
    pre.textContent = String(err.stack).slice(0, 2000);
    pre.style.cssText = 'white-space:pre-wrap;word-break:break-word;margin:8px 0 0';
    details.append(summary, pre);
    inner.append(details);
  }

  host.replaceChildren(inner);
  reload.focus({ preventScroll: true });
}

// --- WebGL probe ---------------------------------------------------------------
// Throwaway 1x1 canvases: never touch #game-canvas, whose context Three.js
// must create with its own attributes. A fresh canvas per attempt, because a
// canvas that failed one context type may refuse another. The probe context
// is released immediately so it doesn't count against the browser's limit.
function probeWebGL() {
  for (const [type, version] of [['webgl2', 2], ['webgl', 1]]) {
    let gl = null;
    try {
      const probe = document.createElement('canvas');
      probe.width = probe.height = 1;
      gl = probe.getContext(type, { failIfMajorPerformanceCaveat: false });
      if (gl) {
        return { version, maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0 };
      }
    } catch { /* try the next context type */ } finally {
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
  return null;
}

// --- Boot ----------------------------------------------------------------------
async function boot() {
  if (!canvas || !uiRoot) throw new Error('Page is missing #game-canvas or #ui-root.');

  bootInfo.webgl = probeWebGL();
  if (!bootInfo.webgl) {
    throw new Error(
      'WebGL is unavailable in this browser, so the 3D simulator cannot run. ' +
      'Try a recent Chrome, Edge, Firefox or Safari with hardware acceleration enabled.');
  }
  markStage('loading');
  setBootStatus('Loading simulator…');

  // Slow-network watchdog: warn, don't kill — a slow load may still land.
  const slowTimer = setTimeout(() => {
    if (bootInfo.status !== 'ready' && !fatalShown) {
      setBootStatus('Still loading — slow connection?');
      showToast('WEB-AC is taking a while to load. Check your connection if this persists.');
    }
  }, 15000);

  try {
    const { Game } = await import('./core/game.js');
    try {
      const { preloadAssets } = await import('./world/assetLoader.js');
      setBootStatus('Loading sky, textures & car model…');
      preloadAssets((frac, label) => { // lazy: menu first, assets stream in behind it (HDRI swaps in; report: qa/round2/drive/REPORT-boot.md)
        setBootStatus(label || `Loading assets… ${Math.round(frac * 100)}%`);
      });
    } catch (err) {
      console.warn('[web-ac] asset preload skipped', err);
    }
    markStage('starting');
    setBootStatus('Starting simulator…');

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const game = new Game(canvas, uiRoot);
    // QA / debugging handle. Configurable so tests can stub or replace it.
    Object.defineProperty(window, '__webac', {
      value: game, writable: true, configurable: true,
    });

    const pauseIfRacing = () => {
      // Prefer the game's own predicate; fall back to its state string.
      const racing = typeof game.isRacing === 'boolean'
        ? game.isRacing
        : game.state === 'race' || game.state === 'countdown';
      if (!racing) return;
      try { game.pause?.(); } catch (err) { console.error(err); }
    };

    // Tab hidden / page frozen into bfcache mid-race: pause, and stay paused
    // on return — resuming is the player's call via the pause menu, so the
    // car never lurches forward on a stale frame after switching back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') pauseIfRacing();
    });
    window.addEventListener('pagehide', pauseIfRacing);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault(); // allow restoration instead of a dead canvas
      console.error('[web-ac] WebGL context lost');
      pauseIfRacing();
      showToast('Graphics context lost — reload the page if the view does not recover.');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      console.info('[web-ac] WebGL context restored');
      hideToast();
    });

    await game.start();
    markStage('ready');

    // Drop the boot screen after the game has painted a frame behind it
    // (avoids a black flash), but never let a hidden tab's stalled rAF
    // keep it up: whichever of double-rAF / 500ms lands first wins.
    if (bootEl) {
      let removed = false;
      const removeBoot = () => { if (!removed) { removed = true; bootEl.remove(); } };
      requestAnimationFrame(() => requestAnimationFrame(removeBoot));
      setTimeout(removeBoot, 500);
    }
  } finally {
    clearTimeout(slowTimer);
  }
}

// Guard against a duplicate <script> tag booting two games on one canvas.
if (window.__webacBootStarted) {
  console.warn('[web-ac] main.js loaded twice; ignoring second boot');
} else {
  window.__webacBootStarted = true;
  boot().catch(showFatal);
}
