// Runs scripts/refresh-backup.mjs against local CSV files (no internet needed)
// and checks that a damaged export never replaces the saved backup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import RxRules from '../../lib/drug-rules.js';
import { BACKUP_PATH, loadBackup, toCSV } from '../helpers.mjs';

const SCRIPT = fileURLToPath(new URL('../../scripts/refresh-backup.mjs', import.meta.url));

// Copies the real backup to a temp folder, writes the given CSV, and runs the refresh on them.
function refresh(csv, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rx-refresh-'));
  const backup = join(dir, 'drugs-backup.js'), sheet = join(dir, 'sheet.csv');
  copyFileSync(BACKUP_PATH, backup);
  writeFileSync(sheet, csv);
  const before = readFileSync(backup, 'utf8');
  const run = spawnSync(process.execPath, [SCRIPT], { env: { ...process.env, SHEET_CSV_FILE: sheet, BACKUP_FILE: backup, ...env }, encoding: 'utf8' });
  return { ...run, before, after: readFileSync(backup, 'utf8'), backup };
}
const { head, rows } = loadBackup();

test('an unchanged export leaves the backup byte-for-byte the same', () => {
  const r = refresh(toCSV(head, rows));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /No changes/);
  assert.equal(r.after, r.before);
});

test('a "Generic"-only export (50 rows) is rejected and the backup is kept', () => {
  const r = refresh(toCSV(['Generic'], rows.slice(0, 50).map(x => [x[0]])));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /NOT UPDATED: Missing columns/);
  assert.equal(r.after, r.before);
});

test('a large drop in drugs is rejected and the backup is kept', () => {
  const r = refresh(toCSV(head, rows.slice(0, 120)));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /down from/);
  assert.equal(r.after, r.before);
});

test('ALLOW_SHRINK=1 accepts a real, large removal', () => {
  const r = refresh(toCSV(head, rows.slice(0, 120)), { ALLOW_SHRINK: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(loadBackup(r.backup).rows.length, 120);
});

test('an empty or error page from Google is rejected and the backup is kept', () => {
  const r = refresh('<!DOCTYPE html><html><body>Sign in</body></html>\n');
  assert.equal(r.status, 1);
  assert.equal(r.after, r.before);
});

test('reordered columns are accepted and every drug keeps its card ID', () => {
  const order = head.map((_, i) => i).reverse();
  const r = refresh(toCSV(order.map(i => head[i]), rows.map(x => order.map(i => x[i]))));
  assert.equal(r.status, 0, r.stderr);
  const saved = loadBackup(r.backup);
  assert.deepEqual(RxRules.cardIds(saved.head, saved.rows), RxRules.cardIds(head, rows));
});

test('an edited cell is saved, with quotes and commas intact', () => {
  const edited = rows.map(x => [...x]);
  const ci = head.indexOf('Faculty Notes');
  edited[0][ci] = 'Note with a comma, a "quote", and\na line break';
  const r = refresh(toCSV(head, edited));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Backup updated/);
  assert.equal(loadBackup(r.backup).rows[0][ci], edited[0][ci]);
});

test('CHECK_ONLY=1 never writes the backup', () => {
  const edited = rows.map(x => [...x]); edited[0][head.indexOf('Faculty Notes')] = 'changed';
  const r = refresh(toCSV(head, edited), { CHECK_ONLY: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.after, r.before);
});
