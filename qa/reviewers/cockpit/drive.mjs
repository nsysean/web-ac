// Reviewer 9 cockpit drive: node qa/reviewers/cockpit/drive.mjs <iter> [class...]
// Real UI clicks for first entry (Practice -> Go!), C-key camera cycle to
// cockpit, drive+steer screenshots per class. Other classes via
// __webac.startRace (UI car-pick per class would burn the browser queue).
import { launchGame, clickText, shot, sleep, holdKeys, gameState } from '../harness.mjs';

const iter = process.argv[2] || 'iter1';
const ALL = [
  ['road', 'bmw-m3-e92'], ['gt3', 'bmw-z4-gt3'], ['formula', 'ferrari-sf15-t'],
  ['classic', 'ferrari-312t'], ['drift', 'bmw-m3-e30-drift'],
];
const want = process.argv.slice(3);
const cars = want.length ? ALL.filter(([c]) => want.includes(c)) : ALL;
const dir = 'qa/reviewers/cockpit';

const s = await launchGame();
const log = [];
try {
  // Direct probe: does buildCockpit throw per class?
  const probe = await s.page.evaluate(async () => {
    const m = await import('/src/world/cockpit.js');
    const out = {};
    for (const cls of ['road', 'gt3', 'formula', 'classic', 'drift']) {
      try {
        const c = m.buildCockpit({ class: cls, redlineRpm: 8000 }, '#c8102e');
        let meshes = 0; c.group.traverse((o) => { if (o.isMesh) meshes++; });
        c.update({ rpm: 7600, gear: 3, speedKmh: 142, fuel: 0.6, deltaMs: -342, lap: 2, position: 4 });
        out[cls] = { ok: true, meshes, leds: c.group.userData.ledCount,
          eye: c.group.userData.eye, pos: c.group.position.toArray() };
      } catch (e) { out[cls] = { ok: false, error: String(e && e.message || e) }; }
    }
    return out;
  }).catch((e) => ({ probeError: String(e) }));
  log.push(['buildCockpit probe', probe]);

  // Real UI path once.
  log.push(['click Practice', await clickText(s.page, 'Practice')]);
  await sleep(1200);
  await shot(s.page, `${dir}/${iter}-select.png`);
  log.push(['click Go!', await clickText(s.page, 'Go!')]);
  await sleep(2500);
  log.push(['after Go', await gameState(s.page),
    await s.page.evaluate(() => window.__webac?.cameraMode)]);

  for (const [cls, carId] of cars) {
    const cur = await s.page.evaluate(() => window.__webac?.config?.carId);
    if (cur !== carId) {
      await s.page.evaluate((id) =>
        window.__webac.startRace({ carId: id, mode: 'practice', opponents: 0, trackId: 'monza' }), carId);
      await sleep(1800);
    }
    // Per-class cockpit eye (rig API; game.js wire is a claimed one-liner).
    await s.page.evaluate((c) => window.__webac?.cameraRig?.setCarClass?.(c), cls);
    // C-cycle to cockpit (chase -> chaseFar -> cockpit), verify mode.
    for (let i = 0; i < 6; i++) {
      const mode = await s.page.evaluate(() => window.__webac?.cameraMode);
      if (mode === 'cockpit') break;
      await s.page.keyboard.press('KeyC');
      await sleep(350);
    }
    const mode = await s.page.evaluate(() => window.__webac?.cameraMode);
    await sleep(600);
    await shot(s.page, `${dir}/${iter}-${cls}-grid.png`);
    // Drive: throttle, then steer left under power, then right.
    await holdKeys(s.page, ['KeyW'], 4500);
    await shot(s.page, `${dir}/${iter}-${cls}-drive.png`);
    const st1 = await gameState(s.page);
    await holdKeys(s.page, ['KeyW', 'KeyA'], 1100);
    await shot(s.page, `${dir}/${iter}-${cls}-steerL.png`);
    await holdKeys(s.page, ['KeyW', 'KeyD'], 1600);
    await shot(s.page, `${dir}/${iter}-${cls}-steerR.png`);
    await holdKeys(s.page, ['Space'], 900);
    const st2 = await gameState(s.page);
    log.push([cls, { carId, mode, st1, st2 }]);
    await s.page.keyboard.press('KeyR'); // reset to track
    await sleep(700);
  }
} finally {
  console.log(JSON.stringify({ iter, log, errors: s.errors, warnings: s.warnings }, null, 1));
  await s.close();
}
console.log('closed');
