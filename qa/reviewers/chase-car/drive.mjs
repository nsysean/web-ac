// Reviewer 10 chase-car: drive + screenshot cameras/car exterior.
// Usage: node qa/reviewers/chase-car/drive.mjs <iter> [carId] [color]
import { launchGame, clickText, shot, sleep, holdKeys, gameState } from '../harness.mjs';
const iter = process.argv[2] || '1';
const carId = process.argv[3] || null;
const color = process.argv[4] || null;
const P = (n) => `qa/reviewers/chase-car/iter${iter}-${n}.png`;
const s = await launchGame();
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));
  await shot(s.page, P('menu'));
  // Real UI path: Practice -> (optional car pick via API fallback only if requested) -> Go!
  console.log('click Practice:', await clickText(s.page, 'Practice'));
  await sleep(1200);
  await shot(s.page, P('select'));
  if (carId) {
    // carId arg = display-name fragment as shown in select list, e.g. "Z4 GT3"
    console.log('car click try', carId, await clickText(s.page, carId));
    await sleep(600);
    await shot(s.page, P('select-car'));
  }
  console.log('click Go:', await clickText(s.page, 'Go!'));
  await sleep(2500);
  console.log('after Go', JSON.stringify(await gameState(s.page)), 'errors', s.errors);
  await shot(s.page, P('chase-stationary'));
  const probe = async (label) => {
    const d = await s.page.evaluate(() => {
      const g = window.__webac, p = g.playerState;
      const mesh = g.player?.mesh || g.entries?.find(e => e.isPlayer)?.mesh;
      const ud = mesh?.userData || {};
      let wheels = [];
      mesh?.traverse(o => { if (/wheel/i.test(o.name||'')) wheels.push({n:o.name, rx:+o.rotation.x.toFixed(2), ry:+o.rotation.y.toFixed(2)}); });
      const counts={}; let calParent=null;
      mesh?.traverse(o=>{ if(o.name) counts[o.name]=(counts[o.name]||0)+1;
        if(o.name==='brakeCaliper'&&!calParent) calParent=o.parent?.name||'unnamed'; });
      return { state: g.state, cam: g.cameraMode, fov: +g.camera.fov.toFixed(1),
        roundels:(counts.doorRoundel||0)+(counts.hoodRoundel||0), brandPlates:counts.brandPlate||0,
        wingPlates:counts.wingBrandPlate||0, caliperParent:calParent,
        camPos: g.camera.position.toArray().map(v=>+v.toFixed(1)),
        speed: p?Math.round(p.speedKmh):null, steer: p?+p.steeringAngle?.toFixed(3):null,
        brake: p?.brake, car: g.player?.carDef?.id || g.config?.carId, color: g.config?.color,
        headlightsOn: ud.headlightsOn, wheels: wheels.slice(0,12) };
    }).catch(e => ({err:String(e)}));
    console.log(label, JSON.stringify(d)); return d;
  };
  await probe('stationary');
  // Stationary full-lock steering (front wheel steer visible) + look-back
  await s.page.keyboard.down('KeyA'); await sleep(900);
  await shot(s.page, P('chase-steer-stationary')); await probe('steer-stationary');
  await s.page.keyboard.up('KeyA');
  await s.page.keyboard.down('KeyB'); await sleep(900);
  await shot(s.page, P('chase-lookback')); await probe('lookback');
  await s.page.keyboard.up('KeyB'); await sleep(700);
  // Accelerate straight
  await holdKeys(s.page, ['KeyW'], 6000);
  await probe('speed');
  await shot(s.page, P('chase-speed'));
  // Steering at speed (keep throttle)
  await s.page.keyboard.down('KeyW'); await s.page.keyboard.down('KeyD');
  await sleep(1400); await shot(s.page, P('chase-steer')); await probe('steer');
  await s.page.keyboard.up('KeyD');
  // Braking (brake lights) while still rolling
  await s.page.keyboard.up('KeyW'); await s.page.keyboard.down('KeyS');
  await sleep(700); await shot(s.page, P('chase-brake')); await probe('brake');
  await s.page.keyboard.up('KeyS');
  // Headlights toggle L, look back? then cycle cameras C: chaseFar,cockpit,hood,bumper,tv,chase
  await s.page.keyboard.press('KeyL'); await sleep(300);
  for (const name of ['chaseFar','cockpit','hood','bumper','tv','chase']) {
    await s.page.keyboard.press('KeyC'); await sleep(900);
    // brief throttle so TV/hood show motion context, except keep tv stationary-ish
    await shot(s.page, P('cam-'+name)); await probe('cam-'+name);
  }
  // Drive in TV briefly to see pan/cut, then chase-far at speed
  await s.page.keyboard.press('KeyC'); await sleep(400); // chaseFar
  await holdKeys(s.page, ['KeyW'], 4000);
  await shot(s.page, P('chaseFar-speed')); await probe('chaseFar-speed');
  console.log('final', JSON.stringify(await gameState(s.page)));
  console.log('errors', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
console.log('closed');
