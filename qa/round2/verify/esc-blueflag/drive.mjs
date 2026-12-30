// T2-A4: showroom Esc exit + blue-flag banner isolation. ONE harness session.
// Resilient v3: every CDP call race-capped + retried (run2: evaluate after
// Escape protocol-timed-out 180s and killed the session before blue).
// Esc section and blue section are independently try/caught.
import { launchGame, shot as rawShot, sleep, gameState } from '../../../reviewers/harness.mjs';
const OUT = 'qa/round2/verify/esc-blueflag';
const race = (p, ms, label) => Promise.race([p,
  sleep(ms).then(() => { throw new Error(label + ' cap ' + ms + 'ms'); })]);
async function ev(page, fn, label = 'evaluate') {
  for (let i = 0; i < 3; i++) {
    try { return await race(page.evaluate(fn), 45000, label); }
    catch (e) { console.log(label, 'attempt', i + 1, 'FAIL', String(e).slice(0, 100)); await sleep(3000); }
  }
  return null;
}
const shot = async (page, path) => {
  try { await race(rawShot(page, path), 150000, 'shot'); console.log('shot ok', path); return true; }
  catch (e) { console.log('shot FAIL', path, String(e).slice(0, 120)); return false; }
};
const s = await launchGame();
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));
  console.log('quality', await ev(s.page, () => {
    const g = window.__webac; g.settings.quality = 'low';
    try { g.applyQuality(); } catch {}
    return g.settings.quality;
  }, 'quality'));

  // --- (1) showroom Esc ---
  try {
    const qr = await ev(s.page, () => {
      const els = [...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')]
        .filter(e => e.getClientRects().length);
      const hit = els.find(e => e.textContent.trim().toLowerCase().includes('quick race'));
      if (!hit) return null;
      const r = hit.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2,
               label: hit.textContent.trim().slice(0, 60), cls: hit.className };
    }, 'quick-race-find');
    console.log('quick-race', JSON.stringify(qr));
    await race(s.page.mouse.click(qr.x, qr.y), 30000, 'mouse-click').catch(e => console.log(String(e)));
    let sr = null;
    for (let i = 0; i < 40 && !sr; i++) {
      await sleep(1000);
      const probe = await ev(s.page, () => {
        const e = document.querySelector('[data-showroom-open]');
        const b = e?.getBoundingClientRect();
        return { state: window.__webac?.state, selRoot: !!document.querySelector('.sel-root'),
                 btn: b && b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null };
      }, 'select-poll');
      console.log('select poll', i, JSON.stringify(probe));
      sr = probe?.btn;
      if (!sr && i === 4 && probe?.state === 'menu') {
        // Mouse click on the drive-strip Quick Race only selects the mode
        // (menu.js stripBtns -> setDriveMode); element click navigates.
        console.log('still menu: element-click fallback', JSON.stringify(await ev(s.page, () => {
          const hit = [...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')]
            .find(e => e.getClientRects().length && e.textContent.trim().toLowerCase().includes('quick race'));
          const info = hit && { cls: hit.className, label: hit.textContent.trim().slice(0, 60) };
          hit?.click(); return info;
        }, 'element-click')));
      }
    }
    if (!sr) throw new Error('showroom button never appeared');
    await race(s.page.mouse.click(sr.x, sr.y), 30000, 'showroom-click').catch(e => console.log(String(e)));
    await sleep(1500);
    console.log('showroom open (DOM):', JSON.stringify(await ev(s.page, () => {
      const e = document.querySelector('.sel-showroom');
      return { exists: !!e, hidden: e?.hidden,
               crumb: e?.querySelector('.sel-showroom-crumb')?.textContent.trim(),
               bar: e?.querySelector('.sel-showroom-bar')?.textContent.trim().replace(/\s+/g, ' ') };
    }, 'showroom-open-probe')));
    // Real CDP Escape first.
    let escHow = 'CDP keyboard.press Escape';
    try { await race(s.page.keyboard.press('Escape'), 30000, 'esc-press'); }
    catch (e) {
      console.log('esc press FAIL', String(e).slice(0, 100), '-> dispatched KeyboardEvent fallback');
      escHow = 'dispatched KeyboardEvent (CDP press capped)';
      await ev(s.page, () => document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })), 'esc-dispatch');
    }
    await sleep(1000);
    console.log('after Escape via', escHow, '(DOM):', JSON.stringify(await ev(s.page, () => ({
      showroomHidden: document.querySelector('.sel-showroom')?.hidden,
      heroCanvasBack: !!document.querySelector('.sel-hero-void .sel-hero-canvas'),
      selectVisible: !!document.querySelector('.sel-root')?.getClientRects().length,
      showroomBtnVisible: !!document.querySelector('[data-showroom-open]')?.getClientRects().length,
    }), 'after-esc-probe')));
    await shot(s.page, `${OUT}/after-esc.png`);
  } catch (e) { console.log('ESC SECTION FAILED', String(e).slice(0, 200)); }

  // --- (2) blue flag: API race start (fallback) + director state seed ---
  // Pin a rival a lap ahead physically just behind player (director lapping
  // rule); game's own 4s latch holds blue. stoppedSec zeroed vs yellow.
  try {
    await ev(s.page, () => window.__webac.startRace(
      { mode: 'race', trackId: 'brands-hatch-indy', opponents: 5, laps: 3 }), 'startRace');
    let phase = null;
    for (let i = 0; i < 300; i++) {
      phase = await ev(s.page, () => window.__webac?.director?.phase, 'phase-poll');
      if (phase === 'running') break;
      if (i % 15 === 0) console.log('phase poll', i, phase);
      await sleep(1000);
    }
    console.log('race phase:', phase);
    await ev(s.page, () => {
      const g = window.__webac, d = g.director;
      const me = d.entries[g.playerIndex];
      const lapper = d.entries.find((e, i) => i !== g.playerIndex);
      window.__blueSeed = setInterval(() => {
        d.entries.forEach(e => { e.stoppedSec = 0; });
        lapper.totalProgress = me.totalProgress + 1.0;
        lapper.progress = ((me.progress - 0.01) % 1 + 1) % 1;
      }, 16);
    }, 'blue-seed');
    let blue = null;
    for (let i = 0; i < 60; i++) {
      await sleep(500);
      blue = await ev(s.page, () => {
        const g = window.__webac, d = g.director;
        const li = d.lapInfo(g.playerIndex);
        const b = document.querySelector('.ac-flag-banner');
        const cs = b ? getComputedStyle(b) : null, r = b?.getBoundingClientRect();
        return { flag: li.flag, sessionFlag: li.sessionFlag, phase: d.phase,
                 bannerCls: b?.className, bannerText: b?.textContent.trim(),
                 display: cs?.display, bg: cs?.backgroundColor,
                 rect: r && { x: Math.round(r.x), y: Math.round(r.y),
                              w: Math.round(r.width), h: Math.round(r.height) } };
      }, 'blue-poll');
      console.log('blue poll', i, JSON.stringify(blue));
      if (blue?.flag === 'blue' && blue?.bannerText === 'Blue Flag' && blue?.display !== 'none') break;
    }
    await shot(s.page, `${OUT}/blue-flag.png`);
    console.log('blue final (DOM):', JSON.stringify(blue));
    await ev(s.page, () => clearInterval(window.__blueSeed), 'blue-clear');
  } catch (e) { console.log('BLUE SECTION FAILED', String(e).slice(0, 200)); }
  console.log('errors', s.errors.length ? s.errors : 'none');
  console.log('warnings', s.warnings.length ? s.warnings.slice(0, 5) : 'none');
} finally { await s.close(); }
console.log('closed, lock released');
