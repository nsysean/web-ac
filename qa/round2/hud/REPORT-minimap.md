# WEB-AC round2 T5-A5 — minimap fidelity

Scope honoured: only `src/ui/minimap.js` edited (+ this report). No git.
Sources: `qa/reviewers/hud-timing/REPORT.md` minimap notes,
`recon/hud/minimap-flags-penalties-pit.md`, `recon/hud/audit-standings-minimap.md`.

## Already present (kept, not regressed)
Thick ribbon (white edge + dark asphalt + dashed centreline, width from
`trackDef.width` clamped 5–13px), chequered start/finish band perpendicular
to travel, sector split ticks, yellow-sector arc, player dot (red, white
ring, heading tick, painted last), white leader dot, north indicator,
20 Hz throttle + signature skip, HiDPI backing store, same Catmull-Rom as
`world/track.js` so dots stay on the ribbon.

## Added
- **Sector colouring (always-on)**: muted per-sector band inside the asphalt
  rim — S1 `#4da3ff`, S2 `#ffb84d`, S3 `#b07dff`, S4 `#3ddc97`, cycling —
  plus upright `S1..Sn` labels at sector midpoints offset outward from the
  centroid. Yellow-flag sector overrides full-width yellow (colour band
  skipped there). Toggle: `sectorColors:false` (ctor / update opts / settings).
- **Sector spans data-driven**: `trackDef.sectorBoundaries` or
  `trackDef.checkpoints` (lap fractions from start, e.g. `[.25,.5,.75]`) used
  for arcs/ticks/labels when they agree with `sectorCount`; otherwise equal
  splits (director quarters via hud's `lap.sectorCount`, unchanged).
- **Rotation modes**: `setRotationMode('north'|'heading')`,
  `toggleRotationMode()`, `rotationMode` getter; also ctor/update/settings.
  Heading-up rotates the whole circuit about the panel centre so the player
  heading points up, eased (time-based, ~130 ms time constant, shortest-arc)
  with a fill factor from the exact rotated bounding box (capped 0.35–1.5)
  so it fills the panel Grasscutters-style. Similarity transform only —
  aspect never stretches. Dot/label sizes counter-scale; sector labels stay
  upright; the `N` arrow swings to true north. Redraw 33 ms in heading mode
  (50 ms north), and easing self-drives paints if `update()` goes quiet
  (paused toggle still animates; timer cleared on unmount).
- **Leader marker**: gold ring + chevron above the P1 dot (AI or player),
  on top of the existing white leader fill. Also: `inPit` dots dimmed,
  `lapsDown > 0` blue tint (recon lapped colour), both in the redraw signature.
- **Size/opacity settings hook**: `setOpacity(0.15..1)` (+ getter),
  `applySettings(settings)` accepting `{minimap:{size,opacity,
  rotationMode|mode,sectorColors}}`, flat `{minimapSize,minimapOpacity,
  minimapRotationMode}`, or the minimap object itself; `size <= 3` is a
  ×180 multiplier (0.5–1.5x convention). Same keys accepted in ctor opts
  (`opts.settings`, `opts.opacity`, `opts.rotationMode`) and per-frame
  `update(positions, {settings|rotationMode|opacity|size|sectorColors})`.
  Minimap owns no storage — hud/settings owner wires persistence.
- **Correct aspect, all tracks, data-driven**: new pure export
  `minimapFit(trackDef, size, padding?)` — uniform scale from the sampled
  outline bounds unioned with `trackDef.bounds`/`mapBounds` when shipped,
  centred, and ribbon-aware (two-pass fit reserves ribbon + white-edge
  thickness, so the thick outline is never clipped on elongated tracks).
  `_rebuildTransform` now uses it; no per-track constants anywhere.
  `outlineOrient` (select-screen chip orientation) deliberately ignored —
  north-up dots must match world coordinates.

## Verification
- `node --check src/ui/minimap.js` — OK.
- Node fit audit, all 7 tracks in `src/data/tracks.js` at 180px: drawn
  outline+ribbon fits panel in every case (max extent 147.6px of 180);
  aspects Monza 0.624, Spa 0.879, Brands 1.365, Silverstone 1.789,
  Imola 1.451, Zandvoort 1.206, Red Bull Ring 1.053. Synthetic elongated
  new track (aspect 5.38, custom `sectorBoundaries:[.4,.75]`,
  `startProgress:.3`): aspect error ~1e-15, spans 0.40/0.35/0.25 honoured.
  Degenerate/null trackDef: safe fallback fit.
- Node fake-DOM logic test: ctor settings `{size:1.25, opacity:.7,
  rotationMode:'heading'}` → 225px/0.7/heading; heading east (π/2) eases
  map angle to −90.0°; flat settings + toggle + unmount all behave.
- Browser shot: **skipped** — harness flock (`/tmp/webac-browser.lock`)
  held by another reviewer and MemAvailable ~510 MiB at check time.
  Needs one visual pass (north Monza + heading-up Spa) when the queue frees.

## Wiring left for hud/settings owner (not edited here)
`hud.js` still constructs `new MinimapClass(trackDef)` and passes only
`{yellowSectors, sectorCount}` — defaults are north-up, sector colours on,
opacity 1, 180px in the 168px slot. To expose the hook: pass
`settings` through `update()` opts (one line) and add settings-screen rows
(size/opacity/rotation) + a toggle binding calling `toggleRotationMode()`.
