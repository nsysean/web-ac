# WEB-AC Wave3 R5 — Damage / Fuel / ERS / DRS / FFB numbers (consolidated)

Sources: `damage-fuel-ers-deep.md` + `ffb-damage-fuel.md` only; build compared:
`src/physics/{vehicle,collision,drivetrain,tyres}.js`, `src/race/{director,timing,ai}.js`,
`src/audio/{engine,sfx}.js` (+ `src/core/input.js`, `src/data/cars.js` where FFB/car fields live).
Labels: **[AC1]** classic AC file/guide value · **[ACC]** Competizione · **[CALC]** arithmetic ·
**[EST]** WEB-AC tuning estimate — Kunos publishes no number; never present as clone-exact.

## ⚠️ Fuel-K correction (supersedes ffb-damage-fuel.md replicate section)

Old claim `K=0.0016 GT3 → 2.9 L/110 s lap` is **wrong by ~3.6×**: burn
`rpm·gas·K/1000` at avg rpm·gas 4550 gives `4550·0.0016/1000·110 = 0.80 L/lap` [CALC].
Correct: `K = targetLperLap·1000 / (lapSec · avgRpmGas)` → GT3 2.9 L/105 s needs
**K≈0.0061 @ avg 4500, K≈0.0044 @ avg 6300** (matches documented GT `CONSUMPTION=0.0044` [AC1]).
Same flaw infects old road `K=0.0011` / historic `K=0.0035` replicate values — discard all three.
Calibrate K from target L/lap + measured avg rpm·gas, never copy blind.

## 1. JS-ready constants

```js
export const DAMAGE = {
  sessionPctDefault: 100,            // slider 0/50/100 [AC1 range 0–100]
  impactFreeKmh: 8, impactScaleKmh: 70, impactExp: 1.5,   // [EST] zone += ((dv-8)/70)^1.5·pct
  //   dv km/h: 20→0.07  40→0.31  60→0.64  80→1.00 (cap 1)
  wheelFirstSuspMult: 1.5,           // [EST]
  aeroDamageGain: { road: 0.2, drift: 0.2, gt3: 0.2, classic: 0.5, formula: 1.0 }, // [EST]
  //   AC1 quirk: closed cars ~no aero pace loss; formula/GT2 real loss. Per-car param, not global.
  // effect at zone damage d (before aeroDamageGain on aero rows) [EST]:
  frontDfLoss: 0.45, rearDfLoss: 0.50, dragGain: 0.25,   // ×(1-0.45·aeroF) etc.
  suspGripLoss: 0.20, toeDegAtFull: 1.5,                 // per corner
  hudYellow: 0.25, hudOrange: 0.50, hudRed: 0.75,        // [EST] pick one scheme, document
  glassCrackFront: 0.50, headlightOutFront: 0.70,        // [EST]
  hoodMinSpeedKmh: 60, hoodFullSpeedKmh: 150,            // [AC1] damage.ini visual-object fix
  cspBonnetFullKmh: 40,                                  // [AC1/CSP]
  engineLifeMax: 1000,                                   // [AC1] ENGINE_LIFE 1000→0
  rpmDamageK: 1.0, rpmThresholdOverLimiter: 250,         // [AC1] Celica: thr 7750 vs limiter 7500, K=1
  turboDamageK: 5, turboThresholdOverMaxBoost: 0.10,     // [AC1] thr 1.70, K=5 (variants K=0.5/30)
  engineDamageScale: 0.1,            // [EST] playtest knob: literal K=1 → +1000 rpm kills in 1.0 s;
                                     //   internal scaling unverified. Start 0.1, document deviation.
  enginePowerFullLife: 500, engineSmokeLife: 300,        // [EST] power ×1.00 >500 → ×0.55 @0, dead @0
  gearboxBadShiftMismatchRpm: 1500, gearboxPerBadShift: 0.04,  // [EST]
  gearboxMissedShiftAt: 0.7, gearboxMissedShiftP: 0.20,        // [EST] 1.0 = stuck neutral
};
export const REPAIR = {              // AC1 car.ini [PIT_STOP], per 10% unless noted
  bodySecPer10: 20, suspSecPer10: 30, engineSecPer10: 2, // [AC1] → 100%: 200 s / 300 s / 20 s
  tyreSecEach: 10, fuelSecPerLitre: 0.1,                 // [AC1] fuel 0.2 variant on many cars
  suspRepairAlsoFixesBody: true,     // [AC1 v1.12] EVO reverted — keep toggle
  accBaseServiceSec: 30,             // [ACC] tyres+fuel+driver; repairs add on top, no exact s/% known
  pitLimiterKmh: { ac1: 80, acc: 50 },                   // [EST/ACC]
};
export const FUEL = {
  densityKgPerL: 0.74,               // [ACC 0.72 – guides 0.75]
  sputterBelowL: 0.5,                // [EST] cut at 0, coast, no limp mode [AC1]
  lowFuelLapsAmber: 3, lowFuelLapsRed: 1, marginLaps: 2, // [EST] + formation-lap warning (ACC trap)
  // class: tankL / target L-per-lap (~4–6 km lap) / K calibrated @ assumed avg rpm·gas [EST]
  byClass: {
    road:    { tankL: 60,  lPerLap: 2.2, K: 0.0055, avgRpmGas: 3800 }, // ⚠ see note below
    drift:   { tankL: 60,  lPerLap: 2.5, K: 0.0062, avgRpmGas: 4500 },
    gt3:     { tankL: 120, lPerLap: 3.0, K: 0.0044, avgRpmGas: 6300 }, // K [AC1-documented]
    classic: { tankL: 80,  lPerLap: 3.5, K: 0.0046, avgRpmGas: 7000 }, // turbo outlier ~11 L/lap exists
    formula: { tankL: 110, lPerLap: 2.2, K: 0.0032, avgRpmGas: 7700 },
    // not in build roster, for reference: GT4 110 L/2.5/K 0.0050, GT2 110/3.4/0.0054, LMP 75/4.0/0.0062
  },
  acFileK: { roadSmall: 0.00145, roadV8: 0.00167, gt: 0.0044 }, // [AC1] documented CONSUMPTION
};
export const ERS = {                 // Ferrari SF15-T profile [AC1 guide]
  iceHp: 600, mguKMaxKw: 120, mguKMaxHp: 160,
  deployCapMJperLap: 4.0, regenCapMJperLap: 2.0,   // net −2 MJ/lap covered by MGU-H
  fullDeploySecPerLap: 33.3, fullRegenSecPerLap: 16.7,     // [CALC] 4000/120, 2000/120
  usableMJ: 4.0, socStartQuali: 1.0, socStartRace: 0.8,    // [EST] usable window not in AC1 guide
  profiles: { // deploy/regen fraction of 120 kW; Hotlap+KERS rows [AC1], rest [EST]
    charge:  { deploy: 0.1, regen: 1.0 }, low: { deploy: 0.4, regen: 0.8 },
    medium:  { deploy: 0.6, regen: 0.6 }, high: { deploy: 0.8, regen: 0.4 },
    hotlap:  { deployGearLE2: 1.0, deployGearGT2: 0.7, regen: 0 },
    kersHold:{ deploy: 1.0, regen: 0, mguHMotor: true },
  },
  regenSteps: 10,                    // Ctrl+1: 0–100% in 10 settings [AC1]; Ctrl+2 profile,
                                     // Ctrl+3 MGU-H mode, Ctrl+4 engine braking
  deployFadeSoc: 0.02,               // [EST] fade over final 2% SoC
};
export const DRS = {
  gapSec: 1.0,                       // [AC1/EVO] race: <1.0 s at detection, armed after leader lap 1 [EVO]
  rearDfMult: 0.62, dragMult: 0.90, topSpeedGainKmh: 12,   // [EST] ranges: DF ×0.55–0.70, drag ×0.88–0.92, +10–15 km/h
  openSec: 0.25, closeSec: 0.15,     // [EST]
  dryOnly: true,                     // [EVO] AC1 unstated — toggle
  // zones per track [EST schema]: { detectionS, activationS, endS } normalised spline, detection < activation
};
export const FFB = {
  // AC wheel settings [AC1 consensus]: gain gear/belt 80–100%, DD ~50%@8Nm ∝1/peakNm;
  // filter 0, minForce DD 0 / belt ~5 / gear 5–12, effects Kerb/Road/Slip/ABS:
  wheelPresets: { dd: [0,0,0,0], belt: [10,0,0,10], gear: [20,15,0,20] }, // % K/R/S/ABS
  // NOTE: Road/Slip sliders ADD to 100% physics baseline (23% = 123%); Kerb is fully canned.
  pad: { gain: 0.8, kerb: 0.4, road: 0.2, slip: 0.3, abs: 0.4, minForce: 0.08,
         enhancedUndersteer: true, updateHz: 25 },       // [EST] pad defaults > wheel (no torque channel)
  rumble: { // dual-rumble strong/weak [EST]
    baseLoadWeakMax: 0.35, understeerDropFrac: 0.5, understeerDropMs: 100,
    kerbWeak: [0.5, 0.8], kerbHz: [12, 18], roadWeak: [0.05, 0.15],
    offTrack: [0.4, 0.7], offTrackHz: [8, 12], slipStrong: [0.3, 0.6],
    absWeak: 0.4, absHz: 10, wheelspinWeak: 0.25, wheelspinHz: 15,
    collisionStrong: 'clamp(dvKmh/60, 0.2, 1)', collisionMs: 'min(500, 120+4·dvKmh)',
    scrapeWeak: 0.3,
  },
};
```

Formulas: `burnLps = rpm·gas·K/1000 · fuelMult` [AC1 form, no load/gear/boost term];
`life -= max(0,rpm−thr)·rpmK·scale·dt + max(0,boost−thr)·turboK·scale·dt`;
`regenKw = min(120, rearBrakeTorque·wheelOmega·chargeK·regenFrac)` capped by 2 MJ/lap + SoC≤1,
deploy capped by 4 MJ/lap + SoC>0 (SoC and per-lap allowance are separate HUD quantities);
fuel load `= ceil(raceSec/lapSec)·lPerLap + 2 laps`; mass effect emerges from physics
(≈0.03–0.05 s/lap per 10 kg GT3; 100 L ≈ 72–75 kg ≈ 0.3–0.5 s/lap).
⚠️ Road-K conflict: calibrated K 0.0055 (real-world L/lap) vs AC-file 0.00145 (→ ~0.6 L/lap,
~85-lap stint). Pick per design goal — strategy gameplay vs AC-file fidelity — and record the choice.
GT3 has no such conflict (0.0044 both ways).

## 2. Current build vs numbers

| System | Build now | Gap |
|---|---|---|
| Damage state | Single scalar `_damage` 0–1 (`vehicle.js:251,275`); `addDamage` only entry | No body[4] km/h, aeroF/R, susp[4], engineLife, gearbox, session % |
| Impact curve | `collision.js:146` `min(0.4, (v−thr)·0.014+v²·0.00035)`, thr 2 m/s barrier / 3 car → 20/40/60/80 km/h = **0.06/0.17/0.30/0.40** | [EST] target 0.07/0.31/0.64/1.00: ~2× too soft ≥40 km/h, hard cap 0.4/hit; side known (barrier `side`, car mass-split ≤0.45) but discarded into scalar |
| Damage effects | drive ×(1−0.25d), grip ×(1−0.15d), brake ×(1−0.20d), steer pull **+0.015 rad (0.86°) fixed direction** (`vehicle.js:365,410,444,460`) | No aero DF/drag loss (formula should hurt most), no per-corner toe/pull sign, brake loss is not an AC channel; pull should ∝ front susp asymmetry |
| Engine/gearbox dmg | None. Drivetrain protects: downshift refused >1.15×redline (`drivetrain.js:317`), limiter hysteresis −300 rpm | Over-rev damage unreachable until protection relaxed for manual/H-shift; no boost state at all (turbo is audio-only spool) |
| Repair/pit | `director.js:146` pitSpeed 80 (clamp 30–120), speeding = +5 s after >limit+5 for 0.5 s; no service state | No repair/refuel/tyre time, no pit menu estimate; ACC mode needs 50 km/h + 30 s base |
| Fuel state | Fraction 0–1 only (`vehicle.js:283` setFuel/refuel, >1 = %); cut at 0, rpm→0.9·idle | No litres/tank/K per car (`cars.js` has no tank/fuel fields); HUD can't show L, L/lap, laps-left |
| Fuel burn | `0.000015 + thr·(hp/600)·0.00030 + rpm/redline·0.00002` frac/s (`vehicle.js:638`) → avg lap (thr .65, rpm .85): road 414 hp ≈1.05 L/105 s if 60 L tank, GT3 500 hp ≈2.45 L if 120 L, SF15 840 hp ≈3.52 L if 110 L [CALC] | GT3 close-ish, road ~2× low vs 2.2 target, formula ~1.6× high vs 2.2; hp-scaling ≠ rpm·gas·K (lift-and-coast/short-shift savings wrong shape); idle burn exists (AC1: none at gas 0) |
| Fuel mass | `massKg − (1−fuel)·35` fixed all cars (`vehicle.js:425`) = 35 kg full-tank swing ≈47 L | GT3 should swing ~89 kg (120 L), formula ~81 kg, road ~44 kg — under-weighted ~2.5× for race cars; no tank position |
| ERS | Absent. SF15-T `powerHp:840, engine:'v6hybrid'` (`cars.js:265`); hybrid whine in `audio/engine.js:550` ∝ rpm/effort only | ⚠ Double-count trap: 840 total vs AC1 600 ICE + 160 MGU-K = 760. Either ICE 680 [EST] + 160 deploy = 840 peak, or ICE 600. No SoC/caps/profiles/regen/brake-correction; whine not tied to deploy kW |
| DRS | Absent. Single `downforce` coeff, `aeroFrontFrac` 0.45 formula/GT3, `dragK` calibrated to topSpeed + soft limiter killing drive force above it (`vehicle.js:206,228,416`) | Needs rear-DF split + drag mult hook; **limiter must rise +10–15 km/h when open** or DRS gains nothing; no zones/detection/gap logic in `race/` (director has gaps/flags to latch from) |
| FFB/rumble | `state.rumble/kerbRumble` computed (`vehicle.js:691`: kerb `clamp(|u|/28)·(0.55+0.45·sin75t)` ≈11.9 Hz, off-track 0.35·speed) but consumed only as visual shake (`carMesh.js:718`); pad `vibrate()` exists (`input.js:481`, weak=0.6·strong, scale default 1.0) fired only shift 0.22/55 ms, handbrake 0.35/70 ms | No continuous pad feed (kerb/slip/ABS/collision/load), no effect sliders, gain default 1.0 vs [EST] 0.8; `absActive/tcActive/slipAngleF/R` already in state — inputs ready, mixer missing |
| Audio hooks | Good: skid ∝ slip (silent <2°, sat ~12°), kerb AM loop 5–30 Hz + thump, crash/scrape/offTrack one-shots, turbo spool/blow-off, hybrid whine (`sfx.js:161–360`, `engine.js:463–577`) | No ABS buzz, no damage-state audio (misfire/smoke/flatspot thump), no fuel sputter <0.5 L, no ERS deploy/regen cue, no DRS clunk/beep, crash intensity not derived from Δv in physics/race/audio |

Unverified upstream (do not invent): ACC repair s/%, AC1 `drs.ini` zones/coefficients,
per-car aero-damage gains, engine-K internal scaling, hybrid `ers.ini` per car, SF15-T usable MJ,
sequential-vs-parallel repairs, body-% definition vs `BODY_DAMAGE` km/h.

## Fix order for build:
1. **Fuel litres first** (smallest, unblocks HUD/strategy): add `tankL`+`K` per class (table §1, corrected K — not 0.0016), state `fuelL` alongside fraction, burn `rpm·gas·K/1000`, mass `fuelL·0.74`; decide road-K conflict explicitly.
2. **Damage zones**: split scalar into body[4]/aeroF/aeroR/susp[4] fed by existing collision side/mass-split; swap impact curve to `((dv−8)/70)^1.5`; effects per §1 with per-class `aeroDamageGain`; signed pull from front asymmetry. Keep scalar as derived max for HUD compat.
3. **Pad rumble mixer** in `input.js`: 25 Hz feed from state (load/kerb/slip/ABS/collision Δv), effect sliders + gain 0.8 default; wire `state.rumble` through instead of visual-only.
4. **Pit service** in `director.js`: stationary timer = Σ selected REPAIR rates (+ACC 30 s base mode, 50 km/h limiter), refuel at 0.1 s/L, susp-repair-fixes-body toggle; show `+Xs` per item before confirm.
5. **ERS on SF15-T only**: resolve 840 vs 600+160 first, then SoC + 4/2 MJ lap counters (reset in timing lap hook), profiles/KERS hold, regen from rear brake torque, whine gain ∝ deploy kW; hide UI on non-hybrids.
6. **DRS on formula only**: track zones `{detectionS,activationS,endS}`, latch <1.0 s gap at detection from director, rear-DF ×0.62 / drag ×0.90 / limiter +12 km/h while open, close on brake/lift; flap+LED states.
7. **Engine/gearbox damage last** (needs manual-shift over-rev path + boost state): literal AC1 formula behind `engineDamageScale=0.1` [EST], power/smoke thresholds, sputter/misfire audio; playtest before raising scale.
