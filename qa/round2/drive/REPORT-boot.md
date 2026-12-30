# T10-A5 — Boot payload audit (to menu)

Method: static analysis only (`boot-audit.mjs`, same dir; rerun:
`node qa/round2/drive/boot-audit.mjs`). No browser harness — box had
~0.5 GiB RAM available, other round2 agents active. Wire bytes = gzip-9
per file (Pages gzip/brotli ballpark). Code totals drifted ±30 KiB
between runs (concurrent edits); asset numbers are exact.

## Headline: preload was 88% of blocking boot bytes — now deferred

`src/main.js` awaited `preloadAssets()` before constructing `Game`, so the
menu waited for sky + 9 PBR textures + GLB + Draco even though every
consumer has a procedural fallback. One-line fix applied (claimed file):

```diff
-      await preloadAssets((frac, label) => {
+      preloadAssets((frac, label) => { // lazy: menu first, assets stream in behind it …
```

| To interactive menu | Requests | Raw | Wire (gzip-9) | Transfer-only @10 Mbps | @50 Mbps |
|---|---|---|---|---|---|
| Before (preload awaited) | 64 | 13.34 MiB | 8.17 MiB | 6.85 s | 1.37 s |
| After (preload background) | 51 | 4.10 MiB | 1.01 MiB | 0.85 s | 0.17 s |
| Background after menu | +13 | 9.24 MiB | 7.16 MiB | — | — |

Transfer-only excludes RTT, JS parse, HDR/GLB decode — all of which also
left the critical path. `node --check src/main.js` OK; audit rerun confirms
`preloadAssets awaited: false`.

Why it's safe:
- `preloadAssets()` never rejects (each job catches; progress callback is
  wrapped), so dropping `await` can't produce an unhandled rejection. The
  progress callback may write to the detached `#boot .sub` after removal —
  harmless.
- Menu sky: `environment.js` already lazy-swaps — procedural fallback now,
  `ensureHDRI('sunset')` swaps the real HDRI in when it lands.
- Menu car is `CARS[1]` (BMW M3), procedural anyway; the GLB only serves
  the Ferrari 458. Menu track uses PBR sets only if cached
  (`track.js safeTextureSet`), else procedural canvas textures.
- Tradeoff: first-menu backdrop track textures are procedural until the
  player returns to menu (scene rebuild picks up PBR); a race started
  within the first seconds on a slow link may also build procedural
  track/car. Everything self-heals on next scene build.
- Follow-up (not my files): gate race build on the existing
  `preloadAssets()` promise in `game.js` (it's deduped/cached), or split
  `assetLoader` jobs so only sunset is awaited. Either removes the
  fast-click procedural-race case.

## What's in the 51 blocking requests

index.html + `src/ui/ui.css` + 49 JS modules (main.js → dynamic
`core/game.js` + `world/assetLoader.js` → 35 modules at depth 2 → 11 at
depth 3). No unresolved/bare specifiers; `three` resolves via importmap.
Already lazy and *not* counted: `cameraEffects.js` (fire-and-forget in
CameraRig ctor), HUD children `minimap/apps/deltaBar.js` (~208 KiB raw,
variable-path dynamic import at HUD mount), `touchControls.js`
(coarse pointers), `physics/setup.js` (setup screen). No webfonts, no
audio files, no `fetch()` in boot path; favicon is a data URI.

Largest boot files (raw / wire):

| File | Raw | Wire | Kind |
|---|---|---|---|
| assets/sky/sunset.hdr | 4456 KiB | 2702 KiB | asset (now background) |
| assets/models/ferrari.glb | 1642 KiB | 1507 KiB | asset (now background) |
| vendor/three.core.js | 1466 KiB | 290 KiB | code |
| vendor/three.module.js | 659 KiB | 131 KiB | code |
| assets/tex/gravel_nor.jpg | 573 KiB | 573 KiB | asset (now background) |
| assets/tex/grass_nor.jpg | 532 KiB | 532 KiB | asset (now background) |
| assets/tex/gravel_diff.jpg | 481 KiB | 481 KiB | asset (now background) |
| assets/tex/grass_diff.jpg | 393 KiB | 393 KiB | asset (now background) |
| assets/tex/gravel_arm.jpg | 283 KiB | 283 KiB | asset (now background) |
| vendor/draco/draco_decoder.wasm | 279 KiB | 86 KiB | asset (now background) |

Remaining preload: grass_arm 273, asphalt_diff 245, asphalt_nor 176,
asphalt_arm 65, draco_wasm_wrapper.js 57 KiB raw. Largest app modules:
GLTFLoader 117, carMeshParts 117, game.js ~97, select.js ~95 KiB raw.

## HDRI laziness — verified ✅

`preloadAssets()` queues only `ensureHDRI('sunset')` (menu dusk sky).
day (5.56 MB) / night (6.84 MB) / overcast (4.34 MB) = 15.96 MiB raw /
12.05 MiB wire load on demand via `ensureHDRI()` when a race picks them
(`environment._buildEnvMap`, deduped, procedural fallback meanwhile).
Audit script asserts this against `assetLoader.js` source. The old
all-four preload (~29.7 MB boot, per assetLoader comment) is gone.

## Relative paths — verified ✅

Zero absolute-path refs (`href="/`, `src="/`, `from '/`, `import('/`,
`fetch('/`, `url(/`) across index.html + all 49 boot modules. index.html
refs are `./…`, importmap `"three": "./vendor/three.module.js"`, module
imports relative. Caveat: `assetLoader.js` asset URLs (`assets/sky/…`,
`vendor/draco/`) are page-relative, not module-relative — correct for
subpath deploys (`/web-ac/`) as long as index.html sits at the deploy
root, which it does; they'd break if the page were served from a nested
path. No change needed.

## Recommendations (not applied — outside claimed files)

1. **modulepreload the depth-1/2 graph** (index.html): only main.js +
   three.module/core are preloaded, so ~46 modules are discovered in a
   3-level waterfall after main.js executes. Preloading `core/game.js`
   and the big depth-2 modules (or bundling) cuts RTT rounds on cold
   load; HTTP/2 multiplexing already softens this.
2. **Gate race start on `preloadAssets()`** (game.js) — see tradeoff above.
3. **Shrink sunset.hdr** (4.46 MiB, biggest single file): a 1k/2k
   downscale or `.exr`/KTX2 sky would cut background bytes ~4×; menu
   backdrop doesn't need full res. Same for `*_nor.jpg` (1.1 MiB for two
   normal maps — could halve resolution).
4. **Ferrari GLB + Draco** (1.64 MiB + 0.34 MiB) only serve one car;
   loading them on first 458 selection instead of every boot would save
   ~1.7 MiB wire for players who never pick it. Needs an `ensureCarModel()`
   split in assetLoader.
5. three.core+module = 421 KiB wire is the floor for code; a bundle +
   minify pass over `src/` (~1.9 MiB raw app code) is the next lever if
   code bytes ever dominate again — they don't now (1.01 MiB wire total).
