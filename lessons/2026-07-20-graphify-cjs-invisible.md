# .cjs는 graphify에 안 보인다 — 훅 전체가 그래프 사각지대, 같은 스템 .js 셔임으로 우회

증상: "코드 2개(rule-guard.cjs, harvest-signals.cjs)는 AST 재추출" 요청 — 그러나 두 파일이
매니페스트 19,062건 중 0건, 127k 노드 그래프에 hooks/self-improve 노드 전무. 애초에 07-07
전체 빌드에서도 인덱싱된 적이 없었다.

원인: CODE_EXTENSIONS에 `.js .jsx .mjs .ejs`는 있어도 **`.cjs`가 없음**. `classify_file()` →
None → detect 단계에서 목록 제외(추출 이전에 탈락). 이 config의 훅은 전부 .cjs이므로
훅 서브시스템 전체가 구조적 사각지대. 스킬 --update의 code_exts 목록에도 .cjs 없음 —
"코드만 바뀌면 AST 재추출" 룰이 .cjs엔 조용히 no-op.

우회 레시피:
1. scratchpad에 **같은 스템**으로 .js 사본 (rule-guard.cjs → rule-guard.js — id가 filestem 기반이라 스템 유지가 핵심).
2. `graphify.extract.extract([사본들])` 실행.
3. 산출 노드/엣지의 source_file을 실제 .cjs 상대경로로 재기록, 파일 노드 label의 `.js`도 교정.

함정: extract()가 bare `fs`/`path` 타겟의 imports_from 엣지를 **노드 객체 없이** 방출(dangling).
networkx 경유 병합이면 빈 노드가 조용히 자동 생성되고, 수동 병합이면 깨진다. contains 엣지
(rule_guard_fs 등)가 import 정보를 이미 담으므로 bare 타겟 엣지는 드랍이 깔끔.

재사용 룰: graphify가 코드를 못 잡으면 확장자부터 — `classify_file(Path(f))` 1줄 진단. None이면 셔임.
검증: classify_file → None 출력, 셔임 추출 23노드/25엣지 후 provenance 재기록, 병합 후 그래프에 실존.
