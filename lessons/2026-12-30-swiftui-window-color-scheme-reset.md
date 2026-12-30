# SwiftUI 창의 라이트/다크를 앱에서 바꿀 때 "자동"으로 못 돌아온다

- **증상**: 웹 화면의 테마 버튼으로 창 전체를 바꾸게 했더니 다크로는 가는데 라이트·자동으로는 안 돌아온다. 제목 줄만 밝고 본문은 다크로 남는다.
- **원인**: (1) `NSWindow.appearance` 를 직접 바꾸면 SwiftUI 가 관리하는 색 모드와 어긋난다. (2) `.preferredColorScheme(nil)` 은 macOS 27 에서 앞서 정한 모드를 되돌리지 않는다.
- **해법**: `.preferredColorScheme(테마 ?? 시스템)` 하나만 쓰고, 시스템 값은 `NSApp.publisher(for:\.effectiveAppearance)` 로 받아 항상 명시해서 넘긴다. nil 을 넘기지 않는다.
- **안 간 길**: `viewDidMoveToWindow` 로 창 appearance 재적용 — 다크에서 못 빠져나온다.
- **검증**: `matchMedia('(prefers-color-scheme: dark)')` 가 바뀔 때까지 걸린 시간을 페이지 안에서 확인(고치기 전 8초 초과, 고친 뒤 65~85ms). 시스템 모드 전환은 `NSApp.appearance` 로 흉내 냈다.
- **재사용 룰**: 같은 창의 색 모드는 한 경로로만 정한다. 화면 캡처 한 장이 아니라 라이트→다크→자동을 한 바퀴 돌려 본다.
