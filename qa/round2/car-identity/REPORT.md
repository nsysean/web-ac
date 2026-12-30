# Round2 T1-A5 — car identity screenshots (12 cars, hero + chase)

Drive: `qa/round2/car-identity/drive.mjs` (harness flock + RAM gate, ONE
browser, 1280×720). Hero via real UI: menu → Quick Race → click each
`[data-car-card]` row. Chase via API fallback
`window.__webac.startRace({mode:'practice',opponents:0,trackId:'monza'})`
+ `setCamera('chase')`, stationary on grid, page reloaded per car inside
the same flock session. Console/page errors: **none** in any run
(run1/3/4/5/7 logs; warnings none). Raw probes in `results.json`.
Contact sheets: `hero-contact-sheet.png`, `chase-contact-sheet.png`
(crops of the full 1280×720 PNGs; all 24 verified 1280×720).

## Timing / teammates' body work
At first check (01:58 UTC) body work had NOT landed: single
`assets/models/ferrari.glb`, `useModelPath` = every non-formula/312T car.
It landed live 01:59–02:04 UTC (T1-A1 dims, A2 parts, A3 mesh assembly,
A4 GLB gating; see REPORT-dims/parts/mesh/glb.md in this dir) while run1
queued ~14m for the flock. All shots below are POST-landing (run3
03:51 UTC hero Abarth; run4 03:58–04:22 UTC the rest; run7 Abarth chase
re-shoot). No re-shoot of pre-landing state exists — run1's only capture
attempt wedged (below), so there is no before/after pair from this task;
the before state is documented in qa/reviewers/car-select/REPORT.md
(Ferrari GLB under Abarth label + black interior box).
Roster also grew 12 → 24 cars mid-run (24 rows in select); this task
shot the original 12 as tasked. New 12 (audi-sport-quattro, bmw-1m-coupe,
bmw-m3-e30, lotus-exige-s-v6, mazda-mx-5-na, toyota-gt86, audi-r8-lms,
ferrari-488-gt3, lamborghini-huracan-gt3, porsche-911-gt3-r, lotus-49,
mazda-787b) are NOT identity-shot here.

## Capture wedge (method note)
Unfrozen CDP capture: hero shot 1 took 66s, shot 2 timed out at 150s
twice (run3 aborted) — SwiftShader main-scene postfx behind the opaque
select screen. Fix (adapted from verify/settings): cancel main rAF
(`__webac._raf`) + hide main canvas before hero capture (hero stage has
its own loop, select root opaque → zero visual change); chase freezes
after camera settle, reload per car. Hero captures then 130–350ms;
chase captures still ~49–60s each (full-scene surface), 3 first-attempt
60s timeouts all succeeded on retry. Queue history: run1 ~14m, run2
35m then runtime restart killed it in queue, run3 ~61m, run4 ~4m,
run5/6 Abarth re-shoot queued ~50m total (one capture timeout, one
runtime restart in queue), run7 got the lock immediately post-restart — flock contention with verify/* drives throughout;
RAM available 85–990MiB during waits.

## Verdict table
Probe for every car, hero and chase: `bodySource='parts'`,
`usedModel=false` — **no GLB misuse anywhere; even the 458 is procedural**
(GLB is opt-in only and no roster car opts in). Mesh counts hero 90–175,
chase 236–378. Selected row + hero label matched clicked car every time;
hero canvas 314×187, SVG fallback hidden.

| Car | Hero | Chase | Identity verdict |
|---|---|---|---|
| Abarth 500 Assetto Corse | hero-abarth-500-assetto-corse.png | chase-abarth-500-assetto-corse.png | ✅ Tall white/red hatch, roof spoiler, roundel — reads Abarth, not Ferrari. Glass dark, seats visible, no black box. |
| BMW M3 E92 | hero-bmw-m3-e92.png | chase-bmw-m3-e92.png | ⚠️ White long-bonnet coupe + M stripes reads M3; nose droops wedge-like, exposed quad round lamps, cabin/roof near-black slab from rear. |
| Ferrari 458 Italia | hero-ferrari-458-italia.png | chase-ferrari-458-italia.png | ⚠️ Red low mid-engine silhouette + round tails correct; huge black circular side intake, black nose panel, glasshouse is a black box (darkest of the set). Procedural, not the GLB. |
| Nissan GT-R Nismo | hero-nissan-gt-r-nismo.png | chase-nissan-gt-r-nismo.png | ⚠️ Slab-sided white coupe, quad round tails + wing read GT-R from rear; hero profile too flat/wedge, cabin placement vague. |
| BMW Z4 GT3 | hero-bmw-z4-gt3.png | chase-bmw-z4-gt3.png | ✅ Long bonnet, big wing, roundel 68, M stripes. Cabin black behind wing from chase. |
| McLaren MP4-12C GT3 | hero-mclaren-mp4-12c-gt3.png | chase-mclaren-mp4-12c-gt3.png | ✅ Orange low wide GT3, wing, roundel. Black cabin tub visible over rear deck. |
| Mercedes-Benz SLS AMG GT3 | hero-mercedes-benz-sls-amg-gt3.png | chase-mercedes-benz-sls-amg-gt3.png | ✅ Silver very-long-bonnet/cabin-back GT3. ⚠️ thin teal line artifact along hero sill. |
| Ferrari SF15-T | hero-ferrari-sf15-t.png | chase-ferrari-sf15-t.png | ✅ Red modern F1: front/rear wings, airbox, slicks. |
| Ferrari 312T | hero-ferrari-312t.png | chase-ferrari-312t.png | ✅ Red classic F1, tall airbox, wide rear tyres; distinct from SF15-T though bodywork still fairly modern-looking. |
| BMW M3 E30 Drift | hero-bmw-m3-e30-drift.png | chase-bmw-m3-e30-drift.png | ✅ Boxy white E30, quad lamps, big wing, M stripes — most faithful of the closed cars. |
| Lotus Elise SC | hero-lotus-elise-sc.png | chase-lotus-elise-sc.png | ✅ Yellow open roadster, exposed seats/hoops, quad tails. No roof/glass box. |
| KTM X-Bow R | hero-ktm-x-bow-r.png | chase-ktm-x-bow-r.png | ✅ Orange/black open tub, cycle fenders, rear wing + diffuser. |

## Summary
- Silhouette matches label for all 12 in hero; chase rear views are
  mutually distinct (tails/wings/colours/plates). The old failure mode —
  one Ferrari GLB silhouette under every label — is gone in both views.
- Black box: the huge GLB interior shell is gone. Remaining: dark
  glasshouse reads as a black slab on 458 (worst), M3 E92, GT-R and GT3
  cabins from chase-rear; hero glass is dark but seats/dash hint through
  on Abarth/E30/Z4.
- GLB misuse: none. `usedModel=false` ×24 probes; ferrari.glb unused by
  default even for the 458 (opt-in gate, REPORT-glb.md).
- Weakest identities: GT-R and M3 E92 hero profiles (flat wedge nose);
  458 details (intake/nose panel) crude vs its correct proportions.
- Abarth chase first shot was black (hero freeze had hidden the main
  canvas; no reload before first chase car) — drive.mjs fixed
  (reload before first chase when hero ran) and re-shot in run7 (white hatch rear, round tails, roof spoiler,
  glass visible — chase verdict ✅).
