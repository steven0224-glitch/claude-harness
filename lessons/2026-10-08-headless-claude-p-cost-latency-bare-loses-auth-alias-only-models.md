# 헤드리스 `claude -p` 는 호출당 수십 초·수십 센트 — 훅 안의 분류기나 대량 트리거 평가에 못 쓴다

## 상황
fablize-gate 분류기를 Haiku 로 바꾸고, skill-creator 로 스킬 트리거 평가(20쿼리×3회×6스킬)를 돌리려 함(2026-10-08).

## 실측 (맥, Claude Code 2.1.280, 구독 로그인)
| 호출 | 시간 | 비용 | 입력 토큰 |
|---|---|---|---|
| `claude -p "say ok" --model sonnet` | 3.0 s API | $0.41 | 시스템 프롬프트+스킬 96개+CLAUDE.md |
| `--model haiku --effort low` 기본 | 13.9 s | $0.13 | 캐시쓰기 63k |
| 같은 것 + `--tools ""` | 14.0 s | $0.25 | 122k (툴 비우면 오히려 늘었다) |
| 같은 것 + `--setting-sources ""` | 5.6 s | $0.015 | 6.5k (기본 시스템 프롬프트) |
| `--setting-sources "" --disable-slash-commands` | 9.5 s | $0.085 | 40k (플래그가 역효과) |

## 발견
- `--bare` 는 훅·플러그인만이 아니라 **로그인 정보도 안 읽는다** → `is_error: true, result: "Not logged in · Please run /login"`. `duration_api_ms: 0` 이면 API 호출 자체가 없었던 것.
- 전체 모델 ID(`claude-haiku-5-5`, `claude-fable-5-1`)는 `[claude-code:unrecognized_model]` 로 **조용히 빈 응답**. alias(`haiku`·`sonnet`·`opus`)만 동작. `--model` 뒤에 ID 를 넣고 결과가 비면 이것부터 의심.
- 구독 계정은 **세션 한도**에 걸리면 `result: "You've hit your session limit · resets 8pm"` 을 `is_error: false` 로 돌려준다 → run_eval 은 이를 "트리거 안 됨" 으로 세어 20/20 rate 0 이 나온다. 전건 0 이면 먼저 `claude -p "say ok"` 한 번으로 한도부터 확인. 병렬 워커 5개로 돌리면 한도를 빨리 소진한다 — 3개로.
- `fable` alias 1회 "say ok" = $0.60~0.68(`--setting-sources project` 로도 Fable 은 비쌈).
- 중첩 실행은 `env -u CLAUDECODE` 필요(skill-creator run_eval 이 하는 것과 같음).
- 맥에 `timeout` 명령 없음(coreutils 미설치) — `gtimeout` 이나 node 로.
- `run_eval.py` 는 `python -m scripts.run_eval` 로 skill-creator 디렉터리에서 돌려야 `scripts.utils` 를 찾는다. cwd 를 프로젝트 루트로 옮기려면 runpy 로 감싼다.
- 컨텍스트를 깎으려면 `--setting-sources project`(사용자 레벨 스킬·훅·CLAUDE.md 제외, 프로젝트 `.claude/` 는 유지) 를 PATH 심(shim)으로 주입 — run_eval 은 플래그를 안 받는다.

## 적용
- 게이트 분류기는 regex 유지(README 에 수치 기록). API 키가 생기면 직접 API 호출(≈0.5 s)로 재검토.
- 트리거 평가는 스킬 1개·20쿼리·1회 파일럿만. 전체 루프(×3×5반복×6스킬)는 수백 달러.
