> English: [README.md](README.md)

# claude-harness

내가 쓰는 Claude Code 설정(훅, 서브에이전트 정의, 출력 스타일, HARD 룰, 이들을 엮는 라우팅 문서 `CLAUDE.md`)에서 식별 정보를 지우고 공개한 스냅샷이다. 나는 서강대학교 화공생명공학과 학부생 정찬의(GitHub: `steven0224-glitch`)이고, Claude Campus Ambassador에 지원하면서 이 저장소를 올렸다. 이 하네스를 기반으로 만든 다른 저장소로 `achird`, `ustrade-showcase`, `review-paper-workflow`, `lab-research-workflow`가 있다.

설정 파일과 스크립트를 모아 둔 것이며 제품은 아니다. 통째로 설치하기보다 읽어 보고 자신의 환경에 맞는 부분만 가져다 쓰면 된다.

실제로 사용 중인 비공개 설정 디렉터리에서 복사한 파일들이다. 사용자명은 `<you>`(PC 두 대가 함께 나오는 곳은 `<desktop-user>` / `<laptop-user>`)로, PC 이름은 `<pc-name>`, `<desktop-pc>`, `<laptop-pc>`로, VM 주소는 `<vm-tailscale-ip>`로, 일부 프로젝트 이름은 `<project>`로 바꿨다. 스냅샷은 2026-12-30에 마지막으로 갱신했다. 2026년 9월에 Windows PC 두 대에서 맥으로 옮겼기 때문에 새 파일은 맥 기준이거나 OS 중립이고, Windows 전용 파일은 참고용으로 남겨 두었다. 그중 일부는 예전 OneDrive 정션 구조(`C:\Users\Public\claude-shared`)를 여전히 참조한다. 컴퓨터를 한 대만 쓴다면 이 부분은 무시하거나 자신의 경로로 바꾸면 된다.

## 하네스가 왜 필요한가

스킬이나 CLAUDE.md 지시는 상태를 저장하지 않는다. 직전에 언제 발동했는지 기억하지 못하고, 모델이 했다고 말한 일을 실제로 했는지도 판별하지 못한다. 모델도 디스크에 상태를 남겨 두지 않으면 세션이 바뀔 때 맥락을 잊는다. 또 모델은 "완료"라고 말하면서 테스트가 통과했는지, 파일이 바뀌었는지를 확신에 차서 틀리게 말할 수 있다. 이 저장소에서는 훅이 상태 파일(`wip/`, `lessons/`)을 쓰고 읽으며, 도메인 판단은 매번 다시 추론하지 않도록 정해진 메모리 파일에 쌓는다. 완료 게이트는 모델이 쓴 글을 보지 않고 툴 결과만 확인한다.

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
| `lessons/` | 날짜가 붙은 도구/환경 함정 138건, 파일 하나 = 교훈 하나 | `hooks/lessons-index.cjs`가 주입하는 파일명 색인 |
| `output-styles/` | 응답 형태 재정의(구조만 다루고 어휘·코드는 제외) | `output-styles/ADHD Action-First.md` |
| `refs/` | `CLAUDE.md`가 링크하는 상세 문서(progressive disclosure) | `refs/*.md` |
| `rules/hard/` | 툴 호출에 강제되는 결정론적 정규식 게이트 6개 | `rules/hard/README.md` + `*.json` 6개 |
| `scripts/` | 스킬 스코핑 도구 + 몇 가지 단독 유틸리티 | `scripts/scope-skill.mjs` |
| `wip/` | 세션 경계 작업 상태, 열린 작업 1건 = 파일 1개 | `wip/README.md` |
| `settings.hooks.example.json` | 자신의 `settings.json`에 병합할 Windows용 `hooks` 블록 | 자기 자신 |
| `settings.hooks.macos.example.json` | 2026년 9월부터 쓰는 맥용 `hooks` 블록 | 자기 자신 |
| `LICENSE` | MIT | 자기 자신 |

## 일곱 가지 구성 요소

### 1. 레이어 계약

`CLAUDE.md` 서두에서 응답의 어느 부분을 어느 레이어가 정할지 나눈다. 응답 구조는 출력 스타일이, 무엇을 만들지는 `ponytail` 플러그인이, 절차(어떤 스킬을 어떤 순서로)는 `superpowers`가 정한다. 목록 항목 수도 출력 스타일이 정하고, 스킬 선언은 답변 첫 줄에 붙는 한 줄로 쓴다. 네 번째 레이어였던 `caveman` 플러그인의 어휘 압축은 2026-12-22에 껐다. Opus 5.6이 문법을 줄이라는 문체 규칙을 문자 그대로 따라 답을 읽기 어려워졌기 때문이다.

이렇게 나누면 두 레이어가 같은 부분을 두고 충돌하지 않는다. 나누지 않으면 플러그인 업데이트 하나가 다른 플러그인이 맡아야 할 규칙을 조용히 덮어쓸 위험이 있다.

`CLAUDE.md`와 출력 스타일이 정면으로 충돌하면 `CLAUDE.md`를 따른다. 이 우선순위는 `output-styles/ADHD Action-First.md`에 적혀 있다.

볼 파일: `CLAUDE.md`(서두), `output-styles/ADHD Action-First.md`("계층 계약" 절).

### 2. 훅

`settings.hooks.example.json`(Windows)과 `settings.hooks.macos.example.json`(맥)에서 훅을 연결하는 방법을 볼 수 있다. 필요한 블록을 자신의 `settings.json`에 복사한다. Windows 파일에서는 `$USERPROFILE`을 자신의 홈 경로로 바꾼다.

- **`fablize-gate`**(`UserPromptSubmit` + `PostToolUse`, 매처 `Bash|Edit|Write|NotebookEdit|MultiEdit` + `Stop`): 매 턴을 quick/normal/deep으로 분류하고, 파일이 바뀌었는지와 검증 명령(`pytest`, `tsc`, `eslint`, `npm run build` 등)이 실제로 통과했는지를 추적한다. 파일이 바뀐 `deep` 턴에서 검증이 성공한 기록이 없으면 `Stop`에서 "완료" 주장을 차단한다.
  - 프롬프트 하나당 최대 2회 차단하고 그 이후는 경고와 함께 통과시킨다. 훅 자체에 오류가 나면 막지 않고 통과시키며(fail-open), `FABLIZE_GATE_OFF=1`로 끌 수 있다.
  - 모델이 쓴 주장은 근거로 삼지 않고 툴의 `tool_response` 모양을 읽는다. Bash가 exit 0으로 끝나면 객체이고, 그 밖에는 `Error: Exit code N`으로 시작하는 문자열이다. 그래서 로그에 "failed"라는 단어만 찍은 명령을 실패로 오판하지 않는다.
  - `fivetaku/fablize`의 `scripts/gate`를 손으로 이식했다. 원 프로젝트의 훅은 `python3`와 bash `router.sh`를 호출하는데, 둘 다 내 Windows PC에서 제대로 돌지 않았기 때문이다. `router.sh`(산문 라우팅)와 shadow A/B 계측 서브시스템은 이식하지 않기로 했다.
- **`self-improve/rule-guard`**(`PreToolUse`, 매처 `Bash|Edit|Write|MultiEdit`): `rules/hard/*.json`을 읽어 룰에 걸리는 툴 호출을 차단하고(exit 2), 룰의 `message`를 모델에게 돌려줘 스스로 고치게 한다. 이 훅도 fail-open이다.
  - `harvest-signals.cjs`(SessionStart)와 `feedback-signal.cjs`(UserPromptSubmit)가 교정 신호를 모아 두면 나중에 새 HARD 룰로 승격할 수 있다. 승격은 사람이 직접 하고, 과정을 감사할 수 있다.
  - 룰에는 `block`·`pass` 예시를 넣을 수 있고 `node hooks/self-improve/rule-guard.cjs --selftest`가 그 예시를 다시 돌린다.
  - 여기 실린 룰은 6개다. 재귀 삭제 전에 묻기(`rm -r`의 여러 표기와 `find -delete`), OneDrive 폴더 안 의존성 설치 차단, `--no-verify`가 붙은 `git commit`/`push` 차단, 특정 VM에 대한 Bash `ssh`/`scp`/`sftp` 차단(이 머신에서 Git-Bash의 SSH가 비-ASCII 홈 디렉터리를 잘못 읽기 때문), 신규 `.js`/`.cjs`/`.mjs` 파일에 `detached: true`를 쓰는 것 차단(Windows 콘솔 창이 뜨는 문제), 스킬/에이전트/커맨드 파일에 "추론 과정을 그대로 출력하라"류 지시를 쓰는 것 차단(이 모델 계열에서 안전분류기 fallback을 유발하기 때문).
- **`pwsh-redirect`**(`PreToolUse`, PowerShell 매처): 모든 PowerShell 툴 호출을 `pwsh -NoLogo -EncodedCommand <base64>`로 재작성해, 시스템 기본 코드페이지와 무관하게 PowerShell 7 문법·UTF-8·한글 경로가 동작하게 한다.
  - 재작성하기 전에 파괴적 명령을 막는 짧은 차단 목록도 확인한다: `Remove-Item -Recurse`, `rm`/`del -Recurse`, `rd /s`, `git push --force`, `git reset --hard`, `git clean -f`, 예약 작업 삭제, 볼륨 포맷, 실행 정책 변경.
  - 차단 목록은 이 훅 안에 있어야 한다. `pwsh-redirect`가 명령을 base64로 바꾸고 나면 평문으로 쓴 권한 규칙에 걸리지 않기 때문이다.
- **`wip-status`**(`SessionStart`): `wip/*.md`를 읽어 열린 멀티세션 작업을 주입한다. 새 세션에서 "이어서"라고 말하지 않아도 된다.
- **`lessons-index`**(`SessionStart`): `lessons/`의 파일명 색인을 주입해, 비슷한 작업을 시작하기 전에 과거에 겪은 함정을 볼 수 있게 한다.
- **`session-start-runner`**(`SessionStart`): 가벼운 SessionStart 훅을 node 프로세스 하나로 실행한다. 앱을 켤 때 훅 프로세스 약 15개가 한꺼번에 떠서 190ms짜리 스크립트가 5초 제한을 넘기는 일이 있었다.
- **`notes-recall`**(`UserPromptSubmit`): `lessons/`, `wip/`, `refs/` 본문을 BM25로 검색해 경로를 최대 3개 주입한다. 프롬프트 20개로 시험했을 때 현재 임계값에서 맞는 노트를 13번 찾았고, 지식 그래프의 노드 이름 검색은 4번 찾았다. 두 예시 설정 파일에는 연결되어 있지 않다. 지금 내 맥에서는 이 저장소에 없는 다른 회상 스크립트를 쓴다.
- **`harness-selftest`**, **`docs-drift`**(`SessionStart`, 주 1회, 백그라운드): 훅 자체 시험을 돌리고, 받아 둔 Anthropic 문서를 현재 문서와 비교한다. 실패했거나 바뀐 것이 있을 때만 알린다.
- **`dataless-guard`**(`SessionStart`, 맥): 훅에 필요한 파일을 OneDrive가 클라우드로 내렸으면 경고한다. 클라우드에만 있는 파일은 읽을 때 오류가 나지 않고 멈추기 때문이다.
- **`session-cost`**(`SessionEnd`): 세션의 모델별 토큰과 추정 비용을 로컬 로그에 남긴다.
- **`memory-bank-refresh`**(`Stop`): 최대 15분에 한 번 대화를 다시 색인한다.
- **`cross-pc-guard`**: PC별 하트비트 파일을 쓰고, 다른 PC가 최근 30분 안에 공유 상태를 건드렸으면 경고한다. 2-PC 편집 충돌을 일찍 알아차리려고 쓴다.
- **`transcript-mirror`**: 이 PC의 대화 transcript를 공유 저장소로 단방향 미러하고, 상대 PC가 미러한 폴더를 추가 소스로 등록한다. 그러면 memory-bank MCP가 양쪽 PC의 대화를 회상할 수 있다.
- **`daily-pulse`**(`SessionStart`, 하루 1회): 자동화 요소(verifier 판정, 교정 신호, 하트비트, digest 발송일)의 상태를 한 화면으로 보여준다. 파일을 열지 않고도 확인할 수 있다.
- **`notify-turn`**: 긴 턴이 끝났을 때와 입력을 기다릴 때만 비프음을 낸다.
- **`skill-update-notice`**(`SessionStart`): 대기 중인 스킬 자동 업데이트 알림을 한 번만 표시하고 지운다.
- **`gptaku-update-check`**(`SessionStart`): git 서브모듈 플러그인 마켓플레이스 원격의 업데이트를 확인한다(24시간 캐시).
- **`memory-bank-sync-invisible.vbs` / `memory-bank-sync-multi.mjs` / `memory-bank-worker-invisible.vbs` / `memory-bank-summary-backfill.mjs`**: 콘솔 창 없이 실행하는 런처(Windows `wscript` GUI 서브시스템 이용)와, memory-bank MCP의 대화 색인을 양쪽 PC에서 최신 상태로 유지하는 sync/backfill 스크립트다. 업스트림 플러그인의 sync CLI가 처리하지 못하는 부분을 우회한다.
- **`watermark-clean`**(`PostToolUse`, 매처 `Edit|Write|NotebookEdit|MultiEdit`): 파일을 쓴 직후 보이지 않는 유니코드(제로폭 문자, bidi override, 태그 문자)를 제거한다.

### 3. 스킬 관리

`scripts/scope-skill.mjs`는 전역 등록된 스킬을 정션을 통해 프로젝트 스코프 슬롯으로 옮긴다. 동기화되는 맵 파일을 함께 관리하므로 다른 PC에서도 `--rebuild-links`로 정션을 다시 만들 수 있다.

전역 등록된 스킬은 하나하나가 세션의 스킬 목록 예산(`skillListingBudgetFraction`, 기본값 모델 컨텍스트 창의 1%)에 `description`을 추가한다. 프로젝트 전용 스킬이 전역 목록에 있으면 현재 세션에 필요한 스킬이 들어갈 자리가 줄어든다. 예산을 넘기면 적게 쓰는 스킬부터 이름만 남고 자동 트리거가 멈춘다. 예산 크기, 잘리는 순서, `_archive/`로 삭제 없이 등록을 해제하는 방법은 `CLAUDE.md` §5에 있다.

### 4. 메모리 라우팅

`CLAUDE.md` §6-8은 메모리를 서로 겹치지 않는 다섯 가지로 나눈다.

- **auto memory**: 사용자가 명시한 선호·정책, 영구적.
- **memory-bank MCP**: 전체 대화 회상, 이 저장소에 포함되지 않은 별도 SQLite 색인.
- **`lessons/`**: 도구/환경 함정.
- **`wip/`**: 세션 경계 작업 상태.
- **도메인 데스크/플레이북**: 특정 프로젝트의 축적된 판단(트레이딩·논문 작성 저장소, 여기 포함되지 않음).

다섯 가지 모두 작성자와 검수자를 분리한다. `verifier` 에이전트(`agents/verifier.md`)는 구현자의 추론을 보지 않는 깨끗한 컨텍스트에서 완료 주장을 검증한다. 처음에는 주장이 틀렸다고 가정하고 툴 결과로 증명될 때만 통과시킨다. 외부에 반영되는 작업이나 파괴적 작업에만 쓰고, 일상적인 코딩의 완료 검증은 `fablize-gate`가 맡는다. 자세한 내용은 `refs/memory-bank.md`에 있다.

### 5. 모델 티어 라우팅

`CLAUDE.md` §2와 `agents/`에서 4개 티어를 정의한다. 아키텍처와 어려운 디버깅은 `deep-reasoner`(Opus 5.6), 일반 구현 작업은 `default-worker`(Sonnet 5.6), 대량 추출과 기계적 잡무는 `task-worker`(Haiku 5.5), 완료 확인은 `verifier`(Sonnet, 깨끗한 컨텍스트)가 맡는다. 툴 허용목록은 각 에이전트 파일에 적는다. `deep-reasoner`와 `default-worker`/`task-worker`는 `Read, Write, Edit, Bash, Glob, Grep`을 받는다. `verifier`는 판정만 하고 고치지 않으므로 `Write`/`Edit` 없이 `Read, Bash, Glob, Grep`만 받는다. 기본 effort는 high다. 위임은 작업이 독립된 서브태스크로 갈라질 때만 하고, 순서대로 의존하는 작업에는 하지 않는다. 상시 오케스트레이터 역할은 시도했다가 철회했다(`CLAUDE.md` §2의 2026-08-05 기록 참고). 지금은 메인 스레드가 명시적으로 위임하지 않는 한 직접 실행한다.

### 6. 교훈 법칙

`CLAUDE.md` §3에 따라, 비자명한 문제를 푼 직후 교훈 파일 하나를 쓴다. 노트를 남기지 않은 해결은 끝난 것으로 치지 않는다.

`lessons/`의 각 파일명은 `YYYY-MM-DD-<한 줄 교훈>.md` 형식이라, 파일명만 봐도 관련 교훈이 이미 있는지 알 수 있다. `hooks/lessons-index.cjs`가 세션을 시작할 때마다 이 이름 목록을 주입하므로 비슷한 작업을 시작하기 전에 교훈을 확인하게 된다.

이 저장소에는 도구/환경 함정을 다룬 교훈 파일 138개를 실었다. 한 프로젝트 안에서만 의미가 있는 교훈은 뺐지만, 공개한 교훈 중 일부에는 다른 프로젝트 이름과 파일명이 나온다. 대표 제목 몇 개: `2026-07-09-hook-stdin-test-escaping.md`, `2026-07-28-node-isdirectory-misses-junctions.md`, `2026-08-15-subagent-concurrency-cap-20.md`, `2026-09-02-gitbash-sed-i-silently-converts-crlf-to-lf.md`.

### 7. 모델 세대별 프롬프팅 처방

`CLAUDE.md` §10(상세: `refs/fable-51-prompting.md`)은 Anthropic의 프롬프팅 지침을 이 환경에 맞게 옮긴 것이다. Fable 5.1에서 시작해 지금은 Fable 5.2와 Opus·Sonnet 5.6까지 다루며, 하네스가 이미 기본으로 주입하는 항목은 건너뛴다. 채택한 규칙 가운데 일부는 다음과 같다.

- **산문**: 비유나 과시적인 표현을 쓰지 않고 문자 그대로의 표현을 쓴다.
- **인용**: 검색 결과는 모델 자신의 말로 다시 쓴다. 원문 구절을 그대로 쓸 때는 따옴표와 출처를 붙이고, 짧은 인용을 응답당 최대 1개만 쓴다.
- **범위**: 작업 중 발견했지만 요청받지 않은 버그·동작은 그 자리에서 고치지 않고 후속 사항으로 보고한다.
- **검색**: 빠르게 바뀌는 이름(AI 모델, 개발 도구)은 기억으로 답하지 않고 최소 1회 검색한다.
- **편집**: 결과가 같다면 파일 전체를 다시 쓰지 않고 필요한 부분만 고친다.
- **긴 산출물**: 완성된 문서·표·코드 파일은 초안을 한 번만 쓴다. 추론에서 쓰고 최종 답변에서 또 쓰지 않는다.
- **세이프가드 오탐**: "컴파일 되나" 대신 "버그 있나"로 묻는다. 앞의 표현은 일부 입력에서 안전 분류기를 더 자주 오작동시키기 때문이다.
- **배치**: 독립적인 툴 호출은 같은 턴에 묶고, 앞의 결과가 필요한 호출만 턴을 나눈다.
- **테스트 무결성**: 통과시키려고 테스트를 하드코딩하거나, 기존 테스트를 지우거나 고쳐 쓰지 않는다. 테스트가 틀린 것 같으면 고치기 전에 보고한다.

## 조각 가져다 쓰기

`fablize-gate` 훅과 `scope-skill.mjs` 스크립트는 각각 따로 자신의 `~/.claude`로 옮겨 쓸 수 있다.

1. `hooks/fablize-gate/`(파일 6개)를 `~/.claude/hooks/fablize-gate/`로 복사한다.
2. `settings.hooks.example.json`에서 `fablize-gate/gate-*.cjs` 항목 3개를 자신의 `settings.json`에 복사한다: `gate-prompt.cjs`는 `UserPromptSubmit`, `gate-posttool.cjs`는 `PostToolUse`(매처 `Bash|Edit|Write|NotebookEdit|MultiEdit`), `gate-stop.cjs`는 `Stop`.
3. Windows에서는 훅 명령 문자열 안의 `$USERPROFILE`이 그대로 확장된다. macOS/Linux에서는 `$HOME`을 쓰는 `settings.hooks.macos.example.json`에서 같은 항목 3개를 복사한다.
4. 실제로 연결하기 전에 `node hooks/fablize-gate/selftest.cjs`를 실행한다(89개 assertion이 통과해야 한다).
5. `~/.claude/.cache/fablize-gate/ledgers/`가 쓰기 가능한지 확인하거나, `FABLIZE_DATA`로 다른 경로를 지정한다.
6. `scope-skill.mjs`는 자기 위치에서 경로를 계산한다. `<root>/scripts/scope-skill.mjs`, `<root>/skills/`, 그리고 `<root>` 한 단계 위의 `skill_sources.json`이 있다고 전제하므로, 상단의 경로 상수를 자신의 폴더 구조와 맞춰 본다.
7. 실제 스킬을 스코핑하기 전에 그 `skill_sources.json`을 둔 상태로 `node scripts/scope-skill.mjs --selftest`를, 첫 실이동 전에 `--dry-run`을 돌린다.
8. 다른 OS에서 건너뛸 Windows 전용 부분: `pwsh-redirect`(PowerShell 전용), `.vbs` 무창 런처들(`*-invisible.vbs`, Windows Script Host 전용), `settings.hooks.example.json`에 남아 있는 `$USERPROFILE` 리터럴.

## 여기 없는 것

- **서드파티 플러그인**: `memory-bank`(MCP 서버), `superpowers`, `ponytail`, `gptaku`. 이 저장소는 이들을 이름으로 참조하고 부족한 부분을 메우는 훅만 연결하며, 코드는 포함하지 않는다.
- **MCP 서버**: memory-bank 대화 색인(SQLite + 임베딩)은 외부 자원이다.
- **프로젝트 전용 교훈과 도메인 데스크/플레이북**: `lessons/` 가운데 재사용할 수 있는 부분만 스냅샷에 넣었다. 트레이딩·논문 작성 프로젝트 메모리는 각자의 비공개 저장소에 있다.
- **링크된 파일 일부**: `CLAUDE.md`가 가리키는 refs(`refs/skills-infra.md` 등)와 교훈(2026년 9월 맥 이전 노트 등) 중 몇 개는 이 스냅샷에 없다.
- **개인 메모리**: auto-memory `.md` 파일(선호, 프로젝트 맥락)은 사용자별 상태라서 공유하지 않는다.

## 라이선스

MIT. `LICENSE` 참고.
