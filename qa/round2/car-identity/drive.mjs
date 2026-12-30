// WEB-AC round2 T1-A5 — car identity screenshots.
// Usage: node qa/round2/car-identity/drive.mjs [--hero|--chase|--all] [--force] [carId ...]
//   default --all (hero for every car, then chase for every car), all 12 cars.
//   Skips PNGs that already exist unless --force, so a wedged/timed-out
//   session can be resumed for the remainder in a fresh browser session.
// Hero: real UI path menu -> "Quick Race" -> click each [data-car-card] row.
// Chase: window.__webac.startRace API fallback (practice, 0 opponents, monza),
//   camera forced to 'chase' via setCamera, stationary shot.
// 1280x720 via harness (flock + RAM gate inside). Console errors captured.
// Results appended to results.json next to this script.
import { launchGame, clickText, shot, sleep, gameState } from '../../reviewers/harness.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = 'qa/round2/car-identity';
const args = process.argv.slice(2);
const force = args.includes('--force');
const mode = args.includes('--hero') ? 'hero' : args.includes('--chase') ? 'chase' : 'all';
const only = args.filter((a) => !a.startsWith('--'));
const CARS = [
  'abarth-500-assetto-corse', 'bmw-m3-e92', 'ferrari-458-italia', 'nissan-gt-r-nismo',
  'bmw-z4-gt3', 'mclaren-mp4-12c-gt3', 'mercedes-benz-sls-amg-gt3', 'ferrari-sf15-t',
  'ferrari-312t', 'bmw-m3-e30-drift', 'lotus-elise-sc', 'ktm-x-bow-r',
];
const targets = only.length ? CARS.filter((c) => only.includes(c)) : CARS;
const want = (kind, id) => force || !existsSync(join(HERE, `${kind}-${id}.png`));

const resultsPath = join(HERE, 'results.json');
const results = existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, 'utf8')) : { runs: [] };
const run = { at: new Date().toISOString(), mode, targets, shots: [], errors: [] };
results.runs.push(run);
const save = () => writeFileSync(resultsPath, JSON.stringify(results, null, 2));

// Screenshot with a hard race timeout: SwiftShader capture wedges have been
// observed after ~2 shots/session (car-select REPORT). On timeout we log and
// abort the session (close browser, release flock); rerun resumes the rest.
async function safeShot(page, rel) {
  const t0 = Date.now();
  try {
    await Promise.race([
      shot(page, rel),
      sleep(60000).then(() => { throw new Error('screenshot timeout 60s'); }),
    ]);
    console.log('shot ok', rel, `${Date.now() - t0}ms`);
    return true;
  } catch (e) {
    console.log('SHOT FAIL', rel, String(e).slice(0, 160));
    run.shots.push({ file: rel, ok: false, error: String(e).slice(0, 200) });
    save();
    return false;
  }
}

// Mesh identity probe: name, dims, mesh count, notable part names.
const probeMesh = (page, which) => page.evaluate((w) => {
  const g = window.__webac;
  const mesh = w === 'menu' ? g?.menuCar
    : (g?.player?.mesh || g?.entries?.find((e) => e.isPlayer)?.mesh);
  if (!mesh) return { mesh: null, state: g?.state ?? null };
  const names = {}; let meshes = 0;
  mesh.traverse((o) => { if (o.isMesh) meshes++; if (o.name) names[o.name] = (names[o.name] || 0) + 1; });
  const ud = mesh.userData || {};
  return {
    mesh: mesh.name, meshes, dims: ud.dims ?? null, carDef: ud.carDef?.id ?? null,
    usedModel: ud.usedModel ?? null, bodySource: ud.bodySource ?? null,
    parts: Object.keys(names).filter((n) => /cockpit|interior|wing|roundel|plate|glass|seat|dash/i.test(n)).slice(0, 20),
    topNames: Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 12),
  };
}, which).catch((e) => ({ err: String(e).slice(0, 160) }));

// Freeze the main game loop before capture: SwiftShader main-scene postfx
// behind the opaque select screen pegs the GPU and CDP capture times out
// (66s for shot 1, wedge on shot 2, run3). Hero stage has its own rAF loop
// and stays live; main canvas hidden only for hero (select root is opaque).
const freezeMain = (page, hideCanvas) => page.evaluate((hide) => {
  const g = window.__webac;
  try { cancelAnimationFrame(g._raf); } catch {}
  if (hide && g?.renderer?.domElement) g.renderer.domElement.style.display = 'none';
  return true;
}, hideCanvas).catch(() => false);

const s = await launchGame();
let aborted = false;
try {
  console.log('booted', s.booted, JSON.stringify(await gameState(s.page)));

  if (mode !== 'chase') {
    console.log('Quick Race:', await clickText(s.page, 'Quick Race'));
    await sleep(1800);
    const rows = await s.page.evaluate(() =>
      [...document.querySelectorAll('[data-car-card]')].map((e) => ({
        id: e.dataset.carCard, name: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 60),
      })));
    console.log('car rows', rows.length, JSON.stringify(rows));
    run.rows = rows; save();

    for (const id of targets) {
      if (!want('hero', id)) { console.log('skip existing hero', id); continue; }
      const clicked = await s.page.evaluate((cid) => {
        const el = [...document.querySelectorAll('[data-car-card]')]
          .find((e) => e.dataset.carCard === cid);
        if (!el) return null;
        el.scrollIntoView({ block: 'center' }); el.click();
        return el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60);
      }, id);
      await sleep(1800); // mesh build + hero render-on-demand settle
      const ui = await s.page.evaluate(() => {
        const hero = document.querySelector('[data-role="hero"]');
        const canvas = document.querySelector('.sel-hero-canvas, .sel-hero-void canvas');
        const svg = document.querySelector('.sel-hero-svg');
        return {
          heroText: hero ? hero.textContent.trim().replace(/\s+/g, ' ').slice(0, 160) : null,
          selected: document.querySelector('[data-car-card].is-selected')?.dataset.carCard ?? null,
          canvas: canvas ? `${canvas.clientWidth}x${canvas.clientHeight}` : null,
          svgVisible: svg ? getComputedStyle(svg).display !== 'none' && svg.getClientRects().length > 0 : null,
        };
      }).catch((e) => ({ err: String(e).slice(0, 120) }));
      const probe = await probeMesh(s.page, 'menu');
      console.log('hero', id, 'clicked=', clicked, JSON.stringify(ui), JSON.stringify(probe));
      await freezeMain(s.page, true); await sleep(400);
      let ok = await safeShot(s.page, `${OUT}/hero-${id}.png`);
      if (!ok) { await sleep(5000); ok = await safeShot(s.page, `${OUT}/hero-${id}.png`); }
      run.shots.push({ file: `hero-${id}.png`, ok, clicked, ui, probe });
      save();
      if (!ok) { aborted = true; break; }
    }
  }

  if (mode !== 'hero' && !aborted) {
    let chaseFirst = mode === 'chase'; // hero freeze hid main canvas: reload first
    for (const id of targets) {
      if (!want('chase', id)) { console.log('skip existing chase', id); continue; }
      if (!chaseFirst) { // fresh page per car: main loop was frozen for capture
        await s.page.goto(s.baseUrl, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
        await s.page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 }).catch(() => {});
        await sleep(1500);
      }
      chaseFirst = false;
      const started = await s.page.evaluate((cid) =>
        window.__webac.startRace({ carId: cid, mode: 'practice', opponents: 0, trackId: 'monza' })
          .then(() => 'ok').catch((e) => 'err:' + String(e).slice(0, 120)), id)
        .catch((e) => 'eval-err:' + String(e).slice(0, 120));
      let state = null;
      for (let i = 0; i < 45; i++) {
        await sleep(1000);
        state = await s.page.evaluate(() => window.__webac.state).catch(() => null);
        if (state && state !== 'loading' && state !== 'menu') break;
      }
      await s.page.evaluate(() => window.__webac.setCamera?.('chase')).catch(() => {});
      await sleep(1600); // camera snap + first frames
      const probe = await probeMesh(s.page, 'player');
      const gs = await gameState(s.page);
      console.log('chase', id, 'start=', started, 'state=', state,
        'cam=', await s.page.evaluate(() => window.__webac.cameraMode).catch(() => null),
        JSON.stringify(probe), JSON.stringify(gs));
      await freezeMain(s.page, false); await sleep(400);
      let ok = await safeShot(s.page, `${OUT}/chase-${id}.png`);
      if (!ok) { await sleep(5000); ok = await safeShot(s.page, `${OUT}/chase-${id}.png`); }
      run.shots.push({ file: `chase-${id}.png`, ok, started, state, probe, gameState: gs });
      save();
      if (!ok) { aborted = true; break; }
    }
  }
  run.errors = s.errors; run.warnings = s.warnings?.slice(0, 20);
  console.log('errors', s.errors.length ? s.errors : 'none');
  console.log('warnings', s.warnings?.length ? s.warnings.slice(0, 10) : 'none');
} finally {
  save();
  await Promise.race([s.close(), sleep(20000)]);
}
console.log('closed, aborted=', aborted);
