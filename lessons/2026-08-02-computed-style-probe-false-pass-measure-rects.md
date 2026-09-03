# computed style 프로브는 false-pass 를 만든다 — 레이아웃 검증은 실폭(rect)으로

2026-08-02 · ustrade PC 대시보드(dashboard/pc.html) W7 검증 중

## 문제
Browser pane 이 화면에 안 떠 있어(사용자 부재) 스크린샷이 전부 타임아웃 → JS 프로브만으로 신규 페이지 레이아웃을 검증했다. `getComputedStyle(stat).gridColumn` 이 1100px에서 "span 6", 1920px에서 "span 3" 을 정확히 반환해 "12컬럼 반응형 정상"으로 판정했는데, 실제로는 grid 조상(`.content`)의 직계 자식이 block `<section>` 이라 span 이 전부 무시되고 **모든 카드가 107px 1트랙에 압착**돼 있었다. 별도 opus 디자인 크리틱이 소스에서 구조를 지적한 뒤 `getBoundingClientRect().width` 를 재보고서야 드러남(section 107px, card 107px — 1920 뷰포트).

## 왜 비자명했나
`getComputedStyle` 의 `grid-column` 은 **선언의 computed value** 를 돌려줄 뿐, 부모가 grid 인지·그 선언이 레이아웃에 실제 효력이 있는지를 말하지 않는다. 미디어쿼리 전환까지 정확히 관측되므로 "동작 중" 이라는 확신을 강화한다. 겹침 검사(firstCardX=238)도 통과했다 — X 좌표만 재고 폭을 안 쟀기 때문.

## 접근 (재사용 경로)
1. 스크린샷 불가 판정(2회 실패) 즉시 JS 프로브로 전환 — 여기까지는 기존 lesson(2026-07-12-browser-pane-screenshot-timeout-js-probe) 대로.
2. 프로브 항목에 **선언값이 아니라 기하 결과**를 넣는다: 컨테이너·대표 카드·최대 스팬 요소의 `getBoundingClientRect().width` 를 뷰포트별 기대 최소폭(예: span3 ≥340px, g8 ≥1000px)과 비교.
3. 부모-자식 관계 검증: 효력을 가지려면 `grid-template-columns` 를 가진 요소의 **직계 자식**이어야 함 — `section.page` 같은 중간 래퍼가 끼면 span 은 조용히 죽는다.
4. 작성자≠검수자: 구현 에이전트의 "브라우저 렌더 확인" 주장도 같은 블라인드(팬 비표시)에서 나온 것이었다. 소스 기반 크리틱(별도 컨텍스트)이 구조 결함을 잡았다.

## 안 간 길
- 팬이 뜰 때까지 검증 보류 — 사용자 부재 자율 세션이라 무기한 블록. 기각.
- computed display/스팬 값 추가 수집으로 보강 — 같은 종류의 관측을 늘려봐야 같은 false-pass. 기각.

## 재사용 룰
**레이아웃 검증의 합격 기준은 선언(computed value)이 아니라 기하(rect 폭·높이)로 적는다.** 스크린샷이 없는 검증에서 "computed 가 스펙과 일치" 는 증거가 아니다 — 픽셀 결과가 증거다. (통하지 않는 조건: transform 스케일이 걸린 요소는 rect 도 왜곡 — 그땐 offsetWidth 병용.)

부수 발견: 숨은 팬에선 CSS transition 도 동결된다(모달 opacity 0 고정, rAF 정지) — opacity 로 열림/닫힘을 판정하지 말고 pointer-events·클래스 토글로 판정할 것. `loading="lazy"` 이미지도 영영 안 뜬다(naturalWidth 0) — 파일 존재는 fetch status 로 별도 확인.

## 검증
- 결함 실측: section/card 107px (1920) → 수정(grid 를 `.page.active` 로 이관) 후 stat 368px·g8 1021px·12트랙·gap24, 1100 에서 gap16·span6·410px — 전부 rect 재측정으로 합격 확인.
- 관련: 2026-07-12-browser-pane-screenshot-timeout-js-probe.md
