# Bash 툴 heredoc 안 파이썬 인라인 — 따옴표·역슬래시·`\u` 슬립으로 SyntaxError 반복

2026-09-02, PEUF 감사 조치 2~6 문서 일괄 패치 중 3회 실패. 관련: [[2026-08-02-vm-ssh-quoting-ps51-bom]] · [[2026-07-09-hook-stdin-test-escaping]].

## 증상
`python - <<'EOF' ... EOF` 로 수십 줄 치환 스크립트를 인라인 실행 → SyntaxError 3종:
1. 파이썬 문자열 안 `'` (한글 본문에 섞인 작은따옴표·아포스트로피)
2. Windows 경로 raw string 이 역슬래시로 끝남 (`r"...\"`)
3. 일반 문자열 안 본문 텍스트에 `\u` 가 들어감 (`"...\u..."` → unicode escape 해석)

## 규칙
- 치환 대상 텍스트가 한글·특수문자·경로를 포함하면 **10줄 넘는 파이썬은 인라인 금지** — scratchpad 에 `.py` 로 Write 후 `python <file>` 실행. 실패 시 줄번호가 나오고 재수정이 한 곳.
- 경로는 forward slash. 본문 리터럴은 triple-quoted 로 두고 이스케이프 없음 확인.
- old/new 쌍이 많으면 스크립트가 **매칭 0건을 실패로 보고**하게(silent no-op 방지, [[2026-08-26-audit-reflection-check-by-grep-signature]]).
