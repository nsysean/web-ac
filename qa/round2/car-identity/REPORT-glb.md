# Round2 T1-A4 — GLB gating (carModel.js only)

Scope honoured: edited only `src/world/carModel.js` + this report. No git,
no browser (RAM), no new assets (existing ferrari.glb only).

## Problem (qa/reviewers/car-select/REPORT.md)
Hero/showroom body was a Ferrari 458 GLB under an Abarth label with a huge
black interior box: `assets/models/` has only `ferrari.glb` and carMesh
used it for every closed-body car (`useModelPath = class !== 'formula'
&& id !== 'ferrari-312t' && !noModel`).

## Roster check (src/data/cars.js, 12 cars)
GT3 trio is BMW Z4 / McLaren MP4-12C / Mercedes SLS AMG — **no Ferrari
GT3 in the roster**. So per task rule the GLB is 458-only today; the gate
also admits a future closed-body Ferrari GT3 so adding one needs no
carModel change.

## Changes (src/world/carModel.js)
1. **Identity gate in the export** — new exported
   `carModelAppliesTo(carDef)`, enforced as the first line of
   `buildCarFromModel` (before touching the GLB loader). True only for:
   - `id === 'ferrari-458-italia'`, or
   - closed-body Ferrari GT3 (`class 'gt3'` + Ferrari brand/id; none in
     roster today), or
   - id-less defs explicitly named Ferrari + 458 (previews/tests).
   Formula/classic/drift (SF15-T, 312T, E30 drift), `noModel`, and every
   other car return `null` → carMesh's existing fallback builds them
   procedurally. **No carMesh.js change is required** — its broad
   `useModelPath` can no longer mislabel a car because the export itself
   refuses. Optional one-liner for the carMesh owner if they want the
   check visible at the call site:
   `const useModelPath = carModel.carModelAppliesTo?.(carDef) ?? false;`
2. **Interior black box stripped** — `stripInteriorShells()` runs on the
   clone before scale/centre/ground maths. GLB inspection (JSON chunk):
   merged meshes `interior_dark` (4.485m long × 2.238m wide) and
   `interior_light` (4.482 × 1.796) span ~99% of the car's 4.52m length;
   opaque behind the glass they are the black cabin box. A mesh is hidden
   only if it has an interior material/name AND spans >70% of model length
   AND width, so seats/dash/carpet/steering column/wheel nuts (small,
   interior-material) stay, and scattered exterior merged meshes
   (plastic/metal/chrome/glass, similar spans, non-interior) are untouched.
   Hidden shells are flagged `__hiddenInteriorShell`, noShadow, and
   `boxBounds` now skips invisible meshes (replacing `Box3.setFromObject`,
   which counts hidden geometry) so they cannot skew scale/centre/roof.
   Count exposed as `group.userData.__hiddenInteriorShells` for QA.
3. **Glass less black** — opacity 0.8 → 0.62, colour 0x0c141c → 0x16222e,
   so the (now shell-free) cabin reads through the greenhouse instead of
   a solid black box.
4. **Scale/ground kept + guarded** — existing normalisation retained:
   uniform scale to `carDef.lengthM`, mild clamped x-correction so tyre
   outer width matches `widthM`, x/z centred, tyre bottoms exactly y=0.
   For the 458 (4.53 × 1.94m vs model ~4.53m / ~1.91m tyre width):
   s ≈ 1.00, xExtra ≈ 1.02, roof ≈ 1.24m — no visible distortion.
   Added plausibility guards: non-finite/implausible model bounds or
   scaled height outside 0.5–2.2m → return null (procedural fallback).
   `group.userData.__carModel = 'ferrari-458-glb'` + `__modelDims` set
   for QA introspection.
5. **Fallback on load failure** — unchanged and now also gate-first:
   loader missing/throwing, wheel nodes missing, wheel extraction
   failure, or any build exception → `null` → procedural body. Non-458
   cars never touch the loader at all.

## Verification (no browser, RAM-tight)
- `node --check src/world/carModel.js` → OK.
- Gate exercised by extracting `carModelAppliesTo` from the edited file
  and running it in node against all 12 roster entries parsed from
  cars.js: exactly one `true` — `ferrari-458-italia`. Abarth, M3, GT-R,
  all three GT3s, SF15-T, 312T, E30 drift, Elise, X-Bow → `false`.
  Edge cases: future `ferrari-488-gt3` → true; id-less Ferrari 458 →
  true; id-less non-458 Ferrari road car → false; 458 + `noModel` →
  false; null → false.
- GLB bounds quoted above read directly from ferrari.glb's JSON chunk
  (accessor min/max + node names/materials), not assumed.

## Gaps / not verified
- **No screenshot verification** (browser held / RAM): 458 hero/showroom
  should be re-shot to confirm the cabin no longer reads as a black box
  and that hiding the interior shells didn't remove visible exterior trim
  (the shells are merged-by-material; if some arch-liner/underbody trim
  was in them, it is now hidden — check wheel arches and sill area).
- carMesh still adds the procedural cockpit on top of the GLB interior
  for the 458 (teammate's file). If the cabin still looks boxy in the
  re-shot, that duplicate cockpit — not the GLB — is the next suspect;
  it is needed for the cockpit camera, so any fix is a visibility rule
  in carMesh, out of this task's edit scope.
- GT3 aero add-ons in carModel (`addAero`) are now reachable only by a
  future Ferrari GT3; drift aero path is dead via the gate (kept, harmless).
