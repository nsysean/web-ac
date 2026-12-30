# WEB-AC round2 T7-A4 — mode results screens

Scope honoured: appended to `src/ui/results.js` only (existing
`mount`/`mountPause`/default export untouched) + this report. No git.

Recon read: `recon/modes/drift-scoring-deep.md`,
`recon/modes/timeattack-drag-hotlap-deep.md` (§1 TA, §3 drag),
`recon/modes/special-events-medals-deep.md`,
`recon/modes/special-events-scoring.md` (§5 medal pattern),
`recon/modes/career-mode.md`, `recon/ui/loading-pause-results-deep.md`
(§3/§5 surface tokens). No mode engines exist in `src/` yet, so the
renderers define the plain-data contract below (with field aliases for
the terms the recon/engine authors are likely to emit).

## Exports (all `(rootEl, game, data) -> {unmount}`, same as `mount`)

| Function | Screen |
|---|---|
| `mountDriftResults` | Drift score: hero points, level/best chain (+BONUS)/best combo/chains banked vs voided/time survived/PB, level-progress bar, per-chain banked/void table, B/S/G row |
| `mountTimeAttackResults` | TA: hero points, laps/checkpoints/gate points/best gate/penalties (red)/best lap, per-gate table (lap, gate, +pts, +bonus s, sector, improvement; last 36 shown with a note), B/S/G row |
| `mountDragTimeslip` (alias `mountDragResults`) | Two-lane timeslip: WIN/LOSS hero, margin, series score; per lane reaction (green/red), RED LIGHT foul, splits 60'/330'/1/8/1000'/1/4 (union of both lanes, canonical order), ET, trap speed, dial-in/package/breakout, RT+ET; winner lane red-topped + WINNER tag |
| `mountSpecialEventResults` (alias `mountMedalResults`) | Medal screen: medal-letter hero, event name, result/PB/previous-medal stats, Bronze/Silver/Gold discs (career-mode colours #B87333/#C9CCD1/#E8B33C) with targets, earned/cleared state, "next medal — X to go" line |
| `mountCareerStandings` (alias `mountChampionshipStandings`) | Championship: player P#/points hero, round x/y, points-goal bar + to-go/gap-to-leader, standings table Pos/Driver/Car/R1..Rn (≤10)/Wins/Points/Gap, player row red-tinted, P1 red pos cell, next-round stat, champion verdict when complete |
| `mountModeResults` | Dispatcher on `data.mode|family|kind` (`drift`, `timeattack`/`ta`, `drag`, `specialevent`/`medal`, `career`/`championship`); anything else falls back to existing `mount()` |

Note: new functions are **named exports only** — the pre-existing default
export object was left untouched (append-only rule), so wire with named
imports, not `resultsUI.default.*`.

## Data shapes (every field optional; aliases in code comments)

```js
mountDriftResults(root, game, {
  score, level, bestChain, bestCombo, chainsBanked, chainsVoided,
  durationSec, personalBest, isPersonalBest, nextLevelPoints,
  targets: { bronze, silver, gold }, medal, carName, trackName,
  chains: [{ points, combo, status: 'banked'|'void', reason }],
})
mountTimeAttackResults(root, game, {
  score, laps, checkpoints, penaltyPoints /* or penalties: n|[] */,
  gatePoints, bestGatePoints, bestLapMs, durationSec, personalBest,
  endReason, targets, medal, carName, trackName,
  gates: [{ lap, gate, points, bonusSec, sectorTimeMs, improvementSec }],
})
mountDragTimeslip(root, game, {
  distanceM /* 400/1000 vanilla */ | distanceLabel, winner, // optional override
  player: lane, opponent: lane,   // or lanes: [left, right], or flat playerEtSec…
  series: { playerWins, opponentWins, bestOf }, trackName,
}) // lane = { name, carName, reactionSec, etSec, trapSpeedKmh|trapSpeedMph,
   //          redLight, dialInSec, splits: [{label,timeSec,speedKmh}] | {'60ft':sec} }
mountSpecialEventResults(root, game, {
  eventName, family: 'drift'|'timeattack'|'hotlap'|'race', carName, trackName,
  score /* drift/TA */ | bestLapMs /* hotlap */ | position /* race */,
  targets: { bronze, silver, gold }, medal, previousMedal, personalBest,
  nextEventName,
})
mountCareerStandings(root, game, {
  seriesName, seriesCode, round, totalRounds, pointsGoal, complete,
  nextRound: { name, trackName, carName },
  standings: [{ position, name, carName, points, wins, roundPoints: [], isPlayer }],
})
```

Medal derivation when `medal` is absent: score families earn at
`value >= target`, time/position at `value <= target`; race events
default to the recon P3/P2/P1 targets if none supplied. Drag winner
derivation when `winner` is absent: foul (red light / negative RT)
loses → bracket breakout loses → lowest RT+ET (heads-up) or lowest
package RT+(ET−dial) when both lanes have dial-ins (NHRA rules,
timeattack-drag-hotlap-deep §3.2). Career gap = points behind leader
unless `gap` supplied; positions derive from points order if absent.

## Defensive behaviour

- `data` null/undefined/wrong type, non-object array rows, string
  numbers, NaN: renderers still mount; missing values show `—` or the
  stat/row/table is omitted; empty states ("No drift score recorded."
  etc.) when there is nothing to classify.
- All data strings via `textContent` (existing `el` helper) — no
  `innerHTML`, so driver/event names cannot inject markup.
- Reuses existing `shell`/`makeButton`/`wireArrowNav`: dialog role,
  arrow-key focus cycling, Enter = primary action, idempotent unmount,
  session-colour top border (drift orange #E8710A, TA/hotlap blue
  #2B7CD3, drag/special-race/career red #E10600). Mode CSS is a second
  appended `<style>` (`MODE_STYLE`, `.ac-mr-*`) so the original `STYLE`
  block is untouched. Square corners/near-black/hairlines per existing
  surface; the only round elements are the medal discs themselves.

## Wiring (for the mode-engine / game integration task)

```js
import { mountModeResults } from '../ui/results.js';
// on mode finish, instead of resultsUI.mount(...):
handle = mountModeResults(root, game, { mode: 'drift', ...resultData });
```

Actions row, in priority order: `data.actions [{label, primary, onClick}]`
if supplied; else Next (special/career, primary) from
`data.onNext|game.nextEvent|game.nextRound|game.continueCareer`,
Retry/Drive Again/Run Again/Restart Series from
`data.onRetry|game.retry|game.restart|game.startRace(config)`,
Replay from `game.startReplay`, Exit from `game.toMenu`. Unavailable
actions render disabled (same convention as `mount`), and the button
unmounts before invoking the callback. `data.config` (or
`game.config|lastConfig|currentConfig|raceConfig`) supplies
car/track names and is passed to `startRace` on retry.

## Verification

- `node --check src/ui/results.js` — OK.
- Headless DOM-stub smoke run (node, fake `document`): all five
  renderers + dispatcher mounted and unmounted cleanly on (a) full
  recon-anchored payloads (drift 19,242 pt/L19/+10,548 chain/38 combo;
  TA 12,400 pt, +819 pt/+3.1 s gate; drag 400 m with splits + series;
  red-light drag; hotlap medal 1:24.500 vs 1:27/1:25/1:24 targets;
  race P2; career 3-round standings with goal) and (b) empty/garbage
  payloads (`null`, `undefined`, `{}`, string score, standings with
  null/number rows). 13/13 OK. Not visually screenshot-checked — no
  browser in this subagent; layout reuses the shipped results card
  classes, new grids collapse to one column ≤700 px.
