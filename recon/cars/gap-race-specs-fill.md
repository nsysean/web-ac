# Race/GT/formula spec-gap fill — base `—` cells + DLC `n/v` cells + gear ratios / downforce (WAVE3 R3)

> Reference only, `recon/` only; fictionalise names/badges/liveries in WEB-AC. Fills `base-cars-race-deep.md` (38 rows) and `dlc-packs-deep.md` (91 versions). **Labels, strict:** `[V]` verified real-car/manufacturer figure from a source below; `[AC]` figure reported for the AC car itself (not re-verified in-game, light-only); `[EST]` derived estimate for a tuning seed — **never display as factory/AC data**; `[REG]` regulation minimum, not a measured car. hp vs PS: PS×0.986=hp; sources mix them, noted where it matters. Dry vs kerb vs with-driver weights are **not** interchangeable — basis stated per row. Where AC UI shows `--` for 0–100, the fill is a physics seed only; garage UI should still show `—`.

## 1. DLC `n/v` cells filled (dlc-packs-deep.md)

| Pack / car | Was | Fill (hp / kg) | Basis + conflict note |
|---|---|---|---|
| DP2 Ford GT40 Mk I | n/v / n/v | **380 / ~910–1,065** [V] | Competition 289ci: 380 bhp @6,500, 447 Nm [1][2]; competition weight ~910 kg, road ~+50 kg [1], other listings 1,065 kg kerb [3], Gulf 302ci car 425 bhp/1,075 kg [4]. **Seed: 380 / 950 [EST midpoint]**; do not use 306 (road Mk III) or 425 (1968–69 4.9 L) unless that variant is intended. ZF 5-speed [2]. |
| DP3 Gallardo SL S1 | ≈570 / ≈1,340 | **570 / 1,340 carry-over [EST]** | No independent S1 figure found; treat as tune chip on base car (suspension/tyre), not a power variant. Explicitly not the free 1,200 hp Step 3 (prior recon). |
| Red Ferrari 488 GT3 | n/v (≈550/≈1,250) | **600 PS max / 1,260 dry [V]; BoP seed ≈550 / 1,250–1,260 [EST]** | Ferrari official: 600 CV @7,000, 700 Nm, 1,260 kg dry (GTE sister: 490 CV/1,260) [5]. Prior ≈550 was BoP trim, not wrong — keep both, labelled. |
| Tripl3 Ferrari FXX K | 1,050 / n/v | **1,050 PS (1,036 hp) / 1,165 dry** [V] | 860 PS V12 + 190 PS e-motor, >900 Nm; 1,495 kg with fluids in some listings — dry/wet spread is the trap [6]. DF 540 kg @200 km/h [V] [6] — anchor for §4. |
| Porsche I 911 Carrera S 991.2 | 420 / n/v | **420 / ~1,450–1,495 [EST range]** | 991.1 Carrera S kerb 1,495 kg [7]; 991.2 DIN figures run lower. Seed 1,470 [EST]; flag basis unknown. |
| Porsche I 911 Carrera RSR 3.0 | n/v / n/v | **330 / 900** [V] | 330 bhp @8,000, 900 kg [8]. |
| Porsche I 917/30 | 1,100–1,400 / n/v | **1,100 race (1,200 PS museum / ~1,500 quali) / ~850** [V] | Porsche Museum table: 1,200 PS, 850 kg, 375 km/h [9]; dry 849 kg in period reporting [10]; some listings 800 kg [11] — seed 850. |
| Porsche I 935/78 Moby Dick | 845 / n/v | **~845 PS / ~1,040** [V] | 844 PS / 1,040 kg kerb listing [12]. |
| Porsche II 718 RS 60 | 160 / n/v | **150–178 by engine / 570–581** [V] | 1,587 cc version 178 bhp option, tabled 150 bhp @7,800 / 581 kg [13]; seed 160/575 [EST] matches prior hp. |
| Porsche II Cayman GT4 981 | 385 / n/v | **385 / 1,340** [V] | Kerb 1,340 kg, 6-man only [14]. (GT4 Clubsport in Pack I already 385/1,300 — race car lighter, consistent.) |
| Porsche III 911 GT3 Cup '17 | 485 / n/v | **485 / 1,200** [V] | Porsche Newsroom: 357 kW (485 hp), ready-to-race 1,200 kg [15]. |
| Porsche III 911 GT3 R '16 | 500+ / n/v | **~500 / 1,220** [V] | 991.1 GT3 R listed 500 bhp / 1,220 kg [16]; BoP ballast on top in series trim. |
| Porsche III 908 LH | n/v / n/v | **350–370 PS / ~650** [V] | 3.0 flat-8: 350 PS @8,400, later 370; 908 kerb 650 kg [17]. LH = low-drag long tail, same powertrain. Seed 360/650. |
| Porsche III 917 K | n/v / n/v | **580–630 by year / 800–820** [V] | 4.5 L ~520–580, 4.9 L ~600, 5.0 L 630 bhp; kerb 820 kg, class min 800 [18][19]. Seed 600/820 [EST]. |
| Porsche III 911 Turbo S 991 | 580 / n/v | **580 / ~1,600–1,627** [V range] | 991 Turbo S kerb 1,627 kg (991.1 table) [7]; seed 1,610 [EST] for .2. |
| Ready Audi R8 LMS '16 | n/v / n/v | **585 PS (577 hp) max / 1,225** [V]; AC-reported 500/1,270 [AC] | Audi homologation: ~430 kW/585 hp restrictor-dependent, type-approval 1,225 kg [20][21]. AC listing differs (BoP trim) [22] — **use AC pair for clone parity, homologation pair for garage blurb, never mix.** |
| Ready Audi R18 e-tron '14 | n/v / n/v | **514 ICE + up to 469 e-boost (402 Le Mans) / 875** [V] | 383 kW diesel + 350 kW MGU push-to-pass; 2014 weight 875 kg [23]. Combined headline ~900+ is boost-state-dependent — model as ICE + deploy budget, not flat hp. |
| Ready Audi TT RS VLN | conflict / n/v | **390 / 1,220 [AC]** | AC-car listing: 390 bhp, 530 Nm, 1,220 kg, FWD, 260 km/h [22]. Resolves prior 380-vs-460 conflict toward neither: 460 was not the AC car. Still [AC]-grade, not in-game verified. |
| Ready Maserati MC12 GT1 | 620 / n/v | **580–620 restrictor-dep. / ~1,250–1,258** [V] | 2010-spec car: 580 bhp with 31.2 mm restrictors, 1,258 kg [24]; earlier/less restricted ≈620 (prior recon). Seed 600/1,255 [EST] or pick an era and label it. |
| Ready McLaren P1 GTR | 1,000 PS / n/v | **986 hp (1,000 PS) / ~1,395 dry–1,440 kerb** [V range] | Listings split 1,395 dry / 1,440 kerb, ~50 kg under road P1 [25][26]. Seed 1,420 [EST]. DF claims up to 2,400 kg @250 in secondary sources — treat as unverified, see §4. |
| Ready Toyota Celica ST185 | 222 / n/v | **222 / ~1,440–1,460 [EST]** | 222 hp is road GT-Four trim; no verified AC/road kerb figure sourced this pass (ST205 successor 1,380–1,390 [27] is a different car — do not borrow). Seed 1,450 [EST], lowest-confidence fill in this file. |
| Ready Toyota TS040 Hybrid | 1,000 / n/v | **~1,000 combined / ~870–875 [REG/EST]** | 2014 LMP1-H minimum-weight era; sister cars tabled 875 kg (R18 '14 [23], TS050 '16 [28]). No TS040-specific verified weight sourced — seed 875 [EST], label regulation-derived. |
| Ferrari70 250 GTO | n/v / n/v | **300 PS (296 hp) / 880 dry** [V] | Ferrari official: 221 kW, 880 kg dry, 280 km/h [29]; kerb listings 880–950 [30]. |
| Ferrari70 330 P4 | 444 / n/v | **450 / 792 dry** [V] | 450 hp @8,000, 792 kg [31]; some listings 860 kg (basis differs) [32]. Prior 444 ≈ PS/hp conversion artefact — use 450. |
| Ferrari70 312/67 | n/v / n/v | **~330–390 / ~530–600 [EST range]** | 1966 36-valve ~330 PS, evolving upward; weight ~530–600 across aero specs [33][34]. Seed 370/560 [EST]; widest uncertainty of the Ferrari fills — do not quote exact. |
| Ferrari70 GTO '84 (288) | n/v / n/v | **400 PS (395 hp) / 1,160 dry** [V] | 496 Nm, kerb/dry 1,160 kg [35]. |
| Ferrari70 F2004 | 865 / n/v | **865 race (900–940 quali) / 605** [V] | 605 kg incl. driver/fluids basis [36] — note basis vs dry weights elsewhere. |
| Ferrari70 812 Superfast | 789 / n/v | **800 PS (789 hp) / 1,525 dry (1,744 fluids)** [V] | [37]. Garage must pick one basis; dry flatters it vs kerb-weighted rivals. |
| Ferrari70 SF70H | n/v / n/v | **950–1,000 / 728** [V] | 728 kg incl. driver (FIA min, tank empty per Ferrari tech sheet) [38][39]; power is estimate-grade even in sources. |

**Still genuinely open after this pass:** Celica ST185 exact kg, 312/67 exact hp/kg, TS040 exact kg, Gallardo S1 delta, Carrera S/Turbo S .2 exact kerb. All seeded [EST] above — that is the honest ceiling light-only; in-game UI/physics files would be needed for AC-exact values, and AC values demonstrably differ from homologation (R8 LMS '16, TT RS VLN).

## 2. Base-game `—` cells filled (base-cars-race-deep.md, rows #1–38)

Only gaps are listed; everything else stands as in that file.

| Row(s) | Gap | Fill |
|---|---|---|
| #4–5 M3 E30 Gr.A/DTM, #12–19 Evora GTC/GX + GTR grid, #22–23 Evora GTE, #27–32 formula/classic, #34 787B, #38 2-Eleven GT4 | 0–100 `—` (AC UI `--`) | Physics seeds [EST], warm slicks, launch-limited not power-limited for race cars: Gr.A ~4.5, DTM ~4.2, Evora GTC/GX/GTE ~3.6–3.9, GT3 trio ~3.2–3.5, GT2 pair ~3.1–3.4, P4/5C ~3.4, FA01 ~3.8 (low power, high grip), Exos T125 ~2.8, T125 S1 ~2.5, Lotus 49 ~4.0 (narrow tyres), 98T ~2.9 off-boost-lag permitting [EST, very launch-sensitive], 312T ~3.6, 787B ~3.2, 2-Eleven GT4 ~3.7. **Garage: keep `—`; use only to sanity-check launch physics.** |
| #8 M3 E92 Drift, #11 Z4 Drift | 0–100/top `—` | Same powertrain as road cars: E92 ~4.8 s / ~250 km/h gearing [EST carry-over]; Z4 Drift 390 hp/1,525 kg ~4.4 s / ~260 [EST]. Drift gearing usually shortened — top speed is a setup choice, §3 drift archetype. |
| #18 P4/5 Competizione | redline `—` | Donor F430 GT2 4.0 V8: 440–450 bhp @7,000, 460 Nm @5,200 [40][41]; road F430 peaks @8,500 [42]. **Seed redline ~8,000 [EST]** (restrictor GT2 tune, peak well below road). Note AC hp/Nm 450/500 vs real 440/460 — AC pair is hotter; keep AC pair for parity. |
| #29 Exos T125 Stage 1 | Nm `—` | 750 hp F1-V8-style tune: torque ≈ P/ω ⇒ ~290–320 Nm at peak-power rpm [EST derived]. Seed 300 Nm. Do not scale T125's 450 Nm by power — that was the low-rev customer tune. |
| #33 quattro S1 E2 | hp/Nm/kg/gears all `~` | **473 hp official (480 PS), >500 actual @8,000; 1,090 kg; 6-speed manual; 0–100 3.1 s** [V] [43][44]. Torque listings split 549–590 Nm [45][46] — seed 550 [EST]. Final 1986 factory cars quoted up to 600 PS [43] — that is a later spec, not the AC default seed. |
| #31 98T | gears 5/6 dispute | Keep dispute flagged; seed 6 [EST] per AC listing in prior recon, ratios §3 classic-GP set shortened for boost. |
| #3/#6–11 etc. | gear counts `~` | Confirmed pattern only: E30 road 5-man, E92 6-man/7-DCT, Z4 7-DCT — ratios for E30/E92 anchors in §3 [V]. |

## 3. Gear ratios — verified anchors + archetype overall ratios [EST]

**Verified anchors [V]** (real cars, use to calibrate feel):
- BMW M3 E30 Euro close-ratio 5-man: **3.72 / 2.40 / 1.77 / 1.26 / 1.00, final 3.15–3.25** (US overdrive box 3.83/2.20/1.40/1.00/0.81, final 4.10) [47][48]. Dogleg first — a UX/shift-animation detail worth cloning.
- BMW M3 E92 6-man: **4.06 / 2.40 / 1.58 / 1.19 / 1.00 / 0.87, final 3.85** [47].
- Porsche 996 GT3 Cup 6-seq (homologation): **3.15 / 2.00 / 1.56 / 1.24 / 1.03 / 0.86, final 3.44** (alt 5.00) [49] — note how much taller 1st is than a road car; race 1st is a hairpin gear, not a launch gear.
- Ford GT40 Mk I: ZF 5-speed, period final drive example 4.22 with "C" ratios [50] — final-drive choice was track-dependent, which is the design lesson.

**Archetype sets [EST — derived, labelled]:** overall ratio (gear × final) per gear, computed from redline + speed-at-redline per gear + assumed rear-tyre circumference, so top gear exactly reaches the class top speed from the recon tables. Split into gear/final however the data model wants (e.g. final 3.5–4.0, gears = overall/final); the *overall* column is the physics-relevant one. Speeds are km/h at redline.

| Archetype (rows) | Redline | Speeds @redline | Overall ratios 1→top [EST] |
|---|---:|---|---|
| GT3 6-seq (#14,15,19 + DLC GT3) | 8,000 | 95/140/180/215/250/285 | 10.61 / 7.20 / 5.60 / 4.69 / 4.03 / 3.54 |
| GT2/GTE 6-seq (#16,17,18) | 8,500 | 100/150/190/230/265/295 | 10.71 / 7.14 / 5.64 / 4.66 / 4.04 / 3.63 |
| One-make Cup 6-seq (GT3 Cup, Super Trofeo, TT Cup*) | 8,500 | 90/135/175/210/245/275 | 11.62 / 7.74 / 5.97 / 4.98 / 4.27 / 3.80 |
| DTM/Gr.A touring 6 (#5, 155 Ti, 190E Evo) | 9,200 | 85/125/160/195/235/270 | 12.99 / 8.83 / 6.90 / 5.66 / 4.70 / 4.09 |
| Junior formula 6-seq (#27 FA01) | 6,500 | 70/105/140/170/200/230 | 10.86 / 7.24 / 5.43 / 4.47 / 3.80 / 3.31 |
| F1-style track 6-seq (#28–29 Exos) | 10,500 | 110/160/205/245/285/320 | 11.74 / 8.07 / 6.30 / 5.27 / 4.53 / 4.04 |
| Modern F1 hybrid 8-seq (SF15-T, SF70H, F138*) | 13,500† | 105/145/185/225/265/300/325/340 | 16.20 / 11.73 / 9.19 / 7.56 / 6.42 / 5.67 / 5.23 / 5.00 |
| Classic GP 5-man (#30–32, Lotus 25/72D, 312/67) | 10,000 | 110/160/210/255/300 | 11.73 / 8.06 / 6.14 / 5.06 / 4.30 |
| Group C 5-man (#34, C9, 962C) | 9,000 | 115/175/235/290/345 | 10.10 / 6.63 / 4.94 / 4.00 / 3.37 |
| LMP1 hybrid 7-seq [EST count] (919, R18, TS040) | 7,500 | 95/145/190/235/275/310/330 | 9.95 / 6.52 / 4.97 / 4.02 / 3.44 / 3.05 / 2.86 |
| Trackday light 6-man (#20,21,24–26,38) | 8,000 | 65/100/135/170/210/250 | 14.40 / 9.36 / 6.93 / 5.51 / 4.46 / 3.74 |
| Drift 6-man short (#3,8,11, AE86/Supra Drift) | 8,000 | 60/95/130/165/205/240 | 16.00 / 10.11 / 7.38 / 5.82 / 4.68 / 4.00 |
| Group B rally 6 short (#33, Celica) | 8,000 | 55/85/115/150/190/230 | 17.02 / 11.01 / 8.14 / 6.24 / 4.93 / 4.07 |

\* TT Cup/F138 gearbox counts differ in reality (F138 7-seq V8 era); archetype is a seed, override per car if cloned closely. † Shift point, not 15,000 limit — hybrid F1 short-shifts for fuel flow; gearing to the limiter would make top gears unusable. **Design rules:** race 1st ≈ 85–115 km/h (never road-car 60); steps tighten toward top gear (Δrpm on upshift ~25–35% low gears, ~12–18% top); final-drive slider ±15% as the setup knob (GT40 period practice [50]), which moves top speed ±15% and is the cheapest meaningful setup choice to ship.

## 4. Downforce estimates by class [EST unless marked V]

Method: DF ∝ v², quoted kg @200 km/h (multiply ×0.56 @150, ×1.56 @250, ×2.25 @300). Anchors [V]: Exige 240R 113 kg @249 ⇒ ~73 @200 (prior recon); FXX K 540 @200 [6]; Zonda R 1,500 kg high-DF setup (speed basis unstated in prior recon — treat as @~300 ⇒ ~670 @200 [EST conversion], low-drag setup trades it for 350+ km/h). P1 GTR "2,400 kg @250" secondary claim ⇒ 1,536 @200, implausibly above FXX K/Zonda class — **rejected as seed**, capped in table below. Front share = % of DF on front axle; drag CdA seed ranges alongside (DF without drag is free grip — always pair them).

| Class | DF kg @200 [EST] | Front share | CdA m² [EST] | Notes |
|---|---:|---:|---:|---|
| Road GT / drift / classic touring (#1–11) | 0–60 (slight lift possible) | — | 0.62–0.75 | Wing cosmetic on drift; grip is tyre/diff, not aero |
| Historic GT/proto (250 GTO, GT40, 330 P4, 917K) | 0–150, lift-prone | unstable | 0.55–0.70 | 917 early lift was the story [19]; model mild front lift >250 for character |
| Classic GP no-wing (#30, Lotus 25, 250F, 312/67) | ~0 | — | 0.85–1.05 | Exposed wheels/tyres = drag without DF |
| Classic GP winged (#31 98T, #32 312T, 72D) | 350–600 | 30–40% | 1.05–1.30 | 98T ground-effect descendant at top of band |
| Trackday light (#20,21,24–26, Praga, 3-Eleven) | 80–250 | 35–45% | 0.70–0.95 | Exige anchor ~73 @200 sits at floor; X-Bow draggy open body |
| Cup / GT4 (#38, GT3 Cup, TT Cup, MC GT4) | 300–450 | 38–45% | 0.85–1.00 | Mostly rear wing; less floor than GT3 |
| GT3 (#14,15,19 + DLC GT3 grid) | 550–700 | 38–45% | 0.95–1.10 | Consistent with gt-race-cars-specs 550–650 @200; wing angle trades DF↔top speed |
| GT2/GTE (#16–18, C7.R, RSR) | 600–750 | 40–46% | 0.90–1.05 | Factory aero freedom > GT3; restrictor caps power, not DF |
| GT1 historic (F1 GTR, MC12, 911 GT1) | 500–700 | 38–45% | 0.85–1.00 | 1990s rules, big wings, crude floors |
| Group C (#34, C9, 962C) | 800–1,100 high-DF / 450–600 low-drag | 40–48% | 0.75–0.95 / 0.60–0.72 | Two aero configs per car is the authentic setup choice (962C LT/ST is literally this) |
| LMP1 hybrid (919, R18, TS040) | 900–1,200 | 42–48% | 0.80–0.95 | Reg-capped aero; AWD e-boost masks drag on exit |
| Junior formula (#27) | 350–500 | 40–45% | 0.95–1.10 | DF ≈ car weight (455 kg) near top speed — momentum car |
| F1-style / modern F1 (#28–29, SF15-T/SF70H/F2004) | 1,000–1,400 | 42–46% | 1.10–1.40 (DRS −~15% drag [EST]) | DF > car weight by ~180 km/h; F2004 V10 era top of band, hybrid era reg-trimmed |
| Track hyper (FXX K [V 540], P1 GTR, 599XX, Zonda R) | 540–700 | 38–45% | 0.75–0.95 | FXX K 540 [V] is the calibration point; anything seeded above 700 needs a source |
| Group B rally (#33) | 250–400 | 40–50% | 0.85–1.00 | DF for stability on loose surface at 150–200, not cornering load per se |

**Sanity rule for build:** lateral grip multiplier from DF must use total normal load (mass + DF(v)) with tyre load-sensitivity (grip ∝ load^~0.85 [EST exponent]), else F1/Group C cars corner at cartoon g and GT3s out-corner prototypes. Cap effective DF benefit at low speed automatically via v² — no extra fudge needed if the formula is honest.

## Sources
[1] https://supercarnostalgia.com/blog/ford-gt40-mk1-65 [2] https://www.christies.com/en/lot/lot-3959983 [3] https://monotuerca.com/vehicle-submodels/1965-ford-gt40-coupe/ [4] https://www.supercars.net/blog/1968-ford-gt40-mark-gulf-oil/ [5] https://www.ferrari.com/en-US/auto/488-gt [6] https://automobile.fandom.com/wiki/Ferrari_FXX-K [7] https://en.wikipedia.org/wiki/Porsche_911_(991) [8] https://www.stuttcars.com/porsche-911-carrera-rsr-3-0-1974-1975-specifications-performance/ [9] https://skiddmark.com/porsche-917/ [10] https://www.pistonheads.com/gassing/topic.asp?h=0&f=23&t=1362645 [11] https://sportscardigest.com/porsche-917-30-can-am-spyder-car-profile/2/ [12] https://FastestLaps.com/comparisons/ukiuk34tc171 [13] https://www.supercars.net/blog/1960-porsche-718-rs60-spyder/ [14] https://en.wikipedia.org/wiki/Porsche_Boxster_and_Cayman_(981) [15] http://newsroom.porsche.com/en/products/porsche-911-gt3-cup-2016-new-edition-racing-car-motorsports-13026.html [16] https://www.stuttcars.com/porsche-911-gt3-r-991-1-2016-2018-specifications-performance/ [17] https://en.wikipedia.org/wiki/Porsche_908 [18] https://en.m.wikipedia.org/wiki/Porsche_917#1970 [19] https://theautoatlas.com/en/sports-cars/supercars/porsche-917/ [20] https://www.supercars.net/blog/2016-audi-r8-lms/ [21] https://www.adac-motorsport.de/en/adac-gt-masters/news/2015/audi-reveals-new-r8-lms-for-2016-the-second-generation-of-the-successful-gt3-sports-car-is-on-its-way [22] https://www.assettoworld.com/car/audi-tt-rs-vln2 (+ R8 LMS '16 AC listing via search) [23] https://en.wikipedia.org/wiki/Audi_R18 [24] https://www.onlymanuals.com/maserati/mc12/maserati_mc12_gt1_brochure_2004_2004 [25] https://www.yourcar360.com/mclaren-p1-gtr-specs-360-interactive [26] https://vehicpulse.com/exterior-accessories/mclaren-p1-gtr-when-a-903bhp-mclaren-isnt-hot-enough [27] https://fitment.tokyo/en/cars/toyota/zzt230/st205 [28] https://en.wikipedia.org/wiki/Toyota_TS050_Hybrid [29] https://www.ferrari.com/en-EN/auto/250-gto [30] https://en.wikipedia.org/wiki/Ferrari_250_GTO [31] https://www.tuttelerosse.com/model/330p4/ [32] https://www.motor-car.net/ferrari/item/15345-ferrari-330-p3-4 [33] http://modelcardatabase.com/model/ferrari-312-f1-gp-replicas-gp30b-197167 [34] https://www.tuttelerosse.com/model/312/ [35] https://en.wikipedia.org/wiki/Ferrari_288_GTO [36] https://en.wikipedia.org/wiki/Ferrari_F2004 [37] https://en.wikipedia.org/wiki/Ferrari_812 [38] https://en.wikipedia.org/wiki/Ferrari_SF70H [39] https://pgf1.co.uk/2017/02/new-ferrari-sf70h-tech-info-press-release/ [40] https://en.wikipedia.org/wiki/Ferrari_P4/5_by_Pininfarina [41] https://www.forza-mag.com/issues/111/articles/iconoclast [42] https://en.wikipedia.org/wiki/Ferrari_F430 [43] https://motor-car.net/audi-related/item/10804-quattro-s1-e2-1984-86 [44] https://www.motorgrail.com/profiles/audi-sport-quattro/ [45] https://monju.me/cars/1985-audi-ag-quattro-sport-quattro-s1-e2/ [46] http://www.supercars.net/blog/1985-audi-sport-quattro-s1/ [47] https://www.gtplanet.net/forum/threads/the-gearing-guide.282712/ [48] https://www.slideshare.net/slideshow/25ym3tecspeengpdf-10625432/10625432 [49] https://tech-racingcars.wikidot.com/porsche-996-gt3-cup [50] https://www.mecum.com/lots/1121979/f_auto/
Full machine-readable list: `sources-gap-race-specs-fill.json` (same folder).

Fix order for build:
1. **Data model first:** add `specBasis` (`ac|homologation|dry|kerb|withDriver|estimate`) + `confidence` per hp/kg cell — §1 shows AC, homologation, dry and kerb figures for the same car differ by up to 85 hp / 330 kg; without basis tags the garage will silently mix them.
2. **Apply §1 fills** to the 91 DLC entries and §2 fills to base rows #8/#11/#18/#29/#33; keep race-car 0–100 as `null` in UI (seeds are physics-only).
3. **Gearing:** implement overall-ratio arrays (§3) per archetype + final-drive setup slider ±15%; verify top-gear speed-at-redline matches each car's recon top speed before tuning power/drag.
4. **Aero:** implement DF(v)=DF@200×(v/200)² with front share + paired CdA (§4), tyre load-sensitivity exponent ~0.85; calibrate against the three [V] anchors (Exige ~73, FXX K 540, Zonda R setup trade) before class bands.
5. **BoP layer:** GT3/GTE/LMP1 use restrictor/ballast scalars on top of homologation seeds (488 GT3 600→~550, R8 LMS 585→500 AC trim) — never edit the base spec to BoP values.
6. **Remaining [EST] cells** (Celica kg, 312/67, TS040 kg, Gallardo S1, 991.2 kerb) stay flagged in data until in-game UI/physics verification; do not let them harden into displayed facts.
