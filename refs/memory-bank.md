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
- hook 배선: `settings.json` 직접 — SessionStart `sync`+`consolidate` / SessionEnd `fact-extract` / UserPromptSubmit `inject` / (맥, 2026-10-30) Stop `hooks/memory-bank-refresh.cjs` = 15분에 한 번 `sync-multi --skip-summaries` 를 detached 로 돌려 세션 중에도 색인 최신화. fact 추출은 세션당 1회(extraction_log 완료 마커 후 영구 제외)라 Stop 에서 돌리면 그 뒤 대화가 fact 에서 빠진다 — SessionEnd 에만 둔다.
- MCP 도구 9개 (`mcp__memory-bank__*`)

분리 근거: memory-bank는 대화 transcript만 색인 — auto memory `.md` 파일과 자연 분리된다.

## 2PC 대화 공유

transcript-mirror 훅(SessionStart · SessionEnd)이 자기 대화를 `claude-shared/transcripts/<호스트>/`로 단방향 미러하고, 상대 폴더를 `agent-sources.json`에 등록 → sync가 양 PC 대화 합집합을 색인.
상세: `lessons/2026-07-23-2pc-memory-tool-sharing.md`

## macOS(2026-09-25)
클론·MCP(add-json, `CLAUDE_PLUGIN_ROOT` env)·훅 4개(`settings.mac.json`, vbs 대신 `async:true`)·첫 sync 절차와 락 함정은 `lessons/2026-09-25-macos-migration-onedrive-cloudstorage.md` "야간 2차". DB 는 맥 로컬 `~/.config/superpowers/conversation-index/db.sqlite`, 소스 = 로컬 projects + Windows 미러 2개(agent-sources.json 자동 생성). 검증 명령의 `C:/Users/<laptop-user>` 경로는 맥에선 `~/.config/superpowers/…` 로 바꿔 읽는다.

## 함정 5개

1. **`CLAUDE_PLUGIN_ROOT` 글로벌 env가 superpowers를 가리킴.** memory-bank MCP 등록에 env 오버라이드가 걸려 있다 — 건드리지 말 것.
2. **로컬 패치 — 2026-10-30 기준 재적용 대상 3건(`.no-auto-backfill` 스위치 · consolidator 임계값 · fact-db knn 상한). 그 외 `git status` 는 `M dist/mcp-server.js`(로컬 빌드 산출물) 만 정상.**
   - **fact-db `HARD_CAP` 100_000 → 4096 (2026-10-30, 맥).** `src/fact-db.ts` + `dist/fact-db.js` `searchSimilarFactsSameScope` 의 `const HARD_CAP`. sqlite-vec knn 은 k ≤ 4096 인데 fetchCount 가 200→800→3200→12800 으로 커지며 `SqliteError: k value in knn query too large, provided 12800 and the limit is 4096` 를 던졌다. consolidator 는 non-LLM 예외에서 커서를 안 옮기므로 **consolidation 전체가 그 fact 에서 영구 정지**(로그 `processed=0 haiku=1` 반복이 그 증상). 업스트림 미보고 — pull 후 `grep -n "const HARD_CAP" dist/fact-db.js` 로 확인.
   - **consolidator 유사도 임계값 0.95 → 0.85 (2026-10-30, 맥).** `src/consolidator.ts:41` + `dist/consolidator.js:30` `SIMILARITY_THRESHOLD`. 사유: 0.95 는 거의 같은 문장만 비교해 "graphify 08-15 이후 진전 없음"(10-08) 같은 낡은 fact 가 새 fact 와 비교조차 안 됐다. pull 후 `grep -n "SIMILARITY_THRESHOLD = " dist/consolidator.js src/consolidator.ts` 로 확인하고 다시 0.85 로. 효과 측정: `fact-consolidate.log` 의 `haiku=/contradictions=/evolutions=` 추이(변경 전 기준선: processed=0 haiku=1 반복).
   - **`.no-auto-backfill` 스위치 (2026-09-29, 업스트림 없음).** 플러그인 루트에 빈 파일 `.no-auto-backfill` 이 있으면 SessionStart 가 `backfill-extract-worker.js` 를 자동 재기동하지 않는다(`lessons/2026-09-29-memory-bank-backfill-worker-cpu-storm.md`). v1.7.x 에서 스폰 지점이 `scripts/fact-consolidate-hook.js` → `scripts/session-start-maintenance.js`(`if (pendingExtract) spawnDetached('backfill-extract-worker.js')` 직전) 로 옮겨졌다. pull 후 그 줄에 `fs.existsSync(path.join(here, '..', '.no-auto-backfill'))` 가드를 다시 넣고 `node --check` 로 확인. 빈 파일은 untracked 라 pull 이 건드리지 않는다. 검증: `MEMORY_BANK_MAINTENANCE_INTERVAL_MIN=0 node scripts/session-start-maintenance.js` 뒤 `ps` 에 `backfill-extract-worker` 가 없어야 한다(ontology·reembed 워커는 스위치 대상 아님). ⚠️ pull 직후 패치 전 창에 다른 세션의 SessionStart 가 끼면 그 1회는 스폰된다(2026-10-30 실측: 40세션 처리 후 자체 종료).
   - **2026-10-30 v1.6.0 → v1.7.8 pull 기록.** 71커밋 ff. 의존성 재설치 필요(agent-sdk 0.1→0.3, zod 3→4, MCP sdk 1.20→1.29). npm 의 install-scripts 차단 경고는 무해(better-sqlite3·sqlite-vec 프리빌트 로드 확인). 재설치 중 떠 있던 backfill 워커가 `Claude Code executable not found … claude-agent-sdk/cli.js` 로 일시 실패(provider_transient, 다음 run 재시도) — 재설치는 워커가 없을 때. `npm run build` 후 `dist/mcp-server.js` 가 커밋본과 달라져 `M` 으로 남는다. vitest 889 중 2 실패는 환경 의존: `test/api-config.test.ts` 는 Claude 로그인이 있으면 Agent SDK 경로가 OAuth 토큰을 보내 test-token 단언이 깨진다(`HOME=$(mktemp -d)` 로 돌리면 통과), `test/multi-concept.test.ts` 는 라이브 DB 의 'React Router' 유사도에 의존(0.449 vs 0.450). DB 마이그레이션은 `vec_int8_scale` 표 생성(빈 표 = 배율 127)으로 통과, `quick_check` ok. 백업 `db.sqlite{,-wal,-shm}.bak-20261030-1109`. 기동 중이던 `dist/mcp-server.js` 프로세스들은 구 코드 — 새 세션부터 신 코드.
   - **tool-less query() 패치 (2026-09-28) — 업스트림에 흡수됨.** v1.7.x `src/llm.ts` 에 `tools: []` 가 들어갔다. 로컬 브랜치 `fix/toolless-llm-workers` 와 `refs/memory-bank-toolless.patch` 재적용 절차는 폐기. 아래는 기록용. 증상: 헤드리스 워커(요약·fact 추출·ontology)가 기본 Claude Code 도구 세트를 받아, 요약 대상 대화 속 지시를 실행했다 — Task 서브에이전트 스폰(achird 감사·dashboard 리뷰 등), Bash, Read. 맥 로컬 9,663 세션 중 1,180개에 tool_use(대부분 무해한 Warmup). 쓰기·외부 호출(`gh issue create`, `cat > ~/.claude/wip/…`, Write)은 전부 기본 권한 모드가 거부, Read·find 는 cwd(`$TMPDIR/memory-bank-llm`) 밖에서 차단 → 실제 부작용 0건(맥 로컬 기준, Windows 미러분은 삭제돼 미확인). `maxTurns: 1` 만으로는 못 막는다 — 첫 턴의 tool_use 는 실행되고, Task 서브에이전트는 자기 턴 루프를 따로 돈다.
     수정: `src/llm.ts` 에 `TOOLLESS_QUERY_OPTIONS = { tools: [], permissionMode: 'dontAsk', maxTurns: 1 }` export → `callOnce`·`summarizer.ts callClaude`(resume 유지)·`scripts/translate-facts.mjs` 에 spread. 회귀 테스트 `test/llm-toolless.test.ts`.
     맥 클론은 브랜치 `fix/toolless-llm-workers`(`c2c6c4f`, dist 포함)에 커밋됨 — pull 은 `git checkout main && git pull && git merge fix/toolless-llm-workers && npm run build`. Windows 클론은 미커밋이라 아래 패치로.
     재적용(pull 후, 양 PC): `git apply <claude-shared>/refs/memory-bank-toolless.patch && npm run build` — `dist/` 는 git 추적 대상이라 pull 이 되돌리므로 빌드까지 해야 한다. 업스트림이 같은 수정을 머지했으면 `git apply --check` 가 실패 → 패치 폐기.
     확인: `npx vitest run test/llm-toolless.test.ts` 통과 + 새 워커 세션 jsonl(`~/.claude/projects/*-memory-bank-llm/` 의 비 `agent-*` 파일)에 `"type":"tool_use"` 0건. `agent-*` 의 "Warmup" 사이드체인은 도구를 호출해도 CLI 가 `Warmup` 스텁 에러로 가로챈다(1,237건 전부, 실행 0) — 무시.
     반영 시점: 워커 프로세스(`dist/mcp-server.js` · `scripts/backfill-extract-worker.js`)는 시작 때 코드를 읽는다. 빌드 전부터 떠 있던 프로세스는 종료·재시작 전까지 구 코드로 돈다.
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
   - 검증: `node -e "const D=require('better-sqlite3');const db=new D((process.env.USERPROFILE||process.env.HOME)+'/.config/superpowers/conversation-index/db.sqlite',{readonly:true});console.table(db.prepare('SELECT coding_agent, COUNT(*) exchanges, COUNT(DISTINCT session_id) sessions FROM exchanges GROUP BY 1').all());db.close()"` — `claude-code-desktop-tseg3nd` 행이 없으면 멀티소스 sync 회귀.
3. **sync 완주 판정은 `copied=0`이 아니다.** 살아있는 세션이 계속 재복사되므로 0이 되지 않는다.
4. **fact 추출이 살아있는지 확인.** 훅은 조용히 실패할 수 있다(3주간 무증상 전례) — 주기적으로:
   `node -e "const D=require('better-sqlite3');const db=new D((process.env.USERPROFILE||process.env.HOME)+'/.config/superpowers/conversation-index/db.sqlite',{readonly:true});console.table(db.prepare(\"SELECT date(created_at) d, COUNT(*) n FROM facts GROUP BY 1 ORDER BY 1 DESC LIMIT 7\").all());db.close()"`
   최근 날짜가 며칠씩 비어 있으면 훅 배선(`settings.json` SessionStart/SessionEnd)부터 확인. 워커 로그는 `fact-extract.log`
   (`extracted=0 saved=0` 만 반복 + 에러 0건 = 실패가 아니라 **호출 두절** 신호).
5. **`index-cli.js` unknown-arg → 전체 재색인 + `codingAgent` 오라벨.** CLI의 default case가 `index-all()` 호출. `--help` 를 쳐도 도움말 대신 전체 색인 시작(unknown arg로 취급). 유효 커맨드는 `index-session`, `index-cleanup`, `verify`, `repair`, `rebuild`, `index-all`; 플래그는 `--concurrency|-c`, `--no-summaries`. 더 중요한 것: `indexer.js` 에는 `codingAgent` 참조가 없어서 `index-all` 포함 모든 경로가 `INSERT OR REPLACE` 로 기존 라벨을 `'claude-code'` 로 덮어쓴다(실측: 3,984건 오라벨). 올바른 경로는 `syncConversations(sourceDir, destDir, { codingAgent })` — 사용자 래퍼 `hooks/memory-bank-sync-multi.mjs` 가 사용. 복구는 wrapper의 `--relabel-only` 플래그로 자동(정상 상태 출력: `relabeled 0 exchanges for <source>`). `facts` 테이블의 `coding_agent` 는 **relabel 제외** — `facts.source_exchange_ids` 가 consolidation 후 여러 소스 exchange 합집합이므로 단일 라벨 불가.
