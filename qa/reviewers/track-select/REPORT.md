# Reviewer 3/15 — Track select

Reference: recon/ui/track-select-deep.md (CM-Linux grid §4, detail §5, metadata §6),
recon/ui/audit-track-select-setup.md (track items 1–8), recon/FIDELITY.md §1.3,
recon/images/ui/track-select-deep-03/05/07/08, main-menu-pc-track-select (vanilla),
recon/tracks/circuit-roster-layouts.md, base-tracks-layouts-deep.md, gap-layouts-configs.md.
Driver: drive.mjs (real mouse clicks menu→Drive→cards/search/sort; __webac read-only).

## Ranked mismatches (code/audit, to verify on screenshots)
1. P0 Outline chip vertically mirrored: trackSvg flips z, so start/finish (z-max on all
   3 tracks) renders at chip top; real Monza/Brands maps have pit straight at bottom,
   Spa La Source right. Fix: y ∝ z (north-up). Spa/Brands world-geometry mirror is
   rev12's controlPoints fix; chip follows data.
2. P0 Grid compressed: track column ~410px @1280 → minmax(205px) = 1 column stacked,
   vs CM-Linux 5-col full-viewport (359×277 cards @1080). Full split collides with
   rev2/4 sharing select.js; in-column fix: 2-col grid, proportional card anatomy.
3. P1 Card anatomy ~2/3 scale: padding 8 (exact 19@359w), name 15 (22), sub 12 (18),
   chip 70×~56 non-square (84×84), badge 11px + never renders (no layoutCount data),
   selected 2px #FF2E4D (exact 3px #F83150 + glow), dot #FF2E4D (exact #F83150).
4. P1 Header: no `View: Grid · 5 ▾` button / V key; footer hints wrong order, no V;
   Enter on a track card launches race instead of Pick.
5. P1 Detail strip: no City,Country sub, no DETAILS Country/City/Folder rows, no ABOUT
   label, corner names in tag-pill slot, no Direction box, stat values 19px (exact 27).
6. P1 Data: tracks.js lacks city/pitBoxes/run/tags/folder/layoutCount/venue; pit boxes
   hard-coded in select.js; Spa width 14 vs AC 15; Brands card 1944 m vs AC metadata
   1929 m; Monza card name `Autodromo Nazionale Monza` vs CM card `Monza` (truncates).
7. P2 Search matches invented scenery, not city/tags/folder; count = filtered not total;
   empty state has no clear-filter button; sort/view not persisted.

## Iterations
(pending iter1 launch — browser lock queue)

### Iter1 (first successful launch; 3 earlier queue attempts starved/timed out,
### one runtime restart — flock poll race + RAM gate, ~40 min total)
Baseline was code/audit (above); fixes applied while queueing, then shot:
iter1.png / iter1-tracks.png / iter1-spa-selected.png / iter1-search.png / iter1-sort.png.
Real clicks: menu Drive ✓, search "brands" → 1 card ✓, Sort → Length ↓ order
Spa/Monza/Brands ✓, zero console errors. Card data verified in DOM: Monza
Italy · 5793 m, Brands Hatch Indy UK · 1929 m + "2 layouts" badge, Spa
Belgium · 7004 m; selected 3px rgb(248,49,80) #F83150, card bg #1B1B20, radius 15.
BUG found on screenshot: expanded detail panel crushed the grid (grid box ~15px,
cards clipped behind detail) — real click on Spa card hit detail, selection did
not change. Also: alphabetical sort used venue long name (Monza first), outline
chip 64px taller than 60px preview, header wrapped to 3 rows.
Fixes for iter2: detail max-height 46% + own scroll, grid min-height 150px,
compact header, chip 48×48 inset 6, sort by layout name, summary layout name.

### HOLD 03:30 HKT — coordinator merging origin/main (WIP 4fb74a1)
Iter2 launch was queued for the browser lock; killed on HOLD, no iter2 shots yet.
Iter2 fixes already in tree (detail scroll/max-height, grid min-height, compact
header, 48px chip, sort-by-layout-name, summary layout name). On RESUME:
relaunch drive.mjs iter2, verify Spa card click changes selection + detail,
then iter3 (View/V cycle, Enter-pick, empty-search clear, 1920-wide check if
harness allows) and finalise. Remaining known deviations: track picker is a
2-col column inside shared Quick Drive screen, not CM-Linux full-viewport
5-col (audit P0 #1 — needs surface split coordinated with rev2/4); only
3 layouts shipped vs AC 45; Spa width 12 m (rev12 real) vs AC metadata 15 m.

### Round 2 (merged 232adf7 → iter2/3/4/5, 03:40–09:32 HKT)
Queue starvation dominated: ~10 flock/RAM-gate attempts timed out or were
SIGTERM'd; 3 sessions that got the lock died on screenshot protocol timeout /
target-closed under RAM saturation (safeShot retry added to drive.mjs;
drive-lite.mjs = 2-shot short session). Iterations completed on merged tree:

- Iter2 (iter2.png VIEWED): prior fixes verified — grid no longer crushed,
  header 2 rows, cards 151×143 2-col, Monza selected 3px rgb(248,49,80)
  #F83150 + glow on #1B1B20 radius 15, chip 48×48, Brands "2 layouts" badge,
  meta UK·1929 / Italy·5793 / Belgium·7004 m (no separator). Real clicks:
  Spa card → detail Spa/Francorchamps/7004 m/24 pits ✓, search "brands" → 1
  card ✓, Sort → Length ↓ Spa/Monza/Brands ✓. Bugs seen: names truncated
  ("Brands Hatch…", "Spa-Francorc…"), Spa meta below grid fold, Monza outline
  chip tall/narrow (rev11 geometry heads NW; real map pit straight bottom),
  red start dot barely visible.
  Fixes: header/detail compaction (detail max-height 37%, stat 20px, card
  padding 10, preview 2.15:1, badge 11px), dot r 4.5→6.5, trackSvg numeric
  rotation + Monza outlineOrient -35 (chip now 2094×1504 wide, start at
  bottom edge), sort persisted (webac.trackSort, button + X), stale
  "2px #FF2E4D" comment corrected — deep recon §4/FIDELITY: 3px@1080
  (2px source) #F83150 is exact; wave-1 #FF2E4D was approximate.
- Iter3 (iter3.png VIEWED): Monza chip wide, pit straight bottom, red dot
  visible; all 3 cards + metas fully visible (130px cards). Names still
  truncated (scroll 128/137 > client 125). BUG: click Spa then Enter LAUNCHED
  race (state loading) — click didn't focus card, Enter fell through to
  start(). V key cycles 2→3→1→2 ✓.
  Fix: track-card click selectTrack({focus:true}); name 14.5→13.5px.
- Iter4: Enter still launched + console `CSS.escape is not a function` —
  bare `CSS` in select.js is the stylesheet string shadowing window.CSS, so
  selectTrack focus path always threw. Fix: find card by dataset loop.
  Name 13.5→13px. NOTE for rev2: identical CSS.escape bug at select.js:1058
  (carList focus) — not edited, outside track claim.
- Iter5 (iter5.png + iter5-spa-selected.png VIEWED): all names fit
  (scroll=client=125), Monza selected red border/glow, Spa click+Enter =
  Pick (selected spa-francorchamps, state stays "select", detail/summary/
  opponents-cap 23 update), V cycle ✓, zero console errors. Tests 51/51.

Remaining known deviations (unchanged): 2-col column inside shared Quick
Drive screen, not CM-Linux full-viewport 5-col 359×277 cards (needs surface
split with rev2/4); 3 layouts vs AC 45; Spa width 12 m (real) vs AC
metadata 15 m; preview art procedural, not photos; empty-search clear button
+ Brands-selected shot not captured (browser died in iter2/3 full drives;
clear-search code path present, unverified live).
