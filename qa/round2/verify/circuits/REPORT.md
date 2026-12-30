# Round2 T2-A3 — Circuits/env verification (Spa + Brands Hatch, un-mirror fix)

Method: harness flock, ONE browser per session, low quality (`applySettings({quality:'low'})`),
960×540 SwiftShader. `verify.mjs` (Spa clear race grid + teleport stops; session killed by
runtime restart after Spa, Brands dump captured) + `verify2.mjs` (Brands clear/dusk, Spa
rain-night; completed, lock released). Teleport stops (`vehicle.reset` at `track.pointAt`)
because keyboard laps are infeasible under SwiftShader dilation (fast-circuit R3). Teleporting
in race mode triggers the drive-through-penalty/blue-flag banners visible in corner shots —
method artifact, not a circuit bug. Logs: `verify.log`, `verify2.log`. No code fixes made
(none trivial/claimed in scenery.js; verification only). No git.

## Verdicts vs recon

### Direction / un-mirror — PASS (both clockwise, visually + measured)
- Offline spline (`qa/reviewers/circuits-env/measure.mjs`): Spa 7,005 m net **+360°**,
  Brands 1,929 m net **+360°** (recon: Spa 7,004 m clockwise, Brands Indy AC 1,929 m clockwise).
- In-browser heading delta ±90 m around each named corner (verify2.log dumps):
  - Spa: La Source **R130°** (recon R hairpin ~145°) → Eau Rouge-Raidillon R21° net
    (L kink + R crest) → Kemmel ~straight → Les Combes L84° net (R-L complex) →
    Bruxelles R46° → Pouhon **L40°** → Fagnes L43° net → Campus R25° →
    Blanchimont L21° → Bus Stop L85° net (R-L chicane). Sequence matches recon order/directions.
  - Brands: Paddock Hill **R51°** → Druids **R70°** → Graham Hill L7° (weak, see below) →
    Cooper Straight R17° (spurious bend) → Surtees L1° (nearly straight in window) →
    Clearways R68° → Clark R40°. Majority-R clockwise sequence correct; Graham/Surtees
    lefts are too weak/open (radii too open, as circuits-env round-2 already measured).
- Visual: `spa-la-source.png` road hairpins right with red/yellow kerbs + green apron;
  `spa-raidillon-kemmel.png` bends right past gravel; `brands-paddock-hill.png` and
  `brands-druids.png` both right-handers with red/white kerbs inside-right; minimaps in all
  shots show recognisable Spa/Brands-Indy outlines with the dot travelling the correct way.
  Pre-fix mirrored versions turned left at all of these — fix is real in the shipped build.

### Grid / pit straight — PASS with scale caveats
- `spa-grid.png` / `spa-pit-straight.png`: 6-car grid, start gantry + lights, single pit
  building right (PADDOCK), main grandstand left — pit dedup + scenery side +1 verified
  visually (no duplicate pit building). Brands likewise (`brands-grid.png`,
  `brands-pit-straight.png`): pit block + tower right, stand left, Brabham Straight curving
  right ahead. Brands pit tower still monumental vs recon single-storey garages (known).
- Scenery dumps: Spa profile=spa, houses 0, blimp 0, floodlights 2, cornerGrandstands 2,
  forestWallTrees 271; Brands profile=brands, houses 0, blimp 0, floodlights 1,
  spectatorBanks 4. Round-1 density fixes present. At low quality (qualityScale 0.16)
  trees/grass are sparse and hills are bare green domes — judge density at medium+.

### First corners — PASS direction, FAIL elevation (known structural)
- La Source/Eau Rouge/Raidillon and Paddock/Druids all turn the recon way with correct
  kerb palettes (Spa red/yellow, Brands red/white, no sausage kerbs visible).
- Still completely flat: no La Source→Eau Rouge descent, no Raidillon climb, no Paddock
  plunge (recon Spa relief ~102 m). Needs spline-y support in track.js — unchanged, structural.

### Headlights at dusk — PASS (wiring), weak visual pool
- Brands clear 18:00 (`brands-dusk-headlights.png`): env preset=clear clock=18 sunEl=11.5°
  headlightsNeeded=true hlFactor=0.239, headlightsOn=true, spot intensities [260,260].
  The round-2 `environment.headlightsNeeded` fix in game.js is verified live — clear 18:00
  no longer leaves lamps off. Visually the pool is faint against the still-bright dusk sky
  in chase cam; not the ACC-style pools+wet-specular bar, but lamps are on.
- Clear noon control: headlightsNeeded=false, on=false, spots [0,0] at both circuits. ✓

### Weather rain — PASS rain, FAIL "night" when timeClock present
- Spa rain (`spa-rain-night-headlights.png`, `spa-rain-la-source.png`): preset=rain,
  rainAmount=1, fog 0.00457, gripFactor 0.735, headlightsNeeded=true, lamps on [260,260].
  Visible rain streaks, grey murk, pale wet road, red/yellow kerbs at La Source. ✓
- But config timeOfDay='night' + timeClock=18 rendered as dusk-grey, not night:
  sunEl=11.5°, isNight=false — the exact clock (clamped 8–18 in `_normalizeConfig`)
  overrides the coarse night enum in environment.set. Anyone passing both (as the old
  circuits-env drive.mjs rain-night variant did, timeClock 22→clamped 18) gets dusk rain,
  never night. True night needs timeOfDay='night' with NO timeClock. Flag for race-setup/
  environment owners; not fixed here (outside scenery.js trivial-fix allowance).

### Console errors — PASS
- Session 2 (Brands clear/dusk + Spa rain): `errors none`, `warnings 0`.
- Session 1 (Spa clear): boot errors [], none logged before runtime-restart kill.
- Screenshot protocol caps (60 s) hit on grid/dusk/rain-night shots under SwiftShader/RAM
  thrash; the pending captures still wrote valid PNGs seconds later. All 14 shots present.

## Screenshots (this dir)
spa-grid, spa-pit-straight, spa-la-source-approach, spa-la-source, spa-eau-rouge,
spa-raidillon-kemmel, brands-grid, brands-pit-straight, brands-paddock-approach,
brands-paddock-hill, brands-druids, brands-dusk-headlights,
spa-rain-night-headlights, spa-rain-la-source (.png)

## Remaining known gaps (unchanged, from circuits-env REPORT)
Radii too open (Les Combes/Bruxelles/Fagnes/Campus, Paddock/Druids), Bus Stop early
(0.921 vs recon 0.956), Graham/Surtees lefts weak, flat elevation everywhere,
Brands pit tower overscale. None are regressions; un-mirror + headlight + pit-dedup
fixes all verified live.
