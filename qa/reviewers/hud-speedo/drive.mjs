import { launchGame, clickText, shot, sleep, gameState } from '../harness.mjs';
const iter = process.argv[2] || '1';
const s = await launchGame();
const safeShot = async (name) => {
  try { await shot(s.page, `qa/reviewers/hud-speedo/iter${iter}-${name}.png`); console.log('shot', name); }
  catch (e) { console.log('shot FAIL', name, String(e).slice(0, 120)); }
};
try {
  console.log('menu', JSON.stringify(await gameState(s.page)));
  console.log('click Practice:', await clickText(s.page, 'Practice'));
  await sleep(1500);
  console.log('click Go!:', await clickText(s.page, 'Go!'));
  for (let i = 0; i < 36; i++) {
    await sleep(5000);
    const st = await gameState(s.page);
    console.log('wait', i, st.state, st.phase, JSON.stringify(st.player));
    if (st.player && st.phase === 'running') break;
  }
  await sleep(2000);
  await safeShot('standstill');
  await s.page.keyboard.down('KeyW');
  await sleep(3000);
  console.log('midrev', JSON.stringify(await gameState(s.page)));
  await safeShot('midrev');
  await sleep(5000);
  console.log('fast', JSON.stringify(await gameState(s.page)));
  await safeShot('fast');
  // Spike RPM into LED/blue zone: downshift twice at speed, keep throttle pinned.
  await s.page.keyboard.press('KeyQ'); await sleep(350);
  await s.page.keyboard.press('KeyQ'); await sleep(600);
  console.log('redline', JSON.stringify(await gameState(s.page)));
  await safeShot('redline');
  await s.page.keyboard.up('KeyW');
  await s.page.keyboard.down('KeyS');
  await sleep(1000);
  console.log('braking', JSON.stringify(await gameState(s.page)));
  await safeShot('braking');
  await s.page.keyboard.up('KeyS');
  const probe = await s.page.evaluate(() => {
    const q = (sel) => document.querySelector(sel);
    const txt = (sel) => q(sel)?.textContent?.trim() ?? null;
    const r = q('.ac-speedo')?.getBoundingClientRect();
    return {
      speedo: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
      gear: txt('[data-r=gear]'), speed: txt('[data-r=speed]'), rpm: txt('[data-r=rpm]'),
      tc: txt('[data-r=tcCell]'), abs: txt('[data-r=absCell]'), bb: txt('[data-r=bbCell]'),
      assists: txt('[data-r=assists]'), fuel: txt('[data-r=fuelVal]'), laps: txt('[data-r=lapsLeft]'),
      fuelLap: txt('[data-r=fuelLap]'), dmg: txt('[data-r=damageVal]'),
      ledsLit: document.querySelectorAll('.ac-led.ac-on').length,
      ledCls: [...document.querySelectorAll('.ac-led')].map(e=>e.className),
      map: document.querySelector('.ac-map')?.textContent?.trim() ?? null,
      arcOffset: q('[data-r=rpmArc]')?.getAttribute('stroke-dashoffset'),
      fills: ['throttle','brake','clutch','fuelBar'].map(k=>q(`[data-r=${k}]`)?.style.transform ?? null),
      stripRect: (()=>{const r=q('.ac-strip')?.getBoundingClientRect();return r?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}:null})(),
      gearRect: (()=>{const r=q('[data-r=gear]')?.getBoundingClientRect();return r?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),fs:getComputedStyle(q('[data-r=gear]')).fontSize}:null})(),
      strip: [...document.querySelectorAll('.ac-strip-row')].map(e => e.textContent.trim().replace(/\s+/g, ' ')),
    };
  }).catch(e => ({ error: String(e) }));
  console.log('probe', JSON.stringify(probe));
  console.log('errors', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
console.log('closed');
