# transcript-mirror 가 memory-bank 워커 세션을 OneDrive 에 영구 누적 — 로컬 TTL 삭제 전에 복사해 버림

- 증상: 맥 전환 후 OneDrive 가 하루 새 ~7천 개 `.jsonl` 업로드. 위치 `claude-shared/transcripts/<host>/-private-var-folders-…-T-memory-bank-llm/`.
- 원인: memory-bank 요약·분류·fact 추출은 Agent SDK 헤드리스 세션(cwd = `$TMPDIR/memory-bank-llm`)을 호출 1회마다 띄우고, CLI 가 세션마다 `~/.claude/projects/<slug>-memory-bank-llm/<uuid>.jsonl` 을 남긴다. memory-bank `llm.ts pruneLlmTranscripts()` 가 로컬은 24h TTL 로 지우지만, `transcript-mirror.cjs` 가 그 전에 OneDrive 로 복사하고 미러 쪽은 아무도 안 지운다. 백필 burst(09-28 01시 한 시간에 6,634개) 때 폭증.
- 이 폴더는 색인도 안 된다(`pollution-predicate.ts` SLUG 규칙 `-memory-bank-llm`) — 순수 쓰레기. Windows 두 PC 미러에도 이미 3만 6천여 개(≈190MB) 쌓여 있었다.
- 해법: `transcript-mirror.cjs` 프로젝트 루프에서 `proj === 'memory-bank-llm' || proj.endsWith('-memory-bank-llm')` 이면 continue. 공유 훅이라 모든 PC 에 한 번에 적용. 확인: `node transcript-mirror.cjs -v` 후 미러 폴더 파일 수 불변 + `checked` 가 실제 세션 수(수십)로 떨어짐.
- 정리(09-28): 미러 4폴더 48,508파일 삭제. 삭제 전 확인 = 파일별 첫 user 프롬프트 분류(Warmup·ontology·fact 추출 등) + cwd 전부 `memory-bank-llm` + `db.sqlite` exchanges 에서 `project/archive_path/cwd LIKE '%memory-bank-llm%'` 0행.
- 대량 로컬 삭제 함정(맥 File Provider): 로컬 `rm -rf` 4만 8천 개는 `⧗recursiveDeletionBackOff` + `⧗throttling` 으로 거의 멈춤(1h46m 에 2천 개). OneDrive UI 는 이걸 "업로드 중 N개"로 표시하고 숫자가 제자리에서 오르내림. 앱 재시작은 한 번 몰아서 처리(약 1만 2천 개)한 뒤 다시 멈춤. **해결 = OneDrive 웹에서 같은 폴더를 삭제** → 수 분 안에 대기 0. 진단: `fileproviderctl dump` 에서 `domain: com.microsoft.OneDrive-mac.FileProvider/…` 의 `reconciliation (N entries)`·`delete:` 줄 수·`upload progress … Completed: X of Y`. 다음엔 대량 삭제를 처음부터 웹에서 하거나, 로컬 삭제 직후 웹 삭제를 같이 한다.
- 일반화: 로컬에서 TTL 로 정리되는 디렉터리를 동기화 폴더로 단방향 미러하면 정리 정책이 미러로 전파되지 않는다. 미러 대상 추가 시 "원본은 누가 언제 지우나"를 같이 확인.
