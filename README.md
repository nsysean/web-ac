# WEB-AC

## ▶ Play now: <https://ensy.zip/web-ac/>

**An Assetto Corsa-style racing simulator that runs entirely in the browser** — no
install, no build step, no downloads. The live build is served from GitHub Pages at the
link above; every push to `main` redeploys it.

Built with [Three.js](https://threejs.org/) (vendored) and vanilla ES modules. All
models, textures, liveries, cockpits, scenery, UI art and sounds are original and
procedural — generated in code, with synthesized audio and no samples. Car names,
headline specifications, circuit names, lengths and corner names are factual reference
data; the 3D geometry is our own spline-based approximation scaled to each circuit's
real length, not traced or ripped from any game.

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
| **Persistence** | Settings and best laps in `localStorage` |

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
```

> **Note:** opening `index.html` directly via `file://` will **not** work. The game uses
> ES modules and an import map, which browsers only load over `http://` / `https://`.
> Always serve it. All asset paths are relative, so the game also works from a subpath
> such as the GitHub Pages deployment at `/web-ac/`.

No dependencies need to be installed to play — Three.js is vendored in `vendor/`.

---

## The game

Flow: **main menu → car / track / race setup** (mode, opponents, laps, time of day,
weather, assists, livery colour) **→ countdown with start lights → race → results**.
The menu's **Drive** entry jumps straight into a Quick Race setup.

### Modes

- **Practice** — free running with no pressure; learn the car and circuit.
- **Time Trial** — hotlap against the clock, no traffic, with a ghost of your best lap
  and a live delta. Best laps are stored per car/track in `localStorage`.
- **Quick Race** — grid start against up to 11 AI opponents (12 cars total, same class
  as your car), 1–50 laps, countdown, checkpoints, lap/sector timing, live delta,
  standings with gaps, wrong-way and track-cutting detection (cut laps are invalidated
  and penalised), finish classification and a results screen.
- **Race Weekend / Qualifying** — set a qualifying lap to earn your grid slot, then race.

Race setup also covers session conditions: time of day (08:00–18:00 clock in setup),
weather presets (Heavy Fog, Light Fog, Clear, Mid Clear, Light Clouds, Mid Clouds,
Heavy Clouds, Rain), opponent count, lap count, and assists (below).

### Cars — 12-car roster

Real Assetto Corsa roster names and headline specs drive the physics (power, torque,
mass, gear ratios and final drive, redline, top speed, tyre grip, downforce, braking),
so classes genuinely drive differently. Models and liveries are original/procedural;
each car has multiple selectable colours and a cockpit view.

| Car | Class | Power | Mass | Drive |
|---|---|---:|---:|---|
| Abarth 500 Assetto Corse (2014) | Road | 195 hp | 930 kg | FWD |
| BMW M3 E92 (2011) | Road | 414 hp | 1,605 kg | RWD |
| Ferrari 458 Italia (2010) | Road | 570 hp | 1,573 kg | RWD |
| Nissan GT-R Nismo (2015) | Road | 592 hp | 1,750 kg | AWD |
| Lotus Elise SC (2008) | Road | 217 hp | 929 kg | RWD |
| KTM X-Bow R (2011) | Road | 300 hp | 795 kg | RWD |
| BMW Z4 GT3 (2013) | GT3 | 530 hp | 1,265 kg | RWD |
| McLaren MP4-12C GT3 (2013) | GT3 | 500 hp | 1,245 kg | RWD |
| Mercedes-Benz SLS AMG GT3 (2011) | GT3 | 520 hp | 1,265 kg | RWD |
| Ferrari SF15-T (2015) | Formula | 850 hp | 702 kg | RWD |
| Ferrari 312T (1975) | Classic | 495 hp | 606 kg | RWD |
| BMW M3 E30 Drift (1990) | Drift | 343 hp | 1,150 kg | RWD |

Some figures are calibrated estimates where the reference data is approximate or blank
(notably GT3 race-trim power); see the header of `src/data/cars.js` for sources and
notes.

### Tracks — 3 circuits

Each circuit is built procedurally from a closed spline scaled to the real lap length,
with kerbs, barriers, grandstands, trees, start lights, and a pit lane. Corner names
and order follow the real layouts; the geometry itself is an original approximation,
so apex positions are close in spirit rather than surveyed.

| Circuit | Country | Length | Corners include |
|---|---|---:|---|
| **Autodromo Nazionale Monza** | Italy | 5.793 km | Variante del Rettifilo, Curva Grande, Variante della Roggia, Lesmo 1 & 2, Variante Ascari, Parabolica (Alboreto) |
| **Spa-Francorchamps** | Belgium | 7.004 km | La Source, Eau Rouge-Raidillon, Kemmel Straight, Les Combes, Bruxelles, Pouhon, Stavelot, Blanchimont, Bus Stop |
| **Brands Hatch Indy** | UK | 1.944 km | Paddock Hill Bend, Druids, Graham Hill Bend, Surtees, Clearways-Clark Curve |

### Driving model

- Bicycle-model vehicle physics with tyre grip/slip, weight transfer, and aerodynamic
  drag and downforce (grip grows with speed in the formula and GT3 cars).
- Drivetrain with per-car gear ratios and final drive; automatic or manual shifting,
  clutch input, handbrake, and reverse.
- Surface-dependent grip: asphalt, kerbs, grass, gravel, and pit lane behave
  differently; rain reduces grip further.
- Collisions with barriers and other cars.
- AI opponents race the same class of car on a racing line with braking zones and
  launch reaction delay.

### HUD, cameras, replay

- AC-style HUD: speedometer / gear / RPM cluster, lap and sector times, delta bar,
  race position and standings, minimap, and tyre/damage-style apps.
- Cameras (`C` to cycle): chase, chase-far, cockpit, hood, bumper, and TV/trackside,
  plus hold-to-look-back.
- Replay recording/playback and a photo mode (`F8`).
- Environment: time of day, fog/cloud/rain weather, headlights, shadows, skidmarks,
  and tyre smoke.
- Synthesized audio throughout: engine note from RPM and load (per engine archetype),
  tyre scrub and skid, kerb rumble, wind, ambient and music, UI clicks. No samples.

### Assists and settings

Assists are adjustable both in race setup and in Settings → Realism, with AC-style
presets — **Gamer** (everything on, full stability), **Racer** (ABS + traction control,
manual gears, half stability), **Pro** (all assists off), and **Custom** (derived
automatically when your choices stop matching a preset):

- **ABS** — anti-lock braking
- **Traction control** — limits wheelspin out of corners
- **Automatic gearbox** — off means manual shifting with the gear keys
- **Stability control** — 0–100% slider; helps catch slides

Settings (persisted in `localStorage`) also cover: graphics quality
(Low / Medium / High / Ultra — shadows, reflections, scenery density), default time of
day and weather, field of view (40–120°), speed units (km/h or mph), HUD on/off,
master and music volume, and fully rebindable keyboard controls. Your last race setup
(mode, car, track, colour, opponents, laps, conditions) is remembered too.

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
import map (`three` → `./vendor/three.module.js`). Pure modules (physics, timing, data,
settings) never import Three.js, so they can be unit-tested directly in Node.

```
web-ac/
├── index.html            # entry point, boot screen + import map
├── .nojekyll             # GitHub Pages: serve files as-is
├── vendor/
│   ├── three.module.js   # vendored Three.js (no npm, no bundler)
│   └── three.core.js
├── src/
│   ├── main.js           # bootstrap
│   ├── core/             # game state machine + integration (game.js), input
│   │                     #   (keyboard/gamepad/touch), settings + persistence,
│   │                     #   event bus, camera rig + effects, utils
│   ├── physics/          # vehicle model, tyres, drivetrain, collisions
│   ├── data/             # car roster (cars.js) and circuits (tracks.js)
│   ├── world/            # spline track builder, scenery, environment/lighting,
│   │                     #   skidmarks, particles, procedural car meshes + cockpits
│   ├── race/             # race director, AI opponents, timing/delta,
│   │                     #   ghost recording, replay
│   ├── ui/               # main menu, car/track/race setup, results, settings,
│   │                     #   HUD, delta bar, minimap, HUD apps, touch controls,
│   │                     #   replay UI, photo mode, ui.css
│   └── audio/            # synthesized engine, SFX, ambient, music (Web Audio)
├── tests/                # Node unit tests (physics, timing, smoke)
├── recon/                # research notes that informed the fidelity pass
├── scripts/              # QA helper(s)
└── qa/                   # QA screenshots / reviewer captures
```

Module APIs and file ownership are specified in [`CONTRACT.md`](CONTRACT.md); scope and
the definition of done are in [`BRIEF.md`](BRIEF.md); integration fixes are logged in
[`INTEGRATION.md`](INTEGRATION.md).

---

## Tests and QA

Unit tests cover the pure physics, timing, data, settings and AI modules (plus a
headless-drive smoke test) and run with Node's built-in test runner — no test
dependencies to install:

```sh
node --test tests/*.test.js
```

QA is done by serving the game locally and capturing screenshots of the key screens
(menu, car/track select, HUD in-race, results) to verify everything renders and loads
with a clean console, alongside the test suite above.

---

## Credits

WEB-AC was built by an **agent swarm** commissioned by Cosmic in December 2026:

- **Recon swarm** — 30 agents in 6 teams researched the genre (UI/HUD layout, car
  classes and specs, circuit layouts, physics and assists, game modes), producing the
  notes in `recon/`, with further recon waves feeding the fidelity pass. Reference
  material was used for analysis only; nothing was copied into the game.
- **Build swarm** — 50 agents in 10 teams wrote the game against a shared module
  contract ([`CONTRACT.md`](CONTRACT.md)), each team owning disjoint files: core,
  physics, data/cars, world, race/AI, UI menus, HUD, audio, camera/replay, and
  integration — coordinated by two coordinator agents.
- **Fidelity / QA waves** — follow-up agents replaced the placeholder roster with the
  real car and circuit data above, restyled the launcher menu, HUD and select screens
  against the recon notes, fixed the failing tests, and play-tested the game with
  automated browser reviewers, iterating on screenshots.

Three.js is © its respective authors and is vendored here under its MIT licence.

---

## IP / original-assets note

Everything shipped in this repository is original or procedural — code, circuit
geometry, liveries, cockpit and scenery art, UI, and synthesized sounds — except for
third-party CC0 / MIT assets vendored under `assets/` and `vendor/`: Poly Haven HDR
skies and PBR ground textures (CC0), the Three.js example car GLB (MIT), and the
Three.js loaders / Draco decoder (MIT / Apache-2.0). See [`assets/CREDITS.md`](assets/CREDITS.md)
for the exact list and licences.
Factual reference data — car names and headline specifications, circuit names,
lengths, widths and corner names/order — informed the design and is cited in `recon/`
and in the headers of `src/data/cars.js` and `src/data/tracks.js`. Track geometry is
an original spline approximation scaled to real lap lengths, not a trace of any
surveyed layout. No models, textures, logos, fonts, music, or text from Assetto Corsa
or any other commercial game are included.
