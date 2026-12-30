// qa/round2/drive/ai-lap-probe.mjs — WEB-AC round2 T10-A2
// Headless node proof: can the AI complete a full lap on every circuit?
//
// Method (mirrors src/core/game.js rates, no browser / no rendering):
//   buildTrack(trackDef, null, { geometry: false })  -> racingLine +
//   sampleSurface + gridSlots exactly as shipped; AIController polled at
//   60 Hz (game _pollInputs per rendered frame), Vehicle stepped at
//   120 Hz (PHYSICS_DT), surface sampled at 60 Hz, resolveCollisions
//   (barriers) after every physics step. AI assists as in game for
//   opponents: { abs, tc, autoGear, stability: 0.4 }.
//   Car starts on the pole grid slot (14 m behind the line), GO signal
//   true from t=0 (seeded startDelay included in lap 1), and runs until
//   unwrapped progress reaches 2.0 laps. The reported lap is the flying
//   lap (progress 1.0 -> 2.0, crossing-interpolated); lap 1 (standing
//   start) is reported alongside. Off-track % = share of 60 Hz surface
//   samples classified grass/gravel during the flying lap; beyond-line %
//   = share with |lateral| > local halfWidth (kerb/apron included).
//
// Usage:
//   node qa/round2/drive/ai-lap-probe.mjs [trackId ...]
//        [--car bmw-z4-gt3] [--skill 0.98,0.88] [--seed 8919] [--json]
//   Default: all tracks in src/data/tracks.js, serially (RAM: one track
//   at a time), GT3, skills 0.98 (Hard preset) and 0.88 (game grid floor).
// Exit code 0 iff every run completes both laps.

import { register } from 'node:module';

// track.js imports bare 'three' (browser import map); map it to the
// vendored build so this probe is self-contained in node.
const threeUrl = new URL('../../../vendor/three.module.js', import.meta.url).href;
const loaderSrc =
  `export async function resolve(s, c, n) {` +
  ` if (s === 'three') return { url: ${JSON.stringify(threeUrl)}, shortCircuit: true };` +
  ` return n(s, c); }`;
register('data:text/javascript,' + encodeURIComponent(loaderSrc), import.meta.url);

const { buildTrack } = await import('../../../src/world/track.js');
const { TRACKS, trackById } = await import('../../../src/data/tracks.js');
const { carById } = await import('../../../src/data/cars.js');
const { AIController } = await import('../../../src/race/ai.js');
const { Vehicle } = await import('../../../src/physics/vehicle.js');
const { resolveCollisions } = await import('../../../src/physics/collision.js');

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2);
const opt = { car: 'bmw-z4-gt3', skills: [0.98, 0.88], seed: 8919, json: false,
  trace: 0, maxT: 900, speedFactor: 1 };
const trackIds = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--car') opt.car = argv[++i];
  else if (a === '--skill') opt.skills = argv[++i].split(',').map(Number);
  else if (a === '--seed') opt.seed = Number(argv[++i]);
  else if (a === '--json') opt.json = true;
  else if (a === '--trace') opt.trace = Number(argv[++i]); // print every N sim-seconds
  else if (a === '--max-t') opt.maxT = Number(argv[++i]);
  else if (a === '--speed-factor') opt.speedFactor = Number(argv[++i]);
  else trackIds.push(a);
}
const defs = trackIds.length
  ? trackIds.map((id) => {
      const d = trackById(id);
      if (!d) { console.error(`unknown track id: ${id}`); process.exit(2); }
      return d;
    })
  : TRACKS;
const carDef = carById(opt.car);
if (!carDef) { console.error(`unknown car id: ${opt.car}`); process.exit(2); }

const fmtLap = (s) => {
  if (!Number.isFinite(s)) return 'DNF';
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(3).padStart(6, '0')}`;
};

// ---------------------------------------------------------------- one run
function runLap(track, trackDef, skill) {
  const vehicle = new Vehicle(carDef,
    { abs: true, tc: true, autoGear: true, stability: 0.4 });
  const slot = track.gridSlots(1)[0]; // pole, as game grid slot 0
  vehicle.reset(slot.x, slot.z, slot.heading);
  const ai = new AIController(skill, track.racingLine, {
    carDef, aggression: 0.5, seed: opt.seed, trackWidth: trackDef.width,
    speedFactor: opt.speedFactor,
  });

  const FRAME = 1 / 60, PHYS = 1 / 120, MAX_T = opt.maxT;
  let surf = track.sampleSurface(vehicle.state.x, vehicle.state.z);
  let prevProg = surf.progress;
  // Unwrapped progress; grid slot sits behind the line, so start negative.
  let total = prevProg > 0.5 ? prevProg - 1 : prevProg;
  let t = 0;
  const crossT = {}; // total-progress boundary (0,1,2) -> interpolated time
  let topKmh = 0, topKmhFlying = 0, minKmhFlying = Infinity;
  let samples = 0, offSamples = 0, beyondSamples = 0, kerbSamples = 0;
  let maxLat = 0, worst = null; // flying lap
  let barrierHits = 0, barrierMaxImpact = 0;
  const modes = {};
  let progJumps = 0, nan = false, stuckSince = null, lastAdvanceT = 0, lastAdvanceTotal = total;

  while (total < 2 && t < MAX_T) {
    const st = vehicle.state;
    const input = ai.update(st, [], FRAME, true);
    modes[ai.debug.mode] = (modes[ai.debug.mode] || 0) + 1;

    // Surface at 60 Hz, reused for both physics substeps (as game.js).
    surf = track.sampleSurface(st.x, st.z);
    const surface = { surface: surf.surface, grip: surf.grip,
      progress: surf.progress, lateral: surf.lateral,
      heading: surf.heading, curvature: surf.curvature };

    for (let k = 0; k < 2; k++) {
      const inp = k === 0 ? input : { ...input, gearUp: false, gearDown: false };
      vehicle.step(PHYS, inp, surface);
      const events = resolveCollisions([vehicle], track, PHYS);
      for (const ev of events) {
        if (ev.type === 'barrier' && ev.impactSpeed > 0.5) {
          barrierHits++;
          barrierMaxImpact = Math.max(barrierMaxImpact, ev.impactSpeed);
        }
      }
    }
    t += FRAME;
    if (opt.trace && Math.abs(t / opt.trace - Math.round(t / opt.trace)) < FRAME / opt.trace / 2) {
      console.log(`  t=${t.toFixed(0)} prog=${surf.progress.toFixed(3)} lat=${surf.lateral.toFixed(1)} ` +
        `${surf.surface} kmh=${st.speedKmh.toFixed(0)} tgt=${(ai.debug.targetSpeed * 3.6).toFixed(0)} ` +
        `mode=${ai.debug.mode} steer=${input.steer.toFixed(2)} thr=${input.throttle.toFixed(2)} ` +
        `brk=${input.brake.toFixed(2)} gear=${st.gear} lineDist=${ai.debug.lineDist.toFixed(1)}`);
    }
    if (!Number.isFinite(st.x + st.z + st.speedKmh)) { nan = true; break; }
    topKmh = Math.max(topKmh, st.speedKmh);

    // Unwrap progress from the surface sample taken at frame start;
    // a >1% jump in 1/60 s is a nearest-section switch, not travel.
    let d = surf.progress - prevProg;
    if (d < -0.5) d += 1; else if (d > 0.5) d -= 1;
    if (Math.abs(d) > 0.01) { progJumps++; d = 0; }
    const prevTotal = total;
    total += d;
    prevProg = surf.progress;
    for (const b of [0, 1, 2]) {
      if (crossT[b] === undefined && prevTotal < b && total >= b && d > 0) {
        crossT[b] = t - FRAME + FRAME * ((b - prevTotal) / d);
      }
    }
    if (total - lastAdvanceTotal > 0.002) {
      lastAdvanceTotal = total; lastAdvanceT = t; stuckSince = null;
    } else if (t - lastAdvanceT > 20 && stuckSince === null) {
      stuckSince = t;
    }

    // Flying-lap stats (progress 1.0 -> 2.0).
    if (total >= 1 && total < 2) {
      samples++;
      if (surf.surface === 'grass' || surf.surface === 'gravel') offSamples++;
      else if (surf.surface === 'kerb') kerbSamples++;
      if (Math.abs(surf.lateral) > surf.halfWidth) beyondSamples++;
      topKmhFlying = Math.max(topKmhFlying, st.speedKmh);
      if (st.speedKmh > 1) minKmhFlying = Math.min(minKmhFlying, st.speedKmh);
      if (Math.abs(surf.lateral) > maxLat) {
        maxLat = Math.abs(surf.lateral);
        worst = { progress: +surf.progress.toFixed(3),
          lateral: +surf.lateral.toFixed(1), surface: surf.surface,
          kmh: Math.round(st.speedKmh) };
      }
    }
  }

  const lap1 = crossT[1] !== undefined && crossT[0] !== undefined
    ? crossT[1] - crossT[0] : NaN;
  const flying = crossT[2] !== undefined && crossT[1] !== undefined
    ? crossT[2] - crossT[1] : NaN;
  return {
    track: trackDef.id, skill,
    lengthM: +track.lengthM.toFixed(1),
    completed: total >= 2 && !nan,
    progress: +total.toFixed(3), simSeconds: +t.toFixed(1),
    lap1Standing: lap1, lapFlying: flying,
    avgKmhFlying: Number.isFinite(flying) ? +(track.lengthM / flying * 3.6).toFixed(1) : NaN,
    topKmh: Math.round(topKmh), topKmhFlying: Math.round(topKmhFlying),
    minKmhFlying: Number.isFinite(minKmhFlying) ? Math.round(minKmhFlying) : NaN,
    offTrackPct: samples ? +(100 * offSamples / samples).toFixed(2) : NaN,
    beyondLinePct: samples ? +(100 * beyondSamples / samples).toFixed(2) : NaN,
    kerbPct: samples ? +(100 * kerbSamples / samples).toFixed(2) : NaN,
    maxLatM: +maxLat.toFixed(1), worst,
    barrierHits, barrierMaxImpactMs: +barrierMaxImpact.toFixed(1),
    modes, progJumps, nan, stuckSince,
    damage: +vehicle.state.damage.toFixed(3),
  };
}

// ---------------------------------------------------------------- main
console.log(`AI full-lap probe: car=${carDef.id} (${carDef.class}, ` +
  `top ${carDef.topSpeedKmh} km/h, grip ${carDef.tyreGrip}) ` +
  `skills=${opt.skills.join(',')} seed=${opt.seed} aggression=0.5`);
const results = [];
for (const trackDef of defs) { // serial: one track built at a time
  const track = buildTrack(trackDef, null, { geometry: false });
  for (const skill of opt.skills) {
    const r = runLap(track, trackDef, skill);
    results.push(r);
    console.log(
      `${r.completed ? 'PASS' : 'FAIL'} ${r.track.padEnd(20)} skill=${skill} ` +
      `len=${r.lengthM}m flying=${fmtLap(r.lapFlying)} lap1=${fmtLap(r.lap1Standing)} ` +
      `avg=${r.avgKmhFlying}km/h top=${r.topKmhFlying}km/h min=${r.minKmhFlying}km/h ` +
      `off=${r.offTrackPct}% beyond=${r.beyondLinePct}% kerb=${r.kerbPct}% ` +
      `maxLat=${r.maxLatM}m barrier=${r.barrierHits} ` +
      `worst=${JSON.stringify(r.worst)} modes=${JSON.stringify(r.modes)}` +
      (r.completed ? '' : ` progress=${r.progress} stuckSince=${r.stuckSince} nan=${r.nan}`));
  }
}
if (opt.json) console.log(JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.completed);
console.log(`\n${results.length - failed.length}/${results.length} runs completed 2 laps` +
  (failed.length ? `; FAILED: ${failed.map((r) => `${r.track}@${r.skill}`).join(', ')}` : ''));
process.exit(failed.length ? 1 : 0);
