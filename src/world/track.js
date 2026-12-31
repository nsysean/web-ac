// track.js — spline circuit: geometry, surface sampling, racing line, grid/pits.
//
// Conventions (shared across web-ac):
//   heading 0 = facing -Z;  forward = (sin h, -cos h);  right = (cos h, sin h)
//   tangent heading = atan2(dx, -dz);  lateral + = right of travel.
//   progress 0 = start/finish line, increasing in direction of travel, wraps 0..1.
//   trackDef.startProgress = where the start line sits on the raw control-point
//   spline (0..1); it is folded in here so callers only ever see progress 0 = start.
//
// computeSpline() is pure maths (no THREE objects) so node tests / AI / minimap
// can reuse it. buildTrack() adds the meshes and the fast surface sampler.

import * as THREE from 'three';
import { getTextureSet } from './assetLoader.js';

export const SURFACE_GRIP = { asphalt: 1.0, kerb: 0.85, pit: 0.95, grass: 0.45, gravel: 0.3 };

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrap01 = (v) => ((v % 1) + 1) % 1;
const wrapAngle = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;

// Circular box blur over a plain array (samples form a closed loop).
function blurCircular(src, radius, passes = 1) {
  const n = src.length;
  let cur = Float64Array.from(src);
  if (radius <= 0 || n === 0) return cur;
  for (let p = 0; p < passes; p++) {
    const out = new Float64Array(n);
    // Sliding window sum, seeded for i = 0.
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += cur[((k % n) + n) % n];
    const w = radius * 2 + 1;
    for (let i = 0; i < n; i++) {
      out[i] = sum / w;
      sum -= cur[(((i - radius) % n) + n) % n];
      sum += cur[(i + radius + 1) % n];
    }
    cur = out;
  }
  return cur;
}

// Smoothstep-interpolated profile over lap progress (wraps 0..1).
// Accepts [{ progress, <valueKey> }] entries; returns null when there is no
// usable profile so callers fall back to their constant. Smoothstep (not
// linear) keeps grade/width-rate continuous at each authored point.
function makeProfile(entries, valueKey) {
  if (!Array.isArray(entries)) return null;
  const pts = entries
    .map((e) => (e && typeof e === 'object'
      ? { p: wrap01(Number(e.progress)), v: Number(e[valueKey]) }
      : null))
    .filter((e) => e && Number.isFinite(e.p) && Number.isFinite(e.v))
    .sort((a, b) => a.p - b.p);
  if (pts.length === 0) return null;
  if (pts.length === 1) return () => pts[0].v;
  return (progress) => {
    const p = wrap01(progress);
    let i = pts.length - 1;
    for (let k = 0; k < pts.length; k++) if (pts[k].p <= p) i = k;
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const span = wrap01(b.p - a.p) || 1;
    const t = clamp(wrap01(p - a.p) / span, 0, 1);
    return lerp(a.v, b.v, t * t * (3 - 2 * t));
  };
}

// Monotone-cubic (periodic Fritsch-Carlson / PCHIP) profile over lap
// progress, for ELEVATION. Smoothstep would force grade to zero at every
// authored point and peak at 1.5x the segment secant between them (Spa's
// Raidillon secant is already ~15%, so smoothstep peaked at 22.7% and
// pulsed flat at each control point on the Kemmel climb). PCHIP keeps
// grade continuous and non-zero through authored points, never overshoots
// the authored extremes (relief stays exactly as authored), and gives
// grade 0 only at true summits/valleys. Same entry shape as makeProfile.
function makeMonotoneProfile(entries, valueKey) {
  if (!Array.isArray(entries)) return null;
  const pts = entries
    .map((e) => (e && typeof e === 'object'
      ? { p: wrap01(Number(e.progress)), v: Number(e[valueKey]) }
      : null))
    .filter((e) => e && Number.isFinite(e.p) && Number.isFinite(e.v))
    .sort((a, b) => a.p - b.p)
    .filter((e, i, arr) => i === 0 || e.p - arr[i - 1].p > 1e-9);
  if (pts.length === 0) return null;
  if (pts.length === 1) return () => pts[0].v;
  const n = pts.length;
  const h = new Float64Array(n); // span to next point (progress units)
  const d = new Float64Array(n); // secant slope dv/dp
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    h[i] = Math.max(wrap01(b.p - a.p), 1e-9);
    d[i] = (b.v - a.v) / h[i];
  }
  const m = new Float64Array(n); // tangent slope at each point
  for (let i = 0; i < n; i++) {
    const prev = (i - 1 + n) % n;
    if (d[prev] * d[i] <= 0) { m[i] = 0; continue; } // summit/valley/flat
    const w1 = 2 * h[i] + h[prev], w2 = h[i] + 2 * h[prev];
    m[i] = (w1 + w2) / (w1 / d[prev] + w2 / d[i]); // weighted harmonic mean
  }
  return (progress) => {
    const p = wrap01(progress);
    let i = n - 1;
    for (let k = 0; k < n; k++) if (pts[k].p <= p) i = k;
    const a = pts[i], b = pts[(i + 1) % n];
    const t = clamp(wrap01(p - a.p) / h[i], 0, 1);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a.v + (t3 - 2 * t2 + t) * h[i] * m[i]
      + (-2 * t3 + 3 * t2) * b.v + (t3 - t2) * h[i] * m[(i + 1) % n];
  };
}

// Dilate a boolean ring by `radius` samples each way (fills small gaps too).
function dilateCircular(flags, radius) {
  const n = flags.length;
  const out = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    if (!flags[i]) continue;
    for (let k = -radius; k <= radius; k++) out[(((i + k) % n) + n) % n] = true;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Pure spline
// ---------------------------------------------------------------------------

/**
 * Closed Catmull-Rom through trackDef.controlPoints, resampled by arc length
 * every ~stepM metres and rotated so sample 0 is the start/finish line.
 * Returns { samples, lengthM, width, halfWidth, spacing, startProgress,
 *           racingLine, pointAt(progress, lateral?) , trackDef }
 * sample: { x, z, y, width, halfWidth, grade, heading, curvature, s,
 *           progress, tx, tz, rx, rz, isCorner, gravelSide }
 *           (t = forward, r = right, unit vectors; curvature signed,
 *           + = turning right; s = metres from start line; y = elevation
 *           in metres above the circuit low point, grade = dy/ds;
 *           width/halfWidth are the LOCAL road width at that sample).
 * width/halfWidth on the return value stay the NOMINAL width.
 *
 * Elevation sources, in priority order (all optional, y defaults to 0):
 *   1. trackDef.elevation = [{ progress, y }] profile (start-relative)
 *   2. trackDef.elevation = [y, ...] parallel to controlPoints (preferred:
 *      controlPoints stay [x, z] for minimap/select/scenery consumers)
 *   3. controlPoints as [x, z, y] triples (third element = elevation
 *      hint, as authored for Silverstone/Imola)
 * Elevation interpolates with a monotone cubic (makeMonotoneProfile);
 * per-control-point y is keyed by the control point's true arc-length
 * progress on the spline, not chord fraction. lengthM / s / progress are
 * HORIZONTAL (plan) measures — elevation does not stretch the lap — and
 * grade = dy per horizontal metre, so grade% reads as road gradient.
 * Width sources: trackDef.widthProfile = [{ progress, width }], else the
 * nominal trackDef.width everywhere (smoothstep-interpolated).
 * Also returns elevation: { minY, maxY, reliefM } over the samples.
 */
export function computeSpline(trackDef, stepM = 4) {
  if (!trackDef || !Array.isArray(trackDef.controlPoints) || trackDef.controlPoints.length < 4) {
    throw new Error('computeSpline: trackDef.controlPoints needs >= 4 [x,z] points');
  }
  // [x, z] pairs, or [x, z, y] triples when a circuit carries its
  // elevation hint as the third element (Silverstone/Imola). x/z are
  // always elements 0/1, so existing [x, z] consumers stay correct.
  const rawPts = trackDef.controlPoints;
  const pts = rawPts.map((p) => [Number(p[0]), Number(p[1])]);
  const width = Number(trackDef.width) > 0 ? Number(trackDef.width) : 12;
  const halfWidth = width / 2;
  const startProgress = wrap01(Number(trackDef.startProgress) || 0);
  const m = pts.length;

  const widthAt = makeProfile(trackDef.widthProfile, 'width') || (() => width);

  // Dense evaluation of the closed uniform Catmull-Rom spline.
  const dense = []; // {x,z,dx,dz} derivative wrt segment parameter
  const cpDenseIdx = new Array(m); // dense index where control point i sits
  for (let i = 0; i < m; i++) {
    cpDenseIdx[i] = dense.length;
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

  // Arc-length table over the dense polyline (closed).
  const dn = dense.length;
  const cum = new Float64Array(dn + 1);
  for (let i = 0; i < dn; i++) {
    const a = dense[i], b = dense[(i + 1) % dn];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const lengthM = cum[dn];
  if (!(lengthM > 50)) throw new Error('computeSpline: track spline is degenerate');

  // Elevation profile (see header for sources). Per-control-point y is
  // keyed by that point's true arc-length progress (dense segment starts
  // sit exactly on the control points), shifted to start-relative.
  const cpProfile = (ys) => {
    if (!ys || ys.every((v) => !Number.isFinite(v))) return null;
    return makeMonotoneProfile(ys.map((y, i) => ({
      progress: wrap01(cum[cpDenseIdx[i]] / lengthM - startProgress),
      y: Number.isFinite(y) ? y : 0,
    })), 'y');
  };
  const elevAt = makeMonotoneProfile(trackDef.elevation, 'y')
    || (Array.isArray(trackDef.elevation) && trackDef.elevation.length === m
      ? cpProfile(trackDef.elevation.map(Number)) : null)
    || cpProfile(rawPts.map((p) => (Array.isArray(p) && p.length >= 3 ? Number(p[2]) : NaN)))
    || (() => 0);

  const atRawS = (s) => {
    // Position + unit tangent at raw arc length s (0 = controlPoints[0] area).
    let ss = ((s % lengthM) + lengthM) % lengthM;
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

  // Even resample, rotated so index 0 sits on the start/finish line.
  const count = Math.max(64, Math.round(lengthM / Math.max(stepM, 1)));
  const spacing = lengthM / count;
  const startS = startProgress * lengthM;
  const samples = new Array(count);
  for (let i = 0; i < count; i++) {
    const p = atRawS(startS + i * spacing);
    const heading = Math.atan2(p.tx, -p.tz);
    const progress = i / count;
    const localWidth = clamp(widthAt(progress), 4, 30);
    samples[i] = {
      x: p.x, z: p.z, y: elevAt(progress), heading, curvature: 0,
      width: localWidth, halfWidth: localWidth / 2, grade: 0,
      s: i * spacing, progress,
      tx: p.tx, tz: p.tz,
      rx: Math.cos(heading), rz: Math.sin(heading),
      isCorner: false, gravelSide: 0,
    };
  }
  // Grade dy/ds, horizontal metres (central difference of the monotone
  // profile; continuous, zero only at authored summits/valleys).
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count], next = samples[(i + 1) % count];
    samples[i].grade = (next.y - prev.y) / (2 * spacing);
  }

  // Signed curvature = d(heading)/ds (+ turning right), smoothed.
  const rawK = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count], next = samples[(i + 1) % count];
    rawK[i] = wrapAngle(next.heading - prev.heading) / (2 * spacing);
  }
  const kSmooth = blurCircular(blurCircular(rawK, 2, 2), 1, 1);
  const kWide = blurCircular(rawK, 4, 2); // corner detection / kerb & gravel zones
  for (let i = 0; i < count; i++) samples[i].curvature = kSmooth[i];

  // Corner = radius under ~220 m sustained; dilated so kerbs run continuously.
  const cornerRaw = Array.from(kWide, (k) => Math.abs(k) > 0.0045);
  const corner = dilateCircular(cornerRaw, 4);
  // Gravel traps outside fast corners (radius ~45..330 m): outside is opposite
  // the turn direction, i.e. lateral sign = -sign(curvature).
  const gravelRaw = Array.from(kWide, (k) => Math.abs(k) > 0.003 && Math.abs(k) < 0.045);
  const gravel = dilateCircular(gravelRaw, 6);
  for (let i = 0; i < count; i++) {
    samples[i].isCorner = corner[i];
    samples[i].gravelSide = gravel[i] && Math.abs(kWide[i]) > 0.0015 ? -Math.sign(kWide[i]) : 0;
  }

  const pointAt = (progress, lateral = 0) => {
    const f = wrap01(progress) * count;
    const i0 = Math.floor(f) % count, i1 = (i0 + 1) % count, t = f - Math.floor(f);
    const a = samples[i0], b = samples[i1];
    const heading = a.heading + wrapAngle(b.heading - a.heading) * t;
    const cx = lerp(a.x, b.x, t), cz = lerp(a.z, b.z, t);
    const localWidth = lerp(a.width, b.width, t);
    return {
      x: cx + Math.cos(heading) * lateral,
      z: cz + Math.sin(heading) * lateral,
      y: lerp(a.y, b.y, t),
      width: localWidth,
      halfWidth: localWidth / 2,
      grade: lerp(a.grade, b.grade, t),
      heading,
      curvature: lerp(a.curvature, b.curvature, t),
      progress: wrap01(progress),
      s: wrap01(progress) * lengthM,
    };
  };

  const racingLine = computeRacingLine(samples, spacing, halfWidth);
  let minY = Infinity, maxY = -Infinity;
  for (const s of samples) { if (s.y < minY) minY = s.y; if (s.y > maxY) maxY = s.y; }
  const elevation = { minY, maxY, reliefM: maxY - minY };
  return {
    samples, lengthM, width, halfWidth, spacing, startProgress,
    racingLine, pointAt, trackDef, elevation,
  };
}

/**
 * Racing line: lateral offset pulled toward the apex by (wide-smoothed)
 * curvature, which naturally gives out-in-out through a corner, then a target
 * speed per point from v = sqrt(mu*g/|k|) with a braking-zone backward pass
 * and an acceleration forward pass. Pure; exported for AI/tests.
 * -> [{ x, z, y, grade, speed (m/s), heading, progress, curvature, lateral }]
 * y/grade are the centreline elevation/gradient at that point (the line's
 * lateral offset does not change height: no banking model).
 */
export function computeRacingLine(samples, spacing, halfWidth) {
  const n = samples.length;
  // Local half width per sample when the spline carries a width profile
  // (chicane pinch pulls the line in, entry flare lets it out); the
  // halfWidth argument is the nominal fallback for bare sample arrays.
  const maxOffAt = (i) => Math.max(0,
    (Number.isFinite(samples[i].halfWidth) ? samples[i].halfWidth : halfWidth) - 1.9);
  const kWide = blurCircular(samples.map((s) => s.curvature), 5, 2);
  // Apex side: turning right (k>0) apex is on the right (+lateral).
  let offset = Array.from(kWide, (k, i) => maxOffAt(i) * Math.tanh(k / 0.0075));
  // Long smoothing (~60 m radius, repeated) turns apex pull into out-in-out.
  const radius = Math.max(4, Math.round(56 / spacing));
  offset = Array.from(blurCircular(offset, radius, 3));
  for (let i = 0; i < n; i++) offset[i] = clamp(offset[i], -maxOffAt(i), maxOffAt(i));

  const line = samples.map((s, i) => ({
    x: s.x + s.rx * offset[i],
    z: s.z + s.rz * offset[i],
    y: Number.isFinite(s.y) ? s.y : 0,
    grade: Number.isFinite(s.grade) ? s.grade : 0,
    speed: 0, heading: s.heading, progress: s.progress, curvature: 0, lateral: offset[i],
  }));
  // Heading/curvature of the offset line itself (what the car actually drives).
  for (let i = 0; i < n; i++) {
    const prev = line[(i - 1 + n) % n], next = line[(i + 1) % n];
    line[i].heading = Math.atan2(next.x - prev.x, -(next.z - prev.z));
  }
  const rawK = line.map((p, i) => {
    const prev = line[(i - 1 + n) % n], next = line[(i + 1) % n];
    return wrapAngle(next.heading - prev.heading) / (2 * spacing);
  });
  const kLine = blurCircular(rawK, 2, 2);

  const MU = 1.3, G = 9.81, V_MAX = 90, V_MIN = 10;
  for (let i = 0; i < n; i++) {
    line[i].curvature = kLine[i];
    line[i].speed = clamp(Math.sqrt((MU * G) / Math.max(Math.abs(kLine[i]), 1e-5)), V_MIN, V_MAX);
  }
  // Smooth the raw grip speeds so curvature noise cannot spike the target,
  // then braking backward pass (two laps so the wrap settles), accel forward.
  const vSmooth = blurCircular(line.map((p) => p.speed), 2, 1);
  for (let i = 0; i < n; i++) line[i].speed = clamp(vSmooth[i], V_MIN, V_MAX);
  const A_BRAKE = 14, A_ACCEL = 9;
  for (let lap = 0; lap < 2; lap++) {
    for (let i = n - 1; i >= 0; i--) {
      const next = line[(i + 1) % n];
      const allowed = Math.sqrt(next.speed * next.speed + 2 * A_BRAKE * spacing);
      if (line[i].speed > allowed) line[i].speed = allowed;
    }
  }
  for (let lap = 0; lap < 2; lap++) {
    for (let i = 0; i < n; i++) {
      const prev = line[(i - 1 + n) % n];
      const allowed = Math.sqrt(prev.speed * prev.speed + 2 * A_ACCEL * spacing);
      if (line[i].speed > allowed) line[i].speed = allowed;
    }
  }
  return line;
}

// ---------------------------------------------------------------------------
// Procedural canvas textures (original art; falls back to flat colour in node)
// ---------------------------------------------------------------------------

function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTexture(size, draw, anisotropy) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size[0]; canvas.height = size[1];
  draw(canvas.getContext('2d'), size[0], size[1]);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function speckle(ctx, w, h, rng, count, colours, maxR = 1.6) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colours[(rng() * colours.length) | 0];
    const r = 0.5 + rng() * maxR;
    ctx.fillRect(rng() * w, rng() * h, r, r);
  }
}

// Kerb/sausage paint per circuit (recon gap-shipped-circuits.md):
// Spa red/yellow #C8102E/#FFD200, NO sausages (inside buttons instead);
// Monza red/white apex kerbs + tricolore (#009246/#F4F4EF/#CE2B37) EXIT
// kerbs (the signature, recon monza-corners-deep paint system), plain
// galvanised Armco (no red/white top band, recon monza-deep-03), historic
// AC-era sausages at Rettifilo/Roggia/Ascari ONLY (never Lesmo/Parabolica);
// Brands red-white #C1272D/#F2F0EB, NO sausages.
function trackPalette(trackDef) {
  const id = String(trackDef?.id || '').toLowerCase();
  if (id.includes('spa')) return { kerbA: '#c8102e', kerbB: '#ffd200', sausage: [] };
  if (id.includes('monza')) return {
    kerbA: '#c1272d', kerbB: '#f4f4ef', sausage: [0xffc400, 0xd92323],
    tricoloreExit: ['#009246', '#f4f4ef', '#ce2b37'], armcoPlain: true,
    sausageCorners: /rettifilo|roggia|ascari/i,
  };
  return { kerbA: '#c1272d', kerbB: '#f2f0eb', sausage: [] };
}

// ---------------------------------------------------------------------------
// Sculpted terrain biomes (deterministic multi-octave value noise + palette)
// ---------------------------------------------------------------------------

function hashString(str) {
  let h = 2166136261 >>> 0;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Fast deterministic 2D value noise (seeded permutation/value tables; no
// Math.random) so every circuit's landscape is reproducible.
function latticeHash(x, z, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ (seed | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function makeValueNoise2(seed) {
  const rng = seededRng(seed || 1);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; vals[i] = rng(); }
  for (let i = 255; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    const tmp = perm[i]; perm[i] = perm[j]; perm[j] = tmp;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  return (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const X = ix & 255, Z = iz & 255;
    const pX = perm[X], pX1 = perm[X + 1];
    const v00 = vals[perm[pX + Z]];
    const v10 = vals[perm[pX1 + Z]];
    const v01 = vals[perm[pX + Z + 1]];
    const v11 = vals[perm[pX1 + Z + 1]];
    const a = v00 + (v10 - v00) * u;
    const b = v01 + (v11 - v01) * u;
    return a + (b - a) * v;
  };
}

// Per-circuit terrain character: relief amplitude, noise wavelengths,
// ridge/valley balance, macro slope and a biome vertex-colour palette (the
// colours multiply the tiled grass PBR map, so they stay bright and hue-shifted
// rather than mid-tone or the ground turns muddy).
const TERRAIN_BIOMES = {
  'spa-francorchamps': {
    amp: 38, hillScale: 520, ridgeScale: 300, ridgeMix: 0.55, slopeBias: 0.08,
    gain: 1.35, tint: '#f2fff0',
    palette: {
      low: '#8fae80', mid: '#b6cf9f', high: '#d6e6c0', ridge: '#c8d6b4',
      dry: '#dcdcb0', verge: '#6e8862', rock: '#c2c3ad',
    },
  },
  'laguna-seca': {
    amp: 42, hillScale: 470, ridgeScale: 260, ridgeMix: 0.50, slopeBias: 0.11,
    gain: 1.35, tint: '#fff0d2',
    palette: {
      low: '#e6c98a', mid: '#f5d998', high: '#ffe9b8', ridge: '#f0d49a',
      dry: '#fff0c8', verge: '#c2a66a', rock: '#dcb984',
    },
  },
  'red-bull-ring': {
    amp: 55, hillScale: 600, ridgeScale: 330, ridgeMix: 0.48, slopeBias: 0.17,
    gain: 1.4, tint: '#efffe4',
    palette: {
      low: '#a8ca8e', mid: '#c2dda4', high: '#dcebc0', ridge: '#c8d9b2',
      dry: '#e0e4b2', verge: '#789766', rock: '#c9ccb2',
    },
  },
  'nurburgring-gp': {
    amp: 35, hillScale: 460, ridgeScale: 280, ridgeMix: 0.45, slopeBias: 0.07,
    gain: 1.3, tint: '#f4fff2',
    palette: {
      low: '#94b084', mid: '#b4cca0', high: '#cfe0bc', ridge: '#bfd0ac',
      dry: '#d6d8ae', verge: '#6f8a64', rock: '#bcbfaa',
    },
  },
  zandvoort: {
    amp: 22, hillScale: 360, ridgeScale: 210, ridgeMix: 0.35, slopeBias: 0.05,
    gain: 1.35, tint: '#fff4dc',
    palette: {
      low: '#ecd9a8', mid: '#f7e4b6', high: '#fff0cc', ridge: '#f2e0b7',
      dry: '#fff5d8', verge: '#c2b586', rock: '#e6d3ad',
    },
  },
  imola: {
    amp: 26, hillScale: 430, ridgeScale: 250, ridgeMix: 0.42, slopeBias: 0.09,
    gain: 1.32, tint: '#f8ffec',
    palette: {
      low: '#a4be84', mid: '#c0d498', high: '#d8e4b6', ridge: '#c6d3a6',
      dry: '#e6e0ae', verge: '#7d9767', rock: '#c7c4aa',
    },
  },
  'brands-hatch': {
    amp: 24, hillScale: 390, ridgeScale: 230, ridgeMix: 0.40, slopeBias: 0.05,
    gain: 1.3, tint: '#f4fff0',
    palette: {
      low: '#90ac7a', mid: '#aec690', high: '#c9dbaa', ridge: '#b8cca0',
      dry: '#d8d8aa', verge: '#6d875e', rock: '#bcbba4',
    },
  },
  monza: {
    amp: 8, hillScale: 520, ridgeScale: 290, ridgeMix: 0.35, slopeBias: 0.025,
    gain: 1.25, tint: '#f4fff2',
    palette: {
      low: '#9bb67e', mid: '#bad294', high: '#d2e2b2', ridge: '#bfd0a2',
      dry: '#dedfae', verge: '#748f62', rock: '#bfc0a9',
    },
  },
  silverstone: {
    amp: 7, hillScale: 520, ridgeScale: 280, ridgeMix: 0.30, slopeBias: 0.02,
    gain: 1.22, tint: '#f6fff0',
    palette: {
      low: '#a4bd84', mid: '#c3d79c', high: '#dae7b8', ridge: '#c9d6a8',
      dry: '#e4e2b2', verge: '#809868', rock: '#c4c5ae',
    },
  },
  interlagos: {
    amp: 34, hillScale: 420, ridgeScale: 240, ridgeMix: 0.44, slopeBias: 0.12,
    gain: 1.36, tint: '#effff0',
    palette: {
      low: '#7fa86d', mid: '#a4cc88', high: '#c4e0a4', ridge: '#b8d398',
      dry: '#dac99a', verge: '#628252', rock: '#c8b498',
    },
  },
  bathurst: {
    amp: 65, hillScale: 560, ridgeScale: 270, ridgeMix: 0.62, slopeBias: 0.18,
    gain: 1.42, tint: '#f6f8e8',
    palette: {
      low: '#8fa678', mid: '#adc08c', high: '#cfd5a6', ridge: '#d2caa0',
      dry: '#e8d29c', verge: '#72825a', rock: '#cbb99e',
    },
  },
  fuji: {
    amp: 48, hillScale: 510, ridgeScale: 250, ridgeMix: 0.58, slopeBias: 0.15,
    gain: 1.38, tint: '#eef4f0',
    palette: {
      low: '#76917c', mid: '#92ad94', high: '#b4c6b2', ridge: '#a6b0ab',
      dry: '#b8c0b4', verge: '#5c7260', rock: '#8f9496',
    },
  },
  tsukuba: {
    amp: 10, hillScale: 460, ridgeScale: 260, ridgeMix: 0.28, slopeBias: 0.03,
    gain: 1.24, tint: '#f2fff0',
    palette: {
      low: '#92b47c', mid: '#b0cf92', high: '#cde2ae', ridge: '#bed3a2',
      dry: '#dadcae', verge: '#70905d', rock: '#c0c2b4',
    },
  },
  default: {
    amp: 18, hillScale: 480, ridgeScale: 280, ridgeMix: 0.40, slopeBias: 0.05,
    gain: 1.3, tint: '#f5fff2',
    palette: {
      low: '#9eb782', mid: '#bcd198', high: '#d5e3b6', ridge: '#c4d2a4',
      dry: '#deddb0', verge: '#778f66', rock: '#c0c1aa',
    },
  },
};

function terrainBiomeFor(trackDef) {
  const id = String(trackDef?.id || trackDef?.name || '').toLowerCase();
  if (/spa|francorchamps/.test(id)) return { key: 'spa-francorchamps', ...TERRAIN_BIOMES['spa-francorchamps'] };
  if (/laguna/.test(id)) return { key: 'laguna-seca', ...TERRAIN_BIOMES['laguna-seca'] };
  if (/red[-_ ]?bull|spielberg/.test(id)) return { key: 'red-bull-ring', ...TERRAIN_BIOMES['red-bull-ring'] };
  if (/nurburg|nuerburg/.test(id)) return { key: 'nurburgring-gp', ...TERRAIN_BIOMES['nurburgring-gp'] };
  if (/zandvoort/.test(id)) return { key: 'zandvoort', ...TERRAIN_BIOMES.zandvoort };
  if (/imola/.test(id)) return { key: 'imola', ...TERRAIN_BIOMES.imola };
  if (/brands/.test(id)) return { key: 'brands-hatch', ...TERRAIN_BIOMES['brands-hatch'] };
  if (/monza/.test(id)) return { key: 'monza', ...TERRAIN_BIOMES.monza };
  if (/silverstone/.test(id)) return { key: 'silverstone', ...TERRAIN_BIOMES.silverstone };
  if (/interlagos|jose[-_ ]?carlos|sao[-_ ]?paulo/.test(id)) return { key: 'interlagos', ...TERRAIN_BIOMES.interlagos };
  if (/bathurst|panorama/.test(id)) return { key: 'bathurst', ...TERRAIN_BIOMES.bathurst };
  if (/fuji/.test(id)) return { key: 'fuji', ...TERRAIN_BIOMES.fuji };
  if (/tsukuba/.test(id)) return { key: 'tsukuba', ...TERRAIN_BIOMES.tsukuba };
  return { key: 'default', ...TERRAIN_BIOMES.default };
}

function buildTextures(quality, trackName, palette) {
  const aniso = quality === 0 ? 2 : quality === 1 ? 4 : 8;
  const S = quality === 0 ? 128 : 256;
  const rng = seededRng(0x5eed);
  const tex = {};

  // Asphalt: u across the road (0..1), v along it. Fine aggregate grain,
  // faint longitudinal tar seams, dual tyre-lane contrast and edge lines.
  tex.asphalt = makeTexture([S, S], (ctx, w, h) => {
    ctx.fillStyle = '#333336'; ctx.fillRect(0, 0, w, h);
    // Subtle shoulder-to-centre tonal variation.
    const crown = ctx.createLinearGradient(0, 0, w, 0);
    crown.addColorStop(0, 'rgba(18,18,20,0.12)');
    crown.addColorStop(0.18, 'rgba(255,255,255,0.02)');
    crown.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    crown.addColorStop(0.82, 'rgba(255,255,255,0.02)');
    crown.addColorStop(1, 'rgba(18,18,20,0.12)');
    ctx.fillStyle = crown; ctx.fillRect(0, 0, w, h);
    // Medium and fine mineral aggregate grain.
    speckle(ctx, w, h, rng, S * 12, ['#2b2b2e', '#3c3c40', '#45454a', '#262628'], 1.4);
    speckle(ctx, w, h, rng, S * 18, ['#2f2f32', '#38383c', '#424247', '#4d4d52', '#242427'], 0.85);
    speckle(ctx, w, h, rng, S * 3, ['rgba(210,210,206,0.10)', 'rgba(165,168,172,0.09)'], 0.7);
    // Dual dark polished tyre-lane bands with a slightly lighter centre crown.
    for (const u of [0.27, 0.73]) {
      const g = ctx.createLinearGradient((u - 0.14) * w, 0, (u + 0.14) * w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.32, 'rgba(0,0,0,0.16)');
      g.addColorStop(0.5, 'rgba(0,0,0,0.34)');
      g.addColorStop(0.68, 'rgba(0,0,0,0.16)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect((u - 0.14) * w, 0, 0.28 * w, h);
      const core = ctx.createLinearGradient((u - 0.055) * w, 0, (u + 0.055) * w, 0);
      core.addColorStop(0, 'rgba(0,0,0,0)');
      core.addColorStop(0.5, 'rgba(10,10,12,0.16)');
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core; ctx.fillRect((u - 0.055) * w, 0, 0.11 * w, h);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fillRect(0.45 * w, 0, 0.10 * w, h);
    // Faint longitudinal paving-pass tar seams.
    for (const seamU of [0.35, 0.50, 0.65]) {
      const sx = seamU * w;
      ctx.fillStyle = 'rgba(16,16,18,0.22)';
      for (let y = 0; y < h; y += 4) {
        const jx = (rng() - 0.5) * 0.9;
        ctx.fillRect(sx + jx, y, seamU === 0.50 ? 1.5 : 1.0, 4);
      }
      ctx.fillStyle = 'rgba(180,182,186,0.05)';
      ctx.fillRect(sx + 1.4, 0, 1.0, h);
    }
    // Edge lines with subtle tyre/dust weathering.
    ctx.fillStyle = '#e8e8e6';
    ctx.fillRect(0.012 * w, 0, 0.022 * w, h);
    ctx.fillRect(0.966 * w, 0, 0.022 * w, h);
    speckle(ctx, w, h, rng, S * 2, ['rgba(0,0,0,0.22)', 'rgba(60,60,64,0.16)'], 1.0);
  }, aniso);

  // Kerb: alternating palette blocks (v repeats every 4 m => 2 m blocks),
  // rubber streaks + chipped paint so stripes never read as perfect.
  tex.kerb = makeTexture([64, S], (ctx, w, h) => {
    ctx.fillStyle = palette.kerbA; ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = palette.kerbB; ctx.fillRect(0, h / 2, w, h / 2);
    speckle(ctx, w, h, rng, 700, ['rgba(0,0,0,0.20)', 'rgba(255,255,255,0.12)', 'rgba(120,120,118,0.35)']);
    ctx.fillStyle = 'rgba(15,15,15,0.28)'; // tyre-rubber streaks
    for (let i = 0; i < 7; i++) ctx.fillRect(rng() * w, 0, 2 + rng() * 5, h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, w, 3); ctx.fillRect(0, h / 2, w, 3);
  }, aniso);

  // Monza tricolore exit kerb: green/white/red blocks along the kerb.
  if (palette.tricoloreExit) {
    tex.kerbExit = makeTexture([64, S], (ctx, w, h) => {
      palette.tricoloreExit.forEach((c, i) => {
        ctx.fillStyle = c; ctx.fillRect(0, (i * h) / 3, w, h / 3);
      });
      speckle(ctx, w, h, rng, 700, ['rgba(0,0,0,0.20)', 'rgba(255,255,255,0.12)', 'rgba(120,120,118,0.35)']);
      ctx.fillStyle = 'rgba(15,15,15,0.28)';
      for (let i = 0; i < 7; i++) ctx.fillRect(rng() * w, 0, 2 + rng() * 5, h);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < 3; i++) ctx.fillRect(0, (i * h) / 3, w, 3);
    }, aniso);
  }

  // Green painted apron beyond the exit kerb (low-grip painted asphalt).
  tex.apron = makeTexture([64, S], (ctx, w, h) => {
    ctx.fillStyle = '#1e7a46'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, rng, 800, ['#17633a', '#2a8c52', '#3e8e5a', 'rgba(0,0,0,0.20)']);
    ctx.fillStyle = 'rgba(15,15,15,0.22)';
    for (let i = 0; i < 5; i++) ctx.fillRect(rng() * w, 0, 2 + rng() * 6, h);
  }, aniso);

  // Pit-lane concrete: pale panels, expansion joints, lane lines.
  tex.concrete = makeTexture([S, S], (ctx, w, h) => {
    ctx.fillStyle = '#a9a9a2'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, rng, S * 10, ['#9a9a94', '#b8b8b0', '#8f8f88']);
    ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fillRect(0, 0, w, 3);
    ctx.fillStyle = '#e8e8e6'; ctx.fillRect(0.04 * w, 0, 0.03 * w, h);
    ctx.fillStyle = '#f2c230'; ctx.fillRect(0.55 * w, 0, 0.025 * w, h);
  }, aniso);

  // Tyre wall: three stacked rows (black / white / red) under a dark belt.
  tex.tyre = makeTexture([128, 64], (ctx, w, h) => {
    const rows = ['#b02a2a', '#e8e6df', '#1c1c1e']; // top..bottom in v
    rows.forEach((c, r) => { ctx.fillStyle = c; ctx.fillRect(0, (r * h) / 3, w, h / 3); });
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 3, h); // tyre seams
    ctx.fillRect(0, h / 3 - 2, w, 4); ctx.fillRect(0, (2 * h) / 3 - 2, w, 4);
    speckle(ctx, w, h, rng, 300, ['rgba(0,0,0,0.22)']);
  }, aniso);

  tex.grass = makeTexture([S, S], (ctx, w, h) => {
    ctx.fillStyle = '#4a7a34'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, rng, S * 22, ['#3e6b2b', '#578c3d', '#679c47', '#355e24', '#7aa653'], 2.2);
    // Mow stripes.
    ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fillRect(0, 0, w / 2, h);
  }, aniso);

  tex.gravel = makeTexture([S, S], (ctx, w, h) => {
    ctx.fillStyle = '#b8a888'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, rng, S * 26, ['#9c835c', '#c8b088', '#8a7350', '#d6c09a', '#77613f'], 2.4);
    ctx.fillStyle = 'rgba(90,72,48,0.20)'; // raked furrows
    for (let y = 0; y < h; y += 14) ctx.fillRect(0, y, w, 4);
  }, aniso);

  tex.checker = makeTexture([128, 64], (ctx, w, h) => {
    const cw = w / 4, ch = h / 2;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#141414' : '#f2f2f0';
      ctx.fillRect(x * cw, y * ch, cw, ch);
    }
  }, aniso);

  // Armco: u along the barrier, v = height. Monza = plain galvanised
  // (recon monza-deep-03); others keep the red/white top band.
  tex.armco = makeTexture([S, 64], (ctx, w, h) => {
    ctx.fillStyle = '#b8bcc0'; ctx.fillRect(0, 0, w, h); // galvanised rails
    if (!palette.armcoPlain) {
      ctx.fillStyle = palette.kerbA; ctx.fillRect(0, 0, w / 2, h * 0.34);
      ctx.fillStyle = palette.kerbB; ctx.fillRect(w / 2, 0, w / 2, h * 0.34);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, h * 0.34, w, 3); ctx.fillRect(0, h * 0.62, w, 3); ctx.fillRect(0, h - 4, w, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fillRect(0, h * 0.42, w, h * 0.1);
    speckle(ctx, w, h, rng, 350, ['rgba(0,0,0,0.15)']);
  }, aniso);

  // Catch fencing: transparent mesh grid.
  tex.fence = makeTexture([64, 64], (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(200,205,210,0.85)'; ctx.lineWidth = 1.4;
    for (let i = -h; i < w + h; i += 8) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); ctx.stroke();
    }
  }, aniso);

  tex.banner = makeTexture([1024, 128], (ctx, w, h) => {
    ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c0272d'; ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = '#f4f4f2';
    ctx.font = '700 58px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((trackName || 'WEB-AC').toUpperCase().slice(0, 34), w / 2, h / 2 - 6);
  }, aniso);
  if (tex.banner) { tex.banner.wrapS = tex.banner.wrapT = THREE.ClampToEdgeWrapping; }


  tex.board = {};
  for (const label of ['50', '100', '150', '200', '60']) {
    tex.board[label] = makeTexture([128, 128], (ctx, w, h) => {
      ctx.fillStyle = '#f2f2f0'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#141414'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#141414';
      ctx.font = '800 52px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, h / 2 + 2);
    }, aniso);
    if (tex.board[label]) tex.board[label].wrapS = tex.board[label].wrapT = THREE.ClampToEdgeWrapping;
  }

  // FIA red/white chevron apex boards: three bold chevrons pointing into the
  // corner direction (dir +1 = right '>>>', -1 = left '<<<').
  const makeChevron = (dir) => {
    const t = makeTexture([256, 96], (ctx, w, h) => {
      ctx.fillStyle = '#f4f2ea'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d11f2a';
      ctx.fillRect(0, 0, w, 7); ctx.fillRect(0, h - 7, w, 7);
      ctx.fillRect(0, 0, 7, h); ctx.fillRect(w - 7, 0, 7, h);
      const cy = h / 2, sh = h * 0.31, sw = w * 0.135;
      for (let k = 0; k < 3; k++) {
        const cx = w * (0.24 + k * 0.25);
        ctx.beginPath();
        if (dir > 0) {
          ctx.moveTo(cx - sw, cy - sh); ctx.lineTo(cx - sw * 0.25, cy - sh);
          ctx.lineTo(cx + sw, cy); ctx.lineTo(cx - sw * 0.25, cy + sh);
          ctx.lineTo(cx - sw, cy + sh); ctx.lineTo(cx + sw * 0.25, cy);
        } else {
          ctx.moveTo(cx + sw, cy - sh); ctx.lineTo(cx + sw * 0.25, cy - sh);
          ctx.lineTo(cx - sw, cy); ctx.lineTo(cx + sw * 0.25, cy + sh);
          ctx.lineTo(cx + sw, cy + sh); ctx.lineTo(cx - sw * 0.25, cy);
        }
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(20,16,16,0.45)'; ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
    }, aniso);
    if (t) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; }
    return t;
  };
  tex.chevronLeft = makeChevron(-1);
  tex.chevronRight = makeChevron(1);
  return tex;
}

// Real PBR sets from assetLoader are shared singletons, so each material gets
// its own texture clones (sharing the underlying GPU image) with its own repeat.
function safeTextureSet(name) {
  try { return getTextureSet(name) || null; } catch { return null; }
}

function applyPbrSet(mat, set, {
  repeatX = 1, repeatY = 1, aniso = 8, normal = 0.8, roughness = 1, ao = true,
} = {}) {
  if (!mat || !set || !set.map) return false;
  const clone = (src) => {
    const t = src.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  };
  mat.map = clone(set.map);
  if (set.normalMap) {
    mat.normalMap = clone(set.normalMap);
    if (mat.normalScale) mat.normalScale.set(normal, normal);
  }
  if (set.arm) {
    const armTex = clone(set.arm); // R = AO, G = roughness, B = metalness
    mat.roughnessMap = armTex;
    if (ao) mat.aoMap = armTex; // aoMap reads channel 0 (uv) in r188
  }
  mat.roughness = roughness;
  mat.metalness = 0;
  mat.color.setHex(0xffffff);
  mat.userData.pbr = true;
  mat.needsUpdate = true;
  return true;
}

// ---------------------------------------------------------------------------
// Geometry helpers (merged ribbons / quad soups; no per-segment meshes)
// ---------------------------------------------------------------------------

// Ribbon through points [{lx,lz,rx,rz,v,ly?,ry?}] (left/right edge, v
// along). ly/ry are the per-point edge elevations (centreline y); the `y`
// argument is a constant offset added on top (paint/kerb height). Normals
// are computed, so a climbing ribbon shades as a slope, not a flat plane.
function ribbonGeometry(points, y, closed = false) {
  const pts = closed && points.length > 1
    ? [...points, { ...points[0], v: points[points.length - 1].v + (points[1].v - points[0].v) }]
    : points;
  const n = pts.length;
  const pos = new Float32Array(n * 2 * 3);
  const uv = new Float32Array(n * 2 * 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    pos.set([p.lx, (p.ly ?? 0) + y, p.lz, p.rx, (p.ry ?? 0) + y, p.rz], i * 6);
    uv.set([p.uL ?? 0, p.v, p.uR ?? 1, p.v], i * 4);
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Same ribbon format, but several open runs merged into one BufferGeometry
// (used for track-edge lines that break cleanly at the pit-lane opening).
function ribbonRunsGeometry(runs, y, uL = 0, uR = 1) {
  const valid = runs.filter((run) => run && run.length > 1);
  let total = 0;
  for (const run of valid) total += run.length;
  const pos = new Float32Array(total * 6);
  const uv = new Float32Array(total * 4);
  const idx = [];
  let vi = 0, pi = 0, ui = 0;
  for (const run of valid) {
    const base = vi;
    for (let i = 0; i < run.length; i++) {
      const p = run[i];
      pos[pi++] = p.lx; pos[pi++] = (p.ly ?? 0) + y; pos[pi++] = p.lz;
      pos[pi++] = p.rx; pos[pi++] = (p.ry ?? 0) + y; pos[pi++] = p.rz;
      uv[ui++] = p.uL ?? uL; uv[ui++] = p.v;
      uv[ui++] = p.uR ?? uR; uv[ui++] = p.v;
    }
    for (let i = 0; i < run.length - 1; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    vi += run.length * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Rubbered racing groove: a soft translucent ribbon following the racing
// line, vertex-alpha faded on straights and through the pit-lane span. RGBA
// vertex colours use Three's USE_COLOR_ALPHA path so one draw call covers the
// whole lap while corner intensity varies smoothly.
function racingGrooveGeometry(racingLine, samples, spacing, signedDs, inPitSpan) {
  const n = samples.length;
  if (!Array.isArray(racingLine) || racingLine.length < 3) return null;
  const rawK = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = racingLine[i % racingLine.length] || samples[i];
    rawK[i] = Math.abs(Number.isFinite(p.curvature) ? p.curvature : (samples[i].curvature || 0));
  }
  const smoothK = blurCircular(rawK, Math.max(2, Math.round(14 / Math.max(spacing, 1))), 2);
  const pos = new Float32Array((n + 1) * 2 * 3);
  const col = new Float32Array((n + 1) * 2 * 4);
  const idx = new Uint32Array(n * 6);
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i <= n; i++) {
    const ii = i % n;
    const s = samples[ii];
    const p = racingLine[ii % racingLine.length];
    const x = Number.isFinite(p?.x) ? p.x : s.x;
    const z = Number.isFinite(p?.z) ? p.z : s.z;
    const y = (Number.isFinite(p?.y) ? p.y : s.y) + 0.02 + 0.010;
    const heading = Number.isFinite(p?.heading) ? p.heading : s.heading;
    const rx = Math.cos(heading), rz = Math.sin(heading);
    const progress = Number.isFinite(p?.progress) ? p.progress : s.progress;
    const ds = signedDs(progress);
    const k = smoothK[ii];
    let strength = smoothstep(0.0022, 0.0115, k);
    const pitFadeLo = PIT_DS_MIN - 35, pitFadeHi = PIT_DS_MIN;
    const pitFadeLo2 = PIT_DS_MAX, pitFadeHi2 = PIT_DS_MAX + 35;
    let pitFade = 1;
    if (ds >= pitFadeHi && ds <= pitFadeLo2) pitFade = 0;
    else if (ds >= pitFadeLo && ds < pitFadeHi) pitFade = smoothstep(pitFadeLo, pitFadeHi, ds);
    else if (ds > pitFadeLo2 && ds <= pitFadeHi2) pitFade = 1 - smoothstep(pitFadeLo2, pitFadeHi2, ds);
    strength *= pitFade;
    // Slight width swell through the heart of a corner (~1.8-2.3 m wide).
    const halfW = 0.9 + 0.24 * strength;
    const a = i * 2;
    pos[a * 3] = x - rx * halfW; pos[a * 3 + 1] = y; pos[a * 3 + 2] = z - rz * halfW;
    pos[(a + 1) * 3] = x + rx * halfW; pos[(a + 1) * 3 + 1] = y; pos[(a + 1) * 3 + 2] = z + rz * halfW;
    const alpha = clamp(strength, 0, 1);
    for (let e = 0; e < 2; e++) {
      const ci = (a + e) * 4;
      col[ci] = 1; col[ci + 1] = 1; col[ci + 2] = 1; col[ci + 3] = alpha;
    }
    if (i < n) idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

// Vertical ribbon (barrier / wall / fence): points [{x,z,v,y?}], heights
// y0..y1 above each point's base elevation y (default 0).
function wallGeometry(points, y0, y1, closed = false) {
  const pts = closed && points.length > 1
    ? [...points, { ...points[0], v: points[points.length - 1].v + (points[1].v - points[0].v) }]
    : points;
  const n = pts.length;
  const pos = new Float32Array(n * 2 * 3);
  const uv = new Float32Array(n * 2 * 2);
  for (let i = 0; i < n; i++) {
    const by = pts[i].y ?? 0;
    pos.set([pts[i].x, by + y0, pts[i].z, pts[i].x, by + y1, pts[i].z], i * 6);
    uv.set([pts[i].v, 0, pts[i].v, 1], i * 4);
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Non-indexed quad soup for segmented strips (kerbs, gravel) and markings.
class QuadSoup {
  constructor() { this.pos = []; this.uv = []; }
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, uvs) {
    this.pos.push(ax, ay, az, cx, cy, cz, bx, by, bz, ax, ay, az, dx, dy, dz, cx, cy, cz);
    const u = uvs || [[0, 0], [0, 1], [1, 1], [1, 0]];
    this.uv.push(...u[0], ...u[2], ...u[1], ...u[0], ...u[3], ...u[2]);
  }
  // Quad from centre + forward/right axes: half-length hl, half-width hw.
  // y is the centre height; grade (dy per forward metre) slopes the quad
  // so painted markings hug a climbing road instead of clipping it.
  flatRect(cx, cz, fx, fz, rx, rz, hl, hw, y, uvScale = null, grade = 0) {
    const c = [
      [cx - fx * hl - rx * hw, cz - fz * hl - rz * hw],
      [cx + fx * hl - rx * hw, cz + fz * hl - rz * hw],
      [cx + fx * hl + rx * hw, cz + fz * hl + rz * hw],
      [cx - fx * hl + rx * hw, cz - fz * hl + rz * hw],
    ];
    const uvs = uvScale
      ? [[0, 0], [0, uvScale[1]], [uvScale[0], uvScale[1]], [uvScale[0], 0]]
      : null;
    const yb = y - grade * hl, yf = y + grade * hl;
    this.quad(c[0][0], yb, c[0][1], c[1][0], yf, c[1][1], c[2][0], yf, c[2][1], c[3][0], yb, c[3][1], uvs);
  }
  get empty() { return this.pos.length === 0; }
  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
}

// Multi-column closed strip following the samples (grass verge /
// embankment beside an elevated road). cols left-to-right:
// [{ lat: (sample) => lateralMetres, dy: heightOffsetFromCentrelineY }].
// UVs are in metres/6.5 both ways, matching the grass tile size.
function stripGeometry(samples, spacing, cols) {
  const n = samples.length, c = cols.length;
  const pos = new Float32Array((n + 1) * c * 3);
  const uv = new Float32Array((n + 1) * c * 2);
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    for (let j = 0; j < c; j++) {
      const lat = cols[j].lat(s);
      pos.set([s.x + s.rx * lat, s.y + cols[j].dy, s.z + s.rz * lat], (i * c + j) * 3);
      uv.set([lat / 6.5, (i * spacing) / 6.5], (i * c + j) * 2);
    }
  }
  const idx = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < c - 1; j++) {
      const a = i * c + j, b = a + c;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Ideal racing line ribbon: closed strip following racingLine (items carrying
// world x/z, or a lateral offset relative to samples), lifted above the
// asphalt and following the circuit's elevation. Vertex colours encode the
// target speed profile (curvature grip limit, braking backward pass, then an
// acceleration forward pass): green = full throttle / accelerating,
// yellow = corner mid-speed / coasting, orange-red = heavy braking.
function idealLineGeometry(samples, racingLine, spacing) {
  const n = samples.length;
  const line = Array.isArray(racingLine) && racingLine.length ? racingLine : null;
  const pts = new Array(n);
  const curv = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const p = line ? line[i % line.length] : null;
    let x = s.x, z = s.z;
    let y = Number.isFinite(s.y) ? s.y : 0;
    let heading = Number.isFinite(s.heading) ? s.heading : 0;
    curv[i] = NaN;
    if (p && typeof p === 'object') {
      if (Number.isFinite(p.x) && Number.isFinite(p.z)) {
        x = p.x; z = p.z;
      } else if (Number.isFinite(p.lateral)) {
        const rx = Number.isFinite(s.rx) ? s.rx : Math.cos(heading);
        const rz = Number.isFinite(s.rz) ? s.rz : Math.sin(heading);
        x = s.x + rx * p.lateral;
        z = s.z + rz * p.lateral;
      }
      if (Number.isFinite(p.y)) y = p.y;
      if (Number.isFinite(p.heading)) heading = p.heading;
      if (Number.isFinite(p.curvature)) curv[i] = p.curvature;
    }
    pts[i] = { x, z, y, heading };
  }
  const ds = Number.isFinite(spacing) && spacing > 0 ? spacing : 1;
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(curv[i])) continue;
    const p = line ? line[i % line.length] : null;
    if (p && Number.isFinite(p.heading)) {
      const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
      curv[i] = wrapAngle(next.heading - prev.heading) / Math.max(2 * ds, 1e-3);
    } else {
      curv[i] = Number.isFinite(samples[i].curvature) ? samples[i].curvature : 0;
    }
  }

  const A_LAT = 12.5, A_BRAKE = 15, A_ACCEL = 8, V_MAX = 90;
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const mag = Math.max(Math.abs(curv[i]), 1e-4);
    v[i] = Math.min(Math.sqrt(A_LAT / mag), V_MAX);
  }
  for (let lap = 0; lap < 2; lap++) {
    for (let i = n - 1; i >= 0; i--) {
      const next = v[(i + 1) % n];
      const allowed = Math.sqrt(next * next + 2 * A_BRAKE * ds);
      if (v[i] > allowed) v[i] = allowed;
    }
  }
  for (let lap = 0; lap < 2; lap++) {
    for (let i = 0; i < n; i++) {
      const prev = v[(i - 1 + n) % n];
      const allowed = Math.sqrt(prev * prev + 2 * A_ACCEL * ds);
      if (v[i] > allowed) v[i] = allowed;
    }
  }

  const HALF_W = 0.275;
  const Y_LIFT = 0.055;
  const pos = new Float32Array(n * 2 * 3);
  const col = new Float32Array(n * 2 * 3);
  const cGreen = new THREE.Color(0x22e568);
  const cYellow = new THREE.Color(0xf5d020);
  const cOrange = new THREE.Color(0xff8a1f);
  const cRed = new THREE.Color(0xff2e1f);
  const tmp = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const pt = pts[i];
    const rx = Math.cos(pt.heading), rz = Math.sin(pt.heading);
    const y = pt.y + Y_LIFT;
    const base = i * 6;
    pos[base] = pt.x - rx * HALF_W;
    pos[base + 1] = y;
    pos[base + 2] = pt.z - rz * HALF_W;
    pos[base + 3] = pt.x + rx * HALF_W;
    pos[base + 4] = y;
    pos[base + 5] = pt.z + rz * HALF_W;

    const vNow = v[i];
    const vNext = v[(i + 1) % n];
    const vGrip = Math.min(Math.sqrt(A_LAT / Math.max(Math.abs(curv[i]), 1e-4)), V_MAX);
    const aLong = ((vNext - vNow) / ds) * Math.max(vNow, 4);
    if (aLong < -0.6) {
      const b = clamp((-aLong - 0.6) / (A_BRAKE * 0.85 - 0.6), 0, 1);
      if (b < 0.5) tmp.copy(cYellow).lerp(cOrange, b * 2);
      else tmp.copy(cOrange).lerp(cRed, (b - 0.5) * 2);
    } else if (aLong > 0.5) {
      const a = clamp((aLong - 0.5) / (A_ACCEL * 0.55), 0, 1);
      tmp.copy(cYellow).lerp(cGreen, a);
    } else if (vGrip >= V_MAX * 0.96 && vNow >= V_MAX * 0.9) {
      tmp.copy(cGreen);
    } else {
      tmp.copy(cYellow);
    }
    col[base] = col[base + 3] = tmp.r;
    col[base + 1] = col[base + 4] = tmp.g;
    col[base + 2] = col[base + 5] = tmp.b;
  }
  const idx = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = ((i + 1) % n) * 2;
    idx.set([a, a + 1, b, a + 1, b + 1, b], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------
// buildTrack
// ---------------------------------------------------------------------------

const PIT_DS_MIN = -150; // pit lane extent in signed metres from the start line
const PIT_DS_MAX = 120;
const KERB_W_DEFAULT = 1.2; // per-track override: trackDef.kerbWidth
const APRON_W = 2.2; // green painted apron beyond corner kerbs
const GRAVEL_W = 11.5; // gravel reaches local halfWidth + GRAVEL_W (Armco nominal +13)

function normaliseQuality(q) {
  if (q === 'low' || q === 0) return 0;
  if (q === 'high' || q === 2) return 2;
  return 1; // 'medium' / undefined / anything else
}

/**
 * buildTrack(trackDef, scene, opts={quality:'low'|'medium'|'high'|0|1|2})
 * -> { group, sampleSurface(x,z), sampleTerrainHeight(x,z), heightfield,
 *      racingLine, checkpoints, gridSlots(n),
 *      pitBox, startPose, pointAt(progress,lateral?), width, barrierLateral,
 *      lengthM, trackDef, samples, dispose(),
 *      materials: { asphalt, terrain }, roadMeshes }
 * heightfield = { heights, minX, maxX, minZ, maxZ, nx, nz, ... }; it is built
 * for every call (even opts.geometry === false) so sampleTerrainHeight(x,z)
 * always returns a finite bilinear terrain elevation inside the circuit
 * bounds + 650 m margin. Terrain resolution is 96/128/168 per axis for
 * low/medium/high quality.
 * materials.asphalt is the shared asphalt MeshStandardMaterial (name
 * 'trackAsphalt', userData.isRoad = true); roadMeshes are the asphalt ribbons
 * (main track + pit lane), each tagged userData.isRoad = true. Both are empty
 * when opts.geometry === false.
 * group.userData.startLights = [lamp meshes] (see setStartLights).
 * Pass opts.geometry === false to skip meshes (sampler/logic + terrain grid).
 * opts.idealLine (boolean) sets the initial visibility of idealLineMesh,
 * the vertex-coloured racing-line ribbon (toggle live with setIdealLineVisible).
 */
export function buildTrack(trackDef, scene, opts = {}) {
  const quality = normaliseQuality(opts.quality);
  const spline = computeSpline(trackDef);
  const { samples, lengthM, width, halfWidth, spacing, racingLine, pointAt } = spline;
  const n = samples.length;
  // Nominal barrier lateral: half-width + offset (13 m default; a circuit may
  // author a tighter/wider trackDef.barrierOffset, e.g. club circuits).
  const barrierOffset = Number.isFinite(Number(trackDef.barrierOffset))
    ? clamp(Number(trackDef.barrierOffset), 4, 30) : 13;
  const barrierLateral = halfWidth + barrierOffset; // collision/grass key off this
  const kerbW = clamp(Number(trackDef.kerbWidth) || KERB_W_DEFAULT, 0.4, 2.5);
  // pitSide data: +1/'right' or -1/'left' (both spellings are in tracks.js).
  const pitSide = (Number(trackDef.pitSide) < 0
    || String(trackDef.pitSide).toLowerCase() === 'left') ? -1 : 1;
  // Pit lane laterals, signed by pitSide (pitLat0 = track-side edge). The
  // start-straight local width anchors them so a width flare there cannot
  // swallow the pit entry line.
  const pitHalf = samples[0].halfWidth;
  const pitLat0 = pitSide * (pitHalf + 1.5), pitLat1 = pitSide * (pitHalf + 8.5);
  const inPitSpan = (ds) => ds >= PIT_DS_MIN && ds <= PIT_DS_MAX;

  // Signed metres from start line for a progress value, in [-length/2, length/2).
  const signedDs = (progress) => (wrap01(progress + 0.5) - 0.5) * lengthM;

  // Pit-lane samples in travel order (shared by the terrain lookup and the
  // pit-lane ribbon built below).
  const pitOrdered = [];
  for (let i = 0; i < n; i++) {
    const ds = signedDs(samples[i].progress);
    if (ds >= PIT_DS_MIN && ds <= PIT_DS_MAX) pitOrdered.push(i);
  }
  pitOrdered.sort((a, b) => signedDs(samples[a].progress) - signedDs(samples[b].progress));

  // --- Spatial grid over centreline samples for fast nearest lookup --------
  const CELL = 16;
  const grid = new Map();
  const cellKey = (ix, iz) => (ix << 16) ^ (iz & 0xffff);
  for (let i = 0; i < n; i++) {
    const key = cellKey(Math.floor(samples[i].x / CELL), Math.floor(samples[i].z / CELL));
    let bucket = grid.get(key);
    if (!bucket) grid.set(key, (bucket = []));
    bucket.push(i);
  }

  function nearestSample(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -1, bestD2 = Infinity;
    for (let r = 0; r <= 40; r++) {
      for (let ix = cx - r; ix <= cx + r; ix++) {
        for (let iz = cz - r; iz <= cz + r; iz++) {
          if (r > 0 && Math.abs(ix - cx) < r && Math.abs(iz - cz) < r) continue; // ring only
          const bucket = grid.get(cellKey(ix, iz));
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j++) {
            const s = samples[bucket[j]];
            const dx = x - s.x, dz = z - s.z, d2 = dx * dx + dz * dz;
            if (d2 < bestD2) { bestD2 = d2; best = bucket[j]; }
          }
        }
      }
      // Unexplored cells are at least r*CELL away; stop once we beat that.
      if (best >= 0 && r >= 1 && bestD2 <= (r * CELL) * (r * CELL)) return best;
    }
    if (best < 0) { // absurdly far away: brute force fallback
      for (let i = 0; i < n; i++) {
        const dx = x - samples[i].x, dz = z - samples[i].z, d2 = dx * dx + dz * dz;
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
    }
    return best;
  }

  /**
   * Surface under a point. Fast (grid + 2 segment projections); safe to call
   * for every car every physics tick.
   * -> { surface, grip, progress, lateral, heading, curvature, distance, s,
   *      y, grade, width, halfWidth }
   * lateral + = right of travel; distance = metres to the centreline;
   * y/grade/width are the LOCAL elevation and road width at that progress
   * (width profile + kerbWidth + pitSide all honoured in classification).
   */
  function sampleSurface(x, z) {
    const idx = nearestSample(x, z);
    // Refine on the two segments touching the nearest sample.
    let best = null;
    for (let e = 0; e < 2; e++) {
      const i0 = e === 0 ? (idx - 1 + n) % n : idx;
      const i1 = (i0 + 1) % n;
      const a = samples[i0], b = samples[i1];
      const abx = b.x - a.x, abz = b.z - a.z;
      const len2 = abx * abx + abz * abz || 1e-9;
      const t = clamp(((x - a.x) * abx + (z - a.z) * abz) / len2, 0, 1);
      const px = a.x + abx * t, pz = a.z + abz * t;
      const dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
      if (!best || d2 < best.d2) best = { i0, i1, t, px, pz, d2 };
    }
    const a = samples[best.i0], b = samples[best.i1];
    const heading = a.heading + wrapAngle(b.heading - a.heading) * best.t;
    const progress = wrap01((best.i0 + best.t) / n);
    const lateral = (x - best.px) * Math.cos(heading) + (z - best.pz) * Math.sin(heading);
    const absLat = Math.abs(lateral);
    const near = best.t < 0.5 ? a : b; // flags from the nearer endpoint
    const ds = signedDs(progress);
    const localHalf = lerp(a.halfWidth, b.halfWidth, best.t);
    const pitLat = lateral * pitSide; // + = toward the pit lane

    let surface;
    if (absLat <= localHalf) surface = 'asphalt';
    else if (pitLat >= pitHalf + 1.5 && pitLat <= pitHalf + 8.5 && inPitSpan(ds)) surface = 'pit';
    else if (absLat <= localHalf + kerbW + APRON_W && near.isCorner) surface = 'kerb'; // kerb + green apron
    else if (near.gravelSide !== 0 && Math.sign(lateral) === near.gravelSide
      && absLat > localHalf + kerbW + APRON_W && absLat <= localHalf + GRAVEL_W) surface = 'gravel';
    else surface = 'grass';

    return {
      surface,
      grip: SURFACE_GRIP[surface],
      progress,
      lateral,
      heading,
      curvature: lerp(a.curvature, b.curvature, best.t),
      distance: Math.sqrt(best.d2),
      s: progress * lengthM,
      y: lerp(a.y, b.y, best.t),
      grade: lerp(a.grade, b.grade, best.t),
      width: localHalf * 2,
      halfWidth: localHalf,
    };
  }

  // --- Grid, pits, checkpoints ---------------------------------------------
  function gridSlots(count) {
    const slots = [];
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1; // pole on the left, staggered pairs
      const behind = 14 + row * 8 + (i % 2) * 4;
      const centre = pointAt(1 - behind / lengthM);
      const p = pointAt(centre.progress, side * centre.width * 0.24);
      slots.push({ x: p.x, z: p.z, y: p.y, grade: p.grade, heading: p.heading });
    }
    return slots;
  }

  const pitPoint = pointAt(20 / lengthM, (pitLat0 + pitLat1) / 2);
  const pitBox = {
    x: pitPoint.x, z: pitPoint.z, y: pitPoint.y, grade: pitPoint.grade,
    heading: pitPoint.heading, progress: pitPoint.progress,
  };
  let elevMin = Infinity, elevMax = -Infinity;
  for (const s of samples) { elevMin = Math.min(elevMin, s.y); elevMax = Math.max(elevMax, s.y); }
  const elevationRange = { min: elevMin, max: elevMax, relief: elevMax - elevMin };
  const startPose = gridSlots(1)[0];
  const checkpoints = [0.25, 0.5, 0.75];

  // --- Sculpted terrain heightfield (always built, even geometry:false) ----
  const terrainField = buildTerrainHeightfield();

  /** O(1) bilinear terrain elevation at (x, z); clamped to grid bounds. */
  function sampleTerrainHeight(x, z) {
    const f = terrainField;
    if (!f || !f.heights || !f.heights.length) return 0;
    const px = Number.isFinite(x) ? x : (f.minX + f.maxX) * 0.5;
    const pz = Number.isFinite(z) ? z : (f.minZ + f.maxZ) * 0.5;
    const fx = clamp((px - f.minX) / (f.maxX - f.minX), 0, 1) * (f.nx - 1);
    const fz = clamp((pz - f.minZ) / (f.maxZ - f.minZ), 0, 1) * (f.nz - 1);
    const ix = Math.min(Math.floor(fx), f.nx - 2);
    const iz = Math.min(Math.floor(fz), f.nz - 2);
    const tx = fx - ix, tz = fz - iz;
    const i00 = iz * f.nx + ix;
    const i10 = i00 + 1;
    const i01 = i00 + f.nx;
    const i11 = i01 + 1;
    const h = f.heights[i00] * (1 - tx) * (1 - tz)
      + f.heights[i10] * tx * (1 - tz)
      + f.heights[i01] * (1 - tx) * tz
      + f.heights[i11] * tx * tz;
    return Number.isFinite(h) ? h : 0;
  }

  function buildTerrainHeightfield() {
    const withColors = opts.geometry !== false;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of samples) {
      if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
      if (s.z < minZ) minZ = s.z; if (s.z > maxZ) maxZ = s.z;
    }
    if (Array.isArray(trackDef?.controlPoints)) {
      for (const p of trackDef.controlPoints) {
        if (!Array.isArray(p)) continue;
        const px = Number(p[0]), pz = Number(p[1]);
        if (Number.isFinite(px)) { if (px < minX) minX = px; if (px > maxX) maxX = px; }
        if (Number.isFinite(pz)) { if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz; }
      }
    }
    minX -= 650; maxX += 650; minZ -= 650; maxZ += 650;
    const res = quality === 0 ? 96 : quality === 1 ? 128 : 168;
    const nx = res, nz = res;
    const dx = (maxX - minX) / (nx - 1);
    const dz = (maxZ - minZ) / (nz - 1);
    const cellDiag = Math.hypot(dx, dz);
    const totalVerts = nx * nz;

    // Terrain lookup samples: circuit centreline + pit-lane centreline.
    const pitCenterLat = (pitLat0 + pitLat1) / 2;
    const pitSampleHalf = Math.abs(pitLat1 - pitLat0) / 2;
    const pitCount = pitOrdered.length > 1 ? pitOrdered.length : 0;
    const m = n + pitCount;
    const tsX = new Float32Array(m), tsZ = new Float32Array(m);
    const tsY = new Float32Array(m), tsHalf = new Float32Array(m);
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      tsX[i] = s.x; tsZ[i] = s.z; tsY[i] = s.y; tsHalf[i] = s.halfWidth;
    }
    for (let k = 0; k < pitCount; k++) {
      const s = samples[pitOrdered[k]], j = n + k;
      tsX[j] = s.x + s.rx * pitCenterLat;
      tsZ[j] = s.z + s.rz * pitCenterLat;
      tsY[j] = s.y;
      tsHalf[j] = pitSampleHalf;
    }

    // CSR spatial hash over the terrain samples.
    const HCELL = 36;
    const hnx = Math.max(1, Math.ceil((maxX - minX) / HCELL) + 1);
    const hnz = Math.max(1, Math.ceil((maxZ - minZ) / HCELL) + 1);
    const cellCount = hnx * hnz;
    const counts = new Int32Array(cellCount);
    const sampleCell = new Int32Array(m);
    for (let j = 0; j < m; j++) {
      const cx = clamp(Math.floor((tsX[j] - minX) / HCELL), 0, hnx - 1);
      const cz = clamp(Math.floor((tsZ[j] - minZ) / HCELL), 0, hnz - 1);
      const c = cz * hnx + cx;
      sampleCell[j] = c;
      counts[c]++;
    }
    const offsets = new Int32Array(cellCount + 1);
    for (let c = 0; c < cellCount; c++) offsets[c + 1] = offsets[c] + counts[c];
    const cursor = offsets.slice(0, cellCount);
    const items = new Int32Array(m);
    for (let j = 0; j < m; j++) items[cursor[sampleCell[j]]++] = j;

    const xs = new Float32Array(nx), zs = new Float32Array(nz);
    for (let ix = 0; ix < nx; ix++) xs[ix] = minX + ix * dx;
    for (let iz = 0; iz < nz; iz++) zs[iz] = minZ + iz * dz;

    // Seed every vertex near a sample, then propagate nearest candidates in
    // three raster sweeps (O(nx*nz), each vertex reads four neighbours).
    const nearest = new Int32Array(totalVerts).fill(-1);
    const bestD2 = new Float32Array(totalVerts).fill(Infinity);
    for (let j = 0; j < m; j++) {
      const fx = (tsX[j] - minX) / dx, fz = (tsZ[j] - minZ) / dz;
      const ix0 = clamp(Math.floor(fx), 0, nx - 2);
      const iz0 = clamp(Math.floor(fz), 0, nz - 2);
      for (let c = 0; c < 4; c++) {
        const ix = ix0 + (c & 1), iz = iz0 + ((c >> 1) & 1);
        const idx = iz * nx + ix;
        const ax = xs[ix] - tsX[j], az = zs[iz] - tsZ[j];
        const d2 = ax * ax + az * az;
        if (d2 < bestD2[idx]) { bestD2[idx] = d2; nearest[idx] = j; }
      }
    }
    const sweep = (bwd) => {
      const z0 = bwd ? nz - 1 : 0, z1 = bwd ? -1 : nz, zStep = bwd ? -1 : 1;
      const x0 = bwd ? nx - 1 : 0, x1 = bwd ? -1 : nx, xStep = bwd ? -1 : 1;
      for (let iz = z0; iz !== z1; iz += zStep) {
        for (let ix = x0; ix !== x1; ix += xStep) {
          const idx = iz * nx + ix;
          const x = xs[ix], z = zs[iz];
          for (let pass = 0; pass < 4; pass++) {
            let nix, niz;
            if (pass === 0) { nix = ix - xStep; niz = iz; }
            else { nix = ix + (pass === 1 ? -xStep : pass === 2 ? 0 : xStep); niz = iz - zStep; }
            if (nix < 0 || nix >= nx || niz < 0 || niz >= nz) continue;
            const j = nearest[niz * nx + nix];
            if (j < 0) continue;
            const ax = x - tsX[j], az = z - tsZ[j];
            const d2 = ax * ax + az * az;
            if (d2 < bestD2[idx]) { bestD2[idx] = d2; nearest[idx] = j; }
          }
        }
      }
    };
    sweep(false); sweep(true); sweep(false);

    // Exact ring search for vertices near the circuit (corridor + embankment
    // and well beyond), where exact nearest-sample fidelity matters.
    const REFINE_R2 = 140 * 140;
    const refine = (idx) => {
      const iz0v = (idx / nx) | 0, ix0v = idx - iz0v * nx;
      const x = xs[ix0v], z = zs[iz0v];
      let best = nearest[idx], bd2 = bestD2[idx];
      if (best < 0) {
        best = 0;
        const ax = x - tsX[0], az = z - tsZ[0];
        bd2 = ax * ax + az * az;
      }
      const cx = clamp(Math.floor((x - minX) / HCELL), 0, hnx - 1);
      const cz = clamp(Math.floor((z - minZ) / HCELL), 0, hnz - 1);
      const maxR = Math.max(1, Math.ceil(Math.sqrt(bd2) / HCELL));
      for (let r = 0; r <= maxR; r++) {
        if (r === 0) {
          const c = cz * hnx + cx;
          for (let k = offsets[c]; k < offsets[c + 1]; k++) {
            const j = items[k];
            const ax = x - tsX[j], az = z - tsZ[j];
            const d2 = ax * ax + az * az;
            if (d2 < bd2) { bd2 = d2; best = j; }
          }
        } else {
          const lx0 = cx - r, lx1 = cx + r, lz0 = cz - r, lz1 = cz + r;
          for (let ix = lx0; ix <= lx1; ix++) {
            if (ix < 0 || ix >= hnx) continue;
            for (let e = 0; e < 2; e++) {
              const iz = e === 0 ? lz0 : lz1;
              if (iz < 0 || iz >= hnz) continue;
              const c = iz * hnx + ix;
              for (let k = offsets[c]; k < offsets[c + 1]; k++) {
                const j = items[k];
                const ax = x - tsX[j], az = z - tsZ[j];
                const d2 = ax * ax + az * az;
                if (d2 < bd2) { bd2 = d2; best = j; }
              }
            }
          }
          for (let iz = lz0 + 1; iz <= lz1 - 1; iz++) {
            if (iz < 0 || iz >= hnz) continue;
            for (let e = 0; e < 2; e++) {
              const ix = e === 0 ? lx0 : lx1;
              if (ix < 0 || ix >= hnx) continue;
              const c = iz * hnx + ix;
              for (let k = offsets[c]; k < offsets[c + 1]; k++) {
                const j = items[k];
                const ax = x - tsX[j], az = z - tsZ[j];
                const d2 = ax * ax + az * az;
                if (d2 < bd2) { bd2 = d2; best = j; }
              }
            }
          }
        }
        if (bd2 <= (r * HCELL) * (r * HCELL)) break;
      }
      nearest[idx] = best;
      bestD2[idx] = bd2;
    };
    for (let idx = 0; idx < totalVerts; idx++) {
      if (bestD2[idx] <= REFINE_R2) refine(idx);
    }

    // Deterministic biome noise layers seeded from the circuit id.
    const biome = terrainBiomeFor(trackDef);
    const seed = hashString(`${biome.key}:${trackDef?.id || trackDef?.name || 'circuit'}`);
    const noise = makeValueNoise2(seed);
    const rng = seededRng((seed ^ 0x9e3779b9) >>> 0);
    const hLayers = [], rLayers = [];
    {
      let w = 1, norm = 0, f = 1 / biome.hillScale;
      for (let o = 0; o < 4; o++) {
        hLayers.push({ f, ox: (rng() - 0.5) * 500, oz: (rng() - 0.5) * 500, w });
        norm += w; w *= 0.5; f *= 2.03;
      }
      for (const L of hLayers) L.w /= norm;
      w = 1; norm = 0; f = 1 / biome.ridgeScale;
      for (let o = 0; o < 3; o++) {
        rLayers.push({ f, ox: (rng() - 0.5) * 500, oz: (rng() - 0.5) * 500, w });
        norm += w; w *= 0.5; f *= 2.11;
      }
      for (const L of rLayers) L.w /= norm;
    }
    const fieldCx = (minX + maxX) / 2, fieldCz = (minZ + maxZ) / 2;
    const slopeAngle = rng() * TAU;
    const slopeX = Math.cos(slopeAngle) / Math.max((maxX - minX) * 0.5, 1);
    const slopeZ = Math.sin(slopeAngle) / Math.max((maxZ - minZ) * 0.5, 1);
    const biomeDeltaAt = (x, z) => {
      let h = 0, r = 0;
      for (let i = 0; i < hLayers.length; i++) {
        const L = hLayers[i];
        h += (noise(x * L.f + L.ox, z * L.f + L.oz) * 2 - 1) * L.w;
      }
      for (let i = 0; i < rLayers.length; i++) {
        const L = rLayers[i];
        const n = noise(x * L.f + L.ox + 137.2, z * L.f + L.oz - 71.9) * 2 - 1;
        r += ((1 - Math.abs(n)) * 2 - 1) * L.w;
      }
      const slope = (x - fieldCx) * slopeX + (z - fieldCz) * slopeZ;
      const v = h * (1 - biome.ridgeMix) + r * biome.ridgeMix + slope * biome.slopeBias;
      return clamp(v * biome.gain, -1, 1) * biome.amp;
    };

    const heights = new Float32Array(totalVerts);
    const colors = withColors ? new Float32Array(totalVerts * 3) : null;
    const deltaField = withColors ? new Float32Array(totalVerts) : null;
    const vergeField = withColors ? new Float32Array(totalVerts) : null;
    for (let iz = 0; iz < nz; iz++) {
      const z = zs[iz];
      for (let ix = 0; ix < nx; ix++) {
        const idx = iz * nx + ix;
        const x = xs[ix];
        const j = nearest[idx];
        const sY = j >= 0 ? tsY[j] : 0;
        const half = j >= 0 ? tsHalf[j] : halfWidth;
        const dist = Math.sqrt(bestD2[idx]);
        let delta = biomeDeltaAt(x, z);
        const corridorEdge = half + 4.5;
        const transitionEdge = half + 24;
        // On coarse grids a single cell can straddle the whole road. Positive
        // hillsides are held back until beyond one cell diagonal so the
        // heightfield mesh never bridges over/clips through the asphalt;
        // negative valleys/cuttings can fall away from the road immediately.
        if (delta > 0) {
          const hillSafe = transitionEdge + cellDiag * 0.35;
          const hillRamp = Math.max(36, cellDiag * 0.9);
          const g = clamp((dist - hillSafe) / hillRamp, 0, 1);
          if (g < 1) delta *= g * g * (3 - 2 * g);
        }
        let h;
        if (dist <= corridorEdge) h = sY - 0.14;
        else if (dist < transitionEdge) {
          const t = clamp((dist - corridorEdge) / Math.max(transitionEdge - corridorEdge, 1e-6), 0, 1);
          const w = t * t * (3 - 2 * t);
          h = lerp(sY - 0.14, sY + delta, w);
        } else h = sY + delta;
        heights[idx] = Number.isFinite(h) ? h : 0;
        if (withColors) {
          deltaField[idx] = Number.isFinite(delta) ? delta / biome.amp : 0;
          const u = clamp(Math.max(0, dist - corridorEdge) / 28, 0, 1);
          vergeField[idx] = 1 - u * u * (3 - 2 * u);
        }
      }
    }

    // Road-clearance constraint pass: lower grid corners whose interpolated
    // surface would rise above a road branch (coarse cells straddling the
    // asphalt, tight hairpins / adjacent sections at different elevations).
    // Heights only ever decrease so one sequential pass over dense road
    // points leaves every touched point at least 0.16 m below the road top.
    {
      const limitOffset = nx < 168 ? 0.18 : 0.14;
      const clampWeighted = (i0, w0, i1, w1, i2, w2, i3, w3, limit) => {
        const h = heights[i0] * w0 + heights[i1] * w1 + heights[i2] * w2 + heights[i3] * w3;
        const excess = h - limit;
        if (!(excess > 1e-4)) return;
        const ws = w0 * w0 + w1 * w1 + w2 * w2 + w3 * w3;
        if (!(ws > 1e-9)) return;
        if (w0) heights[i0] -= excess * w0 / ws;
        if (w1) heights[i1] -= excess * w1 / ws;
        if (w2) heights[i2] -= excess * w2 / ws;
        if (w3) heights[i3] -= excess * w3 / ws;
      };
      const clampPoint = (x, z, sy) => {
        const gx = clamp((x - minX) / dx, 0, nx - 1.0001);
        const gz = clamp((z - minZ) / dz, 0, nz - 1.0001);
        const ix = Math.floor(gx), iz = Math.floor(gz);
        const tx = gx - ix, tz = gz - iz;
        const i00 = iz * nx + ix, i10 = i00 + 1, i01 = i00 + nx, i11 = i01 + 1;
        const limit = sy - limitOffset;
        clampWeighted(i00, (1 - tx) * (1 - tz), i10, tx * (1 - tz), i01, (1 - tx) * tz, i11, tx * tz, limit);
        if (tx + tz <= 1) clampWeighted(i00, 1 - tx - tz, i10, tx, i01, tz, i11, 0, limit);
        else clampWeighted(i00, 0, i10, 1 - tz, i01, 1 - tx, i11, tx + tz - 1, limit);
      };
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        clampPoint(s.x, s.z, s.y);
        clampPoint(s.x + s.rx * s.halfWidth, s.z + s.rz * s.halfWidth, s.y);
        clampPoint(s.x - s.rx * s.halfWidth, s.z - s.rz * s.halfWidth, s.y);
        const hw = s.halfWidth * 0.5;
        clampPoint(s.x + s.rx * hw, s.z + s.rz * hw, s.y);
        clampPoint(s.x - s.rx * hw, s.z - s.rz * hw, s.y);
        const inPitZone = signedDs(s.progress) >= PIT_DS_MIN && signedDs(s.progress) <= PIT_DS_MAX;
        const nextS = samples[(i + 1) % n];
        if (s.isCorner || nextS.isCorner) {
          const apronOuter = s.halfWidth + kerbW + APRON_W;
          for (const side of [-1, 1]) {
            if (side === pitSide && inPitZone) continue;
            clampPoint(s.x + s.rx * side * apronOuter, s.z + s.rz * side * apronOuter, s.y + 0.02);
          }
        }
        if (s.gravelSide !== 0 && !(s.gravelSide === pitSide && inPitZone)) {
          const gIn = s.halfWidth + kerbW + APRON_W;
          const gMid = s.halfWidth + (kerbW + APRON_W + GRAVEL_W) * 0.5;
          const gOut = s.halfWidth + GRAVEL_W;
          clampPoint(s.x + s.rx * s.gravelSide * gIn, s.z + s.rz * s.gravelSide * gIn, s.y + 0.01);
          clampPoint(s.x + s.rx * s.gravelSide * gMid, s.z + s.rz * s.gravelSide * gMid, s.y + 0.01);
          clampPoint(s.x + s.rx * s.gravelSide * gOut, s.z + s.rz * s.gravelSide * gOut, s.y + 0.01);
        }
      }
      const pitMid = (pitLat0 + pitLat1) / 2;
      const pitHalfLat = Math.abs(pitLat1 - pitLat0) / 2;
      for (let k = 0; k < pitOrdered.length; k++) {
        const s = samples[pitOrdered[k]];
        clampPoint(s.x + s.rx * pitMid, s.z + s.rz * pitMid, s.y);
        clampPoint(s.x + s.rx * (pitMid - pitHalfLat), s.z + s.rz * (pitMid - pitHalfLat), s.y);
        clampPoint(s.x + s.rx * (pitMid + pitHalfLat), s.z + s.rz * (pitMid + pitHalfLat), s.y);
      }
    }

    if (withColors) {
      let hMin = Infinity, hMax = -Infinity;
      for (let i = 0; i < totalVerts; i++) {
        const h = heights[i];
        if (h < hMin) hMin = h;
        if (h > hMax) hMax = h;
      }
      const hRange = Math.max(hMax - hMin, 1e-3);
      const pal = {};
      for (const key of ['low', 'mid', 'high', 'ridge', 'dry', 'verge', 'rock']) {
        pal[key] = new THREE.Color(biome.palette[key]);
      }
      const tmp = new THREE.Color();
      const smooth01 = (t) => {
        const c = clamp(t, 0, 1);
        return c * c * (3 - 2 * c);
      };
      for (let iz = 0; iz < nz; iz++) {
        for (let ix = 0; ix < nx; ix++) {
          const idx = iz * nx + ix;
          const h = heights[idx];
          const iL = ix > 0 ? idx - 1 : idx;
          const iR = ix < nx - 1 ? idx + 1 : idx;
          const iU = iz > 0 ? idx - nx : idx;
          const iD = iz < nz - 1 ? idx + nx : idx;
          const sx = (heights[iR] - heights[iL])
            / (Math.max(1, (ix > 0 ? 1 : 0) + (ix < nx - 1 ? 1 : 0)) * dx);
          const sz = (heights[iD] - heights[iU])
            / (Math.max(1, (iz > 0 ? 1 : 0) + (iz < nz - 1 ? 1 : 0)) * dz);
          const slope = Math.hypot(sx, sz);
          const dn = clamp(deltaField[idx] * 0.5 + 0.5, 0, 1);
          const altT = clamp((h - hMin) / hRange, 0, 1);
          tmp.copy(pal.low).lerp(pal.mid, smooth01(dn * 1.25));
          tmp.lerp(pal.high, smooth01(altT * 0.65 + Math.max(0, dn - 0.5) * 0.7) * 0.6);
          tmp.lerp(pal.ridge, smooth01((dn - 0.58) / 0.42) * 0.42);
          tmp.lerp(pal.dry, smooth01((altT - 0.55) / 0.45) * 0.22);
          tmp.lerp(pal.rock, smooth01((slope - 0.24) / 0.55) * 0.5);
          tmp.lerp(pal.verge, vergeField[idx] * 0.55);
          const shade = 1 - clamp(slope * 0.16, 0, 0.18);
          const grain = 0.94 + ((latticeHash(ix, iz, seed) & 1023) / 1023) * 0.10;
          tmp.multiplyScalar(shade * grain);
          colors[idx * 3] = clamp(tmp.r, 0, 1);
          colors[idx * 3 + 1] = clamp(tmp.g, 0, 1);
          colors[idx * 3 + 2] = clamp(tmp.b, 0, 1);
        }
      }
    }

    return {
      heights, minX, maxX, minZ, maxZ, nx, nz, dx, dz, cellDiag,
      biome, colors,
    };
  }

  // --- Geometry --------------------------------------------------------------
  const group = new THREE.Group();
  group.name = `track:${trackDef.id || trackDef.name || 'circuit'}`;
  group.userData.startLights = [];
  let disposed = false;
  let idealLineMesh = null;
  let ownedTextures = [];
  const disposedTextures = new Set();
  const materials = {};
  const roadMeshes = [];

  function disposeTextureOnce(t) {
    if (!t || typeof t.dispose !== 'function' || disposedTextures.has(t)) return;
    disposedTextures.add(t);
    t.dispose();
  }

  if (opts.geometry !== false) buildGeometry();

  function buildGeometry() {
    const palette = trackPalette(trackDef);
    const tex = buildTextures(quality, trackDef.name, palette);
    // Collect every canvas texture built above (including ones that may stay
    // unattached on low quality) so dispose() releases each of them once.
    {
      const seen = new Set();
      const collect = (obj) => {
        if (!obj || typeof obj !== 'object' || seen.has(obj)) return;
        seen.add(obj);
        if (typeof obj.dispose === 'function' && obj.isTexture) { ownedTextures.push(obj); return; }
        if (Array.isArray(obj)) { for (const v of obj) collect(v); return; }
        if (obj.isTexture) return;
        for (const key of Object.keys(obj)) collect(obj[key]);
      };
      collect(tex);
    }
    const aniso = quality === 0 ? 2 : quality === 1 ? 4 : 8;
    const pbr = { asphalt: safeTextureSet('asphalt'), grass: safeTextureSet('grass'), gravel: safeTextureSet('gravel') };
    const std = (params) => new THREE.MeshStandardMaterial(params);
    const flat = (params) => new THREE.MeshStandardMaterial({
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...params,
    });

    const terrainMinX = terrainField.minX, terrainMaxX = terrainField.maxX;
    const terrainMinZ = terrainField.minZ, terrainMaxZ = terrainField.maxZ;
    const terrainSpanX = terrainMaxX - terrainMinX;
    const terrainSpanZ = terrainMaxZ - terrainMinZ;

    const matAsphalt = flat({ map: tex.asphalt, color: tex.asphalt ? 0xffffff : 0x333336, roughness: 0.94, name: 'trackAsphalt' });
    matAsphalt.userData.isRoad = true;
    // Road ribbon u spans the width (0..1) and v repeats every 12 m.
    // Tile the 1024px asphalt ~4 m across and ~4 m along (repeat.y = 12/4).
    if (applyPbrSet(matAsphalt, pbr.asphalt, {
      repeatX: Math.max(1, Math.round(width / 4)), repeatY: 3, aniso, normal: 0.65, roughness: 0.92,
    }) && tex.asphalt) disposeTextureOnce(tex.asphalt);
    materials.asphalt = matAsphalt;
    const matKerb = flat({ map: tex.kerb, color: tex.kerb ? 0xffffff : 0xc0272d, roughness: 0.85 });
    const matApron = flat({ map: tex.apron, color: tex.apron ? 0xffffff : 0x1e7a46, roughness: 0.92 });
    const matPit = flat({ map: tex.concrete, color: tex.concrete ? 0xffffff : 0xa9a9a2, roughness: 0.95 });
    const matGrass = std({
      map: tex.grass, color: tex.grass ? 0xffffff : 0x4a7a34, roughness: 1, vertexColors: true, name: 'trackTerrain',
    });
    const GRASS_TILE_M = 6.5; // ~6.5 m per grass texture tile reads detailed from the chase camera
    if (applyPbrSet(matGrass, pbr.grass, {
      repeatX: terrainSpanX / GRASS_TILE_M, repeatY: terrainSpanZ / GRASS_TILE_M,
      aniso, normal: 0.85, roughness: 1,
    })) {
      if (tex.grass) disposeTextureOnce(tex.grass);
    } else if (tex.grass) {
      tex.grass.repeat.set(terrainSpanX / 22, terrainSpanZ / 22);
    }
    if (terrainField.biome?.tint) matGrass.color.set(terrainField.biome.tint);
    matGrass.userData.biome = terrainField.biome?.key || 'default';
    materials.terrain = matGrass;
    const matGravel = flat({ map: tex.gravel, color: tex.gravel ? 0xffffff : 0xb39a72, roughness: 1 });
    // Gravel UVs are already in metres/8, so a 1.5x repeat gives ~5.3 m tiles.
    if (applyPbrSet(matGravel, pbr.gravel, {
      repeatX: 1.5, repeatY: 1.5, aniso, normal: 0.9, roughness: 1,
    }) && tex.gravel) disposeTextureOnce(tex.gravel);
    const matWhite = flat({ color: 0xececea, roughness: 0.8 });
    const matEdgeLine = new THREE.MeshStandardMaterial({
      color: 0xf2f1eb, roughness: 0.78, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      name: 'trackEdgeLine',
    });
    const matArmco = std({ map: tex.armco, color: tex.armco ? 0xffffff : 0x9aa0a4, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide });
    const matConcrete = std({ color: 0xb9b7b0, roughness: 0.95, side: THREE.DoubleSide });
    const matDark = std({ color: 0x1c1e22, roughness: 0.7, metalness: 0.3 });
    const matSteel = std({ color: 0x8b9096, roughness: 0.45, metalness: 0.6 });

    const addMesh = (geo, mat, { y = 0, receive = true, cast = false } = {}) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = y;
      mesh.receiveShadow = receive;
      mesh.castShadow = cast;
      group.add(mesh);
      return mesh;
    };
    const addRoadMesh = (geo, { y }) => {
      const mesh = addMesh(geo, matAsphalt, { y });
      mesh.userData.isRoad = true;
      roadMeshes.push(mesh);
      return mesh;
    };
    // Edge points of a ribbon at lateral offsets [latL, latR] for sample i.
    const edge = (s, latL, latR, v, uMetres = false) => ({
      lx: s.x + s.rx * latL, lz: s.z + s.rz * latL,
      rx: s.x + s.rx * latR, rz: s.z + s.rz * latR,
      ly: s.y, ry: s.y, // ribbon follows centreline elevation (no banking)
      v, uL: uMetres ? latL / 8 : 0, uR: uMetres ? latR / 8 : 1,
    });

    // Sculpted terrain heightfield: one continuous vertex-coloured mesh from
    // the stored grid (circuit bbox + 650 m margin), with tiled grass PBR and
    // biome palette. Replaces the old flat plane + 6 m cliff skirt.
    {
      const f = terrainField;
      const N = f.nx * f.nz;
      const pos = new Float32Array(N * 3);
      const uv = new Float32Array(N * 2);
      for (let iz = 0; iz < f.nz; iz++) {
        for (let ix = 0; ix < f.nx; ix++) {
          const i = iz * f.nx + ix;
          pos[i * 3] = f.minX + ix * f.dx;
          pos[i * 3 + 1] = f.heights[i];
          pos[i * 3 + 2] = f.minZ + iz * f.dz;
          uv[i * 2] = ix / (f.nx - 1);
          uv[i * 2 + 1] = iz / (f.nz - 1);
        }
      }
      const index = new Uint32Array((f.nx - 1) * (f.nz - 1) * 6);
      let ii = 0;
      for (let iz = 0; iz < f.nz - 1; iz++) {
        for (let ix = 0; ix < f.nx - 1; ix++) {
          const a = iz * f.nx + ix;
          const b = a + 1;
          const c = a + f.nx;
          const d = c + 1;
          index[ii++] = a; index[ii++] = c; index[ii++] = b;
          index[ii++] = b; index[ii++] = c; index[ii++] = d;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(f.colors, 3));
      geo.setIndex(new THREE.BufferAttribute(index, 1));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      const terrain = addMesh(geo, matGrass);
      terrain.name = 'terrain';
      terrain.receiveShadow = true;
      terrain.castShadow = false;
      terrain.userData.terrain = true;
    }

    // Asphalt ribbon (closed; v repeats every 12 m). Per-sample local
    // half width, so chicane pinches / entry flares show in the mesh.
    // Ribbon Y follows samples[].y (edge ly/ry): the road mesh, kerbs,
    // barriers and markings all climb. Cars/camera/physics consuming y is
    // the game layer's job — see qa/round2/tracks/REPORT-spa-elev.md.
    addRoadMesh(
      ribbonGeometry(samples.map((s, i) => edge(s, -s.halfWidth, s.halfWidth, (i * spacing) / 12)), 0.02, true),
      { y: 0 },
    );

    // FIA white track-edge boundary lines: continuous 0.14 m ribbons along
    // +/- (halfWidth - 0.12), lifted 0.018 m above the asphalt, with a clean
    // break where the pit lane replaces the edge on the pit side.
    {
      const edgeRuns = [];
      const lineHalf = 0.07;
      for (const side of [-1, 1]) {
        let run = [];
        const flush = () => {
          if (run.length > 1) edgeRuns.push(run);
          run = [];
        };
        for (let i = 0; i <= n; i++) {
          const s = samples[i % n];
          const ds = signedDs(s.progress);
          if (side === pitSide && inPitSpan(ds)) { flush(); continue; }
          const latC = side * (s.halfWidth - 0.12);
          const la = latC - lineHalf, lb = latC + lineHalf;
          run.push({
            lx: s.x + s.rx * la, lz: s.z + s.rz * la,
            rx: s.x + s.rx * lb, rz: s.z + s.rz * lb,
            ly: s.y, ry: s.y, v: (i * spacing) / 4,
          });
        }
        flush();
      }
      if (edgeRuns.length) {
        const mesh = addMesh(ribbonRunsGeometry(edgeRuns, 0.02 + 0.018), matEdgeLine);
        mesh.name = 'trackEdgeLines';
        mesh.userData.roadMarking = 'edgeLine';
      }
    }

    // Rubbered racing groove following the racing line: ~2 m wide, dark warm
    // charcoal, alpha-faded on straights and through the pit-lane span.
    {
      const grooveGeo = racingGrooveGeometry(racingLine, samples, spacing, signedDs, inPitSpan);
      if (grooveGeo) {
        const grooveMat = new THREE.MeshBasicMaterial({
          color: 0x161618,
          vertexColors: true,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          side: THREE.DoubleSide,
          toneMapped: false,
          name: 'trackRacingGroove',
        });
        const groove = new THREE.Mesh(grooveGeo, grooveMat);
        groove.name = 'racingGroove';
        groove.renderOrder = 1;
        groove.castShadow = false;
        groove.receiveShadow = false;
        groove.userData.noShadow = true;
        groove.userData.roadMarking = 'racingGroove';
        group.add(groove);
      }
    }

    // Ideal racing line ribbon (single closed vertex-coloured strip, lifted
    // slightly above the asphalt, visible only when the assist is enabled).
    idealLineMesh = new THREE.Mesh(
      idealLineGeometry(samples, racingLine, spacing),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
        toneMapped: false,
        name: 'trackIdealLine',
      }),
    );
    idealLineMesh.name = 'idealLine';
    idealLineMesh.visible = Boolean(opts.idealLine);
    idealLineMesh.userData.noShadow = true;
    idealLineMesh.renderOrder = 2;
    idealLineMesh.castShadow = false;
    idealLineMesh.receiveShadow = false;
    group.add(idealLineMesh);

    // Kerbs + gravel traps: segmented quads only where the flags say so.
    const kerbSoup = new QuadSoup();
    const kerbExitSoup = new QuadSoup(); // Monza tricolore outside/exit kerbs
    const apronSoup = new QuadSoup();
    const gravelSoup = new QuadSoup();
    for (let i = 0; i < n; i++) {
      const a = samples[i], b = samples[(i + 1) % n];
      const v0 = (i * spacing) / 4, v1 = ((i + 1) * spacing) / 4;
      const inPitZone = signedDs(a.progress) >= PIT_DS_MIN && signedDs(a.progress) <= PIT_DS_MAX;
      if (a.isCorner || b.isCorner) {
        for (const side of [-1, 1]) {
          if (side === pitSide && inPitZone) continue; // pit lane replaces that kerb
          const l0a = side * a.halfWidth, l1a = side * (a.halfWidth + kerbW);
          const l0b = side * b.halfWidth, l1b = side * (b.halfWidth + kerbW);
          // Reverse corner order on the left so the quad faces up on both sides.
          const kc = [
            [a.x + a.rx * l0a, a.z + a.rz * l0a], [b.x + b.rx * l0b, b.z + b.rz * l0b],
            [b.x + b.rx * l1b, b.z + b.rz * l1b], [a.x + a.rx * l1a, a.z + a.rz * l1a],
          ];
          const ku = [[0, v0], [0, v1], [1, v1], [1, v0]];
          // Flat kerb profile 0.02 -> 0.05 m (FIA build-spec, recon
          // gap-monza-spa §3; was 0.03 -> 0.09, too tall).
          const ky = [0.02 + a.y, 0.02 + b.y, 0.05 + b.y, 0.05 + a.y];
          if (side < 0) { kc.reverse(); ku.reverse(); ky.reverse(); }
          // Outside of the turn = exit kerb: tricolore at Monza.
          const outside = Math.sign(a.curvature || 1) === -side;
          const soup = (palette.tricoloreExit && outside) ? kerbExitSoup : kerbSoup;
          soup.quad(
            kc[0][0], ky[0], kc[0][1], kc[1][0], ky[1], kc[1][1],
            kc[2][0], ky[2], kc[2][1], kc[3][0], ky[3], kc[3][1], ku,
          );
          // Green apron strip beyond the kerb.
          const a0a = side * (a.halfWidth + kerbW), a1a = side * (a.halfWidth + kerbW + APRON_W);
          const a0b = side * (b.halfWidth + kerbW), a1b = side * (b.halfWidth + kerbW + APRON_W);
          const ac = [
            [a.x + a.rx * a0a, a.z + a.rz * a0a], [b.x + b.rx * a0b, b.z + b.rz * a0b],
            [b.x + b.rx * a1b, b.z + b.rz * a1b], [a.x + a.rx * a1a, a.z + a.rz * a1a],
          ];
          const au = [[0, v0], [0, v1], [1, v1], [1, v0]];
          const ay = [a.y + 0.028, b.y + 0.028, b.y + 0.028, a.y + 0.028];
          if (side < 0) { ac.reverse(); au.reverse(); ay.reverse(); }
          apronSoup.quad(
            ac[0][0], ay[0], ac[0][1], ac[1][0], ay[1], ac[1][1],
            ac[2][0], ay[2], ac[2][1], ac[3][0], ay[3], ac[3][1], au,
          );
        }
      }
      if (a.gravelSide !== 0 && !(a.gravelSide === pitSide && inPitZone)) {
        const side = a.gravelSide;
        const l0a = side * (a.halfWidth + kerbW + APRON_W), l1a = side * (a.halfWidth + GRAVEL_W);
        const l0b = side * (b.halfWidth + kerbW + APRON_W), l1b = side * (b.halfWidth + GRAVEL_W);
        const gv0 = (i * spacing) / 8, gv1 = ((i + 1) * spacing) / 8;
        const gc = [
          [a.x + a.rx * l0a, a.z + a.rz * l0a], [b.x + b.rx * l0b, b.z + b.rz * l0b],
          [b.x + b.rx * l1b, b.z + b.rz * l1b], [a.x + a.rx * l1a, a.z + a.rz * l1a],
        ];
        const gu = [[l0a / 8, gv0], [l0b / 8, gv1], [l1b / 8, gv1], [l1a / 8, gv0]];
        const gy = [a.y + 0.012, b.y + 0.012, b.y + 0.012, a.y + 0.012];
        if (side < 0) { gc.reverse(); gu.reverse(); gy.reverse(); }
        gravelSoup.quad(
          gc[0][0], gy[0], gc[0][1], gc[1][0], gy[1], gc[1][1],
          gc[2][0], gy[2], gc[2][1], gc[3][0], gy[3], gc[3][1], gu,
        );
      }
    }
    if (!kerbSoup.empty) addMesh(kerbSoup.build(), matKerb);
    if (!kerbExitSoup.empty) {
      addMesh(kerbExitSoup.build(),
        flat({ map: tex.kerbExit, color: tex.kerbExit ? 0xffffff : 0x009246, roughness: 0.85 }));
    }
    if (!apronSoup.empty) addMesh(apronSoup.build(), matApron);
    if (!gravelSoup.empty) addMesh(gravelSoup.build(), matGravel);

    // Pit lane ribbon (pitOrdered is computed near the top of buildTrack,
    // ordered from PIT_DS_MIN up through 0 to PIT_DS_MAX).
    if (pitOrdered.length > 1) {
      addMesh(
        ribbonGeometry(pitOrdered.map((i, k) => edge(samples[i], Math.min(pitLat0, pitLat1), Math.max(pitLat0, pitLat1), (k * spacing) / 12)), 0.025),
        matPit,
      );
      // White pit-entry line + pit wall with a cap.
      addMesh(
        ribbonGeometry(pitOrdered.map((i, k) => edge(samples[i], Math.min(pitLat0 - pitSide * 0.18, pitLat0), Math.max(pitLat0 - pitSide * 0.18, pitLat0), k)), 0.04),
        matWhite,
      );
      const wallPts = pitOrdered.map((i, k) => {
        const s = samples[i], lat = pitLat1 + pitSide * 0.7;
        return { x: s.x + s.rx * lat, z: s.z + s.rz * lat, y: s.y, v: k * spacing };
      });
      addMesh(wallGeometry(wallPts, 0, 0.95), matConcrete, { cast: quality > 0 });
      addMesh(
        ribbonGeometry(pitOrdered.map((i, k) => edge(samples[i], Math.min(pitLat1 + pitSide * 0.45, pitLat1 + pitSide * 0.95), Math.max(pitLat1 + pitSide * 0.45, pitLat1 + pitSide * 0.95), k)), 0.95),
        matConcrete,
      );
      // Red/white nose caps on both wall ends + catch fence above the wall.
      const noseMats = [std({ color: 0xc1272d, roughness: 0.8 }), matWhite];
      [pitOrdered[0], pitOrdered[pitOrdered.length - 1]].forEach((i, e) => {
        const s = samples[i], lat = pitLat1 + pitSide * 0.7;
        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.98, 1.6), noseMats[e]);
        nose.position.set(s.x + s.rx * lat, s.y + 0.49, s.z + s.rz * lat);
        nose.rotation.y = -s.heading;
        group.add(nose);
      });
      if (quality > 0 && tex.fence) {
        const fenceMat = new THREE.MeshStandardMaterial({
          map: tex.fence, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide,
          roughness: 0.6, metalness: 0.4, depthWrite: false,
        });
        const fencePts = pitOrdered.map((i, k) => {
          const s = samples[i], lat = pitLat1 + pitSide * 0.85;
          return { x: s.x + s.rx * lat, z: s.z + s.rz * lat, y: s.y, v: (k * spacing) / 3 };
        });
        addMesh(wallGeometry(fencePts, 0.95, 3.6), fenceMat, { receive: false });
      }
      // Pit-entry/exit blend lines: diagonal white strips rejoining the track.
      const blendSoup = new QuadSoup();
      for (const [ds0, ds1] of [[PIT_DS_MIN - 55, PIT_DS_MIN], [PIT_DS_MAX, PIT_DS_MAX + 55]]) {
        const steps = 14;
        for (let k = 0; k < steps; k++) {
          const t0 = k / steps, t1 = (k + 1) / steps;
          const p0 = pointAt((ds0 + (ds1 - ds0) * t0) / lengthM, lerp(pitSide * (pitHalf + 0.3), pitLat0, ds0 < 0 ? t0 : 1 - t0));
          const p1 = pointAt((ds0 + (ds1 - ds0) * t1) / lengthM, lerp(pitSide * (pitHalf + 0.3), pitLat0, ds0 < 0 ? t1 : 1 - t1));
          const rx0 = Math.cos(p0.heading), rz0 = Math.sin(p0.heading);
          const rx1 = Math.cos(p1.heading), rz1 = Math.sin(p1.heading);
          blendSoup.quad(
            p0.x - rx0 * 0.15, p0.y + 0.04, p0.z - rz0 * 0.15, p1.x - rx1 * 0.15, p1.y + 0.04, p1.z - rz1 * 0.15,
            p1.x + rx1 * 0.15, p1.y + 0.04, p1.z + rz1 * 0.15, p0.x + rx0 * 0.15, p0.y + 0.04, p0.z + rz0 * 0.15,
          );
        }
      }
      addMesh(blendSoup.build(), matWhite);
    }

    // Start/finish checker + grid slot markings + pit box marking.
    const start = pointAt(0);
    const sfx = Math.sin(start.heading), sfz = -Math.cos(start.heading);
    const srx = Math.cos(start.heading), srz = Math.sin(start.heading);
    const checkerSoup = new QuadSoup();
    checkerSoup.flatRect(start.x, start.z, sfx, sfz, srx, srz, 1.6, halfWidth,
      start.y + 0.045, [Math.max(2, Math.round(width / 1.4)), 1], start.grade);
    addMesh(checkerSoup.build(),
      flat({ map: tex.checker, color: tex.checker ? 0xffffff : 0x222222, roughness: 0.85 }));

    const markSoup = new QuadSoup();
    const outline = (cx, cy, cz, heading, grade, hl, hw) => {
      const fx = Math.sin(heading), fz = -Math.cos(heading);
      const rx = Math.cos(heading), rz = Math.sin(heading);
      const t = 0.09; // half thickness of the painted line
      markSoup.flatRect(cx + fx * hl, cz + fz * hl, fx, fz, rx, rz, t, hw, cy + grade * hl + 0.045, null, grade);
      markSoup.flatRect(cx - fx * hl, cz - fz * hl, fx, fz, rx, rz, t, hw, cy - grade * hl + 0.045, null, grade);
      markSoup.flatRect(cx + rx * hw, cz + rz * hw, fx, fz, rx, rz, hl, t, cy + 0.045, null, grade);
      markSoup.flatRect(cx - rx * hw, cz - rz * hw, fx, fz, rx, rz, hl, t, cy + 0.045, null, grade);
    };
    for (const slot of gridSlots(20)) outline(slot.x, slot.y, slot.z, slot.heading, slot.grade, 2.6, 1.35);
    // Row of pit boxes along the working lane.
    for (let ds = -90; ds <= 90; ds += 15) {
      const pb = pointAt(ds / lengthM, (pitLat0 + pitLat1) / 2 + pitSide * 1.6);
      outline(pb.x, pb.y, pb.z, pb.heading, pb.grade, 3.4, 1.7);
    }
    outline(pitBox.x, pitBox.y, pitBox.z, pitBox.heading, pitBox.grade, 3.4, 1.7);
    addMesh(markSoup.build(), matWhite);

    // Armco barriers both sides at barrierLateral (gap on the pit side).
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        const ds = signedDs(s.progress);
        if (side === pitSide && ds >= PIT_DS_MIN - 6 && ds <= PIT_DS_MAX + 6) {
          if (pts.length > 1) addMesh(wallGeometry(pts, 0.12, 0.92), matArmco);
          pts.length = 0;
          continue;
        }
        pts.push({ x: s.x + s.rx * side * barrierLateral, z: s.z + s.rz * side * barrierLateral, y: s.y, v: (i * spacing) / 8 });
      }
      if (pts.length > 1) {
        // Non-pit side is a closed loop; the pit side remainder is one open run.
        addMesh(wallGeometry(pts, 0.12, 0.92, side !== pitSide), matArmco);
      }
    }

    // Barrier posts (instanced) + tyre stacks on corner outsides (instanced).
    const dummy = new THREE.Object3D();
    const postStep = quality === 0 ? 4 : 2; // every ~16 m / ~8 m
    const postMats = [];
    for (let i = 0; i < n; i += postStep) {
      const s = samples[i], ds = signedDs(s.progress);
      for (const side of [-1, 1]) {
        if (side === pitSide && inPitSpan(ds)) continue;
        const lat = side * (barrierLateral + 0.35);
        postMats.push([s.x + s.rx * lat, s.y, s.z + s.rz * lat, s.heading]);
      }
    }
    if (postMats.length) {
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.95, 0.18), matSteel, postMats.length);
      postMats.forEach(([x, y, z, h], i) => {
        dummy.position.set(x, y + 0.47, z); dummy.rotation.set(0, -h, 0); dummy.scale.set(1, 1, 1);
        dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix);
      });
      posts.instanceMatrix.needsUpdate = true;
      group.add(posts);
    }

    const tyreStep = quality === 0 ? 2 : 1;
    const tyreMats = [];
    for (let i = 0; i < n; i += tyreStep) {
      const s = samples[i];
      if (!s.isCorner) continue;
      const ds = signedDs(s.progress);
      // Outside of the turn, plus the inside of very tight corners.
      const sides = [s.gravelSide || -Math.sign(s.curvature || 1)];
      if (Math.abs(s.curvature) > 0.025) sides.push(-sides[0]);
      for (const side of sides) {
        if (side === pitSide && inPitSpan(ds)) continue;
        const lat = side * (barrierLateral - 0.85);
        tyreMats.push([s.x + s.rx * lat, s.y, s.z + s.rz * lat, s.heading]);
      }
    }
    if (tyreMats.length) {
      const seg = quality === 0 ? 8 : 12;
      const tyres = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.6, 0.66, 1.05, seg),
        std({ map: tex.tyre, color: tex.tyre ? 0xffffff : 0x24262a, roughness: 0.95 }), tyreMats.length);
      tyreMats.forEach(([x, y, z, h], i) => {
        // Elongated along the track so stacks read as a continuous tyre wall.
        dummy.position.set(x, y + 0.52, z); dummy.rotation.set(0, -h, 0); dummy.scale.set(1, 1, 3.1);
        dummy.updateMatrix(); tyres.setMatrixAt(i, dummy.matrix);
      });
      tyres.instanceMatrix.needsUpdate = true;
      tyres.castShadow = quality > 0;
      tyres.receiveShadow = true;
      group.add(tyres);
    }

    // Sausage kerbs: low domes inside tight apexes (R < ~85 m), on the kerb.
    // Only where the circuit palette defines them (Monza historic; Spa/Brands none).
    const sausageMats = [];
    // Monza AC-era sausages only at Rettifilo/Roggia/Ascari apexes, never
    // Lesmo/Parabolica (removed there long before; recon deep file).
    const sausageAt = palette.sausageCorners
      ? (trackDef.corners || []).filter((c) => palette.sausageCorners.test(c.name || ''))
          .map((c) => c.progress)
      : null;
    for (let i = 0; palette.sausage.length && i < n; i += 2) {
      const s = samples[i];
      if (Math.abs(s.curvature) < 0.012) continue;
      if (sausageAt && !sausageAt.some((p) => {
        const d = Math.abs(s.progress - p); return Math.min(d, 1 - d) * lengthM < 85;
      })) continue;
      const side = Math.sign(s.curvature); // inside of the turn
      const ds = signedDs(s.progress);
      if (side === pitSide && inPitSpan(ds)) continue;
      const lat = side * (s.halfWidth + kerbW / 2); // centred on the kerb
      sausageMats.push([s.x + s.rx * lat, s.y, s.z + s.rz * lat, s.heading]);
    }
    if (sausageMats.length) {
      const sausages = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.55, quality === 0 ? 8 : 12, 8),
        std({ color: 0xffffff, roughness: 0.8 }), sausageMats.length);
      const cols = palette.sausage.map((c) => new THREE.Color(c));
      sausageMats.forEach(([x, y, z, h], i) => {
        dummy.position.set(x, y + 0.02, z); dummy.rotation.set(0, -h, 0);
        dummy.scale.set(1, 0.22, 2.6); // ~0.12 m high, ~2.9 m long dome
        dummy.updateMatrix(); sausages.setMatrixAt(i, dummy.matrix);
        sausages.setColorAt(i, cols[i % cols.length]);
      });
      sausages.instanceMatrix.needsUpdate = true;
      if (sausages.instanceColor) sausages.instanceColor.needsUpdate = true;
      sausages.receiveShadow = true;
      group.add(sausages);
    }

    // Catch fencing near the start straight (posts + mesh), both sides.
    if (quality > 0 && tex.fence) {
      const fenceMat = new THREE.MeshStandardMaterial({
        map: tex.fence, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide,
        roughness: 0.6, metalness: 0.4, depthWrite: false,
      });
      const fenceIdx = [];
      for (let i = 0; i < n; i++) {
        const ds = signedDs(samples[i].progress);
        if (ds >= -130 && ds <= 90) fenceIdx.push(i);
      }
      fenceIdx.sort((i, j) => signedDs(samples[i].progress) - signedDs(samples[j].progress));
      const fencePostMats = [];
      for (const side of [-1, 1]) {
        const pts = fenceIdx.map((i, k) => {
          const s = samples[i], lat = side * (barrierLateral + 0.6);
          if (k % 3 === 0) fencePostMats.push([s.x + s.rx * lat, s.y, s.z + s.rz * lat, s.heading]);
          return { x: s.x + s.rx * lat, z: s.z + s.rz * lat, y: s.y, v: (k * spacing) / 3 };
        });
        if (pts.length > 1) addMesh(wallGeometry(pts, 0.3, 3.7), fenceMat, { receive: false });
      }
      if (fencePostMats.length) {
        const fp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 3.8, 6), matSteel, fencePostMats.length);
        fencePostMats.forEach(([x, y, z, h], i) => {
          dummy.position.set(x, y + 1.9, z); dummy.rotation.set(0, -h, 0); dummy.scale.set(1, 1, 1);
          dummy.updateMatrix(); fp.setMatrixAt(i, dummy.matrix);
        });
        fp.instanceMatrix.needsUpdate = true;
        group.add(fp);
      }
    }

    buildApexBoards(tex);
    buildGantry(tex, matDark, matSteel);
    // No pit building here: scenery.js buildPitBuilding (profile length,
    // garages + pit kit) is the single pit complex on the pit-lane side.
    // Building both overlapped two blocks at ds~10/ds~26 (dedup, rev12).
    if (quality > 0) buildDistanceBoards(tex, matSteel);
  }

  // Red/white FIA chevron apex boards: instanced signboards along the outside
  // of medium/sharp curvature runs, seated on the terrain heightfield and
  // facing oncoming drivers (yaw = -heading, same convention as braking boards).
  function buildApexBoards(tex) {
    const K_MIN = 0.0065;
    const step = Math.max(1, Math.round(18 / Math.max(spacing, 1)));
    const listL = [], listR = [];
    let runStart = -1;
    for (let i = 0; i <= n; i++) {
      const s = i < n ? samples[i] : null;
      const high = Boolean(s) && Number.isFinite(s.curvature) && Math.abs(s.curvature) >= K_MIN;
      if (high && runStart < 0) runStart = i;
      if (!high && runStart >= 0) {
        const runEnd = i - 1;
        if (runEnd - runStart + 1 >= 2) {
          for (let j = runStart; j <= runEnd; j += step) {
            const sj = samples[j];
            const k = sj.curvature;
            const side = k >= 0 ? -1 : 1;
            const ds = signedDs(sj.progress);
            if (side === pitSide && inPitSpan(ds)) continue;
            const lat = side * (barrierLateral + 1.8);
            const bx = sj.x + sj.rx * lat;
            const bz = sj.z + sj.rz * lat;
            const ty = sampleTerrainHeight(bx, bz);
            if (!Number.isFinite(ty)) continue;
            // Mount above the 0.92 m Armco wall (board bottom ~1.125 m, top ~1.975 m).
            const item = { x: bx, y: ty + 1.55, ty, z: bz, heading: sj.heading };
            if (k >= 0) listR.push(item); else listL.push(item);
          }
        }
        runStart = -1;
      }
    }
    if (!listL.length && !listR.length) return;
    const allBoards = [...listL, ...listR];
    const postGeo = new THREE.BoxGeometry(0.08, 1.55, 0.08);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.65, metalness: 0.55 });
    const postMesh = new THREE.InstancedMesh(postGeo, postMat, allBoards.length * 2);
    postMesh.name = 'apexBoardPosts';
    postMesh.castShadow = quality > 0;
    postMesh.receiveShadow = false;
    {
      const d = new THREE.Object3D();
      let pi = 0;
      for (let i = 0; i < allBoards.length; i++) {
        const b = allBoards[i];
        const cx = Math.cos(b.heading), sz = Math.sin(b.heading);
        for (const off of [-0.72, 0.72]) {
          d.position.set(b.x + cx * off, b.ty + 0.58, b.z - sz * off);
          d.rotation.set(0, -b.heading, 0);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          postMesh.setMatrixAt(pi++, d.matrix);
        }
      }
      postMesh.instanceMatrix.needsUpdate = true;
      if (typeof postMesh.computeBoundingSphere === 'function') {
        try { postMesh.computeBoundingSphere(); } catch { /* optional */ }
      }
      postMesh.userData.roadMarking = 'apexBoards';
      group.add(postMesh);
    }
    const geo = new THREE.PlaneGeometry(2.25, 0.85);
    const mkMat = (map, fallback) => new THREE.MeshStandardMaterial({
      map: map || null, color: map ? 0xffffff : fallback, roughness: 0.72, metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const addInstances = (list, map, fallback, name) => {
      if (!list.length) return;
      const mat = mkMat(map, fallback);
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.name = name;
      mesh.castShadow = quality > 0;
      mesh.receiveShadow = false;
      const d = new THREE.Object3D();
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        d.position.set(b.x, b.y, b.z);
        d.rotation.set(0, -b.heading, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        mesh.setMatrixAt(i, d.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (typeof mesh.computeBoundingSphere === 'function') {
        try { mesh.computeBoundingSphere(); } catch { /* optional in older three builds */ }
      }
      mesh.userData.roadMarking = 'apexBoards';
      mesh.userData.apexBoards = list.length;
      group.add(mesh);
    };
    addInstances(listL, tex.chevronLeft, 0xd11f2a, 'apexBoardsLeft');
    addInstances(listR, tex.chevronRight, 0xd11f2a, 'apexBoardsRight');
  }

  // Start gantry: columns, banner beam, 5 start lights facing the grid.
  function buildGantry(tex, matDark, matSteel) {
    const start = pointAt(0);
    const gantry = new THREE.Group();
    gantry.position.set(start.x, start.y, start.z);
    gantry.rotation.y = -start.heading; // yaw=-h: local +X = right, +Z = back toward grid
    const span = halfWidth + 2.6, beamY = 7.1;
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, beamY + 0.6, 0.65), matSteel);
      col.position.set(side * span, (beamY + 0.6) / 2, 0);
      col.castShadow = quality > 0;
      gantry.add(col);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.5), matDark);
      foot.position.set(side * span, 0.4, 0);
      gantry.add(foot);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.7, 1.25, 0.6), matDark);
    beam.position.set(0, beamY, 0);
    beam.castShadow = quality > 0;
    gantry.add(beam);
    // Truss diagonals + lower chord under the banner beam.
    const chord = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.7, 0.22, 0.4), matSteel);
    chord.position.set(0, beamY - 0.85, 0);
    gantry.add(chord);
    const diagLen = Math.hypot(2.4, 0.85);
    for (let x = -span + 1.2; x < span - 0.6; x += 2.4) {
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.14, diagLen, 0.14), matSteel);
      diag.position.set(x, beamY - 0.42, 0);
      diag.rotation.z = Math.atan2(2.4, 0.85) * ((Math.round(x * 10) % 2) ? 1 : -1);
      gantry.add(diag);
    }
    if (tex.banner) {
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(span * 2 - 1, 26), 1.15),
        new THREE.MeshStandardMaterial({ map: tex.banner, roughness: 0.8 }));
      banner.position.set(0, beamY, 0.32); // faces the grid (+Z local)
      gantry.add(banner);
    }
    // Light housing + lamps under the beam.
    const housing = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.5, 0.35), matDark);
    housing.position.set(0, beamY - 1.15, 0.1);
    gantry.add(housing);
    const lamps = [];
    for (let i = 0; i < 5; i++) {
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0x2a0d0d, emissive: 0x000000, emissiveIntensity: 1, roughness: 0.35,
      });
      // Paired lamps (5 columns x 2 rows) sharing one material per column,
      // so setStartLights drives both rows through the 5 registered lamps.
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), lampMat);
      lamp.position.set((i - 2) * 1.25, beamY - 0.92, 0.29);
      lamp.userData.isStartLight = true;
      gantry.add(lamp);
      const lamp2 = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), lampMat);
      lamp2.position.set((i - 2) * 1.25, beamY - 1.62, 0.29);
      gantry.add(lamp2);
      lamps.push(lamp);
    }
    group.add(gantry);
    group.userData.startLights = lamps;
    group.userData.gantry = gantry;
  }


  // Braking boards before real braking zones (racing-line speed actually
  // drops), 200/150/100/50 for heavy stops, else 150/100/50. Marshal hut
  // behind the barrier at each such corner complex.
  function buildDistanceBoards(tex, matSteel) {
    // Monza board inventory (recon gap-monza-spa §4): left-side runs
    // Rettifilo 200/150/100/50, Roggia 150/100/50, Lesmo 1 NONE (marshal
    // stand is the reference), Lesmo 2 100/50, Ascari + Parabolica
    // 150/100/50. Nowhere else.
    if (String(trackDef?.id || '').toLowerCase().includes('monza')) {
      const spec = [
        [/rettifilo/i, [200, 150, 100, 50]], [/roggia/i, [150, 100, 50]],
        [/lesmo 2/i, [100, 50]], [/ascari/i, [150, 100, 50]],
        [/parabolica/i, [150, 100, 50]],
      ];
      for (const corner of trackDef.corners || []) {
        const hit = spec.find(([re]) => re.test(corner.name || ''));
        if (!hit) continue;
        for (const dist of hit[1]) {
          const p = pointAt(corner.progress - dist / lengthM, -(halfWidth + 3.2));
          const label = String(dist);
          const board = new THREE.Mesh(
            new THREE.PlaneGeometry(1.5, 1.5),
            new THREE.MeshStandardMaterial({
              map: tex.board[label], color: tex.board[label] ? 0xffffff : 0xf2f2f0,
              roughness: 0.8, side: THREE.DoubleSide,
            }));
          board.position.set(p.x, p.y + 1.35, p.z);
          board.rotation.y = -p.heading;
          group.add(board);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), matSteel);
          post.position.set(p.x, p.y + 0.7, p.z);
          group.add(post);
        }
      }
      return;
    }
    let boards = 0;
    for (let i = 0; i < n && boards < 72; i++) {
      const prev = samples[(i - 1 + n) % n], cur = samples[i];
      if (cur.isCorner && !prev.isCorner && Math.abs(cur.curvature) > 0.006) {
        // Peak curvature + slowest line speed over the next ~160 m vs approach.
        let peakK = 0, vMin = Infinity;
        for (let k = 0; k < Math.round(160 / spacing); k++) {
          const j = (i + k) % n;
          peakK = Math.max(peakK, Math.abs(samples[j].curvature));
          vMin = Math.min(vMin, racingLine[j].speed);
        }
        const vApproach = racingLine[(i - Math.round(120 / spacing) + n) % n].speed;
        if (vMin > 0.82 * vApproach && peakK < 0.014) continue; // flat kink: no boards
        const outside = -Math.sign(cur.curvature || 1);
        const hutP = pointAt(cur.progress, outside * (barrierLateral + 3.4));
        const hutDs = signedDs(hutP.progress);
        if (!(outside === pitSide && inPitSpan(hutDs))) {
          const hut = new THREE.Group();
          hut.position.set(hutP.x, hutP.y, hutP.z);
          hut.rotation.y = -hutP.heading;
          const hutBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.3, 2),
            new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.9 }));
          hutBody.position.y = 1.15; hutBody.castShadow = quality > 0;
          const hutRoof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 2.4),
            new THREE.MeshStandardMaterial({ color: 0xe86a17, roughness: 0.8 }));
          hutRoof.position.y = 2.42;
          hut.add(hutBody, hutRoof);
          group.add(hut);
        }
        for (const dist of (peakK > 0.016 ? [200, 150, 100, 50] : [150, 100, 50])) {
          const p = pointAt(cur.progress - dist / lengthM, outside * (halfWidth + 3.2));
          const ds = signedDs(p.progress);
          if (outside === pitSide && inPitSpan(ds)) continue;
          const label = String(dist);
          const board = new THREE.Mesh(
            new THREE.PlaneGeometry(1.5, 1.5),
            new THREE.MeshStandardMaterial({
              map: tex.board[label], color: tex.board[label] ? 0xffffff : 0xf2f2f0,
              roughness: 0.8, side: THREE.DoubleSide,
            }));
          board.position.set(p.x, p.y + 1.35, p.z);
          board.rotation.y = -p.heading; // front (+Z) faces oncoming cars
          group.add(board);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), matSteel);
          post.position.set(p.x, p.y + 0.7, p.z);
          group.add(post);
          boards++;
        }
        i += Math.round(120 / spacing); // don't retrigger inside the same corner
      }
    }
  }

  if (scene) scene.add(group);

  /** Toggle the ideal racing line ribbon; coerces its argument to boolean. */
  function setIdealLineVisible(on) {
    const visible = Boolean(on);
    if (!disposed && idealLineMesh) idealLineMesh.visible = visible;
    return visible;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (group.parent) group.parent.remove(group);
    const disposedGeometries = new Set();
    const disposedMaterials = new Set();
    const disposedInstanced = new Set();
    const releaseMaterial = (mat) => {
      if (!mat || disposedMaterials.has(mat)) return;
      disposedMaterials.add(mat);
      const texs = new Set([mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap,
        mat.aoMap, mat.emissiveMap, mat.alphaMap, mat.bumpMap, mat.displacementMap].filter(Boolean));
      for (const t of texs) disposeTextureOnce(t);
      mat.dispose();
    };
    group.traverse((obj) => {
      if (obj.geometry && !disposedGeometries.has(obj.geometry)) {
        disposedGeometries.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const mat of mats) releaseMaterial(mat);
      if (obj.isInstancedMesh && obj.dispose && !disposedInstanced.has(obj)) {
        disposedInstanced.add(obj);
        obj.dispose();
      }
    });
    for (const t of ownedTextures) disposeTextureOnce(t);
    ownedTextures = [];
    if (idealLineMesh) {
      if (idealLineMesh.parent) idealLineMesh.parent.remove(idealLineMesh);
      idealLineMesh = null;
    }
    grid.clear();
  }

  return {
    group, sampleSurface, sampleTerrainHeight, heightfield: terrainField, terrainField,
    racingLine, checkpoints, gridSlots,
    pitBox, startPose, pointAt, width, barrierLateral, lengthM,
    kerbWidth: kerbW, pitSide, elevationRange,
    trackDef, samples, materials, roadMeshes, idealLineMesh, setIdealLineVisible, dispose,
  };
}

/**
 * Drive the start gantry lights.
 * stage: 0/'off' = all dark, 1..5 = that many reds lit (countdown),
 *        6/'green'/'go' = all green.
 */
export function setStartLights(trackObj, stage) {
  const lights = trackObj?.group?.userData?.startLights
    || trackObj?.userData?.startLights || [];
  const green = stage === 'green' || stage === 'go' || stage >= 6;
  const reds = green ? 0 : clamp(Math.round(Number(stage) || 0), 0, 5);
  lights.forEach((lamp, i) => {
    const mat = lamp.material;
    if (!mat) return;
    if (green) { mat.color.setHex(0x0d2a12); mat.emissive.setHex(0x1fe04a); }
    else if (i < reds) { mat.color.setHex(0x2a0d0d); mat.emissive.setHex(0xff2213); }
    else { mat.color.setHex(0x2a0d0d); mat.emissive.setHex(0x000000); }
    mat.emissiveIntensity = green || i < reds ? 2.2 : 1;
  });
}
