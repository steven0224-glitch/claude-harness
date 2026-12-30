# 키 창이 아닌 NSPanel 의 NSHostingView 는 첫 클릭을 삼킨다 — 예전에 되던 건 패널이 실행 직후부터 키 창이었기 때문

2026-11-05, achird notch Task 4b (`NotchPanel.swift`, `NotchController.swift`).

## 증상
"접힌 채 키 창이면 키를 돌려준다" 관찰자(`didBecomeKeyNotification`)를 넣자, 펼친 뒤 페이지 점 첫 클릭이 안 먹었다(두 번째부터 됨). 관찰자를 빼면 다시 됐다. 그래서 관찰자 큐(.main→nil)를 의심했지만 무관했다.

## 원인
파일 추적 로그로 보니 `open` 으로 실행한 직후 패널이 idle 인데 키 창이 됐다. 예전 빌드는 그 키를 계속 쥐고 있어서 첫 클릭이 키 창 클릭이었다. 관찰자가 키를 돌려준 뒤에는 첫 클릭이 비키 창 클릭이 되고, NSHostingView 기본 `acceptsFirstMouse` 가 그 클릭을 SwiftUI 에 넘기지 않았다. 관찰자는 버그를 만든 게 아니라 원래 있던 동작을 드러냈다.

## 재사용 룰
- 비활성 패널(nonactivatingPanel)에 SwiftUI 버튼·탭이 있으면 `NSHostingView` 하위 클래스에서 `acceptsFirstMouse(for:) -> true`.
- "A 를 빼면 된다"는 이분 결과가 나오면 A 가 원인인지, A 가 다른 상태(키 창 여부 등)를 바꿨는지 한 번 더 본다. 추적은 앱 상태(키 창·상태 값)를 같이 찍는다.
- 맥 zsh 에는 `log` 내장 명령이 있어 `log show …` 가 조용히 다른 것을 실행한다(출력 없음 또는 "too many arguments"). 통합 로그는 `/usr/bin/log show` 로 부른다.
