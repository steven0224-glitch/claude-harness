# 스킬 폴더 이름을 바꾸면 skill_sources.json 매핑이 조용히 영구 끊긴다

## 문제

`update_skills.ps1`(Claude_backup) 관리 대상 스킬을 리네임하면, 이후 upstream 업데이트에서
더 이상 갱신되지 않는다 — 에러도 경고도 없이.

## 원인

- `Sync-SkillsFromCache`가 upstream 소스 경로와 로컬 대상 경로를 **같은 문자열 하나**에서
  파생시킨다. local 이름과 upstream 이름을 분리하는 필드가 존재하지 않는다.
- `Reconcile-MappingPrune`은 로컬 폴더가 사라지면(=리네임) `skill_to_repo`의 해당 매핑
  항목을 **완전히 삭제**한다. 즉 리네임 한 번 = 영구 unlink.
- frontmatter provenance 필드는 우회책이 안 된다: 248개 스킬 중 2개만 그 필드를 갖고 있고,
  관리형 스킬 판단 로직이 애초에 그 필드를 참조하지 않는다.

## 재사용 룰

- 리네임 전에 `skill_sources.json`의 `skill_to_repo`에 그 이름이 있는지 grep 한 번.
  있으면 리네임 금지(또는 매핑도 같이 수정). 실측 시점 분포: 138 managed / 110 unmanaged.
- 안전한 대안은 **아카이브**(이름 불변): `skills\_archive\<name>\`으로 옮기면 등록만
  해제되고(레슨: skill-list-truncation) 이름이 그대로라, 복원 시 스크립트의 auto-detect가
  캐시 클론에서 이름 매칭으로 재연결한다.

## 관련

- 2026-07-27-skill-split-safety-mapping-not-git.md (같은 skill_sources.json 매핑, "분할" 관점 —
  판정 기준은 `.git` 유무가 아니라 매핑 등재 여부)
- 2026-07-27-skill-list-truncation-and-promotion.md (아카이브 메커니즘의 배경)
