# pretty-mermaid(beautiful-mermaid)는 한글 라벨 폭을 글자 수로 센다 — 한글 SVG 렌더 금지

2026-08-14. `imxv/Pretty-mermaid-skills` 를 `~/.claude/skills/pretty-mermaid/` 에 설치하고
한글 스모크 테스트한 결과, 설정으로 못 고치는 결함 3개를 실측했다.

## 실측

```
flowchart TB
  A[가나다라마바사아자차]   → rect width="103.5"
  B[abcdefghij]           → rect width="103.5"
```

**한글 10자와 라틴 10자의 박스 폭이 같다.** 글자 수만 세고 CJK 2배 폭(전각)을 무시한다.
13px 폰트에서 한글 10자는 실제 ~130px 이 필요하므로 라벨이 박스 밖으로 넘친다.
라벨이 길수록 초과폭이 선형으로 커진다. ASCII 모드(`--format ascii`)도 같은 결함으로
박스 테두리 정렬이 깨진다.

`--font "Malgun Gothic"` 으로 못 고친다. 출력 SVG 가 폰트를
`@import url('https://fonts.googleapis.com/css2?family=Malgun%20Gothic...')` 로 불러오는데
Malgun Gothic 은 Google Fonts 에 없어 404 → `system-ui` 폴백. 폰트 옵션은 Google Fonts 에
있는 이름에만 유효하고, 오프라인·CSP 환경에서는 어떤 이름이든 로드되지 않는다.

## 한글과 무관한 결함 2개 (영문에서도 재현)

| 입력 | 출력 |
|---|---|
| `C["Quoted English"]` | 라벨에 따옴표가 `&quot;` 로 그대로 남는다 |
| `D[Line one<br>Line two]` · `<br/>` | 줄바꿈 안 되고 `&lt;br&gt;` 리터럴 |

즉 이 렌더러에서는 **따옴표 금지 · 멀티라인 라벨 불가**. 여러 줄이 필요하면 노드를 쪼갠다.

## 결론

- 한글 다이어그램은 **mermaid 코드블록 그대로 둔다.** Notion·GitHub·Obsidian 이 네이티브로
  렌더하고 거기서는 폭 계산이 정상이다(단 Notion 은 `wrappingWidth` 별도 이슈 —
  `2026-08-13-mermaid-korean-wrap-and-notion-init.md`).
- pretty-mermaid 는 **영문 단일라인 라벨 다이어그램의 SVG 산출**에만 쓴다.
- 이 판정은 `markdown-mermaid-writing/SKILL.md` 의 "Rendering Phase 1 to an image" 절에
  표로 박아 뒀다 — 재발견 금지.

## 재현

```bash
S=~/.claude/skills/pretty-mermaid
printf 'flowchart TB\n  A[가나다라마바사아자차]\n  A --> B[abcdefghij]\n' > /tmp/w.mmd
node $S/scripts/render.mjs --input /tmp/w.mmd --output /tmp/w.svg
grep -o '<rect[^>]*>' /tmp/w.svg | grep -o 'width="[0-9.]*"'
```
