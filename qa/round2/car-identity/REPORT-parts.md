# Round 2 T1-A2 — procedural body parts (carMeshParts.js)

Scope honoured: only `src/world/carMeshParts.js` edited (+ this report).
No git, no browser (RAM ~0.5 GiB available at check time), original
procedural geometry only, no logos/ripped assets. Exports unchanged
(`carClassOf`, `carDimensions`, `wheelWidthFor`, `paintFinish`,
`makeLiveryTexture`, `buildWheel`, `buildBody`) plus one additive export
`silhouetteOf(carDef)`. `buildBody` return shape unchanged; `userData`
gained `silhouette` + `heightM`.

## What changed

### Defensive dims (teammate data landed mid-task and is now consumed)
`carDimensions()` reads, with clamps and fallbacks at every step:
- `lengthM/widthM/wheelbaseM/wheelRadius` (+ `length/width/height/wheelbase`
  aliases, nested `dimensions{}/dims{}/body{}`), wheel diameter aliases.
- `heightM` is authoritative when present: `hScale = heightM / authoredTop`
  (per-archetype authored roof/airbox/wing top), else the legacy
  length-based stretch. Malformed/absent values fall back, never NaN.
- Cabin: `cabinCenterZM` (absolute centre, nose −Z), `cabinLengthM`,
  `cabinWidthM` (+ nested `cabin{}` / fraction forms), and silhouette
  heights `noseHeightM/beltlineHeightM/roofHeightM/rearDeckHeightM`
  (bonnet line follows an overridden beltline).
- Wing: `silhouette.wingSpanM/wingHeightM/frontWingSpanM` (+ flat/nested
  `wing{}/aero{}` aliases, `wingChordM`, `wingAngleDeg`). Wing height is
  treated as the top of the assembly; endplate brand plates follow the
  overridden span/height (formula 0.75 m wing no longer strands plates).
- `groundClearanceM` sets underbody height; `wheelWidthFrontM/RearM`
  override authored tyre widths in `wheelWidthFor` (so carMesh fitment
  matches the built wheel).
- `bodyStyle`/`silhouette.bodyStyle` routing for unknown cars:
  hatchback, coupe, midEngineCoupe, muscle/fastback, boxyCoupe, gtCoupe
  (gtMid when `enginePosition:'mid'`), roadster/convertible, openTub,
  classicFormula, formula, classic. Roster ids keep their authored cues.

### Distinct silhouettes per class/car
- Per-archetype station shaping (`ARCH_SHAPE`): nose width taper + tip
  drop, waist pinch, rear-haunch width at the rear axle, deck fall —
  pointed low nose/long deck (458, MP4 GT3, Elise), blunt tall hatch
  (Abarth), long-bonnet coupe (M3), flat-hood muscle + GT wing (GT-R),
  widebody GT3 (carbon arch flares + smooth painted haunches over both
  axles + big wing), boxy drift (box flares + ducktail + wing), classic
  (312T wide flat nose/tall airbox; generic classic fenders/running
  boards), formula (narrow monocoque, sidepods, fin, front/rear wings at
  data spans).
- Elise is now an open roadster: raked windscreen only, exposed seats,
  twin roll hoops + painted buttresses, tonneau deck — no roof/glass box,
  no floating shark-fin/roof stripe. KTM stays open carbon tub with
  cycle fenders, hoops and exposed front suspension.

### No black cabin box
- Glass: `0x0c141c @ 0.82` → blue-grey `0x33505f @ 0.55`, depthWrite off,
  renderOrder after interior.
- Painted A-pillars, thick C-pillars (hatch/boxy), slim B-pillars and
  beltline trim split the greenhouse into separate windows.
- Interior tub shrunk/lowered below the beltline; lighter interior/seat
  materials, accent seat inserts + bolsters, centre console. Seat-back
  height scales with cabin height (no seat tops through low GT3/Elise
  roofs — Elise bbox height 1.20 → 1.11 m vs data 1.12).

### Smooth shading
- Loft stations are Catmull-Rom subdivided (clamped to segment range, so
  no bulge past authored width/height) and cross-section profiles get a
  Chaikin corner-cut pass; indexed `computeVertexNormals` throughout.
- End caps use duplicated ring vertices: flat cap normals no longer smear
  into nose/tail shading.

### Wheel-arch placement
- Derived, not fixed: centre on the hub (axle z from wheelbase, hub
  height 0.985R matching carMesh squash), arch radius = tyre + 35–55 mm
  gap (front tighter than rear), flare x from the body's actual
  half-width at that axle interpolated from the loft stations, lip
  crowning ~0.65 tube proud of the fender; cavity disc tucked inboard of
  the tyre's outer face. Drift rivets follow the same surface.

## Verification (Node, vendor three via loader shim; no browser)
- `node --check src/world/carMeshParts.js` — OK.
- Probe building all 12 roster cars (`buildBody`): all build, brake/head
  light counts unchanged, arch flare/cavity 4/4 on closed cars.
  Cabin centre/length/width from the greenhouse bbox match data to
  ≤0.01 m on every closed car (e.g. Abarth 0.34/1.90/1.34 vs
  0.35/1.90/1.35; 458 −0.35/1.55/1.54 vs −0.35/1.55/1.55; SLS GT3
  0.54/1.45/1.39 vs 0.55/1.45/1.40). Elise windscreen width 1.27 vs 1.30
  (screen-only by design). Wing spans exact vs data (GT3 1.85, GT-R/drift
  1.45, formula 0.75, 312T 1.05); tyre widths exact vs data all 12.
  Bbox height vs `heightM`: within +0.03 m on roof cars (shark fin),
  +0.04…+0.09 m on wing cars (endplate/flap stack above the assumed
  assembly top), Elise 1.11 vs 1.12, SF15-T 1.00 vs 0.95.
  Arch flares sit exactly on axle z (e.g. GT3 ±1.25, hub y 0.34 at R 0.35).
- Synthetic defensive cars (nested cabin/wing, aliases, roadster/open
  bodyStyle, garbage fields, empty def): all build with sane clamped
  dims; hatch/roadster heights land on their `heightM`.
- Existing `qa/reviewers/chase-car/probe.mjs` (buildCarMesh integration):
  12 cars, calipers 4/4 on steer/wheel pivots, wheel spin sign −1.00 —
  no regression. (Its `steerWheelDeg=?` is a pre-existing probe field
  mismatch, untouched.)

## Gaps / notes for coordinator
- No visual/browser verification this round (RAM); silhouette/glass/arch
  changes are probe-verified geometrically only. Needs a screenshot pass
  (chase + side profile per class) when the flock allows.
- `frontOverhangM/rearOverhangM` and `track*M` are NOT consumed here:
  carMesh positions wheels at ±wheelbase/2 centred, so arches must stay
  centred to match the wheels. If carMesh adopts overhang/track axle
  placement, arches should follow via `dims.frontAxleZ/rearAxleZ`.
- KTM data says `wingType:'none'` with null span/height, but the builder
  still adds its authored rear wing (bbox height 1.26 vs data 1.20).
  Left as-is pending a data/identity call — removing it is a one-line
  gate on `dims.wing.type` if 'none' is authoritative.
- `wingHeightM` semantics assumed = top of wing assembly; if it meant
  main-element height, wings sit ~0.1 m low vs intent (spans exact).
- GLB path (`carModel.js`) untouched; if it is re-enabled it will not
  inherit any of this.
