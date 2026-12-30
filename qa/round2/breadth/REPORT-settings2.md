# WEB-AC round2 T8-A4 — settings breadth: Audio / Controls / Assists

Scope honoured: only the Audio, Controls (Advanced) and Realism/Assists
sections of `src/ui/settingsScreen.js` edited (+ this report). No git.
Recon: `recon/ui/settings-deep.md` §2 (Audio), §3.4–3.6 (Controls
Advanced wheel/gamepad/keyboard), §4 (Assists). Sections re-read before
editing; a concurrent agent (T8-A3, Video + row `desc`) and a concurrent
schema change in `src/core/settings.js` landed in the same working tree
during this task — see Persistence.

## Row counts (before → after)

| Panel | Before | After | Added |
|---|---|---|---|
| Audio | 9 (stock AC §2 complete) | **10** | Mute |
| Controls total | 52 | **78** | 26 Advanced rows |
| — bindings Main/Shifters/Secondary | 17+8+19 = 44 | 44 | — |
| — Advanced | 7 | **33** | see below |
| — Defaults (Reset Bindings) | 1 | 1 | — |
| Realism/Assists | 13 (stock §4 complete) | **16** | 3 multipliers |

Counts verified by mounting the screen in a fake-DOM harness and counting
`.ac-set-row` per panel: audio 10, controls 78, realism 16.

## Audio (10 rows)

Stock 9 already present with recon defaults (Master 1, Tyres 0.8, skid
onset 133%, Engine 1, Surfaces 0.9, Wind 0.5, Opponents 0.8, UI music
0.5, UI Sounds 0.7; 0–1 step 0.1). Added directly under Master:

- **Mute** (checkbox, `settings.muted`, default off; stock AC has no mute
  row — game.js toggles `audio.muted` with M). Toggling sets
  `game.audio.muted` immediately, then the normal commit pipeline
  (`saveSettings` + `applySettings` → `_applyVolumes`, which honours
  `audio.muted`). Building the screen re-applies persisted mute over any
  in-session M toggle. Note row added under the sliders saying so.

## Controls — Advanced (33 rows, +26)

Existing 7 kept (Keyboard steering speed, Steering sensitivity, Steering
gamma = `steerExpo`, Gamepad steering deadzone, Rumble intensity, Mouse
steering, Mouse speed). Added, grouped steering → pedals → mouse →
FFB, labels/ranges/defaults from recon §3.4–3.6 where known:

- Steering: Opposite lock speed (`oppositeLockSpeed` 0.5–5, def 2.5),
  Steering return rate (`steerReturnRate` 0.5–4, def 1.8),
  Steering filter (`steerFilter` 0–100%, def 0),
  Speed sensitivity (`speedSensitivity` 0–100%, def 0),
  Steering deadzone (`steerDeadzone` 0–50%, def 0),
  Wheel rotation (`wheelRotation` 180–1080°, def 900).
- Pedals: Throttle/Brake deadzone (0–50%, def 0),
  Trigger deadzone (`triggerDeadzone` 0–40%, def 5%),
  Trigger saturation (`triggerSaturation` 50–100%, def 98%),
  Brake gamma / Throttle gamma (0.2–3, def 1.00),
  Pedal rate (`pedalRate` 0.5–2×, def 1).
- Mouse/misc: Mouse accelerator/brake (`mousePedals`, def off),
  Combine with keyboard input (`combineKeyboard`, def on).
- FFB: FFB gain (`ffbGain` 0–150%, def 100), FFB filter (def 0),
  FFB damper (`ffbDamper`, def 100 — CM experimental value),
  Minimum force, Kerb/Road/Slip/ABS effects (all 0–100%, def 0, stock),
  Force Feedback: invert, Enhanced understeer effect,
  Half FFB update rate (checkboxes, def off).

Consumers today: `input.js` already reads `triggerDeadzone`,
`triggerSaturation`, `pedalRate` live from `settings.input`, so those
three rows act immediately. The rest (FFB block, wheel/pedal deadzones,
gammas, filter, speed sensitivity, rotation) have **no consumer yet** —
there is no wheel-FFB path in the engine; they persist and are ready to
wire. Steering gamma remains the schema `steerExpo` 0–1 expo blend, not
recon's 1.00-linear wheel gamma; brake/throttle gamma use the recon
scale.

## Assists / Realism (16 rows, +3)

Stock §4 set already complete and kept: preset tabs Custom/Gamer/Racer/
Pro (manual preset-row change → Custom), Automatic gearbox/clutch/
throttle blip, Ideal racing line, Traction control + ABS tri-state
Off/Factory/On (booleans `tc`/`abs` synced for physics), Stability
control %, Fuel consumption Off/On, Mechanical damage %, Tyre wear
Off/1×/2×/3×, Tyre blankets, Slipstream 1–5×, Penalties. Added beside
their stock rows (CM-style scaling, recon §4):

- Fuel consumption multiplier (`assists.fuelMultiplier` 0–3× step 0.25, def 1×, 0 = Off)
- Damage multiplier (`assists.damageMultiplier` 0–2× step 0.1, def 1×, 0 = Off)
- Tyre wear multiplier (`assists.tyreWearMultiplier` 0–3× step 0.25, def 1×, 0 = Off)

Multipliers are independent fields, deliberately **outside the preset
matrix**: changing one does not flip the preset to Custom (note text on
the panel updated to say so; it previously claimed any row flips it).
No physics consumer yet — `game.js` forwards only abs/tc/autoGear/
stability to `Vehicle`; damage/fuel/tyre-wear scaling needs engine work.

## Persistence

All new keys live at canonical homes (`settings.muted`,
`settings.input.*`, `settings.assists.*Multiplier`) and every change goes
through the existing commit pipeline. Two layers, because of concurrent
work:

1. **Schema (authoritative):** during this task, `src/core/settings.js`
   gained exactly these keys with identical defaults/ranges (its comments
   reference this screen's `BREADTH_SPEC`), so `saveSettings()` now
   persists them in `webac.settings.v1` and Reset All resets them.
2. **Sidecar (fallback):** `webac.settings.breadth2.v1` in localStorage,
   written on every breadth-row change, re-applied on build with
   type-check + clamp. Precedence live/schema > sidecar > default, so it
   never overrides the schema; it only matters on a build without the
   schema change (where `validateSettings` would drop the keys).
   **Integrator: delete the sidecar block in the Audio section once the
   schema change is committed** (comment in code says the same).

## Verification

- `node --check src/ui/settingsScreen.js` — OK (before and after the
  concurrent Video edits).
- Fake-DOM harness (in /tmp, not committed): mounted the real screen,
  counted rows (10/78/16), clicked Mute (settings + `game.audio.muted`
  flip), moved FFB gain → 120, Damage multiplier → 1.5, Steering
  deadzone → 0.2; confirmed both storage keys written; remounted with
  `loadSettings()` (reload) and confirmed mute restored + applied to
  `game.audio`, FFB/damage values restored; confirmed a corrupt sidecar
  cannot override schema values. All assertions pass.
- Not done: browser screenshot pass (parent/verify harness owns that);
  Advanced panel is now 33 rows in the existing two-column scroll panel.
