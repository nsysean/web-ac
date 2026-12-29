// One-shot: replace Monza controlPoints/corners in src/data/tracks.js with
// design3 output (curvature-profile design, measured in design3.out).
// Run manually by reviewer 11; not part of game.
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const out = execSync('node qa/reviewers/fast-circuit/design3-monza.mjs 20', { cwd: process.cwd() }).toString().trim().split('\n');
const pts = JSON.parse(out[out.length - 1]);
const lines = [];
for (let i = 0; i < pts.length; i += 6) {
  lines.push('      ' + pts.slice(i, i + 6).map(([x, z]) => `[${x}, ${z}]`).join(', ') + ',');
}
const block = `    // Curvature-profile centreline (reviewer 11, 30 Dec 2026): designed
    // from recon radii (gap-monza-spa-corners build-spec: Rettifilo R24/22,
    // Grande R280, Roggia R34/38, Lesmo R72/38, Serraglio R650 kink,
    // Ascari R50/90/65, Parabolica R68 opening to R150), closure+length
    // solved on straights, sampled every 20 m (290 pts) so the uniform
    // Catmull-Rom spline keeps the designed radii. Measured on shipped
    // spline: 5,791.6 m, net +360 deg (clockwise), peak radii Grande 266,
    // Lesmo 69/39, Serraglio L613, Ascari L54/R90, Parabolica 65,
    // Rettifilo R46 / Roggia L39 (smoothed chicane peaks), direction
    // sequences R-L, L-R, R, R, L-kink, L-R-L verified by heading trace.
    // Pit straight heading NW, Parabolica exit -> Rettifilo ~1,265 m.
    controlPoints: [
${lines.join('\n')}
    ],
    corners: [
      { name: 'Variante del Rettifilo', progress: 0.157 },
      { name: 'Curva Grande', progress: 0.213 },
      { name: 'Variante della Roggia', progress: 0.379 },
      { name: 'Lesmo 1', progress: 0.440 },
      { name: 'Lesmo 2', progress: 0.500 },
      { name: 'Curva del Serraglio', progress: 0.628 },
      { name: 'Variante Ascari', progress: 0.697 },
      { name: 'Parabolica (Alboreto)', progress: 0.905 },
    ],`;
let src = readFileSync('src/data/tracks.js', 'utf8');
const start = src.indexOf('    controlPoints: [');
const endMarker = "      { name: 'Parabolica (Alboreto)', progress: 0.767 },\n    ],";
const end = src.indexOf(endMarker);
if (start < 0 || end < 0) { console.error('markers not found', start, end); process.exit(1); }
src = src.slice(0, start) + block + src.slice(end + endMarker.length);
writeFileSync('src/data/tracks.js', src);
console.log('patched Monza geometry:', pts.length, 'points');
