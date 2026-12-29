# WEB-AC audit — standings / relative / minimap vs recon

Scope: `recon/hud/standings-position-gaps.md`, `recon/hud/minimap-flags-penalties-pit.md`
vs `src/ui/hud.js`, `src/ui/minimap.js`, `src/ui/apps.js` only. Producer/gap-engine
code was not inspected, so "trusts producer" below means the UI itself neither
computes nor validates it. Ranked worst-first.

## Already matching (don't regress)

- Tower: blue pos chip, gold P1, player row saturated blue + `›`, zebra on
  translucent near-black, tabular numerals, uppercase micro-header, `INT`+`GAP`
  columns in race, `BEST`+`GAP` in quali/practice, leader `—`, 3-decimal gaps,
  top-3 pinned + `···` separator when player is deep (`apps.js:88-118,676-723`).
- Class palette is exactly recon's starting palette (P1 purple, P2 green, GT3
  orange, TCR pink, CUP cyan) with grey fallback (`apps.js:316-319`).
- Minimap projection is correct: north-up, screenX ∝ world x, screenY ∝ world z
  (+Z south), uniform scale, aspect preserved, centred with padding, same
  Catmull-Rom family as the road so dots stay on the ribbon; chequered S/F band
  perpendicular to travel; player painted last/on top (`minimap.js:312-355,462-546,548-620`).
- Position chip shows `pos/field`, gold at P1 (`hud.js:77-83,861-880`).

## Ranked mismatches

### P0 — wrong or missing information

1. **No relative widget at all.** Recon's core prescription is two widgets:
   classification tower + physical-order relative (player centred, 4 ahead /
   3 behind, 1-decimal gaps, fixed sign convention, lapped/pit cars mixed in
   with `±nL`/`PIT`). `APP_IDS` has no relative app (`apps.js:28`); the only
   neighbour UI is `▲ name / ▼ name` in the timing block — classification
   neighbours, no gaps, no physical order, and ▲/▼ collides with the
   position-gain semantics used in the tower (`hud.js:108-110,461,872-873`).
   Correction: add relative app ordered by `lapCount+spline` (physical), player
   centred 4/3, 1-dec gaps, MyHud convention orange `+` ahead / cyan `−` behind
   stated in its header, hairlines around player, `PIT`/`±nL` tags, dimmed
   lapped rows. This is the single biggest gap vs recon.

2. **Ordering is trusted, never computed, and three consumers assume three
   different things.** Tower sorts only by the `position` field; missing
   positions all sort as `Infinity` and keep input order; no classification key
   (laps + progress), no tie-break, no quali sort by best lap (`apps.js:680-685`).
   Displayed pos comes from the field, but leader/gold/INT logic uses array
   index (`i===0`, `entries[i-1]`), so duplicate/gapped/partial positions make
   chip, gold and interval disagree. `hud.js:137` additionally golds
   `.wa-row:first-child .wa-pos` unconditionally — a partial list whose first
   row is P3 still renders gold, overriding `apps.js`' correct `wa-p1` class.
   Fallback tower doesn't sort at all and labels rows `i+1` (`hud.js:388-395`).
   `renderPosition` assumes `standings[pos-2]`/`standings[pos]` are the
   neighbours and `playerIndex+1` is the position (`hud.js:861-873`).
   Correction: one shared normaliser — compute/validate classification order
   (race: laps+progress; quali: best lap), renumber contiguously, derive
   leader/neighbours/player from that array everywhere; delete the
   `:first-child` gold rule, keep class-driven gold.

3. **INT is derived by subtracting GAPs.** Recon: real interval (crossing-time
   based) need not sum to GAP; subtracting two estimated/smoothed gaps doubles
   jitter and breaks at pit teleports/race start. Code computes
   `gap − gapAhead`, shows `—` for zero/negative diff (leader symbol reused for
   a dead heat / order swap) and `—` if either gap is missing, and never reads
   an explicit interval field (`apps.js:782-796` approx. race branch).
   Correction: accept `intervalSec` from producer (micro-sector/crossing
   interpolation, ~0.4 s smoothing, order unsmoothed); only fall back to
   subtraction, marked `~`; zero interval renders `+0.000`, negative renders
   signed, never `—`.

4. **Lap-down detection is two inconsistent heuristics that fabricate laps.**
   `fmtGap` converts any gap ≥90 s to `+round(s/90) laps` — wrong on short
   circuits (89 s can be a lap down), long circuits and in quali (135 s to pole
   becomes "+2 laps") (`apps.js:234-247`). `lapsDownOf` separately requires
   progress-diff or lap-diff + gap ≥75 s, and is applied in quali too, where
   lap-diff is meaningless (`apps.js:660-674`). INT lap-diff reuses it with the
   car ahead as "leader" while testing gap-to-leader ≥75 s.
   Correction: producer supplies explicit `lapsDown` (from total progress);
   UI renders `+n lap(s)` only from that, seconds otherwise; no time threshold
   ever invents laps; suppress lap-down entirely outside race mode.

5. **Minimap integration strips every semantic field.** `Minimap` supports
   leader dot, per-car colour, heading tick and yellow-sector arcs, but
   `hud.js:661-669` maps standings to `{x,z,isPlayer}` only and calls
   `update(positions)` with no opts — so in the real HUD there is never a white
   leader dot, never a yellow sector, never a heading tick, and no
   class/lapped/pit colouring. If `playerIndex` is −1 in a multi-car field, no
   dot is highlighted at all. Correction: pass through
   `position/isLeader/heading/color/class/inPit/lapsDown` and
   `{yellowSectors}` from flag state; identify player by `isPlayer` flag, not
   array index.

### P1 — format / semantics divergences

6. **Gap formatting is inconsistent across the three surfaces.** Tower:
   non-leader `0` → `—`, negative → `-1.234` (standings gaps are always `+`;
   a negative means ordering is broken and should not be silently rendered),
   arbitrary strings passed through unvalidated (`apps.js:234-247`). Timing
   block: missing → `--`, ≤0.0005 (incl. negative) → `+0.000`, label just
   "Gap" with no leader/ahead reference (`hud.js:24-29,460,870`). Fallback:
   `+1 laps` (no singular) (`hud.js:391`). No `~` estimate marker, no `…`
   warm-up state anywhere — no-data, tie and leader are conflated.
   Correction: one shared `fmtGap` — leader/self `—`, tie `+0.000`, no-data
   `—` only in tower / `--` nowhere, estimate prefix `~`, singular/plural,
   reject/clamp negatives with the ordering fix in #2; label timing gap
   `Gap to leader` (or `Interval`).

7. **Quali GAP is not gap-to-pole.** Quali shows `BEST` + `GAP`, but GAP is
   still the producer's `gapSec`; if that's absent or a race gap, the column is
   wrong/empty instead of `best − poleBest` (`apps.js` quali branch). Fastest
   purple compares raw numbers, so mixed ms/s entries pick the wrong car;
   `fmtLapTime` guesses units at >1800. Race mode has no best/last column, so
   fastest lap is invisible in a race. Correction: compute quali gap from best
   laps in one normalised unit; keep purple FL marker available in race (small
   dot/column) per recon.

8. **Position-change badges are fragile.** Delta is "change since last seen
   while visible", not vs grid/sector-1; suppression uses entry `lap > 1`
   (off-by-one depending on completed-vs-current lap semantics, and recon says
   suppress until sector 1); `prevPositions` persists across
   session/track/mode, is keyed by `id ?? index ?? name` (row-index keys and
   duplicate names corrupt it), and off-window/hidden/collapsed cars aren't
   updated, so they badge stale deltas when they re-enter (`apps.js:676-677,
   755-770` approx.). Correction: key by stable car id, reset on session/track
   change, baseline = grid position, suppress until sector 1 of lap 1, update
   for all entries not just rendered rows.

9. **Class chips: palette right, anatomy incomplete.** No white car-number chip
   beside the class chip, no class position (`P3 in GT3`), no `UNKNOWN` label
   (absent class = no chip; unknown class = grey but truncated label), labels
   hard-truncated to 4 chars so distinct classes collide, black text on P1
   purple `#9b30ff` is low-contrast, and chip+delta+tag live inside the
   truncating name span — a long driver name can clip the `PIT`/`PEN` tag
   instead of ellipsising the name (`apps.js:100-118,745-754`). Correction:
   fixed columns `[pos][class][carNo][name…][delta][tag]`, name alone
   ellipsises, white text on purple, `UNKNOWN` grey chip when multiclass data
   exists but class is unmapped, class-pos in position chip when multiclass.

10. **Tags collapse to one and lose type.** Single tag, priority
    `RET > PEN > PIT > FIN`: a car in the pits with a penalty shows only `PEN`;
    `PEN` doesn't distinguish `SG`/`DT`/`DSQ`; no pit-stop count; `FIN` reuses
    pit yellow (`apps.js` tag branch). Correction: allow `PIT` + penalty badge
    together, typed penalty badges, pit count column/tag (`PIT×2`) per recon.

11. **Tower window and zebra parity.** 16-row cap: player at P16 in a 30-car
    field sees top-16 with nobody behind; window only recentres at
    `playerAt ≥ 16`. Zebra uses `:nth-child(even)` over pooled rows + the
    separator element + hidden rows, so parity is by slot, not position — the
    same car flips shading as the window shifts, and rows below the separator
    invert (`apps.js:98,437-455`; `hud.js:133`). Fallback shows first 12 with
    no player pinning — player can be invisible (`hud.js:388`).
    Correction: window = top-3 pinned + player ±context whenever field > cap;
    zebra by `position % 2` class; fallback gets same windowing.

12. **Minimap geometry inventions.** Sector ticks and yellow arcs assume
    sectors are exact thirds from `startProgress`; if `startProgress` is
    absent it defaults to 0, putting S/F at control point 0 and offsetting
    every sector/yellow arc (`minimap.js:380-395,499-504`). No pit-lane line;
    off-track/pit cars are clamped to the panel edge, inventing a position on
    the opposite side of the circuit (`minimap.js:548-560`). Sector arc ends
    stop at the last vertex inside the span (gap at boundaries).
    Correction: consume real sector boundaries + pit-lane polyline from
    trackDef when present, hide ticks/arcs when unknown rather than faking
    thirds; draw pit cars on pit line, off-track cars unclamped-but-dimmed
    (or edge-clamped only with a distinct hollow marker).

13. **Three player colours, none matching the tower.** Minimap player = red
    `#e10600` with static ring (recon mod convention: blue `#2E7CF6` + white
    ring + pulse; red is the vanilla-style alternative — pick one), fallback
    minimap player = yellow `#ffd23e` with light-blue opponents (blue =
    lapped-you semantics inverted), tower player = blue row. Leader white only
    if producer flags it (see #5); lapped/lapping blue/red absent.
    Correction: one token set across tower/relative/minimap/fallbacks:
    player blue+white ring+pulse, leader white, opponents grey, lapped blue
    tint, lapping red tint.

### P2 — presentation / placement

14. **Sizes and density below recon.** Minimap defaults 180 px in a 184 px slot
    (recon vanilla 200–280, replicate ~240); tower rows 21 px / 12 px font /
    9 px header+chips (recon ~26–30 px rows, 11–13 px labels); panel radius
    10 px on minimap vs 6 px token; ribbon is dark asphalt + white edge +
    dashed centreline at 5–13 px vs recon single light 3 px stroke — legible,
    but reads GPS-app, not AC track map (`minimap.js:173,346-348,462-498`;
    `apps.js:56-118`; `hud.js:124`). Correction: minimap 240 px default,
    tower rows ~26 px, labels ≥10 px, thinner light stroke (keep dark ribbon
    only if contrast-tested on bright tracks).

15. **Placement/drag model fights itself.** `apps.js` is a right-edge fixed
    stack (AC app-bar model) but `hud.js:127-141` overrides it to left-under-
    timing with `max-height:calc(100vh - 536px)` (collapses/clips on short
    viewports); drag clamp assumes right anchoring (`offsetX ≤ 0`), so in the
    HUD the tower can only be dragged left/off-screen, never right; no
    persistence, scale or opacity; toggle bar always visible; ≤820 px the
    whole apps slot (incl. standings) is `display:none` and minimap shrinks to
    112 px (`hud.js:286-287`). Correction: decide left tower as the design,
    anchor/clamp accordingly, persist position+scale+opacity, hover-reveal app
    bar, keep a compact standings/relative on small screens instead of hiding.

16. **Minimap refresh and staleness.** 20 Hz cap vs recon every-frame dots —
    visible stepping at speed; signature quantises to 0.5 m. `ensureMinimap`
    keys rebuilds on `trackDef.id ?? name ?? 'track'`, so a layout/geometry
    change under the same id never redraws the outline (`minimap.js:31,255-290`;
    `hud.js:582-592`). Fallback minimap draws straight chords between control
    points (dots leave the line in chicanes), ignores `{x,z}` points, no
    DPR scaling, and its change-key ignores `isPlayer`. Correction: 60 Hz
    paint (canvas is cheap at this size) or interpolate; key on geometry hash;
    fallback reuses `trackOutlinePoints`.

17. **Missing recon columns/fields (tower).** No laps, total time, tyre
    compound, pit count, car number, nation/car name; fields not toggleable.
    Acceptable for a compact tower, but laps + pit count are the two recon
    fields drivers actually scan. Correction: add `LAPS` and pit-count at
    ≥300 px width, hide INT (keep GAP) when narrow instead of shrinking name.

## Fix order for build:
1. Shared standings normaliser (classification order, contiguous positions, stable ids, explicit `intervalSec`/`gapSec`/`lapsDown`) + one `fmtGap`; delete `:first-child` gold and the ≥90 s lap fabrication.
2. Relative widget (physical order, 4/3 centred, 1-dec `+`ahead/`−`behind, `PIT`/`±nL`, hairlines) — replaces ▲/▼ neighbour names.
3. Minimap data pass-through from HUD (leader/heading/class/pit/lapped + yellow sectors) and unified player/leader/lapped colour tokens incl. fallbacks.
4. Tower anatomy: fixed class/car-no/name/delta/tag columns, typed penalty + pit count, zebra by position, player-context window at any depth, delta baseline reset rules.
5. Minimap truthfulness: real sector boundaries/pit lane or none, no edge-clamp invention, 240 px, 60 Hz, geometry-keyed rebuild.
6. Placement: left-anchor drag clamp, persistence, scale/opacity, small-screen compact mode instead of hiding standings.
