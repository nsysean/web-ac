// tracks.js — real circuit definitions (pure data, no three.js import).
//
// Coordinate convention:
//   controlPoints are [x, z] pairs in metres on the ground plane, forming a
//   CLOSED loop: the spline runs through every point in order and wraps from
//   the last point back to the first (the first point is NOT repeated).
//   Direction of travel is increasing index. controlPoints[0] sits on the
//   start/finish line, hence startProgress = 0 for every circuit here.
//   Elevation (Spa only so far) is a parallel `elevation: [y, ...]` array,
//   one centreline height in metres above the circuit's lowest point per
//   control point, so controlPoints stay [x, z] for every existing
//   consumer (minimap, select outline, scenery). Absent = flat (y = 0).
//   track.js interpolates y with a monotone cubic (no overshoot past the
//   datum extremes) and reports grade = dy per horizontal metre travelled.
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
//
// Elevation / width / kerb / pit-side data (round 2, 30 Dec 2026):
//   elevation:    [{ progress, y }] — metres above the circuit's lowest
//                 point, progress = start-relative lap fraction (same
//                 convention as corners). track.js smoothstep-interpolates
//                 it (wrapping) into per-sample y + grade, exposed via
//                 samples[].y, pointAt().y and sampleSurface().y. Mesh Y
//                 and car Y do NOT follow it yet (terrain + physics Y are
//                 a later round); do not read a flat render as flat data.
//                 track.js also accepts [x, y, z] control points or a
//                 parallel number array as elevation sources, so a future
//                 [x,y,z] conversion needs no sampler change — the
//                 profile below is the [x,y,z]-ready form (y per progress).
//   widthProfile: [{ progress, width }] — per-corner road width in metres,
//                 smoothstep-interpolated per sample; `width` stays the
//                 nominal width for UI/collision/grass consumers.
//   kerbWidth:    kerb ribbon width in metres (default 1.2 in track.js).
//   pitSide:      +1 = pit lane right of travel, -1 = left (default +1).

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
    kerbWidth: 1.2,
    pitSide: 1, // pit entry/exit right (recon monza-corners-deep)
    // Near-flat (recon: total relief <= 12.8 m, Lesmo 2 -> Ascari -4 m,
    // slight rise to Parabolica/pit straight). Build-spec smoothed profile,
    // 5.5 m relief — deliberately under the cap, no surveyed per-corner y
    // in recon. Lesmo 2 (0.500, y 10.5) -> Ascari (0.697, y 6.5) = -4.0 m.
    elevation: [
      { progress: 0.000, y: 6.0 }, // start/finish, pit straight
      { progress: 0.157, y: 7.0 }, // Variante del Rettifilo
      { progress: 0.213, y: 8.0 }, // Curva Grande
      { progress: 0.379, y: 9.0 }, // Variante della Roggia
      { progress: 0.440, y: 10.0 }, // Lesmo 1
      { progress: 0.500, y: 10.5 }, // Lesmo 2 (high point)
      { progress: 0.628, y: 8.0 }, // Curva del Serraglio
      { progress: 0.697, y: 6.5 }, // Variante Ascari (-4 m from Lesmo 2)
      { progress: 0.800, y: 5.5 }, // back straight
      { progress: 0.905, y: 5.0 }, // Parabolica (Alboreto), low point
      { progress: 0.960, y: 5.5 }, // Parabolica exit, rising to pit straight
    ],
    // Recon widths: 12 m nominal, Rettifilo/Roggia chicanes 9-10 m,
    // Grande/Parabolica entries 13-14 m. Ascari is the fast esse (wide
    // radii), kept at 11 m rather than pinched like the slow chicanes.
    // Shoulder points keep each pinch/flare local (~+-70 m transitions).
    widthProfile: [
      { progress: 0.000, width: 12 }, // pit straight
      { progress: 0.140, width: 12 },
      { progress: 0.150, width: 10 },
      { progress: 0.157, width: 9.5 }, // Rettifilo pinch
      { progress: 0.165, width: 10 },
      { progress: 0.178, width: 12 },
      { progress: 0.195, width: 13.5 }, // Curva Grande entry flare
      { progress: 0.213, width: 13 },
      { progress: 0.260, width: 12.5 },
      { progress: 0.340, width: 12 },
      { progress: 0.368, width: 10 },
      { progress: 0.379, width: 9.5 }, // Roggia pinch
      { progress: 0.390, width: 10.5 },
      { progress: 0.410, width: 12 },
      { progress: 0.440, width: 12 }, // Lesmo 1
      { progress: 0.500, width: 11.5 }, // Lesmo 2
      { progress: 0.560, width: 12 },
      { progress: 0.628, width: 12 }, // Serraglio
      { progress: 0.672, width: 11.5 },
      { progress: 0.697, width: 11 }, // Ascari
      { progress: 0.730, width: 12 },
      { progress: 0.800, width: 12 }, // back straight
      { progress: 0.870, width: 13 },
      { progress: 0.890, width: 13.5 }, // Parabolica entry flare
      { progress: 0.905, width: 13 },
      { progress: 0.950, width: 12.5 },
      { progress: 0.985, width: 12 },
    ],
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
    // 10-12 m; was 14, neither real nor AC-database 15).
    // Elevation (round2 T4-A1): `elevation` below is y in metres above the
    // lowest point (Paul Frere exit, CP36 = 0), one value per control
    // point in order, from the
    // recon profile (recon/tracks/spa-circuit.md §Elevation +
    // spa-corners-deep.md table): S/F +55, La Source +60, Eau Rouge valley
    // +35, Raidillon crest +73 (recon +75; CP13 sits just past the crest),
    // Kemmel climbing to Les Combes summit +102, Malmedy/Bruxelles/Ickx
    // +96/+69/+59 downhill, Pouhon +42 -> +38, Fagnes +28, Campus +7,
    // Paul Frere 0, Blanchimont +23 -> +32, Bus Stop +45, climb to S/F.
    // Relief exactly 102 m; total climbing ~127 m/lap (recon ~137 m; the
    // shipped plan geometry compresses La Source->Eau Rouge and the
    // Stavelot->Bus Stop climb, so local grades run slightly steeper than
    // the real circuit's smoothed profile — Raidillon peaks ~15-17%,
    // matching the quoted 15-18% local gradient).
    id: 'spa-francorchamps',
    name: 'Spa-Francorchamps',
    country: 'Belgium', city: 'Francorchamps', folder: 'spa',
    lengthM: 7004, pitBoxes: 24, run: 'clockwise', layoutCount: 1,
    reliefM: 102, // max-min centreline elevation (Les Combes vs Paul Frere)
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
    // Centreline elevation per control point (m above Paul Frere).
    elevation: [
      55, 57, 59, 60, 60, 59, 57, 53.5, 47.5, 41.5, 36.5, 35,
      57, 73, 81, 91, 99, 102, 96, 88, 80, 74, 69, 64,
      59, 54.5, 51, 46.5, 42, 38, 34, 30.5, 28, 22, 14, 7,
      0, 5, 13, 23, 32, 37.5, 41.5, 44, 45, 47, 50, 53,
      54,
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
    // Clearways R92, Clark Curve R214. Elevation profile below carries
    // the Paddock plunge (sampled y; mesh/car Y still flat, see header).
    id: 'brands-hatch-indy',
    name: 'Brands Hatch Indy',
    country: 'UK', city: 'West Kingsdown', folder: 'brands_hatch',
    lengthM: 1929, pitBoxes: 24, run: 'clockwise', layoutCount: 2,
    tags: ['circuit', 'dlc', 'UK'], outlineOrient: 'flipZ',
    lengthKm: 1.929,
    width: 11,
    kerbWidth: 0.9, // recon: narrow kerbs 0.8-1.0 m
    pitSide: 1, // inside/right of Brabham Straight (recon silent; assumed)
    // Bowl profile (recon build-spec, no surveyed elevation): Paddock
    // plunge -12..-15 m from the crest, Druids hairpin at the top of the
    // rise. Crest (0.130, y 13) -> bottom (0.210, y 0.5) = -12.5 m over
    // ~154 m (~8%); total relief 13.5 m (Druids y 14 over bottom y 0.5).
    elevation: [
      { progress: 0.000, y: 11.0 }, // start/finish, Brabham Straight
      { progress: 0.080, y: 12.0 }, // Brabham Straight crest
      { progress: 0.130, y: 13.0 }, // Paddock Hill entry crest
      { progress: 0.160, y: 7.0 }, // Paddock Hill Bend, plunging
      { progress: 0.210, y: 0.5 }, // bottom of the plunge (low point)
      { progress: 0.300, y: 6.0 }, // climb toward Druids
      { progress: 0.420, y: 14.0 }, // Druids, top of the rise (high point)
      { progress: 0.470, y: 12.0 }, // Druids exit, falling
      { progress: 0.510, y: 8.0 }, // Graham Hill Bend
      { progress: 0.570, y: 6.5 }, // Cooper Straight
      { progress: 0.617, y: 9.0 }, // Surtees, rising
      { progress: 0.680, y: 10.5 },
      { progress: 0.720, y: 10.0 }, // Clearways
      { progress: 0.820, y: 9.0 },
      { progress: 0.910, y: 10.0 }, // Clark Curve
      { progress: 0.960, y: 10.5 }, // onto Brabham Straight
    ],
    // Recon: 11 m keep, narrow pressure — technical corners 10.5 m,
    // Brabham/start straight and Clark exit 11.5 m.
    widthProfile: [
      { progress: 0.000, width: 11.5 }, // Brabham Straight
      { progress: 0.100, width: 11.5 },
      { progress: 0.160, width: 11 }, // Paddock Hill Bend
      { progress: 0.300, width: 11 },
      { progress: 0.420, width: 10.5 }, // Druids
      { progress: 0.510, width: 10.5 }, // Graham Hill Bend
      { progress: 0.570, width: 11 }, // Cooper Straight
      { progress: 0.617, width: 10.5 }, // Surtees
      { progress: 0.720, width: 11 }, // Clearways
      { progress: 0.910, width: 11.5 }, // Clark Curve
      { progress: 0.970, width: 11.5 },
    ],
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
  {
    // Silverstone GP layout, CLOCKWISE (round2 T4-A3, 30 Dec 2026).
    // Original curvature-profile centreline authored for web-ac (not traced):
    // Hamilton Straight -> Abbey (fast R) -> Farm Curve (L kink) -> Village
    // (slow R) -> The Loop (slow L) -> Aintree (L kink) -> Wellington
    // Straight -> Brooklands (L) -> Luffield (long R) -> Woodcote (R kink)
    // -> National straight -> Copse (fast R) -> Maggotts/Becketts/Chapel
    // esses (L-R-L-R) -> Hangar Straight -> Stowe (fast R) -> Vale (L) ->
    // Club (double-apex R). Closure solved by least-squares straight-length
    // adjustment (worst straight -24%: Wellington 760->581 m pre-scale),
    // uniformly scaled x1.0537, sampled every ~42 m (140 pts). Measured on
    // the shipped uniform Catmull-Rom spline: 5,890.9 m (real 5,891 m),
    // net +360 deg, 0 self-intersections. Third element of each point is a
    // relative elevation hint y in metres (relief 8 m; near-flat airfield) —
    // current spline consumers read only [x, z], so y is inert until the
    // world builder grows elevation support. Pit lane (the Wing, between
    // Club and Abbey) is on the RIGHT of travel; pitSide records that fact
    // (engine currently hardcodes a right-side pit lane, matching here).
    id: 'silverstone-gp',
    name: 'Silverstone GP',
    shortName: 'Silverstone', venue: 'Silverstone Circuit',
    country: 'UK', city: 'Silverstone', folder: 'silverstone',
    lengthM: 5891, pitBoxes: 24, run: 'clockwise', layoutCount: 4,
    tags: ['circuit', 'original', 'UK'], outlineOrient: 0,
    lengthKm: 5.891,
    width: 14,
    pitSide: 'right',
    startProgress: 0,
    scenery: 'parkland',
    desc: 'The 5.891 km home of British motorsport: Abbey, Farm Curve, ' +
      'Village, The Loop and Aintree in the Arena, Wellington Straight to ' +
      'Brooklands and Luffield, Copse, the Maggotts-Becketts-Chapel esses, ' +
      'Hangar Straight, Stowe, Vale and Club. Flat, wide and aero-critical.',
    controlPoints: [
      [0, 0, 5], [40.7, -10.9, 5], [81.3, -21.8, 5.1], [122, -32.7, 5.2],
      [162.7, -43.6, 5.4], [203.4, -54.5, 5.5], [244, -65.4, 5.7], [284.7, -76.3, 5.8],
      [326.1, -83.4, 5.9], [367.9, -79.6, 6], [407.2, -64.9, 5.9], [441.3, -40.4, 5.6],
      [468.2, -8.1, 5.2], [496.7, 22.8, 5], [530.3, 48, 4.8], [566.7, 69.2, 4.5],
      [603.2, 90.3, 4], [639.7, 111.3, 3.5], [675.8, 132.9, 3.1], [697.2, 168.1, 3],
      [689.8, 208.5, 2.5], [665.9, 243.2, 1.6], [655.7, 282.7, 1], [679.6, 315.6, 1.2],
      [717.6, 333.6, 1.6], [756.7, 349, 2], [798.3, 354.9, 2], [840.3, 352.1, 2.1],
      [882.2, 348.4, 2.2], [924.2, 344.8, 2.4], [966.1, 341.1, 2.6], [1008.1, 337.4, 2.8],
      [1050, 333.8, 2.9], [1092, 330.1, 3], [1133.9, 326.4, 3], [1175.9, 322.7, 3.1],
      [1217.8, 319.1, 3.2], [1259.8, 315.4, 3.4], [1301.7, 311.7, 3.5], [1343.7, 308.1, 3.7],
      [1385.6, 304.4, 3.9], [1427.5, 300.6, 4], [1465.8, 284.4, 4], [1489.3, 250.2, 4.1],
      [1503.7, 210.6, 4.4], [1524.1, 174.1, 4.7], [1558.6, 150.6, 5], [1599.9, 145.3, 5],
      [1639.3, 159.2, 5.3], [1668, 189.5, 5.6], [1684.8, 228, 5.9], [1692.8, 269.3, 6],
      [1691.5, 311.3, 6], [1681.9, 352.3, 6], [1671, 392.9, 6.1], [1660.1, 433.6, 6.1],
      [1649.2, 474.3, 6.2], [1638.3, 515, 6.2], [1627.4, 555.6, 6.3], [1616.5, 596.3, 6.4],
      [1605.6, 637, 6.4], [1594.7, 677.6, 6.5], [1583.8, 718.3, 6.6], [1572.9, 759, 6.7],
      [1562, 799.7, 6.7], [1551.1, 840.3, 6.8], [1540.2, 881, 6.9], [1529.3, 921.7, 6.9],
      [1518.4, 962.4, 6.9], [1504, 1001.8, 7], [1479.4, 1035.8, 7], [1446.1, 1061.4, 7],
      [1407, 1076.6, 7], [1365.2, 1080.2, 7.1], [1323.6, 1073.9, 7.2], [1282.1, 1066.6, 7.3],
      [1240.7, 1059.3, 7.5], [1199.2, 1052, 7.6], [1157.7, 1044.7, 7.7], [1116.3, 1037.4, 7.8],
      [1074.8, 1030.1, 7.9], [1033.1, 1024.4, 8], [991.1, 1026.5, 8], [950.4, 1036.9, 8.3],
      [911, 1051.6, 8.8], [869.2, 1053.6, 9], [829.4, 1040.7, 8.8], [789.8, 1027.2, 8.5],
      [748.2, 1031.3, 8.2], [706.6, 1037.3, 8], [664.6, 1035.6, 8], [623.5, 1026.7, 8],
      [582.8, 1015.8, 7.9], [542.1, 1004.9, 7.8], [501.5, 994.1, 7.7], [460.8, 983.2, 7.6],
      [420.1, 972.3, 7.5], [379.4, 961.4, 7.3], [338.8, 950.5, 7.2], [298.1, 939.6, 7.1],
      [257.4, 928.7, 7.1], [216.7, 917.8, 7], [176.1, 906.9, 7], [135.4, 896, 7],
      [94.7, 885.1, 6.9], [54.1, 874.2, 6.9], [13.4, 863.3, 6.8], [-27.3, 852.4, 6.7],
      [-68, 841.5, 6.6], [-108.6, 830.6, 6.5], [-149.3, 819.7, 6.4], [-190, 808.8, 6.3],
      [-230.7, 797.9, 6.2], [-271.3, 787, 6.1], [-311.2, 773.8, 6.1], [-345.8, 750, 6],
      [-371.5, 716.9, 6], [-386.1, 677.6, 6], [-388, 635.7, 5.9], [-377.5, 595, 5.8],
      [-363.1, 555.5, 5.7], [-348.7, 515.9, 5.5], [-334.3, 476.3, 5.4], [-319.9, 436.8, 5.3],
      [-305.5, 397.2, 5.1], [-291.1, 357.6, 5.1], [-277.4, 317.8, 5], [-283.1, 276.9, 5],
      [-306.7, 242, 5], [-330.9, 207.5, 5], [-348.9, 169.9, 5], [-346, 128.4, 5],
      [-322.4, 94.2, 5], [-284.7, 76.3, 5], [-244, 65.4, 5], [-203.4, 54.5, 5],
      [-162.7, 43.6, 5], [-122, 32.7, 5], [-81.3, 21.8, 5], [-40.7, 10.9, 5],
    ],
    corners: [
      { name: 'Abbey', progress: 0.068 },
      { name: 'Farm Curve', progress: 0.093 },
      { name: 'Village', progress: 0.135 },
      { name: 'The Loop', progress: 0.158 },
      { name: 'Aintree', progress: 0.181 },
      { name: 'Wellington Straight', progress: 0.241 },
      { name: 'Brooklands', progress: 0.300 },
      { name: 'Luffield', progress: 0.333 },
      { name: 'Woodcote', progress: 0.363 },
      { name: 'Copse', progress: 0.506 },
      { name: 'Maggotts', progress: 0.585 },
      { name: 'Becketts', progress: 0.605 },
      { name: 'Chapel', progress: 0.638 },
      { name: 'Hangar Straight', progress: 0.729 },
      { name: 'Stowe', progress: 0.829 },
      { name: 'Vale', progress: 0.903 },
      { name: 'Club', progress: 0.936 },
    ],
  },
  {
    // Autodromo Enzo e Dino Ferrari (Imola), GP layout, ANTI-CLOCKWISE
    // (round2 T4-A3, 30 Dec 2026). Original curvature-profile centreline
    // authored for web-ac (not traced): start straight -> Variante
    // Tamburello (L-R chicane) -> Variante Villeneuve (R-L, climbing) ->
    // Tosa (L hairpin) -> Piratella (fast L, crest) -> Acque Minerali
    // (R-L, downhill) -> Variante Alta (L-R chicane) -> Rivazza 1/2 (L, L,
    // downhill) -> flat-out run to the line (old Variante Bassa removed).
    // Closure solved by least-squares straight-length adjustment (worst
    // straight +40%: Tosa-Piratella climb 480->671 m pre-scale), uniformly
    // scaled x0.9705, sampled every ~37 m (133 pts). Measured on the
    // shipped uniform Catmull-Rom spline: 4,909.0 m (real 4,909 m),
    // net -360 deg, 0 self-intersections. Third element of each point is a
    // relative elevation hint y in metres (relief 34 m, matching the real
    // 38-72 m ASL range in recon; crest at Piratella, low at Tamburello) —
    // current spline consumers read only [x, z], so y is inert until the
    // world builder grows elevation support. Pit lane is on the LEFT of
    // travel (inside the anti-clockwise loop); pitSide records that fact —
    // GAP: engine currently hardcodes a right-side pit lane, so the built
    // pit lane will sit on the wrong side until track.js honours pitSide.
    id: 'imola',
    name: 'Autodromo Enzo e Dino Ferrari',
    shortName: 'Imola', venue: 'Autodromo Enzo e Dino Ferrari',
    country: 'Italy', city: 'Imola', folder: 'imola',
    lengthM: 4909, pitBoxes: 24, run: 'anti-clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'Italy'], outlineOrient: 0,
    lengthKm: 4.909,
    width: 12,
    pitSide: 'left',
    startProgress: 0,
    scenery: 'parkland',
    desc: 'The 4.909 km anti-clockwise parkland circuit on the Santerno: ' +
      'the Tamburello and Villeneuve chicanes, Tosa hairpin, Piratella, ' +
      'Acque Minerali, Variante Alta and the Rivazza double-left. Kerbs ' +
      'and gradient decide laps here; run-off is scarce.',
    controlPoints: [
      [0, 0, 10], [-30.3, -21.2, 10], [-60.5, -42.4, 9.8], [-90.8, -63.6, 9.6],
      [-121.1, -84.8, 9.3], [-151.3, -106, 9], [-181.6, -127.2, 8.6], [-211.9, -148.4, 8.2],
      [-242.1, -169.5, 7.8], [-272.4, -190.7, 7.5], [-302.7, -211.9, 7.1], [-332.9, -233.1, 6.8],
      [-363.2, -254.3, 6.5], [-393.5, -275.5, 6.2], [-423.7, -296.7, 6.1], [-455.4, -315.4, 6],
      [-491.6, -313.8, 6.1], [-527.9, -314.3, 6.5], [-560.4, -331.8, 7.1], [-592.4, -350.2, 7.9],
      [-624.4, -368.7, 8.8], [-656.4, -387.2, 9.8], [-688.4, -405.7, 10.7], [-720.4, -424.1, 11.7],
      [-752.4, -442.6, 12.6], [-784.4, -461.1, 13.3], [-816.4, -479.6, 13.8], [-847.5, -499.3, 14],
      [-863.5, -531.8, 14.1], [-884.9, -561, 14.7], [-918.1, -577.2, 15.7], [-951.5, -592.8, 16.9],
      [-985, -608.5, 18.4], [-1018.5, -624.1, 20.1], [-1052, -639.7, 21.8], [-1085.5, -655.3, 23.6],
      [-1119, -670.9, 25.3], [-1152.5, -686.5, 26.8], [-1186, -702.1, 28.1], [-1219.4, -717.8, 29.1],
      [-1253.1, -733, 29.8], [-1288.4, -728.4, 30], [-1306.7, -697.8, 30.1], [-1309.9, -661, 30.3],
      [-1313.2, -624.2, 30.6], [-1316.4, -587.3, 31], [-1319.6, -550.5, 31.6], [-1322.8, -513.7, 32.1],
      [-1326, -476.9, 32.8], [-1329.3, -440.1, 33.5], [-1332.5, -403.3, 34.2], [-1335.7, -366.5, 34.9],
      [-1338.9, -329.7, 35.7], [-1342.1, -292.9, 36.4], [-1345.4, -256.1, 37.1], [-1348.6, -219.3, 37.7],
      [-1351.8, -182.5, 38.3], [-1355, -145.7, 38.9], [-1358.2, -108.8, 39.3], [-1361.5, -72, 39.7],
      [-1363.5, -35.2, 39.9], [-1353.7, 0.2, 40], [-1330.8, 28.9, 39.9], [-1298.7, 46.6, 39.5],
      [-1263.9, 59.2, 38.9], [-1229.2, 71.9, 38.1], [-1194.5, 84.5, 37], [-1159.8, 97.1, 35.9],
      [-1125.1, 109.8, 34.6], [-1090.3, 122.4, 33.2], [-1055.6, 135, 31.8], [-1020.9, 147.7, 30.5],
      [-986.2, 160.3, 29.1], [-951.5, 173, 27.9], [-916.7, 185.6, 26.7], [-882, 198.2, 25.7],
      [-847.3, 210.9, 24.9], [-812.6, 223.5, 24.4], [-778.4, 237.5, 24], [-754.4, 264.8, 24],
      [-742.8, 299.8, 24.2], [-717.8, 326.3, 24.5], [-683.1, 338.5, 24.9], [-647.4, 348, 25.4],
      [-611.7, 357.6, 26], [-576, 367.1, 26.7], [-540.3, 376.7, 27.3], [-504.6, 386.3, 28.1],
      [-468.9, 395.8, 28.8], [-433.3, 405.4, 29.5], [-397.6, 415, 30.1], [-361.9, 424.5, 30.7],
      [-326.2, 434.1, 31.2], [-290.5, 443.6, 31.6], [-254.8, 453.2, 31.9], [-218.9, 461.3, 32],
      [-185.1, 448.6, 31.9], [-150.3, 439.1, 31.7], [-113.9, 445.3, 31.3], [-77.5, 451.7, 30.7],
      [-41.1, 458.1, 30.1], [-4.7, 464.5, 29.3], [31.7, 471, 28.5], [68.1, 477.4, 27.6],
      [104.5, 483.8, 26.7], [140.8, 490.2, 25.8], [177.2, 496.6, 25], [213.6, 503, 24.2],
      [250, 509.4, 23.5], [286.4, 515.9, 22.9], [322.8, 522.3, 22.4], [359.3, 527.4, 22.1],
      [394.6, 518.1, 22], [421, 492.8, 21.5], [435, 458.7, 20.1], [447.7, 424, 18.5],
      [460.3, 389.3, 17], [466.5, 353.3, 16.1], [452.5, 319.7, 16], [423.7, 296.7, 15.8],
      [393.5, 275.5, 15.5], [363.2, 254.3, 15.2], [332.9, 233.1, 14.7], [302.7, 211.9, 14.2],
      [272.4, 190.7, 13.7], [242.1, 169.5, 13.1], [211.9, 148.4, 12.5], [181.6, 127.2, 12],
      [151.3, 106, 11.4], [121.1, 84.8, 11], [90.8, 63.6, 10.6], [60.5, 42.4, 10.3],
      [30.3, 21.2, 10.1],
    ],
    corners: [
      { name: 'Variante Tamburello', progress: 0.115 },
      { name: 'Variante Villeneuve', progress: 0.205 },
      { name: 'Tosa', progress: 0.308 },
      { name: 'Piratella', progress: 0.460 },
      { name: 'Acque Minerali', progress: 0.590 },
      { name: 'Variante Alta', progress: 0.717 },
      { name: 'Rivazza 1', progress: 0.842 },
      { name: 'Rivazza 2', progress: 0.882 },
    ],
  },
];

// Look up a circuit by id. Returns undefined for an unknown id.
export function trackById(id) {
  return TRACKS.find((track) => track.id === id);
}
