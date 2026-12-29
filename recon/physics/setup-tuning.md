# Assetto Corsa — Car Setup / Tuning Options + Ranges (RECON R5-23)

Scope: **AC1 (2014) primary** — what WEB-AC replicates — with **ACC** values flagged where they differ (ACC is the cleaner modern setup-screen reference; AC EVO inherits ACC tab layout). Ranges are *per-car in the car's data* (`setup.ini`/`car.ini` in AC1, BoP tables in ACC): there is no universal slider range, so "typical range" = span seen across road/GT/open-wheel cars, "default" = typical Kunos default/aggressive preset. Steps are UI increments. Reference only; do not ship Kunos assets/values verbatim per-car.

Sources key: [AC-guide]=https://holymod.com/en/assetto-corsa/guias/assetto-corsa-setups-guide/ · [ACC-guide]=https://holymod.com/en/assetto-corsa/guias/acc-setups-guide/ · [Steam-guide]=https://steamcommunity.com/sharedfiles/filedetails/?id=2231125504 · [Pressures]=https://www.apexsimapps.com/tyre-pressures-assetto-corsa.html · [Compounds]=https://www.hardwareluxx.de/community/threads/assetto-corsa.933539/page-112 · [AC-params]=https://configuracion.patagoniasimracing.cl/en/setups/ac_original · [Wiki]=https://Wikipedia.co.uk/wiki/Assetto_Corsa · ACC example values: https://www.thetenths.com/guides/assetto-corsa-competizione/monza-grand-prix-5-793-km/mclaren-720s-gt3-evo , https://www.thetenths.com/guides/assetto-corsa-competizione/brands-hatch/porsche-911-gt3-r-991-2 · AC GT3 example: https://www.thetenths.com/guides/assetto-corsa/nurburgring-nordschleife/mercedes-amg-gt3

## 1. Setup screen layout / colours

### AC1 (pit menu)
- Entered only in pits: right-hand vertical icon sidebar (drive / setup-wrench / lap times / telemetry…), setup opens as **translucent dark-charcoal panels over the live 3D pit scene** (car visible behind/beside, blurred). Top tab row, white uppercase labels, **active tab red** (#C00-ish Kunos red), inactive grey/white; thin red underline. Left column = editable rows: label left, `◀ value ▶` stepper (or −/+) right, value in white mono-ish sans; unavailable params greyed/`-`. Right/centre = **Car Status** panel: top-down car diagram + per-corner live readouts (camber, caster, pressure cold/hot, temp I/M/O, toe, grain/blister %, wear) and front/rear height mm — updates as you step values [images: setup-ac-tyres.jpg, setup-acc-aero3.jpg].
- Tabs (car-dependent subset): **Setup I/O (load/save/default, track folder list) · Generic/General · Gears · Tyres · Fuel · Electronics · Aero · Alignment · Suspension · Dampers · Drivetrain · Brakes** [AC-guide][Wiki]. Console AC regroups: General/Aero/Drivetrain/Dampers/Electronics/Suspension (tyres+alignment inside Suspension).
- Save: named `.ini` → `Documents/Assetto Corsa/setups/<car>/<track>/`, sections `[TYRES] [FUEL] [ABS]…` [AC-guide]. Content Manager adds setup sharing/exchange panel.
- Feedback colours: tyre app/status numbers green=in window, blue=cold, red=hot/over-pressure; grain/blister % warn.

### ACC (modern reference, cleaner to clone)
- Full-screen dark UI, car centre (3/4 or side profile), **6 tabs top: TYRES · ELECTRONICS · FUEL & STRATEGY · MECHANICAL GRIP · DAMPERS · AERO**, active tab red pill/underline, white text, dark grey panels with red accents; header `PITS / SETUP <name>`, session/track temp top-right, BACK / LOAD-SAVE bottom [ACC-guide][images: setup-acc-aero.jpg, setup-acc-aero2.jpg].
- Tyres tab: 4 corner cards (FL/FR/RL/RR) each pressure/toe/camber (+caster front), LAST READINGS (pressure, I/M/O temps, wear, pad/disc wear) flanking. Aero tab: REAR panel left / FRONT panel right (ride height, wing/splitter, brake ducts), centre side-view car with **rainbow airflow streamlines** (blue→green→yellow→red), FRONT AERO VARIATION % readout, white explanation card right. Dampers: 4 corner columns × bump/fast-bump/rebound/fast-rebound clicks. Mechanical Grip: ARB, wheel rate, bumpstop rate/range, brake power/bias, steer ratio, diff preload.
- Presets: **Safe / Aggressive / Wet** per track — key UX idea. EVO: same 6 tabs, sliders instead of steppers, BACK/APPLY/CANCEL/SETUP PRESETS bottom [setup-evo-tyres.jpg].

## 2. Full parameter table

Legend: ↑ = increase effect. Classes: R=road, GT=GT3/GT4/GTE, OW=open-wheel/formula, P=prototype.

### Tyres
| Param | Typical range / step | Default/typical | Effect ↑ |
|---|---|---|---|
| Compound | R: Street(ST)/Semislick(SM)/Street-Vintage(SV)/Hypercar(HR); GT: Slick S/M/H (+SS,SH on GT2), Wet; OW: US/SS/S/M/H slicks [Compounds] | SM road, M slick GT | Softer: +grip, lower opt temp, much faster wear/thermal deg. Harder: reverse, long stint/hot track |
| Cold pressure /corner | ~15–45 psi slider (car-clamped, e.g. ACC 20.3–35.0), step 0.1 psi (AC1 often 1 psi UI, 0.1 in ACC/EVO) | see hot targets below; cold ≈ hot −2..5 | ↑: smaller patch, sharper, less flex/heat build, centre wear, less grip past optimum; ↓: bigger patch, more heat/wear, vague, shoulder wear. **Set cold, judge hot after 2–3 laps** [Pressures] |
| Hot pressure target | GT slick **26–28** (ACC dry **26.0–27.0**, wet 29.5–31.0); LMP 24–27; Formula 21–24; semislick 28–30(–32 MX-5 Cup); TCR 28–31; street 30–33; vintage 26–30; wet 28–32 [Pressures][ACC-guide] | 26.5 GT3 | Rise cold→hot: GT +3..5, semi +3..4, street +2..3, wet +1..2 psi; +10°C track ≈ +0.5–1 psi hot |
| Optimum core temp | Street 75–85°C; Semislick 75–100; GT3 S 80–110/M 75–105/H 70–100; GT2 SS/S 90–105, M 85–105, H/SH 80–100; Exos S1 SS 85–110/S 105–125/M 90–115/H 110–135; vintage F1 50–90 [Compounds]; ACC DHF 70–100, best 80–90 | ~85–90 GT | Below: graining, no grip. Above: blistering, pressure runaway, deg. More camber/toe = faster heat |

### Alignment (AC1 own tab; ACC inside Tyres)
| Param | Range/step | Typical (R / GT / OW) | Effect |
|---|---|---|---|
| Camber F | −4.5..−0.3° (drift to −7), step 0.1° [AC-params] | −1..−2 / −3.0..−4.0 / −3.5..−4.5 | More negative: +cornering patch/grip & inner-shoulder heat/wear, −braking/traction patch. ACC GT3 ex −3.8..−3.3 |
| Camber R | −4..−0.2°, 0.1° | −1..−1.8 / −2.0..−3.0 / −1.0..−2.0 | As front; excess kills traction. ACC ex −2.9..−2.4 |
| Toe F (per wheel; − = out) | −0.30..+0.20°, 0.01° | −0.05..0 / −0.10..−0.02 / −0.08..0 | Toe-out: sharper turn-in, darty, scrub/heat/wear, straight-line instability. Toe-in: stable, dull |
| Toe R (+ = in) | −0.10..+0.40°, 0.01° | +0.05..+0.15 / +0.10..+0.25 / +0.10..+0.20 | Toe-in: rear stability/traction, −rotation, +heat. Toe-out rear: rotation, snap |
| Caster | **Not adjustable in AC1 UI** (in suspension data, ~5–12°); ACC selectable list ~8–14°, ex 10.4–12.0 | 8 GT | ↑: steering weight/self-centre, camber gain in turn, stability; heavy/slow |
| Steer ratio (ACC Mech. Grip) | ~10–16 (list), step 1 | 12 | ↓ quicker steering, twitchier; ↑ calmer, more lock needed |

### Suspension / Mechanical Grip
| Param | Range/step | Typical | Effect ↑ |
|---|---|---|---|
| Spring / wheel rate F,R | R 20–80, GT 90–260, OW 60–200 kN/m (=N/mm×1000; UI kN/m or N/m), step 1–5 kN/m. ACC GT3 F 127–190k, R 140–260k N/m | GT F~150k R~160k | Stiffer axle: less roll/pitch, sharper, worse bumps/kerbs/grip on rough; balance: stiffen F→understeer, stiffen R→oversteer [Steam-guide] |
| Ride height F,R | GT F 50–70, R 55–90 mm; R 90–160; OW F 25–45, R 40–70; step 1 mm (AC1 sometimes as offset −20..+30 mm from base) | GT 52–58 / 58–78, rake +5..15 | Lower: ↓CoG, +floor/splitter DF (to a point), bottoming/stall risk. ↑R rake: +rear DF/drag, rotation, pitch-sensitive |
| ARB F,R | AC1 N/m: R 0–30k, GT 0–120k, OW to ~85k F; ACC clicks 0–6 (GT4 0–3), step 1 click/1k | ACC F 3–5, R 1–3 clicks | Stiffer F: −roll, +understeer, crisper; stiffer R: +rotation/oversteer, −traction over kerbs. Fast balance lever |
| Bumpstop/packer rate + range/travel | Rate 0–2000 N/mm-ish (ACC 300–1000), range 0–40 mm travel | ACC 500–700 / 10–25 mm | Earlier/harder engagement = sudden spring-rate jump: platform control vs snap/bottoming. AC1: packer rate, travel range |
| Heave/third spring (OW/P, some GT) | car-specific kN/m + damper | — | Controls pitch/heave aero platform without roll stiffness |

### Dampers (per corner; AC1 bump/rebound + fast bump/rebound on race cars)
| Param | Range/step | Typical | Effect ↑ |
|---|---|---|---|
| Slow bump (compression) | AC1 ~1000–12000 Ns/m; ACC clicks 0–20 (typ 5–9), step 1 | GT F6–8 R7–9 clicks | Resists dive/roll onset: sharper load transfer, worse bump absorption; transient balance (entry) |
| Slow rebound | AC1 ~1500–16000 Ns/m; ACC 0–20 (typ 8–12) | F9–11 R10–11 | Controls extension/roll release: ↑F rebound = holds nose down, exit understeer; ↑R = rotation on lift/brake, jacking-down if excess |
| Fast bump | ACC 0–20 (typ 4–7); AC1 Ns/m lower than slow | 5–6 | Kerb/bump strike harshness vs bottoming |
| Fast rebound | ACC 0–20 (typ 6–11) | 7–9 | Wheel drop after kerb/crest; excess = skitter, loss of contact |

### Aero
| Param | Range/step | Typical | Effect ↑ |
|---|---|---|---|
| Rear wing | AC1 angle 0–~20° or clicks 0–12+ (GT ex 0–12, Monza 0–2, high-DF 8–12); OW 0–30°+; step 1 click/0.5–1° | GT mid 4–7 | +rear DF/stability fast corners & braking, +drag/−top speed (several km/h per few clicks), high-speed understeer |
| Front wing (OW) / splitter (GT) | OW 0–30°+; GT splitter clicks 0–5 (ACC), step 1 | GT 0–3 | +front DF, turn-in/high-speed rotation, drag, pitch sensitivity; balance vs rear wing |
| Brake ducts F,R (ACC/EVO; AC1 rare) | 0–6 clicks each, step 1 | F2–4, R1–3 (quali low, race higher) | +cooling (target F 600–650°C, R ~450°C), +drag; too cold = no bite/glazing, too hot = fade/wear |
| DRS / active aero | on/off + zones (OW/DTM) | — | Drag dump on straights |

### Drivetrain / Gearing
| Param | Range/step | Typical | Effect ↑ |
|---|---|---|---|
| Individual gear ratios 1–6/7/8 | ratio sets per car (e.g. 3.1→0.8), pick from list/step 0.01; shown with max speed per gear km/h | top gear hits limiter at end of longest straight | Taller (lower numeric): +top speed, −accel; shorter: reverse. Space to stay in powerband |
| Final drive | list e.g. 3.0–5.5, step ~0.05–0.1 (only lever on many GT/road) | car/track | Scales all gears at once — main gearing lever |
| Diff power lock | AC1 0–100% (0.0–1.0), step 5%/0.05; **ACC fixed by homologation** | GT 25–60%, drift 80–100 | +lock on throttle: traction, exit understeer→both-wheel spin/snap if excess; −: inside-wheel spin, rotation |
| Diff coast lock | 0–100%, step 5% | GT 30–50% | +lock off-throttle/braking: stability, entry understeer; −: rotation, lift-off oversteer [Steam-guide] |
| Diff preload | 0–300 Nm (typ range 10–260), step 5–10 Nm; ACC only diff adj. | ACC 50–140 (typ 90–120), AC GT ~60 | Always-on lock floor: +stability/traction & tight/resistant turn-in, tyre scrub; can override power/coast feel |
| Engine limiter / boost / turbo % | limiter list; boost 0–100% (road/tuned) | 100% quali | Power vs reliability/heat/fuel |

### Brakes / Electronics / Fuel
| Param | Range/step | Typical | Effect ↑ |
|---|---|---|---|
| Brake bias (% front) | ~50–70% (ACC 50–65), step 0.1–0.5%; cockpit-adjustable live | GT 54–60 (typ 56–58), R 60–70 | Forward: stable, front lock/understeer, longer if locking; rearward: rotation, rear lock/spin. Move rear as fuel burns/tyres wear |
| Brake power/pressure | 80–100% (some 50–110), step 1% | 98–100 | Max torque: ↓ helps no-ABS lock control, ↑ bite |
| Brake pads (ACC) | 1 sprint / 2 endurance / 3 wet / 4 demo | 1 quali, 2 race | Bite vs wear/heat window |
| ABS | 0=off..~10–12 levels (car), step 1; live-adjustable | GT 2–5 dry, +2 wet | Earlier intervention: no lock, longer/wooden; lower: shorter, lock/flat-spot risk |
| TC (TC1; TC2 cut/slip on some) | 0..~11–12, step 1; live | GT 1–4 dry, 5–8 wet | More cut: safe traction, slower exit/heat; less: rotation, wheelspin |
| ECU/engine map | 1=full power … higher=wet/eco (car list) | 1 dry | Throttle map, power, consumption; wet map softens delivery |
| Engine braking | 0–~10/list where fitted (AC1 some cars; not ACC GT3) | mid | ↑: rear drag on lift, rotation/instability; ↓: stability, coasting |
| Hybrid: MGU-K deploy/recovery, ERS mode, KERS | modes/% (OW/P/hypercar) | qualy max | Deploy = power/balance shift; recovery = rear braking effect |
| Fuel | 1 L .. tank (R 40–70, GT 110–120, OW ~110 kg/L), step 1 L; ACC + pit strategy, tyre set, fuel/lap readout | quali 5–15 L, race = laps×use+1 | Weight: ~0.7 kg/L, ~0.03–0.05 s/lap per 10 L GT; balance shift as it burns; under-fuel = DNF |
| Ballast/restrictor (server/BoP, not driver setup) | kg / % | 0 | Slows car for class balance |

## 3. Tuning order / diagnosis (for tooltips & presets)
Order: pressures (hot window) → aero/ride-height/rake → springs/ARB (mech balance) → alignment → dampers (transients) → diff/brakes/gearing → electronics [setupx: https://setupx.es/en/blog/how-to-make-a-setup-in-assetto-corsa]. One change at a time.
- Entry understeer: soften F ARB/springs, F toe-out, ↓diff coast/preload, bias rearward, +splitter/−rear wing (fast). Entry oversteer: reverse + ↑rear toe-in/wing.
- Mid under/over: ARB/spring balance, camber, pressures. Exit under: ↓diff power, soften R? (traction), TC↓. Exit over: ↑diff power/preload carefully, soften R ARB, ↑rear wing/toe-in, TC↑.
- Bumps/kerbs: soften springs/fast bump, ↑ride height/travel. Bottoming: ↑springs/packers/height. Tyre I/M/O spread: camber (I hot=too much), pressure (M hot=over, edges hot=under).

## 4. Replicate in WEB-AC:
Setup screen (pit overlay, dark translucent panels over 3D car, red active tab, white steppers `◀ value ▶`, Car Status corner readouts + top-down diagram; presets **Safe/Aggressive/Wet/Default + Save/Load named setups to localStorage as JSON** mirroring `.ini` sections):
- **Tabs (6, ACC-clean): Tyres · Electronics · Fuel & Strategy · Mechanical Grip · Dampers · Aero** (+ Gears tab only for OW/road cars with ratio sets; fold gearing into Drivetrain section of Mechanical Grip for GT).
- **Tyres:** compound select (per class: ST/SM, Slick S/M/H, Wet), cold pressure 4 corners 18–35 psi step 0.1 (default per class to land hot 26.5 GT / 29 semi / 31 street), camber F/R (−4.5..0 step 0.1), toe F/R (−0.30..+0.40 step 0.01). Show predicted hot pressure + I/M/O temp after laps; green/blue/red window colouring.
- **Aero:** rear wing 0–12 clicks, splitter/front wing 0–5 (OW 0–25°), ride height F/R mm + rake readout & front-aero-% bar, brake ducts F/R 0–6. Rainbow streamline side view optional flair.
- **Mechanical Grip:** springs F/R kN/m (class-clamped), ARB F/R 0–6 clicks, bumpstop rate/range, brake bias 50–65% step 0.2, brake power 80–100%, steer ratio, diff preload 0–250 Nm step 10, diff power/coast 0–100% step 5 (hide on GT3-ACC mode, show AC1 mode), final drive list.
- **Dampers:** bump/rebound/fast-bump/fast-rebound clicks 0–20 per axle (link L/R by default, unlink toggle) — axle-level is enough; per-corner only in data model.
- **Electronics:** TC 0–11, ABS 0–10, ECU map 1–4, engine braking where fitted; live-adjustable in-car (keys) for bias/TC/ABS.
- **Fuel & Strategy:** fuel L slider + laps estimate (fuel/lap), tyre set/pads 1–3, pitstop preset.
- Physics hooks (must actually do something): pressure→patch/heat, compound→grip/wear/opt-temp, camber/toe→lateral grip+heat+drag, springs/ARB→roll & axle load transfer balance, dampers→transient transfer rate, wing/splitter/rake→DF balance + drag ∝ v², diff power/coast/preload→yaw on/off throttle, bias→lock order, gearing→top speed/accel, fuel→mass. Skip: caster, heave springs, packers detail, hybrid maps, per-corner damper asymmetry (keep in schema, no UI).
