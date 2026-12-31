// src/data/specialEvents.js — Special Events data + pure UI/progress hooks
// (round2 T7-A3). Pure data module: no imports, no DOM, node-testable.
// Menu/select integration is deliberately NOT done here (teammate owns it);
// see qa/round2/modes/REPORT-special.md for the handoff contract.
//
// Source: recon/modes/special-events-medals-deep.md §§2-4,6 — the 82-event
// console/Ultimate achievement set (Drift 9 + Time Attack 9 + Hotlap 35 +
// Race 29). DLC/extra events (recon §7, non-exhaustive) are excluded, and
// the 82 contain no drag events: 'drag' is a recognised type (standalone
// mode in recon) with zero seeded events, so filters/progress handle it
// the day drag events are added without a shape change.
//
// Honesty rules baked into the data:
//  - carId/trackId are set ONLY on an exact match with an id that exists in
//    src/data/cars.js / src/data/tracks.js at authoring time. Near misses
//    (BMW M3 E92 Drift vs the road bmw-m3-e92, Silverstone International vs
//    silverstone-gp, Brands Hatch GP vs brands-hatch-indy, Nürburgring
//    GP (GT)/Sprint/Nordschleife vs nurburgring-gp, Monza 1966 vs monza)
//    are null + missing-flag, never silently substituted.
//  - Medal targets are recon values or null. Drift gold 25,000 pts is
//    exact (bronze/silver unpublished -> null). Race P3/P2/P1 is recon's
//    inferred grading, labelled source:'inferred'. Time Attack targets
//    are all unpublished -> null. Hotlap B/S/G are unpublished -> null;
//    the guide lap that earned gold is kept separately as
//    achievedGoldMs (a bound: real gold target >= that lap), never
//    presented as the target.
//  - Laps / AI count / start position for race events are unpublished in
//    recon, so they are null here, not invented defaults.

export const SPECIAL_EVENT_TYPES = Object.freeze([
  'hotlap', 'race', 'drift', 'timeattack', 'drag',
]);

export const SPECIAL_EVENT_TYPE_LABELS = Object.freeze({
  hotlap: 'Hotlap',
  race: 'Race',
  drift: 'Drift',
  timeattack: 'Time Attack',
  drag: 'Drag',
});

// All five special-event types map onto real engine modes supported by
// settings.js, director.js, modes.js and game.js.
export const ENGINE_MODE_BY_TYPE = Object.freeze({
  hotlap: 'timetrial',
  race: 'race',
  drift: 'drift',
  timeattack: 'timeattack',
  drag: 'drag',
});

// Lower result wins for lap/ET times and finishing positions; higher wins
// for points families.
const LOWER_IS_BETTER = Object.freeze({
  hotlap: true, race: true, drift: false, timeattack: false, drag: true,
});

const MEDAL_RANK = Object.freeze({ bronze: 1, silver: 2, gold: 3 });

// ---------------------------------------------------------------------------
// Seed table. Tuple: [name, carLabel, carId|null, trackLabel, trackId|null,
// extra] where extra is the hotlap achieved-gold lap 'M:SS.mmm' (or null).
// Order within each family follows recon §§2-4,6.
// ---------------------------------------------------------------------------

const DRIFT = [
  ['Drift Legend', 'BMW M3 E30 Drift', 'bmw-m3-e30-drift', 'Drift', null],
  ['KS Approved', 'BMW M3 E30 Drift', 'bmw-m3-e30-drift', 'Vallelunga Club', null],
  ['Will it drift?', 'KTM X-Bow R', 'ktm-x-bow-r', 'Drift', null],
  // E92 Drift is not the road bmw-m3-e92 in cars.js -> missing.
  ['Oversteering Hard', 'BMW M3 E92 Drift', null, 'Magione', null],
  ['It might do it', 'Ferrari 458 Italia', 'ferrari-458-italia', 'Silverstone International', null],
  // Track conflict in recon (Drift vs Mugello, unresolved); label keeps the
  // TA listing and the note field on the event records the conflict.
  ['Rolling', 'BMW M3 E30 Drift', 'bmw-m3-e30-drift', 'Drift', null],
  ['Zeta vier', 'BMW Z4 E89 Drift', null, 'Drift', null],
  ['Clouds of Smoke', 'BMW M3 E92 Drift', null, 'Drift', null],
  ['Ur-Quattro is back!', 'Audi Sport quattro Step 1', null, 'Drift', null],
];

const TIMEATTACK = [
  ['Pro Attitude', 'Tatuus FA01', null, 'Vallelunga', null],
  ['Arcadia', 'McLaren MP4-12C', null, 'Monza 1966 Road', null],
  ['Empire Challenge', 'P4/5 Competizione 2011', null, 'Silverstone GP', 'silverstone-gp'],
  ['Dark Side', 'Lotus Exige Scura', null, 'Imola', 'imola'],
  ['Austrian Bow', 'KTM X-Bow R', 'ktm-x-bow-r', 'Mugello', null],
  ['Modern Run', 'Lotus Exos 125 Stage 1', null, 'Magione', null],
  ['Vintage Run', 'Ferrari 312T', 'ferrari-312t', 'Imola', 'imola'],
  ['Here are the keys', 'Alfa Romeo MiTo QV', null, 'Vallelunga Club', null],
  ['My precious', 'Ford GT40', null, 'Zandvoort', 'zandvoort'],
];

const HOTLAP = [
  ['German Fury', 'BMW M3 E92 Drift', null, 'Magione', null, '1:24.859'],
  ['Shining Red', 'Ferrari 599XX EVO', null, 'Monza', 'monza', '1:45.784'],
  ['Demon on wheels', 'BMW Z4 GT3', 'bmw-z4-gt3', 'Imola', 'imola', '1:45.954'],
  ['Italy, 1987', 'Ferrari F40 Stage 3', null, 'Mugello', null, '1:59.642'],
  ['GRA Challenge', 'BMW M3 E30 Group A', null, 'Silverstone GP', 'silverstone-gp', '2:21.140'],
  ['Classic Run', 'Lotus Type 49', null, 'Monza 1966 Road', null, '1:28.334'],
  ['Flight Simulator', 'Pagani Huayra', null, 'Nürburgring GP', 'nurburgring-gp', '2:03.448'],
  ['Alesi says, step on it', 'Lotus Exos 125', null, 'Mugello', null, '1:29.923'],
  ['British racing green', 'McLaren MP4-12C GT3', 'mclaren-mp4-12c-gt3', 'Silverstone GP', 'silverstone-gp', '2:04.450'],
  ['Quick One', 'Lotus Exos 125 Stage 1', null, 'Silverstone International', null, '0:50.544'],
  ['Thunder', 'McLaren MP4-12C GT3', 'mclaren-mp4-12c-gt3', 'Vallelunga', null, '1:34.877'],
  ['Meet the AC Team', 'BMW 1M Stage 3', null, 'Vallelunga', null, '1:50.264'],
  ['Alfa 4C versus Green Hell', 'Alfa Romeo 4C', null, 'Nordschleife', null, '8:01.578'],
  ['Forbidden Record', 'McLaren P1', null, 'Nordschleife', null, '6:52.858'],
  ['A Fighting Bull', 'Lamborghini Miura P400 SV', null, 'Monza 1966 Road', null, '1:47.604'],
  ['A Hell 4 you', 'Audi Sport quattro', null, 'Nordschleife', null, '8:39.048'],
  ['Memories', 'Lotus Type 49', null, 'Zandvoort', 'zandvoort', '1:42.252'],
  ['This should be fun!', 'KTM X-Bow R', 'ktm-x-bow-r', 'Barcelona Moto', null, '1:55.962'],
  ['Chasing Victory', 'Ford GT40', null, 'Monza 1966 Road', null, '1:36.828'],
  ['A whole new toy', 'RUF RT12 R', null, 'Zandvoort', 'zandvoort', '1:49.846'],
  ['Your time will come!', 'Audi R8 LMS Ultra', null, 'Silverstone GP', 'silverstone-gp', '2:04.096'],
  ['Green Flash', 'Lamborghini Huracán GT3', null, 'Monza', 'monza', '1:48.774'],
  ['Clear ahead!', 'SCG 003C', null, 'Spa', 'spa-francorchamps', '2:17.986'],
  ['Heat and Run', 'McLaren MP4-12C GT3', 'mclaren-mp4-12c-gt3', 'Barcelona GP', null, '1:49.766'],
  ['Teenage dream', 'Lamborghini Countach', null, 'Imola', 'imola', '2:03.917'],
  ['Look at me!', 'Abarth 500 Assetto Corse', 'abarth-500-assetto-corse', 'Magione', null, '1:24.379'],
  ['Chapman Revolution', 'Lotus Type 25', null, 'Brands Hatch Indy', 'brands-hatch-indy', '0:55.668'],
  ['Mister Downforce', 'Lotus 72D', null, 'Silverstone International', null, '1:03.347'],
  ['Down the Hatch', 'Ford Escort RS1600', null, 'Brands Hatch GP', null, '1:44.674'],
  ['Let it scream!', 'Lamborghini Huracán ST', null, 'Spa', 'spa-francorchamps', '2:19.448'],
  ['The new black', 'McLaren 650S GT3', null, 'Silverstone GP', 'silverstone-gp', '2:02.527'],
  ['Free the beast!', 'Mercedes-Benz AMG GT3', null, 'Zandvoort', 'zandvoort', '1:38.728'],
  ['Fxx K at Spa', 'Ferrari FXX K', null, 'Spa', 'spa-francorchamps', null],
  ['Fxx K at Barcelona', 'Ferrari FXX K', null, 'Barcelona Moto', null, null],
  ['P1 at Spa', 'McLaren P1', null, 'Spa', 'spa-francorchamps', null],
];

const RACE = [
  ['Tatuus Race', 'Tatuus FA01', null, 'Monza', 'monza'],
  ['BMW Race', 'BMW M3 E30 Group A', null, 'Mugello', null],
  ['Supercar Race', 'Ferrari 458 Italia', 'ferrari-458-italia', 'Silverstone GP', 'silverstone-gp'],
  ['500 Race', 'Abarth 500 EsseEsse', null, 'Magione', null],
  ['Lotus Cup', 'Lotus Exige 240R Stage 3', null, 'Imola', 'imola'],
  ['A taste of the ring', 'BMW Z4 GT3', 'bmw-z4-gt3', 'Nürburgring GP (GT)', null],
  ['Trackday Challenge', 'KTM X-Bow R', 'ktm-x-bow-r', 'Vallelunga', null],
  ['Hypercar Battle', 'McLaren P1', null, 'Nordschleife', null],
  ['Touring cars battle', 'Alfa Romeo 155 TI V6', null, 'Silverstone GP', 'silverstone-gp'],
  ['GTs against Godzilla', 'Nissan GT-R GT3', null, 'Nordschleife', null],
  ['Prototyping Spa', 'Mercedes-Benz C9 1989 LM', null, 'Spa', 'spa-francorchamps'],
  ['Vintage Tribute', 'Alfa Romeo GTA', null, 'Monza 1966 Road', null],
  ['Thunderous herd', 'Lamborghini Miura P400 SV', null, 'Zandvoort', 'zandvoort'],
  ['A MyThical Race', 'Alfa Romeo MiTo QV', null, 'Mugello', null],
  ['Once upon a time', 'Ferrari 312T', 'ferrari-312t', 'Zandvoort', 'zandvoort'],
  ['Hot Competition', 'Lotus Exos 125', null, 'Barcelona GP', null],
  ['Stained Rockets', 'RUF RT12 R', null, 'Nürburgring Sprint', null],
  ['Rings at the ring', 'Audi R8 LMS Ultra', null, 'Nürburgring GP (GT)', null],
  ['Temple of Speed', 'Lamborghini Huracán GT3', null, 'Monza', 'monza'],
  ['Racing for my sister', 'SCG 003C', null, 'Spa', 'spa-francorchamps'],
  ['Tough Battle', 'Abarth 500 Assetto Corse', 'abarth-500-assetto-corse', 'Mugello', null],
  ['Dangerous Bathtubs', 'Lotus Type 25', null, 'Brands Hatch GP', null],
  ['Back and Forth', 'Lotus 72D', null, 'Silverstone GP', 'silverstone-gp'],
  ['Essex Girls', 'Ford Escort RS1600', null, 'Imola', 'imola'],
  ['Thrilling Adventure', 'Lamborghini Huracán ST', null, 'Vallelunga', null],
  ['Placebo Effect', 'McLaren 650S GT3', null, 'Nürburgring GP (GT)', null],
  ['Road to the stars', 'Mercedes-Benz AMG GT3', null, 'Spa', 'spa-francorchamps'],
  ['Mikey likes it!', 'Lotus Exige V6 Cup', null, 'Brands Hatch GP', null],
  ['A racing life', 'Abarth 595 SS', null, 'Brands Hatch Indy', 'brands-hatch-indy'],
];

// ---------------------------------------------------------------------------
// Round-6 curated showcase events (20 events appended after the verbatim
// 82-event AC console recon set -> 102 total). All carId/trackId values are
// exact matches from the 48-car fleet and 13-circuit roster. These are
// web-ac originals, NOT AC console achievements; unpublished hotlap and
// time-attack targets remain null (never invented records).
// ---------------------------------------------------------------------------
const CURATED_SHOWCASE = [
  // Mount Panorama GT3 Endurance & Mustang Challenge (bathurst)
  ['race', ['Mustang Mountain Challenge', 'Ford Mustang GT3', 'ford-mustang-gt3', 'Mount Panorama Circuit (Bathurst)', 'bathurst']],
  ['race', ['Mount Panorama GT3 Endurance', 'Aston Martin Vantage GT3', 'aston-martin-vantage-gt3', 'Mount Panorama Circuit (Bathurst)', 'bathurst']],
  ['hotlap', ['Conrod Prototype Run', 'Audi R18 LMP1', 'audi-r18-lmp1', 'Mount Panorama Circuit (Bathurst)', 'bathurst', null]],
  // Mt. Fuji F1 Time Attack & Hypercar Sprint (fuji)
  ['timeattack', ['Fuji F1 Time Attack', 'Aston Martin AMR23', 'aston-martin-amr23', 'Fuji Speedway', 'fuji']],
  ['hotlap', ['Papaya at Mt. Fuji', 'McLaren MCL60', 'mclaren-mcl60', 'Fuji Speedway', 'fuji', null]],
  ['race', ['Fuji Hypercar Sprint', 'Porsche 918 Spyder', 'porsche-918-spyder', 'Fuji Speedway', 'fuji']],
  // Interlagos Hypercar Battle & Senna Sprint (interlagos)
  ['race', ['Senna Sprint at Interlagos', 'McLaren Senna', 'mclaren-senna', 'Autódromo José Carlos Pace (Interlagos)', 'interlagos']],
  ['race', ['Interlagos Hypercar Battle', 'Ferrari LaFerrari', 'ferrari-laferrari', 'Autódromo José Carlos Pace (Interlagos)', 'interlagos']],
  // Tsukuba JDM Time Attack & Drift Kings (tsukuba)
  ['drift', ['Rotary Drift King', 'Mazda RX-7 FD', 'mazda-rx-7-fd', 'Tsukuba Circuit', 'tsukuba']],
  ['drift', ['Silvia Touge Slide', 'Nissan Silvia S15 Drift', 'nissan-silvia-s15-drift', 'Tsukuba Circuit', 'tsukuba']],
  ['timeattack', ['Tsukuba NSX-R Attack', 'Honda NSX-R', 'honda-nsx-r', 'Tsukuba Circuit', 'tsukuba']],
  ['timeattack', ['Supra Street Attack', 'Toyota Supra MK4', 'toyota-supra-mk4', 'Tsukuba Circuit', 'tsukuba']],
  ['hotlap', ['Godzilla at Tsukuba', 'Nissan Skyline GT-R R34', 'nissan-skyline-r34', 'Tsukuba Circuit', 'tsukuba', null]],
  ['drift', ['Hachiroku Drift Kings', 'Toyota AE86 Drift', 'toyota-ae86-drift', 'Tsukuba Circuit', 'tsukuba']],
  // Legends & Icons (existing circuits)
  ['hotlap', ['Maranello Icon at Monza', 'Ferrari F40', 'ferrari-f40', 'Monza', 'monza', null]],
  ['race', ['Eau Rouge Endurance Legend', 'Ford GT40 Mk II', 'ford-gt40-mk2', 'Spa', 'spa-francorchamps']],
  ['race', ['DTM Evolution at the Ring', 'Mercedes-Benz 190E 2.5-16 Evo II', 'mercedes-190e-evo2', 'Nürburgring GP', 'nurburgring-gp']],
  ['hotlap', ['Corkscrew Mid-Engine Sprint', 'Chevrolet Corvette C8', 'corvette-c8', 'Laguna Seca', 'laguna-seca', null]],
  ['timeattack', ['Brands Hatch Clublight CSL', 'BMW M4 CSL', 'bmw-m4-csl', 'Brands Hatch Indy', 'brands-hatch-indy']],
  ['hotlap', ['V12 Bull at Imola', 'Lamborghini Aventador SVJ', 'lamborghini-aventador-svj', 'Imola', 'imola', null]],
];

const CURATED_NOTES = Object.freeze({
  drift: 'Round-6 curated showcase event (not in the 82-event AC console set). Drift gold uses the shared 25,000-pt benchmark; bronze/silver unpublished.',
  race: 'Round-6 curated showcase event (not in the 82-event AC console set). Uses inferred P3/P2/P1 podium medals; laps and grid size are chosen at launch.',
  hotlap: 'Round-6 curated showcase event (not in the 82-event AC console set). Medal targets are unpublished (no verified AC record).',
  timeattack: 'Round-6 curated showcase event (not in the 82-event AC console set). Score targets are unpublished (no verified AC record).',
});

// Per-event recon caveats worth surfacing on a card / in a report.
const NOTES = Object.freeze({
  'drift-rolling': 'Track conflict in recon: Drift (TA) vs Mugello (trophieshunter), unresolved.',
  'drift-drift-legend': 'Console combo shown; PC achievement is E30 Group A @ Imola (platform tables differ).',
  'hotlap-gra-challenge': 'Guide lists it as "Group A Challenge" — assumed same event, unverified.',
  'hotlap-look-at-me': 'Older guide gold lap 1:32.552 vs 1:24.379 here; exact target unknown either way.',
});

function slug(name) {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// 'M:SS.mmm' -> milliseconds (null in, null out).
export function parseLapMs(text) {
  if (typeof text !== 'string') return null;
  const m = /^(\d+):(\d{2})\.(\d{3})$/.exec(text.trim());
  if (!m) return null;
  return (+m[1]) * 60000 + (+m[2]) * 1000 + (+m[3]);
}

function medalsFor(type) {
  switch (type) {
    case 'drift':
      return { bronze: null, silver: null, gold: 25000, unit: 'points', source: 'exact-gold-only' };
    case 'race':
      return { bronze: 3, silver: 2, gold: 1, unit: 'position', source: 'inferred' };
    case 'hotlap':
    case 'drag':
      return { bronze: null, silver: null, gold: null, unit: 'ms', source: 'missing' };
    default: // timeattack
      return { bronze: null, silver: null, gold: null, unit: 'points', source: 'missing' };
  }
}

function buildEvent(type, tuple, noteOverride = null) {
  const [name, carLabel, carId, trackLabel, trackId, extra] = tuple;
  const id = `${type}-${slug(name)}`;
  const engineMode = ENGINE_MODE_BY_TYPE[type];
  const blockedReasons = [];
  if (!carId) blockedReasons.push('missing-car');
  if (!trackId) blockedReasons.push('missing-track');
  if (!engineMode) blockedReasons.push('missing-engine-mode');
  return Object.freeze({
    id,
    name,
    type,
    typeLabel: SPECIAL_EVENT_TYPE_LABELS[type],
    carLabel,
    carId: carId || null,
    carMissing: !carId,
    trackLabel,
    trackId: trackId || null,
    trackMissing: !trackId,
    engineMode,
    // Playable today = exact car + exact track + an engine mode that exists.
    playable: blockedReasons.length === 0,
    blockedReasons: Object.freeze(blockedReasons),
    medals: Object.freeze(medalsFor(type)),
    // Hotlap only: a lap a guide earned gold with (bound, NOT the target).
    achievedGoldMs: type === 'hotlap' ? parseLapMs(extra) : null,
    // Race only, unpublished in recon: teammate/UI must choose before launch.
    laps: null,
    opponents: null,
    note: noteOverride ?? NOTES[id] ?? null,
  });
}

export const SPECIAL_EVENTS = Object.freeze([
  ...DRIFT.map((t) => buildEvent('drift', t)),
  ...TIMEATTACK.map((t) => buildEvent('timeattack', t)),
  ...HOTLAP.map((t) => buildEvent('hotlap', t)),
  ...RACE.map((t) => buildEvent('race', t)),
  ...CURATED_SHOWCASE.map(([type, t]) => buildEvent(type, t, CURATED_NOTES[type])),
]);

const BY_ID = new Map(SPECIAL_EVENTS.map((e) => [e.id, e]));

export function specialEventById(id) {
  return BY_ID.get(id);
}

export function countsByType(events = SPECIAL_EVENTS) {
  const counts = Object.fromEntries(SPECIAL_EVENT_TYPES.map((t) => [t, 0]));
  for (const e of events) if (e.type in counts) counts[e.type] += 1;
  return counts;
}

// Which referenced cars/tracks do not exist yet, with event counts — the
// content shopping list for whoever adds cars/tracks next.
export function missingRefs(events = SPECIAL_EVENTS) {
  const tally = (key, missingKey) => {
    const map = new Map();
    for (const e of events) {
      if (e[missingKey]) map.set(e[key], (map.get(e[key]) || 0) + 1);
    }
    return [...map.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  };
  return {
    cars: tally('carLabel', 'carMissing'),
    tracks: tally('trackLabel', 'trackMissing'),
    playable: events.filter((e) => e.playable).length,
    total: events.length,
  };
}

// ---------------------------------------------------------------------------
// Progress (localStorage shape)
// ---------------------------------------------------------------------------
// Stored under SPECIAL_EVENTS_STORAGE_KEY as JSON:
//   { version: 1, updatedAt: <ms epoch|null>,
//     events: { [eventId]: { medal: null|'bronze'|'silver'|'gold',
//                            best: <number|null>,  // ms | points | position
//                            attempts: <int>, completions: <int>,
//                            updatedAt: <ms epoch|null> } } }
// All helpers are pure; load/save take an injected storage object
// ({getItem,setItem}) so node tests and private-mode browsers never throw.

export const SPECIAL_EVENTS_STORAGE_KEY = 'web-ac.specialEvents.v1';
export const SPECIAL_EVENTS_PROGRESS_VERSION = 1;

export function emptyProgress() {
  return { version: SPECIAL_EVENTS_PROGRESS_VERSION, updatedAt: null, events: {} };
}

function cleanEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const medal = raw.medal in MEDAL_RANK ? raw.medal : null;
  const best = Number.isFinite(raw.best) && raw.best > 0 ? raw.best : null;
  const int = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return {
    medal,
    best,
    attempts: int(raw.attempts),
    completions: int(raw.completions),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : null,
  };
}

// Tolerant normaliser: unknown ids dropped, junk fields coerced, never throws.
export function normalizeProgress(raw) {
  const out = emptyProgress();
  if (!raw || typeof raw !== 'object') return out;
  out.updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : null;
  const events = raw.events && typeof raw.events === 'object' ? raw.events : {};
  for (const [id, entry] of Object.entries(events)) {
    if (!BY_ID.has(id)) continue;
    const cleaned = cleanEntry(entry);
    if (cleaned) out.events[id] = cleaned;
  }
  return out;
}

export function parseProgress(text) {
  if (typeof text !== 'string' || !text) return emptyProgress();
  try { return normalizeProgress(JSON.parse(text)); } catch { return emptyProgress(); }
}

export function serializeProgress(progress) {
  return JSON.stringify(normalizeProgress(progress));
}

function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export function loadProgress(storage = defaultStorage()) {
  if (!storage) return emptyProgress();
  try { return parseProgress(storage.getItem(SPECIAL_EVENTS_STORAGE_KEY)); }
  catch { return emptyProgress(); }
}

export function saveProgress(progress, storage = defaultStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(SPECIAL_EVENTS_STORAGE_KEY, serializeProgress(progress));
    return true;
  } catch { return false; }
}

export function progressEntry(progress, eventId) {
  const entry = progress && progress.events ? progress.events[eventId] : null;
  return entry || { medal: null, best: null, attempts: 0, completions: 0, updatedAt: null };
}

// Medal a single result earns, or null when no target is known / not met.
// result: ms (hotlap/drag), points (drift/timeattack), position (race).
export function medalForResult(event, result) {
  if (!event || !Number.isFinite(result) || result <= 0) return null;
  const { bronze, silver, gold } = event.medals;
  const meets = (target) => target != null
    && (LOWER_IS_BETTER[event.type] ? result <= target : result >= target);
  if (meets(gold)) return 'gold';
  if (meets(silver)) return 'silver';
  if (meets(bronze)) return 'bronze';
  return null;
}

export function isBetterResult(event, candidate, incumbent) {
  if (!Number.isFinite(candidate) || candidate <= 0) return false;
  if (!Number.isFinite(incumbent) || incumbent <= 0) return true;
  return LOWER_IS_BETTER[event.type] ? candidate < incumbent : candidate > incumbent;
}

// Record a finished (or attempted) run. Returns a NEW progress object;
// the input is not mutated. opts: { completed=true, now=Date.now() }.
export function recordResult(progress, eventOrId, result, opts = {}) {
  const event = typeof eventOrId === 'string' ? specialEventById(eventOrId) : eventOrId;
  const next = normalizeProgress(progress);
  if (!event || !BY_ID.has(event.id)) return next;
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const prev = progressEntry(next, event.id);
  const best = isBetterResult(event, result, prev.best) ? result : prev.best;
  // Medal derives from the best-ever result, and never downgrades.
  const earned = medalForResult(event, best);
  const medal = (MEDAL_RANK[earned] || 0) >= (MEDAL_RANK[prev.medal] || 0)
    ? earned : prev.medal;
  next.events[event.id] = {
    medal,
    best,
    attempts: prev.attempts + 1,
    completions: prev.completions + (opts.completed === false ? 0 : 1),
    updatedAt: now,
  };
  next.updatedAt = now;
  return next;
}

export function progressSummary(progress, events = SPECIAL_EVENTS) {
  const p = normalizeProgress(progress);
  const blank = () => ({
    total: 0, attempted: 0, completed: 0, bronze: 0, silver: 0, gold: 0, playable: 0,
  });
  const byType = Object.fromEntries(SPECIAL_EVENT_TYPES.map((t) => [t, blank()]));
  const total = blank();
  for (const e of events) {
    const entry = progressEntry(p, e.id);
    for (const bucket of [total, byType[e.type]]) {
      if (!bucket) continue;
      bucket.total += 1;
      if (e.playable) bucket.playable += 1;
      if (entry.attempts > 0) bucket.attempted += 1;
      if (entry.completions > 0) bucket.completed += 1;
      if (entry.medal) bucket[entry.medal] += 1;
    }
  }
  return { ...total, byType };
}

// ---------------------------------------------------------------------------
// Filtering + card/session hooks for the menu teammate
// ---------------------------------------------------------------------------

// filterSpecialEvents({ type='all', query='', playableOnly=false,
//   missingOnly=false, medal='all'|'none'|'bronze'|'silver'|'gold',
//   progress=null, events=SPECIAL_EVENTS }) -> event[]
export function filterSpecialEvents(opts = {}) {
  const {
    type = 'all', query = '', playableOnly = false, missingOnly = false,
    medal = 'all', progress = null, events = SPECIAL_EVENTS,
  } = opts;
  const q = String(query).trim().toLowerCase();
  return events.filter((e) => {
    if (type !== 'all' && e.type !== type) return false;
    if (playableOnly && !e.playable) return false;
    if (missingOnly && e.playable) return false;
    if (q && !`${e.name} ${e.carLabel} ${e.trackLabel} ${e.typeLabel}`
      .toLowerCase().includes(q)) return false;
    if (medal !== 'all') {
      const held = progressEntry(progress, e.id).medal;
      if (medal === 'none' ? held !== null : held !== medal) return false;
    }
    return true;
  });
}

// Filter-row model: [{ id:'all'|type, label, count, gold }] for a tab bar.
export function specialEventFilterOptions(progress = null, events = SPECIAL_EVENTS) {
  const counts = countsByType(events);
  const summary = progressSummary(progress, events);
  return [
    { id: 'all', label: 'All', count: events.length, gold: summary.gold },
    ...SPECIAL_EVENT_TYPES.map((t) => ({
      id: t,
      label: SPECIAL_EVENT_TYPE_LABELS[t],
      count: counts[t],
      gold: summary.byType[t].gold,
    })),
  ];
}

export function formatLapMs(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const total = Math.round(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const milli = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}

export function formatResult(event, result) {
  if (!event || !Number.isFinite(result) || result <= 0) return null;
  if (event.medals.unit === 'ms') return formatLapMs(result);
  if (event.medals.unit === 'position') return `P${Math.round(result)}`;
  return `${Math.round(result).toLocaleString('en-US')} pts`;
}

// e.g. 'Gold 25,000 pts' / 'Gold P1' / 'Gold —' (target unpublished).
export function formatMedalTarget(event, medal = 'gold') {
  const target = event ? event.medals[medal] : null;
  const label = medal[0].toUpperCase() + medal.slice(1);
  return target == null ? `${label} —` : `${label} ${formatResult(event, target)}`;
}

// Everything a 4x2 card grid (recon §8) needs, pre-formatted.
export function specialEventCard(event, progress = null) {
  const entry = progressEntry(progress, event.id);
  return {
    id: event.id,
    name: event.name,
    type: event.type,
    typeLabel: event.typeLabel,
    carLabel: event.carLabel,
    trackLabel: event.trackLabel,
    carMissing: event.carMissing,
    trackMissing: event.trackMissing,
    playable: event.playable,
    blockedReasons: [...event.blockedReasons],
    medal: entry.medal,
    bestLabel: formatResult(event, entry.best),
    goldTargetLabel: formatMedalTarget(event, 'gold'),
    achievedGoldLabel: event.achievedGoldMs
      ? `Gold lap seen: ${formatLapMs(event.achievedGoldMs)}` : null,
    attempts: entry.attempts,
    note: event.note,
  };
}

// Session config in select.js/startRace shape, or a blocked verdict.
// Race laps/opponents stay null (unpublished): the launching UI must fill
// them (needsRaceSetup) instead of inheriting a silent default here.
// Hotlap mirrors select.js solo handling: opponents 0, laps 999.
export function specialEventSessionConfig(eventOrId) {
  const event = typeof eventOrId === 'string' ? specialEventById(eventOrId) : eventOrId;
  if (!event) return { ok: false, eventId: null, blockedReasons: ['unknown-event'] };
  if (!event.playable) {
    return { ok: false, eventId: event.id, blockedReasons: [...event.blockedReasons] };
  }
  const solo = event.type === 'hotlap';
  return {
    ok: true,
    eventId: event.id,
    needsRaceSetup: event.type === 'race',
    config: {
      mode: event.engineMode,
      carId: event.carId,
      trackId: event.trackId,
      opponents: solo ? 0 : event.opponents,
      laps: solo ? 999 : event.laps,
      specialEventId: event.id,
    },
  };
}

export default SPECIAL_EVENTS;
