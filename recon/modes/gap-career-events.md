# Career + Special Events — Gap Fill / Ranked Gaps (WAVE3 R6, WEB-AC)

> Reference only, `recon/` only. Inputs: `career-enumerated-deep.md` (27 series / 175 events),
> `special-events-medals-deep.md` (82 achievement events + DLC supplement).
> Light web re-check this pass (4 searches + 1 page open); **no git/headless/npm, no build edits.**
> Unknown = unverified. Estimates below are labelled and must never ship as exact AC data.

## 1. Build presence (inspected `src/`, 2026-12-30)

| Feature | In build? | Evidence |
|---|---|---|
| Career mode | **Stub only** | `src/ui/menu.js:57` `{id:'career', mode:'quali', label:'Career', sub:'A series of race weekends'}` — aliases straight to Race Weekend select. No series/event data, quotas, medals, unlocks, save. `src/ui/results.js:98,143` only colour/label for `career`. |
| Special Events | **Absent** | No menu entry, no `special` mode in `src/ui/select.js` MODE_ALIASES (practice/timetrial/race/quali only), no event table/targets anywhere in `src/`. |
| Medal / championship / points / unlock logic | **Absent** | Grep `medal\|championship\|series\|unlock` (progression sense): 0 hits. Only storage-quota / audio-unlock / car-description uses. |
| Engine modes reusable | Yes | `src/race/director.js` modes `race\|practice\|timetrial\|quali` cover Quick Race, Hotlap (=timetrial), Race Weekend. **Missing engines:** Time Attack (checkpoint scoring), Drift (points). |
| Content coverage vs recon | Very partial | Cars: 12 named + 5 class placeholders (`src/data/cars.js`) vs ~35 career cars + ~60 special-event cars. Tracks: 3 ids (Monza, Spa, Brands Hatch Indy) vs ~15 career venues/layouts + Nordschleife/Zandvoort/Barcelona/Laguna etc. Most recon events are unbuildable until car/track roster grows — data file can still be seeded with `carId/trackId` TODOs. |

**Conclusion: both modes are greenfield.** Recon completeness, not engine, is the smaller blocker;
content roster is the larger one.

## 2. Cells filled this pass

| # | Cell | Fill | Basis / confidence |
|---|---|---|---|
| F1 | Championship **silver (P2) points, 10-pt scale** | **8 pts** | Derived exactly: T1 playthrough 2 golds + 2 silvers = 36 pts, win = 10 → 2·10+2·S=36 → S=8 (`career-enumerated-deep.md` §5 T1, corroborated by video description in search). High confidence for T1; assume same 10-scale elsewhere until contradicted. P3+ still unknown (plausible 6/5/4/3/2/1 — **do not hard-code as exact**). |
| F2 | H1/GT1/F1 composition re-verified | H1 1 TA + 6 races; GT1 all Quick Race; F1 2 TA + 2 QR + 2 RW; gold totals 37→44→51→57 | TrueAchievements walkthrough/10 re-opened this pass. No car/track/order cells in it — confirms prior Unknowns are genuinely unpublished there. |
| F3 | GT calendar sharing | **Not filled — downgraded** | One low-authority page claims "GT1 through GT5X reuse the same circuits" (predygames, Dec 2026). Same class of claim prior recon already rejected as unreliable; recorded as a hypothesis to test against game data, not a fill. If true, one 7-round calendar fills 70 GT/GT-X track cells — highest-leverage single verification. |
| F4 | Drift B/S, TA targets, hotlap B/S, Rolling track | **Not filled** | Re-search found only achievement-name lists (GameFAQs/TA), no thresholds. Confirms `special-events-medals-deep.md` §9: unpublished in light sources. |

No other Unknown cell was fillable from light public sources this pass. Everything below stays Unknown.

## 3. Ranked gap list — Career (by build impact)

| Rank | Gap | Size | Blocks | Fill route |
|---|---|---|---|---|
| C1 | Championship calendars: AT2/AT3 (16), GT2–GT6X (70), T2/AT1 r4–6 (6), T3/T4 r5–8 (8) track cells | **100 track cells** | Any championship beyond T1; 118/175 events | Game career data files / in-game capture. Test F3 hypothesis first — may collapse 70→7. |
| C2 | H1 (7 tracks, 2 cars, which event is TA), GT1 (7 tracks, 1 car), F1 (6× type/car/track/order) | 20 events | Endgame single events; Pro Driver (57 golds) | Capture / data files. Light web exhausted (F2). |
| C3 | Unlock prerequisites (most of 27 series; only N-chain, I3=I1∧I2, T1=I1∨I2, H1=T1∧T3 verified) | ~20 edges | Progression graph; locked-tile UI | Data files (`REQUIRES`/`REQUIRESANY` documented) or locked-tile capture per series. |
| C4 | Points scales below P2 (10-scale P3+; 25-scale P2+) | 2 scales | Standings, early-exit maths | Capture one full standings screen per scale. P2=8 now known (F1). |
| C5 | Per-event params: laps, opponents, AI level, TA medal score targets | ~175 events | Exact difficulty/feel; TA medals entirely | Data files. Ship labelled defaults meanwhile (see §5). |
| C6 | Conflicts: championship early-exit rule; N4-2 type; layout ambiguities (N2-3, N2-5, N4-4/5, N3-3) | 6 items | Completion logic decision | Decide early-exit as product call (goal-met = complete, PSNProfiles behaviour) and record it; layouts via capture. |
| C7 | Higher-medal-fills-lower-quota? % COMPLETED formula; TOTAL MEDALS counting (championship medals?) | 3 rules | Save/derived stats | Capture or decide + label. |

Known-good career core (buildable today): all 27 series names/codes/tiers/kinds/counts, all medal
quotas + points goals, N1–I3 event tables (32 events, minor layout caveats), T1 calendar, T2/T3/T4/AT1
opening rounds, win points (10/25) + P2=8, UI layout §7 of deep file.

## 4. Ranked gap list — Special Events (by build impact)

| Rank | Gap | Size | Blocks | Fill route |
|---|---|---|---|---|
| S1 | Exact B/S/G targets: drift B/S (9×2), TA all (9×3), hotlap B/S (35×2) + 3 hotlaps with no achieved-gold lap (Fxx K ×2, P1 at Spa) | **~118 cells**; exact triples exist for only 2 DLC events | "Exact clone" claim only — **not** playability; derived targets in deep file §Replicate are shippable if labelled `derived` | Game data extraction from owned install; otherwise keep derived + labelled forever. |
| S2 | Race events: laps / AI count+difficulty / start position; P1/P2/P3 medal rule inferred, unverified for special events | 29 events | Exact feel | Decide defaults (3–5 laps, mid-pack); verify medal rule by capture. |
| S3 | Complete DLC roster (esp. drift/TA/race families); §7 supplement is guide-derived, ~85 named extras, many car/track cells blank | Unknown total | Menu completeness beyond 82 | Data files / capture. 82-event achievement set is complete and sufficient for v1. |
| S4 | Conflicts: Rolling track (Drift vs Mugello), Drift Legend PC vs console car/track, Look at me! gold spread, Entry Level name reuse, GRA vs Group A naming | 5 items | 5 events' data | Pick console table (82-set source), note PC variant; capture to resolve. |
| S5 | Card medal-state display (vanilla shot shows none) | UI detail | Fidelity nit | Deliberate improvement already specced; no recon needed. |

Known-good special-events core: full 82-event name/car/track/family table, drift gold = 25,000 exact,
32/35 hotlap achieved-gold bounds, 2 exact triples (God of Wind, Drying the Lake), meta-achievement
structure, 4×2 card-grid UI.

## 5. Shippable defaults (labelled estimates — from deep files, consolidated)

- Career TA medal targets, laps, opponents, AI: per-series defaults, `targetSource:'estimate'`.
- Points: 10-scale `[10,8,…]`, 25-scale `[25,…]` — fill tails with descending estimates, flag TODO.
- Drift silver/bronze 15,000/7,500; TA gold/silver/bronze 12,000/8,000/5,000 pts.
- Hotlap gold = achieved×1.01 rounded to whole second; silver +1.5%, bronze +3.5%; exact triples verbatim.
- Every seeded row carries `source: 'exact'|'derived'|'estimate'|'unknown'`; Unknown car/track rows
  render locked/"coming soon" rather than guessed content.

## 6. Sources (new this pass)

- TrueAchievements Hypercars/GT1/Formula (re-opened, F2): https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/10
- TrueAchievements Trofeo (T1 36-pt corroboration context): https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/9
- PredyGames AC overview (F3 hypothesis, low authority): https://www.predygames.com/en/media/games/assetto-corsa/
- GameFAQs PC achievements (names only, F4): https://gamefaqs.gamespot.com:443/pc/655568-assetto-corsa/achievements
- Machine-readable copy: `sources-gap-career-events.json` alongside this file.
- Prior sources remain in the two deep files; not duplicated here.

Fix order for build:
1. Seed data files from recon (27 series/175 events; 82 special events) with `source` flags + §5 estimates — no engine work, unblocks everything.
2. Career save + medal/quota/points logic (P2=8; early-exit = goal-met decision C6) and career home UI per deep-file §7; replace `menu.js:57` quali alias with real career screen.
3. Special Events card grid + family filter + medal award on existing race/timetrial engines (hotlap + race families = 64/82 events playable once cars/tracks exist).
4. Drift + Time Attack scoring engines (remaining 18/82 special events; also career TA events).
5. Car/track roster expansion toward recon lists (currently 12 cars / 3 tracks — the real content bottleneck for both modes).
6. Verification pass against game data/capture for C1–C4 + S1 (test GT-calendar-sharing F3 first); flip `source` flags to `exact` as cells land.
