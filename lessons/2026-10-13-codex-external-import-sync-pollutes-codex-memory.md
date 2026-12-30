# Codex 데스크톱 외부 에이전트 가져오기 동기화가 Codex 기억을 오염시킨다

- 증상: Codex 데스크톱 앱에 Claude Code 대화가 그대로 보인다. baton/agentlayer 아님(미설치).
- 원인: `~/.codex/config.toml` `[desktop] external-agent-import-sync-enabled = true` + `item-types = "all"`. `~/.claude/projects/**/*.jsonl`(최근 30일)을 Codex 스레드로 단방향 복사, 매니페스트 `~/.codex/external_agent_session_imports.json`.
- 함정: memory-bank 요약용 `claude -p` 세션(cwd `$TMPDIR/memory-bank-llm`)까지 가져와 154건 중 100건을 차지했고, Codex memories stage1 103건 중 55건이 거기서 나왔다. 요약 프롬프트("JSON-only means bare JSON…")가 `memory_summary.md`의 *사용자 선호*로 승격됨. 원본 삭제(85건)돼도 사본은 남음.
- 처리(2026-10-13): 백업 `~/.codex/_backup_pre-importsync-off_20261013/` → 플래그 false(앱 실행 중에도 유지됨 확인) → `state_5.sqlite threads.memory_mode='polluted'`(Codex 자체 값, stage1은 `'enabled'`만 처리) 100건 → `memories_1.sqlite stage1_outputs` 해당 55행 삭제 → rollout_summaries는 파일명≠slug라 본문 `thread_id:`/`cwd:` 헤더로 매칭해 54개 이동 → `memory_summary.md` 해당 문장 수술 삭제.
- 남은 것: `MEMORY.md`·`raw_memories.md`는 Codex 다음 통합(phase2) 때 재생성돼야 정리됨. 통합 작업이 실행 중이면 이전 raw_memories로 다시 쓰므로 끝난 뒤 확인.
- 되돌리기: 백업 폴더의 config.toml·memories/·memories_1.sqlite 복원, `update threads set memory_mode='enabled' where memory_mode='polluted'`.
