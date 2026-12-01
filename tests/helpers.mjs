// Small helpers shared by the tests.
import { readFileSync } from 'node:fs';

export const BACKUP_PATH = new URL('../data/drugs-backup.js', import.meta.url);

// Reads data/drugs-backup.js as { snapshot, head, rows }.
export function loadBackup(path = BACKUP_PATH) {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^window\.RX_BACKUP\s*=\s*/, '').replace(/;\s*$/, ''));
}

// Turns a table back into CSV text, quoting cells the way Google Sheets does.
export function toCSV(head, rows) {
  const cell = v => /[",\r\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  return [head, ...rows].map(r => r.map(cell).join(',')).join('\n') + '\n';
}
