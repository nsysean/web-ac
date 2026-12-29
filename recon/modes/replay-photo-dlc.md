# AC Replay + Photo Mode + Full Content/DLC (R6-30)

Scope: original *Assetto Corsa* (Kunos, PC Steam 19 Dec 2014, final v1.16.x), not ACC/EVO/Rally. Those later games have a real aperture/shutter photo UI; vanilla AC does not — its "photo mode" is replay + free/pivot camera + screenshot, greatly extended by CSP (Custom Shaders Patch) + Content Manager (CM). Reference only.

## 1. Replay system

- **Auto-record:** every session is recorded to a replay file (circular buffer; oldest overwritten after a set count/size — replay quality + max-size in settings). Saved/permanent replays live under `Documents/Assetto Corsa/replay` (CM: Drive → Replay lists track/car/date/duration, Save = keep permanently, lifts vanilla limits). Enter via results-screen Replay button, saved-replay list, or in-session `Ctrl+R` (toggle replay/exit replay; you can drop into replay mid-session offline and return to driving). [1][2]
- **Timeline UI:** bottom control bar — play/pause, scrub timeline (green markers = lap starts), rewind/fast-forward, slow-motion, previous/next lap, previous/next/player car focus, camera buttons, photo-mode button (right side of bar), exit. Leaderboard bar at bottom cycles with `F9` (off/rivals/full-ish modes); `Tab` = standings table. [2][3]
- **Transport keys (vanilla, undocumented but canonical):** `Ctrl+Space` pause/play · `Ctrl+S` slow-motion toggle · `Ctrl+D` rewind (repeat cycles 2×→5×) · `Ctrl+F` fast-forward (2×→5×) · `Ctrl+N` next lap (jump to lap start −2s lead) · `Ctrl+P` previous lap · `Ctrl+Numpad1/3` previous/next car (toward end/front of field) · `Ctrl+Numpad2` player car · `Ctrl+R` exit. Note: simplified guides claiming Space/arrows/+/− are describing CM/modernised bindings, not vanilla. [2][4]
- **Cameras (work in replay + photo):** `F1` cycle driving views (cockpit → chase/swingman → bonnet/TV-cockpit → bumper) · `F2` random/director camera (auto-cutting broadcast) · `F3` cycle track/TV cameras (fixed trackside, auto-pan/zoom, cuts as car passes) · `F5` pivot camera (linked to car) · `F6` cycle onboard cameras (internal+external fixed mounts) · `F7` free camera (unlinked; requires `[CAMERA] ALLOW_FREE_CAMERA=1` in `system/cfg/assetto_corsa.ini`) · `F8` screenshot → `Documents/Assetto Corsa/screens` (PNG if `[SCREENSHOT] FORMAT=PNG`) · `F11` virtual mirror. [2][3][5]
- **Other:** `Ctrl+H` hide/show HUD apps (essential pre-shot) · `Ctrl+L` driver names · `PageUp/PageDown` exposure ± (HDR brightness) · `Ctrl+Numpad+/−` cockpit FOV ± (driver view only) · `Home` console. [2][4]

## 2. Photo mode

### Vanilla
- Entry: replay toolbar photo button (pause first), or showroom. No dedicated menu, **no f-stop/aperture, no shutter-speed slider** in vanilla.
- `F5` pivot: mouse-wheel zoom in/out (= FOV change), left-drag pivot/aim, right-click/drag rotate around car; arrow keys pivot/zoom. Best for car portraits — camera stays centred on car while replay plays/paused. [2][5]
- `F7` free: toggle free-move/centred; arrows move, `PageUp/PageDown` up/down, hold LMB look, `Ctrl+LMB` set focus point (DOF focus). Unlinked — landscape/detail shots, camera does not follow car. [3][5]
- Exposure via `PageUp/PageDown`; hide HUD `Ctrl+H`; capture `F8` (or Steam `F12`). Motion blur in a still = let replay play and shoot mid-motion (graphics motion-blur setting), not a shutter control.

### CSP Photo Mode app (what all modern AC photography actually uses)
- Right-side app drawer → Photo Mode app: **FOV, depth of field (focus distance/strength), aspect ratio/crop, shutter speed (motion-blur amount), time of day + sun angle, lights on/off, hide driver, post-process filter select**, plus a dedicated **Motion Shot** button. FRAMED explicitly: "do not use Assetto's built-in camera mode, use CSP Photo Mode app; screenshots must be taken in Replay mode." [5]
- Free-cam controls under CSP: `F5` linked — `WASD` move, `F/G` roll/tilt L/R, `B/V` tilt U/D, `Z/C` up/down, `Shift/Tab` speed; `F7` unlinked — arrows move, `PageUp/PageDown` up/down, `Ctrl/Shift` speed; both `Ctrl+LMB`/`End` focus-on-cursor, `F8` shot. [5]
- **Nice Screenshots (CSP extension):** accumulation rendering at capture — AA iterations (~80 static), DOF iterations (~1000 for DOF, AA=1), motion-blur iterations (~400, others=1), all three combined; hotsampling (render above display res). This is the de-facto "aperture": DOF strength + focus distance, not a physical f-number. [5]
- Contrast (do not confuse): ACC Cinema HUD (`F7` + middle-click) has FOV/focal length, focal distance, DOF far-size/transition and a long-dead F-stop; AC Rally/EVO have true aperture (f/2–f/16), shutter (1/30–1/1000), focus mask, grid. Borrowable for WEB-AC, but not AC1. [6][7]

## 3. Full content / DLC

Counts vary by variant-counting: **178 cars / 19 circuits / ~40 layouts** (Ultimate Edition marketing) vs 176 car-versions counted from Steam pages (85 base + 91 DLC); base = 15 venues, +4 DLC tracks. All 11 paid PC DLC below; console "Prestige Pack" is a repackaging (preorder cars that are base/DLC on PC), not a 12th PC pack. Prices: Steam US current list (Dec 2026 check) + launch price where verified in this pass. [8][9][10]

| Pack | Release | Track | Cars (complete) | Launch → list |
|---|---|---|---|---|
| Dream Pack 1 | 11 Mar 2015 | Nürburgring-Nordschleife (Nordschleife/Tourist/Endurance + Bridge-to-Gantry mode) | Alfa 4C, Alfa GTA, Alfa 155 Ti V6 '93, BMW M235i Racing, Corvette C7.R GTE, McLaren P1, McLaren F1 GTR, Mercedes 190E 2.5-16 Evo II, Mercedes C9, Nissan GT-R NISMO GT3 '14 (10) | ~$14.99* → $6.99 |
| Dream Pack 2 | 8 Oct 2015 | Barcelona-Catalunya (GP, MotoGP) | Audi R8 LMS Ultra '14, BMW M4 Coupé, M4 Akrapovic, Ford GT40 Mk I, Lamborghini Countach 5000 QV (+S1), Huracán GT3, RUF RT12 R (RWD+AWD), Glickenhaus SCG003 (7 cars/9 versions) | $7.99 → $6.99 |
| Dream Pack 3 | 15 Dec 2015 | Brands Hatch (GP, Indy) | Abarth 500 Assetto Corse, Ford Escort RS1600, Lotus 25, Lotus 72D, Lamborghini Gallardo Superleggera (+S1), Huracán Super Trofeo, McLaren 650S GT3, Mercedes-AMG GT3 (8/9) | $7.99 → $6.99 |
| Japanese Pack | 18 May 2016 | — | Mazda MX-5 '15, MX-5 Cup, RX-7 Spirit R (+tuned), Toyota Supra Mk IV (+Time Attack, +Drift), AE86 Trueno (+tuned, +Drift), Nissan 370Z NISMO, Skyline GT-R R34 V-Spec (7/12) | n/v → $2.99 |
| Red Pack | 14 Jul 2016 | Red Bull Ring (GP, Short/National) | Ferrari SF15-T, F138, 488 GT3, Maserati 250F 6C, 250F T2 12C, GranTurismo MC GT4, Lamborghini Aventador SV (7) | n/v → $6.99 |
| Tripl3 Pack | 26 Aug 2016 | — (console-launch pack) | Ferrari FXX K, Ferrari 488 GTB, Praga R1 (3) | n/v → $1.99 |
| Porsche Pack I | 25 Oct 2016 | — | 911 Carrera S, 918 Spyder, 911 Carrera RSR 3.0, 718 Cayman S, 917/30 Spyder, 935/78 Moby Dick, Cayman GT4 Clubsport (7) | $6.99 → $4.99 |
| Porsche Pack II | 22 Nov 2016 | — | 911 GT3 RS, 718 Spyder RS, Cayman GT4, 718 Boxster S (manual+PDK), 919 Hybrid '15, 911 GT1, 962C long-tail, 962C short-tail (9 configs) | n/v → $4.99 |
| Porsche Pack III | 20 Dec 2016 | — | 911 RSR '17, 911 GT3 Cup '17, 911 GT3 R '16, 919 Hybrid '16, 908 LH, 917 K, 911 R, 911 Turbo S (8; store text says "seven") | n/v → $4.99 |
| Ready To Race | 18 May 2017 | — | Audi R8 LMS '16, R18 e-tron quattro, TT Cup '16, TT RS VLN, Lotus 3-Eleven, Maserati MC12 GT1, McLaren 570S, P1 GTR, Toyota Celica ST185, TS040 Hybrid (10) | n/v → $4.99 |
| Ferrari 70th Anniversary | 19 Sep 2017 | — | 250 GTO '62, 330 P4, 312/67, GTO '84, F2004, 812 Superfast, SF70H (community-voted) (7) | n/v → $6.99 |

\*DP1 launch figure from retail listings only, not confirmed from a primary source in this pass; n/v = launch price not verified. Porsche Season Pass = Packs I–III bundle. Ultimate Edition (2018) = base + all 11. [8][9][11][12][13]

**Base tracks (15):** Magione, Imola, Mugello, Monza (+1966 historic/banked), Vallelunga (3), Spa, Zandvoort, Silverstone (GP/International/National/+1967), Nürburgring GP/Sprint (4), Laguna Seca, Trento-Bondone hillclimb, Black Cat County (3, fictional), Highlands (4, fictional), Drift, Drag Strip (5). Laser-scanned real circuits except fictional/drift/drag. [14][15]
**Free updates (in base now):** Zandvoort, Black Cat County, Highlands, Laguna Seca; Bonus Pack 3 (v1.16, 20 Dec 2017): Laguna Seca + Alfa 33 Stradale, Giulia Quadrifoglio, Lamborghini Huracán Performante, Sesto Elemento, Maserati Alfieri, Quattroporte GTS, Pagani Huayra BC; plus scattered free cars (Mazda MX-5 NA, 787B, Audi Sport quattro S1 E2, Ford Mustang, Porsche Cayenne/Macan/Panamera, Maserati Levante, etc.). Base car roster spans Abarth/Alfa/Audi/BMW/Chevrolet/Ferrari/KTM/Lamborghini/Lotus/Maserati/Mazda/McLaren/Mercedes/Nissan/Pagani/RUF/Shelby/Tatuus/Toyota — production, GT, supercar, open-wheel, classic. [15][16]

## Images (reference only, Steam store screenshots)
See `../images/modes/replay-*.jpg` + `sources-replay-photo-dlc.json`.

## Replicate in WEB-AC:
- Replay = deterministic state recording (inputs or transforms @ fixed Hz) with bottom timeline: scrub bar, green lap markers, play/pause, 0.1–5× speed (slow-mo + FF/rewind cycling), prev/next lap, prev/next/player car focus, auto-save last session + save/rename/delete list (localStorage/IndexedDB), exit-to-live.
- Cameras exactly: F1 cycle driving (cockpit/chase/bonnet/bumper), F2 director/random auto-cut, F3 trackside TV (placed cams, pan/zoom, cut on pass), F5 pivot-orbit linked to car (wheel=FOV zoom, drag orbit), F6 onboard mounts cycle, F7 free-fly unlinked (WASD/arrows+mouse, speed modifier, roll F/G).
- Photo mode as replay sub-state (pause → photo): panel with FOV slider (15–90°), DOF focus distance + strength (label aperture f/1.4–f/16 mapping to DOF for familiarity), shutter/motion-blur amount, exposure, time-of-day/sun angle, hide HUD/driver, aspect crop + rule-of-thirds grid, capture PNG at 1×/2× hotsample (canvas toBlob download). Ctrl+H hide UI, F8 capture — keep AC muscle memory.
- Content model mirroring DLC structure: base pack + named packs (Dream/Japanese/Red/Tripl3/Porsche×3/Ready-to-Race/Ferrari-70th) as unlockable/owned flags gating cars+tracks in menus, pack cards with car/track lists; only 4 packs add tracks — replicate that asymmetry. Do not ship Kunos assets/names as owned content without licence review; use pack structure, original cars/tracks.

## Sources
[1] https://www.content-manager.org/assetto-corsa-replay (CM replay/photo guide; camera table simplified — cross-checked vs [2])
[2] https://steamcommunity.com/sharedfiles/filedetails/?id=457373702 (vanilla keyboard/replay/photo keys)
[3] https://acrallycentral.com/game-setup/ (replay photo button, F7 ini, Photo app)
[4] https://carcody.com/mastering-the-camera-how-to-change-camera-view-in-assetto-corsa/
[5] https://framedsc.com/GameGuides/assettocorsa.htm (CSP Photo Mode app, F5/F7 controls, Nice Screenshots)
[6] https://traxion.gg/how-to-take-lifelike-photos-in-assetto-corsa-competizione/ (ACC contrast)
[7] https://www.overtake.gg/news/assetto-corsa-rally-photo-mode-guide-how-to-take-better-screenshots.4863/ (Rally aperture contrast)
[8] https://store.steampowered.com/dlc/244210/__Assetto_Corsa/ (11 DLC, dates, current list prices, contents)
[9] https://www.mneurix.quest/news/assetto-corsa-11-dlc-packs-15-dollar-bundle/ (pack audit, $59.89 total list)
[10] https://solox.gg/assetto-corsa-cars-list/ (176 count, per-pack cars)
[11] https://www.gtplanet.net/first-porsche-pack-brings-7-new-rides-to-assetto-corsa-available-now-on-pc/ (Porsche I $6.99 launch)
[12] https://thenewswheel.com/assetto-corsa-review-your-italian-racing-simulator/ (DP2/DP3 $7.99)
[13] https://www.fanatical.com/en/game/assetto-corsa-ultimate-edition?page=2 (Porsche II/III, RTR, Ferrari lists)
[14] https://traxion.gg/complete-assetto-corsa-track-list/
[15] https://www.onlineracedriver.com/2018/12/21/the-official-assetto-corsa-track-list/
[16] https://store.steampowered.com/news/app/244210/view/2905340928361520109 (Bonus Pack 3 free)
