// Rebuilds data/drugs-backup.js from the live Google Sheet.
// Run by the "Refresh drug backup" GitHub Action, or by hand:  node scripts/refresh-backup.mjs
//
// Optional settings (environment variables):
//   CHECK_ONLY=1        only check the Sheet; never change the backup (used by the daily "Check live Sheet" Action)
//   ALLOW_SHRINK=1      accept a drop of more than 20% in the number of drugs (when faculty really removed many)
//   SHEET_CSV_FILE=...  read this local .csv file instead of downloading the Sheet (used by the tests)
//   BACKUP_FILE=...     write to this file instead of data/drugs-backup.js (used by the tests)
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import RxRules from '../lib/drug-rules.js';   // the same checks the app uses in the browser

const SHEET_ID = '1MGGz9hqHF-PTv-Z35NzGfuIi7Hp5WAvj5cSWiv6emis';   // keep in sync with index.html
const SHEET_TAB = 'Drugs';
const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(SHEET_TAB)}`;
const OUT = process.env.BACKUP_FILE ? pathToFileURL(process.env.BACKUP_FILE) : new URL('../data/drugs-backup.js', import.meta.url);
const CHECK_ONLY = process.env.CHECK_ONLY === '1';

const fail = msg => { console.error((CHECK_ONLY ? 'PROBLEM: ' : 'NOT UPDATED: ') + msg); process.exit(1); };

let text;
if (process.env.SHEET_CSV_FILE) text = readFileSync(process.env.SHEET_CSV_FILE, 'utf8');
else {
  const res = await fetch(SHEET_URL).catch(e => fail('could not reach the Google Sheet (' + e.message + ')'));
  if (!res.ok) fail('Google returned HTTP ' + res.status + '. Is the Sheet shared as "Anyone with the link: Viewer"?');
  text = await res.text();
}
const rows = RxRules.parseCSV(text);
const head = rows[0] || [];
const body = RxRules.drugRows(head, rows.slice(1));

// Read the current backup (if any) to compare against.
let old = null;
try { old = JSON.parse(readFileSync(OUT, 'utf8').replace(/^window\.RX_BACKUP\s*=\s*/, '').replace(/;\s*$/, '')); } catch (e) {}
const previousCount = old ? RxRules.drugRows(old.head, old.rows).length : 0;

// Safety checks: never replace a good backup with a broken one.
const problems = RxRules.checkDrugTable(head, body, { previousCount, allowShrink: process.env.ALLOW_SHRINK === '1' });
if (problems.length) fail(problems.join(' ') + ' Leaving the old backup in place.');

// Skip the write if nothing changed (so the Action doesn't open a pull request every week).
if (old && JSON.stringify(old.head) === JSON.stringify(head) && JSON.stringify(old.rows) === JSON.stringify(body)) {
  console.log('No changes: backup already matches the Sheet (' + body.length + ' drugs).');
  process.exit(0);
}
if (CHECK_ONLY) {
  console.log('The Sheet looks fine (' + body.length + ' drugs). It differs from the backup, which the weekly refresh will update.');
  process.exit(0);
}
const snapshot = new Date().toISOString().slice(0, 10);
writeFileSync(OUT, 'window.RX_BACKUP = ' + JSON.stringify({ snapshot, head, rows: body }) + ';\n');
console.log('Backup updated: ' + body.length + ' drugs, snapshot ' + snapshot + '.');
