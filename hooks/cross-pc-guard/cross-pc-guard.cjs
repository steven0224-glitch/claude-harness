#!/usr/bin/env node
// cross-pc-guard — 2PC 동시 작업 충돌 사전 경고 (2026-07-21)
// SessionStart·UserPromptSubmit 에서 실행:
//   1) 자기 PC 하트비트를 claude-shared/active/<호스트명>.json 에 기록 (5분 스로틀)
//   2) 다른 PC 하트비트가 30분 이내면 경고를 컨텍스트로 주입
//      → Claude 가 "같은 wip·같은 repo·공유 설정을 건드리는 작업인지" 판단해
//        겹치면 작업 시작 전 사용자에게 경고하고 진행 여부 확인
// 설계 노트: 파일 = PC당 1개(교차 쓰기 없음 → OneDrive 충돌 불가), fail-open,
//           SessionEnd 정리는 생략 — 30분 staleness 가 대신함.
// SessionStart 는 session-start-runner.cjs 가 run(input) 호출, UserPromptSubmit 은 단독 실행(cli).
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { cli } = require('../_hooklib.cjs');

// claude-shared/active — resolved from this file's real path (Node realpaths the entry point through
// junctions/symlinks), so it works on Windows and macOS alike (2026-09-25).
const ACTIVE_DIR = path.resolve(__dirname, '..', '..', 'active');
const HOST = os.hostname();
const FRESH_MIN = 30;          // 이 안이면 "다른 PC 활동 중"
const HEARTBEAT_THROTTLE_MS = 5 * 60 * 1000;
const WARN_THROTTLE_MS = 30 * 60 * 1000; // 같은 세션에 30분마다 한 번만 경고

function run(input) {
  const j = input || {};
  const cwd = j.cwd || '';
  const event = j.hook_event_name || 'UserPromptSubmit';
  const sessionId = j.session_id || '';

  fs.mkdirSync(ACTIVE_DIR, { recursive: true });

  // 1) 하트비트 (스로틀: 5분 이내 + cwd 동일이면 스킵 — OneDrive churn 절감)
  const mine = path.join(ACTIVE_DIR, HOST + '.json');
  let skipWrite = false;
  try {
    const st = fs.statSync(mine);
    if (Date.now() - st.mtimeMs < HEARTBEAT_THROTTLE_MS) {
      const prev = JSON.parse(fs.readFileSync(mine, 'utf8'));
      if (prev.cwd === cwd) skipWrite = true;
    }
  } catch (_) {}
  if (!skipWrite) {
    fs.writeFileSync(mine, JSON.stringify({ pc: HOST, cwd, ts: new Date().toISOString() }));
  }

  // 2) 다른 PC 활동 감지
  const others = [];
  for (const f of fs.readdirSync(ACTIVE_DIR)) {
    if (!f.endsWith('.json') || f === HOST + '.json') continue;
    try {
      const o = JSON.parse(fs.readFileSync(path.join(ACTIVE_DIR, f), 'utf8'));
      const ageMin = (Date.now() - Date.parse(o.ts)) / 60000;
      if (ageMin >= 0 && ageMin < FRESH_MIN) others.push({ pc: o.pc || f, cwd: o.cwd || '?', ageMin: Math.round(ageMin) });
    } catch (_) {}
  }
  if (!others.length) return null;

  // 경고 스로틀 (세션당 30분에 1회, 로컬 temp — 동기화 안 됨)
  if (event !== 'SessionStart') {
    const marker = path.join(os.tmpdir(), `cross-pc-guard-warned-${sessionId || 'nosess'}`);
    try {
      const st = fs.statSync(marker);
      if (Date.now() - st.mtimeMs < WARN_THROTTLE_MS) return null;
    } catch (_) {}
    try { fs.writeFileSync(marker, ''); } catch (_) {}
  }

  const lines = others.map(o => `${o.pc} — ${o.ageMin}분 전 활동, cwd: ${o.cwd}`).join(' / ');
  const sameCwd = others.some(o => o.cwd && cwd && o.cwd.toLowerCase() === cwd.toLowerCase());
  return `⚠ [cross-pc-guard] 다른 PC 세션 활동 감지: ${lines}.` +
    (sameCwd ? ' **같은 작업 디렉토리다 — 충돌 위험 높음.**' : '') +
    ' 이번 작업이 공유 자원(같은 wip 파일, 같은 repo/프로젝트 트리, settings.json, claude-shared, memory)을 건드린다면' +
    ' OneDrive 는 락 없이 사후 머지라 조용한 충돌본이 생긴다 — 그런 작업이면 시작 전에 사용자에게 경고하고 진행 여부를 확인할 것.' +
    ' 겹치지 않는 작업이면 이 경고는 무시.';
}

module.exports = { run };
if (require.main === module) cli(run, 'UserPromptSubmit');
