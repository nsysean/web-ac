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

## Replacement reviewer update (03:30 HKT, HOLD for Sean merge)
- On arrival predecessor edits were already in tree (tracks/scenery/track),
  no iter*.png. Iter1 drive queued in one-browser flock ~35 min across two
  attempts (600s killed, 1700s timeout EXIT:124, never got lock; ~40 drive
  processes queued), third attempt killed on coordinator HOLD. No browser
  evidence yet — do not claim screenshots. Resume: drive.mjs 1/2/3.
- Offline spline re-measure (measure.mjs, closed Catmull-Rom ~4m resample,
  curvature smoothed ±6 samples): Spa 7,005m net +360°, Brands 1,929m
  net +360°, Monza 5,794m +360°. Mirror fix CONFIRMED real.
  Correction to predecessor radii (theirs were tighter than measured):
  Spa La Source R~49, Eau/Raidillon L80-94 early then R276, Kemmel straight
  .18-.26, Les Combes R235/L142 (real R55/L70, too open), Bruxelles R151
  (real ~R90), Pouhon L163 ✓, Fagnes R332/L218 (real R110/L130),
  Campus R361 (real R150), Blanchimont L289 @.82 then spurious R87 @.84,
  Bus Stop R275/L42/R112 @.90-.94 (real R-L @.956/.967, still early).
  Brands Paddock R~200, Druids R116-145 + peak R69, Graham L63 ✓,
  spurious R141 @.56 on Cooper, Surtees L193 @.62 ✓, Clearways R124,
  Clark R229. Direction sequence now correct; radii mostly too open.
- Weather wiring: reviewer4 fix LANDED in tree (select passes
  timeClock/weatherPreset, game._newScene forwards to environment.set,
  env gripFactor used in game physics, fog wetGrip=1 AC-correct).
  Remaining: game.js headlightsOn still coarse cfg (night/dusk/rain/fog)
  ignoring environment.headlightsNeeded — e.g. clear 18:00 (sun el ~11°,
  env needs lights) via API noon/clear leaves spots off. Planned iter2 fix
  (claim first): headlightsOn = environment?.headlightsNeeded ?? coarse.
  carMesh spots are real: 2x SpotLight intensity 260, lens emissive 3.0.
- Pit buildings: scenery pit now +1 (pit-lane side, main stand opposite ✓)
  but track.js still builds its own 96m pit building same side at ds10
  lat pitLat1+9.5 vs scenery ds26 barrier+9 — overlapping duplicates,
  needs dedup (shared w/ rev11) + screenshot to judge.
- Kerb/sausage + scenery profile edits present in tree (Spa #C8102E/#FFD200
  no sausages, Brands red/white no sausages; Spa houses .22->.05 flood
  .3->.15 blimp off + Raidillon/Les Combes/Pouhon stands, Kemmel bridge
  removed; Brands houses .3->.05 flood .5->.1 mainStand 58->44 blimp off,
  Paddock bridge removed) — all UNVERIFIED in browser.
- Recon viewed: spa-deep-01 (red/yellow runoff), brands Paddock
  (red/white kerb, gravel, banks, close Armco), ACC night headlights
  (pools + wet specular bar).

## Round 2 (03:40–05:50 HKT, merged tree 232adf7+)
- Claim appended CLAIMS.md 03:42. Sean merge diff checked: HDRI/PBR/grass/
  wet/postfx + environment/scenery/track/carMesh changes; Spa/Brands
  geometry, kerb palettes, scenery profiles from round 1 intact.
- Offline re-measure (measure.mjs): Spa 7,005m net +360°, Brands 1,929m
  net +360° (mirror fix holds on merged tree; radii still too open,
  Bus Stop early, flat — as before). Recon re-viewed: spa-deep-01
  red/yellow runoff, brands Paddock red/white kerb + banks/Armco.
- FIX 1 headlights (src/core/game.js _buildRace): headlightsOn now =
  environment.headlightsNeeded (exact clock sun-el + preset rain/fog,
  set in _newScene before entries spawn), coarse cfg only as fallback
  if environment failed. Fixes clear 18:00 / heavy-fog lamps-off.
- FIX 2 pit dedup (src/world/track.js): removed track.js pit building
  (call + buildPitBuilding fn + tex.pitBuilding texture, -39 lines);
  scenery.js profile pit complex (garages/kit, pit-lane side +1) is
  now the single pit building. Rev11 also claimed pit dedup; their
  track.js edits had not landed when this was applied — no overlap
  in tree, coordinator to note.
- drive.mjs shortened (dropped spa-clear variant, 5s settles).
- Tests: node --test tests/*.test.js 51/51 pass. node --check OK.
- SCREENSHOTS STILL BLOCKED: 4 drive attempts queued on the one-browser
  flock (iter1 25m timeout EXIT:124; iter2 harness 30m lock timeout;
  iter2b killed by runtime restart; iter2c queued ~60m then killed to
  finalize). Lock is poll-race (no FIFO) + RAM gate; sessions ran
  10–17m each, ~27 drives queued. No iter*.png produced — visual
  verification of fog/dusk/rain-night/skid/pit still outstanding.
  Resume: `node qa/reviewers/circuits-env/drive.mjs 2` (UI Spa heavy
  fog 08:00, Brands clear+skid, Brands clear 18:00 headlight check,
  Brands rain-night) when queue drains; dumps include env preset/
  clock/fog/grip/headlightsNeeded vs headlightsOn/spot intensity.
