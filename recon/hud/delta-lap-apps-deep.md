# WEB-AC Recon Wave2 R2 — Delta / lap timing apps, exact behaviour (deep)

Reference only, `recon/` only. Builds on `lap-timing-sectors-delta.md` (read first). Hex = sampled/estimated from reference crops unless a source states a threshold; labelled `~`. **Failures / unpublished values are recorded as such — do not invent official numbers.**

## 0. The one equation (all apps)

```
delta(s) = t_current(s) − t_reference(s)     s = normalised spline position 0..1 (or distance)
predicted lap = reference lap time + delta(s)   [only if pace held to line]
pacing / trend = d(delta)/dt  ≈ 1 − v_current(s)/v_reference(s)   (sign form varies)
```
- Negative = ahead/faster, positive = behind/slower, in AC stock, Sidekick, DeltaBar, ACC, iRacing [1][2][5][9][13]. Number is **cumulative**; bar colour/direction in Sidekick/RaceEssentials/DeltaBar/AC Sectors is **instantaneous gaining/losing now** — the two routinely disagree (e.g. Sidekick crop `+3.57` red number, green pacing bar underneath) [3][4][5][7]. ACC stock and ACE stock colour mainly by cumulative sign, which is exactly what ACE Better Delta Bar criticises/changes [9][14].
- Reference is a recorded **time-vs-position trace**, interpolated at current spline position — Sidekick states this verbatim for delta-best and delta-PB; gaps to car front/behind are the cruder distance/speed estimate [1]. iRacing-style explanation: lookup table position→elapsed, subtract [13].
- Smoothing is mandatory: DeltaBar `bar_smooth` (default on) lightly smooths so delta does not flip between two values [5]; trend needs a window (ACE Better: 0.5 / **1 s default** / 2 s, sensitivity fine/normal/coarse [14]).

## 1. Sidekick (Topuz v1.11.1, 2017) + Sidekick Extended v1.14.1 (technoluddite, 2020) — exact

Layout/behaviour [1][2][3]:
- Always visible: gear, speed, RPM/shift light (left). Then **5 switchable sections**: 1 timings, 2 deltas, 3 lap/position/session-time, 4 fuel, 5 tyres. `Alt+A` switch section, `Alt+S` toggle data in section; also mouse-clickable. Small page dots under sections (SimHub re-implementation) [15].
- §1 timings pages in order: current / last / session best (sb) / personal best (pb) [15]. Validity monitored; **PB saved across sessions**, transferable PB folder to/from RaceEssentials; reset PB from car-data sub-app [1].
- §2 deltas pages: sb delta / pb delta / gap front / gap back [15]. Delta-best + delta-PB = normalised spline + interpolation; front/behind = distance+speed (same as Kunos Realtime) [1]. **Delta pacing indicator only on sb/pb pages**, showing gaining/losing at that moment [1].
- **No delta shown** if: outlap, visited pit this lap, or no valid lap yet to compare [1]. Placeholder in SimHub clone: `-.--` when no time set or current lap won't count for sb/pb [15] — never fake `+0.000`.
- Dominant events hide all sections temporarily for a full-strip message: major FFB clipping, wheel-direction at race start, **setting a best time, setting a PB**, session soon ending [1]. Options exist to disable best/PB messages, invalidate AI-driven laps (default on), auto-loop sections (default off) [1].
- Lap-end hold (SimHub clone, faithful re-implementation): if §2 on sb/pb page, show gap of finished lap vs sb/pb for **5 s** after crossing line [15].
- Settings sub-app: scaling, mph/kph, opacity, tyre-wear scale, RPM-light thresholds; Content Manager integration via `config_defaults.ini`; settings/odometer/laptimes/car data survive Extended overwrite (back up `apps\python\sidekick`) [1][3].
- Extended additions: optional 2nd row (ambient/track temp, wind, tripmeter+odometer, sim date/time + time-acceleration estimate, SOL-dependent/local-time toggle); Big Shift Light = whole display background turns shift colour, Shift Light Glow = colour-blur overlay; tyre wear/temp bars; **v1.14.0 optional delta bars for rate of change vs previous best lap** [3] — i.e. the thin bar under the delta number, green extends right/gaining, red left/losing (crop `timing-sidekick-delta-progress-bar.jpg` from wave 1).
- Colour threshold (documented only in SimHub clone, configurable): delta text **green if < −0.5 s, red if > +0.5 s, gradient green→white→red between −0.5 and +0.5**; small green/red pacing marks if value decreasing/increasing [15]. Original Sidekick numeric pacing threshold: **not published — FAIL/recorded**, use clone's ±0.5 s gradient as the clone spec.
- Format: current lap `1:05.88` / `1:22.7` (2 dp, drops to 1 dp in overview crop), delta `+3.57` signed 2 dp, `-.--` placeholder, position `3/-` or `1/-`, fuel `94.4`, tyres 2×2 `27 27 / 27 27` [3]. Italic condensed white numerals, thin vertical dividers, dark rounded strip.

Measured size (crops `delta-deep-sidekick-overview.jpg` 800×288, strip ≈680 px wide in a 720 px crop): at 1920×1080 ≈ **35% screen width**, 1-row ≈55 px (**5.1% H**), 2-row ≈85 px (**7.9% H**); gear glyph ≈36–44 px, main numerals ≈24–28 px, 2nd-row ≈14–16 px, labels/units ≈11–13 px. User-scalable + opacity — % is default-ish, not fixed. Panel sampled `~#1C1E22`–`#24262A` at ~90% opacity, radius ~6–8 px, divider `~#3A3D42`, red delta `~#FF2A1A`, green pacing `~#00C853`, tyre-blue numerals `~#3FA9F5`, shift-yellow bg `~#FFD400`, shift-red bg `~#E30613` (crops `delta-deep-sidekick-yellow/red-shift.jpg`).

## 2. DeltaBar v1.30 (jamessanford, iRacing-style) — exact

- Shows **time and speed difference vs best lap (or best sector)**. Bar **length** = cumulative time loss/improvement (number); bar **colour** = gaining/losing now, from current speed vs reference speed at same point: slightly faster exit = green glow, *significantly* faster = **bright green** (symmetrically red) [5]. Numeric bright threshold: **not published — FAIL/recorded**; implement as continuous saturation vs speed-diff (see Replicate).
- **Drive a complete lap before any data**; for sectors in multiplayer, drive track offline first (learns sector splits) [5].
- Click bar repeatedly cycles 6 modes in order: vs all-time best lap → all-time best sectors → all-time optimal → session best lap → session best sectors → session optimal [5]. Mode-change flash uses more visible **yellow** (v1.20) [5].
- Optimal = stitched best sectors; v1.20 fixed optimal when early sectors were off-track (invalid sector excluded/repaired) [5]. Single-sector tracks supported (v1.27) [5].
- Persistence: **best-lap telemetry stored locally as JSON**, entirely local, no remote service; config `Documents/Assetto Corsa/plugins/deltabar/config.txt`: `bar_smooth:false` disables smoothing, `bar_moves:false` keeps delta text centred (default text rides with bar end), `enable_timing_window:true` adds separate `deltabar timing` app [5].
- Timing window (crop `delta-deep-deltabar-timing-window.jpg`): header `0: vs all-time best lap (BETA)`, sector rows `1: 5.904 −0.292`, `2: 32.955 −1.022`, `Last: 1:08.354`, `Best: 1:08.354 −0.224`, `Opt: 1:07.532 +0.822` — white tabular text on translucent black `~#00000099`, no panel border, 3 dp everywhere.
- Left/right fixed in v1.10 to match iRacing plus/minus: **fill left of centre = positive/behind (red, crop `+0.74`), right = negative/ahead (green)** [5]. Note AC Sectors and ACE stock use the opposite (right = faster) [7][14] — pick one and label it; WEB-AC wave-1 spec chose right=faster.
- Measured: pill crop 496×99 incl. sky; bar itself ≈470×28 px ≈ **24.5% W × 2.6% H** at 1080p, fully rounded ends (radius = half height), grey track sampled `~#B8B8B8`–`#C9C9C9`, red fill `~#FF1A1A`, delta pill below centre `~#B8B8B8` with red/green signed 2 dp text ≈16 px. No labels, no reference name on bar itself (mode only in timing window) — a known ambiguity.

## 3. AC stock Performance Delta + AC Sectors v2.0b1 (sector logic)

Stock AC [6]: movable app-window from right-edge app bar; real-time sector-by-sector vs **best overall session lap**; needle/bar swings red lagging / green improving; **sector turns purple** on best sector. No PB reference, no optimal — session only.
AC Sectors [7] (the exact modern sector spec):
- **Sector count = track-defined splits**, one column per sector (normally S1/S2/S3); no-split tracks = 1 sector = full lap, micro-sectors every ~500 m; many-sector tracks (Nordschleife) auto-scroll columns to current sector, wheel/drag to scroll manually; open A→B tracks supported. Column width adapts when sector >1 min.
- Rows: `Last` (last sector + delta to best), `Best` (best sector + delta to target), `Tgt` (user target, seconds, editable); lap block `Last / Sess Best / PB / Target (=Σ targets) / Theoric (=Σ best sectors) + delta to target`, last-lap delta to theoric. Crop: `Last 34.280 0.567s | 31.255 0.421s | 30.038 0.185s`, `Best 33.713 −0.203s` (green), `Tgt 33.916` (yellow), `S1/S2/S3` green, `PB: 1:34.943`, `Theoric: 1:34.400 0.056s` (`delta-deep-acsectors-ui.jpg`).
- Micro-sector strip under times: **yellow = current micro-sector, purple/magenta = just set best micro-sector**, grey = done/neutral; current sector underlined (v0.8).
- Delta bar (v2.0, detached by default, drag move, drag corner resize, drag bottom edge height-only): bar **right = faster, left = slower**; colour green gaining / red losing / **grey delta unchanged**; optional trace = delta vs lap position, up=faster, vertical lines = sector splits, previous lap grey ahead of car, auto-scaling axis (crop `Session 1:35.769`, `−0.20`, `0.5s` scale, green fill under white trace). `Delta range` setting = delta for full bar (lower = more sensitive); default value **not published — FAIL/recorded**. `Delta opacity`, bar/trace/both toggles; disabling delta = nothing recorded/saved.
- References, click delta to cycle / right-click menu: **PB** (best recorded lap car+track), **Theoric** (best sectors stitched; new best sector only used **from next lap**), **Session** (best this session), **Sector** (best in current sector; delta restarts 0 each sector + total since lap start also shown). Reference name+time shown above bar; `*` = invalid/partial reference used until a valid one exists (delta available right after first lap, incl. from pit exit/hotlap start); **orange = selected reference unavailable, fallback in use**; `(out lap)` = lap not started at line, delta starts at pit exit. Delete-reference keeps best sectors/PB times.
- Persistence: best sectors saved **per car + track + layout** in `Documents\Assetto Corsa\apps\sectors` (survives app update); settings/times list with per-track/per-car delete (Shift+click no confirm); delta PB only counts laps recorded since v2.0, can be slower than displayed PB until beaten; optional force-save Content Manager PB, valid laps only.
- Invalid: sector name **green valid / orange invalid**, depends on session allowed-tyres-out; invalid sector **cannot be new best**; realtime off-track/CUT message (every cut if offline tyres-out setting active, else first); pit-lane sectors/micro-sectors can't be best; micro-sector invalidated on pause/replay. Laptime splash at lap end: **green faster / red slower / dark invalid**, optional faster-only, configurable delay (crop `delta-deep-acsectors-splash.jpg`).
- Measured: panel 467×155 crop ≈ **24.3% W × 14.4% H** at 1080p (resizable), bg sampled `#161616`–`#181818` near-opaque, white 13–15 px tabular, delta-to-best orange/red `~#FF7A1A`/`~#BC2720` (losing crop dominant `#BC2720` on `#404040`), target yellow `~#FFD400`, best-sector green `~#2ECC40`, micro purple `~#D400FF`, current-micro yellow `~#FFD400`, S-labels green `~#00C853`.

## 4. ACC stock — exact

- Fixed HUD slots, **cannot drag freely**; Options>Hud toggles per widget, `F2` cycles HUD modes incl. hidden, Insert cycles MFD [9]. Lap-timing widget: current, last, best, delta to best [9].
- Delta reference: best lap of session, **resetting to stint best** since v1.3.10 (delta behaviour updated to stints; appearance updated; **reference laptime item added** next to delta) [10]. So after a pit stop/driver swap the reference is the new stint's best, not the pre-stop best — predicted lap = reference + delta.
- Sign/colour: **green + negative = ahead of best; red + positive = behind** [9]. No pacing/trend colour in stock ACC (cumulative only). Session-fastest (purple) holder indicator added v1.8 in standings/leaderboard/timer widgets [11].
- Sectors: ACC tracks = 3 sectors (S1/S2/S3) in timing/results; purple = session fastest sector/lap, green = personal best, yellow/white = slower, red = invalid/delta lag (broadcast/results convention, wave-1 [14]–[17] there). Invalid lap **not eligible for personal/session fastest (purple)** — bug fixed v1.8 incl. multiplayer results [11].
- Invalid rules by mode [12]: Hotlap/Superpole/Qualifying — track-limit abuse **instantly invalidates lap regardless of gain**; cutting last corner to gain on next lap also invalidates **next lap** (Zolder/Paul Ricard named in v1.0 notes); Hotstint — instant time penalty + remaining-time reduction scaled by severity, **DSQ at 255 s cumulative**; Race — warnings 1–3 → DT/SG10–30/DQ by gain size, serve within 3 laps or DQ, final-lap penalty becomes post-race time. Wet track limits: dynamic gain-based reference (v1.8 overhaul) [11]. Pit entry/exit must not false-positive.
- PB persistence: personal best per **car/track combination** in Statistics, clearable per combination (permanent, v1.8); tracks grouped per season only where grip differs (e.g. Silverstone 2018 fresh asphalt) [11]. But stock delta does **not** use all-time PB — session/stint best only [9][10].
- Size/font: **no ACC screenshot captured — FAIL/recorded** (wave-1 Steam 429; this wave only SOLOX graphic `delta-deep-acc-hud-where-to-look.jpg`, not a HUD capture). Estimate from ACC HUD convention, labelled estimate: timing widget ≈18–22% W × 10–13% H at 1080p, current lap ≈28–34 px condensed, last/best ≈18–22 px, delta ≈22–28 px signed 3 dp, labels ≈11–13 px uppercase grey `~#9AA0A6`, panel `~#0E0F12CC`, green `~#00C853`, red `~#FF2222`, purple `~#C000FF`. Verify against a real capture before locking.

## 5. Colour / threshold synthesis (clone-ready)

| Signal | Rule | Hex (sampled ~) |
|---|---|---|
| Cumulative ahead | delta < 0 (gradient saturates by −0.5 s, Sidekick-clone [15]; Raptor: 0.1 visible, 0.5 full [16]) | green `#00C853`, bright `#00FF41` big speed-diff (DeltaBar) |
| Cumulative behind | delta > 0, saturate +0.5 s | red `#FF2222` (AC accent `#E30613`) |
| Near zero | \|delta\| ≤ ~0.02–0.05 s white/grey; gradient through white ±0.5 s | white `#FFFFFF` / grey `#8A8A8A` |
| Pacing gaining now | d(delta)/dt < 0 over ~0.5–1 s window | green bar/mark, extends right (Sidekick/AC Sectors) |
| Pacing losing now | d(delta)/dt > 0 | red bar/mark, extends left |
| Pacing unchanged | \|d(delta)/dt\| ≈ 0 | grey `#8A8A8A` (AC Sectors) / yellow similar-pace (Lumi, wave-1) |
| Session-best sector/lap | fastest of session, overrides PB green | purple `#B400FF`–`#FF00FF` |
| PB sector/lap | beats own best, not session best | green `#2ECC40` |
| Slower sector | neither | yellow `#FFD400` / white |
| Invalid sector/lap | cut/tyres-out/pit | orange `#FF7A1A` sector label (AC Sectors), dark/red splash, greyed time, red `INVALID` tag (ACE Better [14]) |
| Fallback/partial reference | selected ref missing | orange label, `*` suffix (AC Sectors) |
| Mode-change flash | click cycles reference | yellow `#FFD400` (DeltaBar) |
| Panel / track / text | — | `#111111CC`–`#1C1E22E6` / `#B8B8B8` / `#FFFFFF`, labels `#9AA0A6` |

Bar range (full-scale delta): ACE Better options **0.5 / 1 (default) / 2 / 5 s**, decimals 2 or **3**, panel scale 0.6–2.0 default 1.0, faster side right default (left = iRacing) [14]; RacePulse delta-bar range 0.5/1/2 s. AC Sectors range configurable, default unpublished. DeltaBar range unpublished. **Clone default: ±1 s full bar, clamp, number unclamped.**

Formats: lap `M:SS.mmm` (tables/ACC/DeltaBar timing) vs `M:SS.mm` (Sidekick strip); delta always signed `+3.57` / `−0.292`; sector `SS.mmm`; placeholders `-.--`, `--:--.---`, `3/-`; reference always labelled (`Session 1:35.769`, `0: vs all-time best lap`, `DELTA PB`) — unlabelled DeltaBar bar is the anti-pattern.

## 6. Invalid / PB / reference state machine (exact, merged)

1. Outlap / pit lap / no valid reference → no delta (Sidekick/ACC) **or** `*` partial reference from pit exit (AC Sectors v2) — choose AC Sectors behaviour, label it.
2. Cut (tyres-out > session allowance) → lap+sector invalid instantly, sector can't be best, lap excluded from best/PB/optimal/theoric, delta greys/freezes or continues vs old reference with `INVALID` tag; splash dark; if cut in final sector gains entry speed, **next lap starts invalid** (ACC quali rule).
3. Valid lap faster than session best → becomes session reference from next lap (theoric sector likewise next-lap only); faster than PB → PB trace+time persisted per car+track+layout (Sidekick folder / DeltaBar JSON / AC Sectors `Documents\...\apps\sectors` / ACC Statistics per car/track), dominant-event message, purple if also session best else green.
4. Pit stop → ACC delta resets to stint best; Sidekick delta hidden for pit-visit lap; session change/practice→quali→race transition resets session references, PB/all-time survive (DeltaBar v1.20 fix).
5. AI-driven / replay / paused laps invalid for PB (Sidekick option default on; AC Sectors micro-sector invalidation).

## Images (10, ≤1280w, JPEG q80, <300 KB each)
`delta-deep-sidekick-overview.jpg` (800×288), `delta-deep-sidekick-yellow-shift.jpg`, `delta-deep-sidekick-red-shift.jpg` (720×200), `delta-deep-deltabar-4.jpg` (496×99), `delta-deep-deltabar-timing-window.jpg` (368×281), `delta-deep-acsectors-ui.jpg` (467×155), `delta-deep-acsectors-delta-faster.jpg` (466×75), `delta-deep-acsectors-delta-losing.jpg` (477×92), `delta-deep-acsectors-splash.jpg` (454×152), `delta-deep-acc-hud-where-to-look.jpg` (1280×720, SOLOX graphic — **not** an ACC HUD capture; ACC capture FAIL recorded §4). Prior wave-1 crops reused by reference: `timing-sidekick-delta-progress-bar.jpg`, `timing-deltabar-2.jpg`, `timing-ac-performance-delta-widget.jpg`.

## Sources
[1] https://www.overtake.gg/downloads/sidekick.11007/
[2] https://holymod.com/en/assetto-corsa/sidekick/
[3] https://www.nutrimatic.cc/assetto-corsa/sidekick-extended/
[4] https://www.overtake.gg/threads/raceessentials-deleted.120981/page-5
[5] https://raw.githubusercontent.com/jamessanford/assetto-corsa-deltabar/master/README.md
[6] https://WWW.Dedoimedo.com/games/assetto-corsa-perf-delta-records-improve.html
[7] https://telemetrick.jw-rs.co.uk/docs/?p=acsectors&id=fuel
[8] https://github.com/parham-srf05/assetto-corsa-phone-delta-display
[9] https://solox.gg/acc-hud-explained/
[10] https://www.assettocorsa.net/forum/index.php?threads/assetto-corsa-competizione-v1-3-10-update-out-now.63723/
[11] https://steamdb.info/patchnotes/7769382/
[12] https://docs.google.com/document/u/0/d/1wevnHhQrHjM78iN_v4B7yge21dr5VfDOO8t4D3dJUSY/mobilebasic
[13] https://meatheadsimracing.com/how-to/how-to-use-iracing-delta-bar/
[14] https://www.overtake.gg/downloads/ace-ui-better-delta-bar-a-native-delta-bar-app-for-evo.86989/
[15] https://github.com/Havner/sidekick-sh
[16] https://app.raptoracing.cl/manual/delta-al-mas-rapido

## Replicate in WEB-AC:
- **Engine:** record every lap as time-vs-normalised-spline trace (≥20 Hz, interpolated); `delta = t_now(s) − t_ref(s)`, `predicted = refTime + delta`, `pacing = d(delta)/dt` smoothed over 1 s; references Session / PB / Optimal(Σ best sectors, next-lap activation) / Last, click-to-cycle with yellow flash + persistent label `DELTA PB 1:34.943` (orange + `*` if fallback/partial, `(out lap)` from pit exit).
- **Sidekick strip (default):** bottom-centre, 35% W × 5.1% H (2nd row optional → 7.9% H), `#1C1E22E6` radius 7px, italic condensed tabular: gear 40px | speed | current `M:SS.mm` 26px | delta signed 2dp with pacing bar under it (green-right/red-left) | lap/pos | fuel | tyres 2×2; Alt+A/Alt+S section/page cycling (timings current/last/sb/pb, deltas sb/pb/front/back), scale+opacity settings, dominant-event full-strip takeover (new best/PB/invalid/session-ending), 5 s lap-end gap hold, `-.--` placeholder.
- **DeltaBar mode (alternate):** centre-zero pill 24.5% W × 2.6% H, grey `#B8B8B8` track fully rounded, fill length ∝ |delta| clamped ±1 s (options 0.5/1/2/5), fill colour = pacing saturation green `#00C853`→bright `#00FF41` / red `#FF2222` by speed-diff vs reference, signed pill under centre riding fill end (`bar_moves` toggle), light smoothing (`bar_smooth` toggle), 6-mode click cycle all-time/session × lap/sectors/optimal, optional timing window (sector rows + Last/Best/Opt, 3dp).
- **Sectors:** track-defined count (default 3, 1 if no splits, auto-scroll if many), columns Last/Best/Tgt + micro-sector strip (yellow current, purple best-micro, ~500 m micros if no splits), chip colours purple session-best > green PB > yellow slower > grey pending, orange invalid label, theoric = Σ best sectors, splash green/red/dark with configurable delay.
- **Colour thresholds:** delta text gradient green→white→red across ±0.5 s (solid beyond), white within ±0.03 s; pacing grey when |d(delta)/dt| < 0.01 s/s; never colour cumulative and pacing with the same element.
- **Invalid/PB:** tyres-out allowance per session → instant invalid (lap+sector, excluded from best/PB/optimal, greyed time + red `INVALID`, dark splash, next-lap-invalid if final-sector cut); PB trace+sectors persisted localStorage per car+track+layout with reset/delete, session/stint references reset on pit/session change (ACC stint rule), no delta on outlap/pit lap unless labelled `*` partial reference.
- **ACC mode (alternate layout):** fixed-slot timing widget current/last/best + reference time + delta (green negative/red positive, cumulative only), F2 HUD cycle incl. hidden, purple session-fastest marker — sizes §4 are estimates pending a real ACC capture (FAIL recorded).
