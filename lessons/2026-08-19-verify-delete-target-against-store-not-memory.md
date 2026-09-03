# 삭제 대상은 지시의 기억이 아니라 실제 저장소로 재확인하라

2026-08-19, Zotero 프로브 정리 중. 사람이 준 지시의 "어느 컬렉션에 몇 건" 매핑이 DB 실측과 어긋났고, 그대로 삭제했으면 진짜 논문 21편이 날아갈 뻔했다.

## 무슨 일

지시: "프로브 잔재 2건 삭제 — 컬렉션 `…-probe`(항목 YJJ7T4YF)와 `…-probe2`(항목 U3DKPZT3), 컬렉션째 삭제+휴지통 비우기."

DB 실측:
- YJJ7T4YF 는 `-probe` 가 아니라 **`CCUS`** 에 있었다(느슨).
- U3DKPZT3 은 `-probe`(1건).
- **`-probe2` 는 1건이 아니라 22건** — 그 중 21건이 **서로 다른 진짜 논문**(에폭사이드-아민 흡착제, 연구실 핵심 주제). 프로브 쓰레기는 Neodymium 테스트 논문 **중복 3건뿐**(YJJ7T4YF·U3DKPZT3·2785UJED, 전부 DOI 10.1021/ie100403b).
- 지시에 없던 빈 껍데기 컬렉션 `…20260819`(0건)도 있었다.

지시대로 `-probe2` 를 통째 지웠으면 21편 소실.

## 교훈

**파괴적 작업(삭제·비우기·덮어쓰기) 전에는 대상 집합을 실제 저장소에 쿼리해서 세고 내용을 샘플하라.** 지시에 적힌 "N건", "이 컬렉션에" 는 사람의 기억이고 시간이 지나면 드리프트한다. 특히:
- 컬렉션 항목 수를 count 로 확인(1건인 줄 알았는데 22건).
- 중복/테스트본은 DOI·해시로 식별(제목만으로는 진짜와 구별 안 됨 — 3건이 같은 제목이었다).
- 지시의 항목↔컨테이너 매핑을 신뢰하지 말고 역으로 조회.
불일치가 나오면 실행하지 말고 실제 구조를 제시하고 범위를 재확인. (여기선 A: 중복 3건+빈 컬렉션만 삭제, 21편 유지로 합의.)

## Zotero 부수 실측 (touchpoints 는 [[2026-08-07-zotero-local-integration-touchpoints]])

- **수정·삭제 엔드포인트 없음** → 교정/삭제/개명은 **Tools ▸ Developer ▸ Run JavaScript**.
- 대량 값 교정은 **Python 에서 old→new 미리 계산해 스크립트에 박아넣고**, JS 는 가드만(`cur===new`면 skip, `cur!==old`면 손대지 않고 로그). 감사 가능·멱등.
- Run JavaScript "Run as async function" 체크 시 코드가 async 함수로 래핑 → **마지막 bare 표현식은 반환 안 됨(undefined)**. 요약을 보려면 `return summary;` 명시. undefined 반환이 곧 실패는 아님 — DB로 검증.
- `trashTx` = 휴지통(가역), `eraseTx`·Empty Trash = 영구. 컬렉션은 휴지통 없이 eraseTx 로 바로 영구(빈 것만).
- sqlite 읽기: 원본 건드리지 말고 wal/shm 까지 복사 후 조회. **같은 커서를 이터레이션 안에서 재사용하면 outer 루프가 조용히 1행에서 끊긴다**(출력 잘림처럼 보임) — inner 쿼리는 별도 커서, 또는 outer 를 `fetchall()` 로 먼저 소진.

## 근본 원인 (이 사건의 오염 41건)

`make_zotero_rdf.py` 가 이미 이스케이프된 Crossref 값에 `xml.sax.saxutils.escape` 를 또 걸어 이중 이스케이프 → Zotero import 시 한 겹만 풀려 리터럴 `&amp;`/`&gt;` 잔존. 수정: `escape(html.unescape(x))`. 최신 생성기(`gpt_supplement_20260819`)는 이미 반영돼 있었음 — 옛 아티팩트 2개만 오염원.
