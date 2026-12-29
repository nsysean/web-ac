# Asset credits & licences

All third-party assets are CC0 (public domain) or MIT-licensed, stored locally under `assets/` so the game needs no build step or network fetch at runtime.

## HDRIs (Poly Haven, CC0)

Downloaded as 2k `.hdr` via <https://polyhaven.com/a/…>:

| File | Poly Haven asset | Licence |
|---|---|---|
| `sky/day.hdr` | kloppenheim_02_puresky | CC0 |
| `sky/sunset.hdr` | belfast_sunset_puresky | CC0 |
| `sky/night.hdr` | rogland_clear_night | CC0 |
| `sky/overcast.hdr` | kloofendal_overcast_puresky | CC0 |

## PBR textures (Poly Haven, CC0)

Downloaded as JPG (Diffuse / nor_gl / arm), downscaled to 1024×1024:

| Set | Poly Haven asset | Licence |
|---|---|---|
| `tex/grass_*.jpg` | leafy_grass | CC0 |
| `tex/asphalt_*.jpg` | asphalt_track | CC0 |
| `tex/gravel_*.jpg` | gravel_floor | CC0 |

## Car model

- `models/ferrari.glb` — from the Three.js examples (`mrdoob/three.js` r188, `examples/models/gltf/ferrari.glb`), MIT licensed. Rendered as an original in-game model; no Assetto Corsa assets are used.

## Loaders / decoders

Vendored from Three.js r188 (`examples/jsm`, MIT):

- `vendor/loaders/GLTFLoader.js`, `DRACOLoader.js`, `HDRLoader.js`, `RGBELoader.js`
- `vendor/utils/BufferGeometryUtils.js`, `SkeletonUtils.js`
- `vendor/draco/draco_decoder.js`, `draco_decoder.wasm`, `draco_wasm_wrapper.js` (Google Draco, Apache-2.0)

Three.js itself (`vendor/three.module.js`, `vendor/three.core.js`) is MIT licensed.
