# Reviewer 7/15 (replacement) — HUD speedo / gear / RPM / shift LEDs / pedal strip

Area: `.ac-speedo` cluster in `src/ui/hud.js` (shared with rev8 timing/flags,
rev6 lights — speedo section only), `src/ui/ui.css` `.ac-bar-fill` collision.
Recon: `recon/hud/speedometer-gear-rpm.md`, `default-hud-layout-deep.md`,
`audit-speedo-cluster.md`, `recon/images/hud/speedo-acc-hud.jpg`
(ACC: huge gear, RPM arc left of gear, fuel/laps left, 3 slanted strip rows
`Throttle TC: 6/12` / `Brake ABS: 6/12 BB: 58.0%` / `CL MAP: 1/12(yellow) FF`).

## Status: HOLD (03:32 HKT)
Coordinator merging Sean's origin/main (WIP 4fb74a1, merge 49f0b22 seen).
Edits + browser launches held until RESUME. My queued iter1 drive (30 min in
flock queue, RAM gate + lock busy, browser never launched) was killed on HOLD.
Patch prepared but NOT applied: `/tmp/speedo-patch.py` (asserts exact strings;
re-check against post-merge hud.js before applying).

## Iter 1 baseline (predecessor shots + code + cross-reviewer race shots)
- `iter1-menu.png`, `iter1-select.png`: predecessor died before race shots.
- Cluster baseline from `qa/reviewers/mobile-pages/iter1-desktop-driving.png`
  and `iter2-desktop-driving.png` (1280×720, same cluster code), cropped/viewed:
  1. **CRITICAL: cluster clipped off right edge.** Speed value, `km/h`, RPM
     numeric truncated (`1338 RPM`/`5…` cut); strip right cells at/past edge.
     Cause: `.ac-speedo` width `min(30vw,480px)`=384px @1280 but flex content
     fuel 88 + dial 196 + speed-block min 96 + gaps/padding ≈ 396px+.
  2. **MAP yellow cell + FF never displayed; BB blank hole.** Nothing in
     settings/cars/game supplies `map/ecuMap/brakeBalance`; hud only renders
     MAP if data present, BB renders `''`. Row 3 shows only `CL AUTO STM` pills.
  3. **TC/ABS read `TC: ON` / `ABS: ON`**, not ACC `TC: 6 / 12` (assists are
     boolean in settings; no level data anywhere).
  4. Gear `R` amber huge ✓, 15 unlit LEDs visible top row ✓ (dark `#262a30`),
     RPM arc white fill bottom-left ✓ but stroke 11px ≈1.7× ACC, sweep 220°.
  5. Strip labels uppercase 11px (ACC title-case ~20px@1080), saturated
     gradient pedal fills, fuel `100%` + bar, `Laps: --`, `Dmg: 0%` + bar
     (damage/fuel bars are non-ACC hybrid elements, per audit).
- Code audit vs `audit-speedo-cluster.md` confirmed: arc fills on
  `rpm/redline`, LEDs/gear on `rpm/shiftRpm` (split denominators); no LED
  hysteresis/EMA; no per-car `shiftRpm` (all cars 97% redline); steer dot
  fixed ±52px (full lock ≈ ±28% of half-track); `Laps` falls back to race
  laps remaining under a fuel label; `.ac-bar-fill` double-defined in ui.css
  (`width:var(--val,50%)`) vs hud.js (`width:100%`+scaleX) — load-order latent.
- Flags/delta suspect: rev8 already fixing in hud.js (flag banner element,
  deltaBar opts, sector off-by-one) — not duplicated here.

## Prepared fix (apply on RESUME, then iter2 drive)
`/tmp/speedo-patch.py`, hud.js speedo section only:
- Geometry: speedo `min(32vw,460px)` min-width 372 + border-box, dial
  196→172px, fuel 88→80, speed-block min 96→82, gear clamp min 88→76px —
  content fits 1280×720 with right padding, nothing clipped.
- Arc: sweep 220°→200°, stroke-width 11→8 (≈6.3px rendered).
- Single smoothed shift fraction (EMA α=0.5) drives arc+LEDs+gear; LED
  1.5% falling-edge hysteresis; numeric RPM raw.
- Strip: title-case 13px labels; flat pedal fills `#00c853/#e10600/#5b7fff`;
  cells `TC: 6 / 12` (bool ON→6/12 ACC mid default, OFF→0/12, numeric
  pass-through clamped); BB from data else physics class bias (vehicle.js
  brakeBias, FWD floor 0.68 → Abarth `BB: 68.0 %`); fixed yellow
  `MAP: 1 / 12` + `FF` cells in row 3, AUTO/STM pills kept after them.
- Steer dot travel in % of track (±46%); `Laps` fuel-derived only (`--`
  otherwise); `.ac-speedo .ac-bar-fill{width:100%;transition:none}` kills
  ui.css collision.

## Remaining on RESUME
1. Re-verify patch strings vs post-merge hud.js; apply; `node --check`.
2. Iter2 drive (`drive.mjs 2`: Practice→Go!, standstill/midrev/fast/
   redline via Q-Q downshift spike/braking + DOM probe), view vs recon.
3. Iter3: fix residuals from iter2 shots (gear centre vs ACC x≈88%, LED
   colours green→red→blue at redline, pedal fill under TC/ABS cells),
   re-drive, final verify + console errors.

## Round 2 (RESUME, merged 232adf7) — DONE
Claim added 03:44 HKT. Prepared patch re-verified vs post-merge hud.js,
applied (asserts passed), `node --check` OK. Coordinator snapshots committed
the speedo changes during the round (working-tree diff now only other areas).
Browser queue was severe (15 reviewers, flock+RAM): iter2 queued ~2.5h across
relaunches (15m/30m lock timeouts, one runtime restart, iter3 first attempt
killed 143 while queued) — sessions themselves short, always closed.

Fix applied (hud.js speedo section only):
- Geometry: `.ac-speedo` min(32vw,460px) min-width 372 border-box, dial
  196→172, fuel 88→80, speed-block min 96→82, gear clamp min 88→76.
  Probe: speedo x870 w410 (right edge 1280, padding inside), strip x922 w342.
  Nothing clipped at 1280×720 in iter2/iter3 shots (speed/RPM/km/h/strip ✓).
- Arc 220°→200°, stroke 11→8. Single shift fraction (rpm/shiftRpm) drives
  arc+LEDs+gear; LED 1.5% falling-edge hysteresis; numeric RPM raw.
- Strip: title-case 13px labels, flat pedal fills; `TC: 6 / 12`,
  `ABS: 6 / 12` (bool ON→6/12, OFF→0/12, numeric clamped pass-through);
  `BB: 68.0 %` (Abarth FWD floor, physics class bias; fraction/percent both
  accepted); fixed yellow `MAP: 1 / 12` + `FF` cells, AUTO/STM after.
- Steer dot ±46% of track (was ±52px); `Laps` fuel-derived only (`--`);
  `.ac-speedo .ac-bar-fill{width:100%}` kills ui.css collision.

Iter2 (drive.mjs 2, Practice/Monza/Abarth, errors none, closed):
standstill/midrev/fast(70km/h,6532rpm,11 LEDs g/r/b)/redline/braking shots.
Cross-reviewer hud-timing shots first showed residuals: MAP pill wrapping
2 lines + uppercase fuel labels → fixed (`white-space:nowrap` on .ac-assist,
fuel labels title-case) before iter2 launched, verified single-line in iter2.
Iter2 residuals found by viewing crops:
1. Pedal fills invisible at full throttle/brake — `.ac-strip-row>*{position:
   relative}` (later, equal specificity) overrode fill's absolute → in-flow.
   Fixed `.ac-strip-row>.ac-strip-fill{position:absolute}`.
2. EMA lag at SwiftShader fps: braking shot 4543rpm but 13 LEDs + red arc.
   Per-frame α=0.5 → time-based α=1−exp(−dt/50ms).

Iter3 (drive.mjs 3, errors none, closed): throttle row full green fill,
brake row full red fill + ABS amber active, fast shot all-blue LED flash +
blue gear at 6531rpm limiter, braking LEDs off + short arc at 2253rpm
(EMA fixed), probe identical geometry/cells (TC/ABS 6/12, BB 68.0%,
MAP 1/12, FF/AUTO/STM, Laps --, fills scaleX correct).
Minor residual: arc stroke colour can lag one transition frame at very low
fps (red segment at low rpm in iter3-braking) — cosmetic, self-corrects.
Tests: `node --test tests/*.test.js` 51/51 pass.
