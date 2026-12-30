# WEB-AC round2 T5-A3 — missing stock apps, batch 2

Scope honoured: only `src/ui/apps.js` edited (append-style, batch-1 pattern:
7 ids/meta/icon entries, 1 CSS block, 7 sections after Input Graph, 7 update
fns + 7 dispatch lines) + this report. No git, no browser. File re-read
before editing — batch 1 (`gears`/`inputs`) and the T5-A1 app-bar/desktops
refactor landed mid-task; batch-2 ids are distinct from both, and the new
apps ride the registry-driven bar/desktops/persistence automatically.
Relative/standings needed no work: already present and rich (interval +
gap, PIT/PEN/RET tags, top-3 pinning, 4-ahead/3-behind relative window).

## New apps (all opt-in: hud.js passes an explicit `visible:` list without
them, so they start hidden and toggle from the right-edge app bar)

### `laphist` — Lap History (stock A4 Lap Times)
- Current (red when lap invalid) / Last / Best (green when last = best) /
  Theoretical best when sent; S1–S3 chips from
  `lapInfo.currentSectorsMs` vs `bestSectorsMs` (green ≤ best sector,
  orange slower), else a ▶ marker on the sector being driven.
- Last 8 completed laps, most recent first: `L<n>`, time (✕ if invalid),
  delta vs best (`BEST` for the best lap). History from
  `lapInfo.lapHistory`/`history` array when a producer sends one, else
  accumulated internally from `lastLapMs` as `completedLaps` advances
  (director sends no history array today); resets when `completedLaps`
  goes backwards (new session). Placeholder until a lap completes.

### `deltamini` — Delta (stock A5 Performance Delta, compact)
- Big ±0.000 value (green gaining / red losing / white within ±30 ms /
  grey + "invalid lap"), centre bar ±2 s scale, green grows right of
  centre when gaining (hud fallback-delta convention), Predicted + Best
  rows. `deltaMs` preferred; bare `delta` read as ms ≥20, else seconds.
  Out lap (`outLap`/`awaitingStart`) shows `--.---` / "out lap". The big
  top-centre bar remains deltaBar.js — this is the in-stack mini.

### `fuelers` — Fuel / ERS (stock B2 ERS + fuel summary)
- Fuel litres (fraction or litres, capacity from config/carDef), fuel bar
  (amber <18%, red <8%), laps-left + fuel/lap only when a per-lap figure
  is provided (`--` otherwise; measured consumption stays in Session).
- ERS charge + lap-allowance bars and Deployment/Recovery/MGU-H rows,
  bound from `state.ersCharge`/`ersLapAllowance`/`ersDeployment`/… or a
  nested `ers{}` object. Absent on non-hybrid cars (stock rule: absent
  hardware = absent UI) with a one-line "ERS not fitted on this car" note;
  hybrid detected via `carDef.engine` (e.g. `v6hybrid`), `carDef.hybrid`,
  or any ERS telemetry arriving. `--` bars on a hybrid with no telemetry.

### `trackmini` — Track Map (stock A9, north-up mini)
- Canvas outline from `trackDef.controlPoints` (Chaikin-smoothed when
  sparse, drawn as-is when dense like Monza's sampled centreline),
  start/finish ring, car dots from `data.positions` or standings x/z
  (player red with white ring, pit cars grey), track name + length row.
  Outline cached per track; redraw throttled to ~15 Hz; placeholder when
  no outline data. The big rotating map remains minimap.js.

### `chatflags` — Chat & Flags (stock A13 Chat + flag state)
- Flag chip + text with priority: black/DSQ > wrong way > penalty
  (director penalty text / reason + countdown) > yellow (with sector) >
  blue > white > chequered/finished > final lap > invalid lap > green;
  track-limits warning count appended. Sources: `lapInfo.sessionFlag`/
  `flag`/`penalty*`/`warnings`, player standings entry.
- Last 6 chat messages (`data.chat`/`messages`/`chatLog`, string or
  `{name,text,system}` entries, textContent-only) plus the host banner
  `data.message` as a system line. No chat input — single-player has no
  chat producer; placeholder says so.

### `setupinfo` — Setup summary (extra; closest stock is B1 Electronics)
- Car/class/drivetrain/compound/fuel load, ABS + TC mode (Factory/On/Off
  + level when sent), brake bias %F, auto gear/clutch, ideal line,
  stability/damage %, tyre-wear and slipstream multipliers. Rows appear
  only when the data exists (assists from `settings.assists` /
  `data.assists` / `config.assists`).

### `raceinfo` — Race Info (extra event summary)
- Mode, track, length, car, field size, lap x/y (quali minutes in quali),
  position P x/n, gap ahead (player interval, "Leader" in P1), gap behind
  (next car's interval), conditions (weather · clock), ambient/grip, AI
  strength/aggression, penalties mode. Session clock/fuel stay in Session.

Also: app-bar buttons shrink at ≤980px/≤800px viewport height — 15
registry apps × 56px would push the desktop dots off a 720p screen (the
bar has no overflow clipping by design, tooltips extend left).

## Verification
- `node --check src/ui/apps.js` ✅
- Registry probe: `APP_IDS 15
  standings,relative,tyres,damage,pedals,session,gears,inputs,laphist,
  deltamini,fuelers,trackmini,chatflags,setupinfo,raceinfo`
- DOM-stub smoke (createApps + update, no browser): empty/junk data →
  placeholders, no throw; two completed laps → history L2 `1:24.900
  +1.444` / L1 `1:23.456 BEST`; delta `+0.456`, predicted `1:23.912`;
  hybrid fuel/ERS `42.5 l`, 17 laps left, ERS 62%, Deployment 3, note
  hidden; Monza track row; chat + banner; setup Factory ABS / 58.0% bias
  / Soft; race P2/3, gaps +1.234/+0.876, AI 94%; yellow-flag sector,
  penalty text, history reset on new session, provided-history array with
  invalid mark, ERS note on non-hybrid, toggle/desktop-switch with the
  new ids. All ✅

## Stock-28 coverage after batch 2
Registry now **15 apps**. Direct stock equivalents in the registry:
**10/28** — A2 Tyres, A3 Gears, A4 Lap Times (`laphist`), A5 Performance
Delta (`deltamini`), A6 Realtime (`relative`), A7 Rankings (`standings`),
A9 Track Map (`trackmini`), A10 Pedals, A13 Chat (`chatflags`), B2 ERS
(`fuelers`). Non-stock extras in registry: `damage` (stock = fixed Ctrl+Q
overlay), `session`, `inputs`, `setupinfo`, `raceinfo`.

Covered outside the registry: A1 Essentials (hud.js cluster), A12 Pitstop
presets (`createQuickPitApp` appended in this file by T6-A5, not in
APP_IDS). Partial: B1 Electronics (lamps in Pedals + `setupinfo`), B5 FFB
(bar in Pedals), A16 Time of day (conditions/clock in Session/Race Info).

Still missing entirely (13): A8 Friends Leaderboard, A11 G-meter, A14
Help, A15 Onboard settings, B3 Audio, B4 Image/PP, B6 Render Stats,
C1–C6 dev apps (AI, Car Physics, Wings, Suspension, Telemetry, Engineer).

**Score: 10/28 as toggleable registry apps (15 registry entries total);
12/28 counting A1/A12 fixed equivalents; +3 partial (B1/B5/A16).**
