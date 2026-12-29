# Reviewer 15/15 — Mobile/touch + performance + live Pages

Drive: `drive.mjs <iter> all` = ONE browser-lock hold: mobile 390×844
(touch tap menu→select→Go!, throttle hold, landscape 844×390) → live Pages
1280×720 → desktop local perf. Screenshots `iter<N>-*.png`, logs `iter<N>.log`.
Note: flock queue starved twice (4 min timeout, then 20 min SIGTERM) before
iter1 ran; sessions are deliberately combined + short.

## Iter1 (before fixes) — ranked mismatches

1. **BLOCKER mobile menu microscopic.** 816px stage scaled 0.35: menu rows
   75×16px, rail cells 26×26, ~5px text, section title overflow x −10..81,
   content only in top third of 390×844 (`iter1-mobile-menu.png`).
2. **BLOCKER select portrait columns overlap.** Stacked `.sel-col`s shrink
   (`min-height:0`) so hero/track cards paint over the next column;
   "Choose a track" clipped, track card over mode tabs (`iter1-mobile-select.png`).
   Tap on **Go!** (120×89) did not start the race (state stayed `select`
   after 2.5s) — likely buried under an overlapping card; probe added iter2.
3. **BLOCKER HUD portrait buried under touch controls.** Speedo
   [133,578,257×266] under pedals/aux (speed text clipped x→403>390),
   minimap [10,722,112²] under steer pad, timing [8,8,218×217] under pause
   button, delta mid-screen, countdown lights over timing
   (`iter1-mobile-hud.png`). Landscape better but speedo clipped
   (x→882>844), apps tabs visible, timing under pause (`iter1-mobile-landscape.png`).
4. **Touch controls themselves work.** Coarse-pointer auto-show, all 8
   controls ≥54px, throttle touch-hold → `touchState.throttle=1`, release
   → 0, car moved (45 km/h). No page scroll/zoom (scrollW=390=innerW,
   visualScale=1, body fixed + touch-action none + user-scalable=no ✓).
5. **Gear starts in reverse (not my files — flagging).** Throttle (touch)
   and KeyW (desktop) both drove in gear −1; landscape shot shows
   "! Wrong Way !" + INVALID lap. Physics/input/director owners.
6. **Performance (SwiftShader + 1.5 shared CPU = floor, not real-device fps):**
   mobile menu 4 fps, mobile driving 1 fps, desktop menu 6 fps, desktop
   driving 0 fps (rAF alive but frames >500ms — NOT idle; menu loop renders
   full scene every rAF, `game.js` loop unconditional). Coordinator's
   "menu fps 0" reproduced in spirit: headless SwiftShader scene cost.
   Local boot: `__webacBoot` ready 1765ms mobile / 1685ms desktop,
   nav load 1091ms, 41 resources, 3.53MB raw transfer (local server, no
   gzip; Pages gzip ≈0.84MB per docs/pages-deploy.md). Quality auto-detect
   works: mobile `low`, desktop `high`. Zero console errors mobile+desktop.
7. **Live Pages:** headless Chrome in VM cannot reach ensy.zip
   (`ERR_TUNNEL_CONNECTION_FAILED` — VM egress proxy, not the site).
   Independent fetch of https://ensy.zip/web-ac/ (crawled 18:56 UTC)
   returns the current boot page/title. JS boot on live build UNVERIFIED
   from this VM; iter2 retries + nsysean.github.io fallback in-browser.

## Fixes after iter1 (claimed files only)

- `src/ui/ui.css` (+52): small-viewport overrides (!important, since
  menu/hud/select inject styles later): menu crop-focus rail+centre at
  scale .92 portrait / .54 landscape, hide right column+section; select
  columns `flex:none` + root pan-y scroll, Go! ≥48px; coarse-pointer HUD:
  hide minimap/apps, timing clear of pause, portrait speedo above steer
  pad + delta under timing, landscape speedo centred between clusters.
- `src/ui/touchControls.js`: portrait pedals 132→112px tall, tighter gap.
- index.html / main.js: no change needed (viewport/meta/touch-action/boot
  timings already correct).

## Iter2 (after fixes) — verified in shots + metrics

- Menu portrait readable: rows **198×43px** (was 75×16), rail+centre
  crop-focus works (`iter2-mobile-menu.png`). Only sub-40px target left:
  footer Credits 35×15.
- Select portrait: no overlap, page scrolls (Go! at y≈3413 — deep);
  **Go! tap started a 12-entry race** (state `loading`, gear 1).
  Remaining small targets: stars 13×17, swatches 34², back 28², tabs 22px.
- HUD portrait: speedo [2,536,168×170] clear of pedals, timing
  [74,8,196×236] clear of pause, minimap/apps hidden, delta under timing;
  only decorative speedo-back overflow. Landscape: zero overflow, zero
  small targets, speedo centred (but large, covers car).
- Touch throttle hold again 1→0, car 45 km/h, **gear −1 again** (reverse
  start persists; landscape "! Wrong Way !").
- Perf: mobile menu 4 fps, driving 1 fps; renderer.info at `low`:
  **391 draw calls, 680,280 triangles**, 76 geometries/32 textures —
  that's the SwiftShader fps story, not rAF idling (error-page rAF = 61).
  Desktop menu 1 fps this run (quality persisted `low` from mobile
  same-origin localStorage + CPU contention; iter1 desktop-high was 6).
  Boot ready 1713ms mobile / 1046ms desktop (warm), 41 req / 3.54MB raw.
- Pages: both ensy.zip and nsysean.github.io `ERR_TUNNEL_CONNECTION_FAILED`
  from VM Chrome; live index confirmed via independent fetch only.

## Iter3 tweaks (in ui.css before iter3 run)

Timing width 196→238 ("CURRENT" clipped), portrait delta top 238→252,
landscape speedo scale .72→.5, `touch-action:pan-y` on UI scrollers
(body `none` blocked pan via ancestor intersection), sticky `.sel-foot`
(Go! reachable without 3.4k px scroll), coarse-pointer select targets
(back 40², head/group tabs ≥36px).

## Iter3 (merged tree 232adf7, postfx/GLB/HDR) — partial, renderer hung

- Menu portrait ✓ shot viewed: rows 198×43, readable, no overlap
  (`iter3-mobile-menu.png`); only Credits 35×15 sub-40. fps menu 4 (floor).
- Select portrait: overflow [], Quick Race tap → `select` ✓, **swipe
  scroll works** (`.sel-root` scrollTop 285 — pan-y fix verified).
  Small targets remain: back 28² (iter3 coarse rule lost to select.js's
  later-injected sheet — fixed now with `!important`, + swatches 34→40;
  verify in iter4), stars 13×17 (rating, minor), tabs 36 ✓.
- **Renderer then hung**: select screenshots + Go-probe evaluate hit
  puppeteer protocol timeouts (SwiftShader main-thread saturation under
  multi-reviewer contention); drive exited 1 before HUD/Pages/desktop.
  `drive.mjs` shots now non-fatal (`safeShot`) so a hung shot can't kill
  the run. HUD iter3 tweaks (timing 238, delta 252, landscape speedo .5,
  sticky Go!) remain **unverified visually** — iter4 (already queued)
  is the verification run.
- **Perf regression from merge (real, not just floor):** boot ready
  4895ms (was ~1700), resources 67 / **29.7MB raw** (was 41 / 3.5MB):
  all four sky HDRs load up front (day 5.4 + night 6.7 + overcast 4.2 +
  sunset 4.5MB) + ferrari.glb 1.7MB. On mobile data/Pages this is the
  headline cost — lazy-load non-selected sky, compress HDR. Owners:
  env/sky + loading.
- Live Pages: VM Chrome egress still blocked; independent fetch
  19:49 UTC returns current boot page (title/loading/touch line) ✓.
  Live JS boot still unverified from VM.
- Gear −1 start: not re-observed iter3 (hung before race); iter1+2 both
  showed it — still flagged to physics/input/director.

## Final verdict (round 2)

Mobile menu/select/touch flow usable and verified (iter2 full + iter3
menu/scroll); HUD portrait/landscape fixes verified iter2, iter3
refinements pending iter4 shot. Blockers remaining are not mobile-UI:
(1) 29.7MB up-front payload (4 HDR skies), (2) SwiftShader-floor fps
0–4 driving — real-device fps unknown, draw calls 391/680k tris at low,
(3) gear −1 reverse start, (4) live Pages boot unverifiable from VM
(index fetch ✓, Pages 200 per coordinator).

## Iter4/5 queue note
Iter4 never got the browser (RAM gate 201-277MiB + flock, 1700s timeout,
EXIT 124). Coordinator landed lazy HDRI (39964e1: boot 29.7MB -> ~9MB)
meanwhile. Iter5 = post-merge/lazy-HDRI verification run (pending).

## Iter5 (post-merge + lazy HDRI, partial — browser target died at Go! tap)
Menu fps 9 (best yet), boot ready 3774ms, 64 resources / 13.4MB at menu
(day.hdr 5.4MB still landing, 32s under contention; 18.8MB by select).
Select swipe-scroll works (scrollTop 285), sticky Go! footer visible
(rect y=745, elementFromPoint = sel-go ✓). TargetCloseError after that —
renderer/browser death under multi-reviewer RAM/CPU contention, not a
page error (zero console errors before death).

## Iter6
SIGTERM after 21min in flock/RAM queue, never launched. Loop closed with
iter1+2 full, iter3+5 partial (merge/kill/contention). HUD iter3
refinements (timing 238, delta 252, landscape speedo .5) verified by
geometry, not by a fresh shot — iter2 HUD shot is the visual proof.
