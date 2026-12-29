# Liveries / Colours Gap — shipped roster vs factory palettes (WAVE3 R3)

Recon only. Sources: `recon/cars/preview-liveries-deep.md` (factory hex tables,
§2–3 + Replicate §3–5), `recon/cars/road-cars-specs.md:37` (per-car colour
names), `src/data/cars.js` (12 shipped cars, `colors[]`), `src/world/carMesh.js`
+ `src/world/carMeshParts.js` (the actual livery implementation — `carMesh.js`
itself only delegates), `src/ui/select.js` (swatch UI). Hex = screen
approximation; `~` in preview doc = estimated, no published chip. Cars not in
the preview doc (Abarth, E92, GT-R Nismo, GT3 trio, SF15-T, 312T, Elise) use
road-specs names + estimated hex — verify chips before shipping colour *names*
in UI. Race cars (GT3/SF15-T/312T/cup Abarth) have no factory palette: their
arrays are generic livery bases, not copied team/sponsor schemes.

## 1. Current implementation (what actually ships)

- **Data:** `cars.js` — bare `colors: ['#hex', …]`, 3–5 per car, no name, code,
  finish, wheel, caliper, roof or accent per colour. `colors[0]` = default.
  `select.js:112,395` renders swatches labelled only `Livery N, #hex` with a
  numbered plate — no colour name anywhere in the UI.
- **Paint:** one material for every car/colour —
  `MeshPhysicalMaterial{metalness:0.15, roughness:0.32, clearcoat:0.7,
  clearcoatRoughness:0.25}` (`carMeshParts.js:261`, duplicated in
  `carMesh.js:129` fallback). No solid/metallic/pearl/tri-coat/matte
  differentiation (preview Replicate §3 wants metallic 0.65/0.38, pearl
  iridescence, matte 0.75/0, clearcoat 1.0/0.06). Silver/grey metallics and
  pearl whites therefore read as flat solid; blacks crush.
- **Accent:** fixed per model in `MODEL_CUES` (`carMeshParts.js:107–182`),
  `cars.js` sets no `accentColor`, so the cue always wins; `accentColor()`
  only flips to black/white if accent ≈ paint (RGB distance ≤ 0.35). Accent
  does **not** follow the chosen colour (e.g. red stripe on red Abarth/GT-R).
- **Patterns present:** geometry stripes per model (`side` Abarth, `mSide`
  E92/Z4/E30, `pinstripe` GT-R, `slash` MP4/SLS/X-Bow, `centre` Elise,
  `none` 458, `formulaWhite` SF15-T, `heritage` 312T) + 512² canvas decal
  (`makeLiveryTexture`: stripe motif + white roundel + number + class tag +
  dark brand/model plate) on door/hood (closed cars), sidepod/airbox/nose
  (formula/classic). Carbon roof: E92, GT-R, Elise (targa) only. Mirror caps:
  paint, except Abarth = accent. Wheels: fixed rim hex per model, universal
  gold caliper `#d8a012`, fixed tyre sidewall ring per model.
- **Patterns missing everywhere:** two-tone split (lower tub is always black
  trim `0x101214`, never a second paint colour); black/contrast roof toggle
  (only the 3 carbon roofs above); registration plates front/rear (the dark
  `brandPlate` is brand+model text, not a plate); rectangular GT door number
  boards, roof number, rear number, windshield banner; per-colour
  wheel/caliper pairing; plain/no-stripe variant of any striped car.
- **Number bug (gap, not just missing):** `roundel()` calls
  `makeLiveryTexture(carDef, colorHex)` with **no number**, so every car gets
  the deterministic hash number for its model id (2–98) — identical cars on a
  grid share a number. If a caller passes `opts.number`, `carMesh.js:485–511`
  builds a second texture and, because `body.materials` exposes only
  `{paint, glass, carbon}` (no `livery`/`numberRoundel`), pastes duplicate
  generic side planes over the existing door roundels (z-fight/double decal);
  on non-roundel road cars it wrongly adds roundels. Fallback body
  (`carMesh.js:142`) has no stripes/roundels at all — livery vanishes if
  parts fail.

## 2. Per shipped car

Format: current → factory/period palette → missing patterns → exact array
(first entry = default/signature; names in same order).

### 2.1 Abarth 500 Assetto Corse (`abarth-500-assetto-corse`, road/cup)
- Current: `['#f2f2f2','#c8102e','#3a3f44','#101216']` — white/red/grey/black,
  no silver, grey too dark (reads black).
- Factory/cup (road-specs: white/red stripes, grey, black): Bianco white,
  Rosso red, Campovolo-type mid grey, Scorpion black, silver. Cup cars are
  white-or-grey with red side stripe + red mirror caps — already modelled
  (`side` stripe, accent mirrors, white rim `#f0eee8` + red ring: good).
- Missing: accent flip on red paint (red-on-red stripe/mirrors); roof/hood
  number + windshield banner (door+hood roundels exist); rear plate;
  chequer/contrast roof option.
- Use: `colors: ['#f2f2f0', '#c8102e', '#6e7278', '#b9bdc2', '#101216']`
  (Bianco, Rosso, mid grey, silver, black; finishes solid×5).

### 2.2 BMW M3 E92 (`bmw-m3-e92`, road)
- Current: `['#f4f6f8','#a6192e','#2c4a73','#8a8d93','#101216']` — white too
  blue, blue is neither Interlagos (bright) nor Le Mans (deep), grey unnamed.
- Factory (road-specs: Alpine White, Melbourne Red, Interlagos Blue, Space
  Grey; + Le Mans Blue, Silverstone II, Jerez/Jet Black, Mineral White):
  Alpine ~`#f2f3f0`, Melbourne ~`#a6192e` (keep), Interlagos ~`#1b4f9c`,
  Le Mans ~`#123a6e`, Space Grey ~`#5a5e63`, Silverstone II ~`#aeb8c0`,
  Jerez Black ~`#101216`, Mineral White ~`#eceae4`.
- Missing/wrong: **`mSide` tri-colour side stripes on a road car** — factory
  car is plain; stripes + decal motif should be removed (carbon roof ✓,
  silver rim `#b9bec6` ✓). Gold caliper wrong → dark grey. No roundel ✓,
  but no rear plate; mirror caps paint ✓.
- Use: `colors: ['#f2f3f0', '#a6192e', '#1b4f9c', '#123a6e', '#5a5e63', '#aeb8c0', '#101216', '#eceae4']`
  (finishes: solid, metallic, metallic, metallic, metallic, metallic,
  metallic, pearl).

### 2.3 Ferrari 458 Italia (`ferrari-458-italia`, road)
- Current: `['#d40000','#ffcc00','#f2f2f2','#101216','#c0c4cc']` — matches
  preview screen values (Rosso Corsa `#d40000` screen / `#b21914` sampled,
  Giallo Modena `#ffcc00` brand / `#fbdd3f` sampled) but only 5, no blue/grey.
- Factory (preview §2): + Rosso Scuderia `#e11b10`, Blu Tour de France
  `#273457`, Blu Pozzi `#151424`, Grigio Silverstone ~`#6b7076`, Argento
  Nürburgring ~`#c0c4c8`, Bianco Avus ~`#f2f2f2`, Nero ~`#101216`.
- Missing: plain paint ✓ (`stripes:'none'` is correct); black-roof option;
  optional twin centre stripes (generic widths, preview §2); silver/
  diamond-cut wheel default (current rim `#3a3d42` dark — factory pairing is
  silver, black optional); yellow caliper ≈ universal gold, keep but name it;
  rear plate.
- Use: `colors: ['#d40000', '#ffcc00', '#273457', '#f2f2f2', '#c0c4c8', '#6b7076', '#101216', '#e11b10']`
  (Rosso Corsa, Giallo Modena, Blu Tour de France, Bianco Avus, Argento,
  Grigio Silverstone, Nero, Rosso Scuderia; solid, solid, metallic-pearl,
  solid, metallic, metallic, solid, solid).

### 2.4 Nissan GT-R Nismo (`nissan-gt-r-nismo`, road)
- Current: `['#f4f6f8','#8a8d93','#101216','#c8102e']` — signature white first
  ✓ but grey is neither Ultimate Silver nor Gun Metallic; no blue.
- Factory (road-specs: white/black/red accents signature, silver, black;
  R35 palette): Brilliant White Pearl ~`#f4f4f0`, Ultimate Silver ~`#c4c9ce`,
  Gun Metallic ~`#4e5359`, Jet Black ~`#0d0e10`, Vibrant Red ~`#c8102e`,
  Deep Blue Pearl ~`#1b3a6e`. (Bayside Blue `#1b4f9c` is R34, preview §2 —
  do not put it on the R35.)
- Missing: red pinstripe ✓ modelled but invisible on red paint (flip to
  white/black); carbon roof ✓; black rim + red ring ✓; gold caliper ✓
  (period-correct here); rear plate; two-tone black lower/aero is trim, not
  paint — acceptable.
- Use: `colors: ['#f4f4f0', '#c4c9ce', '#4e5359', '#0d0e10', '#c8102e', '#1b3a6e']`
  (pearl, metallic, metallic, solid, solid, pearl).

### 2.5 BMW Z4 GT3 (`bmw-z4-gt3`, gt3)
- Current: `['#f4f6f8','#0033a0','#e10600','#101216']` — blue/red oversaturated
  vs any period base; no silver/grey base for grid variety.
- Palette = generic race bases (no factory GT3 colour): white, deep blue
  `#1c3f77` (matches existing `mSide` decal mid-stripe), red `#d22630`
  (decal red), black, silver, grey. Keep `mSide` geometry+decal consistent:
  decal hard-codes `#5aa7d6/#1c3f77/#d22630` regardless of base — on blue/red
  bases one stripe vanishes; needs light-base-only rule or outline.
- Missing: rectangular door number board (roundel only), roof + rear number,
  windshield banner, accent repeat on wing endplates/mirrors (brand plate on
  wing exists for drift only), per-car number (hash bug §1).
- Use: `colors: ['#f2f3f0', '#1c3f77', '#d22630', '#101216', '#b9bdc2', '#5a5e63']`
  (solid×4, metallic, metallic).

### 2.6 McLaren MP4-12C GT3 (`mclaren-mp4-12c-gt3`, gt3)
- Current: `['#ff8000','#f4f6f8','#101216','#a4133c']` — Papaya/white/black/
  Volcano Red, all defensible, but no silver/blue/green.
- Factory (preview McLaren §2): McLaren Orange/Papaya `#ff8000`–`#ff8700`,
  Volcano Red ~`#a4133c`, Ice Silver ~`#c9cdd2`, Carbon Black ~`#101216`,
  Pearl White ~`#edeef0`, Azure Blue ~`#1b6fa8`, Mantis Green ~`#5fae2e`,
  Volcano Yellow ~`#f2c200`.
- Missing: `slash` accent is black `#14161a` → invisible on black base
  (flip to orange/white); door boards/roof/rear number/banner as §2.5;
  carbon splitter/diffuser ✓ trim; orange tyre ring ✓.
- Use: `colors: ['#ff8000', '#edeef0', '#101216', '#a4133c', '#c9cdd2', '#1b6fa8', '#5fae2e']`
  (solid, pearl, metallic, pearl, metallic, metallic, pearl).

### 2.7 Mercedes-Benz SLS AMG GT3 (`mercedes-benz-sls-amg-gt3`, gt3)
- Current: `['#c0c4cc','#101216','#f4f6f8','#c8102e']` — silver default ✓
  (Alubeam-type), no blue/yellow/grey.
- Factory SLS road palette as race bases: Alubeam Silver ~`#c0c4cc`,
  Mystic White ~`#f4f4f0`, Obsidian Black ~`#101216`, Le Mans Red ~`#b01020`,
  Daytona Blue ~`#1b4f8a`, Solarbeam Yellow ~`#f2c200`, Iridium Grey ~`#6e7278`.
- Missing/wrong: accent teal `#00a19a` is arbitrary (reads as a sponsor
  colour) → generic black/red accent; `slash` + roundels ✓ but no door
  boards/roof/rear number/banner; gullwing shut-lines ✓; bronze rim
  `#4a4238` + white ring ok for GT3.
- Use: `colors: ['#c0c4cc', '#f4f4f0', '#101216', '#b01020', '#1b4f8a', '#f2c200', '#6e7278']`
  (metallic, pearl, metallic, solid, metallic, metallic, metallic).

### 2.8 Ferrari SF15-T (`ferrari-sf15-t`, formula)
- Current: `['#d40000','#101216','#f4f6f8']` — red default ✓; black/white are
  fictional alternates, not factory (only Rosso + white/black accents exist).
- Period: Rosso ~`#b21914` sampled (preview) reads darker/more correct than
  screen `#d40000` under ACES; white nose/airbox band ✓ (`formulaWhite`),
  black lower body/engine-cover two-tone ✗ missing (single paint + white
  stripe boxes only).
- Missing: two-tone black lower/engine cover; number on shark fin/nose
  (roundels on sidepod/airbox/nose substitute); tyre-compound ring colours
  (ring fixed white); helmet colour tied to accent ✓. No plate — correct.
- Use: `colors: ['#b21914', '#f4f4f0', '#101216']` (Rosso; white/black
  labelled alt liveries in UI, not factory colours).

### 2.9 Ferrari 312T (`ferrari-312t`, classic)
- Current: `['#d40000','#f4f6f8','#101216']` — same note as SF15-T.
- Period: Rosso ~`#b21914`, white nose band ✓ (`heritage`), gold wheels
  `#c9a86a` ✓, plain slicks/no ring ✓, roundels ✓.
- Missing: white rear-wing/endplate number, black cockpit surround two-tone,
  period number font/placement (generic Arial roundel + class tag + brand
  plate is modern GT grammar, wrong era); white/black alternates fictional.
- Use: `colors: ['#b21914', '#f4f4f0', '#101216']` (as §2.8).

### 2.10 BMW M3 E30 Drift (`bmw-m3-e30-drift`, drift)
- Current: `['#f2f3f0','#17181c','#c1272d','#1f3a5f']` — exactly preview E30
  Alpine White / Diamond Black / Cinnabar Red / Macao Blue. Best array shipped.
- Factory (preview §2): + Sterling Silver ~`#b9bdc2`, Brilliant Red
  `#d22630`, Nogaro Silver ~`#aeb4ba` (pick one silver), Henna ~`#b03a2e`
  (too close to Cinnabar — skip).
- Missing: `mSide` stripes + roundels suit drift/race ✓; black bumper/trim
  two-tone is trim-only (period-correct-ish); white deep-dish rim ✓; roof/
  rear number + banner missing; decal tri-colour hard-coded as §2.5.
- Use: `colors: ['#f2f3f0', '#c1272d', '#1f3a5f', '#b9bdc2', '#17181c', '#d22630']`
  (Alpine, Cinnabar, Macao, Sterling, Diamond, Brilliant; solid, solid,
  metallic, metallic, metallic, solid).

### 2.11 Lotus Elise SC (`lotus-elise-sc`, road)
- Current: `['#f2c200','#0b3d2e','#c8102e','#b9bdc2','#101216']` — Solar
  Yellow/BRG/red/silver/black, matches preview Lotus brief; no blue/green.
- Factory (preview brief): + Laser Blue ~`#1b5faa`, Krypton Green ~`#6fae2e`,
  Arctic Silver ~`#b9bdc2` ✓, Starlight Black ~`#101216` ✓.
- Missing/wrong: `centre` twin stripes in green `#355e3b` always on —
  factory car is plain (stripes optional); green-on-BRG invisible, and
  stripes cross the carbon targa roof. Make stripes opt-in variant, accent =
  contrast (white/black) not fixed green. Grey rim ✓; gold caliper → red/
  black; no roundel ✓; rear plate missing.
- Use: `colors: ['#f2c200', '#0b3d2e', '#1b5faa', '#6fae2e', '#c8102e', '#b9bdc2', '#101216']`
  (Solar Yellow, BRG, Laser Blue, Krypton Green, red, Arctic Silver,
  Starlight Black; solid×5, metallic, metallic).

### 2.12 KTM X-Bow R (`ktm-x-bow-r`, road/trackday)
- Current: `['#ff6600','#101216','#f4f6f8']` — KTM orange/black/white ✓
  (preview brief) but black = carbon, no grey, only 3.
- Factory: orange ~`#ff6600` panels over exposed carbon tub, white, black,
  grey. Key gap is **two-tone**: painted panels + carbon tub/frame — current
  single paint covers the tub, so white/black cars lose the X-Bow identity.
- Missing: carbon-tub two-tone (paint = panels only); `slash` black accent
  invisible on black/carbon bases; roundel ✓ for trackday but no door
  board/roof number; orange tyre ring ✓, black rim ✓.
- Use: `colors: ['#ff6600', '#f4f4f0', '#17191c', '#101216', '#5a5e63']`
  (orange, white, exposed carbon, black, grey; solid×4, metallic).

## 3. Cross-cutting gaps (ranked by visibility)

1. **No colour names/finishes** — picker is anonymous hex chips; preview
   Replicate §4 data (`{name, code, hex, finish, wheelDefault,
   caliperDefault, roofContrast}`) entirely absent. Keep `colors[]` strings
   for compatibility, add parallel `colorMeta[]` in same order.
2. **One paint finish for all** — metallic/pearl/matte/tri-coat
   indistinguishable (§1); silver cars (SLS default, GT-R, 458 Argento)
   suffer most.
3. **Stripes forced on road cars** (E92, Elise) and **no plain variant**;
   conversely 458 black-roof/stripe options and AE86-style two-tone grammar
   (preview §3) have no implementation at all — no shipped car can do a
   true two-tone split.
4. **Number system broken** — hash number per model, duplicate-decal path in
   `carMesh.js:485`, no GT door boards/roof/rear/banner, modern roundel
   grammar on 312T.
5. **No plates** on any road car (front/rear registration plate); brand plate
   text is not a substitute.
6. **Fixed wheel/caliper/accent** regardless of paint — accent-on-matching-
   paint invisibility (Abarth/GT-R red, MP4/X-Bow black, Elise green),
   gold calipers on E92/Elise, dark 458 wheels vs factory silver.
7. **Thin arrays** — 3–5 colours vs 6–8 factory (preview tables); several
   defaults off-signature or off-hue (E92 white/blue, Z4 blue/red, SF15-T/
   312T screen-red).

## 4. Exact arrays to ship (drop-in `colors:` per car id)

```js
'abarth-500-assetto-corse': ['#f2f2f0', '#c8102e', '#6e7278', '#b9bdc2', '#101216'],
'bmw-m3-e92':               ['#f2f3f0', '#a6192e', '#1b4f9c', '#123a6e', '#5a5e63', '#aeb8c0', '#101216', '#eceae4'],
'ferrari-458-italia':       ['#d40000', '#ffcc00', '#273457', '#f2f2f2', '#c0c4c8', '#6b7076', '#101216', '#e11b10'],
'nissan-gt-r-nismo':        ['#f4f4f0', '#c4c9ce', '#4e5359', '#0d0e10', '#c8102e', '#1b3a6e'],
'bmw-z4-gt3':               ['#f2f3f0', '#1c3f77', '#d22630', '#101216', '#b9bdc2', '#5a5e63'],
'mclaren-mp4-12c-gt3':      ['#ff8000', '#edeef0', '#101216', '#a4133c', '#c9cdd2', '#1b6fa8', '#5fae2e'],
'mercedes-benz-sls-amg-gt3':['#c0c4cc', '#f4f4f0', '#101216', '#b01020', '#1b4f8a', '#f2c200', '#6e7278'],
'ferrari-sf15-t':           ['#b21914', '#f4f4f0', '#101216'],
'ferrari-312t':             ['#b21914', '#f4f4f0', '#101216'],
'bmw-m3-e30-drift':         ['#f2f3f0', '#c1272d', '#1f3a5f', '#b9bdc2', '#17181c', '#d22630'],
'lotus-elise-sc':           ['#f2c200', '#0b3d2e', '#1b5faa', '#6fae2e', '#c8102e', '#b9bdc2', '#101216'],
'ktm-x-bow-r':              ['#ff6600', '#f4f4f0', '#17191c', '#101216', '#5a5e63'],
```

## Fix order for build:
1. Swap in §4 arrays (data-only, `cars.js`); add parallel `colorMeta[]`
   `{name, finish, wheel, caliper, roof}` from §2 and show name in
   `select.js` swatch label/tooltip (keep `colors[]` strings untouched).
2. Paint finish by `colorMeta.finish` in `makePaintMaterial` (+ fallback
   twin): solid 0.15/0.32/cc1.0, metallic 0.65/0.38, pearl +iridescence/
   sheen, matte 0.75/cc0 (preview Replicate §3).
3. Fix number path: thread `opts.number` into `roundel()`/
   `makeLiveryTexture`, delete duplicate-plane branch in `carMesh.js:485`
   (or expose `materials.livery`), per-grid unique numbers; add GT door
   boards + roof/rear number + windshield banner, period roundel for 312T.
4. Pattern correctness: remove `mSide` from E92, make Elise `centre` opt-in
   with contrast accent, accent-flip rule for matching paint (Abarth/GT-R/
   MP4/X-Bow), SLS accent teal → black/red, 458 silver wheel default,
   caliper per model (gold only GT-R/458/GT3).
5. Two-tone + plates: second paint slot (roof/lower split) — X-Bow carbon
   tub first, then 458 black roof, SF15-T black lower; front/rear
   registration plates on road cars; fallback body gets stripes/roundel
   parity or explicit plain-livery note.
