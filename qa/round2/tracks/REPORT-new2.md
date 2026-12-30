# WEB-AC round2 T4-A4 — new layouts: Nürburgring GP + Laguna Seca

Append-only additions to `src/data/tracks.js` (re-read immediately before
edit; sibling entries silverstone-gp/imola/zandvoort/red-bull-ring already
present, untouched). No other files edited. No git, no browser.

Method: curvature-profile centrelines (straights + arcs with designed
radii/angles from recon corner sequence), closure solved on straights
(length-weighted least-norm, character straights pinned), uniform scale to
real length, sampled every ~20 m so the shipped uniform Catmull-Rom spline
keeps the designed radii (Monza rev11 approach). Field format follows the
round-2 header contract in tracks.js: `pitSide` +1/-1,
`elevation: [{progress, y}]`, `widthProfile`, `kerbWidth`.

Sources: recon/tracks/base-tracks-layouts-deep.md (length/width/pits/
direction), gap-remaining-scenery.md §2 (Nürburgring corners/kerbs),
remaining-tracks-scenery-deep.md §7 (Laguna corners, Corkscrew 18 m drop,
blue/white kerbs), circuit-roster-layouts.md.

## Nürburgring GP-Strecke (`nurburgring-gp`)

- 5.148 km, clockwise, width 14 m, 24 pit boxes, layoutCount 4
  (GP / GP GT / Sprint / Sprint GT in AC), scenery `forest`.
- Pit side: **right** (`pitSide: 1`) — pit building on main straight;
  exit rejoins after T1, entry after Coca-Cola (recon). Matches the
  engine's current hard-coded right-side pit lane.
- 243 control points. Corners (16, progress = measured mid-arc fraction):
  Haug-Haken T1 R100°/R48 @0.074, Mercedes Arena T2 L100/R43 @0.106,
  T3 R95/R48 @0.132, T4 L125/R53 @0.163, Ford-Kurve T5 L50/R117 @0.279,
  T6 kink R20/R266 @0.331, Dunlop-Kehre T7 R180/R45 @0.378,
  Michael-Schumacher-S T8 L60/R149 @0.466, T9 R75/R106 @0.506,
  Michelin-Kurve T10 R45/R138 @0.629, T11 L15/R266 @0.672,
  Warsteiner-Kurve T12 R75/R117 @0.745, Bit-Kurve T13 L20/R170 @0.818,
  NGK-Schikane T14 R60/R37 @0.874, T15 L55/R37 @0.889,
  Coca-Cola-Kurve T16 R135/R69 @0.926.
  (T6/T10/T11/T13 unnamed in recon; Michelin/Bit names from
  base-tracks-layouts-deep, T11 left as a kink label.)
- Elevation hints (10 pts, relief 16 m, no surveyed profile in recon):
  Arena low y5, Ford y14, Dunlop high y20, Schumacher-S y16 descending,
  Warsteiner y7, NGK low y4, Coca-Cola y6, S/F y8.
- Width profile: 14 nominal, Arena pinch 11.5, Dunlop 12.5, NGK pinch
  11, Coca-Cola flare 15. Kerb width 1.2 (red/white + yellow NGK
  sausages + astroturf aprons are scenery/track.js palette work, not data).

## Laguna Seca (`laguna-seca`)

- 3.602 km, **anti-clockwise**, width 11 m, 24 pit boxes, layoutCount 1,
  scenery `desert` (dry lake bed; blue/white kerbs are the discriminator).
- Pit side: **left** (`pitSide: -1`, infield paddock on front straight).
  GAP: track.js hard-codes a right-side pit lane, so the built lane will
  sit on the wrong side until it honours `pitSide` (same gap as Imola).
- 195 control points. Corners (12 entries / 11 turns):
  Turn 1 L12/R325 @0.101, Andretti Hairpin T2 L200/R33 @0.197,
  Turn 3 R80/R88 @0.257, Turn 4 R80/R97 @0.342, Turn 5 L85/R79 @0.468,
  Turn 6 L75/R111 @0.561, Turn 7 R18/R371 @0.677 (Rahal Straight 288 m
  before it), Corkscrew T8 L95/R35 @0.720, T8A R78/R32 @0.744,
  Rainey Curve T9 L85/R139 @0.796, Turn 10 R48/R102 @0.867,
  Turn 11 L112/R39 @0.912.
- Elevation hints (13 pts, relief 52 m): T3 low y3, climb T5 y14 →
  T6 y26 → T7 y48 → Corkscrew crest y55 @0.708, exit y37 @0.756
  (**18 m Corkscrew drop**, recon figure), Rainey y28, T10 y16, T11 y8,
  S/F y6.
- Width profile: 11 nominal, Andretti/Corkscrew/T11 pinch 10, Rahal
  flare 12. Kerb width 1.5 (flat wide blue/white, recon).

## Node probe (shipped spline, exact track.js Catmull-Rom replication)

Imported `TRACKS`/`trackById` from the edited `src/data/tracks.js`;
dense spline per track.js (`sub = clamp(chord/2, 8, 96)`), heading =
atan2(dx, -dz), segment-intersection test on decimated polyline.

| track | pts | spline length | target | err | net heading | crossings | min clearance | min radius |
|---|---|---|---|---|---|---|---|---|
| nurburgring-gp | 243 | 5,148.5 m | 5,148 m | +0.010% | +360.0° (CW ✓) | 0 | 27.7 m | 39.5 m |
| laguna-seca | 195 | 3,602.7 m | 3,602 m | +0.019% | −359.4° (anti-CW ✓) | 0 | 26.4 m | 30.9 m |

Both well within the 1% length tolerance; corner progress monotonic;
`node --check` passes; TRACKS now 9 entries. (Laguna net −359.4° is
probe decimation error at the hairpins; design net is exactly −360°.)

## Known gaps / approximations

- Geometry is original curvature-profile approximation, not traced:
  corner progress/radii approximate the real apex fractions; overall
  footprint is elongated vs the real maps (Nürburgring bbox ≈1.14×1.65 km;
  Laguna rotated, `outlineOrient: -55` for the select chip).
- Elevation is hint data only (header contract): mesh/car Y do not
  follow it yet. Laguna relief/drop use recon's 18 m Corkscrew figure;
  Nürburgring profile is unsurveyed.
- Laguna pit lane will render on the wrong (right) side until track.js
  honours `pitSide: -1`.
- Kerb palettes (Laguna blue/white; Nürburgring astroturf + yellow NGK
  sausages) and scenery profiles for the two new ids are not in data —
  scenery.js falls back to theme-only dressing for unknown ids.
