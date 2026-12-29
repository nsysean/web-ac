# Assetto Corsa main menu/launcher — deep measurements (WAVE2 R1)

Reference only: replicate layout/measurements/behaviour with original assets; do not ship logos, fonts, photography, icon art or news text. Builds on `main-menu-launcher.md` (wave 1); corrections/additions below supersede it where they conflict.

## 0. Method + the one big correction

- Sources: 19 MobyGames screenshots total (7 wave-1 + 12 new in `../images/ui/main-menu-deep-*.jpg`, all 600×338 as served; PC https://www.mobygames.com/game/70429/assetto-corsa/screenshots/windows/ , PS4 https://www.mobygames.com/game/70429/assetto-corsa/screenshots/playstation-4/ ), plus text sources cited inline. No ≥1080p menu capture was obtainable (Steam store shots are gameplay; MobyGames serves 600×338) — so positions are measured on 600×338 and scaled ×3.20 (x) / ×3.195 (y) to 1920×1080. Percentages are exact from pixels; px@1080 are rounded. Red-rail geometry and colours were measured programmatically with PIL (red mask R>110,G<80,B<80; median of masked pixels), the rest by eye against the same frames (±0.7% ≈ ±13px@1080).
- **Correction to wave 1: the PC launcher UI is a FIXED-SIZE BLOCK, not fluid.** At 1920×1080 the whole menu occupies x≈582–1398 (30.3–72.8%, ≈816px wide), y≈36–700 (3.3–64.8%). Left margin ≈582px, right ≈522px, bottom ≈380px of empty backdrop. It does not stretch to the window; on a 1280×720 window the same block fills most of the screen, which is why most web captures look "full". WEB-AC exact-clone must therefore use a fixed ~816px-wide stage centred horizontally, top-anchored ~36–80px, and only scale the whole stage down (transform) on small viewports — not reflow.
- Backdrop (all PC screens): one static, heavily darkened/blurred track photo, horizon band y≈24–64%, vignette to flat colour at corners. Sampled corners identical across 6 PC shots: TL/TR `#172224`, BL `#18191B`, BR `#17181C` — i.e. the photo is composited over a `#172224`→`#17181C` vertical gradient. No animation, no parallax.
- Launcher facts (wave 1, re-confirmed): HTML theme `launcher/themes/default/index.html` in a CEF/WPF shell, width capped 2560px, intro `video/intro.ogv`, F11 toggles fullscreen (https://steamcommunity.com/app/244210/discussions/0/1642043096901215738/ , https://defkey.com/assetto-corsa-shortcuts?pdf=True&modifiedDate=20250129T115247). Theme modules named in the wild: `modules/career2`, `modules/champs`, `modules/online`, `modules/help`, `js/ac.localization.*.js` (https://www.overtake.gg/downloads/assetto-corsa-german-language-file-improvement.15642/).

## 1. Colour tokens (PIL-sampled, median of red mask)

| Token | Hex | Evidence |
|---|---|---|
| Backdrop top / bottom | `#172224` / `#17181C` | corners, 6 PC shots identical |
| PC rail/accent red | `#AC0809`–`#AD0910` median; use `#B0050B`, bright/hover ≈`#E30613` | home/drive/options/brand/models medians `#AC0809,#A51F28,#AA0503,#AC090A,#AD0910` (drive/track medians pulled dark by photo reds) |
| PC red pixel share | 1.44–1.70% of frame (home 1.44, options 1.70, special events 1.49) | red mask count |
| Panel | `rgba(18,22,24,.78)` over backdrop; solid rows `#2A2F31`–`#3A4043` | wave-1 sampling, consistent in new shots |
| Console selected tile | median `#C91F22` (22.75% of frame is red incl. backdrop car) | PS4 main menu |
| Console accent (buttons/bars) | `#BC0000`–`#BD1917` median | PS4 track/options/quick-race |
| Console unselected tile | near-black navy `rgba(10,14,22,.82)` | PS4 main menu/options |
| Console header/footer band | `rgba(8,10,14,.75)`, TL sampled `#080808` | PS4 shots |
| Text primary / secondary | `#F2F2F2` / `#9AA3A6`; console meta grey ≈`#8A94A0` | both |
| Name bar (console cards) | slate `#2A3440`-ish, selected = red | PS4 quick race/track |

## 2. Typography

- PC: light humanist sans throughout (system-sans clone is fine; do not embed the original font). Section title ("Drive", "Options") ≈30px@1080, weight 300, sentence case, white, right-aligned ending ~12px left of rail, with a ≈11px grey subtitle under it. Panel headings ("Favorites", "Assetto Corsa Channel", "Select brand") ≈17px/400 white sentence case. Body/labels 13–15px, values white, labels `#9AA3A6`. Micro-labels uppercase ≈11px letterspaced (`INFORMATION`, `TECH SPECS`, `POWER GRAPH` on car spec). Tile labels on start screen ≈13px white sentence case. Numbers tabular in settings.
- Console: condensed bold sans, **uppercase, slight italic/oblique feel** for tile labels: large tiles ≈44px@1080, small tiles ≈26px; header screen title ("Options", "Track selection", "Car & Track selection") ≈20px/400 sentence case next to logo; footer prompts ≈15px uppercase; card meta 15px sentence case, values right-aligned. Ghost duplicate of each large-tile label sits offset ≈+38px down, clipped by tile bottom, in translucent red (unselected) / dark red (selected) — a signature detail, replicate with `::after{content:attr(data-label)}`.

## 3. PC flow, screen by screen (1920×1080 coordinates)

### 3.1 Intro → title/language (`main-menu-deep-pc-title-language.jpg`)
Intro video fullscreen, click/key skips (https://videodb.org/assetto-corsa-pc-getting-started-guide-including-content-manager-sim-racing-system-the-crew-chief/759TcHZCBww); version string shown on intro (https://store.steampowered.com/news/app/244210/view/2905340928361525518). Title screen: logo centred x≈845–1075 (44–56%), y≈454–594 (42–55%); below it two small black language pills side by side, each ≈110×28px, centred as a pair x≈806–1114, y≈616–648, 12px white text (e.g. English / Italiano; full language list not captured). Nothing else on screen. Caption: "The title screen offers a choice of languages" (MobyGames PC page above).

### 3.2 Start screen (wave-1 `main-menu-pc-start-special-career.jpg`)
2×2 photo-tile grid x=640–1280 (33.3–66.7%), y=356–691 (33–64%); tile ≈316×164px, gutter ≈6px both axes, square corners. Labels inside tile corners, 13px white over dark gradient: **Main Menu** top-left of TL tile, **Career** top-right of TR, **Special Events** bottom-left of BL, **Custom Championships** bottom-right of BR. Logo overlaps grid centre, ≈180×110px, centred on the cross gutter. Hover: tile brightens (≈+15% brightness); click goes straight to that section (Career/Special Events/Custom Championships bypass home). No rail, no footer, no back button.

### 3.3 Home / main menu (wave-1 `main-menu-pc-main-news-left-rail.jpg`)
- **Red rail**: x=582–653 (30.3–34.0%, 74px wide), solid red y=127–504 (11.8–46.7%, 377px) = **5 square cells ≈74×75px** stacked, white line icons centred (≈34px glyphs). Logo above rail x≈582–653, y≈80–127. Rail persists on every home-level screen; only the active cell changes.
- **Active cell pops right**: the selected section's cell is duplicated/shifted ≈+74px right of the rail (x≈653–727) at its row height, and the section name appears **left** of the rail (right-aligned, ends x≈570) with grey subtitle. In Options shot the rail has a literal gap at y=356–430 (33.1–39.8%) where the gear cell popped out; in Drive the wheel cell pops at y≈190–265. Home itself has no popped cell and no left title (profile column instead).
- **Centre column** x≈672–826 (35.0–43.0%): circular avatar Ø≈64px at (672,130), driver name right of it ≈17px; row of 3 small icon tabs under (y≈205–235); news list y≈240–470: stacked dark translucent rows ≈154×44px, 11–12px grey/white text, red scrollbar thumb (≈6px wide) on the column's right edge. News feed with unread notification is a launcher feature (https://store.steampowered.com/news/posts/?appids=244210&enddate=1386340486).
- **Right column** x≈979–1398 (51.0–72.8%): "Favorites" heading y≈140, empty-state grey text under it ("No favorites have been recorded yet"-style, exact string illegible at 600px); "Assetto Corsa Channel" heading y≈462; video thumb x=979–1398, y≈486–645 (419×159) with **8px red bar on its right edge** and a caption strip below (y≈645–700, 11px grey). Content bottom ≈700px; below is empty backdrop.
- Rail sections (guide): **Drive, Career, Replays, Options** + home/profile (https://videodb.org/assetto-corsa-pc-getting-started-guide-including-content-manager-sim-racing-system-the-crew-chief/759TcHZCBww). Third-party modules can insert extra rail items (e.g. Sim Racing System appears "below drive" after enabling in Options>General, same guide).

### 3.4 Drive (`main-menu-pc-drive-modes.jpg`, `-special-events.jpg`, `-car-brand-select.jpg`, `-track-select.jpg`, `main-menu-deep-pc-car-models-bmw.jpg`)
- Header zone y≈36–235, x=672–1398: three vertical category tabs at top-left of the zone (rotated labels, red selected tab ≈38×104px, e.g. Challenges/Race/Online groupings — exact three labels illegible, treat as unconfirmed), a red gradient band y≈140–190 running x≈860–1398 fading into a chequered-flag pattern at the right end, and the **GO button: solid red circle Ø≈74px** at x≈1240–1314, y≈140–214, white ring, overlapping the band. It is the only primary action; no text label.
- **Mode strip**: row of circular icon buttons Ø≈40px, spacing ≈90px, y≈170–215, x from ≈760; selected mode = red-filled circle + red name pill/label above-left (e.g. "Time Attack" label visible at x≈672,y≈215, 13px). Modes (Steam list https://store.steampowered.com/app/244210/__Assetto_Corsa/?l=indonesian&snr=1_1056_4_1056_curatorfeatureddiscount&curator_clanid=32244664): Practice (Free Practice), Hotlap, Time Attack, Drift, Drag, Quick Race, Race Weekend, Championship/Custom Championship, Online, Special Events; assist profiles Gamer/Racer/Pro/Custom. Exact left-to-right icon order not legible at 600px — order above is the Steam/guide order, flag as approximate.
- **Setup card** x=672–1230 (35.0–64.1%), y≈255–700: header row y=255–380 split car (brand badge Ø≈64 + car thumb) | track (white outline map on dark/photo); settings grid below y=380–700 in 4 muted columns (session: time e.g. 12:00, weather e.g. Mid Clear, track state Optimum, temp; opponents; realism/assists; results greyed). Row height ≈36px, label 12px grey left, value 14px white right, red toggles/sliders.
- **Special Events**: filter icon row (Ø≈32px circles) y≈220–255 + search; 2-column card grid x=672–1230, card ≈275×150px, gap ≈8px, photo top, event name 15px white top-left over photo, red/grey metadata strip ≈22px at card bottom (car/track/medal), red scrollbar right. Visible names include "Mikey Likes It", "Road To The Stars", "Feel The Road!", "Placebo Effect", "The New Black" (functional labels, record only).
- **Car brand select**: heading "Select brand" x=672,y≈255; icon grid x=672–1180, y≈290–560, ≈7 columns, cell ≈64×64px, brand badges centred; first cell "All" = solid red square white text. 25 brands in capture (MobyGames caption).
- **Car models** (`main-menu-deep-pc-car-models-bmw.jpg`): 3-column grid x=672–1230, card ≈182×110px, dark studio thumb, name strip at bottom, small purple/red corner tag on DLC/step variants; brand badge Ø≈64px floats **outside** grid at x≈1250,y≈255. Back/forward chevron pills (red, ≈28×20px) top-right of header zone x≈1310–1398.
- **Track select**: 2-column cards ≈275×150px like Special Events; white track-outline stroke ≈3px centred over photo, layout name 14px top-left, two small circle icons top-right (favourite/info); **selected card = full red overlay** (Magione in capture) with outline/name still white. Each layout is a separate card (Monza, Monza 1966 - Full Course, Monza 1966 - Junior Course, Monza 1966 - Road Course, Laguna Seca…).
- **Online**: Drive>Online>Server List; search by name, select server + car, Join; stock list is bare-bones vs Content Manager (https://www.assettocorsamods.org/assetto-corsa-servers/). No screenshot captured — layout unmeasured, do not invent.

### 3.5 Car spec / colour (`main-menu-deep-pc-car-spec-colour.jpg`) — wider stage
Stage widens to x≈557–1286 (29.0–67.0%). Brand badge Ø≈90px top-left overlapping hero; car name centred top ("BMW M3 E30", ≈17px); row of 6 circular icon buttons Ø≈36px top-right (colour/livery, showroom, specs… exact glyphs illegible). Hero image x=557–1286, y≈110–440, black studio. Bottom row y≈455–660, three panels: **INFORMATION** (text, red scrollbar), **TECH SPECS** (label/value rows: Power, Torque, Weight, Top Speed…), **POWER GRAPH** (white/red curve on dark grid). Panel headings 11px uppercase letterspaced, body 12px grey.

### 3.6 Options (`main-menu-pc-options-display.jpg`) + Controls wizard (`main-menu-deep-pc-controls-mouse.jpg`)
- Options: rail + popped gear cell + "Options" title left; sub-nav icon column immediately right of rail x≈665–727 (Video/Audio/Controls/General… icons with 10px labels under, y≈330–560); form panel x≈760–1230, y≈90–560. Video tabs across panel top: **Display | Effects | View | Reflections**, active = white text, inactive grey, ≈17px. Rows: label right-aligned grey 13px, control left: red dropdown pills ≈150×26px white 13px text (resolution "2560 x 1440", "Single Screen"), red checkbox ticks ≈16px, thin sliders (track ≈150×3px, red fill, white thumb Ø≈12px) with value left. Advisory text block 11px grey at panel top. Options>General contains: View update log (https://store.steampowered.com/news/app/244210/view/2905340928361525518), UI Modules/app toggles (https://crashmods.com/guides/assetto-corsa-python-lua-apps/), ignore-Windows-display-scaling + keep-track-conditions toggles (https://www.assettocorsa.net/forum/index.php?threads/assetto-corsa-v1-1-3-update-changelog.22274/). Video>Display rows include Fullscreen Rendering, Vertical Sync, Framerate limit, Anisotropic Filtering, Anti-Aliasing Samples, World detail, Shadow Resolution; Effects: Smoke generation, post-processing, Effect preset, Glare/Depth of field/Motion Blur, Color saturation; Reflections: Mirror Resolution, High Quality Mirror Reflection (https://karekipi.com/en/game/assetto-corsa/rtx-3060-ti).
- Controls wizard is a **different, near-full-height modal**: panel x≈518–1402 (27.0–73.0%), y≈151–929 (14–86%), flat `#23282B`-ish, square corners. "Back" with circle-arrow icon top-left (≈15px); left column = Configuration Presets list (device names, red scrollbar); centre = axis/button assignments (label + red/white value pills); right = Keyboard/Steering Settings sliders; device-type tabs top-right with red selected tab; bottom-right row of 3 circular confirm icons Ø≈36px. This is the only PC screen that uses the lower third.

### 3.7 Career (PC, no direct capture; text-measured)
Red progress bar with % complete at top; series cards in 2 rows (Novice N1–N4, Intermediate I1–I3, Trofeo T1–…), each card = photo + series code/name + events-completed count; locked series dimmed; logo+"Career" top-left; red **RESUME** button top-right (https://www.facebook.com/groups/Simracerthailand/permalink/4302371420000736/). Series/event structure: Novice 1 = 5 events, Novice 2 = 6, Novice 3 = 5, Novice 4 = 7; Intermediate 1/2 = 5 each, Intermediate 3 = 4; medals bronze/silver/gold gate unlocking (https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/8). Geometry unmeasured — clone Special-Events card grid (275×150, 2-col) as placeholder and mark TODO.
Showroom/benchmark captures (`main-menu-deep-pc-showroom-picker.jpg`, `-pc-benchmark.jpg`) are in-sim full-screen (brand badge Ø≈64 top-left + watermark bottom-right in showroom; benchmark = cockpit demo) — i.e. leaving the launcher stage entirely, same as GO.

## 4. Console (PS4) flow — the tile variant, now measured

Entirely new gamepad UI (wave 1). Backdrop = dark red/black car photography, much redder than PC; header band y=0–140 (0–13%) and footer band y≈907–1004 (84–93%), both `rgba(8,10,14,.75)`; logo top-left x≈58–250, y≈54–184 overlapping header bottom edge; screen title 20px sentence case right of logo; footer prompts left x≈96: "✕ SELECT   ○ BACK" (+ "L1 PREVIOUS PAGE  R1 NEXT PAGE" where paged), 15px uppercase, button glyph in circle Ø≈22px. Version string bottom-left ≈11px grey (Options shot).

- **Opening title** (`-ps4-opening-title.jpg`): logo centred x≈630–1290, y≈270–700 over black with horizontal blue lens-flare line y≈360; tagline under wordmark. **Start** (`-ps4-start.jpg`): black, red car rear 3/4 right half, logo top-left, "press ✕ to start" centred x≈760–1160, y≈850, 18px lowercase with circled ✕.
- **Main menu** (`-ps4-main-menu.jpg`): tile field x=182–1738 (9.5–90.5%). Row 1 y=194–416 (18.0–38.5%): **SPECIAL EVENTS | CAREER**. Row 2 y=432–653 (40.0–60.5%): **DRIVE | CHAMPIONSHIPS**. Each large tile ≈758×222px, column gap ≈38px, row gap ≈16px. Row 3 y=670–821 (62.0–76.0%): **NEWS | REPLAY | OPTIONS**, each ≈493×151px, gaps ≈38px. (Note: wave-1/GTPlanet said Drive+Career+Special Events large; capture shows Championships is the 4th large tile and Replay is singular.) Labels centred, white, uppercase condensed bold ≈44px (large, SPECIAL EVENTS wraps 2 lines) / ≈26px (small), ghost duplicate offset +38px clipped at tile bottom, white line icon right side of tile (flag/chequered/wheel/news/replay/gear) ≈110px, low opacity. **Selected tile = solid red fill `#C91F22`** (DRIVE in capture), unselected = `rgba(10,14,22,.82)`; no outline, no scale — fill swap only. D-pad moves focus; ✕ select, ○ back.
- **Options** (`-ps4-options.jpg`): tabs centred y≈184–238: **GENERAL | CONTROLS | AUDIO | VIDEO** uppercase ≈20px, selected = red pill ≈150×40px. Controls page: left list x≈96–422 (Controller/Wheel toggle, Preset 1–6; selected row white bg black text, others dark), centre gamepad diagram ≈520×300px with leader-line labels 13px both sides, "Preset 1" heading, Steering Left Stick/Right Stick toggle top-centre, ADVANCED/CREATE buttons.
- **Quick race / Car & Track selection** (`-ps4-quick-race.jpg`): car card x=77–720 (4.0–37.5%), track card x=778–1517 (40.5–79.0%), both y=216–691; image top, slate name bar h≈70px at bottom with centred 18px name ("Ferrari FXX K", "Barcelona - GP"), brand badge bottom-left of car card; **CONTINUE** red button x=1555–1834 (81.0–95.5%), y=572–691, uppercase 22px + double-chevron; ghost "Change car" text under car card.
- **Track selection** (`-ps4-track-select.jpg`): page dots centred y≈292 (L1 ○○○… R1); 4 cards x=77–1843, each ≈413px wide, gap ≈38px, y=389–864; photo y=389–583, name bar y=583–659 (selected red, others slate), meta block below (Country/Length/Pit boxes/Racing direction, label left value right, 15px, hairline separators).

## 5. States, transitions, input

- Hover (PC): tiles/cards brighten; rail/mode icons go white→red-filled or red cell; dropdowns are already red, hover brightens to `#E30613`. Selected: red fill (mode circle, track card, All-brand cell, console tile, console tab pill) or white row (console preset list). Disabled/greyed: Results column, locked career series (dim + no hover).
- Transitions: not measurable from stills. Observed behaviour class = fast fade/slide of content column while rail/backdrop stay fixed; active rail cell slides right; start-screen → home crossfade. Spec for clone: 180ms ease-out opacity+8px translateX on content swap, 120ms cell pop, no backdrop motion. Mark as spec, not measurement.
- Input: PC mouse-only for menus (controllers do not navigate PC menus — https://gamicality.com/game/assetto-corsa/); F11 fullscreen toggle; Esc/back via on-screen Back in wizard. Console: D-pad + ✕/○, L1/R1 paging. WEB-AC should add keyboard/gamepad focus (console red-fill state) without changing PC visuals.

## 6. Exact menu tree

```
Intro (skip) → Title/Language → Start 2×2
├─ Main Menu (Home: profile + news + Favorites + Channel; rail →)
│  ├─ Drive ─ mode strip: Practice|Hotlap|Time Attack|Drift|Drag|Quick Race|
│  │          Race Weekend|Championship|Online(Server List)|Special Events
│  │          └─ setup card (car brand→models→spec/colour/showroom; track layout; session/opponents/realism) → GO (red circle) → sim
│  ├─ Career ─ series cards (N1-4,I1-3,T…) → events → RESUME
│  ├─ Replays
│  └─ Options ─ Video(Display|Effects|View|Reflections) | Audio | Controls(wizard) | General(update log, UI modules, scaling…)
├─ Career (direct) ├─ Special Events (direct) └─ Custom Championships (direct)
Console: Start → SPECIAL EVENTS|CAREER / DRIVE|CHAMPIONSHIPS / NEWS|REPLAY|OPTIONS
         Drive → Car & Track selection → CONTINUE; Options → GENERAL|CONTROLS|AUDIO|VIDEO
```

## Replicate in WEB-AC:

```css
:root{--bg-top:#172224;--bg-bot:#17181C;--red:#B0050B;--red-bright:#E30613;
--panel:rgba(18,22,24,.78);--row:#2A2F31;--text:#F2F2F2;--muted:#9AA3A6;
--console-red:#C91F22;--console-tile:rgba(10,14,22,.82);--slate:#2A3440}
body{background:linear-gradient(var(--bg-top),var(--bg-bot))} /* + own blurred dark photo, horizon band 24–64%, vignette */
/* PC stage: fixed, centred, top-anchored; scale whole stage <900px vw, never reflow */
.stage{position:absolute;left:50%;top:36px;width:816px;height:664px;transform:translateX(-50%)}
.rail{position:absolute;left:0;top:91px;width:74px;background:var(--red)} /* x582@1920 */
.rail button{width:74px;height:75px;background:none;border:0;color:#fff} /* 5 cells, 34px line icons */
.rail button.active{transform:translateX(74px);background:var(--red);transition:transform .12s}
.section-title{position:absolute;right:calc(100% + 12px);font:300 30px/1.1 system-ui;color:var(--text);text-align:right}
.section-title small{display:block;font-size:11px;color:var(--muted)}
.logo{position:absolute;left:0;top:44px;width:74px;height:47px} /* original badge, not AC logo */
/* Home columns inside stage: centre 90–244px, right 397–816px */
.home-news{position:absolute;left:90px;top:94px;width:154px} /* avatar Ø64, tabs, news rows 44px, red scrollbar */
.home-side{position:absolute;left:397px;top:104px;width:419px} /* Favorites, Channel thumb 419×159 + 8px red right bar */
h2{font:400 17px system-ui;color:var(--text)} body{font:400 14px system-ui;color:var(--text)}
.muted{color:var(--muted);font-size:12px} .micro{font-size:11px;text-transform:uppercase;letter-spacing:.12em}
/* Start screen */
.start{position:absolute;left:50%;top:356px;transform:translateX(-50%);display:grid;
 grid-template-columns:316px 316px;gap:6px}
.start a{height:164px;position:relative;color:#fff;font-size:13px}
.start a:hover{filter:brightness(1.15)} .start .badge{position:absolute;inset:0;margin:auto;width:180px;height:110px}
/* Drive */
.mode-strip{display:flex;gap:50px;margin-left:178px} .mode-strip button{width:40px;height:40px;border-radius:50%}
.mode-strip button.active{background:var(--red);color:#fff}
.go{position:absolute;right:84px;top:104px;width:74px;height:74px;border-radius:50%;
 background:var(--red);border:2px solid #fff} /* chequered fade band behind, y140–190@1080 */
.setup{position:absolute;left:90px;top:219px;width:558px;background:var(--panel)}
.cards{display:grid;grid-template-columns:275px 275px;gap:8px} /* special events / tracks */
.card{height:150px;position:relative} .card.selected{background:var(--red)}
.card .meta{position:absolute;left:0;right:0;bottom:0;height:22px;background:rgba(0,0,0,.55);font-size:12px}
.models{display:grid;grid-template-columns:repeat(3,182px);gap:8px} .models .card{height:110px}
.brands{display:grid;grid-template-columns:repeat(7,64px);gap:8px} .brands .all{background:var(--red);color:#fff}
/* Options */
.tabs button{font-size:17px;color:var(--muted);background:none;border:0} .tabs button.active{color:#fff}
select{background:var(--red);color:#fff;height:26px;border:0;font-size:13px}
input[type=range]{accent-color:var(--red)} input[type=checkbox]{accent-color:var(--red)}
*{border-radius:0;box-shadow:none} /* circles only: avatar, mode icons, GO, badges */
.scroll{scrollbar-color:var(--red) transparent;scrollbar-width:thin}
/* Console/TV variant */
.console .tiles{position:absolute;left:9.5%;right:9.5%;top:18%;display:grid;gap:16px 38px;
 grid-template-columns:1fr 1fr}
.console .tile{height:222px;background:var(--console-tile);color:#fff;position:relative;
 font:700 44px/1.05 "Arial Narrow",system-ui;text-transform:uppercase}
.console .tile::after{content:attr(data-label);position:absolute;left:0;right:0;top:38px;
 color:rgba(201,31,34,.55);overflow:hidden} /* ghost duplicate, clipped */
.console .tile:focus,.console .tile.selected{background:var(--console-red)}
.console .small{grid-template-columns:1fr 1fr 1fr} .console .small .tile{height:151px;font-size:26px}
.console header,.console footer{position:absolute;left:0;right:0;background:rgba(8,10,14,.75)}
.console header{top:0;height:13%} .console footer{bottom:7%;height:9%}
```
Behaviour: intro click-skip → language pills → start 2×2 → home; rail swaps content column only (180ms fade+8px slide, backdrop/rail fixed); active rail cell pops +74px with title left of rail; Drive mode strip selects session, setup card updates, GO fades stage out and starts sim; Esc = back one level, F11/fullscreen button toggles; keyboard/gamepad focus uses console red-fill. Original badge/art/icons only — no AC logo, fonts, photos or news text.
