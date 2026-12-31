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

## Snapshot push `5e27d8f` (30 Dec 2026)

Round-2 close-out pushed to `main` at `5e27d8f` (Pages redeploy from `main`):

- **25 real `.glb` cars** under `assets/cars/` with `assets/cars/manifest.json`;
  `src/world/carAssetLoader.js` loads them via Three.js r188 `GLTFLoader` +
  `DRACOLoader` + `MeshoptDecoder` (`vendor/libs/meshopt_decoder.module.js`), keeping the
  procedural `carMesh.js` body as fallback.
- **Audio synth overhaul** across the 5 audio modules (`src/audio/engine.js`, `sfx.js`,
  `music.js`, `ambient.js`, `audioContext.js`) — still fully synthesized, zero samples.
- **3D ghost / replay elevation** — ghost samples and replay frames carry `y`
  elevation (`src/race/ghost.js`, `src/race/replay.js`); older records default to 0.
- **Review fixes** — P1-A, P2-4 (HUD centre discipline + hint bar) and P2-7 (internal
  replay buffer capped at 18,000 frames in `src/core/game.js`).
- **Track geometry** — stray closing-point fixes for `nurburgring-gp` and
  `laguna-seca` so the closing segment no longer kinks back on the final point.

## Round-3 swarm wiring (30 Dec 2026)

- **Modes & progression** — Drift, Time Attack and Drag scorers (`src/race/modes.js`)
  and Career / Special Events data (`src/data/career.js`, `src/data/specialEvents.js`)
  wired through menu, select, game and results.
- **Vehicle & AI** — vehicle physics and AI controllers consume 3D track elevation
  grade.
- **Director** — countdown exactness: car release, start lights, HUD and race clock
  share the director's countdown.
- **World** — 3D skidmarks and particles follow the road elevation; pit lanes honour
  `pitSide` (left/right of travel).
- **HUD / apps** — Quick-Pit HUD, mode HUDs (Drift / Time Attack / Drag), G-Meter app
  and heading-up minimap option.
- **Assists** — `ASSIST_PRESETS` in `src/core/settings.js` is the single source of
  truth for Gamer / Racer / Pro / Custom, imported by setup and settings instead of
  per-screen copies.
- **W6 QA / docs** — `scripts/qa.mjs` adds a `node --check` syntax pass over every
  `.js` file in `src/` and `tests/` and platform-aware host browser discovery (Chrome,
  Edge, Chromium under Program Files, Program Files (x86) and LocalAppData on Windows;
  macOS `/Applications`; Linux system paths), leaving `--no-screenshots` fast and the
  `/web-ac/` probes, import resolution, pure-module and traversal checks intact.
  `tests/smoke.test.js` keeps the original 8 tests and adds 2: GLB manifest integrity
  (every roster car mapped, mapped paths exist under `assets/cars/`, valid `glTF` binary
  magic/length) and Node pure-data imports of `modes.js`, `career.js` and
  `specialEvents.js` (10 smoke tests total). `README.md` refreshed for the 24-car /
  25-model roster, 9 elevated circuits, modes and controls.
- **W7 cross-model review fixes** — fixed `_checkLapAndFinish()` `ReferenceError: drag is not defined` (`src/core/game.js`); updated live `e.x`/`e.z` and pre-scorer unwrapped circuit drag distance tracking (`src/race/director.js`); routed career `time-attack` to `timeattack` with explicit provisional medals for unverified targets (`src/ui/menu.js`, `src/race/director.js`, `src/core/game.js`); fixed qualifying `Next Session (Race)` handoff (`gridOrder` + player `gridPosition`, removed `.length >= 1` guard) (`src/ui/results.js`, `src/core/game.js`); synced `director.modeState.calibrated` from `TimeAttackScorer` and updated HUD `CAL` gate (`src/race/director.js`, `src/ui/hud.js`); restricted position medals and championship points to finished career championship races using the series scale with per-event deduplication (`src/race/director.js`, `src/core/game.js`, `src/ui/results.js`); restarted stopped engine audio on `resume()`, preserved `{ y, grade }` across all `vehicle.reset()` sites, projected longitudinal slope gravity onto vehicle heading (`src/physics/vehicle.js`), and removed duplicate Quick-Pit callbacks in `src/ui/hud.js`. Verified by `tests/regression.test.js` (224/224 tests pass), `scripts/qa.mjs --no-screenshots` (10 pass, 0 fail), and headless Chrome `/web-ac/` E2E (0 console/page/HTTP errors).

## Round-4 swarm wiring (30 Dec 2026)

- **Core wiring & lifecycle (W1)** — `src/core/game.js` now imports NaN-safe `clamp` from `src/core/utils.js` (finite-guarding `gridPosition`), emits canonical `EVENTS` alongside legacy camelCase aliases, honours rebound keyboard controls + AC hotkeys (`Ctrl+I` ideal line, `Ctrl+L` driver names, `F9` position stripe, `Tab` hold leaderboard, `PgUp`/`PgDn` exposure), drives all 8 unity `audioContext.js` buses + `sfx.setTyreSkidOnset()`, protects shared GPU caches during `_disposeObject()`, completes teardown in `Game.destroy()`, debounces `previewTrack()`, fixes paused photo-mode restore, and adds `focusCar()`, `getReplayLapMarkers()`, `getSerializableReplay()`, and `loadSavedReplay()` with full signed `-5×..+5×` replay transport.
- **Physics assists & compounds (W2)** — `src/physics/vehicle.js`, `tyres.js`, `setup.js` add tri-state `absMode`/`tcMode` (`off`/`factory`/`on` via `factoryAssistsForCar()` while keeping legacy boolean overrides intact), fuel/tyre-wear/damage/tyre-blanket assist multipliers, `compoundProfile()`, `tyreTempGripFactor()`, and wet-kerb `surfaceGrip(surface, wetness)`.
- **World 3D ideal line, PostFX & cockpit (W3)** — `src/world/track.js` adds a speed-profiled 3D vertex-coloured ideal racing line ribbon (`idealLineMesh` + `setIdealLineVisible()`); `src/world/postfx.js` adds live `applyOptions()` (`postProcessing`, `effectPreset`, `glareQuality`, `saturation`, `exposure`, `crepuscularRays`, `fxaa`); `src/world/cockpit.js` & `carMesh.js` support `hideVirtualWheel`, `lockVirtualWheel`, `virtualWheelLimit`, and `hideArms`.
- **Cameras & SFX (W4)** — `src/core/cameraEffects.js` adds `applyConfig()` with `gLatScale`/`gVertScale`/`gLongScale`/`vibrationScale`; `src/core/cameras.js` adds `applySettings()` (`fov` 10–120°, `glanceSpeed`, G-force axes, `cameraShake`, `lockHorizon`, `virtualMirror`, `mirrorFov`); `src/audio/sfx.js` adds `setTyreSkidOnset(50..200)`.
- **HUD & Settings live wiring (W5)** — `src/ui/hud.js` replaces dynamic `import(path)` with static imports (eliminating the non-literal import & unwired module QA warnings), wires `settings.minimap`, `settings.video.timeGap`, and `settings.general.uiModules` into `minimap.js` and `apps.js`, and adds the `F9` position stripe + `Tab` leaderboard; `src/ui/settingsScreen.js` promotes every wired audio/video/view/UI-module row from placeholder to live.
- **Replay AC transport, Menu Replays & tests (W6)** — `src/ui/replayUI.js` adds `0.1×`–`5×` + REW rewind, `< Lap`/`Lap >` marker jumps (`PageUp`/`PageDown`) + green timeline ticks, Save (`webac.replays.v1`) and JSON Export; `src/ui/menu.js` adds the Replays sheet (Play/Export/Delete/Import `.json`) and clears stub markers; `src/ui/photoMode.js` hardens synchronous `renderOnce()` capture & pause-state exit; `tests/round4.test.js` adds 20 pure-Node tests.
- **Integration seam fixes** — `_applySetupToVehicle()` now respects global session `absMode`/`tcMode` (`off`/`factory`/`on`) when forwarding setup TC/ABS clicks to `vehicle.setAssists()`; replay transport (`toggleReplayPlay`, `pauseReplay`, `playReplay`, `setReplaySpeed`, `_updateReplay`) now supports the full signed `-5×..+5×` AC range with boundary wrap and `replayPlayer` sync.
- **Round-4 W7 cross-model review fixes (`gpt-6.3-astra` `high`, all 28 P1/P2/P3 items across F1–F3)** — full `settings.assists` propagation into `_buildRace()` player `Vehicle` and factory-aware setup overrides (`game.js`); photo-mode keyboard isolation (`photoMode.js`, `replayUI.js`, `input.js`, `game.js`); preserved `_lastSessionReplay` across `toMenu()` for Replay Theatre (`game.js`, `menu.js`); elevated `menuCarState.y`/orbit camera (`game.js`); authoritative `gripAuthoritative` + wet-kerb differential without double multiplication (`game.js`, `vehicle.js`); preserved runtime camera mode across unrelated `applySettings()` calls (`game.js`); single authoritative replay clock + signed scaled wheel `dt` + `focusCar()` sync & engine archetype switch + `snapshotState()` throttle/brake + strict `loadSavedReplay()` schema/duration validation & canonical frames + results backdrop resync + marker cache (`game.js`, `replayUI.js`, `carMesh.js`); single-owner PostFX quality + CSS fallback exclusivity + unified `_renderView()` for 2× photo captures (`game.js`, `settingsScreen.js`); `__shared` & blob texture disposal protection (`game.js`, `carMesh.js`); single-owner `applySettings()` emission (`settingsScreen.js`); `disabledModules` separation preserving per-desktop visibility (`apps.js`); F11 mirror preservation (`settingsScreen.js`); `tyreSkidOnset` `[50, 200]` alignment + honest `Opponents`/`Hide driver arms`/`Show driver names` labels (`settings.js`, `settingsScreen.js`); consistent `video.timeGap` & `showDriverNames` on HUD/F9/Tab (`hud.js`); duplicate `idealLineMesh` disposal fix (`track.js`); mirror quad disposal (`cameras.js`); `_showSetup()` destroy guard (`game.js`); stable `rep-…` replay delete IDs + 16 MB import cap (`replayUI.js`, `menu.js`); and 21 coordinator integration tests in `tests/round4-integration.test.js`. Verified: `265/265` tests pass (`0` fail, `0` skipped), `scripts/qa.mjs --no-screenshots` (`12` passed, `1` warning, `0` failed), and headless Chrome `/web-ac/` E2E (`exit 0`, `0` console/page/HTTP errors).

## Round-5 swarm overhaul (30 Dec 2026)

- **48-car real `.glb` fleet & manifest (S1, S2, S6)** — expanded `src/data/cars.js` from 24 to 48 cars across all 5 classes (`road`, `gt3`, `formula`, `classic`, `drift`), backed by 45 verified glTF 2.0 `.glb` files in `assets/cars/` (21 new/upgraded from `pedrosoandre/carros`, recorded in `assets/cars/manifest.json` and `assets/CREDITS.md`). Replaced the mis-uploaded `lotus-elise.glb` cylinder asset with `porsche-718-cayman.glb` and updated `ferrari-488-gt3.glb` to `ferrari-488.glb` (`yawOffset: 0`) after headless Chrome visual QA. Strengthened `tests/smoke.test.js` with full 48-car engine/gearbox/rev-range checks and binary glTF 2.0 header validation.
- **GLB rendering, suspension, lights, paint & wheel hubs (S2, S7 fixes)** — `src/world/carAssetLoader.js` and `src/world/carMesh.js` mount GLB bodies inside `bodyGroup` (`-rollPivotY` offset) for live suspension roll/pitch/heave while keeping extracted hub-centered `steerPivots`/`spinPivots` unsprung on `carGroup`; preserve `isBlobShadow` contact shadows; upgrade untextured exterior paint to per-car `MeshPhysicalMaterial` clearcoat with glass roughness/reflection tuning; scan rear/front lamp materials with strict token/spatial/size gating and zero template mutation; hide procedural exterior strictly after wheel extraction so no double front wheels remain; and default procedural `cockpit.group.visible = false`, gated cleanly by `game._syncCockpitVisibility()` to `cameraMode === 'cockpit'` (`src/core/game.js`).
- **PMREM studio showroom & 48-car select (S3, S7 fixes)** — `src/ui/select.js` hooks `mesh.userData.glbPromise` (`hookGlbRefresh`) so the car-select hero and full-screen showroom re-render automatically when real GLBs finish loading; adds a procedural studio softbox `PMREMGenerator` environment, satin turntable disc, 3-point lighting, damped orbit, full `disposeStage()` cleanup, live class-filter counts (`All (48)`), and filter-aware `stepCar()`.
- **Sculpted 3D terrain, FIA markings & elevated environment (S4, S5, S7 fixes)** — `src/world/track.js` replaces the flat ground plane with a single vertex-colored continuous 3D heightfield mesh (`96×96`/`128×128`/`168×168`, circuit biome palettes, road/kerb/apron/gravel clearance pass, O(1) bilinear `sampleTerrainHeight(x, z)`), adds FIA white edge lines, a charcoal rubbered racing groove, and post-mounted red/white apex chevron boards raised above the Armco wall. `src/world/grass.js` seats all 3D blades on `sampleTerrainHeight` with biome palettes. `src/world/scenery.js` grounds every prop/building with foundation plinths, replaces `ConeGeometry` mountains with 2 continuous 360° annular ridge rings, upgrades multi-tier conifers/deciduous crowns and glazed VIP pit/grandstand decks, and tracks canvas textures for disposal. `src/world/environment.js` upgrades the procedural Rayleigh/Mie sky shader (GLSL-safe `smoothstep` & length-guarded azimuth vectors) with cirrus wisps and fog/horizon harmony, and elevates floodlights/sun focus to track height.
- **Motorsport minimap (S6)** — `src/ui/minimap.js` adds dark casing, recessed asphalt ribbon, optional pit-lane branch, 2×6 checkered start/finish bar, directional red player chevron, and gold leader ring.

## Round-6 mega swarm (31 Dec 2026)

- **13 circuits & 102 Special Events (M1, M9, M10)** — `src/data/tracks.js` expands from 9 to 13 circuits, adding **Interlagos** (4.309 km, 43 m relief), **Mount Panorama / Bathurst** (6.213 km, 174 m relief), **Fuji Speedway** (4.563 km, 40 m relief), and **Tsukuba Circuit** (2.045 km, 4 m relief), all non-self-intersecting with 20 valid grid slots. `src/world/track.js`, `src/world/grass.js`, and `src/world/scenery.js` add dedicated biome palettes, exact triangle-clearance terrain clamping, eucalyptus Bathurst hillsides, São Paulo Interlagos bowl, Tsukuba club paddock, and a distant snow-capped **Mt. Fuji stratovolcano peak** (`fuji` only). `src/data/specialEvents.js` expands from 82 to 102 events (+20 curated showcase events) and `src/data/career.js` syncs `EXISTING_CAR_IDS` (48) and `EXISTING_TRACK_IDS` (13).
- **Clean cockpit view, cameras, elevated wet reflections & PostFX (M2, M3, M6)** — `src/core/game.js` hides player `glbRoot` and GLB wheel pivots while in `cockpit` mode (`!photoActive`) so no GLB shell blocks the windshield; `src/world/cockpit.js` adds sculpted car-colored bonnets / Formula nose cones + wishbones + tyre shoulders and gloved 9-and-3 hands/forearm sleeves tracking steering; `src/core/cameras.js` refines lower-third chase and hood/bumper clearance. `src/world/wetReflection.js` mirrors across live track elevation `y = h` with world-space puddle-patch noise; `src/world/environment.js` adds 1-draw-call instanced 3D rain streaks wrapping around `focus.y`, publishes per-tier `wetness`, and enriches golden-hour contrast; `src/world/postfx.js` adds high-speed peripheral micro-CA/vignette (`uSpeedFactor`) and tuned HDR bloom (`1.12 / 0.32`).
- **Physics, AI, FX & audio craft (M4, M5, M7, M14)** — `src/physics/vehicle.js` adds slipstream `setDraft()` (`-22%` drag, `-8%` front aero), `kerbVib`, 1-step `exhaustPop` with cooldown, clutch/handbrake passthrough to `drivetrain.js` (enabling drift clutch-kick + downshift rev-match blip), and wet tyre cooling via `tyres.js` (`wetThermalCoolingFactor`). `src/physics/collision.js` adds smooth glancing side-rub separation; `src/race/ghost.js` upgrades 3D `x/y/z` playback to monotonic cubic Hermite interpolation; `src/race/ai.js` adds straight-line slipstream seeking, braking-zone spacing, and off-track recovery. `src/world/particles.js` adds an additive `flames` pool for `exhaustPop` backfire bursts, 7-pattern rain spray, gravel roosters, and brighter sparks; `src/world/skidmarks.js` upgrades to dual-shoulder treaded strips with lockup heat tint. `src/audio/engine.js`, `sfx.js`, and `ambient.js` add Wankel `rotary` (`wankel`/`rotary2..4`) and `v12turbo` profiles, multi-pop lift/downshift burble cascades, FIA kerb thumps, gravel pebble rattle, aero wind rush, GT3/Formula straight-cut gearbox whine, rain patter, and start/finish crowd murmur.
- **HUD radar, garage presets, results telemetry, photo/replay UX (M8, M11, M12, M13)** — `src/ui/hud.js` and `src/ui/apps.js` add the Helicorsa-style proximity radar (fades in inside 14 m, zero canvas work when hidden) and smoother 96% redline shift lights; `src/physics/setup.js` and `src/ui/setupScreen.js` add 5 one-click setup presets (`Baseline`, `Low Drag`, `High Downforce`, `Qualifying`, `Drift`) and live summary + gear-ratio bar chart; `src/ui/results.js` adds podium accents, best-lap sector breakdown / theoretical best, and pace-consistency badge; `src/ui/menu.js` and `src/ui/ui.css` display live `48 cars · 13 circuits` copy; `src/ui/photoMode.js` adds rule-of-thirds grid (`G`), 4 quick presets, and capture-time Film Grade sliders; `src/ui/replayUI.js` adds live camera cycling and scrubber hover tooltip; `src/ui/touchControls.js` polishes tactile glow/scale and safe-area padding.
- **M15 cross-check review fixes (11/11 resolved)** — wired `lapInfo` sectors/theoretical-best/`lapHistory` into `_resultsData()` (`game.js`); hid cockpit/restored GLB shell on `photoActive` (`game.js`); added `depthTest = true` `onBeforeRender` guard on `isExteriorBonnet` meshes (`cockpit.js`); removed duplicate `particles.burst('backfire')` in `_physicsStep()` so `Particles.update()` is the sole emitter (`game.js`); wired `sfx.setCar/start` and 4th `carDef` arg for straight-cut gearbox whine (`game.js`); forwarded `rawInp.clutch`/`rawInp.handbrake` to `drivetrain.update()` (`vehicle.js`); wired `wetThermalCoolingFactor` into vehicle tyre temperature (`vehicle.js`); added `photoWarmth`/`photoContrast`/`photoVignette` and `uiModules.radar` to `settings.js` / `settingsScreen.js`; published `environment.wetness` and whitelisted `lightRain`/`heavyRain`/`storm` (`environment.js`, `game.js`); switched PostFX `speedKmh` and WetReflection `planeY` to replay focus / photo camera (`game.js`); and lifted `.ac-radar` to `bottom: 188px` above the car rear deck in chase cam (`hud.js`). Added `tests/round6.test.js` and `tests/round6-sim.test.js`.
