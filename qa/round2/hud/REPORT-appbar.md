# T5-A1 — HUD app bar + desktops (round 2)

Scope honoured: only `src/ui/apps.js` (app-bar/desktop sections) + this report.
No git. Recon used: `recon/hud/stock-apps-deep.md` §0/§3,
`recon/hud/default-hud-layout-deep.md` §1.1–1.3. All icons are original
line glyphs drawn for WEB-AC; no stock art.

## What shipped

- **Right-edge hover app bar** (replaces the old horizontal toolbar):
  56px full-height strip parked off-canvas except a 6px sliver with a red
  divider; hovering the sliver (or keyboard-focusing a button) slides it in.
  Red chevron header, circular white-ring icon buttons (48px, red fill on
  hover/active per recon §1.1), tooltip extending left with a 6px red bar on
  its right edge, desktop selector dots (1–4) at the foot. The bar is
  appended to `<body>`, not the hud slot — hud.js hosts the app stack in a
  narrow left column whose CSS would squash/clip a fixed bar. Removed on
  `unmount()`. Hidden at ≤820px width, matching hud.js hiding the apps slot.
- **Apps listed = the 8 implemented apps**, under stock names in tooltips:
  Rankings (standings), Realtime (relative), Tyres, Damage, Pedals, Session,
  Gears, Input Graph (last two landed from a sibling T5 agent mid-task and
  are picked up automatically via `APP_IDS`). Click toggles visibility;
  `aria-pressed` tracks state. The other ~20 stock registry apps are not
  listed — no dead buttons for unimplemented apps.
- **4 virtual desktops, Ctrl+U cycles** (Shift+Ctrl+U backwards; chevron
  header and dots also switch). Each desktop has its own visibility,
  collapse and drag-position state. Toast announces `DESKTOP n / 4`.
  Defaults: D1 = caller opts (hud passes standings/relative/tyres/damage),
  D2 = tyres/pedals/gears/inputs/session, D3 = standings/relative/session,
  D4 = damage/pedals/tyres/gears.
- **Ctrl+H hides the app windows** (stock semantics); the edge bar still
  reveals on hover and clicking an app un-hides. Toast explains the way back.
  Form fields keep Ctrl+H/U. Note: this hides the apps only — speedo,
  minimap and timing live in hud.js, outside this task's file scope.
  Photo mode also binds Ctrl+H while active, so there both UIs hide together.
- **Persistence**: `localStorage['web-ac.apps.v1']` =
  `{v:1, desktop, desktops:[{visible, collapsed, pos}]}`; saved on toggle /
  collapse / drag-end / desktop switch, validated + clamped on load, all
  wrapped in try/catch (private mode degrades to defaults). A persisted
  layout wins over `options.visible` on later loads. Opt-outs:
  `options.persist=false`, `options.storageKey`, `options.resetLayout=true`,
  `options.desktop` (1–4 initial, pre-persistence).
- **Drag-to-move apps**: drag an app header (5px threshold, so plain click
  still collapses; post-drag click suppressed), clamped so a header slice
  stays on screen, double-click header resets position, `×` in the header
  closes the app (reopen from the bar). Position is a transform offset from
  the stack slot — the placeholder stays in the stack (cheap, no layout
  reflow); persisted per desktop.
- **API additions** (backwards compatible): `toggleApp(id, force?)`,
  `setDesktop(n)` (0-based, wraps), `setHudHidden(bool?)`, `resetLayout()`,
  `getDesktop()` (1–4), `isHudHidden()`. Callbacks: existing `onToggle` /
  `onCollapse` preserved, new `onDesktop(n1based)`, `onHudHidden(bool)`.

## Not done / known limits

- No pin/lock and no corner-resize (recon mentions both; out of task scope,
  drag + collapse + close cover the cheap 90%).
- Ctrl+H does not hide the non-app HUD (hud.js-owned; needs a hud.js hook
  if full-hide is wanted).
- Dragged apps keep their stack placeholder, so a moved app leaves a gap.
- No browser screenshot: RAM/flock discipline — verified with a Node DOM
  stub instead (below). A reviewer shot of the hover state at 1280×720 is
  still worthwhile.

## Verification

- `node --check src/ui/apps.js` — clean.
- DOM-stub test (14 assertions, all pass): bar mounts on body with 8
  buttons; D1 defaults from opts; bar click toggles; Ctrl+U → desktop 2
  layout, Shift+Ctrl+U back with D1 state intact; Ctrl+H hides, bar click
  un-hides; header drag moves app to `translate(120px,40px)` with
  post-drag click suppressed; persisted JSON shape; unmount removes bar;
  fresh `createApps` restores visibility + position from storage;
  `setDesktop`/`resetLayout` behave.
- Existing update paths untouched (standings/relative/tyres/damage/pedals/
  session/gears/inputs renderers unchanged); `visible`/`collapsed` are now
  per-desktop bindings the same update fns read.
