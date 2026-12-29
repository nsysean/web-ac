# Tyre compounds deep — exact grip / temp / pressure / wear per compound & class

> Companion to `tyre-model.md` (architecture/slip/load). This file = the **per-compound numbers**.
> **Exact** = Kunos/Aris published or a dumped `tyres.ini` value. **Est.** = WEB-AC interpolation between
> exact anchors, labelled `*` — never present `*` values as Kunos data. AC ≠ ACC: AC `PRESSURE_IDEAL`
> is per-car (29–38 psi examples below); ACC DHF hot window is universal (26.0–27.0 dry).
> Charts are original WEB-AC plots from the tables, not screenshots.

## 1. Master table — AC compounds (exact temp/wear character, grip anchored)

![temp windows](../images/physics/tyre-deep-01-temp-windows.jpg)
![grip ladder](../images/physics/tyre-deep-03-grip-ladder.jpg)

Grip ordering on Kunos cars, most→least: **US > SS > S > M > H (full slicks) > SM semislick > ST street > SV Street-90s**
[drift setup guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2984712533).
μ anchors (DX/DY_REF at FZ0): street ≈**1.10**, slick ≈**1.8** as class averages
[GTPlanet](https://GTplanet.com/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-54);
DTM Slicks Medium **1.43/1.43** [GTPlanet dump](https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-453);
Huayra-type **1.51/1.48**, F3 Slicks Medium **1.78/1.78** (see `tyre-model.md` §1).
Intermediate μ below are `*` interpolations preserving that ordering and spacing (~0.05–0.08/step slicks, ~0.15 street→semi).

| Compound (class) | μx/μy @FZ0 | Temp optimum °C (exact) | Window width | Wear character (exact wording, condensed) | Life laps ~5 km/lap |
|---|---|---|---|---|---|
| Street-90s SV | 0.95*/0.93* | — (road, thermal-limited) | — | overheats, recovers after cool-down | 60–120* |
| Street ST | **1.10**/1.08* | **75–85** | 10 | easy to overheat, esp. fast corners; slight wear | 60–120* |
| Semislick SM | 1.25*/1.23* | **75–100** | 25 | gradual/linear, km after km; hates abuse/drift | 40–80* |
| GT3 Hard | 1.35*/1.36* | **70–100** | 30 | tiny wear after few laps, stable long stint, predictable | 40–70* |
| GT3 Medium | 1.43*/1.44* | **75–105** | 30 | linear, predictable, all-rounder | 25–40* |
| GT3 Soft | 1.50*/1.51* | **80–110** | 30 | wear **VERY fast**; real use = a couple of qualifying laps | 3–6* (qual) |
| GT2 SuperHard | 1.36*/1.37* | **80–100** | 20 | tiny wear, stable lots of laps, then lets go | 45–75* |
| GT2 Hard | 1.39*/1.40* | **80–100** | 20 | tiny initial wear, long plateau, then big grip loss | 40–65* |
| GT2 Medium | 1.45*/1.46* | **85–105** | 20 | linear gradual | 30–50* |
| GT2 Soft | 1.51*/1.52* | **90–105** | 15 | fast wear; hates under/over window | 12–20* |
| GT2 SuperSoft | 1.55*/1.56* | **90–105** | 15 | very fast wear; hates under/over window | 8–14* |
| Hypercar slick (Zonda R/599XX) | **1.51/1.48**-type | no exact value; ≈GT3-like, a generation worse | — | very similar to GT3 tyres | 20–40* |
| Vintage F1 '67 (single compound) | 1.15*/1.18* | **50–90** | 40 | gradual; full race OK unless overdriven/overheated | 50–80* |
| Lotus Exos 125 slick (dry+wet) | 1.65*/1.70* | **90–120** | 30 | whole fuel tank without big problems | 30–50* |
| Exos 125 S1 SuperSoft | 1.75*/1.78* | **85–110** | 25 | quite fast; **7–10 laps** before severe degradation | **7–10** |
| Exos 125 S1 Soft | 1.70*/1.73* | **105–125** | 20 | **15–20 laps**, linear degradation | **15–20** |
| Exos 125 S1 Medium | 1.65*/1.68* | **90–115** | 25 | long distance; whole race possible, slower at end | 35–60* |
| Exos 125 S1 Hard | 1.58*/1.61* | **110–135** | 25 | very stable, less grip; best laps late on low fuel | 45–70* |
| F3 Slicks Medium (dump) | **1.78/1.78** | — (tcurve_F3medium.lut) | — | WEAR_CURVE=F3medium_rear.lut | — |
| DTM Slicks Medium (dump) | **1.43/1.43** | — | — | WEAR_CURVE=slicksDTM90m_front.lut | — |

Sources: temps/wear [Aris via Steam](https://steamcommunity.com/app/244210/discussions/0/558749190563713912/),
Exos [Hardwareluxx repost of Aris](https://www.hardwareluxx.de/community/threads/assetto-corsa.933539/page-112),
guide form [Siebert setup guide PDF](https://cn.edurev.in/files/817773_ab9629bf-ff21-4dc2-8a2e-16a68759b613.pdf).
Key non-obvious exact facts: **harder ≠ colder window in formula** (Exos S1 Hard 110–135 °C is the *hottest* window;
soft works cooler) whereas **GT3 harder = colder/wider** (H 70–100 vs S 80–110). GT2 windows are narrower (15–20 °C)
than GT3 (30 °C) — GT2 compounds are track-developed, GT3 fixed-spec and explicitly "worse" than GT2 equivalents.
Outside window ≠ undriveable in AC; loss is subtle (lap time, not spin) — model as plateau multiplier, not cliff.

## 2. Pressure — cold set → hot target, exact ideals

![pressure](../images/physics/tyre-deep-02-pressure-cold-hot.jpg)

Setup edits **cold**; judge **hot** after 2–3 laps. `PRESSURE_IDEAL` is per car+compound in `tyres.ini`;
HUD apps colour pressure vs it: blue <95%, green 95–105%, red >105% of ideal
[Live Telemetry](https://github.com/albertowd/live-telemetry). So ±5% ≈ ±1.5 psi on a 30 psi ideal is the green band.

| Family / exact case | Hot psi | Climb cold→hot | Cold to set (derived) |
|---|---|---|---|
| Formula (F1/Hybrid) | 21–24 | +2 to +3 | 18–22 |
| LMP/prototype | 24–27 | +3 | 21–24 |
| GT2/GTE slick AC | 26–28 | +3 to +4 | 22–25 |
| GT3/GT4 slick AC | 26–28 | +4 (guide: GT slicks +3–5) | 22–24 |
| **DTM Slicks Medium (dump exact)** | **PRESSURE_IDEAL=29, PRESSURE_STATIC=23** | **+6 to ideal** | **23** |
| Semi-slick (Trofeo/Hankook) | 28–30 | +3 to +4 | 24–27 |
| TCR/touring | 28–31 | +3 to +4 | 24–28 |
| Street | 30–33 | +3 to +5 (quick-ref +2–3) | 26–30 |
| Vintage (Trofeo Classico) | 26–30 | varies a lot | 23–27* |
| Wet (AC family table) | 28–32 | +1 to +2 | 26–31 |
| **BMW M4 street (exact ideal)** | **38** | — | ~34–35* |
| **BMW M4 semislick (exact ideal)** | **34** (33–35 can be best by track temp) | — | ~30–31* |
| ACC DHF dry, all classes (1.9) | **26.0–27.0** | blanket 65 °C start | ~24.5–25.6 typ. |
| ACC DHF wet (1.9) | **30.0–31.0** (older guides 29.5–31.0) | +1 to +2 | ~28.5–29.0 |
| ACC DHE 2020 GT3 (superseded) | 27.3–27.8 | — | — |
| ACC DHD2 2019 GT3 (superseded) | 27.5–28.0 | — | — |
| ACC GT4 (pre-1.9) | 26.8–27.4 | — | — |

Family table [ApexSimApps](https://www.apexsimapps.com/tyre-pressures-assetto-corsa.html) (community approx., labelled as such there);
DTM dump [GTPlanet](https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-453)
(also exact: `PRESSURE_SPRING_GAIN=9398 N/m/psi, PRESSURE_FLEX_GAIN=0.5, PRESSURE_RR_GAIN=0.55, PRESSURE_D_GAIN=0.004`);
M4 ideals [GTPlanet](https://www.gtplanet.net/forum/threads/ps4-physics-updates-and-special-events.354807/page-9);
ACC [Coach Dave](https://coachdaveacademy.com/tutorials/the-ultimate-acc-car-setup-guide/),
[Traxion](https://traxion.gg/why-tyre-pressures-are-key-to-winning-in-asetto-corsa-competizione/).
Rules: +10 °C track ⇒ +0.5–1.0 psi hot off same cold; ≈0.1 psi per 1 °C ambient correction;
1 psi off optimum ≈ tenths/lap in ACC (5–6 tenths claimed by Coach Dave pressure guide — treat as upper bound).
**Trap:** generic "GT slick 26–28" contradicts exact AC ideals (DTM 29, M4 semi 34, M4 street 38).
WEB-AC must store `pIdeal` **per car+compound**, with family table only as default for unknown cars.

## 3. ACC compounds — one dry, one wet (exact)

Since ACC v1.9 there is **only one dry compound for every class: 2023-spec Pirelli DHF** (GT3=GT4=TCX),
plus DHF wet [Coach Dave](https://coachdaveacademy.com/tutorials/the-ultimate-acc-car-setup-guide/).
No soft/medium/hard choice exists in ACC — do not invent one.

| ACC tyre | Hot psi | Core temp °C | Start temp | Wear |
|---|---|---|---|---|
| DHF dry | 26.0–27.0 (sweet spot ~26.5) | working 70–100, optimum **80–90**; decent grip 40–130, Pirelli optimum 70–90 | blankets ~65 (hotlap 80) | tread 3.00 mm new → <1.5 very consumed |
| DHF wet | 30.0–31.0 | cooler; keep pressure up as water cools tyre | 25 °C (no blankets) | overheats/grains/blisters fast if run dry |
| DHE 2020 dry (old) | 27.3–27.8 | 70–100 | 65 | as above |
| DHD2 2019 dry (old) | 27.5–28.0 | 70–100 | 65 | as above |

Graining below ~70 °C, blistering above ~100 °C (Coach Dave); IMO spread target ≤9 °C front / ≤5 °C rear,
hard limit 15 °C. Pirelli nominal optimum 29 psi, 20 psi legal minimum, teams run below nominal (Kunos blog, `tyre-model.md` §5).

## 4. Wear rate & life — numbers

![life laps](../images/physics/tyre-deep-04-life-laps.jpg)
![wear curves](../images/physics/tyre-deep-05-wear-curves.jpg)
![ACC tread](../images/physics/tyre-deep-06-acc-tread.jpg)

**AC mechanism:** `WEAR_CURVE` LUT maps virtual km (distance × slip severity) → grip multiplier, per compound;
apps compute life-to-94%-grip from it; pit thresholds in one CSP app: F1 avg wear <75%/grip <60%,
GT3 avg wear <63%/grip <55% [Tyre AI Pitstop](https://www.overtake.gg/downloads/tyre-ai-pitstop.83953/).
Exact LUT point values for Kunos compounds are **not published** (encrypted data) — shapes below are from
Aris's character descriptions; rates are WEB-AC calibration to the exact life anchors (Exos S1, GT3 Soft qual).

| Compound | Wear shape | Grip loss / lap* (at peak, ~5 km) | Laps to 94% grip* | Laps to severe* |
|---|---|---|---|---|
| GT2/Exos SuperSoft | fast, cliff | 0.8–1.2% | 5–8 | 7–14 (Exos exact 7–10) |
| GT3 Soft | very fast linear | 0.7–1.0% | 6–9 | 3–6 qual-useful |
| GT2 Soft / Exos S1 Soft | linear-fast | 0.4–0.6% | 10–15 | 15–20 (Exos exact) |
| GT3/GT2 Medium | linear | 0.25–0.35% | 17–24 | 25–50 |
| GT3/GT2 Hard/SuperHard | plateau → cliff | 0.05% then cliff | 30–45 | 40–75 |
| Semislick | gradual linear | 0.15–0.25% | 24–40 | 40–80 |
| Street | thermal-first, slight wear | 0.1–0.2% + overheat | 30–60 | 60–120 |
| Vintage '67 | gradual | 0.1–0.2% | 30–50 | full race |
| ACC DHF dry | tread-mm linear, feedback <2 mm | **0.033–0.043 mm/lap** (worked ex.) | — | **35 rear / 46 front laps to 1.5 mm** |

**ACC exact-ish rate:** worked example 4 laps → rear 2.83 mm, front 2.87 mm ⇒ **0.0425 / 0.0325 mm/lap**;
40-lap stint ⇒ rear ≈1.3 mm (near limit), front ≈1.7 mm [Solox](https://solox.gg/acc-tyre-wear/).
Derived: 1.5 mm consumed at 35 (rear) / 46 (front) laps; a set does a full ~1 h fuel stint in most GT3s;
20–30 min sprint wear is a non-issue (heat is). Laps 1–2 scrub-in below peak, then peak, then slow steady fall;
well under 2.0 mm sliding accelerates wear (positive feedback). Wear drivers ranked: slip (corner/brake/wheelspin)
≫ toe/camber scrub > distance; IMO-layer wear so camber/toe kill one shoulder (Kunos blog).
Sets remember wear across the weekend in ACC.

**Temperature→grip shape:** `PERFORMANCE_CURVE` LUT (temp °C → grip multiplier) per compound
[CSP thermal docs](https://wiki.acmods.cn/en/car/physics/tyre-thermal-models.html); exact Kunos LUT points unpublished.
WEB-AC plateau calibration*: 1.00 in window, ~0.90 at −20 °C below, ~0.82 cold (<40 °C slick),
~0.92 at +15 °C over, ~0.80 greasy (+30 °C over); street falls faster over window (easy overheat),
vintage falls slowest. Judge core temp; surface flashes 50→120 °C+ within a lap (`tyre-model.md` §4).

## 5. Failures / gaps recorded

- Browser search rate-limited (429) on: SF15-T/F138 compound ideals, `tcurve.lut` point values, Trofeo/hypercar
  exact temp/pressure, Sidekick per-car ideal list. Not retried per instruction; F138 mod-variant numbers
  (26 psi, SS 100/S 105/M 110/H 115 °C centres) exist but are a **mod remodel, not Kunos** — excluded from exact tables.
- Kunos `WEAR_CURVE`/`PERFORMANCE_CURVE` LUT points and most per-car `PRESSURE_IDEAL` values are in encrypted
  data, not published; only dumped examples (DTM, M4, F3, Huayra-type) are exact. All `*` cells are estimates.
- AC has no native wet compound for most cars (Exos wet excepted); wet rows are ACC/CSP-family values.

## Replicate in WEB-AC:

JS-ready parameter table — one row per compound; `mu` at `Fz0`, temps °C core, pressures psi,
`wearPerLap` = grip fraction lost/lap at ~5 km in-window (ACC row: mm/lap instead, flagged),
`shape`: `cliff|linear|plateau|thermal`. Exact fields unmarked in §1–4; `*` estimates carried as-is for tuning.

```js
const TYRE_COMPOUNDS = [
 // id,            muX,  muY,  Fz0,  lsExp, flaDeg, fall, tLo, tHi, pCold, pHotLo, pHotHi, pIdeal, climb, wearPerLap, lifeLaps:[lo,hi], shape
 {id:'street90s', muX:.95, muY:.93, Fz0:3200, ls:.84, fla:8.2, fall:.84, tLo:70, tHi:82,  pCold:29, pHot:[30,33], pIdeal:32,   climb:3,   wear:.0015, life:[60,120], shape:'thermal'},
 {id:'street',    muX:1.10,muY:1.08,Fz0:3400, ls:.82, fla:7.5, fall:.86, tLo:75, tHi:85,  pCold:29, pHot:[30,33], pIdeal:32,   climb:3,   wear:.0015, life:[60,120], shape:'thermal'}, // M4 exact pIdeal 38
 {id:'semislick', muX:1.25,muY:1.23,Fz0:3400, ls:.80, fla:7.4, fall:.87, tLo:75, tHi:100, pCold:26, pHot:[28,30], pIdeal:29,   climb:3.5, wear:.0020, life:[40,80],  shape:'linear'},  // M4 exact pIdeal 34
 {id:'gt3_hard',  muX:1.35,muY:1.36,Fz0:3200, ls:.78, fla:7.2, fall:.89, tLo:70, tHi:100, pCold:23, pHot:[26,28], pIdeal:27,   climb:4,   wear:.0008, life:[40,70],  shape:'plateau'},
 {id:'gt3_med',   muX:1.43,muY:1.44,Fz0:3200, ls:.76, fla:7.6, fall:.88, tLo:75, tHi:105, pCold:23, pHot:[26,28], pIdeal:27,   climb:4,   wear:.0030, life:[25,40],  shape:'linear'},
 {id:'gt3_soft',  muX:1.50,muY:1.51,Fz0:3200, ls:.76, fla:7.9, fall:.86, tLo:80, tHi:110, pCold:23, pHot:[26,28], pIdeal:27,   climb:4,   wear:.0085, life:[3,6],    shape:'linear'},
 {id:'gt2_superhard',muX:1.36,muY:1.37,Fz0:3200,ls:.78,fla:7.2, fall:.90, tLo:80, tHi:100, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0007, life:[45,75],  shape:'plateau'},
 {id:'gt2_hard',  muX:1.39,muY:1.40,Fz0:3200, ls:.77, fla:7.3, fall:.89, tLo:80, tHi:100, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0010, life:[40,65],  shape:'plateau'},
 {id:'gt2_med',   muX:1.45,muY:1.46,Fz0:3200, ls:.76, fla:7.6, fall:.88, tLo:85, tHi:105, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0028, life:[30,50],  shape:'linear'}, // DTM dump: mu 1.43, pIdeal 29, pStatic 23
 {id:'gt2_soft',  muX:1.51,muY:1.52,Fz0:3200, ls:.76, fla:7.9, fall:.86, tLo:90, tHi:105, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0050, life:[12,20],  shape:'linear'},
 {id:'gt2_supersoft',muX:1.55,muY:1.56,Fz0:3200,ls:.75,fla:8.0, fall:.85, tLo:90, tHi:105, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0100, life:[8,14],   shape:'cliff'},
 {id:'hypercar',  muX:1.51,muY:1.48,Fz0:3468, ls:.75, fla:7.6, fall:.87, tLo:75, tHi:105, pCold:26, pHot:[29,32], pIdeal:32,   climb:4,   wear:.0035, life:[20,40],  shape:'linear'},
 {id:'vintage67', muX:1.15,muY:1.18,Fz0:2600, ls:.85, fla:9.0, fall:.90, tLo:50, tHi:90,  pCold:25, pHot:[26,30], pIdeal:28,   climb:3,   wear:.0015, life:[50,80],  shape:'linear'},
 {id:'exos125',   muX:1.65,muY:1.70,Fz0:2600, ls:.62, fla:6.0, fall:.91, tLo:90, tHi:120, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0020, life:[30,50],  shape:'linear'},
 {id:'exosS1_ss', muX:1.75,muY:1.78,Fz0:2600, ls:.58, fla:5.8, fall:.90, tLo:85, tHi:110, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0100, life:[7,10],   shape:'cliff'},
 {id:'exosS1_s',  muX:1.70,muY:1.73,Fz0:2600, ls:.60, fla:5.7, fall:.91, tLo:105,tHi:125, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0050, life:[15,20],  shape:'linear'},
 {id:'exosS1_m',  muX:1.65,muY:1.68,Fz0:2600, ls:.62, fla:5.6, fall:.92, tLo:90, tHi:115, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0022, life:[35,60],  shape:'linear'},
 {id:'exosS1_h',  muX:1.58,muY:1.61,Fz0:2600, ls:.64, fla:5.5, fall:.92, tLo:110,tHi:135, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0012, life:[45,70],  shape:'plateau'},
 {id:'f3_med',    muX:1.78,muY:1.78,Fz0:1915, ls:.49, fla:6.5, fall:.92, tLo:85, tHi:115, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0030, life:[20,35],  shape:'linear'}, // Fz0 front; rear 2142, ls .60
 {id:'acc_dhf_dry',muX:1.45,muY:1.46,Fz0:3200,ls:.76, fla:7.6, fall:.88, tLo:80, tHi:90,  pCold:25, pHot:[26.0,27.0], pIdeal:26.5, climb:1.7, wear:.0375, life:[35,46], shape:'linear', wearUnit:'mmPerLap', treadNewMm:3.0, treadDeadMm:1.5, tWork:[70,100], blanketC:65},
 {id:'acc_dhf_wet',muX:.85, muY:.83, Fz0:3200, ls:.85, fla:8.5, fall:.90, tLo:40, tHi:70,  pCold:28.8,pHot:[30.0,31.0],pIdeal:30.5, climb:1.5, wear:.0500, life:[25,40], shape:'linear', wearUnit:'mmPerLap', treadNewMm:3.0, treadDeadMm:1.5, blanketC:25, dryWearMult:4},
];
// usage: tempMult = plateau(Tcore, tLo, tHi, coldFloor=.82, hotFloor=.80, edgeC=25);
// pressMult = 1 - 0.010*((psi-pIdeal)/1.5)**2 clamped >=.86; green band = pIdeal*0.95..1.05;
// wearGrip: cliff/plateau = 1-0.35*sigmoid((laps-life[0])/2); linear = 1-wear*laps*(slipFactor);
// ACC: treadMm -= wear*slipFactor per lap; grip falls slowly, feedback x1.5 below 2.0mm, dead <1.5mm.
```
