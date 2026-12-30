# iOS 홈 화면 웹앱: 키보드·상태 표시줄은 데스크톱 모바일 에뮬레이션에서 안 보인다

**문제**: 영어 회화 앱의 대화 화면에서 글 입력칸을 누르면 제목과 상대 질문이 화면 위로 사라졌다. Playwright 390px 검사 171장은 모두 정상이었고, 시뮬레이터(iOS 26/27)에 홈 화면 앱으로 설치해야 드러났다.

**원인**
- iOS 는 키보드가 떠도 `100dvh` 를 줄이지 않고 화면 전체를 위로 민다. `interactive-widget=resizes-content` 는 안드로이드만 듣는다.
- `focus()` 는 누른 순간(같은 이벤트 안)에 불러야 키보드가 올라온다. 상태를 바꾼 뒤 effect 에서 부르면 안 올라온다 → `flushSync` 로 칸을 그린 뒤 바로 `focus()`.
- 보내는 동안 입력칸을 `disabled` 로 바꾸면 키보드가 내려간다.
- iOS 26/27 은 화면 맨 위 글자를 흐리게 만든다. 맨 위에 닿는 `position: fixed` 실제 요소(높이 10px 초과, 불투명 배경)가 있으면 멈춘다.
- 그 띠는 `z-index: -1` 로 내용 뒤에 둬도 흐림을 막는다. 앞에 두면 `status-bar-style: default` 인 앱에서는 웹 화면이 상태 표시줄 아래부터 시작하므로(안전 영역 0) 띠 12px 이 머리글 제목 윗부분("플"의 윗획)을 가린다. 제목이 잘려 보이면 줄 높이보다 겹친 고정 요소를 먼저 의심한다.
- 상태 표시줄 색은 그 요소에서 뽑아 가지만 시점이 일정하지 않다(시트를 연 직후는 그대로, 입력칸을 누른 뒤에야 바뀜). 시트에 맞춰 색을 바꾸면 띠만 생긴다 → 바꾸지 않는다.

**해법**: `visualViewport` 의 resize·scroll 에서 `vv.height` 를 `--app-h` 로 넘겨 틀 높이로 쓰고 `scrollTo(0,0)`. 코드 `~/dev/english-speaking-coach/src/client/lib/keyboard.ts`.

**재사용 룰**: 아래쪽에 입력칸이 붙은 웹앱은 홈 화면에 설치한 상태로 키보드를 올린 캡처를 먼저 본다. 도구는 `mobile-agent-testers` 스킬.
안 통하는 조건: 문서처럼 스크롤되는 페이지는 iOS 기본 동작으로 충분하다.

**같은 작업에서 나온 CSS 함정**: `text-wrap: pretty|balance` 는 축약형이라 `.truncate` 의 `white-space: nowrap` 을 덮는다. 전역 규칙은 `text-wrap-style` 로 쓴다.
또 `word-break: keep-all` 은 사파리에서 둥근 따옴표가 든 영어 낱말(we’ll)을 따옴표 자리에서 가른다. 영어 글에 `lang="en"` 을 붙이고 `:lang(en){word-break:normal}` 로 푼다.

**검증**: SE 375×667 과 17 402×874 시뮬레이터에서 대화·코브 퀴즈·일기·도움 시트 입력칸 확인. 실기 미확인.
관련: `2026-12-21-pwa-service-worker-caches-vite-dev-modules-blank-react.md`
