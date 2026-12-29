# Technical GP circuits — Silverstone / Imola-style + kerbs, barriers, pit lane, grandstand, start gantry (AC reference)

Reference only. Genericise all sponsor text/logos. Images: `../images/tracks/techgp-*.jpg` (8, ≤1280w, q80, <300KB), sources JSON alongside.

## 1. Two archetypes to blend in WEB-AC

| Trait | Silverstone-style (open airfield GP) | Imola-style (park/hillside technical) |
|---|---|---|
| Length / turns / direction | 5.891 km, 18 turns, clockwise, Hamilton Straight start [1][2] | 4.909 km, 19 turns, anti-clockwise [3][4] |
| Terrain | Flat former bomber airfield, huge grass/asphalt run-off, wind, long sightlines [5] | Narrow ribbon by Santerno river/park, genuine elevation (~34 m Piratella→Acque Minerali cited), blind crests, walls close [3][4][6] |
| Signature | Copse→Maggotts/Becketts/Chapel high-speed L-R-L-R-L esses, then Hangar Straight→Stowe [1][2] | Tamburello/Villeneuve chicanes, Tosa hairpin, Piratella crest, Acque Minerali double-right, Variante Alta, Rivazza double-left [3][6] |
| Kerb lesson | Flat usable red/white apex kerb + small red sausage/bumps *inside* apex = do-not-touch; exit kerb = track-limit edge [7] | Tall/aggressive chicane kerbs everywhere; inside usable, exit rises and unsettles car; Variante Alta must be taken straight [6][8] |
| Scenery density | Low, distant: grandstands, Wing pit building, bridges, hoardings, tyre stacks only at selected turns [9] | Close: trees/park, gravel, concrete/Armco near line, houses/hills, small grandstands, marshal posts [3] |
| AC note | Kunos Silverstone + 2024 update: hotel/grandstands/Maggotts condos added, tyre barriers T3/T11/T13, cement run-off exits T1/T3/T4/T6/T7/T13, retextured barriers/banners/pit paint [9] | AC/ACEvo Imola: kerb work is defining feature — tall, everywhere, lap made/lost on them [6] |

Sources: [1] https://www.racedata.ai/blogposts/silverstone-track-map · [2] https://www.rwxqsgd5.com/silverstone-sim-racing-guide · [3] https://pit.report/circuits/imola · [4] https://news.racecontrol.gg/tracks/le-mans-ultimate-autodromo-internazionale-enzo-e-dino-ferrari-imola-track-guide/ · [5] https://motorsportworldmap.com/en/blog/silverstone-deep-dive · [6] https://www.assettocorsaevo.es/en/tracks/imola · [7] https://driver61.com/circuit-guide/silverstone-gp/ · [8] https://motorsportworldmap.com/en/blog/imola-deep-dive · [9] https://www.o21modelling.com/downloads/p/er45fxaun28taoh7y50rwws7cmzgve

## 2. Corner tables (scenery/kerb placement, not racing line)

### Silverstone GP (clockwise)
| # | Corner | Type / scenery cue | Kerb/barrier cue |
|---|---|---|---|
|1|Abbey|Fast R, flat F1 / lift GT3; Wing/pit exit nearby|2 small red apex bumps inside normal kerb; cement run-off exit [7][9]|
|2|Farm Curve|Fast L kink|3 red apex bumps; usable normal kerb, avoid sausage [7]|
|3|Village|Tight R, first heavy braking; grandstand backdrop|Red/white entry reference left; tyre barrier added 2024 [9]|
|4|The Loop|L hairpin, slow infield|Inside sausage punishes tight line; cement exit [9]|
|5|Aintree|L, flat, onto Wellington Straight|2 red bumps apex, use all normal R/W kerb [7]|
|6|Brooklands|Heavy-braking L, overtaking; braking boards R|Late apex sets Luffield; cement exit [2][9]|
|7|Luffield|Long slow R ~180°, grandstands infield/outside|Exit kerb temptation/track limits; cement exit [9]|
|8|Woodcote|Fast R kink past old pit straight/bridges|Flat, minimal kerb use|
|9|Copse|Very fast R, blind-ish, old pit-exit wall blocks view [7]|Entry kerb opens corner; 2 red apex bumps; strict exit limit [2][7]|
|10-11|Maggotts|L-R esses entry|Use all L kerb apex1, not sausage; apex2 red bumps [7]|
|12-13|Becketts|R-L? sequence core, slowest point tight R; Becketts grandstand outside (techgp-01/07)|Flat usable kerb, red bumps apex, bollards L reference [7]; tyre barrier T11/T13 in 2024 form [9]|
|14|Chapel|L exit onto Hangar Straight|Build speed, exit kerb/track limit|
|15|Stowe|Fast R, heavy braking from Hangar; Stowe grandstands|Exit limit deletion point [2]|
|16-17|Vale|L-R chicane-ish, heavy stop|Lock-up zone, aggressive kerbs|
|18|Club|Long R onto Hamilton Straight/Wing|Full-throttle exit kerb, stay inside white line [2]|

### Imola (anti-clockwise)
| # | Corner | Type / scenery cue | Kerb/barrier cue |
|---|---|---|---|
|1|Curva? kink|Flat R kink on start straight|Pit wall R/L, gantry, grandstand|
|2-4|Variante Tamburello|L-R-L chicane, heaviest braking, river/concrete history, Senna memorial/park outside [3][8]|Inside kerb usable incl. yellow sausage segments in sim guides; exit kerb rises/unsettles [4][6]|
|5-6|Variante Villeneuve|L-R chicane, trees/gravel close|Entry kerb use, all inside kerb, wide exit run-off kerb [4]|
|7|Tosa|Slow L hairpin, bottom of descent, grandstand/hill|Inside kerb, gravel outside, Armco/tyre behind|
|8-9|Piratella|R kink→blind fast L over crest, car light [6]|Green kerb piece usable, avoid sausage; gravel added 2024 [3][4]|
|10-13|Acque Minerali|Downhill double-R, lowest point, park/trees, trail-brake [3][6]|Apex kerbs + gravel outside; blind entry marker essential|
|14-15|Variante Alta|R-L chicane at hilltop, wall close [6]|Most treacherous/enormous kerbs; take straight or car launched sideways [6]|
|16|—|Fast descent kink|Armco/trees, braking boards|
|17-18|Rivazza 1/2|Linked downhill L-L, grass amphitheatre [8]|Trail-brake, light rear; gravel/tyre outside|
|19|R kink|Flat sweep to start/finish, pit entry|Concrete pit wall, catch fence, gantry|

## 3. Kerbs — paint, pattern, profile

Palette (approx. sampled/typical paint, weather/desaturate in-engine; not official FIA colour spec):
- Kerb red `#C1272D` / faded `#A63A32`; kerb white `#F2F0E9` / dirty `#D8D5CC`
- Sausage/bump red `#B01E24`, Imola yellow sausage `#E8B71A` / `#F2C230`, green apron `#1E7A46` / faded `#3E8E5A`
- Track white line `#EDEDE8`, asphalt `#33363A`–`#4A4D4F`, cement run-off `#9A9A94`, gravel `#C2B49A`, grass `#4A7C3A`–`#6FA04C`
- Armco galvanised `#B8BCC0`, tyre black `#1C1C1E` + white/red painted tyres `#E8E6DF`/`#B02A2A`, concrete `#A9A9A2`, catch-fence posts `#6E7478`

Patterns:
1. **Standard apex/exit:** alternating red/white blocks along kerb length, block ~0.8–1.5 m in game scale (readable at speed), kerb width 0.8–1.2 m apex, 1.0–1.5 m exit; slight camber/ramp 0.02–0.06 m high usable profile. FIA drawing ref: smooth-profile combination kerb 0.80 m wide rising to 0.12 m at apex behind bevelled kerb [10].
2. **Sausage/bumps:** 2–3 discrete low domes/blocks *inside* apex kerb (Silverstone Abbey/Farm/Aintree/Copse/Maggotts/Becketts) or segmented yellow blocks on chicane apex (Imola Tamburello) [4][7]. Height 0.08–0.12 m game, rounded, red or yellow, gaps show asphalt/green between.
3. **Chicane kerb (Imola):** wider 1.2–1.8 m, taller/stepped inner edge, red/white with green painted apron beyond; exit kerb crown rises — visual cue only, collision must not launch car unfairly [6].
4. **Exit apron:** kerb → green/white painted asphalt strip 1–3 m → grass/gravel/cement. Silverstone 2024: green/white + cement run-off at several exits [9]. Track-limit white line is *inside* kerb edge.
5. **Wear:** black rubber streaks on apex/exit kerb, chipped paint revealing grey concrete, dirt at outer edge. Repeat texture with 2–3 variants; never perfect stripes.

[10] https://www.scribd.com/document/515640737/List-of-Requirements-for-the-Circuit-Drawing-Published-on-18-12-2012-0

## 4. Barriers (layered, by risk)

| Type | Where | Build / dimensions (game) | Look |
|---|---|---|---|
|Armco / guardrail|Most perimeter, inside fast corners, straights; default AC line|Double-rail corrugated steel, top ~0.75–0.90 m, posts every 2–4 m (LOD: posts 4 m), offset 0.3 m behind rail; continuous ribbon following spline|Galvanised grey, vertical posts darker, occasional red/white end caps; sponsor banner may hang on spectator side only|
|Tyre wall / tyre barrier|Outside high-angle impact corners: Silverstone T3/T11/T13 [9], Imola chicanes/Tosa/Rivazza, hairpin exits|Min height 1.0 m FIA guidance, in front of permanent barrier, 5–6-pack bolted/strapped, belt-covered face [11]; game: 3 rows high (~1.05 m), 2 deep, tyre Ø0.65 m, staggered|Black stacks, some white/red painted rows, continuous black conveyor-belt front sheet is key modern cue [11]; top cover strip|
|Concrete wall|Pit straight/wall, Tamburello river side historically, bridge abutments, start straight|0.9–1.1 m high, 0.4–0.6 m thick, segment joints every 4–6 m|Pale grey, scuffs, painted white top edge / red-white at pit entry-exit noses|
|Catch fence|Above Armco/concrete in spectator/pit/grandstand zones|2.5–4.0 m above barrier, posts 3–5 m, slight inward lean at top in pit lane; alpha mesh texture, no collision beyond barrier|Fine diamond mesh, dark grey; support cables horizontal|
|Gravel trap|Outside slow/medium corners, Imola Piratella/Acque Minerali (expanded 2024) [3], Silverstone Luffield/Stowe|Depth visual 0.10–0.15 m below kerb, width 8–25 m by speed; raked lines|Pale beige, tyre furrows darker; slow surface tag|
|Grass / cement run-off|Silverstone fast exits (cement), Imola grass verges close to line|Grass 5–40 m Silverstone, 2–8 m Imola; cement panels with expansion joints|Mown stripes Silverstone; rough park grass Imola|
|Bollards / marker boards|Becketts L bollards [7], braking zones 150/100/50, pit entry|Bollard 0.6–0.8 m flexible, orange/white; boards 0.8×0.8 m on posts|Generic numbers only, no logos|
|Marshal post|Every 200–400 m / each complex, behind barrier gap|Small hut/platform 2×2×2.5 m, orange roof/sign, opening in fence|Tiny but strong scale cue|

[11] https://mailchi.mp/6c4947fd9d1c/asn-safety-bulletin-6499262 (ASN/FIA tyre-barrier guidance summary)

Barrier-by-risk rule (also used by AC track builders): Armco default, tyre walls at fast corners, concrete along pit straight, braking boards 150/100/50 [12]. https://tracks.simulate.zone/

## 5. Pit lane, buildings, grandstands, gantry, billboards

**Pit building — Silverstone Wing archetype:** 390 m long, 30 m at highest blade, 41 garages, race control/podium/media/hospitality, between Club and Abbey [13][14]. In AC scale compress: long low slab, folded/angled silver roof rising to one end, dark glass band above garage doors, garage rhythm is the readable cue. Imola archetype: lower, straighter 2–3 storey pit block, flat roof, smaller garages, trees/hill behind, grandstand opposite.
- Garage bay: 5–7 m wide × 4–5 m high door, recessed dark interior, team-colour panel above (generic blocks), pit box painted on apron 12×5 m, white/yellow lines.
- Pit lane: fast lane + working lane total 12–15 m wide; concrete apron lighter than track; speed-limit line/sign generic `60`; pit wall 0.9–1.0 m concrete + catch fence 2.5 m + debris screen; timing screens/stand on wall every ~15 m (small dark boxes on poles).
- Pit entry/exit: white blend line, red/white kerb nose, flashing-light pole, `PIT` generic sign; exit rejoins after T1 (Silverstone Abbey / Imola Tamburello approach) — keep sightline open.
- Paddock behind: transporter trucks (techgp-08), cabins, hospitality units, fences — low boxes, no logos.

[13] https://brscc.co.uk/brscc-to-debut-silverstone-wing/ · [14] https://www.worldsbk.com/en/news/2011/05/18/rea-and-toseland-inaugurate-new-silverstone-wing/974212

**Grandstands:** Silverstone: large temporary/permanent stands at Becketts, Abbey, Luffield, Stowe, Club, Hamilton Straight; exposed scaffold back (techgp-05), tiered bench seating, roof only on premium/main stands. Imola: smaller concrete/steel stands, main straight + Tosa/Rivazza hillside grass banks (techgp-06).
- Module: bay 10 m wide, 12–20 rows, row depth 0.8 m, rise 0.4 m/row, total depth 10–16 m, height 6–12 m; seat colour blocks (generic blue/red/grey) + crowd billboard/points; stairs aisles every 10 m; rear scaffold truss + banner strip; front catch fence.
- Place outside apex/exit with view down straight, never blocking braking-board sightline; set back behind run-off+barrier+fence (≥15 m Silverstone, ≥8 m Imola-style).

**Start gantry:** truss/beam spanning track+pit wall (~18–24 m), height clearance 5.5–6.5 m, 5 pairs start lights centre (black housing, red lenses Ø0.25 m), generic banner panel below/above (no sponsor), timing loop/checker strip on asphalt below, grid slots staggered 8 m rows, pole-position marker. AC Silverstone bridges carry circuit/game branding — replace with generic `WEB-AC` / chequer pattern [15]. https://www.facebook.com/reel/1378515947717876/ (description only)
- Secondary bridges: pedestrian/vehicle bridge at Copse/Woodcote + Hangar, enclosed sides with generic banner, clearance 5.5 m.

**Billboards/hoardings (generic):** trackside panels 6×1 m / 10×1.5 m on Armco or posts, angled to camera/approach, solid colour blocks + abstract shapes/chequers, no real brands; larger 12×3 m at hairpin/chicane backdrop; distance boards, corner-name signs (invented names), direction arrows. Rotate palette: navy `#14213D`, red `#C1272D`, teal `#0E7C7B`, yellow `#F2C230`, white — one colour per corner complex for orientation.

## 6. Images downloaded
techgp-01 Becketts grandstand · 02 Copse · 03 Maggotts · 04 pit straight · 05 Abbey stand scaffold back · 06 Imola grandstand · 07 Becketts panorama · 08 paddock transporters. See sources JSON for Commons file pages/licenses — reference only, do not ship.

## Replicate in WEB-AC:
Build one **technical GP circuit, Silverstone flow + Imola compression**: clockwise or anti-clockwise 3.8–4.6 km game lap (not 1:1), track width 12 m straights / 11 m technical / 14 m start straight, elevation: flat pit sector + one 12–18 m hill sector (Piratella/Acque Minerali/Rivazza analogue) if terrain allows, else fake with grandstand/hill backdrop.
- **Layout beats (in order):** start straight 650 m → fast R kink (Abbey/Copse) → L-R chicane with yellow sausages (Tamburello) → slow hairpin + grandstand (Tosa/Luffield) → blind crest L (Piratella) → downhill double-R (Acque Minerali) → hilltop R-L chicane, tall kerbs (Variante Alta) → L-R-L-R-L esses (Maggotts/Becketts/Chapel) → long straight 700 m → fast R (Stowe) → L-R Vale → long R Club onto start. 16–19 numbered turns.
- **Kerbs:** every apex+exit, spline-generated ribbon 1.0 m wide (chicane 1.5 m), profile ramp 0–0.05 m usable / sausage domes 0.10 m inside apex only; red `#C1272D`/white `#F2F0E9` blocks 1.0 m, green apron `#1E7A46` 2 m beyond exit kerb, white line 0.15 m inside kerb; rubber-wear decal strip on racing line. Collision: kerb = low grip/rumble surface, sausage = solid-ish slow, never launch.
- **Run-off/barriers:** grass 6–15 m (fast) / gravel 10–20 m (hairpin/chicane outside) → Armco double-rail h0.85 m posts 4 m default; tyre wall h1.05 m (3 rows, belt face) at chicane/hairpin/esses outside apexes; concrete h1.0 m pit straight + bridge abutments; catch fence h3 m above barrier at grandstand/pit/main-straight only (alpha mesh, LOD fade >150 m). Braking boards 150/100/50 (0.8 m) + marshal hut every complex.
- **Pit complex:** building 220–300 m × depth 25 m × h12 m (blade/roof peak 18 m one end, Silverstone Wing compressed from 390×30 m [13]), 24–30 garage bays 6 m wide, glass band above, generic colour panels; pit lane 13 m (fast 5 m + working 8 m), concrete apron, pit wall h1.0 m + fence, pit boxes 12×5 m, entry before final corner / exit after T1 with blend lines.
- **Grandstand modules:** 3–5 stands, each 60–100 m long × 14 m deep × 10 m high, 16 rows, scaffold back truss, seat/crowd texture, roof on main stand only; plus grass bank at hairpin. Place: start straight opposite pits, esses outside, hairpin outside, final corner.
- **Gantry/bridges/billboards:** start gantry span 22 m, clearance 6 m, 5×2 red lights, generic banner; 1 pedestrian bridge mid-lap span 20 m; hoardings 8×1.2 m along Armco at braking zones/chicanes, generic colour-block art, corner-name signs invented.
- **Scenery fill:** low-poly trees clustered Imola-style on hill/park sector, open grass + distant low buildings/condos/hotel boxes Silverstone-style on flat sector, transporter/cabin boxes behind pits, floodlight poles 18 m at pit/grandstand only. Keep all sponsor text generic; performance: instanced Armco posts/tyres/trees/seats, merged hoardings, 2 LODs, barrier ribbons as single spline meshes per sector.
