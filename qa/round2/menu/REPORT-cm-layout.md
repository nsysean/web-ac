# Round2 T9-A3 — CM 5-column Quick Drive layout

Scope honoured: only the layout CSS sections of `src/ui/select.js` edited
(one inserted 5-column block + responsive block replaced, at the end of the
injected stylesheet) plus this report. No git, no DOM/JS, no setup-row rules
(`.sel-field`/`.sel-select`/`.sel-range`/`.sel-toggle`/modes untouched — setup
agents can fix rows against the new column width below). File re-read and
hash-checked immediately before patching (md5 `9600c6f1…`, unchanged since
01:52 UTC); `node --check src/ui/select.js` OK after.

Inputs: `qa/reviewers/car-select/REPORT.md` (car list 0px→143px tall at
720p, hero void 349px = 27%w vs CM modal 64%w, combined 3-col fusion),
`qa/reviewers/track-select/REPORT.md` (2-col cards ~152px, names fit at
125px client, detail max-height 37%), `recon/ui/car-select-showroom-deep.md`
§2 (hero 64%w, list rail 29.5%w; Content browser 21/51/24),
`recon/ui/track-select-deep.md` §4 (CM-Linux card 18.7%w, full-viewport),
`recon/modes/multiplayer-content-manager-deep.md` §2 (Quick Drive car card
~62%w, right rail ~35%w, Go! ~7%w bottom-right, footer ~6%h).

## Design (CSS-only flattening)

`.sel-root` becomes a full-viewport grid, chrome spanning row 1, and
`.sel-main{display:contents}` so the existing sections become grid items:
cars spans columns 1–2 and sub-grids **car list | hero**, tracks = column 3,
setup = column 4, and the former footer becomes column 5 (**summary**,
key hints wrapping, Go! full-width pinned to the column bottom = CM
bottom-right). Hero internals go single-column (void over tags/spec band)
instead of void-beside-spec. Proportions are a normalised recon fusion —
no single CM surface has all five columns — hero largest, then track,
setup, list, summary:

**13.5 / 27.5 / 26.5 / 19.5 / 13 %w** (list / hero / track / setup / summary)

No-clip mechanics: every track `minmax(0,Nfr)`, every column `min-width:0`,
hero name ellipsis, filter/search inputs `min-width:0`, summary
`min-width:220px`→0, key hints `nowrap`→wrap, Go! side padding 58px→8px,
track grid `min-height:170px`→0 (detail's 37% cap still protects it),
each column scrolls internally (list, hero, track grid+detail, setup body,
summary) with `min-height:0` throughout.

## Before / after measurements (computed from CSS, 1280×720)

| Element | Before (3-col) | After (5-col) |
|---|---|---|
| Columns | cars 634 / tracks 346 / setup 300px + footer strip | list 173 / hero 352 / track 339 / setup 250 / summary 166px (=1280) |
| Content height | ~610px (720 − chrome 43 − footer ~67) | 677px (720 − chrome 43; footer is a column) |
| Car list | inner ~606px wide, **143px tall** (car-select iter2 metric) | inner 161px wide, ~500px tall (677 − padding − stacked filter ~100 − count; estimate) |
| Hero void | 349×187px, spec band 241px beside it | 315×187px (26vh), spec band 315px below it |
| Track card (2-col) | 152px, name client 126px (names fit, track-select iter5) | 149px, name client 123px (near-fit preserved; longest name may ellipsis ~2px) |
| Setup inner width | 272px | 222px — **setup-row agents: target ≤222px @1280, ≤194px @1100** |
| Summary / Go! | footer row, summary min 220px, keys nowrap, Go! ~160×47px | column inner 142px, summary/keys wrap, Go! 142px wide at column bottom |
| @1920 columns | — | 259 / 528 / 509 / 374 / 250px |
| @1100 columns | (old 1240 breakpoint: 1.3fr/1fr/292px) | 148 / 302 / 292 / 214 / 143px, still no fixed widths to clip |

Trade-offs, stated plainly: list rail and setup rail are narrower than
before (the price of five columns at 1280; car names ellipsis in the rail,
setup labels wrap), hero void is 34px narrower but its spec band is 74px
wider and the list gains ~3.5× height. `display:contents` on `.sel-main`
may drop the `main` landmark in some browsers (sections remain).

## Responsive collapse

5 columns hold down to **1100px** (padding tightens at ≤1240px, micro-nav
already hidden ≤1400px). Below 1100px (was 1020px): single scrolling
column — hero, filter row, car list (capped 320px, own scroll), tracks
(detail capped 320px), setup (rows unspool, page scrolls), then summary +
Go! as a bottom row (keys hidden, as before); ≤620px that row wraps.

## Verification

- `node --check src/ui/select.js` — OK. Injected CSS brace balance 222/222.
- Column arithmetic above computed, sums to viewport width at 1100/1280/1920.
- **No harness screenshot**: browser flock was busy (verify drives queued)
  and MemAvailable ~460–510MiB — per task ("harness shot if RAM") and the
  reviewers' RAM-starvation history, I did not queue. Needs one 1280×720
  shot + a ≤1100px shot when the lock is free to confirm: list height,
  hero spec/graph fit without scroll, track name ellipsis, summary/Go!
  column, and collapse order.
