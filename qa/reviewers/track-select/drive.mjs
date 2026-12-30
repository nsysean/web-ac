// Reviewer 3 (track select) driver. Real mouse clicks only; __webac read-only state check.
// Usage: node qa/reviewers/track-select/drive.mjs <iterN>
import { launchGame, shot as rawShot, sleep, gameState } from '../harness.mjs';
async function shot(page,path){for(let i=0;i<2;i++){try{return await rawShot(page,path)}catch(e){console.log('shot retry',path,e.message);await sleep(1500)}}console.log('SHOT FAILED',path)}

const iter = process.argv[2] || 'iter1';
const dir = 'qa/reviewers/track-select';

async function realClick(page, finder, label) {
  const pt = await page.evaluate(finder);
  if (!pt) { console.log(`CLICK MISS: ${label}`); return false; }
  console.log(`click ${label} @ ${Math.round(pt.x)},${Math.round(pt.y)} "${pt.text || ''}"`);
  await page.mouse.click(pt.x, pt.y);
  await sleep(700);
  return true;
}
const byText = (t) => `(() => {
  const els=[...document.querySelectorAll('button,[role="button"],a,[data-action],[data-mode]')];
  const hit=els.find(e=>e.getClientRects().length && e.textContent.trim().toLowerCase().includes(${JSON.stringify(t.toLowerCase())}));
  if(!hit) return null; const r=hit.getBoundingClientRect();
  return {x:r.x+r.width/2,y:r.y+r.height/2,text:hit.textContent.trim().slice(0,60)};
})()`;
const bySel = (sel) => `(() => {
  const e=document.querySelector(${JSON.stringify(sel)});
  if(!e) return null; const r=e.getBoundingClientRect();
  return {x:r.x+r.width/2,y:r.y+r.height/2,text:e.textContent.trim().slice(0,60)};
})()`;

const s = await launchGame();
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));
  await shot(s.page, `${dir}/${iter}-menu.png`);
  // Menu -> Drive (real click)
  let ok = await realClick(s.page, byText('Drive'), 'Drive');
  if (!ok) ok = await realClick(s.page, byText('Quick Race'), 'Quick Race');
  await sleep(600);
  await shot(s.page, `${dir}/${iter}.png`);
  const info = await s.page.evaluate(() => {
    const q = (sel) => document.querySelector(sel);
    const rect = (e) => e ? (() => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })() : null;
    const cards = [...document.querySelectorAll('[data-track-card]')];
    return {
      url: location.href,
      trackSection: rect(q('.sel-tracks')),
      head: q('.sel-track-head')?.textContent.trim().replace(/\s+/g, ' '),
      gridCols: q('.sel-track-grid') ? getComputedStyle(q('.sel-track-grid')).gridTemplateColumns : null,
      cards: cards.map((c) => ({
        id: c.dataset.trackCard, rect: rect(c), cls: c.className,
        name: c.querySelector('.sel-track-name')?.textContent,
        meta: c.querySelector('.sel-track-meta')?.textContent,
        badge: c.querySelector('.sel-layout-badge')?.textContent || null,
        chip: rect(c.querySelector('.sel-outline-chip')),
        preview: rect(c.querySelector('.sel-track-preview')),
        bg: getComputedStyle(c).backgroundColor,
        border: getComputedStyle(c).borderTopWidth + ' ' + getComputedStyle(c).borderTopColor,
        radius: getComputedStyle(c).borderRadius,
      })),
      detail: q('[data-role="track-detail"]')?.textContent.trim().replace(/\s+/g, ' '),
      searchPh: q('[data-role="track-search"]')?.placeholder,
      buttons: [...document.querySelectorAll('.sel-track-head button')].map((b) => b.textContent.trim()),
      bodyTextHasChoose: document.body.textContent.includes('Choose a track'),
    };
  });
  console.log(JSON.stringify(info, null, 1));
  // Element shot of track column
  const el = await s.page.$('.sel-tracks');
  if (el) await el.screenshot({ path: `${process.cwd()}/${dir}/${iter}-tracks.png` }).catch((e) => console.log('elshot', e.message));
  // Click Spa card (real), then Brands, screenshot selected state each
  await realClick(s.page, bySel('[data-track-card="spa-francorchamps"]'), 'Spa card');
  await shot(s.page, `${dir}/${iter}-spa-selected.png`);
  console.log('detail after Spa:', await s.page.evaluate(() =>
    document.querySelector('[data-role="track-detail"]')?.textContent.trim().replace(/\s+/g, ' ')));
  // Search filter: click field, type
  await realClick(s.page, bySel('[data-role="track-search"]'), 'search field');
  await s.page.keyboard.type('brands', { delay: 40 });
  await sleep(500);
  await shot(s.page, `${dir}/${iter}-search.png`);
  console.log('after search brands, cards:', await s.page.evaluate(() =>
    [...document.querySelectorAll('[data-track-card]')].map((c) => c.dataset.trackCard).join(',')));
  await s.page.keyboard.down('Control'); await s.page.keyboard.press('KeyA'); await s.page.keyboard.up('Control');
  await s.page.keyboard.press('Backspace'); await sleep(400);
  // Sort cycle
  await realClick(s.page, bySel('[data-role="sort-btn"]'), 'sort btn');
  console.log('after sort, order:', await s.page.evaluate(() =>
    [...document.querySelectorAll('[data-track-card]')].map((c) => c.dataset.trackCard).join(',')),
    await s.page.evaluate(() => document.querySelector('[data-role="sort-btn"]')?.textContent.trim()));
  await shot(s.page, `${dir}/${iter}-sort.png`);

  // Brands card click (selected state + detail + badge)
  await realClick(s.page, bySel('[data-track-card="brands-hatch-indy"]'), 'Brands card');
  await shot(s.page, `${dir}/${iter}-brands-selected.png`);
  console.log('detail after Brands:', await s.page.evaluate(() =>
    document.querySelector('[data-role="track-detail"]')?.textContent.trim().replace(/\s+/g, ' ')));
  console.log('summary:', await s.page.evaluate(() =>
    document.querySelector('[data-role="summary"]')?.textContent.trim()));
  // V key cycles columns 2->3 (focus body first via card click already), then View btn back
  await s.page.keyboard.press('KeyV'); await sleep(400);
  console.log('after V:', await s.page.evaluate(() =>
    document.querySelector('[data-role="view-btn"]')?.textContent.trim() + ' cols=' +
    getComputedStyle(document.querySelector('.sel-track-grid')).gridTemplateColumns));
  await shot(s.page, `${dir}/${iter}-view3.png`);
  await realClick(s.page, bySel('[data-role="view-btn"]'), 'view btn (3->1)');
  await realClick(s.page, bySel('[data-role="view-btn"]'), 'view btn (1->2)');
  // Enter on focused Spa card = Pick, must NOT launch race
  await realClick(s.page, bySel('[data-track-card="spa-francorchamps"]'), 'Spa card again');
  await s.page.keyboard.press('Enter'); await sleep(600);
  console.log('after Enter on Spa card, state:', JSON.stringify(await gameState(s.page)),
    'selected:', await s.page.evaluate(() =>
      document.querySelector('.sel-track.is-selected')?.dataset.trackCard));
  await shot(s.page, `${dir}/${iter}-enter-pick.png`);
  // Empty search + clear button
  await realClick(s.page, bySel('[data-role="track-search"]'), 'search field 2');
  await s.page.keyboard.type('zzzz', { delay: 30 }); await sleep(500);
  await shot(s.page, `${dir}/${iter}-empty.png`);
  console.log('empty state:', await s.page.evaluate(() =>
    document.querySelector('.sel-track-grid')?.textContent.trim().replace(/\s+/g, ' ')));
  await realClick(s.page, bySel('[data-act="clear-track-search"]'), 'clear search');
  console.log('after clear, cards:', await s.page.evaluate(() =>
    [...document.querySelectorAll('[data-track-card]')].map((c) => c.dataset.trackCard).join(',')));
  console.log('state', JSON.stringify(await gameState(s.page)));
  console.log('errors', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
console.log('closed');
