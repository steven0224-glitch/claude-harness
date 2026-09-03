# OneDrive로 클로드 설정 공유 시 3대 함정 (2026-07-08 총점검 실측)

## 문제
`~/.claude`가 junction이고 실체가 OneDrive(`Claude_backup\.claude`)인 구조로 PC 2대가 설정을 공유 중이었다. 겉보기엔 "백업 폴더"라 무해해 보였지만 실측 결과: ① `.credentials.json`이 클라우드 업로드 확정(Files-On-Demand 플레이스홀더 속성) ② 타 PC명(`DESKTOP-88ESLUA`) 충돌 파일 3건, 그중 활성 세션로그 1건이 42초 간격 두 갈래로 실분기 ③ graphify 실행마다 ~330MB 재업로드.

## 접근
1. junction/LinkType 실측으로 어느 쪽이 실체인지 먼저 확정 (이름의 "backup"을 믿지 않음).
2. 전 트리(90,250파일)에서 `*conflict*`·`*-DESKTOP-*`·`*(1)*` 패턴 스캔 → 피해를 추정이 아닌 실증으로.
3. 항목별 3분류(공유 안전 / 절대 금지 / 판단) 후 구조 설계.

## 안 간 길
- **OneDrive 하위 폴더 업로드 제외**: 불가능 — OneDrive엔 업로드 제외 규칙이 없고, 선택적 동기화는 "클라우드 전용화"라 정반대. 제외 유일 수단 = 물리적으로 트리 밖 배치.
- **graphify 출력만 빼는 부분 완화**: graphify는 출력경로 플래그 없음(CWD 상대 하드코딩, `--obsidian-dir`만 존재) — fragile해서 기각.
- **하드링크 공유**: 기각 — 아래 실증.

## 결정 근거
- **하드링크는 OneDrive에서 조용히 분기한다**: 기존 `.claude.json` 하드링크가 이미 47KB↔34KB로 갈라져 있었음. OneDrive의 rename-on-sync가 inode를 끊기 때문. 공유 링크는 반드시 **path 기반**(디렉토리=junction, 파일=symlink)이어야 함.
- 최종 구조: 각 PC 로컬 실디렉토리 + 공유 가치 있는 정적 항목 19개만 개별 링크 → `OneDrive\claude-shared\`. 런북: `~/.claude/plans/onedrive-shared-redesign.md`.

## 재사용 룰
동기화 폴더(OneDrive/Drive/Dropbox) 안에 라이브 설정·자격증명·세션 상태를 두지 말 것 — 공유가 목적이면 "로컬 실체 + 정적 항목만 링크를 동기화 폴더로". 통하지 않는 조건: 단일 PC + 자격증명 없는 순수 정적 자료라면 통짜 동기화도 무해.

## 검증
- 토폴로지·충돌 스캔·플레이스홀더 속성: 총점검 리포트 `~/.claude/backups/audit-20260707/REPORT.md` §3
- 하드링크 분기 실증·3분류: `~/.claude/plans/onedrive-shared-redesign.md`

관련: 2026-07-07-claude-dir-junction.md
