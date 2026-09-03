#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const os = require('os');

const DEBUG_LOG = path.join(__dirname, 'debug.log');
// ponytail: cap debug.log at 1MB — truncate (not rotate); it's disposable trace output.
function logLine(line) {
  try {
    try { if (fs.statSync(DEBUG_LOG).size > 1048576) fs.truncateSync(DEBUG_LOG, 0); } catch (_) {}
    fs.appendFileSync(DEBUG_LOG, line);
  } catch (_) {}
}

function passthrough(askReason) {
  logLine(`[${new Date().toISOString()}] PASSTHROUGH${askReason ? ' (ASK)' : ''}\n`);
  const out = { hookEventName: 'PreToolUse' };
  if (askReason) {
    out.permissionDecision = 'ask';
    out.permissionDecisionReason = askReason;
    process.stdout.write(JSON.stringify({ hookSpecificOutput: out }));
  } else {
    process.stdout.write('{}');
  }
  process.exit(0);
}

function emit(updatedCommand, toolInput, askReason) {
  logLine(`[${new Date().toISOString()}] EMIT${askReason ? ' (ASK)' : ''}: ${updatedCommand}\n`);
  const out = {
    hookEventName: 'PreToolUse',
    updatedInput: Object.assign({}, toolInput, { command: updatedCommand })
  };
  if (askReason) {
    // 재작성은 유지한다 — 한글 경로/UTF-8 정상화를 잃지 않으려고.
    // 대신 사용자가 base64 가 아니라 원문을 보고 판단하도록 이유에 원문을 담는다.
    out.permissionDecision = 'ask';
    out.permissionDecisionReason = askReason;
  }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: out }));
  process.exit(0);
}

function toShortPath(longPath) {
  try {
    const { execSync } = require('child_process');
    const out = execSync(`for %I in ("${longPath}") do @echo %~sI`, { encoding: 'utf8', shell: 'cmd.exe', stdio: ['ignore', 'pipe', 'ignore'] });
    const lines = (out || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    for (const line of lines) {
      if (/^[A-Za-z]:\\/.test(line) && !line.includes(' ')) return line;
    }
  } catch (_) {}
  return longPath;
}

function isStoreStub(p) {
  return /\\WindowsApps\\/i.test(p);
}

function whereEnumerate() {
  try {
    const { execSync } = require('child_process');
    const out = execSync('where.exe pwsh.exe', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return (out || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  } catch (_) { return []; }
}

const CACHE_FILE = path.join(__dirname, 'resolved-pwsh.txt');

function readCache() {
  try {
    const p = fs.readFileSync(CACHE_FILE, 'utf8').trim();
    if (p && fs.existsSync(p) && !isStoreStub(p)) return p;
  } catch (_) {}
  return null;
}

function writeCache(p) {
  try { fs.writeFileSync(CACHE_FILE, p, 'utf8'); } catch (_) {}
}

function resolvePwsh() {
  const cached = readCache();
  if (cached) return cached;

  const stableCandidates = [
    'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
    'C:\\Program Files\\PowerShell\\7-preview\\pwsh.exe'
  ];
  for (const p of stableCandidates) {
    try { if (fs.existsSync(p) && !isStoreStub(p)) { const s = toShortPath(p); writeCache(s); return s; } } catch (_) {}
  }
  const pathDirs = (process.env.PATH || '').split(';');
  for (const dir of pathDirs) {
    if (!dir) continue;
    const p = path.join(dir, 'pwsh.exe');
    try { if (fs.existsSync(p) && !isStoreStub(p)) { const s = toShortPath(p); writeCache(s); return s; } } catch (_) {}
  }
  for (const p of whereEnumerate()) {
    if (isStoreStub(p)) continue;
    try { if (fs.existsSync(p)) { const s = toShortPath(p); writeCache(s); return s; } } catch (_) {}
  }
  return 'pwsh';
}

// --- 파괴적 명령 게이트 -------------------------------------------------
// permissions.ask 의 PowerShell(...) 룰은 아래 재작성 뒤에 매칭되므로 절대 안 먹는다.
// 원문이 살아있는 지점은 여기뿐이라 게이트도 여기 있어야 한다.
// (lessons/2026-08-14-pwsh-redirect-voids-powershell-permission-rules.md)
// 끄기: PWSH_GATE_OFF=1
const DANGEROUS = [
  [/\bRemove-Item\b[^;|]*\s-(Recurse|r)\b/i, 'Remove-Item -Recurse — 디렉터리 재귀 삭제'],
  [/(^|[;&|(\s])(rm|del|erase)\s+[^;|]*-(Recurse|r)\b/i, 'rm/del 재귀 삭제'],
  [/(^|[;&|(\s])(rd|rmdir)\s+[^;|]*\/s\b/i, 'rd /s — 디렉터리 통째 삭제'],
  [/\bgit\s+push\b[^;|]*\s(--force\b|-f\b)/i, 'git push --force — 원격 이력 덮어쓰기'],
  [/\bgit\s+reset\b[^;|]*\s--hard\b/i, 'git reset --hard — 로컬 변경 파기'],
  [/\bgit\s+clean\b[^;|]*\s-[a-z]*f/i, 'git clean -f — 추적 안 된 파일 삭제'],
  [/\bUnregister-ScheduledTask\b|\bschtasks(\.exe)?\s+\/delete\b/i, '스케줄 작업 삭제'],
  [/\bFormat-Volume\b|\bClear-Disk\b/i, '볼륨 포맷/초기화'],
  [/\bSet-ExecutionPolicy\b/i, '실행 정책 변경'],
];

function dangerReason(command) {
  for (const [re, why] of DANGEROUS) {
    if (re.test(command)) {
      return `파괴적 PowerShell 명령으로 판정: ${why}\n\n실행될 원문:\n${command}`;
    }
  }
  return null;
}

function selftest() {
  const cases = [
    ['Get-ChildItem C:\\temp', false, '평범한 조회는 통과'],
    ['Remove-Item foo.txt', false, '단일 파일 삭제는 통과'],
    ['Remove-Item C:\\temp -Recurse -Force', true, 'Remove-Item -Recurse 차단'],
    ['Remove-Item C:\\temp -r', true, '-r 축약형 차단'],
    ['rm -Recurse build', true, 'rm 별칭 재귀 차단'],
    ['rd /s /q C:\\temp', true, 'rd /s 차단'],
    ['git push --force origin main', true, 'force push 차단'],
    ['git push -f', true, '-f 축약형 차단'],
    ['git push origin main', false, '평범한 push 는 통과'],
    ['git reset --hard HEAD~1', true, 'reset --hard 차단'],
    ['git reset HEAD~1', false, 'soft reset 은 통과'],
    ['git clean -fd', true, 'git clean -f 차단'],
    ['schtasks /delete /tn foo', true, '스케줄 작업 삭제 차단'],
    ['Set-ExecutionPolicy Bypass', true, '실행 정책 변경 차단'],
    ['Write-Output "backup complete"', false, '무해한 출력은 통과'],
  ];
  const results = cases.map(([cmd, shouldAsk, msg]) => [!!dangerReason(cmd) === shouldAsk, msg]);
  for (const [ok, msg] of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}

if (process.argv.includes('--selftest')) selftest();

let raw = '';
try { raw = fs.readFileSync(0, 'utf8'); } catch (_) {}

let data = {};
try { data = JSON.parse(raw); } catch (_) { return passthrough(); }

const cmd = data && data.tool_input && data.tool_input.command;
if (typeof cmd !== 'string' || cmd.length === 0) passthrough();

const DANGER = process.env.PWSH_GATE_OFF === '1' ? null : dangerReason(cmd);

if (/^\s*&?\s*"?(pwsh|powershell(\.exe)?)"?(\s|$)/i.test(cmd)) passthrough(DANGER);

const PWSH = resolvePwsh();
if (!PWSH) passthrough();

const LONG_CMD_THRESHOLD = 10000;

const PWSH_FWD = PWSH.replace(/\\/g, '/');

if (cmd === '__probe__') {
  emit('echo PROBE_OK', data.tool_input);
}

if (cmd.length < LONG_CMD_THRESHOLD) {
  const b64 = Buffer.from(cmd, 'utf16le').toString('base64');
  emit(`${PWSH_FWD} -NoLogo -EncodedCommand ${b64}`, data.tool_input, DANGER);
} else {
  const tmp = path.join(os.tmpdir(), `ccd-pwsh-${process.pid}-${Date.now()}.ps1`);
  try {
    fs.writeFileSync(tmp, '﻿' + cmd, { encoding: 'utf8' });
  } catch (_) {
    passthrough();
  }
  const tmpFwd = tmp.replace(/\\/g, '/');
  emit(`${PWSH_FWD} -NoLogo -File "${tmpFwd}"`, data.tool_input, DANGER);
}
