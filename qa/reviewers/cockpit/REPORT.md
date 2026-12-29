# Reviewer 9/15 — Cockpit view + dash

Recon: `recon/cars/cockpit-dash-deep.md` (§1 seat/FOV, §3–7 per class, §9 mirrors),
`recon/cars/interiors-cockpits-liveries.md`, `recon/FIDELITY.md` §3/§10, Top-30 #13/#26.
Harness: `qa/reviewers/cockpit/drive.mjs` (Practice→Go! real clicks, C-cycle to
cockpit, W/A/D driving, per-class `startRace` for the other cars).
Claims: `src/world/cockpit.js`, `src/core/cameras.js` (_cockpit only, shared rev10).

## Prime suspect — CONFIRMED: buildCockpit throws for every class

`src/world/cockpit.js` called five identifiers that were never defined:
`switchRow`, `vent`, `buildDial`, `needles`, `disp`. Node probe (vendor three,
all classes) on the original file:

```
road    THROW disp is not defined
gt3     THROW switchRow is not defined
formula THROW needles is not defined
classic THROW needles is not defined
drift   THROW disp is not defined
```

`src/world/carMesh.js:522` catches it (`console.warn('[carMesh] buildCockpit
failed, using fallback')`) and substitutes `fallbackCockpit`: one dark dash slab,
round torus wheel, blank emissive rectangle — identical for every class, no
dials/TFT/LEDs/mirrors/cage/halo. So the shipped cockpit view was the fallback
for all 12 cars, and the ~1100-line per-class interior never rendered.
(Not a crash-to-menu: game runs, console warn only — easy to miss.)

Second bug in the same function: the dash branch was scrambled —
`if (road||drift) buildSeat(passenger) else if (gt3) {...} else {road dash}`
meant road/drift never got a dash and formula/classic fell into the road dash.

## Iter 1 — before (fallback cockpit)

<!-- screenshots + console log filled from iter1 run -->

Ranked mismatches vs recon:
1. BLOCKER buildCockpit throws all classes → generic fallback interior.
2. HIGH single eye (-0.36,1.12,0.15) for all classes (cameras.js `_cockpit` +
   cockpit.js): formula/classic should sit centreline, lower/reclined
   (recon §1: formula 0/0.85m, classic 0/0.95, GT3 -0.35/1.05, road -0.38/1.10).
3. HIGH no per-class dash/wheel/mirrors/cage/halo visible (consequence of 1).
4. MED FOV default 70 vertical vs AC 56 vertical (FIDELITY #13) — settings.js
   claimed by reviewer5, not touched here; framing judged at shipped 70.
5. MED steering-wheel travel (carMesh CLASS_TUNE, rev10's file): road ±420°
   (recon 450), drift ±300° (450), formula ±150° (135), classic ±200° (270),
   GT3 ±270° ✓. Not edited (claimed/hot) — flagged for rev10/coordinator.
6. LOW no glance/virtual-mirror/seat adjust (FIDELITY #26) — out of scope here.

## Fix applied after iter1

- `cockpit.js`: defined `needles`, per-class `disp`, `buildDial` (canvas face:
  ticks/numbers/redline arc + needle pivot), `vent`, `switchRow`; unscrambled
  dash branch (GT3 TFT slab / classic analogue-only wood+crackle panel, centre
  tach, no speedo / formula no dash, in-wheel LCD / road twin dials+LCD /
  drift dominant tach+pod gauges+hydro); per-class eye `COCKPIT_EYES` +
  `driverX` (seat/wheel/column/pedals/cluster/lever/aeroscreen centred for
  formula/classic); wheel height per class (formula 0.84, classic 0.90).
- `cameras.js`: `COCKPIT_EYES` mirror table + `setCarClass()` + `_cockpit`
  uses per-class eye and gaze pitch (road/drift 5°, GT3 4°, classic 3°,
  formula 2°; was fixed eye, ~1° pitch). Also honours `state.carClass`.
- Node re-probe after fix: all 5 classes build (109–190 meshes), LED counts
  road 0 / GT3 12 / formula 15 / classic 1 / drift 1 = recon §3–7.
- NEEDS one-line wire in game.js (race-setup's claim, different section):
  `this.cameraRig.setCarClass?.(this.player?.carDef?.class)` at race build —
  until then rig defaults to road eye (formula/classic eye offset wrong in
  the real flow; drive.mjs calls setCarClass itself to verify framing).

<!-- iter2/iter3 sections appended after re-drives -->
