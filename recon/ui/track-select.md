# Assetto Corsa — Track Select Screen (recon R1-3)

Reference only. No ripped assets/logos/fonts/verbatim UI to reuse. Scope: original *Assetto Corsa* (2014, Kunos, Steam app 244210) vanilla launcher + Content Manager (CM, the de-facto PC launcher most players use instead) track picker. NOT ACC/EVO — those have different full-screen grid pickers (continent tabs, `4586 M / 32 pitboxes` cards) and must not be conflated; see failures/notes. Sources cited inline; images in `../images/ui/track-select-*.jpg`, manifest `sources-track-select.json`.

## 1. Two surfaces to replicate / choose between

| Surface | Character | Evidence |
|---|---|---|
| Vanilla Kunos launcher (2013 EA / 2014 1.0) | Cinematic, stylish, slow, features buried in sub-menus; setting up practice is a multi-screen bore | OverTake retrospective: sleek opening page, then Main Menu hides features in sub-menus, fancy transitions make it slow https://www.overtake.gg/news/comments/74042/ |
| Content Manager (x4fab, gro-ove/actools) + clones | Dense desktop utility: searchable/filterable library, ratings, previews, one window; replaces stock launcher entirely | https://www.content-manager.org/ ; https://assettocorsacontentmanager.com/ ; Linux clone screenshots https://github.com/Hy4ri/content-manager-linux |

Recommendation implied by usage: WEB-AC should model CM's information architecture (search + list + detail) with vanilla's cinematic dark/red styling, not vanilla's nested screens.

## 2. Layout — vanilla launcher

- Full-bleed photographic background (car/track hero shot, darkened/vignetted), UI floats over it; no opaque app chrome/window frame in-game. Image attempted: OverTake/Kunos launcher shot https://www.overtake.gg/attachments/assetto-corsa-ui-jpg.720884/ — FAILED (Cloudflare HTML stub), recorded in §7
- Top area: game wordmark / section title, large thin uppercase type, left-aligned, generous letter-spacing.
- Centre-left: vertical stack of large menu entries (Drive / Career / etc. → sub-menus for mode, car, track); selected entry highlighted, others dimmed white/grey. Each click expands a new full screen rather than a panel — reviewer: "whatever you click will expand", two start buttons, pick car → upgrades/steps → pick track → temperature/track-age/grip build-up https://linustechtips.com/topic/316245-assetto-corsa-review-the-racing-sim-that-reached-the-masses/
- Track step (early UI preview, 2012): list of circuit names (Monza, Imola, Vallelunga visible) beside preview imagery https://virtualr.racesimcentral.net/index7b7a.html
- Bottom: back/confirm affordances, small caps; session summary (car + track + conditions) accumulates before final Start.
- Proportions (approx, 16:9): hero image 100%×100%; menu column ~28–35% width starting ~8% from left, vertically centred; title block top ~6–12% height; footer actions bottom ~5%.

## 3. Layout — Content Manager track picker (primary reference)

Flow: Drive → Single → Quick; first tile = car, second tile = track; click track picture → picker opens; type in Filter box; click track in list; `(2)` after name = multiple layouts; layouts are small outline drawings under the large preview picture; click layout, its name appears in heading; OK → back to Quick Drive; Go! bottom-right https://mapcreator.com.au/help/install . Same: "click the track tile and search" https://drivearth.com/guides/install-assetto-corsa-track

Picker anatomy (CM + Linux clone screenshots `track-select-02/03/04-*.jpg` https://github.com/Hy4ri/content-manager-linux):
- Modal/panel over dimmed Quick Drive, near-full-window (~90% w/h), dark charcoal panel, thin 1px borders, square/near-square corners (radius 0–4px), no drop-shadow theatrics.
- Header row (~40–48px): selected track name (large, ~20–24px, white) + layout name; close/OK actions right.
- Left column (~30–38% width): Filter/search text field at top (~28–32px tall, dark inset), then vertically scrolling single-column list of track names (~22–28px row height, 13–14px text). Rows: name left, layout-count `(n)` suffix, faint star-rating outlines at right edge (visible when panel widened; filter to 5★, 25/page in content view) https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-1202 . Selected row: solid red highlight bar, white text. Hover: lighter grey. Missing-content/broken tracks: small orange warning triangle (community reports) — treat as status icon slot.
- Right/detail column (~62–70%): large preview photograph of circuit (16:9-ish, fills column width, ~45–55% of panel height) with white track-outline drawing overlaid or beneath; below it a row/grid of small layout outline thumbnails (each ~80–120px wide, white line on dark) with layout name under/over; selected layout outlined/highlighted in red/accent.
- Detail text block under preview: country, city/author/year for mods, description paragraph, and spec lines (length, pit boxes — §5). Mod-browser variant shows Country/City/Year/Author + description left, preview thumbnail right, blurred track photo as background https://www.facebook.com/groups/1410843649241929/permalink/4126112227715044/ (description only, not downloaded).
- Footer: OK/Select primary button bottom-right (red or accent), Cancel/back secondary; in Quick Drive the launch button is labelled `Go!` bottom-right https://mapcreator.com.au/help/install
- Quick Drive behind picker: two large tiles side-by-side (car left, track right, each ~40% width, preview image + name caption), mode tabs (Practice/Hotlap/Race/Track Day/Weekend/Drift/Drag), conditions row (time, weather, track surface, temperature, wind), assists/difficulty; summary readable at a glance. Session example values: Time 12:00, Weather Random, Track Optimum, 26.0°C, Wind 0 km/h (ACC-adjacent post, values illustrative only).

### Observed directly (CM-Linux clone screenshots, 1280×722)
- Picker `02`: header `Choose a track` 22px + search field `Search tracks…` (~300px) + `46 layouts` count left; `View: Grid · 5`, `Sort: Name ↑`, `Close` buttons right. Body = 5-column card grid, ~14px gutters, page bg ~`#101014`, cards ~`#1B1B20` radius ~10px. Card: preview photo (~16:8, radius ~8px) with dark pill badge top-left `4 layouts` and dark rounded outline-chip bottom-right (white outline, red start dot, ~56px sq); below, name 15px white, muted 12px `Country · 5793 m` (no thousands separator). Selected card (Magione): 2px pink-red border + glow, no fill. Footer key-hint bar: `Enter Pick · Esc Close · X Sort · / Search · V View` with key caps.
- Layouts `03`: same shell, layout-level cards. Quick Drive `04`: top nav (Drive/Online/Garage/Tracks/Career/Events/Mods/Settings), car panel left ~62%, SESSION/CONDITIONS right ~36% (mode segmented control, selected = pink-red fill; time slider pink-red; temp stepper), track strip bottom-left: 180px thumb + `TRACK` label + name 20px + `Magione, Italy` + `2507 m · 18 pit boxes` + white outline + `Change` button; `Go!` pink-red button bottom-right; footer key hints + `Loaded 181 cars and 46 track layouts`.
- Takeaway: grid-of-cards with outline chip is more scannable than CM-original list+detail for ≤~50 tracks; list+detail scales better to hundreds of mods. WEB-AC: grid default, list toggle (View/Sort controls as observed).

## 4. Colours / typography (sampled/estimated from screenshots — verify against images, do not treat as brand spec)

| Role | Approx hex | Notes |
|---|---|---|
| Panel/background | `#141414`–`#1E1E1E` | near-black charcoal, slightly warm |
| Raised panel / row hover | `#2A2A2A`–`#333333` | |
| Inset field | `#0D0D0D`–`#111111` | search box darker than panel |
| Primary text | `#F2F2F2`–`#FFFFFF` | |
| Secondary/muted text | `#9A9A9A`–`#B5B5B5` | specs, unselected rows |
| Accent / selection | vanilla/CM `#C8102E`–`#E10600` red; CM-Linux clone observed pink-red ~`#FF2E4D` | selected row/card border, primary button, toggles, slider, outline start-dot |
| Warning | `#E8862E` orange | missing-content triangle |
| Outline drawing | `#FFFFFF` on transparent/dark | track map line, ~2px |
| Borders/dividers | `#3A3A3A`–`#444444`, 1px | |

Typography: humanist/grotesque sans throughout (Segoe UI-like in CM on Windows; CSP expects Verdana/Segoe UI present https://github.com/Hy4ri/content-manager-linux — do NOT bundle those fonts). Hierarchy: track name 20–28px semibold; section labels 11–12px uppercase letter-spaced muted; list rows 13–14px regular; spec values 13–14px with muted labels; numbers tabular where possible. Vanilla launcher: much larger thin/light uppercase display type (32–56px titles), wide tracking, white on photo with subtle shadow.

## 5. Data shown per track (fields + real values)

Fields in AC track metadata (`ui/ui_track.json` + preview/outline/badge images in `ui/` https://racetrackdesign.com/guides/how-to-install-your-track-in-assetto-corsa): name, layout/config name, country, city, author, year, description, length (m), width (m), pit boxes (= max grid; pit-box count is also grid size, ibid.), racing direction (clockwise/anti-clockwise/dragstrip/drift), tags, rating, DLC/source. Picker surfaces mainly: name, layout count, preview, outline(s), length, pit boxes; content view adds rating/filters/stats (filters, ratings, driving statistics https://assettocorsacontentmanager.com/ ; search/filter by name, class, tag, brand, country https://www.content-manager.org/).

Original AC values (Altar of Gaming compilation of in-game data https://altarofgaming.com/game/assetto-corsa/tracks/ — 45 layouts: 35 base + 10 DLC per that page; Steam copy says 24 configurations from 15 circuits for an earlier/base framing https://store.steampowered.com/sale/assettocorsafranchisesale ; OverTake: 17-strong base track list https://www.overtake.gg/news/comments/74042/ — counts differ by DLC/date, cite carefully):

| Track / layout | Country | Length | Width | Pit boxes | Direction / note |
|---|---|---|---|---|---|
| Monza | Italy | 5,793 m | 12 | 26 | clockwise |
| Monza 1966 Full | Italy | 10,000 m | 12 | 25 | historic + banking |
| Spa (Spa-Francorchamps) | Belgium | 7,004 m | 15 | 24 | clockwise |
| Imola | Italy | 4,909 m | 15 | 24 | anti-clockwise |
| Mugello | Italy | 5,245 m | 14 | 24 | clockwise |
| Vallelunga | Italy | 4,085 m | 14 | 24 | clockwise; Classic 3,222 m |
| Magione | Italy | 2,507 m | 11 | 18 | clockwise |
| Silverstone GP | UK | 5,901 m | 14 | 24 | Intl 3,619 / National 2,638 / 1967 4,710 m |
| Brands Hatch GP | UK | 3,908 m | 11 | 24 | Dream Pack 3; Indy 1,929 m |
| Nürburgring GP | Germany | 5,148 m | 14 | 24 | Sprint 3,629 m |
| Nordschleife | Germany | 20,832 m | 15 | 24 | Dream Pack 1; Endurance 25,378 m/24; Tourist 19,100 m/32 |
| Barcelona GP | Spain | 4,655 m | 11 | 24 | Dream Pack 2; Moto 4,727 m |
| Red Bull Ring GP | Austria | 4,326 m | 12 | 24 | Red Pack; National 2,336 m |
| Laguna Seca | USA | 3,602 m | 11 | 24 | anti-clockwise |
| Zandvoort | Netherlands | — | — | — | added free in v1.2 https://store.steampowered.com/news/posts?appids=244210&enddate=1445089952 |
| Black Cat County | USA (fictional) | 6,478 m | 15 | 24 | Long 11,244 m |
| Highlands | Scotland (fictional) | 8,152 m | 10 | 24 | Long 12,191 / Short 1,714 / Drift 5,167 m |
| Drift | Japan | 905 m | 15 | 18 | drift layout |
| Drag strips | Italy | 200–2,000 m | 15 | 2 | dragstrip |
| Trento-Bondone | Italy | 17,619 m | 8 | 4 | hillclimb |

Formatting: length in metres with thousands separator (`5,793 m`) in data pages; CM-style cards elsewhere compress to km (`5.79 km`) — pick one, metres matches AC metadata. Pit boxes must cap opponent/grid count in session setup (slot count ≤ pit boxes, CM shows it at pick time https://roundswon.com/guides/how-to-add-cars-and-tracks-to-an-assetto-corsa-server).

## 6. Behaviour / interaction

- Search-as-you-type filter (name; CM also tag/author/country syntax e.g. `author:JTBH` https://www.patreon.com/JTBH/posts/5-assetto-corsa-176688050); F5 refreshes list after install (ibid.).
- Single click selects + updates preview/outline/specs instantly (no page change); layout thumbnails switch config, updating length/pit boxes/heading; OK confirms, Esc/Cancel reverts; double-click/Enter = confirm (standard CM list behaviour — mark as inferred).
- Keyboard: type-to-filter, ↑/↓ moves selection, Enter confirms. Controller-first navigation in clone (badges inline) https://github.com/Hy4ri/content-manager-linux — WEB-AC should support arrows+Enter at minimum.
- Favourites/ratings: star rating per track, filter by rating; favourites in online/server contexts. Recent/last-used track persists between launches (CM saves last Quick Drive session; clone stores it in settings).
- Validation states: missing/broken content flagged (orange triangle), uninstalled DLC tracks shown but not selectable in vanilla; grid-size warning when opponents > pit boxes.
- Transitions: vanilla = slow cinematic crossfades/slides between full screens (criticised); CM = instant panel open, preview swaps immediately. WEB-AC: ≤150ms fade/slide, no blocking animation.
- Empty states: filter with no matches → empty list + muted "no tracks" (inferred; design it), missing preview → outline-only placeholder, missing outline → generate/hide gracefully.

## 7. Images collected (reference only)

`01` vanilla launcher UI FAILED — https://www.overtake.gg/attachments/assetto-corsa-ui-jpg.720884/ returned Cloudflare challenge HTML, not saved; `02` CM-Linux track picker; `03` CM-Linux track layouts; `04` CM-Linux Quick Drive (car+track tiles); `05–08` track preview artwork Monza/Spa/Nordschleife/Imola (Altar of Gaming) showing preview-photo style. All ≤1280px wide, JPEG q80, <300KB. Full URLs + licence notes in `sources-track-select.json`. Failed/not attempted: Facebook/Instagram picker photos (login-walled, descriptions used instead), Steam store screenshots (mostly on-track shots, not picker), ACC/EVO grids (wrong game).

## Replicate in WEB-AC:
- One screen, CM architecture + vanilla mood: full-bleed darkened track photo background (`#141414` overlay ~70%), centred panel ~92%×88% max 1400px, charcoal `#1A1A1A`, 1px `#3A3A3A` borders, radius ≤4px.
- Header: `SELECT TRACK` 12px uppercase muted + selected track name 24px semibold white; close ✕ right.
- Left 34%: search field (autofocus, placeholder "Filter tracks…", `#0D0D0D` inset) + scrollable list, 28px rows, 14px text, layout-count `(n)` muted suffix, star/favourite slot right; selected row solid red `#E10600`–`#FF2E4D` white text (grid variant: 2px accent card border, no fill); hover `#2A2A2A`; ↑/↓/Enter/Esc wired; type-to-filter on name/country/tags.
- Right 66%: preview image 16:9 (own/generated art, never ripped) with white 2px SVG outline overlay; layout thumbnail strip beneath (outline mini-maps ~96px, selected = red border + name in heading); spec grid: Country / Length (m, tabular) / Pit boxes / Width / Direction / Layouts, muted 11px uppercase labels over 15px values; 2–3 line description.
- Footer: Cancel (ghost) + `Select track` primary red button bottom-right; Enter = select. On confirm, return to session screen with track tile updated and grid cap = pit boxes enforced.
- Data model per track: `{id,name,country,lengthM,widthM,pitBoxes,direction,layouts:[{id,name,lengthM,pitBoxes,outlinePath}],preview,tags,rating,favourite}`; seed with §5 values (facts, not assets); draw outlines as original simplified SVG paths.
- States: no-results, missing-preview placeholder, disabled (locked) row at 40% opacity with lock note; persist last selection + favourites in localStorage; responsive: <800px stack list over detail, preview 16:9 full width.
- Type: system grotesque stack (Inter/system-ui), no bundled proprietary fonts, no Kunos/AC logos or verbatim strings beyond generic labels ("Select track", "Pit boxes").
