# Fable 5: 외부 팁은 Anthropic docs 재포장 — 적용 전 매핑, 중복이면 편집 금지

상황: 바이럴 X 글(@0xMoysei "Master Claude With Fable 5: 6 Rules")을 "내 시스템에 적용" 요청받음.

발견: 8개 규칙 중 6개가 이미 커버됨.
- rule 3(effort)·6(추론노출 금지) → CLAUDE.md §2, §1 line14 + sibling lesson.
- rule 2(assess≠act)·4(act, 과계획 금지)·5(prove it) → Fable 5 base 시스템 프롬프트가 이미 강제.
- rule 1(why 템플릿)·8(promo) → config 아님(사용자 프롬프트 습관 / 홍보).
- rule 7(subtraction) → CLAUDE.md 이미 감량 완료, 삭제 후보 없음.
→ 추가 편집 = 재비대화(=rule7 위반) + base 프롬프트 중복. **편집 안 함이 정답.**

원인: 이런 팁 글들은 Anthropic 공식 Fable 5 prompting/effort docs의 재포장. 그 docs는 이미
`2026-07-07-fable5-prompting.md`로 증류해둠. 그래서 새 정보 0.

다음부터:
- 외부 Fable 5/모델 팁 적용 요청 → 먼저 현재 CLAUDE.md + lessons + base 프롬프트에 매핑.
  이미 있으면 편집 말고 커버리지만 보고. 없는 1~2개만 수술적으로.
- rule 7 self-audit(세션 회상형)는 **history 쌓인 뒤** 실행. 2026-07-07 기준 agentmemory가
  하루치·대부분 관측 0개라 `memory_reflect`가 0클러스터(usedFallback) 반환 → 무의미.
  관측치 수백 개 쌓이면 아래 프롬프트로 실행.

저장 — rule 7 self-audit 프롬프트(나중에 실행):
```
Reflect on my past Claude Code sessions to find the highest-impact improvements
to my setup. Cluster findings across sessions. Per cluster, decide: new skill,
new automation, a fix, or nothing. Write the candidates to a file.
Diagnosis only, no changes.
```

(config 아님, 프롬프트 습관 참고용)
- intent-first: "[큰 작업]을 [대상] 위해 함. 필요한 건 [결과]. 그 전제로: [실제 요청]."
- assess≠act: 질문/문제기술엔 보고만·행동 금지 → base 프롬프트가 이미 강제하므로 별도 추가 불필요.

감시 항목(수정 안 함, 발동 시에만): skill-creator/gptaku `comparator.md`,
constitutional-ai 스킬에 "Explain your reasoning" 있음 — on-demand 스킬이라 평소 무해,
Fable 5로 해당 스킬 실행 시 분류기 근접. 구조화 reasoning 필드라 raw CoT추출과는 다름.

출처: https://x.com/0xmoysei/status/2072808742274392194 (sibling lesson과 동일 원천: Anthropic Fable 5 docs)
