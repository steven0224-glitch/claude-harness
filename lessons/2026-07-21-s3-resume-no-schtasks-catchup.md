# Windows 절전 기반 무인 스케줄의 이중 함정 — RTC 웨이크 불발 + 복귀 캐치업 부재

날짜: 2026-07-21 · 맥락: 자동매매 paper A1(무인 스케줄 실증) 재판정 1일차 결번 포렌식

## 증상
평일 06:10 스케줄 태스크(UsPaperLive, WakeToRun=True)가 07-20(월) 결번.
PC는 07-18 23:59 ~ 07-20 21:45 총 46시간 S3 절전 — 06:10 웨이크 타이머가 안 울렸고,
21:45 수동 복귀 후에도 캐치업이 발화하지 않았다(LastRunTime 07-17 고정).

## 확정된 사실 (실측)
1. **S3 복귀(resume)는 StartWhenAvailable 캐치업을 발화시키지 않는다.**
   부팅(boot)은 발화시킨다 — 같은 머신에서 부팅 캐치업 2회 실증(07-13·07-17) vs
   복귀 캐치업 0회(07-20). "StartWhenAvailable 있으니 놓쳐도 곧 돈다"는 가정은
   부팅 시나리오에서만 참.
2. **RTC 웨이크는 조건 전부 충족에도 불발할 수 있다.**
   powercfg 정책 AC=허용, 태스크 WakeToRun=True, HIBERNATEIDLE=0(S4 자동전환 없음,
   순수 S3), powercfg /a 에서 S3 지원 — 그런데도 46h 절전 중 웨이크 0회.
   Hyper-V 가동 머신(하이브리드 절전이 "하이퍼바이저 미지원"으로 뜨는 환경)이라
   가상화 간섭 의심, 원인 미확정.
3. **"지원 확인"과 "동작 검증"은 다르다.** 기존 확인은 powercfg 능력 조회였고
   end-to-end 웨이크 테스트는 한 번도 한 적이 없었다.

## 규칙
- 무인 스케줄의 생존을 절전 웨이크에 걸려면, **실제 웨이크 성공 1회(통제 테스트:
  2분 뒤 웨이크 타이머 → 절전 → 자동 기상 관찰)** 를 먼저 실증할 것. 능력 조회는 증거가 아니다.
- 통제 테스트는 사람이 깨어 있는 대낮에 할 것 — 실패 시 PC가 잠든 채로 멈춘다.
- 절전 대안: 자동절전이 꺼진 머신(STANDBYIDLE=0)이면 "그냥 안 재우기"가 설정 변경
  0으로 가장 견고. 세션에서 임시로 막을 땐 SetThreadExecutionState(0x80000003)
  백그라운드 유지(프로세스 종료 = 자동 해제, 영구 설정 무변경).

## 진단 재료 (재사용)
- 절전 구간·웨이크 원인: System 로그 Power-Troubleshooter Id 1 원문(진입/해제 시각 포함),
  Kernel-Power 42/107, Kernel-General 12/13.
- 정책: `powercfg /q <scheme> SUB_SLEEP` 의 STANDBYIDLE/HYBRIDSLEEP/HIBERNATEIDLE/RTCWAKE.
- `powercfg /waketimers` 는 관리자 필요 — 일반 세션에선 못 본다.
