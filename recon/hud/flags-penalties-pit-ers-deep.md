# WEB-AC recon R2 — Flags / penalties / pit / ERS messages + HUD customisation (DEEP)

Reference only, `recon/` only — no assets ship. Builds on `minimap-flags-penalties-pit.md` + `tyres-damage-fuel-ers.md` (not repeated wholesale).
Labels: **[AC1]** vanilla Assetto Corsa 2014 · **[CSP]** Custom Shaders Patch Lua/Python app practice · **[ACC]** Competizione, borrow-only · **[WEB-AC]** proposed value where Kunos publishes none. Wording marked *verbatim* only where a source quotes it; otherwise *reconstructed* — do not present reconstructed strings as Kunos text.
Images: `../images/hud/flags-deep-*.jpg` (8, ≤1280w, JPEG q80, <300KB; provenance in `sources-flags-penalties-pit-ers-deep.json`). **Failed:** direct fetch of RSG HUD 3× `.webp` screenshots + MFD `v0.4.gif` from OverTake returned HTTP 404 (2026-12-30) — recorded, moved on; flags-deep images are re-encodes of earlier recon captures of the same HUD families.

## 1. Screen geometry (% of screen, 1920×1080 reference)

All % = % of width (x/w) and % of height (y/h). px at 1080p in brackets. Centre 30–70% x / 30–70% y stays clear except transient race-control.

| Element | Anchor / box | Size | z / persistence |
|---|---|---|---|
| [AC1] Flag + penalty (slow-down) | top-left, x≈1.5% [~30px], y≈2–4% [~25–45px] — “black/white flag will appear in the top left corner with a timer telling you to slow down” [1]; VR guide: flags “in the top left corner of your virtual HUD” [2] | flag glyph ≈3.5–5% w [70–95px], timer text right of/below it | above apps; while active only |
| [CSP] Big flag banner (MET/Grasscutters/RSG style) | top-centre, centre-x 50%, y≈4–10% | panel 18–26% w [350–500px] × 5–8% h [55–85px]; flag icon 40–64px, title 28–44px | topmost; flash-in |
| Start lights | top-centre, centre-x 50%, y≈10–16% | housing ≈16% w [~310px] × 6% h; 5 lamps Ø44–64px | above banner stack |
| Notices queue [CSP] | under flag banner, y≈11–20%, centre-x 50% (or top-left under vanilla flag) | 20–30% w, row h≈3.2% [35px], max 2–3 rows | penalty pinned, info transient |
| [AC1] Quick pit menu | centre-left/centre, appears in pit lane + on-track via D-pad/arrows [3][4]; exact anchor not documented — [WEB-AC] x=4%, y=28%, w=17% [325px] | rows ≈26–30px, 12–16 rows ⇒ h≈38–45% | modal-ish, non-pausing |
| [ACC] MFD | bottom-left quadrant default, x≈2%, y≈48–92% | ≈15% w [290px] × 40% h; row 24–28px | cycles pages, Insert [5] |
| [CSP] MFD (MyHud/LapAlly/MFD app) | user-placed, commonly bottom-left or bottom-right above dash | 14–20% w, header 30px + rows 24px | page-cycled by bound buttons [6][7][8] |
| App bar [AC1/CSP] | right edge, x=98.5–100%, full height strip, icons ≈28–36px sq, slides in on mouse-to-edge | w≈1.8% [35px] | above all when hovered |
| ERS/DRS cluster | integrated in dash: bottom-centre or bottom-right, x≈38–62% or 78–98%, y≈86–97% | bar w 12–18% [230–350px], h 8–14px + chips 18–22px | always if hybrid/DRS car |
| Pit limiter strip | adjacent to speedo, bottom-right/centre, y≈82–88% | 10–14% w × 3% h | only in pit lane / approach |
| Damage pop | centre-top y≈18–30% | car silhouette ≈8% w [155px] | transient 5s [prior recon] |

Safe margins: keep persistent widgets ≥1.2% w [23px] from edges (triples/VR move inward); transient banners may use centre.

## 2. Message catalogue (wording / position / timing)

Timing key: *instant* = same frame as state change; linger values are [CSP]/[WEB-AC] unless noted — Kunos does not publish banner durations.

| # | Message (exact / reconstructed) | Trigger | Pos | Timing / dismissal | Colour |
|---|---|---|---|---|---|
| 1 | flag glyph only + slow-down timer, e.g. `5` counting (verbatim behaviour [1]; text reconstructed `SLOW DOWN`) | [AC1] race cut, penalties on | top-left | timer starts ~5s, grows while still gaining (prior recon: 5s→18s observed); clear by slowing before S/F, else black flag + teleport to pits/DQ [9] | B/W diagonal flag, white numerals |
| 2 | `CUT DETECTED` *verbatim* [10] | practice/quali cut [CSP RSG]; [AC1] lap invalid | top-centre/left | [WEB-AC] 3s, lap time turns red/invalid persistently | white on dark, red accent |
| 3 | track-limits warning, count `n/5` or `n/3` (Real Penalty: 5 cuts allowed, 6th = DT, count shown on screen [11]; PLP model 3+DT [prior]) | race cut, league app | top-centre | 4s per warning; DT banner pinned until served (this/next lap [11]) | amber `#FFB300` |
| 4 | Cut graphic yellow→green *verbatim behaviour*: “slowing sufficiently while the yellow cut graphic is showing, turning the graphic green” avoids cut [11] | off-track, Real Penalty | centre/top | live while off-track; green = forgiven | yellow `#FFD400`→green `#00C853` |
| 5 | `YELLOW FLAG` / `DOUBLE YELLOW` (+ sector) reconstructed; RSG generates for slow/stopped/crash/spin ahead [10] | incident ahead | top-centre banner + map arc | instant on, instant off when clear; no linger | yellow fill/black text or yellow title |
| 6 | `BLUE FLAG` reconstructed; RSG only “when you're really being lapped” [10] | lapping car behind / out-lap | top-centre/left | persistent while threshold met; optional beep [CSP] | blue `#2E7CF6` |
| 7 | `WHITE FLAG` slow car; `RED FLAG` session stopped; slippery-surface stripes [10] | as named | top-centre | while active; red pinned | white/red/striped |
| 8 | Black-and-white diagonal warning (track limits/contact) [10] | warning offence | top-left [AC1] / banner [CSP] | with slow-down timer (#1) or 5s | half black/half white |
| 9 | `BLACK FLAG` reconstructed; DQ/teleport, controls locked in some configs [prior] | ignored penalty, jump start, DQ | top-left/centre | pinned until pits/DQ resolves | black flag, red text |
| 10 | Meatball: black + orange disc = mechanical failure [10] | severe damage | banner | pinned until pit | orange `#FF7A00` disc |
| 11 | `FINAL LAP` *verbatim* (GT7 HUD banner [12]) | leader/player starts last lap | top-centre | [WEB-AC] 4s | white/chequer accent |
| 12 | `CHEQUERED FLAG` / `FINISH` reconstructed | finish | top-centre | linger 3–5s then results | chequered glyph |
| 13 | `GREEN FLAG` reconstructed | caution cleared / rolling start | top-centre | flash 2–3s then gone | green `#00C853` |
| 14 | `WRONG WAY` reconstructed (CSP threshold default 100m [prior]) | driving wrong direction | centre, large | persistent while wrong way, flashing 2Hz [WEB-AC] | red `#E10600` |
| 15 | `Warning You are too slow, gain some speed` *verbatim-ish*, Time Attack only, with negative-points cascade [13] | time-attack slow | centre-top | repeats while slow | white/red points |
| 16 | Jump-start penalty → drive-through on first pit pass [11] | move before lights out | banner | pinned until served | amber/red |
| 17 | `PIT LIMITER` + speed vs limit; [AC1] limiter forced at 80 km/h in lane [prior]; [ACC] manual, 50 km/h, Alt+L [5] | pit lane entry | speedo strip | while in lane; red flash if over (manual systems) | amber strip, green under/red over |
| 18 | `PIT` marker beside name in standings [10]; mandatory-stop done/not-done indicator [ACC][5] | in pits / mandatory rule | standings row / dash | while in lane / until satisfied | grey/amber chip |
| 19 | Low-fuel warning popup, threshold adjustable (LapAlly [7]); fuel icon amber→red [prior] | est. laps < threshold | dash-adjacent popup | [WEB-AC] 4s + persistent icon | amber/red |
| 20 | Setting-change toast (TC/ABS/bias/MGU-K level etc.), LapAlly-style notification [7] | driver adjusts electronics | bottom-centre above dash | [WEB-AC] 1.5–2.5s, queue replaces same-key | dark panel, white, accent value |
| 21 | Server/admin free text + join/leave/kick system lines; suppressible via `messages.ini` (`SERVER_PLAYER_JOINED=0` etc.) [2] | multiplayer | top-left chat stack | [WEB-AC] 6s fade | small 13–15px, grey/white |
| 22 | `BOX BOX` pit call (Crew-Chief-style banner, mod [14]) | pit window/strategy ready | top-centre | 4s, repeat per lap until pit [WEB-AC] | accent/yellow |

Priority resolver [WEB-AC, from prior recon]: red > black/meatball > wrong-way > chequered > penalty-pinned > yellow > blue > white > green > info. Penalty countdown never overwritten by chat/info. Max 1 flag banner + 1 pinned penalty + 2 info rows.

## 3. Pit menu — exact options

### 3.1 [AC1] Quick pit menu (the clone target)
Opened automatically in pit stall/lane; also on-track with keyboard arrows / wheel D-pad (hard-bound; LapAlly notes “keyboard arrow keys are hard-bound to the AC quick pit menu. There is no workaround” [7]; CSP option “stop AC from using D-pad in quick pits menu” must be *disabled* for it to work [3][4]). Navigate ↑↓, change ←→. It vanishes on pit-lane exit [4].
Verbatim structure from screenshot transcription [4] (single weak source — treat labels as high-confidence, values example):
```
PRESETS        1   2   3
GENERAL
  ADD LITERS   +0
TYRES
  COMPOUND     NO CHANGE
  PRESSURE LF  28
  PRESSURE RF  28
  PRESSURE LR  15
  PRESSURE RR  15
REPAIR
  BODY         NO
  SUSPENSION   NO
  ENGINE       NO
```
- 3 presets, pre-configured in setup screen (pit strategy per preset: fuel/compound/pressures/repairs); LapAlly MFD “automatically imports the 3 pit presets that you configure in AC's setup menu” [7]. Selecting preset 1/2/3 loads it; on-track edits amend the active preset.
- `ADD LITERS` = litres to *add* (not total) — historical complaint, PitConfig added total-fuel option [15]. Step 1L [WEB-AC; undocumented].
- `COMPOUND`: `NO CHANGE` or compound name (e.g. slicks/wets/soft-medium-hard per car); pressures LF/RF/LR/RR in psi, editable per corner [3].
- `REPAIR BODY/SUSPENSION/ENGINE`: `NO/YES` toggles.
- No driver swap, no brake change, no tyre-set inventory in AC1. Stop executes automatically when stationary in box; service time scales with work selected (Kunos constants undocumented — [WEB-AC] model: base 3s + fuel 0.35s/L + tyres 8s + body 10s + suspension 12s + engine 15s, parallelise fuel/tyres as max() not sum; label as invented).
- Serving DT: drive through at limiter, no stop; stopping invalidates [prior]. Penalty-serve vs normal stop choice is [ACC] MFD behaviour [16], not AC1.

### 3.2 [ACC] MFD pit page (borrow-only, for contrast/completeness)
Insert cycles MFD, arrows navigate/change [5][17]. Rows: `Pit strategy` preset slider · `Fuel to add` · `Change tyres` on/off · `Tyre set` (numbered sets, wear in mm) · `Compound` dry/wet · `Pressures` FL/FR/RL/RR cold psi (0.1 steps) · `Change brakes` · `Repairs` bodywork/suspension · `Next driver` · serve-penalty toggle [5][16][18]. Normal tyres+fuel stop ≈30s default [5]; limiter 50 km/h manual [5]. **Do not import** tyre sets/brakes/driver swap into AC1 clone unless WEB-AC adds endurance mode.

### 3.3 [CSP] Pit assistants
Lumi Pit: distance to pit entry, current speed, pit limit, safe-speed indicator [19]. iCorsa: pit summary + pit speed limit widgets; stops still set in AC's own menu, Home restores original menu [20]. MyHud/LapAlly/MFD-app pit-strategy pages mirror §3.1/3.2 [6][7][8].

## 4. MFD pages

[AC1] has **no stock MFD** — electronics are direct keys (Ctrl+1 MGU-K regen, Ctrl+2 delivery, Ctrl+3 MGU-H, Ctrl+4 engine brake, TC/ABS keys) + apps. MFD is [ACC] stock / [CSP] app convention:

| Page | Contents | Source |
|---|---|---|
| Relative | cars ahead/behind, gaps, class, PIT/RET chips | MyHud [6], LapAlly 8 pages [7], iCorsa black box [20] |
| Overall / Standings | full order, gaps to leader/ahead, last/best | [6][20] |
| Electronics | TC, ABS, brake bias, engine map/brake, turbo, MGU-K, lights, wipers; only rows car supports | MFD app [8], ACC [16] |
| Pit Strategy | §3.1 (AC1/CSP) or §3.2 (ACC) | [6][7][8] |
| Fuel | level/%, L/lap, laps left, to-finish, pit window, 5-lap rolling avg | LapAlly [7], iCorsa [20] |
| Tyres / Tyre Info | wear, compound, pressures, temps, brake temps | [7][20] |
| Weather/Conditions | air/track temp, grip, wetness, wind | MFD app [8], RSG [10] |
| Setup/View | FFB, volume, view settings, highlight colour, °C/°F | MFD app [8] |
| Hide | page that fades MFD out completely, returns on page switch | MFD app v0.4 [8] |

Interaction [WEB-AC clone of ACC/CSP]: one cycle key (Insert) + direct pit-page key (P in ACC convention [17]); ↑↓ select row (highlight bar full row width, accent `#FFD400` [RSG yellow-accent] or user colour [8]), ←→ change value (hold = repeat after 400ms, 8/s [WEB-AC]); page header = page name uppercase 13px + page dots `●○○○`; changes apply instantly, toast §2#20; auto-return to Relative after 10s idle on Electronics [WEB-AC, optional].

## 5. ERS / KERS / DRS indicators

### 5.1 [AC1] SF15-T hybrid (canonical)
- Controls: `Ctrl+1` MGU-K regen rate 0–100% in 10 steps; `Ctrl+2` MGU-K delivery/deployment profile; `Ctrl+3` MGU-H Motor/Battery; `Ctrl+4` engine braking [21][prior]. KERS button held = instant Hotlap deployment, no regen [22].
- Deployment profiles *verbatim names* [22]: `Charging` (no auto deploy, fastest recharge, manual KERS only) · `Balanced Low` (auto >50% throttle & >120 km/h, peak 80% 170–250 km/h) · `Balanced High` (peak 100% 160–260 km/h) · `Linear` · `Overtake` (100%) · `Top Speed` · `Hotlap` (max balanced for one lap).
- Limits: MGU-K charge ≤2 MJ/lap, deploy ≤4 MJ/lap, +160hp max [21]. Note conflict: hotlap guide calls yellow bar “2MJ per lap” [22] vs 4MJ deploy in PU doc [21] — clone should parameterise `deployAllowanceMJ` per car, default 4.
- HUD bars *verbatim colours* [22]: **green bar = regen/SoC**, **yellow bar = per-lap energy allowance remaining**. Empty yellow = ICE only.
- MGU-H: Motor = exhaust energy direct to MGU-K (no charging); Battery = charge SoC [22].

### 5.2 [CSP] indicator conventions (merge with §5.1)
| Element | States / colours |
|---|---|
| SoC bar | fill green `#2ECC71` >50%, yellow 20–50%, red `#E10600` <20%; **blue `#2E7CF6` while deploying**, green pulse while charging (Sidekick/LiveTelemetry [prior]) — note AC1 stock green=regen vs CSP blue=deploy: pick CSP, label clearly |
| Allowance bar/tick | yellow `#FFD400` fill (AC1) or red tick on SoC bar (Sidekick [prior]); resets at S/F |
| Chips | `ERS` charging · `OT` overtake/max · `HEAT` heat-charge · `KMAX`/`CMAX` cap hit [prior]; profile name text e.g. `HOTLAP` on change toast |
| Lumi ERS modes [CSP, invented by mod] | Economy/Straight/Overtake/Hotlap/“Verstappen”/Adaptive [19] — do not clone names except generic ones |
| DRS | yellow `#FFD21F` available, blue `#2E7CF6` open (LMP GUI [prior]); RSG warning-light blink [10]; F1-style HUD green only when valid-active, dark when no DRS [23]; Lumi auto-DRS assistant + optional display [19] |
| P2P | bullets: green ready / blue active / red cooldown [prior] |

Hide ERS bar entirely on ICE-only cars; hide DRS chip (or show dark) on non-DRS cars [23]. Bar geometry: w 230–350px, h 10px, 1px border `#FFFFFF33`, % text right `SOC 73%`, allowance `2.4/4.0 MJ` [WEB-AC format].

## 6. HUD customisation — dragging, pinning, desktops, saving layouts

### 6.1 [AC1] app model (clone this)
- Right-edge app bar: mouse to right edge → vertical icon strip; click icon toggles floating panel [24][25]. Python apps `apps/python/`, CSP Lua apps `apps/lua/`, enabled in Content Manager Settings → Assetto Corsa → Apps/Python Apps [25].
- Drag panel (header/body) anywhere, incl. other monitors on triples [26]; resize by edge handles [24]; close × on hover [24]; **pin icon top-right fixes in place** (unpinned = draggable, header/controls visible on hover) [26]; CSP apps add right-click pin [27].
- **Virtual desktops:** `Ctrl+U` cycles desktops (race apps on one, setup apps on another) [25][28]; `Ctrl+H` hide/show all apps [28]; `F9` bottom leaderboard toggle [28]; `Ctrl+Q` damage, `Ctrl+J` peek damage, `Ctrl+L` driver names [28].
- **Saving:** positions/sizes saved automatically on normal session exit [24]. Per-car claim: content-manager.org says layout stored per-car [24] — *unverified/conflicting*; Content Manager app settings instead specify which apps appear on which virtual desktop + first-shown, and save layout combinations as presets [29]. [WEB-AC] implement both: global layout + optional per-car override + named presets, which covers either truth.
- Per-app settings files (`apps/python/<app>/cfg`) persist scale/opacity/options [24]; CSP suites add in-app settings panel: per-module size, dark/light theme, background on/off, **opacity down to 0%**, colours, data fields; global theme/size/opacity; **profiles Race/Practice/Rain/Custom save modules+positions+settings, one-click load; Reset All keeps profiles** (RSG [10]). MyHud: positions/scale/opacity/controls customisable [6]. CMRT: 9 apps + settings app, replace stock flags/fuel indicator, auto-resize, right-click pin, UI-scale >100% supported [27].

### 6.2 [WEB-AC] layout data model
```json
{ "version":1, "desktop":0, "hidden":false,
  "presets":{"Race":{},"Practice":{},"Rain":{},"Custom":{}},
  "perCar":{"<carId>":{}},
  "widgets":{"<id>":{"x":0.015,"y":0.03,"w":0.17,"scale":1.0,"opacity":0.85,
    "pinned":true,"visible":true,"desktop":0,"theme":"dark","options":{}}} }
```
Coordinates as fractions of screen (survives resize); clamp fully on-screen; snap 8px + edge/centre guides while dragging [WEB-AC]; drag only when unpinned or in Edit-HUD mode (hold key / app-bar button) to avoid accidental moves mid-race; scale steps 0.75/1/1.25/1.5 + slider 0.5–2.0; opacity 0–1; persist `localStorage` on change (debounced 300ms) + export/import JSON.

## 7. Style tokens (exact-ish)
Panel `rgba(10,12,16,0.55–0.75)` / `#0B0E12B3`–`#101418CC`; border `1px #FFFFFF1F`; radius 4–8px; accent yellow `#FFD400` (RSG [10]) or red `#E10600` (ACC-ish); text `#FFFFFF`, secondary `#9AA3AD`; state green `#00C853`, blue `#2E7CF6`, amber `#FFB300`, red `#E10600`, orange `#FF7A00`.
Fonts: AC1 stock ≈ humanist sans (Open Sans-like); CSP mods Roboto Condensed/Exo-like. [WEB-AC] `font-family:"Roboto Condensed","Arial Narrow",sans-serif`, tabular numerals (`font-variant-numeric:tabular-nums`). Sizes @1080p: micro-label 10–11px uppercase ls 0.08em; row/value 14–16px; banner title 28–44px bold uppercase; timer/countdown 32–48px; MFD header 13px, rows 15px; toast 16px. Text shadow `0 1px 2px rgba(0,0,0,.8)`.
Motion: banner slide/fade-in 150–250ms, flag wave/flash 1–2Hz for yellow/blue in mods [prior]; value changes no animation; countdown numerals flip, red <5s / last lap to serve.

## 8. Sources
[1] https://trophieshunter.com/games/assetto-corsa-kp-ps4/achievements/first-penalty
[2] https://www.overtake.gg/downloads/assetto-corsa-vr-guide.19037/
[3] https://www.overtake.gg/threads/pit-stop-strategy-and-menu-not-working.295950/
[4] https://www.facebook.com/groups/1410843649241929/permalink/4174282432898023/ (screenshot transcription, weak)
[5] https://solox.gg/acc-pitstop-guide/
[6] https://www.overtake.gg/downloads/myhud.89809/
[7] https://www.patreon.com/nixrolle/posts/lapally-full-hud-159519351
[8] https://www.overtake.gg/downloads/multi-function-display.89780/
[9] https://test.simracingonline.co.uk/threads/round-3-barcelona-city-streets.38260/page-2
[10] https://www.overtake.gg/downloads/rsg-hud-%E2%80%93-real-sim-gauges-all-in-one-lua-hud-for-assetto-corsa-csp.88065/
[11] https://virtualvelocity.racing/racing-rules.html
[12] https://www.overtake.gg/downloads/gt7-hud.56420/updates
[13] https://www.facebook.com/groups/evolvg/permalink/1606203723844490/ (weak)
[14] https://www.patreon.com/PenguinFunRacing/posts/setup-assistant-173457210
[15] https://www.overtake.gg/threads/pitconfig-deleted.113868/
[16] https://www.assettocorsa.net/forum/index.php?threads/0-7-rating-multiplayer-esports-event-notes.55894/
[17] https://solox.gg/acc-keyboard-shortcuts/
[18] https://www.assettocorsa.net/forum/index.php?threads/race-weekend-tyre-sets-management-pitstop-strategy-and-fuel-load-testing.57824/
[19] https://www.overtake.gg/downloads/lumi-essential-apps.85545/
[20] https://www.overtake.gg/downloads/icorsa-iracing-style-hud-black-box-menus.90082/
[21] https://forums.overclockers.co.uk/threads/assetto-corsa.18355863/page-220 (SF15-T PU doc mirror)
[22] https://www.assettocorsa.net/forum/index.php?threads/weekly-hotlap-challenge-191-70th-anniversary-formula-1-grand-prix-challenge-and-dusk-in-the-land.66149/
[23] https://github.com/zhaoyi-fan/f1-2026-speedometer-hud/blob/HEAD/README.md
[24] https://www.content-manager.org/assetto-corsa-apps
[25] https://modvault.space/content/guides/how-to-install-assetto-corsa-apps-python-apps-and-lua-apps
[26] https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/
[27] https://holymod.com/en/assetto-corsa/cmrt-essential-hud/
[28] https://keybindr.app/templates/assetto-corsa
[29] https://videodb.org/assetto-corsa-pc-getting-started-guide-including-content-manager-sim-racing-system-the-crew-chief/759TcHZCBww (CM app presets transcript)

## Replicate in WEB-AC:
1. **Message system**: catalogue §2 as data table (id, text template, priority, position zone, linger/pin, colour, sound optional-muted); flag banner top-centre 22%w + vanilla top-left B/W slow-down timer mode toggle; priority resolver, max 1 flag + 1 pinned penalty + 2 info; cut graphic yellow→green forgiveness; counts for track-limits, DT pinned with laps-left.
2. **Quick pit menu** §3.1 verbatim rows (`PRESETS 1/2/3`, `ADD LITERS`, `COMPOUND NO CHANGE`, `PRESSURE LF/RF/LR/RR`, `REPAIR BODY/SUSPENSION/ENGINE NO/YES`), arrows/D-pad + mouse, auto-open in pit lane, vanish on exit, 3 setup presets imported; service-time model labelled invented; forced 80 km/h limiter + strip.
3. **MFD** (CSP/ACC pattern, since AC1 has none): Insert cycle + P pit page, pages Relative/Overall/Electronics/Pit/Fuel/Tyres/Weather/Hide, ↑↓←→ with hold-repeat, header+dots, instant apply + toast; electronics rows only if car supports.
4. **ERS/DRS**: SF15-T profiles verbatim (Charging…Hotlap), Ctrl+1/2/3/4 equivalents + KERS hold; dual bars SoC (green/yellow/red, blue deploying) + yellow allowance MJ resetting at line; chips ERS/OT/HEAT/KMAX; DRS yellow-available/blue-open; hide on ICE/non-DRS cars.
5. **Customisation**: right-edge app bar, drag/resize/×/pin-top-right, Ctrl+U desktops, Ctrl+H hide-all, F9 leaderboard; per-widget scale/opacity/theme/fields + global controls; profiles Race/Practice/Rain/Custom + per-car override + Reset-keeps-profiles; fraction-coordinate JSON in localStorage, snap guides, Edit-HUD lock.
6. **Tokens**: §1 geometry, §7 colours/fonts/motion; condensed tabular sans, dark translucent panels, yellow accent, centre kept clear except race-control.
