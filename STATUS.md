# WEB-AC STATUS — overnight continuation handoff

**Round 2 close-out 15:58 HKT 30 Dec 2026:** 52 agents (10 teams x5 + 2
replacements for execution-blocked agents; countdown fixes landed via Sean's
round 3 instead). Priorities 1-6 substantially done, 7-10 largely done.
Car identity fixed (per-car dims/silhouettes, GLB gated, 24 screenshots, no
misuse); full AI race PASS in-browser zero console errors; settings/race-setup
persistence+config verified live; blue flag + showroom Esc proven; cockpit
wheel/dials/formula/GT3/glance/mirror/seat; 9 tracks (added Silverstone,
Imola, Zandvoort, Red Bull Ring, Nürburgring GP, Laguna Seca) with elevation
(Spa 102m relief, geometry climbs, state.y wired), widths/kerbs/pitSide;
HUD app bar + 4 desktops, 15 apps, PB trace/cycling/splash, minimap sectors/
heading-up; car-setup model+screen, pit stops/DT/SG actually served, quick-pit;
drift/time-attack/drag scoring + director modes, career 27/175 + special 82
data, mode results; roster 12->24 (Sean rounds 3-5 then took it to 48 GLB
cars), settings ~179 rows, assist presets single source; home tiles/Drive
strip/GO, footer/tips, CM 5-column Quick Drive; gear-stuck verdict = manual
box (not a bug) + input edge TTL fix; AI laps all 9 circuits clean (was DNF);
boot wire 8.17->1.01 MiB. Sean pushed rounds 3/4/5 mid-round (GLB fleet,
modes, terrain) — merged cleanly each time, never force-pushed. Evidence:
qa/round2/ (50 reports, 66 PNGs). Still open: real-GPU fps, screenshot passes
owed under RAM contention (settings 4 tabs, setup panel bottom, new-12 cars,
sky GLSL eyeball), HUD apps 12/28 stock, career/special exact content refs,
mode wiring in select/menu, elevation physics grade force, Bus Stop progress.

**Morning close-out 09:22 HKT 30 Dec 2026:** overnight loop stopped at its 09:00
condition and removed. Final tests re-run by parent: **51/51** (controls 13 +
physics/timing/smoke 38). Live: https://ensy.zip/web-ac/ (200). Controls fixed
03:57 (S reverses in auto, grid hold handbrake, low-fps sim budget). Perf work
landed: default medium + dynamic quality scaler, lazy HDRI (boot ~29.7MB→~9MB),
scenery tris low 722k→143k / medium 1.09M→356k. Reviewer coordinator was still
iterating at close-out (cockpit iter6, track iter4) — its work continues
independently of the loop. Still open: real-GPU fps proof, track
direction/elevation (Spa/Brands mirror, Monza corners), HUD app bar/apps,
car-setup screen, pit stops, breadth (12 cars vs 176, 3 tracks vs 45 layouts).
Agent totals: 90 recon + 105 build + 15 reviewers ≈ 210.

**Updated:** 30 Dec 2026, ~02:40 HKT (build coordinator, post wave-2 integration)
**Overnight check 03:20 HKT:** 15 reviewers actively editing (files changing minute-by-minute,
coordinator running) — no duplicate coordinator spawned. Pages https://ensy.zip/web-ac/ = 200.
RAM critical (~235–406 MiB available), so node tests were NOT re-run this check (last run 38/38
at 02:25 HKT, before reviewer edits). **Remote divergence:** `origin/main` is 3 commits ahead of
local base `18a927b` — `dfa6d90`/`7be3e1e`/`81c66f3` by nsysean (realism/visual overhaul + harder
AI, 02:34–02:55 HKT) — overlapping reviewer edits in `src/core/game.js`, `src/physics/vehicle.js`,
`src/race/ai.js`, `src/world/scenery.js`, `src/world/track.js`. Snapshot commit preserves reviewer
work locally; integration merge with origin/main must happen before push can succeed (never
force-push). Do not merge into the live tree while reviewers are mid-edit without coordinating.
`git merge-tree` vs origin/main: content conflicts in `src/core/game.js`, `src/physics/vehicle.js`,
`src/race/ai.js` (scenery/track auto-merge clean).
**Live site (GitHub Pages):** https://ensy.zip/web-ac/ — repo `nsysean/web-ac` (public), Pages source
`main` `/`, `.nojekyll` present. **All asset paths must stay relative** (`/web-ac/` subpath).
Every push to `main` redeploys; push snapshots often; never force-push.
**Fix queue:** `recon/FIDELITY.md` (top-30 ranked) + `recon/physics/NUMBERS.md` (JS-ready constants)
+ wave-3 audit files (each ends "Fix order for build:"). Reviewers coordinate via
`qa/reviewers/CLAIMS.md` — claim before editing, check `git diff` first.

## TL;DR / honest verdict

- **Tests green: 38/38** (`node --test tests/physics.test.js tests/timing.test.js tests/smoke.test.js`,
  coordinator-run 02:25 HKT, 4.3 s). Was 30/38 at 02:15, 33/38 after integration test fixes.
- **Menu and select screens verified rendering** in headless Chrome (SwiftShader, 1280×720):
  `qa/01-menu.png`, `qa/02-select.png`, `qa/reviewers/harness-proof-menu.png`. AC launcher menu
  (red rail, driver/Favorites/media columns) and CM Quick Drive select (hero car, livery swatches,
  power/torque graph, track cards, setup rows, green Go!) both boot with no console errors captured
  up to select.
- **Gameplay screenshot NOT yet captured by build coordinator.** First race-start attempt
  (Monza, 5 opponents, high quality) lost the browser target during scene build (renderer crash /
  OOM under SwiftShader suspected, unproven); retry at low quality queued behind the reviewer
  flock. Reviewers are screenshot-fixing gameplay areas in parallel — check `qa/reviewers/*/`.
- Static QA (`node scripts/qa.mjs`) audit half: **all PASS** (manifest 53/53, imports resolve,
  pure modules three-free, relative-path audit for `/web-ac/`, server MIME/traversal probes).
  Its CDP-pipe browser half crashed (`ECONNRESET`); use `qa/reviewers/harness.mjs` instead.
- Exact-clone target stands (Cosmic 02:10/02:15): same menu flow/layouts/HUD positions, real
  roster names/specs/layouts, same modes/assists/numbers. Assets original/procedural only.
  Content scale is still far from AC: **12 cars vs 176, 3 tracks vs 45 layouts**, no career/
  special events/multiplayer/pit stops/car-setup tuning yet. See fidelity checklist below.

## Agent counts (honest)

| Wave | Agents | Status |
|---|---|---|
| Recon waves 1–3 | 90 | **Complete** (452 images / 47 MB, `recon/FIDELITY.md`, `recon/physics/NUMBERS.md`), pushed `c0943fb` |
| Build wave 1 (10 teams × 5) | 50 | All landed |
| Finishers F1–F5 (exact-clone roster/menu/HUD/select) | 5 | All landed |
| Build wave 2 (10 teams × 5: bugfix/menu/HUD/cars/tracks/AI/audio-camera/perf/QA/Pages) | 50 | **All 50 landed** ~02:24 HKT |
| Playwright reviewers | 15 | In flight, screenshot-fix loop, flock-serialized browser |
| Coordinators | ~3 | Build (this), recon, reviewers; parent snapshots/pushes too |

Build-side total under build coordinator: **105 agents** + coordinator. Grand total ≈ 210.

## What works (evidence noted)

- **Flow:** menu → select (CM Quick Drive) → loading → countdown (5 reds + random hold, jump-start
  detection) → race ⇄ pause (vanilla inventory: Resume/Back to pits/Restart/Replay/Exit) → results;
  replay (0.1–5×, lap markers, focus car), photo mode (free-fly/FOV/roll/letterbox/PNG 2×).
- **Cars (12, real AC roster/specs):** Abarth 500 Assetto Corse, BMW M3 E92, Ferrari 458 Italia,
  Nissan GT-R Nismo, Lotus Elise SC, KTM X-Bow R, BMW Z4 GT3, McLaren MP4-12C GT3,
  Mercedes-Benz SLS AMG GT3, Ferrari SF15-T, Ferrari 312T, BMW M3 E30 Drift. Per-model procedural
  silhouettes/liveries/cockpits (312T open-wheel, X-Bow open tub, SF15-T pre-halo).
- **Tracks (3, real lengths):** Monza 5.793 km, Spa-Francorchamps 7.004 km, Brands Hatch Indy
  1.944 km; spline road/kerbs (per-circuit colours)/sausage kerbs/barriers/tyre walls/grandstands/
  trees/start gantry/pit lane+boxes/braking boards. **Known wrong:** Spa/Brands mirrored
  anti-clockwise, Monza corner direction, no elevation (reviewers 11/12 fixing).
- **Physics:** bicycle model, Pacejka tyres (peak slip 7.3°, load sensitivity LS 0.76/0.78),
  ABS/TC/stability/auto-gear, surfaces, capsule car-car + oriented barrier collision that writes
  back into Vehicle internals (was: collisions never stuck). ABS spin fixed (dev 2.32→0.33 rad).
  Braking 200→0 GT3 ≈122 m. Smoke test: AI drives Vehicle 120 s, sane speed/distance, no NaN.
- **AI/race:** pure-pursuit+Stanley, braking scan, overtaking commit latch, AC strength/aggression
  semantics; director: flags (yellow/blue/black/chequered), track-limits ladder, quali overtime,
  classification with time penalties. Modes practice/hotlap+ghost/race/weekend-quali.
- **HUD:** ACC bottom-right cluster (gear ~11vh, RPM arc, 15 shift LEDs, electronics strip),
  timing top-left (purple best/green PB), standings tower INT/GAP, delta bar (green-right gaining),
  minimap bottom-left, countdown lights. **Missing:** AC right-edge app bar/desktops, 23/28 stock
  apps, flags display wiring (see `docs/fidelity-hud.md`).
- **Audio:** synth engine per layout (flat12/i6/v6turbo/…), turbo/supercharger, tyre/kerb/wind/
  crowd/rain, menu music; gesture unlock. Unverified by ear.
- **Input:** keyboard/gamepad/touch (analogue steer pad + pedals), rebinds, speed-sensitive steer.
- **Environment:** AC weather presets (7) + rain extension, 08:00–18:00 clock + dawn/dusk/night,
  surface-grip presets (dusty…optimum) published, headlights/shadows/skidmarks/smoke/spray.
- **Pages:** relative paths audited clean; importmap before modulepreloads; three.core preloaded;
  boot watchdog + WebGL probe + error panel. ~837 KB gzip first load.

## Tests

`node --test tests/physics.test.js tests/timing.test.js tests/smoke.test.js` → **38 pass, 0 fail**
(02:25 HKT). Note: `node --test tests/` fails in this Node version (dir treated as file); use glob
`tests/*.test.js`. The 8 failures at 02:15 were mostly test bugs (braking loop, idle band, AI
heading auto-detect ×2, format/delta ms) plus real ABS spin + barrier + roster — all fixed with
evidence, regression assertions embedded, count held at 38.

## Fidelity checklist, screen by screen (vs recon)

Full ranked queue: `recon/FIDELITY.md`. Audits: `docs/fidelity-menu.md`, `docs/fidelity-hud.md`,
`docs/fidelity-cars.md`, `docs/physics-feel.md`, `docs/buglist.md`, `docs/pages-deploy.md`.

- **Main menu:** close to vanilla home (816×664 stage, 74×75 rail cells, pop +74, tokens/motion
  match). Gaps: 8 rail cells vs 5, icons 23 vs 34 px, centre column +74 px, no intro/start flow.
  Wordmark stacking fixed 02:28.
- **Car/track select:** CM hybrid (picker + track grid + Quick Drive form fused); palette/spec-line/
  weather/clock matched; hero is flat silhouette (no showroom render yet — reviewer 2), grid 2 col
  vs 5, no 67/31 picker modal. Track cards/outline chip/selected border matched.
- **HUD:** ACC half close (anchors/LEDs/strip/delta sign exact); AC app paradigm absent (no app
  bar, movable apps, desktops, mirror, F9 strip); some proxy data (tyre/brake temps, 55 L tank).
- **Cars:** identity cues per model now; still 5 base silhouettes, glass-blob greenhouse, one wheel
  family per class, livery motifs simplified. Cockpit per class (GT3 yoke/12 LEDs, formula in-wheel
  LCD/15 LEDs, classic analogue) — dash update wired 02:28; undefined-helper throw under reviewer 9.
- **Tracks:** per-circuit dressing (Monza banking wall/park, Spa forest wall/mist, Brands club
  banks); geometry mirrored (Spa/Brands), flat (no Eau Rouge elevation), spline approximations.
- **Settings:** stock-AC Options clone, Gamer/Racer/Pro/Custom presets; ~15 of ~110 rows.
- **Loading/pause/results:** vanilla-styled; countdown clocks (game vs director vs HUD) being
  synced by reviewer 6.
- **Missing systems:** car setup tuning, pit stops/strategy, career/special events, multiplayer,
  showroom, drag/drift modes, full roster/track list.

## Ranked next actions (overnight)

1. Gameplay screenshot + drive verification (chase/cockpit/HUD at speed, console errors, fps);
   diagnose race-start target-closed crash if it reproduces at low quality.
2. Work `recon/FIDELITY.md` top-30 in order; reviewers already on menu/select/settings/HUD/
   cockpit/tracks/AI/physics/mobile — don't duplicate claimed files.
3. Track direction/elevation fixes (Spa/Brands mirror, Monza corners) — invalidates racing line,
   corner progress, minimap; re-verify AI lap after.
4. HUD app bar + flags/delta display wiring; cockpit helper throw; countdown sync.
5. Setup screen + grip preset/assist wiring end-to-end (select → config → environment/physics).
6. More cars/tracks from recon roster data (data-only additions scale cheaply).
7. STATUS/README refresh + snapshot push after each milestone; verify Pages serves new build.

## Continuation protocol

- Read `BRIEF.md` + `CONTRACT.md` (incl. overrides), this file, `recon/FIDELITY.md` first.
- RAM is critical (~7.8 GiB shared): one heavy process at a time; browser only via
  `qa/reviewers/harness.mjs` (flock + RAM gate). Check `free -h` before tests/screenshots.
- No npm install/bundler; vanilla ES modules + vendored three r188; relative paths only.
- Claim files in `qa/reviewers/CLAIMS.md` before editing; `git diff` before committing;
  commit only your files; push snapshots often; verify https://ensy.zip/web-ac/ after push.
- Never claim a check passed that wasn't run; label measured vs inferred.

## Explicitly unverified at this writing

Gameplay visuals/fps on real GPU, audio by ear, gamepad/touch on hardware, night/rain driving,
full race to results in browser, Pages serving the very latest commit (verify after next push).

## Merge 03:31 HKT 30 Dec — Sean's realism/visual/AI + reviewer work
- Merged origin/main 81c66f3 (dfa6d90 realism IBL/HDR postfx/wet reflections, 7be3e1e visual
  overhaul HDRI/PBR/GLB car/SSGI/4K shadows, 81c66f3 much harder AI) into local reviewer tree
  (f363673 + 4fb74a1 WIP). Scenery/track auto-merged clean.
- Conflicts resolved: vehicle.js = reviewer handbrake yaw factor 0.8 + Sean ABS yaw damping;
  ai.js = Sean harder-AI mistake gate kept; game.js = Sean renderer/fog-post sync + reviewer
  exact-conditions env (grip/ambient), AI skill = setup variation floored at Sean 88%,
  aggression = setup value floored at Sean 0.8-1.0 random.
- Tests after merge: node --test physics/timing/smoke = 38/38 pass.
- Sean's visuals are the new baseline for reviewer screenshot comparison.

## Perf pass 03:45-04:15 HKT 30 Dec — "why is everything broke"
Diagnosis: not a crash (Pages 200, menu boots 0 console errors, tests green) — performance.
Sean's SSGI/HDRI/PBR/GLB/4K-shadow stack at default HIGH + full 3D menu scene = menu 4-6fps,
driving 0-1fps headless SwiftShader (mobile reviewer measured); boot payload 29.7MB (all 4
HDR skies upfront); reviewer fixes unpushed so live lagged; VM RAM 109-414MiB available with
11 reviewer drives queued on the one-browser flock.
Fixes shipped: 56aea57 reviewer snapshot; 64db0f7 default quality medium (low on weak hw,
high opt-in), pixelRatio caps low .75/med 1/high 1.5/ultra 2, SSGI+god-rays high-only,
shadow maps 1024 med/2048 high (was 2048/4096), grass 8k/20k/45k (was 20k/38k/58k),
menu/select/settings/results render 30fps cap + no postfx + pixelRatio<=1, dynamic quality
scaler (sustained <22fps drops a tier session-only, >58 climbs back — a persisted 'high'
can no longer brick it); a18d439 parent controls fix (S reverses, grid hold, low-fps sim
budget, suite 51/51); 39964e1 lazy HDRI (only sunset sky preloads, day/night/overcast on
demand via ensureHDRI, boot ~29.7MB -> ~9MB); b937370 menu backdrop builders at low,
harness protocolTimeout 180s.
Measured so far (headless SwiftShader, contended box): boot quality auto-dropped to low
(pixelRatio .75, postfx off), menu fps 4 before cheap-backdrop fix; screenshot protocol
timeout under saturation. Driving/cockpit fps + screenshots: perf-probe re-queued, numbers
to follow. Real-GPU fps still unverified — headless numbers are a floor, not the product.

**Overnight check 04:20 HKT:** reviewers/coordinator still active (files changing within the minute), tests 38/38 re-run, Pages 200, RAM ~409MiB available. Snapshot pushed; no duplicate coordinator spawned.
Perf probe3 (headless SwiftShader, low auto, 867MiB avail): menu 4fps, driving 0fps,
cockpit 1fps, errors none, cockpit screenshot qa/reviewers/perf3-cockpit.png (builder
no-throw, HUD TC/ABS 6/12 + MAP 1/12 visible; eye over bodywork, dash barely visible).
Root cause found by offline geometry profile: scenery 722k tris/885 meshes at low
(1.09M medium, 1.71M high); tyre stacks 1106 torus = 110k tris unscaled, crowd ~1622
unscaled. 85f3944: qualityScale low .12/med .35/high .7/ultra 1.0, low-detail GEO,
crowd/tyre-stack scaling, instanced frustum culling, grass 3k/12k/30k, low pixelRatio
0.6. Offline re-profile Monza: scenery low 143k tris, medium 356k, high 1.12M.
Probe4 re-measure queued behind reviewer drives.

**Overnight check 05:20 HKT:** reviewers/coordinator still active (files changing within
minutes: src/data/tracks.js, src/world/track.js, src/world/scenery.js, chase-car/fast-circuit/
main-menu reviewer logs+screenshots), tests 38/38 re-run, Pages 200, RAM ~360MiB available.
Snapshot pushed; no duplicate coordinator spawned. Perf probe4 / fidelity work still in flight;
definition-of-done not yet met (headless driving fps, track direction/elevation, HUD apps).
Perf probe5 (contended box, 203-303MiB avail, 13 reviewers active): menu 2fps, driving
0fps, cockpit 1fps headless SwiftShader, errors none, shots perf5-driving.png +
perf5-cockpit.png. Headless fps is contention-bound; re-measure on quiet box. Cockpit
builder no-throw verified in browser (perf3+perf5), cameraMode=cockpit reached.

**Overnight check 06:20 HKT:** reviewers/coordinator still active (files changing within
minutes: car-select/track-select/main-menu/hud-speedo reviewer logs+screenshots, src/ui/hud.js),
Pages 200, RAM ~214MiB available — node tests NOT re-run this check to avoid contending the
reviewer browser flock (last run 38/38). Snapshot pushed; no duplicate coordinator spawned.
Definition-of-done not yet met (headless driving fps, track direction/elevation, HUD apps).

**Overnight check 07:20 HKT:** reviewers/coordinator still active (files changing within
the minute: qa/reviewers/fast-circuit drive/log; coordinator agent active ~2 min ago),
Pages 200, RAM ~284MiB available — node tests NOT re-run this check to avoid contending
the reviewer browser flock (last run 38/38). Snapshot pushed; no duplicate coordinator spawned.
Definition-of-done not yet met (headless driving fps, track direction/elevation, HUD apps).

**Overnight check 08:20 HKT:** reviewers/coordinator still active (coordinator activity ~2 min
before check; files changing within the hour: cockpit/loading-countdown/track-select/car-select/
fast-circuit/hud-timing reviewer logs+screenshots, src/core/cameras.js, src/data/tracks.js,
src/world/cockpit.js, src/world/scenery.js, src/ui/select.js), Pages 200, remote main = HEAD
a07e6b8 before snapshot, RAM ~167MiB available — node tests NOT re-run this check to avoid
contending the reviewer browser flock (last run 38/38). Snapshot pushed; no duplicate
coordinator spawned. Definition-of-done not yet met (headless driving fps, track
direction/elevation, HUD apps). Next check at/after 09:00 HKT triggers final summary + loop removal.

## Reviewer swarm final state 09:45 HKT 30 Dec
15 areas, 3 rounds (replacements after restart drains/blocks; ~39 agents total),
151 reviewer screenshots + 14 REPORT.md under qa/reviewers/. Tests 51/51,
scripts/qa.mjs --no-screenshots 9 pass/4 warn/0 fail. Pages 200.
Verified sample by coordinator: menu iter3 (AC red rail), showroom iter4
(BUG: Abarth label over Ferrari GLB + procedural cabin box), cockpit iter6
(wheel/dash visible, too close, white pedal blocks), Monza Grande iter3
(sparse low scenery, grey procedural sky before lazy HDRI lands), perf5
driving/cockpit (HUD TC/ABS 6/12, MAP 1/12).
Remaining ranked: 1) real-GPU fps unverified, headless SwiftShader 0-4fps
contention-bound; 2) showroom/GLB car identity mismatch; 3) settings +
race-setup + circuits-env screenshots lock-starved (fixes applied, DOM/code
verified only); 4) cockpit eye/dash scale; 5) sky/cloud + low-tier scenery
sparsity; 6) live Pages JS boot unverifiable from VM (egress proxy).
