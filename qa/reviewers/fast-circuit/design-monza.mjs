// Monza centreline design from recon sketch proportions (monza-fast-circuit.md
// normalised spline sketch), scaled, with chicane pinches. Emits uniform-spaced
// control points; measures with measure.mjs (computeSpline replica).
import { measure, report } from './measure.mjs';

// Waypoints [x,z] metres, x east, z south. S/F first, pit straight NW.
const WAY = [
  [-360, 560], [-520, 410], [-680, 260],           // pit straight NW
  [-800, 150],                                      // Rettifilo entry
  [-848, 84], [-908, 90],                           // T1 R apex, T2 L apex
  [-948, 28],                                       // Rettifilo exit
  [-932, -92], [-862, -212], [-742, -312], [-582, -387], [-402, -437], // Grande
  [-222, -462],                                     // Roggia entry
  [-142, -497], [-57, -447],                        // T4 L, T5 R
  [38, -422], [208, -397],                          // exit, Lesmo1 entry
  [358, -362],                                      // Lesmo 1 apex
  [498, -287],                                      // link
  [608, -197],                                      // Lesmo 2 apex
  [698, -62], [743, 88], [748, 238],                // Serraglio
  [713, 378],                                       // Ascari entry
  [658, 468], [573, 518], [478, 498],               // T8 L, T9 R, T10 L
  [358, 558], [208, 623],                           // back straight SW
  [58, 678], [-112, 723], [-262, 663],              // Parabolica entry/apex/exit
];
// Densify: Catmull-Rom through waypoints, resample uniform spacing, scale to 5793.
function densify(way, spacing) {
  const m = way.length, dense = [];
  for (let i = 0; i < m; i++) {
    const p0 = way[(i - 1 + m) % m], p1 = way[i], p2 = way[(i + 1) % m], p3 = way[(i + 2) % m];
    const sub = 60;
    for (let j = 0; j < sub; j++) {
      const t = j / sub, t2 = t * t, t3 = t2 * t, o = [0, 0];
      for (let a = 0; a < 2; a++) o[a] = 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3);
      dense.push(o);
    }
  }
  const cum = [0];
  for (let i = 0; i < dense.length; i++) { const a = dense[i], b = dense[(i + 1) % dense.length]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[dense.length], pts = [];
  for (let s = 0; s < L - spacing * 0.5; s += spacing) {
    let lo = 0, hi = dense.length;
    while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
    const a = dense[lo % dense.length], b = dense[(lo + 1) % dense.length];
    const t = (s - cum[lo]) / Math.max(cum[lo + 1] - cum[lo], 1e-9);
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { pts, L };
}
const spacing = Number(process.argv[2] || 24);
let { pts, L } = densify(WAY, spacing);
console.log('waypoint spline length', L.toFixed(0));
const scale = 5793 / L;
pts = pts.map(([x, z]) => [Math.round(x * scale), Math.round(z * scale)]);
const windows = [
  ['Rettifilo', 0.10, 0.19], ['Curva Grande', 0.19, 0.34], ['Roggia', 0.34, 0.42],
  ['Lesmo 1', 0.42, 0.50], ['Lesmo 2', 0.50, 0.57], ['Serraglio', 0.57, 0.68],
  ['Ascari', 0.68, 0.79], ['Parabolica', 0.86, 0.99],
];
report(pts, windows);
console.log(JSON.stringify(pts));
