# Round2 T3-A5 — glance / virtual mirror / seat

Files touched (only): `src/core/cameras.js`, this report. No git, no
`input.js`/`game.js` edits. Recon: `qa/reviewers/cockpit/REPORT.md`
(gap #5/#26), `recon/cars/cockpit-dash-deep.md` §1/§9, FIDELITY #26.

## Keys (work NOW — cameras.js self-listens; exported as `COCKPIT_KEYS`)

| Action | Key (`KeyboardEvent.code`) | Behaviour |
|---|---|---|
| Glance left | `KeyZ` hold | head yaw −72° (`GLANCE_YAW` 1.26 rad), smooth in/out |
| Glance right | `KeyX` hold | head yaw +72° |
| Glance back | `KeyZ`+`KeyX` together (or existing `KeyB` look-back) | ±180° over last-glanced shoulder |
| Virtual mirror | `F11` or `KeyV` | toggle, persisted `webac.virtualMirror.v1` |
| Seat fore / aft | `KeyU` / `KeyO` hold (cockpit only) | eye toward/away from dash, 0.25 m/s |
| Seat up / down | `KeyI` / `KeyK` hold (cockpit only) | eye height, 0.18 m/s |
| Seat reset | `KeyY` (cockpit only) | fore/up/pitch → 0 for current class |

Chosen free against `input.js` DEFAULT_BINDINGS + `settings.js` bindings +
`game.js` hotkeys. Deliberately NOT settings `lookLeft/lookRight`
(ArrowLeft/Right): `input.js` arrow fallback steers with them. `KeyV`
exists because browsers may keep F11 for fullscreen (`preventDefault`
attempted). Typing targets and Ctrl/Meta/Alt combos ignored; blur clears
held keys. Photo mode also uses `KeyZ` — harmless (rig not driving the
camera then, keyup clears), but note it if photo keys are reworked.

## What was implemented (`src/core/cameras.js` only)

- **Glance**: smoothed head yaw, attack λ=11, return λ=7.5 (release swings
  back, no cut; ~0.36 rad left 167 ms after release, settled 0). Eye
  pivots around the neck (sideways toward glance, slightly back, centre/up
  over shoulder); steer/slip gaze and head roll fade out as glance grows.
  Applies cockpit/hood/bumper (head cams) and chase/chaseFar (cam swings
  around the flank, look target rotates with it). Ignored in tv/orbit.
  Legacy look-back (`KeyB`/`setLookBack`) blends out while a glance is
  active, so glance-back + look-back never sums to 360° (verified).
  API: `rig.setGlance({left,right,back})`, `rig.glanceYaw`, or per-frame
  `state.glanceLeft/glanceRight/glanceBack` (now passed through
  `_normaliseState`, which also now passes `state.carClass` — previously
  dropped, so `_cockpit` always fell back to `this.carClass`).
- **Seat**: per-car-class offset `{fore, up, pitchDeg}`, limits fore
  ±0.30 m, up ±(−0.15..+0.20) m, pitch ±6° (pitch API-only, no key).
  Persisted `localStorage['webac.seat.v1']` as
  `{<class>:{fore,up,pitchDeg}}`, loaded in constructor, saved on change
  (throttled 250 ms while key held, saved on keyup). Rendered eye damps
  toward target (λ=12) so adjustment glides; survives `reset()`.
  API: `getSeat() / setSeat({fore,up,pitchDeg}) / adjustSeat(dFore,dUp) /
  resetSeat()` (API works any mode; keys only in cockpit, AC-style).
- **Virtual mirror**: `rig.renderMirror(renderer, scene)` — rear-facing
  cam just behind the car (local 0,1.32,2.35; an eye cam would be blocked
  by seat/cage) looking back/down, ~72° horizontal FOV, rendered to a
  ≤768×192 RT and blitted horizontally flipped (true mirror) into the
  recon §9 strip `35,1,30,8` %screen with dark border. Restores
  viewport/scissor/scissorTest/render-target/autoClear. No-op when off,
  tv/orbit, or before first `update()`. `opts.mirrorEvery>1` renders the
  RT at a lower rate (quad still drawn each frame). Toggle:
  `toggleVirtualMirror()/setVirtualMirror(on)`, `rig.virtualMirror`.
  `rig.dispose()` removes key listeners and frees the RT.

## Coordinator wiring still needed (exact)

1. **Mirror draw call (required for it to appear)** — `game.js` render
   path, after the main/post render (~line 1933-1941):
   ```js
   this.cameraRig?.renderMirror?.(this.renderer, this.scene);
   ```
   Until then F11/V toggles + persists state but nothing draws.
2. **Optional: move keys into input.js** (then construct rig with
   `new CameraRig(camera, { keys: false })` or the two listeners double-
   drive glance/seat — actually harmless OR-ing for glance, but seat
   would travel at 2× if input also calls adjustSeat):
   - `DEFAULT_BINDINGS` + `settings.js bindings`: `glanceLeft:'KeyZ'`,
     `glanceRight:'KeyX'`, `virtualMirror:'F11'` (+ alt `'KeyV'` — note
     bindings support arrays), `seatFore:'KeyU'`, `seatAft:'KeyO'`,
     `seatUp:'KeyI'`, `seatDown:'KeyK'`, `seatReset:'KeyY'`. Also fix
     settings `lookLeft/lookRight` arrows (steer collision) or drop them.
   - `HELD_ACTIONS` += glanceLeft/glanceRight/seatFore/seatAft/seatUp/
     seatDown; `EDGE_ACTIONS` += virtualMirror/seatReset (+ `_normaliseAction`
     aliases + touchState fields if touch glance is wanted).
   - `poll()` return += `glanceLeft, glanceRight` booleans (held).
   - `game.js` per frame next to `setLookBack` (~line 2066):
     `rig.setGlance({left:inp.glanceLeft, right:inp.glanceRight})`;
     seat: `if (mode==='cockpit') rig.adjustSeat((fore-aft)*0.25*dt, (up-down)*0.18*dt)`;
     edges: `if (input.consume('virtualMirror')) rig.toggleVirtualMirror();`
     `if (input.consume('seatReset')) rig.resetSeat();`
   - Settings screen: add rows for the new actions; seat sliders could
     bind `getSeat()/setSeat()` per class.

## Verification

- `node --check src/core/cameras.js` OK. `node --test tests/*.test.js`
  51/51 pass.
- Headless numeric probe (vendor three, stub window/localStorage):
  base gaze 0°, glance R gaze +71.4° (yaw 1.255→1.26), L −71.4°, both
  −180°, release settles 0°, look-back+glance-back −180° (no double).
  Seat U+I held 1 s → fore +0.25, up +0.18, eye Δz −0.25/Δy +0.18,
  persisted JSON written, clamp at 0.30/0.20, formula seat independent,
  fresh rig reloads road seat from storage. Mirror strip at 1280×720 =
  viewport (448,655,384,58) = x35%/w30%/top1%/h8% ✓, mirror vFOV 12.5°,
  renderer state restored after.
- Browser shot skipped: harness flock busy + RAM tight (506 MiB avail);
  shot is optional and mirror wouldn't show pre-wiring anyway. Re-shoot
  after coordinator adds the `renderMirror` call: cockpit, hold X, F11.

## Gaps / risks

- Mirror = one extra full scene draw per frame (strip res caps pixels,
  not draw calls). On quality=low consider `mirrorEvery:2` or disabling;
  not measured in-browser (lock busy). Colour: RT texture colour space
  left default + `toneMapped:false` on quad — may differ slightly from
  main view; check in the post-wiring shot.
- Mirror cam behind bumper is a cheat (no own-car occlusion, sees cars
  already alongside the rear quarter). AC virtual mirror is eye-based
  with own car hidden; matching that needs a player-group hide/layers
  hook from game.js.
- Glance angle fixed 72° all classes; no per-class/blind-spot tuning, no
  gamepad glance (right-stick X is free — input team could map it to
  `setGlance`), no touch glance buttons.
- Seat lateral (X) adjust not implemented (task: fore/aft/up/down);
  pitch is API-only. Seat keys inert outside cockpit by design.
- Two CameraRig instances would both self-listen (game has one);
  `opts.keys=false` + `dispose()` provided for the input.js handover.
