# Round2 T2-A1 — Settings verification

Claim: `src/ui/settingsScreen.js` CSS-only fix (below), claimed here per task
rules; T8 breadth also owns that file (their expansion landed 02:10 UTC,
file not hot when edited ~03:51 UTC). No git. All browser work via
`qa/reviewers/harness.mjs` flock, one browser at a time, 1280×720.
Drives: `drive.mjs`…`drive6.mjs` + `drive*.log` in this directory.
Navigation was real mouse clicks (`page.mouse.click` on hit-tested element
centres) throughout; `window.__webac` read only for state/persistence checks.

## Headline verdicts

- **Persistence round-trip: PASS in-browser** (first time; prior round was
  schema-only). Fresh defaults → real clicks: FOV 56→36, Master volume
  1→0.3, ABS Factory→Off, profile name typed `CosmicR2` → reload → reopen
  Settings: `localStorage` byte-identical (`lsEqual:true`),
  settings object identical, UI inputs read back 36 / 0.3 / `CosmicR2`,
  assists `absMode:"off"`, preset flipped to `"custom"`. (`drive5.log` PERSIST)
- **Breakage found + fixed:** stock red controls were being crushed by
  `ui.css` ID rules (`#ui-root select`, `#ui-root input[type=range]`) —
  dropdowns/checkboxes/Start Benchmark rendered dark, sliders full column
  width with value text overflowing into the label column
  (`01-video-display.png`). Also main-rail tile pitch: power tile collided
  with the "Options" title. Fix in `src/ui/settingsScreen.js` only:
  `#ui-root .ac-set …` specificity prefix on select/check/slider(+track/
  thumb pseudos)/key/redbtn/text/pressed-pill rules, rail `gap:2px →
  2.375vh` (recon tiles y16–88vh). Verified in
  `20-video-display-fixed.png` + computed styles (`selectBg/checkBg =
  rgb(192,0,0)`, slider width 113px = 8.85vw). `node --check` OK.
- **Console errors: none.** `ERRORS none`, `WARNINGS []` across the full
  tab tour (drive6); Esc closes Settings back to menu (`closed after Esc? true`).
- **Screenshots:** capture under host RAM contention (MemAvailable often
  68–250MiB) timed out at the 180s protocol limit for most tabs despite
  freezing the renderer loop/hiding canvas/killing animations (settings
  screen is opaque, so no visual change). Captured: menu, menu-after-
  Main-Menu-tile, Video>Display before fix, Video>Display after fix.
  Audio captured (`21-audio.png`, matches recon: circled icons, red
  sliders, exact values; minor: skid-onset row has no icon, panel h2
  heading). Controls/Profile/Assists/General shots timed out on every
  attempt (drive5+drive6) — see gap 1.
  Every tab was still real-clicked and its panel text/geometry/computed
  styles dumped (logs), so content verdicts below are measured, not guessed.

## Navigation note (menu regression risk, not settings)

CM home tiles (T9) overlay the old menu list; the hidden Settings button is
hit-testable at 545,518 but clicking it while home is active does nothing.
Working path: Main Menu tile → Settings. Settings mount can take >4s under
load, and the settings Back button text ("return to main menu") can be
mistaken for the Main Menu tile by text search. A human user path
(Main Menu → Settings) works.

## Per-tab verdicts vs recon (`recon/ui/settings-deep.md`, `audit-settings.md`)

Panel geometry exact recon: x442 w704 = 34.5–89.5% of 1280, top 22px.
Sub-rail Video/Audio/Controls/Profile/Realism/General (Realism extra vs
stock — assists have no Drive-setup host; known deviation). No horizontal
overflow in any panel dump.

- **Video** (63 rows across 4 sub-tabs, scrolls): Display/Effects/View/
  Reflections all present, verbatim AA/AF advisory, Start Benchmark,
  Resolution/Rendering Mode/Fullscreen/VSync/Framerate/AF 8x/MSAA 2x/
  World detail Medium (perf default; stock shot Maximum)/Shadow Ultra,
  plus T8 extras (Shadows, Render scale, Refresh rate, Fix resolution…).
  Effects 12 stock rows + Skidmarks/lifetime/Exposure. View FOV 56°,
  glance, G-force 1.4x×3, shake 1x, Units, overlap/time-gap/horizon/arms/
  wheel rows. Reflections mirror rows + extras. Deviations: per-row
  description lines (stock: none; T8 uses them to label
  Placeholder vs live honestly), many rows persisted-but-placeholder
  (labelled in UI), panel scrolls where stock fits.
- **Audio** (10 rows, fits panel exactly): 9 stock rows with exact recon
  defaults (Master 1→changed 0.3 in shot tour, Tyres 0.8, skid onset
  133%, Engine 1, Surfaces 0.9, Wind 0.5, Opponents 0.8, UI music 0.5,
  UI Sounds 0.7) + extra Mute row. Slider width/red check computed OK.
- **Controls** (83 rows): input-method pills (wheel/gamepad/keyboard),
  Main/Shifters/Secondary/Advanced all real clickable panels. Main:
  WASD/E/Q/Shift/Space/arrows-look/L/H + extra Change Camera/Reset/Pause/
  Photo (stock defaults are arrows + X/Z — known deviation). Secondary:
  all 18 stock rows (Pit Limiter…MGU-H −). Advanced: keyboard/gamepad/
  mouse/FFB rows incl. gain/filter/damper/kerb/road/slip/ABS/invert.
  Missing vs recon chrome: configuration wizard, presets list, Detected
  Controllers axis/button grids, saved-config list.
- **Profile** (3 rows): Driver name / Nationality (15 options) / Team.
  Persisted (verified round-trip). No birthdate/race number (correctly
  not claimed as stock).
- **Assists/Realism** (16 rows, fits panel): presets Custom/Gamer/Racer/Pro,
  13 stock rows at Racer defaults (ABS/TC Factory, stability 50%, damage
  50%, fuel On, wear 1x, blankets On, slipstream 1x, penalties on, auto
  clutch/blip on, gearbox/ideal line off) + 3 multiplier extras outside
  the preset matrix. ABS slider discrete Off/Factory/On; manual change →
  preset Custom, persisted (verified round-trip).
- **General** (12 rows): Language (EN/DE/FR/IT/ES, placeholder), 8 UI
  Module toggles (placeholder), Show driver names, Ignore Windows display
  scaling, Reset All Settings. Red select/check computed styles OK.

## Remaining gaps

1. Tab screenshots for Controls/Profile/Assists/General: capture timed
   out (180s protocol) on every attempt in drive5+drive6 under RAM
   contention — content/geometry/computed styles verified via panel
   dumps, visuals for those four tabs not eyeballed. Re-shoot when
   MemAvailable is sustained >~400MiB.
2. Persisted-but-placeholder rows remain (labelled in UI): most Video
   effects/reflections, glance/G-force/shake, several audio buses,
   profile/general beyond persistence. Needs renderer/camera/audio owners.
3. Controls chrome (wizard/presets/detected/saved configs) absent;
   binding defaults WASD vs stock arrows/X/Z.
4. Description lines + Realism-in-Options + Mute row are deliberate
   deviations from stock; backdrop is gradient, not track photo.
5. Settings open can exceed 4s under load; hidden menu list under CM home
   tiles is click-dead (menu owner).
6. `quality:"low"` in persisted payload while World detail = Medium —
   check quality/worldDetail sync (settings owner).
7. Reload wedges if renderer loop was frozen first (drive4) — harness/
   perf interaction, not a user path; do not freeze before reload in drives.
