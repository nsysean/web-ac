import {launchGame,sleep} from '../harness.mjs';
const s = await launchGame();
try{
  const pt = await s.page.evaluate(()=>{const hit=[...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')]
    .find(e=>e.getClientRects().length&&e.textContent.trim().toLowerCase().includes('quick race'));
    const r=hit.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};});
  await s.page.mouse.click(pt.x,pt.y); await sleep(1200);
  const sr = await s.page.evaluate(()=>{const e=document.querySelector('[data-showroom-open]');const b=e.getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2};});
  await s.page.mouse.click(sr.x,sr.y); await sleep(900);
  console.log('visible:', await s.page.evaluate(()=>!document.querySelector('.sel-showroom').hidden));
  console.log('esc dispatch:', await s.page.evaluate(()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));
    return {hidden:document.querySelector('.sel-showroom').hidden,
            heroCanvas:!!document.querySelector('.sel-hero-void .sel-hero-canvas')};}));
  console.log('errors', s.errors.length? s.errors : 'none');
} finally { await s.close(); }
console.log('closed');
