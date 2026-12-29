# Car fidelity audit — WEB-AC vs Assetto Corsa reference (W2-4e)

Scope: the 12 shipped cars in `src/data/cars.js` (5 classes: road ×6, gt3 ×3,
formula, classic, drift) as built by `src/world/carMeshParts.js` +
`src/world/cockpit.js`, judged against `recon/cars/*-deep.md`,
`recon/cars/interiors-cockpits-liveries.md`, `recon/cars/cockpit-dash-deep.md`
and the 70 reference images in `recon/images/cars/`. Audit only — no code
changed. All fixes below keep original/fictionalised shapes and liveries per
recon rules; AC images are proportion/grammar reference, not assets to copy.

## Verdict in one paragraph

The builder is better than a box-car: lofted shells with tapered nose/waist/
haunches, separate glass greenhouse, per-class stations, arch flares,
splitter/canards/diffuser, two-element rear wing, tread texture, brake
disc/caliper, door roundels + top stripes, and a genuinely per-class cockpit
(GT3 carbon slab, classic wood + dials, drift gauge pod + hydraulic handbrake,
formula cowl + halo). The fidelity ceiling is **identity, not detail count**:
there are only **5 silhouettes for 12 cars**. Within a class every car is the
same station table scaled by length/width and a height scale clamped to
0.90–1.12 (`carDimensions`), so a mid-engine supercar, a front-engine GT-R and
an open trackday car are the same coupe; the 1975 open-wheel 312T is a closed
chrome-bumper roadster; and every wheel, wing, headlight and livery is the
same part in a different colour. AC's whole visual grammar (recon roster:
"era silhouette is the class", class identity via stance/aero/livery) is
exactly what the current parameterisation cannot express. Fix identity first,
detail second.

## Ranked gaps (all classes)

### P0 — Wrong car entirely (silhouette)

1. **Classic = closed vintage roadster, but the roster car is a 1975 F1 car.**
   `closedBodyStations('classic')` gives roof 1.41 m, full greenhouse, chrome
   grille/bumpers/running boards, separate rounded fenders, whitewalls and
   chrome hubcaps. The Ferrari 312T reference (`base-race-deep-ferrari312t.jpg`,
   `formula-classic-ferrari312t.jpg`) is open-wheel: exposed wide rear slicks,
   tall rear wing on pylons, airbox, flat-12 exhausts, no roof, no doors.
   This is the single largest screenshot mismatch in the game.
   *Fix:* route `classic` through a `buildClassicFormulaBody` variant of the
   formula builder: narrower monocoque, no halo, tall airbox, exposed engine/
   exhaust bundle, big rear wing (span ≈0.55·W, endplate ≈0.5 m), small front
   wing, staggered wheels (see P1-6). Keep the current roadster shell only if
   a vintage road car joins the roster — then it needs its own class id.
2. **X-Bow R is a closed coupe.** It is `class:'road'`, so it gets the road
   greenhouse, roof panel, lip spoiler, door roundels and stripes. Reference
   (`base-race-deep-xbow-ref.jpg`, recon trackday row: "exposed carbon tub, no
   windscreen, small wing") is an open tub with cycle fenders and a visible
   driver. Same problem, lesser degree: Elise SC (tiny mid-engine roadster)
   and 458 (mid-engine) get front-engine coupe proportions — long hood
   stations, cabin centred at z≈0, front grille.
   *Fix:* add a `bodyStyle`/`layout` field to `cars.js` (`hatch`, `coupe-fr`,
   `mid`, `roadster`, `open-trackday`, `saloon`) and station tables per layout,
   not per class. The hatch path already exists but is dead code: no car sets
   `bodyStyle`, and the regex tests the name — "500 Assetto Corse" never
   matches `/hatch/i`, so the Abarth also renders as a coupe with a lip
   spoiler instead of an upright hatch with roof spoiler.
3. **Within-class clones.** GT3: Z4 (long bonnet, cabin far back), MP4-12C
   (mid-engine, cabin forward, side intakes) and SLS (very long bonnet,
   gullwing) share identical stations, intakes, roof scoop (fitted to all
   three; correct on none as drawn), headlights and wing — only L/W/colour
   differ. Road ×6 likewise. In AC screenshots (`base-race-deep-gt-grid-ref.jpg`)
   a grid reads as different cars from the front alone: intake shapes, lamp
   signatures, cabin position, wing height.
   *Fix:* per-car station deltas (cabin z-offset ±0.06·L, hood/deck heights,
   nose width) + 2–3 signature bolt-ons per car (side intake scoop for
   mid-engine, bonnet power-dome/vents for front-V8, ducktail vs lip). Cheap:
   data-driven offsets in `closedBodyStations`, no new builder.

### P1 — Reads wrong at chase-cam distance

4. **Ride height / arch relationship.** Body stations start at y0 0.24–0.38 m
   and the shell is solid over the wheels; the "arch" is a dark half-disc at
   `halfW−0.09` *inside* the shell plus a torus flare. Result: slab sides
   floating over the tyres, no arch cut-out, no tyre tuck, big shadow gap
   filled by the lower tub/underbody box. AC cars sit with the arch lip
   ~1–3 cm over the tyre and visible camber.
   *Fix:* lower closed-body y0 to 0.10–0.16 m (GT3/drift 0.07–0.10), raise
   arch disc radius to 1.10·R and move it outboard to `halfW−0.02`, add a
   black inner-arch ring (torus tube 0.03) so the tyre visually enters the
   body, and give GT3/drift −2.5°/−3.5° static camber + drift front toe-out
   in `carMesh.js` pivot setup. Do not attempt boolean arch cut-outs.
5. **Greenhouse is one glass blob.** `PROFILE_CABIN` loft + painted roof slab:
   no A/B/C pillars, no window frames, no windscreen banner, no wiper, glass
   uniformly 0.80 opacity near-black. AC: pillars and banner carry class
   identity (GT3 banner + number, road chrome/trim surround), and you can see
   cage/seat/driver through lighter glass.
   *Fix:* pillar bars (beams r≈0.025–0.035) at windscreen/rear-glass edges in
   paint (road) / carbon (GT3/drift), banner strip box across windscreen top
   with class colour + number canvas, single wiper beam parked vertical on
   GT3 / horizontal on road, glass opacity 0.62 + slight blue tint
   (`0x16222c`, roughness 0.05). Interior tub/seats already exist behind it.
6. **Wheels: one 5-spoke design, chevron tread on slicks, no stagger.**
   Every class gets 5 box spokes on both faces over a *solid capped* rim
   barrel (so no see-through depth; brake disc is hidden behind the barrel
   cap), gold caliper, and the same chevron tread texture — including GT3/
   formula slicks, which in AC are smooth with sidewall lettering/rings.
   One `wheelRadius` per car: no front/rear stagger (312T/SF15-T rears are
   visibly taller/wider; GT3 rears wider). Rim radius ratio is plausible
   (0.46 formula / 0.58 others) but spoke count never changes.
   *Fix:* (a) tread by class — slick = smooth near-black with subtle wear
   noise + coloured sidewall ring/lettering canvas for gt3/formula/classic,
   chevron only road/drift-rear, semi-slick grooves drift-front; (b) spoke
   sets per class: GT3 10 thin spokes / centre-lock nut, road 5 twin-spoke,
   drift deep-dish 6-spoke with polished lip, formula 10-spoke + wheel-cover
   disc option, classic (new open-wheel) wide 5-spoke magnesium; (c) open the
   barrel (open-ended cylinder, dark inside) and offset disc/caliper outboard
   so depth reads; (d) `wheelRadiusF/R` + width in data (formula
   0.33/0.36, classic 0.31/0.36, GT3 equal radius, rear +0.04 width already
   in table). Keep merged-spoke draw-call discipline.
7. **Wings are flat boxes at the wrong height.** `rearWing` = two box plates
   + box endplates + straight pylons. GT3 wing sits at y=1.06 m, *below* the
   1.205 m roof; AC GT3 wings are at/above roof height, well behind the deck,
   swan-neck or endplate-mounted, with louvred endplates. Drift wing
   (y=1.20, chord 0.42, swan-neck lean) is closer. Formula front wing is
   three full-width boxes; SF15-T reference shows cascaded, swept elements
   and footplate/endplate curl. No DRS flap gap, no gurney contrast, no
   endplate number/livery.
   *Fix:* airfoil-ish section via scaled `PROFILE_ROUND` loft or extruded
   teardrop for main plane + flap; GT3 y→1.24 m, z→`halfL−0.05`, swan-neck
   pylons (reuse drift lean), endplate louvre slats (merged boxes) + number
   decal plane; formula front wing: shorten flap spans (0.96/0.82/0.66·W),
   sweep endplates, add footplate. Carbon material is fine; add accent edge
   stripe on flap trailing edge (thin box, accent mat) — reads at distance.
8. **Lights are emissive boxes, identical per class.** One housing + lens box
   front, one box rear (+ road light bar, GT3 rain light — both good).
   AC identity is lamp *signature*: swept-back clusters, DRL strip, round
   lamps, full-width bar. Currently a 458, GT-R and M3 have the same face.
   *Fix:* lens canvas texture per layout (projector circles + DRL slash drawn
   in 2D, emissive map) on the existing box — near-zero geometry cost, huge
   front-view payoff; vary housing size/rake by layout (mid-engine: slim,
   high, swept; hatch: tall/round-ish; GT3: covered, smaller). Taillight
   canvas likewise (bar / twin round / L-shape). Keep `headlights[]`/
   `brakeLights[]` flashing contract.

### P2 — Livery, materials, surface

9. **Livery = one roundel decal + twin stripes on everything.** The 512²
   roundel (diagonal stripes + number + brand + class) is pasted flat on both
   doors (floating at `halfW+0.014` over a curved flank) and the hood; twin
   top stripes run hood→roof→deck on road cars too. So road cars look like
   race cars and race cars look under-liveried: no windscreen banner, roof
   number, wing-endplate number, class colour band, two-tone split, sponsor
   zones, mirror-cap accent (recon livery hierarchy: base + 2–3 colour
   geometry + number plate + calm sponsor zones; accent repeated ×3).
   Accent colour is never set in data, so it collapses to black-or-white;
   number is a name hash; brand text prints real marques — recon says
   fictionalise names/badges/liveries.
   *Fix:* per-car `accentColor` + `number` + `livery:{pattern,base2}` in
   data; patterns `stripes|slashes|split|blocks|carbon-neon` drawn into a
   1024² side decal (door+quarter, following arch cut-outs in alpha) instead
   of the square roundel; add banner, roof number, endplate number, mirror
   caps + rim pinstripe in accent; road cars default to solid factory colour
   + no roundel/stripes (cup/drift variants keep them). Fictional team
   wordmark, no real brand text on the car.
10. **Materials are one-note.** Paint: clearcoat 0.7 / roughness 0.32 for
    everything (matte GT3 wrap, classic, carbon-bodied X-Bow all gloss the
    same). Carbon: 64² checker, repeat 6×6 on every part regardless of size —
    weave scale varies wildly between splitter and wing. No panel gaps except
    one vertical door shut-line; no hood/trunk shut-lines, handles are there
    but no side skirt contrast on road, no exhaust soot, no tyre dust.
    *Fix:* paint params per class/layout (road gloss, GT3 satin 0.45/no
    clearcoat, drift mixed, classic single-stage 0.5); carbon texture 256²
    twill with per-part repeat via cloned texture (splitter 10×2, wing 8×1,
    small parts 3×3); shut-line boxes for hood/deck/door front edge (0.008 m
    dark strips, merged); roughness variation is enough — no dirt maps yet.
11. **Formula details vs SF15-T.** Silhouette is recognisable (nose, sidepods,
    airbox, fin, halo, suspension, brake ducts — good), but: halo on a 2015
    car (pre-halo era; keep only if roster moves to a hybrid-era car —
    otherwise it dates the car wrong), airbox/fin height ≈1.09·hScale(1.12)
    ≈1.22 m vs ~0.98 m real, sidepods too slab-sided/high, no floor edge
    wing / diffuser strake visibility from rear, helmet is an accent blob
    with stripe (no visor reflection, no HANS/shoulder). *Fix:* cap formula
    hScale effect on airbox (author heights absolute), taper sidepod top
    station down 0.06, add floor-edge + diffuser strakes, visor = glossy
    dark material with envmap, decide halo by era flag in data.

### P3 — Cockpit (vs `cockpit-dash-deep.md` targets)

12. **One eye point for all classes.** `COCKPIT_EYE (-0.36, 1.12, 0.15)`;
    formula gets a group offset but the interior is still composed LHD-style.
    Recon targets: GT3 seat −0.35/eye 1.05, formula centre/reclined, road
    −0.38/1.10, per-class steering lock 270°/540°/900°. Dash/wheel/mirror
    %screen boxes (§3–§9 of recon) are not yet the framing contract.
    *Fix:* `CockpitSpec` per class (seat offset, eye height, pitch, lock,
    mirror boxes) and verify with screenshot overlay at 56° vFOV.
13. **Wheel/dash grammar is close but generic.** GT3/formula wheel is a
    flattened torus, not a rectangular yoke/butterfly with button clusters +
    rotaries; shift LEDs are 5 (recon: GT3 12 G→Y→R, formula 15 = 5G+5R+5B,
    thresholds 82/92/98%, 8 Hz flash); dash canvas shows gear/speed/lap/
    delta/fuel but not TC/ABS/MAP/BB/fuel-laps/temps (GT3 page 1) or
    ERS/BBAL/DIFF/STRAT (formula); classic wood dash + dials is right for a
    vintage GT, wrong for the 312T (analogue tach centre, oil/water, *no
    speedo*, exposed H-pattern lever, thin rim, zero buttons).
    *Fix:* yoke = extruded rounded-rect plate + grip tori + canvas button
    labels (colour-coded per recon palette) + 4 rotary cylinders; LED counts/
    logic per class; dash field grids copied from recon §3/§4/§6 (hex palette
    already specified there); classic-formula cockpit variant with the
    312T body fix. Road/drift cockpits are the strongest — leave, add
    warning-lamp row (road) only.
14. **Mirrors/cage/seat visibility.** Mirror glass is a flat metallic box
    (no fake gradient, no vibration); GT3 cage presence is partial (pillars/
    dash bar) vs recon full cage framing the view; bucket/harness exists but
    head-surround/net/extinguisher/window-net missing; no rear-cam screen
    (GT3/prototype) or virtual-mirror strip.
    *Fix:* gradient mirror material (`#9FB6C4→#3A4A55`), cage tubes via
    existing `bar()` (A-pillar, roof hoop, door bars — merged), extinguisher
    cylinder + net alpha plane on GT3, centre rear-cam/virtual mirror per
    recon §9. All cheap primitives; do with P1-5 pillars in one pass.

## Per-car scorecard (worst first)

| Car | Class now | Biggest mismatch | First fix |
|---|---|---|---|
| Ferrari 312T | classic closed roadster | Entire body type; whitewalls/chrome vs open-wheel slicks + tall wing | P0-1 classic-formula builder |
| KTM X-Bow R | road coupe | Open tub rendered closed; driver invisible | P0-2 `open-trackday` layout |
| Abarth 500 AC | road coupe | Hatch path dead (no `bodyStyle`); roofline/spoiler wrong, too low (1.14 vs ~1.49 m) | Set `bodyStyle:'hatch'`, hatch heights |
| Ferrari 458 | road FR coupe | Mid-engine proportions, front grille, race stripes/roundel on road car | `mid` layout + solid livery |
| Lotus Elise SC | road coupe | Tiny roadster scaled coupe; cabin/hood wrong | `roadster` layout, lower beltline |
| BMW Z4 GT3 / SLS GT3 / MP4-12C GT3 | identical GT3 | No per-car identity; wing below roof; roof scoop on all | P0-3 deltas + P1-7 wing |
| BMW M3 E30 Drift | drift | Closest closed car; needs box-flare arches (has riveted flares — good), period saloon roof height, mismatched wheels | Raise roof, rear wheel colour/size split |
| Nissan GT-R / BMW M3 E92 | road coupe | Generic face/lamps; GT-R needs upright grille + quad round tails | P1-8 lamp canvases, grille per layout |
| Ferrari SF15-T | formula | Recognisable; halo era, airbox height, slick tread, box front wing | P2-11 + P1-6/7 |

## Priority order (build sequence)

1. **Identity data + layouts** (P0-2/3): `bodyStyle/layout/accentColor/number`
   in `cars.js`; station tables per layout; per-car deltas. Unlocks
   everything else; no new geometry systems.
2. **Classic-formula + open-trackday builders** (P0-1, X-Bow): reuse formula
   builder with era flags. Two cars go from wrong to recognisable.
3. **Stance pack** (P1-4): ride height, arch rings, camber. One pass, every
   screenshot improves.
4. **Wheel pack** (P1-6): slick/semi/road tread, spoke sets, open barrel,
   stagger. Visible in every chase/replay shot.
5. **Wing + lamp pack** (P1-7/8): airfoil wing at correct height, endplate
   numbers, lamp-signature canvases.
6. **Glasshouse pack** (P1-5 + P3-14): pillars, banner, wiper, cage, mirrors.
7. **Livery system** (P2-9): patterns, banner/roof/endplate numbers, accent
   repeats, road cars de-raced, fictional wordmarks.
8. **Materials pass** (P2-10/11): paint/carbon/shut-lines, formula heights.
9. **Cockpit spec pass** (P3-12/13): per-class eye/lock, yoke + buttons,
   LED logic, dash field grids; verify against recon %screen boxes.

Acceptance for each step: same-camera screenshots (front ¾, side, rear ¾,
cockpit at 56° vFOV) of all 12 cars beside the matching
`recon/images/cars/` reference; a car passes when class + layout + era read
correctly at thumbnail size with badges/liveries fictionalised. Watch draw
calls: keep merged meshes for spokes/slats/rivets/cage; canvas textures
(lamps, livery, dash) are the preferred fidelity-per-cost lever throughout.
