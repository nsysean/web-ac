# WEB-AC Audit R2 — Speedo / gear / RPM / shift cluster + pedals

Scope: `src/ui/hud.js` (`.ac-speedo`, `renderSpeedo`), `src/ui/apps.js` (Pedals app),
`src/ui/ui.css` tokens, vs `recon/hud/speedometer-gear-rpm.md` (S) and
`recon/hud/default-hud-layout-deep.md` (L). Light audit, no build run.
Current geometry computed at 1920×1080 from the CSS as written. Recon %/hex are
screenshot estimates, not Kunos tokens (per S/L headers).

## Verdict

Closest paradigm in the codebase to its recon: gear centre (≈85,82% vs ACC ≈88,82%),
gear 11vh/119px (ACC 110–130), speed 4.6vh/50px (ACC 48), strip row ≈26–28px ×3
(ACC 26×3+3 gap), MAP yellow `#ffd400`, feathered backing, tabular numerals,
condensed stack. The mismatches are: (1) it is a **hybrid** — ACC cluster + AC-community
15-LED row + steering bar + damage bar, none of which ACC has; (2) electronics cells
lose ACC's fixed `n/12` format and FF cell; (3) fixed-px internals don't scale;
(4) DRS/KERS/boost/pit-limiter states from S §5 are absent or wrong-coloured;
(5) no AC-panel alternative (no Essentials/Gears app at all).

## Geometry: current vs ACC target (@1920×1080)

| Element | Current | ACC target (S §2 / L §2, §3.2) | Δ |
|---|---|---|---|
| Speedo sub-cluster | x75–100, y≈70.6–100 (480×≈318px, `right:0;bottom:0`) | x78–100, y72–100; whole BR incl. tyres x60, y68, w39, h31 | 3%W too wide left, ~1.4%H too tall; no safezone inset (ACC 20/15px; padding 14/10 only partly compensates) |
| Gear glyph | `clamp(88px,11vh,124px)` = 119px, centre ≈(85,82)%, cell 1.15ch | 110–130px (10–12%H), centre ≈(88,82)% | ✓ size; 3%W left of target (fuel+dial push it) |
| Speed | `clamp(38px,4.6vh,52px)` = 50px, right-aligned | 48px (3.5–4.5%H) | ✓ |
| Speed unit | 15px, above value, 72% white | 20px, above-left, 70% white | −5px |
| RPM numeric | 19px + 10px `RPM` under | 24px, micro-label under/right | −5px; hierarchy gear>speed>rpm ✓ |
| RPM arc | dial 196px, r92 (4.8%W), stroke 11px, sweep 220°, `rotate(120)` ≈ start 7:30, end ≈1:30 | r≈5%W, stroke ≈0.6%H ≈6.5px, sweep ≈200° from ~7 o'clock up left side; track white 28% ✓, fill white→red ✓ | stroke ~1.7× too thick; sweep +20°, end overshoots top-right |
| LED row | 15 skewed segments, h10px, gap4, above cluster, margin-left 34px | **Not in ACC.** AC-community/MET top-edge bar (S §4.1/§5) | Hybrid element; adds ≈14px height ACC doesn't have. Keep only as `ac-panel`/option, or accept as deliberate WEB-AC deviation and say so |
| Fuel block | 88px wide, 14px values, 10px labels, + fuel bar + **Dmg bar** | x79–86% (≈134px), 20px, `Fuel: 62.9l / Laps: 18 / Fuel/Lap: 3.11l` + pump icon, no bars, no damage | −46px wide, −6px font; bars/damage are inventions (damage belongs to Ctrl+Q displayer / apps) |
| Pedal strip | x≈77–99.3, w≈422px (22%W), rows min-h26px, gap2, font 15px, labels 11px uppercase | x80.5, y91, w18.5% (355px), h8% (86px), row 26px gap3, font 20px, labels `Throttle/Brake/CL` title-case | +67px too wide, starts 3.5%W early; row height ✓, type −5/−9px |
| Strip slant | `clip-path` 11px both ends, text upright | skew ≈−18° parallelogram (=8.5px over 26px row), text upright | ≈✓ visually; clip eats fill corners asymmetrically vs skew |
| Steering bar | 4px track + dot ±52px fixed, between cluster and strip | Not in stock ACC or AC (community extra, L §3.3) | Extra ≈10px height; dot travel fixed-px ≠ track width (≈372px) so full lock reads as ±28% of half-track — misleading |
| Backing | gradient + radial, slanted clip, mask fade, extends −34/−22px | feathered black 35–55%, no hard box | ✓ intent; peak 60% slightly heavy |

Scaling: only gear/speed use `vh`; dial (196px), fuel (88px), strip type, LED height
are fixed px and width caps at 480px. At 3840×2160 the cluster is 12.5%W (ACC ≈22%
for the sub-cluster); at ≤1366px wide `min-width:352px` forces 25.8%W+. No
`--hud-scale`/`overallHUDScale` (ACC 0.75–1.25, L §2.1), no `hudStyle`
acc/ac-panel/floating (S Replicate), cluster not draggable. Only breakpoint is 820px.

## LED / shift thresholds (`renderSpeedo`)

Current: `shiftRpm = carDef.shiftRpm ?? state.shiftRpm ?? redline*0.97`;
`lit = floor((shiftFrac−0.70)/0.02)+1` clamped 0–15; 5 green `#00e676` →
5 red `#ff1744` → 5 blue `#2979ff`; all-blue 8Hz flash + blue gear at ≥99%;
arc red ≥95%, arc flash ≥100% (N/R excluded from flash, R excluded from blue gear).

| Check | Result |
|---|---|
| LED onsets 70,72,…,98% of shift point | ✓ exactly S Replicate (`0.70+i*0.30/15`) |
| Colour zones green 70–78 / red 80–88 / blue 90–98 | ✓ Horizon GT3 5/5/5 (S §5); ✗ vs S §5 prose zones (green 70–85, amber/red 85–95, blue 95–100) — recon contradicts itself; code follows the Replicate snippet. Pick one and note it |
| Flash 8Hz, blue at optimum | ✓ within 6–10Hz (S §5) |
| Hysteresis 1.5% on falling edge | ✗ absent — LEDs/gear/flash will flicker bouncing on the limiter |
| Smoothed RPM (EMA/spring) for LED row | ✗ absent; raw `state.rpm` every frame (numeric unsmoothed ✓) |
| Per-car / per-gear shift point | ✗ no car in `src/data/cars.js` defines `shiftRpm` (only `redlineRpm`), so every car shifts at 97% of redline — S §3/§4.3: per-car data, ideally power-curve optimum (Sidekick/Live Telemetry), never hardcode. Also no `maxRpm` vs redline distinction; fallback 8000 |
| Arc denominator | ✗ arc fills on `rpm/redline`, LEDs/gear on `rpm/shiftRpm`: arc is only ≈97% full when flash starts, saturates at redline while rpm clamps at 1.08×redline. S Replicate: single `frac=rpm/shiftRpm` clamp 1.05 |
| Gear pop | ✓ 160ms, scale 1.14, red up / white down (MET, S §5); white-on-white downshift flash is invisible except scale |
| Gear states | R amber `#ffb300` (S: optional ✓), N white ✓, never blank ✓ (`gearLabel` R/N/1…N) |
| Top gear at limiter | flash/gear-blue still fire in top gear where no upshift exists — S silent; suppress or keep as limiter warning, decide explicitly |

## Pedal strip + electronics cells

- Order/fill: Throttle/Brake/CL rows, fill `scaleX` left→right behind label at
  0.55 opacity — ✓ ACC form (L §3.2). But fills are saturated gradients
  (`#159947→#2ee66b`, `#a1120c→#ff4b42`, `#2b4bd8→#5b7fff`) vs recon subtle tint
  (`#00c853`/`#e10600`/grey-blue at ≈0.55 over black); at full throttle the bright
  green sits under the white TC cell text. Quantised to 0.5% steps, instantaneous
  (✓ stock, no smoothing/history).
- Cells: `TC: n` / `ABS: n` with **no `/12` denominator**; boolean assists render
  `ON/OFF` (ACC always numeric level). `BB: nn.n %` ✓ format, but renders empty
  string (64px hole) when absent. **MAP** is a pill in the CL row among invented
  AUTO/STM pills, `MAP: n` no `/12`, only present if data supplies it; ACC MAP is a
  fixed yellow cell in row 3 beside **FF** — FF cell, lights/wipers/ignition icons
  all absent. Intervention flash: TC/ABS cell → amber bg/black text ✓-ish
  (recon: cell flash/highlight; amber is Minimalist convention, S §5).
- Input source chain (`data`/`state`/game input, >1 ⇒ /100) is robust; clutch
  defaults 0 when absent (row always shown — ACC ✓ always shows CL).

## AC panel paradigm (the other half of recon)

- No Essentials/Gears app exists: `APP_IDS = standings/tyres/damage/pedals/session`.
  So no movable gear/speed/RPM window, no right-edge app bar (apps stack is
  fixed top-right, `right:12px;top:76px`, horizontal toggle bar), no pin/resize/
  desktop persistence for a speedo. S/L both recommend ACC default + AC movable
  option; only the default half is built.
- Pedals app (AC Input monitor): order C/B/T/FFB ✓, bottom-up ✓, FFB red at
  ≥98% clip ✓. Mismatches: track h64px vs ≈105px, w≤30 vs ≈34px; `%` numerals
  on top (stock: none); labels `CLU/BRK/THR` vs stock order glyphs; clutch
  `#2e7cf6` vs `#2b4bd8`, throttle `#2ecc71` vs `#00c853`; FFB fill is label-grey
  `#9aa3ad` and, when no FFB data exists, **fabricated** from `gLat`/speed —
  a fake instrument reading. Default-visible alongside the ACC strip = pedals
  shown twice; spawn is top-right stack vs AC `63,82,12,16` / beside Essentials.
  Extra ABS/TC/DRS/HB lamps + wheel/steer row are community, not stock (fine if
  labelled as such).

## Missing states (S §5)

1. **DRS**: absent from cluster; only an apps lamp, yellow when open (recon: blue
   deployed, white/dim available, hidden on non-DRS cars), no available/armed
   state, numeric `drs:1|2` unhandled, once shown never re-hides.
2. **KERS/ERS battery + boost bars**: absent entirely — no SoC colour bands
   (green >50 / yellow 20–50 / red <20), no blue-while-deploying, no collapse-on-ICE
   logic, no turbo arc (AC Gears app has one). Hybrid/F1 cars have no HUD read.
3. **Pit limiter**: centre warning shows bare `Pit limiter` (ACC: red `WARNING`
   header + `50 KM/H` + `ENABLE PIT LIMITER`, L §2 #3; header exists, limit value
   doesn't); no PIT chip in cluster, speed doesn't turn amber/red over limit.
4. **Fuel semantics**: `Fuel/Lap` shows % not litres; `Laps` falls back to race
   laps remaining (not fuel laps) under the same label — misreads as range;
   litres only shown if raw fuel >1 and capacity known, else %.
5. **ui.css collision risk**: `.ac-bar`/`.ac-bar-fill` defined in both `ui.css`
   (`width:var(--val,50%)`, 180ms width transition) and hud.js inline CSS
   (`width:100%`, `scaleX`). Load order decides whether pedal/fuel fills render
   at half width. Tokens `--ac-hud-*` exist but hud/apps hardcode hex;
   `--ac-hud-blue:#2E7CF6` ≠ recon `#2979FF` used in hud.js.

## Ranked mismatches

1. Hybrid cluster presented as ACC: LED row + steer bar + damage bar + AUTO/STM
   pills are not ACC; either gate behind `hudStyle:'ac-panel'`/options or document
   as deliberate deviation. Steer dot travel is also quantitatively wrong (±52px).
2. Electronics strip format: no `n/12` denominators, MAP not a fixed row-3 cell,
   no FF cell — the strip is ACC's signature and currently reads generic.
3. No scaling system: fixed-px internals, 480px cap, no `--hud-scale`, no safezone
   inset — wrong at 4K, ultrawide, and small windows; ACC scale is a documented
   headline option.
4. Shift logic denominators split (arc=redline, LEDs=shift) + no hysteresis/EMA +
   universal 97%-of-redline shift point (no per-car `shiftRpm` data).
5. DRS/KERS/boost/pit-limit states missing or wrong colour (DRS yellow lamp).
6. Type sizes under target across strip/fuel/RPM/unit (−5 to −9px); strip 67px too
   wide, cluster 3%W too far left, gear centre 3%W left of ACC.
7. AC paradigm absent: no Essentials/Gears movable app; Pedals app undersized,
   %-labelled, duplicated with strip by default, FFB value fabricated when absent.
8. Fuel block semantics (%, race-laps fallback, invented bars) vs ACC litres/laps.
9. Arc stroke 11px vs ≈6.5px, sweep 220° vs ≈200°.
10. `.ac-bar-fill` double definition (ui.css vs hud.js) — latent half-fill bug.

## Corrections (exact)

- Strip: `width:355px` at 1080p-equivalent (18.5vw), rows 26px/gap3, font 20px,
  labels 20px title-case `Throttle/Brake/CL`; cells `TC: n/12`, `ABS: n/12`,
  `BB: nn.n %`, row 3 fixed `MAP: n/12` yellow + `FF` cell; drop AUTO/STM pills
  or move to assists row outside strip. Fills flat `#00c853`/`#e10600`/`#5b7fff`
  at 0.55 opacity, no gradient.
- Cluster: anchor `right:20px;bottom:15px` (safezone), width ≈22vw sub-cluster;
  gear centre x88%; fuel 134px/20px `Fuel: n.n l`, `Laps: n` (integer, fuel-derived
  only, else `--`), `Fuel/Lap: n.nn l`; remove fuel/damage bars from cluster.
  RPM numeric 24px, unit 20px.
- Arc: stroke 7px, sweep 200° from 7 o'clock; single `frac=clamp(rpm/shiftRpm,0,1.05)`
  driving arc + LEDs + gear; 1.5% falling hysteresis; EMA (α≈0.5/frame) on LED/arc
  fraction only. Add `shiftRpm` per car in `cars.js` (fallback 0.97×redline).
- Scale: wrap cluster in `--hud-scale` (0.75–1.5) transform from bottom-right
  origin; convert dial/fuel/strip px to `calc(px * var(--hud-scale))` or size the
  whole cluster in `vh` units. Same for Pedals app spawn `left:63vw;top:82vh`.
- States: DRS chip hidden/white-available/blue-active; KERS bar + boost bar
  rendered only when car has them (collapse otherwise); pit warning body
  `50 KM/H` + cluster PIT chip + speed amber over limit.
- Pedals app: track 34×105px, no % numerals (or option), clutch `#2b4bd8`,
  throttle `#00c853`, FFB grey `#d8dce0`→red ≥98%, hide FFB bar (not fabricate)
  when no FFB source; default hidden when ACC strip visible.
- Rename hud.js bar classes (`.ac-hud-bar*`) or delete ui.css `.ac-bar-fill`
  width/transition; use `--ac-hud-*` tokens, set blue `#2979ff`.

Fix order for build:
1. Strip cells/format + width/type (signature ACC read; pure CSS/text in hud.js).
2. Single shift fraction + hysteresis/EMA + per-car `shiftRpm` data.
3. `--hud-scale` + safezone anchor + vh-based internals (fixes 4K/small).
4. Remove/gate non-ACC elements (LED row, steer bar, damage bar, AUTO/STM) behind hudStyle option; fix steer dot travel if kept.
5. DRS/KERS/boost/pit-limiter states with collapse-on-absent.
6. Fuel block litres/laps semantics; arc stroke/sweep; type-size pass.
7. AC Essentials/Gears movable app + Pedals app geometry/colours/no-fake-FFB.
8. `.ac-bar-fill` class collision + token unification in ui.css.
