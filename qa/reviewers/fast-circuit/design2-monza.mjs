// Monza by curvature profile (radii from recon gap-monza-spa-corners build-spec),
// heading sequence from recon sketch; closure+length solved on 3 straights.
import { report } from './measure.mjs';
const D = Math.PI / 180;
function segs(p) {
  return [
    ['S', 'pit-to-rettifilo', p.s1], ['A', 'T1 Rettifilo R', 55, 24], ['A', 'T2 Rettifilo L', -45, 22],
    ['S', 'rettifilo-exit', 160], ['A', 'T3 Curva Grande R', 85, 280], ['S', 'grande-to-roggia', 680],
    ['A', 'T4 Roggia L', -50, 34], ['A', 'T5 Roggia R', 65, 38], ['S', 'roggia-to-lesmo1', 260],
    ['A', 'T6 Lesmo 1 R', 40, 72], ['S', 'lesmo-link', 260], ['A', 'T7 Lesmo 2 R', 40, 38],
    ['S', 'serraglio-1', p.s3], ['A', 'Serraglio kink L', -8, 650], ['S', 'serraglio-2', 340],
    ['A', 'T8 Ascari L', -40, 50], ['A', 'T9 Ascari R', 105, 90], ['A', 'T10 Ascari L', -15, 65],
    ['S', 'back-straight', p.s4], ['A', 'T11 Parabolica tight R', 85, 68], ['A', 'T11 Parabolica opening R', 43, 150],
    ['S', 'parabolica-exit', 340],
  ];
}
function integrate(p) {
  let x = 0, z = 0, h = -45 * D, s = 0; const pts = [{ x, z, h, s }], marks = [];
  for (const [kind, name, val, R] of segs(p)) {
    const s0 = s;
    if (kind === 'S') { const n = Math.max(1, Math.round(val / 2)); for (let i = 0; i < n; i++) { x += Math.sin(h) * val / n; z += -Math.cos(h) * val / n; s += val / n; pts.push({ x, z, h, s }); } }
    else { const ang = val * D, len = Math.abs(ang) * R, n = Math.max(2, Math.round(len / 2)); for (let i = 0; i < n; i++) { h += ang / n; x += Math.sin(h) * len / n; z += -Math.cos(h) * len / n; s += len / n; pts.push({ x, z, h, s }); } }
    marks.push({ name, s0, s1: s, hDeg: h / D });
  }
  return { pts, marks, end: { x, z, s, h } };
}
// Newton: vars s1,s3,s4; equations end.x=0, end.z=0, length=5793
let p = { s1: 780, s3: 900, s4: 1010 };
for (let it = 0; it < 40; it++) {
  const { end } = integrate(p);
  const F = [end.x, end.z, end.s - 5793];
  if (Math.hypot(F[0], F[1]) < 0.5 && Math.abs(F[2]) < 0.5) break;
  const keys = ['s1', 's3', 's4'], J = [[], [], []];
  keys.forEach((k, j) => { const e2 = integrate({ ...p, [k]: p[k] + 10 }).end; J[0][j] = (e2.x - end.x) / 10; J[1][j] = (e2.z - end.z) / 10; J[2][j] = (e2.s - end.s) / 10; });
  // solve J d = -F (Gaussian elimination)
  const A = J.map((row, i) => [...row, -F[i]]);
  for (let c = 0; c < 3; c++) { let piv = c; for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < 3; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k]; } }
  keys.forEach((k, j) => p[k] += A[j][3] / A[j][j]);
}
const { pts, marks, end } = integrate(p);
console.log('straights', Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Math.round(v)])),
  'len', end.s.toFixed(1), 'closure', Math.hypot(end.x, end.z).toFixed(2));
for (const m of marks) console.log(`${m.name.padEnd(26)} s ${Math.round(m.s0)}..${Math.round(m.s1)} prog ${(m.s0 / end.s).toFixed(3)} headAfter ${Math.round(m.hDeg)}`);
const xs = pts.map(q => q.x), zs = pts.map(q => q.z);
console.log('bbox x', Math.round(Math.min(...xs)), Math.round(Math.max(...xs)), 'z', Math.round(Math.min(...zs)), Math.round(Math.max(...zs)));
const spacing = Number(process.argv[2] || 24), ctrl = [];
for (let s = 0; s < end.s - spacing * 0.5; s += spacing) {
  const q = pts.reduce((b, c) => Math.abs(c.s - s) < Math.abs(b.s - s) ? c : b, pts[0]);
  ctrl.push([Math.round(q.x), Math.round(q.z)]);
}
console.log('ctrl pts', ctrl.length);
report(ctrl, [['Rettifilo', .12, .16], ['Grande', .18, .28], ['Roggia', .30, .35], ['Lesmo1', .36, .41],
  ['Lesmo2', .41, .46], ['Serraglio', .50, .62], ['Ascari', .63, .70], ['Parabolica', .85, .95]]);
console.log(JSON.stringify(ctrl));
