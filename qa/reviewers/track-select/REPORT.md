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
