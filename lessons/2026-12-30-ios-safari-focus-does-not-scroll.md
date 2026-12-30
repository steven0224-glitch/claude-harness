# 아이폰 Safari 는 focus() 로 화면을 옮기지 않는다

- 증상: 저장 안내 상자에 `focus()` 를 줘도 아이폰 17e 시뮬레이터 Safari 에서 상자가 화면 위쪽 밖(-182px)에 남았다. Chromium 은 옮겨 줘서 데스크톱·모바일 에뮬레이션 시험으로는 안 보인다.
- 해결: `focus()` 뒤에 `scrollIntoView({block: "nearest"})`. 터치 화면에서 폼을 열 때 첫 칸(date/month)에 focus 하면 날짜 창이 양식을 가리므로 제목(h2, tabindex -1)에 둔다.
- 확인 방법: 시뮬레이터 도구의 text 입력은 웹 입력 칸에 안 들어간다. 로컬 서버가 시험 스크립트를 페이지에 끼워 넣고 결과를 POST 로 돌려받으면 실제 iOS Safari 에서 흐름 전체를 자동으로 돌릴 수 있다.
