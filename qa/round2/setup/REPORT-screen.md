# T6-A2 — Setup screen UI (`src/ui/setupScreen.js`)

## Delivered
One new file, original UI in select.js house style (#252525/#1b1b1b, square
corners, Inter/system sans, red accent; slate tab bar + red active tab +
translucent charcoal panels + Car Status panel per
`recon/physics/setup-screens-deep.md`). DOM only, injects its own `<style>`
(removed on unmount), no three.js, no other files touched.

Exports: `mount(root, game, ctx)`, `unmount()`, `openSetup(root, game, ctx)`
(or `openSetup(game, ctx)` — creates its own overlay root), plus pure helpers
`fallbackSchema`, `adaptPhysicsSchema`, `normalizeSchema`, `schemaDefaults`,
`flattenSetup`, `unflattenSetup`, store-key constants.
Handle: `{ unmount, getSetup, getFlatSetup, apply, setTab, root }`.

## Behaviour
- Tabs, in order: GEARS / TYRES / FUEL / ELECTRONICS / AERO / ALIGNMENT /
  DAMPERS / DRIVETRAIN / SUSPENSIONS / PITSTOP. Per-tab help line.
- Rows: label + `− [ value unit ] +` stepper with red range-fill bar;
  changed-from-default labels tinted. Click, hold-to-repeat (90 ms after a
  short delay), Shift = ×10, ←/→ adjust focused row, ↑/↓ move, `[`/`]`
  switch tab, Esc = Back. Enum rows cycle within bounds; bool rows ON/OFF.
- Car Status panel (live): per-corner camber/toe/cold+predicted-hot pressure,
  caster, ride heights + rake, compound, fuel + estimated laps, brake bias,
  wings, diff locks, gearing top speed at redline, power/weight incl. fuel,
  `validateSetup` warnings (when physics module adopted), dirty-change count.
- Presets: built-in Default/Safe/Aggressive/Wet + named save/load/delete in
  localStorage `web-ac.setup.presets.v1` scoped per car id; last applied setup
  per car in `web-ac.setup.last.v1` and restored on next open. RESET returns
  to schema defaults (not applied until APPLY).
- Back/Apply: `ctx.onBack()` / `ctx.onApply(setup, meta)` with
  `meta = {flat, carId, preset, changed[]}`; fallbacks `game.closeSetup()`,
  `game.applySetup(setup, meta)`, else `game.setup = setup`; also emits
  `game.events` `setup:apply` / `setup:back`. Apply stays open showing
  "Applied ✓" unless `ctx.closeOnApply`. `ctx.onChange(flat, key)` per edit.
- ctx inputs: `car|carDef|carId` (else `game.currentCar|carDef|carId`, else
  `game.settings.lastConfig.carId`, else first roster car), `setup|values`
  (flat physics keys or nested), `trackName|trackId`, `fuelPerLap`, `schema`.

## Physics schema integration (T6-A1 landed during this task)
`src/physics/setup.js` appeared mid-task and was read in full. The screen
dynamic-imports it (so a missing/renamed module degrades to the built-in
fallback schema instead of breaking the screen) and, when present:
- builds tabs from `getSetupSchema(car.class)`, hiding `fitted:false` rows,
  mapping `group` → tab (alignment/steering→ALIGNMENT, drivetrain→DRIVETRAIN,
  suspension incl. ride heights→SUSPENSIONS, brakes→ELECTRONICS except brake
  ducts→AERO, gearing→GEARS);
- keeps physics field keys verbatim, so the applied payload
  `{class, preset, ...flatFields, gears:{gear1..}, fuel:{...}, pitstop:{...},
  electronics:{turboBoost}}` feeds `clampSetup`/`applyToVehicle` directly
  (supplementary nested rows are ignored by `clampSetup`);
- supplements rows the physics schema lacks: individual gear ratios,
  fuel low-warning + consumption override, turbo boost, AWD split (AWD cars),
  and the whole PITSTOP tab (fuel to add, change tyres, pit compound/
  pressures, body/suspension/engine repair);
- built-in presets come from `defaultSetup(class, preset, car)` exactly;
  status hot pressures from `hotPressures()`, warnings from `validateSetup()`.
- Values edited before the dynamic import resolves are carried over via a
  fallback→physics key alias map. Note: fallback spring rates are N/mm vs
  physics N/m, so those two keys are deliberately not aliased.

Verified in node: tabs/field counts per class (gt3 7/5/3/10/4/6/8/3/10/7
after duct remap), aggressive GT3 payload → `clampSetup` gives
pressureFL 24.6 / tc 3 / finalDrive 4.44 (car-seeded), `validateSetup` ok,
`hotPressures` 26.6 psi. `node --check` passes.

## Verification limits
Browser screenshot attempted once under `flock /tmp/web-ac-browser.lock`
(headless Chrome + /tmp harness exercising tab switch, stepper, apply, preset
save): failed with only ~394 MiB RAM available (QA.md floor is 600 MiB;
swarm contention), no screenshot produced, not retried. DOM rendering is
therefore not yet eyeballed — integrator should screenshot once memory frees.

## Integration wiring needed (not done — outside owned files)
1. `src/core/game.js`: import the module and add a setup state/screen, e.g.
   `showSetup(ctx)` → `this._mountScreen('setup', setupUI, ctx)` with
   `ctx.onApply = (setup) => { this.currentSetup = setup; ... }` and
   `ctx.onBack` returning to pause/select/pits; add `'setup'` to `back()`
   handling and the state machine comment. `_mountScreen` already passes
   `data` as the third argument, which matches `ctx`.
2. Entry points: pause menu ("Car Setup" next to Back to pits in
   `results.mountPause` or game fallback) and/or select screen button —
   needs a small edit in whichever file owns that menu.
3. Physics consumption: on apply / race start, run the payload through
   `applySetupToCarDef(setup, carDef)` (or `applyToVehicle` +
   `assistsFromSetup`) when constructing the player `Vehicle`; supplementary
   rows (gear ratios, pitstop, turbo, AWD split) currently have no physics
   consumer — gear ratios could override `carDef.gears`, pitstop rows feed
   the pit-stop logic when it exists.
4. Persist into race config if desired: include `setup` in the
   `startRace` config so replays/results can record it.
