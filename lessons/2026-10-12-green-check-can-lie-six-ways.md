# 초록불 검사도 거짓말한다 — 검사가 아무것도 증명하지 못하는 6가지

출처: openrig(mvschwarz/openrig @3001cc4) `skills/_canonical/process/verification-before-completion/SKILL.md` "When the check itself lies" 절.
superpowers 원본(이 하네스 v6.4.2 사본)에는 없는 내용이다(2026-10-12 grep 0건). 아래는 내 말로 옮긴 요약.

검사를 돌렸다는 사실만으로는 부족하다. 깨끗하게 끝난 검사가 아무것도 증명하지 못할 수 있다.

1. **모양·개수가 아니라 내용을 본다.** 줄 수가 1이면 성공이라고 읽기 쉽지만 `No matches found` 도 한 줄이다. 검사를 믿기 전에 실패했을 때 출력이 어떻게 생겼는지 먼저 떠올린다. 성공과 실패가 겉으로 같으면 그 검사는 증거가 아니다.
2. **돌려받은 값을 내가 넣은 값과 비교한다.** 그 값에 대한 설명과 비교하면 안 된다. "SET 완료" 같은 라벨은 원본이 그대로여도 찍힌다.
3. **검사하지 않은 축을 찾는다.** 한 축을 촘촘히 덮으면 전체를 덮은 것처럼 보인다. 내 테스트들이 모두 공유하는 전제(정상 설정, 기본 옵션, 해피 패스)가 곧 한 번도 검사하지 않은 축이다.
4. **문법 검사는 파싱 가능성만 증명한다.** `node --check`·lint 통과는 부팅·실행이 된다는 뜻이 아니다.
5. **멈춤(hang)은 아무것도 보고하지 않는다.** 마감이 있는 대기는 타이머와 경주시켜서 실패가 눈에 보이게 만든다.
6. **잘리는 출력으로 만든 전수 목록은 무효다.** 바꿀 대상을 셀 때 `head`·`cut`·pager 를 쓰지 말고 `grep -c`·`grep -o`·전체 줄로 센다. "N개를 찾았다(개수)"와 "N개를 봤다(표시)"는 다르다. 여러 줄 산문은 줄이 아니라 문단 단위로 감사한다. 목록을 만든 방법과 **다른 방법**으로 한 번 더 확인한다. 같은 방법으로 재확인하면 같은 사각지대가 재현된다. 빈 출력은 대상이 없다는 뜻이 아니다. 명령이 맞다는 것부터 따로 증명해야 한다.

## 이 하네스에서 이미 밟은 사례

- [[2026-07-28-pipe-tail-swallows-tool-output]] — 6번(잘리는 표시)
- [[2026-08-02-computed-style-probe-false-pass-measure-rects]] — 1번(모양만 보고 통과)
- [[2026-07-31-bash-exit-status-lives-in-envelope-shape]] — 1번
- [[2026-08-06-hidden-pane-frozen-animation-clock-verification]] — 1번(숨김 팬에서 얼어붙은 computed 값을 실제 동작으로 읽음)
- 2026-10-12 claudex-workbench — 6번: `git status --short --branch | head` 로 10줄만 보고 "static 파일은 변경 없음"이라고 말했는데, 11번째 줄 이후에 `static/app.js`·`style.css` 의 미커밋 변경이 있었다. 수정 대상 파일의 상태는 `git status --short -- <경로>` 로 그 경로만 본다.

## 적용

- verifier 는 판정 전에 이 6개를 기준 목록에 대 본다(`agents/verifier.md` 규칙 줄).
- fablize-gate 근거 줄을 쓸 때도 같다. "테스트 통과"는 그 테스트가 실패할 수 있었을 때만 근거가 된다.
