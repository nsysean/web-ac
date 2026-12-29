// WEB-AC — results screen + pause overlay (B6-3). DOM only, no three.js.
// Exports: mount(rootEl, game, data) -> {unmount}, mountPause(rootEl, game) -> {unmount}
// Game API used (all optional-chained / type-checked):
//   game.startRace(config), game.toMenu(), game.openSelect?.(), game.resume?.(),
//   game.startReplay?.(), game.openSettings?.(), game.openPhoto?.(), game.restart?.()
//   game.settings, game.events (read defensively, not required)

const STYLE = `
.ac-results,.ac-pause{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;
  font-family:"Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;color:var(--ac-text,#f2f2f2);
  box-sizing:border-box;padding:20px}
.ac-results *, .ac-pause *{box-sizing:border-box}
.ac-results{background:radial-gradient(120% 90% at 50% 0%,rgba(225,6,0,.20),transparent 55%),
  linear-gradient(180deg,rgba(5,5,7,.55),rgba(5,5,7,.88));backdrop-filter:blur(3px)}
.ac-pause{background:rgba(5,5,7,.62);backdrop-filter:blur(6px)}
.ac-results-card,.ac-pause-card{background:var(--ac-panel,rgba(18,18,22,.88));border:1px solid var(--ac-border,rgba(255,255,255,.12));
  box-shadow:0 24px 70px rgba(0,0,0,.65);clip-path:polygon(18px 0,100% 0,100% calc(100% - 18px),calc(100% - 18px) 100%,0 100%,0 18px);
  animation:ac-rise .45s cubic-bezier(.2,.9,.25,1) both}
.ac-results-card{width:min(860px,96vw);max-height:94vh;overflow:auto;padding:26px 30px 24px}
.ac-pause-card{width:min(380px,94vw);padding:26px 28px 22px}
@keyframes ac-rise{from{opacity:0;transform:translateY(22px) skewX(-1.2deg)}to{opacity:1;transform:none}}
@keyframes ac-row-in{from{opacity:0;transform:translateX(-26px)}to{opacity:1;transform:none}}
@keyframes ac-pop{0%{opacity:0;transform:scale(1.6) skewX(-8deg)}60%{opacity:1;transform:scale(.96) skewX(-8deg)}100%{opacity:1;transform:scale(1) skewX(-8deg)}}
.ac-results-kicker,.ac-pause-kicker{font-size:12px;font-weight:800;letter-spacing:.34em;text-transform:uppercase;color:var(--ac-red2,#ff2a1f)}
.ac-results-head{display:flex;align-items:flex-end;gap:22px;flex-wrap:wrap;margin:2px 0 4px}
.ac-results-pos{font-size:clamp(64px,13vw,118px);line-height:.92;font-weight:900;font-style:italic;letter-spacing:-.02em;
  transform:skewX(-8deg);animation:ac-pop .55s cubic-bezier(.2,.9,.25,1) both;text-shadow:0 6px 0 rgba(225,6,0,.55)}
.ac-results-pos.ac-win{color:#ffd54a;text-shadow:0 6px 0 rgba(225,6,0,.65),0 0 42px rgba(255,183,0,.35)}
.ac-results-verdict{padding-bottom:12px}
.ac-results-verdict h1,.ac-pause-card h1{margin:0;font-size:clamp(26px,4.5vw,40px);font-weight:900;font-style:italic;
  letter-spacing:.02em;text-transform:uppercase;line-height:1.05}
.ac-results-sub{margin-top:5px;color:var(--ac-muted,rgba(242,242,242,.62));font-size:14px;letter-spacing:.04em}
.ac-results-chips{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 16px}
.ac-results-chip{background:var(--ac-panel2,rgba(28,28,34,.92));border:1px solid var(--ac-border,rgba(255,255,255,.12));
  padding:7px 12px;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;
  clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%)}
.ac-results-chip b{color:#fff;font-variant-numeric:tabular-nums}
.ac-results-chip.ac-purple b{color:#c77dff}
.ac-results-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.ac-results-table th{font-size:11px;letter-spacing:.22em;text-transform:uppercase;text-align:right;
  color:var(--ac-muted,rgba(242,242,242,.62));padding:8px 10px;border-bottom:2px solid var(--ac-red,#e10600)}
.ac-results-table th:nth-child(2){text-align:left}
.ac-results-table td{padding:9px 10px;text-align:right;border-bottom:1px solid rgba(255,255,255,.07);font-size:15px;
  animation:ac-row-in .4s cubic-bezier(.2,.9,.25,1) both}
.ac-results-table td:nth-child(2){text-align:left;font-weight:700;letter-spacing:.02em;max-width:280px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ac-results-table tr.ac-player td{background:linear-gradient(90deg,rgba(225,6,0,.30),rgba(225,6,0,.06))}
.ac-results-table tr.ac-player td:first-child{box-shadow:inset 4px 0 0 var(--ac-red,#e10600)}
.ac-results-table tr.ac-podium td:first-child{color:#ffd54a;font-weight:900}
.ac-results-table td.ac-poscell{font-weight:900;font-style:italic;font-size:17px}
.ac-results-table td.ac-best{color:#c77dff;font-weight:900;text-shadow:0 0 14px rgba(160,64,255,.55)}
.ac-results-you{display:inline-block;margin-left:8px;padding:1px 7px;background:var(--ac-red,#e10600);color:#fff;
  font-size:10px;font-weight:900;letter-spacing:.16em;vertical-align:2px}
.ac-results-dnf{color:var(--ac-amber,#ffb300);font-weight:800;letter-spacing:.08em}
.ac-results-empty{padding:22px 10px;text-align:center;color:var(--ac-muted,rgba(242,242,242,.62));letter-spacing:.06em}
.ac-results-actions,.ac-pause-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:20px}
.ac-pause-actions{flex-direction:column;align-items:stretch}
.ac-results .ac-btn,.ac-pause .ac-btn{background:var(--ac-panel2,rgba(28,28,34,.92));color:var(--ac-text,#f2f2f2);
  border:1px solid var(--ac-border,rgba(255,255,255,.12));padding:12px 20px;font:inherit;font-size:14px;font-weight:800;
  letter-spacing:.08em;text-transform:uppercase;cursor:pointer;text-align:center;
  clip-path:polygon(9px 0,100% 0,calc(100% - 9px) 100%,0 100%);transition:background .12s,transform .12s}
.ac-pause .ac-btn{text-align:left;padding:13px 20px}
.ac-results .ac-btn:hover,.ac-pause .ac-btn:hover,.ac-results .ac-btn:focus-visible,.ac-pause .ac-btn:focus-visible{
  background:var(--ac-red,#e10600);outline:none;transform:translateX(3px)}
.ac-results .ac-btn.primary,.ac-pause .ac-btn.primary{background:var(--ac-red,#e10600)}
.ac-results .ac-btn.primary:hover,.ac-pause .ac-btn.primary:hover{background:var(--ac-red2,#ff2a1f)}
.ac-results .ac-btn:disabled,.ac-pause .ac-btn:disabled{opacity:.38;cursor:not-allowed;transform:none}
.ac-results .ac-btn:disabled:hover,.ac-pause .ac-btn:disabled:hover{background:var(--ac-panel2,rgba(28,28,34,.92))}
.ac-pause-hint{margin-top:16px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;
  color:var(--ac-muted,rgba(242,242,242,.62));text-align:center}
.ac-pause-hint kbd{border:1px solid var(--ac-border,rgba(255,255,255,.12));border-bottom-width:2px;padding:1px 7px;
  font:inherit;color:var(--ac-text,#f2f2f2);background:rgba(255,255,255,.06)}
@media (max-width:620px){.ac-results-card{padding:20px 16px}.ac-results-table td,.ac-results-table th{padding:7px 5px;font-size:13px}
  .ac-results-table .ac-hide-sm{display:none}.ac-results-actions .ac-btn{flex:1 1 42%}}
@media (prefers-reduced-motion:reduce){.ac-results-card,.ac-pause-card,.ac-results-pos,.ac-results-table td{animation:none}}
`;

/* ---------- formatting helpers (exported for reuse/tests) ---------- */

export function formatLapTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const total = Math.round(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const milli = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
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

function modeLabel(mode) {
  if (typeof mode !== 'string' || !mode.trim()) return 'Race';
  const known = {
    quickrace: 'Quick Race', quick_race: 'Quick Race', race: 'Race',
    timetrial: 'Time Trial', time_trial: 'Time Trial', hotlap: 'Hotlap',
    practice: 'Practice', qualifying: 'Qualifying', quali: 'Qualifying',
    weekend: 'Race Weekend', raceweekend: 'Race Weekend', career: 'Career',
  };
  return known[mode.trim().toLowerCase()] ||
    mode.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\b\w/g, (c) => c.toUpperCase());
}

function ordinal(n) {
  if (!Number.isFinite(n)) return '';
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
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
function shell(rootEl, cls, ariaLabel) {
  const wrap = el('div', cls);
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-label', ariaLabel);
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
  const raw = Array.isArray(data.standings) ? data.standings : [];
  const standings = raw
    .filter((r) => r && typeof r === 'object')
    .map((r, i) => ({
      position: Number.isFinite(r.position) ? r.position : i + 1,
      name: typeof r.name === 'string' && r.name.trim() ? r.name : `Driver ${i + 1}`,
      isPlayer: !!r.isPlayer,
      bestLapMs: Number.isFinite(r.bestLapMs) ? r.bestLapMs : null,
      lastLapMs: Number.isFinite(r.lastLapMs) ? r.lastLapMs : null,
      gapSec: Number.isFinite(r.gapSec) ? r.gapSec : null,
      finished: r.finished !== false, // default finished unless explicitly false
    }))
    .sort((a, b) => a.position - b.position);

  const player = standings.find((r) => r.isPlayer) || null;
  const playerPosition = Number.isFinite(data.playerPosition)
    ? data.playerPosition
    : (player ? player.position : null);
  const playerBestMs = Number.isFinite(data.bestLapMs)
    ? data.bestLapMs
    : (player ? player.bestLapMs : null);
  const overallBestMs = standings.reduce(
    (best, r) => (r.bestLapMs > 0 && (best == null || r.bestLapMs < best) ? r.bestLapMs : best), null);
  const config = (data.config && typeof data.config === 'object') ? data.config
    : (game.config || game.lastConfig || game.currentConfig || game.raceConfig || undefined);
  const mode = modeLabel(data.mode || (config && config.mode));

  const s = shell(rootEl, 'ac-results', 'Race results');
  const card = el('div', 'ac-results-card ac-panel');
  s.wrap.appendChild(card);

  card.appendChild(el('div', 'ac-results-kicker', `${mode} — Results`));

  const head = el('div', 'ac-results-head');
  const isWin = playerPosition === 1;
  const pos = el('div', 'ac-results-pos' + (isWin ? ' ac-win' : ''),
    playerPosition != null ? `P${playerPosition}` : 'FINISH');
  head.appendChild(pos);

  const verdict = el('div', 'ac-results-verdict');
  let title, sub;
  if (isWin) { title = '🏆 Victory'; sub = 'You win the race. Trophy earned — well driven.'; }
  else if (playerPosition === 2 || playerPosition === 3) {
    title = '🏆 Podium Finish'; sub = `${ordinal(playerPosition)} place — a trophy finish.`;
  } else if (playerPosition != null) {
    title = 'Finish';
    sub = player && !player.finished
      ? `Classified ${ordinal(playerPosition)} — did not finish.`
      : `You finished ${ordinal(playerPosition)}${standings.length ? ` of ${standings.length}` : ''}.`;
  } else { title = 'Finish'; sub = 'Final classification.'; }
  verdict.appendChild(el('h1', 'ac-title', title));
  verdict.appendChild(el('div', 'ac-results-sub', sub));
  head.appendChild(verdict);
  card.appendChild(head);

  // Stat chips
  const chips = el('div', 'ac-results-chips');
  const chip = (label, value, cls) => {
    const c = el('span', 'ac-results-chip' + (cls ? ' ' + cls : ''));
    c.append(document.createTextNode(label + ' '), el('b', null, value));
    chips.appendChild(c);
  };
  if (playerPosition != null) chip('Position', `P${playerPosition}${standings.length ? ' / ' + standings.length : ''}`);
  if (playerBestMs > 0) chip('Your Best Lap', formatLapTime(playerBestMs),
    overallBestMs != null && playerBestMs === overallBestMs ? 'ac-purple' : '');
  if (overallBestMs != null) chip('Fastest Lap', formatLapTime(overallBestMs), 'ac-purple');
  if (player && player.lastLapMs > 0) chip('Last Lap', formatLapTime(player.lastLapMs));
  chip('Mode', mode);
  card.appendChild(chips);

  // Standings table
  if (standings.length) {
    const table = el('table', 'ac-results-table');
    const thead = el('thead'), htr = el('tr');
    for (const [label, cls] of [['Pos', ''], ['Driver', ''], ['Gap', ''],
      ['Best Lap', ''], ['Last Lap', 'ac-hide-sm'], ['Status', 'ac-hide-sm']]) {
      htr.appendChild(el('th', cls, label));
    }
    thead.appendChild(htr);
    table.appendChild(thead);
    const tbody = el('tbody');
    standings.forEach((r, i) => {
      const tr = el('tr',
        [r.isPlayer ? 'ac-player' : '', r.position <= 3 ? 'ac-podium' : ''].join(' ').trim());
      const delay = `${Math.min(i, 16) * 55}ms`;
      const cell = (cls, text) => {
        const td = el('td', cls, text);
        td.style.animationDelay = delay;
        tr.appendChild(td);
        return td;
      };
      cell('ac-poscell', r.position);
      const nameCell = cell('', r.name);
      if (r.isPlayer) nameCell.appendChild(el('span', 'ac-results-you', 'YOU'));
      cell('', r.finished ? formatGap(r.gapSec, r.position) : 'DNF')
        .classList.toggle('ac-results-dnf', !r.finished);
      cell(r.bestLapMs > 0 && r.bestLapMs === overallBestMs ? 'ac-best' : '',
        formatLapTime(r.bestLapMs));
      cell('ac-hide-sm', formatLapTime(r.lastLapMs));
      cell('ac-hide-sm', r.finished ? 'Finished' : 'DNF')
        .classList.toggle('ac-results-dnf', !r.finished);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    card.appendChild(table);
  } else {
    card.appendChild(el('div', 'ac-results-empty', 'No classification available.'));
  }

  // Actions — unmount first (idempotent if game also unmounts), then hand off.
  const go = (fn, arg) => () => { s.unmount(); fn.call(game, arg); };
  const actions = el('div', 'ac-results-actions');
  const raceAgain = makeButton('Race Again', true,
    go(game.startRace, config), typeof game.startRace === 'function');
  actions.append(
    raceAgain,
    makeButton('Watch Replay', false, go(game.startReplay),
      typeof game.startReplay === 'function', 'Replay not available'),
    makeButton('Change Car / Track', false, go(game.openSelect),
      typeof game.openSelect === 'function', 'Selection not available'),
    makeButton('Main Menu', false, go(game.toMenu), typeof game.toMenu === 'function'),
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

/* ---------- pause overlay ---------- */

export function mountPause(rootEl, game) {
  game = game || {};
  const s = shell(rootEl, 'ac-pause', 'Paused');
  const card = el('div', 'ac-pause-card ac-panel');
  s.wrap.appendChild(card);
  card.appendChild(el('div', 'ac-pause-kicker', 'WEB-AC'));
  card.appendChild(el('h1', 'ac-title', 'Paused'));

  const resume = () => { s.unmount(); if (typeof game.resume === 'function') game.resume(); };
  const restart = () => {
    s.unmount();
    const config = game.config || game.lastConfig || game.currentConfig || game.raceConfig;
    if (typeof game.restart === 'function') game.restart();
    else if (typeof game.startRace === 'function') game.startRace(config);
  };
  const go = (fn) => () => { s.unmount(); fn.call(game); };

  const actions = el('div', 'ac-pause-actions');
  const resumeBtn = makeButton('Resume', true, resume);
  actions.append(
    resumeBtn,
    makeButton('Restart', false, restart,
      typeof game.restart === 'function' || typeof game.startRace === 'function'),
    makeButton('Settings', false, go(game.openSettings),
      typeof game.openSettings === 'function', 'Settings not available'),
    makeButton('Photo Mode', false, go(game.openPhoto),
      typeof game.openPhoto === 'function', 'Photo mode not available'),
    makeButton('Quit to Menu', false, go(game.toMenu), typeof game.toMenu === 'function'),
  );
  card.appendChild(actions);

  const hint = el('div', 'ac-pause-hint');
  hint.append(el('kbd', null, 'Esc'), document.createTextNode(' Resume'));
  card.appendChild(hint);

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

export default { mount, mountPause, formatLapTime, formatGap };
