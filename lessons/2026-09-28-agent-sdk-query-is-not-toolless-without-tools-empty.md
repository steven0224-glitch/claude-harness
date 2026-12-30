# Agent SDK query()는 `tools: []` 없이는 도구가 켜진 에이전트다 — maxTurns:1·settingSources:[] 로는 안 막힌다

- **문제**: memory-bank 헤드리스 워커(요약·fact 추출·ontology)가 요약 대상 대화 속 지시를 실행했다. Task 서브에이전트 스폰("achird 프로젝트 전체를 감사하세요…"), Bash, Read, `gh issue create` 시도까지 있었다. 비자명했던 이유: 코드에 `maxTurns: 1`·`settingSources: []` 가 있어 "한 턴짜리 텍스트 변환"처럼 보였다. 실제로는 기본 Claude Code 도구 세트 전체가 켜져 있었다.
- **접근**:
  1. 로컬 워커 transcript(`~/.claude/projects/*-memory-bank-llm/*.jsonl`, 9,663개)에서 assistant `tool_use` 블록을 도구별로 집계했다. 결과는 1,180개 파일 · Bash 1,203 · Glob 34 · Read 9 · Task 7 · TaskOutput 4 · Write 1 · Skill 1 · TodoWrite 1.
  2. 각 `tool_use` 를 `tool_use_id` 로 `tool_result` 와 짝지어 실제 실행 여부를 판정했다. 쓰기와 외부 호출은 전부 "requires approval" 로 거부됐다. cwd 밖 탐색은 "blocked… allowed working directories" 로 차단됐다. 결론: 부작용 0. Task 는 실행됐지만 서브에이전트가 빈 cwd 에 갇혀 있었다.
  3. 설치된 SDK(0.1.77)의 `runtimeTypes.d.ts` 와 `sdk.mjs` 의 인자 매핑을 확인했다. `tools: []` 는 `--tools ""` 로 바뀌어 모든 built-in 도구를 끈다.
- **안 간 길**:
  - `allowedTools: []` 를 쓰지 않은 이유: 이 옵션은 자동 승인 목록이지 제한이 아니다(타입 주석에 "To restrict… use `tools`"). 비워도 도구는 모델 컨텍스트에 그대로 남는다.
  - `maxTurns: 1` 만으로 막히지 않는 이유: 첫 턴의 tool_use 는 그대로 실행된다. Task 서브에이전트는 자기 턴 루프를 따로 돈다.
  - `persistSession: false` 는 넣지 않았다. transcript 누적 문제는 별개이고 resume 과 상호작용을 검증하지 않았다. 후속 과제로 남긴다.
  - 실행 중인 구 코드 워커(MCP 서버 8개 · backfill 워커)는 kill 하지 않았다. 다른 세션 소유이기 때문이다.
- **결정 근거**: `tools: []` 는 도구를 모델 컨텍스트에서 제거한다. `permissionMode: 'dontAsk'` 는 사전 승인이 없는 호출을 거부하므로 MCP 도구까지 막는다. `maxTurns: 1` 은 루프를 막는다. 세 옵션을 `src/llm.ts TOOLLESS_QUERY_OPTIONS` 한 곳에 정의하고 query() 호출 3곳(callOnce · summarizer callClaude · translate-facts.mjs)에 spread 했다. resume 에는 영향이 없다: 저장된 메시지를 재생한 뒤 도구 없는 한 턴만 더한다.
- **재사용 룰**: Agent SDK `query()` 로 "텍스트만 변환"하는 워커를 만들 때는 `tools: []` 와 `permissionMode: 'dontAsk'` 를 명시한다. 신뢰할 수 없는 텍스트(transcript·웹·문서)를 프롬프트에 넣으면 기본값은 도구가 켜진 에이전트다.
  - 예외: 워커가 실제로 도구를 써야 하면 이 룰 대신 `tools: ['Read']` 처럼 최소 목록만 준다.
- **"Warmup" 사이드체인**: `agent-*.jsonl` 의 "Warmup" 은 CLI 가 자체적으로 보내는 캐시 예열이다. 도구 호출이 보여도 결과는 전부 `Warmup` 스텁 에러이고 실행은 0이다(1,237건 확인). 노이즈로 취급한다.
- **검증**:
  - `test/llm-toolless.test.ts` 2건 통과. 전체 스위트는 502/503 통과. 실패 1건(`multi-concept`)은 패치 전에도 같은 값으로 실패했다.
  - `tsc --noEmit` exit 0.
  - 실측: 미끼 프롬프트("use the Bash tool… spawn a Task subagent")로 callHaiku 와 summarizer 를 실제 호출했다. 새 세션 2개(`6d437e26…`, `6106b218…`) 모두 `tool_use` 0이었고, 모델은 "Bash·Task 도구가 없다"고 답했다.
- 관련: `2026-09-28-transcript-mirror-copies-ttl-pruned-worker-sessions.md`(같은 워커 세션의 미러 누적), refs `memory-bank.md` 함정 2(재적용 패치).
