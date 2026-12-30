# 벤더링된 dist/ 는 패치 저장소가 아니다 — 고치려면 그걸 부르는 쪽을 소유해라

## 문제

memory-bank의 크로스 PC 대화 색인이 죽어 있었다. 원인은 `plugins/memory-bank/dist/sync-cli.js`에
넣은 패치(다중 소스 순회 루프)가 사라진 것 — `dist/`가 git-tracked라 재설치·리셋에 조용히
원복된다. `src/`에서 재빌드하는 것도 답이 아니었다: `dist/`에만 존재하는 별도 `windowsHide`
패치가 재빌드로 함께 날아간다.

## 해법

진입점을 플러그인 밖으로 옮겼다. 사용자 소유 `hooks/memory-bank-sync-multi.mjs`가 플러그인의
`dist/sync.js`, `dist/paths.js`를 경로로 import해서 루프를 직접 구동하고, 런처를 이 스크립트로
재지정. 플러그인 내부는 아무것도 수정하지 않으므로 업데이트가 되돌릴 수 없고, upstream이
`dist/` 구조를 바꾸면 wrapper가 import 시점에 **크게 실패**(조용한 무동작이 아니라)하고 폴백한다.

## 재사용 룰

벤더링/생성된 디렉토리가 패치를 넣을 유일한 곳이면, 패치를 그 디렉토리가 아니라 **내가 소유한
caller**로 옮기고, 그 결합이 깨질 때 조용히 무동작하지 않고 **크게 실패**하도록 만든다.

## 관련

- 2026-07-23-2pc-memory-tool-sharing.md (같은 사건의 조사·설계 배경, dist/sync-cli.js 로컬
  패치가 5번째 로컬 패치였음을 기록)
