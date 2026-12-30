# WEB-AC round2 T8-A2 — race roster additions

Scope honoured: no git; `src/data/cars.js` append-only (6 entries inserted
before the closing `];` of `CARS`, existing entries untouched, plus a
provenance comment block); this report is the only other file written.
Recon read: `recon/cars/` — `gt-race-cars-specs.md`,
`gap-race-specs-fill.md`, `formula-classic-drift-specs.md`,
`base-cars-race-deep.md`, `dlc-packs-deep.md`, `roster-classes-dlc.md`.

## Cars added (6)

| id | car | class | hp / Nm / kg | top / 0–100 | basis |
|---|---|---|---|---|---|
| `ferrari-488-gt3` | Ferrari 488 GT3 (2016, Red Pack) | gt3 | 550 / 640 / 1260 | 275 / 3.2 | BoP seed; homologation max 600 PS / 700 Nm / 1,260 dry [gap-race §1] |
| `porsche-911-gt3-r` | Porsche 911 GT3 R (2016, Porsche Pack III) | gt3 | 500 / 480 / 1220 | 280 / 3.2 | ~500 / 1,220 verified [gap-race §1]; torque estimated |
| `audi-r8-lms` | Audi R8 LMS (2016, Ready To Race) | gt3 | 500 / 550 / 1270 | 275 / 3.2 | AC pair 500 / 1,270 per recon clone-parity note (homologation 585 PS / 1,225) |
| `lamborghini-huracan-gt3` | Lamborghini Huracan GT3 (2015, Dream Pack 2) | gt3 | 550 / 560 / 1240 | 275 / 3.2 | BoP seed; DLC recon max ~600 / 1,239 |
| `lotus-49` | Lotus Type 49 (1967, base) | classic | 410 / 350 / 575 | 300 / 4.0 | AC UI figures [base-race #30]; 0–100 is gap-race physics seed |
| `mazda-787b` | Mazda 787B (1991, base) | classic* | 690 / 608 / 845 | 340 / 3.2 | AC UI figures [base-race #34]; 0–100 is gap-race physics seed |

\* `CAR_CLASSES` has no prototype/Group C class and append-only scope
forbids adding one, so the 787B files under `classic` (historic car,
5-speed manual shift time, historic same-class grid with 312T/Lotus 49).
Its silhouette is a closed prototype (`bodyStyle: 'prototypeGtCoupe'`,
which the current mesh cue regex maps to the gtMid archetype + GT wing).
If a prototype class is added later, this is the entry to move.

## Schema / calibration notes

- Full existing schema per car, incl. dims block (L/W/H/wheelbase/track
  F+R, tyre diameter+width F+R, overhangs, cabin centre/length/width,
  ground clearance) and full `silhouette{...}` (bodyStyle,
  enginePosition — `rear` for the 911, `mid` for the rest — open
  wheel/cockpit, nose/beltline/roof/deck heights, wing type/span/height,
  frontWingSpanM, splitter, diffuser; wing spans `null` on the
  wingless early Lotus 49).
- GT3 calibration matches the existing trio: tyreGrip 1.35,
  brakePower 1.45, downforce 0.98–1.03, steerLockDeg 24, Pirelli
  fitments per recon (mid-engine 325/680-18 + 325/705-18; rear-engine
  Porsche 325/660-18 + 325/705-18). GT3 0–100/top are BoP estimates —
  AC UI is blank for these, same convention as the existing GT3 entries.
- Lotus 49: downforce 0.03 (early no-wing car; gap-race classic-GP
  no-wing ≈ 0), tyreGrip 0.92, brakePower 0.85 — deliberately below the
  winged 312T. 787B: downforce 0.95 = low-drag Le Mans trim seed
  (gap-race Group C low-drag 450–600 kg @200 km/h), tyreGrip 1.30,
  brakePower 1.25.
- Gearing: finalDrive solved so top gear reaches topSpeedKmh at
  redline (existing header convention); 1st-gear redline speeds
  81–82 km/h (GT3), 101 (Lotus 49), 109 (787B) — race-car 1st gears,
  per gap-race §3.
- Engine audio keys are exact existing profiles: `v8turbo`, `flat6`,
  `v10`, `v10`, `v8`, and `v12` for the 787B (no rotary profile exists;
  v12 is the nearest high-rev scream — flagged in its dimsNote).
- Factual vs estimated: power/mass/top-speed bases are in the table
  above and in the in-file comment; L/W/WB (and 787B height) are
  published dims; height/track/overhang splits/cabin/silhouette heights
  are authored proportion estimates, labelled per car in `dimsNote`,
  same convention as the round2 T1-A1 dims pass. No invented figure is
  presented as factory data; where the schema requires a number the
  recon marks as estimate/seed, the estimate is used and labelled.

## Node probe (static, file read as text — no import)

```
total cars 24 unique 24
ferrari-488-gt3 gt3 gears 6 topGeared 275.0 vs 275 1st 81 ohErr 0.000 trackErr 0.000 missing none OK
porsche-911-gt3-r gt3 gears 6 topGeared 280.0 vs 280 1st 82 ohErr 0.000 trackErr 0.000 missing none OK
audi-r8-lms gt3 gears 6 topGeared 275.3 vs 275 1st 81 ohErr -0.000 trackErr 0.000 missing none OK
lamborghini-huracan-gt3 gt3 gears 6 topGeared 275.3 vs 275 1st 81 ohErr 0.000 trackErr 0.000 missing none OK
lotus-49 classic gears 5 topGeared 300.2 vs 300 1st 101 ohErr 0.000 trackErr 0.000 missing none OK
mazda-787b classic gears 5 topGeared 340.1 vs 340 1st 109 ohErr 0.000 trackErr 0.000 missing none OK
ALL 6 OK
```

Probe checks per new car: all 41 schema fields + all 14 silhouette
fields present, gears strictly decreasing, top-gear speed at redline
within 2% of topSpeedKmh, front+rear overhang = length − wheelbase,
trackM = mean(trackFrontM, trackRearM), class in the existing five,
ids unique roster-wide. Roster was 18 at probe time (12 original + 6
road cars appended by a sibling task during this run) → 24 with these 6.

Not run: import of `cars.js` / `tests/smoke.test.js` (sibling edits to
the same file were landing concurrently; parent to run the suite once
all T8 appends settle). Values were kept inside the smoke-test bands
(class enum, accel/top/redline/idle ranges, gearing ratio ~1.00).
