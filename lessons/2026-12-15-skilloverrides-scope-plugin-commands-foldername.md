# skillOverrides 가 먹는 대상 — 플러그인 스킬은 안 먹고, 명령 파일은 먹고, 키는 폴더 이름

2026-12-15, settings.json `skillOverrides` 205개 감사 중 실측.

## 함정 3개
1. **플러그인 스킬(`이름:스킬`)에는 무효** — 문서 명시("Overrides don't apply to plugin skills"). 데스크탑이 넣어 주는 claude.ai 동기화 스킬(`aeon:aeon`, `anthropic-skills:pdf`)도 플러그인 취급이라 무효. 85개 키가 수개월간 아무 일도 안 했다.
   - Claude 호출만 막으려면 `permissions.deny` 에 `Skill(X:X)`. 사용자 `/명령`은 통과, 같은 이름 개인 스킬은 안 막힘(`-p` 실측). 목록 예산은 못 줄인다.
2. **"대상 없음" 판정은 `~/.claude/commands/*.md` 까지 봐야 한다** — 스킬 폴더만 스캔하고 `search-conversations` 등을 죽은 키로 지웠더니 즉시 목록에 떴다. 키는 명령 파일에도 적용된다. `~/.claude/skills/synced/` 의 동기화 파일(터미널·`-p` 세션용)도 대상.
3. **키는 스킬 폴더 이름** — frontmatter `name:`(목록의 괄호 속 표시명, 예 `ui-ux-pro-max`)으로 쓴 키는 무효.

## 다음부터
override 를 추가·정리할 때: 개인·프로젝트 스킬 폴더 + `~/.claude/commands/` + `~/.claude/skills/synced/` 를 모두 대조하고, 변경 직후 세션의 스킬 목록 알림(새로 뜬 항목)을 확인한다. 정리 기록은 `claude-shared/refs/skills-infra.md` "skillOverrides 정리" 절.
