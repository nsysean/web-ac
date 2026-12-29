# AI difficulty / aggression / variation + track-grip & weather presets — exact deep recon (WAVE2 R5)

Reference only, inside `recon/` only. AC = Assetto Corsa (2014), ACC = Competizione, CM = Content Manager.
Builds on `../modes/multiplayer-ai.md` + `weather-time-grip.md` (read first). **Exact** = config/handbook value.
**Inference** = community-measured / WEB-AC calibration target — Kunos publishes no strength→lap-time or grip%→lap-time formula.
Images: original charts `../images/physics/ai-grip-deep-01…07.jpg` (1280×720, JPEG q80, 51–89 KB). Sources: `sources-ai-grip-presets-deep.json`.

## 1. AI sliders — exact ranges & presets

| Game | Pace slider | Aggression slider | Spread slider | Notes |
|---|---|---|---|---|
| AC stock launcher / Quick Race | Strength `AI_LEVEL` **80–100%** in `race.ini` terms | `AI_AGGRESSION` **0–100** | Variation % (added v1.14, 2017, with aggression selection) | Opponents capped at pit boxes − 1 |
| AC Content Manager | Explicit **min–max % range** per field (e.g. 95–99, each driver assigned randomly in range); per-opponent override | 0–100, per-opponent possible | The min–max range *is* the variation | CM range is the unambiguous form; see §4 conflict |
| AC console | **6 named levels**: Very Easy / Easy / Medium / Hard / Very Hard / Alien (Very Easy + Very Hard added patch 1.03, strengths re-balanced) | No % slider originally | Hidden | **No official % equivalents published** — do not invent them; period tests found console ≠ PC pace at same name |
| ACC Single Player | Opponent Skill **80–100** (minimum verified 80; useful range is the whole 80–100) | Aggressiveness **0–100** | None (field spread from real-driver skill data) | Same sliders in Quick Race / Custom Weekend / Championship |
| Mods (not stock) | Verve/AdvancedIA level to **110%**; AdvancedIA aggression to **105%** (= claimed AC internal max) | — | Adaptive Pace AI: ±5% window around player default | Above-100 is mod territory, behaviour degrades |

### AC named difficulty = strength % (exact, from event .ini values)
| Preset | Strength | vs Alien (inference, §2) |
|---|---|---|
| Easy | **88%** | ≈ +3.6% lap |
| Medium | **94%** (one period test says PC Medium = 95% — version/event dependent) | ≈ +1.5% |
| Hard | **98%** | ≈ +0.55% |
| Alien | **100%** (some special events lock 98%) | 0 (reference) |

Career/special-event strength is hard-coded per event in stock AC and ignores the slider (Verve fixes this).
Canonical community combo: **Strength 94 / Aggression 50 / Variation 5** (variant 95/50/5).

Sources: [preset %](https://www.overtake.gg/threads/assetto-corsa-v0-5-released.80625/page-23) ·
[94/50/5 + slider meanings](https://steamcommunity.com/app/244210/discussions/0/2592234299546867638/?l=english) ·
[race.ini ranges](https://github.com/zelbrad/assettolauncher/blob/HEAD/README.md) ·
[CM min–max](https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-3123) ·
[console 6 levels](https://www.gtplanet.net/forum/threads/assetto-corsa-coming-to-ps4-and-xbox-one.329736/page-273) ·
[ACC min 80](https://www.gtplanet.net/forum/threads/more-assetto-corsa-competizione-console-gameplay-video-direct-capture-ps4-pro.394509/page-4)

## 2. Strength % → lap-time delta (inference table — the calibration target)

Mechanism (both games): strength scales target corner speed / braking point / throttle pickup on the AI
fast-lane spline. Lower = brake earlier, less mid-corner speed, later throttle. **Not** a top-speed cap,
not rubber-banding. Non-linear, track/car dependent: same ACC skill can be 10 s clear at one circuit and
5 s behind at another; AC quali pace often stronger than race pace. Anchors: Verve **80% ≈ 7% off,
90% nearly full pace**; ACC bands in §3. Interpolated piecewise (chart 01):

![strength curve](../images/physics/ai-grip-deep-01-strength-lap-delta.jpg)

| Strength | Lap delta vs 100% | +s on 90 s lap | +s on 100 s lap | +s on 120 s lap | Label |
|---|---|---|---|---|---|
| 70% | +11.0% | +9.9 | +11.0 | +13.2 | Below stock AC floor; brakes in strange places |
| 75% | +9.0% | +8.1 | +9.0 | +10.8 | "Way lower than Easy" (period report) |
| 80% | **+7.0%** | +6.3 | +7.0 | +8.4 | AC floor / ACC floor; Verve "Beginner" |
| 85% | +4.6% | +4.1 | +4.6 | +5.5 | |
| **88% Easy** | +3.6% | +3.2 | +3.6 | +4.3 | |
| 90% | +2.7% | +2.4 | +2.7 | +3.2 | Verve "Intermediate", nearly full pace |
| 92% | +2.0% | +1.8 | +2.0 | +2.4 | AC believable sweet spot starts ~92 |
| **94% Medium** | +1.5% | +1.4 | +1.5 | +1.8 | |
| 96% | +0.95% | +0.9 | +1.0 | +1.1 | |
| **98% Hard** | +0.55% | +0.5 | +0.6 | +0.7 | Stock default in some modes; "on rails" |
| 100% Alien | 0 | 0 | 0 | 0 | Near car limit; can exceed plausible physics on some AC tracks; fastest ACC humans still beat it over 1 lap |

Rule of thumb in the 90–100 band: **1 strength point ≈ 0.27–0.35% lap** (≈0.3 s on a 100 s lap);
below 85 the cost per point roughly doubles. Tuning rule (ACC guide, applies to AC): pole by >1 s → +3,
pole by tenths → +1–2, mid-grid = correct, last by >1 s → −3; re-tune per track, judge on quali,
expect AI consistency to make race pace feel ~1 point harder over a stint.

Sources: [Verve anchors](https://www.overtake.gg/downloads/verve-racing.86761/) ·
[ACC AI guide](https://solox.gg/acc-ai-difficulty-settings/)

## 3. Aggression — exact bands & behaviour

Aggression changes **wheel-to-wheel decision thresholds only**: gap acceptance, defending/attacking,
side-by-side commitment, braking when alongside, how much the AI cares about its line vs the space you
occupy. It does **not** materially change clean-air lap time in either game. The safe zone differs by game:

![aggression bands](../images/physics/ai-grip-deep-02-aggression-bands.jpg)

| Band | Behaviour | Verdict |
|---|---|---|
| AC 0–30 | Hesitates, lifts unexpectedly, queues behind slower cars for laps, brakes early alongside (rear-end trap), never defends. Very low (~2%) reported as actively dumb; some track/car combos still prefer 10–15% (e.g. high-downforce AI lines) or ~30% (Nordschleife GT3) | Too low as a global default |
| **AC 40–60** | Patient, fewer dive-bombs, competitive | **Recommended ≈50** |
| AC 70–100 | Commits to gaps, holds line, completes passes; also contact/rammed turns, side-by-side lockups. 85–98% has defenders who treat AI "with respect"; 100% can be suicidal/homicidal on some combos | Fast but rough |
| ACC <70 | Hesitates, lifts where you don't expect, sits behind slower cars, brakes early alongside | Avoid |
| ACC 80–90 | Commits reasonably; starting band for new drivers | OK while learning |
| **ACC 90–100** | Goes for gaps, holds line side-by-side, completes passes | **Keep ≥90 always; lower Skill, not Aggressiveness, for easier races; 100 when confident** |

### ACC starting combos (exact guide table)
| Player level | Skill | Aggressiveness |
|---|---|---|
| New, learning track | 80–85 | 80–90 |
| Finishes without spinning | 86–90 | 90–95 |
| Within 2 s of good online lap | 91–95 | 95–100 |
| Fast online lobby pace | 96–100 | 100 |

AC equivalent starting combos: learning 88/40/5 · club 94/50/5 · fast 97–98/60–85/2–5 · Alien test 100/85/0–2.

## 4. Variation % — mechanics & a recorded conflict

![variation spread](../images/physics/ai-grip-deep-03-variation-spread.jpg)

- v1.14 changelog wording: "variation slider for AI that **randomizes AI level within the selected range**",
  plus "more AI differences within a single lap to generate more battles".
- Working model used in prior recon: individual strength spread **below** the set value —
  94% + variation 5% → field ≈ **89–94%**. CM makes this explicit as a min–max range with random
  assignment per driver (e.g. 95–99 → drivers at 97, 99, …).
- **Conflict (recorded, unresolved):** one period post claims variation max (5%?) lets AI reach **105%**
  from a 100% setting, i.e. spread *above* too. No primary source confirms the sign convention for the
  stock launcher. WEB-AC should use the CM form (explicit min–max) and not reproduce the ambiguity.
- Effect beyond pace spread: 0% = identical pace = single-file train, mixed-spec fields break the train
  and do "stupid, aggressive things to compensate"; higher variation = unpredictable/daring moves,
  mistakes, straight-line passes, cars driving to their own spec. Typical **5%**; even at identical
  strength/aggression AC fields show large first-to-last gaps on some tracks (track-file bound).

Sources: [v1.14 notes](http://joinkult.gg/games/assetto-corsa/patches/assetto-corsa-v1-14-update-and-ready-to-race-dlc-available-6afac3ab) ·
[Steam slider thread](https://steamcommunity.com/app/244210/discussions/0/2592234299546867638/?l=english) ·
[105% claim](https://www.overtake.gg/threads/racing-the-ai.143193/)

## 5. Track-grip presets — exact % values (AC `tracks.ini` / `[DYNAMIC_TRACK]`)

![grip presets](../images/physics/ai-grip-deep-04-grip-presets.jpg)

Semantics (exact): `SESSION_START` = grip % at green; `RANDOMNESS` = ±% rolled once at session start;
`LAP_GAIN` = cumulative laps by **all cars combined** per +1% grip, capped at 100%;
`SESSION_TRANSFER` = % of *gained* grip carried to next session (start 90 → end 96, transfer 50 → next starts 93).
Grip % multiplies tyre μ uniformly over the whole surface — no line/off-line split in vanilla AC.

### Current preset table (use this)
| Preset | Start % | Randomness ±% | Transfer % | Lap gain (laps/+1%) | UI description |
|---|---|---|---|---|---|
| Dusty | **86** | 1 | 50 | **30** | Very slippery, improves fast with more laps |
| Old | **89** | 3 | 80 | **50** | Old tarmac, bad grip, won't get better soon |
| Slow | **96** | 1 | 80 | **300** | Slow track, doesn't improve much |
| Green | **95** | 2 | 90 | **132** | Clean track, gets better with more laps |
| Fast | **98** | 2 | 80 | **700** | Very grippy right from the start |
| Optimum | **100** | 0 | 100 | **1** | Perfect for hotlapping |

Note the non-obvious ordering: **Slow (96) starts grippier than Green (95)** but barely evolves;
Fast (98) is effectively frozen (700 laps/+1%); Green is the league-race preset, Optimum the hotlap/RSR one.

### Provenance conflict (recorded)
A 2015 transcription of `Documents\Assetto Corsa\cfg\Templates\tracks.ini` has **identical starts /
randomness / transfer** but very different lap gains: Dusty **18**, Old 50, Slow **60**, Green **10**,
Fast **20**, Optimum 1. An older FAQ table differs again (starts 83/86/94/92/97/100, randomness
10/30/15/20/20/–) and looks mis-scaled. Starts are stable across sources; lap-gain is the disputed
field. Current hosting/CM values above are the ones live servers use — ship those, keep 2015 as provenance.

### Worked evolution (current table, randomness = 0)
![grip evolution](../images/physics/ai-grip-deep-05-grip-evolution.jpg)

| Preset | Laps (all cars) to +1% | …with 20 cars (laps/car) | Cumulative laps to reach 100% | Grip after 200 cumulative laps |
|---|---|---|---|---|
| Dusty 86 | 30 | 1.5 | 14×30 = 420 | 92.7% |
| Old 89 | 50 | 2.5 | 11×50 = 550 | 93.0% |
| Green 95 | 132 | 6.6 | 5×132 = 660 | 96.5% |
| Slow 96 | 300 | 15 | 4×300 = 1200 | 96.7% |
| Fast 98 | 700 | 35 | 2×700 = 1400 | 98.3% |
| Optimum 100 | 1 | — | 0 | 100% |

Transfer example: Green weekend, quali starts 95 (±2), field runs 660 cumulative laps → 100;
transfer 90 → race starts at 95 + 0.9×5 = **99.5%**. Dusty same gain, transfer 50 → only half kept.

### Grip % → lap delta (inference, no Kunos formula)
μ scales linearly, grip-limited corner speed scales ~√μ (95% grip → ~97.5% corner speed where grip-bound).
Community rule: **100→95% ≈ +1–2 s on a GT lap**; 86% Dusty is drift-ice; even 1% matters at the limit
(period advice: 96% "a bit low", 98–99% realistic with newer tyre model). WEB-AC calibration targets
(100 s lap): 98% ≈ +0.3–0.6 s · 96% ≈ +0.7–1.2 s · 95% ≈ +1.0–1.6 s · 89% ≈ +2.5–4 s · 86% ≈ +3.5–5.5 s.
Validate against braking-distance/wheelspin feel, not just lap time.

Sources: [race form presets](https://wiki.assettohosting.com/assetto-corsa-traffic/race-form/) ·
[CM track conditions / tracks.ini](https://www.overtake.gg/threads/cm-track-conditions.203731/) ·
[2015 tracks.ini](https://www.overtake.gg/threads/alfa-romeo-gta-magione-wednesday-18-mar-2015.102380/post-1959961) ·
[old FAQ §4.5](https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/) ·
[dynamic track guide](https://help.freakhosting.com/games/assetto-corsa/configuring-dynamic-track-rubbering-in)

### ACC grip (labels, not %)
GREEN → FAST → OPTIMUM → GREASY → DAMP → WET → FLOODED. Each dry label spans **20–40 points of a
0–100 internal range**, explicitly "not a specific % of grip"; higher line grip ⇒ bigger off-line
marble drop-off. Weekend rule: Fri green/low, Sat fast/high, Sun optimum. There is no ACC equivalent
of the AC % table to clone — clone the label + spatial rubber/marbles/wetness model instead.

Source: [ACC Drivers Guide](https://docs.google.com/document/u/0/d/1xo52PFjuMrvILXtC-5R_9yS_9lGox6PS6JzA19Qjvz0/mobilebasic?pli=1)

## 6. Weather presets — exact numbers

### 6.1 AC vanilla: 7 skies, temps/cloud are separate axes
![AC weather temps](../images/physics/ai-grip-deep-07-ac-weather-temps.jpg)

| Folder (`content/weather`) | Launcher name | Rain | Grip effect | Cloud % |
|---|---|---|---|---|
| `1_heavy_fog` | Heavy Fog | none | **none** | not published as a number |
| `2_light_fog` | Light Fog | none | none | — |
| `3_clear` | Clear | none | none | — |
| `4_mid_clear` | Mid Clear | none | none | — |
| `5_light_clouds` | Light Clouds | none | none | — |
| `6_mid_clouds` | Mid Clouds | none | none | — |
| `7_heavy_clouds` | Heavy Clouds | none | none | — |

Static per session; server lists `[WEATHER_0]`, `[WEATHER_1]`, … and picks one at random per session
(defaults `3_clear` + `7_heavy_clouds`). Time 08:00–18:00 in 30-min steps, speed 1–360×;
server `SUN_ANGLE` default **48**, `TIME_OF_DAY_MULT` 0 = frozen. "Heavy fog, Optimum grip, 36 °C" is legal.

**Temperatures (exact formulas):**
- Launcher ambient **10–36 °C** (50–97 °F). FAQ default 26 °C ambient / 32 °C track.
- Server: `final ambient = BASE_TEMPERATURE_AMBIENT ± VARIATION_AMBIENT`;
  `final road = final ambient + BASE_TEMPERATURE_ROAD ± VARIATION_ROAD` (road value is an **offset**, may be negative).
- **No single canonical default** (recorded): hosting default ambient **26**, road offset **+11**, variation ±1 → road ≈37 °C;
  Kunos dedicated-server manual example ambient **18 ±2**, road offset **+6 ±1** → road 22–26 °C;
  other guides show 24/+8 and claim 23/+7. Ship 26/+11/±1 as the preset, expose all four fields.
- Wind (manual example, static per session): speed random **3–15** (max 40), direction **30° ±15°**
  (0 = North, 90 = East, direction wind points *toward*).
- Temps constant in-session in vanilla; road temp feeds tyre heating/pressure/wear.

Sources: [7 skies / 10–36 °C / 08–18h](https://www.gtplanet.net/forum/threads/assetto-corsa-what-to-expect.348416/) ·
[Kunos server manual](https://www.assettocorsa.net/forum/?faq/assetto-corsa-dedicated-server-manual.28/) ·
[Sol/Pure server weather + defaults](https://help.freakhosting.com/games/assetto-corsa/installing-sol-pure-weather) ·
[server_cfg example 24/+8](https://docs.pixalab.co/en/cau-hinh-server-assetto-corsa)

### 6.2 ACC: continuous inputs + Kunos preset recipes (exact)
Inputs (`event.json` = Single Player sliders): `ambientTemp` = **mean** ambient °C only (actual ambient
= f(time, cloud); track temp simulated from ambient + sun/cloud; `trackTemp` obsolete);
`cloudLevel` **0.0–1.0 step 0.1**; `rain` **0.0–1.0 step 0.1**; `weatherRandomness` **0–7**
(0 static, 1–4 fairly realistic, 5–7 sensational). Single Player exposes variability as **1–100%**
(EA7) over the same system. Rain bands: **0 dry · ≤0.2 light · ≤0.5 rain · ≤0.7 heavy · 1.0 very heavy**;
rain >0.1 can override cloudLevel; rain needs cloud first (sky fills, track cools, then rain).
`simracerWeatherConditions=1` caps rain/wetness at ~**2/3** of max. Example baselines: ambient 26 /
cloud 0.3 / rain 0 / randomness 2 (handbook-style), ambient 22 / cloud 0.1–0.2 (other examples).
Per session: `hourOfDay` 0–23, `dayOfWeekend` 1/2/3 = Fri/Sat/Sun, `timeMultiplier` 0–24.
Track-surface evolution runs in real time (not sped by timeMultiplier); weather change is sped up.
Forecast widget: now / +10 min / +30 min.

![ACC weather presets](../images/physics/ai-grip-deep-06-acc-weather-presets.jpg)

| Kunos preset recipe | cloudLevel | rain | weatherRandomness | Suggested ambientMean (WEB-AC) |
|---|---|---|---|---|
| Guaranteed sunny | 0.0–0.4 | 0 | 1–3 | 26 °C |
| Guaranteed overcast, no rain | 0.6–1.0 | 0 | 1–3 | 20 °C |
| Anything can happen | 0.25–0.35 | 0.2 | 5–7 | 22 °C |
| Overcast, possible rain | 0.6–0.9 | 0 | 4–7 | 20 °C |
| Light–medium rain all weekend | 0.6–0.8 | 0.1–0.3 | 1–3 | 18 °C |
| Medium–heavy rain | 0.6–1.0 | 0.45–0.8 | 1–3 | 16 °C |

Ambient column is a WEB-AC suggestion — Kunos recipes specify cloud/rain/randomness only.
With randomness >0, cloud/rain are baselines/probabilities, not guarantees.

Sources: [ACC server config / handbook 1.10.2 recipes](https://www.myblackboxhosting.com/guides/acc-server-configuration/) ·
[rain bands + simracer cap](https://github-wiki-see.page/m/Simsport-Racing-International/ACC-WIKI/wiki/ACC-Server-Configuration) ·
[ACC weather guide](https://solox.gg/acc-weather-guide/) ·
[EA7 dynamic/custom weather, variability 1–100%](https://steamdb.Info/patchnotes/3705164/)

### 6.3 WEB-AC weather preset table (design mapping — labelled, not cloned numbers)
AC skies have no published cloud/fog numbers, so a web clone must assign them. Proposed exact mapping
(cloud 0–1, fog = exp2 density scale, sun = directional intensity scale, ambient offset vs user mean):

| Preset | cloud | rain | fog | sun | ambient offset | road offset |
|---|---|---|---|---|---|---|
| Heavy Fog | 0.9 | 0 | 1.0 | 0.25 | −4 °C | +1 |
| Light Fog | 0.6 | 0 | 0.45 | 0.55 | −2 °C | +3 |
| Clear | 0.05 | 0 | 0.02 | 1.0 | 0 | +11 |
| Mid Clear | 0.25 | 0 | 0.02 | 0.9 | −1 °C | +9 |
| Light Clouds | 0.45 | 0 | 0.03 | 0.75 | −1 °C | +7 |
| Mid Clouds | 0.7 | 0 | 0.04 | 0.55 | −2 °C | +5 |
| Heavy Clouds | 0.95 | 0 | 0.06 | 0.35 | −3 °C | +3 |
| Light Rain (ACC) | 0.75 | 0.2 | 0.10 | 0.35 | −4 °C | +2 |
| Heavy Rain (ACC) | 1.0 | 0.7 | 0.18 | 0.20 | −6 °C | +1 |

## 7. Failures / gaps (recorded, not filled)
- `browser.open` on 3 primary pages (assettohosting custom-races, myblackbox ACC config, solox ACC AI)
  failed **HTTP 429 upstream**; values above rest on search-result extracts + prior recon, cross-checked
  across ≥2 sources where exact. Not retried per instruction.
- No Kunos-published strength→lap-time, aggression-threshold, or grip%→lap-time formula exists in sources found.
- AC console difficulty % equivalents: not published. Stock variation sign convention (below vs ±): conflicting reports.
- AC per-preset fog density / sun intensity / cloud-cover numbers (`weather.ini` internals): not found in
  public sources (only an unrelated early `weather1` ini: clouds cover 1, fog distance 6000). §6.3 is design, not clone.
- ACC Single Player named weather presets' internal cloud/rain/temp values: not published; only the
  server handbook recipes (§6.2) are exact. ACC grip labels have no % equivalents by design.

## Replicate in WEB-AC:
**AI:** Strength slider 80–100 (default 94) + preset chips Easy 88 / Medium 94 / Hard 98 / Alien 100;
Aggression 0–100 (default 50, AC tuning; if ACC-style racecraft ships, default 90 and label the change);
Variation as explicit min–max range (default strength−5 … strength, CM form — no sign ambiguity);
per-driver overrides. Pace via §2 piecewise table: `targetLap = refLap × (1 + delta(skill_i))`,
implemented as corner-speed factor + braking offset + throttle delay, never top-speed cap/rubber-band;
1 pt ≈ 0.3% in 90–100, ~0.7% below 85. Aggression moves only decision thresholds (gap acceptance,
defend trigger, side-by-side lift probability, braking-when-alongside) per §3 bands; clean-air pace
unchanged. Quali +~0.3% vs race, lap noise σ 0.15% @100 → 0.6% @80, mistakes ∝ (100−skill)+pressure.
**Grip:** ship the six §5 presets verbatim (start/random/transfer/lap-gain current table) as a scalar
μ% with `grip = min(100, start ± rand + cumulativeLaps/lapGain)`, transfer on session change; layer
ACC spatial rubber/marbles/wetness + Green/Fast/Optimum/Greasy/Damp/Wet/Flooded labels on top, with
§5 lap-delta targets as acceptance tests (95% ≈ +1.0–1.6 s/100 s lap).
**Weather:** AC preset row = 7 skies (§6.3 mapping) with ambient 10–36 °C, road = ambient + offset
(default 26/+11/±1), wind 3–15 @ dir ±15°, static/random-slot mode; ACC mode = ambientMean +
cloud 0–1/0.1 + rain 0–1/0.1 + randomness 0–7 with the six Kunos recipes as one-click presets,
rain bands 0.2/0.5/0.7/1.0, simracer cap toggle (2/3), forecast +10/+30 min, track temp simulated.
Deterministic seed for randomness rolls (grip ±, temp ±, weather walk) so sessions are reproducible.
