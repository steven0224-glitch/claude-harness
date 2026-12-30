# UserPromptSubmit `prompt` 에 데스크탑 앱 wrapper 가 그대로 들어온다

## 문제
`hooks/self-improve/feedback-signal.cjs` 가 `^\s*<` 로 시작하는 prompt 를 통째로 건너뛰었다(task-notification·명령 echo 차단 목적). 그런데 데스크탑 앱(Code 탭)은
- 긴 붙여넣기를 `\n\n<pasted_content id="x">…</pasted_content id="x">` 로 감싸고
- 일부 턴(scratch 세션 첫 턴 등)에 `<system-reminder>…</system-reminder>` text 블록을 앞에 붙인다.
CLI 는 content 의 text 블록들을 `\n` 으로 이어 hook `prompt` 로 넘긴다. 그래서 붙여넣기와 함께 친 교정 문장도 같이 버려졌다. 2026-09-25 이후 user 프롬프트 709건 중 사용자 발화인데 건너뛴 것: `pasted_content` 5건 + `system-reminder` 접두 19건(그중 직접 친 텍스트 있는 것 15건).
비자명했던 이유: transcript 의 `last-prompt.lastPrompt` 에는 wrapper 가 없다(표시용으로 정제됨). 그래서 이것만 보면 hook 도 깨끗한 텍스트를 받는 것처럼 보인다.

## 접근
1. transcript(`~/.claude/projects/**.jsonl`)에서 `type:user` content 가 `<pasted_content` 로 시작하는 것을 셌다. 6건 모두 `entrypoint: claude-desktop` 이었고, 모양은 string 5건, `[system-reminder 블록, paste 블록]` 1건.
2. transcript 는 hook 입력을 직접 보여주지 않는다. 그래서 데스크탑 앱과 **같은 CLI 바이너리**로 같은 모양 메시지를 재생했다:
   `CLAUDE_CONFIG_DIR=<tmp> claude -p --input-format stream-json --output-format stream-json --verbose --no-session-persistence --settings <tmp>/settings.json < in.jsonl`
   settings 에는 probe hook 만 넣었다. probe 는 `prompt` 앞 80자를 로그로 남기고 `{"decision":"block"}` 를 반환한다. 그러면 모델 호출 없이 끝난다(`total_cost_usd: 0`, `num_turns: 0`). 임시 config dir 를 써서 사용자 settings·플러그인·실제 hook 은 로딩되지 않는다.
3. hook 사본은 임시 트리 `tree/hooks/self-improve/` 에 뒀다(`__dirname` 기준 `../../signals`). 실제 `signals/feedback.jsonl` 은 전후 shasum 만 비교했다.

## 안 간 길
- `--bare`: `--settings` 로 넣은 hook 까지 건너뛴다(help 문구 "skip hooks (those defined in settings…)").
- 실제 `settings.mac.json` 에 로깅 hook 임시 등록: 2-PC 공유 설정을 건드려야 하고, 사용자가 직접 붙여넣어야 재현된다. 재생 방식이 같은 바이너리라 충분했다.
- `^\s*<pasted_content` 만 예외 처리: `system-reminder` 접두(19건)가 그대로 남는다. 근본 원인은 "앞머리 `<` = 시스템" 이라는 가정 자체다.

## 결정 근거
wrapper 를 **제거한 뒤** 남은 텍스트에 기존 `<` skip 을 적용했다. 이렇게 하면 task-notification 과 명령 echo 는 그대로 걸리고, 붙여넣은 본문(에이전트 보고서·CLAUDE.md 본문)은 PATTERNS 오탐 대상에서 빠진다. 닫는 태그는 백레퍼런스 `<\/pasted_content\1>` 로 같은 id 를 맞춘다. 그래서 본문 안에 다른 id 의 닫는 태그가 있어도 잘리지 않는다. `snippet` 도 직접 친 텍스트 기준으로 바꿨다. `harvest-signals.cjs:44` 가 이걸 보고서에 쓰는데, 붙여넣기에는 비밀값이 들어올 수 있다(실제 사례: SECRETS zip 안내문).

## 재사용 룰
UserPromptSubmit hook 이 prompt 의 앞머리 문자로 "시스템 vs 사용자" 를 가르면, 데스크탑 wrapper(`pasted_content`·`system-reminder`)를 먼저 벗긴 다음 판정한다.
안 통하는 조건: 닫는 태그가 없는 wrapper. 이때는 `<` 로 시작하는 그대로 남아 건너뛰게 되는데, 이건 의도한 fail-safe 다.

## 검증
- 직접 stdin 14케이스 ALL PASS(scratchpad `check.cjs`, 커밋 안 함): paste+교정 기록, paste 본문만 교정이면 미기록, task-notification·명령 echo·reminder+task-notification 미기록, 잘못된 JSON 이면 `{}` 반환(fail-open).
- CLI 재생 E2E: 수정 전 사본은 대조군 C 1건만 기록. 수정 후 사본은 A(string paste)·B(reminder+paste)·C 3건 모두 `snippet:"그게 아니라 다시 해"` 로 기록.
- 실제 `claude-shared/signals/feedback.jsonl` shasum `7967d630ff9cc3ba` / 94줄 변화 없음.

관련: `2026-07-23-claude-code-hook-input-vs-output-and-json-replacer.md`, `2026-10-08-headless-claude-p-cost-latency-bare-loses-auth-alias-only-models.md`
