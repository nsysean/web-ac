# T2-A5 — Full AI race proof (grid → lights → laps → standings → pause → finish → results)

**Verdict: PASS, natural finish, zero console/page errors.** One real bug found
(gear-shift edge expiry at low fps, below); no code fix applied (gear is T10
scope — exact one-line fix proposed for claim).

Setup: harness flock (one browser), 640×360, quality=low (set via
`__webac.settings` + `applyQuality()`, harness setup only), real clicks
Quick Race → Brands Hatch Indy card → laps slider 2 → Go!; 11 opponents
(default, strength 90±5%), player P12/12. Driving: real keys, closed-loop
(W/S/A/D + E/Q shifts from heading/speed probes). No time-acceleration API
exists (`MAX_FRAME_DT=0.2` clamp in game.js) → patient polling; sim ran
~0.07–0.3× wall under SwiftShader (race 188.9 s sim ≈ 14 min wall).
Drive: `drive.mjs`, full probe log `log.txt` (run 1 aborted, `log-run1.txt`:
abandoned screenshot captures poisoned the CDP queue under load ~9.4 —
evaluates took ~100 s; fixed by awaiting captures + dropping menu/setup shots).

## Stage verdicts

| Stage | Verdict | Evidence |
|---|---|---|
| Grid | ✅ | `03-grid.png` 1 red, P12/12, Lap 1/2, 12 entries, config `{race, brands-hatch-indy, laps:2, opp:11}`, W held pre-GO: 3900 rpm, 0 km/h, maxPreGoKmh=0 (pin/handbrake hold, no jump start) |
| Lights | ✅ | `04-lights.png` 4 reds (probe lit 4→5 during capture), green=0 throughout, housing shown; GO at raceT=0.1 lit=0, no green/GO splash |
| Lap 1 | ✅ | `05-lap1-standings.png` raceT≈20–22.6, P12, GAP +8.596; leader K. Tanaka, P2 J. Novak +0.299, P3 L. Moreau +0.536 |
| Standings | ✅ (data) / ⚠️ (shot) | Probe standings live every poll (gaps/intervals move, order changes: Voss→Tanaka→Novak→Moreau→Petrov led). At 640×360 the tower app is not visible in-frame and HUD apps overlap the speedo — 720p stack already verified by hud-timing; small-viewport HUD is the gap |
| Pause | ✅ | `06-pause.png` Escape → state=paused, raceT frozen 38.2→38.2 over 3 s, menu Resume/Back to pits/Car Setup/Restart Session/Replay/Exit; Resume click → state=race |
| Finish | ✅ | `07-finish-chequered.png` CHEQUERED FLAG banner, flag=chequered, fin count 2→11/12 while player completed lap 2; player crossed at raceT=188.9, fin=12/12, phase=finished — **natural finish, no finishSession fallback** |
| Results/podium | ✅ | `08-results-podium.png` Final Classification P12, full 12-row table in probe text; no podium splash by design (vanilla classification, results.js) |
| Console errors | ✅ | errors: none, warnings: 0, whole session |

## Timings / classification

Winner A. Petrov 1:57.275, fastest lap 0:54.325. Player best/last 1:18.700
(lap 1 was 1:41.750 gear-limited, see bug), +1:11.608, P12.

| Pos | Driver | Gap | Best lap |
|---|---|---|---|
| 1 | A. Petrov | 1:57.275 | 0:54.325 |
| 2 | E. Fischer | +1.692 | 0:54.767 |
| 3 | L. Moreau | +7.142 | 0:58.367 |
| 4 | K. Tanaka | +12.417 | — |
| 5 | R. Costa | +29.000 | — |
| 6 | T. Walsh | +36.808 | — |
| 7 | M. Voss | +38.017 | — |
| 8 | J. Novak | +40.058 | — |
| 9 | N. Haddad | +42.183 | 0:56.992 |
| 10 | P. Duarte | +48.758 | — |
| 11 | S. Lindqvist | +50.142 | — |
| 12 | You | +1:11.608 | 1:18.700 |

AI pace sanity: leader lap 1 ≈58.4 s (Moreau), best laps 54.3–58.4 s on the
1.929 km Indy layout; field spread +50 s over 2 laps at 90±5% strength with
the 88% skill floor — tail AI are much slower than head AI. Resets: 0,
player stayed on asphalt (lateral within ±5 m) all race.

## Bug found (not fixed — T10 gear scope, claim before editing)

**Manual upshift is impossible below ~3 fps.** Player sat on the gear-1
limiter at 68–69 km/h for all of lap 1 despite repeated KeyE presses;
one shift landed on lap 2 (gear 2, 95 km/h) when frame rate rose.
Cause: `src/core/input.js` `FRAME_EDGE_TTL_MS = 350` — `frameEdge()`
discards a gear press if the next `poll()` is >350 ms wall after it, and
SwiftShader frames here took 0.7–10 s. Escape/pause worked (separate path).
Proposed trivial fix for T10/input owner: raise `FRAME_EDGE_TTL_MS` to
~5000 (frame edges are cleared every poll anyway; TTL only guards stale
menu presses), same consideration for `EDGE_QUEUE_TTL_MS = 700` (consume()
actions: reset/camera/photo at low fps).

## Other observations

1. **GAP +1.048 shown pre-GO** on grid/lights shots (already noted in
   loading-countdown iter3; still present).
2. **Results best-lap "—" for 6 of 11 AI finishers** (P4–P8, P10, P11)
   despite completing 2 laps — presumably every lap invalidated (cuts),
   or bestLapMs not recorded for them; worth a director check. Head/tail
   mix (P9 has a best, P4 doesn't) argues invalid laps, not position.
3. HUD at 640×360: timing header truncated ("CURRE"), fuel/damage apps
   overlap speedo arc, standings tower off-frame. Not a 720p issue.
4. Player launch: 0→70 km/h by raceT=12.4 (gear-1 limited, closed-loop
   steering coarse at probe cadence) — harness driving, not a game claim.
