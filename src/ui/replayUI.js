// replayUI.js — WEB-AC replay playback bar (DOM only, no imports).
//
// API (per task contract):
//   export function mount(rootEl, game) -> { update(data), unmount() }
//   export function unmount()
//
// game surface used (all optional / defensive):
//   game.replayPlayer { playing, time, duration, speed,
//                       play(), pause(), seek(t), setSpeed(s) }
//   game.exitReplay()          — leave replay (falls back to game.toMenu(),
//                                else the bar simply unmounts itself)
//   game.cameraRig.cycleMode() — cycle camera; may return the new mode name
//   game.focusCar(index)       — focus a car; may return index or name
//
// update(data) accepts any subset of:
//   { time, duration, playing, speed, cameraMode, focusName }
// Missing fields are read back from game.replayPlayer / game.cameraRig when
// available, so update() with no argument also works. update() is cheap
// enough to call every frame: DOM writes happen only when a displayed
// value actually changes (time text is quantised to 0.1 s, the scrubber
// to 0.1 % steps).
//
// Keyboard (while mounted, ignored while typing in a form field):
//   Space        play / pause
//   Left / Right seek -/+ 5 s   (Shift: -/+ 30 s)
//   Up / Down    playback speed up / down
//   C            cycle camera
//   Esc          exit replay
//
// All styling is injected by this module under .wac-replay-* classes;
// nothing here depends on ui.css.

const SPEEDS = [0.25, 0.5, 1, 2, 4];
const STYLE_ID = 'wac-replay-style';

const CSS = `
.wac-replay{position:absolute;left:0;right:0;bottom:0;z-index:40;
  display:flex;align-items:center;gap:14px;flex-wrap:wrap;
  padding:10px 18px 12px;box-sizing:border-box;
  background:linear-gradient(to top,rgba(8,9,11,.94) 55%,rgba(8,9,11,.78));
  border-top:2px solid #e10600;color:#f2f3f5;
  font-family:"Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;
  user-select:none;-webkit-user-select:none}
.wac-replay *{box-sizing:border-box}
.wac-replay-tag{font-size:11px;font-weight:800;font-style:italic;
  letter-spacing:.22em;text-transform:uppercase;color:#fff;white-space:nowrap;
  padding:4px 10px 4px 8px;background:#e10600;transform:skewX(-12deg)}
.wac-replay-tag>span{display:inline-block;transform:skewX(12deg)}
.wac-replay-btn{appearance:none;border:1px solid rgba(255,255,255,.22);
  background:rgba(255,255,255,.06);color:#f2f3f5;cursor:pointer;
  font:inherit;font-size:12px;font-weight:700;letter-spacing:.08em;
  text-transform:uppercase;padding:7px 12px;min-height:34px;
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  transition:background .12s ease,border-color .12s ease,color .12s ease}
.wac-replay-btn:hover:not(:disabled){background:rgba(255,255,255,.16);
  border-color:rgba(255,255,255,.45)}
.wac-replay-btn:focus-visible{outline:2px solid #e10600;outline-offset:2px}
.wac-replay-btn:disabled{opacity:.35;cursor:default}
.wac-replay-btn.wac-replay-active{background:#e10600;border-color:#e10600;color:#fff}
.wac-replay-play{width:52px;padding:7px 0;background:rgba(225,6,0,.16);
  border-color:rgba(225,6,0,.65)}
.wac-replay-play:hover:not(:disabled){background:#e10600;border-color:#e10600}
.wac-replay-play svg{width:16px;height:16px;fill:currentColor;display:block}
.wac-replay-group{display:inline-flex;align-items:center;gap:0}
.wac-replay-group .wac-replay-btn{border-left-width:0;padding:7px 9px;
  font-variant-numeric:tabular-nums}
.wac-replay-group .wac-replay-btn:first-child{border-left-width:1px}
.wac-replay-label{font-size:10px;font-weight:700;letter-spacing:.18em;
  text-transform:uppercase;color:rgba(242,243,245,.55);margin-right:7px;
  white-space:nowrap}
.wac-replay-mode{font-size:12px;font-weight:700;letter-spacing:.1em;
  text-transform:uppercase;color:#fff;white-space:nowrap;min-width:64px}
.wac-replay-focusname{font-size:12px;font-weight:700;letter-spacing:.06em;
  text-transform:uppercase;color:#fff;white-space:nowrap;max-width:180px;
  overflow:hidden;text-overflow:ellipsis}
.wac-replay-timeline{flex:1 1 260px;display:flex;align-items:center;gap:12px;
  min-width:220px}
.wac-replay-time{font-size:13px;font-weight:700;letter-spacing:.06em;
  font-variant-numeric:tabular-nums;white-space:nowrap;color:#fff}
.wac-replay-time .wac-replay-total{color:rgba(242,243,245,.55);font-weight:600}
.wac-replay-range{flex:1 1 auto;appearance:none;-webkit-appearance:none;
  height:22px;background:transparent;cursor:pointer;margin:0;min-width:80px;
  --wac-replay-progress:0%}
.wac-replay-range:disabled{cursor:default;opacity:.4}
.wac-replay-range::-webkit-slider-runnable-track{height:5px;
  background:linear-gradient(to right,#e10600 var(--wac-replay-progress),
    rgba(255,255,255,.22) var(--wac-replay-progress))}
.wac-replay-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;
  width:15px;height:15px;margin-top:-5px;border-radius:50%;background:#fff;
  border:3px solid #e10600;box-shadow:0 1px 5px rgba(0,0,0,.6)}
.wac-replay-range::-moz-range-track{height:5px;background:rgba(255,255,255,.22)}
.wac-replay-range::-moz-range-progress{height:5px;background:#e10600}
.wac-replay-range::-moz-range-thumb{width:9px;height:9px;border-radius:50%;
  background:#fff;border:3px solid #e10600;box-shadow:0 1px 5px rgba(0,0,0,.6)}
.wac-replay-range:focus-visible{outline:2px solid #e10600;outline-offset:2px}
.wac-replay-exit{margin-left:auto;border-color:rgba(225,6,0,.65);
  background:rgba(225,6,0,.14)}
.wac-replay-exit:hover:not(:disabled){background:#e10600;border-color:#e10600}
.wac-replay-empty{font-size:11px;font-weight:700;letter-spacing:.16em;
  text-transform:uppercase;color:rgba(242,243,245,.55);white-space:nowrap}
@media (max-width:760px){
  .wac-replay{gap:9px;padding:9px 12px 11px}
  .wac-replay-timeline{order:5;flex-basis:100%}
  .wac-replay-label{display:none}
  .wac-replay-mode{min-width:0}
  .wac-replay-focusname{max-width:110px}
  .wac-replay-exit{margin-left:0}
}
`;

const ICON_PLAY =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.2v11.6L13.4 8z"/></svg>';
const ICON_PAUSE =
  '<svg viewBox="0 0 16 16" aria-hidden="true">' +
  '<path d="M3.6 2.4h3v11.2h-3zM9.4 2.4h3v11.2h-3z"/></svg>';

let current = null; // singleton instance, so module-level unmount() works

function fmtTime(t) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const tenths = Math.floor(t * 10 + 1e-6);
  const s = Math.floor(tenths / 10);
  const frac = tenths % 10;
  const sec = s % 60;
  const min = Math.floor(s / 60) % 60;
  const hr = Math.floor(s / 3600);
  const ss = String(sec).padStart(2, '0');
  return hr > 0
    ? `${hr}:${String(min).padStart(2, '0')}:${ss}.${frac}`
    : `${min}:${ss}.${frac}`;
}

function prettyMode(mode) {
  if (mode == null || mode === '') return '—';
  return String(mode)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
}

export function mount(rootEl, game) {
  if (!rootEl || typeof document === 'undefined') {
    return { update() {}, unmount() {} };
  }
  if (current) current.unmount();
  game = game || {};

  // --- style (injected once, removed on unmount) -------------------------
  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
  }

  // --- DOM ---------------------------------------------------------------
  const bar = document.createElement('div');
  bar.className = 'wac-replay';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Replay controls');
  bar.innerHTML = `
    <div class="wac-replay-tag"><span>Replay</span></div>
    <button type="button" class="wac-replay-btn wac-replay-play"
      data-act="play" aria-label="Play">${ICON_PLAY}</button>
    <div class="wac-replay-timeline">
      <span class="wac-replay-time"><span data-el="cur">0:00.0</span>
        <span class="wac-replay-total">/ <span data-el="total">0:00.0</span></span></span>
      <input type="range" class="wac-replay-range" data-el="range"
        min="0" max="1000" step="1" value="0" aria-label="Replay timeline">
    </div>
    <div class="wac-replay-group" role="group" aria-label="Playback speed">
      ${SPEEDS.map(
        (s) =>
          `<button type="button" class="wac-replay-btn" data-speed="${s}"
             aria-pressed="false" aria-label="Speed ${s} times">${s}×</button>`,
      ).join('')}
    </div>
    <div class="wac-replay-group">
      <span class="wac-replay-label">Camera</span>
      <button type="button" class="wac-replay-btn" data-act="camera"
        aria-label="Cycle camera">Cam</button>
      <span class="wac-replay-mode" data-el="mode">—</span>
    </div>
    <div class="wac-replay-group" data-el="focusGroup" hidden>
      <span class="wac-replay-label">Focus</span>
      <button type="button" class="wac-replay-btn" data-act="focusPrev"
        aria-label="Previous car">&#8249;</button>
      <span class="wac-replay-focusname" data-el="focusName"></span>
      <button type="button" class="wac-replay-btn" data-act="focusNext"
        aria-label="Next car">&#8250;</button>
    </div>
    <span class="wac-replay-empty" data-el="empty" hidden>No replay loaded</span>
    <button type="button" class="wac-replay-btn wac-replay-exit"
      data-act="exit">Exit</button>`;
  rootEl.appendChild(bar);

  const $ = (sel) => bar.querySelector(sel);
  const playBtn = $('[data-act="play"]');
  const range = $('[data-el="range"]');
  const curEl = $('[data-el="cur"]');
  const totalEl = $('[data-el="total"]');
  const modeEl = $('[data-el="mode"]');
  const focusGroup = $('[data-el="focusGroup"]');
  const focusNameEl = $('[data-el="focusName"]');
  const emptyEl = $('[data-el="empty"]');
  const speedBtns = Array.from(bar.querySelectorAll('[data-speed]'));
  const cameraBtn = $('[data-act="camera"]');
  const focusPrevBtn = $('[data-act="focusPrev"]');
  const focusNextBtn = $('[data-act="focusNext"]');
  const exitBtn = $('[data-act="exit"]');

  // --- state ---------------------------------------------------------------
  const state = {
    time: 0,
    duration: 0,
    playing: false,
    speed: 1,
    cameraMode: null,
    focusName: null,
    focusIndex: 0,
    hasPlayer: false,
    scrubbing: false,
  };
  // Last-rendered values, so per-frame update() touches the DOM only on change.
  const shown = {
    cur: null, total: null, permille: -1, playing: null, speed: null,
    mode: null, focusName: null, hasPlayer: null, focusVisible: null,
  };
  let alive = true;

  const player = () => game.replayPlayer || null;

  function call(fn, thisArg, arg) {
    if (typeof fn !== 'function') return undefined;
    try {
      return fn.call(thisArg, arg);
    } catch (err) {
      return undefined; // a broken game hook must not kill the bar
    }
  }

  // --- rendering -----------------------------------------------------------
  function render() {
    if (!alive) return;

    if (shown.hasPlayer !== state.hasPlayer) {
      shown.hasPlayer = state.hasPlayer;
      const off = !state.hasPlayer;
      playBtn.disabled = off;
      range.disabled = off || !(state.duration > 0);
      for (const b of speedBtns) b.disabled = off;
      emptyEl.hidden = !off;
    }
    // Duration can arrive after the player does; keep the slider honest.
    const rangeOff = !state.hasPlayer || !(state.duration > 0);
    if (range.disabled !== rangeOff) range.disabled = rangeOff;

    if (shown.playing !== state.playing) {
      shown.playing = state.playing;
      playBtn.innerHTML = state.playing ? ICON_PAUSE : ICON_PLAY;
      playBtn.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
      playBtn.classList.toggle('wac-replay-active', state.playing);
    }

    const cur = fmtTime(state.time);
    if (shown.cur !== cur) {
      shown.cur = cur;
      curEl.textContent = cur;
    }
    const total = fmtTime(state.duration);
    if (shown.total !== total) {
      shown.total = total;
      totalEl.textContent = total;
    }

    if (!state.scrubbing) {
      const permille =
        state.duration > 0
          ? Math.round(Math.min(1, Math.max(0, state.time / state.duration)) * 1000)
          : 0;
      if (shown.permille !== permille) {
        shown.permille = permille;
        range.value = String(permille);
        range.style.setProperty('--wac-replay-progress', `${permille / 10}%`);
        range.setAttribute(
          'aria-valuetext',
          `${cur} of ${total}`,
        );
      }
    }

    if (shown.speed !== state.speed) {
      shown.speed = state.speed;
      for (const b of speedBtns) {
        const active = Number(b.dataset.speed) === state.speed;
        b.classList.toggle('wac-replay-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }

    const mode = prettyMode(state.cameraMode);
    if (shown.mode !== mode) {
      shown.mode = mode;
      modeEl.textContent = mode;
    }
    cameraBtn.disabled = !game.cameraRig || typeof game.cameraRig.cycleMode !== 'function';

    const focusVisible = typeof game.focusCar === 'function';
    if (shown.focusVisible !== focusVisible) {
      shown.focusVisible = focusVisible;
      focusGroup.hidden = !focusVisible;
    }
    const focusName = state.focusName == null ? '' : String(state.focusName);
    if (shown.focusName !== focusName) {
      shown.focusName = focusName;
      focusNameEl.textContent = focusName;
      focusNameEl.title = focusName;
    }
  }

  // --- actions -------------------------------------------------------------
  function togglePlay() {
    const p = player();
    if (!p) return;
    if (state.playing || p.playing) {
      call(p.pause, p);
      state.playing = false;
    } else {
      // Pressing play at the very end restarts from the beginning.
      if (state.duration > 0 && state.time >= state.duration - 0.05) {
        call(p.seek, p, 0);
        state.time = 0;
      }
      call(p.play, p);
      state.playing = true;
    }
    render();
  }

  function seekTo(t) {
    const p = player();
    if (!p || !Number.isFinite(t)) return;
    const clamped =
      state.duration > 0 ? Math.min(state.duration, Math.max(0, t)) : Math.max(0, t);
    call(p.seek, p, clamped);
    state.time = clamped;
    render();
  }

  function setSpeed(s) {
    const p = player();
    if (!p || !SPEEDS.includes(s)) return;
    call(p.setSpeed, p, s);
    state.speed = s;
    render();
  }

  function stepSpeed(dir) {
    const i = SPEEDS.indexOf(state.speed);
    const next = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))];
    if (next !== state.speed) setSpeed(next);
  }

  function cycleCamera() {
    const rig = game.cameraRig;
    if (!rig || typeof rig.cycleMode !== 'function') return;
    const result = call(rig.cycleMode, rig);
    if (typeof result === 'string' && result) state.cameraMode = result;
    else if (rig.mode != null) state.cameraMode = rig.mode;
    else if (rig.currentMode != null) state.cameraMode = rig.currentMode;
    render();
  }

  function stepFocus(dir) {
    if (typeof game.focusCar !== 'function') return;
    state.focusIndex += dir;
    const result = call(game.focusCar, game, state.focusIndex);
    if (typeof result === 'number' && Number.isFinite(result)) {
      state.focusIndex = result; // game wrapped/clamped the index
    } else if (typeof result === 'string' && result) {
      state.focusName = result;
    }
    render();
  }

  function exit() {
    if (typeof game.exitReplay === 'function') call(game.exitReplay, game);
    else if (typeof game.toMenu === 'function') call(game.toMenu, game);
    else api.unmount();
  }

  // --- events --------------------------------------------------------------
  playBtn.addEventListener('click', togglePlay);
  cameraBtn.addEventListener('click', cycleCamera);
  focusPrevBtn.addEventListener('click', () => stepFocus(-1));
  focusNextBtn.addEventListener('click', () => stepFocus(1));
  exitBtn.addEventListener('click', exit);
  for (const b of speedBtns) {
    b.addEventListener('click', () => setSpeed(Number(b.dataset.speed)));
  }

  // Scrubbing: seek live while dragging; update() must not fight the thumb.
  range.addEventListener('pointerdown', () => { state.scrubbing = true; });
  range.addEventListener('input', () => {
    state.scrubbing = true;
    const permille = Number(range.value);
    range.style.setProperty('--wac-replay-progress', `${permille / 10}%`);
    if (state.duration > 0) seekTo((permille / 1000) * state.duration);
  });
  const endScrub = () => {
    if (!state.scrubbing) return;
    state.scrubbing = false;
    shown.permille = -1; // force the thumb to re-sync on next render
    render();
  };
  range.addEventListener('change', endScrub);
  range.addEventListener('pointerup', endScrub);
  range.addEventListener('pointercancel', endScrub);
  range.addEventListener('blur', endScrub);

  function onKeyDown(e) {
    if (!alive || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    const tag = t && t.tagName;
    if (
      tag === 'TEXTAREA' || tag === 'SELECT' ||
      (tag === 'INPUT' && t !== range) ||
      (t && t.isContentEditable)
    ) {
      return; // never steal keys from a form field
    }
    switch (e.key) {
      case ' ':
      case 'Spacebar':
        if (tag === 'BUTTON') return; // let the focused button handle it
        e.preventDefault();
        togglePlay();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        seekTo(state.time - (e.shiftKey ? 30 : 5));
        break;
      case 'ArrowRight':
        e.preventDefault();
        seekTo(state.time + (e.shiftKey ? 30 : 5));
        break;
      case 'ArrowUp':
        e.preventDefault();
        stepSpeed(1);
        break;
      case 'ArrowDown':
        e.preventDefault();
        stepSpeed(-1);
        break;
      case 'c':
      case 'C':
        cycleCamera();
        break;
      case 'Escape':
        exit();
        break;
      default:
        break;
    }
  }
  window.addEventListener('keydown', onKeyDown);

  // --- public API ------------------------------------------------------------
  const api = {
    update(data) {
      if (!alive) return;
      data = data || {};
      const p = player();
      state.hasPlayer = !!p;

      const pick = (key, fallback) =>
        data[key] !== undefined ? data[key] : fallback;

      const time = pick('time', p ? p.time : undefined);
      if (Number.isFinite(time)) state.time = Math.max(0, time);
      const duration = pick('duration', p ? p.duration : undefined);
      if (Number.isFinite(duration)) state.duration = Math.max(0, duration);
      const playing = pick('playing', p ? p.playing : undefined);
      if (playing !== undefined) state.playing = !!playing;
      const speed = pick('speed', p ? p.speed : undefined);
      if (Number.isFinite(speed) && speed > 0) state.speed = speed;

      const rig = game.cameraRig;
      const cameraMode = pick(
        'cameraMode',
        rig ? (rig.mode != null ? rig.mode : rig.currentMode) : undefined,
      );
      if (cameraMode !== undefined) state.cameraMode = cameraMode;

      if (data.focusName !== undefined) state.focusName = data.focusName;

      render();
    },
    unmount() {
      if (!alive) return;
      alive = false;
      window.removeEventListener('keydown', onKeyDown);
      bar.remove();
      if (styleEl && styleEl.parentNode) styleEl.remove();
      if (current === api) current = null;
    },
  };

  current = api;
  api.update(); // initial paint from whatever the game already has
  return api;
}

export function unmount() {
  if (current) current.unmount();
}
