// Reviewer 5 settings drive v2: fresh defaults -> Settings (real click) ->
// every tab/panel shot, change FOV/volume/ABS/profile/bindings, reload,
// verify localStorage persistence + Esc back. Usage: node drive2.mjs <iter>
import { launchGame, clickText, shot, sleep, gameState } from '../harness.mjs';
const iter = process.argv[2] ?? '2';
const dir = 'qa/reviewers/settings';
const s = await launchGame();
const page = s.page;
const log = (...a) => console.log('[settings]', ...a);
async function dump(tag) {
  const d = await page.evaluate(() => ({
    ls: localStorage.getItem('webac.settings.v1'),
    settings: window.__webac?.settings ? JSON.parse(JSON.stringify(window.__webac.settings)) : null,
    visibleText: [...document.querySelectorAll('.ac-set-panel:not([hidden])')]
      .map((p) => p.innerText.replace(/\n+/g, ' | ').slice(0, 1100)),
    subTabs: [...document.querySelectorAll('.ac-set-subtab')].map((b) => b.textContent.trim()),
    geom: (() => { const r = (sel) => { const e = document.querySelector(sel); if (!e) return null;
      const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v)); };
      return { panel: r('.ac-set-panel:not([hidden])'), tile: r('.ac-set-tile.sel'),
        sub: r('.ac-set-sub'), title: r('.ac-set-opts h1'), vw: innerWidth, vh: innerHeight }; })(),
  }));
  log(tag, JSON.stringify(d, null, 1)); return d;
}
async function clickSel(sel, text) {
  const ok = await page.evaluate((sel, text) => {
    const hit = [...document.querySelectorAll(sel)]
      .find((e) => e.textContent.trim().toLowerCase().includes(text.toLowerCase()));
    if (hit) { hit.scrollIntoView({ block: 'center' }); hit.click(); return hit.textContent.trim().slice(0, 60); }
    return null;
  }, sel, text);
  log('click', sel, text, '->', ok); await sleep(450); return ok;
}
async function sliderClick(label, frac) {
  const box = await page.evaluate((label) => {
    const i = document.querySelector(`input[aria-label="${label}"]`);
    if (!i) return null; i.scrollIntoView({ block: 'center' });
    const r = i.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, val: i.value, min: i.min, max: i.max };
  }, label);
  log('slider', label, box);
  if (box) { await page.mouse.click(box.x + box.w * frac, box.y + box.h / 2); await sleep(400); }
  return box;
}
async function openSettings() {
  let hit = await clickText(page, 'Settings');
  if (!hit) hit = await clickText(page, 'Options');
  log('menu click Settings/Options ->', hit); await sleep(900);
  const open = await page.evaluate(() => !!document.querySelector('.ac-set'));
  log('settings open?', open); return open;
}
try {
  log('booted', s.booted, 'state', JSON.stringify(await gameState(page)));
  await page.evaluate(() => localStorage.removeItem('webac.settings.v1'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => {});
  await sleep(1500);
  await shot(page, `${dir}/iter${iter}-menu.png`);
  await openSettings();
  await shot(page, `${dir}/iter${iter}-video-display.png`);
  const fresh = await dump('fresh-defaults-video');
  log('DEFAULT fov/volume/music/assists', fresh.settings?.fov, fresh.settings?.volume,
    fresh.settings?.musicVolume, JSON.stringify(fresh.settings?.assists));
  for (const t of ['Effects', 'Reflections']) {
    await clickSel('.ac-set-toptabs button', t);
    await shot(page, `${dir}/iter${iter}-video-${t.toLowerCase()}.png`);
  }
  await clickSel('.ac-set-toptabs button', 'View');
  await shot(page, `${dir}/iter${iter}-video-view.png`);
  await sliderClick('Field of view', 0.25);
  await shot(page, `${dir}/iter${iter}-video-view-fovchanged.png`);
  await clickSel('.ac-set-subtab', 'Audio');
  await shot(page, `${dir}/iter${iter}-audio.png`);
  await sliderClick('Master volume', 0.3);
  await sliderClick('Engine', 0.6);
  await clickSel('.ac-set-subtab', 'Controls');
  await shot(page, `${dir}/iter${iter}-controls.png`);
  await dump('controls');
  for (const t of ['Shifters', 'Secondary', 'Advanced']) {
    await clickSel('.ac-set-pillrow button, .ac-set-pillrow span', t);
    await shot(page, `${dir}/iter${iter}-controls-${t.toLowerCase()}.png`);
  }
  await clickSel('.ac-set-pillrow button, .ac-set-pillrow span', 'Main Controls');
  await page.evaluate(() => document.querySelectorAll('.ac-set-key')[0]?.click());
  await sleep(300);
  await shot(page, `${dir}/iter${iter}-controls-listening.png`);
  await page.keyboard.press('ArrowUp'); await sleep(400);
  await dump('after-rebind-throttle-arrowup');
  await clickSel('.ac-set-subtab', 'Profile');
  await shot(page, `${dir}/iter${iter}-profile.png`);
  const nameBox = await page.evaluate(() => {
    const i = document.querySelector('input[aria-label="Driver name"]');
    if (!i) return null; const r = i.getBoundingClientRect();
    return { x: r.x + 20, y: r.y + r.height / 2 };
  });
  log('profile name input', nameBox);
  if (nameBox) { await page.mouse.click(nameBox.x, nameBox.y); await page.keyboard.type('Cosmic'); await sleep(300); }
  await clickSel('.ac-set-subtab', 'Realism');
  await shot(page, `${dir}/iter${iter}-assists.png`);
  await dump('assists-initial');
  await clickSel('.ac-set-presets button', 'Pro');
  await shot(page, `${dir}/iter${iter}-assists-pro.png`);
  await dump('assists-pro');
  await clickSel('.ac-set-presets button', 'Gamer');
  await shot(page, `${dir}/iter${iter}-assists-gamer.png`);
  const absSlider = await sliderClick('ABS', 0.02);
  if (!absSlider) await page.evaluate(() => document.querySelector('button[aria-label="ABS"]')?.click());
  await sleep(400);
  await shot(page, `${dir}/iter${iter}-assists-custom.png`);
  log('preset after manual ABS change', await page.evaluate(() =>
    [...document.querySelectorAll('.ac-set-presets button')]
      .filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent.trim())));
  await clickSel('.ac-set-subtab', 'General');
  await shot(page, `${dir}/iter${iter}-general.png`);
  const before = await dump('before-reload');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => {});
  await sleep(1500);
  await openSettings();
  await clickSel('.ac-set-subtab', 'Realism');
  await shot(page, `${dir}/iter${iter}-assists-after-reload.png`);
  const after = await dump('after-reload');
  log('PERSIST ls equal?', before.ls === after.ls);
  log('PERSIST settings equal?', JSON.stringify(before.settings) === JSON.stringify(after.settings));
  log('PERSIST profile/fov/throttle', JSON.stringify(after.settings?.profile),
    after.settings?.fov, after.settings?.bindings?.throttle);
  await page.keyboard.press('Escape'); await sleep(700);
  await shot(page, `${dir}/iter${iter}-back-to-menu.png`);
  log('settings closed after Esc?', await page.evaluate(() => !document.querySelector('.ac-set')));
  log('errors', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
log('closed');
