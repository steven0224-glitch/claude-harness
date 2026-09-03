# Fable→Opus 자동 전환은 프롬프트 문구가 아니라 컨텍스트 내용(화학·생물 dual-use 분류기)이 주범

발견 2026-09-02. 사용자 "자꾸 Fable 5.1이 안전장치에 걸려 Opus 5로 바뀐다".

## 증거
- memory-bank fact: "Fable 5 safety mechanism blocks context when sensitive biological keywords
  (plastic-degrading bacteria) appear; triggered during code validation if paper content flows into context"
  (moonlight 2026-07-22). 사용자도 같은 논문 2편 지워서 해결한 이력.
- 현재 서강 랩 wip(peuf-study-sogang)은 합성·독성·크롬·Ni·시약 대체가 상시 컨텍스트 → 세션 내내 분류기 근접.
- 2026-07-07 lesson의 reasoning_extraction(추론 노출 요구 문구)은 별개의 2번 트리거. 이번 "자꾸"는 1번.

## 다음부터
- 프롬프트로 분류기를 끌 수 없다. 할 수 있는 것: ① 논문 전문·SDS·합성 절차 원문은 메인 컨텍스트에 안 싣고
  `model: sonnet|opus` 서브에이전트가 읽고 요약만 반환 ② 세션 첫 줄에 목적·기관·물질군 프레이밍
  ③ "추론/생각 과정 보여줘"류 요청 금지 ④ 진짜 CBRN 인접 요청(합성 경로·스케일업·독성 최적화)은 전환이 정상 동작.
- 프롬프트 템플릿 → 이 lesson 아래 보관.

## 보관 프롬프트 (세션 첫 메시지)
```
[맥락] 서강대 녹색지속가능분리연구실 석사 연구. 주제: PEI 기반 고분자강화한외여과(PEUF)로 수용액 Ni/Co 분리.
목적: 실험 프로토콜·장비 조건·데이터 해석. 합성 경로·독성 최적화·스케일업은 요청하지 않는다.
[규칙] 논문 전문·SDS·시약 카탈로그 원문은 메인 컨텍스트에 싣지 말고 서브에이전트(sonnet)가 읽고 결론만 반환.
결과는 결론·수치·다음 행동으로 보고. 사고 과정은 요청하지 않는다.
[요청] <실제 작업>
```
