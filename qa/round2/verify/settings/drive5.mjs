// Round2 T2-A1 lean re-verify after CSS specificity fix: 6 tab shots +
// sub-tab panel text + persistence round-trip. Animations killed and
// non-settings layers hidden before capture (settings is opaque; menu
// compositing + RAM contention timed out captureScreenshot at 180s).
import { launchGame, sleep } from '../../../reviewers/harness.mjs';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
const dir = 'qa/round2/verify/settings';
const s = await launchGame();
const page = s.page;
const log = (...a) => console.log('[settings-r2e]', ...a);

async function shot2(name) {
  const abs = resolve(process.cwd(), dir, name);
  await mkdir(dirname(abs), { recursive: true });
  const t0 = Date.now();
  try {
    await page.screenshot({ path: abs, optimizeForSpeed: true });
    log('shot', name, `${Date.now() - t0}ms`);
  } catch (e) { log('SHOT FAIL', name, String(e).slice(0, 140)); }
}
async function realClick(sel, text) {
  const box = await page.evaluate((sel, text) => {
    const els = [...document.querySelectorAll(sel)].sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return ra.width * ra.height - rb.width * rb.height;
    });
    const hit = els.find((e) => {
      if (!e.textContent.trim().toLowerCase().includes(text.toLowerCase())) return false;
      const r = e.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > innerHeight) return false;
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return top && (top === e || e.contains(top) || top.contains(e));
    });
    if (!hit) return null;
    hit.scrollIntoView({ block: 'center' });
    const r = hit.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: hit.textContent.trim().slice(0, 50) };
  }, sel, text).catch((e) => { log('click eval fail', text, String(e).slice(0, 100)); return null; });
  if (!box) { log('CLICK MISS', sel, text); return null; }
  await page.mouse.click(box.x, box.y); await sleep(450);
  log('click', text, '->', box.label);
  return box;
}
async function panelText(tag) {
  const info = await page.evaluate(() => {
    const p = document.querySelector('.ac-set-panel:not([hidden])');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    const cs = (sel, prop) => { const e = p.querySelector(sel);
      return e ? getComputedStyle(e)[prop] : null; };
    return {
      panel: [r.x, r.y, r.width, r.height].map(Math.round),
      scrollH: p.scrollHeight, clientH: p.clientHeight,
      rows: p.querySelectorAll('.ac-set-row').length,
      selectBg: cs('.ac-set-select', 'backgroundColor'),
      checkBg: cs('.ac-set-check', 'backgroundColor'),
      sliderW: (() => { const e = p.querySelector('.ac-set-slider');
        return e ? Math.round(e.getBoundingClientRect().width) : null; })(),
      text: p.innerText.replace(/\n+/g, ' | ').slice(0, 1100),
    };
  }).catch((e) => ({ error: String(e).slice(0, 120) }));
  log(tag, JSON.stringify(info));
  return info;
}
async function freeze() {
  await page.evaluate(() => {
    try { window.__webac?.renderer?.setAnimationLoop?.(null); } catch {}
    document.querySelectorAll('canvas').forEach((c) => { c.style.display = 'none'; });
    const st = document.createElement('style');
    st.textContent = '*{animation:none!important;transition:none!important}';
    document.head.appendChild(st);
    document.querySelectorAll('#ui-root > *').forEach((e) => {
      if (!e.querySelector?.('.ac-set') && !e.classList.contains('ac-set')) e.style.display = 'none';
    });
  }).catch(() => {});
  await sleep(300);
}
async function openSettings(tag) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    if (await page.evaluate(() => !!document.querySelector('.ac-set')).catch(() => false)) return true;
    await realClick('button, [role="button"], a, .ac-btn, [data-action]', 'Settings');
    const open = await page.waitForFunction(
      () => !!document.querySelector('.ac-set'), { timeout: 4000 }).then(() => true).catch(() => false);
    log(tag, 'attempt', attempt, 'open?', open);
    if (open) return true;
    await realClick('button, [role="button"], a, .ac-btn, [data-action]', 'Main Menu');
    await sleep(800);
  }
  return false;
}
async function sliderClick(label, frac) {
  const box = await page.evaluate((label) => {
    const i = document.querySelector(`input[aria-label="${label}"]`);
    if (!i) return null; i.scrollIntoView({ block: 'center' });
    const r = i.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, val: i.value };
  }, label).catch(() => null);
  log('slider before', label, box);
  if (box) { await page.mouse.click(box.x + box.w * frac, box.y + box.h / 2); await sleep(400); }
  const after = await page.evaluate((label) =>
    document.querySelector(`input[aria-label="${label}"]`)?.value, label).catch(() => null);
  log('slider after', label, after);
  return { before: box?.val, after };
}

try {
  log('booted', s.booted);
  await page.evaluate(() => localStorage.removeItem('webac.settings.v1'));
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch((e)=>log('reload slow',String(e).slice(0,80)));
  await page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => {});
  await sleep(1200);
  if (!await openSettings('first')) throw new Error('settings did not open');
  // persistence: FOV + master volume + profile name + ABS
  await realClick('.ac-set-subtab', 'Video');
  await realClick('.ac-set-toptabs button', 'View');
  const fov = await sliderClick('Field of view', 0.25);
  await realClick('.ac-set-subtab', 'Audio');
  const vol = await sliderClick('Master volume', 0.3);
  await realClick('.ac-set-subtab', 'Profile');
  const nameBox = await page.evaluate(() => {
    const i = document.querySelector('input[aria-label="Driver name"]');
    if (!i) return null; const r = i.getBoundingClientRect();
    return { x: r.x + 20, y: r.y + r.height / 2 };
  }).catch(() => null);
  if (nameBox) {
    await page.mouse.click(nameBox.x, nameBox.y);
    await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
    await page.keyboard.type('CosmicR2'); await page.keyboard.press('Tab'); await sleep(400);
  }
  await realClick('.ac-set-subtab', 'Realism');
  const abs = await sliderClick('ABS', 0.02);
  const before = await page.evaluate(() => ({
    ls: localStorage.getItem('webac.settings.v1'),
    settings: window.__webac?.settings ? JSON.parse(JSON.stringify(window.__webac.settings)) : null,
  }));
  log('BEFORE-LS', before.ls);
  log('BEFORE', JSON.stringify({ fov, vol, abs,
    fovS: before.settings?.fov, volS: before.settings?.volume,
    assists: before.settings?.assists, profile: before.settings?.profile }));

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch((e)=>log('reload slow',String(e).slice(0,80)));
  await page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => {});
  await sleep(1200);
  if (!await openSettings('after-reload')) throw new Error('settings did not reopen');
  await freeze();
  await realClick('.ac-set-toptabs button', 'View');
  await shot2('26-video-view-after-reload.png');
  const after = await page.evaluate(() => ({
    fovInput: document.querySelector('input[aria-label="Field of view"]')?.value,
    ls: localStorage.getItem('webac.settings.v1'),
    settings: window.__webac?.settings ? JSON.parse(JSON.stringify(window.__webac.settings)) : null,
  }));
  await realClick('.ac-set-subtab', 'Profile');
  const profileUi = await page.evaluate(() =>
    document.querySelector('input[aria-label="Driver name"]')?.value).catch(() => null);
  await realClick('.ac-set-subtab', 'Audio');
  const volUi = await page.evaluate(() =>
    document.querySelector('input[aria-label="Master volume"]')?.value).catch(() => null);
  log('PERSIST', JSON.stringify({
    lsEqual: before.ls === after.ls,
    settingsEqual: JSON.stringify(before.settings) === JSON.stringify(after.settings),
    fov: { changedTo: fov.after, settingsAfter: after.settings?.fov, uiAfter: after.fovInput },
    volume: { changedTo: vol.after, settingsAfter: after.settings?.volume, uiAfter: volUi },
    profile: { typed: 'CosmicR2', settingsAfter: after.settings?.profile, uiAfter: profileUi },
    assistsAfter: after.settings?.assists,
  }, null, 1));
  // tab shots after persistence (wedge here cannot lose persist verdict)
  await realClick('.ac-set-subtab', 'Audio');
  await shot2('21-audio.png'); await panelText('audio');
  await realClick('.ac-set-subtab', 'Controls');
  await shot2('22-controls-main.png'); await panelText('controls-main');
  for (const t of ['Shifters', 'Secondary', 'Advanced']) {
    await realClick('.ac-set-pillrow button', t); await panelText(`controls-${t.toLowerCase()}`);
  }
  await realClick('.ac-set-subtab', 'Profile');
  await shot2('23-profile.png'); await panelText('profile');
  await realClick('.ac-set-subtab', 'Realism');
  await shot2('24-assists-realism.png'); await panelText('assists');
  await realClick('.ac-set-subtab', 'General');
  await shot2('25-general.png'); await panelText('general');
  await realClick('.ac-set-subtab', 'Video');
  for (const t of ['Effects', 'View', 'Reflections']) {
    await realClick('.ac-set-toptabs button', t); await panelText(`video-${t.toLowerCase()}`);
  }
  await page.keyboard.press('Escape'); await sleep(600);
  log('closed after Esc?', await page.evaluate(() => !document.querySelector('.ac-set')).catch(() => null));
  log('ERRORS', s.errors.length ? s.errors : 'none');
  log('WARNINGS', s.warnings.slice(0, 8));
} finally { await s.close(); }
log('closed, lock released');
