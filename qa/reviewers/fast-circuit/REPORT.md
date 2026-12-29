# Reviewer 11/15 — Fast circuit (Monza) visuals while driving

Recon: `recon/tracks/monza-fast-circuit.md`, `monza-corners-deep.md`,
`gap-monza-spa-corners.md`, `gap-shipped-circuits.md`, images
`recon/images/tracks/monza-deep-*.jpg` (viewed: 01 Rettifilo aerial,
03 Roggia bridge, 04 Lesmo, 05 Ascari, 06 Parabolica historic, 09 pit straight).
Driver: `drive.mjs` — real UI clicks (Drive → Monza card → start), then
keyboard W/A/S/D pure-pursuit following the shipped racing line, screenshots
at 16 progress milestones. Claims in `qa/reviewers/CLAIMS.md` (Monza sections
of tracks.js / track.js / scenery.js; rev12 has Spa/Brands).

## Ranked mismatches (pre-drive, code+recon measured; gap-shipped §1a)

1. **Complexes turn the wrong way / radii far too open** (shipped spline
   measured in gap-shipped): Rettifilo L-R-R R41 (real R-L, R24/22),
   Curva Grande R907 effectively straight (real R~280-300), Lesmo 1/2 L-R
   wiggle R121/190 with order reversed (real R72/38 both R), Ascari R-L-R
   R40 (real L-R-L R50/90/65), Parabolica R423 at progress 0.767 with
   1,624 m pit straight (real opening R68→150, apex ~0.90, exit→Rettifilo
   1,194 m). Loop net +360° clockwise is correct; internals are not.
2. **No tricolore kerbs anywhere** — Monza signature (recon images 01/04/05:
   green/white/red exit blocks + green apron). Palette red/white only.
3. **Duplicate pit buildings on opposite sides** — track.js builds one on
   pit-lane side (right), scenery.js another preferring left (-1), main
   grandstand on pit side. Recon 09: pit building one side, Centrale stand
   opposite.
4. **Armco red/white top band** — real plain galvanised (recon 03).
   Kerb profile 0.03→0.09 m too tall (flat 0.02–0.05). Sausages at every
   tight apex incl. Lesmo/Parabolica (AC-era: Rettifilo/Roggia/Ascari only).
5. **Braking boards generic/outside-only** — real left-side runs T1
   200/150/100/50, Roggia 150/100/50 (footbridge over braking), Lesmo 1
   none (marshal-stand ref), Lesmo 2 100/50, Ascari/Parabolica 150/100/50
   (gap-monza-spa §4).
6. **Scenery density wrong for walled royal park**: houses 0.15, blimp,
   floodlights 0.35, billboards 1.05; no Lesmo stands (34 outside /
   10-bis inside), spectator bank at Curva Grande where recon says no bowl.

## Iterations

(pending browser queue — filled in as drives complete)
