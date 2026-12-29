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
//   racingLine = [{ x, z, speed /* m/s target */, heading, progress }, ...]
//                closed loop (heading/progress optional — derived if absent)
//   input  = { throttle, brake, steer /*-1..1*/, clutch, handbrake,
//              gearUp, gearDown, lookBack }
//
// Method: pure-pursuit steering to a speed-scaled lookahead point on the
// racing line; target speed from a braking-curve scan ahead along the line
// (allowed speed = min over points ahead of sqrt(v_i^2 + 2*a_plan*d_i)),
// tracked with a feedforward+P speed controller. Deliberately conservative
// (plan decel well below real brake capability, target speed x0.95) so the
// car laps cleanly even if the line speeds are optimistic.
//
// opts: {
//   carDef,          // cars.js entry (brakePower/topSpeedKmh/tyreGrip used if sane)
//   aggression,      // 0..1, default = skill; later braking / closer following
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
    this.skill = clamp(Number.isFinite(skill) ? skill : 0.8, 0, 1);
    this.opts = opts || {};
    const carDef = this.opts.carDef || {};
    this.aggression = clamp(
      Number.isFinite(this.opts.aggression) ? this.opts.aggression : this.skill, 0, 1);

    // --- vehicle-ish parameters (defensive about carDef units) ---
    this.wheelbase = this.opts.wheelbase || carDef.wheelbaseM || carDef.wheelbase || 2.7;
    this.maxSteerRad = this.opts.maxSteerRad || carDef.maxSteerRad || 0.52;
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
      else if (bp > 0 && bp <= 2) brakeFull = 8 + 7 * bp;
    }
    this.brakeFull = brakeFull;
    const plan = Number.isFinite(this.opts.brakeDecel)
      ? this.opts.brakeDecel
      : clamp(brakeFull * 0.52, 5.2, 8.5);
    // Lower skill / lower aggression brakes earlier; aggression brakes later.
    this.aPlan = plan * (0.86 + 0.14 * this.skill) * (0.92 + 0.16 * this.aggression);

    // Target-speed scaling: skill 0.82..1.0, times a 0.95 safety factor.
    this.speedScale = (0.82 + 0.18 * this.skill) * 0.95 *
      (Number.isFinite(this.opts.speedFactor) ? this.opts.speedFactor : 1) *
      (0.99 + 0.02 * this.aggression);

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
    this.lineOffset = Number.isFinite(this.opts.lineOffset)
      ? this.opts.lineOffset
      : (rng() * 2 - 1) * (0.5 + 1.3 * (1 - this.skill)); // metres, +-~1.8 max
    this.wanderPhase = rng() * Math.PI * 2;
    this.wanderFreq = 0.04 + rng() * 0.07; // Hz, slow drift across the line
    this.wanderAmp = 0.55 * (1.05 - this.skill);
    this.noisePhase = rng() * Math.PI * 2;
    this._startDelayBase = Number.isFinite(this.opts.startDelay)
      ? Math.max(0, this.opts.startDelay)
      : clamp((0.1 + rng() * 0.3) * (1.15 - 0.5 * this.skill), 0.1, 0.4);

    this.reset();
  }

  _buildLine(raw, carDef) {
    const pts = raw.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
    this.n = pts.length;
    this.xs = new Float64Array(this.n);
    this.zs = new Float64Array(this.n);
    this.speeds = new Float64Array(this.n); // m/s target at each point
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

  reset() {
    this.t = 0;
    this.startDelay = this._startDelayBase;
    this.launched = false; // becomes true once the go signal is seen
    this.lastIdx = 0;
    this.hasIdx = false;
    this.prev = blankInput();
    this.avoidOffset = 0; // extra lateral offset for overtaking, metres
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
    this.debug = { targetSpeed: 0, lineDist: 0, lineIndex: 0, mode: 'normal' };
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
        if (!best || d2 < best.d2) {
          const h = this.headings[i];
          // right vector = (cos h, sin h)
          best = {
            idx: i, d2, x: px, z: pz, heading: h,
            s: this.cum[i] + f * this.segLen[i],
            lat: dx * Math.cos(h) + dz * Math.sin(h),
          };
        }
      }
    };
    if (this.hasIdx && n > 90) {
      scan(this.lastIdx - 12, this.lastIdx + 70);
      if (!best || best.d2 > 30 * 30) { best = null; scan(0, n - 1); }
    } else {
      scan(0, n - 1);
    }
    this.lastIdx = best.idx;
    this.hasIdx = true;
    best.dist = Math.sqrt(best.d2);
    return best;
  }

  // Interpolated line point at arc position s (wraps). Returns {x,z,heading,speed,idx}
  _pointAt(s) {
    const n = this.n;
    let ss = s % this.totalLength;
    if (ss < 0) ss += this.totalLength;
    // Walk forward from lastIdx — lookahead targets are always just ahead.
    let i = this.lastIdx;
    let guard = 0;
    while (guard++ < n + 2) {
      const j = (i + 1) % n;
      const segStart = this.cum[i];
      const segEnd = segStart + this.segLen[i];
      const inSeg = segEnd <= this.totalLength
        ? (ss >= segStart && ss <= segEnd)
        : (ss >= segStart || ss <= segEnd - this.totalLength);
      if (inSeg) {
        const f = this.segLen[i] > 0
          ? clamp((ss - segStart + this.totalLength) % this.totalLength / this.segLen[i], 0, 1)
          : 0;
        return {
          x: this.xs[i] + (this.xs[j] - this.xs[i]) * f,
          z: this.zs[i] + (this.zs[j] - this.zs[i]) * f,
          heading: this.headings[i],
          speed: this.speeds[i] + (this.speeds[j] - this.speeds[i]) * f,
          idx: i,
        };
      }
      i = j;
    }
    return { x: this.xs[0], z: this.zs[0], heading: this.headings[0], speed: this.speeds[0], idx: 0 };
  }

  // Braking-curve scan: highest speed we may carry now and still slow to
  // every upcoming line speed at aPlan. Also reports the binding point so
  // the speed controller can feed forward the required decel.
  _targetSpeed(sPos, v) {
    const n = this.n;
    const a = this.aPlan;
    const scanDist = clamp((v * v) / (2 * a) + 70, 90, 430);
    let allowed = Infinity;
    let bindDist = 0;
    let bindSpeed = Infinity;
    let d = 0;
    let i = this.lastIdx;
    // Include the current point (d=0) then walk ahead.
    for (let steps = 0; steps <= n; steps++) {
      const vi = this.speeds[i] * this.speedScale;
      const allowI = Math.sqrt(vi * vi + 2 * a * Math.max(0, d - 2));
      if (allowI < allowed) { allowed = allowI; bindDist = d; bindSpeed = vi; }
      if (d > scanDist) break;
      d += this.segLen[i];
      i = (i + 1) % n;
    }
    return { allowed: Math.min(allowed, this.topSpeed), bindDist, bindSpeed };
  }

  update(state, others = [], dt = 1 / 60, signal) {
    const out = blankInput();
    if (!state || this.n < 4) return out;
    dt = clamp(Number.isFinite(dt) && dt > 0 ? dt : 1 / 60, 1 / 240, 0.1);
    this.t += dt;
    if (this.recoverCooldown > 0) this.recoverCooldown -= dt;
    if (this.mistakeTimer > 0) this.mistakeTimer -= dt;

    const heading = state.heading || 0;
    const fx = Math.sin(heading), fz = -Math.cos(heading); // forward
    const rx = Math.cos(heading), rz = Math.sin(heading); // right
    const vx = state.vx || 0, vz = state.vz || 0;
    const vFwd = vx * fx + vz * fz; // signed speed along nose
    const vAbs = Math.hypot(vx, vz) ||
      (Number.isFinite(state.speedKmh) ? Math.abs(state.speedKmh) / 3.6 : 0);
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
        const oSpeed = (s.vx || 0) * fx + (s.vz || 0) * fz;
        traffic.push({ lon, lat, speed: oSpeed, dist: Math.hypot(dx, dz) });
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
      // Adaptive reverse: ask for reverse gear and use throttle if we get
      // it; otherwise hold brake, which auto-gearboxes treat as reverse.
      out.gearDown = this.modeTimer < 0.25;
      if (state.gear === -1) throttleTarget = 0.45;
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
      // --- avoidance: pick an overtake side, follow if boxed in ---
      let followCap = Infinity;
      let wantOffset = 0;
      if (carAhead) {
        const closing = v - carAhead.speed;
        const safeGap = 4.5 + v * 0.2 * (1.15 - 0.4 * this.aggression);
        if (carAhead.lon < 30 && (closing > 0.8 || carAhead.lon < 16)) {
          // Choose the side with room: unblocked and away from the line edge.
          const halfW = this.trackWidth / 2 - 1.6;
          let bestSide = 0, bestScore = -Infinity;
          for (const side of [1, -1]) {
            const blocked = traffic.some((c) =>
              Math.abs(c.lon) < 8 && c.lat * side > 1.4 && c.lat * side < 4.6);
            if (blocked) continue;
            const room = halfW - side * near.lat; // space that way from the line
            const score = room + (side === this.overtakeSide ? 1.5 : 0); // stickiness
            if (score > bestScore) { bestScore = score; bestSide = side; }
          }
          this.overtakeSide = bestSide;
          if (bestSide !== 0) wantOffset = bestSide * 2.9;
        }
        // Don't rear-end: cap speed as the gap closes, whatever the plan.
        if (carAhead.lon < safeGap + 6) {
          followCap = Math.max(0, carAhead.speed + (carAhead.lon - safeGap) * 0.55);
        }
      } else {
        this.overtakeSide = 0;
      }
      // Ease the lateral offset in/out (no swerving).
      const offRate = 2.6 * dt;
      this.avoidOffset += clamp(wantOffset - this.avoidOffset, -offRate, offRate);

      // Side-by-side: shift away slightly, and don't steer into them (below).
      let sideCar = null;
      for (const c of traffic) {
        if (Math.abs(c.lon) < 5.5 && Math.abs(c.lat) > 1.7 && Math.abs(c.lat) < 4.2) {
          sideCar = c; break;
        }
      }

      // --- steering: pure pursuit ---
      const lookahead = clamp(5 + v * 0.42, 7, 34);
      const tgt = this._pointAt(near.s + lookahead);
      const wander = Math.sin(this.t * this.wanderFreq * Math.PI * 2 + this.wanderPhase) *
        this.wanderAmp;
      let latOffset = this.lineOffset + wander + this.avoidOffset;
      if (sideCar) latOffset -= Math.sign(sideCar.lat) * 0.8;
      // Far off line (grass excursion): aim back at the line itself.
      if (near.dist > 10) latOffset *= clamp(1 - (near.dist - 10) / 18, 0, 1);
      const tx = tgt.x + Math.cos(tgt.heading) * latOffset;
      const tz = tgt.z + Math.sin(tgt.heading) * latOffset;
      const dx = tx - state.x, dz = tz - state.z;
      const distTgt = Math.max(2, Math.hypot(dx, dz));
      const alpha = wrapAngle(Math.atan2(dx, -dz) - heading);
      const kappa = (2 * Math.sin(alpha)) / distTgt;
      const steerAngle = Math.atan(this.wheelbase * kappa);
      steerTarget = (steerAngle / this.maxSteerRad) * 1.2; // gain: speed-sensitive racks
      // Small filtered reaction noise, less at high skill.
      this.steerNoise += ((this._rng() - 0.5) * 0.5 - this.steerNoise * 2.2) * dt * 6;
      steerTarget += this.steerNoise * 0.05 * (1.15 - this.skill);
      // Cap steer input at speed (needed angles are tiny; stops snap inputs).
      const steerCap = clamp(22 / (v + 8), 0.3, 1);
      steerTarget = clamp(steerTarget, -steerCap, steerCap);
      if (sideCar) {
        // Never steer into an adjacent car.
        if (sideCar.lat > 0) steerTarget = Math.min(steerTarget, 0.1);
        else steerTarget = Math.max(steerTarget, -0.1);
      }

      // --- target speed + throttle/brake ---
      const { allowed: lineAllowed, bindDist, bindSpeed } = this._targetSpeed(near.s, v);
      let allowed = Math.min(lineAllowed, followCap);
      if (near.dist > 9) allowed = Math.min(allowed, 16); // off line: slow down
      else if (near.dist > 6) allowed = Math.min(allowed, 26);
      if (sideCar) allowed = Math.min(allowed, v + 2); // don't squeeze past blindly

      const brakingZone = bindSpeed < v - 2 && bindDist < 260 && lineAllowed < v + 2.5;
      // Rare low-skill mistake: brake late entering a braking zone.
      if (brakingZone && !this.wasBraking && this.skill < 0.65 &&
          this._rng() < (0.65 - this.skill) * 0.3) {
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
        aDes = err * 0.85;
      }
      aDes = clamp(aDes, -this.brakeFull * 0.92, 7);

      const ff = 0.1 + 0.55 * Math.pow(v / Math.max(this.topSpeed, 20), 2); // drag feedforward
      if (aDes >= -0.35) {
        throttleTarget = clamp(ff + aDes / 6.5, 0, 1);
        if (err > 5) throttleTarget = 1;
        brakeTarget = 0;
      } else {
        brakeTarget = clamp(-aDes / this.brakeFull, 0, 1);
        throttleTarget = 0;
      }
      if (this.mistakeTimer > 0) brakeTarget *= 0.35;
      // Emergency: closing fast on a car directly ahead.
      if (carAhead && carAhead.lon < 5 && v - carAhead.speed > 2.5) {
        brakeTarget = Math.max(brakeTarget, clamp((v - carAhead.speed) * 0.18, 0.4, 1));
        throttleTarget = 0;
      }
      // Facing the wrong way: never drive off into oncoming traffic while
      // the recovery state machine spins up.
      if (Math.abs(headingErr) > (100 * Math.PI) / 180) {
        throttleTarget = 0;
        if (v > 2) brakeTarget = Math.max(brakeTarget, 0.6);
      }
      // Big steering at low speed (hairpin): don't light up the tyres.
      if (Math.abs(steerTarget) > 0.75 && v < 16) throttleTarget = Math.min(throttleTarget, 0.55);
    }

    this.debug.mode = this.mode;

    // --- output smoothing (rate limits; slower hands at low skill) ---
    const steerRate = (1.9 + 1.7 * this.skill) * dt;
    out.steer = this.prev.steer + clamp(steerTarget - this.prev.steer, -steerRate, steerRate);
    const thrRate = (throttleTarget > this.prev.throttle ? 3.2 : 7) * dt;
    out.throttle = clamp(
      this.prev.throttle + clamp(throttleTarget - this.prev.throttle, -thrRate, thrRate), 0, 1);
    const brkRate = (brakeTarget > this.prev.brake ? 9 : 5) * dt;
    out.brake = clamp(
      this.prev.brake + clamp(brakeTarget - this.prev.brake, -brkRate, brkRate), 0, 1);
    if (out.brake > 0.02 && this.mode === 'normal') out.throttle = 0;

    this.prev = { ...out };
    return out;
  }
}
