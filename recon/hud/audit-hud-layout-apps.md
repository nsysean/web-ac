# WEB-AC Audit R2 — Default HUD layout + apps vs stock AC/ACC

Scope: `recon/hud/default-hud-layout-deep.md` + `stock-apps-deep.md` vs build
`src/ui/hud.js` (988 lines), `src/ui/apps.js` (974), `src/ui/ui.css` (561),
`qa/` (only `reviewers/harness.mjs` + `harness-proof-menu.png` — **no HUD
screenshot, baseline, or assertion exists**; harness default is 1280×720, so
nothing in QA measures the 1920×1080 reference below). Static audit only, no
headless run. All build % = px/1920×1080 unless vh/vw in source. Recon hex/
sizes are screenshot estimates; "stock" = AC app paradigm, "ACC" = anchored
paradigm. **Verdict: build is a hybrid ACC-fixed HUD (timing TL, session TC,
cluster BR) with a 5-app AC-flavoured stack grafted into the left column. It
matches neither default: no AC app bar/movable windows, no ACC
mirror/ratings/radar/realtime/MFD, and 23 of 28 stock apps missing.**

## Ranked mismatches

### P0-1. App bar absent; replaced by always-visible horizontal toolbar
Stock AC: hidden right-edge vertical bar `x96.7,y0,w3.3,h100` (63px; stock-apps
says ~44px/2.3% — recon conflict, layout-deep crop wins), fill `#3A3F44–#454B52`
@.92, 1px `#E10600` left divider, red chevron header 63×38 `#D9040B`, circular
icons Ø48px/56px pitch, 3px white ring, hover/selected fill `#D9040B`, tooltip
left of bar h56px, fill `#5A6068`, 20–22px text, 6px `#E10600` right bar.
Build (`apps.js:58-75`): `.wa-apps-bar` is a horizontal pill row
(POS/TYR/DMG/PED/SES text buttons, 10px, radius 4–6px, `blur(6px)`) permanently
visible atop the stack at `right:12px;top:76px` (hud.js then re-pins the stack
left, see P0-3). No edge-hover reveal, no icons, no tooltip, no chevron scroll.
This is the single most recognisable AC element and it is not there.
```css
.wa-apps-bar{position:fixed;right:0;top:0;width:3.3vw;height:100vh;flex-direction:column;
  background:rgba(58,63,68,.94);border:0;border-left:1px solid rgba(225,6,0,.5);
  border-radius:0;backdrop-filter:none;transform:translateX(100%);transition:transform .18s}
body.mouse-right .wa-apps-bar,.wa-apps-bar:hover{transform:none}
.wa-apps-toggle{flex:none;width:2.5vw;height:2.5vw;margin:.7vh auto;border:3px solid #fff;
  border-radius:50%;background:transparent;color:#fff;font-size:0} /* glyph via ::before/SVG */
.wa-apps-toggle:hover,.wa-apps-toggle[aria-pressed="true"]{background:#d9040b}
```

### P0-2. 23 of 28 stock apps missing; 2 of the 5 present are non-stock composites
Build `APP_IDS=['standings','tyres','damage','pedals','session']` (`apps.js:29`),
all visible by default (see P1-1). Full roster audit:

| # | Stock app (size px@1080p) | Build |
|---|---|---|
| A1 | Essentials 330×160, default-on BR | ✗ missing (speedo cluster is ACC-style, not a window) |
| A2 | Tyres 150×140 | ✓ `tyres`, but 252px wide in stack (P1-2) |
| A3 | Gears 250×195 | ✗ (dial inside speedo only; no boost/ERS gauges) |
| A4 | Lap Times 270×120 | ✗ (rows merged into TL timing, P1-3) |
| A5 | Performance Delta 310×75 | ~ separate `deltaBar.js` slot in hud.js, wrong place/size (P1-4) |
| A6 | Realtime 290×240 | ✗ merged into `standings` |
| A7 | Rankings 390×300 | ~ `standings` (one of A6/A7, not both) |
| A8 | Friends Leaderboard 290×195 | ✗ |
| A9 | Track Map 250×215 | ~ minimap slot, wrong corner/size (P1-5) |
| A10 | Pedals/Input Monitor 135×150 | ✓ `pedals`, undersized tracks + non-stock extras (P2-3) |
| A11 | G-Meter 175×175 | ✗ |
| A12 | Pitstop Presets 350×260 | ✗ |
| A13 | Chat 420×215 | ✗ |
| A14 | Help 390×325 | ✗ |
| A15 | Onboard Settings 310×240 | ✗ |
| A16 | Time of Day 230×95 | ✗ |
| B1 | Electronics 195×130 | ~ ABS/TC/DRS lamps inside `pedals` + strip cells; no window/levels |
| B2 | ERS 250×175 | ✗ |
| B3 | Audio 290×215 | ✗ |
| B4 | Image/PP 270×195 | ✗ |
| B5 | Force Feedback 230×110 | ✗ (FFB bar only) |
| B6 | Render Stats 250×195 | ✗ |
| C1–C6 | AI 350×280, Car Physics 310×430, Wings 390×260, Suspension 460×325, Telemetry 420×195, Engineer 350×260 | ✗ all; no `devApps` gate |
| — | `damage`, `session` | non-stock: damage is a Ctrl+Q/J overlay, session/fuel is Essentials+ACC cluster data |

Missing entirely as overlays too: virtual mirror (AC `38,.8,24,10.5` 461×113 /
ACC `33,0,34,12.5` 653×135), F9 bottom strip `0,93.5,100,6.5`, Tab table
`30,18,40,60`, ACC ratings TR `93.5,3,5.5,17`, radar `1,33,11,17`, realtime BL
`1,88,23,11`, MFD `1,58,24,40`, weather, comms stack, flags banner. No keys in
hud.js/apps.js at all: no Ctrl+H, Ctrl+U (4 desktops), F9, F11, F2, Insert, Tab.
Fix is registry-first (stock-apps §Replicate `APPS[]` verbatim), windows
spawned per-app; CSS alone cannot close this — do not fake 28 toolbar buttons.

### P0-3. Left column is a continuous wall; stock left side has gaps
Build stack-up @1080p: timing `left:1vw;top:2.2vh;width:min(19.5vw,372px)`
(19.4%W) and ~27%H tall (pos/lap/delta head + track + Best/Last/Pred/PB/Gap +
neighbours + sectors) → apps tower forced under it
`.ac-apps-slot{left:1vw;top:calc(2.2vh+288px)}` = y28.9%, `width:min(17vw,300px)`
15.6%W, `max-height:calc(100vh-536px)` → minimap BL 184×184. Result: opaque
column x≈1–20.5%, y2.2–98.7% with no break. ACC TL timing is `1,2.5,19,16`
then clear to radar `1,33,11,17` / realtime BL; AC TL realtime `1,2,18,30`,
track map `1,34,14,24`, tyres BL — movable, mostly off. Also note the fight:
apps.js positions `.wa-apps{position:fixed;right:12px;top:76px;width:252px}`
(13.1%W, x86.3%) and hud.js overrides to left — standalone vs in-HUD placement
disagree; pick one owner.
```css
.ac-timing{top:2.5vh;left:1.04vw;width:19vw;max-height:16vh;overflow:hidden}
.ac-apps-slot{left:1.04vw;top:auto;bottom:1.39vh;width:23vw} /* ACC realtime BL anchor */
.ac-hud .ac-apps-slot>*{left:auto;top:auto;width:100%;min-width:0;max-height:11vh}
```

### P0-4. BR cluster: too narrow for ACC, too big for AC, tyres missing from it
Build `.ac-speedo{right:0;bottom:0;width:min(30vw,480px);min-width:352px}` =
25%W × ~28%H (LEDs 10 + dial 196 + steer + 3×28 strip ≈ 300px), flush to both
edges (no safezone: stock inset 20/15px = 1.04vw/1.39vh). ACC cluster is
`60,68,39,31` (749×335) because it contains tyres sub-block `66,74,12,24` +
fuel `79,80,7,16`; build has no tyre blocks in cluster (tyres app is in left
tower) and fuel block is 88px=4.6%W vs 7%W, plus a non-stock `Dmg:` bar.
AC Essentials is `76,76,20,21` (384×227), Gears `84,70,13,27` — build exceeds
both. Gear `clamp(88px,11vh,124px)`→119px ✓ (stock 110–130), speed
`clamp(38px,4.6vh,52px)`→50px ✓ (48), but unit 15px vs 20, RPM numeral 19 vs 24.
```css
.ac-speedo{right:1.04vw;bottom:1.39vh;width:39vw;min-width:0} /* ACC mode */
.ac-fuel-block{width:7vw}.ac-speed-unit{font-size:20px}.ac-rpm-num{font-size:24px}
/* AC mode instead: .ac-speedo{left:76vw;top:76vh;right:auto;bottom:auto;width:20vw;height:21vh} */
```

### P1-1. Default visibility inverted
Stock first-run: Essentials only (+F9 strip in race); everything else opt-in
via app bar — "that emptiness is the stock feel". Build: `visible[id]` defaults
true for all 5 apps (`apps.js:370-377`) plus timing, session, delta, minimap,
speedo, hint all on. Fresh load is maximally cluttered vs stock-minimal.
```js
// apps.js default: visible = {essentials:true} only; others false until bar toggle.
// hud.js: delta/minimap/apps slots hidden until toggled; hint auto-fade to 0, not .22.
```

### P1-2. One fixed stack width vs per-app window sizes; no drag/pin/resize per app
All apps forced 252px (13.1%W; 300px/15.6% in HUD slot) vs stock widths
135–460px: Tyres 252 vs 150 (+68%), Pedals 252 vs 135 (+87%), Rankings 252 vs
390 (−35%). Windows are not individually movable: one grip drags the whole
stack; header click collapses (chevron ▾) instead of stock chrome — AC-logo
close top-left, title, **red pin 40×40 `#D9040B` top-right**, drag by header,
edge resize, per-desktop persistence. Build header: 11px uppercase ls.14em,
padding 5×8 (≈25px tall), 9px red square ::before, no pin/close. Recon conflict
on header: layout-deep 40px/22px title vs stock-apps ~11–13px title — build
matches stock-apps; if layout-deep crop is authoritative, header is 15px short.
```css
.wa-app{border-radius:0;backdrop-filter:none} /* stock radius 0–4, no blur */
.wa-app-head{height:40px;padding:0 8px;font-size:22px;letter-spacing:0;text-transform:none}
.wa-app-head::before{width:34px;height:34px;background:transparent} /* AC logo = close */
.wa-app[data-app="tyres"]{width:150px}.wa-app[data-app="pedals"]{width:135px}
.wa-app[data-app="standings"]{width:390px} /* + position:absolute per window, pin btn 40×40 #d9040b */
```

### P1-3. Timing block: right anchor, wrong height, invented rows, small type
Anchor/width ✓ (`1,2.2,19.4` vs ACC `1,2.5,19,16`). But content adds track
name, mode tag, PB row, Gap row, neighbours, sector dots → ~27%H vs 16%H.
Fonts @1080p: current lap 31px vs ACC 44 bold; delta chip 21 vs 26; Best/Last/
Pred 17 vs ~20; labels 10px ls.18em vs 15px caps; pos chip min-58px, pos 31px
vs chip 34×34 (build chip is taller/wider, pos+total+label stacked). Skew:
`clip-path` 10px over ~50px chip ≈11° vs ACC −18° (strip rows 11px/26px ≈23°,
overshot the other way; only LEDs `skewX(-18deg)` are exact).
```css
.ac-time-row.ac-current .ac-val{font-size:44px}.ac-delta-chip .ac-delta-val{font-size:26px}
.ac-time-row .ac-val{font-size:20px}.ac-label{font-size:15px}
.ac-chip,.ac-pos-chip,.ac-lap-block,.ac-delta-chip{clip-path:polygon(16px 0,100% 0,calc(100% - 16px) 100%,0 100%)}
.ac-strip-row{clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%)}
/* drop .ac-track-name/.ac-mode-tag/PB/Gap/neighbours from TL; sectors -> delta app */
```

### P1-4. Delta + session collide with (absent) mirror zone; both undersized
Session pill: centred ✓, `rgba(0,0,0,.85)` ✓, green `#00C853` dividers ✓, but
17px font, ~37px tall (3.4%H), auto width vs ACC `40,0,20,4.6` (384×50, 26px).
Delta slot `top:52px` (4.8%H) `min-width:240px` (12.5%W) sits where the mirror
bottom/session pill belong; AC delta spawn is `39,16,22,15`, stock window
310×75, delta numeral 40px bold, predicted lap 28px. Fallback delta is
280×~50px. Centre-top is occupied by the wrong widget at the wrong size.
```css
.ac-session{width:20vw;height:4.6vh;font-size:26px;padding:0;justify-content:center}
.ac-delta-slot{top:16vh;min-width:22vw}.ac-fallback-delta{width:310px}
```

### P1-5. Minimap in wrong corner at wrong size; player dot wrong colour
Build BL `left:14px;bottom:14px;184×184` (0.7,81.3,9.6,17) — exactly where ACC
realtime BL and AC tyres BL live. AC track map spawn `1,34,14,24` (window
250×215); ACC track map `84,52,14,24`. Fallback canvas: outline `#E8EDF2`
2.5px ✓-ish (stock white 3px), player dot `#FFD23E` yellow vs stock red/white,
opponents `#9FC3E8` blue vs white/grey, panel `rgba(10,14,20,.55)` radius 6
vs black .45 square.
```css
.ac-minimap-slot{left:1vw;top:34vh;bottom:auto;width:14vw;height:24vh}
.ac-fallback-map{border-radius:0;background:rgba(0,0,0,.45)} /* dot: player #e10600, others #fff */
```

### P1-6. Pedal/electronics strip: geometry close, type and cells wrong
Rows min-height 26px ✓ (2.4%H), fill opacity .55 ✓, chip `rgba(0,0,0,.68)` ✓,
MAP yellow `#FFD400` ✓. But strip width ≈414px=21.6%W at x≈75% vs ACC
`80.5,91,18.5,8`; row font 15px vs 20, label 11px vs 20 (label is a build
invention — ACC label is the row text at 20px); MAP is an assist pill in row 3,
not a strip cell; `FF` cell and lights/wipers/ignition icons missing; fills are
gradients (`#159947→#2EE66B`, `#A1120C→#FF4B42`) vs flat tints
green `#00C853`/red `#E10600`/clutch `#5B7FFF`@.55. Non-stock steering bar
(`.ac-steer`, blue-ring dot) sits between dial and strip — neither stock game
has it in the cluster.
```css
.ac-strip{margin-left:auto;width:18.5vw}.ac-strip-row{font-size:20px}
.ac-strip-label{font-size:20px;width:auto;text-transform:none;letter-spacing:0}
.ac-throttle-fill{background:#00c853}.ac-brake-fill{background:#e10600}
.ac-clutch-fill{background:#5b7fff}.ac-steer{display:none} /* or behind toggle */
```

### P2-1. Colour drift (exact hex deltas)
Correct already: chip `rgba(0,0,0,.72)`, red `#E10600`, delta green `#00E676`,
MAP/P1 `#FFD400`, session divider `#00C853`, apps label `#9AA3AD`, apps red.
Wrong: delta-bad `#FF2A20`→`#FF1744`; best purple `#C04DFF`→`#B388FF`
(apps `#B26BFF` also off); PB green `#2EE66B`→`#2ECC71`; player row/chip blue
`#1668DC`/`rgba(22,104,220,.5)`→`#2E7CF6`; pos chip blue in tower vs ACC white
chip/black text (gold P1 ✓); apps green `#00C533`→`#2ECC71`; tyre cold
`#2456E6`→`#2456C8` (layout) — minor; HUD text `#F2F2F2`→`#FFFFFF`, label
`#9AA7B4`→`#9AA3AD`; panel gradient `rgba(10,14,20,.72→.58)`+`blur(3px)`+
radius 5px+shadow vs flat `rgba(16,20,24,.78)` (AC) / `rgba(20,24,31,.80)`
(stock-apps `#14181FCC`), radius 0–4, no blur; apps panel `rgba(16,20,24,.80)`
is 4/255 dark vs `#14181FCC`; warning header/body 14/21px vs 20/40, centre
block `top:21%` vs warning `43.5,15,13,15`; toast/hint radius 5/20px pills and
gear-pop/LED-flash animations vs stock square, no transitions. ui.css tokens:
`--ac-hud-panel:rgba(11,14,18,.70)` too transparent (→.78), `--ac-red:#C4000B`
is launcher red and must not leak into HUD (HUD red `#E10600`; ui.css
`--ac-hud-red:#FF1744` is ACC delta red, a third red — name them apart).
```css
:root{--ac-hud-panel:rgba(16,20,24,.78);--ac-hud-red:#e10600;--ac-delta-red:#ff1744}
.ac-panel{background:rgba(16,20,24,.78);border-radius:0;backdrop-filter:none;box-shadow:none}
.ac-bad{color:#ff1744!important}.ac-time-row.ac-best .ac-val{color:#b388ff}
.ac-time-row.ac-pb .ac-val{color:#2ecc71}.ac-hud{color:#fff}.ac-label{color:#9aa3ad}
.ac-hud .ac-apps-slot .wa-pos{background:#fff;color:#000}
.ac-hud .ac-apps-slot .wa-row.wa-player{background:rgba(46,124,246,.5)}
.ac-warning header{font-size:20px}.ac-warning .ac-warn-body{font-size:40px}
.ac-toast,.ac-hint{border-radius:0}
```

### P2-2. Typography: three stacks, italic condensed, fixed px (no HUD scale)
hud.js: `"Barlow Condensed","Arial Narrow",…` (Barlow never loaded — silently
falls back); apps.js: `"Arial Narrow","Segoe UI Condensed",…`; ui.css:
`--ac-font:"Segoe UI","Frutiger",…`, `--ac-font-cond:"Arial Narrow",…` with
`.ac-hud-value{font-style:italic;font-weight:800}` 30px/56px XL. Stock AC =
humanist sans, regular labels/bold numerals, not italic; ACC = condensed bold,
caps micro-labels, not italic. Build italicises pos/lap/gear-adjacent numerals
(`.ac-pos-big,.ac-lap-big` italic) — reads as generic racing game, not AC/ACC.
No `--hud-scale`/safezone tokens anywhere; sizes are fixed px, so at 720p the
HUD is relatively 1.5× stock and at 4K 0.5× (stock AC apps are fixed-px too,
but ACC `overallHUDScale`+safezones are the documented default paradigm;
build's vw/vh anchors with px type is the worst mix — anchors move, type doesn't).
App body type 12px base / rows 21px vs stock rows 20–22px font; tyre temp 16px
vs 20, psi sub 10px vs 18.
```css
:root{--hud-scale:1;--safe-x:1.04vw;--safe-y:1.39vh;
  --ac-font-cond:"Arial Narrow","Roboto Condensed","Segoe UI",sans-serif}
.ac-hud{font-family:var(--ac-font-cond)} .wa-apps{font-family:var(--ac-font-cond);font-size:20px}
.ac-pos-big,.ac-lap-big,.ac-hud-value{font-style:normal}
.wa-row{min-height:26px}.wa-tyre .wa-temp{font-size:20px}.wa-tyre .wa-sub{font-size:18px}
```

### P2-3. Pedals app + standings details
Pedals: order clutch/brake/throttle/FFB ✓, FFB grey→red clip ✓, but tracks
64px tall × ≤30px wide vs stock ~105×34 in 135×150 window; % numerals and
labels shown (stock: no numerals); ABS/TC/DRS/HB lamps + steering wheel glyph
are Electronics/community additions inside the wrong window. Standings: rows
21px/12px font vs 20–22px; zebra .05–.07 ✓-ish; gap orange `#FF8C1A` plausible
(recon: "orange gaps", no hex); INT+GAP/BEST columns are ACC-tower, not AC
Rankings (pos/name/car/best/last/gap/laps) nor Realtime (relative, you centred).
```css
.wa-track{height:105px;max-width:34px}.wa-pedal .wa-val{display:none}
.wa-app[data-app="pedals"]{width:135px} /* lamps/wheel -> electronics app B1 */
```

### P2-4. Centre discipline + hint bar
Steady state should keep centre 40%×40% clear. Build: delta at y4.8% centre,
session pill centre-top (✓ ACC), centre block top21% (lights/toast/warning —
warning should be y15%), bottom-centre hint pill `bottom:14px` radius 20px
permanently over the F9-strip/comms zone, fading only to opacity .22. Touch
slot inset 0 is fine (coarse pointers only).
```css
.ac-centre{top:15vh}.ac-hint{bottom:7.5vh;border-radius:0}.ac-hint.ac-faded{opacity:0}
```

## What already matches (keep)
ACC anchors for timing TL / session TC / cluster BR; chip `rgba(0,0,0,.72)`;
gear 119px & speed 50px @1080p; strip row 26px, fill .55, MAP `#FFD400`;
LED skew −18°; delta sign convention (negative=green); P1 gold chip; pedal
order + FFB clip red; tabular numerals; square corners in ui.css tokens
(hud.js/apps.js radius 5–6px undermines it — P2-1).

## Fix order for build:
1. Registry + app bar: implement 28-app registry (stock-apps `APPS[]`), right-edge hover bar (P0-1 CSS), per-window drag/pin/close/resize, Ctrl+H/Ctrl+U/F9/F11; default visible = Essentials only (P1-1). Tier C behind `devApps`.
2. Kill the left wall: timing capped 19×16% with invented rows removed, tower → realtime BL anchor, minimap → `1,34,14,24` (P0-3, P1-3, P1-5).
3. Mirror + session + delta: add virtual mirror `33,0,34,12.5` (ACC) / `38,.8,24,10.5` (AC), session 20×4.6% 26px, delta to `39,16,22,15` (P1-4).
4. Cluster to ACC spec: 39×31% inside safezone, tyre blocks + 7% fuel inside it, strip 18.5%W/20px/flat tints/MAP+FF cells, steer bar behind toggle (P0-4, P1-6).
5. Per-app window sizes + chrome: widths from roster table, header 40px, pin 40×40 `#D9040B`, radius 0, no blur (P1-2, P2-3).
6. Tokens/type pass: hex corrections (P2-1), one condensed stack, no italic numerals, `--hud-scale`/`--safe-x/y`, label/row sizes to 15/20px (P2-2).
7. QA: add HUD baseline shot at 1920×1080 (fresh load + app bar hover + F9/F11 states) to `qa/reviewers/`; current harness/menu PNG cannot catch any of the above.
