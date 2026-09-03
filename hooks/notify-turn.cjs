#!/usr/bin/env node
'use strict';
// 긴 턴이 끝났을 때와 입력 대기 시에만 비프. 짧은 턴은 조용하다.
//
// 배선: UserPromptSubmit(시작 시각 기록) + Stop(경과 판정) + Notification(즉시).
//       Stop/Notification 쪽은 settings.json 에서 async:true 로 배선한다 —
//       powershell 기동 ~1초를 세션이 기다리지 않게.
// 끄기: CLAUDE_NOTIFY_OFF=1   임계값: CLAUDE_NOTIFY_MIN_SEC (기본 60초)
// 자체 검사: node notify-turn.cjs --selftest
//
// fail-open — 알림 실패가 세션을 막지 않는다.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const MIN_SEC = Number(process.env.CLAUDE_NOTIFY_MIN_SEC || 60);

const stampFile = (sid) =>
  path.join(os.tmpdir(), `claude-turn-${String(sid || 'nosid').replace(/[^\w.-]/g, '_')}`);

function beep(kind) {
  if (process.platform !== 'win32') {
    try { fs.writeSync(2, '\x07'); } catch {}
    return;
  }
  // [console]::beep 은 동기라 프로세스가 끝나기 전에 소리가 난다.
  // SystemSounds.Play() 는 비동기라 Start-Sleep 을 덧붙여야 해서 더 느리다.
  const tones = kind === 'attention'
    ? '[console]::beep(523,120);[console]::beep(392,200)'   // 낮게 — 사람이 필요함
    : '[console]::beep(880,150);[console]::beep(1175,220)'; // 높게 — 작업 끝
  // ponytail: detached 금지(HARD 룰 no-detached-spawn-js — Windows 콘솔창이 뜬다).
  // 동기로 ~1초 물지만 훅이 async:true 라 세션은 안 기다린다.
  spawnSync('powershell.exe', ['-NoProfile', '-Command', tones],
    { stdio: 'ignore', windowsHide: true, timeout: 5000 });
}

// 훅 페이로드 → 울릴 소리 종류(없으면 null). 판정만 하고 소리는 내지 않는다.
function handle(payload) {
  const ev = payload.hook_event_name;
  const f = stampFile(payload.session_id);

  if (ev === 'UserPromptSubmit') {
    fs.writeFileSync(f, String(Date.now()));
    return null;
  }
  if (ev === 'Notification') return 'attention';
  if (ev !== 'Stop') return null;

  let started = 0;
  try {
    started = Number(fs.readFileSync(f, 'utf8'));
    fs.unlinkSync(f);
  } catch {}
  if (!started) return null; // 시작 기록 없음 = 판정 불가 → 조용히
  return (Date.now() - started) / 1000 >= MIN_SEC ? 'done' : null;
}

function selftest() {
  const sid = 'selftest-' + process.pid;
  const f = stampFile(sid);
  const results = [];
  const check = (cond, msg) => results.push([!!cond, msg]);

  handle({ hook_event_name: 'UserPromptSubmit', session_id: sid });
  check(fs.existsSync(f), 'UserPromptSubmit 이 스탬프를 남긴다');

  check(handle({ hook_event_name: 'Stop', session_id: sid }) === null,
    '방금 시작한 턴은 조용하다');
  check(!fs.existsSync(f), 'Stop 이 스탬프를 소비한다');

  fs.writeFileSync(f, String(Date.now() - (MIN_SEC + 5) * 1000));
  check(handle({ hook_event_name: 'Stop', session_id: sid }) === 'done',
    `${MIN_SEC}초 넘은 턴은 울린다`);

  check(handle({ hook_event_name: 'Stop', session_id: sid }) === null,
    '스탬프 없는 Stop 은 조용하다');

  check(handle({ hook_event_name: 'Notification', session_id: sid }) === 'attention',
    'Notification 은 항상 울린다');

  check(handle({ hook_event_name: 'PostToolUse', session_id: sid }) === null,
    '다른 이벤트는 무시한다');

  try { fs.unlinkSync(f); } catch {}

  const failed = results.filter(([ok]) => !ok);
  for (const [ok, msg] of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

if (process.argv.includes('--selftest')) {
  selftest();
} else {
  let raw = '';
  process.stdin.on('data', (d) => { raw += d; });
  process.stdin.on('end', () => {
    try {
      if (process.env.CLAUDE_NOTIFY_OFF === '1') return;
      const kind = handle(JSON.parse(raw || '{}'));
      if (kind) beep(kind);
    } catch {}
  });
}
