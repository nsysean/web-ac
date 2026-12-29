# Physics feel audit — WEB-AC vs Assetto Corsa (exact-clone target)

Scope: `src/physics/vehicle.js` (bicycle model, `CLASS_GEO` defaults) audited against
`recon/physics/{tyre-model,tyre-compounds-deep,assists,assists-levels-deep,setup-tuning,
weather-time-grip,ffb-damage-fuel}.md`. No code changed; §10 is the coordinator's apply-list.
Numbers marked *derived* are computed from the code/recon μ (Kunos publishes no braking-distance
table); recon values marked † in the source are inferred, not Kunos-exact — keep that labelling.

## Verdict in one paragraph

The skeleton is right (friction ellipse, load transfer, speed-sensitive lock, ABS/TC/SC hooks,
surface scalar), but four calibrations make it feel like a generic arcade model rather than AC:
(1) steering lock collapses with speed far faster than any AC car, so tight/medium corners can't
reach peak slip angle; (2) one brake capacity (11.5 m/s²) for every class makes a formula car
brake exactly like a GT3 and both ~35% longer than AC μ+downforce implies; (3) assists are
perfect, level-less force caps with no Gamer/Racer/Pro presets and no Factory tri-state, so
Pro ≠ AC Pro; (4) load sensitivity is ~3× too weak, so downforce grip is over-rewarded while
base μ is under-set — the two errors cancel at one speed and diverge everywhere else.

---

## 1. Steering lock & speed sensitivity — GAP #1 (biggest feel error)

Current (`vehicle.js:126-131,362-364`): low-speed lock road 33.2°, GT3 27.5°, formula 21.8°,
classic 31.5°, drift 39.0° — all plausible AC road-wheel locks. But
`maxLock = lock / (1 + (v/13)^1.35)`, floor 0.035 rad (2.0°):

| km/h | 0 | 50 | 80 | 100 | 150 | 200 | 250 |
|---|---|---|---|---|---|---|---|
| road | 33.2° | 15.9° | 10.9° | 8.8° | 5.7° | 4.1° | 3.1° |
| GT3 | 27.5° | 13.1° | 9.0° | 7.3° | 4.7° | 3.4° | 2.6° |
| formula | 21.8° | 10.4° | 7.1° | 5.8° | 3.7° | 2.7° | 2.0° (floor) |

AC reference: in wheel mode Steering Gamma/Filter/**Speed Sens. are neutral 1.00/0.00/0.00**;
AC sets per-car lock/soft-lock against a 900/1080° driver rotation — lock does **not** shrink
with speed (`ffb-damage-fuel.md` §1). Setup steer ratio is ~10–16:1 (`setup-tuning.md` §3),
i.e. the *ratio* is fixed per car. Speed-sensitive lock is a pad/keyboard aid, and even as an
aid the current curve is too aggressive: a 25 m-radius hairpin needs geometric
δ ≈ atan(2.7/25) ≈ 6.2° **plus** peak slip angle 7–8° (street 7.2–7.6°, F1 ≈5.5°;
`tyre-model.md` §1–2) ≈ 13–14° at the wheel, but at 50–80 km/h the model only allows
9–16° (GT3: 13.1°→9.0°). Result: chronic mid-corner understeer saturation, no way to reach
peak front slip, trail-braking rotation feels dead. The countersteer bonus
(`|s|>4 ⇒ lock ×1.0–1.5`, :364) only helps once already sliding sideways >4 m/s.

Steer rate 3.0–5.5 rad/s (172–315°/s road-wheel, full lock in 0.12–0.16 s) is also too fast:
twitchy on keys/pad, no gamma/filter. AC neutral is gamma 1.0/filter 0 for wheels; pad needs
the opposite treatment (smoothing), currently absent.

**Fix (pad/keyboard curve; wheel = fixed lock, speed-sens 0):**
```js
maxLock = lock / (1 + Math.pow(speedAbs / 28, 1.6));  // was /13, ^1.35
maxLock = Math.max(maxLock, 0.055);                    // 3.2° floor, was 0.035
```
Gives GT3 20.7°@50, 16.3°@80, 13.8°@100, 9.5°@150, 6.9°@200, 5.2°@250 (road ×1.21, formula
×0.79, drift ×1.42) — hairpin slip reachable, fast corners still calmed. Steer rate: road/GT3
2.2, formula 2.0, classic 1.9, drift 3.2 rad/s toward lock; ×1.6 faster when returning toward
centre/countersteering (catching slides must stay quick). Add input gamma 1.15 (pad) / 1.0
(wheel) and a 60 ms steer filter on pad only.

## 2. Braking — GAP #2 (one number for every class)

Current (`vehicle.js:214-219`): default `brakePower=1 ⇒ brakeDecel = 11.5 m/s²` for **all**
classes, demand `brakeTotal = brake · mass · 11.5` (:460), then ellipse-capped. So GT3 and
formula braking is demand-limited, identical, and far below what their μ+downforce can do;
road/classic are tyre-limited below demand (lockup/ABS always active at full pedal).

*Derived* stopping distances (analytic, capLong≈μFz, ABS at 97% of μ, +drag/rolling;
current vs proposed §10 values):

| class | μ now → AC | 100–0 now | 200–0 now | 100–0 target | 200–0 target |
|---|---|---|---|---|---|
| road | 1.02 → 1.10 street / 1.25 semi | ~39 m | ~154 m | ~36 m | ~144 m |
| GT3 | 1.35 → 1.43 med (1.35 hard) | ~33 m | ~133 m | ~27 m | ~98–110 m |
| formula | 1.55 → 1.65–1.78 | ~33 m | ~133 m | ~22 m | ~72–85 m |
| classic | 0.95 → 0.95 SV / 1.15 vintage | ~42 m | ~168 m | ~38 m | ~152 m |
| drift | 1.12 → ~1.18 semi | ~36 m | ~139 m | ~34 m | ~133 m |

μ anchors: street 1.10, DTM/GT slick med 1.43, Huayra-type 1.51/1.48, F3 1.78
(`tyre-model.md` §1; `tyre-compounds-deep.md` §1). AC brake *power* is a setup % (80–100%,
default 98–100) scaling max torque, bias GT 54–60% typ. 56–58, road 60–70
(`setup-tuning.md` §3). Current bias GT3 0.60 is at the stable edge — move to 0.57; road 0.63
✓, formula 0.57 ✓, classic 0.62 ✓.

**Fix:** per-class `brakeDecel` in `CLASS_GEO` (demand ceiling, ellipse still caps):
road 13, GT3 19, formula 34, classic 12, drift 14 m/s²; `brakePower` setup % multiplies it
(0.8–1.0). That alone separates the classes to the target column; μ/DF changes (§3–4) finish it.
Caveat: ellipse caps are `clamp(|longitudinalForce(0.14)|, 0.55, 1.25)·μFz` (:482-483) and
lateral cap up to 1.25 μFz (:515-516), force clamp 1.35 μFz (:56) — if `tyres.js` returns near the
1.25 ceiling, effective μ is 25% above the table. Pin capLong/capLat to 1.0·μFz (AC ellipse is
√(Fx²+Fy²) ≤ μFz, `tyre-model.md` §2) and put compound grip in μ, not in hidden multipliers.

## 3. Grip μ & load sensitivity — GAP #3

Base μ is 0.05–0.15 low per class (table §2; GT3 1.35 = the *hard* compound, default should be
medium 1.43). Worse, load sensitivity: current
`μ /= 1 + 0.06·max(0, FzAxle/6500 − 1)` (:445-446) — a GT3 axle doubling its load loses ~4% μ.
AC: `LS_EXPY` 0.49–0.60 F3, 0.76–0.78 DTM/GT, 0.82 street, 0.85 vintage
(`tyre-model.md` §1, `tyre-compounds-deep.md` §5), i.e. μ ∝ (Fz/Fz0)^(LS−1): doubling load
costs GT ~15% μ, formula ~30%. This is why aero grip (§4) feels free and why load transfer
barely costs grip (the extra `1−0.10·imb²` term, max −10%, partially masks it laterally only).

**Fix:** per-class `lsExp` (road 0.82, GT3 0.76, formula 0.60, classic 0.85, drift 0.80),
`μAxle = μ · ((FzAxle/2)/Fz0)^(lsExp−1)`, Fz0 ≈ 3400 road / 3200 GT3 / 2600 formula /
2600 classic / 3400 drift N per tyre; delete the 6500 N term, keep imbalance term at 0.06.
Also split μx/μy via `CX_MULT` (1.04–1.08 sporty, ~1.2 race; `tyre-model.md` §1):
longitudinal μ = μy × 1.05 road, ×1.10 GT3/formula — braking slightly stronger than cornering,
as in AC. Peak slip angle/falloff belong in `tyres.js`: verify FLA 7.5° road, 7.6° GT3 med,
5.6–6.0° formula, falloff 0.85–0.92 (`tyre-model.md` §2) — the vehicle probe/lateral stretch (:47-72)
normalises stiffness to ~80% peak at 0.06 rad (3.4°) for every class, flattening exactly the
class difference AC drivers feel; make probe target class-dependent (formula peak earlier).
(Per-axle `latF/latR` stiffness balance 0.86–0.96/0.98–1.13 already exists — keep it; it is
balance, not μ, and does not substitute for load-sensitive μ.)

Tyre condition is near-inert: `tyreCond` 0.96–1.00 over a single 95 °C optimum (:442), wear
−12% max but wear rate `slipPower·2e-7`/s (:640) ≈ 5e-5/lap — never happens. AC windows:
street 75–85 °C, semi 75–100, GT3 med 75–105, formula 90–125; outside-window loss is a subtle
plateau, not a cliff (`tyre-compounds-deep.md` §1). Wear grip loss ~0.3%/lap GT3 med, 0.85%/lap
soft, life 25–40 / 3–6 laps. **Fix:** per-class window [tLo,tHi] above, cond = 1.0 in window →
0.94 at ±30 °C outside; wear rate ×60 (≈0.003/lap at typical slipPower) with cond floor 0.88;
start temp = window centre only with blankets, else ambient+10 (cold out-lap is AC character).

## 4. Downforce — GAP #4 (formula absurd, GT3 high, balance fixed)

`_downforce: DF = raw · 3.0 · q`, q=½·1.225·v² (:260-267). *Derived* DF (kg) @200/@250 km/h,
assumed masses road 1250 / GT3 1300 / formula 800 kg:

| class | raw | DF@200 | DF@250 | DF/weight@250 | verdict |
|---|---|---|---|---|---|
| road | 0.08 | 46 kg | 72 kg | 0.06 | ✓ negligible |
| GT3 | 1.15 | 665 kg | 1039 kg | 0.80 | high; target ~550/@200 |
| formula | 2.40 | 1387 kg | 2168 kg | 2.71 (3.90@300) | too much, esp. with weak load sens. |
| classic | 0.02 | 12 kg | 18 kg | 0.02 | ✓ |
| drift | 0.15 | 87 kg | 135 kg | 0.11 | ✓ |

With current μ that gives formula μ(g+DF/m) ≈ 42 m/s² @200 — 4 g+ cornering potential before
the 1.25 ellipse multiplier. AC aero is wing clicks (GT rear 0–12, mid 4–7; splitter 0–5;
several km/h top speed per few clicks, `setup-tuning.md` §3) with front-aero-% balance readout.
Current `aeroFrontFrac` is hard-coded 0.45 GT3/formula (:206), no setup hook, induced drag
fixed 0.05·DF (:557) regardless of wing.

**Fix:** raw GT3 1.15→0.95 (≈549 kg@200, 858@250), formula 2.40→1.90 (≈1098@200, 1716@250,
2.47×weight@300) **together with** §3 load sensitivity (net formula lateral ≈2.6–3.0 g @200,
GT3 ≈1.9 g — AC-like). Expose `wingRear 0–12 / splitter 0–5`: DF ×(0.82+0.045·wingRear)
rear share, aeroFrontFrac = clamp(0.45 + 0.012·splitter − 0.008·(wingRear−6), 0.36, 0.54),
induced-drag coeff 0.035+0.004·wingRear. Road/classic/drift unchanged.

## 5. Assists presets Gamer/Racer/Pro — GAP #5 (absent in vehicle layer)

Current default `{abs:true, tc:true, autoGear:true, stability:0.5}` (:171) is none of the AC
presets, and there is no preset object, tri-state, or per-car electronics anywhere in
`vehicle.js`. AC (`assists.md` §2–3, `assists-levels-deep.md` §3; † = inferred cells):

| setting | Gamer | Racer | Pro |
|---|---|---|---|
| auto gear / clutch / blip | On/On/On | Off/On/On | Off/Off*/Off* |
| ideal line | On | On† | Off |
| ABS policy | On (forced) | Factory† | **Factory** |
| TC policy | On (forced) | Factory† | **Factory** |
| **stability** | **100%** | **50%** | **0%** |
| mech. damage | 0%† | reduced† | 100% |
| fuel / tyre wear | Off/Off† | 1×/1×† | 1×/1× |
| blankets | On† | On† | Off† |

*Factory* = only if the real car has it — a historic/formula car on Pro has **no** ABS/TC;
current code forces both on every class, which alone breaks exact-clone Pro. Server policy caps
player settings (`ABS_ALLOWED/TC_ALLOWED 0/1/2`, `STABILITY_ALLOWED`, rates %;
`assists-levels-deep.md` §6). Any manual edit → Custom.

**Fix:** implement presets exactly as `assists.md` §7 table (gamer/racer/pro objects given
there), `absPolicy/tcPolicy: 'off'|'factory'|'on'`, per-car `hasABS/hasTC` (road/GT3 true,
formula/classic false, drift false TC/true ABS†), effective = policy ∧ car. Default new
player = Racer, league/realism = Pro. Stability stored 0–100 (step 10 AC1 UI), vehicle
receives /100.

## 6. ABS / TC / stability behaviour — GAP #6 (perfect caps vs AC slip limits)

**ABS now:** ellipse cap (:517-542) — brake force is clipped to exactly 0.96× the friction
ellipse cap with combined-slip lateral weighting (a parallel-wave improvement over full
lateral preservation, still a perfect cap). That is *better* than perfect threshold
braking, with no pedal kick, no cycling, active down to 2 m/s. AC: per-wheel slip-ratio limit
`SLIP_RATIO_LIMIT` 0.14–0.20 optimum, `RATE_HZ=250`, brake torque dumped/reapplied around
−limit; pedal is a request, ABS a ceiling; result slightly **longer** than perfect threshold,
steering retained (`assists.md` §4.1, `assists-levels-deep.md` §2.1). Levels are per-car LUT
clicks; ACC-style 1–12 higher=stronger must not be conflated with AC1 TC direction (below).

**TC now:** drive force instantly scaled to 98% of ellipse remainder (:489-500), at any speed
including launch, no slip target, no cut ramp. AC: `SLIP_RATIO_LIMIT≈0.08`, 80–150 Hz,
**inactive below 25–30 km/h** (launches/hairpins can still spin — replicate or starts feel
dead), torque cut ∝ excess slip with ramped restore, no brake-based TC; AC1 higher TC click =
*less* intrusive (inverted vs ACC) (`assists.md` §4.2, `assists-levels-deep.md` §2.2).

**Stability now:** yaw damper toward kinematic steer intent whenever error ≠ 0 (:578-592),
gain `3.2·stability`, cap `0.22·stability·m·g·L`, plus ESC drag — at the 0.5 default it fights
normal rotation all lap. AC SC is a slide catcher: 100% very hard to spin/dulls drift, 50%
catches big slides, 0% none; no public threshold table (`assists.md` §4.6).

**Fix (concrete):**
- ABS: slip-limit model, limit = lerp(0.20 weak → 0.10 strong, level01), default level ⇒ 0.15;
  gate brake>0.02 & speed>5 km/h; dump ∝ excess (3% over ⇒ ~50% release, 15% ⇒ full, per CSP
  example in `assists-levels-deep.md` §2.1), hysteresis 0.02, update at physics substep;
  cap achievable decel at 0.97×ellipse (the AC "slightly longer" tax). Lamp only while dumping.
- TC: limit = lerp(0.16 → 0.05, strength01), default 0.08; gate speed>28 km/h; torque cut
  `clamp(1−(κ−limit)·8, 0.15, 1)`, attack 20 ms / release 150 ms smoothing state; store
  `strength01` internally, map AC1 clicks inverted in UI only.
- SC: deadband — intervene only if |rear slip angle| > 6°+8°·(1−stability) (100%⇒6°, 50%⇒10°,
  0%⇒never) or |yawErr|>0.15 rad/s; then current yaw-moment form with gain 3.2→2.4 and
  mCap 0.22→0.16; fade <15 km/h; handbrake exempt (already). 50% must catch >~12° slides only
  (`assists.md` §7.3 tuning target).

## 7. Surface grip: Dusty → Optimum — GAP #7 (scalar exists, evolution doesn't)

Vehicle takes `surface.grip` as a multiplier (:92-117) — if the session layer passes the AC
scalar, Dusty 0.86 … Optimum 1.00 works today. But nothing in `vehicle.js` owns the preset
table, randomness roll, lap-gain evolution, or session transfer, and the both-forms heuristic
(:108-114) misfires: session grip 0.86 on grass becomes 0.86×0.45=0.387, whereas AC grip %
multiplies tyre μ on tarmac and grass/gravel have their own `surfaces.ini` μ
(`weather-time-grip.md` §2.4). AC current table (start±rand / transfer / laps-per-+1%):
Dusty 86±1/50/30, Old 89±3/80/50, Slow 96±1/80/300, Green 95±2/90/132, Fast 98±2/80/700,
Optimum 100±0/100/1 (`weather-time-grip.md` §2.4; lap-gain disputed vs old FAQ — use current).
Feel: 100→95% ≈ +1–2 s/GT lap, 86% is drift-ice. Weather presets themselves have **zero** grip
effect in vanilla AC; ambient 10–36 °C, road = ambient+offset (default 26/+11)
(`weather-time-grip.md` §2.1–2.3) — don't couple rain/fog visuals to μ in AC1 mode.

**Fix:** session layer owns `{preset, gripPct}`: init `start + rand(−r,+r)`, +1% per LapGain
cumulative laps (all cars), cap 100, transfer % of gained grip to next session; pass explicit
`trackGrip` separate from surface name. Vehicle: `μ *= trackGrip` on asphalt/pit/kerb only;
grass 0.45 / gravel 0.38 / kerb 0.88 dry (kerb ×0.5 wet if wet mode) unscaled by trackGrip.
Delete the |grip−nameMult|<0.08 heuristic once callers pass both fields. Default hotlap =
Optimum 100, league race = Green 95.

## 8. Damage & fuel rates — GAP #8

**Damage now:** one scalar 0–1; effects power −25%, μ −15%, brake −20%, constant steer pull
+0.015 rad (0.86°, always same direction) (:410,444,460,365). No zones, no damage-% session
scaling in `addDamage`, no aero/suspension/engine split. AC: body damage 4 sides (max impact
km/h), aero elements lose DF/drag by direction (front hit ⇒ splitter DF loss + understeer,
rear ⇒ wing loss + instability), suspension 4 corners (camber/toe offset, pull, vibration),
engine life 1000→0 from over-rev/over-boost, gearbox damage from bad H-shifts; session Damage
0–100% scales all (`ffb-damage-fuel.md` §2). Recon replicate spec: Δv<8 km/h no damage,
zone += ((Δv−8)/70)^1.5·Damage%, frontDF ×(1−0.45·aeroF), rearDF ×(1−0.5·aeroR),
drag ×(1+0.25·max(bodyF,bodyR)), toe/camber offset 1.5°·susp, engine life −(rpm−redline)/1000·8/s.

**Fix (minimum feel set):** zones `{bodyF/R/L/R, aeroF, aeroR, susp[4], engineLife}` fed by
impact Δv+direction (collision layer), `damagePct` session multiplier (Gamer 0/Racer 50†/Pro
100); steer pull ∝ (suspFL−suspFR) signed, not constant; aero DF split per §4 hooks; power
×(0.55+0.45·life/1000) below 400 life. Keep scalar `state.damage` = max zone for HUD compat.

**Fuel now:** fraction only; burn = 1.5e-5 + throttle·(hp/600)·3e-4 + rpmFrac·2e-5 /s
(:629-632) ⇒ full tank ≈209 min @150 hp, 130 @300, 79 @550, 52 @900 (avg throttle 0.65).
Mass swing fixed 35 kg full→empty (:425) regardless of tank. AC: burn L/s = rpm·gas·K/1000,
K≈0.00145–0.00167 road/GT examples, 0.0044 big GT; GT3 2.5–3.5 L/lap (0.45–0.55 L/km),
tank GT3 100–120 L, refuel 10 L/s, mass 0.74 kg/L (100 L ≈ 0.3–0.5 s/lap)
(`ffb-damage-fuel.md` §3). Current GT3-equivalent is accidentally right (550 hp ⇒ 2.3% tank/lap
⇒ ~2.5 L on 110 L) but a 300 hp road car burns 0.71 L/lap on a 50 L tank — ~2× too frugal —
and 35 kg swing understates GT3 (81 kg) by >2×, killing the fuel-load lap-time arc.

**Fix:** per-car `tankL` (road 55, GT3 110, formula 110, classic 70, drift 60) + `consumptionK`
(road 0.0011, GT3 0.0016, formula 0.0028, classic 0.0016, drift 0.0013; calibrate to L/lap
table), burn L/s = rpm·throttle·K/1000 × fuelRatePct/100 (0 = Gamer off), mass += fuelL·0.74
at tank position (frontFrac shift ±0.01 over stint optional), state exposes `fuelL, fuelPerLap`
(3-lap rolling), low-fuel at max(5 L, 2 laps), refuel 10 L/s, cut at 0 with sputter <0.5 L.

## 9. Smaller gaps (ranked)

9. **Setup hooks missing in vehicle:** pressure/camber/toe/springs/ARB/dampers/diff have no
   parameters to receive setup UI values. Minimum feel set: diff power/coast/preload
   (GT 25–60/30–50%, preload ~60 Nm AC, 50–140 ACC; `setup-tuning.md` §3) as yaw-on/off-throttle
   term; brake bias/power live (§2); wing/splitter (§4); steer ratio 10–16 list mapping to lock.
   Pressure: hot targets street 30–33, semi 28–30, GT3 26–28, formula 21–24 psi, μ penalty
   ~1%/(1.5 psi)² off ideal (`tyre-compounds-deep.md` §2) once pressures exist.
10. **FFB/rumble signal:** state rumble = kerb/off-track only (:681-685). AC feel signatures:
    torque builds with front load, lightens on understeer, ABS buzz, kerb thump
    (`ffb-damage-fuel.md` §1). Export `steerTorqueProxy = fyF·(0.04+0.02·speedFrac)` normalised,
    drop 50% within 100 ms when |αF| > FLA; ABS square-wave 0.4@10 Hz, TC 0.25@15 Hz in rumble
    mix; effect sliders Kerb/Road/Slip/ABS default pad 40/20/30/40, wheel 10/0/0/10.
11. **Yaw damping crutch:** `mz -= yawInertia·yaw·(0.06+1.6/(v+5))` (:566) is strong at low
    speed (0.38/s @0) and halves under handbrake — masks tyre-model yaw behaviour; halve the
    1.6 term once §1 steering lands, retest spin recovery at SC 0.
12. **Reverse/low-speed:** reverse cap ~47 km/h, kinematic blend <5 m/s — fine, keep.

## 10. Coordinator apply-list (in order, each independently testable)

```js
// CLASS_GEO additions/changes (vehicle.js:126-131)
road:    { tyreGrip:1.10, brakeDecel:13, lsExp:0.82, fz0:3400, cxMult:1.05, steerRate:2.2, tankL:55,  consumptionK:0.0011, tWindow:[75,85],  hasABS:true,  hasTC:true  }
gt3:     { tyreGrip:1.43, brakeDecel:19, lsExp:0.76, fz0:3200, cxMult:1.10, steerRate:2.2, downforce:0.95, brakeBias:0.57, tankL:110, consumptionK:0.0016, tWindow:[75,105], hasABS:true, hasTC:true }
formula: { tyreGrip:1.68, brakeDecel:34, lsExp:0.60, fz0:2600, cxMult:1.10, steerRate:2.0, downforce:1.90, tankL:110, consumptionK:0.0028, tWindow:[90,125], hasABS:false, hasTC:false }
classic: { tyreGrip:1.05, brakeDecel:12, lsExp:0.85, fz0:2600, cxMult:1.02, steerRate:1.9, tankL:70,  consumptionK:0.0016, tWindow:[50,90],  hasABS:false, hasTC:false }
drift:   { tyreGrip:1.18, brakeDecel:14, lsExp:0.80, fz0:3400, cxMult:1.05, steerRate:3.2, tankL:60,  consumptionK:0.0013, tWindow:[75,100], hasABS:true,  hasTC:false }
```
1. Steering curve `/13,^1.35,floor.035` → `/28,^1.6,floor.055` (pad/keys; wheel fixed lock) + steer rates above. **Test:** GT3 full-lock δ @80 km/h = 16.3°; hairpin R25 @60 reachable peak slip.
2. `brakeDecel` per class (demand), ellipse caps pinned to 1.0·μFz. **Test:** 200–0 GT3 98–110 m, formula 72–85 m, road ~144 m, ABS on, Optimum grip.
3. μ per class + load sensitivity `(Fz/2/fz0)^(lsExp−1)` + cxMult longitudinal. **Test:** GT3 lateral @200 km/h ≈1.9 g, formula ≈2.6–3.0 g, road ≈1.05 g.
4. Downforce raw GT3 0.95 / formula 1.90 + wing/splitter hooks (§4). **Test:** DF@200 GT3 ≈549 kg, formula ≈1098 kg; wing 0→12 costs top speed, adds rear stability.
5. Presets Gamer/Racer/Pro (§5 table, SC 100/50/0, Factory tri-state, † cells flagged) + server caps. **Test:** Pro+classic ⇒ no ABS/TC lamps ever; Gamer ⇒ SC 100, damage 0, fuel off.
6. ABS slip-limit 0.15 default/250 Hz-equivalent/gate 5 km/h/0.97 tax; TC limit 0.08/gate 28 km/h/cut ramp; SC deadband 6°+8°(1−s). **Test:** TC inactive at launch <28 km/h; ABS distance ≥ threshold-braking distance; SC 50% ignores 8° slide, catches 14°.
7. Track-grip presets Dusty 86→Optimum 100 with randomness/lap-gain/transfer (§7); grass/gravel unscaled. **Test:** Green 95 ⇒ ~+5% braking distance vs Optimum; Dusty evolves +1%/30 cumulative laps.
8. Damage zones + damagePct (§8 formulas); fuel litres/K/mass 0.74 kg/L (§8). **Test:** 40 km/h front hit ⇒ aeroF≈0.31, front DF −14%, understeer; GT3 110 L⇒0 L swing = 81 kg, burn 2.5–3.5 L/5 km lap.
9. Tyre window/wear (§3): cond plateau, wear ×60. **Test:** cold street tyres (40 °C) ≈6% down; GT3 med −0.3% grip/lap.
10. Rumble/FFB proxy + effect sliders (§9.10); halve low-speed yaw damping (§9.11) and retest SC 0 spin recovery.

Items 1–3 are the feel; 4–6 are the AC identity; 7–10 are session realism. Do not ship 4
without 3 (aero grip explodes) or 2 without the ellipse-cap pin (hidden 1.25× μ).
