# Windows .bat에 한글 쓰면 CP949 파싱으로 명령이 깨진다

## 문제

한글 주석·echo 메시지가 든 run.bat(UTF-8 저장)을 더블클릭하자
`'v媛'은(는) 내부 또는 외부 명령...` 류 오류가 연쇄 발생. cmd.exe는 배치 파일을
**콘솔 코드페이지(한국어 Windows=CP949)로 파싱**하므로 UTF-8 한글 바이트가
깨진 명령 조각으로 실행됐다. 파일 안의 `chcp 65001`은 출력 인코딩만 바꿀 뿐
파서에 소급 적용되지 않아 소용없다.

## 접근 / 결정 근거

- 수정: 배치를 **순수 ASCII로 재작성** (비ASCII 바이트 0 실측) — 어떤 코드페이지에서도
  동일 파싱. 한글 안내가 필요하면 배치가 아니라 그 안에서 부르는 python/pwsh 쪽에서 출력.
- CP949로 저장하는 대안도 있으나(한국어 Windows 한정 동작) 인코딩 의존이 남아 기각.
- 중단된 이전 실행이 남긴 반쪽 venv 대비 자가 복구 추가:
  `python -c "import fastapi, uvicorn, multipart" || pip install ...`.

## 검증 함정 (부수 교훈)

배치 수정 후 cmd로 실행 테스트할 때 두 번 헛발질:
1. Git Bash에서 `cd 한글경로 && cmd //c run.bat` — bash→cmd 경계에서 한글 cwd가
   깨져 파일을 못 찾음.
2. pwsh `Push-Location`/`Set-Location`은 **PS 내부 경로만** 바꾸고 프로세스 cwd는
   그대로다 — 자식 cmd.exe는 옛 cwd에서 떠서 "not recognized". 자식 프로세스에
   cwd를 물려주려면 `[Environment]::CurrentDirectory = ...`를 직접 설정하거나
   절대경로 인자로 호출할 것.

## 재사용 룰

**"더블클릭용 .bat/.cmd에는 ASCII만 넣는다. 한글 UX가 필요하면 배치는 런처로만
쓰고 메시지는 내부 프로그램이 출력한다."** 예외: 파일을 CP949로 저장하고 해당
로케일 전용임을 감수할 때만.

## 검증

- `ReadAllBytes` 비ASCII 카운트 0 확인 후, cmd.exe로 실제 실행 → 서버 HTTP 200 +
  /api/papers 정상 응답 (moonlight-local, 2026-07-21).
