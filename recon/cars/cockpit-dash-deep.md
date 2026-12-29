# Cockpit / Dash Layouts per Class — Deep Exact Clone Spec (WAVE2 R3)

Reference only, inside `recon/` only. Genericise labels/branding; functional words
(PIT, TC, ABS, RADIO, FLASH, DRS) are not branding. Builds on
`interiors-cockpits-liveries.md` (R3-15) — this file adds exact dash fields,
wheel button/LED maps, mirror positions, FOV defaults, %screen geometry, hex.

## 0. Coordinate system, evidence level, fails

- **%screen**: `x,y,w,h` in percent of a 16:9 frame, origin top-left, cockpit
  camera, driver centred unless stated. Boxes below are **WEB-AC target
  geometry** synthesised from the cited layouts at the AC default FOV — they
  are the numbers to build to, not pixel measurements off a game capture.
- **FAIL / not obtained**: no live AC/ACC cockpit capture was taken in this
  pass (light-only, no headless). Per-car dash pages vary by car/team even
  within a class (GT3 dash pages are team-adjustable [3]); exact field *sets*
  below are the documented common set, exact field *positions* are the
  canonical grid to clone. AC default FOV 56° is corroborated by multiple
  secondary/community sources [9][10][11], not a Kunos primary doc.
- Images `cockpit-deep-{gt3,formula,classic,road,drift,prototype}.jpg` are
  **schematic layout diagrams** drawn for this spec (1280×720, JPEG q80),
  showing the %screen boxes — not screenshots, no logos.

## 1. FOV defaults (same for every class — FOV is global, seat is per-car)

| Item | Exact value |
|---|---|
| AC / ACC / AC EVO FOV axis | **vertical** degrees [8][12] |
| AC default (ship) FOV | **56° vertical** [9][10][11] (= 86.9° horizontal at 16:9: `2·atan(tan(28°)·16/9)`) |
| AC slider range | 10–120° vertical; ACC 10–90° [12] |
| Geometrically correct, 27" 16:9 @ 60 cm | 31° v / 53° h [8][12] |
| Geometrically correct, 27" 16:9 @ 70 cm | 27.0° v / 46.2° h [8] |
| Most single-screen correct values | 25–35° vertical [12] |
| Formula | `vFOV = 2·atan(screenHeight/2 / eyeDistance)` [8][12] |
| Virtual mirror | F11 toggles it; rear view strip at top of screen [13][14] |
| Camera keys (AC PC) | F1 cycle driver views, F6 onboard cams, Ctrl+keypad +/− FOV [14] |

Clone rule: ship **56° vertical default** (matches AC out-of-box framing:
whole dash + both mirrors usually visible), expose slider 30–70°v, and move
the *seat* per class (below), never FOV per class. At correct-FOV (~31°v)
the dash/wheel boxes scale up ~1.7× linearly and side mirrors leave frame —
that is why the virtual mirror exists [13].

Per-class seat/camera target (relative to car centreline, eye height above
seat base; synthesis targets):

| Class | Seat x offset | Eye height | Pitch | Steering visual lock |
|---|---|---|---|---|
| GT3 | −0.35 m (LHD) | 1.05 m | −4° | ±270° (540° total) |
| Formula | 0 | 0.85 m, reclined ~30° | −2° | ±135° (270°) |
| Classic | 0 (formula) / −0.35 (GT) | 0.95 m | −3° | ±270° |
| Road | −0.38 m | 1.10 m | −5° | ±450° (900°) |
| Drift | −0.38 m | 1.05 m | −5° | ±450°, fast countersteer |
| Prototype | −0.15…0 m | 0.90 m | −3° | ±240° |

## 2. Display colour palette (hex, all digital dashes)

| Role | Hex | Use |
|---|---|---|
| Dash background | `#050607` | TFT/OLED field |
| Primary numerals | `#F2F5F7` | gear, speed |
| Secondary labels | `#8A949C` | field captions, units |
| Accent / RPM bar | `#35D6FF` | bar, page title, selected |
| Good / delta negative | `#22E06C` | faster, OK temps, LED stage 1 |
| Caution / delta ~0 / pit | `#FFB000` | pit limiter, LED stage 2, low fuel |
| Danger / delta positive | `#FF2A2A` | slower, redline, warnings, FIRE |
| LED final stage | `#2A7FFF` | formula/prototype shift point |
| Flag yellow / blue | `#FFD400` / `#2A7FFF` | dash border flash |
| Analogue dial face | `#101214`, ticks `#E8E4D8`, needle `#FF6A00` (road) / `#F2F5F7` (classic), redline arc `#C8102E` | classic/road/drift |
| Mirror glass | `#9FB6C4` gradient → `#3A4A55` | fake reflection tint |
| Button coding | red `#D7263D`=START/PIT/FIRE, green `#1FA84F`=NEUTRAL, yellow `#FFC400`=PIT/FCY, blue `#2470D8`=RADIO/FLASH, white `#EDEDED`=PAGE/DRINK | wheel face |

LED shift logic (clone exactly): LEDs light left→right across top of wheel/
dash; stage boundaries at 82% / 92% / 98% of shift RPM; final stage flashes
(all LEDs, 8 Hz) at limiter. Formula sequence is green→red→blue [5];
prototype Dallara P217: upshift when 2nd–3rd **blue** lights at 8200 rpm [7].

## 3. GT3

Geometry (%screen): dash TFT `38,52,24,17`; wheel `30,58,40,38`;
L mirror `2,34,11,9`, R mirror `87,34,11,9`, interior/virtual mirror
`41,4,18,7`; rear-cam monitor (if fitted) `44,40,12,8` centre above dash;
A-pillars at x≈8% and x≈92%, dash top edge y≈50%, windscreen aperture
y 6–50%. Driver offset left: wheel centre x≈42% in LHD cars (mirror the
whole table for RHD).

Dash fields — canonical page 1 grid (3 pages typical; PAGE ± cycles them,
pages show gear/speed/tyre pressure+temp [3]):

```
[RPM bar full width + 12 LEDs above]            #35D6FF→#FF2A2A
LAP 12      DELTA -0.342    GEAR 4    SPEED 187 km/h
FUEL 42.5L  LAPS 9.2        TC 4  ABS 3  MAP 1
OIL 112°C   WATER 91°C      BB 54.5%  TYRE 26.8psi/98°C (x4 page 2)
```
Field set: gear (largest, centre), speed, RPM bar, lap count, delta,
fuel litres + laps remaining, TC level, ABS level, engine map, brake bias,
oil/water temp, tyre pressures/temps (page 2), pit-limiter state, flag
border. ACC telemetry channel set confirms: TC, ABS, engine map, brake
bias, fuel/lap, delta [1][2].

Wheel (rectangular carbon yoke, grips 9/3, paddles behind):
- Top row buttons: RADIO (blue), DRINK, FLASH, PAGE− / PAGE+ (DDU page) [3][4]
- Left cluster: NEUTRAL (green), CHRONO/mark, WIPER; Right: START/STOP
  (red), PIT LIMITER (red/yellow, 60 km/h in SRO GT3 [3]), FCY/yellow-flag
- Rotaries (12-position): TC (split TC LAT / TC LONG on some), ABS, brake
  bias, engine map; extra dials: AC, display brightness [4]
- Labels also seen: HB, OK, CRK, PIT, WIP, FCY, RVS (reverse), F−/F+ [4]
- LEDs: 10–12 across top edge of dash/wheel, green→yellow→red→flash
- Paddles: L downshift, R upshift; clutch paddle(s) below on some

Mirrors: small stalk door mirrors at A-pillar base height (y≈34–43%),
coloured cap = class ID; wide interior mirror or camera screen centre-top.

## 4. Formula (modern open-wheel)

Geometry: **no dash panel** — wheel LCD `43,60,14,13` inside wheel
`28,55,44,40`; mirrors `4,42,8,7` and `88,42,8,7` (small, on cockpit-edge
stalks, often half out of frame at correct FOV); halo centre strut x=50%,
y 8–45%; nose occupies x 42–58%, y 45–62%; front tyres x 6–20% / 80–94%,
y 48–66%; cockpit sides/headrest y 55–100% at x<18% / x>82%.

Wheel LCD fields (central rectangle; ~4.3" on sim replicas [6]):
```
GEAR 7        SPEED 298
DELTA -0.128  ERS 64%  [bar]
BBAL 56.0  DIFF 4  STRAT 6
TYRE T/P x4   FUEL +0.4  LAP 1:23.456
```
Documented set: gear, speed, lap/delta, ERS/battery %, fuel, tyre temps/
pressures, brake temps, brake balance, deployment mode, warnings/flags,
pit messages [5][6]. Rotary change → new value shown full-screen briefly [5].

Wheel controls (~2 dozen buttons/dials/paddles [5]):
- Top: **15 shift LEDs, 5 green + 5 red + 5 blue**, left→right [5]
- Thumb buttons: DRS/overtake (2026: active aero + override [5]), RADIO,
  DRINK, PIT limiter, PIT confirm, NEUTRAL, charge/overtake
- Rotaries (corners/bottom): STRAT (engine/hybrid mode), HPP (power unit),
  DIFF, BBAL; thumb wheels for brake bias/diff fine adjust
- Rear paddles: upper pair shift (L down / R up, 8 gears), lower pair clutch
- Marshalling lights (red/blue/yellow) in sightline above wheel [5]

Mirrors: tiny stalk mirrors only; virtual mirror essential on single screen.

## 5. Classic (1960s–70s formula / GT)

Geometry: dial panel `36,50,28,16` behind thin round wheel `27,48,46,46`;
mirrors `6,38,7,7` / `87,38,7,7` (bullet mirrors on bodywork/stalks);
exposed gear lever right of seat x≈68%, y 62–88%; small aeroscreen top
edge y≈38%; riveted aluminium tub sides x<22% / x>78%.

Dash fields — analogue only, **no speedometer** on period race cars [15]:
```
[oil P]   [ TACHOMETER large centre ]   [water T]
[oil T]   [fuel P]   (red warning lamp: rev/oil)
switches: master cut-off, fuel-pump cut-off, pump switches, starter button
```
Lotus 49 labelled layout: safety fuel-pump cut-off, master switch,
tachometer, oil pressure, water temperature, rev-limit/oil warning light,
pump switches, oil temperature, fuel pressure, manual gear change, starter
button [15]. Three-dial minimal variant: water T / tach / oil P [15].

Wheel: thin wood/leather rim, 3 metal spokes, **zero buttons, zero LEDs**
(single red warning lamp on dash); centre badge only. H-pattern lever,
wood knob. Colours: black crackle dash `#14161A`, cream ticks `#E8E4D8`.

## 6. Road (street / supercar)

Geometry: cluster `35,54,30,16` behind round wheel `29,52,42,44`;
L mirror `1,36,12,10`, R `87,36,12,10`, interior `42,5,16,8`;
infotainment `56,48,16,14` centre dash; vents either side; A-pillars
x≈10%/90%, dash top y≈46%, headliner y<8%.

Cluster fields (twin-dial canonical; digital variant = same fields drawn):
```
(SPEEDO left)   [LCD centre]   (TACHO right, redline arc)
small: coolant T (left low)    fuel (right low)
LCD: odo, trip, clock, gear (auto), outside T, avg consumption/speed
warning row: indicators L/R, high beam, battery, oil P, coolant,
             fuel reserve, ABS, seatbelt  (24 lamps on one OEM example)
```
Pointer instruments = road speed, engine speed, coolant temp, tank
contents; LCD areas = odometer/trip/clock/consumption/gear [16]; conventional
layout speedo-left/tacho-right with 7" TFT centre, or 12.3" virtual cluster
[17]. No lap/delta/TC-map fields — that absence defines the class.

Wheel: round thick rim, airbag hub, media/cruise/mode buttons on spokes,
column stalks (indicator L, wiper R), paddles on autos, **no shift LEDs**
(sport models excepted — treat as variant flag). 3-point belts, full trim.

## 7. Drift

Geometry: cluster `34,52,26,16` (road-derived, often replaced), wheel
`28,52,40,42` (smaller diameter, deep dish, quick-release, yellow top
marker stripe at 12 o'clock), mirrors as road `1,35,12,10` / `87,35,12,10`
/ interior `42,5,16,8`; **hydraulic handbrake** tall vertical lever
x≈60–64%, y 55–90% beside sequential/H shifter x≈66%; gauge pod on dash
top / A-pillar x 18–32%, y 40–52%.

Dash/gauge fields:
```
TACHO (dominant)  SPEEDO (secondary/deleted on pro cars)
pod x3: WATER-T  OIL-T  OIL-P     (+ BOOST, AFR when turbo)
digital coolant readout, boost controller, shift light
toggle row: fan, fuel pump, power, push-start; kill switch
```
Documented builds: custom gauge suite replacing cluster (tach, AFR, fuel,
boost controller, digital coolant), tall shift knob, drift handbrake handle,
toggles left of wheel + push-start right [18]; centre panel 3 round gauges
(water T, oil T, oil P) + toggles + sequential + hydro handbrake, boost/AFR
added later [19]; common vitals oil P/T, water T, boost, EGT on dash or
A-pillar [20]. Wheel buttons: minimal (horn/radio/none); LED = single
shift light or top-marker only. Cage painted accent colour, deep bucket,
6-point harness.

## 8. Prototype (LMP2 / Hypercar)

Geometry: wheel LCD `41,58,18,15` in rectangular wheel `29,56,42,39`;
rear-camera screen `42,6,16,9` top-centre (replaces interior mirror);
fender mirrors `3,36,10,8` / `87,36,10,8`; canopy pillars x≈14%/86%
(thick, y 5–55%); secondary button panel right of wheel x 70–82%, y 55–80%;
seat slightly left of centreline, very low, vertical wiper parked centre
x=50% [21].

Dash pages (Dallara P217 documented exactly [7]):
```
PAGE1 L: Speed, Live fuel, Brake balance %F, Oil T, Water T
      R: Lap fuel (laps left), Delta, Lap time, Last
      bottom: SLIP | EPS | TPS | ENG | GAIN
PAGE2 L: Brake pressure, Balance, Brake rotor temp
      R: Tyre pressures, Tyre surface temps   bottom: same 5
PAGE3 L: Battery V, Oil press, Oil temp
      R: Lap time, Water press, Water temp    bottom: same 5
```
Gear centre-large + coolant/oil/gear on LCD, shift lights above screen
[21]; hybrid cars add ERS/SoC + deployment map fields (GT3/formula hybrid
grammar).

Wheel buttons (LMP2 tour [22]): RADIO, FLASH, DRINK, PAGE, ACK, START,
FCY, engine KILL, WIPER, PIT limiter; thumb wheels TC slip + TC gain;
rotaries throttle shape (TPS) + mode; centre dash panel: AC, main power,
ignition, radio plug [22]. LEDs across top, final stage **blue = shift**
[7]. Paddles: pneumatic sequential shift [21].

## 9. Mirror summary (all classes, %screen at 56°v default)

| Class | L | R | Centre | Type |
|---|---|---|---|---|
| GT3 | 2,34,11,9 | 87,34,11,9 | 41,4,18,7 | stalk door + interior/camera |
| Formula | 4,42,8,7 | 88,42,8,7 | virtual only | cockpit-edge stalks |
| Classic | 6,38,7,7 | 87,38,7,7 | — | bullet/bodywork |
| Road | 1,36,12,10 | 87,36,12,10 | 42,5,16,8 | door + interior |
| Drift | 1,35,12,10 | 87,35,12,10 | 42,5,16,8 | door + interior (often wide clip-on) |
| Prototype | 3,36,10,8 | 87,36,10,8 | 42,6,16,9 | fender + rear-cam screen |
| Virtual (AC F11) | — | — | ~35,1,30,8 strip | HUD overlay, all classes [13] |

Mirror adjustment model (AC EVO): per-mirror enable, FOV, yaw, pitch for
CENTER/LEFT/RIGHT [23] — clone those four controls.

## 10. Verification

`ls -lh` run after writing; output cited in the delivery report. Images:
6 files `cockpit-deep-*.jpg`, each 1280×720, JPEG q80, <300 KB (≤12 cap).

## Sources
[1] https://racepulse.racing/acc-overlay/
[2] https://www.aimtechnologies.com/aim-support/docs/AssettoCorsaCompetizione_100_eng.pdf
[3] https://www.instagram.com/reel/DXPTjUJD3-O/
[4] https://www.instagram.com/reel/DZaUyNGCAQV/
[5] https://happyhourracing.com/blogs/news/what-every-button-on-an-f1-steering-wheel-actually-does
[6] https://manuals.plus/m/7fe67fed5fd09fd0f39d208bed2d9bfb02a19fb992ea8dfe7d4ac031c89aa873_optim.pdf
[7] https://s100.iracing.com/wp-content/uploads/2023/10/UM-Dallara-P217-LMP2-Manual.pdf
[8] https://fov-calculator.bloggingroyale.com/assetto-corsa/
[9] https://steamcommunity.com/app/244210/discussions/0/626329820935801555/
[10] https://steamcommunity.com/app/244210/discussions/0/618456760272861271/
[11] https://west-games.com/horizontal-fov-calculator/
[12] https://www.racedata.ai/blogposts/assetto-corsa-camera-settings-vision-guide
[13] https://solox.gg/assetto-corsa-keyboard-controls/
[14] https://carcody.com/mastering-the-camera-how-to-change-camera-view-in-assetto-corsa/
[15] https://www.facebook.com/groups/446105439610917/permalink/1869650990589681/
[16] https://wds.psjr.org/en/e83/zinfo/RAW0302FB-621100001.htm
[17] https://mcx30.com/car/landrover/petrol2020-2026/split_pdfs/395_Instrument Cluster Description and Operation.pdf
[18] https://www.japaneseclassics.com/vehicle/1991-nissan-r32-drift-car/
[19] https://www.facebook.com/groups/e36drift/permalink/2408576849481131/
[20] https://payments.oliverbonacini.com/blog/pro-drift-car-interior-essentials-1767647644
[21] https://fastmachines.net/oreca-07-lmp2/
[22] https://www.instagram.com/reel/DXBbknZDNzH/
[23] https://steamcommunity.com/app/3058630/discussions/0/601914904286345963

## Replicate in WEB-AC:
1. **One `CockpitSpec` per class** with the exact %screen boxes in §3–§9
   (dash, wheel, L/R/centre mirrors, pillars, halo/canopy, handbrake);
   render cockpit as 2D-canvas overlay + low-poly 3D shell, or pure 3D with
   camera framing solved to hit the same boxes at 56°v.
2. **FOV**: global vertical FOV, default **56°**, slider 30–70° (AC range
   10–120° available in settings), per-class seat offset/eye height/pitch
   from §1; F11-style virtual mirror strip `35,1,30,8` toggleable.
3. **Dash renderer**: one canvas texture per class using §2 hex palette and
   the exact field grids §3–§8 (GT3 3 pages PAGE±, prototype 3 pages with
   SLIP/EPS/TPS/ENG/GAIN bottom row, formula ERS/BBAL/DIFF/STRAT, classic
   analogue-only no speedo, road twin-dial+LCD+warning row, drift pod
   gauges). Gear centre-largest everywhere digital; delta green `#22E06C`
   negative / red `#FF2A2A` positive; flag = full dash border flash.
4. **Wheels**: button maps §3/§4/§8 with colour coding §2 (red START/PIT,
   green NEUTRAL, blue RADIO/FLASH, yellow FCY/PIT); rotaries TC/ABS/BB/MAP
   (GT3), STRAT/HPP/DIFF/BBAL (formula), TPS/mode + TC thumb wheels
   (prototype); classic/road/drift wheels buttonless/minimal. Pressing
   PIT/FCY/NEUTRAL must change dash state (limiter amber, FCY yellow border).
5. **LEDs**: GT3 12 G→Y→R, formula 15 = 5G+5R+5B, prototype ..→blue shift,
   classic single red lamp, road none, drift single shift light; thresholds
   82/92/98% of shift RPM, 8 Hz flash at limiter.
6. **Mirrors**: positions/sizes §9, fake gradient glass `#9FB6C4→#3A4A55`
   (planar RT only for centre if perf allows), per-mirror enable/FOV/yaw/
   pitch settings; prototype centre = rear-cam screen, formula centre =
   virtual mirror only.
7. **Class silhouettes**: GT3 cage+A-pillars+console, formula halo+nose+
   front tyres, classic aeroscreen+lever+riveted tub, road trim+infotainment
   +stalks, drift hydro handbrake+sequential+pod gauges+top-marker wheel,
   prototype canopy pillars+right switch panel+parked centre wiper.
