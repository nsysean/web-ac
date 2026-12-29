// src/ui/select.js — WEB-AC car / track / race-setup screen (Team B6).
// DOM only. One combined screen: car grid + track list + race setup,
// START ENGINE -> game.startRace(config), Back -> menu.
// Injects its own <style> (removed on unmount); uses ui.css ac-* classes.

import { CARS } from '../data/cars.js';
import { TRACKS } from '../data/tracks.js';

// ---------------------------------------------------------------------------
// Constants / normalisation
// ---------------------------------------------------------------------------

// Canonical mode values match core/settings.js RACE_MODES so lastConfig
// survives settings validation. Aliases accepted from opts/lastConfig.
const MODES = [
  { id: 'practice',   label: 'Practice',   blurb: 'Free running. Learn the circuit, no pressure.' },
  { id: 'timeTrial',  label: 'Time Trial', blurb: 'You, the clock and a ghost. No traffic.' },
  { id: 'race',       label: 'Race',       blurb: 'Lights out against a full grid.' },
  { id: 'qualifying', label: 'Qualifying', blurb: 'One flying lap to set your grid slot, then race.' },
];
const MODE_ALIASES = {
  practice: 'practice', timetrial: 'timeTrial', timeTrial: 'timeTrial',
  hotlap: 'timeTrial', race: 'race', quali: 'qualifying',
  qualifying: 'qualifying', weekend: 'qualifying',
};
// Values match settings.js TIMES_OF_DAY / WEATHERS enums.
const TIMES = [
  ['dawn', 'Dawn'], ['morning', 'Morning'], ['noon', 'Noon'],
  ['afternoon', 'Afternoon'], ['sunset', 'Sunset'], ['dusk', 'Dusk'],
  ['night', 'Night'],
];
const WEATHERS = [
  ['clear', 'Clear'], ['cloudy', 'Cloudy'], ['overcast', 'Overcast'],
  ['fog', 'Fog'], ['lightRain', 'Light rain'], ['rain', 'Rain'],
  ['heavyRain', 'Heavy rain'],
];
const CLASS_LABEL = { road: 'Road', gt3: 'GT3', formula: 'Formula', classic: 'Classic', drift: 'Drift' };
const ASSISTS = [
  ['abs', 'ABS', 'Anti-lock braking'],
  ['tc', 'TC', 'Traction control'],
  ['autoGear', 'Auto gear', 'Automatic shifting'],
];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback) => (Number.isFinite(+v) ? +v : fallback);

// ---------------------------------------------------------------------------
// Module state (single mounted instance)
// ---------------------------------------------------------------------------

let current = null; // { teardown() }

export function unmount() {
  if (!current) return;
  const c = current;
  current = null;
  c.teardown();
}

// ---------------------------------------------------------------------------
// mount(rootEl, game, opts={mode}) -> { unmount() }
// ---------------------------------------------------------------------------

export function mount(rootEl, game, opts = {}) {
  unmount(); // never stack two instances
  if (!rootEl) return { unmount() {} };
  game = game || {};
  if (!game.settings || typeof game.settings !== 'object') game.settings = {};
  const settings = game.settings;
  if (!settings.assists || typeof settings.assists !== 'object') {
    settings.assists = { abs: true, tc: true, autoGear: true, stability: 0.5 };
  }
  const last = (settings.lastConfig && typeof settings.lastConfig === 'object')
    ? settings.lastConfig : {};

  const cars = Array.isArray(CARS) ? CARS : [];
  const tracks = Array.isArray(TRACKS) ? TRACKS : [];

  // ---- initial state: opts > lastConfig > first entries -------------------
  const pickCar = cars.find((c) => c.id === (opts.carId ?? last.carId)) || cars[0] || null;
  const pickTrack = tracks.find((t) => t.id === (opts.trackId ?? last.trackId)) || tracks[0] || null;
  const state = {
    mode: MODE_ALIASES[opts.mode] || MODE_ALIASES[last.mode] || 'race',
    carId: pickCar ? pickCar.id : null,
    trackId: pickTrack ? pickTrack.id : null,
    color: null,
    opponents: clamp(Math.round(num(opts.opponents ?? last.opponents, 7)), 0, 11),
    laps: clamp(Math.round(num(opts.laps ?? last.laps, 3)), 1, 20),
    timeOfDay: TIMES.some(([id]) => id === (opts.timeOfDay ?? last.timeOfDay))
      ? (opts.timeOfDay ?? last.timeOfDay) : 'noon',
    weather: WEATHERS.some(([id]) => id === (opts.weather ?? last.weather))
      ? (opts.weather ?? last.weather) : 'clear',
    classFilter: 'all',
  };
  state.color = validColor(pickCar, opts.color ?? last.color);

  function validColor(car, color) {
    const palette = (car && Array.isArray(car.colors) && car.colors.length)
      ? car.colors : ['#e10600'];
    return palette.includes(color) ? color : palette[0];
  }
  const car = () => cars.find((c) => c.id === state.carId) || cars[0] || null;
  const track = () => tracks.find((t) => t.id === state.trackId) || tracks[0] || null;

  // ---- persistence + preview hooks (all defensive) ------------------------
  function persist() {
    settings.lastConfig = {
      mode: state.mode, carId: state.carId, trackId: state.trackId,
      color: state.color, opponents: state.opponents, laps: state.laps,
      timeOfDay: state.timeOfDay, weather: state.weather,
    };
    try { game.saveSettings?.(); } catch { /* persistence is best-effort */ }
  }
  function previewCar() {
    try { game.previewCar?.(state.carId, state.color); } catch { /* optional hook */ }
  }
  function previewTrack() {
    try { game.previewTrack?.(state.trackId); } catch { /* optional hook */ }
  }

  // ---- DOM ----------------------------------------------------------------
  const style = document.createElement('style');
  style.dataset.webacSelect = '1';
  style.textContent = CSS;
  document.head.appendChild(style);

  rootEl.innerHTML = `
  <div class="sel-root" role="region" aria-label="Car, track and race setup">
    <header class="sel-head">
      <button type="button" class="ac-btn sel-back" data-act="back"
        aria-label="Back to main menu">&larr; Back</button>
      <div class="sel-head-title">
        <h1 class="ac-title sel-h1">Select <span>Car &amp; Circuit</span></h1>
        <p class="sel-sub" data-role="mode-blurb"></p>
      </div>
      <nav class="sel-modes" role="tablist" aria-label="Race mode">
        ${MODES.map((m) => `
          <button type="button" role="tab" class="sel-mode" data-mode="${m.id}"
            aria-selected="false">${esc(m.label)}</button>`).join('')}
      </nav>
    </header>

    <main class="sel-main">
      <section class="ac-panel sel-col sel-cars" aria-label="Cars">
        <div class="sel-col-head">
          <h2 class="ac-title sel-h2">Car</h2>
          <div class="sel-filters" role="group" aria-label="Filter by class">
            ${['all', ...Object.keys(CLASS_LABEL)].map((k) => `
              <button type="button" class="sel-chip" data-filter="${k}"
                aria-pressed="${k === 'all'}">${k === 'all' ? 'All' : CLASS_LABEL[k]}</button>`).join('')}
          </div>
        </div>
        <div class="sel-scroll sel-car-grid" data-role="car-grid"></div>
        <p class="sel-car-desc" data-role="car-desc"></p>
      </section>

      <section class="ac-panel sel-col sel-tracks" aria-label="Circuits">
        <div class="sel-col-head"><h2 class="ac-title sel-h2">Circuit</h2></div>
        <div class="sel-scroll sel-track-list" data-role="track-list"></div>
      </section>

      <aside class="ac-panel sel-col sel-setup" aria-label="Race setup">
        <div class="sel-col-head"><h2 class="ac-title sel-h2">Race Setup</h2></div>
        <div class="sel-scroll sel-setup-body">
          <div class="sel-field" data-role="opp-field">
            <label class="sel-label" for="sel-opp">Opponents
              <output class="sel-val" data-role="opp-val"></output></label>
            <input id="sel-opp" class="sel-range" type="range" min="0" max="11" step="1"
              data-role="opp" aria-label="Number of opponents">
            <div class="sel-scale"><span>Solo</span><span>11 rivals</span></div>
          </div>

          <div class="sel-field">
            <label class="sel-label" for="sel-laps">Laps
              <output class="sel-val" data-role="laps-val"></output></label>
            <div class="sel-stepper">
              <button type="button" class="sel-step" data-laps="-1" aria-label="One lap fewer">&minus;</button>
              <input id="sel-laps" class="sel-range" type="range" min="1" max="20" step="1"
                data-role="laps" aria-label="Number of laps">
              <button type="button" class="sel-step" data-laps="1" aria-label="One lap more">+</button>
            </div>
            <div class="sel-scale"><span>1</span><span>20</span></div>
          </div>

          <div class="sel-field">
            <span class="sel-label">Time of day</span>
            <div class="sel-opt-grid" role="group" aria-label="Time of day">
              ${TIMES.map(([id, label]) => `
                <button type="button" class="sel-chip" data-time="${id}"
                  aria-pressed="false">${label}</button>`).join('')}
            </div>
          </div>

          <div class="sel-field">
            <span class="sel-label">Weather</span>
            <div class="sel-opt-grid" role="group" aria-label="Weather">
              ${WEATHERS.map(([id, label]) => `
                <button type="button" class="sel-chip" data-weather="${id}"
                  aria-pressed="false">${label}</button>`).join('')}
            </div>
          </div>

          <div class="sel-field">
            <span class="sel-label">Assists</span>
            ${ASSISTS.map(([key, label, hint]) => `
              <button type="button" class="sel-toggle" data-assist="${key}" aria-pressed="false">
                <span class="sel-toggle-text"><strong>${label}</strong><small>${hint}</small></span>
                <span class="sel-switch" aria-hidden="true"><span class="sel-knob"></span></span>
              </button>`).join('')}
          </div>
        </div>
      </aside>
    </main>

    <footer class="sel-foot">
      <div class="sel-summary" data-role="summary" aria-live="polite"></div>
      <div class="sel-keys" aria-hidden="true">
        <kbd>&uarr;&darr;&larr;&rarr;</kbd> browse &nbsp;<kbd>Tab</kbd> panels
        &nbsp;<kbd>Enter</kbd> start &nbsp;<kbd>Esc</kbd> back
      </div>
      <button type="button" class="ac-btn primary sel-start" data-act="start">
        Start Engine <span aria-hidden="true">&#9654;</span>
      </button>
    </footer>
  </div>`;

  const q = (sel) => rootEl.querySelector(sel);
  const qa = (sel) => [...rootEl.querySelectorAll(sel)];
  const carGrid = q('[data-role="car-grid"]');
  const trackList = q('[data-role="track-list"]');

  // Roster maxima for stat bars (guard empty roster).
  const maxOf = (key, fallback) =>
    Math.max(fallback, ...cars.map((c) => num(c[key], 0)));
  const MAX = {
    powerHp: maxOf('powerHp', 1), massKg: maxOf('massKg', 1),
    topSpeedKmh: maxOf('topSpeedKmh', 1),
    accelBest: Math.min(...cars.map((c) => num(c.accel0_100, 9)), 9),
    accelWorst: Math.max(...cars.map((c) => num(c.accel0_100, 0)), 3),
  };

  // ---- car cards ------------------------------------------------------------
  function statBar(label, valueText, frac) {
    const pct = Math.round(clamp(frac, 0.04, 1) * 100);
    return `<div class="sel-stat">
      <span class="sel-stat-label">${label}</span>
      <span class="sel-bar"><span class="sel-bar-fill" style="width:${pct}%"></span></span>
      <span class="sel-stat-val">${esc(valueText)}</span></div>`;
  }

  function carCard(c) {
    const selected = c.id === state.carId;
    const shownColor = selected ? state.color : validColor(c, null);
    const accelFrac = 1 - (num(c.accel0_100, MAX.accelWorst) - MAX.accelBest) /
      Math.max(0.1, MAX.accelWorst - MAX.accelBest);
    const swatches = (Array.isArray(c.colors) ? c.colors : []).map((hex) => `
      <button type="button" class="sel-swatch${selected && hex === state.color ? ' is-on' : ''}"
        data-swatch="${esc(hex)}" data-car="${esc(c.id)}" style="background:${esc(hex)}"
        aria-label="${esc(c.brand)} ${esc(c.name)} in ${esc(hex)}"
        aria-pressed="${selected && hex === state.color}"></button>`).join('');
    return `
    <article class="sel-card${selected ? ' is-selected' : ''}" data-car-card="${esc(c.id)}"
      data-nav="cars" tabindex="0" role="button" aria-pressed="${selected}"
      aria-label="${esc(c.brand)} ${esc(c.name)}, ${esc(CLASS_LABEL[c.class] || c.class || '')}, ${esc(c.year ?? '')}">
      <div class="sel-card-top">
        <span class="sel-badge sel-badge-${esc(c.class || 'road')}">${esc(CLASS_LABEL[c.class] || c.class || 'Car')}</span>
        <span class="sel-year">${esc(c.year ?? '')}${c.drivetrain ? ` &middot; ${esc(c.drivetrain)}` : ''}</span>
      </div>
      <div class="sel-car-art">${carSilhouette(c.class, shownColor)}</div>
      <div class="sel-brand">${esc(c.brand || '')}</div>
      <h3 class="ac-title sel-car-name">${esc(c.name || c.id)}</h3>
      <div class="sel-stats">
        ${statBar('Power', `${Math.round(num(c.powerHp, 0))} hp`, num(c.powerHp, 0) / MAX.powerHp)}
        ${statBar('Mass', `${Math.round(num(c.massKg, 0))} kg`, num(c.massKg, 0) / MAX.massKg)}
        ${statBar('0–100', `${num(c.accel0_100, 0).toFixed(1)} s`, accelFrac)}
        ${statBar('Top speed', `${Math.round(num(c.topSpeedKmh, 0))} km/h`, num(c.topSpeedKmh, 0) / MAX.topSpeedKmh)}
      </div>
      <div class="sel-swatches" role="group" aria-label="Colour">${swatches}</div>
    </article>`;
  }

  function renderCars() {
    const visible = cars.filter((c) =>
      state.classFilter === 'all' || c.class === state.classFilter);
    carGrid.innerHTML = visible.length
      ? visible.map(carCard).join('')
      : '<p class="sel-empty">No cars in this class yet.</p>';
    qa('[data-filter]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.filter === state.classFilter)));
    const c = car();
    q('[data-role="car-desc"]').textContent = c ? (c.desc || '') : '';
  }

  // ---- track cards ----------------------------------------------------------
  function trackCard(t) {
    const selected = t.id === state.trackId;
    const pts = trackPoints(t);
    const lengthKm = num(t.lengthKm, 0) > 0 ? num(t.lengthKm, 0) : perimeterKm(pts);
    return `
    <article class="sel-track${selected ? ' is-selected' : ''}" data-track-card="${esc(t.id)}"
      data-nav="tracks" tabindex="0" role="button" aria-pressed="${selected}"
      aria-label="${esc(t.name || t.id)}, ${esc(t.country || '')}, ${lengthKm ? lengthKm.toFixed(2) + ' kilometres' : ''}">
      <div class="sel-track-map">${trackSvg(pts, selected)}</div>
      <div class="sel-track-info">
        <div class="sel-track-head">
          <h3 class="ac-title sel-track-name">${esc(t.name || t.id)}</h3>
          ${selected ? '<span class="sel-check" aria-hidden="true">&#10003;</span>' : ''}
        </div>
        <div class="sel-track-meta">
          ${t.country ? `<span>${esc(t.country)}</span>` : ''}
          ${lengthKm ? `<span>${lengthKm.toFixed(2)} km</span>` : ''}
          ${pts.length ? `<span>${pts.length} corners</span>` : ''}
        </div>
        <p class="sel-track-desc">${esc(t.desc || '')}</p>
      </div>
    </article>`;
  }

  function renderTracks() {
    trackList.innerHTML = tracks.length
      ? tracks.map(trackCard).join('')
      : '<p class="sel-empty">No circuits available yet.</p>';
  }

  // ---- setup / summary ------------------------------------------------------
  function renderSetup() {
    qa('[data-mode]').forEach((b) => {
      const on = b.dataset.mode === state.mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    q('[data-role="mode-blurb"]').textContent =
      (MODES.find((m) => m.id === state.mode) || {}).blurb || '';

    const isTT = state.mode === 'timeTrial';
    q('[data-role="opp-field"]').hidden = isTT; // no traffic in time trial
    const opp = q('[data-role="opp"]');
    opp.value = String(state.opponents);
    q('[data-role="opp-val"]').textContent =
      state.opponents === 0 ? 'Solo' : `${state.opponents} rival${state.opponents > 1 ? 's' : ''}`;

    q('[data-role="laps"]').value = String(state.laps);
    q('[data-role="laps-val"]').textContent = `${state.laps} lap${state.laps > 1 ? 's' : ''}`;

    qa('[data-time]').forEach((b) => {
      const on = b.dataset.time === state.timeOfDay;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    qa('[data-weather]').forEach((b) => {
      const on = b.dataset.weather === state.weather;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    qa('[data-assist]').forEach((b) => {
      const on = !!settings.assists[b.dataset.assist];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });

    const c = car(); const t = track();
    const modeLabel = (MODES.find((m) => m.id === state.mode) || {}).label || state.mode;
    const grid = isTT ? 'solo' : `${state.opponents + 1} cars`;
    q('[data-role="summary"]').innerHTML =
      `<span class="sel-sum-dot" style="background:${esc(state.color)}"></span>` +
      `<strong>${esc(c ? `${c.brand} ${c.name}` : '—')}</strong>` +
      `<span class="sel-sum-sep">/</span>${esc(t ? t.name : '—')}` +
      `<span class="sel-sum-sep">/</span>${esc(modeLabel)} &middot; ${state.laps} laps &middot; ${grid}`;
    q('[data-act="start"]').disabled = !c || !t;
  }

  function renderAll() { renderCars(); renderTracks(); renderSetup(); }

  // ---- actions --------------------------------------------------------------
  function selectCar(id, color, { focus = false } = {}) {
    const c = cars.find((x) => x.id === id);
    if (!c) return;
    const changed = state.carId !== id;
    state.carId = id;
    state.color = validColor(c, color ?? (changed ? null : state.color));
    renderCars(); renderSetup(); persist(); previewCar();
    if (focus) {
      const el = carGrid.querySelector(`[data-car-card="${CSS.escape(id)}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'nearest' });
    }
  }
  function selectTrack(id, { focus = false } = {}) {
    if (!tracks.some((t) => t.id === id)) return;
    state.trackId = id;
    renderTracks(); renderSetup(); persist(); previewTrack();
    if (focus) {
      const el = trackList.querySelector(`[data-track-card="${CSS.escape(id)}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'nearest' });
    }
  }
  function start() {
    const c = car(); const t = track();
    if (!c || !t) return;
    persist();
    game.startRace?.({
      mode: state.mode,
      carId: state.carId,
      trackId: state.trackId,
      color: state.color,
      opponents: state.mode === 'timeTrial' ? 0 : state.opponents,
      laps: state.laps,
      timeOfDay: state.timeOfDay,
      weather: state.weather,
    });
  }
  function back() {
    persist();
    if (typeof game.openMenu === 'function') game.openMenu();
    else game.toMenu?.();
  }

  // ---- events (delegated; one listener set, removed on unmount) -------------
  function onClick(e) {
    const swatch = e.target.closest('[data-swatch]');
    if (swatch) { selectCar(swatch.dataset.car, swatch.dataset.swatch); return; }

    const carEl = e.target.closest('[data-car-card]');
    if (carEl) { selectCar(carEl.dataset.carCard); return; }
    const trackEl = e.target.closest('[data-track-card]');
    if (trackEl) { selectTrack(trackEl.dataset.trackCard); return; }

    const modeBtn = e.target.closest('[data-mode]');
    if (modeBtn) { state.mode = modeBtn.dataset.mode; renderSetup(); persist(); return; }
    const filterBtn = e.target.closest('[data-filter]');
    if (filterBtn) { state.classFilter = filterBtn.dataset.filter; renderCars(); return; }
    const timeBtn = e.target.closest('[data-time]');
    if (timeBtn) { state.timeOfDay = timeBtn.dataset.time; renderSetup(); persist(); return; }
    const weatherBtn = e.target.closest('[data-weather]');
    if (weatherBtn) { state.weather = weatherBtn.dataset.weather; renderSetup(); persist(); return; }
    const assistBtn = e.target.closest('[data-assist]');
    if (assistBtn) {
      const k = assistBtn.dataset.assist;
      settings.assists[k] = !settings.assists[k];
      renderSetup(); persist(); return;
    }
    const lapBtn = e.target.closest('[data-laps]');
    if (lapBtn) {
      state.laps = clamp(state.laps + (+lapBtn.dataset.laps), 1, 20);
      renderSetup(); persist(); return;
    }
    const act = e.target.closest('[data-act]');
    if (act?.dataset.act === 'start') start();
    else if (act?.dataset.act === 'back') back();
  }

  function onInput(e) {
    if (e.target.matches('[data-role="opp"]')) {
      state.opponents = clamp(Math.round(+e.target.value), 0, 11);
      renderSetup(); persist();
    } else if (e.target.matches('[data-role="laps"]')) {
      state.laps = clamp(Math.round(+e.target.value), 1, 20);
      renderSetup(); persist();
    }
  }

  function onKeydown(e) {
    if (e.key === 'Escape') { e.preventDefault(); back(); return; }
    if (e.key === 'Enter') { e.preventDefault(); start(); return; }
    if (!e.key.startsWith('Arrow')) return;

    const cardEl = document.activeElement?.closest?.('[data-nav]');
    if (!cardEl || !rootEl.contains(cardEl)) return; // sliders keep native arrows
    e.preventDefault();

    const group = cardEl.dataset.nav;
    const items = qa(`[data-nav="${group}"]`);
    const i = items.indexOf(cardEl);
    if (i < 0) return;
    // Grid column count from layout: items sharing the first row's offsetTop.
    const cols = group === 'cars'
      ? Math.max(1, items.filter((el) => el.offsetTop === items[0].offsetTop).length)
      : 1;
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    const next = items[clamp(i + delta, 0, items.length - 1)];
    if (!next || next === cardEl) return;
    if (group === 'cars') selectCar(next.dataset.carCard, null, { focus: true });
    else selectTrack(next.dataset.trackCard, { focus: true });
  }

  rootEl.addEventListener('click', onClick);
  rootEl.addEventListener('input', onInput);
  document.addEventListener('keydown', onKeydown);

  renderAll();
  persist();
  previewCar();
  previewTrack();
  // Land keyboard focus on the selected car so arrows work immediately.
  carGrid.querySelector('.sel-card.is-selected')?.focus({ preventScroll: true });

  const instance = {
    unmount: () => unmount(),
    teardown() {
      rootEl.removeEventListener('click', onClick);
      rootEl.removeEventListener('input', onInput);
      document.removeEventListener('keydown', onKeydown);
      style.remove();
      rootEl.innerHTML = '';
    },
  };
  current = instance;
  return instance;
}

// ---------------------------------------------------------------------------
// Procedural art: car silhouettes + track outline (original, no game assets)
// ---------------------------------------------------------------------------

function carSilhouette(cls, color) {
  const fill = esc(color || '#e10600');
  const wheel = (cx, r = 11) =>
    `<circle cx="${cx}" cy="50" r="${r}" fill="#0a0a0c"/>` +
    `<circle cx="${cx}" cy="50" r="${r * 0.45}" fill="#3a3a42"/>`;
  const bodies = {
    // Low wedge, big rear wing, splitter.
    gt3: `<path d="M8 46 L30 40 L58 38 L84 22 L128 20 L152 36 L196 34 L196 26 L212 26 L212 46 L196 48 A16 16 0 0 0 164 48 L76 48 A16 16 0 0 0 44 48 L10 48 Z" fill="${fill}"/>` +
         `<path d="M86 24 L124 22 L144 35 L98 36 Z" fill="#101418" opacity=".85"/>`,
    // Open wheels, nose cone, airbox, wings.
    formula: `<path d="M6 48 L52 44 L96 40 L112 24 L124 24 L132 38 L168 40 L196 34 L196 24 L210 24 L210 48 L182 48 L150 48 L84 48 L40 48 Z" fill="${fill}"/>` +
             `<path d="M100 40 L114 27 L122 27 L128 40 Z" fill="#101418"/>` +
             `<rect x="4" y="44" width="34" height="5" fill="#15151a"/>`,
    // Rounded 1960s sports-racer.
    classic: `<path d="M10 46 C14 36 34 33 58 32 C78 20 104 16 126 24 C150 27 190 32 206 40 C212 43 212 48 204 48 L188 48 A16 16 0 0 0 156 48 L78 48 A16 16 0 0 0 46 48 L16 48 C10 48 8 48 10 46 Z" fill="${fill}"/>` +
             `<path d="M84 30 C96 21 112 20 124 27 L128 31 Z" fill="#101418" opacity=".85"/>`,
    // Boxy coupe, ducktail, deep dish.
    drift: `<path d="M10 47 L16 36 L52 33 L76 19 L132 18 L156 32 L198 34 L206 28 L212 28 L210 47 L192 48 A16 16 0 0 0 160 48 L78 48 A16 16 0 0 0 46 48 L12 48 Z" fill="${fill}"/>` +
           `<path d="M82 22 L128 21 L148 32 L94 33 Z" fill="#101418" opacity=".85"/>`,
    // Default road coupe / hatch.
    road: `<path d="M10 47 C16 38 38 35 60 33 C80 20 108 16 134 22 C162 27 192 34 206 41 C212 44 211 48 203 48 L188 48 A16 16 0 0 0 156 48 L78 48 A16 16 0 0 0 46 48 L16 48 C11 48 8 48 10 47 Z" fill="${fill}"/>` +
          `<path d="M84 31 C98 22 118 20 134 25 L148 32 Z" fill="#101418" opacity=".85"/>`,
  };
  const bigWheels = cls === 'formula';
  return `<svg viewBox="0 0 220 64" class="sel-car-svg" aria-hidden="true" focusable="false">
    <ellipse cx="110" cy="58" rx="98" ry="4" fill="#000" opacity=".45"/>
    ${bodies[cls] || bodies.road}
    ${wheel(60, bigWheels ? 13 : 11)}${wheel(172, bigWheels ? 13 : 11)}
  </svg>`;
}

/** Normalise controlPoints ([[x,z],...] or [{x,z},...]) to [[x,z],...]. */
function trackPoints(t) {
  const raw = Array.isArray(t?.controlPoints) ? t.controlPoints : [];
  const pts = [];
  for (const p of raw) {
    const x = Array.isArray(p) ? +p[0] : +p?.x;
    const z = Array.isArray(p) ? +p[1] : +p?.z;
    if (Number.isFinite(x) && Number.isFinite(z)) pts.push([x, z]);
  }
  return pts;
}

function perimeterKm(pts) {
  if (pts.length < 2) return 0;
  let m = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    m += Math.hypot(x2 - x1, z2 - z1);
  }
  return m / 1000;
}

/** Mini circuit outline: control points scaled into a 100x72 viewBox,
 *  smoothed with quadratic curves through segment midpoints, closed loop. */
function trackSvg(pts, selected) {
  if (pts.length < 3) {
    return '<svg viewBox="0 0 100 72" class="sel-track-svg" aria-hidden="true">' +
      '<circle cx="50" cy="36" r="24" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="3"/></svg>';
  }
  const xs = pts.map((p) => p[0]); const zs = pts.map((p) => p[1]);
  const minX = Math.min(...xs); const maxX = Math.max(...xs);
  const minZ = Math.min(...zs); const maxZ = Math.max(...zs);
  const pad = 7; const W = 100; const H = 72;
  const scale = Math.min((W - pad * 2) / Math.max(1, maxX - minX),
                         (H - pad * 2) / Math.max(1, maxZ - minZ));
  const ox = (W - (maxX - minX) * scale) / 2;
  const oy = (H - (maxZ - minZ) * scale) / 2;
  // x -> right, z -> up (map orientation).
  const P = pts.map(([x, z]) => [
    ox + (x - minX) * scale,
    H - (oy + (z - minZ) * scale),
  ]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M ${mid(P[P.length - 1], P[0]).map((v) => v.toFixed(1)).join(' ')}`;
  for (let i = 0; i < P.length; i++) {
    const m = mid(P[i], P[(i + 1) % P.length]);
    d += ` Q ${P[i][0].toFixed(1)} ${P[i][1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  }
  d += ' Z';
  const stroke = selected ? 'var(--ac-red,#e10600)' : 'rgba(242,242,242,.75)';
  return `<svg viewBox="0 0 ${W} ${H}" class="sel-track-svg" aria-hidden="true" focusable="false">
    <path d="${d}" fill="none" stroke="#000" stroke-width="5.5" stroke-linejoin="round" opacity=".55"/>
    <path d="${d}" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"/>
    <circle cx="${P[0][0].toFixed(1)}" cy="${P[0][1].toFixed(1)}" r="2.6"
      fill="#fff" stroke="#000" stroke-width="1"/>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Styles (scoped under .sel-*, colours from ui.css --ac-* variables)
// ---------------------------------------------------------------------------

const CSS = `
.sel-root{position:absolute;inset:0;display:flex;flex-direction:column;gap:12px;
  padding:16px 20px 14px;color:var(--ac-text,#f2f2f2);overflow:hidden;
  background:linear-gradient(160deg,rgba(10,10,13,.72),rgba(10,10,13,.92) 60%,rgba(30,4,4,.9));
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.sel-root *{box-sizing:border-box}
.sel-root [hidden]{display:none!important}
.sel-root button{font:inherit;color:inherit}
.sel-root :focus-visible{outline:2px solid var(--ac-red2,#ff2a1f);outline-offset:2px}

/* header */
.sel-head{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.sel-back{flex:none}
.sel-head-title{flex:1;min-width:220px}
.sel-h1{margin:0;font-size:clamp(24px,3.4vw,40px);line-height:1}
.sel-h1 span{color:var(--ac-red2,#ff2a1f)}
.sel-sub{margin:4px 0 0;color:var(--ac-muted,rgba(242,242,242,.62));font-size:13px}
.sel-modes{display:flex;gap:4px;background:rgba(0,0,0,.45);padding:4px;
  border:1px solid var(--ac-border,rgba(255,255,255,.12));
  clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.sel-mode{background:transparent;border:0;padding:9px 16px;cursor:pointer;
  font-weight:800;font-style:italic;letter-spacing:.05em;text-transform:uppercase;
  font-size:13px;color:var(--ac-muted,rgba(242,242,242,.62))}
.sel-mode:hover{color:#fff}
.sel-mode.is-on{background:var(--ac-red,#e10600);color:#fff;
  clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%)}

/* columns */
.sel-main{flex:1;min-height:0;display:grid;gap:12px;
  grid-template-columns:minmax(0,1.55fr) minmax(0,1fr) 308px}
.sel-col{display:flex;flex-direction:column;min-height:0;padding:14px;
  clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px)}
.sel-col-head{display:flex;align-items:center;justify-content:space-between;
  gap:10px;flex-wrap:wrap;margin-bottom:10px}
.sel-h2{margin:0;font-size:19px;border-left:4px solid var(--ac-red,#e10600);padding-left:9px}
.sel-scroll{flex:1;min-height:0;overflow-y:auto;padding-right:4px;scrollbar-width:thin;
  scrollbar-color:rgba(255,255,255,.28) transparent}
.sel-scroll::-webkit-scrollbar{width:8px}
.sel-scroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,.22)}
.sel-empty{color:var(--ac-muted,rgba(242,242,242,.62));font-size:14px}

/* chips (filters / time / weather) */
.sel-filters,.sel-opt-grid{display:flex;flex-wrap:wrap;gap:5px}
.sel-chip{background:rgba(255,255,255,.06);border:1px solid var(--ac-border,rgba(255,255,255,.12));
  padding:5px 11px;cursor:pointer;font-size:12px;font-weight:700;letter-spacing:.04em;
  text-transform:uppercase;color:var(--ac-muted,rgba(242,242,242,.62))}
.sel-chip:hover{color:#fff;border-color:rgba(255,255,255,.4)}
.sel-chip[aria-pressed="true"],.sel-chip.is-on{background:var(--ac-red,#e10600);
  border-color:var(--ac-red,#e10600);color:#fff}

/* car grid */
.sel-car-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(218px,1fr));
  gap:10px;align-content:start}
.sel-card{background:linear-gradient(165deg,rgba(255,255,255,.07),rgba(255,255,255,.02));
  border:1px solid var(--ac-border,rgba(255,255,255,.12));padding:12px;cursor:pointer;
  transition:border-color .12s,background .12s,transform .12s}
.sel-card:hover{border-color:rgba(255,255,255,.45);transform:translateY(-1px)}
.sel-card.is-selected{border-color:var(--ac-red,#e10600);
  background:linear-gradient(165deg,rgba(225,6,0,.22),rgba(255,255,255,.03));
  box-shadow:inset 0 0 0 1px var(--ac-red,#e10600)}
.sel-card-top{display:flex;justify-content:space-between;align-items:center}
.sel-badge{font-size:10px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;
  padding:3px 8px;background:#333;color:#fff;
  clip-path:polygon(5px 0,100% 0,calc(100% - 5px) 100%,0 100%)}
.sel-badge-gt3{background:var(--ac-red,#e10600)}
.sel-badge-formula{background:#6d28d9}
.sel-badge-classic{background:#92600a}
.sel-badge-drift{background:#0e7490}
.sel-badge-road{background:#3f4756}
.sel-year{font-size:12px;color:var(--ac-muted,rgba(242,242,242,.62));font-weight:700}
.sel-car-art{margin:4px 0 2px}
.sel-car-svg{width:100%;height:auto;display:block}
.sel-brand{font-size:11px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;
  color:var(--ac-muted,rgba(242,242,242,.62))}
.sel-car-name{margin:1px 0 9px;font-size:21px;line-height:1.05}
.sel-stats{display:grid;gap:5px}
.sel-stat{display:grid;grid-template-columns:62px 1fr 62px;align-items:center;gap:8px;
  font-size:11px}
.sel-stat-label{text-transform:uppercase;letter-spacing:.06em;font-weight:700;
  color:var(--ac-muted,rgba(242,242,242,.62))}
.sel-stat-val{text-align:right;font-weight:800;font-variant-numeric:tabular-nums}
.sel-bar{height:6px;background:rgba(255,255,255,.12);overflow:hidden;
  clip-path:polygon(3px 0,100% 0,calc(100% - 3px) 100%,0 100%)}
.sel-bar-fill{display:block;height:100%;background:linear-gradient(90deg,#8f0400,var(--ac-red2,#ff2a1f));
  transition:width .35s ease}
.sel-swatches{display:flex;gap:6px;margin-top:11px}
.sel-swatch{width:22px;height:22px;border-radius:50%;cursor:pointer;padding:0;
  border:2px solid rgba(255,255,255,.25)}
.sel-swatch:hover{border-color:#fff;transform:scale(1.12)}
.sel-swatch.is-on{border-color:#fff;box-shadow:0 0 0 2px var(--ac-red,#e10600)}
.sel-car-desc{margin:10px 2px 0;font-size:12.5px;line-height:1.45;min-height:2.6em;
  color:var(--ac-muted,rgba(242,242,242,.62));
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}

/* track list */
.sel-track-list{display:flex;flex-direction:column;gap:10px}
.sel-track{display:flex;gap:13px;align-items:center;cursor:pointer;padding:11px 13px;
  background:linear-gradient(165deg,rgba(255,255,255,.06),rgba(255,255,255,.02));
  border:1px solid var(--ac-border,rgba(255,255,255,.12));
  transition:border-color .12s,background .12s}
.sel-track:hover{border-color:rgba(255,255,255,.45)}
.sel-track.is-selected{border-color:var(--ac-red,#e10600);
  background:linear-gradient(165deg,rgba(225,6,0,.2),rgba(255,255,255,.03));
  box-shadow:inset 0 0 0 1px var(--ac-red,#e10600)}
.sel-track-map{flex:none;width:104px}
.sel-track-svg{width:100%;height:auto;display:block}
.sel-track-info{min-width:0;flex:1}
.sel-track-head{display:flex;align-items:center;gap:8px}
.sel-track-name{margin:0;font-size:18px;line-height:1.1}
.sel-check{color:var(--ac-green,#2ee66b);font-weight:900}
.sel-track-meta{display:flex;flex-wrap:wrap;gap:4px 12px;margin:4px 0 5px;
  font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;
  color:var(--ac-amber,#ffb300)}
.sel-track-desc{margin:0;font-size:12.5px;line-height:1.45;
  color:var(--ac-muted,rgba(242,242,242,.62));
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}

/* setup */
.sel-setup-body{display:flex;flex-direction:column;gap:18px}
.sel-field{display:flex;flex-direction:column;gap:8px}
.sel-label{display:flex;justify-content:space-between;align-items:baseline;
  font-size:12px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;
  color:var(--ac-muted,rgba(242,242,242,.62))}
.sel-val{color:#fff;font-size:14px;letter-spacing:.02em;text-transform:none;
  font-variant-numeric:tabular-nums}
.sel-range{width:100%;accent-color:var(--ac-red,#e10600);height:26px;cursor:pointer;margin:0}
.sel-scale{display:flex;justify-content:space-between;font-size:11px;
  color:var(--ac-muted,rgba(242,242,242,.62))}
.sel-stepper{display:flex;align-items:center;gap:8px}
.sel-step{flex:none;width:32px;height:32px;cursor:pointer;font-size:18px;font-weight:900;
  background:rgba(255,255,255,.07);border:1px solid var(--ac-border,rgba(255,255,255,.12))}
.sel-step:hover{background:var(--ac-red,#e10600)}
.sel-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;
  width:100%;text-align:left;cursor:pointer;padding:9px 11px;
  background:rgba(255,255,255,.05);border:1px solid var(--ac-border,rgba(255,255,255,.12))}
.sel-toggle:hover{border-color:rgba(255,255,255,.4)}
.sel-toggle-text{display:flex;flex-direction:column}
.sel-toggle-text strong{font-size:14px;letter-spacing:.04em;text-transform:uppercase}
.sel-toggle-text small{color:var(--ac-muted,rgba(242,242,242,.62));font-size:11.5px}
.sel-switch{flex:none;width:46px;height:24px;border-radius:12px;position:relative;
  background:rgba(255,255,255,.16);transition:background .15s}
.sel-knob{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;
  background:#cfcfd6;transition:left .15s,background .15s}
.sel-toggle.is-on .sel-switch{background:var(--ac-red,#e10600)}
.sel-toggle.is-on .sel-knob{left:25px;background:#fff}

/* footer */
.sel-foot{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.sel-summary{display:flex;align-items:center;gap:8px;flex:1;min-width:240px;
  font-size:14px;flex-wrap:wrap}
.sel-sum-dot{width:14px;height:14px;border-radius:50%;flex:none;
  border:2px solid rgba(255,255,255,.5)}
.sel-sum-sep{color:var(--ac-red2,#ff2a1f);font-weight:900}
.sel-keys{font-size:11.5px;color:var(--ac-muted,rgba(242,242,242,.62))}
.sel-keys kbd{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.25);
  border-bottom-width:2px;padding:1px 6px;border-radius:3px;font-family:inherit;font-size:11px}
.sel-start{flex:none;font-size:clamp(17px,2.2vw,23px);font-style:italic;
  padding:15px 42px;letter-spacing:.08em;
  box-shadow:0 6px 28px rgba(225,6,0,.45)}
.sel-start:hover:not(:disabled){transform:translateY(-1px)}
.sel-start:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}

/* responsive: stack setup under, then single scrolling column */
@media (max-width:1180px){
  .sel-main{grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);
    grid-template-rows:minmax(0,1fr) auto}
  .sel-setup{grid-column:1/-1}
  .sel-setup-body{flex-direction:row;flex-wrap:wrap}
  .sel-setup .sel-field{flex:1 1 210px}
}
@media (max-width:780px){
  .sel-root{overflow-y:auto;padding:12px}
  .sel-main{display:flex;flex-direction:column}
  .sel-col{min-height:0}
  .sel-scroll{overflow:visible}
  .sel-car-grid{grid-template-columns:repeat(auto-fill,minmax(180px,1fr))}
  .sel-keys{display:none}
  .sel-start{width:100%}
  .sel-modes{width:100%;overflow-x:auto}
}
`;
