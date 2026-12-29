# WEB-AC

An Assetto Corsa-style racing simulator that runs in the browser. Three.js, vanilla ES modules,
no build step. Original cars, circuits and assets — a homage, not affiliated with Kunos Simulazioni.

## Run
```sh
python3 -m http.server 8000
# open http://localhost:8000
```
(Serve over http; ES modules don't load from file://.)

## Controls
WASD / arrows drive · Space handbrake · E/Q or Shift/Ctrl gears · C camera · R reset to track ·
Esc pause · gamepad and touch supported.

See BRIEF.md for scope and CONTRACT.md for architecture. Recon notes live in `recon/`.
