# Reviewer 12/15 — Other circuits (Spa, Brands Hatch Indy) + scenery/environment/weather

## Mirrored-layout verdict: CONFIRMED (both), FIXED in iter2
Measured on shipped spline (Catmull-Rom resample, curvature sign + = right):
- Spa: length 7,005 m ✓ but net heading **−360° (anti-clockwise)**; La Source
  L R~1,294 (no hairpin), Bruxelles L hairpin, Pouhon R, Bus Stop single L kink
  at 0.831. Real (recon/tracks/spa-*.md, gap-shipped-circuits.md): clockwise,
  La Source R hairpin, Pouhon double-L, Bus Stop R-L at 0.956.
- Brands Indy: 1,944 m, net **−360°**; Paddock Hill L, Druids L, Clearways L.
  Real: clockwise, Paddock R, Druids R hairpin, Graham L, Surtees L,
  Clearways/Clark R-R.
- Monza net +360° (reviewer 11's area, untouched here).

Fix (src/data/tracks.js, Spa+Brands sections only, via apply-geometry.mjs):
original re-pinned geometry, measured after: Spa 7,005 m net +360°, sequence
La Source R38 → Eau Rouge L kink → Raidillon R227 → Kemmel → Les Combes
R143/L48/Malmedy R51 → Bruxelles R83 → Pouhon L159 → Fagnes R186/L107 →
Campus R119 → Blanchimont L218 → Bus Stop R84/L33/R62 at 0.921; width 14→12 m.
Brands 1,929 m (AC length) net +360°: Paddock R167 → Druids R49 → Graham L42 →
Surtees L159 → Clearways R92 → Clark R214 (split, Cooper Straight named).
Still flat (no spline y): Spa 102 m relief / Brands plunge absent — structural,
needs track.js y support (all circuits), not done here.

## Iterations
- iter1: baseline drive (UI Quick Race → Spa Heavy Fog 08:00 → Go; API restarts
  Spa clear / Brands clear+skid / Brands rain-night). Screenshots iter1-*.png.
- iter2: geometry + kerb/sausage palette + scenery profile fixes, re-drive.
- iter3: verify + weather/time/headlight checks, final screenshots.

## Ranked mismatches (iter1 vs recon)
1. Spa+Brands mirrored (above) — BLOCKER for circuit identity.
2. Weather/time wiring: select UI offers 7 AC presets + Rain and 08:00–18:00
   clock, environment.js implements exact presets/clock interpolation, but
   select.start() doesn't pass timeClock/weatherPreset and
   game._normalizeConfig drops them — exact presets collapse to coarse
   fog/clear/overcast/rain, clock collapses to dawn/noon/dusk (FIDELITY #19).
   Claimed by reviewer 4 (race-setup) — verify landed, don't duplicate.
3. Duplicate pit buildings: track.js pit lane+building right side, scenery.js
   pit building preferred left (-1) + main stand on pit-lane side
   (gap-shipped §0). Fix: scenery pit preferred +1.
4. Sausage kerbs at Spa/Brands (recon: none; Spa buttons, Brands narrow kerbs);
   Spa kerb hex #c1272d/#f2c230 vs recon #C8102E/#FFD200.
5. Scenery density vs recon: Spa houses 0.22/floodlights/blimp/Kemmel bridge
   (unverified) in Ardennes forest; Brands houses 0.3, flood 0.5, main stand
   58 m + blimp for a small club circuit (4 small stands, grass banks).
   Spa stands missing Raidillon/Les Combes/Pouhon clusters.
6. Elevation/camber absent everywhere (structural, above).
7. Headlights: on at dusk/night/rain/fog (game.js coarse cfg) — verify visual
   pools in rain-night shot; AC vanilla headlights weak/visual, CSP/ACC bar
   is pools + wet specular.

## Fixes applied
(TBD per iteration, with file list)

## Verification
(TBD: screenshot list, env dumps, measured spline table, errors)
