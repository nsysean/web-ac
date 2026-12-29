# Drift scoring EXACT — WEB-AC recon (Wave2 R6)

Reference only, inside `recon/` only. Vanilla Assetto Corsa (Kunos) Drift mode +
drift Special Events. **Kunos publishes no internal formula** — every constant
below is labelled DOCUMENTED / OBSERVED (screenshot/guide) / FITTED (derived
here from numeric anchors, not AC source). Do not ship fitted constants as "AC's".

## 0. Failures / unknowns (recorded, not filled)
- Search rate-limited (HTTP 429) after 4 queries on 2026-12-30; follow-up queries
  (CSP/Python drift-app source, achievement table, track lengths, medal table)
  FAILED and were not retried. Exact slip-angle threshold, spin/off-track wheel
  count, style-tag list beyond `SMOKE`, bronze/silver medal points, and per-level
  time-bonus seconds remain UNVERIFIED.
- Two HUD generations disagree (PC top-bar vs console left-stack, §4) and timers
  disagree (129" at Level 6 PC vs ~58 s console vs ~25 s at Level 2–3): likely
  version/event differences. Do not merge into one "exact" timer.

## 1. Core loop (DOCUMENTED)
Timed endless run. Drift (sustained slip while moving) accrues unbanked
`+BONUS` chain; **bank only on controlled end** (straighten / controlled stop);
**spin, off-track, or wall contact voids the whole unbanked chain** and resets
combo. Banking enough fills the level bar → LEVEL+1 → **+time**. Timer may hit
0.0 mid-chain: run survives while chain alive; if the banked chain fills the
green bar you level up and time is restored, else run ends when chain ends.
Higher level = more points needed for next level.
Sources: trophieshunter Drift Master; TrueAchievements Drift walkthrough.

## 2. Points formula — evidence and fit
DOCUMENTED qualitative law only: "more points for a tighter [greater] angle and
greater speed"; gaining points on HUD is the test that slip counts as drifting;
snaking (left-right transitions on a straight, rear stepping out slightly)
accrues points and combo. No published coefficients, angle cap, or speed cap.

Numeric anchors (OBSERVED):
| Anchor | Value |
|---|---|
| Console HUD screenshot | LEVEL 19, TIME LEFT 0.0, POINTS 19242, +10548 BONUS, 38 COMBO, tag SMOKE, 40 km/h, gear 2 |
| PC HUD screenshot | COMBO x5, 129", 2350 pt, +2171 chain, Level 6 bar |
| Video summary (Supra MKIV, Drift track) | Level 2→3, timer ~25 s, points 234→665, combo x2→x3, tag SMOKE, 30–45 mph (48–72 km/h), gear 2 |
| Video summary (E30 chase) | TIME LEFT from ~58 s, BONUS accumulating |
| Guide | ~120,000 pts to reach Level 50; 5–6 laps Silverstone International, bank ≥1×/lap |
| Guide (alt) | Level 50 = 125k pts, ~30 min drifting |
| Prior recon guide figure | drift Special Event gold = 25,000 pts; central oval handbrake drifts ~500–600 pts each |
| Achievements (prior recon) | level 10/25/50/100; combo 10/25/50 in a session |

### Level curve FIT (new, from anchors above)
Cumulative banked points to *be at* level L fits a near-quadratic:
`C(L) ≈ 70 · L^1.91` — check: C(2)=263 (obs. crossing 234→665 at L2→3 ✓),
C(3)=570 ✓, C(6)=2,140 (obs. 2,350 pt at Level 6 ✓), C(19)=19,300
(obs. 19,242 banked at LEVEL 19 ✓✓), C(50)=123,000 (guide 120–125k ✓).
This 4-anchor fit is strong evidence the real curve is ~quadratic in L
(e.g. increment per level ≈ 140·L^0.91 ≈ 135·L pts: L6→~810, L19→~2,570,
L49→~6,600). FITTED, ±10%; exact Kunos table unknown.
Corollary: at LEVEL 19 the +10,548 chain, if banked (total 29,790), crosses
C(20)=21,300 and C(21)=23,400 and C(22)=25,600, C(23)=27,900 — i.e. ~4 level-ups
at once if multi-level banking is allowed (UNVERIFIED whether AC grants all).

### Accrual rate FIT (for WEB-AC tuning, not AC)
Constraints: one central-oval drift ≈500–600; a linked Silverstone Int. lap
≈20–24k (120k / 5–6 laps, banking ≥1×/lap, combo-inflated); gold 25k ≈ a few
minutes skilled. A rate law consistent with all three:
`rate = k · sin(min(slip,60°)) · speed_kmh · combo_mult`, k≈0.5–0.6
→ 45°/60 km/h ≈ 21–25 pts/s base; ×combo 5 ≈ 110/s; 10 s linked ≈ 1,100.
Snaking at small angle (~15°) / 50 km/h ≈ 7/s base but combo climbs fast —
matches guides calling it the easy farm. Thresholds FITTED: drifting if
slip >~12° and speed >~20 km/h (a community CSP drift HUD uses 12–80° and
>20 km/h for drift timing — mod, not Kunos); clean end slip <8° for ~0.5 s.

## 3. Combo
- DOCUMENTED: each direction change while still sliding = +1 combo ("each
  change of direction will count as a drift which adds to your combo meter,
  and each drift will add its own points"); snaking is fastest combo farm;
  50 combo achievable in one session alongside Level 50 run.
- OBSERVED display: console `38 COMBO` (count) vs PC `x 5` / video `x2, x3`
  (multiplier-style). Whether multiplier = combo count, or a capped function
  of it, is UNVERIFIED. Chain +10,548 at 38 combo vs +2,171 at x5 is consistent
  with multiplier growing with combo but does not pin the function.
- Combo/chain reset together on void; banking also resets both (inferred from
  "bank at least once a lap" advice + HUD chain returning to +0).

## 4. HUD measurements (OBSERVED, 1280×720 screenshots, % of screen)
### 4a. Console left-stack (`drift-deep-hud-console-level19.jpg`)
Panel x 4.7–30.8% (60–394 px, green-row bbox measured), rows top→bottom:
| Row | y % | Content | Colours (sampled) |
|---|---|---|---|
| Header | ~15.7–19.5% | `LEVEL` left, `TIME LEFT` right, diagonal slash divider | white `#FFFFFF`-ish bg, black bold italic text |
| Level/time | ~19.5–24% | `19` red, `0.0` white outline digits | saturated green bg sampled `#57F65C`–`#5BF464`; level numeral red `#E02020`-ish |
| Label | ~24–28% | `POINTS` | white bg, black text |
| Score | ~28–35% | `19242` white on near-black `#222C21`; right cell `+10548 BONUS` green text on dark translucent `#274F11`-ish | |
| Combo | ~35–41% | orange star icon cell + `38 COMBO` white on dark grey | star cell orange `#F28C28`-ish |
| Style | ~41–47% | pale-blue icon cell + `SMOKE` white on dark grey `#3A3A3A`-ish | |
Minimap bottom-left (~4–19% x, 62–97% y, white outline, red position dot);
speedo bottom-right: `40 km/h`, big gear `2`, white arc. Font: bold condensed
sans, italic numerals; labels ~1.8% of screen height, score numerals ~3.5%.

### 4b. PC top-bar (`drift-deep-hud-pc-topbar.jpg`, older/different build)
Single black translucent bar x ~23–76%, y ~5–15%: cells
`★★★ COMBO  x 5` | stopwatch icon `129"` | trophy icon `2350 pt` | `+ 2171`
yellow `#FFD800`-ish | red circular drift icon. Under it a level bar
x ~35–64%, y ~13–15%: green `#2FA84F`-ish fill left ~55%, yellow remainder,
tiny centred label `Level 6`. Bar bg sampled `#010101`–`#030303` (near-black,
~85% opacity). White text; chain value is the only yellow element.
**WEB-AC should pick ONE: console left-stack is the clearer exact-clone target.**

## 5. Drift tracks / layouts (DOCUMENTED)
Base-game Drift-Mode-suitable layouts (ProGameGuides list): **Drift** (Kunos
playground: arcing outer loop for long sustained drifts + tight inner
"spaghetti" roads + small central oval — the 500–600 pt/drift farm spot;
many routes, no single racing line), **Silverstone International** (beginner,
long straights = snaking/combo farm, fast corner entries), **Highlands Short**
(small, accuracy), **Highlands Drift** (longer, bendy straights, linked
combos), **Magione** (mid-length, 2 straights + winding half), **Vallelunga**
(10 twisty back-section corners, high combo ceiling), **Black Cat County
Short** (longest/hardest, switchbacks). Drift-track geometry scale (mod
layouts derived from it): outer tri-oval loop 0.8 km / 3 corners; inner karting
route 1.3 km / 14 turns — good scale anchors for a WEB-AC Drift playground.
Images: `drift-deep-track-*.jpg` (7).

## 6. Car setup for drift (DOCUMENTED)
Stock drift cars: BMW M3 E30 Drift (easiest, base), E92 Drift, Z4 Drift,
Toyota AE86 Drift, Supra MKIV Drift (624 bhp class; prior recon specs).
- Tyres: least-grip compound — Street 90s (SV) on E30 mandatory per OverTake;
  grip order US>SS>S>M>H slicks, SM semi, ST street, SV street-90s. Pressures
  E30 beginner: **31 psi front / 34 psi rear** (OverTake); general rule front at
  ideal delta +0, rear >4 psi over ideal (less rear grip); older advice front
  1.8–2.5 bar, rear max. Supra guide: Street (ST), TC off, assists otherwise on.
- Alignment E30 beginner (AC slider units as published): camber front 2.4 /
  rear 0.5, toe front 20 / rear 5, dampers/aero stock. Pro/VDC direction:
  front camber −4…−6.5°, rear ~0° under throttle (+0.5° static), front toe-out
  ~−0.3°, rear toe-in 0…+0.30°, caster +6…+10°.
- Diff: locked/2-way — power lock 80–100%, coast 70–90% (generic guide);
  power↑ = more angle eagerness, coast↓ = easier transitions, preload↑ =
  stability >120 km/h. E30 Drift has locked diff + S54 swap (343 bhp/1,150 kg).
- Gearing: long, ≤4 gears used, whole Drift track in 2nd; manual; snaking in
  2nd. Turbo 100% if fitted. Brake bias rearward (footbrake induces rotation);
  handbrake tap to initiate. Steering 900° rotation matched to car lock;
  controller alternative (guide): vibration 80%, speed sensitivity 100%,
  steering speed 25%, deadzone 4%, filter 82%, gamma 1.5.
- Assists: TC/ESC off (mandatory feel); ABS off commonly; stability 50% as
  learning ramp then 0% (community advice).

## Replicate in WEB-AC:
Scoring engine spec (single config object, all constants tunable):
```ts
DriftConfig = {
  slipOnDeg: 12, slipOffDeg: 8, minSpeedKmh: 20, angleCapDeg: 60,
  k: 0.55,                       // rate = k*sin(min(slip,cap))*speedKmh*comboMult
  comboMult: c => Math.min(1 + 0.25*(c-1), 10), // FITTED placeholder; verify vs x5/+2171
  comboOnTransition: true,       // sign(slip) flip while drifting, min 0.4s per side
  bankGraceS: 0.5,               // slip<offDeg this long (or speed<5) => bank chain
  voidOn: ['spin(slip>100deg|yawRate spike)','>=3 wheels off','impact>threshold'],
  levelCumPts: L => Math.round(70 * Math.pow(L, 1.91)), // FITTED 4-anchor curve
  startTimeS: 60, timePerLevelS: L => Math.max(10, 30 - 0.3*L), // UNVERIFIED seconds
  timerZeroMidChain: 'survive-until-chain-ends; level-up on bank restores time',
  goldPts: 25000, silverPts: 15000, bronzePts: 7500, // gold documented, others 60/30% guess
  styleTags: ['SMOKE'],          // only verified tag; add ANGLE/SPEED only if sourced
}
State machine: IDLE -> DRIFTING(chain+=rate*dt, combo on flip) -> BANKED(points+=chain,
  while points>=levelCumPts(level+1): level++, time+=timePerLevelS) | VOID(chain=0)
  -> run ends when time<=0 and not DRIFTING.
HUD (console clone): left stack x4.7% w26.1%: LEVEL/TIME LEFT header (white/black),
green #57F65C level+time row (red level numeral), POINTS label, score row
(white-on-#222C21 + green +BONUS cell), orange-star COMBO row, SMOKE style row;
level progress = (points+chain) vs levelCumPts(level+1), green when bank would level up.
Tracks: Drift playground (0.8km outer loop + 1.3km/14-turn inner + central oval),
Silverstone-Int-like snaking circuit, Highlands-Short/Drift, Magione, Vallelunga,
Black-Cat-Short analogues. Cars: E30-Drift default (343bhp/1150kg, SV tyres
31/34psi, camber 2.4/0.5, toe 20/5, locked diff, 900deg lock, TC off, 2nd-gear gearing).
Acceptance anchors: L19 at ~19.2k banked, L50 at 120–125k, oval drift 500–600,
linked lap 20–24k, gold 25k in a few minutes, 38-combo chain ~10.5k possible.
```
