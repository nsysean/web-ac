// src/data/career.js — Career series/events skeleton (WEB-AC round2 T7-A2).
//
// Pure data + pure helpers: no imports (node-testable; never import three,
// cars.js or tracks.js — callers pass id lists to validateCareerData()).
//
// Sources (recon/modes/): career-enumerated-deep.md (27 series / 175 events,
// quotas, points goals, event tables, verified unlock fragments),
// career-mode.md (P1/P2/P3 race medals, Time Attack score-target medals),
// gap-career-events.md (10-pt scale P2 = 8 derived from T1 2G+2S = 36;
// everything else below P2 / on the 25-pt scale is unknown).
//
// Honesty rules baked into the data:
//   * No invented medal targets. Time Attack score targets are null and
//     display as '--' (formatTarget). Race medals are P1/P2/P3 (recon).
//   * No invented points tails. POINTS_TABLES holds only verified values
//     (win 10/25, P2 = 8 on the 10-pt scale); other positions -> null.
//   * Every event references an EXISTING car/track id (EXISTING_*_IDS below
//     tracks the live Round-5 48-car fleet and Round-6 13-circuit roster:
//     interlagos / bathurst / fuji / tsukuba plus the original 9 tracks).
//     Existing 27-series / 175-event AC IDs and bindings stay preserved for
//     localStorage progress compatibility. Where the recon car/track is not
//     unknown in recon, carId/trackId is a playable FALLBACK and
//     carFallback/trackFallback is true with carSource/trackSource saying
//     why: 'exact' | 'fallback' (recon known, content missing) |
//     'unknown-fallback' (recon cell itself unknown). reconCarLabel /
//     reconTrackLabel preserve the recon cell (null = recon Unknown);
//     UI must show '--' / the recon label, never present a fallback as the
//     original content.
//   * Unlock prerequisites are only the verified fragments; the rest have
//     requires: null plus a labelled fallbackRequires chain (previous
//     series in list order) so the skeleton is playable. That chain is a
//     skeleton assumption, NOT recon fact (gap C3).
//   * laps / opponents / aiLevel / session lengths: null (unverified,
//     gap C5), except notes where recon reports an approximation.

export const EXISTING_CAR_IDS = [
  'abarth-500-assetto-corse', 'bmw-m3-e92', 'ferrari-458-italia',
  'nissan-gt-r-nismo', 'bmw-z4-gt3', 'mclaren-mp4-12c-gt3',
  'mercedes-benz-sls-amg-gt3', 'ferrari-sf15-t', 'ferrari-312t',
  'bmw-m3-e30-drift', 'lotus-elise-sc', 'ktm-x-bow-r',
  'mazda-mx-5-na', 'toyota-gt86', 'bmw-m3-e30', 'audi-sport-quattro',
  'bmw-1m-coupe', 'lotus-exige-s-v6', 'ferrari-488-gt3', 'porsche-911-gt3-r',
  'audi-r8-lms', 'lamborghini-huracan-gt3', 'lotus-49', 'mazda-787b',
  'ferrari-laferrari', 'mclaren-p1', 'porsche-911-gt3-rs', 'pagani-huayra',
  'alfa-romeo-4c', 'nissan-skyline-r34', 'toyota-ae86-drift', 'ferrari-f40',
  'toyota-supra-mk4', 'honda-nsx-r', 'mazda-rx-7-fd', 'nissan-silvia-s15-drift',
  'ford-mustang-gt3', 'aston-martin-vantage-gt3', 'lamborghini-aventador-svj',
  'porsche-918-spyder', 'mclaren-senna', 'audi-r18-lmp1',
  'aston-martin-amr23', 'mclaren-mcl60', 'ford-gt40-mk2',
  'mercedes-190e-evo2', 'bmw-m4-csl', 'corvette-c8',
];

export const EXISTING_TRACK_IDS = [
  'monza', 'spa-francorchamps', 'brands-hatch-indy', 'silverstone-gp',
  'imola', 'zandvoort', 'red-bull-ring', 'nurburgring-gp', 'laguna-seca',
  'interlagos', 'bathurst', 'fuji', 'tsukuba',
];

export const CAREER_META = {
  seriesCount: 27,
  eventCount: 175,
  singleEventCount: 57,        // Pro Driver = gold in all 57
  championshipRoundCount: 118, // Trofeo 26 + Trofeo Advanced 22 + GT/GT-X 70
  unknownDisplay: '--',        // display for every null target/value
  economy: null,               // no currency/ownership/tuning purchases (recon)
  difficultyGatesMedals: false, // recon: AI/assists do not block medals
  // Skeleton assumptions where recon is unresolved (gap C6/C7) — labelled,
  // not recon fact:
  quotaRule: 'cumulative-or-better', // a gold also fills silver/bronze quota slots; strict mode available
  championshipEarlyExit: 'goal-met-completes', // PSNProfiles behaviour; TrueAchievements conflicts
  percentCompletedFormula: 'completedSeries/27', // recon formula unknown
  rosterNote: 'Validated against the 48-car / 13-circuit Round-6 roster; original 27-series/175-event AC IDs and bindings preserved for progress compatibility.',
};

// Championship points: ONLY verified values. Missing position = unknown
// (null / '--'), never a guessed descending tail (gap C4).
export const POINTS_TABLES = {
  '10': { scaleId: '10', winPoints: 10, byPosition: { 1: 10, 2: 8 },
    source: 'win verified (T1/T2/T4/AT1/AT3/GT/GT-X); P2=8 derived: T1 2 wins + 2 silvers = 36 (gap F1); P3+ unknown' },
  '25': { scaleId: '25', winPoints: 25, byPosition: { 1: 25 },
    source: 'win verified (T3/AT2); P2+ unknown' },
};

// Race medals (recon): gold/silver/bronze = P1/P2/P3.
export const RACE_MEDAL_POSITIONS = { gold: 1, silver: 2, bronze: 3 };
// Time Attack medals come from score targets; every career target is
// unverified, so all three stay null and display '--'.
export const UNKNOWN_MEDAL_TARGETS = { gold: null, silver: null, bronze: null, display: '--' };

// Fallback venue pool for recon-Unknown championship rounds: cycled by
// round (offset per series) purely so rounds are playable/distinct.
// This is NOT a claimed calendar, and offsets deliberately avoid implying
// the unverified "GT series share one calendar" hypothesis (gap F3).
const FALLBACK_TRACK_POOL = [
  'monza', 'imola', 'silverstone-gp', 'spa-francorchamps', 'nurburgring-gp',
  'brands-hatch-indy', 'zandvoort', 'red-bull-ring', 'laguna-seca',
];

// --- event tuple builder -------------------------------------------------
// [type, reconTypeLabel, reconCarLabel, carId, carSource,
//  reconTrackLabel, trackId, trackSource, note?]
// type: 'time-attack' | 'quick-race' | 'race-weekend' |
//       'championship-round' | null (recon type unknown/conflicting)
function ev(t) {
  const [type, reconTypeLabel, reconCarLabel, carId, carSource,
    reconTrackLabel, trackId, trackSource, note = null] = t;
  return {
    type, reconTypeLabel,
    typeFallback: type === null ? 'quick-race' : null, // playable default, not recon
    reconCarLabel, carId, carSource, carFallback: carSource !== 'exact',
    reconTrackLabel, trackId, trackSource, trackFallback: trackSource !== 'exact',
    // Medal rules: races by position; Time Attack (and unknown-type
    // events, which may be TA) by score target — targets unknown -> null.
    raceMedalPositions: type === 'time-attack' || type === null ? null : RACE_MEDAL_POSITIONS,
    medalTargets: type === 'time-attack' || type === null ? { ...UNKNOWN_MEDAL_TARGETS } : null,
    laps: null, lapsNote: null, opponents: null, aiLevel: null,
    sessions: type === 'race-weekend'
      ? { practiceMin: null, qualifyingMin: null, skippable: true } : null,
    note,
  };
}

// Championship rounds: known opening calendar cells, then recon-Unknown
// rounds on flagged fallback venues. format: 'quick-race' | 'race-weekend'
// | null (unverified in recon).
function champRounds(count, format, reconCarLabel, carId, carSource, known, poolOffset, note = null) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const k = known[i];
    const base = ev(['championship-round', 'Championship round', reconCarLabel, carId, carSource,
      k ? k[0] : null,
      k ? k[1] : FALLBACK_TRACK_POOL[(poolOffset + i) % FALLBACK_TRACK_POOL.length],
      k ? k[2] : 'unknown-fallback',
      i === 0 ? note : null]);
    base.format = format;
    base.formatFallback = format === null ? 'quick-race' : null;
    if (format === 'race-weekend') {
      base.sessions = { practiceMin: null, qualifyingMin: null, skippable: true };
    }
    out.push(base);
  }
  return out;
}

function series(code, name, tier, kind, goal, unlock, events, extra = {}) {
  return {
    code, name, tier, kind,
    eventCount: events.length,
    medalQuota: kind === 'single' ? goal : null,       // {gold,silver,bronze} minimums
    pointsGoal: kind === 'championship' ? goal.points : null,
    pointsScaleId: kind === 'championship' ? goal.scale : null,
    requires: unlock.requires,          // verified codes, or null = unknown
    requiresAny: unlock.requiresAny,    // true = OR, false = AND, null = unknown
    unlockSource: unlock.source,        // 'verified' | 'reported' | 'unknown'
    fallbackRequires: unlock.fallback ?? null, // skeleton chain, not recon
    compositionNote: extra.compositionNote ?? null,
    events: events.map((e, i) => ({ id: `${code}-${i + 1}`, seriesCode: code, index: i + 1, ...e })),
  };
}

const verified = (requires, requiresAny = false) => ({ requires, requiresAny, source: 'verified' });
const unknownUnlock = (fallback) => ({ requires: null, requiresAny: null, source: 'unknown', fallback });

// Fallback car/track shorthand notes: Vallelunga/Magione (club circuits
// absent from roster) -> brands-hatch-indy; Mugello (absent) -> imola;
// Nürburgring Sprint/short/unknown layout and Silverstone National/
// International/unspecified -> same-venue GP layout, flagged 'fallback'.
export const CAREER_SERIES = [
  series('N1', 'Novice Series 1', 'Novice', 'single', { gold: 0, silver: 0, bronze: 3 },
    verified([]), [
      ev(['time-attack', 'Time Attack', 'Abarth 500 EsseEsse', 'abarth-500-assetto-corse', 'fallback', 'Vallelunga Club', 'brands-hatch-indy', 'fallback']),
      ev(['quick-race', 'Race', 'Abarth 500 EsseEsse', 'abarth-500-assetto-corse', 'fallback', 'Vallelunga Club', 'brands-hatch-indy', 'fallback']),
      ev(['time-attack', 'Time Attack', 'Alfa Romeo Giulietta QV', 'abarth-500-assetto-corse', 'fallback', 'Magione', 'brands-hatch-indy', 'fallback']),
      ev(['quick-race', 'Race', 'Alfa Romeo Giulietta QV', 'abarth-500-assetto-corse', 'fallback', 'Magione', 'brands-hatch-indy', 'fallback']),
      ev(['time-attack', 'Time Attack', 'BMW M3 E30 Step 1 / S1', 'bmw-m3-e30-drift', 'fallback', 'Magione', 'brands-hatch-indy', 'fallback']),
    ]),
  series('N2', 'Novice Series 2', 'Novice', 'single', { gold: 0, silver: 1, bronze: 2 },
    verified(['N1']), [
      ev(['time-attack', 'Time Attack', 'BMW Z4 E89', 'bmw-m3-e92', 'fallback', 'Nürburgring Sprint', 'nurburgring-gp', 'fallback']),
      ev(['quick-race', 'Race', 'BMW Z4 E89', 'bmw-m3-e92', 'fallback', 'Nürburgring Sprint', 'nurburgring-gp', 'fallback']),
      ev(['quick-race', 'Race', 'BMW M3 E30 Step 1 / S1', 'bmw-m3-e30-drift', 'fallback', 'Nürburgring Sprint', 'nurburgring-gp', 'fallback', 'One source says Sprint GT layout (recon conflict)']),
      ev(['quick-race', 'Race', 'BMW M3 E92', 'bmw-m3-e92', 'exact', 'Nürburgring Sprint', 'nurburgring-gp', 'fallback']),
      ev(['quick-race', 'Race', 'BMW 1M (BMW Challenge 1M)', 'bmw-m3-e92', 'fallback', 'Nürburgring - exact layout unverified', 'nurburgring-gp', 'fallback']),
      ev(['time-attack', 'Time Attack', 'BMW Z4 GT3', 'bmw-z4-gt3', 'exact', 'Nürburgring GP', 'nurburgring-gp', 'exact']),
    ]),
  series('N3', 'Novice Series 3', 'Novice', 'single', { gold: 0, silver: 1, bronze: 2 },
    verified(['N2']), [
      ev(['time-attack', 'Time Attack', 'KTM X-Bow R', 'ktm-x-bow-r', 'exact', 'Imola', 'imola', 'exact']),
      ev(['quick-race', 'Race', 'KTM X-Bow R', 'ktm-x-bow-r', 'exact', 'Imola', 'imola', 'exact']),
      ev(['quick-race', 'Race', 'KTM X-Bow R', 'ktm-x-bow-r', 'exact', 'Vallelunga', 'brands-hatch-indy', 'fallback', 'Layout wording unverified']),
      ev(['quick-race', 'Race', 'KTM X-Bow R', 'ktm-x-bow-r', 'exact', 'Nürburgring Sprint / Short', 'nurburgring-gp', 'fallback']),
      ev(['quick-race', 'Race', 'KTM X-Bow R', 'ktm-x-bow-r', 'exact', 'Imola', 'imola', 'exact', 'Ultra-light Race']),
    ]),
  series('N4', 'Novice Series 4', 'Novice', 'single', { gold: 0, silver: 1, bronze: 3 },
    verified(['N3']), [
      ev(['time-attack', 'Time Attack', 'Lotus Elise SC', 'lotus-elise-sc', 'exact', 'Silverstone National', 'silverstone-gp', 'fallback']),
      ev([null, 'Race or Time Attack - CONFLICT', 'Lotus Exige 240R S3', 'lotus-elise-sc', 'fallback', 'Silverstone National', 'silverstone-gp', 'fallback', 'Type conflict in recon (race vs Time Attack); type null, fallback quick-race']),
      ev(['quick-race', 'Race', 'Lotus Evora S S2', 'lotus-elise-sc', 'fallback', 'Silverstone International', 'silverstone-gp', 'fallback']),
      ev(['time-attack', 'Time Attack', 'Lotus Exige S', 'lotus-elise-sc', 'fallback', 'Silverstone - likely GP, exact layout unverified', 'silverstone-gp', 'fallback']),
      ev(['quick-race', 'Race', 'Lotus Exige S', 'lotus-elise-sc', 'fallback', 'Silverstone - likely GP, exact layout unverified', 'silverstone-gp', 'fallback']),
      { ...ev(['quick-race', 'Race', 'Lotus 2-11', 'lotus-elise-sc', 'fallback', 'Magione', 'brands-hatch-indy', 'fallback']),
        lapsNote: 'One source says 6 laps; laps left null (unverified)' },
      ev(['time-attack', 'Time Attack', 'Lotus Evora GTC', 'lotus-elise-sc', 'fallback', 'Imola', 'imola', 'exact']),
    ]),
  series('I1', 'Intermediate Series 1', 'Intermediate', 'single', { gold: 0, silver: 1, bronze: 2 },
    unknownUnlock(['N4']), [
      ev(['quick-race', 'Race', 'McLaren MP4-12C', 'mclaren-mp4-12c-gt3', 'fallback', 'Vallelunga', 'brands-hatch-indy', 'fallback']),
      ev(['quick-race', 'Race', 'McLaren MP4-12C', 'mclaren-mp4-12c-gt3', 'fallback', 'Mugello', 'imola', 'fallback']),
      ev(['quick-race', 'Race', 'McLaren MP4-12C', 'mclaren-mp4-12c-gt3', 'fallback', 'Nürburgring GP (GT)', 'nurburgring-gp', 'exact']),
      ev(['quick-race', 'Race', 'McLaren MP4-12C', 'mclaren-mp4-12c-gt3', 'fallback', 'Silverstone GP', 'silverstone-gp', 'exact']),
      ev(['quick-race', 'Race', 'McLaren MP4-12C', 'mclaren-mp4-12c-gt3', 'fallback', 'Monza', 'monza', 'exact']),
    ]),
  series('I2', 'Intermediate Series 2', 'Intermediate', 'single', { gold: 0, silver: 1, bronze: 2 },
    unknownUnlock(['I1']), [
      ev(['quick-race', 'Race', 'Mercedes-Benz SLS AMG', 'mercedes-benz-sls-amg-gt3', 'fallback', 'Nürburgring GP', 'nurburgring-gp', 'exact']),
      ev(['quick-race', 'Race', 'Mercedes-Benz SLS AMG', 'mercedes-benz-sls-amg-gt3', 'fallback', 'Imola', 'imola', 'exact']),
      ev(['quick-race', 'Race', 'Mercedes-Benz SLS AMG', 'mercedes-benz-sls-amg-gt3', 'fallback', 'Silverstone GP', 'silverstone-gp', 'exact']),
      ev(['quick-race', 'Race', 'Mercedes-Benz SLS AMG', 'mercedes-benz-sls-amg-gt3', 'fallback', 'Spa-Francorchamps', 'spa-francorchamps', 'exact']),
      ev(['quick-race', 'Race', 'Mercedes-Benz SLS AMG', 'mercedes-benz-sls-amg-gt3', 'fallback', 'Monza', 'monza', 'exact']),
    ]),
  series('I3', 'Intermediate Series 3', 'Intermediate', 'single', { gold: 0, silver: 2, bronze: 2 },
    verified(['I1', 'I2']), [
      ev(['time-attack', 'Time Attack', 'Ferrari 458 Italia', 'ferrari-458-italia', 'exact', 'Imola', 'imola', 'exact']),
      ev(['quick-race', 'Race', 'Ferrari 458 Italia', 'ferrari-458-italia', 'exact', 'Monza', 'monza', 'exact']),
      ev(['quick-race', 'Race', 'Ferrari 458 Italia', 'ferrari-458-italia', 'exact', 'Spa-Francorchamps', 'spa-francorchamps', 'exact']),
      ev(['quick-race', 'Race', 'Ferrari 458 Italia', 'ferrari-458-italia', 'exact', 'Mugello', 'imola', 'fallback']),
    ]),
  series('T1', 'Lotus Lightweight Trofeo', 'Trofeo', 'championship', { points: 15, scale: '10' },
    verified(['I1', 'I2'], true),
    champRounds(4, 'quick-race', 'Lotus 2-11', 'lotus-elise-sc', 'fallback', [
      ['Magione', 'brands-hatch-indy', 'fallback'], ['Monza', 'monza', 'exact'],
      ['Imola', 'imola', 'exact'], ['Mugello', 'imola', 'fallback'],
    ], 0, 'Win = 10 pts; one playthrough 2 golds + 2 silvers = 36 pts')),
  series('T2', 'Ferrari 458 Trofeo', 'Trofeo', 'championship', { points: 15, scale: '10' },
    unknownUnlock(['T1']),
    champRounds(6, 'quick-race', 'Ferrari 458 Italia Stage 3', 'ferrari-458-italia', 'fallback', [
      ['Monza', 'monza', 'exact'], ['Mugello', 'imola', 'fallback'],
      ['Silverstone', 'silverstone-gp', 'fallback'],
    ], 1, 'Win = 10 pts; rounds 4-6 tracks unverified')),
  series('T3', 'Formula Abarth Trofeo', 'Trofeo', 'championship', { points: 40, scale: '25' },
    unknownUnlock(['T2']),
    champRounds(8, 'quick-race', 'Tatuus FA01 / Formula Abarth', 'ferrari-sf15-t', 'fallback', [
      ['Magione', 'brands-hatch-indy', 'fallback'], ['Vallelunga', 'brands-hatch-indy', 'fallback'],
      ['Mugello', 'imola', 'fallback'], ['Nürburgring GP', 'nurburgring-gp', 'exact'],
    ], 2, 'Win = 25 pts; rounds 5-8 tracks unverified')),
  series('T4', 'Ferrari 599XX Evo Trofeo', 'Trofeo', 'championship', { points: 36, scale: '10' },
    unknownUnlock(['T3']),
    champRounds(8, 'quick-race', 'Ferrari 599XX Evo', 'ferrari-458-italia', 'fallback', [
      ['Magione', 'brands-hatch-indy', 'fallback'], ['Vallelunga', 'brands-hatch-indy', 'fallback'],
      ['Mugello', 'imola', 'fallback'], ['Nürburgring GP', 'nurburgring-gp', 'exact'],
    ], 3, 'Win = 10 pts; rounds 5-8 tracks unverified')),
  series('AT1', 'Ferrari 458 Trofeo Advanced', 'Trofeo Advanced', 'championship', { points: 30, scale: '10' },
    unknownUnlock(['T4']),
    champRounds(6, 'quick-race', 'Ferrari 458 Italia Stage 3 (inferred)', 'ferrari-458-italia', 'fallback', [
      ['Monza', 'monza', 'exact'], ['Mugello', 'imola', 'fallback'],
      ['Silverstone GP', 'silverstone-gp', 'exact'],
    ], 4, 'Win = 10 pts; car inferred from T2 naming; rounds 4-6 tracks unverified')),
  series('AT2', 'Formula Abarth Trofeo Advanced', 'Trofeo Advanced', 'championship', { points: 60, scale: '25' },
    unknownUnlock(['AT1']),
    champRounds(8, 'race-weekend', 'Tatuus FA01 / Formula Abarth', 'ferrari-sf15-t', 'fallback', [],
      5, 'Win = 25 pts; first Race Weekend series, sessions skippable; calendar unverified')),
  series('AT3', 'Ferrari 599XX Evo Advanced Trofeo', 'Trofeo Advanced', 'championship', { points: 45, scale: '10' },
    unknownUnlock(['AT2']),
    champRounds(8, null, 'Ferrari 599XX Evo', 'ferrari-458-italia', 'fallback', [],
      6, 'Win = 10 pts; format and calendar unverified')),
  series('H1', 'Hypercars', 'Hypercars', 'single', { gold: 0, silver: 2, bronze: 3 },
    verified(['T1', 'T3']), [
      ev([null, 'Unknown (series = 1 Time Attack + 6 races)', 'Ferrari F40 S3', 'ferrari-458-italia', 'fallback', null, 'monza', 'unknown-fallback']),
      ev([null, 'Unknown (series = 1 Time Attack + 6 races)', null, 'ferrari-458-italia', 'unknown-fallback', null, 'spa-francorchamps', 'unknown-fallback']),
      ev([null, 'Unknown (series = 1 Time Attack + 6 races)', 'Ferrari 599XX Evo', 'ferrari-458-italia', 'fallback', null, 'silverstone-gp', 'unknown-fallback']),
      ev([null, 'Unknown (series = 1 Time Attack + 6 races)', 'Pagani Zonda R', 'ferrari-458-italia', 'fallback', null, 'imola', 'unknown-fallback']),
      ev([null, 'Unknown (series = 1 Time Attack + 6 races)', null, 'ferrari-458-italia', 'unknown-fallback', null, 'nurburgring-gp', 'unknown-fallback']),
      ev([null, 'Unknown (series = 1 Time Attack + 6 races)', 'Pagani Huayra', 'ferrari-458-italia', 'fallback', null, 'zandvoort', 'unknown-fallback']),
      ev([null, 'Unknown (series = 1 Time Attack + 6 races)', 'Ferrari LaFerrari', 'ferrari-458-italia', 'fallback', null, 'red-bull-ring', 'unknown-fallback']),
    ], { compositionNote: '1 Time Attack + 6 races; which event is the Time Attack is unverified, so every type is null' }),
  series('GT1', 'GT Advanced Series', 'GT', 'single', { gold: 0, silver: 2, bronze: 3 },
    { requires: null, requiresAny: null, source: 'reported', fallback: ['H1'] }, [
      ev(['quick-race', 'Quick Race', 'BMW Z4 GT3', 'bmw-z4-gt3', 'exact', null, 'monza', 'unknown-fallback']),
      ev(['quick-race', 'Quick Race', 'BMW Z4 GT3', 'bmw-z4-gt3', 'exact', null, 'imola', 'unknown-fallback']),
      ev(['quick-race', 'Quick Race', null, 'bmw-z4-gt3', 'unknown-fallback', null, 'silverstone-gp', 'unknown-fallback', 'Car unverified; a pattern guess was considered and rejected in recon']),
      ev(['quick-race', 'Quick Race', 'McLaren MP4-12C GT3', 'mclaren-mp4-12c-gt3', 'exact', null, 'spa-francorchamps', 'unknown-fallback']),
      ev(['quick-race', 'Quick Race', 'Mercedes-Benz SLS GT3', 'mercedes-benz-sls-amg-gt3', 'exact', null, 'nurburgring-gp', 'unknown-fallback']),
      ev(['quick-race', 'Quick Race', 'Mercedes-Benz SLS GT3', 'mercedes-benz-sls-amg-gt3', 'exact', null, 'zandvoort', 'unknown-fallback']),
      ev(['quick-race', 'Quick Race', 'Scuderia Glickenhaus P4/5 Competizione', 'mclaren-mp4-12c-gt3', 'fallback', null, 'red-bull-ring', 'unknown-fallback']),
    ], { compositionNote: 'H1 completion reportedly reaches GT1 unlock requirements; exact prerequisite set unisolated' }),
  // GT / GT Extreme championships: 10 series x 7 rounds, goal 60, win 10
  // (six wins). Calendars/order unverified for all 70 rounds; format
  // unverified (GT) / long race (GT Extreme, approx. 30 laps reported
  // for GT2X only — laps stay null).
  ...[
    ['GT2', 'GT Series - BMW Z4 GT3', 'GT', 'BMW Z4 GT3', 'bmw-z4-gt3', 'exact', null, ['GT1']],
    ['GT2X', 'GT Extreme - BMW Z4 GT3', 'GT Extreme', 'BMW Z4 GT3', 'bmw-z4-gt3', 'exact', 'extreme', ['GT2']],
    ['GT3', 'GT Series - McLaren MP4-12C GT3', 'GT', 'McLaren MP4-12C GT3', 'mclaren-mp4-12c-gt3', 'exact', null, ['GT2X']],
    ['GT3X', 'GT Extreme - McLaren MP4-12C GT3', 'GT Extreme', 'McLaren MP4-12C GT3', 'mclaren-mp4-12c-gt3', 'exact', 'extreme', ['GT3']],
    ['GT4', 'GT Series - Mercedes SLS AMG GT3', 'GT', 'Mercedes-Benz SLS AMG GT3', 'mercedes-benz-sls-amg-gt3', 'exact', null, ['GT3X']],
    ['GT4X', 'GT Extreme - Mercedes SLS AMG GT3', 'GT Extreme', 'Mercedes-Benz SLS AMG GT3', 'mercedes-benz-sls-amg-gt3', 'exact', 'extreme', ['GT4']],
    ['GT5', 'GT Series - BMW M3 GT2', 'GT', 'BMW M3 GT2', 'bmw-z4-gt3', 'fallback', null, ['GT4X']],
    ['GT5X', 'GT Extreme - BMW M3 GT2', 'GT Extreme', 'BMW M3 GT2', 'bmw-z4-gt3', 'fallback', 'extreme', ['GT5']],
    ['GT6', 'GT Series - Ferrari 458 GT2', 'GT', 'Ferrari 458 GT2', 'ferrari-458-italia', 'fallback', null, ['GT5X']],
    ['GT6X', 'GT Extreme - Ferrari 458 GT2', 'GT Extreme', 'Ferrari 458 GT2', 'ferrari-458-italia', 'fallback', 'extreme', ['GT6']],
  ].map(([code, name, tier, reconCar, carId, carSource, extreme, fallback], i) => {
    const rounds = champRounds(7, null, reconCar, carId, carSource, [], i,
      extreme ? 'Win = 10 pts; Extreme long race; calendar/order unverified'
        : 'Win = 10 pts; 6 wins = 60-pt goal; format/calendar/order unverified');
    if (code === 'GT2X') rounds.forEach((r) => { r.lapsNote = 'Approx. 30 laps reported for GT2X; per-round laps left null'; });
    if (code === 'GT5X' || code === 'GT6X') rounds[0].note += '; described as slightly longer than other Extreme series';
    return series(code, name, tier, 'championship', { points: 60, scale: '10' },
      unknownUnlock(fallback), rounds);
  }),
  series('F1', 'Formula', 'Formula', 'single', { gold: 1, silver: 2, bronze: 3 },
    unknownUnlock(['GT6X']),
    Array.from({ length: 6 }, (_, i) => ev([null,
      'Unknown (series = 2 Time Attack + 2 Quick Race + 2 Race Weekend)', null,
      'ferrari-sf15-t', 'unknown-fallback', null,
      FALLBACK_TRACK_POOL[i % FALLBACK_TRACK_POOL.length], 'unknown-fallback',
      'Car/track/type order unverified; quota demands a medal in every event'])),
    { compositionNote: '2 Time Attack + 2 Quick Race + 2 Race Weekend; per-event order unverified, so every type is null. Unlockable before career end if prerequisites met (prerequisites unknown)' }),
];

CAREER_SERIES.forEach((s, i) => { s.order = i + 1; });
export const CAREER_EVENTS = CAREER_SERIES.flatMap((s) => s.events);
export const SINGLE_EVENTS = CAREER_EVENTS.filter(
  (e) => CAREER_SERIES.find((s) => s.code === e.seriesCode).kind === 'single');

// --- pure helpers ---------------------------------------------------------
// Progress shape (caller-owned, e.g. localStorage):
//   { medals: {eventId: 'gold'|'silver'|'bronze'},
//     championshipPoints: {seriesCode: number},
//     completedSeries: [seriesCode] }   // optional explicit completions

export const formatTarget = (v) => (v === null || v === undefined ? '--' : String(v));
export const seriesByCode = (code) => CAREER_SERIES.find((s) => s.code === code);
export const eventById = (id) => CAREER_EVENTS.find((e) => e.id === id);
const asSeries = (s) => (typeof s === 'string' ? seriesByCode(s) : s);

export function medalForRacePosition(position) {
  if (position === 1) return 'gold';
  if (position === 2) return 'silver';
  if (position === 3) return 'bronze';
  return null;
}

// Returns a medal only if the event has known score targets; career TA
// targets are all null, so this returns null (unknown, display '--'),
// which must not be read as "no medal earned".
export function medalForTimeAttackScore(event, score) {
  const t = event?.medalTargets;
  if (!t || t.gold === null || t.silver === null || t.bronze === null) return null;
  if (score >= t.gold) return 'gold';
  if (score >= t.silver) return 'silver';
  if (score >= t.bronze) return 'bronze';
  return null;
}

export function medalCounts(seriesOrCode, progress = {}) {
  const s = asSeries(seriesOrCode);
  const counts = { gold: 0, silver: 0, bronze: 0 };
  for (const e of s.events) {
    const m = progress.medals?.[e.id];
    if (m && m in counts) counts[m] += 1;
  }
  return counts;
}

// Quota check. Default cumulative-or-better (skeleton assumption, gap C7):
// golds count toward silver/bronze minimums, silvers toward bronze.
// {strict:true} requires exact-medal counts to meet each minimum.
export function quotaProgress(seriesOrCode, progress = {}, { strict = false } = {}) {
  const s = asSeries(seriesOrCode);
  const counts = medalCounts(s, progress);
  const have = strict ? counts : {
    gold: counts.gold,
    silver: counts.gold + counts.silver,
    bronze: counts.gold + counts.silver + counts.bronze,
  };
  const quota = s.medalQuota;
  return {
    counts, have, quota,
    met: !!quota && have.gold >= quota.gold && have.silver >= quota.silver
      && have.bronze >= quota.bronze,
  };
}

export function isSeriesComplete(seriesOrCode, progress = {}, options = {}) {
  const s = asSeries(seriesOrCode);
  if (!s) return false;
  if ((progress.completedSeries ?? []).includes(s.code)) return true;
  if (s.kind === 'single') return quotaProgress(s, progress, options).met;
  return (progress.championshipPoints?.[s.code] ?? 0) >= s.pointsGoal;
}

export const completedSeriesCodes = (progress = {}, options = {}) =>
  CAREER_SERIES.filter((s) => isSeriesComplete(s, progress, options)).map((s) => s.code);

// Unlock check. `completed` may be an array of codes or a progress object.
// Verified requires are always honoured; unknown prerequisites fall back
// to the labelled skeleton chain unless {useFallbackUnlocks:false}, in
// which case such series stay locked (their true gate is unknown).
export function isSeriesUnlocked(seriesOrCode, completed = [], { useFallbackUnlocks = true } = {}) {
  const s = asSeries(seriesOrCode);
  if (!s) return false;
  const done = new Set(Array.isArray(completed) ? completed : completedSeriesCodes(completed));
  if (s.requires !== null) {
    if (s.requires.length === 0) return true;
    return s.requiresAny
      ? s.requires.some((c) => done.has(c))
      : s.requires.every((c) => done.has(c));
  }
  if (!useFallbackUnlocks || !s.fallbackRequires) return false;
  return s.fallbackRequires.every((c) => done.has(c));
}

export const unlockedSeriesCodes = (completed = [], options = {}) =>
  CAREER_SERIES.filter((s) => isSeriesUnlocked(s, completed, options)).map((s) => s.code);

// First unlocked, incomplete series in list order (career-home CONTINUE).
export function nextSeries(progress = {}, options = {}) {
  const done = completedSeriesCodes(progress, options);
  return CAREER_SERIES.find((s) => !done.includes(s.code)
    && isSeriesUnlocked(s, done, options)) ?? null;
}

// Championship points for a finishing position: verified values only,
// null for unknown positions on the scale (display '--').
export function pointsForPosition(seriesOrScaleId, position) {
  const scaleId = typeof seriesOrScaleId === 'string' && POINTS_TABLES[seriesOrScaleId]
    ? seriesOrScaleId : asSeries(seriesOrScaleId)?.pointsScaleId;
  return POINTS_TABLES[scaleId]?.byPosition[position] ?? null;
}

// Award one round. results: [{driver, position}]. Positions whose points
// are unknown add nothing and are reported in unknownPositions — points
// are never invented to fill a standings table.
export function awardChampionshipPoints(entries, results, seriesOrScaleId) {
  const byDriver = new Map(entries.map((e) => [e.driver, { ...e }]));
  const unknownPositions = [];
  for (const { driver, position } of results) {
    const pts = pointsForPosition(seriesOrScaleId, position);
    if (pts === null) unknownPositions.push({ driver, position });
    const row = byDriver.get(driver) ?? { driver, points: 0 };
    row.points = (row.points ?? 0) + (pts ?? 0);
    byDriver.set(driver, row);
  }
  return { entries: [...byDriver.values()], unknownPositions };
}

export function championshipStandings(entries) {
  const sorted = [...entries].sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
  const leader = sorted[0]?.points ?? 0;
  return sorted.map((e, i) => ({
    ...e, rank: i + 1, gapToLeader: leader - (e.points ?? 0),
  }));
}

export function totalMedals(progress = {}) {
  const counts = { gold: 0, silver: 0, bronze: 0 };
  for (const e of SINGLE_EVENTS) {
    const m = progress.medals?.[e.id];
    if (m && m in counts) counts[m] += 1;
  }
  return counts;
}

export const isProDriver = (progress = {}) =>
  SINGLE_EVENTS.every((e) => progress.medals?.[e.id] === 'gold');

export function careerCompletion(progress = {}, options = {}) {
  const completed = completedSeriesCodes(progress, options);
  return {
    completedSeries: completed,
    completedCount: completed.length,
    totalSeries: CAREER_SERIES.length,
    // Skeleton formula (recon % COMPLETED formula unknown, gap C7).
    percent: Math.round((completed.length / CAREER_SERIES.length) * 100),
    totalMedals: totalMedals(progress),
    proDriver: isProDriver(progress),
  };
}

// Coverage summary + structural validation against caller-supplied id
// lists (defaults: the ids read from cars.js/tracks.js above).
export function careerDataSummary() {
  const by = (fn) => CAREER_EVENTS.reduce((n, e) => n + (fn(e) ? 1 : 0), 0);
  return {
    series: CAREER_SERIES.length,
    events: CAREER_EVENTS.length,
    singleEvents: SINGLE_EVENTS.length,
    championshipRounds: CAREER_EVENTS.length - SINGLE_EVENTS.length,
    exactCar: by((e) => e.carSource === 'exact'),
    fallbackCar: by((e) => e.carSource === 'fallback'),
    unknownCar: by((e) => e.carSource === 'unknown-fallback'),
    exactTrack: by((e) => e.trackSource === 'exact'),
    fallbackTrack: by((e) => e.trackSource === 'fallback'),
    unknownTrack: by((e) => e.trackSource === 'unknown-fallback'),
    exactCarAndTrack: by((e) => e.carSource === 'exact' && e.trackSource === 'exact'),
    unknownType: by((e) => e.type === null),
    timeAttackNullTargets: by((e) => e.medalTargets !== null),
    verifiedUnlockSeries: CAREER_SERIES.filter((s) => s.unlockSource === 'verified').length,
    fallbackUnlockSeries: CAREER_SERIES.filter((s) => s.requires === null).length,
  };
}

export function validateCareerData(carIds = EXISTING_CAR_IDS, trackIds = EXISTING_TRACK_IDS) {
  const errors = [];
  const cars = new Set(carIds); const tracks = new Set(trackIds);
  if (CAREER_SERIES.length !== CAREER_META.seriesCount) errors.push('series count');
  if (CAREER_EVENTS.length !== CAREER_META.eventCount) errors.push('event count');
  if (SINGLE_EVENTS.length !== CAREER_META.singleEventCount) errors.push('single event count');
  const ids = new Set();
  for (const s of CAREER_SERIES) {
    if (s.eventCount !== s.events.length) errors.push(`${s.code} eventCount`);
    if (s.kind === 'single' && !s.medalQuota) errors.push(`${s.code} missing medalQuota`);
    if (s.kind === 'championship' && !(s.pointsGoal > 0)) errors.push(`${s.code} missing pointsGoal`);
    for (const e of s.events) {
      if (ids.has(e.id)) errors.push(`duplicate event id ${e.id}`);
      ids.add(e.id);
      if (!cars.has(e.carId)) errors.push(`${e.id} carId not in roster: ${e.carId}`);
      if (!tracks.has(e.trackId)) errors.push(`${e.id} trackId not in roster: ${e.trackId}`);
      if (e.carFallback !== (e.carSource !== 'exact')) errors.push(`${e.id} carFallback flag`);
      if (e.trackFallback !== (e.trackSource !== 'exact')) errors.push(`${e.id} trackFallback flag`);
      if (e.medalTargets && Object.values(e.medalTargets).some(
        (v) => v !== null && v !== '--')) errors.push(`${e.id} invented medal target`);
    }
  }
  return { ok: errors.length === 0, errors };
}
