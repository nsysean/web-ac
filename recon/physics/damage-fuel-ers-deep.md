# WEB-AC Wave2 R5 — Damage / Fuel / ERS-KERS / DRS exact numbers (deep)

Reference only, `recon/` only. Builds on `ffb-damage-fuel.md` (R5-24) + `../hud/tyres-damage-fuel-ers.md`.
Labels: **[AC1]** classic Assetto Corsa file/forum value · **[ACC]** Competizione · **[EVO]** AC EVO ·
**[CALC]** arithmetic from cited values · **[TUNE]** WEB-AC tuning value, *not* a Kunos number.
Where Kunos publishes no number, that is stated — do not present [TUNE] as exact clone data.

Images (original diagrams from the tables below, 1280×720 JPEG q80):
`../images/physics/damage-deep-{impact-curve,repair-times,fuel-by-class,ers-budget,drs-zones,effects-table}.jpg`

---

## 1. Damage — state variables [AC1 exact]

| Channel | Range / unit | Meaning |
|---|---|---|
| `BODY_DAMAGE[4]` | km/h, per side F/R/L/R | **maximum collision speed** recorded for that side — not a % [1] |
| `SUSP_DAMAGE[4]` | 0–1 per corner | bent suspension [1] |
| `GEARBOX_DAMAGE` | 0–1 | H-shifter grinding damage [1] |
| `ENGINE_LIFE` | 1000 → 0 | remaining life points; 0 = dead [1] |
| Aero element damage | 0–1 per element, drag & downforce separately | sensitivity per collision direction: 1=front, 2=rear, 3=left, 4=right [5] |
| Session Damage slider | 0–100% | scales all damage; 0 = none incl. visuals (prior recon) |
| Tyre flatspot / graining / blistering | grip/health 0–1 | lockups/sliding/heat (prior recon) |

Critical AC1 quirk (Kunos forum, contested but consistent): on most closed cars red front/rear
body/aero damage has **little or no pace effect**; the pace channels are bent suspension (toe change
slows the car on straights, pull), engine (only *very heavy* damage loses power), flatspots and
gearbox (no direct speed loss). Open-wheelers (Formula Abarth/K) and GT2 *do* show aero damage pace
loss — aero damage lives in `aero.ini` zone gains (e.g. `zone_front_cl` on formula_k), and many cars
simply have ~0 gain configured [21]. **Clone consequence: body % ≠ lap time. Per-car aero-damage gain
must be a car parameter, defaulting near 0 for road/GT, high for formula.**

### 1.1 Engine damage formula [AC1 exact, `engine.ini [DAMAGE]`]

```ini
TURBO_BOOST_THRESHOLD=1.70  ; total boost above which damage starts
TURBO_DAMAGE_K=5            ; damage per second per (boost - threshold)
RPM_THRESHOLD=7750          ; rpm above which damage starts
RPM_DAMAGE_K=1              ; damage per second per (rpm - threshold)
```
Kunos Toyota Celica GT4 example: limiter 7500, `RPM_THRESHOLD=7750`, `RPM_DAMAGE_K=1`,
max boost 1.6, wastegate 1.5, `TURBO_BOOST_THRESHOLD=1.70`, `TURBO_DAMAGE_K=5` [2].
Other documented cars: limiter 6600 / threshold 7000 / `RPM_DAMAGE_K=0.5` / turbo thr 1.2 / K=30 [4];
Automation export example: thr 9200 / K=1 / turbo thr 2.0 / K=5 [3].

| Over-rev | K=1 → life/s | time 1000→0 | K=0.5 → life/s | time 1000→0 |
|---|---|---|---|---|
| +100 rpm | 100/s [CALC] | 10.0 s | 50/s | 20.0 s |
| +250 rpm | 250/s | 4.0 s | 125/s | 8.0 s |
| +500 rpm | 500/s | 2.0 s | 250/s | 4.0 s |
| +1000 rpm (money shift) | 1000/s | 1.0 s | 500/s | 2.0 s |

⚠️ Taken literally from the ini comments, a single 1 s money-shift at +1000 rpm kills the engine.
Whether the engine internally divides K is **unverified** (see §7 fails) — implement literally first,
playtest, then scale. Turbo: +0.2 boost over threshold at K=5 = 1.0 life/s (1000 s to die — negligible);
at K=30 = 6/s (167 s). Threshold is normally set *above* limiter/max boost, so damage only occurs on
downshift over-rev or raised boost — historic cars are the exception (prior recon).

### 1.2 Visual damage thresholds [AC1 exact]

`damage.ini [VISUAL_OBJECT_n]`: `MIN_SPEED` / `FULL_SPEED` (km/h impact for that zone) interpolate
loose-part oscillation; `MIN_SPEED=FULL_SPEED=-1` = always on; `OSCILLATION_MAX_ANGLE` in degrees
(example exhaust: 1°, `MULT_G=0.1`) [22]. Community hood fix: `MIN_SPEED=60, FULL_SPEED=150` stops the
bonnet popping on kerb grazes [22]. Glass: `assetto_corsa.ini [DAMAGE] GLASS_THRESHOLD=0.99` effectively
disables windscreen cracking [21]. CSP deforming bonnet: full at 40 km/h impact (prior recon).
ACC adds: deformable body parts, window damage, headlight function loss, dynamic windshield dirt
cleaned in pits [25].

### 1.3 Damage % → effect [TUNE, anchored to §1 channels]

No Kunos %→pace table exists publicly. WEB-AC defaults (per-car aero gain multiplies the aero rows):

| Damage | Front DF | Rear DF | Drag | Corner grip (susp) | Toe offset | Engine power |
|---|---|---|---|---|---|---|
| 0% | ×1.00 | ×1.00 | ×1.00 | ×1.00 | 0° | ×1.00 |
| 25% | ×0.89 | ×0.88 | ×1.06 | ×0.95 | 0.4° | ×1.00 |
| 50% | ×0.78 | ×0.75 | ×1.13 | ×0.90 | 0.8° | ×0.97 |
| 75% | ×0.66 | ×0.63 | ×1.19 | ×0.85 | 1.1° | ×0.85 |
| 100% | ×0.55 | ×0.50 | ×1.25 | ×0.80 | 1.5° | ×0.55 → 0 at life 0 |

Impact → zone [TUNE]: `zone += ((Δv−8)/70)^1.5 × Damage%`, Δv = normal closing speed km/h:
20 km/h→8%, 40→31%, 60→64%, 80→100% (cap). Wheel-first hit: that corner suspension ×1.5 the increment.
HUD thresholds (prior recon): yellow >25%, orange >50%, red >75% (Live Telemetry chips: yellow 5–25%,
red >25% — pick one, document it).

## 2. Repair times

### 2.1 AC1 `car.ini [PIT_STOP]` [exact file values]

```ini
TYRE_CHANGE_TIME_SEC=10   ; per tyre
FUEL_LITER_TIME_SEC=0.2   ; per litre  (0.1 on many cars)
BODY_REPAIR_TIME_SEC=20   ; per 10% body damage
ENGINE_REPAIR_TIME_SEC=2  ; per 10% engine damage
SUSP_REPAIR_TIME_SEC=30   ; per 10% suspension damage
```
This exact block recurs across cars/mods [7][8]; variants: tyre 9 / fuel 0.13 / body 15 / engine 2 /
susp 16 (2006 F1 mod tuned to AI ~10 s stops) [7]; all-2 s on a Fiat Uno mod [7]; AI example fuel
0.6 s/L [7]. AI pit duration is *not* governed by these values (AI stops vary ~1–30 s regardless) [8].

| Repair | 10% | 25% | 50% | 100% |
|---|---|---|---|---|
| Body (20 s/10%) | 20 s | 50 s | 100 s | **200 s** |
| Suspension (30 s/10%) | 30 s | 75 s | 150 s | **300 s** |
| Engine (2 s/10%) | 2 s | 5 s | 10 s | 20 s |
| Tyres (10 s each) | — | — | 2 = 20 s | 4 = 40 s |
| Fuel 30 L | 3 s @0.1 s/L | 6 s @0.2 s/L | 18 s @0.6 s/L (AI ex.) | — |

[CALC] from per-10% rates. Matches player report: body repair trapped them ~45–60 s, mechanical
(susp/engine/tyres/fuel) much quicker, body only worth it in long races / open-wheelers [6].
AC1 v1.12: **suspension repair automatically fixes body too** [23] — EVO 0.9 explicitly reverted that
(suspension no longer repairs body; damage-rate assist added) [24]. Whether selected repairs run
sequentially (sum) or in parallel is unverified (§7); assume sum, cap displayed estimate accordingly.
What "% body damage" means given `BODY_DAMAGE` is km/h (cap speed?) is also unverified (§7).

### 2.2 ACC

Default full service (tyres + fuel + driver swap) **≈30 s** stationary, plus pit lane at **50 km/h**
limiter; bodywork/suspension repairs and brake changes add time on top (brakes = endurance only,
>12 h races) [9][10]. **No exact ACC seconds-per-% table found** (§7) — ACC shows the estimate in the
MFD pit page; clone that behaviour with AC1 rates scaled to a 30 s base service [TUNE].

## 3. Fuel burn per class

### 3.1 AC1 model [exact form, prior recon]

`burn L/s = rpm × gas × CONSUMPTION / 1000` (`car.ini [FUEL]`, with `FUEL` start L, `MAX_FUEL` tank L).
Documented `CONSUMPTION`: 0.00145 (50 L tank), 0.00167 (70 L), 0.0044 (120 L GT) (prior recon).
⚠️ **Correction to R5-24 replicate section:** its GT3 `K=0.0016` yields only ~0.8 L per 110 s lap at
avg rpm×gas=4550 — ~3.6× too low vs its own 2.9 L/lap target. Correct K for 2.9 L/105 s lap:
K=0.0061 at avg rpm×gas 4500, or K≈0.0042 at avg 6300 (7500 rpm × 0.84 gas) — consistent with the
documented 0.0044 GT value [CALC]. Calibrate K from target L/lap, never copy blind.

| K | Full-throttle burn @6500 rpm | @8000 rpm | Character |
|---|---|---|---|
| 0.00145 | 33.9 L/h | 41.8 L/h | road/small |
| 0.00167 | 39.1 L/h | 48.1 L/h | road/V8 |
| 0.0044 | 102.9 L/h | 126.7 L/h | GT race |

### 3.2 Burn + tank + stint by class

Typical 4–6 km lap; scale by lap length first (GT3 ≈0.50 L/km measured: Porsche Cup 2.42 L/4.91 km
Imola, 2.47/5.25 Mugello, 2.90/5.79 Monza, prior recon). Calculator ranges disagree by source —
both shown where they conflict.

| Class | Burn L/lap | Tank L | Stint laps @mid [CALC] | Source |
|---|---|---|---|---|
| GT3 [ACC] | 2.8–3.5 (gen. 2.5–4.0) | 100–120; ACC cars 114–132 (most 120) | 120/3.0 = 40 | [11][12][14] |
| GT4 [ACC] | 2.2–2.8 (gen. 2.0–3.0) | gen. 60–90, but ACC cars 95–127 (Alpine 95, M2 85, most 120) | 110/2.5 = 44 | [11][12][14] |
| GT2 [ACC] | 3.0–3.8 | ~110–120 | 110/3.4 = 32 | [11] |
| GTE/LMGT | ~2.8–3.5 | 90–110 | ~34 | [11] |
| LMP2/Hypercar | 3.5–5.5 (LMP1/2: 3.0–4.5) | ~75–90 | 75/4.0 = 19 | [12][13] |
| Formula/F1 hybrid | 1.5–2.5 (F1: 1.8–2.5) | 30–110 (F1 ~110) | 110/2.2 = 50 | [11][12][13] |
| Touring/TCR | 1.8–3.5 | ~80–100 | ~36 | [12][13] |
| Road/street | 1.5–3.0 [12] vs 3.5–5.5 [13] ⚠️ | 50–70 | 60/2.2 = 27 | conflict = lap length/power |
| Historic turbo outlier | ~11 (Indy 95, Road America, 100% turbo) | — | — | prior recon |

Fuel mass: 0.72 kg/L [ACC, 11] – 0.75 kg/L [13]; 100 L ≈ 72–75 kg ≈ 0.3–0.5 s/lap GT3;
10 kg ≈ 0.03–0.05 s/lap [13] (0.15–0.25 s per 10 L in some guides = upper bound, prior recon).
Strategy: `load = ceil(race_s/lap_s) × L/lap + 1–2 lap margin`; ACC auto-fill omits formation lap
(the classic trap) [11]. Worked: 45 min @1:44, 2.90 L/lap → 26 laps = 75.4 L, +2 margin = 82 L (prior).
Refuel rate §2.1. Out of fuel = engine cut, coast (prior recon). AI stint sizing uses separate
`fuel_cons.ini KM_PER_LITER` (prior recon).

## 4. ERS / KERS

### 4.1 Ferrari SF15-T [AC1 exact, Kunos guide]

| Quantity | Value |
|---|---|
| ICE (ICU) output | ~600 hp |
| MGU-K max deploy | **+160 hp = 119 kW ≈ 120 kW** [CALC] |
| Deploy cap | **4 MJ/lap** from battery to MGU-K |
| MGU-K regen cap | **2 MJ/lap** into battery |
| Net deficit | −2 MJ/lap → must be covered by MGU-H (exhaust heat) |
| Full-power deploy time | 4000 kJ / 120 kW = **33.3 s/lap** [CALC] |
| Full-power regen time | 2000 / 120 = **16.7 s/lap** of harvesting [CALC] |
| Hotlap profile | 70% deploy in gears >2 (preserves SoC to finish lap) |
| Ctrl+1 | MGU-K regen rate, 10 settings spanning 0–100% |
| Ctrl+2 | MGU-K deployment profiles (named maps, gear/speed dependent) |
| Ctrl+3 | MGU-H mode (incl. Motor: supplement MGU-K, e.g. qualifying) |
| Ctrl+4 | engine braking (prior HUD recon) |
| KERS button (held) | regen 0% + Hotlap profile + MGU-H Motor — drains SoC fast |

Source [15][16]. Note: one snippet says "maximum deployment of 2 MJ completed before lap end" in a
hotlap/0%-regen scenario [15] — read as battery-empty point in that scenario, not the 4 MJ cap; flag
as ambiguous. Battery usable window (≈4 MJ in real 2014–25 F1 regs) is **not stated** in the AC1 guide
found — [TUNE] 4.0 MJ usable, start SoC 100% (quali) / ~80% (race).

EVO Ferrari SF-25 (separate, do not mix into AC1): fuel flow cap 100 kg/h, MGU-K ≤120 kW charge/deploy,
4 MJ deploy / 2 MJ regen caps, MGU-H unlimited charge + direct deploy not counting to caps, MGU-H
modelled max ~30 kW, ~1000 hp total (~160 electric), ERS maps 1 (drain-to-0 from ~160 km/h) … 5 (charge) [18 in sources list: Overclockers EVO thread].

### 4.2 `ers.ini` schema [AC1 exact fields]

```ini
[KINETIC]            ; rear motor; [FRONT_MOTORS] mirrors this for front axle (AWD hybrids)
CHARGE_K=1.0         ; charge ∝ brake torque (incl. engine) × rotation speed
TORQUE_CURVE=kers_torque_power.lut   ; Nm vs rpm
COAST_CURVE=kers_torque_coast.lut    ; overrun drag Nm vs rpm
DISCHARGE_TIME=86400000  ; ms to drain battery at full delivery (example = 24 h = unlimited road hybrid)
HAS_BUTTON_OVERRIDE=0    ; KERS button commands full output if 1
MAX_KJ_PER_LAP=9999999   ; per-lap deploy ration (example = unlimited)
DEFAULT_CONTROLLER=0
BRAKE_REAR_CORRECTION=0  ; rear brake torque removed ∝ kinetic recovery
[HEAT]
CHARGE_K=0           ; charge ∝ turbo boost %
TORQUE_PERC=0        ; % of kinetic torque the heat unit can generate
```
Documented example values above are a road-hybrid mod example [18]; front-motor example
`DISCHARGE_TIME=792000` ms = 792 s [18]. Battery is tracked as **fraction of full charge**;
`DISCHARGE_TIME` drains it at full output, braking/overrun recharge via `CHARGE_K`, turbo heat via
`HEAT CHARGE_K`, pit limiter cuts deployment, pit stop recharges to full [17]. Each
`ctrl_ers_<n>.ini` is one delivery mode (multiplier on torque curve; negative = charge) [17][5].
SoC vs per-lap allowance are separate quantities — HUD must show both (prior HUD recon).
Unverified (§7): exact AC1 values for LaFerrari / P1 / 918 / LMP1 cars, pre-2014 KERS cars
(60 kW / 400 kJ/lap real-reg figures not confirmed in AC1 files this session).

### 4.3 Deployment/recovery defaults [TUNE]

| Profile | Deploy (% of 120 kW) | Regen | Use |
|---|---|---|---|
| Charge | 0–20% | 100% | rebuild SoC, +brake-bias rear correction |
| Low | 40% | 80% | race stint, net ≈ neutral with MGU-H |
| Medium | 60% | 60% | default race |
| High | 80% | 40% | attack |
| Hotlap | 100% gear ≤2, 70% gear >2 [AC1] | 0% | quali (AC1 value) |
| KERS override (held) | 100% | 0% + MGU-H motor [AC1] | battle button |

Recovery model: `regen_kW = min(120, brake_torque_rear × wheel_omega × CHARGE_K × regen%)`,
capped by 2 MJ/lap counter and SoC ≤100%; deploy capped by 4 MJ/lap counter and SoC >0;
fade deploy over final 2% SoC [TUNE, mirrors LibreCorsa AC-accounting note [17]].

## 5. DRS zones / rules

### 5.1 Rules [AC1 SF15-T exact + EVO 0.10 exact]

| Rule | AC1 (SF15-T guide) [15][16] | EVO 0.10 [19][20] |
|---|---|---|
| Where | denoted DRS zones only | track DRS zones only |
| Practice/quali | freely usable in zones | session underway + dry track |
| Race eligibility | within **1.0 s** of car in front | **<1.0 s at detection point**, armed after leader completes lap 1 |
| Activation | driver presses DRS in zone; white LED = available, 2nd LED = open | manual button or **Automatic DRS assist** (opens when available) |
| Auto-close | on braking at zone end | braking, throttle lift, pit limiter |
| Effect | slot gap in rear wing: drag ↓↓, top speed ↑, rear DF ↓ (balance shift) | same + HUD/wheel/dash LEDs + wing animation |
| Wet | not stated | disabled (dry only) |

Real-F1 differences (enabled after 2 laps, race-director wet disable, detection→activation offset)
are **not confirmed for AC1** this session (§7) — clone AC1/EVO column, not real regs.
Exact AC1 drag/DF % and per-track zone coordinates (`drs.ini`/track zones file) were **not obtained**
(§7). [TUNE] effect: rear-wing DF ×0.55–0.70, total drag ×0.88–0.92, top speed +10–15 km/h (F1),
actuation 0.25 s open / 0.15 s close, no deploy with pit limiter, DRS flap visual + LED/HUD states
`unavailable / available (yellow) / open (blue)` (prior HUD recon).

### 5.2 Zone data model [TUNE schema]

Per track, author zones as normalised spline positions (detection is *before* activation):
`{detection_s, activation_s, end_s}` e.g. main-straight zone `{0.92, 0.98, 0.06}` wrapping start/finish,
back-straight zone `{0.42, 0.48, 0.58}` — illustrative only, must be authored per WEB-AC track.
Eligibility latched at detection crossing (gap to car ahead <1.0 s, same lap, race armed);
consumed at zone end/brake/lift; re-arms next detection.

## 6. Cross-checks / contradictions recorded

- GT4 tank: generic 60–90 L [11] vs ACC car list 85–127 L [14] → use per-car values, class range is wrong for ACC.
- Road burn: 1.5–3.0 vs 3.5–5.5 L/lap [12][13] → lap-length/power dependent; use L/km + K calibration.
- Fuel mass 0.72 vs 0.75 kg/L; lap-time cost 0.03–0.05 s/10 kg vs 0.15–0.25 s/10 L → use former, latter upper bound.
- SF15-T "2 MJ deployment completed" snippet vs 4 MJ cap [15] → cap stands, snippet = scenario SoC empty.
- AC1 suspension-repair-fixes-body [23] vs EVO revert [24] → pick AC1 behaviour for clone, note toggle.
- R5-24 fuel K=0.0016 GT3 → corrected §3.1.

## 7. Failed / not obtained (recorded, not filled from memory)

Browser search/open hit **429 rate limit** mid-session; the following were not retrieved and are
**not** asserted above: ACC exact repair seconds-per-%; AC1 `drs.ini` zone coordinates per track and
DRS drag/DF coefficients; AC1 aero-damage gain values per car (`zone_*_cl/cd`); body-damage % definition
(km/h cap) and sequential-vs-parallel repair; engine-damage K internal scaling; exact `ers.ini` values
for LaFerrari/P1/918/LMP1/pre-2014 KERS cars; SF15-T battery usable MJ and full deployment-profile
tables; real-F1 vs AC1 DRS arming lap. Retry these as a fresh search batch when limit clears.

## Sources

[1] https://wiki.acmods.cn/en/car/instruments/inputs.html
[2] https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-439
[3] https://phpbb3.automationgame.com/viewtopic.php?f=13&t=7130&view=previous&sid=d2927ab2b5a28ee9b8726cbd4d4c5f27
[4] https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-613
[5] https://wiki.acmods.cn/en/evo/car/physics/
[6] https://www.overtake.gg/threads/how-do-pitstops-work.94958/
[7] https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-3621 (+ /page-3631, /page-4252)
[8] https://www.overtake.gg/threads/ai-pit-stops-take-a-long-and-random-amount-of-time.251629/
[9] https://solox.gg/acc-pitstop-guide/
[10] https://traxion.gg/the-dark-art-of-mastering-pit-stops-in-assetto-corsa-competizione/
[11] https://simracing.gp/fuel/
[12] https://simcoaches.com/pages/fuel-calculator
[13] https://www.apexsimapps.com/assetto-corsa-fuel-calculator.html
[14] https://www.gtplanet.net/forum/threads/acc-the-complete-car-teams-and-drivers-list-now-inc-2023-gtwc-pack-dlc.393917/
[15] https://www.assettocorsa.net/forum/index.php?threads/the-ferrari-sf15-t-power-unit-driving-advice.34454/
[16] https://www.overtake.gg/threads/assetto-corsa-ferrari-sf15-t-technical-guide.123938/
[17] https://docs.librecorsa.org/modding/ (+ /modding/converter-coverage/)
[18] https://www.overtake.gg/threads/rear-ers-motors.192880/ ; EVO SF-25: https://forums.overclockers.co.uk/threads/assetto-corsa-evo-jan-2025.18993003/page-12
[19] https://traxion.gg/assetto-corsa-evo-v0-10-patch-notes-free-roam-is-finally-here/
[20] https://simracing.fan/blog/assetto-corsa-evo/assetto-corsa-evo-010-opens-eifel-free-roam/
[21] https://www.assettocorsa.net/forum/index.php?threads/visual-damage-vs-mechanical-damage.20606/
[22] https://www.overtake.gg/threads/how-to-mod-links-ref.141062/
[23] http://joinkult.gg/games/assetto-corsa/patches/assetto-corsa-v1-12-update-available-9e299c6d
[24] https://support.505games.com/hc/en/assetto-corsa-evo/articles/assetto-corsa-evo-0-9-update-steam-45
[25] https://steamdb.Info/patchnotes/3705164/
Prior: `ffb-damage-fuel.md`, `../hud/tyres-damage-fuel-ers.md` (this recon tree).

## Replicate in WEB-AC:

- **State per car:** `bodyDamageKmh[4]`, `aeroF/aeroR 0–1` (× per-car `aeroDamageGain`: road/GT ≈0.2, GT2 0.6, formula 1.0), `susp[4] 0–1`, `engineLife 1000→0`, `gearbox 0–1`, session `damagePct 0/50/100` (default 100), separate tyre-wear/fuel multipliers.
- **Impact:** Δv normal km/h; store `bodyDamageKmh[side]=max(...)`; zone increment `((Δv−8)/70)^1.5×damagePct` (20→8%, 40→31%, 60→64%, 80→100%); wheel-first → corner susp ×1.5. Effects per §1.3 table; toe 1.5°×susp, pull ∝ front asymmetry, hood flap from `MIN_SPEED 60/FULL_SPEED 150` visual-object interpolation, glass crack >50% front, headlight out >70% front side, dirt alpha off-road, no detachment/fire.
- **Engine/gearbox:** literal ini formula §1.1 (`life -= max(0,rpm−thr)×RPM_DAMAGE_K×dt`, turbo likewise; defaults thr=limiter+250, K=1, turbo thr=maxBoost+0.1, K=5) behind a `engineDamageScale` playtest knob (start 0.1 if literal 1 s money-shift death feels wrong — document deviation); power ×1.00 above 500 life → ×0.55 at 0, smoke <300, dead at 0. Bad H-shift (rpm mismatch >1500) gearbox +=0.04, >0.7 → 20% missed shift, 1.0 stuck neutral.
- **Repair (pit menu with live estimate):** AC1 rates — body 20 s/10%, susp 30 s/10%, engine 2 s/10%, tyre 10 s each, fuel 0.1 s/L (0.2 classic variant toggle); checkboxes per family, total = sum of selected; suspension repair also clears body (AC1 v1.12 behaviour, toggle for EVO behaviour); ACC mode: 30 s base service incl. tyres/fuel/driver, repairs added on top, 50 km/h pit limiter. Show `+Xs` per checkbox before confirming — body 50% = +100 s must be visible, that's the AC1 lesson.
- **Fuel:** `burnLps = rpm×gas×K/1000 × fuelMult`; calibrate K per car from target L/lap (GT3 K≈0.0042–0.0061 depending on avg rpm×gas — **not** 0.0016; road 0.00145, GT documented 0.0044); tanks/burn/stint per §3.2 table (GT3 120 L/3.0, GT4 110/2.5, GT2 110/3.4, LMP 75/4.0, F1 110/2.2, road 60/2.2); mass 0.74 kg/L at tank position; HUD litres + L/lap 5-lap rolling + laps left + to-finish, `--` until lap 1, amber <3 laps, red <1; setup load slider with laps estimate + formation-lap warning; sputter <0.5 L, cut at 0.
- **ERS (hybrid cars only, hide UI otherwise):** SoC fraction + MJ counters `deployMJlap ≤4.0`, `regenMJlap ≤2.0` (F1 profile; road hybrid = unlimited `MAX_KJ_PER_LAP`, `DISCHARGE_TIME` huge); MGU-K 120 kW/160 hp on top of ~600 hp ICE; profiles Charge/Low/Med/High/Hotlap per §4.3 (Hotlap 100% gear≤2, 70% above — AC1 exact); Ctrl+1 regen 0–100% in 10 steps, Ctrl+2 profile, Ctrl+3 MGU-H mode, Ctrl+4 engine brake; KERS hold = regen 0 + Hotlap + MGU-H motor; regen from rear brake torque × CHARGE_K with rear brake correction, MGU-H charge ∝ boost; pit limiter cuts deploy, pit stop SoC→100%; HUD SoC bar (green>50/yellow>20/red<20, blue deploying, green charging) + red tick = lap allowance left.
- **DRS (formula/DRS cars only):** zones authored per track `{detection_s, activation_s, end_s}`; practice/quali free in zone, race latched <1.0 s at detection and armed after leader lap 1 (EVO rule, stricter than AC1 — toggle `drsRaceArmLap`); dry-only toggle; manual press to open, auto-DRS assist option; close on brake/lift/pit-limiter/zone-end; effect rear DF ×0.62, total drag ×0.90, 0.25 s actuation, flap animation + LED/HUD yellow-available/blue-open; balance shift must be felt (rear DF loss), not just top speed.
- **Verify before shipping numbers:** re-run §7 failed searches (ACC repair s/%, drs.ini zones/coefficients, aero zone gains, ers.ini per hybrid car) and replace [TUNE] rows with file values where found.
