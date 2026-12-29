# WEB-AC — GitHub Pages / deploy audit (W2-10d)

Snapshot: 2026-12-30 ~02:20 HKT, working tree at `a418a36` + uncommitted
wave-2 edits (files were changing during the audit; sizes/line numbers are
±small — re-grep before acting on a line number). Read-only audit; the only
file written is this one. No live-site fetch was performed — §5 is the
procedure for whoever verifies the redeploy.

**Deploy shape (from `BRIEF.md:70-72`, `README.md:3-6`):** repo
`nsysean/web-ac`, Pages source = `main` branch, root `/`, served as a
*project site* under the subpath `https://ensy.zip/web-ac/`. Every push to
`main` redeploys. There is no build step, no `.github/workflows/`, no
`CNAME` in this repo (correct: the custom domain belongs to the user-site
repo; adding a `CNAME` here would fight it — don't).

**Headline: the runtime is already subpath-clean.** Zero root-absolute
asset paths, zero external runtime URLs, zero `file://` assumptions in
shipped code. The real issues are deploy payload/public exposure,
cache staleness, and first-load weight — not broken paths.

---

## 1. Path / URL audit (grep evidence)

Scope: `index.html` + `src/` (the shipped runtime), `vendor/` checked for
its internal import; `scripts/`, `tests/`, `recon/` noted separately.

### Clean — verified, keep it that way

| Check | Result |
|---|---|
| Root-absolute refs (`"/src`, `'/vendor`, `url(/`, `src="/`, `href="/`, protocol-relative `//host`) in `index.html`+`src/` | **None.** All refs relative: `index.html:207` importmap `"three":"./vendor/three.module.js"`, `:209` `./src/ui/ui.css`, `:210-214` modulepreloads, `:248` `./src/main.js`. |
| Static imports in `src/` | All `./`/`../` relative or bare `three` (importmap). Full graph resolved case-exactly on this Linux FS — no missing targets, no other bare specifiers. |
| Dynamic imports | All relative literals: `src/main.js:218` `import('./core/game.js')`, `src/core/cameras.js:98` `./cameraEffects.js`, `src/ui/hud.js:511` `./minimap.js`/`./apps.js`/`./deltaBar.js` (via `load(path)` helper, `hud.js:509`), `hud.js:533` `./touchControls.js`, `src/audio/music.js:59` `./audioContext.js`. These are the subpath-only breakage class — they resolve against the *importing module's* URL, so they are subpath-safe. |
| `vendor/` internal import | `vendor/three.module.js:6-7` imports/re-exports `./three.core.js` — relative, subpath-safe. |
| External URLs at runtime | **None fetched.** Only hits: SVG namespace strings (`index.html:29` favicon `data:` URI, `src/ui/settingsScreen.js:121`, `src/ui/apps.js:321` — `http://www.w3.org/2000/svg` is an identifier, never requested). No CDN, no webfonts (system stack, `index.html:36-38`), no analytics, no `fetch`/XHR/WebSocket/Worker/service-worker anywhere in `index.html`+`src/` (grep: no hits). No texture/model/audio files at all — everything procedural, so no asset-loader paths to break. |
| `file://` / localhost in runtime | None. `localhost`/`127.0.0.1` appear only in the local QA server (`scripts/qa.mjs:183,203,347`), which is not loaded by the page. |
| `<base>`, router, history | No `<base>`, no `pushState`/hash routing — single page at the directory index, so no deep-link/rewrite requirement and no SPA-404 problem. |
| `.nojekyll` | **Present, 0 bytes, tracked** (landed in `a418a36`). Jekyll processing is off, so `_`-prefixed or dotfile paths would serve as-is; currently there are no `_` dirs anyway. Do not delete it: without it, Jekyll would also try to process the ~570 `recon/*.md` files on every deploy. |
| Case sensitivity | Pages serves from a case-sensitive FS. CamelCase modules exist (`src/ui/settingsScreen.js`, `deltaBar.js`, `photoMode.js`, `replayUI.js`, `touchControls.js`, `src/world/carMeshParts.js`, `src/audio/audioContext.js`, `src/core/cameraEffects.js`) and every import matches the filename case-exactly today. Local macOS/Windows checkouts would mask a case typo — the Linux QA import-resolver (`scripts/qa.mjs`, QA.md §1.4) is the guard; keep it in the gate. No case-colliding paths in the tree. |
| Symlinks / spaces in shipped paths | None in `src/`/`vendor/`/`index.html`. |

### Issues found

**P1 — Whole repo is the published site, incl. 45 MB of recon screenshots.**
Pages source is `main` `/`, so *every tracked file* is publicly served
under `ensy.zip/web-ac/…`: 609 tracked files / ~46 MB at snapshot, of
which `recon/` is 551 tracked files (571 on disk incl. untracked) /
45.1 MB, and `recon/images/` alone is 444 JPEGs / 43.8 MB (49 files
>200 KB, max ~299 KB `recon/images/tracks/spa-deep-03-raidillon-2022.jpg`).
The game never loads any of it (only comment references, e.g.
`src/data/cars.js:5`). Consequences: (a) third-party game screenshots are
publicly served from the same origin that `README.md:15-17` describes as
containing "no assets … from any commercial game" — true of the game,
not of the site; (b) every push redeploys a ~46 MB artifact, slowing
deploys; (c) `BRIEF.md`, `CONTRACT.md`, `QA.md`, `tests/`, `scripts/qa.mjs`
are likewise public (low sensitivity, but know it). This is partly
deliberate — `BRIEF.md:61` orders "push EVERYTHING … including
recon/images/ … No gitignoring recon" — so this needs an owner decision,
not a unilateral fix. Options, in increasing invasiveness:
1. Accept it (documented here); keep image sizes capped (~300 KB max is
   already sane; no single file threatens Pages' 100 MB/file or 1 GB/site
   limits).
2. Switch Pages source to a GitHub Actions artifact containing only
   `index.html`, `src/`, `vendor/`, `.nojekyll` (~3.5 MB). Repo still
   holds everything; the *site* stops serving recon. Changes the deploy
   mechanism `BRIEF.md:70-72` describes — owner call.
3. Move `recon/` to a separate repo/branch. Most disruptive; breaks
   comment references throughout `src/`.

**P2 — No cache-busting; stale-module mixes are possible for ~10 min.**
No fingerprinted filenames, no service worker, no version query anywhere
(`index.html:207-248` refs are bare paths). GitHub Pages serves
`Cache-Control: max-age=600`, so after a push a returning visitor can get
new `index.html` + cached old `src/*.js` (or vice versa) until caches
expire — with 42 interdependent modules, a mismatched pair can throw.
`?v=…` on the page URL does **not** bust module URLs. Mitigations:
accept + hard-refresh guidance (§5), or add a version query to the
importmap/`main.js` ref per release (only busts those two entry points,
not the transitive graph), or fingerprint via a build step (against the
no-build-step design). At minimum, never declare a fix "live" from a
warm-cache load.

**P2 — `.gitignore:4` (`qa/`) contradicts `BRIEF.md:85`.**
Brief override 3 wants reviewer screenshots at `qa/reviewers/<area>/`
"committed+pushed", but `qa/` is gitignored, so they silently won't be
added without `git add -f`. Fix one side: drop the ignore rule (then QA
screenshots also get *published* to Pages per P1 — decide knowingly) or
amend the brief to keep `qa/` local-only.

**P3 — Misleading `file://` comment.** `index.html:200-203` says the tree
must work at "`file://`-style static hosting alike", but ES modules +
importmap do not load from `file://` in mainstream browsers — as
`README.md:42-44` correctly states ("will **not** work … Always serve
it"). Fix the comment so nobody files/tests against it; README is right,
code behaviour is right, only the comment is wrong.

**P3 — No `404.html`, no `og:image`/canonical.** A bogus subpath gets the
generic Pages 404 (harmless; no router to rescue). Social cards
(`index.html:16-28`) have no image — `og:image` must be an *absolute*
URL to work, the one place an absolute `https://ensy.zip/web-ac/…` ref
would be correct. If a `404.html` is ever added, its asset refs must be
absolute-with-subpath (`/web-ac/…`) because it is served at arbitrary
depths where `./` breaks — the single exception to the relative rule;
comment it loudly if added.

**P3 — Untracked files are not deployed.** At snapshot 22 untracked files
(~2.4 MB, mostly new `recon/` images/docs) exist on disk only. Anything
the page needs must be committed; currently the runtime needs nothing
untracked (graph fully resolves within tracked `src/`+`vendor/`), but
"works locally, 404 on Pages" is the classic symptom — check
`git status` before blaming Pages.

**Non-issues checked:** `localStorage` settings/ghosts
(`src/core/settings.js:210`, `src/race/ghost.js:415,433`) are
origin-scoped — settings saved on `localhost` won't appear on
`ensy.zip` and vice versa; expected, not a bug. `src/core/utils.js`
(21 KB) is imported only by `tests/smoke.test.js:29`, never fetched by
the page. Recon docs contain ~2,200 external URLs (source citations) —
never loaded at runtime.

---

## 2. Loading performance (first load)

Measured on disk at snapshot; gzip = `gzip -6` per file (Pages serves
gzip/brotli, so wire size will be at or below the gzip column).

| Payload | Files | Raw | Gzip |
|---|---|---|---|
| `index.html` (incl. inline critical CSS + boot screen) | 1 | 13.2 KB | 4.8 KB |
| `src/ui/ui.css` | 1 | ~29 KB | 7.3 KB |
| `src/**/*.js` reachable from `main.js` | 42 of 43 | 1,268 KB | 391 KB |
| `vendor/three.module.js` | 1 | 675,006 B | 135 KB |
| `vendor/three.core.js` | 1 | 1,500,994 B | 298 KB |
| **Total** | **46 requests** | **~3.49 MB** | **~837 KB** |

- **Vendor three is 62% of raw bytes** (2.18 MB of 3.49 MB) and is the
  *unminified* build (`three.core.js` alone is 61,683 lines). Biggest
  single lever available: swap in the upstream minified build of the
  same revision (r188 per scaffold commit) — expect roughly half the
  vendor wire size; verify revision + keep the MIT license header, then
  re-run QA. Tree-shaking is not available without a bundler:
  `import * as THREE from 'three'` (`src/core/game.js:15` and 8 more
  modules) pulls the whole library regardless.
- **Module count / waterfall:** 42 JS modules, no bundling. Discovery is
  staged: `index.html` → `main.js` (preloaded) → dynamic
  `import('./core/game.js')` (`src/main.js:218`, deliberately after the
  WebGL probe, `main.js:5-8`) → ~30 static imports of `game.js:15-44` →
  `three` (preloaded). Pages is HTTP/2, so 46 requests multiplex fine;
  the cost is parse/execute of ~3.4 MB JS on low-end devices, not
  request count. Lazily loaded after boot: `cameraEffects.js`,
  `minimap.js`, `apps.js`, `deltaBar.js`, `touchControls.js`
  (~113 KB raw combined) — good, they don't block the menu.
- **Already fixed during this audit** (verify it survives the wave):
  `index.html:211-214` now modulepreloads **both** `three.module.js`
  and `three.core.js` (previously the 1.5 MB core only started after
  `three.module.js` landed), importmap moved before the preloads
  (`index.html:206-208`, required — a preload before the map makes
  browsers reject the map), and refs normalised to `./…`. Do not regress
  the importmap-before-preload order.
- Optional, measure first: `<link rel="modulepreload" href="./src/core/game.js">`
  would fetch the 67 KB game module in parallel with `main.js` instead
  of after it executes — but it also downloads on no-WebGL browsers,
  partially defeating the probe-first design (`main.js:5-8`). Only
  `game.js` itself, not its whole graph, is a sane preload candidate.
- Largest app modules: `src/core/game.js` 67 KB, `src/world/scenery.js`
  ~65 KB, `src/world/carMeshParts.js` ~64 KB, `src/ui/hud.js` ~49 KB,
  `src/ui/select.js` 49 KB. None individually alarming; no minification
  anywhere (comments ship). A minify step would cut app JS maybe
  30-40% but breaks the no-build-step / view-source simplicity — owner
  tradeoff, not a defect.
- CSS is render-blocking in `<head>` (`index.html:209`) but the boot
  screen is inline-styled, so first paint doesn't wait on it visually.
  No webfont swap/FOUT risk (system fonts only).

---

## 3. What must stay true (deploy invariants)

1. Every runtime ref relative (`./`, `../`) or the `three` importmap
   entry — never `/…`, never an origin. Sole future exception: a
   `404.html` (see P3) and `og:image`.
2. Importmap before any `modulepreload`/module script in `index.html`.
3. `.nojekyll` at repo root, tracked.
4. No `CNAME` in this repo; no build output required by `index.html`.
5. Import specifiers case-exact vs filenames (Linux Pages FS).
6. New runtime files committed — untracked = not deployed.
7. `file://` unsupported; always serve over http(s) (`README.md:42-44`).

Pre-push grep (must return nothing):

```sh
grep -rnE '(src|href)="/|url\(/|from .?/|import\(.?/' index.html src/
grep -rnE 'https?://' index.html src/ | grep -v 'www.w3.org'
git status --short   # runtime files must not be ?? untracked
```

---

## 4. Pages redeploy verification steps

Run after every push to `main` before claiming anything is live
(complements `QA.md` §2; that checklist remains the gate).

1. **Confirm the deploy, not just the push.** GitHub repo → Actions (or
   Settings → Pages): the `pages-build-deployment` run for the pushed
   SHA is green. Note the SHA; "pushed" ≠ "deployed", and with a ~46 MB
   artifact (P1) deploys are not instant.
2. **Bust your own cache.** Load `https://ensy.zip/web-ac/?v=<sha>` in a
   private window or with DevTools "Disable cache" — remember the query
   only busts `index.html`; module URLs rely on the private window /
   hard refresh (P2). A warm-cache load proves nothing about the new
   deploy.
3. **Boot check.** Menu renders (boot screen clears), console has zero
   errors, `window.__webacBoot.status === 'ready'` in the console.
4. **Network check.** Every request is same-origin under `/web-ac/…`,
   status 200, JS served as a JavaScript MIME type. Zero requests to
   `ensy.zip/src/…` (missing subpath = an absolute ref crept in), zero
   external hosts, zero 404s. Expect ~46 requests / ~0.84 MB transferred
   (gzip) on a cold load; a much larger transfer means something new is
   being fetched (check it isn't `recon/`).
5. **Spot-check the change.** Verify one string/behaviour from the
   pushed commit is actually present live (view-source or in-game). If
   absent: deploy pending or cache — say so, don't claim the fix.
6. **Deep check (catches lazy-module subpath breaks).** Start a race,
   drive ~30 s (exercises `hud.js` dynamic imports + `cameraEffects.js`),
   pause, quit to menu. On a touch device/coarse pointer, confirm touch
   controls appear (`hud.js:533` lazy import).
7. **URL variants.** `https://ensy.zip/web-ac` (no slash) redirects to
   the trailing-slash URL and boots; a bogus path
   (`/web-ac/nope`) 404s without affecting the real page.
8. **Warm-cache second load** also boots cleanly (no stale-module
   mismatch from step 2's cache state).

If boot hangs on the loading screen: check console for a module 404
first (path/case/untracked file), then whether the deploy for that SHA
actually finished, then hard-refresh — in that order.
