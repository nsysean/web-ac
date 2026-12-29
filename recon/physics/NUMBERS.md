# WEB-AC MASTER NUMBERS — physics constants build copies from

> **THE single consolidated file.** Sources = ALL wave1+2 `recon/physics/*.md` (10 files, read in full):
> `tyre-model.md` · `tyre-compounds-deep.md` · `assists.md` · `assists-levels-deep.md` ·
> `setup-tuning.md` · `setup-screens-deep.md` · `ffb-damage-fuel.md` · `damage-fuel-ers-deep.md` ·
> `weather-time-grip.md` · `ai-grip-presets-deep.md`.
> Reference only — do not ship Kunos assets or verbatim per-car data.
>
> **Labels:** unmarked = sourced exact/example value (source file named per section, key URL given) ·
> `[EST]` = WEB-AC estimate/tuning, **never present in UI copy as Kunos data** ·
> `[GAP-EST]` = topic absent/fragmentary in physics recon, value invented for build, must be verified
> against hud/modes/tracks recon before being called a clone value.
> AC1 = Assetto Corsa (2014) primary clone target; ACC/EVO values flagged, never silently mixed.
> Units: SI internally (m, s, N, kg, rad in physics); UI units psi / °C / km/h / L / clicks as in AC.
> Every section has a JS-ready block. Copy the block, not the prose. Conflicts: §0.2 winner always wins.

## 0. Conventions, rates, conflict log

### 0.1 Global rates / units
Sources: `tyre-model.md` §1,§7 (333 Hz telemetry, 240–333 Hz substeps); `assists.md` §4,§7;
`assists-levels-deep.md` §2,§10; `weather-time-grip.md` Replicate (1 Hz weather).

```js
const SIM = {
  physicsHz: 240,            // substeps; 333 = AC telemetry rate, use 333 if budget allows
  electronicsHz: { abs: 250, tc: 100 },        // ABS Kunos guidance 250; TC examples 80-150
  weatherHz: 1,              // weather/surface field, not per physics step
  rumbleHz: 25,              // gamepad dual-rumble update 20-30 Hz
  gravity: 9.81, airDensity: 1.225,            // [EST] standard; scale aero by ambient temp if wanted
  fuelKgPerL: 0.74,          // sourced range 0.72-0.75, see C14
  slipRatio: '(omega*r - v) / max(|v|, eps)',  // kappa>0 spin, kappa<0 braking/lock approach
};
```

### 0.2 Conflict log — winner + why (build must not re-litigate these)

| # | Conflict | **Winner** | Why |
|---|---|---|---|
| C1 | Fuel GT3 K: `ffb-damage-fuel.md` 0.0016 vs `damage-fuel-ers-deep.md` §3.1 correction | **K≈0.0042–0.0061 GT3** (calibrate per car) | 0.0016 yields ~0.8 L/110 s lap, 3.6× under its own 2.9 L target; documented GT value is 0.0044 |
| C2 | Street μ 1.02/1.00 (`tyre-model` JS) vs 1.10/1.08 (`tyre-compounds-deep`); semi 1.22 vs 1.25 | **1.10/1.08 street, 1.25/1.23 semi** | Deep file anchored to class-average dump (street ≈1.10, slick ≈1.8); wave1 JS was pre-anchor estimate |
| C3 | GT slick hot psi: family 26–28 vs DTM ideal 29 vs BMW M4 semi 34 / street 38 vs ACC DHF 26.0–27.0 | **Per-car+compound `pIdeal`**; family table = default only; ACC mode = 26.5 | `PRESSURE_IDEAL` is per-car in `tyres.ini`; generic table contradicts exact dumps |
| C4 | ACC wet hot 29.5–31 (older) vs 30.0–31.0 (1.9); DHE 27.3–27.8 / DHD2 27.5–28.0 dry | **DHF dry 26.0–27.0, wet 30.0–31.0** | 1.9 superseded DHE/DHD2; single dry compound since 1.9, no S/M/H choice in ACC |
| C5 | ABS slip limit examples 0.08 / 0.11 / 0.12 vs Kunos guidance 0.14–0.20; rate 110/240/333 vs 250 Hz | **Internal lerp 0.20 (weak) → 0.08 (strong), 250 Hz** | Examples are per-car LUT points, Kunos range is optimum band; 333 deprecated in CSP docs |
| C6 | TC click direction: AC1 higher = weaker vs ACC/EVO higher = stronger | **Internal `strength01` + explicit slip limit**; UI mapping per game | AC1 LUT maps setting→larger allowed slip; raw-click math across games is the porting trap |
| C7 | ACC scales claimed 0–12 (AI guides) vs TC1 1–8 / ABS 1–12; setup screens show 0=off–8/11/12, TC2 0–11 est. vs 0–~8 | **TC1 1–8, ABS 1–12, plus 0=off outside range; TC2 per-car max, default 8 `[EST]`** | 0–12 claims rejected in deep recon; ranges are per-car lists, store `{min,max}` per car |
| C8 | Grip lap-gain: current hosting (Green 132, Fast 700…) vs 2015 tracks.ini (Green 10, Fast 20) vs old FAQ (starts 83–97, randomness ×10) | **Current table §14** | Starts identical current/2015; current values are what live servers use; FAQ randomness mis-scaled |
| C9 | AI variation sign: spread below set value vs claim reaching 105% from 100% | **CM form: explicit min–max, default strength−5…strength** | 105% claim single period post, no primary source; min–max removes ambiguity |
| C10 | Aggression default: AC ≈50 vs ACC ≥90 | **Mode-dependent: AC1 clone 50; ACC-style racecraft 90, labelled** | Safe zone genuinely differs by game; same number is dumb in ACC, rough in AC |
| C11 | Medium AI 94% (event .ini) vs 95% (period test) | **94%** | Event-file value; 95 is version/event dependent |
| C12 | Weather defaults: 26 °C/+11 road offset vs manual 18/+6 vs 24/+8 vs FAQ 26 ambient/32 track | **Ship 26 / +11 / ±1, expose all fields** | Hosting default; FAQ 32 is a derived track temp, not an offset — do not store as offset |
| C13 | GT4 tank generic 60–90 L vs ACC cars 85–127 L; road burn 1.5–3.0 vs 3.5–5.5 L/lap | **Per-car tank (ACC GT4 ≈110); burn via L/km + K calibration** | Generic class range wrong for ACC; road conflict is lap-length/power |
| C14 | Fuel mass 0.72 vs 0.75 kg/L; lap cost 0.03–0.05 s/10 kg vs 0.15–0.25 s/10 L | **0.74 kg/L; 0.03–0.05 s/10 kg emerges from physics** | Latter is guide upper bound |
| C15 | Refuel 0.1 vs 0.2 vs 0.6 s/L (AI example) | **0.1 s/L default, 0.2 classic variant toggle** | AI pit duration not governed by these values |
| C16 | Suspension repair also fixes body (AC1 v1.12) vs EVO 0.9 revert | **AC1 behaviour + toggle** | Clone target is AC1 |
| C17 | Aero damage pace loss generic (`ffb-damage-fuel`) vs closed cars ~0 gain (Kunos forum) | **Per-car `aeroDamageGain`: road/GT ≈0.2, GT2 0.6, formula 1.0 `[EST]`** | Aero damage lives in per-car zone gains; body % ≠ lap time |
| C18 | Engine damage literal ini K (1 s money-shift = death) vs playable tuning | **Exact formula × `engineDamageScale` knob, default 0.1 `[EST]`, 1.0 = literal** | Internal K scaling unverified; playtest decides, deviation documented |
| C19 | Damage HUD: yellow >25% vs Live Telemetry yellow 5–25/red >25 | **Yellow >25, orange >50, red >75** | Deep-file pick; document in HUD code |
| C20 | Caster: AC1 not adjustable (data 5–12°) vs ACC list ~5–16° | **Mode-dependent** (§9) | Real UI difference |
| C21 | Diff power/coast: AC1 0–100% vs ACC fixed homologation (preload only) | **Mode-dependent** (§9) | Real UI difference |
| C22 | Blanket temp: AC optimum vs ACC ~65 °C core (hotlap 80) vs wet 25 °C no blankets | **Mode/compound-dependent** (§4) | ACC blanket is below optimum by design |
| C23 | Harder = colder (GT3 H 70–100 vs S 80–110) vs harder = hotter (Exos S1 H 110–135) | **Per-compound table §3, no global rule** | Both exact; formula compounds invert the GT rule |
| C24 | SF15-T "2 MJ deployment completed" snippet vs 4 MJ/lap cap | **4 MJ cap** | Snippet = SoC-empty point in that scenario |
| C25 | Assists preset cells: sourced core vs inferred † cells (line/TC/damage/fuel/wear/blankets) | **Core exact, † cells `[EST]` in code comments** | Shipped template values not retrieved; EVO preset rows unknown |
| C26 | Brake bias ACC 50–65 vs observed 47.4 (Porsche)–68 (Aston) | **Per-car range, schema 47–68, defaults 58 Safe / 56.5 Aggr.** | Outliers are verified per-car lists |
| C27 | Cold-pressure slider 15–45 (AC1) vs 20.3–35.0 (ACC verified) vs 16–34 catalogue | **Mode-dependent** (§9) | Per-car clamped in both games |
| C28 | FFB effect sliders: 0% ≠ absent for Road/Slip (baseline 100%, slider adds) vs Kerb fully canned | **Road/Slip additive on physics baseline; Kerb canned** | Community-guide mechanism, explains purist 0/0/0/0 |
| C29 | ACC grip labels (no %) vs AC grip % scalar | **Both layers: AC % scalar + ACC spatial rubber/marbles/wetness** | Labels span 20–40 internal points, explicitly not a % |
| C30 | ACC TC2/ECU ranges flagged estimated by their own source (TC2 0–11, ECU 1–8) | **Per-car `{min,max}`, never hard-code** | Examples show ECU 1–6 scales |

## 1. Tyre core — Pacejka, slip, load sensitivity
Sources: `tyre-model.md` §1–3,§7. Anchors: DTM slick μ 1.43/1.43, Huayra-type 1.51/1.48, F3 1.78/1.78
([GTPlanet dump](https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-453),
[F3 diff](https://gitlab.eng.unimelb.edu.au/fwongkwok/mur-assettocorsa/-/commit/07ff084ffe1200666d41062774d16e39b08243f7.diff),
[RaceLoop](https://raceloop.se/en/assetto-corsa-physics)).

- Lateral peak slip angle `FRICTION_LIMIT_ANGLE`: F1 ≈5.5°, street ≈7.2–7.6 F / 6.95–6.99 R, soft slick ≈7.9°.
  Near-linear to 3–4°, falls to `FALLOFF_LEVEL` 0.85–0.88 GT / 0.92 F3 (speed 2–4) — plateau, not cliff.
- Longitudinal peak slip ratio κ ≈0.10–0.15 dry (0.05–0.15 by tyre); locked κ=−1 loses ~10–30%, flat-spots.
- Combined slip: friction ellipse √(Fx²+Fy²) ≤ μFz; braking at 80% limit leaves 60% lateral.
- Load sensitivity: μ(Fz)=μ_ref·(Fz/Fz0)^(LS_EXP−1). LS_EXP: F3 0.49 F/0.60 R, DTM 0.764/0.781, Huayra 0.746/0.809.
  Fz0: F3 1915 F/2142 R, DTM 2843, Huayra 3468, street ~3000–3700 F / 3600–4400 R (N).
- Older μ form examples: DTM DY 1.4657/−0.050, DX 1.4301/−0.049; Huayra DY 1.6426/−0.044, DX 1.5866/−0.044.
- `CX_MULT` 1.0 even, 1.04–1.08 sporty, ~1.2 race sidewall, <1.0 drag/classic.
- `RELAXATION_LENGTH` 0.046 (F3)–0.075 m (GT); `FLEX` 0.00045–0.00061, `FLEX_GAIN` 0.030–0.041 GT / 0.19 F3.
- `CAMBER_GAIN` 0.097–0.132; `DCAMBER_0` 1.3–1.5, `DCAMBER_1` −13…−15; `SPEED_SENSITIVITY` ≈0.0032–0.0034.
- `XMU` 0.22–0.27, `BRAKE_DX_MOD` 0–0.05, `RADIUS_ANGULAR_K` 0.02–0.044.
- Rolling resistance `ROLLING_RESISTANCE_0/1/SLIP` ≈12 / 0.0005 / 5250–5510.
- Self-aligning torque peaks before Fy (pneumatic trail collapses near peak α) → FFB lightens at limit (§16).

```js
const pacejka = (x,B,C,E) => Math.sin(C*Math.atan(B*x - E*(B*x - Math.atan(B*x))));
// Verified shapes: lat B=10,C=1.6,E=-0.6 (alpha rad) peaks 7.3deg, 0.88x at 15deg;
// long B=14,C=1.5,E=-0.3 peaks kappa=0.11, 0.76x at lock. Scale B_lat = 10*7.3/flaDeg.
// B_long: slick 14, street 11 [EST], wet 9 [EST].
const TYRE_CORE = {
  relaxLenM: 0.065,            // range 0.046-0.075; formula 0.05 [EST], GT/street 0.065-0.075
  trailM: 0.035,               // [EST] aligning-trail scale, collapses exp(-(|aEff|/0.10)^2)
  tempPlateau: { coldFloor: 0.82, hotFloor: 0.80, edgeC: 25 }, // [EST] calibration, see §4
  pressMult: '1 - 0.010*((psi-pIdeal)/1.5)**2, clamp >= 0.86', // [EST] ~1% per 1.5psi^2
  greenBandPsi: [0.95, 1.05],  // x pIdeal: blue <95%, green 95-105%, red >105% (Live Telemetry)
};
// tyreForce(w,dt): muLoad = mu*(Fz/Fz0)^(ls-1); m = temp*press*camber*dmg multipliers;
// lag aEff/kEff by k=1-exp(-|vx|*dt/relaxLen); Fx,Fy via pacejka; ellipse-clamp preserving direction;
// Mz = -Fy * trailM * exp(-(|aEff|/0.10)^2) for FFB. Full reference impl: tyre-model.md §7.
```

## 2. Compounds — grip / temp / pressure / wear (master table)
Sources: `tyre-compounds-deep.md` §1–4 (temps/wear exact via Aris
[Steam](https://steamcommunity.com/app/244210/discussions/0/558749190563713912/),
[Exos](https://www.hardwareluxx.de/community/threads/assetto-corsa.933539/page-112);
μ anchors §1 above; ACC [Coach Dave](https://coachdaveacademy.com/tutorials/the-ultimate-acc-car-setup-guide/),
[Traxion](https://traxion.gg/why-tyre-pressures-are-key-to-winning-in-asetto-corsa-competizione/),
[Solox wear](https://solox.gg/acc-tyre-wear/)).
Grip order: US > SS > S > M > H > SM semislick > ST street > SV Street-90s.
Intermediate μ, life, wear/lap are `[EST]` interpolations between exact anchors (deep file `*` cells).
Exact life anchors: Exos S1 SS 7–10 laps severe, S 15–20; GT3 Soft = couple of quali laps.
ACC tread: 3.00 mm new → <1.5 mm very consumed; worked rate rear 0.0425 / front 0.0325 mm/lap
(35 rear / 46 front laps to 1.5 mm); feedback accelerates below 2.0 mm; laps 1–2 scrub-in.
Wear shapes: GT2/Exos SS cliff, Hard/SuperHard plateau→cliff, Medium/Semi linear, Street thermal-first.

```js
// mu at Fz0; temps core C; psi; wear = grip fraction/lap @~5km in-window (ACC rows: mm/lap)
const TYRE_COMPOUNDS = [
 {id:'street90s', muX:.95, muY:.93, Fz0:3200, ls:.84, fla:8.2, fall:.84, tLo:70, tHi:82,  pCold:29, pHot:[30,33], pIdeal:32,   climb:3,   wear:.0015, life:[60,120], shape:'thermal'}, // [EST] mu/life
 {id:'street',    muX:1.10,muY:1.08,Fz0:3400, ls:.82, fla:7.5, fall:.86, tLo:75, tHi:85,  pCold:29, pHot:[30,33], pIdeal:32,   climb:3,   wear:.0015, life:[60,120], shape:'thermal'}, // M4 exact pIdeal 38
 {id:'semislick', muX:1.25,muY:1.23,Fz0:3400, ls:.80, fla:7.4, fall:.87, tLo:75, tHi:100, pCold:26, pHot:[28,30], pIdeal:29,   climb:3.5, wear:.0020, life:[40,80],  shape:'linear'},  // M4 exact pIdeal 34
 {id:'gt3_hard',  muX:1.35,muY:1.36,Fz0:3200, ls:.78, fla:7.2, fall:.89, tLo:70, tHi:100, pCold:23, pHot:[26,28], pIdeal:27,   climb:4,   wear:.0008, life:[40,70],  shape:'plateau'},
 {id:'gt3_med',   muX:1.43,muY:1.44,Fz0:3200, ls:.76, fla:7.6, fall:.88, tLo:75, tHi:105, pCold:23, pHot:[26,28], pIdeal:27,   climb:4,   wear:.0030, life:[25,40],  shape:'linear'},
 {id:'gt3_soft',  muX:1.50,muY:1.51,Fz0:3200, ls:.76, fla:7.9, fall:.86, tLo:80, tHi:110, pCold:23, pHot:[26,28], pIdeal:27,   climb:4,   wear:.0085, life:[3,6],    shape:'linear'},
 {id:'gt2_superhard',muX:1.36,muY:1.37,Fz0:3200,ls:.78,fla:7.2, fall:.90, tLo:80, tHi:100, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0007, life:[45,75],  shape:'plateau'},
 {id:'gt2_hard',  muX:1.39,muY:1.40,Fz0:3200, ls:.77, fla:7.3, fall:.89, tLo:80, tHi:100, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0010, life:[40,65],  shape:'plateau'},
 {id:'gt2_med',   muX:1.45,muY:1.46,Fz0:3200, ls:.76, fla:7.6, fall:.88, tLo:85, tHi:105, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0028, life:[30,50],  shape:'linear'}, // DTM dump: mu1.43 pIdeal29 pStatic23
 {id:'gt2_soft',  muX:1.51,muY:1.52,Fz0:3200, ls:.76, fla:7.9, fall:.86, tLo:90, tHi:105, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0050, life:[12,20],  shape:'linear'},
 {id:'gt2_supersoft',muX:1.55,muY:1.56,Fz0:3200,ls:.75,fla:8.0, fall:.85, tLo:90, tHi:105, pCold:23, pHot:[26,28], pIdeal:27,   climb:3.5, wear:.0100, life:[8,14],   shape:'cliff'},
 {id:'hypercar',  muX:1.51,muY:1.48,Fz0:3468, ls:.75, fla:7.6, fall:.87, tLo:75, tHi:105, pCold:26, pHot:[29,32], pIdeal:32,   climb:4,   wear:.0035, life:[20,40],  shape:'linear'}, // mu exact Huayra-type
 {id:'vintage67', muX:1.15,muY:1.18,Fz0:2600, ls:.85, fla:9.0, fall:.90, tLo:50, tHi:90,  pCold:25, pHot:[26,30], pIdeal:28,   climb:3,   wear:.0015, life:[50,80],  shape:'linear'},
 {id:'exos125',   muX:1.65,muY:1.70,Fz0:2600, ls:.62, fla:6.0, fall:.91, tLo:90, tHi:120, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0020, life:[30,50],  shape:'linear'},
 {id:'exosS1_ss', muX:1.75,muY:1.78,Fz0:2600, ls:.58, fla:5.8, fall:.90, tLo:85, tHi:110, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0100, life:[7,10],   shape:'cliff'},  // life exact
 {id:'exosS1_s',  muX:1.70,muY:1.73,Fz0:2600, ls:.60, fla:5.7, fall:.91, tLo:105,tHi:125, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0050, life:[15,20],  shape:'linear'}, // life exact
 {id:'exosS1_m',  muX:1.65,muY:1.68,Fz0:2600, ls:.62, fla:5.6, fall:.92, tLo:90, tHi:115, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0022, life:[35,60],  shape:'linear'},
 {id:'exosS1_h',  muX:1.58,muY:1.61,Fz0:2600, ls:.64, fla:5.5, fall:.92, tLo:110,tHi:135, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0012, life:[45,70],  shape:'plateau'},
 {id:'f3_med',    muX:1.78,muY:1.78,Fz0:1915, ls:.49, fla:6.5, fall:.92, tLo:85, tHi:115, pCold:20, pHot:[21,24], pIdeal:22.5, climb:2.5, wear:.0030, life:[20,35],  shape:'linear'}, // Fz0/ls front; rear 2142/.60 exact
 {id:'acc_dhf_dry',muX:1.45,muY:1.46,Fz0:3200,ls:.76, fla:7.6, fall:.88, tLo:80, tHi:90,  pCold:25, pHot:[26.0,27.0], pIdeal:26.5, climb:1.7, wear:.0375, life:[35,46], shape:'linear', wearUnit:'mmPerLap', treadNewMm:3.0, treadDeadMm:1.5, tWork:[70,100], blanketC:65},
 {id:'acc_dhf_wet',muX:.85, muY:.83, Fz0:3200, ls:.85, fla:8.5, fall:.90, tLo:40, tHi:70,  pCold:28.8,pHot:[30.0,31.0],pIdeal:30.5, climb:1.5, wear:.0500, life:[25,40], shape:'linear', wearUnit:'mmPerLap', treadNewMm:3.0, treadDeadMm:1.5, blanketC:25, dryWearMult:4},
];
// Family hot-psi defaults (unknown cars only): Formula 21-24 (+2-3), LMP 24-27 (+3), GT slick 26-28 (+3-5),
// semi 28-30 (+3-4), TCR 28-31 (+3-4), street 30-33 (+2-3 guide / +3-5 deep), vintage 26-30, wet AC 28-32 (+1-2).
// Pirelli nominal optimum 29 psi, legal min 20 (ACC). ~0.1 psi per 1C ambient; +10C track = +0.5-1.0 psi hot.
// 1 psi off optimum = tenths/lap ACC (5-6 tenths claimed = upper bound).
```

## 3. Temperature / pressure / wear state model
Sources: `tyre-model.md` §4–6; `tyre-compounds-deep.md` §2–4.
Thermal params (AC examples): `SURFACE_TRANSFER≈0.018, PATCH_TRANSFER≈0.00027, CORE_TRANSFER≈0.0013–0.0030,
INTERNAL_CORE_TRANSFER≈0.0034–0.0072, FRICTION_K≈0.026–0.133, ROLLING_K≈0.19–0.29, COOL_FACTOR≈1.5–1.85,
SURFACE_ROLLING_K≈0.93–0.96`. DTM pressure gains exact: `PRESSURE_SPRING_GAIN=9398 N/m/psi,
PRESSURE_FLEX_GAIN=0.5, PRESSURE_RR_GAIN=0.55, PRESSURE_D_GAIN=0.004` (range 0.0005–0.004/psi).
Surface flash 50→120 °C+ within lap, core 80–90 °C — judge core/IMO, not spikes.
IMO spread: target ≤9 °C F / ≤5 °C R, hard limit 15 °C. Graining below ~70 °C, blistering above ~100 °C (ACC).
Grain: `GRAIN_GAMMA≈1, GRAIN_GAIN≈0.5–1.0`, grain 100 ⇒ effective slip ×(1+grain%).
Blister: `BLISTER_GAMMA≈1, BLISTER_GAIN≈0.5`, blister 100 ⇒ −20% grip. Wear setting 0 disables both (AC ≥1.9).
Flat spots: 2–3 high-speed lockups/spins can badly flat-spot (ACC); lock bias on flat phase + FFB buzz.
Pit thresholds (CSP app example): F1 avg wear <75%/grip <60%, GT3 wear <63%/grip <55%.
Temp→grip `[EST]` plateau: 1.00 in window, ~0.90 at −20 °C, ~0.82 cold (<40 °C slick), ~0.92 at +15 °C over,
~0.80 greasy (+30 °C over); street falls faster over, vintage slowest. Kunos LUT points unpublished.

```js
const TYRE_STATE = { // per wheel; rates [EST] calibrated to sourced behaviour, tyre-model.md §7
  // slipPower=|Fx*vx*kappa|+|Fy*vx*tan(alpha)| W; flexHeat ~ Fz*vx*(0.002+0.004*max(0,pIdeal-psi)/3)
  dTsurf: '(slipPower*0.004+flexHeat-(Tsurf-Tcore)*2.0-(Tsurf-Ttrack)*0.25*(1+vx/40))*dt',
  dTcore: '((Tsurf-Tcore)*0.03+brakeHeat*0.01-(Tcore-Tamb)*0.008*(1+vx/60))*dt',
  psiHot: 'psiCold*(Tcore+273)/(Tamb+273)', // setup edits cold, judge hot after 2-4 laps
  wear01: '-= dt*vx/1000*0.004*compound.wear*10*(1+6*|kappa|+4*|alpha|)*(Tsurf>115?2:1) [EST scale to §2 wear/lap]',
  grain:  '+= dt*(Tcore<tLo-10 && slipPower>4000 ? 0.02 : -0.01), clamp 0..1', // cold sliding; cleans in window
  blister:'+= dt*(Tcore>tHi+10 ? 0.015 : 0), clamp 0..1',                      // ~irreversible in stint
  flat:   'if |kappa|>0.7 && vx>15: flat=min(1,flat+dt*0.25); Fz ripple += flat*900*sin(wheelAngle) N',
  dmgMult:'(1-0.20*blister)*(1-0.12*grain)*(0.72+0.28*wear01)', // blister term sourced, rest [EST]
  imo: { inner:'Tcore+(-camberDeg*2.2)+toeScrub', mid:'Tcore+(psi-pIdeal)*2.5', outer:'Tcore-|Fy|/Fz*6' }, // [EST]
  blanketsC: { ac1:'optimum (tLo..tHi mid)', accDry:65, accHotlap:80, accWet:25 },
  wearSettingX: [0,1,2,3], // session multiplier; 0 also disables grain/blister
};
```
