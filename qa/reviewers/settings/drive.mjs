// Reviewer 5 settings drive: launch -> Settings (real click) -> every tab shot,
// toggle assists/audio/fov/bindings, reload, verify localStorage persistence.
// Usage: node qa/reviewers/settings/drive.mjs <iter>
import { launchGame, clickText, shot, sleep, gameState } from '../harness.mjs';

const iter = process.argv[2] ?? '1';
const dir = 'qa/reviewers/settings';
const s = await launchGame();
const page = s.page;
const log = (...a) => console.log('[settings]', ...a);

async function dump(tag) {
  const d = await page.evaluate(() => ({
    ls: localStorage.getItem('webac.settings.v1'),
    settings: window.__webac?.settings ? JSON.parse(JSON.stringify(window.__webac.settings)) : null,
    visibleText: [...document.querySelectorAll('.ac-set-panel:not([hidden])')]
      .map((p) => p.innerText.replace(/\n+/g, ' | ').slice(0, 900)),
    subTabs: [...document.querySelectorAll('.ac-set-subtab')].map((b) => b.textContent.trim()),
  }));
  log(tag, JSON.stringify(d, null, 1));
  return d;
}
async function clickSel(sel, text) {
  const ok = await page.evaluate((sel, text) => {
    const els = [...document.querySelectorAll(sel)];
    const hit = els.find((e) => e.textContent.trim().toLowerCase().includes(text.toLowerCase()));
    if (hit) { hit.scrollIntoView({ block: 'center' }); hit.click(); return hit.textContent.trim().slice(0, 60); }
    return null;
  }, sel, text);
  log('click', sel, text, '->', ok);
  await sleep(450);
  return ok;
}
async function openSettings() {
  // real click from menu
  let hit = await clickText(page, 'Settings');
  if (!hit) hit = await clickText(page, 'Options');
  log('menu click Settings/Options ->', hit);
  await sleep(900);
  const open = await page.evaluate(() => !!document.querySelector('.ac-set'));
  log('settings open?', open);
  return open;
}

try {
  log('booted', s.booted, 'state', JSON.stringify(await gameState(page)));
  await shot(page, `${dir}/iter${iter}-menu.png`);
  await openSettings();
  await shot(page, `${dir}/iter${iter}-video-display.png`);
  await dump('initial-video');

  await clickSel('.ac-set-toptabs button', 'View');
  await shot(page, `${dir}/iter${iter}-video-view.png`);
  // FOV slider: real mouse click at ~25% of track
  const fovBox = await page.evaluate(() => {
    const i = document.querySelector('input[aria-label="Field of view"]');
    if (!i) return null; const r = i.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, val: i.value };
  });
  log('fov slider', fovBox);
  if (fovBox) { await page.mouse.click(fovBox.x + fovBox.w * 0.25, fovBox.y + fovBox.h / 2); await sleep(400); }
  await shot(page, `${dir}/iter${iter}-video-view-fovchanged.png`);

  await clickSel('.ac-set-subtab', 'Audio');
  await shot(page, `${dir}/iter${iter}-audio.png`);
  const volBox = await page.evaluate(() => {
    const i = document.querySelector('input[aria-label="Master volume"]');
    if (!i) return null; const r = i.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, val: i.value };
  });
  if (volBox) { await page.mouse.click(volBox.x + volBox.w * 0.3, volBox.y + volBox.h / 2); await sleep(400); }

  await clickSel('.ac-set-subtab', 'Controls');
  await shot(page, `${dir}/iter${iter}-controls.png`);
  await dump('controls');
  // try clicking the inert-looking tabs + disabled methods (record result)
  for (const t of ['Shifters', 'Secondary', 'Advanced']) {
    const r = await page.evaluate((t) => {
      const els = [...document.querySelectorAll('.ac-set *')].filter((e) => e.children.length === 0 && e.textContent.trim() === t);
      if (!els.length) return 'not-found';
      els[0].click(); return els[0].tagName + '.' + els[0].className;
    }, t);
    log('controls tab click', t, r); await sleep(300);
  }
  await shot(page, `${dir}/iter${iter}-controls-aftertabclicks.png`);
  // rebind Throttle to ArrowUp (real key press while listening)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.ac-set-key')][0]; b?.click();
  });
  await sleep(300);
  await shot(page, `${dir}/iter${iter}-controls-listening.png`);
  await page.keyboard.press('ArrowUp');
  await sleep(400);
  await dump('after-rebind-throttle-arrowup');

  await clickSel('.ac-set-subtab', 'Realism');
  await shot(page, `${dir}/iter${iter}-assists.png`);
  await dump('assists-initial');
  await clickSel('.ac-set-presets button', 'Pro');
  await shot(page, `${dir}/iter${iter}-assists-pro.png`);
  await dump('assists-pro');
  await clickSel('.ac-set-presets button', 'Gamer');
  await shot(page, `${dir}/iter${iter}-assists-gamer.png`);
  // manual toggle ABS off -> should go Custom
  await page.evaluate(() => document.querySelector('button[aria-label="ABS"]')?.click());
  await sleep(400);
  await shot(page, `${dir}/iter${iter}-assists-custom.png`);
  const before = await dump('before-reload');

  await clickSel('.ac-set-subtab', 'General');
  await shot(page, `${dir}/iter${iter}-general.png`);

  // --- persistence: reload same context, reopen, compare ---
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => {});
  await sleep(1500);
  await openSettings();
  await clickSel('.ac-set-subtab', 'Realism');
  await shot(page, `${dir}/iter${iter}-assists-after-reload.png`);
  const after = await dump('after-reload');
  log('PERSIST ls equal?', before.ls === after.ls);
  log('PERSIST settings equal?', JSON.stringify(before.settings) === JSON.stringify(after.settings));
  // Esc back to menu
  await page.keyboard.press('Escape');
  await sleep(700);
  await shot(page, `${dir}/iter${iter}-back-to-menu.png`);
  log('settings closed after Esc?', await page.evaluate(() => !document.querySelector('.ac-set')));
  log('errors', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
log('closed');
