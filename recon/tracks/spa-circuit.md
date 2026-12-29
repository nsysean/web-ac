# Spa-Francorchamps-style circuit — WEB-AC recon (R4-18)

Reference only; do not ship traced geometry/assets. Modern GP layout, Stavelot, Liège, Belgium: **7.004 km, 19 turns, clockwise, 10L/9R, width ~9–19 m (mean ~11 m; most racing surface 10–12 m), relief 101.6–102.2 m, altitude ~365–470 m, longest straight Kemmel 1,050 m Raidillon→Les Combes, sectors at ~2,327 m / 5,025 m** [1][2][3]. Opened 1921 as ~14.9–15.8 km public-road triangle Francorchamps–Malmedy–Stavelot; Raidillon cut 1939; permanent short circuit 1979; current form since 2007 Bus Stop/start rework; 2022 runoff/gravel expansion, geometry essentially unchanged [1][2][4].

## Shape in one lap
Start/finish uphill-ish short straight → tight R hairpin La Source → steep downhill to valley floor/stream bridge (Eau Rouge L kink) → violent uphill R-L(-R crest) Raidillon, blind → long slightly-uphill Kemmel straight with gentle R kink → heavy-brake Les Combes R-L at/near summit → Malmedy R → long downhill to Rivage/Bruxelles R (off-camber, tightening feel) → Speaker's/Ickx L kink downhill → Pouhon double-apex fast downhill L in forest → Fagnes/Pif-Paf L-R chicane → Campus/Stavelot R-R (valley, lowest sector) → Paul Frère fast R → long uphill run → Blanchimont very fast L-L sweeper/kink → hard brake Bus Stop R-L chicane → climb to start. Overall plan is an elongated, irregular loop: narrow waist at Eau Rouge/Kemmel in NW, big southern forest lobe Pouhon–Stavelot, fast return Blanchimont along valley side. Never flat/rectangular: straights bend, crests hide apexes, corners sit on slopes/camber.

## Corner table (modern F1 apex speed/gear, dry; GT3 ~20–45 km/h slower in fast, similar slow)
Speeds are indicative ranges reconciling 2026-pole telemetry minima (Bus Stop 76, La Source 81, Rivage 125, Les Combes 155, Pouhon 266, Blanchimont 292, Eau Rouge/Raidillon 301 km/h) [5][6] with guides (La Source ~85/1st, Eau Rouge >300 flat, Pouhon 260–290/6th–7th, Blanchimont >300 approach) [3][4]. Apex distance from Overcut measured 6.996 km layout [1].

| T | Name | Apex m | Dir/type | Apex km/h | Gear | Character / elevation |
|---|---|---:|---|---:|---|---|
|1|La Source|359|R hairpin ~145°|75–90|1–2|Slowest-ish, late apex, wide entry, pit exit inside; exit immediately downhill — traction over entry speed|
|2|Eau Rouge|1,014|L kink|295–310|7–8 flat F1|Valley floor, bridge over reddish stream, compression ~4g, flick L then load R|
|3–4|Raidillon|1,119 / 1,259|R then L uphill|295–305|7–8 flat|Steep climb ~35–40 m, gradient quoted 15–18% locally (smoothed max ~12.3% in measured profile [1]), blind crest, car lightens, expanded runoff/gravel at top since 2022|
|—|Kemmel Straight|~1,350–2,300|gentle R kink|320–340 top|8|1,050 m, slight uphill, slipstream/DRS, forest both sides, braking boards into Les Combes|
|5–6|Les Combes|2,389 / 2,474|R-L chicane|150–175|3–4|Summit ~466–470 m, heavy brake from ~325, kerb use, primary overtaking; second apex sets Malmedy|
|7|Malmedy|2,629|R|175–205|4–5|Short, downhill begins, exit kerb/gravel close, don't compromise Rivage approach|
|8|Rivage / Bruxelles|3,009|R long, downhill|120–145|2–3|Off-camber, drops away, longest corner arc, patience on throttle; gravel outside|
|9|Speaker's / Jacky Ickx|3,269|L kink|185–220|4–5|Downhill, awkward camber, brief straighten before Pouhon; renamed for Ickx 2018 in some guides|
|10–11|Pouhon|3,814 / 4,044|L-L double apex|255–285|6–7|Technical heart: downhill, one long arc, 2nd apex tighter/faster commitment, sustained lateral load, forest + gravel outside, small lift/brake brush in GT|
|12–13|Fagnes (Pif-Paf)|4,494 / 4,634|L-R chicane|165–200|4–5|Brake/turn over crest-ish ground, kerbs, rhythm section, exit downhill|
|14|Campus|4,924|R|190–225|5|Fast-ish R feeding Stavelot, valley floor approaching|
|15|Stavelot / Paul Frère*|5,134|R (double-R complex in some numbering)|205–245|5–6|Lowest area ~365 m near Paul Frère/Stavelot per sources [2][7]; begins long climb back; bumpy/loaded exit|
|16–17|Blanchimont|5,909 / 6,164|L-L sweeper|285–310|7–8 near-flat|Long left, narrow runoff, barriers/steep drop outside, commitment; approach peak ~330+|
|18–19|Bus Stop|6,699 / 6,774|R-L chicane|70–85|1–2|Hardest brake from ~300–320, tight, kerbs, traction uphill to line; overtaking/defensive inside|

\*Naming/numbering varies by series/year (Campus/Stavelot/Paul Frère split, Blanchimont counted once/twice, Fagnes T12–13 vs 13–14). For WEB-AC keep 19 control corners and names above; label Stavelot on T14–15 complex if UI needs familiar name.

## Elevation profile (relative, for spline Y)
Total relief ~102 m; climbing/lap ~137 m [7]. Approximate centreline height above lowest point (smooth, not survey): start/finish +55 m → La Source +60 → downhill −25 m to Eau Rouge valley +35 → Raidillon crest +75 (gain ~40 m in ~300 m) → Kemmel rises to Les Combes +102 (summit) → Malmedy +95 → Rivage +75 → Speaker's +62 → Pouhon entry +52, exit +38 → Fagnes +28 → Campus/Stavelot/Paul Frère 0–10 (lowest) → long climb Blanchimont +25–35 → Bus Stop +45 → start +55. Key gradients: La Source→Eau Rouge steep descent, Raidillon steepest climb, Les Combes→Pouhon long descent (braking downhill, light rear), Stavelot→Blanchimont→Bus Stop sustained climb (power/gear feel). Crest blindness: Raidillon exit, Pouhon second apex partially, Fagnes entry, Blanchimont exit. Compression: Eau Rouge bottom, Pouhon mid, Stavelot exit.

## Scenery / Ardennes forest
Dense mixed Ardennes woodland encloses most of lap: dark conifers + deciduous canopy, grass banks, hedgerows, rolling green hills, occasional farm/clearings (Blanchimont named for farm), villages Francorchamps/Stavelot/Malmedy nearby but largely hidden. Paddock/pit buildings + grandstands concentrated La Source–Eau Rouge–Raidillon and Bus Stop; elsewhere sparse marshal posts, catch fencing, tyre stacks, advertising hoardings, access roads, spectator banks in trees (Pouhon, Les Combes, Blanchimont). Microclimate is identity: mist/rain one sector, sun another; wet sheen, spray, low cloud over treeline, autumnal/grey light common. Stream at Eau Rouge (reddish iron-tinted water, small bridge/culvert, trees in gully). No urban skyline, no desert, no flat horizon — layered forested ridges in every vista, track ribbon disappearing over crests.

## Kerbs, runoff, surface colours
- **Kerbs: red + yellow** alternating blocks — Spa signature (Belgian colours; official circuit notes yellow/red Raidillon kerbs [8]); wide flat kerbs at chicanes/La Source/Pouhon exits, narrower at fast kinks. White edge lines; green painted apron behind kerb at several corners (track-limits zone [9]).
- **Runoff:** dark grey asphalt aprons (often red/yellow/green painted bands at Eau Rouge/Raidillon/Les Combes), **pale beige-grey gravel traps** reintroduced/expanded 2022 at La Source, Raidillon top, Les Combes, Malmedy, Pouhon, Stavelot, Blanchimont [4][10]; grass verges/banks beyond; Tecpro/tyre barriers + Armco + debris fence close at Blanchimont/Bus Stop.
- **Asphalt:** mid-dark grey, polished racing line darker, rubbered braking zones, patched/resurfaced strips (T2–4, T8–9 in 2022 [10]), white/yellow grid/start markings, red-white pit entry lines.
- Palette: asphalt #3a3d40, kerb red #c8102e / yellow #ffd200, grass #3f7a34, forest #1e3d24–#4a6b3a, gravel #b8a88f, sky overcast #b9c4c9. Avoid red-white kerbs (reads as generic/Monza) — red-yellow is instant Spa.

## Reference images
See `../images/tracks/spa-*.jpg` + `sources-spa-circuit.json`: aerial/layout, Eau Rouge/Raidillon, La Source, Kemmel/Les Combes, Pouhon/forest, Blanchimont/Bus Stop, kerb/runoff detail, Ardennes setting. Reference only.

## Replicate in WEB-AC:
- **Spline:** closed Catmull-Rom/Bezier centreline, clockwise, target 7.0 km at 1:1 (or uniformly scale 0.85–1.0, keep proportions); ~90–130 control points, denser (15–30 m spacing) La Source, Eau Rouge/Raidillon, Les Combes, Rivage, Pouhon, Fagnes, Bus Stop; 60–100 m on Kemmel/Blanchimont straights. Width 11 m nominal, 13–15 m La Source/Bus Stop entries, 10 m Kemmel/Pouhon, flare runoff not road at Raidillon crest. Corner radii guide: La Source ~25 m, Eau Rouge ~180 m kink, Raidillon R ~140 m/L ~220 m, Les Combes 55/70 m, Rivage ~90 m long arc, Pouhon 260/210 m, Fagnes 110/130 m, Stavelot ~180 m, Blanchimont ~320 m, Bus Stop 35/45 m.
- **Elevation:** assign Y per control point from profile above (102 m relief, do not exaggerate >1.15× or Raidillon becomes cartoon; F1-style flat-out must remain plausible). Smooth with monotone cubic; preserve: valley compression (concave) at Eau Rouge, convex blind crest Raidillon, downhill braking Les Combes→Rivage→Pouhon, climb Stavelot→Bus Stop. Banking/camber: slight adverse at Rivage/Pouhon entry, positive support Raidillon R, near-flat elsewhere; add micro-bumps only Stavelot exit/Kemmel.
- **Validation targets:** lap ~1:44–1:47 F1-style, ~2:15–2:20 GT3; top speed Kemmel/Blanchimont approach; apex speeds within table ±10%; full-throttle ~65–72%; braking zones only La Source, Les Combes, Rivage, Fagnes, Bus Stop (+brush Pouhon). If Eau Rouge requires lift in top car dry, radius/width/camber wrong.
- **Environment:** instanced conifer/deciduous forest walls 15–60 m from edge (set back at runoff), grass banks following terrain mesh (track cut into hillside, not floating ribbon), gravel traps + red-yellow kerbs + green aprons, fences/Armco, grandstands/pits only S/F–Raidillon + Bus Stop, hoardings sparingly, mist/rain sector option, overcast Ardennes light. Terrain heightfield must extend ≥300 m each side with ridges so crests read blind and valley feels enclosed.

## Sources
[1] https://overcut.gg/tracks/spa
[2] https://pixelsonly.racing/circuits/spa/
[3] https://f1chronicle.com/spa-francorchamps-circuit-guide-every-corner-of-f1s-longest-lap/
[4] https://bosspaddock.com/spa-francorchamps-circuit-guide-24-hours-of-spa-2027/
[5] https://racingcircuitmap.com/spa-francorchamps-circuit-map/bus-stop
[6] https://racingcircuitmap.com/spa-francorchamps-circuit-map/eau-rouge-raidillon
[7] https://gridlap.club/en/circuits/spa-francorchamps/3d
[8] https://www.spa-francorchamps.be/en/news/548_mongrip-unveils-new-curbstone-collection-raidillon-limited-edition-dedicated-to-the-iconic-corner-of
[9] https://www.gt2europeanseries.com/documents/notice/1064/GT2+Race+Director+notes+Spa+Francorchamps+23+July+V2.pdf
[10] https://www.autoracing1.com/pl/374705/f1-belgium-gp-preview-2/
