// race/ai.js — AI opponent driver (pure module, no three.js import).
//
// Contract:  export class AIController {
//              constructor(skill /*0..1*/, racingLine, opts)
//              update(state, others, dt) -> input
//              reset()
//            }
//
// Shared conventions (CONTRACT.md):
//   heading 0 = -Z, forward = (sin h, -cos h), steer + = right.
//   state  = { x, z, heading, vx, vz, speedKmh, ... }
//   racingLine = [{ x, z, speed /* m/s target */, heading, progress, grade? }, ...]
//                closed loop (heading/progress optional — derived if absent)
//   input  = { throttle, brake, steer /*-1..1*/, clutch, handbrake,
//              gearUp, gearDown, lookBack }
//
// Method: steering blends pure pursuit to a speed-scaled lookahead point
// with a Stanley-style heading + cross-track term and curvature
// feedforward. Pure pursuit alone can steer the wrong way when the car is
// far inside a bend (the lookahead point wraps around the corner, so the
// target bearing flips even though the line is still to one side); the
// cross-track term is sign-unambiguous and dominates as lateral error
// grows. Target speed from a braking-curve scan ahead along the line
// (allowed speed = min over interpolated points ahead of
// sqrt(v_i^2 + 2*a_plan*d_i), d_i measured from the car's true arc
// position), tracked with a feedforward+P speed controller. Deliberately
// conservative (plan decel well below real brake capability) so the car
// laps cleanly even if the line speeds are optimistic.
//
// AC numbers: skill = strength/100 (useful range 0.80..1.00, presets
// Easy .88 / Medium .94 / Hard .98 / Alien 1.00). Strength scales target
// corner speed (speedScale = 0.985 * skill^0.12: near-limit pace at the
// top of the range) and braking point. Aggression is separate: it does NOT
// change clean-air pace, only wheel-to-wheel decisions (follow gap, overtake
// trigger/commit, side-by-side lift).
//
// opts: {
//   carDef,          // cars.js entry (brakePower/topSpeedKmh/tyreGrip used if sane)
//   aggression,      // 0..1, default 0.5 (AC recommended; NOT tied to skill)
//   seed,            // integer; per-driver personality (offset, noise, start delay)
//   startDelay,      // seconds of launch reaction delay; default random 0.1..0.4
//   trackWidth,      // metres, default 12 (only used to pick an overtake side)
//   wheelbase,       // metres, default 2.7 (or carDef.wheelbaseM)
//   maxSteerRad,     // steering angle at steer=1, default 0.52
//   speedFactor,     // extra multiplier on target speed, default 1
//   brakeDecel,      // override planned braking decel m/s^2
//   lineOffset,      // override personal lateral offset from the line, metres
// }
//
// update(state, others, dt, signal): `signal` is optional; pass false (or
// {go:false}) during countdown and the launch-delay timer will not start
// until it turns true. If omitted, the timer starts at the first update.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// Deterministic per-driver RNG (mulberry32).
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const blankInput = () => ({
  throttle: 0, brake: 0, steer: 0, clutch: 0, handbrake: false,
  gearUp: false, gearDown: false, lookBack: false,
});

export class AIController {
  constructor(skill = 0.8, racingLine = [], opts = {}) {
    // Accept strength/aggression as fractions (0..1) or AC percents (80..100 / 0..100).
    const frac = (v, dflt) => {
      if (!Number.isFinite(v)) return dflt;
      return clamp(v > 1.5 ? v / 100 : v, 0, 1);
    };
    this.skill = frac(skill, 0.8);
    this.opts = opts || {};
    const carDef = this.opts.carDef || {};
    this.aggression = frac(this.opts.aggression, 0.5);

    // --- vehicle-ish parameters (defensive about carDef units) ---
    this.wheelbase = this.opts.wheelbase || carDef.wheelbaseM || carDef.wheelbase || 2.7;
    // Low-speed steering lock (rad at steer=1, v=0). vehicle.js shrinks the
    // effective lock with speed: lock/(1+(v/13)^1.35), floor 0.035 — the
    // per-class locks below mirror its CLASS_GEO. Normalising steer by a
    // constant 0.52 rad understeered ~3x in slow corners at 25 m/s (the
    // car ploughed off every chicane), so _steerForAngle divides by the
    // speed-sensitive lock instead.
    const CLASS_LOCK = { road: 0.58, gt3: 0.48, formula: 0.38, classic: 0.55, drift: 0.68 };
    this.lockLow = this.opts.maxSteerRad || carDef.maxSteerRad ||
      CLASS_LOCK[String(carDef.class || '').toLowerCase()] || 0.52;
    this.maxSteerRad = this.lockLow;
    this.topSpeed = carDef.topSpeedKmh ? carDef.topSpeedKmh / 3.6 : 75; // m/s
    this.trackWidth = this.opts.trackWidth || 12;

    // Planned braking decel: well under what the brakes can actually do, so
    // tracking lag / a slippery surface still leaves margin. brakePower in
    // cars.js has no contracted unit: treat 4..30 as m/s^2, <=2 as a 0..1
    // normalised rating, anything else as unknown.
    let brakeFull = 13; // assumed full-brake decel, m/s^2
    const bp = carDef.brakePower;
    if (Number.isFinite(bp)) {
      if (bp > 3 && bp <= 30) brakeFull = bp;
      else if (bp > 0 && bp <= 2) brakeFull = bp * 11.5; // cars.js: decel = brakePower * 11.5
    }
    this.brakeFull = brakeFull;
    // brakeFull is the pedal's target decel BEFORE the tyre ellipse caps
    // it (vehicle.js): a GT3 asks 16.7 m/s^2 but the tyres deliver
    // ~grip*g at low speed. Planning at 0.88*brakeFull (14.6) therefore
    // braked later than the car can physically stop. Cap the plan by
    // tyre grip so the braking curve is achievable.
    const gripForPlan = Number.isFinite(carDef.tyreGrip)
      ? Math.max(0.4, carDef.tyreGrip) : 1.15;
    const plan = Number.isFinite(this.opts.brakeDecel)
      ? this.opts.brakeDecel
      : clamp(Math.min(brakeFull * 0.88, gripForPlan * 9.81 * 0.88), 6.0, 16.0);
    // Lower strength brakes earlier. Aggression must not move the clean-air
    // braking point (AC: it only changes wheel-to-wheel decisions).
    this.aPlan = plan * (0.9 + 0.1 * this.skill);

    // Target-speed scaling: the shared racing line was generated at MU 1.4,
    // so normalize corner speeds to this car's real grip (+ a little aero),
    // then run near that limit for high strength (100% -> 97% of limit).
    // No aggression term: aggression is not pace.
    const grip = Number.isFinite(carDef.tyreGrip) ? Math.max(0.4, carDef.tyreGrip) : 1.15;
    const df = Number.isFinite(carDef.downforce) ? Math.max(0, carDef.downforce) : 0.2;
    const gripScale = clamp(Math.sqrt((grip + 0.12 * df) / 1.4), 0.72, 1.08);
    // Per-class pace trim, measured headless (qa/round2/drive/
    // ai-lap-probe.mjs): grip normalisation alone leaves the classic
    // (312T: high CG, slow steering rack, period tyres) spinning at
    // every slow corner — clean at 0.8x — and the drift car riding
    // kerbs. Road/GT3/formula need no trim.
    const CLASS_PACE = { classic: 0.8, drift: 0.94 };
    const classPace = CLASS_PACE[String(carDef.class || '').toLowerCase()] || 1;
    this.speedScale = 0.97 * Math.pow(Math.max(this.skill, 0.05), 0.12) * gripScale * classPace *
      (Number.isFinite(this.opts.speedFactor) ? this.opts.speedFactor : 1);

    // --- racing line preprocessing ---
    const raw = Array.isArray(racingLine)
      ? racingLine
      : (racingLine && Array.isArray(racingLine.racingLine) ? racingLine.racingLine : []);
    this._buildLine(raw, carDef);

    // --- per-driver personality (seeded) ---
    const seed = Number.isFinite(this.opts.seed)
      ? this.opts.seed
      : (Math.random() * 0xffffffff) >>> 0;
    this.seed = seed;
    this._rng = mulberry32(seed);
    const rng = this._rng;
    // Personal line offset is flavour, not pace: keep it well inside a car
    // width so it can never fight rejoining the line or flip a steer sign.
    this.lineOffset = Number.isFinite(this.opts.lineOffset)
      ? clamp(this.opts.lineOffset, -2.5, 2.5)
      : (rng() * 2 - 1) * (0.3 + 0.8 * (1 - this.skill)); // metres, +-1.1 max
    this.wanderPhase = rng() * Math.PI * 2;
    this.wanderFreq = 0.04 + rng() * 0.07; // Hz, slow drift across the line
    this.wanderAmp = 0.35 * (1.05 - this.skill);
    this.noisePhase = rng() * Math.PI * 2;
    this._startDelayBase = Number.isFinite(this.opts.startDelay)
      ? Math.max(0, this.opts.startDelay)
      : clamp((0.02 + rng() * 0.16) * (1.15 - 0.5 * this.skill), 0.02, 0.22);

    this.reset();
  }

  _buildLine(raw, carDef) {
    const pts = raw.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
    this.n = pts.length;
    this.xs = new Float64Array(this.n);
    this.zs = new Float64Array(this.n);
    this.speeds = new Float64Array(this.n); // m/s target at each point
    this.grades = new Float64Array(this.n);
    this.headings = new Float64Array(this.n);
    this.cum = new Float64Array(this.n); // arc length at each point
    this.segLen = new Float64Array(this.n); // length of segment i -> i+1
    this.totalLength = 0;
    if (this.n === 0) return;

    // Speeds: trust the line, but if values look like km/h convert them.
    let maxSpeed = 0;
    for (const p of pts) if (Number.isFinite(p.speed)) maxSpeed = Math.max(maxSpeed, p.speed);
    const speedDiv = maxSpeed > 115 ? 3.6 : 1;
    const haveSpeeds = maxSpeed > 3;

    for (let i = 0; i < this.n; i++) {
      const grade = pts[i].grade ?? pts[i].slope;
      this.grades[i] = Number.isFinite(grade) ? clamp(grade, -0.45, 0.45) : 0;
      this.xs[i] = pts[i].x;
      this.zs[i] = pts[i].z;
      this.speeds[i] = haveSpeeds && Number.isFinite(pts[i].speed)
        ? clamp(pts[i].speed / speedDiv, 4, 95)
        : 0;
    }
    for (let i = 0; i < this.n; i++) {
      const j = (i + 1) % this.n;
      const dx = this.xs[j] - this.xs[i];
      const dz = this.zs[j] - this.zs[i];
      this.segLen[i] = Math.hypot(dx, dz);
      this.headings[i] = Number.isFinite(pts[i].heading)
        ? pts[i].heading
        : Math.atan2(dx, -dz); // forward=(sin h,-cos h)
      this.cum[i] = this.totalLength;
      this.totalLength += this.segLen[i];
    }

    if (!haveSpeeds) {
      // Derive speeds from curvature: v = sqrt(latAccel / kappa), then
      // smooth with a min-filter so a single kink doesn't spike the target.
      const grip = Number.isFinite(carDef.tyreGrip) ? carDef.tyreGrip : 1.1;
      const latAccel = clamp(8.5 * grip, 7, 15);
      const rawV = new Float64Array(this.n);
      for (let i = 0; i < this.n; i++) {
        const prev = (i - 1 + this.n) % this.n;
        const dH = Math.abs(wrapAngle(this.headings[i] - this.headings[prev]));
        const ds = Math.max(1, (this.segLen[prev] + this.segLen[i]) / 2);
        const kappa = dH / ds;
        rawV[i] = kappa < 1e-4 ? this.topSpeed
          : clamp(Math.sqrt(latAccel / kappa), 6, this.topSpeed);
      }
      for (let i = 0; i < this.n; i++) {
        let m = Infinity;
        for (let k = -3; k <= 3; k++) m = Math.min(m, rawV[(i + k + this.n) % this.n]);
        this.speeds[i] = m;
      }
    }
  }

  // Steer input (-1..1) that asks vehicle.js for wheel angle `angle` rad
  // at forward speed v, inverting its speed-sensitive max lock.
  _steerForAngle(angle, v) {
    const effLock = Math.max(0.035,
      this.lockLow / (1 + Math.pow(Math.max(v, 0) / 13, 1.35)));
    return angle / effLock;
  }

  reset() {
    this.t = 0;
    this.startDelay = this._startDelayBase;
    this.launched = false; // becomes true once the go signal is seen
    this.lastIdx = 0;
    this.hasIdx = false;
    this.prev = blankInput();
    this.avoidOffset = 0; // extra lateral offset for overtaking, metres
    this.towOffset = 0; // lateral bias toward a rival's slipstream, metres
    this.overtakeSide = 0;
    this.steerNoise = 0;
    this.mode = 'normal'; // 'normal' | 'recover' | 'reverse'
    this.modeTimer = 0;
    this.stuckTimer = 0;
    this.recoverCooldown = 0;
    this.mistakeTimer = 0;
    this.wasBraking = false;
    this.reverseStart = null;
    // Exposed for debugging / HUD: last computed targets.
    this.debug = { targetSpeed: 0, lineDist: 0, lineIndex: 0, mode: 'normal', slipstream: false, offTrack: false };
  }

  // Nearest point on the line (segment projection). Searches a window around
  // the last index; falls back to a full search if that looks wrong (spawn,
  // teleport, big spin). Returns {idx, s (arc pos), dist, lat, heading, x, z}
  // where lat is signed metres right of the line.
  _nearest(x, z) {
    const n = this.n;
    let best = null;
    const scan = (from, to) => {
      for (let k = from; k <= to; k++) {
        const i = ((k % n) + n) % n;
        const j = (i + 1) % n;
        const ax = this.xs[i], az = this.zs[i];
        const abx = this.xs[j] - ax, abz = this.zs[j] - az;
        const len2 = abx * abx + abz * abz;
        let f = len2 > 0 ? ((x - ax) * abx + (z - az) * abz) / len2 : 0;
        f = clamp(f, 0, 1);
        const px = ax + abx * f, pz = az + abz * f;
        const dx = x - px, dz = z - pz;
        const d2 = dx * dx + dz * dz;
        // Tie-break at a shared vertex toward the forward segment (f~0),
        // not the segment behind (f~1): arc position / braking scan must
        // start from where the car is, not one segment back.
        const tieForward = best && Math.abs(d2 - best.d2) <= 1e-7 &&
          best.f > 0.99 && f < 0.01;
        if (!best || d2 < best.d2 - 1e-7 || tieForward) {
          // Heading interpolated along the segment (wrap-safe): using the
          // start vertex heading skews lat/headingErr on sparse lines and
          // at the +-pi wrap.
          const h = this.headings[i] +
            wrapAngle(this.headings[j] - this.headings[i]) * f;
          // right vector = (cos h, sin h); lat = signed metres right of line
          best = {
            idx: i, k, f, d2, x: px, z: pz, heading: h,
            s: this.cum[i] + f * this.segLen[i],
            lat: dx * Math.cos(h) + dz * Math.sin(h),
          };
        }
      }
    };
    if (this.hasIdx && n > 90) {
      const from = this.lastIdx - 12, to = this.lastIdx + 70;
      scan(from, to);
      // A window best at the window edge (or implausibly far) means the
      // window is stale — teleport, reset, reused controller, big spin.
      // The old 30 m acceptance let a segment ~25 m along the track pass
      // as "nearest", shifting lookahead and the braking scan with it.
      if (!best || best.d2 > 20 * 20 || best.k <= from + 1 || best.k >= to - 1) {
        best = null;
        scan(0, n - 1);
      }
    } else {
      scan(0, n - 1);
    }
    this.lastIdx = best.idx;
    this.hasIdx = true;
    best.dist = Math.sqrt(best.d2);
    return best;
  }

  // Interpolated line point at arc position s (wraps). Returns {x,z,heading,speed,grade,idx}
  // Binary search on cum[] — independent of lastIdx, so a stale nearest
  // index can never send the lookahead target to the wrong part of the lap.
  _pointAt(s) {
    const n = this.n;
    let ss = s % this.totalLength;
    if (ss < 0) ss += this.totalLength;
    let lo = 0, hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.cum[mid] <= ss) lo = mid; else hi = mid - 1;
    }
    const i = lo;
    const j = (i + 1) % n;
    const f = this.segLen[i] > 0
      ? clamp((ss - this.cum[i]) / this.segLen[i], 0, 1)
      : 0;
    return {
      x: this.xs[i] + (this.xs[j] - this.xs[i]) * f,
      z: this.zs[i] + (this.zs[j] - this.zs[i]) * f,
      heading: this.headings[i] +
        wrapAngle(this.headings[j] - this.headings[i]) * f,
      grade: this.grades[i] + (this.grades[j] - this.grades[i]) * f,
      speed: this.speeds[i] + (this.speeds[j] - this.speeds[i]) * f,
      idx: i,
    };
  }

  // Braking-curve scan: highest speed we may carry now and still slow to
  // every upcoming line speed at aPlan. Also reports the binding point so
  // the speed controller can feed forward the required decel.
  _targetSpeed(sPos, v) {
    const n = this.n;
    const a = this.aPlan;
    // Scan far enough to brake from current speed to a near-stop, plus
    // margin; the old 430 m cap truncated that at high speed / low skill.
    const scanDist = clamp((v * v) / (2 * a) + 90, 110, 650);
    let allowed = Infinity;
    let bindDist = 0;
    let bindSpeed = Infinity;
    // Integrate gravity over the approach, including hills before a flat bend.
    let prevD = 0, prevGrade = 0, gravityWork = 0;
    const evaluate = (d, lineSpeed, grade) => {
      const meanGrade = (grade + prevGrade) * 0.5;
      gravityWork += (d - prevD) * 9.81 * meanGrade / Math.sqrt(1 + meanGrade * meanGrade);
      prevD = d;
      prevGrade = grade;
      const aEff = d > 0 ? clamp(a + gravityWork / d, 0.35 * a, 1.25 * a) : a;
      // Slow-corner margin: the line's curvature is blurred (track.js),
      // so peak |k| in chicanes/hairpins is underestimated and the line
      // speed there sits at/over the tyre limit with no downforce to
      // help — measured: Monza Roggia R40 at line speed = 1.29 g
      // transient, car spins; at 0.85x it laps clean. Fast corners keep
      // full pace (downforce + sustained curvature the blur captures).
      const slowMargin = 0.84 + 0.16 * clamp((lineSpeed - 18) / 42, 0, 1);
      const vi = lineSpeed * this.speedScale * slowMargin * (1 + 0.15 * grade);
      const allowI = Math.sqrt(vi * vi + 2 * aEff * Math.max(0, d - 1));
      if (allowI < allowed) { allowed = allowI; bindDist = d; bindSpeed = vi; }
    };
    // Start at the car's true arc position inside its segment — not at
    // the segment's start vertex. The old scan charged the full segment
    // length to the next vertex even when the car was already most of
    // the way through it, and only sampled vertex speeds, so a slow
    // zone beginning mid-segment (or on a sparse line) was seen late
    // or not at all. Sample interpolated speeds every <=6 m instead.
    let ss = sPos % this.totalLength;
    if (ss < 0) ss += this.totalLength;
    let lo = 0, hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.cum[mid] <= ss) lo = mid; else hi = mid - 1;
    }
    let i = lo;
    let offset = ss - this.cum[i]; // metres into segment i
    let d = 0;
    for (let steps = 0; steps <= n && d <= scanDist; steps++) {
      const j = (i + 1) % n;
      const segTotal = this.segLen[i];
      const segDist = Math.max(0, segTotal - offset);
      const f0 = segTotal > 0 ? clamp(offset / segTotal, 0, 1) : 0;
      const v0 = this.speeds[i] + (this.speeds[j] - this.speeds[i]) * f0;
      const g0 = this.grades[i] + (this.grades[j] - this.grades[i]) * f0;
      if (steps === 0) evaluate(0, v0, g0);
      const sub = Math.max(1, Math.ceil(segDist / 6));
      for (let m = 1; m <= sub; m++) {
        const dd = d + (segDist * m) / sub;
        if (dd > scanDist + 6) break;
        evaluate(dd, v0 + (this.speeds[j] - v0) * (m / sub),
          g0 + (this.grades[j] - g0) * (m / sub));
      }
      d += segDist;
      i = j;
      offset = 0;
    }
    return { allowed: Math.min(allowed, this.topSpeed), bindDist, bindSpeed };
  }

  update(state, others = [], dt = 1 / 60, signal) {
    const out = blankInput();
    if (!state || this.n < 4 || !Number.isFinite(state.x) || !Number.isFinite(state.z)) return out;
    dt = clamp(Number.isFinite(dt) && dt > 0 ? dt : 1 / 60, 1 / 240, 0.1);
    this.t += dt;
    if (this.recoverCooldown > 0) this.recoverCooldown -= dt;
    if (this.mistakeTimer > 0) this.mistakeTimer -= dt;

    // Velocity: prefer vx/vz, but if they are absent/zero while a scalar
    // speed is reported, use it (assumed forward unless in reverse gear).
    // Treating a car reported at 35 m/s as stationary meant no braking
    // for a slow zone and a minimum-length lookahead.
    let vx = Number.isFinite(state.vx) ? state.vx : 0;
    let vz = Number.isFinite(state.vz) ? state.vz : 0;
    const velObj = state.velocity || state.vel;
    if (Math.hypot(vx, vz) < 0.01 && velObj &&
        Number.isFinite(velObj.x) && Number.isFinite(velObj.z)) {
      vx = velObj.x; vz = velObj.z;
    }
    const heading = Number.isFinite(state.heading)
      ? state.heading
      : (Math.hypot(vx, vz) > 0.5 ? Math.atan2(vx, -vz) : 0);
    const fx = Math.sin(heading), fz = -Math.cos(heading); // forward
    const rx = Math.cos(heading), rz = Math.sin(heading); // right
    let vFwd = vx * fx + vz * fz; // signed speed along nose
    let vAbs = Math.hypot(vx, vz);
    if (vAbs < 0.01) {
      const scalar = Number.isFinite(state.speedKmh) ? Math.abs(state.speedKmh) / 3.6
        : Number.isFinite(state.speedMs) ? Math.abs(state.speedMs)
        : Number.isFinite(state.speed) ? Math.abs(state.speed)
        : 0;
      if (scalar > 0) {
        vAbs = scalar;
        vFwd = state.gear === -1 ? -scalar : scalar;
        vx = fx * vFwd; vz = fz * vFwd;
      }
    }
    const v = Math.max(0, vFwd); // control speed (0 if rolling backwards)

    // --- launch reaction delay ---
    const go = signal === undefined ? true
      : (typeof signal === 'boolean' ? signal : signal.go !== false);
    if (!go) { out.brake = 1; this.prev = { ...out }; return out; }
    if (!this.launched) { this.launched = true; this.launchT = this.t; }
    if (this.t - this.launchT < this.startDelay) {
      out.brake = 1; // hold on the grid
      this.prev = { ...out };
      return out;
    }

    const near = this._nearest(state.x, state.z);
    const headingErr = wrapAngle(near.heading - heading); // + = line heads right of nose
    this.debug.lineDist = near.dist;
    this.debug.lineIndex = near.idx;

    // --- traffic analysis (others in ego frame) ---
    const traffic = [];
    if (Array.isArray(others)) {
      for (const o of others) {
        const s = o && o.state ? o.state : o;
        if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
        const dx = s.x - state.x, dz = s.z - state.z;
        const lon = dx * fx + dz * fz;
        const lat = dx * rx + dz * rz;
        if (lon < -12 || lon > 45 || Math.abs(lat) > 14) continue;
        if (Math.abs(lon) < 0.5 && Math.abs(lat) < 0.5) continue; // that's us
        let oSpeed = (Number.isFinite(s.vx) ? s.vx : 0) * fx + (Number.isFinite(s.vz) ? s.vz : 0) * fz;
        if (Math.abs(oSpeed) < 0.01 && Number.isFinite(s.speedKmh)) {
          oSpeed = Math.abs(s.speedKmh) / 3.6; // assume travelling our way
        } else if (Math.abs(oSpeed) < 0.01 && Number.isFinite(s.speed)) {
          oSpeed = Math.abs(s.speed);
        }
        const oBrake = Number.isFinite(s.brake) ? clamp(s.brake, 0, 1) : 0;
        traffic.push({ lon, lat, speed: oSpeed, brake: oBrake, dist: Math.hypot(dx, dz) });
      }
    }
    const carAhead = traffic
      .filter((c) => c.lon > 0.5 && Math.abs(c.lat) < 2.4)
      .sort((a, b) => a.lon - b.lon)[0] || null;

    // --- recovery state machine ---
    const wrongWay = Math.abs(headingErr) > (70 * Math.PI) / 180;
    if (this.mode === 'normal') {
      const stuck = vAbs < 2.5 && (wrongWay || near.dist > 18);
      const stalled = vAbs < 0.6 && this.t - this.launchT > 3 &&
        !(carAhead && carAhead.lon < 7); // queued on grid isn't stuck
      // Spun round and slow: react fast, before normal throttle drives us
      // off the wrong way and out of the "stuck" speed window.
      const spunSlow = Math.abs(headingErr) > (100 * Math.PI) / 180 && vAbs < 7;
      this.stuckTimer = (stuck || stalled || spunSlow) ? this.stuckTimer + dt : 0;
      if (this.recoverCooldown <= 0 &&
          (this.stuckTimer > (spunSlow ? 0.2 : 0.5) || (near.dist > 26 && vAbs < 8))) {
        this.mode = 'recover';
        this.modeTimer = 0;
        this.stuckTimer = 0;
      }
    }

    let steerTarget = 0;
    let throttleTarget = 0;
    let brakeTarget = 0;

    if (this.mode === 'reverse') {
      this.modeTimer += dt;
      // Swing the nose toward the line heading. While reversing, steering
      // works inverted (yaw sign flips with v), and near 180deg the error
      // sign is unstable — so use the direction latched on entry, full lock.
      steerTarget = this.reverseSteer || -Math.sign(headingErr || 1);
      // Reverse pedals: the auto-gearbox (vehicle.js) swaps the pedals in
      // reverse gear — brake keeps driving backwards, throttle brakes the
      // reverse motion. Asking for throttle once gear=-1 therefore held
      // the car at 0 km/h for the whole reverse episode. Hold brake
      // instead; only a manual box (opts.autoGear === false) wants
      // throttle in reverse.
      out.gearDown = this.modeTimer < 0.25;
      if (this.opts.autoGear === false && state.gear === -1) throttleTarget = 0.45;
      else brakeTarget = 0.8;
      const moved = this.reverseStart
        ? Math.hypot(state.x - this.reverseStart.x, state.z - this.reverseStart.z) : 0;
      if (this.modeTimer > 2.4 || moved > 10 ||
          (Math.abs(headingErr) < (65 * Math.PI) / 180 && this.modeTimer > 0.5)) {
        this.mode = 'recover';
        this.modeTimer = 0;
        out.gearUp = true;
      }
    } else if (this.mode === 'recover') {
      this.modeTimer += dt;
      if (Math.abs(headingErr) > (90 * Math.PI) / 180 && vAbs < 2.5 &&
          this.modeTimer > 0.8) {
        // Facing the wrong way and not moving: back up to swing the nose round.
        this.mode = 'reverse';
        this.modeTimer = 0;
        this.reverseStart = { x: state.x, z: state.z };
        this.reverseSteer = -Math.sign(headingErr || 1) * 0.9;
      } else {
        // Drive gently back to the line, short lookahead, capped speed.
        const tgt = this._pointAt(near.s + clamp(6 + v * 0.5, 6, 16));
        const alpha = wrapAngle(Math.atan2(tgt.x - state.x, -(tgt.z - state.z)) - heading);
        steerTarget = clamp(alpha * 1.5, -1, 1);
        const cap = near.dist > 12 ? 9 : 13;
        // Gentle throttle even at big alpha: the car needs motion to rotate.
        if (v < cap) throttleTarget = Math.abs(alpha) < 1.9 ? 0.42 : 0.28;
        else if (v > cap + 3) brakeTarget = 0.5;
        if ((near.dist < 7 && Math.abs(headingErr) < (40 * Math.PI) / 180 && v > 3) ||
            this.modeTimer > 7) {
          this.mode = 'normal';
          this.recoverCooldown = 2;
        }
      }
    }

    if (this.mode === 'normal') {
      // --- surface / off-track state & upcoming braking zone ---
      const surfaceName = typeof state.surface === 'string' ? state.surface.toLowerCase() : '';
      const offSurface = surfaceName === 'grass' || surfaceName === 'gravel';
      const offLateral = Math.abs(near.lat) > this.trackWidth * 0.6;
      const offTrack = offSurface || offLateral;
      const latRatio = clamp((Math.abs(near.lat) - this.trackWidth * 0.5) / (this.trackWidth * 0.5), 0, 1);
      const offSeverity = offSurface ? Math.max(0.65, latRatio) : latRatio;

      const { allowed: lineAllowed, bindDist, bindSpeed } = this._targetSpeed(near.s, v);
      const brakingZone = bindSpeed < v - 2 && bindDist < 260 && lineAllowed < v + 2.5;
      const approachingBrake = brakingZone || (bindSpeed < v - 4 && bindDist < 120);

      const halfW = this.trackWidth / 2 - 1.6;
      const straightAheadPt = this._pointAt(near.s + 25);
      const straightCurv = Math.abs(wrapAngle(straightAheadPt.heading - near.heading)) / 25;

      const wander = Math.sin(this.t * this.wanderFreq * Math.PI * 2 + this.wanderPhase) *
        this.wanderAmp;
      // Personality offset/wander fade out as lateral error grows: flavour
      // near the line, never a fight against rejoining it. The overtake
      // offset is intent, not personality, so it is not faded.
      const persFade = clamp(1 - (near.dist - 3) / 7, 0, 1);
      const baseLatOffset = (this.lineOffset + wander) * persFade;

      // --- slipstream seeking on low-curvature straights ---
      // At >120 km/h on a straight, tuck into a rival's tow from 4..28 m
      // behind until closing to ~1.8 car lengths (~8.5 m), then release
      // smoothly into the clear-side overtake move.
      const towReleaseDist = 8.5;
      let towTarget = null;
      if (straightCurv < 0.004 && v > 120 / 3.6 && !offTrack && !approachingBrake && this.overtakeSide === 0) {
        towTarget = traffic
          .filter((c) => c.lon >= 4 && c.lon <= 28 && Math.abs(c.lat) < 3.6 &&
            c.speed > v - 18 && Math.abs(near.lat + c.lat) <= halfW)
          .sort((a, b) => a.lon - b.lon)[0] || null;
      }
      const rivalAheadBraking = !!(carAhead && (
        carAhead.brake > 0.15 ||
        (approachingBrake && v - carAhead.speed > 1.2) ||
        v - carAhead.speed > 8
      ));
      const inTow = !!(towTarget &&
        towTarget.lon > towReleaseDist &&
        towTarget.brake <= 0.15 &&
        v - towTarget.speed < 8);
      let wantTow = 0;
      if (inTow) {
        const towFade = clamp((towTarget.lon - towReleaseDist) / 4.0, 0, 1) *
          clamp((28 - towTarget.lon) / 2.0, 0, 1);
        const rivalLineLat = clamp(near.lat + towTarget.lat, -halfW, halfW);
        wantTow = clamp(rivalLineLat - baseLatOffset, -3.2, 3.2) * 0.85 * towFade;
      }
      const towRate = (offTrack ? 4.0 : (Math.abs(wantTow) > Math.abs(this.towOffset) ? 2.4 : 3.0)) * dt;
      this.towOffset += clamp(wantTow - this.towOffset, -towRate, towRate);
      this.debug.slipstream = inTow;
      this.debug.offTrack = offTrack;

      // --- avoidance: pick an overtake side, follow if boxed in ---
      // Aggression lives here, not in clean-air pace: higher aggression
      // triggers earlier, follows closer, commits harder side-by-side.
      const agg = this.aggression;
      let followCap = Infinity;
      let wantOffset = 0;
      let committed = false;
      const rivalSlowing = !!(carAhead && (carAhead.brake > 0.15 || v - carAhead.speed > 1.2));
      if (carAhead) {
        const closing = v - carAhead.speed;
        let safeGap = 4 + v * 0.22 * (1.25 - 0.6 * agg);
        let gapWindow = 8;
        let capSlope = 0.55;
        if (approachingBrake && rivalSlowing) {
          // Cleaner braking-zone spacing behind a slowing rival (e.g. Lap 1 Turn 1).
          safeGap += 3.5 + v * 0.08;
          gapWindow = 12;
          capSlope = 0.65;
        } else if (inTow && !rivalAheadBraking) {
          // Allow closing down to ~8.5 m while drafting before popping out.
          safeGap = Math.min(safeGap, 7.5);
        }
        const triggerDist = 24 + 20 * agg;
        if (!inTow && !offSurface && carAhead.lon < triggerDist &&
            (closing > 1.3 - 0.8 * agg || carAhead.lon < 14)) {
          // Choose the side with room: unblocked and away from the line edge.
          let bestSide = 0, bestScore = -Infinity;
          for (const side of [1, -1]) {
            // Blocked by a car alongside/behind in that lane, or a slower
            // car ahead in it within the commit distance — checking only
            // +-10 m let the AI move into a lane that was already occupied
            // 20 m ahead and arrive alongside it with nowhere to go.
            const blocked = traffic.some((c) =>
              c.lat * side > 1.4 && c.lat * side < 4.6 &&
              ((c.lon > -6 && c.lon < 10) ||
               (c.lon >= 10 && c.lon < 30 && c.speed < v + 1)));
            if (blocked) continue;
            const room = halfW - side * near.lat; // space that way from the line
            const score = room + (side === this.overtakeSide ? 1.5 : 0); // stickiness
            if (score > bestScore) { bestScore = score; bestSide = side; }
          }
          this.overtakeSide = bestSide;
          if (bestSide !== 0) wantOffset = bestSide * (2.7 + 0.5 * agg);
        }
        // Don't rear-end: cap speed as the gap closes — but relax the cap
        // by lateral overlap. Braking to the other car's speed before the
        // lateral move finished stranded the AI alongside/behind forever,
        // oscillating on the carAhead lateral boundary.
        const overlap = clamp(1 - (Math.abs(carAhead.lat) - 0.9) / 1.5, 0, 1);
        if (carAhead.lon < safeGap + gapWindow && overlap > 0.05) {
          const cap = carAhead.speed + (carAhead.lon - safeGap) * capSlope;
          followCap = Math.max(0, cap + (1 - overlap) * 16);
        }
      }
      if (offSurface) {
        this.overtakeSide = 0;
        wantOffset = 0;
      }
      // Commit latch: once a side is chosen, hold the offset until the
      // car is passed, even when it leaves the carAhead filter precisely
      // because the move is working (|lat| > 2.4) or closing drops to ~0
      // alongside. Clearing the side there caused steer-flip oscillation.
      if (!offSurface && this.overtakeSide !== 0 && wantOffset === 0) {
        const stillThere = traffic.some((c) =>
          c.lon > -8 && c.lon < 34 && c.lat * this.overtakeSide < 1.2 &&
          v - c.speed > -2);
        if (stillThere) {
          wantOffset = this.overtakeSide * (2.7 + 0.5 * agg);
        } else if (!carAhead) {
          this.overtakeSide = 0;
        }
      }
      committed = wantOffset !== 0;
      // Ease the lateral offset in/out (no swerving); move out faster
      // than we return to the line.
      const offRate = (Math.abs(wantOffset) > Math.abs(this.avoidOffset) ? 3.4 : 2.0) * dt;
      this.avoidOffset += clamp(wantOffset - this.avoidOffset, -offRate, offRate);

      // Side-by-side: shift away slightly, and don't steer into them (below).
      let sideCar = null;
      for (const c of traffic) {
        if (Math.abs(c.lon) < 5.5 && Math.abs(c.lat) > 1.7 && Math.abs(c.lat) < 4.2) {
          sideCar = c; break;
        }
      }

      // --- steering: pure pursuit + Stanley cross-track blend ---
      // Shorten the lookahead when far off the line: a long lookahead
      // target wraps around the bend and its bearing can flip sign
      // relative to the line (inside-offset car steering away from it).
      let lookahead = clamp(4 + v * 0.34, 6, 30);
      if (near.dist > 6) lookahead = Math.min(lookahead, clamp(7 + v * 0.25, 7, 18));
      const tgt = this._pointAt(near.s + lookahead);
      let latOffset = baseLatOffset + this.avoidOffset + this.towOffset;
      if (sideCar) latOffset -= Math.sign(sideCar.lat) * 0.8;
      const tx = tgt.x + Math.cos(tgt.heading) * latOffset;
      const tz = tgt.z + Math.sin(tgt.heading) * latOffset;
      const dx = tx - state.x, dz = tz - state.z;
      const distTgt = Math.max(2, Math.hypot(dx, dz));
      const alpha = wrapAngle(Math.atan2(dx, -dz) - heading);
      const kappa = (2 * Math.sin(alpha)) / distTgt;
      const ppAngle = Math.atan(this.wheelbase * kappa);
      // Stanley term: desired heading = line heading angled back toward
      // the desired lane by atan2(latErr, L); plus curvature feedforward
      // from the line heading change over the lookahead. latErr > 0 means
      // right of the desired lane, so the correction steers left — the
      // sign is unambiguous however the lookahead bearing behaves.
      const latErr = near.lat - latOffset;
      const ctLen = clamp(9 + v * 0.45, 10, 28);
      const desiredErr = headingErr - Math.atan2(latErr, ctLen);
      const kappaLine = wrapAngle(tgt.heading - near.heading) / lookahead;
      const stanleyAngle = Math.atan(this.wheelbase * kappaLine) + 0.6 * desiredErr;
      const wStanley = clamp(0.35 + Math.abs(latErr) / 20, 0.35, 0.75);
      let steerAngle = (1 - wStanley) * ppAngle + wStanley * stanleyAngle;
      // Smooth cross-track rejoin bias when off-track (grass/gravel or wide off line).
      if (offTrack && Math.abs(headingErr) < 1.2) {
        const rejoinCt = clamp(10 + v * 0.6, 11, 30);
        const rejoinErr = headingErr - Math.atan2(near.lat, rejoinCt);
        const rejoinAngle = clamp(Math.atan(this.wheelbase * kappaLine) + 0.65 * rejoinErr, -0.35, 0.35);
        const wRejoin = 0.55 * offSeverity;
        steerAngle = steerAngle * (1 - wRejoin) + rejoinAngle * wRejoin;
      }
      // Guardrail: far from the desired lane, never steer away from it
      // (sparse-line chords / wrapped lookahead bearings can still flip
      // the blend). Not applied when spun — recovery owns that case.
      if (Math.abs(latErr) > 4 && Math.abs(headingErr) < 1.0 &&
          Math.sign(steerAngle) === Math.sign(latErr)) {
        steerAngle = -Math.sign(latErr) * Math.max(Math.abs(steerAngle), 0.06);
      }
      this.debug.lat = near.lat;
      this.debug.latErr = latErr;
      steerTarget = this._steerForAngle(steerAngle, v);
      // Small filtered reaction noise, less at high skill.
      this.steerNoise += ((this._rng() - 0.5) * 0.5 - this.steerNoise * 2.2) * dt * 6;
      steerTarget += this.steerNoise * 0.05 * (1.15 - this.skill);
      // Cap steer input at speed (needed angles are tiny; stops snap
      // inputs). Cap is in steer units, whose wheel angle already shrinks
      // with speed, so it must stay well above chicane demand (~0.85 at
      // 25 m/s) while still taming fast-corner snap.
      let steerCap = clamp(30 / (v + 6), 0.45, 1);
      if (offSurface) steerCap = Math.min(steerCap, clamp(18 / (v + 8), 0.28, 0.72));
      steerTarget = clamp(steerTarget, -steerCap, steerCap);
      if (sideCar) {
        // Never steer into an adjacent car.
        if (sideCar.lat > 0) steerTarget = Math.min(steerTarget, 0.1);
        else steerTarget = Math.max(steerTarget, -0.1);
      }

      // --- target speed + throttle/brake ---
      let allowed = Math.min(lineAllowed, followCap);
      if (near.dist > 9) allowed = Math.min(allowed, 16); // off line: slow down
      else if (near.dist > 6) allowed = Math.min(allowed, 26);
      if (offSurface) allowed = Math.min(allowed, 22);
      if (sideCar) {
        // Side-by-side: low aggression lifts, high aggression holds;
        // a committed overtake accelerates through to complete the pass
        // instead of hanging alongside at matched speed.
        allowed = Math.min(allowed, v + (committed ? 3 + 4 * agg : -0.5 + 3 * agg));
      }

      // Rare low-skill mistake: brake late entering a braking zone.
      // (Sean's harder-AI gate, 81c66f3, kept over reviewer variant.)
      if (brakingZone && !this.wasBraking && this.skill < 0.8 &&
          this._rng() < (0.8 - this.skill) * 0.3) {
        this.mistakeTimer = 0.35 + this._rng() * 0.4;
      }
      this.wasBraking = brakingZone;
      if (this.mistakeTimer > 0) allowed += 4;

      this.debug.targetSpeed = allowed;
      const err = allowed - v;
      // Desired longitudinal accel. In a braking zone, feed forward the
      // decel the braking curve demands (d(allowed)/dt = -aPlan*v/allowed)
      // so we track the curve instead of lagging above it.
      let aDes;
      if (brakingZone && err < 2) {
        aDes = -this.aPlan * (v / Math.max(allowed, 6)) + err * 1.4;
      } else {
        aDes = err * 1.15;
      }
      aDes = clamp(aDes, -this.brakeFull * 0.92, 7);

      const ff = 0.14 + 0.6 * Math.pow(v / Math.max(this.topSpeed, 20), 2); // drag feedforward
      if (aDes >= -0.35) {
        throttleTarget = clamp(ff + aDes / 5.8, 0, 1);
        if (err > 5) throttleTarget = 1;
        brakeTarget = 0;
      } else {
        brakeTarget = clamp(-aDes / this.brakeFull, 0, 1);
        throttleTarget = 0;
      }
      if (this.mistakeTimer > 0) brakeTarget *= 0.35;
      // Emergency / braking-zone closing protection behind a rival ahead.
      let closeBrakeActive = false;
      if (carAhead) {
        const brakeGap = 4 + v * 0.22 * (1.25 - 0.6 * agg) + (approachingBrake && rivalSlowing ? 3.5 + v * 0.08 : 0);
        const immediateThreat = carAhead.lon < 5 && Math.abs(carAhead.lat) < 1.6 && v - carAhead.speed > 2.5;
        const zoneThreat = approachingBrake && rivalSlowing && Math.abs(carAhead.lat) < 1.9 &&
          carAhead.lon < brakeGap + 2 && v - carAhead.speed > 1.0;
        if (immediateThreat || zoneThreat) {
          brakeTarget = Math.max(brakeTarget, clamp((v - carAhead.speed) * (zoneThreat ? 0.22 : 0.18), 0.4, 1));
          throttleTarget = 0;
          closeBrakeActive = true;
        }
      }
      // Facing the wrong way: never drive off into oncoming traffic while
      // the recovery state machine spins up.
      if (Math.abs(headingErr) > (100 * Math.PI) / 180) {
        throttleTarget = 0;
        if (v > 2) brakeTarget = Math.max(brakeTarget, 0.6);
      }
      // Big steering at low/medium speed (chicane/hairpin): don't light
      // up the tyres — full throttle at full lock saturates the rear
      // axle's friction ellipse and the car rotates off the line.
      if (Math.abs(steerTarget) > 0.55 && v < 38) {
        throttleTarget = Math.min(throttleTarget,
          clamp(1.15 - Math.abs(steerTarget), 0.25, 0.7));
      }
      // Gentle off-track throttle/brake modulation so the car rejoins cleanly
      // without spinning on low-grip grass/gravel or stalling.
      if (offTrack && !closeBrakeActive && Math.abs(headingErr) <= (100 * Math.PI) / 180) {
        const maxThr = offSurface ? (v < 8 ? 0.55 : 0.42) : (v < 10 ? 0.65 : 0.52);
        throttleTarget = Math.min(throttleTarget, maxThr);
        if (v < 7 && Math.abs(headingErr) < 1.1 && brakeTarget < 0.2 && !(carAhead && carAhead.lon < 6)) {
          throttleTarget = Math.max(throttleTarget, 0.32);
        }
        if (offSurface && brakeTarget > 0.55 && !(carAhead && carAhead.lon < 6)) {
          brakeTarget = Math.max(0.55, brakeTarget * 0.75);
        }
      }
    }

    this.debug.mode = this.mode;

    // --- output smoothing (rate limits; slower hands at low skill) ---
    // Steer units are fractions of the speed-sensitive lock; a chicane
    // reversal (+0.9 -> -0.9) must complete in ~0.35 s or the second
    // apex is missed entirely. Vehicle wheel steer rate is not the
    // bottleneck at these speeds, this limiter was.
    const steerRate = (3.4 + 2.4 * this.skill) * dt;
    out.steer = this.prev.steer + clamp(steerTarget - this.prev.steer, -steerRate, steerRate);
    const thrRate = (throttleTarget > this.prev.throttle ? 3.2 : 7) * dt;
    out.throttle = clamp(
      this.prev.throttle + clamp(throttleTarget - this.prev.throttle, -thrRate, thrRate), 0, 1);
    const brkRate = (brakeTarget > this.prev.brake ? 9 : 5) * dt;
    out.brake = clamp(
      this.prev.brake + clamp(brakeTarget - this.prev.brake, -brkRate, brkRate), 0, 1);
    if (out.brake > 0.02 && this.mode === 'normal') out.throttle = 0;

    out.steer = Number.isFinite(out.steer) ? clamp(out.steer, -1, 1) : 0;
    out.throttle = Number.isFinite(out.throttle) ? clamp(out.throttle, 0, 1) : 0;
    out.brake = Number.isFinite(out.brake) ? clamp(out.brake, 0, 1) : 0;

    this.prev = { ...out };
    return out;
  }
}
