# Round2 T1-A3 — car mesh assembly (src/world/carMesh.js only)

## Problem (from chase-car + car-select reports)
Every closed-body car used the single shared GLB: same mid-engine silhouette
under any label (Ferrari body under Abarth/Z4/E30), near-transparent
greenhouse from chase-above, huge black interior/cabin box in hero/showroom.

## Changes (assembly only; buildCarMesh/syncCarMesh API + userData contract kept)
1. **Per-car parts bodies by default.** GLB path is now explicit opt-in
   (`opts.useModel===true` or `carDef.useModel===true`, still never
   formula/312T/`noModel`). Default = `carMeshParts.buildBody` per-model
   silhouettes, so proportions/identity follow the selected car.
   `userData.bodySource` ('parts'|'model') + `userData.usedModel` added.
2. **Normalised dims threaded everywhere.** `dimsOf` accepts canonical
   `lengthM/widthM/wheelbaseM/wheelRadius` plus defensive aliases
   (`length/width/wheelbase/tyreRadius`), class-median fallbacks, clamps,
   wheelbase capped for real overhangs. The normalised def is passed to
   `buildBody`/`buildWheel`/`buildCockpit`/tyre-width maths, so body,
   arches, hub height (`wheelRadius*squash`) and track (outer sidewall =
   width/2 − class inset) always agree even if data dims are missing/aliased
   (parts fallbacks alone would have built a 4.5×1.9 body for every car).
   Axles at z=∓wheelbaseM/2 exactly (probe below).
3. **No black cabin overlay in exterior/showroom.** Cockpit interior is built
   only when `opts.cockpit===true` (game.js already passes that for the
   player only); menu/showroom/chase/AI/ghost cars carry no dash/seat boxes.
   Parts' own interior (seats/dash/wheel) remains visible through glass.
   `syncCarMesh` also honours optional `state.cameraMode/mode/camera`
   (cockpit visible only in 'cockpit') and `state.exterior/showroom` flags.
4. **Glasshouse sanity.** `sanitizeExterior` clamps greenhouse/glass opacity
   to 0.74–0.86, `depthWrite:false`, FrontSide, renderOrder 4, no shadow —
   reads as dark glass/roof from chase-above, interior still hinted.
   `cabinTub` slab flattened (scaleY×0.5, lowered 0.09m, top now below
   beltline) and interior parts cast no shadow.
5. **Livery/number plates per class.** Parts roundels/stripes/plates kept,
   normalised (renderOrder 5, depthWrite off, polygonOffset −2, no shadow).
   Assembly adds plates only when the builder left none (fallback/opt-in
   GLB): door roundels gt3/drift/classic/formula (+GT3 roof roundel for
   chase-above/TV), discreet rear WEB-AC plate for road, no road roundels.
   Number = explicit `opts.number` or deterministic model+paint seed.
   All original/procedural canvas art, generic WEB-AC text only.

## Verification (no browser, RAM-tight)
- `node --check src/world/carMesh.js` — OK.
- Node probe (vendor three, all 12 roster cars, `{number:7}`): every car
  `bodySource=parts`, `cockpit=false`, 4 wheels/2 steer pivots, glass
  opacity 0.82 where closed, cabinTub top 0.45–0.77m (below beltline).
  Axles match defs exactly, e.g. Abarth 3.66×1.75 wb2.30 axles z=∓1.15
  x=±0.73/0.74; Z4 GT3 4.51×2.01 wb2.50 z=∓1.25 x=±0.84/0.83; SF15-T
  4.99×1.80 wb3.30 z=∓1.65; E30 drift 4.35×1.68 wb2.57 z=∓1.28.
  BBox ≈ def + mirrors/aero (width +~0.26, length +~0.3), heights per model.
- Defensive probe: no-dims GT3 → class dims 4.56×2.01/2.62/0.35 built
  consistently; aliased road dims honoured; player `{cockpit:true}` builds
  cockpit+steering wheel, visible in cockpit cam, hidden in chase cam.

## Gaps / notes for coordinator
- Roundel/plate *textures* need canvas: counts are 0 in Node probe, present
  in browser via parts (assembly plates only fill gaps, no duplicates).
  Needs one browser screenshot pass (hero/showroom/chase-above GT3+drift+
  Abarth) when RAM allows — not run here per instructions.
- Callers wanting an interior must pass `cockpit:true` (player path does);
  `userData.steeringWheel/cockpit` are null otherwise (already possible
  before at low quality). Exterior steering wheel comes from parts interior.
- GLB remains available opt-in; if re-enabled per-model later, its
  greenhouse/interior will pass through the same sanitizer/plate fill.
- Rectangular GT number board / windshield banner (gap-liveries) still
  parts-team scope; assembly roundels + GT3 roof number cover identity now.
