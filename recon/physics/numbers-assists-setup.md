# Numbers — Assists + Setup (WAVE3 R5 consolidation)

Reference only, under `recon/`. Consolidates `assists-levels-deep.md` +
`setup-screens-deep.md` into JS-ready constants/ranges/defaults, audited
against current `src/physics/{vehicle,tyres,drivetrain,collision}.js`,
`src/core/settings.js`, `src/ui/{settingsScreen,select,hud}.js`,
`src/data/cars.js` (read 30 Dec 2026). No code changed.

**Flag discipline:** unflagged = sourced exact (EXACT/V in source files).
`[EST]` = typical-per-class span, estimated, example-car value, or
INFERRED WEB-AC tuning — never present `[EST]` cells as Kunos-exact in UI
copy. Per-car truth: AC1 ranges live in each car's `setup.ini`, ACC ranges
are per-car homologation lists; there is **no universal range** for either.

## 1. Assists — JS-ready constants

```js
// Direction trap: AC1 TC higher click = WEAKER (LUT points at larger allowed
// slip); ACC/EVO higher level = STRONGER/earlier. Store internal strength01
// (0=least,1=most) + explicit slip limit; never share raw-click arithmetic.
export const ASSIST_LEVELS = Object.freeze({
  // Session policy (AC1 server ABS_ALLOWED/TC_ALLOWED)
  policy: Object.freeze({ OFF: 0, FACTORY: 1, ON: 2 }), // 'off'|'factory'|'on'
  acc:  { abs: [1, 12], tc1: [1, 8], tc2: [0, 11], ecu: [1, 8] }, // tc2/ecu [EST] source-flagged; reject 0-12 claims
  evo:  { abs: [1, 10], tc: [1, 10], tcCut: [1, 10], esc: [1, 10],
          engineMap: [1, 10], performanceMode: [1, 10] },        // bind ranges; per-car clicks may be fewer
  ac1:  { abs: null, tc: null, tc2Csp: [0, 10] },               // per-car LUT MIN/MAX/STEP; tc2Csp [EST] example
  stabilityPct: { ac1: { min: 0, max: 100, step: 10 },          // step [EST] launcher
                  evo: { min: 0, max: 100, step: 5 } },
  damagePct: [0, 100],            // AC1 mech / EVO rate; AC1 visual on/off
  fuelRatePct: 100,               // server %; 100=real, >100 faster; AC1 local off/1x
  tyreWearX: [0, 3],              // CM multiplier; server TYRE_WEAR_RATE %
  slipstreamX: [1, 5],            // CM
  blankets: [false, true],
});

export const INTERVENTION = Object.freeze({
  abs: {
    slipLimitOptimum: [0.14, 0.20],        // Kunos v1.2.4 guidance
    slipLimitExamples: [0.08, 0.11, 0.12], // [EST] CSP/community car files
    rateHz: 250,                           // guidance; examples 110/240/333(deprecated) [EST]
    webAcSlipLerp: [0.20, 0.08],           // [EST] weakest->strongest by strength01
    brakeGate: 0.015,                      // [EST] CSP example disables <~1-1.5% pedal
    minSpeedKmh: 5,                        // [EST] low-speed fade-out (else never stops)
    dumpCurve: [[0.03, 0.50], [0.15, 1.0]],// [EST] CSP gain LUT: excess slip -> release frac
    hysteresis: 0.02,                      // [EST]
    responseTimeS: 0.01,                   // [EST] CSP PID example, 95% first-order
  },
  tc: {
    slipLimitTypical: 0.08,                // [EST] electronics.ini examples
    webAcSlipLerp: [0.16, 0.05],           // [EST] weak->strong around 0.08
    rateHz: [80, 150],                     // [EST] examples 80/150; pick 100 [EST]
    minSpeedKmh: [25, 30],                 // [EST] examples 25/30; pick 28 [EST]
    tc2AttackMs: 20, tc2ReleaseMs: [120, 200], // [EST] scaled by cut level; higher TC2 = smoother
  },
  stability: { // no public Kunos threshold table — all [EST] tuning targets
    fadeBelowKmh: 15, catch50RearSlipDeg: 12, // 100% must prevent power spin; 50% catches big slides only
  },
  autoGear: { antiHuntMs: 300, /* [EST] */ kickdown: true, slipInhibit: true },
  autoBlip: { pulseMs: [150, 250] },       // [EST] downshift-only, rev-match
  idealLine: { widthM: 1.8, alpha: 0.55, liftM: 0.03, fadeM: 250 }, // [EST] spans 1.5-2m/0.5-0.7/2-5cm/150-300m
  hudLampFlashCutFrac: 0.05,               // [EST] flash only while cut/dump >5%
});
```

Slip ratio `κ=(ωr−v)/max(|v|,ε)`: κ>0 wheelspin, κ<0 braking slip. ABS is a
ceiling (caps/releases brake torque per wheel/axle, never adds brake);
higher ACC/EVO level = lower |κ| allowed = earlier dump, safer/wet,
slightly longer dry distance. TC cuts engine torque ∝ excess slip above
limit (no brake-based TC in base AC1), restore ramped with hysteresis;
inactive below min speed, so launch/hairpin spin stays possible. TC1 =
threshold, TC2 = cut abruptness (higher = smoother). Stability % is a
game aid (yaw/slip damper + power cut), distinct from per-car factory
ESC 1–10 (EVO). EVO 0.4: high levels are *earlier*, not stronger-to-a-stop.

### 1.1 Presets

```js
// AC1 sourced core only; other cells (line/TC policy/damage/fuel/wear/
// blankets) UNKNOWN in shipped templates — any value chosen is [EST].
export const AC1_PRESETS = Object.freeze({
  gamer: { autoGear: true,  autoClutch: true,  autoBlip: true,  stabilityPct: 100, absPolicy: 'on' },
  racer: { autoGear: null,  autoClutch: true,  autoBlip: true,  stabilityPct: 50,  absPolicy: 'on' }, // autoGear unspecified
  pro:   { autoGear: false, autoClutch: false, autoBlip: false, stabilityPct: 0,
           absPolicy: 'factory', tcPolicy: 'factory' }, // factory electronics remain if car has them
  // custom: derived — any manual edit -> 'custom'
});
// EVO: beginner|rookie|expert|pro|custom; per-aid Off|On|Free (Free=server
// decides). Exact row values UNKNOWN (direction only: Beginner all help,
// Pro most off). Server: Free | Pro (no line/stability/standing-start) |
// Expert (Pro + manual gearbox) | Custom per-aid imposed/driver/off.
// ACC: no preset — per-car electronics only.
export const EVO_AIDS = Object.freeze(['autoGear','autoClutch','autoClutchStart',
  'autoBlip','autoPitLimiter','manualEngineStart','autoHeadlights','autoWipers',
  'stability','standingStart','idealLine']); // each 'off'|'on'|'free'
```

Recommended (guide, not exact): gamepad/keyboard Beginner + line + auto
gearbox; wheel Rookie/Custom, line on for new tracks.

### 1.2 Auto systems, line, HUD, server caps

- Auto gearbox: per-car `AUTO_SHIFTER UP/DOWN` rpm `[EST]` (example F1 mod
  18800/13000); upshift near power peak at full throttle, earlier part
  throttle; downshift braking/low rpm; anti-hunt + slip inhibit; kickdown.
  `Ctrl+G` AC1 live toggle. Auto clutch: S-curve rpm window, anti-stall;
  forced for DCT/sequential; EVO splits clutch vs clutch-at-start — clone
  the split. Auto blip forced on electronic/sequential/DCT cars.
- Ideal line: AC1 `Ctrl+I`, per-track baked spline (≠ AI fast lane),
  static colours green=full throttle / yellow-orange=lift / red=braking
  from ideal speed, not live speed. Live-recolour (ACC-feel) must be
  labelled "Dynamic", not AC1-clone. Compute from curvature→ideal speed +
  backward braking pass, per car class if possible `[EST]`.
- HUD: lamp flashes **only while intervening**; level persistent on dash +
  toast on change (`TC 3→4`). AC1 `Ctrl+A/T/G/I` (Shift = step back);
  EVO bottom-right TC/ESC/ABS levels. Pills `ABS n`/`TC n`/`SC %`, greyed+
  struck when policy Off/server-forbidden, hidden when car lacks system.
- Server caps applied last: `ABS_ALLOWED/TC_ALLOWED 0/1/2`,
  `STABILITY_ALLOWED/AUTOCLUTCH_ALLOWED/TYRE_BLANKETS_ALLOWED 0/1`,
  `DAMAGE_MULTIPLIER 0–100`, `FUEL_RATE/TYRE_WEAR_RATE %`; typical defaults
  ABS/TC=1 Factory, stability=0, rates=100.

## 2. Setup — JS-ready schema + ranges

Shell: ACC 6 tabs fixed `TYRES·ELECTRONICS·FUEL & STRATEGY·MECHANICAL
GRIP·DAMPERS·AERO`, presets Safe/Aggressive (+Wet some), `.json` per
car/track, wrong-car file reverts to Safe. AC1 12 car-dependent tabs
`GEARS·TYRES·FUEL·ELECTRONICS·AERO·ALIGNMENT·DAMPERS·DRIVETRAIN·GENERIC·
SUSPENSIONS·SUSPENSION ADV.·PITSTOP STRATEGY`, `.ini` per car/track, rows
hidden (not greyed) when car lacks them. Layout: ACC dark `#0A0A0C`,
active tab red pill `#D90504`, help card right ~20% W, row = label left +
`< [red range-fill] value unit >` stepper, footer BACK / LOAD·SAVE. AC1:
left red icon sidebar `#B80D0E`, top tab bar slate `#3A4652`, active tab
`#BF0709`, translucent charcoal `#323031` panels over live 3D, Car Status
panel (camber/caster/cold+hot pressure/Temp I-M-O/toe/grain-blister %/
front+rear height+min, live).

Schema driving UI generation (seed = tables below):
`{tab, option, unit, min, max, step|list, defaultSafe, defaultAggressive, classes[]}`

### 2.1 ACC ranges (GT3 primary; `[EST]` = typical span, V = verified)

```js
export const ACC_SETUP = Object.freeze({ // [min,max,step, safe, aggressive]
  tyrePressurePsi:   [20.3, 35.0, 0.1, 25.0, 24.6], // V range; cold set, hot target 26.0-27.0 dry / 30.0-31.0 wet
  toeFrontDeg:       [-0.20, 0.10, 0.01, -0.04, -0.08], // [EST] per-wheel list
  toeRearDeg:        [-0.10, 0.40, 0.01,  0.15,  0.10], // [EST]
  camberFrontDeg:    [-4.0, -2.5, 0.1, -3.3, -3.8],     // [EST]
  camberRearDeg:     [-3.2, -1.8, 0.1, -2.4, -2.9],     // [EST]
  casterDeg:         [5, 16, null, 10.5, 12.0],          // [EST] list ~0.2-0.5 steps, e.g. 5.3-12.3 / 8.5-13.8 / 8.3-15.5
  tc1: [0, 8, 1, 5, 3], abs: [0, 12, 1, 5, 3],          // 0=off; max per car 8/11/12 [EST]
  tc2: [0, 8, 1, 4, 2], ecuMap: [1, 8, 1, 1, 1],        // [EST]; tc2 hidden if not fitted; map1=full dry
  telemetryLaps: [0, 50, 1, 10, 10],                     // [EST]
  fuelL: [1, 120, 1, 60, 60],                            // tank GT3 ~110-120 [EST]; +est laps & fuel/lap readout
  tyreSet: [1, null, 1, null, null], // allocation: sprint 5 / 3h 6 / 6h 9 / 24h ∞
  brakePads: [1, 4, 1, 2, 1],        // 1 sprint / 2 endurance ≤12h / 3 wet / 4 demo
  arbFrontClicks: [0, 6, 1, 4, 4], arbRearClicks: [0, 6, 1, 2, 3], // GT3 V; GT4 0-3
  brakePowerPct: [80, 100, 1, 100, 100],
  brakeBiasPctFront: [47, 65, 0.2, 58, 56.5],            // [EST] outliers Porsche ~47.4 V, Aston 68 V
  steerRatio: [10, 16, 1, 13, 12.5],                     // [EST] list
  wheelRateFrontNm: [110000, 195000, null, 150000, null],// [EST] discrete list ~5-10k
  wheelRateRearNm:  [120000, 265000, null, 160000, null],// [EST]
  bumpstopRateN: [250, 2500, 50, 600, 700],              // [EST] F/R defaults 600/700
  bumpstopRangeMm: [0, 40, 1, 20, 25],                   // [EST] F/R; low=earlier contact
  diffPreloadNm: [20, 300, 10, 100, 110],                // [EST] only diff adj. in ACC
  damperBumpClicks: [0, 20, 1, 7, 8], damperFastBumpClicks: [0, 20, 1, 5, 6],     // [EST] typ 5-11 / 4-8
  damperReboundClicks: [0, 20, 1, 10, 10], damperFastReboundClicks: [0, 20, 1, 8, 10], // [EST] typ 8-14 / 6-14
  rideHeightFrontMm: [50, 70, 1, 62, 53], rideHeightRearMm: [55, 90, 1, 80, 62],  // [EST]; Safe ex 62/80, Aggr 53/62, NSX Safe 58/62 V
  splitterClicks: [0, 5, 1, 0, 0], rearWingClicks: [0, 12, 1, 8, 5],             // wing Safe ex 8-11, Aggr 5 V; Monza 0-3
  brakeDuctFront: [0, 6, 1, 4, 3], brakeDuctRear: [0, 6, 1, 3, 2], // target F600-650C R~450C
  // compound: Dry|Wet only; fuelLoadTestL: 0-tank, free practice only V;
  // readouts: LAST READINGS (pressure/OMI temps/wear/pad/disc), FRONT AERO VARIATION %
});
```

Not in ACC (do not clone there): gear ratios/final drive, diff
power/coast, front wing, engine braking, ERS, blankets, compounds beyond
Dry/Wet, ARB/damper physical units.

### 2.2 AC1-only extras (all spans `[EST]` typical per car)

```js
export const AC1_SETUP_EXTRA = Object.freeze({ // [min,max,step, road, gt, ow] defaults
  gearRatio: [0.8, 3.1, 0.01, null, null, null], finalDrive: [3.0, 5.5, 0.05, null, null, null], // list; fixed R/GT mostly
  tyrePressurePsi: [15, 45, 1, 30, 24, 21],       // cold; hot ~31/26.5/23
  fuelL: [1, 120, 1, 20, 45, 30],                 // tank R40-70 GT110-120 OW~110
  tcLevel: [0, 11, 1, 4, 3, null], absLevel: [0, 12, 1, 4, 3, null], // 0=off, car max
  engineBrakeMap: [0, 10, 1, null, null, null], turboPct: [0, 100, 5, 100, null, null],
  frontWingClicks: [0, 9, 1, null, 2, null], rearWingClicks: [0, 12, 1, null, 6, null], // OW wing 0-30deg+
  camberFrontDeg: [-4.5, -0.3, 0.1, -1.5, -3.5, -3.8], camberRearDeg: [-4.0, -0.2, 0.1, -1.3, -2.6, -1.8], // drift F to -7
  toeFrontDeg: [-0.30, 0.20, 0.01, -0.02, -0.06, -0.05], toeRearDeg: [-0.10, 0.40, 0.01, 0.10, 0.15, 0.15],
  casterDeg: [5, 12, null, 7, 8, 7],              // readout only, NOT adjustable in AC1 UI
  damperBumpNsM: [1000, 12000, 250, null, 4000, 4000], damperReboundNsM: [1500, 16000, 250, null, 6250, 6000],
  damperFastBumpNsM: [null, null, 250, null, 2500, 2500], damperFastReboundNsM: [null, null, 250, null, 4250, 4500],
  diffPowerPct: [0, 100, 5, 30, 40, 40], diffCoastPct: [0, 100, 5, 30, 40, 40], // drift power 80-100
  diffPreloadNm: [0, 300, 5, 40, 80, 80],
  brakeBiasPctFront: [50, 70, 0.5, 62, 57, 56], brakePowerPct: [80, 100, 1, 100, 100, 100], // some cars 50-110
  springFrontNm: [20000, 260000, 1000, 35000, 140000, 120000], springRearNm: [20000, 260000, 1000, 40000, 150000, 95000],
  rideHeightFrontMm: [25, 160, 1, 110, 56, 32], rideHeightRearMm: [40, 160, 1, 120, 64, 50],
  arbFrontNm: [0, 120000, 1000, 10000, 40000, 30000], arbRearNm: [0, 120000, 1000, 5000, 20000, 15000],
  bumpstopRate: [0, 2000, null, null, null, null], travelRangeMm: [0, 40, 1, null, 20, 15],
  // compounds: R Street/Semislick/Vintage/Hypercar; GT Slick S/M/H(+SS/SH)/Wet; OW US/SS/S/M/H
  // live on track: TC, ABS, turbo, KERS/ERS, engine brake, brake bias
});
```

### 2.3 Class default presets (quick defaults, `[EST]`)

```js
export const CLASS_DEFAULTS = Object.freeze({
  //        coldPsi hotPsi camF  camR  toeF   toeR  wingF wingR tc abs bias fuelL
  road:    [30,   32,   -1.5, -1.3, -0.02, 0.10, null, null, 4, 4, 62,   20],
  gt4:     [24.8, 26.5, -3.2, -2.4, -0.06, 0.15, 0,    4,    4, 4, 58,   30],
  gt3Safe: [25.0, 26.5, -3.3, -2.4, -0.04, 0.15, 0,    8,    5, 5, 58,   60],
  gt3Aggr: [24.6, 26.5, -3.8, -2.9, -0.08, 0.10, 0,    5,    3, 3, 56.5, 60],
  wetGt:   [27,   30.5, -3.0, -2.2, -0.02, 0.15, 0,    9,    6, 6, 58,   60],
  formula: [21,   23.5, -3.8, -1.8, -0.05, 0.15, null, null, 0, 0, 56,   30], // wing mid deg
  drift:   [28,   32,   -5.5, -1.0, -0.15, -0.05, null, null, 0, 2, 60,   20], // rear psi
});
```

## 3. Current WEB-AC implementation (audited)

- **Settings model:** `settings.assists = {abs:true, tc:true,
  autoGear:true, stability:0.5}` (`core/settings.js:40`, validated
  booleans + stability clamp 0–1). No preset field persisted (derived),
  no policy tri-state, levels, autoClutch/autoBlip/idealLine/damage/fuel/
  wear/blankets/slipstream fields. Default matches **no preset** → Custom.
- **UI:** `settingsScreen.js` Realism tab: Custom/Gamer/Racer/Pro tabs,
  checkboxes ABS/TC/autoGear, stability slider 0–1 step 0.05 (=5%, EVO
  step, not AC1 10% `[EST]`), manual edit → Custom (correct AC behaviour).
  `select.js` Quick Drive duplicates assists: toggles + stability 0–100
  step 5 + preset `<select>`.
- **Physics:** `vehicle.js normaliseAssists` same 4 fields (stability
  boolean→0.7 `[EST]` invention). Intervention is force-cap, not slip:
  TC caps drive force at `0.98×` ellipse remainder when `tc &&
  !handbrake && brake<0.2`; ABS mode when `abs && brake>0.05`, axle fx cap
  front `0.97×`/rear `0.82×` capLong (EBD-style), `absActive` also needs
  speed >2 m/s (7.2 km/h); locked flags brake>0.3 & >3 m/s. Stability:
  yaw-moment toward steer intent when `stability>0 && speed>2 m/s &&
  !handbrake`, gain `3.2×stability×yawInertia`, cap
  `stability×mass×g×wheelbase×0.22`, plus drag `0.4×stability×mass`
  when |yaw err|>0.25. AI cars forced `{abs,tc,autoGear:true,
  stability:0.4}` (`game.js:1111`).
- **Tyres constants exist but unused by vehicle:** `tyres.js` exports
  `ABS_SLIP_LIMIT=0.15`, `ABS_SLIP_LIMIT_RANGE=[0.14,0.20]`,
  `TC_SLIP_LIMIT=0.08`, `TC_MIN_SPEED_KMH=27`, `TYRE_COMPOUNDS` with
  `pIdeal` 22.5–31.5 psi — `vehicle.js` imports only
  `surfaceGrip/tyreGripForce/longitudinalGrip`, so none gate intervention.
- **Auto gear:** `drivetrain.js` throttle-shaped upshift
  `0.58+0.39·thr^1.3` ×redline (0.96 closed throttle), kickdown
  thr>0.85 & rpm<0.60×redline, braking downshift <0.52×, low-rpm
  <max(1.7×idle,(0.32+0.12·thr)×redline), auto-reverse latch, paddle
  override 2.5 s. No per-car UP/DOWN rpm, slip inhibit, autoClutch/blip
  assists (clutch is a binding; shifting always rev-matched internally).
- **Fuel/damage/wear:** fractions 0–1 only. Fuel burn
  `1.5e-5 + thr·(hp/600)·3e-4 + (rpm/redline)·2e-5` /s (full tank
  ~40–90 min `[EST]` comment), mass −35 kg empty `[EST]`; no litres/tank/
  rate. Damage: collision hard 20 m/s hit ≈0.35, car-car cap 0.45/side;
  effects drive ×(1−0.25·dmg), grip ×(1−0.15·dmg), brakes ×(1−0.2·dmg),
  steer pull 0.015·dmg rad; no damage % setting/multiplier. Tyre wear
  `slipPower·2e-7`/s, grip ×(1−0.12·wear); temp starts 92 °C, target
  88+min(38, slipPower·0.05), τ=12 s; no wear multiplier/blankets.
- **Setup:** **no car-setup screen, schema, save/load, or physics hooks
  exist** (`src/ui/` has select/settingsScreen/hud/apps/…; "setup" in
  select.js is race setup). Car data (`cars.js`) is fixed per car:
  gears/finalDrive/tyreGrip/downforce scalar/brakePower; class geometry
  defaults in `vehicle.js CLASS_GEO` incl. brakeBias road 0.63 / gt3 0.60
  / formula 0.57 / classic 0.62 / drift 0.60 (FWD floor 0.68), aero front
  frac 0.45 gt3/formula. No pressure/camber/toe/caster/wing clicks/
  springs/dampers/ARB/diff/ride-height anywhere.
- **HUD/line:** hud.js TC/ABS cells show ON/OFF (or number if supplied)
  + `ac-active` class from `state.tcActive/absActive` — flash-while-
  intervening principle already met; no level, toast, SC pill, greyed/
  forbidden state, Ctrl+A/T/G/I keys. `track.racingLine` exists for AI
  only; no ideal-line ribbon/toggle. No server-policy caps (no server).

## 4. Mismatches (recon vs current, severity order)

1. **Preset values disagree between the two UIs.** settingsScreen:
   Gamer stability 1.0, Racer 0.5 — matches sourced AC1 core (100%/50%).
   select.js: Gamer 0.5, Racer 0.25 — matches nothing sourced. Same
   settings object therefore shows different preset identity per screen
   (e.g. default 0.5+autoGear = Gamer in select, Custom in settings).
2. **Boolean ABS/TC vs levels+policy.** No Off/Factory/On, no ACC 1–12/
   1–8, EVO 1–10, TC2, ESC, ECU map; Pro approximates Factory as off
   (documented in UI, but a GT3 in Pro loses factory electronics AC1
   would keep). Direction-flip trap (§1) unhandled because levels absent.
3. **TC has no min-speed gate** (recon 25–30 km/h) and no slip limit —
   cuts at launch/hairpin where AC1 would spin; exported
   `TC_SLIP_LIMIT/TC_MIN_SPEED_KMH` are dead constants. ABS brake gate
   0.05 vs CSP-example 0.015 `[EST]`, speed gate 7.2 vs 5 km/h `[EST]`;
   no dump curve/hysteresis/rate — instant force cap instead.
4. **Missing assist rows:** autoClutch (+at-start), autoBlip, ideal line,
   standing-start, auto pit limiter, damage %, fuel rate, tyre wear ×,
   blankets, slipstream ×, visual damage. Gamer/Racer therefore cannot
   express their sourced auto-clutch/blip content; Racer autoGear=false
   is an assumption (sourced core silent on gearbox).
5. **No setup system at all** vs §2: no tabs/schema/presets Safe-
   Aggressive-Wet/save-load/readouts (LAST READINGS, Car Status, FRONT
   AERO VARIATION), and no physics consumers for any §2 number. Fixed
   class brakeBias (gt3 0.60) sits above ACC Safe 0.58/Aggressive 0.565
   and AC1 GT 0.57 `[EST]`; road 0.63 vs 0.62 `[EST]` — close, unadjustable.
6. **Units are fractions, not setup units:** fuel 0–1 (no L/tank/est-laps),
   damage 0–1 (no 0–100% multiplier), wear 0–1 (no 0–3×), stability 0–1
   in settings vs 0–100 in select (converted, but preset bug #1 rides on
   it). Tyre temp start 92 °C vs blanket core ~65–70 °C `[EST]`/compound
   windows in TYRE_COMPOUNDS (street 75–85, slickM 75–105).
7. **HUD incomplete:** ON/OFF only — no level number, change toast, SC/ESC
   pill, forbidden/hidden states, live-adjust keys (Ctrl+A/T/G/I, bias).
8. **Stability step** 5% everywhere = EVO step; AC1 launcher 10% `[EST]`
   — pick one and label it; fade gate 7.2 km/h vs 15 km/h `[EST]` target,
   and no 50%-catches->12° playtest criterion recorded in code.

## Fix order for build:
1. Unify presets in one module (settingsScreen values: Gamer 100% /
   Racer 50% / Pro factory-approx-off), import into both UIs; decide
   default = Racer or Custom-on-purpose and persist `preset` id.
2. Extend `settings.assists` (back-compat migration): policy tri-states,
   `absLevel/tcLevel/tcCut/escLevel/ecuMap` with per-car min/max,
   autoClutch/autoClutchStart/autoBlip/idealLine, damagePct, fuelRatePct,
   tyreWearX, blankets, slipstreamX; internal `strength01` mapping (§1).
3. Wire physics gates: TC min-speed 28 km/h `[EST]` + slip-limit lerp,
   ABS brake gate 0.015 / fade 5 km/h `[EST]` + dump curve; consume or
   delete dead `tyres.js` slip constants; stability fade 15 km/h `[EST]`.
4. Setup data model + schema (§2 seed tables, `[EST]` flagged in code),
   class defaults (§2.3), Safe/Aggressive/Wet presets, localStorage
   save/load + clamp/revert-to-Safe on wrong car.
5. Physics hooks in order of feel: tyre pressure/compound, brake bias/
   power, wing/splitter→downforce+drag, diff preload/power/coast,
   camber/toe, springs/ARB/ride height, dampers, gear/final-drive, fuel L.
6. Setup screen shell (ACC 6 tabs, `#0A0A0C`/`#D90504`, help card,
   stepper rows, LAST READINGS + FRONT AERO VARIATION; AC1 extras unlock
   by class) reachable from pit/pause, live-adjust keys for TC/ABS/bias.
7. HUD levels + toast + SC pill + forbidden/hidden states; ideal-line
   baked ribbon (1.8 m/0.55/+0.03 m/fade 250 m `[EST]`) + Ctrl+I;
   Ctrl+A/T/G live toggles.
8. Session/server caps last (policy ceilings, damage/fuel/wear rates,
   EVO Free/Pro/Expert) applied over local preset, shown greyed in UI.
