# 맥 exFAT 외장하드는 한글 이름을 NFD로 돌려준다 — 복사 후 이름 비교 검증이 거짓 불일치를 낸다

- 증상: `rsync -a` 는 rc 0 인데, 원본/대상 `os.walk` 트리를 dict 로 비교하는 검증이 한글 경로(`코드_결과/...`)에서만 mismatch. 출력된 키는 눈으로 보면 똑같다.
- 원인: APFS 는 이름 정규화를 보존(Python·Finder 가 만든 이름 = NFC), macOS exFAT 드라이버는 readdir 에서 NFD 로 돌려준다. 데이터는 정상 복사됐고 비교 키만 다르다. 이름 조회(stat/open)는 정규화 무관이라 rsync 재실행은 다시 복사하지 않는다.
- 확인: `unicodedata.is_normalized('NFC', name)` 를 양쪽 `os.listdir` 결과에 찍어 본다.
- 수정: 비교 키(상대경로·readlink 대상)를 `unicodedata.normalize('NFC', …)` 로 맞춘다. `._*`(AppleDouble)·`.DS_Store` 는 대상 쪽에만 생기므로 비교에서 뺀다.
- 덤: exFAT + USB 2.0 은 작은 파일이 많으면 파일당 메타데이터 쓰기로 ~4 KB × 1,000 IOPS 에 묶인다 — 13 MB/350 파일 폴더 하나에 ~5분.
- 사례: `~/<project>/tools/move_external.py` (2026-11-19, `--backups` 실행으로 백업 9개 이전 성공).
