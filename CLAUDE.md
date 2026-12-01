# Rx Flashcards: notes for Claude

Drug flashcards for pharmacy students. The app is one plain HTML file (`index.html`) with no build step. Faculty edit the drug data in a Google Sheet, and the app reads that Sheet live each time it opens. `README.md` is the full guide, written for faculty who are not programmers.

## The person you're working with
- They are not a programmer. Explain what you're doing and why in plain language, and avoid jargon (or define it the first time).
- Use American English (color, practice, organize), in code comments as well as prose.
- README changes follow the existing style: plain words, numbered steps, short *Background:* notes that explain the why.

## Map of the project
| Path | What it is |
|---|---|
| `index.html` | The whole app: HTML, styles and one large inline `<script>`. Its sections are marked with `=====` banner comments. |
| `lib/drug-rules.js` | Shared rules for reading the Sheet: header → field mapping (`COLS`), required columns (`REQUIRED`), CSV parsing, card IDs and the safety checks. Used by **both** the app and the backup refresh script. |
| `data/drugs-backup.js` | Offline copy of the Sheet. **Generated. Never edit it by hand** (a hook blocks this). To rebuild it: `node scripts/refresh-backup.mjs`. |
| `scripts/refresh-backup.mjs` | Downloads the Sheet, runs the checks, rewrites the backup. `CHECK_ONLY=1` only checks. |
| `tests/static/` | Syntax check of every script (`npm run test:static`). |
| `tests/data/` | Node tests of the rules and the refresh, using small CSV fixtures (`npm run test:data`). |
| `tests/browser/` | Playwright smoke tests at desktop and phone sizes, with the Sheet replaced by fake responses (`npm run test:browser`). |
| `.github/workflows/` | CI (`ci.yml`), the weekly backup refresh, and the daily live-Sheet check. |

## Commands
- `npm ci`: install the test tools (needed once per fresh checkout).
- `npm test`: all three checks. Run it before saying a change is done.
- `npm run test:static` / `npm run test:data` / `npm run test:browser`: one at a time.
- Playwright: always pass `--trace off` (the npm script already does).

## Rules that must not be broken
1. **Card IDs never change.** `cardIds()` in `lib/drug-rules.js` decides each drug's ID, and students' saved progress is stored under those IDs. Changing the rule wipes everyone's progress.
2. **localStorage key names never change** (`rxcards-skills`, `rxcards-lists`, `rxcards-activelist`, `rxcards-courselists`, `rxcards-tiers`, `rxcards-front`). They are listed in README section 10.
3. **The Sheet ID appears twice**: `SHEET_ID` in `index.html` and in `scripts/refresh-backup.mjs`. Change both together (a hook warns if they differ).
4. **Keep the CI job names** `static-validation`, `drug-data-validation` and `browser-smoke` unchanged. They are the required checks in `.github/rulesets/protect-main.json`.
5. **Don't add a build step, framework or runtime dependency.** The site must keep working when the files are opened as-is from GitHub Pages. `package.json` only holds test tools.
6. **A new Sheet column is optional unless faculty say otherwise.** Add it to `COLS`, not `REQUIRED`. Anything in `REQUIRED` that is missing from the Sheet makes the app fall back to the saved copy, and makes the daily check fail.
7. **Tier 2/3 drug content is an AI draft awaiting faculty review.** Don't present it as verified, and don't edit drug facts in code. Content lives in the Google Sheet.
8. **The README is user documentation.** When behavior changes, update the matching README section in the same change.

## How a Sheet column reaches the screen
Sheet header → `COLS` in `lib/drug-rules.js` (header text is normalized: lowercase, no spaces, `(...)` removed) → `buildDrugs()` in `index.html` puts it on each drug object → `backSections()` (card back), the Browse badges, and optionally `QUIZ_FIELDS` / `SKILLS`. Use `/add-sheet-column` for this.

## Project skills and agents
- `/add-sheet-column <column name>, <tier>`: shows a new Sheet column in the app, end to end.
- `/check-everything`: runs every check and explains the results in plain language.
- `student-ux-reviewer` agent: reviews a change for phone layout, contrast, keyboard use and wording, with screenshots.
