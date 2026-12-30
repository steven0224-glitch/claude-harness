# 2026-07-30 — 정션 아래 cwd는 `process.cwd()`가 아니라 `fs.realpathSync()`로 슬러그를 계산해야 한다

memory-bank 요약 백필이 자기 트랜스크립트를 계속 만들어내는 문제를 고치면서, 백필 전용 cwd를 하나 만들고 그 프로젝트 슬러그를 `conversation-index/exclude.txt`에 등록해 sync가 건너뛰게 하려 했다. 슬러그를 **추측으로 계산했다가 틀렸다.**

## 슬러그 규칙 자체는 맞았다

Claude Code는 cwd의 **영숫자 아닌 모든 문자를 `-`로 치환**해 `~/.claude/projects/<slug>/` 이름을 만든다. 이 머신의 실제 슬러그 2개로 대조 확인:

```
C:\Users\<laptop-user>\OneDrive\문서\Claude_backup
  -> C--Users-<laptop-user>-OneDrive----Claude-backup      (문·서 각각 '-' 1개)
C:\Users\<laptop-user>\.claude_real\plugins\memory-bank
  -> C--Users-<laptop-user>--claude-real-plugins-memory-bank
```

## 틀린 것은 입력 경로였다

`~/.claude`는 `~/.claude_real`로 가는 NTFS 정션이다. `process.chdir()` 후:

```
process.cwd()      C:\Users\<laptop-user>\.claude\summary-backfill-cwd
fs.realpathSync()  C:\Users\<laptop-user>\.claude_real\summary-backfill-cwd
```

`process.cwd()`는 **정션 경로를 그대로 유지**한다. 반면 `@anthropic-ai/claude-agent-sdk`의 `query()`가 트랜스크립트를 남길 때 쓰는 것은 **해석된 실경로**다. 1회 호출 프로브로 실측:

```
NEW project dirs: ["C--Users-<laptop-user>--claude-real-summary-backfill-cwd"]
```

내가 등록했던 `C--Users-<laptop-user>--claude-summary-backfill-cwd`는 존재하지 않는 디렉터리였다. `getExcludedProjects()`는 그 값을 성실히 반환했고, sync는 그 이름의 디렉터리가 없으니 **아무것도 제외하지 않았다.** 조용한 무동작.

## 왜 잡기 어려웠나

이 실패는 **에러를 안 낸다.** exclude.txt 쓰기 성공, JSON·텍스트 파싱 성공, `getExcludedProjects()` 정상 반환. 전부 초록불인데 실제 효과만 0이다. `2026-07-28-memory-bank-index-cli-destroys-coding-agent` / `2026-07-28-graphify-update-silent-noop`와 같은 계열 — **exit 0은 의도한 일이 일어났다는 증거가 아니다.**

## 재사용 룰

- 경로 문자열에서 파생된 식별자(슬러그·해시·캐시 키)를 외부 시스템과 맞춰야 하면 **`fs.realpathSync()`를 거칠 것.** 이 머신은 정션이 최소 3개(`C:\Users\<desktop-user>`→`<laptop-user>`, `.claude`→`.claude_real`, `.claude\superpowers`→OneDrive) 있어 상시 함정이다.
- 규칙을 추론으로 확정하지 말고 **1회 호출 프로브로 실측할 것.** 여기선 `before/after`로 `~/.claude/projects` 디렉터리 목록을 diff하는 20줄짜리 스크립트가 전부였고, 그게 잘못된 등록을 즉시 드러냈다.
- 추측 슬러그를 쓸 수밖에 없으면 **런타임 자기검증을 붙일 것.** 백필 러너 종료 시 `~/.claude/projects/<slug>` 존재 여부를 찍고 없으면 경고하게 했다 — 그 줄이 실제로 이 버그를 잡았다.

관련: [[2026-07-29-memory-bank-summary-backfill-self-feeds]] · [[2026-07-28-node-isdirectory-misses-junctions]] (정션 계열) · [[2026-07-28-graphify-update-silent-noop]] (조용한 무동작 계열)
