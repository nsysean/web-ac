# Round2 T5-A4 — PB trace / delta cycling / lap splash

Closes hud-timing REPORT remaining gap #4 ("No PB reference trace/cycling,
lap-end delta hold/splash … PB is time-only localStorage").

## Files touched
- `src/ui/deltaBar.js` — all features + pure exported helpers.
- `src/ui/hud.js` — **one-line wiring claimed**: `lap,` added to the existing
  `deltaBar.update(...)` opts (passes director `lapInfo` through; without it
  deltaBar behaves exactly as before, trace/splash inert).
- `tests/delta.test.js` — new, pure-helper tests only.
- This report. No git, no browser shot taken.

## What landed
1. **PB trace graph** — SVG mini-plot under the bar: x = lap distance
   (progress), y = delta vs reference (faster up, zero line centre,
   auto-scale ±0.5 s steps, caption shows scale). Current lap polyline
   coloured by cumulative sign, previous lap as faint ghost, white dot at
   current position, dashed sector-boundary ticks (sectorCount from
   lapInfo, quarters in practice). Samples recorded at 0.5%-of-lap steps,
   forward-only (wrong-way never scribbles backwards); reset at the line,
   old trace becomes the ghost.
2. **Cycling delta modes** — **T** cycles Best → Last → Session Best
   (Shift+T reverse; typing targets/modifiers/repeat ignored; listener
   removed on unmount; also `delta.cycleMode()` / `delta.mode`).
   Modes with no reference lap yet are skipped; label always names the
   mode + time (`Delta · Session Best 0:59.000`), caption row shows
   `Best · Last · Session Best — T cycles` with the active mode bold.
   Pressing T while the bar is hidden (lap 1) flashes a reference pill.
   Director delta is vs own best only, so Last/Session deltas are
   converted by proportional scaling of the best-lap trace
   (`convertDeltaMs`, exact at the line / when ref == best; trace
   re-plotted in the selected mode). T is free in-race (photo mode also
   uses T for its grid — both would fire if photo mode is open; known,
   unhandled).
3. **Lap-end splash** — on `completedLaps` increase: title
   (Personal Best green / Session Best purple / Lap N / Lap Invalid red),
   big lap time, delta vs the best *before* that lap (or "First timed
   lap"), sector chips S1..Sn with times coloured purple (session-fastest
   lap + sector PB) / green (sector PB or first recorded) / yellow
   (slower-or-equal vs own best sector at lap start) / red struck-through
   (invalid). Final sector derived from lap time minus known sectors
   (it completes after the last pre-crossing snapshot). Holds 3.5 s,
   fades 0.45 s (2.5 s hold under reduced-motion). Shows even when the
   bar is hidden (invalid first lap: bar parts hidden, splash only).
4. **Invalid lap indication** — red `✕ Invalid lap` pill in the bar head
   (replaces the label suffix), existing grey/hatched fill + greyed
   number kept, trace goes grey dashed, splash struck-through time +
   "Invalid — no credit" + note; an invalid lap can never splash as a
   best however fast.

## Pure helpers exported (node-tested)
`DELTA_MODES`, `DELTA_CYCLE_KEY`, `nextDeltaMode`, `effectiveDeltaMode`,
`referenceMsForMode`, `deltaModeLabel`, `convertDeltaMs`,
`appendTraceSample`, `traceScaleMs`, `tracePoints`, `pointsToPolyline`,
`completeSectors`, `classifySector`, `lapSplashModel`, `splashOpacity`
(+ existing `formatLapMs`/`formatDeltaMs`).

## Verification
- `node --test tests/delta.test.js` — **11/11 pass** (cycle order/skip,
  conversion identity + exact-at-line + halfway, trace step-gating,
  geometry/clamp/scale, final-sector fill, sector colours, splash
  PB/session/first/slower/invalid, fade timing). Only this test run.
- DOM factory exercised headlessly with a stub DOM (no browser):
  T cycles best→last→session→(shift)last; PB crossing splashes
  `Personal Best 0:59.500 -0.500s vs Best S1 14.800 … S4 14.800`;
  invalid first lap with null delta splashes `Lap Invalid … Invalid —
  no credit` with `is-splash-only`; unmount removes key listener.
- `node --check` clean on both edited source files.

## Caveats / not verified
- No screenshot: trace adds ~62 px under the delta slot and the splash
  hangs below it — overlap vs flag banner/centre view at 720p unproven.
- Last/Session delta + trace are proportional estimates, not recorded
  traces (director/timing only records the best lap); exact only at the
  line. Session sector-best purple is the existing `fastestLap`
  approximation (no session sector bests supplied).
- PB (localStorage, hud timing panel) is still time-only; trace reference
  is session own-best, not the stored PB — director supplies no PB trace.
