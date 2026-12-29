# WEB-AC Recon R2 WEB-AC — Tyres / Damage / Fuel HUD (deep, exact-clone)

Reference only, under `recon/` only. Builds on `tyres-damage-fuel-ers.md` (read first). AC1=Assetto Corsa, ACC=Competizione. **Published** = stated by Kunos/app docs; **Sampled** = pixel-sampled from saved reference images; **Clone spec** = WEB-AC value chosen to reproduce the look where no published pixel/hex exists — never present clone spec as Kunos-published.

## 1. ACC tyre widget — exact geometry (the canonical clone target)

Layout, bottom-right, no panel chrome in normal view (transparent over track; grey rounded panel in crops is the setup/dash backdrop): front psi row on top, front tyre pair, compound/set label centred between axles (`DRY 50`, `DRY 4`, `DRY 1`; wets unnumbered), rear tyre pair, rear psi row underneath. Left pair = left side of car, right pair = right side. Each tyre = **3 vertical rounded bars** (inner/middle/outer tread) + **1 small vertical brake bar inboard of each tyre** (4 brake bars total, paired in the centre gap). Psi is the only number per tyre, 1 decimal + ` psi`, white bold condensed with dark outline/shadow. No °C number, no wear number in ACC — wear only on setup screen after returning to pits (Kunos/Aris, Drivers Guide).

Measured from saved crop `tyres-deep-acc-optimum.jpg` (312×451 px, proportions are scale-free):

| Element | % of widget W | % of widget H | Clone px @ widget 200×289 (1080p) |
|---|---:|---:|---:|
| Widget aspect | 100 | 144.5 (H=1.445·W) | 200×289 |
| Each tyre group (3 bars) | ~33.7 | ~23.3 | 67×67 |
| Each tread bar | ~10.3 (3 bars + 2×~1% dark separators) | 23.3 | 21×67, gap 2–3 |
| Each brake bar | ~6.4 | ~14–16 (centred on tyre height) | 13×42 |
| Centre gap incl. 2 brake bars | ~24–28 | — | ~52 |
| Psi text height | — | ~6.2 | ~18 px font, tabular |
| Compound label (`DRY n`) | centred | ~5.5, between axles | ~16 px bold |
| Outer corner radius, tyre group | ~4 | ~2.7 | 8 px; inner bar corners square-ish |
| Axle vertical gap (label band) | — | ~13 | ~38 |

Pressure encoding (published): middle bar **length/offset** vs inner+outer — raised/longer = over-pressure, sunken/shorter = under-pressure, flush = optimum. Clone mapping (labelled, no published px/psi): `offsetPx = clamp((psi − idealMid)/1.0, −1.2, +1.2) × 6` at 200 px widget width (i.e. ±0.1 psi ≈ 0.6 px, ±1.0 psi ≈ 6 px ≈ 9% of tyre height; crop shows ~10–14 px at 312 px width for ~+1.3 psi over the then-27.3–27.8 optimum, consistent). Apply offset to top edge and extend bottom edge by same amount (bar grows, not just translates) — over crop bars are visibly taller, under crop middle bars shorter.
Brake bars: colour = disc temp, blue on straights is normal, want green under braking, yellow slight at front at end of braking zone, red = fade + heats tyre air/pressure. Brake-pad wear: red dot in centre of brake visualisation when pads <12.5 mm (threshold raised from 10.0 mm in ACC 1.7.7; replace for next stint).
Colour split within a bar (published): bar centre = core temp colour, bar edges = surface temp colour — implement as vertical gradient edge→core→edge, or 3-stop gradient top(surface)/mid(core)/bottom(surface) as seen in crops (teal caps on green bars).

### 1.1 ACC sizes as % of screen (clone spec, HUD scale = 100%)
ACC has a global race-HUD widget scale option (added 1.0.7); widgets are fixed-position, not draggable. At 1920×1080, 100% scale, reproduce: tyre widget **~10.4% W × ~26.8% H** (200×289 px), right margin ~1.0% W, bottom margin ~2% H, sitting left/above the gear-speed-fuel cluster; gear/fuel cluster ~16–18% W × ~18% H bottom-right corner. Scale all by `hudScale` (offer 70/85/100/115/130%). On ultrawide anchor to right edge, do not stretch. These % are clone targets from crop aspect + typical 1080p screenshots, not Kunos-published.

## 2. Colour thresholds + hex

### 2.1 Sampled hex (from saved images, JPEG — ±few units)
| State | Sample | Source image |
|---|---|---|
| ACC optimum green (bar core) | `#01C533` / `#00C532` | acc-optimum / acc-trophi |
| ACC warming teal (surface cap, cold side) | `#02D2AE` / `#00D0AB` | acc-trophi FL |
| ACC hot yellow-green | `#77CB13` | acc-trophi RR |
| ACC brake cold blue | `#1E9BD8`-ish front, deep blue `#2B2BD8`-ish rear (visual) | acc-under |
| Live Telemetry pressure-hot orange icon/text | `#FF5500` | live-wheel (25.1 psi) |
| Live Telemetry suspension-hot orange | `#FF5500` | live-wheel |
| Live Telemetry tyre green (76 °C core, F1 soft) | pale mint `#7FE8B0`-ish silhouette (visual; centre sample contaminated by load circle) | live-wheel |

### 2.2 Canonical clone palette (use these exact tokens)
| Token | Hex | Use |
|---|---|---|
| cold-deep | `#1B3FAE` | stone cold / brake <150 °C |
| cold | `#2456E6` | below window |
| warming | `#00C2A8` | teal transition (sampled family) |
| optimum | `#00C533` | ACC green (sampled) |
| hot-yellow | `#E8C832` | initial overheating |
| hot-orange | `#FF7A00` | too hot, grip falling |
| cooked-red | `#E10600` | melted / fade / kaput |
| damage-yellow | `#FFD21F` | light damage |
| panel | `#101418CC` | AC1 app panel (alpha 0.80) |
| border | `#FFFFFF1F` | 1 px app border |
| label-grey | `#9AA3AD` | 9–10 px uppercase labels |
| dirt-brown | `#6B4A2B` | tyre dirt overlay |
| text | `#FFFFFF`, outline `#00000099` 1 px | psi/numbers over track |

### 2.3 Normalised thresholds (published, AC1 community standard — the correct model)
Colour is relative to compound ideal, never absolute °C alone. Composite temp = `0.75·core + 0.25·mean(I,M,O)` (Sidekick, proTyres, Live Telemetry all use this).
- Temperature ratio `r = composite / idealTemp` (Live Telemetry, vs `tyres.ini` PERFORMANCE_CURVE): `r<0.98` blue; `0.98–1.00` blue→green; `1.00–1.02` green→red (through yellow/orange); `r>1.02` red. proTyres equivalent in grip terms: blue→red = 98–100–98% of optimal grip.
- Pressure ratio `p = psi / PRESSURE_IDEAL`: `p<0.95` blue; `0.95–1.00` blue→green; `1.00–1.05` green→red; `p>1.05` red. proTyres also draws target lines at ideal ±2 psi and shows signed delta under psi; Sidekick optional delta-from-ideal display (target ≈0.0, typical lap swing −0.7…+0.4 psi).
- Sidekick transition widths (published defaults, user-configurable): temperature colour transition range **20 °C**, pressure **4 psi** around ideal; smooth interpolation, not steps.
- Brake disc (Live Telemetry Evo): blue <~150 °C, white/green operating window (peak ~400 °C), red >~600 °C fade. SimHub preset variant: blue <200, green 200–650, yellow 650–800, red ≥800 °C — record as variant, do not merge.
- Absolute fallback (GT slick, ideal ≈85–90 °C): ≤40 `#1B3FAE`, 55 `#2456E6`, 65 `#00C2A8`, 75–95 `#00C533` plateau (ACC optimum core 80–90 °C, works 70–100, <70 graining, >100 blistering), 100 `#E8C832`, 105 `#FF7A00`, ≥110 `#E10600`. Wet optimum ~30 °C, street ~65–80 °C — hence per-compound ideal is mandatory.
- I/M/O spread target: inside 5–10 °C hotter than outside (ACC guides say keep I–O within 10–15 °C); middle hotter = over-inflated, middle cooler = under-inflated.
- Hot psi targets: ACC v1.9+ slick **26.0–27.0** all classes (older DHE 27.3–27.8, DHD2 27.6–28.0, GT4 old 26.8–27.4), wet **29.5–31.0**; adjust cold −0.1 psi per +1 °C ambient/track. AC1 families: GT3 26–28, LMP 24–27, formula 21–24, semi-slick/TCR 28–31, street 30–33, wet 28–32.

## 3. Wear scale (exact — three published systems, do not conflate)
AC1 `tyreWear` is grip/health, not % remaining: fresh ≈0.995, climbs to 1.00 in warm-up, then falls; useful window only ~0.06 below peak. Stock AC Tyres bar height = virtual km (distance-equivalent), not wear %.
1. **Kunos/RaceEssentials/Sidekick scale**: bar scaled **94%→100%** (customisable floor); colours: 100/99/98% green, 97/96% yellow, <96% red. Displayed scaled % = `clamp((wear−0.94)/0.06,0,1)×100`.
2. **proTyres**: 3 levels green/yellow/red = 100/98/96% grip (optional EOL scale 100–98–96–94%, or 100–98–96–91%); plus learned end-of-life distance estimate (starts adapting once wear <100%, per car/track/compound).
3. **Live Telemetry self-calibrating**: pin 100% at per-wheel session peak, retreat over 0.06 window below peak. Version difference recorded: Evo docs green >75% of window, yellow 40–75%, red <40%; current Live Telemetry 1.8.5 docs green top 50%, yellow 20–50%, red <20%. WEB-AC: use Evo 75/40 (more warning) and note variant.
Also: dirt bar rises from bottom, scaled ×4 (full ≈ dirtyLevel 0.25); lock = yellow blink 5 Hz (0.1 s period, +0.5 s tail), ABS active = blue pulse at car `RATE_HZ`, neutral white; proTyres brake-slip box yellow/orange/red 3 levels (kerbs/gravel can false-trigger). Slip darkens RaceEssentials wear bars.

## 4. App fields + sizes % screen (clone spec unless published)
| App | Size @1080p (%W×%H) | Fields (exact) |
|---|---|---|
| ACC tyre widget | 10.4×26.8 | 4× psi (0.1), 4×3 tread bars, 4 brake bars, `DRY n`/`WET`, pad red dot <12.5 mm |
| ACC gear/fuel cluster | ~17×18 | gear, speed, RPM arc, TC/ABS/BB/map, fuel L + laps + fuel/lap (see §5), lights/wiper icons |
| AC1 stock Tyres | ~8–10×16–20 (155–190×175–215 px) | 2×2 tyre silhouettes temp-coloured, wear/virtual-km bar, I/M/O on variants; draggable/pinnable |
| AC1 stock Essentials | ~14×14 bottom-right | gear huge, speed, RPM, fuel L + icon, TC/ABS/BB |
| Sidekick bar | ~38–46×4.5–6 bottom-centre | always gear/speed/RPM-light + ERS bar; 5 sections Alt+A, Alt+S cycles: times / deltas / lap-pos-time / fuel / tyres(wear·temps·pressures·ideals); dominant-event takeover |
| proTyres | ~11×20 | per tyre I/M/O+avg boxes, range bar in working window, psi + signed delta + ±2 psi lines, wear 3-level bar, EOL bar, slip box; units psi/bar/kPa |
| Live Telemetry wheel ×4 | each corner cluster ~14×34 (ultrawide shot; FHD scale ×0.75, 1440p ×1.0, UHD ×1.5) | silhouette (camber-rotated, tilt ×2 in Evo), I/M/O numbers top strip, core °C centre, load circle (saturates ~5200 N Evo), wear bar+label, pressure icon+psi, dirt, suspension travel % + height mm, FL/FR/RL/RR + compound 3-char (SOF/MED/HAR/INT/WET) |
| Live Telemetry engine | ~30×9 bottom-centre | HP, gear, speed, RPM, boost bar, BAT SoC bar (green >50/yellow 20–50/red <20), chips PIT/TC/ABS/DRS/ERS, `FUEL X.X L`, `BBIAS NN%F` |
| LapAlly tyre window | ~13×22 | temps, pressures, wear, brake temps, lock/slip, compound, lap count |
| LapAlly fuel window | ~13×18 | level L+%, pit-window estimate, current-lap usage, saving calc, 5-lap rolling avg, all-time car/track avg |
| Damage (stock/CMRT/LapAlly) | ~9×16 centre-top transient | silhouette zones §6; CMRT invisible→show 5 s→persist if severe |

Typography: tabular condensed sans; psi 16–18 px bold @1080p ACC, tyre °C 12–14, labels 9–10 uppercase `#9AA3AD`, gear 56–72. AC1 panels radius 6–8 px, panel `#101418CC`, border `#FFFFFF1F`. ACC: no panel, white text + shadow directly on track.

## 5. Fuel — fields and calculations (exact)
Fields: `Fuel: X.X l` | `Laps: N` (integer) | `Fuel/Lap: X.XX l` — sampled in `tyres-deep-acc-trophi.jpg`: 35.0 l, 18 laps, 1.88 l/lap (35.0/1.88=18.6 → laps shown floored to 18). Sidekick section 4 cycle: current fuel → consumption/lap → laps completable → (race only) fuel required to finish → top-up needed if short. LapAlly adds %, pit window, current-lap usage, saving target, 5-lap rolling + all-time averages.
Formulas:
- `consPerLap` = mean of completed valid laps (ACC HUD figure is rolling/session average, not last lap; Sidekick/LapAlly: blank/`--` until 1 completed lap; pit-lane entry invalidates lap for fuel calc; out/in/AI laps excluded).
- `lapsRemaining = fuelNow / consPerLap` (display floor for integer laps, 1 decimal in detailed apps).
- Lap race: `fuelToFinish = consPerLap × lapsRemainingInRace` (count current lap fraction: `× (lapsLeft − lapProgress)` clone refinement); `topUp = max(0, fuelToFinish + margin − fuelNow)`, red if >0.
- Timed race: `raceLaps = ceil(timeLeft / avgLapTime) + 1` (leader finishes lap after clock; +1 formation lap if applicable); then as lap race. LapAlly timed estimate uses all-time valid-lap average or 5-lap rolling average, configurable/manual override.
- Pre-race load: `fuel = raceLaps × consPerLap + margin`; margin 1 lap sprint (<30 min), 1.5–2 laps 30–90 min, 2–3 laps/stint endurance. Worked: 60 min, 2:18.0 lap, 2.9 l/lap → ceil(3600/138)=27 +1 =28 laps ×2.9=81.2 +2.9 margin ≈84–87 l. Pit add: `add = neededForRemaining + margin − fuelInTank`, round up to whole litres (ACC MFD `Fuel to add`).
- Saving target (LapAlly-style): `targetCons = fuelNow / lapsToFinish`; show delta vs current cons (e.g. −0.12 l/lap needed), green if current ≤ target.
- Warnings: amber <3 laps, red flash <1 lap or short-for-finish (clone thresholds; LapAlly threshold + flash rate configurable; SimHub dash variant: bar yellow <25%, red <15%, laps red <2, low-fuel blink at ≤6% or <2.0 laps — guard `laps>0` so pre-data 0 doesn't flash).
- Update consumption at line crossing only; fuel litres live 0.1 l. Consumption varies with engine map, tow, lift-and-coast — recompute rolling, never single-lap. Fuel mass ~0.75 kg/l (10 kg ≈0.03–0.05 s/lap GT3) for setup tooltip.

## 6. Damage — zones, raw ranges, display mapping
Raw inputs (CSP instrument inputs, published): `BODY_DAMAGE[4]` = max collision speed per side km/h (0=front,1=rear,2=left,3=right), `SUSP_DAMAGE[4]` 0–1, `GEARBOX_DAMAGE` 0–1, `ENGINE_LIFE` 0–1000 (1000=fresh), `TYRE_WEAR[4]`, `TYRE_DIRT[4]`. ACC damage is accumulative (1.2 rework: repeated small hits accumulate, paint-trading threshold, reduced front/rear cone); mechanical = bodywork/suspension/aero/tyres, visual = bodywork/windows/lights; heavy suspension (or lights at night/wet) = black-orange flag, pit within 3 laps or DQ.
Display zones (stock silhouette, top-down car): front wing/nose, rear wing, left body, right body, engine (centre-front), gearbox (centre), 4× suspension corners, 4× tyre corners (yellowing = flat-spot/graining). Compact variant: 5 chips F/R/L/R/Centre, hidden when undamaged.
Colour mapping (clone spec on published yellow/orange/red semantics): undamaged pale outline `#D8DCE2` on `#101418CC`; light `#FFD21F`; bad `#FF7A00`; kaput `#E10600`. Thresholds: body 0 km/h grey, >0–15 yellow, 15–35 orange, >35 red; suspension/gearbox 0 grey, >0–0.25 yellow, 0.25–0.60 orange, >0.60 red; engine life 1000 grey, 999–800 yellow, 800–400 orange, <400 red. Live Telemetry chip variant: dim <5%, yellow 5–25%, red >25%. Behaviour: pop centre/upper-centre on impact, auto-hide ~5 s, persist if any red/severe, `Ctrl+Q` toggle stock displayer, `Ctrl+J` peek few seconds; CMRT advises Ctrl+Q stock off when using CMRT Damage. Hint effects: suspension=steering pull, engine=power loss, aero=balance/top-speed, flat-spot=vibration. Repair adds pit time beyond ~30 s standard tyre+fuel stop (ACC).

## 7. Failed / moved (recorded)
- Sidekick promo + settings images: HTTP 404 direct (repeat of prior wave) — recorded, moved on; fields taken from OverTake text/readme.
- No Kunos-published ACC widget pixel size or hex found — geometry/%/hex above are measured/sampled/clone-labelled, not invented as official.
- ACC in-car dash crop (trophi) is not a HUD screenshot — used only for field format + sampled green/teal, not screen %.
- Facebook/Instagram/GT7-manual results skipped (login-walled or wrong game).

## Replicate in WEB-AC:
1. ACC mode tyre widget bottom-right, 200×289 px @1080p (10.4%×26.8%), transparent, psi rows outside, `DRY n` centre, 3 tread bars/tyre (21×67, gap 2–3, radius 8) + inboard brake bars 13×42; middle-bar offset `clamp((psi−idealMid),−1.2,1.2)×6 px`; bar gradient surface→core→surface; pad red dot <12.5 mm; global HUD scale 70–130%.
2. Colour engine: composite `0.75·core+0.25·mean(I,M,O)`; temp ratio bands 0.98/1.00/1.02, pressure ratio bands 0.95/1.00/1.05, smooth RGB interpolation through `#2456E6→#00C2A8→#00C533→#E8C832→#FF7A00→#E10600`; Sidekick widths 20 °C / 4 psi as smoothing option; per-compound idealTemp/idealPsi table (ACC slick 26.0–27.0 psi/80–90 °C, wet 29.5–31.0/~30 °C).
3. AC1 mode: draggable 2×2 stock Tyres panel `#101418CC` radius 6 + Sidekick-style bottom bar (Alt+A/Alt+S, 5 sections, dominant-event takeover) + proTyres detail toggle (I/M/O boxes, psi delta, ±2 psi lines, EOL).
4. Wear: scaled 94–100% bar, green ≥98 / yellow 96–98 / red <96 raw; self-calibrating peak option with 75/40 window colours; dirt brown bottom overlay ×4; lock yellow 5 Hz, ABS blue pulse.
5. Fuel strip: `Fuel X.X l · Laps N (floor) · Fuel/Lap X.XX l · +X.X to finish`; `--` until lap 1; invalid/pit laps excluded; timed-race `ceil(t/lap)+1`; margin 1/1.5–2/2–3 laps by duration; amber <3 laps, red flash <1/short; saving-target delta.
6. Damage silhouette top-down SVG, zones F/R/L/R/engine/gearbox/4×susp/wings/tyres, thresholds §6, pop-on-impact auto-hide 5 s persist-if-red, Ctrl+Q/Ctrl+J equivalents, 5-chip compact mode.
7. Brake bars blue <150 / green ~400 peak / red >600 °C; never show wear °C numbers in ACC mode, always show them in AC1 detail mode — that contrast is the clone.
