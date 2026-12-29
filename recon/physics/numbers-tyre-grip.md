# Numbers — tyre / grip / surface (build-ready constants)

Consolidated from `tyre-model.md` (TM), `tyre-compounds-deep.md` (TCD), `weather-time-grip.md` (WTG).
Audited against `src/physics/tyres.js` + `src/physics/vehicle.js` (2026-12-30).
**Unmarked = exact/published** (Kunos/Aris, dumped `tyres.ini`, ACC 1.9 notes). **`[EST]` = WEB-AC
interpolation/calibration — never present as Kunos data.** Kunos `WEAR_CURVE`/`PERFORMANCE_CURVE`
LUT points and most per-car `PRESSURE_IDEAL` are encrypted/unpublished (TCD §5).
Traps: AC ≠ ACC (ACC DHF hot 26.0–27.0 psi universal; AC `PRESSURE_IDEAL` per car+compound,
29–38 psi examples). Raising μ alone ≠ slick — peak angle, flex, relaxation, falloff define feel (TM §1).
Units: μ dimensionless @Fz0, Fz N/tyre, temps °C core unless stated, pressure psi, α deg in tables / rad in code.

## 1. Compounds — master table (JS-ready, supersedes tyres.js `TYRE_COMPOUNDS`)

Temp windows + wear character exact (Aris); μ exact only where noted, else `[EST]` preserving
ordering US>SS>S>M>H>SM>ST>SV, ~0.05–0.08/step slicks, ~0.15 street→semi (TCD §1).
Anchors exact: street μ≈1.10, slick class ≈1.8, DTM Med 1.43/1.43, Huayra-type 1.51/1.48, F3 Med 1.78/1.78.
`wear` = grip fraction lost/lap @~5 km in-window `[EST]` (ACC rows: mm tread/lap, flagged).
`pIdeal` is a **family default only** — store per car+compound (exact overrides: DTM Med 29/static 23,
BMW M4 street 38, M4 semi 34, Huayra-type 32/static 23).

```js
export const TYRE_COMPOUNDS = [
 // id              muX   muY   Fz0  ls    fla° fall  tLo tHi  pCold pHot        pIdeal climb wear/lap lifeLaps  shape      // notes
 {id:'street90s',   muX:.95, muY:.93, Fz0:3200,ls:.84,fla:8.2,fall:.84,tLo:70, tHi:82, pCold:29, pHot:[30,33],pIdeal:32,  climb:3,  wear:.0015,life:[60,120],shape:'thermal'}, // all [EST]
 {id:'street',      muX:1.10,muY:1.08,Fz0:3400,ls:.82,fla:7.5,fall:.86,tLo:75, tHi:85, pCold:29, pHot:[30,33],pIdeal:32,  climb:3,  wear:.0015,life:[60,120],shape:'thermal'}, // muX,t exact; M4 pIdeal 38
 {id:'semislick',   muX:1.25,muY:1.23,Fz0:3400,ls:.80,fla:7.4,fall:.87,tLo:75, tHi:100,pCold:26, pHot:[28,30],pIdeal:29,  climb:3.5,wear:.0020,life:[40,80], shape:'linear'},  // t exact; M4 pIdeal 34
 {id:'gt3_hard',    muX:1.35,muY:1.36,Fz0:3200,ls:.78,fla:7.2,fall:.89,tLo:70, tHi:100,pCold:23, pHot:[26,28],pIdeal:27,  climb:4,  wear:.0008,life:[40,70], shape:'plateau'}, // t exact
 {id:'gt3_med',     muX:1.43,muY:1.44,Fz0:3200,ls:.76,fla:7.6,fall:.88,tLo:75, tHi:105,pCold:23, pHot:[26,28],pIdeal:27,  climb:4,  wear:.0030,life:[25,40], shape:'linear'},  // t exact, mu~DTM anchor
 {id:'gt3_soft',    muX:1.50,muY:1.51,Fz0:3200,ls:.76,fla:7.9,fall:.86,tLo:80, tHi:110,pCold:23, pHot:[26,28],pIdeal:27,  climb:4,  wear:.0085,life:[3,6],   shape:'linear'},  // t exact, wear VERY fast
 {id:'gt2_superhard',muX:1.36,muY:1.37,Fz0:3200,ls:.78,fla:7.2,fall:.90,tLo:80, tHi:100,pCold:23, pHot:[26,28],pIdeal:27,  climb:3.5,wear:.0007,life:[45,75], shape:'plateau'}, // t exact
 {id:'gt2_hard',    muX:1.39,muY:1.40,Fz0:3200,ls:.77,fla:7.3,fall:.89,tLo:80, tHi:100,pCold:23, pHot:[26,28],pIdeal:27,  climb:3.5,wear:.0010,life:[40,65], shape:'plateau'}, // t exact
 {id:'gt2_med',     muX:1.45,muY:1.46,Fz0:3200,ls:.76,fla:7.6,fall:.88,tLo:85, tHi:105,pCold:23, pHot:[26,28],pIdeal:27,  climb:3.5,wear:.0028,life:[30,50], shape:'linear'},  // DTM dump: mu 1.43/1.43, pIdeal 29, pStatic 23
 {id:'gt2_soft',    muX:1.51,muY:1.52,Fz0:3200,ls:.76,fla:7.9,fall:.86,tLo:90, tHi:105,pCold:23, pHot:[26,28],pIdeal:27,  climb:3.5,wear:.0050,life:[12,20], shape:'linear'},  // t exact
 {id:'gt2_supersoft',muX:1.55,muY:1.56,Fz0:3200,ls:.75,fla:8.0,fall:.85,tLo:90, tHi:105,pCold:23, pHot:[26,28],pIdeal:27,  climb:3.5,wear:.0100,life:[8,14],  shape:'cliff'},   // t exact
 {id:'hypercar',    muX:1.51,muY:1.48,Fz0:3468,ls:.75,fla:7.6,fall:.87,tLo:75, tHi:105,pCold:26, pHot:[29,32],pIdeal:32,  climb:4,  wear:.0035,life:[20,40], shape:'linear'},  // mu/Fz0/pIdeal exact-type, t [EST]
 {id:'vintage67',   muX:1.15,muY:1.18,Fz0:2600,ls:.85,fla:9.0,fall:.90,tLo:50, tHi:90, pCold:25, pHot:[26,30],pIdeal:28,  climb:3,  wear:.0015,life:[50,80], shape:'linear'},  // t exact (good cold)
 {id:'exos125',     muX:1.65,muY:1.70,Fz0:2600,ls:.62,fla:6.0,fall:.91,tLo:90, tHi:120,pCold:20, pHot:[21,24],pIdeal:22.5,climb:2.5,wear:.0020,life:[30,50], shape:'linear'},  // t exact
 {id:'exosS1_ss',   muX:1.75,muY:1.78,Fz0:2600,ls:.58,fla:5.8,fall:.90,tLo:85, tHi:110,pCold:20, pHot:[21,24],pIdeal:22.5,climb:2.5,wear:.0100,life:[7,10],  shape:'cliff'},   // t+life exact
 {id:'exosS1_s',    muX:1.70,muY:1.73,Fz0:2600,ls:.60,fla:5.7,fall:.91,tLo:105,tHi:125,pCold:20, pHot:[21,24],pIdeal:22.5,climb:2.5,wear:.0050,life:[15,20], shape:'linear'},  // t+life exact
 {id:'exosS1_m',    muX:1.65,muY:1.68,Fz0:2600,ls:.62,fla:5.6,fall:.92,tLo:90, tHi:115,pCold:20, pHot:[21,24],pIdeal:22.5,climb:2.5,wear:.0022,life:[35,60], shape:'linear'},  // t exact
 {id:'exosS1_h',    muX:1.58,muY:1.61,Fz0:2600,ls:.64,fla:5.5,fall:.92,tLo:110,tHi:135,pCold:20, pHot:[21,24],pIdeal:22.5,climb:2.5,wear:.0012,life:[45,70], shape:'plateau'}, // t exact: hardest = HOTTEST (formula)
 {id:'f3_med',      muX:1.78,muY:1.78,Fz0:1915,ls:.49,fla:6.5,fall:.92,tLo:85, tHi:115,pCold:20, pHot:[21,24],pIdeal:22.5,climb:2.5,wear:.0030,life:[20,35], shape:'linear'},  // mu/Fz0F/lsF exact; rear Fz0 2142 ls .60; t [EST]
 {id:'acc_dhf_dry', muX:1.45,muY:1.46,Fz0:3200,ls:.76,fla:7.6,fall:.88,tLo:80, tHi:90, pCold:25, pHot:[26.0,27.0],pIdeal:26.5,climb:1.7,wear:.0375,life:[35,46],shape:'linear',
   wearUnit:'mmPerLap',treadNewMm:3.0,treadDeadMm:1.5,tWork:[70,100],blanketC:65}, // p/t/tread exact, mu [EST]; NO soft/med/hard in ACC 1.9
 {id:'acc_dhf_wet', muX:.85, muY:.83, Fz0:3200,ls:.85,fla:8.5,fall:.90,tLo:40, tHi:70, pCold:28.8,pHot:[30.0,31.0],pIdeal:30.5,climb:1.5,wear:.0500,life:[25,40],shape:'linear',
   wearUnit:'mmPerLap',treadNewMm:3.0,treadDeadMm:1.5,blanketC:25,dryWearMult:4},   // p exact, mu/t [EST]; AC has no native wet (Exos excepted)
];
```
Wear-shape grip `[EST]`: `linear: 1-wear*laps*slipFactor`; `cliff|plateau: 1-0.35*sigmoid((laps-life[0])/2)`;
ACC: `treadMm -= wear*slipFactor/lap`, feedback ×1.5 below 2.0 mm, dead <1.5 mm, laps 1–2 scrub-in below peak.
ACC dry rate exact-ish: 0.0425 mm/lap rear / 0.0325 front (4-lap worked ex.) ⇒ 35 rear / 46 front laps to 1.5 mm (TCD §4).
Pit thresholds (CSP app): F1 wear<75%/grip<60%, GT3 wear<63%/grip<55%.

## 2. Slip curves, load sensitivity, combined slip

```js
const pacejka=(x,B,C,E)=>Math.sin(C*Math.atan(B*x-E*(B*x-Math.atan(B*x))));
export const PACEJKA_LAT ={B:10,C:1.6,E:-0.6}; // [EST] fit: peak 7.3°, 0.94@5°, 0.88@15°, floor→fall
export const PACEJKA_LONG={B:14,C:1.5,E:-0.3}; // [EST] fit: peak κ=0.111, 0.97@0.08, 0.99@0.14, 0.76@lock κ=1
// Per compound: B_lat = 10*7.3/flaDeg  (formula fla 5.5 ⇒ B=13.3; street 7.5 ⇒ 9.7; wet 8.5 ⇒ 8.6)
//               B_long: 14 slick, 11 street [EST], 9 wet [EST]  (peak κ dry 0.10–0.15 exact range)
// Lateral shape = max(|pacejka|, fall*tanh(|α|/α_peak))  // fall: 0.85–0.88 GT, 0.92 F3/formula (exact range)
// Load:  mu(Fz)=mu_ref*(Fz/Fz0)^(ls-1);  F_peak ∝ Fz^ls    // AC form, exact
//        ls exact examples: F3 0.49F/0.60R, DTM 0.764Y/0.781X, Huayra 0.746Y/0.809X; street ~0.80–0.82 [EST]
//        μ× at Fz/Fz0 = 0.5/1/1.5/2/3 → ls.75: 1.19/1/0.90/0.84/0.76;  ls.60: 1.32/1/0.85/0.76/0.64;  ls.49: 1.42/1/0.81/0.70/0.57
// Combined: (Fx/(muX*Fz))²+(Fy/(muY*Fz))² ≤ 1  // friction ellipse; 80% braking ⇒ 60% lateral left
export const ABS_SLIP_LIMIT=0.15;   // range 0.14–0.20
export const TC_SLIP_LIMIT=0.08;    // active >~25–30 km/h
export const RELAXATION_LENGTH_M={formula:0.046,gt:0.065,street:0.075}; // exact range 0.046–0.075; k=1-exp(-|vx|*dt/L)
export const CX_MULT={dragClassic:'<1.0',even:1.0,sporty:[1.04,1.08],raceSidewall:1.2}; // long↔lat distribution, exact examples
export const FLEX_GAIN={gt:[0.030,0.041],f3:0.19};       // FLEX 0.00045–0.00061 exact examples
export const CAMBER={gain:[0.097,0.132],dCamber0:[1.3,1.5],dCamber1:[-15,-13]}; // exact example ranges
export const SPEED_SENSITIVITY=0.0033;                   // μ loss w/ speed, exact ~0.0032–0.0034 (units per tyres.ini)
export const XMU=[0.22,0.27]; export const BRAKE_DX_MOD=[0,0.05]; export const RADIUS_ANGULAR_K=[0.02,0.044];
export const ROLLING_RESISTANCE={c0:12,c1:0.0005,slip:[5250,5510]}; // tyres.ini units; ≈Crr 0.012 asphalt [EST]
// Aligning torque [EST]: trail=0.035*exp(-(|α_eff|/0.10)²) m, Mz=-Fy*trail // peaks before Fy, collapses past fla ⇒ FFB lightens
```
Peak α exact: F1 ≈5.5°, street 7.2–7.6 F / 6.95–6.99 R, examples 7.51/7.91; racing generally 7–8°.
Fz0 exact: F3 1915F/2142R, DTM 2843, Huayra 3468, street ~3000–3700F/3600–4400R.
Physics step 240–333 Hz (AC telemetry 333 Hz).

## 3. Temperature & pressure multipliers

```js
// tempMult = plateau(Tcore,tLo,tHi) [EST shape, exact windows]: 1.00 in window,
//   ~0.90 at tLo-20, ~0.82 cold (<40 slick), ~0.92 at tHi+15, ~0.80 greasy at tHi+30;
//   smoothstep edges 25°C cold / 30°C hot; street falls faster hot, vintage slowest.
//   Generic slick knots (current tyres.js, keep as fallback): [-20,.62][0,.70][20,.78][40,.86]
//   [60,.94][75,.985][82,1][105,1][115,.96][125,.90][140,.82][170,.70][220,.60]
// pressMult = clamp(1 - 0.010*((psi-pIdeal)/1.5)**2, 0.86, 1)   // [EST]; ~1%/1.5psi², 1 psi ≈ tenths/lap ACC
//   green band = pIdeal*0.95..1.05 (±5% ≈ ±1.5 psi @30); setup edits COLD, judge HOT after 2–4 laps
//   psi_hot ≈ psiCold*(Tcore+273)/(Tamb+273);  correction ≈0.1 psi/°C ambient; +10°C track ⇒ +0.5–1.0 psi hot
//   pressure also moves stiffness/flex/RR/footprint: PRESSURE_SPRING_GAIN 9398 N/m/psi, FLEX_GAIN 0.5,
//   RR_GAIN 0.55, D_GAIN 0.004/psi (DTM exact; D_GAIN range 0.0005–0.004)
// Thermal state [EST rates, exact behaviour]: surface flashes 50→120°C+ in a lap, core 80–90 steady;
//   blankets 65–70°C core (ACC dry; wet start 25°C, hotlap 80); grain <~70°C, blister >~100°C (ACC DHF)
//   slipPower=|Fx*vx*κ|+|Fy*vx*tanα| W; dTsurf fast (τ~s), dTcore slow (τ~min); IMO spread ≤9°F/≤5°R, hard 15°
//   IMO [EST]: Tinner=Tcore+(-camberDeg*2.2)+toeScrub, Tmid=Tcore+(psi-pIdeal)*2.5, Touter=Tcore-|Fy|/Fz*6
export const THERMAL_INI={SURFACE_TRANSFER:0.018,PATCH_TRANSFER:0.00027,CORE_TRANSFER:[0.0013,0.0030],
  INTERNAL_CORE_TRANSFER:[0.0034,0.0072],FRICTION_K:[0.026,0.133],ROLLING_K:[0.19,0.29],
  COOL_FACTOR:[1.5,1.85],SURFACE_ROLLING_K:[0.93,0.96]}; // exact example ranges, reference only
```
Pressure families (hot psi / climb): formula 21–24/+2–3, LMP 24–27/+3, GT slick AC 26–28/+3–5
(ACC DHF 26.0–27.0, sweet ~26.5; superseded DHE 27.3–27.8, DHD2 27.5–28.0, GT4 26.8–27.4),
semi 28–30/+3–4, TCR 28–31/+3–4, street 30–33/+2–5, wet ACC 30.0–31.0/+1–2, AC wet family 28–32.
Pirelli nominal 29 psi, legal min 20. Low psi = flex/traction/heat/shoulder wear; high = precision/nervous/centre wear.

## 4. Wear / grain / blister / flat-spot state

```js
// dmgMult = (1-0.20*blister)*(1-0.12*grain[EST])*(0.72+0.28*treadRemaining)  // blister100=-20% exact (AC data comment)
// grain:  GRAIN_GAMMA≈1, GRAIN_GAIN 0.5–1.0 exact; grain100 ⇒ α_eff×(1+grain%) i.e. ×2; cold+sliding, cleans in window
//         [EST] grain += dt*(Tcore<tLo-10 && slipPower>4000 ? +0.02 : -0.01), clamp 0..1
// blister: BLISTER_GAMMA≈1, BLISTER_GAIN≈0.5 exact; heat cycles, ~irreversible in stint; wet-on-dry ⇒ fast
//         [EST] blister += dt*(Tcore>tHi+10 ? 0.015 : 0), clamp 0..1
// flat:   [EST] if |κ|>0.7 && vx>15: flat=min(1,flat+dt*0.25); Fz ripple += flat*900*sin(wheelAngle) N + FFB buzz,
//         lock bias on flat phase. Exact behaviour: 2–3 high-speed lockups/spins badly flat-spot (ACC).
// wear01 [EST]: -= dt*vx/1000*0.004*wearRel*(1+6|κ|+4|α|)*(Tsurf>115?2:1) per km; drivers slip≫toe/camber>distance
// AC Wear=0 disables grain+blister (≥1.9). ABS/TC level strongly modulates all three.
```

## 5. Surface / track grip / weather scalars

```js
export const SURFACE_GRIP={asphalt:1.0,kerb:0.88,pit:0.95,grass:0.45,gravel:0.35}; // current code [EST], dry kerb mildly slippery
export const SURFACE_GRIP_WET={kerb:0.5};        // wet kerb ×~0.5 (WTG); grass/gravel wet [EST] ×0.8 of dry
export const SURFACE_CRR={asphalt:0.012,pit:0.012,kerb:0.02,grass:0.11,gravel:0.22}; // current vehicle.js [EST]
// AC track presets (current hosting table; old FAQ lap-gain/randomness disputed — WTG §2.4):
export const TRACK_GRIP_PRESETS={ // start% / randomness±% / sessionTransfer% / lapsPerPlus1% (all cars, cap 100%)
  dusty:{start:86,rand:1,transfer:50,lapGain:30},  old:{start:89,rand:3,transfer:80,lapGain:50},
  slow:{start:96,rand:1,transfer:80,lapGain:300},  green:{start:95,rand:2,transfer:90,lapGain:132},
  fast:{start:98,rand:2,transfer:80,lapGain:700},  optimum:{start:100,rand:0,transfer:100,lapGain:1}};
//   grip% multiplies μ uniformly (AC vanilla: no line/marbles split). 100→95% ≈1–2 s/lap GT [EST rule of thumb]
// AC session: ambient 10–36°C (default 26), road=ambient+offset (FAQ +6⇒32; server +11⇒37), variation ±1°C,
//   time 08:00–18:00, weather preset = graphics only (zero grip effect), wind base 3–15, dir° 0=N/90=E.
// ACC dynamic [EST model, exact inputs]: cloud/rain 0–1 step .1, randomness 0–7, hour 0–23, timeMult 0–24;
//   μ *= gripScalar*(0.92+0.08*rubberLine)*(1-0.25*marblesOffLine)*wetFactor(film,tread,speed,load);
//   greasy when wetness∈(0.02,0.2) on high rubber; aquaplaning film>drain ⇒ μ→~0.15; labels Green/Fast/Optimum
//   (rubber) then Greasy/Damp/Wet/Flooded (wetness), each label a wide range, not a %; weekend rubber Fri/Sat/Sun ~0.2/0.6/0.9 [EST]
```

## 6. Audit vs current code — OK / WRONG / MISSING

### OK (keep)
- `tyres.js` Pacejka lat/long, peak 7.3°/κ0.111, falloff floor 0.86, LS 0.76/0.78 @Fz0 3200 (slickM), ABS 0.15 / TC 0.08, temp knots (§3), worn factor 0.72, `TyreState` heating (rolling 2.2°C/s, slip 1.1·intensity, cooling 0.012+0.0009v; hard ~35 min to worn), start 70°C ≈ blankets, surface heat/wear factors, 240 Hz substeps in `vehicle.js`, friction-ellipse caps, dry `SURFACE_GRIP`.

### WRONG (fix values / wiring)
| # | Where | Current | Should be |
|---|---|---|---|
| W1 | tyres.js `TYRE_COMPOUNDS` (7 rows) | stale TM§7 draft: street μ1.02/1.00 pIdeal31.5, semi 1.22/1.20, slickS t90–105 (=GT2S), `wear` relative 0.45–2.2 | §1 table (21 rows): street 1.10/1.08, semi 1.25/1.23, gt3_soft t80–110, wear/lap + pCold/pHot/climb/life/shape |
| W2 | tyres.js force fns | compound table **dead code** — one shape for all: formula peaks 7.3° not 5.5°, fall 0.86 not 0.92, Fz0/ls fixed slickM | compound arg: B_lat=10·7.3/fla, per-compound fall/Fz0/lsX/lsY, μX≠μY |
| W3 | vehicle.js `CLASS_GEO.tyreGrip` | single scalar: road 1.02, gt3 1.35 (=gt3_hard), formula 1.55, classic 0.95, drift 1.12 | compound μ: street 1.10, gt3_med 1.43/1.44, exos 1.65/1.70 (F3 1.78), vintage 1.15/1.18; split muX/muY |
| W4 | vehicle.js tyre temp/wear (duplicate model) | `_tyreTemp=92` single, `tyreCond` 0.96–1.00 (cold penalty ≤4% vs 0.78 @20°C), wear grip 1−0.12w (vs 0.72), wear rate `slipPower·2e-7` ≈ never (≥28 h even at slipPower 50), τ=12 s, no ambient | delete; use per-tyre `TyreState`×4 (currently **unused** by vehicle.js) + §3/§4 |
| W5 | tyres.js `peakForceN` | μ capped at μ_ref below Fz0: loses +18% @1600 N, +32% @1000 N vs AC form (inside/light/formula tyres) | uncap μ(Fz), or raise cap & fix ellipse callers to use peakForceN consistently |
| W6 | vehicle.js load penalties | triple-counted: tyres.js LS + `(1−0.10·imb²)` + `/(1+0.06·(fz/6500−1))` + stiffness `loadFactor` | keep one (per-tyre LS); remove axle fudges, re-tune balance via latF/latR only |
| W7 | vehicle.js probe scaling | LAT scale ×1.072, LON ×0.923 ⇒ μY/μX distorted ~16%; peak lat axle =1.07·latStiff·μFz (GT3 F 0.91 / R 1.22), cap 1.35μFz | scale=1, tune stiffness in Pacejka B; cap = ellipse peak |
| W8 | surface constants drift | tyres.js kerb .88/pit .95/gravel .35 vs vehicle fallback .88/.97/.38; docstring kerb 0.92; `SURFACE_DRAG` dead (vehicle uses CRR+plough) | one table (§5), delete duplicate |
| W9 | vehicle.js `surfaceInfo` | heuristic `grip≈nameMult? grip : grip*nameMult` can double-count or miss weather grip; clamp 1.25 | explicit fields: `surfaceGrip × trackGrip% × wetFactor`, no inference |

### MISSING (not in either file)
- **Pressure entirely**: no psi state, cold→hot climb, pressMult, green band, per-car pIdeal, pressure→stiffness/flex/RR.
- **Track/weather grip**: no presets (§5), rubber/marbles/greasy/drying line, wetness/aquaplaning, wet-kerb ×0.5, wet compound switch, ambient/road temp inputs (fixed `AMBIENT_TEMP_C=25` vs AC default 26/32–37), dirt pickup.
- **Per-compound temp windows** in force path (single 82–105 plateau), surface/core split, IMO temps/spread warning.
- **Grain / blister / flat-spot** state (§4) — only a 1.2×/1.5× wear-rate fudge; no tread-mm (ACC), no scrub-in.
- **Relaxation length / flex / camber+toe / aligning torque (Mz) / speed sensitivity / CX_MULT / brake-DX / radius growth** (§2).
- Per-axle Fz0/ls (F3 1915/2142), combinedGrip unused by vehicle (own ellipse — fine if W7 fixed), rolling-resistance slip scrub.

Sources: TM/TCD/WTG §-refs above; exact anchors — GTPlanet tyres.ini dump & FLA/CX_MULT thread,
OverTake tyre thread, F3 tyres.ini diff, Aris via Steam/Hardwareluxx, ACC 1.9 physics notes,
Kunos tyre blog, Coach Dave/Traxion (ACC pressure), ApexSimApps family table (community approx.),
assettohosting (AC presets), ACC Drivers Guide, Solox (ACC wear/weather). Full URLs in the three recon files
+ `sources-tyre-model.json` / `sources-tyre-compounds-deep.json` / `sources-weather-time-grip.json`.

Fix order for build:
1. Replace `TYRE_COMPOUNDS` with §1 table; wire compound into `tyreGripForce/longitudinalGrip` (B_lat from fla, fall, Fz0, lsX/lsY, muX/muY) — fixes W1/W2, biggest feel win (formula 5.5° vs street 7.5°).
2. Point `CLASS_GEO` at compounds (road→street, gt3→gt3_med, formula→exos125, classic→vintage67); delete probe scaling (scale=1) and axle load fudges W6/W7; uncap load sensitivity W5 — re-baseline balance after.
3. Kill vehicle.js duplicate temp/wear; instantiate `TyreState`×4 with per-compound plateau (§3), blanket start 65–70°C (wet 25°C), ambient/track inputs.
4. Add pressure state: pCold setup → psi(Tcore) → pressMult + green-band HUD, per-car pIdeal overrides (DTM 29, M4 38/34).
5. Add track-grip scalar + presets (§5) as explicit multiplier (kill `surfaceInfo` heuristic W9, unify surface table W8); then wetness: wetFactor, kerb ×0.5 wet, wet compound, aquaplaning floor μ~0.15.
6. Add relaxation length + aligning torque for steering feel; camber/toe multipliers (§2) when setup screen lands.
7. Add grain/blister/flat-spot slow state (§4) + tread-mm for ACC mode; IMO temps for HUD last.
