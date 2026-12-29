# Recon STATUS — 30 Dec 2026

- Workers: **30/30 completed**, no respawns needed. 6 teams × 5 topics, all assigned topics delivered.
- Markdown: **30 topic files** (5 per team: ui/hud/cars/tracks/physics/modes), every file contains a
  `Replicate in WEB-AC:` section (verified by grep), ~10–22 KB each, URLs cited inline.
- Images: **198 total, 20.80 MB** in `recon/images/<team>/` (gitignored, reference-only, local only).
  Per team: ui 36/2.03MB, hud 34/2.47MB, cars 30/4.53MB, tracks 38/5.79MB, physics 25/2.22MB, modes 35/3.76MB.
  Per agent 2–8 images (cap 8 respected), ≤1280w JPEG q80 <300KB as reported/verified by workers.
- Sources: per-topic `sources-<slug>.json` merged by coordinator into `<team>/sources.json`
  (ui 46, hud 36, cars 42, tracks 41, physics 25, modes 35 entries; all JSON parsed clean).
- Git: recon coordinator did NOT commit/push (per BRIEF, build coordinator owns git).

## Gaps / caveats (honest)
- Several direct downloads failed (403/404/429 Cloudflare/OverTake/GTPlanet/Steam) — URLs recorded
  in topic files + sources JSON, replacements used; no topic left empty.
- physics/tyre-model (6) and physics/assists (4) images are original generated diagrams from sourced
  numbers, not screenshots (429s), labelled in-file. ffb-damage-fuel only 2 images (timeouts/451).
- interiors (4 images) and tyres-hud (4) thinner on visuals; text/URL coverage compensates.
- No clean vanilla race-setup screenshot found; layout from guides + CM descriptions, hex marked (est.).
- Some numbers are labelled inference/estimates in-file (AI strength→lap-time, downforce kg,
  drift scoring constants, start-light intervals, setup ranges are per-car in AC, medal thresholds).
- AC vs ACC vs Content Manager vs mods are explicitly disambiguated in files — build team must check
  which layer a spec comes from before implementing (esp. assists TC numbering, HUD paradigm, weather).

## Wave 2 (launched 02:12 HKT, Cosmic override: exact clone, push everything)
- recon/images/ NO LONGER gitignored per Cosmic; parent pushed WIP snapshot c11c35f (198 images/21MB wave-1).
- 30 MORE agents launched (60 total): measurement-grade *-deep.md topics, up to 12 images/agent.
  R1 ui deep measurements; R2 hud exact apps/layout; R3 cars exhaustive roster/specs/liveries/cockpits;
  R4 tracks corner-by-corner; R5 physics enumerated setup/tyre/assists/damage/AI-grip; R6 modes enumerated career/events/drift/TA/CM.
- INDEX/STATUS to be updated with wave-2 counts on completion. Recon coordinator still does not push git.

## Wave 2 complete (60/60 total, verified 02:21 HKT)
- 30/30 wave-2 workers completed, no respawns. 60 topic md total, 444 images, 43.76 MB.
- Sources merged per team (ui122 hud92 cars134 tracks134 physics70 modes106 entries).
- Gaps ranked: (1) exact medal targets/career calendars partly unpublished; (2) per-car setup click lists + tyre LUTs encrypted/unpublished (estimates labelled);
  (3) no clean vanilla loading/pause/results + ACC podium screenshots; (4) drift/TA exact formulas unpublished (fitted to anchors);
  (5) some wave-2 images are re-encodes/diagrams, not new captures.
## Wave 3 launching (90 total): ui-audit x5, hud-audit x5, cars-gap x5, tracks-gap x5, physics NUMBERS x5, modes-gap+FIDELITY x5.
Cold-start: read INDEX.md top-20 + wave-2 list, this STATUS, then audit/gap files as they land. Next topics after wave 3: fill unpublished numbers via in-game/data-file sources, audio recon, camera/replay exact, per-car gear ratios.

## Wave 3 complete — 30 Dec 2026 ~02:25 HKT (cold-start state)

- **Agents: 90/90 complete (30 wave 1 + 30 wave 2 + 30 wave 3), zero respawns needed.**
- **Verified on disk:** 89 topic markdown files + root `FIDELITY.md` = 90 recon docs; **452 images, 45.14 MB**; 840 merged source entries across team `sources.json` files (ui 121, hud 102, cars 231, tracks 182, physics 99, modes 105). All 30 wave-3 output files verified present, including `recon/FIDELITY.md` (41,897 B) and `recon/physics/NUMBERS.md` (52,311 B, 18 JS blocks, `node --check` clean per worker).
- Recon coordinator did **not** git commit/push (by design); parent/build coordinator/overnight loop snapshots and pushes. GitHub Pages live at https://ensy.zip/web-ac/ per parent.
- Build state in audits is as observed ~02:23–02:25 HKT from source inspection; `qa/` had only harness + menu proof/crash screenshot, so audits are source-measured, not screenshot-verified. Recheck file/line refs before fixing — build swarm is live and may already have fixed items.

### Ranked remaining gaps (next recon topics, overnight)
1. **QA screenshot baselines:** 1920×1080 captures of every WEB-AC screen (menu/select/setup/settings/HUD/results) to convert source audits into visual diffs; FIDELITY.md merge pass incorporating wave-3 audits.
2. **Unpublished numbers:** exact Special Events medal targets, career championship calendars/unlock edges, per-car setup click lists, tyre LUT points, exact drift/Time Attack formulas, official track radii/kerb hex/signage inventories, Spa elevation survey — estimates in recon stay labelled `[EST]`/`[GAP-EST]`.
3. **Audio recon** (engine/tyre/wind/UI sounds per class) — not yet covered.
4. **Camera/replay exact** (F1–F8 cameras, trackside cams, replay transport) — partially covered in modes.
5. **Per-car gear ratios** beyond the 16 road cars filled in wave 3; AC-UI rows still missing for Huayra BC and a few variants.
6. **Re-audit after build fixes:** rerun ui/hud audit topics against fixed build + QA screenshots; verify mirrored-track fix (Spa/Brands `z→−z`), cockpit builder, `inPit` refresh, flags channel, grip-axis wiring.
7. Clean vanilla loading/pause/results + ACC podium screenshots still not retrieved; layouts reconstructed from descriptions, percentages marked estimated.

### Cold-start instructions for overnight loop
Read this file + `INDEX.md` (wave-3 section) + `FIDELITY.md` top-30. Spawn light workers only (web search/fetch, small images ≤1280w JPEG q80; no headless browsers/npm/heavy processing; VM tiny/shared). Workers write only under `recon/`, no git. New topics: one agent each, output `recon/<team>/<slug>.md` ending `Fix order for build:` (audits) or `Replicate in WEB-AC:` (reference), sources in `recon/<team>/sources-<slug>.json`, then merge into team `sources.json` and update INDEX/STATUS counts with verified `ls`/`find` numbers only.
