# Setup Screens Deep — AC1 + ACC Every Tab / Option / Range (WAVE2 R5)

Reference only, inside `recon/` only. Builds on `setup-tuning.md` (read first). **Critical exactness rule:** neither game has one universal range. AC1 ranges/steps/defaults live per-car in `setup.ini` (tabs/rows appear only if the car exposes them); ACC ranges are per-car homologation lists/clicks. Below: **V**=verified in screenshot/search snippet cited, **T**=typical span across cars in that class, **E**=estimated/inferred where UI hides limits. Never hard-code one car's list as universal. Units as displayed (psi, °, mm, N/m, Nm, %, clicks, L).

**Failures recorded:** `browser.open` on solox.gg ACC guide + patagoniasimracing AC catalogue → HTTP 429 upstream, retry exhausted (not retried per instruction); used their search snippets + other sources instead. No new screenshots fetched — 6 images below are re-encodes (JPEG q80, ≤1280w, <300KB) of prior recon screenshots already in `recon/images/physics/`, renamed `setup-deep-*`; therefore Tyres/Electronics/Fuel/Mechanical/Dampers ACC tabs and most AC1 tabs have **no direct screenshot in this pass** and are enumerated from guides/snippets (flagged). Exact per-car click lists (e.g. every caster value) are not published in sources found — recorded as list-type, not invented.

Images (6/12): `../images/physics/setup-deep-ac1-tyres-carstatus.jpg` (1280×725) · `setup-deep-acc-aero-lambo.jpg` (1139×840) · `setup-deep-acc-aero-safe.jpg` (1024×576) · `setup-deep-acc-aero-aggressive.jpg` (1024×576) · `setup-deep-acc-aero-safe-nsx.jpg` (1280×720) · `setup-deep-evo-tyres-sliders.jpg` (1280×720, EVO comparator only).

## 1. Screen layout — % of screen + hex (measured from images above)

### AC1 pit setup (V, ac1-tyres image)
| Element | Position / size (% W×H) | Colour |
|---|---|---|
| Left icon sidebar (Drive/Setup-wrench/Lap times/Telemetry/… ~5 stacked squares) | x0–6.5%, y14–68%, each ~6.5×11% | red `#B80D0E`–`#800A08` sampled, white glyph, active brighter |
| Top tab bar (scrollable, `<` at x15.5%) | y0–4.5%, full width; each tab ~11% W | bar slate `#3A4652` approx, white uppercase text, thin white separators |
| Active tab (TYRES) | x29.5–42%, y0–4.5% | solid red `#BF0709` sampled |
| Edit panel (TYRES) | x16–43.5%, y7–51% | translucent charcoal `#323031` sampled @~65% opacity over live 3D pit scene |
| Row label pill | centred over control, ~11% W ×2.5% H | red `#A00100`–`#C00` sampled, white 11px text |
| Stepper control `− [ value ] +` / `◀ [ value ] ▶` | ~11.5% W ×3% H; compound row ~21% W | white `#FFFFFF` field, black text, red tick under slider |
| Car Status panel | x49.5–78.5%, y7–73% | translucent charcoal as above; white text; title centred |
| Car (3D, rear 3/4) | centre-bottom x40–74%, y52–100%, behind panels | live scene, not dimmed to black |
| Background | full-bleed pit/track daylight | no blur/vignette panel behind whole screen |

Car Status readouts (V, exact labels): per corner `Camber:`, `Caster:` (front only), `Pressure: Cold:xx Hot:xx`, `Temp: I/M/O` (3 numbers), `TOE:`, `Grain/Blister: x% / x%`; plus `Front Height: ~xx mm - min: xx`, `Rear Height: ~xx mm - min: xx`. Values update live when stepping. Note screenshot shows extreme 45/15 psi — a demo/extreme, not a default.

### ACC setup (V, acc-aero images)
| Element | Position / size | Colour |
|---|---|---|
| Header: ACC+GT logos left, `PITS / SETUP <name>` or `SETUP Safe/Aggressive preset` centre-right, session box (time, FREE PRACTICE, track grip OPTIMUM/FAST, air/track temp, wind km/h) top-right | y0–14%; logos x1–26%, title x30–72%, session x80–98% | near-black `#0A0A0C` bg over darkened garage photo; white text; preset name sometimes red `#E30613` |
| Tab bar: `TYRES ELECTRONICS FUEL & STRATEGY MECHANICAL GRIP DAMPERS AERO` (+LB/RB hints on console) | x4–80%, y14–21% (help-card layout) or full-width y18–25% (no help card) | black `#050505` bar, white bold uppercase ~15px; active tab red pill `#D90504` sampled, white text |
| Help/explanation card `SETUP / <TAB> / paragraph…` | x80.5–98%, y21–94% when shown | white `#FFFFFF`, black text — clone-worthy: per-tab explanation |
| Edit boxes (e.g. REAR / FUEL LOAD TEST / FRONT) | each ~24% W ×17% H, y31–48%, x6/32/58% | black translucent, 1px grey border; focused box 2px white border |
| Row: label left, `< [red bar] value >` right | row ~4.5% H | label white lowercase; value white; **red fill bar behind value = position in range** `#D90504`; chevrons white |
| Car side profile + rainbow airflow streamlines (Aero) | x8–78%, y52–88% | streamlines blue→green→yellow→orange→red |
| `FRONT AERO VARIATION / Base ride height 65 rear - 60 front / x.x %` box | x36–62%, y86–94% | dark grey translucent, white text |
| Footer: `BACK` bottom-left, `LOAD / SAVE` bottom-right button | y95–100% | dark bar, white text, thin top rule |

Other ACC tabs (from guides, layout inferred same shell): Tyres = 4 corner cards FL/FR top, RL/RR bottom around centre car + `LAST READINGS` side columns; Electronics = left list + 3/4 car right; Fuel & Strategy = left fuel/tyre/pads + right PitStop Strategy box; Mechanical Grip = FRONT box left / REAR box right (or 4-corner columns); Dampers = 4 corner columns. EVO comparator (V): tabs `TYRES ELECTRONICS FUEL & STRATEGY SUSPENSION DAMPERS AERO` y15–21%, active white pill/black text, inactive `#3E3D45`; corner cards `#3B3A42` translucent with **sliders** (white fill+knob on black track) instead of steppers; LAST READINGS black stacks x6–16% & 84–94%; footer `BACK APPLY CANCEL` left, `SETUP PRESETS` right.

## 2. Tab inventory — exact order

**AC1 (car-dependent subset, V):** `GEARS · TYRES · FUEL · ELECTRONICS · AERO · ALIGNMENT · DAMPERS · DRIVETRAIN · GENERIC · SUSPENSIONS · SUSPENSION ADV. · PITSTOP STRATEGY` (Ferrari 488 GT3 / Nissan GT-R GT3 order in sources; order varies by car/version, some cars omit Gears/Electronics/Suspension Adv./Pitstop; console regroups). Setup I/O (load/save/default + track folder list) is reached from pit sidebar, not a tab. Saved `.ini` → `Documents/Assetto Corsa/setups/<car>/<track>/`, sections `[TYRES][FUEL][ABS]…`.

**ACC (fixed 6, V):** `TYRES · ELECTRONICS · FUEL & STRATEGY · MECHANICAL GRIP · DAMPERS · AERO`. Presets **Safe / Aggressive** (+Wet on some cars/tracks) via LOAD/SAVE; saved `.json` → `Documents/Assetto Corsa Competizione/Setups/<car>/<track>/`; wrong-car file reverts to Safe.

## 3. AC1 exhaustive table (per tab)

Defaults column = typical Kunos default/preset by class: **R**oad / **GT**3-GTE / **OW** formula / **P**rototype. `—` = not fitted/hidden on that class.

| Tab | Option (exact-ish label) | Unit | Range (T, per-car) | Step | Default R / GT / OW |
|---|---|---|---|---|---|
| Gears | Gear 1…6/7/8 ratio (each, if adjustable) | ratio :1, + max speed km/h readout/gear | list per car ~3.1→0.8 | list/0.01 | fixed R/GT mostly; OW adjustable |
| Gears | Final drive / gear set | ratio | list ~3.0–5.5 | ~0.05–0.1/list | car/track; main lever R/GT |
| Tyres | Compound `◀ name (code) ▶` | enum | R: Street(ST)/Semislick(SM)/Vintage(SV)/Hypercar(HR); GT: Slick S/M/H (+SS/SH), Wet; OW: US/SS/S/M/H | 1 enum | SM / M / S–M |
| Tyres | Pressure LF/RF/LR/RR (cold) | psi | ~15–45 slider, car-clamped (E 16–34 catalogue) | 1 psi UI (0.1 some) | ~30 / ~23–25 / ~20–22 cold → hot 31/26.5/23 |
| Fuel | Fuel | L | 1–tank (R40–70, GT110–120, OW~110) | 1 | ~20 / 30–60 / 30 |
| Electronics | Traction Control (TC) | level | 0=off–~11 (car) | 1 | 3–5 / 2–4 / — |
| Electronics | ABS | level | 0=off–~10–12 | 1 | 3–5 / 2–4 / — |
| Electronics | Engine brake / engine map (where fitted) | level | 0–~10/list | 1 | mid / mid / list |
| Electronics | Turbo boost / limiter (road/tuned, some) | %/list | 0–100% | 5–10% | 100 / — / — |
| Electronics | KERS/ERS/MGU-K deploy+recovery, DRS (hybrid/OW) | mode/% | list | 1 mode | — / — / qualy max |
| Aero | Front wing / splitter | clicks or ° | GT 0–5–9 clicks; OW 0–30°+ | 1 / 0.5–1° | — / 1–3 / mid |
| Aero | Rear wing | clicks or ° | GT 0–12; OW 0–30°+ | 1 / 0.5–1° | — / 4–8 / mid |
| Aero | Brake ducts F/R (rare AC1) | clicks | 0–6 | 1 | — / 2–4,1–3 / 2–3 |
| Alignment | Camber LF/RF, LR/RR (per corner/axle) | ° | F −4.5..−0.3 (drift −7), R −4..−0.2 | 0.1 | −1.5/−1.3 · −3.5/−2.6 · −3.8/−1.8 |
| Alignment | Toe front / rear (per wheel, −=out F) | ° (some mm) | F −0.30..+0.20, R −0.10..+0.40 | 0.01 | −0.02/+0.10 · −0.06/+0.15 · −0.05/+0.15 |
| Alignment | Caster | ° | **not adjustable AC1 UI** (data 5–12, readout only) | — | ~7 R / 8 GT / 7 OW |
| Dampers | Bump F/R (slow compression) | Ns/m | ~1000–12000 | ~100–500 | low / ~3500–4500 / ~4000 |
| Dampers | Rebound F/R (slow) | Ns/m | ~1500–16000 | ~100–500 | low / ~5500–7000 / ~6000 |
| Dampers | FST Bump F/R | Ns/m | lower than slow, car list | ~100–500 | —R / ~2000–3000 / ~2500 |
| Dampers | FST Rebound F/R | Ns/m | car list | ~100–500 | —R / ~3500–5000 / ~4500 |
| Dampers | Heave damper F/R (OW/P, some GT) | Ns/m | car list | list | — / — / mid |
| Drivetrain | Diff power lock | % (0.0–1.0) | 0–100 | 5 | 30 / 40 / 40 (drift 80–100) |
| Drivetrain | Diff coast lock | % | 0–100 | 5 | 30 / 40 / 40 |
| Drivetrain | Diff preload | Nm | 0–300 (T 10–260) | 5–10 | 40 / 60–100 / 80 |
| Drivetrain | AWD split / centre diff (AWD cars) | % | car list | 5 | car / — / — |
| Generic | Brake bias (% front) | % | ~50–70 | 0.1–0.5 | 62 / 57 / 56 |
| Generic | Brake power | % | 80–100 (some 50–110) | 1 | 100 / 100 / 100 |
| Generic | Steer ratio / steering lock (some) | ratio/° | car list | 1 | car |
| Generic | Engine limiter, ballast (server) | list/kg | car/server | — | default/0 |
| Suspensions | Wheel/spring rate F, R (per corner some) | N/m (kN/m) | R20–80k, GT90–260k, OW60–200k | 1–5k/list | 35/40k · 140/150k · 120/95k |
| Suspensions | Ride height / Height F, R | mm (or offset −20..+30) | GT F50–70 R55–90; R90–160; OW F25–45 R40–70 | 1 | 110/120 · 56/64 · 32/50 |
| Suspensions | Anti-roll bar F, R | N/m | R0–30k, GT0–120k, OW≤85k F | 1k/list | 10/5k · 40/20k · 30/15k |
| Suspensions | Heave/third spring F/R (OW/P) | N/m | car list | list | — / — / mid |
| Suspension Adv. | Packer/bumpstop rate F, R (L/R some) | N/mm-ish | 0–2000 | list | —R / mid / mid |
| Suspension Adv. | Travel range F, R | mm | 0–40+ | 1 | —R / 15–25 / 10–20 |
| Pitstop Strategy | Fuel to add, tyres change+compound+pressures, repair body/suspension/engine (Quick Pit presets 1–3 in MFD) | L/enum/psi/bool | tank/compound list | 1L/0.1–1psi | 0/no-change |
| (readout) | Car Status: camber/caster/cold+hot pressure/Temp I-M-O/toe/grain-blister %/front+rear height+min | as §1 | live | — | — |

Live-adjustable on track (hotkeys, not setup-only): TC, ABS, turbo, KERS/ERS, engine brake, brake bias.

## 4. ACC exhaustive table (per tab, GT3 primary; GT4/TCX/Cup/ST narrower lists)

| Tab | Option | Unit | Range (T, per-car list) | Step | Default Safe / Aggressive (GT3) |
|---|---|---|---|---|---|
| Tyres | Compound | enum | Dry (DHF since 1.9) / Wet only | 1 | Dry / Dry |
| Tyres | Pressure FL/FR/RL/RR (cold set) | psi | **20.3–35.0 V** | 0.1 | ~24.5–25.5 → hot 26.0–27.0 dry, 30.0–31.0 wet |
| Tyres | Toe FL/FR | °/wheel | ~−0.20..+0.10 (car list) | 0.01–0.02/list | −0.04 / −0.08 |
| Tyres | Toe RL/RR | °/wheel | ~−0.10..+0.40 | 0.01–0.02/list | +0.15 / +0.10 |
| Tyres | Camber FL/FR | ° | ~−4.0..−2.5 | 0.1/list | −3.3 / −3.8 |
| Tyres | Camber RL/RR | ° | ~−3.2..−1.8 | 0.1/list | −2.4 / −2.9 |
| Tyres | Caster (front, list) | ° | car list e.g. 5.3–12.3, 8.5–13.8, 8.3–15.5 (T 5–16) | list ~0.2–0.5 | ~10.5 / ~12.0 |
| Tyres (readout) | LAST READINGS per corner: pressure, OMI temps, tyre wear, pad wear, disc wear; wear/grain/blister/flatspot on strategy page | psi/°C/% | live after run | — | `--` before run |
| Electronics | TC1 | level | 0=off–8/11/12 car (catalogue 1–8 E) | 1 | 5 / 3 |
| Electronics | TC2 (some cars only: Ferrari/Porsche etc.) | level | 0–~8, hidden if not fitted | 1 | 4 / 2 |
| Electronics | ABS | level | 0=off–11/12 car | 1 | 5 / 3 |
| Electronics | ECU / engine map | map # | 1=full power dry … higher=eco/wet, car list (~1–8+) | 1 | 1 / 1 (wet map in rain) |
| Electronics | Telemetry laps | laps | 0–~50 (set 10 typical) | 1/5 | 0–10 |
| Fuel & Strategy | Fuel | L (+ est. laps, fuel/lap readout) | 1–tank (GT3 ~110–120) | 1 | 62 example V / race+1 lap |
| Fuel & Strategy | Tyre set | set # | 1–weekend allocation (sprint 5, 3h 6, 6h 9, 24h ∞ V) | 1 | freshest auto |
| Fuel & Strategy | Brake pads front / rear | pad # | 1 sprint / 2 endurance (≤12h) / 3 wet / 4 demo | 1 | 1 quali, 2 race |
| Fuel & Strategy | PitStop Strategy 1…n: fuel to add, tyre set, compound, 4 pressures, change tyres/brakes, driver (MFD-selectable) | L/#/enum/psi/bool | as above per stop | 1L/0.1psi | preset dry/wet/fuel-only |
| Mechanical Grip | Anti-roll bar front / rear | clicks | GT3 0–6 V, GT4 0–3 | 1 | F4 R2 / F4–5 R3 |
| Mechanical Grip | Brake power (torque multiplier) | % | 80–100 | 1 | 100 / 100 |
| Mechanical Grip | Brake bias | % front | ~47–65 (catalogue 50–70 E; Porsche ~47.4 V, Aston 68 V outlier) | 0.2 V | 58 / 56.5 |
| Mechanical Grip | Steer ratio | ratio | list ~10–16 (E 10–18) | 1 | 13 / 12–13 |
| Mechanical Grip | Wheel rate FL/FR, RL/RR | N/m | GT3 F~110–195k, R~120–265k, discrete list (e.g. 127000, 182666) | list ~5–10k | F150k R160k / stiffer F |
| Mechanical Grip | Bumpstop rate F / R | N (labelled N/m some) | 250–2500 (T 300–1000) | 50–100 | 600/700 |
| Mechanical Grip | Bumpstop range F / R | mm (travel to stop; low=earlier) | 0–40 (T 10–30) | 1 | 20/25 |
| Mechanical Grip | Diff preload (only diff adj.; power/coast fixed homologation) | Nm | ~20–300, step 10 (T 50–200) | 10 | 100 / 110 |
| Dampers | Bump (slow) FL/FR/RL/RR | clicks | 0–20 (typ 5–11) | 1 | F7 R8 / F8 R9 |
| Dampers | Fast bump ×4 | clicks | 0–20 (typ 4–8) | 1 | 5–6 |
| Dampers | Rebound (slow) ×4 | clicks | 0–20 (typ 8–14) | 1 | F10 R11 |
| Dampers | Fast rebound ×4 | clicks | 0–20 (typ 6–14, Aston 20 V) | 1 | 8–10 |
| Aero | Ride height front / rear | mm | GT3 F~50–70, R~55–90 (Safe ex 62/80, Aggr 53/62, NSX Safe 58/62 V) | 1 | Safe higher+more rake |
| Aero | Splitter (front; not all cars) | clicks | 0–5 (often fixed 0) | 1 | 0 / 0–1 |
| Aero | Rear wing | clicks | 0–12+ car (Safe ex 8–11, Aggr 5 V; Monza 0–3) | 1 | 8 / 5 |
| Aero | Brake ducts front / rear | clicks | 0–6 | 1 | 4/3 Safe, 3/2 race (target F600–650°C R~450°C) |
| Aero | Fuel Load Test: temporary fuel | L / DISABLED | 0–tank, **free practice only V** | 1 | DISABLED |
| Aero (readout) | FRONT AERO VARIATION %, base ride heights | %/mm | live (ex +1.5, −5.9, +2.9, +3.6 V) | — | ~0 |

Not in ACC (do not clone there): gear ratios/final drive, diff power/coast, front wing, engine braking/brake magic, ERS/hybrid, tyre blankets, compound choice beyond Dry/Wet, ARB/damper physical units.

## 5. Default-per-class quick defaults (for WEB-AC presets)

| Class | Cold→hot psi | Camber F/R | Toe F/R | Wing F/R | TC/ABS | Bias % | Fuel L |
|---|---|---|---|---|---|---|---|
| Road | 30→32 | −1.5/−1.3 | −0.02/+0.10 | —/— | 4/4 | 62 | 20 |
| GT4 | 24.8→26.5 | −3.2/−2.4 | −0.06/+0.15 | 0/4 | 4/4 | 58 | 30 |
| GT3 Safe | 25.0→26.5 | −3.3/−2.4 | −0.04/+0.15 | 0/8 | 5/5 | 58 | 60 |
| GT3 Aggressive | 24.6→26.5 | −3.8/−2.9 | −0.08/+0.10 | 0/5 | 3/3 | 56.5 | 60 |
| Wet GT | 27→30.5 | −3.0/−2.2 | −0.02/+0.15 | 0/9 | 6/6 | 58 | 60 |
| Formula/OW | 21→23.5 | −3.8/−1.8 | −0.05/+0.15 | mid/mid ° | —/— | 56 | 30 |
| Drift | 28→32 R | −5.5/−1.0 | −0.15/−0.05 | —/low | 0/2 | 60 | 20 |

Sources: see `sources-setup-screens-deep.json`. Key: holymod AC+ACC guides, solox ACC guide+pitstop, Coach Dave ACC guide, Steam AC setup guides 2231125504/260129087, patagonia AC (25 settings)/ACC (39 settings) catalogues, Kunos forum pitstop/fuel-load-test, OverTake ACC blog, thetenths per-car ACC/AC examples (ranges/clicks), Wikipedia AC, prior `setup-tuning.md` + 6 screenshots above.

Replicate in WEB-AC:
- Shell = ACC-clean: dark `#0A0A0C` full-screen over dimmed 3D car, header `PITS / SETUP <name>` + session temp/grip box top-right, 6 tabs `TYRES ELECTRONICS FUEL & STRATEGY MECHANICAL GRIP DAMPERS AERO` (black bar, active red `#D90504` pill), white help card right (20% W, per-tab text, toggleable), footer `BACK` left / `LOAD / SAVE` right; AC1 mode adds left red icon sidebar + Car Status panel + 12-tab scroll bar.
- Controls: row = label left, `< [red range-fill bar] value unit >` stepper right (keyboard ←/→, hold to repeat, shift=×10); focused box white 2px border; unavailable/hidden rows omitted per car (not greyed) exactly as AC1/ACC; sliders only in EVO-style variant.
- Data model: per-car schema `{tab, option, unit, min, max, step|list, defaultSafe, defaultAggressive, classes[]}` driving UI generation — tables §3–4 are the seed; presets Safe/Aggressive/Wet/Default + named save/load to localStorage JSON mirroring ACC `.json` / AC1 `.ini` sections; import/export file.
- Every option in §4 for GT/GT4 cars, §3 extras (Gears, Alignment caster readout, Drivetrain power/coast, Suspension Adv., Generic) unlocked for road/OW/drift classes; LAST READINGS + Car Status + FRONT AERO VARIATION readouts live-update; Fuel Load Test (practice only) + PitStop Strategy presets 1–3 feeding pit MFD.
- Physics hooks per `setup-tuning.md` §4; validate ranges on load (clamp + revert-to-Safe on wrong-car file, ACC behaviour); show hot-pressure/temp prediction and green/blue/red window colouring on Tyres tab.
