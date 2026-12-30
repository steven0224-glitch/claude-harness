#!/usr/bin/env node
// transcript-mirror — 2PC 대화기억 공유: 자기 transcript 단방향 미러 + 상대 소스 등록 (2026-07-23)
// 설계: lessons/2026-07-23-2pc-memory-tool-sharing.md (채택 설계)
//   1) ~/.claude/projects/<proj>/*.jsonl → claude-shared/transcripts/<자기호스트>/<proj>/
//      자기 호스트 폴더에만 쓴다(단방향 미러) → 락 없는 OneDrive 동기화에서도 2-writer 충돌 불가.
//   2) transcripts/<다른호스트>/ 폴더들을 memory-bank agent-sources.json 에 등록
//      → SessionStart sync(dist/sync-cli.js 로컬 패치본)가 상대 PC 대화를 로컬 DB에 색인.
// 배선: settings.json SessionStart(startup|resume) + SessionEnd. fail-open, 항상 exit 0.
// SessionEnd 는 settings.json 에서 wscript 무창 래퍼(transcript-mirror-invisible.vbs)로 -v 백그라운드 실행 —
//   동기 미러(~1.9초)가 동시 헤드리스 `claude -p` 호출의 훅을 취소시키던 문제 회피(audit C1). node detached 스폰은
//   Windows 콘솔 팝업(lesson 2026-07-08)이고 비-detached 스폰은 부모 종료 시 자식 생존이 불확실해 wscript 경유.
// 수동 실행: node transcript-mirror.cjs -v  (스로틀 무시 + 요약 stderr 출력, stdin 안 읽음)
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const HOST = os.hostname();
const SRC = path.join(os.homedir(), '.claude', 'projects');
const TRANS = path.resolve(__dirname, '..', '..', 'transcripts'); // claude-shared/transcripts, OS 중립 (2026-09-25)
// memory-bank paths.ts getSuperpowersDir() 와 동일한 우선순위로 conversation-index 위치 결정
const SUPERPOWERS_DIR = process.env.MEMORY_BANK_CONFIG_DIR || process.env.PERSONAL_SUPERPOWERS_DIR ||
  (process.env.XDG_CONFIG_HOME ? path.join(process.env.XDG_CONFIG_HOME, 'superpowers')
    : path.join(os.homedir(), '.config', 'superpowers'));
const AGENT_SOURCES = path.join(SUPERPOWERS_DIR, 'conversation-index', 'agent-sources.json');
const MAXAGE_DAYS = 120;            // 이보다 오래된 jsonl 은 미러 제외 — OneDrive 용량 상한
const THROTTLE_MS = 10 * 60 * 1000; // SessionStart/resume 연타 시 stat-walk 낭비 방지

const verbose = process.argv.includes('-v');

try {
  // 스로틀 — SessionStart/resume 연타 시 stat-walk 낭비 방지. -v(수동/wscript 백그라운드 워커)는 통과.
  //   SessionEnd 는 이제 settings.json 에서 wscript→node -v 로 오므로 여기 stdin 이벤트로는 안 온다.
  if (!verbose) {
    let event = '';
    try { event = JSON.parse(fs.readFileSync(0, 'utf8')).hook_event_name || ''; } catch (_) {}
    if (event !== 'SessionEnd') {
      const marker = path.join(os.tmpdir(), 'transcript-mirror-last-run');
      try { if (Date.now() - fs.statSync(marker).mtimeMs < THROTTLE_MS) process.exit(0); } catch (_) {}
      try { fs.writeFileSync(marker, ''); } catch (_) {}
    }
  }

  // 1) 단방향 미러 (src 가 dest 보다 새로울 때만 복사 — robocopy /XO 등가)
  const destRoot = path.join(TRANS, HOST);
  const cutoff = Date.now() - MAXAGE_DAYS * 86400000;
  let copied = 0, checked = 0;
  for (const proj of fs.readdirSync(SRC)) {
    // memory-bank 헤드리스 워커 세션(요약·분류 1회용) — 색인 안 됨(pollution-predicate SLUG), 로컬은 24h TTL 삭제.
    //   미러하면 OneDrive 에만 영구 누적(2026-09-28: 맥 하루 ~7천 파일 업로드). 미러 제외.
    if (proj === 'memory-bank-llm' || proj.endsWith('-memory-bank-llm')) continue;
    const projDir = path.join(SRC, proj);
    let st; try { st = fs.statSync(projDir); } catch (_) { continue; }
    if (!st.isDirectory()) continue;
    let files; try { files = fs.readdirSync(projDir); } catch (_) { continue; }
    for (const f of files) {
      if (!f.endsWith('.jsonl')) continue;
      const src = path.join(projDir, f);
      let s; try { s = fs.statSync(src); } catch (_) { continue; }
      if (!s.isFile() || s.mtimeMs < cutoff) continue;
      checked++;
      const dest = path.join(destRoot, proj, f);
      let d = null; try { d = fs.statSync(dest); } catch (_) {}
      if (d && s.mtimeMs <= d.mtimeMs) continue;
      try {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
        copied++;
      } catch (_) { /* 잠긴 라이브 파일 등 — 다음 실행이 재시도 */ }
    }
  }

  // 2) 상대 PC 미러 폴더 → memory-bank 색인 소스 등록 (자기 호스트 제외, 변경 시에만 쓰기)
  //    agent-sources.json 은 PC 로컬 파일 — 사용자명이 달라 절대경로가 PC마다 다른 문제를 여기서 흡수.
  let sources = [];
  try {
    sources = fs.readdirSync(TRANS)
      .filter(d => d.toLowerCase() !== HOST.toLowerCase())
      .filter(d => { try { return fs.statSync(path.join(TRANS, d)).isDirectory(); } catch (_) { return false; } })
      .sort()
      .map(d => ({ name: 'claude-code-' + d.toLowerCase(), sourceDir: path.join(TRANS, d) }));
  } catch (_) {}
  const json = JSON.stringify(sources, null, 2);
  let prev = null; try { prev = fs.readFileSync(AGENT_SOURCES, 'utf8'); } catch (_) {}
  if (prev !== json) {
    try {
      fs.mkdirSync(path.dirname(AGENT_SOURCES), { recursive: true });
      fs.writeFileSync(AGENT_SOURCES, json);
    } catch (_) {}
  }

  if (verbose) console.error(`[transcript-mirror] host=${HOST} checked=${checked} copied=${copied} remote-sources=${sources.length}`);
} catch (e) { if (verbose) console.error('[transcript-mirror] error: ' + (e && e.message)); }
process.exit(0);
