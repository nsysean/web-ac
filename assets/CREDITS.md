# Asset credits & licences

All third-party assets are CC0 (public domain), MIT-licensed, or CC BY 4.0, stored locally under `assets/` so the game needs no build step or network fetch at runtime.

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

## Car models

- `cars/ferrari-458.glb` — from the Three.js examples (`mrdoob/three.js` r188, `examples/models/gltf/ferrari.glb`), MIT licensed. Rendered as an original in-game model; no Assetto Corsa assets are used.
- Bundled `cars/*.glb` models sourced from [pedrosoandre/carros](https://github.com/pedrosoandre/carros) (`assets/` directory). The repository's code and metadata are MIT-licensed and the 3D models are normalized web GLB conversions of Sketchfab works released under **CC BY 4.0** (Creative Commons Attribution 4.0, <https://creativecommons.org/licenses/by/4.0/>); attribution for each author/work is listed below and in the upstream [`CREDITS.md`](https://github.com/pedrosoandre/carros/blob/main/CREDITS.md). Local filenames and mappings are recorded in `cars/manifest.json`.

### Added / upgraded in Round 5 (`pedrosoandre/carros`)

All source files come from `pedrosoandre/carros/assets/` and are licensed CC BY 4.0 (Sketchfab "CC Attribution"). Modifications: format normalization to web GLB by the upstream library; a few local copies are renamed or hidden-node-trimmed to fit the game roster.

| Local file | `carros` source | Original work | Author | Licence |
|---|---|---|---|---|
| `cars/lotus-elise.glb` | `porsche-718-cayman.glb` | [pedrosoandre/carros](https://github.com/pedrosoandre/carros/blob/main/assets/porsche-718-cayman.glb) | See upstream `CREDITS.md` | CC BY 4.0 |
| `cars/ferrari-488-gt3.glb` | `ferrari-488.glb` | [pedrosoandre/carros](https://github.com/pedrosoandre/carros/blob/main/assets/ferrari-488.glb) | See upstream `CREDITS.md` | CC BY 4.0 |
| `cars/toyota-gt86.glb` | `toyota-86.glb` | [Fox's Rocketbunny GT86](https://sketchfab.com/3d-models/815691bbc8cd459fb0fafea2d7a02df7) | [Swiss_Fox](https://sketchfab.com/Swiss_Fox) | CC BY 4.0 |
| `cars/bmw-e30-drift.glb` | `bmw-e36-m3.glb` | [BMW E36 M3](https://sketchfab.com/3d-models/none-762b90efd3dc413cb61c3e3c8097b8ac) | [Martin Trafas](https://sketchfab.com/TinoD2) | CC BY 4.0 |
| `cars/audi-quattro.glb` | `audi-tt.glb` | [2015 Audi TT Convertible](https://sketchfab.com/3d-models/80cc29628e1b407d8e14d5ae0710f6fe) | [razor24](https://sketchfab.com/razor24) | CC BY 4.0 |
| `cars/ferrari-f40.glb` | `ferrari-f40.glb` | [Ferrari f40](https://sketchfab.com/3d-models/none-52a66c41cfcd4f999fb1b1c49bf24d70) | [Black Snow](https://sketchfab.com/BlackSnow02) | CC BY 4.0 |
| `cars/toyota-supra-mk4.glb` | `toyota-supra-mk4.glb` | [Toyota Supra mk4](https://sketchfab.com/3d-models/none-8bebdee25b774067929bb33e648533ac) | [Black Snow](https://sketchfab.com/BlackSnow02) | CC BY 4.0 |
| `cars/honda-nsx.glb` | `honda-nsx.glb` | [Honda NSX 1990](https://sketchfab.com/3d-models/1cc15628a00a4739a6b6c01128927c8d) | [Lexyc16](https://sketchfab.com/Lexyc16) | CC BY 4.0 |
| `cars/mazda-rx-7-fd.glb` | `mazda-rx-7-fd.glb` | [Mazda RX-7 FD](https://sketchfab.com/3d-models/none-d35ff630df614771b82e7b2f59035b1e) | [Lexyc16](https://sketchfab.com/Lexyc16) | CC BY 4.0 |
| `cars/nissan-silvia-s15.glb` | `nissan-silvia-s15.glb` | [Nissan Silvia S15 Custom](https://sketchfab.com/3d-models/none-2c3481e502c24d818d23a5eb2be8dac9) | [Socksthecat](https://sketchfab.com/Socksthecat) | CC BY 4.0 |
| `cars/ford-mustang-gt3.glb` | `ford-mustang-gt3.glb` | [2024 Ford Mustang GT3](https://sketchfab.com/3d-models/none-d2b7823f48f147e99e857ee825d089cc) | [kevin (ケビン)](https://sketchfab.com/sohyalebret) | CC BY 4.0 |
| `cars/aston-martin-vantage.glb` | `aston-martin-vantage.glb` | [Aston Martin Vantage Roadster](https://sketchfab.com/3d-models/dbdd5aadc1d64df289f65fc0f6da3c07) | [vecarz](https://sketchfab.com/heynic) | CC BY 4.0 |
| `cars/lamborghini-aventador-svj.glb` | `lamborghini-aventador-svj.glb` | [Lamborghini Aventador SVJ SDC (FREE)](https://sketchfab.com/3d-models/none-784e4656aca649cca55d6b18740a19b2) | [SDC PERFORMANCE™️](https://sketchfab.com/Lambo_SC04) | CC BY 4.0 |
| `cars/porsche-918-spyder.glb` | `porsche-918-spyder.glb` | [Porsche 918 Spyder 2015](https://sketchfab.com/3d-models/none-9fb9a088d0704a06ba69a8a6de100f10) | [vecarz](https://sketchfab.com/heynic) | CC BY 4.0 |
| `cars/mclaren-senna.glb` | `mclaren-senna.glb` | [McLaren Senna Free](https://sketchfab.com/3d-models/none-ea3e43a6eb004853a87fe9c58422eb96) | [Black Snow](https://sketchfab.com/BlackSnow02) | CC BY 4.0 |
| `cars/audi-r18.glb` | `audi-r18.glb` | [AUDI R18](https://sketchfab.com/3d-models/none-3a5f4938e662429b8633120aa62805a4) | [Godheim](https://sketchfab.com/Godheim) | CC BY 4.0 |
| `cars/aston-martin-f1-amr23.glb` | `aston-martin-f1-amr23.glb` | [Aston Martin F1 AMR23 2023](https://sketchfab.com/3d-models/none-f6ba825a43b146a9b669934a4e1fd529) | [Redgrund](https://sketchfab.com/redgrund) | CC BY 4.0 |
| `cars/mclaren-mcl60-f1.glb` | `mclaren-mcl60-f1.glb` | [McLaren MCL60 F1 2023](https://sketchfab.com/3d-models/none-8340e27c325345e4aa92a6a31cc34b1e) | [Redgrund](https://sketchfab.com/redgrund) | CC BY 4.0 |
| `cars/ford-gt40-mark.glb` | `ford-gt40-mark.glb` | [Ford GT40 Mark II](https://sketchfab.com/3d-models/none-16e6376958604b3d83b541ee67f4b4c9) | [vecarz](https://sketchfab.com/heynic) | CC BY 4.0 |
| `cars/mercedes-benz-190e-evo.glb` | `mercedes-benz-190e-evo.glb` | [Mercedes 190E EVO 1982 3D Model Free](https://sketchfab.com/3d-models/none-15e5576f4b724f2db357165caed3492b) | [Betier Models](https://sketchfab.com/betier) | CC BY 4.0 |
| `cars/bmw-m4-csl.glb` | `bmw-m4-csl.glb` | [BMW m4 CSL 2023](https://sketchfab.com/3d-models/none-26d05968e63b4fc28205cbb9abb0ea41) | [Black Snow](https://sketchfab.com/BlackSnow02) | CC BY 4.0 |
| `cars/chevrolet-corvette-c8.glb` | `chevrolet-corvette-c8.glb` | [2019 Chevrolet Corvette C8 Stingray](https://sketchfab.com/3d-models/none-790c40ccff6843eab0b7b4bd18421ff8) | [Hari Prasath R](https://sketchfab.com/Haris3D) | CC BY 4.0 |

## Loaders / decoders

Vendored from Three.js r188 (`examples/jsm`, MIT):

- `vendor/loaders/GLTFLoader.js`, `DRACOLoader.js`, `HDRLoader.js`, `RGBELoader.js`
- `vendor/utils/BufferGeometryUtils.js`, `SkeletonUtils.js`
- `vendor/draco/draco_decoder.js`, `draco_decoder.wasm`, `draco_wasm_wrapper.js` (Google Draco, Apache-2.0)

Three.js itself (`vendor/three.module.js`, `vendor/three.core.js`) is MIT licensed.
