// Reviewer 11: verify AI completes laps on (new) Monza geometry.
// Race, 5 opponents, player parked; poll standings until an AI lap completes
// or timeout. Usage: node qa/reviewers/fast-circuit/ai-check.mjs [maxSec]
import { launchGame, shot, sleep, gameState } from '../harness.mjs';
const maxSec = Number(process.argv[2] || 420);
const s = await launchGame();
try {
  console.log('booted', s.booted);
  await s.page.evaluate(() => window.__webac.startRace(
    { mode: 'race', trackId: 'monza', opponents: 5, laps: 3 }));
  const t0 = Date.now();
  let best = null, done = false;
  while ((Date.now() - t0) / 1000 < maxSec) {
    await sleep(5000);
    const st = await s.page.evaluate(() => {
      const g = window.__webac;
      const rows = (g.standings || []).map((r) => ({
        pos: r.position, player: !!r.isPlayer, lap: r.lap ?? r.laps ?? null,
        progress: r.progress ?? r.totalProgress ?? null,
        bestLapMs: r.bestLapMs ?? null, lastLapMs: r.lastLapMs ?? null,
        gap: r.gap ?? null,
      }));
      return { phase: g.director?.phase, raceTime: g.raceTime ?? null,
               trackLen: g.track?.lengthM, rows };
    }).catch((e) => ({ error: String(e) }));
    console.log(`t=${Math.round((Date.now() - t0) / 1000)}s`, JSON.stringify(st));
    const ai = (st.rows || []).filter((r) => !r.player);
    if (ai.some((r) => (r.lap ?? 0) >= 2 || r.bestLapMs > 0)) { done = true; best = ai; break; }
  }
  await shot(s.page, 'qa/reviewers/fast-circuit/ai-check.png');
  console.log('AI_LAP_DONE', done, JSON.stringify(best));
  console.log('state', JSON.stringify(await gameState(s.page)));
  console.log('errors', s.errors.length ? s.errors.slice(0, 10) : 'none');
} finally { await s.close(); }
console.log('closed');
