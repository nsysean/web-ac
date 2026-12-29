# WEB-AC FIDELITY — master checklist (Wave 3 R6)

> Method (light, no browser/git/npm): read `recon/INDEX.md` + `recon/STATUS.md`,
> skimmed all 30 wave-2 `*-deep.md` files (ui/hud/cars/tracks/physics/modes ×5),
> inspected `src/` structure + module headers, `qa/`, `README.md`, `STATUS.md`,
> `QA.md`. **No screen was eyeballed and no test was run in this pass.**
> Anything not proven by a file cited here is **UNVERIFIED** — code headers
> claiming a fidelity pass are claims, not evidence. `qa/reviewers/` contains
> exactly one proof image (`harness-proof-menu.png`) + `harness.mjs`; there is
> no canonical screenshot set (`QA.md` §5) on disk.
>
> Severity = player-visible impact: **BLOCKER** (can't play / core promise
> false) · **HIGH** (obvious in first 5 min side-by-side with AC) ·
> **MED** (noticed in a session) · **LOW** (polish / niche).
> Tick a box only with evidence: screenshot pair vs recon reference, named
> test count, or a driven lap log (`QA.md` §0). "Module exists" ≠ ticked.

## Honest current state (one paragraph)

A complete skeleton exists and is integrated — menu → select → loading →
countdown → race ⇄ pause → results, plus replay/photo (`src/core/game.js`,
`STATUS.md`) — with 12 real-name cars (`src/data/cars.js`, `README.md`) and
3 real-length circuits (Monza/Spa/Brands Hatch Indy, `src/data/tracks.js`).
Module headers show serious recon-driven passes (launcher stage in
`src/ui/menu.js`, CM select in `src/ui/select.js`, ACC-style HUD in
`src/ui/hud.js`, vanilla pause/results in `src/ui/results.js`, per-class
cockpits in `src/world/cockpit.js`). But per `STATUS.md` (02:18 HKT) it was
**not verified playable or faithful**, tests were **33/38**, and Cosmic's
verdict was "its so ass right now". Whether tests/visuals have since improved
is **UNVERIFIED** from docs alone. Breadth is the structural gap: AC has
176 car versions / 45 layouts / 27 career series / 82+ special events /
28 stock HUD apps (`recon/INDEX.md`); WEB-AC has 12 / 3 / 0 / 0 / 5.

---

## TOP-30 FIX LIST (ranked by player-visible impact)

- [ ] **1. BLOCKER — Prove it drives.** One clean keyboard lap per track in a
  road car + a GT3, full 12-car grid race to results, zero console errors,
  screenshots of every screen vs recon (`QA.md` §1/§5, `STATUS.md` actions
  1–3). Until then every fidelity claim below is UNVERIFIED.
- [ ] **2. BLOCKER — Tests green, named.** `STATUS.md`: 33/38 at last run
  (ABS, barrier, roster, formatTime/Delta, LapTimer, AI steer were the 8 at
  30/38). Record current count; fix code-or-test with evidence.
- [ ] **3. BLOCKER — Fake Career entry.** `src/ui/menu.js` `MENU_ITEMS`:
  `Career` → `mode:'quali'` ("A series of race weekends"). AC career =
  27 series / 175 events, medal quotas + championship points, no money
  (`modes/career-enumerated-deep.md`). Either build a real ladder or remove/
  relabel the entry — a dead/fake menu item is worse than absence (`QA.md` §4).
- [ ] **4. HIGH — Missing modes are the menu.** No Drift, Time Attack, Drag,
  Special Events, Custom Championship, Online, Trackday anywhere in `src/`
  (only practice/timetrial/race/quali in `src/core/settings.js` `RACE_MODES`).
  AC Drive strip: Practice|Hotlap|Time Attack|Drift|Drag|Quick Race|Race
  Weekend|Championship|Online|Special Events (`ui/main-menu-deep.md` §3.4).
- [ ] **5. HIGH — No car setup screen at all.** No setup module in `src/ui/`.
  AC pit setup tabs (car-dependent): GEARS·TYRES·FUEL·ELECTRONICS·AERO·
  ALIGNMENT·DAMPERS·DRIVETRAIN·GENERIC·SUSPENSIONS·SUSPENSION ADV.·PITSTOP
  STRATEGY + Car Status readouts (`physics/setup-screens-deep.md` §1–3).
  This is half of AC's pit loop.
- [ ] **6. HIGH — No pit stops.** Pit lane/box are visual (`README.md`,
  `src/world/track.js`); no confirmed stop flow, quick-pit menu
  (PRESETS 1-2-3 / ADD LITERS / COMPOUND / PRESSURE LF-RR / REPAIR
  BODY-SUSPENSION-ENGINE, `hud/flags-penalties-pit-ers-deep.md` §3.1),
  limiter enforcement in play, or repair times (`physics/damage-fuel-ers-deep.md` §2).
- [ ] **7. HIGH — Track elevation missing/UNVERIFIED.** `src/world/track.js`
  spline samples are `{x,z,heading,curvature}` — no `y`. Spa has ~102 m relief,
  Eau Rouge→Raidillon climb +35→+75 m, Pouhon/Blanchimont commitment
  (`tracks/spa-corners-deep.md`); Brands Paddock Hill/Druids are elevation
  corners (`tracks/remaining-tracks-scenery-deep.md` §4). Flat Spa ≠ Spa.
- [ ] **8. HIGH — Roster breadth: 12 vs 176.** 85 base + 91 DLC versions
  (`cars/base-cars-road-deep.md` 51, `base-cars-race-deep.md` 38,
  `dlc-packs-deep.md` 91). WEB-AC: 6 road / 3 GT3 / 1 formula / 1 classic /
  1 drift (`README.md`). No Step/Stage variants, no Lotus-heavy base, no
  JDM/drift variety, GT3 grid is 3 cars. Add archetypes + variant chips
  (INDEX takeaway 9: 24–30 garage entries minimum).
- [ ] **9. HIGH — Track breadth: 3 vs 45 layouts.** 35 base + 10 DLC, 19 venues
  (`tracks/base-tracks-layouts-deep.md`). Missing even the other base
  staples (Imola, Mugello, Silverstone, Nürburgring GP, Laguna Seca,
  Zandvoort) and all fictional venues (Black Cat, Highlands, Drift, Drag).
  Nordschleife (20.832 km/73 corners, `tracks/nordschleife-sections-deep.md`)
  is AC's headline — absent.
- [ ] **10. HIGH — Geometry is scaled, not traced.** `src/data/tracks.js`
  header admits base shapes retained + uniformly scaled to real length;
  corner `progress` approximates real apex fractions. Monza/Spa corner
  radii, widths per corner, kerb/runoff stacks in
  `tracks/monza-corners-deep.md` / `spa-corners-deep.md` are therefore
  UNVERIFIED in the shipped spline. Spa width shipped 14 m vs AC-listed
  15 m / real 10–12 m; Brands Indy 1.944 km vs recon 1.929 km.
- [ ] **11. HIGH — Assists preset inconsistency (bug).** `src/ui/select.js`
  `ASSIST_PRESETS`: Gamer stability 0.5, Racer 0.25. `src/ui/settingsScreen.js`:
  Gamer 1.0, Racer 0.5 (correct per `physics/assists-levels-deep.md` §3:
  Gamer SC 100%, Racer 50%). Same preset name, different car behaviour
  depending which screen set it. `src/core/settings.js` default
  (ABS+TC+autoGear on, stability 0.5) matches neither preset.
- [ ] **12. HIGH — ABS/TC are booleans, AC is Off/Factory/On + per-car clicks.**
  Session policy tri-state + car LUT clicks; AC TC numbering is inverted vs
  ACC (`physics/assists-levels-deep.md` §1). Pro preset currently = all off,
  so a GT3 loses factory ABS/TC it should keep (`settingsScreen.js` header
  admits the approximation).
- [ ] **13. HIGH — FOV default wrong axis/value.** `src/core/settings.js`
  `fov:70`; AC FOV is **vertical**, default **56°** (=86.9° horizontal @16:9),
  slider 10–120° (`cars/cockpit-dash-deep.md` §1, `ui/settings-deep.md` §1.3).
  Whether WEB-AC's 70 is vertical or horizontal is UNVERIFIED — either way
  cockpit framing won't match recon screenshots. Camera default `chase`
  also needs checking against AC onboard-first presentation (UNVERIFIED).
- [ ] **14. HIGH — HUD paradigm conflation.** Shipped HUD is ACC fixed cluster
  + slanted chips (`src/ui/hud.js`) with a 5-app right stack (`src/ui/apps.js`:
  standings/tyres/damage/pedals/session). AC stock = right-edge hover app bar,
  28 movable/pinnable apps, 4 desktops Ctrl+U, Ctrl+H hide
  (`hud/stock-apps-deep.md`, `hud/default-hud-layout-deep.md` §1). Pick a
  primary paradigm and label the other; currently neither is complete.
- [ ] **15. HIGH — AI strength/aggression/variation not exposed (UNVERIFIED UI).**
  `src/race/ai.js` supports skill 0.80–1.00 (Easy .88/Medium .94/Hard .98/
  Alien 1.00) and separate aggression, but defaults `aggression = skill`
  (AC recommended ≈50 independent, `physics/ai-grip-presets-deep.md` §3) and
  no strength/aggression/variation rows are evidenced in `src/ui/select.js`
  header. AC: strength 80–100%, aggression 0–100%, variation %, opponents
  ≤ pitBoxes−1 (INDEX takeaway 3). Opponent cap 11 (engine) also wastes
  Monza's 26 pit boxes.
- [ ] **16. HIGH — Start flow missing pit menu.** AC loads into pit box with
  left icon rail (Drive wheel first, Setup, Session, Replay, Exit); clicking
  Drive is the famous new-player step (`ui/loading-pause-results-deep.md`
  §2.1A). WEB-AC goes setup → countdown (`README.md`). No formation lap,
  no pit-lane start for practice/weekend (UNVERIFIED per mode).
- [ ] **17. HIGH — Loading screen composition UNVERIFIED.** AC vanilla:
  blurred backdrop, car name+specs top-left, track name+outline,
  `CarName (car #n/total)` bottom-left, hairline progress, no tips/cancel
  (`ui/loading-pause-results-deep.md` §1.1). WEB-AC has a boot screen
  (`index.html` #boot, generic speed-lines) + a `loading` state
  (`src/core/game.js`); race-loading layout is not evidenced.
- [ ] **18. MED — Menu tree incomplete/duplicated.** `menu.js`: Drive and
  Quick Race both → race; no Special Events / Custom Championships /
  Online / Replays entries; no title/language screen, no 2×2 start grid
  (Main Menu/Career/Special Events/Custom Championships, logo on cross
  gutter, `ui/main-menu-deep.md` §3.1–3.2). Rail/home columns claim the
  816 px stage — screenshot-verify.
- [ ] **19. MED — Weather presets collapse.** Select shows AC's 7 presets +
  Rain (`src/ui/select.js`) but maps to 4 engine enums (fog/clear/overcast/
  rain); Heavy Fog vs Light Fog etc. may be visually identical (UNVERIFIED
  whether `weatherPreset` reaches `src/world/environment.js`, which supports
  exact presets). Vanilla AC: no rain, no night, weather = zero grip effect;
  grip is the separate Dusty 86%→Optimum 100% surface preset with rubbering
  (`physics/ai-grip-presets-deep.md`, `environment.js` header) — grip preset
  row not evidenced in setup UI.
- [ ] **20. MED — Flags/penalties subset.** `src/race/director.js` flag =
  green|yellow|chequered only. AC/CSP set: green/yellow/double/blue/white/
  black-white/black/meatball/red/chequered, priority-ordered, slow-down
  timer top-left (`hud/flags-penalties-pit-ers-deep.md` §1–2). Director's
  4th-warning drive-through→+20 s conversion is invented vs AC slow-down→
  black flag / league 3 warnings→DT serve in 3 laps (INDEX takeaway 8).
- [ ] **21. MED — Tyre compounds/pressures absent as player choices.**
  `src/physics/tyres.js` has temp/wear model, but no compound selection
  (ST/SM/S/M/H, GT3 S 80–110 °C vs H 70–100 °C), no cold-pressure setting,
  no per-car `PRESSURE_IDEAL` (`physics/tyre-compounds-deep.md`). HUD tyre
  colours claim normalisation to ideal (`src/ui/apps.js`) — ideal of what,
  if compound/pressure don't exist? UNVERIFIED.
- [ ] **22. MED — Fuel/damage are fractions, not systems.** Vehicle state
  `fuel`/`damage` 0..1 (`src/physics/vehicle.js`). AC: litres, L/lap,
  laps-left, top-up; damage zones BODY[4] km/h, SUSP[4], GEARBOX, ENGINE_LIFE
  1000, per-car aero-damage gain ≈0 road/GT, high formula
  (`physics/damage-fuel-ers-deep.md` §1, `hud/tyres-damage-fuel-deep.md` §5–6).
  Apps header claims fuel maths — verify against a driven stint.
- [ ] **23. MED — Liveries = colour list, not skins.** Cars carry `colors[]`
  (e.g. 4 hexes, `src/data/cars.js`). AC: per-skin preview/livery icon,
  number/team/driver, swatch strip/grid, showroom cycle PageUp/Dn
  (`ui/car-select-showroom-deep.md` §8, `cars/preview-liveries-deep.md`).
  No number plates/stripes/sponsor-zone procedural liveries evidenced.
- [ ] **24. MED — Showroom absent.** AC envs: Standard/Beach/Hangar/Industrial/
  Sunset; CM hero = front-¾, 44.6° azimuth, 1.45 m height, 30° vFOV, black
  void (`cars/preview-liveries-deep.md` §1, `ui/car-select-showroom-deep.md`
  §9). WEB-AC preview hooks exist (`previewCar` in `game.js` per STATUS);
  angle/lighting/orbit/doors/lights UNVERIFIED.
- [ ] **25. MED — Settings breadth.** Only persisted fields exposed — by design
  (`settingsScreen.js` header: no fake rows). Missing vs AC: resolution,
  MSAA/AF, shadow/world detail steps, effects/reflections tabs, FFB
  gain/filter/min-force/kerb-road-slip-ABS, gamepad steering gamma/filter/
  deadzone, keyboard steering speed/return rate, audio 9-slider set
  (`ui/settings-deep.md` §1–3). Quality Low/Med/High/Ultra is a WEB-AC
  invention (AC has no quality preset stock).
- [ ] **26. MED — Cameras: no glance/virtual mirror/seat.** Shipped
  chase/chaseFar/cockpit/hood/bumper/TV (`src/core/cameras.js`); order differs
  between `game.js` and `settings.js`. AC: F1 cycle, F6 onboard cams, F11
  virtual mirror, glance L/R, onboard seat X/Y/Z+pitch+FOV per car
  (`ui/settings-deep.md` §1.3/§3.7, `hud/stock-apps-deep.md` A15).
  Speed-widening FOV kick is not AC behaviour (label as extension).
- [ ] **27. MED — Replay: no save/load, UI speeds ≠ recorder.** Recorder
  0.1–5× + rewind + lap markers (`src/race/replay.js`); UI offers
  0.25/0.5/1/2/4 (`src/ui/replayUI.js`). No replay file persistence/share,
  no Replays menu entry, camera/focus behaviour UNVERIFIED in play.
  AC transport + green lap markers: `modes/replay-photo-dlc.md` (wave 1).
- [ ] **28. MED — Photo mode beyond vanilla, missing AC basics check.**
  Free-fly/FOV/letterbox/2× capture (`src/ui/photoMode.js`) exceeds vanilla
  (F8 screenshot; aperture/DOF is CSP, INDEX takeaway 20). Verify capture
  isn't blank without `preserveDrawingBuffer` (header warns), and that
  exit restores race state exactly.
- [ ] **29. MED — Audio unverified + thin controls.** Synthesized engine by
  archetype (`src/audio/engine.js`), SFX/ambient/music modules exist; nobody
  has reported listening (`STATUS.md`). Settings expose master+music only
  vs AC Master/Tyres/Skid-onset/Engine/Surfaces/Wind/Opponents/UI-music/
  UI-sounds (`ui/settings-deep.md` §2). No audio recon exists yet
  (`recon/STATUS.md` wave-3 note) — do not claim AC audio fidelity.
- [ ] **30. LOW — Stale/contradictory docs & meta.** `index.html` meta says
  "fictional cars and circuits" while README ships real names/specs;
  `recon/INDEX.md` header still says images gitignored/fictionalised
  (superseded by wave-2 note in same file); README QA claims vs one proof
  image in `qa/reviewers/`. Fix before any public fidelity claim.

---

## 1. Menu / select / setup / settings / loading / pause / results

AC reference: `ui/main-menu-deep.md`, `ui/car-select-showroom-deep.md`,
`ui/track-select-deep.md`, `ui/race-setup-session.md` (wave 1),
`ui/settings-deep.md`, `ui/loading-pause-results-deep.md`.
Current: `src/ui/menu.js`, `src/ui/select.js`, `src/ui/settingsScreen.js`,
`src/ui/results.js`, `index.html`, `src/core/game.js`.

### 1.1 Launcher / main menu
- [ ] Fixed 816×664 stage, centred, top-anchored ~36 px, scale-whole on small
  viewports, never reflow; backdrop `#172224→#17181C`, horizon 24–64%,
  vignette, no animation/parallax. — *Claimed in `menu.js` header; UNVERIFIED visually.* **HIGH**
- [ ] Red rail 74 px, 5 square cells 74×75, white line icons ~34 px, logo
  above rail; active cell pops +74 px leaving gap; section title 30 px/300
  right-aligned left of rail + 11 px grey subtitle. — *Claimed; UNVERIFIED.* **HIGH**
- [ ] Home: avatar Ø64 + driver name, 3 icon tabs, news rows 44 px + red
  scrollbar; right column Favorites + Channel thumb 419×159 + 8 px red bar.
  — *Claimed; content (news/favourites persistence) UNVERIFIED.* **MED**
- [ ] Start screen 2×2 photo tiles 316×164, gutter 6, labels in corners,
  logo overlapping cross gutter; Career/Special/Custom bypass home.
  — *No evidence in `menu.js` MENU_ITEMS.* **HIGH**
- [ ] Title/language screen (logo centre, language pills) + skippable intro.
  — *Absent (acceptable waiver if written; currently silent).* **LOW**
- [ ] Rail sections Drive/Career/Replays/Options (+home). — *Shipped list is
  Drive/Quick Race/Time Trial/Practice/Weekend/Career(fake)/Settings/Help.* **HIGH**
- [ ] Drive header: mode strip Ø40 circles, selected red + name pill, red
  gradient→chequered band, GO = red circle Ø74 white ring, no text.
  — *Select screen uses CM green Go! instead (see 1.3); choose one surface
  per screen and label it.* **MED**
- [ ] Square corners, no shadows, light humanist sans, panels
  `rgba(18,22,24,.78)`. — *Claimed in CSS tokens; UNVERIFIED.* **MED**
- [ ] Keyboard/gamepad menu focus with red-fill selected state (console
  behaviour added to PC visuals). — *README claims arrows; gamepad menu nav
  UNVERIFIED.* **MED**

### 1.2 Car select / showroom
- [ ] CM picker geometry: hero black void ~64%×42%, car front-¾ ~62% hero
  width, livery swatches 2 rows, tag chips, info band, right rail filter
  words + grouped list, selected row blue `#3A8CBC`, OK/Cancel.
  — *Claimed in `select.js` header; UNVERIFIED.* **HIGH**
- [ ] Spec fields exact labels: Brand/Class/Parent/Country/Year/Author,
  `Specs: bhp, Nm, kg, hp/kg, km/h, 0-100`, power(red)/torque(yellow) graph.
  — *Graph claimed; field completeness UNVERIFIED.* **MED**
- [ ] Filters BRANDS/COUNTRIES/CATEGORIES/DLCS/TAGS/RATINGS & FAVOURITES/ALL
  + instant text filter; variants indented under parent. — *12 cars make
  this moot until roster grows; search evidenced for tracks only.* **MED**
- [ ] Vanilla alternative: brand badge grid 7-col, red `All` cell, then model
  cards 182×110, spec/colour screen INFORMATION/TECH SPECS/POWER GRAPH.
  — *Not shipped (CM chosen); waiver should be explicit.* **LOW**
- [ ] Livery picker: swatch click swaps hero instantly, selected ring,
  skin name/driver/team/number. — *Colour list only (Top-30 #23).* **HIGH**
- [ ] Showroom: 5 envs, orbit/zoom, doors Space, lights, skin cycle,
  F8 screenshot. — *Absent/UNVERIFIED (Top-30 #24).* **MED**
- [ ] Preview camera 44.6° azimuth, 1.45 m, look-at 0.72 m, 30° vFOV.
  — *UNVERIFIED.* **MED**

### 1.3 Track select
- [ ] CM-Linux grid: 5 cols, card 359×277 @1080, photo 321×161, outline chip
  84×84 + red start dot, `n layouts` badge, name 22 px, sub
  `{Country} · {length} m` no separator, selected 3 px `#F83150` border+glow.
  — *Claimed in `select.js`; with 3 tracks the grid is mostly empty.* **MED**
- [ ] Search `/`, sort `X`, view `V`, Enter/Esc, count `{n} layouts`, footer
  key hints. — *Keyboard claimed in header; UNVERIFIED.* **LOW**
- [ ] Detail: outline hero + LENGTH/PIT BOXES stat boxes, DETAILS
  Country/City/Folder, tags, ABOUT; width range + direction metadata.
  — *UNVERIFIED; `tracks.js` has no width-range/city/pitBoxes fields
  (pit boxes hard-coded in `select.js` PIT_BOXES).* **MED**
- [ ] Layouts as separate cards (vanilla) / grouped `(n)` + outline thumbs
  (CM). — *No layout variants shipped at all.* **HIGH**
- [ ] Opponents capped pitBoxes−1 at pick time. — *Capped min(11, pitBoxes−1);
  engine cap binds first.* **MED**

### 1.4 Race setup / session
- [ ] Quick Drive: car-left/track-right cards, contextual rows per mode,
  green Go! bottom-right (CM) — *claimed; UNVERIFIED.* **MED**
- [ ] Modes row PRACTICE/HOTLAP/TIME ATTACK/RACE WEEKEND/DRAG/DRIFT (+RACE).
  — *Only Practice/Hotlap/Race/Weekend.* **HIGH**
- [ ] Opponents, laps/duration, starting position, grid type, penalties
  toggle, possible-opponents list. — *Opponents/laps evidenced; starting
  position/grid type/penalties UNVERIFIED in UI (director supports more).* **MED**
- [ ] AI strength 80–100 / aggression 0–100 / variation (CM min–max range).
  — *Top-30 #15.* **HIGH**
- [ ] Weather 7 presets, time 08:00–18:00/30 min, ambient/road temp, wind,
  grip Dusty→Optimum + rubbering, real-conditions toggle (CM).
  — *Weather/time evidenced; temp/wind/grip rows UNVERIFIED.* **MED**
- [ ] Assists preset tabs Gamer/Racer/Pro/Custom + rows (ABS/TC tri-state,
  stability %, auto clutch/blip/gear, ideal line, damage %, fuel, wear,
  blankets, slipstream). — *Boolean subset + preset bug (Top-30 #11–12).* **HIGH**
- [ ] Preset save/load/share for Quick Drive. — *Last config persisted only
  (`settings.js` lastConfig).* **LOW**

### 1.5 Settings / controls / graphics
- [ ] Options shell: rail + popped gear, sub-rail Video/Audio/Controls/
  Profile/General, panel, red dropdowns/checkboxes/sliders, control left of
  label. — *Claimed in `settingsScreen.js`; Realism replaces Profile.* **MED**
- [ ] Video Display/Effects/View/Reflections tabs with AC rows (resolution,
  rendering mode, fullscreen, vsync, FPS limit, AF, MSAA, world detail,
  shadow res; smoke/PP/glare/DOF/saturation/motion blur; FOV vertical,
  g-force, shake, units, mirror, hide arms/wheel; mirror/reflection res).
  — *Quality/FOV/units/HUD subset only.* **HIGH**
- [ ] Audio 9 sliders 0–1 (Master/Tyres/Skid onset %/Engine/Surfaces/Wind/
  Opponents/UI music/UI sounds). — *Master+music only.* **MED**
- [ ] Controls wizard: presets list, detected controllers axis/button live
  view, Main/Shifters/Secondary/Advanced tabs, H-shifter gears 1–7+R,
  secondary binds (pit limiter, KERS, DRS, bias, turbo, ABS/TC levels…).
  — *13 keyboard binds rebindable; no axis/gamepad/wheel config evidenced.* **HIGH**
- [ ] FFB: gain/filter/min-force/kerb/road/slip/ABS effects, enhanced
  understeer, steering gamma/filter/speed sensitivity, brake gamma.
  — *Absent; gamepad rumble only (README).* **MED** (browser ceiling — waiver)
- [ ] Gamepad steering speed/gamma/filter/deadzone/rumble; keyboard steering
  speed/opposite-lock/return rate; mouse steering. — *Speed-sensitive
  keyboard claimed (`input.js`); values UNVERIFIED vs AC cfg defaults.* **MED**
- [ ] Universal shortcuts Ctrl+A/T/G/I/M/C/O/R/S/H/L/Q/J/U, F1–F11, Tab.
  — *C/B/R/F8/Esc only (README).* **MED**
- [ ] Persistence + reset per section; corrupt storage → defaults.
  — *localStorage claimed; UNVERIFIED.* **LOW**

### 1.6 Loading / pause / results
- [ ] Vanilla loading composition + `(car #n/total)` + hairline + no
  tips/cancel/continue; cut to pit/grid, no press-to-continue.
  — *Top-30 #17.* **HIGH**
- [ ] Pit menu left icon rail (Drive/Setup/Session/Replay/Exit) + apps rail.
  — *Absent (Top-30 #16).* **HIGH**
- [ ] ESC pause exactly Resume/Back to pits/Restart Session/Replay/Exit,
  no Options. — *Claimed exact in `results.js`; Back-to-pits wiring is
  optional-chained — verify it does something.* **MED**
- [ ] Results: standings in pit shell (vanilla) vs ACC splash/podium —
  don't mix. Columns Pos·Driver·Car·Laps·Gap/Total·Best·Last, fastest
  purple, player highlighted, penalties sub-rows, DNF. — *Claimed;
  UNVERIFIED with a real finish.* **MED**
- [ ] Hotlap pop-up: best / theoretical best / laps. — *UNVERIFIED.* **LOW**
- [ ] Cooldown lap / MAX WAIT / session-ended flow (ACC) or weekend
  auto-advance through loading (vanilla). — *Director has overtime;
  presentation UNVERIFIED.* **MED**
- [ ] Load failure → return to menu + error dialog. — *Error overlay claimed
  in `game.js` header; UNVERIFIED.* **LOW**

## 2. HUD / apps

AC: `hud/default-hud-layout-deep.md`, `hud/stock-apps-deep.md` (28 apps),
`hud/delta-lap-apps-deep.md`, `hud/tyres-damage-fuel-deep.md`,
`hud/flags-penalties-pit-ers-deep.md`, wave-1 speedo/standings/minimap.
Current: `src/ui/hud.js`, `apps.js`, `deltaBar.js`, `minimap.js`.

- [ ] Right-edge app bar: hover reveal, 63 px, red chevron, circular icons,
  tooltip with red right bar, click toggles app. — *Toolbar stack instead.* **HIGH**
- [ ] App windows: drag anywhere, pin top-right, AC-logo close, resize,
  4 desktops Ctrl+U, Ctrl+H hide, layout persisted per desktop/car.
  — *Whole stack draggable by grip; per-app pin/desktops absent.* **HIGH**
- [ ] Default desktop = Essentials bottom-right only (+F9 stripe in race);
  emptiness is the stock feel. — *ACC cluster + timing + apps by default
  (UNVERIFIED exact default set).* **MED**
- [ ] 28-app registry (Essentials, Tyres, Gears, Lap Times, Delta, Realtime,
  Rankings, Friends, Track Map, Pedals, G-Meter, Pitstop, Chat, Help,
  Onboard, Time of Day, Electronics, ERS, Audio, Image, FFB, Render Stats,
  +6 dev). — *5 shipped.* **HIGH**
- [ ] Essentials/Gears: huge gear, speed, RPM arc, fuel, ABS/TC lamps flash
  only on intervention, shift LEDs (GT3 15: 5G→5R→5B flash, hysteresis).
  — *Cluster claimed; LED count/logic UNVERIFIED.* **MED**
- [ ] Delta: number cumulative vs reference, bar pacing now (signs can
  disagree), ±1 s full bar, deadband, purple/green/yellow/red, invalid
  greys, no delta outlap, reference labelled, `M:SS.mmm`.
  — *`deltaBar.js` claims ±1 s, 30 ms deadband, ±0.5 s gradient, invalid/
  outlap handling; pacing-vs-cumulative split UNVERIFIED.* **MED**
- [ ] Sectors S1/S2/S3 splits, micro-sectors, theoretical best, PB vs
  session reference, persistence per car+track+layout.
  — *Best lap per car/track in localStorage (README); sector/theoretical
  UNVERIFIED.* **MED**
- [ ] Standings tower ≠ relative: classification GAP/INT 3dp orange, leader
  `—`, `+n laps`; relative 4 ahead/3 behind physical order 1dp; blue pos
  chip, gold P1, class chips, player highlighted, `~` estimates.
  — *Standings app claims most; relative app absent.* **MED**
- [ ] F9 bottom position stripe cycles gap modes/off; Tab leaderboard hold.
  — *Absent.* **LOW**
- [ ] Tyres: 3 tread bars + brake bar/corner, psi 1dp, compound `DRY n`,
  colours normalised (temp blue <98% ideal, green ~100%, red >102%;
  pressure <95/100/>105%), middle-bar length = pressure, wear 94–100% scale.
  — *Claimed in `apps.js`; compound/ideal source UNVERIFIED (Top-30 #21).* **MED**
- [ ] Fuel L + L/lap + laps-left floored, `--` until 1 lap, amber <3 laps,
  red <1, top-up to finish. — *Claimed; verify stint maths.* **MED**
- [ ] Damage silhouette yellow→orange→red, pop-in 5 s, Ctrl+Q/J.
  — *App claimed; pop-in behaviour UNVERIFIED.* **LOW**
- [ ] Minimap outline projection, player/opponent dots, north-up fixed,
  yellow sector arc. — *`minimap.js` claims; UNVERIFIED in race.* **LOW**
- [ ] Flags/penalty banners priority queue, slow-down timer, cut graphic,
  wrong-way, final lap, pit limiter strip, setting-change toasts.
  — *Toasts exist (`deltaBar.js`); flag set subset (Top-30 #20).* **HIGH**
- [ ] Virtual mirror F11 top-centre; driver name plates Ctrl+L; ideal line
  Ctrl+I static ribbon green/yellow/orange/red. — *All absent evidenced.* **HIGH**
- [ ] ERS/DRS cluster only on hybrid/DRS cars; hide hybrid UI on ICE.
  — *SF15-T shipped with no evidenced ERS/DRS HUD or controls.* **MED**
- [ ] HUD scale/safezone, readable 720p + phone, no apex occlusion in cockpit.
  — *UNVERIFIED (no screenshots).* **HIGH**

## 3. Cars / cockpits / liveries

AC: `cars/base-cars-road-deep.md`, `base-cars-race-deep.md`,
`dlc-packs-deep.md`, `preview-liveries-deep.md`, `cockpit-dash-deep.md`.
Current: `src/data/cars.js` (12), `src/world/carMesh.js`,
`carMeshParts.js`, `cockpit.js`.

- [ ] Roster 176 versions / class grouping / variant chips. — *12 (Top-30 #8).* **HIGH**
- [ ] Specs = AC UI metadata (hp/Nm/kg/drive/top/0-100), BoP GT3 race trim
  ~500–560 hp not headline, dry-ish mass not mixed with kerb.
  — *Header documents sources/estimates; spot-check each car vs tables.* **MED**
- [ ] Per-car gear ratios/final drive/redline/steer lock; gearing reaches
  top speed at redline. — *Claimed solved in `cars.js`; UNVERIFIED driven.* **MED**
- [ ] Silhouettes per model (not class-generic): proportions, wing/splitter/
  diffuser, open-wheel, classic narrow tyres, drift angle kit.
  — *Procedural per-class parts; model fidelity UNVERIFIED visually.
  Biggest visual risk after tracks (STATUS).* **HIGH**
- [ ] Wheels steer/spin, camber, brake lights, headlights, body roll/pitch,
  aero heave. — *Claimed in `carMesh.js` CLASS_TUNE; UNVERIFIED.* **MED**
- [ ] Liveries/skins/number plates/stripes, seeded procedural, no logos.
  — *Colours only (Top-30 #23).* **HIGH**
- [ ] Cockpit per class: GT3 TFT+yoke+12 LEDs+cage, formula butterfly+15 LEDs
  5G/5R/5B+halo, classic analogue tach only, road twin dials+LCD, drift
  tach+pods+hydro. — *Claimed exact in `cockpit.js` header; UNVERIFIED.* **HIGH**
- [ ] Dash fields agree with HUD (gear/speed/RPM/delta/fuel/TC/ABS/map/bias),
  pages cycle, flag border, pit limiter state. — *Canvas dash 10 Hz claimed;
  field set UNVERIFIED.* **MED**
- [ ] Seat/eye per class (GT3 LHD −0.35 m/1.05 m, formula centre/reclined,
  road −0.38/1.10), wheel lock GT3 ±270°, formula ±135°, road ±450°.
  — *Single eye (−0.36,1.12) for all classes in `cockpit.js`; wheel travel
  per class in `carMesh.js` differs (road 420°, drift 300° vs recon 450°).* **MED**
- [ ] Mirrors L/R + interior/virtual, A-pillar placement, dash top ~50% frame
  at 56° vFOV. — *UNVERIFIED; FOV default wrong (Top-30 #13).* **HIGH**
- [ ] Driver arms/wheel hide/lock options, virtual wheel rotation limit.
  — *Absent.* **LOW**

## 4. Tracks / scenery

AC: `tracks/base-tracks-layouts-deep.md`, `monza-corners-deep.md`,
`spa-corners-deep.md`, `nordschleife-sections-deep.md`,
`remaining-tracks-scenery-deep.md`, wave-1 technical-GP kerbs/barriers.
Current: `src/data/tracks.js` (3), `src/world/track.js`, `scenery.js`.

- [ ] 45 layouts / 19 venues / layout variants / fictional venues.
  — *3 (Top-30 #9).* **HIGH**
- [ ] Monza: 5.793 km CW, width 10–12, Rettifilo 90° R-L, Curva Grande
  ~300 m, Roggia footbridge, Lesmo 75/35 m, Serraglio under Sopraelevata,
  Ascari L-R-L, Parabolica opening radius, tricolore exit kerbs, park trees,
  pit building+glass tower, covered stands. — *Scenery profile claims
  avenues/bleachers/banked wall (`scenery.js`); spline/kerbs UNVERIFIED.* **HIGH**
- [ ] Spa: 7.004 km, 19 turns, 102 m relief, La Source hairpin, Eau Rouge
  1.6 m apex kerb + Raidillon 15% climb blind crest, Kemmel 1,050 m,
  Les Combes buttons, Bruxelles off-camber, Pouhon double-left, Fagnes R-L,
  Campus/Paul Frère, Blanchimont near-flat, Bus Stop R-L, red/yellow kerbs
  (never red/white), 2022 gravel stack, Ardennes forest. — *Elevation
  missing (Top-30 #7); kerb colour UNVERIFIED.* **BLOCKER** for Spa identity
- [ ] Brands Indy: 1.929 km, Paddock Hill drop, Druids hairpin, Graham Hill,
  Surtees, Clearways/Clark, grass banks, small pit complex, 4 stands.
  — *Length 1.944, elevation UNVERIFIED.* **HIGH**
- [ ] Kerb paint systems per track + heights (flat 0.02–0.05 m, sausage
  historic), green aprons low-grip, gravel/grass/asphalt runoff stack,
  Armco/tyre/concrete/catch-fence ≥1 m, braking boards 200/150/100/50.
  — *Surface grip table exists (`track.js`/`tyres.js`); furniture UNVERIFIED.* **MED**
- [ ] Pit lane/box, grid slots full field, start gantry 5×2 lights, pit
  entry/exit blend lines, marshal posts, screens, billboards fictional.
  — *Claimed; grid fit at 12 cars UNVERIFIED.* **MED**
- [ ] Rubbered racing line, patched asphalt, weathering — never perfect
  stripes. — *Skidmarks module exists; track texturing UNVERIFIED.* **LOW**
- [ ] Nordschleife scaled loop + Tourist A2B + Endurance configs, Karussell
  concrete gutter, graffiti decals invented, campsites. — *Absent.* **HIGH**
- [ ] Remaining venues' signatures (Silverstone Wing, Imola tall kerbs,
  Mugello hills, Zandvoort pre-2020 no banking, Barcelona final chicane…).
  — *Absent; era traps recorded in recon for when built.* **MED**

## 5. Physics / assists / setup

AC: `physics/tyre-compounds-deep.md`, `assists-levels-deep.md`,
`setup-screens-deep.md`, `damage-fuel-ers-deep.md`, wave-1 tyre-model/
setup-tuning/ffb-damage-fuel. Current: `src/physics/*`, `src/core/input.js`.

- [ ] Tyre slip peaks ~7–7.9° slick/street (5.5° F1), longitudinal κ 10–15%,
  Pacejka B10/C1.6/E−0.6 lat, load sensitivity, relaxation 0.046–0.075 m.
  — *Bicycle model + probed tyre helpers (`vehicle.js`); curve fidelity
  UNVERIFIED vs recon fits.* **HIGH**
- [ ] Compound μ ladder US>SS>S>M>H>SM>ST>SV, temp windows, wear life,
  pressure ideals per car+compound, hot targets. — *Single tyreGrip per car;
  no compounds (Top-30 #21).* **HIGH**
- [ ] Weight transfer, aero drag/downforce ∝v², surface grip
  asphalt/kerb/grass/gravel/pit, wet kerb ~×0.5. — *Claimed; wet-surface
  split absent (`tyres.js` header admits).* **MED**
- [ ] Drivetrain: ratios, auto/manual, clutch, handbrake, reverse, auto-blip,
  stall/grind rules. — *Claimed; H-shifter/stall UNVERIFIED.* **MED**
- [ ] ABS slip limit 0.14–0.20 @250 Hz, TC limit ~0.08 min-speed 25–30 km/h,
  stability yaw damper, lamps on intervention only. — *Boolean assists;
  thresholds UNVERIFIED.* **HIGH**
- [ ] Ideal line static baked ribbon from speed profile. — *Absent.* **HIGH**
- [ ] Setup screen + ranges/steps/defaults per class, Safe/Aggressive/Wet
  (ACC) vs AC per-car tabs, load/save per car/track, Car Status live.
  — *Absent (Top-30 #5).* **HIGH**
- [ ] Damage/fuel/ERS/DRS numbers (Top-30 #22); engine over-rev damage,
  repair times, refuel rate. — *Fractions only evidenced.* **MED**
- [ ] FFB/rumble mapping, gamepad dual-rumble. — *Rumble claimed; no FFB
  (browser ceiling, waiver).* **LOW**
- [ ] Lap pace vs real reference per car/track (QA §3.4). — *No lap logs.* **HIGH**
- [ ] Fixed-timestep physics, frame-rate independent. — *120 Hz step claimed
  in `game.js`; 30 vs 144 Hz equivalence UNVERIFIED.* **MED**

## 6. AI / race director

AC: `physics/ai-grip-presets-deep.md`, `modes/multiplayer-ai.md` (wave 1),
`modes/race-weekend-rules.md` (wave 1), `hud/flags-penalties-pit-ers-deep.md`.
Current: `src/race/ai.js`, `director.js`, `timing.js`, `ghost.js`.

- [ ] Strength 80–100% → lap delta curve (80% ≈+7%, 88 Easy +3.6%, 94 Medium
  +1.5%, 98 Hard +0.55%, 100 Alien ref; ~0.3%/point 90–100).
  — *`ai.js` speedScale=0.96·skill^0.27 claims ~6–7% at 80%; calibrate
  against table with lap logs.* **HIGH**
- [ ] Aggression = wheel-to-wheel thresholds only, not pace; AC sweet spot
  ~50, low = hesitation/rear-end trap, high = contact. — *Default = skill
  (wrong); behaviour UNVERIFIED in traffic.* **HIGH**
- [ ] Variation spread below set value / CM min–max; 0% = train.
  — *Per-driver seed/personality claimed; UI absent.* **MED**
- [ ] Same-class grid, BoP pace spread, overtakes/defends, spin/off-track
  recovery, no first-corner pile-up, launch reaction. — *Same-class +
  seeded claimed (STATUS); race completion UNVERIFIED.* **BLOCKER** until driven
- [ ] Countdown 5 reds random hold lights-out, jump-start rule, gantry sync.
  — *Director claims 0.2–1.5 s hold + startRule variants; UNVERIFIED.* **MED**
- [ ] Lap/sector/checkpoint counting, cut invalid (quali) vs slow-down
  (race), wrong-way, quali overtime 120%, race overtime 180 s.
  — *Claimed in `director.js` header; penalty conversion invented.* **MED**
- [ ] Weekend P→Q→Race chain, grid carry-over, session advance.
  — *Quali→race claimed (README); practice leg + advance flow UNVERIFIED.* **MED**
- [ ] AI pit stops / fuel / tyre wear over long races. — *No pit flow.* **MED**
- [ ] Ghost PB record/playback, invalid laps excluded. — *Claimed; UNVERIFIED.* **LOW**

## 7. Modes / career / events

AC: `modes/career-enumerated-deep.md`, `special-events-medals-deep.md`,
`drift-scoring-deep.md`, `timeattack-drag-hotlap-deep.md`,
`multiplayer-content-manager-deep.md`. Current: 4 modes only.

- [ ] Practice (solo, pit start, no verdict) / Trackday (AI traffic, free
  pit in/out). — *Practice claimed; Trackday absent.* **MED**
- [ ] Hotlap flying start, PB ghost, instant invalid, medal targets.
  — *Time Trial claimed; flying-start/teleport UNVERIFIED.* **MED**
- [ ] Time Attack: 3 gates/lap, improvement-based points+time (~700–800/gate
  good, ~12k gold run), too-slow/off-track/damage penalties, slow-start
  exploit is the mode's identity. — *Absent.* **HIGH**
- [ ] Drift: angle×speed accrual, combo on direction change, bank only
  clean, spin/off/wall voids chain, level curve ~70·L^1.91, gold 25,000,
  HUD LEVEL/TIME/POINTS/+BONUS/COMBO. — *Absent (drift car with nowhere
  to drift-score).* **HIGH**
- [ ] Drag: 2 lanes vs 1 AI, tree/staging, false start = loss, 200–2000 m
  strips. — *Absent.* **MED**
- [ ] Quick Race / Weekend / Custom Championship (points, calendars).
  — *Race/Weekend claimed; championship absent.* **MED**
- [ ] Career 27 series/175 events, medal quotas (P1/P2/P3; TA score),
  championship points goals, % completed + total medals, locked series.
  — *Fake entry (Top-30 #3).* **BLOCKER**
- [ ] Special Events 82 (Drift 9/Time Attack 9/Hotlap 35/Race 29) + DLC,
  B/S/G medals (targets mostly unpublished — do not hard-code achieved
  times as targets). — *Absent.* **HIGH**
- [ ] Multiplayer server browser (search/filter syntax, ping, missing
  content, join flow) / LAN / booking. — *Absent; local ghost sharing is
  the stretch version (STATUS). Waiver must be explicit.* **MED**
- [ ] Content Manager IA: DRIVE/LAP TIMES/RESULTS/MEDIA/CONTENT/SETTINGS,
  lap-time history, results archive, content browser. — *Select screen
  borrows CM; history/archive absent (best laps only).* **MED**

## 8. Replay / photo

AC: `modes/replay-photo-dlc.md` (wave 1), `ui/loading-pause-results-deep.md`.
Current: `src/race/replay.js`, `src/ui/replayUI.js`, `photoMode.js`, `ghost.js`.

- [ ] Auto-record session, 0.1× slow-mo to 5× FF, rewind negative speed,
  green lap markers prev/next (lap−2 s), car focus prev/next/player.
  — *Recorder claims all; UI speeds mismatch (Top-30 #27).* **MED**
- [ ] Replay cameras incl. TV/trackside + onboard, HUD apps greyed/frozen
  correctly, standings overlay. — *Camera cycle claimed; UNVERIFIED.* **MED**
- [ ] Save/load/share replay files, Replays menu, autosave. — *Absent.* **MED**
- [ ] Photo: F7 free cam, F8 capture to file, hide UI Ctrl+H, FOV/exposure;
  DOF/aperture labelled CSP extension. — *Free-fly + PNG claimed; blank-
  capture risk + state restore UNVERIFIED.* **MED**
- [ ] Showroom screenshot / preview regeneration. — *Absent.* **LOW**

## 9. Audio

AC: no dedicated audio recon yet (`recon/STATUS.md`: audio recon is a
next topic); settings rows in `ui/settings-deep.md` §2.
Current: `src/audio/engine.js`, `sfx.js`, `ambient.js`, `music.js`,
`audioContext.js`. **All UNVERIFIED by listening.**

- [ ] Engine per archetype: firing freq rpm/60·cyl/2, load, limiter stutter,
  shift pops, turbo spool/BOV, hybrid whine. — *Claimed in `engine.js`.* **MED**
- [ ] Tyre scrub/skid onset, kerb rumble, wind, surfaces, opponents
  distance/air-absorption, UI clicks, ambient, music. — *Modules exist;
  mix/clipping/autoplay UNVERIFIED.* **MED**
- [ ] 9 volume sliders + mute honoured everywhere; audio starts on gesture,
  never blocks boot. — *Master+music only.* **MED**
- [ ] Cockpit vs chase mix change, pit limiter beep, flag/penalty stingers.
  — *UNVERIFIED/absent evidenced.* **LOW**

## 10. Cameras

AC: `cars/cockpit-dash-deep.md` §1, `ui/settings-deep.md` §1.3/§3.7,
wave-1 replay/photo. Current: `src/core/cameras.js`, `cameraEffects.js`.

- [ ] FOV vertical default 56°, slider 10–120°, live Ctrl+Numpad+/−.
  — *70 default, axis UNVERIFIED (Top-30 #13).* **HIGH**
- [ ] Views: onboard (×several F6), chase, hood, bumper, TV/trackside F3,
  orbit F5, director F2. — *6 modes; onboard variants/director absent.* **MED**
- [ ] Look left/right/back glance speed, lock-to-horizon, g-force effects
  lat/vert/long, high-speed shake. — *Look-back + shake claimed; glance/
  horizon/g-force UNVERIFIED.* **MED**
- [ ] Chase blends heading/velocity (drift flank), TV broadcast shot choice
  + zoom lead, no barrier clipping. — *Claimed in header; UNVERIFIED.* **MED**
- [ ] Seat position per car saved. — *Absent.* **MED**

## 11. Weather / time / grip

AC: `physics/weather-time-grip.md` (wave 1), `physics/ai-grip-presets-deep.md`,
`hud/flags-penalties-pit-ers-deep.md` (conditions). Current:
`src/world/environment.js`, `particles.js`, `skidmarks.js`.

- [ ] Vanilla: 7 static presets, 08:00–18:00/30 min, no rain/night,
  weather zero grip effect. — *Presets+clock in select; rain/night shipped
  as extension — label it in UI, don't present as vanilla.* **MED**
- [ ] Grip presets Dusty 86/Old 89/Slow 96/Green 95/Fast 98/Optimum 100%
  + randomness/transfer/rubbering laps-per-+1%. — *Table in
  `environment.js`; setup exposure + physics wiring UNVERIFIED.* **HIGH**
- [ ] Ambient/road temp, wind speed/direction affecting grip/aero.
  — *Env fields claimed; UI/physics UNVERIFIED.* **MED**
- [ ] Extension (ACC/CSP): dynamic rain, drying line, marbles, aquaplaning,
  spray, wet line, headlights/floodlights, night. — *Rain grip 0.72 flat
  (`game.js` WEATHER_GRIP) + particles claimed; per-sector wetness absent.
  Flat 0.72 for all cars/tyres/depths is not ACC behaviour.* **MED**
- [ ] Time acceleration, sun position by date/geolocation (CM real
  conditions). — *Absent evidenced.* **LOW**
- [ ] Shadows/headlight beam/wet look screenshot (QA shot 12). — *Owed.* **MED**

---

## Verification ledger (fill in, don't delete rows)

| Claim | Evidence needed | Status |
|---|---|---|
| Tests green | named count + command | UNVERIFIED (33/38 at STATUS) |
| Menu/select/HUD match recon | screenshot pairs @1280×720 | UNVERIFIED (1 proof image only) |
| Drivable lap + full race | lap logs per track/car class | UNVERIFIED |
| AI completes race, no pile-up | full-grid run log | UNVERIFIED |
| Pages deploy = local build | live URL check post-push | UNVERIFIED in this pass |
| 60 fps @720p medium full grid | median + 1% low, machine named | UNVERIFIED |
| Audio mix | listening report | UNVERIFIED |
| Gamepad/touch | device run report | UNVERIFIED |

*Recon citations are to files under `recon/`; build citations to paths under
`~/workspace/web-ac/`. Where recon itself records a fail/unpublished value
(medal targets, per-car click lists, drift/TA formulas, loading/pause
screenshots), this checklist inherits that uncertainty — do not invent
numbers to tick boxes.*
