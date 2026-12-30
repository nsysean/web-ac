# T7-A5 — Director mode integration (drift / timeattack / drag / career / special)

Scope honoured: only `src/race/director.js` mode sections edited (pit sections
untouched; re-read before each patch while T6 landed pit work) + this report.
No git. `node --check src/race/director.js` OK.

`src/race/modes.js` landed mid-task (DriftScorer / TimeAttackScorer /
DragScorer / evaluateMedal / createModeScorer) — the hookup below is aligned
to its actual API and integration-tested against it, not just the fallback.

## What the director now does

Modes: `practice|timetrial|race|quali|drift|timeattack|drag`
(`DIRECTOR_MODES`, exported `normalizeMode`). **`timeattack` is no longer
aliased to `timetrial`** (aliases: `time-attack`, `ta`; `drag-race`;
`hotlap→timetrial` unchanged). `career`/`championship`/`special` are
session-kind wrappers (below).

### Scoring hookup (defensive)
- Pass `config.scorer` (also `modeScorer|scoring|scorekeeper`, object or
  factory `fn({mode,config,director})`; `config.createScorer` factory).
  Intended: `scorer: createModeScorer(mode, modeCfg)` from `race/modes.js`.
  Director deliberately does **not** statically import modes.js — a broken/
  absent scorer module can never take the director down; game wires it.
- modes.js scorers are fed a flat player state each tick:
  `{slipDeg (derived from vehicle speedMs/lateralMs), speedKmh, progress,
  surface, offTrack, wheelsOff, impactKmh, lanes:{player,opponent:
  {distanceM,speedKmh,staged}}, …ctx}`. Returned events + `snapshot()` are
  merged and applied (score/points, chain, combo/bestCombo, level,
  penaltyPoints, timeLeftSec/clockSec → session clock, lanes
  reactionSec/etSec/trap/splits/foul → RT/ET/package, winner lane id →
  winnerIndex, wins/round synced, finished → session end).
- Scorer events re-emitted via `director.onEvent` with `source:'scorer'`
  (suppressed if `scorer.onEvent` was already set — game subscribed directly,
  no duplicates). Director events forward into `scorer.handleEvent` if present
  (`scorer.onEvent` is modes.js's *output* channel, never called as input).
- A scorer that throws is disabled (`modeWarnings` note) and the built-in
  fallback takes over mid-session. `config.onScore(snapshot, director)`
  called per tick, guarded.
- No scorer ⇒ built-in FITTED fallback scoring (recon constants, labelled):
  drift chain/bank/void/combo/level+time; TA calibration + gate
  points/time + off-track/contact penalties; drag RT/ET/trap/splits.
  Session flow (start/finish/clock) works either way.

### Drift
- Start: running immediately (explicit `countdownSec` honoured), `go` event.
  Clock `driftTimeSec|timeLimitSec|initialTimeSec` default 60 s, 0 = open.
- Finish: clock 0 **once no chain is alive** (chain survives past 0.0,
  level-up bank restores time), `laps` cap (<999), `finishOnTarget` +
  `targetPoints`, `maxDurationSec`, or scorer finished.
- Standings by score desc; `gapSec` = points behind leader (HUD reuse).

### Time Attack
- Start: running immediately. **3 gates/lap**: S/F + `config.gates`
  (default thirds); track 4-sector checkpoints deliberately ignored.
- Calibration lap first (fallback and scorer paths; scorer is only fed
  after the first line crossing so run-up isn't baked into sector 1, and
  the director clock won't kill a still-calibrating scorer).
- Clock: length-estimated calibration allowance, replaced at calibration
  by lap×1.1 (fallback) / scorer `clockSec`; gates extend it.
- Finish: clock 0, lap cap, target, hard cap, scorer finished.

### Drag
- Start: countdown = staging gate (all cars seen + <5 km/h, 7 s stage
  timeout, `requireStaging`/`stageTimeoutSec`) + random stage hold +
  tree (`tree:'pro'` 0.400 s all ambers | `'sportsman'` 0.500 s steps).
  Explicit `countdownSec` skips the staging gate unless opted in.
  `director.tree {type,stage,ambers,green,red,staged}` + `tree`/`staged`
  events; start-lights housing stays dark (total 0).
- False start: >0.5 m movement before green ⇒ `falseStart` event,
  `redLight/foul`, negative RT; no slowdown penalty. Both foul ⇒ later
  leaver wins; foul loses to clean even with faster ET; `dialInMs/Sec`
  bracket breakout supported in fallback.
- Distance source order: `state.distanceM` → progress
  (`dragUseProgress`) → displacement from beam along start heading →
  speed integration. `dragDistanceM` default 402.336. RT (beam clear
  0.3 m), ET, package RT+ET, trap speed (final 20.117 m), splits
  60/330ft, 1/8, 1000ft, 1/4 — interpolated crossing times.
- Finish: all finished, or player finished + others done / 10 s overtime
  (`dragOvertimeSec`), or 60 s timeout (`dragTimeoutSec`), or scorer
  finished. Winner = lowest package among clean finishers.
  `bestOf/rounds`: wins/round tracked, `seriesComplete`,
  `director.nextRound()` re-arms countdown (also calls
  `scorer.nextRound()`); game must re-grid cars between rounds.
- DragScorer tree sync: scorer is fed during countdown; its `treeStart`
  `greenInSec` re-times the director countdown so both greens land
  together (verified RT exact to the tick in integration test).

### Career / special passthrough
- `config.mode:'career'|'special'` or `config.career{…}` /
  `config.special{…}` + `config.event{type,targets,…}`: underlying
  session runs `event.type` (default race); `sessionKind`,
  `career/special/eventConfig` kept and echoed in `lapInfo`, `modeState`,
  standings rows and the `sessionEnd` event. Nested
  `config.drift/timeattack/drag{…}` / `config.modeConfig{…}` supply
  per-mode defaults; flat config wins.
- `targets {bronze,silver,gold}` (or `[b,s,g]`); silver/bronze derived
  from gold for score modes (drift 60/30%, TA 65/40% — inferred ratios,
  same as modes.js). `director.medal` / row `medal`: score ≥ target,
  time ≤ target (hotlap best lap / drag ET), or position (career/special
  race medals P1/P2/P3 even without targets).
- `championshipPoints` from `pointsTable` (default 25,18,15,12,10,8,6,4,2,1)
  when sessionKind is set. Unlock/quota persistence stays upstream
  (modes.js `evaluateMedal`/`SPECIAL_EVENT_SEED` available for results).
- `director.modeWarnings[]`: solo-mode-with-opponents, drag entry count
  ≠ 2, no strip track flagged, unusable/dead scorer.
- New surface: `director.modeState|score|medal|targets|tree|winnerIndex|
  seriesComplete|gates|lapCap`, standings/lapInfo rows carry
  `score/points/chain/bonus/combo/bestCombo/level/penaltyPoints/medal/
  championshipPoints/winner/dragDistanceM/rtMs/etMs/packageMs/
  trapSpeedKmh/splits/redLight/foul/breakout`. New events: `bank`,
  `chainVoid`, `levelUp`, `checkpoint`, `timeAttackCalibrated`, `tree`,
  `staged`, `falseStart`, `dragLaunch`, `dragFinish`, `dragResult`
  (+ scorer events verbatim). All events now carry `raceTimeMs`.
- Regression guard: timetrial `laps:999` now means open-ended
  (`totalLaps:null`, kills the HUD "Lap n/999"); race/quali/practice
  flows unchanged in tests.

## Verification (node, simulated sessions)
- Fallback suite 42 checks: drift chain/combo/bank/void/clock/chain-past-0,
  TA gates/calibration/improvement points/clock death, drag
  staging/tree/RT/ET/trap/splits/winner/false-start/bestOf+nextRound,
  generic scorer apply/events/throwing-scorer fallback, career/special
  wrappers, race/hotlap/quali/practice regression. ALL PASS.
- Integration suite 17 checks vs real `modes.js` scorers: drift score/
  bank/finish, TA calibration/score/clock, drag green sync (RT 250 ms
  exact), winner mapping, wins not double-counted, nextRound/series
  2–0 best-of-3. ALL PASS.
- Two bugs found+fixed by these tests: tree event `type` overwritten by
  `tree.type:'pro'`; DragScorer snapshot top-level `distanceM` (strip
  length) being applied as player distance.

## Wiring needed (not done — outside my file scope)

### game.js
1. `_normalizeConfig` (~L1100): accept `drift|timeattack|drag` (+ aliases
   `time-attack→timeattack`, `drag-race→drag`, career/special passthrough);
   today unknown ⇒ `race` with 11 opponents. Force opponents: drift/TA 0,
   drag exactly 1. Laps: drift/TA default open (don't send 999/3 as a cap;
   director treats ≥999 as open, <999 as a real cap). **Pass through**
   `scorer, career, special, event, targets, targetPoints, driftTimeSec,
   gates, dragDistanceM, tree, bestOf, dialInMs, modeConfig` — the current
   return object drops unknown keys, so none of these would reach the
   director.
2. Scorer creation (~L1381, before `new RaceDirector`):
   `import { createModeScorer } from '../race/modes.js'` and for
   drift/timeattack/drag set `cfg.scorer = createModeScorer(cfg.mode, cfg)`
   (guard try/catch; director fallback covers failure). Align scorer cfg
   with director cfg: TA `gates:[0,1/3,2/3]`, drag `distanceM/tree/bestOf`,
   drift `startTimeSec` = `driftTimeSec`.
3. Countdown flow (~L1439, L2890): `countdownT` and the in-countdown
   branch key off `mode==='race'`; drag must use
   `director.countdownRemainingSec` + `director.phase==='running'` like
   race (else game goes green after 0.6 s while director is still
   staging), and drift/TA should skip the 0.6 s hold (director already
   running; game state can go straight to race). HUD countdown likewise.
4. Grid/spawn (~L1266): drag needs 2 side-by-side lane slots at the beam
   (not staggered grid slots) and a strip track; drift/TA solo spawn at
   pits/line. Director warns via `modeWarnings` if entries/strip wrong.
5. Countdown input/pin (~L2840-2858): `pinTo` during countdown makes
   drag false starts impossible — don't pin in drag (hold via
   brake/handbrake input only, let throttle creep trip the red light);
   AI needs a launch/reaction input model at green.
6. States fed to `director.update` (~L2881): vehicle state already
   carries `speedMs/lateralMs/vx/vz/heading` (drift slip derives from
   these). Add per-entry `distanceM` on a strip (or rely on displacement),
   `wheelsOff`/`offTrack`, and collision `impactSpeed` (m/s) merged into
   the state for drift void / TA contact penalties — currently collision
   events never reach the director.
7. Finish/results (~L2938 `_checkLapAndFinish`, L2328 `_resultsData`):
   director `phase==='finished'` already routes to results; for drag
   best-of, check `director.seriesComplete` first — if false, re-grid
   cars + `director.nextRound()` instead of results. `_resultsData`
   should add `modeState: director.modeState, medal, score, winnerIndex`
   for points/timeslip/medal results screens. Suppress lap/ghost logic
   (`_checkLapAndFinish` lap messages, ghost at L1404) in drift/drag;
   TA ghost off.
8. HUD data (~L3008 `_hudData`): add `d.modeState = director.modeState`,
   `d.tree = director.tree`, `d.timeRemainingMs = director.timeRemainingMs`
   for drift level/time/points/combo stack, TA clock/points/checkpoint
   banner, drag tree/timeslip. `lapInfo` already carries the same fields.
9. Drift entry preset: TC/stability off + drift car default (assists
   currently global; TC fights drifting). TA/drift/drag records
   persistence (best points/ET/medal) — no settings keys yet.

### select.js (+ settings.js / menu.js)
1. `MODES` (~L39): add Drift / Time Attack / Drag cards (CM order:
   Practice, Hotlap, Time Attack, Drift, Drag, Race, Weekend) with rules
   blurbs; `MODE_ALIASES` (~L45) map `time-attack/timeattack→timeattack`,
   `drag-race→drag` (today they'd fall back to race).
2. `SOLO_MODES` (~L51): add `drift`, `timeattack` (opponents 0); drag is
   neither solo nor grid — opponents locked to exactly 1, laps control
   replaced by distance (1/8, 400 m, 1/4, 1000 m) / tree / best-of
   controls. Solo `laps:999` send (~L1247) is now harmless (director
   treats as open) but send no lap cap for drift/TA unless intended.
3. startRace payload (~L1241): include mode-specific fields above
   (`driftTimeSec`, `gates`, `dragDistanceM`, `tree`, `bestOf`,
   `targets/career/special/event` for career/special entries).
4. `settings.js` `RACE_MODES` (~L23) + `RACE_MODE_ALIASES` (~L367):
   add the three modes; **remove `timeattack:'timetrial'`** or lastConfig
   silently rewrites TA to hotlap.
5. `menu.js` `DRIVE_MODES` (~L79): cards already exist but point at
   `practice`/`timetrial` with "not built yet" notes — point `mode` at
   `drift`/`drag`/`timeattack` and update notes; `game.showSelect`
   (~L1045) alias/list must accept them too.
6. Career/special entry points (menu/select): pass
   `{mode:'career'|'special', event:{type,targets,…}, career:{seriesId,
   eventId,…}}` to startRace; director echoes them back in
   `sessionEnd`/`modeState` for unlock/medal persistence upstream.
