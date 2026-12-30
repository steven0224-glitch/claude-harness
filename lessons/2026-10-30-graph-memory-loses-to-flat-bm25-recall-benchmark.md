# 2026-10-30 회상 벤치마크 — 그래프(graphify) 기반 기억 회상은 평문 BM25 에 진다

## 질문
graphify 처럼 노드·엣지로 저장해 둔 기억이, 프롬프트에 맞는 노트를 찾아 주는 데 실제로 이득인가.

## 설정
- 정답 세트 20개: lessons 12 · wip 5 · refs 3 파일의 **본문**을 읽은 worker(Sonnet)가 제목 단어를 피해 쓴 한국어 프롬프트. 한글만 10, 도구명 없이 증상만 서술 6, graphify 관련 0. 작성자는 회상 시스템을 보지 않음. `graphify-out/.recall-bench/queries.json`
- 비교 4종 (`graphify-out/.recall-bench/bench.py`):
  A graphify 노드 라벨 TF-IDF(한글 토큰 포함 사이드카) · B = A + 1-hop 이웃 · C lessons-recall mod 로직 포팅(슬러그+제목 단어 겹침) · D 파일 본문 평문 TF-IDF
- 지표 hit@3, MRR, 주입 파일 수, 지연

## 결과
| 방식 | hit@1 | hit@3 | MRR | 파일/프롬프트 |
|---|---|---|---|---|
| A graphify 노드 | 3 | 4 | 0.17 | 3.0 |
| B A+1hop | 3 | 4 | 0.17 | 3.6 |
| C lessons-recall | 8 | 8 | 0.40 | 0.7 |
| D 본문 평문 | 13 | **15** | 0.69 | 3.0 |

- 후보 공간을 같은 3폴더로 좁혀도 A 는 5/20.
- 엣지(1-hop)는 적중을 하나도 더하지 못했다(B=A).
- 한글만 프롬프트: A 2/10 · C 2/10 · D 6/10. 증상 서술형은 본문에만 단서가 있어 라벨·제목 방식이 구조적으로 못 잡는다.
- D 를 BM25 로 바꾸고 임계값 15: hit@3 15/20 유지, 잡담 프롬프트 6종 주입 0/18, 프롬프트당 2.45파일, 50ms.

## 왜 그래프가 지나
- graphify 노드 라벨은 LLM 이 문서에서 뽑은 짧은 요약이고, 서브에이전트가 긴 문서 앞부분만 읽은 흔적이 있다([[2026-10-26-graphify-update-nfd-paths-break-merge-and-manifest]] #6). 본문 전체 대비 어휘가 1/10 도 안 된다.
- 회상은 "이 증상이 어느 파일에 있나"인데, 엣지는 "A 가 B 를 호출/참조"다. 질문 유형이 다르다.
- 그래프는 주 1회 갱신, 본문 인덱스는 mtime 바뀌면 즉시 재빌드(141ms).

## 결정
- 회상 경로: `hooks/notes-recall/notes-recall.py`(BM25, lessons·wip·refs) 를 `settings.mac.json` UserPromptSubmit 에 등록. graphify-recall 훅은 벤치 폴더로 퇴역.
- graphify 는 CLAUDE.md §5 그대로 "발견용". 토큰 절감 기대는 접는다 — 절감은 프롬프트 캐시·서브에이전트 분리 몫.
- Obsidian 링크 구조의 이득은 재지 않았다. 같은 질문이면 같은 설계(본문 검색 vs 백링크 탐색)로 재야 한다.

## 함정
- TF-IDF 코사인은 긴 본문에서 점수가 0.1 안팎으로 눌려 잡담과 구분이 안 됐다(임계 0.15 에서 hit 6/20). 길이 정규화가 있는 BM25 라야 임계값이 선다.
- 한글 토크나이저 없는 인덱스(`ext/semantic_search.py` 는 `[A-Za-z]`만)는 한글 프롬프트에 "no query terms"를 낸다.
- 5개 미스 중 3개는 refs(design-house-rules·hard-rules·openrig-study): 긴 참조 문서는 BM25 길이 보정에도 묻힌다. 필요하면 refs 만 제목 가중.
