# .bat 줄끝이 LF-only면 cmd가 각 줄 앞글자를 먹는다

## 문제

achird-local run.bat 실행 시 `'tlocal'...`, `'/d'...`, `'M'...`, `'t'...`, `'not'...` 류
오류 연쇄. 비자명했던 점: 파일 내용 자체는 문법상 완전 정상이었고, 깨진 토큰이
한글 mojibake가 아니라 **정상 ASCII 키워드의 꼬리 조각**이었다
(`setlocal`→'tlocal', `cd /d`→'/d', `REM`→'M', `set`→'t', `if not`→'not').

## 접근

1. 토큰 조각 역산 — 각 오류 토큰을 원본 줄과 대조하면 "줄 시작에서 1~3바이트
   소실" 패턴. mojibake(다른 글자로 변형)가 아니라 **소실**이면 인코딩 변환이
   아니라 파서 오프셋 드리프트를 의심.
2. 바이트 실측 — `[IO.File]::ReadAllBytes`로 BOM(first3)·CRLF/bareLF 카운트·
   비ASCII 오프셋 한 번에 확인. 결과: BOM 없음, **CRLF=0 bareLF=36** → 확정.
3. cmd.exe는 배치 줄경계를 CRLF 가정으로 seek하므로 LF-only면 줄마다 오프셋이
   어긋나 앞글자를 먹는다. `set`이 죽으니 `%VENV%`가 빈 값 → `python -m venv ""`가
   **CWD에 venv 생성**(OneDrive 프로젝트 루트 오염) → pip는 `\Scripts\python.exe`
   (드라이브 루트)를 찾다 "지정된 경로를 찾을 수 없습니다" — 후속 증상 전부 파생물.

## 안 간 길

- 스크립트 로직 수정(경로 인용, 변수명 변경 등) — 증상 대증요법. 파일 내용은 무결했다.
- BOM/CP949 가설 우선 적용 — 실측에서 BOM 없음이 나와 기각. [[2026-07-21-batch-file-korean-encoding]]의
  한글 축과는 **별개 축**이고, 그 lesson의 "ASCII로 재작성" 처방만으로는 이번 건을 못 막는다.

## 재사용 룰

**.bat 오류 토큰이 정상 키워드의 꼬리 조각이면 내용 보지 말고 바이트를 봐라 —
LF-only(CRLF=0)가 범인.** 에이전트 Write 도구는 LF로 쓰므로 **Write로 만든
.bat/.cmd는 CRLF 변환 패스가 필수** (ASCII 순수성과 CRLF, 두 축 모두 만족해야 안전).

## 검증

- 3개 .bat 모두 CRLF 변환+ASCII 기록 후 실측 `CRLF=36/16/16, bareLF=0, nonASCII=0`.
- run.bat 실행 → 깨진 토큰 0, 자가치유 pip 브랜치 정상 실행, uvicorn HTTP 200
  (127.0.0.1:8766, venv python 소유 확인). 루트 잔해(Scripts/Lib/Include/pyvenv.cfg) 삭제 완료.
  (achird-local, 2026-07-30)
