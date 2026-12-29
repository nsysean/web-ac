# Reviewer file claims — claim BEFORE editing, one line per file

Format: `area | file | what you're changing | time HKT`. Check this file + `git diff --stat`
+ file mtimes before editing; build/recon swarms are editing concurrently. Small targeted
edits only; if a file is hot (mtime <2 min or claimed), wait or fix around it and note it.

| area | file | change | time |
|---|---|---|---|
| coordinator | qa/reviewers/harness.mjs | shared Playwright-style harness (puppeteer-core) | 02:20 |
| coordinator | .gitignore | unignore qa/reviewers screenshots | 02:25 |
| settings | src/ui/settingsScreen.js | reviewer5 layout/rows/toggles | 02:28 |
| settings | src/core/settings.js | reviewer5 defaults/schema/persistence | 02:28 |
| settings | src/ui/ui.css | reviewer5 settings tokens if needed | 02:28 |
| track-select | src/ui/select.js | reviewer3 track grid/detail/header/footer sections only (not car/setup) | 02:27 |
| track-select | src/data/tracks.js | reviewer3 city/pitBoxes/layoutCount/tags fields if needed | 02:27 |
| race-setup (4/15) | src/ui/select.js | AI strength/aggression + track grip + air temp rows, pass exact config | 02:30 |
| race-setup (4/15) | src/core/game.js | _normalizeConfig/_newScene/AI: keep aiStrength/aggression/grip/timeClock/weatherPreset | 02:30 |
| race-setup (4/15) | src/core/settings.js | persist new lastConfig extras | 02:30 |
| chase-car | src/world/carMesh.js | reviewer10 exterior/wheels/lights/shadow | 02:30 |
| chase-car | src/world/carMeshParts.js | reviewer10 exterior parts if needed | 02:30 |
| chase-car | src/core/cameras.js | reviewer10 chase/hood/bumper/tv (shared w/ rev9 - small) | 02:30 |
| chase-car | src/core/cameraEffects.js | reviewer10 only if needed | 02:30 |
| hud-speedo | src/ui/hud.js | reviewer7 speedo cluster/strip/LED section only (shared w/ rev8) | 02:30 |
| hud-speedo | src/ui/ui.css | reviewer7 .ac-bar-fill collision/tokens if needed | 02:30 |
| mobile-pages (15/15) | src/ui/touchControls.js | reviewer15 mobile/touch visibility+usability | 02:32 |
| mobile-pages (15/15) | src/ui/ui.css | reviewer15 mobile media queries only (shared settings/hud) | 02:32 |
| mobile-pages (15/15) | index.html | reviewer15 viewport/meta/no-zoom if needed | 02:32 |
| mobile-pages (15/15) | src/main.js | reviewer15 boot/perf only if needed | 02:32 |
| loading-countdown | src/core/game.js | reviewer6 loading composition + countdown/lights timing sync | 02:30 |
| loading-countdown | src/race/director.js | reviewer6 start lights 5x1s+hold if needed | 02:30 |
| loading-countdown | src/ui/hud.js | reviewer6 lights housing: reds sequential, out=no green, hide timing | 02:30 |
| cockpit (9/15) | src/world/cockpit.js | reviewer9 fix undefined helpers/dash branch, per-class dash/wheel/mirrors/eye | 02:32 |
| cockpit (9/15) | src/core/cameras.js | reviewer9 _cockpit eye per class only (shared w/ rev10 - small) | 02:32 |
| ai-race | src/race/ai.js | reviewer14 AI pace/behaviour fixes | 02:30 |
| ai-race | src/race/director.js | reviewer14 standings/gaps/finish fixes | 02:30 |
| ai-race | src/race/timing.js | reviewer14 if needed | 02:30 |
| ai-race | src/ui/results.js | reviewer14 pause/results fixes | 02:30 |
| ai-race | src/core/game.js | reviewer14 grid/skill wiring only if needed | 02:30 |
| hud-timing (8/15) | src/ui/hud.js | reviewer8 timing/delta/flag-banner/minimap-wiring sections only (shared w/ rev6 lights, rev7 speedo) | 02:33 |
| hud-timing (8/15) | src/ui/deltaBar.js | reviewer8 pacing colour + invalid/reference opts | 02:33 |
| hud-timing (8/15) | src/ui/minimap.js | reviewer8 yellow-sector/leader/heading opts if needed | 02:33 |
| hud-timing (8/15) | src/ui/apps.js | reviewer8 standings/tyres/damage/fuel sections only | 02:33 |
| hud-timing (8/15) | src/race/timing.js | reviewer8 pacing smoothing/PB if needed | 02:33 |
| hud-timing (8/15) | src/race/director.js | reviewer8 lapInfo pacing/pb/awaitingStart fields only (shared w/ rev6 lights) | 02:33 |
| fast-circuit (11/15) | src/data/tracks.js | reviewer11 Monza controlPoints/corners only (not Spa/Brands, not rev3 fields) | 02:32 |
| fast-circuit (11/15) | src/world/track.js | reviewer11 Monza kerb palette/tricolore/sausage + pit-building dedup sections only (shared w/ rev12) | 02:32 |
| fast-circuit (11/15) | src/world/scenery.js | reviewer11 Monza profile/stands/pit-side only (shared w/ rev12) | 02:32 |
| physics-drive | src/physics/vehicle.js | reviewer13 driving feel/numbers fixes if probes show mismatch | 02:30 |
| physics-drive | src/physics/tyres.js | reviewer13 surface/tyre numbers if needed | 02:30 |
| physics-drive | src/physics/drivetrain.js | reviewer13 gearing/shift numbers if needed | 02:30 |
| physics-drive | src/physics/collision.js | reviewer13 barrier response if needed | 02:30 |
| physics-drive | src/core/input.js | reviewer13 key steer/throttle response if needed | 02:30 |
| circuits-env (12/15) | src/data/tracks.js | reviewer12 Spa+Brands controlPoints/corners mirror-fix only (not Monza, not rev3 fields) | 02:36 |
| circuits-env (12/15) | src/world/environment.js | reviewer12 sky/weather/time/headlight visuals if needed | 02:36 |
| circuits-env (12/15) | src/world/scenery.js | reviewer12 Spa/Brands profiles/forest/stands only (shared w/ rev11 Monza) | 02:36 |
| circuits-env (12/15) | src/world/track.js | reviewer12 Spa/Brands kerb palette/sausage sections only (shared w/ rev11) | 02:36 |
| circuits-env (12/15) | src/world/skidmarks.js | reviewer12 skid visibility if needed | 02:36 |
| circuits-env (12/15) | src/world/particles.js | reviewer12 smoke/spray if needed | 02:36 |
| car-select (2/15) | src/ui/select.js | reviewer2 hero/renderHero/carRow/renderCars/filter-row + hero/list/swatch/tag/spec/graph CSS + showroom overlay (NOT track/setup sections rev3/4) | 02:37 |
| car-select (2/15) | src/data/cars.js | reviewer2 only if country/tags/livery fields added (data-only, append fields) | 02:37 |
| main-menu (1/15) | src/ui/menu.js | reviewer1 wordmark/red/gear/avatar/backdrop/media/stage-offset/selected-row/start-tiles | 02:37 |
| circuits-env (12/15) | src/world/scenery.js | reviewer12 pit-building side +1 (pit-lane side, all circuits; gap-shipped §0) + blimp profile gate | 02:52 |
| cockpit (9/15) | src/core/game.js | reviewer9 ONE line setCarClass at race build only (not rev4 sections) | 02:52 |
| race-setup (4/15 repl) | src/ui/select.js | setup rows only: AI strength/variation/aggression, grid type, penalties, quali minutes, grip, air temp + start() exact config (not hero/track) | 02:55 |
| race-setup (4/15 repl) | src/core/game.js | _normalizeConfig keep timeClock/weatherPreset/grip/ambient/penalties/gridType/qualiMinutes + _newScene env opts + same-car grid def only | 02:55 |
| race-setup (4/15 repl) | src/core/settings.js | lastConfig extras validation/defaults only | 02:55 |
| chase-car (10/15 repl) | src/world/carMesh.js + carMeshParts.js + src/core/cameras.js (non-cockpit) + cameraEffects.js | replacement reviewer10 exterior/wheels/lights/livery/chase-hood-bumper-tv | 02:56 |
| race-setup (4/15 repl) | src/ui/results.js | pause overlay only: bare vanilla list, drop Paused header + Settings/Photo footer (rev14 claim, untouched since 02:48) | 03:02 |
| race-setup (4/15 repl) | src/core/game.js | _showPauseFallback inventory/labels/tokens match primary pause only | 03:02 |
| hud-speedo (7/15 repl) | src/ui/hud.js | reviewer7 speedo strip n/12+MAP/FF/BB, arc/LED single-frac+hysteresis, steer-dot % (shared rev8 timing/flags, rev6 lights) | 02:56 |
| car-select (2/15) | src/ui/select.js | reviewer2 amendment: .sel-main column widths only (cars wider, tracks/setup narrower) so car list is visible at 720p (was h=0) | 03:01 |
