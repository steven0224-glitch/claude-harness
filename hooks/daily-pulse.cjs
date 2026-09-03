#!/usr/bin/env node
// SessionStart hook: 하루 1회, 메타 시스템 생존 신호를 한 화면으로 — "오늘 아침 뭐가 널 위해 돌았나"
// (mirror.md 검사 1문의 30초 답변기). 판단은 사람, 수집만 자동화. 파일 stat/read만 — 빠르고 fail-open.
const fs = require('fs');
const path = require('path');
const os = require('os');

function safe(fn, fallback) { try { return fn(); } catch (_) { return fallback; } }

try {
  const home = os.homedir();
  const logsDir = path.join(home, '.claude', 'logs');
  const marker = path.join(logsDir, '.pulse-shown');
  const today = new Date().toDateString();

  // once per calendar day
  if (safe(() => fs.readFileSync(marker, 'utf8'), '') === today) process.exit(0);
  safe(() => { fs.mkdirSync(logsDir, { recursive: true }); fs.writeFileSync(marker, today); });

  const now = Date.now();
  const lines = [];

  // 1. verifier 판정 (24h)
  const vlog = path.join(logsDir, 'verifier-verdicts.jsonl');
  const verdicts = safe(() => fs.readFileSync(vlog, 'utf8').trim().split('\n')
    .map(l => JSON.parse(l)).filter(r => now - Date.parse(r.ts) < 86400e3), []);
  if (verdicts.length) {
    const failed = verdicts.reduce((s, r) => s + (r.failed || 0), 0);
    lines.push(`verifier: ${verdicts.length}회 판정, FAILED ${failed}건${failed ? ' ⚠' : ''}`);
  } else lines.push('verifier: 24h 내 판정 없음');

  // 2. T1 교정 신호 (7d) — 신호 실체는 claude-shared/signals (writer가 hooks realpath 기준 ../signals에 씀)
  const t1 = safe(() => path.join(fs.realpathSync(path.join(home, '.claude', 'hooks')), '..', 'signals', 'feedback.jsonl'),
    path.join(home, '.claude', 'signals', 'feedback.jsonl'));
  const sigs = safe(() => fs.readFileSync(t1, 'utf8').trim().split('\n')
    .filter(Boolean).map(l => JSON.parse(l)).filter(r => now - Date.parse(r.ts) < 7 * 86400e3), []);
  lines.push(`T1 교정신호: 최근 7일 ${sigs.length}건${sigs.length >= 3 ? ' → HARD 승격 후보 검토' : ''}`);

  // 3. watch 데몬 하트비트
  const hb = path.join(home, '.tgsignal', 'watch_heartbeat.txt');
  const hbAge = safe(() => (now - Date.parse(fs.readFileSync(hb, 'utf8').trim())) / 60000, null);
  lines.push(hbAge === null ? 'watch 하트비트: 파일 없음 ⚠'
    : `watch 하트비트: ${Math.round(hbAge)}분 전${hbAge > 60 ? ' ⚠ (60분 초과)' : ''}`);

  // 4. digest 마지막 발송
  const dm = safe(() => fs.readFileSync(path.join(home, '.tgsignal', 'last_digest.txt'), 'utf8').trim(), '없음');
  lines.push(`digest 마지막 발송: ${dm} (ET)`);

  console.log(
    '[daily-pulse] 오늘의 시스템 생존 신호 (하루 1회 · 판단은 사용자 몫). ' +
    '첫 응답 서두에 이 요약을 2~3줄로 보여줄 것 — ⚠ 항목은 반드시 언급:\n- ' +
    lines.join('\n- ')
  );
} catch (_) { /* fail-open: never block session start */ }
