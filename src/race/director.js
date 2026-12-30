// race/director.js — session/race direction: countdown, laps, checkpoints,
// standings, gaps, wrong-way and cut detection, finish classification.
// Pure logic, node-testable: must NOT import three (CONTRACT.md).
//
//   new RaceDirector(config, track, entries)
//     config  { mode:'race'|'practice'|'timetrial'|'quali', laps, opponents,
//               qualiMinutes (default 5), countdownSec (race; default = AC lights sequence), ... }
//               aliases accepted: quickRace, hotlap/timeTrial, qualifying.
//     track   built track { sampleSurface(x,z)->{progress,lateral,surface},
//               checkpoints:[progress...], lengthM, width? }
//               progress is 0..1 around the lap, 0 = start/finish line.
//     entries [{ id, name, isPlayer, carId, color }]  (grid order)
//
//   director.update(dt, states)   states aligned with entries:
//               { x, z, speedKmh, progress?, lateral?, surface? }
//               Missing progress/lateral are sampled from the track.
//               Returns standings. dt is seconds (clamped to 0.25).
//   director.phase          'countdown' | 'running' | 'finished'
//   director.countdownSec   integer ceil(total)..0 during countdown, else 0
//   director.startLights    { lit, total, state } dark housing 1.2 s, then
//                           5 reds at 1.0 s intervals, random hold 0.2-3.0 s,
//                           all out together = GO (no green, vanilla AC).
//                           Explicit countdownSec instead fixes the total
//                           (reds fill evenly, hold capped inside it).
//                           state: 'ready'|'red'|'hold'|'out'|'off'.
//                           For every transition use dt < min(interval, hold).
//   countdownTotalSec, countdownElapsedSec, startHoldSec are seconds.
//   goAtMs and event atMs use the countdown clock, not race time.
//                           config: startHoldSec (fixed), holdMinSec/
//                           holdMaxSec, randomHold:false, seed/rng,
//                           startRule:'driveThrough'(default)|'locked'|
//                           'time5'|'teleport', penalties:'casual'(default)
//                           |'strict'|'off', raceOverTimeSec (default 180),
//                           qualiOvertimePct (default 120), pitSpeedKmh (80).
//   director.flag           session flag: 'green'|'yellow'|'chequered'|null
//   director.sessionBestLapMs / sessionBestIndex   fastest valid lap
//   director.classification final-order rows (= standings once finished;
//                           time penalties applied, DSQ last, DNF/status)
//   director.raceTimeMs     session clock (runs only in 'running')
//   director.timeRemainingMs  quali only, else null
//   director.standings      [{ index,id,name,isPlayer,carId,color,position,
//               lap,totalLaps,bestLapMs,lastLapMs,currentLapMs,deltaMs,
//               sector,gapSec,finished,finishTimeMs,invalidLap,penalty,
//               wrongWay,totalProgress }]
//   director.lapInfo(i)     per-entry detail (i defaults to the player):
//               { index,name,isPlayer,lap,totalLaps,currentLapMs,lastLapMs,
//                 bestLapMs,deltaMs,sector,sectorCount,position,gapSec,
//                 finished,finishTimeMs,invalidLap,penalty,penaltySec,
//                 wrongWay,progress,totalProgress,lateral,surface,speedKmh,
//                 completedLaps }   times/gap are null until known.
//   director.onEvent        assignable callback; receives
//               {type:'countdown',seconds} {type:'go',atMs} {type:'lap',index,lap,
//               lapTimeMs,bestLapMs,invalid} {type:'sector',index,sector,
//               sectorTimeMs} {type:'invalid',index,reason,lap}
//               {type:'penalty',index,seconds,reason}
//               {type:'wrongWay',index,wrongWay}
//               {type:'finish',index,position,finishTimeMs}
//               {type:'sessionEnd',mode,standings}
//               {type:'lights',lit,total,state,atMs} {type:'jumpStart',index}
//               {type:'flag',flag,sector,index?} {type:'finalLap',index}
//               {type:'chequered',index} {type:'fastestLap',index,lapTimeMs}
//               {type:'penaltyCleared',index} {type:'disqualified',index,reason}
//               {type:'qualiOvertime',deadlineMs}
//
// Modes:
//   race      start-lights countdown, config.laps laps (default 3). Session ends
//             when the player finishes or every AI has finished; unfinished
//             cars are classified by total progress at that moment.
//   practice  no countdown, no finish, free laps; leaderboard by best lap.
//   timetrial no countdown; best lap is the point. Finishes after
//             config.laps counted laps if laps > 0, else runs open-ended.
//   quali     no countdown; timed session (config.qualiMinutes, default 5),
//             best valid lap decides the order; ends when the clock expires.
//   drift     solo, no lights (explicit countdownSec honoured). Clock
//             config.driftTimeSec/timeLimitSec (default 60; 0 = open).
//             Ends at clock 0 once no chain is alive, at config.laps cap,
//             on scorer finish, or target if finishOnTarget. Score/chain/
//             combo/level from config.scorer (see below) or the built-in
//             FITTED fallback scorer (recon modes/drift-scoring-deep).
//   timeattack solo, no lights. 3 gates/lap (S/F + config.gates, default
//             thirds — track checkpoints are NOT used). Lap 1 calibrates;
//             later gates pay points+time for sector improvement (fallback
//             formula FITTED to recon anchors). Ends at clock 0 / lap cap /
//             scorer finish. NOTE: no longer aliased to timetrial.
//   drag      countdown = staging + tree (config.tree 'pro' 0.400 s all
//             ambers | 'sportsman' 0.500 s steps; random stage hold).
//             Movement before green = false start / red light (foul).
//             config.dragDistanceM (default 402.336 = 1/4 mi), RT/ET/
//             trap/splits, heads-up winner = lowest RT+ET (dialInMs
//             optional bracket). config.bestOf/rounds: series wins are
//             tracked; director.nextRound() re-arms after a round.
//   career / special (config.mode or config.career/config.special object):
//             passthrough wrapper — underlying session is event.type/mode
//             (default race); career/special/eventConfig/targets are kept
//             verbatim-ish and echoed in lapInfo/modeState/sessionEnd,
//             with medal (gold/silver/bronze) + championshipPoints derived.
//             Nested per-mode config config.drift/timeattack/drag{...} and
//             config.modeConfig{...} supply defaults; flat config wins.
//
// Scoring hookup (defensive): pass a race/modes.js scorer
// (createModeScorer(mode, cfg)) or any object via config.scorer |
// modeScorer | scoring |
// scorekeeper (object, or factory fn(config)->object; config.createScorer
// also a factory). A scorer may implement update(dt, ctx) returning a
// snapshot {score|points, chain|bonus, combo, level, timeRemainingMs|Sec,
// addTimeSec|bonusTimeSec, finished|done, winnerIndex, entries:[{index,
// score,...}], events:[{type,...}]}, and/or snapshot()/getState()/state,
// start(ctx), handleEvent(ev) (director events are forwarded), reset().
// modes.js scorers are fed a flat player state {slipDeg, speedKmh,
// progress, offTrack, wheelsOff, impactKmh, lanes:{player,opponent}},
// their returned events + snapshot() are merged, and a DragScorer's tree
// is synced to the director countdown (treeStart greenInSec). TA scorers
// are only fed after the first line crossing (calibration starts there).
// Scorer events are re-emitted via onEvent with source:'scorer' (unless
// scorer.onEvent was already set — then the game subscribed directly).
// A scorer
// that throws is disabled and the fallback flow takes over — it can never
// kill the session. config.onScore(snapshot) is called per tick, guarded.
// director.modeState / .score / .medal / .targets / .tree / .winnerIndex /
// .modeWarnings expose the mode layer; standings/lapInfo rows carry
// score/points/chain/combo/level + drag fields. New events: 'bank',
// 'chainVoid', 'levelUp', 'checkpoint' (TA gate), 'timeAttackCalibrated',
// 'tree', 'staged', 'falseStart', 'dragLaunch', 'dragFinish', 'dragResult'.
//
// Lap counting: progress is unwrapped per entry (totalProgress =
// lapsOffset + progress). Cars gridded behind the line (progress > 0.5)
// start at offset -1, so crossing the line begins lap 1; a lap is only
// counted (and timed) once a full lap from the line is completed, so
// out-laps from the pits / mid-track spawns never pollute best laps.
// A lap whose checkpoints were skipped (progress jump / cut across the
// infield) is not counted at the line: the car must do the lap again.
// Cutting (off-track surface / beyond track edge at speed while gaining,
// or a progress jump) invalidates the current lap. In a race it also
// raises a 5 s slowdown (lapInfo.penalty text / slowdownSec; cleared early
// by slowing right down — the give-back) and a track-limits warning;
// every 4th warning (3rd in strict) raises a drive-through that must
// actually be SERVED (full pit-lane traversal, entry to exit, no stop);
// repeat offences escalate DT -> stop-go 10 s -> stop-go 20 s. Practice/
// quali/TT: lap invalid only, as AC. Movement >0.5 m before lights-out is
// a jump start (penalty per startRule; driveThrough = pending DT, below).
// Sustained wrong-way (>100 m and >5 s in a race) is a black flag / DSQ.
// Quali: at the clock, cars on a flying lap get 120% of the session-best
// lap to finish it. Race: leader's finish starts the overtime window;
// classification then applies time penalties, DSQ last.
//
// Pits (recon hud/flags-penalties-pit-ers-deep §3, minimap-flags §5):
// inPit is geometric — signed metres from the line (ds) inside the pit
// window AND lateral inside the pit-side band — OR surface==='pit' from
// the track sampler, whichever fires; hysteresis stops edge flicker.
// Defaults mirror world/track.js (ds -150..+120, band halfWidth+1.5..
// +8.5 on pitSide, box at ds +20); track.pit / track.pitBox / config.pit
// override, and sparse track data degrades to those defaults. While
// inPit, lapInfo.pitLimiter is true (AC forces 80 km/h; the GAME must
// cap throttle/brake — the director only flags + penalises speeding).
// Stopping in the box runs the service state machine (requestPitStop /
// state.pitPlan; default auto-service = tyre change, config
// pitAutoService:false to disable): pitHold while servicing / serving a
// stop-go, pitRelease when done, service applied via the
// pitServiceComplete event (game owns fuel/tyres/damage state).
// Pending DT/SG penalties: serve within config.penaltyServeLaps (3)
// laps; an unserved DT escalates to a 10 s stop-go, an unserved stop-go
// (or any penalty still pending at the finish) converts to time
// (DT +20 s, SG +(hold+20) s) on the classification. Events:
// {type:'pitEnter'|'pitExit'|'pitBoxEnter'|'pitServiceStart'|
//  'pitServiceComplete'|'pitRelease'|'pitStopAborted'|'pitLimiter'}
// {type:'penaltyServed'|'penaltyEscalated'|'penaltyConverted'}.

import { LapTimer } from './timing.js';

const EPS = 1e-9; // seconds, for accumulated countdown subtraction
const PENALTY_SEC = 5;
const DEFAULT_LENGTH_M = 4000;

function finite(v, fallback = null) {
  // Number(null) === 0 would turn "no value" into a real zero: timer
  // delta/pacing nulls became fake 0 (delta stuck at ±0.000, pacing
  // "even"), and config defaults (startLights etc.) never applied.
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function frac(v) { return ((v % 1) + 1) % 1; }

export const DIRECTOR_MODES = Object.freeze([
  'practice', 'timetrial', 'race', 'quali', 'drift', 'timeattack', 'drag',
]);

export function normalizeMode(mode) {
  const m = String(mode || 'race').toLowerCase().replace(/[\s_-]/g, '');
  if (m === 'practice' || m === 'freepractice' || m === 'trackday') return 'practice';
  if (m === 'timetrial' || m === 'hotlap') return 'timetrial';
  if (m === 'quali' || m === 'qualifying' || m === 'qualification'
    || m === 'weekend' || m === 'raceweekend') return 'quali';
  if (m === 'drift' || m === 'drifting') return 'drift';
  if (m === 'timeattack' || m === 'ta') return 'timeattack';
  if (m === 'drag' || m === 'dragrace' || m === 'dragracing') return 'drag';
  // Session-kind wrappers, resolved to an underlying mode in the ctor.
  if (m === 'career' || m === 'championship') return 'career';
  if (m === 'special' || m === 'specialevent' || m === 'specialevents') return 'special';
  return 'race'; // 'race', 'quickrace', anything unknown
}

const SCORE_MODES = new Set(['drift', 'timeattack']);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function pick(...vals) {
  for (const v of vals) if (v !== undefined && v !== null) return v;
  return undefined;
}
// Medal targets {bronze,silver,gold} (or [bronze,silver,gold]); null if empty.
function sanitizeTargets(raw) {
  const src = Array.isArray(raw)
    ? { bronze: raw[0], silver: raw[1], gold: raw[2] } : raw;
  if (!isObj(src)) return null;
  const out = {
    bronze: finite(src.bronze), silver: finite(src.silver),
    gold: finite(src.gold),
  };
  return out.bronze === null && out.silver === null && out.gold === null
    ? null : out;
}

// Checkpoints as sorted unique progress values strictly inside the lap.
// Values > 1.5 are read as metres along the lap. The start line itself
// (0 / 1) is not a checkpoint.
function sanitizeCheckpoints(raw, lengthM) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const c of raw) {
    let v = finite(c);
    if (v === null) continue;
    if (v > 1.5) v = v / lengthM;
    v = frac(v);
    if (v < 0.02 || v > 0.98) continue;
    if (!out.some((o) => Math.abs(o - v) < 1e-4)) out.push(v);
  }
  return out.sort((a, b) => a - b);
}

// ---- pit geometry / service model (pure, exported for tests) -------------

// pitSide spellings in the wild: +1/-1, 'right'/'left' (data/tracks.js,
// world/track.js). Anything unrecognised defaults right, as track.js does.
export function parsePitSide(v) {
  if (Number(v) < 0 || String(v).toLowerCase() === 'left') return -1;
  return 1;
}

// Signed metres from the start line for a lap fraction, [-length/2, length/2).
export function signedDsM(progress, lengthM) {
  return (frac(progress + 0.5) - 0.5) * lengthM;
}

// Resolve the pit-lane window from whatever the track/config carries.
// Explicit data wins; defaults mirror world/track.js PIT_DS_MIN/MAX and
// its lateral band, so a bare {lengthM, width, pitSide} track (or even
// {}) still gets a working lane around the start line. latMin/latMax are
// in "toward the pit lane" coordinates (lateral * side), always positive.
export function resolvePitGeometry(track = {}, config = {}, lengthM = DEFAULT_LENGTH_M) {
  const t = track || {};
  const cfg = config || {};
  const pit = { ...(t.pit || t.pitLane || {}), ...(cfg.pit || {}) };
  const side = parsePitSide(pit.side ?? pit.pitSide ?? t.pitSide
    ?? t.trackDef?.pitSide ?? cfg.pitSide);
  const width = finite(pit.width ?? t.width ?? cfg.trackWidth, 12);
  const half = (width > 0 ? width : 12) / 2;
  const dsOf = (prog) => (finite(prog) === null ? null
    : signedDsM(finite(prog) > 1.5 ? finite(prog) / lengthM : finite(prog), lengthM));
  let entryDs = finite(pit.entryDs ?? pit.entryM ?? pit.dsMin ?? pit.minDs);
  if (entryDs === null) entryDs = dsOf(pit.entryProgress ?? pit.entry);
  if (entryDs === null) entryDs = -150;
  let exitDs = finite(pit.exitDs ?? pit.exitM ?? pit.dsMax ?? pit.maxDs);
  if (exitDs === null) exitDs = dsOf(pit.exitProgress ?? pit.exit);
  if (exitDs === null) exitDs = 120;
  if (exitDs <= entryDs) { entryDs = -150; exitDs = 120; } // nonsense window
  // Lateral band: signed lat0/lat1 (track.js naming) or toward-pit min/max.
  let latMin = finite(pit.latMin ?? pit.lateralMin);
  let latMax = finite(pit.latMax ?? pit.lateralMax);
  if (latMin === null && finite(pit.lat0) !== null) latMin = pit.lat0 * side;
  if (latMax === null && finite(pit.lat1) !== null) latMax = pit.lat1 * side;
  if (latMin === null) latMin = half + 1.5;
  if (latMax === null) latMax = half + 8.5;
  if (latMax <= latMin) { latMin = half + 1.5; latMax = half + 8.5; }
  let boxDs = finite(pit.boxDs ?? pit.boxM);
  if (boxDs === null) boxDs = dsOf(pit.boxProgress ?? t.pitBox?.progress);
  if (boxDs === null) boxDs = 20;
  const boxHalfM = clamp(finite(pit.boxHalfM ?? cfg.pitBoxHalfM, 8), 3, 30);
  return {
    side, entryDs, exitDs, latMin, latMax, boxDs, boxHalfM,
    halfWidth: half,
    hasData: !!(t.pit || t.pitLane || t.pitBox || t.pitSide !== undefined
      || t.trackDef?.pitSide !== undefined),
  };
}

export const PIT_SERVICE_RATES = {
  baseSec: 3, tyreSec: 8, fuelSecPerLiter: 0.35,
  bodySec: 10, suspensionSec: 12, engineSec: 15,
};

// Normalise a pit request (AC quick-pit menu shape, recon §3.1):
// { tyres|compound, fuelLiters|addLiters, repair:{body,suspension,engine}
//   | repair:true, holdSec }. No argument = default tyre-change stop.
export function normalizePitPlan(plan) {
  if (plan === null || plan === undefined || plan === true) {
    return { tyres: true, compound: null, fuelLiters: 0,
      repair: { body: false, suspension: false, engine: false }, holdSec: 0,
      pressuresPsi: null, pressure: null };
  }
  const p = typeof plan === 'object' ? plan : {};
  const compoundRaw = p.compound ?? p.tyres ?? p.tires;
  const tyres = p.tyres === false || p.tires === false ? false
    : compoundRaw === true
      || (typeof compoundRaw === 'string'
        && !['nochange', 'no change', 'none', 'false', ''].includes(compoundRaw.toLowerCase()));
  let fuel = finite(p.fuelLiters ?? p.addLiters ?? p.fuel, 0);
  if (p.fuel === true) fuel = 20;
  const rep = p.repair === true
    ? { body: true, suspension: true, engine: true }
    : {
      body: !!(p.repair?.body ?? p.repairBody),
      suspension: !!(p.repair?.suspension ?? p.repairSuspension),
      engine: !!(p.repair?.engine ?? p.repairEngine),
    };
  return {
    tyres,
    compound: typeof p.compound === 'string' && tyres ? p.compound
      : typeof compoundRaw === 'string' && tyres ? compoundRaw : null,
    fuelLiters: clamp(fuel, 0, 200),
    repair: rep,
    holdSec: clamp(finite(p.holdSec, 0), 0, 120),
    // Passed through untouched for the game to apply on completion
    // (director does not model pressures).
    pressuresPsi: p.pressuresPsi ?? null,
    pressure: finite(p.pressure),
  };
}

// Stationary service time. Recon §3.1 [WEB-AC invented constants]: base +
// max(tyres, fuel) in parallel + repairs summed. A plan with no work = 0
// (stopping in the box then does nothing — no phantom service).
export function pitServiceDurationSec(plan, rates = PIT_SERVICE_RATES) {
  const p = normalizePitPlan(plan);
  const r = { ...PIT_SERVICE_RATES, ...(rates || {}) };
  const work = Math.max(p.tyres ? r.tyreSec : 0, p.fuelLiters * r.fuelSecPerLiter)
    + (p.repair.body ? r.bodySec : 0)
    + (p.repair.suspension ? r.suspensionSec : 0)
    + (p.repair.engine ? r.engineSec : 0) + p.holdSec;
  return work > 0 ? r.baseSec + work : 0;
}

export class RaceDirector {
  constructor(config = {}, track = {}, entries = []) {
    this.config = config || {};
    this.track = track || {};
    // Career/special passthrough: wrapper objects are kept for results /
    // unlock logic upstream; the session itself runs the event's mode.
    this.requestedMode = this.config.mode ?? null;
    this.career = isObj(this.config.career) ? { ...this.config.career } : null;
    this.special = isObj(this.config.special) ? { ...this.config.special } : null;
    const eventCfg = pick(this.config.event, this.config.careerEvent,
      this.config.specialEvent);
    this.eventConfig = isObj(eventCfg) ? { ...eventCfg } : null;
    let mode = normalizeMode(pick(this.config.mode,
      this.eventConfig?.type, this.eventConfig?.mode,
      this.career?.type, this.special?.type));
    this.sessionKind = mode === 'career' || mode === 'special' ? mode
      : this.career ? 'career' : this.special ? 'special' : null;
    if (mode === 'career' || mode === 'special') {
      mode = normalizeMode(pick(this.eventConfig?.type, this.eventConfig?.mode,
        this.career?.eventType, this.special?.eventType, 'race'));
      if (mode === 'career' || mode === 'special') mode = 'race';
    }
    this.mode = mode;
    this.modeConfig = {
      ...(isObj(this.config[mode]) ? this.config[mode] : {}),
      ...(isObj(this.config.modeConfig) ? this.config.modeConfig : {}),
    };
    const mc = (...keys) => {
      for (const k of keys) {
        const v = pick(this.config[k], this.modeConfig[k],
          this.eventConfig?.[k]);
        if (v !== undefined) return v;
      }
      return undefined;
    };
    this._mc = mc;
    this.targets = sanitizeTargets(pick(this.config.targets,
      this.config.medals, this.modeConfig.targets, this.eventConfig?.targets,
      this.career?.targets, this.special?.targets));
    if (this.targets?.gold !== null && this.targets?.gold !== undefined
      && SCORE_MODES.has(mode)) {
      // Silver/bronze inferred ratios (modes.js SPECIAL_EVENT_FAMILIES).
      const [silverR, bronzeR] = mode === 'drift' ? [0.6, 0.3] : [0.65, 0.4];
      if (this.targets.silver === null) {
        this.targets.silver = Math.round(this.targets.gold * silverR);
      }
      if (this.targets.bronze === null) {
        this.targets.bronze = Math.round(this.targets.gold * bronzeR);
      }
    }
    this.targetPoints = finite(pick(mc('targetPoints', 'targetScore'),
      SCORE_MODES.has(mode) ? this.targets?.gold : null));
    this.finishOnTarget = mc('finishOnTarget') === true;
    this.medalMetric = pick(mc('medalMetric'),
      SCORE_MODES.has(mode) ? 'score'
        : mode === 'timetrial' || mode === 'drag' ? 'time' : 'position');
    this.modeWarnings = [];
    this.winnerIndex = null;
    this._scorer = null;
    this._scorerFailed = false;
    this._scorerStarted = false;
    this._scorerFinished = false;
    this._scoreSnapshot = null;
    this._chainActive = false;
    this._modeStarted = false;
    this._modeDeadlineMs = null;
    this._round = 1;
    this._wins = {};
    // Mode clock: drift defaults 60 s (explicit 0 = open-ended); TA gets a
    // length-estimated calibration allowance, reset at calibration; drag
    // has no session clock (per-run timeout in modeState instead).
    const clockSec = finite(mc('driftTimeSec', 'timeAttackTimeSec',
      'initialTimeSec', 'timeLimitSec', 'sessionTimeSec', 'timeSec'));
    this._initialModeTimeMs = mode === 'drift'
      ? (clockSec === null ? 60000 : clockSec > 0 ? clockSec * 1000 : null)
      : mode === 'timeattack'
        ? (clockSec !== null
          ? (clockSec > 0 ? clockSec * 1000 : null) : undefined) // est. below
        : null;
    const hardCapSec = finite(mc('maxDurationSec', 'hardCapSec'));
    this._hardCapMs = hardCapSec > 0 ? hardCapSec * 1000 : null;
    this.dragDistanceM = clamp(finite(mc('dragDistanceM', 'distanceM',
      'stripLengthM'), 402.336), 50, 5000);
    this.treeType = mc('tree', 'treeType') === 'sportsman'
      ? 'sportsman' : 'pro';
    const roundsCfg = Math.floor(finite(mc('bestOf', 'rounds'), 1));
    this.dragRounds = mode === 'drag' ? clamp(roundsCfg || 1, 1, 15) : 1;
    this._tree = null;
    this._staged = false;
    this._stageWaitSec = 0;

    const lapsCfg = Math.floor(finite(this.config.laps, 0));
    const lapCap = lapsCfg > 0 && lapsCfg < 999 ? lapsCfg : null;
    this.lapCap = SCORE_MODES.has(mode) ? lapCap : null;
    this.totalLaps = mode === 'race' ? (lapCap ?? 3)
      : mode === 'timetrial' || SCORE_MODES.has(mode) ? lapCap
        : null; // practice / quali / drag: no lap total

    const qualiMin = finite(
      this.config.qualiMinutes ?? this.config.qualifyingMinutes
      ?? this.config.timeLimitMinutes ?? this.config.sessionMinutes, 5);
    // Explicit 0 = open-ended quali; absent/invalid = 5 min.
    this.qualiMs = qualiMin === 0 ? null : (qualiMin > 0 ? qualiMin : 5) * 60000;
    const practiceMin = finite(this.config.practiceMinutes, 0);
    this.practiceMs = practiceMin > 0 ? practiceMin * 60000 : null; // open by default
    this.qualiOvertimePct = clamp(finite(this.config.qualiOvertimePct, 120), 100, 300);
    this.raceOverTimeMs = Math.max(0, finite(this.config.raceOverTimeSec, 180)) * 1000;
    this.pitSpeedKmh = clamp(finite(this.config.pitSpeedKmh, 80), 30, 120);
    this.penaltyServeLaps = clamp(
      Math.round(finite(this.config.penaltyServeLaps, 3)), 1, 10);
    this.pitAutoService = this.config.pitAutoService !== false;
    this.pitServiceRates = {
      ...PIT_SERVICE_RATES, ...(this.config.pitService || {}),
    };
    this._penaltySeq = 0;
    this.penaltiesMode = ['off', 'strict'].includes(this.config.penalties)
      ? this.config.penalties : 'casual';
    this.startRule = ['locked', 'time5', 'teleport'].includes(this.config.startRule)
      ? this.config.startRule : 'driveThrough';
    this.sessionBestLapMs = null;
    this.sessionBestIndex = null;
    this.flag = null;
    this.flagSector = null;
    this._leaderFinishMs = null;
    this._qualiOvertimeDeadlineMs = null;

    let lengthM = finite(this.track.lengthM ?? this.config.trackLengthM);
    if (lengthM === null && finite(this.track.lengthKm) !== null) {
      lengthM = this.track.lengthKm * 1000;
    }
    if (lengthM === null) lengthM = finite(this.track.length);
    if (lengthM !== null && lengthM > 0 && lengthM < 100) lengthM *= 1000; // km
    this.lengthM = lengthM > 100 ? lengthM : DEFAULT_LENGTH_M;

    this.pit = resolvePitGeometry(this.track, this.config, this.lengthM);
    if (this._initialModeTimeMs === undefined) { // TA calibration allowance
      this._initialModeTimeMs = clamp(this.lengthM / 28, 60, 300) * 1000;
    }
    if (this.mode === 'timeattack') {
      // 3 gates/lap at sector lines; the track's 4-sector checkpoints
      // would change the game, so only explicit gates override thirds.
      const gates = sanitizeCheckpoints(pick(this.config.gates,
        this.config.gateProgress, this.modeConfig.gates,
        this.eventConfig?.gates, this.config.sectors), this.lengthM);
      this.checkpoints = gates.length ? gates : [1 / 3, 2 / 3];
    } else if (this.mode === 'drag' && !this.config.checkpoints) {
      this.checkpoints = []; // linear strip: no lap checkpoints
    } else {
      this.checkpoints = sanitizeCheckpoints(this.track.checkpoints, this.lengthM);
    }
    this.gates = this.mode === 'timeattack' ? [0, ...this.checkpoints] : null;
    // Sector timing still wants splits on a track with no checkpoints;
    // the checkpoint gate (lap not counted) only applies to real ones.
    const timerCheckpoints = this.checkpoints.length
      ? this.checkpoints : [1 / 3, 2 / 3];

    const list = Array.isArray(entries) ? entries : [];
    this.entries = list.map((e, i) => {
      let timer = null;
      try { timer = new LapTimer(timerCheckpoints); } catch { timer = null; }
      return {
        index: i,
        id: e?.id ?? i,
        name: e?.name ?? `Car ${i + 1}`,
        isPlayer: !!e?.isPlayer,
        carId: e?.carId ?? null,
        color: e?.color ?? null,
        timer,
        seen: false,
        progress: 0, lateral: 0, surface: null, speedKmh: 0,
        offset: 0, totalProgress: 0,
        completedLaps: 0, lapStartMs: null, prevLapStartMs: null,
        lastCrossingMs: -Infinity, lastCrossingCompleted: false,
        nextCpAbs: Infinity, sectorHits: 0, lastSectorMs: null,
        lastLapMs: null, bestLapMs: null,
        invalidLap: false, penaltyUntilMs: -Infinity, penaltyReason: null,
        finished: false, finishTimeMs: null, timerDone: false,
        position: i + 1, gapSec: null, intervalSec: null,
        lapsBehind: 0, intervalLaps: 0, gridPosition: i + 1,
        x: null, z: null, gridProgress: null,
        wrongWay: false, wrongWaySec: 0, wrongWayDistM: 0, cutSec: 0,
        cuts: 0, warnings: 0, penaltyTimeSec: 0, penalties: [],
        jumpStart: false, reactionMs: null,
        disqualified: false, dsqReason: null, status: 'running',
        lapHistory: [], flag: null, blueUntilMs: -Infinity,
        inPit: false, pitSpeedingSec: 0,
        // Pit lane / stop machine + pending DT/SG queue (see header).
        pitState: 'out', inPitBox: false, pitLimiter: false,
        pitSpeeding: false, pitDsM: null, pitLateralM: null,
        pitVisitSeq: 0, pitEntryMs: null, pitEnteredViaEntry: false,
        pitMaxDsM: null, pitPrevDsM: null, pitPrevLateralM: null,
        pitStoppedSec: 0, pitStoppedInLane: false, pitServicedVisit: false,
        pitSpeedingVisit: 0, pitPhase: 'none', pitPhaseRemainingSec: 0,
        pitPhaseTotalSec: 0, pitPlan: null, pitPlanRef: undefined,
        pitStops: 0, pitVisits: 0, lastPitStopSec: null,
        lastPitLaneSec: null, totalPitTimeSec: 0, lastService: null,
        pitTeleport: false, pendingPenalties: [], offenceCounts: {},
        slowSec: 0, stoppedSec: 0, maxSpeedKmh: 0, qualiDone: false,
        finalLapAnnounced: false,
        // Mode layer (drift/TA score, drag timeslip); inert in other modes.
        score: 0, chain: 0, combo: 0, bestCombo: 0, level: 1,
        penaltyPoints: 0, dragDistanceM: 0, rtMs: null, etMs: null,
        packageMs: null, trapSpeedKmh: null, splits: {}, splitsList: [],
        redLight: false, foul: false, foulAtMs: null, beamClearMs: null,
        breakout: false,
        _mode: {
          drifting: false, driftSign: 0, sideSec: 0, offSec: 0,
          gateCount: 0, lastGateMs: null, sectorTimes: [],
          prevSectorTimes: null, calibrated: false, offTrack: false,
          impactRefractoryMs: -Infinity, dragStartX: null, dragStartZ: null,
          dragStartHeading: null, dragStartProgress: null,
          dragIntegratedM: 0, dragPrevDistM: 0, dragPrevMs: 0,
          trapStartMs: null, gridX: null, gridZ: null,
        },
      };
    });
    this.hasPlayer = this.entries.some((e) => e.isPlayer);
    this.playerIndex = this.hasPlayer
      ? this.entries.findIndex((e) => e.isPlayer) : 0;
    if (SCORE_MODES.has(this.mode) && this.entries.length > 1) {
      this.modeWarnings.push(
        `${this.mode} is solo in AC; ${this.entries.length} entries given `
        + '(game should force opponents 0) — scoring the player');
    }
    if (this.mode === 'drag' && this.entries.length !== 2) {
      this.modeWarnings.push(
        `drag expects exactly 2 entries, got ${this.entries.length}`);
    }
    if (this.mode === 'drag' && !(this.track.isStrip || this.track.dragStrip
      || this.track.type === 'drag' || this.config.dragDistanceM)) {
      this.modeWarnings.push('drag: no strip track flagged; distance from '
        + 'state.distanceM / displacement / speed integration');
    }
    this._initScorer();

    this._lightsTotal = this.mode !== 'race'
      || this.config.startLights === false ? 0
      : clamp(Math.round(finite(this.config.startLights, 5)), 0, 5);
    // Start lights (vanilla AC, recon hud/minimap-flags-penalties-pit §6):
    // dark housing get-ready, 5 reds at 1.0 s intervals, random hold
    // 0.2-3.0 s (recon hud §6) with all five lit, all extinguish together = GO (no green).
    // An explicit countdownSec (tests/tools) keeps the old contract: total
    // is exactly that, reds fill evenly, hold carved out (capped at 40%).
    const cdExplicit = finite(this.config.countdownSec ?? this.config.countdownSeconds);
    let hold = 0;
    if ((this.mode === 'race' && this._lightsTotal > 0)
      || this.mode === 'drag') {
      const fixed = finite(pick(this.config.startHoldSec,
        this.config.stageHoldSec));
      if (fixed !== null) hold = Math.max(0, fixed);
      else if (this.config.randomHold !== false) {
        const lo = Math.max(0, finite(this.config.holdMinSec, 0.2));
        const hi = Math.max(lo, finite(this.config.holdMaxSec,
          this.mode === 'drag' ? 1.5 : 3.0));
        hold = lo + this._rng() * (hi - lo);
      }
    }
    this._treeSec = this.mode === 'drag'
      ? (this.treeType === 'sportsman' ? 1.5 : 0.4) : 0;
    if (cdExplicit !== null) {
      this._countdownRemaining = cdExplicit > 0
        && ['race', 'drag', 'drift', 'timeattack'].includes(this.mode)
        ? cdExplicit : 0;
      this._lightsReadySec = null; // legacy even-fill pacing
      if (this._countdownRemaining > 0) hold = Math.min(hold, this._countdownRemaining * 0.4);
      else hold = 0;
    } else if (this.mode === 'drag') {
      this._lightsReadySec = null;
      this._countdownRemaining = Math.max(0,
        finite(this._mc('stageReadySec'), 0.5)) + hold + this._treeSec;
    } else if (this.mode === 'race' && this._lightsTotal > 0) {
      this._lightsReadySec = Math.max(0, finite(this.config.lightsReadySec, 1.2));
      this._lightsIntervalSec = Math.max(0.1, finite(this.config.lightsIntervalSec, 1.0));
      this._countdownRemaining = this._lightsReadySec
        + (this._lightsTotal - 1) * this._lightsIntervalSec + hold;
    } else {
      this._lightsReadySec = null;
      this._countdownRemaining = 0;
      hold = 0;
    }
    this._countdownTotal = this._countdownRemaining;
    this._holdSec = hold;
    if (this.mode === 'drag') {
      this._tree = {
        type: this.treeType, stage: 'staging', ambers: 0,
        green: false, red: false, staged: false,
      };
      // Staging gate only on the natural tree sequence; an explicit
      // countdownSec (tests/tools) starts immediately unless opted in.
      this._requireStaging = this._mc('requireStaging') === true
        || (cdExplicit === null && this._mc('requireStaging') !== false);
      this._stageTimeoutSec = Math.max(0,
        finite(this._mc('stageTimeoutSec'), 7));
    }
    this._lightsLit = 0;
    this._lightsState = this._countdownTotal > 0 && this._lightsTotal > 0 ? 'ready' : 'off';
    this.phase = this._countdownRemaining > 0 ? 'countdown' : 'running';
    this._lastCountdownEmitted = null;
    this.raceTimeMs = 0;
    this.onEvent = null;
    this._pending = [];
    this._sessionEndEmitted = false;

    for (const e of this.entries) this._timerReset(e, 0);
    this._refreshStandings();
  }

  _rng() {
    if (typeof this.config.rng === 'function') {
      const v = Number(this.config.rng());
      return Number.isFinite(v) ? clamp(v, 0, 1) : 0.5;
    }
    if (this._rngState === undefined) {
      const seedCfg = finite(this.config.seed);
      let seed = Math.floor(seedCfg !== null ? seedCfg : Math.random() * 4294967296) >>> 0;
      if (!seed) seed = 0x9e3779b9;
      this._rngState = seed;
    }
    // mulberry32; unseeded = random hold each start, config.seed/rng pins it.
    this._rngState = (this._rngState + 0x6d2b79f5) >>> 0;
    let t = this._rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  get startLights() {
    return { lit: this._lightsLit, total: this._lightsTotal, state: this._lightsState };
  }

  get countdownTotalSec() { return this._countdownTotal; }
  get countdownElapsedSec() {
    return Math.max(0, this._countdownTotal - Math.max(0, this._countdownRemaining));
  }
  get startHoldSec() { return this._holdSec; }
  get goAtMs() {
    return this._countdownTotal > 0 && this.phase !== 'countdown'
      ? this._countdownTotal * 1000 : null;
  }

  get lightsLit() { return this._lightsLit; }

  get countdownSec() {
    return this.phase === 'countdown'
      ? Math.max(0, Math.ceil(this._countdownRemaining)) : 0;
  }

  get countdownRemainingSec() {
    return this.phase === 'countdown' ? Math.max(0, this._countdownRemaining) : 0;
  }

  get timeRemainingMs() {
    if (this.mode === 'quali' && this.qualiMs !== null) {
      return Math.max(0, this.qualiMs - this.raceTimeMs);
    }
    if (this.mode === 'practice' && this.practiceMs !== null) {
      return Math.max(0, this.practiceMs - this.raceTimeMs);
    }
    if (SCORE_MODES.has(this.mode)) {
      if (this._modeDeadlineMs !== null) {
        return Math.max(0, this._modeDeadlineMs - this.raceTimeMs);
      }
      return this._initialModeTimeMs; // pre-GO / open-ended (null)
    }
    return null;
  }

  get score() { return this.entries[this.playerIndex]?.score ?? 0; }
  get medal() { return this._medalFor(this.entries[this.playerIndex]); }
  get tree() { return this._tree ? { ...this._tree } : null; }
  get seriesComplete() {
    if (this.mode !== 'drag' || this.dragRounds <= 1) {
      return this.phase === 'finished';
    }
    const need = Math.floor(this.dragRounds / 2) + 1;
    return Object.values(this._wins).some((w) => w >= need)
      || this._round >= this.dragRounds && this.phase === 'finished';
  }

  // Mode-layer snapshot for HUD/results (null-ish fields outside modes).
  get modeState() {
    const e = this.entries[this.playerIndex];
    return {
      mode: this.mode, sessionKind: this.sessionKind,
      requestedMode: this.requestedMode, phase: this.phase,
      score: e?.score ?? 0, points: e?.score ?? 0,
      chain: e?.chain ?? 0, bonus: e?.chain ?? 0,
      combo: e?.combo ?? 0, bestCombo: e?.bestCombo ?? 0,
      level: e?.level ?? 1, chainActive: this._chainActive,
      penaltyPoints: e?.penaltyPoints ?? 0,
      calibrated: e?._mode.calibrated ?? false,
      gates: this.gates, targetPoints: this.targetPoints,
      targets: this.targets, medal: this.medal,
      provisionalMedal: Boolean(this.sessionKind === 'career' && this.mode === 'timeattack' && !this.targets && this.medal),
      championshipPoints: this._championshipPoints(e),
      timeRemainingMs: this.timeRemainingMs,
      career: this.career, special: this.special,
      eventConfig: this.eventConfig, warnings: [...this.modeWarnings],
      scorerActive: !!this._scorer && !this._scorerFailed,
      snapshot: this._scoreSnapshot,
      tree: this.tree, winnerIndex: this.winnerIndex,
      round: this._round, rounds: this.dragRounds,
      wins: { ...this._wins }, seriesComplete: this.seriesComplete,
      drag: this.mode === 'drag' && e ? {
        distanceM: e.dragDistanceM, targetDistanceM: this.dragDistanceM,
        rtMs: e.rtMs, etMs: e.etMs, packageMs: e.packageMs,
        trapSpeedKmh: e.trapSpeedKmh, splits: { ...e.splits },
        splitsList: [...e.splitsList], redLight: e.redLight,
        foul: e.foul, breakout: e.breakout,
      } : null,
    };
  }

  get overtimeRemainingMs() {
    return this._qualiOvertimeDeadlineMs !== null
      ? Math.max(0, this._qualiOvertimeDeadlineMs - this.raceTimeMs) : null;
  }

  get classification() { return this.standings; }

  // Grid order for the next session (quali result -> race grid).
  get gridOrder() { return this.standings.map((r) => r.index); }

  get standings() {
    this._refreshStandings();
    return this._sorted.map((e) => ({
      index: e.index, id: e.id, name: e.name, isPlayer: e.isPlayer,
      carId: e.carId, color: e.color, position: e.position,
      lap: this._displayLap(e), totalLaps: this.totalLaps,
      bestLapMs: e.bestLapMs, lastLapMs: e.lastLapMs,
      currentLapMs: this._currentLapMs(e), deltaMs: this._deltaMs(e),
      sector: this._sector(e), gapSec: e.gapSec,
      intervalSec: e.intervalSec, lapsBehind: e.lapsBehind,
      gapLaps: e.lapsBehind, intervalLaps: e.intervalLaps,
      gridPosition: e.gridPosition,
      positionDelta: e.gridPosition - e.position,
      completedLaps: e.completedLaps, laps: e.completedLaps,
      totalTimeMs: e.finishTimeMs !== null
        ? e.finishTimeMs + e.penaltyTimeSec * 1000 : null,
      finished: e.finished, finishTimeMs: e.finishTimeMs,
      invalidLap: e.invalidLap, invalid: e.invalidLap,
      penalty: this._penaltyActive(e) || this._pendingPenalty(e) !== null,
      penaltyText: this._penaltyText(e),
      penaltySec: Math.max(0, (e.penaltyUntilMs - this.raceTimeMs) / 1000),
      penaltyTimeSec: e.penaltyTimeSec,
      pendingPenalty: this._pendingPenaltyView(e),
      pendingPenaltyType: this._pendingPenalty(e)?.type ?? null,
      warnings: e.warnings, cuts: e.cuts,
      jumpStart: e.jumpStart, disqualified: e.disqualified,
      dnf: e.status === 'dnf' || e.status === 'dsq',
      status: e.status, flag: e.flag, inPit: e.inPit,
      pitState: e.pitState, pitLimiter: e.pitLimiter,
      pitStops: e.pitStops,
      fastestLap: this.sessionBestIndex === e.index
        && this.sessionBestLapMs !== null,
      wrongWay: e.wrongWay, totalProgress: e.totalProgress,
      progress: e.progress, lateral: e.lateral, surface: e.surface,
      speedKmh: e.speedKmh, x: e.x, z: e.z,
      score: e.score, points: e.score, chain: e.chain, bonus: e.chain,
      combo: e.combo, bestCombo: e.bestCombo, level: e.level,
      penaltyPoints: e.penaltyPoints, medal: this._medalFor(e),
      championshipPoints: this._championshipPoints(e),
      winner: this.winnerIndex === e.index,
      dragDistanceM: e.dragDistanceM, rtMs: e.rtMs, etMs: e.etMs,
      packageMs: e.packageMs, trapSpeedKmh: e.trapSpeedKmh,
      splits: e.splits, redLight: e.redLight, foul: e.foul,
      breakout: e.breakout,
    }));
  }

  get results() { return this.standings; }

  lapInfo(i) {
    const e = this.entries[i ?? this.playerIndex];
    if (!e) return null;
    this._refreshStandings();
    return {
      index: e.index, name: e.name, isPlayer: e.isPlayer,
      lap: this._displayLap(e), totalLaps: this.totalLaps,
      completedLaps: e.completedLaps,
      currentLapMs: this._currentLapMs(e),
      lastLapMs: e.lastLapMs, bestLapMs: e.bestLapMs,
      deltaMs: this._deltaMs(e),
      // Reviewer8: pacing = d(delta)/dt (bar colour), awaitingStart = out lap
      // (hide delta), sector times for purple/green/yellow sector chips.
      pacingMsPerSec: this._timerValue(e, 'deltaMs') !== null
        ? this._timerValue(e, 'pacingMsPerSec') : null,
      awaitingStart: e.lapStartMs === null,
      outLap: e.lapStartMs === null,
      lastLapValid: e.timer ? e.timer.lastLapValid : null,
      currentSectorsMs: e.timer ? [...e.timer.currentLapSectorsMs] : [],
      bestSectorsMs: e.timer ? [...e.timer.bestSectorsMs] : [],
      theoreticalBestMs: e.timer ? e.timer.theoreticalBestMs : null,
      sector: this._sector(e),
      sectorCount: this.checkpoints.length ? this.checkpoints.length + 1 : 3,
      lastSectorMs: e.lastSectorMs,
      position: e.position, gapSec: e.gapSec,
      finished: e.finished, finishTimeMs: e.finishTimeMs,
      totalTimeMs: e.finishTimeMs !== null
        ? e.finishTimeMs + e.penaltyTimeSec * 1000 : null,
      invalidLap: e.invalidLap, invalid: e.invalidLap, lapInvalid: e.invalidLap,
      // penalty is the banner text while a slowdown runs or a DT/SG is
      // pending service, else false (standings.penalty stays boolean).
      penalty: this._penaltyText(e) || false,
      penaltyActive: this._penaltyActive(e),
      slowdownActive: this._penaltyActive(e),
      slowdownSec: Math.max(0, (e.penaltyUntilMs - this.raceTimeMs) / 1000),
      penaltySec: Math.max(0, (e.penaltyUntilMs - this.raceTimeMs) / 1000),
      penaltyReason: this._penaltyActive(e) ? e.penaltyReason
        : this._pendingPenalty(e)?.reason ?? null,
      penaltyTimeSec: e.penaltyTimeSec, penalties: [...e.penalties],
      pendingPenalty: this._pendingPenaltyView(e),
      pendingPenalties: e.pendingPenalties
        .filter((p) => p.status === 'pending')
        .map((p) => this._penaltyView(e, p)),
      driveThroughPending: e.pendingPenalties
        .some((p) => p.status === 'pending' && p.type === 'DT'),
      stopGoPending: e.pendingPenalties
        .some((p) => p.status === 'pending' && p.type === 'SG'),
      warnings: e.warnings, cuts: e.cuts,
      jumpStart: e.jumpStart, reactionMs: e.reactionMs,
      disqualified: e.disqualified, status: e.status,
      flag: e.flag, sessionFlag: this.flag, flagSector: this.flagSector,
      inPit: e.inPit, pitSpeedKmh: this.pitSpeedKmh,
      // Pit lane / stop machine. pitLimiter = game must cap speed at
      // pitSpeedLimitKmh; pitHold = lock the car (service / stop-go);
      // pitRelease = service done, go. See header for the full contract.
      pitState: e.pitState, inPitBox: e.inPitBox,
      pitLimiter: e.pitLimiter, pitLimiterActive: e.pitLimiter,
      pitSpeedLimitKmh: this.pitSpeedKmh,
      pitSpeeding: e.pitSpeeding,
      pitSpeedOverKmh: e.inPit
        ? Math.max(0, Math.abs(e.speedKmh) - this.pitSpeedKmh) : 0,
      pitHold: e.pitPhase !== 'none',
      pitRelease: e.pitState === 'released',
      pitServiceRemainingSec: e.pitPhase !== 'none'
        ? Math.max(0, e.pitPhaseRemainingSec) : 0,
      pitServiceTotalSec: e.pitPhase !== 'none' ? e.pitPhaseTotalSec : 0,
      pitServiceKind: e.pitPhase === 'none' ? null : e.pitPhase,
      pitPlan: e.pitPlan ? { ...e.pitPlan, repair: { ...e.pitPlan.repair } } : null,
      pitStops: e.pitStops, pitVisits: e.pitVisits,
      lastPitStopSec: e.lastPitStopSec, lastPitLaneSec: e.lastPitLaneSec,
      pitDsM: e.pitDsM, pitLateralM: e.pitLateralM,
      pitEntryDistM: this._pitEntryDistM(e),
      pitSide: this.pit.side,
      finalLap: this.mode === 'race' && this.totalLaps !== null
        && !e.finished && e.completedLaps === this.totalLaps - 1
        && e.lapStartMs !== null,
      sessionBestLapMs: this.sessionBestLapMs,
      fastestLap: this.sessionBestIndex === e.index
        && this.sessionBestLapMs !== null,
      intervalSec: e.intervalSec, lapsBehind: e.lapsBehind,
      gridPosition: e.gridPosition,
      positionDelta: e.gridPosition - e.position,
      lapHistory: [...e.lapHistory],
      timeRemainingMs: this.timeRemainingMs,
      overtimeRemainingMs: this.overtimeRemainingMs,
      startLights: this.startLights,
      mode: this.mode, sessionKind: this.sessionKind,
      score: e.score, points: e.score, chain: e.chain, bonus: e.chain,
      combo: e.combo, bestCombo: e.bestCombo, level: e.level,
      chainActive: this._chainActive, penaltyPoints: e.penaltyPoints,
      calibrated: e._mode.calibrated, gates: this.gates,
      targetPoints: this.targetPoints, targets: this.targets,
      medal: this._medalFor(e),
      championshipPoints: this._championshipPoints(e),
      career: this.career, special: this.special,
      eventConfig: this.eventConfig, modeState: this.modeState,
      tree: this.tree, winnerIndex: this.winnerIndex,
      winner: this.winnerIndex === e.index,
      round: this._round, rounds: this.dragRounds,
      wins: { ...this._wins }, seriesComplete: this.seriesComplete,
      dragDistanceM: e.dragDistanceM, rtMs: e.rtMs, etMs: e.etMs,
      packageMs: e.packageMs, trapSpeedKmh: e.trapSpeedKmh,
      splits: { ...e.splits }, splitsList: [...e.splitsList],
      redLight: e.redLight, foul: e.foul, breakout: e.breakout,
      wrongWay: e.wrongWay, wrongWayDistM: Math.round(e.wrongWayDistM),
      progress: e.progress, totalProgress: e.totalProgress,
      lateral: e.lateral, surface: e.surface, speedKmh: e.speedKmh,
      x: e.x, z: e.z,
    };
  }

  update(dt, states) {
    dt = clamp(finite(dt, 0), 0, 0.25);
    this._lastDt = dt;
    if (this.phase === 'finished') return this.standings;
    this._collectEvents = true;
    const list = Array.isArray(states) ? states : [];

    if (this.phase === 'countdown') {
      // Track grid placement so offsets/checkpoints are primed at GO.
      this.entries.forEach((e, i) => {
        const s = this._sample(list[i], e);
        if (s) {
          this._placeOnGrid(e, s);
          if (e._mode.gridX === null && s.x !== null) {
            e._mode.gridX = s.x; e._mode.gridZ = s.z;
          }
          if (this.mode === 'drag') this._checkFalseStart(e, s);
          else if (this.mode === 'race' && this._countdownRemaining > dt + EPS) {
            // The end-of-tick sample may already include a legal launch at GO.
            this._checkJumpStart(e, s);
          }
        }
      });
      if (this.mode === 'drag' && this._scorer) {
        this._updateModeScoring(dt, list);
      }
      if (this.mode === 'drag' && this._requireStaging && !this._staged) {
        // Start condition: every car seen and (near-)stationary in the
        // beams; stage timeout proceeds anyway (no deadlock on a no-show).
        this._stageWaitSec += dt;
        const staged = this.entries.length > 0 && this.entries.every(
          (e) => e.seen && Math.abs(e.speedKmh) < 5);
        if (staged || this._stageWaitSec >= this._stageTimeoutSec) {
          this._staged = true;
          if (this._tree) this._tree.staged = staged;
          this._emit({ type: 'staged', staged, timeout: !staged });
          this._emit({ ...this.tree, type: 'tree', treeType: this.treeType });
        } else {
          this._refreshStandings();
          this._collectEvents = false;
          return this.standings;
        }
      }
      const remainingBefore = this._countdownRemaining;
      if (this._lastCountdownEmitted === null && this._lightsState === 'ready') {
        this._emit({ type: 'lights', ...this.startLights, atMs: 0 });
      }
      const shown = Math.ceil(remainingBefore);
      if (shown !== this._lastCountdownEmitted && shown > 0) {
        this._lastCountdownEmitted = shown;
        this._emit({ type: 'countdown', seconds: shown, value: shown });
      }
      this._countdownRemaining -= dt;
      this._updateLights();
      this._updateTree();
      if (this._countdownRemaining <= EPS) {
        this._countdownRemaining = 0;
        this.phase = 'running';
        this.raceTimeMs = Math.max(0, dt - remainingBefore) * 1000;
        this._lightsLit = 0;
        this._lightsState = 'out';
        for (const e of this.entries) {
          e.lapStartMs = null; e.invalidLap = false;
          e.wrongWaySec = 0; e.cutSec = 0;
          // Jump-start slowdown runs from lights-out; others start clean.
          // driveThrough rule: the pending DT is the penalty, no slowdown
          // on top of it. Drag fouls are a red light, not a slowdown.
          e.penaltyUntilMs = this.mode === 'race' && e.jumpStart
            && this.penaltiesMode !== 'off'
            && this.startRule !== 'locked' && this.startRule !== 'driveThrough'
            ? PENALTY_SEC * 1000 : -Infinity;
          if (e.jumpStart && this.mode === 'race') e.penaltyReason = 'jumpStart';
          e._mode.dragStartX = e.x; e._mode.dragStartZ = e.z;
          e._mode.dragStartProgress = e.totalProgress;
          e._mode.dragPrevDistM = 0; e._mode.dragPrevMs = 0;
          this._timerReset(e, 0);
        }
        if (this._tree) {
          this._tree.stage = 'green'; this._tree.green = true;
          this._tree.ambers = 0;
          this._emit({ ...this.tree, type: 'tree', treeType: this.treeType });
        }
        this._emit({
          type: 'lights', lit: 0, total: this._lightsTotal, state: 'out', atMs: this.goAtMs,
        });
        this._emit({ type: 'countdown', seconds: 0, value: 0 });
        this._emit({
          type: 'go', seconds: 0, atMs: this.goAtMs, holdSec: this._holdSec, mode: this.mode,
        });
        this._ensureModeStarted();
        this._emit({ type: 'flag', flag: 'green', sector: null });
      }
      this._refreshStandings();
      this._collectEvents = false;
      return this.standings;
    }

    this._ensureModeStarted();
    this.raceTimeMs += dt * 1000;
    this._pending = [];
    this.entries.forEach((e, i) => this._process(e, list[i], dt));
    this._refreshStandings();
    // Flush events after standings so finish/lap carry a fresh position.
    const pending = this._pending;
    this._pending = [];
    for (const ev of pending) {
      const e = this.entries[ev.index];
      if (e && ev.position === undefined) ev.position = e.position;
      this._emit(ev);
    }
    // Scoring after lap/sector events, so a scorer sees gates first.
    this._updateModeScoring(dt, list);

    if (this.mode === 'quali' && this.qualiMs !== null
      && this.raceTimeMs >= this.qualiMs) {
      // AC quali overtime: cars on a flying lap get 120% of the
      // session-best lap to finish it; everyone else is done at the clock.
      if (this._qualiOvertimeDeadlineMs === null) {
        for (const e of this.entries) {
          if (e.lapStartMs === null) e.qualiDone = true;
        }
        this._qualiOvertimeDeadlineMs = this.sessionBestLapMs !== null
          ? this.qualiMs + (this.qualiOvertimePct / 100) * this.sessionBestLapMs
          : this.raceTimeMs;
        if (this._qualiOvertimeDeadlineMs > this.raceTimeMs
          && this.entries.some((e) => !e.qualiDone)) {
          this._emit({
            type: 'qualiOvertime',
            deadlineMs: this._qualiOvertimeDeadlineMs,
          });
        }
      }
      const allDone = this.entries.every((e) => e.qualiDone);
      if (allDone || this.raceTimeMs >= this._qualiOvertimeDeadlineMs) {
        this._finishTimedSession();
      }
    } else if (this.mode === 'practice' && this.practiceMs !== null
      && this.raceTimeMs >= this.practiceMs) {
      this._finishTimedSession();
    } else if (this.mode === 'race') {
      const playerDone = this.hasPlayer
        && this.entries[this.playerIndex].finished;
      const allDone = this.entries.length > 0
        && this.entries.every((e) => e.finished || e.disqualified);
      // After the leader's chequered flag, the rest get the overtime
      // window to finish their lap before being classified as they run.
      const overtimeDone = this._leaderFinishMs !== null
        && this.raceTimeMs >= this._leaderFinishMs + this.raceOverTimeMs;
      if (playerDone || allDone || overtimeDone) this._endSession();
    } else if (this.mode === 'timetrial' && this.totalLaps !== null
      && this.entries.some((e) => e.finished)) {
      this._endSession();
    } else if (SCORE_MODES.has(this.mode) && this._modeSessionDone()) {
      this._finishTimedSession();
    } else if (this.mode === 'drag' && this._dragSessionDone()) {
      this._finishDragSession();
    }

    this._refreshStandings();
    this._collectEvents = false;
    return this.standings;
  }

  // ---- internals -------------------------------------------------------

  _emit(ev) {
    if (ev && typeof ev === 'object' && ev.raceTimeMs === undefined
      && Number.isFinite(this.raceTimeMs)) ev.raceTimeMs = this.raceTimeMs;
    if (typeof this.onEvent === 'function') {
      try { this.onEvent(ev); } catch { /* listener errors must not kill the race */ }
    }
    // Forward director events into the mode scorer (never its own).
    if (this._scorer && !this._scorerFailed && ev?.source !== 'scorer') {
      const fn = this._scorer.handleEvent;
      if (typeof fn === 'function') {
        try { fn.call(this._scorer, ev); } catch { this._disableScorer(); }
      }
    }
  }

  _finishTimedSession() {
    this._refreshStandings();
    for (const e of this._sorted) {
      if (!e.finished) {
        e.finished = true;
        e.finishTimeMs = this.raceTimeMs;
        if (!e.disqualified) e.status = 'finished';
        this._emit({
          type: 'finish', index: e.index, position: e.position,
          finishTimeMs: e.finishTimeMs, bestLapMs: e.bestLapMs,
        });
      }
    }
    this._endSession();
  }

  _endSession() {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    // Unserved DT/SG convert to time on the classification (race only;
    // pending queue is empty in other modes by construction).
    for (const e of this.entries) this._convertPendingAtFinish(e);
    // Classification status: DSQ / finished / classified (still running
    // when the session ended, e.g. a lap down) / DNF (<50% distance).
    for (const e of this.entries) {
      if (e.disqualified) e.status = 'dsq';
      else if (e.finished) e.status = 'finished';
      else if (this.mode === 'race' && this.totalLaps !== null
        && e.totalProgress < this.totalLaps * 0.5) e.status = 'dnf';
      else if (this.mode === 'drag' && !e.finished) e.status = 'dnf';
      else e.status = 'classified';
    }
    this._refreshStandings();
    const pending = this._pending;
    this._pending = [];
    for (const ev of pending) this._emit(ev);
    if (!this._sessionEndEmitted) {
      this._sessionEndEmitted = true;
      this._emit({
        type: 'sessionEnd', mode: this.mode, sessionKind: this.sessionKind,
        standings: this.standings, score: this.score, medal: this.medal,
        targets: this.targets, targetPoints: this.targetPoints,
        championshipPoints: this._championshipPoints(
          this.entries[this.playerIndex]),
        career: this.career, special: this.special,
        eventConfig: this.eventConfig, winnerIndex: this.winnerIndex,
        modeState: this.modeState,
      });
    }
  }

  _displayLap(e) {
    const lap = e.completedLaps + 1;
    return this.totalLaps !== null ? Math.min(lap, this.totalLaps) : lap;
  }

  _penaltyActive(e) { return this.raceTimeMs < e.penaltyUntilMs; }

  _penaltyText(e) {
    if (this._penaltyActive(e)) {
      const left = Math.ceil((e.penaltyUntilMs - this.raceTimeMs) / 1000);
      return e.penaltyReason === 'jumpStart'
        ? `Jump start — slow down (${left}s)`
        : `Track limits — slow down (${left}s)`;
    }
    const p = this._pendingPenalty(e);
    if (!p) return null;
    const lapsLeft = Math.max(0, p.serveByLap - this._displayLap(e));
    const when = lapsLeft > 0 ? `serve within ${lapsLeft} lap${lapsLeft === 1 ? '' : 's'}`
      : 'serve this lap';
    return p.type === 'DT'
      ? `Drive-through penalty — ${when}`
      : `Stop-go penalty ${p.seconds}s — ${when}`;
  }

  // ---- pending DT/SG penalties ------------------------------------------

  _pendingPenalty(e) {
    return e.pendingPenalties.find((p) => p.status === 'pending') ?? null;
  }

  _penaltyView(e, p) {
    return {
      id: p.id, type: p.type, seconds: p.seconds, reason: p.reason,
      lap: p.lap, serveByLap: p.serveByLap,
      lapsLeft: Math.max(0, p.serveByLap - this._displayLap(e)),
      status: p.status,
    };
  }

  _pendingPenaltyView(e) {
    const p = this._pendingPenalty(e);
    return p ? this._penaltyView(e, p) : null;
  }

  // Queue a DT/SG to be served in the pits (race only, penalties on).
  // seconds: SG = stationary hold; DT = conversion seconds if unserved.
  // Returns the penalty record, or null when penalties do not apply.
  _issuePenalty(e, type, reason, seconds, opts = {}) {
    if (this.mode !== 'race' || this.penaltiesMode === 'off' || e.disqualified) {
      return null;
    }
    const p = {
      id: ++this._penaltySeq,
      type,
      seconds: type === 'SG' ? clamp(finite(seconds, 10), 1, 60)
        : clamp(finite(seconds, 20), 1, 120),
      reason,
      lap: this._displayLap(e),
      serveByLap: this._displayLap(e) + this.penaltyServeLaps,
      status: 'pending',
      // Only a pit visit that STARTS after issue can serve it: a DT
      // earned mid-lane (or on the grid) needs a fresh traversal.
      minVisitSeq: e.pitVisitSeq + 1,
      escalated: !!opts.escalated,
      issuedMs: this.raceTimeMs,
    };
    e.pendingPenalties.push(p);
    e.penalties.push({
      type, seconds: p.seconds, reason, lap: p.lap,
      serveByLap: p.serveByLap, status: 'pending', id: p.id,
    });
    return p;
  }

  // Public race-control API: issuePenalty(i, 'DT'|'SG'|'TIME', {seconds, reason}).
  issuePenalty(index, type = 'DT', opts = {}) {
    const e = this.entries[index ?? this.playerIndex];
    if (!e || this.mode !== 'race' || this.penaltiesMode === 'off') return null;
    const t = String(type).toLowerCase().replace(/[\s_-]/g, '');
    const reason = opts.reason || 'raceControl';
    if (t === 'time') {
      const seconds = clamp(finite(opts.seconds, 5), 0, 300);
      e.penaltyTimeSec += seconds;
      e.penalties.push({ type: 'TIME', seconds, reason, lap: this._displayLap(e) });
      this._emit({ type: 'penalty', index: e.index, seconds, reason, lap: this._displayLap(e) });
      return { type: 'TIME', seconds, reason };
    }
    const kind = (t === 'sg' || t === 'stopgo') ? 'SG' : 'DT';
    const p = this._issuePenalty(e, kind, reason,
      opts.seconds ?? (kind === 'SG' ? 10 : 20));
    if (p) {
      this._emit({
        type: 'penalty', index: e.index, seconds: p.seconds, reason,
        driveThrough: kind === 'DT', stopGo: kind === 'SG',
        serveByLap: p.serveByLap, lap: p.lap,
      });
    }
    return p ? this._penaltyView(e, p) : null;
  }

  _servePenalty(e, p, via) {
    p.status = 'served';
    const rec = e.penalties.find((r) => r.id === p.id);
    if (rec) rec.status = 'served';
    this._pending.push({
      type: 'penaltyServed', index: e.index, penaltyType: p.type,
      seconds: p.seconds, reason: p.reason, via, lap: this._displayLap(e),
    });
    this._pending.push({ type: 'penaltyCleared', index: e.index, penaltyType: p.type });
  }

  _convertPenalty(e, p, why) {
    if (p.status !== 'pending') return;
    p.status = 'converted';
    const seconds = p.type === 'DT' ? p.seconds : p.seconds + 20;
    e.penaltyTimeSec += seconds;
    const rec = e.penalties.find((r) => r.id === p.id);
    if (rec) { rec.status = 'converted'; rec.convertedSeconds = seconds; }
    this._pending.push({
      type: 'penaltyConverted', index: e.index, penaltyType: p.type,
      seconds, reason: p.reason, why, lap: this._displayLap(e),
    });
  }

  // Deadline ladder, checked on lap completion and pit exit: DT unserved
  // past serveByLap escalates to SG 10 s (fresh window); SG unserved past
  // its window converts to time. Deferred while the car is in the lane on
  // an eligible visit — the traversal/hold in progress may still serve it.
  _checkPenaltyDeadlines(e) {
    if (this.mode !== 'race') return;
    for (const p of [...e.pendingPenalties]) {
      if (p.status !== 'pending') continue;
      if (e.completedLaps < p.serveByLap) continue;
      if (e.inPit && e.pitVisitSeq >= p.minVisitSeq) continue;
      if (p.type === 'DT' && !p.escalated) {
        p.status = 'superseded';
        const rec = e.penalties.find((r) => r.id === p.id);
        if (rec) rec.status = 'superseded';
        const sg = this._issuePenalty(e, 'SG', p.reason, 10, { escalated: true });
        this._pending.push({
          type: 'penaltyEscalated', index: e.index, from: 'DT', to: 'SG',
          seconds: 10, reason: p.reason,
          serveByLap: sg ? sg.serveByLap : null, lap: this._displayLap(e),
        });
        if (sg) {
          this._pending.push({
            type: 'penalty', index: e.index, seconds: 10, reason: p.reason,
            stopGo: true, escalated: true, serveByLap: sg.serveByLap,
            lap: this._displayLap(e),
          });
        }
      } else {
        this._convertPenalty(e, p, 'unserved');
      }
    }
  }

  _convertPendingAtFinish(e) {
    for (const p of e.pendingPenalties) {
      if (p.status === 'pending') this._convertPenalty(e, p, 'finish');
    }
  }

  // ---- pit stop requests --------------------------------------------------

  // Queue service for the next stop in the box (AC quick-pit menu).
  // plan null = default tyre change. Returns normalised plan + duration.
  requestPitStop(index, plan) {
    const e = this.entries[index ?? this.playerIndex];
    if (!e) return null;
    e.pitPlan = normalizePitPlan(plan);
    return {
      plan: { ...e.pitPlan, repair: { ...e.pitPlan.repair } },
      durationSec: pitServiceDurationSec(e.pitPlan, this.pitServiceRates),
    };
  }

  clearPitRequest(index) {
    const e = this.entries[index ?? this.playerIndex];
    if (e) { e.pitPlan = null; e.pitPlanRef = undefined; }
  }

  pitInfo(index) {
    const info = this.lapInfo(index);
    if (!info) return null;
    return {
      inPit: info.inPit, pitState: info.pitState, inPitBox: info.inPitBox,
      pitLimiter: info.pitLimiter, pitSpeedLimitKmh: info.pitSpeedLimitKmh,
      pitSpeeding: info.pitSpeeding, pitHold: info.pitHold,
      pitRelease: info.pitRelease,
      serviceRemainingSec: info.pitServiceRemainingSec,
      serviceTotalSec: info.pitServiceTotalSec,
      serviceKind: info.pitServiceKind, plan: info.pitPlan,
      stops: info.pitStops, visits: info.pitVisits,
      entryDistM: info.pitEntryDistM, dsM: info.pitDsM,
      pendingPenalty: info.pendingPenalty,
      geometry: { ...this.pit },
    };
  }

  // Game "Back to pits" teleport: next sample is a spawn, not a traversal
  // (no DT credit for driving out), service aborts, lap invalidated.
  onBackToPits(index) {
    const e = this.entries[index ?? this.playerIndex];
    if (!e) return false;
    if (e.pitPhase !== 'none') {
      // Direct emit: called from the game between updates, where the
      // _pending queue would be reset before flushing.
      this._emit({
        type: 'pitStopAborted', index: e.index, kind: e.pitPhase,
        reason: 'backToPits',
      });
      e.pitPhase = 'none';
      e.pitPhaseRemainingSec = 0;
    }
    e.pitTeleport = true;
    e.pitState = 'out';
    e.inPit = false;
    e.inPitBox = false;
    e.pitLimiter = false;
    e.pitStoppedInLane = false;
    e.cutSec = 0;
    e.wrongWaySec = 0;
    e.stoppedSec = 0;
    if (e.lapStartMs !== null) e.invalidLap = true;
    return true;
  }

  _pitEntryDistM(e) {
    if (e.pitDsM === null) return null;
    if (e.inPit) return 0;
    let d = this.pit.entryDs - e.pitDsM;
    if (d < 0) d += this.lengthM;
    return Math.round(d);
  }

  // Geometric + surface inPit with hysteresis. Returns the raw readings
  // so _updatePit can run transitions; pure given (s, wasInPit).
  _pitReading(s, wasInPit) {
    const g = this.pit;
    const ds = signedDsM(s.progress, this.lengthM);
    const pitLat = s.lateralKnown ? s.lateral * g.side : null;
    const latPad = wasInPit ? 1.2 : 0;
    const dsPad = wasInPit ? 15 : 0;
    const geometric = pitLat !== null
      && ds >= g.entryDs - dsPad && ds <= g.exitDs + dsPad
      && pitLat >= g.latMin - latPad && pitLat <= g.latMax + latPad;
    // Sampler is authoritative when it says pit (sparse/mismatched
    // geometry must not veto it); a state hint counts only near the lane.
    const hinted = s.inPitHint === true
      && ds >= g.entryDs - 60 && ds <= g.exitDs + 60;
    const inPit = geometric || s.surface === 'pit' || hinted;
    const inBox = inPit && Math.abs(ds - g.boxDs) <= g.boxHalfM
      && (pitLat === null
        || (pitLat >= g.latMin - 1.0 && pitLat <= g.latMax + 1.5));
    return { ds, pitLat, geometric, inPit, inBox };
  }

  // Pit lane + stop state machine, run per sample (spawn=true for grid /
  // first sight / teleport: detection only, no traversal credit, no timer).
  _updatePit(e, s, dt, spawn = false) {
    const g = this.pit;
    const r = this._pitReading(s, e.inPit);
    const wasInPit = e.inPit;
    const wasInBox = e.inPitBox;
    const speed = Math.abs(s.speedKmh);

    // State-carried pit request (game wiring): new object = new request.
    if (s.pitPlan !== undefined && s.pitPlan !== e.pitPlanRef) {
      e.pitPlanRef = s.pitPlan;
      if (s.pitPlan) e.pitPlan = normalizePitPlan(s.pitPlan === true ? null : s.pitPlan);
    }

    if (r.inPit && !wasInPit) {
      // --- entry transition ---
      e.pitVisitSeq += 1;
      e.pitVisits += 1;
      e.pitEntryMs = this.raceTimeMs;
      e.pitMaxDsM = r.ds;
      e.pitStoppedSec = 0;
      e.pitStoppedInLane = false;
      e.pitServicedVisit = false;
      e.pitSpeedingSec = 0;
      // Genuine entry: came from just before the entry line, already on
      // the pit side (entry blend). Spawn/teleport/mid-lane cut-in: no.
      e.pitEnteredViaEntry = !spawn && !e.pitTeleport
        && e.pitPrevDsM !== null
        && e.pitPrevDsM < g.entryDs + 45 && e.pitPrevDsM > g.entryDs - 200
        && r.ds < g.entryDs + 70
        && (e.pitPrevLateralM === null || e.pitPrevLateralM > g.latMin - 7);
      e.pitState = r.inBox ? 'inBox' : 'inLane';
      if (!spawn) {
        this._pending.push({
          type: 'pitEnter', index: e.index, dsM: Math.round(r.ds),
          viaEntry: e.pitEnteredViaEntry, lap: this._displayLap(e),
        });
      }
    } else if (!r.inPit && wasInPit) {
      // --- exit transition ---
      const visitSec = e.pitEntryMs !== null
        ? (this.raceTimeMs - e.pitEntryMs) / 1000 : null;
      e.lastPitLaneSec = visitSec;
      if (visitSec !== null) e.totalPitTimeSec += visitSec;
      if (e.pitPhase !== 'none') this._abortPitPhase(e, 'leftLane');
      // Drive-through served: eligible visit, entered at the entry,
      // traversed to (near) the exit, never stopped, left forwards.
      const dtPenalty = e.pendingPenalties.find((p) => p.status === 'pending'
        && p.type === 'DT' && e.pitVisitSeq >= p.minVisitSeq);
      const traversed = e.pitEnteredViaEntry && !e.pitStoppedInLane
        && e.pitMaxDsM !== null && e.pitMaxDsM >= g.exitDs - 30
        && (e.pitPrevDsM === null || e.pitPrevDsM >= g.exitDs - 45)
        && r.ds >= (e.pitPrevDsM ?? r.ds) - 10;
      let served = false;
      if (dtPenalty && traversed && !spawn) {
        this._servePenalty(e, dtPenalty, 'driveThrough');
        served = true;
      }
      e.pitState = 'out';
      e.pitEntryMs = null;
      if (!spawn) {
        this._pending.push({
          type: 'pitExit', index: e.index,
          visitSec: visitSec !== null ? Math.round(visitSec * 10) / 10 : null,
          stopped: e.pitStoppedInLane, servedPenalty: served,
          lap: this._displayLap(e),
        });
      }
      e.pitStoppedInLane = false;
      // Deadline deferred while in the lane lands now if still unserved.
      if (!spawn) this._checkPenaltyDeadlines(e);
    }

    e.inPit = r.inPit;
    e.inPitBox = r.inBox;
    e.pitDsM = Math.round(r.ds * 10) / 10;
    e.pitLateralM = r.pitLat !== null ? Math.round(r.pitLat * 10) / 10 : null;
    if (r.inPit && (e.pitMaxDsM === null || r.ds > e.pitMaxDsM)) {
      e.pitMaxDsM = r.ds;
    }
    e.pitTeleport = false;

    // Limiter flag (game enforces the cap; director flags + penalises).
    const limiter = r.inPit;
    if (limiter !== e.pitLimiter) {
      e.pitLimiter = limiter;
      if (!spawn) {
        this._pending.push({
          type: 'pitLimiter', index: e.index, active: limiter,
          speedKmh: this.pitSpeedKmh,
        });
      }
    }
    e.pitSpeeding = r.inPit && speed > this.pitSpeedKmh + 2;

    if (spawn) {
      e.pitPrevDsM = r.ds;
      e.pitPrevLateralM = r.pitLat;
      return;
    }

    if (r.inBox && !wasInBox && r.inPit) {
      this._pending.push({ type: 'pitBoxEnter', index: e.index });
      if (e.pitPhase === 'none' && e.pitState !== 'released') e.pitState = 'inBox';
    }

    // Stopped-in-lane tracking: voids a drive-through (recon: stopping
    // invalidates DT serving). Brief crawl <0.5 s does not.
    if (r.inPit && speed < 5) {
      e.pitStoppedSec += dt;
      if (e.pitStoppedSec > 0.5) e.pitStoppedInLane = true;
    } else {
      e.pitStoppedSec = 0;
    }

    // --- stop machine ---
    const stoppedInBox = r.inBox && speed < 3;
    if (e.pitPhase !== 'none') {
      if (!r.inBox) {
        this._abortPitPhase(e, 'leftBox');
      } else if (stoppedInBox) {
        e.pitPhaseRemainingSec -= dt;
        if (e.pitPhaseRemainingSec <= 0) this._completePitPhase(e);
      }
      // Moving inside the box pauses the timer (game should pitHold).
    } else if (stoppedInBox && e.pitState !== 'released') {
      this._maybeStartPitPhase(e);
    }
    if (e.pitPhase === 'none' && r.inPit) {
      if (e.pitState === 'released' && (speed > 5 || !r.inBox)) {
        e.pitState = 'exiting';
      } else if (e.pitState !== 'released' && e.pitState !== 'exiting') {
        e.pitState = r.inBox ? 'inBox' : 'inLane';
      } else if (e.pitState === 'exiting' && r.inBox && speed < 3) {
        e.pitState = 'inBox'; // stopped again after release
      }
    }

    // Pit-lane speeding ladder (grace to brake to the limiter on entry;
    // once per visit): 1st +5 s, 2nd drive-through, 3rd+ stop-go 10 s.
    if (r.inPit && speed > this.pitSpeedKmh + 5
      && e.pitEntryMs !== null && this.raceTimeMs - e.pitEntryMs > 750
      && e.pitSpeedingVisit !== e.pitVisitSeq) {
      e.pitSpeedingSec += dt;
      if (e.pitSpeedingSec > 1.0) {
        e.pitSpeedingSec = 0;
        e.pitSpeedingVisit = e.pitVisitSeq;
        this._pitSpeedingOffence(e);
      }
    } else if (!r.inPit || speed <= this.pitSpeedKmh + 5) {
      e.pitSpeedingSec = 0;
    }

    e.pitPrevDsM = r.ds;
    e.pitPrevLateralM = r.pitLat;
  }

  _pitSpeedingOffence(e) {
    const lap = this._displayLap(e);
    if (this.mode !== 'race' || this.penaltiesMode === 'off') {
      this._pending.push({
        type: 'penalty', index: e.index, seconds: 5,
        reason: 'pitSpeeding', lap,
      });
      return;
    }
    e.offenceCounts.pitSpeeding = (e.offenceCounts.pitSpeeding || 0) + 1;
    const n = e.offenceCounts.pitSpeeding;
    if (n === 1) {
      e.penaltyTimeSec += 5;
      e.penalties.push({ type: 'TIME', seconds: 5, reason: 'pitSpeeding', lap });
      this._pending.push({
        type: 'penalty', index: e.index, seconds: 5, reason: 'pitSpeeding', lap,
      });
    } else if (n === 2) {
      const p = this._issuePenalty(e, 'DT', 'pitSpeeding', 20);
      this._pending.push({
        type: 'penalty', index: e.index, seconds: 20, reason: 'pitSpeeding',
        driveThrough: true, serveByLap: p?.serveByLap, lap,
      });
    } else {
      const p = this._issuePenalty(e, 'SG', 'pitSpeeding', 10);
      this._pending.push({
        type: 'penalty', index: e.index, seconds: 10, reason: 'pitSpeeding',
        stopGo: true, serveByLap: p?.serveByLap, lap,
      });
    }
  }

  // Stopped in the box: stop-go hold first (no service during it), then
  // requested/auto service. Neither pending = just parked, no timer.
  _maybeStartPitPhase(e) {
    const sg = e.pendingPenalties.find((p) => p.status === 'pending'
      && p.type === 'SG' && e.pitVisitSeq >= p.minVisitSeq);
    if (sg) {
      e.pitPhase = 'stopGo';
      e.pitPhaseTotalSec = sg.seconds;
      e.pitPhaseRemainingSec = sg.seconds;
      e.pitState = 'stopGo';
      this._pending.push({
        type: 'pitServiceStart', index: e.index, kind: 'stopGo',
        durationSec: sg.seconds, reason: sg.reason,
      });
      return;
    }
    const plan = e.pitPlan
      || (this.pitAutoService && !e.pitServicedVisit ? normalizePitPlan(null) : null);
    if (!plan) return;
    const duration = pitServiceDurationSec(plan, this.pitServiceRates);
    if (duration <= 0) return;
    e.pitPhase = 'servicing';
    e.pitPhaseTotalSec = duration;
    e.pitPhaseRemainingSec = duration;
    e.pitState = 'servicing';
    e._servicingPlan = plan;
    this._pending.push({
      type: 'pitServiceStart', index: e.index, kind: 'service',
      durationSec: duration,
      plan: { ...plan, repair: { ...plan.repair } },
    });
  }

  _completePitPhase(e) {
    const kind = e.pitPhase;
    const total = e.pitPhaseTotalSec;
    e.pitPhase = 'none';
    e.pitPhaseRemainingSec = 0;
    e.pitPhaseTotalSec = 0;
    e.lastPitStopSec = total;
    if (kind === 'stopGo') {
      const sg = e.pendingPenalties.find((p) => p.status === 'pending'
        && p.type === 'SG' && e.pitVisitSeq >= p.minVisitSeq);
      if (sg) this._servePenalty(e, sg, 'stopGo');
      // Service may follow in the same stop (sequential, never overlap).
      e.pitState = 'inBox';
      this._maybeStartPitPhase(e);
      if (e.pitPhase === 'none') {
        e.pitState = 'released';
        this._pending.push({ type: 'pitRelease', index: e.index, kind });
      }
      return;
    }
    const plan = e._servicingPlan || normalizePitPlan(null);
    e._servicingPlan = null;
    e.pitStops += 1;
    e.pitServicedVisit = true;
    e.lastService = { ...plan, repair: { ...plan.repair }, durationSec: total };
    if (e.pitPlan === plan) e.pitPlan = null; // request consumed
    e.pitState = 'released';
    this._pending.push({
      type: 'pitServiceComplete', index: e.index, durationSec: total,
      service: { ...plan, repair: { ...plan.repair } }, stops: e.pitStops,
    });
    this._pending.push({ type: 'pitRelease', index: e.index, kind });
  }

  _abortPitPhase(e, reason) {
    const kind = e.pitPhase;
    e.pitPhase = 'none';
    e.pitPhaseRemainingSec = 0;
    e.pitPhaseTotalSec = 0;
    e._servicingPlan = null; // requested plan survives for a retry stop
    if (e.inPit) e.pitState = e.inPitBox ? 'inBox' : 'inLane';
    this._pending.push({
      type: 'pitStopAborted', index: e.index, kind, reason,
    });
  }

  _sector(e) {
    if (this.checkpoints.length) {
      return clamp(e.sectorHits, 0, this.checkpoints.length);
    }
    return Math.floor(frac(e.progress) * 3) % 3;
  }

  _timerReset(e, nowMs) {
    try { e.timer?.reset?.(nowMs); } catch { /* timer is advisory */ }
  }

  _timerValue(e, name) {
    const t = e.timer;
    if (!t) return null;
    try {
      const v = typeof t[name] === 'function' ? t[name](this.raceTimeMs) : t[name];
      return finite(v);
    } catch { return null; }
  }

  _currentLapMs(e) {
    if (this.phase === 'countdown') return 0;
    if (e.lapStartMs !== null) return Math.max(0, this.raceTimeMs - e.lapStartMs);
    // Out-lap / run from grid to the line: timer's count, else session clock.
    const fromTimer = this._timerValue(e, 'currentLapMs');
    return fromTimer !== null && fromTimer > 0 ? fromTimer : this.raceTimeMs;
  }

  _deltaMs(e) {
    if (e.bestLapMs === null || e.lapStartMs === null) return null;
    const fromTimer = this._timerValue(e, 'deltaMs');
    if (fromTimer !== null) return clamp(fromTimer, -30000, 30000);
    // Fallback: elapsed vs best lap scaled by progress through the lap.
    return clamp(
      this._currentLapMs(e) - e.bestLapMs * frac(e.progress), -30000, 30000);
  }

  // Normalise one vehicle state; sample the track for anything missing.
  _sample(state, e) {
    if (!state || typeof state !== 'object') return null;
    let progress = finite(state.progress ?? state.surface?.progress
      ?? state.sample?.progress);
    let lateral = finite(state.lateral ?? state.surface?.lateral
      ?? state.sample?.lateral);
    let surface = typeof state.surface === 'string' ? state.surface
      : (state.surface?.surface ?? state.sample?.surface ?? null);
    if ((progress === null || lateral === null)
      && finite(state.x) !== null && finite(state.z) !== null
      && typeof this.track.sampleSurface === 'function') {
      try {
        const s = this.track.sampleSurface(state.x, state.z);
        if (s) {
          if (progress === null) progress = finite(s.progress);
          if (lateral === null) lateral = finite(s.lateral);
          if (surface === null) surface = s.surface ?? null;
        }
      } catch { /* keep whatever the state carried */ }
    }
    if (progress === null) return null;
    if (progress > 1.5) progress /= this.lengthM; // metres, not fraction
    let speedKmh = finite(state.speedKmh);
    if (speedKmh === null && finite(state.speedMs) !== null) {
      speedKmh = state.speedMs * 3.6;
    }
    if (speedKmh === null && finite(state.vx) !== null && finite(state.vz) !== null) {
      speedKmh = Math.hypot(state.vx, state.vz) * 3.6;
    }
    return {
      progress: frac(progress),
      lateral: lateral ?? 0,
      lateralKnown: lateral !== null,
      surface,
      speedKmh: speedKmh ?? e.speedKmh,
      x: finite(state.x), z: finite(state.z),
      inPitHint: state.inPit ?? state.inPitLane ?? null,
      pitPlan: state.pitPlan ?? state.pitRequest,
    };
  }

  _nextCheckpointAfter(totalProgress) {
    // Smallest checkpoint position (absolute, unwrapped) ahead of here.
    let best = Infinity;
    for (const cp of this.checkpoints) {
      const k = Math.floor(totalProgress - cp) + 1;
      const cand = cp + k;
      if (cand > totalProgress + 1e-4 && cand < best) best = cand;
    }
    return best;
  }

  _updateLights() {
    if (this._lightsTotal <= 0 || this.phase !== 'countdown') return;
    const elapsed = this.countdownElapsedSec;
    let lit, state;
    if (this._lightsReadySec !== null && this._lightsReadySec !== undefined) {
      // AC pacing: housing dark through get-ready, then one red per interval.
      const t = elapsed + EPS - this._lightsReadySec;
      lit = t < 0 ? 0 : clamp(Math.floor(t / this._lightsIntervalSec) + 1, 1, this._lightsTotal);
      state = t < 0 ? 'ready' : lit === this._lightsTotal ? 'hold' : 'red';
    } else {
      const lightsPhase = Math.max(0.01, this._countdownTotal - this._holdSec);
      // Explicit countdownSec: reds fill evenly; all lit through the hold.
      lit = clamp(
        Math.floor(((elapsed + EPS) / lightsPhase) * this._lightsTotal) + 1,
        1, this._lightsTotal);
      state = elapsed + EPS >= lightsPhase ? 'hold' : 'red';
    }
    if (lit !== this._lightsLit || state !== this._lightsState) {
      this._lightsLit = lit;
      this._lightsState = state;
      this._emit({ type: 'lights', lit, total: this._lightsTotal, state, atMs: elapsed * 1000 });
    }
  }

  _checkJumpStart(e, s) {
    if (e.jumpStart || e.gridProgress === null) return;
    let du = s.progress - e.gridProgress;
    if (du < -0.5) du += 1;
    else if (du > 0.5) du -= 1;
    // Forward creep >0.5 m before lights-out (AC/ACC tolerance ~0.3 m;
    // 0.5 keeps a held car settling on its brakes out of trouble).
    if (du * this.lengthM <= 0.5) return;
    e.jumpStart = true;
    let seconds = 0;
    if (this.penaltiesMode !== 'off') {
      if (this.startRule === 'driveThrough') {
        seconds = this.totalLaps !== null && this.totalLaps <= 3 ? 10 : 20;
      } else if (this.startRule === 'time5') seconds = 5;
      else if (this.startRule === 'teleport') seconds = 30;
    }
    let serveByLap = null;
    if (seconds > 0 && this.startRule === 'driveThrough') {
      // Pending drive-through to actually serve; `seconds` is only the
      // conversion if it is still unserved at the deadline/finish.
      const p = this._issuePenalty(e, 'DT', 'jumpStart', seconds);
      serveByLap = p ? p.serveByLap : null;
    } else if (seconds > 0) {
      e.penaltyTimeSec += seconds;
      e.penalties.push({
        type: 'TIME', seconds, reason: 'jumpStart', lap: 1,
      });
    }
    this._emit({ type: 'jumpStart', index: e.index, seconds });
    if (seconds > 0) {
      this._emit({
        type: 'penalty', index: e.index, seconds, reason: 'jumpStart', lap: 1,
        driveThrough: this.startRule === 'driveThrough', serveByLap,
      });
    }
  }

  _placeOnGrid(e, s) {
    e.progress = s.progress;
    e.lateral = s.lateral;
    e.surface = s.surface;
    if (s.x !== null) e.x = s.x;
    if (s.z !== null) e.z = s.z;
    e.speedKmh = s.speedKmh;
    e.x = s.x; e.z = s.z;
    e.maxSpeedKmh = Math.max(e.maxSpeedKmh, Math.abs(s.speedKmh));
    // Spawn/grid placement: pit detection only (no traversal credit).
    this._updatePit(e, s, 0, true);
    if (!e.seen) {
      e.seen = true;
      e.gridProgress = s.progress;
      e.offset = s.progress > 0.5 ? -1 : 0; // gridded behind the line
      e.sectorHits = e.offset < 0 ? 0
        : this.checkpoints.filter((cp) => cp < s.progress).length;
    }
    e.totalProgress = e.offset + e.progress;
    e.nextCpAbs = this._nextCheckpointAfter(e.totalProgress);
  }

  _invalidate(e, reason, withPenalty) {
    const fresh = !e.invalidLap || this.raceTimeMs >= e.penaltyUntilMs;
    e.invalidLap = true;
    if (!fresh) return;
    this._pending.push({
      type: 'invalid', index: e.index, reason, lap: this._displayLap(e),
    });
    if (!withPenalty) return;
    e.cuts += 1;
    // AC: gas-cut slowdown is a race penalty; P/Q/TT just lose the lap.
    if (this.mode !== 'race' || this.penaltiesMode === 'off') return;
    e.warnings += 1;
    e.penaltyUntilMs = this.raceTimeMs + PENALTY_SEC * 1000;
    e.penaltyReason = reason;
    e.slowSec = 0;
    this._pending.push({
      type: 'penalty', index: e.index, seconds: PENALTY_SEC, reason,
      slowdown: true, warnings: e.warnings, lap: this._displayLap(e),
    });
    // Track-limits ladder: every 4th warning (3rd strict) escalates —
    // 1st drive-through, 2nd stop-go 10 s, 3rd+ stop-go 20 s — each to
    // actually serve in the pits within penaltyServeLaps laps.
    const threshold = this.penaltiesMode === 'strict' ? 3 : 4;
    if (e.warnings % threshold === 0) {
      e.offenceCounts.trackLimits = (e.offenceCounts.trackLimits || 0) + 1;
      const n = e.offenceCounts.trackLimits;
      const kind = n === 1 ? 'DT' : 'SG';
      const seconds = n === 1 ? 20 : n === 2 ? 10 : 20;
      const p = this._issuePenalty(e, kind, 'trackLimits', seconds);
      this._pending.push({
        type: 'penalty', index: e.index, seconds,
        reason: 'trackLimits', driveThrough: kind === 'DT',
        stopGo: kind === 'SG', serveByLap: p ? p.serveByLap : null,
        warnings: e.warnings, lap: this._displayLap(e),
      });
    }
  }

  _disqualify(e, reason) {
    if (e.disqualified) return;
    e.disqualified = true;
    e.dsqReason = reason;
    e.status = 'dsq';
    e.flag = 'black';
    this._pending.push({ type: 'disqualified', index: e.index, reason });
    this._pending.push({
      type: 'flag', flag: 'black', index: e.index, sector: null,
    });
  }

  _process(e, state, dt) {
    const s = this._sample(state, e);
    if (!s) return;
    if (this.mode === 'race' && e.reactionMs === null
      && Math.abs(s.speedKmh) > 8) {
      e.reactionMs = this.raceTimeMs;
    }
    if (!e.seen) {
      this._placeOnGrid(e, s);
      this._feedTimer(e, s.progress);
      return;
    }

    const prev = e.progress;
    const p = s.progress;
    let du = p - prev; // wrapped delta in (-0.5, 0.5]
    if (du < -0.5) du += 1;
    else if (du > 0.5) du -= 1;
    const crossedForward = prev - p > 0.5;
    const crossedBackward = p - prev > 0.5;

    e.lateral = s.lateral;
    e.surface = s.surface;
    if (s.x !== null) e.x = s.x;
    if (s.z !== null) e.z = s.z;
    e.speedKmh = s.speedKmh;
    e.maxSpeedKmh = Math.max(e.maxSpeedKmh, Math.abs(s.speedKmh));
    // Pit lane / stop machine / limiter / DT-SG serving. Runs before cut
    // + wrong-way checks so their pit exemptions read live inPit.
    this._updatePit(e, s, dt);

    // A progress jump far beyond what the car's speed explains is a cut
    // (or a teleport): the lap is invalid and any checkpoint inside the
    // jumped interval does NOT count as hit.
    const speedMs = Math.abs(s.speedKmh) / 3.6;
    const expected = dt > 0 ? (speedMs * dt) / this.lengthM : 0;
    const jumpThreshold = Math.max(0.01, expected * 2.5 + 0.002);
    const jumpForward = du > jumpThreshold;
    const jumpBackward = du < -jumpThreshold;
    if (jumpForward) this._invalidate(e, 'jump', true);
    else if (jumpBackward) this._invalidate(e, 'jump', false); // respawn: no gain

    // Checkpoint hits on normal forward movement only.
    if (du > 0 && !jumpForward && this.checkpoints.length) {
      const target = e.totalProgress + du;
      while (e.nextCpAbs <= target + 1e-9) {
        e.sectorHits = Math.min(e.sectorHits + 1, this.checkpoints.length);
        e.nextCpAbs = this._nextCheckpointAfter(e.nextCpAbs + 1e-4);
      }
    }

    // Track limits: beyond the edge (kerbs are track; ~2 tyres out allowed,
    // so centre past halfWidth + ~1 m) or on grass/gravel, at speed while
    // still gaining progress. A spin into the runoff gains nothing and a
    // slow excursion has already surrendered the advantage — neither counts.
    // The pit lane is never a cut.
    const width = finite(this.track.width ?? this.config.trackWidth, 0);
    const latThreshold = width > 0 ? width / 2 + 1.0 : 24;
    const offSurface = s.surface === 'grass' || s.surface === 'gravel'
      || s.surface === 'sand' || s.surface === 'runoff';
    // Pit entry/exit blend diagonals (track.js draws them ~55 m either
    // side of the lane) are not cuts either: on the pit side, inside the
    // extended window, no further out than the lane's outer edge.
    const pitBlend = e.pitDsM !== null && e.pitLateralM !== null
      && e.pitDsM >= this.pit.entryDs - 60 && e.pitDsM <= this.pit.exitDs + 60
      && e.pitLateralM > this.pit.halfWidth - 0.5
      && e.pitLateralM <= this.pit.latMax + 2;
    const offTrack = !e.inPit && !pitBlend
      && (offSurface || Math.abs(s.lateral) > latThreshold);
    if (offTrack && du > 0 && s.speedKmh > 50) {
      e.cutSec += dt;
      if (e.cutSec > 0.4) this._invalidate(e, 'cut', true);
    } else {
      e.cutSec = Math.max(0, e.cutSec - dt * 2);
    }

    // Give-back: slowing right down clears the slowdown early (advantage
    // surrendered), as AC's gas-cut releasing once you have slowed enough.
    if (this._penaltyActive(e) && e.penaltyReason !== 'jumpStart'
      && Math.abs(s.speedKmh) < 55) {
      e.slowSec += dt;
      if (e.slowSec > 0.6 && this.raceTimeMs > 1000) {
        e.penaltyUntilMs = this.raceTimeMs;
        e.slowSec = 0;
        this._pending.push({ type: 'penaltyCleared', index: e.index });
      }
    } else {
      e.slowSec = 0;
    }

    // Stopped/spun car on track -> yellow sector (not at the start, not
    // in the pits, only after the car has actually been up to speed).
    if (!e.finished && !e.inPit && this.raceTimeMs > 20000
      && e.maxSpeedKmh > 80 && Math.abs(s.speedKmh) < 10) {
      e.stoppedSec += dt;
    } else {
      e.stoppedSec = Math.max(0, e.stoppedSec - dt * 2);
    }

    // Wrong way: progress shrinking at speed, sustained (not a spin/
    // reverse, and never in the pit lane — reversing into a box is legal).
    if (du < -1e-6 && s.speedKmh > 15 && !crossedBackward && !e.inPit) {
      e.wrongWaySec += dt;
      e.wrongWayDistM += -du * this.lengthM;
    } else {
      e.wrongWaySec = Math.max(0, e.wrongWaySec - dt * 2);
      if (du > 0) e.wrongWayDistM = Math.max(0, e.wrongWayDistM - du * this.lengthM);
    }
    const wrongWay = e.wrongWaySec > 1.2;
    if (wrongWay !== e.wrongWay) {
      e.wrongWay = wrongWay;
      this._pending.push({ type: 'wrongWay', index: e.index, wrongWay });
      if (wrongWay) this._invalidate(e, 'wrongWay', false);
    }
    // Black flag: still going the wrong way after 100 m / 5 s in a race.
    if (this.mode === 'race' && this.penaltiesMode !== 'off'
      && e.wrongWayDistM > 100 && e.wrongWaySec > 5) {
      this._disqualify(e, 'wrongWay');
    }

    let lapEvent = null;
    if (crossedForward) {
      const lineAbs = e.offset + 1;
      const missedCheckpoint = this.checkpoints.length > 0
        && e.nextCpAbs <= lineAbs + 1e-9;
      if (missedCheckpoint) {
        // Lap not counted: offset stays, totalProgress drops back a lap,
        // timing restarts from the line for a clean attempt.
        this._invalidate(e, 'checkpoint', true);
        e.totalProgress = e.offset + p;
        e.sectorHits = this.checkpoints.filter((cp) => cp < p).length;
        e.nextCpAbs = this._nextCheckpointAfter(e.totalProgress);
        e.prevLapStartMs = e.lapStartMs;
        e.lapStartMs = this.raceTimeMs;
        e.lastCrossingMs = this.raceTimeMs;
        e.lastCrossingCompleted = false;
        e.invalidLap = false; // new lap starts clean; penalty still runs
        e.cutSec = 0;
      } else {
        e.offset += 1;
        e.totalProgress = e.offset + p;
        const wasInvalid = e.invalidLap;
        let lapTimeMs = null;
        if (e.lapStartMs !== null) {
          lapTimeMs = this.raceTimeMs - e.lapStartMs;
          e.completedLaps += 1;
          e.lastLapMs = lapTimeMs;
          const isBest = !wasInvalid && lapTimeMs > 0
            && (e.bestLapMs === null || lapTimeMs < e.bestLapMs);
          if (isBest) e.bestLapMs = lapTimeMs;
          e.lapHistory.push({
            lap: e.completedLaps, lapTimeMs, invalid: wasInvalid,
            best: isBest,
          });
          if (!wasInvalid && lapTimeMs > 0
            && (this.sessionBestLapMs === null
              || lapTimeMs < this.sessionBestLapMs)) {
            this.sessionBestLapMs = lapTimeMs;
            this.sessionBestIndex = e.index;
            this._pending.push({
              type: 'fastestLap', index: e.index, lapTimeMs,
              lap: e.completedLaps,
            });
          }
          lapEvent = {
            type: 'lap', index: e.index, lap: e.completedLaps,
            lapTimeMs, bestLapMs: e.bestLapMs, invalid: wasInvalid,
          };
          // Quali overtime: crossing after the clock ends your session.
          if (this.mode === 'quali' && this.qualiMs !== null
            && this.raceTimeMs >= this.qualiMs) {
            e.qualiDone = true;
          }
          if (this.mode === 'race' && this.totalLaps !== null
            && e.completedLaps === this.totalLaps - 1
            && !e.finalLapAnnounced) {
            e.finalLapAnnounced = true;
            this._pending.push({ type: 'finalLap', index: e.index });
          }
        }
        e.prevLapStartMs = e.lapStartMs;
        e.lapStartMs = this.raceTimeMs;
        e.lastCrossingMs = this.raceTimeMs;
        e.lastCrossingCompleted = lapTimeMs !== null;
        e.invalidLap = false;
        e.sectorHits = 0;
        e.cutSec = 0;
        e.nextCpAbs = this._nextCheckpointAfter(e.totalProgress);

        if (!e.finished && this.totalLaps !== null
          && (this.mode === 'race' || this.mode === 'timetrial')
          && e.completedLaps >= this.totalLaps) {
          e.finished = true;
          e.finishTimeMs = this.raceTimeMs;
          if (!e.disqualified) e.status = 'finished';
          // Still-pending DT/SG at the flag convert to time now, so the
          // classification sort below already carries them.
          if (this.mode === 'race') this._convertPendingAtFinish(e);
          this._pending.push({
            type: 'finish', index: e.index,
            finishTimeMs: e.finishTimeMs, bestLapMs: e.bestLapMs,
          });
          if (this.mode === 'race' && this._leaderFinishMs === null) {
            // Chequered flag: overtime window for the rest to finish.
            this._leaderFinishMs = this.raceTimeMs;
            this._pending.push({ type: 'chequered', index: e.index });
            this._pending.push({
              type: 'flag', flag: 'chequered', index: e.index, sector: null,
            });
          }
        }
      }
    } else if (crossedBackward) {
      e.offset -= 1;
      e.totalProgress = e.offset + p;
      if (e.lastCrossingCompleted
        && this.raceTimeMs - e.lastCrossingMs < 15000) {
        // Reversed back over the line just after crossing: un-complete it.
        e.completedLaps = Math.max(0, e.completedLaps - 1);
        e.lapStartMs = e.prevLapStartMs;
        if (e.finished) { e.finished = false; e.finishTimeMs = null; }
      } else {
        e.lapStartMs = null; // timing restarts at the next crossing
        e.invalidLap = true;
      }
      e.lastCrossingCompleted = false;
      e.sectorHits = this.checkpoints.filter((cp) => cp < p).length;
      e.nextCpAbs = this._nextCheckpointAfter(e.totalProgress);
    } else {
      e.totalProgress = e.offset + p;
    }
    e.progress = p;

    // LapTimer is advisory for sector splits / delta; the director's own
    // validated crossing above is authoritative for lap/best/finish, so a
    // cut lap can never pollute bestLapMs through the timer.
    const timerEvents = this._feedTimer(e, p);
    for (const ev of timerEvents) {
      if (!ev || typeof ev !== 'object') continue;
      if (ev.type === 'sector') {
        e.lastSectorMs = finite(ev.sectorTimeMs, e.lastSectorMs);
        this._pending.push({
          type: 'sector', index: e.index,
          sector: finite(ev.sectorIndex, this._sector(e)),
          sectorTimeMs: e.lastSectorMs, lap: this._displayLap(e),
        });
      } else if (ev.type === 'invalid') {
        if (!e.invalidLap) {
          e.invalidLap = true;
          this._pending.push({
            type: 'invalid', index: e.index, reason: 'timer',
            lap: this._displayLap(e),
          });
        }
      }
      // Timer 'lap' events are intentionally not re-emitted: lapEvent
      // below is the single, checkpoint-validated lap notification.
    }
    if (lapEvent) {
      this._pending.push(lapEvent);
      // Serve-window deadline lands on lap completion (deferred in-lane).
      this._checkPenaltyDeadlines(e);
    }
    if (e.finished) e.timerDone = true;
  }

  _feedTimer(e, progress) {
    if (!e.timer || e.timerDone || typeof e.timer.update !== 'function') return [];
    try {
      const evs = e.timer.update(progress, this.raceTimeMs);
      return Array.isArray(evs) ? evs : [];
    } catch { return []; }
  }

  // ---- mode layer: drift / timeattack / drag / career-special ---------

  _modeCfg(...keys) { return this._mc ? this._mc(...keys) : undefined; }

  _initScorer() {
    const raw = pick(this.config.scorer, this.config.modeScorer,
      this.config.scoring, this.config.scorekeeper,
      this.modeConfig.scorer);
    const factory = pick(this.config.createScorer,
      typeof raw === 'function' ? raw : undefined);
    try {
      const made = factory
        ? factory({ mode: this.mode, config: this.config, director: this })
        : raw;
      this._scorer = isObj(made) ? made : null;
    } catch { this._scorer = null; this._scorerFailed = true; }
    if (raw !== undefined && !this._scorer && !this._scorerFailed) {
      this.modeWarnings.push('config.scorer unusable; fallback scoring');
    }
    // modes.js scorers emit via assignable onEvent AND return events from
    // update(); if the game already subscribed, don't re-emit duplicates.
    this._scorerOwnsEvents = typeof this._scorer?.onEvent === 'function';
    this._scorerWinsApplied = false;
  }

  _disableScorer() {
    if (!this._scorerFailed) {
      this._scorerFailed = true;
      this.modeWarnings.push('scorer threw; disabled, fallback scoring');
    }
    this._scorer = null;
  }

  _scorerCtx(dt, list) {
    return {
      mode: this.mode, sessionKind: this.sessionKind, dt,
      raceTimeMs: this.raceTimeMs,
      timeRemainingMs: this.timeRemainingMs,
      config: this.config, modeConfig: this.modeConfig,
      targets: this.targets, targetPoints: this.targetPoints,
      career: this.career, special: this.special,
      eventConfig: this.eventConfig, director: this,
      playerIndex: this.playerIndex,
      entries: this.entries.map((e, i) => ({
        index: e.index, isPlayer: e.isPlayer, state: list?.[i] ?? null,
        progress: e.progress, totalProgress: e.totalProgress,
        lateral: e.lateral, surface: e.surface, speedKmh: e.speedKmh,
        completedLaps: e.completedLaps, bestLapMs: e.bestLapMs,
        score: e.score, chain: e.chain, combo: e.combo, level: e.level,
        dragDistanceM: e.dragDistanceM, rtMs: e.rtMs, etMs: e.etMs,
        finished: e.finished, foul: e.foul,
      })),
    };
  }

  // GO (countdown modes) or first running tick (drift/TA spawn running):
  // start the mode clock + scorer exactly once per session/round.
  _ensureModeStarted() {
    if (this._modeStarted || this.phase === 'finished') return;
    if (this.phase === 'countdown') return;
    this._modeStarted = true;
    if (SCORE_MODES.has(this.mode) && this._initialModeTimeMs !== null
      && this._modeDeadlineMs === null) {
      this._modeDeadlineMs = this.raceTimeMs + this._initialModeTimeMs;
    }
    for (const e of this.entries) {
      if (e._mode.dragStartX === null) {
        e._mode.dragStartX = e.x; e._mode.dragStartZ = e.z;
        e._mode.dragStartProgress = e.totalProgress;
      }
    }
    if (this._scorer && !this._scorerStarted) {
      this._scorerStarted = true;
      const fn = this._scorer.start || this._scorer.begin;
      if (typeof fn === 'function') {
        try { fn.call(this._scorer, this._scorerCtx(0, [])); }
        catch { this._disableScorer(); }
      }
    }
    if (SCORE_MODES.has(this.mode)) {
      this._emit({ type: 'go', mode: this.mode, seconds: 0, atMs: this.countdownElapsedSec * 1000 });
    }
  }

  // Flat state for modes.js-style scorers, merged over the generic ctx so
  // either contract works: {slipDeg, speedKmh, progress, offTrack,
  // wheelsOff, impactKmh, lanes:{<laneId>:{distanceM,speedKmh,staged}}}.
  _scorerState(dt, list) {
    const ctx = this._scorerCtx(dt, list);
    const player = this.entries[this.playerIndex];
    const raw = isObj(list?.[this.playerIndex]) ? list[this.playerIndex] : {};
    const offTrack = raw.offTrack === true
      || ['grass', 'gravel', 'sand', 'runoff'].includes(player?.surface);
    const laneIds = Array.isArray(this._scorer?.config?.lanes)
      && this._scorer.config.lanes.length
      ? this._scorer.config.lanes : ['player', 'opponent'];
    const lanes = {};
    laneIds.forEach((id, i) => {
      const e = this.entries[i];
      const r = isObj(list?.[i]) ? list[i] : {};
      lanes[id] = {
        distanceM: finite(pick(r.distanceM, r.dragDistanceM, r.distance),
          e?.dragDistanceM ?? 0),
        speedKmh: e?.speedKmh ?? 0,
        staged: this._staged || undefined,
        preStaged: this._staged || undefined,
      };
    });
    return {
      ...ctx, ...raw,
      slipDeg: this._slipDeg(raw, player),
      speedKmh: player?.speedKmh ?? finite(raw.speedKmh, 0),
      progress: player?.progress ?? finite(raw.progress, 0),
      surface: player?.surface ?? raw.surface ?? null,
      offTrack,
      wheelsOff: finite(raw.wheelsOff, offTrack ? 4 : 0),
      impactKmh: finite(pick(raw.impactKmh, raw.impactSpeedKmh),
        finite(pick(raw.impactSpeed, raw.impact), 0) * 3.6),
      lanes,
    };
  }

  _updateModeScoring(dt, list) {
    const relevant = SCORE_MODES.has(this.mode) || this.mode === 'drag';
    if (!relevant && !this._scorer
      && typeof this.config.onScore !== 'function') return;
    if (this.mode === 'drag' && this.phase === 'running') {
      this._updateDragDistances(dt, list);
    }
    let snapshot = null;
    // TA calibration starts at the line: feeding a scorer before the
    // first crossing would bake the run-up into sector 1.
    const taWaiting = this.mode === 'timeattack'
      && this.entries[this.playerIndex]?.lapStartMs === null
      && this.phase === 'running';
    if (this._scorer && !taWaiting) {
      try {
        const state = this._scorerState(dt, list);
        let out = typeof this._scorer.update === 'function'
          ? this._scorer.update(dt, state) : undefined;
        const snapFn = this._scorer.snapshot || this._scorer.getState;
        const snap = typeof snapFn === 'function'
          ? snapFn.call(this._scorer, state) : this._scorer.state;
        if (Array.isArray(out)) {
          out = { ...(isObj(snap) ? snap : {}), events: out };
        } else if ((out === undefined || out === null) && snap) {
          out = snap;
        } else if (isObj(out) && isObj(snap)) {
          out = { ...snap, ...out };
        }
        snapshot = this._applyScorerSnapshot(out);
      } catch { this._disableScorer(); }
    }
    if (!this._scorer) {
      // Fallback scoring / session flow (also the safety net when a
      // scorer dies mid-session). Drag tracking always runs: RT/ET and
      // the finish condition are director business, scorer or not.
      if (this.mode === 'drift') this._fallbackDrift(dt, list);
      else if (this.mode === 'timeattack') this._fallbackTimeAttack(dt, list);
    }
    if (this.mode === 'drag' && this.phase === 'running') {
      this._updateDrag(dt, list);
    }
    if (typeof this.config.onScore === 'function') {
      try { this.config.onScore(snapshot ?? this.modeState, this); }
      catch { /* listener errors must not kill the session */ }
    }
  }

  // Normalise whatever a scorer returned; returns the snapshot or null.
  _applyScorerSnapshot(out) {
    if (out === undefined || out === null) return null;
    if (typeof out === 'number') out = { score: out };
    if (Array.isArray(out)) out = { events: out };
    if (!isObj(out)) return null;
    this._scoreSnapshot = { ...out };
    const player = this.entries[this.playerIndex];
    const applyTo = (e, src, fromLane = false) => {
      if (!e || !isObj(src)) return;
      const score = finite(pick(src.score, src.points));
      if (score !== null) e.score = score;
      const chain = finite(pick(src.chain, src.bonus, src.chainPoints));
      if (chain !== null) e.chain = chain;
      const combo = finite(src.combo);
      if (combo !== null) {
        e.combo = combo;
        e.bestCombo = Math.max(e.bestCombo, combo);
      }
      const level = finite(src.level);
      if (level !== null) e.level = Math.max(1, Math.floor(level));
      const pp = finite(pick(src.penaltyPoints, src.penalties));
      if (pp !== null) e.penaltyPoints = Math.abs(pp);
      const bestCombo = finite(src.bestCombo);
      if (bestCombo !== null) e.bestCombo = Math.max(e.bestCombo, bestCombo);
      const rt = finite(pick(src.rtMs, src.reactionMs,
        finite(src.reactionSec) !== null ? src.reactionSec * 1000 : null));
      if (rt !== null) e.rtMs = rt;
      const et = finite(pick(src.etMs,
        finite(src.etSec) !== null ? src.etSec * 1000 : null));
      if (et !== null) e.etMs = et;
      if (finite(src.trapSpeedKmh) !== null) {
        e.trapSpeedKmh = src.trapSpeedKmh;
      }
      // Top-level snapshot distanceM is the strip length (DragScorer),
      // only lane/row distanceM is a car's travelled distance.
      if (fromLane && finite(src.distanceM) !== null
        && this.mode === 'drag') {
        e.dragDistanceM = Math.max(e.dragDistanceM, src.distanceM);
      }
      if (Array.isArray(src.splits) && src.splits.length) {
        e.splitsList = src.splits.map((sp) => ({
          distanceM: sp.distanceM, etMs: finite(sp.etMs,
            finite(sp.etSec) !== null ? sp.etSec * 1000 : null),
          speedKmh: sp.speedKmh ?? null,
        }));
      }
      if (src.redLight || src.redLit || src.foul) {
        e.redLight = true; e.foul = true;
      }
      if (e.rtMs !== null && e.etMs !== null) e.packageMs = e.rtMs + e.etMs;
    };
    applyTo(player, out);
    if (this.mode === 'timeattack' && player) {
      const p = String(out.phase || '').toLowerCase();
      if (p === 'running' || p === 'finished' || (finite(out.clockSec) !== null && p !== 'calibration')) {
        player._mode.calibrated = true;
      } else if (p === 'calibration') {
        player._mode.calibrated = false;
      }
    }
    const rows = pick(out.entries, out.perEntry, out.rows);
    if (Array.isArray(rows)) {
      rows.forEach((row, i) => applyTo(
        this.entries[finite(row?.index, i)], row, true));
    }
    if (isObj(out.lanes)) { // DragScorer lanes, in config order
      const laneIds = Array.isArray(this._scorer?.config?.lanes)
        && this._scorer.config.lanes.length
        ? this._scorer.config.lanes : Object.keys(out.lanes);
      laneIds.forEach((id, i) => applyTo(this.entries[i], out.lanes[id], true));
      if (isObj(out.wins)) {
        laneIds.forEach((id, i) => {
          if (finite(out.wins[id]) !== null) this._wins[i] = out.wins[id];
        });
        this._scorerWinsApplied = true;
      }
      if (finite(out.round) !== null) this._round = out.round;
    }
    this._chainActive = !!(out.chainActive || out.drifting
      || out.phase === 'drifting' || out.overtime
      || (player?.chain ?? 0) > 0);
    const remainingSec = pick(out.timeRemainingSec, out.timeLeftSec,
      out.clockSec);
    const remainingMs = finite(pick(out.timeRemainingMs,
      finite(remainingSec) !== null ? remainingSec * 1000 : null));
    if (remainingMs !== null && SCORE_MODES.has(this.mode)) {
      this._modeDeadlineMs = this.raceTimeMs + Math.max(0, remainingMs);
    }
    const addMs = finite(pick(out.addTimeMs, out.bonusTimeMs,
      finite(pick(out.addTimeSec, out.bonusTimeSec)) !== null
        ? pick(out.addTimeSec, out.bonusTimeSec) * 1000 : null));
    if (addMs !== null && addMs !== 0 && SCORE_MODES.has(this.mode)) {
      this._modeDeadlineMs = (this._modeDeadlineMs ?? this.raceTimeMs)
        + addMs;
    }
    let winner = finite(pick(out.winnerIndex,
      typeof out.winner === 'number' ? out.winner : null));
    if (winner === null && typeof out.winner === 'string') {
      const laneIds = Array.isArray(this._scorer?.config?.lanes)
        ? this._scorer.config.lanes : ['player', 'opponent'];
      const idx = laneIds.indexOf(out.winner);
      if (idx >= 0) winner = idx;
    }
    if (winner !== null && this.entries[winner]) this.winnerIndex = winner;
    if (out.finished || out.done || out.complete || out.sessionOver) {
      this._scorerFinished = true;
    }
    if (Array.isArray(out.events)) {
      for (const ev of out.events) {
        if (!ev || typeof ev !== 'object' || !ev.type) continue;
        // Sync the director countdown to a DragScorer's tree so both
        // greens land together (RT is measured from the scorer's green).
        if (ev.type === 'treeStart' && this.phase === 'countdown'
          && finite(ev.greenInSec) !== null) {
          // +dt: the countdown decrement later this tick would otherwise
          // put director green one tick ahead of the scorer's.
          this._countdownRemaining = Math.max(0,
            ev.greenInSec + (this._lastDt || 0));
        }
        if (ev.type === 'green' && this.phase === 'countdown') {
          this._countdownRemaining = Math.min(this._countdownRemaining, 0);
        }
        if (!this._scorerOwnsEvents) {
          this._emit({ source: 'scorer', mode: this.mode, ...ev });
        }
      }
    }
    return this._scoreSnapshot;
  }

  _modeSessionDone() {
    if (this._scorerFinished) return true;
    const player = this.entries[this.playerIndex];
    if (this.lapCap !== null && player
      && player.completedLaps >= this.lapCap) return true;
    if (this.finishOnTarget && this.targetPoints !== null && player
      && player.score >= this.targetPoints) return true;
    if (this._hardCapMs !== null && this.raceTimeMs >= this._hardCapMs) {
      return true;
    }
    // Clock 0 ends it — except drift, where a live chain survives past
    // 0.0 and banking a level-up restores time (AC behaviour), and TA
    // while a scorer is still calibrating (its clock is null by design).
    if (this.mode === 'timeattack' && this._scorer
      && this._scoreSnapshot && this._scoreSnapshot.clockSec === null
      && !this._scoreSnapshot.finished) return false;
    return this._modeDeadlineMs !== null
      && this.raceTimeMs >= this._modeDeadlineMs && !this._chainActive;
  }

  // Body slip in degrees, signed, from whatever the state carries.
  _slipDeg(state, e) {
    if (!state || typeof state !== 'object') return 0;
    const deg = finite(pick(state.slipAngleDeg, state.slipDeg,
      state.bodySlipDeg, state.driftAngleDeg));
    if (deg !== null) return deg;
    // Vehicle: speedMs is signed longitudinal, lateralMs lateral (m/s).
    const u = finite(pick(state.speedMs, state.longitudinalMs));
    const lat = finite(pick(state.lateralMs, state.lateralSpeedMs));
    if (u !== null && lat !== null && Math.abs(u) > 0.5) {
      return Math.atan2(lat, Math.abs(u)) * 180 / Math.PI;
    }
    const rad = finite(pick(state.slipAngleR, state.slipAngle));
    if (rad !== null) return rad * 180 / Math.PI;
    const vx = finite(state.vx); const vz = finite(state.vz);
    const heading = finite(state.heading);
    if (vx !== null && vz !== null && heading !== null) {
      const fwdX = Math.sin(heading); const fwdZ = -Math.cos(heading);
      const rightX = Math.cos(heading); const rightZ = Math.sin(heading);
      const fu = vx * fwdX + vz * fwdZ;
      const fs = vx * rightX + vz * rightZ;
      if (Math.abs(fu) > 0.5) return Math.atan2(fs, Math.abs(fu)) * 180 / Math.PI;
    }
    return 0;
  }

  // Built-in drift scorer (FITTED constants, recon drift-scoring-deep):
  // chain accrues while sliding, banks on a controlled end, voids on
  // spin / off-track / impact; banking past a level threshold adds time.
  _fallbackDrift(dt, list) {
    const k = finite(this._modeCfg('driftK', 'k'), 0.55);
    const slipOn = finite(this._modeCfg('slipOnDeg'), 12);
    const slipOff = finite(this._modeCfg('slipOffDeg'), 8);
    const minSpeed = finite(this._modeCfg('minSpeedKmh'), 20);
    this._chainActive = false;
    this.entries.forEach((e, i) => {
      const m = e._mode;
      const raw = list?.[i];
      const slip = this._slipDeg(raw, e);
      const speed = Math.abs(e.speedKmh);
      const offSurface = ['grass', 'gravel', 'sand', 'runoff']
        .includes(e.surface);
      const impact = finite(pick(raw?.impactSpeed, raw?.impact), 0);
      if (m.drifting) {
        this._chainActive = this._chainActive || e.isPlayer;
        const spin = Math.abs(slip) > finite(this._modeCfg('spinDeg'), 100)
          || Math.abs(finite(raw?.yawRate, 0)) > 2.5;
        if (spin || (offSurface && speed > minSpeed)
          || impact > finite(this._modeCfg('impactVoidMs'), 3)) {
          const lost = Math.round(e.chain);
          e.chain = 0; e.combo = 0; m.drifting = false; m.offSec = 0;
          this._emit({
            type: 'chainVoid', index: e.index, lost,
            reason: spin ? 'spin' : offSurface ? 'offTrack' : 'impact',
          });
          return;
        }
        const sign = Math.sign(slip) || m.driftSign;
        m.sideSec += dt;
        if (sign !== m.driftSign && m.sideSec >= 0.4
          && Math.abs(slip) >= slipOn) {
          e.combo += 1;
          e.bestCombo = Math.max(e.bestCombo, e.combo);
          m.driftSign = sign; m.sideSec = 0;
        }
        const mult = Math.min(1 + 0.25 * Math.max(0, e.combo - 1), 10);
        e.chain += k * Math.sin(Math.min(Math.abs(slip), 60) * Math.PI / 180)
          * speed * mult * dt;
        if (Math.abs(slip) < slipOff || speed < 5) {
          m.offSec += dt;
          if (m.offSec >= 0.5) this._bankDriftChain(e);
        } else m.offSec = 0;
      } else if (Math.abs(slip) >= slipOn && speed >= minSpeed
        && !offSurface) {
        m.drifting = true;
        m.driftSign = Math.sign(slip) || 1;
        m.sideSec = 0; m.offSec = 0;
        e.combo = Math.max(1, e.combo);
        e.bestCombo = Math.max(e.bestCombo, e.combo);
        this._chainActive = this._chainActive || e.isPlayer;
      }
    });
  }

  _bankDriftChain(e) {
    const m = e._mode;
    const banked = Math.round(e.chain);
    e.score += banked;
    e.chain = 0; e.combo = 0; m.drifting = false; m.offSec = 0;
    this._emit({
      type: 'bank', index: e.index, points: banked, score: e.score,
      level: e.level,
    });
    // Level curve FITTED: cumulative points to reach L = 70 * L^1.91.
    while (e.score >= 70 * Math.pow(e.level + 1, 1.91)) {
      e.level += 1;
      const bonusSec = Math.max(10, 30 - 0.3 * e.level);
      if (e.isPlayer && this._modeDeadlineMs !== null) {
        this._modeDeadlineMs += bonusSec * 1000;
      }
      this._emit({
        type: 'levelUp', index: e.index, level: e.level,
        bonusTimeSec: bonusSec, score: e.score,
      });
    }
  }

  // Built-in Time Attack (FITTED): lap 1 calibrates sector baselines,
  // later gates pay clamp(60+380*improvement) pts + bonus time, with
  // off-track/contact point penalties. Gate crossings are read off the
  // director's own checkpoint/lap counting (gates = checkpoints + line).
  _fallbackTimeAttack(dt, list) {
    const sectors = this.checkpoints.length + 1;
    this.entries.forEach((e, i) => {
      const m = e._mode;
      const raw = list?.[i];
      if (m.lastGateMs === null && e.lapStartMs !== null) {
        m.lastGateMs = e.lapStartMs; // timing starts at the line
      }
      const gateCount = e.completedLaps * sectors + e.sectorHits;
      if (m.lastGateMs !== null && gateCount > m.gateCount) {
        for (let g = m.gateCount; g < gateCount; g++) {
          const sectorIdx = g % sectors;
          const sectorMs = this.raceTimeMs - m.lastGateMs;
          m.lastGateMs = this.raceTimeMs;
          if (!m.calibrated) {
            m.sectorTimes[sectorIdx] = sectorMs;
            this._emit({
              type: 'checkpoint', index: e.index, gate: sectorIdx,
              sectorTimeMs: sectorMs, points: 0, bonusTimeSec: 0,
              calibration: true, score: e.score,
            });
            if (m.sectorTimes.filter((v) => v !== undefined).length
              >= sectors) {
              m.calibrated = true;
              m.prevSectorTimes = [...m.sectorTimes];
              const lapMs = m.sectorTimes.reduce((a, b) => a + b, 0);
              if (e.isPlayer) {
                // Calibration allowance is replaced, not stacked: the
                // scoring clock is one lap + 10%, gates extend it.
                this._modeDeadlineMs = this.raceTimeMs + lapMs * 1.1;
              }
              this._emit({
                type: 'timeAttackCalibrated', index: e.index,
                sectorTimesMs: [...m.sectorTimes], lapTimeMs: lapMs,
                timeRemainingMs: this.timeRemainingMs,
              });
            }
          } else {
            const prevMs = m.prevSectorTimes[sectorIdx] ?? sectorMs;
            const improveSec = (prevMs - sectorMs) / 1000;
            let points = clamp(60 + 380 * improveSec, 0, 900);
            const remainingSec = this._modeDeadlineMs !== null
              ? (this._modeDeadlineMs - this.raceTimeMs) / 1000 : null;
            if (remainingSec !== null && remainingSec < 2) points *= 0.6;
            else if (remainingSec !== null && remainingSec > 8) points *= 0.7;
            points = Math.round(points);
            const bonusTimeSec = clamp(improveSec, 0, 3)
              + 0.02 * (prevMs / 1000);
            e.score += points;
            m.prevSectorTimes[sectorIdx] = sectorMs;
            if (e.isPlayer && this._modeDeadlineMs !== null) {
              this._modeDeadlineMs += bonusTimeSec * 1000;
            }
            this._emit({
              type: 'checkpoint', index: e.index, gate: sectorIdx,
              sectorTimeMs: sectorMs, improveSec, points, bonusTimeSec,
              score: e.score, timeRemainingMs: this.timeRemainingMs,
            });
          }
        }
      }
      m.gateCount = Math.max(m.gateCount, gateCount);
      // Point penalties (values inferred; offences documented in recon).
      const offTrack = ['grass', 'gravel', 'sand', 'runoff']
        .includes(e.surface) && Math.abs(e.speedKmh) > 20;
      if (offTrack && !m.offTrack && m.calibrated) {
        e.score = Math.max(0, e.score - 50);
        e.penaltyPoints += 50;
        this._emit({
          type: 'penalty', index: e.index, reason: 'offTrack',
          points: -50, score: e.score,
        });
      }
      m.offTrack = offTrack;
      const impact = finite(pick(raw?.impactSpeed, raw?.impact), 0);
      if (impact > 3 && this.raceTimeMs > m.impactRefractoryMs) {
        m.impactRefractoryMs = this.raceTimeMs + 1000;
        e.score = Math.max(0, e.score - 100);
        e.penaltyPoints += 100;
        this._emit({
          type: 'penalty', index: e.index, reason: 'contact',
          points: -100, score: e.score,
        });
      }
    });
  }

  _updateTree() {
    if (!this._tree || this.phase !== 'countdown') return;
    const remaining = Math.max(0, this._countdownRemaining);
    let ambers = 0;
    if (this.treeType === 'sportsman') {
      ambers = remaining <= 0.5 ? 3 : remaining <= 1.0 ? 2
        : remaining <= 1.5 ? 1 : 0;
    } else {
      ambers = remaining <= 0.4 ? 3 : 0;
    }
    const stage = ambers > 0 ? 'amber' : 'staging';
    if (ambers !== this._tree.ambers || stage !== this._tree.stage) {
      this._tree.ambers = ambers;
      this._tree.stage = stage;
      this._emit({ ...this.tree, type: 'tree', treeType: this.treeType });
    }
  }

  _checkFalseStart(e, s) {
    if (e.foul) return;
    let movedM = 0;
    if (e.gridProgress !== null) {
      let du = s.progress - e.gridProgress;
      if (du < -0.5) du += 1;
      else if (du > 0.5) du -= 1;
      movedM = du * this.lengthM;
    }
    if (e._mode.gridX !== null && s.x !== null) {
      movedM = Math.max(movedM,
        Math.hypot(s.x - e._mode.gridX, s.z - e._mode.gridZ));
    }
    if (movedM <= 0.5) return;
    e.foul = true;
    e.redLight = true;
    e.jumpStart = true; // HUDs already render this flag
    e.foulAtMs = -Math.max(0, this._countdownRemaining) * 1000;
    e.rtMs = e.foulAtMs;
    if (this._tree) { this._tree.red = true; this._tree.stage = 'red'; }
    this._emit({
      type: 'falseStart', index: e.index, redLight: true, rtMs: e.rtMs,
    });
    this._emit({ ...this.tree, type: 'tree', treeType: this.treeType });
  }

  // Compute live monotonic dragDistanceM before the scorer runs so both
  // DragScorer and _updateDrag see identical start-relative travel.
  _updateDragDistances(dt, list) {
    const useProgCfg = this._modeCfg('dragUseProgress');
    this.entries.forEach((e, i) => {
      const m = e._mode;
      const raw = list?.[i];
      if (m.dragStartX === null && e.x !== null) {
        m.dragStartX = e.x; m.dragStartZ = e.z;
        m.dragStartHeading = finite(raw?.heading);
        m.dragStartProgress = e.totalProgress;
      }
      if (m.dragStartProgress === null && e.totalProgress !== null) {
        m.dragStartProgress = e.totalProgress;
      }
      let dist = finite(pick(raw?.distanceM, raw?.dragDistanceM,
        raw?.longitudinalM, raw?.distance));
      if (dist === null && useProgCfg !== false && this.lengthM > 0
        && m.dragStartProgress !== null) {
        const progDist = Math.max(0,
          (e.totalProgress - m.dragStartProgress) * this.lengthM);
        const movedXY = (e.x !== null && m.dragStartX !== null)
          ? Math.hypot(e.x - m.dragStartX, e.z - m.dragStartZ) : 0;
        if (useProgCfg === true
          || (typeof this.track?.sampleSurface === 'function'
            && (progDist > 0.05 || movedXY <= 0.5))) {
          dist = progDist;
        }
      }
      if (dist === null && e.x !== null && m.dragStartX !== null) {
        const dx = e.x - m.dragStartX;
        const dz = e.z - m.dragStartZ;
        const h = m.dragStartHeading ?? finite(raw?.heading);
        dist = h !== null
          ? dx * Math.sin(h) + dz * -Math.cos(h)
          : Math.hypot(dx, dz);
      }
      if (dist === null) {
        m.dragIntegratedM += Math.abs(e.speedKmh) / 3.6 * dt;
        dist = m.dragIntegratedM;
      }
      e.dragDistanceM = Math.max(e.dragDistanceM, dist, 0);
    });
  }

  // Drag distance / RT / ET / splits / trap. Distance is already updated
  // by _updateDragDistances() before scorer evaluation this tick.
  _updateDrag(dt, list) {
    const splitsM = [18.288, 100.584, 201.168, 304.8, 402.336]
      .filter((d) => d <= this.dragDistanceM + 0.01);
    const splitName = {
      '18.288': '60ft', '100.584': '330ft', '201.168': 'eighth',
      '304.8': '1000ft', '402.336': 'quarter',
    };
    const trapStartM = Math.max(0, this.dragDistanceM - 20.117); // 66 ft
    const dialMs = finite(this._modeCfg('dialInMs',
      finite(this._modeCfg('dialInSec')) !== null
        ? this._modeCfg('dialInSec') * 1000 : null));
    this.entries.forEach((e) => {
      const m = e._mode;
      const dist = e.dragDistanceM;
      const prevDist = m.dragPrevDistM;
      const prevMs = m.dragPrevMs;
      const atDist = (target) => (dist > prevDist
        ? prevMs + (this.raceTimeMs - prevMs)
          * clamp((target - prevDist) / (dist - prevDist), 0, 1)
        : this.raceTimeMs);
      if (e.beamClearMs === null && dist > 0.3) {
        e.beamClearMs = atDist(0.3);
        if (!e.foul) e.rtMs = e.beamClearMs; // GO is t=0
        this._emit({
          type: 'dragLaunch', index: e.index, rtMs: e.rtMs, foul: e.foul,
        });
      }
      if (m.trapStartMs === null && dist >= trapStartM) {
        m.trapStartMs = atDist(trapStartM);
      }
      for (const splitM of splitsM) {
        const name = splitName[String(splitM)] || `${splitM}m`;
        if (e.splits[name] === undefined && dist >= splitM
          && e.beamClearMs !== null) {
          const etMs = atDist(splitM) - e.beamClearMs;
          e.splits[name] = etMs;
          e.splitsList.push({
            distanceM: splitM, name, etMs, speedKmh: Math.abs(e.speedKmh),
          });
        }
      }
      if (!e.finished && dist >= this.dragDistanceM) {
        const finishMs = atDist(this.dragDistanceM);
        e.finished = true;
        e.finishTimeMs = finishMs;
        e.status = 'finished';
        if (e.beamClearMs === null) e.beamClearMs = finishMs;
        e.etMs = finishMs - e.beamClearMs;
        if (e.rtMs === null) e.rtMs = e.beamClearMs;
        e.packageMs = dialMs !== null
          ? e.rtMs + (e.etMs - dialMs) : e.rtMs + e.etMs;
        e.breakout = dialMs !== null && e.etMs < dialMs;
        if (m.trapStartMs !== null && finishMs > m.trapStartMs) {
          e.trapSpeedKmh = 20.117 / ((finishMs - m.trapStartMs) / 1000) * 3.6;
        }
        this._emit({
          type: 'finish', index: e.index, finishTimeMs: finishMs,
          rtMs: e.rtMs, etMs: e.etMs,
        });
        this._emit({
          type: 'dragFinish', index: e.index, rtMs: e.rtMs, etMs: e.etMs,
          packageMs: e.packageMs, trapSpeedKmh: e.trapSpeedKmh,
          splits: { ...e.splits }, foul: e.foul, breakout: e.breakout,
        });
      }
      m.dragPrevDistM = dist;
      m.dragPrevMs = this.raceTimeMs;
    });
  }

  _dragSessionDone() {
    if (this._scorerFinished) return true;
    if (!this.entries.length) return true;
    if (this.entries.every((e) => e.finished)) return true;
    const timeoutSec = finite(this._modeCfg('dragTimeoutSec',
      'timeoutSec'), 60);
    if (this.raceTimeMs >= timeoutSec * 1000) return true;
    const player = this.entries[this.playerIndex];
    if (player?.finished) {
      const overtimeSec = finite(this._modeCfg('dragOvertimeSec'), 10);
      const othersDone = this.entries.every(
        (e) => e === player || e.finished || e.foul);
      if (othersDone
        || this.raceTimeMs >= player.finishTimeMs + overtimeSec * 1000) {
        return true;
      }
    }
    return false;
  }

  _dragWinner() {
    if (this.winnerIndex !== null && this._scorer) return this.winnerIndex;
    const tier = (e) => (e.foul ? 2 : e.breakout ? 1 : 0);
    const ranked = [...this.entries].sort((a, b) => {
      if (tier(a) !== tier(b)) return tier(a) - tier(b);
      if (a.foul && b.foul) return (b.foulAtMs ?? -Infinity)
        - (a.foulAtMs ?? -Infinity); // both red: last to leave wins
      if (a.finished && b.finished) {
        return (a.packageMs ?? Infinity) - (b.packageMs ?? Infinity);
      }
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.dragDistanceM - a.dragDistanceM;
    });
    const top = ranked[0];
    if (!top || top.foul) return null; // solo foul / all foul: no winner
    return top.finished ? top.index : null;
  }

  _finishDragSession() {
    this.winnerIndex = this._dragWinner();
    if (this.winnerIndex !== null && !this._scorerWinsApplied) {
      this._wins[this.winnerIndex] = (this._wins[this.winnerIndex] || 0) + 1;
    }
    this._emit({
      type: 'dragResult', winnerIndex: this.winnerIndex,
      round: this._round, rounds: this.dragRounds,
      wins: { ...this._wins }, seriesComplete: this.seriesComplete,
      standings: this.standings,
    });
    this._endSession();
  }

  // Re-arm for the next drag round (game must re-grid the cars). Returns
  // false when there is no next round. Phase returns to 'countdown'.
  nextRound() {
    if (this.mode !== 'drag' || this.phase !== 'finished'
      || this.seriesComplete) return false;
    this._round += 1;
    this.phase = 'countdown';
    this.raceTimeMs = 0;
    this._sessionEndEmitted = false;
    this._modeStarted = false;
    this._scorerStarted = false;
    this._scorerFinished = false;
    this._scorerWinsApplied = false;
    this.winnerIndex = null;
    this._staged = false;
    this._stageWaitSec = 0;
    const hold = finite(pick(this.config.startHoldSec,
      this.config.stageHoldSec));
    this._countdownRemaining = this._countdownTotal = Math.max(0,
      finite(this._mc('stageReadySec'), 0.5))
      + (hold !== null ? Math.max(0, hold) : this._holdSec) + this._treeSec;
    this._tree = {
      type: this.treeType, stage: 'staging', ambers: 0,
      green: false, red: false, staged: false,
    };
    for (const e of this.entries) {
      e.finished = false; e.finishTimeMs = null; e.status = 'running';
      e.foul = false; e.redLight = false; e.jumpStart = false;
      e.foulAtMs = null; e.rtMs = null; e.etMs = null; e.packageMs = null;
      e.trapSpeedKmh = null; e.splits = {}; e.splitsList = [];
      e.beamClearMs = null; e.breakout = false; e.dragDistanceM = 0;
      e.seen = false; e.completedLaps = 0; e.lapStartMs = null;
      e.invalidLap = false; e.timerDone = false;
      Object.assign(e._mode, {
        dragStartX: null, dragStartZ: null, dragStartHeading: null,
        dragStartProgress: null, dragIntegratedM: 0, dragPrevDistM: 0,
        dragPrevMs: 0, trapStartMs: null, gridX: null, gridZ: null,
        gateCount: 0, lastGateMs: null,
      });
      this._timerReset(e, 0);
    }
    if (this._scorer) {
      try {
        if (typeof this._scorer.nextRound === 'function') {
          this._scorer.nextRound();
        } else if (typeof this._scorer.reset === 'function') {
          this._scorer.reset();
        }
      } catch { this._disableScorer(); }
    }
    this._refreshStandings();
    return true;
  }

  _medalFor(e) {
    if (!e || e.disqualified || e.foul || e.redLight) return null;
    if (this.mode === 'quali' || this.mode === 'practice') return null;
    if (!this.targets) {
      // Career/special races medal on position only once finished.
      if (this.sessionKind && this.mode === 'race'
        && (e.finished || this.phase === 'finished')) {
        return e.position === 1 ? 'gold' : e.position === 2 ? 'silver'
          : e.position === 3 ? 'bronze' : null;
      }
      // Career Time Attack targets are unverified; award an explicitly
      // provisional medal after calibration so N1 progression is playable.
      if (this.sessionKind === 'career' && this.mode === 'timeattack' && e.score > 0) {
        const snapPhase = String(this._scoreSnapshot?.phase || '').toLowerCase();
        if (e._mode.calibrated || snapPhase === 'running' || snapPhase === 'finished') {
          return e.score >= 5000 ? 'gold' : e.score >= 2500 ? 'silver' : 'bronze';
        }
      }
      return null;
    }
    const t = this.targets;
    if (this.medalMetric === 'score') {
      return t.gold !== null && e.score >= t.gold ? 'gold'
        : t.silver !== null && e.score >= t.silver ? 'silver'
          : t.bronze !== null && e.score >= t.bronze ? 'bronze' : null;
    }
    if (this.medalMetric === 'time') {
      const value = this.mode === 'drag' ? e.etMs : e.bestLapMs;
      if (value === null || value === undefined) return null;
      return t.gold !== null && value <= t.gold ? 'gold'
        : t.silver !== null && value <= t.silver ? 'silver'
          : t.bronze !== null && value <= t.bronze ? 'bronze' : null;
    }
    if (this.mode !== 'race' || (!e.finished && this.phase !== 'finished')) return null;
    // position targets are finishing positions (gold 1, silver 2, ...)
    return t.gold !== null && e.position <= t.gold ? 'gold'
      : t.silver !== null && e.position <= t.silver ? 'silver'
        : t.bronze !== null && e.position <= t.bronze ? 'bronze' : null;
  }

  _championshipPoints(e) {
    if (!e || e.disqualified || this.sessionKind !== 'career' || this.mode !== 'race') return null;
    if (!e.finished && this.phase !== 'finished') return null;
    const isChamp = this.career?.kind === 'championship' || Array.isArray(this.config.pointsTable);
    if (!isChamp) return null;
    const table = pick(this.config.pointsTable, this.career?.pointsTable,
      this.eventConfig?.pointsTable);
    if (!Array.isArray(table) || !table.length) return null;
    return finite(table[e.position - 1], null);
  }

  _refreshStandings() {
    const refLapMs = clamp(
      this.sessionBestLapMs
        ?? clamp((this.lengthM / 42) * 1000, 30000, 240000),
      20000, 300000);
    const adjustedMs = (e) => (e.finishTimeMs ?? Infinity)
      + e.penaltyTimeSec * 1000;
    // Estimated adjusted finish for a car still running at the flag:
    // remaining distance at reference pace, plus its time penalties.
    const estimatedMs = (e) => this.raceTimeMs
      + Math.max(0, (this.totalLaps ?? e.totalProgress) - e.totalProgress)
        * refLapMs
      + e.penaltyTimeSec * 1000;
    const sorted = [...this.entries].sort((a, b) => {
      if (a.disqualified !== b.disqualified) return a.disqualified ? 1 : -1;
      if (this.mode === 'race') {
        if (this.phase === 'finished') {
          // Final classification: penalties applied, DSQ last (above).
          const aMs = a.finished ? adjustedMs(a) : estimatedMs(a);
          const bMs = b.finished ? adjustedMs(b) : estimatedMs(b);
          if (aMs !== bMs) return aMs - bMs;
          return b.totalProgress - a.totalProgress || a.index - b.index;
        }
        if (a.finished && b.finished) {
          return adjustedMs(a) - adjustedMs(b) || a.index - b.index;
        }
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalProgress - a.totalProgress || a.index - b.index;
      }
      if (SCORE_MODES.has(this.mode)) {
        if (b.score !== a.score) return b.score - a.score;
        if (b.chain !== a.chain) return b.chain - a.chain;
        return b.totalProgress - a.totalProgress || a.index - b.index;
      }
      if (this.mode === 'drag') {
        const tier = (e) => (e.foul ? 2 : e.breakout ? 1 : 0);
        if (tier(a) !== tier(b)) return tier(a) - tier(b);
        if (a.finished && b.finished) {
          return (a.packageMs ?? Infinity) - (b.packageMs ?? Infinity)
            || a.index - b.index;
        }
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        return b.dragDistanceM - a.dragDistanceM || a.index - b.index;
      }
      // practice / timetrial / quali: best valid lap decides; quali
      // no-time cars go to the back in entry order (AC grid rule).
      const aBest = a.bestLapMs ?? Infinity;
      const bBest = b.bestLapMs ?? Infinity;
      if (aBest !== bBest) return aBest - bBest;
      if (this.mode === 'quali' && aBest === Infinity) return a.index - b.index;
      return b.totalProgress - a.totalProgress || a.index - b.index;
    });
    const leader = sorted[0];
    const leaderRefMs = clamp(
      leader?.lastLapMs ?? leader?.bestLapMs ?? refLapMs, 20000, 300000);
    sorted.forEach((e, i) => {
      e.position = i + 1;
      const ahead = i > 0 ? sorted[i - 1] : null;
      if (!leader || e === leader) {
        e.gapSec = this.mode === 'race' || SCORE_MODES.has(this.mode)
          || e.bestLapMs !== null ? 0 : null;
        e.intervalSec = e.gapSec;
        e.lapsBehind = 0;
        e.intervalLaps = 0;
      } else if (this.mode === 'race') {
        const penDiff = e.penaltyTimeSec - leader.penaltyTimeSec;
        e.gapSec = e.finished && leader.finished
          ? Math.max(0, (adjustedMs(e) - adjustedMs(leader)) / 1000)
          : Math.max(0, (leader.totalProgress - e.totalProgress)
            * leaderRefMs / 1000
            + (this.phase === 'finished' ? penDiff : 0));
        e.lapsBehind = Math.max(0,
          Math.floor(leader.totalProgress - e.totalProgress));
        if (ahead.finished && e.finished) {
          e.intervalSec = Math.max(0, (adjustedMs(e) - adjustedMs(ahead)) / 1000);
        } else {
          e.intervalSec = Math.max(0, (ahead.totalProgress - e.totalProgress)
            * leaderRefMs / 1000);
        }
        e.intervalLaps = Math.max(0,
          Math.floor(ahead.totalProgress - e.totalProgress));
      } else if (SCORE_MODES.has(this.mode)) {
        // Points behind the leader (gapSec name kept for HUD reuse).
        e.gapSec = Math.max(0, leader.score - e.score);
        e.intervalSec = Math.max(0, ahead.score - e.score);
        e.lapsBehind = 0;
        e.intervalLaps = 0;
      } else if (this.mode === 'drag') {
        e.gapSec = e.packageMs !== null && leader.packageMs !== null
          ? Math.max(0, (e.packageMs - leader.packageMs) / 1000) : null;
        e.intervalSec = e.packageMs !== null && ahead.packageMs !== null
          ? Math.max(0, (e.packageMs - ahead.packageMs) / 1000) : null;
        e.lapsBehind = 0;
        e.intervalLaps = 0;
      } else {
        e.gapSec = e.bestLapMs !== null && leader.bestLapMs !== null
          ? (e.bestLapMs - leader.bestLapMs) / 1000 : null;
        e.intervalSec = e.bestLapMs !== null && ahead.bestLapMs !== null
          ? (e.bestLapMs - ahead.bestLapMs) / 1000 : null;
        e.lapsBehind = 0;
        e.intervalLaps = 0;
      }
    });
    this._sorted = sorted;
    this._refreshFlags(sorted);
  }

  _refreshFlags(sorted) {
    // Session flag: chequered once the leader/session is done, yellow for
    // a stopped car, else green while running.
    let session = null;
    let sector = null;
    if (this.phase === 'finished' || this._leaderFinishMs !== null) {
      session = 'chequered';
    } else if (this.phase === 'running') {
      const stopped = this.entries.find((e) => e.stoppedSec > 2
        && !e.finished && !e.disqualified);
      if (stopped) {
        session = 'yellow';
        sector = this._sector(stopped);
      } else {
        session = 'green';
      }
    }
    if (session !== this.flag || sector !== this.flagSector) {
      const prev = this.flag;
      this.flag = session;
      this.flagSector = sector;
      // GO already emits green; avoid a duplicate on the same transition.
      if (session && this._collectEvents
        && !(session === 'green' && prev === null && this.raceTimeMs === 0)) {
        this._pending.push({ type: 'flag', flag: session, sector });
      }
    }
    for (const e of sorted) {
      let flag = session;
      if (e.disqualified) flag = 'black';
      else if (e.finished && this.mode === 'race') flag = 'chequered';
      else if (this.mode === 'race' && this.phase === 'running') {
        // Blue: a car a lap ahead is right behind you physically.
        const lapping = this.entries.some((o) => o !== e && !o.finished
          && o.totalProgress - e.totalProgress >= 0.9
          && frac(e.progress - o.progress) > 0
          && frac(e.progress - o.progress) <= 0.03);
        // Latch blue 4 s: the 3%-of-lap window passes in ~1 s at speed,
        // too briefly for the driver (or a slow HUD frame) to ever see it.
        if (lapping) e.blueUntilMs = this.raceTimeMs + 4000;
        if ((lapping || this.raceTimeMs < e.blueUntilMs)
          && session !== 'chequered') flag = 'blue';
        else if (session === 'yellow' && this._sector(e) === sector) {
          flag = 'yellow';
        }
      }
      if (flag !== e.flag) {
        const prev = e.flag;
        e.flag = flag;
        if (this._collectEvents
          && (flag === 'blue' || flag === 'black') && prev !== flag) {
          this._pending.push({
            type: 'flag', flag, index: e.index, sector: null,
          });
        }
      }
    }
  }

}

export default RaceDirector;
