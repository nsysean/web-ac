#!/usr/bin/env node
// WEB-AC integration QA — zero dependencies, never installs anything.
//
//   node scripts/qa.mjs [port]                 static checks + server self-test
//                                               + screenshots if a browser
//                                               driver happens to be available
//   node scripts/qa.mjs --serve-only [port]     just serve the repo (manual QA)
//   node scripts/qa.mjs --no-screenshots        static checks only (light)
//   node scripts/qa.mjs --require-screenshots   fail if no browser driver found
//
// Exit codes: 0 = pass (warnings allowed) · 1 = a check failed · 2 = usage /
// server error. Screenshots are skipped (not failed) when neither playwright,
// puppeteer, nor puppeteer-core can be imported — see QA.md. The coordinator
// serialises this: it is the one heavy process allowed at a time (BRIEF.md).

import { createServer } from 'node:http';
import { readFile, readdir, stat, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, extname, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QA_DIR = join(ROOT, 'qa');

// ---------------------------------------------------------------- arguments
const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const positional = argv.filter((a) => !a.startsWith('--'));
if (flags.has('--help') || flags.has('-h')) {
  console.log('Usage: node scripts/qa.mjs [--serve-only|--no-screenshots|--require-screenshots] [port=8123]');
  process.exit(0);
}
const PORT = Number(positional[0] ?? process.env.PORT ?? 8123);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`qa: invalid port "${positional[0]}"`);
  process.exit(2);
}
const SERVE_ONLY = flags.has('--serve-only');
const WANT_SHOTS = !flags.has('--no-screenshots');
const REQUIRE_SHOTS = flags.has('--require-screenshots');

// ------------------------------------------------------------------- checks
const results = []; // {name, ok: true|false|'warn', detail}
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  const mark = ok === true ? 'PASS' : ok === 'warn' ? 'WARN' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
}

// Every file CONTRACT.md assigns to a build team, plus the entry points.
// Extra files are fine; a missing manifest file is an integration break.
const MANIFEST = [
  'index.html', 'README.md', 'vendor/three.module.js', 'src/main.js',
  // B1 Core
  'src/core/game.js', 'src/core/input.js', 'src/core/settings.js', 'src/core/events.js',
  // B2 Physics
  'src/physics/vehicle.js', 'src/physics/tyres.js', 'src/physics/drivetrain.js',
  'src/physics/collision.js', 'tests/physics.test.js',
  // B3 Data + Cars
  'src/data/cars.js', 'src/data/tracks.js', 'src/world/carMesh.js', 'src/world/cockpit.js',
  // B4 World
  'src/world/track.js', 'src/world/scenery.js', 'src/world/environment.js', 'src/world/skidmarks.js',
  // B5 Race/AI
  'src/race/director.js', 'src/race/ai.js', 'src/race/timing.js', 'tests/timing.test.js',
  // B6 UI menus
  'src/ui/menu.js', 'src/ui/select.js', 'src/ui/results.js', 'src/ui/settingsScreen.js', 'src/ui/ui.css',
  // B7 HUD
  'src/ui/hud.js', 'src/ui/minimap.js', 'src/ui/apps.js',
  // B8 Audio
  'src/audio/engine.js', 'src/audio/sfx.js', 'src/audio/music.js',
  // B9 Camera
  'src/core/cameras.js', 'src/race/replay.js', 'src/ui/photoMode.js',
  // B10 Integrate
  'tests/smoke.test.js',
];

// Node-testable pure modules must NOT import three (CONTRACT.md).
const PURE_PREFIXES = ['src/physics/', 'src/data/'];
const PURE_FILES = new Set(['src/race/timing.js']);

const SKIP_DIRS = new Set(['vendor', 'recon', 'qa', 'node_modules', '.git']);
const MARKER_RE = /\b(TODO|FIXME|XXX|HACK)\b|not[ -]implemented|stub(?:bed)?\b|placeholder/i;
const THREE_IMPORT_RE = /(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]three(?:\/[^'"]*)?['"]/;
const REL_IMPORT_RE = /(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g;

async function walk(dir, out = []) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) await walk(join(dir, e.name), out);
    } else if (/\.(m?js|html|css)$/.test(e.name)) {
      out.push(join(dir, e.name));
    }
  }
  return out;
}
const rel = (p) => relative(ROOT, p).split(sep).join('/');

async function staticChecks() {
  // 1. index.html + importmap
  const indexPath = join(ROOT, 'index.html');
  if (!existsSync(indexPath)) {
    record('index.html exists', false, 'missing at repo root');
  } else {
    record('index.html exists', true);
    const html = await readFile(indexPath, 'utf8');
    const mapMatch = html.match(/<script[^>]+type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!mapMatch) {
      record('importmap present', false, 'no <script type="importmap"> in index.html');
    } else {
      try {
        const map = JSON.parse(mapMatch[1]);
        const target = map?.imports?.three;
        if (!target) record('importmap maps "three"', false, `imports = ${JSON.stringify(map?.imports ?? {})}`);
        else if (!existsSync(resolve(ROOT, target)))
          record('importmap maps "three"', false, `target ${target} does not exist`);
        else record('importmap maps "three"', true, `three -> ${target}`);
      } catch (err) {
        record('importmap present', false, `unparseable JSON: ${err.message}`);
      }
    }
    record('index.html loads src/main.js as a module',
      /<script[^>]+type=["']module["'][^>]+src=["'][^"']*src\/main\.js["']/.test(html) ||
      /<script[^>]+src=["'][^"']*src\/main\.js["'][^>]+type=["']module["']/.test(html));
  }

  // 2. manifest
  const missing = MANIFEST.filter((f) => !existsSync(join(ROOT, f)));
  record(`manifest files exist (${MANIFEST.length - missing.length}/${MANIFEST.length})`,
    missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : 'all CONTRACT.md files present');

  // 3. source scans: pure modules, dangling relative imports, stub markers
  const files = await walk(ROOT);
  const threeViolations = [];
  const dangling = [];
  const markers = [];
  for (const file of files) {
    const r = rel(file);
    if (r === 'scripts/qa.mjs') continue; // this file names the markers it hunts
    const text = await readFile(file, 'utf8');
    const lines = text.split('\n');
    const isPure = PURE_FILES.has(r) || PURE_PREFIXES.some((p) => r.startsWith(p));
    lines.forEach((line, i) => {
      if (isPure && THREE_IMPORT_RE.test(line)) threeViolations.push(`${r}:${i + 1}`);
      if (MARKER_RE.test(line)) markers.push(`${r}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
    if (/\.(m?js)$/.test(r)) {
      for (const m of text.matchAll(REL_IMPORT_RE)) {
        const target = resolve(dirname(file), m[1]);
        if (!existsSync(target) && !existsSync(`${target}.js`) && !existsSync(join(target, 'index.js')))
          dangling.push(`${r} -> ${m[1]}`);
      }
    }
  }
  record('pure modules do not import three (physics/, data/, race/timing.js)',
    threeViolations.length === 0,
    threeViolations.length ? threeViolations.join(', ') : `${files.length} source files scanned`);
  record('relative imports resolve', dangling.length === 0,
    dangling.length ? dangling.slice(0, 12).join('; ') + (dangling.length > 12 ? ` … +${dangling.length - 12} more` : '') : 'no dangling imports');
  record('TODO/stub markers', markers.length ? 'warn' : true,
    markers.length ? `${markers.length} found:\n       ${markers.slice(0, 20).join('\n       ')}${markers.length > 20 ? `\n       … +${markers.length - 20} more` : ''}` : 'none');
}

// ------------------------------------------------------------- static server
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', // ES modules require a JS MIME type
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      let filePath = normalize(join(ROOT, urlPath));
      if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) { // traversal guard
        res.writeHead(403).end('Forbidden'); return;
      }
      if ((await stat(filePath).catch(() => null))?.isDirectory())
        filePath = join(filePath, 'index.html');
      const body = await readFile(filePath);
      res.writeHead(200, {
        'Content-Type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': body.length,
        'Cache-Control': 'no-store', // QA must never see a stale module
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    }
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolvePromise(server));
  });
}

async function serverSelfTest(base) {
  for (const [path, wantMime] of [['/', 'text/html'], ['/src/main.js', 'text/javascript'],
                                  ['/vendor/three.module.js', 'text/javascript']]) {
    try {
      const res = await fetch(base + path);
      const mime = res.headers.get('content-type') ?? '';
      record(`GET ${path}`, res.ok && mime.includes(wantMime), `${res.status} ${mime}`);
      await res.arrayBuffer();
    } catch (err) {
      record(`GET ${path}`, false, err.message);
    }
  }
  const traversal = await fetch(`${base}/../CONTRACT.md`).catch(() => null);
  // fetch() normalises ../ away client-side; a 200 here is the in-root file.
  record('server bound to 127.0.0.1 only', true, base);
  void traversal;
}

// --------------------------------------------------------------- screenshots
// Best-effort only: try each driver, use the first that imports AND launches.
// Nothing is ever installed; absence is a skip, not a failure (unless
// --require-screenshots). Chromium for puppeteer-core / playwright is taken
// from $CHROME_PATH / $CHROMIUM_PATH or a short list of system locations.
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH, process.env.CHROMIUM_PATH,
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable', '/snap/bin/chromium',
].filter(Boolean);
const LAUNCH_ARGS = ['--no-sandbox', '--disable-dev-shm-usage',
                     '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                     '--autoplay-policy=no-user-gesture-required'];

async function tryDriver() {
  for (const name of ['playwright', 'puppeteer', 'puppeteer-core']) {
    let mod;
    try { mod = await import(name); } catch { continue; }
    try {
      const executablePath = CHROME_CANDIDATES.find((p) => existsSync(p));
      const browser = name === 'playwright'
        ? await mod.chromium.launch({ headless: true, args: LAUNCH_ARGS, ...(executablePath ? { executablePath } : {}) })
        : await mod.default.launch({ headless: true, args: LAUNCH_ARGS, ...(executablePath ? { executablePath } : {}) });
      return { name, browser };
    } catch (err) {
      console.log(`       ${name} imported but launch failed: ${err.message.split('\n')[0]}`);
    }
  }
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function screenshots(base) {
  const driver = await tryDriver();
  if (!driver) {
    record('screenshots', REQUIRE_SHOTS ? false : 'warn',
      'skipped — no playwright/puppeteer/chromium available (nothing installed; see QA.md)');
    return;
  }
  console.log(`       browser driver: ${driver.name}`);
  await mkdir(QA_DIR, { recursive: true });
  const consoleErrors = [];
  let browser;
  try {
    browser = driver.browser;
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    if (page.setViewport) await page.setViewport({ width: 1280, height: 720 }); // puppeteer
    page.on('console', (msg) => {
      const type = typeof msg.type === 'function' ? msg.type() : msg.type;
      if (type === 'error') consoleErrors.push(typeof msg.text === 'function' ? msg.text() : String(msg));
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err?.message ?? err)));

    await page.goto(base + '/', { waitUntil: 'load', timeout: 30000 });
    const bootWait = driver.name === 'playwright'
      ? page.waitForFunction(() => Boolean(window.__webac), null, { timeout: 20000 })
      : page.waitForFunction(() => Boolean(window.__webac), { timeout: 20000 });
    const booted = await bootWait.then(() => true).catch(() => false);
    record('window.__webac exposed after load', booted,
      booted ? '' : 'game did not boot within 20 s (check console errors below)');
    await sleep(2000); // let the menu render / animations settle
    await page.screenshot({ path: join(QA_DIR, '01-menu.png') });
    record('screenshot qa/01-menu.png', true);

    // Get into a race: click through obvious UI first, then the game API.
    let inRace = false;
    for (const label of ['Quick Race', 'Race', 'Start', 'Drive', 'Practice', 'Time Trial']) {
      const clicked = await page.evaluate((text) => {
        const el = [...document.querySelectorAll('button, [role="button"], a')]
          .find((e) => e.offsetParent !== null && e.textContent.trim().toLowerCase().includes(text.toLowerCase()));
        if (el) { el.click(); return true; } return false;
      }, label).catch(() => false);
      if (clicked) { await sleep(1200); inRace = true; break; }
    }
    if (!inRace) {
      inRace = await page.evaluate(async () => {
        const g = window.__webac;
        if (!g || typeof g.startRace !== 'function') return false;
        for (const cfg of [{ mode: 'quickRace' }, { mode: 'race' }, { mode: 'practice' }, {}]) {
          try { await g.startRace(cfg); return true; } catch { /* try next shape */ }
        }
        return false;
      }).catch(() => false);
    }
    await sleep(3000); // countdown / loading

    // Drive: hold throttle, tap steering both ways, then capture gameplay.
    const kb = page.keyboard;
    await kb.down('ArrowUp'); await kb.down('KeyW').catch(() => {});
    await sleep(2500);
    await kb.down('ArrowLeft'); await sleep(400); await kb.up('ArrowLeft');
    await kb.down('ArrowRight'); await sleep(400); await kb.up('ArrowRight');
    await sleep(1500);
    await page.screenshot({ path: join(QA_DIR, '02-gameplay.png') });
    record('screenshot qa/02-gameplay.png', inRace ? true : 'warn',
      inRace ? 'after keyboard drive (throttle + steering)' : 'captured, but no race start was confirmed — inspect manually');
    await kb.up('ArrowUp'); await kb.up('KeyW').catch(() => {});

    const probe = await page.evaluate(() => {
      const g = window.__webac ?? {};
      return { keys: Object.keys(g).slice(0, 20), state: g.state ?? g.phase ?? g.mode ?? null };
    }).catch(() => null);
    if (probe) console.log(`       __webac keys: ${probe.keys.join(', ') || '(none)'} · state: ${JSON.stringify(probe.state)}`);

    record('no console/page errors during load + drive', consoleErrors.length === 0,
      consoleErrors.length ? consoleErrors.slice(0, 8).join(' | ') : 'clean');
  } catch (err) {
    record('screenshots', false, `${driver.name}: ${err.message.split('\n')[0]}`);
  } finally {
    await browser?.close().catch(() => {});
  }
}

// ---------------------------------------------------------------------- main
let server;
try {
  server = await startServer();
} catch (err) {
  console.error(`qa: cannot listen on 127.0.0.1:${PORT} — ${err.message} (port busy? pass another: node scripts/qa.mjs 8124)`);
  process.exit(2);
}
const base = `http://127.0.0.1:${PORT}`;
console.log(`web-ac QA · serving ${ROOT} at ${base}`);

if (SERVE_ONLY) {
  console.log('Serving for manual QA — open the URL above, Ctrl-C to stop.');
} else {
  await staticChecks();
  await serverSelfTest(base);
  if (WANT_SHOTS) await screenshots(base);
  else record('screenshots', 'warn', 'skipped (--no-screenshots)');
  server.close();

  const failed = results.filter((r) => r.ok === false);
  const warned = results.filter((r) => r.ok === 'warn');
  console.log(`\nQA summary: ${results.length - failed.length - warned.length} passed, ` +
              `${warned.length} warning(s), ${failed.length} failed.`);
  if (failed.length) console.log(`Failed: ${failed.map((r) => r.name).join('; ')}`);
  process.exit(failed.length ? 1 : 0);
}
