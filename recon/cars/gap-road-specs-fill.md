# Road-car spec gaps — fill for `base-cars-road-deep.md` (WAVE3 R3)

Reference only, `recon/` only. Fills every `—` cell in the 51-row Production+Supercar table, plus gear ratios/final drive for 16 popular road cars. **Status tags are per-cell:** `V-AC` = verified AC-UI mirror, `V` = verified real-car/manufacturer/period source, `E` = estimate derived here (scaling/drag/gearing — formula in notes), `C` = sources conflict, build value chosen and flagged. Never present `E`/`C` as AC data in menus without the flag. No new images: existing `base-road-deep-*` (6) cover the silhouettes; Alfieri/LaFerrari/Huayra BC refs are missing but were not added (light pass, no licence-verified source) — fictionalise shapes anyway.

## 1. Gap fills (row # = base file)

| # | Car | Filled cell(s) | Build value | Status | Basis |
|---:|---|---|---|---|---|
|1|Abarth 595 EsseEsse (classic)|0–100|26.3 s (top stays ~120)|V (0–100) / C (top 118 vs 130 claimed)|FastestLaps 32 PS car: 26.3 s, 118 km/h [7]; period/Abarth claim >130 km/h — AC ~120 sits between, keep 120|
|2|595 Step 1|0–100, top|26.3 s, 120 km/h|E|Chassis-only step, same 32 hp/470 kg as #1 → identical straight-line figures|
|3|595 Step 2|0–100, top|~14.0 s, ~140 km/h|E|65 hp: power-scaled 0–100; top drag-scaled 120·(65/32)^⅓≈152 but gearing/redline (~6500) caps ≈140|
|5|Abarth 500 EsseEsse Step 1|0–100, top|~7.0 s, ~217 km/h|E|175 vs 160 hp: 7.4 s scaled; top 211·(175/160)^⅓≈217|
|6|Alfa Romeo 33 Stradale|0–100|5.5 s claimed (4.9 period test)|V/C|Alfa claim 5.5–5.6 s, 260 km/h; Auto Italiana 1969 measured 4.9 s/245 km/h [13]. Menu 5.5, physics may use 5.2|
|9|Giulietta QV Launch Edition|gears, 0–100, top|6 DCT (TCT), 6.0 s, 242 km/h|V|2014 QV/LE: 240 hp, 6-sp twin-dry-clutch, >240 km/h, 6.0 s (Alfa press) [12]; some UK copy says 6.6 s 0–60 — EU 0–100 figure used. Note base row torque 349 Nm vs press 340 Nm|
|12|Audi Sport quattro Step 1|0–100, top|~4.4 s, ~266 km/h|E|373 vs 306 hp: 4.9 s scaled; top 250·(373/306)^⅓≈266 (gearing permitting)|
|15|BMW 1M Coupé Stage 3|0–100, top|~4.4 s, ~280 km/h|E|400 vs 340 hp; base top 250 is limiter, not drag — Stage 3 limiter unknown, 280 is drag estimate, flag it|
|18|Lotus Elise SC Step 1|0–100, top|4.6 s, 233 km/h|E|Chassis-only, same power/mass as base Elise SC|
|19|Lotus Elise SC Step 2|0–100, top|4.6 s, 235 km/h|V-AC|AC-UI mirror [6]|
|20|Maserati Alfieri (concept)|gears, 0–100, top, redline|6 AMT (MC Shift), ~4.4 s, ~300 km/h, ~7500 rpm|V (gears) / E (rest)|Maserati press: GranTurismo MC Stradale transaxle, 6-sp electro-actuated MC Shift, 460 bhp @7000, 520 Nm [3]. No factory 0–100/top ever published (concept) — estimates from donor car (4.5 s/303 km/h) at AC mass 1496 kg; redline from donor V8, power peak 7000 verified. Reject web claims of 8-AT/V6 — that is the later production concept, not this car|
|33|Ferrari LaFerrari|kg|**1430 build** (1255 dry V; kerb 1345–1585 C)|C/E|AC UI blank [2]. Dry 1255 kg claimed [1]; kerb figures conflict wildly (Autocar ~1345 with fluids vs 1585 in some tables). 1255 would make it 1.30 kg/hp vs P1 1.61/Huayra 1.86 on kerb-ish AC masses — not comparable. Build 1430 (mid-kerb estimate, 1.49 kg/hp), store `massKg:1430, massFlag:'estimate-kerb', dryKg:1255`|
|35|Ferrari 458 Italia Stage 3|0–100, top|~3.0 s, 325 km/h|E (0–100) / V-AC (top)|Top from AC mirror [8]; 0–100 traction-limited, mass 1573→1140 kg, range 2.9–3.1|
|37|Ferrari F40 Stage 3|0–100, top|~3.6 s physics (~3.3 menu), ~345 km/h|E|610+ hp vs 478: drag top 324·(610/478)^⅓≈350, gearing caps ≈363 @7800, use 345. Base F40 AC-UI 0–100 is 3.5 vs real 4.1 — keep both flags, do not mix|
|46|Pagani Huayra BC|hp/Nm correction, 0–100, top|754 hp (764 PS), 1000 Nm, 1218 kg, ~2.9 s, ~355 km/h|V (power/mass) / E (perf) / C (top)|**Correction to base row:** 789 hp/1100 Nm was early press (800 PS target); Pagani's own page lists 764 CV/1000 Nm [5][27]. AC-UI row still not retrieved — if AC internally uses 800 PS, menu parity needs that flag. 0–60 mph 2.8 s ⇒ 0–100 ≈2.9 (FastestLaps est. 3.0 [4]). Top: Pagani never published; evo est. 354, other sources copy standard Huayra's 383 — BC's wing/drag makes 355 the build value|
|47|Lotus Evora S|0–100 (top conflict)|4.8 s, top 277 km/h build (286 also claimed)|V/C|Lotus announcement: 4.8 s, 172 mph = 277 km/h [10]; Lotus history page says 286 km/h/4.4 s — rejected as inconsistent, and AC Stage 2 top is also 277|
|51|Lotus 2-Eleven GT4|0–100, top|3.7 s, 260 km/h|V-AC|AC-UI mirror [11] (real road 2-Eleven: 3.9 s/250 km/h — AC GT4 tune is quicker, use AC for parity)|

All other `—` cells: none remain. Remaining unknowns are now only flagged estimates/conflicts above — no cell needs `null` in `cars.js` if `sourceFlags` carries `estimate`/`conflict` per field.

## 2. Gear ratios + final drive — popular road cars

Real-car ratios (`V` unless noted). `overall = gear × final`. Two traps: **dual final drives** (Huracán/R8-gen2 DCTs use two pinions — normalised to one final below, overall ratios preserved) and **top speed not in top gear** (MP4-12C: 6th; Corvette/Mustang/Giulia: overdrive top). If the physics model only takes `finalDrive` + `gearRatios[]`, use the normalised column exactly as given.

| Car | Gear ratios 1→top | Final drive | Status / note |
|---|---|---|---|
|Abarth 500 EsseEsse (5 MT)|3.909, 2.238, 1.520, 1.156, 0.872|3.353|V [25]. Prior recon finalDrive 3.73 was wrong — replace|
|Mazda MX-5 NA 1.8 (5 MT)|3.136, 1.888, 1.330, 1.000, 0.814|4.10|V [14] (1.6 = 4.30; AC 130 hp = 1.8, so 4.10, not prior 4.30)|
|Toyota GT86 (6 MT, pre-2017)|3.626, 2.188, 1.541, 1.213, 1.000, 0.767|4.10|V [15] (2017+ manual = 4.30; auto ratios differ — do not use the 3.472… set, that is the automatic)|
|Lotus Elise SC / Exige S2 / 2-Eleven (C64 6 MT)|3.166, 2.050, 1.481, 1.166, 0.916, 0.815|4.529|V [26] (2-Eleven GT4 sequential excluded)|
|BMW 1M Coupé (6 MT)|4.110, 2.315, 1.542, 1.179, 1.000, 0.846|3.154|V [19]|
|Alfa Romeo Giulia Quadrifoglio (8 AT)|5.00, 3.20, 2.14, 1.72, 1.31, 1.00, 0.82, 0.64|3.09|V [18] ZF 8HP75; 1st overall 15.45 — launch gear, top speed in 7th/8th drag permitting|
|Ford Mustang GT 2015 (MT82 6 MT)|3.66, 2.43, 1.69, 1.31, 1.00, 0.65|3.55 build (3.31/3.55/3.73 factory options)|V ratios [16]; final = E choice (Performance Pack 3.73, base manual 3.31/3.55) — AC trim unknown, 3.55 matches prior recon|
|Chevrolet Corvette C7 Stingray (7 MT)|2.66, 1.78, 1.30, 1.00, 0.74, 0.50, 0.42|3.42|V [17] (Z51 closer set 2.97…0.48 also exists — AC trim unknown, base set used; 6th/7th are cruise overdrives, top speed in 5th)|
|Ferrari F40 (5 MT)|2.77, 1.71, 1.23, 0.96, 0.77|2.90|V [24] — long gearing is the character: 1st overall only 8.03, boost does the work|
|Audi R8 V10 Plus gen-1 facelift (7 DCT)|3.69, 2.15, 1.41, 1.02, 0.79, 0.62, 0.52|4.46|V [20] — AC car is the 550 PS gen-1; do **not** use gen-2/Huracán 3.133… set for it|
|Lamborghini Huracán Performante (7 DCT)|normalised: 3.89, 2.59, 1.96, 1.54, 1.22, 0.98, 0.84|3.94|V overall [21]: raw ratios 3.13/2.59/1.96/1.24/0.98/0.98/0.84 with dual finals 4.89 (1,4,5) / 3.94 (2,3,6,7); normalised column preserves overall 15.31/10.20/7.72/6.06/4.79/3.86/3.31|
|Ferrari 458 Italia (7 DCT)|3.08, 2.18, 1.63, 1.29, 1.03, 0.84, 0.69|5.14|V [9]. Prior recon finalDrive 4.44 was wrong — replace (top overall 3.55)|
|McLaren MP4-12C (7 DCT)|3.981, 2.613, 1.905, 1.479, 1.161, 0.906, 0.686|3.308|V [22] owner-manual data; max speed in **6th** (335 km/h), 7th is overdrive (312) — model must not force top speed at redline in 7th|
|Nissan GT-R NISMO (6 DCT)|4.056, 2.301, 1.595, 1.248, 1.001, 0.796|3.70 rear (2.937 front)|V [23]|
|Pagani Huayra / Huayra BC (7 AMT)|3.15, 2.05, 1.52, 1.20, 0.98, 0.85, 0.77|3.15|E — Xtrac ratios not published in sources found; derived so 1st tops ≈90 km/h and 7th overall 2.43 gives 370 km/h @6700 on 355/25R21. BC same set, top drag-limited ~355|
|Ferrari LaFerrari (7 DCT)|3.10, 2.25, 1.72, 1.38, 1.12, 0.94, 0.82|4.00|E — ratios not credibly published (one web set found was rejected: final drive copied from McLaren). Derived: 1st overall 12.4 (≈102 km/h @9250), 7th overall 3.28 (350+ km/h drag-limited)|

Shift character for build: DCT cars (458/Huracán/R8/MP4/GT-R/Giulia AT) ≈40–80 ms, no torque cut feel; Huayra single-clutch AMT ≈150 ms with visible cut (BC faster, ~75 ms claimed); Alfieri MC Shift AMT ≈100 ms; manuals 250–400 ms with clutch. These are calibration estimates, not sourced per-car.

## 3. Coverage / failures (honest)
- Gap cells filled: 17 rows, 0 remaining `—`. Verified (V/V-AC): 595 base, 33 Stradale, Giulietta LE, Elise S2, Alfieri gears, 458 S3 top, Huayra BC power/mass, Evora S, 2-Eleven. Estimate/conflict: all Step/Stage scalings, Alfieri performance, LaFerrari mass, BC top, Evora top.
- Gear table: 14/16 verified real-car; Huayra + LaFerrari ratios are derived estimates (not published in sources checked). Mustang final drive and Corvette Z51-vs-base set are trim choices, flagged.
- Corrections to prior recon: Abarth 500 final 3.73→3.353, MX-5 NA final 4.30→4.10 (1.8), 458 final 4.44→5.14, Huayra BC 789/1100→754/1000, Alfieri is 6-AMT V8 not 8-AT V6.
- Failures: no AC-UI mirror found for Huayra BC or Stage/Step variants other than Elise S2/458 S3/2-Eleven; several AI-generated spec sites returned plausible-but-wrong ratios (GT86 auto set as manual, Huracán/LaFerrari invented sets) — rejected, listed here so they are not re-imported.

## Sources
[1] https://en.wikipedia.org/wiki/LaFerrari
[2] https://xgamingserver.com/tools/assetto-corsa/car/ferrari_laferrari
[3] https://seriouswheels.com/2014-maserati-alfieri-concept.html
[4] https://fastestlaps.com/models/pagani-huayra-bc
[5] https://www.dreamcargarage.app/cars/pagani-huayra-bc
[6] http://xgamingserver.com/tools/assetto-corsa/car/lotus_elise_sc_s2
[7] https://fastestlaps.com/models/abarth-595-ss
[8] https://xgamingserver.com/tools/assetto-corsa/car/ferrari_458_s3
[9] https://en.wikipedia.org/wiki/Ferrari_458_Italia
[10] https://www.dreamcargarage.app/cars/lotus-evora-s
[11] https://xgamingserver.com/tools/assetto-corsa/car/lotus_2_eleven_gt4
[12] https://www.media.stellantis.com/em-en/alfa-romeo/press/the-quadrifoglio-verde-is-back-on-giulietta-and-mito
[13] https://progetto33.ch/en/portfolio-items/alfa-romeo-33-stradale/
[14] https://mx5-performanceclub.com/en/knowledge/specs-gearbox-diff-ratios/
[15] https://data.toyobaru.es/docs/Brochure_TMG_GT86_CS-V3.pdf
[16] https://geariron.com/transmission-gear-ratio-calculator/
[17] https://corvettestory.com/specs/2015-Corvette-specs-options.php
[18] https://docslib.org/download/1125210/2019-alfa-romeo-giulia-specifications
[19] https://www.supercars.net/blog/2010-bmw-1-series-m-coupe/
[20] https://www.thecarconnection.com/specifications/audi_r8_2014
[21] https://www.dragtimes.com/blog/lamborghini-huracan-lp610-4-gear-ratios-and-speeds-in-each-gear
[22] https://www.manualpdf.in/mclaren/12c/manual?p=257
[23] https://www.2009gtr.com/p/r35-gt-r-specifications.html
[24] https://www.maximum-cars.com/Cars/Car.php?carnumber=336
[25] https://www.supercars.net/blog/2008-fiat-abarth-500-essessse/
[26] https://wiki.seloc.tv/a/Toyota_Gearboxes
[27] https://en.wikipedia.org/wiki/Pagani_Huayra
Prior recon (read first, reused/corrected): `recon/cars/base-cars-road-deep.md`, `recon/cars/road-cars-specs.md`.

Fix order for build:
1. Patch `cars.js` data first: LaFerrari `massKg:1430` + dry/estimate flags, Alfieri 6-AMT/7500/~4.4/~300, Huayra BC 754/1000/1218/~2.9/~355, and every Step/Stage row from §1 with per-field `sourceFlags` — no `null` performance cells remain.
2. Replace single `finalDrive` guesses with §2 `gearRatios[] + finalDrive` for the 16 popular cars (fixes Abarth/MX-5/458 finals); implement dual-final normalisation only as data, not physics.
3. Physics: allow top speed below redline in top gear (MP4-12C 6th, Corvette 5th, Giulia overdrives) via drag, not a redline cap; traction-limit 0–100 for 458 S3/LaFerrari/BC instead of power-scaling.
4. Shift-time classes per gearbox type (DCT/AMT/manual above) — Huayra's single-clutch cut is a defining feel item.
5. Menu parity pass last: show `E`/`C` values with the same flag treatment as `*`/`⚠` in the base file; do not display estimates as AC-official figures.
