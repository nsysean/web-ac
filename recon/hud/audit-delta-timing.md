# WEB-AC Wave3 R2 — Audit: delta / lap timing / sectors vs `delta-lap-apps-deep.md`

Scope inspected: `recon/hud/delta-lap-apps-deep.md`, `src/ui/deltaBar.js`, `src/ui/hud.js`,
`src/ui/apps.js`, `src/race/timing.js`. Recon only; no code changed.
Recon shorthand: number = **cumulative** `delta(s)=t_cur(s)−t_ref(s)`; bar colour/direction =
**pacing** `d(delta)/dt` (Sidekick/DeltaBar/AC Sectors). The two routinely disagree in sign.

## What already matches (keep)

- `timing.js` core equation is right: trace recorded per lap, `deltaMs = elapsed − interp(bestSamples, progress)`,
  `null` (never fake `+0.000`) with no reference / on out lap; `predictedLapMs = best + delta`;
  `pacingMsPerSec` exists (~1 s anchor); `theoreticalBestMs = Σ bestSectors`; invalid lap earns no
  best/sector/reference credit and mid-lap sector bests are rolled back on `invalidate()`;
  best-lap trace only becomes reference from the next lap; crossing times interpolated.
- `deltaBar.js`: right = faster / left = slower (AC Sectors convention, labelled scale `+1.0 … −1.0`),
  fill length ∝ |delta| clamped ±1 s with number unclamped, numeric gradient saturating ±0.5 s,
  reference label slot, invalid greying + tag *implemented in the component*, light smoothing, snap on discontinuity.
- `hud.js`: current/last/best/PB/pred rows, invalid tag on current lap, sector dots current=yellow.

## Ranked mismatches

### 1. Pacing signal is computed but never displayed — cumulative encoded three times
`timing.pacingMsPerSec()` has no consumer in the inspected UI. `deltaBar.js` colours **both** number
and fill by cumulative sign (`is-faster/is-slower` from `shown`), and `hud.js` repeats the same
cumulative value in the timing-panel delta chip (21 px) plus the top-centre bar (24 px).
Recon §0/§2/§5: fill **length** = cumulative, fill **colour** = gaining/losing *now*; Sidekick crop
`+3.57` red number over green pacing bar is the canonical case this build cannot render — a driver
recovering from +3.5 s sees solid red everywhere and no "gaining now" cue.
**Correction:** `update(deltaMs, {pacingMsPerSec, …})`; number + fill length from cumulative,
fill colour from pacing: `pacing < −10 ms/s` green `#00C853`, `< −150 ms/s` bright `#00FF41`
(continuous saturation between, DeltaBar "significantly faster"), `> +10` red `#FF2222`,
`|pacing| ≤ 10 ms/s` grey `#8A8A8A` (AC Sectors unchanged). Delete the duplicate chip or repurpose
it as the pacing readout (`▲ gaining 0.12 s/s`); never colour cumulative and pacing with one element.

### 2. HUD never passes invalid / out-lap / reference into the delta bar
`hud.js:672` calls `deltaBar.update(deltaMs)` with no opts, so the component's invalid greying,
`INVALID` tag, out-lap hide and reference label are dead code in situ: on a cut lap the bar keeps
showing live green/red while the timing panel shows red current + INVALID tag — contradictory signals.
Label is permanently `Delta · Best` with no reference time.
**Correction:** `update(lap.deltaMs, {invalid, outLap: lap.awaitingStart||lap.pitLap, reference: refLabel})`
every frame; label `DELTA PB 1:34.943` (name + reference time, recon §5 anti-pattern is the unlabelled bar);
invalid ⇒ grey hatched fill + red `INVALID` tag, delta frozen or greyed, predicted row greyed too
(currently `Pred = best+delta` renders normally on invalid laps in both `hud.js:827` and `timing.predictedLapMs`).

### 3. No PB reference, no persistence, no reference selection at all
`timing.js` has exactly one reference: session-best trace. No PB trace/time persisted per
car+track+layout (Sidekick folder / DeltaBar JSON / AC Sectors / ACC Statistics), no
Session/PB/Optimal/Sector/Last cycling, no click-to-cycle (bar is `pointer-events:none`), no yellow
mode-change flash, no orange/`*` fallback-partial label, no `(out lap)` partial reference.
`hud.js` PB row reads `lap.pbMs ?? personalBestMs …` which `timing.js` never supplies → permanent
`--:--.---` from this stack. ACC stint rule also absent: no pit concept in `timing.js`, so delta
continues across a pit visit instead of hiding (Sidekick) or resetting to stint best (ACC).
**Correction:** persist `{pbMs, pbSamples, bestSectorsMs}` in localStorage keyed `car|track|layout`
with reset/delete; reference enum `SESSION|PB|OPTIMAL|SECTOR|LAST`, click cycles with 300 ms yellow
flash + persistent label; selected-but-missing ⇒ orange label + `*` and fallback to session;
`pitLap` ⇒ hide delta (or `*` partial from pit exit, labelled); stint change ⇒ session reference reset, PB survives.

### 4. Sectors are dots, not a timing app — and "done = green" is a false claim
`hud.js:839-858` renders only `S1…Sn` pills: current yellow, completed **green regardless of pace**.
Recon: green = PB sector, purple = session-best sector, yellow/white = slower, orange label = invalid.
No sector times, no Last/Best/Tgt rows, no delta-to-best-sector, no micro-sector strip
(yellow current / purple best-micro), no theoric row, no lap-end splash — despite `timing.js` already
exposing `currentLapSectorsMs`, `bestSectorsMs`, `lastLapSectorsMs`, `theoreticalBestMs` and sector
events with `deltaToBestSectorMs`/`isBestSector`, none consumed. Count clamped 1–9 with default 3
(recon: track-defined, auto-scroll when many, 1 = full lap); contract mismatch: HUD expects
`lap.sector` 1-based (0 = none) while `timing.currentSector` is 0-based — the +1 adapter is not in
the inspected files, so direct wiring shows no current sector in S1 and never highlights the last.
`apps.js` has no timing/sectors app at all (`APP_IDS = standings/tyres/damage/pedals/session`),
so there is no AC-style movable Performance Delta / Sectors app or DeltaBar timing window.
**Correction:** sector chips coloured by outcome
`purple if sectorMs == fieldBestSector else green if sectorMs < prevBestSector else yellow; orange label if invalid; grey pending`,
each chip `S1 34.280 +0.567`; add `sectors` app (Last/Best/Tgt columns + micro strip + Theoric
`= Σ bestSectorsMs`); document `sector = currentSector + 1`, `sectorCount = checkpoints.length + 1`.

### 5. Invalid / lap-end state machine gaps
- No next-lap-invalid when final-sector cut gains entry speed (ACC quali rule, recon §6.2).
- No tyres-out allowance input — only manual `invalidate(reason)`; no pit-lane sector exclusion,
  no AI/replay/pause invalidation.
- Provisional sector best is published live (`isBestSector`, `bestSectorsMs` updated mid-lap) then
  rolled back if the lap is later invalidated: a purple/green flash for a sector that recon says
  "cannot be new best". Mark provisional (hollow chip) until lap completes valid.
- `theoreticalBestMs` updates mid-lap the instant a sector best lands; recon: theoric reference
  activates **next lap only**. Snapshot optimal at lap start for delta use.
- `lastLapValid` exists but HUD never reads it: invalid last lap renders as a normal Last row;
  no dark/red splash, no green/red lap-end splash, no 5 s lap-end gap hold (delta instantly resets
  to the new lap, `_deltaHistory` cleared at the line), no dominant-event takeover for new best/PB.
  HUD toast is a generic 3.4 s regex-classified message (`best` ⇒ green "good", never purple);
  `deltaBar.createToasts` (with purple `best` kind) is never instantiated by `hud.js`.
**Correction:** on lap event hold `finishedDelta = lapTimeMs − refMs` in the bar for 5 s; splash
green faster / red slower / dark invalid; session-best toast purple `#B400FF`, PB green `#2ECC40`,
invalid red; Last row greyed + `INVALID` when `lastLapValid === false`.

### 6. Colour/threshold inconsistencies between the three delta renderers
| Renderer | Even band | Saturation | Scale | Green/red |
|---|---|---|---|---|
| `deltaBar.js` | \|Δ\|<30 ms white | gradient 30→500 ms | ±1000 ms | `#2ee66b` / `#ff2a1f` |
| HUD chip | \|Δ\|<20 ms neutral | **full colour at 20 ms** | — | `#00e676` / `#ff2a20` |
| HUD fallback bar | \|Δ\|<20 ms | full colour | **±2000 ms** | `#00e676` / `#ff2a20` |
At +25 ms the chip is solid red while the bar reads even/white; fallback fill is half the main bar's
length for the same delta. Recon: gradient green→white→red across ±0.5 s, white within ~±0.03 s,
green `#00C853`, red `#FF2222`, bar full-scale ±1 s default (options 0.5/1/2/5 — none offered).
Best row is always purple `#c04dff` and PB always green `#2ee66b`: purple must mean *session-fastest
in the field*, not "my session best"; if own best is not field-fastest it is green/white, and PB
green only when it is not also the session best. Invalid current lap is red `#ff5546` (recon: orange
sector label / dark splash / greyed time + red tag — pick one system).
**Correction:** one shared `deltaColour(ms)`: `mix = clamp((|ms|−30)/470, 0, 1)` white→`#00C853`/`#FF2222`
used by chip, bar and fallback; fallback scale ±1000 ms; colour Best by holder
(`bestLapMs == fieldFastestMs ? purple : green`).

### 7. Pacing/delta numerics: stale-progress drift, unsmoothed endpoint slope, sparse trace
- `deltaMs(now)` pairs `now` with the *last reported* progress: called between updates (or paused)
  elapsed grows while progress is frozen ⇒ delta drifts +1 s/s and pacing reads ≈ +1000 ms/s
  "losing" while stationary. Guard: cache delta at update time, or require `now == lastUpdateMs`.
- `pacingMsPerSec` is a two-endpoint difference (anchor nearest 1 s within 250–1250 ms), no
  regression/EMA — noisy at sample boundaries. Recon: 0.5/1/2 s window + sensitivity.
  **Correction:** least-squares slope over trailing 1 s of `(t, delta)`, or EMA
  `pacing += (inst − pacing)·(1−e^(−dt/0.35))`, clamp ±1000 ms/s, deadband ±10 ms/s (item 1).
- Trace sampling is progress-only (`SAMPLE_STEP = 0.005`, ~200 pts/lap) vs recon ≥20 Hz
  time-vs-spline; interpolation clamps past the last sample (`progress ≥ last ⇒ last.timeMs`),
  overstating delta in the final partial step. Record at ≥20 Hz **and** ≤0.5% progress, append
  finish sample (already done for best lap).
- Display smoothing (tau 90 ms lerp) also smooths the *number*: at 1 s/s pacing the readout lags
  truth by ~90 ms. Smooth fill geometry only; number shows raw cumulative (DeltaBar `bar_smooth`
  is a toggle — none offered; `bar_moves` pill-riding-fill also absent, number is fixed top-right).

### 8. Format drift
Delta rendered three ways: bar `-0.123s`, chip `-0.123`, `timing.formatDelta` `-0.123`; zero is
`±0.000s` in the bar but `+0.000` in chip/timing; HUD `fmtDelta(-0.4)` → `-0.000` (sign from raw ms,
`timing.js`/`deltaBar.js` both guard this — HUD doesn't). HUD `fmtTime(≤0)` → `--:--.---`, so current
lap reads placeholder at the line instead of `0:00.000`. Minutes unbounded in HUD/timing (`62:03.250`)
but `deltaBar.formatLapMs` rolls to hours. Placeholder `--.---` vs Sidekick `-.--` is fine for
3 dp tables (recon §5) but must be one choice everywhere; sector format `SS.mmm`
(`timing.formatSectorTime`) exists and is unused.
**Correction:** single formatter module: lap `M:SS.mmm`, delta signed 3 dp no `s` in tables / `s`
only in bar pill, `+0.000` at zero, placeholder `--:--.---` / `--.---`.

### 9. Layout vs recon measurements
- Bar: `min(420px,72vw)` ≈ 21.9% W @1920 (recon DeltaBar pill 24.5% W × 2.6% H, fully rounded,
  grey `#B8B8B8` track, no labels). Current panel ≈68 px ≈ 6.3% H with head label + scale row,
  parallelogram clip, near-black track `rgba(255,255,255,.07)` — closer to AC Sectors detached bar
  than DeltaBar; acceptable if chosen deliberately, but then it needs the reference name+time and
  pacing colour of that app (items 1–3). Scale labels `+1.0/+0.5/0/−0.5/−1.0` are extra vs both.
- No Sidekick bottom strip (35% W × 5.1% H, sections/pages Alt+A/Alt+S, timings
  current/last/sb/pb, deltas sb/pb/front/back, `-.--` placeholder, scale/opacity settings) and no
  ACC fixed-slot mode (F2 cycle, reference-time item) — current top-left timing block
  (19.5vw/372 px, current 31 px, rows 17 px) is a hybrid; gap front/back delta pages absent
  (only gap-to-leader row).
- Mobile (`max-width:820px`): delta slot jumps to `bottom:300px` (arbitrary, overlaps speedo/minimap
  zone), bar still 72vw, apps stack `display:none` — a future sectors app would vanish on small screens.
- Aria: `role="img"` label rewritten on every ms change of target delta — screen-reader spam;
  throttle to 2 Hz / on sign change, include pacing state.

## Fix order for build:
1. Wire pacing end-to-end: `hud.js` passes `{invalid, outLap, reference, pacingMsPerSec}`; bar fill colour = pacing (green/bright/grey/red, ±10 ms/s deadband), length+number = cumulative; remove/repurpose duplicate delta chip.
2. One shared delta colour/formatter (30 ms even band, ±0.5 s gradient, `#00C853`/`#FF2222`, ±1 s scale incl. fallback, `-0.000` guard); Best purple only if field-fastest.
3. PB persistence per car+track+layout + reference cycling (Session/PB/Optimal/Sector/Last) with label `DELTA PB 1:34.943`, yellow flash, orange/`*` fallback, pit-lap hide / stint reset.
4. Sectors app in `apps.js`: Last/Best/Tgt + micro-sector strip + Theoric, outcome colours (purple/green/yellow/orange), `sector = currentSector+1` contract; HUD dots adopt same colours.
5. Lap-end behaviour: 5 s finished-delta hold, green/red/dark splash, purple session-best vs green PB dominant toast (use `createToasts`), invalid Last row from `lastLapValid`, provisional sector-best marking, theoric next-lap activation, next-lap-invalid on final-sector cut.
6. Numerics hardening: delta cached at update (no stale-progress drift), regression/EMA pacing over 1 s clamped ±1000 ms/s, ≥20 Hz trace sampling, number unsmoothed (fill-only smoothing + `bar_smooth`/`bar_moves`/range options).
7. Layout pass: choose DeltaBar pill (24.5%×2.6%, rounded, grey track) vs AC Sectors panel and match it fully; Sidekick strip / ACC slot as alternate modes; fix mobile delta placement and apps hiding; throttle aria updates.
