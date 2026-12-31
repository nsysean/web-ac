/**
 * collision.js — barrier + car-car collision resolution for WEB-AC.
 *
 * Pure module: no three.js, no DOM, Node-testable.
 *
 * Conventions (CONTRACT.md + shared heading convention):
 *   - Vehicle state is a plain object {x, z, heading, vx, vz, ...} in
 *     metres / radians / m/s. Heading 0 faces -Z, forward = (sin h, -cos h),
 *     right = (cos h, sin h), heading increases turning right.
 *   - track.sampleSurface(x, z) -> {surface, grip, progress, lateral} where
 *     lateral is signed metres from the track centreline (+ = right side).
 *   - Barriers sit at |lateral| > barrierLateral, where barrierLateral is
 *     track.barrierLateral if present, else track.width/2 + runoff
 *     (width falls back to 12 m, runoff to 6 m).
 *   - Damage amounts are on a 0..1 scale (a hard 20 m/s barrier hit is
 *     ~0.35). resolveCollisions() reports them via vehicle.addDamage(amt)
 *     when available; otherwise they are accumulated into state.damage
 *     (a state.damage already > 1 is treated as a 0..100 percent scale).
 *
 * Usage (once per physics step, after vehicles have moved):
 *   const events = resolveCollisions(vehicles, track, dt);
 *   // events: [{type:'barrier', index, impactSpeed, damage, side, lateral},
 *   //          {type:'car', index, other, impactSpeed, damage,
 *   //           damageSelf, damageOther}]
 *   // impactSpeed is m/s (outward normal speed for barriers, closing
 *   // speed for car-car); 0 means a positional-only correction (scraping /
 *   // separating overlap) — audio/HUD should threshold on it.
 *
 * Anti-tunnelling: resolveCollisions substeps internally so no vehicle
 * moves more than ~0.4 m per substep. At 300 km/h (83.3 m/s) with
 * dt = 1/60 that is 4 substeps: the step is rewound by v*dt and replayed
 * in slices, resolving at each slice, so neither a barrier nor another
 * car can be jumped through. With no collision the replay lands exactly
 * where the vehicle already was.
 *
 * Vehicle sync (critical): Vehicle integrates from private internals
 * (_x/_z/_heading/_u/_s/_yawRate) and overwrites state every step, so
 * mutating state alone is undone next step — the car stays pinned to the
 * barrier, re-triggering impact+damage every tick. resolveCollisions
 * therefore writes the resolved pose/velocity back into those internals
 * (feature-detected) after resolution.
 *
 * Geometry: cars are oriented capsules (segment along heading, radius =
 * half width) for car-car, and an oriented box extent against barriers,
 * so side-by-side cars can run door-to-door and noses don't sink into
 * the car ahead / the armco. Pit lane: on the right within the pit-wall
 * span (ds -150..+120 m from start, tapering over the 6 m armco gap at
 * each end) the effective barrier is the pit wall at halfWidth+9.2
 * instead of barrierLateral (halfWidth+13), so the wall is solid but
 * pit entry/exit through the gap stays open.
 *
 * Everything is NaN-safe: non-finite state fields are zeroed, a throwing /
 * non-finite sampleSurface simply yields no barrier event, and bad masses,
 * radii or dt fall back to sane defaults instead of propagating NaN.
 */

/** Barrier restitution: outward normal velocity is reflected at this ratio. */
export const BARRIER_RESTITUTION = 0.25;
/** Car-car restitution (elastic-ish; lower for very hard hits, see below). */
export const CAR_RESTITUTION = 0.35;
/** Legacy default collider radius export; geometry now uses dimsOf(). */
export const DEFAULT_CAR_RADIUS = 2.1;

const DEFAULT_MASS_KG = 1200;
const MAX_SUBSTEPS = 48;
const SUBSTEP_TRAVEL_M = 0.4; // max metres travelled per internal substep
const PUSH_EPSILON_M = 0.02;   // extra inward push so we don't re-trigger

// ---------------------------------------------------------------- helpers

function finite(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Zero any non-finite kinematic fields in place; returns the state. */
function sanitizeState(state) {
  if (!state || typeof state !== 'object') return null;
  state.x = finite(state.x);
  state.z = finite(state.z);
  state.vx = finite(state.vx);
  state.vz = finite(state.vz);
  if ('heading' in state) state.heading = finite(state.heading);
  return state;
}

/** Keep a present speedKmh field consistent after a velocity change. */
function syncSpeed(state) {
  const ground = Math.hypot(state.vx, state.vz);
  if ('speedKmh' in state) state.speedKmh = ground * 3.6;
  if ('velocityMs' in state) state.velocityMs = ground;
  if ('speedMs' in state || 'lateralMs' in state) {
    const h = finite(state.heading);
    if ('speedMs' in state) {
      state.speedMs = state.vx * Math.sin(h) - state.vz * Math.cos(h);
    }
    if ('lateralMs' in state) {
      state.lateralMs = state.vx * Math.cos(h) + state.vz * Math.sin(h);
    }
  }
}

/**
 * Write a resolved state back into a Vehicle's private integrators.
 * Without this the next vehicle.step() overwrites state from the
 * pre-collision internals and the collision never happened.
 */
function syncVehicle(vehicle, state) {
  if (!vehicle || vehicle === state || vehicle.state !== state) return;
  if (!('_x' in vehicle) || !('_u' in vehicle)) return;
  const h = finite(state.heading);
  vehicle._x = state.x;
  vehicle._z = state.z;
  if ('_heading' in vehicle) {
    vehicle._heading = Math.atan2(Math.sin(h), Math.cos(h));
  }
  // Decompose world velocity into body axes (u forward, s right),
  // clamped to the same ranges Vehicle itself enforces.
  vehicle._u = clamp(state.vx * Math.sin(h) - state.vz * Math.cos(h), -20, 115);
  if ('_s' in vehicle) {
    vehicle._s = clamp(state.vx * Math.cos(h) + state.vz * Math.sin(h), -45, 45);
  }
  if ('_yawRate' in vehicle && Number.isFinite(state.yawRate)) {
    vehicle._yawRate = clamp(state.yawRate, -3.5, 3.5);
  }
}

/**
 * Accumulate damage (0..1 scale) into state.damage. If the existing value
 * is > 1 the state is assumed to use a 0..100 percent scale.
 */
function applyDamageToState(state, amount) {
  if (!(amount > 0)) return;
  const cur = state.damage;
  if (Number.isFinite(cur) && cur > 1) {
    state.damage = Math.min(100, cur + amount * 100);
  } else {
    state.damage = Math.min(1, finite(cur) + amount);
  }
}

/** Damage (0..1) for a normal impact speed in m/s; soft touches are free. */
function damageForImpact(impactSpeed, threshold) {
  if (!(impactSpeed > threshold)) return 0;
  const over = impactSpeed - threshold;
  return Math.min(0.4, over * 0.014 + impactSpeed * impactSpeed * 0.00035);
}

function massOf(vehicle, state) {
  const def = (vehicle && (vehicle.carDef || vehicle.def)) ||
    (state && state.carDef) || null;
  const m = finite(
    def && def.massKg,
    finite(vehicle && vehicle.massKg, finite(state && state.massKg, DEFAULT_MASS_KG)),
  );
  return clamp(m > 0 ? m : DEFAULT_MASS_KG, 250, 6000);
}

/**
 * Oriented car dimensions: half length / half width from the car def
 * (lengthM/widthM as shipped in data/cars.js), the state, or per-class
 * defaults. Capsule segment half-length = halfLen - halfWid.
 */
const CLASS_DIMS = {
  formula: [5.0, 1.8], gt3: [4.6, 2.0], classic: [4.4, 1.8],
  drift: [4.5, 1.9], road: [4.5, 1.85],
};
function dimsOf(vehicle, state) {
  const def = (vehicle && (vehicle.carDef || vehicle.def)) ||
    (state && state.carDef) || null;
  const cls = CLASS_DIMS[def && def.class] || CLASS_DIMS.road;
  const length = finite(
    def && (def.lengthM ?? def.length ?? (def.dimensions && def.dimensions.length)),
    finite(state && (state.lengthM ?? state.length), cls[0]));
  let width = finite(
    def && (def.widthM ?? def.width ?? (def.dimensions && def.dimensions.width)),
    finite(state && (state.widthM ?? state.width), NaN));
  if (!(width > 0)) {
    const explicit = finite(vehicle && vehicle.radius,
      finite(state && state.radius, finite(def && def.radius, NaN)));
    width = Number.isFinite(explicit) && explicit > 0
      ? clamp(explicit, 0.7, 1.2) * 2 : cls[1];
  }
  const halfLen = clamp(length / 2, 1.8, 2.75);
  const halfWid = clamp(width / 2, 0.7, 1.15);
  return { halfLen, halfWid, halfSeg: Math.max(0, halfLen - halfWid) };
}

// ---------------------------------------------------------------- barriers

/**
 * Lateral distance (m from centreline) at which the barrier sits.
 * @param {object} track buildTrack() result (or anything track-shaped)
 * @returns {number}
 */
export function barrierLimit(track) {
  if (track && Number.isFinite(track.barrierLateral) && track.barrierLateral > 0) {
    return track.barrierLateral;
  }
  const width = track && Number.isFinite(track.width) && track.width > 0
    ? track.width : 12;
  const runoff = track && Number.isFinite(track.runoff) && track.runoff >= 0
    ? track.runoff : 6;
  return width / 2 + runoff;
}

/**
 * Effective centreline-lateral barrier for a sample, before subtracting
 * the car's own extent. In the pit zone (right side, ds -150..+120 m
 * from the start line — matching track.js geometry, where the armco
 * has a gap and the pit wall sits at halfWidth+9.2) the pit wall is
 * the barrier; it tapers back to barrierLateral over the 6 m gap
 * extensions so entry/exit don't hit a step change. Needs track.lengthM
 * + sample.progress (both supplied by the real track); fake tracks
 * without them simply get the plain barrier.
 */
export function effectiveBarrierLimit(track, sample0) {
  const base = barrierLimit(track);
  if (!track || !sample0 || !(sample0.lateral > 0)) return base;
  const lengthM = track.lengthM;
  if (!Number.isFinite(lengthM) || lengthM < 500 ||
      !Number.isFinite(sample0.progress)) return base;
  const halfWidth = Number.isFinite(track.width) && track.width > 0
    ? track.width / 2 : base - 13;
  const pitWall = halfWidth + 9.2;
  if (!(pitWall > 0) || pitWall >= base) return base;
  const prog = ((sample0.progress % 1) + 1) % 1;
  const ds = ((prog + 0.5) % 1 - 0.5) * lengthM; // signed m from start
  if (ds >= -150 && ds <= 120) return pitWall;
  if (ds > -156 && ds < -150) return base + (pitWall - base) * ((ds + 156) / 6);
  if (ds > 120 && ds < 126) return pitWall + (base - pitWall) * ((ds - 120) / 6);
  return base;
}

/** sampleSurface that never throws and rejects non-finite laterals. */
function sample(track, x, z) {
  if (!track || typeof track.sampleSurface !== 'function') return null;
  let s;
  try {
    s = track.sampleSurface(x, z);
  } catch {
    return null;
  }
  if (!s || !Number.isFinite(s.lateral)) return null;
  return s;
}

/**
 * Unit gradient of the signed lateral field at (x, z) — i.e. the direction
 * in which lateral increases (pointing at the right-hand barrier).
 * Primary method: central differences of sampleSurface lateral. Fallbacks,
 * in order: track.pointAt(progress) centreline point (push toward centre),
 * a normal supplied on the sample, and the car's own right vector.
 * Returns null only if every route fails (caller then skips resolution).
 */
function lateralGradient(track, state, sample0) {
  const { x, z } = state;
  // Real track samples carry the centreline heading; lateral increases
  // along its right vector (cos h, sin h). Probe-validated, exact and
  // one sample instead of five.
  if (Number.isFinite(sample0.heading)) {
    const nx = Math.cos(sample0.heading);
    const nz = Math.sin(sample0.heading);
    const sign = Math.sign(sample0.lateral) || 1;
    const probe = sample(track, x + sign * nx, z + sign * nz);
    if (!probe || Math.sign(probe.lateral) !== sign ||
        Math.abs(probe.lateral) >= Math.abs(sample0.lateral) - 0.5) {
      return { x: nx, z: nz };
    }
  }
  const eps = 0.75;
  const sxp = sample(track, x + eps, z);
  const sxm = sample(track, x - eps, z);
  const szp = sample(track, x, z + eps);
  const szm = sample(track, x, z - eps);
  if (sxp && sxm && szp && szm) {
    const gx = (sxp.lateral - sxm.lateral) / (2 * eps);
    const gz = (szp.lateral - szm.lateral) / (2 * eps);
    const mag = Math.hypot(gx, gz);
    // Signed-distance fields have |grad| ~ 1; wild values mean the offset
    // samples landed on a different leg of the circuit (hairpin) — reject.
    if (mag > 0.25 && mag < 3) {
      const nx = gx / mag;
      const nz = gz / mag;
      // Sanity probe: stepping outward should not shrink |lateral| a lot.
      const sign = Math.sign(sample0.lateral) || 1;
      const probe = sample(track, x + sign * nx, z + sign * nz);
      if (!probe || Math.sign(probe.lateral) !== sign ||
          Math.abs(probe.lateral) >= Math.abs(sample0.lateral) - 0.5) {
        return { x: nx, z: nz };
      }
    }
  }

  // Fallback: centreline point at this progress; gradient points from the
  // centre toward the car on the side the car is on.
  const pointAt = track && (track.pointAt || track.pointAtProgress ||
    track.centreAt || track.centerAt);
  if (typeof pointAt === 'function' && Number.isFinite(sample0.progress)) {
    let p = null;
    try {
      p = pointAt.call(track, sample0.progress);
    } catch {
      p = null;
    }
    if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
      const dx = x - p.x;
      const dz = z - p.z;
      const dist = Math.hypot(dx, dz);
      const sign = Math.sign(sample0.lateral) || 1;
      if (dist > 0.5) return { x: sign * dx / dist, z: sign * dz / dist };
      if (Number.isFinite(p.heading)) {
        // On the centreline but lateral disagrees: use track right vector.
        return { x: Math.cos(p.heading), z: Math.sin(p.heading) };
      }
    }
  }

  // Fallback: a normal riding on the sample itself.
  const n = sample0.normal || sample0.lateralDir;
  const nx = finite(n && n.x, finite(sample0.nx, NaN));
  const nz = finite(n && n.z, finite(sample0.nz, NaN));
  const nmag = Math.hypot(nx, nz);
  if (Number.isFinite(nmag) && nmag > 1e-6) return { x: nx / nmag, z: nz / nmag };

  // Last resort: the car's right vector (lateral + is to the right).
  const h = finite(state.heading);
  return { x: Math.cos(h), z: Math.sin(h) };
}

/**
 * Core barrier resolution for one state. Mutates position/velocity/heading.
 * dt scales the grinding scrape so contact friction is frame-rate
 * independent (a fixed per-call tangential retain at 120 Hz physics
 * decays speed ~0.92^120/s and the car sticks to the wall).
 * @returns {object|null} event, or null if inside the barriers
 */
function barrierCore(state, track, index, applyDamage, dt = 1 / 60, dims = null) {
  if (!sanitizeState(state)) return null;
  const d = dims || dimsOf(null, state);
  const stepDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 1 / 60;
  let s = sample(track, state.x, state.z);
  if (!s) return null;
  // Cheap reject: even nose-on the body can't reach the barrier.
  if (Math.abs(s.lateral) <= effectiveBarrierLimit(track, s) - d.halfLen) {
    return null;
  }

  const firstLateral = s.lateral;
  const firstSign = Math.sign(firstLateral) || 1;
  let outward = null; // unit vector pointing out of the track on our side

  // Push back inside; re-sample and repeat (curved barriers mean one push
  // along the gradient may not fully clear the penetration). The limit
  // is on the car BODY: centre limit = barrier - oriented extent along
  // the outward normal (half width parallel, half length nose-on).
  for (let iter = 0; iter < 3; iter++) {
    const grad = lateralGradient(track, state, s);
    if (!grad) return null;
    const sign = Math.sign(s.lateral) || 1;
    const ox = sign * grad.x;
    const oz = sign * grad.z;
    const h = finite(state.heading);
    const extent = Math.abs(Math.sin(h) * ox - Math.cos(h) * oz) * d.halfLen +
      Math.abs(Math.cos(h) * ox + Math.sin(h) * oz) * d.halfWid;
    const pen = Math.abs(s.lateral) -
      (effectiveBarrierLimit(track, s) - extent);
    if (pen <= 0) break;
    if (!outward) outward = { x: ox, z: oz };
    state.x -= ox * (pen + PUSH_EPSILON_M);
    state.z -= oz * (pen + PUSH_EPSILON_M);
    const next = sample(track, state.x, state.z);
    if (!next) break;
    s = next;
  }
  if (!outward) return null;

  // Velocity: reflect the outward normal component with restitution.
  const vOut = state.vx * outward.x + state.vz * outward.z;
  const impactSpeed = Math.max(0, vOut);
  if (vOut > 0) {
    state.vx -= (1 + BARRIER_RESTITUTION) * vOut * outward.x;
    state.vz -= (1 + BARRIER_RESTITUTION) * vOut * outward.z;
  }
  // Tangential friction: Coulomb-style loss proportional to the normal
  // impulse (mu ~0.16) plus a small dt-scaled scrape while in contact.
  // A light grind therefore keeps most of its speed and never sticks;
  // a hard hit still scrubs meaningfully, once.
  const vNormal = state.vx * outward.x + state.vz * outward.z;
  const tangX = state.vx - vNormal * outward.x;
  const tangZ = state.vz - vNormal * outward.z;
  const vt = Math.hypot(tangX, tangZ);
  if (vt > 1e-6) {
    const dv = Math.min(vt,
      0.16 * (1 + BARRIER_RESTITUTION) * impactSpeed + 0.8 * stepDt);
    const scale = (vt - dv) / vt;
    state.vx = vNormal * outward.x + tangX * scale;
    state.vz = vNormal * outward.z + tangZ * scale;
  }

  // Small yaw disturbance on a real hit only: clipping the right barrier
  // yaws the nose left (heading decreases), and vice versa. Light
  // grinding (impact <= 2.5 m/s) must not spin the car.
  if (impactSpeed > 2.5) {
    const delta = -firstSign * Math.min(0.04, 0.0025 * impactSpeed);
    state.heading = finite(state.heading) + delta;
    if (Number.isFinite(state.yawRate)) {
      state.yawRate = clamp(state.yawRate + delta * 2.5, -3.5, 3.5);
    }
  }

  const damage = damageForImpact(impactSpeed, 2);
  if (applyDamage) applyDamageToState(state, damage);
  syncSpeed(state);
  return {
    type: 'barrier',
    index,
    impactSpeed,
    damage,
    side: firstSign,
    lateral: firstLateral,
  };
}

/**
 * Resolve one state against the track barriers.
 * @param {object} state vehicle state (mutated in place); a Vehicle
 *   object is also accepted and synced back into its integrators.
 * @param {object} track buildTrack() result
 * @param {number} [dt] step seconds for scrape friction (default 1/60)
 * @returns {object|null} {type:'barrier', index:0, impactSpeed, damage,
 *   side, lateral} or null when inside the barriers / unsamplable.
 *   Damage is accumulated into state.damage (see header for scale),
 *   or delivered via vehicle.addDamage when a Vehicle is passed.
 */
export function barrierCollision(state, track, dt) {
  const vehicle = state && state.state && typeof state.state === 'object'
    ? state : null;
  const st = vehicle ? vehicle.state : state;
  const hasAdd = vehicle && typeof vehicle.addDamage === 'function';
  const ev = barrierCore(st, track, 0, !hasAdd, dt, dimsOf(vehicle, st));
  if (ev && hasAdd && ev.damage > 0) {
    try { vehicle.addDamage(ev.damage); } catch { /* keep physics alive */ }
  }
  if (vehicle) syncVehicle(vehicle, st);
  return ev;
}

// ---------------------------------------------------------------- car-car

/** Closest points between segments p1-q1 and p2-q2 (2D). */
function segmentClosest(p1, q1, p2, q2) {
  const d1x = q1.x - p1.x, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, rz = p1.z - p2.z;
  const a = d1x * d1x + d1z * d1z;
  const e = d2x * d2x + d2z * d2z;
  const f = d2x * rx + d2z * rz;
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) { s = 0; t = 0; }
  else if (a <= 1e-12) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = d1x * rx + d1z * rz;
    if (e <= 1e-12) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = d1x * d2x + d1z * d2z;
      const denom = a * e - b * b;
      s = denom > 1e-12 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  return {
    pa: { x: p1.x + d1x * s, z: p1.z + d1z * s },
    pb: { x: p2.x + d2x * t, z: p2.z + d2z * t },
  };
}

function capsuleEnds(state, dims) {
  const h = finite(state.heading);
  const fx = Math.sin(h), fz = -Math.cos(h);
  return [
    { x: state.x - fx * dims.halfSeg, z: state.z - fz * dims.halfSeg },
    { x: state.x + fx * dims.halfSeg, z: state.z + fz * dims.halfSeg },
  ];
}

/**
 * Core pair resolution for oriented capsules: positional separation
 * (inverse-mass weighted) plus a normal impulse with restitution and
 * a little tangential friction. Momentum is conserved by both
 * impulses. Mutates both states. A circle collider (r ~2.1 m) both
 * forbade door-to-door racing (centres forced 4.2 m apart) and let
 * noses sink ~0.4 m into the car ahead; the capsule fixes both.
 * @returns {object|null} event, or null if the capsules don't overlap
 */
function pairCore(a, b, massA, massB, dimsA, dimsB, i, j, applyA, applyB) {
  if (!sanitizeState(a) || !sanitizeState(b)) return null;
  // Broad phase: centres further than both half lengths can't touch.
  const cdx = b.x - a.x, cdz = b.z - a.z;
  const reach = dimsA.halfLen + dimsB.halfLen;
  if (cdx * cdx + cdz * cdz > reach * reach) return null;

  const [a1, a2] = capsuleEnds(a, dimsA);
  const [b1, b2] = capsuleEnds(b, dimsB);
  const { pa, pb } = segmentClosest(a1, a2, b1, b2);
  let dx = pb.x - pa.x;
  let dz = pb.z - pa.z;
  let dist = Math.hypot(dx, dz);
  const minDist = dimsA.halfWid + dimsB.halfWid;
  if (dist >= minDist) return null;
  if (dist < 1e-6) {
    // Segments intersect / centres coincide: push along a's right
    // vector toward b's centre (deterministic if centres coincide).
    const h = finite(a.heading);
    let nx = Math.cos(h), nz = Math.sin(h);
    const side = cdx * nx + cdz * nz;
    if (side < 0) { nx = -nx; nz = -nz; }
    if (Math.abs(side) < 1e-6 && Math.hypot(cdx, cdz) < 1e-6) {
      const ang = i * 2.399963 + 0.7;
      nx = Math.cos(ang); nz = Math.sin(ang);
    }
    dx = nx; dz = nz; dist = 0;
  } else {
    dx /= dist;
    dz /= dist;
  }
  const nx = dx;
  const nz = dz;
  const invA = 1 / massA;
  const invB = 1 / massB;
  const invSum = invA + invB;

  const hA = finite(a.heading);
  const hB = finite(b.heading);
  const faX = Math.sin(hA), faZ = -Math.cos(hA);
  const fbX = Math.sin(hB), fbZ = -Math.cos(hB);
  const align = faX * fbX + faZ * fbZ;
  const latA = Math.abs(nx * faX + nz * faZ);
  const latB = Math.abs(nx * fbX + nz * fbZ);
  const sideBySide = align > 0.82 && Math.max(latA, latB) < 0.45;

  const relNormal = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  const impactSpeed = Math.max(0, -relNormal);
  // Light door-to-door rubbing gets gentle glancing separation and low
  // tangential friction so cars neither pinball nor magnet-lock.
  const rubBlend = sideBySide && impactSpeed < 5.5
    ? clamp((5.5 - impactSpeed) / 3.0, 0, 1) : 0;

  // Positional separation, heavier car moves less.
  const pen = minDist - dist + 0.005 + 0.005 * rubBlend;
  const moveA = pen * (invA / invSum);
  const moveB = pen * (invB / invSum);
  a.x -= nx * moveA;
  a.z -= nz * moveA;
  b.x += nx * moveB;
  b.z += nz * moveB;

  // Normal impulse, only while closing.
  if (relNormal < 0) {
    const baseRestitution = impactSpeed > 12 ? 0.2 : CAR_RESTITUTION;
    const restitution = baseRestitution * (1 - rubBlend) + 0.08 * rubBlend;
    const impulse = -(1 + restitution) * relNormal / invSum;
    a.vx -= impulse * invA * nx;
    a.vz -= impulse * invA * nz;
    b.vx += impulse * invB * nx;
    b.vz += impulse * invB * nz;

    // Tangential friction: bleed 12% of relative tangential velocity
    // (tapering to 2.5% for light side-by-side rubbing), capped so it
    // never dominates the normal impulse.
    const tx = -nz;
    const tz = nx;
    const relTang = (b.vx - a.vx) * tx + (b.vz - a.vz) * tz;
    const tangCoeff = 0.12 * (1 - rubBlend) + 0.025 * rubBlend;
    const capRatio = 0.5 * (1 - rubBlend) + 0.2 * rubBlend;
    let friction = -tangCoeff * relTang / invSum;
    const cap = capRatio * impulse;
    friction = clamp(friction, -cap, cap);
    a.vx -= friction * invA * tx;
    a.vz -= friction * invA * tz;
    b.vx += friction * invB * tx;
    b.vz += friction * invB * tz;

    // Yaw from the contact offset: a hit on a front corner turns the
    // nose away, on a rear corner it swings the tail (spin risk), a
    // centred hit does neither. Capped so it never pirouettes a car.
    if (impactSpeed > 3) {
      const scale = Math.min(impactSpeed, 20) * 0.0012 * (1 - 0.5 * rubBlend);
      const kickA = clamp(
        ((pa.x - a.x) * -nz - (pa.z - a.z) * -nx) * scale, -0.045, 0.045);
      const kickB = clamp(
        ((pb.x - b.x) * nz - (pb.z - b.z) * nx) * scale, -0.045, 0.045);
      a.heading = finite(a.heading) + kickA;
      b.heading = finite(b.heading) + kickB;
      if (Number.isFinite(a.yawRate)) {
        a.yawRate = clamp(a.yawRate + kickA * 2.5, -3.5, 3.5);
      }
      if (Number.isFinite(b.yawRate)) {
        b.yawRate = clamp(b.yawRate + kickB * 2.5, -3.5, 3.5);
      }
    }
  }

  // Damage on hard hits; the lighter car takes the larger share,
  // capped per car so a light-vs-heavy hit can't exceed a barrier hit.
  const total = damageForImpact(impactSpeed, 3);
  const damageSelf = Math.min(0.45, total * 2 * (massB / (massA + massB)));
  const damageOther = Math.min(0.45, total * 2 * (massA / (massA + massB)));
  if (applyA) applyDamageToState(a, damageSelf);
  if (applyB) applyDamageToState(b, damageOther);
  syncSpeed(a);
  syncSpeed(b);
  return {
    type: 'car',
    index: i,
    other: j,
    impactSpeed,
    damage: Math.max(damageSelf, damageOther),
    damageSelf,
    damageOther,
  };
}

/**
 * Resolve all car-car overlaps among plain states (Vehicle objects are
 * also accepted and synced back). The given states are mutated
 * (separation + impulse) and damage is accumulated into state.damage.
 * @param {object[]} states vehicle states
 * @param {number[]} [masses] kg per state (falls back to state.carDef /
 *   state.massKg / 1200)
 * @returns {object[]} events [{type:'car', index, other, impactSpeed, ...}]
 */
export function carCarCollisions(states, masses) {
  const events = [];
  if (!Array.isArray(states)) return events;
  const unwrap = (v) => (v && v.state && typeof v.state === 'object'
    ? { vehicle: v, state: v.state } : { vehicle: null, state: v });
  for (let i = 0; i < states.length; i++) {
    for (let j = i + 1; j < states.length; j++) {
      const ea = unwrap(states[i]);
      const eb = unwrap(states[j]);
      const a = ea.state;
      const b = eb.state;
      if (!a || !b) continue;
      const massA = clamp(
        finite(masses && masses[i], NaN) > 0 ? masses[i] : massOf(ea.vehicle, a),
        250, 6000);
      const massB = clamp(
        finite(masses && masses[j], NaN) > 0 ? masses[j] : massOf(eb.vehicle, b),
        250, 6000);
      const ev = pairCore(a, b, massA, massB,
        dimsOf(ea.vehicle, a), dimsOf(eb.vehicle, b), i, j, true, true);
      if (ev) events.push(ev);
    }
  }
  for (const v of states) {
    const { vehicle, state } = unwrap(v);
    if (vehicle && state) syncVehicle(vehicle, state);
  }
  return events;
}

// ---------------------------------------------------------------- combined

/**
 * Resolve barriers + car-car for a field of Vehicle objects for one step.
 * Call after vehicle.step(dt, ...) has moved everyone.
 * @param {object[]} vehicles Vehicle objects ({state, carDef, addDamage?});
 *   plain state objects are also accepted defensively.
 * @param {object} [track] buildTrack() result; null skips barriers.
 * @param {number} [dt] step seconds (default 1/60); drives substepping.
 * @returns {object[]} aggregated events (one per barrier/car pair per call,
 *   impactSpeed = worst substep, damage = summed). Damage is delivered via
 *   vehicle.addDamage(amt) when present, else accumulated into state.damage.
 */
export function resolveCollisions(vehicles, track, dt) {
  const events = [];
  if (!Array.isArray(vehicles) || vehicles.length === 0) return events;
  const stepDt = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 1 / 60;

  const entries = [];
  for (let i = 0; i < vehicles.length; i++) {
    const vehicle = vehicles[i];
    if (!vehicle || typeof vehicle !== 'object') continue;
    const state = vehicle.state && typeof vehicle.state === 'object'
      ? vehicle.state : vehicle;
    if (!sanitizeState(state)) continue;
    entries.push({
      vehicle,
      state,
      index: i,
      mass: massOf(vehicle, state),
      dims: dimsOf(vehicle, state),
      hasAddDamage: typeof vehicle.addDamage === 'function',
    });
  }
  if (entries.length === 0) return events;

  // Substep so fast cars can't tunnel: rewind the step, replay in slices.
  let maxSpeed = 0;
  for (const e of entries) {
    maxSpeed = Math.max(maxSpeed, Math.hypot(e.state.vx, e.state.vz));
  }
  const steps = stepDt > 0
    ? clamp(Math.ceil(maxSpeed * stepDt / SUBSTEP_TRAVEL_M), 1, MAX_SUBSTEPS)
    : 1;
  const h = steps > 1 ? stepDt / steps : 0;
  if (steps > 1) {
    for (const e of entries) {
      e.state.x -= e.state.vx * stepDt;
      e.state.z -= e.state.vz * stepDt;
    }
  }

  const byKey = new Map();
  const record = (ev) => {
    if (!ev) return;
    const key = ev.type === 'barrier'
      ? `barrier:${ev.index}` : `car:${ev.index}:${ev.other}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, ev);
      events.push(ev);
      return;
    }
    prev.impactSpeed = Math.max(prev.impactSpeed, ev.impactSpeed);
    if (ev.type === 'barrier') {
      prev.damage += ev.damage;
    } else {
      prev.damageSelf += ev.damageSelf;
      prev.damageOther += ev.damageOther;
      prev.damage = Math.max(prev.damageSelf, prev.damageOther);
    }
  };

  for (let s = 0; s < steps; s++) {
    if (steps > 1) {
      for (const e of entries) {
        e.state.x += e.state.vx * h;
        e.state.z += e.state.vz * h;
      }
    }
    if (track) {
      for (const e of entries) {
        record(barrierCore(e.state, track, e.index, !e.hasAddDamage,
          steps > 1 ? h : stepDt, e.dims));
      }
    }
    for (let a = 0; a < entries.length; a++) {
      for (let b = a + 1; b < entries.length; b++) {
        const ea = entries[a];
        const eb = entries[b];
        record(pairCore(
          ea.state, eb.state, ea.mass, eb.mass, ea.dims, eb.dims,
          ea.index, eb.index, !ea.hasAddDamage, !eb.hasAddDamage));
      }
    }
  }

  // Write resolved poses/velocities back into Vehicle integrators;
  // otherwise the next step overwrites state and undoes the collision.
  for (const e of entries) syncVehicle(e.vehicle, e.state);

  // Deliver aggregated damage through addDamage where the vehicle offers it
  // (states without it were already accumulated during resolution).
  const byIndex = new Map(entries.map((e) => [e.index, e]));
  for (const ev of events) {
    try {
      if (ev.type === 'barrier') {
        const e = byIndex.get(ev.index);
        if (e && e.hasAddDamage && ev.damage > 0) e.vehicle.addDamage(ev.damage);
      } else {
        const ea = byIndex.get(ev.index);
        const eb = byIndex.get(ev.other);
        if (ea && ea.hasAddDamage && ev.damageSelf > 0) {
          ea.vehicle.addDamage(ev.damageSelf);
        }
        if (eb && eb.hasAddDamage && ev.damageOther > 0) {
          eb.vehicle.addDamage(ev.damageOther);
        }
      }
    } catch {
      // A broken addDamage must not take the physics step down with it.
    }
  }
  return events;
}
