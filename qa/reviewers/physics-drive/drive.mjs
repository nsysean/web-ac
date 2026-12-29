// Reviewer 13 physics-drive probes. Usage: node drive.mjs <iter> [carId] [trackId]
// Repeatable: same script every iteration; numbers printed as JSON lines.
import { launchGame, clickText, shot, sleep, gameState } from '../harness.mjs';

const ITER = process.argv[2] ?? '1';
const CAR = process.argv[3] ?? 'bmw-m3-e92';
const TRACK = process.argv[4] ?? 'monza';
const DIR = 'qa/reviewers/physics-drive';
const out = (k, v) => console.log(`RESULT ${k} ${JSON.stringify(v)}`);

const s = await launchGame();
const page = s.page;
const held = new Set();
async function setKey(k, down) {
  if (down && !held.has(k)) { held.add(k); await page.keyboard.down(k); }
  if (!down && held.has(k)) { held.delete(k); await page.keyboard.up(k); }
}
async function releaseAll() { for (const k of [...held]) await setKey(k, false); }
const tap = async (k, ms = 120) => { await page.keyboard.down(k); await sleep(ms); await page.keyboard.up(k); };

const snap = () => page.evaluate(() => {
  const g = window.__webac, p = g.playerState, t = g.track;
  if (!p) return { state: g.state };
  const surf = t?.sampleSurface ? t.sampleSurface(p.x, p.z) : null;
  return {
    state: g.state, phase: g.director?.phase ?? null,
    speedKmh: +p.speedKmh.toFixed(1), gear: p.gear, rpm: Math.round(p.rpm),
    x: +p.x.toFixed(1), z: +p.z.toFixed(1), heading: +p.heading.toFixed(3),
    steer: p.steer !== undefined ? +p.steer.toFixed(3) : null,
    throttle: p.throttle ?? null, brake: p.brake ?? null,
    surface: surf?.surface ?? null, lateral: surf ? +surf.lateral.toFixed(1) : null,
    progress: surf ? +surf.progress.toFixed(4) : null,
    damage: p.damage !== undefined ? +(+p.damage).toFixed(3) : null,
    keys: Object.keys(p).slice(0, 40),
  };
});

// target heading + corner speed from centreline lookahead
const nav = (lookM) => page.evaluate((look) => {
  const g = window.__webac, p = g.playerState, t = g.track;
  const surf = t.sampleSurface(p.x, p.z);
  const tp = t.pointAt(surf.progress + look / t.lengthM, 0);
  // heading convention: forward=(sin h,-cos h) => desired h = atan2(dx,-dz)
  const desired = Math.atan2(tp.x - p.x, -(tp.z - p.z));
  let err = desired - p.heading;
  while (err > Math.PI) err -= 2 * Math.PI;
  while (err < -Math.PI) err += 2 * Math.PI;
  // max curvature in next 180m -> corner target speed (latAcc 11 m/s^2 road)
  let kmax = 0, kAt = 0;
  const n = t.samples.length;
  const i0 = Math.floor(surf.progress * n);
  for (let d = 10; d < 200; d += 10) {
    const sm = t.samples[(i0 + Math.round(d / t.lengthM * n)) % n];
    const k = Math.abs(sm.curvature || 0);
    if (k > kmax) { kmax = k; kAt = d; }
  }
  const vCorner = kmax > 0.0004 ? Math.sqrt(11 / kmax) * 3.6 : 999;
  // braking distance needed to reach vCorner by kAt
  return { err: +err.toFixed(3), lateral: +surf.lateral.toFixed(1), progress: +surf.progress.toFixed(4),
           surface: surf.surface, vCorner: Math.round(vCorner), kAt };
}, lookM);

async function steerTo(err, gain = 1) {
  const dead = 0.02;
  await setKey('KeyA', err < -dead);
  await setKey('KeyD', err > dead);
}

// drive with centreline controller; opts: maxMs, speedCapKmh, brakeForCorners, stopWhen(snap,nav)->bool
async function drive(opts = {}) {
  const { maxMs = 60000, speedCap = 999, brakeForCorners = true, label = 'drive' } = opts;
  const t0 = Date.now();
  const samples = [];
  let lastSample = 0, maxSpeed = 0, offMs = 0, lastTick = Date.now();
  let t100 = null, t60 = null;
  while (Date.now() - t0 < maxMs) {
    const st = await snap();
    const look = Math.max(18, st.speedKmh / 3.6 * 1.1);
    const nv = await nav(look);
    const now = Date.now();
    if (st.surface === 'grass' || st.surface === 'gravel') offMs += now - lastTick;
    lastTick = now;
    maxSpeed = Math.max(maxSpeed, st.speedKmh);
    if (t60 === null && st.speedKmh >= 60) t60 = (now - t0) / 1000;
    if (t100 === null && st.speedKmh >= 100) t100 = (now - t0) / 1000;
    if (now - lastSample >= 250) {
      lastSample = now;
      samples.push({ t: +((now - t0) / 1000).toFixed(2), v: st.speedKmh, g: st.gear, rpm: st.rpm,
                     lat: st.lateral, prog: st.progress, surf: st.surface });
    }
    if (opts.stopWhen && opts.stopWhen(st, nv, samples)) break;
    // longitudinal control
    let cap = speedCap;
    if (brakeForCorners && nv.vCorner < 900) {
      // allow speed that can brake to vCorner within kAt metres at ~9 m/s^2
      const vAllow = Math.sqrt(Math.max(0, (nv.vCorner / 3.6) ** 2 + 2 * 8.5 * Math.max(0, nv.kAt - 15))) * 3.6;
      cap = Math.min(cap, Math.max(nv.vCorner, vAllow));
    }
    if (st.speedKmh > cap + 4) { await setKey('KeyW', false); await setKey('KeyS', true); }
    else if (st.speedKmh > cap) { await setKey('KeyW', false); await setKey('KeyS', false); }
    else { await setKey('KeyS', false); await setKey('KeyW', true); }
    await steerTo(nv.err);
    await sleep(90);
  }
  await releaseAll();
  return { label, secs: +((Date.now() - t0) / 1000).toFixed(1), maxSpeed: Math.round(maxSpeed),
           t60, t100, offTrackSec: +(offMs / 1000).toFixed(1), samples };
}

async function reset() {
  await releaseAll();
  await page.evaluate(() => window.__webac.resetCar?.());
  await sleep(700);
  const st = await snap();
  return st;
}

try {
  out('boot', await gameState(page));
  await shot(page, `${DIR}/iter${ITER}-menu.png`);
  const clicked = await clickText(page, 'Quick Drive').catch(() => null);
  out('uiClickQuickDrive', clicked);
  await sleep(1200);
  await shot(page, `${DIR}/iter${ITER}-after-quickdrive.png`);
  // deterministic session via API (practice = no countdown, solo)
  await page.evaluate(async (car, track) => {
    await window.__webac.startRace({ mode: 'practice', carId: car, trackId: track, opponents: 0 });
  }, CAR, TRACK);
  await sleep(2500);
  const st0 = await snap();
  out('sessionStart', { ...st0, keys: undefined });
  out('playerStateKeys', st0.keys);
  out('config', await page.evaluate(() => window.__webac.config));
  out('settingsAssists', await page.evaluate(() => window.__webac.settings?.assists));
  await shot(page, `${DIR}/iter${ITER}-grid.png`);

  // ---- Phase A: launch + lap attempt (0-100, top speed, lap) ----
  const lapStartProg = st0.progress;
  let wrapped = false, prevProg = st0.progress, lapTime = null;
  const lapT0 = Date.now();
  const lap = await drive({
    label: 'lap', maxMs: 115000,
    stopWhen: (st) => {
      if (prevProg > 0.9 && st.progress < 0.1 && !wrapped) {
        // crossed start line; if we started before it, first wrap = lap start, second = lap done
        if (lapStartProg > 0.5 && lapTime === null && (Date.now() - lapT0) > 20000) { lapTime = (Date.now() - lapT0) / 1000; return true; }
        wrapped = true;
      }
      prevProg = st.progress;
      return false;
    },
  });
  out('lap', { ...lap, samples: undefined, lapTimeSec: lapTime, startProg: lapStartProg, endProg: prevProg });
  console.log('LAP_SAMPLES ' + JSON.stringify(lap.samples.filter((_, i) => i % 4 === 0)));
  await shot(page, `${DIR}/iter${ITER}-lap.png`);

  // ---- Phase B: braking 180->0 ----
  await reset();
  const accel = await drive({ label: 'accel180', maxMs: 45000, brakeForCorners: false,
    stopWhen: (st) => st.speedKmh >= 180 });
  out('accelTo180', { ...accel, samples: undefined });
  const b0 = await snap();
  await setKey('KeyS', true);
  const bt0 = Date.now(); let bDist = 0, prev = b0, bSamples = [];
  while (Date.now() - bt0 < 20000) {
    await sleep(200);
    const st = await snap();
    bDist += Math.hypot(st.x - prev.x, st.z - prev.z); prev = st;
    bSamples.push({ t: +((Date.now() - bt0) / 1000).toFixed(2), v: st.speedKmh, g: st.gear, rpm: st.rpm });
    if (st.speedKmh < 2) break;
  }
  await releaseAll();
  const b1 = await snap();
  out('braking', { fromKmh: b0.speedKmh, toKmh: b1.speedKmh, distM: +bDist.toFixed(1),
    timeSec: +((Date.now() - bt0) / 1000).toFixed(2),
    headingDeltaDeg: +(((b1.heading - b0.heading) * 180 / Math.PI)).toFixed(1), samples: bSamples });
  await shot(page, `${DIR}/iter${ITER}-braked.png`);

  // ---- Phase C: steering slalom at ~80 ----
  await reset();
  await drive({ label: 'accel80', maxMs: 30000, brakeForCorners: false, speedCap: 85,
    stopWhen: (st) => st.speedKmh >= 80 });
  const c0 = await snap();
  await setKey('KeyW', true);
  const headings = [];
  for (const [k, ms] of [['KeyA', 700], ['KeyD', 1400], ['KeyA', 1400], ['KeyD', 700]]) {
    await setKey(k, true); await sleep(ms); await setKey(k, false);
    const st = await snap(); headings.push({ k, v: st.speedKmh, heading: st.heading, lat: st.lateral, surf: st.surface });
  }
  await releaseAll();
  const c1 = await snap();
  out('slalom', { startV: c0.speedKmh, endV: c1.speedKmh, startHeading: c0.heading, steps: headings });
  await shot(page, `${DIR}/iter${ITER}-slalom.png`);

  // ---- Phase D: handbrake turn at ~60 ----
  await reset();
  await drive({ label: 'accel60', maxMs: 30000, brakeForCorners: false, speedCap: 65,
    stopWhen: (st) => st.speedKmh >= 60 });
  const d0 = await snap();
  await setKey('Space', true); await setKey('KeyD', true);
  await sleep(1200);
  await releaseAll();
  const d1 = await snap();
  await sleep(800);
  const d2 = await snap();
  out('handbrake', { startV: d0.speedKmh, afterV: d1.speedKmh, settledV: d2.speedKmh,
    headingDeltaDeg: +(((d1.heading - d0.heading) * 180 / Math.PI)).toFixed(1),
    lat: d1.lateral, surf: d1.surface });
  await shot(page, `${DIR}/iter${ITER}-handbrake.png`);

  // ---- Phase E: grass + barrier (steer right off track at speed) ----
  await reset();
  await drive({ label: 'accel100', maxMs: 30000, brakeForCorners: false, speedCap: 110,
    stopWhen: (st) => st.speedKmh >= 100 });
  const e0 = await snap();
  await setKey('KeyW', true); await setKey('KeyD', true);
  const eSamples = []; const et0 = Date.now();
  let barrierHit = null, prevV = e0.speedKmh, maxLat = 0;
  while (Date.now() - et0 < 9000) {
    await sleep(250);
    const st = await snap();
    eSamples.push({ t: +((Date.now() - et0) / 1000).toFixed(2), v: st.speedKmh, lat: st.lateral, surf: st.surface, dmg: st.damage });
    maxLat = Math.max(maxLat, Math.abs(st.lateral ?? 0));
    if (barrierHit === null && prevV - st.speedKmh > 25 && Math.abs(st.lateral ?? 0) > 8) barrierHit = { t: eSamples.at(-1).t, fromV: prevV, toV: st.speedKmh, lat: st.lateral };
    prevV = st.speedKmh;
    if (st.speedKmh < 5 && Date.now() - et0 > 3000) break;
  }
  await releaseAll();
  out('grassBarrier', { startV: e0.speedKmh, maxAbsLateral: +maxLat.toFixed(1), barrierHit, samples: eSamples });
  await shot(page, `${DIR}/iter${ITER}-grass-barrier.png`);

  // ---- Phase F: manual gears ----
  await page.evaluate(() => {
    const g = window.__webac;
    if (g.settings?.assists) g.settings.assists.autoGear = false;
    if (g.player?.vehicle?.assists) g.player.vehicle.assists.autoGear = false;
  });
  await reset();
  const f0 = await snap();
  await setKey('KeyW', true);
  await sleep(6000);
  const f1 = await snap();           // should be bouncing limiter in 1st (or N?)
  await tap('KeyE', 150);
  await sleep(2500);
  const f2 = await snap();
  await tap('KeyE', 150);
  await sleep(2500);
  const f3 = await snap();
  await setKey('KeyW', false); await setKey('KeyS', true);
  await sleep(3000);
  await releaseAll();
  const f4 = await snap();
  out('manualGears', { start: { v: f0.speedKmh, g: f0.gear, rpm: f0.rpm },
    after6sFullThrottle: { v: f1.speedKmh, g: f1.gear, rpm: f1.rpm },
    afterShiftUp1: { v: f2.speedKmh, g: f2.gear, rpm: f2.rpm },
    afterShiftUp2: { v: f3.speedKmh, g: f3.gear, rpm: f3.rpm },
    afterBrake3s: { v: f4.speedKmh, g: f4.gear, rpm: f4.rpm } });
  await shot(page, `${DIR}/iter${ITER}-manual.png`);

  out('errors', s.errors.slice(0, 20));
} catch (e) {
  out('fatal', String(e?.stack ?? e));
  try { await shot(page, `${DIR}/iter${ITER}-fatal.png`); } catch {}
} finally {
  await releaseAll().catch(() => {});
  await s.close();
  console.log('[drive] closed');
}
