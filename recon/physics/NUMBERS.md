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

## 4. Surfaces
Sources: fragmentary only — `weather-time-grip.md` §2.4,§3.3–3.4,Replicate §5 (grass/gravel own μ in
`surfaces.ini`, kerb μ ×0.5 wet, aquaplane μ→0.15, marbles −25% off-line, rubber line 0.92+0.08·rubber,
greasy wet rubbered line, dirt pickup); `ffb-damage-fuel.md` rumble (grass/gravel 0.4–0.7, 8–12 Hz).
**No surface μ table exists in physics recon — all μMult/rrMult/bump below are `[GAP-EST]`** except noted.

```js
const SURFACES = { // muMult multiplies tyre mu; rrMult rolling-resistance; bumpM = Fz-noise amplitude [GAP-EST]
  asphalt:      { muMult:1.00, muWetMult:0.72, rrMult:1.0,  bumpM:0.002, dirtPickup:0 },
  asphaltRubbered:{ muMult:1.00, muWetMult:0.55, rrMult:1.0, bumpM:0.002, dirtPickup:0 }, // greasy when wetness 0.02-0.2
  concrete:     { muMult:0.96, muWetMult:0.70, rrMult:1.1,  bumpM:0.004, dirtPickup:0 },
  kerbDry:      { muMult:0.92, muWetMult:0.50, rrMult:1.2,  bumpM:0.010, dirtPickup:0 }, // wet x0.5 sourced
  paintedLine:  { muMult:0.78, muWetMult:0.45, rrMult:1.0,  bumpM:0.001, dirtPickup:0 },
  astroturf:    { muMult:0.55, muWetMult:0.40, rrMult:2.0,  bumpM:0.008, dirtPickup:0.3 },
  grass:        { muMult:0.55, muWetMult:0.38, rrMult:3.0,  bumpM:0.020, dirtPickup:1.0 },
  dirt:         { muMult:0.62, muWetMult:0.45, rrMult:2.5,  bumpM:0.025, dirtPickup:1.0 },
  gravel:       { muMult:0.45, muWetMult:0.42, rrMult:6.0,  bumpM:0.040, dirtPickup:0.8 }, // + strong decel, beaching risk
  sand:         { muMult:0.35, muWetMult:0.35, rrMult:8.0,  bumpM:0.030, dirtPickup:0.8 },
  marblesOffline:{ muMult:0.75, muWetMult:0.60, rrMult:1.1, bumpM:0.004, dirtPickup:0.2 }, // -25% sourced model
};
const SURFACE_MODEL = {
  rubberLineMult: '0.92 + 0.08*rubber01',        // sourced replicate model
  aquaplaneMu: 0.15,                              // sourced collapse target
  aquaplane: 'filmMm > drainCapacity(treadMm,speedKmh,Fz) [EST fn]; steering lightens',
  dirt: { pickupS: 2, gripMultDirty: 0.85, cleanS: 20 }, // [GAP-EST] dirt on tyres after off-track, cleans on asphalt
  grassDamage: true, // grass/bump abuse damages suspension (ffb-damage-fuel §2)
};
```

## 5. Aero
Sources: setup ranges `setup-tuning.md` §2, `setup-screens-deep.md` §3–5; DRS effect/damage/slipstream
`damage-fuel-ers-deep.md` §1.3,§5, `assists.md` §2 (slipstream 1–5×). **No CdA/ClA coefficients in physics
recon — class aero coefficients, wing-click deltas, dirty-air/tow curves are `[GAP-EST]`**, calibrated so
GT3 ≈675 kg DF @200 km/h, formula ≈1.5–2× car weight at speed. Force: F=½·ρ·v²·C·A.

```js
const AERO_CLASSES = { // [GAP-EST] CdA/ClA m^2 at default setup; balance = front DF fraction
  road:    { cdA:0.68, clAFront:-0.05, clARear:0.10, balance:0.40 },
  gt4:     { cdA:0.88, clAFront:1.05, clARear:1.85, balance:0.36 },
  gt3:     { cdA:0.95, clAFront:1.30, clARear:2.20, balance:0.37 },
  gt2gte:  { cdA:0.98, clAFront:1.45, clARear:2.45, balance:0.37 },
  lmp:     { cdA:0.92, clAFront:1.90, clARear:2.60, balance:0.42 },
  formula: { cdA:1.25, clAFront:2.40, clARear:3.10, balance:0.44 },
  vintage: { cdA:0.85, clAFront:0.05, clARear:0.25, balance:0.30 },
};
const AERO_SETUP = { // ranges sourced §9; deltas per click [GAP-EST]
  rearWingClicks: [0,12], splitterClicks: [0,5], frontWingDegOW: [0,30], rearWingDegOW: [0,30],
  perRearWingClick:  { clARear:+0.09, cdA:+0.012 },   // ~several km/h top speed per few clicks (sourced feel)
  perSplitterClick:  { clAFront:+0.10, cdA:+0.008 },
  perBrakeDuctClick: { cdA:+0.004 },                  // ducts 0-6, cooling §6
  rideHeight: 'front DF falls as front height rises / rake changes; FRONT AERO VARIATION % readout (ACC)',
  rakeMmGT: [5,15],                                   // typical rake, setup-tuning
  stall: { frontHeightMinMm: 40, dfLossBelow: 0.25 }, // [GAP-EST] bottoming/stall
  drs: { rearDfMult:0.62, dragMult:0.90, openS:0.25, closeS:0.15, topSpeedGainKmh:[10,15] }, // [EST] range DFx0.55-0.70 dragx0.88-0.92
  slipstreamX: [1,5], slipstreamDefault: 1,           // CM session lever, sourced
  tow: 'dragMult = 1 - slipstreamX*0.10*exp(-gapM/18) for gapM<60, lateral offset<2m [GAP-EST]',
  dirtyAir: 'frontDfMult = 1 - 0.28*exp(-gapM/22) lateral<2.5m; rearDfMult = 1 - 0.15*exp(-gapM/22) [GAP-EST]',
  damage: 'frontDF*=(1-0.45*aeroF*gain), rearDF*=(1-0.50*aeroR*gain), drag*=(1+0.25*max(bodyF,bodyR)+0.15*aeroF) [EST, §10]',
};
```

## 6. Brakes
Sources: bias/power/pads/ducts `setup-tuning.md` §2, `setup-screens-deep.md` §3–4 (duct target
F 600–650 °C, R ~450 °C); ABS §7. **No brake thermal model in physics recon — temps/fade `[GAP-EST]`**
anchored to duct targets. Classic AC brake temp/wear = mild (`ffb-damage-fuel.md` §2).

```js
const BRAKES = {
  biasPctFront: { rangeAC1:[50,70], rangeACC:[47,68], step:0.2, default:{road:62, gt3Safe:58, gt3Aggr:56.5, formula:56} },
  powerPct: { range:[80,100], someCars:[50,110], step:1, default:100 },
  padsACC: { 1:'sprint', 2:'endurance', 3:'wet', 4:'demo' }, // quali 1, race 2
  ductsClicks: [0,6], ductDefault: { safeF:4, safeR:3, raceF:3, raceR:2 },
  targetTempC: { front:[600,650], rear:450 },
  thermal: { // [GAP-EST]
    ambientC: 30, heatPerStopC: 'brakeEnergyMJ * 55 / discMassKgFactor',
    coolRatePerS: '0.010 + 0.004*ductClick + 0.00035*speedKmh',
    biteMult: '0.82 @<200C, 1.00 @350-650C, 0.88 @750C, 0.72 @850C+ (fade), smoothstep between',
    padWear: 'ACC LAST READINGS pad/disc wear %; brakes change = endurance >12h only',
    wetBiteMult: 0.92, // first application after straight in rain [GAP-EST]
  },
  engineBraking: { range:[0,10], default:'mid', note:'where fitted, not ACC GT3; Ctrl+4 SF15-T' },
};
```

## 7. Assists — thresholds, levels, presets, server caps, ideal line
Sources: `assists.md` §2–7; `assists-levels-deep.md` §1–10
([ABS file](https://wiki.acmods.cn/en/car/physics/brakes.html),
[TC file](https://wiki.acmods.cn/en/car/physics/traction-control.html),
[ACC levels](https://configuracion.patagoniasimracing.cl/en/setups/acc),
[EVO assists](https://evoforge.fr/en/guides/assetto-corsa-evo-driving-assists/)).

```js
const ASSISTS = {
  // session policy: ABS/TC 'off'|'factory'|'on' (server 0/1/2), default 'factory'
  // car clicks: ACC ABS 1-12 / TC1 1-8 higher=stronger (+0=off); EVO binds 1-10; AC1 per-car, TC higher=WEAKER
  abs: { slipLimitWeak:0.20, slipLimitStrong:0.08, rateHz:250, gateBrake:0.015, gateSpeedKmh:5,
         hysteresis:0.02, dump:'3% over limit -> ~50% release, 15% over -> full (CSP example)',
         responseS:0.01, latGScaleExample:'x0.5 allowed slip at +/-1.2g (CSP example)' },
  tc:  { slipLimitWeak:0.16, slipLimitStrong:0.05, typicalLimit:0.08, rateHz:100, // examples 80-150
         minSpeedKmh:28, // examples 25-30; inactive below = launch/hairpin spin possible
         cut:'torque *= clamp(1-(kappa-limit)*8, 0.15, 1)', attackMs:20, releaseMs:[120,200], // TC2 scales release
         tc2:{min:0, maxDefault:8, higher:'smoother cut'} },
  stabilityPct: { range:[0,100], stepAC1:10, stepEVO:5,
    model:'yawErr=yawRate-steer*speed/wheelbase/(1+(speed/25)^2); if |rearSlip|>6deg or |yawErr|>0.15rad/s: corrective yaw torque -k*(pct/100)*yawErr + throttle scale 1-0.5*(pct/100)*excess [EST]',
    targets:'100% prevents power spin, 50% catches >~12deg, fade <15km/h [EST]' },
  autoGear: { antiHuntMs:300, slipInhibitKappa:0.25, kickdown:'throttle>0.9 && rpm<0.45*redline',
              downshift:'predicted rpm in lower gear < redline-500', liveKey:'Ctrl+G' },
  autoClutch: { disengageMs:80, reengageMs:[150,300], model:'S-curve vs rpm window; forced DCT/sequential' },
  autoBlip: { pulseMs:[150,250], peakThrottle:[0.6,1.0], downshiftOnly:true, forcedElectronic:true },
  escClicksEVO: [1,10], ecuMap: 'per-car list, 1=full power, higher=eco/wet, do not hard-code max',
  session: { mechDamagePct:[0,100], visualDamage:true, fuelRate:'off/1x (server % 100=real)',
             tyreWearX:[0,3], blankets:'off/on', slipstreamX:[1,5], penalties:'off/on default on' },
  liveKeys: { abs:'Ctrl+A', tc:'Ctrl+T (Shift=back)', autoGear:'Ctrl+G', idealLine:'Ctrl+I' },
  hudLamp: 'flash only while cut/dump >5%; toast on level change; greyed if server-forbidden',
  serverCaps: { ABS_ALLOWED:[0,1,2], TC_ALLOWED:[0,1,2], STABILITY_ALLOWED:[0,1], AUTOCLUTCH_ALLOWED:[0,1],
                DAMAGE_MULTIPLIER:[0,100], FUEL_RATE:'%', TYRE_WEAR_RATE:'%', TYRE_BLANKETS_ALLOWED:[0,1],
                defaults:{abs:1, tc:1, stability:0, rates:100} },
  evoRows: ['autoGear','autoClutch','autoClutchStart','autoBlip','autoPitLimiter','manualEngineStart',
            'headlights','wipers','stability','standingStart','idealLine'], // each off|on|free
};
const ASSIST_PRESETS = { // core sourced; [EST] cells = inferred, assists.md dagger cells
  gamer:{autoGear:true, autoClutch:true, autoBlip:true, idealLine:true,  abs:'on',      tc:'on',      stability:100, mechDamage:0,   fuelRate:0, tyreWear:0, blankets:true},
  racer:{autoGear:false,autoClutch:true, autoBlip:true, idealLine:true,  abs:'factory', tc:'factory', stability:50,  mechDamage:50,  fuelRate:1, tyreWear:1, blankets:true},  // mechDamage [EST]
  pro:  {autoGear:false,autoClutch:false,autoBlip:false,idealLine:false, abs:'factory', tc:'factory', stability:0,   mechDamage:100, fuelRate:1, tyreWear:1, blankets:false}, // blankets [EST]
  // any manual edit -> 'custom'; server caps applied last; default new player Racer, league Pro
};
const IDEAL_LINE = { // AC1 static baked ribbon; dynamic recolour = labelled enhancement only
  widthM:1.8, alpha:0.55, raiseM:0.03, fadeM:250, resampleM:2,
  colours:{ green:'a<=0 full throttle', yellow:'0-0.3g lift', orange:'0.3-0.7g', red:'>0.7g braking' },
  build:'vIdeal=sqrt(mu*g/curvature); backward pass v[i]=min(v[i],sqrt(v[i+1]^2+2*aBrake*ds))',
};
```

## 8. Setup ranges & defaults
Sources: `setup-tuning.md` §2–4; `setup-screens-deep.md` §3–5 (V=verified, T=typical span, E=estimated;
per-car schema `{tab,option,unit,min,max,step|list,defaultSafe,defaultAggressive,classes[]}`).
Tabs ACC: TYRES·ELECTRONICS·FUEL & STRATEGY·MECHANICAL GRIP·DAMPERS·AERO.
Tabs AC1 (car subset): GEARS·TYRES·FUEL·ELECTRONICS·AERO·ALIGNMENT·DAMPERS·DRIVETRAIN·GENERIC·
SUSPENSIONS·SUSPENSION ADV.·PITSTOP STRATEGY. Presets Safe/Aggressive/Wet/Default + named save/load.
Tuning order: pressures → aero/height/rake → springs/ARB → alignment → dampers → diff/brakes/gearing → electronics.

```js
const SETUP_RANGES = { // [min,max,step] typical span; clamp per car
  coldPressurePsi: { ac1:[15,45,1], acc:[20.3,35.0,0.1] },
  camberFdeg:[-4.5,-0.3,0.1], camberRdeg:[-4.0,-0.2,0.1], // drift F to -7; ACC F -4.0..-2.5 R -3.2..-1.8
  toeFdeg:[-0.30,0.20,0.01], toeRdeg:[-0.10,0.40,0.01],    // -=out front, +=in rear
  casterDeg: { ac1:'not adjustable, data 5-12', acc:'list ~5-16, typ 10.5 safe / 12.0 aggr' },
  steerRatio: { acc:[10,16,1], default:13 },
  springRateNm: { road:[20000,80000], gt:[90000,260000], ow:[60000,200000], step:'1-5k/list' },
  rideHeightMm: { gtF:[50,70], gtR:[55,90], road:[90,160], owF:[25,45], owR:[40,70], step:1 },
  arb: { ac1Nm:{road:[0,30000], gt:[0,120000], owF:[0,85000]}, accClicks:{gt3:[0,6], gt4:[0,3]} },
  bumpstopRate: { acc:[250,2500], typ:[300,1000], defaultF:600, defaultR:700 },
  bumpstopRangeMm: [0,40], // typ 10-30, default F20 R25
  dampers: { ac1SlowBumpNsM:[1000,12000], ac1SlowReboundNsM:[1500,16000],
             accClicks:[0,20], typ:{bump:[5,11], fastBump:[4,8], rebound:[8,14], fastRebound:[6,14]} },
  rearWing: { gtClicks:[0,12], owDeg:[0,30], monzaClicks:[0,3], highDfClicks:[8,12] },
  splitterClicks:[0,5], brakeDuctClicks:[0,6],
  gearRatios:'per-car list ~3.1->0.8', finalDrive:[3.0,5.5], // step ~0.05-0.1/list
  diffPowerPct:[0,100], diffCoastPct:[0,100], diffPreloadNm:[0,300], // ACC: preload only, typ 50-200 step 10
  brakeBiasPct:[47,68], brakePowerPct:[80,100],
  tcLevel:'per-car 0-8/11/12', absLevel:'per-car 0-10/12', ecuMap:'per-car list',
  fuelL:[1,'tank'], telemetryLaps:[0,50],
  tyreSetAllocation:{ sprint:5, h3:6, h6:9, h24:'inf' },
};
const SETUP_DEFAULTS = { // cold->hot psi, camber F/R, toe F/R, wing F/R, TC/ABS, bias%, fuelL
  road:        { psi:[30,32],   camber:[-1.5,-1.3], toe:[-0.02,0.10], wing:[null,null], tcAbs:[4,4], bias:62,   fuel:20 },
  gt4:         { psi:[24.8,26.5],camber:[-3.2,-2.4],toe:[-0.06,0.15], wing:[0,4],       tcAbs:[4,4], bias:58,   fuel:30 },
  gt3Safe:     { psi:[25.0,26.5],camber:[-3.3,-2.4],toe:[-0.04,0.15], wing:[0,8],       tcAbs:[5,5], bias:58,   fuel:60 },
  gt3Aggressive:{psi:[24.6,26.5],camber:[-3.8,-2.9],toe:[-0.08,0.10], wing:[0,5],       tcAbs:[3,3], bias:56.5, fuel:60 },
  wetGT:       { psi:[27,30.5], camber:[-3.0,-2.2], toe:[-0.02,0.15], wing:[0,9],       tcAbs:[6,6], bias:58,   fuel:60 },
  formula:     { psi:[21,23.5], camber:[-3.8,-1.8], toe:[-0.05,0.15], wing:['mid','mid'],tcAbs:[null,null], bias:56, fuel:30 },
  drift:       { psi:[28,32],   camber:[-5.5,-1.0], toe:[-0.15,-0.05],wing:[null,'low'],tcAbs:[0,2], bias:60,   fuel:20 },
  // springs GT F~150k R~160k N/m; ARB ACC F4 R2 safe / F4-5 R3 aggr; dampers bump F7R8 fastBump5-6 rebound F10R11 fastReb8-10
  // diff GT power 25-60% coast 30-50% preload ACC 100 safe/110 aggr; ride GT 56/64 AC1, ACC safe ex 62/80 aggr 53/62
};
```

## 9. Damage & repair
Sources: `damage-fuel-ers-deep.md` §1–2; `ffb-damage-fuel.md` §2.
State: `BODY_DAMAGE[4]` = max collision km/h per side (not %); `SUSP_DAMAGE[4]` 0–1; `GEARBOX_DAMAGE` 0–1;
`ENGINE_LIFE` 1000→0; aero element 0–1 drag/DF separately, direction 1=F 2=R 3=L 4=R; session slider 0–100%.
Engine exact examples: Celica limiter 7500/thr 7750/K=1, boost thr 1.70/K=5; other 6600/7000/K=0.5, turbo 1.2/K=30;
Automation thr 9200/K=1, turbo 2.0/K=5. Visual: `MIN_SPEED/FULL_SPEED` km/h per loose part (hood fix 60/150),
CSP bonnet full @40 km/h (lift 0.04 m centre/0.02 end/+0.06 long), `GLASS_THRESHOLD=0.99` disables cracking.
No detachment/fire/wheel loss. ACC full service ≈30 s + 50 km/h pit lane; no exact ACC s/% table.

```js
const DAMAGE = {
  sessionPct:[0,100], default:100, // 0 = none incl visuals
  impact: 'zone += ((dvKmh-8)/70)**1.5 * damagePct/100, cap 1; 20kmh->8% 40->31% 60->64% 80->100% [EST]',
  wheelFirstSuspMult: 1.5,
  aeroDamageGain: { road:0.2, gt:0.2, gt2:0.6, formula:1.0 }, // [EST] C17
  effects: { // [EST] at zone damage 0/.25/.5/.75/1, aero rows x aeroDamageGain
    frontDf:[1,.89,.78,.66,.55], rearDf:[1,.88,.75,.63,.50], drag:[1,1.06,1.13,1.19,1.25],
    cornerGrip:[1,.95,.90,.85,.80], toeOffsetDeg:[0,.4,.8,1.1,1.5], enginePower:[1,1,.97,.85,.55] },
  susp: 'toe/camber offset 1.5deg*susp; pull prop. front asymmetry; >0.85 severe vibration+pull',
  engine: { life:1000, rpmThr:'limiter+250', rpmK:1, turboThr:'maxBoost+0.1', turboK:5,
            formula:'life -= max(0,rpm-thr)*rpmK*dt + max(0,boost-thr)*turboK*dt, x engineDamageScale',
            engineDamageScale:0.1, // [EST] C18; 1.0 literal = +1000rpm kills in 1.0s at K=1
            power:'x1.00 above 500 life -> x0.55 at 0 [EST]', smokeBelow:300, deadAt:0 },
  gearbox: { badShiftRpmMismatch:1500, perBadShift:0.04, missedShiftAbove:0.7, missedProb:0.20, stuckAt:1.0 },
  visual: { scratchAlpha:'body zone', glassCrackFrontAbove:0.5, hoodFlapDeg:'6*bodyF + speed wobble',
            headlightOutFrontAbove:0.7, dirtOffroad:true, detach:false },
  hud: { yellowAbove:0.25, orangeAbove:0.50, redAbove:0.75 }, // C19
  repairSec: { bodyPer10Pct:20, suspPer10Pct:30, enginePer10Pct:2, tyreEach:10, fuelPerL:0.1, // variant fuel 0.2, tyre 9/body15/susp16 mod
               total:'sum of selected [EST sequential]', suspAlsoFixesBody:true, // AC1 v1.12, toggle EVO
               accBaseServiceS:30 }, // tyres+fuel+driver; repairs/brakes extra
};
```

## 10. Fuel — corrected K
Sources: `damage-fuel-ers-deep.md` §3 (correction C1); `ffb-damage-fuel.md` §3
([Cup telemetry](https://www.overtake.gg/threads/kunos-explain-porsche-911-gt3-cup-real-life-correlation.131344/)).
Model exact form: `burn L/s = rpm × gas × CONSUMPTION / 1000`. Documented K: 0.00145 (50 L tank),
0.00167 (70 L), 0.0044 (120 L GT). Full-throttle: K=0.00145→33.9 L/h @6500; 0.00167→39.1; 0.0044→102.9
(126.7 @8000). AI sizing separate `fuel_cons.ini KM_PER_LITER` (e.g. 0.604527, fallback ~3.0 km/L).
CSP alt: thermal efficiency ≈0.35, fuel LHV 43 MJ/kg. `FUEL_LIGHT_MIN_LITERS` example 7.
Measured GT3 ≈0.50 L/km: Cup Imola 2.42 L/4.91 km, Mugello 2.47/5.25, Monza 2.90/5.79.

```js
const FUEL = {
  burnLps: 'rpm * gas * K / 1000 * fuelMult',
  K: { road:0.00145, roadV8:0.00167, gtDocumented:0.0044,
       gt3Calibrated:[0.0042,0.0061], // 0.0042 @avg rpm*gas 6300, 0.0061 @4500, for 2.9L/105s lap. NOT 0.0016 (C1)
       historicTurbo:0.0035 },        // [EST] from ffb replicate; Indy95 outlier ~11 L/lap
  calibrateK: 'K = targetLperLap*1000 / (lapS * avgRpmGas) — calibrate per car, never copy blind',
  classes: { // burn L/lap (4-6km), tank L, stint laps @mid
    gt3:{burn:[2.8,3.5], tank:120, stint:40}, gt4:{burn:[2.2,2.8], tank:110, stint:44},
    gt2:{burn:[3.0,3.8], tank:110, stint:32}, gte:{burn:[2.8,3.5], tank:100, stint:34},
    lmp:{burn:[3.5,5.5], tank:75,  stint:19}, formula:{burn:[1.5,2.5], tank:110, stint:50},
    tcr:{burn:[1.8,3.5], tank:90,  stint:36}, road:{burn:[1.5,3.0], tank:60, stint:27} },
  // tank ranges: GT3 100-120 (ACC 114-132), GT4 ACC 85-127, GT2 110-120, LMP 75-90, road 50-70
  kgPerL:0.74, lapCostPer10kgS:[0.03,0.05],
  strategy:'load = ceil(raceS/lapS)*LperLap + 1-2 lap margin; ACC auto-fill omits formation lap',
  workedExample:'45min @1:44, 2.90L/lap -> 26 laps=75.4L, +2 margin = 82L',
  hud:'litres + L/lap rolling (3-5 laps) + laps left; -- until lap1; amber <3 laps, red <1 [EST thresholds]',
  lowLightL:'max(5, 2 laps)', sputterBelowL:0.5, cutAtL:0, refuelSecPerL:0.1,
  sessionMult:'off/1x player; server FUEL_RATE % (0 none, 100 real, >100 faster)',
};
```

## 11. ERS / KERS / DRS
Sources: `damage-fuel-ers-deep.md` §4–5 (SF15-T [Kunos guide](https://www.assettocorsa.net/forum/index.php?threads/the-ferrari-sf15-t-power-unit-driving-advice.34454/),
[ers.ini schema](https://docs.librecorsa.org/modding/)); EVO SF-25 separate, do not mix.
`ers.ini` fields: `[KINETIC]/[FRONT_MOTORS] CHARGE_K, TORQUE_CURVE, COAST_CURVE, DISCHARGE_TIME ms,
HAS_BUTTON_OVERRIDE, MAX_KJ_PER_LAP, DEFAULT_CONTROLLER, BRAKE_REAR_CORRECTION; [HEAT] CHARGE_K, TORQUE_PERC`.
Examples: road hybrid DISCHARGE_TIME=86400000 ms (unlimited), MAX_KJ_PER_LAP=9999999; front motor 792000 ms.
Battery = fraction; pit limiter cuts deploy; pit stop recharges full; SoC ≠ per-lap allowance, HUD shows both.
Pre-2014 KERS 60 kW/400 kJ and LaFerrari/P1/918/LMP1 exact values **not obtained** — do not assert.

```js
const ERS_F1 = { // SF15-T exact unless [EST]
  iceHp:600, mgukKw:120, mgukHp:160, deployCapMJperLap:4.0, regenCapMJperLap:2.0,
  fullDeploySperLap:33.3, fullRegenSperLap:16.7, // 4000/120, 2000/120 [CALC]
  batteryUsableMJ:4.0, startSoC:{quali:1.0, race:0.8}, // [EST] not in AC1 guide
  profiles:{ charge:{deploy:[0,0.2],regen:1.0}, low:{deploy:0.4,regen:0.8}, medium:{deploy:0.6,regen:0.6},
             high:{deploy:0.8,regen:0.4}, hotlap:{deployGearLE2:1.0, deployGearGT2:0.7, regen:0}, // hotlap exact
             kersHold:{deploy:1.0, regen:0, mguhMotor:true} }, // profile % [EST] except hotlap/kers
  controls:{ 'Ctrl+1':'regen 0-100% 10 steps', 'Ctrl+2':'deploy profile', 'Ctrl+3':'MGU-H mode', 'Ctrl+4':'engine braking' },
  regen:'min(120, rearBrakeTorque*wheelOmega*CHARGE_K*regenPct), capped 2MJ/lap + SoC<=1; deploy capped 4MJ/lap, fade final 2% SoC [EST]',
  hud:'SoC green>50 yellow>20 red<20, blue deploying, green charging, red tick = lap allowance left',
};
const DRS = {
  zones:'authored per track {detection_s, activation_s, end_s} normalised spline [EST schema]; AC1 zone coords not obtained',
  practiceQuali:'free in zone (EVO: session underway + dry)', race:'gap <1.0s at detection, armed after leader lap1 (EVO)',
  closeOn:['brake','throttle lift','pit limiter','zone end'], wet:'disabled (EVO dry-only toggle)',
  effect:{ rearDfMult:0.62, dragMult:0.90, openS:0.25, closeS:0.15 }, // [EST] §5
  hud:{ unavailable:'dark', available:'yellow/white LED', open:'blue/2nd LED' }, autoDrsAssist:true, // EVO option
};
```

## 12. AI strength / aggression / variation
Sources: `ai-grip-presets-deep.md` §1–4 ([Verve anchors](https://www.overtake.gg/downloads/verve-racing.86761/),
[ACC guide](https://solox.gg/acc-ai-difficulty-settings/)). No Kunos strength→lap formula; table = calibration `[EST]`.
Strength scales corner speed/braking/throttle on fast-lane spline — not top-speed cap, not rubber-banding.
Aggression = wheel-to-wheel thresholds only, clean-air pace unchanged. Opponents ≤ pit boxes−1.
Console 6 named levels have no published % equivalents — do not invent. Mods to 110% strength/105% aggression.

```js
const AI = {
  strengthRange:[80,100], default:94, aggressionRange:[0,100], defaultAggressionAC:50, defaultAggressionACC:90,
  presets:{ easy:88, medium:94, hard:98, alien:100 }, // exact event values; some events lock 98
  canonicalCombo:{ strength:94, aggression:50, variation:5 },
  lapDeltaPct:{ 70:11.0, 75:9.0, 80:7.0, 85:4.6, 88:3.6, 90:2.7, 92:2.0, 94:1.5, 96:0.95, 98:0.55, 100:0 }, // [EST]
  rule:'1pt ~0.27-0.35% lap in 90-100 (~0.3s/100s lap); below 85 cost/pt ~doubles',
  retune:'pole by >1s -> +3; tenths -> +1-2; mid-grid correct; last by >1s -> -3; judge on quali',
  aggressionBands:{ acAvoid:[0,30], acRecommended:[40,60], acRough:[70,100],
                    accAvoid:[0,69], accLearning:[80,90], accRecommended:[90,100] },
  accCombos:[{skill:[80,85],aggr:[80,90]},{skill:[86,90],aggr:[90,95]},{skill:[91,95],aggr:[95,100]},{skill:[96,100],aggr:100}],
  acCombos:[{s:88,a:40,v:5},{s:94,a:50,v:5},{s:[97,98],a:[60,85],v:[2,5]},{s:100,a:85,v:[0,2]}],
  variation:'explicit min-max per driver (CM form), default strength-5..strength, typical 5 (C9)',
  qualiPaceBonusPct:0.3, lapNoiseSigmaPct:'0.15 @100 -> 0.6 @80', // [EST]
  mistakes:'prop. (100-skill)+pressure [EST]',
};
```

## 13. Track grip presets & evolution
Sources: `ai-grip-presets-deep.md` §5; `weather-time-grip.md` §2.4,§3.3.
Semantics exact: start % at green, randomness ±% rolled once, lap-gain = cumulative laps all cars per +1%
(cap 100), transfer = % of gained grip to next session. Grip % multiplies μ uniformly (vanilla AC).

```js
const GRIP_PRESETS = { // current table wins (C8): start, randomness, transfer, lapGain
  dusty:  { start:86,  rand:1, transfer:50,  lapGain:30 },
  old:    { start:89,  rand:3, transfer:80,  lapGain:50 },
  slow:   { start:96,  rand:1, transfer:80,  lapGain:300 },
  green:  { start:95,  rand:2, transfer:90,  lapGain:132 },
  fast:   { start:98,  rand:2, transfer:80,  lapGain:700 },
  optimum:{ start:100, rand:0, transfer:100, lapGain:1 },
  // evolution: grip=min(100, start±rand + cumulativeLaps/lapGain); nextStart=start+transfer%*(end-start)
  // worked: Green 660 cum. laps 95->100, transfer90 -> race 99.5; Dusty 200 laps ->92.7, Green->96.5, Fast->98.3
  lapDelta100s:{ 98:[0.3,0.6], 96:[0.7,1.2], 95:[1.0,1.6], 89:[2.5,4.0], 86:[3.5,5.5] }, // [EST] seconds
  accLabels:['GREEN','FAST','OPTIMUM','GREASY','DAMP','WET','FLOODED'], // spatial rubber/marbles/wetness, no %
  weekendRubber:{ fri:0.2, sat:0.6, sun:0.9 }, // [EST] initial rubber01
  surfaceField:'128 longitudinal x 3 lateral (line/off/kerb) rubber/wetness/marbles [EST resolution]',
};
```

## 14. Weather / time
Sources: `ai-grip-presets-deep.md` §6; `weather-time-grip.md` §2–3,Replicate.
AC vanilla: 7 static skies, zero grip effect, no rain/night, temps constant in-session.
ACC: continuous cloud/rain/randomness, track temp simulated, surface evolution in real time
(not sped by timeMultiplier), forecast now/+10/+30 min, `simracerWeatherConditions=1` caps rain/wetness ~2/3.

```js
const WEATHER = {
  acSkies:['1_heavy_fog','2_light_fog','3_clear','4_mid_clear','5_light_clouds','6_mid_clouds','7_heavy_clouds'],
  acTime:{ hours:[8,18], stepMin:30, speedMult:[1,360], sunAngleDefault:48 },
  acTemps:{ ambientRangeC:[10,36], ambientDefault:26, roadOffsetDefault:11, variation:1, // C12
            formula:'ambient=BASE±VAR; road=ambient+ROAD_OFFSET±VAR_ROAD (offset may be negative)' },
  acWind:{ speed:[3,15], speedMax:40, dirDeg:30, dirVar:15 }, // 0=N 90=E, direction wind points toward
  accInputs:{ cloudLevel:[0,1,0.1], rain:[0,1,0.1], randomness:[0,7], hourOfDay:[0,23],
              dayOfWeekend:{1:'Fri',2:'Sat',3:'Sun'}, timeMultiplier:[0,24], simracerCap:0.667 },
  rainBands:{ dry:0, light:0.2, rain:0.5, heavy:0.7, veryHeavy:1.0 },
  accRecipes:{ // exact cloud/rain/randomness; ambient [EST] suggestion
    guaranteedSunny:{cloud:[0,0.4],rain:0,rand:[1,3],amb:26}, overcastDry:{cloud:[0.6,1],rain:0,rand:[1,3],amb:20},
    anythingCanHappen:{cloud:[0.25,0.35],rain:0.2,rand:[5,7],amb:22}, overcastPossibleRain:{cloud:[0.6,0.9],rain:0,rand:[4,7],amb:20},
    lightMedRain:{cloud:[0.6,0.8],rain:[0.1,0.3],rand:[1,3],amb:18}, medHeavyRain:{cloud:[0.6,1],rain:[0.45,0.8],rand:[1,3],amb:16} },
  webPresets:{ // [EST] design mapping, AC skies have no published cloud/fog numbers
    heavyFog:{cloud:.9,rain:0,fog:1.0,sun:.25,ambOff:-4,roadOff:1}, lightFog:{cloud:.6,rain:0,fog:.45,sun:.55,ambOff:-2,roadOff:3},
    clear:{cloud:.05,rain:0,fog:.02,sun:1.0,ambOff:0,roadOff:11}, midClear:{cloud:.25,rain:0,fog:.02,sun:.9,ambOff:-1,roadOff:9},
    lightClouds:{cloud:.45,rain:0,fog:.03,sun:.75,ambOff:-1,roadOff:7}, midClouds:{cloud:.7,rain:0,fog:.04,sun:.55,ambOff:-2,roadOff:5},
    heavyClouds:{cloud:.95,rain:0,fog:.06,sun:.35,ambOff:-3,roadOff:3},
    lightRain:{cloud:.75,rain:.2,fog:.10,sun:.35,ambOff:-4,roadOff:2}, heavyRain:{cloud:1,rain:.7,fog:.18,sun:.2,ambOff:-6,roadOff:1} },
  derived:'ambientC=mean+diurnal(hour)-4*cloud; trackC=ambient+sunHeat(hour,cloud)*(1-0.8*wetness) [EST]',
  evolution:'cloud/rain random-walk to baseline, variance prop. randomness, rain gated cloud>0.5, transitions 3-15min [EST]',
  headlightsAuto:'on <06:30, >18:30, or rain [EST]',
};
```

## 15. FFB / rumble
Sources: `ffb-damage-fuel.md` §1,Replicate; `tyre-model.md` §2 (aligning torque).
AC FFB core = physics steering torque (front aligning torque via geometry/per-car FFMULT);
Kerb canned, Road/Slip physics-baseline + slider adds % (C28), ABS pulse.
Tuning: clipping <~5% of lap; lower gain 5% steps if bar holds red; per-car trim numpad +/−.
Gyro `ENABLE_GYRO=1` for DD oscillation; rotation driver max 900/1080°, per-car soft lock.

```js
const FFB = {
  settings:{ gainPct:[0,100], filterPct:[0,100], minForcePct:[0,20],
             kerbPct:[0,100], roadPct:[0,100], slipPct:[0,100], absPct:[0,100],
             enhancedUndersteer:false, halfUpdateRate:false, invert:false,
             steerGamma:1.0, steerFilter:0, speedSens:0 },
  consensus:{ gain:'gear/belt 80-100%, DD ~50% @8Nm, 70-80% @5Nm, scale prop. 1/peakNm',
              filter:0, minForce:'DD 0, belt ~5, gear 5-12 (G29 start 8)' },
  presets:{ // gain, filter/min, kerb/road/slip/abs
    fanatecDD:{gain:50,filter:0,min:0,effects:[0,0,0,0],gyro:true},
    fanatecCSW:{gain:65,filter:0,min:0,effects:[0,0,0,0]},
    fanatecCSLElite:{gain:75,filter:0,min:0,effects:[0,0,0,0]},
    logitechG29:{gain:100,filter:0,min:8,effects:[20,15,0,20]}, // alt gain 50-70 anti-clip; Koponen 30/23/0/25
    thrustmasterT300:{gain:100,filter:0,min:5,effects:[10,0,0,10]},
    thrustmasterT248:{gain:100,filter:0,min:2,effects:[15,8,0,10]},
    asetek27Nm:{gain:34,effects:[8,0,18,8]}, moza:{gain:[60,90],effects:[15,15,10,0]},
    logitechRS50:{gain:100,effects:[40,50,14,21],enhancedUndersteer:true},
    ddFormula:'gain = targetNm/peakNm; road cornering ~6-7Nm (6.5/50=13%)' },
  webWheelDefault:{ gain:70, filter:0, min:5, effects:[10,0,0,10], gyroDamping:'prop. speed [EST]' },
  feel:'torque builds with front lat load, lightens past peak alpha, kicks on oversteer catch, kerb thump, ABS buzz',
};
const RUMBLE = { // gamepad dual-rumble, strong=low-freq weak=high-freq, 20-30Hz [EST values, ffb replicate]
  settings:{ gainPct:80, kerb:40, road:20, slip:30, abs:40, enhancedUndersteer:true, deadzoneLift:0.08 },
  baseLoad:'weak=clamp(|frontSlip*frontLoad| norm,0,0.35); drop 50% in 100ms when front slip>peak',
  kerb:'weak pulse 0.5-0.8, 30-60ms bursts 12-18Hz, prop. speed cap >150km/h',
  road:'weak noise 0.05-0.15 prop. speed*roughness; grass/gravel 0.4-0.7 strong+weak 8-12Hz',
  slip:'strong 0.3-0.6 prop. rear slip excess', abs:'weak square 0.4 @10Hz', wheelspin:'weak 0.25 @15Hz',
  collision:'strong=clamp(dvKmh/60,0.2,1), durMs=min(500,120+4*dvKmh), weak=0.6*strong; scrape weak 0.3',
};
```

## 16. Start lights / pit limiter / penalties
Sources in physics recon: penalties Off/On default On, track-cut gas-cut (`assists.md` §2);
pit limiter = car system/driver button, EVO auto-pit-limiter assist row, cuts ERS deploy + closes DRS
(`assists-levels-deep.md` §2.4, `damage-fuel-ers-deep.md` §4–5); ACC pit lane 50 km/h (§9).
**Start-light sequence, jump-start, penalty durations: absent — `[GAP-EST]` below, verify vs modes/hud recon.**

```js
const START_PIT_PENALTIES = {
  pitLimiterKmh: 50, // ACC sourced; AC1 value [GAP-EST] same default, per-track override
  pitLimiter: { autoAssistRow:true, cutsErsDeploy:true, closesDrs:true,
                engage:'manual button or auto in pit lane (EVO row)', speedingToleranceKmh:2 }, // tolerance [GAP-EST]
  startLights: { // [GAP-EST] F1-style sequence, configurable per series
    reds:5, intervalS:1.0, holdRandomS:[0.2,3.0], lightsOut:'all reds off = go',
    jumpStart:'movement >0.5m or speed >2km/h before lights-out [GAP-EST]',
    formationLap:'optional; fuel auto-fill omits it (sourced trap, §10)' },
  penalties: { // toggle sourced; durations [GAP-EST]
    enabledDefault:true,
    trackCut:{ mode:'gas-cut', gasCutS:[2,5], invalidLapQuali:true, warningsBeforePenalty:3 },
    speedingPitLane:{ penalty:'driveThrough', repeat:'stopGo10s' },
    jumpStart:{ penalty:'driveThrough' }, // or +5s [GAP-EST]
    collision:{ penalty:'none in AC1 clone default; server option time penalty' },
    ignoringBlueFlag:{ warnings:3, penalty:'driveThrough' },
    driveThrough:'enter pit lane at limiter, no stop', stopGoS:[5,10,30] },
  flags:'yellow/blue/white/black etc. — see hud recon, no numbers in physics recon [GAP]',
};
```

## 17. Gaps — do not present as exact, verify before shipping
- Kunos `WEAR_CURVE` / `PERFORMANCE_CURVE` LUT points, most per-car `PRESSURE_IDEAL`, per-car ABS/TC LUTs: encrypted/unpublished.
- ACC exact repair s/%, AC1 `drs.ini` zone coords + DRS coefficients, aero-damage zone gains, body-% definition,
  sequential-vs-parallel repair, engine-K internal scaling, hybrid `ers.ini` per car, SF15-T battery MJ/profile tables.
- EVO preset row values; AC1 Gamer/Racer † cells; stability-% yaw model; ACC internal slip targets.
- AC console AI % equivalents; stock variation sign; AC weather.ini fog/sun/cloud numbers; ACC named weather presets internals.
- `[GAP-EST]` invented here: surface μ table §4, aero CdA/ClA + tow/dirty-air §5, brake thermal §6,
  start lights/penalty durations §16. Replace from tracks/hud/modes recon or playtest calibration.
- Failed searches in source files were HTTP 429 rate limits, recorded not retried — retry as fresh batch.

## 18. Acceptance tests (numbers build must hit)
```js
const ACCEPTANCE = [
  'Tyre: lat force peaks 7-8deg slick / 5.5 formula, 0.85-0.92x in big slide; long peaks kappa ~0.11, 0.76x locked',
  'Load: doubling Fz at LS 0.75 gives mu x0.84 (axle grip loss on transfer)',
  'Pressure: GT3 cold 25.0 -> hot ~26.5 in 2-4 laps; green band pIdeal 95-105%',
  'Temp: core 80-90C ACC DHF, surface flashes 50-120C; IMO spread warn >15C',
  'Wear: ACC rear tread 3.00->~2.83mm in 4 laps; GT3 Soft dead in quali-length run, Hard plateaus',
  'Fuel: GT3 K calibrated -> 2.9L per ~105s Monza-like lap (NOT 0.8L: C1 regression test)',
  'ABS: no lockup >5km/h, lamp only while dumping; TC inactive <25-30km/h, launch spin possible',
  'AI: 94% ~+1.5% lap vs 100%, 88% ~+3.6%, 80% ~+7%; aggression changes racecraft not clean pace',
  'Grip: Green 95% ~+1.0-1.6s/100s lap vs Optimum; 660 cum laps Green->100, transfer90 -> 99.5 next session',
  'Damage: 40km/h hit ~31% zone; body 50% repair +100s shown in pit menu; susp repair clears body (AC1)',
  'ERS: 120kW deploy, 4MJ/lap cap = 33.3s full power, regen cap 2MJ; DRS only <1.0s at detection in race',
  'FFB: torque lightens past front peak alpha; rumble kerb/ABS/slip cues distinct',
];
```
