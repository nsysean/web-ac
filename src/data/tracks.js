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
    country: 'Italy',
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
    // Spa-Francorchamps, GP layout: pit straight eastbound into the tight
    // La Source right, the fast Eau Rouge-Raidillon sweeper turning north,
    // the Kemmel Straight, Les Combes esses, the tight Bruxelles hairpin
    // folding the track back south, the long Pouhon right-hander, Stavelot,
    // the fast Blanchimont left down the west side and the Bus Stop kink
    // onto the pit straight. Ardennes forest setting.
    id: 'spa-francorchamps',
    name: 'Spa-Francorchamps',
    country: 'Belgium',
    lengthKm: 7.004,
    width: 14,
    startProgress: 0,
    scenery: 'forest',
    desc: 'The 7.004 km Ardennes rollercoaster: La Source hairpin, ' +
      'Eau Rouge-Raidillon, the Kemmel Straight, Les Combes, Bruxelles, ' +
      'Pouhon, Stavelot, Blanchimont and the Bus Stop chicane, all ' +
      'threaded through forest. The endurance archetype.',
    controlPoints: [
      // Pit straight, heading east (collinear, z = 684); start/finish first.
      [275, 684],
      // La Source: tight right at the end of the straight.
      [565, 588],
      // Eau Rouge-Raidillon: fast sweeper turning north.
      [863, 424], [990, 186],
      // Kemmel Straight, heading north up the east side.
      [1042, -89], [1034, -365],
      // Les Combes: right-left-right esses.
      [1161, -610], [982, -818], [1109, -1019],
      // Bruxelles: tight hairpin folding back south.
      [1079, -1228], [915, -1317], [804, -1138],
      // Descent south, inside the Kemmel Straight.
      [707, -923], [647, -670],
      // Pouhon: long fast right-hander onto the middle straight.
      [498, -461], [253, -357],
      // Middle straight, heading west.
      [-22, -327], [-298, -342],
      // Stavelot: left-right kink pair.
      [-551, -238], [-759, -67],
      // Blanchimont: fast left down the west side.
      [-923, 134], [-990, 402],
      // Bus Stop: final kink onto the pit straight.
      [-900, 625],
      // Pit straight continues east back to the start/finish line.
      [-707, 684], [-372, 684], [-37, 684],
    ],
    corners: [
      { name: 'La Source', progress: 0.044 },
      { name: 'Eau Rouge-Raidillon', progress: 0.093 },
      { name: 'Kemmel Straight', progress: 0.172 },
      { name: 'Les Combes', progress: 0.291 },
      { name: 'Bruxelles', progress: 0.385 },
      { name: 'Pouhon', progress: 0.523 },
      { name: 'Stavelot', progress: 0.680 },
      { name: 'Blanchimont', progress: 0.796 },
      { name: 'Bus Stop', progress: 0.831 },
    ],
  },
  {
    // Brands Hatch Indy layout: brief pit straight eastbound into the fast
    // Paddock Hill Bend right, a short east straight, the slow Druids
    // hairpin at the north-east, Graham Hill Bend along the north edge,
    // Surtees down the west side and Clearways-Clark Curve back onto the
    // straight. Short, tight parkland club circuit.
    id: 'brands-hatch-indy',
    name: 'Brands Hatch Indy',
    country: 'UK',
    lengthKm: 1.944,
    width: 11,
    startProgress: 0,
    scenery: 'parkland',
    desc: 'The 1.944 km Indy circuit: Paddock Hill Bend, the Druids ' +
      'hairpin, Graham Hill Bend, Surtees and Clearways-Clark Curve in ' +
      'under a minute a lap. Built for close club racing.',
    controlPoints: [
      // Pit straight, heading east; start/finish first.
      [-32, 209], [104, 209], [229, 201],
      // Paddock Hill Bend: fast right sweeper turning north.
      [321, 149], [373, 68], [385, -24],
      // East straight, heading north.
      [373, -120], [345, -205],
      // Druids: slow hairpin at the north-east.
      [285, -265], [197, -277], [137, -241],
      // Graham Hill Bend: wavy left-right along the north edge.
      [64, -269], [-20, -229], [-100, -265],
      // Surtees: left sweeper down the west side.
      [-181, -233], [-241, -161], [-273, -68], [-265, 28],
      // Clearways-Clark Curve: final left onto the pit straight.
      [-221, 112], [-137, 161],
    ],
    corners: [
      { name: 'Paddock Hill Bend', progress: 0.240 },
      { name: 'Druids', progress: 0.474 },
      { name: 'Graham Hill Bend', progress: 0.600 },
      { name: 'Surtees', progress: 0.740 },
      { name: 'Clearways-Clark Curve', progress: 0.890 },
    ],
  },
];

// Look up a circuit by id. Returns undefined for an unknown id.
export function trackById(id) {
  return TRACKS.find((track) => track.id === id);
}
