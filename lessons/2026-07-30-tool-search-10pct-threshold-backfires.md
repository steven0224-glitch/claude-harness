# tool search — `unset` 은 `auto` 가 아니다. 그리고 `auto` 는 큰 창에서 함정이다

> **2026-07-30 전면 정정.** 초판은 "미설정 = `auto` = 10% 임계값 판정"으로 썼다. **틀렸다.**
> 문서 병렬 조사 + 적대적 반증(10에이전트)으로 확정된 내용으로 교체한다.
> 초판의 결론("서버 줄이면 역효과")은 **기본 상태에서는 성립하지 않는다.**

## 1. 핵심 — 기본값은 임계값 판정이 아니라 무조건 지연

변수명 **`ENABLE_TOOL_SEARCH`** (대문자, 오타 주의). 허용값 5종:

| 값 | 동작 |
|---|---|
| **(미설정)** | **무조건 지연.** "Tool search is enabled by default" |
| `true` | 무조건 지연 + beta 헤더 강제 전송 |
| `auto` | 전체 도구 정의가 **창의 10% 초과할 때만** 지연 |
| `auto:N` | 같은 판정, 임계값 N%(0~100) |
| `false` | 전부 즉시 로드 |

**10% 임계값은 `auto`/`auto:N` 전용이다. 미설정 상태에서는 아예 계산되지 않는다.**
∴ "정의 총합이 몇 k냐"를 근거로 기본 상태의 거동을 추론하면 틀린다.

미설정이 지연 대신 **즉시 로드로 조용히 폴백하는 예외 3곳** (문서 명시):
non-first-party `ANTHROPIC_BASE_URL` · Google Cloud Agent Platform · Azure 호스팅 Microsoft Foundry.
이 3곳에 해당하지 않으면 **`true` 로 명시해도 절감 0.** `true` 의 유일한 값어치 = 그 폴백 보험.

## 2. 진짜 함정 — 창이 클수록 `auto` 가 위험하다

임계값 T = 창 × N%. **1.0M 창이면 `auto`(N=10) 의 T = 100,000 토큰.**

실측 사례: MCP 도구 정의 총합 78,650.

- 미설정 → 무조건 지연 → 상주 MCP ≈ 7,454 (즉시 로드 예외분만)
- **`auto` 로 바꾸면 → 78,650 ≤ 100,000 → 임계값 미달 → 전량 즉시 로드 → 상주 ≈ 78,650 (+71k)**

**컨텍스트를 아끼려고 `auto` 를 넣는 순간 71k 를 더 먹는다.** 창이 클수록 T 가 커져서 더 쉽게 미달한다.
경계: `auto:N` 에서 **N ≥ 8 이면 역효과**(T ≥ 80,000 > 78,650), N ≤ 7 이면 지연 유지.

### 2차 역효과 — `auto` 를 쓰는 동안에만 존재

threshold 모드에 들어가면 **서버를 지우는 것이 상주분을 늘릴 수 있다.**
새 총합 S′ 가 `eager_total < S′ ≤ T` 대역에 떨어지면 남은 전부가 즉시 로드로 뒤집힌다.
예: `auto:7`(T=70,000)에서 bio-research 계열을 denied 처리 → S′ 가 70,000 밑 → 나머지 전량 eager.

**미설정(기본)에는 임계값이 없으므로 서버 제거는 항상 단조롭게 이득이다.** 이 2차 역효과는
`auto` 를 도입했을 때만 생긴다. ← 초판이 이 조건을 빼먹고 일반화한 지점.

### 지연을 강제로 깨는 것 2개

- `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1` — `defer_loading` 이 요구하는 beta 헤더를 벗긴다.
  **`ENABLE_TOOL_SEARCH` 로 덮어쓸 수 없다.** 이게 켜져 있으면 무조건 전량 로드.
- `permissions.deny: ["ToolSearch"]` — 지연된 도구가 **이름만 남고 도달 불가**가 된다. 능력 함정.
  (ToolSearch 자체는 절대 지연 대상이 아니다 — 문서 명시.)

## 3. tool search 가 **안** 줄여주는 것 (초판 내용 유지, 수치 보강)

> "Only tool names and server instructions load at session start"

**서버 instructions 산문은 지연 대상이 아니다.** 스키마만 지연된다.
문서상 유일한 크기 규정 = **도구 설명·서버 instructions 각 2KB 절단** → 서버당 상주 상한 ≈ 500 토큰.
instructions 만 끄거나 줄이는 노브는 **없다**(문서 미기재). 서버를 연결하지 않는 것이 유일한 수단.

∴ MCP 절감 타깃은 "도구 많은 서버"가 아니라 **"instructions 를 내보내는 서버 수"**다.

## 4. 즉시 로드 예외 = `alwaysLoad` (초판에 없던 발견)

일부 서버가 지연을 무시하고 즉시 로드되는 이유:

- 서버 설정 `alwaysLoad: true` (v2.1.121+) — 그 서버 도구 전부가 세션 시작 시 로드
- 개별 도구 `_meta` 의 `"anthropic/alwaysLoad": true`

둘 다 **"regardless of the ENABLE_TOOL_SEARCH setting"** = `true` 로 박아도 안 내려간다.
∴ 부분 분할(일부 eager·나머지 deferred) 관측은 임계값 산수가 아니라 이 예외로 설명된다.
`true` 를 넣어도 eager 분이 안 줄어드는 이유가 이것.

## 5. 실효 노브 순위 (문서 확인분, 절감 대비 손실 기준)

1. eager 서버의 `alwaysLoad: true` 제거 — 유일하게 남은 eager MCP 를 건드리는 수단
2. **스킬 frontmatter `disable-model-invocation: true`** — 문서: "Description not in context".
   스킬이 100개 넘으면 상주 비-MCP 블록 중 최대. 대가 = 자동 트리거 상실, `/이름` 수동 호출만
3. `deniedMcpServers` — **user-level `settings.json` 에서 작동**, 모든 소스에서 merge
   (배열 항목은 문자열 아님: `{"serverName": "..."}` / `{"serverUrl": ...}` / `{"serverCommand": [...]}`)
4. `permissions.deny: ["mcp__<server>"]` — bare-name deny 는 "removes the tool from Claude's context entirely"
5. **무거운 서버를 서브에이전트 frontmatter 에 선언** — "The subagent gets the tools; the parent conversation doesn't". 능력 유지 + 메인 컨텍스트 비용 0. 최고의 비대칭 거래
6. `claude plugin disable <name>` — MCP 서버·스킬·에이전트·훅을 한 방에
7. `--strict-mcp-config`(`--mcp-config` 없이) — 그 세션만 MCP 전부 차단

## 6. 커스텀 에이전트 description — 노브 없음 (확정)

예산·절단·지연 로딩 **전부 문서 미기재**. 제한 설정도 없음.
"Claude uses each subagent's description to decide when to delegate" → 구조적으로 상주 필수.
줄이는 유일한 수단 = 파일을 `~/.claude/agents/` 밖으로. **삭제 대신 `<project>/.claude/agents/` 로 이동**하면
그 프로젝트에서만 로드 = 무손실. (내장 Explore/Plan 만은 `CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS` 로 끔.)

## 7. 진단 순서 (재사용)

1. `/context` 의 큰 숫자를 보고 바로 자르지 말 것. **먼저 `ENABLE_TOOL_SEARCH` 실제 값을 확인.**
   미설정이면 이미 지연 중이고, 그 숫자는 상주분이 아니다.
2. **창 크기를 확인.** 200k 인지 1.0M 인지가 `auto` 의 안전/위험을 반대로 뒤집는다.
3. `auto`/`auto:N` 은 큰 창에서 건드리지 말 것. 기본(미설정)이 이미 최적.
4. 그 다음 순서: instructions 내보내는 서버 수 → 스킬 `disable-model-invocation` →
   에이전트 파일 프로젝트 이전.

## 미확정 (문서에 없음 — 추정으로 쓰지 말 것)

- `auto` 가 전부/전무인지 부분 채움인지 — 문서 2곳은 all-or-nothing, 1곳은 "defer only the overflow" 로 **자기모순**
- 10% 의 분모가 모델 원창인지 예약 출력 차감분인지
- 관측된 eager 3종이 정말 `alwaysLoad` 때문인지 (그 서버 설정을 직접 읽지 않음 = 추정)
- 내장 도구(WebFetch·Monitor·Cron*·Task*)까지 지연되는 관측 — **어느 노브가 이걸 지배하는지 문서 전무**
- `deniedMcpServers` 가 instructions 블록·이름 인덱스까지 지우는지, 호출만 막는지
- 서버 instructions 가 `/compact` 후 재주입되는지

## 관련

CLAUDE.md §5 스킬 description 예산(~10,000자, ASCII 정렬 절단)과 같은 계열 —
"세션 시작 시 무엇이 상주하는가"를 예산 단위로 관리해야 한다는 공통 교훈.
단 그 ~10,000자 수치는 **에이전트 문서에 대응 규정이 없어 문서로 검증 불가**(경험치).
