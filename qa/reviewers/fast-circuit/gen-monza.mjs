// Design Monza centreline by curvature profile, close the loop, emit control
// points + measured spline stats (replicates computeSpline in src/world/track.js).
// Heading: 0 = -Z (north), + = right/clockwise, fwd = (sin h, -cos h).
const D = Math.PI / 180;
// segments: [kind, name, value, radius]  straight: value=m; arc: value=deg signed
function buildSegments(p) {
  return [
    ['S', 'pit-straight-to-rettifilo', p.s1],
    ['A', 'T1 Rettifilo R', 60, 24],
    ['A', 'T2 Rettifilo L', -60, 22],
    ['S', 'rettifilo-exit', 120],
    ['A', 'T3 Curva Grande R', 118, 280],
    ['S', 'grande-to-roggia', p.s2],
    ['A', 'T4 Roggia L', -50, 34],
    ['A', 'T5 Roggia R', 62, 38],
    ['S', 'roggia-to-lesmo1', 200],
    ['A', 'T6 Lesmo 1 R', 58, 72],
    ['S', 'lesmo-link', 200],
    ['A', 'T7 Lesmo 2 R', 62, 38],
    ['S', 'serraglio-1', p.s3],
    ['A', 'Serraglio kink L', -8, 650],
    ['S', 'serraglio-2', 260],
    ['A', 'T8 Ascari L', -51, 50],
    ['A', 'T9 Ascari R', 49, 90],
    ['A', 'T10 Ascari L', -38, 65],
    ['S', 'back-straight', p.s4],
    ['A', 'T11 Parabolica R tight', 90, 68],
    ['A', 'T11 Parabolica R opening', 68, 150],
    ['S', 'parabolica-exit-to-SF', p.s5],
  ];
}
function integrate(segs, h0 = -90 * D) {
  let x = 0, z = 0, h = h0, s = 0;
  const pts = [{ x, z, h, s, seg: 'SF' }];
  const marks = [];
  for (const [kind, name, val, R] of segs) {
    const startS = s, startH = h;
    if (kind === 'S') {
      const steps = Math.max(1, Math.round(val / 2));
      for (let i = 0; i < steps; i++) { x += Math.sin(h) * val / steps; z += -Math.cos(h) * val / steps; s += val / steps; pts.push({ x, z, h, s, seg: name }); }
    } else {
      const ang = val * D, len = Math.abs(ang) * R, steps = Math.max(2, Math.round(len / 2));
      for (let i = 0; i < steps; i++) {
        h += ang / steps;
        x += Math.sin(h) * len / steps; z += -Math.cos(h) * len / steps; s += len / steps;
        pts.push({ x, z, h, s, seg: name });
      }
    }
    marks.push({ name, startS, midS: (startS + s) / 2, endS: s, dH: (h - startH) / D });
  }
  return { pts, marks, end: { x, z, h, s } };
}
// Solve closure: adjust s3 (serraglio, heading ~SSE) and s4 (back straight, ESE)
// plus overall scale via s1 to hit length. Newton on (s3,s4) for end=(0,0).
let p = { s1: 800, s2: 200, s3: 620, s4: 760, s5: 300 };
for (let iter = 0; iter < 30; iter++) {
  const { end } = integrate(buildSegments(p));
  const err = Math.hypot(end.x, end.z);
  if (err < 0.5) break;
  // numeric jacobian wrt s3, s4
  const J = [];
  for (const k of ['s3', 's4']) {
    const q = { ...p, [k]: p[k] + 10 };
    const e2 = integrate(buildSegments(q)).end;
    J.push([(e2.x - end.x) / 10, (e2.z - end.z) / 10]);
  }
  const det = J[0][0] * J[1][1] - J[1][0] * J[0][1];
  const dx = (-end.x * J[1][1] + end.z * J[1][0]) / det;
  const dy = (-J[0][0] * end.z + end.x * J[0][1]) / det;
  p.s3 += dx; p.s4 += dy;
}
let { pts, marks, end } = integrate(buildSegments(p));
console.log('params', p, 'length', end.s.toFixed(1), 'closure err', Math.hypot(end.x, end.z).toFixed(2), 'net dH', ((end.h / D) + 90).toFixed(1));
// Scale straights s1/s5 to hit 5793 total (keep closure approx: s1 heading west, s5 heading west too)
const need = 5793 - end.s;
p.s1 += need * 0.75; p.s5 += need * 0.25;
// re-close with s3/s4 again
for (let iter = 0; iter < 30; iter++) {
  const r = integrate(buildSegments(p)); end = r.end;
  if (Math.hypot(end.x, end.z) < 0.5) break;
  const J = [];
  for (const k of ['s3', 's4']) { const q = { ...p, [k]: p[k] + 10 }; const e2 = integrate(buildSegments(q)).end; J.push([(e2.x - end.x) / 10, (e2.z - end.z) / 10]); }
  const det = J[0][0] * J[1][1] - J[1][0] * J[0][1];
  p.s3 += (-end.x * J[1][1] + end.z * J[1][0]) / det;
  p.s4 += (-J[0][0] * end.z + end.x * J[0][1]) / det;
}
({ pts, marks, end } = integrate(buildSegments(p)));
console.log('final params', Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Math.round(v)])),
  'length', end.s.toFixed(1), 'closure', Math.hypot(end.x, end.z).toFixed(2));
for (const m of marks) console.log(`${m.name.padEnd(28)} s ${Math.round(m.startS)}..${Math.round(m.endS)} mid-progress ${(m.midS / end.s).toFixed(3)} dH ${m.dH.toFixed(0)}`);
// bbox
const xs = pts.map(q => q.x), zs = pts.map(q => q.z);
console.log('bbox x', Math.round(Math.min(...xs)), Math.round(Math.max(...xs)), 'z', Math.round(Math.min(...zs)), Math.round(Math.max(...zs)));
// Emit control points every ~20 m (uniform spacing for uniform Catmull-Rom)
const spacing = Number(process.argv[2] || 20);
const ctrl = [];
for (let s = 0; s < end.s - spacing * 0.5; s += spacing) {
  const q = pts.reduce((best, c) => Math.abs(c.s - s) < Math.abs(best.s - s) ? c : best, pts[0]);
  ctrl.push([Math.round(q.x), Math.round(q.z)]);
}
console.log('control points', ctrl.length, 'spacing', spacing);
console.log(JSON.stringify(ctrl));
