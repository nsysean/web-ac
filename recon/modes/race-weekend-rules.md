# Assetto Corsa — Race Weekend: sessions, grid, penalties, pits, results (R6-28)

Scope note: **AC (2014, app 244210)** is the target; its stock rules are thin and leagues layer plugins (Real Penalty/KissMyRank) on top. **ACC** has the richer built-in race-director (warnings→DT/SG→DSQ, podium) — flagged `(ACC)` where borrowed as design reference, not AC behaviour. Reference images: `../images/modes/weekend-*.jpg` (Steam store screenshots, see sources JSON).

## 1. Session flow

Fixed order, each optional: **Practice → Qualifying → Race** (→ optional Race 2, reversed grid) → results screen → loop/restart or exit. Server runs only sections present in `server_cfg.ini`; race-only servers omit P/Q. [1][2][3]

```
[setup: car/track/opponents/weather] → PRACTICE (timed, free join, garage/setup, no grid consequence)
  → results/standings splash (RESULT_SCREEN_TIME, typ. 10–60 s)
  → QUALIFYING (timed; best valid lap = grid slot)
  → results splash → GRID (WAIT_TIME countdown, typ. 60 s; cars placed in quali order)
  → start lights → RACE (laps XOR minutes) → chequered flag → overtime window
  → final classification / podium → [Race 2 reversed grid | loop to Practice | exit]
```

- Joining (`IS_OPEN`): `0`=no join, `1`=free join any time, `2` (race only)=join until **20 s before green**. [1][3]
- Qualifying overtime: `QUALIFY_MAX_WAIT_PERC=120` — after clock ends, drivers on a lap get 120% of session-best lap time to finish it; then session closes. [4]
- Race end: leader crosses line (lap race) / clock expires then leader crosses (`RACE_EXTRA_LAP=1` forces one extra lap); others finish current lap within `RACE_OVER_TIME` (typ. 20–180 s after leader), then force-end/DNF classification. [1][4]
- `LOOP_MODE=1` restarts weekend indefinitely (public servers). Voting can skip/restart session (`VOTING_QUORUM` %). [4]
- Dynamic track: grip rubber-in carries between sessions (`SESSION_START` %, `LAP_GAIN`, `SESSION_TRANSFER` % carry-over) — practice literally improves quali/race grip. [5]
- Single-player weekend mirrors this with AI field, session lengths, weather/time progression; AC presentation is bare — standings screen flashes seconds after finish, no podium fanfare. [6][7] `(ACC)` adds cooldown lap → live leaderboard → official summary, podium sequence if top-3. [8]

## 2. Duration / format options

| Knob | AC stock | Typical values |
|---|---|---|
| Practice `TIME` | minutes, time-based only | 10–30 (community 20–30) [3] |
| Qualifying `TIME` | minutes | 10–15; ≥ out-lap + 2 timed laps [2][3] |
| Race `LAPS` xor `TIME` | set other to 0; timed = minutes | sprint 5–24 laps / 20–30 min; league ~35–42 laps ≈65 min [2][9] |
| `WAIT_TIME` | s on grid pre-green | 60 [1] |
| `RESULT_SCREEN_TIME` | s between sessions | 10–60 [1][4] |
| `RACE_OVER_TIME` | s for backmarkers post-leader | 20–180 [1][4] |
| `REVERSED_GRID_RACE_POSITIONS` | 0=none, N=reverse top N, −1=all | Race 2 from Race 1 order [1] |
| `MAX_CLIENTS` | ≤ track pit boxes | grid size cap [1] |
| Quali limit | e.g. 120% of pole (panel setting) | keep 120% until tested [3] |
| Pit window | `RACE_PIT_WINDOW_START/END` lap (lap race) or minute (timed) | e.g. laps 8–16 of 24; 25–35 endurance [1][2] |
| Rates | `FUEL_RATE/TYRE_WEAR_RATE/DAMAGE_MULTIPLIER` % (100=real, 0=off) | match race length to tank/tyres before mandating stop [3][5] |

## 3. Grid & start

- Grid order = qualifying best-lap order; no time ⇒ back (entry order). Pole = fastest valid lap; invalid/cut laps don't count as best. [10][11]
- Standing start default; cars placed in staggered slots, `WAIT_TIME` countdown, red lights sequence → lights out = green. No formation lap in stock AC (rolling start/safety car only via Real Penalty plugin: form up ≤80 km/h, leader 60–80, red+beep warning, green = go, no overtaking before green). [12]
- Jump start (`START_RULE`): `0`=car **locked** until green (false start impossible — also SP behaviour: game controls car till green [13]); `1`=**teleport to pits**; `2`=**drive-through** (reverts to teleport if race ≤3 laps). [4][5]
- `(ACC/EVO)` finer: grid-slot offset >0.3 m/30° ⇒ +5 s, >0.6 m/45° or jump ⇒ DT; formation-lap false start ⇒ DT. [14][15]

## 4. Penalties

### 4a. Stock AC (all there is)
| Offence | Detection | Penalty |
|---|---|---|
| Corner cut / track limits | `ALLOWED_TYRES_OUT` wheels out (−1=off; typ. 2 allowed, kerbs = track) | **Gas-cut**: throttle cut + "slow down" for a few seconds until advantage surrendered (`RACE_GAS_PENALTY_DISABLED=1` removes it, cuts still logged to result JSON); lap invalid in P/Q/hotlap [4][5][16] |
| Jump start | movement before green | teleport-to-pits or DT per `START_RULE` [4] |
| Pit-lane speeding | >80 km/h in lane (forced limiter default 80) | stock: limiter prevents; CSP extra options add DT, repeat ⇒ teleport+30 s locked controls [17] |
| Wrong way / reversing | — | warning → DQ/black flag in league regs; weak in stock [15][16] |
| Excess contact | `MAX_CONTACTS_PER_KM` | auto-kick [2] |
| Missed mandatory pit | no stop in box inside window | race invalid / DSQ (admin-applied in stock) [4] |
| Back-to-pits abuse | teleport command in race | optional penalty + must be stopped (CSP) [17] |

No built-in strike system, stop-and-go, min pit time, or collision fault — `PENALTIES=1`-style keys don't exist. [1][2]

### 4b. Plugin/league layer (Real Penalty — de-facto league standard)
- Jump start ⇒ DT (serve first pit pass). Pit speeding: entry check <100 km/h, lane 80; minor ⇒ time penalty, major ⇒ DT. [18][19]
- Cuts: 4 wheels out = cut; slow while yellow graphic shows → turns green, no strike. 5 cuts allowed, **6th ⇒ DT** (serve that/next lap); final-lap excess ⇒ time added. Variant: 3 wheels out = warning, 3 warnings ⇒ +10 s. [18][19]
- Rolling-start speeding >100 km/h ⇒ DT, >125 ⇒ SG30; overtaking pre-green ⇒ SG30. [12]
- Steward menu: warning/reprimand, time (+5/10/30 s), position, grid drop, DT, session DSQ, points deduction, ban. [20]

### 4c. `(ACC)` built-in director — best template
Penalty ladder: **Warning (W) → lap removal (LR, quali) → Drive-Through (DT) → Stop&Go SG10/20/30 → post-race time (PR) → Disqualification (DQ)**; repeat/unserved escalates (DT+DT ⇒ SG30); **not served within 3 laps ⇒ DQ** + teleport to pits, controls locked; final-lap penalty ⇒ post-race seconds. [15][21]
- Track limits: only if time gained (microsector vs reference); 3 warnings ⇒ DT; big gain ⇒ instant DT/SG/DQ; quali/hotlap cut ⇒ lap invalid instantly. [15][21]
- Pit speeding (50 km/h ACC): split-second tolerance; DT ≤70 km/h, SG30 >70, DSQ gross; P/Q speeding ⇒ teleport to garage. Blocking pit lane / wrong way ⇒ DSQ. [15][21]
- Collision: no auto penalty; safety-rating hit only (stewards post-race). [21]
- Flags: yellow=incident ahead, blue=lapped car let pass, black/white diagonal=cut/slow, black=DSQ. [16]

## 5. Pit stops

- Entry: slow to ≤80 km/h **before** pit-entry line; forced limiter holds 80 in lane; collisions off in pits by default (CSP can keep). [17][19]
- Box: stop in own marked box (red outline `(ACC)`); pit menu/strategy preset pre-selected: **fuel to add (L), tyre compound/change, repair body/engine/suspension**; service runs in parallel by default (`PITS_ORDER=<FTR>`, CSP can sequence). Time ∝ fuel + tyres + repair severity. [17]
- Mandatory stop valid only if: cross pit-entry line **and** fully stop in box **inside window**; extra stops outside window allowed but don't count. [4]
- DT serving: traverse lane at limit, no box stop; SG: stop in box, timer, no service; serving SG inside mandatory window doesn't satisfy mandatory stop `(ACC)`. [15][21]
- Exit: limiter until pit-exit line, merge respecting white line/traffic; speeding on exit = same penalties.
- `(ACC)` adds: engine off to start service, manual restart, ~30 s default tyre+fuel+driver-swap, MFD pit page set a lap ahead, tyre-set limits per weekend (sprint 5, enduro 6/9/∞). [8][22]

## 6. Results / podium UI layout

Stock AC: minimal full-screen standings table between sessions (`RESULT_SCREEN_TIME`), same table at race end; columns ≈ Pos, Driver, Car, Laps, Total/Gap, Best Lap. No podium scene. [7] Richer classification (server results JSON / hosting panels) — replicate this column set: [10]
- Header: session type, track, date, winner/pole, session fastest lap (+driver), laps/duration.
- Table rows in finishing order: **Pos** (or `DSQ`, row faded), **Driver** (+flag, team sub-line, red penalty tag e.g. `Time Penalty: 5s`/`−1 lap`/`Disqualified`), **Car**, **Laps**, **Time/Total** (penalties included), **Gap** (+s or +N laps; quali: gap to pole best), **Best Lap** (+tyre compound tag), plus optional Potential (sum best sectors), Consistency %, Cuts, Collisions.
- Lap-analysis sub-view: per-driver lap list (Lap, Pos at lap end, Time, S1/S2/S3), personal best bold, session best purple, cut laps excluded from best. [10]
- `(ACC)` end-of-race: splash results in all modes → cooldown lap/ESC → live leaderboard (badge+class icons, grid pos till split 1, official pos after flag) → official summary; **podium sequence top-3**; fireworks at leader finish. [8]
- Live HUD tie-ins: standings tower (pos, gap, best, penalty icon), session clock/laps-left, pit-window indicator (greyed when closed — classic DSQ confusion source), penalty banner + laps-to-serve countdown, flag banner top-centre. [15][23]

## Replicate in WEB-AC: race director spec

State machine (single authoritative `RaceDirector`, ticked with sim):
`SETUP → PRACTICE → RESULTS → QUALIFYING → RESULTS → GRID_WAIT → LIGHTS → RACE → OVERTIME → CLASSIFICATION → (RACE2_REVERSED | LOOP | EXIT)`, every state skippable by host/player ("Next Session"), results auto-advance after `resultScreenTime` (default 15 s SP, 60 s MP-style).

Config (defaults): `practiceMin=10, qualiMin=10, raceMode=laps|time, raceLaps=10|raceMin=20, gridWaitSec=30, resultScreenSec=15, raceOverTimeSec=120, extraLap=false, reversedGrid=0, qualiOvertimePct=120, joinOpen=2, fuelRate/tyreWear/damage=100, allowedTyresOut=2, startRule=driveThrough|teleport|locked (default driveThrough; teleport if laps≤3), pitWindow=null|{start,end,unit:lap|min}, pitSpeedKmh=80, penalties=off|casual|strict`.

Rules engine:
1. **Timing**: per-car lap/sector timing, valid-lap flag (cut ⇒ invalid for best, still counts for race distance), best lap, gaps by track-progress + time, live order; quali grid = best valid lap asc, no-time to back in entry order; quali clock + overtime `120%×poleLap` for cars on flying lap.
2. **Start**: place grid slots from track data; lock throttle/brake hold during `GRID_WAIT`; lights: 5 reds at 1 s, random 0.2–1.5 s hold, out = green (record reaction); movement >0.3 m pre-green = jump start ⇒ penalty per `startRule`; AI launch delay by skill.
3. **Track limits**: wheels-out count vs surface tags; cut event if >`allowedTyresOut` and (gained time vs reference microsector OR shortcut spline-skip). Casual: gas-cut 3 s/slow-to-give-back (yellow→green graphic). Strict (ACC ladder): warnings 1–3 ⇒ DT, gain >1 s ⇒ +5 s, >3 s ⇒ DT; quali cut ⇒ lap invalid + next-lap invalid if last-corner cut.
4. **Pit lane**: entry/exit lines, speed check each tick in lane (0.5 s tolerance), limiter auto-engages (player-toggleable, forced in casual); speeding ⇒ DT (minor +5 s strict-off), gross (>limit+30) ⇒ SG30/DSQ strict. Box stop ⇒ pit menu (fuel L, tyres compound, repair toggles) with parallel service timer; mandatory-window validation flag per car; unserved mandatory at flag ⇒ +30 s casual / DSQ strict.
5. **Penalty queue**: `{type:W|DT|SG10/20/30|TIME|DSQ, lapsToServe:3, issuedLap, reason}`; serve DT = pit-lane traversal no stop, SG = box stop no service; unserved in 3 laps ⇒ DSQ (strict) or convert to +30 s (casual); final-lap ⇒ post-race time; stacking escalates DT→SG30. Banner UI: reason, penalty, serve-by lap; tower icon.
6. **Flags/incidents**: yellow sector (stopped/spun car), blue (lapping, 3 corners to yield strict), wrong-way >3 s ⇒ warning→DSQ, contact counter (rating only, no auto fault), back-to-pits in race = pit-lane start + time loss (no free teleport advantage).
7. **Finish/classification**: chequered at leader; overtime countdown; classify by laps then time + penalties; DNF/DSQ rows faded with reason; fastest lap (valid) highlighted purple; podium screen top-3 (car/driver cards, gaps, best laps) + full table (Pos, Driver, Car, Laps, Time/Gap, Best, Pit stops, Penalty tag) + lap-chart tab; export JSON result (session, classification, laps, sectors, cuts, penalties) mirroring AC result file.
8. **AI compliance**: AI obey same director (jump-start chance ~0, pit when fuel/tyres/mandatory requires, serve penalties, yield on blue) so SP weekend is fair; difficulty scales pace/aggression, not rule exemption.

Sources:
[1] https://connecthosting.net/blog/assetto-corsa-server-cfg-ini-explained
[2] https://connecthosting.net/blog/assetto-corsa-league-race-weekend-setup
[3] https://assettoservers.com/guides/how-to-configure-practice-qualifying-and-race-sessions
[4] https://www.assettocorsa.net/forum/?faq/assetto-corsa-dedicated-server-manual.28/
[5] https://knowledge.wslatl.com/article/assetto-corsa/server-settings-explained
[6] https://origin.ludo.guide/guide/assetto-corsa/side-quests-activities/quick-race-race-weekend
[7] https://www.playstationlifestyle.net/review/513923-assetto-corsa-ps4-review-misero-turismo
[8] https://steamdb.info/patchnotes/3868066/
[9] https://alt.thesimgrid.com/championships/10670/rules
[10] https://wiki.assettohosting.com/assetto-corsa/results/
[11] https://www.overtake.gg/downloads/qualitimes-%E2%80%93-qualifying-times-hud-for-assetto-corsa.89375/
[12] https://docs.worldsimseries.com/article/32-rolling-start-assetto-corsa-real-penalty
[13] https://www.overtake.gg/threads/assetto-corsa-support-league-non-f1-weekends.138633/page-22
[14] https://evoforge.fr/en/guides/assetto-corsa-evo-server-advanced-settings/
[15] https://www.overtake.gg/threads/acc-release-7-%E2%80%93-multiplayer-and-esports-event-notes.166904/
[16] https://pescm.porsche.com.my/documents/PESCM26_Sporting_Regulations.pdf
[17] https://cup.acstuff.club/docs/csp/misc/server-extra-options
[18] https://virtualvelocity.racing/racing-rules.html
[19] https://docs.worldsimseries.com/article/18-driver-swap-assetto-corsa
[20] https://alt.thesimgrid.com/championships/28739/rules
[21] https://coachdaveacademy.com/tutorials/understanding-penalties-in-acc/
[22] https://traxion.gg/the-dark-art-of-mastering-pit-stops-in-assetto-corsa-competizione/
[23] https://www.facebook.com/groups/1183684355314108/permalink/2758116121204249/
