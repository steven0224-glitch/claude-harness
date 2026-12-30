# `claude -p` 헤드리스 호출은 `--tools ''` 로도 MCP 도구 스키마를 못 막는다 — 호출당 61만 토큰

2026-10-29, achird-local `ask_claude()` 점검 중 발견.

## 증상
`claude -p --tools '' --no-session-persistence --settings '{"disableAllHooks":true}'` 로 Haiku 에 "hello world" 1회:
`cache_creation_input_tokens: 610,104`, `total_cost_usd: 0.61`, 17.7초. init 이벤트의 `tools` 목록에
`mcp__claude_ai_Claude_Docs__*` 등 사용자 전역 커넥터 수십 개가 들어 있었다.

## 원인
`--tools ''` 는 내장 도구(Bash·Read…)만 비운다. MCP 서버는 `~/.claude.json`·claude.ai 커넥터에서 그대로 붙고,
그 도구 스키마 전부가 매 호출 시스템 프롬프트에 실린다. 서브프로세스 cwd 가 어디든 사용자 레벨 설정은 상속된다.

## 해결
```
--strict-mcp-config --mcp-config '{"mcpServers":{}}'
```
같은 호출이 `cache_creation_input_tokens: 13,535`, `$0.0027`, 수 초. 45배.
achird 요약 생성이 40~60초 → 21초(스트리밍 첫 조각 1.8초)로 줄었다.

## 일반화
- `claude -p` 를 프로그램에서 부르는 모든 곳(러너·훅·스크립트)에 위 두 플래그를 기본으로 박을 것.
- 비용·속도 의심 시 `--output-format stream-json --verbose` 의 `system/init` 이벤트에서 `tools` 길이와
  마지막 `result` 의 `usage` 를 먼저 본다 — 프롬프트 길이가 아니라 도구 스키마가 범인일 수 있다.
- `--include-partial-messages` 를 더하면 `stream_event.content_block_delta.delta.text` 로 토큰 스트리밍이 된다
  (achird `/chat/stream`·`/summary/stream` 이 이 경로).
