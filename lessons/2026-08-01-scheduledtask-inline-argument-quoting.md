# 예약 태스크 액션은 인라인 명령 대신 .ps1 파일 — 그리고 장전 전 selftest

날짜: 2026-08-01 · 맥락: 자동매매 paper A4(대낮 통제 RTC 웨이크 테스트) 1차 시도 실패

## 증상
`Register-ScheduledTask` 로 장전한 원샷 태스크가 **정시에 발화**했는데
(`LastRunTime` = 예정 시각 정확 일치) `LastTaskResult=1`, 산출 마커 파일 미생성.

액션이 이 형태였다:

```powershell
$cmd = "...중첩 따옴표와 백틱 이스케이프가 섞인 한 줄..."
New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -Command `"$cmd`""
```

PowerShell 문자열 보간 → 태스크 XML 저장 → 태스크 스케줄러의 명령줄 재파싱까지
**따옴표가 3단계를 통과**한다. 어느 단계에서 깨졌는지는 사후에 알 수 없고,
태스크는 "발화는 했음"만 보고하므로 스케줄 층은 무죄처럼 보인다.

## 규칙
- 예약 태스크 액션은 **`.ps1` 파일로 분리해 `-File` 로 호출**한다.
  인라인 `-Command` 는 따옴표가 없는 자명한 한 줄일 때만.
- **장전 전에 액션을 단독 실행해 검증한다** — exit 0 **그리고** 산출물 실존까지.
  검증 후 산출물은 지워서 깨끗한 초기 상태로 장전.
- 판정은 태스크 결과 하나에 걸지 말 것. `LastTaskResult` · 산출 마커 · 이벤트 로그
  **3중으로** 볼 것. 셋이 갈리는 지점이 곧 고장 난 층이다.

## 왜 중요한가 (이 사례의 실제 손실)
A4 는 "절전 → 자동 기상" 을 관찰하는 테스트다. 액션이 깨진 채로 진짜 웨이크가
성공했다면 마커가 없어 **FAIL 로 오판**하고, 이미 검증된 RTC 웨이크 층을
다시 의심하며 시간을 태웠을 것이다. 1회성 물리 테스트는 재시도 비용이 크다
(사람이 PC 앞에 있어야 하고, 낮 시간이어야 하고, 창마다 10분씩 든다) —
**계측 장치를 먼저 검증하는 값이 여기서 가장 크다.**

## 재사용 재료
- 웨이크 판정 3종: 마커 파일(`FIRED_AT`) · `Get-ScheduledTaskInfo`
  (`LastRunTime`/`LastTaskResult`) · System 로그
  Power-Troubleshooter Id 1 의 "절전 모드 해제 원본" 필드.
  후자가 `타이머 - ... 'NT TASK\<태스크명>' 예약 작업` 이면 RTC 웨이크 확정.
- Windows 는 예정 시각보다 **수십 초 먼저** 기상시킨다(실측 27초). 시각 불일치를
  실패로 읽지 말 것.
- Git Bash(Claude Bash 도구)에서 schtasks 를 부를 때 2중 함정(같은 날 T0 세션 실측):
  ① MSYS 경로 변환이 `/create`·`/tn` 같은 플래그를 경로로 오변환 → `MSYS_NO_PATHCONV=1` 전치.
  ② 큰따옴표 문자열 안의 `$env:VAR` 는 bash 가 먼저 집어삼킴 → 작은따옴표로 감쌀 것.
- 관련: [[2026-07-21-s3-resume-no-schtasks-catchup]] (이 테스트를 하게 만든 원인 분석)
