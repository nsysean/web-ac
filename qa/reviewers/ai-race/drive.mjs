// Reviewer14 ai-race drive: UI -> shortest race (1 lap), grid/pack/standings/pause/results
import { launchGame, clickText, shot, sleep, holdKeys, gameState } from '../harness.mjs';
const iter = process.argv[2] || 'iter1';
const driveSec = Number(process.argv[3] || 50);
const s = await launchGame();
const log = (...a) => console.log('[ai-race]', ...a);
try {
  log('state', JSON.stringify(await gameState(s.page)));
  await shot(s.page, `qa/reviewers/ai-race/${iter}-menu.png`);
  const dump = () => s.page.evaluate(() => ({
    buttons: [...document.querySelectorAll('button,[role=button],a')].filter(e=>e.getClientRects().length).map(e=>e.textContent.trim().slice(0,40)).slice(0,40),
    sliders: [...document.querySelectorAll('input[type=range]')].map(e=>({id:e.id,role:e.dataset.role,min:e.min,max:e.max,val:e.value})),
    text: document.body.innerText.slice(0,600),
  }));
  log('menu dump', JSON.stringify(await dump()));
  for (const t of ['Quick Race','Race','Drive']) { const r = await clickText(s.page, t); log('click', t, r); if (r) break; }
  await sleep(1500);
  await shot(s.page, `qa/reviewers/ai-race/${iter}-select.png`);
  log('select dump', JSON.stringify(await dump()));
  // shortest race via UI: laps slider -> 1. Keep opponents default (count vs setup check).
  const set = await s.page.evaluate(() => {
    const laps = document.querySelector('[data-role="laps"]');
    if (laps) { laps.value = '1'; laps.dispatchEvent(new Event('input',{bubbles:true})); laps.dispatchEvent(new Event('change',{bubbles:true})); }
    // pick Brands Hatch (shortest) if a clickable mentions it
    const els=[...document.querySelectorAll('button,[role=button],a,li,div')].filter(e=>e.getClientRects().length && /brands/i.test(e.textContent) && e.textContent.trim().length<60);
    let clicked=null; if (els.length){ els[els.length-1].click(); clicked=els[els.length-1].textContent.trim(); }
    return { lapsVal: laps?.value, oppVal: document.querySelector('[data-role="opp"]')?.value, brandsClicked: clicked,
             labels:[...document.querySelectorAll('[data-role$="label"]')].map(e=>e.textContent.trim()) };
  });
  log('setup set', JSON.stringify(set));
  await sleep(800);
  await shot(s.page, `qa/reviewers/ai-race/${iter}-setup.png`);
  let go = null;
  for (const t of ['Go!','GO','Start','Race']) { go = await clickText(s.page, t); log('go click', t, go); if (go) break; }
  await sleep(2500);
  log('after go', JSON.stringify(await gameState(s.page)));
  await shot(s.page, `qa/reviewers/ai-race/${iter}-grid.png`);
  const sample = () => s.page.evaluate(() => {
    const g = window.__webac; if (!g) return null;
    const st = g.director?.standings?.map(r=>({pos:r.position,name:r.name,player:r.isPlayer,lap:r.lap??r.completedLaps,gap:r.gapSec,int:r.intervalSec,fin:r.finished,best:r.bestLapMs})) ?? null;
    const cars = g.entries?.map(e=>({name:e.name,player:e.isPlayer,skill:e.skill,kmh:Math.round(e.vehicle.state.speedKmh),x:Math.round(e.vehicle.state.x),z:Math.round(e.vehicle.state.z)}));
    return { state:g.state, phase:g.director?.phase, flag:g.director?.flag, raceTime:g.raceTime, config:g.config, entries:g.entries?.length, standings:st, cars };
  });
  log('grid sample', JSON.stringify(await sample()));
  // wait for green then drive: W held, gentle steering corrections by sampling heading? keys only, blind-ish
  await sleep(2500);
  await s.page.keyboard.down('KeyW');
  const t0 = Date.now(); let n=0;
  while ((Date.now()-t0)/1000 < driveSec) {
    await sleep(5000); n++;
    const sm = await sample();
    log(`t+${n*5}s`, JSON.stringify({state:sm.state,phase:sm.phase,flag:sm.flag,raceTime:Math.round(sm.raceTime||0),
      top:sm.standings?.slice(0,3), player:sm.standings?.find(r=>r.player),
      speeds:sm.cars?.map(c=>c.kmh), playerKmh:sm.cars?.find(c=>c.player)?.kmh}));
    if (n===2) await shot(s.page, `qa/reviewers/ai-race/${iter}-pack.png`);
    if (n===5) await shot(s.page, `qa/reviewers/ai-race/${iter}-standings.png`);
    if (sm.state==='results' || sm.phase==='finished') break;
  }
  await s.page.keyboard.up('KeyW').catch(()=>{});
  await shot(s.page, `qa/reviewers/ai-race/${iter}-driven.png`);
  log('driven sample', JSON.stringify(await sample()));
  // pause
  await s.page.keyboard.press('Escape'); await sleep(1200);
  log('paused state', JSON.stringify(await gameState(s.page)), JSON.stringify(await dump()));
  await shot(s.page, `qa/reviewers/ai-race/${iter}-pause.png`);
  const resumed = await clickText(s.page, 'Resume'); log('resume click', resumed);
  await sleep(1000);
  log('resumed state', JSON.stringify(await gameState(s.page)));
  // results: natural if finished else finishSession fallback (noted)
  const pre = await sample();
  if (pre.state !== 'results') { log('NOTE results via __webac.finishSession() fallback'); await s.page.evaluate(()=>window.__webac.finishSession()); await sleep(1500); }
  log('results state', JSON.stringify(await gameState(s.page)));
  log('results dump', JSON.stringify(await dump()));
  await shot(s.page, `qa/reviewers/ai-race/${iter}-results.png`);
  log('final sample', JSON.stringify(await sample()));
  log('errors', JSON.stringify(s.errors));
} finally { await s.close(); log('closed'); }
