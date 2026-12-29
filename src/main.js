// WEB-AC entry point (B10 integration).
// Boots the Game, surfaces failures visibly (fatal boot panel + non-fatal
// error toasts) instead of leaving a silent black screen.
import { Game } from './core/game.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');
const boot = document.getElementById('boot');

let fatalShown = false;

// --- Non-fatal error toast -------------------------------------------------
// Installed first so runtime failures after boot are visible, not silent.
let toastEl = null;
let toastTimer = 0;
let lastToastMsg = '';

function showToast(message) {
  if (fatalShown || !message || message === lastToastMsg) return;
  lastToastMsg = message;
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.setAttribute('role', 'alert');
    toastEl.style.cssText =
      'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9999;' +
      'max-width:min(640px,92vw);display:flex;gap:12px;align-items:flex-start;' +
      'background:rgba(20,8,8,.94);color:#ffd9d4;border:1px solid #e10600;' +
      'padding:10px 14px;font:13px/1.45 system-ui,sans-serif;' +
      'box-shadow:0 8px 30px rgba(0,0,0,.6)';
    const text = document.createElement('span');
    text.style.cssText = 'flex:1;word-break:break-word';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '✕';
    close.setAttribute('aria-label', 'Dismiss error');
    close.style.cssText =
      'background:none;border:0;color:inherit;font-size:14px;cursor:pointer;padding:0 2px';
    close.addEventListener('click', hideToast);
    toastEl.append(text, close);
    document.body.append(toastEl);
  }
  toastEl.firstChild.textContent = `⚠ ${message}`;
  toastEl.style.display = 'flex';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 15000);
}

function hideToast() {
  if (toastEl) toastEl.style.display = 'none';
  lastToastMsg = '';
}

window.addEventListener('error', (e) => {
  console.error(e.error ?? e.message);
  showToast(e.message || 'Unexpected error — see console for details.');
});
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  const r = e.reason;
  showToast((r && r.message) || String(r || 'Unhandled promise rejection'));
});

// --- Fatal boot error panel ------------------------------------------------
function showFatal(err) {
  fatalShown = true;
  hideToast();
  console.error('[web-ac] failed to start:', err);
  const host = boot ?? document.body.appendChild(document.createElement('div'));
  if (!boot) {
    host.style.cssText =
      'position:fixed;inset:0;display:flex;flex-direction:column;gap:14px;' +
      'align-items:center;justify-content:center;background:#0b0b0d;z-index:50;' +
      'color:#f2f2f2;font-family:system-ui,sans-serif;text-align:center;padding:24px';
  }
  host.replaceChildren();
  const title = document.createElement('div');
  title.textContent = 'WEB-AC failed to start';
  title.style.cssText = 'font-size:26px;font-weight:800;font-style:italic';
  const msg = document.createElement('div');
  msg.textContent = (err && err.message) || String(err);
  msg.style.cssText =
    'max-width:min(560px,90vw);opacity:.85;font-size:14px;line-height:1.5;word-break:break-word';
  const hint = document.createElement('div');
  hint.textContent = 'Check the browser console for details, then reload.';
  hint.style.cssText = 'opacity:.55;font-size:12px;letter-spacing:.08em;text-transform:uppercase';
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'Reload';
  reload.style.cssText =
    'background:#e10600;color:#fff;border:0;padding:10px 28px;font-size:15px;' +
    'font-weight:700;font-style:italic;letter-spacing:.06em;cursor:pointer';
  reload.addEventListener('click', () => location.reload());
  host.append(title, msg, hint, reload);
}

// --- WebGL availability (throwaway canvas: never steal the game canvas's
// context, which Three.js must create with its own attributes) --------------
function assertWebGL() {
  let gl = null;
  try {
    const probe = document.createElement('canvas');
    gl = probe.getContext('webgl2') || probe.getContext('webgl');
  } catch { /* fall through to the throw below */ }
  if (!gl) {
    throw new Error(
      'WebGL is unavailable in this browser, so the 3D simulator cannot run. ' +
      'Try a recent Chrome, Edge, Firefox or Safari with hardware acceleration enabled.');
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}

// --- Boot ------------------------------------------------------------------
try {
  if (!canvas || !uiRoot) throw new Error('Page is missing #game-canvas or #ui-root.');
  assertWebGL();

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    console.error('[web-ac] WebGL context lost');
    showToast('Graphics context lost — reload the page if the view does not recover.');
  });

  const game = new Game(canvas, uiRoot);
  window.__webac = game; // QA / debugging handle

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    // Pause only mid-race when the game exposes its state; if it doesn't,
    // pause() is expected to no-op outside a race.
    const state = game.state ?? game.phase ?? game.mode;
    if (state === undefined || state === 'race' || state === 'countdown') {
      try { game.pause?.(); } catch (err) { console.error(err); }
    }
  });

  await game.start();
  boot?.remove();
} catch (err) {
  showFatal(err);
}
