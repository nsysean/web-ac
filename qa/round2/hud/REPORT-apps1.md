# WEB-AC round2 T5-A2 — missing stock apps, batch 1

Scope honoured: only `src/ui/apps.js` edited (append-style: 2 ids/meta entries,
CSS block, 2 sections after Session, 2 update fns, 2 dispatch lines, header
note) + this report. No git, no browser. File re-read before editing;
teammate app-bar change had not landed at edit time (mtime/size checked).

## Batch-1 audit (what already existed vs added)

| Batch item | Before | Now |
|---|---|---|
| Tyres (temps/pressures/wear per corner) | ✅ `tyres` — 2×2 corners, I/M/O tread bars + brake bar, psi + delta vs ideal, life % + wear bar, compound label | unchanged |
| Damage (per-zone) | ✅ `damage` — SVG silhouette, 13 zones (wings/nose/sides/cockpit/engine/gearbox/4 wheels), worst-zone + hint, impact flash | unchanged |
| Pedals / inputs graph | ⚠️ `pedals` bars (C/B/T/FFB + ABS/TC/DRS/HB lamps + steering) but **no trace graph** | ✅ **new `inputs`** scrolling graph (below) |
| Gear/speed mini | ❌ no app (only fixed hud.js cluster) | ✅ **new `gears`** (below) |
| Session info | ✅ `session` — mode, conditions, lap, fuel, fuel/lap, laps left, to-finish, clock | unchanged |

## New apps

### `gears` — stock A3 Gears (gear/speed mini)
- Huge gear digit (`R` amber, `N`, 1–8; `--` if `state.gear` absent), speed
  (`state.speedKmh` → `state.speed` m/s → `hypot(vx,vz)`; km/h or mph from
  `settings.units`; `--` if none), RPM numeric (`-- RPM` if absent).
- Rev bar vs shift point (`carDef.shiftRpm`/`state.shiftRpm`, else
  `redlineRpm`×0.97, redline default 8000 — mirrors hud.js): white → yellow
  ≥90% → orange → red, bar + digit flash at ≥99% in a forward gear.
- Sub-bars, all `--`/empty when the producer sends nothing:
  BOOST (`boostBar` /2 bar, `boostPsi` /29, `boostKpa` /200, bare
  `boost`/`turboBoost` as fraction), ERS charge
  (`ersCharge`/`batteryCharge`/`ers`/`batteryPct`/`kersCharge`),
  LAP allowance (`ersLapAllowance`/`ersLapRemaining`/`lapEnergyRemaining`).

### `inputs` — Input Graph (pedals trace; extra beyond stock 28, like damage/session)
- Canvas (464×144 backing, 72px CSS) scrolling ~6 s trace sampled at 30 Hz:
  throttle green, brake red, clutch blue (0–100% over 0/50/100 grid),
  steering grey about centre. Right-aligned history, oldest scrolls off.
- Legend `THR/BRK/CLU/STR` live %, `--` per channel when absent; absent
  channels trace flat 0. Reads `data.input` then `state`, same keys as pedals.
- Only samples/draws while visible and expanded.

Both are opt-in: hud.js passes an explicit `visible:` list without them, so
they start hidden and toggle from the app-bar buttons (GEAR / INP) — stock
behaviour. No hud.js change made (out of scope).

## Verification
- `node --check src/ui/apps.js` ✅
- Registry probe: `APP_IDS 8 standings,relative,tyres,damage,pedals,session,gears,inputs`
- DOM-stub smoke probe (createApps + update, no browser): empty data →
  gear/speed/sub-bars/legend all `--`, no throw; full data → gear 4,
  187 km/h, 7900 RPM, shift flash on, `1.35 bar / 62% / 40%`,
  legend `THR 85% BRK 0% CLU 0% STR -30%`; reverse+mph+psi →
  `R`, `20 mph`, `14.5 psi / -- / --`. ✅ (caught and fixed a fragile
  firstChild text-node speed update during this probe.)

## Stock-28 coverage after batch 1

In `apps.js` registry (8): **A2 Tyres, A3 Gears (new), A6 Realtime
(`relative`), A7 Rankings (`standings`), A10 Pedals** = 5 of 28, plus
non-stock extras `damage` (stock = fixed Ctrl+Q overlay), `session`
(fuel/session), `inputs` (trace graph).

Covered elsewhere in HUD, not as apps: A1 Essentials (hud.js bottom-right
cluster), A4 Lap times (hud.js timing panel), A5 Performance delta
(deltaBar.js), A9 Track map (minimap.js). Partial: B1 Electronics
(ABS/TC/DRS lamps inside pedals), B2 ERS (charge/lap bars inside gears),
B5 FFB (bar inside pedals).

Still missing entirely: A8 Friends Leaderboard, A11 G-meter, A12 Pitstop
presets, A13 Chat, A14 Help, A15 Onboard settings, A16 Time of day
(session shows conditions/clock only), B3 Audio, B4 Image/PP, B6 Render
Stats, C1–C6 dev apps (AI, Car Physics, Wings, Suspension, Telemetry,
Engineer).

**Score: 5/28 as toggleable apps; 9/28 if counting fixed HUD equivalents
(A1/A4/A5/A9); +3 partial (B1/B2/B5).**
