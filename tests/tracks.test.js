// tests/tracks.test.js — circuit data geometry gate (round2 T4-A5).
//
// Headless, node:test + assert only, NO three.js: src/world/track.js imports
// three, so the pure spline maths of computeSpline()/gridSlots() is
// replicated here in miniature (closed uniform Catmull-Rom through
// controlPoints, same dense subdivision, arc-length resample every ~4 m,
// startProgress rotation, grid slot formula) and every shipped circuit in
// src/data/tracks.js is validated against it:
//   * spline length within 1.5% of the declared lengthKm
//   * closed loop (first point not repeated, wrap chord sane, spline closes)
//   * no self-intersection of the centreline
//   * direction sign: net heading change ~ +360 deg clockwise / -360 deg
//     anti-clockwise, signed area agreeing
//   * width sane and wide enough for the staggered grid
//   * all 20 grid slots (centre + footprint corners) on asphalt, on their
//     own piece of track (nearest centreline point at the intended arc
//     position, not merely near some other straight)
// Plus metadata sanity (unique ids, corner progress order, elevation /
// banking hints when present) and pins for the two round2 additions
// (Zandvoort 4.259 km banked, Red Bull Ring 4.318 km / 65 m relief).
//
// Run alone: node --test tests/tracks.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TRACKS, trackById } from '../src/data/tracks.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrap01 = (v) => ((v % 1) + 1) % 1;
const wrapAngle = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// --- Pure replica of computeSpline() in src/world/track.js -----------------
function computeSplinePure(trackDef, stepM = 4) {
  const pts = trackDef.controlPoints.map((p) => [Number(p[0]), Number(p[1])]);
  const width = Number(trackDef.width) > 0 ? Number(trackDef.width) : 12;
  const startProgress = wrap01(Number(trackDef.startProgress) || 0);
  const m = pts.length;

  const dense = [];
  for (let i = 0; i < m; i++) {
    const p0 = pts[(i - 1 + m) % m], p1 = pts[i], p2 = pts[(i + 1) % m], p3 = pts[(i + 2) % m];
    const chord = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const sub = clamp(Math.round(chord / 2), 8, 96);
    for (let j = 0; j < sub; j++) {
      const t = j / sub, t2 = t * t, t3 = t2 * t;
      const out = [0, 0], der = [0, 0];
      for (let a = 0; a < 2; a++) {
        out[a] = 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t
          + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2
          + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3);
        der[a] = 0.5 * ((-p0[a] + p2[a])
          + 2 * (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t
          + 3 * (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t2);
      }
      dense.push({ x: out[0], z: out[1], dx: der[0], dz: der[1] });
    }
  }

  const dn = dense.length;
  const cum = new Float64Array(dn + 1);
  for (let i = 0; i < dn; i++) {
    const a = dense[i], b = dense[(i + 1) % dn];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const lengthM = cum[dn];

  const atRawS = (s) => {
    const ss = ((s % lengthM) + lengthM) % lengthM;
    let lo = 0, hi = dn;
    while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (cum[mid] <= ss) lo = mid; else hi = mid; }
    const a = dense[lo % dn], b = dense[(lo + 1) % dn];
    const segLen = Math.max(cum[lo + 1] - cum[lo], 1e-9);
    const t = clamp((ss - cum[lo]) / segLen, 0, 1);
    let dx = lerp(a.dx, b.dx, t), dz = lerp(a.dz, b.dz, t);
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl; dz /= dl;
    return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), tx: dx, tz: dz };
  };

  const count = Math.max(64, Math.round(lengthM / Math.max(stepM, 1)));
  const spacing = lengthM / count;
  const startS = startProgress * lengthM;
  const samples = new Array(count);
  for (let i = 0; i < count; i++) {
    const p = atRawS(startS + i * spacing);
    samples[i] = {
      x: p.x, z: p.z, heading: Math.atan2(p.tx, -p.tz),
      s: i * spacing, progress: i / count,
    };
  }

  const pointAt = (progress, lateral = 0) => {
    const f = wrap01(progress) * count;
    const i0 = Math.floor(f) % count, i1 = (i0 + 1) % count, t = f - Math.floor(f);
    const a = samples[i0], b = samples[i1];
    const heading = a.heading + wrapAngle(b.heading - a.heading) * t;
    return {
      x: lerp(a.x, b.x, t) + Math.cos(heading) * lateral,
      z: lerp(a.z, b.z, t) + Math.sin(heading) * lateral,
      heading,
    };
  };

  return { dense, samples, lengthM, width, halfWidth: width / 2, spacing, pointAt };
}

// Replica of gridSlots() in buildTrack(): staggered pairs behind the line.
function gridSlotsPure(spline, count) {
  const slots = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const behind = 14 + row * 8 + (i % 2) * 4;
    const p = spline.pointAt(1 - behind / spline.lengthM, side * spline.width * 0.24);
    slots.push({ ...p, behind });
  }
  return slots;
}

// Nearest centreline segment (brute force over the ~4 m resample).
function nearestCentreline(spline, x, z) {
  const { samples, spacing } = spline;
  const n = samples.length;
  let best = { d2: Infinity, s: 0 };
  for (let i = 0; i < n; i++) {
    const a = samples[i], b = samples[(i + 1) % n];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz || 1e-9;
    const t = clamp(((x - a.x) * abx + (z - a.z) * abz) / len2, 0, 1);
    const dx = x - (a.x + abx * t), dz = z - (a.z + abz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < best.d2) best = { d2, s: (i + t) * spacing };
  }
  return { distance: Math.sqrt(best.d2), s: best.s };
}

const orient = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
function segmentsCross(p1, p2, p3, p4) {
  const d1 = orient(p3, p4, p1), d2 = orient(p3, p4, p2);
  const d3 = orient(p1, p2, p3), d4 = orient(p1, p2, p4);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0))
    && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
}

const splineCache = new Map();
const splineOf = (track) => {
  if (!splineCache.has(track.id)) splineCache.set(track.id, computeSplinePure(track));
  return splineCache.get(track.id);
};
const isClockwise = (track) => /^(clockwise|cw)$/i.test(String(track.run || ''));

// ------------------------------------------------------------------- global
test('tracks: roster non-empty, ids unique, trackById resolves every entry', () => {
  assert.ok(TRACKS.length >= 3, `expected a roster, got ${TRACKS.length}`);
  const ids = TRACKS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, `duplicate ids: ${ids.join(', ')}`);
  for (const t of TRACKS) assert.equal(trackById(t.id), t, `trackById(${t.id})`);
  assert.equal(trackById('no-such-circuit'), undefined);
});

test('tracks: round2 additions present with pinned spec (Zandvoort / Red Bull Ring)', () => {
  const z = trackById('zandvoort');
  assert.ok(z, 'zandvoort missing');
  assert.equal(z.lengthKm, 4.259);
  assert.equal(z.run, 'clockwise');
  assert.equal(z.country, 'Netherlands');
  assert.deepEqual(
    (z.banking || []).map((b) => [b.corner, b.degrees]),
    [['Hugenholtzbocht', 19], ['Arie Luyendykbocht', 18]],
    'Zandvoort banking notes (Hugenholtz ~19 deg, Arie Luyendyk ~18 deg)',
  );
  const r = trackById('red-bull-ring');
  assert.ok(r, 'red-bull-ring missing');
  assert.equal(r.lengthKm, 4.318);
  assert.equal(r.run, 'clockwise');
  assert.equal(r.country, 'Austria');
  assert.equal(r.elevationM, 65, 'Red Bull Ring relief 65 m');
});

// ---------------------------------------------------------------- per track
for (const track of TRACKS) {
  test(`${track.id}: metadata sane (length fields, corners, hints)`, () => {
    assert.ok(track.name && track.country, 'name/country required');
    assert.ok(Math.abs(track.lengthM - track.lengthKm * 1000) <= 1,
      `lengthM ${track.lengthM} vs lengthKm ${track.lengthKm}`);
    assert.ok(track.startProgress >= 0 && track.startProgress < 1,
      `startProgress ${track.startProgress}`);
    assert.ok(Array.isArray(track.corners) && track.corners.length >= 3, 'corners list');
    let prev = 0;
    for (const c of track.corners) {
      assert.ok(c.name, 'corner name');
      assert.ok(c.progress > prev && c.progress < 1,
        `corner ${c.name} progress ${c.progress} not increasing in (0,1)`);
      prev = c.progress;
    }
    if (track.pitSide !== undefined) {
      // Convention not yet unified across round2 authors: 'left'/'right'
      // (Silverstone/Imola/Zandvoort/RBR) and -1/+1 (Monza/Brands/
      // Nuerburgring/Laguna) both occur; accept either, flag for integrator.
      assert.ok(['left', 'right', -1, 1].includes(track.pitSide), `pitSide ${track.pitSide}`);
    }
    // Optional hint profiles. Per the tracks.js header, `elevation` is
    // either [{progress, y}] anchors or a parallel number array (one y per
    // control point, Spa); `widthProfile` is [{progress, width}] anchors.
    if (Array.isArray(track.elevation) && typeof track.elevation[0] === 'number') {
      assert.equal(track.elevation.length, track.controlPoints.length,
        'parallel elevation array must have one y per control point');
      assert.ok(track.elevation.every(Number.isFinite), 'elevation y finite');
      const relief = Math.max(...track.elevation) - Math.min(...track.elevation);
      const declared = track.reliefM ?? track.elevationM;
      if (declared !== undefined) {
        assert.ok(Math.abs(relief - declared) <= Math.max(2, declared * 0.2),
          `elevation relief ${relief.toFixed(1)} m vs declared ${declared}`);
      }
    }
    for (const key of ['elevation', 'widthProfile']) {
      if (track[key] === undefined || typeof track[key][0] === 'number') continue;
      assert.ok(Array.isArray(track[key]) && track[key].length >= 2, `${key} anchors`);
      let pPrev = -1;
      for (const a of track[key]) {
        assert.ok(a.progress >= 0 && a.progress <= 1 && a.progress > pPrev,
          `${key} progress ${a.progress} not increasing in [0,1]`);
        pPrev = a.progress;
        if (key === 'elevation') assert.ok(Number.isFinite(a.y), `elevation y ${a.y}`);
        else assert.ok(a.width >= 8 && a.width <= 20, `widthProfile width ${a.width}`);
      }
    }
    // Elevation hint: optional third element y on every control point.
    const ys = track.controlPoints.map((p) => p[2]);
    if (ys.some((y) => y !== undefined)) {
      assert.ok(ys.every((y) => Number.isFinite(y)), 'y hint must be finite on every point');
      const relief = Math.max(...ys) - Math.min(...ys);
      assert.ok(relief <= 120, `y relief ${relief.toFixed(1)} m implausible`);
      const declaredRelief = track.elevationM ?? track.reliefM;
      if (declaredRelief !== undefined) {
        assert.ok(Math.abs(relief - declaredRelief) <= Math.max(2, declaredRelief * 0.2),
          `y relief ${relief.toFixed(1)} m vs declared relief ${declaredRelief}`);
      }
    }
    for (const b of track.banking || []) {
      assert.ok(b.degrees > 0 && b.degrees <= 35, `banking ${b.corner} ${b.degrees} deg`);
      assert.ok(b.progress > 0 && b.progress < 1, `banking ${b.corner} progress`);
    }
  });

  test(`${track.id}: spline length within 1.5% of declared ${track.lengthKm} km`, () => {
    const { lengthM } = splineOf(track);
    const declared = track.lengthKm * 1000;
    const errPct = Math.abs(lengthM - declared) / declared * 100;
    assert.ok(errPct <= 1.5,
      `spline ${lengthM.toFixed(1)} m vs declared ${declared} m (${errPct.toFixed(3)}% off)`);
  });

  test(`${track.id}: closed loop (no repeated first point, wrap chord sane)`, () => {
    const cp = track.controlPoints;
    assert.ok(cp.length >= 8, `only ${cp.length} control points`);
    for (const p of cp) {
      assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1]), `non-finite point ${p}`);
    }
    const chords = cp.map((p, i) => dist(p, cp[(i + 1) % cp.length]));
    assert.ok(Math.min(...chords) > 0.5, `duplicate consecutive points (${Math.min(...chords).toFixed(2)} m)`);
    const wrap = dist(cp[cp.length - 1], cp[0]);
    // Exact repeat would be 0; a couple of round2 layouts sample a
    // near-endpoint ~2 m before the start (wrap chord << median) — the
    // spline still closes cleanly, so only an exact repeat fails here.
    assert.ok(wrap > 0.5, `first point repeated at end (wrap chord ${wrap.toFixed(1)} m)`);
    const median = [...chords].sort((a, b) => a - b)[Math.floor(chords.length / 2)];
    assert.ok(wrap <= 3 * median,
      `wrap chord ${wrap.toFixed(0)} m vs median chord ${median.toFixed(0)} m — loop not closed evenly`);
    // Dense spline must close back onto its start with a normal step.
    const { dense } = splineOf(track);
    const closing = Math.hypot(dense[0].x - dense[dense.length - 1].x,
      dense[0].z - dense[dense.length - 1].z);
    assert.ok(closing < 15, `dense spline closing step ${closing.toFixed(1)} m`);
  });

  test(`${track.id}: centreline does not self-intersect`, () => {
    const { samples, spacing } = splineOf(track);
    const n = samples.length;
    let crossings = 0;
    let firstCrossing = null;
    let minSep = Infinity;
    for (let i = 0; i < n; i++) {
      const a = samples[i], b = samples[(i + 1) % n];
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // wrap-adjacent
        const c = samples[j], d = samples[(j + 1) % n];
        // Cheap bbox reject before the orientation tests.
        if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x)
          || Math.max(a.z, b.z) < Math.min(c.z, d.z) || Math.max(c.z, d.z) < Math.min(a.z, b.z)) {
          // Still track separation for arc-distant sections via midpoints.
        } else if (segmentsCross(a, b, c, d)) {
          crossings++;
          if (!firstCrossing) firstCrossing = [i, j];
        }
        const arcSep = Math.min(j - i, n - (j - i)) * spacing;
        if (arcSep > 150) {
          const dd = Math.hypot(a.x - c.x, a.z - c.z);
          if (dd < minSep) minSep = dd;
        }
      }
    }
    assert.equal(crossings, 0,
      `${crossings} centreline crossings (first at samples ${firstCrossing})`);
    assert.ok(minSep > 4,
      `non-adjacent sections only ${minSep.toFixed(1)} m apart — near-touching loop`);
  });

  test(`${track.id}: direction sign matches run='${track.run}' (net heading + area)`, () => {
    const { samples } = splineOf(track);
    const n = samples.length;
    let net = 0, area2 = 0;
    for (let i = 0; i < n; i++) {
      net += wrapAngle(samples[(i + 1) % n].heading - samples[i].heading);
      const a = samples[i], b = samples[(i + 1) % n];
      area2 += a.x * b.z - b.x * a.z; // shoelace in x/z (z south): CW => positive
    }
    const netDeg = net * 180 / Math.PI;
    const expect = isClockwise(track) ? 360 : -360;
    assert.ok(Math.abs(netDeg - expect) <= 15,
      `net heading ${netDeg.toFixed(1)} deg, expected ~${expect} for ${track.run}`);
    assert.equal(Math.sign(area2), Math.sign(expect),
      `signed area ${(area2 / 2).toFixed(0)} m^2 sign disagrees with ${track.run}`);
  });

  test(`${track.id}: width sane and fits the staggered grid`, () => {
    assert.ok(track.width >= 8 && track.width <= 20, `width ${track.width} m`);
    // Grid lateral offset 0.24*width plus a 1.35 m car half-width (the
    // grid-slot outline half-width in track.js) must stay on the asphalt.
    assert.ok(track.width * 0.24 + 1.35 <= track.width / 2,
      `grid footprint overhangs width ${track.width} m`);
  });

  test(`${track.id}: all 20 grid slots on asphalt at their intended arc position`, () => {
    const spline = splineOf(track);
    const slots = gridSlotsPure(spline, 20);
    assert.equal(slots.length, 20);
    slots.forEach((slot, i) => {
      const centre = nearestCentreline(spline, slot.x, slot.z);
      assert.ok(centre.distance <= spline.halfWidth - 1.0,
        `slot ${i} centre ${centre.distance.toFixed(2)} m from centreline (halfWidth ${spline.halfWidth})`);
      const intendedS = spline.lengthM - slot.behind;
      let ds = Math.abs(centre.s - intendedS);
      ds = Math.min(ds, spline.lengthM - ds);
      assert.ok(ds <= 20,
        `slot ${i} nearest centreline at s=${centre.s.toFixed(0)} m, intended ${intendedS.toFixed(0)} m`);
      // Footprint corners (2.6 m half-length x 1.35 m half-width).
      const fx = Math.sin(slot.heading), fz = -Math.cos(slot.heading);
      const rx = Math.cos(slot.heading), rz = Math.sin(slot.heading);
      for (const [along, lat] of [[2.6, 1.35], [2.6, -1.35], [-2.6, 1.35], [-2.6, -1.35]]) {
        const cx = slot.x + fx * along + rx * lat;
        const cz = slot.z + fz * along + rz * lat;
        const corner = nearestCentreline(spline, cx, cz);
        assert.ok(corner.distance <= spline.halfWidth,
          `slot ${i} footprint corner ${corner.distance.toFixed(2)} m from centreline (halfWidth ${spline.halfWidth})`);
      }
    });
  });
}
