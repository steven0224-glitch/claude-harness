# memory-bank 운영 상세

CLAUDE.md §6에서 분리(2026-07-26, progressive disclosure). 라우팅 규칙만 CLAUDE.md에 남기고 구조·설치·함정은 여기.

## 두 메모리 시스템은 완전 분리

서로 읽거나 쓰지 않는다. (agentmemory는 2026-07-07 memory-bank로 교체·해체 — 데이터는 `~/data/state_store.db/`에 보존만.)

### auto memory
- 경로: `~/.claude/projects/.../memory/` + `MEMORY.md` 인덱스. 시스템 프롬프트에 내장돼 매 세션 로드.
- 용도: 사람이 명시한 선호·정책·프로젝트 맥락 (user / feedback / project / reference 4타입)
- 쓰기: LLM이 판단해서 `.md` 파일로 기록. 영구적.

### memory-bank
- 클론: jung-wan-kim/memory-bank = `~/.claude/plugins/memory-bank`. 데몬 없음 — SQLite 직접.
- 용도: **전체 대화 히스토리** 색인·회상 (`~/.claude/projects/*.jsonl` → 임베딩 + FTS5) + fact 추출(decision / preference / pattern / knowledge / constraint) + 온톨로지 그래프 + 프롬프트 주입
- 저장: `~/.config/superpowers/conversation-index/db.sqlite` + `conversation-archive/`
- 임베딩: 로컬 Xenova multilingual-e5-small (한국어 1급)
- LLM: agent-sdk Haiku 구독 재사용 (요약 트리클 10개/sync런 + fact 추출). API 키 불필요.
- hook 배선: `settings.json` 직접 — SessionStart `sync`+`consolidate` / SessionEnd `fact-extract` / UserPromptSubmit `inject`
- MCP 도구 9개 (`mcp__memory-bank__*`)

분리 근거: memory-bank는 대화 transcript만 색인 — auto memory `.md` 파일과 자연 분리된다.

## 2PC 대화 공유

transcript-mirror 훅(SessionStart · SessionEnd)이 자기 대화를 `claude-shared/transcripts/<호스트>/`로 단방향 미러하고, 상대 폴더를 `agent-sources.json`에 등록 → sync가 양 PC 대화 합집합을 색인.
상세: `lessons/2026-07-23-2pc-memory-tool-sharing.md`

## 함정 5개

1. **`CLAUDE_PLUGIN_ROOT` 글로벌 env가 superpowers를 가리킴.** memory-bank MCP 등록에 env 오버라이드가 걸려 있다 — 건드리지 말 것.
2. **로컬 패치 — 2026-08-06 기준 재적용 대상 없음. `git status` 는 clean 이 정상.**
   - **무창(windowsHide) 패치는 업스트림에 머지됨.** PR #3(`fb7e5a5`) + 메인테이너 후속(`26858fc`) 으로 detached spawn 6곳
     — `dist/sync-cli.js` 1 · `scripts/fact-extract-hook.js` 1 · `scripts/fact-consolidate-hook.js` 2 · `scripts/inject-context.js` 2 — 전부 커버.
     이 날 로컬 클론을 94커밋 pull(`ae2ff13` → `26858fc`, **v1.3.2 → v1.5.0**)하고 로컬 `M` 3파일을 폐기했다(내용이 머지분과 동일).
     ⚠️ 다음 pull 전에 DB 백업부터: `cp ~/.config/superpowers/conversation-index/db.sqlite{,-wal,-shm} <같은경로>.bak-<날짜>`.
     v1.5.0 마이그레이션은 `initDatabase()` + `migrateSchema()` 로 무사 통과(신규 `extraction_log` 테이블 확인, 08-06 실측).
   - **wscript 무창 런처는 fact 훅 경로에서 더 이상 쓰이지 않는다.** 두 훅은 `spawn(..., { detached, windowsHide:true })` 직접 호출이고
     `settings.json` 도 `node ...fact-*-hook.js` 를 직접 부른다. 남은 vbs 사용처는 SessionStart sync 훅(`memory-bank-sync-invisible.vbs`) 뿐 —
     `hooks/memory-bank-worker-invisible.vbs` 는 배선 없는 잔재(무해, 삭제 보류). 당시 실측 배경은 `lessons/2026-08-01-wscript-launcher-must-be-awaited.md`.
   - (2026-07-08~08-01 회귀) 두 fact 훅의 `settings.json` 배선이 팝업 수정 때 통째로 삭제돼 fact 추출이 3주간 0건이었다.
     배선은 2026-08-01 복구(SessionStart t=15 / SessionEnd t=30).
   - (구) `dist/sync-cli.js` 소스 순회 루프 패치는 폐기. 멀티소스 sync 진입점은 이제 사용자 소유 `hooks/memory-bank-sync-multi.mjs` — `plugins/memory-bank/` 안은 손댈 필요 없음(플러그인 재설치·`git reset`에도 안전). 유일한 결합은 `dist/sync.js`·`dist/paths.js` 경로 import뿐 — 업스트림이 `dist/` 구조를 바꾸면 wrapper가 import 시점에 크게 실패하고 로컬 전용 sync로 폴백한다. (v1.5.0 pull 후 두 모듈·wrapper 문법 스모크 통과.)
   - 검증: `node -e "const D=require('better-sqlite3');const db=new D('C:/Users/<you>/.config/superpowers/conversation-index/db.sqlite',{readonly:true});console.table(db.prepare('SELECT coding_agent, COUNT(*) exchanges, COUNT(DISTINCT session_id) sessions FROM exchanges GROUP BY 1').all());db.close()"` — `claude-code-desktop-tseg3nd` 행이 없으면 멀티소스 sync 회귀.
3. **sync 완주 판정은 `copied=0`이 아니다.** 살아있는 세션이 계속 재복사되므로 0이 되지 않는다.
4. **fact 추출이 살아있는지 확인.** 훅은 조용히 실패할 수 있다(3주간 무증상 전례) — 주기적으로:
   `node -e "const D=require('better-sqlite3');const db=new D(process.env.USERPROFILE+'/.config/superpowers/conversation-index/db.sqlite',{readonly:true});console.table(db.prepare(\"SELECT date(created_at) d, COUNT(*) n FROM facts GROUP BY 1 ORDER BY 1 DESC LIMIT 7\").all());db.close()"`
   최근 날짜가 며칠씩 비어 있으면 훅 배선(`settings.json` SessionStart/SessionEnd)부터 확인. 워커 로그는 `fact-extract.log`
   (`extracted=0 saved=0` 만 반복 + 에러 0건 = 실패가 아니라 **호출 두절** 신호).
5. **`index-cli.js` unknown-arg → 전체 재색인 + `codingAgent` 오라벨.** CLI의 default case가 `index-all()` 호출. `--help` 를 쳐도 도움말 대신 전체 색인 시작(unknown arg로 취급). 유효 커맨드는 `index-session`, `index-cleanup`, `verify`, `repair`, `rebuild`, `index-all`; 플래그는 `--concurrency|-c`, `--no-summaries`. 더 중요한 것: `indexer.js` 에는 `codingAgent` 참조가 없어서 `index-all` 포함 모든 경로가 `INSERT OR REPLACE` 로 기존 라벨을 `'claude-code'` 로 덮어쓴다(실측: 3,984건 오라벨). 올바른 경로는 `syncConversations(sourceDir, destDir, { codingAgent })` — 사용자 래퍼 `hooks/memory-bank-sync-multi.mjs` 가 사용. 복구는 wrapper의 `--relabel-only` 플래그로 자동(정상 상태 출력: `relabeled 0 exchanges for <source>`). `facts` 테이블의 `coding_agent` 는 **relabel 제외** — `facts.source_exchange_ids` 가 consolidation 후 여러 소스 exchange 합집합이므로 단일 라벨 불가.
