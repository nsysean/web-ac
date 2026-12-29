// tracks.js — real circuit definitions (pure data, no three.js import).
//
// Coordinate convention:
//   controlPoints are [x, z] pairs in metres on the ground plane, forming a
//   CLOSED loop: the spline runs through every point in order and wraps from
//   the last point back to the first (the first point is NOT repeated).
//   Direction of travel is increasing index. controlPoints[0] sits on the
//   start/finish line, hence startProgress = 0 for every circuit here.
//
// Exact-clone data pass (Cosmic override, 30 Dec 2026): names, countries,
// lengths, widths and corner names/order are the real Assetto Corsa circuits
// (recon/tracks/: roster, monza, spa, technical-gp). Geometry is original:
// the previous drivable base layouts were kept and scaled uniformly so the
// closed uniform Catmull-Rom spline length matches the real lengthKm —
// Monza x1.02761 (measured 5793.8 m), Spa x1.48804 (7005.5 m, after
// tightening the La Source entry and Bus Stop kink points), Brands Hatch
// Indy x0.80297 (1943.8 m). All within 0.03% of the real lengths.
// Corner `progress` values are the measured arc-length fraction of the
// named corner's control point on the shipped spline; because the base
// shapes are retained rather than traced, they approximate — not equal —
// the real apex fractions (e.g. Spa Bus Stop is at 0.957 of the real lap).

export const TRACKS = [
  {
    // Autodromo Nazionale Monza, GP layout: long pit straight westbound into
    // the Variante del Rettifilo chicane, the fast Curva Grande sweeper up
    // the west side, Variante della Roggia chicane, Lesmo 1 and Lesmo 2,
    // the Serraglio/north straight, the fast Variante Ascari esse complex,
    // back straight and the long opening Parabolica (Alboreto) onto the pit
    // straight. Flat parkland, mostly full throttle.
    id: 'monza',
    name: 'Autodromo Nazionale Monza',
    shortName: 'Monza', venue: 'Autodromo Nazionale Monza',
    country: 'Italy', city: 'Monza', folder: 'monza',
    lengthM: 5793, pitBoxes: 26, run: 'clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'Italy'], outlineOrient: 'none',
    lengthKm: 5.793,
    width: 12,
    startProgress: 0,
    scenery: 'parkland',
    desc: 'The Temple of Speed: a 5.793 km parkland autodrome of long ' +
      'straights broken by the Variante del Rettifilo and Variante della ' +
      'Roggia chicanes, Curva Grande, Lesmo 1 and 2, Variante Ascari and ' +
      'the Parabolica (Alboreto). Slipstreaming decides races here.',
    controlPoints: [
      // Pit straight, heading west (collinear, z = 462); start/finish first.
      [-62, 462], [-257, 462], [-452, 462], [-647, 462],
      // Variante del Rettifilo: right-left chicane at the end of the straight.
      [-766, 447], [-848, 478], [-930, 416],
      // Curva Grande: fast sweeper turning north up the west side.
      [-992, 293], [-1012, 144], [-1012, -10], [-1012, -164], [-1002, -308],
      // Variante della Roggia: left-right chicane, exit turning east.
      [-956, -426], [-1002, -524], [-935, -596],
      // Lesmo 1, then Lesmo 2: the double-apex right onto the north straight.
      [-791, -565], [-642, -596], [-498, -565],
      // North (Serraglio) straight, heading east.
      [-349, -575], [-206, -575], [-62, -575], [82, -575],
      // Variante Ascari: fast left-right-left esse complex.
      [216, -617], [339, -534], [462, -606], [606, -524],
      // Back straight, heading south-east.
      [750, -452], [884, -360],
      // Parabolica (Alboreto): long opening right onto the pit straight.
      [997, -226], [1058, -72], [1064, 87], [1028, 241], [940, 375], [858, 442],
      // Pit straight continues west back to the start/finish line.
      [719, 462], [524, 462], [329, 462], [134, 462],
    ],
    corners: [
      { name: 'Variante del Rettifilo', progress: 0.137 },
      { name: 'Curva Grande', progress: 0.232 },
      { name: 'Variante della Roggia', progress: 0.324 },
      { name: 'Lesmo 1', progress: 0.368 },
      { name: 'Lesmo 2', progress: 0.420 },
      { name: 'Variante Ascari', progress: 0.570 },
      { name: 'Parabolica (Alboreto)', progress: 0.767 },
    ],
  },
  {
    // Spa-Francorchamps, GP layout, CLOCKWISE (reviewer 12, 30 Dec 2026).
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
    country: 'Belgium', city: 'Francorchamps', folder: 'spa',
    lengthM: 7004, pitBoxes: 24, run: 'clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'Belgium'], outlineOrient: 'rot',
    lengthKm: 7.004,
    width: 12,
    startProgress: 0,
    scenery: 'forest',
    desc: 'The 7.004 km Ardennes rollercoaster: La Source hairpin, ' +
      'Eau Rouge-Raidillon, the Kemmel Straight, Les Combes, Bruxelles, ' +
      'Pouhon, Fagnes, Campus, Blanchimont and the Bus Stop chicane, all ' +
      'threaded through forest. The endurance archetype.',
    controlPoints: [
      [282, -702], [441, -702], [534, -702], [567, -687], [579, -656], [565, -626],
      [536, -604], [523, -560], [530, -490], [563, -418], [689, -381], [829, -345],
      [946, -261], [1018, -128], [1048, 98], [1044, 400], [1029, 672], [945, 821],
      [1032, 952], [966, 1090], [933, 1229], [843, 1347], [705, 1404], [593, 1357],
      [562, 1223], [539, 1037], [506, 868], [438, 727], [367, 640], [237, 590],
      [105, 576], [-48, 575], [-197, 534], [-351, 575], [-523, 521], [-667, 413],
      [-759, 249], [-801, 55], [-787, -156], [-739, -357], [-735, -536], [-608, -611],
      [-428, -624], [-310, -616], [-226, -563], [-156, -616], [-100, -682], [60, -702],
      [172, -702],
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
    ],
  },
  {
    // Brands Hatch Indy layout, CLOCKWISE (reviewer 12, 30 Dec 2026).
    // Was mirrored (net -360deg: Paddock Hill/Druids/Clearways turned left).
    // Mirrored back + Graham Hill single-L and Surtees L re-pinned, scaled
    // to AC length. Measured: 1,929 m, net +360deg, no crossings. Radii:
    // Paddock Hill R167, Druids R49 hairpin, Graham Hill L42, Surtees L159,
    // Clearways R92, Clark Curve R214. Flat: Paddock plunge absent (no y).
    id: 'brands-hatch-indy',
    name: 'Brands Hatch Indy',
    country: 'UK', city: 'West Kingsdown', folder: 'brands_hatch',
    lengthM: 1929, pitBoxes: 24, run: 'clockwise', layoutCount: 2,
    tags: ['circuit', 'dlc', 'UK'], outlineOrient: 'flipZ',
    lengthKm: 1.929,
    width: 11,
    startProgress: 0,
    scenery: 'parkland',
    desc: 'The 1.929 km Indy circuit: Paddock Hill Bend, the Druids ' +
      'hairpin, Graham Hill Bend, Cooper Straight, Surtees, Clearways ' +
      'and Clark Curve in under a minute a lap. Built for close club racing.',
    controlPoints: [
      [-32, -206], [103, -206], [226, -199], [317, -147], [368, -67], [380, 24],
      [368, 119], [341, 202], [281, 262], [195, 274], [135, 238], [40, 259],
      [-69, 247], [-168, 255], [-242, 212], [-281, 119], [-267, 10], [-222, -94],
      [-148, -163],
    ],
    corners: [
      { name: 'Paddock Hill Bend', progress: 0.160 },
      { name: 'Druids', progress: 0.420 },
      { name: 'Graham Hill Bend', progress: 0.510 },
      { name: 'Cooper Straight', progress: 0.570 },
      { name: 'Surtees', progress: 0.617 },
      { name: 'Clearways', progress: 0.720 },
      { name: 'Clark Curve', progress: 0.910 },
    ],
  },
];

// Look up a circuit by id. Returns undefined for an unknown id.
export function trackById(id) {
  return TRACKS.find((track) => track.id === id);
}
