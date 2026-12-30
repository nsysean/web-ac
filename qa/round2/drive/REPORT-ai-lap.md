# WEB-AC round2 T10-A2 — AI full-lap completion (headless node proof)

**Verdict: PASS after ai.js fixes (claimed below). Before fixes the AI could
not lap Monza at all; after fixes it laps all 9 circuits cleanly — 0%
off-track, 0 barrier hits, never leaving `normal` mode — at skill 0.98 and
0.88, and in every car class on Monza/Spa/Brands.**

Probe: `qa/round2/drive/ai-lap-probe.mjs` (self-contained; maps bare `three`
to `vendor/three.module.js` for node). Reproduce:

```
node qa/round2/drive/ai-lap-probe.mjs            # all 9 tracks x skill 0.98,0.88, serial
node qa/round2/drive/ai-lap-probe.mjs monza --skill 0.98 --trace 5
```

Exit code 0 iff every run completes. Full default matrix: ~33 s wall on this
box (RAM checked first: ~0.5 GiB available; runs serialized, one track built
at a time, `--max-old-space-size=512` used for the runs below).

## Method (mirrors game.js, no browser/rendering)

- `buildTrack(trackDef, null, { geometry: false })` → shipped racing line,
  `sampleSurface`, `gridSlots`. Car starts on pole grid slot, GO at t=0
  (seeded start delay included in lap 1), runs to unwrapped progress 2.0.
- AI polled 60 Hz (game `_pollInputs`), `Vehicle` stepped 120 Hz
  (`PHYSICS_DT`), surface sampled 60 Hz, `resolveCollisions` (barriers)
  after every physics step. Opponent assists as in game:
  `{abs, tc, autoGear, stability: 0.4}`. No traffic, dry.
- Reported lap = flying lap (progress 1.0→2.0, crossing-interpolated);
  lap 1 = standing-start lap. Off-track % = grass/gravel share of 60 Hz
  surface samples on the flying lap; beyond-line % = |lateral| > local
  halfWidth (kerb/apron included). Car: `bmw-z4-gt3`, seed 8919,
  aggression 0.5 unless stated.

## Results — GT3, all circuits (final ai.js)

| Track | Len (m) | Skill | Flying lap | Lap 1 (standing) | Avg km/h | Top km/h | Min km/h | Off-track % | Beyond-line % | Max \|lat\| m | Barrier hits | Done |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|:--:|
| Monza | 5791.6 | 0.98 | 2:01.594 | 2:05.622 | 171.5 | 264 | 70 | 0 | 0 | 4.8 | 0 | ✅ |
| Monza | 5791.6 | 0.88 | 2:01.496 | 2:05.499 | 171.6 | 264 | 70 | 0 | 0 | 4.4 | 0 | ✅ |
| Spa-Francorchamps | 7004.7 | 0.98 | 2:32.760 | 2:35.148 | 165.1 | 262 | 66 | 0 | 0 | 2.7 | 0 | ✅ |
| Spa-Francorchamps | 7004.7 | 0.88 | 2:33.156 | 2:35.571 | 164.6 | 261 | 65 | 0 | 0 | 2.7 | 0 | ✅ |
| Brands Hatch Indy | 1928.8 | 0.98 | 0:45.333 | 0:47.677 | 153.2 | 217 | 74 | 0 | 0 | 3.9 | 0 | ✅ |
| Brands Hatch Indy | 1928.8 | 0.88 | 0:45.596 | 0:47.935 | 152.3 | 215 | 73 | 0 | 0 | 3.6 | 0 | ✅ |
| Silverstone GP | 5890.9 | 0.98 | 2:13.522 | 2:16.519 | 158.8 | 256 | 69 | 0 | 0 | 6.9 | 0 | ✅ |
| Silverstone GP | 5890.9 | 0.88 | 2:13.067 | 2:15.834 | 159.4 | 257 | 68 | 0 | 0 | 5.2 | 0 | ✅ |
| Imola | 4909.0 | 0.98 | 1:58.658 | 2:02.273 | 148.9 | 255 | 66 | 0 | 0 | 5.1 | 0 | ✅ |
| Imola | 4909.0 | 0.88 | 1:58.568 | 2:02.196 | 149.1 | 255 | 65 | 0 | 0 | 3.3 | 0 | ✅ |
| Zandvoort | 4259.0 | 0.98 | 1:56.146 | 1:58.837 | 132.0 | 230 | 62 | 0 | 0 | 3.2 | 0 | ✅ |
| Zandvoort | 4259.0 | 0.88 | 1:56.731 | 1:59.420 | 131.3 | 231 | 61 | 0 | 0 | 3.4 | 0 | ✅ |
| Red Bull Ring | 4318.0 | 0.98 | 1:42.499 | 1:45.014 | 151.7 | 244 | 71 | 0 | 0 | 3.1 | 0 | ✅ |
| Red Bull Ring | 4318.0 | 0.88 | 1:42.860 | 1:45.435 | 151.1 | 244 | 70 | 0 | 0 | 3.2 | 0 | ✅ |
| Nürburgring GP | 5148.5 | 0.98 | 2:11.271 | 2:14.045 | 141.2 | 229 | 71 | 0 | 0 | 3.4 | 0 | ✅ |
| Nürburgring GP | 5148.5 | 0.88 | 2:11.919 | 2:14.632 | 140.5 | 229 | 71 | 0 | 0 | 3.9 | 0 | ✅ |
| Laguna Seca | 3602.7 | 0.98 | 1:36.185 | 1:39.348 | 134.8 | 239 | 62 | 0 | 0 | 2.8 | 0 | ✅ |
| Laguna Seca | 3602.7 | 0.88 | 1:36.790 | 1:39.934 | 134.0 | 237 | 62 | 0 | 0 | 3.6 | 0 | ✅ |

18/18 runs completed 2 laps, all in `normal` mode for every frame.
New tracks (Silverstone/Imola/Zandvoort/Red Bull Ring/Nürburgring GP/
Laguna Seca) were data-ready in `tracks.js` and are included above.

Robustness (skill 0.98, Monza/Spa/Brands, flying lap, off-track %):
road Abarth 2:24.890 / 3:00.604 / 0:52.913, 0%; formula SF15-T
1:43.100 / 2:12.037 / 0:40.444, 0%; classic 312T 2:32.548 / 3:19.150 /
1:02.069, 0% (after class trim, see fix 6); drift E30 2:28.898 /
3:23.820 / 0:58.786, 0%. GT3 seeds 1 and 424242: Monza 2:01.588 /
2:01.552, Spa 2:32.808 / 2:32.793, Brands 0:45.339 / 0:45.405, all 0%.

## Before fixes (same probe, Monza GT3 skill 0.98)

FAIL: lap 1 = 8:09.993, DNF at progress 1.721 after 900 s sim, flying-lap
off-track 73.9%, 47 barrier hits, modes normal/recover/reverse =
20806/10216/22979 frames. Straights were fine; the car ploughed/spun off
at every slow corner (Rettifilo, Roggia, Lesmo, Ascari, Parabolica) and
then sat at 0 km/h in reverse mode for ~20 s at a time. (Prior reviewer
probe `qa/reviewers/fast-circuit/offline-ai.log` shows the same disease:
maxLat 53–66 m, ~23% off-track steps, 187 s Monza lap in the Abarth.)

## Bugs found and fixed in `src/race/ai.js` (claimed; no other src edits)

1. **Steering normalisation ignored the speed-sensitive lock.**
   AI computed `steer = angle/0.52*1.2`, but vehicle.js delivers
   `steer * lock/(1+(v/13)^1.35)` (GT3 lock 0.48 → 0.140 rad at 25 m/s).
   Net ~3× understeer in chicanes. Fix: per-class low-speed lock mirroring
   vehicle `CLASS_GEO`, `_steerForAngle(angle, v)` inverting the lock
   curve; steer cap raised to `clamp(30/(v+6), 0.45, 1)` so chicane demand
   (~0.85 at 25 m/s) is reachable.
2. **Reverse mode held the car still.** Once gear = −1 the AI asked for
   throttle, but the auto-gearbox swaps pedals in reverse (brake drives
   backwards, throttle brakes). Fix: hold brake in reverse; throttle only
   if `opts.autoGear === false`.
3. **Braking plan exceeded tyre decel.** `aPlan = 0.88*brakeFull` = 14.6
   m/s² for a GT3, but brakeFull is the pedal target before the tyre
   ellipse caps it (~grip·g ≈ 13.2 at low speed). Fix: cap plan by
   `grip*9.81*0.88`.
4. **Slow-corner line speeds are at/over the tyre limit.** track.js
   curvature blur underestimates peak |k| where curvature flips sign;
   line speed through Roggia is W-shaped (87→104→84→111 km/h) and R40 at
   line speed ≈ 1.29 g transient — spin. Measured cliff: Monza clean at
   0.85× line speed, excursions at 0.90×. Fix (in ai.js, track.js not
   touched): speed-dependent margin in `_targetSpeed`,
   `0.84 + 0.16*clamp((lineSpeed-18)/42, 0, 1)` — slow corners ~0.85×,
   fast corners full pace (downforce helps there).
5. **Chicane steering reversal too slow + throttle at full lock.**
   Output steer rate 3.57/s took 0.53 s for a +0.9→−0.9 reversal;
   raised to `(3.4+2.4*skill)/s`. Throttle now capped when
   |steer| > 0.55 below 38 m/s (was 0.74 throttle at full lock in
   Rettifilo). Lookahead shortened `clamp(4+v*0.34, 6, 30)`.
6. **Classic/drift pace trim.** Grip normalisation alone left the 312T
   spinning everywhere (off-track 31–57% on core tracks; clean at 0.8×)
   and the drift car riding kerbs (2.2% beyond-line at Monza).
   `CLASS_PACE = {classic: 0.8, drift: 0.94}` in speedScale.

## Caveats / not proven

- Single car, no traffic/overtaking, dry grip, no damage/fuel/tyre wear
  effects over a race distance; 2 laps per run. Pack behaviour needs a
  separate multi-car probe.
- Skill pace differentiation is weak: 0.88 is sometimes faster than 0.98
  (Monza/Silverstone/Imola by 0.1–0.5 s) because `skill^0.12` is only a
  1.3% speed difference and per-driver line offset/wander variance exceeds
  it. Not changed here (risk to the clean-lap margin); flag for a pace pass.
- Root cause of fix 4 lives in track.js racing-line generation (blurred
  curvature, W-shaped chicane speed profile, MU 1.3 vs ai.js header's
  claimed 1.4). The ai.js margin compensates; a line-generation fix could
  reclaim the slow-corner pace later, but was out of scope (ai.js only).
- Lap times are vs this geometry/line, not real-world benchmarks
  (e.g. GT3 Monza 2:01.6 here vs ~1:47 real) — completion/cleanliness is
  the proven claim, not pace realism.
