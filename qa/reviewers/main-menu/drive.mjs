// Main-menu reviewer drive: node drive.mjs <iter>
// Shots: iter<N>.png (default), iter<N>-hover.png (mouse over Settings row),
// iter<N>-keys.png (ArrowDown x2), iter<N>-help.png (How to Play sheet, real click).
import { launchGame, shot, sleep, gameState } from '../harness.mjs';

const iter = process.argv[2] ?? '1';
const base = `qa/reviewers/main-menu/iter${iter}`;
const s = await launchGame();
const safeShot = async (path) => { for (let i=0;i<2;i++) { try { await shot(s.page, path); console.log('shot', path); return; } catch(e){ console.log('shot retry', path, String(e).slice(0,80)); await sleep(2000);} } console.log('shot FAILED', path); };
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));
  await safeShot(`${base}.png`);

  const centreOf = (sel) => s.page.evaluate((q) => {
    const e = document.querySelector(q);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, rect: [r.x, r.y, r.width, r.height].map(Math.round) };
  }, sel);

  // geometry dump for report
  const geo = await s.page.evaluate(() => {
    const g = (q) => { const e = document.querySelector(q); if (!e) return null;
      const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); };
    return { layout: g('.acm-layout'), rail: g('.acm-rail'), wordmark: g('.acm-wordmark'),
      centre: g('.acm-centre'), right: g('.acm-right'), media: g('.acm-media-frame'),
      section: g('.acm-section'), title: document.querySelector('.acm-section-title')?.textContent,
      selected: document.querySelector('.acm-item.is-selected .acm-item-label')?.textContent, popped: document.querySelectorAll('.acm-rail-btn.is-selected').length, sectionVis: document.querySelector('.acm-section')?.style.visibility, active: document.activeElement?.dataset?.itemId ?? document.activeElement?.tagName };
  });
  console.log('geo', JSON.stringify(geo));

  // hover Settings row (real mouse) -> rail gear should pop, title change
  const set = await centreOf('[data-item-id="settings"]');
  if (set) { await s.page.mouse.move(set.x, set.y); await sleep(450); }
  await safeShot(`${base}-hover.png`);
  console.log('after hover selected:',
    await s.page.evaluate(() => document.querySelector('.acm-item.is-selected .acm-item-label')?.textContent
      + ' / title=' + document.querySelector('.acm-section-title')?.textContent));

  // keyboard: Home then ArrowDown x2 -> Time Trial
  await s.page.keyboard.press('Home'); await sleep(200);
  await s.page.keyboard.press('ArrowDown'); await sleep(200);
  await s.page.keyboard.press('ArrowDown'); await sleep(350);
  await safeShot(`${base}-keys.png`);
  console.log('after keys selected:',
    await s.page.evaluate(() => document.querySelector('.acm-item.is-selected .acm-item-label')?.textContent));

  // real click How to Play -> sheet; Esc closes
  const help = await centreOf('[data-item-id="how-to-play"]');
  if (help) { await s.page.mouse.click(help.x, help.y); await sleep(500); }
  await safeShot(`${base}-help.png`);
  console.log('sheet open:', await s.page.evaluate(() =>
    !document.querySelector('.acm-overlay')?.hidden));
  await s.page.keyboard.press('Escape'); await sleep(300);
  console.log('sheet closed after Esc:', await s.page.evaluate(() =>
    document.querySelector('.acm-overlay')?.hidden));

  // real click Replays rail cell (4th) -> empty-state sheet (no session yet)
  const rail = await s.page.evaluate(() => { const b=document.querySelectorAll('.acm-rail-btn')[3];
    const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,label:b.getAttribute('aria-label')}; });
  console.log('rail cell4:', rail.label);
  await s.page.mouse.click(rail.x, rail.y); await sleep(600);
  await safeShot(`${base}-replays.png`);
  console.log('replays sheet:', await s.page.evaluate(() =>
    document.querySelector('.acm-sheet-title')?.textContent + ' open=' + !document.querySelector('.acm-overlay')?.hidden));
  await s.page.keyboard.press('Escape'); await sleep(300);
  console.log('errors:', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
console.log('closed');
