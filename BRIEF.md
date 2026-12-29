# web-ac — Assetto Corsa-style racing sim in the browser (Three.js)

Commissioned by Cosmic, 30 Dec 2026 ~02:03 HKT. Repo: nsysean/web-ac (private, empty at start).
Requirements, verbatim: played using web / threejs; Assetto Corsa. One game. As fast as possible.

## Swarm structure (80 agents + 2 coordinators)
- RECON: 30 agents = 6 teams of 5. Everything about the real game: screenshots + data -> `recon/`.
- BUILD: 50 agents = 10 teams of 5. The whole game, disjoint file ownership per CONTRACT.md.
Both run SIMULTANEOUSLY. Build starts from CONTRACT.md + general knowledge; recon feeds a
fidelity pass during integration (UI layout, HUD apps, car/track data, specs).

## Hard resource rules (this VM: ~7.8 GiB total, often <1 GiB available, shared box)
- NO per-agent `npm install`, NO bundler. Vanilla ES modules + vendored three.js. Zero build step.
- Only ONE heavy process at a time across the whole swarm: builds, headless-browser screenshots,
  image batch-processing. Coordinators serialize these; workers never run them.
- Before any heavy command check `free -h`; if available < 600 MiB, do light work and retry later.
- Recon images: max 8 per agent, max width 1280, JPEG q80, target < 300 KB each.
  `recon/images/` is gitignored (reference only, stays on this machine); the committed record is
  the markdown + source URLs in `recon/**/sources.json`.
- Workers write files only. No git in workers. Coordinators own commits (see below).

## IP rules
- Reference screenshots are for analysis only. Do NOT rip or copy game assets: no car/track models,
  textures, logos, fonts, music, or verbatim UI text from Assetto Corsa / Kunos.
- Everything shipped is original/procedural: cars, circuits, liveries, sounds, UI art.
  Factual data (specs, track lengths, feature lists) is fine with sources cited.
- In-game branding: original name (working title "WEB-AC"), AC-style look and feel, no Kunos logos.

## Git rules
- Identity: CosmicCrusader23 <217740635+CosmicCrusader23@users.noreply.github.com> (already set).
- Build coordinator does the integration commit(s) + push to `main`, including whatever `recon/`
  markdown exists at that point. Recon coordinator does NOT push (avoids concurrent-push races);
  it writes `recon/STATUS.md` when done. Late recon gets committed by the parent agent.
- Never force-push. Check `git status` file list before committing; no images, no node_modules.

## Definition of done (v1, playable)
1. Loads from a static server, no build step, no console errors.
2. Main menu -> car select -> track select -> race setup (mode, opponents, laps, weather/time).
3. Drive: keyboard + gamepad + touch; gears, clutch-less auto/manual, ABS/TC assists, handbrake.
4. Physics: bicycle-model vehicle, tyre grip/slip, weight transfer, aero drag/downforce,
   drivetrain/gears, surface grip (asphalt/kerb/grass/gravel), collisions with barriers/cars (basic).
5. At least 6 cars across classes with distinct handling + procedural 3D models + cockpit view.
6. At least 3 circuits: spline-built road, kerbs, barriers, grandstands, trees, start lights, pit lane visual.
7. AI opponents (grid up to ~12), race director: countdown, laps, checkpoints, timing, delta,
   standings, penalties for cutting (basic), finish + results screen.
8. HUD AC-style: speedometer/gear/RPM, lap times, delta bar, position, minimap, tyre/ damage app (basic).
9. Cameras: chase, cockpit, hood, bumper, TV/trackside; replay record + playback; photo mode (basic).
10. Audio: synthesized engine (RPM/load), tyre scrub/skid, kerb rumble, wind, UI clicks. No samples.
11. Environment: time-of-day, clear/overcast/rain/fog, headlights, shadows, skidmarks, tyre smoke.
12. Settings persisted (localStorage): assists, camera, FOV, volume, quality, key bindings (basic).
13. Modes: practice, time trial/hotlap (ghost), quick race, race weekend (quali+race) if time.
14. README with run instructions + controls; node tests for physics/timing pass; QA screenshots taken.

Stretch if swarm finishes early: career/special events, setup tuning screen (aero/suspension/tyres),
damage model, pit stops, multiplayer ghost sharing via URL, leaderboard local.
