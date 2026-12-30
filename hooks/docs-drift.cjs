#!/usr/bin/env node
// SessionStart hook: platform.claude.com docs drift watch (2026-10-08).
// Companion of scripts/anthropic-docs-mirror.cjs. Two jobs, both fail-open:
//   1. If a pending notice exists (written by `--check --notice`), surface it once and consume.
//   2. At most every CHECK_DAYS, spawn the check detached so session start never waits on the network.
// Static prescriptions live in CLAUDE.md §10 / agents/*.md; this hook only says "the source moved".
// Off: DOCS_DRIFT_OFF=1. Registered in session-start-runner.cjs (mac). Windows: not wired (desktop decommissioned).
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { cli } = require('./_hooklib.cjs');

const CHECK_DAYS = 7;
const NOTICE = path.join(os.homedir(), '.claude', '.pending-docs-drift.md');
const STAMP = path.join(os.homedir(), '.claude', '.cache', 'docs-drift', 'last-check');
const SCRIPT = path.join(__dirname, '..', 'scripts', 'anthropic-docs-mirror.cjs');

function run() {
  if (process.env.DOCS_DRIFT_OFF === '1') return null;
  let out = null;
  if (fs.existsSync(NOTICE)) {
    const t = fs.readFileSync(NOTICE, 'utf8').trim();
    fs.unlinkSync(NOTICE);
    if (t) out = '[docs-drift] platform.claude.com 프롬프팅/평가 문서 또는 code.claude.com 하네스 문서가 로컬 미러(refs/anthropic-docs) 이후 바뀌었다. ' +
      '첫 응답에서 한 줄로 알리고, 재미러+재점검은 사용자가 원할 때 `node scripts/anthropic-docs-mirror.cjs` 후 AUDIT 갱신.\n' + t;
  }
  let due = true;
  try { due = Date.now() - fs.statSync(STAMP).mtimeMs > CHECK_DAYS * 86400e3; } catch (_) {}
  if (due && fs.existsSync(SCRIPT)) {
    fs.mkdirSync(path.dirname(STAMP), { recursive: true });
    fs.writeFileSync(STAMP, new Date().toISOString());
    try {
      spawn(process.execPath, [SCRIPT, '--check', '--notice'], { detached: true, stdio: 'ignore' }).unref();
    } catch (_) {}
  }
  return out;
}

module.exports = { run };
if (require.main === module) cli(run);
