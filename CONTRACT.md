# CONTRACT — module APIs + file ownership (build teams: do not edit files you don't own)

Stack: vanilla ES modules, three.js vendored at `vendor/three.module.js`, importmap in index.html
maps `three` -> `./vendor/three.module.js`. No build step. DOM UI over canvas. Node-testable pure
modules (physics, timing, data) must NOT import three.

## Shared shapes
```js
// Input (per frame, all 0..1 unless noted)
{ throttle, brake, steer /* -1..1, + = right */, clutch, handbrake:bool,
  gearUp:bool, gearDown:bool, lookBack:bool }
// Vehicle state (plain object, metres, radians, m/s)
{ x, z, heading, vx, vz, speedKmh, rpm, gear /* -1 R, 0 N, 1..n */, steeringAngle,
  slipAngleF, slipAngleR, wheelSpin:[fl,fr,rl,rr], gLat, gLong, fuel, damage }
// Surface sample
{ surface:'asphalt'|'kerb'|'grass'|'gravel'|'pit', grip:0..1.2, progress:0..1, lateral:metresFromCentre }
```

## Data (Team B3 owns src/data/)
- `cars.js`: `export const CARS` array of
  {id,name,brand,class:'road'|'gt3'|'formula'|'classic'|'drift',year,powerHp,torqueNm,massKg,
   drivetrain:'RWD'|'FWD'|'AWD',gears:[ratios],finalDrive,redlineRpm,idleRpm,topSpeedKmh,
   accel0_100,tyreGrip,downforce,brakePower,colors:[hex...],desc}
  Original names/brands inspired by classes, no real trademarks in `name`/`brand` fields shipped
  in UI (recon may record real cars; shipped roster is fictional-but-recognisable archetypes).
- `tracks.js`: `export const TRACKS` array of
  {id,name,country,lengthKm,controlPoints:[[x,z],...] /* closed loop, metres */,width,
   startProgress,desc}
  Fictional circuits inspired by real layouts (fast temple-of-speed style, technical GP style,
  short club style). Coordinates must produce a drivable, non-self-intersecting loop.

## Teams and owned files (5 agents per team, split files among them)
- B1 Core:      src/core/game.js, src/core/input.js, src/core/settings.js, src/core/events.js
- B2 Physics:   src/physics/vehicle.js, src/physics/tyres.js, src/physics/drivetrain.js,
                src/physics/collision.js, tests/physics.test.js
- B3 Data+Cars: src/data/cars.js, src/data/tracks.js, src/world/carMesh.js, src/world/cockpit.js
- B4 World:     src/world/track.js, src/world/scenery.js, src/world/environment.js, src/world/skidmarks.js
- B5 Race/AI:   src/race/director.js, src/race/ai.js, src/race/timing.js, tests/timing.test.js
- B6 UI menus:  src/ui/menu.js, src/ui/select.js, src/ui/results.js, src/ui/settingsScreen.js, src/ui/ui.css
- B7 HUD:       src/ui/hud.js, src/ui/minimap.js, src/ui/apps.js
- B8 Audio:     src/audio/engine.js, src/audio/sfx.js, src/audio/music.js (original synth only)
- B9 Camera:    src/core/cameras.js, src/race/replay.js, src/ui/photoMode.js
- B10 Integrate: src/main.js, index.html, README.md, tests/smoke.test.js, QA screenshots, final commit+push.
  B10 also vendors three.js and wires everything; B10 may patch any file ONLY to fix integration breaks,
  logging each patch in INTEGRATION.md.

## Key APIs (implement exactly; extra exports fine)
- physics/vehicle.js: `export class Vehicle { constructor(carDef, assists); reset(x,z,heading);
  step(dt, input, surface); state }`  assists={abs:bool,tc:bool,autoGear:bool,stability:0..1}
- world/track.js: `export function buildTrack(trackDef, scene)` ->
  { group, sampleSurface(x,z), racingLine:[{x,z,speed}], checkpoints:[progress...],
    gridSlots(n)->[{x,z,heading}], pitBox, startPose }
- world/carMesh.js: `export function buildCarMesh(carDef, colorHex)` -> THREE.Group with
  userData={wheels:[fl,fr,rl,rr], steeringWheel, brakeLights:[], headlights:[]};
  `export function syncCarMesh(group, vehicleState, dt)`
- race/ai.js: `export class AIController { constructor(skill /*0..1*/, racingLine); update(state, others)->input }`
- race/director.js: `export class RaceDirector { constructor(config, track, entries);
  update(dt, states); standings; phase:'countdown'|'running'|'finished'; lapInfo(i) }`
- race/timing.js: pure lap/sector/delta logic, node-testable.
- core/input.js: `export class Input { constructor(settings); poll()->input; consume(name)->bool }`
  keyboard+gamepad+touch (touch buttons rendered by HUD team via input.touchState).
- core/cameras.js: `export class CameraRig { constructor(camera); setMode(m); update(dt, state, track) }`
  modes: chase, chaseFar, cockpit, hood, bumper, tv.
- audio/engine.js: `export class EngineAudio { start(carDef); update(rpm, throttle, load); stop() }`
- ui/menu.js etc: each exports `mount(rootEl, game)` / `unmount()`; game exposes
  `game.startRace(config)`, `game.toMenu()`, `game.settings`, `game.events` (events.js bus).
- core/game.js: `export class Game { constructor(canvas, uiRoot); start() }` state machine:
  menu -> select -> loading -> countdown -> race <-> paused -> results; replay playback state.

## Recon teams (write only under recon/)
- R1 ui/       menus, launcher, car/track select, settings, showroom screenshots+layout notes
- R2 hud/      HUD + apps (speedo, timing, delta, tyres, standings, minimap) screenshots+behaviour
- R3 cars/     roster/classes/specs/interiors; data tables the build can adapt (fictionalised)
- R4 tracks/   circuit list, layouts, corner names, lengths, scenery/kerb/barrier reference
- R5 physics/  tyre model, assists, setup options, FFB, damage, weather (AC vs ACC), numbers
- R6 modes/    career, special events, race weekend, multiplayer, replay/photo, DLC/content list
Each recon agent: one topic file `recon/<team>/<topic>.md` (facts, layout measurements, colours,
fonts-by-description, what to replicate) + up to 8 images in `recon/images/<team>/` +
entries appended to `recon/<team>/sources.json` ({file,url,source,license-note,topic}).
Append to sources.json via read-modify-write of ONLY your own entries keyed by filename to avoid
clobbering teammates; if conflict, write `sources-<topic>.json` instead and coordinator merges.

## OVERRIDE — 02:10 HKT: exact clone
Real car/track names, specs and circuit layouts from recon are now the shipped data (supersedes
"fictional names" above). UI/HUD must match recon screenshot measurements. recon/images/ is
committed and pushed. Assets remain original/procedural, built to match reference exactly.
