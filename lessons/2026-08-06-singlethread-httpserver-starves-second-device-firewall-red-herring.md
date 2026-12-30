# 단일 스레드 http.server 는 두 번째 기기를 굶긴다 — 방화벽은 훈제청어

날짜: 2026-08-06 · 프로젝트: 토플 2026 앱 LAN 모드

## 증상
`socketserver.TCPServer` + `SimpleHTTPRequestHandler` 를 0.0.0.0 에 바인드.
localhost 브라우저는 정상인데 같은 호스트에서 LAN IP(`http://10.x.x.x:8801`)로
치면 **타임아웃**. 방화벽부터 의심하게 되는 상황.

## 진단 경로 (재사용 가치)
1. `netstat -ano | findstr :8801` → `0.0.0.0:8801 LISTENING` — 바인드는 정상.
2. 방화벽 규칙 조회 → python.exe Inbound Allow (Private+Public) 존재 — 방화벽 아님.
3. **분리 테스트가 결정타**: `Test-NetConnection -Port` → TCP 성공,
   `curl --max-time 5` → HTTP 000. **TCP 는 뚫리는데 HTTP 응답이 없다**
   = 커널 backlog 는 accept 하지만 애플리케이션이 요청을 처리 못 하는 상태.

## 원인
단일 스레드 serve_forever 는 연결 하나를 잡으면 그 요청이 끝날 때까지 다른
연결을 처리하지 않는다. Chrome 은 **투기적(preconnect) 소켓**을 열고 아무것도
안 보내는 일이 흔해서, 그 빈 소켓 하나가 핸들러를 무기한 붙잡으면 다른
기기/클라이언트의 요청은 backlog 에서 영원히 대기한다. 기기 1대(localhost)일 땐
운 좋게 굴러가다가 2대(PC+iPad)가 되는 순간 표면화된다.

## 수정
`http.server.ThreadingHTTPServer` (py3.7+) 한 줄 교체. 연결마다 스레드라
빈 소켓이 몇 개 매달려도 무해.

## 교훈
- LAN 서빙 목적의 파이썬 dev 서버는 처음부터 ThreadingHTTPServer. 단일 스레드
  TCPServer 는 "여러 클라이언트"가 생기는 순간 시한폭탄.
- "타임아웃 = 방화벽" 반사 금지. **TCP 계층(Test-NetConnection)과 HTTP 계층(curl)을
  분리 측정**하면 방화벽(TCP 부터 막힘)과 앱 기아(TCP 통과·HTTP 무응답)가 한 번에 갈린다.
