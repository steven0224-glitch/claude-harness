# CLAUDE.md

2026-07-26 2차 감량 — Anthropic Thariq "Claude Code 시스템프롬프트 80% 삭제" 지침 적용. 백업 `CLAUDE.md.bak-20260726-pre-slim`.
2026-08-05 3차 감량 — 하네스 다이어트(외부 개정안 대조, 판단 기록 memory `harness-diet-2026-08`): 상시 오케스트레이터 철회 · verifier 고위험 한정 · §5 사건 서사 → `claude-shared/refs/skills-history.md` 이관 · superpowers 1% 강제 완화. 백업 `CLAUDE.md.bak-20260805-pre-slim3`.
남기는 것 = 이 환경에서만 참인 gotcha + 라우팅. 지우는 것 = 하네스 기본값, 훅이 이미 강제하는 규칙, 판단으로 되는 것, 파일시스템 보면 아는 것.
상세는 참조 파일로 미룬다(progressive disclosure).

**레이어 계약** (플러그인이 업데이트로 덮여도 이 줄이 유효): 응답 **구조** = 출력 스타일 소유 · **어휘 압축** = caveman · **무엇을 만들지** = ponytail · **절차** = superpowers.
목록 항목 수는 출력 스타일이 이긴다(압축은 항목 *안에서*만). 스킬 선언은 별도 서두 문단이 아니라 첫 줄에 붙인 한 줄. 코드·커밋·PR 본문은 압축 대상 아님.
caveman 압축 3규칙(upstream 09-02, 플러그인은 07-29판 유지): ① 한국어 조사·어미는 문법이지 필러가 아니다 — 관사 삭제 규칙은 관사 언어 전용, 압축은 공손체·필러에서. ② not/never/no/only/except 류 부정·한정어와 숫자·단위는 절대 삭제·변형 금지. ③ 흉내내려고 단어를 더하거나 문법을 일부러 깨지 않는다 — caveman 표현이 평문보다 짧지 않으면 평문.

## 1. Working Style

- 해석이 갈려 **결과가 달라지는** 지점에서만 물을 것. 루틴 판단은 직접 — 조용히 방향 바꾸는 것만 금지.
- 3+ 단계·아키텍처 결정은 Plan mode 먼저. 중간에 어긋나면 멈추고 재계획.
- 프롬프트·스킬·에이전트에 "추론 과정을 그대로 출력하라"류 문구 금지 — Fable 5에서 reasoning_extraction 거절 + Opus fallback 유발.
- 훅이 결정론으로 강제하는 것(프롬프트에 중복 서술 불필요): fablize-gate Stop 게이트(무근거 완료 주장 차단 · 2회 캡 · fail-open · `FABLIZE_GATE_OFF=1`로 끔 · `hooks/fablize-gate/README.md`), rule-guard HARD 룰(`claude-shared/rules/hard/`).

## 2. Effort / 모델 라우팅

기본 high(미설정=high). 최난도 설계·검증만 xhigh. 루틴·기계적 작업은 low. max는 frontier급 외 금지(비용 대비 이득 없음).
기본은 메인이 직접 실행. 위임·팬아웃은 **일이 실제로 갈라지는 지점에서만**(독립 서브태스크·대량 병렬) — 순차 의존 작업에 에이전트를 늘리면 복잡도만 오른다. 티어: 기계적 chore → task-worker(haiku) · 일반 구현 → default-worker(sonnet) · 아키텍처/난해 디버깅 → deep-reasoner(opus). 상시 오케스트레이터 지시는 2026-08-05 철회 — `/fable-orchestrator` 는 명시 호출 시만.
verifier(fresh context)는 외부 반영(배포·돈·머지·퍼블리시)·파괴적 변경·테스트로 못 덮는 주장만. 일반 코딩 완료 검증은 fablize-gate 가 담당. 도메인 데스크의 작성자≠검수자 규약(§8-2)은 별개로 유지.

## 3. Lessons

`~/.claude/lessons/` — 파일 하나 = 교훈 하나(auto memory와 별개). 비자명한 교훈(삽질 원인, 환경 함정, 반복 실수) 발견 시 추가, 비슷한 작업 착수 전 확인.
Learning law: 비자명한 문제를 푼 직후 `extract-approach`로 접근법 노트까지 남길 것 — 노트 없는 해결은 미완. (사소한 수정 제외)

## 4. PowerShell (Windows)

PreToolUse 훅 `hooks/pwsh-redirect/pwsh-redirect.cjs` 가 모든 PowerShell 도구 호출을 pwsh 7.6.1 `-EncodedCommand` 로 재작성한다. 결과: PS 7 문법 자유, 기본 인코딩 UTF-8(no BOM), 한글 경로·파일명·출력 정상, 네이티브 `2>&1` 이 ErrorRecord로 안 감싸짐.
`pwsh` / `& "...pwsh.exe"` 로 시작하는 명령은 재작성 skip. 완전 우회는 `powershell.exe -Command "..."` (PS 5.1 전용 동작이 필요할 때만).

## 5. 스킬 호출 / graphify

사건 경위·실측 서사는 `claude-shared/refs/skills-history.md` (2026-08-05 이관).

- `~/.claude/skills/` → **자동 등록**(`Skill` tool·`/이름`). 규모: 전역 ~96 · `_scoped` 91 · `_archive` 79 (07-30 실측, 내역 refs). ⚠️ **정션은 머신 로컬 — OneDrive 미동기화, PC마다 재생성.** superpowers 14개 복구 원라이너(PS): `gci ~/.claude/superpowers/skills -Directory | %{ $l="$HOME\.claude\skills\$($_.Name)"; if(!(Test-Path $l)){ New-Item -ItemType Junction -Path $l -Target $_.FullName } }` · 스코프 정션 복구는 `scope-skill.mjs --rebuild-links`. 신규 정션은 세션 중에도 핫 등록됨(실측).
- superpowers 클론(`~/.claude/superpowers`, obra/superpowers v6.2.0) — upstream 스킬은 14개가 전부. `using-superpowers/SKILL.md` 는 **의도적 로컬 수정 2건**(git `M`): ① 스킬 선언 서두 접기(레이어 계약 정합) ② 2026-08-05 "1% 강제 호출" → "명백 적용 시 호출, 경계 판단은 모델 재량" 완화(하네스 다이어트). `git checkout` 으로 날리지 말 것.
- `settings.json` 의 `env.CLAUDE_PLUGIN_ROOT` 핀은 **제거 금지, 값 교체는 안전** — `session-start:41` 이 값이 아니라 존재 여부(`-n`)로 하네스를 판별한다(2026-08-05 실측, 상세 lessons/2026-07-27-synced-config-absolute-paths.md). 현재 값 `C:/Users/Public/claude-shared/superpowers`.
- Hermes 122개 벤더링은 2026-07-30 삭제(전말 refs). 백업 `claude-shared/_vendored-hermes-backup-20260730/vendored-skills.zip` — ⚠️ 복원 시 `godmode`·`obliteratus`·`sherlock` 3개 제외(탈옥·거절행동 제거·OSINT), 일괄 정션·`skills/*` 와일드카드 등록 금지. 살린 5개는 `claude-shared/skills/` 실디렉터리: `arxiv`·`obsidian`·`ocr-and-documents`·`dogfood`·`mcporter`.
- `superpowers@superpowers-dev` 플러그인은 **비활성**(세션당 ~12k 토큰, 실측 refs) — 재활성화는 `claude plugin enable superpowers` 한 줄. 공유 설정의 머신 종속 리터럴은 공통 정션 루트 `C:\Users\Public\claude-shared` 경유(directory marketplace·statusLine·`env` 블록 모두 변수 확장 미지원 실측 — env 블록은 4문법 프로브 2026-08-05). 노트북 정션은 2026-08-08 실측 정상(superpowers 14/14 · `--rebuild-links` created 0 · graphify-out 정션 존재) — 숙제 종료, wip 파일 없음.
- `obsidian` 스킬 vault 는 `OBSIDIAN_VAULT_PATH` env 핀(미설정 시 `~/Documents/Obsidian Vault` 로 오작동).
- **스킬 목록 예산**: `skillListingBudgetFraction` 기본 0.01 = 모델 창의 1%(1.0M 창 → 10,000자) · 초과 절단은 **저사용 스킬부터** · 스킬당 캡 `skillListingMaxDescChars` 1536자 · 목록은 `/compact` 후 재주입 안 됨. 예산 인상은 서브에이전트마다 곱해지므로 기본값 유지 — 축소가 항상 우선: `skillOverrides`(`"name-only"`/`"off"`) > SKILL.md `disable-model-invocation: true`(관리 대상은 update 동기화가 덮을 수 있음).
- 로더는 딱 한 단계(`.claude/skills/<name>/SKILL.md`)만 스캔 — `skills\_archive\<name>\` 이동 = 삭제 없는 등록 해제(카테고리 서브폴더 금지, 이름 prefix로 구분).
- **프로젝트 스코핑**: `node claude-shared/scripts/scope-skill.mjs --project "<프로젝트경로>" <스킬명>...` (`--revert`·`--dry-run`·`--prune-check`·`--fix-manifest`·`--selftest`·`--rebuild-links`). 구조 = `skills/_scoped/<name>/`(등록 해제, 동기화 유지) ← 정션 ← `<project>/.claude/skills/<name>`, 매핑은 `_scoped/.scope-map.json`(동기화됨) — ⚠️ 정션은 반쪽짜리 2-PC 연산, 반대편 PC 는 `--rebuild-links` 한 줄(멱등). ⚠️ 우선순위 personal > project — 추가가 아니라 **이동**이어야 한다. ⚠️ 범용 라이브러리(matplotlib·polars·seaborn·plotly·scikit-learn·statsmodels·sympy·networkx·dask·vaex·shap·transformers·umap-learn·aeon·geopandas·pymc·matlab·markitdown·public-apis·database-lookup·notebooklm)는 옮기지 말 것. ⚠️ 매니페스트 키는 업스트림명(로컬명과 다를 수 있음 — 스크립트가 역방향 조회, 수동 편집 시 주의). 부분 상태 복구는 `--fix-manifest`(멱등). 적용 현황: 트레이딩 55→`Projects/미국주식 자동매매` · 과학·논문 35→`Projects/서강` · `paper-final-check`→심종설 하위(특례) — 프로젝트 실경로는 `문서\Claude\Projects\`(Claude_backup 아님). 배너·슬라이드 → `design` · 랜딩 크리틱 → `frontend-ui-design-critique` · 웹 UI 스킬은 전역 유지. `design` 로고·CIP·아이콘은 GEMINI_API_KEY 미설정 휴면.
- 리네임/아카이브: `update_skills.ps1` 은 디렉터리명으로 업스트림 매칭 — `localName` alias(`{"parent":"<업스트림명>","localName":"<로컬명>"}`)로 분리 가능. **아카이브 시 alias 필수**: `"localName": "_archive/<name>"` 없이 `_archive` 이동만 하면 `Reconcile-MappingPrune` 이 매핑을 영구 삭제(현재 25개 적용, 예상 prune 0).
- **GitNexus 실험 종료 — 2026-08-14 제거(데스크탑).** 도입 07-30. 판정 근거 실측: 15일간 MCP 툴 호출 0(memory-bank 검색) · 인덱스 07-30 이후 갱신 0 · 등록 repo 1개(ustrade)뿐 → 실사용 미달. `uninstall -f`(MCP 엔트리 · 훅 2개 · 훅 스크립트 · 스킬 9개) + 인덱스 139MB + 전역 npm 패키지 삭제. 코드 탐색은 Grep/Explore/graphify 로 복귀. 재도입 시 재확인할 함정: LadybugDB 비ASCII 경로 불가(ASCII 정션 `C:\Users\Public\ustrade` 경유) · `analyze` 는 항상 `--skip-agents-md` · `setup` 이 훅 경로를 절대경로로 하드코드 · 인덱스가 OneDrive 동기화라 양 PC 동시 analyze 금지. ⚠️ 세션 중 uninstall 하면 MCP 서버가 `lbugjs.node` 를 잡고 있어 npm 잔재 폴더(`node_modules\.gitnexus-*`, 575MB)가 EPERM 으로 남는다 — 재시작 후 수동 삭제. ⚠️ 노트북에도 설치돼 있으면 거기서 한 번 더 uninstall 필요(settings.json 은 공유지만 훅 스크립트·스킬 디렉터리·npm 전역 패키지는 머신 로컬).
- graphify 그래프(`~/.claude/graphify-out/` — 2026-08-06부터 `claude-shared\graphify-out` 로의 **정션**, 머신 로컬이라 노트북은 재생성 필요)는 **발견용** — 어떤 skill/agent/memory가 이 task와 관련있는지 찾을 때만. 실행 경로가 아니며 skill-first 룰을 가로채지 않는다. 비용·노이즈 차단은 `.graphifyignore`.
  ⚠️ **재빌드 root 는 반드시 실경로** `Claude_backup\claude-shared` — `~/.claude` 로 주면 정션 팜이 스킵돼 79파일/92노드만 잡힌다. 출력도 cwd 가 아니라 **root 옆**에 생긴다. 패키지명은 `graphifyy`(모듈명 `graphify`). `update` 는 코드 AST 만 하고, 문서 semantic 은 haiku 서브에이전트 팬아웃 + 커버리지 검사가 별도로 필요. 전체 절차·실측치 → `lessons/2026-08-06-graphify-writes-output-next-to-root-not-cwd.md`.

## 6. 메모리 라우팅

- **auto memory** (`~/.claude/projects/.../memory/` + MEMORY.md) — 사람이 명시한 선호·정책·프로젝트 맥락. 영구.
- **memory-bank** (MCP 9도구) — 전체 대화 히스토리 색인·회상 + fact 추출. 두 시스템은 서로 읽거나 쓰지 않는다.
- 선호·정책·정체성 회상 → auto memory 우선.
- "지난 세션에 뭘 했지", "이전에 어떻게 고쳤지" → `mcp__memory-bank__search`(대화) / `search_facts`(결정) / `ask_avatar`(과거 결정 근거 종합).
- 구조·설치·2PC 미러·`git pull` 후 재적용 패치·함정 → `claude-shared/refs/memory-bank.md`.

## 7. WIP — 세션 경계 상태

멀티세션 작업 상태는 `~/.claude/wip/<슬러그>.md` (2-PC 공유) — 형식·규칙은 `wip/README.md`.
중단 시 `다음:` 갱신, 재개 시 먼저 읽기, **완료 시 파일 삭제**. SessionStart 훅(wip-status.cjs)이 자동 주입하므로, 사용자가 "이어서 진행"이라 말하게 만들면 규약 위반.

## 8. 데스크·플레이북 — 도메인 영속 메모리

**스킬은 무상태다. 도메인 판단 교훈은 데스크/플레이북 파일에 축적된다.**

| 도메인 | foundation (먼저 읽기) | 축적처 |
|---|---|---|
| 트레이딩 | `Projects/미국주식 자동매매/HOUSE.md` | `desks/{research,strategy,risk,execution,performance}/memory.md` |
| 리뷰논문 | `Projects/서강/심종설 리뷰논문 작성/CLAUDE.md` | `playbooks/*.md` |

1. **작업 전 foundation 먼저.** 한도·규칙을 코드·문서에서 매번 재추론하지 말 것 — 컴파일해 둔 이유가 그것.
2. **작성자 ≠ 검수자.** 자기 산출물을 스스로 승인하지 않는다. 검수는 fresh context(`verifier`).
3. **기각 사유는 축적처로 되돌린다.** 트레이딩 `desks/desk_memory.py append`, 논문 playbook 항목 추가. 기록 안 한 기각은 반복된다 — 이 구조 전체의 존재 이유.

경계: 도메인 판단 → 데스크·플레이북 · 도구/환경 함정 → `lessons/` · 사람의 선호 → auto memory. 주기 감사는 `knowledge-base-consistency-audit`.

## 9. 스킬 트리거 배선

`/graphify` · `/humanize`(`/humanize-redo`) · `/find-unknowns` 는 사용자가 치는 즉시 해당 `Skill` 호출. 설명은 스킬 레지스트리에 있으므로 여기 중복하지 않는다.

## 10. Fable 5.1 프롬프트 처방 (2026-09-03)

전문·적용 판정표 → `claude-shared/refs/fable-51-prompting.md`. 하네스가 이미 주입하는 것(끝까지 실행·진행 업데이트·산출물 범위·서브에이전트 background)은 여기 중복하지 않는다.

- **산문**: mannered prose 금지 — 비유·과시 표현 대신 직설. 문자 그대로의 표현이 있으면 그것을 쓴다.
- **인용**: 검색·문서 요약은 자기 말로 재진술. 원문 구절 재현 시 반드시 따옴표+출처, 응답당 짧은 인용 1개.
- **범위**: 작업 중 발견한 기존 버그·성능 문제·미언급 동작은 고치지 말고 요약에 후속으로 보고. 테스트는 요청됐거나 저장소가 이미 그 종류 테스트를 유지할 때만, 이웃 파일 크기로. 스크래치 검증은 커밋 안 함.
- **검색**: 확신 없는 이름·AI 모델·개발 도구 등 빠르게 변하는 영역은 기억으로 답하지 말고 사용자가 쓴 표기 그대로 최소 1회 검색. 익숙함은 검색 생략 사유 아님.
- **편집**: 결과가 같으면 파일 재작성 대신 수술적 편집 — 편집 토큰 최소화.
- **긴 산출물**: 문서·큰 표·완성 코드 파일은 추론에서 초안 전체를 쓰고 출력에서 또 쓰지 않는다. 추론은 구조·입력 확인·난제 결정에, 출력은 산출물에.
- **툴 호출**: 독립 호출은 한 응답에 묶어 요청. 순차 의존만 턴 분리.
- **세이프가드 오탐 회피**: "컴파일 되나?" 대신 "버그 있나?" · 마이너 언어는 문서 컨텍스트 동봉 · 툴 출력의 base64 는 컨텍스트에 넣지 않음.
- **비전**: 밀도 높은 차트·이미지는 Read 한 번으로 끝내지 말고 PIL 로 크롭·확대 후 재확인.
- **압축**: Claude Code 압축 프롬프트는 CLAUDE.md 로 제어 불가. 수동 `/compact` 시 refs §12 지시문 붙임.

범용 best-practices 페이지 추가분(판정표는 같은 refs):
- **긴 프롬프트·서브에이전트 브리프**: 긴 자료를 위에, 지시·질문은 맨 아래. 자료는 `<document>` 류 XML 태그로 구분. 긴 문서 작업은 관련 인용을 먼저 뽑게 한 뒤 본 작업.
- **테스트 무결성**: 통과 목적 하드코딩·우회 헬퍼 스크립트 금지. 기존 테스트 삭제·수정 금지. 테스트가 틀렸으면 고치지 말고 보고.
- **코드 질문**: 열지 않은 파일에 대해 추측 금지 — 읽고 답한다.
- **스킬·프롬프트 작성**: "CRITICAL/MUST/항상" 과잉 강조 금지 — 5.x 는 평서문으로 충분하고 강조는 오버트리거.
- **접근법**: 하나 골라 커밋. 반박하는 새 정보 없이 재검토하지 않는다.
