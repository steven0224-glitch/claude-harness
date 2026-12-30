# 스킬 출처별 끄는 자리 — skillOverrides 가 닿는 곳과 안 닿는 곳 (2026-10-28)

## 교훈
목록에 뜨는 스킬은 출처가 4종이고 끄는 자리가 전부 다르다. 이름만 보고 `skillOverrides` 에 넣으면 절반은 헛발이다.

| 출처 | 실체 | 끄는 자리 |
|---|---|---|
| 전역 스킬 | `~/.claude/skills/<name>` (맥: claude-shared 로의 심링크) | `settings.mac.json` `skillOverrides` |
| 명령 파일 | `~/.claude/commands/<name>.md` (memory-bank 3개, scenario-analyzer) | `skillOverrides` — 키는 **파일 이름**(`search-conversations`), `source-command-*` 아님 |
| 설치 플러그인 (`caveman:` 등) | `~/.claude/plugins/cache/` | `/plugin` 에서 플러그인 단위만. `skillOverrides` 무시(docs skills.md:907) |
| claude.ai 동기화 (`anthropic-skills:`) | `~/.claude/skills/synced/<org>_<user>/` 53개 | claude.ai 스킬 설정 / 앱 Customize. `pdf`·`xlsx` 는 항상 동기화 |
| 동기화 플러그인 (brightdata·datarobot·tavily…) | `~/.claude/plugins/synced/` | 앱 Customize. `enabledPlugins` 에 없음 |

## 함정
- `~/.claude/skills/source-command-*` 는 10-08 에 생긴 Codex용 복사본. 이걸 끈 override 는 `~/.claude/commands/*.md` 쪽엔 안 먹었다.
- 전역·동기화 같은 이름 26쌍(과학 라이브러리 23 + docx/pdf/pptx)은 충돌 없이 둘 다 목록에 올라 토큰만 낭비한다. 한쪽만 끄면 된다.
- `scope-skill.mjs` 로 `_scoped` 이동 후 맥 전역 심링크는 **끊긴 채 남는다** → `bash scripts/mac-setup-links.sh` 가 prune. `DRY` 는 env 가 아니라 **첫 번째 위치 인자**(`bash mac-setup-links.sh 1`). `DRY=1 bash …` 는 실제로 돈다.

## 사용 빈도 집계 (재사용)
`~/.claude/projects/**/*.jsonl` 에서 `tool_use` `name=="Skill"` 의 `input.skill` 과 `<command-name>` 을 세면 된다. 정규식 `"name":"Skill","input":{"skill":"…"` 과 JSON 파싱 결과가 일치했다(2,044 파일).

## 갱신 2026-12-04 (CLI 2.1.334 실측, `claude -p "/context"`)
- claude.ai 동기화 스킬은 이제 `skillOverrides` 를 따른다: off·name-only 적용 후 51개 7.6k → 28개 2.1k.
- 설치 플러그인 스킬은 여전히 무시한다(60개 5.5k 그대로) — `enabledPlugins` 로 플러그인째 끈다.
