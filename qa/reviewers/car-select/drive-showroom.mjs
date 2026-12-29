import {launchGame,shot,sleep,gameState} from '../harness.mjs';
const iter = process.argv[2] || '3';
async function safeShot(page,path){ try{ await shot(page,path); console.log('shot ok',path);}catch(e){ console.log('SHOT FAIL',path,String(e).slice(0,100)); } }
const s = await launchGame();
try{
  console.log('booted',s.booted);
  const pt = await s.page.evaluate(()=>{const els=[...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')];
    const hit=els.find(e=>e.getClientRects().length&&e.textContent.trim().toLowerCase().includes('quick race'));
    if(!hit) return null; const r=hit.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};});
  await s.page.mouse.click(pt.x,pt.y); await sleep(1500);
  const sr = await s.page.evaluate(()=>{const e=document.querySelector('[data-showroom-open]');
    if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2};});
  console.log('showroom btn',JSON.stringify(sr));
  await s.page.mouse.click(sr.x,sr.y); await sleep(1200);
  console.log('showroom visible:', await s.page.evaluate(()=>{const e=document.querySelector('.sel-showroom');return e?!e.hidden:false;}));
  await safeShot(s.page,`qa/reviewers/car-select/iter${iter}-showroom.png`);
  await s.page.keyboard.press('Escape'); await sleep(700);
  console.log('showroom closed after Esc:', await s.page.evaluate(()=>document.querySelector('.sel-showroom')?.hidden));
  console.log('hero canvas back:', await s.page.evaluate(()=>!!document.querySelector('.sel-hero-void .sel-hero-canvas')));
  await s.page.mouse.click(sr.x,sr.y); await sleep(900);
  console.log('showroom reopened:', await s.page.evaluate(()=>{const e=document.querySelector('.sel-showroom');return e?!e.hidden:false;}));
  const envs=[];
  for(let i=0;i<5;i++){
    envs.push(await s.page.evaluate(()=>document.querySelector('[data-role="showroom-env"]')?.textContent.trim()));
    const b=await s.page.evaluate(()=>{const e=document.querySelector('[data-env-cycle]');const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};});
    await s.page.mouse.click(b.x,b.y); await sleep(500);
    if(i===0) await safeShot(s.page,`qa/reviewers/car-select/iter${iter}-showroom-env.png`);
  }
  console.log('env cycle labels:',JSON.stringify(envs));
  await s.page.keyboard.press('KeyL'); await sleep(500);
  console.log('lights pressed after L:', await s.page.evaluate(()=>document.querySelector('[data-lights-toggle]')?.getAttribute('aria-pressed')));
  await safeShot(s.page,`qa/reviewers/car-select/iter${iter}-showroom-lights.png`);
  await s.page.keyboard.press('Escape'); await sleep(700);
  console.log('showroom closed after Esc:', await s.page.evaluate(()=>document.querySelector('.sel-showroom')?.hidden));
  console.log('hero canvas back:', await s.page.evaluate(()=>!!document.querySelector('.sel-hero-void .sel-hero-canvas')));
  await safeShot(s.page,`qa/reviewers/car-select/iter${iter}-back.png`);
  console.log('errors', s.errors.length? s.errors : 'none');
} finally { await s.close(); }
console.log('closed');
