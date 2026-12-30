# Fable 5.1·5.2 프롬프팅 처방 — 원문 블록

출처: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-1 (2026-09-03 반영)
원문 전체(en·ko)는 `refs/anthropic-docs/{en,ko}/build-with-claude/prompt-engineering/prompting-claude-fable-5-1.md` (2026-10-08 미러). 이 파일은 발췌+판정표만 유지.
CLAUDE.md §10 이 요약, 여기가 전문. 항목 번호는 §10 과 동일.
5.2 열(2026-11-20): 근거는 `refs/anthropic-docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2.md` 의 H2(따옴표 안이 H2 제목) · `en/models/fable-5-2/migration-guide.md` "Behavior changes" · `en/models/fable-5-2/whats-new-fable-5-2.md` "Behavior differences". 5.2 원문은 미러에서 읽는다(여기 발췌 안 함 — 반영한 문구가 없음). 하네스 확인은 앱 번들 CLI 2.1.326 바이너리 문자열 검색.

## 적용 판정표

| # | 항목 | 이 환경 상태 | 반영처 | 5.2 대조 (2026-11-20) |
|---|---|---|---|---|
| 1 | Effort 스윕 | CLAUDE.md §2 라우팅으로 커버 | — | **변경** "Calibrate effort": 기본 `high` 유지, `low` 는 코딩에서 5.1 상위 effort 에 근접, `medium` 은 대화형 코딩·채팅, `xhigh` 는 측정 이득 시만. `high` 이상은 인사에도 사고하므로 단순 턴은 effort 를 내린다. §2 와 같은 방향 — 편집 없음. per-message effort(캐시 유지 전환)는 2.1.326 바이너리에 베타 헤더 문자열이 없어 미사용으로 판단 → §2 "전환은 세션 시작/compact 직후" 유지 |
| 2 | 히스토리 append-only | 하네스(Claude Code) 소관 | N/A | "Review prompts and harnesses designed for earlier models" 셋째 항목으로 흡수. 5.2 는 모든 계정에서 prefix check 실패 시 400. 하네스 소관 — N/A 유지 |
| 3 | 끝까지 실행 + 산출물 범위 | 하네스 시스템 프롬프트에 이미 삽입 | — | **변경** "Finish the whole task": 일상 장애물(에러·타임아웃·잠긴 파일)은 진단 후 우회, 의도된 차단은 건드리지 않고 보고. 2.1.326 에 같은 취지 `# Finishing work` 블록(플래그 `finishing_work`) 존재 → 하네스 소관, 중복 금지 |
| 4 | 진행 업데이트 | 하네스 시스템 프롬프트에 이미 삽입 | — | **변경** "Keep users informed during long turns": 무음 턴 리마인더(하네스)·시작 한 줄·몇 호출마다 한 줄. 2.1.326 이 리마인더(`silent_turn_reminder`, 기본 5턴 · 별도 플래그의 시간형은 60초)·시작 문구(`turn-updates`)·`thinking-display-updates` 베타를 모두 씀. 이 세션에서 리마인더 수신 실측 → 유지 |
| 5 | 독립 툴 호출 배치 | 하네스가 turn-scoped 로 주입 중 | §10 한 줄 보강 | 5.2 문서에 없음 — 유지 |
| 6 | 서브에이전트 논블로킹 | Agent 툴 기본 background | — | 5.2 문서에 없음 — 유지 |
| 7 | mannered prose 제거 | 미반영 | §10 + 본문 아래 | 5.2 문서에 없음(5.2 글은 5.1 보다 높게 평가됨). 모델과 무관한 산문 규칙이고 `korean-writing-rules.md` 와 같은 방향 → 유지 |
| 8 | 포맷 규칙 | 출력 스타일 + "Writing for the user" 로 커버 | — | 5.2 문서에 없음 — 유지 |
| 9 | 출처 인용 표시 | 미반영 | §10 + 예시 아래 | 5.2 문서에 없음 — 유지(하네스 저작권 규칙과도 일치) |
| 10 | 범위·테스트 제한 | 하네스 "Delivering work" 가 부분 커버, 테스트 조항 없음 | §10 + 본문 아래 | 5.2 문서에 없음. "Say who owns the code" 에 따르면 소유 언급이 없을 때 5.2 는 기존 구조에 덧붙이고 주변 문제는 보고만 한다 → §10 범위와 같은 방향, 유지 |
| 11 | low effort 검색 생략 | 미반영 | §10 + 본문 아래 | 5.2 문서에 없음 — 유지(모델 무관 검색 규칙) |
| 12 | 압축 요약 보존 | Claude Code 압축 프롬프트는 CLAUDE.md 로 제어 불가 | `/compact <지시>` 수동용으로 아래 보관 | 5.2 문서에 없음 — 유지 |
| 13 | 수술적 편집 | 미반영 | §10 | 5.2 문서에 없음 — 유지 |
| 14 | xhigh/max 긴 산출물 | 미반영 | §10 + 본문 아래 | 5.2 문서에 없음 — 유지. 5.2 는 `xhigh` 를 측정 이득 시만, `max` 를 천장 측정·과학/수학 같은 열린 문제로 한정("Calibrate effort") |
| 15 | 세이프가드 오탐 | 사용자 측 질문 표현 | §10 | **변경** "Safeguard refusals": 오탐 회피 3팁이 빠지고 거절 카테고리 6종(`cyber`·`bio`·`frontier_llm`·`reasoning_extraction`·`general_harms`·`null`)과 검증 프로그램 안내로 바뀜. 3팁은 반증이 없어 유지, `reasoning_extraction` 금지는 §1 에 이미 있음 |
| 16 | 비전 크롭 | Read 가 이미지 지원, 크롭은 PIL 로 직접 | §10 | 5.2 문서에 없음 — 유지 |
| 17 | 승인 문구 구체화 | 사용자 측 습관 · 출력 스타일 예외 2 가 "외부 전송" 을 확인 대상으로 둠 | — (flag) | **신규** "Approvals": 계속 시킬 때 "continue" 대신 원하는 행동을 말한다. 승인 규칙이 넓으면(예: 외부 메시지 전송) 일상 요청의 절반을 보류함. 사용자가 상주하는 대화형이라 영향 낮음 — 편집 없음 |
| 18 | 코드 소유 문장 | 어디에도 없음(하네스 바이너리 0건) | — | **신규** "Say who owns the code": "You are the owner…" 문장은 넣지 않는다. 사용자 소유·최소 변경 선호(§10 범위·ponytail)이고, 넣으면 출력 토큰 +70~80%·무요청 변경이 붙으며 범위 규칙으로도 안 막힌다 |
| 19 | 서브에이전트 기대치 | 하네스 Agent 툴 설명이 비용·위임 조건·브리프 방법을 서술(플래그 `subagent_steer_delegation`) · §2 직접 실행 기본 | fable-orchestrator Cost and effort | **신규** "Set expectations for subagents" + migration "Behavior changes" 2: 5.2 는 `xhigh`/`max` 에서 자기 검토 서브에이전트를 스스로 띄운다 |
| 20 | caution 누적 | 하네스 `# Memory, notes and feedback` 블록(플래그 `notes_and_feedback`)이 노트 속 caution 재검토를 지시 · CLAUDE.md "금지/never" 줄 전수 확인 — 전부 사유 동반 | §10 규칙 문장 한 줄 | **신규** "Keep caution from piling up": "never" 는 예외 없는 절대로 읽힌다 → 새 규칙은 범위·사유를 붙이고 "X 전에 확인" 형태로. 기존 줄 편집 없음 |
| 21 | 이전 모델용 지시 재검토 | 아래 prompt-audit 3차 | CLAUDE.md 레이어 계약 · §10 | **신규** "Review prompts and harnesses designed for earlier models": 위임 지시·토큰 예산 노출·"treat that answer as done"·사고 줄이기 문구·문체 하드캡·누적 규칙. 발견은 문체 하드캡 1건(caveman) |
| 22 | 보고서 가독성 | 출력 스타일(첫 줄 행동·상태 재진술·완료 구체화) + 하네스 "Writing for the user" 블록(플래그 `willow_tern`) | — | **신규** "Make reports easy to follow": 커버됨 — 추가 안 함 |
| 23 | 모델 전환 시 thinking 손실 | fable-orchestrator Context hygiene 에 서술 | — | **신규** whats-new "Breaking changes": 5.2 thinking 블록은 Mythos 5.2 외 어떤 모델도 못 읽음(5.1·Opus 5.5 포함). 기존 서술과 일치 |

## 7. Mannered prose

Mannered prose substitutes metaphor and flourish for direct statement. Instead of "a parameter worth varying," the mannered writer produces "a dial worth turning." Instead of "this point still matters," they write "this point earns its keep." The phrases exist to display the writer, not to convey the idea, and readers can tell. That is why mannered prose irritates: it makes the reader work harder so the writer can perform. It is also imprecise. Metaphors drag in connotations the writer did not choose and cannot control. The fix is to say what you mean. When a literal phrase is available, use it.

## 9. 출처 인용 — 올바른 응답 예시

<example>
<user>look up how the Riverton Ledger and the Coast Dispatch each covered the Harbor Bridge closure and compare their reporting</user>
<response>
[WebSearch: Harbor Bridge closure Riverton Ledger]
[WebSearch: Harbor Bridge closure Coast Dispatch]
Both outlets agree on the basics: the bridge closed on March 3 after inspectors found cracked welds, and the state expects repairs to take about eight months. Where they differ is emphasis. The Ledger treats it as a local-economy story. The Dispatch frames it as a funding failure; its editorial calls the closure "entirely foreseeable." Read together, the Ledger explains who is affected now and the Dispatch explains how it came to this — neither account alone gives the whole picture.
</response>
<rationale>CORRECT: organized around where sources agree/differ, not a walk through either article. Each source conveyed in one or two sentences of the assistant's own indirect speech. One short marked phrase from one source; every other claim reworded.</rationale>
</example>

## 10. 범위·테스트 제한

If, while working or testing, you find a pre-existing bug, a performance concern, or behavior the task doesn't mention, don't fix, optimize or extend it in this change unless the requested behavior cannot work without it; report it as a follow-up in your summary. Where the task is ambiguous, implement the reading its wording and the surrounding code most directly support, state that assumption in your summary, and don't build for the other readings as well. Verify your work however you like; scratch scripts and quick checks need not be kept. Commit tests only where the task asks for them or this repository already keeps tests for this kind of change, sized like the neighboring test files — roughly one focused test per stated behavior — and don't turn scratch checks into additional permanent test files. This is about extras only: implement every behavior the task asks for, completely.

## 11. 검색 트리거

When a query centers on a name you do not confidently recognize, or recognize from a fast-moving area like AI models and developer tools where the landscape shifts within months, the name itself is the thing to verify: search before answering, and include the name as the user wrote it in at least one query alongside any reformulations. This holds even when you have some background on it — partial background is exactly what makes an out-of-date answer sound authoritative, so familiarity is not a reason to skip the search.

## 12. 압축 요약 보존 (`/compact` 에 붙여 쓰는 용도)

Summarize the transcript inside <summary></summary> tags. Include relevant information in the summary such that this conversation will be continued by a new context window without needing to redo work or be reprovided with relevant constraints or context. Be sure to preserve: (1) any difficulties or problems that came up, and how they were handled or resolved; (2) any possibilities, options, or approaches that were raised, tried, or set aside, and why; (3) anything that was asked for, decided, agreed, ruled out, or established as a preference, constraint, or boundary — stated exactly; (4) exactly where things stand now — what has been covered, settled, or completed so far; (5) anything still open, unresolved, promised, or expected to happen next; (6) specific details that would be hard to reconstruct — names, numbers, dates, exact wording, links or references — kept exactly. Be complete on these even at the cost of length; keep everything else concise. Weight the two voices differently: keep what the user said, asked for, shared, or established carefully and close to their own words; your own explanations and reasoning can be condensed much further, to what they concluded or produced — as long as nothing in the six items above is dropped.

Sonnet 5.6 세션이면 아래를 덧붙인다(기본 압축은 경로를 80% 미만만 보존, 2026-12-22 Sonnet 5.6 가이드 "Keep file paths in summaries"):

Keep every file path, directory, and file name mentioned so far verbatim, along with what was done or decided for each.

## 14. xhigh/max 긴 산출물

Everything produced in one reply, including any reasoning or drafting done before the reply, counts toward a single limit. If that limit is reached before the reply is finished, the person receives a cut-off response and has to start over. Composing an entire output or deliverable in full as reasoning and then again as a reply would double the length of the turn without improving the result, so don't do that.

Instead, when the person has asked for a long or effort-intensive deliverable such as a multi-section document, a large table or dataset, or a complete code file, spend extra effort on understanding the request, checking the inputs the answer depends on, settling the structure and other difficult decisions, and otherwise using the reasoning space to reason and the output space to write an output. Usually it is not needed to draft an output multiple times.

## 범용 best-practices 페이지 판정표 (2026-09-03)

출처: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices

| 항목 | 상태 | 반영처 |
|---|---|---|
| 명확·직접 지시, 맥락(이유) 제공, 예시 3~5개, XML 태그 | 사용자 프롬프팅 습관 | — |
| 롱컨텍스트: 자료 위·질문 아래·인용 먼저 | 미반영 | §10 |
| 역할 부여 | agents 정의에 있음 | — |
| 진행 요약 | 하네스 주입 | — |
| 마크다운 억제 블록 | 5.1 에선 제거 권고. 출력 스타일은 억제 블록 아님 | — |
| LaTeX 금지, 문서 생성 | 필요 시 개별 지시 | — |
| prefill 마이그레이션, thinking 설정, budget_tokens | API 전용 | N/A |
| 행동 기본값(default_to_action / 보수) | 하네스 autonomy 블록 | — |
| 병렬 툴 호출 | 하네스 + §10 | — |
| 과잉 사고 억제·접근법 커밋 | 미반영 | §10 |
| 컨텍스트 압축·멀티윈도우·상태 저장 | 하네스 Context management + CLAUDE.md §7 wip | — |
| 자율성·안전 균형 | 하네스 + 출력 스타일 예외 2 | — |
| 구조적 리서치 | insane-research 스킬 | — |
| 서브에이전트 과용 억제 | CLAUDE.md §2 | — |
| 임시 파일 정리 | scratchpad 디렉터리 + §10 스크래치 미커밋 | — |
| 과잉 엔지니어링 | ponytail | — |
| 테스트 하드코딩·삭제 금지 | 미반영 | §10 |
| 열지 않은 코드 추측 금지 | 미반영 | §10 |
| 비전 크롭 | §10 | — |
| 프론트엔드 미학 | frontend-design 스킬 | — |
| 과잉 강조("CRITICAL/MUST") 오버트리거 | 미반영 | §10 |

### 원문 — 테스트 무결성

Please write a high-quality, general-purpose solution using the standard tools available. Do not create helper scripts or workarounds to accomplish the task more efficiently. Implement a solution that works correctly for all valid inputs, not just the test cases. Do not hard-code values or create solutions that only work for specific test inputs. If the task is unreasonable or infeasible, or if any of the tests are incorrect, please inform me rather than working around them. It is unacceptable to remove or edit tests because this could lead to missing or buggy functionality.

### 원문 — 접근법 커밋

When you're deciding how to approach a problem, choose an approach and commit to it. Avoid revisiting decisions unless you encounter new information that directly contradicts your reasoning. If you're weighing two approaches, pick one and see it through. You can always course-correct later if the chosen approach fails.

### 원문 — 조사 후 답변

Never speculate about code you have not opened. If the user references a specific file, you MUST read the file before answering. Make sure to investigate and read relevant files BEFORE answering questions about the codebase.

## 판정표 3 — 플랫폼 비용·성능 아티클 (2026-09-10)

출처: https://claude.com/blog/reducing-cost-and-improving-performance-with-claude-platform
세 지렛대: 프롬프트 캐시 적중률 · 구세대 모델용 프롬프트 잔재 제거 · effort 보정. 이 환경은 Claude Code(구독)라 API 코드는 없음(Projects 전체 grep: anthropic SDK 호출 0) → `cost-optimize`·`hillclimb`·Batch·breakpoint·pre-warm·TTL 은 N/A.

| 항목 | 이 환경 상태 | 반영처 |
|---|---|---|
| 캐시: effort/모델 중간 전환 금지 | `effortLevel: high` 고정, 전환 규칙 없었음 | CLAUDE.md §2 한 줄 |
| 캐시: 시스템 프롬프트 내 동적 값 | SessionStart 주입은 세션 내 불변, UserPromptSubmit 주입은 메시지 측 → 무해 | — |
| 캐시: 툴 정의 순서·defer_loading | 하네스 ToolSearch 지연 로딩이 담당 | N/A |
| 캐시: 시스템 프롬프트 변경은 메시지로 | CLAUDE.md 는 세션 시작 로드, 중간 편집 반영 안 됨 | N/A |
| 잔재: 검증 의식·강조·스캐폴드·오래된 few-shot·모순 규칙 | `/claude-api prompt-audit` 첫 실행 — 아래 결과 | 적용 4·보류 5 |
| effort: 5.1 low ≈ 5 high @1/3 비용 | §2 라우팅 유지. 기본 high→medium 하향은 측정 없이 안 함(memory `feedback_daytime_changes_measured_optimization`) | — |

## 판정표 4 — 모델 선택 가이드 (2026-11-11)

출처: https://claude.dev/blog/which-claude-model-should-you-build-with/ — 권장 시작점 Opus 5.5 `medium`. 현행 라인업 Haiku 5.5 · Sonnet 5.5 · Opus 5.5 · Fable 5.2.

| 항목 | 이 환경 상태 | 반영처 |
|---|---|---|
| 상향 순서: 자기검증 → effort +1 → 윗 모델을 더 낮은 effort로 | `xhigh` 를 최난도용으로만 둠 | CLAUDE.md §2 · fable-orchestrator Cost and effort |
| Opus 5.5 `medium` ≈ `high` −2.5점 @70% 비용 | 기본 high 유지 — 하향은 자체 측정 후(판정표 3 행과 같은 사유) | — |
| `low` → 실패분만 `high` 재실행 | 미반영 | fable-orchestrator Tiered re-run |
| Sonnet: 스펙 명확해도 어려운 마이그레이션·성능은 Opus | 라우팅 표에 없었음 | fable-orchestrator default-worker 행 |
| Haiku: 긴 루프 약함, 100K 초과 프롬프트는 5배 가격 | 없었음 | fable-orchestrator task-worker 행 |
| 모델 전환 시 thinking 블록 손실(하향 시) | 캐시 사유만 있었음 | fable-orchestrator Context hygiene |
| advisor(Opus+Fable) +1.7점 @2.1배 = 노이즈 수준 · Opus 리드 + Sonnet 워커 25개 = 1/3 절감 | blind peer review 절만 있었음 | fable-orchestrator Optional extension |
| 내장 Explore = 세션 모델(API에선 Opus 상한) | CLAUDE.md §2 와 일치 | — |
| Fable 5.2 preserved thinking·forced `tool_choice` 400 | API 코드 없음 | N/A |

### prompt-audit 결과 (표면: CLAUDE.md · output-style · agents 20 · 훅 주입 문자열 · 자작 스킬 12)

적용:
1. `hooks/daily-pulse.cjs:52` — "첫 응답 서두에 2~3줄로 보여줄 것 · 반드시 언급" → 숫자 캡 + 출력 스타일(첫 줄=행동, 서두 금지)과 모순. ⚠ 있을 때만 한 줄로 재작성.
2. `hooks/lessons-index.cjs:23` — "반드시 먼저 읽을 것" → 평서문 + 이유.
3. `skills/graphify/SKILL.md:208` — "MANDATORY: You MUST … you are doing this wrong" → 계약(Agent 툴·쓰기 가능 서브에이전트·5-10x)만 남기고 압박어 제거. ⚠ graphify 는 업스트림 관리 스킬 — update 시 되돌아올 수 있음.
4. CLAUDE.md §5 — GitNexus 제거 서사(과거형 사건 기록) → refs 이관, 노트북 정션 실측 문장 삭제(Group 2 "history narratives").

보류(의도된 keep):
- `agents/verifier.md` "반드시": 입력 계약·판정 사유 — 이유 있는 계약(keep list 4·5).
- `a-skill-router`·`extract-approach` description 의 "필수/반드시": 라우팅·트리거 텍스트(keep list 6).
- `hooks/cross-pc-guard.cjs:72` "반드시 경고": OneDrive 충돌이라는 실제 제약 + 이유 병기.
- `fablize-gate` deep 모드 "Define the exit proof … verify before final": 검증 의식이지만 production/db/remote-write 한정 + 툴 결과로 훅이 강제 — 산문 아닌 게이트(keep list 3). quick/normal 은 이미 검증 강제 없음.
- 출력 스타일 서두·맺음말 금지: 5.1 은 under-format 경향이라 anti-formatting 룰이 역효과일 수 있으나 ADHD 가독성은 사용자 명시 선호 — 유지, 증상(답이 지나치게 잘림) 관찰 시 재검토.
- 서드파티 스킬(docx·pptx·speckit·korean-privacy-terms·security refs)의 MUST 다수: update 로 덮이므로 편집 안 함. 트리거 시에만 로드.

### prompt-audit 2차 (2026-09-29, 대상 Opus 5.5·Sonnet 5.5 델타)

계기: Opus 5.5(09-22) 출시 + X 게시물(/claude-api prompt-audit 재실행 권고). 가이드 `claude-api/shared/prompt-audit.md` 의 5.5 전용 행만 대조(1차에서 처리한 항목 제외). 표면: CLAUDE.md · 출력 스타일 · agents 20 · hooks · 자작 스킬 · 플러그인 주입 문구(caveman).

| 5.5 델타 패턴 | 결과 |
|---|---|
| 업데이트 억제 문구("don't narrate", "no progress note between calls") — 5.5 는 과소 서술 | **발견 1**: caveman 플러그인 SKILL.md "Tool calls: fire direct. No preamble, plan, or progress note before or between calls." 이 세션에서 하네스의 "user hasn't heard from you" 알림이 10회 이상 반복된 것과 일치. 업스트림이라 CLAUDE.md 레이어 계약에 예외 한 줄 추가(적용) |
| 사고 깊이 산문("think harder"/"don't overthink") → effort | 0건 |
| 추론 과정 재현 지시(reasoning_extraction 거절) | 0건(CLAUDE.md §1 이 이미 금지) |
| 툴 사용 억제("minimize tool calls") | 0건 |
| 비전 스캐폴딩(필수 크롭·OCR 선처리) | CLAUDE.md §10 "비전" 줄은 밀도 높은 자료 한정 조건부 → 가이드도 도구 유지 권고. 유지 |
| 모호한 "AI 룩 피하기" (프론트엔드) | 자작 스킬 0건. 신규 `code-motion-video` 는 금지 기본값을 이름으로 나열(가이드 권장형) |
| Opus 5 / Sonnet 5 용 완화 문구(verbosity·over-verification·"do not be lazy") | 0건 |
| thinking disabled·budget_tokens·forced tool_choice·history-editing | API 코드 없음 → N/A |

### prompt-audit 3차 (2026-11-20, 대상 Fable 5.2 델타)

계기: Fable 5.2 가 기본 Fable(2.1.321). 실행: `/doctor prompt-audit` 가 호출하는 번들 `/claude-api prompt-audit`(2.1.326) 를 이 세션에서 불러 가이드 `shared/prompt-audit.md` 의 5.2 행만 대조 — 1d "Fossils" 5.2 재시험 후보, 1f 숫자 상한, 1g "Who owns the code", keep-list 11. 1·2차 처리분 제외.
표면: `CLAUDE.md` · `agents/{deep-reasoner,default-worker,task-worker,verifier}.md` · `skills/fable-orchestrator/SKILL.md` · 이 파일 · 레이어 계약이 끌어오는 caveman 4.1.0 `skills/caveman/SKILL.md`.
가정: 에이전트 4개는 모두 5.5 계열 핀(`verifier` 는 `sonnet` 별칭)이라 본문을 읽는 모델이 Fable 5.2 가 아님 → 5.2 델타 비적용. API 코드 없음(판정표 3).

| 5.2 패턴 | 결과 | 조치 |
|---|---|---|
| 문체 하드캡 ("Style rules for writing") | **발견 1** (High): caveman 4.1.0 `skills/caveman/SKILL.md:54` "ASD-STE100 is the floor: 20 words max" — 5.2 문서가 예로 든 "one instruction per sentence, in 20 words or fewer" 와 같은 형태. 업스트림이라 편집 불가 | CLAUDE.md 레이어 계약에 "20단어 상한은 세지 않는다, 한 문장 한 생각·능동태는 유지" 예외 추가(적용) |
| 위임 지시 ("Standing instructions to delegate") | 0건. §2 는 직접 실행 기본, fable-orchestrator 는 명시 호출 전용, default-worker 는 "Don't launch reviewer subagents" | — |
| 5.2 의 `xhigh`/`max` 자기 검토 서브에이전트 (migration "Behavior changes" 2) | fable-orchestrator Main 줄이 `max` 만 언급 | Main 줄에 `xhigh`/`max` 조건과 그 이유 추가(적용) |
| 토큰 예산 노출 ("A token budget shown to the model") | 0건. 브리프 템플릿의 "Budget: about <N> tool calls" 는 툴 호출 수이고 수신자가 5.5 워커 | — |
| "treat that answer as done" | 0건 | — |
| 사고 줄이기 문구 ("Instructions to think less") | 0건 | 재발 방지로 §10 규칙 문장 줄에 "사고량은 effort 로" 추가(적용) |
| "never" 절대 규칙 · 누적 caution ("Keep caution from piling up") | CLAUDE.md "금지/never/말 것" 줄 전수 확인 — 전부 사유나 범위 동반(keep-list 1·5) | 새 규칙 작성법만 §10 에 추가(적용) |
| 코드 소유 문장 (1g) | 소유 언급 없음 + 사용자가 최소 변경을 원함(§10 범위·ponytail) + 반복 코드 불만 기록 없음 → 1g 마지막 행 "Not a finding" | — |
| finishing-work·업데이트·서브에이전트 설명·보고서 문구 (keep-list 11) | 하네스 2.1.326 이 같은 취지 블록을 플래그로 주입(판정표 3·4·19·22행). 저장소에 해당 증상 기록 없음 → `add` 조건(증상 관측) 불충족 | — |

flag(편집 안 함):
- 출력 스타일 예외 2 "외부 전송 — 실행 전 확인" 은 5.2 "Approvals" 가 경고한 넓은 승인 규칙 형태. 사용자 상주 대화형이고 하네스 안전 규칙과 같은 내용이라 유지. 무인 실행(예약 작업)에서 보류가 관측되면 재검토.
- 하네스 블록(`finishing_work`·`notes_and_feedback`·`willow_tern`)이 Fable 5.2 세션에 실제로 켜지는지는 GrowthBook 플래그 소관이라 정적으로 확정 못 함. 이 Opus 5.5 세션에는 이 세 블록이 없고, 무음 턴 리마인더와 "act, don't re-derive" 블록만 관측. 다음 Fable 5.2 세션에서 시스템 프롬프트에 `# Finishing work` 가 있는지 확인하면 닫힌다.

## 판정표 5 — Opus 5.6·Sonnet 5.6 (2026-12-22)

출처(전문 읽음):
- https://claude.dev/blog/getting-the-most-out-of-opus-5-6/ (12-21)
- https://claude.dev/blog/rethinking-claude-code-best-practices/ (12-16)
- https://claude.dev/blog/unhobbling-agent-harnesses/ (12-08)
- https://claude.dev/blog/our-prs-doubled-every-45-days/ (12-08)
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6 · prompting-claude-sonnet-5-6
- 번들 `claude-api/shared/model-migration.md` 5.6 절 · `prompt-audit.md` 1i (2.1.354)

claude.dev 에 Sonnet 5.6 전용 글은 없다(2026-12-22 sitemap 확인).

| 권고 | 이 환경 상태 | 조치 |
|---|---|---|
| effort 는 `medium` 에서 시작 | 사용자가 같은 날 `high` 고정 지시 | 유지, CLAUDE.md §2 에 권장값 병기 |
| 테스트 횟수 상한 | 없었음 | CLAUDE.md §10 |
| 다른 에이전트 반대에 맹종 금지 | 없었음 | CLAUDE.md §10 (승인 필요 단계는 예외) |
| 문법을 줄이라는 문체 규칙 제거 (prompt-audit 4차, 1i) | caveman 이 해당 | 같은 날 사용자 지시로 플러그인 끔 |
| 얕으면 지시문보다 effort | 부분 반영 | CLAUDE.md §10 |
| 목표·채점·시간 한도를 주고 방법은 열어 두기, 원본 이미지, 불일치 보고 | 없었음 | CLAUDE.md §10 |
| 시각물은 새 서브에이전트 비평 후 2차 | 없었음 | CLAUDE.md §10 |
| 오래된 allow 규칙 제거 | 18개 중 11개가 일회성이거나 설치·게시·저장소 명령을 통째로 허용 | settings 에서 제거 |
| 되돌릴 수 없는 것은 규칙으로 | force push·reset 은 ask 로 있었음 | deny: SSH 개인키·gh 토큰 파일. ask: git clean·stash drop·gh repo delete |
| 진행 업데이트 문구 | 레이어 계약의 상태 한 줄과 하네스가 담당 | — |
| 느린 명령 리마인더 | 하네스가 주입함(2026-12-22 세션에서 수신) | — |
| Sonnet 5.6 최종 보고 누락 | default-worker 에서 증상 기록 없음 | fable-orchestrator 브리프 안내만 |
| 샌드박스 strict | 미사용 | 보류: SSH git 이 막히고 OneDrive 경로 쓰기·로컬 도구가 깨질 수 있어 프로젝트별로 시험 후 결정 |
| Stop 훅·check.sh·CI·CODEOWNERS·REVIEW.md | 저장소별 설정 | 보류: 저장소를 정해 적용 |
| `max_tokens`·스키마·캐시 TTL | Claude Code 가 처리 | N/A |
