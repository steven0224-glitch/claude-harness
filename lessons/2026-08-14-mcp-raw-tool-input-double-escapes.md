# MCP 도구 입력을 raw-JSON 경로로 보내면 이중 이스케이프로 파싱 실패

2026-08-14. Notion `update_content` 호출 2건이 연속 실패.

```
InputValidationError: ... was called with input that could not be parsed as JSON.
You sent (first 200 of 1168 bytes): {"page_id": "...", "content_updates": [{"old_str": "    start[\"<b>출발</b>...
```

## 원인

같은 페이로드를 **정상 파라미터 필드**로 보내면 통과하고, `__unparsedToolInput.raw` 에 JSON 문자열로 통째로 넣으면 실패한다. raw 경로는 그 문자열을 한 번 더 JSON 파싱하므로 `\"` · `\u...` · `\n` 이 이중으로 해석돼 깨진다.

## 규칙

**MCP 도구는 항상 정상 파라미터로 호출하라.** raw 경로는 쓰지 마라. 한글이 많아 이스케이프가 길어져도 마찬가지 — `\uXXXX` 든 리터럴 UTF-8 이든 정상 파라미터에서는 둘 다 통과한다(같은 세션에서 실측).

## ⚠️ 정정 (2026-08-14 오후) — 원자적이지 **않다**

이 문서의 초판은 "`old_str` 이 하나라도 안 맞으면 호출 전체가 실패하고 페이지는 그대로다, 부분 적용이 없다"고 적었다. **틀렸다.** 같은 날 오후 실측:

- 6항목 배치 → **5건 반영, 1건 무반영, 응답은 `{"page_id": ...}` 성공.**
- 12항목 배치 → 8건 반영, 4건 무반영, 역시 성공 응답.

**두 동작이 공존한다**: 호출 시점에 잡히는 에러(no-match, 파싱 실패)는 하드에러로 전체를 막지만, 그렇지 않은 항목은 **개별적으로 적용/누락된다.** 특히 앞 항목의 치환이 뒤 항목의 `old_str` 을 바꾸면 뒤 항목이 조용히 죽는다.

### 규칙

1. **성공 응답을 반영 증거로 쓰지 마라.** 배치 후 반드시 `notion-fetch` → 마커 grep.
2. 배치 안에서 **서로의 앵커를 건드리는 항목을 섞지 마라.** 같은 문자열을 두 번 만지면 쪼갠다.
3. 페이지가 25k 토큰을 넘으면 fetch 결과가 파일로 저장된다 — python 으로 JSON `text` 필드만 뽑아 grep 하면 싸다.
4. **멱등 프로브로 fetch 를 아낄 수 있다**: *옛* 문자열을 `old_str` 로 다시 던져 `No matches found` 가 뜨면 그 항목은 반영된 것이다. 1항목 확인에 fetch 한 번(20k+ 토큰)을 안 써도 된다.

여전히 참인 것: 전체 페이지 `replace_content` 보다 `update_content` 가 안전하다(파손 범위가 좁다). 한글 손상 사례는 `2026-08-13-mermaid-korean-wrap-and-notion-init.md`, 자모 파손·수복은 `2026-08-14-notion-korean-jamo-corruption-on-insert.md` 참조.
