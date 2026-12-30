# 맥 OneDrive 폴더에서 밖으로 `mv` 하면 rename() 에서 무한 대기한다 — 안에서 지우면 1초

## 문제
정리 중 `mv ~/Library/CloudStorage/OneDrive-개인/…/transcripts/<pc-name> ~/.Trash/…` (8,710파일, 모두 다운로드됨·dataless 0) 가 10분 넘게 0B. `sample <pid>` 에 `__rename` 에서 정지. 에러도 진행도 없음 — 도구 600s 타임아웃까지 간다.

## 원인 추정
File Provider 도메인 밖으로의 rename 은 커널이 OneDrive 확장에 위임하고 확장이 응답하지 않으면 블록된다(Finder 는 "OneDrive 에서 옮기겠습니까" 경로로 처리). rename 은 원자적이라 kill 해도 원본은 온전했다(파일 수 그대로).

## 해법
- 도메인 **안** 조작은 즉시: 같은 폴더를 제자리 `rm -rf` 0.9s·1.3s, OneDrive 내부 `mv`·`rmdir` 0.005s. 지운 것은 OneDrive 클라우드 휴지통(30일)으로 간다.
- 밖으로 빼야 하면 `rsync -a` 로 복사 → `diff -rq` 검증 → 원본을 제자리 삭제. `mv` 금지.
- 멈춘 것 같으면 `sample $(pgrep -x mv) 1 | grep rename` 로 판정, kill 후 원본 개수 확인.

## 같은 날 덤
- bsdtar `--exclude '*.sqlite'` 는 `-C <stage>` 로 덧붙인 스냅샷 디렉터리에도 걸린다 → 스냅샷에 `.snap` 접미사. 백업 검증은 "생성 성공"이 아니라 복호화 후 `PRAGMA integrity_check` 까지.
관련: 2026-09-25-macos-migration-onedrive-cloudstorage · 2026-07-21-onedrive-move-settling-window
