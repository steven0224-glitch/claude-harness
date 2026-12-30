# Windows: Node `detached:true` 스폰 = 콘솔 팝업, windowsHide로 못 숨김

**날짜**: 2026-07-08 · **맥락**: memory-bank nodejs 팝업 3라운드 사가

## 법칙

Node.js `child_process.spawn(..., {detached: true})`는 Windows에서 **자식에게 새 콘솔창을 만들어준다**.
`windowsHide: true`를 같이 줘도 **안 숨겨진다** (detached의 CREATE_NEW_CONSOLE 계열 동작이 이김).
GUI 앱(claude.exe 등)에서 출발한 체인이면 그 콘솔창이 사용자 화면에 그대로 뜬다.

- 워커가 오래 돌면: 창이 몇 분 유지
- 워커가 즉시 종료하면: "한 번 켜졌다 꺼지는" 플래시 → 간헐적으로 보여서 원인 추적이 어려움

## 삽질 순서 (다시 하지 말 것)

1. 훅/워커 코드에 windowsHide 패치 → 실패
2. SDK 번들(execa 4싱크)에 windowsHide 주입 → 실패
3. LLM 호출 no-op (스폰 자체 제거) → 그 경로는 해결, but **detached 스폰이 남아있는 한 플래시 잔존**
4. 진짜 해결 = **detached 스폰을 없애거나 wscript(VBS)로 감싸기**

## 올바른 무창 백그라운드 스폰 (Windows)

```vbs
' wscript는 GUI 서브시스템 → 콘솔 없음. Shell.Run style 0 → 자식 콘솔 숨김 생성.
CreateObject("WScript.Shell").Run "...node.exe ...script.js", 0, False
```

훅 배선: `wscript //B //Nologo "path.vbs"` — Git Bash 경유해도 //B 안 망가짐 (실측).

**함정 2개**:
- VBS는 ANSI(CP949)로 읽힘 → UTF-8 한글 리터럴 깨짐 → **ASCII-only** + `%USERPROFILE%` 확장으로 우회
- 이 환경 `.claude/settings.json`·`hooks/`는 symlink → OneDrive `claude-shared` (2-PC 공유). Edit tool은 symlink 거부 → 실타깃 경로로 편집

## 진단 방법론 (재사용 가치)

- 창 가시성은 비대화형 pwsh에서 계측 불가 → **사용자 = 가시성 오라클**, 프로세스 스폰 카운트 = 계측 가능 대리지표
- 120ms 폴링 프로세스 로거(부모+커맨드라인+ms 타임스탬프) + 사용자 재현 → 타이밍 상관으로 범인 축소
- 최종 확증은 **용의 명령을 그대로 단독 실행** → 사용자에게 "떴어?" 1문 — 변인 하나짜리 재현이 제일 빠름
- "가끔만 뜬다" = 이벤트 트리거 힌트 (매 메시지 훅이면 매번 떠야 함 → 세션 경계 이벤트로 좁혀짐)
