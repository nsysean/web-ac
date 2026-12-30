# T2-A2 round2 — race-setup verification (Quick Drive)

Drive: `drive.mjs` (full) + `drive-shots.mjs` (shots-only retries), harness
flock, 1280×720, real mouse/keyboard input only. Full evidence log:
`drive6.log` (EXIT:0). No git used.

## Navigation (T9 menu)
Start screen → Main Menu → Drive → Quick Race strip → GO → Quick Drive
setup panel present. Defaults exact: 5 laps, strength `90.0±5.0%`,
11 opponents (max 11 · 26 pit boxes), aggression `50±10%`, Grid Same car,
Starting Last, Penalties on, jump-start Drive-through, 14:00, Mid Clear,
Track Fast, 22.0 °C, Wind 16.0 km/h SW. Panel x864 w250 h677;
setup body scrollHeight 1107 / clientHeight 506 (scrolls).

## Screenshots
- `01-menu.png`, `01b-home.png` — start/home.
- `02-setup-top.png` — full Quick Drive screen, panel top.
- `02b-setup-top-clip.png` — panel+summary clip (Go! green, see fix).
- **Missing: panel mid/bottom, changed-state, grid.** Every
  `Page.captureScreenshot` after the first capture in a session timed out
  (protocolTimeout 180 s) across drive3/5/6 + drive-shots2/3, incl. clip
  and CDP `fromSurface:false` jpeg — SwiftShader compositor under swarm
  CPU contention. Scroll positions were reached and logged
  (scrollTop 301 mid / 601 bottom); rows below the fold are verified by
  DOM labels/controls in drive6.log, not by image. Grid state verified
  by gameState (countdown, 12 entries), not by image.

## Changes applied (real input) → reached race ✅
| control | before | after (UI) | in race |
|---|---|---|---|
| Opponents strength | 90 | 95.5 | config.aiStrength 95.5; AI skill 0.899–0.937 |
| Strength variation | ±5 | ±6 | config.aiVariation 6 |
| Opponents aggression | 50 | 29 | config.aiAggression 29; AI aggression 0.176–0.370 |
| Aggression variation | ±10 | ±13 | config.aiAggressionVariation 13 |
| Grid type | sameCar | sameClass | config.gridType sameClass; entryCarIds mixed (audi-sport-quattro, toyota-gt86, nissan-gt-r-nismo, ktm-x-bow-r, bmw-1m-coupe, abarth-500-assetto-corse) |
| Penalties | on | off (aria-pressed false) | config.penalties off; director.penaltiesMode off |
| Track grip | fast | dusty | config.gripPreset dusty; env gripPreset dusty, gripPercent 86 |
| Temperature | 22.0 °C | 28.5 °C | config.ambientC 28.5; env.ambientC 28.5 |
| Wind | 16.0 km/h SW | 32.5 km/h NE | config.windKmh 32.5, windDirDeg 45; env.windMs 9.028, windDirDeg 45 |

Go! → state countdown, 12 entries, gridPosition 11 (Last), Monza,
Abarth 500 Assetto Corse. lastConfig persisted all changed values.
Summary line updated live (`AI 96% · Dusty · 29°C`).

## Console errors
None in the verifying run (drive6: errors [], warnings []).
Shots-only runs also errors [].

## Fix applied (claim: T2-A2, select.js setup/footer CSS only)
**Go! rendered white, not CM green.** Computed colour was
`rgb(232,232,230)`: ui.css `#ui-root button{color:inherit}` (specificity
1,0,1) beats `.sel-root .sel-go` (0,2,0) — the earlier reviewer fix was
insufficient. Changed the two rules at `src/ui/select.js:2562` to
`#ui-root .sel-root .sel-go` (+`:hover`). Verified after fix: computed
`rgb(139,195,74)` (#8bc34a) in drive5/6 and green in
`02b-setup-top-clip.png`. No other files edited.
(Note: first attempt at this fix put backticks in a CSS comment inside
the template literal and broke boot — drive4.log; corrected, node
--check OK, re-verified drive5/6.)

## Queue note
Browser flock starvation dominated wall time: drive (25 min timeout),
drive2 (60 min, exit 124), drive3 sigterm mid-shots, drive-shots
sigterm queued. Verifying run drive6 completed EXIT:0.
