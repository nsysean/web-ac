# AC HUD — Standings / Position / Gaps / Leaderboard apps (recon R2-8)

Reference only. Original AC (Kunos) has no single fixed tower: apps are movable/pinnable
windows chosen from the right-edge app bar, so "position" = user layout; community apps
converge on left tower + bottom-left/right relative + top-left position chip. Vanilla
pieces: **F9 position overlay** (cycles modes/off), **Leaderboard** app, **Realtime** app
(cars ahead/behind + time gap in a race; lap times solo)
([FAQ](https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/),
[gap thread](https://www.overtake.gg/threads/gap-to-opponents.118156/)).
Kunos Realtime colours: quali/practice by leaderboard position, race by current position
([v1.14 notes](https://www.overtake.gg/threads/ac-v1-14-and-ready-to-race-dlc-released.135891/)).
Its distance/speed gap estimate visibly breathes in corners — the main complaint every
replacement app fixes.

## Images (this folder set, `../images/hud/`)

| File | Shows |
|---|---|
| `standings-myhud-full-standings.jpg` | Full multiclass table, 21 rows, class chips, interval |
| `standings-myhud-relative-mfd.jpg` | Relative MFD crop: 4 ahead / player / 3 behind |
| `standings-myhud-overall-mfd.jpg` | Class-only Overall MFD, leader pinned |
| `standings-myhud-cockpit-position.jpg` | In-car: top-left position/timing, bottom-left relative |
| `standings-turbo-hud.jpg` | TURBO-HUD: leaderboard TL, relative TR, session TC, map under each |
| `standings-icorsa-cockpit.jpg` | iCorsa: standings TL, relative/map right, black-box centre |
| `standings-icorsa-class-colours.jpg` | iCorsa per-car-model class + colour-picker settings |

Failed downloads (recorded, moved on): OverTake inline image paths e.g.
`https://www.overtake.gg/downloads/substanding-extended.51973/widget_overview.png`
returned 404 HTML to direct fetch; `http://i.imgur.com/3VxY4he.jpg` (original SubStanding
max-drivers shot) timed out. SubStanding visuals below are from its page text, not pixels.

## Layout / colours / typography (observed)

- **Tower**: full-height left column or near-full-width translucent dark panel
  (`rgba(10,14,20,.55–.8)` feel, scene visible through it), zebra rows (alternating
  slightly lighter grey), thin/no row borders, ~26–30px rows at 1080p in MyHud full table.
  Header row: tiny uppercase grey labels (`POS. DRIVER NAME CAR NO. BEST/Lap Total time
  LAPS Interval`), right-aligned numerics.
- **Position chip**: solid blue rounded rect, white bold number, fixed ~34px wide;
  **P1 chip gold/yellow with black text**; player row = saturated dark-blue full-row
  highlight (full table) or white position chip (MFD Overall) — player identity never
  relies on class colour alone.
- **Class chip**: small rounded rect, black bold 2–4-char label on saturated fill, directly
  left of white car-number chip. Observed palette (MyHud shot): `P1` purple, `P2` green,
  `GT3` orange, `TCR` pink/magenta, `CUP` cyan. iCorsa/others make class+colour per car
  model user-editable (colour-dot picker row) because AC/CSP exposes no standard class
  property — detection is by car-ID mapping/tags
  ([iCorsa](https://www.overtake.gg/downloads/icorsa-iracing-style-hud-black-box-menus.90082/),
  [Multiclass Relative](https://github.com/toastbuilds/assetto-corsa-multiclass-relative/blob/HEAD/README.md)).
  Alternative encoding: 2–8px (default 4px) class-colour stripe at row's left edge +
  `>` player marker on bright row (Multiclass Relative, warm amber-on-graphite theme).
- **Type**: condensed/humanist sans, bold driver names (initial + surname, truncated with
  ellipsis at fixed column width), regular car name in muted white, tabular figures for
  all times/gaps so columns don't jitter. Relative rows bigger/bolder than full-table rows
  (glanceability while driving vs. reading in pits).
- **Relative placement**: bottom-left above dash (MyHud cockpit), top-right (TURBO-HUD),
  right-mid (iCorsa). Player row centred when field allows (4 ahead / 3 behind in MyHud
  MFD; configurable 1–10 each side elsewhere), separated by hairlines above/below player.
- **Position widget** (compact, top-left): big `2/7` (pos/field), driver no. chip `58`,
  3-letter name `MYK`, current lap big red/orange when invalid/slow, `BEST/LAST/PRED`,
  laps done; multiclass adds class pos + overall pos
  ([MyHud](https://github.com/xMyKell/MyHud)). SubStanding's equivalent is a tiny
  standalone `P`-number widget per scope (global/class/same-car).

## Behaviour

### Two orderings — never conflated
| Widget | Order | Gap reference | Includes lapped/pit cars |
|---|---|---|---|
| Standings/Leaderboard | Race classification (laps + progress) | Leader (GAP) and/or car ahead (INT) | Yes, flagged |
| Relative/Realtime | Physical track order (`lapCount+spline`) | You (`0.0`/`—` on your row) | Yes, mixed in, lap-diff marked |
| Overall/Class MFD | Classification filtered to your class, class leader pinned | Class leader | Class only |
| Position chip | — | — | `pos/field`, class pos in multiclass |

Lumi names these Classification vs Track mode explicitly; Track mode surfaces lapped,
pit-lane, pit-exit and retired cars
([Lumi](https://www.overtake.gg/downloads/lumi-essential-apps.85545/)).

### Gap formatting (observed + documented)
- Leader / self: `—` (em dash), never `+0.000`.
- Interval to car ahead, 3 decimals, orange: `+9.771`, `+0.826`. Gap-to-leader same style;
  TURBO-HUD shows both columns labelled `INT` / `GAP`
  ([TURBO-HUD](https://www.overtake.gg/downloads/turbo-hud.89600/)).
- Relative: **1 decimal** (`+3.6`, `+0.1`, `-0.2`) — precision deliberately dropped for
  glance reading; cockpit shot shows `+29.1 … -53.7` at same precision.
- **Sign convention conflicts across apps** (pick one, label it): MyHud = orange `+`
  ahead / cyan `−` behind; Multiclass Relative = `−` ahead / `+` behind; SubStanding
  Extended dropped `±` entirely and encodes direction by colour only.
- Lap-down replaces seconds: `+2 laps`, `+3 laps` (orange); relative uses bracketed
  `-1L`/`+1L` beside the physical gap (Multiclass Relative) or `(±n)` toggle (SubStanding).
- No data yet: `—` for best/total, `0` laps; estimated gaps marked `~` (Retro UI
  Leaderboard) or `…` while history warms up — never fake precision
  ([Retro UI](https://github.com/toastbuilds/assetto-corsa-retro-engineering-hud)).
- Session-dependent columns: practice/quali = best lap (+ gap to pole/best); race =
  interval/gap + laps + total time. Race intervals often update at sector crossings only
  (MyHud), relative updates continuously. Position-change `▲/▼` badges; TURBO-HUD waits
  until sector 1 before tracking to avoid false grid deltas. Fastest lap purple,
  personal best green, invalid lap red (MyHud timing/standings).

### Gap calculation (why numbers differ between apps)
SubStanding Extended (the long-standing reference,
[page](https://www.overtake.gg/downloads/substanding-extended.51973/),
[original](https://www.overtake.gg/downloads/substanding.4998/)): 50m micro-sectors per
car; relative = live estimate from your best-lap micro-sector pace (updates even stopped/
in pits); standings = real interval (time since leader passed follower's micro-sector,
so INTs need not sum to GAP); fallback = distance/speed (the jittery Kunos method).
Known breakage: race start, pit teleport — fallbacks heal after a lap. Modern apps:
crossing-timestamp interpolation + ~0.4s exponential smoothing, order never smoothed.

### Colour semantics
| Meaning | SubStanding Ext (relative) | MyHud | Multiclass Relative |
|---|---|---|---|
| You | cyan | white chip / blue row | bright row + `>` |
| Ahead, same lap | orange | orange `+` | neutral, `−` gap |
| Behind, same lap | green | cyan `−` | neutral, `+` gap |
| Ahead, lapped you | yellow | — | red row + `-1L` |
| Behind, you lapped them | blue | — | teal row + `+1L` |
| Teammate / rival | cyan / magenta (name lists) | — | — |
| Faster class closing behind | — | — | warning row + `FAST` tag |

Colour fades to white with distance beyond a configurable `colorDistance`; lapped rows
also get lower-alpha text. Original SubStanding used green-front/red-behind — semantics
have flipped between generations, so colour alone is not a stable language: pair with
sign/position. Broadcast towers (AFO) add places gained/lost, surname/3-letter modes,
accent colour + row transparency, hide-rows-keep-header, delay-until-sector-1
([AFO](https://www.overtake.gg/downloads/afo-broadcast-hud.89394/)).

### Pit / status indicators
- `PIT` text tag on row (Lumi, RSG, Multiclass Relative — pit cars stay visible by
  default, filtering is a separate toggle); MyHud shot shows small yellow `P` badge after
  class chip; SubStanding shows in-pit + **pit-stop count** column; AFO/CMRT-style towers
  show stop count + tyre compound (+ tyre age in broadcast variants).
- `RET` for retired (Lumi); penalty badges red/white `SG`/`DT`/`DSQ`/`P` (MyHud Real
  Penalty); tyre compound as short letter/code column, colour-editable per compound (AFO).
- Standings row anatomy (SubStanding Ext, canonical 12 fields): position, class
  indicator, car badge/livery/mini-skin, nation flag, name, tyre, pit count, interval,
  gap, best, last, latest sectors. Every field individually toggleable per widget;
  "always show top X" pins leaders above the local group with a split separator —
  widget height therefore changes with your position (bottom-anchor option).

### App comparison (data)
| App | Type | Standings scopes | Relative | Notable |
|---|---|---|---|---|
| Kunos Realtime/Leaderboard/F9 | vanilla | overall | yes | jittery gaps, movable apps |
| SubStanding (2015) / Extended (2022) | Python/CSP | global/class/same-car + pos widgets | Ext only | micro-sector gaps, rivals/teammates, mini-skins |
| ptracker | Python+exe | leaderboard section | deltas | rank, badge, tyre, best; server stats |
| TURBO-HUD (2026) | CSP Lua | P/Q/R + session clock/temps/grip/flag banner | yes | INT+GAP, ▲▼, click-to-focus, lapping colours |
| MyHud (2026) | CSP Lua | full + class Overall MFD | MFD 4/3 | ACC function, LMU look, purple FL, penalty badges |
| iCorsa (2026) | CSP Lua | session screen + black box + widget | yes | iRacing look, class colours/shapes, filters |
| Lumi Essential | CSP Lua | Position: classification/track | yes | PIT/RET, first-name relative |
| RSG HUD | CSP Lua | full, gap leader+ahead, PIT, laps/time left | yes | dark panels, yellow accent |
| AFO Broadcast | CSP Lua | broadcast tower | — | gained/lost, tyre colours, spectate click |
| ACF Race Control | CSP Lua | class + multiclass relative | yes | LMU-inspired, race-control flags |

Sources for table rows: [SubStanding Ext](https://www.overtake.gg/downloads/substanding-extended.51973/),
[TURBO-HUD](https://www.overtake.gg/downloads/turbo-hud.89600/),
[MyHud](https://github.com/xMyKell/MyHud),
[iCorsa](https://www.overtake.gg/downloads/icorsa-iracing-style-hud-black-box-menus.90082/),
[Lumi](https://www.overtake.gg/downloads/lumi-essential-apps.85545/),
[RSG](https://www.overtake.gg/downloads/rsg-hud-%E2%80%93-real-sim-gauges-all-in-one-lua-hud-for-assetto-corsa-csp.88065/),
[AFO](https://www.overtake.gg/downloads/afo-broadcast-hud.89394/),
[ACF](https://www.overtake.gg/downloads/acf-race-control-%E2%80%93-advanced-race-management-for-assetto-corsa.89298/),
[ptracker](https://www.drivingitalia.net/index.php?/tags/ptracker/).

## Replicate in WEB-AC:
- Two widgets, not one: (1) left **standings tower** (classification order; blue pos chip,
  gold P1, class chip + car-no. chip, name, tyre, pit count/`PIT`, `INT` + `GAP` 3-dec
  orange, laps; leader `—`, lap-down `+n laps`, player row blue-highlighted, top-3 pinned
  with split separator when player is deep in field); (2) bottom-left **relative**
  (physical order, player centred 4 ahead/3 behind, 1-dec gaps, hairlines around player).
  Plus top-left compact position chip `pos/field` (+class pos if multiclass).
- Fix ONE sign convention and show it in the header: recommend MyHud-style
  orange `+` = ahead, cyan `−` = behind for relative; standings gaps always `+`.
  Pair colour with sign (colour semantics flipped historically).
- Class colours: per-class saturated chips (P1 purple, P2 green, GT3 orange, TCR pink,
  CUP cyan as starting palette), data-driven from car→class map with `UNKNOWN` grey
  fallback; player identity via row highlight/`>` marker, not class colour.
- Session-aware columns: quali/practice = best + gap-to-best (purple fastest); race =
  INT/GAP/laps/pit. `▲▼` position delta suppressed until sector 1 / lap 1 complete.
- Gap engine: micro-sector/crossing interpolation with ~0.4s smoothing; mark estimates
  `~`, no-data `—`; handle pit teleport/start by freezing to last sane interval, heal
  next crossing. Relative must include lapped + pit cars with `PIT`/`±nL` tags and
  dimmed lapped rows; faster-class-closing `FAST` warning optional.
- Style: translucent near-black zebra panel, condensed sans, tabular numerals,
  right-aligned time columns, uppercase micro-headers, bold names truncated, ~28px rows
  (tower) / ~34px (relative); all fields toggleable, scale/opacity/anchor configurable,
  click row = spectate/focus if WEB-AC supports it.
