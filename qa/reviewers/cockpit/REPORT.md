# Reviewer 9/15 — Cockpit view + dash

Recon: `recon/cars/cockpit-dash-deep.md` (§1 seat/FOV, §3–7 per class, §9 mirrors),
`recon/cars/interiors-cockpits-liveries.md`, FIDELITY §3/§10, Top-30 #13/#26.
Harness: `qa/reviewers/cockpit/drive.mjs` (Practice→Go! real clicks, C-cycle to
cockpit, W/A/D driving, per-class `startRace` for other cars).
Claims: `src/world/cockpit.js`, `src/core/cameras.js` (_cockpit only, shared rev10),
`src/core/game.js` one line (setCarClass at race build).

## Prime suspect — CONFIRMED (pre-merge 18a927b): buildCockpit threw for every class

`cockpit.js` called five never-defined identifiers: `switchRow`, `vent`,
`buildDial`, `needles`, `disp`. Node probe (vendor three), re-verified by
replacement reviewer on original file:

```
road THROW disp is not defined      gt3 THROW switchRow is not defined
formula THROW needles is not defined classic THROW needles is not defined
drift THROW disp is not defined
```

`carMesh.js` catches it (`console.warn('[carMesh] buildCockpit failed, using
fallback')`) and substitutes `fallbackCockpit` (dark slab, torus wheel, blank
rectangle — identical all classes, no dials/TFT/LEDs/mirrors/cage/halo), so the
~1100-line per-class interior never rendered. Not crash-to-menu: warn only.
Second bug: dash branch scrambled (`if road/drift passenger else if gt3 dash
else road-dash`) — road/drift got no dash, formula/classic fell into road dash.

## Iter 1 — before (fallback, pre-merge code in page)

Shots: `iter1-road-{grid,drive,steerL,steerR}.png`,
`iter1-formula-{grid,drive,steerL}.png` (road+formula only; first 5-class
attempt timed out 900 s in flock queue, re-queued shorter).
Viewed vs recon:
- Road: featureless black slab lower ~35%, plain torus wheel top arc, NO
  dials/LCD/mirrors/A-pillars/headliner — vs recon §6 twin dials + centre LCD,
  mirrors 1/87% x, A-pillars ~10/90%.
- Formula: NO halo/butterfly wheel/LCD/LEDs/mirrors; eye left of centreline so
  nose right-of-centre, tyres asymmetric — vs recon §4 centreline, halo strut
  x=50%, wheel LCD 43,60,14,13, mirrors 4/88%.

Ranked mismatches:
1. BLOCKER buildCockpit throws all classes → fallback interior.
2. HIGH single eye (-0.36,1.12,0.15) all classes; recon §1 formula 0/0.85,
   classic 0/0.95, GT3 -0.35/1.05, road -0.38/1.10, drift -0.38/1.05; gaze
   pitch 5/4/2/3/5° vs shipped ~1°.
3. HIGH no per-class dash/wheel/mirrors/cage/halo (consequence of 1).
4. MED FOV 70 vertical vs AC 56 (#13) — settings.js is rev5's, not touched.
5. MED wheel travel (carMesh CLASS_TUNE, rev10): road ±420 (recon 450),
   drift ±300 (450), formula ±150 (135), classic ±200 (270), GT3 ±270 ✓.
6. LOW no glance/virtual mirror/seat adjust (#26) — out of scope.

## HOLD / merge note (03:31 HKT)

Coordinator merged Sean's origin/main mid-iter1 (WIP 4fb74a1, merge 49f0b22).
Post-merge `cockpit.js` NOW defines disp/needles/buildDial/vent/switchRow,
unscrambles dash (formula cowl, classic wood dash, GT3 slab, road/drift dash),
physical materials. Node re-probe on merged tree — **no longer throws**:

```
road OK 203 meshes leds 0 | gt3 OK 162 leds 12 | formula OK 136 leds 15
classic OK 175 leds 1 | drift OK 227 leds 1   (eye still -0.36,1.12,0.15 all)
```

LED counts = recon §3–7. Remaining gaps to verify/fix after RESUME (iter2/3):
- Eye/driver still single (-0.36,1.12); seat/wheel/column/pedals/cluster at
  x=-0.36, wheel y=0.95. Formula/classic must centre + lower. Patch prepared
  pre-merge (validated on copy: all classes build, LEDs 0/12/15/1/1) needs
  rebase: per-class COCKPIT_EYES + driverX/wheelY in cockpit.js, mirror table
  + setCarClass() + pitch in cameras.js _cockpit, one-line game.js wire after
  _buildRace(cfg).
- Classic merged dash: speedo + full-width wood (recon §5 centre tach, no
  speedo, crackle) — judge in iter2, fix if reads wrong.
- Formula merged disp dash-mounted x=-0.36 (recon in-wheel LCD) — check iter2.
- Dial faces: plain + tick boxes, no numbers/redline arc (recon §2) — iter2.

## Iter 2 / 3 — pending RESUME
Apply rebased eye/driver patch, drive all 5 classes (grid+drive+steer),
view vs recon %screen, fix framing, re-drive iter3, console clean check, tests.

Iter1 session closed cleanly (exit 0, flock released). Log caveats: in-page
probe confirms all-5 throw (disp/switchRow/needles); `errors: []`,
`warnings: []` (fallback warn not captured — silent in console capture);
road `cameraMode` read "chase" though shot footer says COCKPIT CAM (stale
getter vs rig mode — verify in iter2); W-hold produced speedKmh 0 / gear -1
(road) and 0 (formula) — countdown/launch not cleared in SwiftShader time,
so iter1 steer shots show wheel at rest, not driving. Iter2 drive must wait
out countdown and assert speed > 0 before steer shots.

## Round 3 (09:38 HKT wrap-up) — root cause found: NO cockpit at quality=low

Before: `qa/reviewers/perf5-cockpit.png` (Abarth, eye over white GLB bodywork,
dash/wheel barely visible) + iter1 fallback shots above.
Drive: `qa/reviewers/cockpit/drive2.mjs <iter> [class...]` (startRace per
class, C-cycle to cockpit, grid shot, safeShot x3, in-page cockpit probe).

### Iterations
- iter2: flock queue timeout x2 (600s, 2400s), no shots — 15+ reviewers
  polling one browser lock; holder `sleep 1800` also expires mid-session.
- iter3 (`iter3-{road,gt3,formula,classic}-grid.png`, errors [], warnings []):
  added forward-interior depth-priority in cockpit.js (renderOrder 1000+z,
  depthTest off only when camera at eye) + road eye 1.10->1.04, GT3
  1.05->1.00, pitch +1. Result: still GLB shell only (road white bodywork,
  GT3 GLB wheel, formula/classic black slab, no halo/dash/wheel).
- iter4 (`iter4-*-grid.png`, errors []): restricted depth-priority to
  authored z<-0.25 (seat/floor behind eye must not paint over dash).
  Result: near-identical to iter3 — interior still absent.
- iter5 (`iter5-{road,formula}-grid.png`, errors []): in-page probe
  `ckInfo: null` both classes — **no `cockpit` group in scene at all**.
  Root cause: VM auto-detects quality=low (`detectQuality`: cores<=4,
  game.js) and `carMesh.js` builds cockpit only `if (quality !== 'low' ||
  opts.cockpit)`. So perf5/iter3/4 shots show the GLB shell's own interior,
  not buildCockpit output. Low-quality users get no procedural cockpit in
  any class — outside rev9 claimed files, coordinator/rev10 fix: pass
  `opts.cockpit:true` for the player car in game.js buildCarMesh call, or
  drop the low gate in carMesh.js.
- iter6 (`iter6-*-grid.png`, errors []): drive2 forces shipped-default
  `settings.quality='medium'` before startRace. Cockpit exists: road 204
  meshes/0 LEDs, GT3 164/12, formula 137/15, classic 173/1, camDist 0,
  mode=cockpit, fov 56 all classes. Interior now renders over GLB shell
  (depth-priority works), formula in-wheel LCD + 15 LEDs + halo strut x=50%
  ✓, classic centre tach + wood wheel ✓, road twin dials + NAV ✓, GT3
  yoke/TFT ✓. But framing far too close vs recon %screen: wheel centre
  y~45% (recon road 74 / GT3 77 / formula 75 / classic 71), dash top
  y~18-25% (recon ~46-52), white pedal slabs visible bottom centre.
- iter7: eye pulled up/back in both COCKPIT_EYES tables (road
  -0.38,1.18,0.50 pitch4; GT3 -0.35,1.14,0.50 pitch4; formula
  0,1.02,0.55 pitch1; classic 0,1.08,0.50 pitch2; drift -0.38,1.14,0.50
  pitch4) + forward depth-priority excludes y<=0.60 (pedals/footwell).
  Shots/log: `iter7-*-grid.png` / `iter7-r3.log` (see final addendum).

### Files changed (claimed only, no git by reviewer)
- `src/world/cockpit.js`: COCKPIT_EYES sync + depth-priority traverse at
  end of buildCockpit (forward z<-0.25, y>0.60; external cams untouched).
- `src/core/cameras.js`: COCKPIT_EYES + pitch sync (cockpit section only).
- `qa/reviewers/cockpit/drive2.mjs`, this REPORT, CLAIMS.md line.

### Remaining gaps ranked
1. BLOCKER (not rev9 files): quality=low => no cockpit build (above).
   Until fixed, cockpit view on low = GLB shell interior / black slab.
2. HIGH framing still to verify at iter7 eye; if wheel centre still
   >10% above recon box, next lever is wheelY/dash lowering in
   cockpit.js, not more eye raise (eye already above GLB roofline on
   short road cars; depth-priority masks it, hood reads as bonnet).
3. MED road centre LCD hidden behind wheel hub at grid; GT3 TFT dark in
   countdown shot; dial faces plain ticks, no numbers/redline arc (§2).
4. MED mirrors: formula mirrors ~18/82% x vs recon 4/88; road/GT3
   interior mirror large/speckled top-right.
5. LOW no glance/virtual mirror/seat adjust (FIDELITY #26); wheel travel
   road/drift/formula/classic vs recon (carMesh CLASS_TUNE, rev10).
Console: errors [] and warnings [] in iter3/4/5/6 sessions.

### Iter7 addendum (final, viewed)
`iter7-{road,gt3,formula,classic}-grid.png`, errors [], mode=cockpit,
fov 56, camDist 0, LEDs 0/12/15/1. Framing much closer to recon:
road dash top y~46% (recon 46), wheel centre y~62% (recon 74, was 45),
centre LCD gear + twin dials + NAV visible, A-pillars/mirrors in frame,
pedal slabs gone. Formula wheel/LCD centre y~62% (recon 75/66), halo
strut x=50% but halo arcs oversized across top of frame. Classic centre
tach + wood wheel y~66% (recon 71), bullet mirrors visible, dash top
y~52%. GT3 yoke/TFT/12 LEDs visible centre y~58%, cage/net left, but
GLB dash shell still pale slab across mid-frame and interior mirror
oversized top-right. Remaining: wheel centres ~10% high vs recon,
halo/mirror scale, GT3 shell slab — next lever wheelY/dash lowering,
not eye. No further drives per wrap-up.
