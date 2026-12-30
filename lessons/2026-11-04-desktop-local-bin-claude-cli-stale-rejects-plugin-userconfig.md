# 데스크탑 `~/.local/bin/claude` 는 구버전이라 새 플러그인 매니페스트를 거부한다 — 앱 번들 CLI 로 설치 (2026-11-04)

## 증상
맥에만 있던 플러그인 9개를 데스크탑에 맞추는 중 `claude plugin install effortless@effortless` 만 실패:
`Validation errors: userConfig.judge: Unrecognized key: "options", userConfig.handoffAfter: ...` (userConfig 13개 키 전부).
나머지 8개는 같은 CLI 로 정상 설치.

## 원인
PATH 의 `claude` = `C:\Users\<desktop-user>\.local\bin\claude.exe` **2.1.222**. 데스크탑 앱은 자기 CLI 를 따로 받아 쓴다
(`%APPDATA%\Claude\claude-code\<ver>\<hash>\claude.exe`, 이날 2.1.289·2.1.309 두 벌). userConfig 의 `options`(선택지 목록) 스키마는
2.1.222 이후에 생겨서 구 CLI 검증기가 모르는 키로 거부한다.

## 해법
`"$APPDATA/Claude/claude-code/2.1.309/9078b9c1d466/claude.exe" plugin install --scope user effortless@effortless` → 성공(1.72.0).
버전 디렉터리는 앱 업데이트마다 바뀌므로 `Get-ChildItem "$env:APPDATA\Claude\claude-code" -Recurse -Filter claude.exe` 로 최신을 찾는다.

## 재사용 룰
- 데스크탑에서 `claude plugin …` 이 매니페스트 검증 오류를 내면 코드보다 CLI 버전부터 본다(`claude --version` vs 앱 번들).
- `claude plugin marketplace add`·`install` 은 `~/.claude/settings.json` 심링크를 끊지 않았다(2.1.222·2.1.309 모두 설치 후 `ls -l` 로 링크 유지 확인).
  gptaku 설치 스크립트의 rename 쓰기(`2026-10-01-gptaku-setup-atomic-rename-breaks-settings-symlink`)와 다르다.

## 같은 작업에서 나온 것
- 맥 훅 `memory-bank-refresh.cjs` 는 node 를 detached 로 띄워 Windows 에서 콘솔이 뜬다. win32 분기에서
  `spawnSync('wscript.exe', ['//B','//Nologo', memory-bank-sync-invisible.vbs, '--skip-summaries'])` 로 바꾸고, vbs 가 인자를 넘기게 했다.
  실측: 훅 322ms, 부모가 wscript 인 `memory-bank-sync-multi.mjs --skip-summaries` 프로세스 확인. 콘솔이 안 보이는지는 사용자가 봐야 확인된다.
- 관련: `2026-07-08-windows-detached-spawn-console` · HARD 룰 `no-detached-spawn-js` · `2026-09-25-macos-migration-onedrive-cloudstorage`
