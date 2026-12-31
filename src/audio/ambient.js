// ambient.js — original procedural ambience (WebAudio synthesis only, no samples).
//
// Layers, all deliberately quiet under the engine:
//   - crowd murmur : band-passed noise with slow, unsynchronised LFO swells;
//                    a low grandstand murmur swells near start/finish
//                    (state.progress < 0.08 || state.progress > 0.92)
//   - rain patter  : high-passed hiss + body + droplet patter + low bed,
//                    scaled smoothly by weather wetness (light rain -> storm)
//   - wind in trees: low-passed noise, filter + gain slowly wandering
//   - speed wind   : smooth air-rush bed (bandpass + airy highpass) that rises
//                    with state.speedKmh and opens its filter with speed
//   - birds        : sparse tiny sine glissandi, clear daytime only
//   - PA chime     : a very occasional, muffled two-tone blip near the pits
//
// Routing: own fade gain -> ambientGain() -> master -> limiter. The module
// volume defaults to 1.0 (settings live on the shared buses); start() fades
// in gently and stop() fades to near-zero before releasing the graph.
//
// Team API (audioContext.js): getAudioContext(), ambientGain(), makeNoiseBuffer(ctx).
// Everything is defensive: no AudioContext (Node, autoplay policy, teardown
// races) means every method is a harmless no-op rather than a throw.

import { getAudioContext, masterGain, ambientGain, makeNoiseBuffer, unlockAudio } from './audioContext.js';

const clamp01 = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
};
const SPEED_REF_KMH = 300; // fastest class top speed -> full wind rush
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

/**
 * Normalise the many shapes weather might arrive in:
 *   'clear' | 'rain' | ...                        (string)
 *   { type|condition|name, rain|rainIntensity|precipitation,
 *     wind|windSpeed, timeOfDay, isDay|daytime, sunElevation }  (object)
 * -> { rain: 0..1, clear: bool, daytime: bool, wind: 0..1 }
 */
export function normalizeWeather(weather) {
  const out = { rain: 0, clear: true, daytime: true, wind: 0.25, storm: false };
  if (!weather) return out;
  if (typeof weather === 'number') {
    out.rain = clamp01(weather);
    out.clear = out.rain <= 0.05;
    return out;
  }

  let type = '';
  if (typeof weather === 'string') {
    type = weather.toLowerCase();
  } else if (typeof weather === 'object') {
    type = String(weather.type ?? weather.condition ?? weather.name ?? '').toLowerCase();

    const rainRaw = weather.rain ?? weather.rainIntensity
      ?? weather.precipitation ?? weather.wetness;
    if (rainRaw != null) out.rain = clamp01(rainRaw);

    const windRaw = weather.wind ?? weather.windSpeed;
    if (windRaw != null) {
      const w = Number(windRaw);
      // <=1 reads as a normalised amount, larger as m/s (~20 m/s = full).
      if (Number.isFinite(w)) out.wind = clamp01(w <= 1 ? w : w / 20);
    }

    if (typeof weather.isDay === 'boolean') out.daytime = weather.isDay;
    else if (typeof weather.daytime === 'boolean') out.daytime = weather.daytime;
    else if (Number.isFinite(Number(weather.sunElevation))) {
      out.daytime = Number(weather.sunElevation) > 0.02;
    } else if (weather.timeOfDay != null) {
      const t = Number(weather.timeOfDay);
      if (Number.isFinite(t)) {
        // >1: hour of day (0..24). <=1: fraction of day.
        const hour = t > 1 ? t : t * 24;
        out.daytime = hour >= 6.5 && hour <= 19.5;
      }
    }
    if (/night|dusk|dawn/.test(type)) out.daytime = type !== 'night' ? out.daytime : false;
  }

  if (type) {
    // Rain tiers (settings WEATHERS + environment presets): lightRain ->
    // subtle, rain -> clear patter, heavyRain -> downpour, storm -> fullest.
    if (/storm|thunder|tempest/.test(type)) {
      out.rain = Math.max(out.rain, 1); out.clear = false; out.storm = true;
    } else if (/downpour|heavy[\s_-]*rain|heavyrain|monsoon/.test(type)) {
      out.rain = Math.max(out.rain, 0.9); out.clear = false;
    } else if (/drizzle|sprinkle/.test(type)) {
      out.rain = Math.max(out.rain, 0.28); out.clear = false;
    } else if (/light[\s_-]*rain|lightrain|shower/.test(type)) {
      out.rain = Math.max(out.rain, 0.45); out.clear = false;
    } else if (/rain/.test(type)) {
      out.rain = Math.max(out.rain, 0.72); out.clear = false;
    } else if (/overcast|cloud|fog|mist|grey|gray/.test(type)) {
      out.clear = false;
    } else if (/clear|sun|fair/.test(type)) {
      out.clear = true;
    }
    if (/wind|gust|gale/.test(type)) out.wind = Math.max(out.wind, 0.7);
  }
  if (out.rain > 0.05) out.clear = false;
  return out;
}

export class AmbientAudio {
  constructor() {
    this._ctx = null;
    this._out = null;          // own gain -> masterGain()
    this._layers = null;       // { crowd, crowdHi, murmur, rain, wind } gain nodes
    this._sources = [];        // looping noise sources + LFO oscillators
    this._nodes = [];          // everything else, for disconnect on stop()
    this._lfos = [];           // { param, depthGain, depth, isGain } records
    this._oneShots = new Set();// live bird / PA nodes
    this._running = false;
    this._volume = 1.0;        // subsystem trim (settings live on the buses)
    this._crowdLevel = 1;      // setCrowd() multiplier, 0..1
    this._acc = 1;             // throttle accumulator (start > interval: apply at once)
    this._birdTimer = rand(4, 12);
    this._paTimer = rand(40, 80);
    this._thunderTimer = rand(14, 35);
    this._dripTimer = rand(0.4, 1.6);
    this._cheerBoost = 0;      // decaying crowd swell (grandstand pass / cheer())
    this._cheerCooldown = 0;
    this._gust = 0.5;          // slow random-walk wind gust amount
    this._last = {
      rain: 0, clear: true, daytime: true, wind: 0.25,
      proximity: 0, grandstand: 0.35, speedKmh: 0,
    };
  }

  get ctx() { return this._ctx; }
  get context() { return this._ctx; }
  get running() { return this._running; }

  resume() {
    try { if (this._ctx && this._ctx.state !== 'running') this._ctx.resume?.()?.catch?.(() => {}); } catch { /* ignore */ }
    try { unlockAudio().catch(() => {}); } catch { /* ignore */ }
  }

  /** Crowd swell on demand (finish, overtake, podium). 0..1. */
  cheer(intensity = 0.7) {
    this._cheerBoost = Math.max(this._cheerBoost, clamp01(intensity));
    if (this._running) this._applyLevels(0.5);
  }

  /** Idempotent. Safe to call before a user gesture; retries on later calls. */
  start() {
    if (this._running) return;
    let ctx = null;
    try { ctx = getAudioContext(); } catch { ctx = null; }
    if (!ctx || typeof ctx.createGain !== 'function') return;
    try { if (ctx.state === 'suspended') ctx.resume?.()?.catch?.(() => {}); } catch { /* ignore */ }

    try {
      this._ctx = ctx;
      this._out = ctx.createGain();
      this._out.gain.value = 0; // fade in via _applyLevels / setVolume path
      this._out.connect(this._resolveMaster(ctx));
      this._nodes.push(this._out);

      // --- crowd murmur: two decorrelated band-passed noise beds ----------
      const crowd = this._noiseLayer({ type: 'bandpass', freq: 520, q: 0.55, rate: 0.92, colour: 'pink' });
      const crowdHi = this._noiseLayer({ type: 'bandpass', freq: 1150, q: 0.8, rate: 1.07, colour: 'pink' });
      // Low grandstand voice hum, swelled near start/finish in _applyLevels.
      const murmur = this._noiseLayer({ type: 'bandpass', freq: 285, q: 1.3, rate: 0.84, colour: 'pink' });
      // Slow swells, unsynchronised so the crowd breathes rather than pulses.
      this._lfo(crowd.gain.gain, 0.07, 0.35);   // depth as fraction, scaled below
      this._lfo(crowdHi.gain.gain, 0.11, 0.3);
      this._lfo(crowd.filter.frequency, 0.045, 90); // murmur pitch drift (Hz)
      this._lfo(murmur.gain.gain, 0.17, 0.34);
      this._lfo(murmur.gain.gain, 0.63, 0.2);
      this._lfo(murmur.filter.frequency, 0.09, 55);

      // --- rain patter: bright hiss + body + droplet pattering -----------
      const rain = this._noiseLayer({ type: 'highpass', freq: 1900, q: 0.4, rate: 1.0 });
      const rainBody = this._noiseLayer({ type: 'bandpass', freq: 3400, q: 0.5, rate: 1.13 });
      rainBody.gain.gain.value = 0; // driven at a fraction of `rain` in _applyLevels
      const rainPatter = this._noiseLayer({ type: 'bandpass', freq: 1050, q: 0.7, rate: 1.24 });
      this._lfo(rainPatter.gain.gain, 1.9, 0.32);
      this._lfo(rainPatter.filter.frequency, 0.83, 120);

      // --- wind in trees: dark wash, wandering cutoff ----------------------
      const rainLow = this._noiseLayer({ type: 'lowpass', freq: 520, q: 0.4, rate: 0.83, colour: 'pink' });
      const wind = this._noiseLayer({ type: 'lowpass', freq: 480, q: 0.4, rate: 0.7, colour: 'brown' });
      this._lfo(wind.filter.frequency, 0.06, 220);
      this._lfo(wind.gain.gain, 0.05, 0.4);

      // --- speed wind rush: smooth airy bed, driven by state.speedKmh ------
      const rush = this._noiseLayer({ type: 'bandpass', freq: 420, q: 0.45, rate: 0.9, colour: 'pink' });
      this._lfo(rush.gain.gain, 0.27, 0.32); // slow buffet, fraction of level
      const rushAir = this._noiseLayer({ type: 'highpass', freq: 1600, q: 0.4, rate: 1.08, colour: 'pink' });

      this._layers = {
        crowd, crowdHi, murmur, rain, rainBody, rainPatter, rainLow, wind, rush, rushAir,
      };
      this._running = true;
      this._acc = 1;
      this._applyLevels(0.6); // gentle fade-in
    } catch {
      this._teardown(0); // never leave a half-built graph behind
    }
  }

  /**
   * Per-frame update.
   * @param {object} [state]   vehicle/race state; uses .progress (0..1 around
   *                           the lap, 0 = start/finish) and .speedKmh if present.
   * @param {object|string} [weather] see normalizeWeather().
   * @param {number} [dt]      seconds since last frame.
   */
  update(state, weather, dt) {
    if (!this._running || !this._ctx) return;
    // The game calls update(state, weather) with no dt: assume one frame,
    // otherwise levels/timers would freeze after the first apply.
    const rawDt = Number(dt);
    const step = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(0.25, rawDt) : 1 / 60;

    const w = normalizeWeather(weather);
    const progress = state && Number.isFinite(Number(state.progress))
      ? ((Number(state.progress) % 1) + 1) % 1
      : null;
    // 1 at the start/finish line, fading to 0 about a quarter-lap away.
    const edge = progress == null ? null : Math.min(progress, 1 - progress);
    const proximity = edge == null ? 0.35 : 1 - smoothstep(0.02, 0.25, edge);
    // Grandstand murmur: full inside progress < 0.08 || progress > 0.92
    // (start/finish), smoothly fading out just beyond that band.
    let grandstand = 0.35;
    if (progress != null) {
      if (progress < 0.08 || progress > 0.92) grandstand = 1;
      else grandstand = 1 - smoothstep(0.08, 0.17, edge);
    }
    const speedKmh = state && Number.isFinite(Number(state.speedKmh))
      ? Math.abs(Number(state.speedKmh)) : 0;

    this._last = { ...w, proximity, grandstand, speedKmh };

    // Smooth level changes at ~12 Hz; setTargetAtTime does the actual glide.
    this._acc += step;
    if (this._acc >= 0.08) {
      this._acc = 0;
      this._applyLevels(0.35);
    }

    // Sparse one-shots, timed off dt so pausing the game pauses them too.
    this._birdTimer -= step;
    if (this._birdTimer <= 0) {
      if (w.clear && w.daytime && w.rain < 0.05 && speedKmh < 90) this._chirp();
      this._birdTimer = rand(7, 20);
    }
    this._paTimer -= step;
    if (this._paTimer <= 0) {
      if (proximity > 0.45 && this._crowdLevel > 0.15 && speedKmh < 70) this._paChime();
      this._paTimer = rand(55, 110);
    }
    // Passing the grandstand at speed lifts the crowd for a few seconds.
    this._cheerCooldown = Math.max(0, this._cheerCooldown - step);
    if (proximity > 0.88 && speedKmh > 60 && this._cheerCooldown <= 0 && this._crowdLevel > 0.1) {
      this._cheerBoost = Math.max(this._cheerBoost, 0.55);
      this._cheerCooldown = 25;
    }
    if (this._cheerBoost > 0) this._cheerBoost = Math.max(0, this._cheerBoost - step / 6);
    // Wind gusts wander slowly instead of sitting at one level.
    this._gust = clamp01(this._gust + (Math.random() - 0.5) * step * 0.25
      + (0.5 - this._gust) * step * 0.03);
    // Distant thunder in storms; rain drips/plinks when slow or stopped.
    this._thunderTimer -= step;
    if (this._thunderTimer <= 0) {
      if (w.storm) this._thunder();
      this._thunderTimer = rand(18, 48);
    }
    this._dripTimer -= step;
    if (this._dripTimer <= 0) {
      if (w.rain > 0.25 && speedKmh < 45) this._drip();
      this._dripTimer = rand(0.35, 1.8) / Math.max(0.3, w.rain);
    }
  }

  /** Fade out and release every node. Safe to call repeatedly / when stopped. */
  stop() {
    if (!this._running && !this._ctx) return this;
    this._teardown(0.45);
    return this;
  }

  /** Alias for stop(), for teardown callers. */
  dispose() {
    return this.stop();
  }

  /** Overall ambience volume, 0..1. Applies immediately if running. */
  setVolume(v) {
    this._volume = clamp01(v);
    if (this._running) this._applyLevels(0.15);
  }

  /** Crowd density/enthusiasm, 0..1 (0 = empty grandstands). */
  setCrowd(level) {
    this._crowdLevel = clamp01(level);
    if (this._running) this._applyLevels(0.4);
  }

  // ---------------------------------------------------------------- internal

  _resolveMaster(ctx) {
    try {
      const m = ambientGain() ?? masterGain(); // ambient bus -> limiter
      if (m && typeof m.connect === 'function') return m;
    } catch { /* fall through */ }
    return ctx.destination;
  }

  _noiseBuffer(ctx, colour) {
    try {
      const buf = makeNoiseBuffer(ctx, 2, colour);
      if (buf && buf.length) return buf;
    } catch { /* fall through to local buffer */ }
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { // slightly pink-ish, loops without a click seam
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = (last * 3 + white * 0.35) * 0.6;
    }
    return buf;
  }

  /** Looping noise -> filter -> gain(0) -> out. Returns the chain's nodes. */
  _noiseLayer({ type, freq, q, rate, colour }) {
    const ctx = this._ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer(ctx, colour);
    src.loop = true;
    src.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this._out);
    try { src.start(0, Math.random() * 1.5); } catch { src.start(); }
    this._sources.push(src);
    this._nodes.push(filter, gain);
    return { src, filter, gain };
  }

  /**
   * Sine LFO into an AudioParam. For gain params `depth` is a fraction of the
   * layer's nominal level, re-scaled in _applyLevels via the stored record;
   * for frequency params it is an absolute Hz swing.
   */
  _lfo(param, rateHz, depth) {
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = rateHz * rand(0.85, 1.15);
    const depthGain = ctx.createGain();
    // Fractional (gain) depths start at 0 and are scaled to the layer's
    // level in _applyLevels — starting at the raw fraction would blast
    // ±0.35 of noise through a layer whose level is ~0.03.
    depthGain.gain.value = depth <= 1 ? 0 : depth;
    osc.connect(depthGain).connect(param);
    osc.start();
    this._sources.push(osc);
    this._nodes.push(depthGain);
    (this._lfos ??= []).push({ param, depthGain, depth, isGain: depth <= 1 });
    return depthGain;
  }

  /** Compute target gains from the last update() and glide to them. */
  _applyLevels(timeConstant) {
    if (!this._running || !this._ctx || !this._layers) return;
    const { rain, wind, proximity } = this._last;
    const grandstand = clamp01(this._last.grandstand);
    const speedKmh = Number.isFinite(this._last.speedKmh) ? Math.abs(this._last.speedKmh) : 0;
    const t = this._ctx.currentTime;
    const glide = (param, value) => {
      if (!param || !Number.isFinite(value)) return;
      const v = Math.max(0, value);
      try { param.setTargetAtTime(v, t, timeConstant); } catch {
        try { param.value = v; } catch { /* gone */ }
      }
    };

    // Engine/wind noise at speed masks the quiet layers.
    const duck = 1 / (1 + speedKmh / 110);
    const crowdDuck = (0.35 + 0.65 * duck) * (1 - 0.35 * rain);
    const cheer = 1 + 1.6 * this._cheerBoost;

    const crowdBase = (0.008 + 0.026 * proximity + 0.03 * grandstand)
      * this._crowdLevel * crowdDuck * cheer;
    const murmurBase = 0.022 * grandstand * this._crowdLevel
      * (0.35 + 0.65 * duck) * (1 - 0.3 * rain) * (1 + 1.1 * this._cheerBoost);
    const speedNorm = clamp01(speedKmh / SPEED_REF_KMH);
    const rainAmt = Math.pow(clamp01(rain), 1.25);
    // Speed wind rush: zero at standstill, smooth power curve with speed.
    // Deliberately modest so it blends with the SFX wind instead of masking it.
    const rushLevel = 0.048 * Math.pow(speedNorm, 1.8) * (0.6 + 0.4 * this._gust);
    const rushAirLevel = 0.016 * Math.pow(speedNorm, 2.2);
    const targets = new Map([
      [this._layers.crowd.gain.gain, crowdBase],
      [this._layers.crowdHi.gain.gain, crowdBase * 0.45],
      [this._layers.murmur.gain.gain, murmurBase],
      [this._layers.crowd.filter.frequency, 500 + 120 * grandstand + 45 * proximity],
      [this._layers.crowdHi.filter.frequency, 1080 + 150 * grandstand],
      // Rain patter stays audible at speed (it hits the car), slight lift.
      [this._layers.rain.gain.gain,
        rainAmt * 0.052 * (0.8 + 0.2 * Math.min(1, speedKmh / 160))],
      [this._layers.rainBody.gain.gain, rainAmt * 0.03],
      [this._layers.rainPatter.gain.gain, rainAmt * 0.024 * (0.55 + 0.45 * duck)],
      [this._layers.rainLow.gain.gain, rain * rain * 0.042],
      [this._layers.rain.filter.frequency, 1600 + 900 * rain],
      [this._layers.rainBody.filter.frequency, 3000 + 1300 * rain],
      [this._layers.rainPatter.filter.frequency, 900 + 650 * rain],
      [this._layers.wind.gain.gain, (0.006 + 0.02 * wind + 0.012 * rain)
        * (0.3 + 0.7 * duck) * (0.55 + 0.9 * this._gust)],
      [this._layers.rush.gain.gain, rushLevel],
      [this._layers.rush.filter.frequency, 260 + speedNorm * 980],
      [this._layers.rushAir.gain.gain, rushAirLevel],
      [this._layers.rushAir.filter.frequency, 1400 + speedNorm * 1700],
    ]);
    for (const [param, value] of targets) glide(param, value);

    // Keep fractional LFO depths proportional to their layer's current level
    // so swells never drive a gain negative or overwhelm a quiet layer.
    for (const lfo of this._lfos ?? []) {
      if (lfo.isGain) glide(lfo.depthGain.gain, (targets.get(lfo.param) ?? 0) * lfo.depth);
    }

    glide(this._out.gain, this._volume * 0.9);
  }

  /** One distant bird: 2-3 tiny sine glissandi, panned, barely there. */
  _chirp() {
    const ctx = this._ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.02;
      const base = rand(2600, 3800);
      const syllables = 2 + (Math.random() < 0.5 ? 1 : 0);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      let tail = gain;
      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = rand(-0.8, 0.8);
        gain.connect(pan);
        tail = pan;
        this._trackOneShot(pan);
      }
      tail.connect(this._out);
      this._trackOneShot(gain);

      let t = t0;
      for (let i = 0; i < syllables; i++) {
        const dur = rand(0.09, 0.16);
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const f = base * rand(0.94, 1.06);
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * rand(1.12, 1.3), t + dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(f * rand(0.82, 0.95), t + dur);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(rand(0.008, 0.016), t + dur * 0.3);
        env.gain.linearRampToValueAtTime(0, t + dur);
        osc.connect(env).connect(gain);
        osc.start(t);
        osc.stop(t + dur + 0.02);
        this._trackOneShot(osc);
        this._trackOneShot(env);
        t += dur + rand(0.05, 0.11);
      }
    } catch { /* a missed chirp is not an error worth surfacing */ }
  }

  /** Muffled PA two-tone chime — the suggestion of an announcer, no voice. */
  _paChime() {
    const ctx = this._ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.02;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 1.4;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      filter.connect(gain).connect(this._out);
      this._trackOneShot(filter);
      this._trackOneShot(gain);

      [660, 520].forEach((freq, i) => {
        const t = t0 + i * 0.28;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.02, t + 0.03);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        osc.connect(env).connect(filter);
        osc.start(t);
        osc.stop(t + 0.3);
        this._trackOneShot(osc);
        this._trackOneShot(env);
      });
    } catch { /* ignore */ }
  }

  /** Distant thunder: slow brown-noise swell through a dark lowpass. */
  _thunder() {
    const ctx = this._ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.05;
      const dur = rand(2.2, 3.6);
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer(ctx, 'brown');
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 110; filter.Q.value = 0.4;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(rand(0.1, 0.17), t0 + dur * 0.3);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter).connect(gain).connect(this._out);
      src.start(t0, Math.random()); src.stop(t0 + dur + 0.1);
      this._trackOneShot(src); this._trackOneShot(filter); this._trackOneShot(gain);
    } catch { /* ignore */ }
  }

  /** Single rain drip/plink off bodywork or a barrier. */
  _drip() {
    const ctx = this._ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.02;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = rand(1400, 2600);
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.55, t0 + 0.07);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(rand(0.006, 0.014), t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
      let tail = gain;
      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = rand(-0.7, 0.7);
        gain.connect(pan); tail = pan; this._trackOneShot(pan);
      }
      osc.connect(gain); tail.connect(this._out);
      osc.start(t0); osc.stop(t0 + 0.12);
      this._trackOneShot(osc); this._trackOneShot(gain);
    } catch { /* ignore */ }
  }

  _trackOneShot(node) {
    this._oneShots.add(node);
    if (typeof node.addEventListener === 'function' && 'onended' in node) {
      node.onended = () => {
        this._oneShots.delete(node);
        try { node.disconnect(); } catch { /* ignore */ }
      };
    } else {
      // Non-source nodes: sweep them on the next stop(); they are tiny.
      setTimeout(() => {
        this._oneShots.delete(node);
        try { node.disconnect(); } catch { /* ignore */ }
      }, 2500);
    }
  }

  _teardown(fadeSeconds) {
    const ctx = this._ctx;
    const out = this._out;
    const sources = this._sources;
    const nodes = this._nodes;
    const oneShots = [...this._oneShots];
    this._ctx = null;
    this._out = null;
    this._layers = null;
    this._sources = [];
    this._nodes = [];
    this._lfos = [];
    this._oneShots.clear();
    this._running = false;

    const kill = () => {
      for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } }
      for (const n of [...sources, ...nodes, ...oneShots]) {
        try { n.disconnect(); } catch { /* ignore */ }
      }
    };
    if (ctx && out && fadeSeconds > 0) {
      try {
        // Exponential-ish fade with tau = fade/5: after fadeSeconds the tail
        // sits below ~0.7% of full level, then the graph is released.
        out.gain.setTargetAtTime(0, ctx.currentTime, fadeSeconds / 5);
        setTimeout(kill, fadeSeconds * 1000 + 90);
        return;
      } catch { /* fall through to immediate kill */ }
    }
    kill();
  }
}

export default AmbientAudio;
