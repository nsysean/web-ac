# Cockpit / Dash Gap Audit — recon spec vs `cockpit.js` + `carMesh.js` (WAVE3 R3)

Scope: `recon/cars/cockpit-dash-deep.md` (cited as §) vs
`src/world/cockpit.js` (1137 lines, `CP:`) and `src/world/carMesh.js`
(846 lines, `CM:`) only. No other files inspected; camera/FOV code, if it
exists elsewhere, is **not** in either file and is marked unverified below.
Light audit only: nothing built or run; runtime claims are static-analysis
certainties (undefined identifiers, unreachable branches), labelled as such.

## Verdict

The per-class cockpit in `cockpit.js` is currently **dead code**: it throws
for every class, `carMesh.js` catches the throw, and every car gets the same
generic fallback cockpit (dash slab + plain wheel + blank-ish display, no
mirrors, no LEDs, no dials, no buttons, no `update`). Almost everything the
recon spec asks for exists as *intent* in the dead code — GT3/formula dash
fields, 12/15 LED counts, button labels, halo, cage, pod gauges — but none
of it reaches the screen, the prototype class does not exist at all, and
there is no FOV-56/seat/virtual-mirror machinery in either file. Fix order
is therefore: un-break the builder, wire `update`, then per-class fields,
then geometry/FOV framing.

## P0 — cross-cutting blockers (ranked)

1. **`buildCockpit` always throws (static certainty).** `switchRow`, `vent`,
   `buildDial`, `needles` and `disp` are used but never defined anywhere in
   `cockpit.js`: GT3 hits `switchRow` (CP:381), road/drift hit
   `needles.speed = buildDial(...)` (CP:428/433), formula/classic fall into
   the road/drift dash branch (see #3) and hit the same line, and even if
   those were defined, `disp.x/y/z/w/h` (CP:462, 786–810) and
   `needles.rpm/speed/aux` in `update` (CP:1083–1092) are undefined.
   `CM:525–528` catches this and substitutes `fallbackCockpit`
   (CM:314–341): one dash box, console, seat, 0.17 m torus wheel, 0.30×0.12
   display, positioned (−0.36, 1.05, 0.10) or formula (0, 0.82, 0.10). That
   fallback — identical for GT3/classic/road/drift — is the actual shipped
   cockpit today. It has no mirrors, LEDs, dials, labels or class identity.
   **Correction:** define the five missing pieces before anything else:
   `needles = {}`, `buildDial(parent,x,y,z,r,mat,ticks,redlineFrac)` returning
   the needle pivot, `switchRow(x,y,z,n,spacing,mats,r)`, `vent(x,y,z)`, and
   a per-class `disp = {x,y,z,w,h}` table (values in per-class sections).
   Then delete or keep the fallback only as a true last resort, and log
   loudly in dev if it is ever used.
2. **`update(state)` is never called.** `cockpit.js` returns `update`
   (CP:1136) and stashes it on `display.userData` (CP:1134), but
   `carMesh.js` stores only `group/steeringWheel/display` (CM:538–540,
   633–635) and `syncCarMesh` never invokes any cockpit update. Even after
   fix #1, dash/LEDs/needles would freeze on the initial idle frame
   (CP:1126). **Correction:** `ud.cockpitUpdate = cockpit.update` in
   `buildCarMesh`; call `ud.cockpitUpdate?.(state)` at the end of
   `syncCarMesh`. (Canvas self-throttles to 80 ms ≈ 12.5 Hz, CP:1121 —
   header comment says 10 Hz, fix the comment or the constant.)
3. **Formula and classic get the road/drift dash.** The branch at CP:372–395
   is `if (road||drift) passenger seat; else if (gt3) GT3 dash; else
   road/drift sculpted dash + infotainment + glovebox`. Formula and classic
   therefore receive a full road dash, centre stack, NAV screen and drift
   dials — directly violating §4 "no dash panel" and §5 "analogue only".
   **Correction:** explicit `else if (isFormula) { /* no dash */ }` and
   `else if (isClassic) { /* dial panel */ }` branches; road/drift dash only
   under `isRoad || isDrift`.
4. **Prototype class does not exist.** `KNOWN_CLASSES` (CP:39) is
   road/gt3/formula/classic/drift; `prototype` silently becomes `road`.
   `CM` `CLASS_DIMS`/`CLASS_TUNE` (CM:32–66) likewise have no prototype, so
   dims, stance and wheel lock also fall back to road. Everything in §8 is
   missing (detail under Prototype below). **Correction:** add `prototype`
   to all three tables plus a cockpit branch; do not let unknown classes
   silently become road — at minimum `console.warn` the substitution.
5. **No FOV 56 anywhere.** Neither file contains a camera, FOV value, slider,
   seat adjustment or virtual mirror. `COCKPIT_EYE` is a single constant
   (−0.36, 1.12, 0.15) for all classes (CP:37), the driver seat is always at
   x=−0.36 (CP:371), the wheel mount is always (−0.36, 0.95, −0.55)
   (CP:642), and `carMesh.js` never imports/uses `COCKPIT_EYE` — its
   per-class `eyeY` table (CM:535–536) is dead code, because both the real
   cockpit group (at `COCKPIT_EYE`) and the fallback group (CM:338–339)
   have non-zero position, so the `lengthSq() < 1e-6` branch never runs.
   §1 requires: global **56° vertical** default, slider 30–70°v (AC range
   10–120° in settings), per-class seat x / eye height / pitch / visual
   lock, F11 virtual-mirror strip `35,1,30,8`. **Correction:** export a
   `COCKPIT_SPEC` per class {seatX, eyeY, pitchDeg, wheelHalfDeg, disp,
   mirrors} from `cockpit.js`, consume it in `carMesh.js`/camera code,
   ship `fovVerticalDeg = 56` as the single global default, and add the
   toggleable virtual-mirror strip (HUD overlay, not 3D geometry).
6. **Seat/wheel are LHD for every class.** Formula (§1/§4: seat x=0, eye
   0.85 m, reclined ~30°) and classic formula (x=0) and prototype
   (x=−0.15…0) all get seat/wheel/column/pedals at x≈−0.36, so the halo
   strut, nose centreline and interior mirror sit far right of the eye
   (projections below). Seat base height varies only formula 0.40 vs 0.47 m
   (CP:325) and backrest recline is 0.42/0.22/0.30 rad (CP:339) vs §1
   eye heights GT3 1.05 / formula 0.85 / classic 0.95 / road 1.10 /
   drift 1.05 / prototype 0.90 m. **Correction:** per-class seatX
   {gt3 −0.35, formula 0, classic 0, road −0.38, drift −0.38,
   prototype −0.10}, eyeY and pitch {−4,−2,−3,−5,−5,−3}° from §1; move
   seat, wheel mount, column, pedals and (classic) aeroscreen together.
7. **Wheel visual lock wrong for 4 of 5 classes** (`CM:52–65`
   `wheelHalfDeg` vs §1): road 420 vs **450**, formula 150 vs **135**,
   classic 200 vs **270**, drift 300 vs **450**; GT3 270 correct;
   prototype **240** missing. Also the ratio clamp `clamp(...,1.5,12)`
   (CM:782) caps road at 12×31°=372° of wheel travel at full lock, so even
   the coded 420 is unreachable. **Correction:** set the §1 values and
   raise the ratio cap to ≥15 (road 450/31≈14.5) or clamp only the final
   angle, not the ratio.
8. **LED stage logic lights the final colour too early.** Counts/colours are
   right (GT3 12 = 5G/4Y/3R, formula 15 = 5G/5R/5B, CP:820–827), but
   `update` lights by count in thirds starting at 70% (CP:1104–1107): at
   85% of redline GT3 already shows 10 LEDs including red, formula shows
   12 including 2 blue — §2 wants stage boundaries at **82/92/98%** with
   blue as the shift point. Also `frac = rpm/redline` (CP:1079) uses
   redline, not shift RPM. **Correction:** add `shiftRpm` (default =
   redline); light greens progressively to 82%, yellows/reds 82–92%,
   reds 92–98%, all flash 8 Hz ≥98% (the 62.5 ms half-period at CP:1104
   is already correct 8 Hz); formula blues must not light before 92%
   (solid 92–98%, flash at limiter). Single-lamp classes lighting at 92%
   (CP:1098–1100) are acceptable; add oil-pressure warning to the classic
   lamp per §5.
9. **Fabricated dash values.** When state fields are absent the dash invents
   plausible numbers: TC 4 / ABS 3 / MAP 1 / BB 54.5 (56.0 formula),
   oil/water temps derived from rpm fraction (CP:934–938, 997–1000), drift
   boost = throttle×frac×1.4 (CP:1019), tank sizes 110/60/55 L assumed
   (CP:874). §3–§8 field *sets* are documented; invented live values are
   not. **Correction:** show `--` for absent fields (as delta/fuel already
   do), keep defaults only for static setup values explicitly labelled as
   setup, and take tank capacity from `carDef`.
10. **Buttons are static decoration.** No button changes any state: PAGE
    does not cycle pages (there is no page state at all), PIT/FCY/NEUTRAL
    do not set limiter/flag/gear; dash pit/flag rendering (CP:900–913) only
    reflects externally supplied `state.pitLimiter/state.flag`, and there is
    no FCY state distinct from yellow flag. §Replicate-4 requires PIT/FCY/
    NEUTRAL to change dash state. **Correction:** add `page` to cockpit
    state, cycle it from the same input path that sets pit limiter, render
    FCY as yellow border + `FCY` text, and treat button meshes as labels
    for those inputs.
11. **Palette near-misses.** Canvas palette (CP:869–873) matches §2 exactly
    (`#050607/#F2F5F7/#8A949C/#35D6FF/#22E06C/#FFB000/#FF2A2A/#2A7FFF`),
    delta green/red and flag borders are correct. But 3D button materials
    (CP:213–216) are `#C81E1E/#E8B400/#1EA84A/#1E5FD8` vs §2
    `#D7263D/#FFC400/#1FA84F/#2470D8`; needle is red `#D8232A` (CP:194) vs
    road orange `#FF6A00` / classic white `#F2F5F7`; dial face is cream
    `#E9E1C9` (CP:192) vs §2 face `#101214` with cream ticks `#E8E4D8`
    (classic crackle dash `#14161A`, CP:201, is exact). Mirror glass is a
    flat `#9FB6C4` metal (CP:196–199) with no gradient to `#3A4A55`.
    **Correction:** set the exact §2 hexes; make needle colour per class;
    dial face dark with cream tick ring (in `buildDial`); mirror glass a
    vertical gradient texture `#9FB6C4→#3A4A55`.

## FOV 56 framing — projection check (analytic, from `COCKPIT_EYE`)

Method: eye (−0.36, 1.12, 0.15) looking down −Z, 56° vertical
(tan28°=0.532, tan(h/2)=0.947 at 16:9, 86.9° horizontal per §1). Centres
are %screen. Two recon-internal inconsistencies must be resolved before
chasing boxes literally: (a) §0/§3 boxes are driver-centred (wheel
`30,58,40,38`, centre x=50) while §3 text says LHD wheel centre x≈42 —
pick one convention; (b) round-wheel boxes (classic `27,48,46,46`, road
`29,52,42,44`) imply physical w/h ≈1.7–1.9, impossible in perspective —
a round wheel's %screen width is ≈0.56× its %screen height. **Build to
centre + height; width follows.** With that caveat, current geometry
projects to:

| Item | Projected centre %screen | § target centre | Gap |
|---|---|---|---|
| Wheel (all classes) | 50.0, 72.8; h 41% (GT3/F), 55% (classic), 51% (road/drift) | GT3 50,77 h38; F 50,75 h40; classic 50,71 h46; road 50,74 h44; drift 50,73 h42 | Centre good; classic/road/drift wheels ~7–9 pts too tall — shrink wheelR classic 0.205→0.175, road/drift 0.19→0.165, or move mount z −0.55→−0.62 |
| Side mirrors GT3/road/drift | L 17.5,59.1 · R **128.4**,59.1 (off-screen) | L 7.5,38.5 · R 92.5,38.5 | R mirror invisible at true LHD eye + 56°v; both ~20 pts too low |
| Side mirrors formula | L 26.6,59.8 · R **122.8**,59.8 | L 8,45.5 · R 92,45.5 | Same, worse after seat-centring fix unless mirrors move out/down-depth |
| Side mirrors classic | L 29.5,62.1 · R **111.4**,62.1 | L 9.5,41.5 · R 90.5,41.5 | Same |
| Interior mirror | 86.3,15.1; w 36% (GT3) / 27% (road) | GT3 50,7.5 w18 · road 50,9 w16 | Far right and ~2× too wide from LHD eye |
| GT3 rear-cam monitor | 69.9,45.3; 12.6×12.1 | 50,44; 12×8 | Width/y good, x +20, too tall |
| Road dials speedo/tacho | 40.2,62.3 / 59.8,62.3; each 8.3×14.7 | cluster 35,54,30,16 (centre 50,62) | **Good** — cluster span ≈36–64% vs 35–65 target |
| Drift gauge pod | x 62.8–73.4, y 55.7 | 18–32, 40–52 | Pod is centre-right of eye, target is left/A-pillar |
| Road infotainment | 76.3,73.9; 17.2×17.3 | 56,48,16,14 (centre 64,55) | ~12 right, ~19 low |
| Halo centre strut | x 65–75 (base→top) | x=50 | LHD seat offset (P0-6) |
| Classic lever top / drift hydro top | 115,130 / 134,93 (off-screen) | lever x≈68 · hydro x 60–64 | Levers at x≈0/+0.13 are outside the LHD-eye frame at 56°v |

Exact correction — choose one framing and state it in code:
**(A) Physical LHD eye (recommended):** keep eye at seat, accept R mirror
off-frame and interior mirror right-of-centre (that is what 56°v in an LHD
car looks like), ship the §9 virtual mirror `35,1,30,8` + per-mirror
enable/FOV/yaw/pitch settings (§9, currently absent entirely), and move
side mirrors to the §9 *relative* layout only as far as physics allows.
**(B) Recon-box framing:** centred camera (x=0) pulled back to z≈+0.65
with ~−10° pitch hits mirror x≈15/85, but abandons the true seat and the
§1 pitch values. Do not mix: current code is (A) geometry judged against
(B) boxes, which is why mirrors "fail". Note door mirrors at y=1.04 with
eye y=1.12 can never project to y≈38 at level pitch — §9 y values assume
the (B) camera.

Mirror construction bugs independent of framing: housing box is
`box(0.055, mh, 0.20)` (CP:613) — long axis fore-aft (z), so the mirror
reads as a fin; §9 mirrors are wide rectangles (11×9, 12×10) with width
along x. Glass is a z-long slab yawed −s·0.42 (CP:616–617) instead of a
rear-facing plane. **Correction:** housing `box(mw, mh, 0.055)`, glass
plane `mw−0.025 × mh−0.02` at z+0.03 facing the eye (normal +z, slight
inboard yaw), cap stripe on top edge. Classic bullet mirrors (CP:605–610,
Ø0.116 chrome) are the right idea; GT3 cap stripe (CP:615) should be the
class-ID colour, not car accent. Formula mirrors (0.13×0.075 at ±0.70)
and classic (±0.72) need re-siting after the seat-centring fix. Prototype
fender mirrors + rear-cam screen (§8/§9) absent. No planar reflection is
acceptable per §Replicate-6 if the gradient fake is used; currently
neither — flat metal.

## Per-class gaps (ranked within class)

### GT3 (§3) — closest to spec, still dead code
1. Dash fields present: RPM bar, LAP, DELTA, GEAR (largest, centre),
   SPEED km/h, FUEL L, TC, ABS, MAP, BB%, combined OIL/WTR, pit-limiter
   banner, flag border (CP:982–1010). **Missing:** LAPS remaining, tyre
   pressure/temp page 2, 3-page PAGE± cycling (single static `PAGE`
   button, CP:704), separate OIL and WATER fields. POS (CP:995) is extra
   but harmless. Correction: page 1 add `LAPS` beside FUEL; page 2 tyre
   P/T ×4; page 3 temps/pressures; split OIL/WTR.
2. Wheel: rectangular yoke, grips, paddles, rotaries TC/ABS/BB/MAP
   (CP:712) correct. Buttons NEUT/RADIO/WIPER/START/PIT/FLASH/DRINK/PAGE
   + TC+/ABS+ (CP:700–705). **Missing:** FCY, CHRONO/mark, PAGE−, clutch
   paddle(s), TC LAT/LONG split variant; PIT is yellow (acceptable per
   §2 red/yellow) but START/PIT/FIRE red coding should be consistent.
3. LEDs 12 G→Y→R above TFT correct count/place; stage timing wrong (P0-8).
4. Geometry: flocked slab dash, switch panel, cage, window net, rear-cam
   monitor all present (CP:375–395, 542–596) — good silhouette. Rear-cam
   and mirrors mis-project (table above); A-pillars at x=±0.74→±0.64
   project far outside §3 x≈8/92 from LHD eye (framing choice, P0-5).
   `disp` undefined — set GT3 TFT ≈0.34×0.20 m at (−0.36, 0.98, −0.84)
   to land near §3 `38,52,24,17` under framing (A) (centre x=50 by
   construction; accept y≈60).

### Formula (§4) — dash branch wrong, seat wrong
1. Gets road dash + infotainment (P0-3) and LHD seat/wheel (P0-6); halo
   strut projects x 65–75 vs §4 x=50. Correction: no dash panel, seat/
   wheel/column/pedals to x=0, eye 0.85 m, pitch −2°.
2. Wheel LCD fields present: GEAR, SPEED, DELTA, ERS% + bar, BBAL, DIFF,
   STRAT, FUEL L, pit banner (CP:954–981). **Missing:** lap time, tyre
   T/P ×4, brake temps, deployment mode, fuel delta (+0.4 format — code
   shows litres), rotary-change full-screen popup, HPP readout.
3. Wheel: butterfly yoke + in-wheel LCD parenting (CP:785–787) is the
   right architecture, but `disp` undefined and the 0.27×0.17 button plate
   (CP:693–695) will occlude/be occluded by the LCD unless `disp` is
   sized inside it (≈0.13×0.10 at plate centre, controls outside ±0.075).
   Only 6 buttons vs §4 ~2 dozen: DRS (yellow — §2 codes yellow=PIT/FCY;
   recolour), RADIO, PIT, NEUT, DRINK, FLASH. **Missing:** PIT confirm,
   charge/overtake, active-aero/override; rotaries STRAT/DIFF/BBAL/HPP
   correct; thumb wheels present but unlabelled; shift + clutch paddle
   pairs correct; marshalling lights on halo (CP:857–866) correct and
   state-driven — keep.
4. LEDs 15 = 5G+5R+5B across wheel top correct; blue lights from ~82%
   instead of final stage (P0-8). Mirrors tiny stalk type correct in
   spirit, wrong place/size after seat fix; centre = virtual mirror only
   (§4) — currently no virtual mirror at all. Nose/front-tyre framing
   (§4) lives outside these two files — unverified.

### Classic (§5) — spec inverted by current code
1. Gets road dash, infotainment, glovebox and a **digital timing tag
   showing GEAR / SPEED km/h / DELTA** (CP:943–953) — §5 is analogue
   only, **no speedometer**, no delta. This is the single largest
   per-class field mismatch. Correction: delete the classic digital
   display entirely (or reduce to a blank timing plate with no numerals);
   build the dial panel: large centre tachometer, oil P, water T, oil T,
   fuel P, red rev/oil warning lamp, master cut-off, fuel-pump cut-off,
   pump switches, starter button (§5 Lotus-49 set); three-dial minimal
   variant water/tach/oil-P acceptable.
2. No classic dials are ever built (`buildDial` undefined and never called
   for classic; `needles.aux` oil-pressure logic CP:1089 is unreachable).
   Dial face/needle colours wrong (P0-11); crackle dash `#14161A` correct
   but applied to a road dash shape.
3. Wheel is correct: thin wood rim (R 0.205), 3 chrome spokes, zero
   buttons, zero LEDs, centre badge (CP:683–689) — but too tall on screen
   (55% vs 46) and LHD-mounted; §5 wheel `27,48,46,46`, seat x=0 for
   formula classic. Single red warning lamp exists (CP:848) — wire it to
   rev-limit **and** oil pressure.
4. Aeroscreen, riveted tub, exposed H-lever with wood knob present
   (CP:531–540, 476–482) — good; lever top projects off-screen from LHD
   eye (table) and §5 wants it x≈68%, y 62–88 — resolves partly with
   centred seat. Bullet mirrors present, mis-projected; no centre mirror
   (§5/§9) — code correctly omits it (`enclosed` false, CP:139).

### Road (§6) — dials good, LCD fields drift into race data
1. Twin dials speedo-left/tacho-right at (−0.545/−0.175, 0.99, −0.845)
   project almost exactly onto §6 cluster box (table) — keep. But small
   dials are swapped/unwired: left-low `needles.aux` is driven as **fuel**
   (CP:1091) where §6 wants coolant left-low / fuel right-low, and the
   right-low dial (CP:431) has no needle assignment. No tick numerals or
   redline arc can be verified (`buildDial` missing) — §6/§2 require
   cream ticks, orange needle, `#C8102E` redline arc.
2. Centre LCD (CP:1025–1061): gear huge, SPEED duplicated (already on
   speedo), FUEL %, COOLANT, clock. **Missing:** odometer, trip, outside
   temp, avg consumption/speed, auto gear indicator context. **Extra:**
   DELTA field when supplied (CP:1043–1044) — §6: absence of lap/delta/
   TC-map fields defines the class; remove delta from road unconditionally.
   Warning row has only ABS/TC/OIL/FUEL/! (CP:1054–1058) vs §6 indicators
   L/R, high beam, battery, oil P, coolant, fuel reserve, ABS, seatbelt;
   TC lamp is race-car vocabulary — replace row with the §6 set.
3. No shift LEDs — correct. Wheel round + airbag hub + spoke buttons +
   stalks + paddles correct in outline (CP:758–777); spoke buttons
   unlabelled (media/cruise), wheel too tall on screen (51% vs 44).
4. Full trim, headliner, visors, infotainment present; infotainment
   projects 76,74 vs §6 centre 64,55 — move stack up/left or accept under
   framing (A). Interior mirror 2× too wide/right (table). `disp`
   undefined — road LCD ≈0.16×0.20 m portrait-ish between dials at
   (−0.36, 0.93, −0.845) matches the canvas layout (512×~430).

### Drift (§7) — silhouette present, details road-car leftovers
1. Dominant tach (R 0.088) + small speedo below (CP:433–434): §7 tach
   dominant, speedo secondary/deleted — acceptable. Digital dash adds
   GEAR/SPEED/**DELTA**/BOOST/WATER/OIL/FUEL%/LAP (CP:1011–1024);
   delta/lap are race fields §7 does not list, boost is fabricated
   (P0-9), **AFR and EGT missing**, oil-P only as static pod dial.
2. Gauge pod on dash top present (CP:449–454) but gauges are
   water-T/**boost**/oil-P vs §7 water-T/oil-T/oil-P (+boost/AFR when
   turbo), pod projects x 63–73 vs §7 x 18–32 (left/A-pillar), and pod
   dials have no needles wired except boost. Correction: pod =
   WATER-T, OIL-T, OIL-P (+BOOST, AFR), all needles live, site pod left
   of cluster under framing (A) or document centre placement.
3. Hydro handbrake + tall sequential present (CP:492–498) **but the
   normal road gear lever is also built** (CP:487–489) — car has two
   shifters. Handbrake at x=+0.13 projects off-screen (table); §7
   x 60–64%, y 55–90 beside shifter x≈66. Toggle row (fan/fuel-pump/
   power/push-start) missing — only a kill button (CP:454) and generic
   centre-stack switches; infotainment NAV screen retained from road
   branch (label changed to STAGE/LAP TIMER, CP:421) — §7 cars have
   switch panels, not nav. Pedals: drift gets 2 (CP:311) — needs 3
   (clutch). Correction: `pedalXs` include drift; delete road lever +
   infotainment for drift; add labelled toggle row + push-start.
4. Wheel: yellow top marker correct (CP:764), single shift light correct,
   accent cage correct — but wheel is the road wheel (same R 0.19, airbag
   hub, paddles, stalks) vs §7 smaller deep-dish quick-release, minimal
   buttons. Correction: R 0.165, dished hub (offset rim z +0.04 from
   mount), no airbag/paddles, horn button only. Visual lock 300 vs 450
   (P0-7) matters most here (countersteer).

### Prototype (§8) — absent, falls back to road then generic
Everything missing: class registration (P0-4), wheel LCD `41,58,18,15`
in rectangular wheel `29,56,42,39`, 3 dash pages (P1 speed/live-fuel/
BB/oil-T/water-T + lap-fuel/delta/lap-time/last; P2 brake pressure/
balance/rotor temp + tyre P/T; P3 battery/oil-P/oil-T + lap-time/
water-P/water-T; bottom row SLIP|EPS|TPS|ENG|GAIN on all pages),
gear centre-large, LEDs across top with **blue = shift**, buttons
RADIO/FLASH/DRINK/PAGE/ACK/START/FCY/KILL/WIPER/PIT, TC slip/gain thumb
wheels, TPS/mode rotaries, right switch panel x 70–82, canopy pillars
x≈14/86, fender mirrors `3,36,10,8`/`87,36,10,8`, rear-cam screen
`42,6,16,9` replacing interior mirror, parked centre wiper, seat
x −0.15…0 / eye 0.90 / lock ±240°. Correction: implement as GT3-derived
branch (yoke + TFT + cage→canopy) with the §8 page grids verbatim;
hybrid variant adds ERS/SoC + deployment map fields. Until then any
prototype carDef must warn, not silently render as road.

## Fix order for build:
1. Define `needles`, `buildDial` (dark face, cream ticks, per-class needle
   colour, redline arc), `switchRow`, `vent`, and per-class `disp` table
   in `cockpit.js`; verify every class builds without the `carMesh`
   fallback firing (add a dev warning when fallback is used).
2. Wire `cockpit.update(state)` through `carMesh.js` (`ud.cockpitUpdate`,
   called in `syncCarMesh`); remove fabricated dash defaults (`--` for
   absent fields, tank size from `carDef`).
3. Split dash branches per class: formula = no dash, classic = analogue
   dial panel only (delete digital gear/speed/delta tag), road/drift dash
   only for road/drift; register `prototype` in `KNOWN_CLASSES`,
   `CLASS_DIMS`, `CLASS_TUNE` with a GT3-derived cockpit.
4. Per-class `COCKPIT_SPEC` {seatX, eyeY, pitch, wheelHalfDeg} from §1
   (locks road/drift 450, GT3 270, classic 270, prototype 240, formula
   135; raise CM ratio clamp); move seat/wheel/column/pedals per class
   (formula/classic centred, prototype −0.10); global FOV default
   **56° vertical**, slider 30–70°v, F11 virtual-mirror strip `35,1,30,8`.
5. Dash field completion: GT3 LAPS + tyre page + PAGE± cycling; formula
   lap time/tyre/brake-temp/deployment + rotary popup; road odo/trip/
   outside/avg + §6 warning row, delete road delta; drift pod
   water/oil-T/oil-P (+boost/AFR) live needles, delete delta/lap;
   prototype 3 pages with SLIP|EPS|TPS|ENG|GAIN bottom row. PIT/FCY/
   NEUTRAL/PAGE inputs change dash state.
6. LED stage logic to 82/92/98% of `shiftRpm` (greens→82, mid→92,
   final colour 92–98, 8 Hz flash ≥98; formula/prototype blue only in
   final stage); classic lamp = rev + oil warning.
7. Mirror rebuild: housing width along x, rear-facing gradient glass
   `#9FB6C4→#3A4A55`, class-ID caps, per-mirror enable/FOV/yaw/pitch
   settings; decide framing (A) physical LHD eye + virtual mirror vs
   (B) centred recon-box camera and document it — do not chase §9 boxes
   under (A). Shrink classic/road/drift wheels to §-height (R≈0.175/
   0.165/0.165), drift deep-dish QR wheel, delete drift's duplicate
   road lever/infotainment, add drift 3rd pedal + toggle row.
8. Exact §2 hexes for buttons/needles/dial faces; label formula thumb
   wheels and road spoke buttons; add missing buttons (GT3 FCY/CHRONO/
   PAGE−/clutch paddle, formula PIT-confirm/overtake, prototype ACK/
   KILL/FCY + TC thumb wheels).
