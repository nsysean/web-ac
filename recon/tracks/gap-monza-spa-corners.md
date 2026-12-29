# Monza + Spa corner-data gaps — WEB-AC recon (Wave3 R4)

Reference only, under `recon/` only. Do not ship names, logos, signage text or images; fictionalise in game. Fills gaps explicitly left in `monza-corners-deep.md` + `spa-corners-deep.md`: **radii, kerb heights, signage, braking boards**. Light web pass only.

> **Headline verdict:** Official per-corner radii for the missing Monza corners and for *all* Spa corners, official kerb paint hex, and an official signage/board inventory for either circuit are **unpublished** — searched again this pass (circuit, FIA/F1, Pirelli, Driver61, sim guides), still not found. What *is* now fillable: (1) independently **measured tightest radii** from mapped centreline/racing-line geometry for every missing corner, (2) **FIA standard kerb profiles in mm** (Vallelunga/domed/negative) plus circuit-specific dated kerb notes, (3) a **board-by-board inventory** from driver/sim guides cross-checked against FIA notes, (4) Monza's **2026 change list verified verbatim** from FIA notes, and (5) the Parabolica runoff conflict **resolved as a timeline**, not a contradiction. Everything else below is labelled **build-spec** — use it, don't cite it as surveyed.

## 0. How to read radii (why sources disagree)

Three different numbers circulate and the deep files mixed them:

- **Official design radius** (Monza only, 4 corners): Biassono ~300 m, Lesmo 1 75 m, Lesmo 2 35 m (36 m in one history), Serraglio >600 m. [official](https://www.monzanet.it/en/circuit/)
- **Measured tightest radius**: minimum curvature radius of a mapped line. Two independent mappers used here — Apex Grid's measured line (Monza 11 bends = official 11; Spa 18 bends vs 19 official, Raidillon merged) and TRACK/OSM centreline curvature (Monza only; its chicane segmentation double-counts, so its 11 m Rettifilo / 15 m Roggia are centreline kink minima, *not* drivable-line radii — treat as lower bound only). Validation: Apex Grid Lesmo 1 = 72 m vs official 75 m, Biassono 258 m vs ~300 m, Lesmo 2 44 m vs 35 m — i.e. measured-tightest ≈ official ±25%, good enough for spline minima, not a survey. [Apex Monza](https://www.f1apex.com/en/circuits/monza/) [Apex Spa](https://www.f1apex.com/en/circuits/spa/) [TRACK Monza/OSM](https://trackmotorsport.app/tracks/autodromo-nazionale-monza/)
- **Arc-average radius** (what the Spa deep file's build radii actually were — Pouhon 260/210 m, Blanchimont ~320 m): describes the whole sweep, **overstates tightness at apex by 2–3×**. Do not use as spline radius; the car would be far too fast at apex. Corrected below.

**Build rule:** spline centreline minimum radius = measured-tightest value (rounded), opening to 1.5–3× that on entry/exit for long corners. Constant-radius arcs only for hairpins/chicane apexes.

## 1. Monza radii — gap filled (measured), official still unpublished

Official radius for T1/T2, T4/T5, T8–T10, T11: **unpublished** (official page gives only angle/speed: T1 "very tight 90°", Ascari "fairly wide radii", Parabolica "radius that opens out").

| Turn | Official | Measured tightest (Apex) | OSM centreline min (TRACK) | **Build-spec spline min → opening** | Correction vs deep file |
|---|---|---|---|---|---|
| T1 Rettifilo R | unpublished, 90° | 28 m, 60° | 11 m (kink artefact) | **24 m** | deep 15–25 m → raise top end |
| T2 Rettifilo L | unpublished | 23 m, 81° | 11 m (artefact) | **22 m** | as above; T2 is the tightest point of lap |
| T3 Biassono R | ~300 m | 258 m, 53° | — (merged) | **280 m** | keep ~300 m class |
| T4 Roggia L | unpublished | 36 m, 52° | 15 m (artefact) | **34 m** | deep 20–35 m → use top end |
| T5 Roggia R | unpublished | 40 m, 44° | 15 m (artefact) | **38 m** | deep 25–40 m ✓ |
| T6 Lesmo 1 R | 75 m | 72 m, 100° | 60 m | **72 m** | ✓ validated |
| T7 Lesmo 2 R | 35 m | 44 m, 65° | 27 m | **38 m** | between official/measured |
| Serraglio L | >600 m | not counted as bend | — | **650 m** | ✓ |
| T8 Ascari L | unpublished "wide" | 49 m, 51° | 35 m (merged T8–10) | **50 m** | **deep 60–90 m too wide — fix** |
| T9 Ascari R | unpublished | 100 m, 49° | — | **90 m** | deep 70–120 m ✓ (middle is the fast one) |
| T10 Ascari L | unpublished, exit widened 2024 | 65 m, 38° | — | **65 m → 110 m opening** | deep 80–120 m too wide at apex |
| T11 Alboreto/Parabolica R | unpublished, increasing | 75 m, 169° | 54 m | **68 m min (early) → 160 m exit** | deep 60→150 m ✓ shape, min is early not mid |

Sanity vs speeds in deep file: T8 50 m at ~200 km/h needs F1-class downforce — correct, Ascari is a downforce chicane, not a geometry-fast one. If the game car is GT-class, keep radii and let apex speed fall; do not widen Ascari to hit F1 speeds.

## 2. Spa radii — gap filled (measured), official unpublished for all 19

No official radius for any Spa corner found (circuit/F1 pages give names, gradient 15% Raidillon, 102.2 m relief, no radii). Apex Grid bend→official mapping: bend1=T1, bends2–3=T2–4 merged, then bend4=T5 … bend18=T19.

| Turn | Measured tightest | Angle | **Build-spec spline min → opening** | Correction vs deep file |
|---|---|---|---|---|
| T1 La Source R | 19 m | 144° | **20 m** | deep ~25 m → tighten |
| T2 Eau Rouge L | (merged, see T3) | — | **140 m** build | deep ~180 m; bottom kink is gentle, compression does the work |
| T3 Raidillon R | 126 m | 44° | **125 m** | deep ~140 m ✓ |
| T4 Crest L | 149 m | 19° | **150 m** | deep ~220 m → tighten; blind crest still flat-out via gradient |
| Kemmel kink R | not counted | — | **600 m+** | ✓ gentle |
| T5 Les Combes R | 54 m | 60° | **54 m** | deep ~55 m ✓ |
| T6 Les Combes L | 58 m | 58° | **58 m** | deep ~70 m → tighten |
| T7 Malmedy R | 63 m | 64° | **63 m** | **deep ~120 m 2× too wide — fix** |
| T8 Bruxelles R | 46 m | 180° | **46 m min, long arc** | **deep ~90 m 2× too wide — fix** (long ≠ wide; it tightens) |
| T9 Jacky Ickx L | 54 m | 74° | **54 m** | deep had no radius — filled |
| T10 Pouhon 1 L | 98 m | 73° | **98 m** | **deep ~260 m arc-avg — fix** |
| T11 Pouhon 2 L | 142 m | 67° | **130 m** | **deep ~210 m — fix**; T10 tighter than T11 on measured line |
| T12 Fagnes R | 75 m | 92° | **75 m** | deep ~110 m → tighten |
| T13 Fagnes L | 73 m | 81° | **73 m** | deep ~130 m → tighten |
| T14 Campus R | 51 m | 90° | **55 m** | **deep ~150 m 3× too wide — fix** |
| T15 Paul Frère R | 101 m | 70° | **100 m** | deep ~180 m → tighten |
| T16 Blanchimont 1 L | 276 m | 28° | **260 m** | deep ~320 m ✓ class |
| T17 Blanchimont 2 L | 132 m | 40° | **135 m** | deep had no radius — filled; second part is the commitment |
| T18 Bus Stop R | 30 m | 74° | **30 m** | deep ~35 m ✓ |
| T19 Bus Stop L | 24 m | 102° | **25 m** | deep ~45 m → tighten; exit traction corner |

Cross-check: a second geometry table (Cuore Sportivo, 20-turn segmentation) gives La Source 38 m / Pouhon 368 m / Blanchimont 193+96 m — arc-average style numbers, inconsistent segmentation; **rejected** in favour of Apex measured-tightest, recorded here so nobody re-imports it. [cuoresportivo](https://cuoresportivo.com/en/place/circuit-de-spa-francorchamps/)

## 3. Kerb heights — FIA standard profiles fill the gap; circuit paint hex unpublished

No Monza- or Spa-specific kerb height in cm is published for the current layouts. But kerbs are FIA-standard types with published heights, and dated FIA notes pin specific corners:

- **Positive "Vallelunga" apex kerb: 50 mm or 100 mm high** (FIA Internal Guidelines for Motor Racing Course Construction, Issue 17, Sep 2020, Fig.1 Type 1). [Vallelunga kerb figure](https://bilsportboka.no/wp-content/uploads/2022/01/Vallelunga.pdf)
- **Domed ("sausage"/banana) kerb: typically 50 mm** — Masi's "the 50mm ones" (Paul Ricard 2021), Yas Marina 50 mm, Losail pyramid 50 mm. [kerb survey](https://www.greenycars.com/f1-kerbs/) [RaceFans](https://www.racefans.net/2018/11/24/f1-drivers-ask-fia-to-reconsider-sausage-kerbs-after-macau-crash/)
- **Negative kerb: −50 mm type** (outer edge below track level; FIA studied −25/−50 mm variants). [TracingInsights FIA note](https://tracinginsights.com/fia-docs/2018/australian-grand-prix/2018_australian_grand_prix_2018_race_directors_note_-_doc_2_0)
- **Spa dated specifics (2015 FIA notes, pre-2022 — historic layer only):** 50 mm domed kerb behind T1 exit kerb; 50 mm Vallelunga + 100 mm combination kerb at T2 apex; 30 mm domed kerb on concrete strip at T4 apex; 2 m green non-slip paint T16–17. 2022 removed the T2 temporary combination element → single apex kerb **1.6 m wide** (width published, height not). T7 exit kerb reduced to **max 2 m from track edge**, same at T14 exit (2021 notes). [2015 Spa notes](https://docslib.org/download/12767054/2015-belgian-grand-prix-21-23-august-2015) [2022 FIA changes](https://formularapida.net/en/fia-shares-changes-at-spa-francorchamps-circuit-drs-zones-more/) [T7/T14 width](https://www.f1technical.net/news/23410)
- **Monza dated specifics:** sausage kerbs removed T1/T2 + T4/T5 in **2022** (not only 2024 — deep file conflated; 2024 then flattened/replaced all kerbs, Ascari "practically no height", historic Ascari drain ~10 cm drop gone). Parabolica sausage removed same day after Peroni F3 crash, 7 Sep 2019. **2026: new negative kerbs** left before T1, right before T4, right before T8, each from the 100 m brake marker (see §5). [2022 removal](https://feederseries.net/2022/09/08/sausage-kerbs-removed-at-monza-drivers-happy-we-will-be-safer-without/) [2024 flat](https://www.autohebdof1.com/news/f1/More-than-100-meters-of-DRS-added-to-Monza-for-the-2026-italian-GP.html) [Autosport Ascari](https://www.autosport.com/f1/news/how-the-controversial-kerb-tweaks-have-really-changed-monza/10649299/)

**Build-spec kerb stack (both circuits, modern era):**

| Element | Visual height | Collision | Where |
|---|---|---|---|
| Flat apex/exit kerb (rumble) | 0.03–0.05 m | 0.02 m step + rumble | everywhere; Monza Ascari/Roggia flattest 0.02 m |
| Vallelunga apex block | 0.05 m | soft, unsettles | Spa T2 (1.6 m wide), chicane apexes |
| Domed/sausage deterrent | 0.05 m (never 0.10 modern) | soft launch-risk only in historic toggle | historic Monza T1/T4/T11, Spa T1 exit/T4 (pre-2022 layer) |
| Apex "buttons" (Spa Les Combes/Fagnes) | 0.03–0.05 m discs | rumble only | inside T5, T12, T13; height unpublished — build-spec |
| Negative kerb | −0.03 to −0.05 m dip | none (visual + grip edge) | Monza pre-T1/T4/T8 from 100 m board (2026); Spa T6 exit historic |
| Green apron/paint | flush 0.00–0.01 m | low grip | exits both circuits; 2 m wide where specified |

**Paint hex:** circuit paint specification **unpublished** for both. Flag-proxy is the honest source: Italy's flag colours are Pantone-specified (Fern Green 17-6153 / Bright White 11-0601 / Scarlet Red 18-1662, rendered ≈ `#008C45/#F4F5F0/#CD212A`; common digital rendering `#009246/#FFFFFF/#CE2B37` — deep file's tricolore hexes match the latter, keep). Belgium black/yellow/red generic ≈ `#000000/#FFD700/#FF0000`; kerbs use only red/yellow, weathered to deep file's `#C8102E/#FFD200` — keep, label sampled. [Italy flag colours](https://commons.wikimedia.org/wiki/File:Flag_of_Italy.svg) [flag hex survey](https://www.analogouscolors.com/flags/)

## 4. Braking boards — inventory filled (driver/sim guides + FIA notes)

No official board inventory published for either circuit. Below merges Driver61 (Spa, real-car guide), LMU/ACC/GT guides (Monza/Spa sim, laser-scanned layouts), and FIA notes (which incidentally confirm 100 m markers exist at Monza T1/T4/T8). Board *existence/numbers* = high confidence where two guides agree; *side* only where stated. Fictionalise numerals? No — distance numerals are functional, keep 50/100/150/200/250.

**Monza** (brake points are GT3/sim unless noted; F1 brakes later):

| Zone | Boards | Side / reference | Brake point |
|---|---|---|---|
| T1 Rettifilo | 200/150/100/50 | left, "clearly visible on the left top"; negative kerb left from 100 m (2026 FIA) | GT3 ~150 m, F1 ~100–120 m |
| T4 Roggia | 150/100/50 | footbridge over braking zone; guardrail end right is alt ref; negative kerb right from 100 m (2026) | ~100 m (just before board) |
| T6 Lesmo 1 | **none verified** | orange marshal stand = brake ref | at marshal stand |
| T7 Lesmo 2 | 100/50 | 50 m board verified in 3 guides | at/just after 50 m |
| T8 Ascari | 150/100/50 | overhead signs just before marker; negative kerb right from 100 m (2026) | just after 100 m |
| T11 Parabolica | 150/100/50 | flag-light panel alt ref | ~100 m |

Sources: [LMU Monza guide](https://lemansultimate.wiki.gg/wiki/Track_Guide:_Monza) [sim braking table](https://www.rwxqsgd5.com/monza-sim-racing-guide) [AllFastThings](https://allfastthings.com/en/sim-racing/blog-item/2023/10/23/Monza-Track-Guide) [FIA 2026 notes](https://www.fia.com/system/files/documents/doc_18_-_2026_monza_event_-_f3_monza_competition_notes_2026_v2.pdf)
Deep-file correction: Lesmo "small boards 60–70 m" — **not corroborated**; build Lesmo 1 with marshal-stand ref + no boards, Lesmo 2 with 50 m board only (plus 100 m). Absence of boards at Lesmo 1 is itself the authentic detail.

**Spa:**

| Zone | Boards | Side / reference | Brake point |
|---|---|---|---|
| T1 La Source | 150/100/50 | left fence (Driver61) | ~100 m board past pit exit |
| T5 Les Combes | 250/200/150 (+100/50 in sim) | left fence (Driver61: 250/200/150) | F1 ~70–100 m; GT ~100 m board |
| T8 Bruxelles | 150/100 | left fence (Driver61) | ~100 m / red-yellow kerb start left |
| T10 Pouhon | **none** | hoardings/barrier refs right | brush/lift only |
| T12 Fagnes | 50 only (sim) / none (Driver61) | Driver61: end of barrier + start of entry kerb, left; GT7 guide: "brake under the Spa bridge, just before 50 m board" — bridge unverified in real guides, likely sim scenery | just after 50 m board (sim) |
| T14 Campus | 50 (sim) | — | just after 50 m |
| T18 Bus Stop | 150/100/50 | left fence (Driver61 confirms run, numbers from sim/GT7) | just after 150 m (GT) / ~100 m (F1) |

Sources: [Driver61 Spa](https://driver61.com/circuit-guide/spa/) [GT7 Spa guide](https://strat1.co.uk/gt7-spa-francorchamps-guide) [GT Coach Spa](https://gtcoach.app/gt7/daily-races/2026-w42-race-b-spa-francorchamps/)
Build rule: boards **only** at T1/T5/T8/T18 (+50 m at Fagnes/Campus optional); Pouhon/Blanchimont/Raidillon get none — restraint is the realism.

## 5. Signage & furniture — what's verified, what's unpublished

- **Trackside corner-name boards: none verified at either circuit, again.** Names live on maps, grandstand fascias/ticketing, HUD. Do not invent physical name signs. (Spa T9's old "Speaker's Corner" came from a speaker tower — a PA tower prop at T9 is the authentic nod, not a sign.) [F1 Spa names](https://www.formula1.com/en/latest/article/explained-how-every-corner-at-the-circuit-de-spa-francorchamps-got-names.1o6cyXf5F6q9VFFcgMqTqs) [Mercedes Monza names](https://www.mercedesamgf1.com/news/explained-how-the-monza-corners-got-their-names)
- **Monza 2026 verified change list** (FIA F3 competition notes v2, Sep 2026 — resolves deep file's "verify before claiming"): new asphalt patch T2; new wall + debris fence left of main straight; **negative kerbs** left pre-T1 / right pre-T4 / right pre-T8 from 100 m markers; **first part of T5 LHS gravel replaced by asphalt**; natural grass right of T9 apex; new fences left T10–T11; pit-exit white line shortened to Safety Car Line 2. Pirelli/F1 summary ("kerbs T1/T4/T8 rebuilt, T5 gravel→asphalt") is the same list compressed. Escape-road rules: T1–T2 four rows of polystyrene blocks; T4 overshoot keep right of yellow line + bollard, rejoin after T5 asphalt. [FIA notes PDF](https://www.fia.com/system/files/documents/doc_18_-_2026_monza_event_-_f3_monza_competition_notes_2026_v2.pdf) [F1/Pirelli](https://www.formula1.com/en/latest/article/what-tyres-will-the-teams-and-drivers-have-for-the-2026-italian-grand-prix.7nOpWdCgvCBFDGlnODs0gk) [summary](https://www.motorbiscuit.com/fia-confirms-9-changes-made-to-monza-for-the-2026-italian-gp/)
  - Build impact: if cloning 2024–25, keep T5 gravel; if 2026, T5 exit = asphalt first section + negative kerbs in braking zones. Pick one era, label it.
- **Parabolica runoff conflict resolved:** 2014 ~35% of gravel → asphalt (Whiting/FIA, driver-requested); 2019 sausage at exit removed after Peroni; **2022 asphalt reduced to ~2 m green-painted strip + gravel beyond** (AutoHebdo + feeder-series driver quotes agree). Deep file's "tarmac runoff" guides are pre-2022. Build: exit kerb → 2 m green asphalt → gravel → grass/tyre/Armco. [2022 change](https://www.autohebdof1.com/news/f1/the-changes-made-at-Monza-for-the-Italian-Grand-Prix.html) [2014 change](https://racer.com/2014/09/01/f1-fia-defends-parabolica-gravel-changes-at-monza) [driver quotes](https://feederseries.net/2022/09/08/sausage-kerbs-removed-at-monza-drivers-happy-we-will-be-safer-without/)
- **Spa crossings (bridge inventory gap):** Spa crosses spectators mainly by **tunnels**, not bridges — Eau Rouge (inside, to Fan Zone), under Malmedy (outside→inside Rivage/Bruxelles), under Campus/Stavelot, between Stavelot and Blanchimont, under Bus Stop chicane. One **gantry over the T9→Pouhon straight** (Speed Corner grandstand runs to it). The Eau Rouge stream bridge/culvert at T2 is the only track-over-water bridge. No verified footbridge over Fagnes (sim-only claim). Build: tunnel portals in banks at those five points + one plain gantry T9–T10; no decorative bridges elsewhere. [GA guide/tunnels](https://oversteer48.com/spa-general-admission-bronze-area-guide-tips-f1-belgian-gp/) [Speed Corner stand/gantry](https://oversteer48.com/speed-corner-spa-francorchamps-grandstand/) [circuit walk](https://en.relais-des-fagnes.be/wandeling-circuit-f1)
- **Marshal/light panels:** exact post inventory **unpublished** both circuits. Build-spec placement: light panel + marshal post at every braking-zone entry and blind exit (Monza T1/T4/T6/T8/T11, Serraglio underpass; Spa T1/T5/T8/T12/T18, Raidillon crest, Pouhon exit), orange posts in forest gaps, catch fence before every stand. DRS boards: Monza pit straight + Lesmo2→Ascari; Spa Kemmel + pit straight (era-dependent, fictionalise sponsor side).
- **Hoardings:** sparse, stand roofs/fences only (deep files correct); all text/logos fictionalise. Monza signature = tricolore kerbs + green boards; Spa = red/yellow kerbs + forest. No new inventory found — **unpublished**, keep deep-file placement.

## 6. Remaining unpublished (explicit, stop searching)

1. Official radii: Monza T1/T2/T4/T5/T8/T9/T10/T11; Spa all 19. → measured-tightest build values §1–2.
2. Kerb paint hex / paint spec, both circuits. → flag-proxy + sampled hex §3.
3. Current-layout kerb height per corner (cm), both circuits; Spa button dimensions. → FIA standard profiles §3.
4. Official signage, board, marshal-post, light-panel inventories, both circuits. → guide-derived board tables §4, build-spec posts §5.
5. Spa per-corner elevation survey (deep file smoothed profile stands); Campus fence-width "~100 m" claim unverified — build gravel deep, fence ~60–80 m, label approx.
6. Monza Roggia footbridge exact identity in deep-file image 03 — still unverified; bridge *existence* over T4 braking is corroborated by sim guides, keep prop, don't caption photo as proof.

## Fix order for build:
1. **Spa spline radii first (biggest error):** replace arc-average build radii with §2 measured minima — Malmedy 63, Bruxelles 46, Pouhon 98/130, Fagnes 75/73, Campus 55, Paul Frère 100, Bus Stop 30/25, La Source 20. Re-tune apex speeds after; braking zones T5/T8/T12/T18 will move.
2. **Monza Ascari/Parabolica radii:** T8 50 m, T9 90 m, T10 65→110 m, T11 68→160 m; Rettifilo 24/22 m, Roggia 34/38 m (§1). Validate Lesmo 72/38 m against official 75/35 m as control.
3. **Kerb stack to FIA mm:** flat 0.03–0.05 m visual / 0.02 m collision, Vallelunga 0.05 m Spa T2 (1.6 m wide), buttons 0.03–0.05 m, negative −0.03…−0.05 m visual-only, sausage 0.05 m historic-toggle only — delete any 0.08–0.12 m modern sausage.
4. **Era lock + runoff fixes:** Monza pick 2024–25 (T5 gravel) or 2026 (T5 asphalt + negative kerbs pre-T1/T4/T8 + T9 grass + shortened pit-exit line); Parabolica exit = kerb → 2 m green → gravel in both eras.
5. **Boards exactly as §4, nowhere else:** Monza T1/T4/T8/T11 full runs, Lesmo 2 50 m only, Lesmo 1 marshal-stand ref with no boards; Spa T1/T5/T8/T18 runs, optional 50 m Fagnes/Campus, none at Pouhon/Blanchimont/Raidillon.
6. **Signage restraint:** no corner-name boards either circuit; names HUD/minimap/grandstand fascia only; Spa tunnel portals ×5 + T9–Pouhon gantry + T9 speaker tower; Monza polystyrene escape blocks T1–T2, yellow line/bollard T4–T5; fictionalise all hoarding text.
