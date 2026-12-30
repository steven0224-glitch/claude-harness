# pwsh(macOS)는 네이티브 명령에 스플랫한 배열의 `*` 를 cwd 기준으로 글롭한다 — rsync가 디스크 전체를 복사

## 문제
2026-10-12 맥 저장공간 "시스템 데이터" 300GB+ 급증, 남은 공간 16GB. 로컬 스냅샷 없음.
실체는 `~/.claude/.preupdate-snapshots/20261012-112218/` (~250GB) — `~/.claude` 가 숨김 폴더라 macOS가 "시스템 데이터"로 분류.
비자명했던 점: 스크립트 코드상 `'*/'`·`'*'` 는 **따옴표 친 문자열**이라 글롭될 리 없어 보인다.

## 원인
`update_skills.ps1` `Copy-Tree`(맥 rsync 분기):
`$args += @('--include','*/','--exclude','*')` → `& rsync @args src/ dst/`.
pwsh 7.6(macOS)은 **스플랫된 배열 원소도** 네이티브 명령에 넘길 때 와일드카드 확장을 한다.
launchd 실행 cwd 가 `/` 라서 `*` → `Applications Library System Users`(숨김 항목 제외).
rsync는 `Library System Users` 를 추가 **소스 경로**로 받아 스킬마다 `/Library`·`/System`·`/Users` 전체를 스냅샷 폴더로 복사.
맥에서 패턴 인자 있는 `Copy-Tree` 가 launchd(cwd `/`)로 처음 돈 날(격주 짝수 주 월요일) 터짐.

## 접근
1. `df` + `diskutil apfs list` → Data 볼륨 443GB, `tmutil listlocalsnapshots /` 비어 있음 → 스냅샷 아님.
2. `du -xhd1 ~` → `~/.claude` 251GB. 하위 폴더별 `du -sh` → `.preupdate-snapshots` 만 측정이 끝나지 않음.
3. 스냅샷 안에 스킬 파일 옆 `Library/ System/ Users/` 폴더 발견, mtime 이 계속 갱신 중 → 진행 중인 복사.
4. `ps -axo pid,etime,command | grep rsync` → 실행 중인 rsync 명령줄에 `--include Applications Library System Users` 가 그대로 보임 → 인자 확장 확정.
5. 부모 pwsh(update_skills) → rsync 순으로 kill → 증가 정지.

## 안 간 길
- `$args` 가 PowerShell 자동변수라서라는 가설 → 테스트에서 `$rsyncArgs` 로 이름을 바꿔도 똑같이 글롭됨. 변수명 변경은 무효.
- 전체 `du ~` 를 기다리기 → 수백 GB 재귀 복사본 때문에 10분 넘게 안 끝남. 하위 폴더를 하나씩 쪼개 재는 게 빨랐다.

## 결정 근거
수정: 패턴을 플래그에 붙여 한 토큰으로 넘긴다 — `"--include=$pat"`, `'--include=*/'`, `'--exclude=*'`.
`--include=*/` 와 일치하는 파일명이 없으니 글롭이 매칭 실패 → 리터럴 그대로 전달.
Windows robocopy 분기는 영향 없음.

## 재사용 룰
pwsh(비Windows)에서 네이티브 명령에 `*`·`?`·`[` 가 든 인자를 넘길 땐 따옴표·스플랫을 믿지 말고 `--flag=pattern` 처럼 한 토큰으로 붙인다.
통하지 않는 조건: 인자 자체가 독립 토큰이어야 하는 명령(예: `find . -name '*.md'` 의 `'*.md'`) — 이 경우 cwd 를 빈 디렉터리로 옮기거나 패턴 파일(`--include-from`)을 쓴다.

## 검증
- `/bin/echo @arr` 테스트(pwsh, cwd 에 AAA·BBB 폴더): `'*/'`·`'*'` → `AAA BBB` 로 확장, `'--include=*/'` 는 리터럴 유지(cwd `/` 에서도).
- 수정한 `Copy-Tree` 를 AST 로 추출해 cwd `/` 에서 `-Patterns '*.md'` 실행 → `SKILL.md`·`sub/x.md` 만 복사, `Library/System/Users` 없음, `bin.dat` 제외.

관련: `2026-10-01-launchd-pwsh-claude-can-use-onedrive-cloudstorage.md`, `2026-09-25-macos-migration-onedrive-cloudstorage.md`
