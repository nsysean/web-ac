# Reviewer 1/15 — Main menu / launcher

Method: `qa/reviewers/main-menu/drive.mjs <iter>` via shared harness (1280×720,
flock queue ~12 min for iter1 under 15-reviewer load; one
`Page.captureScreenshot` protocol timeout on iter1-keys under CPU contention —
drive now retries shots). Real mouse hover/click + real keyboard
(Home/ArrowDown/Escape); no `__webac` calls except harness `gameState` read.
Reference: `recon/ui/main-menu-launcher.md`, `main-menu-deep.md`,
`recon/ui/audit-main-menu.md`, `recon/FIDELITY.md` §1.1, images
`recon/images/ui/main-menu-pc-main-news-left-rail.jpg`,
`main-menu-pc-start-special-career.jpg`, `-drive-modes.jpg`, `-options-display.jpg`.
Suspect check: menu crash `Identifier 'disp' has already been declared`
(coordinator 02:20) — NOT reproduced: booted clean, `state=menu`, iter1+iter2.

## Iteration 1 — baseline (`iter1.png`, `iter1-hover.png`)
Geometry @1280×720 (scale .941): layout [256,36,768,625], rail [256,122,70,353],
centre [410,124,204,502], right [630,134,394,527], media [630,467,394,150].
Hover Settings (real mouse): title→Options, gear cell pops +74 leaving rail gap
(verified in `iter1-hover.png` + DOM `selected=Settings/title=Options`).

Mismatches ranked vs AC PC home:
1. No start screen (2×2 tiles) / title-language — boots straight to home hybrid.
   NOT fixed this wave: 10+ concurrent reviewer drive scripts click
   Practice/Quick Race/Drive directly at boot; gating would break them.
   Add after review wave (see Remaining).
2. Channel thumb = empty CSS gradient + perspective road dashes (reads as
   exclamation mark), AC = car photo 419×159 + 8px red right bar.
3. Wordmark sub-line "RACING SIMULATOR" hidden behind rail; wordmark box
   overflow (proof shot wrapped WEB/-/AC; iter1 one line but sub lost).
4. Rail roster wrong: How-to-Play `?` cell where AC has Replays; gear glyph
   reads as sun/brightness, not gear.
5. Avatar = house glyph + green dot; AC = driver portrait, no dot.
6. Selected mode row solid red + white focus box; AC home rows dark
   `rgba(18,22,24,.78)`, red only rail/scrollbar (red share 1.44% AC).
7. Red `#C4000B` vs sampled median `#B0050B` (bright/hover `#E30613`).
8. Stage centred; AC asymmetric (x582–1398 @1920, margins 582/522) — 30px left.
9. Backdrop flat teal gradient, corners near-black; AC blurred track photo,
   horizon 24–64%, corners `#172224/#17181C`.
10. Favorites content (last session/assists/camera) floating text in void;
    invented `↑↓ navigate Enter select` hint chrome (AC home has none).
11. Centre column is 8-row mode list (AC: profile+news; modes in Drive strip
    Ø40 + GO Ø74). Kept: labels Drive/Quick Race/Time Trial/Practice/Race
    Weekend/Career/Settings/How to Play are the game's navigation contract
    for other reviewers; Drive-strip restructure = post-wave (Remaining).

## Iteration 2 — fixes (`src/ui/menu.js` only, claimed in CLAIMS.md 02:37)
- Red token `#B0050B`; stage `translateX(calc(-50% + 30px))` (AC asymmetry).
- Wordmark 15px contained in 74px, sub 6.5px/.16em visible above rail.
- Gear icon = ring+teeth; avatar = person glyph, thinner ring, green dot gone.
- Rail cell 4 = Replays (replay glyph): click → `game.startReplay()` if a
  session exists, else empty-state sheet; How-to-Play row pops no cell and
  titles itself; closing sheet restores rail pop/title.
- Selected row dark `#3A4043` + 4px bright-red left bar (keyboard focus ring
  retained); key-hint chrome removed.
- Backdrop vignette capped (corners stay `#172224/#17181C`), horizon band +
  blurred dark silhouette layer (original CSS, no photo).
- Channel thumb = original inline-SVG coupe-on-circuit still (no ripped art).
- Favorites/last-session/assists/camera as dark panel rows.
Status 03:31 HKT: iter2 fixes applied to `src/ui/menu.js` (node --check clean)
and committed by coordinator as 4fb74a1, but iter2 screenshot NOT yet captured:
first queue run died in runtime restart, second expired in browser-lock queue
(28 min, never acquired), third killed on coordinator HOLD (merge of Sean's
origin/main). Awaiting RESUME to capture iter2, then iter3 fix/verify loop.
<!-- ITER3 -->
## Remaining gaps ranked
1. Start screen 2×2 tiles (316×164, 6px gutter, corner labels Main Menu/
   Career/Special Events/Custom Championships, badge on cross gutter) +
   title/language — add once concurrent reviewers no longer boot-click
   mode labels, or behind first-visit flag with skip.
2. Drive section proper: mode strip Ø40 circles + red→chequered band +
   GO Ø74 white-ring circle; centre column back to profile+news 154px wide
   (currently 217px mode list, centre↔right gap 16px vs AC 153px).
3. Home state: AC home has no popped cell/left title; ours defaults Drive
   section. Follows from (2).
4. Backdrop/channel art still synthetic vs AC photography (original-assets
   rule caps this; a blurred render of the game's own car/track would close it).
5. Career row secretly maps to `quali`; Drive/Quick Race duplicate `race`
   (honest-labelling fix needs select-screen owner coordination).
6. Footer version/credits + rotating tip caption are invented chrome
   (kept: credits access; tip = channel caption substitute).
7. Gamepad menu navigation unverified (keyboard verified).

Console errors: see per-iteration notes.
Navigation: real mouse hover/click, Home/ArrowDown×2, Escape; `__webac`
read-only state check only.
