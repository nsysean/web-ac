// T2-A2 round2 race-setup verification: Quick Drive panel full scroll shots,
// change strength/variation/aggression(+var)/grid/penalties/grip/temp/wind
// with real input, Go!, verify config reaches race, grid shot, console errors.
import { launchGame, shot, sleep, gameState } from '../../../reviewers/harness.mjs';

const dir = 'qa/round2/verify/race-setup';
const out = { steps: [], errors: null };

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

async function clickSlider(page, role, frac) {
  const box = await page.evaluate((r) => {
    const el = document.querySelector(`[data-role="${r}"]`);
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const b = el.getBoundingClientRect();
    return { x: b.x, y: b.y + b.height / 2, w: b.width, before: el.value, min: el.min, max: el.max };
  }, role);
  if (!box) return { role, missing: true };
  await page.mouse.click(box.x + box.w * frac, box.y);
  await sleep(300);
  const after = await page.evaluate((r) => document.querySelector(`[data-role="${r}"]`)?.value, role);
  return { role, frac, before: box.before, after, min: box.min, max: box.max };
}

async function setSelect(page, role, value) {
  const info = await page.evaluate((r, v) => {
    const el = document.querySelector(`[data-role="${r}"]`);
    if (!el) return null;
    el.scrollIntoView({ block: 'center' }); el.focus();
    return { before: el.value, idx: [...el.options].findIndex((o) => o.value === v),
             options: [...el.options].map((o) => o.value) };
  }, role, value);
  if (!info || info.idx < 0) return { role, missing: true, info };
  await page.keyboard.press('Home');
  for (let i = 0; i < info.idx; i++) { await page.keyboard.press('ArrowDown'); await sleep(60); }
  await sleep(300);
  const after = await page.evaluate((r) => document.querySelector(`[data-role="${r}"]`)?.value, role);
  return { role, want: value, before: info.before, after, options: info.options };
}

async function visibleButtons(page) {
  return page.evaluate(() => [...document.querySelectorAll('button, [role="button"], a')]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean));
}

async function safeShot(page, path, clip = null) {
  if (clip) {
    try { await page.screenshot({ path, clip }); console.log('shot(clip)', path); return true; }
    catch (e) { console.log('shot FAILED(clip)', path, String(e.message).slice(0, 60)); return false; }
  }
  for (let i = 0; i < 1; i++) {
    try { await shot(page, path); console.log('shot', path); return true; }
    catch (e) { console.log('shot retry', path, String(e.message).slice(0, 80)); await sleep(2000); }
  }
  console.log('shot FAILED', path); return false;
}

async function panelState(page) {
  return page.evaluate(() => {
    const body = document.querySelector('.sel-setup-body');
    const setup = document.querySelector('.sel-setup');
    const labels = [...document.querySelectorAll('.sel-setup .sel-field-label')]
      .map((e) => e.textContent.trim());
    const controls = [...document.querySelectorAll('.sel-setup input, .sel-setup select')]
      .map((e) => ({ role: e.dataset.role, value: e.value, min: e.min, max: e.max }));
    const pen = document.querySelector('[data-penalties]');
    const go = document.querySelector('.sel-go');
    const r = setup?.getBoundingClientRect();
    return {
      panel: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
      scroll: body ? { scrollTop: Math.round(body.scrollTop), scrollHeight: body.scrollHeight, clientHeight: body.clientHeight } : null,
      labels, controls,
      penalties: pen ? { pressed: pen.getAttribute('aria-pressed'), cls: pen.className } : null,
      go: go ? { text: go.textContent.trim(), color: getComputedStyle(go).color, disabled: go.disabled } : null,
      summary: document.querySelector('[data-role="summary"]')?.textContent.trim() ?? null,
    };
  });
}

async function scrollPanel(page, frac) {
  return page.evaluate((f) => {
    const body = document.querySelector('.sel-setup-body');
    if (!body) return null;
    body.scrollTop = Math.round((body.scrollHeight - body.clientHeight) * f);
    return { scrollTop: Math.round(body.scrollTop), scrollHeight: body.scrollHeight, clientHeight: body.clientHeight };
  }, frac);
}

const s = await launchGame();
try {
  out.booted = s.booted;
  console.log('booted', s.booted);
  // T9 menu: start screen 2x2 -> Main Menu -> home -> Drive -> strip
  // (Quick Race preselected) -> GO -> select/Quick Drive setup.
  out.nav = [];
  out.nav.push(['buttons@start', await visibleButtons(s.page)]);
  out.nav.push(['Main Menu', await realClickText(s.page, 'Main Menu')]);
  await sleep(1200);
  out.nav.push(['buttons@home', await visibleButtons(s.page)]);
  out.nav.push(['Drive', await realClickText(s.page, 'Drive')]);
  await sleep(1200);
  out.nav.push(['buttons@drive', await visibleButtons(s.page)]);
  out.nav.push(['Quick Race strip', await realClickText(s.page, 'Quick Race')]);
  await sleep(600);
  out.nav.push(['GO', await realClickText(s.page, 'GO')]);
  await sleep(2000);
  console.log('NAV', JSON.stringify(out.nav, null, 1));
  const hasPanel = await s.page.evaluate(() => Boolean(document.querySelector('.sel-setup')));
  console.log('hasPanel', hasPanel);
  if (!hasPanel) {
    out.navFailButtons = await visibleButtons(s.page);
    console.log('NAVFAIL buttons', JSON.stringify(out.navFailButtons));
    await safeShot(s.page, `${dir}/01d-nav-fail.png`);
    out.errors = s.errors; out.warnings = s.warnings?.slice(0, 20);
    console.log('ERRORS', JSON.stringify(out.errors));
    console.log('RESULT_JSON', JSON.stringify(out));
    await s.close();
    console.log('closed early (nav fail), lock released');
    process.exit(0);
  }

  out.before = await panelState(s.page);
  console.log('BEFORE', JSON.stringify(out.before, null, 1));

  // Full panel: top / middle / bottom of the scrollable setup column.
  console.log('scroll0', await scrollPanel(s.page, 0)); await sleep(400);
  await safeShot(s.page, `${dir}/02b-setup-top-clip.png`, { x: 850, y: 0, width: 430, height: 720 });
  console.log('scrollMid', await scrollPanel(s.page, 0.5)); await sleep(400);
  await safeShot(s.page, `${dir}/03-setup-mid.png`, { x: 850, y: 0, width: 430, height: 720 });
  console.log('scrollBot', await scrollPanel(s.page, 1)); await sleep(400);
  await safeShot(s.page, `${dir}/04-setup-bottom.png`, { x: 850, y: 0, width: 430, height: 720 });
  await scrollPanel(s.page, 0); await sleep(300);

  // Distinctive non-default values, real mouse/keyboard input only.
  out.steps.push(await clickSlider(s.page, 'ai-strength', 0.75));            // ~95%
  out.steps.push(await clickSlider(s.page, 'ai-variation', 0.4));            // ~±6%
  out.steps.push(await clickSlider(s.page, 'ai-aggression', 0.3));           // ~30%
  out.steps.push(await clickSlider(s.page, 'ai-aggression-variation', 0.5));// ~±12/13%
  out.steps.push(await setSelect(s.page, 'grid-type', 'sameClass'));         // default sameCar
  // Penalties: default ON -> click OFF (distinctive in director)
  out.penaltiesClick = await realClickText(s.page, 'Penalties');
  await sleep(300);
  out.steps.push(await setSelect(s.page, 'grip', 'dusty'));                  // default fast
  out.steps.push(await clickSlider(s.page, 'air-temp', 0.7));                // ~28C
  out.steps.push(await clickSlider(s.page, 'wind', 0.8));                    // ~32 km/h
  out.steps.push(await setSelect(s.page, 'wind-dir', '45'));                 // NE, default SW 225
  console.log('STEPS', JSON.stringify(out.steps, null, 1));

  out.after = await panelState(s.page);
  console.log('AFTER', JSON.stringify(out.after, null, 1));
  console.log('scroll0b', await scrollPanel(s.page, 0)); await sleep(400);
  await safeShot(s.page, `${dir}/05-setup-changed-top.png`, { x: 850, y: 0, width: 430, height: 720 });
  console.log('scrollBotb', await scrollPanel(s.page, 1)); await sleep(400);
  await safeShot(s.page, `${dir}/06-setup-changed-bottom.png`, { x: 850, y: 0, width: 430, height: 720 });

  out.clickGo = await realClickText(s.page, 'Go!');
  console.log('click Go ->', out.clickGo);
  // Poll until race built (entries present) or timeout; shot grid early.
  let st = null;
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    st = await gameState(s.page);
    console.log('poll', i, JSON.stringify({ state: st.state, phase: st.phase, entries: st.entries }));
    if (st.entries && st.entries > 1 && st.state && !/load|menu|select/i.test(st.state)) break;
  }
  out.stateAfterGo = st;
  await safeShot(s.page, `${dir}/07-grid.png`);

  out.race = await s.page.evaluate(() => {
    const g = window.__webac; const e = g?.environment;
    const entries = g?.entries || [];
    const ai = entries.filter((x) => x.ai || x.skill != null);
    return {
      state: g?.state ?? null, phase: g?.director?.phase ?? null,
      config: g?.config ?? null,
      env: e ? { clockHour: e.clockHour, weatherPreset: e.weatherPreset, weather: e.weather,
                 gripPreset: e.gripPreset, gripPercent: e.gripPercent, ambientC: e.ambientC,
                 windMs: e.windMs, windDirDeg: e.windDirDeg } : null,
      entryCount: entries.length,
      entryCarIds: entries.map((x) => x.carId),
      entries: entries.map((x) => ({ name: x.name, carId: x.carId,
        skill: x.skill != null ? +x.skill.toFixed(3) : null,
        aggression: x.ai ? +x.ai.aggression?.toFixed(3) : null, isPlayer: !!x.isPlayer })),
      skillRange: ai.length ? [Math.min(...ai.map((x) => x.skill)), Math.max(...ai.map((x) => x.skill))] : null,
      aggressionRange: ai.filter((x) => x.ai).length
        ? [Math.min(...ai.filter((x) => x.ai).map((x) => x.ai.aggression)),
           Math.max(...ai.filter((x) => x.ai).map((x) => x.ai.aggression))] : null,
      directorPenalties: g?.director?.penaltiesMode ?? g?.director?.penalties ?? null,
      startRule: g?.director?.startRule ?? null,
      lastConfig: g?.settings?.lastConfig ?? null,
    };
  });
  console.log('RACE', JSON.stringify(out.race, null, 1));
  out.errors = s.errors; out.warnings = s.warnings?.slice(0, 20);
  console.log('ERRORS', JSON.stringify(out.errors, null, 1));
  console.log('WARNINGS', JSON.stringify(out.warnings, null, 1));
  console.log('RESULT_JSON', JSON.stringify(out));
} finally { await s.close(); }
console.log('closed, lock released');
