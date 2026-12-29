# Assetto Corsa (classic, Steam 244210) — FFB + Damage + Fuel — WEB-AC recon R5-24

Reference only. Classic AC (v1.16, Dec 2017, last patch) unless marked ACC/CSP. AC FFB core = physics steering torque (front tyre aligning torque via geometry/FFMULT per car); Kerb/Road/Slip/ABS = additive effects on top. Effects sliders: 0% ≠ absent for physics-derived Road/Slip (baseline 100%, slider adds % — e.g. 23% = 123% total per community guide); Kerb is the fully canned/synthetic one [1][2][3].

## 1. FFB settings

Location: stock launcher Options>Controls>Advanced (left); Content Manager Settings>Assetto Corsa>Controls>Force Feedback (+ hidden: soft lock, low-speed FFB reduction, damper gain, gyro). Per-car gain live: numpad +/- or in-game FFB app — explains car-to-car strength variance [1].

| Setting | Range/unit | What it does | Consensus start |
|---|---|---|---|
| Gain | 0–100% (per-car multiplier on top) | Master torque scale; too high = clipping (signal pinned at motor max, detail lost, 4th grey pedal bar turns red) | Gear/belt 80–100%; DD ~50% @8Nm, 70–80% @5Nm, scale ∝ 1/peak Nm |
| Filter | 0–100% | Low-pass smoothing of spikes; adds latency, kills texture | 0% (≤10% only if oscillation) |
| Minimum Force | 0–~20% useful | Lifts tiny forces over motor deadzone/friction at centre | DD 0%; belt ~5%; gear 5–12% (G29 start 8%, up to 20% worn) |
| Kerb Effects | 0–100% | Canned vibration on kerb contact (even smooth kerbs) | 0% purist/DD; 10% belt; 20–30% gear |
| Road Effects | 0–100% | Physics surface-texture vibration amplification | 0% DD/belt; 15–23% gear; >10% often unnatural |
| Slip Effects | 0–100% | Vibration ∝ tyre slip/loss of grip | 0% most; 10–25% some maker sheets |
| ABS Effects | 0–100% | Pulse while ABS active (no-op on non-ABS cars) | 0% DD; 10% belt; 20–25% gear |
| Enhanced Understeer | on/off | Exaggerates torque drop past front grip limit → wheel lightens early/more than car | Off (Logitech sheets: on) |
| Half FFB Update Rate | on/off | Halves force update frequency (perf/compat) | Off |
| Invert | on/off | Sign flip for odd hardware | Off |
| Steering Gamma/Filter/Speed Sens. | 1.00/0.00/0.00 neutral | Non-linearity/smoothing/speed-dependent lock (wheel mode) | Neutral |
| Gyro `ENABLE_GYRO=1` | `system/cfg/assetto_corsa.ini` | Gyroscopic stabilising torque of spinning front wheels; stops DD straight-line oscillation; CSP: "more physically accurate gyro" tweak | On for DD (Fanatec), off default |
| Rotation | driver max 900/1080° | AC sets per-car lock/soft-lock; don't limit in driver | Max |

Sources: [1][2][3][4]

### Presets by hardware (Kerb/Road/Slip/ABS)

| Source/hardware | Gain | Filter/Min | K/R/S/ABS | Notes |
|---|---|---|---|---|
| Fanatec Podium DD1/DD2, CSL DD | 50% | 0/0 | 0/0/0/0 | Official 2019 sheet; SEN 1080, FF 50 Podium/100 CSL DD, FFS Peak, gyro=1 [1] |
| Fanatec ClubSport V2/V2.5 | 65% | 0/0 | 0/0/0/0 | SEN 900 |
| Fanatec CSL Elite/+ /V1.1 | 75% | 0/0 | 0/0/0/0 | SEN 1080 |
| Logitech G29/G920/G923 gear (~2–2.5Nm) | 100% (alt 50–70% anti-clip) | 0 / 8% (0% in Koponen sheet) | 20/15/0/20 (Koponen: 30/23/0/25) | 900° G HUB [2][5] |
| Thrustmaster T300/TX belt | 100% (alt 60–80%) | 0/5% | 10/0/0/10 | Panel: 1080/900°, overall 75% [6] |
| Thrustmaster T248 / TMX/T150 | 100% | 0 / 2% / 0–5% | 15/8/0/10 ; 10/0/0/10 | Panel overall 65% / 100% [6] |
| Asetek Invicta 27Nm → Initium | 34% → 60–70% | — | 8/0/18/8 | Maker sheet [1] |
| Moza (by car type) | 60–90% | — | 15/15/10/0 | Maker sheet [1] |
| Logitech RS50 8Nm / PRO 11Nm | 100% | — | 40/50/14/21 ; 23/23/25/23 | Enhanced Understeer on [1] |
| DD generic formula | target Nm / peak Nm (road cars ~6–7Nm cornering; 6.5/50Nm=13%) | 0/0 | 0/0/0/0 | CSP real-force output + peak torque [3] |

Tuning loop: set gain so clipping <~5% of lap (brief crest/dip clipping OK); lower in 5% steps if bar holds red in corners; prefer global 100% + per-car numpad trim, or lower global (gear 50–70, belt 60–80) [3][7]. Optional LUT post-processing (WheelCheck) for gear wheels — contested, FFBClip app criticised as flawed [3].

Feel signatures to copy: torque builds with front lateral load, lightens on understeer/front slip (primary cue — why Slip effect redundant), kicks/self-centres on oversteer catch, kerb thump, ABS buzz, centre slack on weak motors.

## 2. Damage model

Assists/session: Damage slider 0–100% scales all damage (0 = none, incl. visuals); separate tyre wear / fuel consumption multipliers in session/CM. Implemented RC1.0 (2014): visual + aero + engine + suspension + tyre damage + H-shifter drivetrain damage, all cars [8][9]. Deliberately tame/playable vs real; grass/bump abuse also damages [9].

### Areas / state variables (exposed to CSP/instruments)

| Channel | State | Trigger | Behaviour |
|---|---|---|---|
| Body, 4 sides (F/R/L/R) | `BODY_DAMAGE[4]` = max collision speed km/h per side | Impact Δv per side | Drives visual deform/scratches + aero sensitivity lookup |
| Aero elements (wings/splitter/diffuser, per-corner e.g. front-left) | damage 0–1 per element; sensitivity table by impact direction (1=front,2=rear,3=left,4=right) for drag & downforce separately | Front hit → splitter/front DF loss + drag↑; rear hit → rear wing DF loss | Understeer (front loss) / oversteer+instability (rear loss), top speed ↓ from drag; ACC notes same split [10][11] |
| Suspension, 4 corners | `SUSP_DAMAGE[4]` 0–1 | Wheel-first impacts, kerb/grass strikes, landing loads | Bent geometry: camber/toe offset → pull to one side, steering offset, reduced grip, vibration; severe = undriveable |
| Engine | `ENGINE_LIFE` 1000→0 (`DAMAGE_ENGINE` 0–1 CSP) | Over-rev past `RPM_THRESHOLD` (dmg/s ∝ (rpm−thr)·`RPM_DAMAGE_K`), over-boost past `TURBO_BOOST_THRESHOLD` (dmg/s ∝ (boost−thr)·`TURBO_DAMAGE_K`, e.g. thr 2.0, K=5); historic cars (Lotus 49/98T, Ferrari 312T) limiter <100% headroom | Power loss, smoke, eventual failure/DNF at 0; downshift over-rev is main killer [8][12][13] |
| Gearbox/clutch (H-shifter) | `GEARBOX_DAMAGE` 0–1 | Shifts outside RPM window / grinding time; CSP clutch torque thresholds | Missed gears, worsening shift, eventual gearbox failure |
| Tyres | wear %, graining/blistering, flatspot, pressure/temp | Lockups, sliding, overheating | Grip loss, vibration (flatspot), puncture risk at extreme wear |
| Brakes | temp/wear (mild in classic AC) | Sustained heat | Fade |

Repair: pit stop repair (time ∝ damage) or session reset; no mid-lap self-heal. Damage indicator app/HUD: car silhouette, zones colour yellow→red (suspension/engine/gearbox/body), plus tyre app. [general AC UI]

### Visuals (Kunos-style)

Texture/vertex, not soft-body: scratches/dents decal on hit panels, cracked windscreen & lamp lenses, headlight function loss, hood/bonnet loosens & wobbles/flaps after hard front hit (CSP deforming bonnet: full at `MAX_DAMAGE=40` km/h impact, centre lift 0.04m, end 0.02m, +0.06m longitudinal [14]), bumpers/tailgate loose, dirt/dust build-up off-road (cleaned in pits, ACC dynamic windshield dirt [11]). No parts detach, no fire, wheels don't detach; deformation capped/subtle even at 100% [15].

## 3. Fuel consumption

### Model (classic AC, per car `data/car.ini`)

```ini
[FUEL]
CONSUMPTION=0.00145   ; litres/sec = (rpm * gas * CONSUMPTION)/1000
FUEL=12               ; default start L
MAX_FUEL=50           ; tank L
[FUELTANK] ...        ; position (weight distribution)
[PIT_STOP] FUEL_LITER_TIME_SEC=0.1  ; refuel rate 10 L/s
```
Examples seen: 0.00145 (50L tank), 0.00167 (70L, NASCAR-type; 0.0167 typo = 10× → AI pits after few laps), 0.0044 (120L GT) [16][17][18]. So burn ∝ rpm×throttle only — no load/gear/boost term; lift-and-coast & short-shift save, tow/drag don't directly. AI uses separate `fuel_cons.ini [FUEL_EVAL] KM_PER_LITER=` (e.g. 0.604527; fallback ~3.0 km/L if absent) to size stint fuel [18]. CSP extended physics replaces with thermal-efficiency (`THERMAL_EFFICIENCY≈0.35`, fuel LHV 43 MJ/kg) or max fuel-flow (kg/h) model, ignoring `CONSUMPTION` [19]. Fuel mass simulated: ~0.72–0.75 kg/L; 100L ≈ 72–75kg ≈ 0.3–0.5 s/lap GT3; 10kg ≈ 0.03–0.05 s/lap (some guides 0.15–0.25s/10L — treat as upper bound) [20][21]. `FUEL_LIGHT_MIN_LITERS` per car (e.g. 7). Out of fuel: engine cuts, coast to stop (no reserve limp mode).

### Burn-rate examples (L/lap)

| Car/track | L/lap | Note |
|---|---|---|
| Porsche 911 GT3 Cup (AC, Kunos vs Antonelli telemetry) Imola 4.91km | 2.42 | Real ~47–50 L/100km; AC ~54 L/100km [22] |
| Same, Mugello 5.25km | 2.47 | |
| Same, Monza 5.79km | 2.90 | |
| GT3 generic (AC/ACC) typical 4–6km lap | 2.5–3.5 (range 2.5–4.0) | Spa/Monza/Paul Ricard high; Zandvoort/Misano low [20][21][23] |
| GT4 | 2.0–3.0 | Tank 80–120L; GT3 tank 100–120L [23] |
| Indy 95 mod, Road America, turbo 100% | ~11 | High-power historic outlier [16] |
| Rule of thumb | ~0.45–0.55 L/km GT3; ~0.5 L/lap per km | Scale by lap length first |

Strategy maths: `fuel = laps × L/lap + 1–2 lap margin` (formation lap not in ACC auto-fill — classic trap); timed race `laps=ceil(seconds/lap_time)`; e.g. 45min @1:44, 2.90 L/lap → 26 laps = 75.4L, +2 margin = 82L load. Measure over ≥3 clean laps (rolling average MFD/app), single lap varies with tow/throttle [20][21]. Pit refuel at 0.1 s/L = 30L in 3s (fast vs real).

## Replicate in WEB-AC:

Gamepad rumble (Gamepad API `vibrationActuator.playEffect('dual-rumble')`, strong=low-freq/weak=high-freq, update 20–30Hz, decay envelope):
- Base load: weak = clamp(|steering torque proxy| = |front slip angle × front load| normalised, 0, 0.35) continuous in corners; drop weak by 50% within 100ms on front-slip>peak (understeer lightening cue).
- Kerb: weak pulse 0.5–0.8, 30–60ms bursts at 12–18Hz while wheel on kerb, ∝ speed (cap >150km/h).
- Road texture: weak noise 0.05–0.15 ∝ speed×roughness (grass/gravel 0.4–0.7 strong+weak, 8–12Hz random).
- Slip/oversteer: strong 0.3–0.6 ∝ rear slip excess; ABS: weak square-wave 0.4 @10Hz while ABS active; wheelspin: weak 0.25 @15Hz.
- Collision: strong=clamp(Δv_kmh/60,0.2,1.0), duration 120+4×Δv ms (cap 500ms), weak=0.6×strong; scrape: weak 0.3 continuous while contact.
- Settings mirror AC: Rumble Gain 0–100% (default 80), Kerb/Road/Slip/ABS effect sliders 0–100% (defaults 40/20/30/40 for pad — higher than wheel since no torque channel), Enhanced Understeer toggle (default ON for pad), Min Force→deadzone lift 0.08.
- Wheel (if WebHID/FFB later): Gain default 70%, Filter 0, Min 5%, effects 10/0/0/10, gyro-equivalent damping ∝ speed.

Damage simplified (state 0–1 per zone, global Damage% slider 0/50/100 default 100):
- Zones: bodyF/R/L/R, aeroF, aeroR, susp[4], engineLife=1000, gearbox 0–1.
- Impact: Δv = closing speed normal component km/h; if Δv<8 no damage; zone += ((Δv−8)/70)^1.5 × Damage% (40km/h→~0.31, 80km/h→~1.0 cap). Wheel-first: that corner susp += 1.5× body increment.
- Aero: frontDF ×= (1−0.45·aeroF), rearDF ×= (1−0.5·aeroR), drag ×= (1+0.25·max(bodyF,bodyR)+0.15·aeroF). HUD silhouette yellow >0.25, red >0.6.
- Suspension: toe/camber offset = 1.5°×susp[corner], steering pull torque ∝ (suspFL+suspFR asymmetry), grip ×=(1−0.2·susp) per corner; susp>0.85 = severe vibration + pull.
- Engine: if rpm>redline: life −= (rpm−redline)/1000 × 8/s ×Damage% (money-shift 2000 over ≈16/s → ~60s cumulative to death; single 1s spike survivable); boost over thr similar; power ×=(0.55+0.45·life/1000) below 400 life, smoke <300, dead at 0.
- Gearbox: bad H-shift (rpm mismatch >1500) += 0.04; >0.7 random missed shift 20%, 1.0 = stuck neutral.
- Visuals: scratch/dent decal alpha = body zone, cracked glass >0.5 front, hood flap angle = 6°×bodyF with speed wobble, dirt alpha += offroad time, headlight out if bodyF>0.7 (one side). No detachment.
- Repair in pits: 0.15 s per 0.01 total damage (full repair ~15–30s), or reset.

Fuel simplified:
- Per car: `tankL` (GT3 110, GT4 100, road 50–70), `consumptionK` calibrated so L/lap matches table: burn L/s = rpm×throttle×K/1000 with K=0.0016 GT3 (7000rpm, avg gas 0.65 → 0.0073 L/s → 2.9L per 110s lap ✓), road K=0.0011, historic turbo K=0.0035. Session Fuel% multiplier 0/50/100/200.
- Mass: 0.74 kg/L added at tank position; lap-time effect emerges from physics (target ~0.04s/10kg GT3).
- HUD: litres, L/lap rolling avg (last 3 laps), laps remaining = fuel/LperLap, low-fuel light at max(5L, 2 laps). Setup slider in litres + laps estimate; strategy hint = laps×L/lap+1 lap.
- Refuel 10 L/s in pit (0.1 s/L), engine cut at 0L with sputter below 0.5L.

### Sources
[1] https://simrev.com/news/assetto-corsa-force-feedback-settings-guide-2026
[2] https://solox.gg/assetto-corsa-wheel-ffb-settings/
[3] https://github.com/archibaldmilton/Girellu/wiki/AC-Startup-Guide
[4] https://dontlag.com/articles/assetto-corsa-wheel-force-feedback-settings
[5] https://simsightline.com/logitech-g29-settings/
[6] https://solox.gg/assetto-corsa-thrustmaster-settings/
[7] https://www.content-manager.org/assetto-corsa-ffb-settings
[8] https://www.bsimracing.com/assetto-corsa-release-candidate-1-0-available/
[9] https://isrtv.com/release-candidate-now-available/
[10] https://wiki.acmods.cn/en/evo/car/physics/
[11] https://www.gtplanet.net/forum/threads/assetto-corsa-competizione-early-access-release-7-is-out.386589/#post-12698846
[12] https://wiki.acmods.cn/en/car/instruments/inputs.html
[13] https://phpbb3.automationgame.com/viewtopic.php?f=13&t=7130&view=previous&sid=d2927ab2b5a28ee9b8726cbd4d4c5f27
[14] https://github.com/ac-custom-shaders-patch/acc-extension-config/wiki/Cars-%E2%80%93-Deforming-bonnets
[15] https://streetcorsamods.com/assetto-corsa/auburn-851-sc-speedster-1935/
[16] https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-4252
[17] https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-3331
[18] https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-1234
[19] https://wiki.acmods.cn/en/car/physics/powertrain.html
[20] https://www.apexsimapps.com/assetto-corsa-fuel-calculator.html
[21] https://simracing.gp/fuel/
[22] https://www.overtake.gg/threads/kunos-explain-porsche-911-gt3-cup-real-life-correlation.131344/
[23] https://simracingcockpit.gg/fuel-and-tyre-stint-calculator/
