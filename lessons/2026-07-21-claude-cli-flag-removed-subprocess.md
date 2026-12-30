# claude CLI 플래그가 버전업에 제거되면 서브프로세스 통합이 통째로 죽는다 (--safe-mode 삭제 / --bare는 OAuth 끊음)

## 문제

Moonlight Local의 **모든 AI 기능**(요약·전체번역·선택설명·채팅·자동강조·인용재분석)이 동시에 안 됨.
전부 `app.py`의 단일 러너 `ask_claude`를 타는데, 그 커맨드가
`claude -p --model sonnet --output-format text --safe-mode --tools "" --no-session-persistence --system-prompt …`.
claude CLI가 **2.1.96**로 자동업데이트되며 `--safe-mode`가 제거됨 →
`error: unknown option '--safe-mode'` → nonzero exit → 서버가 502로 감쌈.

## 접근

1. 근본원인 최단경로 = 추측 말고 **실제 엔드포인트 호출해 stderr 잡기**. `POST /api/papers/<pid>/summary`
   → 502 바디 `{"detail":"AI 호출 실패: error: unknown option '--safe-mode'"}`. 러너가 stderr를 그대로
   HTTP로 올려줘서 한 방에 드러남.
2. `claude --help`로 현재 유효 플래그 대조. commander.js는 **첫 unknown option에서 즉시 에러**하므로
   그 뒤 플래그의 유효성은 help로 따로 확인(나머지 `--tools ""`/`--no-session-persistence`/`--system-prompt`/
   `--model`/`--output-format text`는 2.1.96에도 전부 유효).

## 안 간 길

- **`--safe-mode`를 `--bare`로 교체** — 버림. `--bare`가 hooks/LSP/plugin sync/auto-memory/CLAUDE.md를
  스킵해 "기동 경량화"라는 옛 의도엔 딱 맞아 보이지만, help 본문에 **"Anthropic auth is strictly
  ANTHROPIC_API_KEY or apiKeyHelper … OAuth and keychain are never read"**. 즉 구독(OAuth) 재사용을
  끊고 API키를 강제 → **API키 없이 구독만으로 도는 이 앱을 통째로 깬다**. 경량화 플래그가 인증 모델을
  바꾼다는 걸 놓치면 502가 401/무응답으로 바뀔 뿐.

## 결정 근거

`--safe-mode` **제거만** 하고 대체 안 함. 근거: 같은 환경의 CCUS 다이제스트 러너(run-digest.ps1)가
`--safe-mode` 없이 `claude -p`로 헤드리스 정상 구동하는 **검증된 선례** → 없어도 인증·동작 멀쩡.
경량화(hook/MCP 스킵)는 포기하되, 그게 기능을 죽이는 것보다 낫다.

## 재사용 룰

claude CLI를 subprocess로 박아 쓰면 **플래그는 안정된 계약이 아니라 변동면**이다. CLI가 자동업데이트되며
아무 버전에서나 플래그를 제거/개명 → 조용히 nonzero exit로 전 기능이 함께 죽는다(단일 러너면 특히).
- **재발 진단**: 헤드리스 claude가 갑자기 다 죽으면 **stderr부터**. `unknown option`이면 `claude --help`로 대조.
  러너가 stderr를 삼키지 말고 에러에 실어 올리게 짜둘 것(여기선 그 덕에 즉시 잡힘).
- **표면 최소화**: 플래그 적을수록 깨질 면 적음. `--output-format text`는 기본값이라 사실 없어도 됨.
  기능에 필수인 것(`-p`, `--model`, `--system-prompt`)만 남기고 최적화 플래그는 최소로.
- **--bare 금지(구독형 앱)**: 매력적이어도 OAuth/keychain을 안 읽는다. API키 없는 구독 재사용 앱엔 독.
- **선택적 자가치유**: nonzero + "unknown option '(\S+)'" 매칭 시 그 플래그만 빼고 1회 재시도하는 폴백을
  두면 미래 제거에 자동 적응. 단 조용한 동작/성능 변화를 감추므로 로그 남길 것(과잉이면 명시적 502가 더 나음).

같은 과: 헤드리스 `-p`의 권한 스톨 [[2026-07-13-headless-claude-p-allowedtools-stall]] ·
앱/CLI 자격증명 분리 [[2026-07-20-app-cli-credentials-split]].

## 검증

`--safe-mode` 제거 후 서버 재기동 → `POST /summary` → **HTTP 200**, 실제 한국어 요약 반환
("## 한 줄 요약 … 칼슘 이온으로 활성화된 폴리페닐렌옥사이드 …"). 6개 AI 기능이 `ask_claude` 하나를
공유하므로 단일지점 수정으로 전체 복구. 반증 조건: 다음 CLI 업데이트에서 남은 플래그
(`--tools`/`--no-session-persistence` 등)가 또 제거되면 동일 증상 재발 → 그때도 stderr→help 대조로 동일 처리.
