# T2-A4 — Showroom Esc + blue flag (round2 verify)

Verdict: **both work; no code fix needed** (nothing claimed/edited in
`select.js`/`hud.js`). Blue banner now isolated in a screenshot (the
hud-timing remaining gap #1). Esc exit DOM-proven 4× with a single real
CDP Escape; a clean post-Esc select-screen screenshot could not be
captured — CDP `Page.captureScreenshot` protocol-times-out (180 s) on
the select screen in this SwiftShader harness, or returns a stale menu
frame, while DOM probes before/after capture show `state:"select"`.
That is a capture/compositor wedge, not app behaviour (race-screen
capture works: `blue-flag.png`).

## 1. Showroom Esc — WORKS

Path each run: menu → Quick Race → select → real mouse click
`[data-showroom-open]` → showroom open (DOM: `hidden:false`, crumb
`Showroom / Standard showroom`, bar `Environment Lights Colour Camera
Confirm`) → **one real CDP `keyboard.press('Escape')`** → DOM:
`{state:"select", showroomHidden:true, heroCanvasBack:true,
selectVisible:true}` (drive-run1.log, drive-esc-only.log,
drive-esc-only3.log, drive-esc-only4.log; hero `Abarth 500 Assetto
Corse`). This closes car-select round2's "Esc NOT live-verified".

Screenshot attempts (all in this folder, labelled honestly):
- `after-esc-LATE-loading.png` — run1 capture race-abandoned at 60 s,
  landed minutes later on the race loading screen. Not proof.
- `after-esc-overshoot-menu.png` — run3: CDP press capped at 30 s +
  dispatched-KeyboardEvent fallbacks queued and all delivered: Esc
  closed showroom, next Esc backed select → main menu (shot = menu).
  Proves the Esc chain, overshot the select screen.
- `after-esc-stale-menu-frame.png` — esc-only2: DOM `state:"select"`
  before capture, shot attempt 1 protocol-timed-out, attempt 2
  returned a menu frame. Stale compositor frame.
- esc-only4: hero canvas hidden for capture (documented manipulation,
  UI state untouched), DOM select before/after, 3 capture attempts all
  protocol-timed-out, no file.

Navigation note: real mouse click on the menu Quick Race item
(`.acm-item`, 545,290) does not navigate (drive-strip select-mode
behaviour, menu.js `stripBtns -> setDriveMode`); element `.click()`
fallback navigates to select within 1 s, reproducibly. Flagging for
menu owner; not in this task's fix claim.

## 2. Blue flag — WORKS, banner isolated

`blue-flag.png`: top-centre blue `BLUE FLAG` banner over Brands Hatch
Indy grid, lap 1/3. DOM at capture (drive-run3.log): `flag:"blue"`,
`sessionFlag:"green"`, `phase:"running"`, banner
`ac-flag-banner ac-show ac-flag-blue`, text `Blue Flag`,
`display:flex`, bg `rgb(46,124,246)` (#2e7cf6), rect 557,102 166×37.
Banner lagged the director flag by ~1.5 s of polls (HUD frame rate
under SwiftShader), then held via the director's own 4 s latch.

Engineering (fallback, documented): race started via
`window.__webac.startRace({mode:'race',trackId:'brands-hatch-indy',
opponents:5,laps:3})` (UI start proven by other reviewers; quality
set `low` via settings, full-race precedent). After `phase:'running'`
(countdown took ~2 min wall under SwiftShader — run1 seeded during
countdown and correctly got no flag: `blue-flag-countdown-no-banner.png`),
a 16 ms interval pinned one rival `totalProgress = me+1.0`,
`progress = me.progress-0.01` (director lapping rule) and zeroed
`stoppedSec` (avoid yellow). No flag fields were written directly;
director + HUD produced blue through the normal path.

## Console errors

None in any completed session (`errors none`, `warnings none`:
run1, run3, esc-only, esc-only4). Failures were harness-side only:
flock queue (multiple 15–90 min waits, two SIGTERM-while-queued),
capture protocol timeouts on select screen, one evaluate wedge
(run2, after showroom open).

## Files

- `drive.mjs` (combined Esc+blue, resilient v3), `drive-esc-only.mjs`
- `blue-flag.png` (proof), labelled non-proof shots above
- Logs: `drive-run1/2-wedge/3.log`, `drive-esc-only*.log`
