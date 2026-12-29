# Weather / time-of-day / track grip evolution — AC vs ACC (R5-25)

Reference only. AC = Assetto Corsa (2014, vanilla + CSP/Sol/Pure noted separately); ACC = Assetto Corsa Competizione.

## 1. Headline contrast

| Axis | AC vanilla | ACC |
|---|---|---|
| Weather | **Static preset per session**, no rain, no night. 7 fixed skies. Server may list several `[WEATHER_x]` slots, one picked at random per session — no in-session transition. | **Dynamic, continuous**: cloud/rain evolve in-session (seeded/randomised), rain → greasy→damp→wet→flooded→drying line. Night + variable weather are headline features. |
| Time of day | 08:00–18:00 only, 30-min steps, multiplier 1–360× (launcher); server `SUN_ANGLE`+`TIME_OF_DAY_MULT`. Sun from track lat/long/date. | 0–23h per session (`hourOfDay`), `timeMultiplier` 0–24, full day/night, headlights required at night. |
| Grip evolution | **Scalar %**, whole track uniform: start % + randomness, +1% per N laps (all cars), session-transfer %. No line/off-line split, no marbles, no wet line. | **Spatial**: rubber on ideal line, marbles off-line, wet rubbered line extra-slippery, drying line where cars run, puddles/aquaplaning. Label only (Green/Fast/Optimum/Greasy/Damp/Wet/Flooded), each a wide range. |
| Temps | Ambient set directly (10–36 °C launcher); road = ambient + offset. Default 26 °C ambient / 32 °C track (FAQ) — server default ambient 26, road offset +11 → 37 °C. | Only **mean ambient** set; actual ambient = f(time, cloud), track = f(ambient, sun exposure, cloud). Track temp is simulated, `trackTemp` config obsolete. |
| Wind | Server slot: base speed min/max (default 3–15), direction° (0=N,90=E) + variation. Minor physics/visual. | Simulated, rises before/during weather change, settles when stable; shown in forecast widget with direction/strength. |

Sources: AC static/7 skies/08–18h/10–36 °C [gtplanet what-to-expect](https://www.gtplanet.net/forum/threads/assetto-corsa-what-to-expect.348416/); ACC night/variable weather launch [gameupdatenotifier](https://gameupdatenotifier.com/g/assetto-corsa-competizione/v/assetto-corsa-competizione-launches-today-on-steam); ACC temps/grip [ACC Drivers Guide (Kunos forum guide mirror)](https://docs.google.com/document/u/0/d/1xo52PFjuMrvILXtC-5R_9yS_9lGox6PS6JzA19Qjvz0/mobilebasic?pli=1).

## 2. AC presets

### 2.1 Weather (graphics) presets — vanilla `content/weather`
`1_heavy_fog, 2_light_fog, 3_clear, 4_mid_clear, 5_light_clouds, 6_mid_clouds, 7_heavy_clouds` (launcher names: Heavy Fog / Light Fog / Clear / Mid Clear / Light Clouds / Mid Clouds / Heavy Clouds). Server defaults `3_clear`, `7_heavy_clouds`. Each is sky texture + fog colour/density + sun intensity/colour + ambient light; **zero grip effect** — grip is a separate axis (below), so "heavy fog, optimum grip, 36 °C" is legal. No precipitation, no wet surface shader, no wipers/headlight need (headlights exist as visual toggle, weak in vanilla).
Sources: [gtplanet](https://www.gtplanet.net/forum/threads/assetto-corsa-what-to-expect.348416/), [freakhosting Sol/Pure server weather](https://help.freakhosting.com/games/assetto-corsa/installing-sol-pure-weather), [assettohosting custom races](https://wiki.assettohosting.com/assetto-corsa/custom-races/).

### 2.2 Time / sun
- Launcher: 08:00–18:00, 30-min increments, time speed 1–360×. Low sun = long shadows, warm colour, glare into corners; noon = flat, short shadows. No sunset→night.
- Server: `SUN_ANGLE` (default 48 ≈16:00 in hosting UI; changing clock changes angle and vice-versa), `TIME_OF_DAY_MULT` (0=frozen, 1=realtime, 60=day in 24 min). CSP extra: track timezone/location in `[WEATHER_FX]` so all clients agree.
Sources: [assettohosting](https://wiki.assettohosting.com/assetto-corsa/custom-races/), [pixalab server_cfg](https://docs.pixalab.co/en/cau-hinh-server-assetto-corsa).

### 2.3 Ambient / road temperature
- Launcher ambient 10–36 °C (50–97 °F). FAQ default 26 °C ambient / 32 °C track; higher ambient → higher track temp → more grip/faster, until tyres overheat.
- Server `[WEATHER_x]`: `GRAPHICS`, `BASE_TEMPERATURE_AMBIENT` (default 26), `BASE_TEMPERATURE_ROAD` = **offset added to ambient** (default +11 → road 37 °C; can be negative), `VARIATION_AMBIENT`/`VARIATION_ROAD` (default ±1 °C random per session), `WIND_BASE_SPEED_MIN/MAX`, `WIND_BASE_DIRECTION`.
- Physics coupling: road temp feeds tyre surface/core heating + pressure rise; cold road = cold tyres, low grip, longer warm-up; hot road = overheating, pressure creep, wear. Temps are **constant in-session** (vanilla) — no cooling as sun drops.
Sources: [overtake FAQ](https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/), [assettohosting](https://wiki.assettohosting.com/assetto-corsa/custom-races/), [pixalab](https://docs.pixalab.co/en/cau-hinh-server-assetto-corsa).

### 2.4 Track surface / grip presets — the numbers
Two published tables disagree (old FAQ transcription vs current hosting/server values; randomness in old table looks ×10 mis-scaled, e.g. Fast randomness "20" vs 2). **Use current table for WEB-AC, keep old as provenance.**

Current (assettohosting, start% / randomness±% / session-transfer% / laps-per-+1%):
| Preset | Start | Rand | Transfer | LapGain | UI description |
|---|---|---|---|---|---|
| Dusty | 86 | 1 | 50 | 30 | Very slippery, improves fast |
| Old | 89 | 3 | 80 | 50 | Old tarmac, bad grip, won't get better soon |
| Slow | 96 | 1 | 80 | 300 | Slow track, doesn't improve much |
| Green | 95 | 2 | 90 | 132 | Clean track, gets better with laps |
| Fast | 98 | 2 | 80 | 700 | Very grippy right from start |
| Optimum | 100 | 0 | 100 | 1 | Perfect for hotlapping |

Old FAQ table (start / randomness / lap-gain): Optimum 100/–/1, Fast 97/20/20, Green 92/20/10, Slow 94/15/60, Old 86/30/50, Dust 83/10/18. Another period summary gives average starts: Optimum 100, Fast 97, Green 95, Slow 93, Old 89, Dusty 85 — close to current starts, so starts are stable; lap-gain/randomness are the disputed fields.
Semantics: `SESSION_START` = grip % at green; `RANDOMNESS` = ±% rolled at session start; `LAP_GAIN` = total laps by **all cars combined** per +1% (cap 100%); `SESSION_TRANSFER` = % of gained grip carried to next session (90→96 gained 6, transfer 50 ⇒ next starts 93). Grip % multiplies tyre μ uniformly everywhere — no racing-line rubber, no marbles, no dirt pickup difference on/off line (grass/gravel surfaces have own μ in track `surfaces.ini`).
Feel: 100→95% ≈ noticeably longer braking, earlier wheelspin/slide, ~1–2 s/lap on a GT lap (community rule of thumb, not Kunos-published); 86% dusty is drift-ice. Drift servers commonly run Old/Green at 95–97% deliberately.
Sources: [assettohosting custom races](https://wiki.assettohosting.com/assetto-corsa/custom-races/), [assettohosting race form](https://wiki.assettohosting.com/assetto-corsa-traffic/race-form/), [overtake FAQ §4.5](https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/), [gtplanet grip thread](https://www.gtplanet.net/forum/threads/assetto-corsa-news-and-general-discussion.236693/page-182).

### 2.5 AC modded weather (CSP + Sol/Pure) — what players actually see in 2026
Vanilla limits above are why CSP WeatherFX + Sol (free, final 2.2.9) / Pure (paid successor, same author Peter Boese) dominate screenshots: full 24h cycle, dynamic clouds, fog, rain + wet reflections/puddles/spray, proper headlight illumination + SSR on wet tarmac, star field, weather **plans/slots** (`type, time_holding, time_changing, temperature_ambient, temperature_road`, e.g. Clear 30 °C → HeavyThunderstorm 10 °C → Fog 2 °C). Caveat: rain needs CSP preview build; Sol breaks on CSP ≥0.2.10, Pure is current. Grip in rain is still largely a scalar/scripted μ drop + CSP surface wetness, not ACC's water-film model. **For WEB-AC, treat Sol/Pure as the visual bar, ACC as the physics bar.**
Sources: [prism Sol vs Pure](https://www.prismshaders.com/blog/sol-vs-pure-vs-prism-the-evolution-of-sim-racing-shaders), [simracingcockpit Sol/Pure](https://simracingcockpit.gg/how-to-install-sol-assetto-corsa/), [zemods Sol vs Pure](https://zemods.org/6075-sol-pure-assetto-corsa.html), [steam Sol weather-plan guide](https://steamcommunity.com/sharedfiles/filedetails/?id=1638708312).

## 3. ACC dynamic system

### 3.1 Inputs (single-player sliders = server `event.json`)
`ambientTemp` (mean, °C, e.g. 26), `cloudLevel` 0.0–1.0 step 0.1, `rain` 0.0–1.0 step 0.1, `weatherRandomness` 0–7 (0=static, 1–4 fairly realistic, 5–7 sensational/big swings); per session `hourOfDay` 0–23, `dayOfWeekend` 1=Fri/2=Sat/3=Sun, `timeMultiplier` 0–24, `sessionType` P/Q/R, duration. With randomness>0, `rain`/`cloudLevel` are **baselines/probabilities**, not guarantees; rain needs cloud first — sky fills, track temp drops, then rain. `simracerWeatherConditions=1` caps rain/wetness at ~2/3 max (medium-heavy ceiling).
Kunos preset recipes (cloud/rain/randomness): anything-can-happen 0.25–0.35/0.2/5–7; guaranteed sunny 0–0.4/0/1–3; guaranteed overcast dry 0.6–1.0/0/1–3; overcast possible rain 0.6–0.9/0/4–7; light-medium rain all weekend 0.6–0.8/0.1–0.3/1–3; medium-heavy rain 0.6–1.0/0.45–0.8/1–3.
Track-surface evolution runs in **real time, not sped by timeMultiplier**; weather changes are sped up. Forecast widget: now +10 min +30 min, can change its mind at high randomness.
Sources: [myblackbox ACC server config (handbook 1.10.2)](https://www.myblackboxhosting.com/guides/acc-server-configuration/), [scribd Server Admin Handbook](https://www.scribd.com/document/463021796/ServerAdminHandbook-v7b), [solox ACC weather guide](https://solox.gg/acc-weather-guide/).

### 3.2 Temperatures
Only mean ambient is set. Actual ambient = f(time of day, cloud); track = f(ambient, sun exposure/cloud). So FP 10:00 / Q 14:00 / R 17:00 same weekend = significantly different track temps + rubber ⇒ pressures must be re-set per session. Lower temp = more power/grip potential but tyres fall out of window; wet tyre optimum ~30 °C, ideal 29–31 psi, wide window. Garage/MFD shows grip status, forecast, ambient+track temp, wind.
Source: [ACC Drivers Guide](https://docs.google.com/document/u/0/d/1xo52PFjuMrvILXtC-5R_9yS_9lGox6PS6JzA19Qjvz0/mobilebasic?pli=1).

### 3.3 Grip states (labels, not %)
Sequence: **GREEN** (no rubber/marbles, most slippery dry, grip even everywhere) → **FAST** (medium rubber/marbles, grippier line, slippier off-line) → **OPTIMUM** (max rubber, max line grip, off-line very slippery) → **GREASY** (rubbered line just wet, very slippery) → **DAMP** (low wetness, slicks manageable if improving) → **WET** (high wetness, puddles, wets recommended) → **FLOODED** (standing water, no drying line).
Green/Fast/Optimum each span ~20–40 points of a 0–100 internal range — **not a specific %**; higher line grip ⇒ bigger off-line drop-off (marbles). Weekend rule: Fri low/green, Sat high/fast, Sun optimum (support races simulated between sessions). Rubber level ∝ cars circulating.
Sources: [ACC Drivers Guide](https://docs.google.com/document/u/0/d/1xo52PFjuMrvILXtC-5R_9yS_9lGox6PS6JzA19Qjvz0/mobilebasic?pli=1), [gtplanet ACC grip summary](https://www.gtplanet.net/forum/threads/assetto-corsa-competizione-coming-to-ps4-and-xb1-arrives-june-23.392628/page-55).

### 3.4 Rain physics (Aris/Kunos)
Not a grip scalar: **water-film depth** simulated; tyre drains by tread/load/speed or aquaplanes. Slicks in rain first lose heat/pressure → nervous car, then aquaplaning. Rubbered wet line very slippery until heavy rain cleans it; kerbs very slippery wet; wet rolling resistance + spray. Drying: racing line dries first as cars pass (dry line), off-line stays wet — wet/dry split rewards line choice; track lags sky both ways (rain starts ⇒ minutes of greasy before damp/wet; rain stops ⇒ stays wet, then dry line). AI pit for tyres at randomised rain thresholds. Wind rises around transitions.
Sources: [overtake Aris tyre blog](https://www.overtake.gg/threads/assetto-corsa-competizione-blog-post-2-tyres.159095/), [ACC v1.0 changelog mirror](https://gameupdatenotifier.com/g/assetto-corsa-competizione/v/assetto-corsa-competizione-launches-today-on-steam), [solox](https://solox.gg/acc-weather-guide/), [simracercentral ACC guide](https://simracercentral.com/assetto-corsa-competizione-guide/).

### 3.5 Visuals
UE4: volumetric fog, bloom, dynamic sky/cloud, rain streaks + windshield droplets (spray from car ahead hits screen by distance/speed/wetness; auto-wipers react to spray too), rooster-tail spray, wet/damp surface darkening + reflections (readable low-wetness change), puddles, headlight cones + glare on wet pavement at night, track floodlighting at night venues, brake-light glow in spray. Night+rain at Brands/Misano was the early marketing shot: black sky, headlight pools, specular wet tarmac.
Sources: [steam ACC EA6 changelog](https://store.steampowered.com/news/posts/?feed=steam_community_announcements&appids=805550&enddate=1551894999), [gtplanet ACC Misano screenshots](https://www.gtplanet.net/assetto-corsa-competizione-continues-to-look-impressive-in-latest-batch-of-screenshots/).

## 4. Visual reference notes (sky/fog/rain/headlights)
- AC vanilla clear noon: pale blue sky dome, hard shadows, saturated tarmac, no clouds motion. Light/mid/heavy clouds: static cloud texture layers, sun dimming, flatter light. Light/heavy fog: exponential fog to horizon, desaturated, braking boards appear late; fog colour matches sky horizon.
- AC 08:00/18:00: low warm sun, long shadows across track, glare; still fully daylit.
- CSP/Pure golden hour/night: orange→purple gradient, volumetric-ish clouds, headlight pools, wet SSR streaks, emissive track lights.
- ACC overcast rain day: grey sky, dark wet asphalt (albedo ↓, roughness ↓), white spray, red rain light, droplets+wiper arc in cockpit.
- ACC night rain: near-black surroundings, headlight cones, specular streak reflections, spray lit from behind, floodlit corners only.
- Drying line visual: matte lighter dry band on racing line vs dark glossy wet off-line — must be readable at speed, it's a gameplay cue, not decoration.

## 5. Images
7 Steam store screenshots (1280×720 JPEG q80, 63–136 KB, reference only, do not ship; URLs/licence in `sources-weather-time-grip.json`): `weather-acc-dawn-headlights.jpg`, `weather-acc-night-headlights.jpg`, `weather-acc-night-floodlit.jpg`, `weather-acc-wet-dusk-spray.jpg`, `weather-acc-clear-day.jpg`, `weather-ac-overcast.jpg`, `weather-ac-golden-hour.jpg` in `../images/physics/`.

## Replicate in WEB-AC:
**Weather system spec (ACC physics, AC preset clarity, web budget)**

1. **State (authoritative, seeded, syncable):** `clockHour` 0–24, `timeMultiplier` {0,1,2,5,10,24}, `ambientMeanC` 5–38, `cloud` 0–1, `rain` 0–1, `randomness` 0–7, `windDirDeg`, `windMs`. Derived per tick (1 Hz weather, not per physics step): `ambientC = mean + diurnal(hour) − 4·cloud`, `trackC = ambient + sunHeat(hour,cloud)·(1−0.8·wetness)`, sun azimuth/elevation from hour+track lat/long.
2. **Presets (one-click, AC-familiar names):** Clear / Mid Clear / Light Clouds / Mid Clouds / Heavy Clouds / Light Fog / Heavy Fog (static, randomness 0, AC parity) + ACC recipes: Guaranteed Sunny, Overcast Dry, Anything Can Happen, Light Rain, Heavy Rain, Drying, Night, Night Rain (cloud/rain/randomness per §3.1 table). Plus custom sliders cloud/rain/randomness/ambient/hour. Grip preset separate: Dusty/Old/Slow/Green/Fast/Optimum with §2.4 current numbers.
3. **Dynamic evolution:** cloud/rain as slow Ornstein-Uhlenbeck/random-walk toward baseline, variance ∝ randomness, rain gated by cloud>0.5, transitions over 3–15 min (scaled by timeMultiplier); forecast = projected state +10/+30 min with uncertainty widening by randomness. Weather slots/plans (Sol-style list: type, holdMin, changeMin, ambientC) as advanced mode.
4. **Track surface field (the core):** per-sector (e.g. 128 longitudinal × 3 lateral: line/off-line/kerb) `rubber` 0–1, `wetness` 0–1 (film mm proxy), `marbles` ∝ rubber off-line. Init rubber from grip preset (Dusty .1 … Optimum 1.0, start μ% per table). Cars on line: rubber += rate·load·slip, marbles shed off-line; rain: wetness += rain·k, rubber wash-off slow, greasy factor when wetness∈(0.02,0.2) on high rubber; drying: wetness -= (sunHeat + carPasses·traffic) — line dries first naturally. Session transfer: carry rubber×transfer% to next session; weekend Fri/Sat/Sun initial rubber 0.2/0.6/0.9.
5. **Grip model per tyre contact:** `μ = μTyre(temp,pressure,wear) · gripScalar(preset→100%) · (0.92+0.08·rubberLine) · (1−0.25·marblesOffLine) · wetFactor(film, tread, speed, load)`; aquaplaning when film > drainCapacity(tread depth, speed, load) ⇒ μ collapses toward 0.15, steering lightens. Kerb μ ×0.5 wet, grass/gravel own μ + dirt pickup timer. Labels derived: Green/Fast/Optimum by mean rubber, Greasy/Damp/Wet/Flooded by mean wetness — show label + ambient/track temp + forecast in garage/HUD (ACC MFD parity).
6. **Visuals (Three.js/web):** sky dome shader (gradient by sun elevation + cloud cover), directional sun + hemisphere, fog exp2 density by fog preset/cloud/rain, cloud layer (scrolling noise texture, opacity=cloud), rain particle streaks (instanced, ∝rain, wind-slanted) + spray sprites behind tyres (∝wetness·speed), windshield droplets overlay in cockpit + wiper clear arc, wet tarmac via roughness/albedo maps blended by wetness field texture (drying line visible), puddle specular in low spots, headlights = 2 spotlights/player + emissive+fake cones for AI (auto-on <18:30/>06:30 or rain), track floodlights emissive at night, brake/rain-light glow sprites in spray. Quality tiers: rain/spray counts, reflections off/low/SSR-ish planar.
7. **Audio/HUD cues:** rain noise ∝rain, spray hiss, tyre squeal pitch by slip; HUD weather widget (icon, ambient/track °C, grip label, +10/+30 forecast), pit-crew tyre call when wetness crosses slick/wet threshold.
8. **Determinism/multiplayer:** seed + tick-indexed weather state broadcast 1 Hz; surface field delta-synced per sector; late joiners get field snapshot. Static mode (randomness 0, frozen clock, Optimum 100%) = hotlap/leaderboard parity with AC.
