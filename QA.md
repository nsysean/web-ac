# WEB-AC — QA checklist (manual + automated)

Gate for the definition of done in `BRIEF.md` (items 1–14) **plus** the three
overrides: exact-clone fidelity vs `recon/` (02:10), playable + looks-like-AC
with GitHub Pages live (02:15), and the 15 Playwright reviewers' recursive
screenshot→fix→re-screenshot loop (02:17). A green script with uneyeballed
screenshots is **not** a pass. Neither is a pretty menu over an undrivable car.

## 0. Rules of the run

- [ ] One heavy process at a time across the swarm (browser, screenshots).
      Reviewers serialize browser launches with `flock`; while queued, do
      code/recon comparison. Check `free -h` first; if available < 600 MiB,
      do light work and retry later.
- [ ] Record for every run: date/time (HKT), tree state / commit if known,
      URL tested (local vs Pages), viewport, quality setting, machine,
      command + exit code, screenshot paths, failures with repro steps.
- [ ] Severity: **P0** = won't load / can't drive / crash / console error /
      wrong screen flow; **P1** = DoD item broken or fidelity mismatch obvious
      side-by-side with recon; **P2** = polish. Ship gate: 0×P0, 0×P1 open
      without a written waiver in the run report.
- [ ] Evidence over assertion: every tick cites a command output, a
      screenshot path, or a named manual observation. "Looks fine" is not
      evidence; `qa/reviewers/<area>/iter<N>.png` next to the recon reference
      it was compared against is.
- [ ] A screenshot that shows a bug is evidence — keep it, file the bug,
      retake after the fix as the next `iter<N+1>`. Never retake around a bug
      or delete a failing iteration.
- [ ] Assets stay original/procedural (BRIEF IP rules) even under exact-clone:
      match layout, positions, data, numbers — do not ship ripped models,
      textures, logos, fonts, music, or verbatim UI art.

## 1. Automated gate (run in this order)

```sh
free -h                                    # <600 MiB available → wait
node --test tests/                         # physics + timing + smoke (light)
node scripts/qa.mjs --no-screenshots       # static checks + server self-test (light)
node scripts/qa.mjs --require-screenshots  # full; browser phase = heavy, flock it
node scripts/qa.mjs --serve-only           # manual QA server, Ctrl-C to stop
```

Exit codes (`scripts/qa.mjs`): `0` pass (warnings allowed) · `1` a check
failed · `2` usage/server error (e.g. port busy — pass another port:
`node scripts/qa.mjs 8124`). The script never installs anything or downloads
a browser; point `CHROME_PATH`/`CHROMIUM_PATH` at a system Chromium if the
driver needs one. Without `--require-screenshots`, missing driver = warning
skip — that is acceptable for a light run, **never** for a ship gate.

What `scripts/qa.mjs` already checks (verify, don't re-implement):

1. `index.html` exists, importmap present, `"three"` → existing vendored
   file, `src/main.js` loaded as a module.
2. Every file in the `CONTRACT.md` manifest (B1–B10) exists.
3. Pure modules (`src/physics/`, `src/data/`, `src/race/timing.js`) do not
   import `three` (node-testable).
4. Every relative import in `src/`/`tests/` resolves.
5. `TODO`/`FIXME`/`XXX`/`HACK`/`stub`/`not implemented`/`placeholder`
   markers reported `file:line` (warning — triage each: real stub = P1).
6. Built-in static server (repo root, `127.0.0.1`, `no-store`) serves `/`,
   `/src/main.js`, `/vendor/three.module.js` with correct MIME
   (`text/javascript` for `.js`/`.mjs`).
7. Browser phase: 1280×720, waits for `window.__webac`, screenshots menu
   (`qa/01-menu.png`), starts a race (UI click-through, fallback
   `__webac.startRace(...)`), drives by keyboard, screenshots gameplay
   (`qa/02-gameplay.png`), fails on any console/page error.

Automated checklist:

- [ ] `node --test tests/` fully green — count recorded (e.g. `38/38`), not
      just "passed". Any red = P0 until fixed in code **or** test, with the
      evidence for which was wrong written in the run report.
- [ ] Regression watch — the 8 failures known at 02:15 (30/38) stay fixed:
      ABS stability, barrier collision, car roster specs, `formatTime`,
      `formatDelta`, LapTimer best/delta, AI racing-line steer ×2.
- [ ] `node scripts/qa.mjs --no-screenshots` exits 0; every warning triaged.
- [ ] `node scripts/qa.mjs --require-screenshots` exits 0 under `flock`;
      `qa/01-menu.png` + `qa/02-gameplay.png` eyeballed (black canvas with a
      clean console still fails).
- [ ] No console errors/warnings-that-matter on load, menu idle 60 s, race
      start, pause/resume, finish, quit-to-menu. Zero 404s in network tab.
- [ ] Hard-refresh with cache disabled still boots; second load (warm cache)
      also boots — no stale-module mismatch.

## 2. GitHub Pages check (every push to `main` redeploys)

Site: <https://ensy.zip/web-ac/> — Pages source `main` `/`, subpath
`/web-ac/`, `.nojekyll` present. **All asset paths must stay relative**;
an absolute `/src/...` works locally and 404s on Pages.

- [ ] `.nojekyll` exists at repo root; no `node_modules/`, no build output
      required by `index.html`.
- [ ] Grep shipped HTML/JS/CSS for root-absolute asset refs (`"/src`,
      `'/vendor`, `url(/`) — must be none. Importmap, `<link>`, `<script>`,
      dynamic `import()`, worker/audio/image URLs all relative (`./`, `src/`).
- [ ] After a push, wait for the Pages deploy, then load
      `https://ensy.zip/web-ac/` fresh (cache-busting query or hard refresh):
      menu renders, console clean, network tab shows every module 200 with
      JS MIME, no request escaping to `ensy.zip/src/...`.
- [ ] Deep behaviour on Pages, not just boot: start a race, drive 30 s,
      pause, quit to menu — same as local. (Catches subpath-only breaks in
      lazily-loaded modules.)
- [ ] Trailing-slash and no-slash (`/web-ac` → redirect) both land on a
      working page; a bogus subpath 404s without breaking the real one.
- [ ] Pages build matches the pushed tree: spot-check one just-changed
      string/behaviour is live before declaring the snapshot deployed.
      If stale, say "deploy pending", don't claim the fix is live.
- [ ] `file://` is **not** a supported route (ES modules + importmap);
      README must keep saying so — don't file it as a bug.

## 3. Definition-of-done checklist (BRIEF 1–14)

Manual unless marked auto. Note browser + quality with any failure.

### 1. Loads static, no build, no console errors
- [ ] Auto gate §1 green locally **and** Pages check §2 green.
- [ ] Boots from a plain static host with no rewrites.

### 2. Menu flow
- [ ] Main menu → car select → track select → race setup (mode, opponents,
      laps, weather/time) → race; back out of every step, no dead ends,
      no state loss (chosen car/track survive going back one step).
- [ ] Every car (≥6) and track (≥3) selectable; setup summary matches what
      actually loads (car, track, grid size, laps, weather, time).
- [ ] Edge setup: 0 opponents, 1 lap, max grid, each weather/time — starts
      or clamps sensibly, never crashes or soft-locks.

### 3. Driving inputs
- [ ] Keyboard: progressive throttle/brake/steer, gear up/down, handbrake,
      look-back, camera, reset, pause — bindings match README exactly.
- [ ] Gamepad: analogue axes/triggers, sane deadzone, shift/handbrake/
      camera/reset/pause buttons; disconnect mid-race: no crash, no stuck
      input; reconnect resumes.
- [ ] Touch: controls only on touch devices, multi-touch throttle+steer,
      no page scroll/zoom/pull-to-refresh while driving.
- [ ] Assists toggle live (ABS, TC, stability, auto/manual); clutch-less
      shifting never stalls; manual held shift = one shift (edge-triggered).

### 4. Physics
- [ ] Feel: turn-in, FWD understeer on power, RWD oversteer on lift/throttle,
      counter-steer recovers a slide; car is catchable, not on rails, not ice.
- [ ] Weight transfer under braking/acceleration; aero drag caps top speed
      near spec; downforce cars genuinely corner faster at speed.
- [ ] Surfaces: kerb unsettles, grass/gravel grip drops hard + slows, pit
      surface sane, asphalt restores grip on rejoin.
- [ ] Collisions: barrier + car-car bounce/scrub speed, no tunnelling at
      top speed, never stuck inside geometry, reset-to-track always recovers.
- [ ] Auto: `tests/physics.test.js` green (accel/top-speed/braking bands,
      no-NaN 60 s mixed input, surface-grip ordering, ABS/TC, gearbox,
      tyre saturation, barrier + car-car separation).

### 5. Cars
- [ ] ≥6 cars across classes (road/GT3/formula/classic/drift), distinct
      pace + handling, not just paint; specs shown = specs simulated.
- [ ] Procedural models: wheels steer/spin, brake lights, headlights;
      no z-fighting/missing faces/inverted normals at chase distance.
- [ ] Cockpit per car: wheel turns with steering, dash readable, mirrors/
      visibility acceptable (see fidelity §4).

### 6. Circuits
- [ ] ≥3 circuits, closed drivable loops: no gaps/flips/self-intersection;
      kerbs, barriers, grandstands, trees, start lights, pit-lane visual.
- [ ] Grid slots fit a full field without overlap; start pose faces forward;
      pit box/start pose sane.
- [ ] Bounded world: cannot drive to infinity or fall through; reset works
      from every off-track spot tested.

### 7. AI + race direction
- [ ] Full grid (~12) launches on lights; no every-race first-corner
      pile-up; pace spread by skill; overtakes/defends plausibly; recovers
      from spins/off-track; doesn't ram the player as a strategy.
- [ ] Countdown, lap counting, checkpoints (no shortcut lap credit),
      timing/delta, live standings order = race order.
- [ ] Cutting penalty triggers on a deliberate cut, not on a kerb ride;
      wrong-way/teleport invalidates the lap.
- [ ] Finish → results with correct order/times/gaps; auto:
      `tests/timing.test.js` + director/AI tests green.

### 8. HUD
- [ ] Speed/gear/RPM agree with the car (redline, limiter, N/R shown);
      lap current/last/best, delta sign (green = faster), position/gaps.
- [ ] Minimap tracks player + opponents; tyre/damage app reflects state.
- [ ] Readable at 1280×720 and phone viewport; nothing clipped off-screen.

### 9. Cameras / replay / photo
- [ ] Chase, chase-far, cockpit, hood, bumper, TV/trackside all reachable,
      stable, no barrier clipping at speed; camera choice persists.
- [ ] Replay records + plays back smoothly (scrub/pause if provided);
      exit returns to a sane state; replay of a full race doesn't OOM.
- [ ] Photo mode: pause, move camera, hide UI, capture, resume — no crash,
      race state unchanged after exit.

### 10. Audio (synthesized, no samples)
- [ ] Engine pitch/load follows RPM + throttle per class; limiter audible;
      no clipping/DC thump on start/stop; shift/kerb/skid/wind/UI cues fire.
- [ ] Volume/mute honoured everywhere; audio starts only after a user
      gesture and never blocks boot if denied/suspended.

### 11. Environment
- [ ] Time-of-day changes sun/shadows; headlights light the road at night.
- [ ] Clear/overcast/rain/fog render correctly; rain/fog cut visibility
      **and** grip; wet look ≠ just darker.
- [ ] Shadows without acne/peter-panning; skidmarks persist ≥1 lap;
      tyre smoke on burnout/lock-up, then clears (particle caps hold).

### 12. Settings persistence
- [ ] Assists, camera, FOV, volume, quality, key bindings survive reload
      (`localStorage`); corrupt/absent storage → defaults, no crash.
- [ ] Quality change measurably changes cost (pixel ratio/shadows) and
      applies without a broken canvas or reload-only surprise.

### 13. Modes
- [ ] Practice (free roam + reset), time trial/hotlap with ghost record +
      playback, quick race end-to-end; race weekend quali→race grid
      carry-over if shipped.
- [ ] Pause/resume/restart/quit-to-menu from every mode; no leaked state
      (times, damage, weather, ghost) into the next session.

### 14. README / tests / screenshots
- [ ] README run instructions work verbatim from a clean checkout; controls
      list = in-game bindings; Pages URL present and correct.
- [ ] Auto gate green; screenshot set §5 complete and eyeballed.

## 4. Fidelity checklist — exact clone vs recon (per screen)

Method per screen: open the recon reference(s), screenshot ours at the same
1280×720 framing (`qa/reviewers/<area>/iter<N>.png`), diff side-by-side on
**layout grid, element positions/sizes, colour palette, typography feel
(description-matched, not ripped fonts), iconography, data/numbers, flow**.
Fix, re-screenshot as `iter<N+1>`, loop until the remaining diffs are listed
explicitly as accepted. Reviewers play with automated keyboard input — a
screen that only matches while static still fails if driving breaks it.

### Menu (`recon/ui/main-menu*.md`)
- [ ] Same entry set + order + flow as recon (drive/career/special
      events/settings/etc. as documented); nothing invented, nothing missing
      without a listed waiver.
- [ ] Layout: title/branding block, menu column position, background
      treatment, highlight/hover/selected states, footer hints — measured
      positions match recon notes, not eyeballed vibes.
- [ ] Keyboard + mouse + gamepad navigation; focus always visible; Esc/back
      behaves as recon describes.

### Car select / showroom (`recon/ui/car-select-showroom*.md`, `recon/cars/`)
- [ ] Roster names/classes/specs/layouts = recon factual data; spec figures
      (power, torque, mass, top speed, accel) match sources, units included.
- [ ] Grid/list layout, car preview angle/framing, colour/livery picker,
      spec panel position + fields, class filter behaviour match recon.
- [ ] Selected state unmistakable; changing car updates preview + specs
      instantly; back preserves selection.

### Track select (`recon/ui/track-select*.md`, `recon/tracks/`)
- [ ] Circuit names, countries, lengths, layouts match recon data; layout
      map/preview, info panel fields + positions match recon.
- [ ] Configuration variants (if recon lists them) present or waived;
      selected track = track that loads.

### Race setup (`recon/ui/race-setup-session.md`, `recon/modes/`)
- [ ] Session options + defaults + ranges match recon (mode, opponents,
      laps/time, weather, time of day, assists, starting position, etc.);
      every control actually affects the session it claims to.
- [ ] Panel layout/order/labels match recon; invalid combos clamped with
      visible feedback, not silent changes.

### HUD (`recon/hud/default-hud-layout-deep.md` + apps files)
- [ ] Default apps in recon positions: speedo/gear/RPM, lap timing,
      delta bar, standings/gaps, minimap, tyres/damage/fuel — same corners,
      same relative sizes, same show/hide behaviour.
- [ ] Numbers behave as recon: delta sign/colour, sector colours, flag/
      penalty indicators, pit/ERS-style apps where applicable or waived.
- [ ] HUD scales without overlap at 1280×720, 1920×1080, phone viewport;
      apps don't cover the racing line/apex view in cockpit.

### Cockpit (`recon/cars/` interiors, `recon/hud/speedometer-gear-rpm.md`)
- [ ] Dash/wheel/mirror layout per class matches recon reference framing;
      wheel rotation range + dash readouts (gear, RPM, speed) agree with HUD.
- [ ] FOV/seat position feels like recon screenshots; no clipping through
      wheel/dash at full lock; visibility over the nose is drivable.

### Results / loading / pause (`recon/ui/loading-pause-results-deep.md`)
- [ ] Loading screen composition + progress behaviour match recon; no
      frozen-frame fake progress.
- [ ] Pause menu entries/order + resume/restart/quit behaviour match recon.
- [ ] Results table columns/order (pos, driver, best, total/gap), podium/
      highlight treatment, and exit paths match recon; numbers = race truth.

### Settings (`recon/ui/settings*.md`, `recon/physics/` assists/setup)
- [ ] Sections + options + ranges/defaults match recon (graphics, audio,
      controls, assists, gameplay); assists numbers (ABS/TC/stability
      levels) match recon values, not invented ones.
- [ ] Every setting applies + persists (§3.12); rebinding captures keys
      without triggering the action; reset-to-defaults works per section.

### Photo mode (`recon/modes/replay-photo-dlc.md`)
- [ ] Controls + UI layout match recon (camera move, FOV, hide UI, capture);
      captured image = what's on screen, UI hidden means hidden.

### Replay (`recon/modes/replay-photo-dlc.md`, `recon/ui/loading-pause-results-deep.md`)
- [ ] Replay UI (timeline, play/pause, speed, camera select) matches recon
      layout/behaviour; playback shows the race that actually happened
      (positions, incidents), not a re-simulation that diverges.

### Modes surface (`recon/modes/*`)
- [ ] Career / special events / time attack / drift / drag / race weekend
      entries that recon documents are present and playable, or each absence
      is an explicit waiver — no dead menu entries that do nothing.

## 5. Screenshot list (canonical set + reviewer iterations)

Canonical set at 1280×720, retaken after any visual change; reviewer loop
shots live in `qa/reviewers/<area>/iter<N>.png` and are committed as the
iteration record. Compare each against its recon reference before ticking.

| File | Shot | Must show |
|---|---|---|
| `qa/01-menu.png` | Main menu (auto) | Branding, entries, no boot overlay, clean console |
| `qa/02-gameplay.png` | Gameplay chase (auto) | Car on track, HUD live, speed > 0 after input |
| `qa/03-car-select.png` | Car select/showroom | Roster, preview, specs, selection highlighted |
| `qa/04-track-select.png` | Track select | Circuit list/map, length/info, selection |
| `qa/05-setup.png` | Race setup | Mode/opponents/laps/weather/time, summary |
| `qa/06-hud-grid.png` | Chase, full grid mid-corner | AI field, kerbs/barriers/scenery, standings + minimap + delta |
| `qa/07-cockpit.png` | Cockpit at speed | Wheel/dash, gear/RPM/speed, track visibility |
| `qa/08-settings.png` | Settings (each tab if tabs) | Options/ranges/defaults legible |
| `qa/09-results.png` | Results | Final order, best/total times, exit path |
| `qa/10-photo.png` | Photo mode (UI hidden + UI shown) | Free camera framing, capture works |
| `qa/11-replay.png` | Replay playback | Timeline/controls, correct race state |
| `qa/12-night-rain.png` | Night + rain, headlights | Wet look, beam, spray/smoke, HUD readable |
| `qa/13-pause.png` | Pause menu in-race | Entries, frozen race behind, resume path |
| `qa/14-pages-menu.png` | Pages URL menu (post-deploy) | Live site = local build, subpath assets loaded |

- [ ] Every canonical shot eyeballed against recon this run; stale shots
      (pre-visual-change) retaken, not inherited.
- [ ] Reviewer areas each have ≥1 iteration pair (before/after) or a
      written "matches recon, no fix needed" with the compared reference.

## 6. Performance budget

Measure over a full lap, full grid (~12), rain off then on — never in an
empty menu. Record median + 1% low fps, quality, viewport, machine.

| Budget | Target | Fail action |
|---|---|---|
| Frame rate, 1280×720 medium, integrated GPU | 60 fps median, ≥45 fps 1% low | Lower pixel-ratio cap / shadow size defaults before cutting features; log it |
| Frame time spikes | No recurring >50 ms hitch in steady driving | Hunt per-frame allocations (physics/HUD), GC, minimap redraw |
| Boot to interactive menu (local, warm) | ≤3 s; Pages ≤5 s on broadband | Defer non-menu work; check vendored three.js parse cost |
| Race load (setup → countdown) | ≤5 s, progress shown | Stream/defer scenery; no silent freeze |
| Physics step | Fixed timestep, frame-rate independent: same inputs at 30 Hz vs 144 Hz = same behaviour | Decouple sim from render; cap accumulator spiral |
| Memory in-race | No growth over 10 min / repeated restarts (replay buffers capped) | Cap skidmark/smoke/replay storage; dispose geometries on quit |
| Draw calls / shadows | Scenery instanced; one shadow-casting light; shadow map sized to quality tier | Instance trees/barriers; shrink shadow camera to action |
| Input latency feel | Steering/throttle response same-frame; no smoothing lag beyond assists | Poll input per physics step, not per render |

- [ ] Perf numbers recorded in the run report with the table above filled
      in (actual vs target), including the worst case tried (full grid,
      rain, night, TV camera).
- [ ] Quality tiers verified to move the numbers: low < medium < high cost,
      and low actually rescues a struggling machine.
- [ ] VM discipline: browser phase alone under `flock`, closed after;
      never parallelise screenshot/perf runs on this box.

## 7. Smoke vs full pass

- **5-minute smoke** (every snapshot push): auto gate light phase, Pages
  boot + 30 s drive, menu→race→pause→quit, console clean, `01`/`02` shots
  eyeballed.
- **Full pass** (ship / morning verdict): everything above — all DoD items,
  all fidelity screens vs recon, canonical screenshots, perf table,
  Pages deep check. Report lists every P0/P1/P2 found, fixed, or waived.

## 8. Run report template

```md
## QA run <date time HKT> — <local|Pages> — <tree/commit>
- Auto: node --test <pass/total> · qa.mjs exit <0/1/2> · warnings triaged: <n>
- Pages: <deployed commit verified? console clean? subpath OK?>
- Screenshots: <paths eyeballed> · fidelity diffs accepted: <list or none>
- Perf: <median/1% low fps, viewport, quality, machine, worst case>
- Failures: <P0/P1/P2 + repro + screenshot> · Waivers: <item + reason>
- Verdict: <pass | pass with waivers | fail — blockers>
```
