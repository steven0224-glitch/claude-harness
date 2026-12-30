# pixelcore 스크립트가 심링크 경로로 부르면 무출력 exit 0 — ESM 메인 판별이 realpath 에 어긋남

## 문제
맥에서 `node ~/.claude/skills/pixelcore/scripts/selftest.mjs` 가 아무것도 출력하지 않고 exit 0.
비자명했던 점: 에러도 경고도 없어서 "통과"처럼 보인다. 실경로(`claude-shared/skills/pixelcore/...`)로 부르면
같은 스크립트가 15항목 PASS 를 정상 출력한다.

## 접근
1. 출력 없음 + exit 0 → 실패가 아니라 "main() 이 아예 안 돌았다" 가설.
2. `pwd -P` 로 실경로를 구해 같은 스크립트 실행 → PASS 출력. 경로 차이가 원인으로 좁혀짐.
3. 메인 판별 구문 확인: `if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain(...)`.
   Node 는 메인 모듈을 realpath 해서 `import.meta.url` 은 claude-shared 실경로, `argv[1]` 은 심링크 경로 그대로 → 불일치.
4. `grep -rn 'process\.argv\[1\]' scripts` → 같은 구문 13개 파일(selftest·new-project·round·record·shot·ref·refkit·serve·harness 등).

## 안 간 길
- `NODE_OPTIONS=--preserve-symlinks-main` 전역 설정 — 모든 node 프로세스에 영향, 범위 과다라 안 함.
- `~/.claude/skills/pixelcore` 를 실디렉터리로 두기 — 맥 심링크 규약(claude-shared 동기화)을 깨므로 안 함.
- 각 파일에 `import fs` 추가 — `ref.mjs` 는 fs 임포트가 없어 파일마다 편집이 달라짐. 대신 한 줄 sed 로 통일.

## 결정 근거
설치본만 고친다(원본은 `~/.claude/skill-sources/xikhar--pixelcore` 보존, CLAUDE.md §1 스킬 이식 규칙).
13곳을 같은 sed 한 줄로 교체 — 비교 대상만 realpath 로 바꾸고 top-level await 로 fs 를 동적 임포트:
```bash
R=$(cd ~/.claude/skills/pixelcore && pwd -P)
grep -rl -E 'process\.argv\[1\]' "$R/scripts" | while read f; do sed -i '' "s#pathToFileURL(process.argv\[1\] ?? '')#pathToFileURL((await import('node:fs')).realpathSync(process.argv[1] ?? '.'))#" "$f"; done
```
**update-skills 동기화(`skill_sources.json` 매핑 `xikhar/pixelcore`)가 upstream 파일로 덮으면 패치가 사라진다** — 업데이트 뒤 위 두 줄 재실행.
upstream `npx skills add` 도 기본이 심링크 설치라 같은 버그가 있을 가능성 — 이슈 보고 후보(미보고).

## 재사용 룰
Node ESM 스크립트가 "무출력 exit 0" 이면 `import.meta.url === pathToFileURL(argv[1])` 메인 판별 + 심링크 경로부터 의심.
통하지 않는 조건: CJS(`require.main === module`)는 realpath 양쪽에 적용돼 영향 없음, 파이썬 `__name__` 판별도 무관.

## 검증
- 패치 전: 심링크 경로 실행 → 출력 0줄, exit 0 / 실경로 실행 → `selftest: PASS (0 failed, 0 warning(s))`.
- 패치 후: 심링크 경로로 selftest PASS, `ref.mjs --help`·`new-project.mjs --help` 정상 출력. 패치 적용 파일 13개 grep 확인.

관련: `2026-07-11-node-realpath-junction-hooks.md`(Node 가 엔트리를 realpath — junction 에서 `__dirname` 이 링크 대상 기준).
