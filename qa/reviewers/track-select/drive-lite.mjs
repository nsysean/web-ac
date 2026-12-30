import { launchGame, shot as rawShot, sleep, gameState } from '../harness.mjs';
async function shot(p,path){for(let i=0;i<3;i++){try{return await rawShot(p,path)}catch(e){console.log('retry',path,e.message);await sleep(2000)}}console.log('SHOT FAILED',path)}
const iter=process.argv[2]||'iter3'; const dir='qa/reviewers/track-select';
const s=await launchGame();
try{
  console.log('booted',s.booted);
  const pt=await s.page.evaluate(()=>{const e=[...document.querySelectorAll('button,[data-mode]')].find(x=>x.textContent.trim().toLowerCase().startsWith('drive'));const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
  await s.page.mouse.click(pt.x,pt.y); await sleep(900);
  await shot(s.page,`${dir}/${iter}.png`);
  console.log(JSON.stringify(await s.page.evaluate(()=>[...document.querySelectorAll('[data-track-card]')].map(c=>{const r=c.getBoundingClientRect();return{id:c.dataset.trackCard,rect:[r.x,r.y,r.width,r.height].map(Math.round),name:c.querySelector('.sel-track-name')?.textContent,nameScroll:c.querySelector('.sel-track-name')?.scrollWidth,nameClient:c.querySelector('.sel-track-name')?.clientWidth,meta:c.querySelector('.sel-track-meta')?.textContent,selected:c.classList.contains('is-selected')}}))));
  // V + Enter-pick + empty-search checks (DOM only, no extra shots until end)
  await s.page.keyboard.press('KeyV'); await sleep(300);
  console.log('after V',await s.page.evaluate(()=>document.querySelector('[data-role="view-btn"]')?.textContent.trim()));
  await s.page.keyboard.press('KeyV'); await sleep(300);
  await s.page.keyboard.press('KeyV'); await sleep(300);
  console.log('after V x3 (back to 2)',await s.page.evaluate(()=>document.querySelector('[data-role="view-btn"]')?.textContent.trim()));
  const spa=await s.page.evaluate(()=>{const e=document.querySelector('[data-track-card="spa-francorchamps"]');const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
  await s.page.mouse.click(spa.x,spa.y); await sleep(500);
  await s.page.keyboard.press('Enter'); await sleep(500);
  console.log('after Enter on Spa, selected=',await s.page.evaluate(()=>document.querySelector('.sel-track.is-selected')?.dataset.trackCard),'state',JSON.stringify(await gameState(s.page)));
  await shot(s.page,`${dir}/${iter}-spa-selected.png`);
  console.log('errors',s.errors.length?s.errors:'none');
}finally{await s.close()}
console.log('closed');
