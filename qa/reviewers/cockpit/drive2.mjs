// R3 cockpit: node qa/reviewers/cockpit/drive2.mjs <iter> [class...]  (grid shot/class, short)
import { launchGame, shot, sleep, gameState } from '../harness.mjs';
const iter = process.argv[2] || 'iter2';
const ALL = [['road','abarth-500-assetto-corse'],['gt3','bmw-z4-gt3'],['formula','ferrari-sf15-t'],['classic','ferrari-312t']];
const want = process.argv.slice(3);
const cars = want.length ? ALL.filter(([c]) => want.includes(c)) : ALL;
const dir = 'qa/reviewers/cockpit';
async function safeShot(page, p) {
  for (let i = 0; i < 3; i++) { try { await shot(page, p); return p; } catch (e) { console.log('safeShot retry', p, String(e).slice(0,120)); await sleep(1500); } }
  return null;
}
const s = await launchGame(); const log = [];
try {
  for (const [cls, carId] of cars) {
    // VM auto-detects quality=low (cores<=4) and carMesh then skips the
    // cockpit build entirely (ckInfo null, iter5); force the shipped
    // default medium so the interior under review actually exists.
    await s.page.evaluate((id) => { window.__webac.settings.quality = 'medium'; window.__webac.startRace({ carId: id, mode: 'practice', opponents: 0, trackId: 'monza' }); }, carId);
    await sleep(3500);
    for (let i = 0; i < 6; i++) {
      const m = await s.page.evaluate(() => window.__webac?.cameraRig?.mode);
      if (m === 'cockpit') break;
      await s.page.keyboard.press('KeyC'); await sleep(500);
    }
    await sleep(1200);
    const probe = await s.page.evaluate(() => {
      const g = window.__webac, rig = g.cameraRig;
      const cam = rig?.camera;
      let ck = null;
      g.scene?.traverse((o) => { if (!ck && o.name === 'cockpit') ck = o; });
      let ckInfo = null;
      if (ck) {
        const wp = ck.getWorldPosition(ck.position.clone());
        let meshes = 0, fwd = 0, noDepth = 0, visChain = [];
        ck.traverse((o) => { if (o.isMesh) { meshes++; if (o.renderOrder > 900) fwd++; if (o.material && o.material.depthTest === false) noDepth++; } });
        for (let o = ck; o; o = o.parent) visChain.push(o.visible);
        ckInfo = { world: [wp.x, wp.y, wp.z].map(v=>+v.toFixed(2)), local: [ck.position.x, ck.position.y, ck.position.z],
          meshes, fwd, noDepth, visChain, eye: ck.userData?.eye, leds: ck.userData?.ledCount,
          camDist: cam ? +cam.position.distanceTo(wp).toFixed(3) : null };
      }
      return { mode: rig?.mode, carClass: rig?.carClass, fov: cam?.fov,
        camPos: cam ? [cam.position.x, cam.position.y, cam.position.z].map(v=>+v.toFixed(2)) : null,
        state: g.state, carId: g.config?.carId, ckInfo };
    }).catch(e => ({ err: String(e) }));
    const p = await safeShot(s.page, `${dir}/${iter}-${cls}-grid.png`);
    log.push([cls, probe, p, await gameState(s.page)]);
    console.log(cls, JSON.stringify(probe));
  }
} finally { console.log(JSON.stringify({ iter, log, errors: s.errors, warnings: s.warnings.slice(0,20) }, null, 1)); await s.close(); }
console.log('closed');
