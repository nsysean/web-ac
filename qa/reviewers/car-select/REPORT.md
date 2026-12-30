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

## Round 2 (merged 232adf7 + Sean GLB/postfx baseline)
Queue: iter2 attempt1 timed out 1500s in flock queue; attempt2 hit harness
30m lock timeout; attempt3 killed by runtime restart while queued; attempt4
acquired after ~62m. Fixes below were applied during queue waits on static/
proxy evidence (chase-car iter2-select.png / iter3-select.png, same screen)
so the iter2 shot already includes them; each is labelled as such.
- SVG double-draw: alpha hero canvas sat over the SVG silhouette (both cars
  visible). syncStage now hides .sel-hero-svg only when a real mesh mounted
  (fallback kept on WebGL/mesh failure). Iter2 metrics: svgVisible=false,
  heroCanvas 349x187.
- Hero framing vs CM (car ~62% hero w, black void, floor #0D1114): floor disc
  was a bright blue-white ellipse (r4.4, roughness .32, metalness .25) and car
  ~51%w from above. Now r3.5, #0d1114, roughness .88/metalness 0, dist
  7.6->6.3 (showroom 8.8->7.3), preset el .24->.16. Iter2 shot: car ~61%w,
  front-3/4 nose-right, dark platform. Cabin still a black box (carMesh,
  rev10 scope, not select.js).
- Tags dedupe: `#Street fwd street italy` -> `#Street fwd manual italy`.
- Filter row wrapped to 2 lines eating list height: input 128->84px, tab
  gap/font tightened; iter2 shot shows tabs+Filter on one line.
- List height: hero void clamp 30vh->26vh and power graph capped 88px
  (spec column, not void, drove hero height). Iter2 metrics: carList
  y479 h143 (iter1 h=0), 12 rows, selected 31px rgb(58,140,188)=#3A8CBC,
  4 rows visible in shot, groupTabs exact CM set, kv Brand/Country/Class/
  Year/Parent/Author, tags as above, swatches 4x34px square.
- Iter2 drive then died: Page.captureScreenshot protocol timeout on the
  post-Brands shot (SwiftShader/RAM stall; menu+select shots landed).
  Drive hardened with safeShot retry for iter3; showroom/env/L/Esc still
  to verify in iter3 (never yet screenshot-verified).
Remaining vs recon: combined 3-col layout (hero void 349px=27%w vs CM modal
64%w; deliberate Quick Drive fusion, tracks/setup share screen), 4 colour
swatches vs CM 19 skin icons (roster has colours, no named skins), Specs
wraps 3 lines in narrow spec column, unrated stars read white-grey.

## Iter3/4 — showroom (drive-showroom.mjs, lean: no menu/select shots)
Screenshot protocol timeouts recur after ~2 captures/session (SwiftShader
wedge; page JS/evaluate stays responsive, CDP capture + later key dispatch
hang 180s). Iter3 full drive: menu+select shots landed (iter3.png = iter2
state), gt3/picked shots timed out, killed to release lock. Lean showroom
drive then verified, iter3-showroom.png viewed vs recon deep-01/ACC §5:
- Full-screen showroom opens from hero BR button; crumb
  `SHOWROOM / STANDARD SHOWROOM`, bottom-left name/class/year/country/bhp/kg,
  hint line, ACC bar Environment/Lights/Colour/Camera/Confirm. Car
  front-3/4 nose-right on platform disc.
- Environment cycle labels exact vanilla set: Standard showroom, The Beach,
  Hangar, Industrial, Sunset (DOM-verified; env screenshot timed out).
- L toggles lights: aria-pressed=true after KeyL (DOM-verified).
- Esc via CDP keyboard timed out twice (dispatchKeyEvent, renderer wedge
  after screenshot) — see iter4-esc.log for dispatched-event check.
Fixes from iter3 shot: platform disc was a bright ellipse filling frame
width, car ~44%w (ACC ~52%): disc r3.5->3.0, floor #0d1114->#070a0e,
showroom dist 7.3->6.6. Iter4-showroom.png: car ~49%w, platform darker.
NOT select.js: hero/showroom body is a Ferrari 458 GLB under an Abarth label
with a huge black interior box — assets/models has only ferrari.glb and
carMesh uses it for every closed-body car (Sean GLB baseline / rev10
carMesh+cockpit scope). Select-side stage, framing and chrome are correct;
per-car body identity is not.
- Esc final check (drive-esc.mjs, dispatched KeyboardEvent, no screenshots)
  queued 84m in flock and was killed by runtime restart before acquiring;
  Esc close therefore remains NOT live-verified (handler is the same
  onKeydown path as L, which verified; closeShowroom is the Confirm path).
  Re-run drive-esc.mjs when lock is free to close this out.
Verdict round2: select hero/list/filter/kv/tags/swatches and showroom
open/env(5)/L verified by screenshot+DOM on merged tree; Esc unverified
(queue), env/lights screenshots timed out (DOM verified), per-car body
identity wrong due single ferrari.glb (rev10/Sean), combined-layout hero
width and 4-swatch strip remain deliberate/data deviations vs CM modal.
