# WEB-AC round2 T9-A4 — select new-content integration

Scope honoured: only `src/ui/select.js` list/filter sections edited
(accessors, roster intake, car list, track cards/grid/detail, outline +
preview card art, one-line hero kv fallback) + this report. No git.
`select.js` and `cars.js` were being edited concurrently during this
task; list/filter sections were re-read immediately before editing and
the probe re-run after, against the then-current file.

## Roster at probe time (node, data modules only)

- **Cars: 24** — road 12, gt3 7, classic 3, formula 1, drift 1.
  Brands: BMW 5, Ferrari 4, Lotus 3, Audi 2, Mazda 2, Abarth/McLaren/
  Mercedes-Benz/Nissan/KTM/Toyota/Porsche/Lamborghini 1 each.
  New 12: Mazda MX-5 NA, Toyota GT86, BMW M3 E30, Audi Sport quattro,
  BMW 1M Coupé, Lotus Exige S V6, Ferrari 488 GT3, Porsche 911 GT3 R,
  Audi R8 LMS, Lamborghini Huracan GT3, Lotus Type 49, Mazda 787B.
  All 24 carry id/name/brand/class/year/power/torque/mass/drivetrain/
  top speed/0-100/colours/desc/redline; no duplicate ids; no new keys.
- **Tracks: 9** — Monza, Spa, Brands Hatch Indy, Silverstone GP, Imola,
  Zandvoort, Red Bull Ring, Nürburgring GP, Laguna Seca. Countries
  Italy 2, UK 2, Belgium/Netherlands/Austria/Germany/USA 1. Scenery
  parkland 4, forest 2, coastal/alpine/desert 1. All carry country,
  city, lengthM+lengthKm (consistent), width, corners, controlPoints
  (19–290 pts; 2- and 3-element points both present), outlineOrient
  (degrees, `'rot'`, `'flipZ'`, 0). `layoutCount` sums to 17 over
  9 venues — i.e. venue layout counts, not shipped layouts.

## Bugs found in list/filter rendering (all fixed)

1. **Unknown car class silently dropped.** Categories grouping used a
   fixed order list; a car whose class label wasn't in it (any future
   class, e.g. GT4) never rendered in the default view. Now known
   order first, then any group actually produced, alphabetically.
   Class ids are also normalised (case/spacing/aliases: `GT3`,
   `street`→road, `open-wheel`→formula, …) and labels extended
   (GT2/GT4/GTE/Cup/Touring/TCR/Prototype/LMP/Hypercar/Rally, generic
   `gt5`→`GT5`). Group heads now carry counts: `Street (12)` etc.
2. **New brands had no country.** BRAND_COUNTRY covered only the old
   8 brands, so Mazda/Toyota/Audi/Porsche/Lamborghini cars showed a
   blank Country, no country tag, and grouped under `?` in Countries.
   Map extended (those five + likely AC marques). Missing brand/country
   now groups under `--`, not `?`.
3. **Invented `manual` tag** on every road car (wrong for DCT 458/GT-R,
   contradicting the code's own "no invented transmission" note).
   Transmission tag only when data carries it; `race` tag only for
   known race classes; data-carried `c.tags` merged; `packOf` also
   honours a string `c.dlc`.
4. **Layout badge lied.** Badge used venue `layoutCount`, so
   Silverstone/Nürburgring showed "4 layouts" and Brands/RBR
   "2 layouts" with one selectable layout each. Badge now counts
   roster entries sharing folder/venue (appears only when a second
   layout actually ships); detail strip shows
   `Layouts: 1 in game · 4 at venue`.
5. **Search was literal substring, accent-sensitive.** `nurburgring`
   did not find Nürburgring, `coupe` missed the 1M Coupé, `bmw gt3` /
   `italy monza` matched nothing. Search is now case/diacritic-folded,
   multi-token AND, and covers more fields — cars: id, year,
   drivetrain, pack; tracks: id, layout, direction, scenery, corner
   names (`corkscrew`→Laguna, `eau rouge`→Spa). Car count reads
   `x of 24 cars` while filtering.
6. **Sort**: track length sort had no tie-break and missing length
   sorted as 0; now missing-last + name tie-break, name sort
   accent-insensitive. A sub-100 `lengthM` is treated as km (mis-scaled
   entry guard); lengths display grouped (`5,793 m`).
7. **Missing fields collapsed layout.** Track card meta, detail stat
   boxes/rows and corners section omitted missing values (blank meta
   line, variable box count). All now render `--`. Detail also gained
   Venue (when ≠ card name), Layouts, Relief (derived from
   reliefM/elevationM/elevation[]/[x,z,y] points — Monza 6 m, Spa
   102 m, RBR 65 m, Zandvoort 15 m, …), Banking (Zandvoort), and
   Direction reads `Anti-clockwise` (was `Anti Clockwise`). Hero kv
   fallback `?`/blank → `--` (one line, outside list/filter proper).
8. **Outline chip**: `outlineOrient` numeric strings and
   `flipX`/`flipXZ`/`rot90`/`rot-90`/`rot180`/`cw`/`ccw` now parse
   (unknown → unrotated); start dot placed by `startProgress`
   arc-length fraction instead of assuming point 0; dense centrelines
   decimated to ≤140 pts for the 48 px chip (Monza 290).
9. **Preview art**: coastal/alpine/desert/urban scenery rendered as
   generic green parkland; each now has its own palette/tree density
   (Zandvoort sand, Laguna desert, RBR alpine). Unknown scenery keeps
   parkland.
10. **Duplicate/missing ids**: roster intake dedupes by id (first
    wins) and drops id-less entries, so a duplicated new entry can't
    render two rows sharing one selection state. Header counts use
    the deduped lengths.

Car rows also gained a `title`/aria meta (`GT3 · 2016 · 550 bhp`) so
same-name cars are distinguishable without changing the CM row look.

## Verification

- `node --check` on the edited file: OK.
- DOM-stub probe driving the real `mount()`/render/search/sort code
  against the live 24/9 roster **plus synthetic entries** (GT4-class
  Porsche, bare car with no brand/specs, duplicate id, second Brands
  Hatch layout, bare track with no metadata): **34/34 PASS** —
  row/card counts, group heads incl. `GT4 (1)`, badge only on the
  Brands pair, `--` fallbacks, palettes, searches above, length-sort
  order Spa > Silverstone > Monza > … > Brands Indy > bare track,
  detail layouts/relief rows. Probe kept at `/tmp/probe-select.mjs`
  (not shipped, per edit scope).
- Harness screenshot: see addendum below.

## Notes / not done

- No car sort control added (grouping + search only, as before);
  adding one means new chrome + handler outside list/filter scope.
- Mazda 787B is classed `classic` in data (Group C prototype); it
  renders under Classic as shipped — data decision, not changed here.
- New DLC cars (488 GT3, 911 GT3 R, R8 LMS, Huracan GT3 are AC DLC)
  still group under "Base game" in DLCs view: roster carries no pack
  field and inventing pack attribution per car was out of scope.
  Add `pack:` in cars.js and the list picks it up automatically.
- Showroom info line still blanks missing year/country (out of
  list/filter scope).

## Addendum — harness shot

Attempted via `qa/reviewers/harness.mjs` (launch, Quick Race, count
rows/cards/badges in-page, screenshot to `/tmp`): browser lock stayed
busy for the full 240 s timeout (other round2 agents), so no shot.
DOM-stub probe above is the verification of record; a visual pass is
still worth one shot once the lock frees up.
