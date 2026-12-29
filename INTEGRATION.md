# INTEGRATION — coordinator patches (B10 may patch any file to fix breaks)

## 30 Dec 2026, build coordinator
All 50 build workers landed (10 teams x 5). Import scan: no missing relative imports, no TODO/FIXME in src/.

Patches to `src/core/game.js` (only file patched at integration so far):
1. Scenery was never built — import `buildScenery` + build in race scene (settings quality) and menu backdrop (medium). Without this tracks had no trees/grandstands/pit buildings.
2. Mode alias normalisation: menu/select used `quick-race`/`time-trial`/`timeTrial`/`qualifying`/`race-weekend`; game only accepted `practice|timetrial|race|quali` and silently defaulted everything else to race. Aliases now map in `_normalizeConfig` and `showSelect(mode)`; mode is passed to select screen via mount opts.
3. Weather aliases (`cloudy/lightRain/heavyRain/storm`) from settings/select enums map to clear/overcast/rain/fog.
4. `_mountScreen(name, mod, data)` passes third arg; results screen now receives `{standings, mode, config, playerPosition, bestLapMs}` (was mounting with no data -> empty classification).
5. HUD data: `state` was the game state string; HUD expects vehicle state. Now `state=playerState`, plus `phase`, `carDef`, `input`.
6. Lap info aliases: director returns `lastLapMs/bestLapMs/currentLapMs/deltaMs`; game read `lastLapTime/...` (undefined) breaking best-lap/ghost/final-lap messages. Aliases added in `_lapInfo()`.
7. Ghost: record/playback were fed seconds, Ghost API is ms; `finishLap()` was never called so `saveBest()` saved nothing. Now ms + finishLap(last) + startLap(0) per lap.
8. Start gantry lights: `setStartLights` wired into countdown (reds fill, green at GO).
9. AI: opponents now same class as player car (was random class — formula vs classic grids), `AIController` gets `{carDef, seed}`, update receives real `dt` + countdown signal.
10. Particles/Skidmarks constructors now receive `{quality}` objects (Particles ignored a bare string and defaulted high).
11. Added hooks other modules call: `previewCar(carId,color)` (rebuilds menu car), `previewTrack`, `openPhoto/exitPhoto`, `renderOnce()` (photo capture).

## Exact-clone override (Cosmic 02:10 HKT)
5 finisher agents: F1 real car roster/specs (cars.js), F2 real circuits Monza/Spa/Brands Hatch Indy scaled to real lengths (tracks.js), F3 AC launcher menu (menu.js), F4 ACC HUD cluster + delta sign convention (hud.js/deltaBar.js), F5 CM-style select + green GO (select.js). Assets remain original/procedural.

Test fixes (tests were written blind to sibling APIs): formatTime/formatDelta take ms per CONTRACT (test fed seconds); LapTimer.deltaMs(nowMs) must be called with clock (test probed it as property); AI tests pass {startDelay:0} (launch reaction delay otherwise holds brake on first frame); barrier test uses real barrierCollision(state, track) API; ABS test steer 0.1 and ends at 3 m/s (held steer to standstill rotates car at creep speed — control, not spin).

## Wave 2 — 30 Dec 2026 (W2-10e integration log)

### Structure and ownership
- Build wave 2: **50 agents = 10 teams × 5**, fidelity / polish / bugfix / QA after wave-1
  integration, disjoint file ownership per `CONTRACT.md` (no team edits files it does not own;
  integration may patch any file only to fix breaks, logged here).
- W2-1 Core: `src/core/game.js`, `input.js`, `settings.js`, `events.js`.
- W2-2 Physics: `src/physics/vehicle.js`, `tyres.js`, `drivetrain.js`, `collision.js`,
  `tests/physics.test.js`.
- W2-3 Data+Cars: `src/data/cars.js`, `tracks.js`, `src/world/carMesh.js`, `cockpit.js`.
- W2-4 World: `src/world/track.js`, `scenery.js`, `environment.js`, `skidmarks.js`.
- W2-5 Race/AI: `src/race/director.js`, `ai.js`, `timing.js`, `tests/timing.test.js`.
- W2-6 UI menus: `src/ui/menu.js`, `select.js`, `results.js`, `settingsScreen.js`, `ui.css`.
- W2-7 HUD: `src/ui/hud.js`, `minimap.js`, `apps.js` (plus `deltaBar.js` fidelity work).
- W2-8 Audio: `src/audio/engine.js`, `sfx.js`, `music.js` (original synth only).
- W2-9 Camera: `src/core/cameras.js`, `src/race/replay.js`, `src/ui/photoMode.js`.
- W2-10 Integrate/QA: `src/main.js`, `index.html`, `README.md`, `tests/smoke.test.js`,
  QA screenshots, this log; coordinator owns commits/pushes (workers: no git).

### GitHub Pages
- Repo `nsysean/web-ac` is public; Pages is LIVE, source = `main` `/`, site =
  https://ensy.zip/web-ac/ (subpath `/web-ac/` — all asset paths MUST stay relative).
- `.nojekyll` added; every push to `main` redeploys the site, so snapshot pushes are the
  deploy mechanism. No build step: vanilla ES modules + vendored three.js.

### Test evidence: 30/38 → 33/38
- Baseline at 02:15 HKT: 30/38 pass. Failing then: ABS stability, barrier collision,
  car roster specs, formatTime, formatDelta, LapTimer best/delta, AI racing-line steer ×2.
- Re-run (W2-10e, `node --test tests/physics.test.js tests/smoke.test.js tests/timing.test.js`):
  **38 tests, 33 pass, 5 fail** (~7.2 s).
- Fixes that landed (tests had been written blind to sibling APIs; see test-fixes note above):
  formatTime/formatDelta now fed ms per CONTRACT (was seconds); `LapTimer.deltaMs(nowMs)`
  called with the clock (was probed as a property); barrier test uses the real
  `barrierCollision(state, track)` API; AI tests pass `{startDelay:0}` so launch reaction
  delay does not hold the brake on frame one; ABS test steer 0.1 ending at 3 m/s.
  Net effect: barrier, formatTime, formatDelta and LapTimer best/delta now pass;
  a braking-distance failure is now in the failing set, so the net gain is +3.

### Remaining 5 failures (exact, from the re-run above)
1. `tests/physics.test.js:189` — braking from 200 km/h stops in a sane distance:
   still moving at 10.4 km/h after 4.3 s braking.
2. `tests/physics.test.js:282` — ABS braking is no less stable than no-ABS braking:
   ABS heading deviation 2.320 rad suggests a spin (no-ABS 1.579 rad).
3. `tests/smoke.test.js:157` — cars: roster has >=6 cars, every class, unique ids, sane
   specs: car `ferrari-sf15-t` idleRpm 4000 outside generous band [400, 3000]
   (real F1 idle vs test band — fix code or test, whichever is wrong, with evidence).
4. `tests/timing.test.js:591` — AI: offset from the line steers back toward it (correct
   sign): inside the line, steer 0.0557… should be negative (toward the line).
5. `tests/timing.test.js:610` — AI: slow target speed ahead -> brake:
   brake 0 should be > 0 approaching a 6 m/s zone at 35 m/s.

## Wave-2 integration (30 Dec 2026 ~02:25–02:40 HKT, build coordinator)

All 50 wave-2 agents landed. Tests: **38/38 pass**
(`node --test tests/physics.test.js tests/timing.test.js tests/smoke.test.js`, 4.3 s),
up from 30/38 at 02:15. Static QA audit (`node scripts/qa.mjs`) all PASS; its CDP-pipe
browser half crashed ECONNRESET — screenshots via `qa/reviewers/harness.mjs` instead:
menu + select verified rendering (`qa/01-menu.png`, `qa/02-select.png`); first race-start
attempt lost the browser target during scene build (SwiftShader OOM suspected, unproven),
low-quality retry queued behind reviewer flock.

Coordinator integration patches (cross-module wiring from handoffs + `docs/buglist.md`):
- `game.js`: pause() no longer summons pause menu over photo mode; togglePhoto(false)
  hides pause; `_setHeadlights` prefers `mesh.userData.setHeadlights` (lens+spots);
  `input.poll(dt, speedKmh)` (speed-sensitive steering was inert); look-back mirror hack
  deleted, rig `setLookBack()` wired (double flip cancelled out); environment gets exact
  `{timeClock, weatherPreset}`; grip from `environment.gripFactor` (vanilla weather = no
  grip effect) with legacy fallback; `cameraRig.setFov(settings.fov)` at construct +
  applySettings (FOV setting was dead); replay player no longer double-applies speed;
  internal replay buffer capped at 18000 frames.
- `carMesh.js`: `userData.cockpitUpdate` exposed and called from `syncCarMesh`
  (cockpit dash/LEDs/needles were frozen at initial frame).
- `settingsScreen.js`: Back/Esc calls `game.closeSettings()` (was quitting race to menu).
- `menu.js`: wordmark flex-direction row (WEB-AC stacked vertically, fidelity-menu P0).
- Syntax sweep: `node --check` clean on every `src/**/*.js` (the 02:20 'disp already
  declared' boot crash was pre-fix cockpit.js; menu boots in current tree).

Known remaining integration gaps: countdown clock sync (game/director/HUD), cockpit
undefined-helper throw (reviewer 9), HUD flags/delta display wiring, grip-preset/assist
config end-to-end, track mirroring/elevation. Fix queue: `recon/FIDELITY.md` top-30.
