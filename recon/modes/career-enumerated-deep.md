# Assetto Corsa Career — Enumerated Deep Recon (WEB-AC R6)

> **Reference only.** Everything in this file and the `career-deep-*` images is recon for the WEB-AC exact-clone project, kept **only under `recon/`**. Screenshots are copyright Kunos Simulazioni / 505 Games and their respective creators; do not ship them in the product. Car/track/series names are factual identifiers for replication planning.
>
> Prior recon read first: `recon/modes/career-mode.md`. This file supersedes its approximate GT/GT Extreme counts where they conflict (see Corrections).
>
> **Honesty note on "exhaustive":** all **27 series and all 175 event slots** are enumerated below with type/car/track/quota. Where a track, car, or exact type could not be verified from light public sources, the cell says **Unknown** rather than guessing. Unknown cells are recorded as failures/gaps in §2 and must be filled (in-game capture or career data files) before WEB-AC can claim an exact content clone.

## 1. Shape of the mode

- A named **series ladder**, not a story/money/garage economy: no currency, no car ownership, no tuning purchases. Every event fixes the player's car and track.
- **27 series, 175 events**: 57 single events + 118 championship rounds (Trofeo 26 + Trofeo Advanced 22 + GT/GT Extreme 70).
- Two completion mechanics:
  - **Single-event series** complete when a **medal quota** (minimum gold/silver/bronze counts) is met — the player need not run every event.
  - **Championships** complete when a **points goal** is reached — remaining rounds may then be ignored (with a reported quirk, §2 #4).
- Achievements mirror progression series-by-series; **Pro Driver** = gold in all 57 single events.
- Difficulty/AI level/assists reportedly do **not** block medals; guides recommend Very Easy for achievement completion. (Design flaw WEB-AC may fix — but an exact clone keeps quotas difficulty-independent unless deliberately changed.)

## 2. Corrections, conflicts and recorded failures (Fail = record)

| # | Item | Finding |
|---|---|---|
| 1 | Series count | **27 series, not 26.** An earlier pass miscounted; the code list N1–F1 enumerates to 27 and menu pagination (4 tiles × 6 pages + 3) corroborates it. Event total 175 was and remains correct. |
| 2 | Formula (F1) event count | **6, not 7.** Some guides say 7 while also giving the correct 57 single-event total; arithmetic proves 6 (Novice 23 + Intermediate 14 + Hypercars 7 + GT1 7 + Formula 6 = 57). Quota 1G/2S/3B therefore demands a medal in **every** F1 event. |
| 3 | GT Extreme series count | **Five** (GT2X–GT6X), not six. GT1 is the single-event "GT Advanced Series", not a championship; there is **no GT1X championship**. One TrophiesHunter guide lists six including GT1X; its own comments say five. Speedrun quota list + video titles support five. |
| 4 | Championship early-exit | **Conflict:** TrueAchievements reports delayed/unclear unlocking, sometimes needing ~half the rounds despite reaching the points goal; PSNProfiles says backing out after meeting/exceeding the goal works and saves large amounts of GT Extreme time. Recorded, not resolved. |
| 5 | N4 event 2 type | **Conflict:** Lotus Exige 240R S3 at Silverstone National is a *race* in one YouTube itinerary, a *Time Attack* in Jun Choi's title. Unresolved. |
| 6 | Career-tree image | **FAIL:** OverTake "Assetto Corsa Career Mode Tree" diagram downloaded at only **69×100 px** (thumbnail) — unreadable, deleted. No `career-deep-01-*` image exists; numbering starts at 02. Source page in §9. |
| 7 | H1 / GT1 / F1 detail | **Gap:** H1 cars for events 2 and 5, which H1 event is the Time Attack, and all H1/GT1/F1 tracks unverified. GT1 event 3 car unverified (a pattern guess was considered and **rejected** as unverified). F1 car/track/order per event unverified; only composition (2 Time Attack + 2 Quick Race + 2 Race Weekend) known. |
| 8 | Championship calendars | **Gap:** T2/AT1 rounds 4–6, T3/T4 rounds 5–8, and all AT2/AT3/GT/GT-Extreme round tracks unverified. A low-confidence claim that GT series share one calendar was **not** treated as reliable. |
| 9 | Points scales | **Gap:** only win values verified (10 or 25 pts). Full per-position scales unknown — do not invent. |
| 10 | Unlock prerequisites | **Gap:** only fragments verified (§6). Most per-series prerequisites unknown; a purely linear chain must not be drawn as fact. |
| 11 | Layout ambiguities | N2 event 3 layout disputed (Sprint vs Sprint GT); N2 event 5 exact Nürburgring layout unverified; N4 Exige S Silverstone layout "likely GP" only; N3 Vallelunga layout wording unverified. |
| 12 | Per-event parameters | **Gap:** laps (except scattered reports), opponent counts, AI levels and Time Attack medal score targets unverified for essentially all events. |

## 3. Scoring rules

- **Single-event races:** gold/silver/bronze = finish **P1 / P2 / P3**.
- **Time Attack:** medal from reaching a **score target**, not a finishing position. (Exact targets: unknown — §2 #12.)
- **Medal quotas** are *minimums* per series (§4). A series completes as soon as its quota is met; unrun events stay available for medal hunting (Pro Driver).
- **Championship points goals** per §4. Verified win values: T1/T2/T4/AT1/AT3/GT/GT-X = **10 pts**; T3/AT2 = **25 pts**. Hence GT goal 60 = six wins; AT2 goal 60 = three wins (75).
- Early exit after reaching the goal: see conflict §2 #4.
- Career home shows **TOTAL MEDALS** and a circular **% COMPLETED** (§7).

## 4. Master series table (27 series, 175 events)

Goal column: single-event series = minimum gold/silver/bronze; championships = points goal.

| # | Code | Series | Tier | Kind | Events | Goal | Player car(s) |
|---:|---|---|---|---|---:|---|---|---|

| 1 | N1 | Novice Series 1 | Novice | Single events | 5 | 0G / 0S / 3B | Abarth 500 EsseEsse; Alfa Romeo Giulietta QV; BMW M3 E30 S1 |
| 2 | N2 | Novice Series 2 | Novice | Single events | 6 | 0G / 1S / 2B | BMW Z4 E89; M3 E30 S1; M3 E92; 1M; Z4 GT3 |
| 3 | N3 | Novice Series 3 | Novice | Single events | 5 | 0G / 1S / 2B | KTM X-Bow R (all events) |
| 4 | N4 | Novice Series 4 | Novice | Single events | 7 | 0G / 1S / 3B | Lotus Elise SC; Exige 240R S3; Evora S S2; Exige S; 2-11; Evora GTC |
| 5 | I1 | Intermediate Series 1 | Intermediate | Single events | 5 | 0G / 1S / 2B | McLaren MP4-12C (all events) |
| 6 | I2 | Intermediate Series 2 | Intermediate | Single events | 5 | 0G / 1S / 2B | Mercedes-Benz SLS AMG (all events) |
| 7 | I3 | Intermediate Series 3 | Intermediate | Single events | 4 | 0G / 2S / 2B | Ferrari 458 Italia (all events) |
| 8 | T1 | Lotus Lightweight Trofeo | Trofeo | Championship | 4 | 15 pts | Lotus 2-11 |
| 9 | T2 | Ferrari 458 Trofeo | Trofeo | Championship | 6 | 15 pts | Ferrari 458 Italia Stage 3 |
| 10 | T3 | Formula Abarth Trofeo | Trofeo | Championship | 8 | 40 pts | Tatuus FA01 / Formula Abarth |
| 11 | T4 | Ferrari 599XX Evo Trofeo | Trofeo | Championship | 8 | 36 pts | Ferrari 599XX Evo |
| 12 | AT1 | Ferrari 458 Trofeo Advanced | Trofeo Advanced | Championship | 6 | 30 pts | Ferrari 458 Italia Stage 3 (inferred from T2 naming) |
| 13 | AT2 | Formula Abarth Trofeo Advanced | Trofeo Advanced | Championship | 8 | 60 pts | Tatuus FA01 / Formula Abarth |
| 14 | AT3 | Ferrari 599XX Evo Advanced Trofeo | Trofeo Advanced | Championship | 8 | 45 pts | Ferrari 599XX Evo |
| 15 | H1 | Hypercars | Hypercars | Single events | 7 | 0G / 2S / 3B | Ferrari F40 S3; 599XX Evo; Pagani Zonda R; Huayra; LaFerrari; 2 unknown |
| 16 | GT1 | GT Advanced Series | GT | Single events | 7 | 0G / 2S / 3B | BMW Z4 GT3; McLaren MP4-12C GT3; Mercedes SLS GT3; P4/5 Competizione; 1 unknown |
| 17 | GT2 | GT Series - BMW Z4 GT3 | GT | Championship | 7 | 60 pts | BMW Z4 GT3 |
| 18 | GT2X | GT Extreme - BMW Z4 GT3 | GT Extreme | Championship | 7 | 60 pts | BMW Z4 GT3 |
| 19 | GT3 | GT Series - McLaren MP4-12C GT3 | GT | Championship | 7 | 60 pts | McLaren MP4-12C GT3 |
| 20 | GT3X | GT Extreme - McLaren MP4-12C GT3 | GT Extreme | Championship | 7 | 60 pts | McLaren MP4-12C GT3 |
| 21 | GT4 | GT Series - Mercedes SLS AMG GT3 | GT | Championship | 7 | 60 pts | Mercedes-Benz SLS AMG GT3 |
| 22 | GT4X | GT Extreme - Mercedes SLS AMG GT3 | GT Extreme | Championship | 7 | 60 pts | Mercedes-Benz SLS AMG GT3 |
| 23 | GT5 | GT Series - BMW M3 GT2 | GT | Championship | 7 | 60 pts | BMW M3 GT2 |
| 24 | GT5X | GT Extreme - BMW M3 GT2 | GT Extreme | Championship | 7 | 60 pts | BMW M3 GT2 |
| 25 | GT6 | GT Series - Ferrari 458 GT2 | GT | Championship | 7 | 60 pts | Ferrari 458 GT2 |
| 26 | GT6X | GT Extreme - Ferrari 458 GT2 | GT Extreme | Championship | 7 | 60 pts | Ferrari 458 GT2 |
| 27 | F1 | Formula | Formula | Single events | 6 | 1G / 2S / 3B | Formula car(s) - exact car per event unverified |

Totals check: single events 5+6+5+7+5+5+4+7+7+6 = **57**; championship rounds 4+6+8+8+6+8+8 + 10x7 = **118**; grand total **175** across **27 series**.

## 5. Event-by-event enumeration (all 175 slots)

Order = in-game/numbered order where verified; video-episode order can differ because events may be played out of order (noted for N2). "Unknown" = unverified, see §2.

### N1 — Novice Series 1 (single events, 5 events, goal 0G / 0S / 3B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Time Attack | Abarth 500 EsseEsse | Vallelunga Club |  |
| 2 | Race | Abarth 500 EsseEsse | Vallelunga Club |  |
| 3 | Time Attack | Alfa Romeo Giulietta QV | Magione |  |
| 4 | Race | Alfa Romeo Giulietta QV | Magione |  |
| 5 | Time Attack | BMW M3 E30 Step 1 / S1 | Magione |  |

### N2 — Novice Series 2 (single events, 6 events, goal 0G / 1S / 2B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Time Attack | BMW Z4 E89 | Nürburgring Sprint |  |
| 2 | Race | BMW Z4 E89 | Nürburgring Sprint |  |
| 3 | Race | BMW M3 E30 Step 1 / S1 | Nürburgring Sprint | One source says Sprint GT layout |
| 4 | Race | BMW M3 E92 | Nürburgring Sprint |  |
| 5 | Race | BMW 1M (BMW Challenge 1M) | Nürburgring - exact layout unverified |  |
| 6 | Time Attack | BMW Z4 GT3 | Nürburgring GP |  |

### N3 — Novice Series 3 (single events, 5 events, goal 0G / 1S / 2B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Time Attack | KTM X-Bow R | Imola |  |
| 2 | Race | KTM X-Bow R | Imola |  |
| 3 | Race | KTM X-Bow R | Vallelunga | Layout wording unverified |
| 4 | Race | KTM X-Bow R | Nürburgring Sprint / Short |  |
| 5 | Race | KTM X-Bow R | Imola | Ultra-light Race |

### N4 — Novice Series 4 (single events, 7 events, goal 0G / 1S / 3B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Time Attack | Lotus Elise SC | Silverstone National |  |
| 2 | Race or Time Attack - CONFLICT | Lotus Exige 240R S3 | Silverstone National | YouTube itinerary says race; Jun Choi title says Time Attack |
| 3 | Race | Lotus Evora S S2 | Silverstone International |  |
| 4 | Time Attack | Lotus Exige S | Silverstone - likely GP, exact layout unverified |  |
| 5 | Race | Lotus Exige S | Silverstone - likely GP, exact layout unverified |  |
| 6 | Race | Lotus 2-11 | Magione | One source says 6 laps |
| 7 | Time Attack | Lotus Evora GTC | Imola |  |

### I1 — Intermediate Series 1 (single events, 5 events, goal 0G / 1S / 2B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Race | McLaren MP4-12C | Vallelunga |  |
| 2 | Race | McLaren MP4-12C | Mugello |  |
| 3 | Race | McLaren MP4-12C | Nürburgring GP (GT) |  |
| 4 | Race | McLaren MP4-12C | Silverstone GP |  |
| 5 | Race | McLaren MP4-12C | Monza |  |

### I2 — Intermediate Series 2 (single events, 5 events, goal 0G / 1S / 2B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Race | Mercedes-Benz SLS AMG | Nürburgring GP |  |
| 2 | Race | Mercedes-Benz SLS AMG | Imola |  |
| 3 | Race | Mercedes-Benz SLS AMG | Silverstone GP |  |
| 4 | Race | Mercedes-Benz SLS AMG | Spa-Francorchamps |  |
| 5 | Race | Mercedes-Benz SLS AMG | Monza |  |

### I3 — Intermediate Series 3 (single events, 4 events, goal 0G / 2S / 2B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Time Attack | Ferrari 458 Italia | Imola |  |
| 2 | Race | Ferrari 458 Italia | Monza |  |
| 3 | Race | Ferrari 458 Italia | Spa-Francorchamps |  |
| 4 | Race | Ferrari 458 Italia | Mugello |  |

### T1 — Lotus Lightweight Trofeo (championship, 4 events, goal 15 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Quick Race format) | Lotus 2-11 | Magione | Win = 10 pts; one playthrough: 2 golds + 2 silvers = 36 pts |
| 2 | Championship round (Quick Race format) | Lotus 2-11 | Monza |  |
| 3 | Championship round (Quick Race format) | Lotus 2-11 | Imola |  |
| 4 | Championship round (Quick Race format) | Lotus 2-11 | Mugello |  |

### T2 — Ferrari 458 Trofeo (championship, 6 events, goal 15 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 | Monza | Win = 10 pts; rounds 4-6 tracks unverified |
| 2 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 | Mugello |  |
| 3 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 | Silverstone |  |
| 4 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 | Unknown |  |
| 5 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 | Unknown |  |
| 6 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 | Unknown |  |

### T3 — Formula Abarth Trofeo (championship, 8 events, goal 40 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Quick Race format) | Tatuus FA01 / Formula Abarth | Magione | Win = 25 pts; rounds 5-8 tracks unverified |
| 2 | Championship round (Quick Race format) | Tatuus FA01 / Formula Abarth | Vallelunga |  |
| 3 | Championship round (Quick Race format) | Tatuus FA01 / Formula Abarth | Mugello |  |
| 4 | Championship round (Quick Race format) | Tatuus FA01 / Formula Abarth | Nürburgring GP |  |
| 5 | Championship round (Quick Race format) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 6 | Championship round (Quick Race format) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 7 | Championship round (Quick Race format) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 8 | Championship round (Quick Race format) | Tatuus FA01 / Formula Abarth | Unknown |  |

### T4 — Ferrari 599XX Evo Trofeo (championship, 8 events, goal 36 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Quick Race format) | Ferrari 599XX Evo | Magione | Win = 10 pts; rounds 5-8 tracks unverified |
| 2 | Championship round (Quick Race format) | Ferrari 599XX Evo | Vallelunga |  |
| 3 | Championship round (Quick Race format) | Ferrari 599XX Evo | Mugello |  |
| 4 | Championship round (Quick Race format) | Ferrari 599XX Evo | Nürburgring GP |  |
| 5 | Championship round (Quick Race format) | Ferrari 599XX Evo | Unknown |  |
| 6 | Championship round (Quick Race format) | Ferrari 599XX Evo | Unknown |  |
| 7 | Championship round (Quick Race format) | Ferrari 599XX Evo | Unknown |  |
| 8 | Championship round (Quick Race format) | Ferrari 599XX Evo | Unknown |  |

### AT1 — Ferrari 458 Trofeo Advanced (championship, 6 events, goal 30 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 (inferred) | Monza | Win = 10 pts; rounds 4-6 tracks unverified |
| 2 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 (inferred) | Mugello |  |
| 3 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 (inferred) | Silverstone GP |  |
| 4 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 (inferred) | Unknown |  |
| 5 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 (inferred) | Unknown |  |
| 6 | Championship round (Quick Race format) | Ferrari 458 Italia Stage 3 (inferred) | Unknown |  |

### AT2 — Formula Abarth Trofeo Advanced (championship, 8 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Race Weekend: practice + qualifying + race) | Tatuus FA01 / Formula Abarth | Unknown | Win = 25 pts; first Race Weekend series; sessions skippable (start at back); calendar unverified; video rounds approx. 57-65 min |
| 2 | Championship round (Race Weekend: practice + qualifying + race) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 3 | Championship round (Race Weekend: practice + qualifying + race) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 4 | Championship round (Race Weekend: practice + qualifying + race) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 5 | Championship round (Race Weekend: practice + qualifying + race) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 6 | Championship round (Race Weekend: practice + qualifying + race) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 7 | Championship round (Race Weekend: practice + qualifying + race) | Tatuus FA01 / Formula Abarth | Unknown |  |
| 8 | Championship round (Race Weekend: practice + qualifying + race) | Tatuus FA01 / Formula Abarth | Unknown |  |

### AT3 — Ferrari 599XX Evo Advanced Trofeo (championship, 8 events, goal 45 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (format unverified) | Ferrari 599XX Evo | Unknown | Win = 10 pts; calendar unverified |
| 2 | Championship round (format unverified) | Ferrari 599XX Evo | Unknown |  |
| 3 | Championship round (format unverified) | Ferrari 599XX Evo | Unknown |  |
| 4 | Championship round (format unverified) | Ferrari 599XX Evo | Unknown |  |
| 5 | Championship round (format unverified) | Ferrari 599XX Evo | Unknown |  |
| 6 | Championship round (format unverified) | Ferrari 599XX Evo | Unknown |  |
| 7 | Championship round (format unverified) | Ferrari 599XX Evo | Unknown |  |
| 8 | Championship round (format unverified) | Ferrari 599XX Evo | Unknown |  |

### H1 — Hypercars (single events, 7 events, goal 0G / 2S / 3B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Unknown (series = 1 Time Attack + 6 races) | Ferrari F40 S3 | Unknown |  |
| 2 | Unknown (series = 1 Time Attack + 6 races) | Unknown | Unknown |  |
| 3 | Unknown (series = 1 Time Attack + 6 races) | Ferrari 599XX Evo | Unknown |  |
| 4 | Unknown (series = 1 Time Attack + 6 races) | Pagani Zonda R | Unknown |  |
| 5 | Unknown (series = 1 Time Attack + 6 races) | Unknown | Unknown |  |
| 6 | Unknown (series = 1 Time Attack + 6 races) | Pagani Huayra | Unknown |  |
| 7 | Unknown (series = 1 Time Attack + 6 races) | Ferrari LaFerrari | Unknown |  |

### GT1 — GT Advanced Series (single events, 7 events, goal 0G / 2S / 3B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Quick Race | BMW Z4 GT3 | Unknown |  |
| 2 | Quick Race | BMW Z4 GT3 | Unknown |  |
| 3 | Quick Race | Unknown | Unknown |  |
| 4 | Quick Race | McLaren MP4-12C GT3 | Unknown |  |
| 5 | Quick Race | Mercedes-Benz SLS GT3 | Unknown |  |
| 6 | Quick Race | Mercedes-Benz SLS GT3 | Unknown |  |
| 7 | Quick Race | Scuderia Glickenhaus P4/5 Competizione | Unknown |  |

### GT2 — GT Series - BMW Z4 GT3 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (format unverified) | BMW Z4 GT3 | Unknown | Win = 10 pts; 6 wins = 60-pt goal; calendar/order unverified; GT2 video rounds approx. 14-21 min |
| 2 | Championship round (format unverified) | BMW Z4 GT3 | Unknown |  |
| 3 | Championship round (format unverified) | BMW Z4 GT3 | Unknown |  |
| 4 | Championship round (format unverified) | BMW Z4 GT3 | Unknown |  |
| 5 | Championship round (format unverified) | BMW Z4 GT3 | Unknown |  |
| 6 | Championship round (format unverified) | BMW Z4 GT3 | Unknown |  |
| 7 | Championship round (format unverified) | BMW Z4 GT3 | Unknown |  |

### GT2X — GT Extreme - BMW Z4 GT3 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Extreme - long race) | BMW Z4 GT3 | Unknown | Win = 10 pts; approx. 30 laps reported for GT2X (rounds approx. 58-83 min); calendar/order unverified |
| 2 | Championship round (Extreme - long race) | BMW Z4 GT3 | Unknown |  |
| 3 | Championship round (Extreme - long race) | BMW Z4 GT3 | Unknown |  |
| 4 | Championship round (Extreme - long race) | BMW Z4 GT3 | Unknown |  |
| 5 | Championship round (Extreme - long race) | BMW Z4 GT3 | Unknown |  |
| 6 | Championship round (Extreme - long race) | BMW Z4 GT3 | Unknown |  |
| 7 | Championship round (Extreme - long race) | BMW Z4 GT3 | Unknown |  |

### GT3 — GT Series - McLaren MP4-12C GT3 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (format unverified) | McLaren MP4-12C GT3 | Unknown | Win = 10 pts; 6 wins = 60-pt goal; calendar/order unverified; GT2 video rounds approx. 14-21 min |
| 2 | Championship round (format unverified) | McLaren MP4-12C GT3 | Unknown |  |
| 3 | Championship round (format unverified) | McLaren MP4-12C GT3 | Unknown |  |
| 4 | Championship round (format unverified) | McLaren MP4-12C GT3 | Unknown |  |
| 5 | Championship round (format unverified) | McLaren MP4-12C GT3 | Unknown |  |
| 6 | Championship round (format unverified) | McLaren MP4-12C GT3 | Unknown |  |
| 7 | Championship round (format unverified) | McLaren MP4-12C GT3 | Unknown |  |

### GT3X — GT Extreme - McLaren MP4-12C GT3 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Extreme - long race) | McLaren MP4-12C GT3 | Unknown | Win = 10 pts; approx. 30 laps reported for GT2X (rounds approx. 58-83 min); calendar/order unverified |
| 2 | Championship round (Extreme - long race) | McLaren MP4-12C GT3 | Unknown |  |
| 3 | Championship round (Extreme - long race) | McLaren MP4-12C GT3 | Unknown |  |
| 4 | Championship round (Extreme - long race) | McLaren MP4-12C GT3 | Unknown |  |
| 5 | Championship round (Extreme - long race) | McLaren MP4-12C GT3 | Unknown |  |
| 6 | Championship round (Extreme - long race) | McLaren MP4-12C GT3 | Unknown |  |
| 7 | Championship round (Extreme - long race) | McLaren MP4-12C GT3 | Unknown |  |

### GT4 — GT Series - Mercedes SLS AMG GT3 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (format unverified) | Mercedes-Benz SLS AMG GT3 | Unknown | Win = 10 pts; 6 wins = 60-pt goal; calendar/order unverified; GT2 video rounds approx. 14-21 min |
| 2 | Championship round (format unverified) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 3 | Championship round (format unverified) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 4 | Championship round (format unverified) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 5 | Championship round (format unverified) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 6 | Championship round (format unverified) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 7 | Championship round (format unverified) | Mercedes-Benz SLS AMG GT3 | Unknown |  |

### GT4X — GT Extreme - Mercedes SLS AMG GT3 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Extreme - long race) | Mercedes-Benz SLS AMG GT3 | Unknown | Win = 10 pts; approx. 30 laps reported for GT2X (rounds approx. 58-83 min); calendar/order unverified |
| 2 | Championship round (Extreme - long race) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 3 | Championship round (Extreme - long race) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 4 | Championship round (Extreme - long race) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 5 | Championship round (Extreme - long race) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 6 | Championship round (Extreme - long race) | Mercedes-Benz SLS AMG GT3 | Unknown |  |
| 7 | Championship round (Extreme - long race) | Mercedes-Benz SLS AMG GT3 | Unknown |  |

### GT5 — GT Series - BMW M3 GT2 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (format unverified) | BMW M3 GT2 | Unknown | Win = 10 pts; 6 wins = 60-pt goal; calendar/order unverified; GT2 video rounds approx. 14-21 min |
| 2 | Championship round (format unverified) | BMW M3 GT2 | Unknown |  |
| 3 | Championship round (format unverified) | BMW M3 GT2 | Unknown |  |
| 4 | Championship round (format unverified) | BMW M3 GT2 | Unknown |  |
| 5 | Championship round (format unverified) | BMW M3 GT2 | Unknown |  |
| 6 | Championship round (format unverified) | BMW M3 GT2 | Unknown |  |
| 7 | Championship round (format unverified) | BMW M3 GT2 | Unknown |  |

### GT5X — GT Extreme - BMW M3 GT2 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Extreme - long race) | BMW M3 GT2 | Unknown | Win = 10 pts; approx. 30 laps reported for GT2X (rounds approx. 58-83 min); described as slightly longer than other Extreme series; calendar/order unverified |
| 2 | Championship round (Extreme - long race) | BMW M3 GT2 | Unknown |  |
| 3 | Championship round (Extreme - long race) | BMW M3 GT2 | Unknown |  |
| 4 | Championship round (Extreme - long race) | BMW M3 GT2 | Unknown |  |
| 5 | Championship round (Extreme - long race) | BMW M3 GT2 | Unknown |  |
| 6 | Championship round (Extreme - long race) | BMW M3 GT2 | Unknown |  |
| 7 | Championship round (Extreme - long race) | BMW M3 GT2 | Unknown |  |

### GT6 — GT Series - Ferrari 458 GT2 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (format unverified) | Ferrari 458 GT2 | Unknown | Win = 10 pts; 6 wins = 60-pt goal; calendar/order unverified; GT2 video rounds approx. 14-21 min |
| 2 | Championship round (format unverified) | Ferrari 458 GT2 | Unknown |  |
| 3 | Championship round (format unverified) | Ferrari 458 GT2 | Unknown |  |
| 4 | Championship round (format unverified) | Ferrari 458 GT2 | Unknown |  |
| 5 | Championship round (format unverified) | Ferrari 458 GT2 | Unknown |  |
| 6 | Championship round (format unverified) | Ferrari 458 GT2 | Unknown |  |
| 7 | Championship round (format unverified) | Ferrari 458 GT2 | Unknown |  |

### GT6X — GT Extreme - Ferrari 458 GT2 (championship, 7 events, goal 60 pts)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Championship round (Extreme - long race) | Ferrari 458 GT2 | Unknown | Win = 10 pts; approx. 30 laps reported for GT2X (rounds approx. 58-83 min); described as slightly longer than other Extreme series; calendar/order unverified |
| 2 | Championship round (Extreme - long race) | Ferrari 458 GT2 | Unknown |  |
| 3 | Championship round (Extreme - long race) | Ferrari 458 GT2 | Unknown |  |
| 4 | Championship round (Extreme - long race) | Ferrari 458 GT2 | Unknown |  |
| 5 | Championship round (Extreme - long race) | Ferrari 458 GT2 | Unknown |  |
| 6 | Championship round (Extreme - long race) | Ferrari 458 GT2 | Unknown |  |
| 7 | Championship round (Extreme - long race) | Ferrari 458 GT2 | Unknown |  |

### F1 — Formula (single events, 6 events, goal 1G / 2S / 3B)

| # | Type | Car | Track | Notes |
|---:|---|---|---|---|
| 1 | Unknown (series = 2 Time Attack + 2 Quick Race + 2 Race Weekend) | Unknown | Unknown | Numbered order unverified |
| 2 | Unknown (series = 2 Time Attack + 2 Quick Race + 2 Race Weekend) | Unknown | Unknown | Numbered order unverified |
| 3 | Unknown (series = 2 Time Attack + 2 Quick Race + 2 Race Weekend) | Unknown | Unknown | Numbered order unverified |
| 4 | Unknown (series = 2 Time Attack + 2 Quick Race + 2 Race Weekend) | Unknown | Unknown | Numbered order unverified |
| 5 | Unknown (series = 2 Time Attack + 2 Quick Race + 2 Race Weekend) | Unknown | Unknown | Numbered order unverified |
| 6 | Unknown (series = 2 Time Attack + 2 Quick Race + 2 Race Weekend) | Unknown | Unknown | Numbered order unverified |

## 6. Unlock graph

Verified fragments only. The underlying career-file format supports `REQUIRES` (multiple series) with `REQUIRESANY=0` (AND) / `REQUIRESANY=1` (OR), which explains the branching below. Locked series tiles are greyed/desaturated with a padlock; selecting a locked series reveals its requirements.

```text
(start) --> N1 --> N2 --> N3 --> N4 --> ... Novice in sequence
                     |
        I1 --+-------+- -> I3        (I3 requires I1 AND I2)
        I2 --+
        I1 OR I2 --> T1             (T1 reachable before I3 is done)
        T1 AND T3 --> H1            (Hypercars)
        H1 --> (GT1 unlock requirements reached; exact formal set unisolated)
        F1: last in list order, but unlockable earlier once prerequisites are met
```

| Edge / rule | Status |
|---|---|
| Only N1 available at start; N2/N3/N4 locked (menu screenshot) | Verified |
| N1→N2→N3→N4 sequential Novice progression | Verified (guide) |
| I3 requires I1 **and** I2 | Verified |
| T1 requires I1 **or** I2 | Verified |
| H1 requires T1 **and** T3 | Verified |
| H1 completion reaches GT1 unlock requirements | Reported; exact prerequisite set unisolated |
| F1 unlockable before career end if prerequisites met | Reported; prerequisites unknown |
| Entry conditions for I1/I2; T2/T3/T4 branching; AT1/AT2/AT3 prerequisites; GT2–GT6 / GT2X–GT6X prerequisites; F1 prerequisites | **Unknown — gap (§2 #10)** |

Menu pagination (inference): console career home shows **4 tiles/page, 7 page dots**; 27 series at 4/page = 7 pages (3 on last). If list order = §4 order, pages are N1–N4 / I1–I3+T1 / T2–T4+AT1 / AT2+AT3+H1+GT1 / GT2+GT2X+GT3+GT3X / GT4+GT4X+GT5+GT5X / GT6+GT6X+F1. Pages 2–7 not directly observed.

## 7. UI layout and measurements

Reference frame: `career-deep-02-menu-novice-page.jpg`, 1280×720 console career home (Novice page). Measurements are approximate percentages of frame — do not treat as pixel-exact spec.

| Element | Position / size (approx.) | Content / style |
|---|---|---|
| Background | Full-bleed | Blurred red car photo, darkened |
| Header | Top-left, y ≈ 0–12% | Assetto Corsa logo + "Career" |
| TOTAL MEDALS panel | Top-left under header | Gold/silver/bronze icons + counts, charcoal translucent panel |
| % COMPLETED | Top-centre | Circular progress ring with percentage |
| Current-series banner | Top-right; header zone y ≈ 0–36% | Red banner: "Current", series name, "Events completed n/N", large white "CONTINUE" + double-chevron; hero car image beneath |
| SERIES MEDALS panel | Right side, mid-height | Gold/silver/bronze counts for selected series |
| Series tiles | Row y ≈ 41–74%, x ≈ 9–96%; 4 tiles, each ≈21% wide, narrow gutters | Large code badge (e.g. `N1`), series name, `SINGLE EVENTS` / championship label, progress fraction (`1/5`, `0/6`, …); locked = desaturated + large translucent padlock lower-right |
| Pagination | y ≈ 79%, centred | 7 dots + L1/R1 labels |
| Controller prompt bar | Bottom ≈10% | X Select · Circle Back · L1 Previous Page · R1 Next Page |
| Palette / type | — | AC red, black/charcoal translucent panels, white uppercase type, gold/silver/bronze medal icons |

Modern-UI comparisons (reference only, **not** Kunos career content): `career-deep-04-career-home-modern.jpg` (SimDeckOS licence-school: near-black cards, cyan CTA/progress, gold target numerals, hero exam card, tier cards, trophy shelf) and `career-deep-03-championship-standings.jpg` (Vita Corsa fan mod for AC EVO: standings-table presentation).

## 8. Images in this recon

| File | Size | Dimensions | What it shows | Provenance |
|---|---:|---|---|---|
| `recon/images/modes/career-deep-02-menu-novice-page.jpg` | 107,236 B | 1280×720 | Console career home, Novice page (N1 open, N2–N4 padlocked) | Derived from existing `events-career-menu.jpg`; original YouTube thumbnail (URL in sources JSON). © Kunos/505 + video creator — reference only |
| `recon/images/modes/career-deep-03-championship-standings.jpg` | 102,489 B | 1280×719 | Championship standings table (Vita Corsa fan mod, AC EVO) | vitacorsa.github.io — reference only |
| `recon/images/modes/career-deep-04-career-home-modern.jpg` | 127,417 B | 1280×800 | SimDeckOS licence-school career home (modern comparison) | simdeckos.com — reference only |
| `career-deep-01-unlock-tree.jpg` | — | 69×100 (rejected) | **FAIL:** OverTake career-tree diagram arrived as unreadable thumbnail; deleted | overtake.gg — see §2 #6 |

All kept images: ≤12 files (3 kept), ≤1280 px wide, JPEG quality 80, <300 KB each.

## 9. Sources

- Speedrun.com quotas (medal minimums + points goals, series order): https://www.speedrun.com/assetto_corsa/guides/2b925
- TrueAchievements walkthrough — Novice/Intermediate: https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/8
- TrueAchievements walkthrough — Trofeo/Trofeo Advanced: https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/9
- TrueAchievements walkthrough — Hypercars/GT1/Formula: https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/10
- TrueAchievements walkthrough index: https://www.trueachievements.com/game/Assetto-Corsa/walkthrough
- Pro Driver achievement: https://www.trueachievements.com/a220258/pro-driver-achievement · https://trophieshunter.com/games/assetto-corsa-xbox/achievements/pro-driver
- Novice quotas: https://trophieshunter.com/games/assetto-corsa-kp-ps4/achievements/novice-driver
- GT Extreme: https://www.trueachievements.com/a220257/gt-extreme-achievement · https://trophieshunter.com/games/assetto-corsa-kp-ps4/achievements/gt-extreme
- Formula quota/type: https://trophieshunter.com/games/assetto-corsa-ps4-25479/achievements/formula
- PSNProfiles career structure / early-exit claim: https://psnprofiles.com/guide/21698-assetto-corsa-ultimate-edition-trophy-guide
- Career unlock tree (image FAIL, §2 #6): https://www.overtake.gg/downloads/assetto-corsa-career-mode-tree.33021/
- Career file format (`REQUIRES` / `REQUIRESANY`): https://github-wiki-see.page/m/ZArk749/Carriera-Plus/wiki/2-%E2%80%90-Career-Files-Documentation · https://github-wiki-see.page/m/ZArk749/Carriera-Plus/wiki/1-%E2%80%90-Career-Modding-Quick-Guide
- SimDeckOS AC Classic career description: https://simdeckos.com/docs/rc/career
- Jun Choi video-title index (numbered event car/track titles): https://www.letsplayindex.com/channels/102899-jun-choi/videos/assetto-corsa-2014 · https://www.letsplayindex.com/channels/102899-jun-choi/longest-videos/assetto-corsa-2014/top-200 · https://www.letsplayindex.com/channels/102899-jun-choi/most-controversial/assetto-corsa-2014/top-200 · https://www.letsplayindex.com/channels/102899-jun-choi/most-comments/assetto-corsa-2014/top-200 · https://www.letsplayindex.com/channels/102899-jun-choi/most-views/assetto-corsa-2014
- N4 itinerary: https://www.youtube.com/watch?v=_g8ElQpU8Qw · N3 itinerary: https://www.youtube.com/watch?v=RYnHu9vQbbo · T1 itinerary: https://www.youtube.com/watch?v=QwOcOlgJXQA
- Image provenance URLs: `sources-career-enumerated-deep.json` alongside this file.

## Replicate in WEB-AC:

### Data model

```ts
type Medal = 'gold' | 'silver' | 'bronze' | null;
type EventType = 'time-attack' | 'quick-race' | 'race-weekend';

interface CareerEvent {
  id: string;              // e.g. "N1-1", "GT2X-4"
  index: number;           // 1-based within series
  type: EventType;
  carId: string;           // fixed player car (Unknown cells in §5 = TODO, never ship guessed)
  trackId: string;         // venue + layout, e.g. "nurburgring-sprint"
  laps?: number;           // races; GT Extreme approx. 30 (verify per round)
  opponents?: number;      // grid size — unverified in recon
  aiLevel?: number;        // per-event AI strength — unverified
  medalTargets?: { gold: number; silver: number; bronze: number }; // Time Attack score targets — unverified
  sessions?: { practiceMin: number; qualifyingMin: number };       // race-weekend only, skippable
}

interface CareerSeries {
  code: string;            // N1..F1 (27 codes, §4)
  name: string;
  tier: 'Novice'|'Intermediate'|'Trofeo'|'Trofeo Advanced'|'Hypercars'|'GT'|'GT Extreme'|'Formula';
  kind: 'single' | 'championship';
  events: CareerEvent[];   // lengths per §4; total 175
  medalQuota?: { gold: number; silver: number; bronze: number }; // single series, §4
  pointsGoal?: number;     // championships, §4
  pointsScale?: number[];  // per-position; only win value verified (10 or 25) — TODO full scale
  requires: string[];      // series codes that must be complete
  requiresAny: boolean;    // false = AND (REQUIRESANY=0), true = OR (REQUIRESANY=1)
}

interface CareerSave {
  medals: Record<string, Medal>;                 // eventId -> best medal (single events)
  championships: Record<string, {                // seriesCode ->
    round: number;                               // next round to run
    points: number;                              // player points so far
    standings: { driver: string; points: number }[];
    complete: boolean;                           // points >= pointsGoal (early-exit rule: decide per §2 #4)
  }>;
  completedSeries: string[];
  // derived: totalMedals {gold,silver,bronze}, percentCompleted, unlockedSeries (from requires/requiresAny)
}
```

Completion logic: single series complete when medal counts meet `medalQuota` (verify in-game whether a higher medal also fills lower quota slots); championship complete when `points >= pointsGoal`, remaining rounds skippable. `Pro Driver` flag = gold on all 57 single events. Difficulty/assists do not gate medals (exact-clone behaviour; flag as deliberate-fix candidate).

### Content list to build

- **27 series / 175 events exactly as §4–§5** — no silent omission. If WEB-AC must scale down for web performance (e.g. shorten GT Extreme from approx. 30 laps), that is an explicit product decision to record, not a recon change; keep series/event counts and quotas intact.
- Cars (fixed per event): Abarth 500 EsseEsse, Alfa Romeo Giulietta QV, BMW M3 E30 S1 / M3 E92 / 1M / Z4 E89 / Z4 GT3 / M3 GT2, KTM X-Bow R, Lotus Elise SC / Exige 240R S3 / Evora S S2 / Exige S / 2-11 / Evora GTC, McLaren MP4-12C (+GT3), Mercedes-Benz SLS AMG (+GT3), Ferrari 458 Italia (+Stage 3, GT2) / F40 S3 / 599XX Evo / LaFerrari, Pagani Zonda R / Huayra, Tatuus FA01, P4/5 Competizione, + H1 events 2/5, GT1 event 3, F1 cars (TODO identify).
- Tracks/layouts: Vallelunga (Club + full), Magione, Nürburgring Sprint/GP, Imola, Silverstone National/International/GP, Monza, Mugello, Spa-Francorchamps, + all Unknown championship/H1/GT1/F1 venues (TODO).
- UI: career home per §7 (4 tiles/page, 7 pages, padlocked locked tiles, TOTAL MEDALS, % COMPLETED ring, current-series CONTINUE banner, SERIES MEDALS), series detail with per-event medal/points state, locked-series requirements view, championship standings table, results → medal/points award flow.
- **Blocking TODOs before an "exact clone" claim:** fill every Unknown cell in §5 (H1/GT1/F1 detail; T2/AT1 rounds 4–6; T3/T4 rounds 5–8; AT2/AT3/GT/GT-X calendars), full points scales, Time Attack medal targets, laps/opponents/AI per event, complete unlock prerequisites; resolve conflicts §2 #4 (early-exit) and #5 (N4-2 type). Source-of-truth options: in-game capture pass or the game's career data files (`REQUIRES`/`REQUIRESANY` format documented in §9).
