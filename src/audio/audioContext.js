// audioContext.js — shared Web Audio context + bus graph for WEB-AC.
//
// Everything audio in the game (engine synth, SFX, music) routes through the
// single lazy AudioContext owned by this module. No samples anywhere: all
// sound is synthesised by the modules that connect to these buses.
//
// Bus graph
// ---------
//
//   musicGain()   ──┐
//   sfxGain()     ──┤
//   engineGain()  ──┼──> masterGain() ──> limiter ──> ctx.destination
//   ambientGain() ──┘        (gain)     (Dynamics-
//                                        Compressor)
//
// - Sub-buses (music / sfx / engine) let settings and game state mix the
//   three families independently; each defaults below unity for headroom.
// - masterGain() is the overall volume control (settings screen).
// - The limiter is a fast, high-ratio DynamicsCompressor acting as a
//   brick-wall-ish safety net so stacked engine + skid + kerb + UI sounds
//   cannot clip harshly at the destination. If DynamicsCompressor is
//   unavailable the master bus connects straight to the destination.
//
// Lifecycle / autoplay policy
// ---------------------------
// Browsers refuse to start an AudioContext before a user gesture, so the
// context is created lazily on first use and starts 'suspended' if that
// happens before a gesture. Call unlockAudio() from a click / keydown /
// touch handler (e.g. the first menu interaction): it creates the context,
// plays a 1-sample silent buffer (the classic iOS/Safari unlock) and
// resume()s. getAudioContext() also attempts a resume() on every call while
// suspended, so any later gesture-driven call path recovers automatically.
//
// Defensive contract
// ------------------
// Nothing in this module throws. In Node (tests), in a browser without Web
// Audio, or if context creation fails, getters return null and setters are
// harmless no-ops that still remember the requested volume (applied if a
// context is created later). Callers must null-check the nodes they get.

/** Default bus volumes (0..1), applied when the graph is first built. */
export const DEFAULT_VOLUMES = Object.freeze({
  master: 0.8,
  music: 0.7,
  sfx: 0.9,
  engine: 0.9,
  ambient: 0.85,
});

// Requested volumes, remembered even before/without a context so settings
// loaded at boot take effect whenever audio actually starts.
const volumes = { ...DEFAULT_VOLUMES };

// Singleton graph state. All null until the first successful creation.
let ctx = null;
let masterNode = null;
let limiterNode = null;
let musicNode = null;
let sfxNode = null;
let engineNode = null;
let ambientNode = null;
let lastResumeAt = 0; // throttle resume() spam from per-frame getters

// Set when context construction threw, so plain getters don't retry (and
// spam the console) on every frame. unlockAudio() clears it and retries,
// since a failure before a user gesture may succeed after one.
let creationFailed = false;

// White-noise buffers, cached per context: WeakMap<ctx, Map<seconds, buffer>>.
const noiseCache = new WeakMap();

/** Clamp to a finite 0..1 volume; non-finite input keeps `fallback`. */
function clampVolume(v, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

/** The AudioContext constructor for this environment, or null. */
function audioContextCtor() {
  try {
    const g = globalThis;
    const Ctor = g.AudioContext || g.webkitAudioContext;
    return typeof Ctor === 'function' ? Ctor : null;
  } catch {
    return null;
  }
}

/**
 * True if this environment has Web Audio at all. Pure capability check:
 * does not create a context, so it is safe to call during boot / in Node.
 */
export function isAudioAvailable() {
  return audioContextCtor() !== null;
}

/** Apply a stored volume to a gain node, click-free when possible. */
function applyVolume(node, value) {
  if (!node || !node.gain) return;
  try {
    if (ctx && typeof node.gain.setTargetAtTime === 'function') {
      // ~30 ms smoothing avoids zipper noise / clicks on slider drags.
      node.gain.setTargetAtTime(value, ctx.currentTime, 0.03);
    } else {
      node.gain.value = value;
    }
  } catch {
    try { node.gain.value = value; } catch { /* node is gone; ignore */ }
  }
}

/** Build master -> limiter -> destination and the three sub-buses. */
function buildGraph(context) {
  masterNode = context.createGain();
  masterNode.gain.value = volumes.master;

  try {
    limiterNode = context.createDynamicsCompressor();
    // Brick-wall-ish: only catches peaks near full scale.
    limiterNode.threshold.value = -3.5; // dB — peaks only, no programme squash
    limiterNode.knee.value = 1;         // near-hard knee
    limiterNode.ratio.value = 16;
    limiterNode.attack.value = 0.0015;  // catch crash/kick transients
    limiterNode.release.value = 0.14;   // fast enough to avoid audible pumping
    masterNode.connect(limiterNode);
    limiterNode.connect(context.destination);
  } catch {
    limiterNode = null;
    masterNode.connect(context.destination);
  }

  const makeBus = (value) => {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(masterNode);
    return node;
  };
  musicNode = makeBus(volumes.music);
  sfxNode = makeBus(volumes.sfx);
  engineNode = makeBus(volumes.engine);
  ambientNode = makeBus(volumes.ambient);
}

/** Drop all graph references (context closed or creation failed). */
function resetGraph() {
  ctx = null;
  masterNode = null;
  limiterNode = null;
  musicNode = null;
  sfxNode = null;
  engineNode = null;
  ambientNode = null;
}

/** Fire-and-forget resume() attempt; never throws, never rejects unhandled. */
function tryResume(context, force = false) {
  try {
    const now = Date.now();
    if (!force && now - lastResumeAt < 300) return;
    if (context.state === 'suspended' || context.state === 'interrupted') {
      lastResumeAt = now;
      const p = context.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch { /* stays suspended until a gesture unlocks it */ }
}

/**
 * The shared AudioContext, created lazily on first call (webkit-prefixed
 * fallback included), or null in Node / no-audio environments / on failure.
 * Attempts resume() whenever the context is suspended. Note the returned
 * context may still be 'suspended' until unlockAudio() runs inside a user
 * gesture — nodes can be built and connected regardless; they simply make
 * no sound until it runs.
 */
export function getAudioContext() {
  try {
    if (ctx) {
      if (ctx.state === 'closed') {
        resetGraph(); // fall through and recreate
      } else {
        tryResume(ctx);
        return ctx;
      }
    }
    if (creationFailed) return null;

    const Ctor = audioContextCtor();
    if (!Ctor) return null;

    let context;
    try {
      context = new Ctor({ latencyHint: 'interactive' });
    } catch {
      context = new Ctor(); // older Safari rejects the options object
    }
    ctx = context;
    buildGraph(context);
    try {
      context.addEventListener?.('statechange', () => {
        if (context.state === 'interrupted') tryResume(context, true);
      });
    } catch { /* optional */ }
    tryResume(context);
    return ctx;
  } catch {
    creationFailed = true;
    resetGraph();
    return null;
  }
}

/**
 * Master bus: connect nothing here directly except via the sub-buses;
 * exposed for metering / analysers / advanced routing. Routes through the
 * limiter to the destination. Null when audio is unavailable.
 */
export function masterGain() {
  return getAudioContext() ? masterNode : null;
}

/** Music sub-bus (synth soundtrack) -> master. Null when unavailable. */
export function musicGain() {
  return getAudioContext() ? musicNode : null;
}

/** SFX sub-bus (tyres, kerbs, wind, collisions, UI) -> master. */
export function sfxGain() {
  return getAudioContext() ? sfxNode : null;
}

/** Engine sub-bus (player + opponent engine synths) -> master. */
export function engineGain() {
  return getAudioContext() ? engineNode : null;
}

/** Ambient sub-bus (crowd / rain / wind beds) -> master. */
export function ambientGain() {
  return getAudioContext() ? ambientNode : null;
}

/** The safety limiter node (metering only; do not connect sources here). */
export function limiter() {
  return getAudioContext() ? limiterNode : null;
}

/**
 * Set overall volume (0..1, clamped; linear gain). Safe before the context
 * exists — the value is stored and applied at graph creation. Returns the
 * clamped value actually stored.
 */
export function setMasterVolume(v) {
  volumes.master = clampVolume(v, volumes.master);
  applyVolume(masterNode, volumes.master);
  return volumes.master;
}

/** Set music-bus volume (0..1, clamped). Returns the stored value. */
export function setMusicVolume(v) {
  volumes.music = clampVolume(v, volumes.music);
  applyVolume(musicNode, volumes.music);
  return volumes.music;
}

/** Set SFX-bus volume (0..1, clamped). Returns the stored value. */
export function setSfxVolume(v) {
  volumes.sfx = clampVolume(v, volumes.sfx);
  applyVolume(sfxNode, volumes.sfx);
  return volumes.sfx;
}

/** Set engine-bus volume (0..1, clamped). Returns the stored value. */
export function setEngineVolume(v) {
  volumes.engine = clampVolume(v, volumes.engine);
  applyVolume(engineNode, volumes.engine);
  return volumes.engine;
}

/** Set ambient-bus volume (0..1, clamped). Returns the stored value. */
export function setAmbientVolume(v) {
  volumes.ambient = clampVolume(v, volumes.ambient);
  applyVolume(ambientNode, volumes.ambient);
  return volumes.ambient;
}

const BUS_SETTERS = {
  master: setMasterVolume, music: setMusicVolume, sfx: setSfxVolume,
  engine: setEngineVolume, ambient: setAmbientVolume,
};

/** Generic bus setter: setBusVolume('sfx', 0.5). Unknown bus -> null. */
export function setBusVolume(bus, v) {
  const fn = BUS_SETTERS[String(bus || '').toLowerCase()];
  return fn ? fn(v) : null;
}

/** Snapshot of the currently stored bus volumes ({master,music,sfx,engine,ambient}). */
export function getVolumes() {
  return { ...volumes };
}

/**
 * Unlock audio from inside a user gesture (click / keydown / touchend):
 * creates the context if needed, plays a 1-sample silent buffer (required
 * by iOS/Safari to move the context to 'running'), and resume()s.
 * Returns a Promise<boolean> — true once the context is running. Safe to
 * call repeatedly and fire-and-forget; never throws or rejects.
 */
export async function unlockAudio() {
  try {
    creationFailed = false; // a gesture may succeed where boot failed
    const context = getAudioContext();
    if (!context) return false;

    try {
      const buffer = context.createBuffer(1, 1, context.sampleRate);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(0);
    } catch { /* silent-buffer trick unsupported; resume may still work */ }

    if (context.state !== 'running') {
      lastResumeAt = Date.now();
      try { await context.resume(); } catch { /* still locked */ }
    }
    return context.state === 'running';
  } catch {
    return false;
  }
}

let gestureUnlockInstalled = false;

/**
 * Install one-shot pointer/key/touch listeners that unlockAudio() on the
 * first real user gesture, then remove themselves once running. Installed
 * automatically on import in a browser; call manually only for a custom
 * target. Returns an uninstall function. No-op (returns () => {}) in Node.
 */
export function installAudioUnlock(target) {
  const t = target || (typeof document !== 'undefined' ? document : null);
  if (!t || typeof t.addEventListener !== 'function') return () => {};
  if (!target && gestureUnlockInstalled) return () => {};
  if (!target) gestureUnlockInstalled = true;
  const events = ['pointerdown', 'keydown', 'touchend'];
  const opts = { capture: true, passive: true };
  const off = () => {
    for (const e of events) { try { t.removeEventListener(e, onGesture, opts); } catch { /* ignore */ } }
    if (!target) gestureUnlockInstalled = false;
  };
  const onGesture = () => { unlockAudio().then((ok) => { if (ok) off(); }).catch(() => {}); };
  for (const e of events) { try { t.addEventListener(e, onGesture, opts); } catch { /* ignore */ } }
  return off;
}

// Autoplay policy: the first click/key/tap anywhere unlocks the shared
// context, so menu music / UI blips work without every screen wiring it up.
installAudioUnlock();

/**
 * Cached mono noise AudioBuffer (for tyre scrub, wind, kerb rumble —
 * loop it through a filter/gain). `ctx` may be omitted/null to use the
 * shared context. `seconds` defaults to 2 and is clamped to 0.1..10.
 * Returns null when no context is available. The same (ctx, seconds) pair
 * always returns the identical buffer, so many sources can share it.
 * Looping white noise needs no crossfade: the wrap point is just another
 * random step, inaudible under the noise itself.
 */
export function makeNoiseBuffer(context, seconds = 2, colour = 'white') {
  try {
    const c = context || getAudioContext();
    if (!c || typeof c.createBuffer !== 'function' || !c.sampleRate) return null;

    let secs = Number(seconds);
    if (!Number.isFinite(secs) || secs <= 0) secs = 2;
    secs = Math.min(10, Math.max(0.1, secs));
    const kind = colour === 'pink' || colour === 'brown' ? colour : 'white';
    const key = `${kind}:${secs.toFixed(3)}`;

    let perContext = noiseCache.get(c);
    if (!perContext) {
      perContext = new Map();
      noiseCache.set(c, perContext);
    }
    const cached = perContext.get(key);
    if (cached) return cached;

    const length = Math.max(1, Math.round(c.sampleRate * secs));
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    // Original generated noise: white, or one-pole pink-ish / brown beds for
    // crowd, rain and wind layers that should not hiss. Peak-normalised so
    // every colour sits at a comparable level under the same gain.
    let low = 0; let peak = 0.0001;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (kind === 'pink') low = low * 0.86 + white * 0.14;
      else if (kind === 'brown') low = (low + 0.02 * white) / 1.02;
      data[i] = kind === 'white' ? white : low;
      peak = Math.max(peak, Math.abs(data[i]));
    }
    if (kind !== 'white') {
      const norm = 0.85 / peak;
      for (let i = 0; i < length; i++) data[i] *= norm;
    }
    perContext.set(key, buffer);
    return buffer;
  } catch {
    return null;
  }
}
