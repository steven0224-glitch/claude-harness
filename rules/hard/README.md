# HARD rules

이 폴더의 `*.json` 은 `hooks/self-improve/rule-guard.cjs` 가 PreToolUse 에서 강제하는 결정론적 게이트다. 위반 시 도구 호출이 차단되고 룰의 `message` 가 주입된다. fail-open.

스키마·SOFT→HARD 승격 절차·텔레메트리 감사 규칙 전문 → `claude-shared/refs/hard-rules.md`
