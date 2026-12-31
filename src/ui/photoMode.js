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
//   game.pause?.() / resume?.()   paused on mount; resumed on unmount ONLY when
//                                 the game has no exitPhoto() hook. With
//                                 game.exitPhoto?.() the game owns restoring
//                                 the previous state (race vs pause menu), so
//                                 we never call resume() and never break a
//                                 pause-entered photo session.
//   game.settings                 defaults read; photo* keys written back
//   game.exitPhoto?.()            Esc / F8 / Exit button; returns cleanly to
//                                 the previous state (race or pause menu)
//   game.photoState               optional shared state object, kept in sync
//   game.renderOnce?.()           called synchronously right before capture
//                                 (and per-frame by our fallback loop, below)
//
// Capture caveat: reading the canvas only sees the drawing buffer. If the
// renderer was created without preserveDrawingBuffer, the buffer is cleared
// after compositing, so renderOnce() MUST render in the same task immediately
// before the copy — which is exactly what capture() does (no await between
// render and drawImage into a 2D canvas; PNG encoding then runs async on
// the copy). If renderOnce is missing and the buffer is not preserved, the
// PNG may be blank; we warn when the result looks suspiciously small.
// Grid / bars / panel are DOM and never appear in the PNG (letterbox crops).
//
// Free-fly (AC F7 / CSP-flavoured): WASD/arrows move, Q/E or Z/C down/up,
// Shift fast, Alt slow (fine framing), F/V roll, [ ] field of view, drag
// looks around (sensitivity scales with FOV), wheel adjusts fly speed,
// Alt+wheel zooms. G/T thirds grid (hidden during capture), L letterbox,
// H / Ctrl+H hide UI (AC), P capture, R reset, Esc exit. Letterbox is a
// true 2.39:1 crop: the bars are sized from the viewport aspect and the
// captured PNG is cropped to match the framing (no black bars baked in).
// Capture can hotsample at 2x by briefly doubling the renderer pixel ratio,
// and applies Film Grade adjustments (warmth, contrast, vignette) only to
// the output 2D capture canvas without mutating the WebGL canvas styles.
// Movement is driven by update(dt) when the game calls it; if the game
// loop is fully paused and stops calling update, an internal rAF fallback
// steps the camera and calls game.renderOnce?.() so flying still works.
// The fallback stands down whenever an external update arrived within the
// last 120 ms.

const STYLE = `
.wapm-root{position:fixed;inset:0;z-index:80;overflow:hidden;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f2f3f5;
  cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.wapm-root.wapm-dragging{cursor:grabbing}
.wapm-grade-layer{position:absolute;inset:0;pointer-events:none;z-index:1}
.wapm-grade-contrast{backdrop-filter:contrast(100%);-webkit-backdrop-filter:contrast(100%)}
.wapm-grade-warmth{opacity:0;mix-blend-mode:soft-light}
.wapm-grade-vignette{opacity:0}
.wapm-grid{position:absolute;left:0;right:0;top:0;bottom:0;pointer-events:none;opacity:0;transition:opacity .18s;z-index:2;
  background:
   linear-gradient(to right,transparent calc(33.333% - 1px),rgba(0,0,0,.22) calc(33.333% - 1px),rgba(255,255,255,.38) 33.333%,rgba(0,0,0,.22) calc(33.333% + 1px),transparent calc(33.333% + 2px)),
   linear-gradient(to right,transparent calc(66.666% - 1px),rgba(0,0,0,.22) calc(66.666% - 1px),rgba(255,255,255,.38) 66.666%,rgba(0,0,0,.22) calc(66.666% + 1px),transparent calc(66.666% + 2px)),
   linear-gradient(to bottom,transparent calc(33.333% - 1px),rgba(0,0,0,.22) calc(33.333% - 1px),rgba(255,255,255,.38) 33.333%,rgba(0,0,0,.22) calc(33.333% + 1px),transparent calc(33.333% + 2px)),
   linear-gradient(to bottom,transparent calc(66.666% - 1px),rgba(0,0,0,.22) calc(66.666% - 1px),rgba(255,255,255,.38) 66.666%,rgba(0,0,0,.22) calc(66.666% + 1px),transparent calc(66.666% + 2px))}
.wapm-grid.wapm-on{opacity:1}
.wapm-root.wapm-capturing .wapm-grid{opacity:0!important;visibility:hidden!important}
.wapm-bar{position:absolute;left:0;right:0;height:0;background:#000;pointer-events:none;
  transition:height .28s ease;z-index:3}
.wapm-bar-top{top:0}.wapm-bar-bottom{bottom:0}
/* Bar height is set in JS from the viewport aspect (true 2.39:1 crop). */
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
.wapm-panel{position:absolute;top:18px;right:18px;z-index:6;width:274px;max-width:calc(100vw - 36px);
  max-height:calc(100vh - 36px);overflow-y:auto;
  background:rgba(13,14,18,.88);border:1px solid rgba(255,255,255,.14);border-radius:14px;
  padding:14px 15px 12px;backdrop-filter:blur(10px);box-shadow:0 14px 44px rgba(0,0,0,.5);
  cursor:default;box-sizing:border-box}
.wapm-panel h2{margin:0 0 2px;font-size:15px;letter-spacing:.22em;font-weight:750}
.wapm-panel h2 span{color:#e10600}
.wapm-sub{margin:0 0 11px;font-size:11px;color:#a7adb8;letter-spacing:.04em}
.wapm-section-label{margin:9px 0 5px;font-size:10px;font-weight:700;color:#8e96a5;
  letter-spacing:.14em;text-transform:uppercase}
.wapm-row{margin:0 0 8px}
.wapm-row label{display:flex;justify-content:space-between;align-items:baseline;gap:4px;
  font-size:10.5px;color:#c9ced8;letter-spacing:.05em;text-transform:uppercase;margin-bottom:2px}
.wapm-row label output{color:#fff;font-variant-numeric:tabular-nums;text-transform:none;letter-spacing:0;font-size:10.5px}
.wapm-row input[type=range]{width:100%;accent-color:#e10600;height:18px;margin:0;cursor:pointer}
.wapm-presets{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:0 0 8px}
.wapm-preset{padding:6px 5px;font-size:11px;white-space:nowrap}
.wapm-grade-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;margin:0 0 10px;
  padding:8px 9px 2px;border-radius:9px;background:rgba(255,255,255,.035);
  border:1px solid rgba(255,255,255,.09)}
.wapm-grade-grid .wapm-row{margin:0 0 6px}
.wapm-toggles{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:2px 0 10px}
.wapm-btn{appearance:none;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);
  color:#dfe3ea;border-radius:8px;padding:7px 6px;font-size:11.5px;font-weight:600;letter-spacing:.03em;
  cursor:pointer;font-family:inherit;transition:background .15s,border-color .15s,color .15s}
.wapm-btn:hover{background:rgba(255,255,255,.13)}
.wapm-btn:focus-visible,.wapm-capture:focus-visible,.wapm-show:focus-visible{
  outline:2px solid #fff;outline-offset:2px}
.wapm-btn[aria-pressed=true]{background:rgba(225,6,0,.22);border-color:rgba(225,6,0,.8);color:#fff}
.wapm-capture{width:100%;appearance:none;border:0;border-radius:9px;padding:10px 6px;cursor:pointer;
  background:#e10600;color:#fff;font-size:13px;font-weight:750;letter-spacing:.14em;font-family:inherit}
.wapm-capture:hover{background:#f51d14}
.wapm-capture:active{transform:translateY(1px)}
.wapm-capture:disabled{opacity:.55;cursor:wait;transform:none}
.wapm-wide{grid-column:span 2}
.wapm-exit{width:100%;margin-top:6px}
.wapm-status{min-height:15px;margin:8px 0 0;font-size:11px;line-height:1.4;color:#a7adb8}
.wapm-status a{color:#fff;font-weight:650}
.wapm-pos{margin:6px 0 0;font-size:10.5px;color:#7d8492;font-variant-numeric:tabular-nums}
.wapm-show{position:absolute;right:14px;bottom:14px;z-index:6;display:none;appearance:none;
  border:1px solid rgba(255,255,255,.25);background:rgba(10,11,14,.55);color:#fff;border-radius:999px;
  padding:6px 13px;font-size:11.5px;font-weight:650;letter-spacing:.06em;cursor:pointer;font-family:inherit}
.wapm-root.wapm-ui-hidden .wapm-panel,.wapm-root.wapm-ui-hidden .wapm-hint{display:none}
.wapm-root.wapm-ui-hidden .wapm-show{display:block}
@media (max-width:640px){.wapm-hint{display:none}.wapm-panel{top:10px;right:10px;width:244px;max-height:calc(100vh - 20px)}}
`;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const RAD = Math.PI / 180;
const FOV_MIN = 15;              // ~91 mm vertical-equivalent: tight car portrait
const FOV_MAX = 110;             // wide interior / landscape
const LETTERBOX_ASPECT = 2.39;   // anamorphic crop, bars + PNG alike
const CAMERA_PRESETS = [
  { id: 'low-hero', label: 'Low Hero', fov: 38, roll: 0, right: 1.1, up: -1.05, back: -0.9 },
  { id: 'three-quarter-roll', label: '3/4 Roll', fov: 44, roll: -8, right: 2.6, up: -0.2, back: -0.5 },
  { id: 'telephoto', label: 'Telephoto', fov: 22, roll: 0, right: 1.5, up: 0.35, back: 6.0 },
  { id: 'trackside-high', label: 'Trackside High', fov: 52, roll: 0, right: 4.5, up: 3.8, back: 3.8 },
];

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
  let pausedByUs = false;
  // When the game provides exitPhoto(), it owns the paused/race restoration;
  // this overlay must never call game.resume() itself in that case.
  const gameHandlesExit = typeof game.exitPhoto === 'function';
  const pos = { x: 0, y: 2, z: 0 };
  const vel = { x: 0, y: 0, z: 0 };            // smoothed fly velocity, m/s
  let yaw = 0, pitch = 0;                       // radians; pitch + = look up
  let roll = clamp(Number(photoState?.roll ?? settings.photoRoll ?? 0) || 0, -60, 60); // degrees
  let fov = clamp(Number(photoState?.fov ?? settings.photoFov ?? settings.fov ?? cam()?.fov ?? 60) || 60, FOV_MIN, FOV_MAX);
  let warmth = clamp(Number(photoState?.warmth ?? settings.photoWarmth ?? 0) || 0, -100, 100);
  let contrast = clamp(Number(photoState?.contrast ?? settings.photoContrast ?? 100) || 100, 50, 180);
  let vignette = clamp(Number(photoState?.vignette ?? settings.photoVignette ?? 0) || 0, 0, 100);
  let activePreset = null;
  let flySpeed = clamp(Number(settings.photoFlySpeed) || 14, 1, 80); // m/s
  let gridOn = !!(photoState?.grid ?? settings.photoGrid);
  let letterboxOn = !!(photoState?.letterbox ?? settings.photoLetterbox);
  let captureScale = (photoState?.captureScale ?? settings.photoCaptureScale) === 2 ? 2 : 1;
  let capturing = false;
  let lastObjectUrl = null;
  let uiHidden = false;
  const keys = new Set();
  let saved = null;                             // camera transform to restore
  let baseFrame = null;                         // entry frame basis for camera presets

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
    if (saved.fov != null && photoState?.fov == null && settings.photoFov == null) fov = clamp(saved.fov, FOV_MIN, FOV_MAX);
    // Derive yaw/pitch from the current forward vector.
    const f = forwardOf(c);
    if (f) {
      yaw = Math.atan2(-f.x, -f.z);
      pitch = Math.asin(clamp(f.y, -1, 1));
    } else if (c.rotation) {
      yaw = c.rotation.y || 0;
      pitch = c.rotation.x || 0;
    }
    const cp = Math.cos(pitch);
    const fwd3 = f ? { x: f.x, y: f.y, z: f.z }
      : { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
    const hLen = Math.hypot(fwd3.x, fwd3.z);
    const fwd = hLen > 1e-4
      ? { x: fwd3.x / hLen, z: fwd3.z / hLen }
      : { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    baseFrame = {
      x: saved.x, y: saved.y, z: saved.z,
      yaw, pitch, fwd3, fwd,
      right: { x: -fwd.z, z: fwd.x },
    };
  }

  function resolvePresetTarget() {
    if (!baseFrame) return null;
    const carState = game.player?.vehicle?.state
      || game.entries?.[game.playerIndex]?.vehicle?.state
      || null;
    if (carState && Number.isFinite(carState.x) && Number.isFinite(carState.z)) {
      const dist = Math.hypot(carState.x - baseFrame.x, carState.z - baseFrame.z);
      if (dist >= 0.5 && dist <= 80) {
        return {
          x: carState.x,
          y: (Number.isFinite(carState.y) ? carState.y : baseFrame.y - 1.5) + 0.75,
          z: carState.z,
        };
      }
    }
    return {
      x: baseFrame.x + baseFrame.fwd3.x * 6,
      y: baseFrame.y + baseFrame.fwd3.y * 6,
      z: baseFrame.z + baseFrame.fwd3.z * 6,
    };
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
    <div class="wapm-grade-layer wapm-grade-contrast" aria-hidden="true"></div>
    <div class="wapm-grade-layer wapm-grade-warmth" aria-hidden="true"></div>
    <div class="wapm-grade-layer wapm-grade-vignette" aria-hidden="true"></div>
    <div class="wapm-grid" aria-hidden="true"></div>
    <div class="wapm-bar wapm-bar-top" aria-hidden="true"></div>
    <div class="wapm-bar wapm-bar-bottom" aria-hidden="true"></div>
    <div class="wapm-flash" aria-hidden="true"></div>
    <div class="wapm-hint">
      <b>Free camera</b> — drag to look, scroll speed, Alt+scroll zoom<br>
      <span class="wapm-key">W</span><span class="wapm-key">A</span><span class="wapm-key">S</span><span class="wapm-key">D</span> fly
      <span class="wapm-key">Q</span>/<span class="wapm-key">E</span> down/up
      <span class="wapm-key">Shift</span> fast <span class="wapm-key">Alt</span> slow<br>
      <span class="wapm-key">F</span>/<span class="wapm-key">V</span> roll
      <span class="wapm-key">[</span><span class="wapm-key">]</span> FOV
      <span class="wapm-key">G</span>/<span class="wapm-key">T</span> grid <span class="wapm-key">L</span> letterbox
      <span class="wapm-key">H</span> hide UI<br>
      <span class="wapm-key">P</span> capture <span class="wapm-key">R</span> reset
      <span class="wapm-key">Esc</span> return to previous state
    </div>
    <div class="wapm-panel">
      <h2>PHOTO <span>MODE</span></h2>
      <p class="wapm-sub">Free camera — the race is paused.</p>
      <div class="wapm-row">
        <label for="wapm-fov">Field of view <output id="wapm-fov-out"></output></label>
        <input id="wapm-fov" type="range" min="15" max="110" step="0.5" aria-label="Field of view in degrees">
      </div>
      <div class="wapm-section-label">Camera presets</div>
      <div class="wapm-presets" role="group" aria-label="Camera presets">
        ${CAMERA_PRESETS.map((p) =>
          `<button type="button" class="wapm-btn wapm-preset" data-preset="${p.id}" aria-pressed="false">${p.label}</button>`
        ).join('')}
      </div>
      <div class="wapm-section-label">Film grade</div>
      <div class="wapm-grade-grid" role="group" aria-label="Capture film grade">
        <div class="wapm-row">
          <label for="wapm-warmth">Warmth <output id="wapm-warmth-out"></output></label>
          <input id="wapm-warmth" type="range" min="-100" max="100" step="1" aria-label="Film warmth">
        </div>
        <div class="wapm-row">
          <label for="wapm-contrast">Contrast <output id="wapm-contrast-out"></output></label>
          <input id="wapm-contrast" type="range" min="50" max="180" step="1" aria-label="Film contrast">
        </div>
        <div class="wapm-row">
          <label for="wapm-vignette">Vignette <output id="wapm-vignette-out"></output></label>
          <input id="wapm-vignette" type="range" min="0" max="100" step="1" aria-label="Film vignette">
        </div>
        <div class="wapm-row">
          <label for="wapm-roll">Roll&deg; <output id="wapm-roll-out"></output></label>
          <input id="wapm-roll" type="range" min="-60" max="60" step="0.5" aria-label="Camera roll in degrees">
        </div>
      </div>
      <div class="wapm-toggles">
        <button type="button" class="wapm-btn" id="wapm-grid-btn" aria-pressed="false" title="Toggle rule-of-thirds composition grid (G)">Thirds grid (G)</button>
        <button type="button" class="wapm-btn" id="wapm-letter-btn" aria-pressed="false">Letterbox 2.39:1</button>
        <button type="button" class="wapm-btn" id="wapm-hide-btn" aria-pressed="false">Hide UI</button>
        <button type="button" class="wapm-btn" id="wapm-scale-btn" aria-pressed="false">Capture 2&times;</button>
        <button type="button" class="wapm-btn wapm-wide" id="wapm-reset-btn">Reset view</button>
      </div>
      <button type="button" class="wapm-capture" id="wapm-capture">CAPTURE PNG</button>
      <button type="button" class="wapm-btn wapm-exit" id="wapm-exit">Exit photo mode (Esc)</button>
      <p class="wapm-status" id="wapm-status" role="status" aria-live="polite"></p>
      <p class="wapm-pos" id="wapm-pos"></p>
    </div>
    <button type="button" class="wapm-show" id="wapm-show">SHOW UI (H)</button>`;

  const $ = (sel) => el.querySelector(sel);
  const contrastLayerEl = $('.wapm-grade-contrast');
  const warmthLayerEl = $('.wapm-grade-warmth');
  const vignetteLayerEl = $('.wapm-grade-vignette');
  const gridEl = $('.wapm-grid');
  const barTopEl = $('.wapm-bar-top');
  const barBottomEl = $('.wapm-bar-bottom');
  const flashEl = $('.wapm-flash');
  const panelEl = $('.wapm-panel');
  const fovInput = $('#wapm-fov'), fovOut = $('#wapm-fov-out');
  const warmthInput = $('#wapm-warmth'), warmthOut = $('#wapm-warmth-out');
  const contrastInput = $('#wapm-contrast'), contrastOut = $('#wapm-contrast-out');
  const vignetteInput = $('#wapm-vignette'), vignetteOut = $('#wapm-vignette-out');
  const rollInput = $('#wapm-roll'), rollOut = $('#wapm-roll-out');
  const presetBtns = Array.from(el.querySelectorAll('[data-preset]'));
  const gridBtn = $('#wapm-grid-btn'), letterBtn = $('#wapm-letter-btn');
  const hideBtn = $('#wapm-hide-btn'), scaleBtn = $('#wapm-scale-btn'), resetBtn = $('#wapm-reset-btn');
  const captureBtn = $('#wapm-capture'), exitBtn = $('#wapm-exit'), showBtn = $('#wapm-show');
  const statusEl = $('#wapm-status'), posEl = $('#wapm-pos');

  function setStatus(msg, link) {
    statusEl.textContent = '';
    if (msg) statusEl.append(document.createTextNode(msg));
    if (link) {
      const a = document.createElement('a');
      a.href = link.href;
      a.download = link.download || 'webac-photo.png';
      a.textContent = link.text;
      statusEl.append(document.createTextNode(' '), a);
    }
  }

  function syncPhotoState() {
    if (!photoState) return;
    try {
      Object.assign(photoState, {
        active, fov, roll, warmth, contrast, vignette, preset: activePreset,
        grid: gridOn, letterbox: letterboxOn,
        captureScale, flySpeed, position: { ...pos }, yaw, pitch,
      });
    } catch { /* read-only state object; ignore */ }
  }

  function persist() {
    try {
      settings.photoFov = fov;
      settings.photoRoll = roll;
      settings.photoWarmth = warmth;
      settings.photoContrast = contrast;
      settings.photoVignette = vignette;
      settings.photoGrid = gridOn;
      settings.photoLetterbox = letterboxOn;
      settings.photoCaptureScale = captureScale;
      settings.photoFlySpeed = Math.round(flySpeed * 10) / 10;
    } catch { /* frozen settings; ignore */ }
    syncPhotoState();
  }

  // True 2.39:1 bars for whatever the viewport aspect is (a fixed vh bar is
  // only right at one aspect); the thirds grid insets to the cropped area so
  // composition lines describe the PNG that will actually be saved.
  function layoutLetterbox() {
    const w = el.clientWidth || window.innerWidth || 0;
    const h = el.clientHeight || window.innerHeight || 0;
    const bar = letterboxOn && w > 0 && h > 0
      ? Math.max(0, (h - w / LETTERBOX_ASPECT) / 2)
      : 0;
    barTopEl.style.height = `${bar}px`;
    barBottomEl.style.height = `${bar}px`;
    gridEl.style.top = `${bar}px`;
    gridEl.style.bottom = `${bar}px`;
  }

  // Live Film Grade preview via overlay layers inside el only — never mutates
  // game.renderer.domElement.style.filter, so unmount leaves the canvas clean.
  function refreshFilmGradePreview() {
    const cVal = `contrast(${contrast}%)`;
    contrastLayerEl.style.backdropFilter = contrast === 100 ? 'none' : cVal;
    contrastLayerEl.style.webkitBackdropFilter = contrast === 100 ? 'none' : cVal;
    if (warmth === 0) {
      warmthLayerEl.style.opacity = '0';
      warmthLayerEl.style.background = 'transparent';
    } else if (warmth > 0) {
      warmthLayerEl.style.background = 'rgb(255,165,70)';
      warmthLayerEl.style.opacity = String((warmth / 100) * 0.42);
    } else {
      warmthLayerEl.style.background = 'rgb(80,155,255)';
      warmthLayerEl.style.opacity = String((-warmth / 100) * 0.42);
    }
    if (vignette <= 0) {
      vignetteLayerEl.style.opacity = '0';
      vignetteLayerEl.style.background = 'transparent';
    } else {
      const inner = Math.round(48 - 14 * (vignette / 100));
      vignetteLayerEl.style.background =
        `radial-gradient(ellipse at center,rgba(0,0,0,0) ${inner}%,rgba(0,0,0,${((vignette / 100) * 0.85).toFixed(3)}) 100%)`;
      vignetteLayerEl.style.opacity = '1';
    }
  }

  function applyFilmGradeToCapture(copy, ctx, sw, sh) {
    let outCanvas = copy;
    let outCtx = ctx;
    if (contrast !== 100 && typeof ctx.filter === 'string') {
      const graded = document.createElement('canvas');
      graded.width = sw; graded.height = sh;
      const gctx = graded.getContext('2d');
      if (gctx) {
        gctx.filter = `contrast(${contrast}%)`;
        gctx.drawImage(copy, 0, 0);
        gctx.filter = 'none';
        outCanvas = graded;
        outCtx = gctx;
      }
    }
    if (warmth !== 0) {
      outCtx.save();
      outCtx.globalCompositeOperation = 'soft-light';
      outCtx.fillStyle = warmth > 0
        ? `rgba(255,165,70,${((warmth / 100) * 0.42).toFixed(3)})`
        : `rgba(80,155,255,${((-warmth / 100) * 0.42).toFixed(3)})`;
      outCtx.fillRect(0, 0, sw, sh);
      outCtx.restore();
    }
    if (vignette > 0) {
      const cx = sw / 2, cy = sh / 2;
      const outerR = Math.hypot(cx, cy);
      const innerR = outerR * (0.48 - 0.14 * (vignette / 100));
      const grad = outCtx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.65, `rgba(0,0,0,${((vignette / 100) * 0.34).toFixed(3)})`);
      grad.addColorStop(1, `rgba(0,0,0,${((vignette / 100) * 0.85).toFixed(3)})`);
      outCtx.save();
      outCtx.fillStyle = grad;
      outCtx.fillRect(0, 0, sw, sh);
      outCtx.restore();
    }
    return outCanvas;
  }

  function refreshControls() {
    fovInput.value = String(fov);
    // Vertical FOV -> 35 mm-equivalent focal length (24 mm sensor height).
    const focalMm = Math.round(12 / Math.tan((fov * RAD) / 2));
    fovOut.textContent = `${Math.round(fov)}° · ~${focalMm}mm`;
    warmthInput.value = String(warmth);
    warmthOut.textContent = `${warmth > 0 ? '+' : ''}${Math.round(warmth)}`;
    contrastInput.value = String(contrast);
    contrastOut.textContent = `${Math.round(contrast)}%`;
    vignetteInput.value = String(vignette);
    vignetteOut.textContent = `${Math.round(vignette)}%`;
    rollInput.value = String(roll);
    rollOut.textContent = `${roll > 0 ? '+' : ''}${Number(roll.toFixed(1))}°`;
    for (const btn of presetBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === activePreset));
    }
    gridEl.classList.toggle('wapm-on', gridOn);
    gridBtn.setAttribute('aria-pressed', String(gridOn));
    el.classList.toggle('wapm-letterbox', letterboxOn);
    letterBtn.setAttribute('aria-pressed', String(letterboxOn));
    scaleBtn.setAttribute('aria-pressed', String(captureScale === 2));
    el.classList.toggle('wapm-ui-hidden', uiHidden);
    hideBtn.setAttribute('aria-pressed', String(uiHidden));
    refreshFilmGradePreview();
    layoutLetterbox();
  }

  let lastPosText = '';
  function refreshPos() {
    const t = `cam ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)} m · fly ${flySpeed.toFixed(0)} m/s`;
    if (t !== lastPosText) { lastPosText = t; posEl.textContent = t; }
  }

  // ---- actions --------------------------------------------------------------
  function applyPreset(preset) {
    if (!preset) return;
    activePreset = preset.id;
    fov = clamp(preset.fov, FOV_MIN, FOV_MAX);
    roll = clamp(preset.roll, -60, 60);
    vel.x = 0; vel.y = 0; vel.z = 0;
    if (baseFrame && cam()) {
      pos.x = clamp(baseFrame.x + baseFrame.right.x * preset.right - baseFrame.fwd.x * preset.back, -3000, 3000);
      pos.y = clamp(baseFrame.y + preset.up, 0.35, 600);
      pos.z = clamp(baseFrame.z + baseFrame.right.z * preset.right - baseFrame.fwd.z * preset.back, -3000, 3000);
      const target = resolvePresetTarget();
      if (target) {
        const dx = target.x - pos.x;
        const dy = target.y - pos.y;
        const dz = target.z - pos.z;
        const horiz = Math.hypot(dx, dz);
        if (horiz >= 0.05) {
          yaw = Math.atan2(-dx, -dz);
          pitch = clamp(Math.atan2(dy, horiz), -1.45, 1.45);
        }
      }
    }
    applyCamera();
    refreshControls();
    refreshPos();
    persist();
    setStatus(`Preset: ${preset.label}`);
  }

  function resetView() {
    if (saved) { pos.x = saved.x; pos.y = saved.y; pos.z = saved.z; }
    vel.x = 0; vel.y = 0; vel.z = 0;
    roll = 0;
    warmth = 0;
    contrast = 100;
    vignette = 0;
    activePreset = null;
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
    if (saved?.fov != null) fov = clamp(saved.fov, FOV_MIN, FOV_MAX);
    applyCamera();
    refreshControls();
    persist();
    setStatus('View reset to the camera you entered with.');
  }

  function capture() {
    if (capturing) return;
    const canvas = (() => {
      try { return game.renderer?.domElement || document.querySelector('canvas'); }
      catch { return document.querySelector('canvas'); }
    })();
    if (!canvas || (typeof canvas.toBlob !== 'function' && typeof canvas.toDataURL !== 'function')) {
      setStatus('No render canvas found — nothing to capture.');
      return;
    }
    applyCamera();
    const renderer = game.renderer || null;
    let restorePixelRatio = null;
    let usedScale = 1;
    let shot = null; // { canvas, width, height } copied synchronously below
    try {
      // Optional 2x hotsample: double the pixel ratio for one synchronous
      // render, then restore it in the finally block. Capped so a 4K /
      // high-DPI buffer can't allocate an absurd PNG. Requires renderOnce:
      // without a re-render at the new size there is nothing bigger to grab.
      if (captureScale === 2 && typeof game.renderOnce === 'function'
          && typeof renderer?.getPixelRatio === 'function'
          && typeof renderer?.setPixelRatio === 'function') {
        const pr = renderer.getPixelRatio();
        if (pr > 0 && canvas.width * 2 <= 8192 && canvas.height * 2 <= 8192
            && canvas.width * canvas.height * 4 <= 36e6) {
          renderer.setPixelRatio(pr * 2);
          restorePixelRatio = pr;
          usedScale = 2;
        }
      }
      // Same task, no await in between: required when the drawing buffer is
      // not preserved (see header caveat). Prepare the crop and 2D copy
      // target first, then render synchronously immediately before
      // drawImage, so the async PNG encode below can never race the buffer
      // being cleared or resized back.
      let sx = 0, sy = 0, sw = canvas.width, sh = canvas.height;
      if (letterboxOn && sw > 0 && sh > 0) {
        if (sw / sh > LETTERBOX_ASPECT) { sh = Math.round(sw / LETTERBOX_ASPECT); sy = Math.round((canvas.height - sh) / 2); }
        else { sw = Math.round(sh * LETTERBOX_ASPECT); sx = Math.round((canvas.width - sw) / 2); }
      }
      const copy = document.createElement('canvas');
      copy.width = sw; copy.height = sh;
      const ctx = copy.getContext('2d');
      if (!ctx) throw new Error('no 2d context');
      el.classList.add('wapm-capturing');
      game.renderOnce?.();
      ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const output = applyFilmGradeToCapture(copy, ctx, sw, sh);
      shot = { canvas: output, width: sw, height: sh };
    } catch (err) {
      setStatus(`Capture failed (${err?.name || 'error'}). The canvas may be tainted or the buffer already cleared.`);
      return;
    } finally {
      el.classList.remove('wapm-capturing');
      if (restorePixelRatio != null) {
        try { renderer.setPixelRatio(restorePixelRatio); game.renderOnce?.(); } catch { /* renderer gone */ }
      }
    }

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const filename = `webac-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
      + `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;
    const finish = (href, bytes, isObjectUrl) => {
      capturing = false;
      captureBtn.disabled = false;
      if (isObjectUrl) {
        if (lastObjectUrl) URL.revokeObjectURL(lastObjectUrl);
        lastObjectUrl = href;
      }
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      flashEl.classList.remove('wapm-go');
      void flashEl.offsetWidth; // restart the animation
      flashEl.classList.add('wapm-go');
      const kb = Math.max(1, Math.round(bytes / 1024));
      const detail = `${shot.width}×${shot.height}${usedScale === 2 ? ', 2×' : captureScale === 2 ? ', 2× unavailable at this size' : ''}`
        + `${letterboxOn ? ', 2.39:1 crop' : ''}, ~${kb} KB`;
      if (bytes < 4000) {
        setStatus(`Saved ${filename}, but the image looks blank — the drawing buffer may not be preserved and renderOnce() is unavailable.`,
          { href, download: filename, text: 'Download again' });
      } else {
        setStatus(`Saved ${filename} (${detail}).`,
          { href, download: filename, text: 'Download again' });
      }
    };
    capturing = true;
    captureBtn.disabled = true;
    if (typeof shot.canvas.toBlob === 'function') {
      shot.canvas.toBlob((blob) => {
        if (blob) finish(URL.createObjectURL(blob), blob.size, true);
        else { capturing = false; captureBtn.disabled = false; setStatus('Capture failed — PNG encoding returned nothing.'); }
      }, 'image/png');
    } else {
      try {
        const dataUrl = shot.canvas.toDataURL('image/png');
        finish(dataUrl, Math.round((dataUrl.length * 3) / 4), false);
      } catch (err) {
        capturing = false;
        captureBtn.disabled = false;
        setStatus(`Capture failed (${err?.name || 'error'}).`);
      }
    }
  }

  function exit() {
    if (!active) return;
    if (gameHandlesExit) {
      // The game restores the previous state (race or pause menu) itself;
      // unmount() checks gameHandlesExit and never calls resume().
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
    if (dt > 0) {
      const fine = keys.has('AltLeft') || keys.has('AltRight');
      // Held roll (F/V) and FOV ([ ]) keys; Alt makes both fine-grained.
      let framingChanged = false;
      if (keys.has('KeyF') || keys.has('KeyV')) {
        const dir = (keys.has('KeyV') ? 1 : 0) - (keys.has('KeyF') ? 1 : 0);
        if (dir) { roll = clamp(roll + dir * (fine ? 7 : 28) * dt, -60, 60); activePreset = null; framingChanged = true; }
      }
      if (keys.has('BracketLeft') || keys.has('BracketRight')) {
        const dir = (keys.has('BracketRight') ? 1 : 0) - (keys.has('BracketLeft') ? 1 : 0);
        if (dir) { fov = clamp(fov + dir * (fine ? 6 : 24) * dt, FOV_MIN, FOV_MAX); activePreset = null; framingChanged = true; }
      }
      if (framingChanged) { refreshControls(); persist(); }

      // Desired velocity from the held keys, then exponential smoothing
      // toward it: the camera eases in and glides to a stop instead of
      // starting/stopping dead, which is how you frame a shot precisely.
      const speed = flySpeed
        * ((keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 4 : 1)
        * (fine ? 0.22 : 1);
      const cp = Math.cos(pitch);
      const fwd = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
      const right = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
      const move = { x: 0, y: 0, z: 0 };
      const add = (v, s) => { move.x += v.x * s; move.y += v.y * s; move.z += v.z * s; };
      if (keys.has('KeyW') || keys.has('ArrowUp')) add(fwd, 1);
      if (keys.has('KeyS') || keys.has('ArrowDown')) add(fwd, -1);
      if (keys.has('KeyD') || keys.has('ArrowRight')) add(right, 1);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) add(right, -1);
      if (keys.has('KeyE') || keys.has('KeyZ') || keys.has('Space')) move.y += 1;
      if (keys.has('KeyQ') || keys.has('KeyC')) move.y -= 1;
      const len = Math.hypot(move.x, move.y, move.z);
      const want = len > 0
        ? { x: (move.x / len) * speed, y: (move.y / len) * speed, z: (move.z / len) * speed }
        : { x: 0, y: 0, z: 0 };
      const tau = len > 0 ? 0.1 : 0.16; // glide out a touch slower than in
      const a = 1 - Math.exp(-dt / tau);
      vel.x += (want.x - vel.x) * a;
      vel.y += (want.y - vel.y) * a;
      vel.z += (want.z - vel.z) * a;
      if (len === 0 && Math.hypot(vel.x, vel.y, vel.z) < 0.01) { vel.x = 0; vel.y = 0; vel.z = 0; }
      if (len > 0 && activePreset) { activePreset = null; refreshControls(); }
      pos.x = clamp(pos.x + vel.x * dt, -3000, 3000);
      pos.y = clamp(pos.y + vel.y * dt, 0.05, 600); // low enough for wheel/detail shots
      pos.z = clamp(pos.z + vel.z * dt, -3000, 3000);
    }
    applyCamera();
    refreshPos();
    syncPhotoState();
  }

  // ---- events -------------------------------------------------------------------
  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyZ', 'KeyC',
    'KeyF', 'KeyV', 'BracketLeft', 'BracketRight',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight']);

  function onKeyDown(e) {
    if (!active) return;
    const swallow = () => {
      e.stopPropagation();
      e.stopImmediatePropagation?.();
    };
    if (e.code === 'Escape' || e.code === 'F8') {
      e.preventDefault();
      swallow();
      exit();
      return;
    }
    // AC muscle memory: Ctrl+H hides the UI. Every other Ctrl/Cmd combo is
    // the browser's (Ctrl+R must not reset the view on its way to reload).
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyH') {
      e.preventDefault();
      swallow();
      uiHidden = !uiHidden; refreshControls();
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    const tag = e.target?.tagName;
    const inField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    if (MOVE_CODES.has(e.code)) {
      if (inField && e.code.startsWith('Arrow')) return; // let sliders keep arrows
      keys.add(e.code);
      if (!inField) e.preventDefault();
      swallow();
      return;
    }
    if (e.repeat || inField) return;
    if (e.code === 'KeyG' || e.code === 'KeyT') { e.preventDefault(); swallow(); gridOn = !gridOn; refreshControls(); persist(); }
    else if (e.code === 'KeyL') { swallow(); letterboxOn = !letterboxOn; refreshControls(); persist(); }
    else if (e.code === 'KeyH') { swallow(); uiHidden = !uiHidden; refreshControls(); }
    else if (e.code === 'KeyP') { swallow(); capture(); }
    else if (e.code === 'KeyR') { swallow(); resetView(); }
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') { swallow(); flySpeed = clamp(flySpeed * 1.25, 1, 80); refreshPos(); persist(); }
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') { swallow(); flySpeed = clamp(flySpeed / 1.25, 1, 80); refreshPos(); persist(); }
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
    // Look sensitivity scales with FOV: a telephoto shot pans slowly enough
    // to place the car on a thirds line, a wide shot still turns freely.
    const sens = 0.0032 * clamp(fov / 60, 0.35, 1.5);
    yaw -= dx * sens;
    pitch = clamp(pitch - dy * sens, -1.45, 1.45);
    if (activePreset) { activePreset = null; refreshControls(); }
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
    if (e.altKey) {
      // Alt+wheel = zoom (FOV), proportional to scroll amount so trackpads
      // and notched wheels both feel right. Scroll up = longer lens.
      const unit = e.deltaMode === 1 ? 0.06 : e.deltaMode === 2 ? 0.6 : 0.0012;
      fov = clamp(fov * Math.exp(e.deltaY * unit), FOV_MIN, FOV_MAX);
      activePreset = null;
      applyCamera();
      refreshControls();
      persist();
      return;
    }
    flySpeed = clamp(flySpeed * (e.deltaY < 0 ? 1.18 : 1 / 1.18), 1, 80);
    refreshPos();
    persist();
  }
  function onResize() { layoutLetterbox(); }
  function onContextMenu(e) { e.preventDefault(); }

  fovInput.addEventListener('input', () => {
    fov = clamp(Number(fovInput.value) || 60, FOV_MIN, FOV_MAX);
    activePreset = null;
    applyCamera(); refreshControls(); persist();
  });
  warmthInput.addEventListener('input', () => {
    warmth = clamp(Number(warmthInput.value) || 0, -100, 100);
    refreshControls(); persist();
  });
  contrastInput.addEventListener('input', () => {
    contrast = clamp(Number(contrastInput.value) || 100, 50, 180);
    refreshControls(); persist();
  });
  vignetteInput.addEventListener('input', () => {
    vignette = clamp(Number(vignetteInput.value) || 0, 0, 100);
    refreshControls(); persist();
  });
  rollInput.addEventListener('input', () => {
    roll = clamp(Number(rollInput.value) || 0, -60, 60);
    activePreset = null;
    applyCamera(); refreshControls(); persist();
  });
  for (const btn of presetBtns) {
    const preset = CAMERA_PRESETS.find((p) => p.id === btn.dataset.preset);
    btn.addEventListener('click', () => applyPreset(preset));
  }
  gridBtn.addEventListener('click', () => { gridOn = !gridOn; refreshControls(); persist(); });
  letterBtn.addEventListener('click', () => { letterboxOn = !letterboxOn; refreshControls(); persist(); });
  hideBtn.addEventListener('click', () => { uiHidden = !uiHidden; refreshControls(); });
  scaleBtn.addEventListener('click', () => { captureScale = captureScale === 2 ? 1 : 2; refreshControls(); persist(); });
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
  window.addEventListener('resize', onResize);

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
      window.removeEventListener('resize', onResize);
      if (lastObjectUrl) { URL.revokeObjectURL(lastObjectUrl); lastObjectUrl = null; }
      keys.clear();
      restoreCamera();
      el.remove();
      styleEl.remove();
      if (current === api) current = null;
      syncPhotoState(); // active:false
      // Resume only when this overlay paused the game itself. When the game
      // has exitPhoto() it restores the previous state (race or pause menu)
      // on its own, so calling resume() here would wrongly unpause a
      // pause-entered photo session.
      if (pausedByUs && !gameHandlesExit && !photoState?.keepPaused) {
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
  // If the game already put the session into photo state (photoActive) or
  // paused it before mounting us, leave pausing to the game; it restores the
  // prior state via exitPhoto(). Standalone mounts still pause themselves.
  const alreadyOwned = gameHandlesExit && (game.photoActive === true || game.state === 'paused');
  if (!alreadyOwned) {
    try {
      if (typeof game.pause === 'function') {
        game.pause();
        pausedByUs = true;
      }
    } catch { pausedByUs = false; }
  }
  applyCamera();
  persist();
  rafId = requestAnimationFrame(rafLoop);
  current = api;
  return api;
}

export function unmount() {
  if (current) current.unmount();
}
