# 도구 타임아웃 kill(143)이 pwsh 자식 트리를 못 죽인다 — 재실행하면 이중 배포 위험

2026-08-02 · ustrade pc.html 배포 중

## 증상
deploy_push.ps1 을 PowerShell 도구 포그라운드(timeout 600000)로 실행 → 10분에 exit 143으로 "죽음"(테스트 게이트 중간까지만 출력). 재실행을 백그라운드로 걸었더니 게이트 ALL PASS 후 "[2/4] 변경도 미push 커밋도 없음". git log 확인 결과 **1차(죽었다던) 런이 커밋+push+VM autopull까지 완주해 있었다** (f0f010a, VM HEAD 일치).

## 원인 구조
도구의 타임아웃 kill 이 직계 프로세스만 끊고, pwsh-redirect 훅이 띄운 pwsh(-EncodedCommand) 자식 체인은 detach 상태로 계속 실행. 도구 결과(exit 143 + 잘린 출력)는 "중단"처럼 보이지만 실제 작업은 배경에서 진행 중이었다.

## 재사용 룰
- **긴 배포/파이프라인 스크립트가 도구 타임아웃으로 "죽으면", 재실행 전에 반드시 완료 흔적부터 확인** (git log·status·산출물). exit 143 + 출력 절단 ≠ 작업 중단.
- 이번에 무사했던 이유는 deploy_push.ps1 자체의 멱등 설계(스테이징 없음+ahead 없음 → no-op 종료). 멱등 아닌 스크립트였다면 이중 커밋/이중 주문이었다.
- 10분 넘을 가능성이 있는 명령은 처음부터 `run_in_background` 로 — 포그라운드 timeout 은 상한 600000ms.
- 관련: [[2026-07-31-bash-exit-status-lives-in-envelope-shape]], [[2026-08-02-computed-style-probe-false-pass-measure-rects]]
