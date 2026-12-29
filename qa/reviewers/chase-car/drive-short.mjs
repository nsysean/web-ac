// Reviewer10 R2 short drive: node drive-short.mjs <iter> [carId]
import { launchGame, clickText, shot, sleep, holdKeys, gameState } from '../harness.mjs';
const iter = process.argv[2] || '1';
const carId = process.argv[3] || null;
const P = (n) => `qa/reviewers/chase-car/iter${iter}-${n}.png`;
const safeShot = async (page, n) => { try { await shot(page, P(n)); console.log('shot', n); }
  catch (e) { console.log('shot FAILED', n, String(e).slice(0, 120)); } };
const s = await launchGame();
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));
  console.log('Practice:', await clickText(s.page, 'Practice'));
  await sleep(1000);
  await safeShot(s.page, 'select');
  if (carId) {
    // Real car-row click returned null in iter2 attempt (row not visible); API fallback.
    console.log('startRace fallback', carId, await s.page.evaluate((id) =>
      window.__webac.startRace({ carId: id, mode: 'practice', opponents: 0, trackId: 'monza' }), carId)
      .catch(e => String(e)));
  } else {
    console.log('Go:', await clickText(s.page, 'Go!'));
  }
  for (let i = 0; i < 40; i++) { await sleep(1000);
    const st = await s.page.evaluate(() => window.__webac.state).catch(() => null);
    if (st && st !== 'loading' && st !== 'menu') break; }
  console.log('afterGo', JSON.stringify(await gameState(s.page)), 'err', s.errors);
  const probe = async (label) => {
    const d = await s.page.evaluate(() => {
      const g = window.__webac, p = g.playerState;
      const mesh = g.player?.mesh || g.entries?.find(e => e.isPlayer)?.mesh;
      const counts = {}; const cal = [];
      mesh?.traverse(o => { if (o.name) counts[o.name] = (counts[o.name] || 0) + 1;
        if (o.name === 'brakeCaliper') cal.push(o.parent?.name || 'unnamed'); });
      const paint = mesh?.userData?.materials?.paint;
      return { state: g.state, cam: g.cameraMode, fov: +g.camera.fov.toFixed(1),
        car: g.player?.carDef?.id || g.config?.carId, color: g.config?.color,
        speed: p ? Math.round(p.speedKmh) : null, steer: p ? +p.steeringAngle?.toFixed(3) : null,
        roundels: (counts.doorRoundel || 0) + (counts.hoodRoundel || 0) + (counts.noseRoundel || 0),
        brandPlates: (counts.brandPlate || 0) + (counts.rearBrandPlate || 0) + (counts.wingBrandPlate || 0),
        calipers: counts.brakeCaliper || 0, calParents: [...new Set(cal)],
        paint: paint ? { m: +paint.metalness.toFixed(2), r: +paint.roughness.toFixed(2), cc: paint.clearcoat, irid: paint.iridescence ?? 0 } : null,
        steerWheelDeg: mesh?.userData?.steeringPivot ? Math.round(mesh.userData.steeringPivot.rotation.z * 180 / Math.PI) : null };
    }).catch(e => ({ err: String(e) }));
    console.log(label, JSON.stringify(d)); return d;
  };
  await safeShot(s.page, 'chase-stationary'); await probe('stationary');
  await s.page.keyboard.down('KeyA'); await sleep(800);
  await safeShot(s.page, 'chase-steer-stationary'); await probe('steer-stationary');
  await s.page.keyboard.up('KeyA');
  await s.page.keyboard.down('KeyB'); await sleep(700);
  await safeShot(s.page, 'chase-lookback'); await probe('lookback');
  await s.page.keyboard.up('KeyB'); await sleep(500);
  await holdKeys(s.page, ['KeyW'], 4500);
  await safeShot(s.page, 'chase-speed'); await probe('speed');
  await s.page.keyboard.down('KeyS'); await sleep(600);
  await safeShot(s.page, 'chase-brake'); await probe('brake');
  await s.page.keyboard.up('KeyS');
  await s.page.keyboard.press('KeyL'); await sleep(250);
  for (const name of ['chaseFar', 'hood', 'tv', 'chase']) {
    await s.page.keyboard.press('KeyC'); await sleep(650);
    await safeShot(s.page, 'cam-' + name); await probe('cam-' + name);
  }
  console.log('final', JSON.stringify(await gameState(s.page)));
  console.log('errors', s.errors.length ? s.errors.slice(0, 10) : 'none');
} finally { await s.close(); }
console.log('closed');
