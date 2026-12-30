# SPA에 모션을 후장착할 때 만나는 함정 2 — VT×hidden, height:auto×탭순서

2026-08-06 토플 앱 모션 개선에서 실측.

**1. View Transitions는 hidden 문서에서 reject 폭탄 + 비동기 판독 함정**
- `document.startViewTransition()` 을 숨은 문서(브라우저 팬 미표시·백그라운드 탭)에서 부르면
  `InvalidStateError: Transition was aborted` 가 **unhandled rejection** 으로 콘솔에 쌓인다.
- 콜백(DOM 갱신)은 비동기 태스크로 실행되므로, 호출 직후 동기적으로 DOM을 읽는 코드
  (테스트 프로브·러너)는 **이전 상태를 판독**한다 — "전환이 안 된다"는 오진 유발.
- 대응 3종 세트:
  ```js
  if (!document.startViewTransition || document.hidden ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }
  var t = document.startViewTransition(apply);
  t.ready.catch(function(){}); t.finished.catch(function(){});   // 연속 탭 abort도 정상 동작
  ```
- 동기 계약이 필요한 호출자(드릴 러너, `__probeAll` 류)가 있으면 **원본 함수는 동기로 남기고
  VT 래퍼를 UI 이벤트에만** 배선한다. confirm() 가드는 스냅샷 밖(래퍼 초입)에서 — 콜백 안에서 부르면
  다이얼로그가 화면을 얼린다.

**2. `display:none` → `height:0` 전환은 탭순서 회귀를 낳는다**
- 아코디언을 부드럽게 열려고 `display:none` 을 `height:0; overflow:clip` 으로 바꾸면
  (`:root{interpolate-size:allow-keywords}` + `transition:height` — Chrome 129+, 미지원 시 즉시 열림 폴백)
  닫힌 본문의 체크박스·링크가 **보이지 않는 채 Tab 으로 도달 가능**해진다. display:none이 공짜로 주던
  포커스 제외가 사라지는 것.
- 봉합: `visibility:hidden`(닫힘)/`visible`(열림)을 **transition 목록에 같이** 넣는다.
  visibility는 이산 보간이라 열릴 땐 즉시 보이고 닫힐 땐 애니메이션 끝까지 보인 뒤 숨는다 — 타이밍 공짜.
- border-box에서 `height:0`이어도 padding이 남아 뚫고 나온다 — padding도 0↔값으로 전환에 포함.

**연관**: [[2026-07-12-browser-pane-screenshot-timeout-js-probe]] (숨은 팬 rAF 정지 — setTimeout 샘플링),
[[2026-08-06-static-server-cache-masks-js-edits]] (같은 날 캐시 함정 — launch.json이 no-store 없는 맨
http.server를 쓰면 lesson의 항구대책이 무력화된다. 서버 스크립트에 --no-browser 플래그를 달아
launch.json도 같은 서버를 쓰게 통일).
