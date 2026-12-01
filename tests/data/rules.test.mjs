// Checks the shared data rules (lib/drug-rules.js) and the committed backup file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import RxRules from '../../lib/drug-rules.js';
import { loadBackup } from '../helpers.mjs';

test('quoted fields: commas, line breaks and doubled quotes inside cells are read correctly', () => {
  const rows = RxRules.parseCSV(readFileSync(new URL('../fixtures/quoted.csv', import.meta.url), 'utf8'));
  assert.equal(rows.length, 3);
  assert.equal(rows[1][1], 'Prinivil®, Zestril®');
  assert.equal(rows[1][2], 'Report swelling of the face, lips or tongue.\nRise slowly from sitting.');
  assert.equal(rows[1][3], 'She said "check potassium"');
  assert.equal(rows[2][0], 'Metoprolol Succinate');
});

test('headers are matched regardless of order, case and "(Tier n)" labels', () => {
  const idx = RxRules.columnIndex(['ROUTE', 'Mechanism of Action (Tier 2)', 'generic']);
  assert.deepEqual(idx, { route: 0, moa: 1, generic: 2 });
});

test('the committed backup passes every check', () => {
  const { head, rows } = loadBackup();
  assert.deepEqual(RxRules.checkDrugTable(head, rows), []);
});

test('every card in the committed backup has its own ID', () => {
  const { head, rows } = loadBackup();
  const ids = RxRules.cardIds(head, rows);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, RxRules.drugRows(head, rows).length);
});

test('a repeated generic name (two semaglutide products) still gets two different card IDs', () => {
  const { head, rows } = loadBackup();
  const ids = RxRules.cardIds(head, rows).filter(id => id.startsWith('semaglutide'));
  assert.ok(ids.length >= 2, 'expected at least two semaglutide cards, found ' + ids.length);
  assert.equal(new Set(ids).size, ids.length);
});

test('rows that would share a card ID are rejected', () => {
  const { head, rows } = loadBackup();
  // Two extra copies of the first drug: the second gets "generic + brand", the third collides with it.
  const problems = RxRules.checkDrugTable(head, [...rows, [...rows[0]], [...rows[0]]]);
  assert.match(problems.join(' '), /same card ID/);
});

test('missing app-used columns are rejected and named', () => {
  const { head, rows } = loadBackup();
  const drop = head.indexOf('Route');
  const problems = RxRules.checkDrugTable(head.filter((_, i) => i !== drop), rows.map(r => r.filter((_, i) => i !== drop)));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Missing column: "Route"/);
});

test('a large drop in the number of drugs is rejected unless allowed', () => {
  const { head, rows } = loadBackup();
  const fewer = rows.slice(0, Math.floor(rows.length * 0.7));
  assert.match(RxRules.checkDrugTable(head, fewer, { previousCount: rows.length }).join(' '), /down from/);
  assert.deepEqual(RxRules.checkDrugTable(head, fewer, { previousCount: rows.length, allowShrink: true }), []);
  // A small, normal change (a few drugs removed) is fine.
  assert.deepEqual(RxRules.checkDrugTable(head, rows.slice(5), { previousCount: rows.length }), []);
});
