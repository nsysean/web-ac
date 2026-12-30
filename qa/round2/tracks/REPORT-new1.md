# Round 2 T4-A3 — New layouts: Silverstone GP + Imola

Appended two entries at the end of `src/data/tracks.js` (append-only; re-read
before edit, ids `silverstone-gp` / `imola` were unused; no other file touched
besides this report). Factual layout data (names/order/lengths/direction from
`recon/tracks/circuit-roster-layouts.md` + `remaining-tracks-scenery-deep.md`);
geometry is original coordinates authored for web-ac, not traced.

## Method

Curvature-profile centrelines (same approach as the Monza block): each lap is
a sequence of straights and constant-radius arcs with the real corner
directions/order, integrated from the start/finish line. Closure solved by
least-squares adjustment of straight lengths (minimise Σ(ΔL/L)² subject to
zero end displacement), then uniform scale to the real length, sampled every
~37–42 m. Corner `progress` = designed apex arc-length fraction (uniform
scale preserves it). Third element of each control point is a relative
elevation hint `y` (m); all current spline consumers read only `[x, z]`
(`src/world/track.js` computeSpline, minimap, select, hud, scenery), so `y`
is inert until the world builder grows elevation support.

## Probe results (node, shipped spline replicated exactly)

Closed uniform Catmull-Rom as in `computeSpline`; self-intersection = segment
check over the dense spline polyline (~8 m segments, non-neighbour pairs);
direction = net heading change + shoelace sign (convention verified against
Monza/Spa/Brands: clockwise ⇒ +360°, positive shoelace in x,z).

| | Silverstone GP | Imola |
|---|---|---|
| id | `silverstone-gp` | `imola` |
| real length | 5,891 m | 4,909 m |
| measured spline | **5,890.9 m (−0.001%)** | **4,909.0 m (+0.001%)** |
| direction | clockwise, net **+360.0°** | anti-clockwise, net **−360.0°** |
| self-intersections | **0** | **0** |
| control points | 140 (~42 m spacing) | 133 (~37 m spacing) |
| width | 14 m | 12 m |
| pitSide | `right` (the Wing) | `left` (inside ACW loop) |
| pitBoxes / layoutCount | 24 / 4 | 24 / 1 |
| elevation hint y | 1–9 m (8 m relief, near-flat) | 6–40 m (34 m relief) |
| bbox | 2,081 × 1,164 m | 1,830 × 1,260 m |
| min non-adjacent separation | 157 m | 144 m |
| corners listed | 17, progress monotonic | 8, progress monotonic |

Both well within the 1% length tolerance. `node --check` passes; importing
the module yields 5 tracks (monza, spa-francorchamps, brands-hatch-indy,
silverstone-gp, imola).

## Corner sequences (progress)

- **Silverstone:** Abbey .068, Farm Curve .093, Village .135, The Loop .158,
  Aintree .181, Wellington Straight .241, Brooklands .300, Luffield .333,
  Woodcote .363, Copse .506, Maggotts .585, Becketts .605, Chapel .638,
  Hangar Straight .729, Stowe .829, Vale .903, Club .936.
  Directions R, L-kink, R, L, L-kink, L, long-R, R-kink, fast-R, L-R-L-R
  esses, fast-R, L, double-R — net +360°.
- **Imola:** Variante Tamburello .115 (L-R), Variante Villeneuve .205 (R-L),
  Tosa .308 (L hairpin), Piratella .460 (fast L), Acque Minerali .590 (R-L),
  Variante Alta .717 (L-R), Rivazza 1 .842 (L), Rivazza 2 .882 (L) —
  net −360°. Apex fractions land close to the real ones (e.g. Alta ≈3.52 km,
  Rivazza ≈4.13 km of 4.909 km).

## Design compromises / gaps

1. **Closure distortion:** least-squares straight adjustment changed
   Silverstone's Wellington Straight 760→581 m pre-scale (−24%, worst) and
   Hangar 760→906 m (+19%); Imola's Tosa→Piratella climb 480→671 m (+40%,
   worst). Uniform scales: Silverstone ×1.0537, Imola ×0.9705 — so designed
   radii shift by the same factor (e.g. Abbey R150→~158, Tosa R42→~41).
   Shape is recognisably the real layout and proportions are close, but it is
   not a survey trace; sector lengths differ from real by up to ~20%.
2. **Elevation is data-only.** `y` hints are present per point (Imola relief
   34 m matches recon's 38–72 m ASL; crest Piratella, low Tamburello;
   Silverstone 8 m), but nothing renders/drives them yet — same known gap as
   Spa/Brands ("spline has no y"), now with the data ready to consume.
3. **Imola pit side vs engine:** real pit lane is on the **left**; `pitSide:
   'left'` records it, but `src/world/track.js` hardcodes a right-side pit
   lane (`pitLat0/1`, +lateral) and scenery assumes +1 = pit side. Built
   Imola pits will sit on the wrong (outside) side until track.js honours
   `pitSide`. Silverstone (right) matches the hardcoded behaviour.
4. **Widths:** Silverstone 14 m = AC roster value (real ~12–17 m by section);
   Imola 12 m = real-world typical (AC roster lists 15 m; real ~10–15 m).
   Single constant width per existing format — no per-section widening
   (e.g. Silverstone straights, Imola chicane aprons).
5. **Length source discrepancy:** task/real FIA Silverstone = 5.891 km;
   recon roster (AC database) lists 5.901 km. Shipped `lengthM: 5891` per
   task. Imola 4.909 km agrees everywhere.
6. **Scenery/profile:** both use generic `scenery: 'parkland'`; no
   per-circuit profile in `scenery.js` yet (Wing building, Imola town/river,
   sausage kerbs etc. from recon not modelled — scenery team's call).
   `outlineOrient: 0` (geometry authored roughly map-like: Silverstone
   Hamilton Straight bottom heading east, Imola start straight heading NW).
7. Chicane second elements (Tamburello/Villeneuve/Acque Minerali/Alta exits,
   Becketts T12, Club second apex) are in the geometry but not separate
   `corners[]` entries, matching existing granularity (cf. Monza Ascari).
