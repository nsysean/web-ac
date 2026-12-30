# T6-A5 Quick-pit menu HUD — report

## What was built

Append-only section at the end of `src/ui/apps.js` (from the
`// Quick-pit menu app (round2 T6-A5)` banner to EOF; no existing lines
touched, unique `wa-qp-*` classes / `web-ac-quickpit-style` / per-instance
`wa-qp-<n>` ids, so it cannot collide with the app stack or parallel HUD
appends). Exports:

- `createQuickPitApp(opts)` (alias `createQuickPitMenu`)
  → `{ element, update, unmount, open, close, toggle, confirm, isOpen,
       getConfig, setConfig, setPresets, setCompounds, selectPreset }`
- `QUICK_PIT_COMPOUNDS`, `QUICK_PIT_DEFAULT_PRESETS`

AC1 clone per `recon/hud/flags-penalties-pit-ers-deep.md` §3.1/§1:
centre-left panel (left 4%, top 28%, width min(325px, 88vw), z 45, same
translucent near-black / AC-red / yellow-selection palette as the apps),
verbatim rows `PRESETS 1 2 3` · `GENERAL / ADD LITERS +n` ·
`TYRES / COMPOUND NO CHANGE|…` · `PRESSURE LF/RF/LR/RR n psi` ·
`REPAIR / BODY|SUSPENSION|ENGINE NO|YES`. No ACC imports (no tyre sets,
brake change, driver swap). Header shows `EST STOP ~ns` from the recon
[WEB-AC] invented service model (base 3s + max(fuel 0.35s/L, tyres 8s) +
body 10s / suspension 12s / engine 15s), `NO SERVICE` when nothing selected.

Behaviour:

- Presets 1–3 are working copies: edits amend the active preset (AC
  behaviour), switching away and back keeps them. Defaults: 1 splash
  (+10L, no change), 2 full (+40L, SLICK MEDIUM, body repair), 3 wet
  (+40L, WET 30psi, all repairs). Host overrides via `opts.presets`,
  `setPresets()`, `setConfig(partial[, preset])` (alias-tolerant:
  `addLiters`/`fuelToAddL`, `pressures:{FL…}`/`pressuresPsi:{lf…}`/array,
  repair `'YES'` strings; all values clamped).
- Compounds default to `NO CHANGE` + the `TYRE_COMPOUNDS` ids from
  `src/physics/tyres.js` (street/semi/slickS/slickM/slickH/formula/wet);
  host list via `opts.compounds` / `setCompounds()` / per-frame
  `data.compounds` or `carDef.compounds`.
- Fuel cap: `opts.maxAddLitres` (default 120), else `carDef.fuelCapacityL`
  etc. from `update(data)`. Pressures 10–45 psi, 0.1 steps (Shift = 1.0;
  fuel Shift = 5L).
- Keyboard: `KeyM` toggles on-track (`opts.toggleKey`, `null` disables;
  KeyM is unbound in `settings.js`/`input.js` — KeyP is the pit limiter).
  While open only: ↑↓ select (wraps), ←→ change, `1/2/3` preset,
  Enter confirm, Esc close — capture-phase + `preventDefault`, so arrows
  (alt throttle/brake/steer + look bindings) are never hijacked while
  closed, and form fields/modifier combos are ignored. Mouse: row click
  selects, `‹ ›` changes, preset chips switch. ARIA dialog/listbox with
  `aria-activedescendant`.
- Pit-lane auto show/hide in `update(data)` (same data shape as
  `createApps().update`): opens when a pit state is reported —
  `data|state.inPit / inPitLane / pitLane / inPits`,
  `state.surface === 'pit'`, or the player standings entry's `inPit`
  (the live path today: `director.js` sets `e.inPit = surface==='pit'`
  and standings already carry it) — and vanishes on pit-lane exit
  (AC behaviour). A manually opened menu on-track is not closed by
  `inPit:false` frames; frames with no pit state leave visibility
  untouched. `opts.autoShow:false` disables. `pitLimiter` alone does
  **not** open it (limiter can be armed on approach).
- Emits on every edit/preset switch/confirm: `opts.onChange(config,
  {reason, preset})`, `opts.onConfirm(config)`, and bubbling
  `CustomEvent`s `web-ac:quick-pit-change` / `web-ac:quick-pit-confirm`
  (`detail` = config). Enter confirms and closes on-track, stays open
  in the lane. One-shot seeding from `data.quickPit.{presets,config}`
  (first frame only, never clobbers driver edits).

Config object:

```js
{ preset: 1|2|3,
  addLitres, addLiters, fuelToAddL,          // aliases, litres to ADD
  compound: 'slickM'|null, compoundLabel, changeTyres,
  pressuresPsi: { lf, rf, lr, rr }, pressures: { LF, RF, LR, RR },
  repair: { body, suspension, engine },
  estimatedStopSec }
```

## Integration points (not wired — append-only rule)

1. `src/ui/hud.js` `loadChildren()`: the dynamic `import('./apps.js')`
   already resolves; add
   `this.quickPit = apps?.createQuickPitApp?.({ onConfirm: (cfg) => … })`
   and append `this.quickPit.element` to the HUD root (it is
   `position:fixed`, no slot needed).
2. `Hud.update/render`: call `this.quickPit?.update?.(data)` next to the
   existing `this.apps?.update?.(data)` (same try/catch isolation). That
   alone gives pit-lane auto show/hide via standings `inPit`.
3. Pit-service execution is the host's job: consume `onConfirm` (or
   `getConfig()` when the car stops in the box) and apply fuel/compound/
   pressures/repairs + `estimatedStopSec` hold in the race director /
   vehicle model. Nothing in the menu mutates game state.
4. Optional seeding: pass setup-screen pit presets as `opts.presets`
   (or first-frame `data.quickPit.presets`) and the car's compound list
   as `opts.compounds`; rebind the toggle via `opts.toggleKey` if KeyM
   is wanted elsewhere.

## Verification

- `node --check src/ui/apps.js` — pass (re-run after concurrent HUD
  appends landed; section intact, single definition of each export).
- DOM-stub logic test (Node, `/tmp/qp-test.mjs`, 22 assertions, all
  pass): closed at start, KeyM open, arrow edit +10→12L, Digit2 preset
  switch, preset-1 edit retained on return, compound cycle
  NO CHANGE→street, LF 27→27.1psi, repair toggle, CustomEvent emitted,
  Enter confirm + on-track close, auto-open/close via `state.inPit`,
  standings `inPit`, and `surface:'pit'/'track'`, manual-open and
  no-state frames preserve visibility, confirm-in-lane stays open,
  `setConfig` clamps (999L→120, 99psi→45, 5psi→10) and aliases.
- Not done: in-browser screenshot (no browser in this task; panel is
  fixed-position and only visible when open/in pit lane, so a harness
  shot needs `quickPit.open()` or a pit-lane state first).
