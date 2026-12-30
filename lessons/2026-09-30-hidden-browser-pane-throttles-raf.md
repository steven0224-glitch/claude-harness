# 앱 내장 브라우저 창이 숨겨지면 requestAnimationFrame 이 1초 1회로 느려지거나 멈춘다 (2026-09-30, Claude 데스크탑 Browser pane)

증상: 스크롤 → 300~500ms 뒤 값 확인하는 테스트가 "한 단계 늦은 값"(직전 섹션 이름)을 반복해서 돌려줌. 코드 버그처럼 보이지만 아니다.
원인: pane 이 화면에 안 보이거나 좁으면 프레임이 스로틀 — rAF 간격 실측 1017ms. 완전히 숨겨지면(`tabs_context` 가 "The Browser pane is currently hidden", `document.visibilityState === "hidden"`) rAF·scroll 이벤트 전달이 아예 멈춘다. 스크린샷도 빈 화면.
확인법: `ts=[]; requestAnimationFrame` 10회 체인으로 간격 측정. 1초대면 스로틀.
조치: rAF·scroll 에 의존하는 동작 테스트는 (a) 대기를 1.1초 이상으로, 또는 (b) Playwright 헤드리스(스로틀 없음)로, 또는 (c) 로직만 확인할 땐 `window.requestAnimationFrame = f => setTimeout(f, 0)` 로 바꿔 끼우고 `dispatchEvent(new Event('scroll'|'resize'))` 를 직접 쏜다. 실제 사용자 브라우저(보이는 창, 60fps)에서는 문제 아님 — 실코드를 고치지 말 것.
덧: 이 pane 은 `file://` 로컬 파일을 못 연다(승인 거부로 처리됨) → 임시 `python3 -m http.server` 를 `.claude/launch.json` 에 넣어 preview_start 하고, 끝나면 설정 항목을 지운다.
