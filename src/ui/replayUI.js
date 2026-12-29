// replayUI.js — WEB-AC replay playback bar (DOM only, no imports).
//
// API (per task contract):
//   export function mount(rootEl, game) -> { update(data), unmount() }
//   export function unmount()
//
// game surface used (all optional / defensive). The game's own replay
// state is authoritative when present — game.replay { t, duration, playing,
// speed } driven via playReplay()/pauseReplay()/seekReplay(t)/
// setReplaySpeed(s) — because the frame loop advances that clock, not the
// ReplayPlayer's. game.replayPlayer { playing, time, duration, speed,
// play(), pause(), seek(t), setSpeed(s) } is kept in sync and is the
// fallback transport when the game-level surface is absent.
//   game.exitReplay()          — leave replay (falls back to game.toMenu(),
//                                else the bar simply unmounts itself)
//   game.cycleCamera()         — cycle camera (falls back to
//                                cameraRig.cycleMode()/setMode cycling)
//   game.focusCar(index)       — focus a car; may return index or name.
//                                Without it, focus cycles game.entries and
//                                points game.playerIndex (which the replay
//                                camera follows) at the chosen car; the
//                                original index is restored on unmount.
//
// update(data) accepts any subset of:
//   { t|time, duration, playing, speed, cameraMode, focusName, focusIndex }
// Missing fields are read back from game.replayPlayer / game.cameraRig when
// available, so update() with no argument also works. update() is cheap
// enough to call every frame: DOM writes happen only when a displayed
// value actually changes (time text is quantised to 0.1 s, the scrubber
// to 0.1 % steps).
//
// Keyboard (while mounted, ignored while typing in a form field; handled
// keys are stopped in the capture phase so the game's global C/Esc/L
// bindings don't also fire and double-cycle the camera or exit):
//   Space / K    play / pause
//   Left / Right seek -/+ 5 s   (Shift: -/+ 30 s)    J / L  -/+ 10 s
//   , / .        frame step -/+ 1/30 s (pauses)
//   Home / End   start / end
//   Up / Down    playback speed up / down
//   C            cycle camera        [ / ]  focus prev / next car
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
.wac-replay-skip{padding:7px 8px;font-variant-numeric:tabular-nums}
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
    <button type="button" class="wac-replay-btn wac-replay-skip"
      data-act="restart" aria-label="Restart replay" title="Restart (Home)">|&#9664;</button>
    <button type="button" class="wac-replay-btn wac-replay-skip"
      data-act="back10" aria-label="Back 10 seconds" title="Back 10s (J)">-10s</button>
    <button type="button" class="wac-replay-btn wac-replay-play"
      data-act="play" aria-label="Play" title="Play / pause (Space)">${ICON_PLAY}</button>
    <button type="button" class="wac-replay-btn wac-replay-skip"
      data-act="fwd10" aria-label="Forward 10 seconds" title="Forward 10s (L)">+10s</button>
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
        aria-label="Cycle camera" title="Cycle camera (C)">Cam</button>
      <span class="wac-replay-mode" data-el="mode">—</span>
    </div>
    <div class="wac-replay-group" data-el="focusGroup" hidden>
      <span class="wac-replay-label">Focus</span>
      <button type="button" class="wac-replay-btn" data-act="focusPrev"
        aria-label="Previous car" title="Previous car ([)">&#8249;</button>
      <span class="wac-replay-focusname" data-el="focusName"></span>
      <button type="button" class="wac-replay-btn" data-act="focusNext"
        aria-label="Next car" title="Next car (])">&#8250;</button>
    </div>
    <span class="wac-replay-empty" data-el="empty" hidden>No replay loaded</span>
    <button type="button" class="wac-replay-btn wac-replay-exit"
      data-act="exit" title="Exit replay (Esc)">Exit</button>`;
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
  const skipBtns = [$('[data-act="restart"]'), $('[data-act="back10"]'),
    $('[data-act="fwd10"]')];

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
    resumeAfterScrub: false,
  };
  // Focus fallback (no game.focusCar): remember whose car the camera was
  // following so unmount can hand it back untouched.
  const origPlayerIndex =
    Number.isInteger(game.playerIndex) ? game.playerIndex : null;
  if (origPlayerIndex != null) state.focusIndex = origPlayerIndex;
  // Last-rendered values, so per-frame update() touches the DOM only on change.
  const shown = {
    cur: null, total: null, permille: -1, playing: null, speed: null,
    mode: null, focusName: null, hasPlayer: null, focusVisible: null,
  };
  let alive = true;

  const player = () => game.replayPlayer || null;
  const replayState = () =>
    game.replay && typeof game.replay === 'object' ? game.replay : null;
  const hasTransport = () => !!player() || !!replayState();
  const entries = () => (Array.isArray(game.entries) ? game.entries : []);
  const entryName = (e, i) =>
    (e && (e.name || (e.carDef && e.carDef.name))) || `Car ${i + 1}`;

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
      for (const b of skipBtns) b.disabled = off;
      range.disabled = off || !(state.duration > 0);
      for (const b of speedBtns) b.disabled = off;
      emptyEl.hidden = !off;
    }
    // Duration can arrive after the player does; keep the slider honest.
    const rangeOff = !state.hasPlayer || !(state.duration > 0);
    if (range.disabled !== rangeOff) range.disabled = rangeOff;

    const ended = !state.playing && state.duration > 0 &&
      state.time >= state.duration - 0.05;
    const playKey = state.playing ? 'pause' : ended ? 'again' : 'play';
    if (shown.playing !== playKey) {
      shown.playing = playKey;
      playBtn.innerHTML = state.playing ? ICON_PAUSE : ICON_PLAY;
      playBtn.setAttribute('aria-label',
        state.playing ? 'Pause' : ended ? 'Watch again' : 'Play');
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
    cameraBtn.disabled = !(
      typeof game.cycleCamera === 'function' ||
      (game.cameraRig && (typeof game.cameraRig.cycleMode === 'function' ||
        typeof game.cameraRig.setMode === 'function')));

    const focusVisible = typeof game.focusCar === 'function' || entries().length > 1;
    if (shown.focusVisible !== focusVisible) {
      shown.focusVisible = focusVisible;
      focusGroup.hidden = !focusVisible;
    }
    let focusName = state.focusName == null ? '' : String(state.focusName);
    if (!focusName && entries().length) {
      const i = Math.min(entries().length - 1, Math.max(0, state.focusIndex));
      focusName = entryName(entries()[i], i);
    }
    if (shown.focusName !== focusName) {
      shown.focusName = focusName;
      focusNameEl.textContent = focusName;
      focusNameEl.title = focusName;
    }
  }

  // --- actions -------------------------------------------------------------
  function setPlaying(v) {
    const p = player();
    if (v) {
      if (typeof game.playReplay === 'function') call(game.playReplay, game);
      else if (replayState()) replayState().playing = true;
      if (p) call(p.play, p);
    } else {
      if (typeof game.pauseReplay === 'function') call(game.pauseReplay, game);
      else if (replayState()) replayState().playing = false;
      if (p) call(p.pause, p);
    }
    state.playing = v;
  }

  function togglePlay() {
    if (!hasTransport()) return;
    const rs = replayState();
    const playing = rs ? !!rs.playing : state.playing;
    if (playing) {
      setPlaying(false);
    } else {
      // Pressing play at the very end restarts from the beginning.
      if (state.duration > 0 && state.time >= state.duration - 0.05) seekTo(0);
      setPlaying(true);
    }
    render();
  }

  function seekTo(t) {
    if (!hasTransport() || !Number.isFinite(t)) return;
    const clamped =
      state.duration > 0 ? Math.min(state.duration, Math.max(0, t)) : Math.max(0, t);
    if (typeof game.seekReplay === 'function') call(game.seekReplay, game, clamped);
    else if (replayState()) replayState().t = clamped;
    const p = player();
    if (p) call(p.seek, p, clamped);
    state.time = clamped;
    render();
  }

  function frameStep(dir) {
    if (!hasTransport()) return;
    setPlaying(false);
    seekTo(state.time + dir / 30);
  }

  function setSpeed(s) {
    if (!hasTransport() || !SPEEDS.includes(s)) return;
    if (typeof game.setReplaySpeed === 'function') call(game.setReplaySpeed, game, s);
    else if (replayState()) replayState().speed = s;
    const p = player();
    if (p) call(p.setSpeed, p, s);
    state.speed = s;
    render();
  }

  function stepSpeed(dir) {
    const i = SPEEDS.indexOf(state.speed);
    const next = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))];
    if (next !== state.speed) setSpeed(next);
  }

  const CAM_MODES = ['chase', 'cockpit', 'hood', 'bumper', 'chaseFar', 'tv'];
  function cycleCamera() {
    const rig = game.cameraRig;
    let result;
    if (typeof game.cycleCamera === 'function') {
      result = call(game.cycleCamera, game);
    } else if (rig && typeof rig.cycleMode === 'function') {
      result = call(rig.cycleMode, rig);
    } else if (rig && typeof rig.setMode === 'function') {
      const i = CAM_MODES.indexOf(rig.mode);
      result = call(rig.setMode, rig, CAM_MODES[(i + 1) % CAM_MODES.length]);
    } else return;
    if (typeof result === 'string' && result) state.cameraMode = result;
    else if (game.cameraMode != null) state.cameraMode = game.cameraMode;
    else if (rig && rig.mode != null) state.cameraMode = rig.mode;
    else if (rig && rig.currentMode != null) state.cameraMode = rig.currentMode;
    render();
  }

  function stepFocus(dir) {
    if (typeof game.focusCar === 'function') {
      state.focusIndex += dir;
      const result = call(game.focusCar, game, state.focusIndex);
      if (typeof result === 'number' && Number.isFinite(result)) {
        state.focusIndex = result; // game wrapped/clamped the index
      } else if (typeof result === 'string' && result) {
        state.focusName = result;
      }
    } else {
      const list = entries();
      if (list.length < 2) return;
      state.focusIndex = ((state.focusIndex + dir) % list.length + list.length) % list.length;
      state.focusName = entryName(list[state.focusIndex], state.focusIndex);
      // The replay camera/audio follow entries[playerIndex]; point it at
      // the focused car (restored on unmount).
      try { game.playerIndex = state.focusIndex; } catch (err) { /* read-only */ }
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
  skipBtns[0].addEventListener('click', () => seekTo(0));
  skipBtns[1].addEventListener('click', () => seekTo(state.time - 10));
  skipBtns[2].addEventListener('click', () => seekTo(state.time + 10));
  cameraBtn.addEventListener('click', cycleCamera);
  focusPrevBtn.addEventListener('click', () => stepFocus(-1));
  focusNextBtn.addEventListener('click', () => stepFocus(1));
  exitBtn.addEventListener('click', exit);
  for (const b of speedBtns) {
    b.addEventListener('click', () => setSpeed(Number(b.dataset.speed)));
  }

  // Scrubbing: seek live while dragging; update() must not fight the thumb.
  range.addEventListener('pointerdown', () => {
    if (state.scrubbing) return;
    state.scrubbing = true;
    // Freeze playback while dragging so the thumb and the scene agree;
    // resume on release only if it was playing before the grab.
    state.resumeAfterScrub = state.playing;
    if (state.playing) { setPlaying(false); render(); }
  });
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
    if (state.resumeAfterScrub) {
      state.resumeAfterScrub = false;
      if (!(state.duration > 0 && state.time >= state.duration - 0.05)) {
        setPlaying(true);
      }
    }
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
    // Capture-phase + stopPropagation for handled keys: the game binds
    // C/Esc/L globally, and letting those through would cycle the camera
    // twice, exit twice, or toggle headlights on a +10 s seek.
    const handled = () => { e.preventDefault(); e.stopPropagation(); };
    switch (e.key) {
      case ' ':
      case 'Spacebar':
        if (tag === 'BUTTON') return; // let the focused button handle it
        handled();
        if (!e.repeat) togglePlay();
        break;
      case 'k':
      case 'K':
        handled();
        if (!e.repeat) togglePlay();
        break;
      case 'ArrowLeft':
        handled();
        seekTo(state.time - (e.shiftKey ? 30 : 5));
        break;
      case 'ArrowRight':
        handled();
        seekTo(state.time + (e.shiftKey ? 30 : 5));
        break;
      case 'j':
      case 'J':
        handled();
        seekTo(state.time - 10);
        break;
      case 'l':
      case 'L':
        handled();
        seekTo(state.time + 10);
        break;
      case ',':
        handled();
        frameStep(-1);
        break;
      case '.':
        handled();
        frameStep(1);
        break;
      case 'Home':
        handled();
        seekTo(0);
        break;
      case 'End':
        handled();
        if (state.duration > 0) seekTo(state.duration);
        break;
      case 'ArrowUp':
        handled();
        stepSpeed(1);
        break;
      case 'ArrowDown':
        handled();
        stepSpeed(-1);
        break;
      case 'c':
      case 'C':
        handled();
        if (!e.repeat) cycleCamera();
        break;
      case '[':
        handled();
        if (!e.repeat) stepFocus(-1);
        break;
      case ']':
        handled();
        if (!e.repeat) stepFocus(1);
        break;
      case 'Escape':
        handled();
        if (!e.repeat) exit();
        break;
      default:
        break;
    }
  }
  window.addEventListener('keydown', onKeyDown, true);

  // --- public API ------------------------------------------------------------
  const api = {
    update(data) {
      if (!alive) return;
      data = data || {};
      const p = player();
      const rs = replayState();
      state.hasPlayer = !!p || !!rs;

      const pick = (key, fallback) =>
        data[key] !== undefined ? data[key] : fallback;

      // The game loop sends { t, duration, playing, speed }; standalone
      // callers may send { time, ... }. Prefer the game's replay clock.
      const time = data.t !== undefined ? data.t
        : pick('time', rs ? rs.t : p ? p.time : undefined);
      if (Number.isFinite(time) && !state.scrubbing) state.time = Math.max(0, time);
      const duration = pick('duration', rs ? rs.duration : p ? p.duration : undefined);
      if (Number.isFinite(duration)) state.duration = Math.max(0, duration);
      const playing = pick('playing', rs ? rs.playing : p ? p.playing : undefined);
      if (playing !== undefined && !state.scrubbing) state.playing = !!playing;
      const speed = pick('speed', rs ? rs.speed : p ? p.speed : undefined);
      if (Number.isFinite(speed) && speed > 0) state.speed = speed;

      const rig = game.cameraRig;
      const cameraMode = pick(
        'cameraMode',
        game.cameraMode != null ? game.cameraMode
          : rig ? (rig.mode != null ? rig.mode : rig.currentMode) : undefined,
      );
      if (cameraMode !== undefined) state.cameraMode = cameraMode;

      if (data.focusName !== undefined) state.focusName = data.focusName;
      if (Number.isInteger(data.focusIndex)) state.focusIndex = data.focusIndex;

      render();
    },
    unmount() {
      if (!alive) return;
      alive = false;
      window.removeEventListener('keydown', onKeyDown, true);
      if (origPlayerIndex != null && typeof game.focusCar !== 'function' &&
          game.playerIndex !== origPlayerIndex) {
        try { game.playerIndex = origPlayerIndex; } catch (err) { /* read-only */ }
      }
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
