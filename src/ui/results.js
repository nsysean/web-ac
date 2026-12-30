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
  letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.ac-results-verdict{display:flex;flex-direction:column;justify-content:center;min-width:0}
.ac-results-verdict h1{margin:0;font-size:clamp(24px,4vw,34px);font-weight:700;letter-spacing:.01em;line-height:1.1}
.ac-results-sub{margin-top:4px;color:#b5b5b5;font-size:14px}
.ac-results-stats{display:flex;flex-wrap:wrap;margin:16px 0 4px;border-top:1px solid #2e2e34;border-bottom:1px solid #2e2e34}
.ac-results-stat{flex:1 1 140px;padding:9px 14px 9px 0}
.ac-results-stat+.ac-results-stat{padding-left:14px;border-left:1px solid #2e2e34}
.ac-results-stat span{display:block;font-size:10px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#9a9a9a}
.ac-results-stat b{display:block;margin-top:2px;font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-results-stat b.ac-purple,.ac-results-table td.ac-best{color:#c77dff}
.ac-results-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;margin-top:10px}
.ac-results-table th{font-size:10px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;text-align:right;
  color:#9a9a9a;padding:8px 10px;border-bottom:2px solid #e10600;white-space:nowrap}
.ac-results-table th.ac-l,.ac-results-table td.ac-l{text-align:left}
.ac-results-table td{padding:8px 10px;text-align:right;border-bottom:1px solid #26262c;font-size:15px;white-space:nowrap}
.ac-results-table tbody tr:hover td{background:rgba(255,255,255,.04)}
.ac-results-table tr.ac-player td{background:rgba(225,6,0,.16)}
.ac-results-table tr.ac-player:hover td{background:rgba(225,6,0,.22)}
.ac-results-table tr.ac-player td:first-child{box-shadow:inset 3px 0 0 #e10600}
.ac-results-table td.ac-poscell{font-weight:800;font-size:16px;text-align:center;width:52px}
.ac-results-table tr.ac-p1 td.ac-poscell{background:#e10600;color:#fff}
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
  .ac-results-pos{min-width:76px}.ac-results-stat{flex-basis:42%}}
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

  const raw = Array.isArray(data.standings) ? data.standings : [];
  const standings = raw
    .filter((r) => r && typeof r === 'object')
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

  const s = shell(rootEl, 'ac-results', 'Race results', mode);
  const card = el('div', 'ac-results-card');
  s.wrap.appendChild(card);

  const kicker = el('div', 'ac-results-kicker');
  kicker.append(el('b', null, modeText),
    document.createTextNode(trackText ? `  ·  ${trackText}` : ''));
  card.appendChild(kicker);

  const head = el('div', 'ac-results-head');
  head.appendChild(el('div', 'ac-results-pos',
    playerPosition != null ? `P${playerPosition}` : '—'));
  const verdict = el('div', 'ac-results-verdict');
  verdict.appendChild(el('h1', null, isTimed ? `${modeText} Results` : 'Final Classification'));
  let sub;
  if (playerPosition === 1) sub = isTimed ? 'Fastest lap of the session.' : 'You win the race.';
  else if (playerPosition != null) {
    sub = `You finished ${ordinal(playerPosition)}${standings.length > 1 ? ` of ${standings.length}` : ''}.`;
    if (player && player.dnf) sub = `Classified ${ordinal(playerPosition)} — did not finish.`;
  } else sub = 'Session complete.';
  verdict.appendChild(el('div', 'ac-results-sub', sub));
  head.appendChild(verdict);
  card.appendChild(head);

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
  if (theoreticalMs > 0) stat('Theoretical Best', formatLapTime(theoreticalMs));
  else if (player && player.lastLapMs > 0) stat('Last Lap', formatLapTime(player.lastLapMs));
  if (stats.childNodes.length) card.appendChild(stats);

  // Classification table.
  if (standings.length) {
    const showCar = standings.some((r) => r.car);
    const showLaps = !isTimed && standings.some((r) => r.laps != null);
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
      const tr = el('tr', [r.isPlayer ? 'ac-player' : '', r.position === 1 ? 'ac-p1' : '']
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
  const raceAgain = makeButton(isTimed ? 'Drive Again' : 'Race Again', true,
    go(game.startRace, config), typeof game.startRace === 'function');
  actions.append(
    raceAgain,
    makeButton('Replay', false, go(game.startReplay),
      typeof game.startReplay === 'function', 'Replay not available'),
    makeButton('Change Car / Track', false, go(game.openSelect),
      typeof game.openSelect === 'function', 'Selection not available'),
    makeButton('Exit', false, go(game.toMenu), typeof game.toMenu === 'function'),
  );
  card.appendChild(actions);

  wireArrowNav(s, s.wrap);
  // Enter on the card background = Race Again (buttons keep native Enter behaviour).
  s.onKey((e) => {
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement) && !raceAgain.disabled) {
      e.preventDefault(); raceAgain.click();
    }
  });
  requestAnimationFrame(() => { if (!s.dead) raceAgain.focus({ preventScroll: true }); });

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
  const actions = el('div', 'ac-pause-actions');
  const resumeBtn = makeButton('Resume', true, resume);
  actions.append(
    resumeBtn,
    makeButton('Back to pits', false, backToPitsFn && go(backToPitsFn),
      !!backToPitsFn, 'Back to pits not available'),
    makeButton('Restart Session', false, restart,
      typeof game.restart === 'function' || typeof game.startRace === 'function'),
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
