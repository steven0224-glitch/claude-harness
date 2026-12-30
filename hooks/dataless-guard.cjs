#!/usr/bin/env node
// SessionStart hook: warn when OneDrive "always keep on this device" pins were lost.
// Reading a dataless (cloud-only) file blocks instead of failing, which silently killed hooks
// (lessons/2026-09-25-macos-migration-onedrive-cloudstorage.md). Warn only, never block; fail-open.
// Exports run() for session-start-runner.cjs; standalone via cli().
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { cli } = require('./_hooklib.cjs');

const shared = path.dirname(fs.realpathSync(__dirname)); // claude-shared (hooks/ is symlinked)
const ROOTS = [
  { label: 'claude-shared', dir: shared, prune: ['transcripts', 'graphify-out', '.graphify'] },
  { label: 'Claude/Projects', dir: path.resolve(shared, '..', '..', 'Claude', 'Projects'), prune: [] },
];

function firstDataless(root) {
  if (process.platform !== 'darwin' || !fs.existsSync(root.dir)) return null;
  const args = [root.dir];
  if (root.prune.length) {
    args.push('(');
    root.prune.forEach((p, i) => { if (i) args.push('-o'); args.push('-path', path.join(root.dir, p)); });
    args.push(')', '-prune', '-o');
  }
  args.push('-flags', '+dataless', '-print', '-quit');
  const out = execFileSync('/usr/bin/find', args, { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
  return out.trim() || null;
}

function run() {
  const hits = [];
  for (const r of ROOTS) {
    let f = null;
    try { f = firstDataless(r); } catch (_) { f = null; }
    if (f) hits.push(`${r.label} (예: ${path.relative(r.dir, f)})`);
  }
  if (!hits.length) return null;
  return `[dataless-guard] OneDrive 핀이 풀린 폴더가 있다: ${hits.join(', ')}. 이 파일을 읽는 훅·명령은 멈출 수 있다. 사용자에게 Finder 에서 해당 폴더 우클릭 → "이 기기에 항상 유지" 를 다시 켜도록 알릴 것.`;
}

module.exports = { run, ROOTS };
if (require.main === module) cli(run, 'SessionStart');
