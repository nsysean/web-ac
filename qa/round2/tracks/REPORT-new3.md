# Round2 T4-A5 — Zandvoort + Red Bull Ring layouts, track geometry tests

Date: 30 Dec 2026. Scope honoured: `src/data/tracks.js` append-only (two new
entries; later only stale comments inside those same two blocks corrected),
new `tests/tracks.test.js`, this report. No git, no browser. Test runs
serialised with `free -h` checks (box ~0.5–0.7 GiB available throughout).

## What was added

### `zandvoort` — Circuit Zandvoort, 4.259 km, clockwise
- **Spec note:** recon/tracks describes the AC-era pre-2020 circuit
  (4.307 km, unbanked). Per task spec this is the **modern** GP layout:
  4.259 km, 14 turns (10R/4L), with the 2021 banking recorded as data:
  `banking: [{Hugenholtzbocht, 0.230, 19°}, {Arie Luyendykbocht, 0.934, 18°}]`.
  track.js has no banking/camber model yet (ribbon laterally flat), so
  banking is notes/data only — flagged in the entry comment.
- Original curvature-profile centreline (not traced): pit straight →
  Tarzanbocht R170 → Gerlachbocht R55 → Hugenholtzbocht L165 (banked bowl)
  → Hunserug R25 → Slotemakerbocht L35 → T6 R37 → Scheivlak R110 →
  Mastersbocht R75 → Bocht 9 R120 → Bocht 10 L135 → Hans Ernst R80/L140 →
  Bocht 13 R80 → Arie Luyendykbocht R83. Design radii 33–175 m.
- Closure solved on Scheivlak→Masters (320→464 m) and Bocht 10→Hans Ernst
  (200→131 m) straights; uniform scale ×0.9828; sampled every ~20 m,
  217 control points `[x, z, y]`, bbox 974×807 m.
- Elevation hint y: 15 m dune relief, crest at Scheivlak (`elevationM: 15`),
  consumed by track.js as an elevation source per the tracks.js header.
- width 12 m (narrow; AC database says 13), pitBoxes 18, pitSide right,
  scenery `coastal`, folder `zandvoort`.

### `red-bull-ring` — Red Bull Ring, 4.318 km, clockwise
- **Spec note:** 4.318 km is the F1 re-measured figure; recon AC-era value
  is 4.326 km, same layout. MotoGP T2 chicane **not** used. 10 turns (7R/3L).
- Original curvature-profile centreline: pit straight → Niki Lauda Kurve
  R80 → T2 L10 kink → Remus R130 → downhill → Schlossgold R135 → T5 R45 →
  Rauch L125 → Würth L110 → T8 R50 → Jochen Rindt Kurve R75 → Red Bull
  Mobile R90. Design radii 42–430 m (T2 kink).
- Closure solved on Remus→Schlossgold downhill (560→658 m) and Würth→T8
  (240→132 m); uniform scale ×1.0257; sampled every ~20 m, 211 control
  points `[x, z, y]`, bbox 972×923 m. Uphill run to Remus ≈810 m,
  pit straight ≈585 m.
- Elevation hint y: **65 m relief** (`elevationM: 65`), low at pit straight,
  crest at Remus; profile shaped for ~12% max climb / 9.3% descent.
- width 13 m, pitBoxes 24, pitSide right, scenery `alpine`,
  folder `red_bull_ring`, layoutCount 2 (GP/National; only GP shipped).

### Measured on the shipped spline (uniform Catmull-Rom, track.js formula)
| track | spline length | declared | error | net heading | self-x | min non-adjacent sep |
|---|---|---|---|---|---|---|
| zandvoort | 4,259.0 m | 4,259 m | ~0.000% | +360° | 0 | 41 m (Hunserug vs pit straight) |
| red-bull-ring | 4,318.0 m | 4,318 m | +0.001% | +360° | 0 | 75 m |

## `tests/tracks.test.js` (new)
Pure geometry, **no three.js**: replicates computeSpline (closed uniform
Catmull-Rom, same dense subdivision, ~4 m arc-length resample,
startProgress rotation) and gridSlots (staggered pairs, lateral
±0.24·width) from src/world/track.js in miniature, then validates **every**
track in TRACKS (roster grew 5→9 during this task via sibling appends;
tests are roster-driven, so new layouts are covered automatically):

Per track (7 tests each):
1. metadata sane — lengthM↔lengthKm, corner progress strictly increasing,
   pitSide spelling, elevation/widthProfile hint shapes (anchor list,
   parallel number array, or `[x,z,y]` points), banking ranges;
2. spline length within **1.5%** of declared lengthKm;
3. closed loop — no exact repeated first point, wrap chord ≤3× median
   chord, dense spline closing step <15 m;
4. **no self-intersection** (segment-crossing test on the ~4 m resample)
   and non-adjacent sections >4 m apart;
5. **direction sign** — net heading ≈ +360° clockwise / −360°
   anti-clockwise (±15°), signed-area sign agreeing;
6. width sane (8–20 m) and grid footprint fits the asphalt;
7. **grid slots on asphalt** — all 20 slots: centre ≤ halfWidth−1.0 m from
   centreline, all four footprint corners (2.6×1.35 m) ≤ halfWidth, and
   nearest centreline point within 20 m arc of the intended slot position
   (on its own straight, not merely near another part of the circuit).

Plus 2 global tests: unique ids / trackById, and pinned spec for the two
new entries (lengths, clockwise, Zandvoort banking 19°/18°, RBR relief 65 m).

### Result
`node --test tests/tracks.test.js` → **65 tests, 65 pass, 0 fail**
(9 tracks × 7 + 2 global; ~4.5 s). Only this file was run, per task rules.
All 9 layouts are within 0.03% of declared length, net ±360°, zero
crossings, all grid slots on asphalt — including Imola/Laguna Seca
(anti-clockwise, −360°).

## Caveats / for the integrator
- **Convention drift across round2 authors** (test accepts all spellings,
  header in tracks.js now documents most): pitSide `'right'/'left'` vs
  `+1/−1` (track.js honours both); elevation as `[x,z,y]` points vs
  `[{progress,y}]` anchors vs parallel number array (Spa); relief field
  named `elevationM` (mine) vs `reliefM` (Spa). Worth one normalisation pass.
- Nürburgring GP and Laguna Seca sample a near-endpoint ~2 m before the
  start point (wrap chord 2.1/1.9 m vs ~20 m median). Spline closes and
  every geometry test passes; only an exact repeat fails the gate. Their
  authors may still want to drop the near-duplicate point.
- Zandvoort/RBR geometry is an original curvature-profile approximation
  (corner order/directions/radii classes and lengths are real; the exact
  plan shape is not traced), same standard as Monza/Silverstone/Imola.
  Corner `progress` values are the designed arc-midpoint fractions.
- Banking (Zandvoort T3/T14) and mesh/car Y following elevation remain
  engine gaps, not data gaps: data is in place (`banking`, y hints).
- Scenery profiles for the new ids fall back to theme-only dressing
  (`coastal`/`alpine`); no per-circuit profile (dunes/grandstands, bull
  sculpture, Red Bull Wing) exists yet in scenery.js.
