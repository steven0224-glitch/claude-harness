# iOS SwiftUI: 검색 닫은 뒤 List 행 탭이 push 안 됨 (List 행 애니메이션 + .searchable)

## 문제
Achird Researcher 2.38, iPhone 17 시뮬레이터(iOS 27). TabView → NavigationStack → List + `.searchable` + `navigationDestination(item:)`.
검색 중 결과가 한 번이라도 바뀐 뒤 검색을 닫으면 행 탭이 아무 반응 없음. 탭 전환하면 복구.
비자명했던 점: `paperRoute` 는 nil→id 로 바뀌고 destination 클로저도 평가됨(디버그 print 로 확인). SwiftUI 쪽은 정상처럼 보였다.

## 접근
1. 재현 조건을 좁힘: 0편 결과만이 아니라 6→5편에서도 재현. 200ms 디바운스 전에 닫으면 정상. 검색 중 행 탭은 정상. → "검색 활성 중 List 내용 변경 이력"이 조건.
2. `xcrun simctl launch --console-pty` 로 앱 콘솔을 받아 UIKit 경고 확인:
   `setViewControllers:animated: called on <SwiftUI.UIKitNavigationController> while an existing animated transition or presentation is occurring; the navigation stack will not be updated.`
3. 가설: List diff 애니메이션이 검색 닫기 전환을 끝나지 않게 붙잡음 → iOS List 에 `.transaction { $0.disablesAnimations = true }` 임시 빌드 → 통과.
4. 두 번째 원인: 닫기 전환 중 즉시 누른 탭은 UIKit 이 거부하는데 SwiftUI 는 `item` 이 표시됐다고 믿어 이후 다른 행 탭도 무반응. 행 버튼에서 route 가 남아 있으면 nil 로 비우고 `Task { route = id }` → 다음 탭에서 열림.

## 안 간 길
- 빈 결과 화면(ContentUnavailableView) 교체 유지·overlay, VStack 대체, 닫기 전에 검색어 비우기: 셋 다 실패(빈 화면은 조건이 아니었음).
- Gemini 안: List→ScrollView+LazyVStack, UISearchController 대신 인라인 검색바, 닫힐 때 NavigationStack `.id` 갱신. 1줄 수정이 통과해 더 큰 UI 변경은 안 함.

## 재사용 룰
NavigationStack 이 "탭해도 안 움직임"이면 SwiftUI 상태보다 먼저 `--console-pty` 로 UIKit 전환 경고를 본다. 검색·시트 전환과 List 애니메이션이 겹치면 목록 애니메이션부터 끈다.
통하지 않는 조건: 경고 없이 route 자체가 안 바뀌는 경우(바인딩 문제).

## 검증
store 변형 시뮬레이터: T35·qqzzxx 검색→닫기→1초 뒤 탭 열림, 즉시 탭 거부 후 두 번째 탭 열림. merge235/fix38.py, STATE.md 2.38 줄.
관련: 2026-12-18-swiftui-task-on-empty-foreach-lazystack.md
