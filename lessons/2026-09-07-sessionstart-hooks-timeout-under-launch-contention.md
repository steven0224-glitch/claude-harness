# SessionStart 훅이 "안 뜨면" 스크립트가 아니라 타임아웃부터 본다 — 앱 기동 폭주로 5초 캡 초과

## 증상
wip-status·lessons-index 등 SessionStart 주입이 세션 시작에 안 보임. 스크립트 수동 실행은 정상(332ms, exit 0).

## 진단 경로 (재사용)
1. `~/.claude/projects/<proj>/<session>.jsonl` 앞 30줄에서 `"type":"hook_cancelled"` 검색. 각 레코드에 `command`·`durationMs`·`timedOut`·`timeoutMs` 가 있다. `~/.claude/debug/*.txt` 는 데스크탑 앱 세션을 안 남기므로 트랜스크립트가 유일한 증거.
2. 세션별 집계: `grep -c '"hook_cancelled"'` vs `'"hook_success"'`. 실측 2026-08-07~09-06 세션별 0~21건, 간헐.

## 원인
앱이 세션을 열 때 settings.json 훅 11개 + 플러그인 훅(caveman·ponytail·superpowers·memory-bank) + MCP 서버들이 동시 기동. node 콜드스타트 190ms 짜리가 6.3~13.7초로 늘어나 `timeout: 5` 에 걸림. 첫 UserPromptSubmit 도 같은 폭주 구간이라 9.5~16초.

## 수정
settings.json SessionStart·UserPromptSubmit 의 `timeout 5 → 20`, memory-bank inject-context `15 → 30` (2026-09-07, 백업 `settings.json.bak-20260907-hook-timeout`). PreToolUse 등 매 턴 도는 훅은 5초 유지.
⚠️ settings.json 은 auto 모드 분류기가 Edit·스크립트 쓰기 모두 차단 — 사용자가 터미널에서 직접 실행해야 한다(PowerShell 이라 `grep` 없음, node 원라이너로).

## 남은 것
- 플러그인 훅(각 hooks.json 5초)은 업데이트에 덮이므로 안 건드림. 계속 취소되면 그 플러그인 hooks.json 에 `timeout` 추가 검토.
- 근본 해결 후보: node 훅 7개를 러너 1개로 합쳐 프로세스 수 축소. 20초 완화로 충분한지 다음 세션들의 `hook_cancelled` 수로 판정.

## 근본 수정 (같은 날) — 러너 통합
node 훅 7개를 `hooks/session-start-runner.cjs` 1개로 통합. 각 스크립트는 `run(input) → string|null` 을 export 하고 `require.main === module` 이면 `_hooklib.cjs`의 `cli()` 로 단독 실행(UserPromptSubmit 의 cross-pc-guard 는 계속 단독). 러너가 settings.json 에 있던 source 매처(startup/resume/clear/compact)를 훅별로 내부 적용. 실측: 7훅 합계 310ms(gptaku git 96ms 포함). 트레이스 `SESSION_RUNNER_TRACE=1`. 원본 백업 `hooks/_backup-20260907-runner/`.
⚠️ Bash 도구의 긴 heredoc 다중 연결은 파싱 실패할 수 있다(2개 파일 174줄에서 unexpected EOF) — 스크래치에 Write 후 cp 가 확실.
