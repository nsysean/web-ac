#!/usr/bin/env node
// WEB-AC integration QA — zero dependencies, never installs anything.
//
//   node scripts/qa.mjs                      static checks + server self-test
//                                            + screenshots if Chrome/a driver
//                                            is available (heavy: coordinator
//                                            serialises browser runs, BRIEF.md)
//   node scripts/qa.mjs --no-screenshots     light: static + server only
//   node scripts/qa.mjs --require-screenshots
//                                            fail if no browser path exists
//   node scripts/qa.mjs --serve-only         serve repo for manual QA
//   node scripts/qa.mjs --port=8124          alternate port (0 = ephemeral)
//   node scripts/qa.mjs --subpath=/web-ac/   Pages subpath to simulate/audit
//   node scripts/qa.mjs --chrome=/path       explicit Chrome/Chromium binary
//   node scripts/qa.mjs --out-dir=qa         screenshot output dir (repo-rel.)
//   node scripts/qa.mjs --timeout=120        screenshot-phase budget, seconds
//   node scripts/qa.mjs --json               also print a QA_JSON summary line
//
// Screenshots (1280x720, loaded via the Pages subpath so root-absolute asset
// paths break here first): qa/01-menu.png, qa/02-select.png (via
// __webac.openSelect/showSelect), qa/03-gameplay.png (via __webac.startRace
// plus real keyboard throttle/steering). Browser path, in order:
//   1. headless Chrome / Edge / Chromium over CDP (--remote-debugging-pipe,
//      no driver needed): --chrome, /opt/meta-chromium/chrome, $CHROME_PATH,
//      then host-installed browsers for process.platform — Windows: Chrome,
//      Edge and Chromium under Program Files, Program Files (x86) and
//      LocalAppData; macOS: /Applications/...; Linux: /usr/bin/..., /snap/bin/;
//   2. playwright / puppeteer / puppeteer-core, only if already importable.
// Nothing is ever installed or downloaded. Absence of any browser is a
// warning (skip), not a failure, unless --require-screenshots.
//
// Exit codes: 0 = pass (warnings allowed) · 1 = a check failed ·
//             2 = usage error / static server could not start.

import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- arguments
const USAGE = `Usage: node scripts/qa.mjs [options] [port]
  --no-screenshots | --static-only   static checks + server self-test only
  --screenshots                      attempt screenshots (the default)
  --require-screenshots              fail instead of skip with no browser
  --serve-only                       serve the repo (root + subpath), Ctrl-C stops
  --port=N | [port]                  default 8123 (or $PORT); 0 = ephemeral
  --subpath=/web-ac/                 GitHub Pages subpath to simulate (default /web-ac/)
  --chrome=/path/to/chrome           explicit Chrome/Chromium (or $CHROME_PATH)
  --out-dir=qa                       screenshot dir, repo-relative or absolute
  --timeout=SECONDS                  screenshot-phase budget (default 120)
  --json                             print a final QA_JSON {...} line
  -h | --help                        this text
Exit codes: 0 pass (warnings allowed) · 1 check failed · 2 usage/server error`;

function usageError(msg) {
  console.error(`qa: ${msg}\n${USAGE}`);
  process.exit(2);
}

const opts = {
  port: undefined, subpath: process.env.QA_SUBPATH || '/web-ac/',
  chrome: '', // --chrome flag only; env is a lower-precedence fallback
  chromeEnv: process.env.CHROME_PATH || process.env.CHROMIUM_PATH || '',
  outDir: 'qa', timeoutSec: 120, json: false,
  serveOnly: false, screenshots: true, requireScreenshots: false,
};
{
  const argv = process.argv.slice(2);
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const eq = arg.indexOf('=');
    const flag = eq > 0 && arg.startsWith('--') ? arg.slice(0, eq) : arg;
    const inlineVal = eq > 0 && arg.startsWith('--') ? arg.slice(eq + 1) : undefined;
    const value = () => {
      if (inlineVal !== undefined) return inlineVal;
      if (i + 1 >= argv.length) usageError(`${flag} needs a value`);
      return argv[++i];
    };
    switch (flag) {
      case '-h': case '--help': console.log(USAGE); process.exit(0); break;
      case '--serve-only': opts.serveOnly = true; break;
      case '--no-screenshots': case '--static-only': opts.screenshots = false; break;
      case '--screenshots': opts.screenshots = true; break;
      case '--require-screenshots': opts.screenshots = true; opts.requireScreenshots = true; break;
      case '--json': opts.json = true; break;
      case '--port': opts.port = value(); break;
      case '--subpath': opts.subpath = value(); break;
      case '--chrome': opts.chrome = value(); break;
      case '--out-dir': opts.outDir = value(); break;
      case '--timeout': opts.timeoutSec = Number(value()); break;
      default:
        if (arg.startsWith('-')) usageError(`unknown option "${arg}"`);
        positional.push(arg);
    }
  }
  if (positional.length > 1) usageError(`expected at most one port, got: ${positional.join(' ')}`);
  if (positional.length === 1) {
    if (opts.port !== undefined) usageError('port given twice (positional and --port)');
    opts.port = positional[0];
  }
  if (opts.serveOnly && (opts.requireScreenshots || !opts.screenshots))
    usageError('--serve-only cannot be combined with screenshot flags');
}
opts.port = Number(opts.port ?? process.env.PORT ?? 8123);
if (!Number.isInteger(opts.port) || opts.port < 0 || opts.port > 65535)
  usageError(`invalid port "${opts.port}" (0-65535; 0 = ephemeral)`);
if (!Number.isFinite(opts.timeoutSec) || opts.timeoutSec < 10 || opts.timeoutSec > 900)
  usageError(`invalid --timeout "${opts.timeoutSec}" (10-900 seconds)`);
{
  let s = String(opts.subpath || '/');
  if (!s.startsWith('/')) s = `/${s}`;
  if (!s.endsWith('/')) s = `${s}/`;
  if (/[\s\\?#]/.test(s) || s.split('/').includes('..'))
    usageError(`invalid --subpath "${opts.subpath}" (want e.g. /web-ac/)`);
  opts.subpath = s;
}
const SUBPATH = opts.subpath;
const OUT_DIR = isAbsolute(opts.outDir) ? opts.outDir : resolve(ROOT, opts.outDir);

// ------------------------------------------------------------------- checks
const results = []; // {name, ok: true|false|'warn', detail}
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  const mark = ok === true ? 'PASS' : ok === 'warn' ? 'WARN' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
}
const list = (items, max = 12) =>
  items.slice(0, max).join('; ') + (items.length > max ? ` … +${items.length - max} more` : '');

// Every file CONTRACT.md assigns to a build team, plus entry points and the
// integration-critical extras that have since landed. Extra files are fine;
// a missing/empty manifest file is an integration break. (.nojekyll is the
// one legitimately empty file: it stops Pages running Jekyll over the repo.)
const MANIFEST = [
  'index.html', 'README.md', '.nojekyll', 'scripts/qa.mjs',
  'vendor/three.module.js', 'vendor/three.core.js', 'src/main.js',
  // B1 Core
  'src/core/game.js', 'src/core/input.js', 'src/core/settings.js', 'src/core/events.js',
  'src/core/utils.js', 'src/core/cameraEffects.js',
  // B2 Physics
  'src/physics/vehicle.js', 'src/physics/tyres.js', 'src/physics/drivetrain.js',
  'src/physics/collision.js', 'tests/physics.test.js',
  // B3 Data + Cars
  'src/data/cars.js', 'src/data/tracks.js', 'src/world/carMesh.js', 'src/world/cockpit.js',
  'src/world/carMeshParts.js',
  // B4 World
  'src/world/track.js', 'src/world/scenery.js', 'src/world/environment.js', 'src/world/skidmarks.js',
  'src/world/particles.js',
  // B5 Race/AI
  'src/race/director.js', 'src/race/ai.js', 'src/race/timing.js', 'src/race/ghost.js',
  'tests/timing.test.js',
  // B6 UI menus
  'src/ui/menu.js', 'src/ui/select.js', 'src/ui/results.js', 'src/ui/settingsScreen.js', 'src/ui/ui.css',
  // B7 HUD
  'src/ui/hud.js', 'src/ui/minimap.js', 'src/ui/apps.js', 'src/ui/deltaBar.js',
  'src/ui/touchControls.js',
  // B8 Audio
  'src/audio/engine.js', 'src/audio/sfx.js', 'src/audio/music.js',
  'src/audio/ambient.js', 'src/audio/audioContext.js',
  // B9 Camera
  'src/core/cameras.js', 'src/race/replay.js', 'src/ui/photoMode.js', 'src/ui/replayUI.js',
  // B10 Integrate
  'tests/smoke.test.js',
];

// Node-testable pure modules must NOT import three, directly or transitively
// (CONTRACT.md) — a transitive hop through ui/world breaks `node --test`
// just as surely as a direct import.
const PURE_PREFIXES = ['src/physics/', 'src/data/'];
const PURE_FILES = new Set(['src/race/modes.js', 'src/race/timing.js']);
const isPure = (r) => PURE_FILES.has(r) || PURE_PREFIXES.some((p) => r.startsWith(p));

const SKIP_DIRS = new Set(['.git', 'node_modules']);
const rel = (p) => relative(ROOT, p).split(sep).join('/');
const posixDir = (r) => (r.includes('/') ? r.slice(0, r.lastIndexOf('/')) : '');
function posixResolve(fromDir, spec) {
  const parts = (fromDir ? fromDir.split('/') : []).concat(spec.split('/'));
  const out = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') { if (!out.length) return null; out.pop(); }
    else out.push(part);
  }
  return out.join('/');
}

async function walk(dir, out = []) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (e.isFile()) out.push(rel(p));
  }
  return out;
}

// Blank out comments (preserving strings, template literals, regex literals
// and line numbers) so import/asset scans don't chase commented-out code —
// several modules document usage with example imports in comments.
function stripComments(src, css = false) {
  const out = src.split('');
  const blank = (i) => { if (out[i] !== '\n') out[i] = ' '; };
  let mode = 'normal'; // normal|sq|dq|tpl|line|block|regex|regexClass
  let prevSig = '';
  const tplDepths = []; // brace depth of each open ${ } interpolation
  for (let i = 0; i < src.length; i++) {
    const c = src[i]; const n = src[i + 1] || '';
    if (mode === 'line') { blank(i); if (c === '\n') mode = 'normal'; continue; }
    if (mode === 'block') {
      blank(i);
      if (c === '*' && n === '/') { blank(i + 1); i++; mode = 'normal'; }
      continue;
    }
    if (mode === 'sq' || mode === 'dq' || mode === 'tpl') {
      const end = mode === 'sq' ? "'" : mode === 'dq' ? '"' : '`';
      if (c === '\\') { i++; continue; }
      if (mode === 'tpl' && c === '$' && n === '{') { tplDepths.push(1); i++; mode = 'normal'; continue; }
      if (c === end || (c === '\n' && mode !== 'tpl')) { mode = 'normal'; prevSig = end; }
      continue;
    }
    if (mode === 'regex' || mode === 'regexClass') {
      if (c === '\\') { i++; continue; }
      if (c === '[' && mode === 'regex') mode = 'regexClass';
      else if (c === ']' && mode === 'regexClass') mode = 'regex';
      else if (c === '/' && mode === 'regex') { mode = 'normal'; prevSig = '/'; }
      else if (c === '\n') mode = 'normal';
      continue;
    }
    // normal
    if (!css && c === '/' && n === '/') { blank(i); blank(i + 1); i++; mode = 'line'; continue; }
    if (c === '/' && n === '*') { blank(i); blank(i + 1); i++; mode = 'block'; continue; }
    if (c === "'" || c === '"' || c === '`') {
      mode = c === "'" ? 'sq' : c === '"' ? 'dq' : 'tpl'; continue;
    }
    if (!css && c === '/' && (prevSig === '' || '(,=:[!&|?{};+-*%<>^~'.includes(prevSig))) {
      mode = 'regex'; continue;
    }
    if (tplDepths.length && c === '{') tplDepths[tplDepths.length - 1]++;
    if (tplDepths.length && c === '}' && --tplDepths[tplDepths.length - 1] === 0) {
      tplDepths.pop(); mode = 'tpl'; continue;
    }
    if (!/\s/.test(c)) prevSig = c;
  }
  return out.join('');
}

const lineAt = (text, index) => text.slice(0, index).split('\n').length;

// All literal module specifiers in a JS source: static import, export-from,
// dynamic import('…'), require('…'). Non-literal dynamic imports are
// reported separately (they cannot be audited statically).
function extractImports(code) {
  const found = [];
  const patterns = [
    ['dynamic', /\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g],
    ['static', /\bimport(?!\s*[(.])\s*(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/g],
    ['export', /\bexport\s+(?:\*|\{[^}]*\})(?:\s+as\s+[\w$]+)?\s*from\s*['"]([^'"]+)['"]/g],
    ['require', /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g],
  ];
  for (const [kind, re] of patterns)
    for (const m of code.matchAll(re))
      found.push({ kind, spec: m[1], line: lineAt(code, m.index) });
  const dynamicNonLiteral = [...code.matchAll(/\bimport\s*\(\s*(?!['"`])/g)]
    .map((m) => lineAt(code, m.index));
  return { found, dynamicNonLiteral };
}

// `node --check` every src/ and tests/ module through a small worker pool.
// Import-graph scanning cannot catch a syntax error in a file whose imports
// happen to resolve, so this pass parses each module with the real runtime.
function checkJsSyntax(files) {
  const failures = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const r = files[next++];
      const res = await new Promise((resolvePromise) => {
        let stderr = '';
        let settled = false;
        const finish = (value) => { if (!settled) { settled = true; resolvePromise(value); } };
        const child = spawn(process.execPath, ['--check', join(ROOT, r)],
          { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
        child.stderr.on('data', (d) => { stderr += d; });
        child.on('error', (err) => finish({ ok: false, msg: err.message }));
        child.on('close', (code) => {
          const lines = stderr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const msg = lines.find((l) => /Error/.test(l)) || lines[0] || `exit code ${code}`;
          finish({ ok: code === 0, msg: msg.slice(0, 160) });
        });
      });
      if (!res.ok) failures.push(`${r} (${res.msg})`);
    }
  };
  const workers = Math.max(1, Math.min(6, files.length));
  return Promise.all(Array.from({ length: workers }, worker)).then(() => failures);
}

async function staticChecks() {
  const allFiles = await walk(ROOT);
  const fileSet = new Set(allFiles);
  const existsRel = (r) => fileSet.has(r) || existsSync(join(ROOT, r));
  const scanFiles = allFiles.filter((r) =>
    r === 'index.html' ||
    (/^(src|tests|vendor)\//.test(r) && /\.(m?js|css)$/.test(r)) ||
    (/^scripts\//.test(r) && /\.m?js$/.test(r) && r !== 'scripts/qa.mjs'));
  const texts = new Map();
  for (const r of scanFiles) texts.set(r, await readFile(join(ROOT, r), 'utf8'));

  // ---- 1. index.html, importmap, entry points ---------------------------
  const html = texts.get('index.html') ?? '';
  record('index.html exists', Boolean(html), html ? '' : 'missing at repo root');
  const importmap = {}; // bare specifier -> target, for resolution below
  if (html) {
    const mapMatch = html.match(/<script[^>]+type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!mapMatch) {
      record('importmap maps "three" to a vendored file', false, 'no <script type="importmap">');
    } else {
      try {
        const map = JSON.parse(mapMatch[1]);
        const problems = [];
        const entries = { ...(map.imports || {}) };
        for (const scope of Object.values(map.scopes || {})) Object.assign(entries, scope);
        for (const [key, target] of Object.entries(entries)) {
          importmap[key] = target;
          if (typeof target !== 'string' || !/^\.\.?\//.test(target))
            problems.push(`"${key}" -> ${JSON.stringify(target)} (not relative; breaks ${SUBPATH})`);
          else {
            const resolved = posixResolve('', target.replace(/[?#].*$/, ''));
            if (!resolved || !existsRel(resolved)) problems.push(`"${key}" -> ${target} (missing)`);
          }
        }
        if (!entries.three) problems.push('no "three" entry');
        record('importmap maps "three" to a vendored file', problems.length === 0,
          problems.length ? list(problems) : `three -> ${entries.three}`);
      } catch (err) {
        record('importmap maps "three" to a vendored file', false, `unparseable JSON: ${err.message}`);
      }
    }
    const moduleSrc = [...html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
      .filter((m) => /type=["']module["']/.test(m[0])).map((m) => m[1]);
    record('index.html loads src/main.js as a module (relative path)',
      moduleSrc.some((s) => s === 'src/main.js' || s === './src/main.js'),
      moduleSrc.length ? `module scripts: ${moduleSrc.join(', ')}` : 'no module script found');
    const base = html.match(/<base[^>]+href=["']([^"']*)["']/i);
    if (base) record('<base href> is relative', /^\.\.?\//.test(base[1]) || base[1] === './',
      `href="${base[1]}"`);
  }

  // ---- 2. manifest existence (+ non-empty) ------------------------------
  const missing = []; const empty = [];
  for (const f of MANIFEST) {
    const st = await stat(join(ROOT, f)).catch(() => null);
    if (!st?.isFile()) missing.push(f);
    else if (st.size === 0 && f !== '.nojekyll') empty.push(f);
  }
  record(`manifest files exist (${MANIFEST.length - missing.length}/${MANIFEST.length})`,
    missing.length === 0 && empty.length === 0,
    [missing.length ? `missing: ${list(missing, 20)}` : '',
     empty.length ? `empty: ${list(empty)}` : ''].filter(Boolean).join(' · ') ||
    'all CONTRACT.md files present and non-empty');

  // ---- 3. syntax pass: node --check on every src/ and tests/ .js file ---
  const syntaxFiles = allFiles
    .filter((r) => /^(src|tests)\//.test(r) && r.endsWith('.js'))
    .sort();
  const syntaxFailures = await checkJsSyntax(syntaxFiles);
  record(`JS syntax pass (node --check, src/ + tests/: ${syntaxFiles.length} files)`,
    syntaxFailures.length === 0,
    syntaxFailures.length
      ? `${syntaxFailures.length}/${syntaxFiles.length} failed: ${list(syntaxFailures, 8)}`
      : `${syntaxFiles.length} files parsed cleanly`);

  // ---- 4. import resolution + module graph ------------------------------
  // Browsers resolve ESM specifiers literally: an extensionless or
  // directory import that Node would forgive is a 404 on Pages, so only an
  // exact file match passes here.
  const graph = new Map(); // file -> Set<file> (relative edges that resolve)
  const dangling = []; const dynamicWarn = [];
  const importmapHas = (spec) => Object.keys(importmap)
    .some((k) => spec === k || (k.endsWith('/') && spec.startsWith(k)));
  for (const [r, raw] of texts) {
    if (!/\.(m?js)$/.test(r)) continue;
    const code = stripComments(raw);
    const { found, dynamicNonLiteral } = extractImports(code);
    for (const line of dynamicNonLiteral) dynamicWarn.push(`${r}:${line}`);
    const edges = new Set();
    for (const { kind, spec, line } of found) {
      const where = `${r}:${line}`;
      if (spec.includes('${')) { dynamicWarn.push(`${where} (${spec})`); continue; }
      const clean = spec.replace(/[?#].*$/, '');
      if (/^\.\.?\//.test(clean)) {
        const target = posixResolve(posixDir(r), clean);
        if (!target) dangling.push(`${where} -> ${spec} (escapes repo root)`);
        else if (existsRel(target)) edges.add(target);
        else if (existsRel(`${target}.js`) || existsRel(`${target}/index.js`))
          dangling.push(`${where} -> ${spec} (extensionless/directory import; browser ESM 404s)`);
        else dangling.push(`${where} -> ${spec} (no such file)`);
      } else if (clean.startsWith('/')) {
        dangling.push(`${where} -> ${spec} (root-absolute; breaks Pages subpath ${SUBPATH})`);
      } else if (/^(https?:)?\/\//.test(clean) || /^(data|blob):/.test(clean)) {
        dangling.push(`${where} -> ${spec} (external import; everything must be vendored)`);
      } else if (importmapHas(clean)) {
        const key = Object.keys(importmap).find((k) => clean === k || (k.endsWith('/') && clean.startsWith(k)));
        const mapped = posixResolve('', String(importmap[key]).replace(/[?#].*$/, ''));
        if (mapped) edges.add(mapped);
      } else if (clean.startsWith('node:') || ['assert', 'fs', 'path', 'url', 'os', 'http', 'child_process'].includes(clean)) {
        if (r.startsWith('src/')) dangling.push(`${where} -> ${spec} (Node builtin in browser code)`);
      } else {
        dangling.push(`${where} -> ${spec} (bare specifier, not in importmap)`);
      }
      if (kind === 'require' && r.startsWith('src/'))
        dangling.push(`${where} require(${spec}) in browser code`);
    }
    graph.set(r, edges);
  }
  record('imports resolve (exact-file ESM, importmap, no bare/absolute/external)',
    dangling.length === 0,
    dangling.length ? list(dangling) : `${scanFiles.filter((f) => /\.(m?js)$/.test(f)).length} JS files scanned`);
  if (dynamicWarn.length)
    record('non-literal dynamic imports (not statically auditable)', 'warn', list(dynamicWarn));

  // ---- 5. pure modules must not reach three, even transitively ----------
  const threeViolations = []; const pureDom = [];
  for (const r of scanFiles.filter((f) => isPure(f) && /\.js$/.test(f))) {
    const seen = new Set([r]); const queue = [[r, r]];
    while (queue.length) {
      const [file, chain] = queue.shift();
      if (/^vendor\/three/.test(file)) { threeViolations.push(chain); continue; }
      for (const next of graph.get(file) || [])
        if (!seen.has(next)) { seen.add(next); queue.push([next, `${chain} -> ${next}`]); }
    }
    const code = stripComments(texts.get(r) || '');
    code.split('\n').forEach((lineText, i) => {
      if (/\b(window|document|localStorage|navigator)\s*\./.test(lineText) && !/typeof/.test(lineText))
        pureDom.push(`${r}:${i + 1}`);
    });
  }
  record('pure modules do not import three (physics/, data/, race/modes.js, race/timing.js, transitive)',
    threeViolations.length === 0,
    threeViolations.length ? list(threeViolations, 6) : 'no path from a pure module to vendor/three');
  if (pureDom.length)
    record('pure modules touch DOM globals (node-testability risk)', 'warn', list(pureDom));

  // ---- 6. relative-path audit for the Pages subpath ---------------------
  // Root-absolute references (/src/…, fetch('/…'), url(/…)) work at a domain
  // root and 404 under /web-ac/ — exactly the deployment we ship to.
  const rootAbsolute = []; const external = []; const assetMissing = [];
  const auditRef = (where, ref, fromDir) => {
    if (!ref || /^(data|blob|mailto|tel|javascript):/.test(ref) || ref.startsWith('#')) return;
    if (/^(https?:)?\/\//.test(ref)) { external.push(`${where} -> ${ref}`); return; }
    if (ref.startsWith('/')) { rootAbsolute.push(`${where} -> ${ref}`); return; }
    if (fromDir !== null) {
      const target = posixResolve(fromDir, ref.replace(/[?#].*$/, ''));
      if (!target) assetMissing.push(`${where} -> ${ref} (escapes repo root)`);
      else if (target && !existsRel(target) && !existsRel(`${target}/index.html`))
        assetMissing.push(`${where} -> ${ref} (no such file)`);
    }
  };
  if (html) {
    const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
    for (const m of noComments.matchAll(/\b(?:src|href|poster|action)\s*=\s*["']([^"']*)["']/gi))
      auditRef(`index.html:${lineAt(noComments, m.index)}`, m[1], '');
  }
  for (const [r, raw] of texts) {
    if (r.endsWith('.css')) {
      const css = stripComments(raw, true);
      const seen = new Set();
      for (const m of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)|@import\s+['"]([^'"]+)['"]/g)) {
        const ref = (m[1] || m[2] || '').trim();
        const key = `${lineAt(css, m.index)}:${ref}`;
        if (!seen.has(key)) { seen.add(key); auditRef(`${r}:${lineAt(css, m.index)}`, ref, posixDir(r)); }
      }
    } else if (/\.(m?js)$/.test(r) && !r.startsWith('vendor/')) {
      const code = stripComments(raw);
      const patterns = [
        /\b(?:fetch|new\s+URL|new\s+Worker|new\s+Audio|new\s+Image)\s*\(\s*['"`]([^'"`]+)['"`]/g,
        /\.(?:src|href|poster|action)\s*=\s*['"`]([^'"`]+)['"`]/g,
        /\blocation(?:\.href)?\s*=\s*['"`]([^'"`]+)['"`]/g,
        /['"`](\/(?:src|vendor|assets|qa|tests|index\.html)[^'"`]*)['"`]/g,
      ];
      const seen = new Set();
      for (const re of patterns)
        for (const m of code.matchAll(re)) {
          const key = `${m.index}:${m[1]}`;
          if (seen.has(key) || m[1].includes('${')) continue;
          seen.add(key);
          // Existence of JS asset strings is not checked (base is the page,
          // not the module); only absoluteness/externality is audited.
          auditRef(`${r}:${lineAt(code, m.index)}`, m[1], null);
        }
    }
  }
  record(`relative-path audit for Pages subpath ${SUBPATH} (no root-absolute refs)`,
    rootAbsolute.length === 0 && assetMissing.length === 0,
    [rootAbsolute.length ? `root-absolute: ${list(rootAbsolute)}` : '',
     assetMissing.length ? `missing assets: ${list(assetMissing)}` : ''].filter(Boolean).join(' · ') ||
    'index.html, CSS url()/@import and JS asset refs are all relative and resolve');
  if (external.length)
    record('external resource references (offline/Pages risk)', 'warn', list(external));

  // ---- 7. reachability from the entry point + stub markers --------------
  const reachable = new Set(['src/main.js']);
  const queue = ['src/main.js'];
  if (html) for (const m of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const t = posixResolve('', m[1].replace(/[?#].*$/, ''));
    if (t && existsRel(t) && !reachable.has(t)) { reachable.add(t); queue.push(t); }
  }
  while (queue.length)
    for (const next of graph.get(queue.shift()) || [])
      if (!reachable.has(next)) { reachable.add(next); queue.push(next); }
  const orphans = scanFiles.filter((r) => r.startsWith('src/') && !reachable.has(r));
  record('every src/ module is reachable from src/main.js', orphans.length ? 'warn' : true,
    orphans.length ? `unwired: ${list(orphans, 20)}` : `${reachable.size} files in the boot graph`);

  const MARKER_RE = /\b(TODO|FIXME|XXX|HACK)\b|not[ -]implemented|stub(?:bed)?\b|placeholder\s+(?:text|art|image|model|code)/i;
  const markers = [];
  for (const [r, raw] of texts) {
    if (r.startsWith('vendor/')) continue;
    raw.split('\n').forEach((lineText, i) => {
      if (MARKER_RE.test(lineText)) markers.push(`${r}:${i + 1}: ${lineText.trim().slice(0, 100)}`);
    });
  }
  record('TODO/stub markers', markers.length ? 'warn' : true,
    markers.length ? `${markers.length} found:\n       ${markers.slice(0, 20).join('\n       ')}${markers.length > 20 ? `\n       … +${markers.length - 20} more` : ''}` : 'none');
}

// ------------------------------------------------------------- static server
// Correct MIME matters most for .js/.mjs (ES modules refuse anything but a
// JavaScript type) and .wasm (streaming compile). The repo is served both at
// / and under the Pages subpath, so manual QA and the screenshot phase load
// exactly what ensy.zip/web-ac/ serves.
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.gif': 'image/gif', '.bmp': 'image/bmp', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.opus': 'audio/opus', '.flac': 'audio/flac', '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.otf': 'font/otf', '.eot': 'application/vnd.ms-fontobject',
  '.xml': 'application/xml; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

async function startServer() {
  const rootReal = await realpath(ROOT).catch(() => ROOT);
  const server = createServer(async (req, res) => {
    const send = (status, headers, body) => {
      res.writeHead(status, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD')
        return send(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain' }, 'Method not allowed');
      // Parse the raw path ourselves: new URL() silently collapses dot
      // segments (incl. %2e%2e), which would hide traversal attempts.
      const rawPath = (req.url || '/').split(/[?#]/)[0];
      let urlPath;
      try { urlPath = decodeURIComponent(rawPath); } catch { return send(400, {}, 'Bad path'); }
      if (urlPath.includes('\0')) return send(400, {}, 'Bad path');
      urlPath = urlPath.replace(/\\/g, '/');
      if (!urlPath.startsWith('/')) urlPath = `/${urlPath}`;
      // Pages subpath mount: /web-ac/… serves the repo root; /web-ac
      // redirects to /web-ac/ so relative URLs resolve under the subpath.
      if (SUBPATH !== '/') {
        if (urlPath === SUBPATH.slice(0, -1))
          return send(301, { Location: SUBPATH }, 'Redirect');
        if (urlPath.startsWith(SUBPATH)) urlPath = `/${urlPath.slice(SUBPATH.length)}`;
      }
      let filePath = resolve(ROOT, `.${urlPath}`);
      if (filePath !== ROOT && !filePath.startsWith(ROOT + sep))
        return send(403, { 'Content-Type': 'text/plain' }, 'Forbidden');
      let st = await stat(filePath).catch(() => null);
      if (st?.isDirectory()) {
        if (!urlPath.endsWith('/'))
          return send(301, { Location: `${rawPath}/` }, 'Redirect');
        filePath = join(filePath, 'index.html');
        st = await stat(filePath).catch(() => null);
      }
      if (!st?.isFile()) return send(404, { 'Content-Type': 'text/plain' }, 'Not found');
      const real = await realpath(filePath).catch(() => filePath);
      if (real !== rootReal && !real.startsWith(rootReal + sep))
        return send(403, { 'Content-Type': 'text/plain' }, 'Forbidden');
      const body = await readFile(filePath);
      const headers = {
        'Content-Type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Last-Modified': st.mtime.toUTCString(),
      };
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (range && (range[1] || range[2])) {
        let start = range[1] ? Number(range[1]) : Math.max(0, body.length - Number(range[2]));
        let end = range[1] && range[2] ? Number(range[2]) : body.length - 1;
        if (start > end || start >= body.length)
          return send(416, { 'Content-Range': `bytes */${body.length}` }, 'Range not satisfiable');
        end = Math.min(end, body.length - 1);
        return send(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${body.length}`,
                           'Content-Length': end - start + 1 }, body.subarray(start, end + 1));
      }
      return send(200, { ...headers, 'Content-Length': body.length }, body);
    } catch (err) {
      if (!res.headersSent) send(500, { 'Content-Type': 'text/plain' }, `Server error: ${err.message}`);
      else res.end();
    }
  });
  await new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(opts.port, '127.0.0.1', resolvePromise);
  });
  return server;
}

function rawGet(port, path) {
  // Raw request line: fetch()/URL would normalise ../ and %2e%2e away
  // client-side and the traversal probe would test nothing.
  return new Promise((resolvePromise) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => {
      res.resume();
      res.on('end', () => resolvePromise({ status: res.statusCode, headers: res.headers }));
    });
    req.on('error', (err) => resolvePromise({ status: 0, headers: {}, error: err.message }));
    req.end();
  });
}

async function serverSelfTest(base, port) {
  const probes = [
    ['GET', SUBPATH, 200, 'text/html'],
    ...(SUBPATH !== '/' ? [['GET', '/', 200, 'text/html']] : []),
    ['GET', `${SUBPATH}src/main.js`, 200, 'text/javascript'],
    ['GET', `${SUBPATH}src/main.js?v=qa`, 200, 'text/javascript'],
    ['GET', `${SUBPATH}vendor/three.module.js`, 200, 'text/javascript'],
    ['GET', `${SUBPATH}vendor/three.core.js`, 200, 'text/javascript'],
    ['GET', `${SUBPATH}src/ui/ui.css`, 200, 'text/css'],
    ['GET', `${SUBPATH}.nojekyll`, 200, null],
    ['HEAD', `${SUBPATH}src/main.js`, 200, 'text/javascript'],
    ['GET', `${SUBPATH}qa-no-such-file-probe`, 404, null],
  ];
  const failures = [];
  for (const [method, path, wantStatus, wantMime] of probes) {
    try {
      const res = await fetch(base + path, { method, redirect: 'manual' });
      const mime = res.headers.get('content-type') || '';
      const body = await res.arrayBuffer();
      if (res.status !== wantStatus) failures.push(`${method} ${path} -> ${res.status}, want ${wantStatus}`);
      else if (wantMime && !mime.includes(wantMime)) failures.push(`${method} ${path} MIME ${mime}, want ${wantMime}`);
      else if (method === 'HEAD' && body.byteLength !== 0) failures.push(`HEAD ${path} returned a body`);
    } catch (err) {
      failures.push(`${method} ${path} -> ${err.message}`);
    }
  }
  if (SUBPATH !== '/') {
    const bare = await rawGet(port, SUBPATH.slice(0, -1));
    if (bare.status !== 301 || bare.headers.location !== SUBPATH)
      failures.push(`GET ${SUBPATH.slice(0, -1)} -> ${bare.status} Location=${bare.headers.location}, want 301 ${SUBPATH}`);
  }
  record(`static server status/MIME (${probes.length + (SUBPATH !== '/' ? 1 : 0)} probes via ${SUBPATH})`,
    failures.length === 0, failures.length ? list(failures) : 'html/js/css MIME, HEAD, query string, 404 and subpath redirect all correct');

  const escapes = [];
  for (const path of ['/../CONTRACT.md', '/%2e%2e%2fCONTRACT.md',
                      `${SUBPATH}%2e%2e%2f%2e%2e%2fetc%2fpasswd`, '/src/../../CONTRACT.md']) {
    const res = await rawGet(port, path);
    if (res.status === 200) escapes.push(`${path} -> 200`);
  }
  record('static server refuses path traversal (raw ../ and %2e%2e probes)',
    escapes.length === 0, escapes.length ? list(escapes) : 'all escapes refused; bound to 127.0.0.1 only');
}

// --------------------------------------------------------------- screenshots
// Optional and heavy (RAM): the coordinator serialises this phase. Primary
// path is headless Chrome spoken to directly over CDP on
// --remote-debugging-pipe (fds 3/4, NUL-delimited JSON) — no playwright/
// puppeteer install needed, just a Chrome binary. A driver package is only
// a fallback, and only if it is already importable. Nothing is installed.
// Host-installed Windows browsers: Chrome, Edge and Chromium under Program
// Files, Program Files (x86) and LocalAppData. Candidates are only probed
// with existsSync inside screenshotPhase(), so --no-screenshots never touches
// (or pays for) a browser binary.
function windowsBrowserCandidates() {
  const roots = [
    process.env.ProgramFiles || 'C:\\Program Files',
    process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
    process.env.LOCALAPPDATA ||
      (process.env.USERPROFILE ? join(process.env.USERPROFILE, 'AppData', 'Local') : ''),
  ].filter(Boolean);
  const browsers = [
    ['Google', 'Chrome', 'Application', 'chrome.exe'],
    ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
    ['Chromium', 'Application', 'chrome.exe'],
  ];
  const out = [];
  for (const root of roots)
    for (const relParts of browsers) out.push(join(root, ...relParts));
  return out;
}
const MACOS_BROWSER_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];
const LINUX_BROWSER_CANDIDATES = [
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable', '/snap/bin/chromium',
];
const CHROME_CANDIDATES = [
  opts.chrome,
  '/opt/meta-chromium/chrome',
  opts.chromeEnv,
  ...(process.platform === 'win32' ? windowsBrowserCandidates() : []),
  ...(process.platform === 'darwin' ? MACOS_BROWSER_CANDIDATES : []),
  ...(process.platform === 'linux' ? LINUX_BROWSER_CANDIDATES : []),
].filter(Boolean);
const CHROME_ARGS = [
  '--no-sandbox', '--disable-dev-shm-usage', '--disable-extensions',
  '--no-first-run', '--mute-audio', '--hide-scrollbars',
  '--window-size=1280,720', '--force-device-scale-factor=1',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--autoplay-policy=no-user-gesture-required',
];
const KEYS = {
  KeyW: ['w', 87], KeyA: ['a', 65], KeyD: ['d', 68], KeyS: ['s', 83],
  ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40],
  ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39],
};

function formatConsoleArgs(args = []) {
  return args.map((a) => a.value !== undefined ? String(a.value)
    : a.description || a.preview?.description || a.type || '').join(' ').trim();
}

// Minimal CDP client over --remote-debugging-pipe.
class CdpPipe {
  constructor(child) {
    this.child = child;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
    this.buffer = Buffer.alloc(0);
    child.stdio[4].on('data', (chunk) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      let cut;
      while ((cut = this.buffer.indexOf(0)) >= 0) {
        const raw = this.buffer.subarray(0, cut).toString('utf8');
        this.buffer = this.buffer.subarray(cut + 1);
        if (!raw) continue;
        let msg;
        try { msg = JSON.parse(raw); } catch { continue; }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolvePromise, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
          else resolvePromise(msg.result || {});
        } else if (msg.method) {
          for (const fn of this.handlers.get(msg.method) || [])
            try { fn(msg.params || {}, msg.sessionId); } catch { /* handler bugs must not kill QA */ }
        }
      }
    });
    const failAll = (err) => {
      for (const { reject } of this.pending.values()) reject(err);
      this.pending.clear();
    };
    child.stdio[4].on('error', failAll);
    child.once('exit', (code) => failAll(new Error(`chrome exited (code ${code})`)));
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  send(method, params = {}, sessionId = undefined, timeoutMs = 30000) {
    const id = this.nextId++;
    return new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timed out after ${timeoutMs} ms`));
      }, timeoutMs);
      this.pending.set(id, {
        resolvePromise: (v) => { clearTimeout(timer); resolvePromise(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      const msg = { id, method, params, ...(sessionId ? { sessionId } : {}) };
      this.child.stdio[3].write(`${JSON.stringify(msg)}\0`, (err) => {
        if (err && this.pending.has(id)) {
          this.pending.delete(id); clearTimeout(timer); reject(err);
        }
      });
    });
  }
}

async function launchCdpChrome(chromePath, sink) {
  let lastError;
  for (const headless of ['--headless=new', '--headless']) {
    const userDataDir = await mkdtemp(join(tmpdir(), 'web-ac-qa-chrome-'));
    const child = spawn(chromePath, [
      headless, ...CHROME_ARGS, '--remote-debugging-pipe',
      `--user-data-dir=${userDataDir}`, 'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
    let stderrTail = '';
    child.stderr.on('data', (d) => { stderrTail = (stderrTail + d).slice(-4096); });
    child.stdout.on('data', () => {});
    const cleanup = async () => {
      if (child.exitCode === null) {
        child.kill('SIGTERM');
        await Promise.race([new Promise((r) => child.once('exit', r)), sleep(3000)]);
        if (child.exitCode === null) child.kill('SIGKILL');
      }
      await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    };
    try {
      const cdp = new CdpPipe(child);
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }, undefined, 20000);
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }, undefined, 20000);
      const send = (method, params, timeoutMs) => cdp.send(method, params, sessionId, timeoutMs);

      // Console / page-error / network capture, armed before navigation.
      cdp.on('Runtime.consoleAPICalled', (p, sid) => {
        if (sid !== sessionId) return;
        const text = formatConsoleArgs(p.args);
        if (p.type === 'error' || p.type === 'assert') sink.errors.push(`console.${p.type}: ${text}`);
        else if (p.type === 'warning') sink.warnings.push(`console.warning: ${text}`);
      });
      cdp.on('Runtime.exceptionThrown', (p, sid) => {
        if (sid !== sessionId) return;
        const d = p.exceptionDetails || {};
        sink.errors.push(`pageerror: ${d.exception?.description || d.text || 'unknown exception'}`);
      });
      cdp.on('Log.entryAdded', (p, sid) => {
        if (sid !== sessionId || p.entry?.level !== 'error' || p.entry?.source === 'network') return;
        sink.errors.push(`log: ${p.entry.text}`);
      });
      cdp.on('Network.responseReceived', (p, sid) => {
        if (sid === sessionId && p.response?.status >= 400)
          sink.errors.push(`HTTP ${p.response.status} ${p.response.url}`);
      });
      cdp.on('Network.loadingFailed', (p, sid) => {
        if (sid === sessionId && !p.canceled && p.errorText && p.errorText !== 'net::ERR_ABORTED')
          sink.errors.push(`network: ${p.errorText} (${p.type || 'resource'})`);
      });
      cdp.on('Page.javascriptDialogOpening', (p, sid) => {
        if (sid === sessionId) send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
      });

      await send('Page.enable'); await send('Runtime.enable');
      await send('Log.enable'); await send('Network.enable');
      await send('Emulation.setDeviceMetricsOverride',
        { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      // Belt and braces: also record window errors in-page, in case one
      // fires between navigation and CDP event delivery.
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.__qaErrors = [];
        addEventListener('error', (e) => window.__qaErrors.push('window.onerror: ' + (e.message || e.type)));
        addEventListener('unhandledrejection', (e) =>
          window.__qaErrors.push('unhandledrejection: ' + ((e.reason && e.reason.message) || e.reason)));` });

      return {
        kind: `headless Chrome via CDP (${chromePath}, ${headless})`,
        async navigate(url) {
          const { errorText } = await send('Page.navigate', { url }, 30000);
          if (errorText) throw new Error(`navigate ${url}: ${errorText}`);
        },
        async evaluate(expression) {
          const { result, exceptionDetails } = await send('Runtime.evaluate',
            { expression, awaitPromise: true, returnByValue: true, userGesture: true }, 60000);
          if (exceptionDetails)
            throw new Error(exceptionDetails.exception?.description || exceptionDetails.text || 'evaluate failed');
          return result?.value;
        },
        async screenshot(path) {
          const { data } = await send('Page.captureScreenshot',
            { format: 'png', fromSurface: true, captureBeyondViewport: false }, 60000);
          await writeFile(path, Buffer.from(data, 'base64'));
        },
        async key(code, down) {
          const [key, vk] = KEYS[code] || [code, 0];
          await send('Input.dispatchKeyEvent', {
            type: down ? 'keyDown' : 'keyUp', key, code,
            windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0,
          });
        },
        async clickCenter() {
          for (const type of ['mousePressed', 'mouseReleased'])
            await send('Input.dispatchMouseEvent',
              { type, x: 640, y: 360, button: 'left', clickCount: 1 });
        },
        async close() {
          await cdp.send('Browser.close', {}, undefined, 3000).catch(() => {});
          await cleanup();
        },
      };
    } catch (err) {
      lastError = new Error(`${err.message}${stderrTail.trim() ? ` — chrome stderr: ${stderrTail.trim().split('\n').slice(-3).join(' | ')}` : ''}`);
      await cleanup();
      // A binary that cannot even start will not do better with the other
      // headless spelling unless the flag itself was rejected; retry once
      // only for flag-shaped failures, otherwise surface the real error.
      if (!/headless|unknown|invalid|unrecognized/i.test(lastError.message)) break;
    }
  }
  throw lastError || new Error('chrome launch failed');
}

// Fallback: playwright / puppeteer(-core), only if already installed.
async function launchDriver(chromePath, sink) {
  for (const name of ['playwright', 'puppeteer', 'puppeteer-core']) {
    let mod;
    try { mod = await import(name); } catch { continue; }
    if (name === 'puppeteer-core' && !chromePath) continue; // needs a binary
    let browser;
    try {
      const launchOpts = { headless: true, args: CHROME_ARGS, ...(chromePath ? { executablePath: chromePath } : {}) };
      browser = name === 'playwright'
        ? await mod.chromium.launch(launchOpts)
        : await (mod.default || mod).launch(launchOpts);
    } catch (err) {
      console.log(`       ${name} imported but launch failed: ${err.message.split('\n')[0]}`);
      continue;
    }
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    if (page.setViewport) await page.setViewport({ width: 1280, height: 720 });
    page.on('console', (msg) => {
      const type = typeof msg.type === 'function' ? msg.type() : msg.type;
      const text = typeof msg.text === 'function' ? msg.text() : String(msg);
      if (type === 'error') sink.errors.push(`console.error: ${text}`);
      else if (type === 'warning') sink.warnings.push(`console.warning: ${text}`);
    });
    page.on('pageerror', (err) => sink.errors.push(`pageerror: ${err?.message ?? err}`));
    page.on('response', (res) => {
      const status = typeof res.status === 'function' ? res.status() : res.status;
      const url = typeof res.url === 'function' ? res.url() : res.url;
      if (status >= 400) sink.errors.push(`HTTP ${status} ${url}`);
    });
    page.on('requestfailed', (req) => {
      const failure = typeof req.failure === 'function' ? req.failure() : null;
      const url = typeof req.url === 'function' ? req.url() : req.url;
      if (failure?.errorText && failure.errorText !== 'net::ERR_ABORTED')
        sink.errors.push(`network: ${failure.errorText} ${url}`);
    });
    await page.evaluateOnNewDocument?.(`
      window.__qaErrors = [];
      addEventListener('error', (e) => window.__qaErrors.push('window.onerror: ' + (e.message || e.type)));
      addEventListener('unhandledrejection', (e) =>
        window.__qaErrors.push('unhandledrejection: ' + ((e.reason && e.reason.message) || e.reason)));`)
      .catch(() => {});
    return {
      kind: `${name}${chromePath ? ` (${chromePath})` : ''}`,
      navigate: (url) => page.goto(url, { waitUntil: 'load', timeout: 30000 }),
      evaluate: (expression) => page.evaluate(expression),
      screenshot: (path) => page.screenshot({ path }),
      key: async (code, down) => {
        try { await (down ? page.keyboard.down(code) : page.keyboard.up(code)); }
        catch { if (code.startsWith('Arrow')) throw new Error(`keyboard ${code} failed`); }
      },
      clickCenter: () => page.mouse.click(640, 360),
      close: () => browser.close().catch(() => {}),
    };
  }
  return null;
}

const STATE_EXPR = `(window.__webac && (window.__webac.state ?? window.__webac.phase ?? window.__webac.mode)) || null`;

async function screenshotPhase(base) {
  const sink = { errors: [], warnings: [] };
  const chromePath = CHROME_CANDIDATES.find((p) => existsSync(p)) || '';
  if (opts.chrome && !existsSync(opts.chrome)) {
    record('screenshots', false, `explicit Chrome not found: ${opts.chrome}`);
    return;
  }
  let page = null;
  let launchFailure = '';
  if (chromePath) {
    try { page = await launchCdpChrome(chromePath, sink); }
    catch (err) { launchFailure = `CDP Chrome (${chromePath}): ${err.message}`; }
  }
  if (!page) {
    page = await launchDriver(chromePath, sink).catch((err) => {
      launchFailure = [launchFailure, `driver: ${err.message}`].filter(Boolean).join(' · ');
      return null;
    });
  }
  if (!page) {
    if (launchFailure)
      record('screenshots', false, `browser present but launch failed — ${launchFailure}`);
    else
      record('screenshots', opts.requireScreenshots ? false : 'warn',
        'skipped — no Chrome/Edge/Chromium binary and no playwright/puppeteer importable (nothing installed)');
    return;
  }
  console.log(`       browser: ${page.kind}`);
  await mkdir(OUT_DIR, { recursive: true });
  const deadline = Date.now() + opts.timeoutSec * 1000;
  const remaining = () => Math.max(0, deadline - Date.now());
  const waitFor = async (expression, timeoutMs, label) => {
    const until = Date.now() + Math.min(timeoutMs, remaining());
    while (Date.now() < until) {
      if (await page.evaluate(`Boolean(${expression})`).catch(() => false)) return true;
      await sleep(250);
    }
    console.log(`       timed out waiting for ${label}`);
    return false;
  };
  const probe = () => page.evaluate(`(() => {
    const g = window.__webac || {};
    const ps = g.playerState || (g.player && g.player.vehicle && g.player.vehicle.state) || {};
    return { state: ${STATE_EXPR}, speedKmh: ps.speedKmh ?? null,
             bootGone: !document.getElementById('boot'),
             canvas: (() => { const c = document.getElementById('game-canvas');
               return c ? c.width + 'x' + c.height : null; })() };
  })()`).catch(() => null);
  const shot = async (file, label) => {
    const path = join(OUT_DIR, file);
    try {
      await page.screenshot(path);
      const buf = await readFile(path);
      const isPng = buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      record(`screenshot ${rel(path)} (${label})`, isPng ? (buf.length < 8192 ? 'warn' : true) : false,
        isPng ? `${(buf.length / 1024).toFixed(0)} KiB${buf.length < 8192 ? ' — suspiciously small, likely blank; eyeball it' : ''}`
              : 'file is not a PNG');
      return isPng;
    } catch (err) {
      record(`screenshot ${rel(path)} (${label})`, false, err.message.split('\n')[0]);
      return false;
    }
  };

  const heldKeys = [];
  const key = async (code, down) => {
    await page.key(code, down).catch(() => {});
    if (down && !heldKeys.includes(code)) heldKeys.push(code);
    if (!down) heldKeys.splice(heldKeys.indexOf(code), 1);
  };
  try {
    // ---- menu (loaded via the Pages subpath, like production) ----------
    await page.navigate(base + SUBPATH);
    const booted = await waitFor('window.__webac', 25000, 'window.__webac');
    record('window.__webac exposed after load', booted,
      booted ? `loaded ${base}${SUBPATH}` : 'game did not boot within 25 s (see console errors)');
    await waitFor(`${STATE_EXPR} === 'menu' || !document.getElementById('boot')`, 10000, 'menu state');
    await sleep(Math.min(1800, remaining()));
    let p = await probe();
    await shot('01-menu.png', `state=${p?.state ?? '?'}`);
    record('menu state reached', p?.state === 'menu' ? true : 'warn',
      `state=${JSON.stringify(p?.state ?? null)} bootGone=${p?.bootGone} canvas=${p?.canvas}`);

    // ---- select ---------------------------------------------------------
    const selectHow = await page.evaluate(`(async () => {
      const g = window.__webac;
      if (!g) return 'no __webac';
      for (const name of ['openSelect', 'showSelect', 'toSelect'])
        if (typeof g[name] === 'function') { await g[name]('race'); return '__webac.' + name + "('race')"; }
      const el = [...document.querySelectorAll('button, [role="button"], a')]
        .find((e) => e.offsetParent !== null &&
          /quick race|race|practice|time trial/i.test(e.textContent || ''));
      if (el) { el.click(); return 'clicked "' + el.textContent.trim().slice(0, 40) + '"'; }
      return 'no select API or menu button found';
    })()`).catch((err) => `evaluate failed: ${err.message.split('\n')[0]}`);
    const inSelect = await waitFor(`${STATE_EXPR} === 'select'`, 8000, 'select state');
    await sleep(Math.min(1200, remaining()));
    p = await probe();
    await shot('02-select.png', `state=${p?.state ?? '?'}`);
    record('select screen reached', inSelect ? true : 'warn',
      `via ${selectHow}; state=${JSON.stringify(p?.state ?? null)}`);

    // ---- gameplay: startRace + real keyboard driving --------------------
    const startHow = await page.evaluate(`(async () => {
      const g = window.__webac;
      if (!g || typeof g.startRace !== 'function') return 'no __webac.startRace';
      const ok = await g.startRace({ mode: 'race', opponents: 5, laps: 3 });
      return 'startRace({mode:"race",opponents:5,laps:3}) -> ' + ok;
    })()`).catch((err) => `evaluate failed: ${err.message.split('\n')[0]}`);
    const inCountdown = await waitFor(
      `['countdown','race'].includes(${STATE_EXPR})`, 25000, 'countdown/race state');
    await page.clickCenter().catch(() => {}); // focus + audio gesture
    const racing = await waitFor(`${STATE_EXPR} === 'race'`, 20000, 'race state (countdown end)');
    await key('ArrowUp', true); await key('KeyW', true);
    await sleep(Math.min(2600, remaining()));
    await key('ArrowLeft', true); await sleep(400); await key('ArrowLeft', false);
    await key('ArrowRight', true); await sleep(400); await key('ArrowRight', false);
    await sleep(Math.min(1600, remaining()));
    p = await probe();
    await shot('03-gameplay.png', `state=${p?.state ?? '?'} speed=${p?.speedKmh ?? '?'} km/h`);
    const speed = typeof p?.speedKmh === 'number' ? p.speedKmh : null;
    record('gameplay reached and car moving under keyboard throttle',
      inCountdown && (racing || p?.state === 'race') && speed !== null && speed > 5 ? true
        : inCountdown ? 'warn' : false,
      `via ${startHow}; state=${JSON.stringify(p?.state ?? null)} speedKmh=${speed === null ? 'n/a' : speed.toFixed(1)}`);
  } catch (err) {
    record('screenshot phase', false, err.message.split('\n')[0]);
  } finally {
    for (const code of [...heldKeys]) await key(code, false);
    const inPage = await page.evaluate('window.__qaErrors || []').catch(() => []);
    if (Array.isArray(inPage)) sink.errors.push(...inPage.map(String));
    await page.close().catch(() => {});
  }
  const errors = [...new Set(sink.errors.map((e) => e.replace(/\s+/g, ' ').slice(0, 300)))];
  const warnings = [...new Set(sink.warnings.map((e) => e.replace(/\s+/g, ' ').slice(0, 200)))];
  record('no console/page/network errors during menu -> select -> gameplay',
    errors.length === 0,
    errors.length ? `${errors.length} error(s):\n       ${errors.slice(0, 8).join('\n       ')}${errors.length > 8 ? `\n       … +${errors.length - 8} more` : ''}` : 'clean');
  if (warnings.length)
    record('console warnings during screenshot phase', 'warn',
      `${warnings.length}: ${list(warnings, 5)}`);
}

// ---------------------------------------------------------------------- main
let server;
try {
  server = await startServer();
} catch (err) {
  console.error(`qa: cannot listen on 127.0.0.1:${opts.port} — ${err.message}` +
    (err.code === 'EADDRINUSE' ? ' (port busy? pass another: node scripts/qa.mjs --port=8124)' : ''));
  process.exit(2);
}
const actualPort = server.address().port;
const base = `http://127.0.0.1:${actualPort}`;
console.log(`web-ac QA · serving ${ROOT} at ${base}/ and ${base}${SUBPATH} (Pages subpath)`);

if (opts.serveOnly) {
  console.log(`Serving for manual QA — open ${base}${SUBPATH} (or ${base}/), Ctrl-C to stop.`);
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 500).unref(); });
} else {
  let exitCode = 0;
  try {
    await staticChecks();
    await serverSelfTest(base, actualPort);
    if (opts.screenshots) await screenshotPhase(base);
    else record('screenshots', 'warn', 'skipped (--no-screenshots)');
  } catch (err) {
    record('QA run completed without an internal error', false, err.stack?.split('\n').slice(0, 3).join(' | ') || err.message);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
  const failed = results.filter((r) => r.ok === false);
  const warned = results.filter((r) => r.ok === 'warn');
  console.log(`\nQA summary: ${results.length - failed.length - warned.length} passed, ` +
              `${warned.length} warning(s), ${failed.length} failed.`);
  if (failed.length) console.log(`Failed: ${failed.map((r) => r.name).join('; ')}`);
  if (opts.json)
    console.log(`QA_JSON ${JSON.stringify({ passed: results.length - failed.length - warned.length,
      warnings: warned.length, failed: failed.length, subpath: SUBPATH,
      results: results.map((r) => ({ name: r.name, ok: r.ok })) })}`);
  exitCode = failed.length ? 1 : 0;
  process.exit(exitCode);
}
