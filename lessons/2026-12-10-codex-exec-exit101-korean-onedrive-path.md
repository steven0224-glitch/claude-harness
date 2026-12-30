# codex exec 가 한글 OneDrive 경로에서 도구 몇 번 쓴 뒤 exit 101 로 조용히 죽는다 (2026-12-10)

## 증상
`codex exec -C "<…/OneDrive-개인/문서/…/한글폴더>" …` 가 파일 몇 개를 읽은 뒤(또는 시작 직후) exit 101 로 끝남. 산출 파일 없음, stdout·stderr·`~/.codex/logs_2.sqlite` 어디에도 오류·panic 메시지 없음. `RUST_BACKTRACE=1`, `< /dev/null`, `-i` 첨부 제거, `-c features.chronicle=false --ephemeral` 모두 효과 없음.

## 원인 범위 (확인한 것만)
- 같은 CLI(0.175.0)로 영문 scratch 경로에서 도구 호출 5회짜리 작업은 exit 0.
- 같은 요청·같은 자료를 영문 경로로 복사해 돌리니 한 번에 완료(약 7분, 87k 토큰).
- 한글 경로 자체인지 OneDrive CloudStorage(파일 온디맨드)인지는 분리하지 못함.

## 해결
자료 묶음(입력 파일·렌더·참고 문서)을 scratchpad 등 영문 경로로 복사하고, 브리프 안 경로도 그 기준으로 바꿔 실행 → 결과를 원래 폴더로 복사. 한글 파일명은 영문으로 바꿔 복사.

관련: `2026-09-25-macos-migration-onedrive-cloudstorage.md`(온디맨드 읽기가 훅을 조용히 죽임)
