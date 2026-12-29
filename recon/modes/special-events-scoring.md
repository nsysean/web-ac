# Assetto Corsa — Special Events / Drift / Time Attack / Hotlap scoring

Reference only (vanilla AC, Kunos, 2014; console/Ultimate same logic). Exact internal
formulas are not published by Kunos — below separates **observed/documented** behaviour
from **inferred formula** suitable for WEB-AC. Do not present inferred constants as AC's.

## 1. Mode taxonomy

Store listing modes: Free Practice, Race vs AI, Career, Custom Championship, Online,
**HotLap, Time Attack, Special Events, Drift**, Drag. Special Events = fixed
car+track(+layout/weather/assists preset) one-off challenges in 4 families — **Race,
Hotlap, Drift, Time Attack** — each graded Bronze/Silver/Gold; career single events
reuse the same grading, championships are points-tally series instead
([2Game/Steam copy](https://www.2game.com/ko-kr/product/assetto-corsa-steam-key),
[PSNProfiles guide](https://psnprofiles.com/guide/21698-assetto-corsa-ultimate-edition-trophy-guide),
[TrueAchievements: You Are Special!](https://www.trueachievements.com/a220267/you-are-special-achievement)).

Achievement scaffold mirrors the structure and is a useful completeness checklist:
silver-on-all / gold-on-all per family — Drifter/Drift King, Fast!/Faster! (hotlap),
Victory!/Track King (race), Time Attacker/OutATime, plus You Are Special! = gold on
all special events; Pro Driver = gold all career series
([GameFAQs PC achievements](https://gamefaqs.gamespot.com:443/pc/655568-assetto-corsa/achievements)).

Representative base-game special events (name — car / track):
- Drift: Drift Legend — BMW M3 E30 Drift / Drift; KS Approved — E30 Drift / Vallelunga
  Club; Will it drift? — KTM X-Bow R / Drift; Oversteering Hard — BMW M3 E92 Drift /
  Magione; It might do it — Ferrari 458 Italia / Silverstone International;
  Rolling — E30 Drift / Drift.
- Time Attack: Pro Attitude — Tatuus FA01 / Vallelunga; Arcadia — McLaren MP4-12C /
  Monza 1966; Empire Challenge — P4/5 Competizione / Silverstone GP; Dark Side —
  Lotus Exige Scura / Imola; Austrian Bow — KTM X-Bow R / Mugello; Modern Run —
  Lotus Exos 125 S1 / Magione; Vintage Run, My precious — Ford GT40 / Zandvoort.
- Hotlap: German Fury — BMW M3 E92 Drift / Magione; A whole new toy — RUF RT12 R /
  Zandvoort; Look at me! — Abarth 500 Assetto Corse / Magione; + many DLC events.
  (Lists: TrueAchievements above; note PC achievement text sometimes names a different
  car than console guide, e.g. Drift Legend E30 Group A @ Imola — verify per-platform
  before hard-coding an event table.)

## 2. Drift mode (standalone + drift special events)

### Loop / rules (documented)
- Timed endless run. HUD top-left: `LEVEL n`, `TIME LEFT s.s`, `POINTS total`,
  `+BONUS` (current unbanked chain), `n COMBO`, style tag (e.g. `SMOKE`); progress
  bar under LEVEL fills toward next level (green segment = level-up secured).
  See `../images/modes/events-drift-hud-level19.jpg` (LEVEL 19, TIME LEFT 0.0,
  POINTS 19242, +10548 BONUS, 38 COMBO) and `events-drift-hud-cockpit.jpg`.
- A drift = sustained slip angle while moving; points accrue continuously, faster at
  **greater angle and greater speed** (no published coefficients; community: angle ×
  wheel speed × absolute speed). Direction change while still sliding increments
  **combo** (each transition = +1 combo, raising multiplier on subsequent points);
  "snaking" left-right on a straight is the canonical combo farm
  ([PistonHeads weekly challenge](https://www.pistonheads.com/gassing/topic.asp?h=0&f=108&t=1618321&i=80),
  [TrueAchievements Drift walkthrough](https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/5)).
- **Banking:** chain/BONUS is only added to POINTS on a controlled end of the drift
  (straighten/stop cleanly). **Spin, off-track (grass), or wall contact voids the
  whole unbanked chain** — combo resets, points lost. This risk/reward is the mode.
- **Level/time:** banking enough points fills the bar → LEVEL+1 and **+time** added.
  Higher level = more points needed per level (escalating requirement). Timer may hit
  0.0 mid-chain: run continues while chain alive; if chain banks past the green
  threshold you level up and time is restored, else run ends when chain ends
  ([Drift Master guide](https://trophieshunter.com/games/assetto-corsa-xbox/achievements/drift-master)).
- Scale anchors: ~120,000 pts ≈ level 50 (≈5–6 laps Silverstone International in
  E30 Drift, banking ≥1×/lap); achievements at level 10/25/50/100 (Rookie/Driver/
  Master/king) and combo 10/25/50 in a session (Combo Rookie/Driver/Master).
- Drift special-event medals: **gold = 25,000 pts** per base drift event (guide
  figure); small central loop on Drift track yields ~500–600 pts/drift handbrake
  slides, enough if banked consistently
  ([Drift King guide](https://trophieshunter.com/games/assetto-corsa-xbox/achievements/drift-king)).
  Bronze/silver thresholds not reliably published — treat as fractions (see §5).

### Inferred formula for WEB-AC (tune to anchors above)
```
slip = |atan2(v_lat, v_fwd)| (deg); drifting if slip>~12° and speed>~20 km/h for >0.3s
rate_pts_per_s = k * sin(min(slip,60°)) * speed_kmh        # k≈0.55 → ~90°/60kmh ≈ 30/s base
chain += rate * dt * combo_multiplier
combo_multiplier = 1 + 0.25*(combo-1), cap ~x5..x10        # combo++ on sign(slip) flip while drifting
on clean end (slip<8° for 0.5s or speed<5): POINTS += chain; chain=0; combo=0
on spin (slip>~100°/yaw-rate spike) | 3+ wheels off | impact: chain=0 (lost), combo=0
level_req(n) ≈ 800 * n^1.15  pts banked cumulative-ish; level-up: time += max(10, 30-0.3n)s
start time ≈ 60s (HUD examples show ~25–58s remaining mid-run)
```
Calibrate k so a good linked lap ≈ 15–25k and 25k gold ≈ 2–4 min skilled play.

## 3. Time Attack (standalone + TA special events) — checkpoint/gate scoring

Not fastest-lap: arcade checkpoint survival. Documented behaviour
([Steam: Time Attack – Please Explain](https://steamcommunity.com/app/244210/discussions/0/558747287779496655/),
[Steam guide: Essential Guide for Time Attack](https://steamcommunity.com/sharedfiles/filedetails/?id=3653894957),
[OutATime guide](https://trophieshunter.com/games/assetto-corsa-xbox/achievements/outatime),
[Time Attack Master](https://www.trueachievements.com/a220238/time-attack-master-achievement)):

- Track split into sectors by **checkpoint gates** (typically 3/lap, at sector lines).
  Countdown clock runs; crossing a gate **adds bonus time + points**, amount based on
  **improvement vs your previous lap's time for that sector** and time remaining —
  not absolute pace. First lap calibrates sector baselines.
- **Perverse incentive (famous):** flat-out lap 1 ⇒ tiny/no improvement later ⇒
  bonus shrinks (examples: +82, even +1 pt/gate; ±0.1s/gate at consistent 1:44 pace),
  clock starves, run dies ~lap 6. Optimal: start deliberately slow, improve
  **1–2 s/sector/lap**, cross each gate with **~2–5 s left** on clock ⇒
  **~700–800 pts/gate**, ~12,000 pts/run easily, gold reachable cruising; a gold run
  can have a *slower* best lap than a bronze flat-out run.
- Penalties: off-track and car damage **subtract points**; driving too slowly
  (near-stop on straights, <~60 mph/97 km/h on straights per guide) triggers
  slow-penalty (added v0.20 "penalty for going too slow"); <2 s remaining at gate
  also reduces points. Mechanical damage/fuel/tyre wear can be disabled pre-event.
- End: clock reaches 0 before next gate ⇒ run over, total points = score.
  Achievements: 10 laps in TA (requires always-improving sectors).
- HUD (top-centre bar, see `events-timeattack-checkpoint.jpg`): stopwatch countdown
  (`48.652"`), trophy points total (`2578 pt`), warning-triangle penalty counter
  (`-22`); at gate a red `CHECKPOINT!` banner flashes `+3.1"` bonus time and
  `+819pt` — corroborating the ~700–800+ pts/gate scale. Delta vs previous lap is
  used to pace the 1–2 s improvement. Gate = sector line, no floating ring in vanilla.

### Inferred formula for WEB-AC
```
sector_base[i] = lap1 sector time; each later lap: improve = base[i]-sector_time
gate_pts  = clamp(400 + 200*improve_s, 0, 900)   # ~700-800 at 1.5-2s improve
gate_time = clamp(sector_time_next_expected - remaining + slack, ...) 
            # AC effectively: next budget ≈ your last time for next sector - shave
budget_next = last_sector_time[next] * 0.98  (shave ~2%/lap forces eventual pace)
if remaining_at_gate > 8s: gate_pts *= 0.5   # too fast early = waste (replicate flaw, capped)
penalties: off-track -50..-200, contact -100, speed<40kmh on straight >2s: -10/s
```
WEB-AC decision: replicate the improvement-based scoring for authenticity but floor
gate_pts by absolute pace (e.g. sector within 105% of reference ⇒ ≥500) so flat-out
isn't strictly dominated — flag as deliberate deviation.

## 4. Hotlap

- Solo, no clock pressure, unlimited laps (restart/teleport to start available);
  score = **single best valid lap**. Out-lap from pits / flying start; lap invalidated
  by cutting/off-track (≥3 tyres out is the usual detection proxy; invalid lap shown
  red / not counted as best), pit entry, or reset. HUD: current lap time, last, best
  (session + all-time PB per car/track), live **delta** (green ahead/red behind,
  bar), sector splits, ghost of best lap (vanilla ghost app; CSP extends to multiple).
  Achievements: first hotlap, 10 valid laps.
- Special-event hotlap medals = lap-time thresholds (gold is genuinely hard: needs
  setup — min fuel, softest tyre — and clean lap). Example gold-achieving times from
  community guide (achieved times, not thresholds — thresholds are ≥ these):
  Thunder McLaren MP4-12C GT3 @ Vallelunga 1:34.877; Clear ahead! Glickenhaus
  SCG 003C @ Spa 2:21.836; Classic Run Lotus 49 @ Monza 1966 1:29.571; Flight
  Simulator Pagani Huayra @ Nürburgring GP 2:05.786; Meet the AC Team BMW 1M S3 @
  Vallelunga 1:51.438 ([Steam gold guide](https://steamcommunity.com/sharedfiles/filedetails/?id=667670024)).
- Race special events (for completeness): fixed AI field/laps, medal = finishing
  position (gold 1st, silver 2nd, bronze 3rd in career grading); track-cut penalty =
  throttle cut / time penalty (5–20 s class), can be gamed by blocking AI.

## 5. Medal thresholds — pattern to replicate

| Family | Gold (documented anchor) | Silver/Bronze |
|---|---|---|
| Drift event | 25,000 pts | unpublished; use 15,000 / 7,500 (60%/30%) |
| Time Attack event | score in ~10–13k range via 700–800/gate method | use ~65%/40% of gold |
| Hotlap event | fixed target lap time (car/track-specific) | gold +~1.5–2% / +~3–4% |
| Race event | P1 | P2 / P3 |
| Career series | gold-medal points tally ≥ series goal | — |

Event-select UI: grid of event cards (car/track thumb, name, medal icon state,
best result), filterable by family; pre-event screen shows target thresholds,
assists/damage/fuel/tyre options. See `events-special-events-grid.jpg`,
`events-special-events-menu.jpg`, `events-career-menu.jpg`.

## 6. HUD summary (mode-specific layer over standard apps)

- Drift: LEVEL+bar, TIME LEFT, POINTS, +BONUS chain, COMBO count, style tag;
  chain flashes/pulses on combo++, greys/reds on void. Minimap + speed/gear remain.
- Time Attack: countdown (turns red <5 s), POINTS, gate flash `+pts +s`, delta.
- Hotlap: lap/last/best/delta+bar, invalid-lap red state, ghost.
- All: medal target reminder (small, top) is a WEB-AC addition worth making —
  vanilla shows targets mainly pre-event.

## Replicate in WEB-AC:
1. Data model: `SpecialEvent{id,name,family:drift|timeattack|hotlap|race,car,track,layout,conditions,thresholds:{bronze,silver,gold},best,medal}`; seed ~6 drift / 8 TA / 10 hotlap / 6 race from §1 lists with own cars/tracks; persist best+medal localStorage; event grid cards with medal state + family filter.
2. Drift engine per §2 inferred formula: slip-angle detection (>12°, >20 km/h), chain accrual `k·sin(slip)·speed·combo_mult`, combo on direction flip, bank on clean straighten/stop, void on spin/off-track/impact, level bar + time bonus, 60 s start, gold 25,000. HUD exactly: LEVEL/bar, TIME LEFT, POINTS, +BONUS, COMBO, style tag (SMOKE/ANGLE/SPEED by dominant factor).
3. Time Attack per §3: 3 gates/lap at sector lines (visual gate posts + flash), countdown, improvement-based gate pts/time with pace floor (documented deviation), off-track/damage/slow penalties, run ends at 0. Show delta-to-prev-lap prominently — it's the core skill.
4. Hotlap: valid-lap detection (3+ wheels out ⇒ invalid, red), best/last/delta bar, ghost recording of best lap (position+heading samples), medal by target time (silver +2%, bronze +4%).
5. Results screen per mode: score/time, medal earned (animated), thresholds table with your mark highlighted, retry/next-event; achievement-style meta goals (gold-on-all per family) as checklist page.
6. Tune anchors: drift 120k≈L50, TA 700–800/gate & ~12k gold-ish run, hotlap gold ≈ 101–102% of a good reference lap; playtest constants, keep formulas in one config object.

### Images (reference only, see sources JSON)
`../images/modes/events-drift-hud-level19.jpg`, `events-drift-hud-cockpit.jpg`,
`events-drift-ae86.jpg`, `events-special-events-grid.jpg`,
`events-special-events-menu.jpg`, `events-career-menu.jpg`,
`events-timeattack-checkpoint.jpg`, `events-hotlap-hud.jpg`
