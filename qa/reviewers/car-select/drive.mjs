import {launchGame,shot as rawShot,sleep,gameState} from '../harness.mjs';
async function shot(page,path){ try{ return await rawShot(page,path); }catch(e){ console.log('SHOT FAIL',path,String(e).slice(0,120)); await sleep(2000); return rawShot(page,path).catch(e2=>{console.log('SHOT FAIL2',path,String(e2).slice(0,120));}); } }
const iter = process.argv[2] || '1';
async function realClickText(page, text, exact=false){
  const pt = await page.evaluate((t,ex)=>{
    const els=[...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action],[data-car-card],[data-filter],[data-swatch]')];
    const vis=els.filter(e=>e.getClientRects().length && getComputedStyle(e).visibility!=='hidden');
    const hit=vis.find(e=> ex? e.textContent.trim().toLowerCase()===t.toLowerCase()
                             : e.textContent.trim().toLowerCase().includes(t.toLowerCase()));
    if(!hit) return null;
    hit.scrollIntoView({block:'center'});
    const r=hit.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2,label:hit.textContent.trim().slice(0,80),cls:hit.className};
  },text,exact);
  if(!pt){ console.log('CLICK MISS',text); return null; }
  await sleep(150);
  await page.mouse.click(pt.x,pt.y);
  console.log('clicked',JSON.stringify(pt));
  return pt;
}
const s = await launchGame();
try{
  console.log('booted',s.booted, JSON.stringify(await gameState(s.page)));
  await shot(s.page,`qa/reviewers/car-select/iter${iter}-menu.png`);
  await realClickText(s.page,'Quick Race');
  await sleep(1800);
  await shot(s.page,`qa/reviewers/car-select/iter${iter}.png`);
  const metrics = await s.page.evaluate(()=>{
    const r=(sel)=>{const e=document.querySelector(sel); if(!e) return null; const b=e.getBoundingClientRect();
      return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),
        font:getComputedStyle(e).fontSize,bg:getComputedStyle(e).backgroundColor,text:e.textContent.trim().slice(0,120)};};
    return {
      hero:r('.sel-hero'), void:r('.sel-hero-void'), svg:r('.sel-hero-svg'), name:r('.sel-hero-name'),
      main:r('.sel-main'), carsCol:r('.sel-cars'), tracksCol:r('.sel-tracks'), setup:r('.sel-setup'),
      carList:r('.sel-car-list'), selected:r('.sel-car-row.is-selected'), swatch:r('.sel-swatch'),
      swatches:document.querySelectorAll('.sel-swatch').length,
      rows:document.querySelectorAll('[data-car-card]').length,
      chips:[...document.querySelectorAll('[data-filter]')].map(e=>e.textContent.trim()),
      tags:[...document.querySelectorAll('.sel-hero .sel-tag')].map(e=>e.textContent.trim()),
      spec:document.querySelector('.sel-spec-line')?.textContent.trim(),
      kvs:[...document.querySelectorAll('.sel-kv')].map(e=>e.textContent.trim()),
      bodyScrollW:document.documentElement.scrollWidth, innerW:innerWidth, innerH:innerHeight,
      showroomBtns:[...document.querySelectorAll('button')].map(e=>e.textContent.trim()).filter(t=>/showroom|garage/i.test(t)),
      heroCanvas:(()=>{const e=document.querySelector('.sel-hero-void .sel-hero-canvas');return e?{w:e.clientWidth,h:e.clientHeight}:null;})(),
      svgVisible:(()=>{const e=document.querySelector('.sel-hero-svg');return e?getComputedStyle(e).display!=='none'&&e.getClientRects().length>0:null;})(),
      groupTabs:[...document.querySelectorAll('[data-group]')].map(e=>e.textContent.trim()),
      visibleRows:[...document.querySelectorAll('[data-car-card]')].filter(e=>{const b=e.getBoundingClientRect();return b.height>0&&b.bottom>0&&b.top<innerHeight;}).length,
    };
  });
  console.log('METRICS',JSON.stringify(metrics,null,1));
  // interact: grouping/filter (GT3 chip pre-fix, Brands tab + Filter post-fix)
  const gt3 = await realClickText(s.page,'GT3',true);
  if(!gt3){
    await realClickText(s.page,'Brands',true); await sleep(400);
    const fi = await s.page.evaluate(()=>{const e=document.querySelector('[data-role="car-search"]');
      if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2};});
    if(fi){ await s.page.mouse.click(fi.x,fi.y); await s.page.keyboard.type('ferrari'); }
  }
  await sleep(600);
  await shot(s.page,`qa/reviewers/car-select/iter${iter}-gt3.png`);
  const rowClicked = await s.page.evaluate(()=>{
    const rows=[...document.querySelectorAll('[data-car-card]')];
    const t=rows[1]||rows[0]; if(!t) return null;
    t.scrollIntoView({block:'center'}); const b=t.getBoundingClientRect();
    return {x:b.x+b.width/2,y:b.y+b.height/2,label:t.textContent.trim().slice(0,80)};
  });
  if(rowClicked){ await page_click(s.page,rowClicked); }
  async function page_click(p,pt){ await sleep(150); await p.mouse.click(pt.x,pt.y); console.log('row clicked',JSON.stringify(pt)); }
  await sleep(600);
  const sw = await s.page.evaluate(()=>{const e=document.querySelectorAll('.sel-swatch')[1]; if(!e)return null;
    const b=e.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2,label:e.getAttribute('aria-label')};});
  if(sw){ await sleep(150); await s.page.mouse.click(sw.x,sw.y); console.log('swatch clicked',JSON.stringify(sw)); }
  await sleep(700);
  await shot(s.page,`qa/reviewers/car-select/iter${iter}-picked.png`);
  console.log('after pick name:', await s.page.evaluate(()=>document.querySelector('.sel-hero-name')?.textContent.trim()));
  // showroom: open via hero button if present, cycle env, lights, Esc back
  const sr = await s.page.evaluate(()=>{const e=document.querySelector('[data-showroom-open]');
    if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2};});
  if(sr){
    await s.page.mouse.click(sr.x,sr.y); await sleep(1200);
    await shot(s.page,`qa/reviewers/car-select/iter${iter}-showroom.png`);
    console.log('showroom visible:', await s.page.evaluate(()=>{const e=document.querySelector('.sel-showroom');
      return e? !e.hidden : false;}));
    await realClickText(s.page,'Environment',true); await sleep(700);
    await shot(s.page,`qa/reviewers/car-select/iter${iter}-showroom-env.png`);
    const envs=[];
    for(let i=0;i<4;i++){ envs.push(await s.page.evaluate(()=>document.querySelector('[data-role="showroom-env"]')?.textContent.trim()));
      await realClickText(s.page,'Environment',true); await sleep(450); }
    envs.push(await s.page.evaluate(()=>document.querySelector('[data-role="showroom-env"]')?.textContent.trim()));
    console.log('env cycle labels:',JSON.stringify(envs));
    await shot(s.page,`qa/reviewers/car-select/iter${iter}-showroom-env5.png`);
    await s.page.keyboard.press('KeyL'); await sleep(500);
    console.log('lights pressed after L:', await s.page.evaluate(()=>document.querySelector('[data-lights-toggle]')?.getAttribute('aria-pressed')));
    await shot(s.page,`qa/reviewers/car-select/iter${iter}-showroom-lights.png`);
    await s.page.keyboard.press('Escape'); await sleep(700);
    console.log('showroom closed after Esc:', await s.page.evaluate(()=>document.querySelector('.sel-showroom')?.hidden));
    await shot(s.page,`qa/reviewers/car-select/iter${iter}-back.png`);
  } else console.log('NO SHOWROOM BUTTON');
  console.log('state',JSON.stringify(await gameState(s.page)));
  console.log('errors', s.errors.length? s.errors : 'none');
  console.log('warnings', s.warnings.slice(0,5));
} finally { await s.close(); }
console.log('closed');
