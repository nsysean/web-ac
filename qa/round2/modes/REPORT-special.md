# T7-A3 — Special Events data + UI hooks (report)

## Delivered (only these two files created; no menu/select edits, no git)

- `src/data/specialEvents.js` — pure data module, no imports/DOM, node-testable.
- `qa/round2/modes/REPORT-special.md` — this report.

## What the data is

Seeded from `recon/modes/special-events-medals-deep.md` §§2–4,6 (the
82-event console/Ultimate achievement set), cross-checked against
`special-events-scoring.md` and `gap-drift-ta-drag-hotlap.md`, and against
mode handling in `src/ui/menu.js` (`MENU_ITEMS`: race/timetrial/practice/
quali) and `src/ui/select.js` (`MODES` + `MODE_ALIASES`, hotlap→timetrial,
`SOLO_MODES` opponents 0 / laps 999).

| Type | Count | Engine mode today |
|---|---|---|
| hotlap | 35 | `timetrial` |
| race | 29 | `race` |
| drift | 9 | none (`engineMode: null`) |
| timeattack | 9 | none (`engineMode: null`) |
| drag | 0 | none — recognised type, zero events |
| **total** | **82** | |

Drag note: the recon 82 contain no drag events (drag is a standalone mode,
not a special-event family in the achievement set; DLC extras in recon §7
are non-exhaustive and were excluded). `drag` is in
`SPECIAL_EVENT_TYPES`/filters/progress so future drag events need no shape
change, but nothing was invented to fill it.

Event shape: `{id ('<type>-<slug>'), name, type, typeLabel, carLabel, carId,
carMissing, trackLabel, trackId, trackMissing, engineMode, playable,
blockedReasons[], medals{bronze,silver,gold,unit,source}, achievedGoldMs,
laps, opponents, note}` — array and events frozen.

## Car/track refs: exact ids only, missing-flagged otherwise

`carId`/`trackId` are set only on an exact match with `src/data/cars.js` /
`src/data/tracks.js` as read. Near misses are **not** substituted:
BMW M3 E92 Drift ≠ road `bmw-m3-e92`, Silverstone International ≠
`silverstone-gp`, Brands Hatch GP ≠ `brands-hatch-indy`, Nürburgring
GP (GT)/Sprint/Nordschleife ≠ `nurburgring-gp`, Monza 1966 Road ≠ `monza`.

- Used car ids (7): `bmw-m3-e30-drift`, `ktm-x-bow-r`,
  `ferrari-458-italia`, `ferrari-312t`, `bmw-z4-gt3`,
  `mclaren-mp4-12c-gt3`, `abarth-500-assetto-corse`.
- Used track ids (7): `silverstone-gp`, `imola`, `zandvoort`, `monza`,
  `nurburgring-gp`, `spa-francorchamps`, `brands-hatch-indy`.
- 64/82 events miss their car (41 distinct cars), 48/82 miss their track
  (13 distinct layouts). Top missing tracks: Drift ×6, Mugello ×6,
  Magione ×5, Monza 1966 Road ×5, Nordschleife ×5, Vallelunga ×5,
  Brands Hatch GP ×3, Nürburgring GP (GT) ×3, Silverstone International ×3.
  `missingRefs()` returns the full ranked shopping list.
- Only 5 events have both refs; 4 are playable today (the 5th,
  `timeattack-vintage-run`, is blocked on the missing TA engine mode):
  `hotlap-demon-on-wheels`, `hotlap-british-racing-green`,
  `race-supercar-race`, `race-once-upon-a-time`.

## Medal targets: recon values or null, nothing invented

- Drift: gold 25,000 pts exact (`source:'exact-gold-only'`), bronze/silver
  `null` (unpublished).
- Race: bronze P3 / silver P2 / gold P1, `source:'inferred'` (recon
  carries this over from career grading; not verified for special events).
  `laps`/`opponents` are `null` — unpublished in recon.
- Time Attack: all targets `null` (`source:'missing'`).
- Hotlap: all B/S/G `null`; the guide lap that earned gold is stored
  separately as `achievedGoldMs` (32/35 events; Fxx K at Spa, Fxx K at
  Barcelona, P1 at Spa have none). It is a bound (real gold ≥ that lap),
  never presented as the target — card label is "Gold lap seen: …".
- Recon caveats kept in `note`: Rolling track conflict (Drift vs Mugello),
  Drift Legend PC-vs-console combo, GRA/Group A Challenge naming,
  Look at me! gold-lap spread.

## Pure helpers (all exported, no DOM)

- Lookup/counts: `specialEventById`, `countsByType`, `missingRefs`.
- Filter: `filterSpecialEvents({type, query, playableOnly, missingOnly,
  medal, progress})`, `specialEventFilterOptions(progress)` (tab-bar model
  with counts + golds, incl. empty Drag).
- Medals/results: `medalForResult` (null when target unknown),
  `isBetterResult` (direction-aware per type), `formatLapMs`,
  `formatResult`, `formatMedalTarget` ("Gold —" when unpublished).
- Card model: `specialEventCard(event, progress)` — pre-formatted name,
  car/track labels, missing flags, medal, best label, gold target label,
  achieved-gold label, blocked reasons, note (for recon §8's 4×2 grid).
- Session hook: `specialEventSessionConfig(id)` →
  `{ok:true, needsRaceSetup, config:{mode,carId,trackId,opponents,laps,
  specialEventId}}` in select/startRace shape (hotlap mirrors solo
  0/999; race laps/opponents stay `null` + `needsRaceSetup:true` for the
  launching UI to fill), or `{ok:false, blockedReasons:[...]}`.
  Blocked events must not be launched: unknown modes currently fall back
  to a grid race (gap audit), so drift/TA/drag need mode plumbing first.

## Progress / localStorage shape

Key `web-ac.specialEvents.v1` (`SPECIAL_EVENTS_STORAGE_KEY`):

```json
{ "version": 1, "updatedAt": 1735689600000,
  "events": { "race-supercar-race":
    { "medal": "gold", "best": 1, "attempts": 3, "completions": 3,
      "updatedAt": 1735689600000 } } }
```

`best` is ms (hotlap/drag), points (drift/timeattack) or position (race).
Helpers: `emptyProgress`, `normalizeProgress` (tolerant: unknown ids
dropped, junk coerced, never throws), `parseProgress`/`serializeProgress`,
`loadProgress(storage?)`/`saveProgress(progress, storage?)` (injected
storage, defaults to guarded `globalThis.localStorage`, returns false
instead of throwing in private mode), `progressEntry`,
`recordResult(progress, eventOrId, result, {completed, now})` (immutable,
best-ever + never-downgrading medal), `progressSummary(progress)`
(overall + per-type totals/attempted/completed/bronze/silver/gold/playable).

## Node probe (run, assertions passed)

`node --input-type=module` importing only the new module asserted:
82 events / unique ids; counts hotlap 35, race 29, drift 9, timeattack 9,
drag 0; playable 4/82 (listed above); filters by type/query/playable;
drift medal at exactly 25,000 and not at 24,999; race P1/P3/P4 medals;
hotlap `achievedGoldMs` 105954 with `medals.gold === null`;
recordResult best/medal/attempts across P2→P1→P5; storage round-trip via
injected fake storage; junk JSON and unknown-id normalisation;
session config for playable hotlap, playable race (`needsRaceSetup`),
and blocked drift (`['missing-track','missing-engine-mode']`).

Not verified: in-browser rendering (no menu integration by design —
teammate owns it), and car/track id existence beyond reading
`cars.js`/`tracks.js` at authoring time (concurrent teammates may add ids;
re-running `missingRefs()` after content lands is the update path —
flip the tuple's null to the new id).
