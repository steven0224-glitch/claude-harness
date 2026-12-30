# 브라우저 패널 클릭 좌표 = CSS px × devicePixelRatio

**증상** (2026-09-18, liquid-glass 프로토타입): JS 로 `getBoundingClientRect()` 중심(212,729) 을 구해 `computer left_click` 에 그대로 넣었더니 버튼 반응 없음. 코드 버그로 오인해 두 턴 낭비.

**원인**: `mcp__Claude_Browser__computer` 의 좌표계는 스크린샷 "coordinate frame"(디바이스 픽셀). 패널이 dpr 1.5 → 프레임 635×1346 이지만 `innerWidth` 는 423. CSS px 좌표는 1/1.5 지점을 찍는다.

**대처**:
- 클릭 전 `devicePixelRatio` 한 번 읽고 `Math.round(cssX * dpr)`.
- 또는 `find`/`read_page` 의 `ref` 로 클릭 — 좌표 변환 불필요.
- 패널 폭이 턴마다 바뀌므로(747→635→481→420) 이전 턴 좌표 재사용 금지, 스크린샷 프레임을 매번 확인.
- `zoom` 의 region crop 은 이 패널에서 미지원(전체 스크린샷 반환) — 세부 확인은 `scale` 없이 전체 캡처.
