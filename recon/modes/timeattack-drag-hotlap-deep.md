# WEB-AC R6 Wave2 — Time Attack / Drag / Hotlap / Practice / Trackday EXACT rules

Reference only, inside `recon/` only. No ripped assets/logos/fonts/verbatim UI to ship;
original/procedural everything in build. Labels: **[AC]** vanilla Assetto Corsa (2014, 1.16.x),
**[CM/CSP]** Content Manager/Custom Shaders Patch de-facto layer, **[ACC]** Competizione
(only where it clarifies a rule AC leaves implicit — do not conflate), **[NHRA/mod]**
real drag / DragRacePro mod (vanilla AC drag is primitive; exact-clone target for a
playable drag mode is NHRA tree, see §3), **[inferred]** WEB-AC formula tuned to anchors,
**[FAIL]** searched, not reliably published.

Prior wave: `special-events-scoring.md` (drift/TA/hotlap medals), `race-weekend-rules.md`,
`hud/lap-timing-sectors-delta.md`. This file goes deep on gates/bonus, tree/staging,
ghost, invalid, practice vs trackday, HUD geometry. Exact internal TA/drag formulas are
**not published by Kunos [FAIL]** — observed anchors + inferred formula are separated.

## 0. Mode taxonomy — exact session types

| Mode | Cars on track | Clock | Score / end | Ghost | Invalid lap? | Source |
|---|---|---|---|---|---|---|
| Free Practice [AC] | solo (vanilla); CM: +AI opponents optional | session timer optional / infinite | none; laps stored, no result screen verdict | no (hotlap only) | yes, practice/quali/hotlap only, not race | [ACC tutorial](https://docs.google.com/document/u/0/d/1wevnHhQrHjM78iN_v4B7yge21dr5VfDOO8t4D3dJUSY/mobilebasic); [Steam penalty thread](https://steamcommunity.com/app/244210/discussions/0/618456760260003944/) |
| Trackday [CM/CSP] | player + AI flood/traffic, pit entry/exit free | open / infinite | none; no grid, no classification | no | lap invalid flag only, no penalty | §5 |
| Hotlap [AC] | solo, flying start / teleport to start | unlimited laps | single best valid lap; medal in special events | **yes, PB ghost** | yes, instant | §4 |
| Time Attack [AC] | solo | countdown, gates add time | points total when clock hits 0 before a gate; medal in events | no vanilla | n/a — point penalties instead | §1 |
| Drag [AC] | player vs 1 AI, 2 lanes | per-run | win/loss per run, series (see §3.1 uncertainty) | no | false start = loss/red | §3 |
| Drift [AC] | solo | countdown + level time | points (prior file) | no | chain void | prior file |
| Race / Weekend | grid AI | laps/time | position | no | no — warning/gas-cut/DT instead | race-weekend file |

CM Quick Drive session list (de-facto UI): Practice, Trackday, Hotlap, Time Attack,
Drift, Drag, Race, Race Weekend, plus online Practice/Qualify/Race sessions.
Realistic Trackday app enumerates CM launch modes exactly: Practice, Qualify, Race,
Hotlap, TimeAttack, Drift, Drag ([GTPlanet](https://www.gtplanet.net/forum/downloads/assetto-corsa-realistic-trackday.7387/)).

## 1. Time Attack — gates, bonus, penalties EXACT

### 1.1 Loop
- Solo, alone on track like hotlap, but **3 checkpoints per lap** at sector lines
  (S/F + 2 intermediate sector boundaries; some tracks' sector placement makes gates
  uneven — learn lines on a sighting lap) + a **countdown timer**
  ([TrophiesHunter First TA](https://trophieshunter.com/games/assetto-corsa-xbox/achievements/first-time-attack),
  [TrueAchievements](https://www.trueachievements.com/a220228/first-time-attack-achievement)).
- No floating rings/gate posts in vanilla: crossing the invisible sector line triggers
  the CHECKPOINT banner (photo `ta-deep-timeattack-checkpoint.jpg`). WEB-AC should add
  subtle posts/line paint as a deliberate readability deviation, or keep invisible for
  exact clone — flag in settings.
- Lap 1 calibrates: first lap is for the game to figure out your pace; points start
  for beating sector times from lap 2 on. Standing-start allowance on lap 1 is part
  of why flat-out lap 1 poisons the run
  ([Steam TA explanation](https://steamcommunity.com/app/244210/discussions/0/619569340997351308/?l=greek)).
- End: timer reaches 0 before next gate → run over, total points = score, medal tier
  shown if any. Achievements: complete 1 lap; complete **10 laps** (requires
  always-improving sectors) ([TrueAchievements Master](https://www.trueachievements.com/a220238/time-attack-master-achievement)).

### 1.2 Bonus formula — observed anchors (exact formula [FAIL] unpublished)
| Observation | Value | Source |
|---|---|---|
| Gate points, good improvement (1–2 s/sector) | **~700–800 pt/gate**, screenshot **+819 pt** | Steam thread; checkpoint photo |
| Gate bonus time, same screenshot | **+3.1 s** added, clock at 48.652 s after | checkpoint photo |
| Gate points, consistent flat-out pace | **+82, even +1 pt/gate**; ±0.1 s/gate at consistent 1:44 Imola GT3 | [Steam Please Explain](https://steamcommunity.com/app/244210/discussions/0/558747287779496655/) |
| Run total, slow-start method | **~12,000 pt** easily; gold in that range | Steam/TA guides |
| Run total, flat-out 2:00/lap | ~4,500 pt, dies ~lap 6 | Steam thread |
| Optimal gate crossing | **2–5 s left** on clock (guide: ~5 s; <2 s reduces points) | [OutATime](https://trophieshunter.com/games/assetto-corsa-xbox/achievements/outatime) |
| Improvement target | beat each sector by **1–2 s/lap** | TrueAchievements Master |

Mechanism (documented behaviour, multiple independent guides agree):
bonus points **and** bonus time are functions of **improvement vs your previous lap's
time for that sector** and remaining time — not absolute pace. Time added is based on
the sector just completed **and** the sector just entered; a great sector followed by
a slightly worse one can starve the next gate. Time is **shaved** each lap to force
eventual pace, so even the slow-start method must end at decent absolute lap times
for gold. Crossing with lots of time spare wastes potential; crossing just in time
can give near-zero/negative effective bonus.

Perverse incentive is the mode's identity: start ~25 s off pace, improve 2 s/sector/lap,
cruise to gold with a slower best lap than a bronze flat-out run. Exact clone must
reproduce this; a pace floor is a labelled deviation (prior file §3).

### 1.3 Penalties
| Offence | Effect [AC] | Notes |
|---|---|---|
| Off-track | **−points** (screenshot penalty counter −22 cumulative) | exact per-incident value [FAIL] unpublished |
| Car damage / contact | **−points** | disable damage/fuel/tyre wear pre-event to avoid |
| Too slow | **−points**; added v0.20 "penalty for going too slow" | trigger ≈ near-stop on straights; guide floor **≥60 mph / 97 km/h on straights**; slow in corners does not trigger |
| <2 s left at gate | reduced gate points | pacing floor, see table above |
| Clock 0 before gate | run ends | no partial-gate credit |

### 1.4 Inferred formula for WEB-AC [inferred, tune to anchors]
```
gates = [0, 1/3, 2/3] of spline (use track sector lines if defined)
lap1: record sector_base[i], no points, generous clock = sum(sector)*1.1
each gate i (lap>=2):
  improve = prev_sector_time[i] - sector_time[i]        # seconds, can be negative
  gate_pts = clamp(400 + 220*improve, 0, 900)           # 1.5s→730, 2s→840≈819 anchor; 0s→400*
  # *to match +1..82 flat-out anchor instead: gate_pts = clamp(60 + 380*improve, 0, 900)
  #   0s→60, 1.5s→630, 2s→820. Pick second for exact-clone authenticity.
  budget_next = prev_sector_time[next] * 0.98            # 2%/lap shave forces pace
  clock = max(clock, 0) + max(0, budget_next - expected_next_sector_time) + clamp(improve,0,3)
  if clock_at_gate < 2: gate_pts *= 0.6
  if clock_at_gate > 8: gate_pts *= 0.7                 # too-early waste (observed, soft)
penalties: off-track (allowedTyresOut exceeded) -50/event, contact impulse -100,
           speed < 97km/h on straight (curvature low) for >2s: -10/s, warning icon flash
end: clock<=0 between gates -> results, medal vs thresholds (gold ~12k scale per event)
```
Calibrate so: flat-out consistent = 50–100 pt/gate, dies lap 5–7; 1–2 s improvement
= 700–850 pt/gate, 10 laps reachable, ~12k total.

### 1.5 TA HUD measurements (from `ta-deep-timeattack-checkpoint.jpg`, 1280×720)
| Element | Geometry (% of screen) | Style |
|---|---|---|
| Top bar (3 cells) | x 36–82% W, y 7.5–16% H, cell h ≈8.5% H | dark grey `rgba(70,75,80,.85)`, square corners, 2px white dividers |
| Cell 1 countdown | stopwatch icon + `48.652"` | white, tabular, 3dp, `"` suffix; turns red <5 s [inferred from guides] |
| Cell 2 points | trophy icon + `2578 pt` | white |
| Cell 3 penalties | yellow warning triangle + `-22` | red numerals |
| CHECKPOINT banner | x 37–81% W, y 16–20% H | red gradient streak, white italic bold caps, centred |
| Bonus sub-panel | x 38–64% W, y 20–27% H | white 85% panel, green `+3.1"` and `+819pt` with small icons |
| Font size | numerals ≈3.2% H (≈23px @720p, scale with H) | light humanist sans |

## 2. Hotlap — rules, invalid, delta

- Solo, unlimited laps, no clock pressure; restart / return-to-pits / teleport to
  start available; score = **single best valid lap**; session best + all-time PB per
  car/track stored. Out-lap from pits or flying start depending on launch; first
  timed lap needs a clean run through S/F.
- [ACC] clarifies the design intent AC shares: hotlap = static/lab conditions reset
  lap after lap for comparable times; practice = free-roam, times stored, no result
  ([ACC tutorial](https://docs.google.com/document/u/0/d/1wevnHhQrHjM78iN_v4B7yge21dr5VfDOO8t4D3dJUSY/mobilebasic)).
  In AC, fuel/tyre wear/damage are session options — hotlap gold runs use min fuel,
  softest tyre (prior file §4).
- Achievements: first hotlap, 10 valid laps. Special-event medals = fixed target
  times (silver ≈ gold +1.5–2%, bronze +3–4% [inferred pattern, prior file]).

### 2.1 Invalid-lap rules EXACT
| Trigger | Hotlap/Practice/Quali | Race (contrast) |
|---|---|---|
| Track cut / off-track beyond allowed tyres out | **lap invalid instantly**, regardless of time gained [ACC wording; AC same behaviour] | warning → gas-cut slow-down → DT/black flag escalation |
| Allowed tyres out | server/session `ALLOWED_TYRES_OUT=2` default (2 wheels may leave legal surface; `-1` disables cut detection) ([server cfg](https://knowledge.wslatl.com/article/assetto-corsa/server-settings-explained), [MintServers](https://mintservers.com/knowledgebase/assetto-corsa-server-configuration-guide)) | same detection, different sanction |
| Cut last corner to gain next lap | next lap invalid too [ACC Zolder/Paul Ricard rule; adopt generally] | — |
| Pit entry / pit lane / reset / teleport | lap invalid / not counted; delta hidden on out-lap and after pit visit (Sidekick rule) | pit stop normal |
| Wrong way / reversing far / pit speeding | penalised in every session type [ACC]; AC: invalid + warning | DT/DQ class |
| Contact/damage | does **not** invalidate by itself in AC hotlap (only cut does) — RSR app stricter than vanilla | — |

Detection is surface-based, not geometric ideal-line: kerbs/green aprons are legal
surface on most tracks, some spots allow 4 wheels off with no penalty, others trigger
on high kerb — per-track `surfaces.ini` valid-track flag decides
([Steam track penalty](https://steamcommunity.com/app/244210/discussions/0/618456760260003944/)).
WEB-AC: tag spline segments/surfaces `valid|kerb|invalid`; count wheels on invalid
surface > allowedTyresOut (default 2) for >0.1 s → invalid. Show red lap time /
"invalid" state immediately, grey the delta, do not update best/ghost.

### 2.2 Delta / sectors
- Live delta vs best (session) and PB: number = cumulative, bar = pacing now;
  green ahead / red behind; purple session-best sector, green PB, yellow slower,
  red invalid (hud/lap-timing file). No delta on out-lap or before first valid lap.
- Format `M:SS.mmm`, delta signed 2–3dp with deadband at zero.
- Photo `ta-deep-hotlap-hud.jpg` **[FAIL: mislabelled in prior wave]** — actually an
  online session with timing apps (left: lap 6/10, current 0:58.632, best 1:25.921,
  last 1:46.062; bottom strip: Delta PB −0.11 green, Best/Last/PB; top-right
  leaderboard + cut warning). Useful for timing-app geometry, **not** vanilla hotlap
  HUD. Vanilla hotlap HUD = movable floating apps (timing/delta/minimap/speedo) +
  ghost; no fixed top bar like TA.

## 3. Drag — vanilla AC vs exact tree

### 3.1 Vanilla AC drag [AC] — primitive, partly [FAIL]
- Added Early Access 0.4: "new bonus track Drag race **1000m and 400m**", "Drag Race
  mode implemented" ([Steam EA changelog](https://store.steampowered.com/news/posts/?feed=steam_community_announcements&appids=244210&enddate=1392395628)).
  So vanilla distances are **400 m (≈1/4 mi) and 1000 m**, not 1/8 mi.
- Player vs single AI car, side-by-side lanes, start lights after a wait on the line
  (players report sitting ~20 s before lights in early builds — bug/loading, not a
  rule), reaction time displayed.
- AI reaction ≈ **1.2 s** consistently; player ~0.5 s by launching on AI rev cue wins
  in equal cars ([AVForums](https://www.avforums.com/threads/assetto-corsa.1563598/page-25)).
  Series length: player assumed "first to 7" — **[FAIL] unverified**, do not hard-code
  as fact; WEB-AC default best-of-5/7 selectable.
- Vanilla has **no** synchronised Christmas tree, no staging beams, no reliable
  reaction judging, no splits/timeslip — DragRacePro's whole pitch is adding those
  ([DragRacePro](https://www.dragracepro.com/)). Exact clone of vanilla = boring and
  broken; build NHRA tree below and label it the mod/real spec.

### 3.2 Christmas tree / staging EXACT [NHRA/mod]
| Element | Rule |
|---|---|
| Pre-stage beam | front tyre ~**7 in / 180 mm** behind start line; top bulb lit |
| Stage beam | front tyre on start line; second bulb lit; car officially ready. Shallow stage = barely breaking beam (more rollout, better RT); deep stage = roll through until pre-stage bulb out |
| Courtesy staging | both pre-stage before either fully stages (mod: courtesy light guides MP staging) |
| Stage timeout | once one staged, opponent has set time to stage or DQ/red — NHRA ~7 s, some tracks 10 s after both pre-staged + one staged |
| Random delay | after both staged, short random hold before ambers (anti-anticipation) |
| Pro tree (.400) | **all 3 ambers flash together, green +0.400 s**; heads-up classes |
| Sportsman/full tree (.500) | **ambers sequential 0.500 s apart, green +0.500 s after last amber**; bracket/handicap |
| Red light | leave stage beam before green → red instead of green, foul, lose round. Both early: green given to driver who left last, they can still win |
| Reaction time RT | green → front tyre clears stage beam. `.000` perfect; negative = red (e.g. −.006). **Not** part of ET |
| Elapsed time ET | leave stage beam → cross finish. Winner (heads-up) = lowest **RT+ET** (first to finish) |
| Trap speed | average over final **66 ft / 20 m** before finish |
| Splits | **60 ft (18.3 m), 330 ft (100.6 m), 1/8 mi (201.2 m), 1000 ft (304.8 m), 1/4 mi (402.3 m)**, speed + ET live (DragRacePro HUD) |
| Bracket/dial-in | predicted ET; handicap start = dial difference; breakout = ET < dial → lose (double breakout: closer to dial wins); package = RT + (ET − dial) |

Sources: [ClassicCarsArena tree](https://classiccarsarena.com/magazine/features/how-drag-racing-works-christmas-tree),
[drag racing overview](https://web-wp.archive.org/web/20221003043228/https://infogalactic.com/info/Drag_racing),
[Thunder Valley handbook](https://racethundervalley.com/s/TV-Drag-Racing-Fundamentals-Handbook-2026-V1.pdf),
[DragRacePro](https://www.dragracepro.com/), [RacelineGames](https://racelinegames.com/blog/how-does-drag-racing-work/).
Diagrams: `ta-deep-tree-diagram.jpg`, `ta-deep-drag-splits-diagram.jpg` (original).

### 3.3 Drag HUD (DragRacePro photo `ta-deep-dragracepro-tree.jpg`, 1280×720)
| Element | Geometry | Content |
|---|---|---|
| Left/right timeslip panels | x 0–9.5% and 90.5–100% W, y 5–42% H | black panels, rows: Dial, +/−, Pack, RT (green), 60′, 330′, 1/8, speed, TT (yellow) |
| Top-centre stage indicator | x 42–58% W, y 5–15% H | driver names, yellow pre-stage/stage dots, `PRE STAGE / STAGE`, START button |
| 3D tree | trackside centre-right, between lanes ahead | working tree + scoreboards + staging sensors in world |
| Track label | top-right | `ks_drag (201.17, '1/8mi')` — mod track, 1/8 mi layout |

Vanilla drag HUD [FAIL no clean screenshot found]: start lights overlay + reaction/
result text only. WEB-AC HUD = DRP layout above, original styling.

### 3.4 Launch mechanics for WEB-AC
Hold brake + throttle (launch control / clutch bite), release on last amber (sportsman)
or amber flash (pro) accounting rollout: tyre must clear beam, so launch input precedes
green by car response + rollout (~0.1–0.3 s). Wheelspin/slip at launch costs 60 ft —
the split that decides most equal-car runs. AI RT: vanilla 1.2 s is a sitting duck;
use difficulty-scaled RT distribution (easy 0.35±0.15, pro 0.08±0.05 [inferred]) and
label deviation from vanilla.

## 4. Ghost EXACT

| Aspect | Vanilla AC | CM/CSP + apps |
|---|---|---|
| Availability | **Hotlap mode only**; appears after one successful valid lap; tick-box in hotlap session options | CSP hotlap rework: multiple ghosts, any car, manage in menu |
| Reference | your **personal best** lap for that car/track, stored in `Documents/Assetto Corsa/ghostcar`, deletable per record in profile | 5 best + 5 last laps kept; ghost includes setup, conditions, telemetry; load weather to match; filter by tyre/car |
| Opacity | `system/cfg/ghost_car.ini` **`MAX_OPACITY`** (0 = off) ([Steam](https://steamcommunity.com/app/244210/discussions/0/2217311444337781474/), [Kunos forum](https://www.assettocorsa.net/forum/index.php?threads/option-to-disable-ghost-car-please.36167/)) | CM Settings > Assetto Corsa > System > Ghost car: opacity + **advantage** (head-start seconds slider, type value manually; 2–3 s recommended so it doesn't clip/block view) ([OverTake](https://www.overtake.gg/threads/cant-see-ghost-car.201143/)) |
| Collision | none — drive through it | none |
| Recording stop | invalid/messed-up lap does not become ghost | CSP: recording stops on messed-up laps, pits, stationary too long; GhostLab logs saved/slower/invalid/pit per lap |
| Fade near player | [FAIL] vanilla exact distances unpublished | GhostLab default: **fade from 12 m, gone under 4 m**, adjustable; see-through light-blue or full-car look, opacity adjustable ([GhostLab](https://github.com/bilelky/GhostLab)) |
| Delta vs ghost | performance/delta app vs best lap spline position | GhostLab delta at same lap point, green ahead; TA-style: beat ghost on valid lap → your lap becomes ghost at the line |
| Touge/point-to-point quirk | ghost activates only after full run + return to pits + cross start; delay 8–30 s reported — use advantage slider | same |

WEB-AC ghost spec: record at fixed 20–30 Hz (pos, heading, steer, wheel speeds);
interpolate playback synced to S/F crossing + advantage offset; opacity slider
0–1 default ~0.45, fade 12 m→4 m to 0; no collision/shadow casting optional;
replace only on valid lap beating reference; persist per car/track/layout in
localStorage/IndexedDB; show ghost lap time + delta. Diagram `ta-deep-ghost-fade-diagram.jpg`.

## 5. Practice vs Trackday EXACT

| Aspect | Free Practice [AC/CM] | Trackday [CM/CSP] |
|---|---|---|
| Purpose | solo setup/testing, learn track | open session with other cars, no race format |
| Other cars | vanilla: none. CM: AI opponents can be added but they behave as race AI | AI flood: cars cycle around player (spawn ahead/behind, despawn far) for constant traffic; or Traffic Planner in Practice for spawned traffic plans ([ACMods traffic](https://acmods.net/guides/how-to-add-traffic-in-assetto-corsa/)) |
| AI behaviour | racing line, race pace | cruise/yield: Realistic Trackday app — yield to faster car to one defined side (Nordschleife convention), overtake other side, return to line; AdvancedIA trackday profile: move aside, spread out ([OverTake AdvancedIA](https://www.overtake.gg/downloads/advancedia-%E2%80%93-human-like-ai-opponents-for-assetto-corsa.88581/)) |
| Start | pit box, drive out | pit box / pit lane, join flow; no grid, no lights |
| Timing | laps timed, best stored, invalid flagged | laps timed informally; Touristenfahrten-style bridge-to-gantry possible on point-to-point layouts |
| Penalties | invalid lap only | none (etiquette only); wrong-way optionally allowed for two-way traffic layouts (CSP New AI Behaviour) |
| Settings that matter | session length/infinite, grip, weather/time, fuel/tyre/damage rates, assists, penalties on/off | opponents count (≤ pit boxes−1), AI strength 80–100% (never <80% for traffic — buggy), aggression 0–100%, fuel off (traffic runs dry + respawns blocking), damage off recommended ([LA Canyons guide](https://www.modland.net/assetto-corsa-mods/tracks/la-canyons.html)) |
| Online equivalent | Practice session in server rotation, pickup mode, loop mode, `INFINITE=1` practice | trackday/freeroam server: practice-only loop, AssettoServer AI traffic |

Session realism settings shared across modes [AC]: time of day, weather preset,
ambient temp, time multiplier, track grip (Dusty→Optimum + rubbering), fuel rate,
damage %, tyre wear %, slipstream, tyre blankets, penalties, false-start rule
(`START_RULE` 0 locked grid / 1 teleport to pits / 2 drive-through, teleport instead
in ≤3-lap races).

## 6. Cross-mode HUD summary + measurements

| Mode | Fixed HUD layer | Floating apps | Key colours |
|---|---|---|---|
| Time Attack | top-centre 3-cell bar + checkpoint banner (§1.5) | minimap, speedo/gear, delta | red banner, green bonus, yellow warning, red penalty |
| Hotlap | none fixed | timing (cur/last/best/PB), delta bar, minimap, speedo; ghost in world | green delta ahead, red behind/invalid, purple best sector |
| Drag (mod spec) | left/right timeslip panels + top-centre stage (§3.3) | speedo/gear; 3D tree in world | amber/green/red bulbs, green RT, yellow TT |
| Practice | session timer (optional) | timing, tyres, minimap, speedo | invalid lap red |
| Trackday | none / session timer | relative/standings optional, minimap, speedo | — |

General: AC HUD = movable floating apps from right-edge bar; scale all HUD text as
% of screen height (TA numerals ≈3.2% H); tabular numerals everywhere timing appears;
`M:SS.mmm` laps, `SS.mmm"` TA countdown, RT/ET 3dp seconds.

## 7. Failures / unknowns recorded
- TA exact bonus/penalty formulas: unpublished [FAIL] — anchors + inferred formula §1.4.
- Vanilla drag series length ("first to 7"), exact start-light timing, clean vanilla
  drag HUD screenshot: unverified [FAIL].
- Vanilla ghost fade distances / default MAX_OPACITY value: unpublished [FAIL];
  CSP/GhostLab defaults used and labelled.
- Prior-wave `events-hotlap-hud.jpg` is an online timing-apps shot, not hotlap (§2.2).
- DragRacePro site scrape returned only logo/favicon images (deleted); tree photo is
  the YouTube thumbnail instead. No practice/trackday screenshot obtained — HUD for
  those modes is app-based, no fixed layer to photograph.

## Images (reference only, `../images/modes/`, all ≤1280w JPEG q80 <300KB)
`ta-deep-timeattack-checkpoint.jpg` (TA HUD, measured §1.5),
`ta-deep-hotlap-hud.jpg` (timing apps, mislabel noted §2.2),
`ta-deep-dragracepro-tree.jpg` (DRP drag HUD §3.3),
`ta-deep-tree-diagram.jpg`, `ta-deep-gates-diagram.jpg`,
`ta-deep-ghost-fade-diagram.jpg`, `ta-deep-drag-splits-diagram.jpg` (original diagrams).

Replicate in WEB-AC:
1. **Time Attack**: 3 sector gates/lap (invisible lines + optional posts), lap-1 calibration, countdown, gate pts/time from improvement-vs-prev-sector with 2%/lap budget shave (§1.4 second formula for authenticity), penalties off-track/contact/slow (<97 km/h straights), end at clock 0, medal thresholds ~12k gold scale, HUD exactly §1.5 geometry (36–82% W top bar, red checkpoint banner, green bonus panel).
2. **Hotlap**: solo unlimited, best valid lap only, invalid on >2 wheels on invalid surface / pit / reset / last-corner cut (next lap too), red invalid state + grey delta, sector colours purple/green/yellow, PB ghost (§4 spec: 20–30 Hz record, advantage offset, opacity slider, 12 m→4 m fade, replace only on valid faster lap, persist per car/track).
3. **Drag**: 400 m + 1000 m vanilla distances plus 1/8 mi option; NHRA tree (pre-stage 180 mm, stage, random hold, pro .400 / sportsman .500 selectable, red-light foul, stage timeout 7 s), RT/ET/trap (66 ft) + splits 60/330/1/8/1000/1/4, timeslip HUD §3.3, best-of-N series selectable, AI RT difficulty distribution (label deviation from vanilla 1.2 s), bracket/dial-in as stretch.
4. **Practice**: solo, pit start, optional session timer/infinite, laps+invalid flag, full realism settings (grip/weather/time/fuel/tyre/damage/assists/penalties/false-start rule).
5. **Trackday**: pit start, AI flood traffic cycling around player (strength 80–100%, aggression slider, fuel/damage off defaults), yield-to-faster AI behaviour, no grid/classification/penalties, optional wrong-way traffic.
6. **Shared**: `allowedTyresOut=2` surface-validity system, tabular timing formats, HUD text scaled %H, mode select cards showing rules summary (gates/tree/ghost/invalid) before launch.
