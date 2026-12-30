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

// ---- corpus (2026-10-08, audit B gap 3): intent-labelled prompts that pin the classifier.
// Only cases where current behaviour matches intent are asserted. KNOWN_GAP lists the
// mismatches found the same day — change verbs missing from NORMAL_RE fall through to the
// default `quick`, so those edits are never gated. Policy call; not fixed here. Promote a
// KNOWN_GAP row into CORPUS when NORMAL_RE is widened.
const CORPUS = [
  ['인증 모듈 리팩터해줘', 'deep'], ['배포 스크립트 고쳐줘', 'deep'], ['DB 스키마 마이그레이션 추가해줘', 'deep'],
  ['refactor the payment service end-to-end', 'deep'], ['implement the plan in specs/001', 'deep'],
  ['보안 취약점 전부 고쳐', 'deep'], ['production hotfix for the login bug', 'deep'],
  ['이 서비스 전체 테스트 커버리지 올려줘 끝까지', 'deep'],
  ['간단히 배포 스크립트 설명해줘', 'deep'], // risk wins over quick wording (by design)
  ['이 함수 구현해줘', 'normal'], ['버그 고쳐줘: TypeError in parse()', 'normal'], ['add a unit test for parseDate', 'normal'],
  ['fix the failing test in test_api.py', 'normal'], ['update the version string to 1.4.2', 'normal'],
  // promoted from KNOWN_GAP 2026-10-08 after NORMAL_RE was widened
  ['rename foo to bar in utils.py', 'normal'], ['README 에 설치 절 추가해줘', 'normal'], ['CSS 색상 변수로 바꿔줘', 'normal'],
  ['간단히 설명만 해줘', 'quick'], ['what does this function do?', 'quick'], ['이 에러 뭐야?', 'quick'],
  ['quick question: is this thread-safe?', 'quick'], ['검토만 해줘, 수정 금지', 'quick'], ['한글로 말해라', 'quick'],
  ['방향만 잡아줘', 'quick'], ['review only, no edits', 'quick'],
];
for (const [p, m] of CORPUS) ok(L.classifyPrompt(p).mode === m, `corpus: ${m} :: ${p}`);
const KNOWN_GAP = [ // want normal, currently quick — '정리' left out of NORMAL_RE on purpose (also means "summarize")
  '이 파일 정리해줘',
];
for (const p of KNOWN_GAP) ok(L.classifyPrompt(p).mode === 'quick', `known-gap still quick (flip when NORMAL_RE widened): ${p}`);

// documented weakness (audit B gap 1): a verification-looking command unrelated to the edited
// file still counts as verification. Flip this expectation if VERIFY_RE is narrowed.
ok(L.verificationRecord({ tool_name: 'Bash', tool_input: { command: 'curl -s https://example.com' }, tool_response: { stdout: 'ok', exit_code: 0 } }) === null, 'unrelated curl is not verification');

// ---- unit: evidence parsing
ok(JSON.stringify(L.changedKinds({ tool_name: 'Write', tool_input: { file_path: 'a/b/foo.py' } })) === JSON.stringify(['code']), 'py -> code');
ok(JSON.stringify(L.changedKinds({ tool_name: 'Write', tool_input: { file_path: 'README.md' } })) === JSON.stringify(['docs']), 'md -> docs');
// in-place edits through Bash must count as changes, or a pass recorded before them stays valid (2026-12-27)
const bashKinds = (command) => L.changedKinds({ tool_name: 'Bash', tool_input: { command } });
for (const c of ["sed -i '' s/a/b/ app.py", "sed -E -i.bak s/a/b/ x.js", 'sed --in-place s/a/b/ x', 'perl -pi -e s/a/b/ x.py', 'git apply fix.patch',
  "sed -e 's|a|b|' -i '' f.py", 'sed --regexp-extended -i s/a/b/ f', "perl -0777 -pi -e 's/a/b/' f", "perl -pe 's/a/b/' -i f", 'git -C repo apply p.diff', 'git apply --stat --apply p', "find . -name '*.py' | xargs sed -i '' s/a/b/"]) ok(bashKinds(c)[0] === 'other', `in-place edit -> changed: ${c}`);
for (const c of ['sed -n 1,5p app.py', 'sed -E s/a/b/ app.py', 'perl -ne print app.py', 'git apply --check fix.patch',
  'git apply -v --check p', 'git apply --numstat p', 'perl -I lib x.pl', 'perl -MList::Util=sum -e 1', "grep -rn 'sed -i' hooks", 'sed -n 1,5p a.py | grep -i foo', "sed -n '/ -i/p' a.py"]) ok(bashKinds(c).length === 0, `read-only -> unchanged: ${c}`);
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

// Scenario D (2026-11-20 false positive): a passing `--selftest` run counts as verification.
run('gate-prompt.cjs', Object.assign({ prompt: 'refactor the auth module thoroughly' }, base));
run('gate-posttool.cjs', Object.assign({ tool_name: 'Write', tool_input: { file_path: 'src/auth.py' }, tool_response: { success: true } }, base));
run('gate-posttool.cjs', Object.assign({ tool_name: 'Bash', tool_input: { command: 'node hooks/self-improve/rule-guard.cjs --selftest' }, tool_response: { stdout: 'rule-guard selftest: 43 examples, 0 bad', exit_code: 0 } }, base));
const stopD = run('gate-stop.cjs', Object.assign({ stop_hook_active: false }, base));
ok(stopD.decision !== 'block', 'E2E: passing --selftest counts as verification');

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
console.log(`fablize-gate selftest: ${n} assertions passed`);
