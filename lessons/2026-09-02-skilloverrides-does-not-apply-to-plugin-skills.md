# settings.json 의 skillOverrides 는 플러그인 출처 스킬에 적용되지 않는다

발견 2026-09-02 (ARS 자동 발화 차단 1차 실패 분석). CLI 2.1.215.

## 증상

`settings.json` 에 아래를 넣어도 플러그인 스킬이 계속 모델 자동 발화된다:

```json
"skillOverrides": {
  "academic-research-skills:deep-research": "user-invocable-only"
}
```

에러 없음, 경고 없음. 완전한 no-op.

## 원인 (번들 코드 분석)

오버라이드 조회 함수 `WOe()` 가 조회 **전에** 조기 탈출한다:

```js
if (e.type !== "prompt" || e.source === "plugin") return "on"
```

`source === "plugin"` 이면 skillOverrides 를 아예 읽지 않고 "on" 반환.
즉 skillOverrides 는 개인/프로젝트 스킬 전용이다.

## 대안

플러그인 스킬 차단은 SKILL.md 프론트매터 `disable-model-invocation: true`.
단, 편집 대상은 캐시 사본이어야 한다 —
[[2026-09-02-plugin-skill-runtime-reads-cache-not-marketplaces]]

## 두 경로는 거부 문자열이 다르다 — 판별 지표

| 경로 | 거부 문자열 |
|---|---|
| frontmatter | `... cannot be used with Skill tool due to disable-model-invocation` |
| skillOverrides | `... in skillOverrides settings` |

## 판정 프록시 주의

`disable-model-invocation` 은 **Skill 도구 호출 시점 게이트**지 목록 필터가 아니다
(번들 분석 기준). 따라서 "available skills 목록에서 사라졌는가" 로 판정하면 안 된다 —
1·2차 검증이 이 프록시 때문에 오판했다. 유일한 증거는 실제 호출 시 거부 문자열.

⚠️ 다만 2026-09-02 3차 검증 세션에서는 목록에도 안 나타났다(ARS 3개만 등록).
목록 동작은 버전에 따라 다를 수 있으니 **여전히 호출로 판정**할 것.

## 적용 이력 (2026-09-02)

- `deep-research` — frontmatter 플래그 삽입, **런타임 거부 확인됨**.
- `academic-pipeline` — 같은 절차로 플래그 삽입, **같은 세션에서 런타임 거부 확인됨**.
- `settings.json` 의 `skillOverrides` 블록 4줄 제거(사문 확정).
  백업 `settings.json.bak-20260902-pre-skilloverrides-removal`.

### 게이트는 세션 시작이 아니라 Skill 호출 시점에 파일을 읽는다

처음엔 "다음 세션에서 발효"로 추정했지만 실측으로 뒤집혔다.
`academic-pipeline` 은 플래그를 삽입한 바로 그 세션에서, 재시작 없이 거부됐다.
즉 프론트매터 편집은 **즉시 발효**한다 — 검증하려고 세션을 재시작할 필요 없다.
(available skills 목록은 세션 시작 시 스냅샷이라 갱신이 안 될 수 있지만,
 애초에 목록으로 판정하면 안 된다.)
