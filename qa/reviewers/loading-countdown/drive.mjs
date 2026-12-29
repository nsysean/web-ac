// Reviewer 6: loading / grid / countdown / start lights.
// Real clicks only: menu Quick Race -> select Go! -> hold W through lights -> launch.
// Usage: node qa/reviewers/loading-countdown/drive.mjs <iter>
import { launchGame, clickText, shot, sleep, gameState } from '../harness.mjs';

const iter = process.argv[2] || 'iter1';
const dir = 'qa/reviewers/loading-countdown';
const s = await launchGame();
const log = [];
const t0 = Date.now();
const note = (m) => { const line = `[${((Date.now() - t0) / 1000).toFixed(2)}s] ${m}`; log.push(line); console.log(line); };

async function probe(page) {
  return page.evaluate(() => {
    const g = window.__webac;
    const lights = [...document.querySelectorAll('.ac-light')].map((e) => e.className.replace('ac-light', '').trim() || 'off');
    const housing = document.querySelector('.ac-lights');
    return {
      state: g?.state, countdownT: g?.countdownT != null ? +g.countdownT.toFixed(2) : null,
      phase: g?.director?.phase, dirLights: g?.director?.startLights ?? null,
      hold: g?.director?._holdSec != null ? +g.director._holdSec.toFixed(2) : null,
      speedKmh: g?.playerState ? Math.round(g.playerState.speedKmh) : null,
      gear: g?.playerState?.gear, rpm: g?.playerState ? Math.round(g.playerState.rpm) : null,
      entries: g?.entries?.length, loading: !!document.querySelector('.web-ac-loading'),
      housingShown: housing ? housing.classList.contains('ac-show') : null,
      hudLights: lights, goShown: !!document.querySelector('.ac-go.ac-show'),
      msg: g?.message || '',
      loadText: document.querySelector('.web-ac-loading')?.innerText?.replace(/\n+/g,' | ') || null,
      gantry: (g?.track?.group?.userData?.startLights||[]).map(l=>l.material?.emissive?.getHexString?.()||'?'),
      flagBanner: document.querySelector('.ac-flag-banner')?.className || null,
    };
  }).catch((e) => ({ probeError: String(e).slice(0, 120) }));
}

try {
  note(`booted=${s.booted} state=${JSON.stringify(await gameState(s.page))}`);
  await shot(s.page, `${dir}/${iter}-menu.png`);
  note(`click Quick Race -> ${await clickText(s.page, 'Quick Race')}`);
  await sleep(1200);
  await shot(s.page, `${dir}/${iter}-select.png`);
  note(`select probe ${JSON.stringify(await probe(s.page))}`);

  // Throttle CPU so the loading paint is capturable before the sync build ends.
  const cdp = await s.page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 12 }).catch(() => {});
  const goClick = clickText(s.page, 'Go!');
  await sleep(350);
  await shot(s.page, `${dir}/${iter}-loading.png`).catch((e) => note(`loading shot err ${e.message}`));
  note(`loading probe ${JSON.stringify(await probe(s.page))}`);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
  note(`click Go! -> ${await goClick}`);

  // Hold W from before lights-out: false-start / locked-car check + launch.
  await s.page.keyboard.down('KeyW');
  let shotGrid = false, shotMid = false, shotGo = false, prevLit = -1, maxPreGoSpeed = 0;
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const p = await probe(s.page);
    const lit = (p.hudLights || []).filter((c) => c.includes('red')).length;
    const green = (p.hudLights || []).filter((c) => c.includes('green')).length;
    if (p.state === 'countdown') {
      maxPreGoSpeed = Math.max(maxPreGoSpeed, Math.abs(p.speedKmh || 0));
      if (!shotGrid) { await shot(s.page, `${dir}/${iter}-grid.png`); shotGrid = true; note(`grid ${JSON.stringify(p)}`); }
      if (lit !== prevLit) { note(`lights red=${lit} green=${green} ${JSON.stringify(p)}`); prevLit = lit; }
      if (lit >= 3 && !shotMid) { await shot(s.page, `${dir}/${iter}-lights.png`); shotMid = true; }
    }
    if (p.state === 'race') {
      if (!shotGo) {
        note(`GO/race ${JSON.stringify(p)} maxPreGoSpeed=${maxPreGoSpeed}`);
        await shot(s.page, `${dir}/${iter}-go.png`); shotGo = true;
        await sleep(2500);
        note(`launch+2.5s ${JSON.stringify(await probe(s.page))}`);
        await shot(s.page, `${dir}/${iter}-launch.png`);
        break;
      }
    }
    await sleep(180);
  }
  await s.page.keyboard.up('KeyW');
  note(`final ${JSON.stringify(await probe(s.page))}`);
  note(`errors: ${s.errors.length ? s.errors.join(' | ') : 'none'}`);
} finally {
  await s.close();
  note('closed');
}
