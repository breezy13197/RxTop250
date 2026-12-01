---
name: check-everything
description: Run every automatic check for the Rx Flashcards app (the same ones GitHub runs on a pull request), plus a few project-specific safety checks, and explain the results in plain language.
disable-model-invocation: true
---

# Check everything before a pull request

The person running this is not a programmer. Report in plain language: what was checked, whether it passed, and what to do if not. Use ✓ / ✗ for each line.

## Steps

1. **Make sure the test tools are installed.** If there's no `node_modules/@playwright/test` folder, run `npm ci`, and explain that it downloads the testing tools (needed once per fresh copy of the project).

2. **Run the three checks GitHub runs** (the same as `.github/workflows/ci.yml`):
   - `npm run test:static`: the code has no typing mistakes, and the backup file contains real data.
   - `npm run test:data`: the spreadsheet rules handle odd data safely.
   - `npm run test:browser`: the app works in a real browser at desktop and phone sizes.
   Run all three even if one fails, so the person sees the whole picture.
   (The workflow-file checker, actionlint, only runs on GitHub because it needs Docker. Mention that it isn't checked here.)

3. **Project safety checks.** Compare the current branch with `main` (`git fetch origin main` then `git diff origin/main...HEAD`, plus any uncommitted changes from `git status`):
   - `data/drugs-backup.js` was changed by hand (it should only change through `node scripts/refresh-backup.mjs` or the weekly refresh pull request).
   - The job names `static-validation`, `drug-data-validation`, `browser-smoke` are still in `.github/workflows/ci.yml`.
   - `SHEET_ID` is the same in `index.html` and `scripts/refresh-backup.mjs`.
   - The `cardIds` function in `lib/drug-rules.js` and the `rxcards-*` storage key names are unchanged (changing either would erase students' saved progress).
   - No column was added to `REQUIRED` in `lib/drug-rules.js` without a clear reason.
   - **README matches the change:** if the diff changes what students or faculty see or do, check that the matching README section was updated. List any section that looks out of date.

4. **Optional live Sheet check:** offer to run `CHECK_ONLY=1 node scripts/refresh-backup.mjs`. It downloads the real Google Sheet and checks it without changing anything. It needs internet access to docs.google.com. In a Claude Code cloud session, Node must be told to use the session's network proxy, so run it as `CHECK_ONLY=1 NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node scripts/refresh-backup.mjs` (ignore the "experimental" warning). If it reports "could not reach the Google Sheet" anyway, say so; that's a network setting, not a problem with the code. If the drug count differs from the backup, tell the person, since a drop may mean drugs were removed from the Sheet.

5. **Summary.** A short ✓/✗ list. For each ✗, give the cause in one plain sentence and the fix. If everything passed, say the change is ready for a pull request.
