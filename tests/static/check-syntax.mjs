// Checks that every piece of JavaScript in the site can be read by a browser/Node
// (catches typos like a missing bracket before they reach students).
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

let failed = false;
const check = (name, code) => {
  try { new vm.Script(code, { filename: name }); console.log('ok   ' + name); }
  catch (e) { failed = true; console.error('FAIL ' + name + '\n' + e.stack.split('\n').slice(0, 4).join('\n')); }
};

// 1. The <script> blocks written directly inside index.html
const html = readFileSync('index.html', 'utf8');
[...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].forEach((m, i) => check('index.html inline script #' + (i + 1), m[1]));

// 2. Plain script files the page loads (also make sure every <script src> file exists)
for (const [, src] of html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)) {
  if (/^https?:/.test(src)) continue;
  check(src, readFileSync(src, 'utf8'));
}

// 3. Node module scripts
for (const f of ['scripts/refresh-backup.mjs']) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status) { failed = true; console.error('FAIL ' + f + '\n' + r.stderr); } else console.log('ok   ' + f);
}

// 4. The backup file must contain real data the app can use
globalThis.window = globalThis;
vm.runInThisContext(readFileSync('lib/drug-rules.js', 'utf8'));
vm.runInThisContext(readFileSync('data/drugs-backup.js', 'utf8'));
const b = globalThis.RX_BACKUP;
if (!b || !Array.isArray(b.head) || !Array.isArray(b.rows) || !b.snapshot) { failed = true; console.error('FAIL data/drugs-backup.js does not set window.RX_BACKUP = { snapshot, head, rows }'); }
else console.log('ok   data/drugs-backup.js has ' + b.rows.length + ' rows (snapshot ' + b.snapshot + ')');

process.exit(failed ? 1 : 0);
