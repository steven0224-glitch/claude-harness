# "unknown error" 팝업 — 원인은 세 관문에서 죽는다

## 문제

achird-local 에서 모든 AI 기능이 `AI 호출 실패: unknown error` 로 실패. 메시지에 정보가
0이라 진단을 시작할 지점이 없었다. 서버 재시작으로 증상은 사라졌지만 **원인을 못 남기는
구조**가 진짜 결함이었다.

## 접근 — 원인이 죽는 관문 세 개를 각각 막는다

1. **서브프로세스 경계**: `claude -p` 는 오류를 stdout 으로 내는 경우가 있다. 코드가
   `p.stderr` 만 읽고 `or 'unknown error'` 로 폴백하면 CLI 가 말한 것이 통째로 사라진다.
   → `stderr or stdout` 폴백 + 둘 다 비면 `종료코드 N`.
2. **프레임워크 경계**: FastAPI/Starlette 에서 처리되지 않은 예외는 **본문 없는 500** 이다.
   클라이언트는 파싱할 detail 이 없어 "HTTP 500" 만 띄운다.
   → `@app.exception_handler(Exception)` 로 `{"detail": "서버 오류: <Type>: <msg>"}` + 콘솔 traceback.
   422(RequestValidationError)는 detail 이 **배열**이라 그대로 넘기면 화면에 `[object Object]`.
3. **fetch 래퍼**: `r.json()` 을 먼저 부르면 스트림이 소진돼 비 JSON 본문을 재독할 수 없다.
   → `r.text()` **한 번만** 읽고 그 문자열을 JSON 파싱 시도. detail 없음/네트워크 실패/
   빈 statusText(HTTP/2) 분기까지 다 덮어야 빈 `Error` 가 안 생긴다.

## 안 간 길

- 원인을 못 찾은 채 재시도·리트라이 추가 — 증상 은폐. 실패를 **말하게** 만드는 것이 먼저.
- 새 에러 다이얼로그 컴포넌트 도입 — 기존 토스트에 `white-space: pre-wrap` + `max-width` +
  선택 허용 3선언으로 충분했다. 긴 오류는 타이머를 걸지 않고 클릭으로 닫는다.
- 토스트 상한을 없애는 것 — 실패 루프가 화면을 덮는다. 대신 **같은 문구는 다시 쌓지 않기**
  (첫 오류가 원인이라 그것을 남긴다).

## 재사용 룰

**에러 문자열에 `or 'unknown'` 류 폴백을 쓰는 순간 그 자리는 진단 불가 지점이 된다.**
폴백을 쓰지 말고, 원인이 될 수 있는 소스를 전부(stderr·stdout·종료코드·응답 본문·예외 타입)
합쳐 넣어라. 프레임워크의 기본 에러 응답은 본문이 없다고 가정하고 전역 핸들러를 먼저 깐다.

## 검증

- 라이브 서버 실측: 400 `알 수 없는 action: 'bogus'` · 404 `논문이 없습니다` ·
  422 `요청 형식 오류: days — Input should be a valid integer…` ·
  500 `서버 오류: JSONDecodeError: Expecting value: line 1 column 1 (char 0)`
- 서버를 끈 뒤 논문 열기 → 토스트 192자, `role=alert`, `pre-wrap`, `max-width 672px`,
  선택 가능, 5.2초 후에도 생존(긴 오류는 타이머 없음), 같은 실패 3회 → 토스트 1개.
- `py_compile` 통과 · `run_tests.py` 208/208 OK · `node --check` OK ·
  정상 AI 경로 회귀 4초 정상 응답.
  (achird-local, 2026-07-30 / [[2026-07-30-hidden-attr-loses-to-display-flex]])
