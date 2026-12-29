# WEB-AC tracks — layouts/configs completeness gap

Reference only, `recon/` only. Sources: `base-tracks-layouts-deep.md`
(35 base layouts / 15 base venues; 45 total with 10 DLC layouts / 4 DLC
venues), `circuit-roster-layouts.md` (DLC lengths), and shipped
`src/data/tracks.js` as read 30 Dec 2026. No new venue geometry is proposed
here: every ranked addition reuses a shipped circuit via extension loop,
link road, chicane deletion/opening, nested sub-loop, or distance markers.

## Headline gap

- **Shipped: 3 of 45 layouts (6.7%), 3 of ~19 venues.** Of the base game:
  **2 of 35 layouts** (Monza GP, Spa GP). The third shipped layout,
  Brands Hatch Indy, is Dream Pack 3 DLC in AC, not base.
- **All three shipped layouts are clockwise, real, closed-loop GP/club
  circuits.** Missing entire layout classes: anti-clockwise (AC base has 5:
  Black Cat County ×3, Imola, Laguna Seca), fictional road networks
  (13 of 35 base layouts), drag (×5), drift, hillclimb point-to-point,
  historic-spec (Monza 1966 ×3, Silverstone 1967/International), banked
  oval, and every link-road sprint/club cut. Layout variants of the shipped
  three can fix the *count* and the length ladder, but not anti-CW,
  fictional-road, or hillclimb coverage — those need a new venue.
- **Length ladder shipped:** 1.944 / 5.793 / 7.004 km only. Nothing in the
  2.4–4.9 km national band (AC base has 11 layouts there), nothing under
  1.9 km (drag/drift/club), nothing over 7.0 km (fictional long, Monza
  Full 10.0, Trento 17.6, Nordschleife family 19.1–25.4).
- **Multi-layout venues shipped: 0 of 3.** AC averages 45/19 ≈ 2.4 layouts
  per venue (base 35/15 ≈ 2.33; 7 of 15 base venues multi-layout). This is
  the cheapest content multiplier in the original and WEB-AC uses none of
  it yet — hence the ranked list below is all reuse.

## Shipped-layout audit (tracks.js vs AC values)

| Shipped id | Layout | lengthKm shipped | AC length | Width shipped / AC | Corners listed / AC turns | Verdict |
|---|---|---:|---:|---:|---:|---|
| `monza` | Monza GP | 5.793 (spline 5,793.8 m) | 5,793 m | 12 / 12 m | 7 named groups / 11 | Exact; corner list merges Lesmo/Ascari groups |
| `spa-francorchamps` | Spa GP | 7.004 (spline 7,005.5 m) | 7,004 m | **14 / 15 m** | 9 named groups / 19 | Length exact; **width 1 m narrow vs AC** |
| `brands-hatch-indy` | Brands Hatch Indy (DLC) | **1.944** (spline 1,943.8 m) | **1,929 m** | 11 / 11 m | 5 named groups / 6 | **15 m (0.8%) long vs AC database**; decide: rescale ×0.9923 to 1.929 or document as measured-real |

Data-model gaps in `tracks.js` vs the base table's schema
`{venue, layout, fictional, dir, length_m, turns|null, width_m, pit_boxes,
provenance}`: shipped entries have no venue/layout split (one entry = one
layout, no grouping key), no `dir`, no `turns`, no `pitBoxes` (AC: Monza
GP 26, Spa 24, Brands 24), no fictional/provenance flag, no elevation, and
`startProgress: 0` everywhere. Any variant work below should land with
`venueId` + `layoutId` + `dir` + `turns` + `pitBoxes` + `provenance`
added, or the track-select screen cannot group layouts by venue the way
AC does.

## Completeness table — all 45 layouts

Lengths in metres, AC in-game values. ✅ = shipped, ❌ = missing.
Base = base game incl. free updates; DLC pack named otherwise.

| Venue | Layouts (length m) | Shipped |
|---|---|---|
| Black Cat County (fictional, anti-CW, base) | Intermediate 6,478 ❌ · Long 11,244 ❌ · Short 6,542 ❌ | 0/3 |
| Drag Strip (fictional, base) | 200 ❌ · 400 ❌ · 500 ❌ · 1,000 ❌ · 2,000 ❌ | 0/5 |
| Drift Track (fictional, base) | Drift 905 ❌ | 0/1 |
| Highlands (fictional, base) | Int 8,152 ❌ · Drift 5,167 ❌ · Long 12,191 ❌ · Short 1,714 ❌ | 0/4 |
| Imola (anti-CW, base) | GP 4,909 ❌ | 0/1 |
| Laguna Seca (anti-CW, base) | GP 3,602 ❌ | 0/1 |
| Magione (base) | Main 2,507 ❌ | 0/1 |
| Monza (base) | GP 5,793 ✅ · 1966 Full 10,000 ❌ · 1966 Junior 2,405 ❌ · 1966 Road 5,793† ❌ | **1/4** |
| Mugello (base) | GP 5,245 ❌ | 0/1 |
| Nürburgring GP (base) | GP 5,148 ❌ · GP (GT) 5,137 ❌ · Sprint 3,629 ❌ · Sprint (GT) 3,618 ❌ | 0/4 |
| Silverstone (base) | GP 5,901 ❌ · International 3,619 ❌ · National 2,638 ❌ · 1967 Historic 4,710 ❌ | 0/4 |
| Spa-Francorchamps (base) | GP 7,004 ✅ | **1/1** |
| Trento-Bondone (hillclimb, base) | Hillclimb 17,619 ❌ | 0/1 |
| Vallelunga (base) | Extended 4,085 ❌ · Classic 3,222 ❌ · Club 1,746 ❌ | 0/3 |
| Zandvoort (base) | GP 4,307 ❌ | 0/1 |
| Barcelona-Catalunya (Dream Pack 2) | GP 4,655 ❌ · Moto 4,727 ❌ | 0/2 |
| Brands Hatch (Dream Pack 3) | GP 3,908 ❌ · Indy 1,929 ✅ (shipped as 1,944) | **1/2** |
| Nordschleife (Dream Pack 1) | Nordschleife 20,832 ❌ · Endurance 25,378 ❌ · Endurance Cup 24,433 ❌ · Tourist 19,100 ❌ | 0/4 |
| Red Bull Ring (Red Pack) | GP 4,326 ❌ · National 2,336 ❌ | 0/2 |
| **Total** | **45 layouts** (35 base + 10 DLC) | **3/45** (base 2/35, DLC 1/10) |

† Monza 1966 Road: AC database lists 5,793 m; real 1955–71 road course
5,750 m / 7 turns. Proposals below use 5,750 m as the honest historic
target (see base file footnote †).

Reuse ceiling: variants of the three shipped venues can authentically
recover Monza 1966 ×3, Brands GP, and 4 of 5 drag distances = 8 more
canonical layouts (→ 11/45) with zero new venues. Everything else in the
table needs new venue geometry.

## Ranked additions — variants reusing shipped circuits

Exact length = target `lengthKm` to ship. Basis column says where the
number comes from: **AC** = canonical AC/real length, **derived** =
arc-length fraction × shipped spline length + straight chord between the
named shipped control points (polyline estimate; spline will differ by
~1%), **analogue** = AC's own variant delta applied (Nürburgring GT
chicane = −11 m). Build rule for every row, following the shipped
precedent: measure the closed Catmull-Rom spline, then uniform-scale or
nudge the link-road midpoint to hit the target within ±1 m, and set
`lengthKm` from the measured spline. Reuse % = share of lap on existing
control points.

| # | Variant (id) | Exact length | Turns / width / pits | Construction from shipped geometry | Reuse | Basis |
|---|---|---:|---|---|---:|---|
| 1 | Brands Hatch GP (`brands-hatch-gp`) | **3,908 m** | 9 / 11 m / 24 | Extension loop: keep start→Paddock→Druids→Graham Hill→Surtees, branch outward (west/south of shipped loop) through Hawthorn/Westfield/Dingle Dell/Sheene/Stirling equivalents, rejoin at Clearways. New tarmac = 3,908 − 1,944 = **1,964 m** | ~50% | AC (Dream Pack 3) |
| 2 | Monza 1966 Road Course (`monza-1966-road`) | **5,750 m** | 7 / 12 m / 25 | Delete Rettifilo, Roggia and Ascari chicane kink points from shipped Monza; straighten those three complexes. Polyline saving ≈ 23 + 37 + 69 = 129 m → ~5,664 m, then uniform-scale ×1.015 to target | ~100% (deletions only) | AC/real historic |
| 3 | Monza 1966 Junior (`monza-1966-junior`) | **2,405 m** | 4 / 12 m / 25 | Nested infield loop: pit straight westbound + Rettifilo/Curva Grande entry, one infield link road east back to Parabolica entry, Parabolica onto pit straight. Link midpoint tuned to hit target; fills the empty 2.4 km club band | ~70% | AC (base) |
| 4 | Drag Strip 200/400/500/1000 (`drag-200` … `drag-1000`) | **200 / 400 / 500 / 1,000 m** | 0 / 12 m* / 2 | Distance markers only: start/finish line westbound down Monza pit straight (shipped straight run ≈1,788 m to Rettifilo, so 2,000 m does **not** fit — skip it or extend run-off). Needs point-to-point/drag mode support, no new geometry | 100% | AC (base, 4 of 5) |
| 5 | Brands Hatch Club — Druids bypass (`brands-hatch-club`) | **1,648 m** | 5 / 11 m / 24 | Link road from Paddock Hill exit `[385,-24]` to Graham Hill Bend `[64,-269]`, cutting Druids + east straight. Derived: arc start→Paddock (0.240×1,944=467) + chord 404 + arc Graham→finish (0.400×1,944=778) ≈ 1,648 m. Invented layout — label fictional variant, not AC-canonical (Highlands Short 1,714 m is the AC analogue) | ~76% | Derived |
| 6 | Monza GP (GT) (`monza-gp-gt`) | **5,782 m** | 11 / 12 m / 26 | Open-profile Roggia chicane (widen kink points), Nürburgring GP→GP (GT) pattern: exactly −11 m. Cheapest possible menu entry; same scenery/pits | ~99% | Analogue |
| 7 | Spa GP (GT) — open Bus Stop (`spa-gp-gt`) | **6,993 m** | 19 / 15 m† / 24 | Same −11 m open-chicane treatment at Bus Stop kink `[-900,625]`. AC ships Spa GP only, so label as WEB-AC variant. †Also fix shipped Spa width 14→15 m here and in GP | ~99% | Analogue |
| 8 | Spa National / Sprint (`spa-national`) | **5,900 m** | ~14 / 15 m / 24 | Link road Les Combes exit `[982,-818]` → Stavelot `[-551,-238]`, cutting Bruxelles + Pouhon. Derived: arc start→Les Combes (0.291×7,004=2,038) + chord 1,639 + arc Stavelot→finish (0.320×7,004=2,241) ≈ 5,918 m; route link via infield midpoint clear of the Pouhon descent and tune to 5,900 m. Invented (Silverstone National / Nürburgring Sprint pattern) | ~72% | Derived |
| 9 | Monza South Club (`monza-south-club`) | **4,260 m** | ~8 / 12 m / 24 | Link road Lesmo 2 `[-642,-596]` → pit straight `[329,462]` ending in a link hairpin, cutting north straight + Ascari + Parabolica. Derived: arc start→Lesmo 2 (0.420×5,793=2,433) + chord 1,436 + pit straight 391 ≈ 4,260 m. Invented; fills 4.3 km band (Zandvoort/RBR GP class) | ~66% | Derived |
| 10 | Monza 1966 Full Course (`monza-1966-full`) | **10,000 m** | 9 / 12 m / 25 | Road course (#2) + 4,250 m banked oval combined figure-of-eight lap. Canonical and iconic, but banking + crossover bridge + oval scenery is the only row needing real new modelling; do last | ~58% | AC (base) |
| 11 | Drift arena (`drift-arena`) | **905 m** | — / 15 m / 18 | New wide (15 m) linked-slide loop in Brands Hatch infield reusing parkland scenery/kerb assets; no shipped tarmac reused (Brands at 11 m is too narrow to re-badge as drift). Only row besides #10 with a fully new spline | 0% tarmac, 100% scenery | AC length |
| 12 | Reverse layouts ×3 (`monza-reverse`, `spa-reverse`, `brands-indy-reverse`) | **5,793 / 7,004 / 1,944 m** | as shipped | Same splines, reversed index order, corner progress mirrored (1 − p). Zero geometry, but AC has no reverse layouts, pit lane ends up on the wrong side, and corner names read backwards — ship only if a menu-count filler is wanted, labelled non-AC | 100% | Shipped lengths |

\* Drag width: AC Drag Strip is 15 m; Monza pit straight ships at 12 m.
Accept 12 m (documented deviation) or widen a start apron — do not claim
15 m in data while geometry is 12 m.

Notes on ranking: #1–#4 are canonical AC layouts recoverable from shipped
venues and should precede invented variants (#5, #8, #9), however cheap.
#6/#7 are near-free but add menu entries, not driving variety — bundle
them with #2/#8 respectively rather than shipping alone. #4 is
geometry-free but blocked on drag/point-to-point session support, which
is also the prerequisite for any future Trento-Bondone hillclimb.

What variants cannot fix (needs a new venue, out of scope here):
anti-clockwise running (Imola 4,909 / Laguna Seca 3,602 pattern),
fictional road network (Black Cat/Highlands pattern, 13 base layouts),
nested growth-ring venue (Vallelunga 1,746/3,222/4,085 — best
layouts-per-venue return in the base set), link-road GP venue
(Silverstone/Nürburgring GP ×4 pattern), hillclimb, and any lap over
10 km. After #1–#9, WEB-AC would hold 12 layouts / 3 venues (4.0 per
venue, above AC's 2.4) spanning 0.2–7.0 km — at that point venue
diversity, not layout count, is the binding constraint.

## Fix order for build:
1. Data model first: add `venueId`/`layoutId`/`dir`/`turns`/`pitBoxes`/`provenance` to `tracks.js`; fix Spa width 14→15 m; resolve Brands Indy 1.944 vs AC 1.929 (rescale or document).
2. Monza 1966 Road 5,750 m (#2) — deletions + rescale only, first new menu entry.
3. Brands Hatch GP 3,908 m (#1) — one extension loop, biggest canonical gain.
4. Monza 1966 Junior 2,405 m (#3) — nested link road, fills club band.
5. Bundle the −11 m GT chicane variants (#6 Monza 5,782 m, #7 Spa 6,993 m) with steps 2–3; never ship alone.
6. Invented link-road cuts, labelled as variants: Brands Club 1,648 m (#5), Spa National 5,900 m (#8), Monza South Club 4,260 m (#9) — measure spline, tune link midpoint to exact target.
7. Drag 200/400/500/1,000 m (#4) once point-to-point session support exists (also unblocks hillclimb later).
8. Monza 1966 Full 10,000 m (#10) and Drift arena 905 m (#11) last — only rows needing new modelling/spline.
9. Reverse ×3 (#12) only if menu count is explicitly wanted; label non-AC.
