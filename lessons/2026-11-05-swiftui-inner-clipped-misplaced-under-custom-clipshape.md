# SwiftUI 바깥 `.clipShape(커스텀 Shape)` 안의 `.clipped()` 는 애니메이션 중 잘림 사각형이 조상 원점으로 어긋날 수 있다

2026-11-05, achird notch Task 4b (`Sources/AchirdNotch/Notch/ExpandedPagerView.swift`).

## 증상
노치 루트를 `.clipShape(NotchMorphShape)`(animatableData 를 가진 커스텀 Shape)로 바꾼 뒤, 페이지 띠(`HStack.offset(x:)` + `.clipped()`)를 스프링으로 넘기면 나가는 카드가 노치 밖(패널 가장자리까지)에 그려지고 아래가 평평하게 잘렸다. 정지 스크린샷에는 안 보이고, 녹화 프레임에서만 6프레임 연속 보였다. 에러 없음.

## 원인 (실측 범위)
잘림 사각형이 페이저 자기 좌표가 아니라 패널(루트) 원점 기준으로 놓였다. 어긋난 양 (31, 40) pt 가 정확히 페이저의 패널 안 위치(양옆 여유 31, 위 패딩 40)였다. blur·scaleEffect·reveal 모디파이어를 하나씩 빼도 그대로였고, `.clipped()` 를 빼자 사라졌다. Task 4(기본 `UnevenRoundedRectangle` 로 자르던 때)에는 없었다.

## 재사용 룰
- 바깥에서 이미 모양으로 자르면 안쪽 `.clipped()` 는 빼고 바깥 클립 하나에 맡긴다.
- 움직이는 SwiftUI 전환은 정지 캡처로 검증하지 않는다. `screencapture -v` → `ffmpeg -fps_mode passthrough` → 프레임마다 "있어선 안 될 영역의 색" 픽셀 수를 세어 0 인지 본다.
- 의심 모디파이어를 빼며 좁히기 전에, 어긋난 양이 어느 조상의 원점과 같은지부터 재면 범인이 빨리 나온다.
