# Round2 T3-A3 — Formula cockpit (halo / mirrors / LCD / headrest)

Scope: `src/world/cockpit.js` formula-guarded sections only (classic 312T,
road, GT3, drift geometry untouched — parallel owners were editing those
sections concurrently; every change below is behind `isFormula` or in the
formula-only branch). No git.
Refs: `qa/reviewers/cockpit/REPORT.md` iter7, `recon/cars/cockpit-dash-deep.md`
§4 (formula %screen), `recon/cars/formula-classic-drift-specs.md` §68
(SF15-T is pre-halo; halo = modern-formula template, kept but slimmed).
Shot: `qa/round2/cockpit/formula-grid.png` (one harness shot, SF15-T,
Monza practice, quality=medium, cockpit cam, fov 56, 139 meshes, 15 LEDs,
errors [] warnings []). `node --check src/world/cockpit.js` OK.

## Changes

1. **Halo strut/arcs** — iter7: r0.026–0.027 fat red diagonals across the
   upper frame, junction (0,1.20,-0.62). Now strut r0.016 from
   (0,0.80,-1.18) to junction (0,1.26,-0.78); arcs r0.018 via
   (±0.40,1.33,-0.62) → (±0.63,1.34,-0.16) → (±0.63,1.30,0.40) →
   (±0.42,1.12,0.72), rear bar r0.017. Strut stays x=50% (recon y8–45%);
   arcs hug the top corners. Marshalling pod shrunk 0.11→0.075 m wide and
   reseated on the new strut line (0,1.14,-0.88), flag dots r0.011→0.0085
   at (±0.024,1.145,-0.862).
2. **Both mirrors** — iter7 centres ~18/82% x vs recon 4,42,8,7 / 88,42,8,7,
   and housing/glass were authored depth-long in z (0.055 x × 0.13 z), so
   they read edge-on/near-invisible. Formula branch now: centre
   (±0.82,1.08,-0.72) on thin cockpit-edge stalks (r0.009 from
   (±0.60,0.99,-0.66)), housing 0.16×0.085×0.05 (width along x), glass
   0.135×0.065 facing the driver at z+0.028, cap stripe on top.
   Shot-measured: R ≈ x80–87.5%, y41–48% (≈recon 88,42,8,7); L ≈ x10–18%,
   y38–45% (lower half behind the RELATIVE/STANDINGS HUD panels).
   Centre-x 8/92% is not reachable at this eye without x>1.0 m stalks.
3. **In-wheel LCD** — 0.150×0.105 @ z0.040 → 0.168×0.110 @ (0,0.008,0.034)
   (recon 43,60,14,13; iter7 read ~9% wide and floated proud of the
   buttons). Formula button columns moved x±0.112→±0.118 to clear the
   wider bezel. Shot: LCD fills the plate between button columns,
   gear/speed/ERS legible, rotaries clear below.
4. **Headrest / surround** — formula seat no longer shares the narrow
   0.31 m integrated headrest: U-shaped surround, 0.44×0.26 back pad +
   side ears (0.08×0.24×0.30 at x±0.24), ~0.56 m total, behind the eye
   plane (SF15-T moulded-pad proportions; not visible in cockpit shot,
   code-only). Visible surround: cockpit side padding raised/lengthened
   0.05×0.16×0.85 @ (±0.575,0.80,0.18) → 0.06×0.20×1.00 @
   (±0.56,0.84,0.10); front-top corner projects ≈x81%,y58% (recon sides/
   headrest y55–100%, x<18%/>82%). Shot: carbon cheeks frame both lower
   corners.

## Gaps / not done

- Halo still reads as prominent red diagonals (body-colour, thick by
  design); further slimming would misrepresent a real halo tube. SF15-T
  purists would delete it entirely (pre-2018 car) — coordinator call.
- Mirror centre-x ~15/85% vs recon 8/92% (physical stalk limit above);
  left mirror partly HUD-occluded in the shot. Shared road/GT3/drift
  mirror housing is still authored depth-long in z (edge-on glass) —
  left for those owners, same fix applies.
- Wheel itself still ~20% screen wide vs recon 44% (wheel/eye framing is
  another owner's lever; a parallel wheelY change 0.84→0.75 landed during
  this task and lowered the wheel/LCD in the shot).
- Headrest surround unverified visually (behind eye; one-shot limit, no
  look-back/external shot taken). Red oval intruding bottom-left of the
  shot appears to be GLB shell bodywork/mirror, not authored cockpit —
  not investigated (out of scope).
- Classic 312T mirror/headrest proportions deliberately untouched
  (separate owner); iter7 classic bullet mirrors remain oversized
  lollipops at ~18/82% vs recon 6,38,7,7 / 87,38,7,7.
