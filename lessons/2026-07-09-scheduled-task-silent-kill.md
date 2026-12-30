# Task Scheduler 태스크의 침묵사(silent death) — ExecutionTimeLimit + 대화형 프롬프트

## 문제

update-skills 격주 자동 업데이트가 "자꾸 말썽" — 최근 스케줄 실행 3회(5/11, 6/22 10:53, 7/6)가
전부 로그에 `done:` 라인 없이 중단. 비자명했던 이유: 스크립트 자체는 수동 실행하면 매번 성공했고,
로그에는 에러 한 줄 없이 그냥 끊겨 있었음. 실패가 스크립트가 아니라 **스케줄러 설정**에 있었다.

## 접근

1. `Get-ScheduledTaskInfo` → `LastTaskResult = 267014` (0x41306 = SCHED_S_TASK_TERMINATED, 강제종료).
2. `(Get-ScheduledTask).Settings` → `ExecutionTimeLimit = PT10M`.
3. 로그에서 정상 런 소요시간 추이 추출: 328s → 446s → 529s (스킬 늘수록 증가). 10분 제한과 71초 차.
4. 7/6 로그: 시작 23:43, 마지막 출력 23:45(marketplace 단계) 후 무출력 → git 작업 중 hang 후 10분 시점 kill.
5. hang 원인은 memory-bank 과거 결정과 교차확인: OneDrive 파일 락 → git-for-windows
   "Unlink of file ... Should I try again? (y/n)" 무한 프롬프트. 스케줄 태스크엔 응답자가 없다.

## 안 간 길

- **스크립트 로직 디버깅부터 시작** — 안 함. 수동 실행은 성공한다는 사실이 스크립트 무죄를 먼저 시사.
  스케줄 실행에만 있는 차이(콘솔 부재, 시간 제한)를 먼저 봤다.
- **git 명령마다 timeout 래퍼 추가** — 버림. 프롬프트를 env로 끄면 hang 벡터 자체가 사라져서 과잉.
- **OneDrive 일시정지 자동화** — 버림. 락 자체는 못 없애도, 락 때문에 뜨는 프롬프트에 자동 'no' 응답이면
  git이 재시도 없이 진행/실패하고 다음 런에서 회복. 더 작은 개입.

## 결정 근거

수정 2개가 각각 독립 원인 하나씩 담당:
- `update_skills.ps1` 상단에 `GIT_TERMINAL_PROMPT=0`, `GCM_INTERACTIVE=Never`, `GIT_ASK_YESNO=false`
  — 스크립트에 넣으면 수동/스케줄 실행 모두 커버 (태스크 action에 넣으면 수동 실행은 무방비).
- 태스크 `ExecutionTimeLimit` PT10M → PT1H. `$t.Settings.ExecutionTimeLimit = 'PT1H'; $t | Set-ScheduledTask`
  방식으로 기존 설정(StartWhenAvailable 등) 보존 — `New-ScheduledTaskSettingsSet`은 나머지를 디폴트로 리셋함.

## 재사용 룰

스케줄 태스크가 "로그에 에러 없이" 죽으면: 스크립트 말고 `LastTaskResult` + `ExecutionTimeLimit`부터.
267014 = 시간제한/수동 종료. 그리고 무인 컨텍스트에서 도는 git엔 항상 프롬프트 3종 env를 꺼둘 것.
(통하지 않는 조건: LastTaskResult가 0 아닌 다른 에러코드면 스크립트 자체 실패 — 이 룰 밖.)

## 검증

수정 후 실제 스케줄 태스크를 `Start-ScheduledTask`로 end-to-end 실행:
`LastTaskResult 0`, `done: total=17, updated=7, failed=0, elapsed=912.6s` (update_skills.log 2026-07-09 16:45).
이번 런이 15.2분 — 옛 10분 제한이면 이번에도 죽었을 것. 제한 상향 필요성 실증.
