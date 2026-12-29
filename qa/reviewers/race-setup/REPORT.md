# Reviewer 4/15 — Race setup / session (Quick Drive + pause)

Recon: `recon/ui/race-setup-session.md`, `loading-pause-results-deep.md`,
`recon/modes/race-weekend-rules.md`, FIDELITY top-30 #15/#19 + §1.4,
`recon/ui/audit-track-select-setup.md` #9–15, CM screenshot
`recon/images/ui/car-select-06-cm-quick-drive.jpg` (ground truth labels:
`Opponents strength: 88.0±6.0%`, `Opponents aggression: 20±15%`,
`9 opponents`, `Starting position: Last`, `Race duration: 1 lap`,
`Grid type: Same car`, `Penalties` checkbox, `Time: 10:17`,
`Weather: Mid Clear`, `Track: Green`, `Temperature: 17.0 °C`, green-text
`Go!` bottom-right).

## Iter 1 — ranked mismatches (pre-fix, from code + recon; screenshot below)

1. **HIGH (FIDELITY #15) No AI strength/aggression/variation rows at all.**
   AC/CM: strength 80–100%, aggression 0–100%, ± variation. Engine AI
   supports skill+aggression (`src/race/ai.js`) but `game.js` hard-codes
   random skill 0.62–0.95 and never passes aggression.
2. **HIGH (FIDELITY #19) Exact weather/time collapse.** Setup shows 7 AC
   presets + Rain and 08:00–18:00 clock, but `start()` sends only coarse
   enums and `_normalizeConfig` drops `timeClock`/`weatherPreset` — the
   exact values `_newScene` tries to read from `this.config`. Heavy Fog ≡
   Light Fog, 16:30 ≡ 18:00 in the actual race.
3. **MED No track-grip row.** AC: Dusty/Old/Slow/Green/Fast/Optimum
   (86%→100%, rubbering). `environment.js` implements presets; setup has
   no `Track:` row and config never carries `gripPreset` (always Optimum).
4. **MED No air-temperature row** (AC 10–36 °C; env supports `ambientC`).
5. **MED No Penalties toggle / Grid type** (CM rows; director supports
   `penalties: off|casual|strict`; opponents always random same-class,
   CM default `Same car`).
6. **MED Weekend has no session lengths** (practice/quali minutes; director
   supports `practiceMinutes`/`qualiMinutes`, config drops them).
7. **LOW Defaults**: 13:00 vs suggested 14:00; opponents 9 vs
   min(11, pitBoxes−1). (Last-setup persistence may override; fresh profile
   check in drive output.)
8. **Pause**: inventory exact (`Resume/Back to pits/Restart Session/Replay/
   Exit`, no Options in list) but footer leaks `Settings`/`Photo Mode`
   links + invented `Paused` header (audit-loading-pause-results §6).
   `results.js` claimed by reviewer 14 — verified here, fix left to 14
   unless unclaimed at end.
9. **Go!**: bottom-right, green text on dark — actually matches CM
   screenshot; keep, do not repaint pink (that's CM-Linux picker surface,
   reviewer 3).

Already exact: mode row form, laps/opponents/start-pos/weather/time labels,
08:00–18:00/30-min, 7 presets, opponent pit-box cap, assists presets,
last-setup persistence, contextual solo hiding of race rows.

## Iter 2 — fixes applied (replacement reviewer, from ~02:55 HKT)

Prior reviewer died after iter-1 analysis + drive.mjs (no screenshots, no
code). Baseline shot was queued behind 14 reviewers on the one-browser
flock, so fixes landed while queued; first capture is therefore post-fix
and labelled iter2. AI skill/aggression plumbing in game.js had already
landed via reviewer 14 (strength−U(0,variation), aggression to
AIController) — verified in diff, not redone.

1. **Setup rows added (CM order)** in `src/ui/select.js` setup section:
   Race duration → Qualifying duration (Weekend only) → Opponents
   strength `90.0±5.0%` (80–100, 0.5 steps) → Strength variation ±0–15%
   → n opponents → Opponents aggression 0–100% → Grid type
   (Same car/Same class) → Starting position → Penalties checkbox;
   conditions: Time, Weather (Rain relabelled `Rain (CSP)`), Track:
   Dusty/Old/Slow/Green/Fast/Optimum, Temperature 10–36 °C.
   Setup column density tightened (group gap 12→8, slider h 22→18).
2. **Exact config reaches race**: `start()` now sends timeClock,
   weatherPreset, aiStrength/aiVariation/aiAggression, gridType,
   penalties, qualiMinutes, gripPreset, ambientC, startPos;
   `game._normalizeConfig` validates/keeps all (was dropping
   timeClock/weatherPreset); `_newScene(..., exactConditions)` passes
   grip/ambient to environment only for race builds (menu backdrop no
   longer inherits stale race conditions); Same-car grid uses player
   model in other liveries; director receives penalties/qualiMinutes
   via cfg. Weekend practice minutes NOT faked: engine weekend =
   quali → race, so only the real quali-minutes row exists.
3. **Persistence/defaults** `src/core/settings.js`: lastConfig gains
   startPos/aiStrength/aiVariation/aiAggression/gridType/penalties/
   qualiMinutes/gripPreset/ambientC with validation; fresh defaults =
   recon suggested (11 opponents, 5 laps, 14:00, Mid Clear, Fast,
   22 °C, 90±5, aggression 50, Same car, penalties casual, quali 10).
   Node-verified clamp/fallback round-trip.
4. **Pause bare vanilla list**: `results.js` mountPause drops invented
   `Paused` header/kicker + Settings/Photo Mode footer links;
   `game._showPauseFallback` now identical inventory
   (Resume/Back to pits/Restart Session/Replay/Exit), square, near-black,
   red hover (was Settings/Photo/Finish/Quit, rounded blue-grey).
   (results.js was rev14-claimed, untouched since 02:48; claimed here.)
5. Tests: `node --test tests/{smoke,timing,physics}.test.js` 38/38.

## HOLD 03:31 HKT — coordinator merging origin/main (WIP 4fb74a1)

Edits + browser launches held until RESUME. Status at hold: iter-2 code
complete + tests 38/38, but NO screenshot yet — browser flock starved
this reviewer twice (iter1 drive timed out at 600 s queued; iter2 drive
killed at ~28 min queued on HOLD, never acquired the lock; ~38 drive
processes were queued swarm-wide, flock retry is an unfair lottery).
On RESUME: relaunch `node qa/reviewers/race-setup/drive.mjs 2`, view
iter2/iter2-weekend/iter2-race/iter2-pause vs CM shot, verify ENV block
(expect clock 16.5, heavyClouds, dusty grip ~86%, ambient ~28 °C, AI
skill 0.89–0.95, aggression 0.30, same-car entryCarIds, penalties
casual, qualiMs from weekend slider), polish (iter3), re-launch.

## Round 2 (03:41 HKT, merged 232adf7; HEAD moved to 64db0f7 perf pass during queue)

Iter2 drive relaunched 03:42, queued 25 min behind ~35 drives, timed out
(exit 124) without acquiring the flock — third starvation for this area.
Rather than burn a second queue cycle on an iter2-only shot, iter3 polish
landed first and ONE iter3 capture verifies iter2 rows + iter3 rows
together (drive.mjs unchanged flow, same ENV assertions plus new fields).

### Iter 3 — vs CM shot (`car-select-06-cm-quick-drive.jpg`, viewed full-size)

CM rows still missing / lying after iter2, fixed:
1. **Aggression variation** — CM label is `Opponents aggression: 20±15%`;
   iter2 had a bare %. Added variation slider (0–25, default ±10), label
   `50±10%`, persisted + normalized (`aiAggressionVariation`).
2. **Aggression slider lied** — `game.js` floored every AI at
   `max(slider, 0.8+U(0,0.2))`, so CM 20% raced at 80–100%. Now exact:
   `(aiAggression ± U(0,variation))/100` per driver. Pace hardness stays
   in skill (0.88 floor from Sean's grid, unchanged, noted below).
3. **Wind** — CM `Wind: 16.6 km/h WSW` + compass. Added Wind slider
   0–40 km/h (default 16.0) + direction select (8-point, default SW=225°,
   env's prior default); config `windKmh/windDirDeg` → `_newScene` passes
   `windMs=kmh/3.6, windDirDeg` to environment (was fixed 6 m/s/225°).
4. **Penalty for jump start** — CM select (shot: Disabled). Added select
   Disabled/Drive-through/+5 seconds/Teleport to pits →
   director `startRule` locked/driveThrough/time5/teleport (director
   already implemented all four; config previously dropped it).
   Default Drive-through (director default).
All four: select.js state/persist/start payload, settings.js defaults +
validation (node-verified clamp 99→25, 55→40, bogus startRule→
driveThrough; defaults 10/driveThrough/16/225), game.js
`_normalizeConfig` keeps/validates. Tests 38/38 after iter3.

### Capture attempts + verified values (round 2 close-out)

Queue starvation, documented not faked: iter2 25 min timeout (exit 124,
never acquired flock, ~35 drives queued); iter3 harness 30-min lock
timeout; iter3b killed by runtime restart at 13 min; **iter3c acquired
the flock** and verified the live setup screen, then died on
`Page.captureScreenshot` protocol timeout at the Weekend shot (only
`iter3-menu.png` saved); iter3d queued 33 min, exit 124. drive.mjs now
retries each shot 3× (`safeShot`) so one screenshot timeout no longer
kills the run. Rerun when queue thins:
`node qa/reviewers/race-setup/drive.mjs 3` — expect ENV clock 16.5,
heavyClouds, dusty ~86%, ambient ~28 °C, wind ~4.4 m/s (16 km/h slider
at 0.4), skill 0.89–0.95, aggression 0.30±0.13 (NOT ≥0.8), same-car
entryCarIds, penalties casual, startRule time5, qualiMs 15 min.

Verified live in iter3c (fresh profile, real clicks): defaults exact —
5 laps, strength `90.0±5.0%`, 11 opponents (max 11 · 26 pit boxes),
aggression `50±10%`, Grid Same car, Starting Last, Penalties on,
Penalty for jump start options Disabled/Drive-through/+5s/Teleport,
Time 14:00, Weather Mid Clear (7 presets + Rain (CSP)), Track Fast
(Dusty…Optimum), Temperature 22.0 °C, Wind `16.0 km/h SW` + 8-point
direction. All sliders/selects responded to real input (opp/laps/time/
strength/aggression/variation/temp/weather/grip/grid/agg-variation/
wind/jump-start/penalties toggle/Weekend quali-minutes).

Two iter3c findings fixed after capture, NOT yet screenshot-verified:
(a) `Go!` computed colour was white `rgb(232,232,230)` — `.sel-root
button{color:inherit}` (0,1,1) beat `.sel-go` (0,1,0); raised to
`.sel-root .sel-go` so CM green `#8bc34a` actually applies.
(b) Aggression-variation field moved directly under Opponents
aggression (was after Starting position).

Remaining known gaps vs CM shot: Candidates/preset Save-Share row,
Real/Ideal conditions checkboxes, practice minutes (engine weekend =
quali→race; not faked), skill floor 0.88 (Sean's harder grid; strength
slider below ~88 is partially floored — aggression floor removed,
skill floor kept deliberately). Pause bare-vanilla list unchanged from
iter2, still not screenshot-verified (same flock starvation).
