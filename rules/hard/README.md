# HARD rules

이 폴더의 `*.json` 은 `hooks/self-improve/rule-guard.cjs` 가 PreToolUse 에서 강제하는 결정론적 게이트다. 룰을 위반하면 도구 호출을 차단하고 룰의 `message` 를 주입한다. 훅에 오류가 나면 막지 않고 통과시킨다(fail-open).

스키마, SOFT→HARD 승격 절차, 텔레메트리 감사 규칙의 전문은 `claude-shared/refs/hard-rules.md` 에 있다.
