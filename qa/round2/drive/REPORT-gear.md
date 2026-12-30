# Round2 T10-A1 — "gear stuck in 1st at 67 km/h" investigation

Source report: `qa/reviewers/loading-countdown/REPORT.md` iter3 +
`iter3.log` probes: player gear=1 at 68.7 km/h / 6392 rpm, then
67.3 km/h / 6254 rpm, then 68.5 km/h / 6362 rpm, throttle=1 throughout,
AI at 87 -> 170 km/h. Car: Abarth 500 Assetto Corse (redline 6500,
gears [3.00, 2.20, ...], finalDrive 3.62, wheelRadius 0.31).

## Verdict: not a drivetrain bug — the player car was in MANUAL mode

No change to `src/physics/drivetrain.js` or `vehicle.js` was made or is
warranted. Auto shifting works; manual holding 1st on the limiter is
the pinned contract (`tests/controls.test.js` "manual gearbox shifts
on gearUp edge and holds gear", `tests/physics.test.js` "manual
gearbox shifted up by itself" assertion). Auto-shifting in manual mode
to "fix" this would break AC parity and those tests.

## Root cause

1. Default settings preset is AC "Racer": `src/core/settings.js`
   `DEFAULT_SETTINGS.assists.autoGear = false` (manual gearbox).
   `src/core/game.js` passes `settings.assists.autoGear` to the player
   Vehicle, but hardcodes `autoGear: true` for AI cars — exactly the
   observed split (player plateaued, AI pulled away).
2. The QA drive held only W through/after the lights and never pressed
   E (gearUp), so in manual mode nothing could ever shift.
3. The plateau is the rev limiter in 1st: 1st gear tops out at
   ~69 km/h at the 6500 rpm redline; the limiter cuts at 6490 and
   re-engages ~6200, so speed/rpm bounce in a narrow band forever.
   Note the probe rpm (6392) is *above* the auto upshift trigger
   (0.97 x 6500 = 6305 rpm wheel rpm at full throttle,
   `drivetrain.js` upFrac) — proof auto mode was off, since in auto
   the shift fires the same substep the trigger is crossed (paddle
   override does not block upshifts either).

## Reproduction (Node, Vehicle + real roster car, full throttle)

Countdown path included (5 s handbrake + full throttle, `pinTo` each
frame, as in game.js): at lights-out gear=1, rpm=3900 (launch ceiling),
0 km/h, no reverse/pre-shift in either mode.

Auto (`autoGear: true`) launch log, Abarth:

| t (s) | gear | rpm | km/h |
|---|---|---|---|
| 0 | 1 | 3900 | 0.2 |
| 3.92 | **1->2** | 6242 pre-shift (0.960x redline) | 67.8 |
| 5.0 | 2 | 5719 | 84.6 |
| 5.49 | **2->3** | 6266 pre-shift (0.964x) | 92.6 |
| 7.57 | 3->4 | ~6025 | 119.7 |
| 10.80 | 4->5 | 6064 | 149.7 |
| 16.37 | 5->6 | 6101 | 181.7 |
| 25 | 6 | — | 206 (max rpm seen 6299, no limiter bounce) |

Manual (`autoGear: false`) launch log, Abarth — matches the browser
probe (67.3-68.7 km/h, 6254-6392 rpm) almost exactly:

| t (s) | gear | rpm | km/h |
|---|---|---|---|
| 5 | 1 | 6451 | 69.4 |
| 6 | 1 | 6345 | 68.2 |
| 7 | 1 | 6241 | 67.1 |
| 8 | 1 | 6512 | 70.0 |
| 9 | 1 | 6405 | 68.9 |
| 11 | 1 | 6214 | 67.3 |

One `gearUp` edge from the plateau: 1->2 immediately, >85 km/h 3 s later.

Whole roster, auto, full throttle: all 24 cars shift 1->2 and 2->3,
pre-shift rpm 0.947-0.967x redline, 2->3 reached at t=3.32 s
(Nissan GT-R) to 8.22 s (Lotus 49); Abarth 5.49 s. No car sticks.

## Fix / follow-up (outside this task's edit scope — needs owner call)

The drivetrain needs no fix. The player-facing issue is that a
keyboard player on the default Racer preset who only holds W will sit
on the limiter at ~68 km/h with no prompt. Options, in order of
preference:

1. QA/drive scripts: enable Automatic gearbox (Gamer preset) or press
   E at ~6200 rpm when the intent is a W-only launch check; probe
   `assists.autoGear` in future drive logs so this is self-evident.
2. UX: HUD shift prompt / flashing gear indicator when bouncing on the
   limiter in manual mode (AC shows shift lights; a prompt is the
   keyboard-friendly equivalent).
3. Only if product wants W-only driving by default: change the default
   preset to Gamer in `src/core/settings.js` — but that contradicts
   the documented AC Racer default, so it is a deliberate product
   decision, not a bug fix.

## Regression test

`tests/gear.test.js` (new, 3 tests, all pass; `tests/controls.test.js`
13/13 pass, run serialized after):

- Abarth auto launch incl. countdown hold: 1->2->3, shift rpm
  0.88-1.0x redline, 1->2 at 60-75 km/h, no limiter bounce, gear>=3
  and >110 km/h by 8 s.
- Every roster car auto-shifts 1->2->3 within 12 s at 0.85-1.02x redline.
- Manual Abarth reproduces the reported plateau (gear=1, 62-74 km/h,
  rpm >0.9x redline, zero self-shifts) and releases on one gearUp edge.
