# MAX_PATH 261자가 PS 5.1 삭제 스크립트를 중단시켜 "보안 삭제"를 조용히 미완으로 남긴다

**발견**: 2026-07-20, OneDrive 재설계 §5(고아 `.claude` 삭제로 클라우드 자격증명 제거) 실행 중.

## 증상

`onedrive-redesign-joint-finish.ps1` 이 `Remove-Item -Recurse -Force` 한 줄에서 실패.
에러 경로에 `cli-tool\components\agents\business-marketing\` 가 **3번 반복**돼 junction 루프처럼 보였다.

## 진짜 원인 — 링크 루프 아님, 260자 벽

실측 결과 3단계 전부 **실디렉토리**였다(davila7 템플릿 리포에 자기복제 사본이 실제로 들어있음).
실패 경로 길이 **261자** — 260 벽을 딱 1자 초과. `LongPathsEnabled` 레지스트리는 **0**.
결정적으로 사용자가 실행한 셸이 **Windows PowerShell 5.1** 이었다(내가 "pwsh"라고만 써서 생긴 혼선).

**pwsh 7 은 .NET Core 의 긴 경로 처리 덕에 `LongPathsEnabled` 와 무관하게 260자 제한이 없다.**
동일 스크립트를 `pwsh -NoProfile -File ...` 로 재실행하니 그대로 완주.

## 더 위험한 부분 — 부분 실패가 보안 목적을 침묵으로 무효화

스크립트가 `$ErrorActionPreference = 'Stop'` 이라 첫 에러에서 중단.
`Remove-Item -Recurse` 는 알파벳순으로 지우므로 `skill-sources` 앞까지만 삭제되고
**`.credentials.json` 을 포함한 루트 파일들과 `.claude.json` 이 살아남았다.**
즉 스크립트의 존재 이유(자격증명 클라우드 제거)가 정확히 미달성인데, 출력은 그냥 에러 한 줄.

## 다음부터 이렇게

1. **사용자에게 줄 명령은 셸을 고정해서 준다.** `pwsh -NoProfile -File '<경로>'` 형태로 —
   "pwsh 에서 실행하세요"라고 쓰면 사용자는 열려 있는 5.1 창에 붙여넣는다.
   (PowerShell **tool** 은 hook 이 pwsh 7 로 자동 리다이렉트하므로 내 도구 호출은 이 함정에 안 걸린다.
   사용자 손으로 도는 명령만 걸린다 — 그래서 더 놓치기 쉽다.)
2. **보안 목적 삭제는 종료코드 말고 "부재"로 재검증한다.** `Test-Path` 로 대상이 정말 사라졌는지 확인.
   `-Recurse` 삭제는 부분 성공이 기본 실패 모드다.
3. 경로 반복이 보이면 junction 부터 의심하지 말 것 — `(Get-Item $p).LinkType` 과 `$path.Length` 를
   같이 재면 1회 호출로 갈린다. 260 근처면 링크가 아니라 길이 문제.

관련: [[2026-07-20-rollback-anchor-in-claude-slot]] · [[2026-07-08-onedrive-claude-config-sharing]] ·
런북 `claude-shared/plans/onedrive-shared-redesign.md` §5
