// boot-audit.mjs — static boot-payload audit (round2 T10-A5). No browser.
// Walks the real module graph from index.html -> src/main.js (static +
// boot-path dynamic imports, 'three' via the importmap), adds the assets
// preloadAssets() fetches, and reports requests/bytes to menu for two
// scenarios: preload blocking (awaited) vs deferred (background).
// Wire bytes = gzip-9 of each file (GitHub Pages gzip/brotli ballpark;
// jpg/hdr/glb/wasm barely compress). Run: node qa/round2/drive/boot-audit.mjs
import { readFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p) => readFileSync(join(ROOT, p));
const size = (p) => { const b = read(p); return { raw: b.length, gz: gzipSync(b, { level: 9 }).length }; };
const kb = (n) => (n / 1024).toFixed(1) + ' KiB';
const mb = (n) => (n / 1048576).toFixed(2) + ' MiB';

// ---- index.html refs -------------------------------------------------------
const indexHtml = read('index.html').toString('utf8');
const importmap = JSON.parse(indexHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
const htmlRefs = [...indexHtml.matchAll(/<(?:link|script)[^>]+(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
const css = htmlRefs.filter((r) => r.endsWith('.css')).map((r) => r.replace(/^\.\//, ''));
const entry = htmlRefs.find((r) => r.endsWith('main.js')).replace(/^\.\//, '');

// ---- module graph ----------------------------------------------------------
function importsOf(file) {
  const src = read(file).toString('utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')           // block comments (vendor docs)
    .replace(/^\s*\/\/.*$/gm, '');              // line comments
  const statik = new Set(), dynamic = new Set();
  for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/g)) statik.add(m[1]);
  for (const m of src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) dynamic.add(m[1]);
  return { statik: [...statik], dynamic: [...dynamic] };
}
const resolve = (from, spec) => {
  if (importmap.imports[spec]) return importmap.imports[spec].replace(/^\.\//, '');
  if (!spec.startsWith('.')) return null; // bare specifier w/o importmap entry
  return normalize(join(dirname(from), spec));
};
const depth = new Map([[entry, 0]]);
const queue = [entry];
const unresolved = [];
const lazyDynamics = []; // dynamic imports outside main.js: fetched later, non-blocking
while (queue.length) {
  const f = queue.shift();
  const { statik, dynamic } = importsOf(f);
  // Only main.js dynamics are on the boot-to-menu path; others (cameraEffects
  // in CameraRig ctor, hud touchControls, setupScreen->physics/setup) fire
  // later / fire-and-forget and must not inflate the menu payload.
  if (f !== entry) for (const spec of dynamic) lazyDynamics.push(`${f} -> ${spec}`);
  for (const spec of [...statik, ...(f === entry ? dynamic : [])]) {
    const r = resolve(f, spec);
    if (!r || !existsSync(join(ROOT, r))) { unresolved.push(`${f} -> ${spec}`); continue; }
    if (!depth.has(r)) { depth.set(r, depth.get(f) + 1); queue.push(r); }
  }
}
const modules = [...depth.keys()];

// ---- preload assets (asserted against assetLoader.js source) ---------------
const loader = read('src/world/assetLoader.js').toString('utf8');
const sunsetOnly = /jobs\.push\(\{ label: 'sky sunset'/.test(loader)
  && !/ensureHDRI\('(day|night|overcast)'\)/.test(loader.split('export function ensureHDRI')[0]);
const texSets = ['grass', 'asphalt', 'gravel'].flatMap((n) =>
  ['diff', 'nor', 'arm'].map((k) => `assets/tex/${n}_${k}.jpg`));
const preloadAssets = [
  'assets/sky/sunset.hdr', ...texSets, 'assets/models/ferrari.glb',
  'vendor/draco/draco_wasm_wrapper.js', 'vendor/draco/draco_decoder.wasm', // DRACOLoader wasm path
];
for (const p of preloadAssets) {
  if (!existsSync(join(ROOT, p))) throw new Error('missing preload asset ' + p);
}
const lazyHdris = ['day', 'night', 'overcast'].map((n) => `assets/sky/${n}.hdr`);

// ---- absolute-path scan (subpath deploy safety) ----------------------------
const absHits = [];
for (const f of ['index.html', ...modules]) {
  const src = read(f).toString('utf8');
  for (const m of src.matchAll(/(?:href|src)="\/(?!\/)|from\s+['"]\/|import\(\s*['"]\/|fetch\(\s*['"]\/|url\(\s*['"]?\//g)) {
    absHits.push(`${f}: ${m[0]}`);
  }
}

// ---- totals ----------------------------------------------------------------
const sum = (files) => files.reduce((a, f) => {
  const s = size(f); return { n: a.n + 1, raw: a.raw + s.raw, gz: a.gz + s.gz };
}, { n: 0, raw: 0, gz: 0 });
const code = sum(['index.html', ...css, ...modules]); // html+css+all boot JS
const assets = sum(preloadAssets);
const lazy = sum(lazyHdris);
const mainSrc = read(entry).toString('utf8');
const awaited = /await\s+preloadAssets\(/.test(mainSrc);
const secs = (bytes, mbps) => (bytes * 8 / (mbps * 1e6)).toFixed(2) + 's';

console.log('WEB-AC boot audit (static; wire = gzip-9)');
console.log(`index refs: ${htmlRefs.join(', ')}`);
console.log(`importmap: ${JSON.stringify(importmap.imports)}`);
console.log(`module graph: ${modules.length} JS files, max discovery depth ${Math.max(...depth.values())}, unresolved: ${unresolved.length ? unresolved.join('; ') : 'none'}`);
console.log(`lazy dynamic imports (not to menu): ${lazyDynamics.join('; ') || 'none'}`);
console.log(`preloadAssets awaited in main.js: ${awaited} | sunset-only HDRI preload: ${sunsetOnly}`);
console.log(`absolute-path refs in boot graph: ${absHits.length ? absHits.join('; ') : 'none'}`);
console.log('');
console.log(`CODE to menu (index+css+${modules.length} modules): ${code.n} req, ${mb(code.raw)} raw, ${mb(code.gz)} wire`);
console.log(`PRELOAD assets:                       ${assets.n} req, ${mb(assets.raw)} raw, ${mb(assets.gz)} wire`);
console.log(`BLOCKING total (before):              ${code.n + assets.n} req, ${mb(code.raw + assets.raw)} raw, ${mb(code.gz + assets.gz)} wire`);
console.log(`DEFERRED menu (after):                ${code.n} req, ${mb(code.raw)} raw, ${mb(code.gz)} wire  (+${assets.n} req/${mb(assets.gz)} wire background)`);
console.log(`LAZY HDRIs (day/night/overcast):      ${lazy.n} req, ${mb(lazy.raw)} raw, ${mb(lazy.gz)} wire (on demand only)`);
console.log(`transfer-only @10Mbps: blocking ${secs(code.gz + assets.gz, 10)} vs deferred ${secs(code.gz, 10)} | @50Mbps: ${secs(code.gz + assets.gz, 50)} vs ${secs(code.gz, 50)} (excl. RTT/parse/decode)`);
console.log('');
console.log('Largest boot files (raw / wire):');
const all = [...new Set(['index.html', ...css, ...modules, ...preloadAssets])]
  .map((f) => ({ f, ...size(f), kind: preloadAssets.includes(f) ? 'asset' : 'code' }))
  .sort((a, b) => b.raw - a.raw);
for (const r of all.slice(0, 15)) console.log(`  ${kb(r.raw).padStart(10)} / ${kb(r.gz).padStart(10)}  [${r.kind}] ${r.f}`);
console.log('');
console.log('Module discovery depth (waterfall levels):');
const byDepth = {};
for (const [f, d] of depth) (byDepth[d] ??= []).push(f);
for (const d of Object.keys(byDepth).sort((a, b) => a - b)) {
  const s = sum(byDepth[d]);
  console.log(`  depth ${d}: ${s.n} files, ${kb(s.raw)} raw — ${byDepth[d].slice(0, 6).join(', ')}${s.n > 6 ? ', …' : ''}`);
}
console.log('');
console.log(JSON.stringify({
  awaited, sunsetOnly, modules: modules.length, maxDepth: Math.max(...depth.values()),
  code, assets, lazy, absHits,
}, null, 1));
