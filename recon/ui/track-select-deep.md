# Assetto Corsa — Track Select EXACT (Wave2 R1 deep, clone spec)

Reference only — measurements/labels for a clean-room clone; do not ship ripped assets, logos, fonts or screenshots. Builds on `track-select.md` (read first). Scope: original AC (2014) vanilla PC launcher vs original Content Manager (CM, x4fab/gro-ove) vs CM-Linux clone (`cm-rs`, the only pixel-clean grid evidence). NOT ACC/EVO (continent tabs / `4586 M / 32 pitboxes` cards — wrong game, excluded).
Images: `../images/ui/track-select-deep-01..09-*.jpg` (≤1280w, JPEG q80, <300KB); manifest `sources-track-select-deep.json`.
Method: % = fraction of frame, converted to px at 1920×1080. CM-Linux frames are 1280×722 (scale ×1.50 w, ×1.496 h). Vanilla frame is only 600×338 and its launcher column is narrow in-frame (launcher UI-width cap / wide framing) — vanilla % below are **in-frame**, with **within-picker ratios** given as the clone-usable numbers. Hex = sampled from saved JPEGs (median/dominant), ±JPEG error. Unverified = labelled.

## 1. The three surfaces, one-line each

| Surface | Picker form | Confirm label | Accent |
|---|---|---|---|
| Vanilla Kunos launcher | 2-column photo cards, each **layout its own card**, huge white outline over photo | (icon / next-step; `SELECT TRACK` section heading per manual) | red `#B1080B` sampled median, brighter pure-red fills in rail |
| CM original (Windows) | **List + detail dialog**: filter box, alphabetical list, large preview, small layout-outline drawings under it | `OK`, then `Go!` bottom-right in Quick Drive | teal/cyan selection `#0CA5A3` sampled (theme-dependent; other themes exist — unverified range) |
| CM-Linux clone | **5-column card grid**, layouts flattened to cards + `n layouts` badge, outline chip on photo | `Enter Pick`, `Close`; detail `Change track` / `Drive`; Quick Drive `Go!` | pink-red `#F83150` sampled |

Flow CM original, exact: Drive → Single → Quick; first picture = car, second = track; click track picture; type in **Filter** box; click track in list; `(2)` after name = more than one layout; layouts = small drawings under the large picture; click one, its name shows in the heading; `OK`; `Go!` bottom-right https://mapcreator.com.au/help/install . Same flow, shorter: "click the track tile and search", Practice/Hotlap/Race, press Go https://drivearth.com/guides/install-assetto-corsa-track

## 2. Vanilla launcher — exact observed (deep-01 crop, deep-02 full)

Labels legible in crop: `Drive` (large, left), vertical mode tabs incl. `Challenges`, `Time Attack` (selected, red bar), filter row `Filter by:` + red pills `Country` `Tag` + black search field with magnifier at right end, card names top-left on photo: `Laguna Seca`, `Magione` (selected), `Monza`, `Monza 1966 - Full Course`, `Monza 1966 - Junior Course`, `Monza 1966 - Road Course`. Manual corroborates: `SELECT TRACK` section, "filter out the tracks by country", tracks divided by countries, tap `Select` https://manual.drivex-sim.com/en/assetto-corsa-information/

Geometry (in-frame % → 1920×1080 px; ratios are the spec):
- Background: full-bleed dark blue-grey gradient/photo, sampled `#182128`–`#2A2F33`; no panel border around picker.
- Left red icon rail: x≈32.5–35.5% (624–682px), y≈25–68% h; solid red, dark glyphs, square corners. `Drive` title left of rail, ~3.2% h cap-height (≈35px @1080, light weight, white).
- Mode strip above grid: y≈20–27% h, dark translucent bar, circular outline icons ~4.5% h (49px) spaced ~6% w; selected icon red ring/fill. Red `<` `>` paging chevrons at far right of strip, ~2% w each.
- Filter row: y≈30–33% h; `Filter by:` small white ~1.6% h; `Country`/`Tag` red pills (white text, square-ish, each ≈4.5% w × 2.6% h in-frame); search field black inset ≈14% w × 2.8% h, magnifier right. Two small red circular icon buttons right-aligned above grid (≈2.2% w dia.) — function unverified (view toggles, inferred).
- Card grid: **2 columns**, grid x≈39.5–66.5% w in-frame (27% w total — framing artefact, see header); within grid: card w = 49.2% of grid, column gap = 1.6% of grid, row gap ≈ 3% of card h. Card aspect ≈ **1.40:1** (80×57 in source; at a 1100px-wide picker ⇒ card ≈541×386px — too tall; clone should cap picker width or accept 1.4 aspect, §9).
- Card anatomy: photo fills 100% card; name top-left, inset ≈3% card-w / 6% card-h, white ~7% card-h, regular weight, subtle shadow; **track outline centred, white stroke ≈2px @1080, spanning ≈55–70% card-w and ≈65–80% card-h**; no length/pits/country text on card; no badge. Selected card (Magione): **full-card translucent red overlay** (photo still visible, name/outline stay white) — not a border. Unselected: photo at full colour, slight darkening at top for name legibility (inferred from gradient).
- Scroll: grid continues below fold (3 rows visible, 3rd cut at frame bottom in source); no visible scrollbar in crop (unverified).

Vanilla info fields: none on card. Length/width/pits exist only in metadata (§6) / later session screens — a clone adding spec text to vanilla-style cards is deviating, deliberately (§9).

## 3. CM original — exact observed (deep-09 composite + text sources)

Composite shows overlapping CM windows (perspective-skewed promo shot — **no % geometry taken from it**, recorded as limitation). Legible exact labels: window title `Content Manager`; nav `single online lan recent & shortcuts` (lowercase, selected = white, others grey); sub-tabs `QUICK CAREER CHALLENGES` (uppercase, selected white); content nav `cars tracks showrooms miscellaneous`; filter chips `ALL drift` + search glyph; list rows single-column names (car list shown; track list same component per §1 flow), selected row **solid cyan fill, dark text**; orange warning triangles at row right for broken content; count footer (`161 car…`); detail fields `Brand: Class: Parent: Specs:` (car analogue); Quick Drive: car tile + track tile (`Black Cat County` caption under preview+outline), `Time: 12:40`, `Weather: Clear`, `Track: Green`, `Temperature: 21.8°`, mode row `PRACTICE HOTLAP TIME ATTACK RACE WEEKEND DRAG DRIFT` (selected `RACE` white, others grey), `Race duration: 4 laps`, `Opponents strength: 90%`, `Grid type: Similar P/W ratio`, `7 opponents`, `Starting position: Last`, `Penalties` checkbox ticked, `Possible opponents list:` + `Filter:` + name list right, `Unsaved` preset dropdown, `Save`, `Go!` (green-tinted in this theme) bottom-right.
- Typography: Segoe UI-like humanist sans (do not bundle); nav lowercase light ~20px@1080-equivalent, sub-tabs 11–12px uppercase letterspaced, list rows 13–14px, detail labels muted / values white. Density is desktop-app, not game-menu: row height ≈22–26px @1080 (estimated from composite scale — unverified).
- Picker dialog anatomy (from text flow §1 + wave-1): list left, large preview right, layout outline thumbnails in a row **under** the large picture, heading = track + chosen layout name, `OK` confirm. Exact dialog %: **not measured — no clean frontal screenshot found; FAIL recorded, moved on.** Do not invent; clone uses CM-Linux geometry (§4) for layout and CM-original labels/flow for behaviour.

## 4. CM-Linux grid picker — pixel spec (deep-03/04/05; primary clone geometry)

Frame 1280×722 → % and 1920×1080 px:
- Page bg `#0F1012` (header/footer bands) / `#17181C` (body/cards zone dominant); sampled top colours `#17181C`, `#0F1012`, `#141519`.
- Header band: y 0–9.3% h (0–100px), bottom hairline `#26272C`-ish. Left: title `Choose a track` x1.7% (33px), ~30px @1080, semibold white `#F2F2F5`. Search field x12.8–36.3% w (246–697px, w451), y2.2–7.2% h (h54px), dark inset `#101114`, 1px border `#2E2F36`, radius ≈8px@1080, placeholder `Search tracks...` muted `#8A8D94`, ~19px. Count `46 layouts` x37.3% , muted, ~19px, baseline-aligned with field.
- Header right buttons (h≈54px, radius 8px, fill `#1B1C21`, border `#2E2F36`, white 19px): `View: Grid · 5 ▾` x74.5–84.8% (w198px), `Sort: Name ↑` x85.7–93.4% (w148px), `Close` x94.3–98.6% (w83px). Gaps ≈0.9% w (17px).
- Grid: x1.6–98.4% w (31–1889px), **5 columns**, card w18.7% (359px), column gap 1.05% (20px); rows y9.7–35.3%, 37.4–63.0%, 65.1–90.7% h ⇒ card h25.6% (277px), row gap 2.1% h (23px). 3 full rows visible = 15 cards, 4th row below fold; vertical scroll, no visible scrollbar.
- Card: fill `#17181C`→`#1B1B20`, radius ≈15px@1080 (10px source), padding ≈1.0% w sides (19px). Preview photo: x+5.3% card-w, y+6.5% card-h, w89.4% card-w (321px), h58% card-h (161px), aspect ≈2.0:1, radius ≈12px. Badge top-left on photo (only if >1 layout): `4 layouts` / `3 layouts`, dark pill `rgba(10,10,12,.72)`, radius full, white 16px, padding 6×12px@1080, inset 12px from photo corner. Outline chip bottom-right on photo: square ≈84×84px@1080 (56 source), fill `rgba(12,12,14,.78)`, radius 12px, white outline stroke ≈3px, red start dot `#F83150` ≈8px dia. on outline, inset 12px.
- Card text: name y≈72% card-h, x = photo x, white semibold ~22px@1080, single line, ellipsis (e.g. `Nordschleife - Endurance Cup` fits at 359px card). Sub-line y≈84% card-h, muted `#9A9DA5` ~18px: exact format `{Country} · {length} m`, **no thousands separator, no decimal**: `Scotland · 5167 m`, `Italy · 4909 m`, `USA · 3602 m`, `Germany · 20832 m`. No pits/width on card.
- Selected card (Magione, row2 col1): **2px (3px@1080) solid `#F83150` border + soft outer glow**, no fill change, radius same. Hover state not in evidence (unverified — design `#202125` lift).
- Footer band: y93.4–100% h (h71px), hairline top. Key hints left, ~17px muted with key caps (dark rounded rect, white glyph): `Enter Pick · Esc Close · X Sort · / Search · V View` (caps: `Enter` w≈62px, `Esc` 46px, `X`/`/`/`V` 34px @1080).
- Ordering in shot is alphabetical by layout-card name (Highlands Drift/Long/Short, Imola, Laguna Seca, Magione, Monza, Monza 1966…, Mugello, Nordschleife…) — layouts flattened, venue grouping only via badge count. Note data quirk: every Highlands/Monza-1966/Nordschleife variant card repeats the venue badge (`4 layouts`) even though each card is one layout.

## 5. Detail + Quick Drive track strip (deep-06/07/08)

Detail (`Tracks` tab): top nav band y0–7.5% h: logo+`Content Manager` pink-red left, tabs `Drive Online Garage Tracks Career Events Mods Settings` (selected `Tracks` = filled pill `#202125`), `Q`/`E` key caps flanking. Header card y8.7–18.4% h, x1.6–98.4%: name `Magione` ~30px white, sub `Magione, Italy` muted 19px; right buttons `Change track` `Open folder` `Drive` (h54px, as §4). Body y20.2–92.2% h: outline panel x1.6–70.5% w (1323px), fill `#0F1012`, radius 15px, outline centred white stroke ≈3px@1080, height ≈82% panel-h, red start dot; info panel x71.5–98.4% w (517px), fill `#17181C`.
Info panel exact fields/order: preview photo (w92% panel, aspect ≈1.95:1, radius 12px); two stat boxes side-by-side (each ≈44% panel-w, h≈9.5% frame-h=103px, fill `#101114`, radius 10px): label `LENGTH` / `PIT BOXES` 15px uppercase muted letterspaced, value `2507 m` / `18` ~27px white; `DETAILS` section label; rows label-left muted / value-right white 19px: `Country Italy`, `City Magione`, `Folder magione`; tag pills row: `circuit` `original` `drift` `Italy` (fill `#202125`, radius 8px, 16px); `ABOUT` label; description `Autodromo di Umbria` 19px. **No width, no direction, no author/year shown here** despite metadata existing (§6). Footer: `Q Prev tab · E Next tab · Arrows ↕ Track · Enter Change · / Folder · Esc Drive` left; right `Loaded 181 cars and 46 track layouts` muted + `Go!` button pink-red fill `#F83150`, black text, w≈104px h≈58px, radius 10px.
Quick Drive track strip (deep-08): card x1.6–64.5% w, y74.8–91.5% h; thumb left w≈21% card (aspect 1.85:1, radius 10px); label `TRACK` 14px uppercase muted; name `Magione` 27px; sub `Magione, Italy` muted; spec line exact `2507 m · 18 pit boxes` muted 19px; outline glyph right-of-text (h≈78% card-h, white, red dot); `Change` button right (h54px). This strip is the return target after picking.

## 6. Info fields — metadata truth vs displayed

Per-layout `ui/ui_track.json` keys (exact spelling): `name`, `description`, `tags[]`, `geotags[lat,lon]`, `country`, `city`, `length`, `width`, `pitboxes`, `run`, optional `author`, `version`, `year`. Examples: Imola `length:"4909" width:"10m-15m" pitboxes:"24" run:"anti-clockwise" tags:["circuit","original","Italy"]` https://www.gtplanet.net/forum/threads/any-advice-for-newbie-to-ac.334003/page-4 ; mod example `length:"16800" width:"4m-5m" pitboxes:"20"` https://www.overtake.gg/threads/rallye-lyon-charbonnieres-les-noirs-thizy-part1.261037/post-3688846 ; `run` values seen: `clockwise`, `anti-clockwise`, `dragstrip`, `drift` (wave-1). Formats: length = string metres, integer, no separator/unit in file; width = string, often a **range** `10m-15m` (not a scalar — clone must store/display range verbatim, e.g. `10–15 m`); pitboxes = string integer = max grid slots.
Displayed matrix:

| Field | Vanilla card | CM orig list/detail | CM-Linux card | CM-Linux detail | QD strip |
|---|---|---|---|---|---|
| Name (layout) | ✓ top-left | ✓ list+heading | ✓ | ✓ | ✓ |
| Preview photo | ✓ full card | ✓ large | ✓ | ✓ | ✓ thumb |
| Outline | ✓ huge centre | ✓ layout thumbs | ✓ chip | ✓ hero panel | ✓ glyph |
| Country | filter only | ✓ (searchable) | ✓ sub-line | ✓ row | ✓ `City, Country` |
| City | – | ✓ detail | – | ✓ row | ✓ |
| Length | – | ✓ detail (wave-1) | ✓ `· N m` | ✓ `LENGTH` box | ✓ |
| Pit boxes | – | ✓ detail | – | ✓ `PIT BOXES` box | ✓ `· N pit boxes` |
| Width | – | ✓ metadata, display unverified | – | – | – |
| Direction `run` | – | metadata only | – | – | – |
| Layout count | implicit (separate cards) | `(n)` suffix | `n layouts` badge | – | – |
| Tags / rating / author / year / folder / description | – | ✓ content view (ratings, author credits, version) https://www.content-manager.org/mods | tags in detail only | tags+folder+about ✓ | – |

Seed values (wave-1 §5, Altar of Gaming compilation): Monza 5793m/12m/26 pits, Spa 7004/15/24, Imola 4909/10–15/24, Magione 2507/11/18, Nordschleife 20832/15/24 (Tourist 19100/32), Laguna Seca 3602/11/24, Highlands Long 12191, Mugello 5245 — reuse those, don't re-derive. Pit boxes cap grid/opponents at pick time.

## 7. Search / filter / sort — enumerated

Vanilla: (1) text search field (magnifier); (2) `Filter by: Country`; (3) `Filter by: Tag`. No sort control observed. No rating/favourite.
CM original: (1) Filter text box, search-as-you-type over name; library search/filter by **name, class, tag, brand, country** https://www.content-manager.org/ (brand/class are car-side; track-side effective: name/tag/country + author/folder per https://macmyths.com/assetto-corsa-content-manager-explained-everything-you-need-to-know/ ); (2) StringBasedFilter query syntax, e.g. `*ca & !(country:c* | year<1990)` — wildcards, `field:value`, comparisons, `& | ! ( )` https://github.com/gro-ove/actools ; (3) star **rating** + notes in context menu, filter by rating, favourites https://newreleases.io/project/github/gro-ove/actools/release/v0.8.2149.36611 ; (4) **sorting in selection dialogs incl. track sorting**, optional grouping, **sort by recently/last used** (CM stats track last-used datetime) https://github.com/gro-ove/actools/releases ; (5) content-view sorting via context menu (ibid.); (6) broken/missing flagged orange triangle, disable/hide content so it leaves menus https://www.content-manager.org/mods . Exact sort-key list beyond name/recent: **not enumerated in sources found — FAIL, do not invent** (length/pits/rating sorts are plausible, unverified).
CM-Linux: (1) `Search tracks...` field, `/` focuses; (2) `View: Grid · 5 ▾` (columns/view toggle, `V`); (3) `Sort: Name ↑` (`X` cycles — other keys unverified); (4) count `46 layouts`; keyboard `Enter/Esc/Arrows`. No country/tag pills, no rating in grid shot.

## 8. Layout picker — three models compared

- Vanilla: no grouping; venue layouts are sibling cards (`Monza`, `Monza 1966 - Full/Junior/Road Course` adjacent, alphabetical). Picking a card = picking layout. Simplest, most cards.
- CM original: venue grouped in list with `(n)`; detail preview + row of small outline drawings under large picture; click outline → layout name in heading updates, specs follow; `OK` commits. Two-step but venue-first.
- CM-Linux: flattened layout cards (like vanilla) + venue badge; detail page is per-layout with `Change track` reopening grid; no in-detail layout strip observed. Grid scanning wins ≤~60 layouts; list+detail scales to hundreds of mods.

## 9. Colours / type summary (sampled)

| Role | Vanilla | CM original | CM-Linux |
|---|---|---|---|
| Bg | `#182128`–`#2A2F33` gradient | near-black translucent `#101214`-ish (composite, approx) | `#0F1012` bands / `#17181C` body |
| Card/panel | photo only | `#1A1C1E`-ish | `#17181C`–`#1B1B20`, hover `#202125` (inferred) |
| Inset field | `#0A0A0A` black | dark inset | `#101114`, border `#2E2F36` |
| Text / muted | `#FFFFFF` / `#B9BEC4` | `#F2F2F2` / `#8E9299` | `#F2F2F5` / `#9A9DA5` |
| Accent/selection | red `#B1080B` median, overlay red on selected card | cyan `#0CA5A3` selected row (theme) | `#F83150` border/button/dot |
| Warning | – | orange triangle `#E8862E`-ish | – |
| Outline | white 2px | white | white 3px@1080 + red dot |
| Radius | 0 (square cards/rail) | ~2–4px | cards 15px, photo 12px, buttons 8–10px @1080 |

Type: all humanist/grotesque sans; vanilla light large titles + regular card names; CM Segoe-like 13–14px dense; CM-Linux ~19–22px UI / 30px titles @1080, semibold names, uppercase 14–15px letterspaced section labels (`TRACK`, `LENGTH`, `DETAILS`, `ABOUT`). Clone font: system stack / Inter — never bundle Segoe/proprietary.

## 10. Failures / gaps (recorded, moved on)
- CM original frontal picker screenshot: none clean found (promo composite only, skewed) → dialog % unmeasured.
- Vanilla source 600×338, narrow in-frame column → ratios only; hover/scrollbar/view-toggle glyphs unverified.
- CM sort-key enumeration beyond name/recently-used: not in sources.
- Width/direction display in any picker: none observed (metadata only).
- OverTake vanilla image still Cloudflare-blocked (wave-1); Facebook picker photos login-walled, not attempted.

## Replicate in WEB-AC:
- Default surface = CM-Linux geometry + CM-original behaviour + vanilla accent option: full-viewport `#0F1012`, header 9.3%h with `Choose a track` (30px@1080), search field x12.8–36.3% placeholder `Search tracks...`, `{n} layouts` count, right `View: Grid · 5 ▾` / `Sort: Name ↑` / `Close` buttons (54px h, radius 8px, `#1B1C21`/`#2E2F36`).
- Grid 5 cols @1920 (card 359×277px, gaps 20×23px, x-margin 31px), responsive 4/3/2 cols below 1500/1100/760px; card `#17181C` radius 15px, photo 321×161 radius 12px, `n layouts` dark pill top-left (only n>1), outline chip 84×84 bottom-right (white SVG outline, red `#F83150` start dot), name 22px semibold single-line ellipsis, sub `{Country} · {length} m` 18px `#9A9DA5` no separator. Selected = 3px `#F83150` border + glow; keyboard focus = same; hover `#202125`.
- Layout model: flatten layouts to cards (vanilla/CM-Linux) BUT group-aware: badge = venue layout count, and detail/preview step (click card → detail, Enter/double-click → pick) with CM-original outline-thumbnail strip under large preview to switch sibling layouts without returning to grid; heading shows `{Track} — {Layout}`.
- Detail panel per §5: outline hero left 68.9%w, info right 26.9%w: preview, `LENGTH {n} m` + `PIT BOXES {n}` stat boxes, `DETAILS` Country/City/Folder rows, tag pills, `ABOUT` description; **add `WIDTH {range} m` + `DIRECTION` boxes** (metadata exists, no reference displays it — deliberate improvement, labelled as such in code). Return strip per §5 QD spec (`TRACK` label, `2507 m · 18 pit boxes`, `Change`).
- Search/filter/sort exactly: text search (name/country/city/tags/author, `/` focus, as-you-type); filter pills `Country` `Tag` (vanilla) opening value menus; sort menu `Name ↑↓`, `Recently used`, `Length`, `Pit boxes` (last two = clone extension, unverified in CM); view toggle Grid 5/4/3 + List (list = CM-original rows, cyan-or-red selected fill); rating stars + favourite filter in list/detail only; broken/locked state = orange triangle + 40% opacity.
- Data per layout: `{id, venueId, name, country, city, lengthM:int, widthM:"10-15"|int, pitBoxes:int, run, tags[], author, year, description, outlinePath, preview}`; seed wave-1 §5 values; enforce opponents ≤ pitBoxes; persist last pick + favourites + sort/view.
- Keys: Arrows move, Enter pick, Esc close, `/` search, `X` sort, `V` view (footer hint bar verbatim layout §4). Empty state: `No tracks match “{q}”` + clear-filter button. Transitions ≤150ms. Own/generated preview art + original SVG outlines only; no logos/ripped assets.
