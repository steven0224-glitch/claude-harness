# 훅 주입 문자열도 프롬프트 표면 — prompt-audit 대상에 CLAUDE.md·스킬만 넣으면 놓친다

## 상황
Claude Platform 비용·성능 아티클(2026-09-10)의 `/claude-api prompt-audit` 를 이 환경에 첫 적용. CLAUDE.md·agents·자작 스킬은 이미 3차 감량을 거쳐 압박어가 거의 없었는데, 실제 모순은 **훅이 `additionalContext` 로 주입하는 문자열**에 있었다.

## 발견
- `daily-pulse.cjs` 가 "첫 응답 서두에 2~3줄로 요약" 을 매 세션 주입 → 출력 스타일 "첫 줄은 행동·서두 금지" 와 정면 충돌 + 숫자 캡. 프론티어 모델은 모순 규칙을 더 문자 그대로 따르므로(아티클) 어느 한쪽이 무작위로 이긴다.
- `lessons-index.cjs` "반드시 먼저 읽을 것" — 압박어 하나가 172개 파일명 목록 위에 붙어 매 세션 오버트리거 유발 가능.

## 적용 규칙
1. prompt-audit 인벤토리 = CLAUDE.md + output-style + agents + **hooks/*.cjs 의 `additionalContext`·`systemMessage`·`reason` 문자열** + 자작 SKILL.md. 서드파티 스킬은 flag 만(update 가 덮음).
2. 훅 주입문은 출력 스타일과 같은 표에서 모순 검사. 숫자 캡·"서두에" 류 위치 지시 금지.
3. 캐시 관점 정리: SessionStart 주입은 세션 내 불변이라 무해, UserPromptSubmit 주입은 메시지 측이라 무해. 진짜 캐시 킬러는 세션 중 effort/모델 전환뿐 → CLAUDE.md §2.
4. `bundled-skills/<ver>/.../claude-api/shared/prompt-audit.md` 가 4그룹 패턴표 + keep list — 기억으로 감사하지 말고 이 파일을 열고 grep 시그널을 돌린다.

## 함정
`grep -r` / `find` 를 `~/.claude` 에 걸면 OneDrive 정션 탓에 120s 타임아웃(기존 lesson 재확인). Grep 툴 + `path` 지정 + `glob: "!{_archive,_scoped,_external}/**"` 로 4초.
