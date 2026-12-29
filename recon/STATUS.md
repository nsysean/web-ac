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
