# T7-A1 — Modes scoring pure module (drift / time attack / drag / medals)

## Delivered (only these 3 files; no git, no other files touched)

- `src/race/modes.js` (~1090 lines) — pure, Three-free, no DOM/timers.
  Same conventions as `timing.js`/`director.js`: `update(dt, state)` (dt s,
  clamped to `config.maxDtSec`, default 0.25), returns fired events, assignable
  `onEvent`, `snapshot()` HUD-ready plain object, `reset()`, NaN-safe.
- `tests/modes.test.js` — 26 tests, **26/26 pass** (`node --test tests/modes.test.js`,
  only suite run).
- This report.

Exports: `DriftScorer`, `TimeAttackScorer`, `DragScorer`, `createModeScorer`,
`MODE_IDS`, `*_DEFAULTS`, `driftRate/driftLevelCumPts/driftComboMult`,
`timeAttackGate`, `DRAG_DISTANCES/DRAG_SPLITS_M/DRAG_TRAP_M`,
`SPECIAL_EVENT_FAMILIES`, `defaultThresholds`, `normalizeThresholds`,
`evaluateMedal`, `resultValue`, `isBetterResult`, `bestResult`, `MEDAL_RANK`,
`SPECIAL_EVENT_SEED`.

## Provenance discipline

Recon (`recon/modes/drift-scoring-deep.md`, `timeattack-drag-hotlap-deep.md`,
`special-events-scoring.md`, `special-events-medals-deep.md`) is explicit:
Kunos publishes no formula. Behavioural rules are documented/observed; **all
constants are fitted/inferred tuning values in config objects** and are
labelled as such in code — do not ship them described as AC's.

## Drift (`DriftScorer`)

State machine `idle → drifting → bank | void → … → finished`.
Input: `{slipDeg (signed), speedKmh, wheelsOff, offTrack, impactKmh, crashed, spun}`.

- Accrual `rate = k·sin(min(|slip|,60°))·speedKmh·comboMult`, k=0.55,
  drifting iff |slip|≥12° and speed≥20 km/h; hysteresis hold 8–12° (chain
  held, not growing, not banking). 45°/60 km/h ≈ 23.3 pt/s base.
- Combo: +1 per direction flip while sliding, min 0.4 s per side (anti-wiggle
  debounce); `comboMult = min(1+0.25(combo−1), 10)`.
- Bank on controlled end: |slip|<8° or speed<5 km/h sustained 0.5 s.
- **Void (whole unbanked chain + combo lost) on spin** (|slip|≥100° or `spun`),
  **crash** (impact ≥12 km/h or `crashed`), **off-track** (≥3 wheels or flag).
  Void beats accrual/banking in the same tick.
- Levels: cumulative `C(L)=round(70·L^1.91)` — reproduces anchors
  C(6)≈2.1k, C(19)≈19.3k (observed 19,242 banked at LEVEL 19), C(50)≈123k
  (guide 120–125k). Multi-level bank grants all levels + time each
  (`max(10, 30−0.3L)` s, unverified seconds, tunable). Start clock 60 s.
- Timer 0 mid-chain → `overtime`: run survives; bank that levels up restores
  time and continues, bank/void without level-up ends the run.
- Snapshot: points/chain/combo/comboMult/bestCombo/bestChain/level/
  nextLevelPts/levelProgress/bankWouldLevelUp (green HUD segment)/
  timeLeftSec/overtime/rate/styleTag (`SMOKE`, only verified tag).
- Events: `driftStart, combo, bank, void{reason,lost}, levelUp, overtime, finished`.

## Time Attack (`TimeAttackScorer`)

State machine `calibration → running → finished`. 3 gates/lap
(`gates=[0,⅓,⅔]` progress, configurable to track sector lines).

- Lap 1 calibrates: records sector bases, no points, clock held; then
  `clock = calibrationLap × 1.1` (or `initialClockSec` override).
- Gate award (pure `timeAttackGate`, exported for tuning):
  `pts = clamp(60 + 380·improve, 0, 900)` where improve = prev lap same
  sector − this sector. Anchors: improve 2 s → **820** (observed +819),
  1.5 s → 630, flat-out 0 → 60 (observed +1…82). Clock-at-gate <2 s ×0.6,
  >8 s ×0.7 (observed waste). Clock topped up to next sector's shaved budget
  (`prevNext × 0.98`) + `clamp(improve,0,3)` s — inferred playable
  reconstruction: improving sustains, flat-out bleeds the calibration
  surplus and dies ~lap 5–7, slow-start perverse incentive preserved.
- Clock 0 before a gate ends run (gate crossed same tick tops up first).
- Penalties (separate `penaltyPoints ≤ 0`, HUD `-22` style): off-track
  −50/event and contact −100/event, both edge-triggered/re-arming;
  <97 km/h on a straight (`onStraight`) beyond 2 s grace bleeds −10/s.
  Per-incident values inferred (offences documented, values unpublished).
- Input either `{progress}` (wrap-aware gate detection, teleport >20% lap
  ignored) or `{checkpointCrossed:true, sectorTimeSec}` fed from director
  `sector`/`lap` events. Laps/best/last/sector arrays in snapshot.
- Events: `checkpoint{improveSec,points,bonusTimeSec,clockSec}, calibrated,
  lap, penalty{reason}, finished`.

## Drag (`DragScorer`)

State machine `staging → hold → tree → green → finished`, per-lane
(default `player`+`opponent`, single-lane supported), best-of-N series
(`nextRound()` keeps wins, `seriesWinner`).

- Distances: 400 m default (vanilla), 1000 m, ¼ mi 402.336, ⅛ mi 201.168.
- NHRA tree (vanilla AC has none — labelled deviation): sportsman .500
  sequential ambers or pro .400 all-at-once, random hold 0.2–0.8 s after both
  staged (`holdSec`/`rng` injectable for determinism), stage timeout 7 s → DQ.
- Per lane input `{distanceM (0 = stage beam, <0 behind), speedKmh, staged,
  preStaged}`; beams derive from distance if booleans absent (pre-stage
  180 mm behind line). Crossing times linearly interpolated within the tick.
- **False start**: leaving beam before green → `falseStart`+`redLight`,
  foul, negative RT; clean lane wins but still completes its run for ET/trap;
  both foul → later foul wins (NHRA).
- RT = green→beam-clear, ET = beam→finish (RT excluded), winner = lowest
  RT+ET, trap speed averaged over final 66 ft (20.1168 m, km/h + mph),
  splits 60 ft/330 ft/⅛/1000 ft/¼ with ET + speed.
- Events: `staged, treeStart, amber{lit}, green, launch{reactionSec},
  falseStart, redLight, split, finish{etSec,trapSpeedKmh}, stageTimeout,
  finished{winner}, seriesWinner`.

## Special Events / medals

- `SPECIAL_EVENT_FAMILIES`: direction + unit + silver/bronze derivation —
  drift 60%/30% of gold (gold 25,000 documented), TA 65%/40% (gold ~12k
  observed scale), hotlap gold+2%/+4% (matches the two exact recon triples
  1:24/1:25/1:27, 1:27/1:28/1:30), drag ET +2%/+4% (inferred), race P1/P2/P3.
- `defaultThresholds(family, gold)`, `normalizeThresholds` (accepts `{gold}`
  shorthand; **throws on mis-ordered/non-finite** so bad event data fails at
  load), `evaluateMedal(event, result)` →
  `{medal, value, thresholds, direction, nextMedal, gapToNext}`; accepts raw
  numbers or scorer snapshots (`{points}`, `{score}`, `{bestLapMs}`,
  `{position}`, `{etSec}`); `valid:false` / foul results earn no medal.
- `bestResult/isBetterResult` for best+medal persistence, direction-aware.
- `SPECIAL_EVENT_SEED`: 4 seed events (drift-legend, pro-attitude,
  god-of-wind exact triple, race) with explicit `thresholdProvenance` per
  event and `car/track/layout/conditions` slots for the data layer to bind.
  Full 82-event table is a data task, not this module.

## Integration wiring (for the integrator; nothing wired yet)

1. **Mode plumbing first** (gap audit P0): `drift|timeattack|drag` must be
   added to settings `RACE_MODES`, game `_normalizeConfig`, select `MODES`/
   `SOLO_MODES`, menu, director `normalizeMode` — today TA aliases to hotlap
   and unknown modes silently become a grid race. Opponents: drift/TA 0,
   drag exactly 1.
2. **Per-tick feed** (game loop, after physics step, same dt as director):
   - Drift: `slipDeg = atan2(vehicle.state.lateralMs, vehicle.state.speedMs)·180/π`
     (verify sign vs steering in-game; body slip, not `slipAngleF/R`),
     `speedKmh = state.speedKmh`, `offTrack = state.offTrack` (centre-point
     until wheel-surface sampling lands — then `wheelsOff`),
     `impactKmh = collision event impactSpeed × 3.6` on the tick it fires.
   - TA: `progress` from track sampling / director standings; or forward
     director `sector` events as `checkpointCrossed` (prefer progress: TA
     needs exactly 3 gates, track checkpoints are currently 4-sector).
     `onStraight` from spline curvature if available, else omit (no slow
     penalty). Set `gates` from track sector lines when defined.
   - Drag: needs strip track + lane distance along strip per car
     (`distanceM` from stage beam), AI lane fed from AI car position; AI RT
     emerges from its launch behaviour (difficulty distribution is AI-side).
3. **HUD** from `snapshot()` only: drift console left-stack (LEVEL/TIME LEFT/
   POINTS/+BONUS chain/COMBO/SMOKE, level bar via `levelProgress` +
   `bankWouldLevelUp`), TA top bar (clock 3dp, points, penaltyPoints) +
   checkpoint banner from `checkpoint` event, drag tree bulbs
   (`ambersLit/greenLit/lanes[].redLit/preStaged/staged`) + timeslip panels.
4. **Results/persistence**: on `finished`, `evaluateMedal(event, snapshot)`;
   persist via `bestResult` against stored best (localStorage key needs
   car/track/layout). Results screen must render points/ET, not classification.
5. **Tuning**: all constants in `DRIFT_DEFAULTS/TIME_ATTACK_DEFAULTS/
   DRAG_DEFAULTS`; playtest anchors: oval drift 500–600, linked lap 20–24k,
   drift gold 25k in a few minutes, TA 700–850/gate improving & ~12k gold run,
   flat-out TA dies lap 5–7.

## Caveats

- TA clock top-up model and drift combo-multiplier function are inferred
  reconstructions (recon formulas were incomplete/unverified there); both are
  single config-driven functions, easy to retune against playtest.
- Drag winner on single foul is decided immediately but `finished` waits for
  the clean lane (or `runTimeoutSec`); HUD should show red light at once.
- No hotlap scorer (director/LapTimer already cover it; medals accept its
  `bestLapMs` + validity).
