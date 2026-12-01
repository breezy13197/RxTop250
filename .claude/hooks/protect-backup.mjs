#!/usr/bin/env node
// Runs BEFORE Claude edits a file or runs a shell command.
// Stops any hand edit of data/drugs-backup.js: that file is rebuilt from the Google Sheet
// by scripts/refresh-backup.mjs, so a hand edit would be silently lost at the next refresh.
// Exit code 2 = block the action and show Claude the message below.
let raw = '';
process.stdin.on('data', c => (raw += c));
process.stdin.on('end', () => {
  let input = {};
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const t = input.tool_input || {};
  const TARGET = /data[\\/]drugs-backup\.js/;
  let blocked = false;

  if (input.tool_name === 'Bash') {
    const cmd = String(t.command || '');
    // Only commands that would WRITE to the file. Reading it (cat, head, grep) is fine,
    // and so is the refresh script itself, which doesn't name the file.
    blocked = [
      />>?\s*["']?\S*data[\\/]drugs-backup\.js/,                 // > file  or  >> file
      /\b(sed|perl)\b[^|;&]*\s-i[^|;&]*data[\\/]drugs-backup\.js/, // in-place edit
      /\btee\b[^|;&]*data[\\/]drugs-backup\.js/,
      // the file as the last word (the destination), with or without quotes around it
      /\b(cp|mv|rm|truncate)\b[^|;&]*data[\\/]drugs-backup\.js["']?\s*($|[|;&])/,
    ].some(re => re.test(cmd));
  } else {
    blocked = TARGET.test(String(t.file_path || t.notebook_path || ''));
  }

  if (blocked) {
    console.error(
      'Blocked: data/drugs-backup.js is generated from the Google Sheet and must not be edited by hand ' +
      '(the weekly refresh would overwrite the change). To rebuild it, run: node scripts/refresh-backup.mjs ' +
      '(add CHECK_ONLY=1 to only check the Sheet). If the drug content itself is wrong, it has to be fixed in the Google Sheet.'
    );
    process.exit(2);
  }
  process.exit(0);
});
