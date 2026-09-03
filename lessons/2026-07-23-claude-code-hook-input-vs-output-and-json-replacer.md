# PostToolUse 훅에서 "입력을 출력으로 오독" + JSON.stringify replacer-array 함정

맥락: fivetaku/fablize 관찰 게이트를 Windows `.cjs`로 포팅(`~/.claude/hooks/fablize-gate/`).
두 개의 비자명 버그로 삽질 — 둘 다 재사용성 높음.

## 함정 1 — `JSON.stringify(obj, keysArray, 2)`의 2번째 인자는 정렬이 아니라 키 필터

Python `json.dumps(d, sort_keys=True)`를 흉내내려 `JSON.stringify(ledger, Object.keys(ledger).sort(), 2)`로 썼다.
JS에서 2번째 인자가 배열이면 **allowlist(포함할 키 목록)**다. 최상위 키만 넣으면
**중첩 객체의 키가 저장 시 통째로 제거**된다. `verification_results:[{success:true}]`가
디스크에 `[{}]`로 저장 → 다음 훅이 읽으면 `success` 없음 → Stop 게이트가 검증을 못 보고 오차단.

교훈: JS엔 deep sort_keys 없음. 정렬이 꼭 필요한 게 아니면 `JSON.stringify(obj, null, 2)`.
replacer-array는 "이 키만 남겨라"는 뜻 — 재귀적으로 적용된다.

## 함정 2 — PostToolUse 훅은 tool_input(작성 내용)을 tool_output(실행 결과)으로 오독하기 쉽다

게이트를 배선하자마자 내 README(=실패탐지 게이트 설명 문서) Write에서 "도구 실패 관찰됨" 오탐.
원인: `detectFailure`가 `tool_response`가 없을 때 payload 전체로 폴백 → 거기엔 `tool_input.content`
(내가 쓰는 파일 본문)가 들어있고, 본문의 "failure/error:/failed" 단어가 FAILURE_RE에 걸림.

즉 **작성 중인 파일 내용을 도구의 출력으로 착각**. 파일 편집 도구(Edit/Write/NotebookEdit/MultiEdit)의
"실패"는 본문 키워드가 아니라 상태 필드(success/exit_code)로만 판단해야 한다.

수정: ① 응답 텍스트는 tool_input을 절대 순회하지 않음(폴백 시 tool_input 키 제거),
② 파일 편집 도구는 본문 키워드 스캔을 건너뛰고 상태 필드만 확인.
회귀 테스트: 실패-단어 가득한 Write body → NOT failure, `success:false` Write → failure, Bash `build failed` → failure.

일반 규칙: Claude Code 훅을 쓸 때 `tool_input`(모델이 준 인자)과 `tool_response`(도구 실행 결과)를
엄격히 분리하라. 콘텐츠 기반 판정은 반드시 response 쪽에서만.

## 검증

`node ~/.claude/hooks/fablize-gate/selftest.cjs` — 유닛 + 실제 훅 스크립트에 JSON을 파이프하는
E2E(차단/검증시허용/킬스위치/오탐회귀) 23 assertions. 훅 배선 전 반드시 이 셀프테스트로 결정론 확인.
관련: [[2026-07-10-preview-eval-verification-traps]] (검증 없는 완료 주장 방지라는 같은 철학).
