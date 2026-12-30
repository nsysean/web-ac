# WEB-AC round2 T8-A3 — settings breadth: Video + General

Scope honoured: edited only the Video/General sections of
`src/ui/settingsScreen.js` (plus the shared `row()` builder so its `desc`
argument actually renders — every other section passes `''`), additive
schema fields in `src/core/settings.js`, and this report. No git.
Recon: `recon/ui/settings-deep.md` (stock rows §1/§6, CM extras §1.5),
`settings-controls-graphics.md`, `audit-settings.md`.

Note: stock Video was already complete before this task (Display 10 /
Effects 12 / View 14 / Reflections 5 = 41 rows, matching recon §1), but
almost all of it was inert and unlabelled, and General had 3 rows with
the AC UI Modules list missing. This task therefore (a) added the
CM/engine breadth rows, (b) made rows live where the engine supports
it, and (c) labelled every remaining inert row in-row via `desc`.

## Row counts (rendered rows)

| Section | Before | After | Δ |
|---|---|---|---|
| Video > Display | 10 | 16 | +6 |
| Video > Effects | 12 | 15 | +3 |
| Video > View | 14 | 24 | +10 |
| Video > Reflections | 5 | 8 | +3 |
| **Video total** | **41** | **63** | **+22** |
| General | 3 | 12 | +9 |
| **In scope** | **44** | **75** | **+31** |

(Whole Options screen was already >110 rendered rows counting the 44
binding slots; Video+General now carry 75.)

## New rows

- Display: Shadows (master toggle), Render scale 50–200%, Refresh rate
  (CM), Fix resolution automatically (CM), Max. frame latency (CM),
  Mip LOD bias (CM).
- Effects: Skidmarks Off–Maximum, Skidmark lifetime 30–600 s,
  Exposure 50–150% (AC PgUp/PgDn).
- View: Default camera, Show HUD, Virtual mirror, Minimap
  size/opacity/rotation, Triple screen width/bezel/side-angle/distance
  (recon §1.3 in-session numerics).
- Reflections: Skybox reflection % (CM), Car reflections,
  Mirror field of view.
- General: UI Module ×8 (Standings/Relative/Tyres/Damage/Pedals/
  Session/Gears/Inputs — keys mirror `apps.js` APP_IDS, AC §6 list),
  Show driver names. Language stays, now labelled placeholder.

## Effective vs placeholder (honest labelling)

Live via `applyLiveVideo()` in the Video section (runs after
`commit()`, since `game.applyQuality()` resets pixel ratio/post/shadow
state from the quality tier; all steps guarded for menu backdrop where
particles/skidmarks/post may not exist yet):

- Effective now: Fullscreen Rendering (Fullscreen API on toggle),
  Anisotropic Filtering (loaded textures), Shadow Resolution (light
  shadow-map size 512–4096 + dispose), Shadows (`settings.shadows`,
  read by game.js), Render scale (pixel-ratio multiplier on the
  quality cap), World detail (existing quality mapping), Smoke
  generation (`particles.rateScale`), Skidmarks + lifetime
  (`marksEnabled`/`group.visible`/`markLifetimeS`), Enable
  post-processing + Overall effect quality (`post.setQuality`, Low =
  direct render), Color saturation + Effect preset (canvas filter;
  neutral = no filter), Exposure (`renderer.toneMappingExposure`),
  Field of View / Units / Default camera / Show HUD (existing engine
  reads), Virtual mirror (`cameraRig.virtualMirror`).
- Persisted + labelled placeholder in-row: Resolution, Rendering Mode
  (triple/VR), Vertical Sync, Framerate limit, MSAA (fixed at context
  creation), Refresh rate, Fix resolution, Max frame latency, Mip LOD
  bias, Show smoke in mirrors, Glare/DOF/Motion Blur/Crepuscular/Heat
  shimmer/FXAA (fixed post pipeline), Glance speed, G-force ×3, Camera
  shake, app overlapping, time gap, lock horizon, hide arms, virtual
  wheel ×3 (camera rig doesn't read settings.video), Minimap ×3
  (schema-ready; HUD never calls minimap.applySettings), Triple ×4,
  all Reflections rows incl. new Skybox/Car/Mirror FOV, Language
  (placeholder — UI stays English), UI Modules ×8 (apps desktop
  ignores them), Show driver names, Ignore display scaling.

Caveats: live-apply re-asserts on settings visit/change; a race
started later rebuilds particles/skidmarks/post from the quality tier,
so smoke/skidmark/post choices may need a settings revisit to re-apply
until game.js reads settings.video at scene build. Render scale is
likewise reset by any later applyQuality().

## Schema additions (additive, documented in settings.js)

`video`: refreshRateHz, fixResolutionAutomatically, renderScale,
shadows, maxFrameLatency, mipLodBias, skidmarks, skidmarkLifetime,
exposure, virtualMirror, tripleScreenWidth/Bezel/SideAngle/Distance,
skyboxReflection, carReflections, mirrorFov — each with validator
clamp/enum. `general`: showDriverNames, uiModules{8 booleans}.
`minimap{size,opacity,rotationMode}` was added here and merged with
the teammate's concurrent schema work (theirs added sectorColors +
flat-alias folding + top-level `shadows` synced with `video.shadows`;
final shape: size = multiplier of 180 px base, UI slider 0.5–1.5×).

## Verification

- `node --check src/ui/settingsScreen.js` ✓, `node --check
  src/core/settings.js` ✓ (re-run after teammate merge).
- Node round-trip: defaults validate (minimap size 1, shadows synced,
  8 uiModules); save/load preserves skidmarks/renderScale/
  virtualMirror/uiModules.tyres/minimap; junk clamps (renderScale
  999→200, minimap size 9→1.5).
- `node --test --test-name-pattern=settings tests/smoke.test.js` ✓.
  Full smoke suite has one unrelated failure (tracks:
  nurburgring-gp segment 242 duplicate point) — not settings.
- Not done: browser screenshot pass (no browser in this subagent);
  row counts verified by parsing the section append blocks.
