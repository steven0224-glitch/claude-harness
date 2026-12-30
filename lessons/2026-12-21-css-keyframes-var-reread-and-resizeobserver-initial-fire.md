# CSS 키프레임 안의 var() 는 애니메이션 도중 다시 읽힌다 · ResizeObserver 는 observe 직후 한 번 불린다

**문제**: 영어 회화 PWA(React 19)에 전환을 넣었는데 (1) 탭 화면 진입의 "탭 방향 8px 슬라이드"가 페이드만 남고 사라졌고, (2) 분할 컨트롤 알약이 미끄러지지 않고 바로 붙었다. 코드상 값은 맞게 계산됐고 정적 스크린샷으로는 둘 다 정상처럼 보였다.

**원인**
1. 방향을 `const dir = sign(tabIndex - prevRef.current)` 로 렌더마다 계산하고 effect 에서 prevRef 를 갱신했다. 탭 전환 직후 데이터 로딩으로 부모가 한 번 더 렌더되자 dir 이 0 이 됐고, inline `--page-from-x` 가 0 으로 바뀌었다. `@keyframes { from { transform: translateX(var(--page-from-x)) } }` 의 var() 는 시작 때 고정되지 않고 매 프레임 다시 계산되므로 진행 중인 슬라이드가 사라졌다.
2. 알약 위치를 잡는 useLayoutEffect 안에서 매번 `new ResizeObserver(() => place(false)).observe(el)` 를 했다. ResizeObserver 는 observe 직후 콜백을 한 번 부르므로, 값이 바뀔 때마다 "전환 없이 붙이기"가 즉시 실행돼 transition 을 덮었다.

**해결**
1. 방향을 "탭이 바뀌는 렌더에서 한 번" state 로 정해 고정(`if (entry.page !== route.page) setEntry({page, dir})` — 렌더 중 파생 state 패턴).
2. ResizeObserver 는 `[]` 의존 effect 에서 한 번만 등록하고, 최신 place 함수는 ref 로 넘김.

**재사용 룰**: 애니메이션이 읽는 CSS 사용자 속성은 애니메이션이 끝날 때까지 바뀌지 않게 state 로 고정한다. ResizeObserver 를 값 변화 effect 안에서 새로 만들지 않는다.
**안 통하는 조건**: var() 를 transition 대상 속성의 값으로 직접 쓰는 경우는 값 변경 자체가 새 transition 을 시작하므로 증상이 다르다.

**검증**: `impeccable motion-capture` 헤드리스 프레임 — 수정 전 래퍼 box x 가 180 고정, 수정 후 188→181.9→180.3→180. 알약은 수정 후 x 200→379→460→…→500 단조 감속. 앱 내장 브라우저는 창이 숨겨지면 애니메이션 시간이 멈춰 측정이 틀렸다(관련: `2026-11-04-css-animation-translate-overrides-centering-and-static-shots-hide-it.md`).
