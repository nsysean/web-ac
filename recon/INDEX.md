# WEB-AC Recon Index — Assetto Corsa reference (30 agents, 30 Dec 2026)

Reference only. `recon/images/` is gitignored (198 images, 20.80 MB, local machine only);
committed record = these markdown files + `sources.json` per team (merged from per-topic files).
No ripped assets/logos/fonts/music/verbatim UI text to ship — original/procedural everything,
fictionalised car/track names, facts/specs/layouts with sources.

## Team / topic / file / images

| Team | Topic | File | Images |
|---|---|---|---|
| R1 ui | Main menu + launcher | ui/main-menu-launcher.md | 7 |
| R1 ui | Car select + showroom | ui/car-select-showroom.md | 8 |
| R1 ui | Track select | ui/track-select.md | 7 |
| R1 ui | Race setup / session | ui/race-setup-session.md | 6 |
| R1 ui | Settings/controls/graphics | ui/settings-controls-graphics.md | 8 |
| R2 hud | Speedo/gear/RPM/shift lights | hud/speedometer-gear-rpm.md | 8 |
| R2 hud | Lap timing/sectors/delta | hud/lap-timing-sectors-delta.md | 8 |
| R2 hud | Standings/position/gaps | hud/standings-position-gaps.md | 7 |
| R2 hud | Tyres/damage/fuel/ERS | hud/tyres-damage-fuel-ers.md | 4 |
| R2 hud | Minimap/flags/penalties/pit | hud/minimap-flags-penalties-pit.md | 7 |
| R3 cars | Roster/classes/DLC | cars/roster-classes-dlc.md | 5 |
| R3 cars | Road cars specs | cars/road-cars-specs.md | 5 |
| R3 cars | GT/race cars specs | cars/gt-race-cars-specs.md | 8 |
| R3 cars | Formula/classic/drift specs | cars/formula-classic-drift-specs.md | 8 |
| R3 cars | Interiors/cockpits/liveries | cars/interiors-cockpits-liveries.md | 4 |
| R4 tracks | Circuit roster/layouts | tracks/circuit-roster-layouts.md | 8 |
| R4 tracks | Monza-style fast circuit | tracks/monza-fast-circuit.md | 6 |
| R4 tracks | Spa-style circuit | tracks/spa-circuit.md | 8 |
| R4 tracks | Nordschleife/hillclimb/drift | tracks/nordschleife-hillclimb-drift.md | 8 |
| R4 tracks | Technical GP + kerbs/barriers | tracks/technical-gp-kerbs-barriers.md | 8 |
| R5 physics | Tyre model | physics/tyre-model.md | 6* |
| R5 physics | Assists | physics/assists.md | 4* |
| R5 physics | Setup tuning | physics/setup-tuning.md | 6 |
| R5 physics | FFB/damage/fuel | physics/ffb-damage-fuel.md | 2 |
| R5 physics | Weather/time/grip | physics/weather-time-grip.md | 7 |
| R6 modes | Career mode | modes/career-mode.md | 8 |
| R6 modes | Special events/drift/TA scoring | modes/special-events-scoring.md | 8 |
| R6 modes | Race weekend rules | modes/race-weekend-rules.md | 6 |
| R6 modes | Multiplayer + AI | modes/multiplayer-ai.md | 6 |
| R6 modes | Replay/photo/DLC list | modes/replay-photo-dlc.md | 7 |

\* tyre/assists images are original generated diagrams from sourced numbers (downloads 429'd), labelled in-file.
Every topic file ends with a concrete `Replicate in WEB-AC:` build spec. Sources: `<team>/sources.json`.

## Top 20 fidelity takeaways for the build

1. **Launcher is literally a web page** (HTML/CEF in front of sim) — DOM overlay is authentic. Start: centred 2×2 photo-tile grid; main: solid red left icon rail (`#B0050B`–`#E30613`), backdrop `#172224`, panels `rgba(18,22,24,.78)`, square corners, light humanist sans, no shadows. (ui/main-menu)
2. **Content Manager is the de-facto UI** players actually use: dark `#1C1C1A–#252525`, searchable grids, hero car preview ~62%×48% front-3/4 on black void, livery swatches, red/yellow power-torque graph, right filter rail, selected row blue `#3A8EBD`, green text-only Go. Track picker: 5-col cards `#1B1B20` on `#101014`, outline chip w/ red start dot, selected 2px `#FF2E4D`. Build CM information architecture + vanilla dark/red mood. (ui/car-select, track-select)
3. **Quick Drive setup**: car-left/track-right preview cards, contextual rows by mode, green Go bottom-right; opponents capped pitBoxes−1, AI strength 80–100%, aggression 0–100%, weather 7 fixed presets (no rain/night vanilla), time 08:00–18:00/30min, grip Dusty→Optimum. Loading: blurred backdrop, car+specs top-left, track outline, `car #n/total` bottom-left. (ui/race-setup)
4. **HUD two paradigms**: AC = movable floating apps from right-edge bar; ACC = fixed bottom-right sculpted cluster (huge white gear ~9–11% screen height, speed right, RPM arc, slanted black pedal/TC/ABS strip, yellow `#FFD400` MAP cell, feathered backing, no hard box). Ship ACC cluster default + AC floating option. Shift LEDs: GT3 15 (5 green→5 red→5 blue flash at optimum, 1.5% hysteresis); power-curve method beats %redline. (hud/speedo)
5. **Delta**: number = cumulative vs reference, bar = pacing now (green-right gaining/red-left losing) — they can disagree in sign, that's correct. Purple session-best / green PB / yellow slower / red invalid; cut in quali/hotlap = instant invalid, delta greys; no delta on outlap. `M:SS.mmm`, signed delta, deadband at zero. (hud/timing)
6. **Standings vs relative are different orderings** — never conflate. Tower left (classification, GAP/INT 3dp orange, leader `—`, `+n laps`), relative player-centred 4 ahead/3 behind physical order 1dp. Translucent zebra panel, blue position chip (gold P1), class chips, player row highlighted. Estimates marked `~`, never fake precision. (hud/standings)
7. **Tyre colours are normalised to compound ideal**, not absolute: blue <98% of ideal temp, green ~100%, red >102%; pressure blue <95%/green 100%/red >105% of ideal. Fallback gradient ≤40°C `#1B3FAE` → 80–95 `#2ECC71` → ≥110 `#E10600`. Fuel: L + L/lap + laps-left, amber <3 laps, red flash <1. ERS SoC ≠ per-lap allowance (separate ticks); hide hybrid UI on ICE. Damage silhouette yellow→orange→red, pop-in 5s. (hud/tyres)
8. **Minimap** from track outline projection `(x+offset)/scale`; flags priority-ordered (green/yellow/double/blue/white/B-W/black/meatball/red/chequered); start = 5 reds, random hold, lights-out; pit limiter forced 80 km/h; cut: quali invalid lap, race slow-down→black flag (league: 3 warnings→drive-through, 3 laps to serve). (hud/minimap)
9. **Roster scale**: 176 cars+versions (85 base + 91 in 11 DLC), road/Lotus-heavy base, race grid DLC-gated. WEB-AC: 10–12 fictional archetypes with variant chips = 24–30 garage entries, class-grouped garage not flat brand list. Full specs tables ready to map to `cars.js` in cars/road + gt + formula files (BoP GT3 ~500–560hp race trim, not headline max). (cars/*)
10. **Cockpits per class**: shared rig templates (GT/formula/classic/road/drift), CanvasTexture dash/cluster, tube cage/halo, animated wheel+LEDs, seeded procedural liveries (stripes/slashes/blocks/shards, number plate zones, no logos). (cars/interiors)
11. **Tracks**: 45 layouts in AC (35 base/free + 10 DLC), widths 8–15m, pit boxes cluster 24. Build 5 archetypes ~31km total: Club 1.9km/11m, GP 4.6km/13–14m (+National variant), Speed Temple 5.8km/12m, Ardennes 7.0km/14–15m, Forest loop 9–12km/10m. (tracks/roster)
12. **Monza/Spa specifics**: Monza pit straight 1,194m, chicanes + Parabolica, red/white apex kerbs + tricolore exits, park/trees, banked oval backdrop; normalised spline points in file. Spa 7.004km/19 turns, ~102m elevation, Eau Rouge flat ~301km/h F1, red-yellow kerbs, Ardennes forest. (tracks/monza, spa)
13. **Nordschleife scaled**: real 20.832km/73 named corners/~300m elevation → 4.2–5.0km forest loop, 28–34 corners, Karussell concrete-banked gutter 25–30°, fox-hole plunge, 700–900m straight; drift pad 0.85–1.0km outer R55–70m + inner R18–28m hairpins + clipping markers. (tracks/nordschleife)
14. **Track dressing dimensions**: kerb hex `#C1272D/#F2F0E9`, yellow sausage `#E8B71A`, green apron `#1E7A46`; Armco/tyre-wall ≥1m/concrete/catch-fence/gravel; pit building, grandstand modules, 5×2 start gantry, generic billboards — all dimensioned + instancing notes. (tracks/technical-gp)
15. **Tyre physics numbers**: peak slip ~7–7.9° slick/street (5.5° F1), longitudinal peak κ≈10–15%; Pacejka fits verified in file (lat B10/C1.6/E−0.6 peaks 7.3°; long B14/C1.5/E−0.3 peaks 11%); load sensitivity μ∝(Fz/Fz0)^(LS−1); temp windows street 75–85°C, GT3 80–110/75–105/70–100; hot pressures GT3 26–27psi, street 30–33, formula 21–24; relaxation 0.046–0.075m. (physics/tyre-model)
16. **Assists are three layers**: session assists, per-car electronics clicks, server policy. AC ABS/TC = Off/Factory/On (not ACC levels; AC TC numbering inverted vs ACC — porting trap). Presets Gamer (all max, SC 100%)/Racer (SC 50%)/Pro (off except factory). ABS slip limit 0.14–0.20 @250Hz, TC ≈0.08 min-speed 25–30km/h. Ideal line is static baked ribbon green/yellow/orange/red from speed profile, not reactive. (physics/assists)
17. **Setup screen**: 6 tabs (Tyres/Electronics/Fuel/Mechanical/Dampers/Aero), Safe/Aggressive/Wet presets, `◀ value ▶` steppers, full ranges/steps per parameter + skip list (caster/heave/packers/hybrid). (physics/setup-tuning)
18. **Damage/fuel/FFB**: fuel `L/s = rpm×gas×CONSUMPTION/1000`, GT3 ~2.5–3.5 L/lap (911 Cup Monza 2.90), 0.74kg/L, refuel 10L/s; damage zones body/suspension/gearbox/engine-life with Δv curve spec; gamepad dual-rumble mapping table. (physics/ffb-damage-fuel)
19. **Weather/grip**: AC static presets + grip scalar (Dusty 86% → Optimum 100%, rubbering laps-per-+1%); ACC dynamic rain/drying line/marbles/aquaplaning. Spec: per-sector rubber/wetness field 128×3, μ formula w/ aquaplaning collapse, Three.js rain/spray/wet-line visuals. (physics/weather)
20. **Modes/AI**: career = medal-quota series ladder, no money (fix AC flaw: cap medal by AI level); drift points angle×speed, combo on direction change, chain banks only clean, gold 25k; time-attack checkpoint survival (add pace floor vs slow-start exploit); race weekend P→Q→Race, jump-start START_RULE, penalty escalation W→DT→SG→DQ; AI strength 80%≈+5–8% lap, 100%=reference, aggression = wheel-to-wheel thresholds not pace, variation spreads field; replay timeline+lap markers, photo mode = FOV/DOF/exposure (vanilla has no aperture — borrow CSP). (modes/*)

## Wave 2 — deep / exact-clone (30 more agents, 60 total)
Measurement-grade `*-deep.md` per team (5 each): ui main-menu/car-select/track-select/loading-pause-results/settings;
hud default-layout/stock-apps(28)/delta-lap/tyres-damage-fuel/flags-penalties-pit-ers;
cars base-road(51 rows)/base-race(38)/dlc-packs(91 versions)/preview-liveries/cockpit-dash;
tracks base-layouts(35)/monza-corners/spa-corners/nordschleife-sections(32)/remaining-scenery;
physics setup-screens/tyre-compounds/assists-levels/damage-fuel-ers/ai-grip-presets;
modes career-enumerated(27 series/175 events)/special-events-medals(82)/drift-scoring/timeattack-drag-hotlap/multiplayer-content-manager.
Totals after wave 2: **60 topic md, 444 images, 43.76 MB** (ui 81, hud 78, cars 70, tracks 88, physics 56, modes 71).
Note: some wave-2 images are re-encodes/crops/diagrams derived from wave-1 captures (provenance in sources JSON), not all new screenshots.
Images are committed/pushed per Cosmic override (Pages live ensy.zip/web-ac). Key corrections: PC launcher fixed 816px stage x30.3–72.8%;
AC FOV vertical default 56°; fuel K correction ~0.0042–0.0061 not 0.0016; career 27 series/175 events; special-event medal targets mostly unpublished.

## Wave 3 — audits / gaps / numbers / fidelity (30 agents, complete 30 Dec 2026 ~02:25 HKT)

Verified totals after wave 3: **89 topic markdown files + `FIDELITY.md` = 90 recon docs, 452 images, 45.14 MB, 840 merged source entries** (ui 121, hud 102, cars 231, tracks 182, physics 99, modes 105). Per team: ui 15 md/81 img/4.09 MB; hud 15/78/4.01; cars 15/70/10.84; tracks 15/96/14.46; physics 15/56/4.71; modes 14/71/7.04 (+ root `FIDELITY.md`).

- **Master files:** `FIDELITY.md` (41,897 B, 663 lines — top-30 fix list ranked by player-visible impact, then checkbox sections per screen/feature with AC behaviour vs WEB-AC state vs severity) and `physics/NUMBERS.md` (52,311 B, 625 lines, 18 JS blocks, 30 conflicts C1–C30 resolved explicitly, 46 `[EST]` + 21 `[GAP-EST]` flagged).
- **ui audits (5):** `audit-main-menu.md`, `audit-car-select.md`, `audit-track-select-setup.md`, `audit-settings.md`, `audit-loading-pause-results.md`.
- **hud audits (5):** `audit-hud-layout-apps.md`, `audit-speedo-cluster.md`, `audit-delta-timing.md`, `audit-standings-minimap.md`, `audit-tyres-flags-messages.md`.
- **cars gaps (5):** `gap-roster-completeness.md`, `gap-road-specs-fill.md`, `gap-race-specs-fill.md`, `gap-liveries-colours.md`, `gap-cockpit-dash.md`.
- **tracks gaps (5):** `gap-shipped-circuits.md`, `gap-monza-spa-corners.md`, `gap-nordschleife.md`, `gap-layouts-configs.md`, `gap-remaining-scenery.md`.
- **physics numbers (5):** `numbers-tyre-grip.md`, `numbers-assists-setup.md`, `numbers-damage-fuel-ers.md`, `numbers-ai-weather-grip.md`, `NUMBERS.md`.
- **modes gaps (4) + fidelity (1):** `gap-career-events.md`, `gap-drift-ta-drag-hotlap.md`, `gap-race-weekend-penalties.md`, `gap-multiplayer-cm-replay-photo.md`, root `FIDELITY.md`.

### Wave-3 headline mismatches (build state as audited ~02:23–02:25 HKT; recheck before fixing — build swarm is live)
1. QA menu capture was a crash screen (`Identifier 'disp' has already been declared`); no start/title screen; boot styling is a different game; main-menu centre is an 8-row nav list instead of profile+news.
2. No car showroom (flat SVG side profile vs CM black-void front-¾ hero); settings ~15/~110 stock rows; track picker + Quick Drive compressed into one screen at 40–60% of exact geometry.
3. HUD: stock right-edge app bar absent, 23/28 stock apps missing, no relative widget/virtual mirror/MFD/radar; flags computed by director but HUD never reads them; delta pacing computed but never displayed.
4. Cockpit per-class builder is dead code (undefined helpers throw, generic fallback ships; `cockpit.update` never called).
5. Tracks: 3/45 layouts; Spa + Brands Hatch mirrored (anti-clockwise vs real clockwise), Monza Rettifilo/Lesmo/Ascari turn the wrong way; all flat (no spline Y — Spa 102 m absent); constant width; generic kerbs; pit-building side conflict between track.js and scenery.js.
6. Physics: no car-setup system at all; grip axis dead (presets exist, no caller passes them); assist preset conflict between select and settings screens; fuel fraction-only/hp-scaled (correct GT3 K≈0.0044, not 0.0016); single-scalar damage; AI skill random 62–95 unseeded, Alien unreachable.
7. Modes: Career is a stub aliasing to quali; Special Events/Drift/Time Attack/Drag/Content Manager/multiplayer absent; no pit system — director `inPit` only set on grid placement, never refreshed, so pit speeding can never fire and pit lane can register as a cut.
8. Breadth: 12 cars vs AC 176 versions, 3 tracks vs 45 layouts; 5/12 cars mis-classed as road; invented 0–100 figures where AC shows `--`.

Each wave-3 file ends with `Fix order for build:` (NUMBERS/FIDELITY carry their own ranked lists). FIDELITY.md was written in parallel with the wave-3 audits and does not yet incorporate them — merge pass recommended.
