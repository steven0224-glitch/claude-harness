# 2026-07-31 — Claude Code Bash 훅의 exit status 는 **`tool_response` 의 모양**에 있다 (문자열 스캔 금지)

`fablize-gate` 의 `FAILURE_RE` 가 오탐을 냈다. `tail -n 10 verifier-verdicts.jsonl` 을 실행했더니,
**과거 로그 줄에 들어 있던 JSON 키** `"failed":2` 가 매치돼 "이 턴에 도구 실패가 있었다" 로 판정됐다.
그 세션의 Bash 명령은 전부 exit 0 이었다.

같은 오탐이 이 세션에서만 **3번** 재현됐다 — `grep FAILURE_RE`(정규식 소스에 `failed` 리터럴이 들어 있음),
로그 dump, 그리고 과거 실패 문자열을 그대로 echo 한 출력.

## 근본 원인 — "실패 신호가 없다" 는 전제가 틀렸다

훅은 `exit_code` / `returncode` / `status` 필드를 찾다가 없으면 **stdout 을 키워드 스캔**하는 구조였다.
그런데 Claude Code 의 Bash 도구는 그 필드들을 **주지 않는다**. 대신 **응답 타입 자체가 신호다**:

| Bash 결과 | `tool_response` |
|---|---|
| exit 0 | 객체 `{stdout, stderr, interrupted, isImage, noOutputExpected}` |
| non-zero | **문자열** `"Error: Exit code N\n<stdout>\n<stderr>"` |

즉 exit status 는 **완전히 복원 가능**했고, 프로그램의 출력 내용을 읽을 이유가 처음부터 없었다.
(트랜스크립트 `~/.claude/projects/<slug>/<session>.jsonl` 의 `toolUseResult` 로 실측.
세션 id 는 scratchpad 경로 끝에 들어 있어서 파일을 바로 지목할 수 있다.)

## 왜 "단어 경계 추가" 로는 안 되나

`failed` 는 그 자체로 완결된 단어다. `\bfailed\b` 는 `"failed":2` 를 **그대로 매치한다**.
데이터 안의 `failed` 와 판정으로서의 `failed` 를 구분하려면 **모양**을 봐야 한다:

- `"failed":` · `failed=` · `failed_count` → 필드 이름 (`_` 는 word char 라 `\b` 가 안 생김)
- `0 failed` · `"failures": 0` → 0 은 성공
- `2 failed` · `build failed` · `failed to open` → 진짜 판정

수정본은 bare `failed`/`failure` 를 아예 빼고 `[1-9][0-9]*\s+failed`,
`(build|lint|tests?|compilation|assertion|check|validation)\s+failed`, `failed to \w+` 만 남겼다.
덕분에 **정규식이 자기 소스를 grep 해도 안 터진다**.

## 재사용 룰

1. **하네스가 구조적으로 주는 신호를 먼저 찾을 것.** 필드가 없다고 신호가 없는 게 아니다 —
   타입·키 존재 여부·prefix 같은 **모양**도 신호다. 산문 스캔은 최후의 fallback.
2. **프로그램 출력에서 실패를 추론하지 말 것.** stdout 은 데이터다. 로그·JSON·테스트 리포트를
   출력하는 정상 명령은 실패 어휘를 항상 포함한다.
3. **오탐 수정은 양방향으로 검증할 것.** 오탐 문자열이 false 가 되는 것만 보면 안 된다 —
   **일부러 부순 mutant 로 selftest 가 실제 FAIL 하는지** 확인해야 테스트가 장식이 아님을 안다.
   (여기서는 `if (success === false)` → `if (false)` mutant 가 exit 1 로 죽는 것을 확인)
4. 게이트류는 오탐이 쌓이면 사용자가 **꺼버린다**(`FABLIZE_GATE_OFF=1`). 오탐은 미탐만큼 치명적이다.

관련: [[2026-07-28-memory-bank-index-cli-destroys-coding-agent]] (exit 0 이 의도한 일이 일어났다는 증거는 아님 — 반대 방향의 같은 함정),
[[2026-07-23-claude-code-hook-input-vs-output-and-json-replacer]] (훅 payload 의 input/output 경계)
