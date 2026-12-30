# Round2 T3-A4 — GT3 cockpit (dash/TFT, centre mirror, yoke, LEDs, cage)

Scope honoured: edited only GT3-conditional sections of
`src/world/cockpit.js` (dash/TFT, rear-cam, cage/A-pillar, centre mirror,
yoke/plate, LED strip) + this report + one harness shot. No git.
Recon: `recon/cars/cockpit-dash-deep.md` §3/§9; prior:
`qa/reviewers/cockpit/REPORT.md` iter7 (GT3 centre y~58%, mirror oversized
top-right, GLB pale slab).
Projection basis: eye (-0.35,1.14,0.50), vFOV 56, pitch ~4°, 16:9.

## Changes (projected %screen, old -> new vs recon)

| Item | Recon box | Old | New | Edit |
|---|---|---|---|---|
| TFT | 38,52,24,17 (c50,60) | c50,53 14.2x14.7 | c50,59 19.1x18.5 | disp 0.36x0.21@(y1.00,z-0.84) -> 0.44x0.24@(0.94,-0.72) |
| Yoke | 30,58,40,38 (c50,77) | c50,62 19.6x26 | c50,69 24.8x32.3 | wheelR GT3 0.175->0.20 (formula unchanged), wheelY 0.93->0.88, mount z-0.55->-0.46, grip scaleY 0.88->0.82, plate 0.25x0.155->0.29x0.17, controls x±0.098->±0.115, rotaries ±0.082->±0.095 |
| Centre mirror | 41,4,18,7 (c50,7) | c71,25 21.8x9.1 | c63,20 16.2x6.7 | 0.36x0.085@(0,1.315,-0.375) -> 0.30x0.070@(-0.10,1.38,-0.48), stalk follows; non-GT3 values unchanged |
| Rear-cam monitor | 44,40,12,8 (c50,44) | c64,41 9.3x9.0 | c61,43 10.9x9.7 | 0.24x0.13@(0.02,1.17) -> 0.28x0.14@(-0.08,1.14), glass scaled |
| LED strip | 12 G>Y>R, top edge of dash/TFT (§3) | span 11.8%screen, r9.5mm, above TFT | span 15.6%, r11.5mm, sits on new TFT top edge | span 0.30->0.36, ly h/2+0.038->+0.034; formula 15-LED span/radius unchanged |
| Cage / A-pillar | pillars x~8/92, dash top y~50 | tube r26mm, 2nd bar r20, pad r40, dash bar r23 | r21 / r16 / r28 / r19 (GT3 only; drift/road unchanged) | pr + secondary + padding + dash-bar radii GT3-conditional |

Deliberately not literal recon boxes for yoke/TFT width: 40%/24% at the
iter7 eye (z0.50) needs a 0.79m yoke / 0.61m TFT. New sizes are the largest
plausible DDU/yoke; remaining shortfall is eye distance, not part scale.

## Verification

- `node --check src/world/cockpit.js` — OK.
- One harness shot: `qa/round2/cockpit/gt3-grid.png` (bmw-z4-gt3, Monza
  practice, quality forced medium per iter5/6 finding, C-cycle to cockpit).
  Probe: mode=cockpit, fov=56, meshes=164, leds=12, eye (-0.35,1.14,0.5);
  errors [], warnings [].
- Viewed vs iter7-gt3-grid: TFT now large/readable (gear, SPEED) centred
  ~50,59; 12-LED strip clearly visible on TFT top edge; yoke wider/lower,
  button plate + rotaries readable, grips at 9/3; centre mirror smaller,
  higher, less top-right; rear-cam monitor centred above dash; A-pillar /
  cage padding visibly thinner. Switch panel right of TFT unobscured.

## Remaining gaps

1. GLB shell pale dash slab still spans mid-frame (~y32-45) behind/above
   our flock slab — carMesh/GLB, outside cockpit.js GT3 sections.
2. Centre mirror still c~63,20 vs recon c50,7: car-centre mirror from an
   LHD eye projects right, and y7 needs mirror above the 1.44 header at
   this eye/pitch. Driver-offset panoramic is the plausible compromise.
3. Yoke/TFT width still under recon boxes (see above); closing it needs
   eye/seat move (cameras.js, shared) rather than part inflation.
4. A-pillar top still inboard (x~31 projected) vs recon x8 — pillar top
   z-0.30 is close to eye plane; thinning done, position is body geometry.
5. LEDs dim at idle (emissive 0.04 until rpm band) — by design; strip
   placement/size verified, lit-state not shot (grid, 1200rpm).
