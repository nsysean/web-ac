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
//                 convention as corners). track.js monotone-cubic
//                 interpolates it (wrapping) into per-sample y + grade,
//                 exposed via samples[].y, pointAt().y and
//                 sampleSurface().y. Mesh Y and car Y do NOT follow it
//                 yet (terrain + physics Y are a later round); do not
//                 read a flat render as flat data. track.js also accepts
//                 a parallel number array (Spa) or [x, z, y] control
//                 points (Silverstone/Imola) as elevation sources.
//   widthProfile: [{ progress, width }] — per-corner road width in metres,
//                 smoothstep-interpolated per sample; `width` stays the
//                 nominal width for UI/collision/grass consumers.
//   kerbWidth:    kerb ribbon width in metres (default 1.2 in track.js).
//   pitSide:      +1/'right' or -1/'left' of travel (default right).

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
      55, 57, 59, 60, 60, 59, 56.5, 53, 47.5, 42, 36.5, 35,
      53, 73, 81, 91, 99, 102, 96, 88, 80, 74, 69, 64,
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
    // rise. Crest (0.120, y 13) -> bottom (0.210, y 0.5) = -12.5 m over
    // ~174 m; total relief 13.5 m (Druids y 14 over bottom y 0.5).
    elevation: [
      { progress: 0.000, y: 11.0 }, // start/finish, Brabham Straight
      { progress: 0.080, y: 12.0 }, // Brabham Straight crest
      { progress: 0.120, y: 13.0 }, // Paddock Hill entry crest
      { progress: 0.160, y: 8.0 }, // Paddock Hill Bend, plunging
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
  {
    // Circuit Zandvoort, modern GP layout, CLOCKWISE (round2 T4-A5,
    // 30 Dec 2026). NOTE spec change vs recon: recon/tracks describes the
    // AC-era pre-2020 circuit (4.307 km, unbanked); this entry is the
    // current 4.259 km / 14-turn layout with steep banking added for F1's
    // 2021 return -- Hugenholtzbocht (T3) ~19 deg, Arie Luyendykbocht
    // (T14) ~18 deg, recorded in `banking` below. The spline itself is
    // flat (no camber in the world builder yet), so banking is data only.
    // Original curvature-profile centreline authored for web-ac (not
    // traced): pit straight -> Tarzanbocht (R170 hairpin) -> Gerlachbocht
    // (R55) -> Hugenholtzbocht (banked L165 bowl) -> Hunserug (R25) ->
    // Slotemakerbocht (L35) -> T6 (R37) -> Scheivlak (fast R110) ->
    // Mastersbocht (R75) -> Bocht 9 (R120) -> Bocht 10 (L135) -> Hans
    // Ernst chicane (R80/L140) -> Bocht 13 (R80) -> Arie Luyendykbocht
    // (banked R83) onto the pit straight. 10 right / 4 left. Closure
    // solved on the Scheivlak->Masters (320->464 m) and Bocht 10->Hans
    // Ernst (200->131 m) straights, uniformly scaled x0.9828, sampled
    // every ~20 m (217 pts). Measured on the shipped uniform Catmull-Rom
    // spline: 4,259.0 m, net +360 deg, 0 self-intersections, closest
    // non-adjacent sections 41 m apart (Hunserug run vs pit straight).
    // Third element of each point is a relative elevation hint y in
    // metres (dune relief 15 m, crest at Scheivlak), consumed by
    // track.js as an elevation source (see header). The `banking` list
    // is data only: track.js has no banking/camber model yet, so the
    // ribbon stays laterally flat through T3/T14. Pit lane RIGHT.
    id: 'zandvoort',
    name: 'Circuit Zandvoort',
    shortName: 'Zandvoort', venue: 'Circuit Zandvoort',
    country: 'Netherlands', city: 'Zandvoort', folder: 'zandvoort',
    lengthM: 4259, pitBoxes: 18, run: 'clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'Netherlands'], outlineOrient: 0,
    lengthKm: 4.259,
    width: 12,
    pitSide: 'right',
    elevationM: 15,
    banking: [
      { corner: 'Hugenholtzbocht', progress: 0.230, degrees: 19 },
      { corner: 'Arie Luyendykbocht', progress: 0.934, degrees: 18 },
    ],
    startProgress: 0,
    scenery: 'coastal',
    desc: 'The 4.259 km dune circuit on the North Sea coast: the Tarzan ' +
      'hairpin, the 19-degree banked Hugenholtz bowl, flat-out Scheivlak, ' +
      'Masters, the Hans Ernst chicane and the 18-degree banked Arie ' +
      'Luyendyk final corner. Narrow, undulating, gravel at every exit.',
    controlPoints: [
      [-487, 82.6, 4], [-487, 62.9, 4], [-487, 43.3, 4], [-487, 23.7, 4],
      [-487, 4, 4.1], [-487, -15.6, 4.1], [-487, -35.2, 4.1], [-487, -54.9, 4.2],
      [-487, -74.5, 4.2], [-487, -94.1, 4.3], [-487, -113.8, 4.3], [-487, -133.4, 4.4],
      [-487, -153, 4.4], [-487, -172.7, 4.5], [-487, -192.3, 4.6], [-487, -211.9, 4.6],
      [-487, -231.6, 4.7], [-487, -251.2, 4.7], [-487, -270.8, 4.8], [-487, -290.5, 4.8],
      [-487, -310.1, 4.9], [-487, -329.7, 4.9], [-486.3, -349.3, 4.9], [-480.5, -368, 5],
      [-469.4, -384.1, 5], [-453.9, -396, 5], [-435.6, -402.7, 5], [-416, -403.5, 5],
      [-397.2, -398.4, 5.1], [-380.7, -387.8, 5.2], [-368.3, -372.7, 5.4], [-361, -354.6, 5.6],
      [-357.4, -335.3, 5.9], [-354, -316, 6.1], [-350.6, -296.7, 6.4], [-347.2, -277.3, 6.6],
      [-343.8, -258, 6.8], [-340.6, -238.6, 6.9], [-340.7, -219, 7], [-345.1, -199.9, 7],
      [-353.6, -182.3, 7.1], [-365.8, -167, 7.2], [-379.7, -153.1, 7.4], [-393.6, -139.2, 7.6],
      [-407.5, -125.3, 7.9], [-421.4, -111.4, 8.2], [-434.7, -97, 8.4], [-443.3, -79.5, 8.7],
      [-445.7, -60.1, 8.9], [-441.7, -41, 9], [-431.7, -24.3, 9], [-416.7, -11.7, 9.1],
      [-398.5, -4.8, 9.2], [-378.9, -4.2, 9.4], [-360.3, -9.9, 9.8], [-343.2, -19.6, 10.2],
      [-326.2, -29.5, 10.6], [-309.2, -39.3, 11.1], [-292.2, -49.1, 11.7], [-275.2, -58.9, 12.2],
      [-258.2, -68.7, 12.8], [-241.2, -78.5, 13.4], [-224.2, -88.4, 13.9], [-207.2, -98.2, 14.4],
      [-190.2, -108, 14.9], [-173.2, -117.8, 15.3], [-156.2, -127.6, 15.6], [-139.2, -137.4, 15.8],
      [-121.8, -146.6, 16], [-103.6, -153.7, 16], [-84.6, -158.8, 15.9], [-65.2, -161.6, 15.8],
      [-45.6, -163.3, 15.5], [-26.1, -165, 15.2], [-6.5, -166.8, 14.9], [13.1, -168.5, 14.6],
      [32.6, -170.2, 14.3], [52, -173.2, 14.1], [70.8, -178.9, 14], [88.6, -187, 14],
      [105.1, -197.6, 14.2], [120.4, -210, 14.4], [135.4, -222.6, 14.8], [150.4, -235.2, 15.1],
      [165.5, -247.8, 15.5], [180.8, -260.2, 15.7], [197.3, -270.8, 15.9], [214.9, -279.3, 16],
      [233.5, -285.7, 16], [252.7, -289.7, 16.2], [272.2, -291.5, 16.4], [291.8, -292.5, 16.6],
      [311.4, -293.5, 16.9], [331.1, -294.5, 17.3], [350.7, -293.7, 17.6], [370, -290.4, 18],
      [388.8, -284.7, 18.3], [406.6, -276.6, 18.6], [423.3, -266.2, 18.8], [438.5, -253.8, 18.9],
      [452, -239.6, 19], [463.5, -223.7, 19], [473, -206.5, 18.9], [480.1, -188.3, 18.9],
      [484.8, -169.2, 18.7], [487, -149.7, 18.6], [486.7, -130.1, 18.4], [483.9, -110.7, 18.1],
      [478.8, -91.8, 17.9], [473, -73, 17.6], [467.3, -54.2, 17.2], [461.5, -35.4, 16.9],
      [455.8, -16.7, 16.5], [450.1, 2.1, 16.1], [444.3, 20.9, 15.7], [438.6, 39.7, 15.3],
      [432.8, 58.4, 14.9], [427.1, 77.2, 14.5], [421.4, 96, 14.1], [415.6, 114.8, 13.6],
      [409.9, 133.5, 13.2], [404.1, 152.3, 12.8], [398.4, 171.1, 12.4], [392.7, 189.9, 12.1],
      [386.9, 208.6, 11.7], [381.2, 227.4, 11.4], [375.4, 246.2, 11.1], [369.7, 265, 10.9],
      [364, 283.7, 10.6], [358.2, 302.5, 10.4], [352.5, 321.3, 10.3], [346.7, 340.1, 10.1],
      [338.4, 357.8, 10.1], [326.2, 373.1, 10], [310.7, 385.1, 10], [292.9, 393.3, 10],
      [273.7, 397, 9.9], [254.1, 396.8, 9.8], [234.4, 396.1, 9.7], [214.8, 395.5, 9.5],
      [195.2, 394.8, 9.4], [175.6, 394.1, 9.3], [156.3, 390.6, 9.1], [138.8, 381.9, 9.1],
      [124.3, 368.8, 9], [113.9, 352.1, 9], [108.5, 333.3, 9], [108.5, 313.8, 8.9],
      [113.8, 294.9, 8.8], [123.6, 277.9, 8.7], [134, 261.3, 8.6], [144.4, 244.6, 8.4],
      [154.8, 228, 8.3], [165.2, 211.3, 8.2], [172.8, 193.3, 8.1], [174.1, 173.8, 8],
      [169, 155, 8], [158, 138.8, 8], [142.3, 127.2, 7.9], [123.7, 121.3, 7.8],
      [104.2, 121.8, 7.6], [85, 126.1, 7.3], [65.9, 130.5, 7.1], [46.8, 135, 6.8],
      [27.6, 139.4, 6.5], [8.5, 143.8, 6.3], [-10.6, 148.2, 6.1], [-29.8, 151.9, 6],
      [-48.6, 147.2, 6], [-61.7, 133, 6], [-69.6, 115, 6], [-77.2, 97, 6],
      [-87, 80.2, 6], [-104.1, 71.2, 6], [-123.2, 73.6, 6], [-137.6, 86.4, 6],
      [-144.3, 104.8, 6], [-150.1, 123.6, 5.9], [-155.8, 142.3, 5.9], [-161.6, 161.1, 5.8],
      [-167.3, 179.9, 5.7], [-173, 198.7, 5.6], [-178.8, 217.4, 5.6], [-184.5, 236.2, 5.5],
      [-190.3, 255, 5.4], [-196, 273.8, 5.3], [-201.7, 292.5, 5.2], [-207.5, 311.3, 5.2],
      [-213.2, 330.1, 5.1], [-219.7, 348.6, 5.1], [-229.5, 365.6, 5], [-242.6, 380.1, 5],
      [-258.5, 391.6, 5], [-276.4, 399.5, 5], [-295.6, 403.5, 5.1], [-315.2, 403.4, 5.2],
      [-334.7, 401, 5.3], [-354.1, 398.7, 5.5], [-373.6, 396.3, 5.6], [-392.9, 392.5, 5.7],
      [-411.4, 385.9, 5.9], [-428.6, 376.6, 5.9], [-444.2, 364.7, 6], [-457.8, 350.6, 6],
      [-469.1, 334.5, 6], [-477.8, 317, 5.9], [-483.7, 298.3, 5.7], [-486.7, 278.9, 5.6],
      [-487, 259.3, 5.4], [-487, 239.6, 5.2], [-487, 220, 5], [-487, 200.4, 4.7],
      [-487, 180.7, 4.5], [-487, 161.1, 4.4], [-487, 141.5, 4.2], [-487, 121.8, 4.1],
      [-487, 102.2, 4],
    ],
    corners: [
      { name: 'Tarzanbocht', progress: 0.121 },
      { name: 'Gerlachbocht', progress: 0.179 },
      { name: 'Hugenholtzbocht', progress: 0.230 },
      { name: 'Hunserug', progress: 0.318 },
      { name: 'Slotemakerbocht', progress: 0.361 },
      { name: 'Turn 6', progress: 0.401 },
      { name: 'Scheivlak', progress: 0.462 },
      { name: 'Mastersbocht', progress: 0.616 },
      { name: 'Bocht 9', progress: 0.667 },
      { name: 'Bocht 10', progress: 0.721 },
      { name: 'Hans Ernst 11', progress: 0.774 },
      { name: 'Hans Ernst 12', progress: 0.799 },
      { name: 'Bocht 13', progress: 0.884 },
      { name: 'Arie Luyendykbocht', progress: 0.934 },
    ],
  },
  {
    // Red Bull Ring, GP layout, CLOCKWISE (round2 T4-A5, 30 Dec 2026).
    // Length 4.318 km is the F1 re-measured figure (recon/tracks AC-era
    // value 4.326 km, same layout; the MotoGP T2 chicane is NOT used).
    // Original curvature-profile centreline authored for web-ac (not
    // traced): pit straight -> Niki Lauda Kurve (R80, uphill) -> T2 left
    // kink -> Remus (R130 hairpin at the top of the climb) -> downhill
    // straight -> Schlossgold (R135) -> T5 (fast R45) -> Rauch (L125) ->
    // Wuerth (L110) -> T8 (fast R50) -> Jochen Rindt Kurve (R75) -> Red
    // Bull Mobile (R90) onto the pit straight. 7 right / 3 left.
    // Closure solved on the Remus->Schlossgold downhill (560->658 m) and
    // Wuerth->T8 (240->132 m) straights, uniformly scaled x1.0257,
    // sampled every ~20 m (211 pts). Measured on the shipped uniform
    // Catmull-Rom spline: 4,318.0 m, net +360 deg, 0 self-intersections,
    // closest non-adjacent sections 75 m apart. Third element of each
    // point is a relative elevation hint y in metres: 65 m relief, low
    // at the pit straight, crest at Remus, matching the real max
    // gradients (12% climb to Remus, 9.3% descent) in profile, consumed
    // by track.js as an elevation source (see header). Pit lane RIGHT.
    id: 'red-bull-ring',
    name: 'Red Bull Ring',
    shortName: 'Red Bull Ring', venue: 'Red Bull Ring',
    country: 'Austria', city: 'Spielberg', folder: 'red_bull_ring',
    lengthM: 4318, pitBoxes: 24, run: 'clockwise', layoutCount: 2,
    tags: ['circuit', 'dlc', 'Austria'], outlineOrient: 0,
    lengthKm: 4.318,
    width: 13,
    pitSide: 'right',
    elevationM: 65,
    startProgress: 0,
    scenery: 'alpine',
    desc: 'The 4.318 km Styrian rollercoaster: three long straights ' +
      'separated by the uphill Niki Lauda Kurve and Remus hairpin, then a ' +
      '65 m descent through Schlossgold, Rauch, Wuerth and the Jochen ' +
      'Rindt Kurve. Short lap, huge gradients, heavy braking zones.',
    controlPoints: [
      [-486, 194.9, 0], [-486, 174.4, 0], [-486, 153.9, 0.1], [-486, 133.5, 0.3],
      [-486, 113, 0.5], [-486, 92.5, 0.8], [-486, 72.1, 1.1], [-486, 51.6, 1.4],
      [-486, 31.1, 1.8], [-486, 10.7, 2.2], [-486, -9.8, 2.6], [-486, -30.3, 3.1],
      [-486, -50.8, 3.5], [-486, -71.2, 3.9], [-486, -91.7, 4.3], [-486, -112.2, 4.7],
      [-486, -132.6, 5], [-486, -153.1, 5.3], [-486, -173.6, 5.6], [-486, -194, 5.8],
      [-485.2, -214.5, 5.9], [-478.8, -233.8, 6], [-466.5, -250, 6], [-449.6, -261.3, 6.1],
      [-429.9, -266.7, 6.4], [-409.7, -270.2, 6.8], [-389.6, -273.8, 7.4], [-369.4, -277.3, 8.1],
      [-349.3, -280.9, 8.9], [-329.1, -284.4, 9.9], [-309, -288, 11], [-288.8, -291.6, 12.2],
      [-268.6, -295.1, 13.5], [-248.5, -298.7, 14.9], [-228.3, -302.2, 16.4], [-208.2, -305.8, 17.9],
      [-188, -309.3, 19.5], [-167.9, -312.9, 21.2], [-147.7, -316.4, 22.8], [-127.5, -320, 24.5],
      [-107.4, -323.5, 26.1], [-87.2, -327.1, 27.8], [-67.1, -330.7, 29.4], [-46.9, -334.2, 30.9],
      [-26.8, -337.8, 32.4], [-6.6, -341.3, 33.9], [13.6, -344.9, 35.2], [33.7, -348.4, 36.5],
      [53.9, -352, 37.6], [74, -355.5, 38.7], [94.2, -359.1, 39.6], [114.3, -362.6, 40.3],
      [134.5, -366.2, 41], [154.7, -369.8, 41.4], [174.8, -373.3, 41.8], [194.8, -377.5, 42],
      [214.7, -382.7, 42], [234.2, -388.7, 42.5], [253.5, -395.5, 43.6], [272.7, -402.5, 45.1],
      [292, -409.5, 47.1], [311.2, -416.5, 49.5], [330.4, -423.5, 52], [349.7, -430.5, 54.7],
      [368.9, -437.5, 57.2], [388.1, -444.5, 59.6], [407.4, -451.5, 61.6], [426.6, -458.5, 63.3],
      [446.7, -461.5, 64.4], [465.9, -455.2, 64.9], [480, -440.7, 65], [486, -421.3, 64.9],
      [482.6, -401.3, 64.7], [475.6, -382.1, 64.4], [468.6, -362.9, 64], [461.6, -343.6, 63.5],
      [454.6, -324.4, 63], [447.6, -305.2, 62.3], [440.6, -285.9, 61.6], [433.6, -266.7, 60.8],
      [426.6, -247.5, 59.9], [419.6, -228.2, 59], [412.6, -209, 58], [405.6, -189.8, 56.9],
      [398.6, -170.5, 55.9], [391.6, -151.3, 54.7], [384.6, -132.1, 53.6], [377.6, -112.8, 52.4],
      [370.6, -93.6, 51.2], [363.6, -74.4, 49.9], [356.6, -55.1, 48.7], [349.6, -35.9, 47.5],
      [342.6, -16.7, 46.3], [335.6, 2.6, 45.1], [328.6, 21.8, 44], [321.6, 41, 42.8],
      [314.6, 60.3, 41.8], [307.6, 79.5, 40.7], [300.6, 98.7, 39.7], [293.6, 118, 38.8],
      [286.6, 137.2, 38], [279.6, 156.4, 37.2], [272.6, 175.7, 36.5], [265.6, 194.9, 35.9],
      [258.6, 214.1, 35.3], [251.5, 233.3, 34.9], [241.2, 251, 34.5], [226.6, 265.3, 34.3],
      [208.9, 275.2, 34.1], [189.1, 280.2, 34], [168.7, 279.7, 34], [149.1, 274, 33.9],
      [131.8, 263.3, 33.7], [117.8, 248.4, 33.4], [108, 230.4, 33.1], [99.4, 211.9, 32.8],
      [90.7, 193.3, 32.4], [82.1, 174.8, 32], [73.4, 156.2, 31.5], [64.8, 137.7, 31.2],
      [56.1, 119.1, 30.8], [47.6, 100.5, 30.5], [40.5, 81.3, 30.3], [35.5, 61.5, 30.1],
      [32.6, 41.2, 30], [31.9, 20.8, 30], [33.2, 0.4, 29.9], [36.8, -19.8, 29.7],
      [42.4, -39.4, 29.4], [49.3, -58.7, 29], [56.3, -77.9, 28.5], [63.3, -97.2, 28.1],
      [70.3, -116.4, 27.6], [76, -136, 27.1], [77.9, -156.4, 26.7], [75.8, -176.7, 26.4],
      [69.8, -196.2, 26.2], [60.1, -214.2, 26], [47.1, -229.9, 26], [31.2, -242.9, 25.9],
      [13.2, -252.5, 25.7], [-6.4, -258.4, 25.5], [-26.7, -260.4, 25.1], [-47, -258.3, 24.6],
      [-66.9, -253.3, 24.1], [-86.6, -248, 23.6], [-106.4, -242.7, 23], [-126.2, -237.4, 22.4],
      [-145.9, -232.1, 21.9], [-165.7, -226.8, 21.4], [-185.5, -221.4, 20.9], [-204.2, -213.4, 20.6],
      [-220.9, -201.6, 20.3], [-234.6, -186.4, 20.1], [-244.7, -168.7, 20], [-250.7, -149.2, 20],
      [-252.4, -128.8, 19.8], [-249.7, -108.6, 19.5], [-242.7, -89.4, 19.1], [-231.9, -72, 18.7],
      [-220.2, -55.3, 18.1], [-208.5, -38.5, 17.5], [-196.7, -21.7, 16.9], [-185, -5, 16.3],
      [-173.2, 11.8, 15.7], [-161.5, 28.6, 15.2], [-150.2, 45.6, 14.7], [-140.7, 63.7, 14.4],
      [-133.1, 82.7, 14.1], [-127.5, 102.4, 14], [-124.1, 122.6, 14], [-122.8, 143, 13.9],
      [-123.6, 163.4, 13.6], [-126.6, 183.7, 13.3], [-131.5, 203.5, 12.8], [-136.8, 223.3, 12.3],
      [-142.1, 243.1, 11.7], [-147.4, 262.9, 11.1], [-152.6, 282.6, 10.4], [-157.9, 302.4, 9.8],
      [-163.2, 322.2, 9.2], [-168.5, 341.9, 8.6], [-173.8, 361.7, 8.1], [-179.4, 381.4, 7.6],
      [-187.6, 400.1, 7.3], [-198.9, 417.1, 7.1], [-213, 432, 7], [-229.4, 444.1, 7],
      [-247.7, 453.3, 6.8], [-267.3, 459.1, 6.6], [-287.6, 461.5, 6.2], [-308.1, 461.5, 5.8],
      [-328.5, 461.5, 5.3], [-349, 461.5, 4.8], [-369.5, 461.5, 4.3], [-389.9, 461.5, 3.8],
      [-410.4, 461.3, 3.5], [-430.4, 457.1, 3.2], [-448.7, 448.2, 3], [-464.3, 435, 3],
      [-476.2, 418.4, 2.9], [-483.5, 399.3, 2.8], [-486, 379.1, 2.5], [-486, 358.6, 2.2],
      [-486, 338.1, 1.8], [-486, 317.7, 1.5], [-486, 297.2, 1.1], [-486, 276.7, 0.7],
      [-486, 256.3, 0.4], [-486, 235.8, 0.2], [-486, 215.3, 0],
    ],
    corners: [
      { name: 'Niki Lauda Kurve', progress: 0.103 },
      { name: 'Turn 2', progress: 0.264 },
      { name: 'Remus', progress: 0.329 },
      { name: 'Schlossgold', progress: 0.518 },
      { name: 'Turn 5', progress: 0.590 },
      { name: 'Rauch', progress: 0.653 },
      { name: 'Würth', progress: 0.731 },
      { name: 'Turn 8', progress: 0.803 },
      { name: 'Jochen Rindt Kurve', progress: 0.883 },
      { name: 'Red Bull Mobile', progress: 0.942 },
    ],
  },
  {
    // Nürburgring GP-Strecke, GP layout (with Mercedes Arena), CLOCKWISE
    // (round2 T4-A4, 30 Dec 2026). Curvature-profile centreline designed
    // from recon sequence (gap-remaining-scenery: Haug-Haken T1, Mercedes
    // Arena T2-4 omega, Ford-Kurve T5, Dunlop-Kehre T7 hairpin,
    // Michael-Schumacher-S T8-9, Warsteiner T12, NGK-Schikane T14-15,
    // Coca-Cola-Kurve T16; T6/T10/T11/T13 kinks unnamed in recon, Michelin
    // and Bit names from base-tracks-layouts-deep), closure solved on
    // straights, sampled every ~20 m. Measured on shipped spline:
    // 5,148.5 m (real/AC 5,148 m), net +360 deg, 0 self-intersections,
    // min centreline clearance 28.8 m, min radius ~43 m (Arena/NGK).
    // Pit lane RIGHT of travel (pit building on the main straight);
    // pit exit rejoins after T1, entry after Coca-Cola (recon).
    id: 'nurburgring-gp',
    name: 'Nürburgring GP-Strecke',
    shortName: 'Nürburgring GP', venue: 'Nürburgring',
    country: 'Germany', city: 'Nürburg', folder: 'nurburgring',
    lengthM: 5148, pitBoxes: 24, run: 'clockwise', layoutCount: 4,
    tags: ['circuit', 'original', 'Germany'], outlineOrient: 0,
    lengthKm: 5.148,
    width: 14,
    kerbWidth: 1.2,
    pitSide: 1, // pit lane right of travel, main straight
    // Elevation hints (no surveyed profile in recon): stadium/Arena low,
    // climb through Ford-Kurve to the Dunlop-Kehre high point, fast
    // descent through Schumacher-S/Warsteiner to the NGK low point.
    // Relief 16 m in this hint profile.
    elevation: [
      { progress: 0.000, y: 8 }, // start/finish, pit straight
      { progress: 0.074, y: 7 }, // Haug-Haken (T1)
      { progress: 0.132, y: 5 }, // Mercedes Arena low point
      { progress: 0.279, y: 14 }, // Ford-Kurve (T5), climbing
      { progress: 0.378, y: 20 }, // Dunlop-Kehre (T7), high point
      { progress: 0.466, y: 16 }, // Schumacher-S, descending
      { progress: 0.629, y: 11 }, // Michelin-Kurve (T10)
      { progress: 0.745, y: 7 }, // Warsteiner-Kurve (T12)
      { progress: 0.874, y: 4 }, // NGK-Schikane, low point
      { progress: 0.926, y: 6 }, // Coca-Cola-Kurve (T16)
    ],
    // Width: 14 m nominal (AC database), Arena omega and NGK chicane
    // pinched, Coca-Cola entry flared.
    widthProfile: [
      { progress: 0.000, width: 14 }, // pit straight
      { progress: 0.074, width: 13 }, // Haug-Haken
      { progress: 0.132, width: 11.5 }, // Mercedes Arena pinch
      { progress: 0.279, width: 14 }, // Ford-Kurve
      { progress: 0.378, width: 12.5 }, // Dunlop-Kehre hairpin
      { progress: 0.466, width: 14 }, // Schumacher-S
      { progress: 0.745, width: 14 }, // Warsteiner-Kurve
      { progress: 0.874, width: 11 }, // NGK-Schikane pinch
      { progress: 0.926, width: 15 }, // Coca-Cola-Kurve flare
      { progress: 0.985, width: 14 },
    ],
    startProgress: 0,
    scenery: 'forest',
    desc: 'The 5.148 km Eifel Grand Prix circuit: the Haug-Haken and ' +
      'Mercedes Arena omega, the climb to the Ford-Kurve and Dunlop-Kehre ' +
      'hairpin, the fast Michael-Schumacher-S and Warsteiner-Kurve, then ' +
      'the NGK-Schikane and Coca-Cola-Kurve. Vast run-off, astroturf ' +
      'aprons and forest all round.',
    controlPoints: [
      [0, 0], [0, -21.3], [0, -42.5], [0, -63.8], [0, -85.1], [0, -106.3],
      [0, -127.6], [0, -148.8], [0, -170.1], [0, -191.4], [0, -212.6], [0, -233.9],
      [0, -255.2], [0, -276.4], [0, -297.7], [0, -318.9], [0, -340.2], [4.8, -361.2],
      [17.7, -377.4], [37.1, -386.8], [58.2, -387], [78.7, -383.4], [101.2, -379.4], [121.7, -375.8],
      [141.8, -372.4], [162.8, -375.9], [179, -388.6], [187.5, -408.1], [188.1, -429.5], [188.1, -450.6],
      [188.1, -471.7], [191.2, -493], [202.7, -510.3], [221.1, -521.4], [242.1, -523.4], [262.9, -521.5],
      [285.8, -519.5], [305.6, -518.3], [326.2, -523.6], [343, -536.5], [353.1, -554.1], [355.9, -575.1],
      [350.2, -595.5], [339.3, -614.6], [328.7, -633], [318.1, -651.4], [307.4, -669.8], [296.8, -688.2],
      [286.2, -706.6], [275.5, -725], [264.9, -743.5], [254.3, -761.9], [243.6, -780.3], [233, -798.7],
      [222.4, -817.1], [211.7, -835.5], [201.1, -853.9], [190.5, -872.4], [179.9, -890.8], [169.2, -909.2],
      [158.6, -927.6], [148, -946], [137.3, -964.4], [126.7, -982.8], [116.1, -1001.3], [105.4, -1019.7],
      [94, -1036.6], [78.3, -1052.6], [61.6, -1064.3], [41.2, -1073.6], [21.3, -1078.6], [0.4, -1082.3],
      [-20.5, -1086], [-41.5, -1089.6], [-62.4, -1093.3], [-83.3, -1097], [-104.2, -1100.7], [-125.1, -1104.4],
      [-145.5, -1108], [-166.6, -1112.7], [-187.3, -1119.2], [-207.3, -1127.3], [-225.3, -1136.3], [-245.2, -1147.7],
      [-263.3, -1158.1], [-281.5, -1168.6], [-299.6, -1179.1], [-317.7, -1189.6], [-335.9, -1200], [-351.9, -1214.1],
      [-359.6, -1233.5], [-357.3, -1255], [-345.8, -1272.4], [-327.7, -1282.7], [-306.9, -1283.6], [-287.5, -1275.2],
      [-269.1, -1264.6], [-250.7, -1254], [-232.3, -1243.3], [-213.9, -1232.7], [-195.4, -1222.1], [-177, -1211.4],
      [-158.6, -1200.8], [-140.2, -1190.2], [-121.8, -1179.5], [-103.4, -1168.9], [-85, -1158.3], [-66.5, -1147.6],
      [-48.1, -1137], [-29.7, -1126.4], [-9.8, -1116.1], [9.9, -1109.4], [30.2, -1105.4], [52.3, -1104.4],
      [73, -1106.4], [93.1, -1111.2], [113.6, -1119.4], [131.9, -1129.5], [150, -1140], [170, -1151.5],
      [188.6, -1160.3], [208.3, -1165.5], [230.5, -1166.6], [250.6, -1163.6], [271.5, -1156], [288.9, -1145.4],
      [304.6, -1131.1], [319.6, -1116.1], [334.6, -1101.1], [349.6, -1086.1], [364.6, -1071.1], [379.6, -1056.1],
      [394.6, -1041.1], [409.6, -1026.1], [424.6, -1011.1], [439.6, -996.1], [454.6, -981.1], [469.6, -966.2],
      [484.6, -951.2], [499.6, -936.2], [516.1, -919.7], [531.1, -904.7], [546.1, -889.7], [561.1, -874.7],
      [576.1, -859.7], [591, -844.7], [606, -829.7], [621, -814.7], [636, -799.7], [651, -784.7],
      [665, -770.4], [678.2, -753.2], [688.1, -735.3], [695.5, -714.9], [699.6, -693.6], [700.5, -671.6],
      [700.5, -650.5], [700.5, -629.4], [700.5, -608.3], [700.5, -587.2], [700.5, -566.1], [700.5, -544.9],
      [701.2, -524.3], [703.6, -502.8], [707.7, -481.5], [712.9, -461.8], [718.9, -439.4], [724.3, -419],
      [729.8, -398.5], [735.3, -378.1], [740.7, -357.7], [746.2, -337.3], [751.7, -316.9], [757.1, -296.5],
      [762.6, -276.1], [768.1, -255.7], [773.5, -235.3], [778.9, -215], [781.8, -192.8], [780.8, -172.4],
      [775.5, -150.6], [767.2, -132], [755.8, -115.1], [740.1, -99.1], [723.4, -87.4], [705.1, -76.8],
      [686.7, -66.2], [668.3, -55.6], [649.9, -45], [631.6, -34.4], [613.2, -23.8], [594.8, -13.2],
      [576.5, -2.6], [558.1, 8], [539.7, 18.6], [519.5, 30.3], [501.1, 40.9], [483.8, 51.1],
      [467, 63.3], [450.8, 78.6], [436.7, 95], [423.1, 111.2], [409.4, 127.4], [395.8, 143.7],
      [382.2, 159.9], [368.6, 176.1], [355, 192.4], [341.4, 208.6], [327.7, 224.8], [314.1, 241],
      [300.5, 257.3], [286.7, 272.4], [267.1, 280.2], [245.2, 277.6], [224.9, 274], [204.4, 271.9],
      [184.9, 279.9], [168.6, 295.9], [153.7, 310.8], [138.8, 325.7], [123.9, 340.6], [108.7, 354.3],
      [89.3, 363.8], [69.1, 366.8], [47.8, 363.4], [28.5, 353.6], [13.9, 339.3], [3.8, 320.2],
      [0, 298.9], [0, 278.5], [0, 257.3], [0, 236], [0, 214.8], [0, 193.5],
      [0, 172.2], [0, 151], [0, 129.7], [0, 108.4], [0, 87.2], [0, 65.9],
      [0, 44.7], [0, 23.4],
    ],
    corners: [
      { name: 'Haug-Haken (T1)', progress: 0.074 },
      { name: 'Mercedes Arena (T2)', progress: 0.106 },
      { name: 'Mercedes Arena (T3)', progress: 0.132 },
      { name: 'Mercedes Arena (T4)', progress: 0.163 },
      { name: 'Ford-Kurve (T5)', progress: 0.279 },
      { name: 'T6', progress: 0.331 },
      { name: 'Dunlop-Kehre (T7)', progress: 0.378 },
      { name: 'Michael-Schumacher-S (T8)', progress: 0.466 },
      { name: 'Michael-Schumacher-S (T9)', progress: 0.506 },
      { name: 'Michelin-Kurve (T10)', progress: 0.629 },
      { name: 'T11', progress: 0.672 },
      { name: 'Warsteiner-Kurve (T12)', progress: 0.745 },
      { name: 'Bit-Kurve (T13)', progress: 0.818 },
      { name: 'NGK-Schikane (T14)', progress: 0.874 },
      { name: 'NGK-Schikane (T15)', progress: 0.889 },
      { name: 'Coca-Cola-Kurve (T16)', progress: 0.926 },
    ],
  },
  {
    // WeatherTech Raceway Laguna Seca, GP layout, ANTI-CLOCKWISE
    // (round2 T4-A4, 30 Dec 2026). Curvature-profile centreline from
    // recon sequence (remaining-tracks-scenery-deep: T1 kink, Andretti
    // Hairpin T2, T3, T4, T5, T6, Rahal Straight, T7, Corkscrew T8/8A,
    // Rainey Curve T9, T10, T11), closure solved on straights, sampled
    // every ~20 m. Measured on shipped spline: 3,602.7 m (real/AC
    // 3,602 m), net -360 deg, 0 self-intersections, min centreline
    // clearance 26.9 m, min radius ~33 m (Andretti/Corkscrew).
    // Pit lane LEFT of travel (infield paddock along the front
    // straight) — GAP: track.js still hardcodes a right-side pit lane,
    // so the built lane sits on the wrong side until it honours pitSide.
    id: 'laguna-seca',
    name: 'WeatherTech Raceway Laguna Seca',
    shortName: 'Laguna Seca', venue: 'WeatherTech Raceway Laguna Seca',
    country: 'USA', city: 'Monterey', folder: 'laguna_seca',
    lengthM: 3602, pitBoxes: 24, run: 'anti-clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'USA'], outlineOrient: -55,
    lengthKm: 3.602,
    width: 11,
    kerbWidth: 1.5, // flat, wide blue/white kerbs (recon: unique in AC)
    pitSide: -1, // pit lane left of travel, front straight infield
    // Elevation hints: front straight and Andretti low, sustained climb
    // T5-T6-Rahal Straight to the Corkscrew crest (high point), the
    // signature 18 m drop through the Corkscrew (recon: 18 m in 137 m),
    // then Rainey/T10/T11 descending back to the start. Relief 52 m.
    elevation: [
      { progress: 0.000, y: 6 }, // start/finish, front straight
      { progress: 0.101, y: 8 }, // Turn 1 kink crest
      { progress: 0.197, y: 4 }, // Andretti Hairpin (T2)
      { progress: 0.257, y: 3 }, // Turn 3, low point
      { progress: 0.342, y: 5 }, // Turn 4
      { progress: 0.468, y: 14 }, // Turn 5, climb begins
      { progress: 0.561, y: 26 }, // Turn 6, uphill crest
      { progress: 0.677, y: 48 }, // Turn 7, Rahal Straight climb
      { progress: 0.708, y: 55 }, // Corkscrew crest, high point
      { progress: 0.756, y: 37 }, // Corkscrew exit (-18 m drop)
      { progress: 0.796, y: 28 }, // Rainey Curve (T9), descending
      { progress: 0.867, y: 16 }, // Turn 10
      { progress: 0.912, y: 8 }, // Turn 11
    ],
    // Width: 11 m nominal (AC database, narrow/pressure), hairpins and
    // Corkscrew pinched to 10 m, Rahal Straight flared to 12 m.
    widthProfile: [
      { progress: 0.000, width: 11 }, // front straight
      { progress: 0.197, width: 10 }, // Andretti Hairpin pinch
      { progress: 0.342, width: 11 }, // Turn 4
      { progress: 0.561, width: 11 }, // Turn 6
      { progress: 0.677, width: 12 }, // Rahal Straight flare
      { progress: 0.720, width: 10 }, // Corkscrew pinch
      { progress: 0.796, width: 11 }, // Rainey Curve
      { progress: 0.912, width: 10 }, // Turn 11 pinch
      { progress: 0.985, width: 11 },
    ],
    startProgress: 0,
    scenery: 'desert',
    desc: 'The 3.602 km anti-clockwise dry-lake circuit: the Andretti ' +
      'Hairpin, the climb through Turns 5 and 6 and up the Rahal ' +
      'Straight, the blind 18 m Corkscrew drop, Rainey Curve and the ' +
      'Turn 11 hairpin. Blue-and-white kerbs, sandy run-off, dry hills.',
    controlPoints: [
      [0, 0], [11.7, -16.6], [22.3, -31.8], [32.8, -46.9], [43.4, -62], [54, -77.2],
      [64.6, -92.3], [75.2, -107.4], [85.8, -122.6], [96.4, -137.7], [107, -152.8], [117.6, -168],
      [128.2, -183.1], [138.8, -198.2], [149.4, -213.4], [160, -228.5], [170.6, -243.6], [181.2, -258.8],
      [191.8, -274], [201.7, -289.6], [210.6, -305.7], [218.7, -322.2], [226.6, -340.7], [233.8, -357.7],
      [241.1, -374.8], [248.3, -391.9], [255.6, -409], [262.8, -426], [270.1, -443.1], [277.3, -460.2],
      [284.6, -477.3], [291.8, -494.3], [299.1, -511.4], [306.3, -528.5], [313.6, -545.6], [320.8, -562.6],
      [323.2, -579.8], [316, -596.7], [301.5, -607.1], [283.1, -608.4], [266.9, -599.7], [257.7, -583.8],
      [256, -564.6], [255.1, -546.4], [254.1, -528.1], [253.2, -509.8], [252.2, -491.5], [250.9, -472.9],
      [246.4, -455], [237.5, -437.2], [225.9, -422.9], [211.6, -411.3], [195.2, -402.9], [177.4, -398.1],
      [159.6, -395.9], [141.2, -393.6], [122.9, -391.4], [104.5, -389.1], [86.1, -386.9], [67.7, -384.6],
      [49.3, -382.3], [30.9, -380.1], [12.5, -377.8], [-7.1, -375.7], [-25.8, -376.5], [-42.3, -380.3],
      [-59.5, -387.7], [-74.8, -398.3], [-87.9, -411.6], [-98.2, -427.2], [-105.4, -444.5], [-110.8, -462.2],
      [-116.2, -479.9], [-121.6, -497.6], [-127, -515.3], [-132.5, -533], [-137.9, -550.7], [-143.3, -568.4],
      [-148.7, -586.1], [-154.1, -603.9], [-159.5, -621.6], [-165, -639.3], [-170.4, -657], [-175.8, -674.7],
      [-181.2, -692.4], [-186.6, -710.1], [-192, -727.8], [-197.4, -745.5], [-203, -763.1], [-212, -780.1],
      [-223.9, -793.5], [-239.6, -804.5], [-256.2, -811.1], [-275.3, -813.7], [-293, -812], [-311.2, -808.2],
      [-329.3, -804.3], [-347.4, -800.5], [-365.6, -796.6], [-383.7, -792.8], [-401.9, -788.9], [-420, -785],
      [-438.1, -781.2], [-456.3, -777.3], [-474.4, -773.5], [-492.6, -769.6], [-510.2, -764], [-527.4, -755],
      [-542.1, -743.8], [-554.7, -730.4], [-564.9, -715.1], [-572.5, -698.3], [-577.2, -680.4], [-579, -661.4],
      [-580, -642.8], [-581, -624.3], [-582, -605.8], [-582.9, -587.3], [-583.9, -568.7], [-584.9, -550.2],
      [-585.8, -531.7], [-586.8, -513.1], [-587.8, -494.6], [-588.8, -476.1], [-589.7, -457.5], [-590.7, -439],
      [-591.7, -420.5], [-592.6, -402], [-593.6, -383.4], [-594.9, -365.2], [-596.9, -347.5], [-600.1, -328.3],
      [-603.9, -310.9], [-609.1, -292.2], [-614.6, -275.3], [-621.2, -257.6], [-627.8, -240.4], [-634.4, -223.2],
      [-641, -206], [-643.8, -188], [-637.3, -170.9], [-622.6, -159.2], [-604.6, -153.8], [-587.1, -148.8],
      [-570.8, -140.5], [-561.6, -124.6], [-561.5, -106.2], [-562.8, -88], [-564.2, -68], [-565.4, -51],
      [-565, -31.6], [-562.2, -13.6], [-557.2, 3.9], [-549.3, 21.6], [-539.7, 37.1], [-528.2, 51.2],
      [-514.9, 63.7], [-499.1, 74.9], [-483, 83.4], [-465.9, 89.7], [-446.3, 94], [-428.1, 96.9],
      [-409.9, 99.8], [-391.6, 102.7], [-373.4, 105.6], [-355.1, 108.5], [-337, 111.4], [-319.8, 116],
      [-302.1, 124.4], [-287.7, 134.9], [-274.3, 149], [-264.1, 164.1], [-254, 179.6], [-243.9, 195.1],
      [-233.8, 210.6], [-223.7, 226.2], [-211.1, 238.3], [-193.8, 243.8], [-175.2, 240.5], [-160.8, 229.5],
      [-149.6, 213.6], [-139, 198.5], [-128.4, 183.3], [-117.8, 168.2], [-107.2, 153], [-96.5, 137.9],
      [-85.9, 122.7], [-75.3, 107.6], [-64.7, 92.4], [-54.1, 77.3], [-43.5, 62.1], [-32.9, 47],
      [-22.3, 31.8], [-11.7, 16.7],
    ],
    corners: [
      { name: 'Turn 1', progress: 0.101 },
      { name: 'Andretti Hairpin (T2)', progress: 0.197 },
      { name: 'Turn 3', progress: 0.257 },
      { name: 'Turn 4', progress: 0.342 },
      { name: 'Turn 5', progress: 0.468 },
      { name: 'Turn 6', progress: 0.561 },
      { name: 'Turn 7', progress: 0.677 },
      { name: 'Corkscrew (T8)', progress: 0.720 },
      { name: 'Corkscrew (T8A)', progress: 0.744 },
      { name: 'Rainey Curve (T9)', progress: 0.796 },
      { name: 'Turn 10', progress: 0.867 },
      { name: 'Turn 11', progress: 0.912 },
    ],
  },
  {
    // Autódromo José Carlos Pace (Interlagos), GP layout, ANTI-CLOCKWISE.
    // Curvature-profile centreline: Reta dos Boxes -> Senna S (L-R downhill)
    // -> Curva do Sol (L) -> Reta Oposta -> Descida do Lago (L) -> Ferradura
    // (R) -> Laranjinha (R) -> Pinheirinho (L hairpin) -> Bico de Pato
    // (R hairpin) -> Mergulho (L) -> Junção (L) -> Subida dos Boxes (sweeping
    // uphill L onto the pit straight). Measured on shipped uniform Catmull-Rom
    // spline: 4,309.0 m (0.0006% off 4.309 km), net -360 deg, 0 crossings,
    // min non-adjacent clearance 75.2 m, min radius ~21.5 m.
    // Pit lane LEFT of travel (inside of the anti-clockwise main straight).
    id: 'interlagos',
    name: 'Autódromo José Carlos Pace (Interlagos)',
    shortName: 'Interlagos', venue: 'Autódromo José Carlos Pace',
    country: 'Brazil', city: 'São Paulo', folder: 'interlagos',
    lengthM: 4309, pitBoxes: 24, run: 'anti-clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'Brazil'], outlineOrient: 0,
    lengthKm: 4.309,
    width: 12,
    kerbWidth: 1.2,
    pitSide: -1,
    // Bowl relief (~43 m): start/finish and Subida dos Boxes exit high (43 m),
    // plunging through Senna S and Curva do Sol to Descida do Lago (6 m),
    // rising gently around the infield to Laranjinha (20 m), diving through
    // Mergulho to the low point (0 m), then climbing steeply from Junção up
    // Subida dos Boxes back to the line.
    elevation: [
      { progress: 0.000, y: 43 }, // start/finish, Reta dos Boxes (high point)
      { progress: 0.071, y: 34 }, // Senna S, plunging
      { progress: 0.135, y: 21 }, // Curva do Sol
      { progress: 0.241, y: 6 },  // Descida do Lago
      { progress: 0.384, y: 12 }, // Ferradura, rising
      { progress: 0.428, y: 20 }, // Laranjinha
      { progress: 0.477, y: 18 }, // Pinheirinho
      { progress: 0.534, y: 13 }, // Bico de Pato
      { progress: 0.585, y: 0 },  // Mergulho (low point)
      { progress: 0.645, y: 4 },  // Junção, climb begins
      { progress: 0.803, y: 28 }, // Subida dos Boxes
      { progress: 0.940, y: 41 }, // crest onto pit straight
    ],
    // Width: 12 m nominal, slight pinches in the tight infield hairpins and
    // Senna S, flared on the main straight and Reta Oposta.
    widthProfile: [
      { progress: 0.000, width: 12.5 }, // Reta dos Boxes
      { progress: 0.071, width: 11.5 }, // Senna S
      { progress: 0.135, width: 12 },   // Curva do Sol
      { progress: 0.200, width: 12.5 }, // Reta Oposta
      { progress: 0.241, width: 12 },   // Descida do Lago
      { progress: 0.384, width: 12 },   // Ferradura
      { progress: 0.428, width: 11.5 }, // Laranjinha
      { progress: 0.477, width: 11 },   // Pinheirinho pinch
      { progress: 0.534, width: 11 },   // Bico de Pato pinch
      { progress: 0.585, width: 12 },   // Mergulho
      { progress: 0.645, width: 11.5 }, // Junção
      { progress: 0.803, width: 12 },   // Subida dos Boxes
      { progress: 0.950, width: 12.5 },
    ],
    startProgress: 0,
    scenery: 'hills',
    desc: 'The 4.309 km anti-clockwise São Paulo amphitheatre: the plunging ' +
      'Senna S, Curva do Sol, Reta Oposta into Descida do Lago, the tight ' +
      'infield twist through Ferradura, Laranjinha, Pinheirinho and Bico de ' +
      'Pato, then Mergulho, Junção and the long uphill Subida dos Boxes.',
    controlPoints: [
      [0, 0], [0, -20], [0, -40.1], [0, -60.1], [0, -80.2], [0, -100.2],
      [0, -120.3], [0, -140.3], [0, -160.4], [0, -180.4], [0, -200.5], [0, -220.5],
      [0, -240.6], [0, -260.6], [-0.6, -280.6], [-8.4, -298.9], [-23.7, -311.5], [-43.1, -315.7],
      [-62.9, -312.6], [-82.7, -309.2], [-102.6, -307.4], [-121.5, -313.5], [-136.3, -326.8], [-144.4, -345],
      [-147.9, -364.7], [-151.4, -384.4], [-155.3, -404.1], [-162.8, -422.6], [-174.4, -438.9], [-189.5, -452.1],
      [-207.1, -461.5], [-226.5, -466.6], [-246.5, -467.1], [-266.3, -463.9], [-286, -460.5], [-305.7, -457],
      [-325.5, -453.5], [-345.2, -450], [-365, -446.5], [-384.7, -443.1], [-404.5, -439.6], [-424.2, -436.1],
      [-443.9, -432.6], [-463.7, -429.1], [-483.4, -425.7], [-503.2, -422.2], [-522.9, -418.7], [-542.7, -415.2],
      [-562.4, -411.7], [-581.8, -407], [-599.5, -397.7], [-614.2, -384.1], [-625, -367.3], [-631.1, -348.3],
      [-632.1, -328.3], [-628, -308.7], [-619.9, -290.4], [-611.4, -272.2], [-603, -254.1], [-594.5, -235.9],
      [-586, -217.7], [-577.5, -199.6], [-569.1, -181.4], [-560.6, -163.2], [-552.1, -145.1], [-543.7, -126.9],
      [-535.2, -108.7], [-526.7, -90.5], [-518.2, -72.4], [-509.8, -54.2], [-501.3, -36], [-492.8, -17.9],
      [-484.3, 0.3], [-475.9, 18.5], [-467.4, 36.6], [-458.9, 54.8], [-450.5, 73], [-442, 91.1],
      [-433.5, 109.3], [-425, 127.5], [-416.6, 145.7], [-410.4, 164.6], [-411.2, 184.5], [-419.2, 202.8],
      [-433.1, 217], [-451.3, 225.3], [-470.6, 230.5], [-490, 235.7], [-509.4, 240.9], [-528.7, 246.1],
      [-548.1, 251.3], [-567.7, 255], [-587.2, 250.8], [-602.9, 238.7], [-612.3, 221.1], [-619.1, 202.2],
      [-626, 183.4], [-632.8, 164.6], [-639.7, 145.7], [-646.6, 126.9], [-653.4, 108.1], [-663.9, 91.3],
      [-682.1, 83.5], [-701.4, 87.5], [-715, 101.8], [-718.3, 121.4], [-718.3, 141.4], [-718.3, 161.5],
      [-718.3, 181.5], [-718.3, 201.6], [-718.3, 221.6], [-718.3, 241.7], [-718.3, 261.7], [-718.3, 281.8],
      [-725, 300.3], [-741.1, 311.7], [-760.9, 311.8], [-777.3, 300.7], [-791.4, 286.5], [-805.6, 272.4],
      [-819.8, 258.2], [-834, 244], [-848.1, 229.8], [-862.3, 215.7], [-878, 203.3], [-896.8, 196.8],
      [-916.8, 196.8], [-935.6, 203.5], [-951.1, 216.1], [-962.9, 232.3], [-974.4, 248.7], [-985.9, 265.1],
      [-997.4, 281.5], [-1008.9, 298], [-1020.4, 314.4], [-1031.9, 330.8], [-1043.4, 347.2], [-1054, 364.2],
      [-1057.9, 383.7], [-1053.5, 403.1], [-1041.5, 418.9], [-1024, 428.5], [-1005.2, 435.4], [-986.4, 442.3],
      [-967.5, 449.1], [-948.7, 456], [-929.9, 462.8], [-911, 469.7], [-892.2, 476.5], [-873.3, 483.4],
      [-854.5, 490.3], [-835.7, 497.1], [-816.8, 504], [-798, 510.8], [-779.1, 517.7], [-760.3, 524.5],
      [-741.5, 531.4], [-722.6, 538.3], [-703.8, 545.1], [-685, 552], [-666.1, 558.8], [-647.3, 565.7],
      [-628.4, 572.5], [-609.6, 579.4], [-590.8, 586.2], [-571.9, 593.1], [-553.1, 600], [-534.2, 606.8],
      [-515.4, 613.7], [-496.6, 620.5], [-477.4, 626.2], [-457.6, 629.3], [-437.5, 629.8], [-417.6, 627.5],
      [-398.2, 622.7], [-379.6, 615.3], [-362.1, 605.5], [-345.6, 594.1], [-329.2, 582.6], [-312.8, 571.1],
      [-296.4, 559.6], [-279.9, 548.1], [-263.5, 536.6], [-247.1, 525.1], [-230.7, 513.6], [-214.3, 502.1],
      [-197.8, 490.6], [-181.4, 479.1], [-165, 467.6], [-148.6, 456.1], [-132.1, 444.6], [-115.7, 433.1],
      [-99.3, 421.6], [-82.9, 410.1], [-66.5, 398.6], [-50.6, 386.3], [-36.6, 372.1], [-24.5, 356.1],
      [-14.7, 338.6], [-7.3, 320], [-2.4, 300.6], [-0.2, 280.7], [0, 260.6], [0, 240.6],
      [0, 220.5], [0, 200.5], [0, 180.4], [0, 160.4], [0, 140.3], [0, 120.3],
      [0, 100.2], [0, 80.2], [0, 60.1], [0, 40.1], [0, 20],
    ],
    corners: [
      { name: 'Senna S', progress: 0.071 },
      { name: 'Curva do Sol', progress: 0.135 },
      { name: 'Descida do Lago', progress: 0.241 },
      { name: 'Ferradura', progress: 0.384 },
      { name: 'Laranjinha', progress: 0.428 },
      { name: 'Pinheirinho', progress: 0.477 },
      { name: 'Bico de Pato', progress: 0.534 },
      { name: 'Mergulho', progress: 0.585 },
      { name: 'Junção', progress: 0.645 },
      { name: 'Subida dos Boxes', progress: 0.803 },
    ],
  },
  {
    // Mount Panorama Circuit (Bathurst), ANTI-CLOCKWISE.
    // Curvature-profile centreline: Pit Straight -> Hell Corner (L) ->
    // Mountain Straight -> Griffins Bend (R) -> The Cutting (L) -> Reid Park
    // (R-L ridge) -> Sulman Park (R) -> McPhillamy Park (L summit) -> Skyline
    // (R) -> The Dipper (L) -> Forrest's Elbow (L) -> Conrod Straight ->
    // The Chase (R-L-R) -> Murray's Corner (L). Measured on shipped uniform
    // Catmull-Rom spline: 6,213.0 m (0.0003% off 6.213 km), net -360 deg,
    // 0 crossings, min non-adjacent clearance 110.3 m, min radius ~23.6 m.
    // Pit lane LEFT of travel (inside of the anti-clockwise Pit Straight).
    id: 'bathurst',
    name: 'Mount Panorama Circuit (Bathurst)',
    shortName: 'Bathurst', venue: 'Mount Panorama Circuit',
    country: 'Australia', city: 'Bathurst', folder: 'bathurst',
    lengthM: 6213, pitBoxes: 26, run: 'anti-clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'Australia'], outlineOrient: 0,
    lengthKm: 6.213,
    width: 11,
    kerbWidth: 1.1,
    pitSide: -1,
    // Iconic ~174 m climb and descent: Pit Straight low (0 m), sustained climb
    // up Mountain Straight and The Cutting to McPhillamy Park summit (174 m),
    // plunging drop off Skyline through The Dipper to Forrest's Elbow (102 m),
    // and rapid descent down Conrod Straight to The Chase and Murray's Corner.
    elevation: [
      { progress: 0.000, y: 0 },   // Pit Straight (low point)
      { progress: 0.042, y: 2 },   // Hell Corner
      { progress: 0.115, y: 40 },  // Mountain Straight climb
      { progress: 0.190, y: 82 },  // Griffins Bend
      { progress: 0.236, y: 112 }, // The Cutting
      { progress: 0.280, y: 145 }, // Reid Park
      { progress: 0.315, y: 162 }, // Sulman Park
      { progress: 0.359, y: 174 }, // McPhillamy Park (summit)
      { progress: 0.407, y: 170 }, // Skyline
      { progress: 0.437, y: 128 }, // The Dipper
      { progress: 0.569, y: 102 }, // Forrest's Elbow
      { progress: 0.717, y: 52 },  // Conrod Straight descent
      { progress: 0.875, y: 8 },   // The Chase
      { progress: 0.958, y: 1 },   // Murray's Corner
    ],
    // Width: 11 m nominal, narrow concrete-walled mountain section across
    // The Cutting -> The Dipper (9.5-10 m), wider on Conrod and The Chase.
    widthProfile: [
      { progress: 0.000, width: 11.5 }, // Pit Straight
      { progress: 0.042, width: 11 },   // Hell Corner
      { progress: 0.115, width: 11.5 }, // Mountain Straight
      { progress: 0.190, width: 10.5 }, // Griffins Bend
      { progress: 0.236, width: 9.5 },  // The Cutting
      { progress: 0.280, width: 9.5 },  // Reid Park
      { progress: 0.315, width: 10 },   // Sulman Park
      { progress: 0.359, width: 10 },   // McPhillamy Park
      { progress: 0.407, width: 9.5 },  // Skyline
      { progress: 0.437, width: 9.5 },  // The Dipper
      { progress: 0.569, width: 10.5 }, // Forrest's Elbow
      { progress: 0.717, width: 12 },   // Conrod Straight
      { progress: 0.875, width: 12 },   // The Chase
      { progress: 0.958, width: 11 },   // Murray's Corner
    ],
    startProgress: 0,
    scenery: 'alpine',
    desc: 'The 6.213 km anti-clockwise mountain classic: Hell Corner, the ' +
      '174 m climb up Mountain Straight, Griffins Bend, The Cutting and ' +
      'across Reid, Sulman and McPhillamy Park, the blind plunge past ' +
      'Skyline and The Dipper to Forrest\'s Elbow, then flat-out down ' +
      'Conrod Straight into The Chase and Murray\'s Corner.',
    controlPoints: [
      [0, 0], [-26, -4.6], [-52.1, -9.2], [-78.1, -13.8], [-104.2, -18.4], [-130.2, -23],
      [-156.3, -27.6], [-182.3, -32.1], [-208.4, -36.7], [-234.5, -39.8], [-258.1, -28.9], [-269.9, -5.7],
      [-274.5, 20.3], [-279.1, 46.3], [-283.6, 72.4], [-288.2, 98.4], [-292.8, 124.5], [-297.4, 150.5],
      [-302, 176.6], [-306.6, 202.6], [-311.2, 228.7], [-315.8, 254.7], [-320.4, 280.8], [-325, 306.8],
      [-329.6, 332.8], [-334.2, 358.9], [-338.8, 384.9], [-343.4, 411], [-347.9, 437], [-352.5, 463.1],
      [-357.1, 489.1], [-361.7, 515.2], [-366.3, 541.2], [-370.9, 567.3], [-375.5, 593.3], [-380.1, 619.4],
      [-384.7, 645.4], [-389.3, 671.4], [-393.9, 697.5], [-398.5, 723.5], [-403.1, 749.6], [-407.6, 775.6],
      [-412.2, 801.7], [-416.8, 827.7], [-426.4, 852.2], [-445, 870.7], [-469.4, 880.3], [-495.8, 881.3],
      [-522.3, 881.3], [-548.7, 881.3], [-575.2, 881.3], [-601.6, 881.3], [-628.1, 881.3], [-654.5, 881.3],
      [-681, 881.3], [-706.6, 885.9], [-723.7, 905.5], [-725.3, 931.6], [-723, 957.9], [-720.7, 984.3],
      [-718.3, 1010.6], [-716, 1036.9], [-713.7, 1063.3], [-711.4, 1089.6], [-712.7, 1115.9], [-722.4, 1140.4],
      [-731.7, 1165.1], [-734.7, 1191.3], [-737, 1217.7], [-739.3, 1244], [-741.6, 1270.4], [-743.9, 1296.7],
      [-746.2, 1323.1], [-748.6, 1349.4], [-756.3, 1374.6], [-771.6, 1396], [-790.3, 1414.7], [-809, 1433.4],
      [-827.7, 1452.1], [-846.4, 1470.8], [-865.1, 1489.5], [-883.8, 1508.2], [-902.5, 1526.9], [-918.9, 1547.5],
      [-928.3, 1572.1], [-929.8, 1598.4], [-923.1, 1623.9], [-910.3, 1647.1], [-897.1, 1670], [-883.9, 1692.9],
      [-870.6, 1715.8], [-857.4, 1738.7], [-844.2, 1761.6], [-831, 1784.5], [-817.7, 1807.4], [-807.4, 1831.6],
      [-807, 1857.8], [-816.7, 1882.3], [-829.9, 1905.2], [-843.2, 1928.1], [-856.4, 1951], [-869.6, 1973.9],
      [-880.8, 1997.7], [-877.1, 2023.4], [-858.5, 2041.5], [-835.6, 2054.7], [-812.7, 2067.9], [-789.8, 2081.1],
      [-766.8, 2094.4], [-743.9, 2107.6], [-721, 2120.8], [-698.1, 2134], [-675.2, 2147.3], [-652.3, 2160.5],
      [-629.4, 2173.7], [-606.5, 2186.9], [-583.6, 2200.1], [-560.7, 2213.4], [-537.8, 2226.6], [-514.9, 2239.8],
      [-492, 2253], [-469.1, 2266.3], [-446.2, 2279.5], [-423.3, 2292.7], [-400.4, 2305.9], [-377.5, 2319.2],
      [-354.6, 2332.4], [-331.7, 2345.6], [-308.8, 2358.8], [-285.9, 2372.1], [-263, 2385.3], [-240.1, 2398.5],
      [-217.1, 2411.7], [-192.6, 2420.8], [-167.4, 2414.6], [-150.5, 2394.7], [-144.9, 2369], [-140.3, 2342.9],
      [-135.7, 2316.9], [-131.1, 2290.8], [-126.5, 2264.8], [-121.9, 2238.7], [-117.4, 2212.7], [-112.8, 2186.6],
      [-108.2, 2160.6], [-103.6, 2134.5], [-99, 2108.5], [-94.4, 2082.5], [-89.8, 2056.4], [-85.2, 2030.4],
      [-80.6, 2004.3], [-76, 1978.3], [-71.4, 1952.2], [-66.8, 1926.2], [-62.2, 1900.1], [-57.7, 1874.1],
      [-53.1, 1848], [-48.5, 1822], [-43.9, 1795.9], [-39.3, 1769.9], [-34.7, 1743.9], [-30.1, 1717.8],
      [-25.5, 1691.8], [-20.9, 1665.7], [-16.3, 1639.7], [-11.7, 1613.6], [-7.1, 1587.6], [-2.5, 1561.5],
      [2, 1535.5], [6.6, 1509.4], [11.2, 1483.4], [15.8, 1457.4], [20.4, 1431.3], [25, 1405.3],
      [29.6, 1379.2], [34.2, 1353.2], [38.8, 1327.1], [43.4, 1301.1], [48, 1275], [52.6, 1249],
      [57.2, 1222.9], [61.8, 1196.9], [66.3, 1170.9], [70.9, 1144.8], [75.5, 1118.8], [80.1, 1092.7],
      [84.7, 1066.7], [89.3, 1040.6], [93.9, 1014.6], [98.5, 988.5], [103.1, 962.5], [107.7, 936.4],
      [112.3, 910.4], [116.9, 884.4], [121.5, 858.3], [126, 832.3], [130.6, 806.2], [135.2, 780.2],
      [139.8, 754.1], [144.4, 728.1], [149, 702], [153.6, 676], [158.5, 650], [167.8, 625.3],
      [182.1, 603.1], [195.9, 580.7], [201.2, 554.9], [197.3, 528.9], [190.6, 503.3], [189.5, 477],
      [193.3, 450.8], [197.9, 424.8], [202.5, 398.7], [207.1, 372.7], [211.7, 346.6], [216.3, 320.6],
      [220.9, 294.5], [225.5, 268.5], [230, 242.4], [234.6, 216.4], [239.2, 190.4], [243.8, 164.3],
      [248.4, 138.3], [253, 112.2], [257.6, 86.2], [252.9, 60.6], [234, 42.7], [208.4, 36.7],
      [182.3, 32.1], [156.3, 27.6], [130.2, 23], [104.2, 18.4], [78.1, 13.8], [52.1, 9.2],
      [26, 4.6],
    ],
    corners: [
      { name: 'Hell Corner', progress: 0.042 },
      { name: 'Mountain Straight', progress: 0.115 },
      { name: 'Griffins Bend', progress: 0.190 },
      { name: 'The Cutting', progress: 0.236 },
      { name: 'Reid Park', progress: 0.280 },
      { name: 'Sulman Park', progress: 0.315 },
      { name: 'McPhillamy Park', progress: 0.359 },
      { name: 'Skyline', progress: 0.407 },
      { name: 'The Dipper', progress: 0.437 },
      { name: "Forrest's Elbow", progress: 0.569 },
      { name: 'Conrod Straight', progress: 0.717 },
      { name: 'The Chase', progress: 0.875 },
      { name: "Murray's Corner", progress: 0.958 },
    ],
  },
  {
    // Fuji Speedway, GP layout, CLOCKWISE.
    // Curvature-profile centreline: long main straight (1.475 km nominal;
    // 1,369 m after uniform scale to hit 4.563 km) -> TGR Corner (R) ->
    // Coca-Cola Corner (L) -> 100R (sweeping R) -> Advan Hairpin (L) ->
    // 300R (fast R) -> Dunlop Chicane (R-L-R) -> technical Sector 3 ->
    // Panasonic Corner (R) back onto the main straight. Measured on shipped
    // uniform Catmull-Rom spline: 4,562.9 m (0.0013% off 4.563 km),
    // net +360 deg, 0 crossings, min non-adjacent clearance 76.1 m,
    // min radius ~16.2 m. Pit lane RIGHT of travel (inside of main straight).
    id: 'fuji',
    name: 'Fuji Speedway',
    shortName: 'Fuji', venue: 'Fuji Speedway',
    country: 'Japan', city: 'Oyama', folder: 'fuji',
    lengthM: 4563, pitBoxes: 26, run: 'clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'Japan'], outlineOrient: 0,
    lengthKm: 4.563,
    width: 13,
    kerbWidth: 1.2,
    pitSide: 1,
    // ~40 m relief: main straight high (36 -> 30 m sloping to TGR Corner),
    // descending through Coca-Cola and 100R to Advan Hairpin (0 m low point),
    // then climbing back through 300R, Dunlop Chicane and Sector 3 to
    // Panasonic Corner (40 m high point).
    elevation: [
      { progress: 0.000, y: 36 }, // start/finish, main straight
      { progress: 0.115, y: 30 }, // TGR Corner
      { progress: 0.166, y: 18 }, // Coca-Cola Corner
      { progress: 0.213, y: 6 },  // 100R
      { progress: 0.307, y: 0 },  // Advan Hairpin (low point)
      { progress: 0.365, y: 10 }, // 300R
      { progress: 0.427, y: 22 }, // Dunlop Chicane
      { progress: 0.600, y: 32 }, // Sector 3 climb
      { progress: 0.795, y: 40 }, // Panasonic Corner (high point)
      { progress: 0.900, y: 38 }, // main straight
    ],
    // Width: 13 m nominal, wide main straight (15 m) and TGR/Panasonic
    // braking zones, pinched at Advan Hairpin and Dunlop Chicane.
    widthProfile: [
      { progress: 0.000, width: 15 },   // main straight
      { progress: 0.115, width: 13.5 }, // TGR Corner
      { progress: 0.166, width: 13 },   // Coca-Cola Corner
      { progress: 0.213, width: 13.5 }, // 100R
      { progress: 0.307, width: 11.5 }, // Advan Hairpin pinch
      { progress: 0.365, width: 13 },   // 300R
      { progress: 0.427, width: 11 },   // Dunlop Chicane pinch
      { progress: 0.600, width: 12.5 }, // Sector 3
      { progress: 0.795, width: 13.5 }, // Panasonic Corner
      { progress: 0.860, width: 15 },   // main straight flare
    ],
    startProgress: 0,
    scenery: 'alpine',
    desc: 'The 4.563 km alpine circuit in the shadow of Mount Fuji: famed ' +
      'for its 1.475 km main straight into TGR Corner, flowing Coca-Cola ' +
      'and sweeping 100R, the Advan Hairpin, fast 300R, the tight Dunlop ' +
      'Chicane and climbing Sector 3 through Panasonic Corner.',
    controlPoints: [
      [0, 0], [20.4, 0], [40.8, 0], [61.1, 0], [81.5, 0], [101.9, 0],
      [122.3, 0], [142.6, 0], [163, 0], [183.4, 0], [203.8, 0], [224.1, 0],
      [244.5, 0], [264.9, 0], [285.3, 0], [305.6, 0], [326, 0], [346.4, 0],
      [366.8, 0], [387.2, 0], [407.5, 0], [427.9, 0], [448.3, 0], [468.7, 0],
      [488.9, 1.7], [505.4, 13.2], [513, 31.7], [509.2, 51.5], [495.3, 66], [477.6, 76.1],
      [460, 86.3], [442.3, 96.5], [424.7, 106.7], [407.1, 116.9], [389.4, 127.1], [371.8, 137.3],
      [355, 148.8], [342.4, 164.7], [335.1, 183.6], [333.8, 203.9], [337.1, 224], [340.7, 244.1],
      [344.2, 264.1], [347.7, 284.2], [350.2, 304.4], [347.5, 324.5], [339.4, 343.2], [326.6, 358.9],
      [310, 370.6], [290.9, 377.4], [270.6, 378.7], [250.7, 374.5], [232.7, 365], [216, 353.3],
      [199.4, 341.6], [182.7, 330], [166, 318.3], [149.3, 306.6], [132.6, 294.9], [115.9, 283.2],
      [99.2, 271.5], [82.5, 259.8], [65.8, 248.1], [49.1, 236.5], [32.4, 224.8], [15.7, 213.1],
      [-0.9, 201.4], [-18.3, 190.9], [-38.4, 190.4], [-55, 201.5], [-62.4, 220.2], [-57.7, 239.7],
      [-46, 256.5], [-34.4, 273.2], [-22.7, 289.8], [-11, 306.5], [0, 323.7], [8.9, 342],
      [15.4, 361.3], [19.4, 381.3], [20.9, 401.6], [19.8, 421.9], [16.2, 442], [10.1, 461.4],
      [1.6, 479.9], [-9.1, 497.2], [-21.9, 513.1], [-36.6, 527.2], [-52.9, 539.3], [-70.4, 549.7],
      [-88.1, 559.9], [-105.7, 570.1], [-123.4, 580.3], [-141, 590.5], [-159.5, 598.7], [-179.8, 598.5],
      [-197.7, 607.4], [-208, 624.8], [-223.4, 637.6], [-242.5, 644.6], [-261.7, 651.5], [-280.8, 658.5],
      [-298.9, 667.7], [-312.1, 683], [-318.3, 702.3], [-318.6, 722.7], [-318.6, 743], [-318.6, 763.4],
      [-319.9, 783.7], [-328.7, 801.9], [-344.5, 814.5], [-364.1, 819.3], [-384.5, 819.3], [-404.9, 819.3],
      [-425.2, 819.3], [-445.6, 819.3], [-466, 819.3], [-486.4, 819.3], [-506.7, 819.3], [-527.1, 819.3],
      [-547.5, 819.3], [-567.9, 819.3], [-588.2, 819.3], [-608.6, 819.3], [-629, 819.3], [-649.4, 819.3],
      [-669.7, 819.3], [-690.1, 819.3], [-710.5, 819.3], [-730.9, 819.3], [-751.3, 819.3], [-771.6, 819.3],
      [-792, 819.3], [-812.4, 819.3], [-832.8, 819.3], [-853.1, 819.3], [-873.5, 819.3], [-893.9, 819.3],
      [-913.8, 815.9], [-930.9, 805.1], [-942.4, 788.4], [-946.5, 768.6], [-946.5, 748.2], [-946.5, 727.8],
      [-946.5, 707.5], [-946.5, 687.1], [-946.5, 666.7], [-946.5, 646.3], [-946.5, 626], [-946.5, 605.6],
      [-946.5, 585.2], [-946.5, 564.8], [-946.5, 544.5], [-946.5, 524.1], [-946.5, 503.7], [-946.5, 483.3],
      [-946.5, 462.9], [-946.5, 442.6], [-946.5, 422.2], [-946.5, 401.8], [-946.5, 381.4], [-946.5, 361.1],
      [-946.5, 340.7], [-946.5, 320.3], [-946.5, 299.9], [-946.5, 279.6], [-946.5, 259.2], [-946.5, 238.8],
      [-946.5, 218.4], [-946.5, 198.1], [-946.5, 177.7], [-946.5, 157.3], [-946.5, 136.9], [-946.5, 116.5],
      [-946.5, 96.2], [-946.5, 75.8], [-946.5, 55.4], [-942.8, 35.5], [-932.1, 18.3], [-916, 6],
      [-896.5, 0.3], [-876.2, 0], [-855.8, 0], [-835.4, 0], [-815.1, 0], [-794.7, 0],
      [-774.3, 0], [-753.9, 0], [-733.6, 0], [-713.2, 0], [-692.8, 0], [-672.4, 0],
      [-652, 0], [-631.7, 0], [-611.3, 0], [-590.9, 0], [-570.5, 0], [-550.2, 0],
      [-529.8, 0], [-509.4, 0], [-489, 0], [-468.7, 0], [-448.3, 0], [-427.9, 0],
      [-407.5, 0], [-387.2, 0], [-366.8, 0], [-346.4, 0], [-326, 0], [-305.6, 0],
      [-285.3, 0], [-264.9, 0], [-244.5, 0], [-224.1, 0], [-203.8, 0], [-183.4, 0],
      [-163, 0], [-142.6, 0], [-122.3, 0], [-101.9, 0], [-81.5, 0], [-61.1, 0],
      [-40.8, 0], [-20.4, 0],
    ],
    corners: [
      { name: 'TGR Corner', progress: 0.115 },
      { name: 'Coca-Cola Corner', progress: 0.166 },
      { name: '100R', progress: 0.213 },
      { name: 'Advan Hairpin', progress: 0.307 },
      { name: '300R', progress: 0.365 },
      { name: 'Dunlop Chicane', progress: 0.427 },
      { name: 'Panasonic Corner', progress: 0.795 },
    ],
  },
  {
    // Tsukuba Circuit, TC2000 layout, CLOCKWISE.
    // Curvature-profile centreline: Pit Straight -> Turn 1 Hairpin (R) ->
    // S-Curves (L-R) -> Dunlop Corner (L) -> Back Hairpin (R) -> Back
    // Straight (~456 m scaled) -> Final Sweeper (R). Measured on shipped
    // uniform Catmull-Rom spline: 2,045.0 m (0.0005% off 2.045 km),
    // net +360 deg, 0 crossings, min non-adjacent clearance 80.7 m,
    // min radius ~25.7 m. Pit lane RIGHT of travel (inside of Pit Straight).
    id: 'tsukuba',
    name: 'Tsukuba Circuit',
    shortName: 'Tsukuba', venue: 'Tsukuba Circuit',
    country: 'Japan', city: 'Shimotsuma', folder: 'tsukuba',
    lengthM: 2045, pitBoxes: 20, run: 'clockwise', layoutCount: 1,
    tags: ['circuit', 'original', 'Japan'], outlineOrient: 0,
    lengthKm: 2.045,
    width: 11,
    kerbWidth: 1.0,
    pitSide: 1,
    // Gentle ~4 m Kanto-plain relief: subtle dip through the S-Curves and
    // Dunlop Corner (0 m), gentle rise along the Back Hairpin and Back
    // Straight (4 m).
    elevation: [
      { progress: 0.000, y: 2.0 }, // start/finish, pit straight
      { progress: 0.111, y: 1.0 }, // Turn 1 Hairpin
      { progress: 0.210, y: 0.5 }, // S-Curves
      { progress: 0.382, y: 0.0 }, // Dunlop Corner (low point)
      { progress: 0.508, y: 3.0 }, // Back Hairpin
      { progress: 0.647, y: 4.0 }, // Back Straight (high point)
      { progress: 0.838, y: 2.5 }, // Final Sweeper
    ],
    // Width: 11 m nominal, tight hairpins at 10 m, Back Straight and Final
    // Sweeper slightly wider for drafting and exit commitment.
    widthProfile: [
      { progress: 0.000, width: 11.5 }, // pit straight
      { progress: 0.111, width: 10 },   // Turn 1 Hairpin
      { progress: 0.210, width: 10.5 }, // S-Curves
      { progress: 0.382, width: 10.5 }, // Dunlop Corner
      { progress: 0.508, width: 10 },   // Back Hairpin
      { progress: 0.647, width: 11.5 }, // Back Straight
      { progress: 0.838, width: 11.5 }, // Final Sweeper
    ],
    startProgress: 0,
    scenery: 'parkland',
    desc: 'The 2.045 km Japanese time-attack and club-racing benchmark: ' +
      'Turn 1 Hairpin, the quick S-Curves, Dunlop Corner under the arch, ' +
      'the Back Hairpin, the long Back Straight and the committed Final ' +
      'Sweeper onto the pit straight.',
    controlPoints: [
      [0, 0], [20.5, 0], [40.9, 0], [61.4, 0], [81.8, 0], [102.3, 0],
      [122.7, 0], [143.2, 0], [163.6, 0], [183.9, 2.2], [200.5, 13.7], [209.1, 31.9],
      [207.4, 52.1], [195.7, 68.6], [177.4, 77.2], [157.6, 82.5], [137.8, 87.8], [118.1, 93.1],
      [98.3, 98.4], [78.6, 103.7], [60.5, 113.1], [46.4, 127.8], [37.8, 146.3], [35.5, 166.5],
      [39.9, 186.4], [48.4, 205], [57.1, 223.5], [65.7, 242.1], [72.6, 261.3], [73.1, 281.6],
      [67.1, 301.1], [55.2, 317.6], [38.7, 329.5], [20.9, 339.8], [3.2, 350], [-14.5, 360.2],
      [-32.2, 370.5], [-48.7, 382.4], [-60.1, 399.3], [-64.8, 419.1], [-62.3, 439.3], [-55.3, 458.5],
      [-48.3, 477.7], [-41.3, 497], [-34.3, 516.2], [-27.3, 535.4], [-20.3, 554.6], [-13.3, 573.9],
      [-6.4, 593.1], [-4.8, 613.2], [-13.6, 631.4], [-30.3, 642.8], [-50.5, 644.1], [-68.6, 635.1],
      [-80.4, 618.5], [-90.7, 600.8], [-100.9, 583.1], [-111.1, 565.4], [-121.3, 547.7], [-131.6, 530],
      [-141.8, 512.2], [-152, 494.5], [-162.3, 476.8], [-172.5, 459.1], [-182.7, 441.4], [-192.9, 423.7],
      [-203.2, 405.9], [-213.4, 388.2], [-223.6, 370.5], [-233.8, 352.8], [-244.1, 335.1], [-254.3, 317.4],
      [-264.5, 299.7], [-274.8, 281.9], [-285, 264.2], [-295.2, 246.5], [-305.4, 228.8], [-314.2, 210.3],
      [-320.4, 190.8], [-324, 170.7], [-324.8, 150.3], [-323, 129.9], [-318.5, 110], [-311.4, 90.8],
      [-301.8, 72.8], [-289.9, 56.2], [-275.9, 41.3], [-260, 28.4], [-242.6, 17.7], [-223.9, 9.4],
      [-204.3, 3.7], [-184.1, 0.6], [-163.6, 0], [-143.2, 0], [-122.7, 0], [-102.3, 0],
      [-81.8, 0], [-61.4, 0], [-40.9, 0], [-20.5, 0],
    ],
    corners: [
      { name: 'Turn 1 Hairpin', progress: 0.111 },
      { name: 'S-Curves', progress: 0.210 },
      { name: 'Dunlop Corner', progress: 0.382 },
      { name: 'Back Hairpin', progress: 0.508 },
      { name: 'Back Straight', progress: 0.647 },
      { name: 'Final Sweeper', progress: 0.838 },
    ],
  },
];

// Look up a circuit by id. Returns undefined for an unknown id.
export function trackById(id) {
  return TRACKS.find((track) => track.id === id);
}
