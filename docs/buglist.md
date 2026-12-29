# WEB-AC bug audit (W2-9e)

Snapshot: 2026-12-29 18:23 UTC, `src/` + `index.html` read/grepped only
(no code run, no browser). Other wave-2 agents were editing concurrently,
so line numbers may drift; every citation below was re-verified against
the tree at the snapshot time. Severity: P1 = breaks a user flow,
P2 = wrong behaviour / leak / desync, P3 = minor / latent / perf.

## Ranked bugs

### P1-1. Photo mode summons the pause menu, then leaves it blocking the race
- Evidence: `src/core/game.js:1371-1388` `togglePhoto(true)` hides pause,
  mounts photo overlay; `src/ui/photoMode.js:756` mount then calls
  `game.pause()`, and `pause()` (`src/core/game.js:1264-1272`, no
  `photoActive` guard) sets state `paused` and `_showPause()` — appended
  to the overlay root *after* the photo root. On exit,
  `togglePhoto(false)` unmounts photo and sets state back to
  `photoReturnState` but never calls `_hidePause()`, so the pause card
  (pointer-events:auto) stays over the resumed race. Opened from pause,
  exit also force-resumes instead of returning to pause
  (`photoReturnState` is the pre-pause state, `game.js:1376`).
- Fix: one owner of pausing. Either `pause()` no-ops while
  `photoActive` and photo mount stops calling it (game already freezes
  `_updateRace` when `photoActive`), or `togglePhoto(false)` calls
  `_hidePause()` and restores `paused` + pause menu when entered from
  pause.

### P1-2. Settings "Back" quits to menu instead of returning (race lost)
- Evidence: `src/ui/settingsScreen.js:773-778` `goBack()` calls
  `game.openMenu()` if present else `game.toMenu()`. `Game` has no
  `openMenu`, so Back/Esc always `toMenu()` — including from the pause
  menu, destroying the session. The return machinery exists but is
  unreachable from the screen: `showSettings()` records
  `settingsReturn` (`src/core/game.js:939-945`) and `closeSettings()`
  (`game.js:949-965`) handles paused/select/race/menu, yet nothing in
  settingsScreen calls it. Same pattern in select back
  (`src/ui/select.js:637-638`, lower impact: select→menu is intended).
- Fix: settings `goBack()` calls `game.closeSettings()` (fallback
  `toMenu()`); or add `Game.openMenu = closeSettings`-style alias with
  the return semantics. Don't add a plain `openMenu(){toMenu()}` — that
  keeps the bug.

### P1-3. Look-back is applied twice and cancels out
- Evidence: vehicle state carries `lookBack`
  (`src/physics/vehicle.js:721`), `CameraRig.update` honours
  `state.lookBack` and eases the flip itself
  (`src/core/cameras.js:255-263`; header at `cameras.js:168-174` warns
  callers must not also mirror). Game mirrors anyway after the rig
  update: `src/core/game.js:1825-1831` reflects camera position through
  the car and `lookAt` the car. Net effect in chase: forward view;
  in cockpit/hood/bumper: camera teleported to the mirrored side.
- Fix: delete the game-side mirror block; rely on the rig (or strip
  `lookBack` from the state passed to the rig and keep the mirror —
  rig version is eased, prefer it).

### P1-4. Countdown clocks disagree: director starts before GO / during hold
- Evidence: game holds cars for `countdownT` 3.2 s (race/quali) or
  0.6 s (practice/timetrial) (`src/core/game.js:1198`), releasing at
  `countdownT<=0` (`game.js:1901-1902`). Director countdown defaults
  to 3 s and only exists in race mode
  (`src/race/director.js:210,232`): in a race its phase flips to
  `running` and `raceTimeMs`/lap timing start ~0.2 s before the player
  is released; in quali the director is `running` from construction,
  so the 5-minute quali clock (`director.js:138-139`, never set by
  game/select) burns during the 3.2 s hold; practice/timetrial
  directors also run during the 0.6 s hold. Start lights are a third
  clock: `setStartLights(track, ceil(3.2-countdownT))`
  (`game.js:1896`) ignores the director's random hold
  (`director.js:212-229`), and HUD lights use yet another formula
  (`src/ui/hud.js:894`, `6-ceil(countdown)` with countdown=ceil(3.2)=4
  at start, so 2 reds lit immediately; practice shows 5).
- Fix: single source — pass `countdownSec` in the director config
  equal to the game hold (and a hold for quali/practice or 0), drive
  release + lights + HUD from `director.phase`/`countdownSec`/lights
  state, delete the game-side 3.2 formula.

### P2-5. FOV setting is dead: camera rig never told
- Evidence: `new CameraRig(this.camera)` with no opts
  (`src/core/game.js:223`) → `baseFov` defaults 60
  (`src/core/cameras.js:73`); rig writes `camera.fov` every update
  (`cameras.js:344-345`). Game writes `settings.fov` only in
  resize/quality paths (`game.js:414,423`) and `applySettings` never
  calls `cameraRig.setFov()` (`cameras.js:162`, zero callers). The
  settings slider (default 70) therefore has no effect in-race.
- Fix: construct rig with `{fov: settings.fov}` and call
  `setFov(settings.fov)` in `applySettings`.

### P2-6. Replay transport double-applies speed to the player clock
- Evidence: replay UI `setSpeed` calls both `game.setReplaySpeed(s)`
  and `player.setSpeed(s)` (`src/ui/replayUI.js:415-422`); game then
  advances its own clock `t += dt*speed` and calls
  `replayPlayer.update(dt*speed)` (`src/core/game.js:2081,2087`), and
  `ReplayPlayer.update` multiplies by its own speed again
  (`src/race/replay.js:815ff`). Player clock runs at speed², ends
  early, and disagrees with the rendered (game-clock) frames.
  Relatedly `game.pauseReplay()/toggleReplayPlay()` only flip the
  game flag, so the player keeps advancing if called without the UI.
- Fix: one clock owner — game calls `player.update(dt)` and syncs
  play/pause/seek/speed into the player in its own transport methods;
  UI calls game only.

### P2-7. Internal replay buffer is unbounded
- Evidence: `this.replayFrames.push(...)` at 10 Hz with no cap
  (`src/core/game.js:1920`, reset only per race at `game.js:1151`).
  The `ReplayRecorder` beside it is capped
  (`src/race/replay.js:41-44,287-300`) but the game renders replay
  from its own buffer, so a long practice/999-lap session grows
  ~10 snapshots/s × 12 cars indefinitely.
- Fix: cap/decimate `replayFrames` like the recorder (ring buffer or
  drop-oldest past N minutes), or render from recorder data and delete
  the duplicate buffer.

### P2-8. Hardcoded action keys ignore rebinding
- Evidence: game keydown map is fixed Escape/KeyP/KeyC/KeyR/F8/KeyM/
  KeyL (`src/core/game.js:383-386`) while `Input.consume()` honours
  `settings.bindings` — both paths feed `_actionPressed`, debounced
  220 ms. Rebinding pause/camera/reset/photo in settings therefore
  doesn't unbind the defaults (Escape/C/R/F8 still fire), and a rebound
  key plus a default key can double-fire outside the debounce window.
- Fix: drop the hardcoded map for actions that exist in bindings
  (keep mute/headlights, which have no binding entries, or add them
  to `DEFAULT_BINDINGS` in `src/core/settings.js`).

### P2-9. Speed-sensitive steering never engages (poll args not passed)
- Evidence: `Input.poll(dt, speedKmh)` (`src/core/input.js:630`) uses
  `this.speedKmh` for `speedT` (`input.js:697`), set only via
  `poll(dt, kmh)`/`setSpeed()`; game calls `this.input.poll()` with
  no args (`src/core/game.js:1749`, despite `_pollInputs(dt)` having
  dt). `speedKmh` stays 0 forever, so digital steering attack/centre
  rates and lock reduction at speed are dead code in the real game.
- Fix: `poll(dt, playerState?.speedKmh)`.

### P2-10. `Game.destroy()` leaks UI, listeners and audio
- Evidence: `src/core/game.js:737-748` cancels rAF, removes its own
  3 listeners, disposes input/scene/renderer — but never unmounts
  screen/HUD/photo/replay overlays or the pause/loading/error DOM, so
  window/document listeners and timers from photoMode, replayUI,
  settingsScreen, select and menu (interval) survive; SFX is never
  stopped (`_stopRaceAudio` covers engine+ambient, `_stopMusic`
  music; no `sfx.stop()`), the shared AudioContext/buses stay live,
  and `_started` is not reset so a destroyed game can't restart.
  Only matters for embed/teardown/QA, not normal play.
- Fix: unmount all handles + `_hidePause/_hideLoading`, stop sfx,
  remove built DOM roots, reset `_started`, bump `_raceToken`.

### P2-11. Event names don't match the bus contract; director events unwired
- Evidence: `src/core/events.js:56-73` defines colon names
  (`settings:changed`, `race:lap`, `camera:changed`, …); game emits
  camelCase (`settingsChanged` `game.js:490`, `raceStart`, `lap`,
  `cameraChange`, …). Menu listens for `settings:changed`/`settings`/
  `ui:settings` (`src/ui/menu.js:614`) — it refreshes only because
  settingsScreen emits the colon name itself
  (`src/ui/settingsScreen.js:415`); any other `applySettings` caller
  leaves it stale. Separately `director.onEvent` is never assigned
  (only `src/race/director.js:235,497`), so jump-start, penalty,
  sector, lights and sessionEnd events are produced and dropped;
  game polls `lapInfo` instead.
- Fix: emit the `EVENTS` constants from game (keep aliases during
  transition if needed) and assign `director.onEvent` to forward
  penalty/jumpStart/lights to HUD message + sfx.

### P3-12. `previewTrack` is a stub
- Evidence: `src/core/game.js:1453` stores `_previewTrackId`, never
  read anywhere; select calls it on track change
  (`src/ui/select.js:218-219,607,762`) expecting the menu backdrop to
  switch circuit — it doesn't (car preview works via `previewCar`).
- Fix: rebuild menu scene with the chosen track (debounced), or
  remove the hook and the select-side calls.

### P3-13. NaN can still enter via config; local `clamp(NaN)` propagates
- Evidence: most modules define `clamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v`
  (e.g. `src/physics/vehicle.js:24`, `src/race/ai.js:54`), which
  returns NaN for NaN input (contrast NaN-safe `src/core/utils.js:50`,
  which nothing in `src/` imports). Inputs are generally `fin()`-
  guarded, but `startRace({gridPosition: NaN})` reaches
  `clamp(Math.round(NaN),0,total-1)` = NaN
  (`src/core/game.js:1087-1088`), `slots[NaN]` is undefined and
  `_buildRace` throws on `slot.x`. API-only (UI always sends ints).
  Also `snapshotState` uses `s.x || 0`, silently teleporting a NaN
  car to origin in replay/ghost instead of dropping the frame.
- Fix: finite-check `gridPosition` in `_normalizeConfig`; make the
  shared clamp NaN-safe or import utils clamp in game.

### P3-14. Scene teardown disposes shared cached GPU resources
- Evidence: `src/world/carMeshParts.js:201,218,443` cache geometries,
  materials and livery textures across cars; game `_disposeObject`
  disposes every geometry/material/texture it traverses
  (`src/core/game.js:752-767`), as does `disposeCarMesh`
  (`src/world/carMesh.js:834ff`, blob textures excepted). Three.js
  re-uploads on next use, so this is not corruption — it's a
  recompile/re-upload hitch on every menu↔race transition and car
  preview change, defeating the caches.
- Fix: tag shared resources (`userData.shared`) and skip them in
  dispose traversals, or route car teardown through a cache-aware
  `disposeCarMesh` only.

### P3-15. Audio volume is multiplied 2–3 times; engine bypasses its bus
- Evidence: bus defaults master 0.8 / music 0.7 / sfx 0.9 / engine
  0.9 / ambient 0.85 (`src/audio/audioContext.js:42-48`) are never
  updated from settings (no caller of the `set*Volume` exports);
  game additionally calls each subsystem `setVolume(settings.volume
  × specific)` (`src/core/game.js:497-509`), so e.g. music at default
  settings is 0.8×0.7×(0.8×0.4) ≈ 0.18. Engine connects to
  `masterGain()` directly (`src/audio/engine.js:247`), bypassing
  `engineGain()` (`audioContext.js:234`).
- Fix: pick one layer — set bus volumes from settings via
  audioContext setters and subsystem volume 1, or set buses to unity;
  route engine through `engineGain()`.

### P3-16. Smaller mismatches
- Quali is timed (5 min director default) but select/game present
  laps; HUD `totalLaps` shows config laps (`game.js:2042` area) —
  expose `qualiMinutes` in select or label the session timed.
- Opponent defaults disagree: settings `lastConfig` 7, select
  fallback 9 (`src/ui/select.js:177`), game fallback 11.
- Double `startRace()` during loading: the losing call's token check
  calls `_hideLoading()`, hiding the winner's loading overlay.
- `game.focusCar` doesn't exist; replay UI fallback mutates
  `game.playerIndex` and restores on unmount
  (`src/ui/replayUI.js:451-465,655`) — works, but any other reader of
  `playerIndex` during replay sees the focused car.
- Settings `lastConfig.startPos` is written by select but dropped by
  `validateSettings` on save/load (session-only, by comment) — grid
  position choice doesn't survive reload.

## Checked and clean

- **Absolute paths / Pages subpath:** no root-absolute asset URLs in
  `src/` or `index.html`; stylesheet/modulepreload/script/importmap
  are all `./`-relative (`index.html:209-214,248`), dynamic imports
  are relative (`src/core/cameras.js:123`, `src/ui/hud.js:551,575`,
  `src/main.js:218`), no `fetch`/Worker/`url()`/`@import` anywhere.
  Only absolute-looking strings are SVG namespace/path data.
- **TODO/stub markers:** zero TODO/FIXME/XXX/HACK/not-implemented in
  `src/`; the only functional stub found is P3-12.
- **Event-listener leaks in normal flow:** window/document listeners
  in input, game, select, settingsScreen, replayUI, photoMode, apps,
  menu, hud (matchMedia) all have matching removals on
  unmount/dispose; UI singletons unmount the previous instance on
  mount; HUD children (apps/deltaBar/minimap/touch) teardown is
  idempotent. Leak risk is confined to `Game.destroy()` (P2-10).
- **Dispose in normal flow:** scene owners (track/scenery/
  environment/skidmarks/particles) get `dispose()` before the
  traverse (`game.js:771ff`); instanced meshes and shadow maps are
  disposed; car preview disposes the old mesh. Remaining issue is
  over-disposal of shared caches (P3-14), not leaks.
- **NaN hardening:** vehicle/drivetrain/tyres/collision/director/
  timing/ghost/replay/settings all finite-guard inputs, divisions
  and `sqrt`/`pow` sites are floored/clamped; collision correctly
  syncs resolved pose back into vehicle internals. Residual risk is
  P3-13 only.
- **API shapes:** UI mount handles (`{unmount}`, HUD/replay
  `{update,unmount}`), director standings/lapInfo fields vs
  results/HUD consumers, ghost record/playback units (ms, lap-elapsed),
  AI `update(state, others, dt, goSignal)`, track object
  (`sampleSurface/gridSlots/pitBox/checkpoints/lengthM/
  barrierLateral/pointAt`) vs collision/director/camera consumers,
  and audio start/stop/update/setVolume signatures all line up.
