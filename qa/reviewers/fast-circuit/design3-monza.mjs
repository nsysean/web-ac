// Monza curvature-profile design, closure+length via weighted least-squares
// adjustment of all straights toward target lengths.
import { report, measure } from './measure.mjs';
const D = Math.PI / 180;
const TARGETS = { s1: 780, rexit: 140, gr: 560, rl1: 240, link: 240, serr1: 620, serr2: 300, back: 980, exit: 340 };
function segs(p) {
  return [
    ['S', 'pit-to-rettifilo', p.s1], ['A', 'T1 Rettifilo R', 55, 24], ['A', 'T2 Rettifilo L', -45, 22],
    ['S', 'rettifilo-exit', p.rexit], ['A', 'T3 Curva Grande R', 60, 280], ['S', 'grande-to-roggia', p.gr],
    ['A', 'T4 Roggia L', -50, 34], ['A', 'T5 Roggia R', 72, 38], ['S', 'roggia-to-lesmo1', p.rl1],
    ['A', 'T6 Lesmo 1 R', 59, 72], ['S', 'lesmo-link', p.link], ['A', 'T7 Lesmo 2 R', 59, 38],
    ['S', 'serraglio-1', p.serr1], ['A', 'Serraglio kink L', -8, 650], ['S', 'serraglio-2', p.serr2],
    ['A', 'T8 Ascari L', -40, 50], ['A', 'T9 Ascari R', 86, 90], ['A', 'T10 Ascari L', -16, 65],
    ['S', 'back-straight', p.back], ['A', 'T11 Parabolica tight R', 84, 68], ['A', 'T11 Parabolica opening R', 44, 150],
    ['S', 'parabolica-exit', p.exit],
  ];
}
function integrate(p) {
  let x = 0, z = 0, h = -55 * D, s = 0; const pts = [{ x, z, h, s }], marks = [];
  for (const [kind, name, val, R] of segs(p)) {
    const s0 = s;
    if (kind === 'S') { const n = Math.max(1, Math.round(val / 2)); for (let i = 0; i < n; i++) { x += Math.sin(h) * val / n; z += -Math.cos(h) * val / n; s += val / n; pts.push({ x, z, h, s }); } }
    else { const ang = val * D, len = Math.abs(ang) * R, n = Math.max(2, Math.round(len / 2)); for (let i = 0; i < n; i++) { h += ang / n; x += Math.sin(h) * len / n; z += -Math.cos(h) * len / n; s += len / n; pts.push({ x, z, h, s }); } }
    marks.push({ name, s0, s1: s, hDeg: h / D });
  }
  return { pts, marks, end: { x, z, s, h } };
}
const keys = Object.keys(TARGETS);
let p = { ...TARGETS };
for (let it = 0; it < 60; it++) {
  const { end } = integrate(p);
  const F = [end.x, end.z, end.s - 5793];
  if (Math.hypot(F[0], F[1]) < 0.5 && Math.abs(F[2]) < 0.5) break;
  // Jacobian 3 x K (analytic-ish via finite diff on headings: straight i adds dir_i)
  const J = [[], [], []];
  keys.forEach((k, j) => { const e2 = integrate({ ...p, [k]: p[k] + 10 }).end; J[0][j] = (e2.x - end.x) / 10; J[1][j] = (e2.z - end.z) / 10; J[2][j] = 1; });
  // weighted min-norm: d = W J^T (J W J^T)^-1 (-F), W = target^2 (relative changes)
  const W = keys.map(k => TARGETS[k] ** 2);
  const M = [[0,0,0],[0,0,0],[0,0,0]];
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let j = 0; j < keys.length; j++) M[a][b] += J[a][j] * W[j] * J[b][j];
  const A = M.map((row, i) => [...row, -F[i]]);
  for (let c = 0; c < 3; c++) { let piv = c; for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < 3; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k]; } }
  const lam = [0, 1, 2].map(i => A[i][3] / A[i][i]);
  keys.forEach((k, j) => { p[k] += W[j] * (J[0][j] * lam[0] + J[1][j] * lam[1] + J[2][j] * lam[2]); p[k] = Math.max(60, p[k]); });
}
const { pts, marks, end } = integrate(p);
console.log('straights', Object.fromEntries(keys.map(k => [k, Math.round(p[k])])),
  'len', end.s.toFixed(1), 'closure', Math.hypot(end.x, end.z).toFixed(2));
for (const m of marks) console.log(`${m.name.padEnd(26)} s ${Math.round(m.s0)}..${Math.round(m.s1)} prog ${(m.s0 / end.s).toFixed(3)} headAfter ${Math.round(m.hDeg)}`);
const xs = pts.map(q => q.x), zs = pts.map(q => q.z);
console.log('bbox x', Math.round(Math.min(...xs)), Math.round(Math.max(...xs)), 'z', Math.round(Math.min(...zs)), Math.round(Math.max(...zs)));
const spacing = Number(process.argv[2] || 24), ctrl = [];
for (let s = 0; s < end.s - spacing * 0.5; s += spacing) {
  const q = pts.reduce((b, c) => Math.abs(c.s - s) < Math.abs(b.s - s) ? c : b, pts[0]);
  ctrl.push([Math.round(q.x*10)/10, Math.round(q.z*10)/10]);
}
console.log('ctrl pts', ctrl.length);
const win = marks.filter(m => m.name.startsWith('T') || m.name.startsWith('Serraglio kink'))
  .map(m => [m.name, Math.max(0, (m.s0 - 30) / end.s), Math.min(1, (m.s1 + 30) / end.s)]);
report(ctrl, win);
// local peaks
const { samples } = measure(ctrl);
for (let i = 0; i < samples.length; i++) {
  const k = Math.abs(samples[i].curvature); if (k < 1 / 320) continue;
  let peak = true;
  for (let j = -12; j <= 12; j++) if (Math.abs(samples[(i + j + samples.length) % samples.length].curvature) > k) { peak = false; break; }
  if (peak) console.log('peak', samples[i].progress.toFixed(3), Math.round(samples[i].s) + 'm', 'R' + Math.round(1 / k), samples[i].curvature > 0 ? 'R' : 'L');
}
console.log(JSON.stringify(ctrl));
