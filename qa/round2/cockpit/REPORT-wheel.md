# Round2 T3-A1 — cockpit wheel/dash proportions

Scope: `src/world/cockpit.js` wheel/dash placement only + this report + shots.
No git. Recon: `recon/cars/cockpit-dash-deep.md` %screen boxes (56°v FOV);
before state: `qa/reviewers/cockpit/REPORT.md` iter7 (wheel centres
y~58–66% vs recon 71–77%).

## Changes (cockpit.js)

Wheel centres lowered ~0.08–0.10 m per class (`wheelY`; column, shroud and
stalks derive from it):

| class | wheelY before* | after | recon wheel centre y% | projected after y% |
|---|---|---|---|---|
| road | 0.95 | 0.85 | 74 | 72.5 (measured in page) |
| gt3 | 0.88 | 0.80 | 77 | 76.1 (measured) |
| formula | 0.84 | 0.75 | 75 | ~71.5 (calc) |
| classic | 0.90 | 0.82 | 71 | ~69.8 (calc) |
| drift | 0.95 | 0.85 | 73 | ~69.0 (calc) |

*GT3 was 0.93 at iter7; a teammate had already moved it to 0.88 and the
mount to z=-0.46 before this patch, so the total GT3 drop from iter7 is
0.13 m. Formula/classic/drift not re-shot (shots required road+GT3);
projected = eye/pitch/FOV geometry, which matched the in-page probe
exactly for road/GT3.

Dash/LCD alignment (cluster dropped with the wheel, dash top slab left
where iter7 already matched recon road dash-top y~46%):

- Road: centre LCD `disp.y` 0.99→0.93, twin dials 0.99→0.93 (same
  centreline as LCD), aux dials 0.845→0.785, accent trim strip
  0.905→0.84 so it sits between cluster rows instead of painting across
  the lowered dial faces. Binnacle follows `disp` automatically.
  Measured LCD centre y=60.7% (recon cluster centre 62).
- GT3: TFT `disp.y` 0.94→0.92 (size/z are a teammate's concurrent
  change: 0.44×0.24 at z=-0.72). Measured TFT centre y=60.3%
  (recon 60.5); 12 LEDs ride above it, gear digit fully clear of the
  yoke top bar. Column/shroud extended to reach the closer GT3 mount
  (z-0.46): column end -0.58→-0.50, shroud -0.72→-0.64 (GT3 only).
- Drift: LCD 0.95→0.90, tach 0.99→0.93, speedo 0.835→0.79 (pod gauges
  on dash top unchanged, recon pod y40–52%).
- Classic: dials untouched — centre tach already projects y~57.5%
  vs recon dial-panel centre 58%; only the wheel dropped.
- Formula: in-wheel LCD untouched (teammate's 0.168×0.110, y+0.008);
  it rides down with the wheel.
- Road/drift stalks were hard-coded at y0.90–0.95; now `wheelY`-relative.

## Eye position sanity

Eyes unchanged (owned by cameras.js sync; iter7 pulled them up/back from
the recon seat table — road 1.18/0.50 vs recon 1.10, GT3 1.14/0.50 vs
1.05, formula 1.02/0.55 vs 0.85, classic 1.08/0.50 vs 0.95, drift
1.14/0.50 vs 1.05). Lowering wheel/dash instead of raising the eye
further was the iter7 report's prescribed lever, and it lands centres
within ~1–4 points of recon without pushing the eye over the roofline.
Eye-to-wheel-centre drop after: road 0.33 m, GT3 0.34, formula 0.27,
classic 0.26, drift 0.29 — plausible against seat cushion top (~0.53)
and wheel bottoms (road/drift 0.66, GT3 ~0.65, formula ~0.60,
classic ~0.62), all clear of the console top (0.72 at x=0; wheels are
offset to driverX except formula/classic centreline, where the console
is the low carbon tub).

## Shots

One harness browser session (flock), quality forced medium (low skips
cockpit build), practice Monza, cockpit cam, grid. Session closed
cleanly; console errors [] / warnings [].

- `after-road.png` — wheel centre y=72.5%, LCD 60.7% (in-page probe,
  FOV 56, mode cockpit). Cluster + LCD readable through/above rim top,
  dash top still ~46%.
- `after-gt3.png` — yoke centre y=76.1%, TFT 60.3%, 12 LEDs.
- `before-iter7-road.png`, `before-iter7-gt3.png` — copies of the
  iter7 grid shots (the documented before state).

Provenance caveat: the browser flock queue took ~40 min; the edits were
applied while queued, so the session shot the after state (verified by
probe world coords), not a fresh before. The before shots are therefore
iter7, which predates teammates' concurrent round2 changes visible in
the after shots (GT3 TFT size/z, dial-face artwork, mirror tweaks).
Wheel/dash centre deltas vs iter7: road ~62→72.5%, GT3 ~58→76.1%.

## Verification

- `node --check src/world/cockpit.js` OK (after every patch).
- In-page probe: road mode=cockpit fov=56 leds=0; gt3 leds=12.

## Gaps

- Formula (~71.5 vs 75), classic (~69.8 vs 71), drift (~69 vs 73)
  centres are calculated, not shot; drift/formula still ~3.5–4 points
  high — another ~0.03–0.04 m drop would close it but starts crowding
  the console/thigh line; left for a visual pass.
- Road aux dials now sit low behind the rim/console edge in the grid
  shot (strip between rows reads clean, no dial crossing).
- GT3 GLB pale dash slab across mid-frame and oversized interior
  mirror remain (other sections/owners, per iter7 report).
- quality=low still builds no procedural cockpit (carMesh/game.js,
  outside this scope).
