// tracks.js — fictional circuit definitions (pure data, no three.js import).
//
// Coordinate convention:
//   controlPoints are [x, z] pairs in metres on the ground plane, forming a
//   CLOSED loop: the spline runs through every point in order and wraps from
//   the last point back to the first (the first point is NOT repeated).
//   Direction of travel is increasing index. controlPoints[0] sits on the
//   start/finish line, hence startProgress = 0 for every circuit here.
//   Points are spaced ~85-225 m apart so a closed Catmull-Rom spline through
//   them stays smooth; straights use collinear points so they stay straight.
//
// lengthKm is an honest approximation: the closed (uniform) Catmull-Rom
// spline through the control points was sampled densely and its arc length
// measured (5.64 / 4.73 / 2.42 km). A centripetal spline as rendered may
// differ by a few tens of metres. Corner `progress` values are the same
// sampled arc-length fraction at the named corner's control point.
//
// All circuit and corner names are fictional; layouts are original designs
// inspired by classic circuit archetypes, not copies of real tracks.

export const TRACKS = [
  {
    // Temple-of-speed archetype: a very long main straight (westbound) into a
    // tight right-left chicane, a fast sweeping left (Curva Lunga) up the west
    // side, a second chicane, a double-apex right (Doppia del Bosco), a long
    // north straight, a fast left-right-left esse complex, a short back
    // straight and a long, opening final right (Curva del Tramonto) that
    // feeds back onto the main straight. Mostly full throttle; braking is
    // concentrated at the two chicanes. Flat parkland setting.
    id: 'valle-verde',
    name: 'Autodromo Valle Verde',
    country: 'Italy',
    lengthKm: 5.64,
    width: 13,
    startProgress: 0,
    scenery: 'parkland',
    desc: 'A flat-out parkland autodrome built around two huge straights, ' +
      'two chicanes and a long final sweeper. Slipstreaming decides races here.',
    controlPoints: [
      // Main straight, heading west (collinear, z = 450).
      [700, 450], [510, 450], [320, 450], [130, 450],
      [-60, 450], [-250, 450], [-440, 450], [-630, 450],
      // Variante del Lago: right-left chicane at the end of the straight.
      [-745, 435], [-825, 465], [-905, 405],
      // Curva Lunga: fast left sweeper turning north up the west side.
      [-965, 285], [-985, 140], [-985, -10], [-985, -160], [-975, -300],
      // Variante della Quercia: right-left chicane, exit turning east.
      [-930, -415], [-975, -510], [-910, -580],
      // Doppia del Bosco: double-apex right onto the north straight.
      [-770, -550], [-625, -580], [-485, -550],
      // North straight, heading east.
      [-340, -560], [-200, -560], [-60, -560], [80, -560],
      // Esse Alta: fast left-right-left complex.
      [210, -600], [330, -520], [450, -590], [590, -510],
      // Back straight, heading south-east.
      [730, -440], [860, -350],
      // Curva del Tramonto: long opening right onto the main straight.
      [970, -220], [1030, -70], [1035, 85], [1000, 235], [915, 365], [835, 430],
    ],
    corners: [
      { name: 'Variante del Lago', progress: 0.272 },
      { name: 'Curva Lunga', progress: 0.340 },
      { name: 'Variante della Quercia', progress: 0.459 },
      { name: 'Doppia del Bosco', progress: 0.529 },
      { name: 'Esse Alta', progress: 0.705 },
      { name: 'Curva del Tramonto', progress: 0.902 },
    ],
  },
  {
    // Technical Grand Prix archetype in forest: a medium main straight
    // (eastbound) into a fast right sweeper (Falkenbogen), a short climb
    // north, a flowing right-left-right esse section (Waldessen), then the
    // tight Steinbruch-Kehre hairpin (~30 m radius, the slowest corner on any
    // of the three circuits) that folds the track back south. A long
    // right-hander (Hangbogen) leads onto a westbound middle straight,
    // followed by the Birkenessen, a downhill left and the final Zielkurve
    // onto the main straight. Every corner type is represented.
    id: 'waldheim-gp',
    name: 'Waldheim Grand Prix Circuit',
    country: 'Germany',
    lengthKm: 4.73,
    width: 12,
    startProgress: 0,
    scenery: 'forest',
    desc: 'A technical forest circuit with fast sweepers, flowing esses and ' +
      'a tight quarry hairpin. Rewards rhythm and traction over raw power.',
    controlPoints: [
      // Main straight, heading east (collinear, z = 460).
      [-475, 460], [-250, 460], [-25, 460], [185, 460],
      // Falkenbogen: fast right sweeper turning north.
      [395, 410], [580, 285], [665, 125],
      // Short straight north up the east side.
      [700, -60], [695, -245],
      // Waldessen: right-left-right esses.
      [780, -410], [660, -550], [745, -685],
      // Steinbruch-Kehre: tight hairpin folding back south.
      [725, -825], [615, -885], [540, -765],
      // Descent south, inside the east straight.
      [475, -620], [435, -450],
      // Hangbogen: long right-hander onto the middle straight.
      [335, -310], [170, -240],
      // Middle straight, heading west.
      [-15, -220], [-200, -230],
      // Birkenessen: left-right kink pair.
      [-370, -160], [-510, -45],
      // Downhill left down the west side.
      [-620, 90], [-665, 270],
      // Zielkurve: final left onto the main straight.
      [-625, 430],
    ],
    corners: [
      { name: 'Falkenbogen', progress: 0.233 },
      { name: 'Waldessen', progress: 0.430 },
      { name: 'Steinbruch-Kehre', progress: 0.523 },
      { name: 'Hangbogen', progress: 0.661 },
      { name: 'Birkenessen', progress: 0.817 },
      { name: 'Zielkurve', progress: 0.967 },
    ],
  },
  {
    // Short, tight club circuit on the coast: a brief main straight
    // (eastbound) into the fast Curva del Faro right, a short east straight,
    // the slow Horquilla del Puerto hairpin-like left at the north-east, a
    // wavy esse section along the north edge (Esses de la Duna), the
    // Curva del Acantilado left down the west side and a final left
    // (Curva de la Meta) back onto the straight. Narrow, busy, and lapped
    // in well under a minute by quick cars — built for close club racing.
    id: 'brisa-del-mar',
    name: 'Circuito Brisa del Mar',
    country: 'Spain',
    lengthKm: 2.42,
    width: 11,
    startProgress: 0,
    scenery: 'coastal',
    desc: 'A short, narrow seaside club circuit: one fast sweeper, one slow ' +
      'hairpin and no room to relax. Ideal for close, scruffy racing.',
    controlPoints: [
      // Main straight, heading east.
      [-40, 260], [130, 260], [285, 250],
      // Curva del Faro: fast right sweeper turning north.
      [400, 185], [465, 85], [480, -30],
      // East straight, heading north.
      [465, -150], [430, -255],
      // Horquilla del Puerto: slow hairpin-like left at the north-east.
      [355, -330], [245, -345], [170, -300],
      // Esses de la Duna: wavy left-right along the north edge.
      [80, -335], [-25, -285], [-125, -330],
      // Curva del Acantilado: left sweeper down the west side.
      [-225, -290], [-300, -200], [-340, -85], [-330, 35],
      // Curva de la Meta: final left onto the main straight.
      [-275, 140], [-170, 200],
    ],
    corners: [
      { name: 'Curva del Faro', progress: 0.239 },
      { name: 'Horquilla del Puerto', progress: 0.474 },
      { name: 'Esses de la Duna', progress: 0.552 },
      { name: 'Curva del Acantilado', progress: 0.692 },
      { name: 'Curva de la Meta', progress: 0.890 },
    ],
  },
];

// Look up a circuit by id. Returns undefined for an unknown id.
export function trackById(id) {
  return TRACKS.find((track) => track.id === id);
}
