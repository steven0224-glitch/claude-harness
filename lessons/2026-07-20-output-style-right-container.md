# 매 메시지 적용 규칙은 skill이 아니라 output-style이 맞는 그릇

## 문제
i-have-adhd 류 "응답 형태 규칙"(행동 먼저·턴 완주·범위 준수)을 어디에 담을지.
skill로 담으면 트리거될 때만 적용되고, CLAUDE.md에 넣으면 user 프롬프트 뒤에 붙는
약한 지시가 된다. 원본 레포 INSTALL.md도 CLAUDE.md에 붙이라고 안내 — 자인된 차선책.

## 결정 근거
- output-style은 시스템 프롬프트 레벨에서 주입 → CLAUDE.md 추가분보다 강함.
  Anthropic도 v2.0.30에서 deprecated 했다가 v2.0.32에서 이 이유(대체재가 더 약함)로 되돌림.
- `/output-style` 명령은 v2.1.91에서 제거됐지만 **기능은 유지** — settings.json
  `outputStyle` 키 또는 `/config` 메뉴가 정식 경로 (2026-07-20 공식 docs 확인).
- 적용 여부는 headless로 즉시 검증 가능:
  `claude -p "시스템 프롬프트에 <스타일명> 포함 여부만 답해" --model haiku`
- 행동 검증은 A/B로: `--settings '{"outputStyle":"default","hooks":{}}'` 파일을 B arm에
  주면 스타일 off + 훅 오염 제거된 대조군이 된다 (`--strict-mcp-config --mcp-config` 로
  MCP도 끄면 세션당 20~50초). hooks 키는 `{}` 덮어쓰기로 통째 비활성화됨(실측).

## 재사용 룰
- "매 메시지에 적용돼야 하는" 규칙 → output-style. "특정 작업에서만" → skill.
  "환경 사실·라우팅" → CLAUDE.md. 그릇을 바꾸면 강도가 바뀐다.
- 통하지 않는 조건: 도구 호출을 막거나 바꿔야 하는 규칙은 output-style로 안 됨 — hook(T3)이 그릇.

## 검증
- 2026-07-20 A/B 14회(sonnet, 7케이스 × on/off): 스타일 on이 기본 동작(범위 준수·턴 완주·
  컨벤션·설명 길이·8항목 완전성)을 해친 케이스 0. ⑤ 설명 요청도 799자 완비(off 886자).
- 관련: 2026-07-20-onedrive-symlink-not-synced.md (설치 경로), 2026-07-20-app-cli-credentials-split.md
