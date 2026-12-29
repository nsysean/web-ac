# WEB-AC — QA plan & checklist

Integration/QA for the v1 definition of done in `BRIEF.md`. Automated checks live in
`scripts/qa.mjs` (zero dependencies, never installs anything); everything a script
cannot judge — feel, visuals, audio, AI behaviour — is the manual checklist below.

## How the coordinator runs it

Resource rule (BRIEF.md): **one heavy process at a time** across the swarm. The QA
script's browser/screenshot phase counts as heavy; the static phase is light.

```sh
free -h                                   # if available < 600 MiB, wait / do light work
node scripts/qa.mjs --no-screenshots      # light: static checks + server self-test only
node scripts/qa.mjs                       # full: + screenshots if a driver is available
node scripts/qa.mjs 8124                  # alternate port (default 8123, or $PORT)
node scripts/qa.mjs --require-screenshots # fail instead of skip when no driver exists
node scripts/qa.mjs --serve-only          # serve repo root for manual QA, Ctrl-C to stop
node --test tests/                        # physics/timing/smoke suites (separate step)
```

Exit codes: `0` pass (warnings allowed) · `1` a check failed · `2` usage/server error
(e.g. port busy — pass another port). Screenshots are **skipped with a warning**, not
failed, when neither `playwright`, `puppeteer`, nor `puppeteer-core` can be imported
and launched; the script never runs `npm install` or downloads a browser. If
`puppeteer-core`/playwright need a system browser, point `CHROME_PATH` (or
`CHROMIUM_PATH`) at it; a short list of usual `/usr/bin` locations is also probed.

What the script checks, in order:

1. `index.html` exists, has an importmap, `"three"` maps to an existing vendored file,
   and `src/main.js` is loaded as a module.
2. Every file in the CONTRACT.md manifest (B1–B10) exists — missing files are listed.
3. Pure modules (`src/physics/`, `src/data/`, `src/race/timing.js`) do not import
   `three`, so they stay node-testable.
4. Every relative import in `src/`/`tests/` resolves to a real file.
5. `TODO`/`FIXME`/`XXX`/`HACK`/`stub`/`not implemented`/`placeholder` markers are
   reported with `file:line` (warning only — a marker is a smell, not a break).
6. The built-in static server (repo root, `127.0.0.1` only, `no-store`) serves `/`,
   `/src/main.js`, and `/vendor/three.module.js` with correct MIME types
   (`text/javascript` for `.js`/`.mjs` — ES modules refuse anything else).
7. If a browser driver is available: loads the game at 1280×720, waits for
   `window.__webac`, screenshots the menu, starts a race (UI click-through, falling
   back to `__webac.startRace(...)`), drives with the keyboard (throttle + steering),
   screenshots gameplay, and fails on any console/page error. Output: `qa/01-menu.png`,
   `qa/02-gameplay.png`. Inspect both by eye — a black canvas with no console error
   still fails QA, the script just can't tell.

## Manual checklist — mapped to BRIEF.md definition of done

Tick each against a fresh load from `node scripts/qa.mjs --serve-only` (or any static
server). Note browser + quality setting with any failure; file the exact repro.

### 1. Loads, no build step, no console errors
- [ ] `node scripts/qa.mjs` exits 0; DevTools console is empty on load and after 60 s idle in menu.
- [ ] Hard-refresh (cache disabled) still boots; no 404s in the network tab.
- [ ] Works from a plain static host path (no server rewrites assumed).

### 2. Menu flow
- [ ] Main menu → car select → track select → race setup (mode, opponents, laps, weather/time), and back out of each step without dead ends.
- [ ] Every car (≥6) and track (≥3) is selectable; selections shown in setup match what loads.
- [ ] Invalid/edge setup (0 opponents, 1 lap, max grid) starts or is clamped sensibly.

### 3. Driving inputs
- [ ] Keyboard: throttle/brake/steer progressive, gears up/down, handbrake, look-back (per README bindings).
- [ ] Gamepad: axes + triggers analogue, deadzone sane, disconnect mid-race doesn't crash or stick inputs.
- [ ] Touch: buttons visible on touch devices only, multi-touch throttle+steer works, no page scroll/zoom while driving.
- [ ] Assists toggle live: ABS, TC, auto/manual gears; clutch-less shifting never stalls the car.

### 4. Physics
- [ ] Bicycle model feel: turn-in, understeer on power (FWD), oversteer on lift/throttle (RWD), counter-steer recovers.
- [ ] Weight transfer visible in braking/acceleration; aero drag caps top speed near each car's spec, downforce cars corner faster at speed.
- [ ] Surfaces: kerb unsettles, grass/gravel grip drops hard and slows the car, pit surface behaves; rejoining asphalt restores grip.
- [ ] Barrier and car-car collisions: bounce/scrub speed, no tunnelling at top speed, no getting stuck inside geometry.
- [ ] `node --test tests/physics.test.js` passes.

### 5. Cars
- [ ] ≥6 cars across classes (road/GT3/formula/classic/drift), each with distinct pace and handling, not just paint.
- [ ] Procedural models: wheels steer/spin, brake lights, headlights; no z-fighting or missing faces at chase distance.
- [ ] Cockpit view per car: wheel turns with steering, dash readable, mirrors/visibility acceptable.

### 6. Circuits
- [ ] ≥3 circuits, each a closed drivable loop: no gaps, flips, or self-intersections; kerbs, barriers, grandstands, trees, start lights, pit-lane visual present.
- [ ] Grid slots place a full field without overlap; start pose faces the right way.
- [ ] Off-track areas are bounded — you cannot drive to infinity or fall through the world.

### 7. AI & race direction
- [ ] Full grid (~12) launches on lights, no first-corner pile-up every race; AI pace spread by skill, overtakes/defends plausibly, recovers from spins.
- [ ] Countdown, lap counting, checkpoints (no shortcut lap credit), timing/delta, live standings.
- [ ] Cutting penalty (basic) triggers on a deliberate cut, not on a kerb ride.
- [ ] Finish → results screen with correct order/times; `node --test tests/timing.test.js` passes.

### 8. HUD
- [ ] Speedometer/gear/RPM agree with the car (redline, limiter, reverse/neutral shown).
- [ ] Lap times (current/last/best), delta bar sign correct (green = faster), position/gap updates.
- [ ] Minimap tracks the car and opponents; tyre/damage app reflects wear/damage state.
- [ ] HUD readable at 1280×720 and on a phone-sized viewport; nothing clipped off-screen.

### 9. Cameras, replay, photo mode
- [ ] Chase, chase-far, cockpit, hood, bumper, TV/trackside all reachable and stable (no clipping through barriers at speed).
- [ ] Replay records a race and plays back smoothly; scrub/pause if provided; exiting returns to a sane state.
- [ ] Photo mode (basic): pause, move camera, hide UI, capture — no crash on resume.

### 10. Audio (all synthesized, no samples)
- [ ] Engine pitch/load follows RPM and throttle per car class; limiter audible; no clipping or DC thump on start/stop.
- [ ] Tyre scrub → skid, kerb rumble, wind with speed, UI clicks; volume/mute honoured.
- [ ] Audio starts only after a user gesture (autoplay policy) and never blocks boot if denied.

### 11. Environment
- [ ] Time-of-day presets change sun/shadows; headlights work at night and light the road.
- [ ] Clear/overcast/rain/fog each render correctly; rain/fog reduce visibility *and* grip.
- [ ] Shadows follow the action without acne/peter-panning; skidmarks persist a lap; tyre smoke on burnout/lock-up, then clears.

### 12. Settings persistence
- [ ] Assists, camera, FOV, volume, quality, key bindings survive reload (localStorage); corrupt/absent storage falls back to defaults.
- [ ] Quality change actually changes cost (resolution/shadows) and applies without a broken canvas.

### 13. Modes
- [ ] Practice (free roam, reset to track), time trial/hotlap with ghost recording + playback, quick race end-to-end.
- [ ] Race weekend (quali + race) if shipped: grid carries over from quali result.
- [ ] Pause/resume/restart/quit-to-menu from every mode; no leaked state into the next session (times, damage, weather).

### 14. README, tests, screenshots
- [ ] README run instructions work verbatim from a clean checkout; controls list matches the game.
- [ ] `node --test tests/` green (physics, timing, smoke).
- [ ] QA screenshots taken per the plan below and eyeballed; `qa/` contains the final set.

## Screenshot plan

Automated (script, when a driver exists): `qa/01-menu.png`, `qa/02-gameplay.png`
(1280×720, chase view after keyboard drive). The rest are manual captures
(photo mode or OS screenshot, same 1280×720 framing) because reaching them needs
real navigation the script shouldn't fake:

| File | Shot | Must show |
|---|---|---|
| `qa/01-menu.png` | Main menu (automated) | Branding, menu entries, no boot overlay, no console errors |
| `qa/02-gameplay.png` | Gameplay chase (automated) | Car on track, HUD live, speed > 0 after drive input |
| `qa/03-select.png` | Car + track select | Roster/grid, specs, chosen car/track highlighted |
| `qa/04-chase.png` | Chase camera, mid-corner, full grid | AI field, kerbs/barriers/scenery, standings + minimap |
| `qa/05-cockpit.png` | Cockpit view at speed | Wheel/dash, RPM/speed HUD, track visibility |
| `qa/06-night-rain.png` | Night + rain, headlights on | Wet look, headlight beam, spray/smoke if present, HUD readable |
| `qa/07-results.png` | Results screen | Final order, lap/best times, back-to-menu path |

Rules: original/procedural content only (no ripped assets — BRIEF.md IP rules);
retake any shot after a visual change rather than letting `qa/` go stale; a shot
that shows a bug is evidence, keep it and file the bug instead of retaking around it.

## Performance notes

- Budget: 60 fps at 1280×720 on integrated graphics at medium quality; measure with
  the browser FPS meter / `performance.now()` frame times over a full lap with a full
  grid, not in an empty menu. Record median + 1% low, quality setting, and machine.
- Watch: shadow-map size and draw calls (scenery instancing), per-frame allocations
  in physics/HUD (GC hitches), skidmark/smoke particle caps, minimap redraw cost.
- Physics step must be fixed-timestep and frame-rate independent: same lap inputs at
  30 Hz and 144 Hz displays produce the same car behaviour.
- Memory: this VM is shared and often < 1 GiB free — run the browser phase alone,
  close it after (the script does), and never parallelise screenshot runs.
- If fps misses budget, drop quality defaults (pixel ratio cap, shadow size) before
  cutting features; note the change in the integration log.

## Reporting

Record per run: date, commit/state of tree, `qa.mjs` exit code + summary line,
screenshot verdicts, checklist failures with repro steps, and perf numbers. A green
script with an uneyeballed screenshot is **not** a QA pass.
