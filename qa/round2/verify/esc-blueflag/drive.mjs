// T2-A4: showroom Esc exit + blue-flag banner isolation. ONE harness session.
// Order matters: real Esc BEFORE any screenshot (prior SwiftShader wedge was
// post-capture: CDP screenshot + later key dispatch hung). Only 2 shots:
// after-Esc select screen, then blue banner.
import { launchGame, shot as rawShot, sleep, gameState } from '../../../reviewers/harness.mjs';
const OUT = 'qa/round2/verify/esc-blueflag';
const shot = async (page, path) => {
  for (let i = 0; i < 2; i++) {
    try {
      await Promise.race([rawShot(page, path),
        sleep(60000).then(() => { throw new Error('shot 60s race timeout'); })]);
      console.log('shot ok', path); return true;
    } catch (e) { console.log('shot attempt', i + 1, 'FAIL', path, String(e).slice(0, 120)); await sleep(2000); }
  }
  return false;
};
const clickPt = async (page, pt, label) => {
  console.log(label, 'pt', JSON.stringify(pt));
  if (!pt) throw new Error(label + ': target not found');
  await page.mouse.click(pt.x, pt.y);
};
const s = await launchGame();
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));
  // --- (1) showroom Esc: real clicks + real CDP Escape key ---
  const qr = await s.page.evaluate(() => {
    const els = [...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')]
      .filter(e => e.getClientRects().length);
    const hit = els.find(e => e.textContent.trim().toLowerCase().includes('quick race'))
      || els.find(e => e.textContent.trim().toLowerCase().includes('quick drive'));
    if (!hit) return { labels: els.map(e => e.textContent.trim().slice(0, 40)).slice(0, 20) };
    const r = hit.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: hit.textContent.trim().slice(0, 60) };
  });
  await clickPt(s.page, qr.x ? qr : null, 'quick-race ' + (qr.label || JSON.stringify(qr.labels)));
  // Poll: select hero (showroom btn) can lag under SwiftShader load (run1:
  // absent at 1.8s). If still on menu after ~10s, one element-click fallback.
  let sr = null;
  for (let i = 0; i < 40 && !sr; i++) {
    await sleep(1000);
    const probe = await s.page.evaluate(() => {
      const e = document.querySelector('[data-showroom-open]');
      const b = e?.getBoundingClientRect();
      return { state: window.__webac?.state, selRoot: !!document.querySelector('.sel-root'),
               btn: b && b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null };
    });
    console.log('select poll', i, JSON.stringify(probe));
    sr = probe.btn;
    if (!sr && i === 9 && probe.state === 'menu') {
      console.log('still menu: element-click fallback on Quick Race');
      await s.page.evaluate(() => [...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')]
        .find(e => e.getClientRects().length && e.textContent.trim().toLowerCase().includes('quick race'))?.click());
    }
  }
  await clickPt(s.page, sr, 'showroom-open');
  await sleep(1200);
  console.log('showroom open (DOM):', JSON.stringify(await s.page.evaluate(() => {
    const e = document.querySelector('.sel-showroom');
    return { exists: !!e, hidden: e?.hidden, crumb: e?.querySelector('.sel-showroom-crumb')?.textContent.trim(),
             bar: e?.querySelector('.sel-showroom-bar')?.textContent.trim().replace(/\s+/g, ' ') };
  })));
  await s.page.keyboard.press('Escape');
  await sleep(900);
  const afterEsc = await s.page.evaluate(() => ({
    showroomHidden: document.querySelector('.sel-showroom')?.hidden,
    heroCanvasBack: !!document.querySelector('.sel-hero-void .sel-hero-canvas'),
    selectVisible: !!document.querySelector('.sel-root')?.getClientRects().length,
    showroomBtnVisible: !!document.querySelector('[data-showroom-open]')?.getClientRects().length,
  }));
  console.log('after real Escape (DOM):', JSON.stringify(afterEsc));
  await shot(s.page, `${OUT}/after-esc.png`);

  // --- (2) blue flag: API race start (fallback, documented) + state seed ---
  // Real UI race start is proven by menu/select reviewers; here startRace API
  // avoids burning the screenshot budget. Blue situation engineered by pinning
  // a rival a lap ahead physically just behind player (director lapping rule:
  // totalProgress diff >=0.9 and frac(me.progress-rival.progress) in (0,0.03]);
  // game's own 4s blue latch then holds it. stoppedSec zeroed to avoid yellow.
  await s.page.evaluate(() => window.__webac.startRace(
    { mode: 'race', trackId: 'brands-hatch-indy', opponents: 5, laps: 3 }));
  let phase = null;
  for (let i = 0; i < 60; i++) {
    phase = await s.page.evaluate(() => window.__webac?.director?.phase);
    if (phase === 'running') break;
    await sleep(700);
  }
  console.log('race phase:', phase);
  await s.page.evaluate(() => {
    const g = window.__webac, d = g.director;
    const me = d.entries[g.playerIndex];
    const lapper = d.entries.find((e, i) => i !== g.playerIndex);
    window.__blueSeed = setInterval(() => {
      d.entries.forEach(e => { e.stoppedSec = 0; });
      lapper.totalProgress = me.totalProgress + 1.0;
      lapper.progress = ((me.progress - 0.01) % 1 + 1) % 1;
    }, 16);
  });
  let blue = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    blue = await s.page.evaluate(() => {
      const g = window.__webac, d = g.director;
      const li = d.lapInfo(g.playerIndex);
      const b = document.querySelector('.ac-flag-banner');
      const cs = b ? getComputedStyle(b) : null, r = b?.getBoundingClientRect();
      return { flag: li.flag, sessionFlag: li.sessionFlag, phase: d.phase,
               bannerCls: b?.className, bannerText: b?.textContent.trim(),
               display: cs?.display, bg: cs?.backgroundColor,
               rect: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
    });
    console.log('blue poll', i, JSON.stringify(blue));
    if (blue.flag === 'blue' && blue.bannerText === 'Blue Flag' && blue.display !== 'none') break;
  }
  await shot(s.page, `${OUT}/blue-flag.png`);
  console.log('blue final (DOM):', JSON.stringify(blue));
  await s.page.evaluate(() => clearInterval(window.__blueSeed)).catch(() => {});
  console.log('errors', s.errors.length ? s.errors : 'none');
  console.log('warnings', s.warnings.length ? s.warnings.slice(0, 5) : 'none');
} finally { await s.close(); }
console.log('closed, lock released');
