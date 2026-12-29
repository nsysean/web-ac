# Assetto Corsa — main menu + launcher layout (recon R1-1)

Reference only. Do not ship ripped logos/fonts/art/music/UI text; replicate layout/behaviour with original assets and wording where needed.

Scope note: two distinct UIs exist. **PC (2014)** = separate HTML launcher in front of the sim — the model for WEB-AC. **Console PS4/Xbox One (2016)** = entirely new gamepad UI; included only as a tile-layout variant. Console got "an entirely new UI optimised for use with a gamepad" (https://en.wikipedia.org/wiki/Assetto_Corsa), described by reviewers as slicker/simpler than PC (https://www.gameskinny.com/reviews/assetto-corsa-review-realistic-racing-simulator/).

## 1. PC launcher — what it is

- Separate process from driving: launcher (`AssettoCorsa.exe`) stays in background while the sim (`acs.exe`/`acs_x86.exe`) runs; video resolution/fullscreen settings apply to the driving window, not the launcher. F11 toggles launcher fullscreen/windowed (guide transcript: https://videodb.org/assetto-corsa-pc-getting-started-guide-including-content-manager-sim-racing-system-the-crew-chief/759TcHZCBww ; shortcut list: https://defkey.com/assetto-corsa-shortcuts?pdf=True&modifiedDate=20250129T115247).
- Tech: UI/launcher core in C#, frontend in HTML "to allow users to create interface modifications" (https://en.wikipedia.org/wiki/Assetto_Corsa). Logs show a CEF/WPF window loading `launcher/themes/default/index.html`, theme named "Assetto Corsa v.0.18.0105.5092", width limited to 2560px, intro at `launcher/themes/default/video/intro.ogv` (https://steamcommunity.com/app/244210/discussions/0/1642043096901215738/). Implication: menu is literally a web page over a dark backdrop — directly portable to WEB-AC DOM/CSS.
- Boot flow: skippable intro trailer (click to skip) → title/language choice → start screen → main menu (guide above; screenshot captions https://www.mobygames.com/game/70429/assetto-corsa/screenshots/windows/).

## 2. PC screens (from saved screenshots, all 600×338 reference thumbs)

Images in `../images/ui/`: `main-menu-pc-start-special-career.jpg`, `main-menu-pc-main-news-left-rail.jpg`, `main-menu-pc-drive-modes.jpg`, `main-menu-pc-options-display.jpg`, `main-menu-pc-car-brand-select.jpg`, `main-menu-pc-track-select.jpg`, `main-menu-pc-special-events.jpg`.

### 2.1 Start screen
- Full-bleed, very dark blurred track/car backdrop, vignetted to near-black at edges; no chrome, no top bar.
- One centred **2×2 photo-tile grid**, approx x 32–68% of width, y 33–65% of height (measured on screenshot). Tiles: top-left Main Menu (red road car), top-right Career (steering wheel/cockpit), bottom-left Special Events (red sports car), bottom-right Custom Championships (GT car). Thin dark gutters (~2–4px at 1080p scale), square corners, label in small white text at a tile corner over a dark gradient strip.
- Game logo sits **on top of the grid centre**, overlapping all four tiles — the only branding on screen. For WEB-AC: put an original wordmark/badge there, not the AC logo.
- Behaviour: hover tile → tile brightens/scales slightly; click enters that section directly (Special Events/Career bypass the main menu). Caption confirms: "jump into racing with Special Events, start/continue a career or go to the Main Menu" (MobyGames, above).

### 2.2 Main menu (home)
- Same dark blurred backdrop. Content occupies only the **centre ~55% of width**; large empty dark margins left/right — a centred column layout, not edge-to-edge.
- **Left red vertical icon rail**: solid red bar approx x 29–33%, y 16–62%, logo above it. Stacked white line icons (home/profile, steering wheel = Drive, trophy/flag = Career, replay, gear = Options, etc.); MobyGames: "Lots of options are on the left behind the red icons while the screen shows news about the game." Selected section expands: its name in large thin white type appears **left of the rail** with a small subtitle, and the active icon cell pops out to the right of the rail (see Drive/Options shots).
- Guide summarises main menu as four sections: **Drive, Career, Replays, Options** (videodb guide, above).
- Centre column (~x 34–49%): circular avatar + driver name at top, small icon tabs under it, then a stacked news/announcement list (dark translucent rows, tiny grey text, red scrollbar thumb on the right edge).
- Right column (~x 51–74%): "Favourites" panel (empty-state text when none) above a video/channel panel — 16:9 thumbnail with red right-edge accent bar and caption strip below.
- Panels are flat, square-cornered, semi-transparent black/grey (`rgba(20,24,26,.75)`-ish) with 1px lighter top edge; no drop shadows, no rounding.

### 2.3 Drive (session setup) — the core screen
- Rail persists; "Drive" heading left of rail. Top-centre **horizontal mode strip**: row of small circular white icons (Practice, Hotlap, Time Attack, Drift, Drag, Quick Race, Race Weekend, Championship, Online, Special Events…), selected mode shown as a red pill/label above the strip; a chequered-flag motif and a **large red circular GO/drive button** at the strip's right end — the single primary action.
- Below: three-column setup card — car brand badge + car thumbnail (left/centre), track outline map (right); under it a settings grid (session time, weather, opponents, realism/assists, results) in muted grey rows with white values and red toggles/sliders. Screenshot shows e.g. 12:00, mid-clear, opponents/realism columns, greyed "Results" column.
- Mode list (Steam feature list, mirrored at https://www.2game.com/ko-kr/product/assetto-corsa-steam-key): Free Practice, Racing vs AI (Quick Race), Race Weekend (practice+qualifying+race), Hotlap, Time Attack, Drift, Drag, Career, Custom Championship, Online, Special Events. Four assist profiles: Gamer / Racer / Pro / Custom.
- Car select: brand grid first (25 brands in base-era shot), then models, then spec sheet + colour/livery + showroom (MobyGames captions). Track select: list/grid where each layout is a separate entry with outline preview.
- Special Events: filter icon row on top, then **2-column grid of photo cards** (car image, event name top-left in white, small red/grey metadata strip at card bottom), scrollable, red scrollbar.

### 2.4 Options
- Rail + "Options" heading; sub-nav icons appear right of rail (Video, Audio, Controls, General…). Video page tabs across top: **Display | Effects | View | Reflections** (guide, above). Form style: left labels in small grey, controls right — red dropdown pills (e.g. resolution, Single Screen), red checkboxes/ticks, thin sliders with red fill + white thumb. Dense, utilitarian, lots of small text; reviewers called console options "very, very basic" by contrast and PC settings "top notch" (GTPlanet https://www.gtplanet.net/forum/threads/your-assetto-corsa-reviews.349168/ ; GameSkinny, above).

## 3. Console main menu (variant, 2016)
- Tile dashboard filling most of screen: **Special Events, Drive and Career as three large photo tiles** across the bulk of the screen; below, **three smaller tiles: News, Replays, Options** (GTPlanet, above). Same red/black/white palette, bigger type, D-pad focus = bright outline/scale. Drive = sandbox (Free Run→Race Weekend, Drift, Online, Time Attack), nothing locked; Career = themed series, low-power FWD cars first, AI Easy→Alien (4 levels).
- Console screenshot download failed (403) — URL recorded in sources JSON; layout above is from review text, not the image.

## 4. Visual system (sampled from saved screenshots)

| Token | Value | Notes |
|---|---|---|
| Backdrop | `#172224` corners, near-black vignette | blurred dark track photo, teal-grey cast |
| Accent red | median sampled `#B0050B`, bright state ≈ `#E30613` | rail, selected pill, GO button, scrollbar, toggles; ~1.2–1.8% of pixels |
| Panel | `rgba(18,22,24,0.78)` | flat, square corners, no shadow |
| Panel alt / row | `#2A2F31`–`#3A4043` | settings rows, news rows |
| Text primary | `#F2F2F2` | headings, values |
| Text secondary | `#9AA3A6` | labels, metadata, empty states |
| Divider | `rgba(255,255,255,0.08)` | hairlines only |

- Typography style: light-weight humanist sans (thin/regular), sentence-case headings at large size with tight leading, small (~11–13px at 1080p) grey labels, occasional uppercase micro-labels. No condensed/italic display font in menus; numbers tabular in settings. Use a system sans stack in WEB-AC — do not embed AC's font.
- Iconography: thin white line icons inside the red rail / dark circles; selected = red fill or white-on-red. Chequered flag used sparingly as motif at mode strip / GO area.
- Motion (observed/typical of the HTML theme): fast fades/slides between sections (~150–250ms), hover brighten on tiles/cards, no parallax, no animated background beyond intro video. Keep WEB-AC transitions ≤250ms, transform/opacity only.

## 5. Behaviour summary

| Element | Behaviour |
|---|---|
| Intro | Fullscreen video, click/key skips |
| Start 2×2 tiles | Direct entry: Main Menu / Career / Special Events / Custom Championships |
| Red rail | Persistent section nav; active section name expands left of rail; content swaps right, backdrop unchanged |
| Mode strip (Drive) | Icon row selects session type; setup card below updates; red circular GO launches sim |
| Car/track pickers | Brand→model→spec/colour; track layout list with outline; selections persist into setup card |
| Special Events | Filter icons + scrollable 2-col card grid; card = preset car/track/mode + medal target |
| Options | Tabbed dense forms; changes persist; display settings apply to driving window |
| F11 | Toggle launcher fullscreen (PC) |

## Replicate in WEB-AC:
1. **Structure**: single-page DOM overlay above the Three.js canvas (canvas = blurred/darkened live scene or static dark gradient `#172224`→black vignette, `filter: blur(6px) brightness(.35)` on a backdrop layer). Menu must not block canvas render loop; hide overlay on GO.
2. **Start screen**: centred 2×2 tile grid, `width:min(680px,72vw)`, `aspect-ratio:16/9` per tile pair, gap 4px, square corners, photo/gradient tiles (original renders/screenshots of WEB-AC cars), corner label + bottom gradient, hover `brightness(1.15)` + 1.01 scale, original circular badge centred overlapping tiles. Tiles: Main Menu, Career, Special Events, Custom Championships (rename if desired).
3. **Main layout**: CSS grid `grid-template-columns: 56px 300px 1fr` inside a centred container `max-width:1180px`; red rail `#C4000B` full-height of content block with white inline-SVG line icons (home, wheel, trophy, replay, gear), active icon cell offset +8px right with section title in 28px/300 white placed left of rail (absolute, right-aligned). Centre column: avatar circle + name, tab icons, news list rows `rgba(18,22,24,.78)`. Right column: Favourites panel + 16:9 media panel with 4px red right border.
4. **Drive screen**: mode strip = flex row of 36px circular icon buttons, active = red pill label above; large 56px red circular GO button at right end with chequered-flag SVG accent; setup card below: car thumb + brand, track outline SVG, settings grid (time, weather, opponents, assists Gamer/Racer/Pro/Custom) with red toggles/sliders. GO → fade overlay out (200ms), start session with chosen config.
5. **Pickers/cards**: car brand→model grid, track layout list with outline; Special Events = 2-col photo-card grid, filter icon row, red custom scrollbar (`scrollbar-color:#C4000B transparent`).
6. **Options**: left sub-nav icons, top tabs (Display/Effects/View/Reflections or WEB-AC equivalents), dense form rows, red select pills/checkboxes, thin range sliders with red fill.
7. **Tokens**: `--bg:#172224; --red:#C4000B; --red-bright:#E30613; --panel:rgba(18,22,24,.78); --text:#F2F2F2; --muted:#9AA3A6;` font `system-ui` light/regular, square corners everywhere (`border-radius:0`, circles only for avatar/mode icons/GO), hairline dividers, no shadows.
8. **Input**: mouse hover/click primary; add keyboard arrows+Enter and gamepad focus ring (2px white outline) per console variant; Esc = back one level; F11/fullscreen button toggles `requestFullscreen`.
9. **Console variant (optional toggle)**: 3 large tiles (Special Events/Drive/Career) + 3 small (News/Replays/Options) filling viewport — use for TV/gamepad mode.
10. Do not copy AC logo, fonts, tile photography, news text or icon artwork; all labels above are functional mode names only.
