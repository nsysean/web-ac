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
 * moves more than ~0.45 m per substep. At 300 km/h (83.3 m/s) with
 * dt = 1/60 that is 4 substeps: the step is rewound by v*dt and replayed
 * in slices, resolving at each slice, so neither a barrier nor another
 * car (diameter ~4.2 m) can be jumped through. With no collision the
 * replay lands exactly where the vehicle already was.
 *
 * Everything is NaN-safe: non-finite state fields are zeroed, a throwing /
 * non-finite sampleSurface simply yields no barrier event, and bad masses,
 * radii or dt fall back to sane defaults instead of propagating NaN.
 */

/** Barrier restitution: outward normal velocity is reflected at this ratio. */
export const BARRIER_RESTITUTION = 0.25;
/** Car-car restitution (elastic-ish; lower for very hard hits, see below). */
export const CAR_RESTITUTION = 0.35;
/** Default car collider radius in metres (length-aware, see radiusOf). */
export const DEFAULT_CAR_RADIUS = 2.1;

const DEFAULT_MASS_KG = 1200;
const MAX_SUBSTEPS = 20;
const SUBSTEP_TRAVEL_M = 0.45; // max metres travelled per internal substep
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
  if ('speedKmh' in state) {
    state.speedKmh = Math.hypot(state.vx, state.vz) * 3.6;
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
 * Collider radius: explicit radius wins, else ~half the car length
 * (a 4.6 m GT car -> 2.12 m), else a per-class guess, else 2.1 m.
 */
function radiusOf(vehicle, state) {
  const def = (vehicle && (vehicle.carDef || vehicle.def)) ||
    (state && state.carDef) || null;
  const explicit = finite(
    vehicle && vehicle.radius,
    finite(state && state.radius, finite(def && def.radius, NaN)),
  );
  if (Number.isFinite(explicit) && explicit > 0) return clamp(explicit, 1.2, 3);
  const length = finite(
    def && (def.lengthM ?? def.length ?? (def.dimensions && def.dimensions.length)),
    finite(state && (state.lengthM ?? state.length), NaN),
  );
  if (Number.isFinite(length) && length > 0) return clamp(length * 0.46, 1.7, 2.6);
  switch (def && def.class) {
    case 'formula': return 2.5;
    case 'gt3': return 2.15;
    case 'classic': return 2.0;
    default: return DEFAULT_CAR_RADIUS;
  }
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
 * @returns {object|null} event, or null if inside the barriers
 */
function barrierCore(state, track, index, applyDamage) {
  if (!sanitizeState(state)) return null;
  const limit = barrierLimit(track);
  let s = sample(track, state.x, state.z);
  if (!s || Math.abs(s.lateral) <= limit) return null;

  const firstLateral = s.lateral;
  const firstSign = Math.sign(firstLateral) || 1;
  let outward = null; // unit vector pointing out of the track on our side

  // Push back inside; re-sample and repeat (curved barriers mean one push
  // along the gradient may not fully clear the penetration).
  for (let iter = 0; iter < 3; iter++) {
    const sign = Math.sign(s.lateral) || 1;
    const pen = Math.abs(s.lateral) - limit;
    if (pen <= 0) break;
    const grad = lateralGradient(track, state, s);
    if (!grad) return null;
    const ox = sign * grad.x;
    const oz = sign * grad.z;
    if (!outward) outward = { x: ox, z: oz };
    state.x -= ox * (pen + PUSH_EPSILON_M);
    state.z -= oz * (pen + PUSH_EPSILON_M);
    const next = sample(track, state.x, state.z);
    if (!next) break;
    s = next;
    if (Math.abs(s.lateral) <= limit) break;
  }
  if (!outward) return null;

  // Velocity: reflect the outward normal component with restitution,
  // scrub the tangential component (grinding along a barrier is slow).
  const vOut = state.vx * outward.x + state.vz * outward.z;
  const impactSpeed = Math.max(0, vOut);
  if (vOut > 0) {
    state.vx -= (1 + BARRIER_RESTITUTION) * vOut * outward.x;
    state.vz -= (1 + BARRIER_RESTITUTION) * vOut * outward.z;
  }
  const vNormal = state.vx * outward.x + state.vz * outward.z;
  const tangX = state.vx - vNormal * outward.x;
  const tangZ = state.vz - vNormal * outward.z;
  const retain = vOut > 0
    ? clamp(1 - 0.035 * impactSpeed, 0.55, 0.92)
    : 0.97;
  state.vx = vNormal * outward.x + tangX * retain;
  state.vz = vNormal * outward.z + tangZ * retain;

  // Small yaw disturbance on a real hit: clipping the right barrier with
  // the front of the car yaws the nose left (heading decreases), and v.v.
  if (impactSpeed > 1.5) {
    const delta = -firstSign * Math.min(0.05, 0.004 * impactSpeed);
    state.heading = finite(state.heading) + delta;
    if (Number.isFinite(state.yawRate)) state.yawRate += delta * 4;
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
 * @param {object} state vehicle state (mutated in place)
 * @param {object} track buildTrack() result
 * @returns {object|null} {type:'barrier', index:0, impactSpeed, damage,
 *   side, lateral} or null when inside the barriers / unsamplable.
 *   Damage is accumulated into state.damage (see header for scale).
 */
export function barrierCollision(state, track) {
  return barrierCore(state, track, 0, true);
}

// ---------------------------------------------------------------- car-car

/**
 * Core pair resolution: positional separation (inverse-mass weighted) plus
 * a normal impulse with restitution and a little tangential friction.
 * Momentum is conserved by both impulses. Mutates both states.
 * @returns {object|null} event, or null if the circles don't overlap
 */
function pairCore(a, b, massA, massB, radiusA, radiusB, i, j, applyA, applyB) {
  if (!sanitizeState(a) || !sanitizeState(b)) return null;
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let dist = Math.hypot(dx, dz);
  const minDist = radiusA + radiusB;
  if (dist >= minDist) return null;
  if (dist < 1e-6) {
    // Coincident centres: separate along a deterministic golden-angle dir.
    const ang = i * 2.399963 + 0.7;
    dx = Math.cos(ang);
    dz = Math.sin(ang);
    dist = 0;
  } else {
    dx /= dist;
    dz /= dist;
  }
  const nx = dx;
  const nz = dz;
  const invA = 1 / massA;
  const invB = 1 / massB;
  const invSum = invA + invB;

  // Positional separation, heavier car moves less.
  const pen = minDist - dist + 0.005;
  const moveA = pen * (invA / invSum);
  const moveB = pen * (invB / invSum);
  a.x -= nx * moveA;
  a.z -= nz * moveA;
  b.x += nx * moveB;
  b.z += nz * moveB;

  // Normal impulse, only while closing.
  const relNormal = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  const impactSpeed = Math.max(0, -relNormal);
  if (relNormal < 0) {
    const restitution = impactSpeed > 12 ? 0.2 : CAR_RESTITUTION;
    const impulse = -(1 + restitution) * relNormal / invSum;
    a.vx -= impulse * invA * nx;
    a.vz -= impulse * invA * nz;
    b.vx += impulse * invB * nx;
    b.vz += impulse * invB * nz;

    // Tangential friction: bleed 12% of relative tangential velocity,
    // capped so it never dominates the normal impulse.
    const tx = -nz;
    const tz = nx;
    const relTang = (b.vx - a.vx) * tx + (b.vz - a.vz) * tz;
    let friction = -0.12 * relTang / invSum;
    const cap = 0.5 * impulse;
    friction = clamp(friction, -cap, cap);
    a.vx -= friction * invA * tx;
    a.vz -= friction * invA * tz;
    b.vx += friction * invB * tx;
    b.vz += friction * invB * tz;

    // Small opposing yaw disturbance on hard hits (side-swipe spin).
    if (impactSpeed > 3) {
      const kick = clamp(relTang * 0.004, -0.05, 0.05);
      a.heading = finite(a.heading) + kick;
      b.heading = finite(b.heading) - kick;
      if (Number.isFinite(a.yawRate)) a.yawRate += kick * 4;
      if (Number.isFinite(b.yawRate)) b.yawRate -= kick * 4;
    }
  }

  // Damage on hard hits; the lighter car takes the larger share.
  const total = damageForImpact(impactSpeed, 3);
  const damageSelf = total * 2 * (massB / (massA + massB));
  const damageOther = total * 2 * (massA / (massA + massB));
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
 * Resolve all car-car overlaps among plain states. Pure-ish: no track, no
 * external state; the given states are mutated (separation + impulse) and
 * damage is accumulated into state.damage. Ideal for unit tests.
 * @param {object[]} states vehicle states
 * @param {number[]} [masses] kg per state (falls back to state.carDef /
 *   state.massKg / 1200)
 * @returns {object[]} events [{type:'car', index, other, impactSpeed, ...}]
 */
export function carCarCollisions(states, masses) {
  const events = [];
  if (!Array.isArray(states)) return events;
  for (let i = 0; i < states.length; i++) {
    for (let j = i + 1; j < states.length; j++) {
      const a = states[i];
      const b = states[j];
      if (!a || !b) continue;
      const massA = clamp(
        finite(masses && masses[i], NaN) > 0 ? masses[i] : massOf(null, a),
        250, 6000);
      const massB = clamp(
        finite(masses && masses[j], NaN) > 0 ? masses[j] : massOf(null, b),
        250, 6000);
      const ev = pairCore(a, b, massA, massB,
        radiusOf(null, a), radiusOf(null, b), i, j, true, true);
      if (ev) events.push(ev);
    }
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
      radius: radiusOf(vehicle, state),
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
        record(barrierCore(e.state, track, e.index, !e.hasAddDamage));
      }
    }
    for (let a = 0; a < entries.length; a++) {
      for (let b = a + 1; b < entries.length; b++) {
        const ea = entries[a];
        const eb = entries[b];
        record(pairCore(
          ea.state, eb.state, ea.mass, eb.mass, ea.radius, eb.radius,
          ea.index, eb.index, !ea.hasAddDamage, !eb.hasAddDamage));
      }
    }
  }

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
