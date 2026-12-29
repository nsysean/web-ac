// Reviewer 6: loading / grid / countdown / start lights.
// Real clicks only: menu Quick Race -> select Go! -> hold W through lights -> launch.
// Usage: node qa/reviewers/loading-countdown/drive.mjs <iter>
import { launchGame, clickText, shot, sleep, gameState } from '../harness.mjs';

const iter = process.argv[2] || 'iter1';
const dir = 'qa/reviewers/loading-countdown';
const s = await launchGame({ width: 800, height: 450 });
const log = [];
const t0 = Date.now();
const note = (m) => { const line = `[${((Date.now() - t0) / 1000).toFixed(2)}s] ${m}`; log.push(line); console.log(line); };

async function shotSafe(name) {
  for (let a = 1; a <= 2; a++) {
    try { await Promise.race([shot(s.page, `${dir}/${iter}-${name}.png`),
      sleep(60000).then(() => { throw new Error('shot timeout 60s'); })]);
      note(`shot ${name} ok attempt=${a}`); return; }
    catch (e) { note(`shot ${name} ERR attempt=${a} ${e.message}`); await sleep(1000); }
  }
}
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
      signedKmh: g?.playerState ? +(g.playerState.speedMs*3.6).toFixed(1) : null,
      x: g?.playerState ? +g.playerState.x.toFixed(1) : null, z: g?.playerState ? +g.playerState.z.toFixed(1) : null,
      thr: g?.playerState?.throttle, brk: g?.playerState?.brake, hb: g?.playerState?.handbrake,
      jump: g?.director?.entries?.find(e=>e.isPlayer)?.jumpStart ?? null,
      aiSigned: g?.entries ? g.entries.slice(1,4).map(e=>+(e.vehicle.state.speedMs*3.6).toFixed(1)) : null,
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
  note(`click Quick Race -> ${await clickText(s.page, 'Quick Race')}`);
  await sleep(1500);
  note(`select probe ${JSON.stringify(await probe(s.page))}`);

  const goClick = clickText(s.page, 'Go!');
  await sleep(120);
  await shotSafe('loading');
  note(`loading probe ${JSON.stringify(await probe(s.page))}`);
  note(`click Go! -> ${await goClick}`);

  // Hold W from before lights-out: false-start / locked-car check + launch.
  await s.page.keyboard.down('KeyW');
  let shotGrid = false, shotMid = false, shotGo = false, prevLit = -1, maxPreGoSpeed = 0, maxPreGoRpm = 0, minSignedPreGo = 0, gridPos = null;
  const deadline = Date.now() + 900000;
  while (Date.now() < deadline) {
    const p = await probe(s.page);
    const lit = (p.hudLights || []).filter((c) => c.includes('red')).length;
    const green = (p.hudLights || []).filter((c) => c.includes('green')).length;
    if (p.state === 'countdown') {
      maxPreGoSpeed = Math.max(maxPreGoSpeed, Math.abs(p.signedKmh || 0)); minSignedPreGo = Math.min(minSignedPreGo, p.signedKmh || 0); maxPreGoRpm = Math.max(maxPreGoRpm, p.rpm || 0); if (!gridPos && p.x != null) gridPos = [p.x, p.z];
      if (!shotGrid && lit >= 1) { await shotSafe('grid'); shotGrid = true; note(`grid ${JSON.stringify(p)}`); }
      if (lit !== prevLit) { note(`lights red=${lit} green=${green} ${JSON.stringify(p)}`); prevLit = lit; }
      if (lit >= 3 && !shotMid) { await shotSafe('lights'); shotMid = true; }
    }
    if (p.state === 'race') {
      if (!shotGo) {
        note(`GO/race ${JSON.stringify(p)} maxPreGoSpeed=${maxPreGoSpeed} minSignedPreGo=${minSignedPreGo} maxPreGoRpm=${maxPreGoRpm} gridPos=${JSON.stringify(gridPos)} dispM=${gridPos?Math.hypot(p.x-gridPos[0],p.z-gridPos[1]).toFixed(2):'?'}`);
        await shotSafe('go'); shotGo = true;
        await sleep(3000);
        note(`launch+2.5s ${JSON.stringify(await probe(s.page))}`);
        await shotSafe('launch');
        break;
      }
    }
    await sleep(180);
  }
  await s.page.keyboard.up('KeyW').catch(() => {});
  note(`final ${JSON.stringify(await probe(s.page))}`);
  note(`errors: ${s.errors.length ? s.errors.join(' | ') : 'none'}`);
} finally {
  await s.close();
  note('closed');
}
