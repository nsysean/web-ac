// Reviewer 11 R3: Monza visual tour + AI lap verification in ONE session.
// Why teleport/step: headless SwiftShader + RAM thrash dilates game time
// ~50x (iter2: 8 s countdown took ~390 s real, 0/17 milestones in 330 s).
// Keyboard driving a lap is not feasible in-session; instead place the car
// at each corner milestone (vehicle.reset at track.pointAt), let camera
// settle, screenshot; hold W briefly on pit straight as a drive check;
// then verify AI lap by stepping physics synchronously in-page
// (_pollInputs + _physicsStep, no rendering) with 5 opponents in practice.
// Usage: node qa/reviewers/fast-circuit/tour.mjs <iterN>
import { launchGame, shot, sleep, gameState } from '../harness.mjs';

const iter = process.argv[2] || 'iter3';
const dir = 'qa/reviewers/fast-circuit';
const s = await launchGame();
const page = s.page;
async function safeShot(path) {
  try {
    await Promise.race([shot(page, path),
      sleep(45000).then(() => { throw new Error('shot cap 45s'); })]);
    console.log('shot ok', path);
  } catch (e) { console.log('shot failed', path, String(e).slice(0, 90)); }
}
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(page)));
  await page.evaluate(() => window.__webac.startRace(
    { mode: 'practice', trackId: 'monza', opponents: 0 }));
  // wait for player/track
  for (let i = 0; i < 60; i++) {
    const ok = await page.evaluate(() =>
      !!(window.__webac.playerState && window.__webac.track)).catch(() => false);
    if (ok) break;
    await sleep(2000);
  }
  console.log('practice state', JSON.stringify(await gameState(page)));
  console.log('track', JSON.stringify(await page.evaluate(() => ({
    lengthM: window.__webac.track.lengthM,
    corners: window.__webac.track.trackDef.corners,
  }))));

  const stops = [
    [0.995, 'start-gantry'], [0.03, 'pit-straight'],
    [0.12, 'rettifilo-approach'], [0.157, 'rettifilo'],
    [0.23, 'grande'], [0.345, 'roggia-approach'], [0.385, 'roggia-exit'],
    [0.44, 'lesmo1'], [0.50, 'lesmo2'], [0.63, 'serraglio'],
    [0.705, 'ascari'], [0.885, 'parabolica-entry'], [0.915, 'parabolica'],
  ];
  for (const [prog, name] of stops) {
    const placed = await page.evaluate((p) => {
      const g = window.__webac;
      const pose = g.track.pointAt(p, 0);
      g.player.vehicle.reset(pose.x, pose.z, pose.heading);
      return { x: Math.round(pose.x), z: Math.round(pose.z),
               heading: +pose.heading.toFixed(2) };
    }, prog).catch((e) => ({ error: String(e) }));
    console.log(`stop ${name} progress=${prog}`, JSON.stringify(placed));
    await sleep(9000); // frames + camera settle under dilation
    await safeShot(`${dir}/${iter}-${name}.png`);
  }

  // Drive check: pit straight, hold W 25 s real, report speed/progress.
  await page.evaluate(() => {
    const g = window.__webac;
    const pose = g.track.pointAt(0.01, 0);
    g.player.vehicle.reset(pose.x, pose.z, pose.heading);
  });
  await sleep(4000);
  await page.keyboard.down('KeyW');
  await sleep(25000);
  await page.keyboard.up('KeyW');
  console.log('drive-check', JSON.stringify(await page.evaluate(() => {
    const g = window.__webac, p = g.playerState;
    const surf = g.track.sampleSurface(p.x, p.z);
    return { speedKmh: Math.round(p.speedKmh), progress: +surf.progress.toFixed(4),
             lateral: +surf.lateral.toFixed(1), surface: surf.surface };
  })));
  await safeShot(`${dir}/${iter}-drive-check.png`);

  // AI lap verification: practice, 5 opponents, step physics in-page.
  console.log('AI check: practice monza 5 opponents, stepped physics');
  await page.evaluate(() => window.__webac.startRace(
    { mode: 'practice', trackId: 'monza', opponents: 5 }));
  for (let i = 0; i < 60; i++) {
    const n = await page.evaluate(() => window.__webac.entries?.length || 0)
      .catch(() => 0);
    if (n >= 6) break;
    await sleep(2000);
  }
  await sleep(5000);
  let aiDone = false, aiRows = null, gameSec = 0;
  for (let chunk = 0; chunk < 80 && !aiDone; chunk++) {
    const st = await page.evaluate(() => {
      const g = window.__webac;
      // 5 game-seconds per chunk: poll AI at 10 Hz, physics 120 Hz.
      for (let i = 0; i < 600; i++) {
        if (i % 12 === 0) g._pollInputs(0.1);
        g._physicsStep(1 / 120, i % 12 === 0);
      }
      return { phase: g.director?.phase, trackLen: Math.round(g.track.lengthM),
        rows: (g.standings || []).map((r) => ({ pos: r.position,
          player: !!r.isPlayer, lap: r.lap ?? null,
          totalProgress: r.totalProgress != null ? +r.totalProgress.toFixed(3) : null,
          bestLapMs: r.bestLapMs ?? null, lastLapMs: r.lastLapMs ?? null })) };
    }).catch((e) => ({ error: String(e).slice(0, 200) }));
    gameSec += 5;
    console.log(`ai gameSec=${gameSec}`, JSON.stringify(st));
    const ai = (st.rows || []).filter((r) => !r.player);
    if (ai.some((r) => (r.lap ?? 0) >= 2 || r.bestLapMs > 0)) {
      aiDone = true; aiRows = ai;
    }
    if (st.error) break;
  }
  await sleep(6000);
  await safeShot(`${dir}/${iter}-ai-check.png`);
  console.log('AI_LAP_DONE', aiDone, 'gameSec', gameSec, JSON.stringify(aiRows));
  console.log('errors', s.errors.length ? s.errors.slice(0, 20) : 'none');
} finally { await s.close(); }
console.log('closed');
