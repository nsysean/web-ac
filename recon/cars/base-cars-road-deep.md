# Base-game AC road cars — exhaustive spec table, part 1 (Production + Supercar)

Reference only, `recon/` only. Scope = Kunos/Steam **Production (31 versions) + Supercar (20 versions) = 51** of the 85 base-game versions [1][2]. This is the complete road/production/supercar set under Steam's own class headings. Excluded to part 2 (accounted, not dropped): GT 13 (M3 E30/E92, Z4 E89 road+drift variants, Evora GTC/GX), GTR 6, Trackday 7 (X-Bow R, 2-Eleven, Evora GTE×2, Exige 240R×2, Exige V6 Cup), open-wheel/classic/rally/endurance 8 — 31+20+13+6+7+8 = 85 [1].

Conventions: hp/Nm/kg/drive/top/0–100 = **AC UI metadata** where retrieved [2][3][4][5]; `*` = real-car figure where AC UI blank/not retrieved; `†` gears/redline = real car (AC data files not in sources); `—` = not found, **not** zero/estimated; `⚠` AC UI optimistic vs manufacturer. AC mass is dry-ish, often under real kerb — never mix. Variants (Step/Stage) are separate rows because AC counts them as versions [1].

![MX-5 NA](../images/cars/base-road-deep-mx5-na.jpg)
![Road cockpit](../images/cars/base-road-deep-road-cockpit.jpg)

## Production (31)

| # | Car | Class | hp | Nm | kg | Drive | Gears† | 0–100 s | Top km/h | Redline† rpm |
|---:|---|---|---:|---:|---:|---|---|---:|---:|---:|
|1|Abarth 595 EsseEsse|Production/classic|32|44|470|RWD|4 MT|—|~120*|~6000|
|2|Abarth 595 EsseEsse Step 1|Production/classic|32|44|470|RWD|4 MT|—|—|~6000|
|3|Abarth 595 EsseEsse Step 2|Production/classic|65|80|470|RWD|4 MT|—|—|~6500|
|4|Abarth 500 EsseEsse|Production/hatch|160|230|1025|FWD|5 MT|7.4|211|~6500|
|5|Abarth 500 EsseEsse Step 1|Production/hatch|175|245|1025|FWD|5 MT|—|—|~6500|
|6|Alfa Romeo 33 Stradale|Production/classic|230|206|700|RWD|6 MT|— (<6*)|260|10000|
|7|Alfa Romeo Giulia Quadrifoglio|Production/saloon|510|600|1595|RWD|8 AT|3.9|307|~7000|
|8|Alfa Romeo Giulietta QV|Production/hatch|235|349|1390|FWD|6 MT|6.8*|242*|~6500|
|9|Alfa Romeo Giulietta QV Launch Edition|Production/hatch|240|349|1390|FWD|6|—|—|~6500|
|10|Alfa Romeo MiTo QV|Production/hatch|168|250|1140|FWD|6 MT|7.5*|219*|~6500|
|11|Audi Sport quattro|Production/classic AWD|306|350|1298|AWD|5 MT|4.9*|250*|~7000|
|12|Audi Sport quattro Step 1|Production/classic AWD|373|425|1298|AWD|5 MT|—|—|~7000|
|13|Audi S1|Production/hatch AWD|231|370|1340|AWD|6 MT|5.8*|250*|~6800|
|14|BMW 1M Coupé|Production/coupé|340|500|1495|RWD|6 MT|4.9*|250*|7000|
|15|BMW 1M Coupé Stage 3|Production/coupé|400|580|1495|RWD|6 MT|—|—|7000|
|16|Lamborghini Miura SV|Production/classic|385|400|1245|RWD|5 MT|~6.7*|~290*|~7850|
|17|Lotus Elise SC|Production/roadster|217|242|929|RWD|6 MT|4.6*|233*|8500|
|18|Lotus Elise SC Step 1|Production/roadster|217|242|929|RWD|6 MT|—|—|8500|
|19|Lotus Elise SC Step 2|Production/roadster|217|242|929|RWD|6 MT|—|—|8500|
|20|Maserati Alfieri (concept)|Production/coupé|460|520|1496|RWD|—|—|—|—|
|21|Maserati Quattroporte GTS|Production/saloon|530|710|1900|RWD|8 AT|4.7|310|~7000|
|22|Maserati Levante S|Production/SUV|424|580|2108|AWD|8 AT|5.0|264*|~6500|
|23|Mazda MX-5 NA|Production/roadster|130|152|1040|RWD|5 MT|8.8|197|7200|
|24|Porsche Panamera G2 (Turbo)|Production/saloon|550|770|2070|AWD|8 PDK|3.6|306|~6800|
|25|Porsche Cayenne Turbo S|Production/SUV|570|800|2235|AWD|8 AT|4.1|284|~6600|
|26|Porsche Macan Turbo|Production/SUV|400|550|1925|AWD|7 PDK|4.8|266|~6800|
|27|Shelby Cobra 427 S/C|Production/classic|490–500|626|1110|RWD|4 MT|~4.5*|~265*|~6500|
|28|RUF CTR Yellowbird|Production/classic|469|553|1147|RWD|5 MT|~3.7*|342*|~7000|
|29|Toyota GT86|Production/coupé|200|205|1250|RWD|6 MT|7.6|233|7450|
|30|Ford Mustang GT 2015|Production/muscle|435|542|1680|RWD|6 MT|4.8*|250*|7000|
|31|Chevrolet Corvette C7 Stingray|Production/coupé|455|625|1496|RWD|7 MT|4.2*|290*|6600|

Row sources: 1–5,8–12,14–19,27–28 [2]; 6–7,20–22,24–26 [3][4][5]; 13,29–31 [6]; 4,14,23,29–31 also prior recon `road-cars-specs.md`. Notes: Step 1 595/Elise = chassis-only, same power [2]; Macan drive listed RWD in [2] — corrected to AWD (real car + [5] class), recorded as source error; Cobra hp is a range in [2], kept as range.

![Ferrari 458](../images/cars/base-road-deep-ferrari-458.jpg)
![Huracán Performante](../images/cars/base-road-deep-huracan-performante.jpg)

## Supercar (20)

| # | Car | Class | hp | Nm | kg | Drive | Gears† | 0–100 s | Top km/h | Redline† rpm |
|---:|---|---|---:|---:|---:|---|---|---:|---:|---:|
|32|Audi R8 V10 Plus|Supercar|550|540|1620|AWD|7 DCT|3.5|317|8700|
|33|Ferrari LaFerrari|Supercar/hybrid|963|>900|—|RWD|7 DCT|<3.0*|350+*|9250|
|34|Ferrari 458 Italia|Supercar|570|540|1573|RWD|7 DCT|3.3|325+|9000|
|35|Ferrari 458 Italia Stage 3|Supercar/track tune|570|540|1140|RWD|7 DCT|—|—|9000|
|36|Ferrari F40|Supercar/classic|478|577|1175|RWD|5 MT|4.1*|324*|~7800|
|37|Ferrari F40 Stage 3|Supercar/track tune|610+|715|1175|RWD|5 MT|—|—|~7800|
|38|Ferrari 599XX Evo|Supercar/track-only|750|700|1310|RWD|6 seq|~2.9*|~315*|~9000|
|39|Lamborghini Huracán Performante|Supercar|640|600|1382|AWD|7 DCT|2.9|325|8500|
|40|Lamborghini Sesto Elemento|Supercar/track|570|540|999|AWD|6 AMT|2.5|350|~8500|
|41|McLaren MP4-12C|Supercar|616|600|1434|RWD|7 DCT|3.2|330|8500|
|42|Mercedes-Benz SLS AMG|Supercar/GT|571|650|1620|RWD|7 DCT|3.8*|317*|~7200|
|43|Nissan GT-R NISMO|Supercar/AWD coupé|592|652|1750|AWD|6 DCT|2.1⚠|313|7100|
|44|Pagani Zonda R|Supercar/track-only|750|710|1070|RWD|6 seq|~2.7*|~350*|~8000|
|45|Pagani Huayra|Supercar|730|1000|1360|RWD|7 AMT|2.7⚠|370+|6700|
|46|Pagani Huayra BC|Supercar|789*|1100*|1218*|RWD|7 AMT|—|—|~6700|
|47|Lotus Evora S|Supercar/coupé|345|400|1385|RWD|6 MT|—|~286*|7200|
|48|Lotus Evora S Stage 2|Supercar/coupé|400|420|1385|RWD|6 MT|4.6|277|7200|
|49|Lotus Exige S Roadster|Supercar/roadster|345|400|1166|RWD|6 MT|~4.0*|233*|7200|
|50|Lotus Exige Scura|Supercar/coupé|257|243|925|RWD|6 MT|~4.1*|245*|8500|
|51|Lotus 2-Eleven GT4|Supercar/GT4 (Steam class)|270|252|670|RWD|6 MT|—|—|~8500|

Row sources: 32–45,47–51 [2][6] + prior recon; 40,43 [4]; 46 real-car [7] (AC UI row not retrieved — all `*`); 48 [8]. Conflicts recorded, not silently resolved: R8 Plus 610 hp/560 Nm/1555 kg in assetto-db search snippet vs 550/540/1620 in [2][6]/prior recon — table uses the latter (two sources + prior); GT-R mass 1370 kg in [6] vs 1750 kg in [2]/[4]/prior — 1370 treated as source error; Sesto top 350 AC UI vs >300 real claim [4]; GT-R/Huayra 0–100 ⚠ per prior recon (manufacturer ≈2.7/3.3 s).

![Lotus Exige](../images/cars/base-road-deep-lotus-exige.jpg)
![Lotus 2-Eleven](../images/cars/base-road-deep-lotus-2eleven.jpg)

## Coverage / missing / failures (honest)
- **51/51 rows present**; hp/Nm/kg/drive filled for 50/51 (LaFerrari kg = `—` in AC UI [2]; Huayra BC filled only as real-car `*`).
- Missing (`—`) concentrated in: Step/Stage variant top/0–100 (AC UI often blank), Alfieri gears/top/0–100/redline (concept car), 595 family 0–100, 2-Eleven GT4 top/0–100, Huayra BC AC-UI top/0–100. Do not interpolate these in physics; derive from power/mass/grip instead.
- Failures: parallel `browser.search` batch returned HTTP 429 (4 queries) — recorded, worked around with exact-URL `browser.open` + sequential single searches; no retry of the failed batch. GTPlanet direct fetch failure is in prior roster recon, not re-attempted.
- Images: 6, all `base-road-deep-*`, ≤1280w, JPEG q80, <300 KB, re-encoded from existing recon images (MX-5/458/Huracán/Exige/2-Eleven/road cockpit) — reference silhouettes only, fictionalise badges/shapes in WEB-AC.

## Replicate in WEB-AC:
`cars.js`-ready: one object per row, `{id,name,class:'production'|'supercar',powerHp,torqueNm,massKg,drivetrain,gears,gearType,accel0_100,topSpeedKmh,redlineRpm,sourceFlags}` — transcribe table verbatim, `null` for every `—`, keep `*`/`⚠` as `sourceFlags:['real-car']`/`['ac-ui-optimistic']` (use manufacturer 0–100 ≈2.7 GT-R / 3.3 Huayra for physics, AC figure for menu parity only). Group variants under parent model with variant chips (595×3, 500×2, Sport quattro×2, 1M×2, Elise SC×3, 458×2, F40×2, Evora S×2) mirroring AC version logic without 51 flat tiles. Calibration fields (`finalDrive,tyreGrip,downforce,brakePower`) are estimates per prior `road-cars-specs.md` tiers — μ≈0.92–0.98 classic/hatch, 1.02–1.10 sports/SUV, 1.12–1.18 supercar, 1.25 hybrid hypercar; SUVs (Levante/Cayenne/Macan, 1925–2235 kg) must brake/roll like SUVs despite 400–570 hp, and 32 hp 595 / 65 hp Step 2 need a momentum class, not scaled-down supercar physics. Fictionalise all names/badges/silhouettes; class identity via stance/aero/livery only.

## Sources
[1] https://solox.gg/assetto-corsa-cars-list/
[2] https://bloxodes.com/wiki/assetto-corsa/cars
[3] https://xgamingserver.com/tools/assetto-corsa/car/ks_alfa_33_stradale · https://xgamingserver.com/tools/assetto-corsa/car/ks_alfa_giulia_qv · http://xgamingserver.com/tools/assetto-corsa/car/ks_maserati_alfieri · https://xgamingserver.com/tools/assetto-corsa/car/ks_maserati_levante · http://xgamingserver.com/tools/assetto-corsa/car/ks_maserati_quattroporte
[4] https://xgamingserver.com/tools/assetto-corsa/car/ks_lamborghini_sesto_elemento · http://xgamingserver.com/tools/assetto-corsa/car/ks_nissan_gtr
[5] http://xgamingserver.com/tools/assetto-corsa/car/ks_porsche_panamera · https://xgamingserver.com/tools/assetto-corsa/car/ks_porsche_cayenne · http://xgamingserver.com/tools/assetto-corsa/car/ks_porsche_macan
[6] https://bloxodes.com/wiki/assetto-corsa/cars/page/2
[7] https://fastestlaps.com/models/pagani-huayra-bc
[8] http://xgamingserver.com/tools/assetto-corsa/car/lotus_evora_s_s2
Prior recon (read first, reused): `recon/cars/road-cars-specs.md`, `recon/cars/roster-classes-dlc.md`.
