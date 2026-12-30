# 롤백 앵커를 `.claude/` 자리에 두면 stale 설정이 조용히 로드된다

**발견**: 2026-07-20, 데스크 구조 작업 중 글로벌 CLAUDE.md 사본 2벌 diff 하다가.

## 증상

`Claude_backup\claude-shared\CLAUDE.md`(글로벌 실체, `~/.claude/CLAUDE.md` 심링크 대상)와
`Claude_backup\.claude\CLAUDE.md` 가 갈라져 있었다. 후자엔 §7(WIP)·§8(데스크) 24줄이 없음.
CLAUDE.md 뿐 아니라 **공유 디렉토리 13개 중 12개**가 얼어붙은 사본으로 중복 존재.
`rules\hard\README.md` 도 갈라져 있었음(글로벌엔 Telemetry 섹션 있음, 사본엔 없음).

## 진짜 원인 — stale 이 버그가 아니라 **위치**가 버그

`Claude_backup\.claude\` 는 프로젝트 설정도, 의도적 변종도 아니다.
2026-07-20 하이브리드 이관(`Migrate-Laptop-SharedRedesign.ps1`)에서 고아가 된
**이관 전 라이브 `~/.claude` 그 자체**이며, 스크립트 주석과 런북이 명시적으로
"삭제하지 않음(롤백 앵커)"이라 못박아 둔 것. 즉 **설계상 stale** 이 맞다.

문제는 이 앵커가 하필 `Claude_backup`(= primary working directory)의 `.claude\` 자리에
앉아 있다는 것. Claude Code 는 `<cwd>/.claude/CLAUDE.md` 와 `.claude/rules/**` 를
project instructions 로 읽으므로, 이 폴더에서 작업할 때마다
**7월 7일 스냅샷이 현행 글로벌과 나란히, 아무 경고 없이 로드된다.**

## 교훈 3개

1. **설정 사본이 갈라졌을 때 "동기화"가 기본 반사여선 안 된다.**
   왜 두 벌인지 먼저 확인. 여기선 동기화가 오답이었다 — 앵커는 얼려야 앵커고,
   현행화하면 롤백 지점으로서 무효가 되면서 중복 로드는 그대로 남는다.
   심링크 통합은 더 나쁨: 문서화된 롤백 명령이 "7월 7일 상태 복원"을 표방하면서
   실제로는 claude-shared 를 가리키는 설정을 띄우게 된다.

2. **`.claude/` 는 예약된 이름이다. 보관용 스냅샷을 이 이름으로 두지 말 것.**
   백업·아카이브·롤백 앵커는 `.claude.pre-migration-rollback` 처럼 이름을 벗겨야
   로드 경로에서 빠진다. 내용 보존 100%, 로드 0 — 이게 정답.

3. **원인이 곧 장애물이 되는 자기참조에 주의.**
   `.claude` rename 이 EBUSY 로 실패했다. OneDrive 탓이 아니었다(빈 디렉토리도,
   앵커 *안의* 파일도 rename 됨). 원인은 실행 중인 claude 프로세스 24개 —
   **이 디렉토리를 project config 로 watch 하는 핸들 자체**가 rename 을 막았다.
   즉 고치려는 문제가 고치는 행위를 봉쇄. → Claude 전부 종료 후 별도 스크립트로 실행해야 함
   (`Rename-RollbackAnchor.ps1`).

## 진단 레시피 (같은 의심이 들 때)

```powershell
# 1. 무엇이 실체이고 무엇이 링크인가
Get-ChildItem ~\.claude -Force | Where-Object LinkType |
  Select Name, LinkType, @{n='T';e={$_.Target -join ','}}

# 2. 사본이 라이브를 가리키는 링크가 있나 (있으면 절대 건드리지 말 것)
# 3. 왜 두 벌인지는 마이그레이션 스크립트·런북 주석에 대개 적혀 있다 — 추측 전에 grep
```

관련: [[2026-07-08-onedrive-claude-config-sharing]] · [[2026-07-11-node-realpath-junction-hooks]] ·
런북 `claude-shared/plans/onedrive-shared-redesign.md` §5(앵커 최종 정리)
