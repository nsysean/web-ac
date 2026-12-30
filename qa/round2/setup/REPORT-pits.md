# T6-A3 — Pit lane / stops / penalty serving (director)

Scope honoured: edited only `src/race/director.js` (pit/penalty sections),
`tests/pit.test.js` (new), this report. No git. Note: `director.js` and
`game.js` were under concurrent edit by sibling agents during this task
(director grew 1215 → ~2980 lines); pit sections below were re-read before
each edit and tests re-run after. Re-verify on merge.

Recon basis: `recon/hud/flags-penalties-pit-ers-deep.md` §2#17–18, §3.1
(quick pit menu + invented service-time model), `minimap-flags-penalties-pit.md`
§4–5 (forced 80 km/h limiter, DT = full traversal no stop, 3 laps to serve).
Track data: `world/track.js` lane ds −150…+120 m from line, lateral band
halfWidth+1.5…+8.5 on `pitSide`, box ds +20; `data/tracks.js` pitSide
`+1/-1/'right'/'left'` per circuit.

## What changed in director.js

### inPit detection (was: `surface === 'pit'` only)
- Geometric: signed ds in pit window AND lateral (× pitSide) in lane band,
  OR sampler `surface==='pit'` (authoritative — sparse/mismatched geometry
  cannot veto it), OR state `inPit` hint near the lane. Hysteresis
  (±15 m ds, ±1.2 m lateral once in) stops edge flicker on blend lines.
- Geometry resolution `resolvePitGeometry(track, config, lengthM)`
  (exported): `track.pit/pitLane` {entryDs/exitDs/entryProgress/…,
  lat0/lat1 or latMin/latMax, boxDs/boxProgress} > `track.pitBox.progress`
  > `track.pitSide`/`trackDef.pitSide`/`config.pitSide` > track.js
  defaults. Bare `{}` track still gets a working lane. `director.pit`
  exposes the resolved geometry.
- `_sample` now carries `lateralKnown` (unknown lateral no longer reads as
  centreline 0), `inPitHint`, `pitPlan` passthrough.
- Pit entry/exit blend diagonals exempt from cut detection; reversing in
  the lane exempt from wrong-way/DSQ. (Side fix: `maxSpeedKmh` now updates
  in `_process`, not only on grid placement — stopped-car yellow could
  never arm before.)

### Pit limiter
- `lapInfo.pitLimiter/pitLimiterActive` true while inPit;
  `pitSpeedLimitKmh` (= `pitSpeedKmh`, default 80), `pitSpeeding`,
  `pitSpeedOverKmh`; `pitLimiter` event on toggle. Director only flags —
  game enforces the cap (see wiring).
- Speeding: 0.75 s entry grace (brake to limiter), sustained >limit+5 for
  1 s, once per visit. Ladder: 1st +5 s time, 2nd drive-through, 3rd+
  stop-go 10 s. (Was flat +5 s with a −5 s refractory hack.)

### Pit stop state machine
- States `out → inLane → inBox → servicing|stopGo → released → exiting`.
  Events: `pitEnter{viaEntry}`, `pitBoxEnter`, `pitServiceStart{kind,
  durationSec, plan}`, `pitServiceComplete{service, stops}`, `pitRelease`,
  `pitStopAborted`, `pitExit{visitSec, stopped, servedPenalty}`.
- Service plan: `director.requestPitStop(i, plan)` /
  `clearPitRequest(i)`, or state-carried `pitPlan`/`pitRequest` (new object
  = new request). Plan = AC quick-pit shape `{tyres|compound,
  fuelLiters|addLiters, repair:{body,suspension,engine}|true, holdSec,
  pressuresPsi/pressure passthrough}`. Duration (recon invented model):
  base 3 + max(tyres 8, fuel 0.35/L) + body 10 + suspension 12 + engine 15
  (`pitServiceDurationSec`/`normalizePitPlan` exported;
  `config.pitService` overrides rates). No-work plan = no timer.
- Default auto-service: stopping in the box with no queued plan runs a
  tyre change (11 s), once per visit; `config.pitAutoService:false`
  disables (e.g. if game wants T-key-gated service only).
- `pitHold` while servicing/stop-go (game locks car), timer pauses if the
  car moves inside the box, leaving box/lane aborts (requested plan
  survives for retry; stop-go hold resets in full). `pitRelease` until the
  car moves/leaves box. Counters: `pitStops`, `pitVisits`,
  `lastPitStopSec`, `lastPitLaneSec`, `pitEntryDistM`, `pitDsM`.
- `onBackToPits(i)` implemented (game already calls it): teleport spawn,
  no traversal credit, service aborted, lap invalidated.
- `pitInfo(i)` convenience view (game already polls it).

### Drive-through / stop-go actually served + ladder
- Pending penalty queue per entry; `lapInfo.pendingPenalty{type,seconds,
  reason,serveByLap,lapsLeft}`, `driveThroughPending`, `stopGoPending`;
  banner text via existing `lapInfo.penalty` ("Drive-through penalty —
  serve within N laps"); standings `penalty` boolean + PEN tag now include
  pending DT/SG; `pendingPenaltyType`, `pitState`, `pitLimiter`, `pitStops`
  on standings rows.
- DT served only by a visit that starts after issue, enters at the entry
  (from just before the line, pit side), traverses to near the exit,
  never stops (>0.5 s under 5 km/h voids), exits forwards. Mid-lane
  cut-in, spawn/teleport drive-out, and stopping all earn nothing.
- SG served by stopping in the box for the hold; service may follow in the
  same stop, never overlaps the hold.
- Sources: jump start (`startRule:'driveThrough'` → pending DT, conversion
  10 s short race / 20 s; GO slowdown removed for this rule — was a double
  penalty), track-limits ladder (every 4th warning, 3rd strict:
  DT → SG10 → SG20), pit-speeding ladder above, public
  `issuePenalty(i,'DT'|'SG'|'TIME',{seconds,reason})` for race control.
- Deadline: serve within `config.penaltyServeLaps` (default 3) laps.
  Unserved DT escalates to SG 10 s with a fresh window
  (`penaltyEscalated`); unserved SG converts to +(hold+20) s; anything
  pending at the finish/session end converts (DT +seconds, SG
  +(hold+20)) before classification (`penaltyConverted`). Deadline check
  deferred while in the lane on an eligible visit. `penaltyServed` +
  `penaltyCleared` on serve. Penalties off / non-race modes: nothing
  queued; pit stops + limiter still work in practice/quali.
- Behaviour change to flag: `penaltyTimeSec` no longer includes a DT/SG
  until it converts — served penalties cost only the pit-lane time.
  `penalties[]` records carry `status: pending|served|superseded|converted`.

## Tests
- `node --check src/race/director.js` OK.
- `node --test tests/pit.test.js` — 15/15: geometry/side/sparse, duration
  model, geometric+surface inPit, DT served, DT voided by stop + service
  release, mid-lane cut-in, SG hold, requested fuel/repair plan, abort +
  plan retry, deadline escalation → conversion, finish conversion, jump
  start DT, pit-speeding ladder, back-to-pits no credit, practice stop.
- `tests/timing.test.js` all pass. `tests/smoke.test.js` 1 failure
  unrelated to this task: `track nurburgring-gp: segment 242 only 2.1 m`
  (track data under parallel edit).

## Wiring status / still needed (game.js / hud — not edited here)
Already landed in parallel and verified compatible with this API:
- game.js: `director.onEvent → _onDirectorEvent` (pit prompts,
  `pitServiceComplete` → `_applyPitService(ev.service)` fuel/tyres/repair
  incl. pressures), `requestPitStop`/`pitInfo` polling, limiter + hold
  enforcement in input pass reading `director.entries[i].inPit/pitPhase`
  (throttle cut >limit, brake >limit+8, full lock on hold, AI included),
  `backToPits → director.onBackToPits`.
Still needed:
1. hud.js: limiter strip (amber `PIT LIMITER 80` + live speed, red when
   `lapInfo.pitSpeeding`) — currently only the generic warning line via
   `state.pitLimiter`; service countdown / release light from
   `lapInfo.pitServiceRemainingSec/pitRelease/pitState`; pending-penalty
   banner is already fed by `lapInfo.penalty` text, but a pinned DT/SG
   chip with laps-left (`pendingPenalty.lapsLeft`, red on last lap) is
   the recon treatment.
2. game.js `_onDirectorEvent`: messages for `penaltyServed`,
   `penaltyEscalated`, `penaltyConverted`, and `pitServiceStart` with
   `kind:'stopGo'` (currently says "servicing…"). Penalty-issued events
   already carry `driveThrough/stopGo/serveByLap`.
3. Decide auto-service vs T-gated: director auto-runs a tyre stop when the
   player stops in the box with no queued plan. If the pit menu/T key must
   gate it, pass `pitAutoService:false` in the director config from
   game.js `_normalizeConfig` (currently not forwarded; also forward
   `penaltyServeLaps`/`pitSpeedKmh` if settings grow them).
4. AI pit behaviour: limiter/hold apply to AI, but nothing plans AI stops
   or serves AI DT/SG — AI penalties will escalate/convert. Needs ai.js
   pit-entry steering + `requestPitStop` calls if AI penalties should be
   servable.
5. Ghosting collisions in the lane (recon §5) remains game/collision-side.
