# Windows 무창 자동시작 런처 — pythonw·배치 인코딩 함정 (2026-07-10)

대시보드 서버 "재시작해줘" 한 건이 근본수정 2건으로 번진 사가. Startup 자동시작이 애초에 깨져 있었음.

## 함정 1: pythonw + uvicorn = 무음 즉사 (exit 1)

pythonw(GUI 서브시스템)는 `sys.stdout`/`sys.stderr`가 **None**. `print()`는 no-op으로 넘어가지만
**uvicorn 로깅 설정이 None 스트림에서 예외** → 프로세스 exit 1, 아무 흔적 없음.

**처방**: 서버 엔트리에 null-guard —
```python
if sys.stdout is None or sys.stderr is None:
    _f = open(os.path.join(HERE, "pythonw.log"), "a", buffering=1, encoding="utf-8", errors="replace")
    if sys.stdout is None: sys.stdout = _f
    if sys.stderr is None: sys.stderr = _f
```
devnull 말고 로그 파일 — 무음사가 문제였는데 devnull로 또 무음 만들지 말 것.

## 함정 2: 한글 경로 든 .cmd 배치 = 콘솔 코드페이지 복불복

`cd /d "C:\Users\<desktop-user>\..."` 든 배치가 파일 인코딩(UTF-8/CP949) × 콘솔 CP 조합에 따라
cd 줄이 깨져 "지정된 경로를 찾을 수 없습니다" → 대상 스크립트 못 찾고 무음 종료.
`chcp 65001` 삽입, CP949 재저장, `chcp 949 & call` 전부 시도했지만 **에이전트 샌드박스 콘솔에선
동일 바이트가 런마다 다르게 파싱**됨. 이 환경에서 .cmd 인코딩 디버깅은 시간 낭비.

**처방**: 배치를 버리고 **VBS(UTF-16 LE BOM) + wscript** — wscript는 파일을 직접 파싱해서
콘솔 코드페이지가 아예 개입 안 함. 샌드박스에서 통과하면 로그온에서도 동일 동작 보장.
```vbs
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "C:\한글\경로"
sh.Run """C:\...\pythonw.exe"" server.py", 0, False
```
memory-bank 팝업 사가(hooks/memory-bank-sync-invisible.vbs)와 같은 결론 — Windows 무창
자동실행의 정답은 VBS 런처, 단 그 아래서 도는 파이썬이 pythonw면 함정 1 가드 필수.

## 함정 3: 검증 방법

- 무음사 디버깅 1순위: `python.exe`(콘솔) + `-RedirectStandardError`로 같은 명령 재실행 → 진짜 traceback.
  콘솔에선 살고 pythonw에서만 죽으면 → 함정 1.
- `Start-Process -PassThru` 후 `$proc.HasExited`/`ExitCode`로 즉사 여부 판별 (포트만 보면 원인 못 가름).
- 생성기 스크립트(install_*.ps1)가 있으면 **산출물만 고치지 말고 생성기도 같이** — 재실행 시 회귀.
