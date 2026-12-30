# SwiftUI: 빈 ForEach·LazyVStack 높이 0 행의 .task 는 실행되지 않는다

## 문제
Achird Researcher 2.33 iOS 시뮬레이터에서 보관 원문의 '표시' 탭이 통째로 빈 화면. 빌드·136+5+19 테스트·독립 코드 검수 6회 모두 통과한 뒤였다. 코드만 읽으면 데이터 로딩 `.task` 가 분명히 있어서 비자명했다.

## 접근
1. 실제 앱을 시뮬레이터에서 띄우고(앱 컨테이너 안 시험 자료만) 증상 재현.
2. 번역 탭은 정상 → 보관 연결 자체는 문제 아님으로 범위 축소.
3. 계측 빌드: 각 뷰에 task 실행 횟수·loaded 상태를 Text 로 찍음 → PaperNotes `task=0, loaded=false`, PaperGuide 는 스택에 보이는 내용이 있을 때만 task 실행.
4. 원인 둘:
   - `.task` 를 `ForEach` 에 붙임 → 데이터가 비면 ForEach 가 뷰를 만들지 않아 task 도 없음(로딩 전이라 항상 빈 상태 → 영원히 로딩 안 됨).
   - `LazyVStack` 안 내용 없는 높이 0 행(Color.clear 등)은 생성되지 않아 그 task 미실행.
5. 수정: task 를 항상 존재하는 컨테이너(VStack)에 붙이고, 짧은 패널은 LazyVStack → VStack.

## 함께 찾은 것
iOS `PDFView.setCurrentSelection(_:animate:)` 으로 코드에서 넣은 선택은 화면에 그려지지 않음(쪽 이동은 됨). `selection.color = .systemYellow.withAlphaComponent(0.5)` + `pdfView.highlightedSelections = [selection]` 로 표시.

## 안 간 길
- 코드 읽기만으로 판정 — 검수 6회가 이미 그렇게 통과시켰다. 화면 결함은 실행 없이 안 잡힌다.
- Mac 디버그 빌드 실행 — 실사용자 데이터 경로를 건드릴 위험, 시뮬레이터 앱 컨테이너로 대체.

## 재사용 룰
데이터를 불러오는 `.task`/`.onAppear` 는 데이터가 비어도 항상 존재하는 뷰에 붙인다. SwiftUI 화면 변경은 빌드·테스트 통과와 별개로 시뮬레이터에서 실제로 눌러 본다.
통하지 않는 조건: 긴 목록이라 Lazy 가 필요하면 VStack 대신 task 를 Lazy 컨테이너 바깥으로 옮긴다.

## 검증
수정 스크래치 빌드(시뮬레이터 iPhone 17)에서 표시 탭 내용·핵심 문장/번역/발췌 이동의 노란 표시·일반 PDF 표시 탭 확인. 기록: `~/Documents/Codex/2026-12-16/gpt/work/merge235/STATE.md` 끝 줄, 수정 `merge235/PaperViews.swift`·`merge235/fix34.py`.
