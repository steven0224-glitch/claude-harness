# Task Scheduler "매시간 무한 반복" — TimeSpan.MaxValue 는 XML 검증에서 죽는다

## 문제

UsPaperWatch(매시간 deadman) 등록 실패 — `Register-ScheduledTask` 가
"작업 XML에 형식이 잘못되었거나 범위를 벗어난 값... Duration:P99999999DT23H59M59S".
비자명했던 점: `-RepetitionDuration ([TimeSpan]::MaxValue)` 는 인터넷에 흔한 "무한 반복" 레시피인데,
PowerShell 은 이걸 군말 없이 받고 XML 직렬화 시점(P99999999DT...)에야 스케줄러 스키마가 거부한다.
에러가 트리거 파라미터가 아니라 XML 검증 층에서 나와 원인 문구가 멀다.

## 접근

1. 에러 문구의 `P99999999DT23H59M59S` → TimeSpan.MaxValue 의 ISO8601 직렬화임을 인지 — 범위 초과 확정.
2. "무한"을 버리고 등가 구성으로 치환: **Daily 트리거(00:30) + Repetition(interval 1h, duration 23h59m)**
   — 하루 단위로 반복 블록이 리셋되며 사실상 24/7 매시간.
3. `New-ScheduledTaskTrigger -Daily` 는 -RepetitionInterval 파라미터가 없다 → `-Once -RepetitionInterval 1h
   -RepetitionDuration 23h59m` 템플릿 트리거를 하나 만들어 `.Repetition` 객체만 Daily 트리거에 복사.

## 안 간 길

- schtasks.exe /XML 직접 작성 — 버림. PS 객체 조합으로 충분하고, XML 수기는 인코딩·스키마 실수 벡터.
- `[TimeSpan]::MaxValue` 대신 큰 유한값(P365D 등) — 버림. 스키마 상한이 문서화가 불투명해 또 다른 경계 도박.
  Daily+23h59m 은 스케줄러 UI가 스스로 만드는 표준 형태라 영구 안전.

## 재사용 룰

"매시간 영원히" 태스크 = **Daily 트리거 + 반복 1h × 23h59m**. `-RepetitionDuration` 에
TimeSpan.MaxValue 금지 — 등록 시점 XML 검증에서 죽는다. Daily 계열 트리거에 반복을 붙일 땐
템플릿 -Once 트리거에서 `.Repetition` 을 복사.

## 검증

UsPaperWatch 등록 성공(07-11) + `Start-ScheduledTask` 경유 E2E 실행으로 status json 갱신 실측.
같은 밤 등록한 UsPaperLive(Weekly 평일 06:10, 반복 없음)는 이 함정과 무관하게 정상.
관련: 2026-07-09-scheduled-task-silent-kill.md (등록 후 침묵사 진단 — 별개 층의 함정).
