# Reviewer 10/15 (replacement) — Chase cam + car exterior / liveries / wheels

Recon: `recon/FIDELITY.md` Top-30 #13/#23/#24/#26, §3/§10; `recon/cars/gap-liveries-colours.md`,
`preview-liveries-deep.md`, `cockpit-dash-deep.md` §1 (wheel travel), `images/cars/*`.
Harness: `qa/reviewers/chase-car/drive.mjs` (Practice→Go! real clicks; stationary steer,
look-back B, W speed, D steer, S brake, L headlights, C cycle chaseFar/cockpit/hood/
bumper/tv/chase, chaseFar at speed; probes cameraMode/FOV/speed/steer/wheel rotations).
Claims: `src/world/carMesh.js`, `src/world/carMeshParts.js`, `src/core/cameras.js`
(non-cockpit; shared rev9), `src/core/cameraEffects.js` (renewed 02:56 HKT).

Note: predecessor left only `drive.mjs` (no shots/report) before restart drain ~02:52.

## Code audit (pre-visual, verified by Node probe with vendor three)

Node probe building all 12 cars (`buildCarMesh(def, colors[0], {number:7})` + one
`syncCarMesh` step at 72 km/h, steer 0.3, brake 1):

- Wheel spin sign correct: rotation.x delta −1.0 rad for spin 60 rad/s × 1/60 s
  (nose −Z ⇒ forward roll decreases rotation.x). Ackermann steer pivots differ
  L/R (−0.283/−0.32 rad at 0.3 rad steer). Brake emissive rises 0.22→1.56 in one
  frame-step (fast attack works).
- **BUG: brake calipers spin with the wheels** — all 4 calipers are children of the
  spinning wheel group (`carMeshParts.js buildWheel`), so the gold caliper orbits
  the hub. Real calipers are fixed to the upright. Confirmed 4/4 per car, all 12 cars.
- **BUG: number roundels** (recon gap-liveries §1) — `roundel()` calls
  `makeLiveryTexture(carDef, colorHex)` with no number ⇒ deterministic hash of model
  id only: every same-model car on a grid shares a number. If a caller passes
  `opts.number`, `carMesh.js` pastes a *second* generic decal plane over the door
  (duplicate/z-fight) and adds roundels to road cars that should have none.
  `game.js` never passes a number, so the duplicate path is latent, the shared
  number is live.
- **Brand/model text plates on the exterior** (`makeLiveryTexture` plate +
  `brandPlate`): manufacturer/model names rendered on doors/wing/rear. Task rule is
  original assets / no logos — replace with generic WEB-AC/class plate.
- **Steering-wheel visual travel wrong 4/5 classes** vs recon cockpit-dash §1:
  road 420 vs 450, formula 150 vs 135, classic 200 vs 270, drift 300 vs 450
  (GT3 270 ✓); ratio clamp 12 also caps road at 372° at full lock.
- Paint is one finish for every colour (metalness .15/rough .32/clearcoat .7):
  silver/grey metallics and pearl whites read flat solid (gap-liveries §1).
- `mSide` decal stripes are hard-coded light-blue/navy/red regardless of base
  paint — on blue/red bases one stripe vanishes (gap-liveries §2.5/2.10).
- Cockpit builder still throws in Node probe (`disp`/`switchRow` not defined,
  rev9's fix not landed at probe time) ⇒ fallback cockpit; not rev10's file,
  flagged only. Chase/hood/bumper/TV judged independently.
- FIDELITY #23/#24 partly stale: procedural stripes/roundels DO exist now
  (gap-liveries §1 is the accurate source); showroom is rev2's area.

## Iter 1 — before
<!-- filled from drive run -->

## Fixes
<!-- filled -->

## Iter 2 / Iter 3
<!-- filled -->

## HOLD (03:31 HKT, coordinator merge)
Coordinator merging Sean's origin/main into local main; WIP committed `4fb74a1`.
Edits + browser launches held until RESUME. Queued iter1 drive killed on hold
(it had not acquired the flock: first attempt timed out at 600 s in queue,
second was still queued ~03:31; RAM available dipped to ~130–350 MiB).
No source edits made by rev10 yet; fixes are prepared unapplied in
`apply-fixes.py` and MUST be re-validated against merged main before applying
(Sean's realism/visual commits may touch carMesh/carMeshParts/cameras).
On RESUME: re-check CLAIMS/mtimes/git diff, re-run Node probe, then iter1
drive (before) → apply/adapt fixes → iter2 (GT3) → iter3 (formula/drift or
regression), viewing every shot vs recon.

## Round 2 (merged 232adf7, Sean GLB/postfx baseline) — re-probe 03:43 HKT
Claimed CLAIMS R2 lines (carMesh/carMeshParts/cameras/cameraEffects + carModel).
Node probe (`probe.mjs`, all 12 cars, procedural path — no GLB in Node) confirmed
pre-fix: calipers 4/4 parented to spinning `wheelFront/wheelRear` every car;
steering-wheel travel at full lock road 352–420° (per-car lock + ratio cap 12),
GT3 270 ✓, formula 150, classic 200, drift 300; paint m0.24–0.30/r0.24–0.28/cc1
for every colour (Sean gloss, no finish differentiation).
Sean changes adapted to: (1) GLB body path (`carModel.js`, all closed-body cars;
formula/312T procedural) — GLB `brake` mesh is disc-only (`metal_gray`, parsed
ferrari.glb node/material table), no caliper mesh, so caliper-spin is procedural
only; but GLB paint was single-finish m0.35/r0.28 and GLB roundels only when
`opts.number` passed — game.js never passes it, so GLB GT3/drift had NO door
roundels live. (2) Duplicate-decal branch gained `!body.usedModel` gate.
(3) Wheel pivot indentation changed (apply script adapted).

## Iter 1 — before (attempted, flock/RAM blocked)
Two harness attempts queued 420 s + 1800 s, both timed out on flock/RAM gate
(MemAvailable 150–350 MiB, ~15 reviewers queueing) — NO iter1 shots captured,
browser never launched by rev10 (nothing to close). Before-evidence used instead:
Node probe above + existing reviewer shots viewed vs recon: mobile-pages
iter2-desktop-driving (chase Abarth, plain rear, no plate/roundel visible),
cockpit iter1-formula-grid (SF15-T nose, tiny plate text), car-select
iter1-gt3. Recon viewed: gt-bmw-m4-gt3-acc (rectangular door number board +
big wing), formula-modern-sf15t, livery-deep-bmw-e30m3.

## Fixes applied (apply-fixes.py, adapted; one indentation assert mid-run,
## remainder applied manually + script corrected)
1. Caliper reparented to steer/wheel pivot (steers, never spins); pivot named.
2. Racing number seeded by model+paint (per-skin); explicit number threaded
   buildBody→roundel (8 call sites); duplicate generic decal branch removed.
3. Manufacturer/model exterior plates → generic `WEB-AC <CLASS>` (livery plate
   + brandPlate). No logos.
4. Steering travel per recon cockpit-dash §1: road 450, GT3 270, formula 135,
   classic 270, drift 450; ratio cap 12→16 so road reaches 450 at full lock.
5. Paint finish by colour family (`paintFinish`, exported; used by procedural
   + GLB paint): silver/grey metallic m0.85/r0.30/cc0.7, pearl white
   iridescence 0.35, satin black r0.38, saturated solid keeps Sean gloss
   m0.27/r0.26/cc1.0/ccR0.04.
6. mSide stripes: contrast backing band when paint near a stripe colour.
7. GLB race classes (gt3/drift/formula/classic) get door roundels without
   explicit number; road GLB stays plain.
Node verify post-fix (probe.mjs): calipers 4/4 parent `steerPivot,wheelPivot`
all 12 cars; steering 450/270/135/270/450 by class; wheel spin sign unchanged
(rx −1.00); paintFinish samples: #c0c4cc/#8a8d93 metallic, #f2f2f2 pearl,
#101216 satin, #d40000/#0033a0 solid. Syntax check carMesh/carMeshParts/
carModel OK. Roundel/plate counts are 0 in Node (canvas unavailable) — visual
count pending browser iter2/3 probe.

## Iter 2 — GT3 (bmw-z4-gt3, #f4f6f8) VIEWED
First attempt: real car-row click `Z4 GT3` returned null (row not visible in
select list — rev2 area), default Abarth loaded, screenshot protocol timeout.
Retry with safeShot + startRace API fallback after real Practice click:
8 shots (select, steer-stationary, lookback, speed, brake, cam cycle;
chase-stationary shot timed out), errors none, browser closed.
Probe every shot: roundels=2 (NEW — GLB GT3 previously none), brandPlates=0,
calipers=0 (GLB disc-only, expected), paint m0.10/r0.26/cc1/irid0.35 (pearl
white ✓), cam chase FOV56, hood 58.5, bumper 61 (labels shifted one step:
C cycle chase→cockpit→hood→bumper→chaseFar).
Viewed vs recon gt-bmw-m4-gt3-acc: door roundel "68" + mSide stripes + tiny
WEB-AC GT3 plate visible in lookback/speed; chase rear wing + diffuser +
round taillights read GT3-ish. MISMATCHES remaining (Sean GLB baseline, not
rev10 fix list): same Ferrari-GLB silhouette for every closed car (mid-engine
supercar, not Z4 front-engine coupe), greenhouse renders near-transparent/
open-top from chase-above (interior + steering wheel visible, no roof/glass
read), roundel is circular not rectangular GT number board, no windshield
banner/roof number. Speed only 7–9 km/h after 4.5 s W (SwiftShader time
dilation; physics rev13 area). Hood/bumper shots show grass/sky because car
had rotated at standstill steer — camera positions themselves plausible.

## Iter 3 — formula + drift
Formula (ferrari-sf15-t): browser target closed at first chase screenshot
(renderer crash/OOM under SwiftShader, same failure STATUS.md noted) — no
formula shots; procedural formula verified by Node probe instead (calipers
on pivots, steering 135°, solid red paint). Browser process exited/closed.
Drift (bmw-m3-e30-drift, #f2f3f0): 8 shots, errors none, closed. Probe:
roundels=2, brandPlates=0, paint pearl irid0.35, steer −0.68 rad stationary.
Viewed lookback/speed vs recon livery-deep-bmw-e30m3: roundel "4" + stripes
visible, big rear wing; same GLB-silhouette/greenhouse mismatch as GT3
(E30 boxy coupe not represented by GLB). Chase cam framing/FOV consistent.

## Verify / final
- Tests: `node --test tests/physics.test.js tests/timing.test.js
  tests/smoke.test.js` = 38/38 pass post-fix.
- Node probe post-fix: calipers steerPivot/wheelPivot 12/12 cars, steering
  450/270/135/270/450, paintFinish families as above.
- Browser probes iter2+iter3drift: roundels 2/2 race cars, brandPlates 0,
  pearl paint live, no console errors.
- Files changed: src/world/carMesh.js, src/world/carMeshParts.js,
  src/world/carModel.js; qa/reviewers/chase-car/{REPORT.md,apply-fixes.py,
  drive-short.mjs,probe.mjs,iter2*.png,iter3drift*.png,iter*.log};
  CLAIMS R2 lines. No git.
- Open: iter1 before-shots never captured (flock/RAM, 37 min queue);
  formula browser shot crashed; GLB one-silhouette + transparent greenhouse
  is the big remaining exterior mismatch vs recon (coordinator/Sean baseline
  decision); rectangular GT number board + roof/windshield numbers missing
  (gap-liveries §1).
