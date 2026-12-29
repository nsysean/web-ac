// Reviewer 9 cockpit drive: node qa/reviewers/cockpit/drive.mjs <iter> [class...]
import { launchGame, clickText, shot, sleep, holdKeys, gameState } from '../harness.mjs';
const iter = process.argv[2] || 'iter1';
const ALL = [['road','bmw-m3-e92'],['gt3','bmw-z4-gt3'],['formula','ferrari-sf15-t'],['classic','ferrari-312t'],['drift','bmw-m3-e30-drift']];
const want = process.argv.slice(3);
const cars = want.length ? ALL.filter(([c]) => want.includes(c)) : ALL;
const dir = 'qa/reviewers/cockpit';
const modeOf = (page) => page.evaluate(() => window.__webac?.cameraRig?.mode ?? window.__webac?.cameraMode);
async function waitRace(page, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const st = await gameState(page); if (st.state === 'race') return st; await sleep(500); }
  return gameState(page);
}
const s = await launchGame(); const log = [];
try {
  const probe = await s.page.evaluate(async () => {
    const m = await import('/src/world/cockpit.js'); const out = {};
    for (const cls of ['road','gt3','formula','classic','drift']) {
      try { const c = m.buildCockpit({ class: cls, redlineRpm: 8000 }, '#c8102e');
        let meshes = 0; c.group.traverse((o) => { if (o.isMesh) meshes++; });
        c.update({ rpm: 7600, gear: 3, speedKmh: 142, fuel: 0.6, deltaMs: -342, lap: 2, position: 4 });
        out[cls] = { ok: true, meshes, leds: c.group.userData.ledCount, eye: c.group.userData.eye };
      } catch (e) { out[cls] = { ok: false, error: String(e && e.message || e) }; }
    } return out;
  }).catch((e) => ({ probeError: String(e) }));
  log.push(['buildCockpit probe', probe]);
  log.push(['click Practice', await clickText(s.page, 'Practice')]); await sleep(1200);
  await shot(s.page, `${dir}/${iter}-select.png`);
  log.push(['click Go!', await clickText(s.page, 'Go!')]); await sleep(2500);
  log.push(['after Go', await gameState(s.page), await modeOf(s.page)]);
  for (const [cls, carId] of cars) {
    const cur = await s.page.evaluate(() => window.__webac?.config?.carId);
    if (cur !== carId) { await s.page.evaluate((id) => window.__webac.startRace({ carId: id, mode: 'practice', opponents: 0, trackId: 'monza' }), carId); await sleep(1800); }
    const carClass = await s.page.evaluate(() => window.__webac?.cameraRig?.carClass);
    for (let i = 0; i < 6; i++) { if (await modeOf(s.page) === 'cockpit') break; await s.page.keyboard.press('KeyC'); await sleep(400); }
    const mode = await modeOf(s.page);
    const st0 = await waitRace(s.page); await sleep(600);
    await shot(s.page, `${dir}/${iter}-${cls}-grid.png`);
    await s.page.keyboard.down('KeyW');
    let st1 = await gameState(s.page);
    for (let i = 0; i < 24 && (st1.player?.speedKmh ?? 0) < 40; i++) { await sleep(1000); st1 = await gameState(s.page); }
    await shot(s.page, `${dir}/${iter}-${cls}-drive.png`);
    await s.page.keyboard.down('KeyA'); await sleep(1400);
    await shot(s.page, `${dir}/${iter}-${cls}-steerL.png`);
    await s.page.keyboard.up('KeyA');
    await s.page.keyboard.down('KeyD'); await sleep(2000);
    await shot(s.page, `${dir}/${iter}-${cls}-steerR.png`);
    await s.page.keyboard.up('KeyD'); await s.page.keyboard.up('KeyW');
    await holdKeys(s.page, ['Space'], 900);
    log.push([cls, { carId, mode, carClass, st0: st0.state, st1, st2: await gameState(s.page) }]);
    await s.page.keyboard.press('KeyR'); await sleep(700);
  }
} finally { console.log(JSON.stringify({ iter, log, errors: s.errors, warnings: s.warnings }, null, 1)); await s.close(); }
console.log('closed');
