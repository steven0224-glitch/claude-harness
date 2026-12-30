# memory-bank backfill 워커가 세션 시작마다 되살아나 CPU 99% (2026-09-29, 맥)

증상: 전체 CPU 99%. 상위 = fseventsd 79% · OneDrive 35~125% · Avast 46% · 수명 짧은 `node …/claude-agent-sdk/cli.js --max-turns 1` 여러 개(각 20~30%).
원인: `~/.claude/plugins/memory-bank/scripts/backfill-extract-worker.js` 가 추출 대기 세션(약 1.1만)을 처리하며 Claude SDK 세션을 **분당 ~128개** 띄움(`~/.claude/todos` 에 1분 128파일) → node 기동 CPU + 파일 생성 → fseventsd·백신 연쇄.
재발 경로: SessionStart 훅 `fact-consolidate-hook.js` 128행 `if (pendingExtract) spawnDetached('backfill-extract-worker.js')` — 대기분이 남아 있으면 **세션 시작·재개마다** 자동 재기동. wip 에 "백필 보류(2026-08-15 사용자 결정)"라 적어 둬도 훅은 모른다.
진단 순서: `top -o cpu` → node 부모 추적(`ps -o ppid=`) → `find ~/.claude/todos -mmin -1 | wc -l` 로 생성 속도.
즉시 조치: `kill <backfill-extract-worker pid>` → CPU 99%→30~38%, todo 생성 128→2/분. fact-extract-worker(실시간 추출)는 부하 작아 유지.
영구 조치는 사용자 결정(플러그인 스크립트·settings 수정 = 업데이트 시 덮일 수 있음).
**적용한 영구 조치(사용자 선택 1, 2026-09-29):** `fact-consolidate-hook.js` 에 로컬 스위치 — 플러그인 루트 `~/.claude/plugins/memory-bank/.no-auto-backfill` 파일이 있으면 backfill 자동 재기동 안 함. 검증: 스위치 있음 → 훅 실행 후 워커 0, 스위치 제거 → 1(대조군). 다시 켜려면 파일 삭제. ⚠ 플러그인 업데이트(git pull)로 스크립트가 덮이면 스위치 검사 줄이 사라진다 — 업데이트 후 `grep no-auto-backfill scripts/fact-consolidate-hook.js` 로 확인. 파일·수정 모두 맥 로컬(데스크탑 별도).
