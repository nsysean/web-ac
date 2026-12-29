# WEB-AC STATUS — overnight continuation handoff

**Updated:** 30 Dec 2026, ~02:18 HKT (W2-10b status pass; docs/tree read only, no tests or browser run in this pass)
**Live site (GitHub Pages):** https://ensy.zip/web-ac/ — repo `nsysean/web-ac`, Pages source `main` `/`, `.nojekyll` present.
**All asset paths must stay relative** (site is under the `/web-ac/` subpath). Every push to `main` redeploys.

## TL;DR / honest verdict

- A complete game skeleton exists and is integrated: menu → select → setup → countdown → race → results,
  with physics, AI, HUD, cameras, audio, weather/time, replay/photo modules all present in `src/`.
- It is **not yet verified playable or faithful**. Cosmic's verdict on the WIP at 02:15 HKT was
  "its so ass right now"; the bar since then is: actually playable + looks like Assetto Corsa.
- Tests: **33/38 passing at last coordinator run**; build wave 2 is fixing the remainder. Not green.
- Visual QA: **no reviewer screenshots on disk yet** (`qa/reviewers/` was empty at this check, no `qa/*.png`).
  The 15 Playwright reviewers (screenshot every screen, play with automated input, compare vs `recon/`,
  fix, re-screenshot, loop) are the critical path — nothing visual below should be read as eyeballed.
- Target per Cosmic overrides (02:10–02:17 HKT): exact clone as closely as a browser allows — same menu
  flow, screen layouts measured from recon screenshots, HUD/apps in same positions, real car/track roster
  names/specs/layouts (factual data), same modes/assists/setup numbers. Code/assets remain original/
  procedural, built to match reference; nothing ripped. Push everything, including `recon/images/`,
  and push WIP snapshots often.

## Agent counts

| Wave | Agents | Status |
|---|---|---|
| Recon wave 1 (6 teams × 5: ui/hud/cars/tracks/physics/modes) | 30 | **Done 30/30**, no respawns. 30 topic files, each with a `Replicate in WEB-AC:` spec; 198 images / 20.80 MB; `sources.json` merged per team (225 entries total). See `recon/INDEX.md`, `recon/STATUS.md`. |
| Recon wave 2 (deep/exact measurement, `*-deep.md`, ≤12 images/agent) | 30 | Launched 02:12 HKT. Completion/counts **unverified** in this pass; INDEX/STATUS still describe wave 1. |
| Build wave 1 (10 teams × 5, disjoint ownership per `CONTRACT.md`) | 50 | **All 50 landed.** Import scan clean (no missing relative imports, no TODO/FIXME in `src/`) per `INTEGRATION.md`. |
| Finishers F1–F5 (exact-clone pass) | 5 | Landed per `INTEGRATION.md`: F1 real car roster/specs (`src/data/cars.js`), F2 real circuits — Monza / Spa / Brands Hatch Indy scaled to real lengths (`src/data/tracks.js`), F3 AC launcher menu (`src/ui/menu.js`), F4 ACC HUD cluster + delta sign convention (`src/ui/hud.js`, `src/ui/deltaBar.js`), F5 CM-style select + green GO (`src/ui/select.js`). Visual fidelity **unverified**. |
| Build wave 2 (fidelity / polish / bugfix / QA, teams of 5) | 50 | **In progress** — fixing the 5 failing tests and visual mismatches. Completion unverified. |
| Playwright reviewers (launch, screenshot, play, compare, fix, loop) | 15 | Commissioned 02:17 HKT; browser launches serialized via flock (one at a time, RAM). No screenshots in `qa/reviewers/` yet at this check. |
| Recon wave 3 (gap-fill + fidelity audit) | TBD | Planned after build wave 2; not confirmed launched. |
| Coordinators | 2 | Build coordinator owns integration commits/pushes; recon coordinator does not push. Hourly overnight loop respawns finishers + pushes snapshots until playable+faithful or morning. |

Total launched so far: ~180 agents + 2 coordinators (30 + 30 recon, 50 build, 5 finishers, 50 wave 2, 15 reviewers).

## What works (evidence level noted)

Implemented and integrated (per `INTEGRATION.md` + module tree; **not** re-verified by driving in this pass):

- **Stack/flow:** vanilla ES modules + vendored three.js (`vendor/`), zero build step, DOM UI over canvas.
  State machine menu → select → loading → countdown → race ⇄ paused → results, plus replay playback
  (`src/core/game.js`, `src/main.js`, `index.html` import map).
- **Integration fixes already applied to `game.js`:** scenery actually built (trees/grandstands/pit
  buildings, race + menu backdrop); mode aliases normalised (`quick-race`/`time-trial`/`race-weekend`/…
  no longer silently default to race); weather aliases mapped; results screen receives standings/mode/
  config/player position/best lap; HUD receives vehicle state (not the state string) + phase/carDef/input;
  lap-info field aliases fixed (best lap/ghost/final-lap messages); ghost record/playback in ms with
  `finishLap()` actually called; start-gantry lights wired to countdown (reds fill, green at GO);
  AI opponents same class as player, seeded, real `dt` + countdown signal; particles/skidmarks quality
  objects; `previewCar`/`previewTrack`/`openPhoto`/`exitPhoto`/`renderOnce` hooks for select/photo.
- **Driving/physics modules:** bicycle-model vehicle, tyres, drivetrain/gears, collision
  (`src/physics/`); surfaces asphalt/kerb/grass/gravel/pit; ABS/TC/stability/auto-gear assists;
  keyboard + gamepad + touch input (`src/core/input.js`, `src/ui/touchControls.js`).
- **Race:** director (countdown/laps/checkpoints/standings/cutting penalties), AI controllers, timing/
  delta, ghost (`src/race/`). Modes: practice, time trial/hotlap with ghost, quick race (grid ~12),
  qualifying / race weekend where enabled.
- **World/cars:** spline-built tracks with kerbs/barriers/grandstands/trees/start lights/pit visual,
  scenery, environment (time-of-day, clear/overcast/rain/fog, headlights, shadows), skidmarks,
  particles/smoke, procedural car meshes + cockpits (`src/world/`). Real-name roster + Monza/Spa/
  Brands Hatch Indy data from finishers F1/F2.
- **HUD/UI:** launcher menu, CM-style car/track select with green GO, settings screen (persisted to
  `localStorage`: assists/camera/FOV/volume/quality/keys), ACC-style HUD cluster, delta bar, minimap,
  HUD apps (tyres/damage), results, photo mode, replay UI (`src/ui/`).
- **Cameras/audio:** chase/chase-far/cockpit/hood/bumper/TV (`src/core/cameras.js`); fully synthesized
  engine/SFX/music/ambient, no samples (`src/audio/`).
- **Recon corpus:** 30 wave-1 topic files with measured layouts, colours, physics numbers and build
  specs + top-20 fidelity takeaways in `recon/INDEX.md`; wave-2 deep files landing on top.

## Tests

- **33/38 passing at last coordinator run; wave 2 fixing.** Which 5 still fail is **unverified** from the
  docs read in this pass — first overnight action is to re-run and name them.
- History: 30/38 at 02:15 HKT. The 8 failures then: ABS stability, barrier collision, car roster specs,
  `formatTime`, `formatDelta`, LapTimer best/delta, AI racing-line steer ×2.
- Several were test-side bugs (tests written blind to sibling APIs), fixed with evidence per
  `INTEGRATION.md`: `formatTime`/`formatDelta` take ms; `LapTimer.deltaMs(nowMs)` needs the clock;
  AI tests pass `{startDelay:0}`; barrier test uses the real `barrierCollision(state, track)` API;
  ABS test steer 0.1 ending at 3 m/s. Remaining failures must be fixed in code or test, whichever is
  wrong, with evidence — do not just relax assertions.
- Test files: `tests/physics.test.js`, `tests/timing.test.js`, `tests/smoke.test.js` (Node built-in
  runner, pure modules must not import three). Run: `node --test tests/` (coordinator/heavy slot only).

## Fidelity checklist, screen by screen

Legend: **Matched** = finisher/integration pass claims it (still needs reviewer screenshot proof);
**Present** = module exists, fidelity unverified; **Gap** = missing/stale/known-wrong.

| Screen / area | Status | Matched / target (from recon) | Gaps |
|---|---|---|---|
| Main menu / launcher | Matched (F3), unverified visually | AC launcher: red left icon rail, dark backdrop, photo-tile start grid, square corners, light sans, no shadows | Needs side-by-side vs `recon/ui/` screenshots; backdrop car/scenery quality unknown |
| Car select / showroom | Matched (F5), unverified | CM-style: searchable grid, hero preview, livery swatches, power/torque graph, filter rail, green text-only Go; real roster/specs (F1) | Showroom turntable/interior preview unverified; roster breadth vs AC's 176 cars is necessarily a subset |
| Track select | Matched (F5), unverified | CM-style cards, outline chip with red start dot, selected highlight; Monza/Spa/Brands Hatch Indy at real lengths (F2) | Only 3 circuits vs AC's 45 layouts; outline accuracy + card art unverified |
| Race setup / session | Present | Mode/opponents/laps/weather/time rows, car-left/track-right previews, green Go bottom-right | Contextual rows per mode, AI strength/aggression ranges, grip presets, opponent cap — unverified vs `recon/ui/race-setup-session.md` |
| Settings / controls / graphics | Present | Assists/camera/FOV/volume/quality/keys, persisted | AC layering (session assists vs per-car electronics vs server policy), Gamer/Racer/Pro presets, exact option lists — unverified |
| Loading screen | Present (state exists), unverified | Blurred backdrop, car+specs top-left, track outline, progress bottom-left | Whether it renders anything like that is unknown — screenshot it |
| Countdown / start | Present, wired | 5 reds, random hold, lights-out; gantry lights now driven by countdown | Timing/hold randomness and jump-start rules unverified |
| HUD cluster (speedo/gear/RPM) | Matched (F4), unverified | ACC bottom-right cluster: huge gear, speed right, RPM arc, pedal/TC/ABS strip, shift LEDs | AC movable floating-apps paradigm not confirmed; LED counts/hysteresis unverified |
| Timing / delta | Matched (F4 sign fix), unverified | Delta number vs bar can disagree in sign (correct); purple/green/yellow/red lap colours; invalid-lap handling | Sector splits, outlap suppression, deadband — unverified in play |
| Standings / relative | Present | Tower left, GAP/INT, player row highlighted; relative ≠ standings ordering | Whether both orderings exist and are correct is unverified |
| Tyres / damage / fuel apps | Present | Tyre colours normalised to compound ideal; fuel L + L/lap + laps-left; damage silhouette | Real temp/pressure model behind the colours unverified; ERS/hybrid UI should hide on ICE cars |
| Minimap / flags / penalties | Present (minimap), rest unverified | Outline-projection minimap; priority-ordered flags; pit limiter 80 km/h; cut penalties | Flags/pit-limiter/penalty escalation largely unverified |
| Cockpit view | Present | Per-class rigs, animated wheel, dash/cluster | Biggest visual-fidelity risk after car exteriors; needs reviewer shots at speed |
| Chase / hood / bumper / TV cameras | Present | Six camera modes incl. TV/trackside | FOV, shake, TV shot selection unverified |
| Pause menu | Present (state), unverified | — | Layout/options vs AC unverified |
| Results | Present, data now wired | Final order, lap/best times, back-to-menu | Classification completeness (gaps, best laps, DNF) unverified |
| Replay / photo mode | Present | Timeline + lap markers; photo FOV/exposure | Playback smoothness, camera freedom, capture output unverified |
| Career / special events / drift & TA scoring | **Gap** | Recon specs exist (`recon/modes/`) | No dedicated modules in `src/`; stretch goal, only after core is playable+faithful |
| Setup tuning screen (tyres/electronics/fuel/mechanical/dampers/aero) | **Gap** | Full ranges/steps in `recon/physics/setup-tuning.md` | No setup screen file in `src/ui/`; stretch goal |
| Multiplayer | **Gap** | Recon notes only | Not built; local ghost sharing is the stretch version |
| Pit stops | **Gap/unverified** | Pit lane visual + pit box exist in track builder | No confirmed pit-stop flow |
| Weather / night / rain | Present, unverified | Time-of-day, rain/fog, headlights, wet look (note: vanilla AC has no rain/night — this is ACC/CSP territory) | Night-rain screenshot + headlight/spray check still owed (QA shot 06) |
| Audio | Present, unverified | Synthesized engine by RPM/load, tyre scrub, kerb, wind, UI clicks | Nobody has reported listening; check for clipping/silence/autoplay blocks |
| Performance | **Unverified** | Budget: 60 fps at 1280×720, medium quality, full grid | No fps numbers recorded anywhere yet |
| Docs | **Stale** | — | `README.md` still says fictional names/tracks and 80 agents; `recon/INDEX.md` still says images gitignored + fictionalised names. Both contradict the exact-clone/push-everything overrides. Fix before morning. |

## Ranked next actions (overnight)

1. **Get to 38/38.** Re-run tests in the coordinator slot, name the 5 failures, fix code-or-test with
   evidence. Nothing else matters if physics/timing/AI tests are red.
2. **Reviewer loop, every screen.** Serialized headless-Chrome runs (flock, one browser at a time):
   screenshot menu/select/setup/loading/countdown/HUD/cockpit/night-rain/results to
   `qa/reviewers/<area>/iter<N>.png`, play with automated keyboard input (full lap, full grid),
   compare against `recon/images/`, fix mismatches, re-screenshot. Zero console errors is a hard gate.
3. **Prove driveability.** One clean lap per track in a road car and a GT3, keyboard only: braking
   zones, kerb/grass/gravel behaviour, barrier + car collisions, AI field completes laps without
   pile-ups, race finishes and results populate. Log lap times vs real-world reference pace.
4. **Fidelity pass in impact order:** launcher menu → car/track select → HUD cluster/delta → track
   scenery/kerbs/barriers → car exteriors/cockpits → results/settings. Measure from recon screenshots,
   don't eyeball from memory.
5. **Push snapshots + verify Pages.** Coordinator pushes often; after each push, load
   https://ensy.zip/web-ac/ and confirm relative paths, vendored three.js and recon images resolve
   under `/web-ac/`. A green local run with a broken Pages deploy is a fail.
6. **Fix stale docs.** README (real roster/tracks, agent counts, live URL) and `recon/INDEX.md`
   (images committed, exact-clone target, wave-2 counts when landed).
7. **Performance check.** Median + 1% low fps over a full lap, full grid, 1280×720 medium; record
   machine/quality. Drop pixel-ratio/shadow defaults before cutting features if under budget.
8. **Recon wave 3 gap-fill + fidelity audit** once wave 2 lands: audit each screen against deep recon,
   file mismatches as fix tasks, update INDEX/STATUS counts.
9. **Stretch only after 1–5 are green:** setup tuning screen, career/special events, drift/TA scoring,
   pit stops, ghost sharing. Do not start these while tests or screenshots are red.

## Continuation protocol for the next agent

- Read in order: `BRIEF.md` (including all three overrides), `CONTRACT.md`, `INTEGRATION.md`,
  `recon/INDEX.md` + wave-2 `*-deep.md` files, this file. The overrides supersede earlier text
  (exact clone, push everything incl. `recon/images/`, Pages live, reviewers loop).
- Resource rules still apply: no per-agent `npm install`/bundler; one heavy process at a time
  (browser/build/screenshots serialized, flock for browsers); check `free -h` before heavy work.
- Workers write files only, disjoint ownership per `CONTRACT.md`; coordinators own git. Never
  force-push. Commit identity: CosmicCrusader23 noreply address (already set).
- Assets stay original/procedural, built to match reference; factual data (names/specs/layouts) ships.
- Mark anything not screenshot- or test-verified as unverified. A green script with an uneyeballed
  screenshot is not a QA pass.

## Explicitly unverified at this writing

Which 5 tests fail; whether the game loads with a clean console locally or on Pages; every screen's
visual fidelity; driveability/lap pace; AI race completion; gamepad/touch; audio; night/rain;
replay/photo output; fps; recon wave-2 and build wave-2 completion; reviewer findings (none on disk yet).

## Overnight loop check 02:20 HKT 30 Dec 2026
- Coordinators still active (build wave 2, recon wave 2/3, 15-reviewer coordinator; last activity <5 min at check) — no duplicate finisher spawned.
- Tests re-run this check: **38/38 pass** (`node --test tests/physics.test.js tests/timing.test.js tests/smoke.test.js`), up from 33/38.
- Pages https://ensy.zip/web-ac/ returned 200 at check. RAM available ~753 MiB.
- Snapshot commit+push taken at this check; visual fidelity / driveability still unverified (reviewer screenshots pending).
