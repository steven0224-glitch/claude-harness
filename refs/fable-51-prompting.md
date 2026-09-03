# Fable 5.1 프롬프팅 처방 — 원문 블록

출처: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-1 (2026-09-03 반영)
CLAUDE.md §10 이 요약, 여기가 전문. 항목 번호는 §10 과 동일.

## 적용 판정표

| # | 항목 | 이 환경 상태 | 반영처 |
|---|---|---|---|
| 1 | Effort 스윕 | CLAUDE.md §2 라우팅으로 커버 | — |
| 2 | 히스토리 append-only | 하네스(Claude Code) 소관 | N/A |
| 3 | 끝까지 실행 + 산출물 범위 | 하네스 시스템 프롬프트에 이미 삽입 | — |
| 4 | 진행 업데이트 | 하네스 시스템 프롬프트에 이미 삽입 | — |
| 5 | 독립 툴 호출 배치 | 하네스가 turn-scoped 로 주입 중 | §10 한 줄 보강 |
| 6 | 서브에이전트 논블로킹 | Agent 툴 기본 background | — |
| 7 | mannered prose 제거 | 미반영 | §10 + 본문 아래 |
| 8 | 포맷 규칙 | 출력 스타일 + "Writing for the user" 로 커버 | — |
| 9 | 출처 인용 표시 | 미반영 | §10 + 예시 아래 |
| 10 | 범위·테스트 제한 | 하네스 "Delivering work" 가 부분 커버, 테스트 조항 없음 | §10 + 본문 아래 |
| 11 | low effort 검색 생략 | 미반영 | §10 + 본문 아래 |
| 12 | 압축 요약 보존 | Claude Code 압축 프롬프트는 CLAUDE.md 로 제어 불가 | `/compact <지시>` 수동용으로 아래 보관 |
| 13 | 수술적 편집 | 미반영 | §10 |
| 14 | xhigh/max 긴 산출물 | 미반영 | §10 + 본문 아래 |
| 15 | 세이프가드 오탐 | 사용자 측 질문 표현 | §10 |
| 16 | 비전 크롭 | Read 가 이미지 지원, 크롭은 PIL 로 직접 | §10 |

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
