// Reviewer10 R2 short drive: node drive-short.mjs <iter> [carFragment]
import { launchGame, clickText, shot, sleep, holdKeys, gameState } from '../harness.mjs';
const iter = process.argv[2] || '1';
const carId = process.argv[3] || null;
const P = (n) => `qa/reviewers/chase-car/iter${iter}-${n}.png`;
const s = await launchGame();
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));
  console.log('Practice:', await clickText(s.page, 'Practice'));
  await sleep(1000);
  if (carId) { console.log('car', carId, await clickText(s.page, carId)); await sleep(700); await shot(s.page, P('select-car')); }
  console.log('Go:', await clickText(s.page, 'Go!'));
  await sleep(2200);
  console.log('afterGo', JSON.stringify(await gameState(s.page)), 'err', s.errors);
  const probe = async (label) => {
    const d = await s.page.evaluate(() => {
      const g = window.__webac, p = g.playerState;
      const mesh = g.player?.mesh || g.entries?.find(e => e.isPlayer)?.mesh;
      const counts = {}; const cal = []; let paint = null;
      mesh?.traverse(o => { if (o.name) counts[o.name] = (counts[o.name]||0)+1;
        if (o.name === 'brakeCaliper') cal.push(o.parent?.name || 'unnamed'); });
      paint = mesh?.userData?.materials?.paint;
      return { state:g.state, cam:g.cameraMode, fov:+g.camera.fov.toFixed(1),
        car:g.player?.carDef?.id || g.config?.carId, color:g.config?.color,
        speed:p?Math.round(p.speedKmh):null, steer:p?+p.steeringAngle?.toFixed(3):null,
        roundels:(counts.doorRoundel||0)+(counts.hoodRoundel||0)+(counts.noseRoundel||0),
        brandPlates:(counts.brandPlate||0)+(counts.rearBrandPlate||0)+(counts.wingBrandPlate||0),
        calipers:counts.brakeCaliper||0, calParents:[...new Set(cal)],
        wheelNames:Object.keys(counts).filter(k=>/wheel/i.test(k)).slice(0,8),
        paint:paint?{m:+paint.metalness.toFixed(2),r:+paint.roughness.toFixed(2),cc:paint.clearcoat,irid:paint.iridescence??0}:null,
        steerWheelDeg: mesh?.userData?.steeringPivot ? Math.round(mesh.userData.steeringPivot.rotation.z*180/Math.PI) : null };
    }).catch(e => ({err:String(e)}));
    console.log(label, JSON.stringify(d)); return d;
  };
  await shot(s.page, P('chase-stationary')); await probe('stationary');
  await s.page.keyboard.down('KeyA'); await sleep(800);
  await shot(s.page, P('chase-steer-stationary')); await probe('steer-stationary');
  await s.page.keyboard.up('KeyA');
  await s.page.keyboard.down('KeyB'); await sleep(700);
  await shot(s.page, P('chase-lookback')); await probe('lookback');
  await s.page.keyboard.up('KeyB'); await sleep(500);
  await holdKeys(s.page, ['KeyW'], 4500);
  await shot(s.page, P('chase-speed')); await probe('speed');
  await s.page.keyboard.down('KeyS'); await sleep(600);
  await shot(s.page, P('chase-brake')); await probe('brake');
  await s.page.keyboard.up('KeyS');
  await s.page.keyboard.press('KeyL'); await sleep(250);
  for (const name of ['chaseFar','cockpit','hood','bumper','tv','chase']) {
    await s.page.keyboard.press('KeyC'); await sleep(650);
    await shot(s.page, P('cam-'+name)); await probe('cam-'+name);
  }
  console.log('final', JSON.stringify(await gameState(s.page)));
  console.log('errors', s.errors.length ? s.errors.slice(0,10) : 'none');
} finally { await s.close(); }
console.log('closed');
