# 데스크탑 세션 시작 컨텍스트 166k — 측정법과 감량 (2026-12-04)

**증상**: 데스크탑 Code 탭 새 세션 첫 응답의 `cache_creation_input_tokens` 가 166,414.

**측정법**: 데스크탑에는 `/context` 가 없다. 번들 CLI 로 같은 설정을 읽혀 분해한다.
`"$HOME/Library/Application Support/Claude/claude-code/<ver>/…/claude" -p "/context"` (Projects 폴더에서 실행, 1~2분).
같은 시점 CLI 는 71k — 나머지 약 95k 는 데스크탑 전용(앱 시스템 프롬프트·브라우저/아티팩트/iOS 도구 스키마·지연 도구 이름 목록)이라 사용자가 못 줄인다.
첫 턴 실측: 세션 jsonl 의 첫 assistant `usage`.

**줄일 수 있던 것(실측, CLI 기준)**:
- 스킬 목록 33.9k → 16.5k: 60일간 `Skill` 호출 0회인 스킬 200개를 `skillOverrides` name-only, claude.ai 동기화 중복 과학 스킬 24개(두 이름형 `anthropic-skills:x`·`x:x`)는 off. 백업 `backups/settings.json.bak-20261204-skilloverrides`.
- MCP 지시문 11.2k → 8.3k + 지연 이름 목록 약 9k(추정): ArtCraft 10종·rea 를 `scripts/mcp-park.sh off` 로 보관(`mcp-parked.json`). 켜기는 `mcp-park.sh on <name>`, 새 세션부터.
- 지연 MCP 도구도 데스크탑에서는 이름이 전부 목록에 실린다 — 도구 수백 개짜리 서버(lightcraft 326·rea 207·Higgsfield 222)는 안 쓰면 꺼야 한다.

**함정**: claude.ai 동기화 스킬은 CLI 에서 bare·`anthropic-skills:x`, 데스크탑에서 `x:x` 로 이름이 다르다 — override 는 두 형태 다 넣는다.
`set_session_connector_enabled(false)` 가 "already disabled" 를 돌려줘도 현재 세션 상태는 connected 로 남았다 — 새 세션에서 확인.
