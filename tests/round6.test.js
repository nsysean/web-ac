// Round-6 test suite (pure Node: node:test + node:assert/strict).
// Covers: 13-track roster + new circuits, draft/kerb/exhaust vehicle feedback,
// AIController 60 s clean run + slipstream + grass recovery, headless audio
// safety, elevated wet-reflection plane and proximity-radar local geometry.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../qa/reviewers/fast-circuit/register-three.mjs';

const THREE = await import('three');
const { TRACKS } = await import('../src/data/tracks.js');
const { CARS } = await import('../src/data/cars.js');
const { Vehicle } = await import('../src/physics/vehicle.js');
const { AIController } = await import('../src/race/ai.js');
const { EngineAudio } = await import('../src/audio/engine.js');
const { Sfx } = await import('../src/audio/sfx.js');
const { WetReflection } = await import('../src/world/wetReflection.js');
const { radarRelative } = await import('../src/ui/hud.js');

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

const ASPHALT = Object.freeze({
  surface: 'asphalt', grip: 1, progress: 0, lateral: 0,
  heading: null, y: 0, grade: 0,
});
const KERB = Object.freeze({ ...ASPHALT, surface: 'kerb', grip: 0.88 });
const GT3 = CARS.find((c) => c.id === 'bmw-z4-gt3') || CARS[0];
const AUTO_ASSISTS = Object.freeze({ autoGear: true, abs: true, tc: true, stability: 0 });
const MANUAL_ASSISTS = Object.freeze({ autoGear: false, abs: true, tc: false, stability: 0 });
const DT = 1 / 60;

// ---------------------------------------------------------------------------
// 1. Track roster (13 circuits, including the four new layouts)
// ---------------------------------------------------------------------------

test('tracks: 13+ circuits with unique ids and the four new layouts', () => {
  assert.ok(TRACKS.length >= 13, `expected >= 13 tracks, got ${TRACKS.length}`);
  const ids = TRACKS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'track ids must be unique');
  for (const id of [
    'monza', 'spa-francorchamps', 'brands-hatch-indy', 'silverstone-gp',
    'imola', 'zandvoort', 'red-bull-ring', 'nurburgring-gp', 'laguna-seca',
    'interlagos', 'bathurst', 'fuji', 'tsukuba',
  ]) {
    assert.ok(ids.includes(id), `missing track id ${id}`);
  }
});

test('tracks: all circuits expose finite corners, elevation, widths and pit side', () => {
  const validPitSide = (v) => v === 1 || v === -1 || v === 'left' || v === 'right';
  for (const t of TRACKS) {
    assert.ok(typeof t.id === 'string' && t.id.length > 0, 'track id');
    assert.ok(typeof t.name === 'string' && t.name.length > 0, `${t.id} name`);
    assert.ok(finite(t.lengthM) && t.lengthM >= 500, `${t.id} lengthM=${t.lengthM}`);
    assert.ok(Array.isArray(t.controlPoints) && t.controlPoints.length >= 4,
      `${t.id} controlPoints`);
    for (const p of t.controlPoints) {
      assert.ok(Array.isArray(p) && finite(p[0]) && finite(p[1]),
        `${t.id} control point not finite: ${JSON.stringify(p)}`);
    }
    assert.ok(Array.isArray(t.corners) && t.corners.length >= 3, `${t.id} corners`);
    for (const c of t.corners) {
      assert.ok(c && typeof c.name === 'string' && c.name.length > 0,
        `${t.id} corner name`);
      assert.ok(finite(c.progress) && c.progress >= 0 && c.progress <= 1,
        `${t.id} corner ${c.name} progress=${c.progress}`);
    }

    // Elevation: object/number array or third coordinate on controlPoints.
    let elevationOk = false;
    if (Array.isArray(t.elevation) && t.elevation.length >= 2) {
      elevationOk = t.elevation.every((e) => (
        typeof e === 'number' ? finite(e)
          : e && finite(e.progress) && finite(e.y)
      ));
    }
    const cpWithY = t.controlPoints.filter((p) => Array.isArray(p) && p.length >= 3);
    const cpElevationOk = cpWithY.length === t.controlPoints.length && cpWithY.length >= 4
      && cpWithY.every((p) => finite(p[2]));
    assert.ok(elevationOk || cpElevationOk, `${t.id} has no finite elevation data`);

    // Width: scalar nominal width always finite; optional profile entries valid.
    assert.ok(finite(t.width) && t.width > 0, `${t.id} width=${t.width}`);
    if (t.kerbWidth !== undefined) {
      assert.ok(finite(t.kerbWidth) && t.kerbWidth > 0, `${t.id} kerbWidth=${t.kerbWidth}`);
    }
    if (t.widthProfile !== undefined) {
      assert.ok(Array.isArray(t.widthProfile) && t.widthProfile.length >= 2,
        `${t.id} widthProfile`);
      for (const w of t.widthProfile) {
        assert.ok(w && finite(w.progress) && finite(w.width) && w.width > 0,
          `${t.id} widthProfile entry ${JSON.stringify(w)}`);
      }
    }
    if (t.pitSide !== undefined) {
      assert.ok(validPitSide(t.pitSide), `${t.id} pitSide=${t.pitSide}`);
    }
  }
});

test('tracks: interlagos, bathurst, fuji, tsukuba carry full new-track data', () => {
  const validPitSide = (v) => v === 1 || v === -1 || v === 'left' || v === 'right';
  for (const id of ['interlagos', 'bathurst', 'fuji', 'tsukuba']) {
    const t = TRACKS.find((x) => x.id === id);
    assert.ok(t, `missing ${id}`);
    assert.ok(finite(t.lengthM) && t.lengthM > 1500, `${id} lengthM=${t.lengthM}`);
    assert.ok(Array.isArray(t.corners) && t.corners.length >= 4, `${id} corners`);
    assert.ok(t.corners.every((c) => finite(c.progress) && c.progress >= 0 && c.progress <= 1
      && typeof c.name === 'string' && c.name.length > 0), `${id} corner fields`);
    assert.ok(Array.isArray(t.elevation) && t.elevation.length >= 4, `${id} elevation`);
    assert.ok(t.elevation.every((e) => e && finite(e.progress) && finite(e.y)),
      `${id} elevation entries must be finite {progress,y}`);
    assert.ok(Array.isArray(t.widthProfile) && t.widthProfile.length >= 4,
      `${id} widthProfile`);
    assert.ok(t.widthProfile.every((w) => w && finite(w.progress) && finite(w.width) && w.width > 0),
      `${id} widthProfile entries must be finite {progress,width>0}`);
    assert.ok(finite(t.kerbWidth) && t.kerbWidth > 0, `${id} kerbWidth=${t.kerbWidth}`);
    assert.ok(validPitSide(t.pitSide), `${id} pitSide=${t.pitSide}`);
  }
});

// ---------------------------------------------------------------------------
// 2. Radar local-frame math (heading 0 = -Z, forward=(sin h,-cos h))
// ---------------------------------------------------------------------------

test('radar: rival transform uses forward=(sin h,-cos h), right=(cos h,sin h)', () => {
  // heading 0 faces -Z: 5 m ahead (-Z) and 3 m right (+X).
  const ahead = radarRelative(10, 20, 0, 10, 15, 0);
  assert.ok(near(ahead.forward, 5));
  assert.ok(near(ahead.right, 0));
  assert.ok(near(ahead.distance, 5));
  assert.ok(near(ahead.rel, 0));
  const right = radarRelative(0, 0, 0, 3, 0, 0);
  assert.ok(near(right.forward, 0));
  assert.ok(near(right.right, 3));
  assert.ok(near(right.distance, 3));

  // heading +PI/2 faces +X: +X is ahead, +Z is right, -Z is left.
  const eastAhead = radarRelative(0, 0, Math.PI / 2, 4, 0, Math.PI / 2);
  assert.ok(near(eastAhead.forward, 4));
  assert.ok(near(eastAhead.right, 0));
  const eastRight = radarRelative(0, 0, Math.PI / 2, 0, 4, Math.PI / 2);
  assert.ok(near(eastRight.right, 4));
  assert.ok(near(eastRight.forward, 0));
  const eastLeft = radarRelative(0, 0, Math.PI / 2, 0, -4, 0);
  assert.ok(near(eastLeft.right, -4));
  assert.ok(near(eastLeft.forward, 0));
  assert.ok(near(eastLeft.rel, -Math.PI / 2));

  // Arbitrary heading: construct world point from local (forward=4, right=3).
  const h = 0.7;
  const fx = Math.sin(h), fz = -Math.cos(h);
  const rx = Math.cos(h), rz = Math.sin(h);
  const px = 5, pz = -2;
  const loc = radarRelative(px, pz, h,
    px + fx * 4 + rx * 3, pz + fz * 4 + rz * 3, h + 0.4);
  assert.ok(near(loc.forward, 4));
  assert.ok(near(loc.right, 3));
  assert.ok(near(loc.distance, 5));
  assert.ok(near(loc.rel, 0.4));

  // Relative heading wraps to [-PI, PI].
  const wrapped = radarRelative(0, 0, -3.0, 1, 0, 3.0);
  assert.ok(wrapped.rel > -Math.PI && wrapped.rel < Math.PI);
  assert.ok(near(wrapped.rel, 6.0 - Math.PI * 2, 1e-9));
});

// ---------------------------------------------------------------------------
// 3. Vehicle draft / kerbVib / exhaustPop
// ---------------------------------------------------------------------------

test('vehicle.setDraft: clamps, rejects NaN, resets to 0, reduces drag at speed', () => {
  const v = new Vehicle(GT3, AUTO_ASSISTS);
  assert.equal(typeof v.setDraft, 'function', 'Vehicle.setDraft must exist');
  assert.equal(v.setDraft(0.6), 0.6);
  assert.equal(v.state.draftFactor, 0.6);
  assert.equal(v.setDraft(5), 1);
  assert.equal(v.state.draftFactor, 1);
  assert.equal(v.setDraft(-2), 0);
  assert.equal(v.state.draftFactor, 0);
  assert.equal(v.setDraft(NaN), 0);
  assert.equal(v.state.draftFactor, 0);
  assert.equal(v.setDraft(Infinity), 0);
  assert.equal(v.state.draftFactor, 0);
  assert.equal(v.setDraft('not-a-number'), 0);
  assert.equal(v.setDraft(undefined), 0);

  v.setDraft(0.8);
  assert.equal(v.state.draftFactor, 0.8);
  v.reset(0, 0, 0);
  assert.equal(v.state.draftFactor, 0, 'reset() clears draft factor');
  assert.ok(!(v.state.draftFactor > 0));

  // 15 s full-throttle run from rest: drafting keeps more speed at high speed.
  const run = (draft) => {
    const car = new Vehicle(GT3, AUTO_ASSISTS);
    car.reset(0, 0, 0);
    car.setDraft(draft);
    for (let i = 0; i < 900; i++) car.step(DT, { throttle: 1 }, ASPHALT);
    return car.state.speedKmh;
  };
  const cleanAir = run(0);
  const inTow = run(1);
  assert.ok(finite(cleanAir) && finite(inTow), 'speeds finite');
  assert.ok(cleanAir > 150, `baseline should reach high speed, got ${cleanAir.toFixed(1)} km/h`);
  assert.ok(inTow > cleanAir + 1,
    `draft should reduce aero drag: clean=${cleanAir.toFixed(2)} tow=${inTow.toFixed(2)} km/h`);
});

test('vehicle kerbVib: > 0 on kerb while moving, 0 on asphalt and after reset', () => {
  const v = new Vehicle(GT3, AUTO_ASSISTS);
  for (let i = 0; i < 180; i++) v.step(DT, { throttle: 1 }, ASPHALT);
  assert.equal(v.state.kerbVib, 0, 'asphalt kerbVib must be 0');
  assert.ok(v.state.speedKmh > 20, 'car should be moving before kerb test');

  for (let i = 0; i < 30; i++) v.step(DT, { throttle: 0.5 }, KERB);
  assert.ok(finite(v.state.kerbVib) && v.state.kerbVib > 0 && v.state.kerbVib <= 1,
    `kerbVib on kerb should be in (0,1], got ${v.state.kerbVib}`);
  assert.equal(v.state.surface, 'kerb');

  const back = v.step(DT, { throttle: 0.5 }, ASPHALT);
  assert.equal(back.kerbVib, 0, 'kerbVib returns to 0 on asphalt');
  assert.equal(back.surface, 'asphalt');

  v.reset(0, 0, 0);
  assert.equal(v.state.kerbVib, 0, 'kerbVib resets to 0');
});

test('vehicle exhaustPop: high-rpm lift, cooldown and downshift trigger', () => {
  // High-RPM throttle lift (auto gearbox, full throttle until > 70% redline).
  const v = new Vehicle(GT3, AUTO_ASSISTS);
  let guard = 0;
  while (v.state.rpm <= v.carDef.redlineRpm * 0.7 && guard++ < 1800) {
    v.step(DT, { throttle: 1 }, ASPHALT);
  }
  assert.ok(v.state.rpm > v.carDef.redlineRpm * 0.7,
    `did not reach high rpm (rpm=${v.state.rpm})`);
  assert.ok(v.state.gear > 0, 'in a forward gear');
  const lift = v.step(DT, { throttle: 0 }, ASPHALT);
  assert.equal(lift.exhaustPop, true, 'high-rpm throttle lift pops');
  assert.equal(v.step(DT, { throttle: 0 }, ASPHALT).exhaustPop, false,
    'pop is a single-step pulse');

  // Re-open and lift within the 0.35 s cooldown -> suppressed.
  for (let i = 0; i < 4; i++) v.step(DT, { throttle: 1 }, ASPHALT);
  const earlyLift = v.step(DT, { throttle: 0 }, ASPHALT);
  assert.equal(earlyLift.exhaustPop, false, 'cooldown suppresses a quick re-lift');

  // Hold throttle past the cooldown, then lift -> pops again.
  for (let i = 0; i < 25; i++) v.step(DT, { throttle: 0.9 }, ASPHALT);
  const laterLift = v.step(DT, { throttle: 0 }, ASPHALT);
  assert.equal(laterLift.exhaustPop, true, 'pop returns after cooldown');

  // Aggressive downshift at high RPM (manual gearbox, 3rd -> 2nd).
  const m = new Vehicle(GT3, MANUAL_ASSISTS);
  m.reset(0, 0, 0);
  const step = (inp) => m.step(DT, inp, ASPHALT);
  for (let i = 0; i < 120; i++) step({ throttle: 1 });
  assert.equal(m.state.gear, 1, 'manual starts in 1st');
  step({ throttle: 1, gearUp: true });
  assert.equal(m.state.gear, 2, 'upshift to 2nd');
  for (let i = 0; i < 120; i++) step({ throttle: 1 });
  step({ throttle: 1, gearUp: true });
  assert.equal(m.state.gear, 3, 'upshift to 3rd');
  for (let i = 0; i < 120; i++) step({ throttle: 1 });
  assert.equal(m.state.gear, 3);

  let coast = 0;
  while (m.state.rpm > m.carDef.redlineRpm * 0.62 && coast++ < 1200) {
    step({ throttle: 0 });
  }
  assert.ok(coast > 22, `coast must clear the 0.35 s pop cooldown (steps=${coast})`);
  assert.equal(m.state.gear, 3);
  const down = step({ throttle: 0, gearDown: true });
  assert.equal(down.gear, 2, 'downshifted 3rd -> 2nd');
  assert.equal(down.exhaustPop, true, 'aggressive downshift triggers exhaustPop');
});

// ---------------------------------------------------------------------------
// 4. AIController: 60 s clean run, slipstream, off-track grass recovery
// ---------------------------------------------------------------------------

function makeCircle(radius, width) {
  const length = 2 * Math.PI * radius;
  const point = (progress, lateral = 0) => {
    const a = progress * Math.PI * 2;
    const s = Math.sin(a), c = Math.cos(a);
    return {
      x: radius * s - s * lateral,
      z: -radius * c + c * lateral,
      heading: wrap(Math.PI / 2 + a),
      progress: ((progress % 1) + 1) % 1,
    };
  };
  const surfaceAt = (x, z) => {
    const radial = Math.hypot(x, z);
    const lateral = radius - radial; // + = right, toward the centre
    const absLat = Math.abs(lateral);
    const a = Math.atan2(x, -z);
    const progress = (((a / (Math.PI * 2)) % 1) + 1) % 1;
    let surface = 'grass';
    let grip = 0.5;
    if (absLat <= width / 2 + 5) { surface = 'asphalt'; grip = 1; }
    else if (absLat <= width / 2 + 8) { surface = 'kerb'; grip = 0.85; }
    return {
      surface, grip, progress, lateral,
      heading: wrap(Math.PI / 2 + a), y: 0, grade: 0,
    };
  };
  const line = (speedMs) => {
    const pts = [];
    for (let i = 0; i < 240; i++) {
      const p = point(i / 240, 0);
      pts.push({ ...p, speed: speedMs });
    }
    return pts;
  };
  return { radius, width, length, point, surfaceAt, line };
}

test('AI: 60 s clean run on a circle stays finite, on track and moving', () => {
  const circle = makeCircle(450, 14);
  const v = new Vehicle(GT3, AUTO_ASSISTS);
  const start = circle.point(0);
  v.reset(start.x, start.z, start.heading);
  const ai = new AIController(0.9, circle.line(45), {
    carDef: GT3, seed: 1234, startDelay: 0, lineOffset: 0, trackWidth: 14,
  });
  const steps = Math.round(60 / DT);
  let distance = 0;
  let maxAbsLat = 0;
  let maxSpeedKmh = 0;
  let bad = null;
  let prevX = v.state.x, prevZ = v.state.z;
  let sawSlipstreamFlag = false;
  for (let i = 0; i < steps; i++) {
    const s = v.state;
    const surf = circle.surfaceAt(s.x, s.z);
    const input = ai.update({ ...s, progress: surf.progress, lateral: surf.lateral }, [], DT);
    for (const k of ['throttle', 'brake', 'steer']) {
      if (!finite(input[k])) { bad = { i, field: `input.${k}`, value: input[k] }; break; }
    }
    if (bad) break;
    assert.ok(input.steer >= -1.0001 && input.steer <= 1.0001, `steer range at step ${i}`);
    assert.ok(input.throttle >= 0 && input.throttle <= 1, `throttle range at step ${i}`);
    assert.ok(input.brake >= 0 && input.brake <= 1, `brake range at step ${i}`);
    if (typeof ai.debug.slipstream === 'boolean') sawSlipstreamFlag = true;
    v.step(DT, input, surf);
    const q = v.state;
    for (const k of ['x', 'z', 'heading', 'vx', 'vz', 'speedKmh', 'rpm', 'gear']) {
      if (!finite(q[k])) { bad = { i, field: `state.${k}`, value: q[k] }; break; }
    }
    if (bad) break;
    distance += Math.hypot(q.x - prevX, q.z - prevZ);
    prevX = q.x; prevZ = q.z;
    maxAbsLat = Math.max(maxAbsLat, Math.abs(circle.radius - Math.hypot(q.x, q.z)));
    maxSpeedKmh = Math.max(maxSpeedKmh, q.speedKmh);
  }
  assert.equal(bad, null, `non-finite value at step ${bad?.i}: ${bad?.field}=${bad?.value}`);
  assert.ok(sawSlipstreamFlag, 'AI debug.slipstream is exposed');
  assert.ok(Number.isFinite(ai.debug.targetSpeed) && finite(ai.debug.lineDist),
    'AI debug targets stay finite');
  assert.ok(distance > 1200, `AI covered only ${distance.toFixed(0)} m in 60 s`);
  assert.ok(maxAbsLat < 15, `AI left the track: max lateral ${maxAbsLat.toFixed(1)} m`);
  assert.ok(maxSpeedKmh > 120, `AI max speed only ${maxSpeedKmh.toFixed(0)} km/h`);
  assert.ok(distance > 0 && Number.isFinite(v.state.x) && Number.isFinite(v.state.z));
});

test('AI: seeks slipstream behind a lead car on a straight and stays finite', () => {
  // R=3000 m gives curvature 0.00033 < AI straight threshold 0.004.
  const straight = makeCircle(3000, 12);
  const line = straight.line(42);
  const aiTow = new AIController(0.9, line, {
    carDef: GT3, seed: 5, startDelay: 0, lineOffset: 0, trackWidth: 12,
  });
  const aiClean = new AIController(0.9, line, {
    carDef: GT3, seed: 5, startDelay: 0, lineOffset: 0, trackWidth: 12,
  });
  let pEgo = 0.001;
  let pLead = pEgo + 16 / straight.length;
  let towFrames = 0;
  let cleanFrames = 0;
  let maxTowOffset = 0;
  for (let i = 0; i < 180; i++) {
    const ep = straight.point(pEgo);
    const lp = straight.point(pLead, 1.1); // lead offset 1.1 m right of centre
    const egoState = {
      x: ep.x, z: ep.z, heading: ep.heading,
      vx: Math.sin(ep.heading) * 40, vz: -Math.cos(ep.heading) * 40,
      speed: 40, speedKmh: 144, surface: 'asphalt',
    };
    const leadState = {
      x: lp.x, z: lp.z, heading: lp.heading,
      vx: Math.sin(lp.heading) * 40.5, vz: -Math.cos(lp.heading) * 40.5,
      speed: 40.5, speedKmh: 145.8, brake: 0, surface: 'asphalt',
    };
    const withLead = aiTow.update(egoState, [leadState], DT);
    const alone = aiClean.update(egoState, [], DT);
    for (const inp of [withLead, alone]) {
      assert.ok(finite(inp.throttle) && finite(inp.brake) && finite(inp.steer));
    }
    if (aiTow.debug.slipstream) towFrames++;
    if (aiClean.debug.slipstream) cleanFrames++;
    maxTowOffset = Math.max(maxTowOffset, Math.abs(aiTow.towOffset));
    pEgo += (40 * DT) / straight.length;
    pLead += (40.5 * DT) / straight.length;
  }
  assert.ok(towFrames > 120,
    `expected slipstream behind lead car, got ${towFrames}/180 frames`);
  assert.equal(cleanFrames, 0, 'clean air must not report slipstream');
  assert.ok(maxTowOffset > 0.3,
    `AI should tuck toward the lead's lane, max towOffset=${maxTowOffset.toFixed(3)}`);
  assert.ok(Math.abs(aiClean.towOffset) < 0.05,
    `clean-air towOffset should stay ~0, got ${aiClean.towOffset.toFixed(3)}`);
  assert.ok(aiTow.mode === 'normal' && Number.isFinite(aiTow.towOffset));
});

test('AI: off-track grass start recovers onto the asphalt without NaN', () => {
  const circle = makeCircle(450, 14);
  const v = new Vehicle(GT3, AUTO_ASSISTS);
  const start = circle.point(0, -18); // 18 m left of centre => grass
  v.reset(start.x, start.z, start.heading);
  // Seed forward speed (fixture): 22 m/s, then sync through one physics step.
  v._u = 22;
  const firstSurf = circle.surfaceAt(v.state.x, v.state.z);
  assert.equal(firstSurf.surface, 'grass', 'fixture starts on grass');
  v.step(DT, { throttle: 0.4 }, firstSurf);

  const ai = new AIController(0.9, circle.line(45), {
    carDef: GT3, seed: 7, startDelay: 0, lineOffset: 0, trackWidth: 14,
  });
  let sawOffTrack = false;
  let recoveredAt = -1;
  let bad = null;
  for (let i = 0; i < 720; i++) {
    const s = v.state;
    const surf = circle.surfaceAt(s.x, s.z);
    const input = ai.update({ ...s, progress: surf.progress, lateral: surf.lateral }, [], DT);
    for (const k of ['throttle', 'brake', 'steer']) {
      if (!finite(input[k])) { bad = { i, field: `input.${k}`, value: input[k] }; break; }
    }
    if (bad) break;
    if (input.throttle < 0 || input.throttle > 1 || input.brake < 0 || input.brake > 1
      || Math.abs(input.steer) > 1.0001) {
      bad = { i, field: 'input range', value: JSON.stringify(input) };
      break;
    }
    if (ai.debug.offTrack === true) sawOffTrack = true;
    v.step(DT, input, surf);
    const q = v.state;
    for (const k of ['x', 'z', 'heading', 'vx', 'vz', 'speedKmh', 'rpm', 'gear']) {
      if (!finite(q[k])) { bad = { i, field: `state.${k}`, value: q[k] }; break; }
    }
    if (bad) break;
    const absLat = Math.abs(circle.radius - Math.hypot(q.x, q.z));
    if (recoveredAt < 0 && q.surface === 'asphalt' && absLat <= 7 && q.speedKmh > 20) {
      recoveredAt = i;
    }
  }
  assert.equal(bad, null, `non-finite at step ${bad?.i}: ${bad?.field}=${bad?.value}`);
  assert.equal(sawOffTrack, true, 'AI should report debug.offTrack on grass');
  assert.ok(recoveredAt >= 0,
    `AI did not rejoin asphalt within 12 s (final surface=${v.state.surface}, ` +
    `lat=${(circle.radius - Math.hypot(v.state.x, v.state.z)).toFixed(1)} m)`);
  const finalLat = circle.radius - Math.hypot(v.state.x, v.state.z);
  assert.ok(Math.abs(finalLat) < 4,
    `AI final lateral offset ${finalLat.toFixed(2)} m after 12 s`);
  assert.ok(v.state.speedKmh > 40,
    `AI should be driving again after rejoining, got ${v.state.speedKmh.toFixed(1)} km/h`);
  assert.ok(ai.mode === 'normal', `AI unexpected recovery mode ${ai.mode}`);
});

// ---------------------------------------------------------------------------
// 5. Audio modules safe headless (Node, no WebAudio / DOM globals)
// ---------------------------------------------------------------------------

test('audio: EngineAudio constructs, resolves profiles and updates headless', () => {
  assert.equal(typeof globalThis.AudioContext, 'undefined', 'Node has no WebAudio');
  const e = new EngineAudio({ isOpponent: true, distance: 12, volume: 0.5 });
  assert.equal(e.isOpponent, true);
  assert.equal(e.distance, 12);
  assert.equal(e.volume, 0.5);

  // update/setters before start are silent no-ops, never throw.
  assert.doesNotThrow(() => {
    e.update(6000, 1, 0.8, 12, false);
    e.update({ rpm: 7000, throttle: 0.9, load: 1, distance: 15, gear: 3 });
    e.setGear(4);
    e.setDistance(30);
    e.setPitLimiter(true);
    e.setVolume(0.25);
    e.setVolume(NaN);
  });
  assert.equal(e.volume, 0.25, 'setVolume ignores NaN');
  assert.equal(e.distance, 30);

  // start() resolves the car profile even though no AudioContext exists.
  const ret = e.start({ engine: 'v12turbo', redlineRpm: 9000, idleRpm: 1200 }, { volume: 0.7 });
  assert.equal(ret, e, 'start() is chainable');
  assert.equal(e.running, false, 'remains silent headless');
  assert.equal(e._profile.cylinders, 12);
  assert.equal(e._profile.turbo, true);
  assert.equal(e._profile.redline, 9000);
  assert.equal(e._profile.idle, 1200);
  assert.doesNotThrow(() => { e.update(8500, 0.9, 1, 10); e.stop(); e.dispose(); });
  assert.equal(e.running, false);

  // New Wankel / flat profiles and malformed carDefs stay safe.
  assert.doesNotThrow(() => {
    e.start({ engine: 'rotary4', redlineRpm: 10000, idleRpm: 1100 });
    assert.equal(e._profile.cylinders, 8, '4-rotor Wankel = 8 firing pulses');
    assert.equal(e._profile.redline, 10000);
    e.start('flat6');
    assert.equal(e._profile.cylinders, 6);
    e.start({ engine: 'unknown', redlineRpm: 500, idleRpm: 900 });
    assert.ok(Number.isFinite(e._profile.redline) && e._profile.redline > e._profile.idle);
    e.start(null);
    assert.ok(Number.isFinite(e._profile.cylinders));
    e.stop();
  });
});

test('audio: Sfx headless constructor, update, one-shots and stop are no-ops', () => {
  const s = new Sfx();
  assert.equal(s.running, false);
  assert.equal(s.volume, 1);
  assert.equal(s.tyreSkidOnset, 133);

  // Headless start returns false without throwing and still records car class.
  assert.equal(s.start({ class: 'gt3' }), false);
  assert.equal(s.running, false);
  assert.equal(s.carClass, 'gt3');

  assert.doesNotThrow(() => {
    s.update({ speedKmh: 220, rpm: 7000, gear: 4, slipAngleF: 0.12, kerbVib: 0.6 }, 'kerb', DT, { class: 'formula' });
    s.update({ speedKmh: 90, vx: 20, vz: 5 }, { surface: 'grass', grip: 0.45 }, DT);
    s.update(null, null, NaN);
    s.click(); s.hover(); s.shift(); s.crash(0.8); s.kerbRumble(0.5);
    s.offTrack(); s.scrape(0.6); s.lap(); s.finish(); s.reset();
    s.countdownBeep(false, 2); s.countdownBeep(true);
    s.play('collision', 0.4); s.play('shift'); s.play('unknown-sound');
  });
  assert.equal(s.running, false);
  assert.equal(s._nodes, null);

  assert.equal(s.setTyreSkidOnset(999), 200);
  assert.equal(s.setTyreSkidOnset(10), 50);
  assert.equal(s.setTyreSkidOnset(133), 133);
  assert.equal(s.setTyreSkidOnset(NaN), 133);
  assert.equal(s.setCarClass('FORMULA'), 'formula');
  assert.equal(s.setCar({ class: 'gt3' }), 'gt3');
  assert.doesNotThrow(() => { s.stop(); s.dispose(); s.stop(); });
  assert.equal(s.running, false);
});

// ---------------------------------------------------------------------------
// 6. Wet reflection: syntax/import + elevated planeY mirror math
// ---------------------------------------------------------------------------

test('wetReflection: patches asphalt shader and mirrors camera across elevated planeY', () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
  camera.position.set(0, 7.2, 12);
  camera.lookAt(0, 1.2, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const material = new THREE.MeshStandardMaterial({ color: 0x1b1f24 });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), material);
  road.visible = true;
  const scene = new THREE.Scene();
  scene.add(road);
  let surfaceY = 2.5;
  const track = {
    materials: { asphalt: material },
    roadMeshes: [road],
    sampleSurface: () => ({ y: surfaceY }),
  };

  const cameraUpY = new THREE.Vector3(0, 1, 0)
    .transformDirection(camera.matrixWorld).y;
  const rendered = [];
  const renderer = {
    getDrawingBufferSize(v) { return v.set(1280, 720); },
    getRenderTarget() { return null; },
    getViewport(v) { return v.set(0, 0, 1280, 720); },
    getScissor(v) { return v.set(0, 0, 1280, 720); },
    getScissorTest() { return false; },
    setRenderTarget() {}, setViewport() {}, setScissor() {}, setScissorTest() {},
    render(sc, cam) {
      rendered.push({
        scene: sc,
        cam,
        x: cam.position.x, y: cam.position.y, z: cam.position.z,
        upY: cam.up.y,
        roadVisible: road.visible,
      });
    },
  };

  const wet = new WetReflection(renderer, scene, track, { quality: 'low' });
  assert.ok(material.userData.__wetReflection, 'material patched via userData');
  assert.equal(wet.planeY, 0);
  assert.equal(wet.active, false);

  // Shader template injection hooks.
  const shader = {
    vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader: '#include <common>\n#include <map_fragment>\n'
      + '#include <roughnessmap_fragment>\n#include <opaque_fragment>',
    uniforms: {},
  };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uWetness, wet._uniforms.uWetness);
  assert.equal(shader.uniforms.uReflMap, wet._uniforms.uReflMap);
  assert.equal(shader.uniforms.uReflMatrix, wet._uniforms.uReflMatrix);
  assert.match(shader.vertexShader, /varying vec4 vReflCoord/);
  assert.match(shader.vertexShader, /uReflMatrix \* wetWorldPos/);
  assert.match(shader.fragmentShader, /uniform float uWetness/);
  assert.match(shader.fragmentShader, /texture2D\( uReflMap/);
  assert.equal(typeof material.customProgramCacheKey(), 'string');

  // Explicit elevated planeY = 3: mirror y = 2*h - y, up reflected, road hidden.
  wet.update(camera, 0.8, 3);
  assert.equal(wet.active, true);
  assert.equal(wet.planeY, 3);
  assert.equal(wet._uniforms.uWetness.value, 0.8);
  assert.equal(rendered.length, 1);
  assert.ok(near(rendered[0].y, 2 * 3 - 7.2), `virtual cam y=${rendered[0].y}`);
  assert.ok(near(rendered[0].x, 0) && near(rendered[0].z, 12), 'x/z unchanged');
  assert.ok(near(rendered[0].upY, -cameraUpY, 1e-9),
    `up vector reflected across plane: upY=${rendered[0].upY}, want ${-cameraUpY}`);
  assert.equal(rendered[0].roadVisible, false, 'road hidden during reflection pass');
  assert.equal(road.visible, true, 'road visibility restored after pass');

  // No explicit planeY: samples the track surface height (2.5).
  wet.update(camera, 0.8);
  assert.equal(wet.planeY, 2.5);
  assert.equal(rendered.length, 2);
  assert.ok(near(rendered[1].y, 2 * 2.5 - 7.2), `sampled plane virtual y=${rendered[1].y}`);

  // Explicit planeY wins over sampled surface; negative heights work too.
  wet.update(camera, 0.5, -1.25);
  assert.equal(wet.planeY, -1.25);
  assert.ok(near(rendered[2].y, 2 * -1.25 - 7.2));
  assert.equal(wet._uniforms.uWetness.value, 0.5);

  // Track without sampleSurface falls back to y = 0.
  const flat = new WetReflection(renderer, scene,
    { materials: { asphalt: material }, roadMeshes: [road] }, { quality: 'low' });
  flat.update(camera, 0.6);
  assert.equal(flat.planeY, 0);
  assert.ok(near(rendered[3].y, -7.2));
  flat.dispose();

  // Dry / invalid frames skip rendering and clear uniforms.
  const countBefore = rendered.length;
  wet.update(camera, 0);
  assert.equal(wet.active, false);
  assert.equal(wet._uniforms.uWetness.value, 0);
  wet.update(null, 0.8);
  wet.update(camera, NaN);
  wet.update(camera, 0.8, NaN); // NaN planeY falls back to sampled surface
  assert.equal(rendered.length, countBefore + 1, 'only the NaN-planeY wet call rendered');
  assert.equal(wet.planeY, surfaceY);
  assert.ok(Number.isFinite(wet._uniforms.uReflMatrix.value.elements[0]));

  // Dispose is idempotent, restores the material and stops rendering.
  wet.dispose();
  wet.dispose();
  assert.equal(wet.active, false);
  assert.equal(wet._rt, null);
  assert.equal(material.userData.__wetReflection, undefined);
  const afterDispose = rendered.length;
  wet.update(camera, 0.9, 3);
  assert.equal(rendered.length, afterDispose, 'disposed instance does not render');
});
