# AC / ACC Multiplayer + AI Opponents — Recon (R6-29)

Reference only. AC = Assetto Corsa (2014), ACC = Competizione. Images: `../images/modes/mp-ai-*.jpg`.

## 1. Multiplayer — AC (original)

### Server browser UI/features
- Stock launcher: bare public server list (name/track/cars/players/session); weak filtering. Community standard is **Content Manager (CM) Online tab**: every public server, columns for car/track, **ping, drivers connected, free slots, current session (practice/quali/race)**, text search, sort by any column (lowest ping / busiest first), filters (ping ceiling, car, track, player count, free slots, hide empty/full, sessions about to start), favourites/hidden, player tags, direct connect by IP:port, join links (`acmanager://` style) shared on Discord/forums opening straight to the server. [CM online](https://www.content-manager.org/online-racing) [CM vs stock](https://www.content-manager.org/) [join flow](https://www.assettocorsamods.org/assetto-corsa-servers/)
- Server detail before join: required cars/track + versions, session/rules; **missing-content detection + one-click download** where server uses CM Wrapper links; otherwise join blocked — exact same car/track (and often CSP version) required. Flow: Online → search/filter → select → (password) → pick available car from entry list → Join. [holymod](https://holymod.com/en/assetto-corsa/guias/assetto-corsa-servers-online/) ![CM-style server browser](../images/modes/mp-ai-01-cm-server-browser.jpg) ![joining online](../images/modes/mp-ai-05-ac-online-join.jpg)
- No native matchmaking/rating in AC; quality control = server choice, passwords, locked entry lists, vote-kick, admin plugins (AssettoServer adds AI traffic, weather, Steam checks), external platforms (LFM, SimRacingSystem, World Sim Series, RSR Live Timing integrated in CM). [holymod](https://holymod.com/en/assetto-corsa/guias/assetto-corsa-servers-online/)

### Booking vs pickup (core session model)
| | Pickup | Booking |
|---|---|---|
| Join | Any time session open; take a free car from entry list; join mid-practice/quali (race join usually closed/late-join limited) | Reserve car+slot during a timed booking window before sessions start; grid fixed once booking closes |
| Use | Open/public, drift, freeroam/trackday servers | Leagues/organised races, known field, fixed grid positions/cars in `entry_list.ini` |
| Feel | Drop-in, churn, empty→busy | Commitment, punctuality, no late entry |
- Server = `acServer` dedicated tool, TCP+UDP 9600, HTTP 8081 lobby; config `server_cfg.ini`+`entry_list.ini`; sessions chain Practice→Qualifying→Race (durations/laps), pickup flag, password, max clients, vote-kick/quorum, tyre wear/fuel/damage/assists rules, allowed tyres, ballast/restrictor per entry. Locked entry list (v1.13+) admits only listed Steam GUIDs, no password needed. [GTX guide](https://www.gtxgaming.co.uk/assetto-corsa-server-guide/) [CM server setup](https://www.content-manager.org/assetto-corsa-dedicated-server) [booking vs pickup](https://ezplayhost.com/en/assetto-corsa-server-hosting)

### Grid sizes
- Capped by **track pit boxes** (each car needs one) not a global cap: stock examples Monza 26, Imola/Spa/Mugello/Silverstone 24, Magione 18; typical hosted 8–24, club/league 24, community 32–48 on mod tracks; mod tracks 70–120+ slots possible but CPU/physics/AI/network-bound (experimental). ACC private servers 50–60+ (endurance), official CP smaller; ACE early MP 16. ![cover](../images/modes/mp-ai-06-ac-online-cover.jpg) [pit-box caps](https://hosting.koinswift.com/en/news/create-assetto-corsa-server-mods/) [big grids](https://boxthislap.org/sim-racing-games-biggest-grid-sizes-2026/)

## 2. Multiplayer — ACC + ratings

### UI / server types
- Main menu → Multiplayer: **Server List + Quick Join** (public), **Competition Server** tile (right, countdown→register→join states, tile turns green when registered), private/password + entry-list servers. Server rows show track, session+time left, drivers/slots, ping, weather, requirements (SA, track medals, car class); filters by track/class/requirements. [ACC MP guide](https://solox.gg/acc-multiplayer-guide/) ![server types](../images/modes/mp-ai-03-acc-mp-server-types.jpg)
- **Public**: host-set minimum SA/medals; no-requirement lobby = T1 chaos, SA-gated = usually clean. **Competition (CP)**: official hourly, region-split matchmaking, 5 min register window, 3 min join, 3 min practice + 7 min quali + 30 min race, requires **SA >80 + all 3 track medals** (4 consecutive clean laps). **Private/league**: password/entry list, admin sets weather/length/mandatory stops/driver swaps/grid. [Traxion CP](https://traxion.gg/how-to-join-assetto-corsa-competiziones-competition-server-races/) [server options](https://wiki.assettohosting.com/assetto-corsa-competizione/server-options/)

### Rating stack (0–99 each, unlock chain at 50, Total TO 0–10000)
| Code | Name | Measures / earns by |
|---|---|---|
| TR | Track Competence | 3 medals/track: 1, 2, then 4 consecutive clean laps |
| CN | Consistency | Sector times vs own reference, repeatable laps (not pace) |
| CC | Car Control | Near limit without overdriving/slides/saves |
| PC | Pace | Special Events (Hot Lap/Stint/Superpole) leaderboard rank |
| SA | Safety | **Trust − OBWP**: trust from close running (~0.5s, side-by-side peaks) under control, no contact; OBWP from contact even if not your fault. Applies SP (vs AI) + MP. Server gate: >70 most clean publics, >90 strictest, <50 open only |
| RC | Racecraft | Keeping up with / beating / defending vs higher-rated drivers, weighted by their rating |
| CP | Competition | Finishing position on Competition servers only |
- Chain TR→CN→CC→PC→SA→RC→CP, each unlocks at previous =50. Design intent: basics before wheel-to-wheel; SA = "accidents per opportunity", not clean-lap count — farming empty track earns nothing. [Traxion ratings](https://traxion.gg/how-the-driver-ratings-in-assetto-corsa-competizione-work/) [SOLOX ratings](https://solox.gg/acc-driver-rating-system/) [Kunos vision via BoxThisLap](https://boxthislap.org/rating-system-shows-as-planned/) ![seven ratings](../images/modes/mp-ai-02-acc-seven-ratings.jpg)

### External ranked layer: LFM (de-facto ACC ranked, also AC via CM)
- Free third-party: Steam-linked account, **licence test** (SA≈80, 7 consecutive clean laps averaging <107% of lap record → Rookie; ~10 clean rookie races to progress), hourly scheduled races, **Elo (start 1500)** splits (Div 1–6, Split 1 = fastest), separate **Safety Rating 1.00–9.99** (+≤0.30/race, +0.10 zero-incident bonus), post-race stewarding/protests, seasons/cups/endurance. Lesson: scheduled + split + stewarded beats open browser for clean racing. [LFM guide](https://brookraceworks.com/low-fuel-motorsport-guide/) [LFM explained](https://holymod.com/en/assetto-corsa/guias/lfm-low-fuel-motorsport-guide/) ![LFM](../images/modes/mp-ai-04-lfm-platform.jpg)

## 3. AI opponents — settings & strength→lap-time

### Sliders (AC Quick Race / CM; ACC Single Player)
- **AC**: Opponents (count, capped by pit boxes), **Strength %**, **Aggression %**, **Variation %** (CM also per-opponent car/skin/name/nationality, ballast/restrictor, grid order/random, quali on/off, laps). Presets (career/special events): **Easy ≈88%, Medium ≈94%, Hard ≈98%, Alien =100%** (some events lock Alien 98%); career strength hard-coded per event, ignoring slider in stock AC. [preset values](https://www.overtake.gg/threads/assetto-corsa-v0-5-released.80625/page-23) [Alien 98% event](https://www.overtake.gg/news/attempting-to-collect-assetto-corsas-three-rarest-achivements-in-three-hours.2586/)
- **ACC**: Opponent **Skill 80–100 useful** (slider wider), **Aggressiveness 0–100**, opponent count to track capacity; quick-race grid generated from real driver skill, sprint grids limited by real entries. [ACC AI](https://solox.gg/acc-ai-difficulty-settings/) [v0.6 AI/grid](https://www.assettocorsa.net/forum/index.php?threads/update-0-6-discussion.54821/page-40)

### Strength % → lap time (no Kunos-published formula; community-measured, track/car dependent)
Mechanism: strength scales target corner speed / braking point / throttle pickup along the AI fast-lane spline — lower = brake earlier, less mid-corner speed, later throttle; not a top-speed cap. Non-linear and uneven per track (same % can be +10s at one circuit, −5s at another); quali pace often stronger than race pace in AC.
| Strength | Approx. pace vs 100% (inference, 90–120s lap) | Who it suits |
|---|---|---|
| 80% | ~5–8% slower (≈+5–8s) — Verve: "80 ≈7% off, 90 nearly full pace" | Beginner / learning track |
| 85–88% (Easy) | ~3–4.5% slower | New, still spinning |
| 90–94% (Medium) | ~1.5–3% slower | Club amateur; ACC 86–90 = finishes clean |
| 95–98% (Hard) | ~0.5–1.5% slower; AC sweet spot 92–97% believable, 100% can exceed physics on some tracks, <80% brakes unnaturally early | Within ~2s of good online lap (ACC 91–95) |
| 99–100% (Alien) | Reference: near car limit, metronomic | Fast online lobby pace (ACC 96–100) |
Rule of thumb: **1 point ≈ 0.3–0.5% lap (≈0.3–0.6s on 100s lap)** in 90–100 band; tune by quali position (pole by >1s → +3, pole by tenths → +1–2, mid-grid = correct, last by >1s → −3), re-tune per track. [ACC AI](https://solox.gg/acc-ai-difficulty-settings/) [AC ranges](https://everyday-toolkit.pages.dev/posts/assetto-corsa-ai-issues-troubleshooting-and-fixes-for-realistic-racing) [Verve](https://www.overtake.gg/downloads/verve-racing.86761/)

### Variation %
- Spreads individual strength below the set value (e.g. 94% ± variation 5% → field ≈89–94%): creates pace tiers, overtaking, trains breaking up. **0% = identical pace = single-file train**; higher = more unpredictable/daring moves, more mistakes and straight-line passes, mixed-spec cars use their performance. Typical: strength 94 / aggression 50 / variation 5. [Steam AI thread](https://steamcommunity.com/app/244210/discussions/0/2592234299546867638/?l=english)

## 4. AI behaviour — aggression, overtake/defend, mistakes

### Aggression % (AC) / Aggressiveness (ACC)
- Controls wheel-to-wheel intent, **not clean-air lap time**: how much AI cares about the racing line vs the space you occupy, gap acceptance, side-by-side commitment, defending/attacking, braking when alongside.
- **Low (AC <30 / ACC <70)**: hesitates, lifts unexpectedly, sits behind slower cars for laps, brakes early alongside → rear-end trap; never defends (stock AC).
- **Mid (AC 40–60)**: patient, fewer dive-bombs, competitive — recommended AC default ≈50.
- **High (AC 70–100 / ACC 90–100)**: commits to gaps, holds line side-by-side, completes passes; ACC advice keep ≥90 always, lower skill not aggression for easier races; AC high = contact/rammed turns, side-by-side lockups. [Steam](https://steamcommunity.com/app/244210/discussions/0/2592234299546867638/?l=english) [ACC AI](https://solox.gg/acc-ai-difficulty-settings/)

### Stock behaviour profile (strengths / failure modes)
- **Good**: fast+clean in clean air, consistent lap-after-lap (same line/braking points — beats humans on lap 10/20 consistency), clean fast corners, ACC side-by-side at high aggression, reliable/rules-obeying (hence SA farmable vs AI).
- **Bad**: one-line/one-braking-point robot; sticks to fast-lane religiously, few/no mistakes, rarely crashes (low strength = braking in strange places, e.g. on straights); poor traffic craft — queues behind slower cars, weak/no defence, T1 pile-ups or excessive caution, spun car parked/never recovers, weak blue-flag/pit/quali awareness, pace collapses or alien quali vs race mismatch on flawed `fast_lane.ai`/side-lines. Quality is **track-file-bound**: bad AI line/hints = bad AI regardless of sliders.
- **CSP New AI Behaviour + mods fix racecraft**: adapting AI (learns, variance), AI Flood (recycles cars around player, trackday traffic), alternative implementation; Verve/AdvancedIA/Realistic Trackday add personalities (lap drift, tyre fade, nerves, tow), opening-lap side-holding + gap-scaled caution (~⅓ fewer T1 contacts claimed), defend/overtake with intent, mistakes, blue/yellow/FCY/SC, quali yielding, pit strategy, trackday yielding to one side. Adaptive Pace AI ties field to player pace (±5% window, 20-sector reference, per-lap form drift) — the modern expectation. [Verve](https://www.overtake.gg/downloads/verve-racing.86761/) [AdvancedIA](https://www.overtake.gg/downloads/advancedia-%E2%80%93-human-like-ai-opponents-for-assetto-corsa.88581/) [Adaptive Pace](https://www.overtake.gg/downloads/adaptive-pace-ai.89598/) [CSP AI](https://simracingcockpit.gg/what-is-the-custom-shaders-patch-for-assetto-corsa-and-what-does-it-do/)
- **ACE direction**: persistent individual drivers (~12 traits: speed/strengths/weaknesses), strength slider selects *which* drivers fill grid rather than scaling them, Safe vs Balanced behaviour presets, adapts to wear/damage/wet/aero. [ACE AI overhaul](https://www.overtake.gg/news/comments/154822/)

## Replicate in WEB-AC: AI skill spec

**UI (race setup)**: Opponents stepper (1–23, default 11; cap = pit boxes−1, warn >15 perf), Strength slider 70–105% (default 94) with preset chips Easy 88 / Medium 94 / Hard 98 / Alien 100, Aggression 0–100 (default 50), Variation 0–15% (default 5), grid order (quali/random/player position), per-driver list (name, car, strength offset, aggression) editable. Persist per track+car; "match my pace" button sets strength so player quali ≈ mid-grid from last best lap.

**Pace model**: each AI `skill_i = strength − U(0,variation)` (+ personality ±0.4%); target lap = reference_lap / (skill_i/100)^k calibrated so 100%=reference, 90%≈+2.5%, 80%≈+7% (1pt≈0.35% in 90–100). Implement via corner-speed factor + braking-point offset + throttle delay on racing line, never top-speed cap or rubber-banding (optional Adaptive toggle: ±5% window around player sector pace, drift ≤0.3%/lap). Lap noise: σ≈0.15% at 100% → 0.6% at 80%, plus form drift, tyre fade, fuel burn-off; quali +0.3% vs race.

**Racecraft state machine**: Follow → Attack (gap<0.6s, closing, aggression-scaled gap acceptance; commit if overlap before turn-in, else back out) → SideBySide (hold lane, leave car width +0.3m, aggression sets lift probability) → Defend (one move, cover inside if attacker <0.4s, no weaving) → Yield (blue flag/trackday: lift + move to defined side) → Recover (spin/off: wait for gap, rejoin parallel). T1: hold grid side to apex, caution ∝ density. Mistakes: rate ∝ (100−skill) + pressure + aggression — late brake/wide exit/wheelspin, 0.2–1.5s cost, rare spin only <85% or contact; never park after spin. Awareness: 360° proximity (radar-style), predict player line, no line-ownership ramming at any aggression — aggression changes *decision thresholds*, not collision avoidance.

**Multiplayer (if/when)**: CM-style browser table (ping/track/cars/drivers/slots/session, sort+filter+favourites, missing-content state), pickup (drop-in, free car) + booking (reserve slot, fixed grid) modes, password/locked entry list, vote-kick; ACC-style SA (trust−OBWP, close-clean running, SP+MP) + track medals gating servers (default SA≥50, CP-style scheduled hourly SA>80), LFM-style Elo splits for scheduled races. Grid cap = pit boxes, target 24.
