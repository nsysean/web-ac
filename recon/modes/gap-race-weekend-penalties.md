# WEB-AC gap audit — Race weekend / penalties / pit (WAVE3 R6)

Sources audited: `recon/modes/race-weekend-rules.md` (target spec, incl. its
"Replicate in WEB-AC" director spec), `recon/hud/flags-penalties-pit-ers-deep.md`
(message catalogue §2, quick pit menu §3.1, MFD §4), and code
`src/race/director.js` (1168 lines), `src/race/timing.js` (789),
`src/race/ai.js` (565). Recon-only; line refs are to those files as read.

## What already exists (do not rebuild)

Single-session `RaceDirector` is substantial: modes race/practice/timetrial/quali
(`director.js:101-108`), 5-red start lights + random 0.2–1.5 s hold
(`:212-231,642-656`), jump-start detection (`:658-686`), checkpoint-validated
laps, cut invalidation + 5 s slowdown with give-back (`:713-754,802-833`),
quali 120% overtime (`:449-473`), race overtime after leader (`:479-483`),
yellow/blue/black/chequered flags (`:1110-1165`), classification with time
penalties and DSQ-last (`:1028-1108`), `gridOrder` for quali→race (`:295`),
rich standings rows (`:297-331`). `timing.js` is stronger than the director
surfaces: sectors, delta/predicted/pacing, theoretical best, invalid-lap
sector rollback (`timing.js:259-392,408-433`). AI holds on grid until `go`
and launches after a 0.1–0.4 s delay (`ai.js:41,341-350`).

The gaps below are therefore mostly *weekend orchestration, pit system,
penalty serving, and results presentation data* — plus two live bugs.

## Ranked gaps

### P0 — broken or weekend-blocking

1. **Pit state is stale: `inPit` is never updated during a race (bug).**
   `e.inPit = s.surface === 'pit'` runs only in `_placeOnGrid`
   (`director.js:700`), called during countdown / first sighting
   (`:394-398,762-766`). `_process` updates `surface`/`lateral` (`:776-778`)
   but not `inPit`. Consequences: pit-lane speeding (`:836`) can never fire
   for a car gridded on track; the pit lane is not exempt from track-limits
   (`:811` checks the same stale flag, so a wide pit lane can register as a
   cut); stopped-in-pits can raise a yellow (`:858`). Fix is one line in
   `_process`, but every pit feature below depends on it.

2. **No race-weekend state machine.** Director phases are only
   `countdown|running|finished` (`director.js:18,231,520`) for one session.
   Missing vs spec §1/Replicate: `PRACTICE → RESULTS → QUALIFYING → RESULTS
   → GRID_WAIT → LIGHTS → RACE → OVERTIME → CLASSIFICATION → RACE2/LOOP/EXIT`,
   results-splash auto-advance (`resultScreenSec`), "Next Session" skip,
   reversed-grid Race 2 (`REVERSED_GRID_RACE_POSITIONS`), loop mode,
   join rules (`IS_OPEN`), dynamic-track grip carry-over. `gridOrder`
   (`:295`) is the only hand-off, and reusing it means rebuilding entries —
   `gridPosition` resets to entry order (`:194`) and nothing carries
   (penalties, best laps, tyre sets). Needs a `WeekendDirector` wrapper
   owning session sequence + config, instantiating `RaceDirector` per session.

3. **No pit stop system at all.** No entry/exit lines, pit box, quick pit
   menu (presets 1/2/3, `ADD LITERS`, `COMPOUND`, pressures LF/RF/LR/RR,
   `REPAIR BODY/SUSPENSION/ENGINE` — flags-deep §3.1), service timer
   (fuel/tyres/repair, parallel vs sequenced), mandatory pit window
   (`pitWindow {start,end,unit}`), pit-stop count, or limiter enforcement
   (director comment admits "forced limiter is the game's job", `:834-835`;
   no limiter signal is exposed in `lapInfo` beyond `pitSpeedKmh`, `:366`).
   AI has no pit behaviour either (no fuel/tyre/strategy input in `ai.js`).
   A mandatory-stop race or any endurance format is currently unbuildable.

4. **Penalties are converted to time, never served.** Drive-throughs exist
   only as `+20 s` bookkeeping (`director.js:744-754`, comment: "no pit
   serving in the director"); jump-start DT is `+20 s` (`+10 s` if ≤3 laps,
   `:671-673` — spec says teleport if ≤3 laps, race-weekend §3). No penalty
   queue `{type:W|DT|SG10/20/30|TIME|DSQ, lapsToServe:3, issuedLap, reason}`,
   no serve-by countdown, no unserved-in-3-laps → DSQ (strict) / +30 s
   (casual), no stacking escalation (DT+DT → SG30), no final-lap → post-race
   time distinction, no stop-and-go. HUD therefore cannot show the pinned
   penalty banner + laps-to-serve that flags-deep §2 (#3,#16) requires —
   `penaltyText` only covers the slowdown (`:547-553`).

5. **Race ends the instant the player finishes.** `playerDone` short-circuits
   overtime (`director.js:475-483`): if the player wins, AI cars get no
   chequered-flag lap and classification falls back to `estimatedMs`
   (remaining distance × reference lap + penalties, `:1036-1041`), which can
   reorder cars vs their on-track order. Spec: leader finish → overtime
   window → classify by laps then time (race-weekend §1, Replicate §7).
   Also unfinished cars must complete full `totalLaps` to be `finished`
   (`:960-975`) instead of finishing their current lap after the leader.

### P1 — wrong vs AC/spec, or fairness-visible

6. **No timed race format.** Race is laps-only (`totalLaps`, default 3,
   `:133-136`); no `raceMode=laps|time`, `raceMin`, or `RACE_EXTRA_LAP`.
   Practice defaults open-ended and quali to 5 min (`:138-143`) vs spec
   defaults practice 10 / quali 10. Config surface also lacks
   `gridWaitSec` (countdown default 3 s, `:209`, compresses 5 reds into
   <3 s — AC 1 s intervals need ≥~6.5 s per the code's own comment
   `:213-215`), `resultScreenSec`, `allowedTyresOut`, `pitWindow`,
   fuel/tyre/damage rates.

7. **Jump-start rules are labels, not behaviours.** `startRule:'locked'`
   imposes no lock — it only suppresses the penalty (`:418-419,670-675`);
   `'teleport'` is +30 s, no teleport to pits; `'driveThrough'` is +20 s
   *plus* the 5 s slowdown from lights-out (`:418-420`), a double penalty
   AC/Real Penalty don't apply. Detection is forward-creep >0.5 m from
   first-seen `gridProgress` (`:658-666`): creep before the first countdown
   sample is invisible, reversing/rolling back is ignored, no grid-slot
   offset/angle check (ACC 0.3 m/30° → +5 s), no formation/rolling start.
   `reactionMs` is broken: set only in `_placeOnGrid` during countdown when
   `raceTimeMs` is still 0 (`:696-699`), never in `_process` after GO — it
   is always 0 or null.

8. **Track-limits model is centre-of-car, not wheels-out / time-gained.**
   Cut = lateral beyond `width/2 + 1 m` or grass/gravel/sand/runoff surface,
   >50 km/h, sustained 0.4 s (`:802-820`). No `allowedTyresOut` (kerbs =
   track is only implicit), no microsector time-gained test, so a harmless
   wide exit at speed and a genuine shortcut are treated alike, while a
   slow-speed shortcut under 50 km/h is free. Warnings undercount: the
   `fresh` gate (`:714-717`) means repeated cuts on an already-invalid lap
   don't increment `warnings` until the slowdown expires. Ladder is every
   4th warning casual / 3rd strict (`:746`) vs Real Penalty 5 allowed, 6th
   = DT and ACC 3 warnings = DT (race-weekend §4b/4c). Give-back is
   <55 km/h for 0.6 s (`:824-833`), not the yellow→green graphic state
   flags-deep §2#4 needs; gas-cut itself is not enforced by the director —
   only `penaltyActive/slowdownSec` are exposed (`:355-358`) for a consumer
   to act on. No quali last-corner-cut → next-lap-invalid, no lap-removal.

9. **Pit speeding penalty is the only pit rule, and it misfires.**
   Beyond gap 1: tolerance is limit+5 km/h for 0.5 s, then +5 s flat
   (`:836-856`) — no minor/major split (DT ≤ limit+20, SG30 above, per
   ACC ladder), no entry-line check, refractory `pitSpeedingSec = -5`
   re-arms after ~5.5 s in a long lane, and the `penalty` event is emitted
   even in practice/quali or `penalties:'off'` where no time was added
   (`:839-851`) — HUD would announce a phantom penalty.

10. **AI is exempt from the rulebook.** `ai.js` has no inputs for flags,
    penalties, pit, limiter, fuel or tyres; `signal` is only `{go}`
    (`ai.js:49-52,341-343`). AI cannot serve a DT, yield on blue, slow for
    yellow, pit for a mandatory stop, or jump-start (launch delay is
    always ≥0). Spec Replicate §8: same director for AI, difficulty scales
    pace/aggression, not rule exemption. Blue-flag logic exists in the
    director (`:1152-1158`, lap-ahead car within 0.03 lap behind) but
    nothing consumes it — no yield timer, no escalation for ignoring it.

11. **Flags catalogue is partial.** Director emits green/yellow (single
    sector, stopped car only)/blue/black/chequered (`:1110-1165`). Missing
    vs flags-deep §2: double yellow, white (slow car), red (session
    stopped), meatball (mechanical), black-and-white diagonal warning,
    `CUT DETECTED`, wrong-way banner state (event exists `:887-893`, no
    persistent banner data), final-lap is an event but no `FINAL LAP`
    banner timing. Yellow only flags cars in the incident sector — no
    preceding-sector warning. No message priority resolver data
    (red > black > wrong-way > chequered > pinned penalty > yellow > blue);
    that layer has no director-side fields to resolve over.

12. **Wrong-way / contact enforcement is thin.** Wrong-way DSQ needs
    >100 m *and* >5 s, race mode + penalties on only (`:896-900`); in
    practice/quali there is no escalation at all. No contact counter
    (`MAX_CONTACTS_PER_KM`), no collision fault/rating signal, no
    back-to-pits abuse rule — director receives no contact input.

### P2 — results / presentation data

13. **Classification data is close but incomplete for the results screen.**
    Standings carry pos/driver/carId/laps/best/last/gap/interval/grid-delta/
    total-time+warnings/cuts/status/fastest (`:297-331`), but: no session
    header (type/track/date/winner/pole/session fastest lap is only on
    `lapInfo`), penalty *reasons* are not in standings rows (`penalties[]`
    is `lapInfo`-only, `:360`; `dsqReason` is exposed nowhere), no pit-stop
    count, no compound tag, no consistency/potential (timing's
    `theoreticalBestMs`/`bestSectorsMs` never surfaced, `timing.js:269-295`),
    `lapHistory` is `lapInfo`-only and lacks sector splits and position at
    lap end (`:922-925` — timer lap events carry `sectorsMs` and are
    discarded, `:1005-1007`). No podium data structure (top-3 derivable,
    but no cooldown-lap state), no JSON result export mirroring AC's
    result file. Live `gapSec` ignores penalty time until phase=finished
    and `intervalSec` always does (`:1073-1087`), and gaps clamp at ≥0, so
    a penalty-adjusted leader swap is invisible live.

14. **Quali edge cases.** Overtime deadline is `qualiMs + 120% × sessionBest`
    (`:456-458`) but "on a flying lap" is approximated by `lapStartMs !== null`
    (`:453-455`) — a car on an out-lap, in-lap or invalid lap also gets
    overtime; if no valid lap exists the session ends immediately at the
    clock. No 120%-of-pole grid cutoff. Quali/practice standings sort by
    best valid lap with no-time cars to the back in entry order (`:1056-1063`)
    — correct, keep.

15. **Session-flow cosmetics AC has and WEB-AC lacks:** standings splash
    between sessions, chequered-flag linger then results (flags-deep §2#12),
    pit-window indicator (greyed when closed), mandatory-stop done/not-done
    chip, `PIT` marker in standings (only raw `inPit` boolean, currently
    stale per gap 1), BOX BOX call. All blocked on gaps 2–4 data.

## Fix order for build:
1. Fix `inPit` refresh in `_process` (`director.js:776-778` area) + suppress phantom pit-speeding events when no penalty is applied (gap 9) — one-line correctness unblocking all pit work.
2. `WeekendDirector` wrapper: session sequence Practice→Results→Quali→Results→GridWait→Lights→Race→Overtime→Classification→(Race2 reversed|Loop|Exit), `resultScreenSec` auto-advance + skip, config defaults per spec (practice 10, quali 10, gridWait, timed-race `raceMode/raceMin/extraLap`), carry grid order + gridPosition into the race session.
3. Race-finish correctness: remove `playerDone` short-circuit, leader-chequered → overtime → finish-current-lap classification by laps then adjusted time; fix `reactionMs` capture after GO.
4. Penalty queue + serving: `{type, lapsToServe:3, reason, issuedLap}`, DT = pit-lane traversal, SG = box stop no service, unserved → DSQ strict / +30 s casual, stacking DT→SG30, final-lap → post-race time; make `startRule` real (locked = input lock signal, teleport = pit teleport, DT served not +20 s, no double slowdown); expose pinned-banner fields (reason, serve-by lap) for HUD.
5. Pit system: entry/exit lines + limiter signal, box stop, quick pit menu data (presets, ADD LITERS, compound, pressures, repairs) + service-time model, mandatory `pitWindow` validation + unserved-mandatory penalty, pit-stop count in standings; graded pit-speeding (minor +5 s / DT / SG30).
6. Track-limits upgrade: wheels-out/`allowedTyresOut` + time-gained check, warning counting per cut (drop `fresh` undercount), ladder 5-allowed/6th-DT casual vs 3-warnings strict, yellow→green give-back state, quali next-lap-invalid on last-corner cut.
7. AI compliance inputs: flag/penalty/pit/limiter signals into `AIController.update` — blue yield, yellow slow, DT/SG serving, mandatory/fuel/tyre pit stops, small jump-start probability at low skill.
8. Results package: session header, penalty reason tags + `dsqReason` in standings, lap chart with sectors/position, potential/consistency from `timing.js`, podium top-3 + cooldown state, JSON export; penalty-aware live gaps/intervals.
9. Flags/message completeness: double yellow, white, red, meatball, B/W diagonal, preceding-sector yellow, wrong-way banner state, priority-resolver fields; contact counter input.
