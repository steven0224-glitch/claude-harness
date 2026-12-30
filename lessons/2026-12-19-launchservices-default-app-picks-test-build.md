# macOS 앱 설치 후 기본 앱이 Debug 시험 빌드로 잡힌다 (Achird Researcher 2.37)

## 문제
`~/Applications/AI 연구원.app` 을 2.37 로 교체하고 `lsregister -f` 까지 했는데, `NSWorkspace.URLForApplicationWithBundleIdentifier` 가 `work/clean-mac-qa23p/.../Debug/ResearchDesk.app` 을 돌려줬다. check.sh 가 같은 번들 ID·같은 버전(2.37/51)으로 Debug 빌드를 만들어 LaunchServices 에 등록해 두었기 때문. 교체 자체는 성공했지만 `open -b` 나 Finder 연결이 시험 빌드를 띄울 수 있었다.

## 접근
1. 설치 후 `polish230/app-location.js` 로 기본 경로를 확인(스크립트가 assert 로 잡음).
2. `polish230/app-paths.js` 로 같은 번들 ID 등록 목록을 봄 → Debug 빌드와 Release 빌드 산출물이 둘 다 등록돼 있었음.
3. 이전 설치 스크립트 `polish230/install-user.py` 는 이미 `lsregister -u <test build>` 를 했었다. 새 설치 스크립트(install237.py)를 베끼면서 그 단계를 빠뜨린 것이 원인.

## 안 간 길
- 시험 빌드 폴더 삭제: 다른 검증 로그·번들 비교에 쓰이고 되돌리기 어려움. 등록 해제(`-u`)는 LaunchServices DB 만 바꾸므로 그쪽을 택함.
- 보존 사본(preserved-2.28/2.29, outputs/AI_연구원.app)은 버전이 낮아 기본을 빼앗지 않으므로 건드리지 않음.

## 재사용 룰
새 설치 스크립트를 만들 때 이전 설치 스크립트의 "같은 ID·같은 버전 시험 빌드 `lsregister -u`" 단계를 반드시 옮긴다. 기본 앱 경로 assert 가 없으면 이 문제는 조용히 지나간다.
통하지 않는 조건: 시험 빌드의 번들 ID 나 버전이 다르면 해당 없음(공개판 clean 빌드는 ID 가 달라 영향 없었다).

## 검증
install237.py 재실행 출력: `Unregistered test copy …qa23p…`, `…dist-Mac-237…`, `After {'defaultPath': '/Users/<you>/Applications/AI 연구원.app'}`, `PASS personal installation 2.37 (51)`.
