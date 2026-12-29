# Nordschleife scaled-loop — GAP analysis + exact build spec (WAVE3 R4 WEB-AC)

Source: `nordschleife-sections-deep.md` (+ companion `nordschleife-hillclimb-drift.md`, kerb/barrier dimensions in `technical-gp-kerbs-barriers.md`). Reference only: original geometry, invented/generic UI names, no copied signage/graffiti/memorials. Real section names below are recon labels for ordering only.

**Verdict:** deep file is complete on *what/where in lap order* (31 beats, two km datums, configs, furniture grammar, conflicts flagged) and its closing paragraph is the right homage. It is **not yet buildable**: no spline, radii, camber, vertical curves, carousel cross-section, config topology, or counted scenery/perf budget. Spec below closes those without new research.

## Ranked gaps

### P0 — blocks any build
1. **No spline / closure.** No control points, headings, segment lengths or turn angles; a 31-beat loop cannot be laid out or checked closed (position + heading + elevation) from prose.
2. **Scaling contradiction unstated.** "~1:4, ≈5.2 km, 75 m elevation, 800 m straight" mixes scales: true 1:4 gives 5.208 km, ~500–625 m straight (1.9–2.5 km ÷ 4), and corner radii ÷ 4 (undriveable hairpins). Length must come from deleting straight/kink distance, **not** shrinking radii/width — never stated, so a builder will shrink the wrong thing.
3. **No corner geometry.** No radius, arc angle, camber/off-camber, width-per-section, or target speed for any beat; "fast left / tight right" cannot be meshed, AI-lined, or difficulty-tuned. Corner count also undefined (31 sections ≠ turns; real 73 named / ~154 kinks).
4. **Carousel is a photograph, not a mesh.** Banking disputed (17° vs 33°, correctly FAIL-flagged), but no chosen cross-section: gutter width/depth, apron width/height, entry/exit blend, slab-joint pitch/amplitude, grip/bump surface tags, or mini-carousel differentiation beyond "smaller/faster".
5. **Config topology missing.** Tourist A2B, Full, Endurance, Endurance Cup listed, but no branch/rejoin points for the GP link, no pit entry/exit, spawn/grid/reset placement, timing-loop positions, or how one spline serves all four. "Pit counts scaled 24/32-spawn tourist" is ambiguous (boxes vs grid vs spawn slots).

### P1 — blocks a correct-feeling build
6. **Elevation is beats, not a profile.** No chainage→height table summing to zero, no pitch lengths for −11%/+17% (averages over a section ≠ the pitch), no vertical-curve radii at crests/compression — so Flugplatz/Pflanzgarten "airborne" and Fuchsröhre bottoming are untestable. Altitudes given are section averages on a second datum; no scaled datum declared.
7. **Runoff/barrier offset per corner absent.** "Armco both sides, <1 m grass" is the real grammar, but no per-beat offset, kerb presence/profile, gravel/asphalt exception list, or track-limit rule — collision fairness and punishment level are undefined.
8. **Scenery uncounted, perf budget one number.** Companion says ≤150k tris visible; nothing on draw calls, instancing counts, LOD distances, texture/VRAM, shadow, fog/draw distance, chunking, or placement rules (tree band depth/density, spectator-bowl sizes, village/castle placement). Forest tunnel is the whole look and the whole cost — unbudgeted.
9. **Naming/datum decisions open.** Generic UI names promised but not mapped; km posts "0–20, single declared datum" on a 5.2 km loop would lie to the driver; section-sign text, braking-board distances, and graffiti density per beat unspecified.

### P2 — polish / systems
10. No sector splits, minimap sampling, AI racing line/speed profile, reset-to-track points, wrong-way, or replay-camera beats.
11. No surface-tag map (asphalt patches, concrete slabs, painted graffiti wet-grip, kerb rumble) or audio zones; weather/fog/night (valley fog, floodlights) mentioned as mood only.
12. No acceptance tests: lap-time target, jump/compression behaviour at speed, carousel drop-in speed window, closure tolerances, perf capture points.

---

## Exact scaled layout spec (closes P0–P1; original homage)

### Global parameters
- **Length 5,200 m** closed loop, clockwise, spline origin (chainage 0) at start bridge analogue; **31 beats in deep-file order, none dropped** (merges below). ~38 numbered turns.
- **Scaling rule:** compress straights/kinks only. Width **9–11 m** forest loop, **12 m** main straight, **14 m** GP link; radii are real-feel (min R18), never ÷4. Elevation **75 m** (low 0 → high 75), gradients preserved as short pitches.
- **Targets:** GT3 lap **2:35–2:50**, road car ~3:10; top speed on straight ~250 km/h GT3; slowest apex (Wehrseifen analogue) ~55 km/h.
- Spline authored as nodes every **10 m** (520 nodes): position, heading, width, camber, elevation, surface tag. Closure tolerance **<0.5 m, <0.5°, <0.1 m elevation**. Camber default +2% into turn; off-camber only where table says.
- Track limits = white lines (0.15 m, inside kerb edge); kerbs 1.0 m red/white (`#C1272D`/`#F2F0E9`, 1.0 m blocks, 0–0.05 m ramp) at apex+exit of numbered turns only; no sausage kerbs on forest loop.

### Section table (chainage m / length / min radius / width / end elevation m)
Elevations are scaled datum (0 = village low point). Pitch = steepest short grade inside beat; averages are gentler.

| Chainage | Beat (recon label → generic UI feel) | Len | Geometry | W | End elev |
|---|---|---:|---|---:|---:|
| 0–100 | Antoniusbuche/Tiergarten → Bridge Kink | 100 | fast L kink R180, under bridge at 0 | 11 | 64 |
| 100–270 | Hohenrain/T13/Sabine-Schmitz → High Chicane | 170 | R-L-R chicane R35/28/40, tight L R30, **highest point**, grandstand+pit complex outside | 11 | **75** |
| 270–550 | Hatzenbach → Stream Esses | 280 | 7 bends L/R R45–80, downhill, late apexes, pitch −9% | 9.5 | 58 |
| 550–660 | Hocheichen → Oak Bends | 110 | L-R-L R60/55/70, opens out | 10 | 60 |
| 660–770 | Quiddelbacher Höhe → Ridge Crest | 110 | uphill R120 over crest, vertical R≥180 (light, not airborne) | 10 | 53 |
| 770–910 | Flugplatz (+Kottenborn kink, merged) → Airfield | 140 | double-R R85/75 after crest, then fast L R110 | 10 | 55 |
| 910–1030 | Schwedenkreuz → Cross Left | 120 | very fast downhill L R95, near-blind entry, stone-cross prop outside | 10 | 49 |
| 1030–1150 | Aremberg (+Postbrücke prop) → Village Hairpin | 120 | hard brake, tight R R28, under bridge at exit, extra runoff outside (exception) | 10 | 40 |
| 1150–1350 | Fuchsröhre → Fox Hole | 200 | **−11% pitch × 80 m**, 3 flat kinks R≥150 straight-lined, compression vertical R≥120 at 1,260 (elev 28), climb out +8% | 9.5 | 34 |
| 1350–1550 | Adenauer Forst → Forest Esses | 200 | uphill R-L-R tightening R55/40/35, Armco closes in, spectator/camping bowl | 9 | 36 |
| 1550–1670 | Metzgesfeld → Field Lefts | 120 | two L R70→R45, downhill approach | 10 | 24 |
| 1670–1910 | Kallenhard/Spiegel/Dreifach-Rechts → Triple Right | 240 | long downhill R R50, L R60, 3 R as one arc R55/50/65, 3 landmark kerbs (miss-hit-miss) | 9.5 | 12 |
| 1910–2030 | Wehrseifen → Valley Left | 120 | steep downhill tight L **R18, slowest apex ~55 km/h**, spectator bank | 9.5 | 5 |
| 2030–2230 | Breidscheid/Ex-Mühle → Village Bridge | 200 | L at **low point 0** (~2,060), bridge, concrete wall, R uphill R45, heavy exit kerb, access-road gap in Armco | 10 | 15 |
| 2230–2310 | Lauda-Links → Climb Kink | 80 | fast slight L R160 on climb, generic/no memorial dressing | 10 | 18 |
| 2310–2440 | Bergwerk → Mine Right | 130 | tight R tightening R40→R30, little runoff, exit speed critical | 9.5 | 20 |
| 2440–2740 | Kesselchen → Long Climb | 300 | sustained climb, slight bends R≥140, pitch +9% × 100 m, forest walls, valley fog zone | 10.5 | 38 |
| 2740–2840 | Mutkurve → Courage Left | 100 | fast uphill L R80, flat only committed | 10 | 46 |
| 2840–2980 | Klostertal (+Steilstrecke prop) → Monastery Right | 140 | slight R R120 → tight R R38; disused steep branch as non-driveable pale tarmac scar + barrier across | 10 | 50 |
| 2980–3180 | Caracciola-Karussell → **Carousel** | 200 | see cross-section below; entry blend 35 m, arc ~130 m, exit blend 35 m | 10* | 60 |
| 3180–3380 | Hohe Acht (+Posten 147 hut) → High Climb | 200 | **+17% pitch × 50 m** out of carousel, L R60 → R R55, second-highest, marshal hut in bend | 9.5 | 72 |
| 3380–3480 | Hedwigshöhe → Viewpoint | 100 | R-L R65/60, now downhill, vista gap in trees | 10 | 68 |
| 3480–3580 | Wippermann → Bumpy Rights | 100 | two R R60/55, subtle bump strip (0.015 m) on line, generic painted logo decal on exit | 10 | 64 |
| 3580–3670 | Eschbach → Stream Left | 90 | long downhill L R75, stream prop inside | 10 | 56 |
| 3670–3820 | Brünnchen (2nd R = merged) → Spectator Bowl | 150 | R off-camber −3% R45 downhill → short straight → R R50 uphill blind; biggest bowl, car park, camping, extra runoff (exception) | 10 | 54 |
| 3820–3910 | Eiskurve → Ice Left | 90 | L R55, tree-shaded, damp-look surface tag (visual; grip −3% only in wet mode) | 9.5 | 52 |
| 3910–4080 | Pflanzgarten I → First Jump | 170 | crest vertical R140 at ~3,980 (elev 56, car light, brief unload ≤0.3 s at GT3 speed), R-L R80/70 | 10 | 52 |
| 4080–4200 | Stefan-Bellof-S → Second Jump | 120 | near-straight S R160/160 over larger crest vertical R120 at ~4,140 (elev 58) | 10.5 | 56 |
| 4200–4360 | Schwalbenschwanz/Kleines Karussell → Mini Carousel | 160 | R-L R60/55 (swallowtail), then mini-carousel L (below), spectators both sides, pedestrian tunnel prop | 10 | 58 |
| 4360–4500 | Galgenkopf → Gallows Right | 140 | one long R R85 tightening R70, early commit, **BTG gantry at 4,500** | 10.5 | 56 |
| 4500–5200 | Döttinger Höhe → Toll Straight | 700 | near-straight, slight rise/dip (±2 m), tourist layby/toll + car park right at 4,700–4,900, graffiti-densest, braking boards 300/200/100 into Bridge Kink | 12 | 62 (=0 chainage) |

\*Carousel total paved width incl. apron; see below. Elevation closes: straight ends 62 = origin. Sectors: S1 0–1,670, S2 1,670–3,380, S3 3,380–5,200. Timing loops at 0, 1,670, 3,380; minimap from 10 m spline nodes.

**Include/merge/cut ruling:** all 31 beats included. Merged (no separate geometry): Tiergarten→Bridge Kink, Kottenborn→Airfield kink, Postbrücke/Spiegelkurve/YouTube-Kurve/Posten 147 = props/signs only, Steilstrecke = non-driveable scar. Nothing else cut — rhythm *is* the track; length saved on Kesselchen/straight/esses spacing, not by deleting beats.

### Carousel cross-section (chosen values; real angle disputed 17–33°)
- **Big Carousel:** left arc **195°**, centreline **R32 m** (inner edge R27, outer R37). Inner **concrete gutter 3.4 m wide** (R27–30.4), pale slabs, banked **28° rising outward** (inside low — car leans into turn, visibly on its side), height gain across gutter ≈1.8 m. **Flat asphalt apron 5.0 m** (R30.4–35.4) at gutter-top height = slow/wrong line, then 1.6 m kerb/grass to Armco at R37. Entry: 35 m blend ramping down into gutter (drop-in); exit: 35 m blend climbing out onto +17% pitch. Slab joints every **6 m** along arc (~22 slabs), bump amplitude **0.02–0.035 m**, surface tag `concrete_slab`: grip ×0.97 dry, rumble audio, no launch. Apex speed 45–60 km/h in gutter; apron line ≥3 s slower. Invented "for wimps →" arrow decal on outside entry apron (generic text/art only).
- **Mini Carousel:** left arc **140°**, centreline **R24 m**, gutter **2.6 m** at **18°** (≈0.85 m rise), apron 4 m, joints every 6 m, blends 25 m. Faster (70–85 km/h), shallower — must feel different, not a copy-paste scale.
- Collision: gutter/apron both driveable mesh (no invisible walls); Armco at outer edge only; inner edge low kerb + grass bank, no barrier to clip.

### Barriers / runoff (per-beat rule)
- Default: grass verge **1.0 m** → Armco (double-rail, h0.85 m, posts 4 m, per technical-gp file) both sides; trees start ≥3 m behind Armco. Catch fence (h3 m above Armco) **only** at spectator/marshal zones: High Chicane, Forest Esses, Valley Left/Village Bridge, Carousel/Hohe Acht, Spectator Bowl, both Jumps, Mini Carousel.
- Exceptions (extra runoff, asphalt/gravel 6–10 m before Armco): Village Hairpin outside, Spectator Bowl outside, High Chicane outside, Toll Straight layby side. Concrete wall only at Village Bridge. Braking boards only where approach speed >180 km/h (High Chicane, Village Hairpin, Valley Left, Monastery Right, Toll Straight end).

### Configs (one spline + one GP link)
- **Full Loop:** 5,200 m closed; grid 24 on Toll Straight (4,550–4,950), pit lane at High Chicane complex (entry 4,980, exit 320, 16 boxes, 60 km/h limit line) — small Nordschleife-style pits, not GP pits.
- **Tourist A2B:** spawn 32 slots in toll layby (4,720–4,880), merge, timing **bridge (0) → gantry (4,500) = 4,500 m**, must-exit funnel after gantry back to layby; no closed lap, no pits. Resets to last beat entry.
- **Endurance:** Full + GP link branching at 270 (after High Chicane), rejoining at 4,980: 900 m, 14 m wide, R45/R70/R35, wide runoff, grandstand, 24 pit boxes → **6,100 m**. Character flip wide→narrow is the point.
- **Endurance Cup:** short GP link 600 m (branch 270, rejoin 4,980, R60/R40) → **5,800 m**, same pits.
- GP link is the only new geometry; if cut for scope, ship Full + Tourist first (deep file's 4-config list is not a v1 requirement).

### Scenery kit (counted, instanced)
- **Forest:** 2,600 trees (3 variants: conifer/deciduous/mixed, 2 LODs + billboard >250 m), band 3–25 m behind Armco, density highest Hatzenbach/Fox Hole/Long Climb, gaps at Viewpoint, Airfield, Toll Straight, Spectator Bowl. 800 bushes/ferns instanced at verge. Terrain ribbon 60 m each side, then fog + hill silhouette ring; castle silhouette inside loop visible from Long Climb/Viewpoint/Toll Straight only.
- **Props (shared meshes, no unique building per corner):** marshal huts ×14 (one per complex), bridges ×4 (start, post, village, ridge), section-name signs ×31 (invented names, one per beat, outside entry), distance boards every 500 m labelled true scaled km (0.5–5.0 — **not** fake 0–20), spectator bowls ×5 (grass bank + fence + flags), tents ×120 / campers ×40 / flags ×80 instanced at bowls, village clusters ×3 (18 houses total: valley, bridge, toll), toll booths ×4 + diner box ×1, car parks ×3 (toll, bowl, jumps; flat texture + instanced cars ×60 static).
- **Graffiti:** 1 decal atlas (16 invented tags/flags/dates), ~140 quads: 40% Toll Straight, 30% slow corners (Carousel entry, Valley Left, Village Bridge, Bowl), 30% scattered; asphalt + Armco; never memorials/names/logos. Wet-grip visual only.
- **Palette/light:** overcast-green Eifel, fog 250–650 m (denser Long Climb/valley), no floodlights on forest loop (GP link only).

### Performance budget (track only, excl. cars; 60 fps mid laptop)
| Item | Budget |
|---|---|
| Visible triangles | **≤150k** (road+kerbs 30k, terrain 35k, trees/bushes 45k, Armco/fence 15k, props/buildings 15k, decals/signs 10k) |
| Total scene triangles | ≤450k, chunked 13 × 400 m, frustum + distance culled |
| Draw calls | ≤120 visible / ≤180 total (Armco+kerb ribbons merged per chunk, all instanced sets 1 call each) |
| Textures | ≤64 MB VRAM: 1×2048 asphalt atlas, 1×2048 terrain/grass, 1×1024 graffiti, 1×1024 signs/hoardings, 1×1024 concrete/kerb; no per-corner textures |
| LOD / distance | trees LOD1 <120 m, LOD2 120–250 m, billboard 250–650 m, culled >650 m; fence alpha fades >150 m; Armco posts culled >200 m (rail ribbon remains) |
| Shadows | 1 cascade 2048 following car (1024 low); trees cast only <80 m; no shadow on decals/fence |
| Capture points | Spectator Bowl (densest), Toll Straight (longest view), Carousel (props+slabs) — all ≤150k/120 calls or cut trees first, never beats |

### Acceptance tests
Closure tolerances above; GT3 lap 2:35–2:50 with carousel gutter line fastest; Fox Hole compression no bottoming at flat-out kink speed, both jumps unload but land straight at GT3 pace; mini vs big carousel apex-speed gap ≥15 km/h; Tourist A2B timing triggers only bridge→gantry; perf captures pass; every beat identifiable from sign + scenery cue without real names.

## Fix order for build:
1. Author 10 m spline from section table (chainage/radius/width/elevation), verify closure + sector/timing loops; greybox drive GT3 lap-time check before any scenery.
2. Mesh road/kerbs/Armco ribbons per 400 m chunk with barrier-offset + runoff-exception rules; surface tags incl. slab/ice/graffiti zones.
3. Build Carousel + Mini Carousel to cross-section spec; tune drop-in, slab bump, apron penalty, +17% exit pitch.
4. Vertical-profile pass: Fox Hole −11%/compression, crest vertical radii (Ridge/Airfield/Jumps), Long Climb pitch; jump/bottoming tests.
5. Configs: Full grid/pits, Tourist A2B spawn/timing/funnel; GP link (Endurance/Cup) only after Full+Tourist ship.
6. Scenery kit instancing to counted budget (forest bands → bowls/villages/castle → signs/graffiti atlas); invented names/signage pass.
7. Perf captures at Bowl/Straight/Carousel vs 150k-tri/120-call budget; LOD/fog/shadow tuning; AI line + minimap + resets from spline nodes.
