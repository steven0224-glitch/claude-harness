# 숨김 브라우저 팬에선 CSS 애니메이션 클록이 얼어붙는다 — 검증은 선언·커밋값으로

2026-08-06 토플 앱 모션 라운드 전체에서 실측. 숨김 Browser pane(스크린샷 불가 환경)에서
모션 코드를 검증할 때의 함정 묶음. rAF 정지(2026-07-12)·타이머 스로틀과는 별개의 축.

**1. transition/animation의 computed 값이 시작값에 영구 고정**
숨김 팬에서 전환은 "시작만 되고 진행되지 않는다". `getComputedStyle().width`를 아무리
늦게 읽어도 시작값(예: 0px)이다 — "채움 실패"로 오진하기 쉽다.
판별법: **inline 커밋값과 computed를 분리 판독**.
```js
{inline: el.style.width, computed: getComputedStyle(el).width}
// inline "9%" + computed "0px" → JS는 정상, 표시 클록만 정지. 실기기 정상.
// inline "0%"  → 진짜 버그.
```
검증 증거는 (a) transition/animation **선언**(computed transition 속성) (b) inline 목표값
커밋 (c) 클래스/DOM 상태 전이 — 세 가지로 구성한다. 보간 관찰은 포기.

**2. transitionend가 영원히 안 온다 → 타임아웃 폴백 경로만 실측된다**
transitionend 의존 정리 코드는 숨김 팬에서 실행이 안 되고, setTimeout 폴백(≥1s 클램프)이
대신 돈다. 폴백이 없으면 "숨김 팬에서만 안 지워지는" 유령 노드가 남는다 —
**모든 transitionend 정리에는 타임아웃 폴백을 짝으로** (이건 검증 편의이자 견고성).

**3. 합성 PointerEvent는 setPointerCapture를 NotFoundError로 터뜨린다**
`dispatchEvent(new PointerEvent(...))`의 가짜 pointerId는 활성 포인터가 아니라서
`setPointerCapture()`가 throw → 핸들러가 죽어 "스와이프 미동작"으로 오진.
앱 코드에 try/catch 가드(실기기에도 무해)를 넣으면 합성 테스트도 통과한다.
또한 합성 탭 테스트는 **pointerdown→pointerup→click 전체 시퀀스**로 — bare `.click()`은
드래그 억제 one-shot 플래그를 오발 소비해 "클릭 무반응" 오진을 만든다.

**4. read_console_messages 버퍼는 리로드를 넘어 잔존한다**
과거 프로브가 남긴 에러가 새 라운드에서 그대로 다시 보인다 — "가드를 넣었는데 또 터짐"
오판. 판별: 스택의 함수명·줄번호가 옛 스크립트 구조와 일치하는지, **개수가 늘었는지**를 본다.

**5. CSSOM 문자열 매칭은 오탐 — 라이브 요소 computed가 결정적**
`selectorText` 직렬화는 소스와 다르다(공백·따옴표·복합 셀렉터). 룰 존재 검증은
문자열 검색 대신 **일회용 요소를 만들어 클래스를 붙이고 computed로 판정**:
```js
var d=document.createElement('div'); d.className='timer'; document.body.appendChild(d);
getComputedStyle(d).transitionProperty; d.remove();
```

**연관**: [[2026-07-12-browser-pane-screenshot-timeout-js-probe]] (rAF·스크린샷),
[[2026-08-06-hidden-tab-timer-throttle-kills-long-combined-test-scripts]] (타이머 스로틀),
[[2026-08-06-flip-height-morph-pin-order-and-subpixel]] (검증 대상이던 모프 코드).
