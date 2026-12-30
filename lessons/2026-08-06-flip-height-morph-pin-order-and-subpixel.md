# FLIP 높이 모프 — transition을 핀 고정 전에 켜면 모프가 죽고, 정수 측정은 매번 0.5px 움찔을 만든다

2026-08-06 토플 앱 달력 월 전환에서 실측. 증상 2개가 같은 코드에서 나왔다:
"부드러움이 없다"(모프 무발화) + "아래 카드가 매번 움찔"(서브픽셀 점프).

**함정 1 — 핀이 보간되면 모프가 무발화**
`interpolate-size:allow-keywords` 환경에서 아래 순서는 조용히 실패한다:
```js
el.style.transition = 'height .4s';   // ← 너무 일찍
el.style.height = h0 + 'px';          // auto(=h1)→h0 이 "보간 시작"됨
el.offsetHeight;
el.style.height = h1 + 'px';          // 현재값(≈h1)→h1 — 사실상 무동작
```
transition이 켜진 상태에서의 핀 고정은 스냅이 아니라 **또 하나의 전환**이다.
결과: 시작값이 이미 목표값이라 모프가 안 보이고, 첫 프레임에 미세 요동만 남는다.

올바른 순서 — **핀은 반드시 transition:none 상태에서**:
```js
el.style.transition = 'none';
el.style.height = h0 + 'px';   // 스냅
el.offsetHeight;               // 커밋 (rAF 금지 — 숨김 탭 정지)
el.style.transition = 'height .4s var(--ease-out)';
el.style.height = h1 + 'px';   // 이제 진짜 h0→h1 보간
```
정리(finish)에서도 같은 규칙: inline height를 auto로 되돌릴 때 transition을 먼저 꺼야
마지막 스냅이 안 생긴다.

**함정 2 — offsetHeight 정수 반올림 = 매 전환 0.5px 점프**
`offsetHeight`는 정수다. 실제 높이가 920.53px면 핀 고정 순간 920으로 스냅 →
아래 형제들이 0.5px씩 움찔한다. 사용자는 이걸 정확히 지각한다("계속 움찔거린다").
측정과 고정 모두 `getBoundingClientRect().height`(소수점)로.

**부수 — 연타 경합**: 이전 전환의 cleanup(transitionend/타임아웃)이 새 전환의 inline
height를 지워 스냅을 만든다. 세대 카운터(`dataset.morphGen`)로 stale cleanup을 무시할 것.
같은 원리로, 문자 단위 롤 라벨은 diff 기준을 DOM이 아니라 **JS 상태**로 잡고 새 전환
시작 시 동기 finalize — DOM 기준 diff는 연타 시 글리프가 쌓인다.

**연관**: [[2026-08-06-spa-motion-retrofit-vt-hidden-and-height-auto-traps]] (같은 앱의 모션 함정 1편),
[[2026-08-06-hidden-pane-frozen-animation-clock-verification]] (이 코드를 검증할 때의 함정).
