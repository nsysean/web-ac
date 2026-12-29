# WEB-AC audit — loading / pause / results / podium (WAVE3 R1)

Reference: `recon/ui/loading-pause-results-deep.md` (vanilla AC PC = exact-clone
target; CM/CSP RevScreen/iCorsa and ACC are labelled variants, never to be mixed
into the vanilla inventory). Inspected: `src/ui/results.js` (467 lines, results +
pause), `src/ui/menu.js`, `src/ui/ui.css`, `src/core/game.js` (loading, pause,
finish flow), `qa/` (only `reviewers/harness.mjs` + `harness-proof-menu.png` —
no loading/pause/results/podium screenshot or test exists).

**Verdict:** the pause list itself is exact and the classification table's
gap/total/+1-lap logic is sound, but loading is the wrong composition entirely,
there is no pit menu, no session-end sequence, and no podium — results is an
invented hybrid that is neither vanilla (standings in pit shell / hotlap pop-up)
nor ACC (`YOU FINISHED nTH` splash → classification → top-3 podium).

## Ranked mismatches

### 1. Loading is a centred dashboard card; vanilla is sparse corner text on a photo (§1.1)
`game.js:_showLoading` (~L1222–1250) renders a 560px centred card
(`#16151b`, session-colour top border) on flat `#0b0b0e`: mode kicker
(`RACE`/`QUALIFYING`/…), **track name first** at 30px/700, car name under it at
14px, a stats row (`3 laps · 12 cars · Noon · Clear`), an indeterminate 40%
sliding bar, and `LOADING SESSION`. Deep §1.1/Replicate-1: **no panel, no card,
no tips, no cancel, no session table** — full-bleed darkened/blurred backdrop;
car name ~x3%,y6% at 34–44px light white; spec line (tyres/gears/bhp/Nm/kg)
~y11% 14–16px `#9A9A9A`; track name ~y16% 24–28px with white outline map
(red start dot) adjacent; status bottom-left ~x2%,y93%
(`<car> (car #n/total)`, cycling per opponent, then asset names); hairline
progress along the very bottom (y≈99.3%) with `%` / `LOADING COMPLETE`.
Current code inverts the car/track hierarchy, invents the kicker + stats row
(a RevScreen-flavoured table without the RevScreen panel), and has no backdrop,
no spec line, no outline — despite `src/data/cars.js` already carrying
`powerHp`/`torqueNm`/`gears`/`massKg`. The bar also lies: `startRace` paints,
waits one rAF+30ms, then builds synchronously (L1014–1028), so progress is a
looping animation with no `(car #n/total)` readout and no completion state.
**Correction:** rebuild as corner text over a darkened track/car backdrop at the
% boxes above; bottom hairline + real staged progress (chunk `_buildRace` so
car/track/asset stages can update the status line, or at minimum step the
status text between build phases); drop kicker/stats/card. RevScreen left-panel
variant only as a labelled opt-in.

### 2. No session-end sequence — instant cut to the card (§3.2, §4)
`game.js` L1974–1977: the tick `director.phase==='finished' || info.finished`
fires, it sets `Finished` and calls `finishSession()` immediately; L1393–1405
mounts results. Missing every layer of §4: cooldown lap (drive it or `Esc` to
skip), live leaderboard + `MAX WAIT TIME mm:ss` while others finish,
`THE SESSION HAS ENDED`, `YOU FINISHED 2ND` splash, podium. AI still running
are simply frozen into the classification. Even for a pure-vanilla target the
standings should land in the pit/session shell (§3.1), not a modal card.
**Correction:** implement the §4 state machine as discrete states
(`cooldown → max-wait → ended → splash → classification → [podium] → menu/next`),
with `Esc` skipping cooldown/podium; decide explicitly which layers are
vanilla vs labelled-ACC (see #4) and don't ship half of each.

### 3. No pit menu / Drive gate; `Back to pits` is a teleport (§2.1A)
Loading cuts straight to `countdown` (L1030–1032; 3.2s race/quali, 0.6s
practice/timetrial). Vanilla cuts to pit box/grid with the **left icon rail**
(x≈1–6%, ~48px dark cells: steering-wheel **Drive** first, Setup, Session,
Replay, Exit) and driving only starts on Drive. `backToPits()` (L1347–1365)
teleports, hides pause, resumes the sim instantly and toasts `Back to pits` —
no pit shell, no Setup/Session access, no Drive step. There is also no way to
end an open practice/hotlap session into results from the primary pause menu
(only `Exit` to menu; `Finish session` exists only in the fallback, #6).
**Correction:** add the pit state + icon rail on load and on Back-to-pits
(sim held, Drive resumes); wire Setup/Session/Replay/Exit from the rail.

### 4. Podium absent entirely (§3.3)
No podium code anywhere in the inspected files; the only trace is an unused
`.ac-table .is-podium` amber rule in `ui.css:396`. The red `P1` cell / giant
red `P<n>` block in `results.js` is not a podium. ACC composition: 3D scene,
**P1 centre on tallest plinth, P2 left, P3 right**, driver figures beside
angled cars, plinths `1`/`2`/`3`, crowd/gantry/confetti, sole footer
`PRESS ESC OR PAUSE KEY TO END SESSION` ~y92%, top-3 race finishes only,
slow auto-orbit, `Esc` ends it. **Correction:** this is a decision gate —
vanilla-exact means *no podium, ever* (delete the `.is-podium` vestige);
if the ACC-style end sequence is wanted, build it labelled as such (reuse the
Three.js scene, original signage), gated to top-3, after classification,
skipped cleanly for P4+. Do not fake it with table highlighting.

### 5. Results card is an invented hybrid; columns/labels drift (§3.1/§3.2)
`results.js:mount` — centred 920px card (max 94vh, scrolls), kicker
`<MODE> · <track>`, giant red `P<n>` block (min 104px, 40–58px/800),
`Final Classification` / `<Mode> Results`, `You finished 2nd of 12.`, stat
strip (Position / Your Best Lap / Fastest Lap — name / Theoretical Best or
Last Lap), table, uppercase actions `RACE AGAIN · REPLAY · CHANGE CAR / TRACK ·
EXIT`. None of the P-block, headline, stat strip, `YOU` chip, or purple
fastest-lap legend (`#c77dff`/`#a040ff`; deep says session-fastest is **bold**)
exists in either reference. Columns are `Pos·Driver·Car·Laps·Interval·Best Lap·
Last Lap` vs ACC `Pos·Driver·Team·Car·#·Laps·Interval/Gap` (quali:
`Pos·Driver·#·Best lap·Gap`) — Team and car `#` missing, `Last Lap` extra,
and timed sessions still get a full classification instead of the vanilla
hotlap pop-up (`Hotlap`, `best lap`, `n laps`, `theoretical best`).
`theoreticalBestMs` is read by `results.js:311` but `game.js:_resultsData`
(L1424–1430) never supplies it (nor trackName — the kicker falls back to a
prettified trackId, e.g. wrong-cased names — nor laps-completed stat, team/#,
penalties-as-sub-rows, positions-gained). What *is* right: winner total time,
`+gap`, `+1 lap` when lapped by a finished leader, explicit-only `DNF`,
player row red-tinted.
**Correction:** pick the target per mode — vanilla: standings in pit shell,
hotlap/practice pop-up with best/theoretical/laps (supply `theoreticalBestMs`
from timing); ACC-labelled: `YOU FINISHED nTH` 56–80px caps splash with three
car cards (player centre/enlarged), then the exact column set above. Either
way remove the P-block/stat-strip/purple, or keep them only as a declared
house style, not as "fidelity".

### 6. Pause: exact list, then three leaks (§2.1B)
Good: `Resume / Back to pits / Restart Session / Replay / Exit`, exact labels,
order, sentence case, centred ~340px (≈18% width vs est. 20%), ↑↓+Enter+Esc,
hover/focus red, frozen frame behind. Leaks: (a) invented header — mode kicker
+ `Paused` 26px (reference: logo above a bare list); (b) footer
`Esc Resume` hint plus **`Settings` / `Photo Mode` text links** — vanilla PC
pause has **no Options entry** (settings live in the launcher); both always
render because `game.openSettings/openPhoto` always exist, so the "deliberately
outside the list" framing still ships the forbidden inventory on screen;
(c) the fallback pause (`game.js:_showPauseFallback`, L1305–1335) is a
different menu: `Resume/Back to pits/Restart session/Settings/Photo mode/
Finish session/Quit to menu`, rounded 10px/6px corners, blue-grey
`#12181f/#2b3646` — every label and token wrong if `mountPause` ever throws.
**Correction:** bare list (+ original logo mark), remove Settings/Photo from
pause (or gate behind a labelled "enhanced" setting, default off), and make
the fallback byte-identical in inventory/labels to the primary.

### 7. Flow bugs at the seams
- **Weekend dead-end:** menu `quali` is labelled `Race Weekend`
  (`menu.js` MENU_ITEMS) and `game.nextSession()` (quali→race) exists, but
  results' primary action is `Race Again → startRace(config)` — same mode, so
  qualifying repeats and the race is unreachable from results. Correction:
  quali results primary = `Next Session`/`Race` via `nextSession()`.
- **Replay from pause destroys the race:** `startReplay` sets state `replay`;
  `exitReplay()` (L1500–1507) always mounts **results**, even when replay was
  entered mid-race from pause. Correction: remember replay origin
  (paused/results) and return there.
- **Replay from results can blank the screen:** results unmounts itself before
  calling `game.startReplay()`; if there are no frames it returns `false` and
  only restores pause (state is `results`, not `paused`) — empty screen, no
  way back. Correction: check availability before unmount, or restore results.
- **Mode naming changes mid-flow:** menu `Quick Race/Time Trial/Practice/
  Race Weekend/Career` → loading `Race/Hotlap/Practice/Qualifying` → results
  `Quick Race/Time Trial/Practice/Qualifying/Race Weekend`. One canonical
  label per mode across all three screens.
- `Change Car / Track` calls `openSelect()` with no mode, losing the current
  mode; results has no `Esc` behaviour at all (Enter = Race Again only).
- Load failure (`startRace` catch, L1020–1027) dumps to menu + generic error —
  no `Race Cancelled`-style dialog / launcher-summary return (§1.1/§1.2).

### 8. Three token systems, none shared (§5)
`ui.css` defines `--ac-red:#C4000B`, `--ac-red2:#E30613`, panel
`rgba(18,22,24,.78)`, muted `#9AA3A6`, purple `#B388FF` — but contains **no
loading/pause/results classes at all** (only a generic `.ac-table` whose
italic-condensed pos, zebra rows and amber podium clash with `results.js`).
`results.js` inlines its own STYLE (`#E10600`, `rgba(22,21,27,.94)`, `#9A9A9A`,
purples `#C77DFF/#A040FF`); `game.js` loading/pause-fallback inline a third set.
Session colours disagree between loading (`quali #F5C518, practice #2ECC71,
timetrial #2E9BFF`) and results (`#F5C400/#45A331/#2B7CD3`). Type is heavy
(700/800, .28em uppercase kickers everywhere) vs vanilla light sentence-case
(car name 300) and ACC caps reserved for menu/splash headlines; font stack
leads with Segoe UI (fine as a system font, never bundled — deep §5 prefers
`Inter, Roboto, system-ui`). Square corners and tabular numerals are correct
throughout. **Correction:** one token block in `ui.css`
(`--panel:#1A1A20; --text:#FFF; --muted:#9A9A9A; --red:#E10600; --line:#2E2E34`
per Replicate-6, reconciled with the launcher reds), loading/pause/results
classes moved there, inline styles deleted, weights dropped to 300/400/600.

### 9. QA coverage: none for these screens
`qa/` holds only the shared harness and a main-menu proof shot. Loading is
transient (one rAF + synchronous build), pause/results/podium have no forced
states or screenshots, so none of the above is regression-checked.
**Correction:** harness scenarios that force each state (stubbed standings
incl. P1/P2/P4/DNF/lapped, quali vs race vs hotlap, pause from countdown and
race, loading held open) at 1920×1080 + 1280×720, shot per state.

## Fix order for build:
1. Decide target per screen (vanilla-exact default; ACC splash/podium and RevScreen loading only as labelled variants) — gates #2/#4/#5.
2. Loading rebuild: corner-text composition, backdrop, spec line + outline, bottom hairline with staged `(car #n/total)` status; delete centred card/kicker/stats.
3. Pit state + left icon rail (Drive/Setup/Session/Replay/Exit) on load and Back-to-pits; finish-session path from pit/pause.
4. Session-end state machine: cooldown-or-Esc → `MAX WAIT TIME` leaderboard → `THE SESSION HAS ENDED` → splash/classification per #1 decision.
5. Results to exact layout/columns for the chosen target; supply `theoreticalBestMs`, real track name, team/# if ACC; remove P-block/stat-strip/purple or declare house style.
6. Podium (only if ACC variant approved): top-3 3D scene, P1 centre/P2 left/P3 right, `PRESS ESC TO END SESSION` footer; else remove `.is-podium`.
7. Pause clean-up: bare exact list, remove Settings/Photo links, fallback inventory/labels/tokens identical to primary.
8. Seam fixes: quali `Next Session` primary action, replay-origin return, replay-availability check before unmount, canonical mode labels, `openSelect(mode)`, load-failure dialog.
9. Token consolidation into `ui.css` (single red/panel/muted/session-colour set, light weights); delete inline STYLE blocks in `results.js`/`game.js`.
10. QA harness states + screenshots for loading/pause/results/(podium) incl. P1/P2/P4/DNF/lapped and quali/hotlap variants.
