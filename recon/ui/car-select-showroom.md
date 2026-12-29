# R1-2 — Assetto Corsa car select + showroom screens (recon, reference only)

> Scope: original *Assetto Corsa* (2014, Kunos) vanilla launcher + Content Manager (CM, the de-facto launcher most players use), with ACC/EVO as evolution references. No ripped assets/logos/fonts/verbatim UI copy for shipping — replicate layout/behaviour with original art/text. Images: `../images/ui/car-select-*.jpg` (8, ≤1280px, JPEG q80, <300KB; sources in `sources-car-select-showroom.json`). Steam press shots for AC are on-track gameplay, not UI (checked, discarded): https://store.steampowered.com/app/244210/Assetto_Corsa/?l=norwegian&curator_clanid=31341253

## 1. Which screen is which

| Generation | Car-select form | Showroom form | Source |
|---|---|---|---|
| AC vanilla (2014) | HTML-frontend launcher (C# core, HTML UI); clicking a tile/panel expands it; pick car → variant/step upgrades → skin → track/conditions; two start affordances noted in review | Separate 3D scene entered from menu: free camera, lights/doors/wipers/steering/wing animation, 5 envs (below) | https://linustechtips.com/topic/316245-assetto-corsa-review-the-racing-sim-that-reached-the-masses/ ; https://www.assettocorsa.net/forum/index.php?faq/assetto-corsa-keyboard-shortcuts.18/ |
| AC + Content Manager | Dense dark desktop app: modal car picker (img 01) + full Content▸Cars browser (img 02); filters, search, tags, power graph, stats | CM Custom Showroom renderer (imgs 04/05/07) + showroom-library browser (img 03); preview regeneration, livery editor (img 08) | https://assettocorsa.club/content-manager.html |
| ACC (2019) | Full-screen dark studio, car centred on reflective circular turntable, minimal chrome, bottom action bar | Same scene is the showroom: rotate/zoom, lights, doors, camera presets, customise livery | https://www.overtake.gg/threads/assetto-corsa-competizione-build-1-2-now-live-and-its-massive.176580/ |
| AC EVO (EA) | Top-tab Vehicles▸Garage; brand (alphabetical) → model → trim/wheels/colours/interior; catalogue vs showroom-focused "My Cars" views | Bright warehouse default, 11 backdrops, scene options (weather/time), car controls (ignition/electrics/animations) bottom-right | https://coachdaveacademy.com/tutorials/assetto-corsa-evo-showroom-and-functions-guide/ ; https://coachdaveacademy.com/tutorials/assetto-corsa-evo-car-garage-guide/ |

Takeaway for WEB-AC: **CM density for browsing + ACC turntable for hero/showroom + EVO scene/car-controls tabs** is the strongest composite; vanilla AC alone is dated/clunky and small-fonted (https://freegame2027.com/blog/games/assetto-corsa/).

## 2. Layout — CM car picker (img 01, 1000×722 reference)

```
┌──────────────────────────────────────────────┬─────────────────────┐
│ [badge] Car Name (light, ~26px)        [🔖]  │ BRANDS COUNTRIES    │
│ ▓▓ livery/skin swatch strip (2 rows, ~34px   │ CATEGORIES DLCS     │
│    square thumbs, number plates)             │ TAGS RATINGS… ALL   │
│ ┌──────────────────────────────────────────┐ │ PACK/GROUP NAME     │
│ │                                          │ │ Filter: [        ▾] │
│ │   HERO PREVIEW (black void, car 3/4      │ │ ▓ Selected car  ●●● │
│ │   front, ~62%w × 48%h of window)         │ │   Car B           · │
│ │  (◯ setup icon)            (◯ showroom)  │ │   Car C           · │
│ └──────────────────────────────────────────┘ │   … (text list,     │
│ #tag  rwd  manual  street  supercar …        │    green dot = owned)│
│ Brand/Class/Parent/Specs │ desc+graph │ ★★★★★│                     │
│                          │            │ stats │                     │
│                          │            │       │      [OK][Cancel]   │
└──────────────────────────────────────────────┴─────────────────────┘
   left/main column ≈67% width          right rail ≈31%
```

- **Header row** (~8%h): small square brand badge + car name left, bookmark/favourite glyph right of main column. Right rail starts with filter-category words in two wrapped rows.
- **Livery strip** directly under header, full main-column width: ~34×34px square thumbnails (at 1000px wide), 2 rows, each a colour/number-plate mini-icon; selected skin = the hero preview updates. Skin previews are per-skin `preview.jpg` + `livery.png` icon + `ui_skin.json` name/driver/team in AC's data model (https://crashmods.com/guides/installing-assetto-corsa-car-skins-guide/).
- **Hero preview** ≈62%w×48%h, pure-black background, car at front-3/4, low camera (~wheel-arch height), soft elliptical ground shadow, no environment. Two circular outline icon buttons bottom-left (setup/gear) and bottom-right (showroom) overlaying the preview corners (~46px Ø).
- **Tag chips** row under preview: small dark chips `#Vintage Supercars`, `rwd`, `manual`, `street`, `supercar`, `vintage`, `italy` (~11px, 4px radius, 6–8px padding).
- **Bottom info band** (~30%h), 3 sub-columns: (a) label:value pairs + paragraph description; (b) power/torque graph; (c) rating stars + usage stats + best laps. OK/Cancel buttons bottom-right of window (~64×26px, flat dark).
- **Right rail**: group heading (bold caps), filter text field, then single-column text list (~13px, 22px row height); selected row = full-width blue bar, white text, trailing rating dots; tiny green dot at far right of owned/available rows; thin scrollbar.

## 3. Layout — CM Content▸Cars browser (img 02) & Quick Drive (img 06)

- Top chrome: centred micro-nav (DRIVE | LAP TIMES | RESULTS | MEDIA | CONTENT | SERVER | SETTINGS | ABOUT, ~11px caps, grey), window controls right. Second row: back-arrow + large light section tabs (`cars` white/active, `tracks showrooms miscellaneous mods tools` grey, ~26px light). Third row: active filter chips + search icon.
- Body: left car list ≈21%w (indented variants under parent model, year suffixes `'86 '15`, count footer "173 cars"), centre hero preview ≈51%w (same black-void 3/4 shot), right column ≈25%w (livery swatch grid 7-wide, description paragraph, 5 gold stars right-aligned).
- Under hero: tag chips with × (removable filters). Bottom band: power graph left (~28%w), spec label:value centre, stats/best-laps right.
- Footer action bar: text buttons in two rows (Folder / Reload / Showroom / CM Showroom / **Drive** (green, bold) / Skins / Setups / Analyze…; Disable / Save / Delete / Find Information / Update Previews…). Primary action distinguished only by green+bold text, no filled button.
- Quick Drive (img 06) shows how selection embeds in race setup: car thumbnail card + track card top-left (~18%w each, name bar under image), mode tabs (PRACTICE HOTLAP TIME ATTACK **RACE** TRACK DAY WEEKEND DRIFT DRAG RACE), sliders/dropdowns for time/weather/temp/wind/opponents, green **Go!** bottom-right. Clicking the car card opens the img-01 picker modal.

## 4. Layout — showroom screens

### 4a. AC vanilla showroom (3D scene, minimal/no HUD)
- Full-screen 3D, car in chosen environment; environments shipped: **Standard showroom, The Beach, Hangar, Industrial, Sunset** (https://store.steampowered.com/app/244210/Assetto_Corsa/?l=norwegian&curator_clanid=31341253). Main menu lets you view each car + liveries in showroom with free camera and control of lights, wings, doors, wipers, steering.
- Controls (official FAQ): Enter enter/exit car · Space doors · Numpad7 lights · Numpad8 brake lights · Numpad0–3 animate wings · W wiper · I gearbox animation · RMB drag move car · `,`/`.` steer/rotate wheels · F7 FPS/free mode · Tab track camera · wheel zoom · Esc exit (https://www.assettocorsa.net/forum/index.php?faq/assetto-corsa-keyboard-shortcuts.18/ ; https://defkey.com/assetto-corsa-shortcuts?pdf=True&modifiedDate=20250129T115247).

### 4b. CM Custom Showroom + library (imgs 03/04/05/07)
- Library browser (img 03): same chrome as Cars; left list of showrooms (59 in shot: Hangar, Industrial, Kunos, Playa, HDRI variants…), centre large preview (chrome sphere on the env ground = reflection/lighting probe shot), Author/Year fields, footer actions (Create New Showroom / Update Preview / Turn Off Sound…).
- Renderer features: ambient-shadow updating, AO baking, full animation support, livery-plate generation, live PSD→DDS skin editing, extended photomode, local reflections + accumulation AA (https://assettocorsa.club/content-manager.html). Output doubles as the car-select preview image (img 04: black-void studio shot; img 05: beach env, low front-3/4; img 07: garage env, side profile on turntable disc with hazard stripes).
- Livery editor (img 08): left = black-void car preview (~62%w), right form column (result icon, style/shape dropdowns, colour hex fields with swatch, number value slider, text colour), OK/Cancel bottom-right; thin blue accent rule above title.

### 4c. ACC car selection = showroom (evolution reference)
- Dark grey studio, car centred (~55–65%w) on reflective circular platform, logo top-left, breadcrumb "SINGLE/MULTI PLAYER / CAR SELECTION" top area; bottom-left: model+year, team, driver roster (avatar, name, category/nationality); bottom bar buttons: FILTER · CUSTOMIZE (+ADD/EDIT) · CONFIRM · LIGHTS · DOORS · CAMERA · SHOWROOM. 1.2 rework added customisation interface in showroom, team/driver nationality, driver bio popup, lights+doors in showroom, "Official" filter (https://assettocorsa.gg/assetto-corsa-competizione-update-1-2-is-out-on-steam/). Camera cycles preset angles; showroom mode = free rotate/zoom (added 1.1: "new showroom in vehicle selection page, allowing zoom and rotation").

### 4d. EVO garage (evolution reference)
- Bright white warehouse default (contrast inversion vs AC/ACC dark), 11 backdrops (Italian town, race garage, home garage w/ wood floor…), **Scene Options** tab bottom-right (backdrop list + weather + time of day, auto-saved), **Car Controls** tab to its right (ignition required for electrics/engine; steering angle; head/indicator/brake/reverse lights; wipers; electrics vs animations incl. doors + rev), Save tab far right (https://coachdaveacademy.com/tutorials/assetto-corsa-evo-showroom-and-functions-guide/).
- Camera: LMB drag orbit/pan around car, RMB drag angle around fixed point, wheel zoom. Brand change = far-left manufacturer tab → alphabetical brand tabs → model/trim; same-brand model change = adjacent model-name tab (https://coachdaveacademy.com/tutorials/assetto-corsa-evo-car-garage-guide/).

## 5. Colours (sampled from imgs 01–04 with PIL; use as palette, not assets)

| Role | Hex | Notes |
|---|---|---|
| Window bg | `#1C1C1A`–`#252525` | near-black warm grey; dominant `#252525`, `#21221C` |
| Panel/list bg | `#141512`–`#1E1E1C` | slightly darker than window; blurred dark backdrop image behind chrome |
| Hero preview void | `#000000` | pure black, vignette to `#0E1013` at floor |
| Selected row | `#3A8EBD` | CM blue bar, white text (sampled img 01) |
| Primary text | `#E8E8E6` / headings `#FFFFFF` | |
| Secondary/labels | `#9A9A96`, inactive tabs `#6E6E6A` | |
| Tag chip bg | `#333331` | text `#D8D8D4` |
| Accent green (Go/Drive/owned dot) | `#8BC34A`–`#A4C639` approx | text-only primary actions |
| Rating stars / torque curve | `#FFD91A`–`#F5E216` | yellow |
| Power curve | `#D81E1E`–`#E53935` | red line, red right axis |
| Bookmark/favourite | `#E64A19` | small orange-red ribbon |
| ACC studio | bg `#2A2A2C`, platform `#3A3A3E` reflective, white caps text, red accent | from screenshot descriptions |
| EVO garage | bg `#F2F2F0` bright, dark text, minimal tabs | deliberate inversion |

Overall: monochrome dark UI so the car/livery is the only saturated element; blue = selection, green = go, yellow/red = data.

## 6. Typography

- Humanist/geometric sans throughout (CM UI is Segoe/Roboto-like; livery editor exposes Roboto as number font — do not ship those fonts; use system stack / Inter / Roboto from Google Fonts if licensed in project). No serif, no condensed display face in CM; ACC uses bold italic-ish caps for headings/buttons.
- Scale at 1000px-wide window: car name/section tabs 24–28px **light (300)**; group headings 13–14px bold caps; body/list 12–13px regular; labels 11–12px semibold; micro-nav/filter categories 10–11px caps letter-spaced ~0.5px, grey; description 11–12px, line-height ~1.45, justified-ish ragged.
- Numbers tabular in specs/stats; units glued to values (`300bhp, 294Nm, 880kg, 0.34 hp/kg, 280km/h, 6.1s 0-100` one-line spec string in img 01).
- Vanilla AC: small fixed-size fonts, poor >1080p scaling — a known complaint; CM adds UI scale (https://steamcommunity.com/app/244210/discussions/0/594019368889815226). WEB-AC must use rem/clamp scaling.

## 7. Data shown (tables)

### Car spec block (CM/vanilla metadata)
| Field | Example (img 01/02) | Field | Example |
|---|---|---|---|
| Brand / Class / Parent | Ferrari / street / None | BHP | 300bhp |
| Country / Year / Author | Italy / ? / Kunos | Torque | 294Nm |
| Tags | rwd, manual, street, supercar, vintage, italy | Weight | 880kg |
| Rating | ★★★★★ | Max speed | 280km/h |
| Setups count / Total driven | 3 / 7.2 km | Acceleration | 6.1s 0–100 |
| Speed achieved / Steer lock | 227.3 km/h / 1170° | P/W ratio | 2.93kg/hp (0.34 hp/kg) |
| Best laps | track + time list | Description | 1 paragraph |

Same field set across roster (power bhp, torque Nm, weight kg, top speed km/h, 0–100 s, kg/hp, drivetrain, transmission, class street/race, induction) — e.g. https://unitedcorsa.wiki/en/discover/assetto-corsa/cars/bmw-1-series-m-coupe . Classes in vanilla roster grouping: Production, GT, GTR, Classic GP, Rally, Endurance, Supercar, Trackday, Open Wheel (Steam listing, §4a URL). Variants/steps (S1/S2/S3, Drift, Stage) nest under parent model — stripped interior/stiffer suspension etc. (Linus review, §1).

### Power/torque graph
- Dual-axis line chart ~260×150px: x = RPM (0–8000+, ticks each 2000), left axis Nm (yellow), right axis BHP (red), thin 1.5px lines, dotted gridlines only at axis ticks, legend bottom-right inside plot (`— Power` red, `— Torque` yellow). No fill.

### Filters (CM picker right rail + Content)
Brands · Countries · Categories · DLCs · Tags · Ratings & Favourites · All; plus free-text filter field; Content adds chip filters (age, brand, author…) with × removal and search. CM generally: flexible filters, ratings, usage stats, best times per car (https://en.univers-simu.com/guides/content-manager-assetto-corsa-guide-236602/).

### Showroom environments
| AC vanilla | CM library (examples) | EVO |
|---|---|---|
| Standard, Beach, Hangar, Industrial, Sunset | Hangar, Industrial(+Sunset variants), Kunos, Playa/Beach, Gasstation, Greenfield, HDRI Forest/Night/Sunny/After Rain, Parkinglot, Shipyard… (59 installed) | 11 backdrops: white warehouse (default), Italian town, race garage, home garage… + weather/time |

## 8. Behaviour / interaction notes

- **Selection is instant-preview**: clicking list row / livery swatch swaps hero image + all spec/stats with no loading state (pre-rendered previews). In 3D showroom, car swap reloads scene.
- **Modal vs browser**: picker (OK/Cancel, returns choice to Quick Drive) vs Content browser (persistent, footer actions, Drive launches). Favourite bookmark toggles from header; rating stars editable.
- **Variant nesting**: parent model expands to step/drift variants in list (indent); specs/graph/description change per variant.
- **Skin selection** is a first-class strip/grid, not a dropdown (CM); vanilla/ACC use livery list/customise flow. Missing preview → placeholder; regenerate via showroom (https://www.content-manager.org/content-manager-skins).
- **Showroom camera**: orbit drag + wheel zoom universally; ACC adds preset CAMERA cycle + SHOWROOM free mode; EVO LMB orbit / RMB re-angle / wheel zoom; vanilla RMB move car, F7 free-fly, Tab track cam. Slow auto-rotate/turntable in ACC/EVO idle; doors/lights toggles animate in place.
- **Keyboard**: list arrow navigation + type-to-filter in CM; showroom keys §4a; Esc backs out one level (showroom→picker→setup).
- **Persistence**: last car/skin/showroom/scene auto-saved (EVO scene auto-save; CM selection carries into Quick Drive until changed).

## 9. Images index

| File | Shows |
|---|---|
| `car-select-01-cm-car-selection.jpg` | CM modal car picker: livery strip, hero, tags, specs+graph+stats, right filter/list rail |
| `car-select-02-cm-content-cars.jpg` | CM Content▸Cars full browser |
| `car-select-03-cm-content-showrooms.jpg` | CM showroom library (Industrial, chrome-sphere preview) |
| `car-select-04-cm-custom-showroom-preview.jpg` | Black-void studio preview render (picker hero style) |
| `car-select-05-cm-custom-showroom.jpg` | Beach-env showroom render, low front-3/4 |
| `car-select-06-cm-quick-drive.jpg` | Quick Drive setup embedding car/track cards + Go |
| `car-select-07-cm-custom-showroom-2.jpg` | Garage-env showroom, side profile on turntable |
| `car-select-08-cm-livery-editor.jpg` | Livery icon editor form + preview |

All from https://assettocorsa.club/content-manager.html gallery (reference only). Failed/discarded: Steam AC/ACC press screenshots downloaded OK but are on-track gameplay with logos — deleted, URLs in sources JSON as `discarded` note entries are omitted; Steam store URL cited in §1/§4a instead.

## Replicate in WEB-AC:

1. **Two surfaces, one component**: (a) `CarSelect` full-screen browser (CM img 02 layout) and (b) modal picker variant (img 01, OK/Cancel) reusing same hero/spec/list subcomponents; entry from race-setup car card (img 06 pattern: 18%w thumbnail card + name bar).
2. **Grid (desktop ≥1024px)**: CSS grid `grid-template-columns: 21% 1fr 26%` for browser, `67% 31%` for modal; rows: chrome 36px / tabs 44px / filters 28px / hero minmax(320px,48vh) / tags 28px / info band 1fr / footer 56px. Below 1024px: list becomes top horizontal scroll strip, info band stacks, hero stays 16:9.
3. **Hero = live Three.js showroom canvas** (not static preview): black void `#000` + radial floor gradient, car front-3/4 (camera fov 35, pos ≈ (4.2, 1.1, 4.2) looking at (0,0.45,0) for a ~4.4m car — tune per bounding box, fit by bounding sphere), soft contact shadow (shadow-catcher plane / radial-gradient texture), 3-point studio lighting (key DirectionalLight + rim + hemisphere fill), ACES tone mapping. Idle: slow turntable 0.05 rad/s, pauses on pointer-down, resumes after 3s idle. OrbitControls: damping, min/max distance 3–9m, polar 0.15π–0.52π, pan disabled (showroom mode: pan enabled, polar to 0.55π).
4. **Showroom mode** (expand button bottom-right of hero, circular outline icon like CM): canvas goes full-screen, chrome fades to bottom bar (ACC pattern): [Back] [Scene ▾] [Lights] [Doors] [Camera] [Steer slider] [Colour/livery] — original labels. Scene presets as data: `studio-black`, `beach`, `hangar`, `industrial`, `sunset`, `garage` (procedural: gradient sky/fog + ground material + hemisphere/dir light colour/intensity per preset; no HDR assets needed — small generated env via `THREE.PMREMGenerator` from a gradient scene if reflections needed). Doors/lights/steer animate car rig groups if model supports; degrade to disabled-with-tooltip if not.
5. **List rail**: text rows 22–26px, 13px, variant indent 14px, selected `#3A8EBD` full-bleed bar; group headings bold caps; filter chips row (Brand/Country/Class/Tags/Favourites/All) + search input filtering on name/tags/brand; keyboard ↑/↓ + Enter, type-ahead; count footer (`N cars`).
6. **Livery strip**: 34px square procedural swatches (CSS/canvas: base colour + stripe + number) above hero (modal) or 7-wide grid right column (browser); click swaps car paint material colour/livery texture + selected ring. Original liveries only.
7. **Spec band**: label:value table (§7 fields), one-line spec string, description paragraph (original copy), tag chips (click = add filter), 5-star rating (localStorage), stats (driven km, best lap per track from local records) — hide stats block if no data rather than faking.
8. **Power/torque graph**: inline SVG/canvas ~260×150, dual axis, red power `#E53935`, yellow torque `#F5E216`, RPM x-axis; data from car JSON `powerCurve: [{rpm, bhp, nm}]`; hover crosshair tooltip.
9. **Palette/type**: bg `#1E1E1C`, panel `#161614`, text `#E8E8E6`, muted `#9A9A96`, selection `#3A8EBD`, go-green `#9CCC3C` text/bold for primary Drive/Go, chips `#333331`; font stack `Inter, Roboto, system-ui, sans-serif`, headings 26px/300, micro-labels 11px caps ls .06em, body 13px; `clamp()` scaling, min touch target 40px on coarse pointers (fix vanilla's small-font flaw).
10. **Data model** per car: `{id,name,brand,country,year,class,tags[],parentId?,specs:{bhp,nm,kg,topKmh,accel0100,drivetrain,transmission},powerCurve[],description,liveries:[{id,name,base,accent,number}],modelUrl,previewHue}` — mirrors AC metadata fields (§7) without copying content.
11. **Behaviour**: instant swap on select (dispose/load model async with hero fade ≤150ms, keep old car until new ready); Esc hierarchy showroom→picker→setup; persist last car/livery/scene in localStorage; favourite bookmark in header; OK/Cancel vs Drive semantics per surface; preload adjacent list cars' models on idle.
12. **Do not ship**: Kunos/CM screenshots, brand badges/logos, manufacturer names in UI chrome beyond factual car naming decisions made elsewhere, AC/ACC/EVO verbatim strings, or their fonts. Screenshots in recon are reference only.
