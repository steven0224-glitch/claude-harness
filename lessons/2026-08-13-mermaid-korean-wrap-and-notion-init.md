# mermaid 한글 라벨은 글자 단위로 잘린다 — wrappingWidth 를 올려라

2026-08-13. Notion 다이어그램 7장에서 카드 안 한글이 "좌|초", "손잡|이", "가|능?" 처럼 단어 중간에서 끊겼다.

## 원인

mermaid `flowchart.wrappingWidth` 기본값 **200px**. 라틴 문자는 공백에서 접지만, **한글은 공백이 없어 글자 단위로 절단**한다. 노드 라벨의 `<br>` 구간 하나가 200px 를 넘으면 그 안 어디서든 잘린다.

## 실측 글자폭 (기본 16px 폰트)

| 문자 | px |
|---|---|
| 한글·전각·`→ ≥ ≤ ≈ × ✗ ℃ ± −` | 16 |
| ASCII·중점 `·`·위첨자 `⁺ ₂ ⁻` | 8 |

관측으로 역산 확인: `REMC → Bruening(Ni/Co 좌` = 정확히 200px 에서 끊김. `+ 274편 화학(차수·OH 손잡` 도 `·`=8 로 계산해야 200px 이 맞는다.

## 두 가지 해법

**A. 줄을 짧게** — 렌더러 설정에 의존하지 않는다. 어디서든 안전. 대신 카드가 세로로 길어진다(한 줄 ~11자).

**B. `%%{init}` 으로 폭 확대** — 카드가 가로로 넓어진다.

```
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart TB
```

**Notion 은 `%%{init}` 을 지원한다 (2026-08-13 실측).** 블록 첫 줄에 두면 된다. 400 으로 올린 뒤 각 `<br>` 구간을 384px 이하로 맞추니 카드 높이가 대략 절반이 됐다.

## `markdown-mermaid-writing` 스킬 규칙과의 관계

그 스킬은 `%%{init}` 을 금지한다 — **이유는 테마 오버라이드가 GitHub 다크모드를 깨뜨리기 때문**. `flowchart.wrappingWidth` 만 지정하면 `theme`/색을 건드리지 않으므로 그 사유에 해당하지 않는다. GitHub 에 올릴 문서면 그래도 A 를 쓰고, Notion 전용이면 B 가 낫다.

## 검사 스니펫

```python
def width(s):
    s = re.sub(r"<[^>]+>", "", s); t = 0
    for c in s:
        o = ord(c)
        wide = (0xAC00 <= o <= 0xD7A3 or 0x3130 <= o <= 0x318F
                or 0x2E80 <= o <= 0xA4CF or c in "→⇒≥≤≈×✗℃±−")
        t += 16 if wide else 8
    return t
# 노드 라벨을 <br> 로 쪼개 전부 통과시켜라. 한계의 96% 를 목표로.
```

## Notion mermaid 지원 실측 (2026-08-14)

| 타입 | 결과 |
|---|---|
| `flowchart` · `gantt` · `xychart-beta` · `radar-beta` | 정상 렌더 |
| `mindmap` | **실패** — `Cannot read properties of null (reading 're')` |
| `%%{init}` 지시자 (theme·themeVariables·타입별 config) | 정상 적용 |
| 코드블록의 HTML·JSON | **렌더 안 됨** — 문법 강조만. Notion 은 코드블록을 실행하지 않는다 |

mindmap 은 `id["텍스트"]` 형태를 빼고 순수 들여쓰기로 바꿔도 계속 실패했다. **대체는 `flowchart LR`** — 뿌리 1 + 갈래 N 으로 짜면 mindmap 과 같은 그림이 나오고 파서는 확실하다.

노션에서 그림이 되는 경로는 셋뿐: mermaid 코드블록 · 이미지 업로드(SVG/PNG) · `/embed` 외부 URL.

## gantt 글씨가 작은 건 폰트 문제가 아니다

`useMaxWidth: true`(기본) 면 mermaid 가 SVG **전체를 컨테이너에 맞춰 축소**한다. 1200px 차트가 700px 칸에 들어가면 0.58배 — `fontSize` 를 아무리 올려도 같이 줄어든다.

```
"gantt": {"useMaxWidth": false, "useWidth": 840, "fontSize": 18, "leftPadding": 96}
```

부수 함정 2개:
- **태스크 이름은 막대 안에 들어가면 안, 안 들어가면 밖**에 그려진다. 밖으로 나간 라벨은 오른쪽 공간이 없으면 왼쪽으로 튀어 축과 겹친다. → 막대 픽셀폭을 계산해 라벨을 그 안에 맞춰라 (840px / 69일 = 10.4px/일, 14일 막대 = 146px, 한글 18px ≈ 18px/자).
- today 마커가 차트 시작보다 과거면 **왼쪽 가장자리에 빨간 세로선**으로 붙어 에러처럼 보인다 → `todayMarker off`.
- 막대 색은 `done`/`active`/`crit` 상태 태그로만 바뀐다. 아직 시작 안 한 계획에 붙이면 거짓 표시가 되니, 색 변화는 섹션 배경 밴드(`sectionBkgColor`/`altSectionBkgColor`)로 주고 `crit` 은 진짜 관문(Go/No-Go)에만.

## 기본 노드와 색을 맞추려 하지 마라 — 스타일을 빼라

같은 문서의 다른 다이어그램에 있는 무채색 박스와 톤을 맞추려고 `classDef ... fill:#e8e8e8,stroke:#4a4a4a,stroke-width:2px` 를 손으로 넣었더니 테두리 두께·모서리가 계속 어긋났다. 그 박스들은 **classDef 가 안 붙은 mermaid 기본 노드**였다. `classDef` 와 `class` 선언을 지우니 픽셀 단위로 동일해졌다.

## 곁가지 — Notion `update_content` 로 노드 단위 치환

전체 페이지 `replace_content` 는 한글 손상 위험이 있다(과거 셋→셀, 곧→곷 사례). 다이어그램만 고칠 땐 노드 줄만 `old_str`/`new_str` 로 바꿔라. `old_str` 불일치면 호출 전체가 실패하므로 부분 손상이 안 생긴다.
