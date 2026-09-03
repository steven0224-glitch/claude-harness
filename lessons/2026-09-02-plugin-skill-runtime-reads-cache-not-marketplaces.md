# 플러그인 스킬 런타임 읽기 경로는 marketplaces\ 가 아니라 cache\<plugin>\<version>\skills\

발견 2026-09-02 (ARS 자동 발화 차단 2·3차).

## 증상

`plugins\marketplaces\<repo>\<skill>\SKILL.md` 를 편집해도 런타임 동작이 하나도 안 바뀐다.
프론트매터를 넣든 본문을 지우든 무효. 에러도 안 난다 — **조용한 미적용**.

## 원인

CLI 가 실제로 로드하는 사본은 마켓플레이스 체크아웃이 아니라 설치 캐시다:

```
C:/Users/<you>\.claude\plugins\cache\<plugin>\<plugin>\<version>\skills\<skill>\SKILL.md
```

ARS 실경로 (2026-09-02):
`plugins\cache\academic-research-skills\academic-research-skills\3.21.1\skills\deep-research\SKILL.md`

`marketplaces\` 는 소스 체크아웃일 뿐 로드 대상이 아니다.

## 판별법

스킬을 한 번 호출해 게이트/에러 메시지에 찍히는 **로드 경로**를 본다.
2차 시도 때 SKILL.md 전문이 그대로 로드되면서 경로가 `cache\` 로 찍혀 확정됐다.
"편집했는데 안 먹네" 를 설정 문제로 오진하기 전에 로드 경로부터 확인할 것.

## 함정 — 캐시는 영구적이지 않다

플러그인 업데이트가 캐시 디렉터리를 통째로 갈아치운다. 버전이 올라가면
(`3.21.1` → 그 다음) 편집은 사라진다. **영구 해법 아님.**

### 재적용 절차

```bash
# 1. 현재 설치 버전의 캐시 경로 찾기
ls ~/.claude/plugins/cache/academic-research-skills/academic-research-skills/

# 2. 백업 후 4행에 플래그 삽입 (프론트매터 안, --- 닫기 전)
cp <path>/SKILL.md <path>/SKILL.md.bak-$(date +%Y%m%d)-pre-dmi
# frontmatter 에 한 줄:  disable-model-invocation: true

# 3. 검증 — 목록으로 판정하지 말 것. Skill 도구로 1회 호출:
#    "cannot be used with Skill tool due to disable-model-invocation" 나오면 성립.
#    SKILL.md 본문이 로드되면 실패.
```

⚠️ 검증 시 스킬 이름을 슬래시와 함께 줄 맨앞/공백 뒤에 쓰지 말 것 —
`(?<!\S)/<name>(?=$|\s)` 매치 시 그 턴 한정 게이트가 열려 검증이 오염된다.

관련: [[2026-09-02-skilloverrides-does-not-apply-to-plugin-skills]]

## 후속 (2026-09-02) — 캐시 의존 끊기

ARS 알맹이 실사 결과, 34개 후보 파일 중 실제 공백은 소수였다.
서강 스코프드 35개 스킬 코퍼스(2.2MB)가 PRISMA 65 · meta-analysis 148 · EQUATOR 136 ·
RoB 22 · 스크리닝 71건으로 이미 커버. `insane-research` 단독 대비로만 보면 공백이 과대평가된다.

편입한 5개는 `_scoped/` 실디렉터리에 복사했으므로 **플러그인 업데이트가 캐시를 덮어도 무관**하다.
캐시 편집(차단 플래그)은 여전히 재적용이 필요하지만, 지식 자산은 더 이상 캐시에 묶여 있지 않다.
