# Round 2 T1-A1 — per-car dimensions / proportions data

Scope: `src/data/cars.js` only (+ this report). No browser used (RAM tight:
547–905 MiB available during the task). Pure data module stays import-free.

Why: car-select REPORT iter3/4 and chase-car REPORT iter2/3 both land on the
same root cause — every closed-body car renders as one Ferrari-GLB silhouette
(Abarth hatch and boxy E30 included), cabin a black box. `cars.js` previously
carried only `lengthM/widthM/wheelbaseM/wheelRadius`, so no consumer could
tell a 3.66 m hatch from a 4.71 m GT3. `recon/cars/*.md` has spec tables but
no dimension tables (checked by grep), so factual dims below come from
manufacturer/press/spec sources found by web search; recon remains the source
for the performance specs already in the file.

## Schema added to every car (existing fields/API untouched)

Flat, metres, origin at ground centre, nose −Z (carMeshParts convention):

- `heightM` — overall height excl. mirrors (312T: incl. tall airbox;
  X-Bow: roll hoop; SF15-T: airbox, excl. T-camera).
- `trackFrontM`, `trackRearM` — centre-to-centre track; `trackM` = their mean
  (single-value consumers: skidmarks/physics).
- `wheelDiameterFrontM/RearM`, `wheelWidthFrontM/RearM` — overall tyre
  diameter/section width (not rim). Road-car diameters computed from the
  tyre code (rim×25.4 + 2·width·aspect%); racer sizes are the published
  slick designations.
- `frontOverhangM`, `rearOverhangM` — invariant: sum = `lengthM − wheelbaseM`
  (verified for all 12). Axle positions for mesh builders:
  `frontAxleZ = −lengthM/2 + frontOverhangM`,
  `rearAxleZ = +lengthM/2 − rearOverhangM` (NOT ±wheelbase/2 — e.g. SLS GT3
  cabin/axles sit well back, SF15-T nose is long).
- `cabinCenterZM` (negative = forward cabin: 458/MP4/Elise/SF15-T),
  `cabinLengthM`, `cabinWidthM` — greenhouse/cockpit opening box.
- `groundClearanceM`.
- `silhouette: { bodyStyle, enginePosition, openWheel, openCockpit,
  noseHeightM, beltlineHeightM, roofHeightM (= heightM), rearDeckHeightM,
  wingType, wingSpanM, wingHeightM, frontWingSpanM, splitter, diffuser }`
  — `wingType` ∈ roofSpoiler|lip|ducktail|gtWing|gt3Wing|driftWing|
  formulaWing|classicWing|none; `splitter` ∈ lip|gt3|formula|classic;
  `diffuser` ∈ none|small|gt3|formula. Span/height are `null` where there
  is no separate wing (lip/ducktail/none).
- `dimsNote` — one-line provenance per car.

`wheelRadius` deliberately unchanged: gearing/top-speed calibration depends
on it and it is a loaded rolling radius, so it need not equal
`wheelDiameter*/2` (312T front is the extreme: 0.51 m tyre, 0.34 radius
kept for the driven-axle gearing maths).

## Values (m) and provenance

F = factual/sourced, E = authored estimate (see per-car notes).

| car | L×W×H | WB | track F/R | tyre Ø F/R | tyre W F/R | cabinZ | wing |
|---|---|---|---|---|---|---|---|
| Abarth 500 AC | 3.66×1.70E×1.44E | 2.30 | 1.41/1.40 | 0.61/0.61 | 0.20/0.20 | +0.35E | roofSpoiler |
| BMW M3 E92 | 4.62×1.80×1.42 | 2.76 | 1.54/1.54 | 0.65/0.67 | 0.245/0.265 | +0.25E | lip |
| Ferrari 458 | 4.53×1.94×1.21 | 2.65 | 1.67/1.61 | 0.67/0.71 | 0.235/0.295 | −0.35E | ducktail |
| Nissan GT-R Nismo | 4.67×1.90×1.37 | 2.78 | 1.60/1.60 | 0.71/0.71 | 0.255/0.285 | +0.30E | gtWing |
| BMW Z4 GT3 | 4.51×2.01×1.21 | 2.51 | 1.62/1.67 | 0.68/0.71 | 0.30/0.31 | +0.45E | gt3Wing |
| McLaren MP4-12C GT3 | 4.51×2.00×1.15 | 2.67 | 1.66E/1.63E | 0.66/0.71 | 0.325/0.325 | −0.30E | gt3Wing |
| Mercedes SLS AMG GT3 | 4.71×1.99×1.20 | 2.68 | 1.70E/1.68E | 0.68/0.71 | 0.287/0.315 | +0.55E | gt3Wing |
| Ferrari SF15-T | 4.99E×1.80×0.95 | 3.30E | 1.46/1.42 | 0.66/0.66 | 0.245/0.325 | −0.20E | formulaWing |
| Ferrari 312T | 4.14×2.03×1.28 | 2.52 | 1.51/1.53 | 0.51/0.66 | 0.234/0.411 | −0.05E | classicWing |
| BMW M3 E30 Drift | 4.35×1.68×1.37 | 2.57 | 1.41/1.44 | 0.63E/0.64E | 0.235E/0.265E | +0.20E | driftWing |
| Lotus Elise SC | 3.79×1.72×1.12 | 2.30 | 1.46/1.51 | 0.60/0.63 | 0.175/0.225 | −0.05E | lip |
| KTM X-Bow R | 3.74×1.92×1.20 | 2.43 | 1.67/1.63 | 0.60/0.64 | 0.205/0.255 | +0.05E | none |

All cabin boxes, overhang splits (except Abarth/M3 E92/X-Bow rear, sourced),
racer ground clearances, GT3 wing span 1.85/height, and every
nose/beltline/deck height are proportion estimates for the procedural mesh
builders — plausible authored values, not factory figures. They are the
identity cues (tall hatch vs low mid-engine vs long-bonnet GT), not claims.

### Per-car sources

- **Abarth 500 Assetto Corse** — road 500: 3657×1627×1485, WB 2300, track
  1409/1402, overhangs 776/581 (auto-data); Abarth spec sheet: track
  1406.8/1397, height 1490 to roof (fiat500usa). Cup car: Michelin slick
  20/61-17 on 7×17 rims (Abarth Technical Handbook 2011). No published cup
  width/height found → width 1.70 (flared arches; was 1.75 shipped) and
  height 1.44 (lowered) are estimates, track kept at road values.
  https://www.auto-data.net/en/compare?carId1=42426&carId2=&carId3=
  https://www.fiat500usa.com/2012/02/fiat-500-abarth-specifications.html
  https://www.scribd.com/document/291145206/Technical-Handbook-Abarth-500-a-C-and-L-E
- **BMW M3 E92** — 4615×1804×1418–1424, WB 2761, track 1538–1540/1539,
  overhangs 805/1049, tyres 245/35R19 + 265/35R19 (auto-data).
  https://www.auto-data.net/en/bmw-m3-coupe-e92-4.0-v8-420hp-m-dct-25248
- **Ferrari 458 Italia** — 4527×1937×1213, WB 2650, tyres 235/35ZR20 +
  295/35ZR20 (Ferrari); track 1672/1606, clearance 113 (spec listings).
  https://www.ferrari.com/en-US/auto/458-italia
  https://www.redbook.com.au/cars/details/2013-ferrari-458-italia-auto/SPOT-ITM-326420/
- **Nissan GT-R Nismo** — 4670 (JP Nismo; 4680 elsewhere)×1895×1370,
  WB 2780, track 1600/1600 Nismo (1590/1600 base), clearance 105–110,
  tyres 255/40ZRF20 + 285/35ZRF20 (Nissan JP spec sheet / brochure).
  http://m.autoinfo.jp/release/GT-R_sepc_201311.pdf
  https://automobilisto.de/au/archive/nissan/gt-r-skyline-gt-r/nismo-2017-au.pdf
- **BMW Z4 GT3** — body 4395 excl. rear wing ×2010×1205–1210, WB 2509–2510,
  track 1623/1667, Michelin 300/680-18 + 310/710-18 (BMW Motorsport).
  Shipped `lengthM` 4.51 kept as overall incl. wing; rear overhang absorbs it.
  https://newsroom.bmwgroup.com/americas/debut-for-the-bmw-z4-gte-and-the-newly-structured-bmw-team-rll---crowne-plaza-hotels--resorts-on-board-as-premium-partner-again-in-2013
  https://www.bmw-sg.com/bmw-news/bmw-z4-gt3-will-represent-bmw-motorsport-at-thr-24-hours-nurburgring/2012/04/24/
- **McLaren MP4-12C GT3** — width 1995, height 1145, WB 2670 (McLaren GT
  spec); length 4515 (iRacing manual); Pirelli GT3 fitment 325/660-18 front,
  325/705-18 rear (Pirelli tyre booklet; earlier Michelin fitments differed,
  e.g. 30/65 + 31/71). Track not published → estimated inside the 2.00 width.
  https://www.pistonheads.com/news/general-pistonheads/revised-mp4-12c-gt3-racer-shown-at-goodwood/23878
  <https://www.gt-world-challenge-asia.com/documents/team/33/P_Book - Blancpain Asia Series 2017.pdf>
- **Mercedes-Benz SLS AMG GT3** — 4710×1990×1195 (AMG GT3 spec listings);
  tyres 287×682 front, 315×708 rear on 12×18/13×18 (AMG press material);
  WB 2680, road track 1682/1653 → GT3 track estimated slightly wider.
  http://www.dpccars.com/blog/mercedes-sls-amg-gt3-on-race-track-video/
  http://www.nextcar.com.au/n.mb.sls.amg.gt3.10apr.html
- **Ferrari SF15-T** — height 950 excl. T-camera, track 1460/1416
  (F1technical); Pirelli 245/660-13 + 325/660-13 (Pirelli, pre-2017 sizes).
  Length/wheelbase were never disclosed by Ferrari → shipped 4.99/3.30 kept
  and flagged estimate; width 1.80 is the 2015 regulation maximum.
  https://www.f1technical.net/f1db/cars/1027/ferrari-sf15-t
  https://www.racetechmag.com/2016/08/pirelli-test-2017-tyres/
- **Ferrari 312T** — 4143×2030×1275, WB 2518, track 1510/1530, Goodyear
  9.2/20.0-13 front + 16.2/26.0-13 rear (F1technical). Height includes the
  tall 1975 airbox; roofHeightM therefore sits above the rear wing.
  http://WWW.F1TECHNICAL.NET/f1db/cars/335/ferrari-312t
- **BMW M3 E30 Drift** — base E30 M3: 4345×1680×1370, WB 2565, track
  1412–1414/1434–1435, stock tyre 205/55R15 (auto-data). The AC drift car
  is a fictionalised build (E46 engine swap per recon), so its wheel/tyre
  size (0.63/0.64 Ø, 0.235/0.265 wide) and 0.08 clearance are estimates.
  https://www.auto-data.net/en/compare?carId1=9888&carId2=&carId3=
- **Lotus Elise SC** — 3785×1719×1117 (1143 in some listings, soft-top
  variance; 1.12 used), WB 2300, track 1457/1503–1507, clearance 140,
  tyres 175/55R16 + 225/45R17.
  https://www.encycarpedia.com/lotus/08-elise-sc-roadster
  https://www.carsguide.com.au/lotus/elise/price/2008/sc?id=FhDMJZTS
- **KTM X-Bow R** — 3738×1915×1202, WB 2430, track 1672/1626, tyres
  205/40R17 + 255/35R18 (KTM brochure); rear overhang 542 (type approval).
  https://www.ktm.com/language-masters/en/folder/KTM%20X-BOW%20Folder%20R-RR%202021%20EN.pdf
  https://www.reception-par-type.ch/en/vehicle/ktm-x-bow-r-x-bow-3-1kb403

## Corrections to previously shipped L/W/WB (only where sourced)

- Abarth width 1.75 → 1.70 (estimate, flared cup arches over 1.627 road body)
- M3 E92 length 4.61 → 4.62 (4615 mm)
- Z4 GT3 wheelbase 2.50 → 2.51 (2509 mm)
- MP4-12C GT3 width 2.03 → 2.00 (1995 mm)
- SLS AMG GT3 length 4.66 → 4.71 (4710 mm)
- 312T length 4.49 → 4.14, width 1.93 → 2.03, wheelbase 2.56 → 2.52
  (shipped values matched no 312T variant; 312T2 WB was 2560)
- All other L/W/WB values already matched sources at 2 dp and are unchanged.
  Collision capsule and mesh dims read lengthM/widthM, so the 312T will get
  shorter/wider — that is the real car; flagging for physics/mesh owners.

## Consumer notes / gaps

- `src/world/carMeshParts.js` MODEL_CUES heights now conflict with sourced
  heights (Abarth roofY 1.58 vs 1.44, Elise 1.26 vs 1.12, E30 1.42 vs 1.37,
  MP4 1.18 vs 1.15, Z4 1.24 vs 1.21, SLS 1.26 vs 1.20) and its wheel widths
  are class guesses (e.g. Elise 0.20/0.23 vs real 0.175/0.225, 312T rear
  0.40 ≈ 0.411 ✓). Downstream mesh work should prefer `cars.js` dims and
  keep MODEL_CUES only for styling cues (lights/grille/exhaust/stripes).
  Not edited here — outside this task's file ownership.
- Wheel visual radius should be `wheelDiameter*/2` per axle (312T and
  Elise/Abarth differ front/rear a lot); hub height likewise per axle.
  Physics `wheelRadius` stays the single rolling radius.
- Unknown/estimated, do not quote as fact: SF15-T length/wheelbase, MP4/SLS
  GT3 track, Abarth cup width/height, E30 drift tyres, all cabin boxes,
  silhouette heights/spans, racer ground clearances.
- No `null` dims: every field is populated (null only for absent wing
  span/height), with estimates flagged above and in `dimsNote`.

## Verification

- `node --check src/data/cars.js` — OK.
- Node import: prints all 12 cars with L×W×H, WB, track, wheel Ø/W, cabinZ,
  openWheel, wingType; invariant checks (required fields present,
  overhangs sum to L−WB, trackM = mean, track+tyre ≤ width+0.06,
  roofHeightM = heightM, carById round-trip) — 0 failures.
- `node --test tests/smoke.test.js` — 8/8 pass (incl. roster + gearing).
- No browser run (data-only change; RAM 547 MiB available at check time).
