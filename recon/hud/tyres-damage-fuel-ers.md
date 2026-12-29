# WEB-AC Recon R2-9 — HUD: Tyres / Damage / Fuel / ERS-KERS

Reference only. AC1 = Assetto Corsa (2014), ACC = Competizione, ACE = EVO. Hex below are sampled/typical UI approximations for replication, not Kunos-published values unless stated. Behaviour/thresholds cited.

## 1. Canonical layouts

### 1.1 AC1 stock apps (movable windows, right-edge app bar)
- AC1 HUD = free-floating Python/Lua app windows toggled from vertical strip on right edge, draggable anywhere, pin top-right; multiple virtual desktops. Stock: Tyres, Essentials/gear-speed-fuel, Damage displayer (not a normal app), plus Suspension (advanced). Sources: https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/ , https://www.content-manager.org/assetto-corsa-apps , https://www.overtake.gg/downloads/sidekick.11007/
- **Stock Tyres app**: compact dark translucent panel, 2×2 grid mirroring car corners (FL FR / RL RR). Each corner: vertical rounded-rectangle tyre silhouette filled by temperature colour, wear shown as fill height / % (grip-health, see §3), small numeric temp/pressure depending on variant. No big labels; position encodes corner. Typically parked bottom-right or lower-left, ~140–200px wide at 1080p.
- **Stock Essentials / gear widget**: bottom-right cluster: huge gear digit centre, speed km/h, RPM arc/bar, fuel litres + fuel icon, TC/ABS/brake-bias small text. Fuel warning icon flashes / turns amber-red at low fuel (community HUDs replicate; stock flag/fuel indicator is replaceable — CMRT notes substituting default flags+fuel indicator: https://www.patreon.com/CMRT/shop/cmrt-complete-hud-563983?source=storefront ).
- **Stock Damage displayer**: top-down car silhouette diagram (body panels, 4 suspension corners, engine/gearbox centre, wings front/rear) appearing on impact, centre/upper-centre, semi-transparent dark. `Ctrl+Q` toggle on/off, `Ctrl+J` show for a few seconds. https://defkey.com/assetto-corsa-shortcuts?pdf=True&modifiedDate=20250129T115247 , https://keybindr.app/templates/assetto-corsa
- Damage colours: undamaged = pale grey/white outline `#D8DCE2` on `#101418CC`; yellow `#FFD21F` = light, orange `#FF7A00` = bad, red `#E10600` = kaput. Community description verbatim: “shows damage to engine, suspension wings and sides, yellow means not too bad, orange bad n red kaput” https://steamcommunity.com/app/244210/discussions/0/624075374573377297/ . Tyre corners yellowing also signals flat-spot/graining (same thread).

### 1.2 ACC stock tyre widget (the colour reference most players know)
- Bottom-right (default), 2×2 tyres around implied car, each tyre = 3 vertical bars (inner/middle/outer surface) + centre core bar; centre bar length vs outer boxes encodes pressure (shorter=under, longer=over); small inner vertical rectangle = brake temp; psi number on/above each tyre. Kunos forum (Aris): blue=cold/low grip/nervous, green=optimum, red=overheating; core = centre, surface = edges; middle bar height = pressure; inner small bars = brakes (blue on straights OK, want green under braking); no live wear readout in ACC (check setup screen). https://www.assettocorsa.net/forum/index.php?threads/brake-ducts-and-tyre-damage.55903/page-2
- Drivers guide confirms 4×3 bars + brake rectangles + pressure-length encoding: https://docs.google.com/document/u/0/d/1xo52PFjuMrvILXtC-5R_9yS_9lGox6PS6JzA19Qjvz0/mobilebasic?pli=1 ; SOLOX: blue cold / green window / yellow→red hot, number = psi https://solox.gg/acc-hud-explained/

### 1.3 ACE tyre widget
- Lower-right next to speed/gear: small car with 4 tyre boxes, temp °C inside box, pressure outside, compound name under car (e.g. `SuperCar (SC)`); box colour deep blue cold → turquoise warming. Observed test: ~40°C/28.0 psi start → ~48–54°C, ~30.5–31 psi after ~90s (illustrative, not target). https://modvault.space/content/guides/reading-the-tyre-widget-in-assetto-corsa-evo-temperature-pressure-and-the-first-lap

### 1.4 Community apps that define AC1 practice
| App | Layout | Tyres | Fuel | ERS/KERS | Damage |
|---|---|---|---|---|---|
| **Sidekick** (Topuz, 2016–17, 4.93/5) | Single discreet horizontal bar, usually bottom-centre; always gear/speed/RPM-light; 5 switchable sections Alt+A / Alt+S | Section 5: toggle wear / temps / pressures / ideal values, coloured vs compound ideal | Section 4: litres, /lap, laps left, fuel to finish / top-up needed (after 1 lap) | Thin bar: ERS charge, green=charging, blue=not; white tick=input, red tick=per-lap allowance left; P2P bullets green ready/blue active/red cooldown | — (dominant-event takeovers instead) |
| **Live Telemetry / Evo** | 4 corner wheel widgets (inner face to screen centre) + bottom-centre engine bar + top-centre inputs | Silhouette tint + I/M/O grid + core band + psi + wear bar + dirt | Litres in engine-bar bottom row | Hybrid bar above boost: SoC green>50/yellow>20/red, blue while deploying; chips ERS/OT/HEAT/KMAX/CMAX | 5 chips F/R/L/R/Centre, hidden if undamaged |
| **LMP GUI** | Bottom-centre iRacing-style dash block | Slip/lock indicators per wheel (toggle) | Fuel status + est. laps left | ERS/KERS charge+deploy bars; DRS yellow avail / blue active | — |
| **GT7 HUD** (CSP Lua) | Bottom-centre tach arc + MFD pages | Tyre tint from car's own temp curves; wear indicator w/ fallback | MFD Fuel/Power page: remaining laps / fuel %, turbo/MGU-K delivery | ERS bar = remaining lap charge, colour shifts <40% total; later SoC not lap budget; discharge arrow only while discharging; <20% red/orange text variant | Damage indicators: engine, 4× suspension, front, rear |
| **CMRT Complete** | Matched suite, dark/carbon/glass | Tyres app temp/pressure/wear | MFD electronics+fuel; replaces stock flag/fuel | Gearbox app ERS/DRS/P2P | CMRT Damage: invisible until damage, shows 5s, stays if severe; always-on optional; advise Ctrl+Q stock off |
| **LapAlly** | Dashboard GT/Hyper/Formula + MFD 8 pages | Detailed window: temps, pressures, wear, brake temps, lock/slip, compound, lap count | Window: level+%, pit window, lap usage, saving calc, 5-lap rolling avg, all-time avg; low-fuel warning popup | via dashboard/MFD electronics | 2 styles default/formula; optional tyre info (psi/core/wear) |

Sources: Sidekick https://www.overtake.gg/downloads/sidekick.11007/ + https://holymod.com/en/assetto-corsa/sidekick/ ; Live Telemetry Evo https://www.overtake.gg/downloads/live-telemetry-evo.84121/ + https://github.com/albertowd/live-telemetry ; LMP GUI https://www.overtake.gg/downloads/lmp-gui.37159/ ; GT7 https://www.overtake.gg/downloads/gt7-hud.56420/updates ; CMRT https://www.patreon.com/CMRT/shop/cmrt-complete-hud-563983?source=storefront ; LapAlly https://www.patreon.com/nixrolle/posts/lapally-full-hud-159519351

Images: `../images/hud/tyres-*.jpg` (see sources JSON).

## 2. Colour scale — temperature (core spec)

### 2.1 Normalised model (AC1, correct approach)
Colour is **relative to compound ideal**, not absolute °C. Live Telemetry (from `tyres.ini` PRESSURE_IDEAL + thermal curves): composite = 75% core + 25% mean(I,M,O).
- `<98%` ideal: blue `#2456E6`→`#2E7CF6`
- `98–100%`: blue→green blend `#2E9E6B`
- `100–102%`: green→red blend via yellow/orange `#E8C832`→`#FF7A00`
- `>102%`: red `#E10600`
Pressure icon: `<95%` blue, `95–100%` blue→green, `100–105%` green→red, `>105%` red. https://github.com/albertowd/live-telemetry , https://www.overtake.gg/downloads/live-telemetry-evo.84121/

### 2.2 Absolute °C gradient for WEB-AC default (GT slick, ideal ≈90°C)
Interpolate piecewise-linear in RGB/OKLab; text flips black/white by luminance (Live Telemetry does this).
| Core °C | State | Hex |
|---|---|---|
| ≤40 | stone cold | `#1B3FAE` deep blue |
| 55 | cold | `#2456E6` blue |
| 65 | warming | `#1FA8C9` cyan-teal |
| 75 | near window | `#2ECC71`→`#37D67A` green entry |
| 80–95 | **optimum (ACC 80–90, AC GT slick 85–95)** | `#2ECC71` pure green, plateau |
| 100 | hot | `#E8C832` yellow |
| 105 | overheating | `#FF7A00` orange |
| ≥110–115 | cooked/blister risk | `#E10600` red |
Anchors: ACC core optimum 80–90°C, works 70–100, <70 graining, >100 blistering https://racingrigguide.com/blog/acc-setup-guide-tire-pressures-aero-suspension-basics-2026 ; AC GT3 slick optimum 85–95°C peak ~90 https://www.thetenths.com/guides/assetto-corsa/mugello/bmw-z4-gt3 ; surface target 75–95°C, blue/green/orange/red widget (ACC guide summary). Street tyres optimum lower (~65–80°C), wets ~30–50°C optimum in ACC guide (wet optimum temp 30°C cited) — so per-compound `idealTemp` + normalised scale (§2.1) is mandatory, absolute table is fallback only.
Brake disc: blue <~150°C `#2456E6`, white/green window ~300–500°C (peak ~400), red >~600°C fade. https://www.overtake.gg/downloads/live-telemetry-evo.84121/

### 2.3 Wear, dirt, lock
- AC1 `tyreWear` is grip/health 0–1, useful range only ~0.06 below fresh peak — raw % barely moves. Live Telemetry Evo self-calibrates to that window: green >75% of window, yellow 40–75%, red <40%. Original Live Telemetry: green >98% raw, yellow 96–98%, red <96%. Sidekick: wear scale configurable, coloured vs ideal. RaceEssentials: scaled wear green→red.
- Dirt: brown `#6B4A2B` overlay growing from bottom of silhouette (off-track pickup). Lock: yellow blink; ABS active: white/blue blink (contrast vs base tint).
- CSP tyres_app_ext: slip triangle red under braking lock, blue on wheelspin; SAT yellow triangles; ride height white <5mm. https://holymod.com/en/assetto-corsa/tyres-app-ext/

## 3. Data tables

### 3.1 Hot pressure targets (psi) — colour the psi number, not just tyre
| Family | Hot psi | Rise cold→hot |
|---|---|---|
| GT3/GT4, GT2/GTE slick | 26–28 (ACC: 26.0–27.0) | +3 to +5 |
| LMP/prototype | 24–27 | +3 |
| Formula | 21–24 | +2 to +3 |
| Semi-slick / TCR | 28–31 | +3 to +4 |
| Street | 30–33 | +2 to +5 |
| Wet | 28–32 (ACC 29.5–31.0) | +1 to +2 |
https://www.apexsimapps.com/tyre-pressures-assetto-corsa.html ; ACC 26.0–27.0 slick / 30.0–31.0 wet https://solox.gg/acc-hud-explained/ . Rule: −0.1 psi cold per +1°C ambient. Stock AC1 HUD does **not** show pressure while driving — reason Sidekick/PtracKing exist (ApexSimApps).
I/M/O spread: aim ~5–10°C inside hotter than outside (camber); middle hotter = over-inflated, middle cooler = under-inflated (ACC bar-height encoding §1.2).

### 3.2 Fuel
Fields every serious app shows: `litres now | L/lap (last + rolling avg) | laps remaining = fuel / L-per-lap | fuel to finish / top-up (+x.x L, red if short) | pit window lap`. Sidekick §1.4; LapAlly adds 5-lap rolling + all-time avg + saving target. Behaviour: values blank/`--` until 1 completed lap; consumption updates at line crossing, not continuously; low-fuel: amber icon <~3 laps, red flashing <~1 lap / below finish requirement (LapAlly threshold configurable popup). Display 1 decimal litres, 1 decimal laps (e.g. `42.3 L · 2.81 L/lap · 15.0 laps · +3.2 to finish`).

### 3.3 ERS / KERS / P2P
Two distinct quantities — conflating them is the classic bug (GT7 thread): **battery SoC** (charge in pack, regen under braking/coast, depletes on deploy) vs **per-lap deployment allowance** (kJ/lap cap, resets at line; unlimited on e.g. P1 GTR = meter never depletes). Show both: main bar = SoC, red tick = allowance remaining (Sidekick), white tick = current input/deploy rate.
- Colours: charging green `#2ECC71`, deploying blue `#2E7CF6` (Sidekick/LiveTelemetry) — note inverted vs intuition; SoC level green >50%, yellow 20–50%, red <20% (Live Telemetry Evo; GT7 variant colour shift <40%, red text <20%).
- Chips/labels: `ERS` charging, `OT` overtake/max deploy, `HEAT` heat-charging, `KMAX/CMAX` lap cap hit, MGU-K recovery/delivery levels 0–10 (`Ctrl+1/2`), MGU-H (`Ctrl+3`), engine brake (`Ctrl+4`). https://defkey.com/assetto-corsa-shortcuts?pdf=True&modifiedDate=20250129T115247
- Hide entirely on ICE-only cars (transparent slot, no empty bar). DRS adjacent: yellow `#FFD21F` available, blue `#2E7CF6` open (LMP GUI).
- CSP instrument inputs available: `KERS_CHARGE, KERS_CURRENT_KJ, KERS_MAX_KJ, KERS_LOAD, KERS_INPUT, KERS_CHARGING, TYRE_WEAR[4], TYRE_DIRT[4], SUSP_DAMAGE[4], GEARBOX_DAMAGE, BODY_DAMAGE[4] km/h, ENGINE_LIFE 0–1000`. https://wiki.acmods.cn/en/car/instruments/inputs.html

### 3.4 Damage model → display mapping
Zones: front/rear/left/right body (max collision km/h per side), engine life, gearbox, 4× suspension, front/rear wing/aero. Live Telemetry chips: dim outline <5%, yellow 5–25%, red >25%, row hidden when undamaged. CMRT: pop-in on damage, auto-hide 5s, persistent if severe. Stock: silhouette zones yellow→orange→red (§1.1). Effects to hint: suspension = steering pull, engine = power loss, aero = balance/top-speed, tyre flat-spot = vibration/graining.

## 4. Typography / positions / behaviour
- Type: condensed sans / tabular numerals everywhere (AC stock ≈ Open Sans/Exo-like; community = Roboto Condensed/GT-style). Gear 48–72px bold, speed 24–32px, tyre psi/temp 11–14px semibold tabular, labels 9–10px uppercase letter-spaced `#9AA3AD`. White `#FFFFFF` primary on `#0B0E12B3`–`#101418CC` panels, 4–8px radius, 1px `#FFFFFF1F` border. No serif, no proportional digits (jitter).
- Positions (1080p defaults): tyres bottom-right above gear cluster *or* bottom-left; fuel+ERS integrated in bottom-centre/right dash bar, never top (eyes); damage top-centre transient or centre pop; app bar right edge. ACC fixed (not draggable, F2 cycles HUD modes, Insert=MFD); AC1 fully draggable/pinnable, scale + opacity configurable (Sidekick settings).
- Update rates: temps/pressure/ERS bar smooth ~10–20Hz visual (physics faster, lerp colour), psi 0.1 resolution, temp integer °C, wear integer %, fuel 0.1L. Flash only for: low fuel, lock-up, damage pop, shift. Dominant events (Sidekick): full-bar takeover message for PB/FFB clip/session ending — steal this pattern for `LOW FUEL`, `PUNCTURE`, `DAMAGE`.
- Glance order taught by guides: straights only — tyres → fuel → gap. https://solox.gg/acc-hud-explained/

## 5. Failed / moved
- Steam store screenshot fetch not used (search returned telemetry DLC, no HUD shot) — recorded, moved on. SOLOX images are real-car photos, not HUD — not downloaded. Facebook/Instagram results skipped (login-walled, low value).

## Replicate in WEB-AC:
1. **Tyre widget (default bottom-right, draggable, pinnable)**: 2×2 corner grid; each tyre = rounded rect (w≈34px h≈52px @1080p) split I/M/O 3 vertical strips coloured by surface temp + centre core band; psi (0.1) above, core °C inside, wear bar (4px, side) + % below, compound label under grid (`Slick M · 90°C ideal`). Colour via normalised scale §2.1 with per-compound `idealTemp/idealPsi`; fallback gradient §2.2. Text black/white by luminance. Dirt brown bottom overlay; lock yellow blink 4Hz; ABS white blink.
2. **Pressure encoding**: psi text coloured blue<95%/green 95–105%/red>105% of ideal; optionally ACC centre-bar-length trick. Tooltip/setup shows hot target table §3.1.
3. **Wear**: rescale raw 0.94–1.00 grip window → 0–100% displayed; green>75/yellow 40–75/red<40; flat-spot event flashes corner yellow/orange + dominant message.
4. **Fuel strip in dash bar**: `⛽ 42.3L · 15.0 laps · 2.81/lap · +3.2 finish`; `--` until lap 1 done; amber <3 laps, red flash <1 lap or short-for-finish; rolling 5-lap avg.
5. **ERS/KERS bar** (only if hybrid): above RPM bar, SoC fill green>50/yellow>20/red<20, turns blue while deploying, green pulse while charging, white tick=input, red tick=lap allowance; chips `ERS OT HEAT KMAX DRS(yellow/blue)`; P2P as bullets. Never show empty bar on ICE.
6. **Damage**: top-down SVG car silhouette, zones F/R/L/R/engine/gearbox/4×susp/wings; grey→yellow→orange→red; pop centre-top on impact, auto-hide 5s, persist if red/severe, `Ctrl+Q`-equivalent toggle + key to peek; compact 5-chip mode as alternative.
7. **Style tokens**: panel `#101418CC`, border `#FFFFFF1F`, radius 6px, tabular condensed sans, gear 56px/psi 13px/labels 10px uppercase `#9AA3AD`; scale 0.75/1/1.25/1.5 + opacity slider; all widgets draggable, positions persisted, right-edge app toggle rail to feel like AC1.
