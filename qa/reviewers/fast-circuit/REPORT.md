# Reviewer 11/15 — Fast circuit (Monza) visuals while driving

Recon: `recon/tracks/monza-fast-circuit.md`, `monza-corners-deep.md`,
`gap-monza-spa-corners.md`, `gap-shipped-circuits.md`, images
`recon/images/tracks/monza-deep-*.jpg` (viewed: 01 Rettifilo aerial,
03 Roggia bridge, 04 Lesmo, 05 Ascari, 06 Parabolica historic, 09 pit straight).
Driver: `drive.mjs` — real UI clicks (Drive → Monza card → start), then
keyboard W/A/S/D pure-pursuit following the shipped racing line, screenshots
at 16 progress milestones. Claims in `qa/reviewers/CLAIMS.md` (Monza sections
of tracks.js / track.js / scenery.js; rev12 has Spa/Brands).

## Ranked mismatches (pre-drive, code+recon measured; gap-shipped §1a)

1. **Complexes turn the wrong way / radii far too open** (shipped spline
   measured in gap-shipped): Rettifilo L-R-R R41 (real R-L, R24/22),
   Curva Grande R907 effectively straight (real R~280-300), Lesmo 1/2 L-R
   wiggle R121/190 with order reversed (real R72/38 both R), Ascari R-L-R
   R40 (real L-R-L R50/90/65), Parabolica R423 at progress 0.767 with
   1,624 m pit straight (real opening R68→150, apex ~0.90, exit→Rettifilo
   1,194 m). Loop net +360° clockwise is correct; internals are not.
2. **No tricolore kerbs anywhere** — Monza signature (recon images 01/04/05:
   green/white/red exit blocks + green apron). Palette red/white only.
3. **Duplicate pit buildings on opposite sides** — track.js builds one on
   pit-lane side (right), scenery.js another preferring left (-1), main
   grandstand on pit side. Recon 09: pit building one side, Centrale stand
   opposite.
4. **Armco red/white top band** — real plain galvanised (recon 03).
   Kerb profile 0.03→0.09 m too tall (flat 0.02–0.05). Sausages at every
   tight apex incl. Lesmo/Parabolica (AC-era: Rettifilo/Roggia/Ascari only).
5. **Braking boards generic/outside-only** — real left-side runs T1
   200/150/100/50, Roggia 150/100/50 (footbridge over braking), Lesmo 1
   none (marshal-stand ref), Lesmo 2 100/50, Ascari/Parabolica 150/100/50
   (gap-monza-spa §4).
6. **Scenery density wrong for walled royal park**: houses 0.15, blimp,
   floodlights 0.35, billboards 1.05; no Lesmo stands (34 outside /
   10-bis inside), spectator bank at Curva Grande where recon says no bowl.

## Iterations

- Iter1 drive: menu/select screenshots captured (`iter1-menu.png`,
  `iter1-select.png` — Monza outline chip is a boxy loop, not recognisable;
  preview generic). Race loaded once (countdown reached, practice fallback)
  before a runtime restart killed the session; relaunch then hit the
  harness 30-min browser-lock timeout in the reviewer queue, and a second
  relaunch was killed per coordinator HOLD (merge in progress, WIP 4fb74a1).
  No driving screenshots yet — iter1 lap still to run on RESUME.
- Offline design ready to apply on RESUME (`design3-monza.mjs` +
  `apply-monza-geometry.mjs`): curvature-profile centreline, measured
  5,791.6 m, net +360°, peak radii Grande 266 / Lesmo 69+39 / Serraglio
  L613 / Ascari L54+R90 / Parabolica 65 / Rettifilo R46 / Roggia L39
  (smoothed), direction sequences R-L, L-R, R, R, L-kink, L-R-L verified
  by heading trace. Plus planned track.js tricolore exit kerbs, plain
  Armco, chicane-only sausages, left-side braking boards, pit-building
  dedup + scenery pit side +1, Monza profile houses 0 / no blimp /
  Lesmo stands / no Grande bank.
- R2 iter1 (merged tree 232adf7+): queued ~1h50 across 4 attempts; won lock
  once, screenshot protocol-timeout at select screen under RAM starvation
  (97-160 MiB avail) killed session before driving. Only fresh shot:
  `iter1-menu.png`. Baseline mismatches above are code/recon-measured, not
  shot-measured. Drive script hardened: safeShot (shot failure no longer
  kills lap), standings logged at end for AI verification.
- R2 fixes APPLIED (05:20 HKT, after iter1 queue timeouts; pit-building
  dedup already landed by rev12 in coordinator snapshot, verified in
  track.js:1075): design3 geometry via `apply-monza-geometry.mjs`
  (290 pts, corners Rettifilo .157/Grande .213/Roggia .379/Lesmo .440+.500/
  Serraglio .628/Ascari .697/Parabolica .905); track.js tricolore exit
  kerbs (#009246/#F4F4EF/#CE2B37 outside-of-turn), plain galvanised Armco
  (Monza only), flat kerb profile 0.02->0.05 m (all circuits, FIA spec),
  sausages restricted to Rettifilo/Roggia/Ascari +-85 m, Monza left-side
  braking-board inventory (Rettifilo 200/150/100/50, Roggia 150/100/50,
  Lesmo1 none, Lesmo2 100/50, Ascari/Parabolica 150/100/50); scenery.js
  Monza houses 0, blimp off, flood 0.35->0.12, billboards 1.05->0.5,
  adBoards 1->0.55, Lesmo1 stand outside + Lesmo2 stand inside
  (`inside:true` support), Curva Grande bank removed.
  Offline checks: min non-adjacent centreline distance 346 m (no
  self-approach), tests 38/38 pass post-geometry.
- R3 iter2 (HEAD a132745, tests 51/51 re-verified `node --test tests/*.test.js`):
  verified R2 fixes on disk (tricolore track.js:281-291/334, plain Armco,
  chicane-only sausages, left-side board inventory, scenery Monza profile
  houses 0/blimp off/Lesmo stands/no Grande bank, pit dedup track.js:1118,
  geometry 290 pts lengthM 5793). Real UI drive: menu shot ok
  (`iter2-menu.png`), Drive -> Monza card -> Go! started race (11 AI,
  Abarth) but select+grid screenshots protocol-timed-out (180 s harness
  cap) and game time dilated ~50x under SwiftShader/RAM thrash
  (132 MiB avail, swap): 8 s countdown took ~390 s real, green at drive
  t~270 s, 0/17 milestones, max 20 km/h, progress 0.990->0.991, console
  errors none (`iter2-r3.log`). Keyboard lap infeasible in-session at
  this dilation; iter3 uses `tour.mjs`: practice teleport tour of 13
  corner stops + W drive-check + stepped-physics AI lap (5 opponents),
  safeShot capped 45 s. drive.mjs also gained FAST practice mode,
  30 s shot cap, same-session AI_CHECK.
