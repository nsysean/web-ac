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
