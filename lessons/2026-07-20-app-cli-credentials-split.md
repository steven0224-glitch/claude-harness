# Claude Code: 데스크탑 앱과 CLI는 자격증명 저장소가 다르다

## 문제
데스크탑 앱에서 `/logout` → 재로그인 완료 후에도 headless `claude -p`가
`401 OAuth access token has expired`로 실패. 앱 세션은 멀쩡히 돌아가는 상태라
"재로그인 했는데 왜?"가 비자명했다.

## 접근
1. 401 직후 `~/.claude/.credentials.json` mtime 확인 → 재로그인 전 날짜(07-13) 그대로 = 앱 로그인이 이 파일을 안 건드림
2. `cmdkey /list`로 Credential Manager 확인 → claude/anthropic 항목 없음 → CLI가 보는 건 만료된 `.credentials.json`뿐임을 확정
3. 터미널 `claude` → `/login` (사용자 실행) → mtime 갱신 + 같은 프로브 정상 응답으로 검증

## 결정 근거
- 데스크탑 앱은 자체 저장소에 토큰 보관, CLI는 `~/.claude/.credentials.json` — **한쪽 로그인이 다른 쪽을 갱신하지 않는다.**
- agent-sdk 헤드리스(memory-bank Haiku 요약·fact 추출, cron 자동화 등)는 전부 CLI 쪽 토큰을 탄다 → CLI 토큰 만료는 앱이 멀쩡해도 백그라운드 자동화를 조용히 전멸시킨다.

## 재사용 룰
- "재로그인 했는데 headless/자동화만 401" 냄새 → 앱이 아니라 **터미널 `claude` → `/login`**이 맞는 처방. `.credentials.json` mtime 한 줄로 즉시 판별.
- 통하지 않는 조건: API 키(env) 인증을 쓰는 도구는 이 분리와 무관.

## 검증
- `/login` 후 `.credentials.json` mtime 07-20 22:19 갱신 + `claude -p --model haiku` 프로브 정상 응답 (이 세션 실측)
- 관련: 2026-07-20-onedrive-symlink-not-synced.md (같은 날 2PC 마무리 작업에서 연달아 발견)
