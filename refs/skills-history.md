# skills-history — CLAUDE.md §5 이관 서사 (3차 감량, 2026-08-05)

원 위치: `claude-shared/CLAUDE.md` §5. 운영 라우팅·경고·복구 명령은 본문에 남고, 사건 경위·실측·판단 근거가 여기로 왔다. 이관 직전 원문 전체: `CLAUDE.md.bak-20260805-pre-slim3`.

## 스킬 등록 실측 (2026-07-30 데스크탑)

전역 96(실디렉터리 81 + 정션 15 = superpowers 프로세스 14 + watch) · `_archive` 79 · `_scoped` 91 · `_external` 1.

## superpowers 클론 / upstream 14개

클론(`~/.claude/superpowers`, origin = `https://github.com/obra/superpowers.git`)은 2026-07-28 **v6.2.0** 으로 갱신. upstream 이 배포하는 스킬은 **14개가 전부**(`git ls-tree -d HEAD skills/` 로 확인): brainstorming · dispatching-parallel-agents · executing-plans · finishing-a-development-branch · receiving-code-review · requesting-code-review · subagent-driven-development · systematic-debugging · test-driven-development · using-git-worktrees · using-superpowers · verification-before-completion · writing-plans · writing-skills. **`dogfood`·`mcporter` 는 업스트림이 아니다**(종전 서술 오류 정정).

## Hermes 122개 벤더링 삭제 전말 (2026-07-30)

- 삭제 완료 후 클론 `skills/` = 업스트림 HEAD 트리와 **완전 일치**(diff 0). `.git/info/exclude` 격리 블록도 원복 — `git clean -fd` 가 정션 타깃을 지울 위험 없음(비업스트림 정션 0개). 백업: `claude-shared/_vendored-hermes-backup-20260730/vendored-skills.zip` (3.0MB · 122 디렉터리 · 504 파일).
- **삭제된 122개의 실체 = Hermes Agent(Nous Research) 스킬팩** (2026-07-30 전수 정독으로 판명. 종전 "출처 불명 외부 유입분" 서술을 대체). superpowers 와 무관하며 다수가 `.hermes/plans/`·`~/.hermes/skills/...` 절대경로·Hermes 전용 툴(`execute_code`·`web_extract`)에 의존해 **Claude Code 에서 안 돌았다**. 본문 결합도 분류 실측: Hermes 런타임 종속 40 · claude/hermes 둘 다 무언급 59 · Hermes 산문 언급만 16 · claude 언급 7(대부분 코드 예시의 `claude-3` 모델명). 구성은 LLM 파인튜닝/서빙 ~38개(axolotl·peft·unsloth·vllm·trl) · 서드파티 연동 ~16개 · macOS 전용 4개 · 크립토 3개 · 창작 ~8개.
- ⚠️ **백업 zip 에 위험 스킬 3개** — `godmode`(LLM 탈옥: Parseltongue 난독화 33종·GODMODE 시스템프롬프트) · `obliteratus`(오픈웨이트 모델 거절행동 제거: diff-in-means·SVD·LEACE) · `sherlock`(400+ 소셜 username OSINT 추적). 복원 시 이 3개 제외. 일괄 정션·`skills/*` 와일드카드 등록 금지.
- **살린 5개는 `claude-shared/skills/` 의 실디렉터리**(정션 아님 — 클론과 완전 분리): `arxiv` · `obsidian` · `ocr-and-documents` · `dogfood` · `mcporter`. Hermes 참조는 전부 스크럽(`metadata.hermes`→`claude`, `author: Hermes Agent` 제거, `web_extract`→`WebFetch`, `~/.hermes/.env`→`~/.claude/settings.json`, User-Agent 문자열) — **잔존 0 검증**.
- 제외 판단 근거(재검토 시 참고): `karpathy-guidelines` = ponytail 과 60% 중복 · `one-three-one-rule` = 응답 구조(출력 스타일 소유) 중복 · `fastmcp` = `~/.hermes/skills/...` 하드코딩으로 깨짐 · `research-paper-writing`(2,375줄, NeurIPS/ICML 전용) = 전역 말고 대학원 프로젝트 스코프가 맞음 · `bioinformatics` = 400+ 스킬 게이트웨이라 컨텍스트 폭탄 · `powerpoint`·`graphify` = 전역 `pptx`·`graphify` 와 중복.

## 플러그인 토큰 실측 / validate

- `superpowers@superpowers-dev` 플러그인 세션당 12,219 토큰(`claude plugin details` 실측) → 비활성 결정.
- CLI 플러그인 7개 합계 ~3.6k: caveman 1,420 · ponytail 983 · insane-search 529 · insane-review 364 · dd 141 · last30days 103 · cli-anything 96. ※ 2026-08-05 확인: `insane-review` 는 현재 enabledPlugins false — "활성 7개"는 07-30 시점 스냅샷.
- `claude plugin validate` 는 upstream 매니페스트의 `description` 키에 실패(스키마 드리프트, enable 차단 여부는 미확인).

## 공통 정션 루트 전환 (2026-07-30)

공유 설정의 머신 종속 리터럴은 전부 공통 정션 루트 `C:\Users\Public\claude-shared`(→ 각 PC의 `Claude_backup\claude-shared`)를 경유하도록 전환 — 적용: marketplace `...\claude-shared\superpowers`, statusLine `...\claude-shared\statusline-badges.ps1`. directory-소스 marketplace·statusLine 은 env 확장(`$USERPROFILE`·`~`) 미지원 실측이라 리터럴만 된다. statusline-badges.ps1 내부 플러그인 캐시 경로는 `$env:USERPROFILE` 로 중립화(pwsh 내부라 확장 보장). 노트북 잔여 숙제는 `wip/notebook-junction-rebuild.md` 로 집약(SessionStart 훅이 노트북 세션에 자동 주입).

## 스킬 목록 예산 — 서술 정정 경위 (2026-07-30)

문서로 정정하기 전 종전 서술 2곳이 틀렸다: ① "~10,000자"는 결과값만 맞고 공식을 몰랐던 것 — 실제 예산 = `skillListingBudgetFraction` 기본 `0.01` = 모델 창의 1%(1.0M 창 → 10,000자). ② 초과 절단 순서는 "ASCII/알파벳 정렬"이 아니라 **"가장 안 쓰는 스킬부터"** — 자주 쓰는 스킬은 전문 유지.

## 프로젝트 스코핑 적용 현황 / 디자인 클러스터 감축 (2026-07-30)

- 적용 현황(데스크탑 실측): 트레이딩 55 → `Projects/미국주식 자동매매`, 과학·논문 35 → `Projects/서강`, `paper-final-check` 1 → `서강/심종설 리뷰논문 작성` **하위 프로젝트**(특례). astropy·pydicom 은 이후 `_archive` 로 이동. 2026-07-30 데스크탑 `--rebuild-links` 91/91 수복 실측.
- 디자인 클러스터 감축: `banner-design`·`slides` 는 `design`(ckm v2.1.0)에 바이트 동일 내장 확인 후 아카이브(해시 대조 완료). `design-taste-frontend`(랜딩 전용 979줄)는 `frontend-ui-design-critique`(전 영역 엔진)와 임무 중복이라 아카이브(MANAGED `taste-skill` — alias 설정됨). 웹 UI 스킬은 대시보드·achird-local 등 다중 프로젝트가 쓰므로 **전역 유지가 결론** — 한 프로젝트 스코프 금지.

## GitNexus 1.6.9 도입 상세 (2026-07-30, 판정일 2026-08-13)

- 자동매매 인덱싱 실측: 3,550노드 · 59.8s. 데스크탑 셋업 완료(2026-07-30).
- LadybugDB 비ASCII 경로 실패 서사: "No mapping for the Unicode character…" — ACP 949에서 한글 경로 실패(노트북은 user `<you>`+ACP 65001 추정이라 무증상). 데스크탑 해법 = ASCII 정션 `C:\Users\Public\ustrade` → repo 실경로, `~/.gitnexus/registry.json` 의 path/storagePath 를 정션 경로로 수동 기록.
- `gitnexus setup` 하드코드 사건: 공유 settings.json 훅 경로를 절대경로로 전개해 기록 — 노트북 실행분이 `C:/Users/<you>/...` 하드코드 → 데스크탑에서 훅 전멸했던 원인. 2026-07-30 `$USERPROFILE` 로 수정.
- 훅 augment(PreToolUse 검색 증강)는 MCP 서버가 떠 있으면 항상 skip(DB 소유권 설계, 양 PC 공통) — 실사용 지표는 MCP 툴 호출 + PostToolUse staleness 알림. `query` 자연어 다단어는 임베딩 off 라 빈 결과.
