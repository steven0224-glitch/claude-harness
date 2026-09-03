# Fable 5: 추론노출 강제 문구는 거절+fallback 유발, 규칙더미는 품질 저하

증상: 구형 모델용 프롬프트/스킬을 Fable 5에 그대로 쓰면 (1) "추론 과정을 출력하라"류 문구가 `reasoning_extraction` 거절을 트리거하고 Opus 4.8 fallback을 유발, (2) 행동 나열식 규칙더미가 오히려 출력 품질을 떨어뜨림.

원인: Fable 5는 요약된 thinking 추출을 안전분류기로 차단. 지시추종이 강해져 과잉 처방이 역효과.

다음부터:
- 스킬/에이전트/프롬프트에 "show your reasoning", "추론을 그대로 써라" 금지. 추론 가시성 필요하면 adaptive thinking의 `thinking` 블록을 읽을 것.
- 규칙은 짧은 지시 1줄로. 행동 하나하나 열거 금지.
- effort: 기본 `high`, 최난도만 `xhigh`, 루틴 `low`. `max`는 frontier 문제 외 비용 대비 이득 작음.
- 긴 세션 진행보고는 "이 세션의 도구 결과에 근거해 audit" 1줄이면 조작 보고 거의 소멸 (Anthropic 테스트).
- 드물게 "이제 X 하겠습니다"만 말하고 멈추는 케이스 → "끝까지 실행" 지시로 방지.

출처: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5.md , https://platform.claude.com/docs/en/build-with-claude/effort.md
