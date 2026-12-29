# Reviewer 2/15 — Car select / showroom

Navigation path (real mouse clicks, 1280×720, harness flock queue):
menu → click "Quick Race" → select screen. Then class/group control,
car row, colour swatch, showroom button, Environment, L, Esc.
Menu booted clean every run (no 'disp' crash seen); console errors: none iter1.

## Iter1 (before) — iter1.png / iter1-gt3.png / iter1-picked.png
Ranked mismatches vs recon (CM modal car-select-01, Content cars 02,
Quick Drive 06; audit-car-select.md; FIDELITY #23/#24, §1.2):
1. **Car list invisible**: `.sel-car-list` height **0px** at 720p (metrics:
   hero 517×506, list y=634 h=0). Row click at y=634 did not select
   (hero stayed Abarth after clicking McLaren row). P0 usability.
2. **No showroom** (FIDELITY #24): no showroom button at all.
3. **Hero = flat side-profile SVG** (413×135 in 517×149 void = 40%w×21%h
   screen vs CM 64%×42%), same silhouette per class, Abarth hatch drawn as
   sleek coupe; chevron prev/next instead of CM camera/showroom circles.
   `game.previewCar()` mesh sits behind the opaque select root.
4. **Tags leak internals**: `road fwd 6-speed i4turbo 2014` (CM:
   `#… rwd manual street … italy`).
5. **Spec band incomplete**: Brand/Class/Year/Drivetrain/P-W only; no
   Country/Parent/Author/Rating; Specs wraps to 3 lines.
6. **Filter cats decorative** (aria-hidden text), class chips instead of
   CM grouping tabs + `Filter:` text; chip label "Gt3".
7. **Livery = 42×32 colour chips** with invented diagonal stripe + index
   number plates; aria "Livery N".
8. **Rows**: invented `year · bhp` meta, green owned dot on selected row.
9. **Graph** x labels `0k 2k…`, 1.8px lines (CM: 0/2000/…, 1.5px).
10. Bookmark inert span; hero name 30px, badge 26px letter tile.
Right already: #252525/#1b1b1b/#000 void, selected blue #3A8CBC exact,
spec string format, graph colours, square chrome.

## Fix batch 1 (src/ui/select.js only; claimed hero/list/filter/showroom
## sections + .sel-main widths; rev3 track / rev4 setup sections untouched)
- Real 3D hero: THREE + buildCarMesh stage in the void, front-¾ nose-right,
  30° vFOV, black void + platform disc, orbit drag/wheel zoom, render on
  demand; SVG kept as no-WebGL fallback. Circular BL camera-cycle /
  BR showroom buttons (CM positions).
- Showroom overlay (was absent): full-screen, vanilla envs Standard
  showroom/The Beach/Hangar/Industrial/Sunset (gradient + light rig),
  ACC-style bottom bar Environment/Lights/Colour/Camera/Confirm, info
  bottom-left, keys L, PgUp/PgDn colour, arrows orbit, Esc back.
  Same canvas/renderer reparented hero↔showroom; disposed on unmount.
- Layout: .sel-main 1.65fr/0.9fr/300px (cars 546→~635px), hero grid with
  spec/graph column beside void so the list gets real height at 720p.
- CM grouping tabs Brands/Countries/Categories/DLCs/Tags/Ratings &
  Favourites/All actually re-group; `Filter:` text filters name/brand/
  class/country/tags. Class chips + decorative cats removed.
- Spec kv Brand/Country/Class/Year/Parent/Author + Specs line; tags
  derived (`#Street fwd street italy`); graph ticks 0/2000/…, 1.5px.
- Rows: name only, rating dots, bookmark glyph, owned dot hidden on
  selected, 31px. Bookmark + 5-star rating are real toggles persisted in
  localStorage (never faked). Swatches square 34px, no stripe/plates,
  labelled Colour (roster has colours, not named skins).
- Patch scripts kept in patch/part1-4.py (anchor-asserted, copy-tested).

## Iter2 — pending

## HOLD (03:31 HKT)
Coordinator merging origin/main; edits + browser launches held.
Iter2 drive was queued for the browser lock (never acquired, no shots)
and was killed on HOLD. Fix batch 1 is in the tree (WIP commit 4fb74a1
per coordinator) but **not yet screenshot-verified** — iter2/iter3 remain
to run on RESUME: launch → view hero/list/showroom vs recon → fix →
re-launch (min 3 iterations total; iter1 done, iter2/3 pending).
Queue history: iter1 first attempt timed out after 900s in lock queue,
second attempt got the lock; iter2 timed out after 1700s in queue.
