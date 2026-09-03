# 2-PC 사용자 프로필명이 다르다 — 크로스 PC 안내에 절대경로 박지 마라

2026-08-13. Obsidian 볼트를 데스크탑에 연결하며 겪음.

| PC | hostname | `$env:USERPROFILE` |
|---|---|---|
| 노트북 (LG Gram 16Z90S) | `DESKTOP-88ESLUA` | `C:/Users/<you>` |
| 데스크탑 | `DESKTOP-TSEG3ND` | `C:/Users/<you>` |

**hostname 으로 기종을 판별하지 마라.** 둘 다 `DESKTOP-*` 다 (윈도우 기본 작명). 실제 판별:

```powershell
(Get-CimInstance Win32_SystemEnclosure).ChassisTypes   # 10 = Notebook
(Get-CimInstance Win32_ComputerSystem).Model           # LGES 16Z90S-GA5IL
```

## 함정

스크립트 **내부**를 `$env:USERPROFILE` 로 짜 놓고도, 사용자에게 안내한 **실행 명령**에 `C:/Users/<you>\...` 를 박아서 반대편 PC 에서 즉시 실패했다:

```
The argument '...\_setup-new-pc.ps1' is not recognized as the name of a script file.
```

크로스 PC 로 건네는 명령줄에도 변수를 써라:

```powershell
pwsh -ExecutionPolicy Bypass -File "$env:USERPROFILE\OneDrive\문서\Claude_backup\obsidian\_setup-new-pc.ps1"
```

## 곁가지 — 정션은 OneDrive 로 안 넘어간다

reparse point 라 동기화에서 스킵된다. 볼트 본문은 넘어가지만 그 안의 정션은 PC 마다 재생성 필요. 관련: `2026-07-30-junction-layouts-need-synced-map-plus-rebuild.md`, `2026-07-27-synced-config-absolute-paths.md`.

재생성 스크립트는 **동기화되는 위치에** 두면 반대편에서 한 줄로 끝난다 (`<볼트>\_setup-new-pc.ps1`). 멱등 + 정션 자리에 실제 폴더가 있으면 STOP 하도록 짤 것 — OneDrive 가 사본을 만들어 둔 경우가 있다.
