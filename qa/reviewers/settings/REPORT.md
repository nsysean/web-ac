# Reviewer 5/15 — Settings screens (Round 2)

Status: FIXES APPLIED + committed in coordinator snapshot `c4f3443`
(tests 51/51 locally). **Browser verification BLOCKED by flock starvation:
zero screenshots across iter1/2/3** (see below). Persistence verified at
schema level in Node, NOT yet in-browser. `drive2.mjs` is ready to run
the moment the queue drains: `node qa/reviewers/settings/drive2.mjs 4`.

Claims: `src/ui/settingsScreen.js`, `src/core/settings.js` (assists/schema,
not lastConfig), `qa/reviewers/settings/*` (CLAIMS.md 03:41 HKT R2).
`ui.css` untouched (screen injects own CSS).

## Browser attempts (all starved, no shots)
- iter1 (pre-fix baseline, old drive.mjs): queued 25 min → own timeout 124.
- iter2 (post-fix drive2.mjs): RAM gate (128–275 MiB avail) + flock queue
  30 min → harness `browser lock timeout`.
- iter3 (drive2.mjs): first attempt killed by runtime restart ~13 min in;
  requeue queued full 40 min → timeout 124. ~36 drive processes were
  queued on the one flock; the 4 s race is unfair to latecomers.
- Harness lock timeout has since been raised to 90 min (851670e).

## Fixes applied (ranked findings from Round 1 → now)
1. **Assists tri-state + Racer default** — `assists.absMode/tcMode`
   off|factory|on as discrete sliders, booleans `abs/tc` synced
   (`mode!=='off'`) for game.js/physics; legacy boolean-only saves and
   select.js's 4-field assists object derive mode from the bool.
   Default = Racer (Factory/Factory, manual gear, auto clutch/blip,
   stability 50%, damage 50%, no ideal line). Full 13-row panel:
   auto gearbox/clutch/blip, ideal line, TC, ABS, stability, fuel,
   damage, tyre wear, blankets, slipstream, penalties. Preset matrix
   Gamer (On/On, all auto, stab 100, damage 0, fuel off, wear 0) /
   Racer / Pro (Factory/Factory, autos off, stab 0, damage 100,
   blankets off); manual change → Custom (derived, verified in code).
   NOTE select.js preset inconsistency (Gamer stab 0.5/Racer 0.25) and
   its 4-field assists overwrite remain — race-setup claimed, not edited.
2. **FOV** — default 56°, clamp 10–120 step 1 (was 70°, 40–120).
3. **Controls real panels** — Main/Shifters/Secondary/Advanced are now
   buttons with panels (were inert spans); input-method buttons selectable
   (persisted `input.method`, were disabled). 44 unique bindings
   (look L/R, headlights, horn, gear 1–7+R, 18 secondary). Advanced
   sliders wire to input.js options: steerRate, steerSensitivity,
   steerExpo, gamepadDeadzone, rumble (+ mouse steering/speed persisted).
4. **Profile restored** — sub-rail Video/Audio/Controls/Profile/Realism/
   General (Realism extra, deviation noted: no Drive-setup host).
   Profile: driver name/nationality/team text+select, persisted.
   General: Language select, Ignore Windows display scaling, Reset.
   (UI Modules list not built — no Python apps in WEB-AC.)
5. **Video 4 tabs** — Display|Effects|View|Reflections. Display: verbatim
   AC advisory, Start Benchmark (real 2 s rAF FPS measure), Resolution,
   Rendering Mode, Fullscreen, VSync, Framerate limit, AF, AA Samples,
   World detail (drives persisted `quality`; default Medium to match
   coordinator perf default, AC shot shows Maximum), Shadow Resolution.
   Invented Quality/Time/Weather rows dropped. View: FOV, glance speed,
   G-force ×3 (1.4x), camera shake, Units, app overlapping, time gap,
   lock horizon, hide arms, lock/hide virtual wheel, wheel limit 270°.
   Default Camera/Show HUD rows dropped (keys still persisted).
   Effects (12 rows) + Reflections (5 rows) added.
6. **Audio 9 rows** — Master 1, Tyres 0.8, skid onset 133%, Engine 1,
   Surfaces 0.9, Wind 0.5, Opponents 0.8, UI music 0.5, UI Sounds 0.7;
   step/readout 0.1. Master/Engine/Tyres(sfx)/Wind(ambient)/music wired
   via game.js `_volume(kind)`.
7. **Geometry** — %-anchored per audit correction block: panel
   x34.5–89.5% w55vw top3vh, rail tiles 7.5vw×12.5vh selected offset
   5.3vw, title 3.75vw at x3.8vw, sub-rail 6vw, row pitch 6.2vh,
   control column 19vw, slider track 8.85vw, type ~1.1vw labels /
   1.6vw tabs. Desc lines, green "Saved ✓", immediate-apply footer
   claim removed. Colours unchanged (#c00000/#bd0000/#3d4a52/#a8b0b5).

Schema: additive only, legacy keys kept; `validateSettings` validates/
clamps all new domains (`video/profile/general/input`, volumes, assists);
`ensureSettings` now delegates to `validateSettings` (duplicated defaults
deleted). Unknown live keys (photoMode) preserved on open.

## Verification
- `node --check` both files OK.
- Tests: `node --test tests/{smoke,timing,physics,controls}.test.js`
  **51/51 pass** (twice, pre/post snapshot).
- Node persistence round-trip on real `settings.js`: save
  {fov:37, absMode:'off', profile Cosmic/Hong Kong/MarcoTheDog,
  throttle:'ArrowUp'} → load identical (`equal true`); legacy
  {fov:5, assists abs:false} → fov clamped 10, absMode 'off';
  44/44 binding defaults unique.
- **Persistence verdict: schema-level PASS, in-browser UNVERIFIED**
  (reload compare in drive2.mjs never got the flock). Geometry likewise
  unverified by screenshot — first drive2 run must eyeball
  iter4-video-display/audio/assists vs recon/ui/settings-deep-01..04.

## Persisted-but-not-consumed (honest list, needs other owners)
- `settings.video.*` except World detail→quality and FOV/Units:
  renderer does not read resolution/vsync/AF/MSAA/effects/reflections/
  glance/G-force/shake/horizon/arms/wheel rows yet.
- Assists autoClutch/autoBlip/idealLine/damage/fuel/tyreWear/blankets/
  slipstream/penalties + Factory-vs-On distinction: physics/game read
  only abs/tc/autoGear/stability booleans.
- Extra bindings (look/headlights/horn/gears/secondary) + mouse
  steering: input.js does not consume yet.
- Audio Surfaces/Opponents/UI Sounds/skid onset; Profile; General
  language/scaling: persisted only.
