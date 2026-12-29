// Perf probe: menu fps, driving fps, dynamic-scaler quality, cockpit shot.
// Usage: node qa/reviewers/perf-probe.mjs [tag]
import { launchGame, shot, sleep, fps, gameState, memAvailableMiB } from './harness.mjs';

const tag = process.argv[2] ?? 'perf';
const s = await launchGame();
try {
  const q0 = await s.page.evaluate(() => ({
    quality: window.__webac?.settings?.quality,
    pixelRatio: window.__webac?.renderer?.getPixelRatio(),
    postEnabled: window.__webac?.post?.enabled ?? null,
    postQuality: window.__webac?.post?.quality ?? null,
  }));
  console.log('boot quality:', JSON.stringify(q0), 'memAvail', memAvailableMiB());
  console.log('menu fps(4s):', await fps(s.page, 4000));
  await shot(s.page, `qa/reviewers/${tag}-menu.png`).catch((e) => console.log('menu shot failed', e.message));
  console.log('menu shot done, state', JSON.stringify(await gameState(s.page)));

  await s.page.evaluate(() => window.__webac.startRace({ mode: 'practice' }));
  for (let i = 0; i < 40; i++) {
    await sleep(1000);
    const st = await gameState(s.page);
    if (st.state === 'race' || st.state === 'countdown') { console.log('race state', JSON.stringify(st)); break; }
    if (i === 39) console.log('race never reached', JSON.stringify(st));
  }
  await sleep(6000); // countdown -> green
  await s.page.keyboard.down('KeyW');
  console.log('driving fps(5s, W held):', await fps(s.page, 5000));
  const q1 = await s.page.evaluate(() => ({
    quality: window.__webac?.settings?.quality,
    pixelRatio: window.__webac?.renderer?.getPixelRatio(),
    cameraMode: window.__webac?.cameraMode,
    speedKmh: Math.round(window.__webac?.playerState?.speedKmh ?? 0),
    gear: window.__webac?.playerState?.gear,
  }));
  console.log('driving quality:', JSON.stringify(q1));
  await shot(s.page, `qa/reviewers/${tag}-driving.png`).catch((e) => console.log('driving shot failed', e.message));
  await s.page.keyboard.up('KeyW');

  // Cockpit: cycle camera with C until cockpit, screenshot (builder no-throw check)
  for (let i = 0; i < 10; i++) {
    const mode = await s.page.evaluate(() => window.__webac?.cameraMode);
    if (mode === 'cockpit') break;
    await s.page.keyboard.press('KeyC');
    await sleep(700);
  }
  console.log('cameraMode:', await s.page.evaluate(() => window.__webac?.cameraMode));
  await sleep(1500);
  await shot(s.page, `qa/reviewers/${tag}-cockpit.png`).catch((e) => console.log('cockpit shot failed', e.message));
  console.log('cockpit fps(3s):', await fps(s.page, 3000));
  console.log('errors:', s.errors.length ? s.errors : 'none');
  console.log('perf warnings:', s.warnings.filter((w) => w.includes('perf') || w.includes('cockpit') || w.includes('postfx')));
} finally { await s.close(); }
console.log('closed, lock released');
