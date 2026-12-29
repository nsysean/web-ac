# WEB-AC main menu vs AC reference — audit (WAVE3 R1)

Scope/method: `recon/ui/main-menu-deep.md` (supersedes wave 1) + `main-menu-launcher.md` vs build source. `qa/` contains exactly one shot, `qa/reviewers/harness-proof-menu.png`, and it is **not the menu** (see #1) — so no rendered menu exists to audit; everything below is measured from `src/ui/menu.js` (670 lines, self-contained CSS), `src/ui/ui.css`, `index.html`. Coordinates are @1920×1080 unless stated. AC percentages/hex from deep recon (600×338 sources scaled, ±0.7%).

Headline: the build copied the deep-recon *numbers* into comments and mostly into CSS, but assembled a different screen: a Drive-section hybrid with an 8-row nav list where AC has a profile/news home, no start screen in front of it, a boot screen from a different visual system, and synthetic CSS art where AC has photography. Geometry is close; identity is not.

## Ranked mismatches (player-visible impact)

### 1. P0 — The only QA capture shows no menu at all
- **Build:** `qa/reviewers/harness-proof-menu.png` (1280×720): centred italic condensed "WEB-AC failed to start / Identifier 'disp' has already been declared", red Reload pill, chequered strip on the bottom edge. No rail, no stage, no menu.
- **AC:** intro (click-skip) → title/language → start 2×2 → home (deep §3.1–3.3).
- **Correction:** not a CSS fix — find/remove the duplicate `disp` declaration (not in `menu.js`/`ui.css`/`index.html`; grep-clean there), then capture a real 1920×1080 menu shot into `qa/` before any visual sign-off. Until then every item below is source-measured, not render-verified.

### 2. No start screen, no title/language — player lands straight on home-hybrid
- **Build:** `menu.js` mounts home directly; no 2×2 tiles, no language pills, no intro anywhere in `menu.js`/`index.html` (boot overlay is a loader, `index.html:70-185`).
- **AC:** title logo centred x845–1075 (44–56%), y454–594 (42–55%), two black language pills ≈110×28px at y616–648; then start grid x640–1280 (33.3–66.7%), y356–691 (33–64.0%), tiles ≈316×164px, 6px gutters, square corners, 13px white corner labels (**Main Menu** TL, **Career** TR, **Special Events** BL, **Custom Championships** BR), logo ≈180×110px overlapping the cross gutter, hover `brightness(1.15)`, no rail/footer (deep §3.1–3.2).
- **Correction:** add pre-home screen exactly as deep "Replicate" block: `.start{position:absolute;left:50%;top:356px;transform:translateX(-50%);display:grid;grid-template-columns:316px 316px;gap:6px}` `a{height:164px;font-size:13px}` badge 180×110 centred; original tile art only. This is the first AC-identifying frame; its absence is why the build reads as a generic settings page.

### 3. Boot screen is a different game (console italic vs PC light sans)
- **Build:** `index.html:36-38,70-185`: bg `#0b0b0d`, red `#e10600/#ff2a1f`, logo `clamp(58px,15vw,108px)` italic 800 condensed, skewed red slash, diagonal speed lines, chequered bottom strip, clipped-corner tip card. This is what every player sees first (and the failure screen in #1 inherits it).
- **AC PC:** backdrop `#172224→#17181C`, red `#B0050B` (hover `#E30613`), light humanist sans, sentence case, square corners, no skew/chequer strip (deep §1–2; chequer motif appears only at Drive GO band).
- **Correction:** `--boot-bg:#172224;--boot-red:#B0050B;--boot-red2:#E30613`; logo `font:200 44px system-ui;letter-spacing:.1em;font-style:normal` (or drop boot wordmark to the 74×47 badge position, see #8); delete `#boot::before` speed lines, `#boot::after` chequer strip, `clip-path` corners, `skewX(-24deg)` slash. Keep bar/tips if needed, restyled flat `rgba(18,22,24,.78)`.

### 4. Initial state is "Drive section", not AC home; home cell is dead
- **Build:** default `selected=0` = Drive, `SECTION_OF=[1,1,1,1,1,2,4,3]` (`menu.js:327`) — rail cell 2 popped +74px and a 30px "Drive" title left of the rail on first paint; no menu index ever maps to cell 0, rail hover explicitly skips `i>0` (`menu.js:~590`), clicking Home activates item 0 and still shows Drive popped.
- **AC:** home has **no popped cell and no left title** — profile column instead; pop+title appear only in Drive/Options/etc., leaving a literal gap in the rail (deep §3.3).
- **Correction:** add a real home state: `.acm-rail-btn.is-selected{transform:translateX(74px)}` only when section≠home; `.acm-section{display:none}` on home; `SECTION_OF` home items → 0 with no pop. Default mount = home.

### 5. Centre column is a nav list; AC centre is profile + news, modes live in Drive strip
- **Build:** 8 two-line rows (Drive, Quick Race, Time Trial, Practice, Race Weekend, Career, Settings, How to Play; `menu.js:51-60`), each `min-height:44px`, gap 3px (`menu.js:147-164`) = 373px of list; selected row solid red fill + 4px white left bar. Duplicates/fakes: Drive and Quick Race both `mode:'race'`; Career secretly `mode:'quali'`; "Settings" label vs rail "Options".
- **AC:** centre x672–826 (35.0–43.0%): avatar Ø64 + name 17px, 3 icon tabs y205–235, news rows ≈154×44px, 11–12px grey/white, red 6px scrollbar — dark rows, red only in scrollbar (deep §3.3). Mode choice is Drive's circular icon strip Ø≈40px, spacing ≈90px, selected = red-filled circle + 13px name label, chequered band y140–190, **GO = solid red circle Ø74px, white ring, x1240–1314/y140–214, no text** (deep §3.4). None of strip/band/GO exists in `menu.js`.
- **Correction:** centre = profile + news/tips rows (`background:rgba(18,22,24,.78)`, no red selected fill; `.acm-item.is-selected{background:#2A2F31;border-left-color:#B0050B}` as interim); move modes to a Drive section: `.mode-strip button{width:40px;height:40px;border-radius:50%}` `.active{background:#B0050B}`, `.go{width:74px;height:74px;border-radius:50%;background:#B0050B;border:2px solid #fff}` at stage `right:84px;top:104px`. Rename Settings→Options; kill duplicate Drive/Quick Race and fake Career→quali mapping or label honestly.

### 6. Whole stage sits 30px left of AC; columns compressed, void filled
- **Build:** `.acm-layout{left:50%;width:816px;transform:translateX(-50%)}` (`menu.js:103`) → stage x552–1368 (28.8–71.3%). Centre `left:164px;width:217px` (`menu.js:133`) → x716–933 (37.3–48.6%). Right `left:397px` → x949–1368 (49.4–71.3%). Centre↔right gap = 16px.
- **AC:** stage x582–1398 (30.3–72.8%), left margin 582 / right 522 (asymmetric, not centred); centre x672–826 (35.0–43.0%, w154); right x979–1398 (51.0–72.8%, w419); centre↔right gap = 153px of empty backdrop — that emptiness is the look (deep §0, §3.3).
- **Correction:** `.acm-layout{left:582px;transform:scale(var(--acm-scale));transform-origin:top left}` at 1080p (or `left:calc(50% - 378px)` to preserve the +30px offset responsively); `.acm-centre{left:90px;width:154px}`; right stays `left:397px;width:419px` (then lands x979–1398 exactly). If 154px is too narrow for mode labels, that's the point — modes move to Drive strip (#5), news rows fit.
- Note: `fitStage` divisor 1360 (`menu.js:637`) correctly budgets stage 816 + 2×272 title overflow; keep, adjust for new origin.

### 7. Backdrop/media are flat CSS cartoons; AC is darkened photography, corners never black
- **Build:** `.acm-backdrop` (`menu.js:96-99`): radial vignette to `rgba(2,4,5,.88)` + teal gradient stops `#1B2A2C/#232F31` — corners render near-black, centre a teal blob. Channel thumb (`menu.js:180-190`) is a CSS perspective road with dashed centreline. Caption rotates tips every 6s with fade (`menu.js:~620`).
- **AC:** one static blurred/darkened track photo, horizon band y24–64%, corners sampled `#172224` TL/TR, `#18191B` BL, `#17181C` BR across 6 shots; no animation/parallax (deep §0). Channel thumb 419×159 photo, 8px red right bar, static 11px caption strip y645–700.
- **Correction:** cap vignette: `radial-gradient(120% 90% at 50% 44%,transparent 55%,rgba(23,24,28,.55) 100%)` over `linear-gradient(180deg,#172224,#17181C)` + an original blurred dark photo/render layer (`filter:blur(6px) brightness(.35)`, horizon 24–64%); replace `.acm-media-road` with original still art; caption static (tips belong in news rows, #5).

### 8. Wordmark overflows its 74px box onto the rail
- **Build:** `.acm-wordmark{width:74px;height:47px;font-size:17px;letter-spacing:.1em;white-space:nowrap}` + `.acm-wordmark-sub{font-size:7.5px;letter-spacing:.3em;text-transform:uppercase}` "RACING SIMULATOR" (`menu.js:109-113`), sub flowing at stage y≈91 = rail top. Both lines exceed 74px (sub: 16 chars + .3em tracking ≈ 110px+) and spill right across the red rail/popped cell. Avatar is a house glyph in a 2px white ring (`menu.js:135,346`); driver name is literally "Driver" + green dot "Ready to drive" (no AC equivalent); 3 tabs are decorative `aria-hidden` divs (`menu.js:356-364`).
- **AC:** logo contained x582–653, y80–127 (74×47) above rail; avatar Ø64 photo + driver name 17px; tabs y205–235 functional (deep §3.3).
- **Correction:** `.acm-wordmark{font-size:15px;letter-spacing:.04em;overflow:hidden}` and delete `.acm-wordmark-sub` (or `font-size:6.5px;letter-spacing:.18em` inside the 47px box, `position:absolute;top:36px`); avatar = original portrait/helmet art, no ring (`border:0`); drop green dot; make tabs real buttons or remove.

### 9. Rail roster wrong: How-to-Play where Replays belongs; red too bright everywhere
- **Build:** rail = Home/Drive/Career/**How to Play (? glyph)**/Options (`menu.js:320-326`). `--acm-red:#C4000B` (`menu.js:88`, mirrored `ui.css:37 --ac-red`).
- **AC:** rail = Home/**Drive/Career/Replays/Options**, 5 cells 74×75, y127–504 (11.8–46.7%), 34px white line icons (deep §3.3). Red median sampled `#AC0809–#AD0910`, use `#B0050B`; bright/hover `#E30613`; red ≈1.44% of home frame (deep §1).
- **Correction:** 4th cell → Replays (`replay` icon already defined, `menu.js:42`); How to Play moves to footer/Options>General. `--acm-red:#B0050B` in `menu.js:88` and `--ac-red:#B0050B` in `ui.css:37`. Build red share is already ≈1.9% (rail 74×375 + selected row 217×44 + media bar) before hover — fixing #5's red row brings it back toward 1.44%.

### 10. Invented chrome in AC's empty zones; Favorites void with misplaced content
- **Build:** footer `bottom:18px;width:816px` "WEB-AC v1.0 / Original procedural sim · Credits" (`menu.js:198-205`) + `↑↓ navigate Enter select` kbd hint under the list. Right column: "Favorites" heading then last-session/assists/camera lines (`driverRows` appended into Favorites, `menu.js:~389-392`), then ≈240px dead space to Channel heading at stage y426. Heading "Favorites" vs empty text "No favourites have been recorded yet." — spelling inconsistent within one panel.
- **AC:** no footer, no key hints on home/start; content bottom ≈700px, below = empty backdrop (deep §3.3). Favorites heading y≈140, empty-state grey text; Channel heading y≈462, thumb y486–645, caption y645–700.
- **Correction:** delete `.acm-footer` + `.acm-keys-hint` from home (Credits → Options>General); move assists/camera back under driver card or into Options; keep Favorites empty-state only, one spelling ("Favorites" per deep). The dead space itself is AC-correct once stage/columns are fixed (#6) — do not fill it.

### 11. Minor token leaks (other screens, visible on transitions)
- **Build:** `ui.css:57` `--ac-shadow:0 2px 8px rgba(0,0,0,.35)` used by `.ac-panel/.ac-card` (`ui.css:117,154`) with 1px borders; boot `theme-color #0b0b0d` (`index.html:8`).
- **AC:** flat panels `rgba(18,22,24,.78)`, square corners, **no shadows**, hairlines `rgba(255,255,255,.08)` only (deep §1, wave1 §2.2).
- **Correction:** `--ac-shadow:none;--ac-shadow-sm:none`; panel border → `border-top:1px solid rgba(255,255,255,.08)`; `theme-color #172224`. (Menu itself already forces `box-shadow:none;border-radius:0`, `menu.js:94` — keep.)

## Already right (keep, don't regress)
- Stage size/top: 816×664, `top:36px`, whole-stage scale-down never reflow (`menu.js:103,637`) — deep §0 correction implemented (only x-origin off, #6).
- Rail geometry: 5 cells 74×75 from stage y91 (abs 127), 34px line icons, active pop `translateX(74px)` leaving gap, 120ms pop / 180ms fade+8px slide (`menu.js:121-128`).
- Section title: 30px/300 sentence case, right-aligned ending 12px left of rail, 11px grey subtitle (`menu.js:114-118`) — position/size exact; only its presence on home is wrong (#4).
- Right column internals: heading 17px/400, Channel thumb 419×159, 8px red right bar, caption 55px/11px, media block stage y426–664 (abs 462–700) (`menu.js:173-191`) — matches deep §3.3 once stage shifts +30px.
- Driver/tabs verticals: avatar Ø64, name 17px, tabs stage y169–199 (abs 205–235), 44px rows, 6px red scrollbar (`menu.js:134-151`).
- Tokens: panel `rgba(18,22,24,.78)`, row `#2A2F31/#3A4043`, text `#F2F2F2`, muted `#9AA3A6`, hover red `#E30613`, backdrop gradient endpoints `#172224/#17181C` (`menu.js:88-99`); light system sans, sentence case, square corners, no shadows in menu.
- Input: mouse hover-select, ↑/↓+Enter, number keys, focus-visible white inset outline — beyond PC AC (mouse-only) in the right direction (deep §5); keep, just remove the on-screen hint (#10).

Fix order for build:
1. Fix duplicate `disp` declaration; capture real 1920×1080 menu shot to `qa/` (audit #1).
2. Restyle boot to PC tokens — `#172224/#B0050B`, light sans, no skew/chequer/speed-lines/clip corners (#3).
3. Add title/language + start 2×2 screen (316×164 tiles, 6px gutter, 180×110 badge) before home (#2).
4. Shift stage +30px (`left:calc(50% - 378px)`), centre column to `left:90px;width:154px` (#6).
5. Real home state: no pop, no left title; rail roster Home/Drive/Career/Replays/Options (#4, #9).
6. Centre = profile + news rows (dark, no red fill); modes → Drive strip Ø40 + GO Ø74 circle + chequered band; rename Settings→Options, remove duplicate/fake mode mappings (#5).
7. Backdrop: original blurred photo, horizon 24–64%, vignette capped so corners stay `#172224/#17181C`; channel thumb = still art, static caption (#7).
8. Contain wordmark in 74×47 (drop/shrink sub-line), avatar art without ring/dot, functional tabs (#8).
9. Global red `#C4000B→#B0050B` (`menu.js:88`, `ui.css:37`); delete footer/key-hint chrome; Favorites spelling + content tidy (#9, #10).
10. Kill `--ac-shadow*` in `ui.css`, `theme-color #172224` (#11); re-capture QA shot and diff against this list.
