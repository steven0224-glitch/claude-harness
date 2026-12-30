# pdf.js 렌더가 숨겨진 탭에서 무한 대기 — rAF 스케줄링 함정

## 문제

Claude Code 브라우저 팬(in-app browser)에서 pdf.js 4.8.69로 페이지를 렌더하자
`page.render().promise`가 에러 없이 영원히 pending. 같은 문서에서 `getDocument`,
`getPage`, `getTextContent`는 전부 정상 — 렌더만 죽는다. 콘솔 에러 0,
unhandledrejection 0이라 비자명했다. 같은 세션에서 `computer(screenshot)`도
30초 타임아웃을 반복한 것이 결정적 단서였다.

## 접근

1. 앱 코드에서 재현 격리: 콘솔에서 pdf.js를 직접 import해 단계별 프로브
   (`module → doc → page → render`) — render에서 멈춤 확정.
2. 옵션 매트릭스(`disableFontFace`, `isOffscreenCanvasSupported`) 전부 TIMEOUT →
   폰트/오프스크린 아님.
3. `document.visibilityState` 확인 → `"hidden"`. rAF 카운터 1초에 0~1회.
4. pdf.js는 display 인텐트 렌더를 requestAnimationFrame으로 청크 스케줄링 →
   숨김 탭에서 rAF가 사실상 정지 → 렌더 영구 대기.
5. `intent: "print"`는 setTimeout 경로라 rAF 불필요 → 53ms에 완료, 픽셀 정상.

## 안 간 길

- **worker 버전 불일치 의심**: main/worker 둘 다 4.8.69로 사전 검증돼 있어 제외.
- **CSP/서빙(MIME) 의심**: getTextContent가 이미 동작 → 전송 계층 아님.
- **항상 print 인텐트로 고정**: 가시 탭에서는 display가 표준 경로(반응성·주석 처리)라
  버리지 않고, `document.hidden ? "print" : "display"` 분기로만 사용.

## 재사용 룰

**"브라우저 팬에서 promise가 에러 없이 안 끝나면 먼저 `document.visibilityState`를
찍어라 — rAF 의존 라이브러리(pdf.js render, 애니메이션 대기, IntersectionObserver
콜백)는 숨김 탭에서 조용히 멈춘다."** 스크린샷 도구까지 같이 타임아웃이면 팬이
hidden 상태라는 방증. 단, 실사용(가시 탭)에는 없는 문제이므로 프로덕션 버그로
오진하지 말 것.

같은 이유로 숨김 탭에선 스크롤 이벤트·IntersectionObserver 기반 지연 렌더도 안
돈다 — E2E 자동화는 `window.__debug` 핸들로 렌더 함수를 직접 호출하는 편이 낫다.

## 검증

- 프로브 결과: baseline/disableFontFace/noOffscreen 전부 TIMEOUT 6s,
  `intent:'print'` 53ms OK + getImageData 픽셀 확인 (moonlight-local 세션).
- 수정 반영: `moonlight-local/static/app.js` renderPage —
  `intent: document.hidden ? "print" : "display"` → 15페이지 문서 렌더 정상,
  텍스트 레이어 스팬 303개.
