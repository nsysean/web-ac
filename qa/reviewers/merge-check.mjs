// Coordinator merge verification: menu + gameplay attempt, console errors.
import { launchGame, clickText, shot, sleep, holdKeys, gameState, fps } from './harness.mjs';

const s = await launchGame();
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));
  await shot(s.page, 'qa/reviewers/merge-check-menu.png');
  let started = false;
  for (const label of ['Drive', 'Quick Race', 'Practice']) {
    const hit = await clickText(s.page, label, { exact: label === 'Drive' });
    console.log('click', label, '->', hit);
    if (hit) { await sleep(2500); break; }
  }
  console.log('after click', JSON.stringify(await gameState(s.page)));
  // If still in select/menu, try Go/Start/Race buttons, then API fallback.
  for (const label of ['Go', 'Start Race', 'Start', 'Race']) {
    const st = await gameState(s.page);
    if (st.state === 'race' || st.state === 'countdown' || st.state === 'loading') break;
    const hit = await clickText(s.page, label);
    if (hit) { console.log('click', label, '->', hit); await sleep(3000); }
  }
  let st = await gameState(s.page);
  if (!(st.state === 'race' || st.state === 'countdown')) {
    console.log('UI path did not reach race, trying __webac.startRace fallback; state=', st.state);
    await s.page.evaluate(async () => { try { await window.__webac.startRace({ mode: 'practice' }); } catch (e) { console.error('startRace fallback', e); } });
    await sleep(4000);
    st = await gameState(s.page);
  }
  console.log('race state', JSON.stringify(st));
  await holdKeys(s.page, ['KeyW'], 6000);
  console.log('after drive', JSON.stringify(await gameState(s.page)));
  await shot(s.page, 'qa/reviewers/merge-check-gameplay.png');
  console.log('fps', await fps(s.page, 2000));
  console.log('errors', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
console.log('closed');
