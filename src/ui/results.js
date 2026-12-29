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
.ac-pause-card{width:min(340px,94vw);padding:20px 0 14px}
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
    cols.push([isTimed ? 'Gap' : 'Interval', ''], ['Best Lap', ''], ['Last Lap', 'ac-hide-sm']);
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
  card.appendChild(el('div', 'ac-pause-kicker',
    modeLabel(config && config.mode)));
  card.appendChild(el('h1', null, 'Paused'));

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

  // Footer: Esc hint + (non-vanilla, kept reachable) settings/photo as
  // small text links, deliberately outside the AC menu list.
  const foot = el('div', 'ac-pause-foot');
  const hint = el('div', 'ac-pause-hint');
  hint.append(el('kbd', null, 'Esc'), document.createTextNode(' Resume'));
  foot.appendChild(hint);
  const extra = el('div', 'ac-pause-extra');
  for (const [label, fn] of [['Settings', game.openSettings], ['Photo Mode', game.openPhoto]]) {
    if (typeof fn !== 'function') continue;
    const b = el('button', null, label);
    b.type = 'button';
    b.addEventListener('click', go(fn));
    extra.appendChild(b);
  }
  if (extra.childNodes.length) foot.appendChild(extra);
  card.appendChild(foot);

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
