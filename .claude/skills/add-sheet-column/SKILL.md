---
name: add-sheet-column
description: Show a new Google Sheet column (for example "Drug Interactions" or "Usual Adult Dose / Max Dose") on the flashcards, in Browse, and optionally in the quiz, updating the rules, tests and README together.
argument-hint: "<Sheet column header>, <Tier 1|2|3> [, quiz]"
disable-model-invocation: true
---

# Add a Google Sheet column to the app

Arguments: `$ARGUMENTS`. Expected form: the exact Sheet header, the tier, and optionally the word `quiz`. Example: `Drug Interactions, Tier 3, quiz`.

The person running this is not a programmer. Before each step, say in one plain sentence what you are about to change and why. At the end, give a short plain-language summary.

## 0. Check the inputs
- If the header or the tier is missing, ask for it (use AskUserQuestion with Tier 1 / Tier 2 / Tier 3 options). Don't guess the tier: faculty decide it.
- Confirm that the header exists: look in `head` at the start of `data/drugs-backup.js` (read only; never edit that file). If the Google Sheets connector is available, you can also read row 1 of the "Drugs" tab of Sheet `1MGGz9hqHF-PTv-Z35NzGfuIi7Hp5WAvj5cSWiv6emis`. If the header isn't there, stop and say so.
- Pick a short field name (2–6 lowercase letters, not already a value in `COLS`), such as `ddi`, `dose`, `renal`, `antidote`, `storage`, `rxotc` or `beers`.

## 1. `lib/drug-rules.js`: teach the rules the header
- Add `normalizedheader: 'field'` to `COLS`. Normalized = lowercase, everything in `(...)` removed, and only a–z/0–9 kept. For example, "Usual Adult Dose / Max Dose" → `usualadultdosemaxdose`. Check it with `RxRules.normHead`.
- **Do not add it to `REQUIRED`** unless the person explicitly asks. A required column that's missing from the Sheet blocks live data for every student.

## 2. `index.html`: put it on the cards
- `buildDrugs()`: add `field: get('field')` to the object pushed for each drug.
- `backSections(d)`: add `{ label: '<Friendly label>', text: d.field }` to the chosen tier's `fields` list, at a sensible spot (safety items next to the other safety items, and so on).
- Browse search (the `.filter(d => !q || [...]` line in the Browse section): add the field only if students would plausibly search for it. Usually leave it out.
- If `quiz` was requested: add an entry to `QUIZ_FIELDS` with the right `tier`, an existing `skill` from `SKILLS` (don't invent new skills; changing `SKILLS` affects saved progress), a `fwd` question (or `null` if the text would be too generic to identify one drug), and an `inv` question.
- Follow the existing code style: inline styles, the template-string helpers, and `esc()` for any text that comes from the Sheet.

## 3. Tests
- `tests/data/rules.test.mjs`: add a test that the header (with and without a "(Tier n)" suffix) maps to the new field via `RxRules.columnIndex`.
- `tests/browser/smoke.spec.mjs`: if practical, extend the flip test (or add one) to check that the new label shows on a card back for a drug that has a value, with the right tier switched on.
- Never change the card-ID rule or a localStorage key name.

## 4. README
- Section 3 (tiers table): add the item to its tier's row.
- Section 4: remove the column from the "Gray-header columns (not shown in the app yet)" list and from section 5's matching note if it applies.
- If the column now feeds the quiz, add it to section 8 where it fits.
- Remind the person that the Sheet header can now be recolored from gray to the tier's color (Tier 1 purple, Tier 2 teal, Tier 3 red). That is done in the Sheet, not here.

## 5. Check and report
- Run `npm test` (run `npm ci` first if `node_modules` is missing). Fix anything that fails.
- Optionally ask the `student-ux-reviewer` agent to look at a card back with the new field on a phone-size screen. This matters most for long text.
- Summarize in plain language: what students will now see, where, under which tier, whether it's in the quiz, and that the content is still marked as an AI draft until faculty review it.
