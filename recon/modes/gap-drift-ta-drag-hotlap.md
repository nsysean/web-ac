# Gap audit — Drift / Time Attack / Drag / Hotlap vs build (Wave3 R6)

Sources: `drift-scoring-deep.md`, `timeattack-drag-hotlap-deep.md` (this folder).
Build inspected: `src/race/{director,timing,ghost,ai}.js`, `src/ui/{hud,apps,deltaBar,select,menu,results}.js`,
`src/core/{game,settings}.js`, `src/data/{tracks,cars}.js`, `src/world/track.js`, `src/physics/{vehicle,collision}.js`.
Labels carry over: Kunos publishes no drift/TA formula — constants marked FITTED/inferred are
recon fits to observed anchors, **not** AC internals; do not ship them labelled as AC's.

## Verdict

| Mode | In build? | State |
|---|---|---|
| Drift | **No** | No mode id, scorer, HUD, track, or results. Only a drift *car* (`bmw-m3-e30-drift`) and an orange results colour/label stub. |
| Time Attack | **No — silently aliased to Hotlap** | `timeattack → timetrial` in director + settings; game/select don't even alias it (falls back to `race`). No gates/clock/points/penalties. |
| Drag | **No** | No mode id anywhere; unknown mode → `race`. No strip track (builder is closed-loop only), tree, staging, RT/ET, splits, series. |
| Hotlap | Yes, as `timetrial` | Real and mostly sound (director invalid + LapTimer delta + PB ghost), but ghost validity, PB wiring, sector colours, and start procedure have concrete faults (§3). |

Canonical modes are hard-coded as exactly four — `practice|timetrial|race|quali` — in
`settings.js:24` (`RACE_MODES`), `game.js:979` (`_normalizeConfig`, unknown → `race`),
`game.js:924` (`showSelect`), `select.js:35-40` (`MODES`), `menu.js:52-57` (`MENU_ITEMS`),
`director.js:104` (`normalizeMode`, unknown → `race`). Every new mode must be added in all six
places plus `SOLO_MODES` (`select.js:47`), loading-screen label/colour (`game.js:1227-28`),
pause/results, or it will silently degrade to a grid race. That silent fallback is itself a bug
for any future mode string: prefer an explicit error in dev builds.

---

## 1. Ranked missing / wrong (all four modes)

### P0 — mode does not exist / wrong session runs
1. **Drift absent end-to-end.** No scorer state machine, no chain/combo/level/timer, no HUD stack,
   no drift playground layout, no medal/points results (`results.js:100,143` has only
   `drift:'#e8710a'` + label; `isTimed` excludes it, so it would render as a classification).
2. **Time Attack aliased away.** `director.js:104` and `settings.js:148` map `timeattack→timetrial`;
   `game.js:977-979` and `select.js:41-45` lack the alias, so a TA request via game/select becomes
   a **race with 11 opponents**. No 3-gate lap, calibration lap, countdown, improvement bonus,
   slow/off-track/contact point penalties, or TA HUD.
3. **Drag absent end-to-end.** No straight/strip geometry: `world/track.js` builds only a *closed*
   Catmull-Rom loop (`checkpoints=[0.25,0.5,0.75]` hardcoded, line 663), `data/tracks.js` has
   3 circuits (Monza/Spa/Brands Indy), none a strip or drift layout. No lanes, beams, tree,
   launch procedure, RT/ET/trap/splits, false-start, best-of-N, or 1-AI pairing
   (`game.js:984` opponents default is 11 or 0; select caps solo at 0, race at 11 — no "exactly 1").
4. **No mode entry points.** Menu (`menu.js:52-57`) and Quick Drive (`select.js:35-40`) offer only
   Practice/Hotlap/Race/Weekend; CM list is Practice, Trackday, Hotlap, Time Attack, Drift, Drag,
   Race, Weekend. No rules-summary card per mode (gates/tree/ghost/invalid) before launch.

### P1 — wrong behaviour in what exists (Hotlap, §3 detail)
5. **Invalid lap can become the ghost + game best.** `game.js:1955-1963` calls
   `ghostRecorder.finishLap(last)` with no `{valid}` flag and updates `this.bestLapTime` from
   `info.lastLapMs` unconditionally; director sets `lastLapMs` even for invalid laps
   (`director.js:909-914`, only `bestLapMs` is protected). A cut lap that is fastest therefore
   overwrites the PB ghost. This is the single worst hotlap fault.
6. **Ghost clock starts at GO, not at S/F.** `game.js:1909,1932,1985`: recording/playback use
   `raceTime - _lapStartRaceTime`, reset at countdown end (grid slot, behind the line) and at
   lap-change *detection* (polled every 3 steps, `game.js:1938`), not the interpolated crossing.
   First lap is offset by grid-to-line time; every lap carries up to ~3 physics steps of skew
   vs the ghost's own lap time. Director/LapTimer interpolate crossings — game ignores that.
7. **PB never reaches HUD/results.** `settings.js:439-505` has per-car/track best-lap storage and
   `hud.js:820-821` renders a PB row, but nothing in `game.js` loads/saves it or passes
   `pbMs` in `_hudData()` (`game.js:2020-2061`) — PB row is permanently `--:--.---`, delta is
   vs session best only, no PB delta/ghost-time label. Ghost best (`ghostPlayer.bestLapMs`)
   is likewise never surfaced.
8. **Delta bar not told about invalid/out-lap.** `hud.js:672` calls `deltaBar.update(deltaMs)`
   with no opts, though `deltaBar.js:13-15,442-460` supports `{invalid, outLap, reference}`.
   Spec: grey + INVALID tag on cut lap, hidden on out-lap. Currently delta stays green/red on an
   invalid lap (timing panel does show red current + INVALID tag, `hud.js:822-824` — good).
9. **Invalid detection is centre-point, delayed, speed-gated — not `allowedTyresOut=2`.**
   `director.js:806-818`: invalid only if surface ∈ grass/gravel/sand/runoff **or**
   |lateral| > width/2+1.0 m, **and** gaining progress, **and** speed > 50 km/h, sustained
   > 0.4 s. AC: >2 wheels on invalid surface for >~0.1 s, instantly, regardless of gain/speed.
   Consequences: slow cuts, stopped-on-grass, and 4-wheels-off-but-centre-inside never invalidate;
   kerb/apron legality is whatever `sampleSurface` calls it, with no per-surface `valid|kerb|invalid`
   tag and no wheel positions at all. Also missing: last-corner cut invalidating the *next* lap,
   pit-entry/reset/teleport invalidating current lap (`backToPits`/`resetCar`, `game.js:1348-1368,1584-1608`,
   only try optional director hooks that don't exist), wrong-way threshold is 1.2 s sustained
   (`director.js:873-879`) vs instant-ish AC.
10. **4 sectors, no sector times/colours in HUD.** Track checkpoints `[0.25,0.5,0.75]`
    (`track.js:663`) override LapTimer's `[0.33,0.66]`, giving 4 sectors; TA needs exactly 3 gates
    (S/F + 2). `director.lapInfo` exposes only sector index/count, not sector times, best sectors,
    or theoretical best (LapTimer computes them; director swallows them, `director.js:1001-1025`).
    HUD sector dots (`hud.js:835-849`) show only done=green/current=yellow — no purple session-best /
    green PB / yellow slower / red invalid, no sector time readout. Results theoretical-best stat
    (`results.js:306-308`) is dead: `_resultsData()` (`game.js:1430-1436`) never supplies it.

### P2 — missing polish / wrong defaults
11. **Hotlap start procedure:** standing grid slot + 0.6 s countdown (`game.js:1198`), laps=999
    shown as `Lap n/999` in HUD (`hud.js:808-809`, total not suppressed for open sessions).
    AC hotlap: flying start/teleport-to-start or pit out-lap, unlimited laps, restart/return-to-pits.
    No teleport-to-start action; opponents not force-zeroed in `_normalizeConfig` if config passes
    them (select sends 0, a hand config can put AI in a hotlap; ghost still records).
12. **Ghost presentation:** fixed opacity 0.35 (`game.js:1177`), no fade — `ghostFadeOpacity`
    (12 m→4 m) exists in `ghost.js` but is never called; no opacity/advantage settings
    (`new Ghost()` defaults, `game.js:1169-1170`; advantage 0 vs CM-recommended 2–3 s);
    wheel spin zeroed every frame (`game.js:1992-1993`) despite ghost recording `wheelSpin`;
    ghost key is `trackId:carId` only — no layout dimension (fine while 1 layout/track, breaks
    when drift/drag layouts land). Recording itself is right: 20 Hz, valid-only API, PB-only
    replace, localStorage persist, vanish after line (`ghost.js:42-57`).
13. **Results screen is classification-shaped for all modes.** Hotlap shows `P1`, "Fastest lap of
    the session", 1-row table; no valid/invalid lap list, no PB-vs-session, no medal. Drift/TA/drag
    need points/level, points/gates, and timeslip/series results respectively — none exist.
14. **No persistence for mode records:** drift best points/level, TA best points, drag best ET/RT,
    medals — no keys in `settings.js` (only best lap, itself unwired, #7). No achievements
    (drift level 10/25/50/100, combo 10/25/50; TA 1/10 laps; hotlap 1/10 valid laps).
15. **Cars/tracks for the modes:** only 1 of 5 stock drift cars exists (E30 Drift, correct
    343 hp/1150 kg/55° lock, `cars.js:325-355`); missing E92 Drift, Z4 Drift, AE86 Drift,
    Supra MKIV Drift. No drift setup preset (SV tyres 31/34 psi, camber 2.4/0.5, toe 20/5,
    locked diff, TC/ESC off) applied on drift entry — assists come from global settings
    (`game.js:1119-1125`), default TC on + stability 0.5, which fights drifting. None of the
    7 drift-suitable layouts (Drift playground, Silverstone Int., Highlands Short/Drift, Magione,
    Vallelunga, Black Cat Short) exist; Brands Indy is the only short/tight stand-in.
16. **Reusable physics hooks exist but are unexposed to race layer:** vehicle state has
    `vx/vz/heading/speedKmh/yawRate/slipAngleF/R/handbrake/surface/offTrack/damage`
    (`vehicle.js:697-723`) — body slip = atan2(lateral, longitudinal) is derivable, but director
    only receives `{x,z,speedKmh,progress,lateral,surface}`. Collision events carry
    `impactSpeed` (`collision.js:22-25,421`) but never reach director/game mode logic
    (needed for drift chain-void + TA contact penalty). AI has no launch/reaction model
    (drag) and no yield/traffic behaviour (trackday, out of scope here).

### Already correct — keep
Director lap validation (checkpoint-skip lap not counted, cut lap can't pollute `bestLapMs`,
practice/TT invalid-only vs race slowdown), LapTimer interpolated crossings + sample-based delta +
predicted/pacing/theoretical, ghost module spec compliance, HUD invalid tag + red current +
purple best/green PB colours, delta-bar sign convention (green right when gaining) and ±1 s
saturation, E30 Drift spec, solo opponents=0/laps=999 from select.

---

## 2. Exact scoring / HUD specs to build

### 2.1 Drift
Loop: timed endless run; sustained slip accrues unbanked `+BONUS` chain; **bank only on controlled
end** (straighten/controlled stop); **spin, off-track, or wall contact voids whole chain + combo**.
Banking fills level bar → level+1 → +time. Timer 0.0 mid-chain: run survives while chain alive;
bank that levels up restores time, else run ends when chain ends. Higher level = more points needed.

```ts
DriftConfig = {
  slipOnDeg: 12, slipOffDeg: 8, minSpeedKmh: 20, angleCapDeg: 60,   // FITTED thresholds
  k: 0.55,  // rate = k*sin(min(slip,cap))*speedKmh*comboMult  (45°/60km/h ≈ 23/s base)
  comboMult: c => Math.min(1 + 0.25*(c-1), 10),  // FITTED placeholder, unverified vs x5 anchor
  comboOnTransition: true,   // sign(slip) flip while drifting, min 0.4 s per side; snaking farms it
  bankGraceS: 0.5,           // slip<8° this long (or speed<5 km/h) => bank
  voidOn: ['spin: slip>100° or yaw-rate spike', '>=3 wheels off', 'impact > threshold'],
  levelCumPts: L => Math.round(70 * L**1.91),  // FITTED 4-anchor: L6≈2,140 L19≈19,300 L50≈123k
  startTimeS: 60, timePerLevelS: L => Math.max(10, 30 - 0.3*L),  // UNVERIFIED seconds
  goldPts: 25000, silverPts: 15000, bronzePts: 7500,  // gold documented; silver/bronze 60/30% guess
  styleTags: ['SMOKE'],      // only verified tag — do not invent ANGLE/SPEED
}
// IDLE -> DRIFTING(chain+=rate*dt, combo++ on flip)
//      -> BANKED(points+=chain; while points>=levelCumPts(level+1): level++, time+=timePerLevelS)
//      |  VOID(chain=0, combo=0);  run ends when time<=0 and not DRIFTING.
```
Anchors to hit in tuning: L19 at ~19.2k banked, L50 at 120–125k, central-oval drift 500–600 pts,
linked lap 20–24k, gold 25k in a few minutes, 38-combo chain ~10.5k possible, multi-level bank
allowed (inferred). Combo display: console shows count (`38 COMBO`), PC shows multiplier (`x5`) —
pick count (console clone) and show multiplier only if sourced. Unknowns not to fabricate: exact
slip threshold, off-track wheel count, style-tag list, silver/bronze, per-level seconds.

HUD (console left-stack, % of 1280×720; pick this one, not PC top-bar): panel x 4.7–30.8%.
Header row y 15.7–19.5% white bg/black bold italic `LEVEL` | `TIME LEFT` slash divider; level/time
y 19.5–24% green `#57F65C`–`#5BF464`, level numeral red `#E02020`-ish, time white outline digits;
`POINTS` label y 24–28% white/black; score y 28–35% white on `#222C21` + right cell `+10548 BONUS`
green on dark translucent; combo y 35–41% orange `#F28C28` star cell + `38 COMBO` white on dark
grey; style y 41–47% pale-blue icon cell + `SMOKE` on `#3A3A3A`. Minimap bottom-left, speedo
bottom-right. Level progress = (points+chain) vs `levelCumPts(level+1)`, green when bank would
level up. Labels ~1.8% H, score numerals ~3.5% H, bold condensed italic numerals.
Tracks: Drift playground (0.8 km outer loop + 1.3 km/14-turn inner + central oval), then
Silverstone-Int-like snaking circuit. Entry preset: E30 Drift, least-grip tyres 31/34 psi,
TC/ESC off, manual, long gearing (2nd gear whole track).

### 2.2 Time Attack
Loop: solo, **3 checkpoints/lap** at sector lines (S/F + 2; invisible in vanilla — optional
posts/paint as labelled readability deviation), countdown clock. **Lap 1 calibrates** (record
sector bases, no points); from lap 2, bonus points **and** bonus time are functions of
**improvement vs previous lap's same sector** + remaining time, with time shaved each lap.
The perverse slow-start incentive is the mode's identity — reproduce it; any pace floor is a
labelled deviation. End: clock 0 before a gate, total points = score. Anchors: 1–2 s/sector
improvement ≈ 700–850 pt/gate (screenshot +819 pt, +3.1 s, clock 48.652 s); flat-out consistent
≈ +1…82 pt/gate, ~4,500 total, dies ~lap 6; slow-start ~12,000 total = gold scale; optimal gate
crossing 2–5 s left on clock; 10 laps = mastery achievement.

```ts
gates = [0, 1/3, 2/3] spline (track sector lines if defined)   // NOT current [0.25,0.5,0.75]
lap1: record sector_base[i], no points, clock = sum(sectors)*1.1
gate i (lap>=2):
  improve  = prev_sector_time[i] - sector_time[i]
  gate_pts = clamp(60 + 380*improve, 0, 900)   // inferred; 0s->60, 1.5s->630, 2s->820
  budget_next = prev_sector_time[next] * 0.98   // 2%/lap shave
  clock += max(0, budget_next - expected_next) + clamp(improve, 0, 3)
  if clock_at_gate < 2: gate_pts *= 0.6;  if > 8: gate_pts *= 0.7
penalties: off-track -50/event, contact -100, <97 km/h on straight >2 s: -10/s + warning flash
           // offences documented (screenshot cumulative -22); per-incident values inferred
```
HUD (measured): top bar x 36–82% W, y 7.5–16% H, 3 cells, dark grey `rgba(70,75,80,.85)`, square,
2 px white dividers — stopwatch + `48.652"` (3dp, `"` suffix, red <5 s), trophy + `2578 pt`,
yellow warning triangle + `-22` red. CHECKPOINT banner x 37–81%, y 16–20%, red gradient, white
italic bold caps. Bonus panel x 38–64%, y 20–27%, white 85%, green `+3.1"` / `+819pt`.
Numerals ≈3.2% H, tabular.

### 2.3 Drag
Vanilla AC is primitive (400 m + 1000 m, vs 1 AI, ~1.2 s AI reaction, no tree/beams/splits,
series length unverified) — build the NHRA/DragRacePro spec and label it as such; add 1/8 mi.
Tree: pre-stage beam ~180 mm behind line, stage beam on line (shallow/deep staging matters),
courtesy staging, stage timeout ~7 s, random hold after both staged, **pro tree .400** (all ambers
together, green +0.400 s) / **sportsman .500** (ambers 0.500 s apart) selectable. Red light =
leave beam before green = foul/loss (both early: last to leave gets green). **RT** = green →
tyre clears beam (.000 perfect, negative = red), not part of **ET** = leave beam → finish;
heads-up winner = lowest RT+ET. Trap speed = avg over final 66 ft/20 m. Splits: 60 ft (18.3 m),
330 ft (100.6 m), 1/8 mi (201.2 m), 1000 ft (304.8 m), 1/4 mi (402.3 m) with speed. Bracket/
dial-in (handicap = dial difference, breakout loses, package = RT+(ET−dial)) = stretch.
Launch: hold brake+throttle, release accounting rollout+response (~0.1–0.3 s before green);
wheelspin costs the 60 ft. AI RT difficulty distribution (easy 0.35±0.15, pro 0.08±0.05,
inferred; label deviation from vanilla 1.2 s). Series best-of-5/7 selectable, do not hard-code
"first to 7" as fact.
HUD (DragRacePro): left/right timeslip panels x 0–9.5% / 90.5–100% W, y 5–42% H, black, rows
Dial, +/−, Pack, RT (green), 60′, 330′, 1/8, speed, TT (yellow); top-centre stage indicator
x 42–58%, y 5–15% (names, yellow pre-stage/stage dots, `PRE STAGE / STAGE`); working 3D tree
between lanes ahead. Needs open-strip track type in builder (lanes, beams, shutdown area) —
closed-loop spline + progress/lateral model does not cover it; director needs a linear-distance
mode, not lap progress.

### 2.4 Hotlap (fix spec for existing `timetrial`)
Solo, unlimited laps, score = single best **valid** lap; session best + all-time PB per
car/track/layout persisted; flying start/teleport-to-start + return-to-pits + restart;
min-fuel/soft-tyre session options for gold runs; medal target times in special events
(silver ≈ gold +1.5–2%, bronze +3–4%, inferred pattern).
Invalid instantly on: >2 wheels on invalid surface (`allowedTyresOut=2`, `-1` disables; kerbs/
aprons legal per surface tag), last-corner cut (next lap invalid too), pit entry/lane, reset/
teleport, wrong way. Contact alone does **not** invalidate. Show red lap time + INVALID tag
immediately, grey delta, never update best/PB/ghost. Delta vs session best **and** PB (label
reference), green ahead/red behind, hidden on out-lap/before first valid lap; sector colours
purple session-best, green PB, yellow slower, red invalid; format `M:SS.mmm`, delta signed 2–3dp
with deadband. No fixed top bar — floating timing/delta/minimap/speedo apps + ghost.
Ghost: hotlap only, after first valid lap, PB reference; record 20–30 Hz (pos/heading/steer/
wheel speeds), playback synced to S/F crossing + advantage offset (slider, 2–3 s recommended),
opacity slider 0–1 default ~0.45, fade 12 m→4 m to 0, no collision, replace only on valid faster
lap, persist per car/track/layout, show ghost lap time + delta, deletable per record.

---

## Fix order for build:
1. **Mode plumbing first:** add `drift|timeattack|drag` (+ `trackday` later) to all six hard-coded
   mode lists, `SOLO_MODES`, loading/results/pause labels+colours, menu + Quick Drive cards with
   rules blurbs; make unknown modes fail loudly in dev instead of silently becoming `race`;
   remove `timeattack→timetrial` aliases. Force opponents per mode in `_normalizeConfig`
   (drift/TA/hotlap 0, drag exactly 1).
2. **Hotlap correctness (small, high value):** pass validity into ghost finish + game best
   (director lap event `invalid` flag), start ghost/delta clocks at interpolated S/F crossing,
   wire settings PB load/save + `pbMs`/ghost-time into HUD, pass `{invalid,outLap,reference}` to
   delta bar, expose sector times/best/theoretical from director, suppress `/999` lap total,
   apply ghost fade + opacity/advantage settings, stop zeroing wheel spin.
3. **Shared validity system:** surface tags `valid|kerb|invalid` + wheel-position sampling +
   `allowedTyresOut=2` (>0.1 s) replacing centre-point/0.4 s/>50 km/h rule; next-lap invalidation
   on last-corner cut; reset/pit/teleport invalidates. Drift void + TA penalties consume the same
   off-track/contact (`impactSpeed`) events — plumb vehicle state + collision events into race layer.
4. **Drift mode:** pure scorer module (config + state machine §2.1, node-testable like director),
   console left-stack HUD, drift entry preset (E30, TC/ESC off), results (points/level/combo/medal)
   + record persistence; Brands Indy as interim layout, Drift playground geometry next.
5. **Time Attack mode:** 3-gate sector definition per track (replace `[0.25,0.5,0.75]` for TA;
   keep 4-sector timing elsewhere only if deliberate), calibration lap + improvement bonus/penalty
   scorer (§2.2), top-bar + checkpoint banner HUD, points results + persistence.
6. **Drag mode (largest):** open-strip track type (400 m/1000 m/1/8 mi, lanes, beams, tree mesh),
   linear-distance director path, staging/tree/RT/ET/splits state machine (§2.3), AI launch RT
   model, timeslip HUD, best-of-N series results + ET/RT records; bracket/dial-in last.
7. **Content + records:** remaining drift cars (E92/Z4/AE86/Supra Drift), drift layouts
   (Silverstone Int.-like first), medal thresholds per event, achievements, ghost key gains
   layout dimension before multi-layout tracks ship.
