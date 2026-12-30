#!/usr/bin/env node
// SessionStart hook: run the harness selftests once a week, detached, and surface failures once (2026-10-08).
// Same shape as docs-drift.cjs: run(input) consumes a pending notice and, when due, spawns `--run` in the
// background so session start never waits. `--run` executes TESTS, appends a line to ~/.claude/logs/harness-selftest.jsonl,
// and writes the notice only when something failed. Fail-open everywhere. Off: HARNESS_SELFTEST_OFF=1.
// Manual: `node hooks/harness-selftest.cjs --run` (prints the table, exit 1 on any failure).
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');
const { cli } = require('./_hooklib.cjs');

const ROOT = path.resolve(__dirname, '..');
const DAYS = 7;
const NOTICE = path.join(os.homedir(), '.claude', '.pending-harness-selftest.md');
const STAMP = path.join(os.homedir(), '.claude', '.cache', 'harness-selftest', 'last-run');
const LOG = path.join(os.homedir(), '.claude', 'logs', 'harness-selftest.jsonl');
const TESTS = [
  ['fablize-gate', ['hooks/fablize-gate/selftest.cjs']],
  ['rule-guard', ['hooks/self-improve/rule-guard.cjs', '--selftest']],
  ['session-cost', ['hooks/session-cost.cjs', '--selftest']],
  ['harvest-signals', ['hooks/self-improve/harvest-signals.cjs', '--selftest']],
  // docs-mirror --check is NOT here: hooks/docs-drift.cjs already runs it weekly (would double the network hit).
];
if (process.env.HARNESS_SELFTEST_EXTRA) TESTS.push(['extra', process.env.HARNESS_SELFTEST_EXTRA.split(' ')]);

function runAll() {
  const rows = TESTS.map(([name, args]) => {
    const t0 = Date.now();
    const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    const out = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').filter(Boolean);
    return { name, ok: r.status === 0, ms: Date.now() - t0, last: (out[out.length - 1] || '').slice(0, 160) };
  });
  const failed = rows.filter((r) => !r.ok);
  try {
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    fs.appendFileSync(LOG, JSON.stringify({ ts: new Date().toISOString(), failed: failed.length, rows }) + '\n');
  } catch (_) {}
  if (failed.length) {
    try { fs.writeFileSync(NOTICE, failed.map((r) => `- ${r.name}: ${r.last || '(no output, non-zero exit)'}`).join('\n') + '\n'); } catch (_) {}
  }
  return rows;
}

function run() {
  if (process.env.HARNESS_SELFTEST_OFF === '1') return null;
  let out = null;
  if (fs.existsSync(NOTICE)) {
    const t = fs.readFileSync(NOTICE, 'utf8').trim();
    fs.unlinkSync(NOTICE);
    if (t) out = '[harness-selftest] 주간 selftest 실패. 첫 응답에서 한 줄로 알리고, 재현은 `node hooks/harness-selftest.cjs --run`.\n' + t;
  }
  let due = true;
  try { due = Date.now() - fs.statSync(STAMP).mtimeMs > DAYS * 86400e3; } catch (_) {}
  if (due) {
    fs.mkdirSync(path.dirname(STAMP), { recursive: true });
    fs.writeFileSync(STAMP, new Date().toISOString());
    try { spawn(process.execPath, [__filename, '--run', '--quiet'], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref(); } catch (_) {}
  }
  return out;
}

module.exports = { run };
if (require.main === module) {
  if (process.argv.includes('--run')) {
    const rows = runAll();
    if (!process.argv.includes('--quiet')) for (const r of rows) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name.padEnd(16)} ${String(r.ms).padStart(6)}ms  ${r.last}`);
    process.exit(rows.some((r) => !r.ok) ? 1 : 0);
  }
  cli(run);
}
