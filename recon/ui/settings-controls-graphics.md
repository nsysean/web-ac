# Assetto Corsa (2014, PC v1.16) — Settings / Controls / Graphics / Audio / Assists

Scope: original AC launcher (`Options`) + where it matters the de-facto replacement **Content Manager (CM)**. Not ACC/EVO (different menus; do not copy their rows). Reference images in `../images/ui/settings-*.jpg` (see `sources-settings-controls-graphics.json`). Failed fetch recorded: Technopat assists PNG returned HTTP 403, replaced with Rennsimulanten shot.

## 1. Layout / colours / typography / positions (from screenshots)

### Stock launcher — Options
- Full-screen dark scene: desaturated, heavily darkened track photo background (near-black blue-grey `#141a1e`-ish vignette), no window chrome. Content floats on a translucent black panel occupying right ~55% of screen (`settings-01/02/07/08`).
- Left rail (~18% x): AC logo top, vertical stack of large solid **red squares** (~90px at 1280w) with dark line-icons: Drive (wheel), Career (trophy), Replays (film), **Options (white gear, selected, slightly larger/offset right with a small red caret pointing right)**, Exit (power). Under/left of selected tile: huge white light sans **"Options"** (~48px) + tiny subtitle `Video | Sound | Controls | more`.
- Second sub-rail (~27% x, white icon + label, ~13px): **Video / Audio / Controls / Profile / General**, vertically spaced; selected item gets a short red underline bar behind icon. This is the settings IA.
- Panel rows: hairline separators, label right-of-control in white ~14px humanist sans (Segoe-like), control left-of-label. Controls are **red**: dropdowns = solid red rectangle, white text, white chevron at right; checkboxes = small red square, white tick when on, plain red (not empty) when off; sliders = thin black track, red filled portion, small white vertical thumb, value text (`8x`, `Maximum`, `56°`, `0.8`) immediately right of track. No rounded corners except panel (~6px) and advisory box.
- Video has 4 text tabs across panel top: **Display | Effects | View | Reflections**; active tab white on slightly lighter tab, inactive grey. Display opens with a boxed advisory paragraph (small white text on black) telling user to set GPU panel AA/AF to "let the application decide", then red **Start Benchmark** button + caption "Run benchmark with current settings".
- Audio panel: same rows but each prefixed with a white circled line-icon (speaker/tyre/engine/…), slider, numeric value, label.
- Assists/Realism is **not** in Options: it lives in Drive session setup, bottom panel, vertical `Realism` label, preset tabs on top (Custom/Gamer/Racer/Pro — screenshot German: Benutzerdef./Spieler/Rennfahrer/Profi), two-column toggles/sliders, red slider fills, white icon = off (annotated in `settings-06`).
- Controls screen is a different, denser full-screen layout (`settings-04`): charcoal `#222` panels, `Back / return to options menu` top-left with circled arrow, top-right `input method` segmented control (wheel/custom selected red, xbox 360 gamepad, keyboard/mouse), tabs Main Controls | Shifters | Secondary | **Advanced** (red pill). Left: Configuration Presets list (black box, red scrollbar) + `apply preset` arrow; bottom-left Detected Controllers with red axis bars and grids of red numbered button circles (pressed = white); bottom-right saved controller configurations + `enter name for configuration` field + delete/load/save icon buttons. Advanced tab: two columns — Force Feedback sliders left, Steering Settings + Pedal Settings (brake-gamma curve graph) right.

### Content Manager (what most players actually see)
- Dense desktop-app settings (`settings-03/05`): top bar `settings`, tabs CONTENT MANAGER | **ASSETTO CORSA** | CUSTOM SHADERS PATCH | APPS; left tree (APPS, APP WINDOWS, **VIDEO** selected with full-width red/magenta highlight bar, VIEW & UI, AUDIO, CONTROLS, MISCELLANEOUS, SYSTEM, PYTHON APPS, CHASE CAMERA, DAMAGE DISPLAYER, FANATEC, PRESETS PER MODE); two-column form, label left, dark-grey dropdown/slider right, tiny red `!` reset markers at row ends; bottom-right preset dropdown + Save preset / Share link / Benchmark buttons. Small ~12px grey-white text on near-black blurred background. Much more information-dense than stock; same underlying values.

## 2. Behaviour
- Launcher is separate from the sim: video/controls changes apply **when starting a race/session**, not live in the menu background (PCGamingWiki: "Settings only apply when starting a race"). F11 toggles launcher fullscreen/windowed; in-session F11 = virtual mirror. Alt+Enter also toggles fullscreen.
- No graphics quality preset in stock AC — every row set individually (KareKipi guide). CM adds named presets (save/share/benchmark) for video, audio, controls.
- Controls: pick input method first (Wheel/Custom, Xbox 360 gamepad, Keyboard/Mouse), optionally run **configuration wizard** (turn wheel lock-to-lock, press pedals; detects rotation), or apply a named preset (Default, Fanatec CSR/CSW variants, Logitech, Thrustmaster…), then bind axes/buttons by clicking a slot and pressing the input ("waiting for input"); save named configuration. `Combine with keyboard input` checkbox lets keyboard shortcuts coexist with wheel. Controllers do **not** navigate menus (mouse required).
- Assists preset tabs set all rows at once; touching any row switches to Custom. ABS/TC `Factory` = only if the real car has it; `On` forces it on any car; also adjustable live in-car (Ctrl+A / Ctrl+T, incl. levels on equipped cars).
- FOV also adjustable live: Ctrl+Numpad+/− (onboard), and per-car seat/FOV/pitch in the in-game Onboard Settings app (right-edge app bar). Per-car FFB gain: Numpad+/− while driving (remembered per car).
- Config persists in `Documents\Assetto Corsa\cfg\` (`video.ini`, `controls.ini`, `assists.ini`, `audio.ini`/`gameplay.ini`, `python.ini`); CM writes the same files.

## 3. Full options tables

### 3.1 Video > Display (`settings-01/02`)
| Option | Values |
|---|---|
| Resolution | dropdown of display modes (e.g. 1366×768, 1920×1080, 3440×1440 VR) |
| Rendering Mode | Single Screen / Triple Screen / Oculus Rift / OpenVR (SteamVR) |
| Fullscreen Rendering | checkbox |
| Vertical Sync | checkbox |
| Framerate limit | slider: Off, then FPS cap |
| Anisotropic Filtering | Off / 2x / 4x / 8x / 16x (screenshot 8x) |
| Anti-Aliasing Samples (MSAA) | Off / 2x / 4x / 8x (screenshot 2x / Off) |
| World detail | Minimum / Low / Medium / High / Maximum |
| Shadow Resolution | Low / Medium / High / Ultra (CM exposes px: 512²…4096²) |

### 3.2 Video > Effects
| Option | Values |
|---|---|
| Smoke generation | Off / Low / Medium / High / Maximum |
| Show smoke in mirrors | checkbox |
| Enable post-processing effects | checkbox (master; off disables rows below) |
| Effect preset (filter) | dropdown (Default, Photographic, Natural, Sepia, …/custom) |
| Overall effect quality | Low / Medium / High / Very High / Ultra |
| Glare quality | Off / Low / Medium / High / Very High |
| Depth of field quality | Off / Low / Medium / High / Very High (replay/photo mainly) |
| Color saturation | slider % (100% neutral; live Ctrl+Shift+Numpad+/−) |
| Motion Blur | Off / slider strength |
| Crepuscular rays (sunrays) | checkbox |
| Heat shimmering effects | checkbox |
| Fast Approximate Anti-Aliasing (FXAA) | checkbox |

### 3.3 Video > View (`settings-08`, values shown are that user's)
| Option | Values / shown |
|---|---|
| Field of View | slider, **vertical** degrees, range ~10–120° (PCGamingWiki); shown 56°; typical single-screen 40–60, correct-by-geometry often ~27–40 |
| Glancing left/right speed | slider |
| G-force effects | 3 sliders: Lateral / Vertical / Longitudinal (shown 1.4x each) |
| Camera shake at high speed | slider (shown 1x) |
| Units | dropdown km/h / mph (shown mph) |
| Allow in-game app overlapping | checkbox |
| Display time gap to opponents | checkbox (on) |
| Lock onboard camera to horizon | checkbox |
| Hide driver arms | checkbox |
| Lock virtual steering wheel | checkbox |
| Hide virtual steering wheel | checkbox |
| Virtual steering wheel rotation limit | slider degrees (shown 270°) |
Triple-screen rendering mode adds: screen width, bezel width, side-screen angle, distance to screen. CM View & UI additionally: driver-name display, virtual mirror, damage displayer, chase-camera params.

### 3.4 Video > Reflections (+ CM extras in `settings-03`)
| Option | Values |
|---|---|
| Mirror Resolution | e.g. 128×512 / 256×1024 / 512×2048 |
| High Quality Mirror Reflection | checkbox |
| Reflection resolution (car body cubemap) | 256² / 512² / 1024² / 2048² |
| Rendering frequency | One / Two / … / Six faces per frame (shown Six) |
| Rendering distance | slider, metres (shown 500 m) |
CM-only extras visible: custom resolution + Hz, fix-resolution-automatically, show-on-screen, Oculus pixels-per-display, skybox reflection %, mip LOD bias, max frame latency, allow unsupported DX10.

### 3.5 Audio (`settings-07`, values shown)
Sliders 0–1 (master/engine can read `1`), no output-device selector (uses Windows default), surround up to 7.1.
| Row | Shown |
|---|---|
| Master volume | 1 |
| Tyres | 0.8 |
| Tyre skid volume onset | 133% (threshold slider, >100% allowed) |
| Engine | 1 |
| Surfaces | 0.9 |
| Wind | 0.5 |
| Opponents | 0.8 |
| UI music and video cutscenes | 0.5 |
| UI Sounds | 0.7 |
Guidance commonly given: lower Engine, raise Tyres to hear slip; opponent/wind often 0.5–0.8.

### 3.6 Assists / Realism (Drive setup; presets Gamer / Racer / Pro / Custom)
| Option | Values |
|---|---|
| Automatic gearbox | on/off |
| Automatic clutch | on/off |
| Automatic throttle blip | on/off |
| Ideal racing line | on/off |
| Traction control | Off / Factory / On |
| ABS | Off / Factory / On |
| Stability control | Off / 5–100% slider (shown 50%) |
| Mechanical damage | Off / 10–100% (shown 100%) |
| Fuel consumption | Off / On (CM: multiplier 0–…×, shown 1x) |
| Tyre wear | Off / 1x / 2x / 3x (shown 1x) |
| Tyre blankets | Off / On (shown On; Pro preset = off) |
| Slipstream effect | 1x–5x (shown 1x) |
Preset character: Gamer = stability + forced ABS/TC + line + blankets, forgiving; Racer = intermediate; Pro = Factory ABS/TC, stability off, full damage/fuel/wear, blankets off. Any manual change → Custom.

### 3.7 Controls — structure
- Input methods: **Wheel / Custom**, **Xbox 360 gamepad**, **Keyboard / Mouse**. Tabs: Main Controls (steer/throttle/brake/clutch axes + gear up/down, handbrake, look left/right/back, horn, lights…), Shifters (H-pattern gears 1–7 + reverse), Secondary (pit limiter, ABS/TC up/down, brake bias, turbo, MGU modes, camera, etc.), Advanced (below).
- Gamepad tab adds: steering speed/filter/gamma, deadzone, rumble intensity, speed sensitivity.
- Keyboard tab adds 3 sliders: **Steering speed** (commonly 2.5), **Opposite lock speed** (4.0), **Return rate** (1.0), plus mouse-steering toggle + mouse speed (Ctrl+M live).

### 3.8 Controls > Advanced — wheel/FFB (`settings-04`; CM superset `settings-05`)
| Setting | Range / typical |
|---|---|
| FFB Gain | 0–100%+ (100% gear/belt, ~50% DD; shown 25% DD user, 100% CM) |
| Invert FFB | checkbox |
| Filter | 0% typical |
| Minimum Force | 0% DD / ~5% belt / ~8% gear |
| Kerb Effects | 0–100% (0–20% typical) |
| Road Effects | 0–100% (0% typical) |
| Slip Effects | 0–100% (0% typical) |
| ABS Effects | 0–100% (0–10% typical) |
| Enhanced Understeer Effect | checkbox (usually off) |
| Half FFB Update Rate | checkbox (usually off) |
| Steering Gamma / Filter / Speed Sensitivity | 1.00 / 0.00 / 0.00 for wheel |
| Brake Gamma | slider + curve graph (1.00 linear) |
| Combine with keyboard input | checkbox |
CM extras: soft lock, centre boost gain/range + FFB post-processing, low-speed FFB reduction (threshold km/h, strength %), gyroscopic effect, damper gain/minimum, skip FFB steps, hardware lock.

### 3.9 Default keyboard bindings
Driving (Keyboard preset, remappable): ↑ throttle, ↓ brake, ←/→ steer, **X gear up, Z gear down**, Space handbrake (commonly; verify per preset), L headlights, H horn, Q glance left, W glance right. (WASD also works when bound; arrows are the stated default.)
Universal shortcuts (work with wheel too):

| Keys | Action | Keys | Action |
|---|---|---|---|
| Ctrl+A / Ctrl+Shift+A | ABS cycle fwd/back | F1 | cycle car cameras |
| Ctrl+T / Ctrl+Shift+T | TC cycle fwd/back | F2 | random/director cameras |
| Ctrl+G | auto gearbox | F3 | track cameras |
| Ctrl+I | ideal line | F5 | pivot/orbit camera |
| Ctrl+M | mouse steering | F6 | onboard cameras |
| Ctrl+C | AI driver | F8 | screenshot |
| Ctrl+O | restart session | F9 | bottom leaderboard |
| Ctrl+R / Ctrl+S | replay / slow-mo | F11 | virtual mirror (menu: fullscreen) |
| Ctrl+H | hide apps | Ctrl+Numpad+/− | onboard FOV |
| Ctrl+L | driver names | Numpad+/− | per-car FFB gain |
| Ctrl+Q / Ctrl+J | damage display | PgUp/PgDn | exposure |
| Ctrl+U | next app desktop | Ctrl+Shift+Numpad+/− | saturation |
| 1–0 | turbo boost 10–100% | Home | console |
| Ctrl+1/2/3/4 | MGU-K recovery/delivery, MGU-H, engine brake | Ctrl+Space | VR recenter |
| Tab | leaderboard | Esc | session menu |

### 3.10 Profile / General
- Profile: driver name, nationality/flag, team, birthdate etc. shown online/in replays.
- General: language, **UI Modules** checkbox list of detected Python apps (enable → available in right-edge app bar next session), replay quality/length-type options. CM equivalents: Settings > Assetto Corsa > Apps / Miscellaneous / System; driver identity under Settings > Content Manager > Drive.

## 4. Sources
- PCGamingWiki, Assetto Corsa (FOV 10–120°, AF/AA steps, apply-on-session-start, cfg path, OpenVR path): https://www.pcgamingwiki.com/wiki/Assetto_Corsa
- SOLOX keyboard controls + assists + keyboard sliders: https://solox.gg/assetto-corsa-keyboard-controls/
- KeyBindr default bindings: https://keybindr.app/templates/assetto-corsa
- DefKey shortcuts: https://defkey.com/assetto-corsa-shortcuts?pdf=True&modifiedDate=20250129T115247
- KareKipi RTX 4070 settings (full Video row list, no preset): https://karekipi.com/en/game/assetto-corsa/rtx-4070
- GTPlanet "Assetto Corsa: What to Expect" (realism presets/rows): https://www.gtplanet.net/forum/threads/assetto-corsa-what-to-expect.348416/
- SOLOX FFB settings (Advanced tab location/values): https://solox.gg/assetto-corsa-wheel-ffb-settings/
- SimRev FFB guide (CM extras, per-car FFB): https://simrev.com/news/assetto-corsa-force-feedback-settings-guide-2026
- VideoDB transcript of PC Getting Started guide (Options IA, Video 4 tabs, audio, wizard): https://videodb.org/assetto-corsa-pc-getting-started-guide-including-content-manager-sim-racing-system-the-crew-chief/759TcHZCBww
- FOV calculator (vertical FOV, triple-screen fields): https://fov-calculator.bloggingroyale.com/assetto-corsa/
- CrashMods UI Modules path: https://crashmods.com/guides/assetto-corsa-python-lua-apps/
- Screenshots: see `sources-settings-controls-graphics.json`.

## Replicate in WEB-AC:
- One `Options` screen, stock-launcher look: dark blurred track backdrop, left red-square icon rail (Drive/Career/Replays/Options-gear/Exit), "Options / Video | Sound | Controls | more" title, sub-rail Video/Audio/Controls/Profile/General with red underline on active; right translucent-black panel, hairline rows, red dropdowns/checkboxes, red-fill sliders with white thumb + value text right of track, white ~14px sans labels right of controls. Sharp corners, no gradients except backdrop vignette.
- Video tabs Display/Effects/View/Reflections with exactly the rows/values in §3.1–3.4 mapped to WebGL: resolution+fullscreen, vsync→rAF cap, framerate limit, AF 0/2/4/8/16, MSAA 0/2/4/8, world detail (LOD/object density), shadow res (512–4096), smoke, post FX master+preset+quality/glare/DOF/saturation/motion-blur/sunrays/heat/FXAA, mirror res+quality, reflection res/frequency/distance; Start Benchmark button (run a timed scene, show avg FPS). Changes apply on session start; show "applies next session" hint instead of live-applying.
- View tab: vertical FOV slider 10–120° (default ~54, live Ctrl+/−), glance speed, G-force lateral/vertical/longitudinal, camera shake, units km/h|mph, app-overlap, time-gap, lock-to-horizon, hide arms, lock/hide virtual wheel + rotation limit. Persist all settings (localStorage) mirroring cfg files.
- Audio tab: circled-icon rows Master/Tyres/Tyre-skid-onset(>100%)/Engine/Surfaces/Wind/Opponents/UI-music/UI-sounds, 0–1 sliders with numeric readout, wired to WebAudio gain nodes; no device picker.
- Assists panel inside race setup (not Options): preset tabs Gamer/Racer/Pro/Custom (manual change → Custom), toggles auto-gearbox/clutch/blip/ideal-line/tyre-blankets, Off/Factory/On for ABS+TC, sliders stability 0–100%, damage 0–100%, fuel, tyre wear 0–3x, slipstream 1–5x; live Ctrl+A/T/G/I toggles in-session.
- Controls screen: input-method segmented control (Wheel/Gamepad/Keyboard), tabs Main/Shifters/Secondary/Advanced, click-to-bind slots with "waiting for input", detected-device axis bars + button grid (Gamepad API), preset list + save/load named configs, configuration wizard; Advanced FFB sliders (gain/filter/min-force/kerb/road/slip/ABS, enhanced-understeer, half-rate) driving Gamepad haptics/wheel FFB where available, steering gamma/filter/speed-sensitivity, brake-gamma curve; keyboard tab with steering-speed/opposite-lock/return-rate sliders + mouse steering.
- Ship default bindings exactly as §3.9 (arrows+X/Z driving, full Ctrl/F-key shortcut layer) and make every driving/secondary action remappable; keep F11 context split (menu fullscreen vs in-session mirror).
- Optionally offer a CM-style dense settings mode later (left tree, two-column form, presets save/share) — but stock red-rail launcher is the primary identity to replicate first.
