# WEB-AC

## ▶ Play now: <https://ensy.zip/web-ac/>

**An Assetto Corsa-style racing simulator that runs entirely in the browser** — no
install, no build step, no downloads. The live build is served from GitHub Pages at the
link above; every push to `main` redeploys it.

Built with [Three.js](https://threejs.org/) (vendored) and vanilla ES modules. The
driving model, circuits, cockpits, scenery, UI and audio are original: each circuit is
an original spline-based approximation scaled to its real lap length, and all audio is
synthesized in code with no samples. Car names and headline specifications, circuit
names, lengths and corner names are factual reference data. The real 3D car bodies are
open-source `.glb` models bundled under `assets/cars/` — per-file upstream sources, yaw
offsets and node tweaks are recorded in
[`assets/cars/manifest.json`](assets/cars/manifest.json), and third-party asset credits
and licences are listed in [`assets/CREDITS.md`](assets/CREDITS.md).

> WEB-AC is an original homage to the genre. It is not affiliated with, endorsed by, or
> connected to Kunos Simulazioni or Assetto Corsa, and it contains no assets, logos,
> fonts, music, or UI text from any commercial game.

| | |
|---|---|
| **Play** | <https://ensy.zip/web-ac/> (GitHub Pages) |
| **Stack** | Three.js (vendored in `vendor/`) · vanilla ES modules · DOM UI over canvas |
| **Build step** | None — serve the folder statically and play |
| **Input** | Keyboard · gamepad · touch |
| **Audio** | Fully synthesized (Web Audio) — no samples |
| **Cars / tracks** | 48 cars on 45 bundled `.glb` models · 13 circuits with sculpted 3D terrain & elevation |
| **Persistence** | Settings, best laps, seat position and event progress in `localStorage` |

---

## Run it locally

Any static file server works. From the project root:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000> in your browser.

Alternatives:

```sh
npx serve .            # Node
php -S localhost:8000  # PHP
node scripts/qa.mjs --serve-only   # repo QA server: / and /web-ac/ subpath
```

> **Note:** opening `index.html` directly via `file://` will **not** work. The game uses
> ES modules and an import map, which browsers only load over `http://` / `https://`.
> Always serve it. All asset paths are relative, so the game also works from a subpath
> such as the GitHub Pages deployment at `/web-ac/`.

No dependencies need to be installed to play — Three.js and all assets are vendored in
`vendor/` and `assets/`.

---

## The game

Flow: **main menu → car / track / race setup** (mode, opponents, laps, time of day,
weather, assists, livery colour) **→ countdown with start lights → race → results**.
The menu's **Drive** entry opens the session-type picker; **Career** and **Special
Events** open their own series and event screens.

### Modes

- **Practice** — free running with no pressure; learn the car and circuit.
- **Hotlap** (Time Trial) — solo hotlapping against the clock with a ghost of your best
  lap and a live delta. Best laps are stored per car/track in `localStorage`.
- **Time Attack** — gate-based score attack over three sector gates per lap. The first
  lap calibrates the clock; after that every gate scores points from your improvement
  over the previous lap's same sector and tops the run clock up, while off-track
  excursions, contact and dawdling on straights cost points. Running the clock to zero
  before a gate ends the run.
- **Drift** — chain-scored drifting: points accrue from slip angle × speed and bank
  when the car straightens for a grace window; direction changes while sliding build a
  combo multiplier, spins / off-track / hard impacts void the unbanked chain, and
  level-ups add time.
- **Drag** — staged launch against the tree (sportsman or pro), scored on reaction
  time, elapsed time and trap speed with 60 ft / 330 ft / 1/8 mile / 1000 ft / 1/4 mile
  splits, red-light fouls and a best-of series.
- **Quick Race** — grid start against up to 11 AI opponents (12 cars total, same class
  as your car), 1–50 laps, countdown, checkpoints, lap/sector timing, live delta,
  standings with gaps, wrong-way and track-cutting detection (cut laps are invalidated
  and penalised), finish classification and a results screen.
- **Race Weekend** — set a qualifying lap to earn your grid slot, then race.
- **Career** — 27 series and 175 events (57 single events + 118 championship rounds)
  across Novice, Trofeo, GT and Formula tiers. Race events grade P1/P2/P3 as
  gold/silver/bronze; single-series medal quotas and championship points goals unlock
  the next series. Where no verified target exists the UI shows `--` rather than a
  guessed number, and any car/track fallback is flagged in `src/data/career.js`.
- **Special Events** — 102 events (82 AC console reference events + 20 curated Round-6
  showcase events across the expanded roster and circuits) across Drift, Time Attack,
  Hotlap and Race with bronze/silver/gold medals where targets are published (unpublished
  targets display as `—`). Progress persists in `localStorage`.

Race setup also covers session conditions: time of day (08:00–18:00 clock in setup),
weather presets (Heavy Fog, Light Fog, Clear, Mid Clear, Light Clouds, Mid Clouds,
Heavy Clouds, Rain), opponent count, lap count, grip preset, and assists (below).

### Cars — 48-car roster, 45 bundled `.glb` models

Real roster names and headline specs drive the physics (power, torque, mass, gear
ratios and final drive, redline, top speed, tyre grip, downforce, braking), so classes
genuinely drive differently. Each car has multiple selectable colours and a cockpit
view. The exterior body is a real 3D `.glb` model loaded by `src/world/carAssetLoader.js`
through the vendored Three.js r188 `GLTFLoader` with `DRACOLoader` and `MeshoptDecoder`,
with clearcoat `MeshPhysicalMaterial` paint, contact shadows, suspension roll/pitch/heave,
unsprung hub-centered wheel pivots, and a studio `PMREMGenerator` showroom preview;
if a model cannot be loaded the procedural body from `carMesh.js` is used instead.
Several roster entries share a bundled model — the exact car → file mapping with yaw
offsets and hidden nodes lives in [`assets/cars/manifest.json`](assets/cars/manifest.json).

| Car | Class | Power | Mass | Drive |
|---|---|---:|---:|---|
| Abarth 500 Assetto Corse (2014) | Road | 195 hp | 930 kg | FWD |
| BMW M3 E92 (2011) | Road | 414 hp | 1,605 kg | RWD |
| Ferrari 458 Italia (2010) | Road | 570 hp | 1,573 kg | RWD |
| Nissan GT-R Nismo (2015) | Road | 592 hp | 1,750 kg | AWD |
| BMW Z4 GT3 (2013) | GT3 | 530 hp | 1,265 kg | RWD |
| McLaren MP4-12C GT3 (2013) | GT3 | 500 hp | 1,245 kg | RWD |
| Mercedes-Benz SLS AMG GT3 (2011) | GT3 | 520 hp | 1,265 kg | RWD |
| Ferrari SF15-T (2015) | Formula | 840 hp | 702 kg | RWD |
| Ferrari 312T (1975) | Classic | 495 hp | 606 kg | RWD |
| BMW M3 E30 Drift (1990) | Drift | 343 hp | 1,150 kg | RWD |
| Lotus Elise SC (2008) | Road | 217 hp | 929 kg | RWD |
| KTM X-Bow R (2011) | Road | 300 hp | 795 kg | RWD |
| Mazda MX-5 NA (1994) | Road | 130 hp | 1,040 kg | RWD |
| Toyota GT86 (2012) | Road | 200 hp | 1,250 kg | RWD |
| BMW M3 E30 (1990) | Road | 238 hp | 1,200 kg | RWD |
| Audi Sport quattro (1984) | Road | 306 hp | 1,298 kg | AWD |
| BMW 1M Coupé (2011) | Road | 340 hp | 1,495 kg | RWD |
| Lotus Exige S V6 (2012) | Road | 345 hp | 1,176 kg | RWD |
| Ferrari 488 GT3 (2016) | GT3 | 550 hp | 1,260 kg | RWD |
| Porsche 911 GT3 R (2016) | GT3 | 500 hp | 1,220 kg | RWD |
| Audi R8 LMS (2016) | GT3 | 500 hp | 1,270 kg | RWD |
| Lamborghini Huracan GT3 (2015) | GT3 | 550 hp | 1,240 kg | RWD |
| Lotus Type 49 (1967) | Classic | 410 hp | 575 kg | RWD |
| Mazda 787B (1991) | Classic | 690 hp | 845 kg | RWD |
| Ferrari LaFerrari (2014) | Road | 963 hp | 1,365 kg | RWD |
| McLaren P1 (2013) | Road | 916 hp | 1,495 kg | RWD |
| Porsche 911 GT3 RS (2015) | Road | 500 hp | 1,420 kg | RWD |
| Pagani Huayra (2012) | Road | 720 hp | 1,350 kg | RWD |
| Alfa Romeo 4C (2013) | Road | 240 hp | 895 kg | RWD |
| Nissan Skyline GT-R R34 (1999) | Road | 280 hp | 1,560 kg | AWD |
| Toyota AE86 Drift (1984) | Drift | 140 hp | 940 kg | RWD |
| Ferrari F40 (1987) | Classic | 478 hp | 1,365 kg | RWD |
| Toyota Supra MK4 (1997) | Road | 320 hp | 1,560 kg | RWD |
| Honda NSX-R (1992) | Road | 276 hp | 1,230 kg | RWD |
| Mazda RX-7 FD (1992) | Drift | 255 hp | 1,270 kg | RWD |
| Nissan Silvia S15 Drift (1999) | Drift | 250 hp | 1,240 kg | RWD |
| Ford Mustang GT3 (2012) | GT3 | 530 hp | 1,280 kg | RWD |
| Aston Martin Vantage GT3 (2019) | GT3 | 535 hp | 1,285 kg | RWD |
| Lamborghini Aventador SVJ (2019) | Road | 770 hp | 1,525 kg | AWD |
| Porsche 918 Spyder (2014) | Road | 887 hp | 1,674 kg | AWD |
| McLaren Senna (2018) | Road | 789 hp | 1,374 kg | RWD |
| Audi R18 LMP1 (2016) | GT3 | 680 hp | 875 kg | AWD |
| Aston Martin AMR23 (2023) | Formula | 1,000 hp | 798 kg | RWD |
| McLaren MCL60 (2023) | Formula | 1,000 hp | 798 kg | RWD |
| Ford GT40 Mk II (1966) | Classic | 485 hp | 1,020 kg | RWD |
| Mercedes-Benz 190E 2.5-16 Evo II (1990) | Classic | 235 hp | 1,340 kg | RWD |
| BMW M4 CSL (2022) | Road | 543 hp | 1,625 kg | RWD |
| Chevrolet Corvette C8 (2020) | Road | 490 hp | 1,530 kg | RWD |

Some figures are calibrated estimates where the reference data is approximate or blank;
see the header of `src/data/cars.js` for sources and notes.

### Tracks — 13 circuits with sculpted 3D terrain and left/right pit lanes

Each circuit is built procedurally from a closed spline scaled to the real lap length,
seated inside a continuous vertex-coloured 3D heightfield terrain mesh with biome
palettes, FIA white edge lines, a rubbered racing groove, post-mounted chevron apex
boards, elevated 3D grass, grounded trees/structures, continuous two-ring mountain
horizons (plus a snow-capped Mt. Fuji peak at Fuji Speedway), a Rayleigh/Mie procedural
sky with 3D rain streaks, elevated wet-asphalt reflections with puddle variation, and a
motorsport HUD minimap with a checkered start/finish bar and directional player chevron.
Driving features include clean cockpit mode with car-coloured bonnets/Formula nose cones
and gloved hands, slipstream drafting, exhaust backfire flames, treaded skidmarks with
heat tint, Wankel rotary audio, Helicorsa-style proximity radar, one-click garage setup
presets, results sector/consistency telemetry, and Photo Mode film grading. Elevation
drives the 3D road mesh, kerbs, pit lane, car height, ghost and replay playback, and
vehicle/AI grade. Corner names and order follow the real layouts; the geometry itself is
an original approximation, so apex positions are close in spirit rather than surveyed.

| Circuit | Country | Length | Direction | Pit lane |
|---|---|---:|---|---|
| Autodromo Nazionale Monza | Italy | 5.793 km | Clockwise | Right |
| Spa-Francorchamps | Belgium | 7.004 km | Clockwise | Right |
| Brands Hatch Indy | UK | 1.929 km | Clockwise | Right |
| Silverstone GP | UK | 5.891 km | Clockwise | Right |
| Autodromo Enzo e Dino Ferrari (Imola) | Italy | 4.909 km | Anti-clockwise | Left |
| Circuit Zandvoort | Netherlands | 4.259 km | Clockwise | Right |
| Red Bull Ring | Austria | 4.318 km | Clockwise | Right |
| Nürburgring GP-Strecke | Germany | 5.148 km | Clockwise | Right |
| WeatherTech Raceway Laguna Seca | USA | 3.602 km | Anti-clockwise | Left |
| Autódromo José Carlos Pace (Interlagos) | Brazil | 4.309 km | Anti-clockwise | Left |
| Mount Panorama Circuit (Bathurst) | Australia | 6.213 km | Anti-clockwise | Left |
| Fuji Speedway | Japan | 4.563 km | Clockwise | Right |
| Tsukuba Circuit | Japan | 2.045 km | Clockwise | Right |

### Driving model

- Bicycle-model vehicle physics with tyre grip/slip, weight transfer, aerodynamic drag
  and downforce (grip grows with speed in the formula and GT3 cars), and 3D track
  grade.
- Drivetrain with per-car gear ratios and final drive; automatic or manual shifting,
  clutch input, handbrake, and reverse.
- Surface-dependent grip: asphalt, kerbs, grass, gravel, and pit lane behave
  differently; rain reduces grip further.
- Collisions with barriers and other cars.
- Pit lane with pit limiter, pit boxes and race pit stops (tyres, fuel, repairs) planned
  from the Quick-Pit panel.
- AI opponents race the same class of car on a racing line with braking zones, launch
  reaction delay, and elevation-aware speed targets.

### HUD, cameras, replay

- AC-style HUD: speedometer / gear / RPM cluster, lap and sector times, delta bar, race
  position and standings, minimap (north-up or heading-up, live size/opacity/sector
  colours), tyre / damage / fuel / pedal / input apps, G-Meter app, mode HUDs for
  Drift, Time Attack and Drag, Quick-Pit HUD, `F9` bottom position stripe, `Tab`
  hold-leaderboard, and toggleable 3D ideal racing line (`Ctrl+I`).
- Cameras (`C` to cycle): chase, chase-far, cockpit, hood, bumper, and TV/trackside;
  live FOV (10–120°), glance speed, lateral/vertical/longitudinal G-force, shake,
  horizon lock, virtual wheel hide/lock/limit, hold `B` to look back, hold `Z` / `X`
  to glance left / right (both together glance back), `F11` or `V` toggles the virtual
  rear-view mirror, and in the cockpit `U` / `O` / `I` / `K` move the seat with `Y` to
  reset it.
- Replay recording/playback with 3D elevation, full `0.1×`–`5×` speeds + rewind, green
  lap marker jumps, browser save + JSON export/import (Replays menu), and photo mode
  (`F8`).
- Environment: time of day, fog/cloud/rain weather, headlights, shadows, 3D skidmarks
  and tyre smoke/particles that follow the road surface, plus live PostFX controls
  (effect preset, glare, saturation, exposure `PgUp`/`PgDn`, crepuscular rays, FXAA).
- Synthesized audio throughout on an 8-bus unity mixer (engine, tyres with skid-onset
  control, surfaces, wind, ambient, UI, music, master): engine note from RPM and load
  (per engine archetype, with limiter and pit-limiter stutter), tyre scrub and skid,
  kerb rumble, wind, ambient and music, UI clicks. No samples.

### Assists and settings

Assists are adjustable both in race setup and in Settings → Realism. Both screens read
the same `ASSIST_PRESETS` table in `src/core/settings.js` (single source of truth), so
a preset means the same thing everywhere:

- **Gamer** — every aid on (ABS, traction control, auto gearbox, auto clutch/blip,
  ideal line, tyre blankets), stability 100%, no damage.
- **Racer** — ABS and traction control in factory mode, manual gears with auto
  clutch/blip, stability 50%, damage 50%.
- **Pro** — driving aids off with factory ABS/TC retained, stability 0%, full damage.
- **Custom** — selected automatically as soon as a row differs from a preset.

Assist rows include **ABS**, **traction control**, **automatic gearbox**, **stability
control** (0–100%), **ideal line**, **damage**, **fuel consumption**, **tyre wear**,
**tyre blankets**, **slipstream** and **penalties**.

Settings (persisted in `localStorage`) also cover: graphics quality
(Low / Medium / High / Ultra — shadows, reflections, scenery density), default time of
day and weather, field of view (10–120°), speed units (km/h or mph), HUD on/off,
minimap size / opacity / rotation (north-up or heading-up), master and music volume,
virtual mirror, and fully rebindable keyboard controls. Your last race setup (mode,
car, track, colour, opponents, laps, conditions) is remembered too.

---

## Controls

Default keyboard bindings (all rebindable in Settings → Controls; arrow keys always
work as a fallback for throttle/brake/steering):

| Input | Action |
|---|---|
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake (and reverse at a standstill) |
| `A` `D` / `←` `→` | Steer left / right |
| `Space` | Handbrake |
| `E` / `Q` | Shift up / shift down (manual gears) |
| `Shift` (left) | Clutch |
| `C` | Cycle camera (chase → chase-far → cockpit → hood → bumper → TV) |
| `B` | Look back (hold) |
| `Z` / `X` | Glance left / right (hold; both = glance back) |
| `F11` or `V` | Toggle virtual mirror |
| `U` / `O` | Seat forward / back (hold, cockpit view) |
| `I` / `K` | Seat up / down (hold, cockpit view) |
| `Y` | Reset seat position (cockpit view) |
| `M` | Quick-Pit menu (tyres, fuel, repairs) |
| `P` | Pit limiter |
| `H` / `Ctrl+H` | Toggle HUD / hide HUD apps |
| `Ctrl+I` | Toggle 3D ideal racing line |
| `Ctrl+L` | Toggle driver names preference |
| `F9` | Cycle bottom position stripe (Off / Leader / Interval) |
| `Tab` | Hold for full-field leaderboard |
| `PgUp` / `PgDn` | Adjust exposure ±5% live |
| `L` | Headlights |
| `R` | Reset car to track |
| `F8` | Photo mode |
| `Esc` | Pause / menu |

**Gamepad** (standard mapping): left stick steers (with deadzone/expo), RT/LT are
analogue throttle/brake, RB/LB shift up/down, B is handbrake, A is clutch, Y cycles
camera, X resets the car, Start pauses, Back/Select opens photo mode, right stick
pulled down (or R3) looks back, D-pad steers/shifts as a fallback. Rumble is used
where the pad supports it.

**Touch:** on-screen driving controls (steering, throttle, brake, gears, handbrake,
look back) appear on touch devices.

Keyboard steering is speed-sensitive: calmer and quicker to centre at speed.

---

## Architecture

Vanilla ES modules, wired together in `src/main.js` and loaded from `index.html` via an
import map (`three` → `./vendor/three.module.js`). Pure modules (physics, timing, race
modes, data, settings, UI state helpers) never import Three.js, so they can be
unit-tested directly in Node.

```
web-ac/
├── index.html            # entry point, boot screen + import map
├── .nojekyll             # GitHub Pages: serve files as-is
├── assets/
│   ├── cars/             # 25 .glb car models + manifest.json (car id → file map)
│   ├── sky/ tex/ ...     # HDRI skies and PBR ground textures (Poly Haven, CC0)
│   └── CREDITS.md        # third-party asset credits & licences
├── vendor/
│   ├── three.module.js, three.core.js    # vendored Three.js (no npm, no bundler)
│   ├── loaders/          # GLTFLoader, DRACOLoader, HDRLoader, RGBELoader
│   ├── libs/             # meshopt_decoder.module.js
│   ├── utils/            # BufferGeometryUtils, SkeletonUtils
│   └── draco/            # Draco decoder (wasm + js)
├── src/
│   ├── main.js           # bootstrap
│   ├── core/             # game state machine + integration (game.js), input
│   │                     #   (keyboard/gamepad/touch), settings + persistence
│   │                     #   (ASSIST_PRESETS), events, cameras + camera effects, utils
│   ├── physics/          # vehicle, tyres, drivetrain, collisions, setup
│   ├── data/             # cars.js, tracks.js, career.js, specialEvents.js
│   ├── world/            # track builder (elevation, pitSide), scenery, environment,
│   │                     #   grass, skidmarks, particles, carMesh + carAssetLoader,
│   │                     #   cockpit, postfx, wetReflection
│   ├── race/             # race director, AI, timing, ghost, replay,
│   │                     #   modes.js (Drift / Time Attack / Drag scorers + medals)
│   ├── ui/               # main menu, car/track/race setup, results, settings,
│   │                     #   HUD, delta bar, minimap, HUD apps (Quick-Pit, G-Meter),
│   │                     #   touch controls, replay UI, photo mode, ui.css
│   └── audio/            # synthesized engine, SFX, ambient, music, audio context
├── tests/                # Node unit tests (node:test): physics, timing, modes,
│                         #   gear, setup, pit, controls, delta, tracks, smoke
├── recon/ docs/          # research notes, audit logs
├── scripts/qa.mjs        # static checks + /web-ac/ server self-test + screenshots
└── qa/                   # QA screenshots / reviewer captures
```

Module APIs and file ownership are specified in [`CONTRACT.md`](CONTRACT.md); scope and
the definition of done are in [`BRIEF.md`](BRIEF.md); integration fixes are logged in
[`INTEGRATION.md`](INTEGRATION.md).

---

## Tests and QA

Unit tests cover the pure physics, timing, Drift / Time Attack / Drag scoring, setup,
pit, controls, data, settings and AI modules (plus a headless-drive smoke gate) and run
with Node's built-in test runner — no test dependencies to install:

```sh
node --test tests/*.test.js            # full pure-module suite
node --test tests/smoke.test.js        # 10-test integration smoke gate
node scripts/qa.mjs --no-screenshots   # static audit + /web-ac/ server self-test
node scripts/qa.mjs                    # also capture headless-browser screenshots
```

`scripts/qa.mjs` is zero-dependency ESM and never installs or downloads anything.
`--no-screenshots` is the fast gate and runs:

- manifest + import map checks, exact-file ESM import resolution across the module
  graph, and the pure-module audit (`src/physics/`, `src/data/`, `src/race/modes.js`
  and `src/race/timing.js` must never reach Three.js, directly or transitively);
- a `node --check` syntax pass over every `.js` file in `src/` and `tests/`;
- a relative-path audit for the `/web-ac/` Pages subpath, entry-point reachability and
  a TODO/stub marker scan;
- a local static-server self-test on `/web-ac/` (status, MIME, HEAD, query strings,
  404, subpath redirect) plus raw `../` / `%2e%2e` path-traversal probes.

Without `--no-screenshots`, the script drives host-installed Chrome, Edge or Chromium
headlessly over CDP (`--remote-debugging-pipe`) to capture menu, select and gameplay
screenshots; it discovers browsers per platform (on Windows: Chrome, Edge and Chromium
under `Program Files`, `Program Files (x86)` and `LocalAppData`; on macOS:
`/Applications/…`; on Linux: `/usr/bin/…`, `/snap/bin/…`, `/opt/meta-chromium/chrome`),
with `--chrome=/path` or `$CHROME_PATH` overriding discovery, and falls back to
playwright / puppeteer only if already importable. Useful flags: `--require-screenshots`,
`--serve-only`, `--port=8124`, `--subpath=/web-ac/`, `--out-dir=qa`, `--timeout=120`,
`--json`.

The smoke gate covers the original eight checks (car roster and gearing, circuits,
settings, utils, a headless 120 s AI drive, LapTimer, RaceDirector) plus GLB manifest
integrity (every roster car mapped, mapped paths present under `assets/cars/`, valid
`glTF` binary headers on every `.glb`) and Node imports of `src/race/modes.js`,
`src/data/career.js` and `src/data/specialEvents.js`.

---

## Credits

WEB-AC was built by an **agent swarm** commissioned by Cosmic in December 2026:

- **Recon swarms** — research teams covered the genre (UI/HUD layout, car classes and
  specs, circuit layouts, physics and assists, game modes, career and special events),
  producing the notes in `recon/`. Reference material was used for analysis only;
  nothing was copied into the game.
- **Build swarm** — 50 agents in 10 teams wrote the game against a shared module
  contract ([`CONTRACT.md`](CONTRACT.md)), each team owning disjoint files: core,
  physics, data/cars, world, race/AI, UI menus, HUD, audio, camera/replay, and
  integration.
- **Fidelity / QA waves** — follow-up agents replaced the placeholder roster with the
  real car and circuit data above, restyled the launcher menu, HUD and select screens,
  fixed the failing tests, added the real `.glb` car models and synthesized audio
  overhaul, and play-tested the game with automated browser reviewers.
- **Round-3 swarm** — Drift / Time Attack / Drag / Career / Special Events wiring,
  vehicle and AI 3D grade, exact director countdown, 3D skidmarks/particles and
  `pitSide`, Quick-Pit HUD, mode HUDs, G-Meter app, heading-up minimap, single-source
  assist presets, and the QA/test/documentation updates.

Third-party assets are credited in [`assets/CREDITS.md`](assets/CREDITS.md); car model
files and their per-file upstream sources are recorded in
[`assets/cars/manifest.json`](assets/cars/manifest.json) (`sources` and each model's
`source`). Three.js is © its respective authors and is vendored here under its MIT
licence.

---

## IP / original-assets note

Everything shipped in this repository is original or procedural — code, circuit
geometry, liveries, cockpit and scenery art, UI, and synthesized sounds — except for
third-party open-source / CC0 assets vendored under `assets/` and `vendor/`: Poly Haven
HDRIs and PBR textures (CC0), the bundled car `.glb` models whose per-file sources are
recorded in [`assets/cars/manifest.json`](assets/cars/manifest.json) (including the
Three.js examples `ferrari.glb`, MIT, and models from the `carros` repository), and the
Three.js loaders / Draco decoder / Meshopt decoder (MIT / Apache-2.0). See
[`assets/CREDITS.md`](assets/CREDITS.md) and
[`assets/cars/manifest.json`](assets/cars/manifest.json) for the exact list and
licences.
Factual reference data — car names and headline specifications, circuit names,
lengths, widths and corner names/order — informed the design and is cited in `recon/`
and in the headers of `src/data/cars.js` and `src/data/tracks.js`. Track geometry is
an original spline approximation scaled to real lap lengths, not a trace of any
surveyed layout. No models, textures, logos, fonts, music, or text from Assetto Corsa
or any other commercial game are included.
