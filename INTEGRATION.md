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
