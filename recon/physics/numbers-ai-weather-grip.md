# AI / weather / grip-preset numbers — consolidated JS-ready sheet (WAVE3 R5)

Consolidates `ai-grip-presets-deep.md` + `weather-time-grip.md`, diffed against
current `src/race/ai.js`, `src/world/environment.js`, and their callers
(`src/core/game.js`, `src/ui/select.js`, `src/core/settings.js`).
**Exact** = published config/handbook value. **[EST]** = inference / WEB-AC
calibration target (Kunos publishes no strength→lap-time or grip%→lap-time
formula). Paste-ready constants in §6; current-code deltas in §5.

## 1. AI strength / aggression / variation

### 1.1 Sliders & presets (exact)
| Knob | Range | Default | Notes |
|---|---|---|---|
| Strength (`AI_LEVEL`) | 80–100% (AC + ACC) | **94** | >100 = mod territory only |
| Aggression (`AI_AGGRESSION`) | 0–100 | **50** (AC tuning) | ACC racecraft wants ≥90 — pick one, label it |
| Variation | explicit min–max (CM form) | strength−5 … strength | stock sign convention conflicted; do not clone ambiguity |

Named presets (exact event .ini): **Easy 88 · Medium 94 · Hard 98 · Alien 100**
(Medium 95 in one period test — version-dependent). Canonical combo
**94 / 50 / 5** (variant 95/50/5). AC starting combos: learning 88/40/5 ·
club 94/50/5 · fast 97–98/60–85/2–5 · Alien test 100/85/0–2.
ACC starting combos (skill/aggr): new 80–85/80–90 · clean 86–90/90–95 ·
within-2s 91–95/95–100 · fast lobby 96–100/100. Console 6 named levels have
**no published % equivalents** — do not invent.

### 1.2 Strength → lap delta [EST — calibration target, piecewise-linear]
Mechanism: corner-speed / braking-point / throttle-pickup scaling on the
fast-lane spline. Never top-speed cap, never rubber-banding.
`cornerFactor = 1/(1+delta)` is the derived uniform target-speed multiplier
that reproduces the delta if the whole lap were speed-scaled [EST].

| Strength | Lap delta vs 100 | +s / 100 s lap | cornerFactor [EST] |
|---|---|---|---|
| 70 | +11.0% | +11.0 | 0.9009 |
| 75 | +9.0% | +9.0 | 0.9174 |
| 80 | +7.0% | +7.0 | 0.9346 |
| 85 | +4.6% | +4.6 | 0.9560 |
| 88 Easy | +3.6% | +3.6 | 0.9653 |
| 90 | +2.7% | +2.7 | 0.9737 |
| 92 | +2.0% | +2.0 | 0.9804 |
| 94 Medium | +1.5% | +1.5 | 0.9852 |
| 96 | +0.95% | +0.95 | 0.9906 |
| 98 Hard | +0.55% | +0.55 | 0.9945 |
| 100 Alien | 0 | 0 | 1.0000 |

Rule: 1 pt ≈ 0.27–0.35% lap in 90–100; ~double below 85. Tuning: pole by
>1 s → +3, by tenths → +1–2, last by >1 s → −3; judge on quali, race feels
~1 pt harder [EST]. Quali offset +0.3% pace vs race [EST]; lap-noise
σ 0.15% @100 → 0.6% @80 [EST]; mistakes ∝ (100−skill) + pressure [EST].

### 1.3 Aggression bands (behaviour exact-ish, thresholds [EST])
Aggression moves **decision thresholds only**; clean-air lap time unchanged.
AC: 0–30 hesitates/queues/early-brake trap (too low) · **40–60 recommended
≈50** · 70–100 commits, contact risk, 100 can be suicidal.
ACC: <70 avoid · 80–90 learning · **90–100 keep; lower Skill, not Aggression**.
JS threshold anchors to interpolate [EST]:
`aggr 0: {gapAcceptM:14, defendGapM:6, sideLiftP:0.8, followGapS:0.9}` ·
`50: {9, 10, 0.4, 0.6}` · `90: {6, 14, 0.15, 0.45}` · `100: {4.5, 16, 0.05, 0.4}`.

### 1.4 Variation
94 + variation 5 → field **89–94%**, each driver drawn once (seeded) in range.
0% = single-file train. Higher = mistakes/daring/straight-line passes.

## 2. Track-grip presets (exact, current hosting/CM table — ship this)
Semantics: `start` = grip% at green; `randomness` = ±% rolled once;
`lapGain` = cumulative laps by **all cars** per +1%, cap 100;
`transfer` = % of *gained* grip kept next session.
`grip% = min(100, start ± rand + cumulativeLaps/lapGain)`;
`nextStart = start + transfer/100 × (endGrip − start)`.
Grip% multiplies tyre μ uniformly (vanilla AC: no line/off-line split).

| Preset | start | ±rand | transfer | lapGain | laps to 100% | grip @200 cum. laps |
|---|---|---|---|---|---|---|
| Dusty | 86 | 1 | 50 | 30 | 420 | 92.7 |
| Old | 89 | 3 | 80 | 50 | 550 | 93.0 |
| Slow | 96 | 1 | 80 | 300 | 1200 | 96.7 |
| Green | 95 | 2 | 90 | 132 | 660 | 96.5 |
| Fast | 98 | 2 | 80 | 700 | 1400 | 98.3 |
| Optimum | 100 | 0 | 100 | 1 | 0 | 100 |

Ordering trap: Slow (96) starts grippier than Green (95), evolves slower.
Provenance conflict (recorded): 2015 `tracks.ini` lapGains 18/50/60/10/20/1,
older FAQ starts 83/86/94/92/97/100 — starts stable, lapGain disputed; ship
current table. Grip→lap [EST, 100 s lap]: 98% ≈ +0.3–0.6 s · 96% ≈ +0.7–1.2 ·
95% ≈ +1.0–1.6 · 89% ≈ +2.5–4 · 86% ≈ +3.5–5.5 (μ linear, corner speed ~√μ).
ACC grip is labels only — GREEN→FAST→OPTIMUM→GREASY→DAMP→WET→FLOODED, each
dry label 20–40 pts of a 0–100 internal range, **not a %**; weekend
Fri green / Sat fast / Sun optimum. Clone label + spatial rubber/marbles/
wetness, not a % table.

## 3. Weather / time / temperatures

### 3.1 AC vanilla (exact)
7 static skies, **zero rain, zero grip effect** (grip is §2, separate axis):
`1_heavy_fog 2_light_fog 3_clear 4_mid_clear 5_light_clouds 6_mid_clouds
7_heavy_clouds`; server defaults `3_clear`+`7_heavy_clouds`, random slot per
session, no in-session transition. Time **08:00–18:00, 30-min steps, 1–360×**;
server `SUN_ANGLE` default 48, `TIME_OF_DAY_MULT` 0 = frozen.
Ambient **10–36 °C**; `road = ambient + roadOffset` (offset may be negative);
ship default **ambient 26 / offset +11 / variation ±1 → road ≈37 °C**
(FAQ says 26/32, Kunos manual example 18±2/+6±1 — no single canonical).
Wind example: speed random **3–15** (max 40), direction **30° ±15°**
(0=N, 90=E, points *toward*). Temps constant in-session.

WEB-AC visual mapping for the 7 skies [EST — AC publishes no cloud/fog numbers]:
| Preset | cloud | rain | fog | sun | ambOffset | roadOffset |
|---|---|---|---|---|---|---|
| Heavy Fog | 0.90 | 0 | 1.00 | 0.25 | −4 | +1 |
| Light Fog | 0.60 | 0 | 0.45 | 0.55 | −2 | +3 |
| Clear | 0.05 | 0 | 0.02 | 1.00 | 0 | +11 |
| Mid Clear | 0.25 | 0 | 0.02 | 0.90 | −1 | +9 |
| Light Clouds | 0.45 | 0 | 0.03 | 0.75 | −1 | +7 |
| Mid Clouds | 0.70 | 0 | 0.04 | 0.55 | −2 | +5 |
| Heavy Clouds | 0.95 | 0 | 0.06 | 0.35 | −3 | +3 |
| Light Rain (ACC ext) | 0.75 | 0.2 | 0.10 | 0.35 | −4 | +2 |
| Heavy Rain (ACC ext) | 1.00 | 0.7 | 0.18 | 0.20 | −6 | +1 |

### 3.2 ACC dynamic (exact inputs/recipes)
`ambientTemp` = mean only (actual = f(time,cloud); track simulated);
`cloudLevel` 0–1 step 0.1; `rain` 0–1 step 0.1; `weatherRandomness` 0–7
(0 static, 1–4 realistic, 5–7 sensational; SP variability 1–100%);
`hourOfDay` 0–23, `dayOfWeekend` 1/2/3, `timeMultiplier` 0–24.
Rain bands: **0 dry · ≤0.2 light · ≤0.5 rain · ≤0.7 heavy · 1.0 very heavy**;
rain >0.1 can override cloud; rain needs cloud first; simracer cap ≈ **2/3**
max rain/wetness. Surface evolution real-time (not ×timeMultiplier); weather
change sped up; forecast now/+10/+30 min.
Kunos recipes (cloud/rain/randomness exact; ambient [EST]):
sunny 0–0.4/0/1–3 (26 °C) · overcast-dry 0.6–1.0/0/1–3 (20) ·
anything 0.25–0.35/0.2/5–7 (22) · overcast-maybe-rain 0.6–0.9/0/4–7 (20) ·
light-med rain 0.6–0.8/0.1–0.3/1–3 (18) · med-heavy rain 0.6–1.0/0.45–0.8/1–3 (16).
Wet-grip scalar fallback [EST, aligns current env tiers]:
rain 0→1.00 · 0.2→0.87 · 0.5→0.75 · 0.7→0.66 · 1.0→0.60; kerb μ ×0.5 wet
[EST]; aquaplane μ→0.15 when film > drain capacity [EST]. Full ACC model is
water-film + spatial rubber/marbles/drying line, not this scalar.

## 4. What current code actually does

### 4.1 `src/race/ai.js` + caller
- No strength/aggression/variation config anywhere (no UI, no settings keys).
  `game.js:1118`: `skill = 0.62 + Math.random()*0.33` → **uniform 0.62–0.95,
  unseeded**; aggression never passed → defaults to skill (coupled 62–95).
  Seed (`1000+i*7919`) only drives personality (offset/noise/start delay).
- `speedScale = (0.82+0.18·skill)·0.95·(0.99+0.02·aggr)` applied to every
  line speed in `_targetSpeed`; `aPlan = plan·(0.86+0.14·skill)·(0.92+0.16·aggr)`,
  `plan = clamp(brakeFull·0.52, 5.2, 8.5)`. With aggr=skill:

| skill | speedScale | aPlan/plan | implied lap vs line [EST upper bound] | target (§1.2) |
|---|---|---|---|---|
| 0.62 (field min) | 0.887 | 0.965 | +12.7% | below 80 floor (+7% @80) |
| 0.80 | 0.921 | 1.019 | +8.5% | +7.0% |
| 0.88 Easy | 0.937 | 1.043 | +6.8% | +3.6% |
| 0.94 Medium | 0.948 | 1.061 | +5.5% | +1.5% |
| 0.95 (field max) | 0.950 | 1.065 | +5.3% | ~+1.2% |
| 1.00 Alien (unreachable) | 0.960 | 1.080 | +4.2% | 0 |

  (Inverse-speed bound; top-speed cap/accel shrink it, but the 0.95 safety
  factor alone makes even Alien ~4% off line pace — field is compressed
  into 0.887–0.950 target speed and shifted slow vs §1.2.)
- Aggression **does** change clean-air pace (+2% speedScale, +16% aPlan over
  0–1) — recon says it must not. Its only racecraft use:
  `safeGap = 4.5 + v·0.2·(1.15−0.4·aggr)`, follow cap, side-car steer clamp.
  No gap-acceptance/defend/lift-probability thresholds.
- Mistakes only `skill<0.65`, p=(0.65−skill)·0.3 per braking zone,
  0.35–0.75 s late-brake — almost never fires in the 0.62–0.95 field.
  Start delay 0.1–0.4 s, line offset ±(0.5+1.3(1−skill)) m, wander amp
  0.55(1.05−skill) m, steer rate 1.9+1.7·skill — all reasonable [EST keep].
  No quali offset, no lap noise, no weather/grip awareness in AI targets.

### 4.2 `src/world/environment.js` + callers
- **Grip presets: exact match** to §2 (`SURFACE_GRIP_PRESETS`, frozen).
  But `gripPercentFor` uses `floor(laps/lapGain)` (stepwise: Dusty @200 laps
  = 92, not 92.7), clamps [50,100], roll defaults 0. `transfer` stored, never
  used. Default `gripPreset='optimum'`, and **no caller ever passes
  gripPreset / gripRandomness / addLaps()** → always 100% in game.
- `env.gripFactor = surfaceGrip × wetGripFactor` is published but has **no
  consumer**. Physics instead uses `game.js:50`
  `WEATHER_GRIP = {clear:1, overcast:0.98, rain:0.72, fog:0.95}` — fog/overcast
  grip penalty contradicts AC zero-effect; rain 0.72 ≠ env rain 0.75, and
  light/heavy/storm tiers collapse to one value.
- Weather presets (11): 7 AC skies wetGrip=1 (correct) + lightRain
  rain 0.45/wet 0.87, rain 1/0.75, heavyRain 1/0.66, storm 1/0.60 —
  `rainAmount` saturates at 1 for 3 tiers, no ACC 0.2/0.5/0.7 band mapping.
  Cloud/sunF vs §3.1 [EST] mapping: clear 0.10/1.00, midClear 0.32/0.92,
  lightClouds 0.55/0.80, midClouds 0.80/0.56, heavyClouds 0.98/0.33,
  lightFog 0.55/0.45, heavyFog 0.70/0.20 (fogAdd 0.0105 → visibility
  ≈178 m at noon). Close enough visually; no per-preset ambient/road offset.
- **Preset identity is lost before it reaches env**: `select.js` offers
  7 AC + Rain; settings persist `timeClock`/`weatherPreset`, but
  `game._normalizeConfig` drops both, collapsing to coarse
  timeOfDay {dawn,noon,dusk,night} × weather {clear,overcast,rain,fog};
  `environment.set(timeOfDay, weather)` gets no opts. MidClear≡Clear etc.
- Temps/wind: ambient default 26, clamp 5–38 (AC 10–36), never set by game;
  derived road offset `11·sin(el)·(1−0.65·cloud)·(1−0.75·rain)`, night −2 →
  noon clear track ≈35.1 °C (vs server 37 / FAQ 32); explicit roadOffset
  clamp −6…+18. Wind default 6 m/s @225°, clamp 0–20, visual only.
  `trackC/ambientC/rainAmount/headlightsNeeded` published, unconsumed
  (headlights decided in game.js from coarse enums instead).
- Static only: visual lerp τ=0.65 s on preset change; no cloud/rain/
  randomness inputs, dynamic evolution, forecast, wetness/rubber field,
  marbles, drying line, or ACC grip labels. Time anchors extend past AC
  08–18 to dawn 6.5 / dusk 19.5 / night 22 / midnight (Sol/Pure extension).

## 5. Deltas that matter (ranked)
1. **Grip axis is dead**: exact presets exist but never selected, never
   rubbered-in, never read by physics; a contradictory coarse
   `WEATHER_GRIP` (fog 0.95!) drives μ instead.
2. **AI pace miscalibrated & unconfigurable**: 62–95 unseeded field, Alien
   unreachable, ~4% safety offset, aggression leaks into pace.
3. **Weather identity collapsed** at `game._normalizeConfig` (8 UI presets →
   4 coarse), so env's correct 7-sky table is mostly unreachable.
4. No dynamic weather / ACC inputs / spatial surface — by design gap, §3.2.
5. Minor: stepwise floor rubber-in, rainAmount saturation, ambient clamp
   5–38 vs 10–36, wind 225° default vs 30±15 example.

## 6. JS-ready constants
```js
export const AI_PRESETS = { easy:88, medium:94, hard:98, alien:100 };
export const AI_DEFAULTS = { strength:94, aggression:50, variation:5 };
// [strength, lapDeltaPct] — [EST] piecewise-linear, §1.2
export const AI_LAP_DELTA = [[70,11],[75,9],[80,7],[85,4.6],[88,3.6],
  [90,2.7],[92,2],[94,1.5],[96,0.95],[98,0.55],[100,0]];
export const lapDeltaPct = s => { /* lerp AI_LAP_DELTA, clamp 70..100 */ };
export const cornerFactor = s => 1 / (1 + lapDeltaPct(s) / 100); // [EST]
// field: strength_i = seededRand(strength - variation, strength)
export const GRIP_PRESETS = { // exact §2
  dusty:{start:86,randomness:1,transfer:50,lapGain:30},
  old:{start:89,randomness:3,transfer:80,lapGain:50},
  slow:{start:96,randomness:1,transfer:80,lapGain:300},
  green:{start:95,randomness:2,transfer:90,lapGain:132},
  fast:{start:98,randomness:2,transfer:80,lapGain:700},
  optimum:{start:100,randomness:0,transfer:100,lapGain:1} };
export const gripPercent = (p, laps, roll=0) => Math.min(100,
  p.start + roll * p.randomness + laps / p.lapGain); // continuous, no floor
export const transferGrip = (p, endGrip) =>
  p.start + p.transfer / 100 * (endGrip - p.start);
export const AC_WEATHER = { // cloud/fog/sun/offsets [EST], rain/grip exact 0
  heavyFog:{cloud:.90,rain:0,fog:1.00,sun:.25,ambOff:-4,roadOff:1},
  lightFog:{cloud:.60,rain:0,fog:.45,sun:.55,ambOff:-2,roadOff:3},
  clear:{cloud:.05,rain:0,fog:.02,sun:1,ambOff:0,roadOff:11},
  midClear:{cloud:.25,rain:0,fog:.02,sun:.90,ambOff:-1,roadOff:9},
  lightClouds:{cloud:.45,rain:0,fog:.03,sun:.75,ambOff:-1,roadOff:7},
  midClouds:{cloud:.70,rain:0,fog:.04,sun:.55,ambOff:-2,roadOff:5},
  heavyClouds:{cloud:.95,rain:0,fog:.06,sun:.35,ambOff:-3,roadOff:3} };
export const ACC_RECIPES = { // cloud/rain/randomness exact, ambient [EST]
  sunny:{cloud:[0,.4],rain:0,randomness:[1,3],ambientMean:26},
  overcastDry:{cloud:[.6,1],rain:0,randomness:[1,3],ambientMean:20},
  anything:{cloud:[.25,.35],rain:.2,randomness:[5,7],ambientMean:22},
  overcastMaybeRain:{cloud:[.6,.9],rain:0,randomness:[4,7],ambientMean:20},
  lightMedRain:{cloud:[.6,.8],rain:[.1,.3],randomness:[1,3],ambientMean:18},
  medHeavyRain:{cloud:[.6,1],rain:[.45,.8],randomness:[1,3],ambientMean:16} };
export const WET_GRIP = [[0,1],[.2,.87],[.5,.75],[.7,.66],[1,.60]]; // [EST]
export const CONDITIONS_DEFAULTS = { ambientC:26, roadOffsetC:11,
  variationC:1, windMs:[3,15], windDirDeg:30, windDirVarDeg:15,
  clock:[8,18], clockStepMin:30, timeMult:[1,360] }; // AC exact §3.1
```

Fix order for build:
1. Wire grip axis end-to-end: pass `gripPreset`+seeded roll into env, call `addLaps()` per completed lap (all cars), physics μ × `env.gripFactor`; delete `game.js WEATHER_GRIP` (fog/overcast back to 1.0). Continuous `gripPercent`, apply `transferGrip` on session change.
2. Stop collapsing weather/time: carry `weatherPreset`+`timeClock` through `game._normalizeConfig` into `environment.set(..., opts)`; keep coarse enums only as legacy aliases.
3. AI config: strength 80–100 (default 94, chips 88/94/98/100) + aggression 0–100 (50) + variation (5) in settings/UI; seeded per-driver draw in [strength−variation, strength]; remove unseeded 0.62–0.95.
4. Recalibrate AI pace to §1.2: `speedScale = cornerFactor(strength)` against an Alien-calibrated line (retire/raise the 0.95 safety to ~0.99 [EST] and verify by lap-time test per preset); aggression out of `speedScale`/`aPlan`, into §1.3 thresholds (gap/defend/lift/follow).
5. Rain tiers on ACC bands: rainAmount 0.2/0.5/0.7/1.0 with `WET_GRIP` lerp [EST]; per-preset ambient/road offsets from §3.1; ambient clamp 10–36 in AC mode.
6. Then dynamic layer (ACC): cloud/rain/randomness inputs + 6 recipes, seeded evolution, forecast +10/+30, spatial rubber/marbles/wetness + grip labels; AI target speeds × √gripFactor [EST] so AI slows in wet/dusty like the player.
