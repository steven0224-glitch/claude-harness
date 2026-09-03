# ~/.claude는 junction — 실체는 OneDrive Claude_backup 폴더

증상: `C:/Users/<you>\.claude`와 `C:/Users/<you>\OneDrive\문서\Claude_backup\.claude` 중 어디를 고쳐야 라이브에 반영되는지 헷갈림.

원인: `~/.claude`가 OneDrive 쪽을 가리키는 junction(reparse point). 물리 파일은 OneDrive 폴더 하나뿐, 두 경로는 같은 파일.

다음부터:
- 어느 경로를 편집해도 동일하게 라이브 반영. "백업이라 안 먹힌다" 걱정 불필요.
- OneDrive 버전 기록이 공짜 히스토리 — 큰 수술 전 .bak 강박 불필요 (2026-07-07 CLAUDE.md 수술은 .bak-20260707-pre-fable5 남김).
- git repo 아님 (.git 없음). diff 추적 원하면 OneDrive 버전 기록 사용.
