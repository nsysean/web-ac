// Reviewer 8 HUD timing/delta/standings/minimap/apps drive.
// Usage: node qa/reviewers/hud-timing/drive.mjs <iter>
import { launchGame, clickText, shot, sleep, holdKeys, gameState } from '../harness.mjs';
const iter = process.argv[2] || '1';
const s = await launchGame();
const probe = async (tag) => {
  const p = await s.page.evaluate(() => {
    const txt = (sel) => document.querySelector(sel)?.textContent?.trim().replace(/\s+/g, ' ') ?? null;
    const vis = (sel) => { const e = document.querySelector(sel); if (!e) return null;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
               display: cs.display, opacity: cs.opacity, text: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 160) }; };
    const g = window.__webac, d = g?.director;
    const li = d?.lapInfo ? d.lapInfo(g.playerIndex) : null;
    return {
      state: g?.state, phase: d?.phase, config: g?.config && { mode: g.config.mode, track: g.config.trackId, laps: g.config.laps, opp: g.config.opponents },
      lapInfo: li && { lap: li.lap, cur: li.currentLapMs, last: li.lastLapMs, best: li.bestLapMs, deltaMs: li.deltaMs,
        pacing: li.pacingMsPerSec ?? null, pb: li.pbMs ?? null, sector: li.sector, sectorCount: li.sectorCount,
        pos: li.position, gap: li.gapSec, flag: li.flag, sessionFlag: li.sessionFlag, flagSector: li.flagSector,
        invalid: li.invalid, awaitingStart: li.awaitingStart ?? null, penalty: li.penalty },
      timingPanel: vis('.ac-timing'), deltaSlot: vis('.ac-delta-slot'),
      deltaBar: (() => { const e = document.querySelector('.wac-delta'); return e
        ? { cls: e.className, ...vis('.wac-delta') } : null; })(),
      deltaChip: txt('.ac-delta-chip'), flagBanner: vis('.ac-flag-banner') ?? vis('[data-r=flagBanner]'),
      sections: [...document.querySelectorAll('[data-app]')].map(e => ({
        app: e.dataset.app, hidden: e.hidden,
        rows: [...e.querySelectorAll('.wa-row')].filter(r => !r.hidden)
          .map(r => r.textContent.trim().replace(/\s+/g, ' ')).slice(0, 16) })),
      toast: vis('.ac-toast'), warning: vis('.ac-warning'),
      standingsRows: [...document.querySelectorAll('.wa-row')].slice(0, 14).map(e => e.textContent.trim().replace(/\s+/g, ' ')),
      towerHead: txt('.wa-tower-head') ?? txt('.wa-head'),
      appsVisible: [...document.querySelectorAll('.wa-app, .wa-section')].map(e => ({
        cls: e.className.slice(0, 40), hidden: e.hidden, h: Math.round(e.getBoundingClientRect().height),
        text: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 90) })).slice(0, 8),
      minimap: vis('.ac-minimap-slot'),
      tyres: txt('.wa-tyres'), damage: txt('.wa-damage'), session: txt('.wa-session'),
    };
  }).catch(e => ({ error: String(e) }));
  console.log(tag, JSON.stringify(p));
  return p;
};
try {
  console.log('menu', JSON.stringify(await gameState(s.page)));
  await shot(s.page, `qa/reviewers/hud-timing/iter${iter}-menu.png`);
  // UI path first: try to reach a race via clicks
  for (const t of ['Quick Drive', 'Practice', 'Drive']) {
    const r = await clickText(s.page, t); console.log('click', t, '->', r);
    if (r) break;
  }
  await sleep(1500);
  await shot(s.page, `qa/reviewers/hud-timing/iter${iter}-select.png`);
  const btns = await s.page.evaluate(() => [...document.querySelectorAll('button,[role=button],a,.ac-btn,[data-action]')]
    .filter(e => e.getClientRects().length).map(e => e.textContent.trim().replace(/\s+/g, ' ').slice(0, 50)).slice(0, 40));
  console.log('select btns=', btns.join(' | '));
  let started = false;
  // select screen: RACE tab for standings/flags, then Go!
  console.log('click RACE tab:', await clickText(s.page, 'RACE', { exact: true }));
  await sleep(800);
  for (const t of ['Go!', 'Start Race', 'Start', 'Drive']) {
    const st = await gameState(s.page); if (st.player) { started = true; break; }
    const r = await clickText(s.page, t, { exact: t === 'Go!' }); console.log('click', t, '->', r);
    await sleep(3000);
  }
  let st = await gameState(s.page);
  if (!st.player) {
    console.log('UI-PATH: no race via clicks, falling back to __webac.startRace (Brands, 11 opp, 3 laps)');
    await s.page.evaluate(() => window.__webac.startRace({ mode: 'race', trackId: 'brands-hatch-indy', opponents: 11, laps: 3 }));
    await sleep(4000);
  }
  await probe('grid/countdown');
  await shot(s.page, `qa/reviewers/hud-timing/iter${iter}-grid.png`);
  // wait for green (countdown ~5s+hold), drive
  for (let i = 0; i < 20; i++) { const ph = await s.page.evaluate(() => window.__webac?.director?.phase); if (ph === 'running') break; await sleep(700); }
  await probe('go');
  await s.page.keyboard.down('KeyW');
  await sleep(4000);
  await probe('early-lap');
  await shot(s.page, `qa/reviewers/hud-timing/iter${iter}-early.png`);
  // gentle steering wiggle to stay roughly on track
  for (const k of ['KeyA', 'KeyD']) { await s.page.keyboard.down(k); await sleep(500); await s.page.keyboard.up(k); await sleep(900); }
  await probe('driving');
  await shot(s.page, `qa/reviewers/hud-timing/iter${iter}-driving.png`);
  await s.page.keyboard.up('KeyW');
  // --- seeded display-channel verification (labelled): best lap + elapsed => delta must show
  await s.page.evaluate(() => {
    const g = window.__webac, d = g.director, e = d.entries[g.playerIndex];
    e.bestLapMs = 60000; e.lastLapMs = 61500;
    if (e.lapStartMs === null) e.lapStartMs = Math.max(0, d.raceTimeMs - 20000);
    e.completedLaps = Math.max(1, e.completedLaps);
  });
  await sleep(1200);
  await probe('seeded-delta');
  await shot(s.page, `qa/reviewers/hud-timing/iter${iter}-delta.png`);
  // flags: yellow sector, blue, chequered via director fields the HUD should read
  for (const [name, fn] of [
    ['yellow', () => { const g = window.__webac, d = g.director;
       const rival = d.entries.find((e, i) => i !== g.playerIndex);
       window.__flagSeed = setInterval(() => { rival.stoppedSec = 5; }, 100); }],
    ['blue', () => { const g = window.__webac, d = g.director;
       clearInterval(window.__flagSeed);
       d.entries.forEach(e => { e.stoppedSec = 0; });
       const me = d.entries[g.playerIndex], lapper = d.entries.find((e, i) => i !== g.playerIndex);
       window.__flagSeed = setInterval(() => {
         lapper.totalProgress = me.totalProgress + 1.0;
         lapper.progress = ((me.progress - 0.01) % 1 + 1) % 1;
       }, 50); }],
    ['chequered', () => { const g = window.__webac, d = g.director;
       clearInterval(window.__flagSeed);
       d._leaderFinishMs = d.raceTimeMs; }],
  ]) {
    await s.page.evaluate(fn);
    await sleep(900);
    await probe('flag-' + name);
    await shot(s.page, `qa/reviewers/hud-timing/iter${iter}-flag-${name}.png`);
  }
  console.log('errors', s.errors.length ? s.errors.slice(0, 10) : 'none');
} finally { await s.close(); }
console.log('closed');
