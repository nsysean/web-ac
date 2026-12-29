# WEB-AC Recon R2 — Stock AC HUD Apps, Deep Enumeration

Reference only. AC1 = Assetto Corsa (2014, PC v1.16.4). Exact-clone target = stock right-edge app bar.
Hex = sampled/typical approximations for replication, not Kunos-published. Sizes = approx default window at 1920×1080, as % of screen width×height; most apps are resizable (drag corner arrows) so treat as starting size, not fixed.

## 0. The app bar itself (the clone-critical chrome)

- Move mouse to **right screen edge** in-car → vertical icon strip slides out; click icon toggles that app window. Python apps must first be enabled (launcher Options→General→UI Modules / Content Manager Settings→Assetto Corsa→Python Apps; state in `Documents\Assetto Corsa\cfg\python.ini`). Lua/CSP apps sit in same bar but are **not stock** — exclude from clone registry except as extension point. https://crashmods.com/guides/assetto-corsa-python-lua-apps/ , https://modvault.space/content/guides/how-to-install-assetto-corsa-apps-python-apps-and-lua-apps
- Every app = free-floating window: drag by body/title anywhere (even other monitor), **pin icon top-right** locks position, **AC logo top-left closes** it, resize arrows on scalable apps. `Ctrl+H` hides/shows all apps, `Ctrl+U` cycles **4 virtual desktops** (separate layout per desktop — e.g. race desktop vs setup desktop). Positions/sizes persist per desktop. https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/ , https://steamcommunity.com/app/244210/discussions/0/618456760268249433/
- Bar order (stock, top→bottom, approx; enabled Python apps append at bottom): Essentials/Basic info first, then Tyres, Gears, Electronics, ERS, Lap times, Realtime, Rankings, Track map, Pedals, Performance delta, Pitstop, Chat, Help (`?` icon), settings-type apps (Audio, Image/PP, FFB, Onboard, Time of day), dev apps last when enabled. Exact order varies by version/enabled set — clone should use registry order below, not hard-code pixels.
- Common chrome/colours: panel `#0B0E12B3`–`#14181FCC` translucent near-black, 1px `#FFFFFF26` edge, small radius (~4px), title bar slightly lighter `#1C2129CC` with white app name 11–13px, AC logo top-left, pin top-right. Text `#FFFFFF` primary, `#9AA3AD` labels, accent red `#E10600` (AC red), green `#2ECC71` good/gain, yellow `#FFD21F` warning/active, blue `#2E7CF6` cold/info. Condensed sans, tabular numerals. Icon strip: dark `#101418E6` column ~44px wide (2.3% W), white/grey glyph icons ~28px, active app icon highlighted/brighter.
- Update model: telemetry apps redraw every frame (physics-rate data, display-rate draw); timing/gap apps effectively 5–20 Hz text updates; settings apps static until slider moved. No app animates transitions — values just change; bars move continuously.

## 1. Canonical roster — where the list comes from

**Tier A — official Steam “APPS LIST” (16):** Basic info, Chat app, Tyre app, Real time app, Help, Lap time, Pit stop presets, Friends Leaderboard, Camera On Board Customization, Time of day display, Input monitor, Time performance indicator, Gear/rpm indicator, Track map, Rankings, G-meter indicator. https://gamegraf.com/games/assetto-corsa (mirrors Steam store text)
**Tier B — stock additions by v1.16 (evidenced in guides):** Electronics, ERS management, Audio, Post-processing/Image filter selector, Force Feedback controller, Render Stats. https://videodb.org/assetto-corsa-pc-getting-started-guide-including-content-manager-sim-racing-system-the-crew-chief/759TcHZCBww
**Tier C — dev apps** (`ENABLE_DEV_APPS=1` in `system/cfg/assetto_corsa.ini`): AI, Car Physics, Aerodynamics/Wings, Suspension, Telemetry, Engineer. https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/ , https://steamcommunity.com/app/244210/discussions/0/618463446155043156/
**Shipped Python samples:** only `Chat` and `gMeter` live in `apps/python/` (plus `system/` lib) — everything else is native. https://www.assettocorsamods.net/threads/getting-started-with-ac-app-developing.716/
**Not apps (fixed overlays, clone separately):** damage displayer (`Ctrl+Q` toggle / `Ctrl+J` peek), flag + penalty messages, quick pit menu (arrow keys, in pit lane), race-position stripe across bottom (`F9` cycles modes/off), start lights, virtual mirror (`F11`). Position stripe ≠ Rankings/Realtime apps.

Total stock registry: **28 apps** (16 + 6 + 6). Screenshots: `../images/hud/stock-apps-deep-*.jpg`.

## 2. Master table

| # | App (aliases) | Data fields shown | Default size %screen (W×H @1080p) | Colours (hex) | Update behaviour |
|---|---|---|---|---|---|
| A1 | **Essentials** (Basic info) | Big gear, speed km/h (mph opt), RPM bar/arc, fuel litres, session time remaining, current/last lap, ABS/TC activity lamps; default-on, bottom-right | ~17×15% (330×160px) | White gear `#FFF`, red RPM zone `#E10600`, fuel amber `#FFB300` low | Per-frame gear/speed/RPM; lap/session 1s tick; lamps instant on intervention |
| A2 | **Tyres** (Tyre app) | 2×2 corners FL/FR/RL/RR: tyre silhouette fill = core temp colour, wear %/fill height, pressure psi (variant), compound implicit | ~8×13% (150×140px) | Blue `#2456E6` cold → green `#2ECC71` optimum → red `#E10600` hot; wear green→red | Smooth colour lerp ~10Hz; wear slow; flat-spot corner yellows |
| A3 | **Gears** (Gear/rpm indicator) | Huge gear digit, rev gauge arc, turbo boost gauge (red), ERS charge + lap-allowance bars on hybrids, speed small | ~13×18% (250×195px) | White digit, rev arc white→yellow `#FFD21F`→red `#E10600`, boost red, ERS green/blue | Per-frame; shift flash at redline; bars continuous. Screenshot `stock-apps-deep-gears.jpg` |
| A4 | **Lap times** (Lap time) | Current lap (running), last lap, best lap, sector splits S1/S2/S3 with +/- vs best | ~14×11% (270×120px) | White times; sector green `#2ECC71` PB / yellow session-best / red slower | Current ticks 0.001s; sectors latch at split lines; invalid lap reddens |
| A5 | **Performance delta** (Time performance indicator) | Live delta seconds vs best/reference lap, horizontal bar growing L/R from centre, predicted lap | ~16×7% (310×75px) | Green `#2ECC71` gaining (negative), red `#E10600` losing, white numerals | Continuous ~20Hz, spline-position based; resets each lap. `stock-apps-deep-delta.jpg` |
| A6 | **Realtime** (Real time app) | Relative order on track: pos, driver name, gap s to you (ahead −/behind +), tyre compound, pit indicator; you centred/highlighted | ~15×22% (290×240px, rows scale w/ field) | White rows, your row highlighted `#2E7CF6`/brighter bg, pit row dimmed | Gaps refresh ~2–5Hz; order re-sorts as cars pass/pit |
| A7 | **Rankings** | Session classification: pos, name, car, best lap, last lap, gap to leader, laps, pit/retired state | ~20×28% (390×300px) | White; leader row accent; fastest lap purple-ish `#B26BFF` in later UI conventions | Updates on lap completion + live gap tick; full re-sort on position change |
| A8 | **Friends Leaderboard** | Steam friends' best laps for current car/track combo: rank, name, time, gap to you | ~15×18% (290×195px) | White/grey rows, your row highlighted | Static per session load; refresh on new PB |
| A9 | **Track map** | Circuit outline (from track map data), dot per car, your dot distinct, pit lane; north-up fixed orientation | ~13×20% (250×215px, aspect = track) | Outline white/grey `#D8DCE2` on dark, opponents grey/white dots, you red `#E10600`/accent | Dots move per-frame; no rotation/zoom stock. `stock-apps-deep-trackmap.jpg` |
| A10 | **Pedals** (Input monitor) | 4 vertical bars L→R: clutch, brake, throttle, FFB force | ~7×14% (135×150px) | Clutch blue `#2E7CF6`, brake red `#E10600`, throttle green `#2ECC71`, FFB grey `#9AA3AD`→red clipping | Per-frame bars; FFB red = clipping warning. `stock-apps-deep-pedals.jpg` |
| A11 | **G-meter** (gMeter, Python sample) | Friction-circle plot: dot = lat/long G, rings, numeric max lat/long; stock maxG=2 (display saturates ~1.6G bug noted) | ~9×16% (175×175px) | Dark disc, grey rings `#3A4149`, dot white/red trail | Per-frame dot; peaks latch. https://steamcommunity.com/app/244210/discussions/0/523897277915400564/ |
| A12 | **Pitstop presets** (Pit stop presets) | 3 preset slots: fuel to add/total, tyre compound + change Y/N, pressures, repair body/suspension/engine toggles; select active preset | ~18×24% (350×260px) | White text, selected preset green border `#2ECC71`, toggles amber | Static editing; applied when entering pit box; keyboard/mouse |
| A13 | **Chat** (Python sample) | MP chat log (name: message), text input line; server messages | ~22×20% (420×215px) | White/yellow names `#FFD21F`, grey system text, translucent bg | Event-driven append; input focus captures keys (Enter send) |
| A14 | **Help** (`?`) | Keyboard/camera function-key list (F1–F11 views, Ctrl+H/U/Q etc.), app-bar explanation | ~20×30% (390×325px) | White text on dark, key names accent | Static |
| A15 | **Onboard settings** (Camera On Board Customization) | Seat position X/Y/Z sliders, pitch, FOV, save per car, reset | ~16×22% (310×240px) | Grey sliders, white values | Live camera move as sliders drag; saved per car. `stock-apps-deep-onboard.jpg` |
| A16 | **Time of day** | Current in-game clock HH:MM, time slider/sun position; advances in SP, fixed in MP (2014 note) | ~12×9% (230×95px) | White clock, sun arc yellow `#FFD21F` | Clock ticks with session time multiplier. `stock-apps-deep-timeofday.jpg` |
| B1 | **Electronics** | ABS level + active lamp, TC level + active lamp, DRS available/open lamp, brake bias % (where adjustable); lamps light **yellow when actually intervening**, not just enabled | ~10×12% (195×130px) | Dim grey `#5A626C` idle → yellow `#FFD21F` active; DRS green/blue variants | Instant lamp on intervention; level changes on Ctrl+A/Ctrl+T / wheel buttons. https://www.assettocorsa.net/forum/index.php?threads/somebody-please-tell-me-which-cars-have-operational-drs-and-turbo-boost.22113/ |
| B2 | **ERS** (ERS management) | MGU-K recovery level, MGU-K delivery/deployment level, MGU-H mode, battery charge %, per-lap energy used/remaining, engine-brake setting (car-dependent rows) | ~13×16% (250×175px) | Charge bar green `#2ECC71` charging / blue `#2E7CF6` deploying, white numerals | Bars per-frame; levels step on Ctrl+1..4 / mapped buttons; hide rows car lacks |
| B3 | **Audio** | Volume sliders: master, engine, tyres/skids, wind, opponents, UI/music (set varies) | ~15×20% (290×215px) | Grey sliders `#3A4149`, white labels/values | Live gain change while dragging |
| B4 | **Image / PP filter** (post-processing selector) | Filter preset list (Default, Movie, Natural, Photographic, Vintage…), exposure/brightness where exposed | ~14×18% (270×195px) | White list, selected row accent red `#E10600` | Instant full-screen filter swap on select |
| B5 | **Force Feedback** (FFB controller) | Per-car FFB gain % slider (+/-), live FFB bar/clip indication in some builds | ~12×10% (230×110px) | White %, bar grey→red `#E10600` clip | Gain live; saved per car |
| B6 | **Render Stats** | FPS, FT frame ms, DIP draw calls, TRI triangles, B.Size avg drawcall, Scene tris after culling, CPU ms, OCC physics occupancy | ~13×18% (250×195px) | Monospace-ish white/green numerals on dark | ~2–10Hz numeric refresh; FPS headline large |
| C1 | **AI** (dev) | AI line record/save/load, configure/create AI, spline/debug toggles | ~18×26% (350×280px) | White/grey dev UI, yellow debug lines in world | Static controls; recording state indicator. `stock-apps-deep-ai.jpg` |
| C2 | **Car Physics** (dev) | Raw physics dump: speed, GLAT/GLON, grip DYN_TRK, wheel loads/slip, aero, drivetrain values (long label:value list) | ~16×40% (310×430px) | Small white mono text, yellow highlighted channels | Per-frame text; values flicker — dev only. `stock-apps-deep-carphysics.jpg` |
| C3 | **Aerodynamics / Wings** (dev) | Per element (front wing, body, rear wing, diffuser): AOA yellow, GH ground height, CL, CD; totals: downforce/drag kg, aero balance %, FRH/RRH ride-height deltas white; no values in replay | ~20×24% (390×260px) | Yellow `#FFD21F` AOA, white ride heights, green/red balance | Per-frame live; blank in replay. `stock-apps-deep-wings.jpg` |
| C4 | **Suspension** (dev) | Per corner: load bar (yellow→red on traction loss), 3 tyre temps I/M/O (blue/magenta blocks) + psi, camber C, toe; double-wishbone linkage viz (yellow lines, Backspace toggle); load accurate in replay, temps live-only | ~24×30% (460×325px) | Load yellow `#FFD21F`→red, temp blocks blue `#2456E6`/magenta `#D633D6`, linkage yellow | Per-frame. `stock-apps-deep-suspension.jpg` |
| C5 | **Telemetry** (dev) | Scrolling line graph per corner: damper piston travel (yellow) vs bumpstop position (red line) | ~22×18% (420×195px) | Yellow `#FFD21F` trace, red `#E10600` bumpstop, dark grid | Scrolling per-frame trace |
| C6 | **Engineer / Engineering** (dev) | Suspension frequencies Hz, slow-damper rates, sprung/unsprung mass per corner, derived setup diagnostics | ~18×24% (350×260px) | White/grey dev text | Recomputes on setup change; near-static while driving |

## 3. Behavioural rules that matter for an exact clone

1. **Default first-run layout:** Essentials bottom-right ON; most others OFF until clicked in bar. Clone first-run = Essentials only (+ position stripe in race), everything else opt-in — that emptiness *is* the stock feel.
2. **Desktops:** 4 layouts (`Ctrl+U`), each app has per-desktop position/visibility/pin. Settings apps conventionally parked on desktop 2/3.
3. **Pin semantics:** unpinned windows show drag affordances on hover; pinned = click-through-ish, no accidental drag while driving.
4. **Close ≠ disable:** AC-logo close hides window, icon stays in bar; disabling is launcher/CM only (Python) — clone: bar toggle = close/reopen, registry enable separate.
5. **Conditional rows:** Gears boost gauge only on turbo cars, ERS bars/app rows only on hybrids, DRS lamp only DRS cars, ABS/TC lamps only if fitted — absent hardware = absent UI, never greyed placeholder (Electronics dim-lamp is the exception).
6. **Invalid lap:** lap/delta apps redden current lap on cut/invalid; delta keeps comparing to last valid best.
7. **Replay:** Wings blank, Suspension temps invalid but load OK, most timing apps freeze/last-value — clone should grey dev apps in replay rather than fake data.
8. **Scale:** apps render at fixed pixel size regardless of resolution (tiny at 4K, huge at 720p) unless user resizes; clone %sizes above assume 1080p reference and scale linearly with viewport height.

## 4. Failed / moved
- No single official v1.16 roster page exists: Steam list (2014) + guide-evidenced Tier B + dev Tier C triangulated; exact bar order and a few field lists (Friends Leaderboard, Image, Engineer) are approx — recorded, moved on.
- Essentials/Tyres/Electronics/Rankings close-up screenshots not found licence-clean in search results; FAQ screenshots (gears/pedals/delta/map/onboard/time/wings/suspension/car-physics/AI) downloaded instead. Postimg originals may 404 later — local copies are the record.

## Replicate in WEB-AC:
App registry spec — implement as data, render generically:
```js
// registry entry: {id, name, aliases[], tier:'A'|'B'|'C', icon, defaultSize:{w,h}/*px@1080p*/,
//   defaultPos:{x,y,desktop,visible,pinned}, resizable, fields:[{key,label,unit,format,rateHz}],
//   conditional:(car,session)=>bool, update:(state,dt)=>void}
const APPS = [
 {id:'essentials',name:'Essentials',tier:'A',size:[330,160],visible:true, desktop:1,pos:'bottom-right',
  fields:['gear','speedKmh','rpm','rpmMax','fuelL','sessionTimeLeft','lapCurrent','lapLast','absActive','tcActive']},
 {id:'tyres',name:'Tyres',tier:'A',size:[150,140],fields:['tyreTempCore[4]','tyreWear[4]','tyrePsi[4]','compound']},
 {id:'gears',name:'Gears',tier:'A',size:[250,195],fields:['gear','rpm','boost','ersCharge','ersLapAllowance'],conditional:'always, gauges conditional'},
 {id:'laptimes',name:'Lap Times',tier:'A',size:[270,120],fields:['lapCurrent','lapLast','lapBest','sectors[]','lapValid']},
 {id:'delta',name:'Performance Delta',tier:'A',size:[310,75],fields:['deltaSec','predictedLap']},
 {id:'realtime',name:'Realtime',tier:'A',size:[290,240],fields:['relativeRows[{pos,name,gapSec,compound,inPit}]']},
 {id:'rankings',name:'Rankings',tier:'A',size:[390,300],fields:['classification[{pos,name,car,best,last,gap,laps,state}]']},
 {id:'friends',name:'Friends Leaderboard',tier:'A',size:[290,195],fields:['friendsBest[{rank,name,time}]']},
 {id:'trackmap',name:'Track Map',tier:'A',size:[250,215],fields:['trackOutline','carDots[{x,y,isPlayer}]']},
 {id:'pedals',name:'Pedals',tier:'A',size:[135,150],fields:['clutch','brake','throttle','ffb','ffbClipping']},
 {id:'gmeter',name:'G-Meter',tier:'A',size:[175,175],fields:['gLat','gLon','gLatMax','gLonMax']},
 {id:'pitstop',name:'Pitstop Presets',tier:'A',size:[350,260],fields:['presets[3]{fuel,compound,changeTyres,psi[4],repairBody,repairSusp,repairEngine}','activePreset']},
 {id:'chat',name:'Chat',tier:'A',size:[420,215],fields:['messages[{name,text,system}]'],conditional:'multiplayer'},
 {id:'help',name:'Help',tier:'A',size:[390,325],fields:[]},
 {id:'onboard',name:'Onboard Settings',tier:'A',size:[310,240],fields:['seatX','seatY','seatZ','pitch','fov']},
 {id:'timeofday',name:'Time of Day',tier:'A',size:[230,95],fields:['clockHHMM','timeScale']},
 {id:'electronics',name:'Electronics',tier:'B',size:[195,130],fields:['absLevel','absActive','tcLevel','tcActive','drsState','brakeBias']},
 {id:'ers',name:'ERS',tier:'B',size:[250,175],fields:['mgukRecovery','mgukDelivery','mguhMode','batteryPct','lapEnergyUsed','engineBrake'],conditional:'hybrid'},
 {id:'audio',name:'Audio',tier:'B',size:[290,215],fields:['volMaster','volEngine','volTyres','volWind','volOpponents']},
 {id:'image',name:'Image',tier:'B',size:[270,195],fields:['ppFilter','exposure']},
 {id:'ffb',name:'Force Feedback',tier:'B',size:[230,110],fields:['ffbGainPct','ffbClip']},
 {id:'renderstats',name:'Render Stats',tier:'B',size:[250,195],fields:['fps','frameMs','drawCalls','triangles','cpuMs','occ']},
 {id:'ai',name:'AI',tier:'C',size:[350,280],fields:['aiLineState']},
 {id:'carphysics',name:'Car Physics',tier:'C',size:[310,430],fields:['gLat','gLon','dynTrkGrip','wheelLoad[4]','slip[4]']},
 {id:'wings',name:'Aerodynamics',tier:'C',size:[390,260],fields:['elements[{aoa,gh,cl,cd}]','downforceKg','dragKg','aeroBalancePct','frh','rrh']},
 {id:'suspension',name:'Suspension',tier:'C',size:[460,325],fields:['load[4]','tyreTempsIMO[4]','psi[4]','camber[4]','toe[4]']},
 {id:'telemetry',name:'Telemetry',tier:'C',size:[420,195],fields:['damperTravel[4]','bumpstop[4]']},
 {id:'engineer',name:'Engineer',tier:'C',size:[350,260],fields:['suspFreq[4]','damperRate[4]','sprungMass','unsprungMass']},
];
```
Chrome: right-edge bar 44px, slide-in on edge hover, icon per app (white glyph, active brighter, tooltip = name); window = `#14181FCC` panel, title bar with AC-logo close (left) + name + pin (right); drag to move, corner-drag resize where `resizable`, 4 desktops (`Ctrl+U`), `Ctrl+H` hide-all, state persisted localStorage per desktop. Tier C hidden behind a `devApps` flag (clone of `ENABLE_DEV_APPS`). Non-app overlays (damage `Ctrl+Q/J`, flags, pit menu, F9 position stripe, start lights, virtual mirror) implemented outside registry. Colours: panel `#14181FCC`, text `#FFFFFF`, label `#9AA3AD`, red `#E10600`, green `#2ECC71`, yellow `#FFD21F`, blue `#2E7CF6`.
