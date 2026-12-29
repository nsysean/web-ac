// Offline spline measure: closed uniform Catmull-Rom, arc-length resample ~4m.
// +deg = right/clockwise. Reports length, net heading, per-corner peak R/sign.
import { TRACKS } from '../../../src/data/tracks.js';
function spline(pts, step = 4) {
  const n = pts.length, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < 40; j++) { const t = j / 40, t2 = t * t, t3 = t2 * t;
      raw.push([0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
                0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]); }
  }
  let L = 0; const cum = [0];
  for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(L); }
  const m = Math.round(L / step), s = [];
  let k = 0;
  for (let i = 0; i < m; i++) { const d = i * L / m; while (cum[k + 1] < d) k++;
    const a = raw[k % raw.length], b = raw[(k + 1) % raw.length], f = (d - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]);
    s.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
  return { s, L, ds: L / m };
}
for (const t of TRACKS) {
  const { s, L, ds } = spline(t.controlPoints), m = s.length;
  const head = s.map((p, i) => { const q = s[(i + 1) % m]; return Math.atan2(q[0] - p[0], -(q[1] - p[1])); });
  let net = 0; const curv = [];
  for (let i = 0; i < m; i++) { let d = head[i] - head[(i + m - 1) % m];
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    net += d; curv.push(d / ds); }
  // smooth curvature +-6 samples (~48m window) like shipped peak-R claims
  const sm = curv.map((_, i) => { let a = 0; for (let j = -6; j <= 6; j++) a += curv[(i + j + m) % m]; return a / 13; });
  console.log(`\n${t.id} length=${Math.round(L)}m net=${Math.round(net * 180 / Math.PI)}deg width=${t.width}`);
  for (const c of t.corners || []) {
    const c0 = Math.round(c.progress * m); let best = 0;
    for (let j = -Math.round(120 / ds); j <= Math.round(120 / ds); j++) {
      const v = sm[(c0 + j + m) % m]; if (Math.abs(v) > Math.abs(best)) best = v; }
    console.log(`  ${c.name} @${c.progress} peak ${best >= 0 ? 'R' : 'L'}${Math.round(1 / Math.abs(best))}m`);
  }
}
// sign profile
for (const t of TRACKS.filter(x=>x.id!=='monza')) {
  const { s, L, ds } = spline(t.controlPoints), m = s.length;
  const head = s.map((p,i)=>{const q=s[(i+1)%m];return Math.atan2(q[0]-p[0],-(q[1]-p[1]));});
  const curv=head.map((h,i)=>{let d=h-head[(i+m-1)%m];while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d/ds;});
  const sm=curv.map((_,i)=>{let a=0;for(let j=-6;j<=6;j++)a+=curv[(i+j+m)%m];return a/13;});
  console.log('\nPROFILE',t.id);
  for(let b=0;b<50;b++){const i=Math.floor(b/50*m);const v=sm[i];
    console.log((b/50).toFixed(2), Math.abs(v)<1/600?'  .  ':(v>0?'R':'L')+String(Math.round(1/Math.abs(v))).padStart(4));}
}
