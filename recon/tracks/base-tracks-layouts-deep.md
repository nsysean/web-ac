# Assetto Corsa (2014) — EVERY Base Track & Layout, Deep Table

Reference only, `recon/` only. Scope: original *Assetto Corsa* (Kunos), **base game
incl. free updates, DLC excluded**. Builds on `circuit-roster-layouts.md` (read
first); this file is the base-only exhaustive cut with direction, fictional-vs-real
and per-layout differences.

## Counting — resolved

- **35 base layouts / 15 base venues.** Altar of Gaming: 45 layouts total =
  35 base + 10 DLC [1]. DLC excluded here: Nordschleife ×4 (Dream Pack 1),
  Barcelona-Catalunya ×2 (Dream Pack 2), Brands Hatch ×2 (Dream Pack 3),
  Red Bull Ring ×2 (Red Pack) = 10 layouts / 4 venues → 19 venues total [2][3].
  (Wikipedia's "15 official race tracks; 4 DLCs marked" is only coherent as
  15 *base* venues + 4 DLC venues [2].)
- **Fictional: 4 venues / 13 layouts** — Black Cat County (3), Highlands (4),
  Drag Strip (5), Drift Track (1). **Real/historic: 11 venues / 22 layouts.**
- **Free-update venues (still base, no pack):** Zandvoort (2015), Black Cat
  County (v1.5, 31 Mar 2016), Highlands (v1.12, Feb 2017), Laguna Seca
  (v1.16 Bonus Pack 3, Dec 2017) [3][7]. Patch 1.5 also reportedly added two
  Nürburgring layouts, Vallelunga Classic and new drag distances [2] — which
  two Nürburgring layouts was not independently verified (see Failures).
  The other 11 venues are launch base game [3].
- Length/width/pit boxes/direction = AC in-game values from [1], cross-checked
  vs [2][3]. Turns = real-world count for that spec; ranges where counting
  conventions differ (chicanes/kinks split or merged). `—` = fictional, no
  canonical count published. Width = nominal in-game metres (real width varies
  around a lap; e.g. Vallelunga real 10.5–14 m, listed 14 [5]).
- Naming variants: un-suffixed menu entry = the "normal" layout (Black Cat
  County = Intermediate/Normal; Highlands = Int/Original; Vallelunga =
  Extended/Normal). Nürburgring internal folders `layout_gp_a/b`,
  `layout_sprint_a/b` [8]; display names GP / GP (GT) / Sprint / Sprint (GT) [1][2].
  Altar's "Monza 1996 – Road Course" is a typo for 1966 [1].

## Exhaustive base table (35 layouts)

| # | Venue (setting) | Layout | Type | Dir. | Length m | Turns | Width m | Pit boxes | Provenance |
|---|---|---|---|---|---:|---:|---:|---:|---|
| 1 | Black Cat County (fictional US desert) | Intermediate (= un-suffixed) | Fictional road | Anti-CW | 6,478 | — | 15 | 24 | Free v1.5 |
| 2 | Black Cat County | Long | Fictional road | Anti-CW | 11,244 | — | 15 | 24 | Free v1.5 |
| 3 | Black Cat County | Short | Fictional road | Anti-CW | 6,542 | — | 15 | 24 | Free v1.5 |
| 4 | Drag Strip (fictional, listed IT) | 200 m | Fictional drag | Straight | 200 | 0 | 15 | 2 | Base |
| 5 | Drag Strip | 400 m | Fictional drag | Straight | 400 | 0 | 15 | 2 | Base |
| 6 | Drag Strip | 500 m | Fictional drag | Straight | 500 | 0 | 15 | 2 | Base |
| 7 | Drag Strip | 1000 m | Fictional drag | Straight | 1,000 | 0 | 15 | 2 | Base |
| 8 | Drag Strip | 2000 m | Fictional drag | Straight | 2,000 | 0 | 15 | 2 | Base |
| 9 | Drift Track (fictional, listed JP) | Drift | Fictional drift loop | Drift* | 905 | — | 15 | 18 | Base |
| 10 | Highlands (fictional Scotland) | Int / Original (= un-suffixed) | Fictional road | CW | 8,152 | — | 10 | 24 | Free v1.12 |
| 11 | Highlands | Drift | Fictional road | CW | 5,167 | — | 10 | 24 | Free v1.12 |
| 12 | Highlands | Long | Fictional road | CW | 12,191 | — | 10 | 24 | Free v1.12 |
| 13 | Highlands | Short | Fictional road | CW | 1,714 | — | 10 | 24 | Free v1.12 |
| 14 | Imola — Enzo e Dino Ferrari (IT) | GP | Real | Anti-CW | 4,909 | 19 | 15 | 24 | Base |
| 15 | Laguna Seca (US) | GP / Main | Real | Anti-CW | 3,602 | 11 | 11 | 24 | Free v1.16 |
| 16 | Magione — Autodromo dell'Umbria (IT) | Main | Real | CW | 2,507 | 11 | 11 | 18 | Base |
| 17 | Monza (IT) | GP (modern) | Real | CW | 5,793 | 11 | 12 | 26 | Base |
| 18 | Monza 1966 (IT) | Full Course (road + banked oval) | Real historic | CW | 10,000 | 9 | 12 | 25 | Base |
| 19 | Monza 1966 | Junior Course | Real historic | CW | 2,405 | 4 | 12 | 25 | Base |
| 20 | Monza 1966 | Road Course | Real historic | CW | 5,793† | 7 | 12 | 25 | Base |
| 21 | Mugello (IT) | GP | Real | CW | 5,245 | 15 | 14 | 24 | Base |
| 22 | Nürburgring GP (DE) | GP | Real | CW | 5,148 | 15 (17‡) | 14 | 24 | Base |
| 23 | Nürburgring GP | GP (GT) | Real | CW | 5,137 | 15 (17‡) | 14 | 24 | Base |
| 24 | Nürburgring GP | Sprint | Real | CW | 3,629 | 11 (12‡) | 14 | 24 | Base |
| 25 | Nürburgring GP | Sprint (GT) | Real | CW | 3,618 | 11 (12‡) | 14 | 24 | Base |
| 26 | Silverstone (UK) | GP (Arena, 2010–) | Real | CW | 5,901§ | 18 | 14 | 24 | Base |
| 27 | Silverstone | International (pre-2010 spec) | Real historic-spec | CW | 3,619 | 10 | 14 | 24 | Base |
| 28 | Silverstone | National | Real | CW | 2,638 | 6 | 14 | 24 | Base |
| 29 | Silverstone 1967 (UK) | Historic GP | Real historic | CW | 4,710 | 8 | 14 | 20 | Base |
| 30 | Spa-Francorchamps (BE) | GP | Real | CW | 7,004 | 19 | 15 | 24 | Base |
| 31 | Trento-Bondone (IT) | Hillclimb (point-to-point) | Real hillclimb | Uphill¶ | 17,619‖ | ~90 (40 hairpins) | 8 | 4 | Base |
| 32 | Vallelunga — Piero Taruffi (IT) | Extended / Normal (= un-suffixed) | Real | CW | 4,085 | 15 (12–15‡) | 14 | 24 | Base |
| 33 | Vallelunga | Classic (Historic International) | Real | CW | 3,222 | 13 | 14 | 24 | Base (v1.5 add [2]) |
| 34 | Vallelunga | Club | Real | CW | 1,746 | 6 | 14 | 24 | Base |
| 35 | Zandvoort (NL) | GP (1999–2019 spec, pre-banking) | Real | CW | 4,307 | 14–15‡ | 13 | 18 | Free update |

\* Drift: source lists direction only as "drift" [1]; no CW/anti-CW canonical
label found — recorded as failure below, do not assume.
† Monza 1966 Road: AC database lists 5,793 m (same nominal as modern GP);
real 1955–71 road course was 5,750 m / 7 turns [4]. Treat 5,793 as database
rounding/copy, 7 turns as the historic count (corrects prior file's ~8; Junior
4 not ~5, Full 9 not ~8 [4]).
‡ Turn-count convention spread: Nürburgring GP 15 numbered vs 17 incl. kinks
(official site) and Sprint 11 vs 12 [6]; Vallelunga Extended 12 (circuit site)
/ 14 (tech sheet) / 15 (Wikipedia) [5]; Zandvoort 1999–2019 spec 15 (Wikipedia)
vs 14 named [9]. Prior file's ~10/~6 for Vallelunga Classic/Club superseded:
13 / 6 [5].
§ Silverstone GP real Arena length 5,891 m; AC lists 5,901 m [1][10].
International 3,619 m / 10 turns is the **1997–2009** layout, *not* today's
2,979 m International [10] — a historic-spec layout hiding under a modern name.
¶ Trento-Bondone is point-to-point uphill; Altar's "clockwise" label is a
database artefact, ignore it [1]. ‖ AC 17,619 m vs real course 17.3 km,
~90 turns / 40 hairpins, ~1,350–1,375 m climb [11].

## Layout differences (multi-layout venues)

- **Black Cat County (anti-CW, 15 m, 24 pits all):** Short (6,542 m) is *not*
  the shortest — it is the tight, hairpin-sequence "touge" loop (~3 min lap,
  drift-friendly); Intermediate (6,478 m, actually 64 m shorter) is the varied
  middle route; Long (11,244 m) = Intermediate + high-speed bends/long
  straights (Nordschleife Döttinger-Höhe-class top speed) [12]. Lesson: names
  ≠ length order; character is the differentiator.
- **Drag Strip (2 pits all):** one straight, five finish distances only
  (200/400/500/1000/2000 m). 400 m ≈ quarter-mile class; 2000 m = top-speed/
  gearing test. Zero corners, trivial geometry, mode-specific.
- **Highlands (CW, 10 m, 24 pits all, shared start/pits + first & final two
  corners [13]):** Short 1,714 m = in-town loop, intense; Drift 5,167 m = long
  flat smooth curves for held powerslides; Int/Original 8,152 m = fast flowing
  + jumps; Long 12,191 m = Int extension with slower curves, rock passage and
  the ~3 km "Cabhag straight" [13]. Narrowest fictional road (10 m) vs Black
  Cat's forgiving 15 m.
- **Monza (CW, 12 m):** Modern GP 5,793 m/11t/26 pits (chicanes, Lesmo, Ascari,
  Parabolica). 1966 set (25 pits): Road = pre-chicane road course alone
  (5,750 m real/7t); Full = road + 4,250 m banked oval (≈30° banking) combined
  into 10,000 m/9t figure-of-eight-style lap; Junior = 2,405 m/4t infield
  short course [4]. Same venue, three eras/purposes, near-zero shared driving.
- **Nürburgring GP (CW, 14 m, 24 pits all):** GP 5,148 m = full circuit incl.
  Mercedes/AMG Arena; Sprint 3,629 m = Kurzanbindung cut after Michael-
  Schumacher-S, skipping Michelin/Warsteiner/Bit/NGK, rejoining at final
  Coca-Cola curve — Arena kept, fast back half dropped [6]. (GT) variants are
  **11 m shorter** (5,137 / 3,618 m): only the final NGK/Veedol chicane differs
  — faster, more open GT profile vs tight F1 profile [14]. Cheapest possible
  variant: one chicane, two homologations.
- **Silverstone (CW, 14 m):** GP Arena 5,901 m/18t/24 pits (Abbey–Village–Loop
  infield + Copse–Maggotts–Becketts–Hangar–Stowe). National 2,638 m/6t = north
  half only (Copse, Maggotts, Becketts link to Wellington Straight, Brooklands,
  Luffield, Woodcote). International 3,619 m/10t = **pre-2010** southern
  layout (not the modern 2,979 m one) [10]. 1967 Historic 4,710 m/8t/20 pits =
  separate airfield-perimeter circuit (Copse, Maggotts, Becketts, Chapel,
  Stowe, Club, Abbey, Woodcote), no chicanes/Arena [15]. Four layouts, three
  eras, one airfield.
- **Vallelunga (CW, 14 m, 24 pits all):** Club 1,746 m/6t = original 1957
  short loop; Classic 3,222 m/13t = 1971–2004 International; Extended
  4,085 m/15t = 2005 extension past Cimini to Campagnano hairpin, rejoining
  at Soratte [5]. Nested growth rings — best "one venue, three difficulties"
  example in the base set.

## Single-layout venues (character in one line)

Imola 4,909/19 anti-CW (chicanes, Piratella, Acque Minerali; one of only three
anti-CW base venues) · Laguna Seca 3,602/11 anti-CW, 11 m (Corkscrew plunge,
sandy run-off) · Magione 2,507/11, 18 pits (compact low-speed learning loop) ·
Mugello 5,245/15 (fast flowing valley, Arrabbiata pair) · Spa 7,004/19, 15 m
(longest base GP lap; Eau Rouge/Raidillon, Pouhon, Blanchimont) ·
Trento-Bondone 17,619 m point-to-point, 8 m, 4 pits (40 hairpins, no grid/
pit-lane racing) · Zandvoort 4,307/14–15, 13 m, 18 pits (pre-2020 dune
circuit, no Hugenholtz/Luyendijk banking) · Drift 905 m, 15 m, 18 pits
(wide linked-slide loop).

## Patterns (base-only numbers)

- **Pit boxes:** 24 is the mode (23 of 35 layouts); exceptions Monza GP 26,
  Monza 1966 ×3 25, Silverstone 1967 20, Magione/Zandvoort/Drift 18,
  Trento 4, Drag ×5 2. Grid ceiling = pit boxes.
- **Widths:** 8 m hillclimb · 10 m Highlands · 11 m Laguna/Magione ·
  12 m Monza · 13 m Zandvoort · 14 m Mugello/Nürburgring/Silverstone/
  Vallelunga · 15 m Imola/Spa/Black Cat/Drag/Drift. Fictional ≠ narrow:
  Black Cat/Drag/Drift are the widest in the game.
- **Direction:** CW 24 layouts, anti-CW 5 (Black Cat ×3, Imola, Laguna Seca),
  straight 5 (Drag), point-to-point 1 (Trento) — Drift unlabelled. Anti-CW is
  rare enough to be a feature, and AC spends it on one fictional + two real.
- **Length ladder:** 0.2–2.0 drag · 0.905 drift · 1.71–2.64 club
  (Highlands Short, Vallelunga Club, Monza Junior, Magione, Silverstone
  National) · 3.22–4.91 national/GP-short · 5.14–5.90 GP · 7.00 Spa ·
  6.48–12.19 fictional road · 10.00 Monza Full · 17.62 hillclimb.
- **Layout reuse:** 35/15 = 2.33 layouts per venue; 7 of 15 venues multi-layout.
  Reuse mechanisms, cheapest first: distance markers (Drag), one chicane
  (Nürburgring GT), link-road cut (Sprint/National/Club), extension loop
  (Vallelunga Extended, Highlands Long), historic spec (Monza 1966,
  Silverstone 1967/International), fictional road network (Black Cat/Highlands).

## Images (reference only, do not ship)

`../images/tracks/base-tracks-deep-*.jpg` — 12 AC artwork thumbnails via [1]
(source only ~363×190 px; saved JPEG q80, all <16 KB, ≤1280 w satisfied but
low-res — see Failures). Spa/Monza-GP/Mugello/Silverstone-GP/Laguna/Highlands
already covered by `roster-*.jpg` in the same folder.

01 Black Cat Long · 02 Highlands Long · 03 Drag 400 m · 04 Drift · 05 Imola ·
06 Laguna Seca · 07 Magione · 08 Monza 1966 Full · 09 Nürburgring GP ·
10 Silverstone 1967 · 11 Trento-Bondone · 12 Vallelunga Club

## Failures / unverified (recorded, not filled)

- Drift Track direction + turn count: no canonical CW/anti-CW or corner count
  found; source labels it only "drift" [1]. Fictional layouts (Black Cat,
  Highlands) likewise have no published turn counts — left `—`, not estimated.
- Zandvoort exact free-update patch version not verified (2015 only [7]);
  which two Nürburgring layouts patch 1.5 added not independently verified [2].
- Monza 1966 Road length conflict AC 5,793 m vs real 5,750 m [1][4]; Silverstone
  GP 5,901 vs 5,891 m and Trento 17,619 vs 17.3 km likewise AC-vs-real [1][10][11].
- Turn counts are convention-dependent (ranges given); no single authoritative
  count exists for Nürburgring/Vallelunga/Zandvoort.
- Images: Altar artwork is ~363 px wide; no larger source fetched (light-only
  constraint). No image download failed (12/12).

## Sources

- [1] Altar of Gaming, AC tracks (35 base + 10 DLC; length/width/pits/direction):
  https://altarofgaming.com/game/assetto-corsa/tracks/
- [2] Wikipedia, Assetto Corsa (venue/layout grouping, patch 1.5 contents):
  https://Wikipedia.co.uk/wiki/Assetto_Corsa
- [3] Bloxodes, All 19 Tracks and Their Layouts (base/free/DLC provenance):
  https://bloxodes.com/wiki/assetto-corsa/tracks
- [4] Monza Circuit (Junior 2,405/4, Road 5,750/7, Oval 4,250, Combined 10,000/9):
  https://en.wikipedia.org/wiki/Autodromo_Nazionale_Monza
- [5] Vallelunga Circuit (Extended 4,085/15, Classic 3,222/13, Club 1,746/6):
  https://en.wikipedia.org/wiki/Vallelunga_Circuit
- [6] DTM Nürburgring Sprint facts (3,629 m, 11 corners, CW):
  https://www.dtm.com/en/news/DTM-title-race-at-the-Nuerburgring-Engel-under-pressure-from-chasing-pack
- [7] AC version history (Zandvoort 2015, Highlands v1.12, Laguna v1.16):
  https://zero1gaming.io/games/assetto-corsa
- [8] rustyAC compatibility (internal layout folder names):
  https://rustyac.com/compatibility
- [9] Circuit Zandvoort (1999–2019: 4,307 m, 15 turns):
  https://en.wikipedia.org/wiki/Circuit_Park_Zandvoort
- [10] Silverstone International historic (3,619 m/10, 1997–2009 spec):
  https://gonkyracing.com/en/tracks/Silverstone_2001_International
- [11] Trento-Bondone Hill Climb (17.3 km, 40 hairpins, 90 turns):
  https://en.wikipedia.org/wiki/Trento-Bondone_Hill_Climb
- [12] AC v1.5 dev diary, Black Cat County layout intent:
  https://www.bsimracing.com/assetto-corsa-v1-5-dev-diary-part-13/
- [13] Highlands layouts v1.12 (four layouts, shared start/pits):
  https://www.teamvvv.com/news/assetto-corsa-highlands-track-quattro-s1-e2-released-for-pc/
- [14] Nürburgring GP vs GP (GT) chicane difference:
  https://steamcommunity.com/app/244210/discussions/0/224446432327178782/
- [15] Silverstone Historic 4,710 m / 8 corners:
  https://gonkyracing.com/en/tracks/Silverstone_1975_No_Chicane

## Replicate in WEB-AC:

Clone the **structure**, not the licensed geometry: 15-venue/35-layout base
roster compresses to 5 original venues / ~11 layouts — (1) fictional desert
road, anti-CW, 15 m, 3 routes from one network (tight 6.5 km hairpin loop /
varied 6.5 km / 11.2 km long, name ≠ length order, Black Cat pattern);
(2) fictional highland road, CW, 10 m, 4 routes sharing start/pits/first+last
corners (1.7 town / 5.2 drift / 8.2 flowing / 12.2 long with 3 km straight,
Highlands pattern — narrow fictional road is the perf-cheap flagship);
(3) GP venue, CW, 14 m, 24 pits, 4 layouts by link-road + one-chicane GT
variant (5.15 / 5.14 GT / 3.63 Sprint / 3.62 Sprint-GT, Nürburgring pattern —
11 m chicane variant is the cheapest content in the game);
(4) nested Italian venue 1.75/6t Club → 3.22/13t Classic → 4.09/15t Extended
(Vallelunga growth rings) plus a 2.5 km/11t/18-pit learning loop (Magione);
(5) historic-spec variants as separate menu entries (banked-oval combined
10.0 km, airfield 4.71 km/8t, pre-2010 International) — era change beats
geometry change. Keep the base ratios: 24 pit boxes default (18 club, 2 drag,
4 hillclimb), widths 10–15 m by character, anti-CW reserved for ~1 in 7
layouts, fictional venues carrying 13/35 layouts with zero licence cost, and
cheap mode venues (0.4 km drag ×5 distances, 0.9 km drift loop) reusing
road-venue assets. Data model per layout: `{venue, layout, fictional, dir,
length_m, turns|null, width_m, pit_boxes, provenance}` exactly as the table
above — turns nullable for fictional, direction enum incl. straight/uphill.
