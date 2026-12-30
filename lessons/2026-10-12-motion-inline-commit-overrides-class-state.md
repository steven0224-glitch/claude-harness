# Motion(JS)으로 애니메이트한 속성은 끝값이 인라인으로 남는다 — CSS 클래스가 정하는 휴지 상태를 덮는다

2026-10-12 achird-local `cycleStatus` 의 상태 칩 교체 애니메이션을 넣다가 발견.

## 함정

Motion 11(`window.Motion.animate`)은 애니메이션이 끝나면 마지막 키프레임 값을 요소 `style` 에 커밋한다.
그 속성의 평소 값을 CSS 클래스가 정하고 있으면(예: `.status-chip.none { opacity: 0 }` → 호버 때만 보임),
`opacity: [0, 1]` 로 한 번 애니메이트한 칩은 인라인 `opacity: 1` 이 남아 **영구히 보이게** 된다.

"끝나면 지운다" 타이머(`setTimeout(() => el.style.opacity = "", 170)`)도 믿을 수 없다.
숨김 탭·과부하에서는 애니메이션이 타이머보다 늦게 끝나고, 끝나는 순간 커밋이 지운 값을 되살린다.
브라우저 팬이 숨김 상태(`document.visibilityState === "hidden"`)일 때 실측했다: 닫힘 타이머가 `opacity=""` 로 지운 뒤에도 `"0"` 이 다시 남았다.

## 대응

1. **휴지 값이 클래스 상태에 따라 달라지는 속성은 JS 로 애니메이트하지 않는다.** 칩은 `transform`·`filter` 만 움직이고 `opacity` 는 CSS 에 맡겼다. 늦게 커밋돼 남아도 `translateY(0)`·`blur(0px)` 는 무해하다.
2. 매번 열 때 시작값을 명시적으로 다시 쓰는 요소(스크림·다이얼로그·팔레트)는 남은 인라인 값이 무해하다. 표시/숨김은 타이머로 확정해 오버레이가 갇히지 않게 하고, 재오픈 경합은 시퀀스 번호(`scrim._seq`)로 막는다.
3. 검증할 때 끝 상태는 computed 가 아니라 `el.style.<prop>` 로 본다. 숨김 팬에서는 애니메이션 시계가 얼어 computed 가 시작값에 머문다([[2026-08-06-hidden-pane-frozen-animation-clock-verification]]).

## 관련

- [[2026-10-12-green-check-can-lie-six-ways]] — 1번(모양이 아니라 내용) 사례
