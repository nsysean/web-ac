# Reviewer 13/15 — Gameplay physics: actually drive

Probes: `sim.mjs` (node, pure physics modules, identical script every iteration,
logs `sim-iter<N>.log`) + `drive.mjs` (browser, real keys W/A/S/D/Space/E,
centreline-steering controller, Monza practice, BMW M3 E92, screenshots
`iter<N>-*.png`, log `iter<N>.log`). Browser flock queue was saturated by the
other 14 reviewers (first attempt queued the full 560 s timeout without
acquiring; re-queued with 1500 s). Node iterations below are complete;
browser section appended when the session lands.

Recon targets: car specs in `src/data/cars.js` (from recon/cars: 0–100 + top
speed per car), `recon/physics/tyre-model.md` (peak slip 7–8° slick/street,
κ peak ~0.11, falloff 0.85–0.92), `assists.md` (ABS κ limit 0.14–0.20, TC
inactive <25–30 km/h, stability 0/50/100 presets), `NUMBERS.md` acceptance
list. Default assists = ABS on, TC on, auto gear, stability 0.5.

## Iteration 1 (baseline, sim-iter1.log)

**Every car was slow.** 0–100 vs spec: Abarth 6.50/6.0 (+8%), M3 E92
**6.37/4.3 (+48%)**, 458 **5.48/3.3 (+66%)**, GT-R 3.37/2.7, GT3s 4.12–4.15/3.2
(+29%), SF15-T 3.13/2.5, 312T 5.33/3.5 (+52%), E30 Drift 6.62/5.3, Elise
5.00/4.6, X-Bow 4.95/3.7. Top speed after 50 s flat-out: −8…−24 km/h under
spec on all 12 cars (M3 269.8/280, SF15-T 312.3/330, 312T 295.7/320).
Trace showed why: TC pinned drive force at ~7.8 kN (0.48 g) in the M3 from
launch to 126 km/h — `capLong = longitudinalForce(0.14)` already carries
load-sensitivity + probe scale (~0.80×μFz), so the TC/ABS cap shaved ~18%
off peak longitudinal force (recon: κ=0.14 is ~0.99× peak).

Other baseline numbers: braking M3 100–0 **47.7 m** (real ~36–38), 200–0
181.4 m; GT3 100–0 33.9 m, 200–0 115.7 m (sane); 458 100–0 43.5 m.
Steer step full-lock: M3 @80 km/h max 0.86 g lat, slipF −11.8° (past 7.5°
peak = keyboard understeer push, correct shape); GT3 @150 1.35 g.
Handbrake @60 + full lock 1.2 s: heading +98° (M3) / +145° (GT3) / +112°
(458), still rotating after release — too violent.
Grass coast 100→52 km/h in 4 s, full-throttle 60→57.8 (bogged); gravel
100→29.5. Coast asphalt 100→87 (M3). Barrier 30° hit @80: impact normal
11.2 m/s, damage 0.17, speed 80→62.5, slides along wall; @160 damage 0.40.
**Auto-reverse dead**: holding brake at standstill never engaged R
(vehicle.js never passed the brake pedal to `drivetrain.update`).
Manual: starts in 1st, limiter holds ~57 km/h in 1st, E shifts work,
over-rev downshift refused (correct). Stability 0 slalom @100 spins
(−37°, slipR 21°), 0.5 controlled (+3°), 1.0 tighter — preset ordering right.
ABS-off brake+steer: 120.8 m + heading −18° vs ABS-on 102.3 m controlled.

### Fixes after iter1 (claimed files only)
- `vehicle.js`: pass `inp.brake` to drivetrain (auto-reverse); floor
  `capLongF/R` at 0.97·μ·Fz; handbrake rear lateral ×0.22→0.40, yaw
  damping ×0.5→0.8.
- `drivetrain.js`: top-speed taper 95%→99% of rated top speed (drag was
  already calibrated to absorb peak power *at* top speed, so taper forced
  equilibrium to ~96–97%).

## Iteration 2 (sim-iter2.log)

0–100: M3 5.45, 458 4.62, GT3 3.60–3.65, GT-R 3.20, Abarth 6.20, Elise
4.67 — median error +29%→~+15%. Top speed within ~1% of spec except
SF15-T 312.3/330, 312T 295.7/320, E30 234.9/250 (all below redline in top
gear = drag/power equilibrium, not taper). Braking M3 100–0 42.1 m,
200–0 160.2 m; GT3 30.8/104.0 m; 458 38.1/143.3 m. Handbrake 90°/133°/103°.
Auto-reverse engages — but instantly on braking to a stop (gear −1 while
still creeping), so merely holding the pedal at a standstill flips to R.

### Fixes after iter2
- `drivetrain.js`: torque curve blends up to power-cap torque by redline
  (high-rev cars never made rated power: SF15-T max ~736/840 hp, 312T
  ~446/495); auto-reverse requires 0.4 s held at standstill; road DCT
  shift 0.16→0.10 s.
- `vehicle.js`: second shift cut 0.09 s/25% force → 0.04 s/50% (drivetrain
  already zeroes torque during its shift timer); handbrake fyR ×0.50.

## Iteration 3 (sim-iter3.log)

0–100: M3 5.32, 458 4.55, GT3 3.58–3.63, Abarth 6.07, Elise 4.60 (spec
exact). 312T top 295.7→299.8. SF15-T top unchanged 312.3 — traced to
`driveCalib` floor 0.82: the 0–100 calibration estimate assumes power-
limited launch, so traction-limited cars (SF15-T/312T/E30) got an 18%
force cut everywhere including top speed.

### Fix after iter3
- `vehicle.js`: fade the calib *penalty* out 100→200 km/h (boost side kept:
  fading it dropped GT-R top 311.7→301.3 in iter4, reverted that half).

## Iteration 5 = final node numbers (sim-iter5.log, same script)

| car | 0–100 spec→meas | top spec→meas (50 s) |
|---|---|---|
| Abarth 500 AC | 6.0→6.07 | 221→219.7 |
| BMW M3 E92 | 4.3→5.32 | 280→278.3 |
| Ferrari 458 | 3.3→4.55 | 325→322.9 |
| Nissan GT-R | 2.7→3.13 | 313→311.7 |
| BMW Z4 GT3 | 3.2→3.58 | 275→273.2 |
| McLaren MP4-12C GT3 | 3.2→3.62 | 275→273.2 |
| Mercedes SLS GT3 | 3.2→3.63 | 275→273.2 |
| Ferrari SF15-T | 2.5→2.92 | 330→320.7 |
| Ferrari 312T | 3.5→4.92 | 320→310.8 |
| BMW M3 E30 Drift | 5.3→6.13 | 250→241.7 |
| Lotus Elise SC | 4.6→4.60 | 235→233.5 |
| KTM X-Bow R | 3.7→4.47 | 250→248.4 |

Remaining 0–100 gap is mostly spec optimism (manufacturer/AC-UI figures;
AC in-game with TC+auto runs +0.3–0.6 s over them) plus RWD traction cap
~0.61 g launch. SF15-T/312T/E30 top speed still −8…−9 km/h: drag
equilibrium below redline (SF15-T 330 is a DRS figure; 312T 320 optimistic
vs ~300 real). Not inflated further — numbers are honest now.

Final detailed (M3 / GT3 / 458): braking 100–0 42.0/30.8/38.1 m, 200–0
160.3/104.0/143.3 m, ABS active, heading deviation 0° straight.
Brake+full-steer @150, 2 s: heading +6.5°/+10.4°/+7.1°, stable.
Steer step @80: 0.86/1.17/0.94 g lat; @150: 0.87/1.35/0.98 g.
Slalom @80 (0.8 s square wave): M3 slipR max 9.4°, GT3 3.8°, 458 15.2°
(458 is lively — watch in browser). Handbrake @60 1.2 s: +87°/+129°/+100°,
speed 60→34/26/32 — strong, GT3 still the most violent.
Grass full-throttle 60→60.4/70.5/63.2 in 4 s (can now just about hold/
gain speed; gravel 60→35.8/43.1/38.0, still bogs hard — AC gravel traps
are similar). TC on/off M3 0–100 5.32/5.73. ABS on/off brake+steer
90.8 m/+21° vs 112.4 m/+1°. Manual limiter/shift/protection correct;
auto-reverse engages after 0.4 s held brake, throttle then drives back.
Barrier unchanged (was sane): 80 km/h 30° → damage 0.17, retains 62.5.

`node --test tests/physics.test.js`: **16/16 pass** (incl. ABS stability +
barrier, both listed failing at 02:15).

## Browser drive (drive.mjs) — BLOCKED on flock queue, script ready
Four queue attempts (560 s + 1500 s + 600 s + 1500 s) never acquired the
one-browser flock; RAM gate also tripped (193 MiB available). 35 reviewer
drive processes were queued/running at peak. `drive.mjs` is complete and
repeatable (menu screenshot → Quick Drive click → Monza practice M3 via API,
centreline-steering lap attempt sampling every 250 ms, braking 180→0,
slalom, handbrake, grass/barrier, manual gears, screenshots per phase);
one instance was left queued at report time and will write `iter1.log` +
`iter1-*.png` here if it lands. Node probes above cover the same physics
numbers deterministically; what remains unverified in-browser is input
feel at real fps + lap completion under the steering controller.

## Files changed (claimed in qa/reviewers/CLAIMS.md)
- `src/physics/vehicle.js` — brake pedal to drivetrain, longitudinal cap
  floor, handbrake balance, shift-cut softening, driveCalib top-speed fade.
- `src/physics/drivetrain.js` — top-speed taper, top-end torque/power,
  auto-reverse hold delay, road shift time.
- No changes needed: `tyres.js` (curve shapes match recon), `collision.js`,
  `src/core/input.js` (steer attack 3.8→2.6/s, centre 5→8/s, throttle ramp
  ~0.15 s, brake bite 13/s — all sane keyboard feel).
