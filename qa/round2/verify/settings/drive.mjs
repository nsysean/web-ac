// Round2 T2-A1 settings verification: real mouse clicks menu -> Settings,
// screenshot every tab/sub-tab, persistence round-trip across reload.
import { launchGame, shot, sleep, gameState } from '../../../reviewers/harness.mjs';
const dir = 'qa/round2/verify/settings';
const s = await launchGame();
const page = s.page;
const log = (...a) => console.log('[settings-r2]', ...a);
const results = { clicks: [], panels: {}, errorsAtStart: null, shotFails: [] };
// Settings screen is opaque (own gradient, inset:0); menu WebGL loop behind it
// pegs SwiftShader and Page.captureScreenshot timed out at 180s on run 1.
// Freeze renderer + hide canvas: zero visual change to settings shots.
async function freeze() {
  const r = await page.evaluate(() => {
    let stopped = false;
    try { window.__webac?.renderer?.setAnimationLoop?.(null); stopped = true; } catch {}
    document.querySelectorAll('canvas').forEach((c) => { c.style.display = 'none'; });
    return stopped;
  }).catch(() => false);
  log('freeze renderer loop ->', r); await sleep(300);
}
async function safeShot(name) {
  const t0 = Date.now();
  try { await shot(page, `${dir}/${name}`); log('shot', name, `${Date.now()-t0}ms`); }
  catch (e) { log('SHOT FAIL', name, String(e).slice(0,160)); results.shotFails.push(name); }
}

async function realClick(sel, text) {
  const box = await page.evaluate((sel, text) => {
    const els = [...document.querySelectorAll(sel)].sort((a,b)=>{const ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();return ra.width*ra.height-rb.width*rb.height;});
    const hit = text == null ? els[0]
      : els.find((e) => {
          if (!e.textContent.trim().toLowerCase().includes(text.toLowerCase())) return false;
          const r0 = e.getBoundingClientRect();
          if (!r0.width || r0.bottom < 0 || r0.top > innerHeight) return false;
          const top = document.elementFromPoint(r0.x + r0.width / 2, r0.y + r0.height / 2);
          return top && (top === e || e.contains(top) || top.contains(e));
        });
    if (!hit) return null;
    hit.scrollIntoView({ block: 'center' });
    const r = hit.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
             label: hit.textContent.trim().slice(0, 60) };
  }, sel, text);
  if (!box) { log('CLICK MISS', sel, text); results.clicks.push([sel, text, null]); return null; }
  await page.mouse.click(box.x, box.y);
  await sleep(500);
  log('click', sel, text, '->', box.label, `@${Math.round(box.x)},${Math.round(box.y)}`);
  results.clicks.push([sel, text, box.label]);
  return box;
}

async function panelInfo(tag) {
  const info = await page.evaluate(() => {
    const vis = [...document.querySelectorAll('.ac-set-panel:not([hidden])')];
    const p = vis[0];
    const r = p ? p.getBoundingClientRect() : null;
    // elements overflowing viewport horizontally
    const overflow = [...document.querySelectorAll('.ac-set *')]
      .filter((e) => { const b = e.getBoundingClientRect();
        return b.width > 0 && (b.right > innerWidth + 2 || b.left < -2); })
      .slice(0, 8).map((e) => `${e.className}:${Math.round(e.getBoundingClientRect().left)}..${Math.round(e.getBoundingClientRect().right)}`);
    return {
      open: !!document.querySelector('.ac-set'),
      visiblePanels: vis.length,
      panel: r && [r.x, r.y, r.width, r.height].map(Math.round),
      panelPct: r && [r.x / innerWidth * 100, (r.x + r.width) / innerWidth * 100].map((v) => +v.toFixed(1)),
      scroll: p && { sh: p.scrollHeight, ch: p.clientHeight, sw: p.scrollWidth, cw: p.clientWidth },
      rows: p ? p.querySelectorAll('.ac-set-row').length : 0,
      inputs: p ? p.querySelectorAll('input,select,button').length : 0,
      text: p ? p.innerText.replace(/\n+/g, ' | ').slice(0, 1500) : '',
      overflow,
      subTabs: [...document.querySelectorAll('.ac-set-subtab')].map((b) =>
        b.textContent.trim() + (b.classList.contains('sel') || b.getAttribute('aria-pressed') === 'true' ? '*' : '')),
    };
  });
  results.panels[tag] = info;
  log(tag, JSON.stringify(info));
  return info;
}

async function sliderClick(label, frac) {
  const box = await page.evaluate((label) => {
    const i = document.querySelector(`input[aria-label="${label}"]`);
    if (!i) return null; i.scrollIntoView({ block: 'center' });
    const r = i.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, val: i.value };
  }, label);
  log('slider before', label, box);
  if (box) { await page.mouse.click(box.x + box.w * frac, box.y + box.h / 2); await sleep(450); }
  const after = await page.evaluate((label) =>
    document.querySelector(`input[aria-label="${label}"]`)?.value, label);
  log('slider after', label, after);
  return { before: box?.val, after };
}

async function openSettings(tag) {
  const dump = await page.evaluate(() =>
    [...document.querySelectorAll('button, [role="button"], a, .ac-btn, [data-action]')]
      .filter((e) => e.getClientRects().length)
      .map((e) => { const r = e.getBoundingClientRect();
        return `${e.textContent.trim().slice(0, 40)}@${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}x${Math.round(r.height)}`; })
      .slice(0, 40));
  log(tag, 'menu clickables', JSON.stringify(dump));
  for (let attempt = 1; attempt <= 4; attempt++) {
    if (await page.evaluate(() => !!document.querySelector('.ac-set'))) return true;
    let hit = await realClick('button, [role="button"], a, .ac-btn, [data-action]', 'Settings');
    if (!hit) hit = await realClick('button, [role="button"], a, .ac-btn, [data-action]', 'Options');
    const open = await page.waitForFunction(
      () => !!document.querySelector('.ac-set'), { timeout: 4000 }).then(() => true).catch(() => false);
    log(tag, 'attempt', attempt, 'settings open?', open);
    if (open) return true;
    // CM-style home: enter Main Menu tile first, then Settings appears
    await realClick('button, [role="button"], a, .ac-btn, [data-action], div', 'Main Menu');
    await sleep(900);
    await safeShot(`00b-menu-attempt${attempt}.png`);
  }
  return page.evaluate(() => !!document.querySelector('.ac-set'));
}

try {
  log('booted', s.booted, JSON.stringify(await gameState(page)));
  // fresh defaults
  await page.evaluate(() => localStorage.removeItem('webac.settings.v1'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => {});
  await sleep(1500);
  await shot(page, `${dir}/00-menu.png`);
  results.errorsAtStart = [...s.errors];

  if (!await openSettings('first')) throw new Error('Settings did not open via real click');
  await freeze();
  await safeShot('01-video-display.png'); await panelInfo('video-display');
  for (const t of ['Effects', 'View', 'Reflections']) {
    await realClick('.ac-set-toptabs button', t);
    await safeShot(`02-video-${t.toLowerCase()}.png`); await panelInfo(`video-${t.toLowerCase()}`);
  }
  await realClick('.ac-set-toptabs button', 'Display');
  await realClick('.ac-set-subtab', 'Audio');
  await safeShot('03-audio.png'); await panelInfo('audio');

  await realClick('.ac-set-subtab', 'Controls');
  await safeShot('04-controls-main.png'); await panelInfo('controls-main');
  for (const t of ['Shifters', 'Secondary', 'Advanced']) {
    await realClick('.ac-set-pillrow button', t);
    await safeShot(`05-controls-${t.toLowerCase()}.png`); await panelInfo(`controls-${t.toLowerCase()}`);
  }

  await realClick('.ac-set-subtab', 'Profile');
  await safeShot('06-profile.png'); await panelInfo('profile');

  await realClick('.ac-set-subtab', 'Realism');
  await safeShot('07-assists-realism.png'); await panelInfo('assists');

  await realClick('.ac-set-subtab', 'General');
  await safeShot('08-general.png'); await panelInfo('general');

  // ---- persistence round-trip: change FOV, master volume, profile name, ABS
  await realClick('.ac-set-subtab', 'Video');
  await realClick('.ac-set-toptabs button', 'View');
  const fov = await sliderClick('Field of view', 0.25);
  await realClick('.ac-set-subtab', 'Audio');
  const vol = await sliderClick('Master volume', 0.3);
  await realClick('.ac-set-subtab', 'Profile');
  const nameBox = await page.evaluate(() => {
    const i = document.querySelector('input[aria-label="Driver name"]');
    if (!i) return null; const r = i.getBoundingClientRect();
    return { x: r.x + 20, y: r.y + r.height / 2, val: i.value };
  });
  log('profile name input', nameBox);
  if (nameBox) {
    await page.mouse.click(nameBox.x, nameBox.y);
    await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
    await page.keyboard.type('CosmicR2'); await page.keyboard.press('Tab'); await sleep(400);
  }
  await realClick('.ac-set-subtab', 'Realism');
  const abs = await sliderClick('ABS', 0.02);
  await safeShot('09-assists-changed.png');
  const before = await page.evaluate(() => ({
    ls: localStorage.getItem('webac.settings.v1'),
    settings: window.__webac?.settings ? JSON.parse(JSON.stringify(window.__webac.settings)) : null,
  }));
  log('BEFORE reload fov/vol/abs/profile',
    before.settings?.fov, before.settings?.volume,
    JSON.stringify(before.settings?.assists), JSON.stringify(before.settings?.profile));
  log('changes', JSON.stringify({ fov, vol, abs }));

  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => {});
  await sleep(1500);
  if (!await openSettings('after-reload')) throw new Error('Settings did not reopen after reload');
  await freeze();
  await realClick('.ac-set-toptabs button', 'View');
  await safeShot('10-video-view-after-reload.png');
  const uiAfter = await page.evaluate(() => ({
    fovInput: document.querySelector('input[aria-label="Field of view"]')?.value,
    ls: localStorage.getItem('webac.settings.v1'),
    settings: window.__webac?.settings ? JSON.parse(JSON.stringify(window.__webac.settings)) : null,
  }));
  await realClick('.ac-set-subtab', 'Profile');
  await safeShot('11-profile-after-reload.png');
  const profileUi = await page.evaluate(() =>
    document.querySelector('input[aria-label="Driver name"]')?.value);
  await realClick('.ac-set-subtab', 'Realism');
  await safeShot('12-assists-after-reload.png'); await panelInfo('assists-after-reload');
  await realClick('.ac-set-subtab', 'Audio');
  await safeShot('13-audio-after-reload.png');
  const volUi = await page.evaluate(() =>
    document.querySelector('input[aria-label="Master volume"]')?.value);

  const persist = {
    lsEqual: before.ls === uiAfter.ls,
    settingsEqual: JSON.stringify(before.settings) === JSON.stringify(uiAfter.settings),
    fov: { changedTo: fov.after, settingsAfter: uiAfter.settings?.fov, uiAfter: uiAfter.fovInput },
    volume: { changedTo: vol.after, settingsAfter: uiAfter.settings?.volume, uiAfter: volUi },
    profileName: { typed: 'CosmicR2', settingsAfter: uiAfter.settings?.profile, uiAfter: profileUi },
    assistsAfter: uiAfter.settings?.assists,
  };
  log('PERSIST', JSON.stringify(persist, null, 1));
  results.persist = persist;

  await page.keyboard.press('Escape'); await sleep(700);
  await safeShot('14-back-to-menu.png');
  log('settings closed after Esc?', await page.evaluate(() => !document.querySelector('.ac-set')));
  log('ERRORS', s.errors.length ? s.errors : 'none');
  log('WARNINGS', s.warnings.slice(0, 10));
  results.errors = s.errors; results.warnings = s.warnings.slice(0, 20);
  console.log('RESULTS_JSON ' + JSON.stringify(results));
} finally { await s.close(); }
log('closed, lock released');
