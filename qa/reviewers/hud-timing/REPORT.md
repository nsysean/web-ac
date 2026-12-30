# Reviewer 8/15 — HUD timing / delta / standings / minimap / apps

Area: lap/sector timing, delta bar+number, standings tower/relative, minimap,
tyre/damage/fuel apps, flags/messages. Recon: `recon/hud/lap-timing-sectors-delta.md`,
`standings-position-gaps.md`, `minimap-flags-penalties-pit.md`, `tyres-damage-fuel-ers.md`,
`audit-*.md`, `recon/images/hud/`. Drive: `drive.mjs` (harness, flock queue).

## Prime suspect verdict (code, pre-browser; browser confirmation in iter logs below)

- **Flags: NEVER displayed.** Director produces `lapInfo.flag/sessionFlag/flagSector`
  (green/yellow/blue/black/chequered, `director.js _refreshFlags`) but `hud.js` never
  reads any of them — no flag banner element exists. Only countdown lights/GO,
  wrong-way, penalty warning box and generic toasts render.
- **Delta: displays only from lap 2, degraded.** `director._deltaMs` needs
  `bestLapMs != null && lapStartMs != null`, so no delta on lap 1 / out lap (correct
  per recon — no fake +0.000). But `hud.js` calls `deltaBar.update(deltaMs)` with no
  opts: invalid greying, out-lap hide, reference label and pacing colour are dead code
  in situ. Pacing (`timing.pacingMsPerSec`) has no consumer; bar+number both encode
  cumulative delta, recon wants number=cumulative, bar colour/direction=pacing
  (green-right gaining / red-left losing). PB row reads `lap.pbMs` which nothing
  supplies → permanent `--:--.---`.
- **Sector off-by-one:** director `_sector()` is 0-based; hud treats it as 1-based
  (S1 shows no current dot, label "Sector"; S2 lights S1 as current).
- **Minimap semantics stripped:** hud maps positions to `{x,z,isPlayer}` and calls
  `update(positions)` with no opts → never leader dot, heading tick, or yellow-sector
  arc, though `minimap.js` supports all three.
- **Apps hidden by default:** hud creates apps with `visible:['standings']` only —
  tyres/damage/pedals/session-fuel apps exist but start hidden (toolbar toggles only).
- **No relative widget** (recon P0): only ▲/▼ classification neighbour names, no gaps.

## Iterations

### Iter 1 (baseline attempt)
Browser flock queue: 40+ reviewer drives queued, sessions ~9 min, flock not FIFO.
Two iter1 attempts timed out / were SIGTERM'd while still queueing (never got the
browser), so baseline above is code+audit proven, not screenshot proven. Fixes were
landed while queued; first successful session therefore verifies post-fix HUD.
Screenshots: iter1-*.png + iter1.log when the session lands.

## Ranked fixes (landed while queued, verification pending)
1. **Flag banner** (`hud.js` renderCentre + CSS): consumes
   `lapInfo.flag/sessionFlag/flagSector`; yellow (+sector)/blue/chequered/black/white
   persistent, green 2.5 s flash on transition only. MET-style big title in flag colour.
2. **Delta wiring**: hud passes `{invalid, outLap, reference, pacingMsPerSec}` to
   deltaBar; director lapInfo now supplies pacing (null without timer delta),
   awaitingStart/outLap, lastLapValid, current/best sector times, theoretical best.
   deltaBar fill colour = pacing (green gaining / red losing / yellow even ±10 ms/s),
   number = cumulative; label gains ▲gaining/▼losing/●even pace.
3. **Sector off-by-one fixed** (0-based director sector); completed chips
   purple session-best / green PB / yellow slower with sector time; current yellow.
4. **PB row real**: localStorage per car+track, updates from session best;
   new best toast purple (session) / green (personal); Last row red when
   lastLapValid=false; Pred greyed/hidden on invalid lap.
5. **Minimap semantics**: positions enriched with position/isLeader/color/inPit,
   `{yellowSectors:[flagSector]}` passed → leader dot, heading, yellow arc live.
6. **Apps default visible**: standings+relative+tyres+damage (was standings only).
7. **Relative widget** (new app, recon P0): physical order, 4 ahead/player/3 behind,
   orange + ahead / cyan − behind 1dp, PIT/±nL tags, classification pos chip.
8. **Standings**: INT from producer `intervalSec` (fallback subtraction, signed,
   +0.000 for dead heat), INT orange in race, no fabricated laps from gap≥90 s,
   gold P1 class-driven only (removed hud :first-child override).
Tests: `node --test tests/timing.test.js` 14/14 pass after director change.

## Round 2 (merged tree 232adf7+, own screenshots)

### Additional fixes landed round 2 (snapshot 56aea57)
9. **Minimap sector geometry was thirds, director sectors are quarters.**
   `world/track.js` checkpoints `[.25,.5,.75]` ⇒ `lapInfo.sectorCount=4`, but
   minimap hard-coded thirds and filtered `yellowSectors` to `v<=2` — a
   sector-4 yellow never drew, sectors 1–3 arcs/ticks pointed at wrong
   stretches. Minimap now takes `sectorCount` (ctor + `update` opts, ticks
   rebuilt on change); hud passes `lap.sectorCount`.
10. **`inPit` was spawn-surface only** (audit-tyres-flags P0#2, still live):
    `_process` updated `e.surface` but not `e.inPit`, so pit-speed penalty,
    cut exemption and standings/relative PIT tags used grid surface all
    session. Now `e.inPit = s.surface==='pit'` in `_process`.
11. **Relative gaps inflated ~2x on lap 1 at short circuits**: scale fell back
    to flat 90 s/lap before any best lap. Now estimates from
    `trackDef.lengthM/45` (Brands ≈43 s, Monza ≈129 s) until a real best exists.
12. **Delta reference label now timed**: `Delta · Best 1:00.000` (was bare
    `Best`); chip even-band 20→30 ms to match deltaBar; `fmtDelta` never
    `-0.000`; Best row purple only when `lap.fastestLap` (field-fastest),
    not for any own best.
Tests after round-2 fixes: 38/38 (`timing+physics+smoke`).

### Iter 1 own-browser verdict (Brands, 11 opp, 1280x720; errors none)
Shots: iter1-grid/early/driving/delta/flag-yellow/flag-blue/flag-chequered.png.
- **Flags DISPLAY** (were never displayed pre-fix): yellow banner
  `YELLOW FLAG · SECTOR 1` + minimap yellow arc (iter1-flag-yellow.png),
  chequered banner (iter1-flag-chequered.png). Blue seeded in probe
  (flag=blue) but banner lagged a probe behind at SwiftShader fps; blue
  shot shows no banner — recheck iter2 with longer waits.
- **Delta DISPLAYS but value was fake-zero**: bar visible
  `DELTA · BEST 1:00.000 · EVEN PACE/INVALID`, ±0.000s, chip +0.000,
  Pred 1:00.000, PB 1:00.000 green, Best white (not field-fastest).
  Root cause: director `finite(null)` → `Number(null)=0`, so timer
  delta/pacing nulls became 0, masking the progress-scaled fallback and
  faking even pace. Fixed in iter2 (finite respects null; pacing now
  null on lap 1 in headless probe). Lap-1 delta correctly hidden
  (is-hidden, chip --.---, no fake +0.000 before a reference exists).
- **Standings/relative/minimap display**: tower top-3 + ··· + player
  window, INT orange/GAP, leader —/—, PEN tags; relative physical order
  orange +ahead/cyan −behind 1dp (grid +0.1 steps match INT 0.095 —
  track-length scale works); minimap right-mid, leader/player dots,
  heading tick, yellow arc. **But player tower row (P12) was below the
  fold** and sector chips overlapped by apps bar at 720p.
- Sector S1 yellow current of S1–S4 (quarters), INVALID tag clipped.

### Iter 2 fixes from iter1 shots
13. `finite()` null bug (above) — delta fallback + pacing null restored;
    also un-breaks config defaults that relied on null (startLights…).
14. 720p stack fit: tower cap 7→6 rows, relative 3 ahead/2 behind on
    short viewports, compact rows/heads, apps top 288→316 (below timing
    panel/sector chips), width 238→252 (name truncation), GAP/INT 50px.
15. Flag banner overlapped delta label: delta slot shifts down 72px
    while a flag shows (`.ac-flag-on`).
16. INVALID tag clipped ("INVALI"): 9px, tighter spacing, nowrap.
17. Minimap opponent dots larger/brighter; leader always white.

### Iter 2 verdict (errors none)
Shots: iter2-grid/delta/flag-yellow/flag-blue/flag-chequered.png.
- Stack fits 720p: relative (3 ahead) + 6-row tower, player P12 row
  visible, full names, sector chips clear of apps bar, tyres header at
  bottom edge (damage below fold, scrollable stack).
- Delta value live after finite() fix (seeded fallback -30.000 clamped,
  green fill, pacing null = no fake even-pace tag). Lap-1 delta hidden,
  pacing null in probe.
- Yellow/chequered banners display, delta bar shifts down, no overlap.
  Blue seed again showed GREEN FLAG flash banner (blue window too brief).

### Iter 3 verdict (errors none)
Shots: iter3-grid/delta/flag-yellow/flag-blue/flag-chequered.png.
- Realistic delta: seeded -0.350, bar -0.173s at probe, +0.453s in shot,
  then +3.3/+6.8/+9.7s red clamped as player sat stopped — cumulative
  delta channel moves correctly; chip/Pred track it.
- Blue still not captured (green flash instead): director blue window is
  3% of lap (~1 s at speed), flickers before HUD frame lands.

### Iter 4 verdict (errors none) + blue latch
Fix 18: director latches blue flag 4 s (`blueUntilMs`), chequered still
wins. Iter4 probe: flag=blue persisted into next stage, banner text
"Blue Flag" captured in probe (shot itself landed on chequered banner,
iter4-flag-chequered.png; delta +10.617s red). Blue banner screenshot
still not isolated — same render path/class as yellow/green/chequered
banners, all screenshot-proven; probe text/display:flex confirmed.

## Final verdicts (delta / flags)
- **Delta: DISPLAYS.** Hidden lap 1 (no fake +0.000), labelled
  `DELTA · BEST <time>`, cumulative number + fill, pacing colour/tag when
  timer reference exists, invalid greying + INVALID label, chip + Pred +
  PB (localStorage) all live. Iter1 fake-zero root cause (finite(null))
  fixed and re-verified iter2–4.
- **Flags: DISPLAY.** Yellow (+sector, minimap arc), green flash,
  chequered screenshot-proven; blue probe-proven + latched 4 s.
- Standings/relative/minimap display correctly at 720p after stack fit.

## Before / after
- Before (round 1, code-proven): flags never rendered; delta unwired
  opts/pacing/PB; sector off-by-one; minimap semantics stripped; apps
  hidden; no relative. No own screenshots (flock starvation).
- After: iter1–iter4 own-browser shots above (23 PNGs in this folder),
  probe logs iter1–iter4.log, headless director probe
  `probe-director.mjs`. Console/page errors: **none** in iter1–4
  completed sessions. Tests 38/38 throughout.

## Remaining gaps (ranked)
1. Blue banner not isolated in a screenshot (probe + latch only).
2. Pacing colour only with real timer reference; seeded/fallback delta
   has pacing null (correct, but pacing not screenshot-proven live).
3. Tyres/damage collapsed below fold at 720p (scroll/toggle to reach);
   left stack still a wall vs AC movable apps (audit P0-3).
4. No PB reference trace/cycling, lap-end delta hold/splash, sectors app
   (audit-delta items 3–5) — PB is time-only localStorage.
5. Minimap: dark ribbon vs recon thin light line, 168px vs ~240px,
   player red vs blue-token debate (audit-standings P1/P2).
6. Fallback delta (best without timer samples) is progress-linear;
   only reachable via seeded/inconsistent state in practice.
