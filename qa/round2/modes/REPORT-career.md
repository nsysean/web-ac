# WEB-AC round2 T7-A2 — Career data report

Created ONLY:
- `src/data/career.js` — pure data + pure helpers, no imports (does not import
  `cars.js`/`tracks.js`/`three`; callers pass id lists to `validateCareerData()`).
- `qa/round2/modes/REPORT-career.md` — this report.

No git used. No other files touched.

## Inputs read

- `recon/modes/career-enumerated-deep.md` — 27 series / 175 events, quotas,
  points goals, full event tables, verified unlock fragments.
- `recon/modes/career-mode.md` — P1/P2/P3 race medals, Time Attack
  score-target medals, Pro Driver = 57 golds.
- `recon/modes/gap-career-events.md` — 10-pt scale P2 = 8 (derived, T1
  2G+2S = 36); ranked gaps C1–C7.
- `src/data/cars.js` ids (12): `abarth-500-assetto-corse`, `bmw-m3-e92`,
  `ferrari-458-italia`, `nissan-gt-r-nismo`, `bmw-z4-gt3`,
  `mclaren-mp4-12c-gt3`, `mercedes-benz-sls-amg-gt3`, `ferrari-sf15-t`,
  `ferrari-312t`, `bmw-m3-e30-drift`, `lotus-elise-sc`, `ktm-x-bow-r`.
- `src/data/tracks.js` ids (9, incl. new): `monza`, `spa-francorchamps`,
  `brands-hatch-indy`, `silverstone-gp`, `imola`, `zandvoort`,
  `red-bull-ring`, `nurburgring-gp`, `laguna-seca`.
  (Vallelunga / Magione / Mugello are NOT in the roster.)

## What was built

- **27 series / 175 events skeleton** in recon list order with real
  names/codes/tiers/kinds: N1–N4, I1–I3, T1–T4, AT1–AT3, H1, GT1,
  GT2/GT2X … GT6/GT6X, F1. Event counts per series exactly as recon
  (57 single events + 118 championship rounds).
- **Medal quotas** (single-event series) and **points goals**
  (championships) verbatim from recon §4, e.g. N1 0G/0S/3B, F1 1G/2S/3B
  (medal in every event), T1 15 pts … GT/GT-X 60 pts.
- **Championship points table** (`POINTS_TABLES`): only verified values —
  10-pt scale `{1: 10, 2: 8}`, 25-pt scale `{1: 25}`. Every other position
  is unknown: `pointsForPosition()` returns `null`, display `--`.
  No descending tail was invented (gap C4).
- **No invented medal targets**: race medals are P1/P2/P3
  (`RACE_MEDAL_POSITIONS`); every Time Attack (and unknown-type) event has
  `medalTargets: {gold: null, silver: null, bronze: null, display: '--'}`.
  `medalForTimeAttackScore()` returns `null` (unknown ≠ no medal) until
  real targets land. `formatTarget(null) === '--'`.
- **Every event references an existing car/track id**, with honesty flags:
  `reconCarLabel`/`reconTrackLabel` (null = recon Unknown),
  `carSource`/`trackSource` ∈ `exact` | `fallback` (recon known, content
  missing from roster) | `unknown-fallback` (recon cell itself unknown),
  plus boolean `carFallback`/`trackFallback`. Fallback choices: same-model/
  variant first (458 Stage 3/GT2 → `ferrari-458-italia`, MP4-12C road →
  GT3, SLS road → SLS GT3, M3 E30 S1 → E30 Drift, 500 EsseEsse → 500
  Assetto Corse), then same marque/class (Lotus Exige/Evora/2-11 →
  Elise SC, Tatuus FA01/F1-unknown → SF15-T, 599XX/F40/Pagani/LaFerrari →
  458 Italia, M3 GT2 → Z4 GT3, P4/5 → MP4-12C GT3). Tracks: same-venue GP
  layout for Nürburgring Sprint/short and Silverstone National/
  International/unspecified; Vallelunga/Magione → `brands-hatch-indy`
  (short club circuit); Mugello → `imola`. Recon-Unknown championship
  rounds cycle the 9 existing tracks with a per-series offset — playable
  variety only, explicitly NOT a claimed calendar and deliberately not a
  shared GT calendar (unverified hypothesis, gap F3).
- **Unknown types stay unknown**: N4-2 (recon conflict), all H1 (1 TA + 6
  races, which is TA unknown) and all F1 (2 TA + 2 QR + 2 RW, order
  unknown) have `type: null` + `typeFallback: 'quick-race'` and a
  `compositionNote`. Championship `format` is null where recon-unverified
  (AT3, GT/GT-X) with `formatFallback`; AT2 is race-weekend with
  `sessions {practiceMin: null, qualifyingMin: null, skippable: true}`.
- `laps`/`opponents`/`aiLevel` are `null` everywhere (gap C5); the two
  recon approximations are notes only (N4-6 "one source says 6 laps",
  GT2X "approx. 30 laps reported"), never values.
- **Unlock progression**: verified fragments encoded as fact — N1 open at
  start, N1→N2→N3→N4, I3 = I1∧I2, T1 = I1∨I2, H1 = T1∧T3
  (`requires`/`requiresAny`). The other 20 series have `requires: null`
  (GT1 `unlockSource: 'reported'`, H1→GT1 unisolated) plus a labelled
  `fallbackRequires` chain (previous series in list order) so the
  skeleton is playable; that chain is a skeleton assumption, not recon.
- **Pure helpers**: `seriesByCode`, `eventById`, `medalForRacePosition`,
  `medalForTimeAttackScore`, `medalCounts`, `quotaProgress`
  (cumulative-or-better default, `{strict:true}` available — recon C7
  unresolved, labelled in `CAREER_META`), `isSeriesComplete`,
  `completedSeriesCodes`, `isSeriesUnlocked` (array or progress object;
  `{useFallbackUnlocks:false}` keeps unknown-gate series locked),
  `unlockedSeriesCodes`, `nextSeries` (CONTINUE target),
  `pointsForPosition`, `awardChampionshipPoints` (unknown positions add
  nothing and are reported, never invented), `championshipStandings`,
  `totalMedals`, `isProDriver`, `careerCompletion` (percent =
  completed/27, labelled skeleton formula; recon formula unknown),
  `careerDataSummary`, `validateCareerData(carIds, trackIds)`.
  Progress shape: `{medals: {eventId: medal}, championshipPoints:
  {code: n}, completedSeries: [code]}`.
- Championship completion = points ≥ goal, remaining rounds skippable
  (early-exit skeleton decision, recon conflict C6, labelled).

## Node import probe (counts)

`node --input-type=module` importing only `./src/data/career.js`:

```
{"series":27,"events":175,"singleEvents":57,"championshipRounds":118,
 "exactCar":59,"fallbackCar":107,"unknownCar":9,
 "exactTrack":23,"fallbackTrack":32,"unknownTrack":120,
 "exactCarAndTrack":7,"unknownType":14,"timeAttackNullTargets":24,
 "verifiedUnlockSeries":7,"fallbackUnlockSeries":20}
validateCareerData() -> {"ok":true,"errors":[]}
codes N1:5 N2:6 N3:5 N4:7 I1:5 I2:5 I3:4 T1:4 T2:6 T3:8 T4:8 AT1:6
      AT2:8 AT3:8 H1:7 GT1:7 GT2:7 GT2X:7 GT3:7 GT3X:7 GT4:7 GT4X:7
      GT5:7 GT5X:7 GT6:7 GT6X:7 F1:6
unlocked@start N1        next@start N1
points 10-scale P1/P2/P3 10/8/--    points 25-scale P1/P2 25/--
TA target display -- , medalForTimeAttackScore(N1-1, 99999) = null
N1 quota (1G+1S+1B, cumulative have 1/2/3 vs 0/0/3) met, next = N2
T1 complete at 15 pts = true
awardChampionshipPoints: P3 on 10-scale reported in unknownPositions, +0
careerCompletion({}) = 0/27, 0%, proDriver false
```

## Coverage vs recon

| Recon item | Coverage |
|---|---|
| 27 series, names/order/tiers/kinds | 27/27 exact |
| 175 event slots (57 single + 118 champ) | 175/175 slots, per-series counts exact |
| Medal quotas + points goals (§4) | 27/27 exact |
| Event type/car/track cells, N1–I3 + T1 + opening T2/T3/T4/AT1 rounds | Encoded verbatim in `recon*Label`; playable id exact where roster allows |
| Exact car id | 59/175 (GT/GT-X Z4/MP4/SLS championships dominate); 107 fallback (known car, not in 12-car roster), 9 unknown-fallback (H1×2, GT1×1, F1×6 — matches recon Unknown cells) |
| Exact track id | 23/175; 32 fallback (known venue/layout, not in 9-track roster: Vallelunga/Magione/Mugello, Sprint/National/International layouts); 120 unknown-fallback — exactly recon's unknown track cells (100 championship C1 + H1 7 + GT1 7 + F1 6) |
| Exact car AND track | 7/175 (N2-6, N3-1/2/5, I3-1/2/3) — content roster, not data, is the bottleneck |
| Unknown event type | 14 (N4-2 conflict, H1×7, F1×6) — matches recon |
| TA medal targets | 0 invented; 24 events carry null targets (`--`): 10 known TA + 14 unknown-type |
| Points scales | Verified cells only: 10/8 and 25; tails null (gap C4 open) |
| Unlock graph | 7 series verified (N1–N4, I3, T1, H1), 1 reported (GT1), 19 unknown → labelled fallback chain (gap C3 open) |
| Laps/opponents/AI/sessions | All null + 2 recon notes (gap C5 open) |

## Remaining gaps / next steps (not done here, by design)

1. UI wiring (career home/series detail/standings) — data only in this task;
   UI must render `--` for null targets/points and must not present
   fallback car/track ids as the recon content (use `recon*Label` +
   fallback flags, e.g. locked/"coming soon" for unknown-fallback rows).
2. Fill recon Unknowns from game data/capture: 120 track cells, 9 car
   cells, 14 type cells, points tails, TA targets, unlock prerequisites —
   then flip `*Source` flags to `exact` (structure already supports it).
3. Roster growth (Vallelunga/Magione/Mugello; ~23 missing career cars)
   converts most `fallback` rows to `exact` without schema change.
4. Product decisions still open and labelled in `CAREER_META`: quota
   cumulative-vs-strict, championship early-exit, % completed formula,
   difficulty gating medals (currently recon-faithful: no gate).
