# Round2 T6-A4 — game wiring: mirror + setup + pits (+ elevation)

Files touched (only): `src/core/game.js`, this report. No git.
Teammate modules read as they landed: `qa/round2/cockpit/REPORT-glance.md`,
`REPORT-model.md` / `REPORT-screen.md` / `REPORT-quickpit.md` (this folder),
`src/ui/setupScreen.js`, `src/physics/setup.js`, `src/race/director.js`
pit machine. All wiring is defensive: setup modules load via cached
dynamic `import()` + `Promise.allSettled`, every teammate call is
optional-chained / try-caught, so a missing module degrades to stock car /
"Car setup unavailable" instead of breaking boot.

## 1. Virtual mirror

- `_frame()`: after the main/post render,
  `this.cameraRig?.renderMirror?.(this.renderer, this.scene)` exactly as
  REPORT-glance specified, gated to racing/paused/replay and not photo /
  setup-open (a stale rig state must not draw over menus), wrapped in
  try/catch with one-shot disable (`_disabled` 'mirror').
- HUD data gains `virtualMirror`, `glance {left,right,back,yaw}`, `seat`.

## 2. Glance / seat passthrough

- `NEUTRAL_INPUT` gains `glanceLeft/Right/Back`, `seatFore/Aft/Up/Down`
  (false defaults), so `copyInput` picks them up the moment `input.poll()`
  provides them.
- `_updateRace()` next to `setLookBack`: `rig.setGlance({left,right,back})`
  (ORs harmlessly with the rig's own Z/X keys). Seat is driven from input
  only when `cameraRig._keysEnabled === false` and mode is cockpit, at the
  glance report's rates (0.25 / 0.18 m/s) — U/O/I/K never travel at 2×
  during the input.js handover.

## 3. Setup screen entry + apply

Entry points:

- Pause/pit menu: `_injectPauseSetupButton()` clones a sibling button in
  results.js's `.ac-pause-actions` (same classes/theme), inserts
  **Car Setup** after "Back to pits", and no-ops if a setup button already
  exists — so a future results.js row wins cleanly. Fallback pause list
  gains `setup:Car Setup` too. (Injected button is mouse/tap/Tab; results'
  arrow-nav was wired before injection.)
- API: `showSetup(ctx)` / `openSetup` / `showCarSetup` / `openCarSetup` /
  `showPitMenu` / `openPitMenu`; `closeSetup()`; `back()` closes setup
  first; `setup` input action opens it from racing/paused. From racing it
  pauses first; Back returns to the pause menu (or the menu/select screen
  it was opened over). Esc handling: the screen owns Esc; `_handleActions`
  swallows the same pause press (open + 300 ms after close) so it cannot
  also resume the race. Double-open and resume-during-lazy-load are guarded.
- Mount contract: `mount(root, game, {car, carDef, carId, trackId,
  trackName, setup, onApply, onBack})` in an overlay root (z 35).

Apply (`applySetup(setup, meta)`, the screen's fallback contract name):

- Shape translation is done here: screen nested
  (`tyres.compound 'Slick Medium'`, `fuel.load`, `electronics.brakeBias`,
  `aero.rearWing`, `suspensions.springF` N/mm, `alignment.camberFL..`,
  `pitstop{...}`, `gears.gearN`) ⇄ physics flat (`compound 'slickM'`,
  `fuelL`, `brakeBias`, `rearWing`, `springF` N/m, `camberF`, …), and the
  screen's current flat+supplements payload passes through. Flat is
  `clampSetup`-clamped when physics/setup.js is present.
- Stored as `game.setup` (nested), `game.carSetup` (flat),
  `game.setupParams`, and `config.setup` (restart/nextSession-safe;
  `_normalizeConfig` now preserves `setup`/`pitPlan`).
- Vehicle mutation via `applyToVehicle(flat, baseCarDef)` anchored on the
  un-setup'd `entry.baseCarDef`; per-entry base values are captured once,
  so repeated applies write absolutes and never compound: tyreGrip,
  downforce, brakePower→brakeDecel, massKg, finalDrive (+ gear ratios
  into the drivetrain def), brakeBiasF, aeroFrontFrac, latStiff F/R
  (grip balance), dragK×dragMult, powerW×powerMult, steerRate, cgHeight,
  topSpeedMs; TC/ABS levels via `assistsFromSetup` (autoGear/stability
  settings kept). `vehicle.setup/setupParams`, `state.compound/setup` set.
  Physics module absent: fuel + brake bias still land.
- Fuel load is poured only at race start / countdown / stopped in the pit
  box (`meta.applyFuel`); a mid-track pause apply stores it for the next
  stop and says so ("Setup applied — fuel at next stop").
- **Race start**: `startRace` bounded-awaits the lazy modules (1.5 s race)
  so `_buildRace` applies synchronously: `config.setup` first, else the
  screen's last-applied store (`web-ac.setup.last.v1[carId]`). No setup
  anywhere → stock car, assists untouched.
- The PITSTOP tab becomes the queued pit plan on every apply.

## 4. Pit stops: prompts, limiter, hold, service

- `director.onEvent` is assigned in `_buildRace` → `_onDirectorEvent`:
  re-emits every director event on the game bus; player pit events drive
  messages (`pitEnter` limiter, `pitBoxEnter`, `pitServiceStart`,
  `pitRelease` GO, `pitStopAborted`) and `pitServiceComplete` applies the
  service (below). Older directors without `onEvent` still get prompts
  from polling.
- `_pitStateNow()` normalises director pit state (read from
  `director.entries[i]` directly — `pitInfo()/lapInfo()` refresh standings,
  too costly per frame; `pitInfo` is the fallback, surface geometry the
  last resort): `{inPit, inPitBox, pitState, pitLimiter,
  pitSpeedLimitKmh, pitHold, pitRelease, serviceRemainingSec/TotalSec,
  serviceKind, plan, stops, prompt}`. Stamped onto
  `playerState.inPit/pitLimiter/pitState`.
- `_updatePit()` per race frame: edge-triggered prompt messages, service
  countdown ticking each second ("Pit stop — servicing… Ns" / stop-go).
- HUD data: `pit`, `pitStop`, `inPit`, `inPitBox`, `pitLimiter` (existing
  HUD warning), `pitPrompt`, `pitPlan`, `quickPit {config}`, `setup`,
  `carSetup` — the quick-pit app's auto-show reads `inPit` from here.
- **Limiter/hold enforcement** in `_pollInputs` (player + AI): in the lane
  above the limit throttle is cut (firm brake ≥0.6 when >limit+8); during
  `pitPhase` service/stop-go the car is locked (throttle 0, brake 1,
  handbrake, no gear edges).
- `requestPitStop(plan, opts)` (+ `queuePitStop` alias): normalises
  director plan / PITSTOP tab / quick-pit config (`addLitres`,
  `changeTyres`, `pressuresPsi`, repair) into the director shape, stores
  `game.pitPlan` + `config.pitPlan`, queues via
  `director.requestPitStop(playerIndex, plan)` when present, prompts with
  the director's duration estimate. Bound to **KeyT** and the
  `pitStop`/`pit` input actions. Quick-pit menu CustomEvents
  (`web-ac:quick-pit-change/-confirm` from apps.js) are listened for and
  queued (change = quiet, confirm = prompt), so the menu works even if
  hud.js never wires `onConfirm`.
- Service completion (`_applyPitService`): fuel added in litres over tank
  capacity (`tankLitres(class)` fallback); tyre change / repairs go
  through `vehicle.reset(pose, {fresh, fuel, damage})` (clears wear,
  repaired damage cleared, unrepaired damage restored); new
  compound/pressures become the live setup via `applySetup`.

## 5. Elevation (T4 Spa note)

Track geometry climbs (Spa relief ~102 m) but physics is planar, so game
stamps elevation into state and the existing consumers pick it up
(`syncCarMesh` positions at `state.y`; `CameraRig._normaliseState` reads
`state.y`):

- `_surfaceAt()` copies `surf.y` / `surf.grade` into the per-entry surface
  (fallback keeps last y, grade 0).
- `_physicsStep()` stamps `state.y = surface.y`, `state.grade =
  surface.grade` for **player + AI every step** (surface re-sampled at
  60 Hz, so y lags position by ≤1 substep), including after countdown
  `pinTo`.
- Grid slots carry y/grade (fallback slots slope by start grade);
  `_setStateElevation(state, hint)` stamps after grid reset, Back-to-pits
  (pitBox y) and reset-car (racing-line y), sampling the track when the
  hint has no y. `_startPose()` carries y/grade.
- `snapshotState` + replay pool/interpolation carry y/grade (replay +
  ghost ride the road); `_focus` and HUD positions carry y; results
  backdrop camera is offset by `playerState.y`.
- Not done (other owners): carMesh pitch from `state.grade`, vehicle
  grade gravity — `state.grade` is now available to both.

## Verification

- `node --check src/core/game.js` — pass after every patch, including
  after the elevation patch.
- Node logic probe of the translation helpers (prototype, no DOM):
  nested GT3 setup → flat `compound slickS, fuelL 25, brakeBias 55,
  springF 140000 (N/mm→N/m), camberF -3.5 (avg)`; `clampSetup` keeps
  them; `applyToVehicle` → tyreGrip 1.402, downforce 1.082,
  brakeBiasF 0.55, fuelFraction 0.208; PITSTOP tab → director plan
  `{tyres, compound 'Slick Medium', fuelLiters 15, repair.body}`;
  quick-pit config (`addLitres`) normalises to `fuelLiters 20`;
  flat+supplements payload passes through with its pit plan intact.
- Browser harness boot/setup/pit drive: **not run** — the shared browser
  flock was busy for the full 240 s queue timeout and still busy on
  recheck, with only ~470–530 MiB RAM available (swarm contention).
  Integrator should run one boot + pause→Car Setup + Spa elevation shot
  (`state.y` vs `track.sampleSurface(x,z).y`, mesh/camera y) once the
  lock frees. Boot safety rests on `node --check`, the node logic probe,
  and the defensive dynamic-import wiring above.

## Gaps / notes for other teams

- KeyM conflict: quick-pit menu toggles on KeyM, game mute is also KeyM —
  hud/apps owner should rebind one (game kept mute).
- results.js: adding a native "Car Setup" pause row makes the injection
  a no-op automatically; do it for arrow-nav parity.
- input.js: glance/seat/mirror/pitStop/setup bindings can now be added;
  construct the rig with `keys:false` when seat keys move (game already
  gates seat-from-input on that).
- Setup apply mid-race cannot change gear count / tyre set; fuel is
  pit-gated by design (above).
