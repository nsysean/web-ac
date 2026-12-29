# WEB-AC audit R2 — tyres / damage / fuel / ERS / flags / penalties / pit messages

Scope: recon only, no build changes. Compared
`recon/hud/tyres-damage-fuel-deep.md` + `recon/hud/flags-penalties-pit-ers-deep.md`
against `src/ui/hud.js` (988 lines), `src/ui/apps.js` (1362), `src/race/director.js`
(1168) as read 2026-12-30. "Absent" = absent from those three files; a game layer
elsewhere may supply `data.message` / `pitLimiter` / telemetry, but nothing in the
audited files produces or renders the missing items. Line refs are to that snapshot.
Severity: **P0** wrong/dead behaviour a driver will hit, **P1** visible clone
mismatch, **P2** polish/hex.

Headline: the tyre/damage/fuel *colour maths* in `apps.js` is largely recon-faithful;
the *geometry, defaults and honesty of the numbers* are not. Flags exist in the
director and are never rendered. There is no pit menu, no MFD and no ERS anywhere
in the three files.

---

## P0 — ranked functional mismatches

### 1. Director flags are produced, HUD never reads them (dead channel)
- Director computes session flag green/yellow/chequered + sector
  (`director.js:1111-1137`), per-entry black/blue/yellow/chequered (`:1139-1161`),
  emits `{type:'flag'}` events, exposes `lapInfo.flag/sessionFlag/flagSector`
  (`:364`) and `standings[].flag` (`:322`).
- `hud.js renderCentre` (`:895-941`) reads only `wrongWay`, `lap.penalty`,
  `pitLimiter`, `data.message`, final-lap/invalid/finish derivations. No `flag`,
  `sessionFlag` or `flagSector` read anywhere in `hud.js`/`apps.js`. No flag glyph,
  no top-centre banner (recon §1: 18–26%w × 5–8%h, y 4–10%), no AC1 top-left
  B/W flag + timer (x≈1.5%, glyph 70–95px).
- Correction: consume `lapInfo.flag/sessionFlag/flagSector` in `renderCentre`;
  banner top-centre 22%w (≈420×70px @1080p), flag icon 40–64px, title 28–44px;
  pinned penalty as second row; priority red > black/meatball > wrong-way >
  chequered > penalty > yellow > blue > white > green > info (flags-deep §2).

### 2. `inPit` is set once at spawn and never updated (director bug)
- `e.inPit = s.surface === 'pit'` occurs only in `_placeOnGrid` (`director.js:700`),
  called on first sight / during countdown. `_process` updates `e.surface`
  (`:779`) but not `e.inPit`.
- Consequences: pit-speeding penalty (`:836`), cut exemption (`:811`), yellow-flag
  exemption (`:852`), standings `PIT` tag (`apps.js:739,771`) and
  `lapInfo.inPit` all reflect the *spawn* surface for the whole session. A car
  gridded on track can speed through the pits unpenalised and be cut-penalised
  in the pit lane.
- Correction: `e.inPit = s.surface === 'pit'` in `_process` beside `:779`.

### 3. No pit menu, no MFD, no pit-limiter strip — pit lane is unusable UI
- Zero hits in the three files for quick-pit menu / MFD / presets. Recon clone
  target (flags-deep §3.1): `PRESETS 1 2 3 / GENERAL ADD LITERS +0 / TYRES
  COMPOUND NO CHANGE, PRESSURE LF/RF/LR/RR / REPAIR BODY/SUSPENSION/ENGINE
  NO|YES`, arrows/D-pad, auto-open in pit lane, vanish on exit, x=4% y=28%
  w=17% (325px), rows 26–30px.
- Limiter: director default `pitSpeedKmh=80` (`:146`) matches AC1 forced 80, but
  enforcement is a +5s time penalty for >85 km/h sustained 0.5s (`:836-848`),
  not a forced limiter, and HUD shows only a generic red `WARNING / Pit limiter`
  box (`hud.js:910`) when `data/state.pitLimiter` is supplied — the director
  never supplies it (it supplies `inPit`/`pitSpeedKmh`, unread by HUD). No
  speed-vs-limit strip adjacent to speedo (recon: 10–14%w × 3%h, y 82–88%,
  green under / red over).
- Correction: build §3.1 menu verbatim (service-time model labelled invented:
  base 3s + 0.35s/L + tyres 8s + body 10s + susp 12s + engine 15s, fuel∥tyres
  as max); limiter strip reading `lapInfo.inPit/pitSpeedKmh` + speed; decide
  forced-80 (AC1) vs manual+penalty and label it — currently neither.

### 4. ERS/KERS entirely absent; DRS is one lamp with inverted colour
- No ERS/KERS/MGU/SoC/deploy/regen code in any of the three files. Recon
  (flags-deep §5): SF15-T profiles verbatim `Charging/Balanced Low/Balanced
  High/Linear/Overtake/Top Speed/Hotlap`, Ctrl+1 regen 0–100% in 10 steps,
  Ctrl+2 delivery, Ctrl+3 MGU-H Motor/Battery, Ctrl+4 engine brake; dual bars
  SoC (green `#2ECC71` >50 / yellow 20–50 / red `#E10600` <20, blue `#2E7CF6`
  deploying) + yellow `#FFD400` allowance bar (≤4 MJ/lap, resets at S/F);
  chips `ERS/OT/HEAT/KMAX`; bar 230–350×10px, `SOC 73%`, `2.4/4.0 MJ`;
  hide on ICE-only cars.
- DRS exists only as a pedals-app lamp (`apps.js:558-560,1129-1132`), hidden
  until a `drs*` field appears, lit **yellow when open**. Recon: yellow
  `#FFD21F` = available, blue `#2E7CF6` = open. No available state, no chip in
  the main cluster (HUD strip has TC/ABS/BB/MAP/AUTO/STM only, `hud.js:782-800`).
- Correction: add ERS cluster to speedo strip (only if car reports hybrid),
  DRS lamp three-state dark/yellow-available/blue-open.

### 5. Fabricated telemetry presented as real (tyres, brakes, damage zones)
- No tyre temps → invented temp `ideal−14 + speed/slip/load` capped
  `ideal×1.25` (`apps.js:930-935`); scalar temp → invented corner spread and
  I/M/O `+3/+1/−3` (`:936-941`); no pressures → invented
  `ideal + (temp−ideal)×0.02 + [0,.1,−.2,−.1]` (`:938-940`); no brake temps →
  invented `110 + pedal×430/300 + speed×0.15` (`:960-961`, so brakes get
  *hotter* with speed on a straight, max front ≈600°C = never red); scalar
  damage → invented zone split front=100%, sides 55%, rear 35%… (`:1032-1042`);
  array damage → invented engine=0.7×front, gearbox=0.5×rear (`:1018-1020`).
  All rendered as exact `92°`, `26.5 psi +0.0`, zone % with no dim/placeholder.
- Correction: placeholder `—` / dimmed proxy styling when source absent (recon
  fuel `--` rule applied generally); never print invented psi/°C as measured.

### 6. Wear scale inverted if fed AC-style grip values
- Code assumes `tyreWear` 0=new, 1=worn: `life = 1 − frac(wear)` (`apps.js:941-942`),
  bar width = life%, text `life NN%`, colour green ≥98 / yellow ≥96 / red <96
  (`:969-972`). Recon §3: AC `tyreWear` is grip ≈0.995 fresh → 0.94 floor;
  scaled display `(wear−0.94)/0.06×100`, colours 98/96 raw. Fed a real AC value
  0.99, code shows life 1%, full red — exactly inverted. Fed percent 98, life 2%.
- Also missing: dirt bar (brown `#6B4A2B`, ×4), lock yellow blink 5Hz, ABS blue
  pulse, slip darkening, EOL estimate.
- Correction: name the input contract (`tyreLife01` vs AC grip); if grip,
  width = scaled 94–100 window, keep 98/96 colour thresholds on raw grip.

### 7. Jump start = double penalty; drive-throughs silently converted to time
- Jump start: +10s (≤3 laps) / +20s time (`director.js:662-680`) **and** a 5s
  slowdown from lights-out (`:417-420`) that cannot be given back
  (`penaltyReason!=='jumpStart'` guard, `:816`). Recon: DT served on first pit
  pass (flags-deep §2#16), pinned until served.
- Track-limits ladder: every 4th warning casual / 3rd strict (recon league
  models are 5-allowed-6th-DT or 3+DT with on-screen `n/5` count) → DT
  **converted immediately to +20s** (`:726-741`), no pinned banner, no
  laps-to-serve, no count shown (HUD never reads `warnings/cuts`).
  `apps.js` PEN tag keys on slowdown `penalty/penaltySec` only (`:740`), so
  +20s/+5s/jump-start time penalties (`penaltyTimeSec`) show **no PEN tag**.
- Correction: one penalty per offence; pinned DT row `DRIVE THROUGH — serve
  within N laps`; warning toast `TRACK LIMITS n/4`; PEN tag from
  `penaltyTimeSec>0 || penalty`.

### 8. Tyre/damage/session apps hidden by default; gone on mobile
- HUD mounts apps with `visible:['standings']` only (`hud.js:558`) — tyres,
  damage, pedals, session/fuel all off until the driver finds TYR/DMG/PED/SES
  toggles. At ≤820px `.ac-apps-slot{display:none}` (`hud.js:295`) removes even
  standings. Recon default HUD has tyres + fuel cluster always visible.
- Correction: default `['standings','tyres','session']` (damage pop transient,
  §11); mobile keep tyres+fuel, drop pedals first.

---

## P1 — thresholds, geometry, catalogue

### 9. Tyre geometry is an AC1 panel, not the ACC widget (and half scale)
| Element | Recon ACC @1080p | Code |
|---|---|---|
| Widget | 200×289px (10.4%w×26.8%h), bottom-right, transparent, no panel | in left apps stack (`hud.js:129-130`, x=1vw, top≈2.2vh+288px), panel `#101418CC`, w 238–300px; standalone `apps.js:58` right:12 top:76 w:252 |
| Tyre group | 67×67px, radius 8 | box ≈115×~85px in 2-col grid gap 6 (`apps.js:122`), radius 6, **whole box background temp-coloured** (`:944`) |
| Tread bar | 21×67, gap 2–3 | flex-1 × 34px high, gap 2, radius 3 (`:131-132`) — half height |
| Brake bar | 13×42 inboard | 8×24 (`:133`) — ~60% scale, inboard side correct |
| Psi | 18px white bold, rows *outside* axles (front above, rear below), only number | 10px inside box under bars, `26.5 psi +0.0 · life 99%`, coloured by pressure ramp (green text on green box at optimum) |
| Temp | no °C number in ACC | 16px `92°` headline per corner (`:129,945`) — AC1-detail behaviour in ACC clothing |
| Compound | `DRY n` / `WET`, 16px, between axles | `DRY/SOFT/MED/HARD/WET/INT/ROAD` 11px between axles (`:123,891-892`), no set number |
| Pad wear | red dot in brake bar <12.5mm | absent |

Middle-bar pressure offset: code `clamp(psi−ideal,−1.2,1.2)×5`, height
`34+offset×2` = ±12px on 34px (`apps.js:956-957`) vs recon ±6px on 67px
(≈±3px at code scale) — **4× too large**, bar height swings 22–46px.
I/M/O order: treads appended `[inner,middle,outer]` left-to-right for every
corner (`:476-481`), so on FL/RL the inner tread is farthest from the brake
bar — mirrored. Right corners correct, left corners wrong.
Correction: pick a mode — ACC transparent widget bottom-right at recon px, or
label current panel AC1-stock (155–190×175–215, §4) and move temp/psi/life
inside legitimately; fix offset to `×2.5` total (±3px @34px, ±6 @67px),
reverse tread order on left corners, psi white, delta as separate chip.

### 10. Colour-ramp thresholds vs recon bands
- **Temp ratio** (`apps.js:273-282`): stops 0.88 `#1B3FAE`, 0.98 `#2456E6`,
  0.995 `#00C2A8`, 1.000 `#00C533`, 1.008 `#77CB13`, 1.014 `#E8C832`,
  1.020 `#FF7A00`, 1.030 `#E10600`. Recon: blue <0.98, blue→green 0.98–1.00,
  green→red 1.00–1.02, red >1.02. Code: green is a single point (at ideal
  90°C, 89.6° teal → 90.0° green → 90.7° yellow-green: flicker, no plateau),
  orange *at* 1.02, red only at 1.03 (92.7°C). Fix: teal 0.990, green plateau
  0.998–1.004, yellow 1.012, orange 1.017, red 1.020.
- **Pressure ratio** (`:288-291`): 0.92 blue, 0.98 teal, 1.00 green, 1.03
  yellow, 1.05 red. Recon: blue <0.95, →green 0.95–1.00, →red 1.00–1.05.
  Code looks near-optimum at −0.5psi (0.98 teal) and has no orange stop.
  Fix: 0.95 blue, 0.985 teal, 1.00 green, 1.025 yellow, 1.04 orange, 1.05 red.
- **Brake** (`:294-297`): 80 `#1B3FAE`, 200 `#1E9BD8`, 400 green, 550 yellow
  `#FFD21F`, 650 red. Recon: blue <150, green peak ~400, red >600 (SimHub
  variant yellow 650–800/red ≥800 — do not merge; code is a hybrid of both).
  Green again a point; yellow at 550 is inside the operating window.
  Fix: 150 blue, 300 teal-green, 400–500 green plateau, 600 orange, 650 red —
  or adopt SimHub stops wholesale and label variant.
- **Damage** (`:302-308`): continuous ramp 0 `#D8DCE2`, 0.12 `#FFD21F`,
  0.45 `#FF7A00`, 0.75 `#E10600`. Recon discrete: susp/gearbox >0–0.25 yellow,
  0.25–0.60 orange, >0.60 red; body km/h >0–15/15–35/>35. Code array mapping
  km/h÷50 (`:1010-1013`) gives full yellow at 6 km/h, orange at 22.5, red at
  37.5; 0.25 zone value renders yellow-orange mix, 0.60 orange-red mix.
  Text thresholds do match (warn ≥0.25, bad ≥0.60, `apps.js:1079-1080`).
  Fix: stepped colour (0 pale / ≤0.25 yellow / ≤0.60 orange / >0.60 red),
  body km/h ÷35 with same steps; `ENGINE_LIFE` 1000→0 input currently
  `frac(800)=1` full red — handle explicitly (999–800 yellow, 800–400 orange,
  <400 red). Values ≤1.5 in BODY_DAMAGE array read as fraction (1 km/h = red).
- **Composite temp**: object corners use `0.75·core+0.25·mean(I,M,O)` ✓
  (`:831-834`); array corners `[i,m,o,core]` skip composite, core=raw/middle
  (`:820-824`); core missing but I/M/O present → NaN → proxy replaces real data.
  Surface-cap gradient `surface = ratio−0.008` (`:951-955`) is a fixed tint,
  not surface temp — acceptable clone, label it.
- **Compound ideals** (`:864-871`): wet 40°C/30.0psi (recon wet ~30°C,
  29.5–31.0 ✓ psi), soft 95 / med 90 / hard 85 all 26.5psi (ACC slick
  26.0–27.0, core 80–90 — soft 95 high), street 72/31.5 ✓, default 92/26.5.
  Scalar temps ignore compound ideal (forced 92, `:886`) — wet scalar 40°C
  renders stone-cold blue.

### 11. Damage display behaviour
Zones present (front/rear wings, nose, sides, cockpit, engine, gearbox,
4 wheels, `apps.js:510-525`) but engine sits *behind* cockpit (y62–74,
cockpit 36–62) vs recon engine centre-front; cockpit/chassis is an extra
zone; svg 52×91px persistent in stack vs recon pop centre-top y18–30%,
≈155px wide, auto-hide ~5s, persist if red, Ctrl+Q toggle / Ctrl+J peek.
Code: border flash 1.4s on jump >0.02 (`:1062-1064`), never hides, default
hidden (§8), `No damage` below 0.02 hides light damage, worst-zone + hint
text (`Severe — pit for repair` ≥0.6) is good and recon-consistent.
HUD duplicates it as `Dmg: NN%` + gradient bar (`hud.js:479-480,778-781`,
bad >0.6, no amber state) inside the fuel block — pick one.
Meatball (black+orange, severe damage, pit within 3 laps) absent; director
has no damage input at all.

### 12. Fuel: two systems that disagree
Apps session (`apps.js:1214-1305`) is close: `Fuel X.X l`, `Fuel/lap X.XX l`,
`Laps left` floored ✓ (35.0/1.88→18), `To finish +X.X l/OK`, warn <3 laps,
bad+blink <1, `--` until a lap is measured. Mismatches:
- Caller-provided `fuelPerLap` wins forever over measured (`:1256-1258`) —
  stale setup figure never updates. Recon: rolling measured average.
- Invalid/pit/out laps not excluded from consumption samples (`:1196-1212`);
  multi-lap gaps averaged into one sample; refuel re-baseline only vs
  lap-start baseline.
- To-finish: no margin (recon +1 lap sprint / 1.5–2 / 2–3 endurance), not
  rounded up to whole litres, no timed-race form (`ceil(timeLeft/avgLap)+1`),
  `progress` absent ⇒ overestimates by current-lap fraction (`:1283-1287`).
- Capacity defaults to invented 55L (`:1242`); fuel ≤1.0 read as fraction —
  0.8L remaining renders as 80% of tank.
HUD cluster (`hud.js:732-748,769-776`) contradicts it: `Laps:` = est. laps to
**1 decimal** (recon ACC integer floor), falling back to *race* laps remaining
when no consumption known (conflates two quantities); `Fuel/Lap:` = **% of
tank**, single last-lap sample, not X.XX l rolling; low warning = red blink
only when short-for-finish or tank <10% (recon amber <3 laps / red <1);
fuel bar always amber gradient `#c98a00→#ffd23e`, no state colour.
Geometry: fuel block 88px left of 196px dial, speedo `min(30vw,480px)`
min 352px (`hud.js:142`) ≈25%w×~28%h @1080p vs recon cluster 16–18%w×18%h;
labels `Fuel:/Laps:/Fuel/Lap:` match recon, values don't.
Correction: one fuel model (apps), HUD cluster mirrors it floored/X.XX l.

### 13. Message catalogue coverage (flags-deep §2, 22 items)
Present: wrong-way (persistent, blink 0.55s ≈1.8Hz ✓, but text
`! Wrong Way !` italic centre top-21% vs `WRONG WAY` large centre; and it
**suppresses** the penalty warning, `hud.js:912` — priority inversion),
final lap (`Final Lap` title-case toast 3.4s vs `FINAL LAP` 4s banner),
lap invalid (`Lap Invalid` vs verbatim `CUT DETECTED` + persistent red lap
time — invalid tag ✓ `hud.js:455,831`), finish (`Finish` + chequer strip vs
`CHEQUERED FLAG`, 3–5s linger ✓-ish), slow-down penalty text
(`Track limits — slow down (5s)` in red-header WARNING box centre-top vs
AC1 B/W flag top-left + timer / CSP banner; fixed 5s, never grows while
gaining — recon observed 5→18s; give-back at <55 km/h for 0.6s
`director.js:816-821` is far more lenient than "slow right down", no
advantage/lap-progress check), PIT/PEN/RET tags (priority RET>PEN>PIT>FIN,
`apps.js:771`; PIT yellow `#FFD21F`/black, FIN same yellow class).
Absent: yellow/double-yellow+sector, blue, white, red, green (director emits
green at GO, HUD ignores), B/W diagonal, black flag banner (DSQ exists,
no display), meatball, cut count `n/5`, yellow→green forgiveness graphic,
DT pinned, jump-start banner (only slowdown text), pit-limiter strip,
mandatory-stop indicator, low-fuel popup, setting-change toast (TC/ABS/map
changes silent), server/chat lines, `BOX BOX`.
Toast system (`hud.js:620-630`): single toast, fixed 3400ms for every type,
no queue/priority/pin, dedupe by exact text (a repeated identical message
never re-shows; countdown-in-text re-shows every second), type guessed by
regex, `warn` type has no CSS class (falls back to amber border `#ffb400` —
accidentally right), centre stack at top:21% (`:216`) collides with
countdown lights/warning/wrong-way/finish strip in one column; recon banner
y 4–10%, notices y 11–20%, centre 30–70% kept clear.
Director flag logic itself: yellow only for stopped car (>2s, after 20s,
was >80 km/h, now <10, `director.js:852-857`) — no slow/spin/crash-ahead,
no double yellow; blue threshold lapping car within 3% lap behind
(`:1144-1148`, no closing-speed check); session chequered as soon as leader
finishes makes **every** entry's flag chequered while still racing
(`:1115,1140`); per-entry yellow/chequered transitions emit no event
(only blue/black, `:1157`); black only via wrong-way DSQ (>100m and >5s ✓
threshold, `:874-876`), not ignored penalty. Cut detection >50 km/h +
0.4s off-track, lateral >halfWidth+1m (`:805-812`) — reasonable, but no
live off-track state exported for the forgiveness graphic.

### 14. Hex / token drift (P2)
Correct: panel `rgba(16,20,24,.80)`=#101418CC, border white .12≈#FFFFFF1F,
radius 6, label `#9AA3AD` (apps), optimum `#00C533`, cold `#2456E6`,
teal `#00C2A8`, yellow-hot `#E8C832`, orange-hot `#FF7A00` (in ramps),
red `#E10600`, damage-yellow `#FFD21F`, blue flag `#2E7CF6`.
Drift: apps orange token `#FF8C1A` (gaps) vs `#FF7A00`; warn `#FFB02E`,
bad `#FF5A5A`, good/wear `#2ECC71` (that's the ERS green) vs state green
`#00C853`; HUD greens `#2EE66B/#00E676/#00C853`, reds `#FF1744/#FF2A20/
#FF4B42`, amber `#FFB300` (R gear) vs `#FFB400` (toast) vs recon amber
`#FFB300`, flag yellow should be `#FFD400` not `#FFD21F`; HUD label
`#9AA7B4` vs `#9AA3AD`; HUD panel `rgba(10,14,20,.72–.58)` vs `#101418CC`;
fonts Barlow Condensed (hud) vs Arial Narrow (apps) — unify Roboto
Condensed/Arial Narrow tabular. Start lights: 5×46px ≈316px housing ✓
16%w but y=21% vs recon 10–16%, and GO lights all five **green**
(`hud.js:900-902`) — AC is lights-out, no green.

---

## What already matches (keep)
Composite-temp formula (object path), ratio-based colour model, tread+brake
bar concept with surface caps, compound label between axles, damage zone set
+ worst-zone hints, apps fuel fields/floor/warn thresholds/`--` rule,
5-lap rolling consumption, director pit speed 80 default, wrong-way
100m/5s black-flag threshold, slowdown give-back concept, PIT tag,
panel/border/radius tokens, tabular numerals.

Fix order for build:
1. `director.js`: update `inPit` in `_process` (one line, unblocks pit/cut/yellow/tag logic).
2. `hud.js`: render director flags — top-centre banner + pinned penalty row + priority resolver; stop wrong-way suppressing penalty; toast queue with per-type linger (flag instant-off, final lap 4s, info 3s, DT/black pinned).
3. Pit: AC1 quick-pit menu verbatim (§3.1 rows/presets) auto-open in lane + limiter strip (speed vs 80, green/red) reading `lapInfo.inPit/pitSpeedKmh`; BOX BOX + low-fuel popup via same message system.
4. Penalties: single penalty per offence (jump start = DT-or-time, not both), warning count `n/4` toast, DT pinned with laps-to-serve instead of silent +20s, PEN tag from `penaltyTimeSec`, slowdown grows while gaining / stricter give-back.
5. Defaults: apps visible `standings+tyres+session`; damage as centre-top pop (5s, persist-if-red, Ctrl+Q/J); mobile keeps tyres+fuel.
6. Tyres: choose ACC widget geometry (200×289 bottom-right transparent, psi outside, `DRY n`, no °C/life) or relabel AC1 panel; fix middle-bar offset ×¼, left-corner tread mirroring, white psi, pad-wear dot; placeholder instead of fabricated temps/pressures/brakes.
7. Thresholds: temp plateau + red at 1.02, pressure blue <0.95 + orange stop, brake green plateau/red >600, damage stepped colours + ENGINE_LIFE mapping, wear contract (grip 94–100 scaled vs life01) + dirt/lock/ABS indicators.
8. Fuel: single model — measured rolling wins over provided, exclude invalid/pit laps, HUD cluster floored laps + X.XX l, amber <3 / red <1 in both places, to-finish margin + timed-race form, no invented 55L capacity.
9. ERS/DRS: SoC + allowance bars, profile names/chips, hide on ICE; DRS dark/yellow-available/blue-open in cluster and pedals.
10. Tokens: unify hex set (§14) and condensed tabular font across hud/apps; lights-out instead of green GO lamps, banner/lights y-positions to recon %.
