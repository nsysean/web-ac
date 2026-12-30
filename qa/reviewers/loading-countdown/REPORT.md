# Reviewer 6/15 — loading / countdown / start lights / grid

Reference: `recon/ui/loading-pause-results-deep.md` §1.1 (vanilla loading),
`recon/ui/audit-loading-pause-results.md` #1/#3, `recon/hud/minimap-flags-penalties-pit.md`
§6 + `recon/modes/race-weekend-rules.md` §3 (lights/false start),
`recon/FIDELITY.md` #16/#17. Drive script: `drive.mjs` (real clicks:
menu Quick Race → select Go! → hold W through lights → launch; CPU-throttled
loading capture). `__webac` used only to *observe* state, never to navigate.

## Baseline mismatches (code-verified; iter1 browser queue starved 25+ min —
## first two attempts timed out/killed in flock queue, fixes landed while
## re-queued, so iter1 screenshots are post-fix verification)

1. **Loading was a centred dashboard card** (560px panel, mode kicker,
   track-first 30px/700, stats row, indeterminate sliding bar,
   "LOADING SESSION") — vanilla is sparse corner text on a darkened
   backdrop: car name large/light top-left, spec line, track name + white
   outline/red start dot, bottom-left `Car (car #n/total)`, hairline
   progress on the very bottom, `LOADING COMPLETE`, no panel/tips/cancel.
2. **Three desynced light systems, none AC:** director had 5 reds + hold
   carved into a 3 s countdown (reds every ~0.36 s) and nothing displayed
   it; HUD derived lamps from integer countdown → jumped straight to
   3 reds, then 4, 5, then **all green + GO! splash**; track gantry got
   `ceil(3.2−T)` → max **3 reds**, then all-green. AC: dark housing,
   5 reds at 1.0 s intervals, random hold, **all out together = GO**
   (no green in vanilla), housing hides ~1 s after.
3. **Countdown total 3.2 s** (game) vs director 3.0 s — race started on
   whichever fired; quali also showed start lights (AC quali = pit box,
   no lights).
4. False start: car held on brakes, throttle free to rev — matches AC
   single-player (`START_RULE 0` locked, false start impossible).
   Director jump-start penalty exists for unlocked configs but is
   unreachable in SP, correctly. Verified by holding W pre-GO in drive.
5. Grid: staggered pairs (8 m rows, 4 m stagger, pole left, player last
   by default) — AC-like. AI launch delay 0.1–0.4 s exists, timer starts
   at lights-out. No formation lap / pit-menu Drive gate (FIDELITY #16,
   audit #3) — out of scope here, still open.

## Fixes

- `src/race/director.js` — default race countdown is now the AC sequence:
  1.2 s dark housing, reds at 1.0 s intervals, random hold 0.2–1.5 s,
  lights out. Explicit `countdownSec` keeps old exact-total contract
  (tests). Node-verified: lit 0@0.05 → 1@1.25 → 2@2.25 → 3@3.25 →
  4@4.25 → 5/hold@5.25 → out@5.45–6.75 (seed-dependent hold);
  `tests/timing.test.js` 14/14.
- `src/core/game.js` — countdown mirrors director (single source of
  truth); gantry lamps = director lit count, all-off at GO (no green),
  no GO! toast, beep per red; non-race modes 0.6 s hold, no lights;
  HUD data carries `startLights`. Loading rebuilt vanilla-style
  (corner text, spec line from car data, outline SVG from shipped
  control points + red start dot, `(car #1/N)` status, bottom hairline,
  `LOADING COMPLETE` + 100% held 350 ms before cut to grid).
- `src/ui/hud.js` — housing renders `director.startLights` verbatim
  (0–5 reds, never green, no GO! splash), lingers 1 s dark after
  lights-out; centre stack moved 21% → 11% from top (recon y≈10–16%).

## Iterations

### Iter1 (pre-pin, HEAD before a132745) — shots iter1-{loading,grid,lights,go,launch}.png, log iter1.log
- Loading: vanilla corner layout present (car/spec top-left, track+outline,
  LOADING COMPLETE + 100%, bottom hairline). Mismatch: duplicated giant faint
  outline right side dominates; small outline floats far from track name.
- Grid/lights: 12 cars staggered, player P12, HUD+gantry reds in sync
  (1 red grid shot, 4 reds lights shot), no green, no GO splash. Housing large.
- BUG: holding W pre-GO crept to 2 km/h (rpm 3900), tripped
  "Jump start — slow down" penalty at GO — false start must be impossible
  in locked SP. Launch still forward (25→70 km/h), errors: none.
- Fix landed by parent/coordinator in a132745: grid hold = handbrake not
  brake (brake engaged auto-reverse) + vehicle.pinTo() locks pose/velocity
  during countdown. Iter2 verifies: signed speed ~0 pre-GO, no jump flag,
  forward launch at GO.

## Known remaining gaps

- No pit-menu Drive gate / formation lap (audit #3, FIDELITY #16).
- Loading status does not cycle per opponent car (build is one sync
  chunk; status shows car #1/N then LOADING COMPLETE — chunking
  `_buildRace` is the follow-up).
- Loading backdrop is procedural gradient + faint outline, not a
  blurred photo (original-assets rule).

### Iter2 (R3, post-pin + fix pass) — log iter2.log (+iter2-timeout.log queue kill)
- Fix pass before iter2: loading giant duplicate outline removed, outline
  resized to clamp(76px,9vw,150px) adjacent to track name (recon §1.1 ~8%x10%),
  track row margin 30->18px; random hold max 1.5->3.0s (recon hud §6:
  0.2-3.0s); HUD housing lamps 46->38px, gap/padding trimmed.
- Probe evidence (screenshots timed out 60s x2 under swarm contention, no
  iter2 PNGs): dark housing lit=0 housingShown, hold=2.46s, thr=1 hb=true
  brk=0, signedKmh=0, rpm 3494->3899, jump=false, AI signed [0,0,0];
  1 red: HUD [red,off,off,off,off] = gantry ff2213 + 4x000000 (sync).
  Session ended detached-frame after loop deadline; errors: none.
  => pin/handbrake hold verified: revving pre-GO, zero creep, no jump flag.

### Iter3 (R3, 800x450) — shots iter3-{loading,grid,lights,go,launch}.png, log iter3.log
- Capture lag mislabels shots (captureScreenshot queues ~60-120s wall while
  game runs): iter3-loading.png actually 2-reds grid, iter3-grid.png launch
  22km/h, iter3-lights.png race 52km/h, iter3-launch.png off-track warning.
  Loading-after-fix therefore NOT visually verified; change is CSS-only.
- Probes: 4 reds HUD=gantry sync, hold=2.09s, signedKmh=0 pre-GO,
  maxPreGoSpeed=0 minSignedPreGo=0 jump=false; GO: state race, lit=0/out,
  housing hidden, no green/GO splash, signedKmh=+68.7 FORWARD (disp 73.5m),
  AI +71..87; final +68.5, errors: none. Launch forwards at GO confirmed
  (no auto-reverse). Note W did not register pre-GO this run (rpm 900,
  thr=0 in countdown probes; thr=1 after GO) — rev-hold evidence is iter2.
- Remaining visual mismatches (other areas): GAP +1.048 shown pre-GO
  (hud-timing), player car model reads Ferrari-like vs Abarth loading name
  (car-select/chase-car), gear stays 1 at 67km/h/6263rpm (physics/auto-gear),
  track-limits penalty while straight-line launch drifts off (AI/physics).

## Status R3 DONE — 3 iterations, timing tests 14/14, console errors none in iter1/2/3.
