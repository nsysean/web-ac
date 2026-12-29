// src/ui/select.js — WEB-AC car / track / race-setup screen.
// Exact-clone pass (Wave2 W2-2b): Content Manager Quick Drive + CM modal
// car picker + CM-Linux track grid, per recon/ui/car-select-showroom-deep.md,
// track-select-deep.md, race-setup-session.md and screenshots
// car-select-06-cm-quick-drive / track-select-deep-03-cm-linux-grid.
// DOM only, injects its own <style> (removed on unmount).
//
// Fidelity tokens: CM window #252525 / recess #1B1B1B, hero void #000,
// car-row selection blue #3A8CBC, bookmark #DD5911, tag chips #333331,
// power #E53935 / torque #F5E216 graph, track cards #1B1B20 on #0F1012
// with outline chip + red start dot + 2px #FF2E4D selected border,
// green "Go!" bottom-right. CM surfaces are square-cornered; the
// CM-Linux track grid is the rounded exception (cards/photos/chip).
//
// Contract: mount(root, game, opts) -> { unmount }, CARS/TRACKS imports,
// game.previewCar/previewTrack hooks, settings.lastConfig + assists
// persistence, keyboard (arrows / Enter / Esc / "/" track search / X sort).
// startRace config (canonical): { mode: practice|timetrial|race|quali,
// carId, trackId, color, opponents, laps, timeOfDay: dawn|noon|dusk,
// weather: clear|overcast|rain|fog, gridPosition } — mode row is labelled
// CM-style PRACTICE / HOTLAP / RACE / WEEKEND over those canonical ids.
// Time is shown AC-style as a clock (08:00–18:00, 30-min steps); the exact
// clock + weather preset id ride in lastConfig extras (settings.js keeps
// both) so the form restores faithfully. Opponents are capped live at
// min(11 engine grid, pitBoxes-1); solo modes send opponents 0 / laps 999.

import { CARS } from '../data/cars.js';
import { TRACKS } from '../data/tracks.js';

// ---------------------------------------------------------------------------
// Constants / normalisation
// ---------------------------------------------------------------------------

// Canonical mode ids, CM Quick Drive labels (screenshot mode row).
const MODES = [
  { id: 'practice',  label: 'Practice', blurb: 'Practice — free running. Learn the circuit, no pressure.' },
  { id: 'timetrial', label: 'Hotlap',   blurb: 'Hotlap (time trial) — you, the clock and a ghost. No traffic.' },
  { id: 'race',      label: 'Race',     blurb: 'Race — lights out against the grid.' },
  { id: 'quali',     label: 'Weekend',  blurb: 'Weekend (qualifying) — set a lap to earn your grid slot, then race.' },
];
const MODE_ALIASES = {
  practice: 'practice', timetrial: 'timetrial', timeTrial: 'timetrial',
  'time-trial': 'timetrial', hotlap: 'timetrial', race: 'race',
  'quick-race': 'race', quickRace: 'race', quali: 'quali',
  qualifying: 'quali', weekend: 'quali', 'race-weekend': 'quali',
};
const SOLO_MODES = new Set(['practice', 'timetrial']);

// AC vanilla weather presets (fog -> heavy clouds, no rain) + Rain (CSP/CM).
// `value` is the canonical engine weather enum handed to startRace.
const WEATHER_PRESETS = [
  ['heavyFog', 'Heavy Fog', 'fog'],
  ['lightFog', 'Light Fog', 'fog'],
  ['clear', 'Clear', 'clear'],
  ['midClear', 'Mid Clear', 'clear'],
  ['lightClouds', 'Light Clouds', 'overcast'],
  ['midClouds', 'Mid Clouds', 'overcast'],
  ['heavyClouds', 'Heavy Clouds', 'overcast'],
  ['rain', 'Rain', 'rain'],
];
const WEATHER_BY_VALUE = {
  clear: 'midClear', cloudy: 'midClouds', overcast: 'heavyClouds',
  fog: 'lightFog', lightRain: 'rain', rain: 'rain', heavyRain: 'rain', storm: 'rain',
};
// Clock (08:00–18:00, AC SUN_ANGLE range) <-> engine timeOfDay enum.
const CLOCK_BY_ENUM = { dawn: 8, morning: 10, noon: 13, afternoon: 15, sunset: 17, dusk: 18, night: 18, midnight: 18 };
const enumForClock = (h) => (h < 10 ? 'dawn' : h < 16.5 ? 'noon' : 'dusk');
const clockLabel = (h) => {
  const hh = Math.floor(h); const mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

const ASSISTS = [
  ['abs', 'ABS'],
  ['tc', 'Traction control'],
  ['autoGear', 'Automatic gearbox'],
];
// AC assists presets (Gamer / Racer / Pro / Custom) over settings.assists.
const ASSIST_PRESETS = {
  gamer: { label: 'Gamer', abs: true, tc: true, autoGear: true, stability: 0.5 },
  racer: { label: 'Racer', abs: true, tc: true, autoGear: false, stability: 0.25 },
  pro: { label: 'Pro', abs: false, tc: false, autoGear: false, stability: 0 },
};
const presetForAssists = (a) => Object.keys(ASSIST_PRESETS).find((k) => {
  const p = ASSIST_PRESETS[k];
  return !!a.abs === p.abs && !!a.tc === p.tc && !!a.autoGear === p.autoGear
    && Math.abs((+a.stability || 0) - p.stability) < 0.001;
}) || 'custom';

// Real pit-box counts (recon track-select §5) for tracks whose data file
// carries no pitBoxes field yet; data field wins when present.
const PIT_BOXES = { monza: 26, 'spa-francorchamps': 24, 'brands-hatch-indy': 24 };
const ENGINE_MAX_OPPONENTS = 11; // game._normalizeConfig grid cap (12 cars)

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
const carName = (c) => [c?.brand, c?.name].filter(Boolean).join(' ') || c?.id || '—';
function carColors(c) {
  if (Array.isArray(c?.colors) && c.colors.length) return c.colors;
  if (Array.isArray(c?.liveries) && c.liveries.length) {
    return c.liveries.map((l) => (typeof l === 'string' ? l : l?.base || l?.color)).filter(Boolean);
  }
  return ['#c8102e'];
}
const trackLengthM = (t) => {
  const m = num(t?.lengthM ?? t?.length, 0);
  if (m > 0) return Math.round(m);
  const km = num(t?.lengthKm, 0);
  return km > 0 ? Math.round(km * 1000) : 0;
};
const trackPitBoxes = (t) =>
  num(t?.pitBoxes ?? t?.pitboxes ?? t?.gridSlots, 0) || PIT_BOXES[t?.id] || 0;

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
  // lastConfig.timeClock persists as "HH:MM" string or numeric hours.
  const clockRaw = opts.timeClock ?? last.timeClock;
  const clockParsed = typeof clockRaw === 'string' && clockRaw.includes(':')
    ? num(clockRaw.split(':')[0], 13) + num(clockRaw.split(':')[1], 0) / 60
    : num(clockRaw, CLOCK_BY_ENUM[opts.timeOfDay ?? last.timeOfDay] ?? 13);

  const state = {
    mode: MODE_ALIASES[opts.mode] || MODE_ALIASES[last.mode] || 'race',
    carId: pickCar ? pickCar.id : null,
    trackId: pickTrack ? pickTrack.id : null,
    color: null,
    opponents: clamp(Math.round(num(opts.opponents ?? last.opponents, 9)), 0, ENGINE_MAX_OPPONENTS),
    laps: clamp(Math.round(num(opts.laps ?? last.laps, 5)), 1, 50),
    timeClock: Math.round(clamp(clockParsed, 8, 18) * 2) / 2,
    weatherPreset: preset0,
    startPos: ['last', 'random', 'pole'].includes(opts.startPos ?? last.startPos)
      ? (opts.startPos ?? last.startPos) : 'last',
    classFilter: 'all',
    trackQuery: '',
    trackSort: 'name', // name | length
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
    return pits > 1 ? Math.min(ENGINE_MAX_OPPONENTS, pits - 1) : ENGINE_MAX_OPPONENTS;
  };

  // ---- persistence + preview hooks (all defensive) ------------------------
  function persist() {
    settings.lastConfig = {
      mode: state.mode, carId: state.carId, trackId: state.trackId,
      color: state.color, opponents: state.opponents, laps: state.laps,
      timeOfDay: enumForClock(state.timeClock), weather: weatherValue(),
      // Extras so the exact AC form restores as left (settings.js keeps
      // timeClock/weatherPreset across reload; startPos is session-only).
      timeClock: clockLabel(state.timeClock), weatherPreset: state.weatherPreset,
      startPos: state.startPos,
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
        aria-label="Back to main menu">&larr;</button>
      <div class="sel-crumb"><strong>single</strong> <span>quick drive</span></div>
      <nav class="sel-micro" aria-label="Sections">
        <span class="is-on">Drive</span><span>Lap Times</span><span>Results</span>
        <span>Media</span><span>Content</span><span>Server</span>
        <span>Settings</span><span>About</span>
      </nav>
      <div class="sel-counts">${cars.length} cars &middot; ${tracks.length} layouts</div>
    </header>

    <main class="sel-main">
      <!-- Cars: CM modal picker — hero panel over grouped list -->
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
        <div class="sel-scroll sel-car-list" data-role="car-list" role="listbox"
          aria-label="Car list"></div>
        <p class="sel-foot-count" data-role="car-count"></p>
      </section>

      <!-- Tracks: CM-Linux card grid + detail strip -->
      <section class="sel-col sel-tracks" aria-label="Tracks">
        <div class="sel-track-head">
          <h2 class="sel-choose">Choose a track</h2>
          <input type="search" class="sel-search" data-role="track-search"
            placeholder="Search tracks..." aria-label="Search tracks">
          <span class="sel-layouts" data-role="track-count"></span>
          <button type="button" class="sel-head-btn" data-act="sort"
            data-role="sort-btn" aria-label="Cycle track sort">Sort: Name &uarr;</button>
          <button type="button" class="sel-head-btn" data-act="back">Close</button>
        </div>
        <div class="sel-scroll sel-track-grid" data-role="track-grid"></div>
        <div class="sel-track-detail" data-role="track-detail"></div>
      </section>

      <!-- Race setup: CM Quick Drive rows -->
      <aside class="sel-col sel-setup" aria-label="Race setup">
        <h2 class="sel-setup-title">Quick Drive</h2>
        <div class="sel-modes" role="tablist" aria-label="Race mode">
          ${MODES.map((m) => `
            <button type="button" role="tab" class="sel-mode" data-mode="${m.id}"
              aria-selected="false">${esc(m.label)}</button>`).join('')}
        </div>
        <p class="sel-blurb" data-role="mode-blurb"></p>
        <div class="sel-scroll sel-setup-body">
          <div class="sel-group" data-role="race-fields">
            <div class="sel-field">
              <label class="sel-field-label" for="sel-laps"
                data-role="laps-label">Race duration: 5 laps</label>
              <input id="sel-laps" class="sel-range" type="range" min="1" max="50" step="1"
                data-role="laps" aria-label="Race duration in laps">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-opp"
                data-role="opp-label">9 opponents</label>
              <input id="sel-opp" class="sel-range" type="range" min="0"
                max="${ENGINE_MAX_OPPONENTS}" step="1"
                data-role="opp" aria-label="Number of opponents">
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-startpos">Starting position:</label>
              <select id="sel-startpos" class="sel-select" data-role="startpos"
                aria-label="Starting position">
                <option value="last">Last</option>
                <option value="random">Random</option>
                <option value="pole">Pole position</option>
              </select>
            </div>
          </div>
          <p class="sel-solo-note" data-role="solo-note" hidden>
            Solo session — open running, no grid. Quit from the pause menu when done.</p>

          <div class="sel-group">
            <div class="sel-field">
              <label class="sel-field-label" for="sel-time"
                data-role="time-label">Time: 13:00</label>
              <input id="sel-time" class="sel-range" type="range" min="8" max="18" step="0.5"
                data-role="time" aria-label="Time of day, 08:00 to 18:00">
              <div class="sel-ticks" aria-hidden="true"><span>08:00</span><span>13:00</span><span>18:00</span></div>
            </div>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-weather">Weather:</label>
              <select id="sel-weather" class="sel-select" data-role="weather"
                aria-label="Weather preset">
                ${WEATHER_PRESETS.map(([id, label]) =>
                  `<option value="${id}">${label}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="sel-group">
            <span class="sel-group-label">Assists</span>
            <div class="sel-field">
              <label class="sel-field-label" for="sel-preset">Preset:</label>
              <select id="sel-preset" class="sel-select" data-role="assist-preset"
                aria-label="Assists preset">
                ${Object.entries(ASSIST_PRESETS).map(([id, p]) =>
                  `<option value="${id}">${p.label}</option>`).join('')}
                <option value="custom">Custom</option>
              </select>
            </div>
            ${ASSISTS.map(([key, label]) => `
              <button type="button" class="sel-toggle" data-assist="${key}" aria-pressed="false">
                <span class="sel-check" aria-hidden="true"></span>
                <span>${label}</span>
              </button>`).join('')}
            <div class="sel-field">
              <label class="sel-field-label" for="sel-stab"
                data-role="stab-label">Stability control: 50%</label>
              <input id="sel-stab" class="sel-range" type="range" min="0" max="100" step="5"
                data-role="stability" aria-label="Stability control percent">
            </div>
          </div>
        </div>
      </aside>
    </main>

    <footer class="sel-foot">
      <div class="sel-summary" data-role="summary" aria-live="polite"></div>
      <div class="sel-keys" aria-hidden="true">
        <kbd>Enter</kbd> Pick &nbsp;<kbd>Esc</kbd> Close &nbsp;<kbd>/</kbd> Search
        &nbsp;<kbd>X</kbd> Sort &nbsp;<kbd>&uarr;&darr;</kbd> Browse
      </div>
      <button type="button" class="sel-go" data-act="start">Go!</button>
    </footer>
  </div>`;

  const q = (sel) => rootEl.querySelector(sel);
  const qa = (sel) => [...rootEl.querySelectorAll(sel)];
  const heroEl = q('[data-role="hero"]');
  const carList = q('[data-role="car-list"]');
  const trackGrid = q('[data-role="track-grid"]');

  // ---- hero: selected-car panel (CM modal picker) ---------------------------
  function renderHero() {
    const c = car();
    if (!c) { heroEl.innerHTML = '<p class="sel-empty">No cars available.</p>'; return; }
    const power = carPower(c); const torque = carTorque(c);
    const mass = carMass(c); const top = carTop(c); const accel = carAccel(c);
    // CM modal one-line spec string, units glued: "570bhp, 540Nm, 1573kg, …"
    const specBits = [
      power ? `${Math.round(power)}bhp` : '',
      torque ? `${Math.round(torque)}Nm` : '',
      mass ? `${Math.round(mass)}kg` : '',
      power && mass ? `${(power / mass).toFixed(2)} hp/kg` : '',
      top ? `${Math.round(top)}km/h` : '',
      accel ? `${accel.toFixed(1)}s 0-100` : '',
    ].filter(Boolean).join(', ');
    const gears = Array.isArray(c.gears) ? c.gears.length : 0;
    const tags = [carClass(c), String(c.drivetrain || '').toLowerCase(),
      gears ? `${gears}-speed` : '', c.engine, c.year]
      .filter(Boolean);
    const swatches = carColors(c).map((hex, i) => `
      <button type="button" class="sel-swatch${hex === state.color ? ' is-on' : ''}"
        data-swatch="${esc(hex)}" style="background:${esc(hex)}"
        aria-label="Livery ${i + 1}, ${esc(hex)}" aria-pressed="${hex === state.color}">
        <span class="sel-swatch-plate" aria-hidden="true">${i + 1}</span></button>`).join('');
    const kv = (k, v) => (v !== '' && v != null
      ? `<div class="sel-kv"><span>${k}:</span><strong>${esc(v)}</strong></div>` : '');

    heroEl.innerHTML = `
      <div class="sel-hero-head">
        <span class="sel-brand-badge" aria-hidden="true">${esc(String(c.brand || c.name || '?')[0])}</span>
        <h1 class="sel-hero-name">${esc(carName(c))}</h1>
        <span class="sel-bookmark" aria-hidden="true" title="Favourite"></span>
      </div>
      <div class="sel-livery-strip" role="group" aria-label="Colour / livery">${swatches}</div>
      <div class="sel-hero-void">
        ${carSilhouette(carClass(c), state.color, 'sel-hero-svg')}
        <button type="button" class="sel-hero-nav is-prev" data-car-step="-1"
          aria-label="Previous car">&#8249;</button>
        <button type="button" class="sel-hero-nav is-next" data-car-step="1"
          aria-label="Next car">&#8250;</button>
      </div>
      <div class="sel-tags">${tags.map((t) => `<span class="sel-tag">${esc(t)}</span>`).join('')}</div>
      <div class="sel-spec-band">
        <div class="sel-spec-kvs">
          ${kv('Brand', c.brand)}${kv('Class', carClass(c))}
          ${kv('Year', c.year)}${kv('Drivetrain', c.drivetrain)}
          ${power && mass ? kv('P/W Ratio', `${(mass / power).toFixed(2)}kg/hp`) : ''}
          ${specBits ? `<div class="sel-spec-line"><span>Specs:</span><strong>${esc(specBits)}</strong></div>` : ''}
          <p class="sel-hero-desc">${esc(carDesc(c))}</p>
        </div>
        <div class="sel-graph-wrap">
          <span class="sel-graph-label">Power graph:</span>
          ${powerGraph(c)}
        </div>
      </div>`;
  }

  // ---- car list (CM picker rail: group headings, blue selected bar) ---------
  function carRow(c) {
    const selected = c.id === state.carId;
    const power = carPower(c);
    return `
    <div class="sel-car-row${selected ? ' is-selected' : ''}" data-car-card="${esc(c.id)}"
      data-nav="cars" tabindex="0" role="option" aria-selected="${selected}"
      aria-label="${esc(carName(c))}, ${esc(titleCase(carClass(c)))}">
      <span class="sel-car-row-name">${esc(carName(c))}</span>
      <span class="sel-car-row-meta">${c.year ? `${esc(c.year)} &middot; ` : ''}${power ? `${Math.round(power)} bhp` : ''}</span>
      <span class="sel-owned" aria-hidden="true"></span>
    </div>`;
  }

  function renderCars() {
    const visible = cars.filter((c) =>
      state.classFilter === 'all' || carClass(c) === state.classFilter);
    if (!visible.length) {
      carList.innerHTML = '<p class="sel-empty">No cars in this class yet.</p>';
    } else if (state.classFilter === 'all') {
      carList.innerHTML = classes.map((cls) => {
        const rows = visible.filter((c) => carClass(c) === cls);
        return rows.length
          ? `<div class="sel-group-head">${esc(titleCase(cls))}</div>${rows.map(carRow).join('')}`
          : '';
      }).join('');
    } else {
      carList.innerHTML = visible.map(carRow).join('');
    }
    qa('[data-filter]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.filter === state.classFilter)));
    q('[data-role="car-count"]').textContent = `${visible.length} cars`;
  }

  // ---- track cards (CM-Linux grid) + detail strip ---------------------------
  function trackCard(t) {
    const selected = t.id === state.trackId;
    const pts = trackPoints(t);
    const lengthM = trackLengthM(t) || Math.round(perimeterKm(pts) * 1000);
    const layouts = Array.isArray(t.layouts) ? t.layouts.length : num(t.layoutCount, 0);
    return `
    <article class="sel-track${selected ? ' is-selected' : ''}" data-track-card="${esc(t.id)}"
      data-nav="tracks" tabindex="0" role="button" aria-pressed="${selected}"
      aria-label="${esc(t.name || t.id)}, ${esc(t.country || '')}${lengthM ? `, ${lengthM} metres` : ''}">
      <div class="sel-track-preview">
        ${trackPreview(t)}
        ${layouts > 1 ? `<span class="sel-layout-badge">${layouts} layouts</span>` : ''}
        <span class="sel-outline-chip">${trackSvg(pts)}</span>
      </div>
      <div class="sel-track-name">${esc(t.name || t.id)}</div>
      <div class="sel-track-meta">${esc(t.country || '')}${t.country && lengthM ? ' &middot; ' : ''}${lengthM ? `${lengthM} m` : ''}</div>
    </article>`;
  }

  function renderTracks() {
    const needle = state.trackQuery.trim().toLowerCase();
    const visible = tracks.filter((t) => !needle ||
      [t.name, t.country, t.scenery, ...(Array.isArray(t.tags) ? t.tags : [])]
        .join(' ').toLowerCase().includes(needle));
    visible.sort(state.trackSort === 'length'
      ? (a, b) => trackLengthM(b) - trackLengthM(a)
      : (a, b) => String(a.name).localeCompare(String(b.name)));
    trackGrid.innerHTML = visible.length
      ? visible.map(trackCard).join('')
      : `<p class="sel-empty">No tracks match &ldquo;${esc(state.trackQuery)}&rdquo;.</p>`;
    q('[data-role="track-count"]').textContent =
      `${visible.length} layout${visible.length === 1 ? '' : 's'}`;
    q('[data-role="sort-btn"]').innerHTML =
      state.trackSort === 'length' ? 'Sort: Length &darr;' : 'Sort: Name &uarr;';
    renderTrackDetail();
  }

  function renderTrackDetail() {
    const t = track();
    const el = q('[data-role="track-detail"]');
    if (!t) { el.innerHTML = ''; return; }
    const lengthM = trackLengthM(t);
    const pits = trackPitBoxes(t);
    const corners = Array.isArray(t.corners) ? t.corners.map((c) => c.name).filter(Boolean) : [];
    const box = (label, value) => value
      ? `<div class="sel-stat-box"><span>${label}</span><strong>${esc(value)}</strong></div>` : '';
    el.innerHTML = `
      <div class="sel-detail-head">
        <span class="sel-detail-label">Track</span>
        <strong>${esc(t.name || t.id)}</strong>
        <span class="sel-detail-sub">${esc(t.country || '')}${lengthM ? ` &middot; ${lengthM} m` : ''}${pits ? ` &middot; ${pits} pit boxes` : ''}</span>
      </div>
      <div class="sel-stat-boxes">
        ${box('Length', lengthM ? `${lengthM} m` : '')}
        ${box('Pit Boxes', pits || '')}
        ${box('Width', t.width ? `${t.width} m` : '')}
      </div>
      ${t.desc ? `<p class="sel-detail-desc">${esc(t.desc)}</p>` : ''}
      ${corners.length ? `<div class="sel-tags">${corners.map((n) =>
        `<span class="sel-tag">${esc(n)}</span>`).join('')}</div>` : ''}`;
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

    const solo = SOLO_MODES.has(state.mode);
    q('[data-role="race-fields"]').hidden = solo;
    q('[data-role="solo-note"]').hidden = !solo;

    state.opponents = clamp(state.opponents, 0, oppCap());
    const pits = trackPitBoxes(track());
    const opp = q('[data-role="opp"]');
    opp.max = String(oppCap());
    opp.value = String(state.opponents);
    q('[data-role="opp-label"]').textContent =
      `${state.opponents} opponent${state.opponents === 1 ? '' : 's'}`
      + ` (max ${oppCap()}${pits ? ` · ${pits} pit boxes` : ''})`;

    q('[data-role="laps"]').value = String(state.laps);
    q('[data-role="laps-label"]').textContent =
      `Race duration: ${state.laps} lap${state.laps === 1 ? '' : 's'}`;
    q('[data-role="startpos"]').value = state.startPos;

    q('[data-role="time"]').value = String(state.timeClock);
    q('[data-role="time-label"]').textContent = `Time: ${clockLabel(state.timeClock)}`;
    q('[data-role="weather"]').value = state.weatherPreset;

    q('[data-role="assist-preset"]').value = presetForAssists(settings.assists);
    qa('[data-assist]').forEach((b) => {
      const on = !!settings.assists[b.dataset.assist];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const stab = Math.round(clamp(num(settings.assists.stability, 0.5), 0, 1) * 100);
    q('[data-role="stability"]').value = String(stab);
    q('[data-role="stab-label"]').textContent =
      `Stability control: ${stab ? `${stab}%` : 'Off'}`;

    const c = car(); const t = track();
    const modeLabel = (MODES.find((m) => m.id === state.mode) || {}).label || state.mode;
    const wxLabel = (WEATHER_PRESETS.find(([id]) => id === state.weatherPreset) || [])[1] || '';
    q('[data-role="summary"]').innerHTML =
      `<span class="sel-sum-dot" style="background:${esc(state.color)}"></span>` +
      `<strong>${esc(c ? carName(c) : '—')}</strong>` +
      `<span class="sel-sum-sep">/</span>${esc(t ? t.name : '—')}` +
      `<span class="sel-sum-sep">/</span>${esc(modeLabel)}` +
      (solo ? ' &middot; solo' : ` &middot; ${state.laps} laps &middot; ${state.opponents + 1} cars`) +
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
      const el = carList.querySelector(`[data-car-card="${CSS.escape(id)}"]`);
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
    const solo = SOLO_MODES.has(state.mode);
    const opponents = solo ? 0 : clamp(state.opponents, 0, oppCap());
    game.startRace?.({
      mode: state.mode, // canonical: practice|timetrial|race|quali
      carId: state.carId,
      trackId: state.trackId,
      color: state.color,
      opponents,
      laps: solo ? 999 : state.laps,
      timeOfDay: enumForClock(state.timeClock),
      weather: weatherValue(),
      gridPosition: solo ? 0
        : state.startPos === 'pole' ? 0
        : state.startPos === 'random' ? Math.floor(Math.random() * (opponents + 1))
        : opponents, // Last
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
    const assistBtn = e.target.closest('[data-assist]');
    if (assistBtn) {
      const k = assistBtn.dataset.assist;
      settings.assists[k] = !settings.assists[k];
      renderSetup(); persist(); return;
    }
    const act = e.target.closest('[data-act]');
    if (act?.dataset.act === 'start') start();
    else if (act?.dataset.act === 'back') back();
    else if (act?.dataset.act === 'sort') {
      state.trackSort = state.trackSort === 'name' ? 'length' : 'name';
      renderTracks();
    }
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
      state.timeClock = clamp(Math.round(+e.target.value * 2) / 2, 8, 18);
      renderSetup(); persist();
    } else if (role === 'stability') {
      settings.assists.stability = clamp(+e.target.value, 0, 100) / 100;
      renderSetup(); persist();
    } else if (role === 'weather') {
      state.weatherPreset = e.target.value;
      renderSetup(); persist();
    } else if (role === 'startpos') {
      state.startPos = e.target.value;
      renderSetup(); persist();
    } else if (role === 'assist-preset') {
      const p = ASSIST_PRESETS[e.target.value];
      if (p) {
        settings.assists = { abs: p.abs, tc: p.tc, autoGear: p.autoGear, stability: p.stability };
      }
      renderSetup(); persist();
    } else if (role === 'track-search') {
      state.trackQuery = e.target.value;
      renderTracks();
    }
  }

  function onKeydown(e) {
    const inSearch = e.target?.dataset?.role === 'track-search';
    const inField = /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '');
    if (e.key === 'Escape') {
      e.preventDefault();
      if (inSearch && state.trackQuery) {
        state.trackQuery = ''; e.target.value = ''; renderTracks();
      } else back();
      return;
    }
    if (e.key === '/' && !inField) {
      e.preventDefault();
      q('[data-role="track-search"]')?.focus();
      return;
    }
    if ((e.key === 'x' || e.key === 'X') && !inField) {
      state.trackSort = state.trackSort === 'name' ? 'length' : 'name';
      renderTracks();
      return;
    }
    if (e.key === 'Enter') {
      if (inSearch) { // Enter picks the first matching track, CM-style
        e.preventDefault();
        const first = trackGrid.querySelector('[data-track-card]');
        if (first) selectTrack(first.dataset.trackCard, { focus: true });
      } else if (!/BUTTON|SELECT/.test(e.target?.tagName || '')) {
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
    // Grid column count from layout: items sharing the first row's offsetTop
    // (car list rows are 1-wide, so Up/Down step one car).
    const cols = Math.max(1, items.filter((el) => el.offsetTop === items[0].offsetTop).length);
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    const next = items[clamp(i + delta, 0, items.length - 1)];
    if (!next || next === cardEl) return;
    if (group === 'cars') selectCar(next.dataset.carCard, null, { focus: true });
    else selectTrack(next.dataset.trackCard, { focus: true });
  }

  rootEl.addEventListener('click', onClick);
  rootEl.addEventListener('input', onInput);
  rootEl.addEventListener('change', onInput);
  document.addEventListener('keydown', onKeydown);

  renderAll();
  persist();
  previewCar();
  previewTrack();
  // Land keyboard focus on the selected car so arrows work immediately.
  carList.querySelector('.sel-car-row.is-selected')?.focus({ preventScroll: true });

  const instance = {
    unmount: () => unmount(),
    teardown() {
      rootEl.removeEventListener('click', onClick);
      rootEl.removeEventListener('input', onInput);
      rootEl.removeEventListener('change', onInput);
      document.removeEventListener('keydown', onKeydown);
      style.remove();
      rootEl.innerHTML = '';
    },
  };
  current = instance;
  return instance;
}

// ---------------------------------------------------------------------------
// Procedural art: car silhouettes, power graph, track preview + outline
// (original drawing only, no game assets)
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
  const body = bodies[cls] || bodies.road;
  const wheels = wheel(60, bigWheels ? 13 : 11) + wheel(172, bigWheels ? 13 : 11);
  return `<svg viewBox="0 0 220 72" class="sel-car-svg ${extraClass}" aria-hidden="true" focusable="false">
    <ellipse cx="110" cy="62" rx="100" ry="4" fill="#000" opacity=".6"/>
    <g opacity=".16" transform="translate(0 124) scale(1 -1)">${body}${wheels}</g>
    ${body}${wheels}
  </svg>`;
}

/**
 * CM dual-axis power/torque graph: torque yellow (#F5E216, left Nm axis),
 * power red (#E53935, right BHP axis), dotted gridlines at ticks, RPM
 * x-axis, legend inside bottom-right. Curves are a smooth model anchored
 * on the car's real peak power/torque/redline (torque peaks ~60% of
 * redline, power ~92%), not measured dyno data.
 */
function powerGraph(c) {
  const power = carPower(c); const torque = carTorque(c);
  const redline = Math.max(4000, num(c?.redlineRpm, 8000));
  if (!power || !torque) return '<p class="sel-empty">No power data.</p>';
  const W = 300; const H = 150;
  const L = 34; const R = W - 34; const T = 8; const B = H - 22;
  const niceCeil = (v) => {
    const step = v > 600 ? 200 : v > 300 ? 100 : 50;
    return Math.ceil(v / step) * step;
  };
  const maxT = niceCeil(torque * 1.05); const maxP = niceCeil(power * 1.05);
  const x = (rpm) => L + (rpm / redline) * (R - L);
  const yT = (v) => B - (v / maxT) * (B - T);
  const yP = (v) => B - (v / maxP) * (B - T);

  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const f = 0.12 + (i / 40) * 0.88; // fraction of redline
    // Torque shape: rises to a plateau/peak near 60%, falls to redline.
    const tqShape = Math.min(1, 0.55 + f * 0.9) * (1 - 0.38 * Math.max(0, f - 0.6) / 0.4);
    const tq = torque * tqShape;
    // Power shape anchored so its peak lands on the quoted bhp near 92%.
    const pwShape = Math.pow(Math.min(1, f / 0.92), 1.35)
      * (1 - 0.1 * Math.max(0, f - 0.92) / 0.08);
    pts.push([f * redline, tq, power * pwShape]);
  }
  const line = (idx, y) => pts.map((p, i) =>
    `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[idx]).toFixed(1)}`).join(' ');

  let grid = '';
  for (let i = 0; i <= 3; i++) {
    const frac = i / 3; const yy = B - frac * (B - T);
    grid += `<line x1="${L}" y1="${yy}" x2="${R}" y2="${yy}" stroke="#4a4a46"
      stroke-width="1" stroke-dasharray="2 3"/>`
      + `<text x="${L - 4}" y="${yy + 3}" text-anchor="end" fill="#f5e216"
        font-size="9">${Math.round(maxT * frac)}</text>`
      + `<text x="${R + 4}" y="${yy + 3}" fill="#e53935"
        font-size="9">${Math.round(maxP * frac)}</text>`;
  }
  let xTicks = '';
  for (let rpm = 0; rpm <= redline; rpm += 2000) {
    xTicks += `<text x="${x(rpm)}" y="${B + 13}" text-anchor="middle"
      fill="#9a9a96" font-size="9">${rpm / 1000}k</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="sel-graph" role="img"
    aria-label="Power ${Math.round(power)} bhp, torque ${Math.round(torque)} Nm, redline ${redline} rpm">
    ${grid}${xTicks}
    <text x="${(L + R) / 2}" y="${H - 1}" text-anchor="middle" fill="#6e6e6a" font-size="9">RPM</text>
    <path d="${line(1, yT)}" fill="none" stroke="#f5e216" stroke-width="1.8"/>
    <path d="${line(2, yP)}" fill="none" stroke="#e53935" stroke-width="1.8"/>
    <g font-size="10">
      <line x1="${R - 92}" y1="${B - 16}" x2="${R - 76}" y2="${B - 16}" stroke="#e53935" stroke-width="2"/>
      <text x="${R - 72}" y="${B - 13}" fill="#e8e8e6">Power</text>
      <line x1="${R - 92}" y1="${B - 4}" x2="${R - 76}" y2="${B - 4}" stroke="#f5e216" stroke-width="2"/>
      <text x="${R - 72}" y="${B - 1}" fill="#e8e8e6">Torque</text>
    </g>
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

/**
 * Procedural preview "photo": sky, tree line (density by scenery) and a
 * perspective asphalt ribbon with red/white kerbs. Deterministic per id.
 */
function trackPreview(t) {
  const seed = [...String(t?.id || t?.name || '')]
    .reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7);
  const rnd = (i) => ((seed * (i + 13) * 2654435761) % 1000) / 1000;
  const forest = t?.scenery === 'forest';
  let trees = '';
  const nTrees = forest ? 26 : 14;
  for (let i = 0; i < nTrees; i++) {
    const tx = rnd(i) * 320; const th = 16 + rnd(i + 40) * (forest ? 30 : 20);
    trees += `<path d="M${tx.toFixed(0)} 92 L${(tx + 7).toFixed(0)} ${(92 - th).toFixed(0)} L${(tx + 14).toFixed(0)} 92 Z"
      fill="${forest ? '#1d3320' : '#27402a'}" opacity=".9"/>`;
  }
  let kerbs = '';
  for (let i = 0; i < 7; i++) {
    const y = 96 + i * 9; const w = 26 + i * 15;
    kerbs += `<rect x="${160 - w - 9}" y="${y}" width="9" height="7"
        fill="${i % 2 ? '#e8e8e6' : '#c8102e'}"/>`
      + `<rect x="${160 + w}" y="${y}" width="9" height="7"
        fill="${i % 2 ? '#c8102e' : '#e8e8e6'}"/>`;
  }
  const uid = esc(String(t?.id || 't').replace(/[^a-z0-9-]/gi, ''));
  return `<svg viewBox="0 0 320 160" class="sel-preview-svg" aria-hidden="true"
    preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="sel-sky-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7fa8c9"/><stop offset=".62" stop-color="#c3d4de"/>
      <stop offset=".63" stop-color="#4a6b3a"/><stop offset="1" stop-color="#2e4a26"/>
    </linearGradient></defs>
    <rect width="320" height="160" fill="url(#sel-sky-${uid})"/>
    <circle cx="${40 + rnd(3) * 220}" cy="26" r="13" fill="#fff6d8" opacity=".85"/>
    <path d="M0 92 Q80 ${64 + rnd(5) * 14} 170 84 T320 78 L320 96 L0 96 Z" fill="#38522f"/>
    ${trees}
    <path d="M128 92 L192 92 L292 160 L28 160 Z" fill="#33363b"/>
    <path d="M158 94 L162 94 L166 160 L154 160 Z" fill="#e8e8e6" opacity=".55"/>
    ${kerbs}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Styles — CM palette: window #252525, recess #1B1B1B, hero void #000,
// selected car row #3A8CBC, bookmark #DD5911, chips #333331, power
// #E53935 / torque #F5E216, track cards #1B1B20 on #0F1012, selected
// 2px #FF2E4D, Go! green #8BC34A text. Square CM chrome; rounded
// CM-Linux track cards/photos/outline chip only.
// ---------------------------------------------------------------------------

const CSS = `
.sel-root{position:absolute;inset:0;display:flex;flex-direction:column;
  color:#e8e8e6;overflow:hidden;background:#252525;
  font-family:Inter,Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:13px}
.sel-root *{box-sizing:border-box}
.sel-root [hidden]{display:none!important}
.sel-root button{font:inherit;color:inherit}
.sel-root :focus-visible{outline:2px solid #3a8cbc;outline-offset:1px}
.sel-empty{color:#9a9a96;font-size:13px;padding:10px 2px}

/* top chrome: CM micro-nav */
.sel-chrome{display:flex;align-items:center;gap:20px;padding:7px 16px;
  border-bottom:1px solid #333331;background:#1b1b1b;flex:none}
.sel-back{background:transparent;border:1px solid #3a3a3a;border-radius:50%;
  width:28px;height:28px;cursor:pointer;color:#e8e8e6;line-height:1}
.sel-back:hover{background:#333331;color:#fff}
.sel-crumb{font-size:19px;font-weight:300;color:#6e6e6a;white-space:nowrap}
.sel-crumb strong{color:#fff;font-weight:300}
.sel-micro{display:flex;gap:16px;margin-left:auto;font-size:10.5px;
  letter-spacing:.07em;text-transform:uppercase;color:#6e6e6a;white-space:nowrap}
.sel-micro .is-on{color:#fff}
.sel-counts{color:#9a9a96;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}

/* columns */
.sel-main{flex:1;min-height:0;display:grid;
  grid-template-columns:minmax(0,1.4fr) minmax(0,1.05fr) 324px}
.sel-col{display:flex;flex-direction:column;min-height:0;padding:12px 14px}
.sel-cars{background:#252525;border-right:1px solid #333331}
.sel-tracks{background:#0f1012;border-right:1px solid #26272c}
.sel-setup{background:#1e1e1c}
.sel-scroll{flex:1;min-height:0;overflow-y:auto;padding-right:4px;scrollbar-width:thin;
  scrollbar-color:#444 transparent}
.sel-scroll::-webkit-scrollbar{width:8px}
.sel-scroll::-webkit-scrollbar-thumb{background:#3d3d3a}

/* hero selected-car panel (CM modal picker) */
.sel-hero{flex:none}
.sel-hero-head{display:flex;align-items:center;gap:10px}
.sel-brand-badge{flex:none;width:26px;height:26px;display:grid;place-items:center;
  background:#333331;color:#fff;font-weight:800;font-size:14px}
.sel-hero-name{margin:0;font-size:clamp(22px,2.6vw,30px);font-weight:300;
  letter-spacing:.01em;color:#e8e8e6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sel-bookmark{margin-left:auto;flex:none;width:12px;height:18px;background:#dd5911;
  clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%)}
.sel-livery-strip{display:flex;flex-wrap:wrap;gap:3px;margin:8px 0}
.sel-swatch{width:42px;height:32px;padding:0;cursor:pointer;position:relative;
  border:1px solid rgba(255,255,255,.22);overflow:hidden}
.sel-swatch::before{content:"";position:absolute;inset:0;
  background:linear-gradient(115deg,transparent 55%,rgba(255,255,255,.55) 56%,rgba(255,255,255,.55) 68%,transparent 69%)}
.sel-swatch-plate{position:absolute;left:3px;top:3px;min-width:16px;height:16px;
  display:grid;place-items:center;background:#fff;color:#111;border-radius:50%;
  font-size:10px;font-weight:800;padding:0 3px}
.sel-swatch:hover{border-color:#fff}
.sel-swatch.is-on{outline:2px solid #3a8cbc;outline-offset:-2px;border-color:#fff}
.sel-hero-void{position:relative;background:#000;
  background-image:radial-gradient(ellipse 74% 48% at 50% 84%,#1a1e24 0%,#0d1114 55%,#000 80%);
  padding:14px 52px 0}
.sel-hero-svg{width:100%;max-height:205px;height:auto;display:block;margin:0 auto}
.sel-hero-nav{position:absolute;bottom:12px;width:42px;height:42px;border-radius:50%;
  background:transparent;border:2px solid rgba(255,255,255,.55);color:#fff;
  font-size:24px;line-height:1;cursor:pointer}
.sel-hero-nav:hover{border-color:#fff;background:rgba(255,255,255,.08)}
.sel-hero-nav.is-prev{left:10px}.sel-hero-nav.is-next{right:10px}
.sel-tags{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}
.sel-tag{background:#333331;color:#d8d8d4;font-size:11px;padding:3px 8px;border-radius:3px}
.sel-spec-band{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);
  gap:16px;border-top:1px solid #333331;padding-top:9px}
.sel-kv,.sel-spec-line{display:grid;grid-template-columns:74px 1fr;gap:8px;
  font-size:12px;line-height:1.7}
.sel-kv span,.sel-spec-line span{color:#9a9a96;font-weight:600}
.sel-kv strong,.sel-spec-line strong{font-weight:400;color:#e8e8e6;
  font-variant-numeric:tabular-nums}
.sel-hero-desc{margin:6px 0 0;font-size:11.5px;line-height:1.45;color:#b9b9b4;
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.sel-graph-label{font-size:12px;color:#9a9a96;font-weight:600}
.sel-graph{width:100%;height:auto;display:block}

/* class filter row + car list (CM picker rail) */
.sel-filter-row{display:flex;align-items:center;justify-content:space-between;
  gap:12px;flex-wrap:wrap;margin:12px 0 6px;flex:none}
.sel-filter-cats{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#6e6e6a}
.sel-filter-cats strong{color:#e8e8e6}
.sel-filters{display:flex;flex-wrap:wrap;gap:4px}
.sel-chip{background:#1b1b1b;border:1px solid #3a3a3a;padding:4px 11px;cursor:pointer;
  font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:#9a9a96}
.sel-chip:hover{color:#fff}
.sel-chip[aria-pressed="true"]{background:#3a8cbc;border-color:#3a8cbc;color:#fff}
.sel-group-head{font-size:12px;font-weight:700;letter-spacing:.05em;
  text-transform:uppercase;color:#fff;padding:10px 8px 4px}
.sel-car-row{display:flex;align-items:center;gap:10px;min-height:29px;
  padding:4px 8px;cursor:pointer;font-size:13px;color:#e8e8e6}
.sel-car-row:hover{background:#2e2e2c}
.sel-car-row.is-selected{background:#3a8cbc;color:#fff}
.sel-car-row-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sel-car-row-meta{margin-left:auto;color:#9a9a96;font-size:11.5px;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.sel-car-row.is-selected .sel-car-row-meta{color:#eaf4fb}
.sel-owned{flex:none;width:6px;height:6px;border-radius:50%;background:#8bc34a}
.sel-foot-count{flex:none;margin:8px 0 0;color:#6e6e6a;font-size:11.5px}

/* track grid (CM-Linux) */
.sel-track-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;
  margin-bottom:12px;flex:none}
.sel-choose{margin:0;font-size:20px;font-weight:600;color:#f2f2f5;white-space:nowrap}
.sel-search{flex:1;min-width:140px;background:#101114;border:1px solid #2e2f36;
  border-radius:8px;color:#f2f2f5;padding:7px 10px;font:inherit;font-size:13px}
.sel-search::placeholder{color:#8a8d94}
.sel-layouts{color:#9a9da5;font-size:12.5px;font-variant-numeric:tabular-nums;white-space:nowrap}
.sel-head-btn{background:#1b1c21;border:1px solid #2e2f36;border-radius:8px;
  padding:7px 12px;cursor:pointer;font-size:12.5px;color:#f2f2f5;white-space:nowrap}
.sel-head-btn:hover{background:#202125}
.sel-track-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));
  gap:12px;align-content:start}
.sel-track{background:#1b1b20;border:2px solid transparent;border-radius:14px;
  padding:8px;cursor:pointer}
.sel-track:hover{background:#202125}
.sel-track.is-selected{border:2px solid #ff2e4d;box-shadow:0 0 14px rgba(255,46,77,.35)}
.sel-track-preview{position:relative;aspect-ratio:16/8;overflow:hidden;border-radius:11px;
  background:#17181c}
.sel-preview-svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.sel-layout-badge{position:absolute;top:8px;left:8px;background:rgba(10,10,12,.72);
  color:#fff;font-size:11px;padding:3px 9px;border-radius:999px}
.sel-outline-chip{position:absolute;right:8px;bottom:8px;width:70px;
  background:rgba(12,12,14,.78);border-radius:10px;padding:6px 7px}
.sel-track-svg{width:100%;height:auto;display:block}
.sel-track-name{font-size:15px;font-weight:600;color:#f2f2f5;margin-top:9px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sel-track-meta{font-size:12px;color:#9a9da5;margin-top:2px;
  font-variant-numeric:tabular-nums}
.sel-track-detail{flex:none;margin-top:12px;background:#17181c;border-radius:14px;
  padding:12px 14px}
.sel-detail-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.sel-detail-label{font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:#9a9da5}
.sel-detail-head strong{font-size:17px;color:#f2f2f5;font-weight:600}
.sel-detail-sub{color:#9a9da5;font-size:12.5px;font-variant-numeric:tabular-nums}
.sel-stat-boxes{display:flex;gap:10px;margin-top:10px}
.sel-stat-box{flex:1;background:#101114;border-radius:10px;padding:8px 12px}
.sel-stat-box span{display:block;font-size:10.5px;letter-spacing:.09em;
  text-transform:uppercase;color:#9a9da5}
.sel-stat-box strong{font-size:19px;font-weight:600;color:#f2f2f5;
  font-variant-numeric:tabular-nums}
.sel-detail-desc{margin:10px 0 0;font-size:12px;line-height:1.45;color:#b9bcc4;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sel-track-detail .sel-tags{margin:10px 0 0}
.sel-track-detail .sel-tag{background:#202125;color:#d8d8d4;border-radius:8px}

/* race setup rows (CM Quick Drive) */
.sel-setup-title{margin:0;font-size:21px;font-weight:300;color:#fff}
.sel-modes{display:flex;flex-wrap:wrap;gap:4px 18px;margin:10px 0 2px}
.sel-mode{background:none;border:0;padding:2px 0;cursor:pointer;font-size:13px;
  font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:#6e6e6a}
.sel-mode:hover{color:#d8d8d4}
.sel-mode.is-on{color:#fff}
.sel-blurb{margin:2px 0 12px;color:#9a9a96;font-size:12px;min-height:1.2em}
.sel-setup-body{display:flex;flex-direction:column;gap:18px}
.sel-group{display:flex;flex-direction:column;gap:12px}
.sel-group-label{font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;
  color:#6e6e6a;border-bottom:1px solid #333331;padding-bottom:4px}
.sel-field{display:flex;flex-direction:column;gap:3px}
.sel-field-label{font-size:12.5px;color:#e8e8e6;font-variant-numeric:tabular-nums}
.sel-solo-note{margin:0;color:#9a9a96;font-size:12.5px;line-height:1.5}
.sel-select{width:100%;background:#2a2a2a;border:1px solid #3a3a3a;color:#e8e8e6;
  padding:7px 9px;font:inherit;font-size:13px;cursor:pointer}
.sel-range{width:100%;margin:0;cursor:pointer;height:22px;background:transparent;
  -webkit-appearance:none;appearance:none}
.sel-range::-webkit-slider-runnable-track{height:3px;background:#3d3d3a}
.sel-range::-webkit-slider-thumb{-webkit-appearance:none;width:11px;height:17px;
  margin-top:-7px;background:#c8c8c4;border:1px solid #101014}
.sel-range::-moz-range-track{height:3px;background:#3d3d3a}
.sel-range::-moz-range-thumb{width:10px;height:16px;border:1px solid #101014;
  background:#c8c8c4;border-radius:0}
.sel-ticks{display:flex;justify-content:space-between;color:#6e6e6a;font-size:10.5px;
  font-variant-numeric:tabular-nums}
.sel-toggle{display:flex;align-items:center;gap:10px;width:100%;text-align:left;
  cursor:pointer;padding:3px 0;background:none;border:0;font-size:12.5px;color:#e8e8e6}
.sel-check{flex:none;width:16px;height:16px;border:1px solid #55554f;background:#141512;
  position:relative}
.sel-toggle.is-on .sel-check{background:#3a8cbc;border-color:#3a8cbc}
.sel-toggle.is-on .sel-check::after{content:"✓";position:absolute;inset:0;
  display:grid;place-items:center;color:#fff;font-size:12px;font-weight:900}

/* footer: summary + key hints + green Go! bottom-right */
.sel-foot{display:flex;align-items:stretch;gap:18px;flex:none;
  padding:10px 16px;border-top:1px solid #333331;background:#1b1b1b}
.sel-summary{display:flex;align-items:center;gap:8px;flex:1;min-width:220px;
  font-size:13px;flex-wrap:wrap;color:#d8d8d4}
.sel-summary strong{color:#fff;font-weight:600}
.sel-sum-dot{width:13px;height:13px;flex:none;border:1px solid rgba(255,255,255,.5)}
.sel-sum-sep{color:#ff2e4d;font-weight:700}
.sel-keys{display:flex;align-items:center;font-size:11.5px;color:#9a9a96;white-space:nowrap}
.sel-keys kbd{background:#252525;border:1px solid #3a3a3a;border-bottom-width:2px;
  border-radius:4px;padding:1px 6px;font-family:inherit;font-size:11px;color:#e8e8e6}
.sel-go{flex:none;margin-left:auto;background:#2a2a2a;border:1px solid #3a3a3a;
  cursor:pointer;color:#8bc34a;font-size:21px;font-weight:800;letter-spacing:.02em;
  padding:10px 58px}
.sel-go:hover:not(:disabled){background:#333331;color:#a4c639}
.sel-go:disabled{opacity:.4;cursor:not-allowed}

/* responsive */
@media (max-width:1400px){ .sel-micro{display:none} }
@media (max-width:1240px){
  .sel-main{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 292px}
  .sel-hero-svg{max-height:160px}
}
@media (max-width:1020px){
  .sel-root{overflow-y:auto}
  .sel-main{display:flex;flex-direction:column}
  .sel-col{border-right:0;border-bottom:1px solid #333331}
  .sel-scroll{overflow:visible}
  .sel-keys{display:none}
  .sel-go{padding:10px 42px}
}
@media (max-width:620px){
  .sel-spec-band{grid-template-columns:1fr}
  .sel-counts{display:none}
  .sel-go{flex:1}
}
`;
