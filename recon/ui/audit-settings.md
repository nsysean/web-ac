# WEB-AC settings audit — vs `recon/ui/settings-deep.md` (stock AC v1.16)

Scope inspected: `src/ui/settingsScreen.js` (838 lines, self-injected `ac-set-*` CSS),
`src/ui/ui.css` (tokens only — it contains **no** settings-screen rules), `src/core/settings.js`
(510 lines). Layout % below are computed from the CSS at 1920×1080, not screenshots.
Verdict: chrome silhouette and red/black language are recognisable, but content coverage is
~15 of ~110 stock rows, two tabs are fake/inert, and the whole panel sits ~10% of screen
width too far left at ~70% of stock type size. The screen's own header admits the policy
("Only fields that exist in settings.js are exposed — no fake AC rows"); this audit ranks
what that policy costs in fidelity and what to add to the schema to pay it back.

## Ranked mismatches

### P0-1. Sub-rail: Profile replaced by Realism; General gutted
- Stock sub-rail: **Video / Audio / Controls / Profile / General** (recon §0). Current:
  Video / Audio / Controls / **Realism** / General (`settingsScreen.js` TABS). Assists are
  Drive session setup in AC, **not Options** (recon §4) — so the 4th slot is both a missing
  Profile screen and a misplaced Assists panel.
- Profile rows missing entirely: Driver name, Nationality, Team (+ Birthdate/Race number
  [U], do not add as stock).
- General has 1 invented row (Reset Everything). Missing: Language dropdown, UI Modules
  checkbox list (Python apps → `python.ini`), Ignore Windows display scaling.
- Correction: restore Profile slot; move Realism/assists to race setup (keep component,
  re-host); General = Language + UI Modules + Ignore scaling, Reset demoted below hairline.

### P0-2. Video: 2 of 4 tabs; Display has zero stock rows
- Tabs present: Display | View. **Missing tabs: Effects, Reflections** (17 rows, below).
- Display present: Quality (invented — stock has **no quality preset**), Time of Day,
  Weather (both session-setup fields, duplicated in `lastConfig`). Advisory box text is
  invented; stock verbatim AA/AF advisory (recon §1.1) is absent.
- Display missing (10): Start Benchmark (+ caption "Run benchmark with current settings"),
  Resolution, Rendering Mode (Single/Triple/Oculus Rift/OpenVR), Fullscreen Rendering ✓,
  Vertical Sync, Framerate limit, Anisotropic Filtering (Off/2/4/8/16x), Anti-Aliasing
  Samples (Off/2/4/8x), World detail (Minimum…Maximum), Shadow Resolution (Low…Ultra).
- View present: Field of View, Units (+ invented Default Camera, Show HUD).
  Missing (13): Glancing left/right speed; G-force Lateral/Vertical/Longitudinal;
  Camera shake at high speed; Allow in-game app overlapping; Display time gap to opponents;
  Lock onboard camera to horizon; Hide driver arms; Lock virtual steering wheel;
  Hide virtual steering wheel; Virtual steering wheel rotation limit; triple-screen
  numerics (width/bezel/angle/distance); per-car Onboard Settings (seat XYZ/FOV/pitch).
- Effects missing (12): Smoke generation, Show smoke in mirrors, Enable post-processing
  effects (master, greys below), Effect preset, Overall effect quality, Glare quality,
  Depth of field quality, Color saturation, Motion Blur, Crepuscular rays,
  Heat shimmering effects, Fast Approximate Anti-Aliasing.
- Reflections missing (5): Mirror Resolution (128×512/256×1024/512×2048), High Quality
  Mirror Reflection, Reflection resolution (256²…2048²), Rendering frequency (One…Six
  faces per frame), Rendering distance (m).

### P0-3. Controls: three of four tabs are inert decoration; chrome missing
- `Shifters | Secondary | Advanced` are plain `<span>`s — visible, unclickable, no panels.
  `wheel / custom` and `xbox 360 gamepad` input-method buttons are `disabled`. Fake tabs
  are worse than absent ones: either build them or hide until built.
- Chrome missing: `Back / return to options menu` top-left (current: bottom-left
  "return to main menu" — wrong corner, wrong caption), Start configuration wizard,
  Configuration Presets list + apply-preset arrow, Detected Controllers (axis bars 1–8,
  button circles 1–36, pressed=white), saved controller configurations list +
  "enter name for configuration" + delete/load/save buttons.
- Main Controls: present Throttle/Brake/Gear Up/Gear Down/Clutch/Handbrake/Look Back.
  Missing: Steering (single axis; current splits Steer Left/Right keys), Look Left,
  Look Right, Headlights, Horn. Invented extras: Change Camera, Reset Car, Pause,
  Photo Mode (stock: unrebindable shortcuts F1/Ctrl+O/Esc/F8-screenshot, recon §3.7).
- Shifters missing (8): Gear 1–7, Reverse. Secondary missing (21): Pit Limiter, KERS,
  DRS, Handbrake (axis), Brake Balance Front/Rear, Turbo +/−, ABS +/−, TC +/−,
  Engine Brake +/−, MGU-K Recovery +/−, MGU-K Delivery +/−, MGU-H +/−.
- Advanced (wheel) missing (15): FFB invert, Gain, Filter, Minimum Force, Kerb/Road/
  Slip/ABS Effects, Enhanced Understeer, Half FFB Update Rate, Steering Gamma/Filter/
  Speed Sensitivity, Brake Gamma (+curve graph), Combine with keyboard input.
- Gamepad missing (6): Speed Sensitivity, Steering Speed/Gamma/Filter/Deadzone, Rumble.
  Keyboard/Mouse missing (6): Steering speed, Opposite lock speed, Return rate,
  Mouse steering, Mouse speed, Mouse accelerator/brake (cfg-only).

### P0-4. Audio: 2 of 9 rows
Present: Master volume, UI music and video cutscenes. Missing (7): Tyres,
Tyre skid volume onset (%), Engine, Surfaces, Wind, Opponents, UI Sounds.

### P1-5. Assists/Realism: 4 of 13 rows, wrong types, wrong preset matrix
- Present: Automatic gearbox, ABS, Traction control, Stability control.
  Missing: Automatic clutch, Automatic throttle blip, Ideal racing line,
  Mechanical damage, Fuel consumption, Tyre wear, Tyre blankets, Slipstream effect,
  Penalties. No vertical `Realism` label, no icon-toggle two-column top block
  (white icon=OFF / red=ON) — current uses red checkboxes + explanatory note paragraph.
- ABS/TC are booleans; stock is discrete **Off/Factory/On** (Factory = only if the real
  car has it). Boolean cannot express the Racer/Pro presets.
- Preset matrix wrong vs recon §4 proposal: Racer ABS/TC `true` (should be Factory),
  Pro ABS/TC `false` (should be Factory; code comment admits approximation),
  Gamer stability 100% ✓, Racer 50% ✓, Pro 0% ✓. Default settings
  {abs,tc,autoGear=true, stability 0.5} match **no** preset → screen opens on Custom;
  stock shot shows a named preset state. Manual-edit→Custom behaviour itself is correct.

### P1-6. Wrong ranges / defaults / labels (present rows)
| Row | Current | Stock (recon) | Fix |
|---|---|---|---|
| Field of View | default **70°**, range **40–120** (`settings.js` clamp + `ensureSettings`) | vertical °, **10–120 step 1**, shot 56°, stock ~54° [U] | default 54, clamp 10–120. Note: THREE `PerspectiveCamera.fov` is vertical, so semantics already match — only numbers wrong. 70° vertical ≈ 102° horizontal @16:9, far wider than AC |
| Master volume | 0.8 | 1 [S] | 1.0 |
| UI music… | 0.4 | 0.5 [S] | 0.5 |
| Audio sliders | step 0.01, readout trims (`0.8`, `1`) | 0–1 step **0.1** readout | step 0.1 (keep float storage) |
| Units | default km/h | shot mph [S], km/h [U] | keep km/h, label exact ✓ (only exact label match in View besides FOV) |
| Quality | Low/Medium/High/Ultra, default High | no such row; World detail Maximum [S], Shadow Ultra [S] | split into the two stock discrete sliders; map to engine internally |
| Stability | 0–1 step 0.05, `Off`/`50%`, default 50% | Off, 5–100% step 5 [S 50%] | ✓ correct — keep |
| Bindings | W/S/A/D, E/Q gears, Shift clutch, B look-back, C camera, R reset, F8 photo | ↑/↓/←/→, **X** gear up, **Z** gear down, Space handbrake [U], L lights, H horn, Q/W glance [U] | stock defaults; Q currently Gear Down collides with stock glance-left |
| Labels | every row has invented desc line ("Rain reduces grip" etc.); panel `<h2>`s Audio/Realism/General; "Defaults"/"Reset Everything" rows; green `Saved ✓` | label only, no descs, no h2 (tabs carry context), no saved indicator | drop descs/h2/Saved, or keep descs only where stock has caption (Benchmark) |
| Behaviour | footer "changes save automatically and apply **immediately**", live `applySettings` | apply on **session start**, persist cfg ini files; controllers don't navigate menus | keep instant-apply for web usability but footer must not claim AC behaviour; ideally stage video changes to next session |

### P1-7. Layout geometry (% of 1920×1080; stock → current)
| Element | Stock | Current (computed) | Delta |
|---|---|---|---|
| Panel | x 34.5–89.5 (55% w), y 3–87, r≈9px | x **24.5–96.5 (72% w)**, y 2.5–~94, r 6px | 10% too far left, 17% too wide, too tall |
| Sub-rail | x 26.5–32.5, pitch 12.5% | x ~19–24.5 (104px), pitch ~9.5% | squeezed against panel |
| Main rail tiles | 144×135px (7.5×12.5%), y 16–88, sel. offset +5.3% x (102px) | 92×92px (4.8×8.5%), y ~13.5–57, offset 26px (1.35%) | tiles 36% too small; rail ends mid-screen |
| AC logo | ~165×95px, x 11.5–20, y 7–16 | "AC" 34px text, centred in 300px column | ~1/3 stock size |
| "Options" title | ~72px, x 3.8, y 62–70; subtitle 16px | clamp max **54px**, x 3.5, y ~60; subtitle 12px | position ✓, size 75% |
| Video tabs | ~36px, pitch 15.5% | max 23px, gap 58px (pitch ~7%) | 64% size |
| Row pitch | 67px (6.2%), hairline `#ffffff22` | ~53px (4.9%), hairline white 13% | rows too dense; desc lines eat the pitch |
| Control column | dropdown x 41.7–56.3 (280×40), label x 59.5 | control x ~27.3–42.9 (300×~34), label x ~44.3 | whole row block ~15% left of stock |
| Checkbox | 30×30 at x 54.7–56.3 | 27×27, `margin-left:auto` → x ~41.5 | wrong anchor (right edge of control col, not fixed x) |
| Slider | track 170×7, thumb 6×24, value 19px at x 52–58 | track ~234×7, thumb 6×23 ✓, value 14.5px | track 38% too long |
| Row label | ~21px | 14.5px (+11.5px desc) | 69% size |
| Dropdown text | ~20px, pad-left 12 | 15px, pad-left 12 ✓ | |
| Audio icon | ~48px circled | 40px circled | 83% |
| Advisory box | 780×85, r9, 18px/1.35, x 41.5–82 | max-w 780 ✓ centred in wider panel, r6, 14.5px/1.45 | width ✓ by accident |
| Sub-rail item | icon 36 + label 20, slate bar, sel. bar `#c00000` full width | icon 32, label 13.5, bar 11px strip ~72px wide | label 68%; selected state is a strip, not full bar |

Root cause: fixed px sizes inside a fluid flex row (300px left + 104px sub + flex panel,
3.5vw padding) instead of stock's %-anchored columns. At 1080p everything renders at
roughly 0.7× stock scale and drifts left; at other resolutions the drift changes sign.

### P2-8. Colour / font tokens
- Correct/exact: red `#c00000` (sampled `#c00004`), slider fill `#bd0000`, unfilled
  `#000`, slate `#3d4a52`, inactive tab `#a8b0b5`, panel `rgba(10,12,14,.72)`,
  checkbox red-filled both states with white ✓ only when on, square corners,
  key-slot charcoal `#222528`. This is the strongest part of the screen.
- Wrong: backdrop is a radial gradient `#2b3034→#0a0e12`, stock is a darkened track
  photo vignette `#141a1e–#2b3034` (no photo asset — acceptable, but gradient centre
  50%/38% reads as spotlight, not vignette); `Saved ✓` green `#7ee787` has no stock
  counterpart; listening key pulses red (stock: `waiting for input` text, no pulse).
- Token drift vs `ui.css`: settings hardcodes `#c00000` while `--ac-red:#C4000B`,
  hover `#E30613` unused here (hover is `brightness(1.2)`); font stack
  `"Segoe UI",system-ui,-apple-system` vs `--ac-font` which adds Frutiger/Myriad Pro/
  Helvetica Neue/Arial. Settings screen ignores `ui.css` entirely (own injected style,
  removed on unmount) — two sources of truth for red/font.
- Type weights: title/tabs 300 ✓ light sans; row labels 400 at 14.5px vs stock ~21px
  humanist — fix size before weight.

### P2-9. Schema (`src/core/settings.js`) — structural gaps
- Flat shape `{assists{abs,tc,autoGear,stability}, camera, fov, volume, musicVolume,
  quality, timeOfDay, weather, units, showHud, bindings{13}, lastConfig}` vs recon
  nested `video{display,effects,view,reflections}/audio{9}/controls{…}/assists{13}/
  profile/general`. `validateSettings` **drops unknown keys**, so any UI row added
  without a schema field silently fails to persist — schema must land first.
- Defaults duplicated three times: `DEFAULT_SETTINGS`, `settingsScreen.ensureSettings`,
  `DEFAULT_BINDINGS` — drift risk already visible (fov 70 in two places, game.js
  fallback 62 in a third).
- Single key `webac.settings.v1` vs stock per-domain cfg files; fine for web, but
  mirror domains inside the object so export/reset per tab is possible.
- Non-settings fields in settings: `timeOfDay/weather` duplicate `lastConfig`
  (which already carries `timeClock/weatherPreset`); `camera/showHud` have no stock
  Options row (camera is F1-cycle, HUD is Ctrl+H / app desktops).

## Exact corrections (CSS, at 1920×1080 reference; scale with vw/vh)
```css
.ac-set{padding:0}                                  /* stock anchors are absolute % */
.ac-set-left{width:26.5vw}                          /* rail tiles x12.5–20%, title x3.8% */
.ac-set-tile{width:7.5vw;height:12.5vh}             /* 144×135 */
.ac-set-tile.sel{transform:translateX(5.3vw)}
.ac-set-opts h1{font-size:3.75vw}                   /* 72px */ .ac-set-opts p{font-size:16px}
.ac-set-sub{width:6vw;padding:0}                    /* x26.5–32.5, pitch 12.5vh per item */
.ac-set-subtab span{font-size:20px} .ac-set-subtab svg{width:36px;height:36px}
.ac-set-panelwrap{position:absolute;left:34.5vw;width:55vw;top:3vh;height:84vh}
.ac-set-panel{border-radius:9px}
.ac-set-toptabs button{font-size:36px}              /* pitch 15.5vw */
.ac-set-row{min-height:6.2vh;grid-template-columns:14.6vw 1fr} /* 67px pitch, 280px ctl */
.ac-set-name{font-size:21px} .ac-set-desc{display:none}
.ac-set-select{height:40px;font-size:20px}
.ac-set-check{width:30px;height:30px;margin-left:0} /* anchor x54.7% via column, not auto */
.ac-set-slider{flex:none;width:170px} .ac-set-val{font-size:19px}
.ac-set-iconcirc{width:48px;height:48px}
.ac-set-advisory{border-radius:9px;font-size:18px;line-height:1.35}
```
Keep: `#c00000/#bd0000/#3d4a52/#a8b0b5`, panel rgba, square corners, thumb 6×24.
Unify on `ui.css` tokens only after deciding `#c00000` (settings sample) vs `#C4000B`
(menu token) — do not silently swap.

## Settings schema diff (additive; keep old keys as aliases one release)
```diff
  assists: { abs: true, tc: true, autoGear: true, stability: 0.5 }
+   -> { preset:'Custom'|'Gamer'|'Racer'|'Pro', autoGearbox, autoClutch, autoBlip,
+        idealLine, tractionControl:'Off'|'Factory'|'On', abs:'Off'|'Factory'|'On',
+        stabilityPct:50, mechanicalDamagePct:100, fuelConsumption:true,
+        tyreWear:1, tyreBlankets:true, slipstream:1, penalties:true }
- fov: 70            + video.view.fovVertical: 54   // clamp 10..120 step 1
- volume: 0.8        + audio.master: 1              // + tyres .8, tyreSkidOnsetPct 133,
- musicVolume: 0.4   + audio.uiMusic: 0.5           //   engine 1, surfaces .9, wind .5,
+                                                    //   opponents .8, uiSounds .7 (0..1/.1)
- quality: 'high'    + video.display.{resolution,renderingMode,fullscreen:true,
+                        vsync:false,framerateLimit:null,anisotropic:8,msaa:2,
+                        worldDetail:'Maximum',shadowResolution:'Ultra'}
+                    + video.effects.{smoke:'Medium',smokeInMirrors:false,
+                        postProcessing:true,effectPreset:'Default',overallQuality:'High',
+                        glareQuality:'High',dofQuality:'Off',saturation:100,
+                        motionBlur:0,crepuscularRays:true,heatShimmering:false,fxaa:false}
+                    + video.view.{glanceSpeed,gForce{lateral:1.4,vertical:1.4,
+                        longitudinal:1.4},cameraShake:1,appOverlapping:false,
+                        timeGap:true,lockHorizon:false,hideArms:false,
+                        lockVirtualWheel:false,hideVirtualWheel:false,
+                        virtualWheelLimit:270}   // units stays, default 'kmh'
+                    + video.reflections.{mirrorResolution:'256x1024',
+                        highQualityMirror:true,reflectionResolution:512,
+                        renderingFrequency:6,renderingDistanceM:500}
  bindings: {13 keys, WASD defaults}
+   -> controls.{inputMethod:'keyboard', bindings{+lookLeft,lookRight,headlights,horn,
+        gear1..gear7,reverse,pitLimiter,kers,drs,brakeBalanceFront/Rear,turboUp/Down,
+        absUp/Down,tcUp/Down,engineBrakeUp/Down,mgukRecoveryUp/Down,
+        mgukDeliveryUp/Down,mguhUp/Down}, presets[], savedConfigs{}, activeConfig,
+        wheelAdvanced{ffbGainPct:100,invertFfb:false,ffbFilterPct:0,minimumForcePct:0,
+          kerbPct:0,roadPct:0,slipPct:0,absPct:0,enhancedUndersteer:false,
+          halfFfbRate:false,steerGamma:1,steerFilter:0,speedSensitivity:0,
+          brakeGamma:1,combineWithKeyboard:true},
+        gamepad{speedSensitivityPct,steeringSpeedPct,steeringGamma,steeringFilterPct,
+          steeringDeadzonePct,rumblePct},
+        keyboard{steeringSpeed:1.75,oppositeLockSpeed:2.5,returnRate:1.8,
+          mouseSteering:false,mouseSpeed:0.1}}
+ profile: { name:'', nationality:'', team:'' }
+ general: { language:'en', uiModules:{}, ignoreDisplayScaling:false }
  camera/showHud/timeOfDay/weather: keep persisted, remove from Options UI
  validateSettings: add per-domain validators (discrete enums, clamps above);
  delete ensureSettings/DEFAULT_BINDINGS duplication — import DEFAULT_SETTINGS.
```

## Fix order for build:
1. Schema first: nested domains + validators + defaults above (fov 54/10–120, audio
   1.0/0.5, ABS/TC tri-state); keep legacy keys as read-aliases; kill duplicated defaults.
2. Layout geometry: %-anchored columns/panel/type sizes per correction block (biggest
   visible fidelity win, no behaviour change).
3. Sub-rail: Profile back in slot 4, Realism re-hosted to race setup, General rows real.
4. Video: Display stock rows + verbatim advisory, drop Quality/Time/Weather rows;
   add Effects + Reflections tabs; complete View rows.
5. Audio: remaining 7 rows, step 0.1.
6. Controls: make Shifters/Secondary/Advanced real panels (or hide until then — never
   ship inert spans/disabled methods); presets/detected/saved-config chrome; stock
   binding defaults; Advanced/Gamepad/Keyboard sliders.
7. Assists: full 13 rows, icon toggles, Factory tri-state, correct preset matrix.
8. Polish: drop descs/h2/Saved-green/pulse, unify red/font tokens with `ui.css`,
   Start Benchmark wired to a timed scene, footer wording honest about apply timing.
