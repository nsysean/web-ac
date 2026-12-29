# Assists exact levels / effects — deep (WAVE2 R5)

Reference only, under `recon/`. Builds on `assists.md` (read first); this file pins **exact levels per game, direction of numbering, intervention thresholds, preset tables (known vs unknown), auto systems, racing line, HUD lamps**. Original diagrams only: `../images/physics/assists-deep-{levels-by-game,slip-thresholds,preset-matrix,intervention-timing,hud-lamps,racing-line}.jpg`.

**Evidence discipline:** `EXACT` = sourced value/range; `EXAMPLE` = a real car/mod file value, not universal; `INFERRED` = behaviour model for WEB-AC; `UNKNOWN` = searched, no public exact table (failures §9). Do not promote EXAMPLE/INFERRED to EXACT in UI copy.

## 1. Exact levels per game (the porting trap is direction)

![levels](../images/physics/assists-deep-levels-by-game.jpg)

| System | AC1 (2014) | ACC | AC EVO (Early Access, moving) |
|---|---|---|---|
| Session ABS policy | **Off / Factory / On** (server `ABS_ALLOWED 0/1/2`) EXACT [1][2] | No factory tri-state: GT3/GT4 cars have ABS; level is setup | Not in assists preset; per-car in game EXACT [3][4] |
| Session TC policy | **Off / Factory / On** (`TC_ALLOWED 0/1/2`) EXACT [1][2] | Per-car setup level | Per-car in game EXACT [3][4] |
| Car ABS clicks | Per-car LUT clicks (setup.ini MIN/MAX/STEP); **no universal range** | **1–12**, higher = more intervention EXACT [5] | Binds exist for **ABS Setting 1–10** + inc/dec EXACT (bind list, v0.1.4-era) [6]; usable clicks per car may be fewer |
| Car TC clicks | Per-car LUT; **higher click = less restrictive/intrusive** (FAQ) EXACT direction [assists.md §2] — inverted vs ACC | **TC (TC1) 1–8**, higher = intervenes earlier EXACT [5] | Binds **TC Setting 1–10**, higher presumed more (INFERRED direction; verify per car) [6] |
| TC cut (TC2) | CSP extension: `TRACTION_CONTROL_2`, setup example **MIN 0 / MAX 10 / STEP 1** EXAMPLE [7] | **TC2 0–11 flagged estimated** in source; TC sets threshold, TC2 tunes abruptness/progressiveness of cut, higher = smoother [5] | Binds **TC Cut Setting 1–10** + inc/dec EXACT [6] |
| ESC / stability clicks | No per-car ESC click in base; session **Stability 0–100%** slider EXACT | No stability % (race-car electronics only; stability is setup/aero) | Binds **ESC Setting 1–10** on cars that support it [6]; plus preset stability aid + strength slider (below) |
| Engine / ECU map | Per-car maps where fitted | Map range per car (source estimate 1–8; examples show 1–6 scales — **do not hard-code**) [5] | Binds **Engine Map 1–10**, Performance Mode 1–10 [6] |
| Stability strength | **0–100%** (launcher steps of 10% per assists.md) | — | **0–100% in steps of 5**, slider dimmed unless Stability control = On EXACT [3] |
| Damage | Mechanical **0–100%**; visual on/off (CM) | Damage model, no % assist slider of AC1 type | **Damage Rate 0–100%** slider [4] |
| Fuel / tyre wear | Fuel off/1× (server `FUEL_RATE` %, 100=real, >100 faster); wear 0–3× CM (server `TYRE_WEAR_RATE` %) EXACT [1][2] | Session rules | Session/server rules; not preset rows in [3] |
| Blankets / slipstream | Blankets off/on; slipstream **1–5×** CM EXACT [assists.md] | Blankets are session rule | — |

**Conflict recorded:** some AI-generated ACC setup pages claim TC/ABS scales 0–12. That contradicts the setup-editor reconstruction (TC 1–8, ABS 1–12) [5]; treat 0–12 claims as unreliable, and in WEB-AC store `level, min, max` per car so a future verified car table can override.

**Why direction flips:** AC1 TC LUT maps `tc_setting | slip_ratio_limit` [7] — a higher setting can literally point at a larger allowed slip. ACC/EVO present level as intervention strength. WEB-AC internal model must be `strength01` (0=least,1=most) with per-game/per-car UI mapping, never raw click arithmetic shared across games.

## 2. Intervention thresholds

![thresholds](../images/physics/assists-deep-slip-thresholds.jpg)
![timing](../images/physics/assists-deep-intervention-timing.jpg)

Slip ratio `κ=(ωr−v)/max(|v|,ε)`: κ>0 wheelspin, κ<0 braking slip/lockup approach.

### 2.1 ABS
- File form EXACT: `electronics.ini [ABS] SLIP_RATIO_LIMIT, CURVE=abs_settings.lut, PRESENT, ACTIVE, RATE_HZ` [8].
- Values: CSP example `SLIP_RATIO_LIMIT=0.08, RATE_HZ=333` (333 noted deprecated/back-compat) EXAMPLE [8]; community example `0.11 @ 240 Hz`, another `0.12 @ 110 Hz` EXAMPLE [assists.md §4.1]; Kunos v1.2.4 guidance `RATE_HZ=250`, limit **0.14–0.20** for optimum ABS (from assists.md, sourced there).
- CSP extended ABS (0.2.8+): PID + constant controllers in electronics.ini; `RESPONSE_TIME=0.01` s = 95% first-order response, warned not to lower unrealistically; gain LUT example `(0=0|0.03=0.5|0.06=0.7|0.15=1)` on slip-difference — i.e. 3% over target → 50% release, 15% over → full release EXAMPLE [8]. Target controllers can scale allowed slip by lateral g (example ×0.5 at ±1.2 g), yaw rate, longitudinal g [8]. Base AC1 has none of this — it is a slip-limit ceiling.
- Effect: brake torque capped/released per wheel/axle until κ recovers to −limit; pedal is request, ABS is ceiling; never adds brake. Higher ACC/EVO level = lower |κ| allowed = earlier dump, safer/wet, slightly longer dry distance [5]. Low-speed fade-out required (else car never quite stops / creeps): WEB-AC gate >5 km/h INFERRED.
- Brake-input gate example: CSP gain controller disables ABS below ~1–1.5% brake input EXAMPLE [8] — replicate a small deadband so lamp doesn't flicker on pedal rest.

### 2.2 Traction control
- File form EXACT: `[TRACTION_CONTROL] SLIP_RATIO_LIMIT=0.08, CURVE=traction_control.lut, PRESENT=1, ACTIVE=1, RATE_HZ=80, MIN_SPEED_KMH=30` EXAMPLE [7]; variant `RATE_HZ=150, MIN_SPEED_KMH=25` EXAMPLE [assists.md]. So typical limit **+0.08**, rate **80–150 Hz**, inactive below **25–30 km/h** (launch/hairpin spin still possible — replicate).
- Mechanism: driven κ > +limit and speed > min and throttle applied → engine torque cut (throttle/ignition/fuel) ∝ excess slip, restore ramped with hysteresis. No brake-based TC in base AC1.
- CSP TC2/controllers: inputs SPEED, GAS, GEAR, LATG, LONG, STEER, ENGINE_ACCEL, YAW_RATE; controllers modify slip goal or % cut, ADD/MULT combinators, 1D before 2D LUTs EXACT [7]. ACC TC2 is the same idea productised: threshold (TC1) vs cut abruptness (TC2) [5].
- Effect by level: strong TC kills power oversteer but dulls exit (ACC wet guidance: raise TC, soften cut); weak TC allows rotation/slip angle, faster if modulated, rear steps out if greedy [5].

### 2.3 Stability control %
- AC1 0–100% and EVO 0–100% (5% steps) are **game aids**, distinct from per-car factory ESC (EVO ESC 1–10 binds [6], road-car factory stability tuned in EVO 0.5 [9]).
- No public Kunos threshold table found (UNKNOWN, §9). Behaviour: yaw/slip-angle damper — corrective yaw moment and/or power cut scaled by %, 100% very hard to spin and dulls drift/rotation, 50% catches big slides, 0% none (assists.md §4.6).
- EVO 0.4 note: ABS/TC "sanitized" — TC no longer cripples engine at higher levels, ABS less efficient so pedal modulation matters more [9]. I.e. EVO high levels are *earlier*, not *stronger-to-a-standstill*.

### 2.4 Auto systems (exact-ish thresholds)
- **Auto gearbox:** per-car drivetrain `AUTO_SHIFTER UP/DOWN` rpm (example F1 mod UP=18800/DOWN=13000 EXAMPLE [assists.md search]); upshift near power peak at full throttle, earlier at part throttle, downshift on braking/low rpm, anti-hunting + slip inhibit, kickdown at full throttle/low rpm. `Ctrl+G` live toggle AC1.
- **Auto clutch:** engage S-curve between rpm window (start-engage → fully-engaged), prevents stall; forced-on for DCT getaway/sequential changes regardless of assist; off + H-shifter = grind/damage on bad rpm window (assists.md §4.4). EVO splits **Automatic clutch** and **Automatic clutch at start** as separate aids EXACT [3] — clone that split.
- **Auto blip / heel-and-toe:** downshift-only throttle pulse rev-matching to lower gear; electronic/sequential/DCT cars force it. EVO row name: *Automatic heel-and-toe (blip)* [3]. Too-early downshift still over-revs/locks rears.
- **EVO-only auto rows** EXACT list [3]: automatic gearbox, clutch, clutch at start, heel-and-toe, pit limiter, manual engine start (inverted: on = you start it), headlights, wipers, stability, standing-start assist, ideal line. Each **Off / On / Free** (Free = game/server decides) — a tri-state WEB-AC should copy for server compatibility.
- **Standing-start assist / auto pit limiter:** EVO aids [3]; AC1/ACC pit limiter is a car system/driver button, not a preset assist. Effect: launch clutch/throttle management; limiter engages in pit lane to avoid penalty.

## 3. Preset tables — known vs unknown

![presets](../images/physics/assists-deep-preset-matrix.jpg)

### AC1 Gamer / Racer / Pro / Custom
Sourced core EXACT [10]: **Gamer** = all assists enabled (auto transmission, auto clutch, auto blip, stability **100%**, ABS); **Racer** = auto blip + auto clutch + ABS enabled, stability **50%**; **Pro** = all driving assists disabled (factory ABS/TC remain only if the real car has them, per assists.md). CM/launcher read presets from `cfg/templates`, any edit → Custom; rows include ABS/TC tri-state, stability, clutch/gear/blip, ideal line, mech+visual damage, fuel, wear 0–3×, blankets, slipstream 1–5× [11].
UNKNOWN: exact per-row Gamer/Racer values for ideal line, TC policy, damage %, fuel, wear, blankets in the shipped templates — not retrieved publicly this wave (§9). assists.md §3 table marks those † inferred; keep that labelling. Do not present inferred cells as Kunos-exact.

### EVO Beginner / Rookie / Expert / Pro / Custom
EXACT: five presets; Beginner all help, Pro most off; any manual change → Custom; one custom slot; preset applies solo + online, server can impose aids on connect [3][4]. Server-side levels EXACT: **Free** (driver's own), **Pro** = no racing line, no stability, no standing-start assist; **Expert** = Pro removals **plus manual gearbox**; Custom = per-aid imposed-on / driver / imposed-off + stability free-or-fixed [3].
UNKNOWN: exact Beginner/Rookie/Expert/Pro row values (incl. stability %) — EvoForge reads them from game files but does not publish the table; Modland guide gives only direction [3][4]. Recorded as fail, §9.
Recommended use (guide, not exact): gamepad/keyboard Beginner + line + auto gearbox; wheel Rookie/Custom, line on for new tracks [4].

### ACC
No Gamer/Racer/Pro preset: realism is fixed, electronics are per-car setup (TC1/TC2/ABS/ECU/bias), assists limited to things like ideal line / auto clutch / engine start in options (not re-verified this wave — UNKNOWN detail, §9). Server/session rules govern instead.

## 4. Racing / ideal line
![line](../images/physics/assists-deep-racing-line.jpg)
- AC1: `Ctrl+I` toggle; per-track `ai/ideal_line.ai` spline (≠ `fast_lane.ai` AI path); **static baked** colour profile — green full throttle, yellow/orange lift/prepare, red braking — precomputed from ideal speed, not live speed; dynamic recolour exists only via mods (assists.md §5). Ribbon ~1.5–2 m, alpha ~0.5–0.7, raised 2–5 cm, distance fade ~150–300 m, solid (no chevrons).
- EVO: Ideal line is a preset aid (Off/On/Free), removable by server Pro/Expert [3]. ACC line feels dynamic (colour responds to approach speed) per assists.md — label any live-recolour mode "Dynamic", not AC1-clone.
- Teaching limit: baked braking colour assumes reference pace; fast cars brake later. Clone must compute colour from curvature→ideal speed + backward braking pass (assists.md §7.7), per car class if possible.

## 5. HUD lamps & feedback
![hud](../images/physics/assists-deep-hud-lamps.jpg)
- Principle across games: lamp flashes **only while intervening** (ABS dumping / TC cutting / ESC correcting), steady/dark = armed; level number shown persistently on dash/HUD and as toast on change. AC1 live keys `Ctrl+A` ABS, `Ctrl+T` TC (Shift = step back), `Ctrl+G` auto-shifter, `Ctrl+I` line (assists.md). EVO bottom-right shows **TC, ESC, ABS levels** in race [4]; binds Ctrl+T/Ctrl+A/Ctrl+S in one keymap source (binds user-remappable, treat as default EXAMPLE) [12].
- FFB/pedal cue: ABS vibration in some cars (assists.md); EVO added optional FFB effects incl. ABS/slip in 0.3 [9].
- WEB-AC spec: pills `ABS n` / `TC n` / `SC %` (or ESC n), flash while cut/dump >5%, toast `TC 3→4` on change, greyed + struck when policy=Off or server-forbidden, hidden when car has no system and policy≠On. Lamp must not light for mere enablement — drivers learn thresholds from it.

## 6. Server policy caps (exact keys)
AC1 `server_cfg.ini`: `ABS_ALLOWED/TC_ALLOWED 0=none,1=factory-only,2=any car; STABILITY_ALLOWED 0/1; AUTOCLUTCH_ALLOWED 0/1; DAMAGE_MULTIPLIER 0–100; FUEL_RATE %; TYRE_WEAR_RATE %; TYRE_BLANKETS_ALLOWED 0/1` EXACT [1][2]. Typical defaults ABS/TC=1 (Factory), stability=0, rates=100 [2]. Player preset is capped by server: local stability 100% does nothing if `STABILITY_ALLOWED=0`.
EVO server: Free/Pro/Expert/Custom rotary + per-aid three-position switches + stability fixed-or-free + damage dial 0–100% [3].

## 7. Effects summary (what the driver feels)
| Raise… | Feels like | Cost |
|---|---|---|
| ABS level (ACC/EVO) | Earlier dump, no lock/flat-spot, steering kept, wet confidence | Longer dry braking, less pedal bite [5] |
| TC level (ACC/EVO) / lower AC1 click | Earlier power cut, no wheelspin/power oversteer | Dulled exit, understeer on power if TC2 cut harsh [5] |
| TC2 / cut | Smoother, progressive cut (higher) vs sharp chop (lower) | Too smooth = slip persists; too sharp = unsettles rear |
| Stability % | Catches slides, resists spin, calmer yaw | Dulls rotation/drift, masks limit, slower if leaned on |
| Auto gear/clutch/blip | No stall/grind/rev-match errors, 2-pedal friendly | Shift points not optimal, less engine-braking control |
| Ideal line | Brake/apex reference | Reference-pace colours wrong for your car; dependency |

## 8. Sources
[1] https://docs.pixalab.co/en/cau-hinh-server-assetto-corsa
[2] https://help.freakhosting.com/games/assetto-corsa/tweaking-physics-and-tyre-wear
[3] https://evoforge.fr/en/guides/assetto-corsa-evo-driving-assists/
[4] https://www.modland.net/assetto-corsa-evo-mods/guides/driving-assists-in-assetto-corsa-evo-explained-which-to-use-as-a-beginner.html
[5] https://configuracion.patagoniasimracing.cl/en/setups/acc
[6] https://www.modland.net/assetto-corsa-evo-mods/guides/assetto-corsa-evo-controls-description.html
[7] https://wiki.acmods.cn/en/car/physics/traction-control.html
[8] https://wiki.acmods.cn/en/car/physics/brakes.html
[9] https://slashkeys.com/guides/assetto-corsa-evo/beginner-tips
[10] https://tipidpc.com/topics/289509?page=1
[11] https://github.com/zelbrad/assettolauncher/blob/HEAD/README.md
[12] https://keymap.io/controls/assetto-corsa-evo/
Plus prior recon `assists.md` and its sources (Kunos ABS guidance, FAQ TC direction, ideal-line mods).

## 9. Failures / unknowns (recorded, not filled)
- Web search hit **429 rate limit** mid-wave; remaining checks done by opening exact URLs already returned. ACC options-menu assist list and AC1 template files not re-verified.
- **EVO preset row values** (Beginner/Rookie/Expert/Pro per aid + stability %) not published in sources found — only direction + server Pro/Expert removals.
- **AC1 Gamer/Racer exact cells** for line/TC/damage/fuel/wear/blankets not retrieved; only core in §3 is sourced.
- **Per-car LUT contents** (`abs_settings.lut`, `traction_control.lut` click→slip tables) are car-data, not public tables; ranges vary per car.
- **Stability % threshold/yaw model** and ACC internal slip targets: no public exact numbers; WEB-AC values below are INFERRED tuning.
- ACC TC2 0–11 and ECU 1–8 ranges flagged **estimated** by their source [5]; conflicting 0–12 AI-guide claims rejected (§1).

## 10. Replicate in WEB-AC:
- Data model: `Assists{preset, autoGear,autoClutch,autoClutchStart,autoBlip,autoPitLimiter,manualEngineStart,standingStart,idealLine: TriState(off|on|free) for EVO-style + bool for AC1, absPolicy/tcPolicy: off|factory|on, stabilityPct: 0..100 step5 (EVO) / step10 (AC1 UI), mechDamagePct, visualDamage, fuelRatePct, tyreWearX 0..3, blankets, slipstreamX 1..5}`; any manual edit → `preset='custom'`; server caps applied last (AC1 keys §6, EVO Free/Pro/Expert/Custom).
- Car electronics per car: `{abs:{present,levels:[slipLimit...],rateHz}, tc:{present,levels:[slipLimit...],rateHz,minSpeedKmh}, tcCut:0..10, esc:0..10|null, ecuMap}` with UI mapping: ACC ABS 1–12 / TC 1–8 higher=stronger; EVO 1–10 binds; AC1 clicks higher-TC=weaker — all converted to internal `strength01` + explicit slip limit, never raw-click math.
- Default slip limits: ABS limit lerp 0.20 (weakest) → 0.08 (strongest), update 250 Hz, gate brake>0.015 & speed>5 km/h, dump ∝ excess (3% over→~50% release, 15% over→full, per CSP example), hysteresis 0.02; TC limit lerp 0.16 (weak) → 0.05 (strong) around typical 0.08, 100 Hz, gate speed>28 km/h, torque cut ∝ excess with TC2 smoothing (attack 20 ms, release 120–200 ms scaled by cut level).
- Stability: yaw-error damper scaled by pct (assists.md §7.3), fade <15 km/h, separate from per-car ESC brake-based correction if modelled; 100% must prevent power spin, 50% only catch >~12° rear slip (INFERRED tuning targets, playtest).
- Auto systems: auto-shift UP/DOWN rpm per car + part-throttle early upshift + kickdown + 300 ms anti-hunt + slip inhibit; auto-clutch S-curve rpm window + separate clutch-at-start; blip pulse 150–250 ms to matched rpm on downshift; forced clutch/blip for sequential/DCT cars even in Pro; standing-start launch + auto pit limiter as EVO rows.
- Presets: AC1 Gamer/Racer/Pro with sourced core exact (stability 100/50/0, Gamer all-on, Racer blip+clutch+ABS, Pro aids off + factory electronics) and inferred cells flagged in code comments; EVO Beginner/Rookie/Expert/Pro as direction-only approximations flagged UNKNOWN until game-file values obtained; ACC mode = no preset, per-car electronics only.
- Racing line: static baked ribbon (green/yellow/orange/red from curvature + braking pass), 1.8 m, alpha 0.55, +0.03 m, fade 250 m; optional Dynamic recolour labelled as enhancement.
- HUD: ABS/TC/ESC-SC pills with level, flash only while intervening (>5% cut/dump), toast on Ctrl+A/T/G/I change, greyed when server-forbidden, EVO-style bottom-right cluster option.
