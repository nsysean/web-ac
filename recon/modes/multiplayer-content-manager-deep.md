# AC Content Manager + Multiplayer Server Browser + CSP — Deep Recon (Wave2 R6)

Reference only, under `recon/` only. Builds on `multiplayer-ai.md` (read first). CM = Content Manager by x4fab/Ilja Jusupov, alternative Windows launcher for Assetto Corsa (2014) only — not ACC/EVO. Lite free (all key features); Full = donation key (≥$2 itch.io) unlocking WIP sections (Server presets/Pack, tracks management/maps, showroom generator, custom championships, themes) + pre-release builds. Stable cited 0.8.2782 (Oct 2025); CSP recommended 0.2.11 (Dec 2026, needs AC 1.16.3/1.16.4). [official](https://assettocorsa.club/content-manager.html) [guide](https://en.univers-simu.com/guides/content-manager-assetto-corsa-guide-236602/) [lite/full](https://space-node.net/blog/assetto-corsa-content-manager-guide-2026)

> Image caveat (important): screenshots below are the open Linux clone `cm-rs` (Hy4ri/content-manager-linux), a faithful CM-style reimplementation — NOT original CM. Use for layout/proportions/columns; original CM tab names/features are from text sources. Original-CM screenshot fetch failed: `browser.open` 429 ×3 (recorded, not retried per instruction).

## 1. CM top-level tabs (original)

Top bar, right-aligned uppercase text tabs on near-black: **DRIVE | LAP TIMES | RESULTS | MEDIA | CONTENT | SETTINGS | ABOUT** (+ SWITCH in some builds = switch AC installation/profile). Keyboard: Ctrl+Tab/Ctrl+Shift+Tab next/prev, Ctrl+1..n select, Ctrl+T new tab, F6 focus search, Ctrl+W close, Ctrl+Shift+Tab restore. UI = modified FirstFloor.ModernUI/WPF, URI routing (`/Pages/Drive/QuickDrive.xaml`), manual UI scale 80–150%, themes. [tabs](https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-108) [UI arch](https://deepwiki.com/gro-ove/actools/4-ui-system) [shortcuts](https://trello.com/c/89K9eChz/67-filters)

| Tab | Sub-sections / contents | Key features |
|---|---|---|
| **Drive** | Single → Quick / Career / Championship (custom, Full); Online; LAN; Live (RSR Live Timing, SRS, World Sim Series, Track Titan integrations) | Quick Drive (§2), server browser (§3), career series pages, presets sharing |
| **Lap Times** | Best times per car/track, from multiple sources (local, RSR, SRS) | Sort/filter, driven distance, stats |
| **Results** | Race results history | Session standings archive |
| **Media** | Replays, screenshots | Replay play/share, autosave system |
| **Content** | Cars, Tracks (WIP/Full), Miscellaneous (skins, showrooms, fonts, weathers, apps), Mods, Tools, Mod Shop/browser | §4 |
| **Settings** | Three columns: **Content Manager** / **Assetto Corsa** / **Custom Shaders Patch** | §5, §6 |
| **About** | Version, key activation also in Settings→CM→General | Update check |

Clone equivalent (images): Drive, Online, Garage, Tracks, Career, Events, Mods, Settings — same information architecture, flattened. ![quick drive](../images/modes/cm-deep-01-quick-drive.jpg) ![online](../images/modes/cm-deep-02-online-browser.jpg)

## 2. Quick Drive (Drive → Single → Quick)

Layout (measured on 1280×722 clone shot, % of screen): top nav bar ≈7%H; left car card ≈62%W×70%H (CAR label, car name ~2.2%H font, brand muted, large preview ≈55%W×42%H centred, skin prev/next arrows at card bottom corners, "Skin: X · 1/4" centred); track strip bottom-left ≈62%W×18%H (thumbnail ≈14%W, name, city/country, length m + pit boxes, outline map right, Change button); right rail ≈35%W: SESSION card (Mode segmented, Duration stepper, Penalties On/Off), CONDITIONS card (Weather dropdown, Time-of-day slider 08–18 with Midday 13:00 readout, Air temp stepper + road temp sublabel); footer ≈6%H with key hints left, "Loaded N cars and M track layouts" + **Go!** button bottom-right ≈7%W×6%H accent. Original CM: same two-column idea — car/track pickers left/top, mode+conditions+opponents right, big Go! — plus preset save/load/share, car-specific controls checkbox, showroom button (Ctrl+H / Ctrl+Shift+H / Alt+H custom showroom).

### Modes
| Mode | Notes |
|---|---|
| Practice | Unlimited/free, all tracks; disable fuel/tyre wear for drift practice |
| Hotlap | Single timed lap, no traffic, tyre blankets option |
| Time Attack | Checkpoint/extended-time scoring |
| Race (Quick Race) | AI grid, laps, quali optional |
| Weekend | Practice+Qualifying+Race chain, durations |
| Track Day | Open session, AI traffic circulating, pit in/out |
| Drift | Points mode; CSP adds Drift Challenge (0.2.5) |
| Drag | Drag strip, reaction/ET |
| (CSP) Rally Stage | A-to-B, added CSP 0.2.4 |

[modes](https://en.univers-simu.com/guides/content-manager-assetto-corsa-guide-236602/) [simtraxx](https://barborka.pl/wp-content/uploads/2020/12/SIM_TRAXX_AC_CM_SOL_quick_guide_release1.pdf)

### Session/conditions/opponents controls (exhaustive)
- **Car**: search/filter picker (name/class/tag/brand/country, `kunos+` filter syntax), skin selector, setup load, ballast/restrictor, car-specific controls preset.
- **Track**: layout picker, search, length/pit-boxes/geotag shown.
- **Conditions**: weather (grouped by type, random option; CSP WeatherFX controllers e.g. Pure/Sol static/dynamic), time of day + date (sun position), time multiplier, air temp, road temp (custom option), wind speed/direction/range (double slider), track grip %/surface preset (green→optimum, laps to rubber-in), **Real conditions** toggle = live time/weather/wind at track's real geolocation (needs geotag).
- **Opponents**: count (≤ pit boxes−1), AI strength + aggression double sliders (range, e.g. 94±5; float values), variation, detailed grid editor (per-driver car/skin/name/nationality/ballast/restrictor/order, random grid), AI flood/traffic in trackday (CSP).
- **Rules/assists**: penalties on/off, flags, tyre wear, fuel consumption, damage %, mechanical failures, tyre blankets, assists preset (Gamer/Racer/Pro/Custom: ABS/TC/stability/auto-clutch/auto-blip/ideal line — Ctrl+I in session), pit-stop customisation.
- **Presets**: save/share Quick Drive, controls, video, setups, replays; clone setups/skins/PP filters/championships. [changelog](https://acstuff.club/f/d/10-content-manager-detailed-changelog/116) [real conditions](https://assettocorsa.club/content-manager.html)

![car picker](../images/modes/cm-deep-05-car-picker.jpg) ![track picker](../images/modes/cm-deep-09-track-picker.jpg) ![career](../images/modes/cm-deep-10-career.jpg)

## 3. Online server browser (Drive → Online)

Sources aggregated: official Kunos lobby API + third-party/extended list + LAN discovery + user-defined; sub-tabs: **Servers / Favourites / Recent / LAN** (+ Hidden). Header line in clone: "9,000 servers · 288 with drivers · 925 shown · updated 7 min ago · refreshing…" — scale is the point: thousands listed, most empty. Search box top-right ("Search servers, tracks, cars…"). Refresh Ctrl+Enter, `/` search, X favourite, Enter open. [deepwiki](https://deepwiki.com/gro-ove/actools/6-online-multiplayer) [online guide](https://www.content-manager.org/online-racing)

### Columns (sortable, click header, click again reverses)
| Column | Width %W (clone) | Content |
|---|---|---|
| ☆ favourite | ~3% | Star toggle |
| **Ping** | ~6% | ms, green <~70, amber/red high; TCP-connect ping, parallel, optional single-socket |
| **Server** | ~38% | Name (bold, truncated) + subline: session · time left/ending · country; badges: Booking, password lock, missing-content icon |
| **Track** | ~17% | Track/layout name + length m subline |
| **Cars** | ~20% | First car + "+N" more; "1 of 4 installed" if missing |
| **Drivers** | ~8% | `21/24` connected/capacity, default sort desc (red ↓ header) |

Row height ≈9%H (two text lines); selected row = dark-red fill `#611829`-ish with accent outline. Original CM rows additionally surface session type, free slots, password/missing indicators; detail pane on select (right side in original).

### Quick filters (checkboxes, "SHOW ONLY")
Installed content (hide missing) · With drivers (hide empty) · Free slots (hide full) · No password. Original also: friends-only, hide hidden, sessions about to start. [filters](https://deepwiki.com/gro-ove/actools/6-online-multiplayer)

### Advanced filter syntax (search box = query language)
Logical `& | ! ()`, wildcards `* ?`, negation. Server criteria: `name*`, `country:united*`, `ip:217.*0`, `car:ks_*`, `available:abarth` (`a:`), `track:ks_*` / `track(length>10000)`, `driver:stanley`, `driverteam:?`, `capacity>20` (`c>20`), `drivers<5` (`d<5`), `free>5`, `full+`/`full-`, `missing+`/`missing-`, `ping<50`, `password+`/`p-`, `errors+`/`errors-`, `active:qualification`, `left<1` (min left), `ended+`/`ended-`, has-session. Same language filters cars/tracks/skins (`errors+`, `changed+`, `description:`/`d:`, class/tag/brand/country/year/power…). [syntax](https://trello.com/c/89K9eChz/67-filters)

### Server detail + join flow
Select → detail: header (name, location/ping, bookmark/favourite/hide), status bar (session, time remaining, Join state), track preview + car list with free slots per car (pick available car; Details table: power/torque/weight/P:W/top speed/0–100 in clone), conditions (weather/time/temp/track state), session list (types/durations, booking vs pickup), players list (name, position, best lap; player tagging), description (BB-code), requirements (CSP version, password field, missing content list). **Missing content**: Errors block lists missing cars/track; "Install missing content" one-click download where server provides CM Wrapper/CUP links, else Join disabled with reason. Flow: Online → filter → select → password if any → pick car → **Join** (loads straight in). Direct connect IP:port / Add server host:port (HTTP port), `acmanager://` join links. Post-exit log explains join failure (wrong password/no slot/unreachable/server reason — clone; original shows errors similarly). Booking servers: reserve during window (see multiplayer-ai.md). [join](https://www.assettocorsamods.org/assetto-corsa-servers/) [missing](https://zemods.org/1222-kak-vkljuchit-extra-v-assetto-corsa.html)

## 4. Content tab + mod management
- **Cars**: grid/list, search+filters, rating (stars), tags, driven stats, best times; per-car: skins, specs + power/torque graph, setups, previews update (Custom Showroom or AC showroom), ambient-shadow update, livery plates generation (custom rules), **livery editor** (live PSD→DDS reload, UV export), repair tool for obsolete/broken car mods.
- **Tracks** (Full/WIP): layouts, outlines/maps generator, geotag.
- **Miscellaneous**: skins, showrooms (+generator Full), fonts, weathers (+weather editor), PP filters, apps.
- **Mods**: drag-drop archive (.zip/.7z/.rar) anywhere on window → install dialog (7-Zip plugin toggle in Settings→CM→Plugins); built-in web browser/Mod Shop to find+install; installed-mods manager, enable/disable, compress-files tool.
- Sharing: setups, Quick Drive presets, controls presets, replays. [content](https://en.univers-simu.com/guides/content-manager-assetto-corsa-guide-236602/) [official](https://assettocorsa.club/content-manager.html)

![cars](../images/modes/cm-deep-03-cars-content.jpg) ![tracks](../images/modes/cm-deep-04-tracks.jpg) ![mods](../images/modes/cm-deep-08-installed-mods.jpg)

## 5. Settings (three trees)
| Tree | Pages |
|---|---|
| **Content Manager** | General (AC root folder, Steam ID/link, Full key, updates), Drive (driver name, launch behaviour, auto-fix controller order, AC events), Online, Content, Appearance (theme, accent, UI scale 80–150%, background), Plugins (7-Zip, CefSharp), Tools |
| **Assetto Corsa** | Video (resolution/refresh/fullscreen, AA, shadows, reflections frequency, PP filter, FOV vertical, mirrors, triple/VR), Audio, Controls (wheel/pad/keyboard axes+buttons, FFB gain/filter/min-force/kerb-road-slip-ABS effects/soft-lock/LUT graph, presets, car-specific, CSP Patch tab: Extra A–F etc.), Gameplay/Assists, Apps (Python apps enable), Miscellaneous (pit stops), System |
| **Custom Shaders Patch** | About & Updates (version picker, install/update/rollback, recommended build), General Patch Settings (module toggles, green dot = enabled), then one page per module (§6), presets export/import |

![game settings](../images/modes/cm-deep-06-game-settings.jpg) ![csp settings](../images/modes/cm-deep-07-csp-settings.jpg) [settings pages](https://deepwiki.com/gro-ove/actools/4.3-settings-pages)

## 6. CSP (Custom Shaders Patch) features — exhaustive module list
Separate DLL extension by same author; CM auto-installs/updates/configures. Modules individually toggleable; hundreds of options. RainFX realistic rain historically preview/paid builds only — check build. [csp guide](https://www.content-manager.org/csp-settings) [docs](https://docs.acstuff.club/) [module list source](https://www.overtake.gg/downloads/export-video-csp-settings-to-text-file.76146/)

| Module | What it does |
|---|---|
| General | New KN5 loader/renderer (RAM/VRAM, required by modern mods), audio decompress/reposition ambience, optimizations/fixes, Lua scripting API (apps, WeatherFX, NeckFX, physics API), Python extensions |
| Lighting FX | Dynamic emissive lights: head/brake/reverse/turn signals, track lights, underglow, light falloff/colour, cars-with-lights cap |
| Weather FX | Scriptable dynamic weather/sky (Sol/Pure controllers), day/night cycle, sun/moon/stars, cloud shadows, LCS linear colour space (0.2.3+), snow/ash/tornado (0.2.5) |
| Rain FX | Wet surfaces/puddles, spray, windscreen drops+wipers, rain physics/grip by tyre, occlusion AO bake |
| Extra FX | Screen-space: SSAO/HBAO/ASSAO, SSLR local reflections, bounced light, TAA, motion blur, emissive light casting |
| Graphics Adjustments | Shadow resolution, ambient/contact shadows, AA (FXAA/CMAA), adaptive clip planes, scriptable PP filter, YEBIS tweaks |
| Reflections FX | Cubemap res, interior windscreen reflections, real mirrors (Smart Mirror) |
| Grass FX | Procedural 3D grass around camera, deformation, wind |
| Particles FX | New smoke/dust, sparks, marbles, grass/dirt bits, fireworks, skidmarks (Skidmarks FX), traces |
| Tyres FX | Visual flex/growth with speed, wear/damage/dirt, compound textures, blown tyres |
| Brake Disc FX | Glow from physics temp, anisotropic wear |
| Car Instruments / extensions | Working odometer, displays, Android Auto, refracting headlights, fake shadows FX, shadowed wheels, colourful shadowing |
| Windscreen FX | Dirt/rain/shadow blur on glass |
| Neck FX | Head physics: align with velocity/steering, helmet render, look-to-apex |
| Chaser/Freer Camera | Chase cam physics, free cam, photo mode, Nice Screenshots (supersampling), Walking Out |
| Gamepad FX | Rumble/DualSense trigger resistance, gyro |
| FFB Tweaks | Extra FFB effects/scripts, gyro, soft lock |
| New AI Behaviour | AI flood (traffic recycle), retirement/rejoin, alternative AI (see multiplayer-ai.md) |
| Surfaces FX | Off-road/loose-surface physics (0.2.4) |
| Physics extensions | Extended physics: tyre model, aero, drivetrain, damage, wet physics experiments |
| Track Adjustments | Trees (thousands via config), water shader, animated objects, flags wobble/soak, config replacements/model inserts |
| GUI | New pause menu, loading screen/splash, app shelf, Unbound app, WebBrowser app, chat shortcuts/emoji, driver tags |
| Smart Shadows / Smart Mirror | Shadow/mirror quality-performance systems |
| Mode Tweaks | VR tweaks, triple-screen custom, custom rendering modes, DXGI tweaks |
| Misc | G27/G29 LEDs, Music, Taskbar integration, Small Tweaks, OBS integration views, autopilot toggle |

## 7. Visual measurements (clone shots, 1280×722; original CM similar dark ModernUI)
- Palette sampled: bg `#0F1012`, panel `#17181C`–`#1C1D21`, card `#202125`, border `#2A2B2F`, text `#F2F2F3`, muted `#9A9BA3`, accent red-pink `#FF2C5F` (Go!/selected segment/slider), selected-row fill `#611829`, ping-green ≈`#7ED491`, warning amber. Original CM default: black/dark-grey + red accent, white text; themes/accent configurable.
- Type: humanist sans (Segoe UI on Windows original; clone similar), nav ~15px@1280 (1.2%W), car/server names 17–20px semibold, labels uppercase 11px letterspaced muted, body 13–14px, sublines 12px muted. No serif, no condensed display font — utilitarian.
- Geometry: radius 8–12px cards/buttons, 1px borders, segmented controls pill-selected accent, steppers − value +, sliders thin track + round thumb, checkboxes square accent-check, footer key-hint chips (kbd style). Density high but padded (~16–24px gutters, 1.5–2%W).

## 8. Failures / gaps
- `browser.open` ×3 → 429 upstream; continued on search snippets only (all citations above are search-result URLs).
- No original-CM screenshots obtained; clone screenshots used and labelled. Original proportions inferred, not pixel-measured.
- CSP module list from settings-export + docs index; per-option defaults not enumerated (hundreds).

## Replicate in WEB-AC:
Build a CM-style shell, not a game menu: top tab bar (Drive/Lap Times/Results/Media/Content/Settings/About, uppercase, dark `#0F1012`, accent `#FF2C5F`, Segoe-UI-like sans, Ctrl+1..n/Ctrl+Tab/F6 search). **Drive→Quick**: left car card (preview, skin ‹ ›, Change car) + track strip (thumb, outline, length/pit boxes), right rail Session (Practice/Hotlap/Time Attack/Race/Weekend/Track Day/Drift/Drag segmented; duration/laps stepper; penalties toggle) + Conditions (weather dropdown, time slider 08–18 + date, air/road temp, wind, grip, Real-conditions toggle) + Opponents (count ≤pitboxes−1, strength/aggression double sliders, variation, grid editor) + Assists; presets save/share; giant Go! bottom-right. **Drive→Online**: sub-tabs Servers/Favourites/Recent/LAN, header counts (total/with-drivers/shown/updated), search box implementing filter syntax (`ping<50 drivers>5 free>0 track: car: country: missing- password- full- active:race left<5`, `&|!()`), SHOW ONLY checkboxes (installed/with drivers/free slots/no password), sortable table ☆|Ping|Server(+session·left·country subline, Booking/password/missing badges)|Track(+length)|Cars(+N, installed count)|Drivers n/cap (default sort drivers desc, row ≈9%H, selected dark-red), detail pane (status, track/cars with free slots + car specs, conditions, sessions, players+best laps, description, CSP/password/missing-content with Install-missing button, Join disabled-with-reason). **Content**: Cars/Tracks/Misc/Mods/Tools with search+filter syntax, ratings/tags/stats, drag-drop install, repair, livery/weather editors, showroom. **Settings**: three trees (App / Game: Video-Audio-Controls-FFB-Apps / Graphics-patch: module toggle list with green-dot enabled + per-module pages mirroring CSP table §6, version install/update/rollback). Persist favourites/hidden/player tags/presets; missing-content and exact-version gating before Join; booking vs pickup as server modes.
