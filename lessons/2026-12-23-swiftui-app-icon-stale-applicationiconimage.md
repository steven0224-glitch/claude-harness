# SwiftUI 안의 앱 아이콘이 다크 전환을 못 따라온다 (macOS 27)

- **증상**: `Image(nsImage: NSApplication.shared.applicationIconImage)` 가 앱을 켜 둔 채 라이트/다크가 바뀌면(아이콘 스타일 자동) 옛 그림에 멈춘다. 앱을 다시 열면 맞다.
- **원인**: 그 속성의 그림 내용은 바뀌지만 SwiftUI 는 다시 그리지 않는다. `@Environment(\.colorScheme)` 만 더해도 라이트로 돌아올 때 다크 그림이 남았다.
- **해결**: `NSWorkspace.shared.icon(forFile: Bundle.main.bundlePath)`(부를 때마다 새 객체) + `.id(colorScheme)`. 샌드박스에서도 됨.
- **안 간 길**: `didBecomeActive` 때 다시 읽기 — 스타일 값만 바꾼 경우 실행 중 프로세스에는 새 그림이 오지 않아 효과 없음(`defaults write` 로 바꾼 경우만 시험).
- **재는 법**: 화면이 잠겨 캡처가 안 되면 Debug 앱에 `DYLD_INSERT_LIBRARIES` 로 `cacheDisplayInRect` 관찰기를 넣고 `CFFIXED_USER_HOME` 으로 데이터 폴더를 분리한다. 다크 전환은 `osascript … set dark mode to true/false`.
