# WAVE3 R3 — Cars gap: roster & per-car data completeness (WEB-AC)

> Light recon only. Audited `src/data/cars.js` (420 lines, read 30 Dec 2026)
> against `recon/cars/roster-classes-dlc.md`, `base-cars-road-deep.md`,
> `base-cars-race-deep.md`, `dlc-packs-deep.md`, `road-cars-specs.md`,
> `gt-race-cars-specs.md`, `formula-classic-drift-specs.md`.
> New web checks only where recon had a hole/conflict (see
> `sources-gap-roster-completeness.json`). No build files touched.

## 0. Headline

- **Shipped: 12 cars, 5 classes** — road ×6, gt3 ×3, formula ×1, classic ×1,
  drift ×1. AC reference: **176 versions (85 base + 91 DLC, 11 packs)**.
  Shipped = 6.8% of versions; 10/85 base (11.8%) + 2/91 DLC (2.2%).
- **Schema completeness is perfect, spec completeness is not.** All 12 cars
  carry all **26/26 fields** (`id,name,brand,class,year,powerHp,torqueNm,
  massKg,drivetrain,gears,finalDrive,redlineRpm,idleRpm,topSpeedKmh,
  accel0_100,tyreGrip,downforce,brakePower,colors,desc,lengthM,widthM,
  wheelbaseM,wheelRadius,engine,steerLockDeg`) — no nulls, no ragged rows.
  The gaps are (a) fields recon says must exist but don't, (b) invented
  values filling AC-blank cells, (c) 3 mis-classed cars, (d) a handful of
  exact-value errors, (e) whole AC archetypes absent.
- **Gearing is internally exact:** recomputed
  `redline/60·2π·wheelRadius/(topGear·finalDrive)·3.6` matches shipped
  `topSpeedKmh` within 0.5 km/h on all 12. So every top-speed correction
  below *must* also rescale `finalDrive` (exact factors given) or the car
  silently keeps the old top speed.
- Core AC-UI triple **hp/Nm/kg is correct on 11/12** (only Abarth torque
  off, 300 vs AC 302 Nm). The data team got the hard part right; the
  failures are provenance, class taxonomy, and roster shape.

## 1. Shipped roster → AC archetype map

| # | Shipped id | WEB-AC class | AC source (pack / Steam class) | AC archetype | kg/hp |
|---|---|---|---|---|---:|
|1|`abarth-500-assetto-corse`|road ⚠|Dream Pack 3 / Race, one-make cup|FWD cup hatch (only FWD shipped)|4.77|
|2|`bmw-m3-e92`|road ⚠|Base / GT road-GT|NA V8 GT coupé, DCT|3.88|
|3|`ferrari-458-italia`|road ⚠|Base / Supercar|Mid V8 supercar|2.76|
|4|`nissan-gt-r-nismo`|road ⚠|Base / Supercar|AWD turbo supercar (only AWD)|2.96|
|5|`bmw-z4-gt3`|gt3|Base / GTR-GT3|Front V8 GT3|2.39|
|6|`mclaren-mp4-12c-gt3`|gt3|Base / GTR-GT3|Mid turbo V8 GT3|2.49|
|7|`mercedes-benz-sls-amg-gt3`|gt3|Base / GTR-GT3|Front-mid NA V8 GT3|2.43|
|8|`ferrari-sf15-t`|formula|Red Pack / Open-wheel|Modern F1 hybrid, pre-halo|0.84|
|9|`ferrari-312t`|classic|Base / Classic GP 1975|Flat-12 wing-era GP|1.22|
|10|`bmw-m3-e30-drift`|drift|Base / GT-drift|E46-swap drift saloon|3.35|
|11|`lotus-elise-sc`|road|Base / Production|Light mid roadster, supercharged|4.28|
|12|`ktm-x-bow-r`|road ⚠|Base / Trackday|Open carbon trackday|2.65|

⚠ = gameplay class ≠ AC class (see Gap 2). Brand shape: BMW ×3, Ferrari ×3,
Abarth/Nissan/McLaren/Mercedes/Lotus/KTM ×1 — vs AC top-4 brands
(Porsche/Lotus/Ferrari/BMW ≈51%); **Porsche, Lamborghini, Audi, Toyota,
Mazda, Alfa, Ford, Chevrolet, Maserati, Pagani, RUF, Tatuus, Praga,
Glickenhaus, Shelby: zero shipped.** Era span 1975–2015 vs AC 1950s
(250F) → 2017 (SF70H/911 RSR); nothing pre-1975, nothing post-2015.
Power span 195–840 hp vs AC 32 hp (595) → 1,100–1,400 hp (917/30);
mass span 606–1,750 kg vs AC 451 kg (Lotus 25) → 2,235 kg (Cayenne).

## 2. Per-car completeness table (present / missing / wrong vs recon)

Legend: ✓ matches recon AC-UI/real figure · ~ recon marks approx./range,
shipped picks a point in range · ✗ wrong or invented where recon/AC is
blank · ? present in build, **no recon source at all** (unverifiable from
recon: all `idleRpm`, gear *ratios*, `colors`, `desc`, most dims/`year`).
Universal missing fields are in §3, not repeated per row.

| Car | hp/Nm/kg/drive | Gears (count/type) | Top / 0–100 | Redline | Dims L/W/WB | Calibration (grip/DF/brake/steer) | Wrong / invented (exact) |
|---|---|---|---|---|---|---|---|
|Abarth 500 AC|195 ✓ / **300 ✗ (AC 302)** / 930 ✓ / FWD ✓|6 ✓, type missing — desc says "sequential" ✗, real car is **6MT** [N1]|221 ✗? / 6.0 ✗? — neither in recon; real top **210** [N1], 0–100 unpublished|6500 ✓ (=power peak)|3.66/1.75/2.30 ?|1.08/0.10/1.05/32° ? (semi-slick cup on road-tier grip)|`year:2014` ? (car unveiled 2008, Trofeo 2009, AC DLC Dec 2015); class road ✗|
|BMW M3 E92|414/400/1605/RWD ✓✓|7 DCT ✓|280 ~ (delimited; AC UI 250+ lim.) / 4.3 ✓ AC-UI but race-deep says ~4.8 — conflict unflagged in data|8400 ✓|4.61/1.80/2.76 ?|1.05/0.06/1.10/31° ~ road replicate ✓|class road vs AC GT; no `sourceFlags` for delimited top|
|Ferrari 458|570/540/1573/RWD ✓✓|7 DCT ✓|325 ✓ (AC 325+) / 3.3 ✓|9000 ✓|4.53/1.94/2.65 ?|1.15/0.25/1.30/28° ~ (replicate DF 0.55 is old CL·A scale — see Gap 5)|class road vs AC Supercar; Stage 3 variant absent|
|Nissan GT-R Nismo|592/652/1750/AWD ✓✓|6 DCT ✓ (GR6 ratios plausible ?)|313 ✓ / 2.7 ✓ manufacturer (AC UI 2.1⚠ correctly rejected)|7100 ✓|4.67/1.90/2.78 ?|1.15/0.18/1.25/27° ~|class road vs AC Supercar; `desc` ATTESA ok|
|BMW Z4 GT3|530/520/1265/RWD ✓✓|6 seq ✓|275 ~ / **3.2 ✗ invented** (AC UI blank `--`)|~8500 ~|**4.51 ✗ → 4.39** [N4] / 2.01 ✓ / 2.50 ✓ (2.509)|1.35/1.00/1.45/24° ✓ BoP-equal, DF 578 kg@200 in recon 550–650 ✓|`year:2013` ~ (homologated 2010, Evo 2013 — flag which)|
|McLaren MP4-12C GT3|500 ~ (recon 493–500) / 500/1245/RWD ✓|6 seq ✓|275 ~ (AC 275+) / **3.2 ✗ invented** (AC `--`)|7800 ✓|4.51 ✓ / **2.03 ✗ → 1.99** (1,995 [N4]; one source 1,908) / 2.67 ✓|1.35/1.05/1.45/24° ✓ DF 607 kg@200 ✓|desc "swan-neck-style wing" ~ anachronistic for 2013 GT3|
|Mercedes SLS GT3|520/600/1265/RWD ✓✓|6 seq ✓|275 ~ / **3.2 ✗ invented**|~7500 ~|**4.66 ~ → 4.64** (road car 4,638 [N4]) / 1.99 ✓ / 2.68 ✓|1.35/0.98/1.45/24° ✓ DF 566 kg@200 ✓|— (cleanest GT3 row)|
|Ferrari SF15-T|840 ✓ (range 840–850) / ~720 ~ / 702 ✓ w/driver / RWD ✓|8 seq ✓|330 ~ (recon ~330+) / 2.5 ~|**13500 ✗ neither** rev limit 15,000 [N2] nor power peak 10,800 / shift ~11,300|4.99 ? / 1.80 ✓ (regs) / **3.30 ?** (~3.56 secondary [N2], Ferrari never published)|1.50/2.10/1.90/15° ✓ DF 1,214 kg@200 = 1.72×wt ✓ steer ✓|`idleRpm:3000` documented compromise ✓; no ERS/DRS fields (Gap 3)|
|Ferrari 312T|495/308/606/RWD ✓✓|5 man ✓|320 ✓ / **3.5 ✗ invented** (recon `—`)|~12500 ✓|4.49/1.93/2.56 ?|0.98/0.28/0.95/25° ✓ period slicks/modest DF ✓|— besides 0–100|
|BMW M3 E30 Drift|343/365/1150/RWD ✓✓|5 ~ (recon 5/6, E46 donor 6MT)|250 ✓ / 5.3 ✓|~8000 ~|4.35/1.68/2.57 ?|0.94/0.04/1.05/55° ✓ drift lock 45–55 street ✓|no diff/handbrake/angle fields — drift identity is only steer+ grip scalars|
|Lotus Elise SC|217/242/929/RWD ✓✓|6 MT ✓|**235 ~ vs 233\*** base-road / 4.6 ✓|8500 ✓|3.79/1.72/2.30 ?|1.10/0.07/1.10/33° ~ (Exige 113 kg@249 ⇒ DF coeff ≈0.13; Elise lower, 0.07 plausible ?)|Step 1/2 variants absent|
|KTM X-Bow R|300/400/795/RWD ✓✓ (real 790 kg, AC 795)|6 MT ✓|**250 ✗ AC-UI vs 231 real** [N3] / **3.7 ✗ AC-UI vs 3.9 real** [N3]|~7000 ~|3.74/1.92/2.43 ?|1.15/**0.32 ✓** (193 kg@200 real [N3] ⇒ 0.334) /1.20/30°|class road vs AC Trackday; top-speed conflict recorded in header but shipped value is the wrong-for-physics one|

**Score:** hp/Nm/kg/drive exact-or-in-range 47/48 cells; gear count 12/12;
top speed defensible 9/12; 0–100 defensible 7/12 (3 GT3 + 312T invented,
Abarth unsourced, X-Bow AC-optimistic); redline defensible 11/12;
dims verifiable from recon+new sources only for GT3 trio + SF15 width —
**~28 of 36 dim cells and all 12 years except SF15-T/312T are unsourced
in recon** (probably right, but no receipt; data team should cite or flag).

## 3. Universal missing fields (recon replicate schemas vs build)

Present in every recon "Replicate" schema, absent for **all 12** shipped:

| Missing field | Recon source | Impact |
|---|---|---|
|`layout` (front/mid/rear/front-mid) + `weightDistFront`|gt-race (0.50 front / 0.42–0.43 mid / 0.40 rear), base-race|Physics can't differentiate Z4 (front) vs MP4 (mid) GT3 rotation/traction; only mass/power differ. **Highest-value add.**|
|`gearType` (MT/DCT/seq/PDK/AMT) + shift time|all spec files|Desc text claims types data doesn't carry; Abarth desc already wrong because of it. H-pattern vs seq is core AC feel (312T/E30 vs GT3).|
|`acClass` + `pack` (base/Dream3/Red…) + `era`|roster, dlc-deep|Garage filter/sort by AC class+era+drivetrain (recon UX lesson) impossible; DLC provenance of Abarth/SF15 invisible in data.|
|`sourceFlags` (`ac-ui`/`real-car`/`estimate`/`ac-ui-optimistic`)|base-road, road-specs|Invented GT3/312T 0–100 and delimited M3 top indistinguishable from AC-UI facts. Recon explicitly: `null` for `—`, never display invented 0–100 — AC shows `--`.|
|`aero{frontShare,dragCdA,wingAdjustable}`|gt-race, base-race|Single `downforce` scalar: no aero balance, no drag ⇒ top speed is gearing-only, wing setup lever impossible, GT3 rake sensitivity unmodelable.|
|`aids{abs,tc}` defaults|gt-race (GT3 ABS+TC, Cup none), formula-drift (drift TC off)|Assists must be hardcoded per class elsewhere or wrong per car.|
|`bop{ballastKg,powerScale}`|gt-race, base-race|GT3 trio currently BoP'd by editing homologation hp (500/520/530) — recon: never edit seeds, BoP is the spec. No per-track BoP possible.|
|`tyre{compound,sizeF/R,hotBar}`|gt-race slicks 325/680-18 etc.|`tyreGrip` scalar only; no slick/semi/road distinction in data (Abarth semi-slick = road grip tier), no temp/pressure window.|
|`variantOf` + variant chips|roster (91 vers. ≈69 models), base-road/race|Zero variants shipped; AC's core roster-inflation mechanic (Step/Stage/drift/tuned/PDK-vs-MT) unrepresented — cheapest roster growth available.|
|`heightM`, track F/R, `dragCdA`|gt-race dims|Silhouette/collision/roll use L/W/WB only; SF15 height 0.95/track 1.46/1.42 known [N2] but unshipped.|
|Drift kit: `diffType,handbrake,angleKit`; F1: `ersKw,drs`; classic: `boostLag` (98T-type)|formula-drift|Class-defining systems have no data home; adding a 98T/Supra-drift/SF70H later forces schema change mid-build.|

Also missing but lower priority: `powerRpm/torqueRpm` (only peak values —
torque curve shape, e.g. M3 E92 "power up top", unmodelable),
`displacementL/cylinders` (desc-only), `price/unlockTier` (career),
`liveries[]` beyond `colors[]` (GT3 number boards/sponsor wraps vs road
solid colours — recon livery identity per class), `kgPerHp` (derivable,
fine), reverse gear, fuel capacity.

## 4. Ranked gaps

1. **Roster shape: no grid, no ladder.** GT3 is the only raceable class
   (3 cars = exactly AC's deliberately-unraceable base trio; DLC adds 8
   more GT3s to make 11). Formula/classic/drift are singletons — same-class
   opponent fill (`game.js` filters `c.class === carDef.class`) gives
   identical-car grids. No momentum learner (MX-5 NA 130 hp/GT86/AE86),
   no hypercar (LaFerrari/P1/Huayra), no prototype (787B/919/R18/TS040),
   no GT2/GTE/GT4/cup class, no DTM/touring (E30 DTM/190E/155), no JDM
   (R34/Supra/RX-7), no rally (quattro S1 E2), no junior formula (FA01
   198 hp), no cigar/turbo classic (49/98T), no muscle (Mustang), no
   rear-engine (911), no SUV/saloon/hatch production. Career tiering in
   road-specs (N≤200 → S730+) has an empty N class and empty S class.
2. **Class taxonomy conflates gameplay class with AC class.** 5/12 cars
   mis-shelved under `road` (Abarth cup racer, X-Bow trackday, 458/GT-R
   supercars, M3 GT). Road grid therefore spans 195 hp FWD cup car →
   592 hp AWD supercar (kg/hp 4.77→2.76) — unbalanceable as one class,
   and AC's Steam classes (Production/Supercar/GT/GTR/Trackday/Open
   Wheel/Classic GP/Rally) can't be reproduced in garage UI.
3. **Invented performance figures presented as fact.** GT3 ×3 + 312T
   0–100 (AC blank), Abarth top/0–100/year, SF15 redline 13,500 (neither
   limit nor shift point — gearing solved to a fictional redline, so
   shift feel + audio pitch ceiling are both off), X-Bow 250/3.7
   (AC-UI optimistic; real 231/3.9 — recon road-specs rule: manufacturer
   figure for physics, AC figure for menu parity only; build does the
   opposite here, and correctly opposite for GT-R — inconsistent policy).
4. **Exact-value errors:** Abarth torque 300→302, desc sequential→6MT;
   Z4 GT3 length 4.51→4.39; MP4-12C GT3 width 2.03→1.99; SLS length
   4.66→4.64; Elise top 235 vs 233 conflict; M3 E92 0–100 4.3 (AC UI)
   vs ~4.8 (race-deep) unflagged.
5. **Calibration provenance/scale trap.** `downforce`/`brakePower`/
   `tyreGrip` are estimates (correctly), but road-specs replicate block
   uses a *different* downforce scale (458: 0.55 there vs 0.25 shipped;
   GT-R 0.50 vs 0.18; M3 0.25 vs 0.06; X-Bow 0.55 vs 0.32). Header
   documents the new scale (578 kg@200 per 1.0) — good — but any future
   car transcribed from road-specs replicate values will arrive ~2–4×
   over-downforced. Needs a conversion note in recon or `sourceFlags`.
   GT3 DF (566–607 kg@200) and SF15 (1.72×wt) verify against recon ✓;
   road-car DF/brake/steer values are unsourced point estimates.
6. **No variants, no packs, no provenance fields** (§3) — blocks garage
   UX (model+variant chips, class/era/drivetrain filters), career unlock
   pacing (pack structure), and honest `--` display.
7. **Unsourced dims/years/ratios/idle/colours** (~28 dim cells, 10 years,
   all gear ratios + idle). Likely mostly right; zero receipts in recon.
   Colours broadly match road-specs factory palettes where listed
   (458 red/yellow/white/black ✓, GT-R white/silver/black/red ✓,
   X-Bow orange/black ✓); GT3/formula/classic/drift liveries are plain
   colours — no number-board/sponsor-wrap data (recon: GT identity).

## 5. Exact data corrections for data team

```js
// id: field old -> new  (rescale finalDrive wherever topSpeed changes)
'abarth-500-assetto-corse': torqueNm 300->302; topSpeedKmh 221->210,
  finalDrive 3.62->3.81 (=3.62*221/210); accel0_100 6.0->null (display --);
  year 2014->2009 [flag: Trofeo car; AC DLC 2015]; desc "sequential"->"6-speed manual";
  class 'road'->'cup' (or acClass:'cup', keep gameplay tier separate)
'bmw-m3-e92':   keep 280/4.3, add sourceFlags:['delimited-top','ac-ui-0-100'];
  acClass:'gt-road'
'ferrari-458-italia': acClass:'supercar'   // no numeric change
'nissan-gt-r-nismo':  acClass:'supercar'; sourceFlags:['manufacturer-0-100']
'bmw-z4-gt3':   lengthM 4.51->4.39; accel0_100 3.2->null (+accelEst:3.2 internal)
'mclaren-mp4-12c-gt3': widthM 2.03->1.99; accel0_100 3.2->null (+accelEst:3.2);
  powerHp 500 keep, sourceFlags:['range-493-500']
'mercedes-benz-sls-amg-gt3': lengthM 4.66->4.64; accel0_100 3.2->null (+accelEst:3.2)
'ferrari-sf15-t': add revLimitRpm:15000, shiftRpm:11300, powerRpm:10800;
  either redlineRpm 13500->15000 + finalDrive 4.85->5.39 (=4.85*15000/13500,
  keeps 330 top) OR keep 13500 with sourceFlags:['compromise-redline'];
  wheelbaseM 3.30->flag unverified (~3.56 secondary, unpublished by Ferrari)
'ferrari-312t': accel0_100 3.5->null (+accelEst:3.5)
'bmw-m3-e30-drift': no numeric change; add diffType:'welded', handbrake:'hydraulic'
'lotus-elise-sc': topSpeedKmh 235->233, finalDrive 4.59->4.63 (=4.59*235/233)
  [or keep 235 + sourceFlags:['formula-spec-top'] — pick one source, flag it]
'ktm-x-bow-r':  topSpeedKmh 250->231, finalDrive 4.10->4.44 (=4.10*250/231);
  accel0_100 3.7->3.9; acClass:'trackday'; downforce 0.32 keep (verified 193kg@200)
```

Schema adds (all 12, seeds from recon): `layout, weightDistFront`
(Abarth .62 FWD / M3 .50 / 458 .42 / GT-R .54 / Z4 .50 / MP4 .43 /
SLS .50 / SF15 .46 / 312T .42 / E30 .52 / Elise .42 / X-Bow .42),
`gearType` (MT: Abarth,312T,E30,Elise,X-Bow · DCT: M3,458,GT-R ·
seq: GT3×3,SF15), `acClass, pack, sourceFlags[]`,
`aero{frontShare: GT3 .38–.45, SF15 .45, road .30–.40; dragCdA}`,
`aids{abs,tc}` (GT3 on/on, SF15 off/off, drift off/off, road on/on),
`bop{ballastKg:0,powerScale:1}` (GT3 only), `tyre{compound}` (slick:
GT3,SF15,312T · semi: Abarth,X-Bow,Elise · road: rest · drift-rear: E30).

Roster adds by archetype value (recon specs already in hand):
momentum MX-5 NA (130/152/1040) or GT86 (200/205/1250) → hypercar
LaFerrari (963/>900) or P1 (903/900/1450) → GT3 grid completion
(488 GT3/Huracán GT3/650S/AMG GT3/R8 LMS/GT-R GT3/911 GT3 R) →
prototype 787B (690/608/845) → DTM E30 DTM (350+/310/945) →
JDM Supra Drift (624/1505) + R34 (325/1560) → junior FA01 (198/230/455)
→ classic 49 (410/350/575) + 98T (1000+/800+/523, boost-lag variant) →
GT2 458 GT2 (470/520/1245) → muscle Mustang (435/542/1680) →
rally quattro S1 E2 (~476/~1090 AWD). Variants before new models where
shell exists: Elise Step 2, 458 Stage 3 (570/1140), M3 E92 Drift,
E30 Group A/DTM — same shell, scalar+livery change.

## Sources

Recon (primary): `roster-classes-dlc.md` (176/85/91, classes, archetypes),
`base-cars-road-deep.md` (51 Production+Supercar rows), `base-cars-race-deep.md`
(38 GT/GTR/Trackday/open-wheel rows), `dlc-packs-deep.md` (91 DLC versions),
`road-cars-specs.md`, `gt-race-cars-specs.md`, `formula-classic-drift-specs.md`.
New this pass: [N1] Abarth 500 AC torque/gearbox/top/year, [N2] SF15-T rev
limit/dims, [N3] X-Bow R 231/3.9/193 kg DF, [N4] GT3 trio dims — full URLs
in `sources-gap-roster-completeness.json`.

Fix order for build:
1. Exact corrections §5 (Abarth torque/desc/top+finalDrive, X-Bow top/0–100+finalDrive, Z4 length, MP4 width, SLS length, Elise top) — pure data, no schema change, do first.
2. Honesty pass: `accel0_100:null` + internal `accelEst` for GT3×3/312T/Abarth, `sourceFlags[]` on all 12 (delimited/optimistic/estimate/range), SF15 revLimit/shiftRpm split — stops invented figures reaching menu/physics as fact.
3. Taxonomy: add `acClass`+`pack`+`era`, re-shelve Abarth→cup, X-Bow→trackday, 458/GT-R→supercar, M3→gt-road; garage filter by acClass/era/drivetrain; keep gameplay `class` only as balance tier.
4. Physics schema: `layout`+`weightDistFront`, `gearType`+shift time, `aero{frontShare,dragCdA}`, `aids{abs,tc}`, `tyre{compound}`, drift/F1 kit fields — before adding any car that needs them (98T, Supra Drift, SF70H).
5. BoP fields on GT3 (`bop{ballastKg,powerScale}`), restore homologation hp seeds, balance via BoP only; document downforce-scale conversion vs road-specs replicate block in cars.js header.
6. Roster growth in §5 order (momentum → hypercar → GT3 grid → prototype → DTM → JDM → FA01 → 49/98T → GT2 → muscle → rally), variants of existing shells interleaved; every new car ships with sourceFlags + layout/gearType/aero from day one.
