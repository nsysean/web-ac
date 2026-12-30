// T2-A5 full AI race proof: grid->lights->laps->standings->pause->finish->results.
// Real UI clicks + real keys (closed-loop steering/shifting from probes).
// __webac used only to observe + set quality=low (harness setup, SwiftShader).
// No time-acceleration API exists (MAX_FRAME_DT 0.2 clamp) -> patient polling.
// Usage: node qa/round2/verify/full-race/drive.mjs
import { launchGame, clickText, shot, sleep, gameState } from '../../../reviewers/harness.mjs';
import { appendFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = 'qa/round2/verify/full-race';
const LOG = join(dirname(fileURLToPath(import.meta.url)), 'log.txt');
writeFileSync(LOG, '');
const t0 = Date.now();
const note = (m) => {
  const line = `[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`;
  console.log(line); appendFileSync(LOG, line + '\n');
};

const s = await launchGame({ width: 960, height: 540 });
note(`booted=${s.booted} state=${JSON.stringify(await gameState(s.page))}`);

async function shotSafe(name) {
  const before = await probe().catch(() => null);
  try {
    await Promise.race([shot(s.page, `${DIR}/${name}.png`),
      sleep(45000).then(() => { throw new Error('shot timeout 45s'); })]);
    const after = await probe().catch(() => null);
    note(`shot ${name}.png ok state=${before?.state}->${after?.state} raceT=${before?.raceTime}->${after?.raceTime} lit=${before?.lit}->${after?.lit}`);
    return true;
  } catch (e) { note(`shot ${name} ERR ${e.message}`); return false; }
}

async function probe() {
  return s.page.evaluate(() => {
    const g = window.__webac;
    if (!g) return { state: null };
    const ps = g.playerState;
    const lights = [...document.querySelectorAll('.ac-light')].map((e) => e.className);
    let ctrl = null;
    try {
      if (ps && g.track?.sampleSurface && g.state === 'race') {
        const surf = g.track.sampleSurface(ps.x, ps.z);
        const len = g.track.trackDef?.lengthM || 1929;
        const v = Math.abs(ps.speedMs || 0);
        const look = Math.min(48, Math.max(14, v * 1.25));
        const tp = g.track.pointAt((surf.progress + look / len) % 1, 0);
        const want = Math.atan2(tp.x - ps.x, -(tp.z - ps.z));
        let err = want - ps.heading;
        while (err > Math.PI) err -= 2 * Math.PI;
        while (err < -Math.PI) err += 2 * Math.PI;
        let minLine = 999;
        for (const p of (g.track.racingLine || [])) {
          let d = (p.progress - surf.progress) % 1; if (d < 0) d += 1;
          const ds = d * len;
          if (ds < 120 && p.speed > 0) minLine = Math.min(minLine, p.speed);
        }
        ctrl = { err: +err.toFixed(3), lateral: +surf.lateral.toFixed(1),
          progress: +surf.progress.toFixed(3), surface: surf.surface,
          targetKmh: minLine < 900 ? Math.round(minLine * 3.6) : null };
      }
    } catch (e) { ctrl = { err: String(e).slice(0, 80) }; }
    const st = g.director?.standings || [];
    const fmt = (r) => r ? `P${r.position} ${r.name} lap${r.lap}/${r.totalLaps} gap=${r.gapSec ?? '-'} int=${r.intervalSec ?? '-'} best=${r.bestLapMs ?? '-'} fin=${!!r.finished}` : '-';
    return {
      state: g.state, phase: g.director?.phase ?? null,
      raceTime: g.raceTime != null ? +g.raceTime.toFixed(1) : null,
      dirRaceMs: g.director?.raceTimeMs ?? null,
      lit: lights.filter((c) => c.includes('red')).length,
      green: lights.filter((c) => c.includes('green')).length,
      housing: !!document.querySelector('.ac-lights.ac-show'),
      flag: g.director?.lapInfo?.(0)?.flag ?? null,
      entries: g.entries?.length ?? null,
      config: g.config ? { mode: g.config.mode, track: g.config.trackId ?? g.config.track, laps: g.config.laps, opp: g.config.opponents } : null,
      player: ps ? { kmh: Math.round(ps.speedKmh), gear: ps.gear, rpm: Math.round(ps.rpm) } : null,
      ctrl,
      top3: st.slice(0, 3).map(fmt), me: fmt(st.find((r) => r.isPlayer)),
      finishedCount: st.filter((r) => r.finished).length,
      resultsText: document.querySelector('.ac-results')?.innerText?.replace(/\n+/g, ' | ').slice(0, 900) || null,
      pauseText: document.querySelector('.ac-pause')?.innerText?.replace(/\n+/g, ' | ').slice(0, 300) || null,
      msg: g.message || '',
    };
  });
}

const held = new Set();
async function setKey(code, down) {
  if (down && !held.has(code)) { held.add(code); await s.page.keyboard.down(code).catch(() => {}); }
  if (!down && held.has(code)) { held.delete(code); await s.page.keyboard.up(code).catch(() => {}); }
}
async function releaseAll() { for (const k of [...held]) await setKey(k, false); }

let verdict = {};
try {
  // Harness setup: low quality for SwiftShader (player-facing setting).
  const q = await s.page.evaluate(() => {
    const g = window.__webac;
    g.settings.quality = 'low';
    try { g.applyQuality(); } catch (e) { /* scaler will drop anyway */ }
    return { quality: g.settings.quality, assists: g.settings.assists };
  });
  note(`quality set ${JSON.stringify(q)}`);
  await shotSafe('01-menu');

  note(`click Quick Race -> ${await clickText(s.page, 'Quick Race')}`);
  await sleep(1800);
  const setup = await s.page.evaluate(() => {
    const card = document.querySelector('[data-track-card="brands-hatch-indy"]');
    let clicked = null;
    if (card) { card.scrollIntoView({ block: 'center' }); card.click(); clicked = card.textContent.trim().slice(0, 60); }
    const laps = document.querySelector('[data-role="laps"]');
    if (laps) { laps.value = '2'; laps.dispatchEvent(new Event('input', { bubbles: true })); laps.dispatchEvent(new Event('change', { bubbles: true })); }
    return { clicked, lapsVal: laps?.value,
      lapsLabel: document.querySelector('[data-role="laps-label"]')?.textContent.trim(),
      oppVal: document.querySelector('[data-role="opp"]')?.value,
      oppLabel: document.querySelector('[data-role="opp-label"]')?.textContent.trim(),
      strength: document.querySelector('[data-role="ai-strength-label"]')?.textContent.trim() };
  });
  note(`setup ${JSON.stringify(setup)}`);
  await sleep(800);
  await shotSafe('02-setup');

  note(`click Go! -> ${await clickText(s.page, 'Go!')}`);
  // Hold W through countdown (locked-grid / false-start check).
  await setKey('KeyW', true);
  let shotGrid = false, shotLights = false, prevLit = -1, maxPreGo = 0, goAt = null;
  const cdDeadline = Date.now() + 240000;
  while (Date.now() < cdDeadline) {
    const p = await probe();
    if (p.state === 'countdown') {
      maxPreGo = Math.max(maxPreGo, Math.abs(p.player?.kmh || 0));
      if (p.lit !== prevLit) { note(`countdown lit=${p.lit} green=${p.green} housing=${p.housing} kmh=${p.player?.kmh} rpm=${p.player?.rpm} entries=${p.entries} config=${JSON.stringify(p.config)} me=${p.me}`); prevLit = p.lit; }
      if (!shotGrid && p.lit >= 1) { shotGrid = await shotSafe('03-grid'); }
      if (!shotLights && p.lit >= 4) { shotLights = await shotSafe('04-lights'); }
    } else if (p.state === 'race') {
      goAt = Date.now();
      note(`GO raceT=${p.raceTime} lit=${p.lit} green=${p.green} maxPreGoKmh=${maxPreGo} me=${p.me} top3=${JSON.stringify(p.top3)}`);
      verdict.grid = shotGrid; verdict.lights = shotLights; verdict.go = true;
      break;
    } else if (p.state && p.state !== 'loading' && p.state !== 'select') {
      note(`countdown poll state=${p.state} phase=${p.phase} lit=${p.lit}`);
    }
    await sleep(200);
  }
  if (!goAt) throw new Error('never reached race state');

  // ---- Race: closed-loop keys. Stages inside: standings shot, pause, finish.
  let shotStandings = false, shotLap1 = false, paused = false, shotChequered = false;
  let lastLog = 0, lastShift = 0, stuckSince = null, resets = 0, lastProgress = null;
  const raceDeadline = Date.now() + 18 * 60 * 1000;
  let final = null;
  while (Date.now() < raceDeadline) {
    const p = await probe();
    if (p.state === 'results' || p.phase === 'finished') { final = p; break; }
    if (p.state !== 'race') { note(`race poll state=${p.state} phase=${p.phase}`); await sleep(500); continue; }

    const kmh = p.player?.kmh ?? 0, gear = p.player?.gear ?? 1, rpm = p.player?.rpm ?? 0;
    const err = p.ctrl?.err ?? 0, target = (p.ctrl?.targetKmh ?? 160) * 0.88;
    // Steering (deadband grows with speed to avoid oscillation).
    const db = kmh > 120 ? 0.025 : 0.045;
    await setKey('KeyD', err > db);
    await setKey('KeyA', err < -db);
    // Pedals.
    if (kmh > target + 6) { await setKey('KeyW', false); await setKey('KeyS', true); }
    else if (kmh < target - 2) { await setKey('KeyS', false); await setKey('KeyW', true); }
    else { await setKey('KeyS', false); }
    // Shifting (manual gearbox default).
    if (Date.now() - lastShift > 650) {
      if (rpm > 6800 && gear >= 1 && gear < 6) { await s.page.keyboard.press('KeyE').catch(() => {}); lastShift = Date.now(); }
      else if (rpm < 3200 && gear > 1 && kmh > 25) { await s.page.keyboard.press('KeyQ').catch(() => {}); lastShift = Date.now(); }
    }
    // Stuck recovery via real reset key.
    if (kmh < 3 && p.raceTime > 8) {
      if (!stuckSince) stuckSince = Date.now();
      else if (Date.now() - stuckSince > 9000) {
        note(`STUCK kmh=${kmh} progress=${p.ctrl?.progress} lateral=${p.ctrl?.lateral} -> KeyR reset #${++resets}`);
        await releaseAll(); await s.page.keyboard.press('KeyR').catch(() => {});
        await sleep(600); await setKey('KeyW', true); stuckSince = null;
      }
    } else stuckSince = null;

    if (Date.now() - lastLog > 10000) {
      lastLog = Date.now();
      note(`raceT=${p.raceTime} me=${p.me} kmh=${kmh} gear=${gear} prog=${p.ctrl?.progress} lat=${p.ctrl?.lateral} surf=${p.ctrl?.surface} flag=${p.flag} fin=${p.finishedCount}/${p.entries} top=${p.top3[0] || '-'}`);
    }

    // Stage: lap1/standings shot ~20s sim.
    if (!shotStandings && p.raceTime > 20) {
      await setKey('KeyA', false); await setKey('KeyD', false);
      shotStandings = await shotSafe('05-lap1-standings');
      note(`standings top3=${JSON.stringify(p.top3)} me=${p.me}`);
      verdict.standings = shotStandings;
    }
    // Stage: pause mid-lap-1/2, verify frozen clock, resume via click.
    if (shotStandings && !paused && p.raceTime > 38) {
      paused = true;
      await releaseAll();
      await s.page.keyboard.press('Escape').catch(() => {});
      await sleep(1500);
      const pp1 = await probe();
      await shotSafe('06-pause');
      await sleep(3000);
      const pp2 = await probe();
      note(`PAUSE state=${pp1.state} raceT ${pp1.raceTime} -> ${pp2.raceTime} pauseText=${pp1.pauseText}`);
      verdict.pause = pp1.state === 'paused' && pp1.raceTime === pp2.raceTime;
      note(`click Resume -> ${await clickText(s.page, 'Resume')}`);
      await sleep(1200);
      const pr = await probe();
      note(`RESUMED state=${pr.state} raceT=${pr.raceTime}`);
      verdict.resume = pr.state === 'race';
      await setKey('KeyW', true);
    }
    // Stage: chequered/finish — leader finished while we still run.
    if (!shotChequered && p.finishedCount > 0) {
      shotChequered = await shotSafe('07-finish-chequered');
      note(`FINISH seen fin=${p.finishedCount} flag=${p.flag} top3=${JSON.stringify(p.top3)} me=${p.me}`);
      verdict.finish = true;
    }
    await sleep(180);
  }

  await releaseAll();
  if (!final) {
    const p = await probe();
    note(`DEADLINE/no natural finish: state=${p.state} phase=${p.phase} raceT=${p.raceTime} me=${p.me} top3=${JSON.stringify(p.top3)} fin=${p.finishedCount}/${p.entries} resets=${resets}`);
    verdict.naturalFinish = false;
    if (p.state !== 'results') {
      note('FALLBACK finishSession() to prove results UI only (labelled, not a natural finish)');
      await s.page.evaluate(() => window.__webac.finishSession()).catch((e) => note(`finishSession ERR ${e.message}`));
      await sleep(2000);
    }
  } else {
    verdict.naturalFinish = true;
    note(`NATURAL FINISH state=${final.state} phase=${final.phase} raceT=${final.raceTime} me=${final.me} top3=${JSON.stringify(final.top3)} fin=${final.finishedCount}/${final.entries} resets=${resets}`);
  }
  await sleep(1500);
  const rp = await probe();
  note(`RESULTS state=${rp.state} text=${rp.resultsText}`);
  verdict.results = rp.state === 'results' && !!rp.resultsText;
  await shotSafe('08-results-podium');
  const rp2 = await probe();
  note(`RESULTS2 state=${rp2.state} me=${rp2.me} top3=${JSON.stringify(rp2.top3)}`);
  note(`VERDICT ${JSON.stringify(verdict)} resets=${resets}`);
  note(`errors: ${s.errors.length ? s.errors.join(' | ') : 'none'}`);
  note(`warnings(${s.warnings.length}): ${s.warnings.slice(0, 8).join(' | ') || 'none'}`);
} catch (e) {
  note(`FATAL ${e.stack || e.message}`);
  note(`errors: ${s.errors.length ? s.errors.join(' | ') : 'none'}`);
} finally {
  await releaseAll().catch(() => {});
  await s.close();
  note('closed, lock released');
}
