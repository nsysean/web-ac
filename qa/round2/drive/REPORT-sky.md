# T10-A4 — Sky/clouds + low-tier scenery density

Scope claimed/edited: `src/world/environment.js` sky/cloud/star sections only,
`src/world/scenery.js` ONE low-tier density constant (`qualityScale` low
0.12 → 0.16, commented in-file), this report. No git. No browser shot
(subagent + flock/RAM discipline) — verified by Node probes below; a drive
screenshot at Monza noon-clear (pre-HDRI), lightClouds, and night is still
owed by whoever holds the browser next.

## Diagnosis (STATUS 09:45: "grey procedural sky before lazy HDRI lands")

1. Sun/moon was a sprite 120–165 m wide at 820 m (~8–11° across) with a
   0.34-radius core — a big pale/grey disc washing out the dome.
2. Sky shader was a 2-stop horizon→zenith mix; with weather grey-out at
   100% on the zenith, most of the visible dome was horizon grey.
3. Clouds were uniform grey Lambert puffs (0x59626e darkening + horizon
   mix), no shader cloud deck, no ground cloud shadows at any tier.
4. HDRI arrival popped: dome + disc hard-hidden the frame the lazy
   5–7 MB HDR landed.
5. `isNightLike()` required `el < 20 && sunI < 0.6`; night/midnight presets
   sit at el 38/46, so it was never true — cloud colour, disc, env
   intensity and (new) cloud shadows treated midnight as day.
6. Low scenery `qualityScale 0.12` read sparse (Monza Grande shot).

## Changes — environment.js

- **Procedural sky shader** (pre-HDRI / offline fallback): saturated
  3-stop gradient (horizon→mid→zenith), horizon haze band, crisp shader
  sun/moon disc (~1.1° radius) + tight halo (pow 700/90/7, no broad grey
  wash), fbm cloud deck (3-octave value noise on a projected plane,
  coverage from weather preset, horizon fade, sun forward-scattering,
  darker bases, slow drift). Zenith grey-out cut to 55% of weather grey.
- **Sun sprite** demoted to halo only: core 0.34→0.16, halo tighter,
  scale ×0.42 (noon 120→50 m), opacity ×0.6. No more grey disc.
- **HDRI crossfade**: dome/disc fade out over ~1.2 s when the lazy HDRI
  lands (and back in if a later preset's HDRI is still loading); HDRI
  already cached at construction starts faded (no menu-sky flash);
  `set(..., {instant:true})` snaps.
- **Cloud puffs**: counts up (low 55→70, med 95→110, high 140→160;
  80 tris each), per-instance tint, near-white daylight colour
  (0x707a87 storm darkening, horizon mix 0.22→0.10), softer pre-HDRI
  (×0.62, shader deck carries coverage) / full over HDRI.
- **Fake cloud shadows**: instanced soft-alpha ground quads (2 tris each;
  low 16 / med 24 / high 32), every ~3rd puff, displaced away from the
  sun by height/tan(el) capped at 260 m, same wind drift, 900 m wrap box
  around focus, y = focus.y + 0.08, renderOrder 2, depthWrite off.
  Opacity = 0.20 × coverage × √shadowI × sun-up; night/dawn/dusk ≈ off.
  On low (no shadow map) this is the only cloud-ground cue.
- **Night stars**: shader points, per-star size (bright-few/dim-many) +
  phase twinkle + horizon fade + warm/cool mix, ~35% pulled onto a
  Milky-Way band; counts low 300→450, med 550→850, high 900→1400.
  Still preset-gated (cloud/fog kill them) and visible over night HDRI.
- **`isNightLike()`** fixed to `sunI < 0.6` (moonlight presets only).

## Changes — scenery.js (claimed constant only)

`qualityScale` low/potato 0.12 → 0.16 (+33% scatter counts). Low-detail
GEO (`qScale < 0.5`), no-shadow and stand-keep thresholds untouched, so
this is density only, not a tier redefinition. Menu backdrop also builds
at low and gets the same lift.

## Measured tri counts (Node probe, `buildScenery` + `Environment`, excl. grass*)

Scenery, before → after (low only changed; med/high identical):

| circuit | low before | low after | medium | high |
|---|---|---|---|---|
| Monza | 105,160 | **113,084 (+7.5%)** | 208,180 | 738,776 |
| Spa | 117,452 | **127,896 (+8.9%)** | 239,940 | 781,560 |
| Brands Indy | 62,434 | **68,764 (+10.1%)** | 137,662 | 464,868 |
| Silverstone | 86,112 | **91,560 (+6.3%)** | 187,670 | 583,154 |

Monza low instances 2,399→2,672 (trees 106→141, bushes 37→49, tufts
56→75, treeline 41→52, crowd 558→617); still 46% under medium tris.
*Grass builds 0 in Node (no DOM) — browser grass is quality-gated
separately and unchanged.

Environment group tris (sky dome + puffs + shadow quads; stars/rain are
points/lines): low noon-clear 1,442→1,526; low sunset-lightClouds
3,362→4,102; low noon-heavyClouds 5,282→6,514; high heavyClouds
11,922→13,586. Negligible vs scenery.

## Probe verification (Node, three via loader shim)

- `node --check` environment.js + scenery.js: OK.
- Pre-HDRI: fade 0, dome visible, uOpacity 1, cloudAmt 0.55
  (lightClouds), cloud shadows 10 quads @ opacity 0.097 (low).
- Simulated HDRI landing: fade →1 in 80×1/60 s steps, dome+disc hidden,
  puff opacity back to full 0.78; simulated unload fades back to 0.
- Night/midnight clear: nightLike true, stars visible @1.0, cloud
  shadows off, moon disc scale 26/24, envI 0.35 (was day-treated).
- Dusk stars 0.30, dawn 0.12; noon storm shadows 16 @0.04 (broad faint),
  noon clear 2 @0.02; dispose OK.
- `node --test tests/*.test.js`: one failure in smoke.test.js —
  `track nurburgring-gp: segment 242 only 2.1 m` — tracks data, another
  team's in-flight area; tests import only pure modules (no
  environment/scenery), so this change cannot cause it. Not chased
  (out of scope).

## Risks / owed verification

- GLSL not compiled in a real browser yet (sky fbm + star points).
  Both follow existing in-file patterns (`colorspace_fragment`, declared
  `color` attribute); first drive should check console for shader errors
  and grab noon-clear / lightClouds / night shots.
- Sky dome is now `transparent:true` for the crossfade — check god-rays/
  postfx interaction at sunset and that the dome doesn't sort over
  transparent trackside items (renderOrder −10, depthWrite off).
- Cloud-shadow quads sit at focus height +0.08 m: on elevated sections
  (Spa) patches may clip/float at the edges; soft alpha should hide it,
  verify in the Spa shot.
- fbm sky is fullscreen fragment work pre-HDRI only; on SwiftShader it
  may cost a few fps until the HDRI lands — acceptable, it replaces a
  grey void, and low pixelRatio caps already apply.
