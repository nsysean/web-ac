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
//   game.getReplayLapMarkers() — lap crossing times (seconds) for green
//                                timeline ticks and prev/next lap jumps
//                                (fallback: replayPlayer.lapTimes and
//                                replayPlayer.seekPrevLap()/seekNextLap()).
//   game.getSerializableReplay() — JSON-safe replay payload used by Save
//                                (compacted to fit browser storage) and
//                                Export (full JSON file download).
//
// update(data) accepts any subset of:
//   { t|time, duration, playing, speed, cameraMode, focusName, focusIndex }
// Missing fields are read back from game.replayPlayer / game.cameraRig when
// available, so update() with no argument also works. update() is cheap
// enough to call every frame: DOM writes happen only when a displayed
// value actually changes (time text is quantised to 0.1 s, the scrubber
// to 0.1 % steps, lap ticks only when markers/duration change).
//
// Keyboard (while mounted, ignored while typing in a form field; handled
// keys are stopped in the capture phase so the game's global C/Esc/L
// bindings don't also fire and double-cycle the camera or exit):
//   Space / K    play / pause
//   Left / Right seek -/+ 5 s   (Shift: -/+ 30 s)    J / L  -/+ 10 s
//   , / .        frame step -/+ 1/30 s (pauses)
//   Home / End   start / end
//   Up / Down    playback speed up / down (signed direction preserved)
//   PageUp       previous lap   PageDown  next lap (2 s AC lead-in)
//   C            cycle camera        [ / ]  focus prev / next car
//   Esc          exit replay

const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4, 5];
const SPEED_MIN = SPEEDS[0];
const SPEED_MAX = SPEEDS[SPEEDS.length - 1];
const LAP_LEAD_SEC = 2;
const STYLE_ID = 'wac-replay-style';
const STORAGE_KEY = 'webac.replays.v1';
const MAX_SAVED_REPLAYS = 5;
const MAX_SAVE_BYTES = 450 * 1024;
const STATUS_TOO_LARGE = 'Too large for browser storage \u2014 use Export';

const CSS = `
.wac-replay{position:absolute;left:0;right:0;bottom:0;z-index:40;
  display:flex;flex-direction:column;gap:8px;
  padding:10px 18px 12px;box-sizing:border-box;
  background:linear-gradient(to top,rgba(8,9,11,.95) 55%,rgba(8,9,11,.8));
  border-top:2px solid #e10600;color:#f2f3f5;
  font-family:"Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;
  user-select:none;-webkit-user-select:none}
.wac-replay *{box-sizing:border-box}
.wac-replay-row{display:flex;align-items:center;gap:9px;min-width:0;flex-wrap:wrap}
.wac-replay-row-main{flex-wrap:nowrap}
.wac-replay-tag{font-size:11px;font-weight:800;font-style:italic;
  letter-spacing:.22em;text-transform:uppercase;color:#fff;white-space:nowrap;
  padding:4px 10px 4px 8px;background:#e10600;transform:skewX(-12deg);flex:none}
.wac-replay-tag>span{display:inline-block;transform:skewX(12deg)}
.wac-replay-btn{appearance:none;border:1px solid rgba(255,255,255,.22);
  background:rgba(255,255,255,.06);color:#f2f3f5;cursor:pointer;
  font:inherit;font-size:12px;font-weight:700;letter-spacing:.08em;
  text-transform:uppercase;padding:7px 12px;min-height:34px;
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  transition:background .12s ease,border-color .12s ease,color .12s ease;
  white-space:nowrap}
.wac-replay-btn:hover:not(:disabled){background:rgba(255,255,255,.16);
  border-color:rgba(255,255,255,.45)}
.wac-replay-btn:focus-visible{outline:2px solid #e10600;outline-offset:2px}
.wac-replay-btn:disabled{opacity:.35;cursor:default}
.wac-replay-btn.wac-replay-active{background:#e10600;border-color:#e10600;color:#fff}
.wac-replay-play{width:52px;padding:7px 0;background:rgba(225,6,0,.16);
  border-color:rgba(225,6,0,.65);flex:none}
.wac-replay-play:hover:not(:disabled){background:#e10600;border-color:#e10600}
.wac-replay-play svg{width:16px;height:16px;fill:currentColor;display:block}
.wac-replay-skip{padding:7px 8px;font-variant-numeric:tabular-nums;flex:none}
.wac-replay-lap{padding:7px 9px;font-size:11px;letter-spacing:.06em}
.wac-replay-group{display:inline-flex;align-items:center;gap:0}
.wac-replay-group .wac-replay-btn{border-left-width:0;padding:7px 9px;
  font-variant-numeric:tabular-nums}
.wac-replay-group .wac-replay-btn:first-child{border-left-width:1px}
.wac-replay-speeds .wac-replay-btn{padding:7px 7px;min-width:36px;font-size:11px}
.wac-replay-rew{padding:7px 10px;border-color:rgba(242,165,26,.5);color:#ffd28a}
.wac-replay-rew:hover:not(:disabled){background:rgba(242,165,26,.18);
  border-color:rgba(242,165,26,.85)}
.wac-replay-rew.wac-replay-active{background:#f2a51a;border-color:#f2a51a;color:#161616}
.wac-replay-label{font-size:10px;font-weight:700;letter-spacing:.18em;
  text-transform:uppercase;color:rgba(242,243,245,.55);margin-right:7px;
  white-space:nowrap}
.wac-replay-cam-btn{min-width:118px;justify-content:space-between;gap:6px;padding:7px 10px}
.wac-replay-cam-tag{font-size:10px;font-weight:700;letter-spacing:.14em;color:rgba(242,243,245,.62)}
.wac-replay-mode{font-size:11.5px;font-weight:750;letter-spacing:.06em;
  text-transform:none;color:#fff;white-space:nowrap}
.wac-replay-focusname{font-size:12px;font-weight:700;letter-spacing:.06em;
  text-transform:uppercase;color:#fff;white-space:nowrap;max-width:170px;
  overflow:hidden;text-overflow:ellipsis}
.wac-replay-timeline{flex:1 1 260px;display:flex;align-items:center;gap:12px;
  min-width:180px}
.wac-replay-time{font-size:13px;font-weight:700;letter-spacing:.06em;
  font-variant-numeric:tabular-nums;white-space:nowrap;color:#fff}
.wac-replay-time .wac-replay-total{color:rgba(242,243,245,.55);font-weight:600}
.wac-replay-slider{position:relative;flex:1 1 auto;min-width:80px;display:flex;
  align-items:center}
.wac-replay-tooltip{position:absolute;bottom:calc(100% + 7px);left:0;
  transform:translateX(-50%);padding:3px 7px;border-radius:5px;
  background:rgba(12,13,17,.94);border:1px solid rgba(255,255,255,.24);
  color:#fff;font-size:11px;font-weight:700;letter-spacing:.04em;
  font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none;
  z-index:5;box-shadow:0 4px 14px rgba(0,0,0,.55)}
.wac-replay-tooltip[hidden]{display:none}
.wac-replay-tooltip::after{content:"";position:absolute;left:50%;top:100%;
  transform:translateX(-50%);border:4px solid transparent;
  border-top-color:rgba(12,13,17,.94)}
.wac-replay-ticks{position:absolute;left:7px;right:7px;top:50%;height:13px;
  transform:translateY(-50%);pointer-events:none;z-index:1}
.wac-replay-tick{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;
  background:#35d07f;border-radius:1px;box-shadow:0 0 2px rgba(0,0,0,.85)}
.wac-replay-range{position:relative;z-index:2;width:100%;flex:1 1 auto;
  appearance:none;-webkit-appearance:none;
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
.wac-replay-savegroup{margin-left:auto}
.wac-replay-savegroup .wac-replay-btn{padding:7px 10px;font-size:11px}
.wac-replay-status{font-size:11px;font-weight:700;letter-spacing:.05em;
  color:#7ee2a8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  max-width:270px;min-width:0}
.wac-replay-status.is-error{color:#ffb36b}
.wac-replay-status:empty{display:none}
.wac-replay-exit{margin-left:4px;border-color:rgba(225,6,0,.65);
  background:rgba(225,6,0,.14);flex:none}
.wac-replay-exit:hover:not(:disabled){background:#e10600;border-color:#e10600}
.wac-replay-empty{font-size:11px;font-weight:700;letter-spacing:.16em;
  text-transform:uppercase;color:rgba(242,243,245,.55);white-space:nowrap}
@media (max-width:1040px){
  .wac-replay-row-main{flex-wrap:wrap}
  .wac-replay-timeline{order:20;flex:1 1 100%;min-width:0}
  .wac-replay-exit{margin-left:auto}
}
@media (max-width:760px){
  .wac-replay{gap:6px;padding:8px 10px 10px}
  .wac-replay-row{gap:5px}
  .wac-replay-btn{min-height:30px;padding:6px 8px;font-size:11px}
  .wac-replay-play{width:42px;padding:5px 0}
  .wac-replay-tag{font-size:10px;padding:3px 8px 3px 6px}
  .wac-replay-lap{padding:6px 7px;font-size:10px}
  .wac-replay-rew{padding:6px 8px}
  .wac-replay-label{display:none}
  .wac-replay-cam-btn{min-width:0;padding:6px 8px}
  .wac-replay-cam-tag{display:none}
  .wac-replay-mode{font-size:11px}
  .wac-replay-focusname{max-width:90px;font-size:11px}
  .wac-replay-savegroup{margin-left:0}
  .wac-replay-status{order:30;flex:1 1 100%;max-width:none}
  .wac-replay-speeds .wac-replay-btn{min-width:30px;padding:6px 4px;font-size:10px}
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

const CAM_LABELS = {
  chase: 'Chase',
  tv: 'TV',
  cockpit: 'Cockpit',
  orbit: 'Orbit',
  hood: 'Hood',
  bumper: 'Bumper',
  chaseFar: 'Chase Far',
};

function fmtTooltipTime(t) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const tenths = Math.floor(t * 10 + 1e-6);
  const s = Math.floor(tenths / 10);
  const frac = tenths % 10;
  const sec = s % 60;
  const min = Math.floor(s / 60) % 60;
  const hr = Math.floor(s / 3600);
  const mm = String(min).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return hr > 0 ? `${hr}:${mm}:${ss}.${frac}` : `${mm}:${ss}.${frac}`;
}

function prettyMode(mode) {
  if (mode == null || mode === '') return '—';
  const key = String(mode);
  if (CAM_LABELS[key]) return CAM_LABELS[key];
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function jsonByteLength(text) {
  try {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text).length;
    }
  } catch (err) { /* fall back to code-unit count */ }
  return text.length;
}

function decimateFrames(frames, stride) {
  if (stride <= 1) return frames.slice();
  const out = [];
  for (let i = 0; i < frames.length; i += stride) out.push(frames[i]);
  const last = frames[frames.length - 1];
  if (out[out.length - 1] !== last) {
    if (out.length < 2) out.push(last);
    else out[out.length - 1] = last;
  }
  return out;
}

// Shrink a serializable replay payload until its JSON fits the browser
// storage budget: downsample frames evenly (first and last kept so duration
// and endpoints survive), then drop metadata as a last resort.
function compactReplayPayload(raw) {
  let data;
  try {
    data = JSON.parse(JSON.stringify(raw));
  } catch (err) {
    return null;
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.frames)
      || !data.frames.length) {
    return null;
  }
  if (!data.savedAt) data.savedAt = new Date().toISOString();
  let text = JSON.stringify(data);
  let bytes = jsonByteLength(text);
  if (bytes <= MAX_SAVE_BYTES) return { data, bytes, compacted: false };

  const original = data.frames.slice();
  const originalHz = Number(data.sampleHz);
  let stride = 1;
  while (bytes > MAX_SAVE_BYTES && data.frames.length > 2) {
    const want = Math.max(
      2,
      Math.floor(data.frames.length * (MAX_SAVE_BYTES / bytes) * 0.9),
    );
    const nextStride = Math.max(stride + 1, Math.ceil(original.length / want));
    if (nextStride <= stride) break;
    stride = nextStride;
    data.frames = decimateFrames(original, stride);
    data.compacted = true;
    if (Number.isFinite(originalHz) && originalHz > 0) {
      data.sampleHz = Math.max(0.1, Math.round((originalHz / stride) * 1000) / 1000);
    }
    text = JSON.stringify(data);
    bytes = jsonByteLength(text);
  }
  if (bytes > MAX_SAVE_BYTES && data.meta && typeof data.meta === 'object') {
    data.meta = {};
    text = JSON.stringify(data);
    bytes = jsonByteLength(text);
  }
  if (bytes > MAX_SAVE_BYTES) return null;
  return { data, bytes, compacted: true };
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
    <div class="wac-replay-row wac-replay-row-main">
      <div class="wac-replay-tag"><span>Replay</span></div>
      <button type="button" class="wac-replay-btn wac-replay-skip"
        data-act="restart" aria-label="Restart replay" title="Restart (Home)">|&#9664;</button>
      <button type="button" class="wac-replay-btn wac-replay-skip"
        data-act="back10" aria-label="Back 10 seconds" title="Back 10s (J)">-10s</button>
      <button type="button" class="wac-replay-btn wac-replay-play"
        data-act="play" aria-label="Play" title="Play / pause (Space)">${ICON_PLAY}</button>
      <button type="button" class="wac-replay-btn wac-replay-skip"
        data-act="fwd10" aria-label="Forward 10 seconds" title="Forward 10s (L)">+10s</button>
      <button type="button" class="wac-replay-btn wac-replay-skip wac-replay-lap"
        data-act="prevLap" aria-label="Previous lap" title="Previous lap (PageUp)">&lt; Lap</button>
      <button type="button" class="wac-replay-btn wac-replay-skip wac-replay-lap"
        data-act="nextLap" aria-label="Next lap" title="Next lap (PageDown)">Lap &gt;</button>
      <div class="wac-replay-timeline">
        <span class="wac-replay-time"><span data-el="cur">0:00.0</span>
          <span class="wac-replay-total">/ <span data-el="total">0:00.0</span></span></span>
        <div class="wac-replay-slider" data-el="slider">
          <div class="wac-replay-tooltip" data-el="tooltip" hidden aria-hidden="true"></div>
          <div class="wac-replay-ticks" data-el="ticks" aria-hidden="true"></div>
          <input type="range" class="wac-replay-range" data-el="range"
            min="0" max="1000" step="1" value="0" aria-label="Replay timeline">
        </div>
      </div>
      <button type="button" class="wac-replay-btn wac-replay-exit"
        data-act="exit" title="Exit replay (Esc)">Exit</button>
    </div>
    <div class="wac-replay-row wac-replay-row-sub">
      <div class="wac-replay-group wac-replay-speeds" role="group" aria-label="Playback speed">
        ${SPEEDS.map(
          (s) =>
            `<button type="button" class="wac-replay-btn" data-speed="${s}"
               aria-pressed="false" aria-label="Speed ${s} times">${s}&times;</button>`,
        ).join('')}
      </div>
      <button type="button" class="wac-replay-btn wac-replay-rew"
        data-act="rewind" aria-pressed="false" aria-label="Rewind playback"
        title="Rewind playback">Rew</button>
      <div class="wac-replay-group">
        <button type="button" class="wac-replay-btn wac-replay-cam-btn" data-act="camera"
          aria-label="Camera mode" title="Cycle camera mode: Chase / TV / Cockpit / Orbit (C)">
          <span class="wac-replay-cam-tag">Cam</span>
          <span class="wac-replay-mode" data-el="mode">—</span>
        </button>
      </div>
      <div class="wac-replay-group" data-el="focusGroup" hidden>
        <span class="wac-replay-label">Focus</span>
        <button type="button" class="wac-replay-btn" data-act="focusPrev"
          aria-label="Previous car" title="Previous car ([)">&#8249;</button>
        <span class="wac-replay-focusname" data-el="focusName"></span>
        <button type="button" class="wac-replay-btn" data-act="focusNext"
          aria-label="Next car" title="Next car (])">&#8250;</button>
      </div>
      <span class="wac-replay-status" data-el="status" role="status" aria-live="polite"></span>
      <div class="wac-replay-group wac-replay-savegroup">
        <button type="button" class="wac-replay-btn" data-act="save"
          aria-label="Save replay to browser storage" title="Save replay to browser storage">Save</button>
        <button type="button" class="wac-replay-btn" data-act="export"
          aria-label="Export replay as JSON file" title="Export replay as JSON file">Export</button>
      </div>
      <span class="wac-replay-empty" data-el="empty" hidden>No replay loaded</span>
    </div>`;
  rootEl.appendChild(bar);

  const $ = (sel) => bar.querySelector(sel);
  const playBtn = $('[data-act="play"]');
  const sliderEl = $('[data-el="slider"]');
  const tooltipEl = $('[data-el="tooltip"]');
  const range = $('[data-el="range"]');
  const ticksEl = $('[data-el="ticks"]');
  const curEl = $('[data-el="cur"]');
  const totalEl = $('[data-el="total"]');
  const modeEl = $('[data-el="mode"]');
  const focusGroup = $('[data-el="focusGroup"]');
  const focusNameEl = $('[data-el="focusName"]');
  const emptyEl = $('[data-el="empty"]');
  const statusEl = $('[data-el="status"]');
  const speedBtns = Array.from(bar.querySelectorAll('[data-speed]'));
  const rewBtn = $('[data-act="rewind"]');
  const prevLapBtn = $('[data-act="prevLap"]');
  const nextLapBtn = $('[data-act="nextLap"]');
  const cameraBtn = $('[data-act="camera"]');
  const focusPrevBtn = $('[data-act="focusPrev"]');
  const focusNextBtn = $('[data-act="focusNext"]');
  const saveBtn = $('[data-act="save"]');
  const exportBtn = $('[data-act="export"]');
  const exitBtn = $('[data-act="exit"]');
  const skipBtns = [$('[data-act="restart"]'), $('[data-act="back10"]'),
    $('[data-act="fwd10"]')];
  const canSerialize = typeof game.getSerializableReplay === 'function';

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
  // Focus fallback (no game.focusCar / replayPlayer.focusCar): remember whose
  // car the camera was following so unmount can hand it back untouched.
  const origPlayerIndex =
    Number.isInteger(game.playerIndex) ? game.playerIndex : null;
  if (origPlayerIndex != null) state.focusIndex = origPlayerIndex;
  // Last-rendered values, so per-frame update() touches the DOM only on change.
  const shown = {
    cur: null, total: null, permille: -1, playing: null, speed: null,
    mode: null, focusName: null, hasPlayer: null, focusVisible: null,
    ticksKey: null, lapDisabled: null,
  };
  let alive = true;
  let statusTimer = 0;
  let localOrbitActive = false;
  let orbitBaseMode = null;
  const pendingUrls = [];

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

  function showStatus(msg, isError) {
    if (!alive) return;
    if (statusTimer) { clearTimeout(statusTimer); statusTimer = 0; }
    statusEl.textContent = msg || '';
    statusEl.classList.toggle('is-error', !!isError);
    if (!msg) return;
    statusTimer = setTimeout(() => {
      statusTimer = 0;
      if (!alive) return;
      statusEl.textContent = '';
      statusEl.classList.remove('is-error');
    }, isError ? 4500 : 2200);
  }

  // --- lap markers ---------------------------------------------------------
  function normaliseMarkers(raw) {
    let list = raw;
    if (list && !Array.isArray(list) && typeof list === 'object') {
      if (Array.isArray(list.markers)) list = list.markers;
      else if (Array.isArray(list.lapMarkers)) list = list.lapMarkers;
    }
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const m of list) {
      if (typeof m === 'number' && Number.isFinite(m)) {
        out.push({ t: m, car: null });
      } else if (m && typeof m === 'object') {
        if (m.type !== undefined && m.type !== 'lap') continue;
        const t = Number.isFinite(m.t) ? m.t
          : Number.isFinite(m.time) ? m.time : NaN;
        if (!Number.isFinite(t)) continue;
        out.push({ t, car: Number.isInteger(m.car) ? m.car : null });
      }
    }
    if (!out.length) return [];
    const withCar = out.filter((m) => m.car != null);
    const focused = withCar.filter((m) => m.car === state.focusIndex);
    const use = focused.length ? focused : out;
    return use.map((m) => m.t).sort((a, b) => a - b);
  }

  function lapMarkers() {
    if (typeof game.getReplayLapMarkers === 'function') {
      const fromGame = normaliseMarkers(call(game.getReplayLapMarkers, game));
      if (fromGame.length) return fromGame;
    }
    const p = player();
    if (!p) return [];
    try {
      if (Array.isArray(p.lapTimes)) {
        const times = p.lapTimes.filter((t) => Number.isFinite(t));
        if (times.length) return times.slice().sort((a, b) => a - b);
      }
      if (Array.isArray(p.markers)) {
        return normaliseMarkers(p.markers);
      }
    } catch (err) { /* marker getter unavailable */ }
    return [];
  }

  function refreshTicks(markers) {
    const dur = state.duration;
    const key = dur > 0
      ? `${dur.toFixed(3)}|${markers.map((t) => t.toFixed(3)).join(',')}`
      : '0';
    if (shown.ticksKey === key) return;
    shown.ticksKey = key;
    ticksEl.replaceChildren();
    if (!(dur > 0)) return;
    for (const t of markers) {
      if (!Number.isFinite(t)) continue;
      const pct = Math.min(100, Math.max(0, (t / dur) * 100));
      const tick = document.createElement('span');
      tick.className = 'wac-replay-tick';
      tick.style.left = `${pct.toFixed(3)}%`;
      tick.title = `Lap ${fmtTime(t)}`;
      ticksEl.appendChild(tick);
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
      rewBtn.disabled = off;
      saveBtn.disabled = off || !canSerialize;
      exportBtn.disabled = off || !canSerialize;
      emptyEl.hidden = !off;
      shown.lapDisabled = null; // recompute lap-nav state below
    }
    // Duration can arrive after the player does; keep the slider honest.
    const rangeOff = !state.hasPlayer || !(state.duration > 0);
    if (range.disabled !== rangeOff) range.disabled = rangeOff;

    const markers = lapMarkers();
    refreshTicks(markers);
    const p = player();
    const lapApi = !!p && (typeof p.seekPrevLap === 'function'
      || typeof p.seekNextLap === 'function');
    const lapOff = !state.hasPlayer || (!markers.length && !lapApi);
    if (shown.lapDisabled !== lapOff) {
      shown.lapDisabled = lapOff;
      prevLapBtn.disabled = lapOff;
      nextLapBtn.disabled = lapOff;
    }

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
      const mag = Math.abs(state.speed);
      for (const b of speedBtns) {
        const active = Math.abs(Number(b.dataset.speed) - mag) < 1e-6;
        b.classList.toggle('wac-replay-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      const rewinding = state.speed < 0;
      rewBtn.classList.toggle('wac-replay-active', rewinding);
      rewBtn.setAttribute('aria-pressed', rewinding ? 'true' : 'false');
      rewBtn.setAttribute(
        'aria-label',
        rewinding ? 'Rewind on — switch to forward playback' : 'Rewind playback',
      );
      rewBtn.title = rewinding
        ? 'Rewinding — click for forward playback'
        : 'Rewind playback';
    }

    const mode = prettyMode(state.cameraMode);
    if (shown.mode !== mode) {
      shown.mode = mode;
      modeEl.textContent = mode;
      cameraBtn.setAttribute(
        'aria-label',
        mode === '—' ? 'Cycle camera mode' : `Camera mode: ${mode} (click to cycle)`,
      );
    }
    cameraBtn.disabled = !(
      typeof game.cycleCamera === 'function' ||
      typeof game.setCamera === 'function' ||
      (game.cameraRig && (typeof game.cameraRig.cycleMode === 'function' ||
        typeof game.cameraRig.setMode === 'function')));
    if (!state.hasPlayer || !(state.duration > 0)) tooltipEl.hidden = true;

    const carCount = p && Number.isFinite(p.carCount) ? p.carCount : 0;
    const focusVisible = typeof game.focusCar === 'function' ||
      typeof (p && p.focusCar) === 'function' ||
      entries().length > 1 || carCount > 1;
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
      else {
        if (replayState()) replayState().playing = true;
        if (p) call(p.play, p);
      }
    } else {
      if (typeof game.pauseReplay === 'function') call(game.pauseReplay, game);
      else {
        if (replayState()) replayState().playing = false;
        if (p) call(p.pause, p);
      }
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
    else {
      if (replayState()) replayState().t = clamped;
      const p = player();
      if (p) call(p.seek, p, clamped);
    }
    state.time = clamped;
    render();
  }

  function frameStep(dir) {
    if (!hasTransport()) return;
    setPlaying(false);
    seekTo(state.time + dir / 30);
  }

  function setSpeed(s) {
    if (!hasTransport() || !Number.isFinite(s) || s === 0) return;
    const mag = Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.abs(s)));
    const signed = s < 0 ? -mag : mag;
    if (typeof game.setReplaySpeed === 'function') call(game.setReplaySpeed, game, signed);
    else {
      if (replayState()) replayState().speed = signed;
      const p = player();
      if (p) call(p.setSpeed, p, signed);
    }
    state.speed = signed;
    render();
  }

  function stepSpeed(dir) {
    if (!hasTransport()) return;
    const mag = Math.abs(state.speed) || 1;
    let next;
    if (dir > 0) {
      next = SPEEDS.find((s) => s > mag + 1e-6) ?? SPEEDS[SPEEDS.length - 1];
    } else {
      next = [...SPEEDS].reverse().find((s) => s < mag - 1e-6) ?? SPEEDS[0];
    }
    const signed = state.speed < 0 ? -next : next;
    if (signed !== state.speed) setSpeed(signed);
  }

  function toggleRewind() {
    if (!hasTransport()) return;
    const mag = Math.abs(state.speed) || 1;
    setSpeed(state.speed < 0 ? mag : -mag);
  }

  function jumpLap(dir) {
    if (!hasTransport()) return;
    const markers = lapMarkers();
    if (markers.length) {
      let target;
      if (dir > 0) {
        const next = markers.find((t) => t > state.time + LAP_LEAD_SEC + 0.05);
        target = next === undefined ? state.duration : Math.max(0, next - LAP_LEAD_SEC);
      } else {
        let prev = null;
        for (const t of markers) {
          if (t < state.time + LAP_LEAD_SEC - 0.05) prev = t;
          else break;
        }
        target = prev === null ? 0 : Math.max(0, prev - LAP_LEAD_SEC);
      }
      if (state.duration > 0) target = Math.min(state.duration, Math.max(0, target));
      seekTo(target);
      return;
    }
    const p = player();
    const fn = p && (dir > 0 ? p.seekNextLap : p.seekPrevLap);
    if (typeof fn !== 'function') return;
    const result = call(fn, p);
    if (Number.isFinite(result)) {
      if (typeof game.seekReplay === 'function') call(game.seekReplay, game, result);
      else if (replayState()) replayState().t = result;
      state.time = result;
      render();
    }
  }

  const CAM_MODES = ['chase', 'tv', 'cockpit', 'orbit'];
  function cycleCamera() {
    const rig = game.cameraRig;
    const cur = state.cameraMode || game.cameraMode
      || (rig && (rig.mode != null ? rig.mode : rig.currentMode)) || 'chase';
    const next = CAM_MODES[(CAM_MODES.indexOf(cur) + 1) % CAM_MODES.length];
    let result;
    if (typeof game.setCamera === 'function') {
      if (localOrbitActive && next !== 'orbit') {
        localOrbitActive = false;
        orbitBaseMode = null;
      }
      result = call(game.setCamera, game, next);
      if (result === next || game.cameraMode === next) {
        state.cameraMode = next;
      } else if (next === 'orbit' && rig && typeof rig.setMode === 'function') {
        // Core Game.setCamera ignores 'orbit'; ensure cockpit interior isn't
        // left active underneath the orbit camera, then drive the rig directly.
        if (game.cameraMode === 'cockpit') call(game.setCamera, game, 'chase');
        orbitBaseMode = game.cameraMode || null;
        localOrbitActive = true;
        call(rig.setMode, rig, 'orbit');
        state.cameraMode = 'orbit';
      } else if (typeof game.cycleCamera === 'function') {
        result = call(game.cycleCamera, game);
        if (typeof result === 'string' && result) state.cameraMode = result;
      } else if (typeof result === 'string' && result) {
        state.cameraMode = result;
      }
    } else if (typeof game.cycleCamera === 'function') {
      localOrbitActive = false;
      orbitBaseMode = null;
      result = call(game.cycleCamera, game);
      if (typeof result === 'string' && result) state.cameraMode = result;
      else if (game.cameraMode != null) state.cameraMode = game.cameraMode;
      else if (rig && rig.mode != null) state.cameraMode = rig.mode;
      else if (rig && rig.currentMode != null) state.cameraMode = rig.currentMode;
    } else if (rig && typeof rig.setMode === 'function') {
      localOrbitActive = false;
      orbitBaseMode = null;
      result = call(rig.setMode, rig, next);
      state.cameraMode = typeof result === 'string' && result ? result : (rig.mode ?? next);
    } else if (rig && typeof rig.cycleMode === 'function') {
      localOrbitActive = false;
      orbitBaseMode = null;
      result = call(rig.cycleMode, rig);
      if (typeof result === 'string' && result) state.cameraMode = result;
      else if (rig.mode != null) state.cameraMode = rig.mode;
      else if (rig.currentMode != null) state.cameraMode = rig.currentMode;
    } else return;
    render();
  }

  function stepFocus(dir) {
    const list = entries();
    const p = player();
    const count = list.length || (p && Number.isFinite(p.carCount) ? p.carCount : 0);
    if (typeof game.focusCar === 'function') {
      let next = state.focusIndex + dir;
      if (count > 0) next = ((next % count) + count) % count;
      const result = call(game.focusCar, game, next);
      if (result && typeof result === 'object') {
        state.focusIndex = Number.isInteger(result.index) ? result.index : next;
        const e = entries()[state.focusIndex];
        state.focusName = result.name != null ? String(result.name)
          : e ? entryName(e, state.focusIndex) : null;
      } else if (typeof result === 'number' && Number.isFinite(result)) {
        state.focusIndex = result; // game wrapped/clamped the index
        const e = entries()[result];
        state.focusName = e ? entryName(e, result) : null;
      } else if (typeof result === 'string' && result) {
        state.focusIndex = next;
        state.focusName = result;
      } else {
        state.focusIndex = count > 0 ? ((next % count) + count) % count : next;
        const e = entries()[state.focusIndex];
        state.focusName = e ? entryName(e, state.focusIndex) : null;
      }
      render();
      return;
    }
    // Prefer the replay player's own focus API when the game has no
    // focusCar() hook; never touch game.playerIndex in that case either.
    if (p && typeof p.focusCar === 'function') {
      let next = state.focusIndex + dir;
      if (count > 0) next = ((next % count) + count) % count;
      let result;
      try { result = p.focusCar(next); } catch (err) { result = next; }
      state.focusIndex = Number.isFinite(result) ? result : next;
      const e = entries()[state.focusIndex];
      state.focusName = e ? entryName(e, state.focusIndex) : null;
      render();
      return;
    }
    if (list.length < 2) return;
    state.focusIndex = ((state.focusIndex + dir) % list.length + list.length) % list.length;
    state.focusName = entryName(list[state.focusIndex], state.focusIndex);
    // The replay camera/audio follow entries[playerIndex]; point it at
    // the focused car (restored on unmount).
    try { game.playerIndex = state.focusIndex; } catch (err) { /* read-only */ }
    render();
  }

  // --- save / export -------------------------------------------------------
  function replayPayload() {
    if (typeof game.getSerializableReplay !== 'function') return null;
    const data = call(game.getSerializableReplay, game);
    if (!data || typeof data !== 'object') return null;
    if (Array.isArray(data.frames) && data.frames.length) return data;
    if (data.replay && typeof data.replay === 'object'
        && Array.isArray(data.replay.frames) && data.replay.frames.length) {
      return data.replay;
    }
    return null;
  }

  function readSavedList() {
    try {
      const ls = globalThis.localStorage;
      if (!ls || typeof ls.getItem !== 'function') return [];
      const raw = ls.getItem(STORAGE_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list.filter((r) => r && typeof r === 'object') : [];
    } catch (err) {
      return [];
    }
  }

  function saveReplay() {
    const raw = replayPayload();
    if (!raw) {
      showStatus('Nothing to save', true);
      return false;
    }
    const packed = compactReplayPayload(raw);
    if (!packed) {
      showStatus(STATUS_TOO_LARGE, true);
      return false;
    }
    const entry = packed.data;
    entry.id = 'rep-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    const next = [entry, ...readSavedList()].slice(0, MAX_SAVED_REPLAYS);
    let ls = null;
    try { ls = globalThis.localStorage; } catch (err) { ls = null; }
    let stored = false;
    if (ls && typeof ls.setItem === 'function') {
      // If the quota is tight, evict the oldest entries first; a lone replay
      // that still will not fit falls through to the Export hint.
      for (let count = next.length; count >= 1; count--) {
        try {
          ls.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, count)));
          stored = true;
          break;
        } catch (err) {
          stored = false;
        }
      }
    }
    if (!stored) {
      showStatus(STATUS_TOO_LARGE, true);
      return false;
    }
    showStatus('Saved', false);
    return true;
  }

  function exportReplay() {
    const raw = replayPayload();
    if (!raw) {
      showStatus('Nothing to export', true);
      return false;
    }
    let text;
    try {
      text = JSON.stringify(raw, null, 2);
    } catch (err) {
      showStatus('Export failed', true);
      return false;
    }
    const meta = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
    const trackRaw = raw.trackId ?? meta.trackId ?? raw.track ?? meta.track ?? 'unknown';
    const track = String(trackRaw).replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'unknown';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `webac-replay-${track}-${stamp}.json`;
    try {
      const blob = new Blob([text], { type: 'application/json' });
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        showStatus('Export failed', true);
        return false;
      }
      const href = URL.createObjectURL(blob);
      pendingUrls.push(href);
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => {
        const i = pendingUrls.indexOf(href);
        if (i >= 0) pendingUrls.splice(i, 1);
        try { URL.revokeObjectURL(href); } catch (err) { /* already gone */ }
      }, 1000);
      showStatus('Exported', false);
      return true;
    } catch (err) {
      showStatus('Export failed', true);
      return false;
    }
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
  prevLapBtn.addEventListener('click', () => jumpLap(-1));
  nextLapBtn.addEventListener('click', () => jumpLap(1));
  rewBtn.addEventListener('click', toggleRewind);
  cameraBtn.addEventListener('click', cycleCamera);
  focusPrevBtn.addEventListener('click', () => stepFocus(-1));
  focusNextBtn.addEventListener('click', () => stepFocus(1));
  saveBtn.addEventListener('click', saveReplay);
  exportBtn.addEventListener('click', exportReplay);
  exitBtn.addEventListener('click', exit);
  for (const b of speedBtns) {
    b.addEventListener('click', () => setSpeed(Number(b.dataset.speed)));
  }

  // Scrubber hover timestamp tooltip (positioned absolutely, zero layout shift).
  function updateTooltip(e) {
    if (!alive || !state.hasPlayer || !(state.duration > 0)) {
      tooltipEl.hidden = true;
      return;
    }
    const rect = range.getBoundingClientRect();
    if (!(rect.width > 0)) { tooltipEl.hidden = true; return; }
    const inset = Math.min(7, rect.width * 0.05);
    const trackW = Math.max(1, rect.width - inset * 2);
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left - inset) / trackW));
    const hoverT = frac * state.duration;
    const markers = lapMarkers();
    let label = fmtTooltipTime(hoverT);
    if (markers.length) {
      let lap = 1;
      for (const mt of markers) {
        if (hoverT >= mt) lap++;
        else break;
      }
      label = `${label} · Lap ${lap}`;
    }
    tooltipEl.textContent = label;
    tooltipEl.hidden = false;
    const rawX = inset + frac * trackW;
    const halfW = tooltipEl.offsetWidth > 0 ? tooltipEl.offsetWidth / 2 : 24;
    const clampedX = Math.min(Math.max(halfW, rawX), Math.max(halfW, rect.width - halfW));
    tooltipEl.style.left = `${clampedX.toFixed(1)}px`;
  }
  function hideTooltip() { tooltipEl.hidden = true; }
  sliderEl.addEventListener('pointerenter', updateTooltip);
  sliderEl.addEventListener('pointermove', updateTooltip);
  sliderEl.addEventListener('pointerleave', hideTooltip);
  sliderEl.addEventListener('pointercancel', hideTooltip);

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
    if (!alive || game.photoActive || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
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
      case 'PageUp':
        handled();
        if (!e.repeat) jumpLap(-1);
        break;
      case 'PageDown':
        handled();
        if (!e.repeat) jumpLap(1);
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
      if (Number.isFinite(speed) && speed !== 0) {
        const mag = Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.abs(speed)));
        state.speed = speed < 0 ? -mag : mag;
      }

      const rig = game.cameraRig;
      if (localOrbitActive) {
        const gm = game.cameraMode;
        const rm = rig && (rig.mode != null ? rig.mode : rig.currentMode);
        if ((gm != null && gm !== orbitBaseMode) || (rm != null && rm !== 'orbit')) {
          localOrbitActive = false;
          orbitBaseMode = null;
        }
      }
      const cameraMode = localOrbitActive
        ? 'orbit'
        : pick(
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
      if (statusTimer) { clearTimeout(statusTimer); statusTimer = 0; }
      for (const href of pendingUrls.splice(0)) {
        try { URL.revokeObjectURL(href); } catch (err) { /* ignore */ }
      }
      window.removeEventListener('keydown', onKeyDown, true);
      if (localOrbitActive) {
        const rig = game.cameraRig;
        if (rig && typeof rig.setMode === 'function') {
          call(rig.setMode, rig, orbitBaseMode || 'chase');
        }
        localOrbitActive = false;
        orbitBaseMode = null;
      }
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
