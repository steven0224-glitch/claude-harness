# Claude Code mod 테스트 키트 함정 4개 + 버전 따라 안 그려지는 prop (wip-board 제작 중)

## 증상
`claude plugin test` 가 mod 결함이 아닌 이유로 연달아 실패. validate 는 처음부터 통과.

## 원인과 대응
1. **스텁 훅 인자는 `($, e)`** — `on('fs.read', (e) => …)` 로 쓰면 `e` 자리에 `$` 가 들어와 경로가 undefined → mod 의 try/catch 가 삼키고 `ui.log` 만 남긴다. 항상 `(_, e) =>`.
2. **테스트엔 세션 기본 동작이 없다** — mod 가 `next(e)` 로 내려보내는 이벤트마다 아래를 답해야 한다: `on('session.start', () => ({ cwd }))`(빈 객체는 `returned no { cwd }`), `mock.store(on)`, `mock.clock(on)`(`clock.every`), `mock.env(on, {HOME})`, `ui.log`, `command.register`.
3. **`$.ui.mount` 는 `props` 필수** — 렌더 지점 prop 전체를 줘야 한다. AbovePrompt: `{ hasSurvey, isWorking, maxRows, bodyColumns, scroll:{offset,bodyRows}, view:{} }`, Pane 은 `{ title, isFocused, bodyColumns, placement, scroll, view }` + `requestId`.
4. **밴드에서 `await next(e)` 로 남의 내용을 보존하는 mod** 는 테스트에 아래 단계가 필요: `on('ui.render', ($, e) => $.ui.resolve(e).Box({ children: [] }))`. `null` 은 `not a tree element` 로 거부.

## 버전 함정
- `Text weight` / `size` / `mono` / gap 단계명('md')은 **v2.1.299+** 전용. 그 미만 엔진은 트리 전체를 거부하고 자체 그리기로 대체 → 패널이 "아무것도 안 됨"처럼 보인다. 데스크탑 앱 번들(2.1.299)과 터미널 CLI(brew, 2.1.292)가 다를 수 있으니 하위호환 prop(`bold`) 사용.
- brew 설치본은 `claude update` 가 안 된다. `claude-code` cask 는 데스크탑 번들보다 뒤처짐(10-19: 2.1.292 vs 2.1.299) → `claude-code@latest` cask 로 전환(10-19 적용, 2.1.303). 이후 `brew upgrade --cask claude-code@latest`.

## 만든 것
`claude-shared/mods/wip-board` + 폴더 마켓플레이스 `chan-mods`(`claude-shared/mods/.claude-plugin/marketplace.json`). 폴더 마켓플레이스는 설치 사본이 아니라 폴더를 직접 읽음(`Read from:`) → 수정 후 `/reload-plugins` 만.
