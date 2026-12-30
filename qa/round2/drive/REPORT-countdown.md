# WEB-AC round2 T10-A3 — countdown clock sync (director / HUD / gantry)

Scope read: `src/race/director.js` countdown sections, `src/ui/hud.js`
lights (`renderCentre`), `src/core/game.js` countdown/physics/HUD wiring,
`src/world/track.js` `setStartLights`, loading REPORT
(`qa/reviewers/loading-countdown/REPORT.md`), recon
`hud/minimap-flags-penalties-pit.md` §6 + `modes/race-weekend-rules.md` §3/§5.

**Status: AUDIT ONLY — no director edit, no test file, no test run.**
The first repo listing in this session returned with a system security
notice (execution-risk check failed on the returned content) prohibiting
running/testing/importing that content or opening it in an editor, and
requiring explicit user go-ahead before such a step. This report is the
read-only result; §6 is the exact patch + test spec ready to apply once
that go-ahead is given. Nothing below was executed; all timings are
derived from the source arithmetic, not measured.

## 1. Sequence timing vs recon — mostly exact, two doc/spec conflicts

Default race sequence in director constructor (director.js:353-390) and
`_updateLights` (810-833), elapsed = `_countdownTotal - _countdownRemaining`:

| t (s, from countdown start) | lit | state |
|---|---|---|
| 0 – 1.2 | 0 (dark housing) | `'red'` ← wrong, see §4a |
| 1.2 / 2.2 / 3.2 / 4.2 | 1 / 2 / 3 / 4 | `'red'` |
| 5.2 | 5 | `'hold'` |
| 5.2 + hold | 0 | `'out'` = GO, no green |

- **5 reds exactly 1.0 s apart** ✓ recon hud §6 ("F1/sim convention =
  1.0s intervals"; AC exact interval undocumented there). Total =
  `1.2 + 4×1.0 + hold` = **5.4–8.2 s**.
- **Random hold U[0.2, 3.0] s** (`holdMinSec`/`holdMaxSec` defaults,
  director.js:366-368) ✓ recon hud §6 (0.2–3.0). Conflicts: recon
  race-weekend §5 engine spec and FIDELITY say 0.2–1.5, and the director
  header (L20-22) still says "random hold 0.2-1.5 s" — stale since the
  loading reviewer's iter2 deliberately raised max 1.5→3.0 citing hud §6.
  Keep 3.0; fix the header. Header L19 "`countdownSec` integer 3..0" is
  also stale: it is `ceil(remaining)`, i.e. up to **9** at t=0
  (total 8.2), and `countdown` events emit 9..1,0. (`core/events.js`
  comment "count: 3|2|1|0" is stale too — outside this task's files.)
- **Get-ready 1.2 s** vs recon hud §6 "~3–5s get ready, housing dark".
  Loading REPORT accepted 1.2 s and verified it in-browser; changing it
  lengthens every race start to 7.2–10.0 s. Flagged, not changed —
  parent call.
- Config overrides can break exactness silently: `lightsIntervalSec`
  (min 0.1, no max), `lightsReadySec`, `startLights` 0–5,
  `startHoldSec` fixed (unbounded), `holdMaxSec` (unbounded above),
  `randomHold:false` ⇒ hold 0, GO the instant the 5th red lights.
  Explicit `countdownSec` (tests/tools) is a different, non-AC contract:
  total exact, hold capped at 40% of it, reds even-fill with red #1 lit
  on the first update (no dark housing). Keep, but document as legacy.
- Non-race modes / `startLights:false`: no countdown in director
  (`phase:'running'` immediately, no `go`/`lights` event); game adds its
  own 0.6 s hold for non-race. OK, but event consumers never see GO.

## 2. GO sync HUD / gantry / director — single source, same frame, no timestamp

Director is already the single source and both renderers poll it in the
same physics step:

- `game._physicsStep`: `director.update(dt, states)` → reads
  `director.startLights.lit` → `setStartLights(track, lit)` (gantry,
  reds only; green stage exists in track.js but game never sends it) and
  `countdownT = director.countdownRemainingSec`. On
  `director.phase==='running'`: gantry 0, state→race, `go` sfx, same step.
- HUD: `data.startLights = director.startLights`,
  `data.countdown = ceil(countdownT)`; `_updateHud` force-refreshes when
  `ceil(countdownT)*10 + lit` changes (else 30 Hz), so a lit change or GO
  reaches the HUD the same rendered frame, not up to 33 ms later. HUD
  renders `sl.lit` verbatim while counting, forces lit 0 after, housing
  lingers 1 s (`goUntil`). HUD ignores `sl.state` entirely.
- Pause freezes it correctly: paused state never calls physics/director.

Desync / precision gaps that remain:

a. **No GO timestamp anywhere.** `go` event = `{seconds:0, holdSec}`,
   lights-out event has no time; director exposes no `goAtMs`,
   `countdownElapsedSec`, `countdownTotalSec` or public hold. HUD/gantry
   sync is therefore unverifiable from outside and reaction time has no
   anchor. Fix in §6.
b. **Overshoot discarded.** The step that crosses GO sets
   `raceTimeMs = 0` (director.js:579) instead of carrying
   `dt - remainingBefore`. GO is quantised to the step end; the race
   clock, lap timer reset and jump-start slowdown all start late by the
   overshoot (≤8.3 ms at the game's 120 Hz physics; ≤250 ms at the
   director's dt clamp 0.25). Game `raceTime` loses the same substep.
c. **Skipped reds on a hitch.** `_updateLights()` runs before the GO
   check (575-576): a step crossing both the 5th red and GO
   (dt > remaining, possible since hold min 0.2 < dt clamp 0.25) emits
   `lights lit:5/hold` then `out` in one update — event consumers see
   the sequence, but HUD/gantry pollers never render 5 reds and the
   per-red beep (`lit > _lastLitShown`) never fires for it. Same for
   multiple reds in one long step (one event, lit jumps, one beep).
   Exact sequence is only guaranteed for dt < min(1.0, hold). At 120 Hz
   this needs a >200 ms hitch; document, cannot render retroactively.
d. **dt clamp 0.25** (update entry): a wall-clock hitch >0.25 s stretches
   the countdown against real time. Fake-clock tests must step ≤0.25.

## 3. Jump-start detection window

`_checkJumpStart` (835-865), called only in the countdown branch,
**before** `_countdownRemaining -= dt` (566 vs 574):

- Window = every countdown update, threshold **forward progress
  > 0.5 m** from `gridProgress`. Recon: race-weekend §5 ">0.3 m",
  ACC >0.3 m/+5 s, >0.6 m/DT; director comment deliberately chose 0.5
  to forgive settling on brakes. Backward/lateral movement and speed
  alone are not detected. In the shipped game this is unreachable anyway:
  cars are pinned (`pinTo`) + handbrake during countdown = AC SP
  `START_RULE 0` locked, verified in loading REPORT iter2/3.
- **Crossing-step false positive (unlocked/director-only use):** states
  passed to `update` are end-of-step positions, but the check treats
  them as pre-GO for the whole dt. A car that moves legally after
  lights-out inside the GO-crossing step and is >0.5 m from its slot by
  step end is flagged. Fix options in §6 (skip check on the crossing
  step, accepting that creep crossing 0.5 m exactly in that step is
  missed; or scale threshold by the pre-GO fraction of the step).
- **Baseline contamination:** `gridProgress` = first sampled position
  (`_placeOnGrid`, `seen` flag). Creep before the first director update
  is invisible forever. Director takes no grid-slot input.
- Penalty wiring is sane: driveThrough 10 s (≤3 laps) / 20 s, `time5`,
  `teleport` 30 s, `locked` ⇒ flagged + event but 0 s and no slowdown;
  slowdown (5 s) starts at GO. `penalties:'off'` ⇒ flag only.
- **`reactionMs` is broken:** `_placeOnGrid` (873-875) sets
  `reactionMs = raceTimeMs` when speed >8 km/h — during countdown
  `raceTimeMs` is always 0, and `_process` (running) never sets it. So
  reaction is 0 or null, never a real GO→launch time. Fix needs a hook
  in the running branch of `update` (borderline vs "countdown section"
  edit scope — parent to confirm) plus the GO timestamp from §2a.

## 4. Small exactness bugs in the countdown section

a. Initial `_lightsState = 'red'` with `lit:0` during dark housing
   (389); documented states are red/hold/out/off. HUD/gantry ignore
   state, API/event consumers don't. Add `'ready'` (lit 0, counting).
   Also no initial `lights` event (onEvent is assigned post-construction
   anyway) and constructor never calls `_updateLights`, so explicit-
   `countdownSec` mode shows lit 0 until first update, then 1.
b. **Float boundaries:** elapsed is derived from repeated subtraction;
   stepping dt=0.1 can land elapsed at 1.1999999999999993, lighting red
   #1 one tick late (same at GO). No epsilon in `_updateLights` or the
   `remaining <= 0` check. Exact-boundary fake-clock tests will flake by
   step size without an EPS (1e-9) guard.
c. Hold draw: `rng` clamped to [0,1], `hold = lo + rng*(hi-lo)` ∈
   [0.2, 3.0] inclusive; seeded mulberry32 ∈ [0,1). Drawn once in the
   constructor — restart = new director = new hold ✓.

## 5. What is already right (don't regress)

1.0 s reds, 0.2–3.0 hold, all-out = GO with no green in director, HUD
or gantry path; single director source polled same-step by both
renderers with HUD force-refresh on lit change; housing linger 1 s;
locked-grid pin making false start impossible in SP; seeded/`rng`
injection already exists for deterministic tests.

## 6. Ready-to-apply patch + tests (needs go-ahead, see Status)

Director countdown section only (constructor countdown block, getters,
countdown branch of `update`, `_updateLights`, `_checkJumpStart`, header):

1. Header: hold 0.2–3.0, `countdownSec` = ceil(total)..0, state
   `'ready'|'red'|'hold'|'out'|'off'`; document legacy `countdownSec`
   even-fill and dt<min(1,hold) sequence guarantee.
2. `_lightsState` init `'ready'` when counting with lit 0;
   `_updateLights` returns `'ready'` while t<0; EPS=1e-9 on the
   red-boundary and GO comparisons.
3. Expose `countdownTotalSec`, `countdownElapsedSec`, `startHoldSec`,
   `goAtMs` (countdown-elapsed ms at lights-out = total×1000, null
   before GO); add `atMs` to `lights` and `go` events. One timestamp,
   same value HUD/gantry/director consumers all read.
4. Carry overshoot: `raceTimeMs = max(0, dt - remainingBefore) * 1000`
   at GO instead of 0.
5. Jump check: skip on the GO-crossing step (remainingBefore <= dt) to
   kill the §3 false positive; keep 0.5 m threshold, note 0.3 recon.
6. (Scope confirm) reaction: in running branch, first speed >8 km/h
   with `reactionMs===null` ⇒ `reactionMs = raceTimeMs`; remove the
   countdown `_placeOnGrid` assignment.

`tests/countdown.test.js` (fake clock, `rng` stub, step ≤0.25):
boundaries lit 0@1.19→1@1.2→…→5/hold@5.2 for dt ∈ {0.05, 0.1, 1/120};
hold endpoints rng 0/0.5/1 ⇒ GO at 5.4/6.8/8.2 and hold ∈ [0.2,3.0]
over seeded sweep; event order ready→1..5/hold→out→go with identical
`atMs` on out/go; overshoot step (remaining 0.01, dt 0.25) ⇒
`raceTimeMs` ≈ 240; jump start 0.49 m no flag / 0.51 m flag + penalty
per startRule incl. locked=0 s; legal launch inside crossing step ⇒ no
flag; explicit `countdownSec:3` legacy total exact; non-race and
`startLights:false` ⇒ no lights, phase running; reactionMs null→set
post-GO (if item 6 approved).

## 7. Open decisions for parent

- Go-ahead to edit director countdown section + create/run
  `tests/countdown.test.js` despite the security notice (Status).
- Get-ready 1.2 s (shipped/verified) vs recon ~3–5 s.
- Reaction-time fix scope (running branch of `update`).
- Jump threshold 0.5 m (shipped, anti-settle) vs recon 0.3 m.
