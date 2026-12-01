/* Shared rules for reading and checking the drug spreadsheet.
   Used in two places, so both follow exactly the same rules:
     - index.html (the app in the browser) loads it with a <script> tag
     - scripts/refresh-backup.mjs (the weekly backup refresh) imports it
   If the Sheet's data looks damaged, both keep the last good copy instead. */
(function (root) {
  // Spreadsheet header -> field name. Matching ignores case, spaces and "(Tier n)".
  const COLS = {
    generic: 'generic', brand: 'brand', drugclass: 'cls', bodysystem: 'sys', route: 'route',
    controlledsubstance: 'ctrl', cpl: 'cpl', fdaindication1: 'ind1', fdaindication2: 'ind2',
    mechanismofaction: 'moa', dosageforms: 'forms', monitoring: 'mon',
    boxedwarning: 'boxed', contraindications: 'contra', adverseeffects: 'ae', patientcounseling: 'coun',
    rems: 'rems', nioshhazardousdrug: 'niosh', niosh: 'niosh',
    facultyreviewed: 'reviewed',
  };
  // Every field the app shows. If any is missing, the data is treated as damaged.
  const REQUIRED = {
    generic: 'Generic', brand: 'Brand', cls: 'Drug Class', sys: 'Body System', route: 'Route',
    ctrl: 'Controlled Substance', cpl: 'CPL', ind1: 'FDA Indication 1', ind2: 'FDA Indication 2',
    moa: 'Mechanism of Action', forms: 'Dosage Forms', mon: 'Monitoring',
    boxed: 'Boxed Warning', contra: 'Contraindications', ae: 'Adverse Effects', coun: 'Patient Counseling',
    rems: 'REMS', niosh: 'NIOSH Hazardous Drug', reviewed: 'Faculty Reviewed',
  };
  const MIN_DRUGS = 50;        // never accept fewer drugs than this
  const MAX_DROP = 0.2;        // ...or a drop of more than 20% compared with the saved copy

  const normHead = h => String(h).toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // Reads CSV text (handles quotes, commas and line breaks inside cells).
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim() !== ''));
  }

  // Which column holds which field: { generic: 0, brand: 1, ... }
  function columnIndex(head) {
    const idx = {};
    (head || []).forEach((h, i) => { const f = COLS[normHead(h)]; if (f && !(f in idx)) idx[f] = i; });
    return idx;
  }

  // Reads one row as { field: text }.
  const cellGetter = (idx, r) => f => (f in idx ? String(r[idx[f]] == null ? '' : r[idx[f]]).trim() : '');

  // Rows that actually contain a drug (a Generic name).
  function drugRows(head, rows) {
    const idx = columnIndex(head);
    if (!('generic' in idx)) return [];
    return (rows || []).filter(r => cellGetter(idx, r)('generic'));
  }

  // Gives each drug a card ID. Students' saved progress is stored under these IDs,
  // so the rule must not change: the generic name, plus the brand if the generic repeats.
  function cardIds(head, rows) {
    const idx = columnIndex(head), seen = new Set(), ids = [];
    for (const r of drugRows(head, rows)) {
      const get = cellGetter(idx, r);
      let id = slug(get('generic'));
      if (seen.has(id)) id = slug(get('generic') + ' ' + (get('brand') || ids.length));
      seen.add(id); ids.push(id);
    }
    return ids;
  }

  // Returns a list of problems in plain words (an empty list means the data looks fine).
  // previousCount = how many drugs the saved copy has, to catch a sudden large drop.
  function checkDrugTable(head, rows, opts) {
    const o = opts || {}, problems = [], idx = columnIndex(head);
    const missing = Object.keys(REQUIRED).filter(f => !(f in idx)).map(f => '"' + REQUIRED[f] + '"');
    if (missing.length) problems.push('Missing column' + (missing.length > 1 ? 's' : '') + ': ' + missing.join(', ') + '.');
    const count = drugRows(head, rows).length;
    if (count < MIN_DRUGS) problems.push('Only ' + count + ' drugs found; at least ' + MIN_DRUGS + ' are expected.');
    else if (o.previousCount && !o.allowShrink && count < o.previousCount * (1 - MAX_DROP))
      problems.push('Only ' + count + ' drugs found, down from ' + o.previousCount + ' in the saved copy (a drop of more than ' + Math.round(MAX_DROP * 100) + '%).');
    const ids = cardIds(head, rows), dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dup.length) problems.push('Two or more rows would get the same card ID: ' + [...new Set(dup)].join(', ') + '. Give them different Generic or Brand names.');
    return problems;
  }

  const api = { COLS, REQUIRED, MIN_DRUGS, MAX_DROP, normHead, slug, parseCSV, columnIndex, cellGetter, drugRows, cardIds, checkDrugTable };
  root.RxRules = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
