# model 필드 없는 에이전트 정의는 메인 모델(Fable)을 상속한다 — 팬아웃 전 정의 확인

2026-09-05, 문헌 검색 4기를 `search-specialist`로 팬아웃했더니 4기 전부 Fable로 돌았다. 정의 파일(`~/.claude/agents/search-specialist.md`)에 `model:` 필드가 없었고, Agent 툴 기본값은 "부모 상속".

## 규칙
- 팬아웃 전에 `grep -L "^model:" ~/.claude/agents/*.md` 로 model 미지정 정의를 확인.
- 미지정이면 Agent 호출에 `model: "sonnet"`(또는 haiku) 명시하거나 정의에 박는다. 09-05에 search-specialist·technical-researcher 에 `model: sonnet` 추가.
- 티어 원칙(CLAUDE.md §2): 검색·추출 = sonnet, 기계적 변환·서지 갱신 = haiku, 화학 판정·종합 = opus, 오케스트레이션·최종 통합만 Fable.
