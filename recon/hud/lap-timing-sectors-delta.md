# WEB-AC Recon R2-7 — Lap timing / sectors / delta (AC + ACC)

Reference only. Hex = visual estimates from screenshots (not official Kunos values), labelled `~`.

## 1. Stock Assetto Corsa (2014) apps
AC has no fixed timing HUD: movable/resizable translucent app windows picked from right-edge vertical app bar (circular white-on-dark icons, red `~#E30613` accent/active edge, grey tooltip `Performance Delta` — see `timing-ac-performance-delta-widget.jpg`), placed/locked anywhere, ideally sides/top-centre so as not to obstruct view [1].
- **Performance Delta (stock, the iconic one):** real-time, sector-by-sector vs best overall session lap [1]. Thin horizontal centre-zero bar/needle: swings **red = lagging behind best, green = improving; sector turns purple** on a best sector [1]. Numeric delta (s, 3dp in most apps) beside/below bar. Read at a glance peripherally; number only on straights.
- **Lap Times / Timing apps:** current / last / best rows, white tabular numerals on `~#111111CC` panel, small caps grey labels. Invalid (4 wheels off / cut) lap not counted as best; shown red/greyed in community apps (below).
- Basic dashboard (often top-centre over virtual mirror): RPM, speed, gear, lap time, ABS/TC [1].

## 2. Community AC apps (what players actually use)
| App | Layout | Timing/delta behaviour |
|---|---|---|
| **Sidekick** (Topuz, successor to RaceEssentials) [2][3] | Single discreet horizontal strip, usually bottom-centre; always-visible gear/speed/RPM-light left, 5 switchable sections (Alt+A section, Alt+S data): 1 timings, 2 deltas, 3 lap/pos/session, 4 fuel, 5 tyres | Timings toggle current/last/best/personal-best (PB saved across sessions, validity monitored); delta best + delta PB via normalised spline position + interpolation, gaps front/behind simpler distance/speed; **delta pacing indicator** = gaining/losing *right now* [2] |
| **Sidekick Extended v1.14** [4] | Same strip + optional 2nd row (weather/odometer/time); screenshot `timing-sidekick-delta-progress-bar.jpg`: `1  18mph \| 1:05.88 \| +3.57 (red) \| 3/- \| 94.4 \| tyre 27s`, dark `~#1C1E22E6` rounded bar, white italic condensed numerals, thin dividers | **Delta progress bar under delta number: green extends right = gaining, red extends left = losing** vs baseline [4] — note number can be `+3.57` red (behind overall) while bar is green (currently gaining) |
| **RaceEssentials** [5] | Wider multi-field bar | Same pacing logic, explicitly: bar = rate of change now, number = cumulative; quicker overall but worsening now ⇒ red bar, and vice versa [5] |
| **DeltaBar** (iRacing-style) [6] | Large centre-zero rounded pill bar, grey `~#B8B8B8` track, coloured fill from centre, delta pill below centre (e.g. `+0.74` red fill left-of-centre in `timing-deltabar-2.jpg`); click cycles mode | Time+speed diff vs best lap/sector; colour = gaining/losing now, bright green = significantly faster; number = overall lap/sector loss/gain, bar length = that time; modes: vs best lap / best sectors (optimal) / overall optimal, all-time or session; needs 1 complete lap first [6] |
| **AC Sectors** [7] | Compact table + micro-sector strip under times | Bar right = faster than reference, left = slower; colour green gaining / red losing / grey unchanged; trace = delta along lap; micro-sectors: yellow = current, purple = just set best micro-sector; end-of-lap flash green faster / red slower / dark invalid; `*` = invalid/partial reference, orange = fallback reference, `(out lap)` marker [7] |
| **Lumi Essential Apps** [8] | Modular Lua HUD tabs | Delta bar green gaining / **yellow similar pace** / red losing [8] |
| **MET Overlay** [9] | 12 windows, dark/carbon/glass | Timing: lap + live delta, sectors purple/green/yellow, best, PB/track+car, theoretical best, consistency, lap list; **invalid laps marked red**; delta ref session-best or PB [9] |
| F1-style mods [10][11] | Broadcast tower/cards | Sector bars purple session-best / green PB / yellow slower; sector delta slide `-` green / `+` yellow; no fake `+0.000` without benchmark [10] |

## 3. ACC (Competizione) stock HUD
Fixed slots (Options>Hud toggles, F2 cycles incl. hidden; **cannot drag freely** — common triple-screen complaint; SimHub/Race Element overlays for free placement) [12]. Lap-timing widget: current, last, best + delta to best [12]; delta bar + reference lap time item (added/updated v1.3.10, delta resets to **stint best**) [13].
- **Delta: green + negative = ahead of best-of-session/stint; red + positive = behind** [12]. Bar grows from centre, saturates at large gaps; predicted lap ≈ best + delta.
- Sector/lap tables (results, hotstint, broadcast): **purple/magenta = session fastest, green = personal best, yellow/white = slower, red = invalid / delta lag** [14][15][16]. E.g. ACC lap table: purple sector cells + green best total, red deltas [17].
- **Invalid lap:** Hotlap/Superpole/Qualifying track-limit abuse instantly invalidates lap regardless of gain; Hotstint = time penalty + remaining-time cut, DSQ at 255s cumulative [18]. Invalid message removed for outlap (v1.3.12) [13]. In practice delta only appears after a valid reference lap (outlap + first timed lap); breaching limits greys lap time and stops delta updating (AC EVO report, same convention) [19]. Sidekick likewise hides delta on outlap / after pit visit / before any valid lap [2].

## 4. Colour / type system (synthesis)
| Meaning | Colour (approx) | Use |
|---|---|---|
| Gaining / ahead / PB sector | green `~#00C853`–`#2ECC40`, bright `~#00FF41` for big gain [6] | delta number+bar, sector cell |
| Losing / behind / slower delta | red `~#FF2222` (AC accent `~#E30613`) | delta number+bar, invalid in tables |
| Session/overall best sector or lap | purple/magenta `~#B400FF`–`#FF00FF` | sector cell, fastest-lap marker [14][15] |
| Slower than PB (not invalid), similar pace, current micro-sector | yellow `~#FFD400` | F1-style sector, Lumi delta deadband [8][10] |
| Invalid / no reference / unchanged | grey `~#8A8A8A`, dark panel `~#111111CC`–`#1C1E22E6`, white `~#FFFFFF` numerals, grey `~#9AA0A6` labels | greyed lap time, `-.---`/`--:--.---` placeholders |
Typography: condensed/italic sans, tabular figures, lap `M:SS.mmm` (Sidekick strip shows `1:05.88` 2dp [4]; ACC/tables 3dp), delta signed `+3.57`/`-0.412` always with sign, labels tiny uppercase (`LAST/BEST/PB/DELTA`), current lap largest, best/PB smaller. Panels: near-black translucent, 4–8px radius, 1px dividers, no border glow except shift/dominant-event flash (Sidekick hides sections for dominant events: new best/PB, FFB clip, session ending [2]).

## 5. Behaviour rules worth copying exactly
1. Delta needs reference trace (time vs normalised spline position, interpolated) — not just sector splits [2]; record best valid lap trace, compare at same spline pos.
2. Two signals, don't conflated: cumulative delta (number, sign+colour) vs pacing/rate (bar direction/colour now) [4][5][7].
3. Deadband near zero ⇒ white/yellow/grey, avoid red/green flicker (Lumi yellow [8]; Sidekick-SimHub gradient green→white→red within ±0.5s [20]).
4. Sector logic at split: compare vs PB sector (green), session-best sector (purple, overrides green), else yellow/white; theoretical/optimal = sum of best sectors [6][9].
5. Invalid: flag instantly on cut, lap excluded from best/PB/optimal, delta greys/freezes, end-of-lap dark/red flash, next lap may start invalid if cut gains on entry (ACC convention [18]); outlap/pit lap: no delta [2].
6. Lap-end hold: show final lap + delta vs best ~5s (green faster/red slower/dark invalid [7]) before resetting current timer.
7. Reference choice toggle: session best / PB (persistent per car+track) / optimal / last; label it (`DELTA PB`) — ambiguity is the #1 confusion [2][6][9].

## Images
`timing-ac-performance-delta-widget.jpg`, `timing-ac-performance-delta-realtime.jpg`, `timing-ac-performance-delta-teaser.jpg` (stock AC, Dedoimedo); `timing-sidekick-delta-progress-bar.jpg`, `timing-sidekick-hud-strip.jpg` (Sidekick Extended); `timing-deltabar-1/2/3.jpg` (DeltaBar). Failures: OverTake Sidekick promo PNG returned HTML (recorded, moved on); Steam ACC page fetch 429 — no ACC screenshot captured, ACC section is text-sourced [12]–[19].

## Sources
[1] https://WWW.Dedoimedo.com/games/assetto-corsa-perf-delta-records-improve.html
[2] https://www.overtake.gg/downloads/sidekick.11007/
[3] https://holymod.com/en/assetto-corsa/sidekick/
[4] https://www.nutrimatic.cc/assetto-corsa/sidekick-v1-14/
[5] https://www.overtake.gg/threads/raceessentials-deleted.120981/page-5
[6] https://raw.githubusercontent.com/jamessanford/assetto-corsa-deltabar/master/README.md
[7] https://telemetrick.jw-rs.co.uk/docs/?p=acsectors&id=fuel
[8] https://www.overtake.gg/downloads/lumi-essential-apps.85545/
[9] https://www.xn--mldrsu-esport-wobc.de/en/overlay
[10] https://www.overtake.gg/downloads/f1-broadcast-lap-timer-hud.89099/
[11] https://github.com/parham-srf05/assetto-corsa-phone-delta-display/blob/HEAD/README.md
[12] https://solox.gg/acc-hud-explained/
[13] https://www.gtplanet.net/forum/threads/update-of-sorts.394991/page-7
[14] https://docs.simracertools.com/acc-tools/broadcast-sessions/
[15] https://github-wiki-see.page/m/LennysLounge/ACC-Race-Control/wiki/Live-Timing
[16] https://docs.simracertools.com/acc-tools/telemetry-laps/
[17] https://www.facebook.com/groups/419281756125624/permalink/1956650262388758/
[18] https://docs.google.com/document/u/0/d/1wevnHhQrHjM78iN_v4B7yge21dr5VfDOO8t4D3dJUSY/mobilebasic
[19] https://www.facebook.com/groups/768467712044790/permalink/1230339109190979/
[20] https://github.com/Havner/sidekick-sh

## Replicate in WEB-AC:
- Bottom-centre Sidekick-style strip (dark translucent `~#14161AE6`, radius 6px, condensed tabular numerals): `LAP n | current M:SS.mmm (largest) | delta ±S.mmm + centre-zero pacing bar under it | LAST | BEST/PB`, sector chips S1/S2/S3 right of delta; draggable/lockable like AC apps, scale + opacity settings, F2-style hide cycle.
- Delta engine: store best valid lap time-vs-spline trace (and PB trace in localStorage per track); live delta = now − refTimeAt(splinePos), smoothed pacing = d(delta)/dt over ~0.5s; number green/red by sign (white within ±0.02s), bar green-right/red-left by pacing, length ∝ |delta| clamped ±2s (DeltaBar pill as alternate large mode).
- Sectors: 3 splits (track-defined), chip colours purple session-best > green PB > yellow slower, grey pending, red/dark invalid; theoretical best = Σ best sectors shown in timing panel; micro-sector strip optional.
- Invalid: 4-wheels-off/cut ⇒ current lap time greys + `INVALID` tag, delta freezes grey, lap excluded from best/optimal, 5s end-of-lap flash (green/red/dark), no delta on outlap/pit lap until valid reference exists (`-.---` placeholder, never fake +0.000).
- Reference toggle PB/Session/Optimal/Last with visible label; dominant-event toast (new PB/best, invalid) briefly replacing strip centre.
