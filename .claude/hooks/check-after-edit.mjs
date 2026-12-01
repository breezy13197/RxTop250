#!/usr/bin/env node
// Runs AFTER Claude edits a file. If the file is part of the app or its data rules,
// it runs the quick checks right away, so a typo is caught before it reaches students:
//   - any app/script file  -> the syntax check (tests/static/check-syntax.mjs)
//   - lib/ or scripts/     -> also the data-rule tests (tests/data)
//   - index.html / refresh script -> also confirms both still use the same Google Sheet ID
// Exit code 2 = show Claude the problem so it fixes it.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

let raw = '';
process.stdin.on('data', c => (raw += c));
process.stdin.on('end', () => {
  let input = {};
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const file = String((input.tool_input || {}).file_path || '');
  if (!file) process.exit(0);
  const rel = relative(root, file).replace(/\\/g, '/');

  const isApp = rel === 'index.html' || /^(lib|scripts|tests)\/.*\.(m?js)$/.test(rel);
  if (!isApp) process.exit(0);

  const problems = [];
  const run = (label, args) => {
    const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
    if (r.status !== 0) problems.push(label + ' failed:\n' + ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-30).join('\n'));
  };

  run('Syntax check (tests/static/check-syntax.mjs)', ['tests/static/check-syntax.mjs']);
  if (/^(lib|scripts|tests\/data)\//.test(rel) || rel === 'tests/helpers.mjs') run('Data-rule tests (tests/data)', ['--test', ...readdirSync(join(root, 'tests/data')).filter(f => f.endsWith('.test.mjs')).map(f => 'tests/data/' + f)]);

  if (rel === 'index.html' || rel === 'scripts/refresh-backup.mjs') {
    const id = f => (readFileSync(join(root, f), 'utf8').match(/SHEET_ID\s*=\s*'([^']+)'/) || [])[1];
    const a = id('index.html'), b = id('scripts/refresh-backup.mjs');
    if (a !== b) problems.push(`The Google Sheet ID differs: index.html has "${a}" but scripts/refresh-backup.mjs has "${b}". They must match.`);
  }

  if (problems.length) { console.error(problems.join('\n\n')); process.exit(2); }
  process.exit(0);
});
