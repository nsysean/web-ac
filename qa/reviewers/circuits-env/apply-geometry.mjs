// One-shot (reviewer 12): replace Spa + Brands controlPoints/corners/width in
// src/data/tracks.js with the measured clockwise redesign (see REPORT.md).
// Spa: 7,005 m, net +360deg; Brands Indy: 1,929 m (AC), net +360deg.
// Run manually; not part of game. Idempotent-ish: markers are section bounds.
import { readFileSync, writeFileSync } from 'node:fs';

const SPA = [[282,-702],[441,-702],[534,-702],[567,-687],[579,-656],[565,-626],[536,-604],[523,-560],[530,-490],[563,-418],[689,-381],[829,-345],[946,-261],[1018,-128],[1048,98],[1044,400],[1029,672],[945,821],[1032,952],[966,1090],[933,1229],[843,1347],[705,1404],[593,1357],[562,1223],[539,1037],[506,868],[438,727],[367,640],[237,590],[105,576],[-48,575],[-197,534],[-351,575],[-523,521],[-667,413],[-759,249],[-801,55],[-787,-156],[-739,-357],[-735,-536],[-608,-611],[-428,-624],[-310,-616],[-226,-563],[-156,-616],[-100,-682],[60,-702],[172,-702]];
const BRANDS = [[-32,-206],[103,-206],[226,-199],[317,-147],[368,-67],[380,24],[368,119],[341,202],[281,262],[195,274],[135,238],[40,259],[-69,247],[-168,255],[-242,212],[-281,119],[-267,10],[-222,-94],[-148,-163]];

const fmt = (pts) => {
  const lines = [];
  for (let i = 0; i < pts.length; i += 6)
    lines.push('      ' + pts.slice(i, i + 6).map(([x, z]) => `[${x}, ${z}]`).join(', ') + ',');
  return lines.join('\n');
};

let src = readFileSync('src/data/tracks.js', 'utf8');

// --- Spa section: from its comment block start to its corners close ---
const spaStart = src.indexOf("    // Spa-Francorchamps, GP layout:");
const spaEndMarker = "      { name: 'Bus Stop', progress: 0.831 },\n    ],";
const spaEnd = src.indexOf(spaEndMarker);
if (spaStart < 0 || spaEnd < 0) { console.error('spa markers', spaStart, spaEnd); process.exit(1); }
const spaBlock = `    // Spa-Francorchamps, GP layout, CLOCKWISE (reviewer 12, 30 Dec 2026).
    // Was mirrored (net -360deg: La Source/Pouhon/Bruxelles turned the wrong
    // way, recon/tracks/gap-shipped-circuits.md). Re-pinned original geometry,
    // measured on the shipped spline: 7,005 m, net +360deg, no crossings.
    // Sequence/radii (peak smoothed R): La Source R38, Eau Rouge L45-59 kink,
    // Raidillon R227, Kemmel straight, Les Combes R143/L48 + Malmedy R51,
    // Bruxelles R83 long right, Pouhon L159, Fagnes R186/L107, Campus R119,
    // Blanchimont L218, Bus Stop R84/L33/R62 chicane. Width 12 m (real
    // 10-12 m; was 14, neither real nor AC-database 15). Flat: 102 m relief
    // still absent (spline has no y) — known gap, see REPORT.
    id: 'spa-francorchamps',
    name: 'Spa-Francorchamps',
    country: 'Belgium',
    lengthKm: 7.004,
    width: 12,
    startProgress: 0,
    scenery: 'forest',
    desc: 'The 7.004 km Ardennes rollercoaster: La Source hairpin, ' +
      'Eau Rouge-Raidillon, the Kemmel Straight, Les Combes, Bruxelles, ' +
      'Pouhon, Fagnes, Campus, Blanchimont and the Bus Stop chicane, all ' +
      'threaded through forest. The endurance archetype.',
    controlPoints: [
${fmt(SPA)}
    ],
    corners: [
      { name: 'La Source', progress: 0.043 },
      { name: 'Eau Rouge-Raidillon', progress: 0.120 },
      { name: 'Kemmel Straight', progress: 0.220 },
      { name: 'Les Combes', progress: 0.307 },
      { name: 'Bruxelles', progress: 0.405 },
      { name: 'Pouhon', progress: 0.541 },
      { name: 'Fagnes', progress: 0.625 },
      { name: 'Campus', progress: 0.698 },
      { name: 'Blanchimont', progress: 0.816 },
      { name: 'Bus Stop', progress: 0.921 },
    ],`;
src = src.slice(0, spaStart) + spaBlock + src.slice(spaEnd + spaEndMarker.length);

// --- Brands section ---
const brStart = src.indexOf('    // Brands Hatch Indy layout:');
const brEndMarker = "      { name: 'Clearways-Clark Curve', progress: 0.890 },\n    ],";
const brEnd = src.indexOf(brEndMarker);
if (brStart < 0 || brEnd < 0) { console.error('brands markers', brStart, brEnd); process.exit(1); }
const brBlock = `    // Brands Hatch Indy layout, CLOCKWISE (reviewer 12, 30 Dec 2026).
    // Was mirrored (net -360deg: Paddock Hill/Druids/Clearways turned left).
    // Mirrored back + Graham Hill single-L and Surtees L re-pinned, scaled
    // to AC length. Measured: 1,929 m, net +360deg, no crossings. Radii:
    // Paddock Hill R167, Druids R49 hairpin, Graham Hill L42, Surtees L159,
    // Clearways R92, Clark Curve R214. Flat: Paddock plunge absent (no y).
    id: 'brands-hatch-indy',
    name: 'Brands Hatch Indy',
    country: 'UK',
    lengthKm: 1.929,
    width: 11,
    startProgress: 0,
    scenery: 'parkland',
    desc: 'The 1.929 km Indy circuit: Paddock Hill Bend, the Druids ' +
      'hairpin, Graham Hill Bend, Cooper Straight, Surtees, Clearways ' +
      'and Clark Curve in under a minute a lap. Built for close club racing.',
    controlPoints: [
${fmt(BRANDS)}
    ],
    corners: [
      { name: 'Paddock Hill Bend', progress: 0.160 },
      { name: 'Druids', progress: 0.420 },
      { name: 'Graham Hill Bend', progress: 0.510 },
      { name: 'Cooper Straight', progress: 0.570 },
      { name: 'Surtees', progress: 0.617 },
      { name: 'Clearways', progress: 0.720 },
      { name: 'Clark Curve', progress: 0.910 },
    ],`;
src = src.slice(0, brStart) + brBlock + src.slice(brEnd + brEndMarker.length);

writeFileSync('src/data/tracks.js', src);
console.log('patched Spa', SPA.length, 'pts, Brands', BRANDS.length, 'pts');
