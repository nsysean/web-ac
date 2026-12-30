// music.js — original generative synth music for WEB-AC. No samples, no loops:
// every sound is synthesized live with Web Audio oscillators and generated noise.
//
//   import { Music } from './music.js';
//   const music = new Music();
//   music.start();            // menu: calm pad + sparse arp
//   music.setIntensity(1);    // race: drums, driving bass, denser arp, filter opens
//   music.setIntensity(0.15); // back to menu calm
//   music.setVolume(0.5);     // 0..1 (internally capped modest)
//   music.stop();             // smooth fade out + full cleanup
//
// Routes through the shared music bus -> master -> limiter (audioContext.js),
// so bus volumes and the safety limiter always apply; never a private
// context straight to the destination. start('menu'|'select'|'results'|
// 'race') selects an intensity preset; setIntensity(0..1) overrides live.
//
// Design: ~112 BPM, 4/4, a four-bar Am9 - Fmaj7 - Cmaj7 - Gadd9 progression
// (original voicings), soft detuned pad (with a quiet octave shimmer), pulsing
// bass, plucked arpeggio with a dotted-eighth echo, generated-impulse reverb
// send, and noise/osc percussion (kick, hats, clap) that only enters as
// intensity rises. A lookahead scheduler (100 ms timer, notes scheduled
// ~0.25 s ahead) keeps timing tight without busy-waiting. Start/stop are
// idempotent; start() fades in linearly from exact zero, stop() holds the
// current automated value and fades linearly to exact zero before
// disconnecting the graph and stopping every tracked voice. The in-graph
// compressor and modest output ceiling keep the mix clip-free.

import { getAudioContext, musicGain, masterGain, unlockAudio } from './audioContext.js';

const MODE_INTENSITY = { menu: 0.15, select: 0.24, results: 0.38, race: 0.85 };

const clamp01 = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
};
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const lerp = (a, b, t) => a + (b - a) * t;
// Smooth 0..1 ramp between two intensity thresholds (layer crossfades).
const band = (x, lo, hi) => {
  const t = clamp01((x - lo) / Math.max(1e-6, hi - lo));
  return t * t * (3 - 2 * t);
};
// Deterministic hash -> 0..1, so generative variation is musical, not random mush.
const hash01 = (n) => {
  let x = (n * 2654435761) >>> 0;
  x ^= x >> 13; x = (x * 1274126177) >>> 0; x ^= x >> 16;
  return (x >>> 0) / 4294967296;
};

// One chord per bar. bass: root; pad: close voicing; arp: chord tones + colour
// notes spanning two octaves for the pluck pattern to walk through.
const CHORDS = [
  { name: 'Am9',   bass: 45, pad: [57, 60, 64, 71], arp: [69, 72, 76, 79, 81, 84] },
  { name: 'Fmaj7', bass: 41, pad: [53, 57, 60, 64], arp: [65, 69, 72, 76, 77, 81] },
  { name: 'Cmaj7', bass: 48, pad: [55, 59, 64, 67], arp: [67, 71, 72, 76, 79, 83] },
  { name: 'Gadd9', bass: 43, pad: [55, 59, 62, 69], arp: [67, 71, 74, 79, 81, 83] },
];
// Arp walk (indices into chord.arp), one entry per 16th; rotated/reversed per bar.
const ARP_WALK = [0, 2, 4, 5, 4, 3, 4, 2, 0, 2, 4, 5, 4, 2, 1, 2];

function resolveAudio() {
  try {
    const ctx = getAudioContext();
    if (!ctx || typeof ctx.createGain !== 'function') return null;
    const bus = musicGain() || masterGain();
    const dest = bus && (!bus.context || bus.context === ctx) ? bus : ctx.destination;
    return { ctx, dest };
  } catch { return null; }
}

export class Music {
  constructor(options = {}) {
    this._bpm = Math.min(160, Math.max(60, Number(options?.bpm) || 112));
    // Subsystem trim defaults to 1.0: user music/master levels live on the
    // shared audioContext buses, so volume is never attenuated twice.
    this._volume = options?.volume === undefined ? 1.0 : clamp01(options.volume);
    this._intensity = options?.intensity === undefined ? 0.15 : clamp01(options.intensity);
    this._intensityCurrent = this._intensity; // smoothed, drives note density
    this._mode = 'menu';

    this._playing = false;
    this._starting = null;   // in-flight start() promise (idempotency)
    this._generation = 0;    // invalidates stale stop-cleanup after a restart
    this._ctx = null;
    this._nodes = null;      // graph nodes for the current run
    this._voices = new Set();// live sources, for hard cleanup
    this._noiseBuf = null;
    this._timer = null;
    this._cleanupTimer = null;
    this._step = 0;          // global 16th-note counter
    this._nextStepTime = 0;
  }

  get playing() { return this._playing; }
  get ctx() { return this._ctx; }
  get context() { return this._ctx; }
  get mode() { return this._mode; }
  get volume() { return this._volume; }
  get intensity() { return this._intensity; }
  get bpm() { return this._bpm; }

  // Idempotent. Safe to call before any user gesture resolves: failures are
  // swallowed and a later start() can retry.
  /** start('menu'|'select'|'results'|'race') or start(intensity 0..1). */
  start(mode) {
    if (mode !== undefined) this.setMode(mode);
    if (this._playing) { this._resume(); return Promise.resolve(true); }
    if (this._starting) return this._starting;
    this._starting = this._start().finally(() => { this._starting = null; });
    return this._starting;
  }

  async _start() {
    const audio = resolveAudio();
    if (!audio) return false;
    const { ctx, dest } = audio;
    this._ctx = ctx;
    this._generation++; // cancel any pending cleanup from a previous stop()
    if (this._cleanupTimer) { clearTimeout(this._cleanupTimer); this._cleanupTimer = null; }
    // A graph still fading from an earlier stop() is retired smoothly (quick
    // fade, detached from instance fields) instead of cut off at a non-zero
    // gain, so a rapid stop()->start() never clicks.
    this._retireCurrentGraph();

    try {
      const now = ctx.currentTime;
      const out = ctx.createGain();          // user volume + fade in/out
      // Linear fade from exact zero to the modest ceiling: no click, no
      // exponential "almost zero" residual when volume is 0.
      out.gain.setValueAtTime(0, now);
      out.gain.linearRampToValueAtTime(this._targetGain(), now + 1.2);
      out.connect(dest);

      const comp = ctx.createDynamicsCompressor(); // gentle glue, keeps peaks polite
      comp.threshold.value = -18; comp.ratio.value = 4;
      comp.attack.value = 0.01; comp.release.value = 0.24;
      comp.connect(out);

      const filter = ctx.createBiquadFilter(); // intensity opens this up
      filter.type = 'lowpass'; filter.Q.value = 0.4;
      filter.frequency.setValueAtTime(this._filterHz(), now);
      filter.connect(comp);

      const layer = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(filter); return g; };
      const pad = layer(0.5), bass = layer(0.6), arp = layer(0.5), drums = layer(0);

      // Dotted-eighth echo send for the arp (3 x 16ths at this tempo).
      const delay = ctx.createDelay(1);
      delay.delayTime.value = (60 / this._bpm) * 0.75;
      const delayFb = ctx.createGain(); delayFb.gain.value = 0.3;
      const delayTone = ctx.createBiquadFilter();
      delayTone.type = 'lowpass'; delayTone.frequency.value = 2600;
      const delayWet = ctx.createGain(); delayWet.gain.value = 0.16;
      delay.connect(delayTone); delayTone.connect(delayFb); delayFb.connect(delay);
      delayTone.connect(delayWet); delayWet.connect(filter);

      // Small generated-impulse reverb send (decaying noise, synthesized here).
      let reverb = null, reverbWet = null;
      try {
        reverb = ctx.createConvolver();
        reverb.buffer = this._impulse(ctx, 1.7, 2.6);
        reverbWet = ctx.createGain(); reverbWet.gain.value = 0.14;
        reverb.connect(reverbWet); reverbWet.connect(filter);
      } catch { reverb = null; reverbWet = null; }

      this._nodes = { out, comp, filter, pad, bass, arp, drums, delay, delayFb, delayTone, delayWet, reverb, reverbWet };
      this._applyIntensity(now, true);
      this._noiseBuf = this._noise(ctx);

      this._intensityCurrent = this._intensity;
      this._step = 0;
      this._nextStepTime = now + 0.08;
      this._playing = true;
      this._resume();
      this._schedule(); // fill the lookahead window immediately
      this._timer = setInterval(() => this._schedule(), 100);
      return true;
    } catch {
      this._playing = false;
      this._teardownGraph();
      return false;
    }
  }

  /**
   * Idempotent. Holds the output at its current automated value, fades
   * linearly to exact zero (default 0.7 s), then disconnects everything.
   */
  stop(fadeSeconds = 0.7) {
    if (!this._playing) return;
    this._playing = false;
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    const gen = ++this._generation;
    const ctx = this._ctx, nodes = this._nodes;
    const fade = Math.max(0.08, Number.isFinite(fadeSeconds) ? fadeSeconds : 0.7);
    if (ctx && nodes && nodes.out) {
      try {
        const g = nodes.out.gain;
        const now = ctx.currentTime;
        if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(now);
        else {
          const v = g.value;
          g.cancelScheduledValues(now);
          g.setValueAtTime(v, now);
        }
        g.linearRampToValueAtTime(0, now + fade);
      } catch { /* already gone */ }
    }
    if (this._cleanupTimer) clearTimeout(this._cleanupTimer);
    this._cleanupTimer = setTimeout(() => {
      this._cleanupTimer = null;
      if (gen === this._generation) this._teardownGraph();
    }, fade * 1000 + 100);
  }

  setVolume(v) {
    const next = clamp01(v);
    if (next === this._volume) return; // never disturb an in-progress fade-in
    this._volume = next;
    if (this._playing && this._ctx && this._nodes) {
      try {
        const g = this._nodes.out.gain;
        const now = this._ctx.currentTime;
        if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(now);
        else {
          const cur = g.value;
          g.cancelScheduledValues(now);
          g.setValueAtTime(cur, now);
        }
        g.setTargetAtTime(this._targetGain(), now, 0.12);
      } catch { /* ignore */ }
    }
  }

  /** Named intensity preset (menu/select/results/race) or a raw 0..1. */
  setMode(mode) {
    if (typeof mode === 'number') { this.setIntensity(mode); return; }
    const key = String(mode || '').toLowerCase();
    if (key in MODE_INTENSITY) {
      this._mode = key;
      this.setIntensity(MODE_INTENSITY[key]);
    }
  }

  resume() {
    this._resume();
    try { unlockAudio().catch(() => {}); } catch { /* ignore */ }
  }

  // 0 = menu calm (pad, sparse arp, no drums, dark filter),
  // 1 = race driving (four-on-floor, pulsing octave bass, 16th arp, bright).
  setIntensity(v) {
    this._intensity = clamp01(v);
    if (this._playing && this._ctx && this._nodes) this._applyIntensity(this._ctx.currentTime, false);
  }

  // ---- internals -----------------------------------------------------------

  _targetGain() { return Math.pow(this._volume, 1.5) * 0.34; } // modest ceiling, clip-safe
  _filterHz() { return 750 * Math.pow(9, this._intensity); }    // ~750 Hz -> ~6.8 kHz

  _applyIntensity(now, instant) {
    const n = this._nodes, x = this._intensity;
    if (!n) return;
    const set = (param, value) => {
      try {
        if (instant) param.setValueAtTime(value, now);
        else param.setTargetAtTime(value, now, 0.35); // ~1 s layer crossfade
      } catch { /* ignore */ }
    };
    set(n.filter.frequency, this._filterHz());
    set(n.pad.gain, lerp(0.55, 0.3, x));
    set(n.bass.gain, lerp(0.5, 0.85, band(x, 0.1, 0.8)));
    set(n.arp.gain, lerp(0.42, 0.8, band(x, 0.15, 0.9)));
    set(n.drums.gain, 0.9 * band(x, 0.2, 0.65));
    if (n.delayWet) set(n.delayWet.gain, lerp(0.2, 0.12, x));
    if (n.reverbWet) set(n.reverbWet.gain, lerp(0.18, 0.09, x));
  }

  _resume() {
    try { if (this._ctx && this._ctx.state !== 'running' && this._ctx.state !== 'closed') this._ctx.resume()?.catch?.(() => {}); }
    catch { /* ignore */ }
  }

  _teardownGraph() {
    for (const src of this._voices) { try { src.stop(); } catch { /* done */ } }
    this._voices.clear();
    if (this._nodes) {
      for (const node of Object.values(this._nodes)) {
        try { node?.disconnect(); } catch { /* ignore */ }
      }
      this._nodes = null;
    }
  }

  /**
   * Detach the current graph and retire it without a click: ramp its output
   * to zero over ~40 ms, then stop its voices and disconnect its nodes. The
   * new graph gets fresh `_nodes`/`_voices` containers immediately.
   */
  _retireCurrentGraph() {
    const nodes = this._nodes;
    const voices = this._voices;
    this._nodes = null;
    this._voices = new Set();
    if (!nodes) {
      for (const src of voices) { try { src.stop(); } catch { /* done */ } }
      voices.clear();
      return;
    }
    const cleanup = () => {
      for (const src of voices) { try { src.stop(); } catch { /* done */ } }
      voices.clear();
      for (const node of Object.values(nodes)) { try { node?.disconnect(); } catch { /* ignore */ } }
    };
    const ctx = this._ctx;
    let delay = 0;
    if (ctx && nodes.out) {
      try {
        const g = nodes.out.gain;
        const now = ctx.currentTime;
        if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(now);
        else {
          const v = g.value;
          g.cancelScheduledValues(now);
          g.setValueAtTime(v, now);
        }
        g.linearRampToValueAtTime(0, now + 0.04);
        delay = 70;
      } catch { delay = 0; }
    }
    if (delay > 0 && typeof setTimeout === 'function') setTimeout(cleanup, delay);
    else cleanup();
  }

  _noise(ctx) {
    const len = Math.floor(ctx.sampleRate * 1);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _impulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  // Track a source so stop()/restart can hard-clean it; auto-forget on end.
  // Chain is src -> ... -> destination; the destination (a shared layer bus or
  // a shared envelope owned by a sibling voice) is never disconnected here.
  _voice(src, ...chain) {
    let node = src;
    for (const next of chain) { node.connect(next); node = next; }
    this._voices.add(src);
    src.onended = () => {
      this._voices.delete(src);
      try { src.disconnect(); } catch { /* ignore */ }
      for (const n of chain.slice(0, -1)) { try { n.disconnect(); } catch { /* ignore */ } }
    };
    return src;
  }

  // Lookahead scheduler: every 100 ms, schedule all 16ths up to 0.25 s ahead.
  _schedule() {
    if (!this._playing || !this._ctx || !this._nodes) return;
    // Glide density toward the target so drums/arp fade in over ~2 s of
    // musical time instead of switching on mid-bar.
    this._intensityCurrent += (this._intensity - this._intensityCurrent) * 0.06;
    const stepDur = 60 / this._bpm / 4;
    // If the tab slept, don't burst-schedule the backlog: jump to now.
    if (this._nextStepTime < this._ctx.currentTime - 0.1) {
      this._nextStepTime = this._ctx.currentTime + 0.05;
    }
    while (this._nextStepTime < this._ctx.currentTime + 0.25) {
      try { this._scheduleStep(this._step, this._nextStepTime, stepDur); }
      catch { /* one bad voice must not kill the loop */ }
      this._step++;
      this._nextStepTime += stepDur;
    }
  }

  _scheduleStep(step, t, stepDur) {
    const bar = Math.floor(step / 16);
    const s = step % 16;                       // 16th within the bar
    const chord = CHORDS[bar % CHORDS.length];
    const cycle = Math.floor(bar / CHORDS.length) % 2; // 2nd pass: variation
    const x = this._intensityCurrent;

    if (s === 0) this._pad(chord, t, stepDur * 16);
    this._bass(chord, s, t, stepDur, x);
    this._arp(chord, bar, s, t, stepDur, x, cycle);
    this._drums(s, t, x, step);
  }

  _pad(chord, t, barDur) {
    const ctx = this._ctx, n = this._nodes;
    for (const m of chord.pad) {
      for (const detune of [-6, 6]) { // two detuned triangles = soft chorus width
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = midiHz(m);
        osc.detune.value = detune;
        const g = ctx.createGain();
        const peak = 0.022;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.9, barDur * 0.4));
        g.gain.setValueAtTime(peak, t + barDur * 0.75);
        g.gain.exponentialRampToValueAtTime(0.0001, t + barDur + 0.7); // overlap next bar
        this._voice(osc, g, n.pad);
        if (n.reverb) { try { g.connect(n.reverb); } catch { /* ignore */ } }
        osc.start(t); osc.stop(t + barDur + 0.8);
      }
      // Quiet octave shimmer: a single sine an octave up with a slow swell,
      // mostly fed to the reverb for a soft atmospheric halo over the pad.
      const shim = ctx.createOscillator();
      shim.type = 'sine';
      shim.frequency.value = midiHz(m + 12);
      const sg = ctx.createGain();
      const sPeak = 0.0065;
      sg.gain.setValueAtTime(0.0001, t);
      sg.gain.exponentialRampToValueAtTime(sPeak, t + Math.min(1.4, barDur * 0.5));
      sg.gain.setValueAtTime(sPeak, t + barDur * 0.7);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + barDur + 0.9);
      this._voice(shim, sg, n.pad);
      if (n.reverb) { try { sg.connect(n.reverb); } catch { /* ignore */ } }
      shim.start(t); shim.stop(t + barDur + 1.0);
    }
  }

  _bass(chord, s, t, stepDur, x) {
    // Calm: half notes. Driving: 8th-note pulse with octave/fifth lifts.
    let semi = null, lenSteps = 2;
    if (x < 0.3) {
      if (s === 0 || s === 8) { semi = 0; lenSteps = 7; }
    } else if (s % 2 === 0) {
      semi = (s === 6 || s === 14) ? 12 : (s === 10 ? 7 : 0);
      if (x < 0.55 && (s === 4 || s === 12)) semi = null; // breathe at mid intensity
    } else if (x > 0.8 && s === 15) {
      semi = 12; lenSteps = 1; // pickup into the next bar
    }
    if (semi === null) return;
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = midiHz(chord.bass + semi);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = midiHz(chord.bass + semi);
    const g = ctx.createGain();
    const dur = stepDur * lenSteps;
    const peak = x < 0.3 ? 0.16 : 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, dur * 0.92));
    this._voice(osc, g, this._nodes.bass);
    this._voice(sub, g); // shares the envelope; g already routed by osc's chain
    osc.start(t); osc.stop(t + dur + 0.05);
    sub.start(t); sub.stop(t + dur + 0.05);
  }

  _arp(chord, bar, s, t, stepDur, x, cycle) {
    // Density by intensity: quarter notes -> 8ths -> 16ths with musical rests.
    const stride = x < 0.3 ? 4 : x < 0.65 ? 2 : 1;
    if (s % stride !== 0) return;
    if (stride === 1 && s % 2 === 1 && hash01(bar * 31 + s * 7) < 0.3) return; // ghost rests
    const walk = cycle ? [...ARP_WALK].reverse() : ARP_WALK;
    const idx = walk[(s + bar * 3) % 16] % chord.arp.length;
    const octave = cycle && hash01(bar * 17 + s) > 0.82 ? 12 : 0;
    this._pluck(midiHz(chord.arp[idx] + octave), t, x < 0.3 ? 0.055 : 0.075, 0.34);
    // Harmony sparkle on bar ends once driving.
    if (x > 0.7 && s === 14) {
      this._pluck(midiHz(chord.arp[(idx + 2) % chord.arp.length] + 12), t + stepDur, 0.04, 0.4);
    }
  }

  _pluck(freq, t, peak, decay) {
    const ctx = this._ctx, n = this._nodes;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const bell = ctx.createOscillator(); // quiet octave partial = pluck sheen
    bell.type = 'sine';
    bell.frequency.value = freq * 2;
    const bellG = ctx.createGain(); bellG.gain.value = 0.25;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    this._voice(osc, g, n.arp);
    this._voice(bell, bellG, g);
    try { g.connect(n.delay); } catch { /* ignore */ }
    if (n.reverb) { try { g.connect(n.reverb); } catch { /* ignore */ } }
    osc.start(t); osc.stop(t + decay + 0.05);
    bell.start(t); bell.stop(t + decay + 0.05);
  }

  _drums(s, t, x, step) {
    if (x < 0.2) return; // menu: no percussion at all
    // Kick: half-time at mid intensity, four-on-the-floor when driving.
    if (s % 4 === 0 && (x > 0.5 || s === 0 || s === 8)) this._kick(t, x > 0.5 ? 0.5 : 0.34);
    // Clap on 2 & 4.
    if (x > 0.45 && (s === 4 || s === 12)) this._noiseHit(t, 'bandpass', 1700, 0.9, 0.13, 0.16);
    // Hats: offbeat 8ths, opening up; ghost 16ths at full intensity.
    if (s % 4 === 2) this._noiseHit(t, 'highpass', 7500, 0.7, x > 0.65 ? 0.14 : 0.07, 0.055);
    else if (x > 0.6 && s % 2 === 0) this._noiseHit(t, 'highpass', 8000, 0.7, 0.035, 0.03);
    else if (x > 0.82 && s % 2 === 1 && hash01(step * 13) > 0.45) {
      this._noiseHit(t, 'highpass', 8500, 0.7, 0.022, 0.025);
    }
    // Shaker 16ths glue the groove at mid+ intensity; a soft noise crash
    // marks each 4-bar cycle once fully driving.
    if (x > 0.45 && s % 2 === 1) this._noiseHit(t, 'bandpass', 6200, 0.8, 0.016, 0.04);
    if (x > 0.75 && s === 0 && Math.floor(step / 16) % 4 === 0) {
      this._noiseHit(t, 'highpass', 6800, 0.5, 0.05, 0.85);
    }
  }

  _kick(t, peak) {
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.exponentialRampToValueAtTime(43, t + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    this._voice(osc, g, this._nodes.drums);
    osc.start(t); osc.stop(t + 0.26);
  }

  _noiseHit(t, type, freq, q, peak, decay) {
    const ctx = this._ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    this._voice(src, f, g, this._nodes.drums);
    src.start(t, Math.random() * 0.5); src.stop(t + decay + 0.02);
  }
}

export default Music;
