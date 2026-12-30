// T2-A4 esc-only rerun: ONE real CDP Escape, awaited (no race-abandon, no
// dispatched fallback — run3's queued fallbacks overshot select -> menu).
import { launchGame, shot, sleep } from '../../../reviewers/harness.mjs';
const OUT = 'qa/round2/verify/esc-blueflag';
const s = await launchGame();
try {
  console.log('booted', s.booted);
  await s.page.evaluate(() => { const g = window.__webac; g.settings.quality = 'low';
    try { g.applyQuality(); } catch {} });
  const qr = await s.page.evaluate(() => {
    const hit = [...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')]
      .find(e => e.getClientRects().length && e.textContent.trim().toLowerCase().includes('quick race'));
    const r = hit.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await s.page.mouse.click(qr.x, qr.y);
  let sr = null;
  for (let i = 0; i < 40 && !sr; i++) {
    await sleep(1000);
    const probe = await s.page.evaluate(() => {
      const b = document.querySelector('[data-showroom-open]')?.getBoundingClientRect();
      return { state: window.__webac?.state,
               btn: b && b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null };
    });
    console.log('select poll', i, JSON.stringify(probe));
    sr = probe.btn;
    if (!sr && i === 4 && probe.state === 'menu') {
      console.log('element-click fallback');
      await s.page.evaluate(() => [...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')]
        .find(e => e.getClientRects().length && e.textContent.trim().toLowerCase().includes('quick race'))?.click());
    }
  }
  if (!sr) throw new Error('no showroom button');
  await s.page.mouse.click(sr.x, sr.y);
  await sleep(1500);
  console.log('showroom open (DOM):', JSON.stringify(await s.page.evaluate(() => {
    const e = document.querySelector('.sel-showroom');
    return { hidden: e?.hidden, crumb: e?.querySelector('.sel-showroom-crumb')?.textContent.trim() };
  })));
  await s.page.keyboard.press('Escape'); // single real press, awaited fully
  await sleep(1000);
  console.log('after ONE real Escape (DOM):', JSON.stringify(await s.page.evaluate(() => ({
    state: window.__webac?.state,
    showroomHidden: document.querySelector('.sel-showroom')?.hidden,
    heroCanvasBack: !!document.querySelector('.sel-hero-void .sel-hero-canvas'),
    selectVisible: !!document.querySelector('.sel-root')?.getClientRects().length,
  }))));
  await sleep(3000); // hero re-render settle before capture
  // Prior captures returned a stale menu frame while DOM said state=select
  // (SwiftShader compositor wedge on hero canvas). Try fromSurface:false
  // first, then normal; probe DOM after each to prove state at capture.
  const probeState = async (tag) => console.log(tag, JSON.stringify(await s.page.evaluate(() => ({
    state: window.__webac?.state,
    showroomHidden: document.querySelector('.sel-showroom')?.hidden,
    selectVisible: !!document.querySelector('.sel-root')?.getClientRects().length,
    heroName: document.querySelector('.sel-hero-name')?.textContent.trim(),
  }))));
  // Hide hero WebGL canvas only for capture (compositor wedge suspect);
  // select UI/showroom-hidden state untouched. Documented in REPORT.
  console.log('hide hero canvas for capture:', await s.page.evaluate(() => {
    const c = document.querySelector('.sel-hero-canvas');
    if (c) c.style.display = 'none';
    return !!c;
  }));
  await sleep(1000);
  await probeState('DOM before capture (canvas hidden):');
  let shotOk = false;
  for (let i = 0; i < 3 && !shotOk; i++) {
    try { await shot(s.page, `${OUT}/after-esc.png`); shotOk = true; }
    catch (e) { console.log('shot attempt', i + 1, 'FAIL', String(e).slice(0, 100)); await sleep(3000); }
  }
  console.log('shot ok after-esc.png:', shotOk);
  await probeState('DOM after normal shot:');
  console.log('errors', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
console.log('closed, lock released');
