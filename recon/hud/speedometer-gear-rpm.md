# WEB-AC Recon R2-6 — HUD speedometer / gear / RPM / shift lights (AC + ACC variant)

Reference only. Hex/% are visual estimates from cited screenshots unless a source states a threshold; do not treat estimates as Kunos design tokens.

## 1. What exists — two different paradigms

| Paradigm | Anchor | Core read | Shift cue | Source |
|---|---|---|---|---|
| **AC (2014) vanilla apps** | Freely movable floating windows toggled from right-edge app sidebar; no single fixed cluster. Built-ins cover speed, gear, tyres, fuel; “AC Display” = speedometer/gear/RPM/fuel starting point | Separate Gear / Essentials / Display apps, user-placed (commonly bottom-centre or bottom-right, above dash) | In-car dash/wheel LEDs are primary; app gear/RPM colour change secondary. Stock shift indicator lives on in-car dash, out of sightline at end of straight — the stated reason standalone shift-light overlays exist | https://www.content-manager.org/assetto-corsa-apps ; https://track-impulse.com/assetto-corsa-overlays |
| **ACC vanilla HUD** | Fixed bottom-right cluster, integrated with tyres/fuel/electronics; not movable per-element (HUD scale/opacity only) | Huge gear glyph, speed to its right, RPM arc + numeric RPM, fuel/laps left, pedal + TC/ABS/BB/MAP strip below | RPM arc fills around gear; gear/RPM area is the cue (GT3 cars also have in-cockpit LED rows, car-specific count/colours, e.g. McLaren 720S GT3: 12 lights, 4 colours, own flash at redline) | https://simracingcockpit.gg/assetto-corsa-competizione/ ; https://www.trackthirtytwo.com/cars/acc/mclaren-720s-gt3 |
| **AC community HUDs** (Sidekick, RaceEssentials, Grasscutters, MET, LapAlly, MyHud, Live Telemetry) | Movable panel, usually bottom-centre (≈x 35–65%, y 82–98%) or bottom-right; scale/opacity configurable | Gear dominant centre, speed adjacent, RPM as segmented bar/LED row on top edge, pedals/electronics flanking or below | Explicit LED row/bar + gear colour/flash — much stronger than vanilla AC | see §4–5 |

**Design takeaway:** WEB-AC should ship ACC-style fixed bottom-right as default (instantly readable, no setup) with AC-style movable/scalable panel as option. Gear is always the largest glyph; speed second; numeric RPM third; RPM *shape* (arc/bar/LEDs) is peripheral-vision cue.

## 2. ACC vanilla cluster — layout (from `speedo-acc-hud.jpg`, `speedo-acc-diagram.jpg`, `speedo-live-telemetry-acc.jpg`)

Full HUD footprint ≈ **x 60–100% × y 66–100%** of 16:9 screen (tyres+fuel+cluster); speedo sub-cluster alone ≈ **x 78–100% × y 72–100%**. In chase cam it sits clear of car centre; in cockpit it overlaps dash right side — hence semi-transparent dark backing, no hard box.

```
        [tyres 2×2 + psi] [fuel/laps]   1663 RPM
        [brake discs]                 ╭─ arc
                                      │  1    km/h
                                      │       0
                                      [Throttle TC: 6/12]
                                      [Brake    ABS: 6/12  BB: 58.0%]
                                      [CL  MAP: 1/12 (yellow)  FF]
```

| Element | Position / size (% screen, 1080p equiv.) | Typography / colour (est.) |
|---|---|---|
| Gear `R/N/1–6` | Centre of cluster, glyph height ≈9–11% screen height (≈100–120px @1080p), x≈86–92% | Bold condensed sans, pure white `#FFFFFF`, no outline; tabular, centred in fixed-width cell so `1`→`2` doesn't shift layout |
| Speed value | Right of gear, baseline ≈ gear mid-height, height ≈3.5–4.5% (≈40px) | White bold; unit `km/h`/`mph` above-left of value, ≈1.2% height, white 70% `#FFFFFFB3` |
| RPM numeric | Above speed, right-aligned over cluster, ≈1.4% height, tiny `RPM` label under/right | White; in crop reads e.g. `1663` with `RPM` micro-label |
| RPM arc | Left/below gear, sweeping ≈200° arc (from ~7 o'clock up left side), stroke ≈0.6% height, radius ≈5% width | Track: white 25–35% `#FFFFFF59`; fill: white → (near limiter, car-dependent) red; smooth continuous fill, not segmented |
| Fuel block | Left of gear, x≈74–80%: `Fuel: 62.9l / Laps: 18 / Fuel/Lap: 3.11l` + pump icon | Label white 70%, value white bold, ≈1.3% height, left-aligned stacked |
| Pedal/electronics strip | Bottom edge under gear/speed, 3 slanted (parallelogram, skew ≈ −18°) rows, each ≈1.8% height | Row bg black 55–70% `#000000B3`; labels `Throttle/Brake/CL` left white 80%; right cells `TC: 6/12`, `ABS: 6/12`, `BB: 58.0 %`, `FF`; **MAP cell highlighted yellow `#FFD400` with black text** (only saturated element in cluster) |
| Backing | Irregular soft dark shape behind gear/fuel, feathered/gradient edge, no border | Black 35–55% `#00000080`, stronger at bottom; text legibility over bright track via backing + slight shadow, not text stroke |
| Tyres (adjacent, for spacing) | 2×2 vertical bar stacks left of fuel, psi above/below each pair, compound `DRY 1`/`WET` centre | Green `#00C853`-ish in window, blue cold, yellow/red hot; brake discs blue→green→yellow/red |

Behaviour: guide summarises cluster as fuel/lap indicators, then RPM + throttle/brake response, two large numbers = speed + gear, TC/ABS/brake-balance indicators (https://simracingcockpit.gg/assetto-corsa-competizione/). No DRS/KERS in ACC GT3/GT4 (no such systems) — DRS/KERS only relevant to AC F1/hybrid cars (§5). Pit limiter is *not* in cluster: centre-screen warning box `WARNING / 50 KM/H / ENABLE PIT LIMITER` red header (diagram item 3).

## 3. AC vanilla apps

- Right-edge vertical app sidebar; click to toggle each app window, drag to place, AC remembers position. Built-ins: speed, gear, tyres, fuel (https://www.content-manager.org/assetto-corsa-apps).
- Visual language (all Kunos apps): translucent black rounded-rect panel `#00000099`–`#1A1A1ACC`, 1px white 15% border, white sans numerals, small grey labels, red `#E10600`-ish accent for limiter/warning, green/yellow/red semantic bars. Panels are rectangular data cards, **not** an integrated sculpted cluster like ACC.
- Gear app convention: glyph `R / N / 1…N` (AC1 convention, also used by Live Telemetry) (https://www.overtake.gg/downloads/live-telemetry.31666/).
- In-cockpit instruments are data-driven per car: analog needles `ARROW_SPEED/RPM/TURBO/FUEL…`, LED series `LED_RPM_#`, `KERS_CHARGE_#`, `KERS_INPUT_#`, `TURBO_#`, tell-tales `LED_KERS`, `LED_FUEL`, `LED_LIGHT` — emissive-controlled or show/hide bar-graph meshes (https://wiki.acmods.cn/en/pipeline/04-functional-mesh-elements.html). WEB-AC equivalent: per-car `maxRpm`, gear count, hasDRS/hasKERS flags drive HUD, never hardcode 8000rpm/6 gears.

## 4. Community AC HUDs — the de-facto speedometer spec

### 4.1 MET Overlay “Gear · AC style” (`speedo-met-gear-ac.jpg`, `speedo-met-showcase.jpg`) — cleanest modern reference
Panel ≈495×204px in preview; on 1080p showcase bottom-centre ≈x 31–47% × y 81–98% (gear panel) with inputs panel adjacent right.
- Top edge: **segmented RPM/shift bar**, ~24 square segments, white filled left→right, last ~4 segments red `#E10600`, unfilled dark grey `#2A2A2A`; shift flash at limiter (config `shift_start`/`shift_flash`: “when the shift lights come on and start flashing”; defaults not published).
- Left: gear `2` huge (≈38% panel height) white bold in dark rounded cell `#16181D`, thin red underline bar under gear cell.
- Centre: speed `111` large white, `KM/H` micro-label under, `7598 RPM` smaller grey-white under that — strict 3-level hierarchy.
- Right: vertical pedal bars `C B T` (clutch/brake/throttle), throttle fill green `#22C55E`, tracks `#26262B`, rounded caps.
- Bottom row: delta bar with centre tick + `-0.05` green; lap time `0:21.783` red (invalid/current) right.
- Gear-change pop animation: **red on upshift, white on downshift**; pit-limiter warning in pit lane. Themes Dark/Carbon/Glass, scale + `speed_unit kmh|mph` configurable, font e.g. Bahnschrift. https://www.xn--mldrsu-esport-wobc.de/en/overlay

### 4.2 Grasscutters Lua HUD Lite — GEARBOX
“Gear, speed and RPM front and centre, with shift lights that change colour at the shift point and the limiter.” Normal (panel): Compact/Normal/XL sizes + TC, ABS, engine map, brake balance, fuel+range bottom line. Floating (no panel): segmented RPM bar, big gear, speed+RPM, throttle/brake bars, fuel. https://www.overtake.gg/downloads/grasscutters-lua-hud-lite.84201/ *(preview image `dash.webp` 404 on download — recorded, not retried.)*

### 4.3 Sidekick / RaceEssentials (classic, 2016–)
Always-visible gear + speed + **rpm light**; five switchable sections (timings/deltas/position/fuel/tyres) via Alt+A/Alt+S; dominant events temporarily hide sections. Customisable scale, mph/kph, opacity, **rpm light thresholds**. Optimal-shift lights: pulls power/torque graph data to compute optimal shift per car; learning algorithm for gear ratios on cars peaking well before limiter (SF15-T, 458 GT2, 488 GT3); reverts to limiter behaviour if optimum beyond limiter. https://www.overtake.gg/downloads/sidekick.11007/ *(promo image 404 — recorded.)*

### 4.4 Live Telemetry / Evo engine bar (`speedo-live-telemetry-*.jpg`)
Bottom-centre horizontal bar, full-width-ish in AC1 crop: `[612 HP] [3] [154 KMH] [10881 RPM]`, boost bar above RPM bar, battery bar above boost, aid chips below. RPM/HP text colour = power-curve state, gear/speed always white so they read independently:
| State | Colour | Threshold (AC1 plugin) |
|---|---|---|
| Below peak, rising | white | power <98.5% of peak |
| Approaching peak | blue | 98.5–99.5% rising |
| **Shift now** | **green** | >99.5% of peak power |
| Past peak | red | <99.5% and falling (past peak RPM) |
Evo wording: white safely below peak / blue close or shift-down hint / green at peak optimal / red past peak or shift-up hint. Boost: white <90% rolling max, green ≥90%; NA cars: slot fully transparent (no dead space). https://www.overtake.gg/downloads/live-telemetry.31666/ ; https://www.overtake.gg/downloads/live-telemetry-evo.84121/

### 4.5 Others (pattern confirmation)
- LapAlly Speedometer: “gearbox-like window displaying speed, gear, RPM lights, electronics”; pedals app optionally adds gear beside pedals, speed under gear, RPM-light row across top with user colours + manual per-car RPM limit, adjustable height, fade in/out transitions. https://www.patreon.com/nixrolle/posts/lapally-full-hud-159519351
- MyHud: ACC functionality + LMU styling in AC; gear/RPM/shift lights/pedals, customisable position/scale/opacity. https://www.overtake.gg/downloads/myhud.89809/
- Minimalist HUD: floating no-panel OLED style, curved tachometer arch *beneath* gear, progressive shift warning + redline flash, red gear number on limiter (toggle), delta above gear (blue faster/red slower triangles), ABS/TC amber intervention flash, cyan blink on ABS/TC/BB/ECU adjustment. https://www.patreon.com/Vznum/posts/minimalist-hud-3-173945006
- SimpleHUD (Kunos-like): gear, rev-meter (normal/full-coloured), RPM with scale division (default 10), speed kmh/mph, fuel, G-meter; shift LEDs, max-RPM ratios configurable, rev-meter/shift colour by gear ratio. https://www.nexusmods.com/assettocorsa/mods/3?tab=docs
- F1 dial variant: circular dial, blue speed arc (0–360km/h, 60 steps, arc saturates >360, number continues), green throttle arc, red brake arc, centred DRS indicator green only when valid+active, dark when unavailable/no DRS. https://github.com/zhaoyi-fan/f1-2026-speedometer-hud/blob/HEAD/README.md

## 5. Behaviour spec — thresholds, gear colours, DRS/KERS

### Shift-light thresholds (synthesis; per-car `shiftRpm` ≤ `maxRpm`)
| Zone | % of shiftRpm (generic) | LED/bar colour | Notes |
|---|---|---|---|
| Off / cruise | <70% | unfilled `#2A2A2A` / white segments only in MET style | Typical SimHub setup: green from 70%, yellow 85%, red flashing 95–100% https://raceact.com/en-de/pages/how-to-install-rpm-lights |
| Approaching | 70–85% | green `#00E676` (GT3 LED row: first 5 of 15) | Horizon GT3 template: 15 LEDs, 5 green → 5 red → 5 blue in order as RPM climbs; gear + window outline turn blue near limiter https://horizonlabshud.com/guides/gt3-style-hud-designer/ |
| Shift window | 85–95% | amber/red `#FFB300`/`#FF1744` (next 5) | Track Impulse: green→amber→red, **blue flash at optimal point**, shift point adjustable ±500rpm from reported rev limit, 12-lamp strip variant https://track-impulse.com/assetto-corsa-overlays |
| Optimal / limiter | 95–100%+ | blue `#2979FF` flash (last 5) or all-LED blue flash (Porsche 911 GT3 R: green→red, all blue + flash at ideal point) | Flash 6–10Hz square wave; add 1.5% downward hysteresis to stop flicker bouncing on limiter https://manuals.plus/m/4b5ec8114e9e17c6b0c9ef11dc0823a2de732ff14d72a3901486106dbea6f0a0 ; https://github.com/FerrarioChristian/AssettoCorsaRPM-LED |
| Past peak (power-based, superior if curve known) | — | red | Live Telemetry table §4.4; Sidekick per-gear optimum §4.3. Prefer this when car data has power curve; else % of limiter. |

Fill order variants: left→right (AC apps, MET), edges→centre (F1/GT3 wheel), arc sweep (ACC, Minimalist). Smoothed RPM (spring/EMA) for LED row so it eases, not jumps; numeric RPM unsmoothed or lightly smoothed, update every frame, no tween on digits.

### Gear glyph states
| State | Colour / motion |
|---|---|
| Normal | White `#FFFFFF` |
| Upshift moment | Pop scale 1.0→1.15→1.0 over ~150ms, red flash (MET) |
| Downshift moment | Pop, white flash (MET) |
| At/over limiter | Red gear (Minimalist toggle) or blue gear+outline (Horizon GT3) — pick one per theme, don't mix |
| Neutral `N` / Reverse `R` | White, same size; optionally amber `R`. Never blank |
| Pit limiter active | Gear/cluster warning state + centre warning (ACC) / pit-limiter warning in gear window (MET); speed turns amber/red over limit |

### DRS / KERS / ERS / aids chips
| Indicator | Hidden | Available/armed | Active/deploying | Other |
|---|---|---|---|---|
| DRS | No DRS car: hide (or always-dark in F1 dial) | White/dim (Live Telemetry: white available) | **Blue** bright (Live Telemetry) / green (F1 dial valid+active) — choose blue=deployed to match AC convention | Dim = available only (Evo chips) |
| KERS/ERS battery bar | ICE car: slot transparent/hidden, collapse layout | SoC fill: green >50%, yellow 20–50%, red <20% (Live Telemetry) | Bar turns **blue while deploying** (Evo); Sidekick: green charging, blue not charging, white tick = current input, red tick = remaining lap allowance; LapAlly: blue charge, yellow deploying, red low, purple >90% high-battery warning | Label `BAT 82%` or `BAT x/y kJ`; P2P: green ready / blue active / red cooldown, one bullet per activation (Sidekick) |
| TC / ABS | — | Dim/armed; TC green, ABS blue (Live Telemetry chips) | Bright when cutting/modulating; amber intervention flash (Minimalist); ABS blue pulse, wheel-lock yellow 5Hz blink | Chips appear only while condition true (Evo) vs always-visible cells (ACC strip) — ACC style better for WEB-AC default |
| PIT / ERS-charge / OT / HEAT / KMAX / CMAX | Hidden when false | PIT yellow, ERS charging yellow | OT = overtake/max-deploy, KMAX/CMAX = per-lap deploy/charge cap reached | Full chip set: PIT TC ABS ESC LC DRS ERS OT HEAT KMAX CMAX WW INV LAST (Evo) |
| Boost | NA: transparent slot | White <90% rolling max | Green ≥90% | Label bar pressure e.g. `1.11 bar` |

## 6. Typography & colour system (consolidated)
- Font: condensed grotesque for numerals (Bahnschrift / Oswald / Barlow Condensed class), bold for gear/speed, medium for labels; `font-variant-numeric: tabular-nums` mandatory. Labels uppercase, letter-spacing +0.08em, 55–70% white.
- Palette: panel `#0B0D10E6` / ACC backing `#00000080` feathered; text `#FFFFFF`, secondary `#FFFFFFA6`, muted `#FFFFFF66`; track `#262A30`; green `#00E676`/`#22C55E`; amber `#FFB300`; red `#FF1744`/`#E10600`; blue `#2979FF`; MAP yellow `#FFD400` black text; delta green `#00E676` / red `#FF1744` / purple best `#B388FF`.
- Corners: AC apps 6–10px radius; ACC strip parallelogram skew; MET 12–16px radius panels, 4px segment gaps. No drop shadows on digits except 0 1px 2px black 60% over bright scenes; glow only on lit LEDs (`box-shadow: 0 0 8px currentColor`).

## Replicate in WEB-AC:
Default = ACC fixed cluster; option `hudStyle: 'acc'|'ac-panel'|'floating'`, `speedUnit`, `hudScale 0.75–1.5`, draggable in AC-panel mode with position persisted.
```css
.speedo{position:absolute;right:1.2vw;bottom:2vh;width:min(24vw,460px);aspect-ratio:460/300;
  color:#fff;font-family:"Barlow Condensed",Bahnschrift,system-ui,sans-serif;
  font-variant-numeric:tabular-nums;pointer-events:none;
  background:radial-gradient(120% 120% at 70% 60%,rgba(0,0,0,.55),rgba(0,0,0,0) 70%)}
.speedo .gear{position:absolute;right:34%;top:8%;font-size:11vh;font-weight:700;line-height:.9;
  width:1.1ch;text-align:center;text-shadow:0 2px 6px rgba(0,0,0,.6)}
.speedo .gear.pop-up{animation:pop .15s ease-out;color:#ff1744} /* MET upshift */
.speedo .gear.limiter{color:#ff1744} /* or #2979ff in GT3 theme */
@keyframes pop{40%{transform:scale(1.15)}}
.speedo .speed{position:absolute;right:6%;top:34%;font-size:4.6vh;font-weight:700;text-align:right}
.speedo .speed small{display:block;font-size:1.5vh;font-weight:500;color:rgba(255,255,255,.7);letter-spacing:.08em}
.speedo .rpm-num{position:absolute;right:6%;top:12%;font-size:2vh;text-align:right}
.speedo .strip{position:absolute;right:0;bottom:0;width:62%;transform:skewX(-18deg)}
.speedo .strip>div{background:rgba(0,0,0,.65);padding:.35vh .8vw;font-size:1.7vh;
  display:flex;justify-content:space-between;margin-top:2px}
.speedo .map{background:#ffd400;color:#000;font-weight:700}
.chip{opacity:.35}.chip.armed{opacity:.65}.chip.active{opacity:1}
.chip.drs.active{background:#2979ff}.chip.pit.active{background:#ffb300;color:#000}
```
Canvas (single rAF, devicePixelRatio-aware) for RPM arc + LED row + pedal/battery bars — DOM only for text (cheap, crisp):
```js
// inputs per frame: rpm, maxRpm, shiftRpm (per car/gear if known), gear, speedKmh,
// throttle/brake/clutch 0..1, drs:0|1|2, kersSoc:0..1|null, kersDeploying, tc, abs, pitLimiter
const frac = clamp(rpm/shiftRpm,0,1.05);
// ACC arc: centre at gear, radius .34*W, from 0.75π to 2.15π, lineWidth .028*W, round cap
// track rgba(255,255,255,.28); fill #fff, >0.95 #ff1744; flash if frac>=1: alpha=(t*8%1<.5)?1:.25
// AC-panel LED row: 15 LEDs (5 green #00e676 / 5 red #ff1744 / 5 blue #2979ff),
// led i lit iff frac >= 0.70 + i*(0.30/15); all blue + 8Hz flash at frac>=0.99;
// 1.5% hysteresis on falling edge. Unlit: #262a30. Glow: shadowBlur=8, shadowColor=led colour.
// Battery bar (only if kersSoc!=null, else collapse height): fill soc>0.5 #00e676,
// >0.2 #ffb300 else #ff1744; deploying -> #2979ff. Boost bar likewise, hide on NA.
// Gear text: ['R','N','1',...][gear+1]; on change add .pop-up/.pop-down, remove on animationend.
// Speed: Math.round(kmh or mph); never tween digits. RPM numeric: Math.round(rpm).
```
Acceptance checks: gear readable at 3m/1080p (≥9vh); no layout shift 9→10 speed digits or N→1; LED flash visible in peripheral vision but ≤10Hz; DRS/KERS slots collapse on GT3/ICE (no dead bars); pit-limiter state unmissable; HUD never covers centre 40%×40% of screen.

## Failed downloads (recorded, moved on)
- `https://www.overtake.gg/downloads/grasscutters-lua-hud-lite.84201/dash.webp` — HTTP 404
- `https://www.overtake.gg/downloads/sidekick.11007/miseluk_promo.png` — HTTP 404
- `https://www.xn--mldrsu-esport-wobc.de/images/overlay/gear-ir.webp` — connection closed
