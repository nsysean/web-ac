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
// Monza replaced 30 Dec 2026 (reviewer 11) with a curvature-profile
// centreline measured 5,791.6 m (see Monza block); Spa x1.48804 (7005.5 m, after
// tightening the La Source entry and Bus Stop kink points), Brands Hatch
// Indy x0.80297 (1943.8 m). All within 0.03% of the real lengths.
// Corner `progress` values are the measured arc-length fraction of the
// named corner's control point on the shipped spline; because the base
// shapes are retained rather than traced, they approximate — not equal —
// the real apex fractions (e.g. Spa Bus Stop is at 0.957 of the real lap).

export const TRACKS = [
  {
    // Autodromo Nazionale Monza, GP layout: long pit straight NW-bound into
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
    tags: ['circuit', 'original', 'Italy'], outlineOrient: -35, // chip: pit straight bottom (rev11 geometry heads NW)
    lengthKm: 5.793,
    width: 12,
    startProgress: 0,
    scenery: 'parkland',
    desc: 'The Temple of Speed: a 5.793 km parkland autodrome of long ' +
      'straights broken by the Variante del Rettifilo and Variante della ' +
      'Roggia chicanes, Curva Grande, Lesmo 1 and 2, Variante Ascari and ' +
      'the Parabolica (Alboreto). Slipstreaming decides races here.',
    // Curvature-profile centreline (reviewer 11, 30 Dec 2026): designed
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
      [0, 0], [-16.4, -11.5], [-32.8, -23], [-49.2, -34.4], [-65.6, -45.9], [-82, -57.4],
      [-98.4, -68.9], [-114.8, -80.4], [-131.2, -91.9], [-147.6, -103.3], [-164, -114.8], [-180.4, -126.3],
      [-196.8, -137.8], [-213.2, -149.3], [-229.6, -160.8], [-246, -172.2], [-262.4, -183.7], [-278.8, -195.2],
      [-295.2, -206.7], [-311.6, -218.2], [-328, -229.6], [-344.4, -241.1], [-360.8, -252.6], [-377.2, -264.1],
      [-393.6, -275.6], [-410, -287.1], [-426.4, -298.5], [-442.8, -310], [-459.2, -321.5], [-475.6, -333],
      [-491.9, -344.5], [-508.3, -355.9], [-524.7, -367.4], [-541.1, -378.9], [-557.5, -390.4], [-573.9, -401.9],
      [-590.3, -413.4], [-606.7, -424.8], [-623.1, -436.3], [-639.5, -447.8], [-655.9, -459.3], [-672.3, -470.8],
      [-688.7, -482.3], [-705.1, -493.7], [-721.5, -505.2], [-737.9, -516.7], [-747.2, -532.9], [-753.1, -550.7],
      [-767.2, -564.7], [-781.3, -578.8], [-796.8, -594.3], [-810.9, -608.4], [-825, -622.5], [-839.1, -636.6],
      [-853.2, -650.7], [-867, -665.1], [-879.8, -680.4], [-891.4, -696.5], [-901.9, -713.5], [-911.2, -731.2],
      [-919.1, -749.4], [-925.8, -768.2], [-931.1, -787.5], [-935, -807], [-937.5, -826.8], [-938.6, -846.7],
      [-938.3, -866.7], [-936.6, -886.5], [-933.4, -906.2], [-928.9, -925.6], [-923.7, -945], [-918.5, -964.3],
      [-913.3, -983.6], [-908.2, -1003], [-903, -1022.3], [-897.8, -1041.6], [-892.6, -1061], [-887.5, -1080.3],
      [-882.3, -1099.6], [-877.1, -1118.9], [-871.9, -1138.3], [-866.7, -1157.6], [-861.6, -1176.9], [-856.4, -1196.3],
      [-851.2, -1215.6], [-846, -1234.9], [-840.8, -1254.3], [-835.7, -1273.6], [-830.5, -1292.9], [-825.3, -1312.3],
      [-820.1, -1331.6], [-814.9, -1350.9], [-809.8, -1370.2], [-804.6, -1389.6], [-799.4, -1408.9], [-794.2, -1428.2],
      [-789, -1447.6], [-783.9, -1466.9], [-778.7, -1486.2], [-773.5, -1505.6], [-768.3, -1524.9], [-763.1, -1544.2],
      [-758, -1563.5], [-752.8, -1582.9], [-747.6, -1602.2], [-742.4, -1621.5], [-737.2, -1640.9], [-732.1, -1660.2],
      [-726.9, -1679.5], [-725.8, -1699.1], [-734.5, -1716.8], [-737.8, -1736.2], [-730.9, -1754.6], [-718.9, -1770.5],
      [-706.9, -1786.5], [-694.9, -1802.4], [-682.9, -1818.4], [-670.8, -1834.3], [-658.8, -1850.2], [-646.8, -1866.2],
      [-634.8, -1882.1], [-622.8, -1898.1], [-610.8, -1914], [-598.8, -1929.9], [-586.8, -1945.9], [-574.7, -1961.8],
      [-562.7, -1977.8], [-549.8, -1993], [-533.4, -2004.3], [-514.5, -2010.8], [-494.5, -2011.7], [-474.7, -2009.6],
      [-454.8, -2007.5], [-435, -2005.5], [-415.1, -2003.4], [-395.3, -2001.3], [-375.4, -1999.2], [-355.6, -1997.1],
      [-335.7, -1995], [-313.9, -1992.7], [-294, -1990.6], [-274.2, -1988.6], [-254.4, -1986.5], [-234.5, -1984.4],
      [-214.7, -1982.2], [-197.2, -1974], [-185.9, -1958.2], [-177.4, -1940.1], [-169, -1921.9], [-160.5, -1903.8],
      [-152.1, -1885.6], [-143.6, -1867.5], [-135.2, -1849.4], [-126.7, -1831.2], [-118.2, -1813.1], [-109.8, -1795],
      [-101.3, -1776.8], [-92.9, -1758.7], [-84.4, -1740.5], [-76, -1722.4], [-67.5, -1704.3], [-59, -1686.1],
      [-50.6, -1668], [-42.1, -1649.9], [-33.7, -1631.7], [-25.2, -1613.6], [-16.8, -1595.4], [-8.3, -1577.3],
      [0.2, -1559.2], [8.6, -1541], [17.1, -1522.9], [25.5, -1504.8], [34, -1486.6], [42.4, -1468.5],
      [50.9, -1450.4], [59.4, -1432.2], [67.8, -1414.1], [76.3, -1395.9], [84.7, -1377.8], [93.2, -1359.7],
      [101.6, -1341.5], [110.2, -1323.4], [119.3, -1305.4], [129, -1287.7], [139.2, -1270.3], [148.9, -1254.9],
      [159.8, -1238.1], [170.7, -1221.3], [181.6, -1204.4], [192.6, -1187.6], [203.5, -1170.8], [214.4, -1154],
      [225.3, -1137.2], [236.3, -1120.3], [247.2, -1103.5], [258.1, -1086.7], [269, -1069.9], [279.9, -1053.1],
      [290.9, -1036.3], [301.8, -1019.4], [312.7, -1002.6], [323.6, -985.8], [337.1, -970.6], [355.4, -961.8],
      [373.4, -953.3], [389, -941.2], [401.6, -925.9], [410.6, -908.2], [415.4, -889], [416, -869.1],
      [412.8, -849.5], [412.9, -829.4], [413.9, -809.4], [415, -789.5], [416, -769.5], [417.1, -749.6],
      [418.1, -729.6], [419.2, -709.7], [420.2, -689.7], [421.2, -669.8], [422.3, -649.8], [423.3, -629.9],
      [424.4, -609.9], [425.4, -589.9], [426.5, -570], [427.5, -550], [428.6, -530.1], [429.6, -510.1],
      [430.7, -490.2], [431.7, -470.2], [432.7, -450.3], [433.8, -430.3], [434.8, -410.4], [435.9, -390.4],
      [436.9, -370.5], [438, -350.5], [439, -330.5], [440.1, -310.6], [441.1, -290.6], [442.2, -270.7],
      [443.2, -250.7], [444.2, -230.8], [445.3, -210.8], [446.3, -190.9], [447.4, -170.9], [448.4, -151],
      [449.5, -131], [450.5, -111.1], [451.6, -91.1], [452.6, -71.1], [453.7, -51.2], [454.7, -31.2],
      [455.8, -11.3], [456.8, 8.7], [457.8, 28.6], [458.9, 48.6], [459.9, 68.5], [461, 88.5],
      [462, 108.4], [463.1, 128.4], [464.1, 148.4], [465, 168.3], [461.7, 187.9], [452.8, 205.7],
      [437.7, 221.4], [420.2, 230.8], [400.7, 235], [380.9, 235.8], [361.1, 234.1], [341.8, 229.8],
      [323.2, 222.9], [305.6, 213.7], [289.1, 202.4], [272.7, 190.9], [256.3, 179.4], [239.8, 167.9],
      [223.4, 156.4], [207, 144.9], [190.5, 133.4], [174.1, 121.9], [157.7, 110.4], [141.3, 98.9],
      [124.8, 87.4], [108.4, 75.9], [92, 64.4], [75.6, 52.9], [59.1, 41.4], [42.7, 29.9],
      [26.3, 18.4], [9.9, 6.9],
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
