# Round2 T3-A2 — Dial faces + LCD legibility

Scope: `src/world/cockpit.js` dial-face generation + LCD draw only.
Before: plain face discs + tick boxes (dark ticks on dark face for
road/drift — invisible), no numbers, no redline arc, fixed-width red
needle, plain dark hub. Road LCD bottom row drawn at y=356 on a
~298px-tall canvas — fuel/clock/lamps clipped off-screen entirely.

## Dial faces (original canvas artwork, 256² per dial)
- `dialSpec(kind, opts)` + `dialFaceTexture(spec)`: radial-shaded face,
  outer ring, major/minor ticks (red inside danger zone), numerals,
  unit/label, redline arc `#c8102e` under the ticks. 270° sweep, zero
  lower-left, matching `needleAngle()`. `MeshBasicMaterial`
  toneMapped:false (backlit), anisotropy 8, bezel torus over face edge.
- Tach: full-scale = ceil(redline×1.15/1000)×1000, numerals 0..max in
  RPM x1000, minor ticks every 500, red arc + red numerals from
  redline to max. Needle now reads rpm/tachMax, so it enters the arc
  exactly at redline (was rpm/redline = full sweep at redline).
- Speedo: full-scale = ceil(topSpeed×1.15/20)×20, labels every 40
  (20 if max ≤240), minor ticks at half-step, km/h unit. Needle reads
  speed/speedMax. Applies road twin dial, drift small speedo.
- Aux gauges: label + end letters + danger arc at the bad end —
  classic OIL P (0–8, low-red), WATER/OIL T (C–H, high-red), FUEL
  (E–1/2–F, low-red); road FUEL E–F, TEMP C–H; drift pod WATER,
  BOOST 0–2, OIL P.
- Per class: classic warm-black face, cream numerals, white needle,
  chrome bezel (recon §5); road/drift dark face `#101214`, white
  numerals, orange `#ff6a00` needle, dark bezel (recon §2). GT3 TFT
  and formula wheel LCD have no analogue dials (unchanged layout).
- Needle/hub: width scales with dial radius, tapered tip segment,
  dark counterweight tail; hub = chrome ring + dark cap + needle-
  colour centre dot (was one dark disc).
- No-canvas fallback (node): tick boxes now cream/red contrasting
  (were dialDark on dialDark), sized by radius.

## LCD legibility (all classes)
- Backing store 512→1024 wide, drawn in 512 logical units via
  ctx.setTransform — same layouts, 2× sharper text; anisotropy 8.
- Field labels: 0.52→0.58 of value size, min 17px, weight 700,
  brighter `#aeb9c2`. Unlit RPM-bar segments alpha 0.10→0.17.
- Road: layout refit to H≈298 — gear 96px, SPEED row, FUEL+bar /
  CLOCK-or-DELTA / COOLANT row all on-canvas (previously clipped);
  warning lamps moved to a top row clear of gear numeral and fuel bar.
- GT3 TFT: bottom row respaced (BB 392→362, OIL/WTR 28px) — BB value
  and OIL/WTR value previously overlapped.
- Classic timing tag: gear 64→76px, speed 52→60, delta 40→44,
  labels brighter/bolder. Formula wheel LCD + drift layouts already
  fit their canvases; they gain the 2× backing + label treatment.

## Verification
- `node --check src/world/cockpit.js` OK.
- Node probe (vendor three, no canvas → fallback path): all 5 classes
  build + update at redline — road 223 meshes/0 LEDs, gt3 162/12,
  formula 138/15, classic 198/1, drift 252/1.
- After-shot: attempted via harness (`drive2.mjs round2dials road
  classic`), browser flock busy for the full 280 s timeout — no shot
  taken, not re-queued. Dial orientation rests on the UV/sweep maths
  above; first teammate in the browser should eyeball road+classic.

## Gaps / notes
- Aux needles: only needles.aux is driven (classic oil-P, road fuel,
  drift boost); other aux dials are static at zero — pre-existing,
  wiring them needs state fields (water/oil) in update(), left alone.
- Small aux dials (r=0.034 road) numerals/labels will be tiny at eye
  distance; ticks + end letters + red arc carry the read.
- Classic face changed cream→warm black per recon §5 (cream ticks,
  white needle); `M.dialFace` cream material now only the no-canvas
  fallback face.
- LCD still Arial; a condensed/segment font would need a bundled
  asset. Delta/clock on road share one slot (delta wins when present).
