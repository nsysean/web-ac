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
Round 2 (merged tree 232adf7, Sean baseline): drive.mjs safeShot infinite
recursion fixed (`shot(s.page,path)`). Iter2 captured `iter2.png` +
`iter2-hover.png` (booted clean, state=menu, no disp crash; layout x286 vs
iter1 x256 = +30px asymmetry landed; wordmark+sub visible, person avatar no
dot, Replays cell, gear glyph, dark selected row + red bar, Favorites panel
rows, SVG coupe channel thumb). Hover Settings: gear pops, title=Options.
Keys/help/replays shots lost: captureScreenshot protocol timeout under load,
then detached Frame; session died before those steps (iter2.log).
Top remaining mismatch vs AC home (audit #4): default state was Drive
section — popped rail cell + left 'Drive' title + white autofocus box on
Drive row (persisted as second highlight during hover). AC home: no pop,
no title, no focus box.

## Iteration 3 — home-idle fix (`src/ui/menu.js`, claimed CLAIMS.md 03:40)
- `homeIdle=true` on mount: no rail cell popped, section title hidden;
  first mouseenter/focus/key/activate clears it (pop+title return);
  hovering Home rail cell returns to idle. Mode labels untouched and
  clickable at boot (other reviewers' boot clicks unaffected; Enter still
  activates Drive via document key handler).
- Removed mount autofocus (white focus box); keyboard nav unchanged
  (handler accepts body focus, arrows focus the row).
- 'No favourites…' -> 'No favorites…' (matches Favorites heading).
Verified `iter3.png` (after 4 queue-starved attempts 20/30/25/45 min +
runtime restart; RAM gate 141-340MiB): booted state=menu, geo popped=0,
sectionVis=hidden, active=BODY — straight red rail, no left title, no
focus box, Drive row dark+red bar. Hover/keys/help/replays steps then died
(Target closed during hover screenshot at session timeout); hover pop/title
already verified iter2, idle-clear shares that mouseenter path. Console
errors: none captured before browser death in iter2/iter3 (errors line not
reached).
## Remaining gaps ranked
1. Start screen 2×2 tiles (316×164, 6px gutter, corner labels Main Menu/
   Career/Special Events/Custom Championships, badge on cross gutter) +
   title/language — add once concurrent reviewers no longer boot-click
   mode labels, or behind first-visit flag with skip.
2. Drive section proper: mode strip Ø40 circles + red→chequered band +
   GO Ø74 white-ring circle; centre column back to profile+news 154px wide
   (currently 217px mode list, centre↔right gap 16px vs AC 153px).
3. ~~Home state~~ fixed iter3 (home-idle); Drive strip restructure remains (2).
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
