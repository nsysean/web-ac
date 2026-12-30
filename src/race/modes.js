// race/modes.js — pure scoring state machines for Drift, Time Attack, Drag
// and Special-Event medals. Node-testable, no three.js, no DOM, no timers:
// every scorer is driven by update(dt, state) from the game loop (dt seconds,
// same convention as RaceDirector.update) and returns the events it fired.
//
//   const drift = new DriftScorer();
//   const events = drift.update(dt, { slipDeg, speedKmh, wheelsOff, impactKmh });
//   drift.snapshot()  // HUD-ready plain object
//
// Provenance (recon/modes/{drift-scoring-deep,timeattack-drag-hotlap-deep,
// special-events-scoring,special-events-medals-deep}.md): Kunos publishes no
// internal formula. Behavioural rules below are DOCUMENTED/OBSERVED; every
// numeric constant is a FITTED/inferred tuning value in a config object and
// must not be presented as AC's own. Anchors the defaults reproduce:
//   drift  level curve C(L)=70*L^1.91 (L19≈19.3k banked, L50≈123k),
//          gold 25,000 pts, chain voids on spin/off-track/wall, combo on
//          direction change, timer-zero mid-chain survives until chain ends.
//   TA     3 gates/lap, lap 1 calibrates, gate pts from improvement vs the
//          previous lap's same sector (1.5 s→630, 2 s→820≈+819 anchor,
//          flat-out ≈60), penalties off-track/contact/too-slow, clock 0
//          before a gate ends the run, ~12k = gold scale.
//   drag   vanilla distances 400 m / 1000 m (+1/8 mi option); NHRA tree
//          (vanilla has none — labelled deviation): pro .400 / sportsman
//          .500, red-light foul, RT green→beam-clear, ET beam→finish,
//          trap speed over final 66 ft, splits 60/330/1/8/1000/1/4.
//   medals drift gold 25k (silver/bronze 60%/30% inferred), TA 65%/40%,
//          hotlap silver gold+2% / bronze gold+4%, race P1/P2/P3.
//
// All scorers: NaN-safe (non-finite state fields are ignored, never poison
// the score), dt clamped to [0, config.maxDtSec=0.25] like the director,
// assignable onEvent callback mirroring RaceDirector.onEvent, reset().

const EPS = 1e-9;

function finite(v, fallback = null) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function clampDt(dt, maxDtSec) {
  const d = finite(dt, 0);
  return clamp(d, 0, maxDtSec);
}
/** First finite value among alias fields of a state object. */
function pick(state, names, fallback = null) {
  if (!state) return fallback;
  for (const n of names) {
    const v = finite(state[n], null);
    if (v !== null) return v;
  }
  return fallback;
}
function pickBool(state, names) {
  if (!state) return false;
  return names.some((n) => state[n] === true);
}

class BaseScorer {
  constructor(config) {
    this.config = config;
    this.onEvent = null;
    this._events = [];
  }
  _emit(type, data = {}) {
    const ev = { type, mode: this.mode, ...data };
    this._events.push(ev);
    if (typeof this.onEvent === 'function') this.onEvent(ev);
    return ev;
  }
  _drain() {
    const out = this._events;
    this._events = [];
    return out;
  }
}

// ===========================================================================
// Drift
// ===========================================================================

export const DRIFT_DEFAULTS = Object.freeze({
  slipOnDeg: 12,          // FITTED: |slip| above this (and moving) = drifting
  slipOffDeg: 8,          // FITTED: below this the drift is ending (hysteresis)
  minSpeedKmh: 20,        // FITTED
  stopSpeedKmh: 5,        // controlled stop banks the chain
  angleCapDeg: 60,        // rate uses sin(min(|slip|, cap))
  k: 0.55,                // rate = k*sin(slip)*speedKmh*comboMult  [pts/s]
  comboStep: 0.25,        // comboMult = min(1 + step*(combo-1), comboMultCap)
  comboMultCap: 10,
  transitionMinSec: 0.4,  // min time on one side before a flip counts combo
  bankGraceSec: 0.5,      // slip<off (or stopped) this long => bank
  spinSlipDeg: 100,       // |slip| beyond this = spin => void
  voidWheelsOff: 3,       // >= this many wheels off track => void
  impactVoidKmh: 12,      // wall contact at/above this closing speed => void
  startTimeSec: 60,
  levelBase: 70,          // cumulative pts to be at level L: base*L^levelExp
  levelExp: 1.91,
  timePerLevelBaseSec: 30, // +time on level-up: max(min, base - slope*L)
  timePerLevelSlopeSec: 0.3,
  timePerLevelMinSec: 10,
  maxDtSec: 0.25,
});

/** Cumulative banked points needed to *be at* level L (fitted 4-anchor curve). */
export function driftLevelCumPts(level, config = DRIFT_DEFAULTS) {
  const L = Math.max(1, Math.floor(finite(level, 1)));
  return Math.round(config.levelBase * Math.pow(L, config.levelExp));
}
export function driftComboMult(combo, config = DRIFT_DEFAULTS) {
  const c = Math.max(1, finite(combo, 1));
  return Math.min(1 + config.comboStep * (c - 1), config.comboMultCap);
}
/** Instantaneous chain accrual rate, pts/s. Zero below the drift thresholds. */
export function driftRate(slipDeg, speedKmh, combo = 1, config = DRIFT_DEFAULTS) {
  const slip = Math.abs(finite(slipDeg, 0));
  const speed = finite(speedKmh, 0);
  if (slip < config.slipOnDeg || speed < config.minSpeedKmh) return 0;
  const capped = Math.min(slip, config.angleCapDeg) * Math.PI / 180;
  return config.k * Math.sin(capped) * speed * driftComboMult(combo, config);
}

export class DriftScorer extends BaseScorer {
  constructor(config = {}) {
    super({ ...DRIFT_DEFAULTS, ...config });
    this.mode = 'drift';
    this.reset();
  }

  reset() {
    const c = this.config;
    this.phase = 'idle';        // 'idle' | 'drifting' | 'finished'
    this.points = 0;            // banked
    this.chain = 0;             // unbanked +BONUS
    this.combo = 0;
    this.bestCombo = 0;
    this.bestChain = 0;
    this.level = 1;
    this.timeLeftSec = c.startTimeSec;
    this.overtime = false;      // clock hit 0 mid-chain; run survives
    this.elapsedSec = 0;
    this.banks = 0;
    this.voids = 0;
    this._side = 0;             // sign of current drift, -1 | 0 | +1
    this._sideSec = 0;          // time spent on this side
    this._graceSec = 0;         // time spent below slipOff / stopped
    this._rate = 0;
    return this;
  }

  get finished() { return this.phase === 'finished'; }
  get drifting() { return this.phase === 'drifting'; }
  /** Points needed to reach the next level (banked basis). */
  get nextLevelPts() { return driftLevelCumPts(this.level + 1, this.config); }
  /** 0..1 progress to next level counting the unbanked chain (HUD bar). */
  get levelProgress() {
    const cur = driftLevelCumPts(this.level, this.config);
    const next = this.nextLevelPts;
    if (next <= cur) return 1;
    return clamp((this.points + this.chain - cur) / (next - cur), 0, 1);
  }
  /** True when banking the current chain would level up (green HUD segment). */
  get bankWouldLevelUp() { return this.points + this.chain >= this.nextLevelPts; }

  snapshot() {
    return {
      mode: this.mode, phase: this.phase, finished: this.finished,
      points: Math.floor(this.points), chain: Math.floor(this.chain),
      combo: this.combo, comboMult: this.combo > 0 ? driftComboMult(this.combo, this.config) : 1,
      bestCombo: this.bestCombo, bestChain: Math.floor(this.bestChain),
      level: this.level, nextLevelPts: this.nextLevelPts,
      levelProgress: this.levelProgress, bankWouldLevelUp: this.bankWouldLevelUp,
      timeLeftSec: Math.max(0, this.timeLeftSec), overtime: this.overtime,
      ratePtsPerSec: this._rate,
      styleTag: this.drifting ? 'SMOKE' : null, // only verified tag (recon)
      banks: this.banks, voids: this.voids, elapsedSec: this.elapsedSec,
    };
  }

  _startDrift(side) {
    this.phase = 'drifting';
    this.combo = 1;
    this.bestCombo = Math.max(this.bestCombo, 1);
    this._side = side;
    this._sideSec = 0;
    this._graceSec = 0;
    this._emit('driftStart', { side });
  }

  _bank() {
    const banked = this.chain;
    this.points += banked;
    this.bestChain = Math.max(this.bestChain, banked);
    this.chain = 0;
    this.combo = 0;
    this._side = 0;
    this.phase = 'idle';
    this.banks += 1;
    this._emit('bank', { banked: Math.floor(banked), points: Math.floor(this.points) });
    let levelled = false;
    while (this.points >= driftLevelCumPts(this.level + 1, this.config)) {
      this.level += 1;
      levelled = true;
      const c = this.config;
      const bonus = Math.max(c.timePerLevelMinSec,
        c.timePerLevelBaseSec - c.timePerLevelSlopeSec * this.level);
      this.timeLeftSec = Math.max(0, this.timeLeftSec) + bonus;
      this._emit('levelUp', { level: this.level, bonusTimeSec: bonus, timeLeftSec: this.timeLeftSec });
    }
    if (this.overtime) {
      if (levelled && this.timeLeftSec > 0) {
        this.overtime = false; // banked chain filled the bar: time restored
      } else {
        this._finish('time');
      }
    }
  }

  _void(reason) {
    const lost = this.chain;
    this.chain = 0;
    this.combo = 0;
    this._side = 0;
    this.phase = 'idle';
    this.voids += 1;
    this._emit('void', { reason, lost: Math.floor(lost) });
    if (this.overtime) this._finish('time');
  }

  _finish(reason) {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    this.timeLeftSec = Math.min(this.timeLeftSec, 0);
    this._emit('finished', { reason, ...this.snapshot() });
  }

  /**
   * state: { slipDeg (signed; aliases slipAngleDeg), speedKmh,
   *          wheelsOff, offTrack, impactKmh (aliases impactSpeedKmh),
   *          crashed, spun }
   */
  update(dt, state = {}) {
    if (this.phase === 'finished') return this._drain();
    const c = this.config;
    const step = clampDt(dt, c.maxDtSec);
    this.elapsedSec += step;

    const slip = pick(state, ['slipDeg', 'slipAngleDeg', 'slip'], 0);
    const speed = Math.max(0, pick(state, ['speedKmh', 'speed'], 0));
    const wheelsOff = pick(state, ['wheelsOff'], 0);
    const impact = pick(state, ['impactKmh', 'impactSpeedKmh', 'impact'], 0);
    const absSlip = Math.abs(slip);
    const side = slip > 0 ? 1 : slip < 0 ? -1 : 0;

    // Clock first: hitting 0 mid-chain does not end the run (overtime).
    if (!this.overtime) {
      this.timeLeftSec -= step;
      if (this.timeLeftSec <= 0) {
        this.timeLeftSec = 0;
        if (this.phase === 'drifting' && this.chain > 0) {
          this.overtime = true;
          this._emit('overtime', {});
        } else {
          this._finish('time');
          return this._drain();
        }
      }
    }

    // Void conditions beat accrual/banking in the same tick.
    if (this.phase === 'drifting' || this.chain > 0) {
      let reason = null;
      if (pickBool(state, ['spun', 'spin']) || absSlip >= c.spinSlipDeg) reason = 'spin';
      else if (pickBool(state, ['crashed', 'crash']) || impact >= c.impactVoidKmh) reason = 'crash';
      else if (pickBool(state, ['offTrack']) || wheelsOff >= c.voidWheelsOff) reason = 'offTrack';
      if (reason) {
        this._rate = 0;
        this._void(reason);
        return this._drain();
      }
    }

    const isDrifting = absSlip >= c.slipOnDeg && speed >= c.minSpeedKmh;
    if (this.phase !== 'drifting') {
      this._rate = 0;
      if (isDrifting) this._startDrift(side);
      else return this._drain();
    }

    // Direction change while still sliding = +1 combo (snaking farm).
    this._sideSec += step;
    if (isDrifting && side !== 0 && this._side !== 0 && side !== this._side) {
      if (this._sideSec >= c.transitionMinSec) {
        this.combo += 1;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        this._emit('combo', { combo: this.combo, comboMult: driftComboMult(this.combo, c) });
      }
      this._side = side;
      this._sideSec = 0;
    } else if (isDrifting && this._side === 0) {
      this._side = side;
      this._sideSec = 0;
    }

    this._rate = driftRate(slip, speed, Math.max(1, this.combo), c);
    this.chain += this._rate * step;

    // Controlled end: straightened (slip below off-threshold) or stopped,
    // sustained for the grace window, banks the chain. Between slipOff and
    // slipOn the chain is held (hysteresis) but does not grow.
    if (absSlip < c.slipOffDeg || speed < c.stopSpeedKmh) {
      this._graceSec += step;
      if (this._graceSec >= c.bankGraceSec) this._bank();
    } else {
      this._graceSec = 0;
    }
    return this._drain();
  }
}

// ===========================================================================
// Time Attack
// ===========================================================================

export const TIME_ATTACK_DEFAULTS = Object.freeze({
  gates: [0, 1 / 3, 2 / 3],   // progress of S/F + 2 sector lines (3 sectors)
  initialClockSec: null,      // null => calibration lap time * clockLapFactor
  clockLapFactor: 1.1,
  gateBasePts: 60,            // gatePts = clamp(base + perSec*improve, 0, cap)
  gatePtsPerSec: 380,
  gatePtsCap: 900,
  budgetShave: 0.98,          // next-sector budget = prev sector * shave
  improveBonusCapSec: 3,      // extra clock from improvement, capped
  earlyGateSec: 8,            // crossing with more clock than this wastes pts
  earlyGateFactor: 0.7,
  lateGateSec: 2,             // crossing with less than this cuts pts
  lateGateFactor: 0.6,
  offTrackPenaltyPts: 50,     // per off-track event (edge-triggered)
  contactPenaltyPts: 100,     // per contact event (edge-triggered)
  contactImpactKmh: 8,
  slowSpeedKmh: 97,           // <60 mph on a straight, sustained, bleeds pts
  slowGraceSec: 2,
  slowPenaltyPtsPerSec: 10,
  voidWheelsOff: 3,
  maxDtSec: 0.25,
});

/**
 * One gate award (pure, exported for tuning/tests).
 * Clock model (inferred, playable reconstruction of the anchors): the clock
 * is topped up to the next sector's shaved budget plus a capped improvement
 * bonus, so improving 1–2 s/sector sustains the run while flat-out pace
 * bleeds the calibration surplus and dies around lap 5–7.
 */
export function timeAttackGate({ improveSec = 0, clockAtGateSec = 0, prevNextSectorSec = null } = {},
  config = TIME_ATTACK_DEFAULTS) {
  const improve = finite(improveSec, 0);
  const clock = Math.max(0, finite(clockAtGateSec, 0));
  let pts = clamp(config.gateBasePts + config.gatePtsPerSec * improve, 0, config.gatePtsCap);
  if (clock < config.lateGateSec) pts *= config.lateGateFactor;
  else if (clock > config.earlyGateSec) pts *= config.earlyGateFactor;
  const budget = prevNextSectorSec != null && Number.isFinite(prevNextSectorSec)
    ? Math.max(0, prevNextSectorSec * config.budgetShave) : 0;
  const bonusTimeSec = Math.max(0, budget - clock)
    + clamp(improve, 0, config.improveBonusCapSec);
  return {
    points: Math.round(pts),
    bonusTimeSec,
    clockAfterSec: clock + bonusTimeSec,
    budgetNextSec: budget,
    improveSec: improve,
  };
}

export class TimeAttackScorer extends BaseScorer {
  constructor(config = {}) {
    const cfg = { ...TIME_ATTACK_DEFAULTS, ...config };
    // Sanitise gates: finite, in [0,1), sorted, deduped; need >=2 sectors.
    const gates = [];
    for (const g of Array.isArray(cfg.gates) ? cfg.gates : []) {
      const n = finite(g, null);
      if (n === null || n < 0 || n >= 1) continue;
      if (gates.some((x) => Math.abs(x - n) < 1e-9)) continue;
      gates.push(n);
    }
    gates.sort((a, b) => a - b);
    cfg.gates = gates.length >= 2 ? gates : [...TIME_ATTACK_DEFAULTS.gates];
    super(cfg);
    this.mode = 'timeattack';
    this.reset();
  }

  reset() {
    this.phase = 'calibration'; // 'calibration' | 'running' | 'finished'
    this.lap = 1;               // current lap (1 = calibration)
    this.lapsCompleted = 0;
    this.sector = 0;            // sector currently being driven
    this.points = 0;            // gate points
    this.penaltyPoints = 0;     // <= 0, shown separately on the HUD (-22)
    this.clockSec = null;       // null until calibration completes
    this.sectorTimesSec = [];   // current lap, per sector (null until set)
    this.prevSectorTimesSec = null;
    this.bestLapSec = null;
    this.lastLapSec = null;
    this.gatesHit = 0;
    this.elapsedSec = 0;
    this._sectorElapsedSec = 0;
    this._lapElapsedSec = 0;
    this._prevProgress = null;
    this._offTrackLatched = false;
    this._contactLatched = false;
    this._slowSec = 0;
    this._slowPenaltyAcc = 0;
    return this;
  }

  get finished() { return this.phase === 'finished'; }
  get score() { return this.points + this.penaltyPoints; }
  get sectorCount() { return this.config.gates.length; }
  /** Progress value of the next gate line. */
  get nextGateProgress() {
    return this.config.gates[(this.sector + 1) % this.sectorCount];
  }

  snapshot() {
    return {
      mode: this.mode, phase: this.phase, finished: this.finished,
      lap: this.lap, lapsCompleted: this.lapsCompleted,
      sector: this.sector, sectorCount: this.sectorCount,
      nextGateProgress: this.nextGateProgress,
      points: this.points, penaltyPoints: Math.round(this.penaltyPoints),
      score: Math.round(this.score),
      clockSec: this.clockSec, gatesHit: this.gatesHit,
      sectorTimesSec: [...this.sectorTimesSec],
      prevSectorTimesSec: this.prevSectorTimesSec ? [...this.prevSectorTimesSec] : null,
      lastLapSec: this.lastLapSec, bestLapSec: this.bestLapSec,
      elapsedSec: this.elapsedSec,
    };
  }

  _penalise(pts, reason) {
    if (pts <= 0) return;
    this.penaltyPoints -= pts;
    this._emit('penalty', { reason, points: -pts, penaltyPoints: Math.round(this.penaltyPoints) });
  }

  _crossGate(sectorTimeSec) {
    const c = this.config;
    const sector = this.sector;
    const time = Math.max(0, finite(sectorTimeSec, this._sectorElapsedSec));
    this.sectorTimesSec[sector] = time;
    this._sectorElapsedSec = 0;
    const completesLap = sector === this.sectorCount - 1;
    const nextSector = (sector + 1) % this.sectorCount;

    if (this.phase === 'calibration') {
      this._emit('checkpoint', {
        lap: this.lap, sector, sectorTimeSec: time, calibration: true,
        points: 0, bonusTimeSec: 0, clockSec: null,
      });
      if (completesLap) {
        this.prevSectorTimesSec = [...this.sectorTimesSec];
        this.lapsCompleted = 1;
        this.lastLapSec = this.prevSectorTimesSec.reduce((a, b) => a + (b || 0), 0);
        this.bestLapSec = this.lastLapSec;
        this.lap = 2;
        this.phase = 'running';
        this.clockSec = c.initialClockSec != null
          ? Math.max(0, finite(c.initialClockSec, 0))
          : this.lastLapSec * c.clockLapFactor;
        this.sectorTimesSec = [];
        this._lapElapsedSec = 0;
        this._emit('calibrated', {
          lapTimeSec: this.lastLapSec, sectorTimesSec: [...this.prevSectorTimesSec],
          clockSec: this.clockSec,
        });
        this._emit('lap', { lap: 1, lapTimeSec: this.lastLapSec, calibration: true });
      }
    } else {
      const prev = this.prevSectorTimesSec ? this.prevSectorTimesSec[sector] : null;
      const improve = prev != null ? prev - time : 0;
      const prevNext = this.prevSectorTimesSec ? this.prevSectorTimesSec[nextSector] : null;
      const award = timeAttackGate(
        { improveSec: improve, clockAtGateSec: this.clockSec ?? 0, prevNextSectorSec: prevNext }, c);
      this.points += award.points;
      this.clockSec = award.clockAfterSec;
      this.gatesHit += 1;
      this._emit('checkpoint', {
        lap: this.lap, sector, sectorTimeSec: time, calibration: false,
        improveSec: improve, points: award.points, bonusTimeSec: award.bonusTimeSec,
        clockSec: this.clockSec, totalPoints: this.points,
      });
      if (completesLap) {
        const lapTime = this.sectorTimesSec.reduce((a, b) => a + (b || 0), 0);
        this.lapsCompleted = this.lap;
        this.lastLapSec = lapTime;
        if (this.bestLapSec === null || lapTime < this.bestLapSec) this.bestLapSec = lapTime;
        this.prevSectorTimesSec = [...this.sectorTimesSec];
        this.sectorTimesSec = [];
        this._lapElapsedSec = 0;
        this._emit('lap', { lap: this.lap, lapTimeSec: lapTime, calibration: false });
        this.lap += 1;
      }
    }
    this.sector = nextSector;
  }

  _finish(reason) {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    this.clockSec = 0;
    this._emit('finished', { reason, ...this.snapshot() });
  }

  /**
   * state: { progress (0..1 around lap, S/F at gates[0]) } for automatic
   * gate detection, and/or { checkpointCrossed:true, sectorTimeSec } fed
   * from director 'sector'/'lap' events. Plus { speedKmh, onStraight,
   * wheelsOff, offTrack, impactKmh } for penalties.
   */
  update(dt, state = {}) {
    if (this.phase === 'finished') return this._drain();
    const c = this.config;
    const step = clampDt(dt, c.maxDtSec);
    this.elapsedSec += step;
    this._sectorElapsedSec += step;
    this._lapElapsedSec += step;

    // Penalties (edge-triggered so sitting on grass is one offence).
    const offTrack = pickBool(state, ['offTrack'])
      || pick(state, ['wheelsOff'], 0) >= c.voidWheelsOff;
    if (offTrack && !this._offTrackLatched) this._penalise(c.offTrackPenaltyPts, 'offTrack');
    this._offTrackLatched = offTrack;
    const contact = pickBool(state, ['crashed', 'crash'])
      || pick(state, ['impactKmh', 'impactSpeedKmh', 'impact'], 0) >= c.contactImpactKmh;
    if (contact && !this._contactLatched) this._penalise(c.contactPenaltyPts, 'contact');
    this._contactLatched = contact;
    const speed = pick(state, ['speedKmh', 'speed'], null);
    if (this.phase === 'running' && speed !== null && speed < c.slowSpeedKmh
        && pickBool(state, ['onStraight', 'straight'])) {
      this._slowSec += step;
      if (this._slowSec > c.slowGraceSec) {
        this._slowPenaltyAcc += c.slowPenaltyPtsPerSec * step;
        const whole = Math.floor(this._slowPenaltyAcc);
        if (whole > 0) {
          this._slowPenaltyAcc -= whole;
          this._penalise(whole, 'tooSlow');
        }
      }
    } else {
      this._slowSec = 0;
    }

    // Gate crossing: explicit event wins; otherwise progress tracking.
    let crossed = false;
    if (pickBool(state, ['checkpointCrossed', 'gateCrossed'])) {
      crossed = true;
      this._crossGate(pick(state, ['sectorTimeSec'], null) ?? this._sectorElapsedSec);
    } else {
      const progress = pick(state, ['progress'], null);
      if (progress !== null) {
        const p = ((progress % 1) + 1) % 1;
        if (this._prevProgress !== null) {
          const gate = this.nextGateProgress;
          const prev = this._prevProgress;
          // Forward distance prev->p (wrap-aware); ignore teleports (>20% lap).
          const fwd = ((p - prev) % 1 + 1) % 1;
          const fwdToGate = ((gate - prev) % 1 + 1) % 1;
          if (fwd > EPS && fwd <= 0.2 && fwdToGate > EPS && fwdToGate <= fwd + EPS) {
            crossed = true;
            this._crossGate(this._sectorElapsedSec);
          }
        }
        this._prevProgress = p;
      }
    }

    // Clock runs only after calibration; 0 before a gate ends the run.
    // A gate crossed this tick already topped the clock up, so check after.
    if (this.phase === 'running' && this.clockSec !== null) {
      if (!crossed) this.clockSec -= step;
      if (this.clockSec <= 0) this._finish('time');
    }
    return this._drain();
  }
}

// ===========================================================================
// Drag
// ===========================================================================

export const DRAG_DISTANCES = Object.freeze({
  eighthMileM: 201.168, quarterMileM: 402.336, vanilla400M: 400, vanilla1000M: 1000,
});
export const DRAG_SPLITS_M = Object.freeze([18.288, 100.584, 201.168, 304.8, 402.336]); // 60/330ft, 1/8, 1000ft, 1/4
export const DRAG_TRAP_M = 20.1168; // final 66 ft

export const DRAG_DEFAULTS = Object.freeze({
  distanceM: 400,             // vanilla AC: 400 m or 1000 m (1/8 mi = 201.168)
  tree: 'sportsman',          // 'sportsman' .500 sequential | 'pro' .400 all-at-once
  amberIntervalSec: 0.5,      // sportsman spacing; pro green = amber + 0.4
  proGreenDelaySec: 0.4,
  holdMinSec: 0.2,            // random hold after both staged (anti-anticipation)
  holdMaxSec: 0.8,
  holdSec: null,              // fixed hold override (tests / deterministic AI)
  rng: null,                  // injectable () => [0,1); default Math.random
  stageTimeoutSec: 7,         // opponent must stage within this once one has
  bestOf: 5,                  // series length (selectable; vanilla unverified)
  lanes: ['player', 'opponent'],
  runTimeoutSec: 60,
  maxDtSec: 0.25,
});

function newLane(id) {
  return {
    id, preStaged: false, staged: false, launched: false, finished: false,
    foul: false, disqualified: false, distanceM: null, speedKmh: null,
    reactionSec: null, etSec: null, trapSpeedKmh: null, splits: [],
    _launchAtSec: null, _trapAtSec: null, _prevDistanceM: null,
  };
}

export class DragScorer extends BaseScorer {
  constructor(config = {}) {
    const cfg = { ...DRAG_DEFAULTS, ...config };
    if (!Array.isArray(cfg.lanes) || cfg.lanes.length === 0) cfg.lanes = ['player'];
    super(cfg);
    this.mode = 'drag';
    this.wins = {};
    for (const id of cfg.lanes) this.wins[id] = 0;
    this.round = 1;
    this.seriesWinner = null;
    this.reset();
  }

  /** Reset the current round; series wins survive unless resetSeries. */
  reset(resetSeries = false) {
    if (resetSeries) {
      for (const id of Object.keys(this.wins)) this.wins[id] = 0;
      this.round = 1;
      this.seriesWinner = null;
    }
    this.phase = 'staging'; // 'staging'|'hold'|'tree'|'green'|'finished'
    this.lanes = {};
    for (const id of this.config.lanes) this.lanes[id] = newLane(id);
    this.winner = null;
    this.elapsedSec = 0;        // round clock from first update
    this._phaseSec = 0;         // time in current phase
    this._holdSec = null;
    this._greenAtSec = null;    // elapsedSec when green lights (scheduled)
    this._ambersLit = 0;
    this._firstStagedAtSec = null;
    this._treeStarted = false;
    return this;
  }

  get finished() { return this.phase === 'finished'; }
  /** Amber bulbs lit (0..3); pro tree lights all three together. */
  get ambersLit() { return this._ambersLit; }
  get greenLit() { return this.phase === 'green' || this.phase === 'finished'; }

  laneSnapshot(lane) {
    return {
      id: lane.id, preStaged: lane.preStaged, staged: lane.staged,
      launched: lane.launched, finished: lane.finished, foul: lane.foul,
      disqualified: lane.disqualified, distanceM: lane.distanceM,
      speedKmh: lane.speedKmh, reactionSec: lane.reactionSec, etSec: lane.etSec,
      trapSpeedKmh: lane.trapSpeedKmh,
      trapSpeedMph: lane.trapSpeedKmh === null ? null : lane.trapSpeedKmh / 1.609344,
      totalSec: lane.reactionSec !== null && lane.etSec !== null
        ? lane.reactionSec + lane.etSec : null, // RT+ET decides heads-up
      splits: lane.splits.map((s) => ({ ...s })),
      redLit: lane.foul,
    };
  }

  snapshot() {
    const lanes = {};
    for (const [id, lane] of Object.entries(this.lanes)) lanes[id] = this.laneSnapshot(lane);
    return {
      mode: this.mode, phase: this.phase, finished: this.finished,
      distanceM: this.config.distanceM, tree: this.config.tree,
      ambersLit: this._ambersLit, greenLit: this.greenLit,
      lanes, winner: this.winner, round: this.round,
      wins: { ...this.wins }, bestOf: this.config.bestOf,
      seriesWinner: this.seriesWinner, elapsedSec: this.elapsedSec,
    };
  }

  _laneState(state, id) {
    if (!state) return {};
    if (state.lanes && typeof state.lanes === 'object') {
      if (Array.isArray(state.lanes)) {
        const idx = this.config.lanes.indexOf(id);
        return state.lanes[idx] || {};
      }
      return state.lanes[id] || {};
    }
    // Flat state applies to the first (player) lane.
    return id === this.config.lanes[0] ? state : {};
  }

  _startTree() {
    const c = this.config;
    const rng = typeof c.rng === 'function' ? c.rng : Math.random;
    this._holdSec = c.holdSec !== null && c.holdSec !== undefined
      ? Math.max(0, finite(c.holdSec, 0))
      : c.holdMinSec + clamp(finite(rng(), 0), 0, 1) * Math.max(0, c.holdMaxSec - c.holdMinSec);
    const treeSec = c.tree === 'pro' ? c.proGreenDelaySec : c.amberIntervalSec * 3;
    this._greenAtSec = this.elapsedSec + this._holdSec + treeSec;
    this._treeStarted = true;
    this.phase = 'hold';
    this._phaseSec = 0;
    this._emit('treeStart', { holdSec: this._holdSec, greenInSec: this._holdSec + treeSec });
  }

  _decideWinner() {
    const lanes = Object.values(this.lanes);
    const clean = lanes.filter((l) => !l.foul && !l.disqualified);
    if (clean.length === 1 && lanes.length > 1
        && lanes.every((l) => l !== clean[0] ? (l.foul || l.disqualified) : true)) {
      return clean[0].id; // opponent fouled/DQ: clean lane wins outright
    }
    const finishers = clean.filter((l) => l.finished && l.etSec !== null);
    if (finishers.length === 0) {
      // Both fouled: whoever left last wins (NHRA). reactionSec is negative,
      // so the later foul is the one closer to zero.
      const fouled = lanes.filter((l) => l.foul && l.reactionSec !== null);
      if (fouled.length === lanes.length && fouled.length > 1) {
        return fouled.reduce((a, b) => (b.reactionSec > a.reactionSec ? b : a)).id;
      }
      return null;
    }
    if (lanes.length === 1) return finishers[0].id;
    if (finishers.length < clean.length) return null; // still racing
    return finishers.reduce((a, b) =>
      ((b.reactionSec + b.etSec) < (a.reactionSec + a.etSec) ? b : a)).id;
  }

  _maybeFinish(reason) {
    if (this.phase === 'finished') return;
    const lanes = Object.values(this.lanes);
    const allDone = lanes.every((l) => l.finished || l.foul || l.disqualified);
    const winner = this._decideWinner();
    // A red light decides the winner but the clean lane still completes its
    // run for ET/trap; only timeout ends a round with lanes still out.
    if (!allDone && reason !== 'timeout') return;
    this.winner = winner;
    this.phase = 'finished';
    if (winner !== null) {
      this.wins[winner] = (this.wins[winner] || 0) + 1;
      const needed = Math.floor(this.config.bestOf / 2) + 1;
      if (this.wins[winner] >= needed) this.seriesWinner = winner;
    }
    this._emit('finished', { reason, winner, ...this.snapshot() });
    if (this.seriesWinner) this._emit('seriesWinner', { winner: this.seriesWinner, wins: { ...this.wins } });
  }

  /** Advance to the next round of the series (keeps wins). */
  nextRound() {
    if (this.seriesWinner) return this.snapshot();
    this.round += 1;
    this.reset(false);
    return this.snapshot();
  }

  /**
   * state: { lanes: { player: {...}, opponent: {...} } } or a flat object
   * for the player lane. Per lane: { distanceM (0 = stage beam, negative =
   * behind it), speedKmh, preStaged, staged } — beams derive from distance
   * when the booleans are absent (pre-stage 180 mm behind the line).
   */
  update(dt, state = {}) {
    if (this.phase === 'finished') return this._drain();
    const c = this.config;
    const step = clampDt(dt, c.maxDtSec);
    const t0 = this.elapsedSec;
    this.elapsedSec += step;
    this._phaseSec += step;

    // --- read lanes, staging beams -------------------------------------
    for (const lane of Object.values(this.lanes)) {
      const s = this._laneState(state, lane.id);
      const dist = pick(s, ['distanceM', 'distance'], null);
      lane.speedKmh = pick(s, ['speedKmh', 'speed'], lane.speedKmh);
      if (dist !== null) lane.distanceM = dist;
      if (s.preStaged !== undefined || s.staged !== undefined) {
        lane.preStaged = s.preStaged === true || s.staged === true;
        lane.staged = s.staged === true;
      } else if (dist !== null && !lane.launched) {
        lane.preStaged = dist >= -0.18;
        lane.staged = dist >= -0.02 && dist <= 0;
      }
      if (lane.staged && this._firstStagedAtSec === null && !this._treeStarted) {
        this._firstStagedAtSec = this.elapsedSec;
        this._emit('staged', { lane: lane.id });
      }
    }

    // --- tree sequencing -------------------------------------------------
    const laneList = Object.values(this.lanes);
    if (!this._treeStarted) {
      if (laneList.every((l) => l.staged)) {
        this._startTree();
      } else if (this._firstStagedAtSec !== null && laneList.length > 1
          && this.elapsedSec - this._firstStagedAtSec > c.stageTimeoutSec) {
        for (const lane of laneList) {
          if (!lane.staged && !lane.disqualified) {
            lane.disqualified = true;
            this._emit('stageTimeout', { lane: lane.id });
          }
        }
        this._startTree(); // staged lane still gets its run
      }
    }
    if (this._treeStarted && this.phase !== 'green') {
      const greenIn = this._greenAtSec - this.elapsedSec;
      const treeSec = c.tree === 'pro' ? c.proGreenDelaySec : c.amberIntervalSec * 3;
      const intoTree = treeSec - greenIn; // <0 during hold
      if (intoTree >= 0 && this.phase === 'hold') {
        this.phase = 'tree';
        this._phaseSec = 0;
      }
      if (this.phase === 'tree') {
        const lit = c.tree === 'pro' ? 3
          : clamp(Math.floor(intoTree / c.amberIntervalSec) + 1, 0, 3);
        if (lit > this._ambersLit) {
          this._ambersLit = lit;
          this._emit('amber', { lit });
        }
      }
      if (greenIn <= 0) {
        this.phase = 'green';
        this._phaseSec = 0;
        this._ambersLit = 3;
        this._emit('green', {});
      }
    }

    // --- launches, splits, finish (crossing times interpolated in-tick) --
    for (const lane of laneList) {
      const s = this._laneState(state, lane.id);
      const dist = pick(s, ['distanceM', 'distance'], null);
      if (dist === null) continue;
      const prev = lane._prevDistanceM;
      const crossTime = (mark) => {
        if (prev === null || dist === prev) return this.elapsedSec;
        const f = clamp((mark - prev) / (dist - prev), 0, 1);
        return t0 + f * step;
      };

      if (!lane.launched && dist > 0 && (prev === null || prev <= 0)) {
        lane.launched = true;
        lane._launchAtSec = crossTime(0);
        if (this._greenAtSec === null || lane._launchAtSec < this._greenAtSec - EPS) {
          lane.foul = true;
          lane.reactionSec = this._greenAtSec === null
            ? null : lane._launchAtSec - this._greenAtSec; // negative = red
          this._emit('falseStart', { lane: lane.id, reactionSec: lane.reactionSec });
          this._emit('redLight', { lane: lane.id, reactionSec: lane.reactionSec });
        } else {
          lane.reactionSec = lane._launchAtSec - this._greenAtSec;
          this._emit('launch', { lane: lane.id, reactionSec: lane.reactionSec });
        }
      }

      if (lane.launched && !lane.finished) {
        for (const mark of DRAG_SPLITS_M) {
          if (mark > c.distanceM) continue;
          if (prev !== null && prev < mark && dist >= mark
              && !lane.splits.some((sp) => sp.distanceM === mark)) {
            const split = {
              distanceM: mark,
              etSec: crossTime(mark) - lane._launchAtSec,
              speedKmh: lane.speedKmh,
            };
            lane.splits.push(split);
            this._emit('split', { lane: lane.id, ...split });
          }
        }
        const trapStart = c.distanceM - DRAG_TRAP_M;
        if (lane._trapAtSec === null && prev !== null && prev < trapStart && dist >= trapStart) {
          lane._trapAtSec = crossTime(trapStart);
        }
        if (prev !== null && prev < c.distanceM && dist >= c.distanceM) {
          const finishAt = crossTime(c.distanceM);
          lane.finished = true;
          lane.etSec = finishAt - lane._launchAtSec;
          if (lane._trapAtSec !== null && finishAt > lane._trapAtSec) {
            lane.trapSpeedKmh = (DRAG_TRAP_M / (finishAt - lane._trapAtSec)) * 3.6;
          } else if (lane.speedKmh !== null) {
            lane.trapSpeedKmh = lane.speedKmh; // coarse ticks: fall back to speedo
          }
          this._emit('finish', {
            lane: lane.id, etSec: lane.etSec, reactionSec: lane.reactionSec,
            trapSpeedKmh: lane.trapSpeedKmh, foul: lane.foul,
          });
        }
      }
      lane._prevDistanceM = dist;
    }

    if (this.elapsedSec > c.runTimeoutSec && this._treeStarted) {
      this._maybeFinish('timeout');
    } else {
      this._maybeFinish('complete');
    }
    return this._drain();
  }
}

// ===========================================================================
// Special Events / medals
// ===========================================================================

/**
 * Family scoring direction and inferred silver/bronze derivation from gold.
 * drift gold 25,000 is documented; TA gold ~12k is the observed scale;
 * hotlap +2%/+4% matches the two exact triples found in recon
 * (1:24/1:25/1:27 and 1:27/1:28/1:30); race P1/P2/P3 inferred.
 */
export const SPECIAL_EVENT_FAMILIES = Object.freeze({
  drift: { direction: 'higher', unit: 'pts', silverFromGold: (g) => Math.round(g * 0.6), bronzeFromGold: (g) => Math.round(g * 0.3) },
  timeattack: { direction: 'higher', unit: 'pts', silverFromGold: (g) => Math.round(g * 0.65), bronzeFromGold: (g) => Math.round(g * 0.4) },
  hotlap: { direction: 'lower', unit: 'ms', silverFromGold: (g) => Math.round(g * 1.02), bronzeFromGold: (g) => Math.round(g * 1.04) },
  drag: { direction: 'lower', unit: 's', silverFromGold: (g) => g * 1.02, bronzeFromGold: (g) => g * 1.04 },
  race: { direction: 'lower', unit: 'position', silverFromGold: () => 2, bronzeFromGold: () => 3 },
});

export const MEDAL_RANK = Object.freeze({ gold: 3, silver: 2, bronze: 1, none: 0 });

function familyOf(family) {
  const key = String(family || '').toLowerCase().replace(/[\s_-]/g, '');
  const alias = { ta: 'timeattack', timeattack: 'timeattack', tt: 'hotlap', timetrial: 'hotlap' };
  const fam = SPECIAL_EVENT_FAMILIES[alias[key] || key];
  if (!fam) throw new TypeError(`unknown special-event family: ${family}`);
  return { key: alias[key] || key, ...fam };
}

/** Build {bronze, silver, gold} from a gold target using family ratios. */
export function defaultThresholds(family, gold) {
  const fam = familyOf(family);
  const g = finite(gold, null);
  if (g === null) throw new TypeError(`gold target must be finite, got ${gold}`);
  return normalizeThresholds(fam.key, {
    gold: g, silver: fam.silverFromGold(g), bronze: fam.bronzeFromGold(g),
  });
}

/**
 * Validate/normalise a thresholds object (or {gold} shorthand, expanded via
 * family ratios). Throws TypeError on non-finite or mis-ordered targets so
 * bad event data fails loudly at load, not at the results screen.
 */
export function normalizeThresholds(family, thresholds) {
  const fam = familyOf(family);
  if (!thresholds || typeof thresholds !== 'object') {
    throw new TypeError('thresholds must be {bronze, silver, gold} or {gold}');
  }
  let { bronze, silver, gold } = thresholds;
  gold = finite(gold, null);
  if (gold === null) throw new TypeError('thresholds.gold must be finite');
  silver = finite(silver, null) ?? fam.silverFromGold(gold);
  bronze = finite(bronze, null) ?? fam.bronzeFromGold(gold);
  const ordered = fam.direction === 'higher'
    ? bronze <= silver && silver <= gold
    : gold <= silver && silver <= bronze;
  if (!ordered) {
    throw new TypeError(
      `${fam.key} thresholds mis-ordered for ${fam.direction}-is-better: `
      + `bronze=${bronze} silver=${silver} gold=${gold}`);
  }
  return { bronze, silver, gold };
}

/** Extract the comparable numeric value from a result of any scorer shape. */
export function resultValue(family, result) {
  const fam = familyOf(family);
  if (result === null || result === undefined) return null;
  if (typeof result === 'number') return finite(result, null);
  if (result.valid === false || result.invalid === true) return null;
  if (fam.key === 'drift' || fam.key === 'timeattack') {
    return pick(result, ['score', 'points', 'pts'], null);
  }
  if (fam.key === 'hotlap') {
    const ms = pick(result, ['lapMs', 'bestLapMs', 'timeMs', 'ms'], null);
    if (ms !== null) return ms;
    const sec = pick(result, ['lapSec', 'bestLapSec', 'timeSec'], null);
    return sec === null ? null : sec * 1000;
  }
  if (fam.key === 'drag') {
    if (result.foul === true || result.falseStart === true) return null;
    return pick(result, ['etSec', 'et', 'timeSec'], null);
  }
  return pick(result, ['position', 'place', 'finishPosition'], null); // race
}

/**
 * Evaluate a result against medal thresholds.
 * event: { family, thresholds } (or pass family+thresholds via event fields
 * gold/silver/bronze). result: number or scorer snapshot/result object.
 * Returns { medal: 'gold'|'silver'|'bronze'|null, value, thresholds,
 *           direction, nextMedal, gapToNext } where gapToNext is the
 * improvement still needed for the next medal up (null at gold / no value).
 */
export function evaluateMedal(event, result) {
  if (!event || typeof event !== 'object') throw new TypeError('event object required');
  const fam = familyOf(event.family);
  const thresholds = normalizeThresholds(fam.key,
    event.thresholds || { gold: event.gold, silver: event.silver, bronze: event.bronze });
  const value = resultValue(fam.key, result);
  const base = { value, thresholds, direction: fam.direction, family: fam.key, unit: fam.unit };
  if (value === null) return { ...base, medal: null, nextMedal: 'bronze', gapToNext: null };

  const meets = (target) => (fam.direction === 'higher' ? value >= target : value <= target);
  let medal = null;
  if (meets(thresholds.gold)) medal = 'gold';
  else if (meets(thresholds.silver)) medal = 'silver';
  else if (meets(thresholds.bronze)) medal = 'bronze';

  const ladder = ['bronze', 'silver', 'gold'];
  const nextMedal = medal === 'gold' ? null
    : ladder[medal === null ? 0 : ladder.indexOf(medal) + 1];
  const gapToNext = nextMedal === null ? null
    : Math.abs(thresholds[nextMedal] - value);
  return { ...base, medal, nextMedal, gapToNext };
}

/** True if `candidate` is a better result than `incumbent` for the family. */
export function isBetterResult(family, candidate, incumbent) {
  const fam = familyOf(family);
  const c = resultValue(fam.key, candidate);
  if (c === null) return false;
  const i = resultValue(fam.key, incumbent);
  if (i === null) return true;
  return fam.direction === 'higher' ? c > i : c < i;
}

/** Keep the better of two stored results (for best/medal persistence). */
export function bestResult(family, incumbent, candidate) {
  return isBetterResult(family, candidate, incumbent) ? candidate : incumbent;
}

/**
 * Seed event table structure. Threshold provenance is explicit per event:
 * drift gold 25,000 documented (silver/bronze inferred ratios), TA gold
 * 12,000 = observed gold scale (targets unpublished), hotlap triple is one
 * of only two exact B/S/G sets found in recon, race P1/P2/P3 inferred.
 * Car/track ids are placeholders for the data layer to bind.
 */
export const SPECIAL_EVENT_SEED = Object.freeze([
  Object.freeze({
    id: 'drift-legend', name: 'Drift Legend', family: 'drift',
    car: 'bmw-m3-e30-drift', track: 'drift', layout: null,
    conditions: { assists: 'tc-off' },
    thresholds: Object.freeze(defaultThresholds('drift', 25000)),
    thresholdProvenance: 'gold documented; silver/bronze inferred 60%/30%',
  }),
  Object.freeze({
    id: 'pro-attitude', name: 'Pro Attitude', family: 'timeattack',
    car: null, track: null, layout: null, conditions: {},
    thresholds: Object.freeze(defaultThresholds('timeattack', 12000)),
    thresholdProvenance: 'gold = observed ~12k scale; targets unpublished, ratios inferred',
  }),
  Object.freeze({
    id: 'god-of-wind', name: 'God of Wind', family: 'hotlap',
    car: null, track: null, layout: null, conditions: {},
    thresholds: Object.freeze({ gold: 84000, silver: 85000, bronze: 87000 }),
    thresholdProvenance: 'exact B/S/G triple from recon (1:24/1:25/1:27)',
  }),
  Object.freeze({
    id: 'race-gold', name: 'Race (seed)', family: 'race',
    car: null, track: null, layout: null, conditions: {},
    thresholds: Object.freeze({ gold: 1, silver: 2, bronze: 3 }),
    thresholdProvenance: 'P1/P2/P3 inferred from career grading',
  }),
]);

// ===========================================================================
// Factory
// ===========================================================================

export const MODE_IDS = Object.freeze(['drift', 'timeattack', 'drag']);

export function createModeScorer(mode, config = {}) {
  const key = String(mode || '').toLowerCase().replace(/[\s_-]/g, '');
  if (key === 'drift') return new DriftScorer(config);
  if (key === 'timeattack' || key === 'ta') return new TimeAttackScorer(config);
  if (key === 'drag') return new DragScorer(config);
  throw new TypeError(`unknown mode scorer: ${mode} (expected ${MODE_IDS.join('|')})`);
}

export default createModeScorer;
