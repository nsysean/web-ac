# Assetto Corsa (2014 PC v1.16) — Settings exhaustive enumeration (Wave2 deep)

Reference only. Stock launcher `Options` is primary; Content Manager (CM) is labelled superset, never conflated. ACC/EVO rows excluded.
Deepens `settings-controls-graphics.md`. Images `../images/ui/settings-deep-01..08*.jpg` (re-encoded q80 ≤1280w from wave-1 shots, sources in `sources-settings-deep.json`).
**Fail recorded:** no clean stock screenshots found this pass for Effects, Reflections, Profile, General, Controls Main/Shifters/Secondary, Gamepad, Keyboard tabs — those rows are text-source enumerated, marked †, layout inferred from Display/View/Audio panel geometry. Moved on per brief.

Confidence per default: **[S]** shown in screenshot (user value, not necessarily stock) · **[D]** stock/common default · **[U]** unverified — WEB-AC default proposed in schema, do not claim as Kunos default. Step = UI increment where known, else `cont.` (continuous slider, value stored float).

## 0. Layout measurements (% of 1920×1080, measured on 1280×720 shots, scaled ×1.5)

| Element | x % | y % | Size @1080p | Colour / font |
|---|---|---|---|---|
| Backdrop | 0–100 | 0–100 | full | darkened desaturated track photo, vignette `#141a1e`–`#2b3034` sampled |
| AC logo | 11.5–20 | 7–16 | ~165×95px | red/white italic |
| Main rail tiles (Drive/Career/Replays/Options/Exit) | 12.5–20.0 | 16–88, each ~12.5% h | ~144×135px, 2px gap | solid `#c00000` (sampled `#c00004`), dark `#5a0d10` line icon; selected tile offset +5.3% x, white icon, red caret right |
| "Options" title | 3.8–17.5 | 62–70 | ~72px light sans | `#ffffff`; subtitle `Video \| Sound \| Controls \| more` ~16px, y 70.5% |
| Sub-rail Video/Audio/Controls/Profile/General | 26.5–32.5 | 45–95, pitch ~12.5% | icon ~36px + label ~20px | white icon over slate bar `#3d4a52`; selected bar `#c00000` full width |
| Settings panel | 34.5–89.5 | 3–87 (Display) / 11–87 (Audio) | ~1056×905px, radius ~9px | translucent black, sampled `#1f2324`/`#1d2226` over photo (≈rgba(10,12,14,.72)) |
| Video tabs Display/Effects/View/Reflections | 36–83, pitch ~15.5% | 3–9 | ~36px light sans | active white on darker tab block; inactive `#a8b0b5` |
| Advisory box (Display) | 41.5–82 | 3–11 | ~780×85px, radius 9px | black 60%, white ~18px/1.35, 3 lines verbatim §1.1 |
| Row pitch | — | ~6.2% (67px) | hairline `#ffffff22` under each row | label x 59.5%, ~21px white humanist sans (Segoe UI-like) |
| Dropdown / Start Benchmark | 41.7–56.3 | row | ~280×40px, square corners | `#c00000`, white ~20px text left-pad 12px, white chevron right |
| Checkbox | 54.7–56.3 | row centre | ~30×30px square | `#c00000` filled both states; white ✓ only when on (off ≠ empty) |
| Slider | 41.7–50.5 track | row centre | track ~170×7px, thumb ~6×24px white vertical bar | filled `#bd0000`, unfilled `#000000`; value text x 52–58% right-aligned ~19px |
| Audio icon | 44.5–47 | row | ~48px white circled line-icon | slider shifted right vs Video |
| Controls screen | full, charcoal `#222528` panels | — | denser, ~19px labels | red `#c00000` selected tab/input-method pill; axis bars red, button circles red/white-pressed |
| Assists panel (Drive setup) | 40–72 | 52–92 | preset tabs ~24px, rows two-column | vertical `Realism` label; white icon = OFF, red = ON (annotated shot) |
| CM settings | left tree 0–11%, form 15–99% two-col | — | ~18px text @1080 | near-black, selected tree row magenta-red bar, dark-grey `#3a3a3a` controls, red `!` reset marks |

Behaviour: no quality preset stock; changes apply on session start, not live in menu; F11 launcher fullscreen / in-session virtual mirror; Alt+Enter fullscreen; persists `Documents\Assetto Corsa\cfg\{video,controls,assists,audio,gameplay,python}.ini`; controllers don't navigate menus (mouse required).

## 1. Video (tabs: Display | Effects | View | Reflections)

### 1.1 Display (`settings-deep-01/08`)
Advisory verbatim: "We advise you to check your video card control panel and set all anti-aliasing and anisotropic filtering settings to "let the application decide" or "use application settings" in order to not experience low framerates with Assetto Corsa. Use only the game's anti-aliasing and anisotropic filtering settings."
| # | Label (exact) | Type | Values / range / step | Default |
|---|---|---|---|---|
|1|Start Benchmark + caption "Run benchmark with current settings"|button|runs timed scene|—|
|2|Resolution|dropdown|OS display modes e.g. 1366×768[S], 1920×1080, 3440×1440[S VR]|native [D]|
|3|Rendering Mode|dropdown|Single Screen / Triple Screen / Oculus Rift / OpenVR|Single Screen [D]|
|4|Fullscreen Rendering|checkbox|on/off|on [S/D]|
|5|Vertical Sync|checkbox|on/off|off [S]|
|6|Framerate limit|slider|Off, then FPS cap cont. (CM numeric, e.g. 176 FPS [S-CM])|Off [S]|
|7|Anisotropic Filtering|slider (discrete)|Off/2x/4x/8x/16x|8x [S]|
|8|Anti-Aliasing Samples|slider (discrete)|Off/2x/4x/8x (MSAA)|2x [S], Off [S-VR]|
|9|World detail|slider (discrete)|Minimum/Low/Medium/High/Maximum|Maximum [S]|
|10|Shadow Resolution|slider (discrete)|Low/Medium/High/Ultra = CM 512²/1024²/2048²/4096²|Ultra [S], High [S-VR]|

### 1.2 Effects † (no shot; KareKipi row order)
| Label | Type | Values/range/step | Default |
|---|---|---|---|
|Smoke generation|slider discrete|Off/Low/Medium/High/Maximum|Medium [U]|
|Show smoke in mirrors|checkbox|on/off|off [U]|
|Enable post-processing effects|checkbox master|on/off; off greys rows below|on [U]|
|Effect preset|dropdown|Default/Photographic/Natural/Sepia/+ user ppfilters in `cfg\ppfilters`|Default [U]|
|Overall effect quality|slider discrete|Low/Medium/High/Very High/Ultra|High [U]|
|Glare quality|slider discrete|Off/Low/Medium/High/Very High|High [U]|
|Depth of field quality|slider discrete|Off/Low/Medium/High/Very High (replay/photo)|Off [U]|
|Color saturation|slider|% cont., 100% neutral; live Ctrl+Shift+Numpad+/−|100% [D] (CM 98% [S])|
|Motion Blur|slider|Off + strength cont. (CM: Off [S])|Off [U]|
|Crepuscular rays|checkbox|on/off (CM label: Sunrays)|on [U] (CM on [S])|
|Heat shimmering effects|checkbox|on/off (CM: Heat shimmering)|off [U] (CM on [S])|
|Fast Approximate Anti-Aliasing|checkbox|on/off (CM: FXAA)|off [U] (CM on [S])|

### 1.3 View (`settings-deep-02`)
| Label | Type | Values/range/step | Default |
|---|---|---|---|
|Field of View|slider|**vertical** °, 10–120°, step 1°; live Ctrl+Numpad+/−|56° [S]; stock ~54° [U]|
|Glancing left/right speed|slider|cont., no numeric readout in shot|mid [S/U]|
|G-force effects — Lateral|slider|x multiplier cont.|1.4x [S]|
|G-force effects — Vertical|slider|x cont.|1.4x [S]|
|G-force effects — Longitudinal|slider|x cont.|1.4x [S]|
|Camera shake at high speed|slider|x cont.|1x [S]|
|Units|dropdown|km/h / mph|mph [S]; km/h [U]|
|Allow in-game app overlapping|checkbox|on/off|off [S]|
|Display time gap to opponents|checkbox|on/off|on [S]|
|Lock onboard camera to horizon|checkbox|on/off|off [S]|
|Hide driver arms|checkbox|on/off|off [S]|
|Lock virtual steering wheel|checkbox|on/off|off [S]|
|Hide virtual steering wheel|checkbox|on/off|off [S]|
|Virtual steering wheel rotation limit|slider|° cont.|270° [S]|
|Triple-screen only (in-session Triple Screen app, FOV auto/greyed) †|numeric|screen width, bezel width, side-screen angle, distance to screen|— [U]|
|Onboard Settings app (in-session, per car)|sliders|seat X/Y/Z, FOV, pitch|per-car [D]|

### 1.4 Reflections † + CM (`settings-deep-06`)
| Label | Type | Values/range/step | Default |
|---|---|---|---|
|Mirror Resolution|dropdown/slider|128×512 / 256×1024 / 512×2048|256×1024 [S-CM]|
|High Quality Mirror Reflection|checkbox|on/off (CM: High quality)|on [S-CM]|
|Reflection resolution (CM; stock Reflections tab)|dropdown|256²/512²/1024²/2048²|512×512 [S-CM]|
|Rendering frequency|dropdown|One/Two/Three/Four/Five/Six faces per frame|Six faces per frame [S-CM]|
|Rendering distance|slider|metres cont.|500 m [S-CM]|

### 1.5 CM-only Video extras (`settings-deep-06`, exact labels)
Fullscreen ✓[S]; Resolution: Custom [S]; Fix resolution automatically ☐[S]; Custom resolution 1920×1080, 144 Hz [S] numeric; Vertical synchronization ✓[S]; Limit framerate ✓[S]; Framerate: 176 FPS slider[S]; Show on screen: Default dropdown (+NEW badge)[S]; Quality: MSAA 2x, Anisotropic filtering 16x, World details Maximum, Shadows resolution 1024×1024, Smoke generation Low, Show smoke in mirrors ✓ [all S]; Post-processing (partly cropped): Depth of field High, Motion blur Off, Saturation 98%, Heat shimmering ✓, Sunrays ✓, FXAA ✓ [S]; Mirrors: Mirror resolution 256×1024, High quality ✓[S]; Oculus: Pixels per display 1 slider[S]; System: Allow unsupported DirectX 10 (use on your own risk; doesn't work?) ☐[S], Skybox reflection 150% slider[S], Mip LOD bias 0 slider[S], Max. frame latency Auto slider[S]; footer preset dropdown "Horizon Shades" + Save preset / Share link / Benchmark buttons [S]. CM tree: APPS, APP WINDOWS, VIDEO, VIEW & UI, AUDIO, CONTROLS, MISCELLANEOUS, SYSTEM, PYTHON APPS, CHASE CAMERA, DAMAGE DISPLAYER, FANATEC, PRESETS PER MODE [S, order varies by version — cf. settings-deep-07 tree].

## 2. Audio (`settings-deep-03`) — all sliders 0–1 cont. step 0.1 readout, circled icon per row, no device selector (Windows default, up to 7.1)
| Label | Range | Default |
|---|---|---|
|Master volume|0–1|1 [S]|
|Tyres|0–1|0.8 [S]|
|Tyre skid volume onset|% threshold, >100% allowed|133% [S]|
|Engine|0–1|1 [S]|
|Surfaces|0–1|0.9 [S]|
|Wind|0–1|0.5 [S]|
|Opponents|0–1|0.8 [S]|
|UI music and video cutscenes|0–1|0.5 [S]|
|UI Sounds|0–1|0.7 [S]|

## 3. Controls
Chrome (`settings-deep-05`): `Back / return to options menu` top-left; `Start configuration wizard`; `input method` segmented: **wheel / custom** | **xbox 360 gamepad** | **keyboard / mouse** (selected red); tabs **Main Controls | Shifters | Secondary | Advanced** (selected red pill); left `Configuration Presets` list (Default, Fanatec CSR Wheel 900 + CS Pedals, Fanatec Porsche GT3 RS Wheel 900 + CS Pedals, Fanatec_CSW_V2_F1_Wheel_no_shifter, Fanatec_CSW_V2_F1_Wheel_shifter, Fanatec_CSW_V2_Porsche918_shifter2, Fanatec CSW V2 XB1 Wheel no shifter… [S]) + `apply preset` arrow; bottom-left `Detected Controllers` (axis bars 1–8 red, button circles 1–36 red, pressed white, `waiting for input` state); bottom-right `saved controller configurations` list + `enter name for configuration` text field + delete selected / load selected / save current icon buttons. Bind flow: click slot → press input → captured; axis slots show live bar + invert/min/max in CM.

### 3.1 Main Controls † (bindable slots, type=axis/button/key capture)
Steering (axis), Throttle (axis), Brake (axis), Clutch (axis), Gear Up, Gear Down, Handbrake, Look Left, Look Right, Look Back, Headlights, Horn. Default keyboard: ↑ throttle, ↓ brake, ←/→ steer, X gear up, Z gear down [D, verify per preset], Space handbrake [U], L headlights, H horn, Q glance left, W glance right [U].
### 3.2 Shifters †
Gear 1, Gear 2, Gear 3, Gear 4, Gear 5, Gear 6, Gear 7, Reverse (H-pattern buttons); Use H-shifter behaviour implied by binding [U].
### 3.3 Secondary † (configurable list, Steam keyboard guide)
Pit Limiter [U grouping], KERS activation, DRS activation, Handbrake (axis), Brake Balance Front, Brake Balance Rear, Turbo Pressure +, Turbo Pressure −, ABS Level +, ABS Level −, Traction Control Level +, Traction Control Level −, Engine Brake Level +, Engine Brake Level −, MGU-K Recovery Level +, MGU-K Recovery Level −, MGU-K Delivery Mode +, MGU-K Delivery Mode −, MGU-H Mode +, MGU-H Mode −. (CSP/CM adds wipers, indicators, hazards, flash lights — not stock.)
### 3.4 Advanced — wheel (`settings-deep-05`)
| Label | Type | Range/step | Default |
|---|---|---|---|
|Force Feedback: invert|checkbox|on/off|off [S]|
|Gain|slider|0–100%+ (CM to >100)|25% [S DD user]; 100% [S-CM/D gear-belt]|
|Filter|slider|0–100%|0% [S]|
|Minimum Force|slider|0–100% (CM 0.1% readout)|0% [S]|
|Kerb Effects|slider|0–100%|0% [S] (CM Kerb effect 40% [S])|
|Road Effects|slider|0–100%|0% [S] (CM 50% [S])|
|Slip Effects|slider|0–100%|0% [S] (CM 14% [S])|
|ABS Effects|slider|0–100%|0% [S] (CM 21% [S])|
|Enhanced Understeer Effect|checkbox|on/off|off [S] (CM on [S])|
|Half FFB Update Rate|checkbox|on/off|off [S]|
|Steering Settings: Gamma|slider|cont. (1.00 linear)|1.00 [S]|
|Steering Settings: Filter|slider|0.00–1.00 cont.|0.00 [S]|
|Steering Settings: Speed Sensitivity|slider|0.00–1.00 cont.|0.00 [S]|
|Pedal Settings: Brake Gamma (+curve graph)|slider|cont.|1.00 [S]|
|Combine with keyboard input|checkbox|on/off|on [S]|
CM FFB extras (`settings-deep-07`): Input method: Wheel; tabs AXIS/BUTTONS/SYSTEM/PATCH/FORCE FEEDBACK; Invert FFB ☐, Minimum force 0.0%, Soft lock ☐, Skip FFB steps 0, Hardware lock (experimental) + supported-controllers list; Post-processing: Center boost gain 0%, Center boost range 10%, Enable FFB post-processing ☐; Lower speeds FFB reduction: Low speed threshold 3 km/h, Low speed FFB strength 1%; Experimental: Unlock experimental options (be careful!) ☐, Gyroscopic effect ☐, Damper gain 100%, Minimum damper level 0% [all S].
### 3.5 Xbox 360 gamepad †
| Label | Range | Default |
|---|---|---|
|Speed Sensitivity|0–100%|20% cfg example [U]|
|Steering Speed|0–100%|20% cfg example [U]|
|Steering Gamma|1.0–3.0+ (CM %: 100%=1.0)|3.01 cfg example [U]|
|Steering Filter|0–100%|60% cfg example [U]|
|Steering Deadzone|0–100% (small effective)|10% cfg example [U]|
|Rumble Effects / Rumble intensity|0–100%|50% cfg example [U]|
Plus same Main/Secondary bind slots mapped to pad buttons/triggers.
### 3.6 Keyboard / Mouse †
| Label | Range/step | Default (cfg [KEYBOARD]) |
|---|---|---|
|Steering speed|cont.|1.75 [D cfg] (community 2.5)|
|Opposite lock speed (STEERING_OPPOSITE_DIRECTION_SPEED)|cont.|2.5 [D cfg] (community 4.0)|
|Return rate (STEER_RESET_SPEED)|cont.|1.8 [D cfg] (community 1.0)|
|Mouse steering (MOUSE_STEER)|checkbox; live Ctrl+M|off [D cfg]|
|Mouse speed (MOUSE_SPEED)|cont.|0.1 [D cfg]|
|Mouse accelerator/brake (MOUSE_ACCELERATOR_BRAKE) † cfg-only|on/off|off [D cfg]|
Cfg-only: MINIMUM_STEERING=0, STEER_GAIN=0.18, LOOKAHEAD_POINTS=6 [D cfg example].
### 3.7 Universal shortcuts (not rebindable in stock UI)
Ctrl+A/Shift+A ABS cycle, Ctrl+T/Shift+T TC, Ctrl+G auto gearbox, Ctrl+I ideal line, Ctrl+M mouse steering, Ctrl+C AI driver, Ctrl+O restart, Ctrl+R replay, Ctrl+S slow-mo, Ctrl+H hide apps, Ctrl+L driver names, Ctrl+Q/J damage, Ctrl+U next app desktop, Ctrl+1/2/3/4 MGU-K recovery/delivery, MGU-H, engine brake, 1–0 turbo 10–100%, F1 cameras, F2 director, F3 track cams, F5 orbit, F6 onboard cams, F8 screenshot, F9 leaderboard, F11 virtual mirror, Ctrl+Numpad+/− FOV, Numpad+/− per-car FFB, PgUp/PgDn exposure, Ctrl+Shift+Numpad+/− saturation, Home console, Ctrl+Space VR recenter, Tab leaderboard, Esc session menu.

## 4. Assists / Realism (Drive session setup, NOT Options; `settings-deep-04`)
Preset tabs: **Custom | Gamer | Racer | Pro** (shot DE: Benutzerdef./Spieler/Rennfahrer/Profi); any manual change → Custom. Two-column icon toggles top, red sliders below, value right of thumb.
| Label | Type | Values/range/step | Default / preset character |
|---|---|---|---|
|Automatic gearbox|icon toggle|on/off|Gamer on, Pro off [U exact]|
|Automatic clutch|icon toggle|on/off|on in shot as Automatische Kupplung [S]|
|Automatic throttle blip|icon toggle|on/off|label EN in DE shot [S]|
|Ideal racing line (Ideallinie)|icon toggle|on/off|off=white icon [S]|
|Traction control|slider discrete|Off/Factory/On|On [S]|
|ABS|slider discrete|Off/Factory/On|On [S]|
|Stability control|slider|Off, 5–100% step 5?|50% [S]|
|Mechanical damage|slider|Off, 10–100%|100% [S]|
|Fuel consumption|slider discrete|Off/On (CM multiplier ×)|On [S]|
|Tyre wear|slider discrete|Off/1x/2x/3x|1x [S]|
|Tyre blankets|slider discrete|Off/On|On [S]; Pro off|
|Slipstream effect|slider discrete|1x–5x|1x [S]|
|Penalties (session, adjacent)|toggle|on/off [GTPlanet]|on [U]|
Factory = only if real car fitted; On = forced any car; live Ctrl+A/T/G/I. Exact per-preset matrix [U] — not published in sources found; WEB-AC matrix proposed in schema.

## 5. Profile † (no shot)
| Label | Type | Values | Default |
|---|---|---|---|
|Driver name (Name/Surname in profile.ini [U])|text|free text, shown online/replays|Steam name [U]|
|Nationality|dropdown|country/flag list|— [U]|
|Team|text|free text|empty [U]|
|Birthdate †|date/text|[U — may be CM-only/absent stock]|—|
|Race number (CM Drive)|numeric|CM only [U stock]|—|

## 6. General † (no shot)
| Label | Type | Values | Default |
|---|---|---|---|
|Language|dropdown|EN/DE/FR/IT/ES… [U exact list]|OS/Steam [U]|
|UI Modules|checkbox list|every detected Python app in `apps\python`, tick=load next session, writes `cfg\python.ini`|stock apps subset [U]|
|Ignore Windows display scaling|checkbox|added v1.1.1 Options>General|off [U]|
|Replay quality/length|—|NOT verified stock AC (ACC feature) — do not replicate as stock|—|

## 7. Sources
See `sources-settings-deep.json`. Key: PCGamingWiki https://www.pcgamingwiki.com/wiki/Assetto_Corsa · KareKipi https://karekipi.com/en/game/assetto-corsa/rtx-4070 · GTPlanet https://www.gtplanet.net/forum/threads/assetto-corsa-what-to-expect.348416/ · Steam keyboard guide https://steamcommunity.com/sharedfiles/filedetails/?id=457373702 · SOLOX https://solox.gg/assetto-corsa-keyboard-controls/ · CrashMods https://crashmods.com/guides/assetto-corsa-python-lua-apps/ · OverTake 1.1.1 https://www.overtake.gg/threads/assetto-corsa-updated-to-version-1-1-1.102329/ · gamepad cfg example https://steamcommunity.com/app/244210/discussions/0/3821914054517683256/ · keyboard cfg defaults https://steamcommunity.com/app/244210/discussions/0/598198356196519088/

## Replicate in WEB-AC:
```ts
// Settings schema — stock labels/order exact; defaults = [S]/[D] where known else proposed [U]
type Discrete<T extends string> = T; // rendered as red discrete slider, thumb snaps
interface Settings {
  video: {
    display: { resolution: string /*native*/; renderingMode: 'Single Screen'|'Triple Screen'|'Oculus Rift'|'OpenVR';
      fullscreen: boolean /*true*/; vsync: boolean /*false*/; framerateLimit: number|null /*null=Off*/;
      anisotropic: 0|2|4|8|16 /*8*/; msaa: 0|2|4|8 /*2*/;
      worldDetail: Discrete<'Minimum'|'Low'|'Medium'|'High'|'Maximum'> /*Maximum*/;
      shadowResolution: Discrete<'Low'|'Medium'|'High'|'Ultra'> /*Ultra=4096*/ };
    effects: { smoke: Discrete<'Off'|'Low'|'Medium'|'High'|'Maximum'> /*Medium*/; smokeInMirrors: boolean;
      postProcessing: boolean /*true, master*/; effectPreset: string /*'Default'*/;
      overallQuality: Discrete<'Low'|'Medium'|'High'|'Very High'|'Ultra'>;
      glareQuality: Discrete<'Off'|'Low'|'Medium'|'High'|'Very High'>;
      dofQuality: Discrete<'Off'|'Low'|'Medium'|'High'|'Very High'> /*Off*/;
      saturation: number /*100 %*/; motionBlur: number /*0=Off*/;
      crepuscularRays: boolean; heatShimmering: boolean; fxaa: boolean };
    view: { fovVertical: number /*54, 10..120 step1*/; glanceSpeed: number;
      gForce: { lateral: number; vertical: number; longitudinal: number } /*1.4 each [S]*/;
      cameraShake: number /*1*/; units: 'km/h'|'mph';
      appOverlapping: boolean; timeGap: boolean /*true*/; lockHorizon: boolean;
      hideArms: boolean; lockVirtualWheel: boolean; hideVirtualWheel: boolean;
      virtualWheelLimit: number /*270 deg*/;
      triple?: { screenWidthCm: number; bezelCm: number; sideAngleDeg: number; distanceCm: number } };
    reflections: { mirrorResolution: '128x512'|'256x1024'|'512x2048';
      highQualityMirror: boolean; reflectionResolution: 256|512|1024|2048;
      renderingFrequency: 1|2|3|4|5|6 /*faces/frame*/; renderingDistanceM: number /*500*/ };
  };
  audio: { master: number; tyres: number; tyreSkidOnsetPct: number /*133*/; engine: number;
    surfaces: number; wind: number; opponents: number; uiMusic: number; uiSounds: number }; // 0..1 step .1
  controls: { inputMethod: 'wheel'|'xbox360'|'keyboard';
    bindings: Record<'steer'|'throttle'|'brake'|'clutch'|'gearUp'|'gearDown'|'handbrake'|'lookLeft'|'lookRight'|'lookBack'|'headlights'|'horn'
      |'gear1'|'gear2'|'gear3'|'gear4'|'gear5'|'gear6'|'gear7'|'reverse'
      |'pitLimiter'|'kers'|'drs'|'brakeBalanceFront'|'brakeBalanceRear'|'turboUp'|'turboDown'|'absUp'|'absDown'
      |'tcUp'|'tcDown'|'engineBrakeUp'|'engineBrakeDown'|'mgukRecoveryUp'|'mgukRecoveryDown'
      |'mgukDeliveryUp'|'mgukDeliveryDown'|'mguhUp'|'mguhDown', string|null>;
    presets: string[]; savedConfigs: Record<string, unknown>; activeConfig: string;
    wheelAdvanced: { ffbGainPct: number /*100*/; invertFfb: boolean; ffbFilterPct: number;
      minimumForcePct: number; kerbPct: number; roadPct: number; slipPct: number; absPct: number;
      enhancedUndersteer: boolean; halfFfbRate: boolean;
      steerGamma: number /*1*/; steerFilter: number /*0*/; speedSensitivity: number /*0*/;
      brakeGamma: number /*1, with curve graph*/; combineWithKeyboard: boolean /*true*/ };
    gamepad: { speedSensitivityPct: number; steeringSpeedPct: number; steeringGamma: number;
      steeringFilterPct: number; steeringDeadzonePct: number; rumblePct: number };
    keyboard: { steeringSpeed: number /*1.75*/; oppositeLockSpeed: number /*2.5*/;
      returnRate: number /*1.8*/; mouseSteering: boolean; mouseSpeed: number /*0.1*/ } };
  assists: { preset: 'Custom'|'Gamer'|'Racer'|'Pro'; // manual edit -> Custom
    autoGearbox: boolean; autoClutch: boolean; autoBlip: boolean; idealLine: boolean;
    tractionControl: 'Off'|'Factory'|'On'; abs: 'Off'|'Factory'|'On';
    stabilityPct: number /*0=Off else 5..100*/; mechanicalDamagePct: number /*0=Off else 10..100*/;
    fuelConsumption: boolean; tyreWear: 0|1|2|3; tyreBlankets: boolean; slipstream: 1|2|3|4|5;
    penalties: boolean };
  // proposed preset matrix [U]: Gamer{auto*,line,TC/ABS On,stability100,damage0,blanketsOn,fuelOff,wear0,slip1}
  // Racer{autoClutch/blip,TC/ABS Factory,stability50,damage50,blanketsOn,fuelOn,wear1,slip1}
  // Pro{all auto off,line off,TC/ABS Factory,stability0,damage100,blanketsOff,fuelOn,wear1,slip1}
  profile: { name: string; nationality: string; team: string };
  general: { language: string; uiModules: Record<string, boolean>; ignoreDisplayScaling: boolean };
}
// UI: red rail + sub-rail + translucent panel per §0; red #c00000 dropdowns/checkboxes/discrete sliders,
// white thumb, value right of track, hairline rows, sharp corners; apply on session start;
// persist localStorage keys mirroring video/controls/assists/audio/python cfg; Start Benchmark = timed scene avg FPS.
```
