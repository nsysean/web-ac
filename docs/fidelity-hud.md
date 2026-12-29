# WEB-AC Wave 2 W2-9d — HUD fidelity audit

Audit only; no code changed. Snapshot **2026-12-29 18:23 UTC** (files were being
edited concurrently during the audit; line counts at snapshot: `hud.js` 988,
`apps.js` 1362, `minimap.js` 658, `deltaBar.js` 653 — re-check before acting on
any single line reference).

**Scope read:** all 10 `recon/hud/*.md` deep files; screenshots viewed:
`hud-layout-deep-acc-full-diagram`, `hud-layout-deep-ac-appbar`, `speedo-acc-hud`,
`standings-myhud-full-standings`, `delta-deep-deltabar-4`, `minimap-met-map`,
`hud-layout-deep-ac-pedals-app`, `flags-deep-met-flags` (of 78 in
`recon/images/hud/`). Code read read-only: `src/ui/hud.js`, `apps.js`,
`minimap.js`, `deltaBar.js`. Nothing outside those four files was audited, so
"missing" below means *missing from these four files* — a feature may exist
elsewhere (engine, input, menus) but is not reachable from the HUD layer.

**Benchmark:** recon's own synthesis, not vanilla alone —
`default-hud-layout-deep.md` "Replicate": *default = ACC anchored layout +
AC app-bar mode as the customisation layer*, positions ±1% of its table;
`stock-apps-deep.md`: 28-app registry + right-edge bar; `delta-lap-apps-deep.md`:
Sidekick strip default / DeltaBar alternate, pacing-coloured bar;
`standings-position-gaps.md`: tower **and** relative as two widgets;
`tyres-damage-fuel-deep.md`: ACC tyre widget in the BR cluster.
Where the code matches vanilla AC but not that synthesis, it is marked
**partial**, not matched. All % below are % of 1920×1080, `x,y,w,h` top-left
origin, px at 1080p in parentheses. Recon hex/% are screenshot estimates
unless documented; treat ±1% / a few hex units as noise, everything ranked
below is well outside that.

## Verdict in one paragraph

The **ACC half is close**: TL slanted timing chips, TC session pill, BR
gear/speed/RPM-arc/LED cluster with slanted pedal strip and yellow MAP cell,
orange 3-decimal gaps, blue/gold position chips, normalised tyre colours and
the delta sign/scale conventions are all recognisably right and several values
are exact. The **AC half is essentially absent**: there is no right-edge app
bar, no movable/pinnable/resizable app windows, no desktops, no persistence,
no F9 strip, no virtual mirror, no flag/penalty/pit-menu/MFD/ERS layer, and
only 5 of 28 stock apps — so as an "exact clone" it currently reads as a good
ACC-style fixed HUD with an AC-flavoured standings tower bolted on the left.
Second-order problem: several fidelity features that *were* built
(delta invalid/out-lap/reference opts, minimap yellow sectors/heading/class
colours, priority toasts) are **not wired** by `hud.js`, so they never appear.

---

## 1. Matched (positions / sizes / colours / behaviour)

### 1.1 Layout anchors vs ACC table (`default-hud-layout-deep` §2)

| Element | Recon target | Code | Verdict |
|---|---|---|---|
| Timing TL | `1.0,2.5,19,16` (19,27,365,173) | `left:1vw;top:2.2vh;width:min(19.5vw,372px)` (`hud.js:57`) → x 1.0, y 2.2, w 19.4 | x/w exact, y 3px high; **height ≈21% (~230px)** — see gap G6 |
| Session pill TC | `40,0,20,4.6` (768,0,384,50), black .85, green dividers, pointed bottom centre | `top:0;left:50%`, `rgba(0,0,0,.85)`, clip-path centre notch, `<b>\|</b>` in `#00c853` (`hud.js:63-66`) | Shape/colour exact; width auto (~15% typ.) not 20%, font 17px vs 26px, content `elapsed \| mode \| Lap n` vs `24:23 \| QUALIFYING \| 3:00 PM` (no time-of-day) |
| Speedo cluster BR | whole `60,68,39,31`; speedo sub ≈`78,72,22,28`; gear centre ≈`88,82` | `right:0;bottom:0;width:min(30vw,480px)` (`hud.js:142`) → w 25%, h ≈29% (~316px) | Width between speedo-sub and whole-cluster (tyres missing, G5); flush to corner vs safezone 20/15px |
| Delta bar width | DeltaBar pill 24.5% W (470px); AC delta app 22% (422px) | `width:min(420px,72vw)` (`deltaBar.js:96`) = 21.9% | Exact vs AC app; position/form wrong (G3) |
| Standings tower | left column, blue chip ~34px, gold P1, zebra `rgba(10,14,20,.55–.8)`, orange INT/GAP 3dp | mounted `left:1vw;top:calc(2.2vh + 288px)` = y 28.9% (312px), `width:min(17vw,300px)` = 15.6% (`hud.js:127-131`); chip 26px `#2e7cf6`, P1 `#ffd21f`, zebra, gap `#ff8c1a` 3dp (`apps.js:58,101-116`) | Anchor/width ≈ Realtime app (290px); chip 8px narrow; rows too short (G7) |
| Centre clear | centre 40%×40% clear in steady state | delta at top 52px, centre stack only on events | Matched in steady state (hint pill excepted, G12) |

### 1.2 Speedo cluster (`speedometer-gear-rpm` §2/§5, screenshot `speedo-acc-hud`)

- Gear `clamp(88px,11vh,124px)` = 119px @1080p = 11.0% H, white, `1.15ch`
  fixed cell, centred in dial — target 100–130px / 9–11% H. **Exact.**
- Speed `clamp(38px,4.6vh,52px)` = 50px, right of gear, unit above value —
  target ≈48px / 4.5% H. **Exact**; unit 15px vs 20px, RPM numeric 19px vs
  24px, fuel text 14px vs 20px (all ~25% small, G6).
- RPM arc: 220° sweep, track `rgba(255,255,255,.28)`, white fill → `#ff1744`
  at ≥95% of shift, blink at ≥100% — target ~200°, track white 25–35%,
  white→red. Sweep 20° wide, stroke 11px vs ~6.5px (0.6% H) — visibly
  heavier ring than ACC crop.
- Shift LEDs: 15, 5×`#00e676` → 5×`#ff1744` → 5×`#2979ff`, unlit `#262a30`,
  first lit at 70% of shift point, +1 per 2% (15th at 98%), all-blue 8Hz
  flash + blue gear at ≥99%, skew −18° (`hud.js:704-715`). **Exact** vs
  recon replicate spec. No 1.5% falling-edge hysteresis.
- Gear pop: scale 1.14 / 0.16s, red upshift, white downshift; amber `R`;
  blue at optimum — MET convention, matched. (`N` white, never blank.)
- Pedal strip: 3 slanted rows, `rgba(0,0,0,.68)`, min-height 26px
  (target 26px / 2.4% H), fill sweeps behind label at opacity .55
  (target ≈.55), `Throttle/TC`, `Brake/ABS+BB`, `CL/MAP` order, MAP cell
  `#ffd400` black text, TC/ABS cells amber-highlight while intervening
  (`hud.js:196-214`, strip-fill/clutch added in current snapshot).
  **This is the single most faithful element.** Deltas: strip starts at
  margin-left 44px inside a 480px cluster → rows ≈392px wide vs target
  355px (18.5% W); `FF` cell and lights/wipers icons absent; BB sits on the
  brake row (correct) but renders empty string when unknown, shifting layout.
- Backing: feathered gradient + slanted clip, no hard box — matches ACC
  "no hard box" and the crop. Fuel block left of gear with `Fuel:/Laps:/
  Fuel/Lap:` stacked — field set matched; values/units partly wrong (G4).
- mph/km/h from settings, digits never tweened, tabular numerals,
  Barlow Condensed stack — matched.

### 1.3 Timing / position (`standings-position-gaps`, `lap-timing-sectors-delta`)

- Slanted chips `rgba(0,0,0,.72)` clip-path parallelogram, white pos chip
  black text, gold `#ffd400` P1 — ACC diagram + MyHud shot. (Standings tower
  chips are blue/gold — also correct per MyHud; the two chip colours
  coexisting is faithful, not a bug.)
- Current lap largest, `M:SS.mmm`, `--:--.---` placeholder, invalid = red
  current + red `INVALID` tag; Best purple `#c04dff`, PB green `#2ee66b`,
  Last pale; PRED = best + delta; delta chip green-negative/red-positive,
  white within ±20ms. Field set ≈ ACC BEST/LAST/PRED + PB.
- Gap `+S.mmm` orange, leader `—`, never `+0.000` for leader; position
  gain/loss pulse on chip; sector count dynamic 1–9 (track-defined count
  is the AC Sectors behaviour).
- Standings behaviour (`apps.js` current): INT **and** GAP columns in race,
  BEST (purple fastest) + GAP in quali/practice, class chips
  (P1 purple/P2 green/GT3 orange/TCR pink/CUP cyan, unknown grey),
  `PIT` yellow / `PEN` red / `RET` grey tags, player row blue + `›`,
  lap-down `+n laps`, dimmed pit/retired/lapped rows, top-3 pinned with
  `···` separator when player is deep, ▲▼ badges suppressed until lap 2.
  This is a faithful MyHud/SubStanding tower *semantically*.

### 1.4 Delta (`delta-lap-apps-deep` §0/§5)

- Sign: negative = faster = green extending **right**, positive = red
  extending **left**; ±1.0s full scale, number unclamped; white inside
  ±30ms; numeric colour gradient saturating at ±0.5s; reference labelled
  (`Delta · Best`); hidden when no reference; tau≈90ms smoothing, snap on
  >0.75s discontinuity; invalid greys + tag; out-lap hides. All matched
  *inside `deltaBar.js`* — but see G2: `hud.js` never passes the opts.
- Toasts module: max 3 visible, priority queue (error/best > warn >
  success > info), dedupe-refresh, purple session-best — close to recon
  notices model. Also unwired (G2).

### 1.5 Apps internals (`stock-apps-deep`, `tyres-damage-fuel-deep`)

- Palette now canonical: panel `rgba(16,20,24,.80)` = `#101418CC`, title
  `#1C2129CC`, label `#9aa3ad`, red `#e10600`, yellow `#ffd21f`,
  blue `#2e7cf6`, purple `#b26bff` (`apps.js:44-56`). Condensed stack,
  tabular numerals, radius 6px.
- Tyres: colour normalised to compound ideal (blue <98%, teal, green
  `#00c533` at 100%, yellow/orange/red >101.4/102/103%), composite
  `0.75·core + 0.25·mean(I,M,O)`, 3 tread bars with surface→core→surface
  gradient, middle bar grows/shrinks with pressure error, inboard brake
  bar (blue→green→yellow→red, peak ~400°C), psi coloured by pressure
  ratio (blue <95% / green / red >105%), compound label between axles.
  Colour engine is faithful; geometry/chrome is not ACC (G5).
- Pedals app: vertical bars in stock order **clutch, brake, throttle,
  FFB**, bottom-up fill, blue/red/green/grey, FFB red at ≥98% clipping,
  ABS/TC lamps yellow only while intervening, DRS lamp hidden until data
  exists ("absent hardware = absent UI"). Order/colours exact vs
  `hud-layout-deep-ac-pedals-app` crop; size/numerals off (G8).
- Damage: top-down silhouette, 13 zones (wings/nose/sides/cockpit/engine/
  gearbox/suspension), pale `#d8dce2` → yellow → orange → red thresholds,
  worst-zone label. Zone set matched; presentation (always-on app vs
  Ctrl+Q pop) is not (G1/G8).
- Session/fuel: measured consumption over completed laps (rolling 5),
  `--` until one lap done, laps-left **floored**, amber <3 / red blink <1,
  top-up-to-finish `+X.X l` / `OK`, time-left beats elapsed. Matched —
  in `apps.js`; the BR cluster fuel block contradicts it (G4).

### 1.6 Minimap (`minimap-flags-penalties-pit` §2, `minimap-met-map`)

- North-up fixed orientation, whole-circuit outline fitted with padding,
  aspect preserved, derived from spline control points; panel
  `rgba(10,12,16,.55)` (target black 45–60%); chequered S/F band
  perpendicular to travel; sector ticks; yellow-sector arc tint
  `rgba(255,212,0,.85)`; leader white dot, opponents `#c9ccd1`, class
  colour passthrough; player dot on top, larger (r5 vs r3), `#e10600`
  with white ring + halo; heading tick when supplied; off-track dots
  pinned to panel edge. Player-red is the vanilla convention (recon
  replicate prefers mod blue+pulse — partial, either is defensible if
  consistent; it is not consistent with the blue player row/chips).

---

## 2. Gaps, ranked

### G1 — P0: The AC paradigm is missing entirely (app bar / movable apps / keys / mirror / F9)

Recon's core finding is two paradigms; only one is built. In the four files
there is **no**: right-edge hover app bar (63px, circular white line-icons,
red chevron header, tooltip with 6px red right edge — `hud-layout-deep-ac-appbar`
crop), per-app drag/resize/pin/close, 4 virtual desktops (Ctrl+U), Ctrl+H
hide-all, F9 bottom leaderboard strip (`0,93.5,100,6.5`, cycles
leader/nearest/alt/off), Tab hold table, F11 virtual mirror
(`38,0.8,24,10.5` AC / `33,0,34,12.5` ACC), F2 HUD pages, Insert MFD,
per-widget visibility/scale/opacity, safezone margins, or any persistence
(no `localStorage` in any of the four files). Registry is 5 apps
(standings/tyres/damage/pedals/session) of 28 stock; missing Essentials,
Gears, Lap Times, Performance Delta, Realtime, Rankings, Track Map (as app),
Pitstop Presets, Chat, Help, Onboard, Time of Day, Electronics, ERS, Audio,
Image, FFB, Render Stats + 6 dev apps. What exists instead: an always-visible
horizontal text toolbar (`POS TYR DMG PED SES`, grip `⠿`) on top of a single
stack that drags as one unit, collapse-on-header-click (invented), no pin,
no resize, no close. Default-visible is standings-only when mounted by
`hud.js` (good, ≈ stock emptiness) but all five when `createApps()` is used
standalone. **Fix shape:** right-edge bar 3.3vw/full-height, translateX(100%)
→ hover reveal, icon discs Ø48px/56px pitch, tooltip left with red edge;
apps as free windows `{x,y,w,h,pinned,desktop,visible}` persisted per
desktop; Ctrl+H/Ctrl+U/F9/F11/F2/Insert semantics per
`default-hud-layout-deep` §5. Until then, do not claim AC-app fidelity.

### G2 — P0: Built fidelity features are not wired by `hud.js`

- `deltaBar.update(deltaMs)` called with no opts (`hud.js` render): invalid
  grey/tag, out-lap hide and reference label can never trigger; reference
  always reads "Best" even if the trace is PB/session/optimal, and there is
  no click-to-cycle reference (DeltaBar 6 modes / AC Sectors PB/Theoric/
  Session/Sector), no `*` partial / orange fallback label, no predicted-lap
  on the bar.
- `minimap.update(positions)` with no opts and positions rebuilt as
  `{x,z,isPlayer}` only: yellow sectors, heading tick, leader flag and class
  colours are all dropped on the floor even if the game supplies them.
- `createToasts()` never imported; `hud.js` has its own single toast
  (3.4s, regex-typed) in the centre stack — two competing notice systems,
  the better one dead. No priority resolver, no pinned penalty, no queue.
- Apps drag clamp assumes right-anchored stack (`offsetX ∈ [-(w-280),0]`),
  but `hud.js` re-anchors it left via CSS override while `position:fixed`
  remains — dragging right is impossible and the grip fights the override.
  Standalone vs mounted appearance also diverges (width 252 vs 300,
  font stack, player-row styling patched by `hud.js` selectors).

### G3 — P0: Delta bar semantics + placement + form

- **Colour = cumulative, not pacing.** Recon is emphatic (all three delta
  files): number is cumulative, bar colour/direction is instantaneous
  gaining/losing (`d(delta)/dt`, ~0.5–1s window), and the two routinely
  disagree. Code colours fill and number by the same cumulative sign, so
  "+3.57 but gaining" reads all-red. No pacing input exists in the API.
- **Placement:** top-centre at `top:52px` (y 4.8%), directly under the
  session pill — that is ACC race-info/flag-banner territory (`38,14,24,8`)
  and collides with any future mirror (mirror bottom = 12.5% H). Recon
  placements: AC Performance Delta `39,16,22,15` below mirror; Sidekick
  bottom-centre strip; DeltaBar wherever dragged. Current spot is none of
  them and will fight G1's mirror/flags.
- **Form:** dark slanted panel 420×~68px with header row + scale labels
  `+1.0 +0.5 0 -0.5 -1.0`, track 12px on `rgba(255,255,255,.07)`, number
  24px italic top-right, 3dp + `s`. DeltaBar original: grey `#b8b8b8`
  fully-rounded pill 470×28px, no labels/scale, signed 2dp pill riding the
  fill end below centre (`delta-deep-deltabar-4`). Sidekick: delta inside
  bottom strip with pacing bar under the number. Current design is a
  reasonable hybrid but matches neither reference; scale labels in
  particular are invented chrome. Also duplicated: delta appears in the
  timing chip (21px) **and** the bar — ACC has it once, in timing.
- Fallback delta (module-missing path) saturates at ±2s, not ±1s, and has
  no label/invalid state — inconsistent with the real bar.

### G4 — P0: Fabricated / proxy data presented as real

Recon rule throughout: placeholder `--`/`—`, never fake precision. Code
invents: tyre temps from slip/load proxy when no temps reported, corner
spread ±3°C around a scalar, pressures from `ideal + (temp-ideal)*0.02 +
stagger`, brake temps from pedal input, FFB from lateral g, damage zone
distribution from a scalar (front 100%, sides 55%, …), session defaults
`Clear`/`Day` with weather icons, fuel capacity default 55L. In the BR
cluster, `Laps:` falls back to *race laps remaining* (integer) when no
consumption estimate exists, then switches to estimated laps-left with
1 decimal — same label, two meanings, and ACC floors it; `Fuel/Lap:` shows
`%` of tank, not litres. Either label proxies as estimates or show `--`;
as-is a driver cannot tell measured from made-up, which is exactly the
failure mode recon warns against for gaps/delta.

### G5 — P1: BR cluster composition — tyres absent, damage/fuel-bar invented

ACC cluster is tyres+brakes | fuel | gear/speed | strip (screenshot
`speedo-acc-hud`: green 3-bar tyres, `DRY 1`, psi outside, pump icon).
Code cluster is fuel+dmg bars | gear | speed | strip; the tyre widget lives
in the (default-hidden) apps stack on the opposite side of the screen, in a
panel with °C numbers, life % and wear bars — ACC shows none of those
(psi only, transparent, 200×289px = `10.4×26.8%`, tread bars 21×67).
Apps tyre geometry: each corner ≈114px wide box, tread bars 34px tall,
whole widget ≈252×260px incl. chrome — roughly half ACC bar height.
Damage % + bar in the fuel block has no ACC counterpart (damage is a
separate pop-in). No brake-disc bars in cluster, no compound/set label,
no fuel pump icon, `Fuel: 62.9l` format only when litres+capacity both
known (else `%`). Steering dot bar between cluster and strip is a
community extra, not stock ACC/AC.

### G6 — P1: Type scale ~25–30% small; timing block too tall

Labels 10px (target 15px ACC / 11–13px AC), current lap 31px (44px),
delta chip 21px (26px), time rows 17px, neighbours 11px, sector chips
10px, fuel 14px (20px), RPM 19px (24px), unit 15px (20px), session pill
17px (26px), standings rows min-height 21px at 12px font (tower 26–30px
rows, ACC realtime 22px rows), app headers 11px (AC chrome header 40px
tall, title 22px, pin 40×40 red square). Timing block ≈230px tall (21% H)
vs ACC 173px (16%) because it stacks lap/mode/track-name/Best/Last/Pred/
PB/Gap/neighbours/sectors under the main chips — field count is MyHud-like,
height is not. Sub-chip is offset 26px right, narrowing rows. Net effect:
more, smaller text than either reference; glanceability at 1080p will read
"web dashboard", not ACC.

### G7 — P1: No relative widget; tower columns incomplete

Recon: two widgets, never conflated. Code has classification tower only;
"relative" is two neighbour names (no gaps, no 1-decimal relative gaps,
no player-centred 4-ahead/3-behind, no lapped/pit mixing, no sign
convention label). Tower lacks car model, car number chip, tyre compound,
pit count, laps column, total time (MyHud full table) and is capped at
16 rows with scroll (`overflow-y:auto`, hidden scrollbar) rather than
windowed around the player except in the deep-field case. Width 300px
cannot hold INT+GAP+class+tags+name without truncating names — screenshot
tower is near-full-width for a reason. Gap engine (micro-sector /
crossing interpolation, ~0.4s smoothing, `~` estimates) is out of scope
for these files but the display has no estimated/no-data state beyond `—`.

### G8 — P1: Flags / penalties / pit / ERS / DRS layer missing or generic

No flag banner at all (yellow/blue/white/B-W diagonal/black/meatball/
chequered/green, priority red > black/meatball > chequered > yellow >
blue > white > green, sector suffix, map-arc link — cf.
`flags-deep-met-flags` full-bleed blue banner). Penalty handling is one
generic `WARNING` box (min-width 230px, header 14px, body 21px) in the
centre stack at top 21% vs ACC warning `43.5,15,13,15` with 20px header /
40px body (`50 KM/H / ENABLE PIT LIMITER`); it shows raw penalty text or
"Pit limiter" with no speed vs limit, no slow-down timer, no
track-limits count `n/3`, no pinned drive-through with laps-to-serve,
and is suppressed by wrong-way. No quick pit menu (presets/add-litres/
compound/pressures/repair rows), no MFD pages, no ERS SoC/allowance bars
or profile names, no DRS available/open chip in cluster (only a lamp in
the hidden pedals app), no pit-limiter strip, no `PIT` state in cluster.
Start lights: housing ≈330px wide, lamps Ø46px — size matched — but at
top 21% (target y 10–16%), sequence derived from a countdown number
(`6-ceil(countdown)`) with no random hold, and "go" is all-green + `GO!`
for 1.5s where vanilla AC is lights-out (green is a mod/ACC variant);
housing should hide ~1s after go. Wrong-way is faithful in spirit
(red, flashing ~1.8Hz) but text is `! Wrong Way !` title-case italic.

### G9 — P1: Sector / best semantics

Sector chips colour by *progress* (current yellow, done green) not by
*performance* (purple session-best > green PB > yellow slower > grey
pending, orange invalid); no sector times, no Last/Best/Tgt rows, no
micro-sector strip, no theoretical best. "Best" is always purple even if
it is not the session fastest; PB always green even if beaten. Invalid
lap: current reddens + tag + toast, but delta does not freeze/grey in the
timing chip (bar would, if wired), no next-lap-invalid, no 5s end-of-lap
splash, no dominant-event takeover. Reference trace engine, PB persistence
per car+track, stint reset — not in these files; display assumes a single
unlabelled `deltaMs`.

### G10 — P1: Scaling, safezones, responsiveness

No `--hud-scale` (ACC 0.75–1.25, grow from anchor corners), no safezone
insets (default 20/15px; code uses 1vw/2.2vh TL but 0/0 BR, 14px minimap),
no per-widget opacity, no HUD pages. Fixed-px internals inside vw shells
mean 720p/4K/ultrawide proportions drift (AC apps are fixed-px too, but
ACC anchors scale — code does neither consistently). `@media ≤820px`
hides the apps stack entirely, moves delta to `bottom:300px`, shrinks
minimap to 112px and speedo to 66vw — invented mobile layout with no
recon basis; between 821–1280px the left column (timing ~272px min +
tower 238px min + minimap 184px) and 352px-min speedo crowd the centre.
Apps are `pointer-events:auto` while driving (stock pinned apps are
click-through-ish); toolbar buttons are always clickable targets.

### G11 — P2: Minimap form

180px default in a 184px slot at bottom-left (9.6% W) vs AC track map
250×215px left-mid (`1,34,14,24`), recon replicate ~240px draggable, ACC
toggle map right-mid / radar left-mid; bottom-left is ACC realtime /
AC tyres territory, so the left column stacks timing+tower+map where
references put relative/radar. Rendering is a dark asphalt ribbon
(~8px + white edge + dashed centreline) vs vanilla/MET single white
~3px stroke on dark panel (`minimap-met-map`: thin white line, class
dots, `P6` label). Radius 10px vs 4–6px. `N` compass badge is invented
(vanilla: no labels). No pit lane, no name/gap labels for ahead/behind,
no lapped-blue/lapping-red, no pulse. Redraw capped at 20Hz vs
every-frame dots. Sector ticks assume exact thirds when no split data.
Fallback minimap (module missing) is a different, cruder map (straight
control-point polygon, yellow player) — two visual languages.

### G12 — P2: Invented chrome / colour drift

Bottom-centre hint pill (`C camera · Esc pause · R reset`, fades to 22%
opacity, never disappears) sits in F9-strip/Sidekick-strip territory;
mode tag + track/car name in timing; `Paused` plate and chequered finish
strip in centre stack; app collapse chevrons; grip glyph; weather/time
icons in session app; steering wheel glyph + degrees in pedals app
(stock pedals: no numerals, no steering). Colour drift: delta green
`#2ee66b` / red `#ff2a1f` vs recon `#00c853`/`#00e676` and `#ff2222`;
best purple `#c04dff` vs `#b400ff–#ff00ff` (close); toast purple
`#b537f2`; pos-chip blue `#1668dc` in hud overrides vs `#2e7cf6` in apps;
fuel bar amber gradient, damage gradient — no reference. Fonts: hud
Barlow Condensed (good) vs apps Arial Narrow vs delta Arial Narrow —
three stacks, and none is bundled, so fallbacks decide the actual look.

---

## 3. Acceptance checks for the next pass

1. Fresh load at 1920×1080: timing `1,2.5,19,16` ±1%, session pill
   `40,0,20,4.6`, cluster incl. tyres `60,68,39,31`, centre 40%×40% clear,
   no hint pill after fade, standings-only (or Essentials-only) visible.
2. Mouse to right edge: app bar slides in (63px, red chevron, circular
   icons, tooltip with red edge); click toggles a free window; drag, pin,
   resize, Ctrl+U desktop, Ctrl+H, F9 cycle, F11 mirror all work and
   persist across reload.
3. Delta: reference labelled and cyclable; bar colour follows pacing
   while number follows cumulative (test: delta +3.5s and gaining →
   red number, green bar); invalid greys, out-lap hides — via `hud.js`
   wiring, not just module API.
4. No proxy numbers: pull tyre/brake/FFB/fuel inputs → `--`/`—`, not
   invented values; `Laps:` means one thing and is floored.
5. Flags/penalty: yellow sector banner + map arc, blue flag persistent,
   track-limits count, pinned DT with laps-to-serve, pit-limiter warning
   with speed vs limit at `43.5,15,13,15`.
6. Relative widget separate from tower: player centred, 1-decimal gaps,
   sign convention in header; tower rows ≥26px.
7. HUD scale 0.75/1.0/1.25 grows from anchor corners; safezones shift
   anchors; 720p and ultrawide screenshots checked, apps not hidden.
