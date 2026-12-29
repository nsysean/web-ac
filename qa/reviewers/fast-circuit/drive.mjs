// Reviewer 11 (fast circuit / Monza visuals) driver.
// Real UI clicks first (Drive -> Monza card -> start), __webac fallback only.
// Then keyboard driving (W/A/S/D) steered by a pure-pursuit follower reading
// the shipped racing line (AI-assist allowed by task); screenshots at corner
// milestones. Usage: node qa/reviewers/fast-circuit/drive.mjs <iterN> [maxSec]
import { launchGame, clickText, shot, sleep, gameState } from '../harness.mjs';

const iter = process.argv[2] || 'iter1';
const maxSec = Number(process.argv[3] || 300);
const dir = 'qa/reviewers/fast-circuit';

const s = await launchGame();
const page = s.page;
const held = new Set();
// Screenshot timeouts under RAM starvation must not kill the lap.
async function safeShot(page, path) {
  // Race a 30 s cap: harness protocolTimeout is 180 s and a hung capture
  // under RAM starvation otherwise eats the whole session (iter2 select).
  try {
    await Promise.race([shot(page, path),
      sleep(30000).then(() => { throw new Error('shot cap 30s'); })]);
    console.log('shot ok', path);
  } catch (e) { console.log('shot failed', path, String(e).slice(0, 80)); }
}
async function setKeys(want) {
  for (const k of [...held]) if (!want.includes(k)) { await page.keyboard.up(k); held.delete(k); }
  for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
}
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(page)));
  if (process.env.FAST) {
    // FAST=1: practice, 0 opponents, no menu/select/grid shots. Iter2 UI
    // race (11 AI + countdown) dilated >5 min under SwiftShader/RAM
    // thrash; practice has no countdown and far less scene load.
    console.log('FAST practice monza');
    await page.evaluate(() => window.__webac.startRace(
      { mode: 'practice', trackId: 'monza', opponents: 0 }));
    await sleep(3000);
  } else {
  await safeShot(page, `${dir}/${iter}-menu.png`);
  console.log('click Drive:', await clickText(page, 'Drive'));
  await sleep(900);
  await safeShot(page, `${dir}/${iter}-select.png`);
  // Monza card (real click)
  const card = await page.evaluate(() => {
    const e = document.querySelector('[data-track-card="monza"]');
    if (!e) return null; const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  console.log('monza card:', card);
  if (card) { await page.mouse.click(card.x, card.y); await sleep(600); }
  // Start button: try common labels, log all buttons if none work
  let started = false;
  for (const label of ['Go!', 'Start Race', 'Start']) {
    const hit = await clickText(page, label);
    console.log(`click "${label}":`, hit);
    if (hit) {
      for (let i = 0; i < 30; i++) { await sleep(1000); const st = await gameState(page);
        if (st.player || ['loading', 'countdown', 'race', 'racing'].includes(st.state)) { started = true; console.log('started via UI', JSON.stringify(st)); break; } }
      if (started) break;
    }
  }
  if (!started) {
    console.log('UI start failed; buttons:', await page.evaluate(() =>
      [...document.querySelectorAll('button,[data-action]')].filter(e => e.getClientRects().length)
        .map(e => e.textContent.trim().slice(0, 40)).join(' | ')));
    console.log('fallback __webac.startRace practice monza');
    await page.evaluate(() => window.__webac.startRace({ mode: 'practice', trackId: 'monza', opponents: 0 }));
    await sleep(3000);
  }
  }
  console.log('race state', JSON.stringify(await gameState(page)));
  if (!process.env.FAST) await safeShot(page, `${dir}/${iter}-grid.png`);
  // Wait out countdown / loading: poll phase
  for (let i = 0; i < 240; i++) {
    const st = await gameState(page);
    if (['racing', 'green', 'running'].includes(st.phase)) break;
    if (i % 20 === 0) console.log('waiting phase', st.phase);
    await sleep(500);
  }
  await sleep(1500);

  // Milestones keyed to iter arg: iter1 = shipped geometry, iter2+ = design3
  // geometry (Rettifilo .157, Grande .213, Roggia .379, Lesmo .440/.500,
  // Serraglio .628, Ascari .697, Parabolica .905).
  const milestones = iter === 'iter1' ? [
    [0.03, 'pit-straight'], [0.10, 'rettifilo-approach'], [0.145, 'rettifilo'],
    [0.20, 'grande-entry'], [0.26, 'grande-exit'], [0.315, 'roggia-approach'],
    [0.345, 'roggia-exit'], [0.385, 'lesmo'], [0.44, 'serraglio'],
    [0.52, 'ascari-approach'], [0.575, 'ascari'], [0.66, 'back-straight'],
    [0.75, 'parabolica-entry'], [0.83, 'parabolica'], [0.92, 'pit-entry'],
    [0.985, 'start-gantry'],
  ] : [
    [0.03, 'pit-straight'], [0.12, 'rettifilo-approach'], [0.155, 'rettifilo'],
    [0.20, 'grande-entry'], [0.245, 'grande-exit'], [0.345, 'roggia-approach'],
    [0.385, 'roggia-exit'], [0.44, 'lesmo1'], [0.50, 'lesmo2'],
    [0.63, 'serraglio'], [0.67, 'ascari-approach'], [0.705, 'ascari'],
    [0.80, 'back-straight'], [0.885, 'parabolica-entry'], [0.915, 'parabolica'],
    [0.97, 'pit-entry'], [0.995, 'start-gantry'],
  ];
  let mi = 0, lastProgress = 0, laps = 0, maxSpeed = 0, offTrack = 0, samples = 0;
  const t0 = Date.now();
  let stuckT = 0, lastPos = null;
  while ((Date.now() - t0) / 1000 < maxSec) {
    const info = await page.evaluate(() => {
      const g = window.__webac, p = g.playerState, t = g.track;
      if (!p || !t) return null;
      const surf = t.sampleSurface(p.x, p.z);
      const rl = t.racingLine, n = rl.length;
      const idx = Math.floor(surf.progress * n) % n;
      const speed = Math.hypot(p.vx || 0, p.vz || 0);
      const lookM = 14 + speed * 1.1;
      const ti = (idx + Math.round(lookM / (t.lengthM / n))) % n;
      const tgt = rl[ti];
      // slowest racing-line speed in next ~140 m (braking target)
      let vMin = 1e9;
      for (let k = 0; k < Math.round(140 / (t.lengthM / n)); k += 2) vMin = Math.min(vMin, rl[(idx + k) % n].speed);
      return { x: p.x, z: p.z, heading: p.heading, speedKmh: p.speedKmh, speed,
               progress: surf.progress, lateral: surf.lateral, surface: surf.surface,
               tx: tgt.x, tz: tgt.z, vMin, phase: g.director?.phase };
    }).catch(() => null);
    if (!info) { await sleep(300); continue; }
    samples++;
    maxSpeed = Math.max(maxSpeed, info.speedKmh || 0);
    if (Math.abs(info.lateral) > 7) offTrack++;
    if (info.progress < lastProgress - 0.5) laps++;
    lastProgress = info.progress;
    // pure pursuit: desired heading to target; heading 0=-Z, fwd=(sin h,-cos h)
    const desired = Math.atan2(info.tx - info.x, -(info.tz - info.z));
    let err = desired - info.heading;
    while (err > Math.PI) err -= 2 * Math.PI;
    while (err < -Math.PI) err += 2 * Math.PI;
    const keys = [];
    // target speed: racing-line min ahead, but keep momentum on straights
    const vTgt = Math.max(info.vMin * 0.92, 12);
    if (info.speed > vTgt + 4 && info.speed > 18) keys.push('KeyS');
    else keys.push('KeyW');
    if (err > 0.035) keys.push('KeyD'); else if (err < -0.035) keys.push('KeyA');
    // stuck recovery: reverse briefly
    if (lastPos && Math.hypot(info.x - lastPos.x, info.z - lastPos.z) < 0.4 && info.speed < 2) stuckT += 0.15; else stuckT = 0;
    lastPos = { x: info.x, z: info.z };
    if (stuckT > 2.5 && info.phase !== 'countdown') { console.log('stuck at progress', info.progress.toFixed(3), 'reversing');
      await setKeys(['KeyS']); await sleep(1200); stuckT = 0; continue; }
    await setKeys(keys);
    if (mi < milestones.length && info.progress >= milestones[mi][0] && info.progress < milestones[mi][0] + 0.08) {
      const [mp, name] = milestones[mi++];
      console.log(`shot ${name} progress=${info.progress.toFixed(3)} speed=${Math.round(info.speedKmh)} lat=${info.lateral.toFixed(1)} surf=${info.surface}`);
      await safeShot(page, `${dir}/${iter}-${name}.png`);
    }
    if (mi >= milestones.length && laps >= 1) break;
    if (samples % 40 === 0) console.log(`t=${Math.round((Date.now()-t0)/1000)}s progress=${info.progress.toFixed(3)} speed=${Math.round(info.speedKmh)} lat=${info.lateral.toFixed(1)} phase=${info.phase}`);
    await sleep(110);
  }
  await setKeys([]);
  console.log(`done laps=${laps} milestones=${mi}/${milestones.length} maxSpeed=${Math.round(maxSpeed)} offTrackSamples=${offTrack}/${samples}`);
  console.log('final', JSON.stringify(await gameState(page)));
  // AI verification in same session: standings rows (lap/bestLapMs/totalProgress)
  console.log('standings', JSON.stringify(await page.evaluate(() =>
    (window.__webac.standings || []).map((r) => ({
      pos: r.position, player: !!r.isPlayer, lap: r.lap,
      bestLapMs: r.bestLapMs, lastLapMs: r.lastLapMs,
      totalProgress: r.totalProgress != null ? +r.totalProgress.toFixed(3) : null,
    }))).catch(() => null)));
  // Optional same-session AI lap verification (avoids a second lock queue):
  // AI_CHECK=1 node drive.mjs iterN — race 5 opponents, player parked,
  // poll standings until an AI completes a lap or 420 s.
  if (process.env.AI_CHECK) {
    console.log('AI check: startRace practice monza 5 opponents (no countdown)');
    await page.evaluate(() => window.__webac.startRace(
      { mode: 'practice', trackId: 'monza', opponents: 5 }));
    const at0 = Date.now(); let aiDone = false, aiRows = null;
    while ((Date.now() - at0) / 1000 < 420) {
      await sleep(5000);
      const st = await page.evaluate(() => {
        const g = window.__webac;
        return { phase: g.director?.phase, trackLen: g.track?.lengthM,
          rows: (g.standings || []).map((r) => ({ pos: r.position,
            player: !!r.isPlayer, lap: r.lap ?? null,
            totalProgress: r.totalProgress != null ? +r.totalProgress.toFixed(3) : null,
            bestLapMs: r.bestLapMs ?? null, lastLapMs: r.lastLapMs ?? null })) };
      }).catch((e) => ({ error: String(e) }));
      console.log(`ai t=${Math.round((Date.now() - at0) / 1000)}s`, JSON.stringify(st));
      const ai = (st.rows || []).filter((r) => !r.player);
      if (ai.some((r) => (r.lap ?? 0) >= 2 || r.bestLapMs > 0)) { aiDone = true; aiRows = ai; break; }
    }
    await safeShot(page, `${dir}/${iter}-ai-check.png`);
    console.log('AI_LAP_DONE', aiDone, JSON.stringify(aiRows));
  }
  console.log('errors', s.errors.length ? s.errors.slice(0, 20) : 'none');
} finally { await setKeys([]).catch(() => {}); await s.close(); }
console.log('closed');
