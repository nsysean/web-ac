// Lean shots-only pass: panel mid/bottom clips + grid (config already
// verified in drive6.log; captureScreenshot timed out under swarm load).
import { launchGame, sleep, gameState } from '../../../reviewers/harness.mjs';
const dir = 'qa/round2/verify/race-setup';
async function clickText(page, text) {
  const box = await page.evaluate((t) => {
    const els = [...document.querySelectorAll('button, [role="button"], a')];
    const vis = els.filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    const hit = vis.find((e) => e.textContent.trim().toLowerCase() === t.toLowerCase())
      || vis.find((e) => e.textContent.trim().toLowerCase().includes(t.toLowerCase()));
    if (!hit) return null;
    hit.scrollIntoView({ block: 'center' });
    const r = hit.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: hit.textContent.trim().slice(0, 40) };
  }, text);
  if (!box) return null;
  await page.mouse.click(box.x, box.y);
  return box.label;
}
async function shot(page, path, clip = null) {
  try {
    await page.screenshot(clip ? { path, clip } : { path });
    console.log('shot', path); return true;
  } catch (e) { console.log('shot FAILED', path, String(e.message).slice(0, 60)); return false; }
}
const clip = { x: 850, y: 0, width: 430, height: 720 };
const s = await launchGame();
try {
  console.log('booted', s.booted);
  console.log('Main Menu', await clickText(s.page, 'Main Menu')); await sleep(1000);
  console.log('Drive', await clickText(s.page, 'Drive')); await sleep(1000);
  console.log('Quick Race', await clickText(s.page, 'Quick Race')); await sleep(500);
  console.log('GO', await clickText(s.page, 'GO')); await sleep(2000);
  console.log('hasPanel', await s.page.evaluate(() => Boolean(document.querySelector('.sel-setup'))));
  for (const [frac, name] of [[0.5, '03-setup-mid.png'], [1, '04-setup-bottom.png']]) {
    console.log(name, await s.page.evaluate((f) => {
      const b = document.querySelector('.sel-setup-body');
      b.scrollTop = Math.round((b.scrollHeight - b.clientHeight) * f);
      return { scrollTop: Math.round(b.scrollTop), scrollHeight: b.scrollHeight, clientHeight: b.clientHeight };
    }, frac));
    await sleep(600);
    await shot(s.page, `${dir}/${name}`, clip);
  }
  console.log('Go!', await clickText(s.page, 'Go!'));
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    const st = await gameState(s.page);
    console.log('poll', i, st.state, st.phase, st.entries);
    if (st.entries > 1 && st.state === 'countdown') break;
  }
  await shot(s.page, `${dir}/07-grid.png`);
  console.log('errors', JSON.stringify(s.errors));
  console.log('warnings', JSON.stringify(s.warnings.slice(0, 10)));
} finally { await s.close(); }
console.log('closed, lock released');
