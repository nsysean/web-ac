# Round2 T8-A1 — roster road cars +6

Edited only: `src/data/cars.js` (appended 6 entries after `ktm-x-bow-r`, plus a
provenance comment block) and this report. No git.

## Cars added (all base-game, recon-covered)

| id | hp | Nm | kg | drive | gears | 0–100 | top | redline |
|---|---:|---:|---:|---|---:|---:|---:|---:|
| `mazda-mx-5-na` | 130 | 152 | 1040 | RWD | 5 MT | 8.8 | 197 | 7200 |
| `toyota-gt86` | 200 | 205 | 1250 | RWD | 6 MT | 7.6 | 233 | 7450 |
| `bmw-m3-e30` | 238 | 240 | 1200 | RWD | 5 MT dogleg | 7.4 | 248 | ~7300 |
| `audi-sport-quattro` | 306 | 350 | 1298 | AWD | 5 MT | 4.9* | 250* | ~7000 |
| `bmw-1m-coupe` | 340 | 500 | 1495 | RWD | 6 MT | 4.9* | 250* | 7000 |
| `lotus-exige-s-v6` | 345 | 400 | 1176 | RWD | 6 MT | 4.0 | 274 | 7200 |

Sources: `recon/cars/road-cars-specs.md` (AC UI table + replicate block +
colours + handling character), `recon/cars/base-cars-road-deep.md` (base
Production rows: Sport quattro, 1M, GT86, MX-5; Exige S V6 via road table),
`recon/cars/gap-road-specs-fill.md` (verified gear ratios: MX-5 NA 1.8,
GT86 pre-2017 manual, 1M). `*` = real-car figure where recon marks AC UI
blank (1M/Sport quattro 0–100 and top). M3 E30 238 hp is the AC Sport
Evolution tune per recon, noted in its desc. GT86 top 233 is AC UI (real
226, per recon) — AC parity kept, same policy as X-Bow R in the file header.

Not added from the suggestion list: Alfa Romeo 4C (Dream Pack 1) and Nissan
370Z NISMO (Japanese Pack) are DLC, not base roster, and 370Z recon coverage
is only hp/mass (`dlc-packs-deep.md`) — replaced with base MX-5 NA + M3 E30
for a learner→classic→AWD→turbo-M→mid-engine spread.

## Estimates (flagged, not invented specs)

- Gear ratios: real/verified for MX-5/GT86/1M (gap-road-specs-fill);
  typical for E30 dogleg (same set as existing drift entry), Sport quattro,
  Exige EA60.
- `finalDrive`: calibration-solved so top gear reaches `topSpeedKmh` at
  redline, per the cars.js header convention — deliberately not the factory
  final drive on drag/limiter-capped cars (GT86 factory 4.10, 1M 3.154).
- `tyreGrip`/`downforce`/`brakePower`: scaled from the recon replicate block
  to the header field scales (replicate downforce was on the old scale:
  458 0.55→0.25 in file). Sport quattro grip 1.00 is a period-tyre estimate.
- Dims: factory L/W/H/wheelbase and stock tyre sizes; track (MX-5/GT86/1M
  close to factory, Sport quattro/Exige estimated), overhang split, cabin,
  ground clearance and all silhouette heights are authored proportion
  estimates — stated per car in `dimsNote`, same convention as T1-A1.
- `idleRpm`, `steerLockDeg`, colour hexes (palette names from recon):
  estimates. Engine strings `i4`/`flat4`/`i5turbo`/`i6turbo`/
  `v6supercharged` use the engine.js grammar parser (nearest-archetype
  re-voicing), verified by reading `resolveProfile`; no new profiles added.
- Silhouette `bodyStyle` values map to existing carMeshParts cues:
  roadster / coupe / boxyCoupe (E30 + Sport quattro box flares) /
  midEngineCoupe (Exige). No MODEL_CUES entries added (out of edit scope) —
  mesh identity for the six relies on the generic cue + dims until a
  car-identity pass adds per-model cues.

## Node probe

```
COUNT 18 road 12
carById exige Exige S V6 unknown undefined
SCHEMA OK
```

Probe checked every car (old + new): key set identical to `CARS[0]`,
silhouette key set identical, no duplicate ids, valid class, no
null/undefined/empty fields, front+rear overhang = length − wheelbase,
trackM = mean(trackFront, trackRear), and geared top speed at redline in
top gear matches `topSpeedKmh` (all 18 within 1 km/h; Exige 275 vs 274).
Roster 12 → 18 cars, road class 6 → 12.
