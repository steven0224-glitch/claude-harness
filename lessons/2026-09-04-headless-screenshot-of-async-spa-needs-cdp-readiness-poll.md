# headless `--screenshot`은 비동기 SPA(pdf.js 등)를 로딩 중 상태로 찍는다 — CDP 준비 폴링으로 대체

**문제.** Achird 리더 뷰(`/#paper=<id>`, pdf.js가 워커로 비동기 렌더)를 Edge/Chrome `--headless=new --screenshot=… --virtual-time-budget=N`으로 찍으면 N을 15/30/45초로 올려도, `Start-Process -Wait`로 블로킹해도, 항상 "논문 여는 중" 상태가 찍혔다. 홈(정적)은 정상. 원인 = virtual-time-budget은 pdf.js `getDocument`/워커 파이프라인의 실제 대기와 무관하게 캡처 시점을 결정한다.

**접근.** 브라우저를 `--remote-debugging-port`로 띄우고 stdlib `socket`으로 웹소켓 핸드셰이크·프레이밍을 직접 구현한 CDP 클라이언트(`claude-shared/scripts/cdp_shot.py`, 137줄, 의존성 0): `Page.navigate` → 준비 조건 JS(`document.querySelector('#pages canvas').width > 0`)를 실시간으로 0.5초 폴링 → 참이면 `Page.captureScreenshot`. 사용:
```
python cdp_shot.py "http://127.0.0.1:8766/#paper=9b5e0e5b" out.png "document.querySelector('#pages canvas')?.width > 0" 30
```
검증 = PIL 고유색 수(홈 32,727 · 리더 2,940/6,573, 단색 아님) + 눈으로 확인.

**안 간 길.** playwright(미설치, 새 의존성) · Browser pane 스크린샷(파일로 저장 안 됨) · `--run-all-compositor-stages-before-draw`(효과 없음).

**함정 2개.** ① `#fragment` URL을 `/json/new?<url>`에 넣으면 `#` 뒤가 잘린다 — 빈 탭을 열고 `Page.navigate`의 JSON 값으로 넘길 것. ② `--user-data-dir`를 임시 프로필로 분리해야 실행 중인 브라우저와 충돌하지 않는다.

**재사용 규칙.** 캡처 대상이 fetch/워커/canvas 렌더를 기다리는 SPA면 `--screenshot` 대신 이 스크립트. 준비 조건은 "그 화면에서만 참이 되는 DOM 술어"로 쓴다(제목 텍스트 존재·canvas 폭>0 등).
