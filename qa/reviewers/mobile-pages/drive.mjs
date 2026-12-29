// Reviewer 15: mobile/touch + performance + live Pages.
// usage: node qa/reviewers/mobile-pages/drive.mjs <iter> <mobile|pages|desktop>
import { launchGame, shot, sleep, fps, gameState } from '../harness.mjs';
const iter = process.argv[2] || '1';
const mode = process.argv[3] || 'mobile';
const t0 = Date.now();
const safeShot = async (page, path) => { try { await shot(page, path); } catch (e) { console.log('SHOT FAILED', path, String(e).slice(0,120)); } };

async function tapText(page, text) {
  const pt = await page.evaluate((t) => {
    const els = [...document.querySelectorAll('button,[role="button"],a,.ac-btn,[data-action]')];
    const vis = els.filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    const hit = vis.find(e => e.textContent.trim().toLowerCase().includes(t.toLowerCase()));
    if (!hit) return null;
    hit.scrollIntoView({ block: 'center' });
    const r = hit.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: Math.round(r.width), h: Math.round(r.height), label: hit.textContent.trim().slice(0, 70) };
  }, text);
  console.log('tap target', text, JSON.stringify(pt));
  if (!pt) return null;
  await sleep(200);
  // real touch tap when available, else mouse
  try { await page.touchscreen.tap(pt.x, pt.y); } catch { await page.mouse.click(pt.x, pt.y); }
  return pt;
}

async function metrics(page, tag) {
  const m = await page.evaluate(() => {
    const de = document.documentElement;
    const overflow = [...document.querySelectorAll('body *')].filter(e => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && (r.right > innerWidth + 2 || r.left < -2) && getComputedStyle(e).position !== 'fixed';
    }).slice(0, 8).map(e => `${e.className?.toString().slice(0,40)}:${Math.round(e.getBoundingClientRect().left)}..${Math.round(e.getBoundingClientRect().right)}`);
    const smallTargets = [...document.querySelectorAll('button,[role="button"],a,select,input')]
      .filter(e => e.getClientRects().length)
      .map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0,24), w: Math.round(r.width), h: Math.round(r.height) }; })
      .filter(x => x.h > 0 && x.h < 40).slice(0, 12);
    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    return {
      inner: [innerWidth, innerHeight], dpr: devicePixelRatio,
      scrollW: de.scrollWidth, scrollH: de.scrollHeight, bodyScroll: [document.body.scrollWidth, document.body.scrollHeight],
      scrollPos: [scrollX, scrollY], visualScale: visualViewport?.scale,
      coarse: matchMedia('(pointer: coarse)').matches, anyCoarse: matchMedia('(any-pointer: coarse)').matches,
      maxTouch: navigator.maxTouchPoints, overflow, smallTargets,
      boot: window.__webacBoot ?? null,
      navMs: nav ? { responseStart: Math.round(nav.responseStart), domContentLoaded: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd), transfer: nav.transferSize } : null,
      resources: { count: res.length, transferKB: Math.round(res.reduce((a,r)=>a+(r.transferSize||0),0)/1024),
        slowest: res.slice().sort((a,b)=>b.duration-a.duration).slice(0,5).map(r=>`${r.name.split('/').slice(-2).join('/')} ${Math.round(r.duration)}ms ${Math.round((r.transferSize||0)/1024)}KB`) },
      canvas: (() => { const c = document.getElementById('game-canvas'); return c ? [c.width, c.height, c.clientWidth, c.clientHeight] : null; })(),
      quality: window.__webac?.settings?.quality ?? null,
      buttons: [...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>e.textContent.trim().slice(0,30)).slice(0,30),
    };
  });
  console.log(`METRICS ${tag}`, JSON.stringify(m, null, 1));
  return m;
}

if (mode === 'mobile') {
  const s = await launchGame({ width: 390, height: 844, mobile: true });
  try {
    console.log('booted', s.booted, 'launchWallMs', Date.now() - t0, JSON.stringify(await gameState(s.page)));
    await metrics(s.page, 'menu-portrait');
    console.log('fps menu 3s', await fps(s.page, 3000));
    await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-menu.png`);
    await tapText(s.page, 'Quick Race');
    await sleep(1800);
    console.log('after QuickRace', JSON.stringify(await gameState(s.page)));
    await metrics(s.page, 'select-portrait');
    await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-select.png`);
    // start race: try common labels, else programmatic (still tap-tested menu->select)
    let started = await tapText(s.page, 'Go!') || await tapText(s.page, 'Start Race') || await tapText(s.page, 'Start');
    await sleep(2500);
    let st = await gameState(s.page);
    console.log('after start tap', JSON.stringify(st));
    if (st.state !== 'race' && st.state !== 'countdown') {
      console.log('start tap did not race; programmatic startRace practice');
      await s.page.evaluate(() => window.__webac.startRace({ mode: 'practice', opponents: 0 }));
      await sleep(3000);
      st = await gameState(s.page);
      console.log('after prog start', JSON.stringify(st));
    }
    // wait out countdown if any
    for (let i = 0; i < 8; i++) { const g = await gameState(s.page); if (g.state === 'race') break; await sleep(1000); }
    await metrics(s.page, 'hud-portrait');
    const touch = await s.page.evaluate(() => {
      const root = document.querySelector('.wtc');
      const btns = [...document.querySelectorAll('.wtc-btn')].map(e => { const r = e.getBoundingClientRect(); return { c: e.dataset.control, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
      return { present: !!root, hidden: root?.hidden ?? null, btns, touchState: window.__webac?.input?.touchState ?? null };
    });
    console.log('TOUCH', JSON.stringify(touch));
    await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-hud.png`);
    // hold throttle (top of pedal = full) via touchscreen
    const thr = touch.btns.find(b => b.c === 'throttle');
    if (thr) {
      const x = thr.x + thr.w / 2, y = thr.y + 8;
      await s.page.touchscreen.touchStart(x, y);
      await sleep(600);
      console.log('touchState while throttle held', JSON.stringify(await s.page.evaluate(() => window.__webac?.input?.touchState)));
      await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-throttle.png`);
      console.log('fps driving(throttle held) 3s', await fps(s.page, 3000));
      await s.page.touchscreen.touchEnd();
      await sleep(400);
      console.log('after throttle release state', JSON.stringify(await gameState(s.page)),
        'touchState', JSON.stringify(await s.page.evaluate(() => window.__webac?.input?.touchState)));
    } else {
      console.log('NO THROTTLE BUTTON — keyboard fallback for fps');
      await s.page.keyboard.down('KeyW'); await sleep(500);
      console.log('fps driving(keyW) 3s', await fps(s.page, 3000));
      await s.page.keyboard.up('KeyW');
    }
    // landscape phone
    await s.page.setViewport({ width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await sleep(1200);
    await metrics(s.page, 'hud-landscape');
    await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-landscape.png`);
    console.log('final state', JSON.stringify(await gameState(s.page)));
    console.log('errors', s.errors.length ? s.errors : 'none');
    console.log('warnings', s.warnings.slice(0, 8));
  } finally { await s.close(); }
} else if (mode === 'pages') {
  const s = await launchGame({ url: 'https://ensy.zip/web-ac/', width: 1280, height: 720 });
  try {
    console.log('PAGES booted', s.booted, 'launchWallMs', Date.now() - t0, 'title', await s.page.title(), JSON.stringify(await gameState(s.page)));
    await metrics(s.page, 'pages-menu');
    console.log('fps pages menu 3s', await fps(s.page, 3000));
    await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-pages-menu.png`);
    await tapText(s.page, 'Quick Race');
    await sleep(1800);
    console.log('pages after QuickRace', JSON.stringify(await gameState(s.page)));
    await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-pages-select.png`);
    console.log('errors', s.errors.length ? s.errors : 'none');
    console.log('warnings', s.warnings.slice(0, 8));
  } finally { await s.close(); }
} else if (mode === 'desktop') { // desktop perf baseline
  const s = await launchGame({ width: 1280, height: 720 });
  try {
    console.log('booted', s.booted, 'launchWallMs', Date.now() - t0, JSON.stringify(await gameState(s.page)));
    await metrics(s.page, 'desktop-menu');
    console.log('fps desktop menu 3s', await fps(s.page, 3000));
    await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-desktop-menu.png`);
    await s.page.evaluate(() => window.__webac.startRace({ mode: 'practice', opponents: 5 }));
    await sleep(3500);
    for (let i = 0; i < 8; i++) { const g = await gameState(s.page); if (g.state === 'race') break; await sleep(1000); }
    await s.page.keyboard.down('KeyW'); await sleep(600);
    console.log('fps desktop driving 3s', await fps(s.page, 3000));
    await s.page.keyboard.up('KeyW');
    await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-desktop-driving.png`);
    console.log('state', JSON.stringify(await gameState(s.page)));
    console.log('errors', s.errors.length ? s.errors : 'none');
  } finally { await s.close(); }
}
console.log('closed totalWallMs', Date.now() - t0);

// ---- mode 'all': ONE lock hold: mobile local -> live Pages -> desktop local.
// (Queue starvation: 20min flock wait lost twice; re-acquiring between
// sessions would repeat that. Same browser, setViewport + goto instead.)
if (mode === 'all') {
  const s = await launchGame({ width: 390, height: 844, mobile: true, extraArgs: ['--no-proxy-server'] });
  try {
    console.log('MOBILE booted', s.booted, 'launchWallMs', Date.now() - t0, JSON.stringify(await gameState(s.page)));
    await metrics(s.page, 'menu-portrait');
    console.log('fps mobile menu 2s', await fps(s.page, 2000));
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-menu.png`);
    await tapText(s.page, 'Quick Race'); await sleep(1500);
    console.log('after QuickRace', JSON.stringify(await gameState(s.page)));
    await metrics(s.page, 'select-portrait');
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-select.png`);
    await s.page.touchscreen.touchStart(195, 600); await s.page.touchscreen.touchMove(195, 300); await s.page.touchscreen.touchEnd(); await sleep(600);
    console.log('select scrollTop after swipe', await s.page.evaluate(() => document.querySelector('.sel-root')?.scrollTop));
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-select-scrolled.png`);
    console.log('Go probe', JSON.stringify(await s.page.evaluate(() => { const e=document.querySelector('.sel-go'); if(!e) return null; const r=e.getBoundingClientRect(); const top=document.elementFromPoint(r.x+r.width/2, Math.min(innerHeight-1, Math.max(0,r.y+r.height/2))); return {rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)], disabled:e.disabled, top:top?.className?.toString().slice(0,60), topText:top?.textContent?.trim().slice(0,40)}; })));
    await tapText(s.page, 'Go!'); await sleep(3500);
    let st = await gameState(s.page); console.log('after Go tap', JSON.stringify(st));
    if (!['race','countdown','loading'].includes(st.state)) {
      await s.page.evaluate(() => window.__webac.startRace({ mode: 'practice', opponents: 0 }));
      await sleep(2500); console.log('after prog start', JSON.stringify(await gameState(s.page)));
    }
    for (let i = 0; i < 8; i++) { const g = await gameState(s.page); if (g.state === 'race') break; await sleep(1000); }
    await metrics(s.page, 'hud-portrait');
    const touch = await s.page.evaluate(() => {
      const root = document.querySelector('.wtc');
      const btns = [...document.querySelectorAll('.wtc-btn')].map(e => { const r = e.getBoundingClientRect(); return { c: e.dataset.control, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
      const rect = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
      return { present: !!root, hidden: root?.hidden ?? null, btns,
        speedo: rect('.ac-speedo'), minimap: rect('.ac-minimap-slot'), timing: rect('.ac-timing'), delta: rect('.ac-delta-slot'),
        touchState: window.__webac?.input?.touchState ?? null };
    });
    console.log('TOUCH', JSON.stringify(touch));
    console.log('RENDER', JSON.stringify(await s.page.evaluate(()=>({vis:document.visibilityState,hidden:document.hidden,hasFocus:document.hasFocus(),quality:window.__webac?.settings?.quality??null,draw:window.__webac?.renderer?.info?.render??null,mem:window.__webac?.renderer?.info?.memory??null,canvas:[document.getElementById('game-canvas')?.width,document.getElementById('game-canvas')?.height]}))));
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-hud.png`);
    const thr = touch.btns.find(b => b.c === 'throttle');
    if (thr) {
      await s.page.touchscreen.touchStart(thr.x + thr.w / 2, thr.y + 8);
      await sleep(500);
      console.log('touchState throttle held', JSON.stringify(await s.page.evaluate(() => window.__webac?.input?.touchState)));
      await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-throttle.png`);
      console.log('fps mobile driving 2s', await fps(s.page, 2000));
      await s.page.touchscreen.touchEnd(); await sleep(300);
      console.log('after release', JSON.stringify(await gameState(s.page)),
        JSON.stringify(await s.page.evaluate(() => window.__webac?.input?.touchState)));
    }
    const steer = touch.btns.find(b => b.c === 'steer');
    if (steer) { await s.page.touchscreen.touchStart(steer.x + steer.w - 12, steer.y + steer.h / 2); await sleep(500);
      console.log('touchState steer-right held', JSON.stringify(await s.page.evaluate(() => window.__webac?.input?.touchState)));
      await s.page.touchscreen.touchEnd(); await sleep(300); }
    await s.page.setViewport({ width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await sleep(1000);
    await metrics(s.page, 'hud-landscape');
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-landscape.png`);
    console.log('mobile errors', s.errors.length ? s.errors : 'none');
    // ---- live Pages, same browser
    const errMark = s.errors.length;
    await s.page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
    const p0 = Date.now();
    let pagesUrl = 'https://ensy.zip/web-ac/';
    try { await s.page.goto(pagesUrl, { waitUntil: 'load', timeout: 15000 }); }
    catch (e) { console.log('PAGES goto failed', pagesUrl, String(e).slice(0,160));
      pagesUrl = 'https://nsysean.github.io/web-ac/';
      try { await s.page.goto(pagesUrl, { waitUntil: 'load', timeout: 15000 }); }
      catch (e2) { console.log('PAGES goto failed', pagesUrl, String(e2).slice(0,160)); } }
    console.log('PAGES url tried', pagesUrl, 'landed', s.page.url());
    const booted = await s.page.waitForFunction(() => Boolean(window.__webac), { timeout: 8000 }).then(() => true).catch(() => false);
    await sleep(1000);
    console.log('PAGES booted', booted, 'gotoWallMs', Date.now() - p0, 'title', await s.page.title(), JSON.stringify(await gameState(s.page)));
    await metrics(s.page, 'pages-menu');
    console.log('fps pages menu 2s', await fps(s.page, 2000));
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-pages-menu.png`);
    await tapText(s.page, 'Quick Race'); await sleep(1500);
    console.log('pages after QuickRace', JSON.stringify(await gameState(s.page)));
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-pages-select.png`);
    console.log('pages errors', s.errors.slice(errMark).length ? s.errors.slice(errMark) : 'none');
    // ---- desktop local perf, same browser
    const d0 = Date.now();
    await s.page.goto(s.baseUrl, { waitUntil: 'load', timeout: 45000 });
    await s.page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => false);
    await sleep(1200);
    console.log('DESKTOP booted gotoWallMs', Date.now() - d0, JSON.stringify(await gameState(s.page)));
    await metrics(s.page, 'desktop-menu');
    console.log('fps desktop menu 2s', await fps(s.page, 2000));
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-desktop-menu.png`);
    await s.page.evaluate(() => window.__webac.startRace({ mode: 'practice', opponents: 5 }));
    await sleep(3000);
    for (let i = 0; i < 8; i++) { const g = await gameState(s.page); if (g.state === 'race') break; await sleep(1000); }
    await s.page.keyboard.down('KeyW'); await sleep(500);
    console.log('fps desktop driving 2s', await fps(s.page, 2000));
    await s.page.keyboard.up('KeyW');
    await safeShot(s.page, `qa/reviewers/mobile-pages/iter${iter}-desktop-driving.png`);
    console.log('desktop state', JSON.stringify(await gameState(s.page)));
    console.log('ALL errors', s.errors.length ? s.errors : 'none');
    console.log('warnings', s.warnings.slice(0, 8));
  } finally { await s.close(); }
  console.log('closed totalWallMs', Date.now() - t0);
}

// mode 'hud': shortest possible lock hold — verify HUD refinements only.
if (mode === 'hud') {
  const s = await launchGame({ width: 390, height: 844, mobile: true });
  try {
    console.log('HUDRUN booted', s.booted, JSON.stringify(await gameState(s.page)));
    await s.page.evaluate(() => window.__webac.startRace({ mode: 'practice', opponents: 0 }));
    await sleep(3000);
    for (let i = 0; i < 8; i++) { const g = await gameState(s.page); if (g.state === 'race') break; await sleep(1000); }
    console.log('TOUCH', JSON.stringify(await s.page.evaluate(() => {
      const rect = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
      return { speedo: rect('.ac-speedo'), timing: rect('.ac-timing'), delta: rect('.ac-delta-slot'),
        minimap: rect('.ac-minimap-slot'), touchHidden: document.querySelector('.wtc')?.hidden ?? null,
        gear: window.__webac?.playerState?.gear ?? null };
    })));
    try { await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-hud.png`); } catch (e) { console.log('shot fail', String(e).slice(0,120)); }
    console.log('fps mobile driving 2s', await fps(s.page, 2000));
    await s.page.setViewport({ width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await sleep(1000);
    try { await shot(s.page, `qa/reviewers/mobile-pages/iter${iter}-mobile-landscape.png`); } catch (e) { console.log('shot fail', String(e).slice(0,120)); }
    console.log('state', JSON.stringify(await gameState(s.page)));
    console.log('errors', s.errors.length ? s.errors : 'none');
  } finally { await s.close(); }
  console.log('closed totalWallMs', Date.now() - t0);
}
