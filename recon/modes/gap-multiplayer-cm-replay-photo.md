# Multiplayer / Content Manager / Replay / Photo — Gap Spec (WAVE3 R6, WEB-AC)

> Reference only, `recon/` only. Inputs: `multiplayer-content-manager-deep.md`
> (CM tabs, Quick Drive, server browser, Content, Settings/CSP) +
> `replay-photo-dlc.md` (vanilla + CSP replay/photo, DLC pack structure).
> Build inspected 2026-12-30: `src/ui/menu.js` (670 ln), `src/ui/replayUI.js`
> (672 ln), `src/ui/photoMode.js` (646 ln), `src/race/replay.js` (1294 ln),
> plus wiring in `src/core/game.js`, `src/core/cameras.js`, `src/ui/select.js`,
> `src/ui/results.js`, `src/ui/settingsScreen.js`.
> **Light only: no git/headless/npm, no build edits.** All specs below are
> build-ready proposals; anything not in the two recon inputs is labelled
> *(WEB-AC decision)*.

## 1. Build presence (evidence)

| Area | State | Evidence |
|---|---|---|
| CM shell (top tabs Drive/Lap Times/Results/Media/Content/Settings/About) | **Absent** | `menu.js` is the AC-launcher clone: fixed 816×664 stage, red rail Home/Drive/Career/How-to-Play/Options, 8 mode rows (Drive/Quick Race/Time Trial/Practice/Race Weekend/Career→`quali` alias/Settings/How to Play). No top tab bar, no Lap Times/Results/Media/Content/About screens, no Ctrl+1..n / Ctrl+Tab / F6. The 3 centre icon tabs (wheel/trophy/replay) are decorative (`aria-hidden`, non-interactive). |
| Quick Drive | **Partial — closest to CM** | `select.js` is already CM-flavoured: modes Practice/Hotlap/Race/Weekend only, opponents 0–11 (engine cap 12 cars), laps, time slider 08:00–18:00 step 0.5, 8 weather presets, assists preset Gamer/Racer/Pro/Custom + ABS/TC/autoGear/stability, green `Go!`. Missing: Time Attack/Drift/Drag/Track Day modes, skin ‹ ›, ballast/restrictor, setup load, date, wind, grip %, air/road temp, Real-conditions, AI strength/aggression/variation + grid editor, penalties/flags/wear/fuel/damage rules, preset save/share, search/filter syntax in pickers. |
| Online / server browser / LAN / multiplayer | **Absent entirely** | Zero hits for online/server-browser UI; no WebSocket/RTC/fetch anywhere in `src/`. No favourites/recent/hidden, no join flow, no fake/local lobby. This is the single largest surface gap. |
| Content tab (cars/tracks/mods) | **Absent as a tab** | Car/track picking exists only inside `select.js`; no ratings/tags/stats, no skins/showroom/livery editor, no drag-drop mod install, no DLC pack cards/gating (pack structure in `replay-photo-dlc.md` §3 unused). |
| Settings (CM 3-tree) | **Partial** | `settingsScreen.js`: AC-style Video/Audio/Controls/Realism/General. No CM tree (appearance/UI-scale/driver name/online), no CSP-style module tree (green-dot toggles per §6 module), no replay quality/max-size, no photo defaults page. |
| Replay engine | **Strong — ahead of its UI** | `race/replay.js`: `ReplayRecorder` 20 Hz, 30 min cap, opt-in circular buffer, byte/frame/car budgets, lap markers auto-detected from `state.lap` + `markLap/markEvent`, JSON-safe `toData()` with sanitised `meta`; `ReplayPlayer`: speeds 0.1–5× incl. **negative rewind**, `seekNextLap/PrevLap` (lap start −2 s), `nextCar/prevCar/focusPlayerCar`, `lapTimes`, Hermite interpolation, decimation of foreign data. |
| Replay UI | **Basic bar; engine features unreachable** | `replayUI.js`: restart/−10 s/play/+10 s, scrub range (0–1000 permille), speed buttons **0.25/0.5/1/2/4 only**, Cam cycle, focus ‹ ›, Exit. Missing: 0.1× slow-mo, 5× FF, rewind (−2/−5), green lap markers on timeline, prev/next-lap buttons, player-car focus button, photo-mode button, F9 leaderboard / Tab standings, save/rename/delete list. Keys are modern (Space/K, ←/→ ±5 s, Shift ±30, J/L ±10, `,`/`.` frame-step 1/30, Home/End, ↑/↓ speed, C, `[`/`]`, Esc) and **all Ctrl combos are explicitly ignored** (`onKeyDown` returns on `ctrlKey`) — so none of AC's Ctrl+Space/S/D/F/N/P/Numpad/R transport works. |
| Replay wiring | **Dual-clock, results-only** | `game.js`: auto-records every race (`replayFrames` snapshots + `ReplayRecorder` in parallel), entry only from pause/results `Replay` button (`startReplay`, needs frames+entries), exit always → results screen. `_updateReplay` advances `game.replay.t` itself and interpolates `replayFrames`; the `ReplayPlayer` is fed `update(dt*speed)` but its states are not what renders. `setReplaySpeed` clamps 0.1–**4** (engine allows 5, UI offers 4). No Ctrl+R mid-session enter/exit-to-live, no autosave to storage, no saved-replay list, no export/import. Negative speed would break `_updateReplay` (only end-clamp exists, no `t<0` handling). |
| Cameras | **Partial** | `cameras.js` modes: chase/chaseFar/cockpit/hood/bumper/tv (+orbit menu). TV = placed cams with pan/zoom/cut-on-pass (good F3 base). Missing as named modes: F1 driving-cycle grouping, F2 director/random auto-cut, F5 pivot-orbit linked to car, F6 onboard-mount cycle, F7 free-fly (exists only inside photo mode), F11 virtual mirror. No F-key bindings at all (only `C` cycle). |
| Photo mode | **Good free-cam core, thin panel** | `photoMode.js`: F7-style free-fly (WASD/arrows, Q/E/C/Space vertical, Shift fast, drag-look, wheel fly-speed), FOV slider 15–110° with ~mm readout, roll −60..60°, thirds grid, true 2.39:1 letterbox (bars + PNG crop), hide UI, 2× hotsample capture path, PNG download `webac-photo.png`, settings persisted (`photoFov/Roll/Grid/Letterbox/CaptureScale/FlySpeed`). Entry: F8 toggle / pause+results buttons; pauses race or replay. |
| Photo gaps/bugs | **Panel + key drift** | (a) **Capture 2× button is dead**: `scaleBtn` is queried + aria-synced but has no click listener (only grid/letterbox/hide/reset/capture/exit/show do) — 2× reachable only via pre-seeded settings. (b) Header comment promises F/G roll, T grid, Ctrl+H, Alt+wheel zoom, Z/C vertical; actual keys: **G**=grid, L=letterbox, H=hide, P=capture, R=reset, +/− fly-speed, wheel=fly-speed only, roll slider-only. Hint box matches code, header doesn't. (c) **F8 exits** photo mode (AC: F8 = screenshot; entry here is also F8 via `game.js` toggle) — capture is P/button only. (d) No DOF/aperture, shutter/motion-blur, exposure (PageUp/PageDown), time-of-day/sun angle, lights toggle, hide driver/HUD, PP-filter select, aspect crops beyond 2.39:1, focus-on-click (Ctrl+LMB), pivot-linked mode, Motion Shot, capture gallery. |

**Conclusion:** replay *engine* and photo *camera* are built; everything CM-shaped
around them (shell, browser, media/content/lap-times/results tabs, saved replays,
CSP photo panel) is greenfield, and the replay bar exposes maybe half its engine.

## 2. Ranked gaps (by build impact)

| Rank | Gap | Size | Blocks / why first |
|---|---|---|---|
| G1 | No CM shell / tab IA — menu can't host Online, Media, Content, Lap Times, Results | L | Every other item in this file needs a home; retrofitting later = rework |
| G2 | No server browser (even fake/local) — multiplayer surface = 0 | L | Headline CM feature; fake/local version needs no netcode (§4) |
| G3 | Replay UI doesn't expose engine: lap markers/jumps, 0.1×/5×/rewind, player focus, photo button, AC Ctrl transport | S–M | Pure UI wiring; engine already done — highest value-per-hour |
| G4 | No saved replays: autosave, Media list, rename/delete, export/import, replay-from-list | M | `toData()`/`load()` + meta already JSON-safe; needs IndexedDB + list UI |
| G5 | Photo panel missing CSP options (DOF/aperture, shutter, exposure, TOD/sun, lights, hide driver, PP, crops) + dead 2× button + F8-capture conflict | M | Panel is 2 sliders + 5 toggles vs CSP app's ~10 controls |
| G6 | Camera set incomplete: F1/F2/F3/F5/F6/F7 named modes + F-keys (director, pivot, onboard mounts) | M | Replay/photo both depend on it; TV+chase+cockpit bases exist |
| G7 | Quick Drive depth: extra modes, conditions (wind/grip/temp/date/real), opponents editor, rules, presets | M–L | `select.js` extension; some need engine support (drift/TA scoring) |
| G8 | Content tab + DLC pack cards/gating; Lap Times + Results history tabs | M | Mostly read-only lists over existing data + stored history |
| G9 | Settings 3-tree incl. CSP-style module toggles, replay quality/size, UI scale/theme | M | Cosmetic-but-defining CM look; toggles must map to real flags or be labelled |
| G10 | Real multiplayer netcode (WebRTC/WS), booking, missing-content download, filter-syntax full grammar | XL | Explicitly out of scope for fake/local pass; spec the seams only |

## 3. Spec — CM shell

Goal: CM information architecture wrapped around the existing game, **without**
deleting the AC-launcher menu (keep it as Drive→Single landing or a theme
*(WEB-AC decision: CM shell becomes the top level; launcher stage is retired
into Drive tab background)*).

**Chrome (from recon §7 measurements):**
- Full-viewport app, bg `#0F1012`, panel `#17181C`–`#1C1D21`, card `#202125`,
  border `#2A2B2F`, text `#F2F2F3`, muted `#9A9BA3`, accent `#FF2C5F`
  (Go!/selected/slider), selected-row fill `#611829`, ping-green `#7ED491`.
  Radius 8–12 px cards/buttons, 1 px borders, Segoe-UI-like humanist sans,
  nav ~15 px, names 17–20 px semibold, labels 11 px uppercase letterspaced
  muted, body 13–14 px, sublines 12 px muted. UI scale setting 80–150%
  (root `font-size` multiplier, persisted).
- Top bar ≈7%H: wordmark left; right-aligned uppercase text tabs
  **DRIVE | LAP TIMES | RESULTS | MEDIA | CONTENT | SETTINGS | ABOUT**;
  active tab accent underline/text; search icon (F6) at far right.
- Footer ≈6%H: key-hint chips left (kbd style), right side context status
  (e.g. `Loaded N cars and M track layouts`) + primary action (`Go!`/`Join`).
- Keyboard: Ctrl+1..7 select tab, Ctrl+Tab / Ctrl+Shift+Tab next/prev,
  F6 focus current tab's search, `/` focus search in Online/Content,
  Esc back one level. Persist last tab + per-tab sub-tab in localStorage
  `webac.cm.v1` *(WEB-AC decision)*.

**Tabs → existing/new screens:**
| Tab | Sub-sections | Reuse / build |
|---|---|---|
| Drive | Single → Quick / Career / Championship; **Online**; LAN; (Live = stub card, labelled) | Quick = `select.js` (§3.1); Career = existing alias until career data lands; Online/LAN = §4 |
| Lap Times | Best per car/track, driven distance, sort/filter | New read-only table over stored bests (seed from ghost/best-lap storage; empty-state honest) |
| Results | Session history archive | New list; append `{date, mode, trackId, carId, position, bestLapMs, standings}` on `finishSession` to localStorage (cap 200) |
| Media | Replays + Screenshots | §5.3 replay list; screenshots = thumbnails of photo captures kept in IndexedDB (name/date/size, download/delete) |
| Content | Cars / Tracks / Miscellaneous / Mods / Tools | §3.2 |
| Settings | 3 columns: **WEB-AC** / **Assetto Corsa** / **Graphics Patch** | §3.3 |
| About | Version, credits, build info | Reuse menu Credits sheet content |

### 3.1 Drive → Quick (extend `select.js`, don't rewrite)
Keep current layout; add in priority order:
1. Mode row: Practice / Hotlap / Time Attack / Race / Weekend / Track Day /
   Drift / Drag — disabled-with-reason for modes lacking engines (TA/Drift/Drag
   until scoring exists; Track Day = Race with circulating AI + pit in/out).
2. Car card: skin/colour ‹ › with `Skin: X · n/N`, Change car (search picker
   with filter syntax §4.3 subset: `class:`, `brand:`, free text, `*` wildcard),
   ballast kg + restrictor % steppers (apply if physics supports, else store-only labelled).
3. Track strip: thumbnail, name, city/country, length m, pit boxes, outline
   SVG, Change (layout picker).
4. Conditions card: weather dropdown (existing 8 presets + Random), time
   slider 08–18 + date picker (sun angle), air temp stepper + road temp
   sublabel (custom override), wind speed/direction/range double slider,
   grip % slider (green→optimum) + laps-to-rubber-in, **Real conditions**
   toggle (live clock at track geolocation — local-time only, no weather API
   in fake pass, labelled).
5. Opponents card: count stepper (≤ min(pitBoxes−1, 11)), AI strength +
   aggression double sliders (range, e.g. 94±5), variation slider, grid
   editor (per-driver car/colour/name/ballast/order, Random grid button).
6. Rules/assists: penalties on/off, flags, tyre wear, fuel, damage %,
   mechanical failures, tyre blankets; assists preset (existing).
7. Presets: save/load/delete named Quick-Drive presets + export/import JSON
   (localStorage `webac.presets.v1`); share = copy JSON to clipboard.
8. Footer: `Loaded N cars and M track layouts` + giant accent **Go!** bottom-right.

### 3.2 Content tab
- **Cars**: grid/list toggle, search+filter syntax, star rating (persisted),
  tags, driven km + best times per car; per-car page: skins, specs +
  power/torque graph (reuse `select.js` graph), setups list (save/load),
  showroom button (orbit cam scene), livery colour editor (base/accent/number).
- **Tracks**: layouts list, outline/map, length/pit boxes/geotag fields.
- **Miscellaneous**: skins, showrooms, weathers, PP filters, apps — list
  pages; PP filters here feed photo mode (§6).
- **Mods**: drag-drop archive anywhere on window → install dialog (fake pass:
  accept `.json` car/track/preset packs only, validate + store in IndexedDB,
  enable/disable, delete; `.zip/.7z` shows "not supported in web build" —
  never silently fail). Installed-mods manager list.
- **DLC packs** (structure from `replay-photo-dlc.md` §3, original content
  only): pack cards Base / Dream / Japanese / Red / Tripl3 / Porsche I–III /
  Ready To Race / Ferrari 70th as owned/locked flags gating their cars+tracks
  in pickers; only 4 packs add tracks — keep that asymmetry; locked items
  visible with pack badge, selectable only in "preview" (showroom) *(WEB-AC
  decision: all packs owned by default in web build, toggle in Settings for
  the gating demo — no paywall)*.

### 3.3 Settings (3 trees)
- **WEB-AC**: General (driver name, UI scale 80–150%, theme/accent, language),
  Drive (launch behaviour), Online (favourites behaviour, fake-browser seed),
  Content, Appearance, Plugins (labelled stubs), Tools.
- **Assetto Corsa**: existing `settingsScreen.js` pages re-homed — Video
  (resolution/quality/AA/shadows/reflections/PP filter/FOV/mirrors), Audio,
  Controls (bindings incl. new F-keys + replay/photo keys, FFB sliders),
  Gameplay/Assists, Apps (HUD app toggles), Miscellaneous (pit stops,
  **replay quality + max size/autosave count**), System.
- **Graphics Patch** (CSP analogue): About & Updates (version picker —
  cosmetic), General (module toggles, green dot = enabled), one page per
  module mirroring recon §6 table (Lighting/Weather/Rain/Extra/Graphics
  Adjustments/Reflections/Grass/Particles/Tyres/Brake Disc/Windscreen/Neck/
  Chaser-Freer Camera/Gamepad/FFB/New AI/Surfaces/Track Adjustments/GUI/
  Smart Shadows-Mirror/Mode Tweaks/Misc). **Rule: a toggle ships only if it
  flips a real renderer/physics flag; otherwise the row is disabled with
  "not in web build" — no fake-green dots.**

## 4. Spec — Server browser (fake/local)

No real netcode in this pass. The browser must *feel* like CM Online and
*join* into a real local session (AI grid wearing the server's driver names),
and be honestly labelled once (header chip: `Local demo lobby — no network
play yet` *(WEB-AC decision)*; never fake a "connected" state).

### 4.1 Data model + seeding
```js
Server = { id, name, country, pingMs, trackId, layout, trackLengthM,
  cars: [{carId, slots, taken}], drivers: [{name, carId, bestLapMs, pingMs}],
  capacity, session: 'practice'|'qualifying'|'race'|'booking',
  sessionEndsInSec, weather, timeOfDay, airTempC, trackGripPct,
  password: bool, missing: [carId|trackId...], cspRequired: string|null,
  description, booking: bool, source: 'online'|'lan'|'favourite'|'recent' }
```
- Deterministic seed (mulberry32, fixed seed *(WEB-AC decision)*): **48 online
  servers** generated from real `data/cars.js` + `data/tracks.js` ids (so every
  joinable server is actually loadable), names from templates
  (`{League} {Track} {Class} Daily`, `SRP No Hesi`-style free-roam, drift,
  cruise, GT3 sprint…), countries weighted EU/US/JP/AU/BR, ping derived from
  country + jitter (LAN 1–9 ms), drivers 0..capacity (capacity ≤ 24 display,
  join grid capped at engine 12 — see §4.4), ~15% password, ~10% booking,
  ~20% with 1–3 missing cars (from locked DLC packs §3.2), sessions cycling.
- **LAN sub-tab**: 4 servers, ping 1–9 ms, one is "This PC — host" (disabled Join, reason shown).
- Live feel: every 20–40 s tick — driver counts ±1–3, session timers count
  down, session rolls practice→quali→race, ping jitter ±8 ms; header
  `updated Xs ago`, Refresh button + Ctrl+Enter re-rolls ping/order.
  Pause ticking when tab hidden. All mutation client-side only.

### 4.2 Layout (recon §3 measurements)
- Sub-tabs: **Servers / Favourites / Recent / LAN** (+ Hidden count in filter row).
- Header line: `{total} servers · {withDrivers} with drivers · {shown} shown ·
  updated {n}s ago` + search box top-right (`Search servers, tracks, cars…`).
- SHOW ONLY checkboxes: Installed content · With drivers · Free slots ·
  No password (+ Friends only / Hide hidden / Starting soon — friends =
  starred drivers, fake-pass labelled).
- Table, sortable headers (click toggles asc/desc, arrow shown), default
  sort Drivers desc: ☆ ~3%W | Ping ~6% (ms, green <70, amber 70–150, red >150)
  | Server ~38% (bold name truncated + subline `session · time left · country`;
  badges Booking / 🔒 password / missing-content icon) | Track ~17% (+length m
  subline) | Cars ~20% (first car + `+N`; `1 of 4 installed` if missing) |
  Drivers ~8% (`21/24`). Row ≈9%H two-line; selected row `#611829` fill +
  accent outline; keyboard ↑/↓ move, Enter open detail/join, X favourite,
  `/` search.
- Detail pane (right, ~35%W; bottom sheet on narrow): header (name,
  country/ping, ☆ favourite / hide buttons), status bar (session, time
  remaining, Join state), track preview + outline, car list with free slots
  per car (radio pick available car; specs line power/torque/weight/P:W/top
  speed), conditions (weather/time/temp/grip), session list (type+duration,
  booking vs pickup), players list (name, position, best lap; star = friend
  tag), description, requirements block (CSP version, password field if any,
  missing list + **Install missing content** button → unlocks that pack
  locally §3.2, then Join enables), **Join** button disabled-with-reason
  (full / password wrong / missing / booking window closed).

### 4.3 Filter syntax (search box = query language, subset)
Support exactly: free text (name/track/car substring), `track:`, `car:`,
`country:`, `driver:`, `ping<50`, `drivers>5` (`d>`), `free>0`, `capacity>20`
(`c>`), `password-`/`password+` (`p-`/`p+`), `missing-`/`missing+`,
`full-`/`full+`, `active:race|qualifying|practice`, `left<5` (min left),
wildcards `* ?`, logic `& | ! ()`. Parse errors → red outline + hint, never
throw. Same parser reused in Content/Quick-Drive pickers (`class:`, `brand:`).

### 4.4 Join flow (fake/local)
1. Select → detail → password if any (any non-empty accepted in fake pass,
   wrong-length shows CM-style error once *(WEB-AC decision)*) → pick car
   with free slot → **Join**.
2. Join builds a normal local session: `startRace({mode: session==='race'?
   'race':'practice', carId, trackId, opponents: min(drivers.length, 11),
   laps, timeOfDay, weather})` with AI entries renamed to the server's driver
   names (first 11; overflow listed as "spectating" in a pre-join note —
   engine cap is 12 cars total, do not promise 24).
3. Booking servers: Join = "Book slot" during booking window → countdown →
   auto-join at session start (skippable); pickup servers join immediately.
4. On exit: server moves to **Recent** (persisted, cap 20, with last-joined
   date); favourites/hidden/friend-tags persist in localStorage
   `webac.online.v1`. Post-exit toast explains any join failure reason.
5. Direct connect: `Add server` host:port field + `acmanager://`-style
   `#join=host:port` hash link → resolves to a generated LAN server entry
   (labelled local). No socket is ever opened in fake pass.
6. **Future real-MP seam (spec only):** transport interface
   `LobbySource {list(), detail(id), join(id, carId)}` with `FakeLobby`
   now, `WebSocketLobby` later; session state sync, booking, and
   missing-content download stay behind it. Do not build netcode in this pass.

## 5. Spec — Replay controls

### 5.1 Transport bar (extend `replayUI.js`)
Layout: bottom bar, two rows on narrow. Left→right:
`⏮ lap` `⏪ −2×` `−10s` `▶/⏸` `+10s` `⏩ +2×` `lap ⏭` | timeline (scrub +
**green lap-marker ticks** positioned `t/duration`, focused car's laps;
hover tick = `Lap n · m:ss.d`) + `cur / total` | speed group
**0.1× 0.25× 0.5× 1× 2× 5×** (active highlighted; rewind shows `−2×/−5×`
state in the ⏪ button) | Camera button + mode name | Focus ‹ name › +
**player-car button** (⌂) | **Photo** button (right side, AC position) |
Save replay | Exit.
- Wire to engine, not the dual clock: make `ReplayPlayer` authoritative
  (render its `update()` states; delete/retire `replayFrames` interpolation
  path or keep as fallback only). Fix `game.setReplaySpeed` clamp to
  signed −5..5 (magnitude 0.1–5); `_updateReplay` must handle `t<=0`
  (pause at start) and end (pause, play = restart).
- Scrub: keep live-seek + resume-after-scrub; add marker ticks as absolutely
  positioned divs over the range (pointer-events none except hover title).
- Standings overlay: `F9` cycles leaderboard bar off/rivals/full; `Tab`
  standings table (position, name, gap, best lap — from recorded meta or
  live director data where available, labelled).

### 5.2 Keys (AC transport + keep modern aliases)
| AC (add) | Action | Modern (keep) |
|---|---|---|
| Ctrl+Space | play/pause | Space / K |
| Ctrl+S | slow-motion toggle (0.1× ↔ 1×) | ↑/↓ speed step |
| Ctrl+D | rewind cycle −2× → −5× → pause | J −10 s, ← −5 s (Shift −30) |
| Ctrl+F | fast-forward cycle 2× → 5× → 1× | L +10 s, → +5 s (Shift +30) |
| Ctrl+N / Ctrl+P | next/prev lap (start −2 s) | Home/End start/end |
| Ctrl+Numpad1/3 | prev/next car | `[` / `]` |
| Ctrl+Numpad2 | player car | `,`/`.` frame-step |
| Ctrl+R | enter replay mid-session / exit to live | Esc exit, C camera |
| F1/F2/F3/F5/F6/F7 | cameras §5.4 | — |
| F8 | screenshot (§6) | — |
| Ctrl+H / Ctrl+L | hide HUD / driver names | — |
| PageUp/PageDown | exposure ± | — |
Remove the blanket `ctrlKey` early-return; handle Ctrl combos explicitly and
`preventDefault` (browser Ctrl+N/P/S conflicts: only claim them while replay
bar mounted, document in hint line).

### 5.3 Recording, autosave, Media list
- Auto-record every session (already true); add settings: replay quality
  (10/20/30 Hz), max size/count, circular on/off — pass into `ReplayRecorder`
  opts; recorder meta set at start `{trackId, carIds, mode, dateISO, laps}`.
- On session end: autosave to IndexedDB `webac-replays` (store `toData()`
  JSON; keep last N autosaves, default 5, oldest overwritten — AC circular
  behaviour). **Save** button (bar + results + Media) promotes autosave to
  permanent with rename prompt.
- Media → Replays list: columns track / car / date / duration / size;
  actions Play (loads via `ReplayPlayer.load`, builds scene from meta),
  Rename, Delete, Export `.json`, Import (file picker, validate via player
  decimation path). Empty state explains autosave.
- Entry points: results Replay button (exists), pause menu, Ctrl+R
  mid-session (offline: drop in, exit returns to driving at live edge),
  Media list. Exit returns to wherever you came from (results / live / Media),
  not always results.

### 5.4 Cameras (shared replay/photo/live)
Implement as named rig modes + F-keys, keeping `C` cycle for driving set:
- **F1** cycle driving: cockpit → chase → bonnet/hood → bumper.
- **F2** director/random: auto-cutting broadcast (mix TV + chase + onboard,
  cut every 4–9 s or on overtake/nearby battle, labelled `Director`).
- **F3** track/TV: existing `tv` mode (placed cams, pan/zoom, cut on pass).
- **F5** pivot: linked orbit around focused car — drag orbit, wheel = FOV
  zoom, stays centred while replay plays/paused (photo §6 reuses this).
- **F6** onboard mounts cycle: internal + external fixed mounts (dash, roof,
  rear wing, nose, suspension) *(WEB-AC decision: 5 mounts)*.
- **F7** free camera unlinked (photo free-fly, usable in replay without
  pausing); **F11** virtual mirror toggle; **F8** screenshot anywhere.

## 6. Spec — Photo options

Entry: replay Photo button (pause first — auto-pause on entry from replay),
pause/results Photo Mode (exists), F7/F5 in replay. Exit returns to prior
state (replay stays paused at same `t`). Panel right side, sections:

**Camera:** mode segmented **Pivot (F5) | Free (F7)**; FOV slider 15–90°
(recon range; keep 110 max as extended *(WEB-AC decision)*) with ° + ~mm
readout (exists); roll −60..60° (exists) + F/G keys; fly-speed readout;
Reset view (exists). Pivot: drag orbit, wheel zoom, WASD dolly/height.
Free: existing fly controls + `Z/C` down/up alias, Alt+wheel zoom,
Ctrl+LMB / End = set DOF focus point on click.
**Lens:** aperture slider **f/1.4–f/16** mapped to DOF strength (labelled
mapping, not physical) + focus distance slider (m, auto = focused car) +
DOF on/off; shutter slider **1/1000–1/30** mapped to motion-blur amount
(Motion Shot button: capture with blur accumulation if renderer supports,
else labelled single-frame); exposure slider −2..+2 EV (PageUp/PageDown,
drives renderer tone-mapping exposure via new `game.setExposure` hook).
**Scene:** time-of-day slider 08–18 + sun-angle readout (drives
`environment.set` via `game.setTimeOfDay` hook; restore on exit), weather
select, lights on/off (all cars), hide driver toggle, hide HUD (Ctrl+H,
exists as hide-UI), PP filter select (from Content → Miscellaneous list).
**Frame:** aspect crop segmented 16:9 / 3:2 / 1:1 / 2.39:1 / 9:16 (bars +
PNG crop, generalise existing letterbox), thirds grid (exists) + centre
cross toggle, capture scale 1×/2× (**fix dead `scaleBtn` listener**; keep
8192 px / 36 MP caps), format PNG/JPEG quality.
**Capture:** **F8 = capture** (AC muscle memory; Esc exits — remove F8-exit),
P alias kept; filename `webac-{trackId}-{carId}-{yyyymmdd-hhmmss}.png`;
flash + status with size/dimensions (exists) + auto-add to Media →
Screenshots (IndexedDB thumbnail + full blob, cap 100).
**Keys fix:** make code match hint + header: F/G roll, T grid, L letterbox,
H/Ctrl+H hide, P/F8 capture, R reset, `[`/`]` FOV, WASD/QE/ZC fly,
Shift fast / Alt slow, Esc exit. Persist all panel state in settings
(`photo*` keys, extend existing set).
**Hooks needed from game/renderer (spec the seams):** `game.setExposure(ev)`,
`game.setTimeOfDay(hours)`, `game.setWeather(id)`, `game.setLights(on)`,
`game.setDriverVisible(bool)`, `game.setPPFilter(id)`, DOF/motion-blur pass
flags — each optional/defensive like current photo API; panel rows disable
with reason if hook absent (no dead controls — the 2× bug rule).

## 7. Acceptance checks (per item, no headless required to spec)
- Shell: all 7 tabs reachable mouse + Ctrl+1..7; last tab restored on reload;
  UI scale 80/150% doesn't overflow top bar.
- Browser: filters + syntax examples in §4.3 each narrow correctly; sort
  toggles; favourite/recent/hidden survive reload; Join on password/booking/
  missing/full servers shows correct disabled-reason or flow; joined session
  AI names = server drivers; header counts always match table.
- Replay: every §5.2 key works; lap ticks align with `lapTimes`; 0.1×/5×/−5×
  reachable and clamp-safe at both ends; Ctrl+R round-trips live→replay→live;
  autosave appears in Media, Play from list reproduces session, export→import
  round-trips.
- Photo: 2× button toggles and capture is actually 2× (or capped with note);
  F8 captures, Esc exits; every panel row either changes the render or is
  disabled-with-reason; capture lands in Media → Screenshots; exit restores
  camera/FOV/time/exposure exactly.

## Fix order for build:
1. **Replay bar wiring (G3)** — speeds 0.1–5 + rewind, lap ticks + prev/next-lap, player-focus + Photo buttons, AC Ctrl transport, `ReplayPlayer` authoritative, clamp/`t<0` fixes. Smallest diff, engine done.
2. **Photo fixes (G5a)** — dead Capture-2× listener, F8=capture/Esc=exit, F/G roll + T grid + Z/C + Alt+wheel to match hints. One-file pass.
3. **CM shell (G1)** — top tab bar + chrome tokens + keyboard + persistence; re-home existing menu/select/settings/results under Drive/Settings; stub Lap Times/Results/Media/Content/About with honest empty states.
4. **Server browser fake/local (G2)** — seed data + table/filters/syntax/detail/join-to-AI-grid + favourites/recent/hidden + LAN/direct-connect, behind `LobbySource` seam.
5. **Saved replays + Media (G4)** — autosave IndexedDB, Media replay/screenshot lists, rename/delete/export/import, Ctrl+R mid-session, exit-to-origin.
6. **Cameras F1/F2/F3/F5/F6/F7/F11 (G6)** — director + pivot + onboard mounts on existing rig; F-key map shared live/replay/photo.
7. **Photo panel CSP options (G5b)** — aperture/DOF, shutter/motion, exposure, TOD/sun, lights, hide driver, PP filter, aspect crops, focus-on-click, via game hooks with disabled-with-reason fallbacks.
8. **Quick Drive depth (G7)** — conditions (wind/grip/temp/date/real), opponents editor, rules, presets, picker search; extra modes only as their engines land.
9. **Content + Lap Times/Results history (G8)** — cars/tracks pages, ratings/stats, mod JSON install, DLC pack cards/gating, history tables.
10. **Settings 3-tree (G9)** — WEB-AC + Graphics-Patch module pages, replay quality/size, UI scale/theme; toggles only where a real flag exists.
11. **Real multiplayer (G10)** — only after fake/local proves the UX: `WebSocketLobby`, state sync, booking, missing-content download. Separate commission, not this pass.
