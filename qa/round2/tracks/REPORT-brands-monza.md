# T4-A2 — Brands/Monza elevation + per-corner widths (round 2)

Scope honoured: edited only `src/data/tracks.js` (Monza + Brands sections +
header doc), `src/world/track.js` (width/kerb/pit-side + defensive elevation
parsing), and this report. No git, no browser.

## Data added (tracks.js)

Format (documented in the tracks.js header): `elevation: [{progress, y}]`
(start-relative progress, y = metres above circuit low point),
`widthProfile: [{progress, width}]`, `kerbWidth`, `pitSide` (+1 right /
-1 left; track.js also accepts `'right'`/`'left'`).

### Brands Hatch Indy
- Elevation bowl: S/F 11 → Brabham crest 12 → Paddock entry crest 13
  (0.120) → Paddock apex 8 (0.160, grade -7.4%) → bottom 0.5 (0.210) →
  climb → Druids 14 (0.420, high point, top of rise per recon) → Graham
  Hill 8 → Cooper 6.5 → Surtees 9 → Clearways 10 → Clark 10.
  Paddock plunge -12.5 m (recon build-spec -12..-15), relief 13.5 m,
  max |grade| 10.4%. No surveyed elevation exists in recon — build-spec.
- Widths: 11 m nominal, Druids/Graham Hill/Surtees 10.5 m (narrow
  pressure), Brabham Straight + Clark 11.5 m. Sampled range 10.50-11.50.
- `kerbWidth: 0.9` (recon 0.8-1.0). `pitSide: 1` (inside/right;
  recon silent — assumed, flagged).

### Monza
- Near-flat elevation: Parabolica low 5.0 → S/F 6 → Rettifilo 7 →
  Grande 8 → Roggia 9 → Lesmo 1 10 → Lesmo 2 10.5 (high) → Serraglio 8 →
  Ascari 6.5 → back straight 5.5. Relief 5.5 m (cap ≤12.8),
  Lesmo 2 → Ascari exactly -4.0 m, max |grade| 0.5%. Deliberately under
  the relief cap: recon has no per-corner surveyed y.
- Widths: 12 m nominal; Rettifilo/Roggia pinch 9.5 m (recon 9-10) with
  ±~70 m shoulders; Grande entry flare 13.5 m, Parabolica entry 13.5 m
  (recon 13-14); Lesmo 2 11.5 m; Ascari 11 m (fast esse, not pinched
  like the slow chicanes). Sampled range 9.50-13.50.
- `kerbWidth: 1.2` (unchanged visual), `pitSide: 1` (recon: pit
  entry/exit right).

## track.js changes
- `computeSpline`: per-sample `y`, `grade` (dy/ds), local `width`/
  `halfWidth`; `pointAt()` returns `y/grade/width/halfWidth`; nominal
  `width/halfWidth` return values unchanged for existing consumers
  (collision, grass, scenery, UI). Width profile smoothstep-interpolated.
- Elevation parsing is defensive across all three formats now in the
  data: `[{progress, y}]` profile (Monza/Brands + later tracks),
  parallel number array per control point (Spa, T4-A1), and `[x, z, y]`
  control-point triples (Silverstone/Imola/Zandvoort/RBR). x/z are
  always elements 0/1. (T4-A1 concurrently upgraded elevation
  interpolation to monotone cubic + arc-length keying; merged cleanly —
  Spa relief exactly 102.0, La Source y=60.)
- `computeRacingLine`: lateral offset clamped by LOCAL half width
  (pinch pulls line in, flare lets it out); line points carry `y`.
- `buildTrack`: `kerbWidth` per track (default 1.2, clamped 0.4-2.5);
  `pitSide` honoured everywhere the pit lane was hardcoded right —
  pit ribbon/wall/fence/noses/blend lines/boxes, kerb+gravel
  suppression, Armco gap + closed-loop side, posts/tyres/sausages,
  board/hut suppression, `sampleSurface` pit classification. This also
  closes Imola's authored "pit lane will sit on the wrong side" gap
  (pitSide 'left' → -1) and Laguna Seca (-1).
- Geometry: road ribbon, kerbs, aprons, gravel use per-sample local
  width + per-track kerb width; sausage kerbs centred on the kerb;
  grid slots use local width. Returns `kerbWidth`, `pitSide`,
  `elevationRange {min, max, relief}`; `sampleSurface` returns
  `y/grade/width/halfWidth` and classifies asphalt/kerb/gravel/pit
  against local width.

## Deliberately NOT done (gaps)
- **Mesh Y / car Y do not follow elevation yet.** Road ribbon stays at
  y≈0: physics is planar, so lifting the ribbon alone would bury/float
  cars (Brands Druids +14 m). Elevation is sampled data ready for the
  terrain + car-Y round: consumers are `samples[].y`, `pointAt().y`,
  `sampleSurface().y/grade`. Ground plane, scenery, barriers, gantry
  likewise still flat.
- Spa width profile / kerb width not authored here (teammate scope;
  recon wants entries 14 m, Kemmel/Pouhon 10-11 m, Eau Rouge kerb
  1.6 m). Spa currently samples flat 12 m, kerb 1.2 default. Bus Stop
  progress still 0.921 in data vs real ~0.957 (not this task's edit).
- Barrier lateral still nominal halfWidth+13 everywhere (Brands recon
  wants close Armco half+6..8); collision/grass key off the nominal
  value, so per-track barrier offset needs those consumers updated too.
- Camber/banking (Lesmo 2-4°) not modelled.
- Brands pit side assumed right (recon silent); Monza/Brands elevation
  profiles are build-spec, not surveyed.

## Verification (node, no browser)
- `node --check` clean on both edited files.
- Probe (computeSpline + buildTrack geometry:false, all 9 circuits now
  in data): lengths Monza 5791.6 / Brands 1928.8 / Spa 7004.7 m
  (unchanged); Brands y 0.50-14.00, width 10.50-11.50; Monza y
  5.00-10.50, width 9.50-13.50; corner y/width match authored values
  exactly at corner progress; surface probes just inside/outside the
  local edge classify correctly at every corner + start; racing-line
  lateral violations vs local width = 0 on all circuits.
- Defensive-format probes: `[x,z,y]` triples, parallel elevation
  array, and `pitSide: -1` surface classification all pass.
- Geometry smoke (quality low, headless): all 9 circuits build,
  Monza 44 meshes / Brands 41 / Imola (left pits) 42, no throws.
- `node --test tests/smoke.test.js`: 7/8 pass. The 1 failure is
  pre-existing teammate data, not this change: `nurburgring-gp`
  segment 242 is 2.1 m (duplicate-point guard). Flagged for its owner;
  out of this task's edit scope.
