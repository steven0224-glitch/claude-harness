# 맥 launchd 작업도 OneDrive(CloudStorage) 읽기·쓰기와 `claude -p` 헤드리스가 된다 — 추측 말고 1분 프로브로 확인 (2026-10-01, 데스크탑→맥 예약작업 이식)

증상: 텔레그램 봇 `install_mac.sh` 는 "launchd 프로세스의 ~/Library/CloudStorage 읽기는 TCC 로 막힐 수 있다"는 추측으로 CloudStorage 경로를 거부하도록 짜여 있었다. research-digest 이식 때도 같은 걱정으로 설계가 흔들렸다.
실측: `RunAtLoad` 를 켠 1회성 LaunchAgent 에서 `/opt/homebrew/bin/pwsh` 가 `~/Library/CloudStorage/OneDrive-개인/문서/Claude_backup/research-digest` 를 나열(21개)하고 파일도 썼다(WRITE OK). 같은 방식으로 `/opt/homebrew/bin/claude -p --model sonnet` 도 키체인 로그인을 그대로 써서 응답했다(exit 0). 여기서 TCC 는 막지 않았다.
함정 2개:
- plist 에 `RunAtLoad` 도 `StartCalendarInterval` 도 없으면 `launchctl bootstrap` 만으로는 실행되지 않는다(`last exit code = (never exited)`). 로그 파일이 안 생기면 먼저 이걸 의심한다.
- 출력 경로를 `/private/tmp/claude-501/...`(세션 scratchpad)로 두면 로그가 안 남았다. `~/Library/Logs/` 에 둔다.
- Claude 앱에 번들된 `~/Library/Application Support/Claude/claude-code-vm/<ver>/claude` 는 Linux ELF(VM 용)라 호스트에서 못 쓴다. 헤드리스용 CLI 는 `brew install --cask claude-code`(downloads.claude.ai, sha256 고정, sudo 불필요)로 설치했고 설치 직후 이미 로그인 상태였다.
조치: 새 launchd 이식은 경로 가정 전에 RunAtLoad 프로브 plist 로 대상 경로 read/write + 필요한 CLI 1회 호출을 먼저 확인하고, 끝나면 `launchctl bootout` + plist 삭제. 다른 실행 파일(python 등)은 TCC 판정이 따로일 수 있어 그 바이너리로 다시 프로브한다.
추가 실측(2026-12-29, `com.claude.km-index`): `/bin/bash` 를 직접 실행하면 CloudStorage 스크립트를 열 때 `Operation not permitted`(exit 126)로 막힌다. `pwsh -NoProfile -Command "& /bin/bash '<스크립트>'; exit $LASTEXITCODE"` 로 실행하면 자식 bash·python3 도 읽고 exit 0 으로 끝난다.
