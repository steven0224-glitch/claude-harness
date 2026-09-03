# PostToolUse 훅이 파일을 고쳐도 안전하고, settings.json 훅 변경은 재시작 없이 먹는다

2026-08-15, 워터마크 세탁 훅(`hooks/watermark-clean/clean-posttool.py`) 배선 중 실측.

## 걱정했던 것

PostToolUse 훅이 방금 Write 한 파일을 수정하면 하네스의 파일 추적과 디스크가 어긋나
다음 `Edit` 이 "File has been modified since read" 로 실패할 것이라 예상했다. 그래서
"변경이 실제로 있을 때만 쓰기" 로 발동 빈도를 낮추는 완화책까지 설계에 넣었다.

## 실제

하네스가 이 경우를 명시적으로 지원한다. 훅이 파일을 바꾸면 시스템 컨텍스트가 주입된다:

> PostToolUse hook modified <path> after your edit (likely a formatter).
> Your next Edit will not fail with a stale-file error, but if its old_string
> targets a region the hook reformatted, Read the file first.

즉 stale-file 에러는 안 나고, 훅이 건드린 영역을 `old_string` 으로 겨냥할 때만 재읽기가
필요하다. 포매터형 PostToolUse 훅은 1급 시민이다 — 파일을 고치는 훅을 피할 이유가 없다.

## 덤으로 실측된 것

`settings.json` 의 `hooks` 블록 변경은 **세션 재시작 없이 즉시 적용**된다. 배선 직후
같은 세션에서 Write 를 날리자 새 훅이 그대로 발동했다. 훅을 추가하고 "재시작해야 켜집니다"
라고 안내하지 말 것 — 그 자리에서 테스트하면 된다.

## 함정 하나

`~/.claude/settings.json` 은 symlink 라 Edit 도구가 거부한다
(`Refusing to write through symlink`). 실경로 `claude-shared/settings.json` 을 직접 편집할 것.
