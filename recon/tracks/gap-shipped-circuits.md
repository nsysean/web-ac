# GAP — shipped circuits vs recon/tracks deep files (Wave3 R4)

Scope: light recon only. Inspected `src/data/tracks.js`, `src/world/track.js`,
`src/world/scenery.js` vs `recon/tracks/{circuit-roster-layouts,monza-fast-circuit,
monza-corners-deep,spa-circuit,spa-corners-deep,remaining-tracks-scenery-deep,
technical-gp-kerbs-barriers,base-tracks-layouts-deep}.md`. No code changed.
Geometry below was measured by re-evaluating the shipped closed uniform
Catmull-Rom exactly as `computeSpline()` does (arc-length resample ~4 m,
curvature smoothed as in code; "peak R" = tightest smoothed radius within
±120 m of the named `progress`; turn sign at control points, + = right).

## 0. What is actually shipped

Only **3 of AC's 45 layouts** (`circuit-roster-layouts.md`): Monza GP,
Spa-Francorchamps GP, Brands Hatch Indy. No GP Brands, no Silverstone/
Mugello/Imola/etc. — roster gap is total outside these three; this file
audits only the three shipped.

| Circuit | Shipped length (measured spline) | Recon/AC length | Width shipped | Recon width | Control pts | Named corners shipped / real turns | Net heading change |
|---|---|---|---|---|---|---|---|
| Monza `monza` | 5,793.8 m ✓ | 5,793 m | 12 m ✓ | 10–12 m (AC 12) | 38 (avg chord 152 m) | 7 / 11 | **+360° (clockwise ✓)** |
| Spa `spa-francorchamps` | 7,005.5 m ✓ | 7,004 m | 14 m ✗ | real 10–12, mean ~11; AC database 15 | 26 (avg chord 269 m) | 9 / 19 | **−360° (anti-clockwise ✗)** |
| Brands Indy `brands-hatch-indy` | 1,943.8 m | AC 1,929 m (+15 m); real ~1,944 | 11 m ✓ | 11 m | 20 (avg chord 97 m) | 5 / 6 | **−360° (anti-clockwise ✗)** |

Headline: lengths are nailed (uniform scaling, header comment in tracks.js
is honest), but **shape, handedness, corner radii/directions, elevation and
per-corner furniture are not**. Spa and Brands are mirrored loops; Monza is
clockwise but its chicane/Lesmo/Ascari complexes turn the wrong way
internally. All three are dead flat (`controlPoints` are `[x,z]`, spline and
every ribbon/wall/stand sit at y≈0) — Spa's 102 m relief, Brands' Paddock
plunge and Monza's ~12.8 m are all absent. Width is one constant per circuit
(no chicane pinch, no entry flare). Kerbs/gravel/Armco/boards/stands are
curvature-generic, not per-corner.

Renderer facts used below (track.js): kerb 1.2 m wide both sides wherever
smoothed R<~220 m (dilated), profile 0.03→0.09 m; green apron 2.2 m both
sides; gravel outside only, R~45–330 m, out to halfWidth+11.5 m; Armco both
sides at halfWidth+13 m everywhere (Monza 19.0 m, Spa 20.0 m, Brands 18.5 m
from centreline); sausage domes ~0.12 m inside every apex with R<~85 m;
catch fence only ds −130…+90 m at start (+ pit wall fence); pit lane right
side only, ds −150…+120 m (270 m, same all circuits), 13 painted pit boxes
(ds −90…+90 step 15), 20 grid slots painted; braking boards outside-only,
200/150/100/50 or 150/100/50 by generic curvature/speed test (no 250 board
exists; `60` texture built, never used); checkpoints fixed 0.25/0.50/0.75.
Scenery facts (scenery.js): per-circuit profiles exist (stands/banks/
bridges/banking/avenues/forest-wall/mist/stream) — good skeleton — but every
grandstand is the same roofed cantilever (rows 7–11, width 44–94 m), pit
building is one 11.5 m block + 23 m timing tower (length 152/134/86 m),
plus generic houses, billboards (~12–20), low ad boards, floodlights
(~7–16), marshal huts and a blimp at every circuit.

**Internal contradiction (all 3):** track.js pit lane + its own pit building
(96 m, 11 m tall, tower) are on the **right** (`pitLat0/1`, anchor
`pitLat1+9.5`); scenery.js places its (second) pit building preferring side
**−1 = left** (`placeStructure(..., pitProgress, -1, barrier+9, …)`) and the
main grandstand opposite it. So as shipped there are two pit buildings, the
scenery one across the track from the pit lane, and the main stand on the
pit-lane side. `placeStructure` also silently flips any stand/bank/pit to
the opposite side if the preferred side is blocked — wrong-side stands are
possible with no warning.

## 1. Corner-by-corner completeness

Legend: ✓ matches recon · ~ present but wrong size/place · ✗ wrong
direction/shape · — missing. "Shipped R" = measured peak radius; target R
from deep files (build-spec where recon says no official radius).

### 1a. Monza (11 turns, 7R/4L, clockwise) — progress placement good, complexes inverted

| Turn | Recon target | Shipped | Verdict |
|---|---|---|---|
| T1–2 Prima Variante / Rettifilo | R 90° then L elbow, R 15–25 m, apex ~70–86 km/h, tricolore kerbs, escape road + 2.5 m gravel strip LHS, boards 200–50, stands 6A/B/C inside + 8A/B outside | progress 0.137 (794 m) ✓; control turns −28°/+58°/+26° = **L-R-R**, peak R 41 m; generic red/white kerb + yellow/red sausages; stand 64 m×9 rows one side | ✗ direction + radius (2× too open, slowest corner not slowest enough) |
| T3 Curva Biassono / Grande | R ~300 m, flat-out 300–330, minimal kerb, green/asphalt runoff, pine/oak walls, no stand bowl | 0.232, peak R **907 m** (effectively straight; west side is a 154 m-chord straight x=−1012), spectator bank placed here | ✗ far too open; bank where recon says no bowl |
| T4–5 Seconda Variante / Roggia | L-R narrow S, R 20–40 m, 110–130 km/h, footbridge over braking (100 m board beyond it), 2.5 m gravel strip RHS, stands 9/10/33 | 0.324 (1,877 m) ✓; turns −46°/+68°/+59° ≈ L-R but peak R 39 m; footbridge at corner−70 m ✓; stand 52×8 | ~ closest chicane; still ~1.5× too open, gravel strip not modelled |
| T6 Lesmo 1 | R 75 m, blind, slight banking, apex ~180–217, gravel+green exit, stand 34 outside, ~200 m after Roggia | 0.368; turns −24°/+24° around Lesmo points = **L-R wiggle**, peak R 121 m **L**; bank not stand; no banking | ✗ wrong direction/radius |
| T7 Lesmo 2 | R 35 m (tighter than Lesmo 1), apex ~160–204, all exit kerb, stand 10-bis inside | 0.420; peak R 190 m L — **faster than shipped Lesmo 1** (racing-line v≈179 vs 142 km/h), order reversed vs recon | ✗ |
| Serraglio kink | L >600 m, flat, **under Sopraelevata north banking**, gateway, stand 11 | Not a named corner; north straight dead straight z=−575; banking wall + concrete bridge built Lesmo2→Ascari at barrier+31 m, slab rx −0.62, crest ~11.9 m ✓ signature present | ~ prop ✓, kink/name/stand — |
| T8–10 Variante Ascari | L-R-L, R 60–120 m, ~185–220 through, flat kerbs (2024) / historic 10 cm drain, stands 12–16 + covered 18, widened exit | 0.570 (3,302 m) ✓; turns +51°/−64°/+60° = **R-L-R (mirrored complex)**, peak R 40 m (too tight, chicane-like not esse) | ✗ direction + radius |
| T11 Curva Alboreto / Parabolica | R ~180° opening R 60→150 m, entry ~180, apex 215–240, exit 285, long inside kerb, tricolore/green exit + gravel, stands 21A–E/22 covered/23/24 covered, kart track, floodlights | 0.767 (4,444 m); peak R **423 m**, collinear pit straight from x=858→−766 = **1,624 m** vs recon start straight 1,194.40 m Parabolica-exit→Rettifilo; stand 66×9 | ✗ too open/too early; pit straight ~430 m too long, corner compressed into it |
| Pit straight / pits | Pit building + glass tower, Centrale 1 + Laterale 4/26 covered opposite, Piscina 5, gantry, 26 pit boxes (AC) | Gantry ✓, checker/grid 20, 13 pit boxes, two pit buildings opposite sides (see §0), main stand 94×11, avenues of poplars ✓, pond ✓ (Piscina-ish), no Piscina building/kart track | ~ |

Monza scenery/kerb gaps: no tricolore exit kerbs (`#009246/#F4F4EF/#CE2B37`)
anywhere — palette is red `#c1272d`/white `#f4f4ef` only (those two hexes
are exact); sausages yellow `#ffc400`/red `#d92323` are pre-2024 historic,
shipped at every tight apex incl. Lesmos — recon: 2024 flat kerbs, sausage
only as AC-era toggle at Rettifilo/Roggia/Ascari. Asphalt `#333336` vs recon
`#2B2B2E`; grass `#4a7a34` vs `#4A7C3A` ~; gravel `#b8a888` ✓; apron
`#1e7a46` vs `#1F7A3A` ~; Armco texture has red/white top band vs plain
galvanised `#9AA0A6`. Stands: 5 roofed (main+Rettifilo/Roggia/Ascari/
Parabolica) vs ~20 named, mostly open bleachers, 8 covered; no Lesmo
stands, no Centrale/Laterale pair, no screens. Houses 0.15 + blimp +
floodlights 0.35 in a walled royal park — recon: no city/houses, floodlight
poles only Ascari/Parabolica. Tree lat barrier+7…82, pineShare 0.16 ✓-ish.

### 1b. Spa (19 turns, clockwise, 102 m relief) — mirrored, under-sampled, 10 corners missing

Shipped bbox 2,151×2,001 m (near-square) vs recon elongated irregular loop,
narrow NW waist + big southern lobe. 26 control points cannot form 25–55 m
radii: every tight corner is smoothed away. Named progress vs recon apex
distance (spa-circuit.md table, /7,004 m):

| Turn | Recon target (apex m / progress, R, elev.) | Shipped | Verdict |
|---|---|---|---|
| T1 La Source | R hairpin ~145°, 359 m / 0.051, R ~25 m, 75–90 km/h, +60 m, boards 150/100/50 left, covered stands outside, pit exit inside, gravel at exit kerb | 0.044 (308 m) ~; single point [565,588], chords 305/340 m, peak R **1,427 m L** — no hairpin, no braking (racing line capped at Vmax) | ✗✗ |
| T2 Eau Rouge | L kink over stream bridge, 1,014 / 0.145, R ~180 m, +35 m valley, 1.6 m apex kerb | merged into "Eau Rouge-Raidillon" 0.093 (652 m), peak R 317 m L; stream prop beside track ✓, no bridge under track, no compression (flat) | ✗ place/shape/elev |
| T3–4 Raidillon | R climb 15% then L blind crest, 1,119/1,259 / 0.160/0.180, R ~140/220 m, +35→+75 m, 4,600 covered stand at top | same single sweeper point; no climb/crest/stand (bank at Eau Rouge instead) | — as distinct corners |
| Kemmel Straight | 1,050 m gentle R kink, ~1,350–2,300 m / 0.193–0.328, +75→+100, boards 250/200/150 left | named "corner" at 0.172 (1,205 m) before the straight; shipped east side ~550 m of straight then Les Combes at 2,039 m — straight ~half length, kink L | ✗ |
| T5–7 Les Combes/Malmedy | R-L-R, 2,389/2,474/2,629 / 0.341/0.353/0.375, R 55/70/120 m, summit +102 m, buttons, gravel at kerb, stand | 0.291 (2,039 m), turns +29/−68/+73/−40 ≈ R-L-R ✓ direction, peak R 57 m ✓-ish; Malmedy not named; bank not stand; flat | ~ best Spa complex; 350 m early, no summit |
| T8 Bruxelles (ex-Rivage) | R long off-camber downhill, 3,009 / 0.430, R ~90 m long arc, 120–145 km/h, +75 m | 0.385, **L hairpin folding back south** (code comment says so), peak R 52 m L — tightest corner on shipped Spa, wrong type/direction | ✗✗ |
| T9 Jacky Ickx | L kink downhill, 3,269 / 0.467, 185–220, exit gravel at edge | — (descent points only) | — |
| T10–11 Pouhon / Double Gauche | L-L one arc, 3,814/4,044 / 0.545/0.577, R 260/210 m, 255–285, +52→+38, Silver stand + hill | 0.523, **R** peak R 327 m; bank ✓ | ✗ direction (mirror), single apex |
| T12–13 Fagnes / Pif-Paf | **R-L** (deep file correction), 4,494/4,634 / 0.642/0.662, R 110/130 m, buttons + green concrete | — (middle straight points) | — |
| T14 Campus + T15 Paul Frère | R-R valley floor, 4,924/5,134 / 0.703/0.733, R 150/180 m, 0–10 m lowest, huge gravel, narrowed kerbs | single "Stavelot" kink 0.680, peak R 694 m L; name is the old T14 name — recon: do not build Stavelot as separate corner | ✗ name/shape |
| T16–17 Blanchimont | L-L sweeper, 5,909/6,164 / 0.844/0.880, R ~320 m, 285–310, gravel both parts, farm clearing | 0.796, L peak R 298 m ✓ radius/direction; single apex, 330 m early; bank ✓ | ~ |
| T18–19 Bus Stop / La Chicane | **R-L**, 6,699/6,774 / **0.956/0.967**, R 35/45 m, 70–85 km/h, hardest brake, Gold 6 stand, pit entry right | 0.831 (5,822 m) single L kink peak R 151 m (racing-line ~158 km/h), then 1,183 m pit straight; stand 48×8 ✓-ish | ✗✗ 880 m early, not a chicane |
| Pits/stands | F1 pits S/F + endurance pits La Source→Eau Rouge, Gold 1/9 opposite, La Source Gold 7/8 covered, Raidillon 4,600 covered, Les Combes stand, Pouhon Silver 3; 24 pit boxes | Main 72×11 + La Source 54×9 + Bus Stop 48×8 roofed; banks Eau/Les Combes/Pouhon/Blanchimont; no Raidillon/Les Combes/Pouhon stands, no endurance pits, 13 boxes/20 grid, duplicate pit buildings (§0) | ~ |

Spa kerb/scenery gaps: palette `#c1272d/#f2c230` vs recon `#C8102E/#FFD200`
(close, wrong); sausages red/yellow at R<85 m apexes — recon: **no sausages
at Spa**, inside buttons at Les Combes/Fagnes only; Armco red/yellow top
band wrong (plain `#9AA0A6`); asphalt `#333336` vs `#3A3D40`; grass
`#4a7a34` vs `#3F7A34`; gravel `#b8a888` vs `#B8A88F` ~. Forest wall at
barrier+16…48 m = 36–68 m from centreline vs recon walls 15–60 m from
**edge**; mist bands + stream ✓ ideas, but flat ground plane + horizon
hills, no terrain-following banks/ridges, no sector rain. Footbridge placed
at Kemmel−(−160 m) — recon: bridge inventory unverified, generic S/F only;
the one verified bridge (Eau Rouge stream) is not under the track.
Checkpoints 0.25/0.50/0.75 vs recon sectors 2,327/5,025 m = 0.332/0.717.

### 1c. Brands Hatch Indy (6 turns, clockwise, Kent woodland bowl) — mirrored, no plunge

Recon for Brands is thinner (remaining-tracks-scenery-deep §4 + roster; no
corner-deep file, no apex distances/radii/elevation in recon — radii below
are build-spec, flagged). Real Indy order: Brabham Straight → Paddock Hill
Bend R (plunge) → Druids R hairpin → Graham Hill Bend L → Cooper Straight →
Surtees L → Clearways R → Clark Curve R → Brabham Straight.

| Turn | Recon target | Shipped | Verdict |
|---|---|---|---|
| Paddock Hill Bend | Fast R, plunging, gravel, grass bank rising behind kerb `#557F36`, Paddock Hill stand (Megastore under) | 0.240 (467 m), **L** peak R 173 m, flat; stand 44×7 ✓ place, footbridge at Paddock−55 m (not in recon) | ✗ direction/elev |
| Druids | Slow R hairpin, Hailwood Hill bank, close Armco | 0.474 (921 m), L turns −37/−39°, peak R 32 m — radius plausible, direction mirrored; bank 42 ✓ | ~ radius, ✗ direction |
| Graham Hill Bend | Single L, gravel | 0.600; north edge wiggles +52/−46/+50/−46° = invented R-L-R-L esses, peak R 40 m R; bank 40 | ✗ shape |
| Cooper Straight | Named straight Graham→Surtees | — not named; west-side points | — |
| Surtees | L, gravel, Indy cuts Surtees→Clearways | 0.740, L peak R 171 m ✓ direction (only one), too open/fast; bank 38 | ~ |
| Clearways + Clark Curve | Two R corners onto Brabham Straight | merged "Clearways-Clark Curve" 0.890, **L** peak R 113 m; bank 46 | ✗ merged + mirrored |
| Brabham Straight / pits | Single-storey garages `#CFCFC8` + hospitality above, race control, Kentagon/Hailwoods, 4 stands total (Paddock/Pit Straight/Hailwoods/Desire Wilson), Southbank grass opposite pits; 24 boxes | Pit block 86 m×11.5 m + 23 m tower (monumental, recon: do not overbuild) + duplicate track.js pit building; main stand 58×11 + Paddock 44×7 roofed; no Southbank/Hailwoods/Desire Wilson; houses 0.3, blimp, floodlights 0.5 | ✗ scale/furniture |

Brands kerbs `#c1272d/#f2f0e9` vs recon `#C1272D/#F2F0EB` ~exact; red
sausages `0xb01e24` at tight apexes — not in recon for Brands (narrow
kerbs, banks/gravel/close Armco instead; barrier at 18.5 m from centre is
not "close"). Gravel `#b8a888` vs `#C4B294`; grass vs bank `#557F36`.
Length: set to AC 1.929 km if AC-clone is the goal (scale ×0.9923), or keep
1.944 and fix roster-facing copy — currently lengthKm/desc claim 1.944
while recon AC table says 1.929.

## 2. Ranked mismatches (worst first)

1. **Spa + Brands mirrored (net −360°)** — every majority-direction corner
   turns the wrong way (La Source, Bruxelles, Pouhon, Paddock, Druids,
   Clearways…). Fix is not a sign flip alone: shipped Blanchimont/Les
   Combes/Surtees already turn correctly, so mirror + re-pin those complexes.
2. **Spa corner inventory/shape** — 9/19 named, La Source R1,427 m (no
   hairpin), Bus Stop at 0.831 vs 0.956 and R151 m (no chicane), Bruxelles
   invented L hairpin, Fagnes/Ickx/Malmedy/Campus/Paul Frère missing,
   Kemmel half-length. Lap rhythm/braking zones unrecognisable.
3. **Zero elevation everywhere** — Spa 102 m (Raidillon 15%, blind crest,
   downhill braking), Brands plunge/bowl, Monza 12.8 m. Also no camber/
   banking (Lesmo 2–4°, Bruxelles off-camber, Pouhon).
4. **Monza complexes inverted/too open** — Rettifilo L-R-R R41, Lesmo L-R
   wiggle R121/190 (order reversed), Ascari R-L-R R40, Grande R907,
   Parabolica R423 + 1,624 m pit straight vs 1,194 m.
5. **Duplicate/opposite pit buildings + main stand on pit side** (§0);
   13 pit boxes/20 grid vs AC 26/24/24; identical 270 m right-side pit lane
   all circuits; no Spa endurance pits, no pit-entry/exit per-circuit side.
6. **Generic kerb/gravel/barrier system** — both-side kerbs+aprons wherever
   R<220 m, sausages at Spa/Brands (should be none; Monza historic only),
   no tricolore exits, no buttons, no 2.5 m gravel strips, Armco at fixed
   half+13 m (Brands/Lesmo/Blanchimont should be close, Parabolica/Raidillon
   deep), catch fence only at start vs in front of every stand.
7. **Grandstand system** — one roofed template everywhere; Monza open
   bleachers/8 covered/~20 stands and Spa Raidillon 4,600/Les Combes/Pouhon
   stands missing; Brands overbuilt (58×11 main + 23 m tower vs 4 small
   stands + grass amphitheatre); stands can silently flip side.
8. **Width constant** — Spa 14 m is neither real ~11 nor AC 15; no chicane
   pinch (Monza 9–10 m, Spa entries 13–15 m flare, Brands narrow pressure).
9. **Boards/signage generic** — outside-only (Spa/Monza boards are left-side
   runs), no 250 m board, boards triggered by curvature not named braking
   zones (La Source 150/100/50, Les Combes 250/200/150, Rettifilo 200–50,
   Roggia board beyond footbridge); billboard/floodlight/blimp/house density
   contradicts park/forest/club settings.
10. **Names/copy** — Spa "Stavelot" kink, Kemmel as corner, Bruxelles
    "hairpin" comment; Monza missing Prima/Seconda Variante, Biassono,
    Serraglio names; Brands Clearways-Clark merged, Cooper/Brabham missing;
    checkpoints 0.25/0.5/0.75 vs Spa sectors 0.332/0.717.

## 3. Exact corrections (build-spec)

**Geometry — all:** add per-point `y` (or `[x,y,z]`) + per-sample width and
barrier/runoff overrides keyed by named-corner progress; densify control
points to 15–30 m spacing at chicanes/hairpins, 60–100 m on straights
(Spa 90–130 pts total per recon; Monza ~70–90; Brands ~45–55). Keep spline
lengths by re-scaling after re-pinning (Monza 5,793 m, Spa 7,004 m,
Brands 1,929 m AC / 1,944 m real — pick one and label it).

**Spa:** mirror `z → −z` on all control points (keeps order, flips to
clockwise), then re-pin complexes to apex progress: La Source 0.051 R25,
Eau Rouge 0.145 R180, Raidillon 0.160 R140 / 0.180 R220, Kemmel straight
0.193–0.328 gentle R, Les Combes 0.341 R55 / 0.353 R70, Malmedy 0.375 R120,
Bruxelles 0.430 R90 long R (delete hairpin fold), Jacky Ickx 0.467 L kink,
Pouhon 0.545 R260 / 0.577 R210 L-L, Fagnes 0.642 R110 / 0.662 R130 **R-L**,
Campus 0.703 R150, Paul Frère 0.733 R180 (rename shipped "Stavelot"),
Blanchimont 0.844/0.880 R320 L-L (re-pin after mirror), Bus Stop 0.956 R35 /
0.967 R45 **R-L**. Width 12 m nominal (entries La Source/Bus Stop 14 m,
Kemmel/Pouhon 10–11 m) — or 15 m flat if strict AC-database clone; delete
14 m compromise. Elevation Y (m above lowest): S/F +55, La Source +60,
Eau Rouge +35, Raidillon crest +75, Les Combes +102, Malmedy +95,
Bruxelles +75, Ickx +62, Pouhon +52→+38, Fagnes +30→+28, Campus +10,
Paul Frère 0, Blanchimont +25→+35, Bus Stop +45→+55. Kerbs `#C8102E/#FFD200`,
green apron `#1F7A3A`, asphalt `#3A3D40`, gravel `#B8A88F`, grass `#3F7A34`;
**remove sausages**, add buttons (0.03–0.06 m discs) Les Combes/Fagnes,
1.6 m apex kerb Eau Rouge; boards left 150/100/50 La Source, 250/200/150
Les Combes (add `250` texture), Bus Stop left run; stands: add Raidillon
top covered (~4,600 seats ⇒ ~90 m×14 rows), Les Combes stand, Pouhon Silver
stand (keep bank), Blanchimont/Bus Stop Gold; forest wall barrier+4…45 m
from edge; checkpoints 0.332/0.717.

**Monza:** keep loop handedness; re-pin Rettifilo R-L R15–25 (offset apex
points ±12–18 m perpendicular, 20–30 m apart), Grande R~300 (bow west side
out, delete collinear x=−1012 run), Roggia L-R R20–35/R25–40 + footbridge
over braking with 100 m board beyond it, Lesmo 1 R75 / Lesmo 2 R35 both R
(delete z-wiggle −565/−596/−565; step the pair ~200 m apart, banking
2–4°), Serraglio L kink R>600 named, Ascari L-R-L R60–90/70–120/80–120,
Parabolica opening R60→150 with apex ~0.90 and pit straight shortened to
1,194 m exit→Rettifilo (move S/F/grid accordingly, keep total 5,793 m by
lengthening Grande/Serraglio runs). Width 12 m, chicanes 9–10 m, Grande/
Parabolica entries 13–14 m. Elevation: near-flat, Lesmo2→Ascari −4 m,
total ≤12.8 m. Kerbs red `#C1272D`/white `#F4F4EF` apex + tricolore exit
`#009246/#F4F4EF/#CE2B37` (Rettifilo/Roggia/Lesmo/Ascari/Parabolica exits),
green runoff `#1F7A3A`, asphalt `#2B2B2E`, gravel `#B8A888` ✓, banking
concrete `#8A8D8F`; sausages only as pre-2024 toggle at Rettifilo/Roggia/
Ascari (`#FFC400/#D92323`), default flat 0.02–0.05 m; 2.5 m gravel strips
Rettifilo LHS / Roggia RHS. Stands: open bleachers default, covered only
Centrale/Laterale/Parabolica/Uscita Ascari/Vedano; add Lesmo 34 + 10-bis,
Ascari cluster both sides, Piscina prop, kart track at Parabolica; houses
0, blimp off, floodlights Ascari/Parabolica only. Pit boxes 26.

**Brands Indy:** mirror `z → −z`, then re-pin: Paddock R (build R~90–120 m,
plunge −12…−15 m — build-spec, no recon elevation), Druids R hairpin
R~25–35 m at top of rise, Graham Hill single L (delete esses wiggle),
Cooper Straight named, Surtees L R~70–90 m (re-pin after mirror), Clearways
R and Clark Curve R as separate named corners, Brabham Straight named.
Width 11 m keep; length 1,929 m (AC) via ×0.9923 or relabel 1,944 m real.
Kerbs `#C1272D/#F2F0EB` narrow (0.8–1.0 m), **remove sausages**, gravel
`#C4B294` Paddock/Graham/Surtees, grass banks `#557F36` immediately behind
kerbs, Armco close (barrier half+6…8 m, not +13). Pit building single-storey
`#CFCFC8`, length ~86 m keep but height ~6–7 m + small control tower (delete
23 m timing tower or shrink to ~10 m); stands Paddock/Pit Straight/
Hailwoods/Desire Wilson small (≤44 m, ≤7 rows), Southbank + Hailwood Hill
grass banks; houses/blimp/floodlights ~0; pit boxes 24.

**Systems (track.js/scenery.js):** one pit building only, on pit-lane side
(scenery preferred side +1, or delete track.js `buildPitBuilding` and keep
scenery's, resized per above); main stand opposite pits; `placeStructure`
must not flip pit/main/corner stands to the other side silently — fail
loudly in stats. Per-corner runoff table (kerb width/side, apron, gravel
depth, barrier lateral, fence) keyed by corner name/progress instead of
curvature-only flags; catch fence in front of every stand + pit wall;
Armco plain `#9AA0A6`/`#B8BCC0` (delete kerb-colour top band); boards
per named braking zone with side + distances from deep files; grid/pit-box
counts per circuit (Monza 26, Spa 24, Brands 24); terrain mesh following
spline Y (track cut into hillside, banks/ridges ≥300 m at Spa) instead of
flat plane + horizon cones.

## Fix order for build:
1. Mirror Spa + Brands (`z → −z`), re-pin Blanchimont/Les Combes/Surtees; re-pin Monza Rettifilo/Lesmo/Ascari directions — handedness first, everything else anchors to it.
2. Densify + re-pin all corners to §3 apex progress/radius targets (Spa 19 named corners incl. Fagnes/Ickx/Campus/Paul Frère; Brands Clearways/Clark split; Monza Grande R300, Parabolica + 1,194 m pit straight); re-scale to exact lengths, set Spa width 12 m (or labelled 15 m AC), Brands length 1,929/1,944 decision.
3. Add spline Y + terrain following (Spa 102 m profile, Brands plunge/bowl, Monza ≤12.8 m) and camber/banking overrides.
4. Fix pits: single pit building on pit-lane side, main stand opposite, per-circuit pit-box/grid counts (26/24/24), Spa endurance pits; stop silent side-flips in `placeStructure`.
5. Per-corner kerb/runoff/barrier/fence table: tricolore Monza exits, Spa `#C8102E/#FFD200` + buttons + no sausages, Brands narrow kerbs/no sausages/close Armco, gravel strips, fence at all stands, plain Armco hex.
6. Grandstands/scenery per circuit: Monza open bleachers + Lesmo/Ascari clusters + Piscina/kart track, Spa Raidillon/Les Combes/Pouhon stands + forest wall closer, Brands 4 small stands + Southbank/Hailwood banks + single-storey pits; kill generic houses/blimp/floodlight density where recon says park/forest/club.
7. Boards/signage per named braking zone (incl. 250 m board, left-side runs, Roggia board beyond footbridge), corner names/aliases in HUD data, Spa sector checkpoints 0.332/0.717; re-measure spline (length, peak R per corner, net +360°) and update tracks.js header claims.
