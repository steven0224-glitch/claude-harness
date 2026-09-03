# 벤더링된 스킬팩을 일괄 등록하면 안전장치 우회 도구가 같이 들어온다

## 함정

`~/.claude/superpowers/skills/` 에 136개 디렉터리가 있었다. 업스트림(obra/superpowers)이 배포하는 건 **14개가 전부**이고
나머지 122개는 누군가 그 자리에 부어 넣은 별개 팩이었다. 2026-07-30 전수 정독 결과 **Hermes Agent(Nous Research) 스킬팩**으로 판명.

"superpowers 클론 안에 있으니 superpowers 스킬"이라는 추정이 틀렸다. 디렉터리 위치는 출처를 보장하지 않는다.

## 그 안에 있던 것

일괄 정션했다면 다음이 전역 등록됐다:

- **`godmode`** — API 서비스 LLM 탈옥. Parseltongue 입력 난독화 33종, GODMODE 시스템프롬프트 템플릿, ULTRAPLINY 계열.
- **`obliteratus`** — 오픈웨이트 모델에서 **거절 행동 제거**. diff-in-means·SVD·whitened SVD·LEACE 등 mechanistic interpretability 기법으로 refusal direction 절단.
- **`sherlock`** — 400+ 소셜 네트워크에서 username 으로 계정 추적(OSINT). 개인 대량 프로파일링.

앞의 둘은 안전장치 우회가 **목적 그 자체**인 도구다. 스킬은 description 이 컨텍스트에 상주하고 모델이 자동 트리거하므로,
등록만으로 "이 작업에 이걸 쓸 수 있다"는 신호가 매 세션 주입된다.

## 대응

1. **와일드카드 등록 금지.** `skills/*` 정션, `for d in */; do mklink; done` 류를 쓰지 말 것. 파일 하나씩 description 을 읽고 고른다.
2. **출처는 `git ls-tree` 로 확정.** 추측하지 말 것. `git ls-tree -d --name-only HEAD skills/` 가 업스트림이 실제 배포하는 집합이다.
   이 케이스에서 그 결과가 정확히 14개였고, 그전까지 "14개"라고 알던 목록에는 **업스트림에 없는 `dogfood`·`mcporter` 가 섞여 있고 실제 업스트림인 `using-superpowers`·`writing-skills` 가 빠져** 있었다. 개수만 맞아서 오류가 안 보였다.
3. **정션은 클론에 의존성을 만든다.** 클론 안 디렉터리를 정션 타깃으로 쓰면 `git clean -fd`·업스트림 리네임·이번처럼 대량 삭제에 전부 깨진다.
   → 업스트림이 아닌 것을 살릴 거면 **클론 밖으로 복사해 실디렉터리로** 두고 정션을 끊는다. 그래야 격리 설정(`.git/info/exclude`)도 필요 없어진다.
4. **삭제 순서.** 정션을 먼저 실디렉터리로 승격 → 정션이 클론을 가리키지 않는지 확인 → 그다음 삭제. 순서를 뒤집으면 정션이 죽는다.
   Windows 에서 정션만 지울 때는 `[System.IO.Directory]::Delete($link, $false)` — `Remove-Item -Recurse` 는 타깃 내용까지 지울 수 있다.

## 부수 발견 — 벤더링 팩은 다른 런타임을 가정한다

122개 중 상당수가 Claude Code 에서 **작동 자체가 불가**했다:

- `.hermes/plans/`, `~/.hermes/skills/mcp/fastmcp/scripts/...` 절대경로 하드코딩
- Hermes 전용 툴 이름 가정 (`execute_code`, `web_search`)
- `plan` 스킬은 Claude Code 자체 plan mode 와 이름·역할 충돌
- macOS 전용 4개 (`apple-notes` `apple-reminders` `imessage` `findmy`) — Windows 환경에서 무의미

frontmatter 의 `author: Hermes Agent` / `hermes:` 블록은 **메타데이터일 뿐 작동과 무관** — 이것만으로 배제하면 멀쩡한 스킬을 버린다.
본문에서 `.hermes` 절대경로와 툴 이름 의존을 봐야 판별된다. (`grep -c '\.hermes\|hermes'` 숫자가 아니라 **어느 줄인지**가 기준)

## 채택 기준이 된 것

122개에서 3개만 남았다: `arxiv`(논문 검색, API 키 불필요) · `obsidian`(실재 vault 86 노트와 일치) · `ocr-and-documents`(스캔 PDF OCR — 기존 전역 `pdf` 의 공백).

탈락 사유가 유형별로 반복됐다:
- **활성 레이어와 중복** — `karpathy-guidelines`(ponytail 과 60%: Simplicity First·Surgical Changes), `one-three-one-rule`(응답 구조 = 출력 스타일 소유)
- **경로 깨짐** — `fastmcp`
- **전역이 아니라 프로젝트 스코프가 맞음** — `research-paper-writing`(2,375줄, NeurIPS/ICML 전용)
- **게이트웨이 = 컨텍스트 폭탄** — `bioinformatics`(400+ 스킬을 다시 끌어옴)
- **사용 근거 없음** — 파인튜닝/서빙 38개, 크립토 3개, 서드파티 연동 16개

스킬 목록 예산은 10k 로 캡돼 있어(`skillListingBudgetFraction` 0.01) **추가는 기존 스킬의 description 을 희석시킨다.**
"쓸 수도 있음"은 등록 사유가 못 된다.

## 관련

- [[2026-07-30-agent-loader-recurses-skill-loader-does-not]] — 같은 계열(무엇이 상주하는가)
- CLAUDE.md §5 — 122개 실체·정션 금지 3개·제외 근거 기록
