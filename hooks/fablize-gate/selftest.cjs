#!/usr/bin/env node
// Runnable check for the fablize-gate port. Unit-asserts the block decision and
// classifiers, then pipes JSON through the ACTUAL hook scripts end-to-end (proves
// the ledger threads prompt -> posttool -> stop on this platform). Run: node selftest.cjs

'use strict';
const assert = require('assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const L = require('./lib.cjs');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

// ---- unit: shouldBlockStop
ok(L.shouldBlockStop({ task_mode: 'deep', changed_files_seen: true, verification_results: [], stop_blocks: 0 }).block === true, 'deep+changed+unverified -> block');
ok(L.shouldBlockStop({ task_mode: 'deep', changed_files_seen: true, verification_results: [{ success: true }], stop_blocks: 0 }).block === false, 'deep+changed+verified -> allow');
ok(L.shouldBlockStop({ task_mode: 'deep', changed_files_seen: false, verification_results: [], stop_blocks: 0 }).block === false, 'deep+no-change -> allow (nothing to verify)');
ok(L.shouldBlockStop({ task_mode: 'quick', changed_files_seen: true, verification_results: [], stop_blocks: 0 }).block === false, 'quick -> never blocks');
ok(L.shouldBlockStop({ task_mode: 'deep', changed_files_seen: true, change_kinds: ['docs'], verification_results: [], stop_blocks: 0 }).block === false, 'docs-only -> allow');
ok(L.shouldBlockStop({ task_mode: 'deep', changed_files_seen: true, verification_results: [], stop_blocks: 2 }).block === false, 'cap at MAX_STOP_BLOCKS -> allow');

// ---- unit: classifyPrompt
ok(L.classifyPrompt('production 배포 준비').mode === 'deep', 'production -> deep');
ok(L.classifyPrompt('간단히 설명만 해줘').mode === 'quick', 'KO quick');
ok(L.classifyPrompt('이 함수 구현해줘').mode === 'normal', 'KO normal');
ok(L.classifyPrompt('리팩터 전체 모듈').mode === 'deep', 'KO deep (리팩터/전체)');
ok(L.classifyPrompt('migrate the database schema').risks.includes('database'), 'db risk flagged');

// ---- unit: evidence parsing
ok(JSON.stringify(L.changedKinds({ tool_name: 'Write', tool_input: { file_path: 'a/b/foo.py' } })) === JSON.stringify(['code']), 'py -> code');
ok(JSON.stringify(L.changedKinds({ tool_name: 'Write', tool_input: { file_path: 'README.md' } })) === JSON.stringify(['docs']), 'md -> docs');
ok(L.verificationRecord({ tool_name: 'Bash', tool_input: { command: 'pytest -q' }, tool_response: { stdout: '3 passed', exit_code: 0 } }).success === true, 'pytest pass recorded');
ok(L.verificationRecord({ tool_name: 'Bash', tool_input: { command: 'ls' } }) === null, 'non-verify cmd -> null');
ok(L.detectFailure({ tool_response: { stdout: 'Traceback (most recent call last)' } }) !== null, 'traceback -> failure');
// regression: authored file body full of failure-words must NOT be a tool failure
ok(L.detectFailure({ tool_name: 'Write', tool_input: { file_path: 'README.md', content: 'this doc explains failure detection: error: failed, build failed' } }) === null, 'Write body with failure-words -> NOT a failure');
ok(L.detectFailure({ tool_name: 'Write', tool_response: { success: false } }) !== null, 'Write with success:false -> failure');
ok(L.repeatedFailure([{ summary: 'error at /a/b:12' }, { summary: 'error at /c/d:99' }]) !== null, 'same class repeats -> flagged');

// ---- unit: Bash envelope shape decides exit status (verified against a live
// transcript 2026-07-31). exit 0 -> object {stdout,...}; non-zero -> string
// "Error: Exit code N\n...". Never infer failure from the program's own output.
const bashOk = (stdout) => ({ tool_name: 'Bash', tool_input: { command: 'x' }, tool_response: { stdout, stderr: '', interrupted: false, isImage: false, noOutputExpected: false } });
const bashErr = (s) => ({ tool_name: 'Bash', tool_input: { command: 'x' }, tool_response: s });

ok(L.envelopeStatus(bashOk('hi')) === true, 'Bash object envelope -> exit 0');
ok(L.envelopeStatus(bashErr('Error: Exit code 3\nboom')) === false, 'Bash string "Error:" envelope -> non-zero');

// false positives: successful commands whose OUTPUT contains failure words.
// Every one of these fired the gate before this fix.
const FALSE_POSITIVES = [
  '{"ts":"2026-07-31","verdict":"pass","failed":2,"passed":9}',   // the reported case: log tail
  '{"failures": 0, "errors": 0}',
  'failed_count=3 in yesterday\'s report',
  '=== 0 failed, 12 passed in 1.2s ===',
  'const FAILURE_RE = /(failed|failure|\\berror:|build failed|lint failed)/i;', // grep of this very repo
  'Error: Exit code 3 — that line is quoted from an old log',
];
for (const s of FALSE_POSITIVES) {
  ok(L.detectFailure(bashOk(s)) === null, `exit-0 stdout must NOT be a failure: ${s.slice(0, 40)}`);
}

// real failures: must still be caught, or the gate is decoration.
const REAL_FAILURES = [
  bashErr('Error: Exit code 3\ndata line ok\nboom on stderr'),   // exact shape observed live
  bashErr('Error: Exit code 1\n=== 2 failed, 3 passed in 0.4s ==='),
  bashErr('Error: bash: frobnicate: command not found'),
  { tool_name: 'Write', tool_response: { success: false } },
  { tool_response: { output: 'build failed' } },                 // unknown tool -> FAILURE_RE fallback
  { tool_response: { output: 'error: cannot find symbol' } },
];
for (const p of REAL_FAILURES) {
  ok(L.detectFailure(p) !== null, `real failure must be caught: ${JSON.stringify(p.tool_response).slice(0, 50)}`);
}

// verification success/failure must follow the same envelope, not the prose.
ok(L.verificationRecord(Object.assign(bashOk('=== 0 failed, 12 passed ==='), { tool_input: { command: 'pytest -q' } })).success === true, 'pytest exit 0 -> verified');
ok(L.verificationRecord(Object.assign(bashErr('Error: Exit code 1\n2 failed'), { tool_input: { command: 'pytest -q' } })).success === false, 'pytest non-zero -> not verified');

// ---- integration: pipe JSON through the real hook scripts
const HERE = __dirname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fablize-gate-test-'));
const SID = 'selftest-session';
const CWD = '/selftest/cwd';
function run(script, payload) {
  const out = execFileSync(process.execPath, [path.join(HERE, script)], {
    input: JSON.stringify(payload),
    env: Object.assign({}, process.env, { FABLIZE_DATA: tmp }),
    encoding: 'utf8',
  });
  return JSON.parse(out.trim() || '{}');
}
const base = { session_id: SID, cwd: CWD };

// Scenario A: deep + code change + no verification -> Stop blocks.
run('gate-prompt.cjs', Object.assign({ prompt: 'refactor the auth module thoroughly' }, base));
run('gate-posttool.cjs', Object.assign({ tool_name: 'Write', tool_input: { file_path: 'src/auth.py' }, tool_response: { success: true } }, base));
const stopA = run('gate-stop.cjs', Object.assign({ stop_hook_active: false }, base));
ok(stopA.decision === 'block', 'E2E: deep+changed+unverified stop -> block');

// Scenario B: same, but a passing pytest is observed -> Stop allows.
run('gate-prompt.cjs', Object.assign({ prompt: 'refactor the auth module thoroughly' }, base));
run('gate-posttool.cjs', Object.assign({ tool_name: 'Write', tool_input: { file_path: 'src/auth.py' }, tool_response: { success: true } }, base));
run('gate-posttool.cjs', Object.assign({ tool_name: 'Bash', tool_input: { command: 'pytest -q' }, tool_response: { stdout: '5 passed in 0.2s', exit_code: 0 } }, base));
const stopB = run('gate-stop.cjs', Object.assign({ stop_hook_active: false }, base));
ok(stopB.decision !== 'block', 'E2E: verified deep stop -> allow');

// Scenario C: kill-switch env disables the gate.
const stopC = execFileSync(process.execPath, [path.join(HERE, 'gate-stop.cjs')], {
  input: JSON.stringify(Object.assign({ stop_hook_active: false }, base)),
  env: Object.assign({}, process.env, { FABLIZE_DATA: tmp, FABLIZE_GATE_OFF: '1' }),
  encoding: 'utf8',
});
ok(JSON.parse(stopC.trim() || '{}').decision === undefined, 'E2E: FABLIZE_GATE_OFF disables block');

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
console.log(`fablize-gate selftest: ${n} assertions passed`);
