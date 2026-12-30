# T6-A1 — Setup physics model (schema + mapping)

Files created (only these three; no git, no other files touched):

- `src/physics/setup.js` — pure, Three-free, no imports at all.
- `tests/setup.test.js` — 18 tests, all passing (`node --test tests/setup.test.js`, ~2.2 s; only this file was run).
- `qa/round2/setup/REPORT-model.md` — this report.

Sources read: `recon/physics/setup-screens-deep.md`, `setup-tuning.md`,
`numbers-assists-setup.md` §2, `NUMBERS.md` §8 (+ §10 fuel kg/L),
`src/physics/vehicle.js` (CLASS_GEO / normaliseCarDef / normaliseAssists /
drag calibration), `src/physics/tyres.js` TYRE_COMPOUNDS, `src/data/cars.js`
class list. Recon flag discipline kept: ranges are typical per-class spans
[EST] except ACC cold pressure 20.3–35.0 psi and GT3 ARB 0–6 clicks (V).
No universal range is claimed — schema resolves per class, as in AC1/ACC.

## API

```js
import {
  SETUP_CLASSES, SETUP_PRESETS, SETUP_TABS, COMPOUNDS,
  getSetupSchema,   // (cls) -> [{key,tab,group,label,unit,type,min,max,step,default,options?,fitted}]
  defaultSetup,     // (cls, preset='default'|'safe'|'aggressive'|'wet', carDef?) -> fresh setup
  validateSetup,    // (setup, cls?) -> {ok, errors[], warnings[]}  (no mutation)
  clampSetup,       // (setup, cls?) -> NEW setup, clamped + step-snapped + defaults filled
  hotPressures,     // (setup) -> {fl,fr,rl,rr} predicted hot psi
  applyToVehicle,   // (setup, carDef?) -> params object, PURE (see below)
  applySetupToCarDef, // (setup, carDef) -> NEW carDef vehicle.js can consume today
  assistsFromSetup, // (setup, baseAssists?) -> {abs,tc booleans + levels} for normaliseAssists
  tankLitres, FUEL_KG_PER_L, normaliseClass, normaliseSetup (=clampSetup),
} from '../src/physics/setup.js';
```

Setup object is flat JSON (`{class, preset, compound, pressureFL, …,
finalDrive}`, 46 fields) so UI rows bind 1:1 to schema fields and
save/load is plain JSON (ACC-style). Tabs are ACC order
`tyres · electronics · fuel · mechanical · dampers · aero` plus `gears`
(AC1 tab; ACC homologates gearing). Alignment rows sit in `tyres` with
`group:'alignment'` (ACC layout; an AC1 ALIGNMENT tab can be generated
from the group), brake rows in `mechanical` with `group:'brakes'`,
springs/ARB/bumpstops/ride-height `group:'suspension'`. Rows with
`fitted:false` (min==max, e.g. TC/ABS on formula/classic, ducts on road)
should be hidden, matching AC1/ACC.

Coverage: compound + 4 cold pressures; fuel L (tank-capped per class);
front wing/splitter + rear wing (clicks; formula unit `°`, 0–30) + brake
ducts F/R; camber/toe F/R + caster; wheel rates, ARB clicks, bumpstop
rate/range, ride heights; dampers bump/fast-bump/rebound/fast-rebound F/R
clicks 0–20 (axle level, per setup-tuning §4); final drive; brake
bias/power/pads; TC1/TC2/ABS/ECU map/engine braking; diff power/coast/
preload; steer ratio. Skipped deliberately (schema-only candidates):
tyre set, telemetry laps, pitstop strategy, heave springs, per-corner
dampers, individual gear ratios.

## Defaults per class

Classes: `road, gt4, gt3, formula, classic, drift` (vehicle.js five +
gt4 from recon; unknown class → `road`, mirroring vehicle.js).
Headline defaults from recon §5, e.g. GT3 default = ACC Safe (slickM,
25.0 psi cold → 27.0 hot, camber −3.3/−2.4, toe −0.04/+0.15, rear wing 8,
TC5/ABS5, bias 58%, 60 L, springs 150k/160k, ARB 4/2, ride 62/80);
road street 30 psi/−1.5°/bias 62/20 L; formula 21 psi/−3.8°/TC0/ABS0/
bias 56; drift camberF −5.5, diff power 90%. Presets: `safe` = default,
`aggressive`/`wet` use exact recon GT3 values (24.6 psi, −3.8°, wing 5,
TC3, bias 56.5 / wet compound 27 psi, TC6, wing 9) and same-direction
generic deltas [EST] for other classes, always clamped. Pass `carDef` to
`defaultSetup` to seed `finalDrive` from the car so the untouched default
is a true no-op for that car (per-car ratios like 4.44 survive: finalDrive
schema step is 0.01, UI should step 0.05; brakeBias step 0.1 vs ACC 0.2
so the 56.5 preset is exact).

## Validation / clamping

`validateSetup` errors only on structural problems (unknown
class/compound, compound not offered for the class, non-finite,
out-of-class-range); setup-quality issues are warnings (predicted hot
pressure >2 psi from compound ideal, negative rake, wet compound with TC
off, full tank, front ride height near minimum on GT/formula).
`clampSetup` returns a new object: every field present, clamped to class
range, snapped to step, missing/invalid → class default (softened ACC
wrong-car behaviour). Inputs are never mutated (tests freeze inputs).

## applyToVehicle mapping (pure)

Returns multipliers (1.0 at class default, grip ≈0.998 — camber optimum
sits slightly beyond the safe default) plus absolute anchors when
`carDef` is given. Directions, all test-asserted:

- **Grip**: compound mu ratio (mirrors tyres.js TYRE_COMPOUNDS mu/pIdeal/
  wear) × pressure-window peak at hot ideal (falls either side, per axle)
  × camber peak (optimum ≈ default −0.4° F) × toe (front toe-out +turn-in
  +scrub drag, rear toe-in +stability) × spring-stiffness peak ×
  roll-balance shift (stiffer front ARB/springs → understeerIndex > 0,
  front grip share down). Outputs `gripMult, gripFrontMult, gripRearMult,
  tyreGrip` (clamped 0.55–1.9, vehicle.js range), `wearMult`,
  `hotPressurePsi`.
- **Aero**: wing clicks scaled by class aero authority → `downforceMult/
  Front/Rear`, `aeroBalanceFront`, `dragMult` (wings + ducts + ride
  height + toe scrub); lower front / more rake → more front DF.
  GT3 rear wing 0→12: DF ×0.77→×1.12, drag ×0.85→×1.08, top-speed
  ×1.06→×0.98. Aggressive vs Safe: DF ×0.92, drag ×0.93, top ×1.03.
- **Brakes**: `brakeBiasF = bias/100`; `brakePowerMult` from power % ×
  pad bite (1 sprint > 2 endurance > 3 wet > 4 demo, relative to class
  default pad); ducts → `brakeCoolingMult` + drag.
- **Fuel/mass**: 0.74 kg/L; `massKg = carDef.massKg + (fuelL −
  defaultFuelL)·0.74` (assumes carDef mass includes default fuel load —
  document/adjust at integration if cars.js mass means something else);
  also `fuelMassKg, fuelDeltaKg, fuelFraction`. GT3 10→110 L = +74 kg.
- **Gearing**: `gearingMult = finalDrive / carDef.finalDrive` (>1 =
  shorter), `accelMult`, `topSpeedMult = gearing⁻¹ · dragMult^(−1/3)`.
- **Electronics**: ACC direction (higher = stronger, 0 = off) →
  `tcStrength01/absStrength01` (level/max), ECU map → `powerMult`/
  `fuelUseMult` down, engine braking → `coastDragMult`.
- **Chassis**: `rollStiffnessFrontFrac, understeerIndex, transientMult`
  (damper clicks off default), `bumpstopEngagementF/R`, `tractionMult`
  (diff power/preload), `entryStabilityMult` (coast/preload),
  `steerResponseMult` (steer ratio), `selfCentreMult` (caster),
  `cgHeightDeltaMm`, `rakeMm`, `diff{powerLock,coastLock,preloadNm}`.

`applySetupToCarDef` writes the fields vehicle.js already reads
(`tyreGrip, downforce, brakePower, massKg, finalDrive`) and scales
`topSpeedKmh` by `topSpeedMult` — necessary because vehicle.js calibrates
`dragK` from topSpeed + downforce, so that is currently the only route
for `dragMult` into physics. Full params ride along as
`carDef.setupParams`; `carDef.brakeBiasF` is also set.

## Integration hooks still needed in vehicle.js (not done — out of scope)

1. `brakeBiasF` is geo-only in Vehicle constructor (FWD floor 0.68);
   read `carDef.brakeBiasF` when present to make bias setup live.
2. `aeroFrontFrac`, `latStiffF/R`, `cgHeight` likewise geo-only —
   `setupParams.aeroBalanceFront / gripFrontMult / gripRearMult /
   cgHeightDeltaMm` are ready to consume.
3. TC/ABS are boolean force-caps today; `tcStrength01/absStrength01`
   (+ `assistsFromSetup` levels) can drive slip-limit lerp per
   numbers-assists-setup §1 (TC min-speed gate etc. still missing there).
4. Fuel is a 0–1 fraction with a fixed −35 kg empty delta in vehicle.js;
   `fuelL/fuelFraction/fuelMassKg` allow litre-accurate burn/mass.
5. Wet-compound `gripMult` (≈0.55 vs slickM) is dry-surface mu; the
   weather surface multiplier applies on top. In rain the integrator
   should penalise dry compounds via surface grip, not double-count wet.

## Tests

18 tests: schema coverage/tabs, per-class ranges (ACC pressure V, formula
no TC/ABS, wing degrees), recon default values per class, preset values/
directions, fresh-object + carDef seeding, clamp/snap/fill/no-mutate,
validate errors vs warnings, neutral default, and mapping direction for
compound, pressure window (incl. axle split), aero/ducts/ride height,
brake bias/power/pads, fuel mass, gearing, TC/ABS/ECU, camber/toe/ARB
balance/dampers/diff/steer, applySetupToCarDef no-op + scaling, purity
over frozen/junk input. All 18 pass.
