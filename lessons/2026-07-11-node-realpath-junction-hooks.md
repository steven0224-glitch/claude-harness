# Node가 훅 엔트리포인트를 realpath한다 — junction 토폴로지에서 "죽은 훅" 착시

## 문제
T1 신호 훅(feedback-signal.cjs) 산성테스트: 매칭 확실한 교정 프롬프트를 stdin으로 넣어도
`~/.claude/signals/feedback.jsonl`이 41줄 그대로 — 훅이 죽은 것처럼 보였다.
비자명했던 점: 파싱·정규식·append 권한을 각각 격리 테스트하면 **전부 정상**인데 파일만 안 자란다.

## 접근
1. 훅 전체 실행 → 로그 불변 확인 (죽음 가설 수립)
2. 단계 격리: stdin 인코딩/JSON 파싱/정규식 매칭을 node 원라이너로 재현 → 전부 true
3. append 경로 격리: 같은 파일에 `fs.appendFileSync` 직접 → 성공. 모순 발생
4. 모순 해소 열쇠 = "쓰긴 썼는데 **딴 곳에** 썼다" 가설 →
   `fs.realpathSync('~/.claude/hooks/self-improve/feedback-signal.cjs')` 실측
   → `...\claude-shared\hooks\...` 반환. `~/.claude/hooks`는 junction이고 Node는
   메인 모듈 로드 시 entry point를 realpath하므로 `__dirname`이 **링크 대상** 기준.
   훅의 `CLAUDE_DIR = path.resolve(__dirname,'..','..')` → claude-shared.
5. `claude-shared/signals/feedback.jsonl` 확인 → 산성테스트 줄 + 07-08 실신호 존재. 훅은 내내 정상.

## 안 간 길
- OneDrive 파일락/권한 의심 → append 직접 테스트가 즉시 기각 (선격리 덕에 30초로 끝남)
- 인코딩(한글 stdin 깨짐) 의심 → 파싱 격리 테스트로 기각
- 훅 코드 수정 시도 안 함 — 코드는 무죄였다. 증상만 보고 코드부터 고쳤으면 이중 저장소를 만들 뻔

## 결정 근거
Node 기본 동작: `--preserve-symlinks-main` 없이는 entry script 경로를 realpath — Windows junction 포함.
따라서 `__dirname` 상대 경로를 쓰는 훅은 junction으로 배선돼 있으면 전부 링크 대상 쪽 파일을 읽고 쓴다.
이건 버그가 아니라 지형 — onedrive-shared-redesign에서 signals/를 "로컬" 분류했어도 실동작은 공유였고,
양 PC 신호 합류라 오히려 수용(런북 헤더에 명기함).

## 재사용 룰
- **"파일이 안 변한다" 진단 전에 그 코드의 realpath부터 찍어라** — junction/symlink 배선 환경에서
  스크립트 자기기준 경로는 링크 경로가 아니라 실경로 기준이다.
- 같은 이름의 디렉토리가 링크 안팎에 둘 있으면, 죽은 쪽이 어느 쪽인지 mtime으로 판정하고 잔재는 삭제
  (이중 저장소 착시가 다음 사람을 또 문다).
- 통하지 않는 조건: `--preserve-symlinks` 플래그가 켜진 런타임, 혹은 절대경로가 하드코딩된 스크립트.

## 검증
- `node -e "console.log(require('fs').realpathSync('C:/Users/<you>/.claude/hooks/self-improve/feedback-signal.cjs'))"` → claude-shared 경로 반환
- claude-shared/signals/feedback.jsonl에서 산성테스트 레코드(session_id=acid-test) 확인 후 제거, 잔재 ~/.claude/signals/ 삭제
- 관련: 2026-07-07-claude-dir-junction.md, 2026-07-08-onedrive-claude-config-sharing.md
