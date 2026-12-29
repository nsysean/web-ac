# WEB-AC

**An Assetto Corsa-style racing simulator that runs entirely in the browser.**

Built with [Three.js](https://threejs.org/) and vanilla ES modules — **no build step, no
bundler, no install**. Every asset is original and procedural: the cars, circuits, liveries,
cockpits, scenery, UI art and sounds are all generated in code. The roster and tracks are
fictional archetypes inspired by real racing classes and circuit styles, not copies of any
real car, circuit, or game content.

> WEB-AC is an original homage to the genre. It is not affiliated with, endorsed by, or
> connected to Kunos Simulazioni or Assetto Corsa, and it contains no assets, logos, fonts,
> music, or UI text from any commercial game.

| | |
|---|---|
| **Stack** | Three.js (vendored) · vanilla ES modules · DOM UI over canvas |
| **Build step** | None — serve the folder statically and play |
| **Input** | Keyboard · gamepad · touch |
| **Audio** | Fully synthesized (Web Audio) — no samples |
| **Persistence** | Settings in `localStorage` |

---

## How to run

You need any static file server. From the project root:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000> in your browser.

Alternatives:

```sh
npx serve .          # Node
php -S localhost:8000  # PHP
```

> **Note:** opening `index.html` directly via `file://` will **not** work. The game uses ES
> modules and an import map, which browsers only load over `http://` / `https://`. Always
> serve it.

No dependencies need to be installed to play — Three.js is vendored in `vendor/`.

---

## The game

Flow: **main menu → car select → track select → race setup** (mode, opponents, laps,
weather / time of day) **→ countdown → race → results**.

### Modes

- **Practice** — free running, no opponents, learn the car and circuit.
- **Time Trial / Hotlap** — chase your own best lap against a ghost.
- **Quick Race** — a grid of AI opponents (up to ~12 cars), standing start, full race
  direction: countdown, checkpoints, lap/sector timing, live delta, standings,
  basic track-cutting penalties, finish and results screen.
- **Race Weekend** — qualifying followed by the race, where enabled in race setup.

### Cars

At least **six cars** across distinct classes, each with its own handling character,
procedural 3D model, liveries, and a cockpit view:

| Class | Character |
|---|---|
| **Road** | Everyday sports cars — softer, forgiving, modest grip and power |
| **GT3** | Purpose-built racers — high grip, strong brakes, real downforce |
| **Formula** | Single-seaters — very light, very fast, huge aero load |
| **Classic** | Older machinery — less grip, longer braking zones, more sliding |
| **Drift** | Tuned to break traction and hold a slide |

All names and brands in the shipped roster are fictional. Specs (power, torque, mass,
gearing, redline, top speed) drive the physics model, so cars in different classes
genuinely drive differently rather than just looking different.

### Tracks

At least **three circuits**, each built procedurally from a closed spline with kerbs,
barriers, grandstands, trees, start lights, and a pit lane:

- a **fast, flowing** circuit in the "temple of speed" style — long straights, big braking zones;
- a **technical Grand Prix-style** circuit — a mix of fast sweepers and slow complexes;
- a **short club circuit** — tight, busy, and quick to lap.

All circuits are fictional layouts inspired by those styles, not reproductions of real tracks.

### Driving model

- Bicycle-model vehicle physics with tyre grip/slip, weight transfer, and
  aerodynamic drag and downforce.
- Drivetrain with real gear ratios and final drive; clutch-less automatic or manual shifting.
- Surface-dependent grip: asphalt, kerbs, grass, gravel, and pit lane all behave differently.
- Basic collisions with barriers and other cars.
- Assists: **ABS**, **traction control**, **stability help**, and **automatic gears** —
  turn them off for the full sim experience.

### HUD, cameras, replay

- AC-style HUD: speedometer / gear / RPM, lap times, delta bar, race position,
  minimap, and tyre/damage apps.
- Cameras: chase, chase-far, cockpit, hood, bumper, and TV/trackside.
- Replay recording and playback, plus a basic photo mode.
- Environment: time of day, clear / overcast / rain / fog, headlights, shadows,
  skidmarks, and tyre smoke.
- Synthesized audio throughout: engine note from RPM and load, tyre scrub and skid,
  kerb rumble, wind, and UI clicks. No audio samples.

### Settings

Persisted in `localStorage`: assists (ABS / TC / stability / auto-gear), camera,
field of view, volume, graphics quality, and basic key bindings.

---

## Controls

| Input | Action |
|---|---|
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake (and reverse at a standstill) |
| `A` `D` / `←` `→` | Steer left / right |
| `Space` | Handbrake |
| `E` / `Q` | Shift up / shift down (manual gears) |
| `C` | Cycle camera (chase → cockpit → hood → bumper → TV …) |
| `B` | Look back (hold) |
| `R` | Reset car to track |
| `F8` | Photo mode |
| `Esc` | Pause / menu |

**Gamepad:** standard mapping with analog steering, throttle, and brake, plus
buttons for shifting, handbrake, camera, reset, and pause.

**Touch:** on-screen driving controls appear on touch devices.

---

## Architecture

Vanilla ES modules, wired together in `src/main.js` and loaded from `index.html` via an
import map (`three` → `./vendor/three.module.js`). Pure modules (physics, timing, data)
never import Three.js, so they can be unit-tested directly in Node.

```
web-ac/
├── index.html            # entry point + import map
├── vendor/
│   └── three.module.js   # vendored Three.js (no npm, no bundler)
├── src/
│   ├── main.js           # bootstrap / integration wiring
│   ├── core/             # game state machine, input (keyboard/gamepad/touch),
│   │                     #   settings + persistence, event bus, camera rig
│   ├── physics/          # vehicle model, tyres, drivetrain, collisions
│   ├── data/             # car roster and circuit definitions (fictional)
│   ├── world/            # spline track builder, scenery, environment,
│   │                     #   skidmarks, procedural car meshes + cockpits
│   ├── race/             # race director, AI opponents, timing/delta, replay
│   ├── ui/               # menus, car/track select, results, settings screen,
│   │                     #   HUD, minimap, HUD apps, photo mode
│   └── audio/            # synthesized engine, effects, and music
├── tests/                # Node unit tests (physics, timing, smoke)
└── recon/                # research notes that informed the fidelity pass
```

Module APIs and file ownership are specified in [`CONTRACT.md`](CONTRACT.md);
scope and the definition of done are in [`BRIEF.md`](BRIEF.md).

---

## Tests and QA

Unit tests cover the pure physics and timing modules (plus a smoke test) and run with
Node's built-in test runner — no test dependencies to install:

```sh
node --test tests/
```

QA is done by serving the game locally and capturing screenshots of the key screens
(menu, car/track select, HUD in-race, results) to verify everything renders and loads
with a clean console, alongside the test suite above.

---

## Credits

WEB-AC was built by an **80-agent swarm** (plus two coordinators) working in parallel:

- **30 recon agents** (6 teams) researched the genre — UI/HUD layout, car classes and
  specs, circuit styles, physics and assists, and game modes — producing the notes in
  `recon/`. Reference material was used for analysis only; nothing was copied into the game.
- **50 build agents** (10 teams) wrote the game itself against a shared module contract
  ([`CONTRACT.md`](CONTRACT.md)), each team owning disjoint files: core, physics,
  data/cars, world, race/AI, UI menus, HUD, audio, camera/replay, and integration.

Commissioned by Cosmic, December 2026. Three.js is © its respective authors and is
vendored here under its MIT licence.

---

## IP note

Everything shipped in this repository is original or procedural: car and circuit designs,
names, liveries, models, textures, UI, and synthesized sounds. Factual reference data
(such as typical class specifications and circuit characteristics) informed the design
and is cited in `recon/`. No models, textures, logos, fonts, music, or text from
Assetto Corsa or any other commercial game are included.
