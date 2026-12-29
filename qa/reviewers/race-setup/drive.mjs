// Reviewer 4/15 race-setup drive: menu -> Quick Race -> change options -> Go -> pause.
import { launchGame, shot, sleep, gameState } from '../harness.mjs';

const iter = process.argv[2] || '1';
const dir = 'qa/reviewers/race-setup';

async function realClickText(page, text) {
  const box = await page.evaluate((t) => {
    const els = [...document.querySelectorAll('button, [role="button"], a, .ac-btn, [data-action], [data-mode]')];
    const vis = els.filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    const hit = vis.find((e) => e.textContent.trim().toLowerCase() === t.toLowerCase())
      || vis.find((e) => e.textContent.trim().toLowerCase().includes(t.toLowerCase()));
    if (!hit) return null;
    hit.scrollIntoView({ block: 'center' });
    const r = hit.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: hit.textContent.trim().slice(0, 60) };
  }, text);
  if (!box) return null;
  await page.mouse.click(box.x, box.y);
  return box.label;
}

// Real mouse click on a range slider at fraction of its track.
async function clickSlider(page, role, frac) {
  const box = await page.evaluate((r) => {
    const el = document.querySelector(`[data-role="${r}"]`);
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const b = el.getBoundingClientRect();
    return { x: b.x, y: b.y + b.height / 2, w: b.width, value: el.value, min: el.min, max: el.max };
  }, role);
  if (!box) return null;
  await page.mouse.click(box.x + box.w * frac, box.y);
  await sleep(250);
  return box;
}

async function setSelect(page, role, value) {
  const ok = await page.evaluate((r, v) => {
    const el = document.querySelector(`[data-role="${r}"]`);
    if (!el) return false;
    el.scrollIntoView({ block: 'center' }); el.focus();
    return [...el.options].some((o) => o.value === v);
  }, role, value);
  if (!ok) return false;
  // keyboard: Home then arrows to index — genuine input events
  const idx = await page.evaluate((r, v) => {
    const el = document.querySelector(`[data-role="${r}"]`);
    return [...el.options].findIndex((o) => o.value === v);
  }, role, value);
  await page.keyboard.press('Home');
  for (let i = 0; i < idx; i++) await page.keyboard.press('ArrowDown');
  await sleep(250);
  return true;
}

async function safeShot(page, path) {
  for (let i = 0; i < 3; i++) {
    try { await shot(page, path); console.log('shot', path); return; }
    catch (e) { console.log('shot retry', path, e.message.slice(0, 60)); await sleep(2000); }
  }
  console.log('shot FAILED', path);
}
const s = await launchGame();
try {
  console.log('booted', s.booted);
  await safeShot(s.page, `${dir}/iter${iter}-menu.png`);
  console.log('click Quick Race ->', await realClickText(s.page, 'Quick Race'));
  await sleep(1200);
  const inventory = await s.page.evaluate(() => {
    const setup = document.querySelector('.sel-setup');
    return {
      setupText: setup ? setup.innerText.replace(/\n+/g, ' | ') : null,
      controls: [...document.querySelectorAll('.sel-setup input, .sel-setup select, .sel-setup button')]
        .map((e) => `${e.tagName.toLowerCase()}[${e.dataset.role || e.dataset.mode || e.dataset.assist || e.textContent.trim().slice(0, 20)}]`),
      go: (() => { const g = document.querySelector('.sel-go'); if (!g) return null;
        const r = g.getBoundingClientRect(); const cs = getComputedStyle(g);
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
                 bg: cs.backgroundColor, color: cs.color, text: g.textContent.trim() }; })(),
    };
  });
  console.log('SETUP', JSON.stringify(inventory, null, 1));

  // Change options with real input: opponents ~60% of slider, laps low,
  // time late afternoon, weather Heavy Clouds, plus new rows if present.
  console.log('opp slider', await clickSlider(s.page, 'opp', 0.6));
  console.log('laps slider', await clickSlider(s.page, 'laps', 0.08));
  console.log('time slider', await clickSlider(s.page, 'time', 0.85));
  console.log('ai-strength slider', await clickSlider(s.page, 'ai-strength', 0.75));
  console.log('ai-aggression slider', await clickSlider(s.page, 'ai-aggression', 0.3));
  console.log('ai-variation slider', await clickSlider(s.page, 'ai-variation', 0.4));
  console.log('air-temp slider', await clickSlider(s.page, 'air-temp', 0.7));
  console.log('weather select', await setSelect(s.page, 'weather', 'heavyClouds'));
  console.log('grip select', await setSelect(s.page, 'grip', 'dusty'));
  console.log('grid select', await setSelect(s.page, 'grid-type', 'sameClass'));
  console.log('grid back', await setSelect(s.page, 'grid-type', 'sameCar'));
  console.log('ai-aggression-variation slider', await clickSlider(s.page, 'ai-aggression-variation', 0.5));
  console.log('wind slider', await clickSlider(s.page, 'wind', 0.4));
  console.log('jump-start select', await setSelect(s.page, 'jump-start', 'time5'));
  // Penalties toggle off -> on (ends ON = casual in race)
  console.log('penalties off ->', await realClickText(s.page, 'Penalties'));
  await sleep(200);
  console.log('penalties on ->', await realClickText(s.page, 'Penalties'));
  // Weekend mode: quali-minutes row appears; set it, shoot, back to Race
  console.log('click Weekend ->', await realClickText(s.page, 'Weekend'));
  await sleep(400);
  console.log('quali slider', await clickSlider(s.page, 'quali-minutes', 0.25));
  await safeShot(s.page, `${dir}/iter${iter}-weekend.png`);
  console.log('click Race ->', await realClickText(s.page, 'Race'));
  await sleep(400);
  const labels = await s.page.evaluate(() =>
    [...document.querySelectorAll('.sel-setup .sel-field-label, .sel-summary')]
      .map((e) => e.textContent.trim()));
  console.log('LABELS', JSON.stringify(labels));
  await safeShot(s.page, `${dir}/iter${iter}.png`);

  console.log('click Go ->', await realClickText(s.page, 'Go!'));
  await sleep(6000);
  console.log('STATE', JSON.stringify(await gameState(s.page)));
  const env = await s.page.evaluate(() => {
    const g = window.__webac; const e = g?.environment;
    return {
      config: g?.config ?? null,
      env: e ? { clockHour: e.clockHour, weatherPreset: e.weatherPreset, weather: e.weather,
                 gripPreset: e.gripPreset, gripPercent: e.gripPercent, ambientC: e.ambientC, windMs: e.windMs, windDirDeg: e.windDirDeg } : null,
      entries: (g?.entries || []).map((x) => ({ name: x.name, skill: +x.skill?.toFixed(3),
        aggression: x.ai ? +x.ai.aggression?.toFixed(3) : null })),
      directorPenalties: g?.director?.penaltiesMode ?? null, startRule: g?.director?.startRule ?? null, playerGridPosition: g?.config?.gridPosition ?? null,
      qualiMs: g?.director?.qualiMs ?? null,
      entryCarIds: (g?.entries || []).map((x) => x.carId),
      lastConfig: g?.settings?.lastConfig ?? null,
    };
  });
  console.log('ENV', JSON.stringify(env, null, 1));
  await safeShot(s.page, `${dir}/iter${iter}-race.png`);

  // Pause layout
  await s.page.keyboard.press('Escape');
  await sleep(900);
  const pause = await s.page.evaluate(() => {
    const p = document.querySelector('.ac-pause');
    return p ? { text: p.innerText.replace(/\n+/g, ' | '),
      buttons: [...p.querySelectorAll('button')].map((b) => b.textContent.trim()) } : null;
  });
  console.log('PAUSE', JSON.stringify(pause));
  await safeShot(s.page, `${dir}/iter${iter}-pause.png`);
  console.log('resume ->', await realClickText(s.page, 'Resume'));
  await sleep(600);
  console.log('STATE2', JSON.stringify(await gameState(s.page)));
  console.log('errors', s.errors.length ? s.errors.slice(0, 10) : 'none');
} finally { await s.close(); }
console.log('closed');
