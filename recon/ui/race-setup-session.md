# Assetto Corsa — Race Setup / Session Screens (R1-4)

Reference only. Scope: original *Assetto Corsa* (2014, Steam app 244210) quick race + race weekend setup, opponents, laps, weather/time, loading screen. **Three different UIs get conflated online — keep them apart:**

1. **Vanilla Kunos launcher** (PC): the stock menu. Sparse, dark, photo background.
2. **Content Manager (CM)** (community launcher, acstuff): what most current screenshots/guides show; same underlying `race.ini` options/ranges as vanilla, denser form UI. Not official Kunos software [1][2].
3. **ACC / AC EVO / console AC**: different menus (EVO adds rain, dynamic weather, warm-up, pit-stop rules). Cited only as contrast; do not copy ranges blindly.

Steam confirms the mode set in one line: "quick races, custom championships, race weekends including free practice session, qualifying session and race" [3]. MobyGames: solo quick race + race weekend (free practice, qualifying, race), editable solo/multiplayer races, grid size = pit boxes of the circuit [4].

## Images in this recon

| File | What it actually is |
|---|---|
| `../images/ui/race-setup-steam-gameplay-1.jpg`, `-2.jpg` | Official Steam screenshots (gameplay, **not** setup UI) — palette/lighting reference only [1] |
| `../images/ui/race-setup-loading-revscreen-race.jpg` | RevScreen **mod** loading screen, Race variant [5] |
| `../images/ui/race-setup-loading-revscreen-qualifying.jpg` | RevScreen mod, Qualifying/weekend variant [5] |
| `../images/ui/race-setup-loading-revscreen-practice.jpg` | RevScreen mod, Practice variant [5] |
| `../images/ui/race-setup-loading-revscreen-trackday.jpg` | RevScreen mod, Track Day variant [5] |

Gap (recorded, not faked): no clean, directly-downloadable vanilla-launcher or CM Quick Drive screenshot was found via search/fetch in this pass — CM/vanilla layout below is from textual guides + the one described CM screenshot in [6] (Alfa Giulietta Trofeo @ Silverstone GP, weather "Clear Winter", 26.1 °C, opponents strength 96.7%, aggression 61.0%, 18 opponents, starting last). Colours marked *(est.)* are sampled from memory of the UI / Steam shots, not pixel-measured from a setup capture.

## 1. Vanilla launcher — layout / colour / type

- **Canvas**: full-window, photographic car/track background darkened by a black gradient/vignette; UI floats on top, no card chrome. Reviewers call console/vanilla menus "pretty bare" vs rivals [7] — that sparseness is the look.
- **Palette** *(est.)*: near-black charcoal `#141414`–`#1E1E1E` panels at ~70–85% opacity, white `#FFFFFF` primary text, mid-grey `#9A9A9A` secondary/labels, Kunos red accent `#E10600`-family (logo, selected state, start/engine affordance). No blue/teal anywhere.
- **Typography**: condensed grotesque, all-caps section labels with wide letter-spacing; large light-weight numerals for values (laps, %, clock). Left-aligned labels, values right-aligned in each row.
- **Structure (Drive flow)**: top icon row (Drive / Career / … / Options) → mode list (Practice, Hotlap, Quick Race/Race, Race Weekend, Time Attack, Drift, Drag…) → car select (brand logo → car list → skin) → track select (preview + layout outline) → conditions/assists panel → big **Start Engine** icon top-right to launch [8]. Selecting car/track is a separate full-screen picker, not inline dropdowns.
- **Behaviour**: every change is immediate, no Apply; last-used car/track/conditions persist between launches; Start is always reachable once car+track chosen. After loading, player spawns in pit box (practice/weekend) or on grid (quick race) and clicks the steering-wheel icon top-left to take control [8].

## 2. Content Manager Quick Drive — layout / colour / type (the de-facto modern setup screen)

- **Canvas**: windowed desktop app, not fullscreen game. Top tab bar: **Drive / Content / Settings** (+ online under Drive) [2][9]. Drive → Quick Drive is the setup page.
- **Palette**: light theme default historically — off-white `#F5F5F5` *(est.)* background, white cards, dark grey `#333333` text, blue hyperlink/accent `#2B7CD3` *(est.)*; widely-used dark theme flips to `#1F1F1F`/`#2A2A2A` surfaces, `#E8E8E8` text, same blue accent, green **Go!** button bottom-right [9][10]. Sliders are thin tracks with a small round thumb; numeric value sits right of the slider (e.g. `96.7%`) [6].
- **Typography**: Segoe UI / system sans, sentence-case labels, small (~12–13 px) dense form text, bold car/track names over preview images. Nothing all-caps except mode names in dropdowns.
- **Structure**: two large preview cards side by side at top — **car (left, with skin/livery strip) / track (right, layout outline thumbnails beneath)**; click either card to open its picker (filter/search box + list/grid, OK to confirm) [10]. Below: mode selector (Practice / Hotlap / Race / Race Weekend / Track Day / Drift / Time Attack…) and, contextually per mode, rows for laps/session lengths, opponents (count, strength, aggression, variation, starting position, opponent car grid), weather, time of day, temperature, track grip, assists, penalties. **Go!** bottom-right launches straight to loading [9][10].
- **Behaviour**: rows appear/disappear by mode (opponents only in Race/Weekend/Track Day; laps only in Race/Weekend). Opponent count is capped live by the layout's pit boxes − 1; layouts with no AI line can't host opponents [11]. Presets for the whole Quick Drive setup can be saved/recalled. Closing/reopening restores last setup.

## 3. All setup options, values, defaults

Ranges below are vanilla/CM shared (`race.ini` keys/ranges are "the ones AC's own launcher uses") [11] unless marked server/EVO. **Single-player factory defaults are not reliably documented in sources found** — the "Default" column gives documented server defaults where they exist and otherwise `—` (unverified); WEB-AC should pick its own (see final section).

### 3a. Mode & sessions

| Option | Values | Default / notes |
|---|---|---|
| Mode | Practice, Hotlap, Race (quick race), Race Weekend, Track Day, Drift, Time Attack, Drag | Steam lists quick race + race weekend w/ free practice, qualifying, race [3] |
| Quick race length | Laps (slider/stepper; upper bound unverified in sources) | Server default 5 laps [12][13] |
| Practice length (weekend) | Minutes, or skip/unlimited in Practice mode | Weekend: practice may be skipped [11]; server custom-race default 10 min practice [14] |
| Qualifying length (weekend) | Minutes | Server defaults conflict: 10 min [14][15] vs 15 min [12] — treat as ~10–15 |
| Race length (weekend) | Laps | 5 laps server default [13][14] |
| Session order (weekend) | Fixed: Practice → Qualifying → Race; grid from qualifying | [4][16] |
| Wait time before start | Seconds on grid | 60 s server default [14][15] |
| Race over time | Seconds for others to finish after winner | 180 s server default [14] |
| Timed race instead of laps | Server/EVO only (`LAPS=0` + `TIME` minutes, optional extra lap) | Not a vanilla SP quick-race option [16] |

### 3b. Opponents (Race / Race Weekend / Track Day)

| Option | Values | Default / notes |
|---|---|---|
| Opponents count | 0/1 … (layout pit boxes − 1); no AI line ⇒ no opponents | Cap is track-dependent [11]; example screenshot: 18 [6] |
| Opponents strength / AI level | 80–100% per launcher ranges [11]; CM championship data allows 70–100 [17] | Example: 96.7% [6]. Fractional % allowed in CM |
| Strength variation | Per-car level spread below the set strength | Each AI gets own `AI_LEVEL` [11] |
| Opponents aggression | 0–100% | Example: 61.0% [6] |
| Starting position | Last / Random / specific grid slot | [11]; example: last [6] |
| Opponent cars | Same car (other skins) by default; CM race-grid editor allows mixed cars, per-driver name/nationality/strength/aggression/ballast/restrictor | [6][11] |
| Opponent names | From skin `ui_skin.json` or `namesnat.txt` | [11] |

### 3c. Weather / time / track state (vanilla: fixed, no rain, no night)

| Option | Values | Default / notes |
|---|---|---|
| Weather preset | 7: Heavy Fog, Light Fog, Clear, Mid Clear, Light Clouds, Mid Clouds, Heavy Clouds | Fixed for session, not dynamic; no rain/night in vanilla [18][7]. Server default `3_clear` [13]. CM+CSP adds many more (clear→thunderstorm, snow…) — mod only [11] |
| Time of day | 08:00–18:00, 30-min steps (`SUN_ANGLE` −80°…+80°, 16°/hour from 13:00) | [18][11]; server default 14:00 (`SUN_ANGLE=16`) [12] |
| Time speed / progression | 1×–360× | [18] |
| Air temperature | 10–36 °C | [18][11]; example CM screen 26.1 °C [6] |
| Track temperature | Auto (formula from weather) or manual | [11] |
| Track surface / grip preset | Dusty (very slippery, improves fast), Old (bad, won't improve), Slow, Green (clean, improves), Fast (grippy from start), Optimum (perfect, hotlap) | 6 presets [18]; grip rubbers in with laps/cars [4] |
| Wind | Speed min/max km/h, direction ° (CM/server) | [11] |
| Penalties | On/off (cut-track slowdown etc.) | [11] |

### 3d. Assists / realism (set on same flow, presets Gamer / Racer / Pro / Custom [18][4])

| Option | Values |
|---|---|
| ABS, Traction control | Off / Factory / On |
| Stability control | Off, 5–100% |
| Automatic gearbox, auto clutch, throttle blip, ideal racing line | On/off |
| Mechanical damage | Off, 10–100% |
| Tyre wear | 0–3× |
| Fuel use, tyre blankets | On/off / multiplier |
| Slipstream effect | 1–5× |

Source: [18][11]. Assists are chosen from 3 presets or customised in vanilla [8].

## 4. Loading screen

**Vanilla/CSP**: full-bleed blurred track/car backdrop; top-left block = car name (large white) + spec line (tyres model, gears/shifter, bhp, Nm, kg) + brand badge; below it track name + white outline map + length + location; bottom-left small status text cycling loaded assets, e.g. `Abarth 500 EsseEsse '08 (car #3/6)`, `<file>.kn5: calculating rain occlusion` (CSP), with pause/progress glyph; AC logo + percentage / "LOADING COMPLETE" appear near the end (95% example) [19][20][21]. No tips carousel, no session summary table, no cancel button. Loading is per-car sequential — opponent count visibly lengthens it (car #n/total counter).

**RevScreen mod (images saved, visually verified race variant)**: replaces it with a session dashboard — dynamic circuit-matched background photo darkened overall; solid near-black `#111318` *(est.)* panel occupying left ~35% (track name all-caps at top, car name, session/conditions rows, opponent list with tiny car thumbnails, red `#E10600` *(est.)* hairline accents); right column stacked cards: white track outline on dark, car preview with livery, length/conditions text; hairline progress bar along the very bottom. Colour-coded by session (practice green, hotlap blue, qualifying yellow, race red, track day green, drift orange) [5]. Useful as an upper bound for WEB-AC, but it is **not** stock AC.

**Session transition (weekend)**: after practice/qualifying, results/standings screen, then next session loads with same loading screen; player confirms via pit menu (Drive / Setup / Skip Session / Restart / Quit icons over the car in pit box).

## 5. Behaviour summary

- Setup is a **form, not a wizard** (CM) / **hub-and-picker** (vanilla): car, track, mode, conditions editable in any order, one launch button.
- Constraints are enforced live and silently: opponent cap follows pit boxes, AI rows vanish without an AI line, session rows swap by mode.
- Everything persists: relaunching returns to the exact last setup.
- Quick race = grid start immediately; weekend = pit-box start each session, qualifying sets grid.
- No weather dynamics, night, rain, mandatory pit stops, or timed races in vanilla SP — those are CSP/server/EVO additions.

## Sources

[1] https://simrev.com/news/assetto-corsa-content-manager-beginner-guide-2026
[2] https://arcmitecollective.com/guide/content-manager
[3] https://store.steampowered.com/sale/AssettoCorsaFranchiseShowcase
[4] https://www.mobygames.com/game/70429/assetto-corsa/
[5] https://www.overtake.gg/downloads/revscreen-%E2%80%93-dynamic-loading-screen-for-assetto-corsa.83498/
[6] https://www.facebook.com/groups/1834817596768209/permalink/3901913226725292/
[7] https://www.vicentsegona.com/articles/assetto-corsa-review-and-gameplay-update-114-makes-the-best-racing-sim-on-consoles-even-better
[8] https://manual.drivex-sim.com/en/assetto-corsa-information/
[9] https://mapcreator.com.au/help/install
[10] https://www.drivearth.com/guides/assetto-corsa-ai-pits-replays
[11] https://github.com/zelbrad/assettolauncher/blob/HEAD/README.md
[12] https://zap-hosting.com/en/help/articles/assettocorsa-configure-your-server
[13] https://bulletserv.com/en/tools/assetto-corsa-server-settings
[14] https://wiki.assettohosting.com/assetto-corsa/custom-races/
[15] https://help.freakhosting.com/games/assetto-corsa/configuring-practice-qualifying-and-race-sessions
[16] https://connecthosting.net/blog/assetto-corsa-league-race-weekend-setup
[17] https://www.overtake.gg/threads/acfl-2020-f1-championship.180478/
[18] https://www.gtplanet.net/forum/threads/assetto-corsa-what-to-expect.348416/
[19] https://www.facebook.com/groups/1410843649241929/permalink/4523923181267278/
[20] https://www.instagram.com/p/DN3pGm76mBa/
[21] https://www.facebook.com/groups/1410843649241929/permalink/4393277257665205/

Failed/slow: direct fetch of GTPlanet, assettolauncher.net and Turnkey CM guide hit a 429 and were not retried; facts above use their search-result text. No vanilla/CM setup screenshot downloadable in this pass (see gap note).

## Replicate in WEB-AC:

- One setup screen, CM-shaped: top tabs (Drive/Content/Settings), two big preview cards (car left + skin strip, track right + layout outlines), click-to-open pickers with search; below, mode selector (Practice/Hotlap/Race/Race Weekend) with contextual rows; green **Go!** bottom-right. Dark theme: `#1F1F1F` bg, `#2A2A2A` cards, `#E8E8E8` text, `#9A9A9A` labels, red `#E10600` for selected/brand, blue `#2B7CD3` links/sliders; system sans, sentence-case dense labels, bold names on cards. Vanilla alternative skin: photo bg + translucent charcoal panels + all-caps labels + Start Engine top-right.
- Options exactly as §3: laps stepper; weekend practice (min/skip) + qualifying (min) + race (laps); opponents 0…pitBoxes−1 with strength 80–100% (allow 70–100, 0.1 steps), variation, aggression 0–100%, starting position Last/Random/slot; weather 7 presets (fog→heavy clouds, no rain), time 08:00–18:00 in 30-min steps + time speed, air temp 10–36 °C, grip Dusty/Old/Slow/Green/Fast/Optimum; assists presets Gamer/Racer/Pro/Custom.
- Suggested WEB-AC defaults (SP defaults unverified): Race, 5 laps, opponents = min(11, pitBoxes−1), strength 90%, aggression 50%, start last, Mid Clear, 14:00, 22 °C, Fast grip; Weekend: practice 10 min, qualifying 10 min, race 5 laps.
- Live constraint behaviour: cap opponents by pit boxes, hide AI rows if no AI line, swap session rows by mode, persist last setup.
- Loading screen: full-bleed blurred track backdrop; top-left car name + spec line (bhp/Nm/kg/gears), track name + white outline + length/location; bottom-left `CarName (car #n/total)` status + thin progress bar + %; AC-style logo; then pit-box/grid spawn with steering-wheel Drive prompt. Optionally borrow RevScreen's session summary (grid + conditions) as an enhanced variant, labelled as such.
