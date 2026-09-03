# Defender "Trojan:Win32/PowhidSubExec" = pwsh -EncodedCommand + `-WindowStyle Hidden` 오탐 (2026-07-22)

## 증상
Windows Defender가 **심각 Trojan:Win32/PowhidSubExec.B** 반복 탐지. `Get-MpThreatDetection`의 Resources에서
`-EncodedCommand` base64를 디코드하면 → 내 로컬앱 런처(예: moonlight `app.py --no-browser` 기동 + `127.0.0.1` 폴링).
경로·통신 전부 로컬, 다운로드·지속화·자격증명 0 = **멀웨어 아님**.

## 원인
이름 = **Pow**erShell + **hid**den + **Sub**process **Exec**. 두 재료가 겹칠 때 발화:
1. pwsh-redirect 훅이 모든 PowerShell 툴콜을 `pwsh -EncodedCommand`로 감쌈(불가피·의도된 인프라, CLAUDE.md §4).
2. 그 안에서 `Start-Process … -WindowStyle Hidden`으로 자식(python) 스폰.
= 인코딩+숨김+하위프로세스 = 드로퍼 행위 시그니처. 행동엔진이 페이로드 내용 무시하고 "형태"만으로 심각 판정.

## 실증 (2026-07-22)
`-WindowStyle Hidden` 제거 → `start "title" /min run.bat`(최소화=가시)로 교체하니, 인코딩 pwsh 래퍼가 남아도
재기동 후 **신규 탐지 0**. "hid"(숨김창)가 트리거의 핵심 판별자.

## 다음부터
- detached 로컬앱 기동 = `start "title" /min <run.bat>` 배치. **`-WindowStyle Hidden` 금지.** 대화형은 그냥 run.bat.
- VM/SYSTEM 예약작업: 세션0라 창 자체가 없어 숨김이 무의미하지만 `powershell -WindowStyle Hidden -Command "…python…"`
  액션은 같은 heuristic 위험. 처방 다름 → **태스크 액션을 python.exe 직접 Execute**(powershell 래퍼 제거) 또는 cmd 래퍼.
  대상: ustrade-dashboard/paper/intraday/autopull (VM `C:\ustrade` 전용, 이 PC엔 미설치 — 확인함).
- 관련: 2026-07-10-windows-invisible-autostart-launcher / 2026-07-08-windows-detached-spawn-console (그쪽은 "창 숨기기" 목적 VBS
  style0 — 이 lesson은 그 숨김이 Defender에 걸린다는 반대편. VBS Shell.Run style0은 pwsh 아님 → 회피 가능성 있으나 미검증).
