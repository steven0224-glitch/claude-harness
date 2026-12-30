# 2026-10-26 graphify 주간 증분(맥) — 한글 NFD 경로가 semantic 병합·manifest 스탬프를 조용히 0건으로 만든다

## 결과
- AST `graphify update`(0.9.67, 30초): 26,477→30,807 노드 / 45,184→53,546 엣지. noop 아님.
- 문서 semantic 355파일(doc 354 + image 1, 캐시 히트 5) → 18청크 · Sonnet 5.5 default-worker · 청크당 25초~3분. 커버리지 355/355.
- 병합 후 31,336 노드 / 54,493 엣지 / 1,846 커뮤니티. manifest 2,581 엔트리 / semantic_hash 2,576.

## 함정
1. **macOS OneDrive 경로의 한글(`개인`·`문서`)은 detect 가 NFD 로 돌려준다.** chunk 목록·서브에이전트 source_file 이 NFD 가 되고, graph.json 기존 노드는 상대경로+NFC 다. build_merge 의 `_norm_source_file` 은 NFC 정규화를 안 해서 raw 매칭 0/355 → 교체 대신 중복 누적. 해결: out_*.json 의 source_file 을 root 상대경로 + `unicodedata.normalize("NFC")` 로 바꾼 사본(`.update-*/norm/`)으로 병합 → 338/355 매칭(나머지 17은 신규 파일).
2. **`save_manifest(root=...)` 에 NFC root 문자열을 주면 doc 스탬프가 0건이 되고 355개가 clear 된다.** detect 가 반환한 scan_root(NFD) 를 그대로 넘겨야 한다. 저장 전 백업 필수(`manifest.json.pre-merge-*`).
3. `graphify update` CLI 가 manifest 를 다시 쓰며 변경 doc 의 semantic 스탬프를 비운다(2,265→1,996). semantic 병합 후 save_manifest 를 다시 해야 복구된다.
4. 서브에이전트(Sonnet)도 첫 Write 에서 NFC 로 타이핑해 커버리지 assert 에 걸렸다 → 브리프에 "source_file 은 목록 원문 문자열 복사" 를 명시할 것.
5. 노드 5,000 초과 시 `to_html` 이 실패한다 → `node_limit=5000` 집계 뷰로 graph.html 생성.
6. 서브에이전트 다수가 큰 문서를 `head -c`/grep 으로 앞부분만 읽었다(청크 03·08·09·10·12·14·15 등). 파일 단위 커버리지는 100% 여도 깊이는 얕다 — 커버리지 지표가 이를 못 잡는다.

## 검증
- 직접 재집계: graph.json 31,336/54,493 · manifest 2,581/2,576 · index mtime(…483) ≥ graph.json(…479).
- 회상 쿼리 3종 상위 1위 적중(graphify lessons 0.70 · `claude_fablize_gate_ref` 0.84 · `wip_<project>_doc` 0.71).

관련: [[2026-10-08-graphify-full-rebuild-haiku55-100pct-coverage]] · [[2026-08-06-graphify-writes-output-next-to-root-not-cwd]]
