// Replicates computeSpline (src/world/track.js) to measure a control-point set:
// length, net heading, peak smoothed radius + turn sign in progress windows.
// Usage: node measure.mjs <points.json> [windows.json]
import { readFileSync } from 'node:fs';
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
const wrapAngle = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
function blur(src, radius, passes) {
  let cur = Float64Array.from(src); const n = src.length;
  for (let p = 0; p < passes; p++) {
    const out = new Float64Array(n); let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += cur[((k % n) + n) % n];
    for (let i = 0; i < n; i++) { out[i] = sum / (radius * 2 + 1); sum -= cur[(((i - radius) % n) + n) % n]; sum += cur[(i + radius + 1) % n]; }
    cur = out;
  } return cur;
}
export function measure(pts, stepM = 4) {
  const m = pts.length, dense = [];
  for (let i = 0; i < m; i++) {
    const p0 = pts[(i - 1 + m) % m], p1 = pts[i], p2 = pts[(i + 1) % m], p3 = pts[(i + 2) % m];
    const chord = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const sub = clamp(Math.round(chord / 2), 8, 96);
    for (let j = 0; j < sub; j++) {
      const t = j / sub, t2 = t * t, t3 = t2 * t, out = [0, 0], der = [0, 0];
      for (let a = 0; a < 2; a++) {
        out[a] = 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3);
        der[a] = 0.5 * ((-p0[a] + p2[a]) + 2 * (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t + 3 * (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t2);
      }
      dense.push({ x: out[0], z: out[1], dx: der[0], dz: der[1] });
    }
  }
  const dn = dense.length, cum = new Float64Array(dn + 1);
  for (let i = 0; i < dn; i++) { const a = dense[i], b = dense[(i + 1) % dn]; cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.z - a.z); }
  const lengthM = cum[dn];
  const atS = (s) => {
    let ss = ((s % lengthM) + lengthM) % lengthM, lo = 0, hi = dn;
    while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (cum[mid] <= ss) lo = mid; else hi = mid; }
    const a = dense[lo % dn], b = dense[(lo + 1) % dn], seg = Math.max(cum[lo + 1] - cum[lo], 1e-9);
    const t = clamp((ss - cum[lo]) / seg, 0, 1);
    let dx = a.dx + (b.dx - a.dx) * t, dz = a.dz + (b.dz - a.dz) * t; const dl = Math.hypot(dx, dz) || 1;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: dx / dl, tz: dz / dl };
  };
  const count = Math.max(64, Math.round(lengthM / stepM)), spacing = lengthM / count;
  const samples = [];
  for (let i = 0; i < count; i++) {
    const p = atS(i * spacing), heading = Math.atan2(p.tx, -p.tz);
    samples.push({ x: p.x, z: p.z, heading, s: i * spacing, progress: i / count });
  }
  const rawK = new Float64Array(count);
  for (let i = 0; i < count; i++) rawK[i] = wrapAngle(samples[(i + 1) % count].heading - samples[(i - 1 + count) % count].heading) / (2 * spacing);
  const k = blur(blur(rawK, 2, 2), 1, 1);
  samples.forEach((s, i) => s.curvature = k[i]);
  let net = 0; for (let i = 0; i < count; i++) net += wrapAngle(samples[(i + 1) % count].heading - samples[i].heading);
  return { lengthM, samples, spacing, netDeg: net * 180 / Math.PI };
}
export function report(pts, windows) {
  const { lengthM, samples, netDeg } = measure(pts);
  console.log(`length ${lengthM.toFixed(1)} m  net heading ${netDeg.toFixed(0)} deg  pts ${pts.length}`);
  for (const [name, lo, hi] of windows) {
    let peak = null;
    for (const s of samples) if (s.progress >= lo && s.progress <= hi && (!peak || Math.abs(s.curvature) > Math.abs(peak.curvature))) peak = s;
    // signed heading change across window
    const a = samples[Math.floor(lo * samples.length) % samples.length], b = samples[Math.floor(hi * samples.length) % samples.length];
    let dH = 0; const i0 = Math.floor(lo * samples.length), i1 = Math.floor(hi * samples.length);
    for (let i = i0; i < i1; i++) dH += wrapAngle(samples[(i + 1) % samples.length].heading - samples[i % samples.length].heading);
    console.log(`${name.padEnd(26)} peakR ${peak && Math.abs(peak.curvature) > 1e-6 ? Math.round(1 / Math.abs(peak.curvature)) : 'inf'} m ${peak.curvature > 0 ? 'R' : 'L'} @${peak.progress.toFixed(3)}  window dH ${(dH * 180 / Math.PI).toFixed(0)} deg`);
  }
  return lengthM;
}
if (process.argv[1]?.endsWith('measure.mjs') && process.argv[2]) {
  const pts = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const windows = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : [];
  report(pts, windows);
}
