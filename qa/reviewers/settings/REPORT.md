# Reviewer 5/15 — Settings screens

Status: HOLD (coordinator merge, 03:31 HKT). No src edits made yet.
Claims filed in `qa/reviewers/CLAIMS.md` 02:28: `src/ui/settingsScreen.js`,
`src/core/settings.js`, `src/ui/ui.css` (note: race-setup also claimed
`settings.js` lastConfig section; mobile/hud claimed `ui.css` sections —
my edits will avoid those sections; settings screen injects its own CSS
so `ui.css` likely untouched).

## Browser attempts (iter1, pre-fix baseline)
- `drive.mjs` written: real-click Settings from menu → every tab
  (Video Display/View, Audio, Controls incl. clicking Shifters/Secondary/
  Advanced, Realism presets Pro/Gamer + manual ABS→Custom, General),
  FOV + master-volume slider mouse clicks, rebind Throttle→ArrowUp,
  reload in same context, compare localStorage `webac.settings.v1` +
  `__webac.settings`, Esc back. Shots `iter<N>-*.png`.
- Attempt 1: flock queue >10 min, killed by my own `timeout 600`.
- Attempt 2: queued ~16 min, killed by runtime restart (no shots).
- Attempt 3: queued full 30 min → harness `browser lock timeout`.
- Attempt 4: queued ~8 min, killed on coordinator HOLD.
- **No settings screenshot yet; persistence verdict pending.** Other
  reviewers' sessions run 3–8 min each; flock is a 4 s race among ~15.

## Ranked mismatches (recon: settings-deep.md, settings-controls-graphics.md,
## audit-settings.md, physics/assists.md, FIDELITY top-30 #11/#12/#13/#25/#29)
1. HIGH Assists boolean ABS/TC; AC Off/Factory/On tri-state. Pro preset =
   all-off (GT3 loses factory aids). Missing rows: auto clutch, auto blip,
   ideal racing line, damage, fuel, tyre wear, blankets, slipstream,
   penalties (4 of 13 present). Default {abs,tc,autoGear on, stab 50%}
   matches no preset → opens Custom; AC/new-player default = Racer.
   Preset inconsistency: select.js Gamer stab 0.5/Racer 0.25 vs
   settingsScreen 1.0/0.5 (settingsScreen correct; select.js is
   race-setup/track-select claimed — flag, don't edit).
2. HIGH FOV default 70°, clamp 40–120; AC vertical, ~54–56°, 10–120 step 1.
   (THREE fov is vertical, so semantics match; numbers wrong.)
3. HIGH Controls: Shifters/Secondary/Advanced are inert `<span>`s;
   wheel/gamepad method buttons disabled — fake tabs. Missing binds:
   look L/R, headlights, horn, H-shifter gears 1–7+R, secondary
   (pit limiter/KERS/DRS/bias/turbo/ABS-TC levels). No Advanced
   (FFB/keyboard steering speed 1.75/opposite 2.5/return 1.8/mouse steer).
   Note input.js already honours top-level `steerRate`, `gamepadDeadzone`,
   `rumble`, `steerExpo`, `steerSensitivity` — Advanced sliders can be real.
4. MED Sub-rail Realism replaces Profile (AC: Video/Audio/Controls/
   Profile/General; assists live in Drive setup). Profile rows absent
   (driver name/nationality/team). General = 1 invented Reset row;
   missing Language, UI Modules, ignore display scaling.
5. MED Video: only Display|View tabs (Effects/Reflections missing);
   Display has invented Quality + session fields Time/Weather, zero stock
   rows (resolution/rendering mode/fullscreen/vsync/FPS limit/AF/MSAA/
   world detail/shadow res), advisory text invented vs AC verbatim.
   View missing glance speed, G-force ×3, camera shake, lock horizon,
   hide arms/wheel, wheel rotation limit; invented Default Camera/Show HUD.
6. MED Audio 2 of 9 rows (master+music); defaults 0.8/0.4 vs AC 1/0.5;
   step 0.01 vs 0.1 readout. game.js `_volume(kind)` already honours
   `engineVolume`/`sfxVolume`/`ambientVolume`/`musicVolume` — Engine/
   Tyres(sfx)/Wind(ambient) sliders can wire for real.
7. MED Geometry (audit, 1920×1080): panel x24.5–96.5% vs stock 34.5–89.5%;
   rail tiles 92px vs 144×135, selected offset 26px vs 102px; type ~70%
   stock (row label 14.5 vs 21px, tabs 23 vs 36, title 54 vs 72);
   row pitch 53 vs 67px; invented desc line per row, panel h2s, green
   "Saved ✓", footer claims immediate-apply (AC: session start).
   Colours are the strong part: #c00000/#bd0000/#3d4a52/#a8b0b5 exact.

## Fix plan on RESUME (iter1 shot first, then edit, iter2, iter3)
- Schema (additive, legacy keys kept): assists `absMode/tcMode`
  off|factory|on synced to booleans game.js reads, `autoClutch`,
  `autoBlip`, `idealLine`; default = Racer preset; fov 56 clamp 10–120;
  volume 1, musicVolume 0.5, +engineVolume 1/sfxVolume 0.8/
  ambientVolume 0.5; profile{name,nationality,team};
  general{language,ignoreDisplayScaling}; input options
  steerRate/gamepadDeadzone/rumble; extra bindings lookLeft/lookRight/
  headlights/horn/gear1..7/reverse (persisted; input wiring flagged).
- Screen: %-anchored geometry per audit correction block; drop descs/
  h2/Saved; Profile tab added (Realism kept — task area, deviation noted);
  tri-state ABS/TC discrete sliders + full preset matrix
  (Gamer on/on/stab100/autoGear+clutch+blip+line; Racer factory/factory/
  50; Pro factory/factory/0/no line); audio rows + step 0.1; verbatim
  advisory; Controls tabs become real panels (Shifters/Secondary binds,
  Advanced keyboard/gamepad sliders); General language + scaling rows.
- Verify each iter: screenshots all tabs, toggle→Custom, reload
  persistence equality, Esc/back, zero console errors.
