# WEB-AC fidelity audit — menu / select (W2-9c)

Read-only audit of `src/ui/menu.js` + `src/ui/select.js` against
`recon/ui/main-menu-deep.md`, `main-menu-launcher.md`,
`car-select-showroom-deep.md`, `car-select-showroom.md`,
`track-select-deep.md`, `track-select.md`, `race-setup-session.md` and the
screenshots in `recon/images/ui/` (PC home/drive/start/brand/track/spec,
PS4 main menu, CM car picker + Content cars + Quick Drive, CM-Linux track
grid + selected card, vanilla track crop). No code was changed.

Conventions: px are @1920×1080 unless stated. Menu coordinates are global;
stage-relative = global − (582, 36). Verdicts: ✓ matched · ◐ close/partial ·
✗ gap. Gaps are ranked P0 (structure/identity of the surface) → P2 (tokens).

**Headline:** `menu.js` is a genuinely close vanilla-PC home screen — the
816px fixed stage, rail geometry, columns and type scale are mostly measured
correctly — spoiled by an 8-cell rail (recon: 5), a centre column shifted
+74px, a media frame 24px too high, an unstyled wordmark that stacks
vertically, and a scale variable nothing ever sets. `select.js` is not any
one recon surface: it fuses CM car picker + CM-Linux track grid + CM Quick
Drive form into one 3-column screen, so every sub-surface is compressed to
roughly half its measured size (track grid 2 cols vs 5, hero 653×190 vs
1229×454, car name ≤30px vs 46px). Token colours are mostly right; geometry
and surface structure are the gap. There is also an unresolved target
inconsistency: menu clones vanilla PC, select clones CM/CM-Linux — pick one
per screen deliberately (see P0-1).

---

## 1. Menu (`menu.js`) — side by side

Target: vanilla PC launcher home (`main-menu-deep.md` §3.3, supersedes wave 1).

| Element | Recon target | Code now | Verdict |
|---|---|---|---|
| Stage | Fixed block x582–1398 (816w), y36–700 (664h), centred, top-anchored, scale whole on small viewports, never reflow | `.acm-layout` 816×664, `left:50%;top:36px`, `translateX(-50%) scale(var(--acm-scale))` | ◐ geometry ✓, but `--acm-scale` is only ever `1` — no JS resize handler sets it, so <816px viewports clip (`overflow:hidden`) instead of scaling |
| Backdrop | Dark blurred track photo, horizon band y24–64%, corners TL/TR `#172224`, BL `#18191B`, BR `#17181C`, no motion | Gradient `#172224→#17181C` + radial vignette, horizon stops at 24/44/64% | ◐ corners/horizon ✓; no photo layer, mid-band `#232F31` reads as a flat lighter stripe rather than a blurred horizon |
| Accent red | `#B0050B` (median `#AC0809`–`#AD0910`), bright/hover `#E30613`; red = 1.44–1.70% of frame | `--acm-red:#C4000B`, bright `#E30613` | ◐ bright ✓; base red is the wave-1 token, visibly hotter than the deep median. Red area ≈2.7% of frame (8 rail cells + popped cell + full-red selected row + media bar) vs 1.44% measured on home |
| Rail | x582–653 (74w), solid red y127–504 = **5 cells 74×75** (home/Drive/Career/Replays/Options), white line icons ≈34px glyphs | 74w at stage (0,91) ⇒ global y127 ✓, cells 74×75 ✓, but **8 cells** (one per menu item) ⇒ y127–727, 27px past stage bottom; icons 23px, stroke 1.5 | ✗ cell count/items and glyph size; cell size/position ✓ |
| Active cell pop | Selected cell shifts +74px right, leaving a literal gap in the rail; 120ms | `.is-selected{transform:translateX(74px)}`, 120ms ✓, gap ✓ | ✓ mechanism; but it pops for every mode row, and home itself should have **no** popped cell and no left title (profile column instead) |
| Section title | 30px/300 sentence case, right-aligned ending ≈12px left of rail (x≈570), 11px grey subtitle under, aligned with the popped cell's row | 30px/300, ends exactly x570 ✓, subtitle 11px `#9AA3A6` ✓, but fixed at global y171 regardless of selection (`transition:top` declared, JS never sets `top`) | ◐ type/position-x ✓; does not follow the popped cell |
| Logo/badge | Above rail, x582–653, y80–127 (74×47) | `.acm-side` top44 ⇒ y80 ✓, wordmark box 74×47 ✓ — but `flex-direction:column` stacks `WEB` / `-` / `AC` as three 17px lines (≈54px) overflowing the 47px box, and the 7.5px/.3em sub-line overflows 74px width | ✗ renders as a vertical stack, not a wordmark |
| Centre column | x672–826 (stage x90, w154): avatar Ø64 at (672,130), name 17px, 3 icon tabs y205–235, news rows 154×44, 11–12px text, 6px red scrollbar | Stage x164, w217 ⇒ global x746–963 (**+74px right, +63px wider**; deliberate per comment, eats the measured 826–979 empty gap down to 16px). Avatar Ø64 at y130 ✓ but x746; name 17px ✓; **4** tabs 50×30 at y205–235 ✓ height; rows min-h44 gap3, label 14px + sub 11.5px; scrollbar 6px red ✓ | ◐ vertical rhythm exact (driver 130, tabs 205, list starts 240 = recon news y240 ✓); horizontal position, tab count, row content (modes vs news) ✗ |
| Driver card extras | Avatar + name only | Adds status dot/"Ready to drive" and right-aligned Assists/Camera rows inside the 217px column, squeezing the name | ✗ invented density; also avatar is a bordered home-icon disc, recon is a profile photo/glyph |
| Selected/hover row | News rows `rgba(18,22,24,.78)`, hairline top edge, no left bar; hover brightens ≈+15% (tiles/cards) | Panel ✓, hairline ✓, but 4px left border (white when selected), selected = full red fill, hover = row colour **and** `brightness(1.15)` (double step) | ◐ |
| Right column | x979–1398 (stage x397, w419): "Favorites" 17px at y140, empty-state grey text; "Assetto Corsa Channel" heading y462; thumb 419×159 y486–645, 8px red bar on right edge; caption strip y645–700, 11px | x397/w419 ✓, "Favourites" 17px at y140 ✓, empty text ✓. **No channel heading element** — frame starts at y462 (where the heading belongs), caption y621–676. Frame 419×159 incl. 8px border (image 411) + procedural road; caption h55 ✓ but single-line ellipsis | ◐ column exact; media block **24px too high**, heading missing |
| Unstyled nodes | — | `.acm-media-go` ("GO" text), `.acm-media-flag`, `.acm-rail-sep`, `.acm-group-label` ("Garage") have no CSS: "GO" renders as plain text top-left of the thumb, "Garage" as a default-size label in the list, rail sep is 0px | ✗ visible artefacts |
| Footer | None — below y700 is empty backdrop | Version + Credits footer, 816w, bottom18 (≈y1040), underlined red | ✗ invented chrome in the measured empty zone |
| Type | Light humanist sans; title 30/300, panel heads 17/400, body 13–15, labels `#9AA3A6`, micro 11 uppercase letterspaced | system-ui, root 300; 30/300 title, 17/400 heads, 14/11.5 rows, `#9AA3A6` ✓ | ✓ (row label 14 vs news 11–12 is a content difference, not type) |
| Panels/corners | `rgba(18,22,24,.78)`, rows `#2A2F31`–`#3A4043`, square corners, circles only avatar/GO/badges, no shadows | Same tokens, `border-radius:0;box-shadow:none` reset, avatar circle ✓ | ✓ |
| Motion | Spec: 180ms fade+8px slide on content swap, 120ms cell pop, backdrop/rail fixed | `acm-fade .18s` translateX(8px) on side/rail/centre/right, rail transform .12s, reduced-motion handled | ◐ timing ✓; rail/backdrop should stay fixed — rail itself fades/slides in |
| Flow before home | Intro (click-skip) → title/language (logo x845–1075 y454–594, two 110×28 language pills y616–648) → start 2×2 (x640–1280, y356–691, tiles 316×164, gutter 6, badge 180×110 over centre cross, 13px corner labels, hover +15%) → home | None of it; menu mounts straight to home. No Career/Replays/Special Events/Custom Championships surfaces; "Career" item maps to `quali`, Drive and Quick Race both map to `race` | ✗ missing screens (may live elsewhere in the app — not in this file) |
| Console variant | PS4 tile menu: field x182–1738, large tiles 758×222 (SPECIAL EVENTS\|CAREER, DRIVE\|CHAMPIONSHIPS), small 493×151 (NEWS\|REPLAY\|OPTIONS), selected `#C91F22`, unselected `rgba(10,14,22,.82)`, ghost label +38px, header/footer bands `rgba(8,10,14,.75)` | Absent | ✗ if TV/gamepad variant is in scope; optional per recon |

### Menu gaps, ranked, with exact fixes

- **P0-M1 Rail is the wrong nav.** 8 mode cells y127–727 vs 5 section cells
  y127–504. Fix: rail = 5 cells (home, Drive, Career, Replays, Options),
  74×75, icons **34px** (now 23px); mode list stays in the centre column and
  must not drive the pop. Home state: no popped cell, no section title.
- **P0-M2 Wordmark stacks vertically.** `.acm-wordmark` is
  `flex-direction:column` over three flex items. Fix: single row
  (`flex-direction:row;align-items:baseline`), keep box 74×47 at y80, drop
  font to ≈15px so `WEB-AC` fits 74px, sub-line ≤6.5px/.22em or remove.
- **P0-M3 Stage never scales.** Set `--acm-scale` from JS:
  `min(1,(innerWidth-24)/816,(innerHeight-54)/664)` on resize, origin
  top-centre (already set). Until then small windows clip the rail/right
  column instead of shrinking the block.
- **P1-M4 Centre column +74px.** `left:164px;width:217px` → recon
  `left:90px;width:154px` (global 672–826), tabs 4×50 → **3 tabs** filling
  154px (e.g. 3×50 + 2×2 gap), remove Assists/Camera rows + status line.
  If 154px truncates mode labels unacceptably, the honest compromise is
  `left:90px;width:217px` (ends global 889, keeps 90px of the measured
  153px gap) — but label it a deviation, current +74 shift is not measured.
- **P1-M5 Media block 24px high, heading missing.** Add channel heading
  (17px/400) at right-column-relative top:322 (global y462), frame below it
  at global y486–645, caption y645–700 (h55 already ✓). Remove or style
  `.acm-media-go`/`.acm-media-flag` (recon thumb has no GO badge — GO is the
  Drive screen's Ø74 red circle at x1240–1314, y140–214).
- **P1-M6 Section title must track the pop.** Set
  `section.style.top = (91 + sectionIndex*75) + 'px'` (stage-relative,
  side-relative 47 + index*75) so title aligns with the popped cell; hide
  on home.
- **P1-M7 Missing front flow.** Start screen spec is fully measured:
  grid x640–1280/y356–691, tiles 316×164, gap 6, square, 13px corner
  labels (Main Menu TL, Career TR, Special Events BL, Custom Championships
  BR), badge 180×110 centred on the cross, hover `brightness(1.15)`, no
  rail/footer. Title/language + intro-skip per §3.1 if in scope.
- **P2-M8 Tokens/artefacts.** `--acm-red:#C4000B` → **`#B0050B`** (bright
  `#E30613` stays); delete footer (or move Credits into the centre column);
  define/remove `.acm-group-label` + `.acm-rail-sep`; drop the 4px row
  left-border and the hover double-step (row colour **or** brightness 1.15);
  don't animate the rail on section swap; backdrop: add an original blurred
  dark photo layer (horizon 24–64%) under the existing gradient, soften
  mid-stop `#232F31` toward `#1E2A2C`.

---

## 2. Select (`select.js`) — side by side

Targets are three different recon surfaces, because the file's own header
claims all three: CM modal car picker (`car-select-01`), CM-Linux track
grid (`track-select-deep-03/05`), CM Quick Drive (`car-select-06`).
At 1920 the code's grid `1.35fr 1fr 318px` gives cars ≈920px, tracks
≈682px, setup 318px — so each surface gets ~½ its measured width.

| Element | Recon target | Code now | Verdict |
|---|---|---|---|
| Surface structure | Separate screens/modals: Quick Drive (car+track cards top, form below, Go! BR) → car picker modal 67/31 → track picker full-viewport | All three fused into one always-visible 3-column screen; no modal, no OK/Cancel, no picker open/close | ✗ P0 — no token fix makes this exact; it is a hybrid dashboard |
| Car picker split | Main 67% (hero/specs) + right rail 31% (group words, `Filter:`, text list, OK/Cancel BR) | Cars column 920px (48%) containing hero + filter chips + card grid; no right rail, no OK/Cancel | ✗ |
| Car name / badge / bookmark | Badge ≈42px sq (2.2%w), name light 300 ≈46px@1920 (24px@1000 frame), bookmark `#DD5911` at main-column right | Badge 26×26 fixed yellow `#F5C518` with initial letter (same for every brand), name `clamp(22px,2.6vw,30px)`/300, bookmark 12×18 `#E64A19` | ◐ weight/colour family ✓; sizes ≈60% of target, badge is a placeholder |
| Livery strip | 2 rows of ≈63×50 swatches @1920 (33×33 @1000), gap ≈4px, number-plate icons, click swaps hero | 34×34 swatches, gap 3, wrap, number bottom-right 10px, selected = white border + inset blue ring | ◐ behaviour ✓; swatch ≈54% of target size, plate art absent |
| Hero | Black void 64%w×42%h (≈1229×454), car front-3/4 occupying ≈62% of hero width, Ø≈88 circular outline buttons BL (setup) / BR (showroom) | Void ≈892×202, flat side-silhouette SVG max 653×190, Ø42 chevron prev/next buttons bottom corners | ✗ hero is ~44% of target height; angle/art and button function differ (prev/next is invented) |
| Tag chips | `#Vintage Supercars`, `rwd`, `manual`… lowercase, chip h≈36@1080, radius 3px, bg `#333331`, text `#D8D8D4` | Title-cased, no `#`, padding 3×8 (≈20px tall), radius 0 (global reset), same colours ✓ | ◐ colours ✓, size/case/radius ✗ |
| Info/spec band | 3 sub-columns, 32%h: label:value (Brand/Class/Parent/Country/Year/Author + one-line `Specs: 300bhp, 294Nm, 880kg, 0.34 hp/kg, 280km/h, 6.1s 0-100`), description ≈21px@1920 lh1.45 ~9 lines, **power/torque graph** (dual axis, red `#E53935` / yellow `#F5E216`, dotted grid), rating ★★★★★ + stats + best laps | 2 columns: kv rows (Brand/Class/Country/Year/Drivetrain + spec line in the exact glued format ✓), 3 stat **bars** (power red/torque yellow/top blue — invented), description 11.5px clamped to 3 lines. No Parent/Author, no graph, no stars/stats/best laps | ◐ spec-line format and kv style ✓; graph/stats missing, bars are not in any recon surface |
| Car list | Single-column text rows h≈31@1080, 12–13px@1000, selected = **full-bleed blue bar `#3A8CBC`** white text + rating dots, green owned dot at far right, group heading bold caps ≈27px, `Filter:` text field, category words `BRANDS COUNTRIES CATEGORIES DLCS TAGS RATINGS & FAVOURITES ALL` | Card grid `minmax(196px,1fr)` gap 8 (≈4 cols × 217px in-column), card = black art + name 14 + meta 11.5 + inline 6px green dot; selected = `#2C2C2A` bg + blue border/inset shadow (not a blue fill); category words shown but non-interactive, missing `DLCS`/`RATINGS & FAVOURITES`; class chips instead of `Filter:` search; no group heading | ✗ list form, selection treatment, filter model all differ (blue `#3A8EBD` vs `#3A8CBC` is negligible) |
| Vanilla car flow (alt target) | Brand grid first: heading "Select brand", ≈7 cols × 64px cells, first cell solid red "All"; then models 3-col cards 182×110; spec screen stage x557–1286, hero 729×330, INFORMATION/TECH SPECS/POWER GRAPH panels y455–660 | No brand step, no model grid, no spec screen | ✗ if vanilla is the chosen target (see P0-1) |
| Track header | Band h100@1080 (9.3%h): "Choose a track" 30px semibold x33, search 451×54 radius 8 bg `#101114` border `#2E2F36` placeholder 19px `#8A8D94`, count "46 layouts" 19px, right buttons `View: Grid · 5 ▾` 198×54 / `Sort: Name ↑` 148×54 / `Close` 83×54, radius 8, fill `#1B1C21` | In-column head: title 21px/600, search flex (min 150) padding 7×10 font 13 radius 0 bg `#0D0D10` border `#2C2C33`, count 12.5px, **no View/Sort/Close** | ◐ labels/placeholder ✓; every size ≈60–70% of target, controls missing |
| Track grid | **5 cols**, margins 31px, card 359×277, gaps 20×23, 3 rows visible, bg body `#17181C`, bands `#0F1012` | **2 cols** in the 682px column, card ≈321×~210, gap 12, column bg `#101014` | ✗ column count is the single most visible track gap |
| Track card | Fill `#17181C`–`#1B1B20`, **radius 15**, padding ≈19; photo 321×161 (2.0:1) radius 12; `n layouts` pill top-left (only if >1) `rgba(10,10,12,.72)` radius full, 16px, pad 6×12, inset 12; outline chip **84×84** BR inset 12, radius 12, `rgba(12,12,14,.78)`, white stroke ≈3px, red start dot Ø8 `#F83150`; name 22px semibold, sub 18px `#9A9DA5` format `{Country} · {length} m` no separator | Fill `#1B1B20` ✓, radius **0** (global `.sel-root *{border-radius:0}`), padding 8; preview aspect 16/8 ✓ (≈301×151) radius 0, hue-gradient art; badge 11px pad 3×8 inset 7 square, also shows `{pits} pit boxes` when layouts ≤1 (recon: no badge, pits not on card); chip 62px wide (~50 tall) inset 7 square, stroke 3 in a 100×72 viewBox ⇒ ≈1.5px effective, dot Ø≈3.6 `#FF2E4D`; name 15px, sub 12px `#9A9A9A`, format ✓ | ◐ anatomy/format/fill ✓; radius, text sizes, chip/badge geometry ✗ |
| Track selected | 3px solid `#F83150` border + soft glow, no fill change; hover `#202125` (inferred) | 2px `#FF2E4D` border + `0 0 14px rgba(255,46,77,.35)` glow, hover `#202027` | ◐ very close — widen to 3px, shift pink to `#F83150` |
| Vanilla track cards (alt) | 2-col photo cards ≈275×150, name top-left 14px, huge centred white outline (55–70% card-w, stroke ≈3px), selected = **full red overlay**, `Filter by:` + red `Country`/`Tag` pills + black search | None of this (CM-Linux form chosen) | ✗ only if vanilla target chosen |
| Quick Drive form | Micro-nav caps centred (DRIVE LAP TIMES RESULTS MEDIA CONTENT SERVER SETTINGS ABOUT, 10–11px); `single challenges live online` + QUICK/CAREER/…; car card + track card top-left (≈18%w each, name bar under); mode **text row** PRACTICE…RACE… selected white/bold, no fill; rows: Time slider+clock, Weather dropdown, Track grip dropdown, Temperature, Wind, Real/Ideal conditions, Race duration, Grid type, Opponents strength 88.0±6.0% / aggression / count / starting position, Penalties, preset + Save Preset/Share/**Go!** (green bold text on dark button, BR) | Chrome: Back + Drive/Content/Settings micro-nav 11px ls.08 + counts, h≈42. Setup column 318px: "Quick Drive" 21/300, mode 2×2 **filled buttons** (selected `#FF2E4D`), opponents/laps/time sliders (thumb 13px square pink, track 3px), weather 2-col chips (selected blue), assist toggle cards with green ✓ box, stability slider. Missing: car/track cards, temp, wind, grip, strength/aggression/start/grid-type, penalties, presets, best-lap/driven stats | ◐ slider-row density and label/value pattern ✓; mode treatment, field set, and top cards ✗. Weather preset names + 08:00–18:00/30-min clock are exact ✓ (rain is a CSP addition, labelled in code) |
| Footer / GO | CM: Go! small dark button, green bold text, BR. CM-Linux: footer band h71, key hints `Enter Pick · Esc Close · X Sort · / Search · V View` with key caps, Go! pink `#F83150` 104×58 radius 10 black text | Footer summary + `Enter Go / Esc Close / / Search / Arrows Browse` + GO! solid `#8BC34A`, 24px/900 dark text, padding 12×64 (≈170×53), square | ◐ position/label ✓; size/fill are neither CM (text-only) nor CM-Linux (pink 104×58) — pick one |
| Palette/type | CM bg `#252525`, recess `#1B1B1B`, hero `#000`, text `#E8E8E6`, muted `#9A9A96`, inactive `#6E6E6A`, chip `#333331`, go `#8BC34A`–`#A4C639`, power `#E53935`, torque `#F5E216`; humanist sans, name 300, body 12–13@1000, micro caps ls .04–.06em, tabular numbers | Same tokens almost verbatim (bg gradient `#252525→#1C1C1A`, cars col `#21221C`, text/muted/inactive/chip/go/power/torque ✓), Inter/Roboto/system stack, base 13px, tabular ✓ | ✓ strongest part of the file |
| Scrollbars/focus | Thin, unobtrusive; CM-Linux selected card = focus treatment | 8px grey `#3D3D3A` thumb; `:focus-visible` 2px blue outline everywhere (incl. track cards, where recon focus = pink border) | ◐ |

### Select gaps, ranked, with exact fixes

- **P0-S1 Decide the surface, then split it.** Exact fidelity requires three
  states, not one grid: (a) Quick Drive home — car/track cards top-left
  (≈18%w each with name bars), mode text row, conditions form, Go! BR;
  (b) car picker modal — grid `67% 31%` gap 2%, hero+specs left, category
  words + group heading + `Filter:` + text list right, OK/Cancel
  (125×39 @1920) BR; (c) track picker — full-viewport CM-Linux grid below.
  If the hybrid is kept for usability, record it as a deliberate deviation
  and apply P1/P2 fixes; do not call it exact-clone.
- **P0-S2 Track grid 2 → 5 cols.** Full-width: margins 31, card **359×277**,
  gaps **20×23**, header band h100. In-column minimum fix if hybrid stays:
  `minmax(218px,1fr)` → fixed 2 cols is unavoidable at 682px, so widen the
  track column or drop the setup column into a bottom strip.
- **P1-S3 Radius reset kills the CM-Linux look.** Scope radii instead of
  `.sel-root *{border-radius:0}`: track card **15px**, preview **12px**,
  badge **999px**, outline chip **12px**, header buttons/search **8px**,
  tag chips **3px**. (Vanilla/CM-picker surfaces stay square.)
- **P1-S4 Hero scale.** Name `clamp(22px,2.6vw,30px)` → **46px/300** at
  desktop (modal) with badge **42×42**; swatches 34×34 → **63×50**, gap 4;
  hero void height 202 → **454px** (42%h) with car ≈62% of hero width;
  corner buttons Ø42 chevrons → **Ø88** outline setup/showroom icons,
  inset ≈24px from void corners.
- **P1-S5 Car list form.** Replace/augment card grid with text rows **h31**,
  selected **full blue bar `#3A8CBC`** + rating dots, owned dot Ø6 at row
  right edge, bold-caps group heading **27px**, `Filter:` field, category
  words exactly `BRANDS COUNTRIES CATEGORIES DLCS TAGS RATINGS &
  FAVOURITES ALL` (interactive, regrouping).
- **P1-S6 Spec band.** 2 → **3 columns**; add Parent/Author kv, dual-axis
  power/torque graph (plot ≈22%w×20%h of picker, 1.5px lines, dotted
  gridlines, legend BR; colours already correct), ★★★★★ + stats/best-laps
  column (hide if no local data); description 11.5px/3-line clamp →
  lh1.45 unclamped in its column. Remove stat bars or keep only as a
  labelled addition.
- **P1-S7 Track card internals.** Padding 8 → **19**; name 15 → **22px/600**,
  sub 12 → **18px `#9A9DA5`**; badge 11px pad3×8 inset7 → **16px pad6×12
  inset12 pill**, layouts-only (drop pit-box badge); chip 62×~50 inset7 →
  **84×84 inset12**, outline stroke effective **3px** (viewBox stroke ≈6 at
  current scale, or render at 84px), start dot **Ø8 `#F83150`**; selected
  border 2px `#FF2E4D` → **3px `#F83150`**; card bg zone `#101014` →
  body `#17181C` / bands `#0F1012`.
- **P1-S8 Track header.** Title 21 → **30px**, search → **451×54** radius 8
  bg `#101114` border `#2E2F36` font 19 placeholder `#8A8D94`, count
  12.5 → **19px**, add `View: Grid · 5 ▾` **198×54**, `Sort: Name ↑`
  **148×54**, `Close` **83×54** (fill `#1B1C21`, radius 8, gap 17).
- **P1-S9 Quick Drive form.** Mode 2×2 filled buttons → single text row,
  uppercase, selected white/bold no fill (CM) — or keep pink fill only if
  CM-Linux segmented control is the declared target; weather chips →
  dropdown; add Temperature (10–36°C), Track grip (Dusty…Optimum),
  opponents strength/aggression/starting position, penalties; assist
  toggle cards → plain checkboxes. GO: either CM style (dark button,
  `#8BC34A` bold text, ≈70×30) or CM-Linux (`#F83150`, 104×58, radius 10,
  black text) — current 170×53 solid green square is neither. Footer key
  hints → `Enter Pick · Esc Close · X Sort · / Search · V View` on the
  track surface.
- **P2-S10 Tokens.** Bookmark `#E64A19` → `#DD5911`; track pink
  `#FF2E4D` → `#F83150` (mode/slider/summary separators too, for one pink);
  blue `#3A8EBD` → `#3A8CBC` (deep sample); tag chips lowercase with `#`,
  h36, pad-x ≈15; micro-nav → full CM set centred, 10–11px; focus outline
  on track cards = pink border, not blue; length format: ensure integer
  metres (`Math.round`) so `· 5793 m` never renders decimals.

---

## 3. Cross-cutting

- **P0-1 One target per screen, stated.** Menu = vanilla PC (red rail,
  `#B0050B`, square, fixed 816 stage). Select = CM/CM-Linux (blue selection,
  pink track accent, rounded track cards, full-viewport). The seam is
  visible to users (red square → blue/pink rounded). Either accept CM as
  the select target (recon recommends CM architecture + vanilla mood) and
  say so in both file headers, or rebuild select as vanilla Drive
  (setup card x672–1230 y255–700, mode strip Ø40 circles + GO Ø74,
  brand grid 7×64, models 182×110, track cards 275×150 red-overlay).
  Current headers claim "exact-clone" for both — only menu is close.
- **Matched and should not regress:** menu stage/rail-cell/title-x/right
  column geometry, 180/120ms motion, panel/text/muted tokens, square
  corners + circle exceptions; select CM palette, spec-line format,
  weather/clock values, track sub-line format, selected-card glow,
  tabular numbers, instant-preview behaviour, Esc/`/`/arrows keys.
- **Not audited:** `ui.css`, settings/HUD/replay/results screens, actual
  rendered pixels (code-vs-recon only; wordmark stacking and unstyled
  nodes are inferred from CSS/DOM structure), car/track data accuracy,
  console variant beyond noting its absence.
