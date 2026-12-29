// src/ui/select.js — WEB-AC car / track / race-setup screen.
// Exact-clone pass (F5): Content Manager Quick Drive + CM car picker +
// CM-Linux track grid, per recon/ui/{car-select-showroom,track-select,
// race-setup-session}.md. DOM only, injects its own <style> (removed on
// unmount). Square corners, dark CM palette, blue car selection, red
// track selection, big green GO bottom-right.
//
// Contract kept: mount(root, game, opts) -> { unmount }, CARS/TRACKS
// imports, game.previewCar/previewTrack hooks, settings.lastConfig
// persistence, keyboard (arrows / Enter / Esc / "/" track search).
// startRace config: { mode, carId, trackId, color, opponents, laps,
// timeOfDay, weather } with canonical mode ids practice|timetrial|race|quali.
// Time is shown AC-style as a clock (08:00–18:00, 30-min steps) and mapped
// onto the engine enum dawn|noon|dusk; the exact clock + weather preset id
// ride along in lastConfig as extras so the form restores faithfully.
// Car/track fields are read tolerantly (name/brand/class|category,
// powerHp|bhp, colors|liveries, lengthKm|lengthM, ...) so the roster can
// be re-skinned in the data files without touching this screen.

import { CARS } from '../data/cars.js';
import { TRACKS } from '../data/tracks.js';

// ---------------------------------------------------------------------------
// Constants / normalisation
// ---------------------------------------------------------------------------

const MODES = [
  { id: 'practice',  label: 'Practice',   blurb: 'Free running. Learn the circuit, no pressure.' },
  { id: 'timetrial', label: 'Time Trial', blurb: 'You, the clock and a ghost. No traffic.' },
  { id: 'race',      label: 'Race',       blurb: 'Lights out against a full grid.' },
  { id: 'quali',     label: 'Qualifying', blurb: 'Set a lap to earn your grid slot, then race.' },
];
const MODE_ALIASES = {
  practice: 'practice', timetrial: 'timetrial', timeTrial: 'timetrial',
  'time-trial': 'timetrial', hotlap: 'timetrial', race: 'race',
  'quick-race': 'race', quickRace: 'race', quali: 'quali',
  qualifying: 'quali', weekend: 'quali', 'race-weekend': 'quali',
};
// AC vanilla weather presets (fog -> heavy clouds, no rain) + Rain (CSP/CM).
// `value` is the engine weather enum handed to startRace.
const WEATHER_PRESETS = [
  ['heavyFog', 'Heavy Fog', 'fog'],
  ['lightFog', 'Light Fog', 'fog'],
  ['clear', 'Clear', 'clear'],
  ['midClear', 'Mid Clear', 'clear'],
  ['lightClouds', 'Light Clouds', 'cloudy'],
  ['midClouds', 'Mid Clouds', 'cloudy'],
  ['heavyClouds', 'Heavy Clouds', 'overcast'],
  ['rain', 'Rain', 'rain'],
];
const WEATHER_BY_VALUE = {
  clear: 'clear', cloudy: 'midClouds', overcast: 'heavyClouds',
  fog: 'lightFog', lightRain: 'rain', rain: 'rain', heavyRain: 'rain', storm: 'rain',
};
// Clock (08:00–18:00) <-> engine timeOfDay enum.
const CLOCK_BY_ENUM = { dawn: 8, morning: 10, noon: 13, afternoon: 15, sunset: 17, dusk: 18, night: 18, midnight: 18 };
const enumForClock = (h) => (h < 10 ? 'dawn' : h < 16.5 ? 'noon' : 'dusk');
const clockLabel = (h) => {
  const hh = Math.floor(h); const mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};
const clockName = (h) => (h < 10 ? 'Morning' : h < 12 ? 'Late morning' : h < 14.5 ? 'Midday'
  : h < 16.5 ? 'Afternoon' : h < 17.5 ? 'Golden hour' : 'Evening');

const ASSISTS = [
  ['abs', 'ABS', 'Anti-lock braking'],
  ['tc', 'Traction control', 'Factory TC'],
  ['autoGear', 'Automatic gearbox', 'Auto clutch + blip'],
];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback) => (Number.isFinite(+v) ? +v : fallback);
const titleCase = (s) => String(s || '').replace(/[-_]+/g, ' ')
  .replace(/\b\w/g, (c) => c.toUpperCase());

// Tolerant field accessors — render whatever the data files give.
const carClass = (c) => c?.class || c?.category || c?.cls || '';
const carPower = (c) => num(c?.powerHp ?? c?.bhp ?? c?.power, 0);
const carTorque = (c) => num(c?.torqueNm ?? c?.nm ?? c?.torque, 0);
const carMass = (c) => num(c?.massKg ?? c?.weightKg ?? c?.kg, 0);
const carTop = (c) => num(c?.topSpeedKmh ?? c?.topKmh ?? c?.topSpeed, 0);
const carAccel = (c) => num(c?.accel0_100 ?? c?.accel0100 ?? c?.accel, 0);
const carDesc = (c) => c?.desc || c?.description || '';
function carColors(c) {
  if (Array.isArray(c?.colors) && c.colors.length) return c.colors;
  if (Array.isArray(c?.liveries) && c.liveries.length) {
    return c.liveries.map((l) => (typeof l === 'string' ? l : l?.base || l?.color)).filter(Boolean);
  }
  return ['#c8102e'];
}
const trackLengthM = (t) => {
  const m = num(t?.lengthM ?? t?.length, 0);
  if (m > 0) return m;
  const km = num(t?.lengthKm, 0);
  return km > 0 ? km * 1000 : 0;
};
const trackPitBoxes = (t) => num(t?.pitBoxes ?? t?.pitboxes ?? t?.gridSlots, 0);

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
// mount(rootEl, game, opts={mode,carId,trackId,...}) -> { unmount() }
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
  const classes = [...new Set(cars.map(carClass).filter(Boolean))];

  // ---- initial state: opts > lastConfig > first entries -------------------
  const pickCar = cars.find((c) => c.id === (opts.carId ?? last.carId)) || cars[0] || null;
  const pickTrack = tracks.find((t) => t.id === (opts.trackId ?? last.trackId)) || tracks[0] || null;
  const preset0 = WEATHER_PRESETS.some(([id]) => id === (opts.weatherPreset ?? last.weatherPreset))
    ? (opts.weatherPreset ?? last.weatherPreset)
    : (WEATHER_BY_VALUE[opts.weather ?? last.weather] || 'midClear');
  const clock0 = clamp(num(opts.timeClock ?? last.timeClock,
    CLOCK_BY_ENUM[opts.timeOfDay ?? last.timeOfDay] ?? 13), 8, 18);

  const state = {
    mode: MODE_ALIASES[opts.mode] || MODE_ALIASES[last.mode] || 'race',
    carId: pickCar ? pickCar.id : null,
    trackId: pickTrack ? pickTrack.id : null,
    color: null,
    opponents: clamp(Math.round(num(opts.opponents ?? last.opponents, 11)), 0, 11),
    laps: clamp(Math.round(num(opts.laps ?? last.laps, 5)), 1, 50),
    timeClock: Math.round(clock0 * 2) / 2,
    weatherPreset: preset0,
    classFilter: 'all',
    trackQuery: '',
  };
  state.color = validColor(pickCar, opts.color ?? last.color);

  function validColor(car, color) {
    const palette = carColors(car);
    return palette.includes(color) ? color : palette[0];
  }
  const car = () => cars.find((c) => c.id === state.carId) || cars[0] || null;
  const track = () => tracks.find((t) => t.id === state.trackId) || tracks[0] || null;
  const weatherValue = () =>
    (WEATHER_PRESETS.find(([id]) => id === state.weatherPreset) || [])[2] || 'clear';
  const oppCap = () => {
    const pits = trackPitBoxes(track());
    return pits > 1 ? Math.min(11, pits - 1) : 11;
  };

  // ---- persistence + preview hooks (all defensive) ------------------------
  function persist() {
    settings.lastConfig = {
      mode: state.mode, carId: state.carId, trackId: state.trackId,
      color: state.color, opponents: state.opponents, laps: state.laps,
      timeOfDay: enumForClock(state.timeClock), weather: weatherValue(),
      // Extras so the exact AC form (clock / preset) restores as left.
      timeClock: state.timeClock, weatherPreset: state.weatherPreset,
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
    <header class="sel-chrome">
      <button type="button" class="sel-back" data-act="back"
        aria-label="Back to main menu">&larr; Back</button>
      <nav class="sel-micro" aria-label="Sections">
        <span class="is-on">Drive</span><span>Content</span><span>Settings</span>
      </nav>
      <div class="sel-counts">${cars.length} cars &middot; ${tracks.length} layouts</div>
    </header>

    <main class="sel-main">
      <!-- Cars: CM picker hero over a class-filtered grid -->
      <section class="sel-col sel-cars" aria-label="Cars">
        <div class="sel-hero" data-role="hero"></div>
        <div class="sel-filter-row">
          <span class="sel-filter-cats" aria-hidden="true">Brands&nbsp; Countries&nbsp;
            <strong>Categories</strong>&nbsp; Tags&nbsp; All</span>
          <div class="sel-filters" role="group" aria-label="Filter by class">
            ${['all', ...classes].map((k) => `
              <button type="button" class="sel-chip" data-filter="${esc(k)}"
                aria-pressed="${k === 'all'}">${k === 'all' ? 'All' : esc(titleCase(k))}</button>`).join('')}
          </div>
        </div>
        <div class="sel-scroll sel-car-grid" data-role="car-grid"></div>
        <p class="sel-foot-count" data-role="car-count"></p>
      </section>

      <!-- Tracks: CM-Linux card grid -->
      <section class="sel-col sel-tracks" aria-label="Tracks">
        <div class="sel-track-head">
          <h2 class="sel-choose">Choose a track</h2>
          <input type="search" class="sel-search" data-role="track-search"
            placeholder="Search tracks…" aria-label="Search tracks">
          <span class="sel-layouts" data-role="track-count"></span>
        </div>
        <div class="sel-scroll sel-track-grid" data-role="track-grid"></div>
      </section>

      <!-- Race setup: CM Quick Drive rows -->
      <aside class="sel-col sel-setup" aria-label="Race setup">
        <h2 class="sel-setup-title">Quick Drive</h2>
        <p class="sel-blurb" data-role="mode-blurb"></p>
        <div class="sel-scroll sel-setup-body">
          <div class="sel-group">
            <span class="sel-group-label">Session</span>
            <div class="sel-modes" role="tablist" aria-label="Race mode">
              ${MODES.map((m) => `
                <button type="button" role="tab" class="sel-mode" data-mode="${m.id}"
                  aria-selected="false">${esc(m.label)}</button>`).join('')}
            </div>
            <div class="sel-row" data-role="opp-field">
              <label class="sel-row-label" for="sel-opp">Opponents</label>
              <input id="sel-opp" class="sel-range" type="range" min="0" max="11" step="1"
                data-role="opp" aria-label="Number of opponents">
              <output class="sel-row-val" data-role="opp-val"></output>
            </div>
            <div class="sel-row">
              <label class="sel-row-label" for="sel-laps">Laps</label>
              <span class="sel-stepper">
                <button type="button" class="sel-step" data-laps="-1" aria-label="One lap fewer">&minus;</button>
                <input id="sel-laps" class="sel-range" type="range" min="1" max="50" step="1"
                  data-role="laps" aria-label="Number of laps">
                <button type="button" class="sel-step" data-laps="1" aria-label="One lap more">+</button>
              </span>
              <output class="sel-row-val" data-role="laps-val"></output>
            </div>
          </div>

          <div class="sel-group">
            <span class="sel-group-label">Conditions</span>
            <div class="sel-row">
              <label class="sel-row-label" for="sel-time">Time</label>
              <input id="sel-time" class="sel-range" type="range" min="8" max="18" step="0.5"
                data-role="time" aria-label="Time of day, 08:00 to 18:00">
              <output class="sel-row-val" data-role="time-val"></output>
            </div>
            <div class="sel-row sel-row-top">
              <span class="sel-row-label">Weather</span>
              <div class="sel-weather" role="group" aria-label="Weather preset">
                ${WEATHER_PRESETS.map(([id, label]) => `
                  <button type="button" class="sel-wx" data-weather="${id}"
                    aria-pressed="false">${label}</button>`).join('')}
              </div>
            </div>
          </div>

          <div class="sel-group">
            <span class="sel-group-label">Assists</span>
            ${ASSISTS.map(([key, label, hint]) => `
              <button type="button" class="sel-toggle" data-assist="${key}" aria-pressed="false">
                <span class="sel-toggle-text"><strong>${label}</strong><small>${hint}</small></span>
                <span class="sel-check" aria-hidden="true"></span>
              </button>`).join('')}
            <div class="sel-row">
              <label class="sel-row-label" for="sel-stab">Stability</label>
              <input id="sel-stab" class="sel-range" type="range" min="0" max="100" step="5"
                data-role="stability" aria-label="Stability control percent">
              <output class="sel-row-val" data-role="stab-val"></output>
            </div>
          </div>
        </div>
      </aside>
    </main>

    <footer class="sel-foot">
      <div class="sel-summary" data-role="summary" aria-live="polite"></div>
      <div class="sel-keys" aria-hidden="true">
        <kbd>Enter</kbd> Go &nbsp;<kbd>Esc</kbd> Close &nbsp;<kbd>/</kbd> Search
        &nbsp;<kbd>&uarr;&darr;&larr;&rarr;</kbd> Browse
      </div>
      <button type="button" class="sel-go" data-act="start">GO!</button>
    </footer>
  </div>`;

  const q = (sel) => rootEl.querySelector(sel);
  const qa = (sel) => [...rootEl.querySelectorAll(sel)];
  const heroEl = q('[data-role="hero"]');
  const carGrid = q('[data-role="car-grid"]');
  const trackGrid = q('[data-role="track-grid"]');

  // Roster maxima for hero bars (guard empty roster).
  const maxPower = Math.max(1, ...cars.map(carPower));
  const maxTorque = Math.max(1, ...cars.map(carTorque));

  // ---- hero: selected-car panel (CM picker) --------------------------------
  function specBar(label, valueText, frac, cls) {
    const pct = Math.round(clamp(frac, 0.03, 1) * 100);
    return `<div class="sel-stat">
      <span class="sel-stat-label">${label}</span>
      <span class="sel-bar"><span class="sel-bar-fill ${cls}" style="width:${pct}%"></span></span>
      <span class="sel-stat-val">${esc(valueText)}</span></div>`;
  }

  function renderHero() {
    const c = car();
    if (!c) { heroEl.innerHTML = '<p class="sel-empty">No cars available.</p>'; return; }
    const power = carPower(c); const torque = carTorque(c);
    const mass = carMass(c); const top = carTop(c); const accel = carAccel(c);
    const specBits = [
      power ? `${Math.round(power)}bhp` : '',
      torque ? `${Math.round(torque)}Nm` : '',
      mass ? `${Math.round(mass)}kg` : '',
      power && mass ? `${(power / mass).toFixed(2)} hp/kg` : '',
      top ? `${Math.round(top)}km/h` : '',
      accel ? `${accel.toFixed(1)}s 0-100` : '',
    ].filter(Boolean).join(', ');
    const tags = [carClass(c), c.drivetrain, c.country, c.year,
      ...(Array.isArray(c.tags) ? c.tags : [])].filter(Boolean);
    const swatches = carColors(c).map((hex, i) => `
      <button type="button" class="sel-swatch${hex === state.color ? ' is-on' : ''}"
        data-swatch="${esc(hex)}" style="background:${esc(hex)}"
        aria-label="Livery ${i + 1}, ${esc(hex)}" aria-pressed="${hex === state.color}">
        <span aria-hidden="true">${i + 1}</span></button>`).join('');
    const kv = (k, v) => (v ? `<div class="sel-kv"><span>${k}</span><strong>${esc(v)}</strong></div>` : '');

    heroEl.innerHTML = `
      <div class="sel-hero-head">
        <span class="sel-brand-badge" aria-hidden="true">${esc(String(c.brand || c.name || '?')[0])}</span>
        <h1 class="sel-hero-name">${esc([c.brand, c.name].filter(Boolean).join(' ') || c.id)}</h1>
        <span class="sel-bookmark" aria-hidden="true"></span>
      </div>
      <div class="sel-livery-strip" role="group" aria-label="Colour / livery">${swatches}</div>
      <div class="sel-hero-void">
        ${carSilhouette(carClass(c), state.color, 'sel-hero-svg')}
        <button type="button" class="sel-hero-nav is-prev" data-car-step="-1"
          aria-label="Previous car">&#8249;</button>
        <button type="button" class="sel-hero-nav is-next" data-car-step="1"
          aria-label="Next car">&#8250;</button>
      </div>
      <div class="sel-tags">${tags.map((t) => `<span class="sel-tag">${esc(titleCase(t))}</span>`).join('')}</div>
      <div class="sel-spec-band">
        <div class="sel-spec-kvs">
          ${kv('Brand', c.brand)}${kv('Class', titleCase(carClass(c)))}
          ${kv('Country', c.country)}${kv('Year', c.year)}
          ${kv('Drivetrain', c.drivetrain)}
          ${specBits ? `<div class="sel-spec-line"><span>Specs</span><strong>${esc(specBits)}</strong></div>` : ''}
        </div>
        <div class="sel-spec-bars">
          ${specBar('Power', power ? `${Math.round(power)} bhp` : '—', power / maxPower, 'is-power')}
          ${specBar('Torque', torque ? `${Math.round(torque)} Nm` : '—', torque / maxTorque, 'is-torque')}
          ${specBar('Top speed', top ? `${Math.round(top)} km/h` : '—', top / 360, 'is-top')}
          <p class="sel-hero-desc">${esc(carDesc(c))}</p>
        </div>
      </div>`;
  }

  // ---- car grid --------------------------------------------------------------
  function carCard(c) {
    const selected = c.id === state.carId;
    const shown = selected ? state.color : validColor(c, null);
    const power = carPower(c); const mass = carMass(c);
    return `
    <article class="sel-card${selected ? ' is-selected' : ''}" data-car-card="${esc(c.id)}"
      data-nav="cars" tabindex="0" role="button" aria-pressed="${selected}"
      aria-label="${esc([c.brand, c.name].filter(Boolean).join(' '))}, ${esc(titleCase(carClass(c)))}">
      <div class="sel-card-art">${carSilhouette(carClass(c), shown)}</div>
      <div class="sel-card-name">${esc([c.brand, c.name].filter(Boolean).join(' ') || c.id)}</div>
      <div class="sel-card-meta">${esc(titleCase(carClass(c)))}${c.year ? ` &middot; ${esc(c.year)}` : ''}
        ${power ? ` &middot; ${Math.round(power)} bhp` : ''}${mass ? ` &middot; ${Math.round(mass)} kg` : ''}
        <span class="sel-owned" aria-hidden="true"></span></div>
    </article>`;
  }

  function renderCars() {
    const visible = cars.filter((c) =>
      state.classFilter === 'all' || carClass(c) === state.classFilter);
    carGrid.innerHTML = visible.length
      ? visible.map(carCard).join('')
      : '<p class="sel-empty">No cars in this class yet.</p>';
    qa('[data-filter]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.filter === state.classFilter)));
    q('[data-role="car-count"]').textContent =
      `${visible.length} of ${cars.length} cars`;
  }

  // ---- track cards (CM-Linux grid) ------------------------------------------
  function trackCard(t) {
    const selected = t.id === state.trackId;
    const pts = trackPoints(t);
    const lengthM = trackLengthM(t) || Math.round(perimeterKm(pts) * 1000);
    const pits = trackPitBoxes(t);
    const layouts = Array.isArray(t.layouts) ? t.layouts.length : num(t.layoutCount, 0);
    const hue = [...String(t.id || t.name || '')].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360;
    return `
    <article class="sel-track${selected ? ' is-selected' : ''}" data-track-card="${esc(t.id)}"
      data-nav="tracks" tabindex="0" role="button" aria-pressed="${selected}"
      aria-label="${esc(t.name || t.id)}, ${esc(t.country || '')}${lengthM ? `, ${lengthM} metres` : ''}">
      <div class="sel-track-preview" style="--hue:${hue}">
        ${layouts > 1 ? `<span class="sel-layout-badge">${layouts} layouts</span>`
          : pits ? `<span class="sel-layout-badge">${pits} pit boxes</span>` : ''}
        <span class="sel-outline-chip">${trackSvg(pts)}</span>
      </div>
      <div class="sel-track-name">${esc(t.name || t.id)}</div>
      <div class="sel-track-meta">${esc(t.country || '')}${t.country && lengthM ? ' &middot; ' : ''}${lengthM ? `${lengthM} m` : ''}</div>
    </article>`;
  }

  function renderTracks() {
    const needle = state.trackQuery.trim().toLowerCase();
    const visible = tracks.filter((t) => !needle ||
      [t.name, t.country, ...(Array.isArray(t.tags) ? t.tags : [])]
        .join(' ').toLowerCase().includes(needle));
    trackGrid.innerHTML = visible.length
      ? visible.map(trackCard).join('')
      : '<p class="sel-empty">No tracks match that filter.</p>';
    q('[data-role="track-count"]').textContent =
      `${visible.length} layout${visible.length === 1 ? '' : 's'}`;
  }

  // ---- setup / summary --------------------------------------------------------
  function renderSetup() {
    qa('[data-mode]').forEach((b) => {
      const on = b.dataset.mode === state.mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    q('[data-role="mode-blurb"]').textContent =
      (MODES.find((m) => m.id === state.mode) || {}).blurb || '';

    state.opponents = clamp(state.opponents, 0, oppCap());
    const solo = state.mode === 'timetrial';
    q('[data-role="opp-field"]').hidden = solo; // no traffic in time trial
    const opp = q('[data-role="opp"]');
    opp.max = String(oppCap());
    opp.value = String(state.opponents);
    q('[data-role="opp-val"]').textContent =
      state.opponents === 0 ? 'Solo' : String(state.opponents);

    q('[data-role="laps"]').value = String(state.laps);
    q('[data-role="laps-val"]').textContent = String(state.laps);

    q('[data-role="time"]').value = String(state.timeClock);
    q('[data-role="time-val"]').textContent =
      `${clockLabel(state.timeClock)} ${clockName(state.timeClock)}`;

    qa('[data-weather]').forEach((b) => {
      const on = b.dataset.weather === state.weatherPreset;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    qa('[data-assist]').forEach((b) => {
      const on = !!settings.assists[b.dataset.assist];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const stab = Math.round(clamp(num(settings.assists.stability, 0.5), 0, 1) * 100);
    q('[data-role="stability"]').value = String(stab);
    q('[data-role="stab-val"]').textContent = stab ? `${stab}%` : 'Off';

    const c = car(); const t = track();
    const modeLabel = (MODES.find((m) => m.id === state.mode) || {}).label || state.mode;
    const grid = solo ? 'solo' : `${state.opponents + 1} cars`;
    const wxLabel = (WEATHER_PRESETS.find(([id]) => id === state.weatherPreset) || [])[1] || '';
    q('[data-role="summary"]').innerHTML =
      `<span class="sel-sum-dot" style="background:${esc(state.color)}"></span>` +
      `<strong>${esc(c ? [c.brand, c.name].filter(Boolean).join(' ') : '—')}</strong>` +
      `<span class="sel-sum-sep">/</span>${esc(t ? t.name : '—')}` +
      `<span class="sel-sum-sep">/</span>${esc(modeLabel)} &middot; ${state.laps} laps &middot; ${grid}` +
      ` &middot; ${clockLabel(state.timeClock)} &middot; ${esc(wxLabel)}`;
    q('[data-act="start"]').disabled = !c || !t;
  }

  function renderAll() { renderHero(); renderCars(); renderTracks(); renderSetup(); }

  // ---- actions ----------------------------------------------------------------
  function selectCar(id, color, { focus = false } = {}) {
    const c = cars.find((x) => x.id === id);
    if (!c) return;
    const changed = state.carId !== id;
    state.carId = id;
    state.color = validColor(c, color ?? (changed ? null : state.color));
    renderHero(); renderCars(); renderSetup(); persist(); previewCar();
    if (focus) {
      const el = carGrid.querySelector(`[data-car-card="${CSS.escape(id)}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'nearest' });
    }
  }
  function stepCar(delta) {
    if (!cars.length) return;
    const i = Math.max(0, cars.findIndex((c) => c.id === state.carId));
    selectCar(cars[(i + delta + cars.length) % cars.length].id);
  }
  function selectTrack(id, { focus = false } = {}) {
    if (!tracks.some((t) => t.id === id)) return;
    state.trackId = id;
    renderTracks(); renderSetup(); persist(); previewTrack();
    if (focus) {
      const el = trackGrid.querySelector(`[data-track-card="${CSS.escape(id)}"]`);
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
      opponents: state.mode === 'timetrial' ? 0 : state.opponents,
      laps: state.laps,
      timeOfDay: enumForClock(state.timeClock),
      weather: weatherValue(),
    });
  }
  function back() {
    persist();
    if (typeof game.openMenu === 'function') game.openMenu();
    else game.toMenu?.();
  }

  // ---- events (delegated; one listener set, removed on unmount) ---------------
  function onClick(e) {
    const swatch = e.target.closest('[data-swatch]');
    if (swatch) { selectCar(state.carId, swatch.dataset.swatch); return; }
    const step = e.target.closest('[data-car-step]');
    if (step) { stepCar(+step.dataset.carStep); return; }

    const carEl = e.target.closest('[data-car-card]');
    if (carEl) { selectCar(carEl.dataset.carCard); return; }
    const trackEl = e.target.closest('[data-track-card]');
    if (trackEl) { selectTrack(trackEl.dataset.trackCard); return; }

    const modeBtn = e.target.closest('[data-mode]');
    if (modeBtn) { state.mode = modeBtn.dataset.mode; renderSetup(); persist(); return; }
    const filterBtn = e.target.closest('[data-filter]');
    if (filterBtn) { state.classFilter = filterBtn.dataset.filter; renderCars(); return; }
    const wxBtn = e.target.closest('[data-weather]');
    if (wxBtn) { state.weatherPreset = wxBtn.dataset.weather; renderSetup(); persist(); return; }
    const assistBtn = e.target.closest('[data-assist]');
    if (assistBtn) {
      const k = assistBtn.dataset.assist;
      settings.assists[k] = !settings.assists[k];
      renderSetup(); persist(); return;
    }
    const lapBtn = e.target.closest('[data-laps]');
    if (lapBtn) {
      state.laps = clamp(state.laps + (+lapBtn.dataset.laps), 1, 50);
      renderSetup(); persist(); return;
    }
    const act = e.target.closest('[data-act]');
    if (act?.dataset.act === 'start') start();
    else if (act?.dataset.act === 'back') back();
  }

  function onInput(e) {
    const role = e.target.dataset?.role;
    if (role === 'opp') {
      state.opponents = clamp(Math.round(+e.target.value), 0, oppCap());
      renderSetup(); persist();
    } else if (role === 'laps') {
      state.laps = clamp(Math.round(+e.target.value), 1, 50);
      renderSetup(); persist();
    } else if (role === 'time') {
      state.timeClock = clamp(+e.target.value, 8, 18);
      renderSetup(); persist();
    } else if (role === 'stability') {
      settings.assists.stability = clamp(+e.target.value, 0, 100) / 100;
      renderSetup(); persist();
    } else if (role === 'track-search') {
      state.trackQuery = e.target.value;
      renderTracks();
    }
  }

  function onKeydown(e) {
    const inSearch = e.target?.dataset?.role === 'track-search';
    if (e.key === 'Escape') {
      e.preventDefault();
      if (inSearch && state.trackQuery) {
        state.trackQuery = ''; e.target.value = ''; renderTracks();
      } else back();
      return;
    }
    if (e.key === '/' && !inSearch && !/INPUT|TEXTAREA/.test(e.target?.tagName || '')) {
      e.preventDefault();
      q('[data-role="track-search"]')?.focus();
      return;
    }
    if (e.key === 'Enter') {
      if (inSearch) { // Enter picks the first matching track, CM-style
        e.preventDefault();
        const first = trackGrid.querySelector('[data-track-card]');
        if (first) selectTrack(first.dataset.trackCard, { focus: true });
      } else if (!/BUTTON/.test(e.target?.tagName || '')) {
        e.preventDefault(); start();
      }
      return;
    }
    if (!e.key.startsWith('Arrow')) return;

    const cardEl = document.activeElement?.closest?.('[data-nav]');
    if (!cardEl || !rootEl.contains(cardEl)) return; // sliders keep native arrows
    e.preventDefault();

    const group = cardEl.dataset.nav;
    const items = qa(`[data-nav="${group}"]`);
    const i = items.indexOf(cardEl);
    if (i < 0) return;
    // Grid column count from layout: items sharing the first row's offsetTop.
    const cols = Math.max(1, items.filter((el) => el.offsetTop === items[0].offsetTop).length);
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

function carSilhouette(cls, color, extraClass = '') {
  const fill = esc(color || '#c8102e');
  const wheel = (cx, r = 11) =>
    `<circle cx="${cx}" cy="50" r="${r}" fill="#0a0a0c"/>` +
    `<circle cx="${cx}" cy="50" r="${r * 0.45}" fill="#3a3a42"/>`;
  const bodies = {
    gt3: `<path d="M8 46 L30 40 L58 38 L84 22 L128 20 L152 36 L196 34 L196 26 L212 26 L212 46 L196 48 A16 16 0 0 0 164 48 L76 48 A16 16 0 0 0 44 48 L10 48 Z" fill="${fill}"/>` +
         `<path d="M86 24 L124 22 L144 35 L98 36 Z" fill="#101418" opacity=".85"/>`,
    formula: `<path d="M6 48 L52 44 L96 40 L112 24 L124 24 L132 38 L168 40 L196 34 L196 24 L210 24 L210 48 L182 48 L150 48 L84 48 L40 48 Z" fill="${fill}"/>` +
             `<path d="M100 40 L114 27 L122 27 L128 40 Z" fill="#101418"/>` +
             `<rect x="4" y="44" width="34" height="5" fill="#15151a"/>`,
    classic: `<path d="M10 46 C14 36 34 33 58 32 C78 20 104 16 126 24 C150 27 190 32 206 40 C212 43 212 48 204 48 L188 48 A16 16 0 0 0 156 48 L78 48 A16 16 0 0 0 46 48 L16 48 C10 48 8 48 10 46 Z" fill="${fill}"/>` +
             `<path d="M84 30 C96 21 112 20 124 27 L128 31 Z" fill="#101418" opacity=".85"/>`,
    drift: `<path d="M10 47 L16 36 L52 33 L76 19 L132 18 L156 32 L198 34 L206 28 L212 28 L210 47 L192 48 A16 16 0 0 0 160 48 L78 48 A16 16 0 0 0 46 48 L12 48 Z" fill="${fill}"/>` +
           `<path d="M82 22 L128 21 L148 32 L94 33 Z" fill="#101418" opacity=".85"/>`,
    road: `<path d="M10 47 C16 38 38 35 60 33 C80 20 108 16 134 22 C162 27 192 34 206 41 C212 44 211 48 203 48 L188 48 A16 16 0 0 0 156 48 L78 48 A16 16 0 0 0 46 48 L16 48 C11 48 8 48 10 47 Z" fill="${fill}"/>` +
          `<path d="M84 31 C98 22 118 20 134 25 L148 32 Z" fill="#101418" opacity=".85"/>`,
  };
  const bigWheels = cls === 'formula';
  return `<svg viewBox="0 0 220 64" class="sel-car-svg ${extraClass}" aria-hidden="true" focusable="false">
    <ellipse cx="110" cy="58" rx="98" ry="4" fill="#000" opacity=".55"/>
    ${bodies[cls] || bodies.road}
    ${wheel(60, bigWheels ? 13 : 11)}${wheel(172, bigWheels ? 13 : 11)}
  </svg>`;
}

/** Normalise controlPoints ([[x,z],...] or [{x,z},...]) to [[x,z],...]. */
function trackPoints(t) {
  const raw = Array.isArray(t?.controlPoints) ? t.controlPoints
    : Array.isArray(t?.outline) ? t.outline
    : Array.isArray(t?.points) ? t.points : [];
  const pts = [];
  for (const p of raw) {
    const x = Array.isArray(p) ? +p[0] : +p?.x;
    const z = Array.isArray(p) ? +p[1] : +(p?.z ?? p?.y);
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

/** Outline chip art: white smoothed loop + red start dot (CM-Linux style). */
function trackSvg(pts) {
  if (pts.length < 3) {
    return '<svg viewBox="0 0 100 72" class="sel-track-svg" aria-hidden="true">' +
      '<circle cx="50" cy="36" r="24" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3"/>' +
      '<circle cx="50" cy="12" r="3.4" fill="#ff2e4d"/></svg>';
  }
  const xs = pts.map((p) => p[0]); const zs = pts.map((p) => p[1]);
  const minX = Math.min(...xs); const maxX = Math.max(...xs);
  const minZ = Math.min(...zs); const maxZ = Math.max(...zs);
  const pad = 8; const W = 100; const H = 72;
  const scale = Math.min((W - pad * 2) / Math.max(1, maxX - minX),
                         (H - pad * 2) / Math.max(1, maxZ - minZ));
  const ox = (W - (maxX - minX) * scale) / 2;
  const oy = (H - (maxZ - minZ) * scale) / 2;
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
  return `<svg viewBox="0 0 ${W} ${H}" class="sel-track-svg" aria-hidden="true" focusable="false">
    <path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="${P[0][0].toFixed(1)}" cy="${P[0][1].toFixed(1)}" r="3.6"
      fill="#ff2e4d" stroke="#101014" stroke-width="1"/>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Styles — CM palette: window #1C1C1A–#252525, panels #141512–#1E1E1C,
// hero void #000, track cards #1B1B20 on #101014, selected row blue
// #3A8EBD, track outline red #FF2E4D, GO green #8BC34A. Square corners.
// ---------------------------------------------------------------------------

const CSS = `
.sel-root{position:absolute;inset:0;display:flex;flex-direction:column;
  color:#e8e8e6;overflow:hidden;border-radius:0;
  background:linear-gradient(180deg,#252525,#1c1c1a 34%,#1e1e1c);
  font-family:Inter,Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:13px}
.sel-root *{box-sizing:border-box;border-radius:0}
.sel-root [hidden]{display:none!important}
.sel-root button{font:inherit;color:inherit}
.sel-root :focus-visible{outline:2px solid #3a8ebd;outline-offset:1px}
.sel-empty{color:#9a9a96;font-size:13px;padding:10px 2px}

/* top chrome: CM micro-nav */
.sel-chrome{display:flex;align-items:center;gap:22px;padding:8px 16px;
  border-bottom:1px solid #333331;background:#1c1c1a;flex:none}
.sel-back{background:#2a2a2a;border:1px solid #3a3a3a;padding:5px 14px;cursor:pointer;
  font-size:12px;color:#e8e8e6}
.sel-back:hover{background:#333331;color:#fff}
.sel-micro{display:flex;gap:20px;font-size:11px;letter-spacing:.08em;
  text-transform:uppercase;color:#6e6e6a}
.sel-micro .is-on{color:#fff}
.sel-counts{margin-left:auto;color:#9a9a96;font-size:12px;font-variant-numeric:tabular-nums}

/* columns */
.sel-main{flex:1;min-height:0;display:grid;
  grid-template-columns:minmax(0,1.35fr) minmax(0,1fr) 318px}
.sel-col{display:flex;flex-direction:column;min-height:0;padding:12px 14px}
.sel-cars{background:#21221c;border-right:1px solid #333331}
.sel-tracks{background:#101014;border-right:1px solid #26262c}
.sel-setup{background:#1e1e1c}
.sel-scroll{flex:1;min-height:0;overflow-y:auto;padding-right:4px;scrollbar-width:thin;
  scrollbar-color:#444 transparent}
.sel-scroll::-webkit-scrollbar{width:8px}
.sel-scroll::-webkit-scrollbar-thumb{background:#3d3d3a}

/* hero selected-car panel (CM picker) */
.sel-hero{flex:none}
.sel-hero-head{display:flex;align-items:center;gap:10px}
.sel-brand-badge{flex:none;width:26px;height:26px;display:grid;place-items:center;
  background:#f5c518;color:#111;font-weight:900;font-size:15px}
.sel-hero-name{margin:0;font-size:clamp(22px,2.6vw,30px);font-weight:300;
  letter-spacing:.01em;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sel-bookmark{margin-left:auto;flex:none;width:12px;height:18px;background:#e64a19;
  clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%)}
.sel-livery-strip{display:flex;flex-wrap:wrap;gap:3px;margin:8px 0}
.sel-swatch{width:34px;height:34px;padding:0;cursor:pointer;position:relative;
  border:1px solid rgba(255,255,255,.22)}
.sel-swatch span{position:absolute;right:2px;bottom:0;font-size:10px;font-weight:800;
  color:#fff;text-shadow:0 1px 2px #000}
.sel-swatch:hover{border-color:#fff}
.sel-swatch.is-on{border-color:#fff;box-shadow:inset 0 0 0 2px #3a8ebd}
.sel-hero-void{position:relative;background:#000;
  background-image:radial-gradient(ellipse 72% 46% at 50% 82%,#23262b 0%,#0e1013 55%,#000 78%);
  padding:10px 46px 2px}
.sel-hero-svg{width:100%;max-height:190px;height:auto;display:block;margin:0 auto}
.sel-hero-nav{position:absolute;bottom:10px;width:42px;height:42px;border-radius:50%;
  background:transparent;border:2px solid rgba(255,255,255,.55);color:#fff;
  font-size:24px;line-height:1;cursor:pointer}
.sel-hero-nav:hover{border-color:#fff;background:rgba(255,255,255,.08)}
.sel-hero-nav.is-prev{left:10px}.sel-hero-nav.is-next{right:10px}
.sel-tags{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}
.sel-tag{background:#333331;color:#d8d8d4;font-size:11px;padding:3px 8px}
.sel-spec-band{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);
  gap:16px;border-top:1px solid #333331;padding-top:9px}
.sel-kv,.sel-spec-line{display:grid;grid-template-columns:74px 1fr;gap:8px;
  font-size:12px;line-height:1.75}
.sel-kv span,.sel-spec-line span{color:#9a9a96;font-weight:600}
.sel-kv strong,.sel-spec-line strong{font-weight:400;color:#e8e8e6;
  font-variant-numeric:tabular-nums}
.sel-spec-bars{display:flex;flex-direction:column;gap:5px}
.sel-stat{display:grid;grid-template-columns:64px 1fr 74px;align-items:center;gap:8px;
  font-size:11px}
.sel-stat-label{text-transform:uppercase;letter-spacing:.05em;color:#9a9a96;font-weight:600}
.sel-stat-val{text-align:right;font-variant-numeric:tabular-nums;color:#fff}
.sel-bar{height:7px;background:#141512;border:1px solid #333331;overflow:hidden}
.sel-bar-fill{display:block;height:100%;transition:width .3s ease}
.sel-bar-fill.is-power{background:#e53935}
.sel-bar-fill.is-torque{background:#f5e216}
.sel-bar-fill.is-top{background:#3a8ebd}
.sel-hero-desc{margin:4px 0 0;font-size:11.5px;line-height:1.45;color:#b9b9b4;
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}

/* class filter row */
.sel-filter-row{display:flex;align-items:center;justify-content:space-between;
  gap:12px;flex-wrap:wrap;margin:12px 0 8px;flex:none}
.sel-filter-cats{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#6e6e6a}
.sel-filter-cats strong{color:#e8e8e6}
.sel-filters{display:flex;flex-wrap:wrap;gap:4px}
.sel-chip{background:#252525;border:1px solid #3a3a3a;padding:4px 11px;cursor:pointer;
  font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:#9a9a96}
.sel-chip:hover{color:#fff}
.sel-chip[aria-pressed="true"]{background:#3a8ebd;border-color:#3a8ebd;color:#fff}

/* car grid */
.sel-car-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(196px,1fr));
  gap:8px;align-content:start}
.sel-card{background:#252525;border:1px solid #333331;border-left:4px solid transparent;
  padding:9px 11px;cursor:pointer}
.sel-card:hover{background:#2a2a2a}
.sel-card.is-selected{background:#2c2c2a;border-color:#3a8ebd;border-left:4px solid #3a8ebd;
  box-shadow:inset 0 0 0 1px #3a8ebd}
.sel-card-art{background:#000;margin:-2px -4px 6px;padding:2px 8px 0}
.sel-car-svg{width:100%;height:auto;display:block}
.sel-card-name{font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;
  text-overflow:ellipsis}
.sel-card-meta{font-size:11.5px;color:#9a9a96;margin-top:2px;
  font-variant-numeric:tabular-nums}
.sel-owned{display:inline-block;width:6px;height:6px;border-radius:50%;
  background:#8bc34a;margin-left:7px;vertical-align:2px}
.sel-foot-count{flex:none;margin:8px 0 0;color:#6e6e6a;font-size:11.5px}

/* track grid (CM-Linux) */
.sel-track-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;
  margin-bottom:12px;flex:none}
.sel-choose{margin:0;font-size:21px;font-weight:600;color:#fff}
.sel-search{flex:1;min-width:150px;background:#0d0d10;border:1px solid #2c2c33;
  color:#f2f2f2;padding:7px 10px;font:inherit;font-size:13px}
.sel-search::placeholder{color:#6e6e72}
.sel-layouts{color:#9a9a9a;font-size:12.5px;font-variant-numeric:tabular-nums}
.sel-track-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(218px,1fr));
  gap:12px;align-content:start}
.sel-track{background:#1b1b20;border:2px solid transparent;padding:8px;cursor:pointer}
.sel-track:hover{background:#202027}
.sel-track.is-selected{border-color:#ff2e4d;box-shadow:0 0 14px rgba(255,46,77,.35)}
.sel-track-preview{position:relative;aspect-ratio:16/8;overflow:hidden;
  background:
    linear-gradient(180deg,transparent 58%,rgba(0,0,0,.55) 100%),
    linear-gradient(180deg,hsl(var(--hue,210) 38% 52%) 0%,hsl(var(--hue,210) 30% 34%) 56%,
      hsl(calc(var(--hue,210) + 70) 26% 24%) 57%,hsl(calc(var(--hue,210) + 70) 22% 17%) 100%)}
.sel-layout-badge{position:absolute;top:7px;left:7px;background:rgba(10,10,12,.78);
  color:#fff;font-size:11px;padding:3px 8px}
.sel-outline-chip{position:absolute;right:7px;bottom:7px;width:62px;
  background:rgba(12,12,16,.82);padding:5px 6px}
.sel-track-svg{width:100%;height:auto;display:block}
.sel-track-name{font-size:15px;color:#fff;margin-top:9px;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
.sel-track-meta{font-size:12px;color:#9a9a9a;margin-top:2px;
  font-variant-numeric:tabular-nums}

/* race setup rows */
.sel-setup-title{margin:0;font-size:21px;font-weight:300;color:#fff}
.sel-blurb{margin:3px 0 10px;color:#9a9a96;font-size:12px;min-height:1.2em}
.sel-setup-body{display:flex;flex-direction:column;gap:16px}
.sel-group{display:flex;flex-direction:column;gap:7px}
.sel-group-label{font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;
  color:#6e6e6a;border-bottom:1px solid #333331;padding-bottom:4px}
.sel-modes{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.sel-mode{background:#252525;border:1px solid #3a3a3a;padding:8px 6px;cursor:pointer;
  font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#9a9a96}
.sel-mode:hover{color:#fff}
.sel-mode.is-on{background:#ff2e4d;border-color:#ff2e4d;color:#fff;font-weight:700}
.sel-row{display:grid;grid-template-columns:86px 1fr 92px;align-items:center;gap:10px;
  min-height:30px}
.sel-row-top{align-items:start}
.sel-row-label{font-size:12.5px;color:#d8d8d4}
.sel-row-val{text-align:right;color:#fff;font-size:12.5px;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.sel-range{width:100%;margin:0;cursor:pointer;accent-color:#ff2e4d;height:22px;
  background:transparent;-webkit-appearance:none;appearance:none}
.sel-range::-webkit-slider-runnable-track{height:3px;background:#3d3d3a}
.sel-range::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;
  margin-top:-5px;background:#ff2e4d;border:1px solid #101014}
.sel-range::-moz-range-track{height:3px;background:#3d3d3a}
.sel-range::-moz-range-thumb{width:12px;height:12px;border:1px solid #101014;
  background:#ff2e4d;border-radius:0}
.sel-stepper{display:flex;align-items:center;gap:6px}
.sel-step{flex:none;width:26px;height:26px;cursor:pointer;background:#252525;
  border:1px solid #3a3a3a;color:#e8e8e6;font-size:15px;line-height:1}
.sel-step:hover{background:#333331;color:#fff}
.sel-weather{display:grid;grid-template-columns:1fr 1fr;gap:4px;grid-column:2/4}
.sel-wx{background:#252525;border:1px solid #3a3a3a;padding:6px 8px;cursor:pointer;
  font-size:11.5px;text-align:left;color:#9a9a96}
.sel-wx:hover{color:#fff}
.sel-wx.is-on{background:#3a8ebd;border-color:#3a8ebd;color:#fff}
.sel-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;
  width:100%;text-align:left;cursor:pointer;padding:7px 10px;
  background:#252525;border:1px solid #333331}
.sel-toggle:hover{background:#2a2a2a}
.sel-toggle-text{display:flex;flex-direction:column}
.sel-toggle-text strong{font-size:12.5px;font-weight:600;color:#e8e8e6}
.sel-toggle-text small{color:#9a9a96;font-size:11px}
.sel-check{flex:none;width:18px;height:18px;border:1px solid #55554f;background:#141512;
  position:relative}
.sel-toggle.is-on .sel-check{background:#8bc34a;border-color:#8bc34a}
.sel-toggle.is-on .sel-check::after{content:"✓";position:absolute;inset:0;
  display:grid;place-items:center;color:#101408;font-size:13px;font-weight:900}

/* footer: summary + key hints + big green GO */
.sel-foot{display:flex;align-items:stretch;gap:18px;flex:none;
  padding:10px 16px;border-top:1px solid #333331;background:#1c1c1a}
.sel-summary{display:flex;align-items:center;gap:8px;flex:1;min-width:220px;
  font-size:13px;flex-wrap:wrap;color:#d8d8d4}
.sel-summary strong{color:#fff;font-weight:600}
.sel-sum-dot{width:13px;height:13px;flex:none;border:1px solid rgba(255,255,255,.5)}
.sel-sum-sep{color:#ff2e4d;font-weight:700}
.sel-keys{display:flex;align-items:center;font-size:11.5px;color:#9a9a96}
.sel-keys kbd{background:#252525;border:1px solid #3a3a3a;border-bottom-width:2px;
  padding:1px 6px;font-family:inherit;font-size:11px;color:#e8e8e6}
.sel-go{flex:none;margin-left:auto;background:#8bc34a;border:0;cursor:pointer;
  color:#101408;font-size:24px;font-weight:900;letter-spacing:.06em;
  padding:12px 64px}
.sel-go:hover:not(:disabled){background:#a4c639}
.sel-go:disabled{opacity:.4;cursor:not-allowed}

/* responsive */
@media (max-width:1240px){
  .sel-main{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) 286px}
  .sel-hero-svg{max-height:150px}
}
@media (max-width:1020px){
  .sel-root{overflow-y:auto}
  .sel-main{display:flex;flex-direction:column}
  .sel-col{border-right:0;border-bottom:1px solid #333331}
  .sel-scroll{overflow:visible}
  .sel-car-grid,.sel-track-grid{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}
  .sel-keys{display:none}
  .sel-go{padding:12px 44px}
}
@media (max-width:620px){
  .sel-spec-band{grid-template-columns:1fr}
  .sel-micro{display:none}
  .sel-go{flex:1}
}
`;
