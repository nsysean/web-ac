// WEB-AC — results classification + ESC pause overlay. DOM only, no three.js.
// Exports: mount(rootEl, game, data) -> {unmount}, mountPause(rootEl, game) -> {unmount}
//
// Fidelity target (recon/ui/loading-pause-results-deep.md §2.1B/§3, §5):
//   Vanilla AC PC, not ACC/console/CM: square corners, near-black panels
//   (#16151B–#1A1A20), hairlines (#2E2E34), white/#9A9A9A text, Kunos red
//   #E10600 as the only accent (session-colour top border: race red,
//   qualifying yellow, practice green, hotlap blue). No skew/clip/gold/emoji,
//   no podium splash — vanilla ends on a standings classification.
//   Pause is the exact vanilla inventory, sentence case, no Options entry:
//   Resume / Back to pits / Restart Session / Replay / Exit.
//   Classification columns follow §3.2.3: Pos · Driver · Car · Laps ·
//   Gap (winner = total time, others +gap / +1 lap) · Best Lap · Last Lap,
//   session-fastest best lap in purple, player row red-tinted.
// Game API used (all optional-chained / type-checked):
//   game.startRace(config), game.toMenu(), game.openSelect?.(), game.resume?.(),
//   game.backToPits?.()/toPits?.()/returnToPits?.(), game.restart?.(),
//   game.startReplay?.(), game.openSettings?.(), game.openPhoto?.()

const STYLE = `
.ac-results,.ac-pause{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;
  pointer-events:auto;font-family:"Segoe UI",Inter,system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;
  color:#fff;box-sizing:border-box;padding:20px;--ac-sess:#e10600}
.ac-results *, .ac-pause *{box-sizing:border-box;border-radius:0}
.ac-results{background:linear-gradient(180deg,rgba(5,5,7,.48),rgba(5,5,7,.86))}
.ac-pause{background:rgba(5,5,7,.60)}
.ac-results-card,.ac-pause-card{background:rgba(22,21,27,.94);border:1px solid #2e2e34;
  border-top:3px solid var(--ac-sess);box-shadow:0 18px 54px rgba(0,0,0,.62);
  animation:ac-fade .28s ease-out both}
.ac-results-card{width:min(920px,96vw);max-height:94vh;overflow:auto;padding:22px 28px 20px}
.ac-pause-card{width:min(340px,94vw);padding:14px 0}
@keyframes ac-fade{from{opacity:0}to{opacity:1}}
.ac-results-kicker{font-size:11px;font-weight:700;letter-spacing:.28em;text-transform:uppercase;color:#9a9a9a}
.ac-results-kicker b{color:var(--ac-sess);font-weight:800}
.ac-results-head{display:flex;align-items:stretch;gap:18px;margin:8px 0 0}
.ac-results-pos{display:flex;align-items:center;justify-content:center;min-width:104px;padding:6px 14px;
  background:#e10600;color:#fff;font-size:clamp(40px,7vw,58px);line-height:1;font-weight:800;
  letter-spacing:-.01em;font-variant-numeric:tabular-nums;border:1px solid rgba(255,255,255,.12)}
.ac-results-pos.ac-hero-p1{background:#e8b33c;color:#16151b;border-color:#f4cf72;box-shadow:inset 0 -3px 0 rgba(0,0,0,.22)}
.ac-results-pos.ac-hero-p2{background:#c9ccd1;color:#16151b;border-color:#e4e6ea;box-shadow:inset 0 -3px 0 rgba(0,0,0,.22)}
.ac-results-pos.ac-hero-p3{background:#b87333;color:#160d05;border-color:#d49152;box-shadow:inset 0 -3px 0 rgba(0,0,0,.22)}
.ac-results-card.ac-card-p1{border-top-color:#e8b33c}
.ac-results-card.ac-card-p2{border-top-color:#c9ccd1}
.ac-results-card.ac-card-p3{border-top-color:#b87333}
.ac-results-verdict{display:flex;flex-direction:column;justify-content:center;min-width:0}
.ac-results-verdict h1{margin:0;font-size:clamp(24px,4vw,34px);font-weight:700;letter-spacing:.01em;line-height:1.1}
.ac-results-sub{margin-top:4px;color:#b5b5b5;font-size:14px}
.ac-results-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px}
.ac-results-consistency{display:inline-flex;align-items:center;gap:7px;padding:3px 9px;
  background:#1d1c22;border:1px solid #32323a;border-left:3px solid #9a9a9a;
  font-size:10px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#d6d8db;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-results-consistency b{color:#fff;font-weight:800}
.ac-results-consistency span{color:#9a9a9a;font-weight:600;letter-spacing:.08em}
.ac-results-consistency.is-metronomic,.ac-results-consistency.is-consistent{border-left-color:#45c466}
.ac-results-consistency.is-metronomic b{color:#57d977}
.ac-results-consistency.is-steady{border-left-color:#e8b33c}
.ac-results-consistency.is-variable{border-left-color:#ff7043}
.ac-results-stats{display:flex;flex-wrap:wrap;margin:16px 0 4px;border-top:1px solid #2e2e34;border-bottom:1px solid #2e2e34}
.ac-results-stat{flex:1 1 140px;padding:9px 14px 9px 0}
.ac-results-stat+.ac-results-stat{padding-left:14px;border-left:1px solid #2e2e34}
.ac-results-stat span{display:block;font-size:10px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#9a9a9a}
.ac-results-stat b{display:block;margin-top:2px;font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-results-stat b.ac-purple,.ac-results-table td.ac-best{color:#c77dff}
.ac-results-sectors{margin:12px 0 4px;padding:10px 14px 11px;background:#1d1c22;border:1px solid #2e2e34;
  border-left:3px solid var(--ac-sess)}
.ac-results-sectors-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px}
.ac-results-sectors-title{font-size:10px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:#9a9a9a}
.ac-results-sectors-legend{display:flex;align-items:center;gap:12px;font-size:9px;font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;color:#9a9a9a}
.ac-results-sectors-legend i{display:inline-block;width:7px;height:7px;margin-right:4px;vertical-align:0}
.ac-results-sectors-legend i.is-pb{background:#45c466}
.ac-results-sectors-legend i.is-purple{background:#a040ff}
.ac-results-sectors-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));
  border-top:1px solid #2e2e34;border-bottom:1px solid #2e2e34}
.ac-results-sector{padding:8px 10px 8px 0;min-width:0}
.ac-results-sector+.ac-results-sector{padding-left:10px;border-left:1px solid #2e2e34}
.ac-results-sector span{display:block;font-size:9px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#9a9a9a}
.ac-results-sector b{display:block;margin-top:2px;font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;
  white-space:nowrap;color:#f2f2f2}
.ac-results-sector.is-pb b{color:#57d977}
.ac-results-sector.is-purple b{color:#c77dff}
.ac-results-sector--theo{padding-left:12px;border-left:1px solid #3a3a42;background:rgba(255,255,255,.025)}
.ac-results-sector--theo span{color:#c8cdd2}
.ac-results-sector--theo b{color:#fff}
.ac-results-sector-delta{display:block;margin-top:2px;font-size:10px;font-weight:600;color:#9a9a9a;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-results-sector-delta.is-gain{color:#57d977}
.ac-results-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;margin-top:10px}
.ac-results-table th{font-size:10px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;text-align:right;
  color:#9a9a9a;padding:8px 10px;border-bottom:2px solid #e10600;white-space:nowrap}
.ac-results-table th.ac-l,.ac-results-table td.ac-l{text-align:left}
.ac-results-table td{padding:8px 10px;text-align:right;border-bottom:1px solid #26262c;font-size:15px;white-space:nowrap}
.ac-results-table tbody tr:hover td{background:rgba(255,255,255,.04)}
.ac-results-table tr.ac-p1 td{background:rgba(232,179,60,.055)}
.ac-results-table tr.ac-p2 td{background:rgba(201,204,209,.035)}
.ac-results-table tr.ac-p3 td{background:rgba(184,115,51,.045)}
.ac-results-table tr.ac-player td{background:rgba(225,6,0,.16)}
.ac-results-table tr.ac-player:hover td{background:rgba(225,6,0,.22)}
.ac-results-table tr.ac-player td:first-child{box-shadow:inset 3px 0 0 #e10600}
.ac-results-table td.ac-poscell{font-weight:800;font-size:16px;text-align:center;width:52px}
.ac-results-table tr.ac-p1 td.ac-poscell{background:#e8b33c;color:#16151b}
.ac-results-table tr.ac-p2 td.ac-poscell{background:#c9ccd1;color:#16151b}
.ac-results-table tr.ac-p3 td.ac-poscell{background:#b87333;color:#160d05}
.ac-results-table tr.ac-player.ac-p1 td.ac-poscell,
.ac-results-table tr.ac-player.ac-p2 td.ac-poscell,
.ac-results-table tr.ac-player.ac-p3 td.ac-poscell{box-shadow:inset 3px 0 0 #e10600}
.ac-results-table td.ac-driver{font-weight:600;max-width:260px;overflow:hidden;text-overflow:ellipsis}
.ac-results-table td.ac-car{color:#b5b5b5;font-size:13px;max-width:220px;overflow:hidden;text-overflow:ellipsis}
.ac-results-table td.ac-best{font-weight:800;box-shadow:inset 3px 0 0 #a040ff}
.ac-results-you{display:inline-block;margin-left:8px;padding:1px 6px;background:#e10600;color:#fff;
  font-size:9px;font-weight:800;letter-spacing:.16em;vertical-align:2px}
.ac-results-dnf{color:#ffb300;font-weight:700;letter-spacing:.06em}
.ac-results-legend{margin-top:8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#9a9a9a}
.ac-results-legend i{display:inline-block;width:9px;height:9px;background:#a040ff;margin-right:6px}
.ac-results-empty{padding:22px 10px;text-align:center;color:#9a9a9a;letter-spacing:.04em}
.ac-results-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}
.ac-results .ac-btn,.ac-pause .ac-btn{background:#23232a;color:#fff;border:1px solid #3a3a42;
  padding:11px 18px;font:inherit;font-size:13px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;
  cursor:pointer;text-align:center;transition:background .1s,border-color .1s}
.ac-results .ac-btn:hover,.ac-results .ac-btn:focus-visible{background:#e10600;border-color:#e10600;outline:none}
.ac-results .ac-btn.primary{background:#e10600;border-color:#e10600}
.ac-results .ac-btn.primary:hover,.ac-results .ac-btn.primary:focus-visible{background:#ff2a1f;border-color:#ff2a1f}
.ac-results .ac-btn:disabled,.ac-pause .ac-btn:disabled{opacity:.35;cursor:not-allowed}
.ac-results .ac-btn:disabled:hover{background:#23232a;border-color:#3a3a42}
.ac-pause-kicker{padding:0 22px;font-size:11px;font-weight:700;letter-spacing:.28em;text-transform:uppercase;color:#9a9a9a}
.ac-pause-card h1{margin:4px 0 14px;padding:0 22px;font-size:26px;font-weight:700;line-height:1.1}
.ac-pause-actions{display:flex;flex-direction:column}
.ac-pause .ac-btn{display:block;width:100%;padding:12px 22px;background:transparent;border:0;
  border-top:1px solid #26262c;font-size:15px;font-weight:400;letter-spacing:.02em;text-transform:none;text-align:left}
.ac-pause .ac-btn:last-child{border-bottom:1px solid #26262c}
.ac-pause .ac-btn:hover,.ac-pause .ac-btn:focus-visible{background:#e10600;outline:none}
.ac-pause .ac-btn:disabled:hover{background:transparent}
.ac-pause-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 22px 2px}
.ac-pause-hint{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#9a9a9a}
.ac-pause-hint kbd{border:1px solid #3a3a42;border-bottom-width:2px;padding:1px 6px;font:inherit;color:#fff;background:#23232a}
.ac-pause-extra{display:flex;gap:14px}
.ac-pause-extra button{background:none;border:0;padding:2px 0;font:inherit;font-size:12px;color:#9a9a9a;cursor:pointer}
.ac-pause-extra button:hover,.ac-pause-extra button:focus-visible{color:#fff;outline:none;text-decoration:underline}
@media (max-width:700px){.ac-results-card{padding:18px 14px}.ac-results-table td,.ac-results-table th{padding:7px 5px;font-size:13px}
  .ac-results-table .ac-hide-sm{display:none}.ac-results-actions .ac-btn{flex:1 1 42%}
  .ac-results-pos{min-width:76px}.ac-results-stat{flex-basis:42%}
  .ac-results-sectors-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ac-results-sector:nth-child(odd){padding-left:0;border-left:0}
  .ac-results-sector--theo{grid-column:1 / -1;padding-left:0;border-left:0;
    border-top:1px solid #2e2e34;margin-top:2px;padding-top:8px}}
@media (prefers-reduced-motion:reduce){.ac-results-card,.ac-pause-card{animation:none}}
`;

const SESSION_COLORS = { // RevScreen coding, recon §1.2/§5
  race: '#e10600', quickrace: '#e10600', weekend: '#e10600', career: '#e10600',
  qualifying: '#f5c400', quali: '#f5c400', practice: '#45a331', trackday: '#45a331',
  hotlap: '#2b7cd3', timetrial: '#2b7cd3', drift: '#e8710a',
};

/* ---------- formatting helpers (exported for reuse/tests) ---------- */

export function formatLapTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const total = Math.round(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const milli = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}

// Winner's total race time, ACC-style: 3:00:44.966 / 12:34.567.
export function formatTotalTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const total = Math.round(ms);
  const h = Math.floor(total / 3600000);
  const rest = formatLapTime(total - h * 3600000);
  return h > 0 ? `${h}:${rest.padStart(9, '0')}` : rest;
}

export function formatGap(gapSec, position) {
  if (position === 1) return 'LEADER';
  if (!Number.isFinite(gapSec)) return '—';
  if (gapSec <= 0) return '+0.000';
  if (gapSec < 60) return `+${gapSec.toFixed(3)}`;
  const m = Math.floor(gapSec / 60);
  const s = gapSec - m * 60;
  return `+${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function modeKey(mode) {
  return typeof mode === 'string' ? mode.trim().toLowerCase().replace(/[\s_-]+/g, '') : '';
}

function modeLabel(mode) {
  if (typeof mode !== 'string' || !mode.trim()) return 'Race';
  const known = {
    quickrace: 'Quick Race', race: 'Race', timetrial: 'Time Trial',
    hotlap: 'Hotlap', practice: 'Practice', qualifying: 'Qualifying',
    quali: 'Qualifying', weekend: 'Race Weekend', raceweekend: 'Race Weekend',
    trackday: 'Track Day', drift: 'Drift', career: 'Career',
    timeattack: 'Time Attack', drag: 'Drag', special: 'Special Event',
    specialevent: 'Special Event',
  };
  return known[modeKey(mode)] ||
    mode.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\b\w/g, (c) => c.toUpperCase());
}

// 'monza_gp' / 'bmw-m3-e92' -> 'Monza Gp' / 'Bmw M3 E92' (only when no real name supplied).
function prettifyId(id) {
  if (typeof id !== 'string' || !id.trim()) return '';
  return id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function ordinal(n) {
  if (!Number.isFinite(n)) return '';
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function num(...vals) {
  for (const v of vals) if (Number.isFinite(v)) return v;
  return null;
}

/* ---------- sector breakdown & pace consistency helpers ---------- */

function formatSectorTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const total = Math.round(ms);
  if (total >= 60000) return formatLapTime(total);
  const s = Math.floor(total / 1000);
  const milli = total % 1000;
  return `${s}.${String(milli).padStart(3, '0')}`;
}

function normalizeSectorArray(raw, explicitUnit) {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const nums = raw.map((item) => {
    if (Number.isFinite(item) && item > 0) return { val: item, unit: explicitUnit || 'auto' };
    if (item && typeof item === 'object') {
      const ms = num(item.timeMs, item.sectorTimeMs, item.ms, item.valueMs);
      if (ms != null && ms > 0) return { val: ms, unit: 'ms' };
      const sec = num(item.timeSec, item.sectorTimeSec, item.sec, item.seconds);
      if (sec != null && sec > 0) return { val: sec * 1000, unit: 'ms' };
    }
    return null;
  });
  const present = nums.filter(Boolean);
  if (!present.length) return null;
  const scaleSec = explicitUnit === 'sec'
    || (explicitUnit !== 'ms' && present.every((x) => x.unit === 'auto' && x.val < 600));
  return nums.map((x) => (x ? (x.unit === 'auto' && scaleSec ? x.val * 1000 : x.val) : null));
}

function sectorsFromLapHistory(history) {
  if (!Array.isArray(history) || !history.length) return null;
  let best = null;
  for (const entry of history) {
    if (!entry || typeof entry !== 'object' || entry.invalid || entry.outLap) continue;
    const arr = normalizeSectorArray(entry.sectorsMs, 'ms')
      || normalizeSectorArray(entry.sectorTimesMs, 'ms')
      || normalizeSectorArray(entry.sectorsSec, 'sec')
      || normalizeSectorArray(entry.sectors)
      || normalizeSectorArray(entry.sectorTimes);
    if (!arr) continue;
    if (!best) best = new Array(arr.length).fill(null);
    while (best.length < arr.length) best.push(null);
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (Number.isFinite(v) && v > 0 && (best[i] == null || v < best[i])) best[i] = v;
    }
  }
  return best && best.some((v) => v != null) ? best : null;
}

function readRowSectors(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const direct = normalizeSectorArray(obj.bestSectorsMs, 'ms')
    || normalizeSectorArray(obj.bestLapSectorsMs, 'ms')
    || normalizeSectorArray(obj.sectorsMs, 'ms')
    || normalizeSectorArray(obj.sectorTimesMs, 'ms')
    || normalizeSectorArray(obj.bestSectorsSec, 'sec')
    || normalizeSectorArray(obj.sectorsSec, 'sec')
    || normalizeSectorArray(obj.bestSectors)
    || normalizeSectorArray(obj.sectorTimes)
    || normalizeSectorArray(obj.sectors)
    || normalizeSectorArray(obj.lastLapSectorsMs, 'ms');
  const fromHistory = sectorsFromLapHistory(obj.lapHistory);
  if (!direct && !fromHistory) return null;
  if (!direct) return fromHistory;
  if (!fromHistory) return direct;
  const len = Math.max(direct.length, fromHistory.length);
  const merged = new Array(len).fill(null);
  for (let i = 0; i < len; i++) {
    const a = direct[i];
    const b = fromHistory[i];
    if (a != null && b != null) merged[i] = Math.min(a, b);
    else merged[i] = a != null ? a : (b != null ? b : null);
  }
  return merged;
}

function extractSectorBreakdown(data, rawPlayer, rawRows, playerBestMs) {
  const best = readRowSectors(data) || readRowSectors(rawPlayer);
  if (!best || !best.some((v) => Number.isFinite(v) && v > 0)) return null;
  const sectorCount = best.length;
  const hasMultipleDrivers = Array.isArray(rawRows) && rawRows.length > 1;
  let sessionBest = null;
  let comparedDrivers = 0;
  if (hasMultipleDrivers) {
    sessionBest = new Array(sectorCount).fill(null);
    for (const row of rawRows) {
      const rs = readRowSectors(row);
      if (!rs || !rs.some((v) => Number.isFinite(v) && v > 0)) continue;
      comparedDrivers += 1;
      for (let i = 0; i < Math.min(sectorCount, rs.length); i++) {
        const v = rs[i];
        if (Number.isFinite(v) && v > 0 && (sessionBest[i] == null || v < sessionBest[i])) {
          sessionBest[i] = v;
        }
      }
    }
  }
  const hasSessionComparison = comparedDrivers >= 2;
  const allComplete = best.every((v) => Number.isFinite(v) && v > 0);
  const sumMs = allComplete ? best.reduce((acc, v) => acc + v, 0) : null;
  const explicitTheo = num(data.theoreticalBestMs, rawPlayer && rawPlayer.theoreticalBestMs);
  const theoreticalMs = (sumMs != null && sumMs > 0) ? sumMs
    : (explicitTheo != null && explicitTheo > 0 ? explicitTheo : null);
  const deltaToBestMs = (theoreticalMs != null && playerBestMs != null && playerBestMs > 0)
    ? playerBestMs - theoreticalMs : null;
  return {
    sectors: best.map((ms, i) => ({
      label: `S${i + 1}`,
      ms: Number.isFinite(ms) && ms > 0 ? ms : null,
      isSessionBest: !!(hasSessionComparison && sessionBest && ms != null
        && sessionBest[i] != null && ms <= sessionBest[i] + 0.5),
    })),
    hasSessionComparison,
    theoreticalMs,
    deltaToBestMs,
  };
}

function extractValidLapTimes(data, rawPlayer) {
  const candidates = [
    rawPlayer && rawPlayer.lapHistory,
    data && data.lapHistory,
    rawPlayer && rawPlayer.lapTimesMs,
    data && data.lapTimesMs,
    rawPlayer && rawPlayer.lapTimes,
    data && data.lapTimes,
  ];
  for (const list of candidates) {
    if (!Array.isArray(list) || list.length < 2) continue;
    const valid = [];
    for (const item of list) {
      if (Number.isFinite(item) && item > 0) {
        valid.push(item);
      } else if (item && typeof item === 'object' && !item.invalid && !item.outLap && !item.dnf) {
        const ms = num(item.lapTimeMs, item.timeMs, item.ms);
        if (ms != null && ms > 0) valid.push(ms);
      }
    }
    if (valid.length >= 2) return valid;
  }
  return null;
}

function computePaceConsistency(data, rawPlayer) {
  const laps = extractValidLapTimes(data, rawPlayer);
  if (!laps || laps.length < 2) return null;
  const n = laps.length;
  const meanMs = laps.reduce((acc, v) => acc + v, 0) / n;
  if (!(meanMs > 0)) return null;
  const variance = laps.reduce((acc, v) => acc + (v - meanMs) ** 2, 0) / n;
  const stdevMs = Math.sqrt(variance);
  const spreadMs = Math.max(...laps) - Math.min(...laps);
  const cv = stdevMs / meanMs;
  let label, tier;
  if (cv <= 0.003) { label = 'Metronomic'; tier = 'is-metronomic'; }
  else if (cv <= 0.008) { label = 'Consistent'; tier = 'is-consistent'; }
  else if (cv <= 0.018) { label = 'Steady'; tier = 'is-steady'; }
  else { label = 'Variable'; tier = 'is-variable'; }
  return { count: n, meanMs, stdevMs, spreadMs, cv, label, tier };
}

/* ---------- tiny DOM helpers ---------- */

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
}

function makeButton(label, primary, onClick, available = true, title) {
  const b = el('button', primary ? 'ac-btn primary' : 'ac-btn', label);
  b.type = 'button';
  if (!available) { b.disabled = true; b.title = title || 'Not available'; }
  else b.addEventListener('click', onClick);
  return b;
}

// Shared shell: wrapper + injected <style>, idempotent unmount, key handler cleanup.
function shell(rootEl, cls, ariaLabel, mode) {
  const wrap = el('div', cls);
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-label', ariaLabel);
  const color = SESSION_COLORS[modeKey(mode)];
  if (color) wrap.style.setProperty('--ac-sess', color);
  const style = el('style');
  style.textContent = STYLE;
  wrap.appendChild(style);
  (rootEl || document.body).appendChild(wrap);
  let dead = false;
  const keyHandlers = [];
  return {
    wrap,
    onKey(fn) { document.addEventListener('keydown', fn, true); keyHandlers.push(fn); },
    unmount() {
      if (dead) return;
      dead = true;
      for (const fn of keyHandlers) document.removeEventListener('keydown', fn, true);
      wrap.remove();
    },
    get dead() { return dead; },
  };
}

// Arrow-key focus cycling among enabled buttons inside wrap.
function wireArrowNav(s, wrap) {
  s.onKey((e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const btns = [...wrap.querySelectorAll('button.ac-btn:not(:disabled)')];
    if (!btns.length) return;
    e.preventDefault();
    const i = btns.indexOf(document.activeElement);
    const step = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
    btns[(i + step + btns.length) % btns.length].focus();
  });
}

/* ---------- results screen ---------- */

export function mount(rootEl, game, data) {
  game = game || {};
  data = (data && typeof data === 'object') ? data : {};
  const config = (data.config && typeof data.config === 'object') ? data.config
    : (game.config || game.lastConfig || game.currentConfig || game.raceConfig || undefined);
  const mode = data.mode || (config && config.mode);
  const modeText = modeLabel(mode);
  const isTimed = ['hotlap', 'timetrial', 'practice', 'qualifying', 'quali'].includes(modeKey(mode));
  // Dedicated mode summary panels (Drag / Drift / Time Attack / Career /
  // Special Events) driven by data.modeState / data.medal / data.config.
  const sum = summaryContext(data, game, config);
  const isModeResult = sum.kind === 'drag' || sum.kind === 'drift' || sum.kind === 'timeattack';

  const raw = Array.isArray(data.standings) ? data.standings : [];
  const rawObjects = raw.filter((r) => r && typeof r === 'object');
  const rawPlayer = rawObjects.find((r) => r.isPlayer) || null;
  const standings = rawObjects
    .map((r, i) => {
      const totalLaps = num(r.totalLaps, config && config.laps);
      // director.standings gives display lap (completed+1, capped); explicit
      // completedLaps/laps wins. A finisher has completed the full distance.
      let laps = num(r.completedLaps, r.laps);
      if (laps == null && Number.isFinite(r.lap)) {
        laps = r.finished && totalLaps ? totalLaps : Math.max(0, r.lap - 1);
      }
      return {
        position: Number.isFinite(r.position) ? r.position : i + 1,
        name: typeof r.name === 'string' && r.name.trim() ? r.name : `Driver ${i + 1}`,
        car: (typeof r.carName === 'string' && r.carName) ||
          (typeof r.car === 'string' && r.car) || prettifyId(r.carId),
        isPlayer: !!r.isPlayer,
        bestLapMs: num(r.bestLapMs),
        lastLapMs: num(r.lastLapMs),
        gapSec: num(r.gapSec),
        finishTimeMs: num(r.finishTimeMs, r.totalTimeMs),
        laps, totalLaps,
        finished: !!r.finished,
        dnf: !!(r.dnf || r.retired),
      };
    })
    .sort((a, b) => a.position - b.position);

  const player = standings.find((r) => r.isPlayer) || null;
  const playerPosition = num(data.playerPosition, player && player.position);
  const playerBestMs = num(data.bestLapMs, player && player.bestLapMs);
  const fastest = standings.reduce(
    (best, r) => (r.bestLapMs > 0 && (!best || r.bestLapMs < best.bestLapMs) ? r : best), null);
  const leader = standings[0] || null;
  const trackText = (typeof data.trackName === 'string' && data.trackName) ||
    (config && (config.trackName || prettifyId(config.trackId))) || '';
  const podiumRank = (!isModeResult && !(player && player.dnf)
    && playerPosition >= 1 && playerPosition <= 3) ? Math.round(playerPosition) : 0;
  const sectorInfo = sum.kind === 'drag'
    ? null : extractSectorBreakdown(data, rawPlayer, rawObjects, playerBestMs);
  const paceInfo = sum.kind === 'drag' ? null : computePaceConsistency(data, rawPlayer);

  const s = shell(rootEl, 'ac-results', 'Race results', mode);
  const card = el('div', `ac-results-card${podiumRank ? ` ac-card-p${podiumRank}` : ''}`);
  s.wrap.appendChild(card);

  const kicker = el('div', 'ac-results-kicker');
  kicker.append(el('b', null, modeText),
    document.createTextNode(trackText ? `  ·  ${trackText}` : ''));
  card.appendChild(kicker);

  const head = el('div', 'ac-results-head');
  const heroText = isModeResult && sum.kind === 'drag'
    ? (sum.drag.playerWon === true ? 'WIN' : sum.drag.playerWon === false ? 'LOSS' : '—')
    : playerPosition != null ? `P${playerPosition}` : '—';
  head.appendChild(el('div', `ac-results-pos${podiumRank ? ` ac-hero-p${podiumRank}` : ''}`, heroText));
  const verdict = el('div', 'ac-results-verdict');
  verdict.appendChild(el('h1', null, isModeResult
    ? (sum.kind === 'drag' ? 'Drag Timeslip' : `${modeText} Results`)
    : isTimed ? `${modeText} Results` : 'Final Classification'));
  let sub;
  if (isModeResult) {
    if (sum.kind === 'drag') {
      if (sum.drag.foul) sub = 'Red light — foul.';
      else if (sum.drag.breakout) sub = 'Breakout — under the dial-in.';
      else if (sum.drag.playerWon === true) sub = 'You win the drag.';
      else if (sum.drag.playerWon === false) {
        sub = `${sum.drag.winnerName || 'Opponent'} wins the drag.`;
      } else sub = 'Timeslip below.';
    } else {
      const ml = (MR_MEDALS.find((m) => m.key === sum.medal) || {}).label;
      sub = ml ? `${ml} medal earned.` : 'Run complete.';
    }
  } else if ((sum.isCareer || sum.isSpecial) && sum.medal) {
    const ml = (MR_MEDALS.find((m) => m.key === sum.medal) || {}).label;
    sub = `${ml} medal earned.`;
  } else if (playerPosition === 1) sub = isTimed ? 'Fastest lap of the session.' : 'You win the race.';
  else if (playerPosition != null) {
    sub = `You finished ${ordinal(playerPosition)}${standings.length > 1 ? ` of ${standings.length}` : ''}.`;
    if (player && player.dnf) sub = `Classified ${ordinal(playerPosition)} — did not finish.`;
  } else sub = 'Session complete.';
  verdict.appendChild(el('div', 'ac-results-sub', sub));
  if (paceInfo) {
    const meta = el('div', 'ac-results-meta');
    const chip = el('div', `ac-results-consistency ${paceInfo.tier}`);
    chip.title = `Based on ${paceInfo.count} valid laps · Mean ${formatLapTime(paceInfo.meanMs)}`
      + ` · Stdev ±${(paceInfo.stdevMs / 1000).toFixed(3)}s · Spread ${(paceInfo.spreadMs / 1000).toFixed(3)}s`;
    chip.append(
      document.createTextNode('Pace '),
      el('b', null, paceInfo.label),
      el('span', null, `±${(paceInfo.stdevMs / 1000).toFixed(3)}s · ${paceInfo.count} laps`),
    );
    meta.appendChild(chip);
    verdict.appendChild(meta);
  }
  head.appendChild(verdict);
  card.appendChild(head);

  // Dedicated mode summary panels (drag timeslip / drift / time attack /
  // career-special medal + championship points), then the generic strip.
  try { renderResultSummaries(card, data, game, config, sum); } catch { /* summary is decorative */ }

  // Stat strip (hairline-divided, AC session-screen style — no chips).
  const stats = el('div', 'ac-results-stats');
  const stat = (label, value, cls) => {
    const d = el('div', 'ac-results-stat');
    d.append(el('span', null, label), el('b', cls || null, value));
    stats.appendChild(d);
  };
  if (playerPosition != null) {
    stat('Position', `P${playerPosition}${standings.length > 1 ? ' / ' + standings.length : ''}`);
  }
  if (playerBestMs > 0) {
    stat('Your Best Lap', formatLapTime(playerBestMs),
      fastest && playerBestMs === fastest.bestLapMs ? 'ac-purple' : '');
  }
  if (fastest) stat(`Fastest Lap — ${fastest.name}`, formatLapTime(fastest.bestLapMs), 'ac-purple');
  const theoreticalMs = num(data.theoreticalBestMs);
  if (!(sectorInfo && sectorInfo.theoreticalMs > 0) && theoreticalMs > 0) {
    stat('Theoretical Best', formatLapTime(theoreticalMs));
  } else if (player && player.lastLapMs > 0) stat('Last Lap', formatLapTime(player.lastLapMs));
  if (stats.childNodes.length) card.appendChild(stats);

  // Best-lap sector breakdown & theoretical best (only when real sector splits exist).
  if (sectorInfo) {
    const secPanel = el('section', 'ac-results-sectors');
    secPanel.setAttribute('aria-label', 'Best-lap sector breakdown');
    const secHead = el('div', 'ac-results-sectors-head');
    secHead.appendChild(el('span', 'ac-results-sectors-title', 'Best-Lap Sectors'));
    const secLegend = el('div', 'ac-results-sectors-legend');
    const pbKey = el('span');
    pbKey.append(el('i', 'is-pb'), document.createTextNode('Personal best'));
    secLegend.appendChild(pbKey);
    if (sectorInfo.hasSessionComparison) {
      const sbKey = el('span');
      sbKey.append(el('i', 'is-purple'), document.createTextNode('Session best'));
      secLegend.appendChild(sbKey);
    }
    secHead.appendChild(secLegend);
    const secGrid = el('div', 'ac-results-sectors-grid');
    for (const sec of sectorInfo.sectors) {
      const cellCls = ['ac-results-sector'];
      if (sec.ms != null) {
        cellCls.push(sec.isSessionBest && sectorInfo.hasSessionComparison ? 'is-purple' : 'is-pb');
      }
      const cell = el('div', cellCls.join(' '));
      cell.append(el('span', null, sec.label), el('b', null, formatSectorTime(sec.ms)));
      secGrid.appendChild(cell);
    }
    if (sectorInfo.theoreticalMs != null && sectorInfo.theoreticalMs > 0) {
      const theoCell = el('div', 'ac-results-sector ac-results-sector--theo');
      theoCell.append(el('span', null, 'Theoretical Best'), el('b', null, formatLapTime(sectorInfo.theoreticalMs)));
      if (sectorInfo.deltaToBestMs != null) {
        const gainSec = sectorInfo.deltaToBestMs / 1000;
        const deltaTxt = Math.abs(gainSec) < 0.001 ? 'Optimal lap matched'
          : gainSec > 0 ? `−${gainSec.toFixed(3)}s potential` : `+${Math.abs(gainSec).toFixed(3)}s vs best`;
        theoCell.appendChild(el('span', `ac-results-sector-delta${gainSec > 0.001 ? ' is-gain' : ''}`, deltaTxt));
      }
      secGrid.appendChild(theoCell);
    }
    secPanel.append(secHead, secGrid);
    card.appendChild(secPanel);
  }

  // Classification table.
  if (standings.length) {
    const showCar = standings.some((r) => r.car);
    const showLaps = !isTimed && !isModeResult && standings.some((r) => r.laps != null);
    const table = el('table', 'ac-results-table');
    const thead = el('thead'), htr = el('tr');
    const cols = [['Pos', ''], ['Driver', 'ac-l']];
    if (showCar) cols.push(['Car', 'ac-l ac-hide-sm']);
    if (showLaps) cols.push(['Laps', 'ac-hide-sm']);
    // Values below are gap-to-leader (winner = total time), so the column
    // is AC's "Gap", not "Interval" (interval = to car ahead; recon
    // race-weekend-rules.md §6, standings-position-gaps.md behaviour table).
    cols.push(['Gap', ''], ['Best Lap', ''], ['Last Lap', 'ac-hide-sm']);
    for (const [label, cls] of cols) htr.appendChild(el('th', cls, label));
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (const r of standings) {
      const rankCls = !r.dnf && r.position >= 1 && r.position <= 3 ? `ac-p${Math.round(r.position)}` : '';
      const tr = el('tr', [r.isPlayer ? 'ac-player' : '', rankCls]
        .join(' ').trim() || null);
      tr.appendChild(el('td', 'ac-poscell', r.position));
      const nameCell = el('td', 'ac-l ac-driver', r.name);
      if (r.isPlayer) nameCell.appendChild(el('span', 'ac-results-you', 'YOU'));
      tr.appendChild(nameCell);
      if (showCar) tr.appendChild(el('td', 'ac-l ac-car ac-hide-sm', r.car || '—'));
      if (showLaps) tr.appendChild(el('td', 'ac-hide-sm', r.laps != null ? r.laps : '—'));

      // Interval: winner's total time; +gap; +1 lap when lapped by a finished
      // leader; DNF only when explicitly retired (unfinished ≠ DNF).
      let gapText, gapCls = '';
      const lapsDown = (leader && leader.laps != null && r.laps != null)
        ? leader.laps - r.laps : 0;
      if (r.dnf) { gapText = 'DNF'; gapCls = 'ac-results-dnf'; }
      else if (r.position === 1) {
        gapText = (!isTimed && r.finishTimeMs > 0) ? formatTotalTime(r.finishTimeMs) : 'LEADER';
      } else if (!isTimed && lapsDown >= 1 && leader.finished) {
        gapText = lapsDown === 1 ? '+1 lap' : `+${lapsDown} laps`;
      } else gapText = formatGap(r.gapSec, r.position);
      tr.appendChild(el('td', gapCls || null, gapText));

      const isFastest = fastest && r.bestLapMs > 0 && r.bestLapMs === fastest.bestLapMs;
      const bestCell = el('td', isFastest ? 'ac-best' : null, formatLapTime(r.bestLapMs));
      if (isFastest) bestCell.title = 'Fastest lap';
      tr.appendChild(bestCell);
      tr.appendChild(el('td', 'ac-hide-sm', formatLapTime(r.lastLapMs)));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    card.appendChild(table);
    if (fastest) {
      const legend = el('div', 'ac-results-legend');
      legend.append(el('i'), document.createTextNode('Fastest lap'));
      card.appendChild(legend);
    }
  } else {
    card.appendChild(el('div', 'ac-results-empty', 'No classification available.'));
  }

  // Actions — unmount first (idempotent if game also unmounts), then hand off.
  const go = (fn, arg) => () => { s.unmount(); fn.call(game, arg); };
  const actions = el('div', 'ac-results-actions');
  // Qualifying -> Race: primary "Next Session (Race)" carrying the qualifying
  // grid forward and without countdownSec (so race start lights run).
  let nextSessionBtn = null;
  if (['quali', 'qualifying'].includes(modeKey(mode || (config && config.mode)))) {
    const raceConfig = buildQualifyingRaceConfig(config, data, sum, game);
    const canNextSession = typeof game.nextSession === 'function';
    const canStartRace = typeof game.startRace === 'function';
    const available = canNextSession || canStartRace;
    nextSessionBtn = makeButton('Next Session (Race)', available, () => {
      s.unmount();
      if (canNextSession) game.nextSession(raceConfig);
      else if (canStartRace) game.startRace(raceConfig);
    }, available, 'Next session not available');
  }
  const againLabel = isModeResult
    ? (sum.kind === 'drag' ? 'Run Again' : 'Drive Again')
    : isTimed ? 'Drive Again' : 'Race Again';
  const raceAgain = makeButton(againLabel, !nextSessionBtn,
    go(game.startRace, config), typeof game.startRace === 'function');
  actions.append(
    ...[nextSessionBtn, raceAgain].filter(Boolean),
    makeButton('Replay', false, go(game.startReplay),
      typeof game.startReplay === 'function', 'Replay not available'),
    makeButton('Change Car / Track', false, go(game.openSelect),
      typeof game.openSelect === 'function', 'Selection not available'),
    makeButton('Exit', false, go(game.toMenu), typeof game.toMenu === 'function'),
  );
  card.appendChild(actions);

  wireArrowNav(s, s.wrap);
  // Enter on the card background = primary action (buttons keep native Enter).
  const primaryBtn = nextSessionBtn || raceAgain;
  s.onKey((e) => {
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement) && !primaryBtn.disabled) {
      e.preventDefault(); primaryBtn.click();
    }
  });
  requestAnimationFrame(() => { if (!s.dead) primaryBtn.focus({ preventScroll: true }); });

  return { unmount: s.unmount };
}

/* ---------- pause overlay (vanilla AC ESC menu) ---------- */

export function mountPause(rootEl, game) {
  game = game || {};
  const config = game.config || game.lastConfig || game.currentConfig || game.raceConfig;
  const s = shell(rootEl, 'ac-pause', 'Paused', config && config.mode);
  const card = el('div', 'ac-pause-card');
  s.wrap.appendChild(card);
  // Bare vanilla list (§2.1B): no invented "Paused" header/kicker — the
  // frozen scene + list is the whole surface (aria-label carries the name).

  const resume = () => { s.unmount(); if (typeof game.resume === 'function') game.resume(); };
  const restart = () => {
    s.unmount();
    if (typeof game.restart === 'function') game.restart();
    else if (typeof game.startRace === 'function') game.startRace(config);
  };
  const backToPitsFn = [game.backToPits, game.toPits, game.returnToPits]
    .find((fn) => typeof fn === 'function');
  const go = (fn) => () => { s.unmount(); fn.call(game); };

  // Exact vanilla inventory (§2.1B) — no Options/Settings entry in the list.
  // Open-ended modes (practice / drift / time trial / time attack) have no
  // natural finish line, so they also get a Finish Session row: results and
  // medals must always be reachable from Pause.
  const actions = el('div', 'ac-pause-actions');
  const resumeBtn = makeButton('Resume', true, resume);
  actions.append(
    resumeBtn,
    makeButton('Back to pits', false, backToPitsFn && go(backToPitsFn),
      !!backToPitsFn, 'Back to pits not available'),
    makeButton('Restart Session', false, restart,
      typeof game.restart === 'function' || typeof game.startRace === 'function'),
  );
  const pauseModes = [config && config.mode, game.mode, game.director && game.director.mode]
    .map((m) => modeKey(typeof m === 'string' ? m : ''));
  if (pauseModes.some((m) => ['practice', 'drift', 'timetrial', 'hotlap', 'timeattack', 'ta'].includes(m))) {
    actions.appendChild(makeButton('Finish Session', false, go(game.finishSession),
      typeof game.finishSession === 'function', 'Finish Session not available'));
  }
  actions.append(
    makeButton('Replay', false, go(game.startReplay),
      typeof game.startReplay === 'function', 'Replay not available'),
    makeButton('Exit', false, go(game.toMenu), typeof game.toMenu === 'function'),
  );
  card.appendChild(actions);

  // No footer: vanilla pause has no Options/Settings/Photo entries at all
  // (settings live in the launcher; photo is on its F8 binding). Shipping
  // them as small links still ships the forbidden inventory on screen.

  // Esc resumes. Capture phase + stopPropagation so the game's own Esc handler
  // (which would re-open pause) doesn't also fire on the same keypress.
  s.onKey((e) => {
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) resume();
    }
  });
  wireArrowNav(s, s.wrap);
  requestAnimationFrame(() => { if (!s.dead) resumeBtn.focus({ preventScroll: true }); });

  return { unmount: s.unmount };
}

export default { mount, mountPause, formatLapTime, formatGap, formatTotalTime };

/* =====================================================================
   Mode results screens (round 2, T7-A4) — appended renderers.
   Plain-data in, DOM out; same vanilla-AC surface as mount() above
   (near-black square card, hairlines, session-colour top border, red
   hero block, tabular numerals, no podium splash). Every field is
   optional: missing/garbage data degrades to '—' / omitted rows, never
   a throw. All strings go through textContent (el), never innerHTML.

   Recon basis: modes/drift-scoring-deep.md (LEVEL/POINTS/+BONUS chain/
   COMBO, bank-or-void, gold 25,000), modes/timeattack-drag-hotlap-deep.md
   (§1 gates/bonus/penalties, §3.2 NHRA tree: RT vs ET, red light, splits
   60'/330'/1/8/1000'/1/4, trap speed, dial-in/package; vanilla 400/1000 m),
   modes/special-events-medals-deep.md + special-events-scoring.md §5
   (B/S/G per family: drift/TA score up, hotlap time down, race P3/P2/P1),
   modes/career-mode.md (championship points, points goal, standings
   between rounds, medal colours gold #E8B33C / silver / bronze copper).

   Exports (all (rootEl, game, data) -> {unmount}, like mount):
     mountDriftResults, mountTimeAttackResults, mountDragTimeslip
     (alias mountDragResults), mountSpecialEventResults (alias
     mountMedalResults), mountCareerStandings (alias
     mountChampionshipStandings), mountModeResults (dispatcher on
     data.mode/family/kind, falls back to mount()).
   Actions: data.actions [{label, primary, onClick}] overrides the
   default row; otherwise Retry/Next/Replay/Exit are wired from
   data.onRetry/onNext/... or game.retry|restart|startRace(config),
   game.nextEvent|nextRound|continueCareer, game.startReplay,
   game.toMenu — unavailable ones render disabled, as in mount().
   ===================================================================== */

const MODE_STYLE = `
.ac-mr-hero-note{font-size:10px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#9a9a9a;margin-top:3px}
.ac-mr-pos-col{display:flex;flex-direction:column;align-items:stretch}
.ac-mr-pos-col .ac-results-pos{flex:1}
.ac-mr-pos-col .ac-mr-hero-note{text-align:center}
.ac-results-stat b.ac-mr-neg{color:#ff5a4d}
.ac-results-stat b.ac-mr-pos{color:#57d977}
.ac-results-stat b.ac-mr-amber{color:#ffb300}
.ac-mr-bar{margin:14px 0 2px}
.ac-mr-bar-head{display:flex;justify-content:space-between;gap:12px;font-size:10px;font-weight:700;
  letter-spacing:.22em;text-transform:uppercase;color:#9a9a9a}
.ac-mr-bar-head b{color:#fff}
.ac-mr-bar-track{height:8px;margin-top:6px;background:#23232a;border:1px solid #2e2e34}
.ac-mr-bar-fill{height:100%;background:var(--ac-sess);max-width:100%}
.ac-mr-bar-fill.ac-mr-done{background:#45a331}
.ac-mr-medals{display:flex;gap:8px;margin-top:16px}
.ac-mr-medal{flex:1 1 0;padding:14px 10px 12px;text-align:center;background:#1d1c22;border:1px solid #2e2e34;opacity:.55}
.ac-mr-medal.ac-mr-earned{opacity:1;border-color:#4a4a54;box-shadow:inset 0 3px 0 var(--ac-medal)}
.ac-mr-disc{width:54px;height:54px;margin:0 auto;border-radius:50%;background:var(--ac-medal);color:rgba(0,0,0,.72);
  display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;
  box-shadow:inset 0 0 0 4px rgba(0,0,0,.22),inset 0 0 0 6px rgba(255,255,255,.28)}
.ac-mr-medal-name{margin-top:9px;font-size:11px;font-weight:800;letter-spacing:.26em;text-transform:uppercase}
.ac-mr-medal-target{margin-top:3px;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-mr-medal-state{margin-top:3px;font-size:10px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#9a9a9a}
.ac-mr-medal.ac-mr-earned .ac-mr-medal-state{color:#fff}
.ac-mr-next{margin-top:10px;font-size:13px;color:#b5b5b5}
.ac-mr-next b{color:#fff}
.ac-mr-lanes{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}
.ac-mr-lane{background:#1d1c22;border:1px solid #2e2e34;border-top:3px solid #3a3a42;padding:14px 16px 10px;min-width:0}
.ac-mr-lane.ac-mr-winner{border-top-color:#e10600;background:rgba(225,6,0,.10)}
.ac-mr-lane-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.ac-mr-lane-name{font-size:17px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-mr-lane-car{color:#9a9a9a;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.ac-mr-win-tag{flex:none;background:#e10600;color:#fff;font-size:9px;font-weight:800;letter-spacing:.18em;padding:2px 7px}
.ac-mr-slip{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;margin-top:10px}
.ac-mr-slip td{padding:6px 0;border-bottom:1px solid #26262c;font-size:14px;text-align:right;white-space:nowrap}
.ac-mr-slip td:first-child{text-align:left;font-size:10px;font-weight:700;letter-spacing:.2em;
  text-transform:uppercase;color:#9a9a9a}
.ac-mr-slip tr.ac-mr-et td{font-size:22px;font-weight:800;padding:9px 0}
.ac-mr-slip tr.ac-mr-et td:first-child{font-size:10px}
.ac-mr-slip td.ac-mr-red{color:#ff5a4d;font-weight:800}
.ac-mr-slip td.ac-mr-green{color:#57d977;font-weight:700}
.ac-mr-note{margin-top:10px;font-size:12px;color:#9a9a9a}
@media (max-width:700px){.ac-mr-lanes{grid-template-columns:1fr}.ac-mr-medals{flex-direction:column}
  .ac-mr-medal{display:flex;align-items:center;gap:14px;text-align:left;padding:10px 14px}
  .ac-mr-disc{width:40px;height:40px;font-size:17px;margin:0;flex:none}.ac-mr-medal-name{margin-top:0}}
`;

/* ---------- plain-data coercion (defensive; aliases per recon terms) ---------- */

function mrObj(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
function mrArr(v) { return Array.isArray(v) ? v.filter((r) => r && typeof r === 'object') : []; }
function mrStr(...vals) {
  for (const v of vals) if (typeof v === 'string' && v.trim()) return v.trim();
  return '';
}
function mrInt(v) { return Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : '—'; }
function mrPts(v) { return Number.isFinite(v) ? `${mrInt(v)} pt` : '—'; }
function mrSec(v, signed) {
  if (!Number.isFinite(v)) return '—';
  const sign = v < 0 ? '−' : (signed && v > 0 ? '+' : '');
  return `${sign}${Math.abs(v).toFixed(3)}`;
}
function mrDuration(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '—';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m > 0 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)}s`;
}
function mrSpeed(lane) {
  const kmh = num(lane.trapSpeedKmh, lane.speedKmh, lane.trapKmh, lane.topSpeedKmh);
  if (kmh != null) return `${kmh.toFixed(1)} km/h`;
  const mph = num(lane.trapSpeedMph, lane.speedMph, lane.trapMph);
  return mph != null ? `${mph.toFixed(1)} mph` : '—';
}
function mrCarTrack(data, config) {
  const car = mrStr(data.carName, data.car, config && (config.carName || prettifyId(config.carId)));
  const track = mrStr(data.trackName, data.track, config && (config.trackName || prettifyId(config.trackId)));
  return [car, track].filter(Boolean).join('  ·  ');
}
function mrConfig(game, data) {
  return (data.config && typeof data.config === 'object') ? data.config
    : (game.config || game.lastConfig || game.currentConfig || game.raceConfig || undefined);
}

/* Medal normalisation: 'gold'|'silver'|'bronze'|3|2|1|0|null. */
const MR_MEDALS = [
  { key: 'bronze', label: 'Bronze', letter: 'B', color: '#b87333', rank: 1 },
  { key: 'silver', label: 'Silver', letter: 'S', color: '#c9ccd1', rank: 2 },
  { key: 'gold', label: 'Gold', letter: 'G', color: '#e8b33c', rank: 3 },
];
function mrMedalKey(v) {
  if (Number.isFinite(v)) return (MR_MEDALS.find((m) => m.rank === v) || {}).key || null;
  const k = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return MR_MEDALS.some((m) => m.key === k) ? k : null;
}
function mrTargets(data) {
  const t = mrObj(data.targets || data.thresholds || data.medals);
  const out = {};
  for (const m of MR_MEDALS) {
    out[m.key] = num(t[m.key], data[`${m.key}Target`], data[`${m.key}Pts`], data[`${m.key}Ms`]);
  }
  return MR_MEDALS.some((m) => out[m.key] != null) ? out : null;
}
/* higher=true: score families (drift/TA); false: time/position families. */
function mrEarnedMedal(value, targets, higher) {
  if (!Number.isFinite(value) || !targets) return null;
  let earned = null;
  for (const m of MR_MEDALS) {
    const t = targets[m.key];
    if (t != null && (higher ? value >= t : value <= t)) earned = m.key;
  }
  return earned;
}

/* ---------- shared mode shell: kicker / hero / verdict / stats / actions ---------- */

function mrScreen(rootEl, game, data, opts) {
  const s = shell(rootEl, 'ac-results', opts.aria, opts.mode);
  if (opts.color) s.wrap.style.setProperty('--ac-sess', opts.color);
  const style = el('style');
  style.textContent = MODE_STYLE;
  s.wrap.appendChild(style);
  const card = el('div', 'ac-results-card');
  s.wrap.appendChild(card);

  const kicker = el('div', 'ac-results-kicker');
  kicker.append(el('b', null, opts.kicker),
    document.createTextNode(opts.kickerSub ? `  ·  ${opts.kickerSub}` : ''));
  card.appendChild(kicker);

  const head = el('div', 'ac-results-head');
  const posCol = el('div', 'ac-mr-pos-col');
  posCol.appendChild(el('div', 'ac-results-pos', opts.hero));
  if (opts.heroNote) posCol.appendChild(el('div', 'ac-mr-hero-note', opts.heroNote));
  head.appendChild(posCol);
  const verdict = el('div', 'ac-results-verdict');
  verdict.appendChild(el('h1', null, opts.title));
  if (opts.sub) verdict.appendChild(el('div', 'ac-results-sub', opts.sub));
  head.appendChild(verdict);
  card.appendChild(head);

  const stats = el('div', 'ac-results-stats');
  const stat = (label, value, cls) => {
    if (value == null || value === '—') return;
    const d = el('div', 'ac-results-stat');
    d.append(el('span', null, label), el('b', cls || null, value));
    stats.appendChild(d);
  };
  const finish = (buildActions) => {
    if (stats.childNodes.length && !stats.parentNode) card.insertBefore(stats, card.children[2] || null);
    const actions = el('div', 'ac-results-actions');
    let primaryBtn = null;
    const add = (label, primary, fn, available, title) => {
      const b = makeButton(label, primary, () => { s.unmount(); fn(); }, available, title);
      if (primary && !primaryBtn) primaryBtn = b;
      actions.appendChild(b);
    };
    buildActions(add);
    card.appendChild(actions);
    wireArrowNav(s, s.wrap);
    s.onKey((e) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)
          && primaryBtn && !primaryBtn.disabled) { e.preventDefault(); primaryBtn.click(); }
    });
    requestAnimationFrame(() => {
      const target = (primaryBtn && !primaryBtn.disabled) ? primaryBtn
        : actions.querySelector('button.ac-btn:not(:disabled)');
      if (!s.dead && target) target.focus({ preventScroll: true });
    });
    return { unmount: s.unmount };
  };
  return { s, card, stat, finish };
}

/* Default action row; data.actions [{label,primary,onClick}] overrides. */
function mrActions(game, data, config, labels) {
  return (add) => {
    const custom = Array.isArray(data.actions)
      ? data.actions.filter((a) => a && typeof a.label === 'string' && a.label.trim()) : [];
    if (custom.length) {
      custom.forEach((a, i) => {
        const fn = typeof a.onClick === 'function' ? a.onClick
          : (typeof a.fn === 'function' ? a.fn : null);
        add(a.label, a.primary != null ? !!a.primary : i === 0,
          fn ? () => fn() : () => {}, !!fn, 'Not available');
      });
      return;
    }
    const pick = (...fns) => fns.find((f) => typeof f === 'function');
    const retry = pick(data.onRetry, game.retry, game.restart);
    const next = pick(data.onNext, game.nextEvent, game.nextRound, game.continueCareer, game.next);
    if (labels.next) {
      add(labels.next, true, next ? () => next.call(game) : () => {}, !!next, 'Not available');
    }
    add(labels.retry, !labels.next,
      retry ? () => retry.call(game)
        : (typeof game.startRace === 'function' ? () => game.startRace(config) : () => {}),
      !!retry || typeof game.startRace === 'function');
    add('Replay', false,
      typeof game.startReplay === 'function' ? () => game.startReplay() : () => {},
      typeof game.startReplay === 'function', 'Replay not available');
    add(labels.exit || 'Exit', false,
      typeof game.toMenu === 'function' ? () => game.toMenu() : () => {},
      typeof game.toMenu === 'function');
  };
}

/* Progress bar (level / points goal). frac is clamped; null hides it. */
function mrBar(card, label, valueText, frac, done) {
  if (!Number.isFinite(frac)) return;
  const wrap = el('div', 'ac-mr-bar');
  const head = el('div', 'ac-mr-bar-head');
  head.append(el('span', null, label), el('b', null, valueText));
  const track = el('div', 'ac-mr-bar-track');
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-valuenow', String(Math.round(Math.min(1, Math.max(0, frac)) * 100)));
  const fill = el('div', done ? 'ac-mr-bar-fill ac-mr-done' : 'ac-mr-bar-fill');
  fill.style.width = `${Math.min(100, Math.max(0, frac * 100)).toFixed(1)}%`;
  track.appendChild(fill);
  wrap.append(head, track);
  card.appendChild(wrap);
}

/* B/S/G threshold row + "to next medal" line. format(value)->string,
   shortfall(nextTarget)->string|null describes the gap in words. */
function mrMedalRow(card, targets, earnedKey, format, shortfall) {
  if (!targets) return;
  const earnedRank = (MR_MEDALS.find((m) => m.key === earnedKey) || { rank: 0 }).rank;
  const row = el('div', 'ac-mr-medals');
  for (const m of MR_MEDALS) {
    const got = m.rank <= earnedRank && earnedRank > 0;
    const cell = el('div', got ? 'ac-mr-medal ac-mr-earned' : 'ac-mr-medal');
    cell.style.setProperty('--ac-medal', m.color);
    cell.appendChild(el('div', 'ac-mr-disc', m.letter));
    const text = el('div');
    text.append(el('div', 'ac-mr-medal-name', m.label),
      el('div', 'ac-mr-medal-target', targets[m.key] != null ? format(targets[m.key]) : '—'),
      el('div', 'ac-mr-medal-state',
        got ? (m.key === earnedKey ? 'Earned' : 'Cleared') : 'Not reached'));
    cell.appendChild(text);
    row.appendChild(cell);
  }
  card.appendChild(row);
  const next = MR_MEDALS.find((m) => m.rank === earnedRank + 1 && targets[m.key] != null);
  if (next && typeof shortfall === 'function') {
    const gap = shortfall(next);
    if (gap) {
      const p = el('div', 'ac-mr-next');
      p.append(document.createTextNode('Next medal: '), el('b', null, next.label),
        document.createTextNode(` — ${gap}`));
      card.appendChild(p);
    }
  }
}

/* Simple classification-style table from [header, cls] cols + row cell arrays. */
function mrTable(card, cols, rows, rowCls) {
  if (!rows.length) return;
  const table = el('table', 'ac-results-table');
  const thead = el('thead'), htr = el('tr');
  for (const [label, cls] of cols) htr.appendChild(el('th', cls, label));
  thead.appendChild(htr);
  table.appendChild(thead);
  const tbody = el('tbody');
  rows.forEach((cells, i) => {
    const tr = el('tr', (rowCls && rowCls(i)) || null);
    cells.forEach((cell, j) => {
      const isObj = cell && typeof cell === 'object';
      tr.appendChild(el('td', isObj ? (cell.cls || null) : (cols[j] && cols[j][1] ? cols[j][1] : null),
        isObj ? cell.text : cell));
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  card.appendChild(table);
}

/* ---------- 1. Drift score results ----------
   data: {score|points, level, bestChain|bestBonus, bestCombo|maxCombo,
     chainsBanked, chainsVoided, durationSec|timeSurvivedSec, personalBest,
     isPersonalBest, nextLevelPoints|levelProgress:{points,next},
     targets:{bronze,silver,gold}, medal, carName, trackName,
     chains:[{points, combo, status:'banked'|'void', reason}]} */
export function mountDriftResults(rootEl, game, data) {
  game = game || {}; data = mrObj(data);
  const config = mrConfig(game, data);
  const score = num(data.score, data.points, data.totalPoints, data.finalScore);
  const level = num(data.level, data.finalLevel);
  const bestChain = num(data.bestChain, data.bestBonus, data.longestChain, data.bestChainPoints);
  const bestCombo = num(data.bestCombo, data.maxCombo, data.combo, data.highestCombo);
  const banked = num(data.chainsBanked, data.bankedChains, data.banked);
  const voided = num(data.chainsVoided, data.voidedChains, data.voided);
  const duration = num(data.durationSec, data.timeSurvivedSec, data.survivedSec, data.elapsedSec);
  const pb = num(data.personalBest, data.bestScore, data.previousBest);
  const isPb = data.isPersonalBest === true || (score != null && pb != null && score > pb);
  const targets = mrTargets(data);
  const medal = mrMedalKey(data.medal) || mrEarnedMedal(score, targets, true);
  const medalLabel = (MR_MEDALS.find((m) => m.key === medal) || {}).label;

  const ui = mrScreen(rootEl, game, data, {
    aria: 'Drift results', mode: 'drift', color: '#e8710a', kicker: 'Drift',
    kickerSub: mrCarTrack(data, config),
    hero: score != null ? mrInt(score) : '—', heroNote: 'Points',
    title: 'Drift Results',
    sub: medalLabel ? `${medalLabel} medal earned.`
      : isPb ? 'New personal best.'
      : score != null ? 'Run complete — chain banked, timer out.' : 'Session complete.',
  });
  ui.stat('Level Reached', level != null ? `Level ${Math.round(level)}` : null);
  ui.stat('Best Chain', bestChain != null ? `+${mrInt(bestChain)}` : null, 'ac-mr-pos');
  ui.stat('Best Combo', bestCombo != null ? `${Math.round(bestCombo)} combo` : null);
  ui.stat('Chains Banked', banked != null ? mrInt(banked) : null);
  ui.stat('Chains Voided', voided != null ? mrInt(voided) : null, voided > 0 ? 'ac-mr-amber' : '');
  ui.stat('Time Survived', duration != null ? mrDuration(duration) : null);
  if (pb != null && score != null && !isPb) ui.stat('Personal Best', mrInt(pb));
  else if (isPb && pb != null && score != null) {
    ui.stat('Previous Best', mrInt(pb), 'ac-mr-pos');
  }

  const prog = mrObj(data.levelProgress);
  const nextPts = num(data.nextLevelPoints, prog.next, prog.nextLevelPoints);
  const progPts = num(prog.points, prog.current, score);
  if (nextPts != null && nextPts > 0 && progPts != null) {
    mrBar(ui.card, level != null ? `Progress to Level ${Math.round(level) + 1}` : 'Level Progress',
      `${mrInt(progPts)} / ${mrInt(nextPts)} pt`, progPts / nextPts, progPts >= nextPts);
  }

  const chains = mrArr(data.chains);
  if (chains.length) {
    mrTable(ui.card,
      [['Chain', ''], ['Points', ''], ['Combo', 'ac-hide-sm'], ['Result', 'ac-l']],
      chains.map((c, i) => {
        const pts = num(c.points, c.chainPoints, c.bonus);
        const isVoid = c.voided === true || /void|lost|spin|off|wall/i.test(mrStr(c.status, c.result));
        const reason = mrStr(c.reason);
        return [i + 1,
          pts != null ? `${isVoid ? '' : '+'}${mrInt(pts)}` : '—',
          num(c.combo) != null ? `${Math.round(c.combo)}` : '—',
          { text: isVoid ? `Void${reason ? ` — ${reason}` : ''}` : 'Banked',
            cls: isVoid ? 'ac-l ac-results-dnf' : 'ac-l' }];
      }));
  } else if (score == null && level == null) {
    ui.card.appendChild(el('div', 'ac-results-empty', 'No drift score recorded.'));
  }

  mrMedalRow(ui.card, targets, medal, mrPts,
    (next) => (score != null ? `${mrInt(Math.max(0, targets[next.key] - score))} pt to go` : null));
  return ui.finish(mrActions(game, data, config, { retry: 'Drive Again' }));
}

/* ---------- 2. Time Attack results ----------
   data: {score|points, laps|lapsCompleted, checkpoints|gatesCleared,
     bestLapMs, lastLapMs, penaltyPoints|penalties (number|array),
     gatePoints|bonusPoints, bestGatePoints, durationSec, personalBest,
     endReason, targets, medal, carName, trackName,
     gates|checkpointsList:[{lap, gate|sector, points, bonusSec,
       sectorTimeMs, improvementSec, penalty}]} */
export function mountTimeAttackResults(rootEl, game, data) {
  game = game || {}; data = mrObj(data);
  const config = mrConfig(game, data);
  const score = num(data.score, data.points, data.totalPoints, data.finalScore);
  const laps = num(data.lapsCompleted, data.laps, data.completedLaps);
  const gates = mrArr(data.gates || data.checkpointList || data.checkpointsList);
  const gateCount = num(data.checkpoints, data.gatesCleared, data.checkpointsCleared)
    ?? (gates.length || null);
  let penalties = num(data.penaltyPoints, data.penaltiesTotal);
  if (penalties == null && Number.isFinite(data.penalties)) penalties = data.penalties;
  if (penalties == null && Array.isArray(data.penalties)) {
    penalties = data.penalties.reduce((sum, p) => sum + (Number.isFinite(p) ? p
      : (num(mrObj(p).points, mrObj(p).penalty) || 0)), 0) || null;
  }
  if (penalties != null) penalties = -Math.abs(penalties);
  const gatePts = num(data.gatePoints, data.bonusPoints)
    ?? (gates.length ? gates.reduce((s, g) => s + (num(g.points, g.gatePoints) || 0), 0) : null);
  const bestGate = num(data.bestGatePoints)
    ?? (gates.length ? Math.max(...gates.map((g) => num(g.points, g.gatePoints) ?? -Infinity)) : null);
  const bestLapMs = num(data.bestLapMs);
  const pb = num(data.personalBest, data.bestScore, data.previousBest);
  const isPb = data.isPersonalBest === true || (score != null && pb != null && score > pb);
  const targets = mrTargets(data);
  const medal = mrMedalKey(data.medal) || mrEarnedMedal(score, targets, true);
  const medalLabel = (MR_MEDALS.find((m) => m.key === medal) || {}).label;
  const reason = mrStr(data.endReason, data.reason);

  const ui = mrScreen(rootEl, game, data, {
    aria: 'Time Attack results', mode: 'hotlap', color: '#2b7cd3', kicker: 'Time Attack',
    kickerSub: mrCarTrack(data, config),
    hero: score != null ? mrInt(score) : '—', heroNote: 'Points',
    title: 'Time Attack Results',
    sub: medalLabel ? `${medalLabel} medal earned.`
      : isPb ? 'New personal best.'
      : reason || 'Clock expired before the next checkpoint.',
  });
  ui.stat('Laps Completed', laps != null ? mrInt(laps) : null);
  ui.stat('Checkpoints', gateCount != null ? mrInt(gateCount) : null);
  ui.stat('Gate Points', gatePts != null ? `+${mrInt(gatePts)}` : null, 'ac-mr-pos');
  ui.stat('Best Gate', Number.isFinite(bestGate) ? `+${mrInt(bestGate)} pt` : null);
  ui.stat('Penalties', penalties != null && penalties !== 0 ? mrInt(penalties) : null, 'ac-mr-neg');
  ui.stat('Best Lap', bestLapMs > 0 ? formatLapTime(bestLapMs) : null);
  ui.stat('Time Survived',
    num(data.durationSec, data.timeSurvivedSec, data.elapsedSec) != null
      ? mrDuration(num(data.durationSec, data.timeSurvivedSec, data.elapsedSec)) : null);
  if (pb != null && score != null) ui.stat(isPb ? 'Previous Best' : 'Personal Best', mrInt(pb));

  if (gates.length) {
    const CAP = 36;
    const shown = gates.slice(-CAP);
    if (gates.length > CAP) {
      ui.card.appendChild(el('div', 'ac-mr-note',
        `Showing the last ${CAP} of ${gates.length} checkpoints.`));
    }
    mrTable(ui.card,
      [['Lap', ''], ['Gate', ''], ['Points', ''], ['Bonus Time', ''],
       ['Sector', 'ac-hide-sm'], ['Improvement', 'ac-hide-sm']],
      shown.map((g, i) => {
        const pts = num(g.points, g.gatePoints);
        const bonus = num(g.bonusSec, g.timeBonusSec, g.bonusTimeSec);
        const improve = num(g.improvementSec, g.improveSec);
        return [num(g.lap) != null ? Math.round(g.lap) : '—',
          num(g.gate, g.sector, g.checkpoint) != null
            ? Math.round(num(g.gate, g.sector, g.checkpoint)) : (i % 3) + 1,
          { text: pts != null ? `+${mrInt(pts)}` : '—', cls: pts > 0 ? 'ac-mr-pos' : null },
          bonus != null ? `+${bonus.toFixed(1)}s` : '—',
          num(g.sectorTimeMs) > 0 ? formatLapTime(g.sectorTimeMs) : '—',
          { text: improve != null ? `${improve >= 0 ? '−' : '+'}${Math.abs(improve).toFixed(3)}s` : '—',
            cls: improve > 0 ? 'ac-hide-sm ac-mr-pos' : 'ac-hide-sm' },
        ];
      }));
  } else if (score == null && laps == null) {
    ui.card.appendChild(el('div', 'ac-results-empty', 'No Time Attack score recorded.'));
  }

  mrMedalRow(ui.card, targets, medal, mrPts,
    (next) => (score != null ? `${mrInt(Math.max(0, targets[next.key] - score))} pt to go` : null));
  return ui.finish(mrActions(game, data, config, { retry: 'Drive Again' }));
}

/* ---------- 3. Drag timeslip ----------
   data: {distanceM|distanceLabel, winner:'player'|'opponent'|name,
     player:{...lane}, opponent:{...lane}  (or lanes:[left,right], or
     flat playerEtSec/opponentEtSec/...), series:{playerWins,
     opponentWins, bestOf}, carName, trackName}
   lane: {name, carName|car, reactionSec|rtSec, etSec|elapsedSec,
     trapSpeedKmh|trapSpeedMph, redLight|foul|falseStart, dialInSec,
     splits:[{label, timeSec, speedKmh}] | {'60ft':sec,...}} */
const MR_SPLIT_ORDER = ['60 ft', '330 ft', '1/8 mi', '1000 ft', '1/4 mi', '400 m', '1000 m'];
function mrSplitLabel(raw) {
  const k = String(raw || '').toLowerCase().replace(/[\s_-]+/g, '');
  const map = {
    '60ft': '60 ft', '60': '60 ft', '330ft': '330 ft', '330': '330 ft',
    '18mi': '1/8 mi', 'eighth': '1/8 mi', 'eighthmile': '1/8 mi', '201m': '1/8 mi',
    '1000ft': '1000 ft', '1000': '1000 ft', '14mi': '1/4 mi', 'quarter': '1/4 mi',
    'quartermile': '1/4 mi', '402m': '1/4 mi', '400m': '400 m', '1000m': '1000 m',
  };
  return map[k] || mrStr(raw) || null;
}
function mrLane(raw, fallbackName, flat, prefix) {
  const lane = mrObj(raw);
  const get = (keys) => num(...keys.map((k) => lane[k]),
    ...keys.map((k) => flat[prefix + k[0].toUpperCase() + k.slice(1)]));
  const splits = {};
  const addSplit = (label, timeSec, speedKmh) => {
    const l = mrSplitLabel(label);
    if (l && Number.isFinite(timeSec)) splits[l] = { timeSec, speedKmh: num(speedKmh) };
  };
  if (Array.isArray(lane.splits)) {
    for (const sp of lane.splits) {
      const o = mrObj(sp);
      addSplit(o.label || o.name || o.distance, num(o.timeSec, o.etSec, o.time), o.speedKmh);
    }
  } else if (lane.splits && typeof lane.splits === 'object') {
    for (const [k, v] of Object.entries(lane.splits)) {
      addSplit(k, Number.isFinite(v) ? v : num(mrObj(v).timeSec, mrObj(v).etSec), mrObj(v).speedKmh);
    }
  }
  for (const [field, label] of [['split60Sec', '60 ft'], ['split330Sec', '330 ft'],
      ['eighthSec', '1/8 mi'], ['split1000Sec', '1000 ft'], ['quarterSec', '1/4 mi']]) {
    if (Number.isFinite(lane[field])) addSplit(label, lane[field]);
  }
  const rt = get(['reactionSec', 'rtSec', 'reactionTimeSec', 'reaction']);
  const et = get(['etSec', 'elapsedSec', 'elapsedTimeSec', 'et']);
  const dial = get(['dialInSec', 'dialSec', 'dialIn']);
  return {
    name: mrStr(lane.name, lane.driver, flat[`${prefix}Name`]) || fallbackName,
    car: mrStr(lane.carName, lane.car, flat[`${prefix}CarName`], flat[`${prefix}Car`]),
    rt, et, dial, splits,
    trap: lane.trapSpeedKmh != null || lane.speedKmh != null || lane.trapKmh != null
      || lane.trapSpeedMph != null || lane.speedMph != null ? mrSpeed(lane)
      : mrSpeed({ trapSpeedKmh: flat[`${prefix}TrapSpeedKmh`], trapSpeedMph: flat[`${prefix}TrapSpeedMph`] }),
    foul: lane.redLight === true || lane.foul === true || lane.falseStart === true
      || flat[`${prefix}RedLight`] === true || (rt != null && rt < 0),
    total: (rt != null && et != null) ? Math.max(0, rt) + et : null,
    pkg: (rt != null && et != null && dial != null) ? Math.max(0, rt) + (et - dial) : null,
    breakout: dial != null && et != null && et < dial,
  };
}
export function mountDragTimeslip(rootEl, game, data) {
  game = game || {}; data = mrObj(data);
  const config = mrConfig(game, data);
  const lanesIn = Array.isArray(data.lanes) ? data.lanes : [];
  const player = mrLane(data.player || lanesIn[0], 'You', data, 'player');
  const opponent = mrLane(data.opponent || data.rival || lanesIn[1], 'Opponent', data, 'opponent');
  player.isPlayer = true;

  // Winner: explicit data.winner wins; else foul loses, bracket breakout
  // loses, else lowest RT+ET (heads-up) or lowest package (dial-in).
  let winner = null;
  const wRaw = typeof data.winner === 'string' ? data.winner.trim().toLowerCase() : '';
  if (wRaw === 'player' || wRaw === 'you' || wRaw === player.name.toLowerCase()) winner = player;
  else if (wRaw === 'opponent' || wRaw === 'rival' || wRaw === opponent.name.toLowerCase()) winner = opponent;
  else if (player.foul !== opponent.foul) winner = player.foul ? opponent : player;
  else if (!player.foul && player.breakout !== opponent.breakout) {
    winner = player.breakout ? opponent : player;
  } else {
    const key = (l) => (player.dial != null && opponent.dial != null && l.pkg != null) ? l.pkg : l.total;
    if (key(player) != null && key(opponent) != null && key(player) !== key(opponent)) {
      winner = key(player) < key(opponent) ? player : opponent;
    }
  }
  const loser = winner === player ? opponent : (winner === opponent ? player : null);
  const margin = (winner && loser && winner.total != null && loser.total != null
    && !winner.foul && !loser.foul) ? Math.abs(loser.total - winner.total) : null;
  const distLabel = mrStr(data.distanceLabel)
    || (num(data.distanceM) != null ? `${mrInt(data.distanceM)} m` : 'Drag');
  const series = mrObj(data.series);
  const pWins = num(series.playerWins, data.playerWins, series.wins);
  const oWins = num(series.opponentWins, data.opponentWins, series.losses);

  const ui = mrScreen(rootEl, game, data, {
    aria: 'Drag race timeslip', mode: 'race', color: '#e10600', kicker: 'Drag',
    kickerSub: [distLabel, mrStr(data.trackName, config && config.trackName)].filter(Boolean).join('  ·  '),
    hero: winner ? (winner === player ? 'WIN' : 'LOSS') : '—',
    heroNote: distLabel,
    title: winner ? (winner === player ? 'You win' : `${winner.name} wins`) : 'Drag Results',
    sub: player.foul ? 'Red light — you left before the green.'
      : opponent.foul ? `${opponent.name} red-lit.`
      : margin != null ? `Margin ${margin.toFixed(3)}s at the stripe.`
      : 'Timeslip below.',
  });
  ui.stat('Your ET', player.et != null ? `${mrSec(player.et)}s` : null);
  ui.stat('Your Reaction', player.rt != null ? `${mrSec(player.rt)}s` : null,
    player.foul ? 'ac-mr-neg' : (player.rt != null && player.rt <= 0.1 ? 'ac-mr-pos' : ''));
  ui.stat('Trap Speed', player.trap !== '—' ? player.trap : null);
  ui.stat('Margin', margin != null ? `${margin.toFixed(3)}s` : null);
  if (pWins != null || oWins != null) {
    ui.stat('Series', `${pWins ?? 0} – ${oWins ?? 0}${num(series.bestOf) ? ` (best of ${Math.round(series.bestOf)})` : ''}`);
  }

  const splitLabels = MR_SPLIT_ORDER.filter((l) => player.splits[l] || opponent.splits[l])
    .concat([...new Set([...Object.keys(player.splits), ...Object.keys(opponent.splits)])]
      .filter((l) => !MR_SPLIT_ORDER.includes(l)));
  const lanesEl = el('div', 'ac-mr-lanes');
  for (const lane of [player, opponent]) {
    const col = el('div', lane === winner ? 'ac-mr-lane ac-mr-winner' : 'ac-mr-lane');
    const headRow = el('div', 'ac-mr-lane-head');
    const nameWrap = el('div');
    nameWrap.appendChild(el('div', 'ac-mr-lane-name', lane.name));
    if (lane.car) nameWrap.appendChild(el('div', 'ac-mr-lane-car', lane.car));
    headRow.appendChild(nameWrap);
    if (lane === winner) headRow.appendChild(el('span', 'ac-mr-win-tag', 'WINNER'));
    col.appendChild(headRow);

    const slip = el('table', 'ac-mr-slip');
    const tbody = el('tbody');
    const row = (label, value, cls, rowCls) => {
      const tr = el('tr', rowCls || null);
      tr.append(el('td', null, label), el('td', cls || null, value));
      tbody.appendChild(tr);
    };
    row('Reaction', lane.rt != null ? mrSec(lane.rt) : '—', lane.foul ? 'ac-mr-red' : 'ac-mr-green');
    if (lane.foul) row('Foul', 'RED LIGHT', 'ac-mr-red');
    for (const label of splitLabels) {
      const sp = lane.splits[label];
      row(label, sp ? mrSec(sp.timeSec) + (sp.speedKmh != null ? `  ·  ${sp.speedKmh.toFixed(0)} km/h` : '') : '—');
    }
    row('ET', lane.et != null ? mrSec(lane.et) : '—', null, 'ac-mr-et');
    row('Trap Speed', lane.trap);
    if (lane.dial != null) row('Dial-In', mrSec(lane.dial));
    if (lane.pkg != null) row('Package', mrSec(lane.pkg), lane.breakout ? 'ac-mr-red' : null);
    if (lane.breakout) row('Breakout', 'UNDER DIAL', 'ac-mr-red');
    if (lane.total != null) row('RT + ET', mrSec(lane.total));
    slip.appendChild(tbody);
    col.appendChild(slip);
    lanesEl.appendChild(col);
  }
  ui.card.appendChild(lanesEl);
  if (player.et == null && opponent.et == null) {
    ui.card.appendChild(el('div', 'ac-results-empty', 'No timeslip recorded.'));
  }
  return ui.finish(mrActions(game, data, config, { retry: 'Run Again' }));
}
export const mountDragResults = mountDragTimeslip;

/* ---------- 4. Special-event medal screen ----------
   data: {eventName|name, family|mode:'drift'|'timeattack'|'hotlap'|'race',
     carName, trackName, score|points | bestLapMs|timeMs |
     position|finishPosition (or result:{value,kind}), targets:{...},
     medal, previousMedal|bestMedal, personalBest, isPersonalBest,
     nextEventName} — direction inferred from family (score up, else down). */
export function mountSpecialEventResults(rootEl, game, data) {
  game = game || {}; data = mrObj(data);
  const config = mrConfig(game, data);
  const family = modeKey(mrStr(data.family, data.mode, data.kind, config && config.mode));
  const result = mrObj(data.result);
  let kind = modeKey(mrStr(data.resultKind, result.kind, data.unit));
  if (!['points', 'score', 'time', 'lap', 'position'].includes(kind)) {
    kind = (family === 'drift' || family === 'timeattack') ? 'points'
      : family === 'race' || family === 'quickrace' ? 'position' : 'time';
  }
  const higher = kind === 'points' || kind === 'score';
  const value = num(result.value, data.value,
    kind === 'points' ? num(data.score, data.points, data.totalPoints)
    : kind === 'position' ? num(data.position, data.finishPosition, data.playerPosition)
    : num(data.bestLapMs, data.timeMs, data.lapMs, data.resultMs));
  const targets = mrTargets(data)
    || (kind === 'position' ? { bronze: 3, silver: 2, gold: 1 } : null);
  const medal = mrMedalKey(data.medal) || mrEarnedMedal(value, targets, higher);
  const medalLabel = (MR_MEDALS.find((m) => m.key === medal) || {}).label;
  const prevMedal = mrMedalKey(data.previousMedal || data.bestMedal);
  const prevLabel = (MR_MEDALS.find((m) => m.key === prevMedal) || {}).label;
  const pb = num(data.personalBest, data.bestValue, data.previousBest);
  const isPb = data.isPersonalBest === true
    || (value != null && pb != null && (higher ? value > pb : value < pb));
  const format = (v) => (v == null ? '—'
    : kind === 'points' ? mrPts(v)
    : kind === 'position' ? `P${Math.round(v)}`
    : formatLapTime(v));
  const familyLabel = { drift: 'Drift', timeattack: 'Time Attack', hotlap: 'Hotlap',
    race: 'Race', quickrace: 'Race' }[family] || 'Special Event';
  const eventName = mrStr(data.eventName, data.name, data.title) || 'Special Event';

  const ui = mrScreen(rootEl, game, data, {
    aria: 'Special event results',
    mode: family === 'drift' ? 'drift' : family === 'timeattack' || family === 'hotlap' ? 'hotlap' : 'race',
    color: family === 'drift' ? '#e8710a'
      : family === 'timeattack' || family === 'hotlap' ? '#2b7cd3' : '#e10600',
    kicker: `Special Event · ${familyLabel}`,
    kickerSub: mrCarTrack(data, config),
    hero: medal ? medalLabel[0] : '—',
    heroNote: medal ? `${medalLabel} Medal` : 'No Medal',
    title: eventName,
    sub: medal ? `${medalLabel} medal earned${isPb ? ' — new personal best' : ''}.`
      : value != null ? 'No medal this time — targets below.' : 'Event complete.',
  });
  ui.stat(kind === 'points' ? 'Your Score' : kind === 'position' ? 'Finish' : 'Your Time',
    value != null ? format(value) : null);
  if (pb != null) ui.stat(isPb ? 'Previous Best' : 'Personal Best', format(pb));
  if (prevLabel && prevMedal !== medal) ui.stat('Best Medal Before', prevLabel);
  ui.stat('Family', familyLabel);
  if (mrStr(data.nextEventName)) ui.stat('Next Event', mrStr(data.nextEventName));

  mrMedalRow(ui.card, targets, medal, format, (next) => {
    if (value == null || targets[next.key] == null) return null;
    const t = targets[next.key];
    if (kind === 'points') return `${mrInt(Math.max(0, t - value))} pt to go`;
    if (kind === 'position') return `finish P${Math.round(t)} or better`;
    return `${((value - t) / 1000).toFixed(3)}s to find`;
  });
  if (!targets) {
    ui.card.appendChild(el('div', 'ac-results-empty', 'No medal targets for this event.'));
  }
  const hasNext = typeof data.onNext === 'function' || typeof game.nextEvent === 'function'
    || typeof game.nextRound === 'function' || typeof game.next === 'function';
  return ui.finish(mrActions(game, data, config,
    { retry: 'Retry Event', next: hasNext ? 'Next Event' : null }));
}
export const mountMedalResults = mountSpecialEventResults;

/* ---------- 5. Career championship standings ----------
   data: {seriesName|championshipName|title, seriesCode|tier,
     round|currentRound, totalRounds, pointsGoal|goalPoints, complete|final,
     nextRound:{name,trackName,carName}|nextEventName, carName,
     standings|entries:[{position, name, carName|car, points, wins,
       roundPoints:[n,...], isPlayer, gap}]} */
export function mountCareerStandings(rootEl, game, data) {
  game = game || {}; data = mrObj(data);
  const config = mrConfig(game, data);
  const raw = mrArr(data.standings || data.entries || data.drivers);
  const rows = raw.map((r, i) => ({
    position: num(r.position, r.pos),
    name: mrStr(r.name, r.driver) || `Driver ${i + 1}`,
    car: mrStr(r.carName, r.car) || prettifyId(r.carId),
    points: num(r.points, r.pts, r.totalPoints),
    wins: num(r.wins),
    isPlayer: r.isPlayer === true,
    gap: num(r.gap, r.gapPoints),
    roundPoints: Array.isArray(r.roundPoints) ? r.roundPoints
      : (Array.isArray(r.rounds) ? r.rounds : []),
  })).sort((a, b) => {
    if (a.position != null && b.position != null) return a.position - b.position;
    if (a.points != null && b.points != null) return b.points - a.points;
    return 0;
  });
  rows.forEach((r, i) => { if (r.position == null) r.position = i + 1; });
  const player = rows.find((r) => r.isPlayer) || null;
  const leader = rows[0] || null;
  const round = num(data.round, data.currentRound, data.roundsCompleted);
  const totalRounds = num(data.totalRounds, data.roundsTotal, data.rounds);
  const goal = num(data.pointsGoal, data.goalPoints, mrObj(data.goal).points);
  const playerPts = num(data.playerPoints, player && player.points);
  const complete = data.complete === true || data.final === true
    || (round != null && totalRounds != null && round >= totalRounds);
  const goalMet = goal != null && playerPts != null && playerPts >= goal;
  const seriesName = mrStr(data.seriesName, data.championshipName, data.title, data.name)
    || 'Championship';
  const nextRound = mrObj(data.nextRound);
  const nextText = [mrStr(nextRound.name, data.nextEventName),
    mrStr(nextRound.trackName, data.nextTrackName),
    mrStr(nextRound.carName, data.nextCarName)].filter(Boolean).join('  ·  ');

  const ui = mrScreen(rootEl, game, data, {
    aria: 'Championship standings', mode: 'career', color: '#e10600',
    kicker: mrStr(data.seriesCode, data.tier) ? `Career · ${mrStr(data.seriesCode, data.tier)}` : 'Career',
    kickerSub: round != null
      ? `Round ${Math.round(round)}${totalRounds != null ? ` of ${Math.round(totalRounds)}` : ''}` : '',
    hero: player ? `P${player.position}` : '—',
    heroNote: playerPts != null ? `${mrInt(playerPts)} Points` : 'Standings',
    title: seriesName,
    sub: complete && player && player.position === 1 ? 'Champion — you win the series.'
      : complete && leader ? `${leader.name} wins the series.`
      : goalMet ? 'Points goal met — series complete whenever you stop.'
      : player ? `You are ${ordinal(player.position)}${rows.length > 1 ? ` of ${rows.length}` : ''} in the standings.`
      : 'Championship standings.',
  });
  if (playerPts != null) ui.stat('Your Points', mrInt(playerPts));
  if (goal != null) {
    ui.stat('Points Goal', mrInt(goal), goalMet ? 'ac-mr-pos' : '');
    if (playerPts != null && !goalMet) ui.stat('To Goal', `${mrInt(goal - playerPts)} pt`);
  }
  if (player && leader && player !== leader && playerPts != null && leader.points != null) {
    ui.stat('Gap to Leader', `−${mrInt(leader.points - playerPts)} pt`, 'ac-mr-amber');
  }
  if (round != null) {
    ui.stat('Rounds', totalRounds != null ? `${Math.round(round)} / ${Math.round(totalRounds)}`
      : `${Math.round(round)}`);
  }
  if (nextText && !complete) ui.stat('Next Round', nextText);

  if (goal != null && goal > 0 && playerPts != null) {
    mrBar(ui.card, 'Series Points Goal', `${mrInt(playerPts)} / ${mrInt(goal)} pt`,
      playerPts / goal, goalMet);
  }

  if (rows.length) {
    const roundCols = Math.min(10, Math.max(0, ...rows.map((r) => r.roundPoints.length)));
    const showCar = rows.some((r) => r.car);
    const showWins = rows.some((r) => r.wins != null);
    const cols = [['Pos', ''], ['Driver', 'ac-l']];
    if (showCar) cols.push(['Car', 'ac-l ac-hide-sm']);
    for (let i = 0; i < roundCols; i++) cols.push([`R${i + 1}`, 'ac-hide-sm']);
    if (showWins) cols.push(['Wins', 'ac-hide-sm']);
    cols.push(['Points', ''], ['Gap', '']);
    mrTable(ui.card, cols, rows.map((r) => {
      const cells = [{ text: r.position, cls: 'ac-poscell' },
        { text: r.name + (r.isPlayer ? '  ·  YOU' : ''), cls: 'ac-l ac-driver' }];
      if (showCar) cells.push({ text: r.car || '—', cls: 'ac-l ac-car ac-hide-sm' });
      for (let i = 0; i < roundCols; i++) {
        cells.push({ text: Number.isFinite(r.roundPoints[i]) ? mrInt(r.roundPoints[i]) : '—',
          cls: 'ac-hide-sm' });
      }
      if (showWins) cells.push({ text: r.wins != null ? mrInt(r.wins) : '—', cls: 'ac-hide-sm' });
      cells.push({ text: r.points != null ? mrInt(r.points) : '—', cls: null });
      const gap = r.gap != null ? r.gap
        : (leader && r !== leader && r.points != null && leader.points != null
          ? r.points - leader.points : null);
      cells.push(r.position === 1 ? 'LEADER' : (gap != null ? `−${mrInt(Math.abs(gap))}` : '—'));
      return cells;
    }), (i) => [rows[i].isPlayer ? 'ac-player' : '', rows[i].position === 1 ? 'ac-p1' : '']
      .join(' ').trim() || null);
  } else {
    ui.card.appendChild(el('div', 'ac-results-empty', 'No championship standings available.'));
  }
  return ui.finish(mrActions(game, data, config,
    { retry: 'Restart Series', next: complete ? null : 'Next Round' }));
}
export const mountChampionshipStandings = mountCareerStandings;

/* Dispatcher: route on data.mode / data.family / data.kind. */
export function mountModeResults(rootEl, game, data) {
  const d = mrObj(data);
  const key = modeKey(mrStr(d.mode, d.family, d.kind, d.screen));
  if (key === 'drift') return mountDriftResults(rootEl, game, d);
  if (key === 'timeattack' || key === 'ta') return mountTimeAttackResults(rootEl, game, d);
  if (key === 'drag' || key === 'dragrace' || key === 'timeslip') {
    return mountDragTimeslip(rootEl, game, d);
  }
  if (key === 'specialevent' || key === 'specialevents' || key === 'special' || key === 'medal') {
    return mountSpecialEventResults(rootEl, game, d);
  }
  if (key === 'career' || key === 'championship' || key === 'standings') {
    return mountCareerStandings(rootEl, game, d);
  }
  return mount(rootEl, game, d);
}

/* =====================================================================
   Round-3 mode summary panels for the main results screen (mount()).
   Consumes the payload game._resultsData() spreads from _modeData():
     data.modeState (director.modeState: mode, sessionKind, score/points,
       penaltyPoints, targets, medal, championshipPoints, snapshot, tree,
       winnerIndex, round, rounds, wins, drag{distanceM, targetDistanceM,
       rtMs, etMs, packageMs, trapSpeedKmh, splits{60ft,330ft,eighth,
       1000ft,quarter} in ms, splitsList[], redLight, foul, breakout}),
     data.tree, data.medal, data.score, data.winnerIndex, data.seriesComplete,
     data.config (+ data.standings rows carrying the same drag/medal fields).
   Every field is optional / coerced defensively; all strings via textContent.
   ===================================================================== */

const SUMMARY_STYLE = `
.ac-sum-panel{margin-top:14px;padding:12px 14px 12px;background:#1d1c22;border:1px solid #2e2e34;
  border-left:3px solid var(--ac-sess)}
.ac-sum-panel *{box-sizing:border-box}
.ac-sum-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:8px;flex-wrap:wrap}
.ac-sum-title{font-size:10px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:#9a9a9a}
.ac-sum-sub{font-size:12px;color:#b5b5b5;text-align:right}
.ac-sum-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(116px,1fr));
  border-top:1px solid #2e2e34;border-bottom:1px solid #2e2e34}
.ac-sum-cell{padding:8px 12px 8px 0;min-width:0}
.ac-sum-cell+.ac-sum-cell{padding-left:12px;border-left:1px solid #2e2e34}
.ac-sum-cell span{display:block;font-size:10px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;
  color:#9a9a9a;white-space:nowrap}
.ac-sum-cell b{display:block;margin-top:2px;font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-sum-cell b.ac-mr-neg{color:#ff5a4d}
.ac-sum-cell b.ac-mr-pos{color:#57d977}
.ac-sum-cell b.ac-mr-amber{color:#ffb300}
.ac-sum-badges{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.ac-sum-badge{display:inline-block;padding:3px 9px;font-size:10px;font-weight:800;letter-spacing:.16em;
  text-transform:uppercase;background:#23232a;color:#fff;border:1px solid #3a3a42;white-space:nowrap}
.ac-sum-badge.ac-sum-win{background:#e10600;border-color:#e10600}
.ac-sum-badge.ac-sum-loss{background:#23232a;color:#b5b5b5}
.ac-sum-badge.ac-sum-foul{background:#e10600;border-color:#e10600;color:#fff}
.ac-sum-badge.ac-sum-break{background:#ffb300;border-color:#ffb300;color:#111}
.ac-sum-badge.ac-sum-pts{background:#e10600;border-color:#e10600;color:#fff}
.ac-sum-badge.ac-sum-neutral{background:#23232a;color:#b5b5b5}
.ac-sum-badge.ac-sum-gold{background:#e8b33c;border-color:#e8b33c;color:#1a1405}
.ac-sum-badge.ac-sum-silver{background:#c9ccd1;border-color:#c9ccd1;color:#16151b}
.ac-sum-badge.ac-sum-bronze{background:#b87333;border-color:#b87333;color:#160d05}
.ac-sum-splits{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));margin-top:10px;
  border-top:1px solid #2e2e34;border-bottom:1px solid #2e2e34}
.ac-sum-split{padding:7px 8px 7px 0;min-width:0}
.ac-sum-split+.ac-sum-split{padding-left:8px;border-left:1px solid #2e2e34}
.ac-sum-split span{display:block;font-size:9px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;
  color:#9a9a9a;white-space:nowrap}
.ac-sum-split b{display:block;margin-top:2px;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-sum-notes{margin-top:8px;font-size:12px;color:#b5b5b5}
.ac-sum-panel .ac-mr-medals{margin-top:12px}
.ac-sum-panel .ac-mr-next{margin-top:8px}
.ac-sum-panel .ac-mr-bar{margin:12px 0 2px}
@media (max-width:700px){
  .ac-sum-splits{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ac-sum-split:nth-child(odd){padding-left:0;border-left:0}
  .ac-sum-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ac-sum-sub{text-align:left}
}
`;

function srNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function srFirst(...vals) {
  for (const v of vals) { const n = srNum(v); if (n !== null) return n; }
  return null;
}
function srStr(...vals) {
  for (const v of vals) if (typeof v === 'string' && v.trim()) return v.trim();
  return '';
}
function srAsMs(v) {
  const n = srNum(v);
  return n === null ? null : n * 1000;
}
function srMedalKey(...vals) {
  for (const v of vals) {
    if (v === null || v === undefined || v === '') continue;
    const k = mrMedalKey(v);
    if (k) return k;
  }
  return null;
}

function srTargets(data, ms, config, snap) {
  const evA = mrObj(config && config.event);
  const evB = mrObj(ms.eventConfig);
  const candidates = [
    data.targets, ms.targets, snap.targets, data.thresholds, data.medals,
    config && config.targets, config && config.medals,
    evA.targets, evA.medals, evB.targets, evB.medals,
    config && config.special && config.special.targets,
    ms.career && ms.career.targets, ms.special && ms.special.targets,
  ];
  for (const c of candidates) {
    if (!c) continue;
    let t = null;
    if (Array.isArray(c)) t = { bronze: srNum(c[0]), silver: srNum(c[1]), gold: srNum(c[2]) };
    else if (typeof c === 'object') t = { bronze: srNum(c.bronze), silver: srNum(c.silver), gold: srNum(c.gold) };
    if (t && (t.bronze !== null || t.silver !== null || t.gold !== null)) return t;
  }
  const flat = {
    bronze: srFirst(data.bronzeTarget, data.bronzePts, data.bronzeMs, data.bronze),
    silver: srFirst(data.silverTarget, data.silverPts, data.silverMs, data.silver),
    gold: srFirst(data.goldTarget, data.goldPts, data.goldMs, data.gold),
  };
  return (flat.bronze !== null || flat.silver !== null || flat.gold !== null) ? flat : null;
}

/* Drag split definitions: 60 ft / 330 ft / 1/8 mi / 1000 ft / 1/4 mi. */
const SR_SPLITS = [
  { key: '60ft', label: '60 ft', dist: 18.288, alias: ['60ft', '60', '60feet', '18m'] },
  { key: '330ft', label: '330 ft', dist: 100.584, alias: ['330ft', '330', '330feet', '100m'] },
  { key: 'eighth', label: '1/8 mi', dist: 201.168, alias: ['eighth', '18mi', 'eighthmile', '201m', '18'] },
  { key: '1000ft', label: '1000 ft', dist: 304.8, alias: ['1000ft', '1000', '1000feet', '304m', '305m'] },
  { key: 'quarter', label: '1/4 mi', dist: 402.336, alias: ['quarter', '14mi', 'quartermile', '402m', '14', '400m'] },
];
function srSplitMatch(raw, split) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.abs(raw - split.dist) < 0.6;
  const k = modeKey(String(raw || ''));
  if (!k) return false;
  if (split.alias.includes(k)) return true;
  const n = parseFloat(k);
  if (!Number.isFinite(n)) return false;
  return Math.abs(n - split.dist) < 0.6 || Math.abs(n / 1000 - split.dist) < 0.6;
}
function srSplitFrom(src, split) {
  if (!src || typeof src !== 'object') return null;
  const outMs = (v) => {
    const n = srNum(v);
    if (n !== null) return n;
    const o = mrObj(v);
    return srFirst(o.etMs, o.timeMs, o.ms, srAsMs(o.etSec), srAsMs(o.timeSec), srAsMs(o.time));
  };
  const obj = src.splits;
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj)) {
      if (!srSplitMatch(k, split)) continue;
      const n = outMs(v);
      if (n !== null) return n;
    }
  }
  const lists = [src.splitsList, Array.isArray(src.splits) ? src.splits : null];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const sp of list) {
      if (!sp || typeof sp !== 'object') continue;
      const sd = srNum(sp.distanceM);
      if ((sd !== null && Math.abs(sd - split.dist) < 0.6)
          || srSplitMatch(sp.name ?? sp.label ?? sp.key, split)) {
        const n = outMs(sp);
        if (n !== null) return n;
      }
    }
  }
  return null;
}

function summaryDragStats(data, ms, snap, drag, playerRow, config) {
  const standings = Array.isArray(data.standings)
    ? data.standings.filter((r) => r && typeof r === 'object') : [];
  const row = playerRow || standings.find((r) => r.isPlayer) || {};
  const idxRaw = srFirst(data.playerIndex, row.index);
  let pIdx = idxRaw !== null ? Math.round(idxRaw) : -1;
  if (pIdx < 0) {
    const i = standings.findIndex((r) => r.isPlayer);
    const ri = i >= 0 ? srNum(standings[i].index) : null;
    pIdx = ri !== null ? Math.round(ri) : i;
  }
  const oppRow = standings.find((r) => r !== row && !r.isPlayer
    && (pIdx < 0 || srNum(r.index) === null || Math.round(srNum(r.index)) !== pIdx)) || null;
  const laneSnap = mrObj(snap.lanes && (snap.lanes.player || snap.lanes[0]));
  const laneData = mrObj(data.player || (Array.isArray(data.lanes) ? data.lanes[0] : null));
  const rtMs = srFirst(drag.rtMs, row.rtMs, data.rtMs, data.playerRtMs,
    srAsMs(laneData.reactionSec), srAsMs(laneData.rtSec), srAsMs(laneSnap.reactionSec));
  const etMs = srFirst(drag.etMs, row.etMs, data.etMs, data.playerEtMs,
    srAsMs(laneData.etSec), srAsMs(laneData.elapsedSec), srAsMs(laneSnap.etSec));
  let trapKmh = srFirst(drag.trapSpeedKmh, row.trapSpeedKmh, data.trapSpeedKmh,
    data.playerTrapSpeedKmh, laneData.trapSpeedKmh, laneSnap.trapSpeedKmh);
  if (trapKmh === null) {
    const mph = srFirst(laneData.trapSpeedMph, laneSnap.trapSpeedMph, data.playerTrapSpeedMph);
    if (mph !== null) trapKmh = mph * 1.609344;
  }
  const distM = srFirst(drag.distanceM, row.dragDistanceM, laneData.distanceM, laneSnap.distanceM);
  const targetM = srFirst(drag.targetDistanceM, ms.dragDistanceM,
    config && config.dragDistanceM, config && config.distanceM,
    laneData.targetDistanceM, data.distanceM);
  const packageMs = srFirst(drag.packageMs, row.packageMs, laneData.packageMs);
  const dialInMs = srFirst(drag.dialInMs, row.dialInMs, laneData.dialInMs,
    config && config.dialInMs, srAsMs(config && config.dialInSec));
  const foul = drag.redLight === true || drag.foul === true
    || row.redLight === true || row.foul === true
    || laneData.foul === true || laneData.redLight === true
    || laneSnap.foul === true || laneSnap.redLit === true
    || (rtMs !== null && rtMs < 0) || data.foul === true;
  const breakout = drag.breakout === true || row.breakout === true
    || laneData.breakout === true || data.breakout === true;
  const winnerRaw = srFirst(ms.winnerIndex, data.winnerIndex, snap.winnerIndex);
  let playerWon = null;
  if (winnerRaw !== null && pIdx >= 0) playerWon = Math.round(winnerRaw) === pIdx;
  else if (row.winner === true || data.playerWon === true) playerWon = true;
  else if ((oppRow && oppRow.winner === true) || data.playerWon === false) playerWon = false;
  else {
    const wStr = typeof data.winner === 'string' ? data.winner.trim().toLowerCase() : '';
    if (wStr) {
      if (['player', 'you'].includes(wStr)
          || (typeof row.name === 'string' && wStr === row.name.trim().toLowerCase())) playerWon = true;
      else if (['opponent', 'rival', 'opponent'].includes(wStr)
          || (oppRow && typeof oppRow.name === 'string'
            && wStr === oppRow.name.trim().toLowerCase())) playerWon = false;
    }
  }
  if (playerWon === null && ms.phase === 'finished' && !foul
      && row.finished === true && standings.length > 1 && srNum(row.position) !== null) {
    playerWon = Math.round(srNum(row.position)) === 1;
  }
  const winsObj = mrObj(ms.wins);
  const oppIdxRaw = oppRow ? srNum(oppRow.index) : null;
  let pWins = pIdx >= 0 ? srFirst(winsObj[pIdx], winsObj[String(pIdx)]) : null;
  let oWins = oppIdxRaw !== null
    ? srFirst(winsObj[Math.round(oppIdxRaw)], winsObj[String(Math.round(oppIdxRaw))]) : null;
  if (pWins === null && oWins === null && Object.keys(winsObj).length) {
    const vals = Object.values(winsObj).map(srNum).filter((v) => v !== null);
    if (vals.length) { pWins = vals[0]; oWins = vals[1] ?? null; }
  }
  const series = mrObj(data.series);
  if (pWins === null) pWins = srFirst(series.playerWins, data.playerWins);
  if (oWins === null) oWins = srFirst(series.opponentWins, data.opponentWins);
  if (pWins === null && typeof series.wins === 'number') pWins = srNum(series.wins);
  if (oWins === null && typeof series.losses === 'number') oWins = srNum(series.losses);
  const bestOf = srFirst(ms.rounds, series.bestOf, data.bestOf, config && config.bestOf);
  const round = srFirst(ms.round, data.round);
  const splits = SR_SPLITS.map((split) => ({
    key: split.key,
    label: split.label,
    ms: srFirst(
      srSplitFrom({ splits: drag.splits, splitsList: drag.splitsList }, split),
      srSplitFrom({ splits: row.splits, splitsList: row.splitsList }, split),
      srSplitFrom(laneData, split),
      srSplitFrom(laneSnap, split),
    ),
  }));
  return {
    rtMs, etMs, trapKmh, distM, targetM, packageMs, dialInMs,
    foul, breakout, playerWon,
    winnerName: oppRow ? (srStr(oppRow.name) || 'Opponent') : 'Opponent',
    pWins, oWins, bestOf, round, splits,
  };
}

function summaryContext(data, game, config) {
  const ms = mrObj(data.modeState);
  const snap = mrObj(ms.snapshot);
  const drag = mrObj(ms.drag);
  const declared = modeKey(srStr(data.mode, config && config.mode, game && game.mode));
  const msMode = modeKey(srStr(ms.mode));
  const snapMode = modeKey(srStr(snap.mode));
  const kindRaw = modeKey(srStr(ms.sessionKind, data.sessionKind));
  const isCareer = kindRaw === 'career' || declared === 'career'
    || !!(ms.career || (config && config.career));
  const isSpecial = kindRaw === 'special' || declared === 'special'
    || !!(ms.special || (config && config.special) || ms.eventConfig || data.eventConfig
      || (config && (config.event || config.specialEventId)));
  let kind = '';
  if (['drift', 'timeattack', 'drag'].includes(msMode)) kind = msMode;
  else if (['drift', 'timeattack', 'drag'].includes(snapMode)) kind = snapMode;
  else if (['drift', 'timeattack', 'drag'].includes(declared)) kind = declared;
  else if (data.tree || ms.tree) kind = 'drag';
  const underlying = ['timetrial', 'hotlap', 'race', 'practice', 'quali', 'timeattack', 'drift', 'drag']
    .includes(msMode) ? msMode : (snapMode || declared);
  const playerRow = (Array.isArray(data.standings) ? data.standings : [])
    .find((r) => r && typeof r === 'object' && r.isPlayer) || null;
  const playerPosition = srFirst(data.playerPosition, playerRow && playerRow.position);
  const score = srFirst(ms.score, snap.score, snap.points, data.score, ms.points, data.points);
  const targets = srTargets(data, ms, config, snap);
  const dragStats = summaryDragStats(data, ms, snap, drag, playerRow, config);
  const explicitMedal = srMedalKey(data.medal, ms.medal, snap.medal);
  let medal = srMedalKey(data.medal, ms.medal, snap.medal,
    ms.career && ms.career.medal, ms.special && ms.special.medal);
  if (!medal && targets) {
    if (kind === 'drift' || kind === 'timeattack') medal = mrEarnedMedal(score, targets, true);
    else if (underlying === 'timetrial' || underlying === 'hotlap') {
      const lapMs = srFirst(playerRow && playerRow.bestLapMs, data.bestLapMs, data.timeMs, data.resultMs);
      if (lapMs !== null) medal = mrEarnedMedal(lapMs, targets, false);
    } else if (underlying === 'drag') {
      if (dragStats.etMs !== null) medal = mrEarnedMedal(dragStats.etMs, targets, false);
    } else if (playerPosition !== null) medal = mrEarnedMedal(playerPosition, targets, false);
  }
  const sessionFinished = Boolean(playerRow?.finished || data.phase === 'finished' || ms.phase === 'finished');
  if (!medal && (isCareer || isSpecial) && underlying === 'race' && sessionFinished
    && !playerRow?.disqualified && playerPosition !== null) {
    medal = playerPosition === 1 ? 'gold' : playerPosition === 2 ? 'silver'
      : playerPosition === 3 ? 'bronze' : null;
  }
  const medalKind = (kind === 'drift' || kind === 'timeattack') ? 'points'
    : (underlying === 'drag' || underlying === 'timetrial' || underlying === 'hotlap') ? 'time' : 'position';
  const fmtTarget = (v) => (v == null ? '—' : medalKind === 'points' ? mrPts(v)
    : medalKind === 'position' ? `P${Math.round(v)}` : formatLapTime(v));
  const bestLapMs = srFirst(playerRow && playerRow.bestLapMs, data.bestLapMs);
  const timeValue = underlying === 'drag' ? dragStats.etMs : srFirst(bestLapMs, data.timeMs);
  const shortfall = (next) => {
    const nextKey = typeof next === 'string' ? next : (next && next.key);
    if (!nextKey || !targets || targets[nextKey] == null) return null;
    const t = targets[nextKey];
    if (medalKind === 'points') return score !== null && score < t ? `${mrInt(t - score)} pt to go` : null;
    if (medalKind === 'position') return playerPosition !== null && playerPosition > t
      ? `finish P${Math.round(t)} or better` : null;
    if (timeValue !== null && timeValue > t) return `${((timeValue - t) / 1000).toFixed(3)}s to find`;
    return null;
  };
  const champPts = srFirst(ms.championshipPoints, data.championshipPoints, snap.championshipPoints,
    playerRow && playerRow.championshipPoints, config && config.championshipPoints,
    ms.career && ms.career.championshipPoints, ms.special && ms.special.championshipPoints);
  const eventConfig = mrObj(ms.eventConfig || (config && (config.event || config.special)) || ms.special || ms.career);
  const eventName = srStr(data.eventName, eventConfig.name, eventConfig.eventName, eventConfig.title,
    ms.eventConfig && ms.eventConfig.name, ms.career && ms.career.eventName,
    ms.career && ms.career.name, ms.special && ms.special.name,
    config && config.event && config.event.name, config && config.eventName, data.title);
  const seriesName = srStr(ms.career && ms.career.seriesName,
    config && config.career && config.career.seriesName, ms.career && ms.career.seriesCode,
    config && config.career && config.career.seriesCode, ms.career && ms.career.seriesId);
  const round = srFirst(kind === 'drag' ? dragStats.round : null, data.round,
    config && config.round, config && config.career && (config.career.round ?? config.career.roundIndex),
    ms.career && ms.career.round);
  const rounds = srFirst(kind === 'drag' ? dragStats.bestOf : null, data.rounds,
    config && config.rounds, config && config.career && (config.career.totalRounds ?? config.career.rounds),
    ms.career && ms.career.totalRounds);
  const penaltiesRaw = srFirst(snap.penaltyPoints, ms.penaltyPoints,
    data.penaltyPoints, playerRow && playerRow.penaltyPoints);
  const penalties = penaltiesRaw === null ? null : -Math.abs(penaltiesRaw);
  return {
    ms, snap, drag: dragStats, kind, underlying, declared, isCareer, isSpecial,
    targets, medal, provisionalMedal: Boolean(ms.provisionalMedal || data.provisionalMedal),
    medalKind, medalFormat: fmtTarget, medalShortfall: shortfall,
    explicitMedal, score, playerPosition, playerRow, champPts, eventName, seriesName,
    round, rounds, penalties,
    bestCombo: srFirst(snap.bestCombo, ms.bestCombo, data.bestCombo, playerRow && playerRow.bestCombo),
    level: srFirst(snap.level, ms.level, data.level, playerRow && playerRow.level),
    bestChain: srFirst(snap.bestChain, data.bestChain, data.bestBonus),
    banks: srFirst(snap.banks, data.chainsBanked),
    voids: srFirst(snap.voids, data.chainsVoided),
    gates: srFirst(snap.gatesHit, data.gatesCleared),
    bestLapMs,
    carTrack: mrCarTrack(data, config),
  };
}

function srPanel(card, title, sub) {
  const panel = el('section', 'ac-sum-panel');
  const head = el('div', 'ac-sum-head');
  head.appendChild(el('span', 'ac-sum-title', title));
  if (sub) head.appendChild(el('span', 'ac-sum-sub', sub));
  panel.appendChild(head);
  card.appendChild(panel);
  return panel;
}
function srStatGrid(panel, items) {
  const grid = el('div', 'ac-sum-grid');
  for (const [label, value, cls] of items) {
    if (value === null || value === undefined || value === '' || value === '—') continue;
    const cell = el('div', 'ac-sum-cell');
    cell.append(el('span', null, label), el('b', cls || null, value));
    grid.appendChild(cell);
  }
  if (grid.childNodes.length) panel.appendChild(grid);
  return grid;
}
function srBadge(container, text, cls) {
  container.appendChild(el('span', `ac-sum-badge${cls ? ` ${cls}` : ''}`, text));
}

function srRenderCareer(card, data, config, ctx) {
  const title = ctx.isCareer ? 'Career Result' : ctx.isSpecial ? 'Special Event' : 'Event Result';
  const panel = srPanel(card, title, [ctx.eventName, ctx.seriesName].filter(Boolean).join('  ·  '));
  const badges = el('div', 'ac-sum-badges');
  const medalLabel = (MR_MEDALS.find((m) => m.key === ctx.medal) || {}).label;
  if (ctx.medal) srBadge(badges, `${medalLabel} Medal${ctx.provisionalMedal ? ' (Provisional)' : ''}`, `ac-sum-${ctx.medal}`);
  else srBadge(badges, 'No Medal', 'ac-sum-loss');
  if (ctx.champPts !== null) {
    srBadge(badges, ctx.champPts > 0 ? `+${mrInt(ctx.champPts)} Championship Points`
      : `${mrInt(ctx.champPts)} Championship Points`, 'ac-sum-pts');
  }
  panel.appendChild(badges);
  let resultTxt = null;
  if (ctx.kind === 'drag') {
    resultTxt = ctx.drag.etMs !== null ? `${mrSec(ctx.drag.etMs / 1000)}s ET` : null;
  } else if (ctx.kind === 'drift' || ctx.kind === 'timeattack') {
    resultTxt = ctx.score !== null ? `${mrInt(ctx.score)} pt` : null;
  } else if (ctx.underlying === 'timetrial' || ctx.underlying === 'hotlap') {
    resultTxt = ctx.bestLapMs > 0 ? formatLapTime(ctx.bestLapMs) : null;
  } else if (ctx.playerPosition !== null) {
    resultTxt = `P${Math.round(ctx.playerPosition)}`;
  }
  srStatGrid(panel, [
    ['Event', ctx.eventName || null],
    ['Result', resultTxt],
    ['Championship Points', ctx.champPts !== null ? `${mrInt(ctx.champPts)} pts` : null],
    ['Round', ctx.round !== null
      ? `${Math.round(ctx.round)}${ctx.rounds !== null ? ` / ${Math.round(ctx.rounds)}` : ''}` : null],
  ]);
  if (ctx.targets !== null || ctx.medal !== null) {
    const t = ctx.targets || { bronze: null, silver: null, gold: null };
    mrMedalRow(panel, t, ctx.medal, ctx.medalFormat, ctx.medalShortfall);
  }
  return panel;
}

function srRenderDrift(card, data, config, ctx, opts = {}) {
  const panel = srPanel(card, 'Drift Score', ctx.carTrack);
  srStatGrid(panel, [
    ['Score', ctx.score !== null ? mrInt(ctx.score) : null],
    ['Best Combo', ctx.bestCombo !== null ? `x${Math.round(ctx.bestCombo)}` : null],
    ['Level', ctx.level !== null ? `Level ${Math.round(ctx.level)}` : null],
    ['Best Chain', ctx.bestChain !== null ? `+${mrInt(ctx.bestChain)}` : null],
    ['Chains Banked', ctx.banks !== null ? mrInt(ctx.banks) : null],
    ['Chains Voided', ctx.voids !== null ? mrInt(ctx.voids) : null, ctx.voids > 0 ? 'ac-mr-amber' : ''],
  ]);
  if (opts.showMedals !== false) {
    const t = ctx.targets || { bronze: null, silver: null, gold: null };
    mrMedalRow(panel, t, ctx.medal, mrPts, ctx.medalShortfall);
  }
  return panel;
}

function srRenderTimeAttack(card, data, config, ctx, opts = {}) {
  const panel = srPanel(card, 'Time Attack Score', ctx.carTrack);
  srStatGrid(panel, [
    ['Score', ctx.score !== null ? mrInt(ctx.score) : null],
    ['Penalties', ctx.penalties !== null ? `${mrInt(ctx.penalties)} pt` : null,
      ctx.penalties !== null && ctx.penalties < 0 ? 'ac-mr-neg' : ''],
    ['Gates Cleared', ctx.gates !== null ? mrInt(ctx.gates) : null],
    ['Best Lap', ctx.bestLapMs > 0 ? formatLapTime(ctx.bestLapMs) : null],
  ]);
  if (opts.showMedals !== false) {
    const t = ctx.targets || { bronze: null, silver: null, gold: null };
    mrMedalRow(panel, t, ctx.medal, mrPts, ctx.medalShortfall);
  }
  return panel;
}

function srRenderDrag(card, data, config, ctx) {
  const d = ctx.drag;
  const subParts = [];
  if (d.targetM !== null) subParts.push(`${Math.round(d.targetM)} m`);
  if (d.round !== null && d.bestOf !== null && d.bestOf > 1) {
    subParts.push(`Round ${Math.round(d.round)} of ${Math.round(d.bestOf)}`);
  }
  if (d.bestOf !== null && d.bestOf > 1) subParts.push(`Best of ${Math.round(d.bestOf)}`);
  const panel = srPanel(card, 'Drag Timeslip', subParts.join('  ·  '));
  const badges = el('div', 'ac-sum-badges');
  if (d.playerWon === true) srBadge(badges, 'Winner', 'ac-sum-win');
  else if (d.playerWon === false) srBadge(badges, 'Loss', 'ac-sum-loss');
  if (d.foul) srBadge(badges, 'Red Light — Foul', 'ac-sum-foul');
  if (d.breakout) srBadge(badges, 'Breakout', 'ac-sum-break');
  if (badges.childNodes.length) panel.appendChild(badges);
  const rtTxt = d.rtMs !== null ? `${mrSec(d.rtMs / 1000)}s` : null;
  const etTxt = d.etMs !== null ? `${mrSec(d.etMs / 1000)}s` : null;
  const trapTxt = d.trapKmh !== null ? `${d.trapKmh.toFixed(1)} km/h` : null;
  const distTxt = d.distM !== null
    ? `${mrInt(Math.max(0, d.distM))}${d.targetM !== null ? ` / ${mrInt(d.targetM)}` : ''} m` : null;
  const seriesTxt = d.pWins !== null || d.oWins !== null
    ? `You ${Math.round(d.pWins ?? 0)} – ${Math.round(d.oWins ?? 0)}`
      + (d.bestOf !== null && d.bestOf > 1 ? ` (best of ${Math.round(d.bestOf)})` : '')
    : null;
  srStatGrid(panel, [
    ['Reaction (RT)', rtTxt, d.rtMs !== null && d.rtMs < 0 ? 'ac-mr-neg'
      : d.rtMs !== null && d.rtMs <= 100 ? 'ac-mr-pos' : ''],
    ['Elapsed (ET)', etTxt],
    ['Trap Speed', trapTxt],
    ['Distance', distTxt],
    ['Series', seriesTxt],
  ]);
  const splits = el('div', 'ac-sum-splits');
  for (const sp of d.splits) {
    const cell = el('div', 'ac-sum-split');
    cell.append(el('span', null, sp.label),
      el('b', null, sp.ms !== null ? `${mrSec(sp.ms / 1000)}s` : '—'));
    splits.appendChild(cell);
  }
  panel.appendChild(splits);
  const notes = [];
  if (d.dialInMs !== null) notes.push(`Dial-in ${mrSec(d.dialInMs / 1000)}s`);
  if (d.packageMs !== null) {
    notes.push(`Package ${mrSec(d.packageMs / 1000)}s${d.breakout ? ' (breakout)' : ''}`);
  }
  if (notes.length) panel.appendChild(el('div', 'ac-sum-notes', notes.join('  ·  ')));
  return panel;
}

function renderResultSummaries(card, data, game, config, ctx) {
  const showCareer = ctx.isCareer || ctx.isSpecial || ctx.champPts !== null
    || (!ctx.kind && (ctx.explicitMedal !== null || ctx.targets !== null));
  const showMode = ctx.kind === 'drag' || ctx.kind === 'drift' || ctx.kind === 'timeattack';
  if (!showCareer && !showMode) return;
  const wrap = card.parentNode;
  if (wrap) {
    const style = el('style');
    style.textContent = MODE_STYLE + SUMMARY_STYLE;
    wrap.appendChild(style);
  }
  const careerPanel = showCareer ? srRenderCareer(card, data, config, ctx) : null;
  const medalsInCareer = !!careerPanel && (ctx.targets !== null || ctx.medal !== null);
  const showMedalsInMode = !medalsInCareer;
  if (ctx.kind === 'drag') srRenderDrag(card, data, config, ctx);
  else if (ctx.kind === 'drift') srRenderDrift(card, data, config, ctx, { showMedals: showMedalsInMode });
  else if (ctx.kind === 'timeattack') {
    srRenderTimeAttack(card, data, config, ctx, { showMedals: showMedalsInMode });
  }
}

/* Qualifying -> Race config: carry the qualifying grid forward, drop any
   explicit countdownSec so the race runs the normal 5-red start-lights
   sequence, and keep opponents. */
function buildQualifyingRaceConfig(config, data, sum, game) {
  const base = (config && typeof config === 'object') ? config : {};
  const raceConfig = { ...base, mode: 'race' };
  const ms = mrObj(data.modeState);
  delete raceConfig.gridPosition;
  delete raceConfig.countdownSec;
  delete raceConfig.countdownSeconds;
  const gridOrder = data.gridOrder ?? ms.gridOrder
    ?? (Array.isArray(data.standings) && data.standings.length
      ? data.standings.map((r) => r.index) : undefined);
  if (gridOrder !== undefined) raceConfig.gridOrder = gridOrder;
  const qualifyingGrid = data.qualifyingGrid ?? ms.qualifyingGrid;
  if (qualifyingGrid !== undefined) raceConfig.qualifyingGrid = qualifyingGrid;
  const explicitGridPos = data.gridPosition ?? ms.gridPosition;
  if (explicitGridPos !== undefined && explicitGridPos !== null) {
    raceConfig.gridPosition = explicitGridPos;
  } else if (sum && sum.playerPosition !== null) {
    raceConfig.gridPosition = Math.max(0, Math.round(sum.playerPosition) - 1);
  }
  const fieldOpp = Array.isArray(data.standings) && data.standings.length > 1
    ? data.standings.length - 1 : 0;
  raceConfig.opponents = Math.max(Number(data.opponents ?? ms.opponents ?? base.opponents) || 0, fieldOpp);
  return raceConfig;
}
