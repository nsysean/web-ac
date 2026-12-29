# WAVE3 R1 — Audit: car select / showroom (build-current vs AC/CM)

> Scope: light recon only. Reference: `recon/ui/car-select-showroom-deep.md`
> (CM modal picker §2, Content browser §3, vanilla §4, ACC §5, specs §6,
> filters §7, livery §8, showroom §9, tokens §10). % = % of screen/frame;
> px@1920×1080 per deep-file convention. Line refs are `~` (selector/function
> anchor is exact; verify before patching).

## Verify (ls / inspected)

```
recon/ui/car-select-showroom-deep.md   read (reference, §§1–11 + Replicate CSS)
src/ui/select.js                       read (DOM + injected CSS, ~1,250 lines)
src/ui/ui.css                          read (global --ac-* tokens)
src/data/cars.js                       read (12 cars, 5 classes)
src/world/carMesh.js                   read (buildCarMesh/syncCarMesh)
qa/                                    reviewers/harness.mjs,
                                       reviewers/harness-proof-menu.png
                                       → NO car-select/showroom screenshot;
                                       no visual-QA evidence for this screen.
```

**Verdict:** the CM *modal-picker skin* is recognisably present (tokens, spec
string, blue row, chips, graph), but it is compressed into one of three
columns, the hero is a flat side-profile SVG instead of a front-¾ render in a
black void, and there is **no showroom at all** (no 3D hero, env, orbit,
doors/lights, livery editor). Biggest wins are layout proportion + hero +
data fields, not colours.

---

## Ranked mismatches

### 1. [P0] No showroom; hero is flat SVG side profile, wrong angle/size
- **Build:** `select.js` `carSilhouette()` (~L780) draws 1 of 5 class
  silhouettes (road/gt3/formula/classic/drift), pure side-on, `viewBox
  220×72`, single `fill=color`, fake reflection (`opacity:.16` mirrored
  group). Every car in a class is pixel-identical except fill. Hero void
  `.sel-hero-void` (~L1035): `padding:14px 52px 0`, `.sel-hero-svg
  {max-height:205px}` → at 1920×1080 hero ≈ 47%w × ~19%h. `game.previewCar()`
  is called (`previewCar()`, ~L250) but `.sel-root{background:#252525}` is
  opaque and no canvas sits in the void, so any 3D preview is invisible here.
  Circular hero buttons are prev/next chevrons (`data-car-step`), 42px Ø.
- **AC/CM exact:** CM hero x2.5% y18.2% **w64% h42%**, pure `#000000` void
  (floor `#0D1114`), car **front-¾, nose right, ~62% of hero width, wheels
  ~72% down hero**; BL/BR circular icon buttons = setup / showroom
  (4.6%w×6.4%h Ø, white glyph, transparent). Vanilla/ACC showroom: full-screen
  3D, envs `Standard showroom/The Beach/Hangar/Industrial/Sunset`, ACC dark
  studio `#2A2A2C` + reflective platform ellipse x20% y66% w60% h14%, bottom
  bar `FILTER CUSTOMIZE +ADD EDIT CONFIRM LIGHTS DOORS CAMERA SHOWROOM`;
  keys: orbit drag, wheel zoom, `Space` doors, `L`/`Numpad7` lights, `W`
  wipers, `PageUp/PageDown` skin, `Esc` back (§9).
- **Correction:** mount the existing `carMesh` in the void (or full-screen
  showroom overlay on showroom-button click) — do not add a second renderer
  path if `previewCar` already owns one; just give it the void rect.
  ```css
  .sel-hero-void{aspect-ratio:64/42;padding:0;background:
    radial-gradient(ellipse at 50% 78%,#0d1114,#000 62%)}
  .sel-hero-void canvas{position:absolute;inset:0;width:100%;height:100%}
  .sel-hero-nav{width:46px;height:46px;border:1.5px solid #fff8} /* setup/showroom glyphs, not ‹ › */
  ```
  Camera (carMesh convention: nose = −Z, `carMesh.js` header): front-¾,
  nose-right ≈ azimuth −35° off the nose axis on the car's left flank,
  elevation ~12°, fov ~35, framed so car ≈62% hero w, contact patch ≈72%
  hero h — e.g. `camera.position.set(-4.4,1.5,-5.2); lookAt(0,0.45,0)`
  (verify nose-right visually once; flip x sign if mirrored). Showroom
  overlay: env presets `studio-black/beach/hangar/industrial/sunset` as
  gradient+light rigs, ACC bottom bar, §9 vanilla key column. `carMesh.js`
  already exposes `setHeadlights(on)`; doors/wipers/steer pose do **not**
  exist in `carMesh.js` — needs `userData.setDoors/setSteerPose` or drop
  those buttons (don't ship dead buttons).

### 2. [P0] Layout architecture: 3 equal-ish columns vs CM 67/31 modal
- **Build:** `.sel-main{grid-template-columns:minmax(0,1.4fr)
  minmax(0,1.05fr) 324px}` (~L1000) = cars ≈47.5%w / tracks ≈35.5%w /
  setup 324px (16.9%w) at 1920. Car list sits *under* the hero inside the
  47.5% column; track grid + Quick Drive setup share the same screen.
- **CM exact:** modal = main col x2.5% w64% + right rail **x68.5% w29.5%**
  (2%w gap), list in the rail from y17.5%, rows 2.9%h (≈31px@1080),
  `OK`/`Cancel` 6.5%w×3.6%h (125×39px) at x84.5/91.5%, y94%. Content
  browser variant = 21/51/24 columns. Neither mixes track grid + setup into
  the picker.
- **Correction:** decide the screen's identity. If CM modal is the target
  (header comment in `select.js` says so), car select must own the screen:
  ```css
  .sel-main{grid-template-columns:67% 31%;gap:2%;padding:2.5% 2%}
  /* rail: groups → h2 → Filter: → .sel-car-list → OK/Cancel row */
  ```
  and move tracks/setup to their own step (CM Quick Drive cards), **or**
  explicitly re-label this screen "Quick Drive combined" and accept hero/list
  compression as a deliberate deviation — currently it claims CM-modal
  fidelity it geometrically cannot have. Minimum fix if combined layout
  stays: widen cars to ≥55%w and shrink setup to 280px.

### 3. [P0] Livery picker: 3–5 solid colour chips, no livery data
- **Build:** `cars.js` `colors:[hex…]` only (3–5/car, e.g. 458 Italia
  `#d40000 #ffcc00 #f2f2f2 #101216 #c0c4cc`); `select.js` `carColors()`
  (~L115) flattens `liveries[]` to `base||color` if present (none are).
  Swatch `.sel-swatch{width:42px;height:32px}` + invented diagonal white
  stripe (`::before` gradient) + white circular plate with index `1..n`.
  `carMesh.js` `normalizeColor()` takes one hex → one paint material;
  number roundel only if `opts.number` passed (select never passes it).
- **CM/ACC exact:** strip x2.5% y10% w63% h7.6%, **19 swatches/row** (modal)
  or 7-col grid (browser), cell **3.3%w×4.6%h (≈63×50px@1920, ~33×33@1000
  frame)**, gap 0.2%w; cell = skin icon (base colour + number roundel),
  metadata name/driver/team/number (`ui_skin.json`); click swaps hero.
  ACC editor: team, number, nationality, cup, sponsor, base/accent/trim
  colour+finish (Matte/Glossy/Metallic), wheels colour/finish.
- **Correction (data first, then CSS):**
  ```js
  // cars.js per car:
  liveries:[{name:'Rosso Corsa',number:27,team:'…',driver:'…',
             base:'#d40000',accent:'#f2f2f2',trim:'#101216',wheels:'#c0c4cc'}]
  ```
  ```css
  .sel-livery-strip{display:grid;grid-template-columns:repeat(19,1fr);gap:4px}
  .sel-swatch{aspect-ratio:1;width:auto;height:auto} /* kill stripe+index plate;
     plate shows livery.number only when present */
  ```
  Keep the correct selected ring (`outline:2px solid #3a8cbc;offset:-2px` —
  already right, and better than CM's ring-less frames). Pass
  `number/accent/trim/wheels` through `previewCar`/`buildCarMesh` opts;
  until then label the control "Colour", not livery (aria-label currently
  says `Livery N, #hex`).

### 4. [P1] Spec/info band: half the fields missing, description clamped
- **Build:** `renderHero()` (~L365) kv rows = `Brand/Class/Year/Drivetrain/
  P/W Ratio` + `Specs:` line + desc `-webkit-line-clamp:3` at 11.5px.
  No country/author/parent/rating/stats/best-laps anywhere; `cars.js` has
  no such fields. `steerLockDeg` exists in data but is road-wheel lock
  (15–55°) — not shown.
- **CM exact:** modal `Brand/Class/Parent/Country/Year/Author` +
  `Specs: 300bhp, 294Nm, 880kg, 0.34 hp/kg, 280km/h, 6.1s 0-100`;
  browser expanded `BHP/Torque/Weight/Max Speed/Acceleration/P/W Ratio
  2.93kg/hp`; info band x2.5% y65.5% w64% h32%, desc col w16.5% ~9 lines
  11px@1000→21px@1920 lh1.45; stats col `Rating: ★★★★★`, `Setups on TSM:`,
  `Total driven:`, `Speed achieved:`, `Steer lock: 1170°` (wheel lock),
  `Best laps:` track… + tabular time. Missing values render `?`/`--s 0-100`.
- **Correction:** add to `cars.js`: `country, author:'Kunos (EP)'-style
  original label, parent:null, transmission, induction, tags[]` (see #5);
  render all kv rows (hide-or-`?` per CM), unclamp desc (or clamp:6),
  add rating/stats/best-laps column fed from local records — **hide when
  empty, never fake** (deep-file behaviour spec). Do not print
  `steerLockDeg` as `Steer lock:`; if shown, label `Road-wheel lock:` or
  derive wheel lock = `wheelHalfDeg×2` from `carMesh.js` `CLASS_TUNE`.

### 5. [P1] Tags + filter/grouping labels wrong or decorative
- **Build:** tags = `[class, drivetrain-lower, `${gears}-speed`, engine,
  year]` → e.g. `road rwd 7-speed v8 2010` (internal audio key `v8`/
  `i4supercharged` leaks to UI). Filter cats are static `aria-hidden` text
  `Brands Countries Categories Tags All` with `Categories` bold; actual
  control = class chips (`All Road Gt3 Formula Classic Drift` — note
  `titleCase('gt3')` → "Gt3"). Group heads = class names. No car text search.
- **CM exact:** grouping tabs `BRANDS COUNTRIES CATEGORIES DLCS TAGS
  RATINGS & FAVOURITES ALL` (11px caps@1000, ls~0.04em, `#6E6E6A`), bold
  caps group heading (e.g. `FERRARI PACK`, 14px@1000→27px@1920/700),
  `Filter:` text field + ▾; tags `#Vintage Supercars rwd manual street
  supercar vintage italy`, chip h≈36px@1080, radius 3px, pad-x 8px@1000,
  bg `#333331` text `#D8D8D4`. Class vocabulary is `street`/`race`, not
  road/gt3/formula/classic/drift (those are WEB-AC physics classes).
- **Correction:** `tags:['street','rwd','manual','supercar','italy']` in
  data (derive drivetrain/transmission/country, store the rest); render
  first tag with `#`; make grouping tabs real buttons that re-group the
  list (brand/country/category/tag/all over 12 cars is trivial) + `Filter:`
  input filtering name/brand/tag; fix chip label map `{gt3:'GT3'}`.
  ```css
  .sel-filter-cats{font-size:11px;letter-spacing:.05em} /* build 10.5px/.06em — close */
  .sel-tag{padding:4px 8px;font-size:12px}              /* build 3px 8px/11px — close */
  ```

### 6. [P1] Car list rows: invented meta, owned-dot on selected row
- **Build:** `.sel-car-row{min-height:29px;font-size:13px}` with name +
  right meta `2010 · 570 bhp` + green dot on **every** row incl. selected;
  hover `#2e2e2c`. Count footer `N cars` under list (browser has
  `173 cars` at x0.8% y95.5% — build position is fine).
- **CM exact:** row 2.9%h (≈31px), text 12–13px@1000, selected = full-bleed
  `#3A8CBC` bar + white text + trailing `•••••` rating dots + bookmark
  glyph; green owned dot (0.5%w Ø, x≈97.3%) on **unselected** rows only;
  variants indented ~1.4%w under parent; year suffix `'86 '15` in browser.
- **Correction:** drop `year · bhp` meta (or move to tooltip), add rating
  dots from local rating, hide owned dot on `.is-selected`, row height 31px.
  Selected blue `#3a8cbc` itself is exact — keep.

### 7. [P2] Hero header: name too small, badge is a letter tile, bookmark inert
- **Build:** `.sel-hero-name{font-size:clamp(22px,2.6vw,30px);font-weight:300}`
  → 30px@1920; `.sel-brand-badge` 26×26px `#333331` tile with first letter;
  `.sel-bookmark` 12×18px `#dd5911` clip-path ribbon, `aria-hidden`, no toggle.
- **CM exact:** badge x2.8% y3.5% 2.2%w×4.4%h (≈42×48px@1920); name x6%
  y3.8%, ~24px@1000 → **46px@1920, weight 300, `#E8E8E6`**; bookmark x63.5%
  y4% 1%w×2.8%h (≈19×30px), `#DD5911` point-sampled.
- **Correction:**
  ```css
  .sel-hero-name{font-size:clamp(22px,2.4vw,46px)} /* deep Replicate CSS */
  .sel-brand-badge{width:42px;height:42px;background:transparent} /* original badge art, not letter */
  .sel-bookmark{width:19px;height:30px} /* + <button aria-pressed> favourite toggle, persisted */
  ```
  Name truncation (`ellipsis`, nowrap) will bite harder at 46px in a 47%
  column — another reason #2 (67% main col) comes first.

### 8. [P2] Power graph: right colours, wrong axis labels/legend form
- **Build:** `powerGraph()` (~L830): torque `#f5e216` left, power `#e53935`
  right, dotted grid `stroke-dasharray 2 3`, legend stacked `Power/Torque`
  bottom-right, x ticks `0k 2k 4k…`, `RPM` caption, label `Power graph:`
  above. Curve is a modelled shape anchored on peak bhp/Nm/redline
  (honestly commented as such).
- **CM exact:** plot 22%w×20%h; x RPM 0–8000+ ticks/2000 (modal unlabelled,
  browser `RPM` under axis); left Nm yellow 0/100/200/300, right BHP red;
  1.5px lines, no fill; legend inside bottom-right `— Power` / `— Torque`.
- **Correction:** x tick labels `0 2000 4000…` (drop `k`), legend swatches
  as `—` line samples (build already draws line+text — keep, just move to
  one row if space), stroke-width 1.5. Keep `Power graph:` only in
  browser-style layout. Minor.

### 9. [P2] Global tokens in `ui.css` contradict the (correct) select tokens
- **Build:** `select.js` hard-codes correct CM hexes, but `ui.css` `:root`
  (~L35) defines `--ac-cm-bg:#1C1C1A` (CM window is `#252525`, recess
  `#1B1B1B`), `--ac-blue:#2E7CF6` (selected is `#3A8CBC`),
  `--ac-green:#2ECC71` (go/owned `#8BC34A`–`#A4C639`), `--ac-text:#F2F2F2`
  (CM `#E8E8E6`), `--ac-muted:#9AA3A6` (CM `#9A9A96`, inactive `#6E6E6A`),
  `--ac-ls-micro:.12em` (CM caps ls .04–.06em), font stack Segoe-first vs
  select's `Inter,Roboto,system-ui`. Any future screen using `--ac-*` for
  car select will drift from this one. Vanilla red: ui.css `#C4000B/#E30613`
  vs deep-file approx `#E10600` (labelled approximation, low-res frame) —
  acceptable, note only.
- **Correction:** add CM tokens to `ui.css` and consume them in `select.js`:
  ```css
  --cm-bg:#252525;--cm-deep:#1b1b1b;--cm-hero:#000;--cm-floor:#0d1114;
  --cm-selected:#3a8cbc;--cm-text:#e8e8e6;--cm-muted:#9a9a96;--cm-inactive:#6e6e6a;
  --cm-chip:#333331;--cm-go:#8bc34a;--cm-bookmark:#dd5911;
  --cm-power:#e53935;--cm-torque:#f5e216;
  ```

### 10. [P3] Vanilla brand-select + ACC selection absent (decision, not bug)
- No `Select brand` badge grid (panel x29–71% y9–59%, red rail x29–32.5%,
  ~7×4 badges, backdrop `#2A2F33`), no ACC breadcrumb/bottom-bar/platform.
  Given CM modal is the chosen target, building all three is waste; the
  only piece worth borrowing is ACC's showroom-as-selection (item 1) and
  vanilla env names/keys (§9). Record the choice in `select.js` header so
  "exact-clone" doesn't imply vanilla parity. Footer `Go!` (21px/800,
  `#8bc34a`, pad 10px 58px) is CM-Quick-Drive-flavoured, not modal
  `OK/Cancel` (125×39px flat dark) — fine if #2 resolves to Quick Drive,
  wrong if modal. Summary line + key hints (`Enter Pick Esc Close / Search
  X Sort ↑↓ Browse`) are invented chrome; harmless, keep small.

---

## What's right (keep)

- **Tokens in `select.js`:** `#252525` window, `#1b1b1b` recess/chrome,
  `#000` hero + `#0d1114` floor radial, `#3a8cbc` selected row/chip/ring,
  `#dd5911` bookmark, `#333331` chips, `#e8e8e6/#9a9a96/#6e6e6a` text ramp,
  `#8bc34a→#a4c639` Go/owned, graph `#e53935/#f5e216` — all match §10.
- **Spec string format exact:** `570bhp, 540Nm, 1573kg, 0.36 hp/kg,
  325km/h, 3.3s 0-100` pattern (units glued, comma-space) + browser-style
  `P/W Ratio: 2.76kg/hp` inverted datum — both per §6.
- **Micro-nav labels** `Drive Lap Times Results Media Content Server
  Settings About`, 10.5px caps ls.07em (CM 10–11px, ls.04–.06 — near).
- **Square CM chrome** (no radius on rows/chips/swatches; 3px chip radius),
  light 300 hero name, 13px list/body (correctly capped vs literal ×1.92),
  tabular numerals, instant hero/list swap on click, arrow-key browsing,
  `Esc` back, persisted last car/colour.
- **Data quality:** real names/specs/dims in `cars.js` (power/torque/mass/
  top/0–100/redline/gears), desc paragraphs present, `carMesh.js` per-class
  dims/tune/camber/steer-lock and `setHeadlights` ready for showroom use.
- **Responsive:** stack at ≤1020px ≈ deep-file ≤1023px breakpoint.

## Fix order for build:
1. Decide screen identity (CM modal 67/31 vs combined Quick Drive); apply
   grid correction (#2) — everything else sizes off this.
2. Hero: 3D `carMesh` in `aspect-ratio:64/42` black void, front-¾ nose-right
   camera, setup/showroom icon buttons; full-screen showroom overlay with
   env presets + ACC bottom bar + §9 keys, doors/steer API in `carMesh.js`
   or omit buttons (#1).
3. Livery data model (`liveries[]` name/number/team/base/accent/trim/wheels)
   in `cars.js`, 19-col strip CSS, remove stripe/index-plate, pass
   number/accent through preview (#3).
4. Spec band completeness: country/author/parent/transmission/induction/
   tags in data; full kv rows, unclamped desc, rating/stats/best-laps from
   local records hidden-when-empty (#4, #5).
5. Real grouping tabs (`BRANDS…ALL`) + `Filter:` search + tag rendering
   (`#`-first, no engine key); row meta → rating dots, owned dot unselected
   only, 31px rows (#5, #6).
6. Header scale: name 46px@1920 clamp, 42px badge, 19×30px favourite toggle
   persisted (#7).
7. Graph axis labels `0/2000/…`, 1.5px strokes (#8); CM tokens into
   `ui.css` and consumed by `select.js` (#9).
8. Add car-select/showroom screenshot to `qa/` and re-audit visually —
   currently zero visual evidence for this screen.
