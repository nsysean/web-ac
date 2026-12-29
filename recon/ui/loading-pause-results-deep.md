# AC loading / pause / session / results / podium — deep recon (WAVE2 R1)

> Reference only, in `recon/` only. Do not ship ripped logos/fonts/art/UI copy; replicate layout/behaviour with original assets. All measurements are % of a 1920×1080 frame (x% = left→right, y% = top→bottom; px at 1080p in brackets where useful). `est.` = estimated from descriptions/thumbnails, not pixel-sampled. Sampled hex is from the saved 534×300 thumbnails (JPEG artefacts ±~8/channel).
>
> **Three UIs must not be conflated:** **[Vanilla]** = Assetto Corsa (2014, PC; console port differs, labelled), **[CM/CSP]** = Content Manager launcher + Custom Shaders Patch in-game (RevScreen/iCorsa are optional CSP Lua mods, *not* stock), **[ACC]** = Assetto Corsa Competizione (2019, Unreal) — the only one with a true 3D podium.

Images (8, all 533–534×300, JPEG q80, 13–33 KB; manifest `sources-loading-pause-results-deep.json`):
`../images/ui/loading-deep-01-cm-csp-revscreen-race.jpg`, `-02-…-qualifying.jpg`, `-03-…-practice.jpg`, `-04-…-hotlap.jpg`, `-05-cm-csp-icorsa-settings.jpg`, `-06-cm-csp-icorsa-garage-setup.jpg`, `-07-cm-csp-icorsa-replay-drive.jpg`, `-08-cm-csp-icorsa-hud.jpg`.

**Failures / gaps (recorded, moved on):** no clean, directly-downloadable [Vanilla] loading, ESC-pause, results or [ACC] podium screenshot was retrieved — those layouts below are reconstructed from multiple independent screenshot *descriptions* (social posts) + prior recon, so their % boxes are `est.` Steam store shots are on-track gameplay, not UI. OverTake attachment thumbs are capped at 534px wide, so RevScreen/iCorsa text is illegible at pixel level; layout/colour sampling only. ACC has no separate "loading dashboard" found — it loads behind menu/session screens (see §1.3).

---

## 1. Loading screen

### 1.1 [Vanilla] PC — sparse photo + corner text (the exact-clone target)
Full-bleed, slightly darkened/blurred track-or-car backdrop photo, **no panel, no card, no tips, no cancel button, no session table**.

| Element | Box (x%, y%, w%×h%) | Style |
|---|---|---|
| Car name (e.g. `Toyota GT86 '15`, `Ferrari LaFerrari`) | ~3, 6, 40×5 `est.` | White `#FFFFFF`, large light sans ~34–44px @1080p, subtle shadow |
| Car spec line under name (tyres/gears/bhp/Nm/kg) | ~3, 11, 40×3 `est.` | `#D8D8D8`/`#9A9A9A`, ~14–16px |
| Track name (e.g. `Yas Marina`, `Laguna Seca`, `Imola - Autodromo Enzo e Dino Ferrari`) | ~3, 16, 40×4 `est.` (some builds lower-left block) | White ~24–28px |
| Track outline map (white line, red start dot in CM variants) | adjacent to track name, ~8×10 `est.` | 2px white stroke, transparent bg |
| Status line, bottom-left: `Abarth 500 EsseEsse '08 (car #3/6)` — cycles per opponent car, then asset filenames | 2, 93, 50×3 `est.` | `#E8E8E8` ~13–15px, left-aligned |
| Progress % + `LOADING COMPLETE` (seen at 95%) + AC logo | bottom area / near status `est.` | White caps; logo red/white |
| Progress bar | hairline along very bottom, 0, 99.3, 100×0.4 `est.` | Thin, light on dark |

Behaviour: cars load **sequentially** — the `(car #n/total)` counter is the de-facto progress readout, so grid size visibly lengthens loading. CSP adds asset lines e.g. `<file>.kn5: calculating rain occlusion`. On completion it cuts straight to pit box (practice/weekend) or grid (quick race) with the pit menu (§2.1) — there is no "press to continue". A failed load returns to the launcher summary screen (vanilla) or shows CM's `Race Cancelled` dialog (§1.2).

### 1.2 [CM/CSP] — two extra layers
1. **CM pre-load dialog** (before AC starts): centred dark-grey modal ~30–70% x, ~35–65% y `est.`, title `Waiting...`, red logo, lines `Loading data for Custom Shaders Patch...` / `Ambient occlusion patch for track <name>... Loading entries list...`, buttons **`Skip` / `Hide` / `Cancel`** bottom of dialog. Behind it the CM lobby/server page stays visible (car thumbnail, `13/20` players, time, `26°C`, grip `100.0%`).
2. **CSP loading screen** replaces §1.1 if enabled (Settings → Custom Shaders Patch → UI → Loading Tabs; Lua-scriptable). Stock CSP version keeps the vanilla composition with hideable components; mods replace it entirely:
   - **RevScreen mod** (images 01–04, visually verified): dynamic circuit-matched screenshot background, darkened. **Left panel x 0–33.5%, y 0–100%**, near-black sampled `#16151B`–`#221620`, 1px session-colour top border. Inside, top→bottom: track name caps (`CIRCUIT OF THE AMERICAS`) y~3%, car name (`Lamborghini Huracán '25`-class) y~8%, session/conditions rows (label left `#9A9A9A`, value right white, hairline dividers `#2A2A30` `est.`) y~18–45%, opponent list with ~3%-wide car thumbnails y~55–85%, footer status y~93%. **Right rail x 79.5–97.5%**: outline card y 7–26% (sampled bg `#323234`, white outline), car-preview card y 27–46% (livery preview.jpg on dark), length/conditions text y 47–55%. Bottom hairline progress + % bottom-right. Session colour coding: Practice/Track Day green, Hotlap blue, Qualifying yellow, Race red, Drift orange — applied to panel border/hairlines/labels. Data sources are literally `content/cars/…/skins/…/preview.jpg` and `content/tracks/…/ui/…/outline.png`.
   - **iCorsa mod**: loading screen with track map + track info + progress bar (iRacing-styled); its session/garage screens are images 05–08 (§2.3).

### 1.3 [ACC] — no dashboard
Track/car/session are chosen in menus (`START SESSION` button, circuit card with `LENGTH 5891 m`, `CORNERS 18`, `REAL RECORD 01:56.637`, `PERSONAL BEST LAP`, `WEATHER & TRACK CONDITIONS: CLEAR / OPTIMUM`); loading is a plain transition into the pit/garage session screen. Do not invent an ACC loading table.

---

## 2. Pause menu + pit/session menu

### 2.1 [Vanilla] PC — two different menus (exact labels)
**A. Pit menu** (on load / return to pits; car visible in pit box, menu is a **left icon rail**, x ~1–6%, icons stacked y ~8–60% `est.`, ~48px square dark translucent cells, white line icons, tooltip on hover): steering-wheel **Drive** (top, click to take control — the single most-missed step for new players), **Setup** (wrench; opens setup tabs GEARS/TYRES/FUEL/ELECTRONICS + Setup I/O + Car Status panel), **Session/standings**, **Replay**, **Exit/Quit**. Right edge has the apps rail (G Meter, Laps, Leaderboard, Photo Mode, Tyres, Settings…) when apps are enabled. `Esc` = pause menu, `Ctrl+O` = restart/return to session menu, `Ctrl+R` = replay, `Ctrl+H` = hide apps.
**B. ESC pause menu** (mid-drive; centred semi-transparent dark overlay over frozen car/track, logo above menu): vertical text list, exact labels observed: **`Resume` / `Back to pits` / `Restart Session` / `Replay` / `Exit`**. Box ~x 40–60%, y 35–65% `est.`; rows ~4.5% h, white text, highlighted row lighter/red `est.`. No Options/Settings entry in vanilla PC pause (settings live in launcher) — a key exact-clone detail.
**C. [Vanilla console port] `GAME PAUSED`** — different, fuller grid (do not use for PC clone, useful as button inventory): header `GAME PAUSED`, logo + session type (`Practice`) top-left, 8 large tiles **`DRIVE` / `PITS` / `RESTART` / `SKIP SESSION` / `SESSION` / `SETUP` / `REPLAY` / `QUIT`** overlaid centre (2 rows × 4, each ~16%×9% `est.`), footer controller prompts `SELECT`, `CONTROLS`, `ADJUST COCKPIT VIEW`.

### 2.2 [ACC] — top-bar pause (exact labels, variants by mode/platform)
Frozen cockpit/pit view, dark gradient top band y 0–14% `est.`:
- Logo top-left x 2–14%; below it player chip: position number + name + car # (e.g. `1 M. Calamia`, `#133 Mercedes-AMG`).
- **Menu row** y ~4–9%, caps white ~20–24px, selected = red underline/fill `est.`: **`CONTINUE` · `TIMETABLES` · `SETUP` · `REPLAY` · `OPTIONS` · `SKIP SESSION` · `RESTART` · `QUIT`** (qualifying/weekend). Free-practice variant drops `SKIP SESSION`: `CONTINUE · TIMETABLES · SETUP · REPLAY · OPTIONS · RESTART · QUIT`. Console/other variant: `DRIVE · RETURN TO GARAGE · REPLAY · OPTIONS · VIEW SETTINGS · SAVE · RESTART · QUIT` — `SAVE` only in supported single-player races (resume via Saved Games / Resume Weekend); online cannot pause/save.
- **Left leaderboard** x 2–30%, y 16–85% `est.`: rows `pos, initial. surname, #car, best time` (e.g. `R. Marciello #46 01:58.797`), player row highlighted.
- **Centre**: white track-outline map x 38–62%, y 20–55% `est.` with driver dots, red dot = player.
- **Top-right session block** x 78–97%: time remaining (`02:47`), session (`Qualifying 2` / `FREE PRACTICE`), air/track temp (`30C`/`37C`, or `22°C`), wind. Bottom = live cockpit/wheel, not a panel.

### 2.3 [CM/CSP] session screen (iCorsa mod, images 05–07 — upper-bound reference)
Top bar y 0–13%: session info left (date/time, `PRACTICE`), **green `Drive` button x 37–63%, y 1.5–7%** (sampled `#45A331`), car/track right (`Alpine A110 GT4 2020`, `Mosport 2023`, outline thumb). Garage (img 06): full-screen panel x 1.5–98.5%, y 6–93%, sampled bg `#25242A`–`#2F2F39`, tabs `TYRES / AERO / …` top-left, per-corner blocks (`LEFT FRONT Pressure 18 psi`…), right rail x 79–97% with car preview, `File actions`, `My Setups`, `Export`/`Save`, red `Failed Tech` scrutineering box, footer `Revert` / `Discard` / blue **`✓ Done`** bottom-right. Settings modal (img 05): centred x 25–75%, y 12–90%, `CAR CLASSES` colour dots, blue `✓ Done`. Replay/drive bar (img 07): bottom strip y 84–99% split into driver chip / `LAP · PLAYBACK · CAMERA` transport / standings. Stock CSP also adds an optional apps desktop in pause menu. `Home` restores original AC menu in iCorsa.

---

## 3. Session / results screens

### 3.1 [Vanilla]
No podium, no splash. End of session → standings in the pit/session screen (same left-rail shell as §2.1A) and, in weekend mode, advance to next session's loading screen (§1.1). Hotlap/practice end shows a small centred pop-up over the launcher summary: title `Hotlap`, `best lap 01:32.515`, `4 laps`, `theoretical best 01:32.061` `est. layout`. Server-side session config that drives flow: `[PRACTICE]/[QUALIFY] TIME` (min), `[RACE] LAPS/TIME + WAIT_TIME`, `LOOP_MODE`, `RACE_OVER_TIME=180`s for others to finish, `QUALIFY_MAX_WAIT_PERC=120`; admin `/next_session`, `/restart_session`.

### 3.2 [ACC] results — three stacked layers
1. **Live end-of-session**: chequered flag → cooldown lap (drive it, or `ESC` to skip) → live leaderboard overlay + **`MAX WAIT TIME 02:31`** countdown while others finish → `THE SESSION HAS ENDED`.
2. **Results splash / `YOU FINISHED 2ND`** (also `3RD`): dark screen, huge white caps headline centre-top y ~10–18% `est.`; **three car cards** below — player car centre/enlarged (x ~36–64%), P1/P3-or-neighbours flanking lower/smaller (x ~8–34% and 66–92%) `est.`, each with driver name caps, car #, lap-time stats, positions-gained note. This is a *classification* splash, distinct from the 3D podium.
3. **Full classification table**: header = session/track; columns observed: **Pos · Driver (initial. surname) · Team · Car model · # · Laps · Interval/Gap** (winner = total time e.g. `3:00:44.966`, others `+gap` or `+1 lap`); qualifying variant = Pos · Driver · # · Best lap · Gap (`+0.063`). Rows ~3.2% h `est.`, 20 rows fit y 18–88%, player row highlighted, class/cup chip where multiclass. Server result-file classification (same data, for column completeness): `Pos, Driver(s)+team, Car, Class, #, Laps, Best lap (session fastest bold), Total, Gap`, penalties as sub-rows (`Stop & go 30 s · pit speeding`, `+130 s · cutting`).
4. **Career variant**: `CAREER EVENT - RESULTS` panel right-of-centre over slow-cruising car, leaderboard left; fields `Session Result: P.1` (or `P 3`), `Session medal: GOLD`, bonus-points lines. Then podium (if top-3), then qualifying+race leaderboard screens, then replay/menu.

### 3.3 [ACC] podium (exact composition)
Full 3D scene, no table: **P1 centre on tallest plinth, P2 left, P3 right** (viewer perspective), each driver avatar in full suit+helmet beside/behind their GT3 car, cars angled nose-out, plinths labelled `1`/`2`/`3`. Backdrop: crowd, pit building, `GT WORLD CHALLENGE` gantry/signage, inflatable Pirelli arch, falling confetti. Only footer UI: `INFO  PRESS ESC OR PAUSE KEY TO END SESSION` (variant without `INFO`) bottom-centre ~y 92%, small white caps. Podium plays only if player finishes top-3 (race sessions); ESC/pause ends it → results/menu. Camera is a slow cinematic orbit/pan, not user-controlled `est.`.

---

## 4. Session-end flow (state machine)
```
[Vanilla]  Go!/Start Engine → loading (§1.1, car #n/total) → pit menu ─Drive→ session
           Esc → Resume/Back to pits/Restart Session/Replay/Exit
           session timer/laps end → standings (pit shell) → [weekend: next loading] / Exit → launcher
[CM/CSP]   Go! → Waiting... (Skip/Hide/Cancel) → CSP/RevScreen loading → pit/session screen
           load fail → "Race Cancelled" dialog → back to CM
[ACC]      START SESSION → pit/garage → formation/pre-race wait → session
           Esc → CONTINUE/TIMETABLES/SETUP/REPLAY/OPTIONS/[SKIP SESSION]/RESTART/QUIT (+SAVE sp)
           finish → cooldown lap or ESC → MAX WAIT TIME + live leaderboard
           → THE SESSION HAS ENDED → YOU FINISHED nTH splash → full classification
           → [top-3: podium, ESC to end] → [career: medal/bonus] → next session / main menu
```

## 5. Palette & type
| Token | Hex | Where |
|---|---|---|
| Panel near-black | `#16151B`–`#221620` sampled (RevScreen), `#25242A`–`#2F2F39` sampled (iCorsa) | loading/session panels |
| Outline-card grey | `#323234` sampled | RevScreen right rail |
| Text primary / secondary | `#FFFFFF` / `#9A9A9A`–`#B5B5B5` | all |
| Kunos/ACC red accent | `#E10600` family `est.` (selected, logo, race-session colour) | vanilla/ACC/RevScreen-race |
| Session colours (RevScreen) | green practice, blue hotlap, yellow quali, red race, orange drift `est. hues` | border/hairlines |
| Drive green / Done blue (iCorsa) | `#45A331` sampled / `#1E88E5`-family `est.` | primary buttons |
| Hairlines/dividers | `#2A2A30`–`#3A3A3A` `est.` | rows, cards |

Type: humanist sans throughout. [CM/CSP] literally depends on **Segoe UI + Verdana** (CSP refuses to start without them; AC log also creates Consolas + Orbitron for HUD numerals) — do not bundle; use `Inter, Roboto, system-ui`. [Vanilla] loading/pause: light/regular, sentence-or-title case, car name ~34–44px, labels 13–16px, poor >1080p scaling (fix with clamp). [ACC]: bold, slightly condensed, **all-caps** menu/headlines (`CONTINUE`, `YOU FINISHED 2ND`) ~20–24px menu / 56–80px splash `est.`, tabular numerals for times (`01:58.797`), letter-spacing ~0.02–0.05em.

## Sources
- RevScreen (CM/CSP loading, session colours, preview/outline paths): https://www.overtake.gg/downloads/revscreen-%E2%80%93-dynamic-loading-screen-for-assetto-corsa.83498/
- iCorsa (CM/CSP session/garage/loading): https://www.overtake.gg/downloads/icorsa-iracing-style-hud-black-box-menus.90082/
- CM Waiting dialog: https://www.facebook.com/groups/1410843649241929/permalink/4464523533873910/
- Vanilla loading labels (`LOADING COMPLETE` 95%, car/track): https://www.instagram.com/p/DN3pGm76mBa/ ; `Abarth 500 EsseEsse '08 (car #3/6)`, Yas Marina outline: https://www.facebook.com/masumi.nagamine.1/posts/pfbid02RUcYW28H5Tbz4nezZEcg8ubMJ9fvCd4qXg24PvHqTt2TRGsFk1FLkUDEDbSrYkbsl
- Vanilla ESC pause (`Resume/Back to pits/Restart Session/Replay/Exit`): https://www.facebook.com/eduardo.souza.edu.2025/posts/pfbid0365yhfQ6VAn6sNVEGpEKk5nYqTSsvYAhP96AeeQvzzpE2TRsg1yg3GpvgYpC8i4rql
- Vanilla console `GAME PAUSED` 8 tiles: https://www.instagram.com/reel/DXUJW6eRIHt/ and https://www.facebook.com/stephen.pagano.52/posts/pfbid0hGubA1B4CGJJhtRXDkc2vasKqHZG7HnarEPd2yQQj61jUhwXR1njD35ic9mbtSDQl
- Vanilla pit menu / Esc / wheel icon: https://manual.drivex-sim.com/en/assetto-corsa-information/ ; keys: https://keybindr.app/templates/assetto-corsa
- ACC pause top-bar + leaderboard/map/session block: https://www.facebook.com/permalink.php?story_fbid=pfbid02w4QKsFmvhw3Arr5qiuK7FkA6rYpyPbc8iqPQ7J5DVRhBxuKQGJ5YF9d7fc5FvXRel&id=100093689564566 and https://www.facebook.com/groups/424546045940646/permalink/1410795953982312/ ; SAVE variant: https://www.facebook.com/mike.swank.9028/posts/pfbid02xVsQE7fenogRspRrXKHqGsRRjEyWsTMropeQiB83jBmvxbaWLoUMahvhuz96LCKjl
- ACC results/podium/`MAX WAIT TIME`: https://www.instagram.com/p/DdO3TGcEe-n/ ; `YOU FINISHED 2ND/3RD`: https://www.facebook.com/groups/SimRacerIndonesia/permalink/3307496002766456/ ; `THE SESSION HAS ENDED`: https://www.facebook.com/groups/1183684355314108/permalink/2578168335865696/ ; podium footer: https://www.facebook.com/groups/mozaracing/permalink/1577114240821321/ ; career results: https://www.instagram.com/reel/DGgdJvCtwQi/
- ACC end-of-race sequence (cooldown/ESC/leaderboard/summary, podium top-3): https://joinkult.gg/games/assetto-corsa-competizione/patches/assetto-corsa-competizione-launches-today-on-steam-ee3e0ea7
- Classification columns: https://wiki.assettohosting.com/assetto-corsa-competizione/results/
- Session config/flow: https://help.freakhosting.com/games/assetto-corsa/configuring-practice-qualifying-and-race-sessions ; ACC overtime: https://zap-hosting.com/en/help/articles/assetto-corsa-competizione-server-configuration
- Fonts (Segoe UI/Verdana dependency): https://github.com/Hy4ri/content-manager-linux

## Replicate in WEB-AC:
1. **Loading (default = vanilla-exact):** full-bleed darkened track backdrop; top-left car name 40px/300 white + spec line 15px `#9A9A9A` + track name 26px + white outline SVG (~150×110px, red start dot); bottom-left status `CarName (car #n/total)` cycling real asset names, bottom hairline progress bar (3px, `#E10600` fill on `rgba(255,255,255,.15)`) + `%`/`LOADING COMPLETE`; no tips/cancel/continue. Optional labelled "enhanced" RevScreen variant: left panel 33.5% `#16151B`, session-colour border, conditions rows + opponent thumbnails, right rail outline/preview cards at x 79.5–97.5%.
2. **Pause (vanilla PC):** `Esc` freezes sim, centred translucent panel with exactly `Resume / Back to pits / Restart Session / Replay / Exit`, ↑↓+Enter+Esc, mouse hover; no Options. Pit state = left icon rail (Drive wheel first) over pit-box scene. If an ACC-style mode is ever added, use its top-bar inventory (`CONTINUE·TIMETABLES·SETUP·REPLAY·OPTIONS·SKIP SESSION·RESTART·QUIT`) + left leaderboard + centre outline + top-right session block — never mix the two inventories.
3. **Results:** vanilla = standings inside pit shell + hotlap pop-up (best/theoretical/laps). ACC-style splash (labelled): `YOU FINISHED nTH` 64px bold caps, player car card centre 28% wide flanked by neighbours, then full table `Pos·Driver·Team·Car·#·Laps·Gap/Total` (quali: `Best·Gap`), player row red-tinted, fastest lap bold, penalties as sub-rows.
4. **Podium (ACC-style, top-3 only):** reuse Three.js scene — P1 centre tallest, P2 left, P3 right, driver figures + cars + confetti particles, gantry backdrop with original signage, footer `PRESS ESC TO END SESSION`, slow auto-orbit; skip cleanly for P4+.
5. **Flow:** implement §4 state machine literally, incl. cooldown-or-ESC, `MAX WAIT TIME` countdown with live leaderboard, `THE SESSION HAS ENDED`, weekend auto-advance through loading, and load-failure return-to-menu with error dialog (CM `Race Cancelled` analogue).
6. **Tokens/type:** `--panel:#1A1A20; --text:#FFF; --muted:#9A9A9A; --red:#E10600; --line:#2E2E34;` font `Inter,system-ui` (tabular-nums for times), square corners, clamp() scaling; original logo/signage only — screenshots stay in `recon/` as reference.
