# WEB-AC round2 T9-A2 — footer/tip chrome + Career entry fix

Scope honoured: only `src/ui/menu.js` footer/career sections edited
(+ this report). No git. Teammate home/start/Drive sections left alone
except the Career start-tile routing (career section) and one syntax
repair (below).

## What changed in `src/ui/menu.js`

### Footer bar
- Full-width 44px bottom band `rgba(8,10,14,.75)` + hairline top border
  (console footer band / version-bottom-left, recon `ui/main-menu-deep.md`
  §4), replacing the old centred 816px text line. Still hidden on the
  AC start screen (existing `footer.style.visibility` flow), shown on
  home/Drive.
- Profile/version chip (left): person icon + profile name
  (`game.profile.name` / `game.settings.driverName|playerName|profileName`,
  fallback `Driver`) + `WEB-AC <version>`
  (`game.version|buildVersion`, fallback `v1.0`), red left bar, square
  corners. Click routes to Options via existing `navigateSettings()`.
- Key prompts + Credits (right): `↑↓ Navigate · Enter Select`, Credits
  opens the existing credits sheet. Prompts hide ≤860px, tip label and
  chip version hide ≤620px; tip text ellipsises, never wraps the bar.
- `fitStage` now reserves the 44px footer
  (`(innerHeight - 36 - 44) / 700`) so the scaled stage cannot slide
  under the bar on short viewports.

### Tip of the day
- 16 original tips written for WEB-AC (8 pre-existing kept, 8 new:
  look-ahead, single steering input, missed apex, downforce, out-lap,
  trail-braking, mirrors, career podium). No copied game text.
- First tip shown is deterministic by day-of-year (`tipOfDayIndex`),
  then rotates every 8s with the existing 210ms fade; footer tip and
  channel caption stay in sync. `›` button advances immediately.
  Rotation pauses while `document.hidden`; timers cleared on unmount
  (existing cleanup).

### Career entry (FIDELITY Top-30 #3, fake Career)
- `MENU_ITEMS` Career: `kind:'mode', mode:'quali'` →
  `kind:'career'`, no `mode` (button gets no `data-mode`), sub
  `Series ladder · medals & points`. Start-screen Career tile:
  `drive:'championship'` (quali alias) → `career:true`, opens home +
  Career sheet directly. Career is never aliased to quali/race-weekend.
- Routing order: `game.openCareer()` if a future engine provides it
  (unless it returns `false`), else in-menu career sheet.
- Sheet dynamically imports `../data/career.js` (teammate T7-A2 module,
  present on disk: 27 series / 175 events). Renders from real data:
  `% completed`, completed/total series, medal totals, red progress
  bar, `Continue:` next series, all 27 series rows (code chip, name,
  tier · kind · event count · medal-quota/points goal), lock state
  with requirement (`needs N1`, `needs I1 + I2`, `needs I1 or I2`)
  from `isSeriesUnlocked`/`completedSeriesCodes`/`nextSeries`/
  `careerCompletion` helpers, progress read from
  `localStorage['webac.career.v1']` (`{medals, championshipPoints,
  completedSeries}` shape the data module documents; no writer yet).
- Unlocked series expand to their events: recon type/car/track labels
  (`--` where recon is unknown), earned-medal pip, honest
  `Playable stand-in: <carId> / <trackId>` note where
  `carFallback|trackFallback`, and `Event type unverified — runs as …`
  where `type` is null. `Drive` launches that event:
  `game.openCareerEvent({series,event,mode})` if present, else
  `game.startRace({mode, carId, trackId, careerSeriesCode,
  careerEventId})` with mode mapped from the event's own type
  (time-attack→timetrial, race-weekend→quali, else race). If neither
  exists, emits `ui:screen {screen:'career-event',…}` and shows
  `Event launching is not wired up in this build yet.` in the row.
- Honesty note in sheet: P1/P2/P3 medals, Time Attack targets
  unverified (not shown as numbers), laps/opponents are session
  defaults until career data verifies them.
- Fallback if `career.js` is absent/fails to import: honest preview
  stub built from `src/data/cars.js` classes + `src/data/tracks.js`
  count, explicitly labelled preview with no medals/points/unlocks
  recorded, no launch buttons. Pending renders are cancelled by a
  token on sheet close/reopen.

## Syntax repair (coordinator urgent note)
- `node --check` failed `Unexpected token 'export'` at `unmount`
  (~line 1266). Root cause was NOT a missing mount brace: a concurrent
  edit had duplicated `if (kind === 'credits') {` inside `openSheet`
  (one extra open brace), and a compensating extra `}` had been added
  after `mount`'s closing brace. Removed both duplicates; brace-depth
  scan then shows every mount-level function at depth 1 and final
  depth 0.
- Verified after repair: `node --check src/ui/menu.js` → OK (also
  checked as `.mjs` copy → OK).

## Not verified / follow-ups for coordinator
- No browser render/screenshot taken (subagent, no live browser):
  footer overlap at small heights, career sheet scroll, and tile →
  career flow need a driven screenshot pass.
- Career progress has no writer yet: results/race flow must persist
  medals/points to `webac.career.v1` (or provide `game.openCareer`)
  for locks/medals to move. Until then only N1 is unlocked, which is
  the data module's verified state, not a UI bug.
- Observed teammate bug, left untouched (home section): tile/strip/GO
  click listeners are registered inside `setSelected()`, so they
  accumulate on every selection change (duplicate emits/activations;
  Career tile activation is idempotent-ish via sheet token, Drive GO
  is not). Recommend moving those `listen(...)` blocks out of
  `setSelected`.
- Drive-strip `Championship`/`Special Events` entries still alias to
  quali/race with honest notes (teammate T9-A1 labelling); out of this
  task's scope, but FIDELITY #3/#4 remain open for those two.
