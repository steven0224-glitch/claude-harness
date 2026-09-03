# Git Bash `sed -i` 는 CRLF 파일을 조용히 LF 로 바꾼다

발견 2026-09-02 (ARS 캐시 SKILL.md 플래그 삽입, verifier 검수에서 적발).

## 증상

한 줄 삽입(`sed -i '3a ...'`)만 했는데 백업과 plain `diff` 하면 **파일 전체가 바뀐 것**으로 나온다
(`1,600c1,601`). `diff --strip-trailing-cr` 로만 의도한 `3a4` 한 줄이 보인다.

## 원인

Git Bash(MSYS) 의 sed 가 CRLF 를 보존하지 않는다. 원본이 CRLF(Windows 에서 만든 파일·플러그인 캐시)면
편집 후 LF 로 통째 변환된다. 에러도 경고도 없다.

## 영향

- YAML/마크다운 로더에는 무해 — 게이트 런타임 거부는 정상 확인됐다.
- **"한 줄만 바꿨다" 는 주장의 증거가 오염된다.** 백업 diff 로 최소 변경을 증명하려는 검수가 실패한다.
- git 관리 파일이면 전체 파일이 modified 로 잡힌다.

## 대응

- 검수용 diff 는 `diff --strip-trailing-cr` 또는 `git diff --ignore-cr-at-eol`.
- 줄끝 보존이 필요하면 sed 대신 Python `io.open(..., newline="")` 로 읽고 쓴다
  (같은 세션에서 `_scoped` SKILL.md 편집은 이 방식이라 무사했다).
- 원본 줄끝 확인: `file <path>` 또는 `grep -c $'\r' <path>`.
