# 정션 기반 레이아웃은 "동기화되는 맵 + PC별 rebuild 명령"이 세트다

## 문제

노트북에서 완료한 스킬 프로젝트 스코핑(91개)·superpowers 정션(14개)이 데스크탑에선 **없는 상태**였다.
`_scoped/` 실디렉터리는 OneDrive로 다 넘어왔는데 `<project>/.claude/skills/<name>` 정션과
`skills/<superpowers 스킬>` 정션이 0개/2개뿐 — OneDrive는 정션(링크 오브젝트)을 동기화하지 않는다
(원리는 2026-07-20-onedrive-symlink-not-synced, 이 노트는 그 실전 결과와 복구 체계).

비자명 포인트: 스킬→프로젝트 **매핑이 어디에도 기록돼 있지 않았다.** scope-skill.mjs 매니페스트
alias는 `_scoped/<name>`만 저장. 91개를 무엇 기준으로 어느 프로젝트에 되붙일지가 유실 직전.

## 접근

1. 매핑 복원: 노트북 세션 트랜스크립트(`~/.config/superpowers/conversation-archive/...jsonl`)에서
   실제 실행된 선정 **정규식 원문**(trading/서강)과 명시 추가(navigator, data-quality-checker),
   특례(paper-final-check → 서강 **하위** 리뷰논문 프로젝트)를 발굴. 이름 목록 자체는 노트북
   스크래치패드로 tee돼 소실 — **명령이 남긴 규칙이 결과 목록보다 오래 산다.**
2. 근본 수정: scope-skill.mjs에 `_scoped/.scope-map.json`(동기화됨, `~/OneDrive/문서` 상대경로 =
   머신 중립) 자동 기록 + `--rebuild-links`(멱등 재생성, ORPHAN/CONFLICT/UNMAPPED 감사 포함) 추가.
3. 백필 스크립트로 91개 분할(완전피복 검증: leftover 0 강제) → 맵 생성 → rebuild 실행.

## 안 간 길

- 이름 눈대중 분류: timesfm-forecasting(트레이딩), hypothesis-generation(서강) 같은 경계 사례에서
  틀린다 — 원 규칙 발굴이 정답.
- 일회성 인라인 정션 루프: 다음 PC/다음 스코핑에서 같은 유실 재발. 맵+rebuild가 클래스를 끝냄.

## 재사용 룰

정션·심링크로 구성한 레이아웃을 동기화 폴더에 두면, **링크의 의도(어디→어디)를 동기화되는 파일에
기록하고, 각 머신에서 멱등 rebuild 명령으로 실체화**하라. 링크 자체가 유일한 기록이면 그 정보는
그 머신에 갇힌다. (같은 날 확장 적용: 공유 settings.json의 머신 종속 리터럴(marketplace directory-source,
statusLine)을 단일 공통 정션 루트 `C:\Users\Public\claude-shared` 경유 리터럴로 통일 —
env 확장 `$USERPROFILE`·`~`는 두 필드 모두 미확장 실측이고, `-Command "& $env:..."` 폼은
cmd 스폰 경로에서 문자열 에코로 죽는다. 스폰 셸이 불확실하면 확장 없는 리터럴이 유일하게 안전.)

**따름정리 — rebuild 명령의 단일 출처는 wip 파일 하나로 두고, 문서는 참조만 걸어라.**
정션 레이아웃은 "반대편 PC 숙제"를 남기고, 그 숙제를 CLAUDE.md 같은 상시 문서 산문에
인라인 명령으로 복제하면 **경로가 바뀌는 순간 조용히 낡는다.** 실측: 마켓플레이스 정션
루트를 `C:\Users\Public\superpowers` → `C:\Users\Public\claude-shared` 로 통일한 직후,
같은 명령을 베껴 둔 wip 사본이 하루 만에 잘못된 타깃을 지시하는 상태가 됐다(옛 명령으로는
marketplace·statusLine 둘 다 안 붙음). 실행되지 않는 사본은 틀려도 아무도 모른다 — 아무도
돌리지 않으니 실패하지도 않는다. 명령 본문은 SessionStart 훅이 반대편 PC 에 자동 주입하는
`wip/<슬러그>.md` 에만 두고, CLAUDE.md 는 그 파일을 가리키는 한 줄로 끝낸다.
(부수: `~/.claude/CLAUDE.md` 는 claude-shared 로 가는 심링크라 Edit 도구가 쓰기를 거부한다 —
실경로 `claude-shared/CLAUDE.md` 로 편집할 것.)

## 검증

- `--rebuild-links` 1회차 created 91/problems 0, 2회차 ok 91/created 0 (멱등).
- 3개 프로젝트 정션 전수 SKILL.md 해석: 55+35+1 = 91/91.
- superpowers 14/14 해석, 신규 12개는 세션 중 핫 등록 관측(시스템 스킬 목록 주입).
- selftest OK(프룬 불변식 0), 전역 96 · _scoped 91 · _archive 79 실측.
