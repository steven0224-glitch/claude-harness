# PowerShell 권한 룰은 pwsh-redirect 때문에 무효 — 파괴적 명령 게이트는 Bash 쪽만 잡힌다

맥락: 팁 27(권한 자율주행 안전벨트) 적용 중 `permissions.ask` 에
`PowerShell(Remove-Item -Recurse:*)` 를 넣으려다 중단.

## 왜 안 먹는가

`hooks/pwsh-redirect/pwsh-redirect.cjs` 는 PreToolUse 에서 `hookSpecificOutput.updatedInput`
으로 명령 전체를 `pwsh -NoLogo -EncodedCommand <base64>` 로 갈아끼운다(:23-27, :118).
권한 매칭은 이 **재작성 이후**의 명령 문자열을 본다. 그래서 원문에 있던 `Remove-Item` 은
base64 안으로 사라지고, `PowerShell(...)` 패턴 룰은 어떤 것도 매칭되지 않는다.

근거(정황, 직접 계측 아님): `settings.local.json` 에 사용자가 과거 승인한 PowerShell 항목이
`PowerShell(& "pwsh" -NoLogo -EncodedCommand JgAgACIA...)` 형태로 저장돼 있다 —
권한 프롬프트가 사용자에게 보여준 것이 이미 인코딩된 명령이었다는 뜻.

## 남은 구멍 2개

1. **PowerShell 툴 경로**: 위 이유로 allow/deny/ask 어느 것도 못 건다.
   rule-guard 매처도 `Bash|Edit|Write|MultiEdit` 라 PowerShell 을 안 탄다.
2. **Bash 경유 powershell**: `settings.local.json` 에 `Bash(powershell:*)` allow 가 있고,
   pwsh-redirect 는 PowerShell 툴만 매칭하므로 재작성도 안 된다 → 무조건 통과.

## 적용한 해법 (2026-08-14)

패턴 룰이 아니라 훅으로 갔다. 세 겹:

1. **PowerShell 툴** — `pwsh-redirect.cjs` 안에 게이트를 넣었다. 인코딩 **전에**
   `dangerReason(cmd)` 로 판정하고, 걸리면 `updatedInput` 과 함께
   `permissionDecision: "ask"` 를 반환한다. 재작성은 유지해서 한글/UTF-8 정상화를 잃지 않고,
   사용자가 base64 대신 원문을 보고 판단하도록 `permissionDecisionReason` 에 원문을 담는다.
   패턴 9종(Remove-Item -Recurse · rm/del 재귀 · rd /s · git push --force · git reset --hard ·
   git clean -f · 스케줄 작업 삭제 · 볼륨 포맷 · Set-ExecutionPolicy).
   끄기 `PWSH_GATE_OFF=1` · 검사 `node pwsh-redirect.cjs --selftest` (15 케이스).
2. **Bash 경유 powershell** — `settings.local.json` 의 `Bash(powershell:*)` allow 를 제거했다.
   우회 경로가 무조건 allow 면 게이트를 세운 의미가 없다. 이제 기본 프롬프트로 돌아간다.
3. **Bash 자체** — `permissions.ask` 7개
   (`rm -rf` / `rm -fr` / `git push --force` / `git push -f` / `git reset --hard` /
   `git clean -fd` / `schtasks /delete`).

일반화: **입력을 재작성하는 PreToolUse 훅이 있으면, 그 도구의 패턴 기반 권한 룰은 전부 무효다.**
게이트는 재작성 훅 안에, 재작성 직전에 놓아야 한다.

관련: [[2026-07-27-patch-caller-not-vendored-dist]] (재작성 계층이 뒤 단계의 판정을 무력화하는 같은 형태).

후속 (2026-10-12): 3번의 `permissions.ask` 는 prefix 매칭이라 `rm -r`·`rm -Rf`·`rm -f -r`·`rm --recursive`·`/bin/rm`·`\rm`·`sudo|xargs rm`·`find -delete` 를 놓친다. rule-guard 에 `"decision": "ask"` 를 추가하고 `rules/hard/ask-recursive-delete.json` 으로 메웠다(감지 정규식은 lazy-starter-kit `shell-command-guard.js` 이식, `git rm` 제외).
