// Checks the Claude Code hook that stops hand edits of data/drugs-backup.js
// (.claude/hooks/protect-backup.mjs). Exit code 2 = blocked, 0 = allowed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('../../.claude/hooks/protect-backup.mjs', import.meta.url));
const B = 'data/drugs-backup.js';
const run = input => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), encoding: 'utf8' }).status;
const bash = command => run({ tool_name: 'Bash', tool_input: { command } });

test('editing the backup with an editing tool is blocked', () => {
  assert.equal(run({ tool_name: 'Edit', tool_input: { file_path: '/repo/' + B } }), 2);
  assert.equal(run({ tool_name: 'Write', tool_input: { file_path: '/repo/' + B } }), 2);
});

test('editing other files is allowed', () => {
  assert.equal(run({ tool_name: 'Edit', tool_input: { file_path: '/repo/index.html' } }), 0);
});

test('shell commands that write to the backup are blocked, quoted or not', () => {
  for (const cmd of [
    `sed -i s/a/b/ ${B}`, `echo x > ${B}`, `echo x >> "${B}"`, `echo x | tee ${B}`,
    `cp /tmp/r.js ${B}`, `cp /tmp/r.js "${B}"`, `cp /tmp/r.js '${B}'`,
    `mv /tmp/r.js "${B}"`, `rm ${B}`, `rm "${B}"`, `rm '${B}' && ls`, `truncate -s 0 "${B}"`,
  ]) assert.equal(bash(cmd), 2, 'should block: ' + cmd);
});

test('reading the backup, copying it elsewhere and running the refresh script are allowed', () => {
  for (const cmd of [
    `cat ${B}`, `head -c 600 "${B}" | wc > /tmp/x`, `cp ${B} /tmp/b.js`, `cp "${B}" /tmp/b.js`,
    'node scripts/refresh-backup.mjs', 'CHECK_ONLY=1 node scripts/refresh-backup.mjs',
  ]) assert.equal(bash(cmd), 0, 'should allow: ' + cmd);
});
