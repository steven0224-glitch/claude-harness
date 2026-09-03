# 에이전트 로더는 재귀한다. 스킬 로더는 안 한다. `_archive` 트릭이 한쪽에만 통한다

## 함정

`~/.claude/skills/_archive/<name>/` 로 옮기면 스킬은 등록 해제된다 — 로더가 **딱 한 단계만** 스캔하기 때문.
그래서 같은 발상으로 `~/.claude/agents/_archive/<name>.md` 를 만들면 에이전트도 빠질 것 같다.

**안 빠진다.** 공식 문서(`code.claude.com/docs/en/sub-agents`):

> "Claude Code scans `.claude/agents/` and `~/.claude/agents/` **recursively**, so you can
> organize definitions into subfolders such as `agents/review/` or `agents/research/`."

서브디렉터리 경로는 식별에 영향을 주지 않는다 — 정체성은 frontmatter `name` 에서만 온다.
즉 `_archive/` 는 에이전트에게 **그냥 정리용 폴더**이고 description 은 계속 상주한다.

실측(2026-07-30): 리뷰논문 에이전트 6개가 `~/.claude/agents/_archive/` 에만 있었는데(최상위엔 없음)
세션의 available agent types 목록에 **6개 전부 떠 있었다.** "아카이브했으니 빠졌겠지"가 틀렸던 것.

## 대응

에이전트를 컨텍스트에서 빼는 방법은 **로드 경로 밖으로 완전히 내보내는 것 하나뿐**이다.
로드 경로 = `<project>/.claude/agents/` (cwd 에서 위로 훑음) + `~/.claude/agents/` + `--add-dir` 안의 `.claude/agents/`.
설정 키로 끄는 수단은 문서에 없다(스킬의 `skillOverrides` 같은 것이 에이전트엔 없음).

⚠️ **이 환경 고유 함정**: `~/.claude/agents` 는 `claude-shared/agents` 로의 **정션**이다.
`claude-shared/agents/` 에 파킹하면 전역 로드된다 — 같은 실체다.
안전한 파킹 위치 예: `claude-shared/templates/<name>/` (어느 `.claude/agents` 경로도 아님).

## 우선순위가 스킬과 **반대**다

| | 우선순위 |
|---|---|
| 스킬 | enterprise > **personal(`~/.claude/skills`) > project** |
| 에이전트 | **project(`.claude/agents`) > user(`~/.claude/agents`)** — cwd 에 가까운 정의가 이김 |

결과: 같은 이름을 두 곳에 두면 스킬은 전역본이 프로젝트본을 **가리고**, 에이전트는 프로젝트본이 전역본을 **이긴다.**
스킬을 프로젝트로 스코핑할 때 전역 사본을 남기면 조용히 무효가 된다 — 반드시 **이동**해야 한다.

에이전트 이름은 트리 전체에서 유니크해야 한다. 같은 디렉터리(서브폴더 포함)에 중복 `name` 이 있으면
**파일시스템 읽기 순서로 하나만** 로드된다(문서화된 우선순위 없음). `/doctor` 가 중복을 신고한다.

## 부수 사실

- 새 최상위 `agents` 디렉터리를 세션 시작 후에 만들면 **재시작 필요** — 실행 중 세션은 감지하지 않는다.
  기존 디렉터리 안의 파일 추가·수정은 감지된다.
- `--add-dir` 는 그 디렉터리의 `.claude/agents/` 를 로드한다. `permissions.additionalDirectories` 는 로드하지 않는다(스킬도 동일).
- 내장 Explore/Plan 에이전트만 `CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS` 로 끌 수 있다. 커스텀 에이전트엔 해당 스위치가 없다.

## 관련

- 스킬 목록 예산·절단 순서 → CLAUDE.md §5 (2026-07-30 정정: ASCII 정렬 아님, "안 쓰는 것부터")
- 프로젝트 스코핑 도구 → `claude-shared/scripts/scope-skill.mjs`
- 파킹된 논문 에이전트 템플릿 → `claude-shared/templates/paper-agents/README.md`
- [[2026-07-30-tool-search-10pct-threshold-backfires]] — 같은 계열(세션 시작 시 무엇이 상주하는가)
