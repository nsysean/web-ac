# Car Preview / Showroom Angles + Factory Liveries/Colours — Deep Recon (WAVE2 R3)

Reference only, recon/ only. Do NOT ship copied logos, badges, sponsor liveries or
exact brand stripe sets in WEB-AC. Colour *names/codes* below are factual factory
data; hex values are screen approximations (metallic/pearl/tri-coat paints shift
with light/angle and cannot be one hex). `~` = estimated from description/photo,
no published chip found. Unmarked hex = published approximation from cited source.
Images: `recon/images/cars/livery-deep-*.jpg` (12, 1280w, JPEG q80 target,
<300 KB; Porsche q70 to fit). Verified visually on contact sheet 2026-12-30.

## 1. Preview / showroom camera — measured defaults

### 1.1 Content Manager (CM) batch preview — the de-facto AC standard
CM `DarkPreviewsOptions` defaults [1][2]: showroom `"showroom"`,
`CameraPosition (3.87, 1.45, 4.42)`, `CameraLookAt (0, 0.72, 0.5)`,
`CameraFov 30.0°`, `AlignCar true`, `AlignCameraHorizontally true`,
headlights/brake lights off, output `1022×575`, `SsaaMultiplier 4.0`,
colour grading off. Two pipelines: `DarkPreviewsAcUpdater` (mimics Kunos
original preview style) and `DarkPreviewsUpdater` (custom showroom scenes,
advanced lighting); Custom Showroom (`CustomShowroom.exe`) is the interactive
viewer with real-time lighting/shadow/reflection/post controls [1][2].

Derived geometry (computed from the defaults above, car at origin, +Z long axis):
- Distance camera→look-at: **5.56 m** (horizontal 5.51 m).
- Azimuth: **44.6° off the car's longitudinal axis** — a true front-¾, not
  30°; front wheel turned slightly / straight, nose toward camera-left or
  -right depending on sign convention, full flank + front fascia both readable.
- Camera height **1.45 m**, look-at height **0.72 m** (≈ beltline/door-handle
  height on a sports car), pitch **7.5° down**. Roof plane barely visible;
  you read shoulder line, not plan view.
- FOV **30° vertical** ⇒ **50.9° horizontal at 16:9**, ≈45 mm full-frame
  equivalent — mild telephoto compression, near-parallel flanks, minimal
  nose exaggeration. This is why CM previews look "catalogue", not GoPro.
- Framing: 1022×575 (16:9), car centred (`AlignCar`), horizon level
  (`AlignCameraHorizontally`), car fills ~85–92% of frame width (inference
  from distance/FOV vs 4.3–4.8 m car), small even margin, ground contact
  shadow anchors it. SSAA 4× = render 4088×2300, downsample (clean edges,
  no aliasing on spokes/stripes).

### 1.2 Vanilla AC / skin system
- A skin = folder `content\cars\<car>\skins\<skin>\` with `.dds` textures +
  `preview.jpg` (car-selection image) + `livery.png` (small menu icon) +
  `ui_skin.json` (skin/driver/team name) [3]. Missing preview ⇒ blank/generic
  in selector. Regenerate via CM Custom Showroom or base-game AC Showroom;
  result overwrites `preview.jpg` in that skin folder [3].
- Kunos-style preview (what `DarkPreviewsAcUpdater` mimics): dark/black studio,
  single car front-¾, soft overhead key, dark reflective floor, no environment
  clutter — the thumbnail *is* the showroom. Community presets keep this but
  swap backdrop: e.g. "Studio Grey" preset — author tuned one angle to work
  from F1 to large SUV, fix off-centre cars with the FOV slider, needs CSP
  options enabled, encrypted showrooms show no live preview, only rendered
  result [4]. "Studio Black Showroom" is a popular screenshot/skin showroom [5].

### 1.3 ACC / AC EVO showroom (contrast)
- ACC car selection: car on **rotating platform, dark studio background**,
  UI/customisation panel beside it; angles cycle front-¾ → side → rear-¾ →
  rear (observed in ACC 1.7.2 selection screenshots) [6]. Patch notes confirm
  "monochrome black showroom" + showroom presentation on car selection [7].
- AC EVO (via EvoForge viewer description): drag-orbit, wheel zoom, preset
  cameras **¾ front / side / rear / top / wheel / cockpit**; rooms: Studio,
  White cyclorama, Hangar, Outdoors daylight, Outdoors dusk, Game-thumbnail
  studio; paint preview with factory colours + metallic/roughness/clearcoat [8].
  Useful preset list to clone (generic names only).

### 1.4 Lighting recipe (inference from previews + reference photos)
Labelled inference — no Kunos lighting values published:
- **Backdrop:** near-black (#0a0a0c–#16181c) or mid-grey cyclorama; vignette
  darker at corners; floor slightly lighter than wall with soft reflection
  (blurred mirror) under car.
- **Key:** large softbox overhead-front, slightly camera-side: long white
  highlight strip along roof/shoulder/fender crease (see
  `livery-deep-ferrari458-rosso.jpg` — actually Giallo yellow 458 in dark
  museum, single overhead spot, black void; `livery-deep-mclaren-p1.jpg` /
  `livery-deep-huracan.jpg` — Geneva white floor, bright even show lighting).
- **Fill/rim:** low fill from opposite flank (door readable, not crushed);
  rim/kicker from rear-¾ to separate roof/wing from black bg; wheel faces
  get their own fill or they go black (black wheels on black floor = lost).
- **Paint response:** clearcoat specular strip is the main shape cue;
  metallic flake only sparkles under the key strip; matte/satin colours
  (Nero Nemesis, Frozen) need broader/softer key or they read flat grey.
- **Shadow:** soft contact shadow directly under car, slightly darker core
  under sills/tyres; no hard sun shadow direction.
- Headlights off by default in CM previews [1]; ACC/EVO showroom often
  lights-on for drama — pick one and be consistent across thumbnails.

### 1.5 Angle set worth cloning (per car)
| Shot | Azimuth | Height/pitch | FOV v | Use |
|---|---|---|---|---|
| Hero front-¾ (CM default) | 44.6° | 1.45 m / −7.5° | 30° | thumbnail, selection |
| Rear-¾ | 135° (mirror) | 1.45 m / −7.5° | 30° | wing/diffuser/livery tail |
| Side profile | 90° | 0.8 m / 0° | 22–25° (longer dist.) | livery/stripes/wheels |
| Front straight | 0° | 0.9 m / −3° | 30° | fascia/intakes |
| Top/plan | — | overhead | 30° | roof stripes/number |
| Wheel detail | 45° close | 0.4 m | 35° | wheel colour/caliper |
| Cockpit | driver eye | — | 54°-ish | interior (see interiors doc) |

Reference frames saved: front-¾ MX-5 Classic Red, AE86 Panda two-tone,
Mustang red convertible, Porsche 991 dark blue, R34 silver (+Bayside Blue car
behind), Lotus Exige silver, P1 Volcano Yellow, Huracán silver side,
458 Giallo dark-studio, R8 black rear-¾ track car, Alfa 4C Rosso nose
close-up (detail, not hero), BMW E30 M3 mirror/livery detail close-up
(detail, not hero). Fail record: Commons full-text search returned
"cirrussearch-too-busy"; several guessed category names empty (Porsche 991
Carrera S, R34, AE86, Mustang S550, Audi R8 Type 42) — recovered via
category variants / `allimages` prefix search. No actual AC/CM screenshot
sourced (copyright; defaults above are the measurement instead).

## 2. Factory colours per popular AC car

Wheel column = typical factory pairing (silver / gunmetal / black / bronze /
body-colour / accent pinstripe). Caliper colour often = accent repeat.

### Mazda MX-5 NA (Japanese Pack / base) [9][10][11]
Launch colours Classic Red, Crystal White, Mariner Blue, Silver Stone
Metallic; BRG Special Edition 1991 (Neo Green, tan leather, wood Nardi).
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| Classic Red | SU | ~#C8102E | solid | silver 7-spoke / gold mesh (photo) |
| Crystal/Chaste White | UC/PT | ~#F4F4F0 | solid | silver |
| Mariner Blue ("Superman Blue") | DU | ~#1B4F9C | solid | silver |
| Silver Stone Metallic | 3L | ~#B8BCC0 | metallic | silver |
| British Racing Green / Neo Green | HU | ~#0B3D2E | solid | silver, tan interior |
| Brilliant Black | PZ/PX | ~#0A0A0A | solid | silver |
| Sunburst Yellow | — | ~#F2C200 | solid | silver |
| Laguna Blue Metallic | — | ~#1E6FA8 | metallic | silver |
| Montego Blue Mica | M8/2A | ~#123A4A | mica | silver |
Livery pattern: plain solid, black soft-top, optional Le Mans 787B-style
orange/green warpaint on UK special (do not copy) [10].

### Toyota AE86 Sprinter Trueno / Corolla Levin (Japanese Pack, drift) [12][13]
Two-tone is the identity: upper colour + black lower band/bumpers.
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| High-Tech Two-Tone "Panda" white/black | 2X5 | ~#F2F2F2 / #111111 | solid 2-tone | silver/black Watanabe-style |
| High-Flash Two-Tone red/black | 3E6 | ~#C8102E / #111111 | solid 2-tone | silver |
| High-Metal Two-Tone silver/black | 2T6 | ~#C0C4C8 / #111111 | metallic 2-tone | silver |
| Super White II | 041 | ~#F5F5F5 | solid | silver |
| Black Metallic (Black Limited, gold pinstripe/badges) | 204 | ~#14161A | metallic | gold snowflake Enkei |
| Dark Gray / Dark Blue | 159 / 8C7 | ~#3A3F44 / ~#1C2E4A | solid/metallic | silver |
Note: sources disagree on which code is Panda vs silver (2X5 vs 2T6) —
recorded as-is [12][13]. Pattern: horizontal split at rubbing strip,
black bumpers/mirrors, thin pinstripe at split.

### BMW M3 E30 (base / DTM) [14][15]
Very restricted palette — white/red/silver/black only, specials add blue.
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| Alpine White / Alpine White II | 146 / 218 | ~#F2F3F0 | solid | silver cross-spoke |
| Henna Red → Cinnabar Red → Brilliant Red | 052 → 138 → 308 | ~#B03A2E / ~#C1272D / ~#D22630 | solid | silver |
| Diamond Black Metallic | 181 | ~#17181C | metallic | silver |
| Salmon Silver / Sterling Silver / Nogaro Silver | 203 / 244 / 243 | ~#C9C2B8 / ~#B9BDC2 / ~#AEB4BA | metallic | silver |
| Macao/Macau Blue Metallic (Evo II/Cecotto) | 250 | ~#1F3A5F | metallic | silver |
| Misano Red (Evo II/Cecotto/Ravaglia) | 236 | ~#C1272D | solid | silver |
| Gloss Black / Black II (Sport Evo, contrast bumper stripes) | 668 | ~#0B0B0D | solid | silver/black |
Race livery grammar (genericise): white base + diagonal tri-colour slashes
front wing→rear arch (do not copy exact M stripe set/placement).

### Alfa Romeo 4C / Giulia Quadrifoglio (base / Red Pack) [16][17][18]
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| Rosso Alfa (Alfa Red, standard) | 414 | ~#C8102E | solid | silver/dark 5-hole |
| Rosso Competizione / Tristrato | 361/270 | ~#8E0E1A | tri-coat pearl | dark gunmetal |
| Misano Blue | 756 | ~#1B5FAA | metallic pearl | silver/dark |
| Montecarlo Blue | 092 | ~#16365E | metallic | silver |
| Vulcano Black | 408 | ~#101216 | metallic | dark |
| Vesuvio / Silverstone / Stromboli Grey | 035/620/318 | ~#5A5E63 / ~#8A8F94 / ~#6E7278 | metallic | silver/dark |
| Trofeo White (QV exclusive) | 248 | ~#EDEEF0 | tri-coat pearl | dark |
| Montreal Green | 646/398 | ~#0E4D3A | metallic | silver/dark |
| Giallo Prototipo (4C) | 509 | ~#E8C832 | solid | dark |
Pattern: plain colour, black/carbon roof+mirrors on QV, yellow/red calipers.

### Ferrari 458 Italia / LaFerrari / F40 (base, Ferrari 70th) [19][20][21]
Ferrari publishes no official hex chart [19]; sampled values differ by source.
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| Rosso Corsa | 322 (Glasurit FER300) | #B21914 sampled [19]; #D40000 screen [20]; #FF2800 brand [21] | solid | silver / diamond-cut |
| Rosso Scuderia | 323 | #E11B10 [19] (~#FF2800 F1-leaning) | solid | silver/black |
| Giallo Modena | 4305 | #FBDD3F [19]; #FFCC00 brand | solid | silver/black |
| Blu Tour de France | 522 | #273457 [19] | metallic pearl | silver |
| Blu Pozzi | 520/521 | #151424 [19] | solid dark navy | silver |
| Nero Daytona / Nero | 910 / 1250 | ~#0D0D10 | metallic / solid | silver/black |
| Bianco Avus / Bianco Fuji | — | ~#F2F2F2 / ~#E8E6DF | solid / pearl | silver/black |
| Argento Nürburgring / Grigio Silverstone / Titanio | —/740/— | ~#C0C4C8 / ~#6B7076 / ~#8B9096 | metallic | silver |
Pattern: plain colour, black roof (458 Speciale twin centre stripes —
genericise spacing), yellow calipers + shield accent (no badge copy).

### Lamborghini Huracán / Gallardo (Dream Pack) [22][23][24]
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| Verde Mantis | L0L6/Z6A | #77B23F [22]; #74D600 illustr. [24] | pearl metallic | black (signature pairing) |
| Arancio Borealis | L0E2/C5 | ~#FF6600 [24] | pearl metallic | black/silver |
| Giallo Inti / Giallo Midas / Giallo Orion | L0S1 / L0G1 / 0056 | #F1CB47 [22] / ~#E8B400 / ~#FFD700 | pearl | black |
| Blu Le Mans / Blu Caelum | — | #1287E6 [22] / ~#2E7FC2 | metallic | silver/black |
| Bianco Monocerus / Bianco Icarus | LY9C / LS9R | #E3E3E3 [22] / ~#EDEEF0 | solid / pearl | black/silver |
| Nero Noctis / Nero Nemesis (matte) / Nero Helene | LY9B / — / LY9T | ~#0B0B0D / #2F2D2E [22] / ~#14161A | solid/matte/pearl | black/bronze |
| Grigio Lynx / Grigio Titans | LZ7S / — | ~#5E646B / ~#7A8087 | metallic | silver/black |
| Rosso Mars | LZ3M | ~#B01020 | pearl | black |
Pattern: loud solid/pearl + black aero/roof/mirrors; Performante/STO add
accent pinstripes + Tricolore-ish details (genericise).

### Porsche 911 (991) / Cayman GT4 / 718 (Porsche Packs) [25][26][27]
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| Guards Red | 80K/G1 (LM3A era) | #AA1E22 [26]; #FF0000 chip [25] — use ~#C1111B | solid | silver/black |
| Racing Yellow | 1S1 | #F5D11F [25] | solid | silver/black |
| Speed Yellow | L91A | #F5C400 [26] | solid | silver |
| Lava Orange | M2A | #FF4200 [25] | solid | black/silver |
| Miami Blue | M5C | #1BBFE8 [25]; #00A9C7 [26] | solid | silver/black |
| Carmine Red | M3C | #940000 [25] | solid | silver/black |
| Grand Prix / Pure / Carrara White | C9A | #FFFFFF–~#F4F4F2 | solid/pearl | silver/black |
| GT Silver / Dolomite Silver | — | ~#B9BDC2 / ~#A8ADB3 | metallic | silver |
| Jet Black / Black | 741/A1 | ~#0B0C0E | metallic/solid | silver/black |
| Lizard Green / Python Green / Irish Green | — | ~#6FAE2E / ~#1E7A4C / #1F4D3A [26] | solid | black/silver |
| Chalk / Slate Grey | M9A / — | ~#D8D5CC / #4A404F [26] | solid | silver/black |
Pattern: plain colour; GT3 RS accent wheels/stripes/mirror caps in
contrasting colour (e.g. Lava Orange + black, Ultraviolet + silver);
heritage side script/stripes (genericise text).

### McLaren P1 / 650S / 570S (base / Dream Pack) [28][29][30]
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| McLaren Orange / Papaya Spark | 3211 / MCL3965 | #FF8000 / #FF8700 Papaya [30]; Spark = Orange ground + Volcano Yellow pearl [29] | solid / 3-stage pearl | silver/black |
| Volcano Orange / Volcano Yellow / Volcano Red | 3322 / 2414 / 4322 | ~#E85D04 / ~#F2C200 / ~#A4133C | pearl metallic | black/silver |
| Mantis Green | PPG 941562 | ~#5FAE2E | pearl | black |
| Azure / Vega / Aurora Blue | 6211 / PPG 976564 / — | ~#1B6FA8 / ~#274B8F / ~#2E8FC2 | metallic/pearl | silver/black |
| Ice / Titanium / Supernova Silver | 0311 / 8211 / MCL0312 | ~#C9CDD2 / ~#9AA0A6 / ~#B9BEC6 | metallic | silver |
| Carbon / Sapphire / Fire / Onyx Black | 9211 / 9212 / 7311 / 92525 | ~#101216 variants | metallic/pearl | black/silver |
| Pearl / Silica / Standard White | 1312 / 1257 / MCL1111 | ~#EDEEF0 | pearl/solid | silver/black |
| Graphite / Storm / Palladium Grey | 8212 / MCL846127 / 8113 | ~#4A4F55 / ~#6E747B / ~#8A9096 | metallic | silver/black |
Pattern: plain colour + exposed carbon splitter/diffuser/roof snorkel;
MSO pinstripes in accent.

### Ford Mustang GT S550 (base) [31][32]
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| Race Red | PQ | ~#C8102E | solid | silver/black |
| Grabber Blue | CI (S550) / AE (S650) | ~#2E7FC2 | solid/metallic | silver/black |
| Triple Yellow Tri-Coat | H3 | ~#F2C200 | tri-coat | black/silver |
| Oxford White | YZ | ~#F4F4F2 | solid | silver/black |
| Shadow Black | — | ~#0D0E10 | metallic | black/silver |
| Magnetic / Carbonized Grey | J7 / M7 | ~#4E5359 / ~#5A5F66 | metallic | silver/black |
| Deep Impact / Lightning / Atlas Blue | J4 / — / B3 | ~#17365E / ~#1B5FAA / ~#1E4E79 | metallic | silver |
| Ruby / Rapid Red | RR / D4 | ~#7A0E1E / ~#9E1228 | tinted clearcoat | silver/black |
| Ingot / Iconic Silver | UX / — | ~#B9BDC2 | metallic | silver |
| Competition Orange / Orange Fury | CY / — | ~#E85D04 | solid/tri-coat | black |
Pattern: optional over-the-top twin racing stripes (gloss grey/black,
matte black/red accent [32]), black roof, black 5-spoke Performance Pack.

### Nissan Skyline GT-R R34 / GT-R R35 (Japanese Pack) [33][34][35]
| Colour | Code | Hex approx | Finish | Wheels |
|---|---|---|---|---|
| Bayside Blue (campaign colour, ~25% of R34s) | TV2 | ~#1B4F9C | pearl 3-stage | bronze/gold (JP2 Outback Gold [35]) / silver |
| Midnight Purple II / III (colour-shift) | LV4 / LX0 | ~#3A2358 → green/blue shift | colour-shift pearl | silver/bronze |
| Millennium Jade (Nür only) | JW0 | ~#6E7F6A | metallic | bronze |
| White / White Pearl | QM1 / QX1 | ~#F2F2F0 / ~#EDEAE2 | solid / 3-coat pearl | bronze/silver |
| Sonic / Athlete / Sparkling Silver | KR4 / KV2 / WV2 | ~#B9BDC2 / ~#A8ADB3 / ~#C4C9CE | metallic | silver/bronze |
| Black Pearl | GV1 | ~#101216 | pearl | silver/bronze |
| Active Red / Lightning Yellow | AR2 / EV1 | ~#C8102E / ~#F2C200 | solid | silver |
| Silica Breath/Brass (disputed: engine cover, not body [35]) | EY0 | ~#B8A888 | metallic | — |
Pattern: plain colour, carbon bonnet/wing blade on V-spec II, bronze wheels
are the signature pairing. R35 adds Katsura Orange, Ultimate Silver etc.
(not searched deep — fail/omission recorded).

### Audi R8 / TT, Lotus Exige/2-Eleven, KTM X-Bow (brief, not deep-searched)
Generic palettes, hex estimated, verify before shipping names:
Audi: Ibis White ~#F2F2F0, Mythos Black ~#0D0E10, Suzuka Grey ~#9AA0A6,
Sepang Blue ~#1B4F8A, Vegas Yellow ~#F2C200, Tango Red ~#B01020;
sideblade contrast (carbon/silver/body), silver/gunmetal wheels.
Lotus: Solar Yellow ~#F2C200, British Racing Green ~#0B3D2E, Starlight
Black ~#101216, Arctic Silver ~#B9BDC2, Krypton Green ~#6FAE2E,
Laser Blue ~#1B5FAA; black wheels + black roof/spoiler common.
KTM: orange frame/body accents ~#FF6600 on black/white/carbon.

## 3. Livery pattern grammar (generic, ship-safe)
- Road cars: plain factory colour is the livery. Variation = roof/mirror/
  sideblade contrast, stripe option (Mustang/Porsche/Ferrari), two-tone
  split (AE86), black aero pack. Wheel colour + caliper colour do most
  of the personalisation work in preview thumbnails.
- Race cars: base + 2–3 accent geometry (stripes/slashes/split/blocks),
  number plate door/roof, accent repeated ×3 (mirror cap, rim pinstripe,
  tow strap/wing endplate). Full motif list in interiors-cockpits-liveries.md.
- Preview readability: loud colours (Verde Mantis, Lava Orange, Miami Blue,
  Giallo) read at thumbnail size on black; dark colours (Blu Pozzi, Diamond
  Black, Midnight Purple) need rim light + lighter floor or they vanish —
  CM's grey-studio presets exist largely for this.

## Sources
[1] https://deepwiki.com/gro-ove/actools/7.2-showroom-and-preview-generation
[2] https://deepwiki.com/gro-ove/actools/7-rendering-engine
[3] https://crashmods.com/guides/installing-assetto-corsa-car-skins-guide/
[4] https://www.gtplanet.net/forum/threads/studio-grey-showroom-preview-setting.430279/
[5] https://www.overtake.gg/downloads/categories/ac-misc.10/?page=277
[6] https://www.instagram.com/p/Dc8s8xMj8Kh/
[7] https://updatecrazy.com/assetto-corsa-competizione-acc-update-1-8-7-1-patch-notes/
[8] https://evoforge.fr/en/guides/assetto-corsa-evo-3d-car-showroom/
[9] https://autotrimdb.com/mazda/mx-5-miata/na/
[10] https://www.hagerty.co.uk/articles/spotters-guide-mazda-mx-5/
[11] https://www.hagerty.com/media/buying-and-selling/1990-97-mazda-miata-buyers-guide/
[12] https://jdmcars.net/toyota-ae86-corolla-levin-sprinter-trueno-registry/
[13] https://www.jdmmeikan.com/cars/ae86
[14] https://www.e30zone.net/e30wiki/index.php/M3
[15] https://s14.de/en/the-colours-of-the-special-editions-bmw-m3-e30/
[16] https://www.automotivetouchup.com/touch-up-paint/alfa-romeo/2018/4c/
[17] https://www.automotivetouchup.com/touch-up-paint/alfa-romeo/2021/giulia/1-504-818-2334
[18] https://autocarmalaysia.com/alfa-romeo-giulia-four-new-variants-in-singapore/
[19] https://colori.info/
[20] https://coloracci.ai/blog/ferrari-rosso-corsa-pantone
[21] https://colorcodeguide.com/official/ferrari
[22] https://coloracci.ai/blog/supercar-paint-codes
[23] https://www.automotivetouchup.com/touch-up-paint/lamborghini/2017/huracan/
[24] https://www.eggradients.com/blog/lamborghini-colors
[25] https://colors.stuttcars.com/models/718
[26] https://www.instagram.com/reel/DdAFKx1zxnM/
[27] https://buildmywhip.com/paint/brand/porsche
[28] https://www.pistonheads.com/gassing/topic.asp?h=0&f=242&t=2070231&i=60
[29] https://720smanual.com/pdf/2445.pdf
[30] https://colorcodeguide.com/official/mclaren
[31] https://fordmasterx.com/ford-mustang-paint-code-chart/
[32] https://es.ford.com/cars/mustang/models/gt-fastback/
[33] https://www.gtrusablog.com/2010/02/nissan-skyline-gt-r-r34-production.html
[34] https://autotrimdb.com/nissan/gt-r/r34/
[35] https://www.2009gtr.com/2011/08/nissan-gt-r-and-skyline-gt-r-paint.html

## Replicate in WEB-AC:
1. **Preview camera (exact clone):** perspective, vFOV 30°, position
   `(3.87, 1.45, 4.42)` scaled to car length (distance 5.56 m for ~4.5 m car;
   scale ∝ length/4.5), lookAt `(0, 0.72, 0.5)`, horizon level, car centred,
   16:9 frame, render SSAA 2–4× then downsample for thumbnails. Azimuth
   44.6°, pitch −7.5° — do not "improve" to 30°/eye-level, the catalogue
   look is the point. Preset orbit stops: hero 44.6°, rear-¾, side (90°,
   h 0.8 m, vFOV 24°), front, top, wheel close-up; drag-orbit + wheel zoom
   between stops, snap-back to hero.
2. **Showroom scene:** black studio default (bg #0d0e11, floor #17191e with
   blurred planar reflection or fake radial-gradient blob + contact shadow),
   grey cyclorama alt (#3a3d42) for dark cars, white cyclorama alt.
   Lighting: hemisphere dim (sky #cfd6e4 / ground #1a1c20), key Directional/
   RectArea overhead-front camera-side (intensity ~2.2, casts soft shadow),
   fill opposite flank ~0.5, rim spot rear-¾ ~1.2, small wheel fill.
   ACES tone mapping, exposure ~1.0, headlights off in thumbnail mode.
3. **Paint material:** MeshPhysicalMaterial, base colour = hex tables above,
   clearcoat 1.0 / clearcoatRoughness 0.06 solid, metallic 0.0–0.25 +
   roughness 0.32 solid; metallic paint metallic 0.65 roughness 0.38;
   pearl/tri-coat: iridescence/sheen tint or second clearcoat layer,
   roughness 0.28; matte: roughness 0.75, clearcoat 0. Colour-shift
   (Midnight Purple): fresnel-mix two hexes in onBeforeCompile or
   iridescence 1.0. Flake: procedural noise normal/roughness map, subtle.
4. **Colour picker data:** ship per-car arrays `{name, code, hex, finish,
   wheelDefault, caliperDefault, roofContrast?}` from §2 (names are facts;
   no logos/badges). Default skin per car = signature colour (MX-5 Classic
   Red, AE86 Panda, E30 Alpine White, 4C Rosso Alfa, 458 Rosso Corsa,
   Huracán Verde Mantis + black wheels, 911 Guards Red, P1 Papaya/Volcano
   Yellow, Mustang Race Red, R34 Bayside Blue + bronze wheels).
5. **Two-tone/stripes as geometry/material zones, not textures:** AE86 lower
   band, Mustang twin stripes, Ferrari centre stripes (generic widths),
   Porsche accent mirror caps/wheels, Audi sideblade, black roof toggles —
   separate material slots so colour picker recolours instantly.
6. **Thumbnails:** render hero shot offscreen per car×colour at 1022×575
   (or 512×288 UI), cache; `livery.png`-style 64px swatch = flat hex chip
   + wheel-colour dot. Selection UI: dark panel, hero image left/top,
   colour chips row with name+code tooltip, wheel colour chips
   (silver/gunmetal/black/bronze/body/accent), caliper chips.
7. **Race liveries:** procedural canvas texture from seed (base from §2
   palette + stripes/slashes/split/blocks + fictional team text + number
   plate), accent repeats on mirror caps/rim pinstripe/wing endplate.
   No real sponsor/logo/stripe-set copies.
