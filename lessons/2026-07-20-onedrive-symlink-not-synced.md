# OneDrive 2PC 공유: 심링크는 안 넘어가고, 호스트명 라벨은 믿지 말 것

## 문제
ADHD output-style을 노트북에서 설치(파일+심링크+설정) 후 데스크탑에서 검증하려던 상황.
데스크탑에 와보니 settings.json의 `outputStyle`은 켜져 있는데 `~/.claude/output-styles`가 없음.
wip의 사전 점검("데스크탑에서 열기 전 claude-shared/ 동기화 확인")은 **반대 시나리오**(심링크는 있는데 대상 파일이 없는 경우)만 대비 — 실제로는 파일은 동기화됐고 심링크가 없었다.
추가로 wip 3곳이 "데스크탑=<laptop-pc>"라 적었는데 실측하니 이 머신(<desktop-pc>)이 데스크탑.

## 접근
1. `Test-Path`로 대상 파일 동기화 확인 → True (OneDrive 동기화는 정상)
2. `Get-Item ~/.claude/output-styles` → 없음. `Get-Item settings.json | Select LinkType,Target` → claude-shared로 가는 SymbolicLink → 설정이 "동기화"된 게 아니라 **공유 파일이라 원래 하나**임을 확인
3. 호스트명 모순(wip: <laptop-pc>=데스크탑 vs 현재 세션: <desktop-pc>) → `(Get-CimInstance Win32_SystemEnclosure).ChassisTypes` = 3(Desktop), `PCSystemType` = 1 → 하드웨어 실측으로 확정. 노트북=<laptop-pc>로 wip 정정
4. `New-Item -ItemType Junction`으로 데스크탑에 링크 재생성 → `Get-ChildItem`으로 해소 확인

## 결정 근거
- OneDrive는 **심링크/junction을 링크로 복제하지 않는다** — reparse point는 파일시스템 객체라 동기화 대상이 아님(링크를 따라간 내용물만 취급). 2PC 공유 설계에서 링크는 머신마다 각자 만들어야 하는 per-머신 설치 단계.
- 디렉토리 링크는 Junction 선택 — 관리자 권한 불필요, 로컬 `.claude_real` → OneDrive 트리 방향이라 동기화 루프 없음(런북의 plans junction과 같은 방향).

## 재사용 룰
- 2PC 공유에서 "한쪽에 만든 링크"는 다른 쪽에 없다고 가정하고 시작 — 설치 절차에 링크 생성을 **머신별 단계**로 명시할 것.
- 세션 기록의 노트북/데스크탑 라벨은 검증 전 신뢰 금지 — `Win32_SystemEnclosure.ChassisTypes`(3=Desktop, 9/10/14=Laptop) 한 줄이면 확정된다.
- 통하지 않는 조건: 링크가 아닌 실파일 공유(settings.json처럼 공유 트리의 단일 파일)는 이 문제 없음.

## 검증
- junction 생성 후 `Get-ChildItem ~/.claude/output-styles` → `ADHD Action-First.md 4485B` 표시 (이 세션 실측)
- 칩셋 실측 3/1, wip 정정본: `~/.claude/wip/onedrive-redesign-finish.md`, `output-style-adhd-verify.md`
