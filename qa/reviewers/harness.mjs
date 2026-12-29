// WEB-AC reviewer harness — ONE shared way to actually launch the game.
//
//   import { launchGame, clickText, shot, sleep, fps, gameState } from './harness.mjs';
//   const s = await launchGame();           // acquires flock + RAM gate, serves repo, boots game
//   await shot(s.page, 'qa/reviewers/main-menu/iter1.png');
//   console.log(s.errors);                  // console/pageerror/requestfailed captured
//   await s.close();                        // ALWAYS close: kills browser, server, releases flock
//
// CLI proof:  node qa/reviewers/harness.mjs --prove [out.png]
//
// HARD RULES baked in: exactly one browser at a time (flock /tmp/webac-browser.lock,
// held by a `flock -n ... sleep` holder process for the whole session), RAM gate
// (waits while MemAvailable < 350MiB), 1280x720 @ dsf=1 default, headless shell +
// SwiftShader WebGL, no browser download ever (puppeteer-core from qa-tools/).

import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..', '..');
const require = createRequire(join(ROOT, 'qa-tools', 'package.json'));
const puppeteer = require('puppeteer-core');

export const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  `${process.env.HOME}/.cache/puppeteer/chrome-headless-shell/linux-158.0.8127.91/chrome-headless-shell-linux64/chrome-headless-shell`,
  '/opt/meta-chromium/chrome',
].filter(Boolean);
export const LOCK_FILE = '/tmp/webac-browser.lock';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function memAvailableMiB() {
  try {
    const m = readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)\s+kB/);
    return m ? Math.round(Number(m[1]) / 1024) : Infinity;
  } catch { return Infinity; }
}

async function ramGate(minMiB = 200, timeoutMs = 20 * 60 * 1000) {
  const t0 = Date.now();
  while (memAvailableMiB() < minMiB) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`RAM gate: MemAvailable ${memAvailableMiB()}MiB < ${minMiB}MiB for ${timeoutMs}ms`);
    console.log(`[harness] RAM gate: ${memAvailableMiB()}MiB available < ${minMiB}MiB, waiting…`);
    await sleep(15000);
  }
}

// Acquire the flock by spawning a holder: `flock -n LOCK sleep N` exits at once
// if another reviewer holds it, otherwise sleeps while holding the lock.
async function acquireLock(timeoutMs = 90 * 60 * 1000) {
  const t0 = Date.now();
  let announced = false;
  for (;;) {
    // detached: own process group so close() can kill flock AND its sleep child
    // (killing flock alone orphans sleep, which inherits the lock fd and leaks it).
    // Holder prints READY only after flock succeeds; waiting for that line
    // (not just process-alive after 300ms) closes a race where two drives
    // both believed they held the lock under load (observed 23:35 UTC).
    const holder = spawn('flock', ['-n', LOCK_FILE, 'sh', '-c', 'echo READY; sleep 1800'],
      { stdio: ['ignore', 'pipe', 'ignore'], detached: true });
    const got = await new Promise((res) => {
      let buf = '';
      const to = setTimeout(() => res(false), 5000);
      holder.stdout.on('data', (d) => { buf += d; if (buf.includes('READY')) { clearTimeout(to); res(true); } });
      holder.on('exit', () => { clearTimeout(to); res(false); });
    });
    if (got) return holder; // we hold it
    try { process.kill(-holder.pid, 'SIGKILL'); } catch { /* already gone */ }
    if (Date.now() - t0 > timeoutMs) throw new Error('browser lock timeout (90m) — another reviewer session is stuck?');
    if (!announced) { console.log('[harness] browser lock busy, queueing (do recon/code work meanwhile)…'); announced = true; }
    await sleep(4000);
  }
}

function killHolder(holder) {
  try { process.kill(-holder.pid, 'SIGKILL'); } catch { try { holder.kill('SIGKILL'); } catch {} }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.md': 'text/markdown; charset=utf-8',
};

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      let filePath = normalize(join(ROOT, urlPath));
      if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
      if ((await stat(filePath).catch(() => null))?.isDirectory()) filePath = join(filePath, 'index.html');
      const body = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
                           'Content-Length': body.length, 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch { res.writeHead(404).end('Not found'); }
  });
  return new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', () => res(server)); });
}

/**
 * Launch the game. opts: { url (default local server), width, height, mobile,
 * waitBoot=true, extraArgs=[] }. Returns session { browser, page, baseUrl,
 * errors[], warnings[], close() }.
 */
export async function launchGame(opts = {}) {
  const { width = 1280, height = 720, mobile = false, waitBoot = true } = opts;
  await ramGate();
  const holder = await acquireLock();
  let browser, server;
  const errors = [], warnings = [];
  try {
    // No RAM re-gate after lock: holding the flock while waiting on RAM
    // starved every other reviewer (observed 22:21 UTC, lock held, no browser).
    let baseUrl = opts.url;
    if (!baseUrl) {
      server = await startServer();
      baseUrl = `http://127.0.0.1:${server.address().port}/`;
    }
    const executablePath = CHROME_CANDIDATES.find((p) => existsSync(p));
    if (!executablePath) throw new Error(`no chrome binary found in ${CHROME_CANDIDATES.join(', ')}`);
    browser = await puppeteer.launch({
      executablePath, headless: true, timeout: 60000, protocolTimeout: 180000,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox',
             '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
             '--autoplay-policy=no-user-gesture-required', '--mute-audio',
             '--disable-extensions', '--no-first-run',
             `--window-size=${width},${height}`, ...(opts.extraArgs ?? [])],
    });
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
    page.on('console', (msg) => {
      const t = msg.type();
      if (t === 'error') errors.push(`console: ${msg.text()}`);
      else if (t === 'warning') warnings.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err?.message ?? err}`));
    page.on('requestfailed', (req) => errors.push(`requestfailed: ${req.url()} ${req.failure()?.errorText ?? ''}`));
    page.on('response', (res) => { if (res.status() >= 400) errors.push(`http ${res.status()}: ${res.url()}`); });
    await page.goto(baseUrl, { waitUntil: 'load', timeout: 45000 });
    let booted = false;
    if (waitBoot) {
      booted = await page.waitForFunction(() => Boolean(window.__webac), { timeout: 30000 })
        .then(() => true).catch(() => false);
      if (!booted) errors.push('boot: window.__webac not exposed within 30s');
      await sleep(1500); // menu render settle
    }
    let closed = false;
    return {
      browser, page, baseUrl, errors, warnings, booted,
      async close() {
        if (closed) return; closed = true;
        await browser?.close().catch(() => {});
        server?.close();
        killHolder(holder);
      },
    };
  } catch (err) {
    await browser?.close().catch(() => {});
    server?.close();
    killHolder(holder);
    throw err;
  }
}

/** Screenshot to repo-relative path (dirs auto-created). Returns abs path. */
export async function shot(page, relPath) {
  const abs = resolve(ROOT, relPath);
  await mkdir(dirname(abs), { recursive: true });
  await page.screenshot({ path: abs });
  return abs;
}

/** Click first visible button/link/role=button whose text contains `text` (case-insens). */
export async function clickText(page, text, { exact = false } = {}) {
  return page.evaluate((t, ex) => {
    const els = [...document.querySelectorAll('button, [role="button"], a, .ac-btn, [data-action]')];
    const vis = els.filter((e) => e.offsetParent !== null || e.getClientRects().length);
    const hit = vis.find((e) => ex
      ? e.textContent.trim().toLowerCase() === t.toLowerCase()
      : e.textContent.trim().toLowerCase().includes(t.toLowerCase()));
    if (hit) { hit.scrollIntoView({ block: 'center' }); hit.click(); return hit.textContent.trim().slice(0, 80); }
    return null;
  }, text, exact);
}

/** Hold keys for ms, then release. e.g. holdKeys(page, ['KeyW'], 3000) */
export async function holdKeys(page, keys, ms) {
  for (const k of keys) await page.keyboard.down(k);
  await sleep(ms);
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
}

/** Measure rAF fps over ms (default 3s). */
export async function fps(page, ms = 3000) {
  return page.evaluate((dur) => new Promise((res) => {
    let frames = 0; const t0 = performance.now();
    const tick = () => { frames++; if (performance.now() - t0 < dur) requestAnimationFrame(tick);
                         else res(Math.round(frames / ((performance.now() - t0) / 1000))); };
    requestAnimationFrame(tick);
  }), ms);
}

/** Safe snapshot of game state (primitives only, no circular refs). */
export async function gameState(page) {
  return page.evaluate(() => {
    const g = window.__webac;
    if (!g) return { booted: false, boot: window.__webacBoot ?? null };
    const p = g.playerState ?? g.player?.vehicle?.state ?? null;
    return {
      booted: true, state: g.state ?? null, phase: g.director?.phase ?? null,
      entries: g.entries?.length ?? null,
      player: p ? { speedKmh: Math.round(p.speedKmh ?? 0), gear: p.gear, rpm: Math.round(p.rpm ?? 0),
                    x: Math.round(p.x ?? 0), z: Math.round(p.z ?? 0) } : null,
      config: g.config ? JSON.parse(JSON.stringify(g.config)) : null,
    };
  }).catch((e) => ({ booted: false, error: String(e) }));
}

// ------------------------------------------------------------------- CLI proof
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[3] ?? 'qa/reviewers/harness-proof-menu.png';
  const s = await launchGame();
  try {
    console.log(`[harness] booted=${s.booted} base=${s.baseUrl} memAvail=${memAvailableMiB()}MiB`);
    console.log('[harness] state:', JSON.stringify(await gameState(s.page)));
    console.log('[harness] title:', await s.page.title());
    console.log('[harness] screenshot:', await shot(s.page, out));
    console.log('[harness] fps(2s):', await fps(s.page, 2000));
    console.log('[harness] errors:', s.errors.length ? s.errors : 'none');
  } finally { await s.close(); }
  console.log('[harness] closed, lock released');
}
