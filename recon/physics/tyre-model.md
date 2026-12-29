# Assetto Corsa tyre model — grip, slip, temps, pressures, wear, compounds, damage

> Scope: **AC (2014, tyre model v10)** primary; **ACC** where Kunos published clearer numbers (GT3, 1.9 physics). Do not conflate: ACC GT3 hot pressure 26–27 psi ≠ every AC car's `PRESSURE_IDEAL` (examples 29–32 psi). Charts in `../images/physics/tyre-*.jpg` are original WEB-AC reference plots from the numbers below, not game screenshots.

## 1. Core architecture (what AC actually parameterises)

Per car/compound/axle in `tyres.ini` (+ `.lut` curves): peak grip coefficients, load-sensitivity exponents, peak slip angle, falloff past peak, camber/pressure/flex gains, thermal transfer + temperature→grip LUT, wear LUT, grain/blister gains. A live HUD rebuilding AC forces reads exactly `FZ0, LS_EXPY, FRICTION_LIMIT_ANGLE, FLEX_GAIN, DCAMBER_0/1, THERMAL_PERFORMANCE_CURVE, PRESSURE_IDEAL` and recomputes with a modified Pacejka curve at AC's 333 Hz telemetry rate [Slip Monitor](https://www.overtake.gg/downloads/slip-monitor.85014/).

| Parameter | Meaning | Published/example values |
|---|---|---|
| `DX_REF / DY_REF` | longitudinal / lateral μ at reference load `FZ0` | DTM slick 1.43/1.43; Huayra-type 1.51/1.48; F3 slick 1.78/1.78 |
| `DY0/DY1, DX0/DX1` (older form) | μ intercept + load slope | DTM: DY 1.4657/−0.050, DX 1.4301/−0.049; Huayra: 1.6426/−0.044, 1.5866/−0.044 |
| `FZ0` | reference vertical load (N) | F3 1915 F / 2142 R; DTM 2843; Huayra 3468; street typically ~3000–3700 F, 3600–4400 R |
| `LS_EXPY / LS_EXPX` | load-sensitivity exponent (see §3) | F3 0.49 F / 0.60 R; DTM 0.764/0.781; Huayra 0.746/0.809 |
| `FRICTION_LIMIT_ANGLE` | **peak lateral slip angle (°)** | F1 ≈5.5; street ≈7.2–7.6 F, 6.95–6.99 R; examples 7.51, 7.91 |
| `FALLOFF_LEVEL / SPEED` | grip retained far past peak / how fast it falls | 0.85–0.88 (GT/Huayra), 0.92 (F3); speed 2–4 |
| `CX_MULT` | longitudinal↔lateral grip distribution | 1.0 even; 1.04–1.08 sporty; ~1.2 race sidewall; <1.0 drag/classic |
| `RELAXATION_LENGTH` | distance (m) for force to build after slip change | 0.046 (F3) – 0.075 (GT/Huayra) |
| `FLEX / FLEX_GAIN` | carcass flex adds effective slip under load | FLEX 0.00045–0.00061; FLEX_GAIN 0.030–0.041 GT, 0.19 F3 |
| `CAMBER_GAIN, DCAMBER_0/1` | camber thrust + μ penalty vs \|camber\| | CAMBER_GAIN 0.097–0.132; DCAMBER_0 1.3–1.5, DCAMBER_1 −13…−15 |
| `SPEED_SENSITIVITY` | μ loss with speed | ≈0.0032–0.0034 |
| `PRESSURE_STATIC / IDEAL` | cold set / grip-optimal hot (psi) | 23 / 29 (DTM ex.), 23 / 32 (Huayra ex.) |
| `PRESSURE_SPRING/FLEX/RR/D_GAIN` | pressure → vertical rate, flex, rolling resistance, footprint loss | D_GAIN 0.0005–0.004 /psi |
| `ROLLING_RESISTANCE_0/1/SLIP` | drag constant + speed + slip-angle scrub | 12 / 0.0005 / ~5250–5510 |
| `XMU, BRAKE_DX_MOD, RADIUS_ANGULAR_K` | sliding-μ factor, brake-grip modifier, radius growth with ω | XMU 0.22–0.27; BRAKE_DX_MOD 0–0.05; K 0.02–0.044 |

Sources: [GTPlanet tyres.ini dump](https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-453), [OverTake tyre thread](https://www.overtake.gg/threads/tyres-once-again.134721/), [GTPlanet FLA/CX_MULT discussion](https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-728), [F3 tyres.ini diff](https://gitlab.eng.unimelb.edu.au/fwongkwok/mur-assettocorsa/-/commit/07ff084ffe1200666d41062774d16e39b08243f7.diff). Raising DX/DY alone makes a street tyre "mushy-grippy", not a slick — peak angle, flex, relaxation and falloff define feel [GTPlanet p.728](https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-728).

## 2. Slip curves — grip vs slip angle / slip ratio

![slip curves](../images/physics/tyre-01-slip-curves.jpg)

- **Lateral:** force needs slip angle α (wheel heading vs travel). Near-linear to ~3–4°, **peak ≈7–8° racing tyre** (AC `FRICTION_LIMIT_ANGLE` above: 5.5 F1 → 7.9 soft slick), then falls to `FALLOFF_LEVEL` ≈0.85–0.92 of peak in a big slide — progressive, not a cliff; that plateau is what makes AC drifts/slides catchable [RaceLoop physics](https://raceloop.se/en/assetto-corsa-physics).
- **Longitudinal:** slip ratio κ=(ωR−v)/v; peak **κ≈0.10–0.15 dry** (0.05–0.15 by tyre), locked wheel κ=−1 gives ~10–30% less force and flat-spots; spinning similarly wastes grip [control.education](https://control.education/lessons/tire-mechanics/), [slip ratio](https://control.education/slip-ratio/).
- **Combined slip / friction ellipse:** √(Fx²+Fy²) ≤ μFz (ellipse with μx≠μy). Braking at 80% of limit leaves only √(1−0.8²)=60% lateral. Explains trail-braking, locked-wheel no-steer, throttle-on understeer/oversteer [Pacejka notes](https://datafield.dev/formula-one-analytics/part-01/chapter-05/key-takeaways.html).

![friction ellipse](../images/physics/tyre-05-friction-ellipse.jpg)

- **Self-aligning torque** peaks *before* Fy (pneumatic trail collapses near peak α) — FFB goes light at the limit; AC FFB derives from steering-rack/aligning torque, not canned effects [RaceLoop](https://raceloop.se/en/assetto-corsa-physics).
- **Relaxation/flex:** force lags slip by `RELAXATION_LENGTH` (~5–7.5 cm of travel ⇒ ~2–4 ms at 25 m/s, much longer-feeling at hairpin speed) and carcass flex adds load-dependent slip — low pressure = more flex = more steering needed, vaguer turn-in.

## 3. Load sensitivity (why weight transfer costs grip)

![load sensitivity](../images/physics/tyre-02-load-sensitivity.jpg)

AC form (exponent): **μ(Fz)=μ_ref·(Fz/Fz0)^(LS_EXP−1)**, i.e. F_peak ∝ Fz^LS_EXP.

| Fz/Fz0 | μ× (LS=0.75, GT) | μ× (LS=0.60) | μ× (LS=0.49, F3 front) |
|---|---|---|---|
| 0.5 | 1.19 | 1.32 | 1.42 |
| 1.0 | 1.00 | 1.00 | 1.00 |
| 1.5 | 0.90 | 0.85 | 0.81 |
| 2.0 | 0.84 | 0.76 | 0.70 |
| 3.0 | 0.76 | 0.64 | 0.57 |

Twice the load ≠ twice the grip; transferring ΔFz across an axle loses total axle grip ∝ ΔFz². Hence: stiffening one axle's roll resistance makes *that* axle saturate first (under/oversteer tuning), aero load is "free" grip but with diminishing μ, and a bigger rear tyre helps via higher `FZ0` even at equal DX/DY_REF.

## 4. Temperature — windows per compound

![temp windows](../images/physics/tyre-03-temp-windows.jpg)

AC optimum ranges (Aris/Kunos, via [Steam thread](https://steamcommunity.com/app/244210/discussions/0/558749190563713912/) / [setup guide PDF](https://cn.edurev.in/files/817773_ab9629bf-ff21-4dc2-8a2e-16a68759b613.pdf)); outside ≠ undriveable, grip multiplier from `PERFORMANCE_CURVE` LUT (temp °C → grip mult) [CSP thermal docs](https://wiki.acmods.cn/en/car/physics/tyre-thermal-models.html):

| Compound | Optimum °C | Wear character |
|---|---|---|
| Street | 75–85 | easy to overheat |
| Semi-slick | 75–100 | linear wear, overheats fast above |
| GT2 SuperSoft / Soft | 90–105 | very fast / fast wear, hates outside window |
| GT2 Medium | 85–105 | linear, gradual |
| GT2 Hard / SuperHard | 80–100 | tiny initial wear, long plateau, then lets go |
| GT3 Soft | 80–110 | wear VERY fast |
| GT3 Medium | 75–105 | linear, predictable, all-rounder |
| GT3 Hard | 70–100 | stable long stint |
| Vintage F1 '67 | 50–90 | good cold, tolerates overheating |
| ACC GT3 slick (1.9) | core 70–100, core sits 80–90 | decent grip 40–130, optimum ~70–90 (Pirelli) |

Thermal model behaviour:
- **Layers:** ACC = surface / core / inner-air interacting; AC thermal sections expose `SURFACE_TRANSFER≈0.018, PATCH_TRANSFER≈0.00027, CORE_TRANSFER≈0.0013–0.0030, INTERNAL_CORE_TRANSFER≈0.0034–0.0072, FRICTION_K≈0.026–0.133, ROLLING_K≈0.19–0.29, COOL_FACTOR≈1.5–1.85, SURFACE_ROLLING_K≈0.93–0.96` [OverTake](https://www.overtake.gg/threads/tyres-once-again.134721/), [F3 diff](https://gitlab.eng.unimelb.edu.au/fwongkwok/mur-assettocorsa/-/commit/07ff084ffe1200666d41062774d16e39b08243f7.diff).
- **Surface flash temp** swings ~50 °C on straights → 120 °C+ cornering/braking while core stays ~80–90 °C — normal; judge core/IMO spread, not spikes [ACC 1.9 physics notes PDF](https://assettocorsa.gg/wp-content/uploads/ACCv19-physics_notes.pdf).
- **IMO (inner/mid/outer):** camber heats inner, cornering load outer, pressure crowns centre. Keep outside–inside Δ <15 °C (ACC 1.9); setup guides aim ≤9 °C front / ≤5 °C rear. Extreme negative camber + toe-out cooks inner (e.g. 60-90-105) and hurts braking/turn-in; −3.5° camber + positive toe ≈95-98-100 [ACC 1.9 notes](https://assettocorsa.gg/wp-content/uploads/ACCv19-physics_notes.pdf).
- Cold = hard/slippery/nervous (blue), green = window, yellow/orange = overheating + pressure rise, red = greasy, big grip loss, slow damped slide [ACC setup guide](https://trinacriasimracing.wordpress.com/acc-beginner-setup-guide/). Blankets preheat to ~65–70 °C core in ACC [Kunos tyre blog](https://www.overtake.gg/threads/assetto-corsa-competizione-blog-post-2-tyres.159095/).
- Heat sources: slip energy (main), flex/rolling, brake conduction (brake ducts), toe/camber scrub; cooling: airflow, road contact, ambient/track temp.

## 5. Pressure — windows, cold→hot, feel

![pressure windows](../images/physics/tyre-04-pressure-windows.jpg)

| Family | Hot psi | Rise cold→hot |
|---|---|---|
| Formula | 21–24 | +2–3 |
| LMP/prototype | 24–27 | +3 |
| GT2/GT3/GT4 slick | 26–28 (ACC 1.9: **26.0–27.0**; ACC DHE 2020: 27.3–27.8; GT4 26.8–27.4) | +3–5 |
| Semi-slick | 28–30 | +3–4 |
| TCR/touring | 28–31 | +3–4 |
| Street | 30–33 | +2–3 (guide also +3–5) |
| Wet (ACC) | 29.5–31 (works from ~28.5) | +1–2 |

Family table: [ApexSimApps pressure guide](https://www.apexsimapps.com/tyre-pressures-assetto-corsa.html) (community approx.); ACC figures: [ACC 1.9 notes](https://assettocorsa.gg/wp-content/uploads/ACCv19-physics_notes.pdf), [Traxion](https://traxion.gg/why-tyre-pressures-are-key-to-winning-in-asetto-corsa-competizione/), [ACC setup guide](https://trinacriasimracing.wordpress.com/acc-beginner-setup-guide/). Pirelli nominal optimum 29 psi, teams run lower, 20 psi legal minimum [Kunos blog](https://www.overtake.gg/threads/assetto-corsa-competizione-blog-post-2-tyres.159095/).

Behaviour:
- Setup edits **cold** pressure; target **hot** after 2–4 laps. Rule: ≈0.1 psi per 1 °C ambient/track change.
- **Low:** more flex/traction/rotation (esp. rear), more heat, slower response, shoulder wear, kerb deflation risk. **High:** lateral support/precision, less heat, smaller patch, centre wear, nervous. ~1 psi off optimum = tenths/lap in ACC [Traxion](https://traxion.gg/why-tyre-pressures-are-key-to-winning-in-asetto-corsa-competizione/).
- AC: pressure changes vertical/lateral/longitudinal stiffness non-linearly + footprint (`PRESSURE_D_GAIN`), flex, rolling resistance — not just a μ scalar.
- Feedback loop: high pressure → smaller patch → more slide → more heat → more pressure.

## 6. Wear, graining, blistering, flat spots

![wear](../images/physics/tyre-06-wear-compounds.jpg)

- **Wear:** AC `WEAR_CURVE` LUT (distance/slip → grip mult); ACC simulates tread depth 3.0 mm new → <1.5 mm "very consumed", in 3 IMO layers so camber/toe wear one shoulder. Drivers: slip (dominant — cornering, braking, wheelspin, toe/camber scrub), distance, surface temp; donuts can destroy a tyre in minutes [Kunos blog](https://www.overtake.gg/threads/assetto-corsa-competizione-blog-post-2-tyres.159095/).
- **Graining:** cold tyre + sliding tears/rolls rubber into grains on surface → less contact, less grip ("cold graining", blue-temp zone). AC params `GRAIN_GAMMA≈1, GRAIN_GAIN≈0.5–1.0`; comment in data: grain value 100 ⇒ effective slip angle ×(1+grain%) [F3 diff](https://gitlab.eng.unimelb.edu.au/fwongkwok/mur-assettocorsa/-/commit/07ff084ffe1200666d41062774d16e39b08243f7.diff). Cleans up as tyre reaches temp / grains wear off.
- **Blistering:** overheating/heat cycles bubble tread from inside → grip loss, possible chunking. `BLISTER_GAMMA≈1, BLISTER_GAIN≈0.5`; data comment: blister 100 ⇒ 20% less grip; "think heat cycles". Wet tyres run dry overheat → grain/blister fast. AC ≥1.9: grain/blister tied to Wear setting; Wear=0 disables both [AC 1.9 notes](https://gameupdatenotifier.com/g/assetto-corsa/v/1-9).
- **Flat spots:** physics-based in ACC — 2–3 high-speed spins/lockups can badly flat-spot; tyre then tends to lock on the same spot, with strong suspension + FFB vibration under braking/cornering load; setup screen reports flatspot/grain/blister per set [ACC 1.0 changelog](https://gaugedb.com/news/805550/2400895196201496536). ABS/TC level strongly modulates all three damage modes.
- Compound choice is mostly **window + wear shape**, not peak μ: soft = wider/hotter window, cliff-edge life; hard = lower/colder window, plateau then sudden drop (table §4).

## 7. Replicate in WEB-AC:

Simplified Pacejka-ish JS model, per wheel, fixed-step 240–333 Hz substeps. Verified shapes: lateral B=10,C=1.6,E=−0.6 (α rad) peaks 7.3°, 0.88× at 15°; longitudinal B=14,C=1.5,E=−0.3 peaks κ=11%, 0.76× at lock.

```js
const pacejka=(x,B,C,E)=>Math.sin(C*Math.atan(B*x-E*(B*x-Math.atan(B*x))));
// per-compound presets (mu at Fz0; temps C; psi hot ideal)
const COMPOUNDS={
 street:{muX:1.02,muY:1.00,Fz0:3400,lsX:.82,lsY:.80,fla:7.5,fall:.86,tLo:75,tHi:85, pIdeal:31.5,wear:0.6},
 semi:  {muX:1.22,muY:1.20,Fz0:3400,lsX:.80,lsY:.78,fla:7.4,fall:.87,tLo:75,tHi:100,pIdeal:29,  wear:1.0},
 slickM:{muX:1.43,muY:1.45,Fz0:3200,lsX:.78,lsY:.76,fla:7.6,fall:.88,tLo:75,tHi:105,pIdeal:27,  wear:1.0}, // ACC-like; AC ex. pIdeal 29
 slickS:{muX:1.50,muY:1.52,Fz0:3200,lsX:.78,lsY:.76,fla:7.9,fall:.86,tLo:90,tHi:105,pIdeal:27,  wear:2.2},
 slickH:{muX:1.38,muY:1.40,Fz0:3200,lsX:.80,lsY:.78,fla:7.2,fall:.90,tLo:70,tHi:100,pIdeal:27,  wear:0.45},
 formula:{muX:1.65,muY:1.70,Fz0:2600,lsX:.62,lsY:.58,fla:5.5,fall:.92,tLo:90,tHi:115,pIdeal:22.5,wear:1.4},
 wet:   {muX:0.82,muY:0.80,Fz0:3200,lsX:.85,lsY:.85,fla:8.5,fall:.90,tLo:40,tHi:70, pIdeal:30,  wear:1.2}, // dry-running: wear x4, blister fast
};
// scale B so peak lands on fla: B_lat = 10*7.3/fla ; B_long=14 (peak k=.11), street 11, wet 9
function tyreForce(w,dt){ // w: Fz, alpha(rad), kappa, camber(rad), Tcore,Tsurf, psi, wear01, grain, blister, flat
  const c=w.compound;
  const muLoadX=c.muX*Math.pow(Math.max(w.Fz,1)/c.Fz0,c.lsX-1);
  const muLoadY=c.muY*Math.pow(Math.max(w.Fz,1)/c.Fz0,c.lsY-1);
  const tempMult=plateau(w.Tcore,c.tLo,c.tHi);       // 1 in window, ~0.82 cold, ~0.78 overheated (smoothstep edges 25C/30C)
  const pressMult=1-0.010*Math.pow((w.psi-c.pIdeal)/1.5,2); // ~1%/1.5psi^2, clamp >=0.86; also stiffness/flex below
  const camberMult=1+0.10*Math.min(-w.camber,0.06)/0.06*0.03-1.4*Math.pow(Math.abs(w.camber),2)*0.12; // small gain then penalty
  const dmg=(1-0.20*w.blister)*(1-0.12*w.grain)*(0.72+0.28*w.wear01); // blister100=-20% per AC data
  const m=tempMult*pressMult*camberMult*dmg;
  // relaxation: lag effective slip, relaxLen 0.05-0.075 m
  const k=1-Math.exp(-Math.abs(w.vx)*dt/0.065); w.aEff+=(w.alpha*(1+w.grain)-w.aEff)*k; w.kEff+=(w.kappa-w.kEff)*k;
  let Fx=muLoadX*m*w.Fz*pacejka(w.kEff,14,1.5,-0.3);
  let Fy=-muLoadY*m*w.Fz*pacejka(w.aEff,10*7.3/c.fla,1.6,-0.6);
  // combined slip: friction ellipse clamp (preserve direction)
  const ex=Fx/(muLoadX*m*w.Fz), ey=Fy/(muLoadY*m*w.Fz), e=Math.hypot(ex,ey);
  if(e>1){Fx/=e;Fy/=e;}
  // aligning torque for FFB: trail peaks before Fy peak, collapses past fla
  const trail=0.035*Math.exp(-Math.pow(Math.abs(w.aEff)/0.10,2)); const Mz=-Fy*trail;
  return {Fx,Fy,Mz,util:e};
}
// thermal/pressure/wear state (per wheel, dt s):
//  slipPower=|Fx*vx*kappa|+|Fy*vx*tan(alpha)|  (W); flexHeat ~ Fz*vx*(0.002+0.004*max(0,pIdeal-psi)/3)
//  dTsurf=(slipPower*0.004+flexHeat-(Tsurf-Tcore)*2.0-(Tsurf-Ttrack)*0.25*(1+vx/40))*dt   // fast, flash 50-120C
//  dTcore =((Tsurf-Tcore)*0.03+brakeHeat*0.01-(Tcore-Tamb)*0.008*(1+vx/60))*dt          // slow, 80-90C
//  psi = psiCold*(Tcore+273)/(Tamb+273)  // +3-5 psi slicks; display hot, setup edits cold
//  wear01 -= dt*vx/1000*0.004*c.wear*(1+6*Math.abs(kappa)+4*Math.abs(alpha))*(Tsurf>115?2:1) // per km
//  grain  += dt*(Tcore<c.tLo-10&&slipPower>4000?0.02: -0.01) clamp01  // cold sliding; cleans in window
//  blister+= dt*(Tcore>c.tHi+10?0.015:0) clamp01                        // heat cycles, ~irreversible in stint
//  flat: if |kappa|>0.7&&vx>15 flat=min(1,flat+dt*0.25); Fz ripple += flat*900*sin(wheelAngle) N + FFB buzz; lock bias on flat phase
// IMO temps for HUD: Tinner=Tcore+(-camberDeg*2.2)+toeScrub, Tmid=Tcore+(psi-pIdeal)*2.5, Touter=Tcore-|Fy|/Fz*6; warn spread>15C
```

Tuning priorities: (1) peak α 7–8° + falloff 0.86–0.90 = AC catchable slide; (2) LS_EXP 0.75 GT / 0.55 formula = weight-transfer balance; (3) temp plateau + pressure parabola = setup game; (4) relaxation 0.065 m + aligning-trail collapse = steering feel; (5) grain/blister/flat as slow state, never instant μ switches. Street/wet μ and thermal rates above are WEB-AC estimates (labelled), slick values anchored to AC data in §1/§4/§5.
