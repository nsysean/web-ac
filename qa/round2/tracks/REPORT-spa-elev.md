# T4-A1 — Spa elevation profile + y/grade sampling

Files edited (only): `src/data/tracks.js` (Spa elevation data),
`src/world/track.js` (elevation interpolation + geometry y),
this report. No git, no browser; node probes only.

Coordination note: a teammate landed generic elevation/width plumbing in
`track.js` during this task (samples/pointAt/sampleSurface/grid `y`,
width profiles, pitSide, kerbWidth). This task kept that API, replaced
the elevation interpolation, added the Spa data, and lifted the geometry.
Their "ribbon Y stays flat this round" note was removed because this
task explicitly requires the road mesh to carry y — see consumer gaps
below for what the game layer still owes.

## Data (`src/data/tracks.js`, Spa only)

- `elevation: [55, 57, 59, 60, 60, 59, 56.5, 53, 47.5, 42, 36.5, 35, 53,
  73, 81, 91, 99, 102, 96, 88, 80, 74, 69, 64, 59, 54.5, 51, 46.5, 42,
  38, 34, 30.5, 28, 22, 14, 7, 0, 5, 13, 23, 32, 37.5, 41.5, 44, 45, 47,
  50, 53, 54]` — one centreline height per control point (49), metres
  above the lowest point (Paul Frère exit, CP36 = 0). Parallel array, so
  `controlPoints` stay `[x, z]` for minimap/select/scenery consumers.
  (An `[x, z, y]` triple would be misread by track.js as `[x, y, z]` and
  by minimap as z=y — do not use triples in shipped data.)
- Source: `recon/tracks/spa-circuit.md` §Elevation profile +
  `spa-corners-deep.md` corner table (S/F +55, La Source +60, Eau Rouge
  +35, Raidillon crest +75, Les Combes summit +102, Pouhon +52→+38,
  Fagnes +28, Campus/Paul Frère 0–10, Blanchimont +25→+35, Bus Stop +45).
  Values are pinned to the shipped spline's corner positions, which are
  compressed vs real apex metres (Eau Rouge at s≈840 vs real 1014), so
  local grades run slightly steeper than the real smoothed profile.
- `reliefM: 102` added to the Spa entry. Header comment documents the
  parallel-array convention for future circuits.

## Sampling / interpolation (`src/world/track.js`)

- Elevation now interpolates with a periodic monotone cubic
  (Fritsch–Carlson/PCHIP, `makeMonotoneProfile`) instead of smoothstep.
  Smoothstep forced grade=0 at every control point and peaked at 1.5×
  segment secant — Raidillon measured **22.7%** and the Kemmel climb
  pulsed flat at each CP. PCHIP: grade continuous, zero only at true
  summits/valleys, never overshoots authored extremes (relief stays
  exactly 102). Width profiles still smoothstep.
- Per-control-point y is keyed by the CP's true arc-length progress on
  the spline (dense segment starts), not chord fraction.
- `lengthM`/`s`/`progress` remain **horizontal (plan)** measures;
  `grade` = dy per horizontal metre (road-gradient %). Lap length is
  unchanged by elevation.
- y + grade now carried by: `samples[]`, `pointAt()`, `racingLine[]`
  (grade added; y was teammate's), `sampleSurface()` (teammate's),
  `gridSlots()` (grade added), `pitBox`/`startPose` (grade added).
  `computeSpline` also returns `elevation {minY,maxY,reliefM}`;
  `buildTrack` returns `elevationRange {min,max,relief}`.
- No banking/camber: y is centreline height at every lateral offset;
  `sampleSurface(x,z).y` is the centreline y at that progress even
  off-track on grass/gravel.

## Geometry (all track-owned meshes climb)

Road ribbon, pit lane + entry line + wall cap, kerbs (incl. tricolore
exit), green aprons, gravel, pit wall/fence/nose caps, blend lines,
checker, grid/pit-box outlines (grade-sloped paint), Armco, barrier
posts, tyre stacks, sausage kerbs, catch fencing + posts, start gantry,
distance boards, marshal huts. `ribbonGeometry` takes per-point edge
elevations (`ly/ry`, constant offset on top) and computes normals, so
slopes shade as slopes. `wallGeometry` takes per-point base y.
Ground plane drops to the circuit low point when relief > 1 m, and a
grass verge/embankment strip (road edge → past Armco, −1.8 m outer
drop) hugs the elevated road so the ribbon never floats. Flat circuits
(relief ≤ 1) build exactly as before (verified on a synthetic flat
def: road y = 0.02 everywhere, no verge).

## Probe results (node, three via loader mapping; geometry built headless)

Spa: length **7004.7 m** (plan), y **0.00…102.00**, relief **102.0**,
climbing **127.0 m/lap** (recon ~137), grade **−7.97%…+16.54%**.

| point | s (m) | y (m) | grade |
|---|---|---|---|
| Start/finish | 0 | 55.0 | +1.0% |
| La Source | 301 | 60.0 | 0.0% |
| Eau Rouge valley | 840–868 | 35.0 | ~0% (compression) |
| Raidillon mid | 940 | 41.5 | +15.3% |
| Raidillon peak grade | 968 | 46.0 | **+16.5%** (recon local 15–18%) |
| Raidillon crest (CP13) | 1168 | 73.1 | +5.8% (blind crest, lightens) |
| Kemmel | 1541 | 85.9 | +3.3% |
| Les Combes summit | 2150 | 102.0 | −0.5% |
| Bruxelles | 2837 | 71.2 | −3.2% |
| Pouhon | 3789 | 42.3 | −3.6% |
| Fagnes | 4378 | 28.0 | −2.2% |
| Campus | 4889 | 7.5 | −3.8% |
| Paul Frère (low) | 5093 | 0.0 | 0.0% |
| Blanchimont | 5715 | 23.3 | +5.0% |
| Bus Stop | 6451 | 45.1 | +1.6% |

Steepest descent −8.0% at s≈468 (La Source exit; compressed geometry —
real drop is spread over ~650 m, shipped ~510 m).
Road mesh verts y 0.02…102.02, min normal Y 0.986 (all up-facing).
`sampleSurface`/`racingLine`/`gridSlots`/`pitBox` at Raidillon/grid
return matching y+grade (grid[0] y=54.86, grade +0.98%).
All 9 circuits in `TRACKS` build headless with road mesh following
their elevation (Monza 5–10.5, Brands 0.5–14, RBR 0–65, Laguna 3–55…).
`node --check` passes on both edited files. No browser/visual check
(RAM rule) — screenshot QA still owed by reviewers.

## Consumer gaps (documented, NOT edited — other owners)

The road now climbs up to 102 m; these consumers still ignore y/grade,
so **cars will visually drive under/through the road until fixed**:

1. `src/core/game.js` — `_surfaceAt()` copies surface/grip/progress/
   lateral/heading/curvature/distance/s but **not y/grade**;
   `_startPose()` drops startPose y; `_focus.set(x, 0, z)` ×4.
   Fix: copy `out.y/out.grade`; after physics step set
   `state.y = surface.y` (smooth/interpolate) and pitch from
   `Math.atan(surface.grade)`; seed grid/menu car y from gridSlots.
2. `src/physics/vehicle.js` — `surfaceInfo()` reads only name/grip; no
   grade force (no `−m·g·sin(atan(grade))` longitudinal load, no crest
   unloading/compression grip change), state has no y/pitch.
3. `src/race/ai.js` — line preprocessing keeps x/z/speed/heading only;
   target speeds ignore grade (AI will be too fast downhill into
   Bruxelles/Bus Stop, too slow up Raidillon/Kemmel if physics gains
   grade force). `racingLine[].y/.grade` are there when wanted.
4. Already y-ready, no change needed once state.y is set:
   `carMesh.js syncCarMesh` (`state.y`, default 0), `cameras.js`
   (chase/cockpit/TV all offset from `state.y`, min-Y clamp),
   `scenery.js` (`pointAt().y` propagates through frameAt/place).
5. `src/world/skidmarks.js` — fixed `this.y = 0.046`; marks/puffs will
   sit at y≈0 under an elevated road. Needs per-mark surface y.
6. Ghost/replay + particles: not audited for y; check when game sets
   state.y (ghost mesh likely follows recorded state).

## Known gaps / limits

- Terrain is a verge shoulder (~25 m) + low ground plane, not a
  heightfield: beyond the verge, Les Combes sits ~100 m above the
  plane (reads as valley, but no hillside cut/fill, no stream gully at
  Eau Rouge). Scenery trees/stands follow `pointAt().y` near the track;
  far ground cover/hills unverified against the dropped plane.
- No camber/banking (Rivage adverse camber, Raidillon support absent).
- Elevation is smoothed recon profile, not survey; crest y=73 vs recon
  +75 (CP13 sits just past crest), climbing 127 vs ~137 m/lap.
- Pit lane follows centreline y (real Spa endurance pits descend
  separately); pit building is scenery's — verify it uses pitBox.y.
