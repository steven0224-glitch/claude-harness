> English: [README.md](README.md)

# claude-harness

개인이 사용하는 Claude Code 설정 계층(훅, 서브에이전트 정의, 출력 스타일, HARD 룰, 이들을 엮는 라우팅 문서 `CLAUDE.md`)을 정제해 공개한 스냅샷이다. 서강대학교 화공생명공학과 학부생 정찬의(GitHub: `steven0224-glitch`)가 Claude Campus Ambassador 지원의 일환으로 게시했다. 이 하네스를 기반으로 만든 자매 저장소는 `achird`, `ustrade-showcase`, `review-paper-workflow`, `lab-research-workflow`다.

여기 있는 것은 전부 설정과 스크립트이며 제품이 아니다. 통째로 설치하기보다 읽고, 자신의 환경에 맞는 조각만 가져다 쓰는 용도로 만들었다.

실제로 사용 중인 비공개 설정 디렉터리를 그대로 가져온 것이지, 처음부터 만든 데모가 아니다. 사용자명은 `<you>`로, VM 호스트/IP는 `<vm-host>` / `<vm-tailscale-ip>`로, 이메일은 `<email>`로 치환했다. 스냅샷은 2026-12-30에 마지막으로 갱신했다. 2026년 9월에 Windows PC 두 대에서 맥으로 옮겼기 때문에 새 파일은 맥 기준이거나 OS 중립이고, Windows 전용 파일은 참고용으로 남겨 두었다. 그중 일부는 예전 OneDrive 정션 구조(`C:\Users\Public\claude-shared`)를 여전히 참조한다. 단일 머신에서 읽는 독자는 이 층을 무시하거나 자신의 경로로 바꿔 적용하면 된다.

## 하네스가 왜 필요한가

스킬이나 CLAUDE.md 지시는 무상태다. 직전에 언제 발동했는지 기억이 없고, 모델이 스스로 말한 것을 실제로 했는지 판별할 수도 없다. 디스크에 상태를 넘겨주는 장치가 없으면 모델은 세션 사이의 맥락을 잊는다. 그리고 모델 스스로의 "완료" 주장은 증거가 아니다. 테스트가 통과했는지, 파일이 바뀌었는지에 대해 확신을 갖고 틀릴 수 있다. 이 저장소는 이 세 가지 공백에 대한 답이다: 상태 파일을 쓰고 읽는 훅(`wip/`, `lessons/`), 매번 다시 추론하지 않아도 되는 도메인 판단을 위한 메모리 규약, 그리고 산문이 아니라 툴 결과만 믿는 완료 게이트.

## 지도

| 디렉터리 | 무엇인가 | 진입 파일 |
|---|---|---|
| `CLAUDE.md` | 라우팅 계약: 레이어 소유권, effort/모델 라우팅, 메모리 라우팅, 교훈 법칙 | `CLAUDE.md` |
| `agents/` | 서브에이전트 4개 티어 정의(모델 + 역할)와 읽기 전용 검토자 1개 | `agents/deep-reasoner.md`, `default-worker.md`, `task-worker.md`, `verifier.md`, `silent-failure-hunter.md` |
| `hooks/` | 강제 계층: 하위 폴더 7개 + 개별 파일 20개 | `settings.hooks.example.json`(Windows 배선), `settings.hooks.macos.example.json`(맥 배선) |
| `hooks/fablize-gate/` | 완료 주장 게이트(UserPromptSubmit + PostToolUse + Stop) | `hooks/fablize-gate/README.md` |
| `hooks/self-improve/` | HARD 룰 강제(PreToolUse) + 교정 신호 수집 | `hooks/self-improve/rule-guard.cjs` |
| `hooks/pwsh-redirect/` | 모든 PowerShell 툴 호출을 pwsh 7로 재작성해 UTF-8/한글 경로 지원 | `hooks/pwsh-redirect/pwsh-redirect.cjs` |
| `hooks/cross-pc-guard/` | 2-PC 하트비트 충돌 경고 | `hooks/cross-pc-guard/cross-pc-guard.cjs` |
| `hooks/transcript-mirror/` | memory-bank MCP용 2-PC 대화 미러 | `hooks/transcript-mirror/transcript-mirror.cjs` |
| `hooks/watermark-clean/` | 방금 쓴 파일에서 보이지 않는 유니코드 제거 | `hooks/watermark-clean/clean-posttool.py` |
| `hooks/notes-recall/` | 프롬프트마다 lessons·wip·refs 본문을 BM25로 검색 | `hooks/notes-recall/notes-recall.py` |
| `lessons/` | 날짜가 붙은 도구/환경 함정 144건, 파일 하나 = 교훈 하나 | `hooks/lessons-index.cjs`가 주입하는 파일명 색인 |
| `output-styles/` | 응답 형태 재정의(어휘·코드가 아니라 구조) | `output-styles/ADHD Action-First.md` |
| `refs/` | `CLAUDE.md`가 링크하는 상세 문서(progressive disclosure) | `refs/*.md` |
| `rules/hard/` | 툴 호출에 강제되는 결정론적 정규식 게이트 6개 | `rules/hard/README.md` + `*.json` 6개 |
| `scripts/` | 스킬 스코핑 도구 + 몇 가지 단독 유틸리티 | `scripts/scope-skill.mjs` |
| `wip/` | 세션 경계 작업 상태, 열린 작업 1건 = 파일 1개 | `wip/README.md` |
| `settings.hooks.example.json` | 자신의 `settings.json`에 병합할 Windows용 `hooks` 블록 | 자기 자신 |
| `settings.hooks.macos.example.json` | 2026년 9월부터 쓰는 맥용 `hooks` 블록 | 자기 자신 |
| `LICENSE` | MIT | 자기 자신 |

## 일곱 가지 구성 요소

### 1. 레이어 계약

`CLAUDE.md` 서두는 응답의 한 축씩을 각 레이어에 배정한다: 응답 **구조**는 출력 스타일 소유, **무엇을 만들지**는 `ponytail` 플러그인 소유, **절차**(어떤 스킬을 어떤 순서로)는 `superpowers` 소유다. 목록 항목 수는 출력 스타일이 정하고, 스킬 선언은 답변 첫 줄에 붙는 한 줄로 쓴다. 네 번째 레이어였던 `caveman` 플러그인의 어휘 압축은 2026-12-22에 껐다. Opus 5.6이 문법을 줄이라는 문체 규칙을 문자 그대로 따라 답을 읽기 어려워졌기 때문이다.

소유권을 이렇게 나눈 이유는 두 레이어가 같은 영역을 두고 충돌하지 않게 하기 위함이다. 이렇게 나누지 않으면 플러그인 업데이트 하나가 다른 플러그인이 소유해야 할 규칙을 조용히 덮어쓸 위험이 생긴다.

`CLAUDE.md`와 출력 스타일이 정면으로 충돌하면 `output-styles/ADHD Action-First.md` 스스로 우선순위를 정해 둔다: `CLAUDE.md`가 이긴다. 이 한 문장이 계약을 서로 다투는 두 문서로 만들지 않는 장치다.

볼 파일: `CLAUDE.md`(서두), `output-styles/ADHD Action-First.md`("계층 계약" 절).

### 2. 훅

`settings.hooks.example.json`(Windows)과 `settings.hooks.macos.example.json`(맥)이 배선 참조본이다. 필요한 블록을 자신의 `settings.json`에 복사한다. Windows 파일에서는 `$USERPROFILE`을 자신의 홈 경로로 바꾼다.

- **`fablize-gate`**(`UserPromptSubmit` + `PostToolUse`, 매처 `Bash|Edit|Write|NotebookEdit|MultiEdit` + `Stop`): 매 턴을 quick/normal/deep으로 분류하고, 파일이 바뀌었는지와 검증 명령(`pytest`, `tsc`, `eslint`, `build`, `curl` 등)이 실제로 통과했는지를 추적한 뒤, `Stop`에서 파일이 바뀐 `deep` 턴에 관측된 성공적 검증이 없으면 근거 없는 "완료" 주장을 차단한다.
  - 세션당 2회 차단으로 상한을 두고 그 이후는 경고와 함께 통과시킨다. Fail-open. 끄는 스위치: `FABLIZE_GATE_OFF=1`.
  - 모델 자신의 주장 텍스트를 근거로 삼지 않는다. 툴의 `tool_response` 모양을 읽는다: Bash exit 0이면 객체, 아니면 `Error: Exit code N`으로 시작하는 문자열. 그래서 자기 로그에 "failed"라는 단어만 찍은 명령이 진짜 실패로 오판되지 않는다.
  - `fivetaku/fablize`의 `scripts/gate`를 손으로 이식했다. 원 프로젝트의 훅은 `python3`와 bash `router.sh`를 호출하는데 둘 다 이 Windows 머신에서 깔끔히 돌지 않기 때문이다. `router.sh`(산문 라우팅)와 shadow A/B 계측 서브시스템은 의도적으로 이식하지 않았다.
- **`self-improve/rule-guard`**(`PreToolUse`, 매처 `Bash|Edit|Write|MultiEdit`): `rules/hard/*.json`을 읽어 매칭되는 툴 호출을 차단하고(exit 2) 룰의 `message`를 모델에게 돌려줘 스스로 고치게 한다. Fail-open.
  - `harvest-signals.cjs`(SessionStart)와 `feedback-signal.cjs`(UserPromptSubmit)가 교정 신호를 수집해 두면 이후 새 HARD 룰로 승격할 수 있다(soft-to-hard 승격의 수동적이고 감사 가능한 버전).
  - 룰에는 `block`·`pass` 예시를 넣을 수 있고 `node hooks/self-improve/rule-guard.cjs --selftest`가 그 예시를 다시 돌린다.
  - 여기 실린 룰 6개: 재귀 삭제 전에 묻기(`rm -r`의 여러 표기와 `find -delete`), OneDrive 폴더 안 의존성 설치 차단, `--no-verify`가 붙은 `git commit`/`push` 차단, 특정 VM에 대한 Bash `ssh`/`scp`/`sftp` 차단(이 머신에서 Git-Bash의 SSH가 비-ASCII 홈 디렉터리를 오독하기 때문), 신규 `.js`/`.cjs`/`.mjs` 파일에 `detached: true`가 쓰이는 것 차단(Windows 콘솔 팝업 함정), 스킬/에이전트/커맨드 파일에 "추론 과정을 그대로 출력하라"류 지시가 쓰이는 것 차단(이 모델 계열에서 안전분류기 fallback을 유발하기 때문).
- **`pwsh-redirect`**(`PreToolUse`, PowerShell 매처): 모든 PowerShell 툴 호출을 `pwsh -NoLogo -EncodedCommand <base64>`로 재작성해, 시스템 기본 코드페이지와 무관하게 PowerShell 7 문법·UTF-8·한글 경로가 동작하게 한다.
  - 재작성 전에 파괴적 명령 패턴에 대한 작은 차단 목록도 돌린다: `Remove-Item -Recurse`, `rm`/`del -Recurse`, `rd /s`, `git push --force`, `git reset --hard`, `git clean -f`, 예약 작업 삭제, 볼륨 포맷, 실행 정책 변경.
  - 이 차단 목록이 여기 있어야 하는 이유: `pwsh-redirect`가 명령을 변환하고 나면 base64로 인코딩된 결과가 평문 권한 규칙과 더 이상 매칭되지 않기 때문이다.
- **`wip-status`**(`SessionStart`): `wip/*.md`를 읽어 열린 멀티세션 작업을 주입한다. 사용자가 "이어서"라고 말할 필요가 없다.
- **`lessons-index`**(`SessionStart`): `lessons/`의 파일명 색인을 주입해, 비슷한 작업을 시작하기 전 과거 함정이 보이게 한다.
- **`session-start-runner`**(`SessionStart`): 가벼운 SessionStart 훅을 node 프로세스 하나로 실행한다. 앱을 켤 때 훅 프로세스 약 15개가 한꺼번에 떠서 190ms짜리 스크립트가 5초 제한을 넘기는 일이 있었다.
- **`notes-recall`**(`UserPromptSubmit`): `lessons/`, `wip/`, `refs/` 본문을 BM25로 검색해 경로를 최대 3개 주입한다. 프롬프트 20개로 시험했을 때 맞는 노트를 15번 찾았고, 지식 그래프의 노드 이름 검색은 4번 찾았다. 맥 예시에는 들어 있지 않다. 지금은 이 저장소에 없는 다른 회상 스크립트를 쓰기 때문이다.
- **`harness-selftest`**, **`docs-drift`**(`SessionStart`, 주 1회, 백그라운드): 훅 자체 시험을 돌리고, 받아 둔 Anthropic 문서를 현재 문서와 비교한다. 실패했거나 바뀐 것이 있을 때만 알린다.
- **`dataless-guard`**(`SessionStart`, 맥): 훅에 필요한 파일을 OneDrive가 클라우드로 내렸으면 경고한다. 클라우드에만 있는 파일은 읽을 때 오류가 나지 않고 멈추기 때문이다.
- **`session-cost`**(`SessionEnd`): 세션의 모델별 토큰과 추정 비용을 로컬 로그에 남긴다.
- **`memory-bank-refresh`**(`Stop`): 최대 15분에 한 번 대화를 다시 색인한다.
- **`cross-pc-guard`**: PC별 하트비트 파일을 쓰고, 다른 PC가 최근 30분 안에 공유 상태를 건드렸으면 경고해 2-PC 편집 충돌을 조기에 잡는다.
- **`transcript-mirror`**: 이 PC 자신의 대화 transcript를 공유 저장소로 단방향 미러하고, 상대 PC가 미러한 폴더를 추가 소스로 등록해 memory-bank MCP가 양쪽 머신의 대화를 회상할 수 있게 한다.
- **`daily-pulse`**(`SessionStart`, 하루 1회): 자동화 요소(로그, 백필)의 상태를 파일을 열지 않고도 한 화면으로 보여주는 생존 신호 점검.
- **`notify-turn`**: 긴 턴이 끝났을 때와 입력 대기 시에만 비프음을 낸다. 짧은 턴은 조용하다.
- **`skill-update-notice`**(`SessionStart`): 대기 중인 스킬 자동 업데이트 알림을 한 번만 표시하고 소비한다.
- **`gptaku-update-check`**(`SessionStart`): git 서브모듈 플러그인 마켓플레이스 원격의 업데이트를 확인한다(24시간 캐시).
- **`memory-bank-sync-invisible.vbs` / `memory-bank-sync-multi.mjs` / `memory-bank-worker-invisible.vbs` / `memory-bank-summary-backfill.mjs`**: 콘솔 창 없는 실행 패턴(Windows `wscript` GUI 서브시스템 트릭)과, memory-bank MCP의 대화 색인을 양 PC에서 최신 상태로 유지하는 sync/backfill 스크립트. 업스트림 플러그인 자체 sync CLI의 공백을 우회한다.
- **`watermark-clean`**(`PostToolUse`, 매처 `Edit|Write|NotebookEdit|MultiEdit`): 파일을 쓴 직후 보이지 않는 유니코드(제로폭 문자, bidi override, 태그 문자)를 제거한다.

### 3. 스킬 관리

`scripts/scope-skill.mjs`는 전역 등록된 스킬을 정션을 통해 프로젝트 스코프 슬롯으로 옮긴다. 동기화되는 맵 파일을 함께 관리해서 반대편 PC가 `--rebuild-links`로 자기 정션을 재생성할 수 있게 한다.

이 작업이 필요한 이유: 전역 등록된 스킬 하나하나가 세션의 스킬 목록 예산(`skillListingBudgetFraction`, 기본값 모델 컨텍스트 창의 1%)에 `description`을 밀어넣는다. 프로젝트 전용 스킬이 그 전역 목록에 그대로 있으면 현재 세션이 실제로 필요로 하는 스킬의 자리를 빼앗고, 예산을 넘기면 저사용 스킬부터 이름만 남는 상태로 격하돼 자동 트리거를 멈춘다. `CLAUDE.md` §5에 예산 크기, 절단 순서, 삭제 없는 등록 해제로서의 `_archive/`에 대한 운영 상세가 있다.

### 4. 메모리 라우팅

`CLAUDE.md` §6-8은 메모리를 서로 겹치지 않는 다섯 가지로 나눈다:

- **auto memory**: 사용자가 명시한 선호·정책, 영구적.
- **memory-bank MCP**: 전체 대화 회상, 이 저장소에 포함되지 않은 별도 SQLite 색인.
- **`lessons/`**: 도구/환경 함정.
- **`wip/`**: 세션 경계 작업 상태.
- **도메인 데스크/플레이북**: 특정 프로젝트의 축적된 판단(트레이딩·논문 작성 저장소, 여기 포함되지 않음).

이 다섯 가지 위에 작성자≠검수자 규약이 얹힌다: `verifier` 에이전트(`agents/verifier.md`)는 구현자의 추론에 접근하지 않는 깨끗한 컨텍스트에서 완료 주장을 검증하며, 기본 가정을 "깨졌다"로 두고 툴 결과가 증명해야만 통과시킨다. 외부에 반영되는 작업이나 파괴적 작업에 한정되며, 일상적인 코딩 완료 검증은 대신 `fablize-gate`가 맡는다. 상세: `refs/memory-bank.md`.

### 5. 모델 티어 라우팅

`CLAUDE.md` §2와 `agents/`가 4개 티어를 정의한다: 아키텍처·난해 디버깅을 위한 `deep-reasoner`(Opus 5.6), 일반 구현 작업을 위한 `default-worker`(Sonnet 5.6), 대량 추출과 기계적 잡무를 위한 `task-worker`(Haiku 5.5), 완료 확인을 위한 `verifier`(Sonnet, 깨끗한 컨텍스트). 각 에이전트 파일이 자기 툴 허용목록을 선언한다: `deep-reasoner`와 `default-worker`/`task-worker`는 `Read, Write, Edit, Bash, Glob, Grep`을, `verifier`는 `Read, Bash, Glob, Grep`을 받고 `Write`/`Edit`은 의도적으로 없다: 판정만 하고 고치지 않는다. 기본 effort는 high이며, 위임은 작업이 실제로 독립 서브태스크로 갈라지는 지점에서만 이뤄지고 순차 의존 체인에는 쓰이지 않는다. 상시 오케스트레이터 역할은 시도됐다가 철회됐다(`CLAUDE.md` §2의 2026-08-05 기록 참고), 메인 스레드가 명시적으로 위임하지 않는 한 직접 실행하는 쪽을 택했다.

### 6. 교훈 법칙

`CLAUDE.md` §3: 비자명한 문제를 푼 직후 교훈 파일 하나를 쓴다. 노트 없는 해결은 미완이다.

`lessons/`의 각 파일명은 `YYYY-MM-DD-<한 줄 교훈>.md` 형식이라, 파일명만 봐도 관련 교훈이 이미 있는지 알 수 있다. `hooks/lessons-index.cjs`가 매 세션 시작마다 그 이름 목록을 주입해서, 같은 실수가 반복된 다음이 아니라 비슷한 작업을 시작하기 전에 교훈을 확인하게 한다.

이 저장소는 재사용 가능한 도구/하네스 함정에 한정한 144개 교훈 파일을 담고 있다. 프로젝트 내부 교훈은 스냅샷에서 제외했다. 대표 제목 몇 개: `2026-07-09-hook-stdin-test-escaping.md`, `2026-07-28-node-isdirectory-misses-junctions.md`, `2026-08-15-subagent-concurrency-cap-20.md`, `2026-09-02-gitbash-sed-i-silently-converts-crlf-to-lf.md`.

### 7. 모델 세대별 프롬프팅 처방

`CLAUDE.md` §10(상세: `refs/fable-51-prompting.md`)은 Anthropic의 프롬프팅 지침을 이 환경에 맞게 적용한다. Fable 5.1에서 시작해 지금은 Fable 5.2와 Opus·Sonnet 5.6까지 다루며, 하네스가 이미 기본으로 주입하는 항목은 건너뛴다. 실제로 채택한 규칙 일부:

- **산문**: 비유·과시적 표현 금지. 문자 그대로의 표현을 쓴다.
- **인용**: 검색 결과는 모델 자신의 말로 재진술한다. 원문 구절을 그대로 쓸 때는 따옴표와 출처가 필요하며, 응답당 짧은 인용은 최대 1개.
- **범위**: 작업 중 발견했지만 요청받지 않은 버그·동작은 인라인으로 고치지 않고 후속 사항으로 보고한다.
- **검색**: 빠르게 바뀌는 이름(AI 모델, 개발 도구)은 기억으로 답하지 않고 최소 1회 검색한다.
- **편집**: 결과가 같다면 파일 전체 재작성보다 수술적 편집이 낫다.
- **긴 산출물**: 완성된 문서·표·코드 파일은 초안을 한 번만 쓴다(추론에서 한 번, 최종 답변에서 또 한 번 쓰지 않는다).
- **세이프가드 오탐**: "컴파일 되나"보다 "버그 있나"로 묻는다. 전자의 표현이 일부 입력에서 안전 분류기를 더 자주 오작동시키기 때문이다.
- **배치**: 독립적인 툴 호출은 같은 턴에 묶는다. 진짜 순차 의존이 있는 호출만 턴을 나눈다.
- **테스트 무결성**: 통과시키려고 테스트를 하드코딩하거나, 기존 테스트를 지우거나 고쳐 쓰지 않는다. 테스트가 틀린 것 같으면 조용히 고치지 않고 보고한다.

## 조각 가져다 쓰기

자신의 `~/.claude`로 옮길 만한 독립적인 두 가지: `fablize-gate` 훅과 `scope-skill.mjs` 스크립트.

1. `hooks/fablize-gate/`(파일 5개)를 `~/.claude/hooks/fablize-gate/`로 복사한다.
2. `settings.hooks.example.json`에서 `fablize-gate/gate-*.cjs` 항목 3개를 자신의 `settings.json`에 복사한다: `gate-prompt.cjs`는 `UserPromptSubmit`, `gate-posttool.cjs`는 `PostToolUse`(매처 `Bash|Edit|Write|NotebookEdit|MultiEdit`), `gate-stop.cjs`는 `Stop`.
3. 모든 `$USERPROFILE`을 자신의 플랫폼에 맞게 바꾼다. 이 저장소는 Windows를 전제로 해서 훅 명령 문자열 안의 `$USERPROFILE`이 그대로 확장된다. macOS/Linux에서는 대신 `$HOME`을 쓴다.
4. 실전 배선 전에 `node hooks/fablize-gate/selftest.cjs`를 실행한다(89개 assertion 통과 기대).
5. `~/.claude/.cache/fablize-gate/ledgers/`가 쓰기 가능한지 확인하거나, `FABLIZE_DATA`로 다른 경로를 지정한다.
6. `scope-skill.mjs`는 자기 위치에서 경로를 계산한다. `<root>/scripts/scope-skill.mjs`, `<root>/skills/`, 그리고 `<root>` 한 단계 위의 `skill_sources.json`이 있다고 전제하므로, 상단의 경로 상수를 자신의 폴더 구조와 맞춰 본다.
7. 실제 스킬을 스코핑하기 전에 그 `skill_sources.json`을 둔 상태로 `node scripts/scope-skill.mjs --selftest`를, 첫 실이동 전에 `--dry-run`을 돌린다.
8. 다른 OS에서 건너뛸 Windows 전용 부분: `pwsh-redirect`(PowerShell 전용), `.vbs` 무창 런처들(`*-invisible.vbs`, Windows Script Host 전용), `settings.hooks.example.json`에 남아 있는 `$USERPROFILE` 리터럴.

## 여기 없는 것

- **서드파티 플러그인**: `memory-bank`(MCP 서버), `superpowers`, `ponytail`, `gptaku`. 이 저장소는 이들을 이름으로 참조하고 그 공백을 메우는 훅만 배선할 뿐, 코드를 벤더링하지 않는다.
- **MCP 서버**: memory-bank 대화 색인(SQLite + 임베딩)은 외부 자원이다.
- **프로젝트 전용 교훈과 도메인 데스크/플레이북**: `lessons/`의 재사용 가능한 부분만 스냅샷에 포함됐고, 트레이딩·논문 작성 프로젝트 메모리는 각자의 비공개 저장소에 있다.
- **개인 메모리**: auto-memory `.md` 파일(선호, 프로젝트 맥락)은 사용자별 상태이며 공유 설정이 아니다.

## 라이선스

MIT. `LICENSE` 참고.
