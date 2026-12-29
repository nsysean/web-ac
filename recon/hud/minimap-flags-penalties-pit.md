# WEB-AC recon R2-10 — Minimap / track map + flags / penalty / pit messages / start lights

Scope: original **Assetto Corsa (2014, Kunos)** first; CSP/Lua HUD mods second (what players actually run today); ACC/EVO only where explicitly labelled — do not copy their systems into vanilla AC. Reference only, no assets to ship.

Images: `../images/hud/minimap-*.jpg` (7, see `sources-minimap-flags-penalties-pit.json`). Steam shots are mostly clean beauty shots (HUD hidden) — palette/track context; MET Overlay shots show actual map/flags/radar widgets + full HUD. Failed downloads (recorded, moved on): OverTake Grasscutters `map.webp`/`flags.webp`/`notices.webp` and RSG screenshot `.webp` URLs returned HTTP 404 on direct fetch (page text still cited).

## 1. Vanilla AC HUD architecture (context for all widgets)

- Steam feature list literally names: **Flags, Penalties**, and apps incl. **Track map, Rankings, Lap time, Gear/rpm indicator, Pit stop presets, Chat, Real time** [1]. I.e. minimap/flags are *apps*, not fixed chrome.
- Apps are toggled from a right-edge app bar (hover mouse to right edge), dragged anywhere, position remembered per app; MET Overlay docs describe same model for Python apps: “12 windows, each switchable from the app bar – Assetto Corsa remembers your choice and position” [2]. Default placements cluster at edges/corners, centre kept clear.
- Visual language (vanilla + most mods): dark semi-transparent rectangular panels (`rgba(0,0,0,~0.45–0.65)`), thin/no border, small radius, white/light-grey sans (Arial-like, tabular numerals), uppercase micro-labels, colour only for state (green/yellow/red/blue). RSG: “dark semi-transparent panels with yellow accents”, opacity adjustable to 0% [3]. Grasscutters: Normal = panel, Floating = no panel + big numbers [4].
- Typography scale at 1080p (approx, from screenshots): labels 11–13px uppercase tracked, values 16–28px, big gear/flag titles 40–72px. Text has subtle shadow/outline so it survives bright sky/kerbs.
- Nothing is centred except transient race-control/start elements (lights, penalty banner, flag flash) — those must interrupt.

## 2. Minimap / track map

### Layout & rendering
- Vanilla **Track map app**: small square-ish panel (default ~200–280px at 1080p), whole-circuit outline as a single light stroke (white/pale grey, ~2–4px) on dark translucent panel; no terrain, no road width, no labels except start/finish tick. North-up/fixed orientation (does not rotate with heading). Cars = small filled dots/circles on the line; player dot distinguished (brighter/larger, commonly red/white in vanilla-style maps); opponents plain white/grey dots. No names/gaps in vanilla.
- Modern CSP minimaps (reference for WEB-AC polish, label as mod): Grasscutters — whole track + every car, “your car in blue with your position and name; the leader in white; cars ahead/behind with their gap; chequered finish line, direction arrow, sector marks and yellow-flag sections; track rotates to fill the window, pit lane drawn, short trail behind your car; size up to 1.50x” [4]. RSG — “clean GPS-style road line, dark or light, round or square” [3]. MET — “track map with all cars in class colours – you pulse red, team mates marked; if track has no map, overlay records it itself” [2]. LapAlly map: crashed cars flash yellow during yellow; lapped = blue highlight, lapping you = red [5].
- Data source concept: pre-authored outline per track/layout (AC ships `map.png` + `data/map.ini` as a matched pair [25]; projection `mapX=(x+offsetX)/scaleFactor`, `mapY=(z+offsetZ)/scaleFactor` [26]) vs. generated from AI line (Track Map Display Extended: three widgets — Mini like original, Full whole track, Progress bar; thickness/colours/pit/finish/sectors/DRS configurable [27]). WEB-AC: derive polyline from track spline, normalise to panel with padding, preserve aspect; store scale/offset equivalents.

### Behaviour
- Update every frame (dots slide smoothly; no interpolation artefacts needed at 60Hz). Dot = car centre projected to spline (x,z → map x,y).
- Player dot on top (z-order last), slightly larger + ring/pulse so findable in a pack. Leader/opponent dots smaller, semi-transparent when overlapping.
- Pit lane: vanilla map generally shows main loop only (pit cars appear on/near main straight); mods draw pit lane as thinner parallel line and dots follow it. Sector boundaries: mods only (ticks at S1/S2/S3 splits).
- Yellow sector: mods tint that arc of the outline yellow (Grasscutters/MyHud “track map with yellow flag indicators” [4][6]) — high-value, cheap to replicate.
- Hide/fade: app can be closed entirely; no auto-hide in vanilla. In VR/triples players move it inward — WEB-AC should allow drag + scale + opacity, persist in localStorage.

### Colours (recommended tokens, matching refs)
| Element | Colour |
|---|---|
| Panel | black 45–60% alpha |
| Track stroke | `#E8E8E8` / white, 3px, round joins |
| Pit lane stroke | `#9A9A9A`, 2px |
| Player dot | blue `#2E7CF6` (mod convention) or red — pick one, ring white |
| Leader dot | white |
| Opponent dot | `#CFCFCF` 80% |
| Lapped / lapping | blue / red tint |
| Yellow sector arc | `#FFD400` |
| Start/finish | chequered tick / white perpendicular tick |

## 3. Flags

Vanilla AC exposes a single current flag state (shared-memory `flag` enum: none/green/yellow/blue/white/chequered/penalty/black/meatball in telemetry terms; RacePulse lists “green, yellow, blue, white, black, the meatball, and checkered” from AC data [7]). Display: flag icon/banner appears top area (commonly top-centre/upper-left depending on app placement) only while active — no persistent flag widget when green/clear in vanilla. Mods make it big + animated + titled (MET: “blue, yellow, black and white, chequered, penalty and final lap – shown big and animated” [2]; Grasscutters floating: “big flag and title in the flag colour”, with sector of incident [4]).

| Flag | Meaning / trigger | HUD treatment |
|---|---|---|
| Green | Track clear / end of caution / race start | Brief flash then disappears (mods); vanilla mostly implicit |
| Yellow (single) | Incident/slow/stopped car ahead in sector | Yellow flag icon + “YELLOW FLAG” (+ sector in mods); map arc tinted |
| Double yellow | Serious incident / marshals on track (mod/race-control; RSG generates for crashes/spins ahead [3]) | Two yellows / stronger flash |
| Blue | Faster car lapping you / approaching from behind; also out-lap warning. Porsche Esports AC regs: “shown on out lap or when being lapped, let driver pass safely” [8]. RSG: only “when you're really being lapped” [3] | Blue flag icon, persistent while lapping car within threshold; beep in mods |
| White | Slow car ahead (RaceControl: “informational, such as a slower car” [9]) | White flag icon |
| Black-and-white diagonal | Warning: track limits/contact/off racing surface — “slow down to give back advantage as instructed” [8]; RSG same for limits/contact [3] | Half-black/half-white diagonal flag + warning text |
| Black | Disqualification / return to pits [8] | Black flag + penalty text; controls/session consequences per server |
| Meatball (black + orange disc) | Mechanical failure / damage — return to pits (RSG lists mechanical failure [3]) | Black flag w/ orange circle |
| Red | Session stopped (race-control/mods; vanilla AC rarely) [9] | Full red banner |
| Chequered | Finish | Chequered flag + “FINISH”/results; final-lap notice precedes it in mods |
| Slippery surface (red/yellow stripes) | Mod-generated (RSG [3]) | Striped flag — optional |

Priority when several apply (RaceControl model): HUD resolves competing signals, most important visible; message text accompanies flag, read target not colour alone [9]. Suggested priority: red > black/meatball > chequered > yellow > blue > white > green. Blue must not mask a yellow ahead.

Timing/feel: appear instantly (≤1 frame after state change), small scale/flash-in (~150–250ms) in mods, no fade-out delay for yellow/blue (clear = gone), green/chequered linger 2–4s. Sound cue optional (Grasscutters: distinct sounds for blue, penalty/black, last lap, race-control [4]) — mute by default in WEB-AC, respect autoplay rules.

## 4. Penalties & race-control messages

### Vanilla AC behaviour (the important part)
- **Practice/qualifying cut:** lap invalidated (lap time shown invalid/red in timing apps; “CUT DETECTED in practice and qualifying” [3]); no slow-down. Must complete a clean lap.
- **Race cut (penalties on):** slow-down penalty — banner top-left/top-centre area, e.g. “Slow down” / penalty countdown; driver must lift/slow (historically throttle cut / must drop to low speed, reported ~35 km/h or wait without accelerating) before crossing start/finish, else **black flag** [10]. Early version: fixed 5s throttle cut, ignore → teleport to pits + DQ [11]; later: non-fixed duration scaled to advantage, serve by slowing before lap line [10]. A 2026 clip summary: “slow down penalty top-left, initially 5s, increased to 18s” as excursion continued — i.e. timer grows while still gaining/off-track [12]. Exact numbers are server/version dependent — WEB-AC should implement the *shape*, not claim Kunos constants.
- **Cut definition (community/PLP app using AC detection):** ≥3 wheels off track surface; only >50 km/h; not registered if off >1.3s or slowed to <90% of exit speed before rejoin (accident forgiveness); 3 warnings then drive-through on 4th, 3 laps to serve [13]. This is the de-facto league model and a good WEB-AC default.
- **Jump start / wrong way / ignoring penalty:** black flag → DQ/teleport to pits, controls locked in some configs. Wrong-way: CSP server option `MAX_METERS_WRONG_WAY=100` before penalty [14].
- **ACC contrast (do not import silently):** gain-based, 3 warnings → drive-through, unserved at finish +30s, repeats → 20/30s stop-and-go [15]. AC EVO 0.5: gain evaluated, 500m to give back time, then warning/time/DT/SG/DSQ by remaining gain, with give-back widget [16]. The EVO give-back meter is however an excellent UX pattern to borrow.

### Message presentation
- Short imperative banner, not paragraph: `SLOW DOWN`, `CUT DETECTED — LAP INVALID`, `TRACK LIMITS WARNING 2/3`, `DRIVE THROUGH PENALTY — SERVE WITHIN 3 LAPS`, `BLACK FLAG`, `WRONG WAY`, `FINAL LAP`, `CHEQUERED FLAG`.
- Position: top-centre below start lights (mods/notices queue configurable [4]) or top-left (vanilla slow-down observed top-left [12]). WEB-AC: top-centre stack, max 2, newest on top, penalty pinned until served.
- Style: dark panel or flag-colour fill, white bold uppercase sans, coloured left bar/icon; countdown numerals tabular, turn red under 5s / final lap to serve. Notices queue with duration per type (info 3s, warning 5s, penalty persistent) [4].
- Race-control free text (server/admin): separate smaller line under banner with INFO/WARNING/CRITICAL importance [9]; never overwrite penalty countdown.

## 5. Pit lane / pit messages

- **Limiter:** vanilla AC *forces* pit speed limit on entering pit lane surface — default **80 km/h** (CSP docs: `SPEED_KMH=80 ; default is 80`, can disable forced limiter; speeding penalty configurable drive-through or teleport-to-pits with locked controls, 3 laps to serve, stricter second offence 30s lock) [14]. AssettoHosting: “by default AC forces a speed limit (usually 80km/h) as soon as you enter pit lane” [17]. So no manual limiter button needed in vanilla; car simply won't exceed limit in lane (throttle cut feel). Must already be ≤80 before the line in league/Real-Penalty setups or penalty applies [18].
- **HUD:** vanilla shows little beyond speedo; mods add explicit strip: `PIT LIMITER` + speed vs limit (RSG warning light for pit limiter [3]; Lumi pit assistant: distance to pit entry, current speed, pit limit, safe-speed indicator [19]; iCorsa: pit speed limit + pit summary widgets [20]). Colour: amber/yellow strip while in lane, green when under, red flashing if over (where manual).
- **Pit stop flow messages:** pit menu (presets app [1]) — fuel/tyres/repair selections, countdown while stationary, release; “PIT” marker beside names in standings (RSG PIT markers [3]); pit window open/closed + mandatory stop notices in league HUDs. Drive-through serving: traverse full lane at limit without stopping — stopping invalidates it in PLP model [13].
- **Pit exit:** blue flag / merge warning context; crossing pit-exit line penalised in leagues [18] — show `PIT EXIT — DO NOT CROSS LINE` hint optionally. Collisions off in pits by default (CSP `KEEP_COLLISIONS` option implies default ghosting) [14] — replicate ghosting in lane.

## 6. Start lights

- Vanilla AC standing start: grid slots, countdown to session start, then **5 red lights** illuminate sequentially top-centre (gantry-style panel, dark housing, red circular lamps left→right), random hold once all five lit, **all extinguish simultaneously = go** (no green in F1-style vanilla; mods optionally add green: PacoStartLights five reds then green/lights-out variants, per-light sounds [21]). League regs confirm AC procedure: “in-game countdown and start lights; from 10s remaining select gear; once all 5 lights illuminated random hold, movement before lights out = jump start; standing start dictated by 5 lights going out” [22].
- Timing: AC exact interval not documented in sources found; F1/sim convention = 1.0s intervals, random hold ~0.2–3.0s [23]. Use that, label as convention. Pre-sequence: ~3–5s “get ready” with lights dark/housing visible; engine revs allowed, clutch bite held.
- Jump start: movement before out → penalty (drive-through/black flag per server; see §4).
- Rolling start: formation lap behind leader/safety car, green flag/banner instead of lights (ACC-style 70 km/h, 5 reds then green in some regs [24] — labelled ACC, not vanilla). WEB-AC v1: standing start only.
- Presentation: housing = near-black rounded rect, 5 lamp circles ~44–64px at 1080p, unlit = dark grey/red-brown, lit = saturated red with glow/bloom, centred at ~12–18% from top, above penalty banner stack. Optional beep per light + distinct out tone (mods [21]); duck engine audio briefly if implemented.

## 7. Data tables (implementation-ready)

Flag state machine inputs: `incidentAhead(sector, severity)`, `lappingCarBehind(dist, closing)`, `slowCarAhead`, `sessionState`, `penaltyState`, `lapState(final/finished)`. Output single `activeFlag` by priority in §3 + optional sector + message string.

Penalty config defaults (league model [13][14]):
| Param | Default |
|---|---|
| Wheels off to count cut | ≥3 |
| Min speed to register | 50 km/h |
| Forgive if off-track > | 1.3s, or slowed <90% exit speed |
| Warnings before drive-through | 3 (DT on 4th) |
| Laps to serve DT | 3 |
| Pit limit | 80 km/h forced |
| Wrong-way distance | 100m |
| Practice/quali cut | lap invalid only |

## 8. Sources

[1] Steam — Assetto Corsa (Flags/Penalties/Track map app list): https://store.steampowered.com/app/244210/Assetto_Corsa/
[2] MET Overlay: https://www.xn--mldrsu-esport-wobc.de/en/overlay
[3] RSG HUD (OverTake): https://www.overtake.gg/downloads/rsg-hud-%E2%80%93-real-sim-gauges-all-in-one-lua-hud-for-assetto-corsa-csp.88065/
[4] Grasscutters Lua HUD Lite (OverTake): https://www.overtake.gg/downloads/grasscutters-lua-hud-lite.84201/
[5] LapAlly HUD: https://www.patreon.com/nixrolle/posts/lapally-full-hud-159519351
[6] MyHud (OverTake): https://www.overtake.gg/downloads/myhud.89809/
[7] RacePulse AC overlay (flag enum): https://racepulse.racing/assetto-corsa-overlay/
[8] Porsche Esports Sprint Challenge Malaysia regs (AC flags): https://pescm.porsche.com.my/documents/PESCM26_Sporting_Regulations.pdf
[9] RaceControl driver HUD/flags: https://www.racecontrol.cc/docs/race-control-hud
[10] OverTake thread, post-v1.1 cut penalty/black flag: https://www.overtake.gg/threads/assetto-corsa-zandvoort-and-toyota-gt86-snapshots.106215/page-2
[11] Rocket Chainsaw AC review (5s throttle cut): https://www.rocketchainsaw.com.au/review/assetto-corsa-review/
[12] Slow-down timer clip summary: https://www.instagram.com/reel/De8fQUaIFqe/
[13] Pit Lane Penalty criteria (SimRacingOnline): https://test.simracingonline.co.uk/threads/tnc-euro-f3-series-round-4-monza-gp.2247/
[14] CSP server extra options (pit limiter 80, wrong way): https://cup.acstuff.club/docs/csp/misc/server-extra-options
[15] Coach Dave — ACC penalties (contrast): https://coachdaveacademy.com/tutorials/understanding-penalties-in-acc/
[16] AC EVO 0.5 gain-based cuts (contrast): https://racey.gg/updates/assetto-corsa-evo-0-5
[17] AssettoHosting pit limit guide: https://assettohosting.com/en/article/disable-pit-speed-limit-assetto-corsa
[18] World Sim Series driver swap/pit rules: https://docs.worldsimseries.com/article/18-driver-swap-assetto-corsa
[19] Lumi Essential Apps: https://www.overtake.gg/downloads/lumi-essential-apps.85545/
[20] iCorsa HUD: https://www.overtake.gg/downloads/icorsa-iracing-style-hud-black-box-menus.90082/
[21] PacoStartLights: https://www.patreon.com/Takoni/posts/paco-start-new-171833168
[22] Virtual Velocity AC racing rules (start procedure): https://virtualvelocity.racing/racing-rules.html
[23] Start-light timing convention: https://opiest.com/games/sim-racing-start-lights/
[24] ACC regs rolling start (contrast): https://www.tipf1champ.altervista.org/documents/GT-REG-ISSUE4.pdf
[25] Track install/map pair: https://racetrackdesign.com/guides/how-to-install-your-track-in-assetto-corsa
[26] Minimap projection formula: https://wiki.assettohosting.com/assetto-corsa-traffic/general-api/
[27] Track Map Display Extended: https://holymod.com/en/assetto-corsa/track-map-display-extended/

## Replicate in WEB-AC:

1. **Minimap widget** (canvas/SVG, ~240px, draggable/scalable, opacity slider, persisted): dark panel, white 3px spline outline fitted with padding, chequered S/F tick, sector ticks, pit-lane thin grey line; dots per car (player blue+white ring+pulse on top, leader white, others grey, lapped blue/lapping red); yellow-flag sector arc tinted; optional name/gap labels for car ahead/behind only. Fixed north-up default, rotate-to-fit optional.
2. **Flag banner** top-centre: icon (drawn flag shapes incl. diagonal B/W, meatball, chequered) + uppercase title in flag colour on dark panel; priority resolver red>black/meatball>chequered>yellow>blue>white>green; instant on, green/chequered linger 3s, others clear immediately; sector suffix for yellow.
3. **Penalty system**: cut = ≥3 wheels off & >50km/h, forgiven if >1.3s off or <90% exit speed; quali/practice = lap invalid banner; race = warning count `TRACK LIMITS n/3`, 4th = drive-through, serve within 3 laps (persistent pinned banner + laps-left countdown, red on last lap), unserved/jump-start/wrong-way>100m = black flag + teleport/DQ state. Borrow EVO give-back meter as optional “slow down to clear” bar.
4. **Notices queue** under flag banner: info 3s / warning 5s / penalty pinned; imperative uppercase strings listed in §4; race-control text separate line.
5. **Pit**: forced 80km/h limiter in pit-lane zone (throttle cap, ghost collisions), amber `PIT LIMITER 80` strip with live speed (green under/red over), PIT markers in standings, drive-through detection = full lane traversal without stopping, pit-exit line warning.
6. **Start lights**: top-centre dark housing, 5 red lamps at 1.0s intervals, random hold 0.2–3.0s, all out = go (optional green flash + beeps, muted default); movement before out = jump-start penalty; housing hides 1s after go.
7. **Style tokens**: panels `rgba(0,0,0,.55)`, radius 6px, white tabular sans, uppercase 11–13px labels, state colours yellow `#FFD400` / blue `#2E7CF6` / red `#E10600` / green `#00C853`; all widgets toggleable + draggable like AC apps, centre of screen kept clear except lights/flags/penalties.
