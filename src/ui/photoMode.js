// photoMode.js — WEB-AC photo mode overlay (B9-3, Camera/PhotoMode).
//
// DOM only; no three.js import. The camera is manipulated through its plain
// position / quaternion / fov fields, so any THREE.PerspectiveCamera works.
//
//   mount(rootEl, game) -> { unmount(), update(dt) }
//   unmount()           -> tears down the current instance, if any
//
// Game API used (all optional / defensive):
//   game.cameraRig?.camera        camera to fly (transform stored + restored)
//   game.renderer?.domElement     canvas captured to PNG
//   game.pause?.() / resume?.()   paused on mount; resumed on self-exit
//                                 (when exit goes through game.exitPhoto?.(),
//                                 the game owns resuming, so we don't double it)
//   game.settings                 defaults read; photo* keys written back
//   game.exitPhoto?.()            Esc / F8 / Exit button
//   game.photoState               optional shared state object, kept in sync
//   game.renderOnce?.()           called synchronously right before capture
//                                 (and per-frame by our fallback loop, below)
//
// Capture caveat: canvas.toDataURL only sees the drawing buffer. If the
// renderer was created without preserveDrawingBuffer, the buffer is cleared
// after compositing, so renderOnce() MUST render in the same task immediately
// before toDataURL — which is exactly what capture() does (no await between).
// If renderOnce is missing and the buffer is not preserved, the PNG may be
// blank; we warn in the status line when the result looks suspiciously small.
// Grid / letterbox / panel are DOM and never appear in the captured PNG.
//
// Free-fly: WASD move, Q/E down/up, Shift fast, mouse-drag on the overlay
// background looks around, wheel adjusts fly speed. Movement is driven by
// update(dt) when the game calls it; if the game loop is fully paused and
// stops calling update, an internal rAF fallback steps the camera and calls
// game.renderOnce?.() so flying still works. The fallback stands down
// whenever an external update arrived within the last 120 ms.

const STYLE = `
.wapm-root{position:fixed;inset:0;z-index:80;overflow:hidden;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f2f3f5;
  cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.wapm-root.wapm-dragging{cursor:grabbing}
.wapm-grid{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .18s;
  background:
   linear-gradient(to right,transparent calc(33.333% - 1px),rgba(255,255,255,.45) 33.333%,transparent calc(33.333% + 1px)),
   linear-gradient(to right,transparent calc(66.666% - 1px),rgba(255,255,255,.45) 66.666%,transparent calc(66.666% + 1px)),
   linear-gradient(to bottom,transparent calc(33.333% - 1px),rgba(255,255,255,.45) 33.333%,transparent calc(33.333% + 1px)),
   linear-gradient(to bottom,transparent calc(66.666% - 1px),rgba(255,255,255,.45) 66.666%,transparent calc(66.666% + 1px))}
.wapm-grid.wapm-on{opacity:1}
.wapm-bar{position:absolute;left:0;right:0;height:0;background:#000;pointer-events:none;
  transition:height .28s ease;z-index:2}
.wapm-bar-top{top:0}.wapm-bar-bottom{bottom:0}
.wapm-root.wapm-letterbox .wapm-bar{height:11vh}
.wapm-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:5}
.wapm-flash.wapm-go{animation:wapm-flash .32s ease-out}
@keyframes wapm-flash{0%{opacity:.85}100%{opacity:0}}
.wapm-hint{position:absolute;left:18px;bottom:18px;z-index:4;pointer-events:none;
  background:rgba(10,11,14,.62);border:1px solid rgba(255,255,255,.14);border-radius:10px;
  padding:10px 14px;font-size:12.5px;line-height:1.65;letter-spacing:.02em;backdrop-filter:blur(6px)}
.wapm-hint b{color:#fff;font-weight:650}
.wapm-hint .wapm-key{display:inline-block;min-width:18px;text-align:center;padding:0 5px;margin:0 1px;
  border:1px solid rgba(255,255,255,.35);border-bottom-width:2px;border-radius:4px;
  background:rgba(255,255,255,.08);font-size:11px;font-weight:650;color:#fff}
.wapm-panel{position:absolute;top:18px;right:18px;z-index:6;width:264px;max-width:calc(100vw - 36px);
  background:rgba(13,14,18,.86);border:1px solid rgba(255,255,255,.14);border-radius:14px;
  padding:16px 16px 13px;backdrop-filter:blur(10px);box-shadow:0 14px 44px rgba(0,0,0,.5);
  cursor:default}
.wapm-panel h2{margin:0 0 2px;font-size:15px;letter-spacing:.22em;font-weight:750}
.wapm-panel h2 span{color:#e10600}
.wapm-sub{margin:0 0 13px;font-size:11.5px;color:#a7adb8;letter-spacing:.04em}
.wapm-row{margin:0 0 11px}
.wapm-row label{display:flex;justify-content:space-between;font-size:12px;color:#c9ced8;
  letter-spacing:.06em;text-transform:uppercase;margin-bottom:5px}
.wapm-row label output{color:#fff;font-variant-numeric:tabular-nums;text-transform:none;letter-spacing:0}
.wapm-row input[type=range]{width:100%;accent-color:#e10600;height:22px;margin:0;cursor:pointer}
.wapm-toggles{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:2px 0 12px}
.wapm-btn{appearance:none;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);
  color:#dfe3ea;border-radius:8px;padding:8px 6px;font-size:12px;font-weight:600;letter-spacing:.03em;
  cursor:pointer;font-family:inherit;transition:background .15s,border-color .15s,color .15s}
.wapm-btn:hover{background:rgba(255,255,255,.13)}
.wapm-btn:focus-visible,.wapm-capture:focus-visible,.wapm-show:focus-visible{
  outline:2px solid #fff;outline-offset:2px}
.wapm-btn[aria-pressed=true]{background:rgba(225,6,0,.2);border-color:rgba(225,6,0,.75);color:#fff}
.wapm-capture{width:100%;appearance:none;border:0;border-radius:9px;padding:11px 6px;cursor:pointer;
  background:#e10600;color:#fff;font-size:13.5px;font-weight:750;letter-spacing:.14em;font-family:inherit}
.wapm-capture:hover{background:#f51d14}
.wapm-capture:active{transform:translateY(1px)}
.wapm-exit{width:100%;margin-top:7px}
.wapm-status{min-height:16px;margin:9px 0 0;font-size:11.5px;line-height:1.45;color:#a7adb8}
.wapm-status a{color:#fff;font-weight:650}
.wapm-pos{margin:7px 0 0;font-size:11px;color:#7d8492;font-variant-numeric:tabular-nums}
.wapm-show{position:absolute;right:14px;bottom:14px;z-index:6;display:none;appearance:none;
  border:1px solid rgba(255,255,255,.25);background:rgba(10,11,14,.55);color:#fff;border-radius:999px;
  padding:6px 13px;font-size:11.5px;font-weight:650;letter-spacing:.06em;cursor:pointer;font-family:inherit}
.wapm-root.wapm-ui-hidden .wapm-panel,.wapm-root.wapm-ui-hidden .wapm-hint{display:none}
.wapm-root.wapm-ui-hidden .wapm-show{display:block}
@media (max-width:640px){.wapm-hint{display:none}.wapm-panel{top:10px;right:10px;width:228px}}
`;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

let current = null;

export function mount(rootEl, game = {}) {
  if (current) current.unmount();
  game = game || {};
  const root = rootEl && rootEl.appendChild ? rootEl : document.body;
  const settings = (game.settings && typeof game.settings === 'object') ? game.settings : {};
  const photoState = (game.photoState && typeof game.photoState === 'object') ? game.photoState : null;
  const cam = () => {
    try { return game.cameraRig?.camera || game.camera || null; } catch { return null; }
  };

  // ---- state -------------------------------------------------------------
  let active = true;
  let exitingViaGame = false;
  let pausedByUs = false;
  const pos = { x: 0, y: 2, z: 0 };
  let yaw = 0, pitch = 0;                       // radians; pitch + = look up
  let roll = clamp(Number(photoState?.roll ?? settings.photoRoll ?? 0) || 0, -60, 60); // degrees
  let fov = clamp(Number(photoState?.fov ?? settings.photoFov ?? settings.fov ?? cam()?.fov ?? 60) || 60, 20, 120);
  let flySpeed = clamp(Number(settings.photoFlySpeed) || 14, 1, 80); // m/s
  let gridOn = !!(photoState?.grid ?? settings.photoGrid);
  let letterboxOn = !!(photoState?.letterbox ?? settings.photoLetterbox);
  let uiHidden = false;
  const keys = new Set();
  let saved = null;                             // camera transform to restore

  // ---- camera snapshot / orientation --------------------------------------
  function snapshotCamera() {
    const c = cam();
    if (!c) return;
    saved = {
      x: c.position?.x ?? 0, y: c.position?.y ?? 0, z: c.position?.z ?? 0,
      fov: typeof c.fov === 'number' ? c.fov : null,
      quat: c.quaternion ? { x: c.quaternion.x, y: c.quaternion.y, z: c.quaternion.z, w: c.quaternion.w } : null,
      rot: c.rotation ? { x: c.rotation.x, y: c.rotation.y, z: c.rotation.z, order: c.rotation.order } : null,
      up: c.up ? { x: c.up.x, y: c.up.y, z: c.up.z } : null,
    };
    pos.x = saved.x; pos.y = saved.y; pos.z = saved.z;
    if (saved.fov != null && photoState?.fov == null && settings.photoFov == null) fov = clamp(saved.fov, 20, 120);
    // Derive yaw/pitch from the current forward vector.
    const f = forwardOf(c);
    if (f) {
      yaw = Math.atan2(-f.x, -f.z);
      pitch = Math.asin(clamp(f.y, -1, 1));
    } else if (c.rotation) {
      yaw = c.rotation.y || 0;
      pitch = c.rotation.x || 0;
    }
  }

  function forwardOf(c) {
    try {
      if (typeof c.getWorldDirection === 'function') {
        const v = {
          x: 0, y: 0, z: -1,
          set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
          normalize() {
            const l = Math.hypot(this.x, this.y, this.z) || 1;
            this.x /= l; this.y /= l; this.z /= l; return this;
          },
        };
        c.getWorldDirection(v);
        if ([v.x, v.y, v.z].every(Number.isFinite)) return v;
      }
    } catch { /* fall through */ }
    const q = c.quaternion;
    if (q && [q.x, q.y, q.z, q.w].every(Number.isFinite)) {
      // Rotate (0,0,-1) by q.
      const { x, y, z, w } = q;
      return {
        x: -2 * (x * z + w * y),
        y: -2 * (y * z - w * x),
        z: -(1 - 2 * (x * x + y * y)),
      };
    }
    return null;
  }

  // q = qYaw(Y) * qPitch(X) * qRoll(Z)
  function orientationQuat() {
    const sy = Math.sin(yaw / 2), cy = Math.cos(yaw / 2);
    const sp = Math.sin(pitch / 2), cp = Math.cos(pitch / 2);
    const sr = Math.sin((roll * RAD) / 2), cr = Math.cos((roll * RAD) / 2);
    const mul = (a, b) => ({
      x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
      y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
      z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
      w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    });
    return mul(mul({ x: 0, y: sy, z: 0, w: cy }, { x: sp, y: 0, z: 0, w: cp }),
               { x: 0, y: 0, z: sr, w: cr });
  }

  function applyCamera() {
    const c = cam();
    if (!c) return;
    try {
      if (c.position) {
        if (typeof c.position.set === 'function') c.position.set(pos.x, pos.y, pos.z);
        else { c.position.x = pos.x; c.position.y = pos.y; c.position.z = pos.z; }
      }
      if (c.quaternion && typeof c.quaternion.set === 'function') {
        const q = orientationQuat();
        c.quaternion.set(q.x, q.y, q.z, q.w);
      } else if (c.rotation) {
        if ('order' in c.rotation) c.rotation.order = 'YXZ';
        if (typeof c.rotation.set === 'function') c.rotation.set(pitch, yaw, roll * RAD);
        else { c.rotation.x = pitch; c.rotation.y = yaw; c.rotation.z = roll * RAD; }
      }
      if (typeof c.fov === 'number' && Math.abs(c.fov - fov) > 1e-6) {
        c.fov = fov;
        c.updateProjectionMatrix?.();
      }
      c.updateMatrixWorld?.();
    } catch { /* camera vanished mid-flight; panel still works */ }
  }

  function restoreCamera() {
    const c = cam();
    if (!c || !saved) return;
    try {
      if (c.position) {
        if (typeof c.position.set === 'function') c.position.set(saved.x, saved.y, saved.z);
        else { c.position.x = saved.x; c.position.y = saved.y; c.position.z = saved.z; }
      }
      if (saved.quat && c.quaternion?.set) c.quaternion.set(saved.quat.x, saved.quat.y, saved.quat.z, saved.quat.w);
      else if (saved.rot && c.rotation) {
        if (saved.rot.order && 'order' in c.rotation) c.rotation.order = saved.rot.order;
        if (typeof c.rotation.set === 'function') c.rotation.set(saved.rot.x, saved.rot.y, saved.rot.z);
        else { c.rotation.x = saved.rot.x; c.rotation.y = saved.rot.y; c.rotation.z = saved.rot.z; }
      }
      if (saved.up && c.up?.set) c.up.set(saved.up.x, saved.up.y, saved.up.z);
      if (saved.fov != null && typeof c.fov === 'number') {
        c.fov = saved.fov;
        c.updateProjectionMatrix?.();
      }
      c.updateMatrixWorld?.();
    } catch { /* ignore */ }
  }

  // ---- DOM -----------------------------------------------------------------
  const styleEl = document.createElement('style');
  styleEl.dataset.webacPhotoMode = '1';
  styleEl.textContent = STYLE;

  const el = document.createElement('div');
  el.className = 'wapm-root';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Photo mode');
  el.innerHTML = `
    <div class="wapm-grid" aria-hidden="true"></div>
    <div class="wapm-bar wapm-bar-top" aria-hidden="true"></div>
    <div class="wapm-bar wapm-bar-bottom" aria-hidden="true"></div>
    <div class="wapm-flash" aria-hidden="true"></div>
    <div class="wapm-hint">
      <b>Free camera</b> — drag to look, scroll for speed<br>
      <span class="wapm-key">W</span><span class="wapm-key">A</span><span class="wapm-key">S</span><span class="wapm-key">D</span> fly
      <span class="wapm-key">Q</span>/<span class="wapm-key">E</span> down/up
      <span class="wapm-key">Shift</span> fast<br>
      <span class="wapm-key">G</span> grid <span class="wapm-key">L</span> letterbox
      <span class="wapm-key">H</span> hide UI <span class="wapm-key">P</span> capture
      <span class="wapm-key">R</span> reset <span class="wapm-key">Esc</span> exit
    </div>
    <div class="wapm-panel">
      <h2>PHOTO <span>MODE</span></h2>
      <p class="wapm-sub">Free camera — the race is paused.</p>
      <div class="wapm-row">
        <label for="wapm-fov">Field of view <output id="wapm-fov-out"></output></label>
        <input id="wapm-fov" type="range" min="20" max="120" step="1" aria-label="Field of view in degrees">
      </div>
      <div class="wapm-row">
        <label for="wapm-roll">Roll <output id="wapm-roll-out"></output></label>
        <input id="wapm-roll" type="range" min="-60" max="60" step="0.5" aria-label="Camera roll in degrees">
      </div>
      <div class="wapm-toggles">
        <button type="button" class="wapm-btn" id="wapm-grid-btn" aria-pressed="false">Thirds grid</button>
        <button type="button" class="wapm-btn" id="wapm-letter-btn" aria-pressed="false">Letterbox</button>
        <button type="button" class="wapm-btn" id="wapm-hide-btn" aria-pressed="false">Hide UI</button>
        <button type="button" class="wapm-btn" id="wapm-reset-btn">Reset view</button>
      </div>
      <button type="button" class="wapm-capture" id="wapm-capture">CAPTURE PNG</button>
      <button type="button" class="wapm-btn wapm-exit" id="wapm-exit">Exit photo mode (Esc)</button>
      <p class="wapm-status" id="wapm-status" role="status" aria-live="polite"></p>
      <p class="wapm-pos" id="wapm-pos"></p>
    </div>
    <button type="button" class="wapm-show" id="wapm-show">SHOW UI (H)</button>`;

  const $ = (sel) => el.querySelector(sel);
  const gridEl = $('.wapm-grid');
  const flashEl = $('.wapm-flash');
  const panelEl = $('.wapm-panel');
  const fovInput = $('#wapm-fov'), fovOut = $('#wapm-fov-out');
  const rollInput = $('#wapm-roll'), rollOut = $('#wapm-roll-out');
  const gridBtn = $('#wapm-grid-btn'), letterBtn = $('#wapm-letter-btn');
  const hideBtn = $('#wapm-hide-btn'), resetBtn = $('#wapm-reset-btn');
  const captureBtn = $('#wapm-capture'), exitBtn = $('#wapm-exit'), showBtn = $('#wapm-show');
  const statusEl = $('#wapm-status'), posEl = $('#wapm-pos');

  function setStatus(msg, link) {
    statusEl.textContent = '';
    if (msg) statusEl.append(document.createTextNode(msg));
    if (link) {
      const a = document.createElement('a');
      a.href = link.href;
      a.download = 'webac-photo.png';
      a.textContent = link.text;
      statusEl.append(document.createTextNode(' '), a);
    }
  }

  function syncPhotoState() {
    if (!photoState) return;
    try {
      Object.assign(photoState, {
        active, fov, roll, grid: gridOn, letterbox: letterboxOn,
        position: { ...pos }, yaw, pitch,
      });
    } catch { /* read-only state object; ignore */ }
  }

  function persist() {
    try {
      settings.photoFov = fov;
      settings.photoRoll = roll;
      settings.photoGrid = gridOn;
      settings.photoLetterbox = letterboxOn;
      settings.photoFlySpeed = Math.round(flySpeed * 10) / 10;
    } catch { /* frozen settings; ignore */ }
    syncPhotoState();
  }

  function refreshControls() {
    fovInput.value = String(Math.round(fov));
    fovOut.textContent = `${Math.round(fov)}°`;
    rollInput.value = String(roll);
    rollOut.textContent = `${roll > 0 ? '+' : ''}${Number(roll.toFixed(1))}°`;
    gridEl.classList.toggle('wapm-on', gridOn);
    gridBtn.setAttribute('aria-pressed', String(gridOn));
    el.classList.toggle('wapm-letterbox', letterboxOn);
    letterBtn.setAttribute('aria-pressed', String(letterboxOn));
    el.classList.toggle('wapm-ui-hidden', uiHidden);
    hideBtn.setAttribute('aria-pressed', String(uiHidden));
  }

  let lastPosText = '';
  function refreshPos() {
    const t = `cam ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)} m · fly ${flySpeed.toFixed(0)} m/s`;
    if (t !== lastPosText) { lastPosText = t; posEl.textContent = t; }
  }

  // ---- actions --------------------------------------------------------------
  function resetView() {
    if (saved) { pos.x = saved.x; pos.y = saved.y; pos.z = saved.z; }
    roll = 0;
    // Re-derive yaw/pitch from the saved orientation's forward vector.
    if (saved?.quat) {
      const { x, y, z, w } = saved.quat;
      const f = {
        x: -2 * (x * z + w * y),
        y: -2 * (y * z - w * x),
        z: -(1 - 2 * (x * x + y * y)),
      };
      yaw = Math.atan2(-f.x, -f.z);
      pitch = Math.asin(clamp(f.y, -1, 1));
    } else if (saved?.rot) {
      yaw = saved.rot.y || 0;
      pitch = saved.rot.x || 0;
    }
    if (saved?.fov != null) fov = clamp(saved.fov, 20, 120);
    applyCamera();
    refreshControls();
    persist();
    setStatus('View reset to the camera you entered with.');
  }

  function capture() {
    const canvas = (() => {
      try { return game.renderer?.domElement || document.querySelector('canvas'); }
      catch { return document.querySelector('canvas'); }
    })();
    if (!canvas || typeof canvas.toDataURL !== 'function') {
      setStatus('No render canvas found — nothing to capture.');
      return;
    }
    applyCamera();
    let dataUrl;
    try {
      // Same task, no await in between: required when the drawing buffer is
      // not preserved (see header caveat).
      game.renderOnce?.();
      dataUrl = canvas.toDataURL('image/png');
    } catch (err) {
      setStatus(`Capture failed (${err?.name || 'error'}). The canvas may be tainted or the buffer already cleared.`);
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'webac-photo.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    flashEl.classList.remove('wapm-go');
    void flashEl.offsetWidth; // restart the animation
    flashEl.classList.add('wapm-go');
    const kb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
    if (dataUrl.length < 4000) {
      setStatus('Saved, but the image looks blank — the drawing buffer may not be preserved and renderOnce() is unavailable.',
        { href: dataUrl, text: 'Download again' });
    } else {
      setStatus(`Saved webac-photo.png (${canvas.width}×${canvas.height}, ~${kb} KB).`,
        { href: dataUrl, text: 'Download again' });
    }
  }

  function exit() {
    if (!active) return;
    if (typeof game.exitPhoto === 'function') {
      exitingViaGame = true; // game owns resuming; unmount() checks this
      try { game.exitPhoto(); } catch { /* fall through to self-unmount */ }
      if (active) api.unmount(); // game didn't tear us down; do it ourselves
    } else {
      api.unmount();
    }
  }

  // ---- movement ---------------------------------------------------------------
  function step(dt) {
    if (!active) return;
    dt = clamp(Number(dt) || 0, 0, 0.1);
    if (dt > 0 && keys.size) {
      const speed = flySpeed * ((keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 4 : 1);
      const cp = Math.cos(pitch);
      const fwd = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
      const right = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
      const move = { x: 0, y: 0, z: 0 };
      const add = (v, s) => { move.x += v.x * s; move.y += v.y * s; move.z += v.z * s; };
      if (keys.has('KeyW') || keys.has('ArrowUp')) add(fwd, 1);
      if (keys.has('KeyS') || keys.has('ArrowDown')) add(fwd, -1);
      if (keys.has('KeyD') || keys.has('ArrowRight')) add(right, 1);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) add(right, -1);
      if (keys.has('KeyE') || keys.has('Space')) move.y += 1;
      if (keys.has('KeyQ') || keys.has('KeyC')) move.y -= 1;
      const len = Math.hypot(move.x, move.y, move.z);
      if (len > 0) {
        const s = (speed * dt) / len;
        pos.x = clamp(pos.x + move.x * s, -3000, 3000);
        pos.y = clamp(pos.y + move.y * s, 0.2, 600);
        pos.z = clamp(pos.z + move.z * s, -3000, 3000);
      }
    }
    applyCamera();
    refreshPos();
    syncPhotoState();
  }

  // ---- events -------------------------------------------------------------------
  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyC',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight']);

  function onKeyDown(e) {
    if (!active) return;
    if (e.code === 'Escape' || e.code === 'F8') { e.preventDefault(); exit(); return; }
    const tag = e.target?.tagName;
    const inField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    if (MOVE_CODES.has(e.code)) {
      if (inField && e.code.startsWith('Arrow')) return; // let sliders keep arrows
      keys.add(e.code);
      if (!inField) e.preventDefault();
      return;
    }
    if (e.repeat || inField) return;
    if (e.code === 'KeyG') { gridOn = !gridOn; refreshControls(); persist(); }
    else if (e.code === 'KeyL') { letterboxOn = !letterboxOn; refreshControls(); persist(); }
    else if (e.code === 'KeyH') { uiHidden = !uiHidden; refreshControls(); }
    else if (e.code === 'KeyP') capture();
    else if (e.code === 'KeyR') resetView();
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') { flySpeed = clamp(flySpeed * 1.25, 1, 80); refreshPos(); persist(); }
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') { flySpeed = clamp(flySpeed / 1.25, 1, 80); refreshPos(); persist(); }
  }
  function onKeyUp(e) { keys.delete(e.code); }
  function onBlur() { keys.clear(); }

  // Drag on the overlay background rotates; the panel keeps its own pointer
  // events and never starts a drag.
  let dragging = null;
  function onPointerDown(e) {
    if (panelEl.contains(e.target) || showBtn.contains(e.target)) return;
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY };
    el.classList.add('wapm-dragging');
    try { el.setPointerCapture(e.pointerId); } catch { /* mouse w/o capture still tracks */ }
    e.preventDefault();
  }
  function onPointerMove(e) {
    if (!dragging || e.pointerId !== dragging.id) return;
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    dragging.x = e.clientX; dragging.y = e.clientY;
    yaw -= dx * 0.0032;
    pitch = clamp(pitch - dy * 0.0032, -1.45, 1.45);
    applyCamera();
    syncPhotoState();
  }
  function endDrag(e) {
    if (dragging && e.pointerId === dragging.id) {
      dragging = null;
      el.classList.remove('wapm-dragging');
    }
  }
  function onWheel(e) {
    if (panelEl.contains(e.target)) return;
    e.preventDefault();
    flySpeed = clamp(flySpeed * (e.deltaY < 0 ? 1.18 : 1 / 1.18), 1, 80);
    refreshPos();
    persist();
  }
  function onContextMenu(e) { e.preventDefault(); }

  fovInput.addEventListener('input', () => {
    fov = clamp(Number(fovInput.value) || 60, 20, 120);
    applyCamera(); refreshControls(); persist();
  });
  rollInput.addEventListener('input', () => {
    roll = clamp(Number(rollInput.value) || 0, -60, 60);
    applyCamera(); refreshControls(); persist();
  });
  gridBtn.addEventListener('click', () => { gridOn = !gridOn; refreshControls(); persist(); });
  letterBtn.addEventListener('click', () => { letterboxOn = !letterboxOn; refreshControls(); persist(); });
  hideBtn.addEventListener('click', () => { uiHidden = !uiHidden; refreshControls(); });
  resetBtn.addEventListener('click', resetView);
  captureBtn.addEventListener('click', capture);
  exitBtn.addEventListener('click', exit);
  showBtn.addEventListener('click', () => { uiHidden = false; refreshControls(); });

  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onBlur);

  // ---- fallback rAF (only steps when the game stops calling update) -------------
  let rafId = 0;
  let lastExternal = 0;
  let lastRaf = performance.now();
  function rafLoop(t) {
    if (!active) return;
    rafId = requestAnimationFrame(rafLoop);
    const dt = (t - lastRaf) / 1000;
    lastRaf = t;
    if (t - lastExternal > 120) {
      step(dt);
      try { game.renderOnce?.(); } catch { /* renderer gone */ }
    }
  }

  // ---- lifecycle ------------------------------------------------------------------
  const api = {
    update(dt) {
      if (!active) return;
      lastExternal = performance.now();
      step(dt);
    },
    unmount() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      keys.clear();
      restoreCamera();
      el.remove();
      styleEl.remove();
      if (current === api) current = null;
      syncPhotoState(); // active:false
      // Resume only if we paused and the game isn't handling exit itself.
      if (pausedByUs && !exitingViaGame && !photoState?.keepPaused) {
        try { game.resume?.(); } catch { /* ignore */ }
      }
      pausedByUs = false;
    },
  };

  snapshotCamera();
  root.appendChild(styleEl);
  root.appendChild(el);
  refreshControls();
  refreshPos();
  if (!cam()) setStatus('No camera available — panel works, free-fly is inactive.');
  try { game.pause?.(); pausedByUs = typeof game.pause === 'function'; } catch { pausedByUs = false; }
  applyCamera();
  persist();
  rafId = requestAnimationFrame(rafLoop);
  current = api;
  return api;
}

export function unmount() {
  if (current) current.unmount();
}
