# GUI 앱이 CLI 를 자식으로 부르면 권한 창과 권한이 앱 몫이 된다 (2026-12-28, achird notch)

- 증상: 노치 앱이 `agy usage --json` 을 부르자 "로컬 네트워크" 허용 창이 노치 앱 이름으로 떴다. 터미널·Claude 에서 부를 때는 안 보였다.
- 원인: macOS 는 자식의 접근을 부모 앱(responsible process) 것으로 친다. `agy` 가 스스로 연 연결 하나가 로컬 네트워크로 분류됐다. `agy usage` 는 플러그인 MCP 서버(node)도 띄워 앱의 전체 디스크 접근까지 물려받는다.
- 찾는 법: `log show --info --predicate 'eventMessage CONTAINS "local network"'` → nehelper "Showing local network alert for <번들 ID>", UserEventAgent "blocked notification: pid". TCC 기록에는 안 나온다.
- 처방: `/usr/bin/sandbox-exec -D AGY=<실경로> -p '(version 1)(allow default)(deny process-exec*)(allow process-exec* (literal (param "AGY")) (literal "/usr/bin/security"))'` 로 자식 실행을 막는다. 네트워크 창은 막지 못한다(차단된 채로도 한도는 읽힌다).
- 교훈: 앱에 외부 CLI 를 붙이면 설치 전에 자식 프로세스 목록과 권한 요청을 앱에서 띄운 상태로 확인한다.
