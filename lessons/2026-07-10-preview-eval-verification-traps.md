# preview_eval로 UI 동작 검증 시 함정 2개

2026-07-10, 자동매매 대시보드 바텀시트 velocity-projection 검증 중 발견.

## 1. 첫 eval이 엉뚱한 문서/로드 상태에서 실행될 수 있다

`preview_start` 직후 바로 `preview_eval`로 테스트 스위트를 돌리면, 페이지가 아직
안정되기 전 상태(시드 탭·로드 중 문서)에 걸릴 수 있다. 증상: DOM 노드는 존재하는데
기하가 붕괴(시트 offsetHeight 459 대신 38 = padding만), CSS 미적용처럼 보임 —
테스트가 "통과/실패"를 **그럴듯하게 뱉어서** 코드 버그로 오진하기 쉽다.

**규칙: 테스트 스위트 전에 프로브 eval 1회** — `location.href`, 새 코드 마커
(`typeof 새전역`, `fn.length`), 대표 기하(offsetHeight) 확인 후 본 테스트 실행.
프로브와 본 테스트가 같은 eval 컨텍스트면 결과 신뢰 가능.

## 2. Chrome: display:none 서브트리에서 getComputedStyle().transform === "none"

비활성 탭(`.page{display:none}`) 안의 요소에 CSS transform 룰이 걸려 있어도
computed transform이 `none`으로 나온다(레이아웃 박스 없음 → resolved value 불가).
거짓 FAIL 원인. **렌더되는 위치에 테스트 노드를 append해서 측정**하면 정확:
`matrix(1,0,0,1,22,0)` 정상 판독.

보너스: `transition: transform`이 걸린 요소는 클래스 제거 직후 판독하면 t=0 값
(이전 값)이 나온다 — 버그가 아니라 transition 동작 증거. 판독은 transition 시간
경과 후 or 즉시값임을 인지하고 해석.
