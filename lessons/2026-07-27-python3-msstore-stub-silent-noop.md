# Windows `python3` = MS Store 스텁 — `command -v` 가드를 통과하고 조용히 아무것도 안 함

## 문제
외부 스킬(book-to-skill)을 `~/.claude/skills/`에 클론했더니, SKILL.md 안의 표준 인터프리터 가드가 이 PC에서 무력화됨:

```bash
PYTHON_BIN="${PYTHON_BIN:-python3}"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  PYTHON_BIN="python"
fi
```

`C:\Users\<user>\AppData\Local\Microsoft\WindowsApps\python3` 가 PATH에 **존재**한다. 그래서 `command -v python3` 는 성공 → 폴백 안 탐. 그런데 이건 실제 인터프리터가 아니라 Microsoft Store 앱 실행 스텁이다.

비자명했던 핵심: **스텁이 exit 0 을 반환한다.**
- `python3 -c "print('ALIVE')"` → stdout 에 `Python`, **exit=0**, 스크립트는 실행 안 됨
- `python3 -c 'print(42)'` → stdout 빈 문자열, exit=0

즉 실패가 실패로 안 보인다. 추출 스크립트가 "성공"으로 끝나고 산출물만 비어 있어서, 에이전트가 빈 텍스트를 정상 결과로 믿고 다음 단계로 진행한다. 조용한 오염.

진짜 인터프리터는 `python` / `py` → `C:\Python314\python.exe` (3.14.4).

## 접근
1. 심증 확보: `command -v python3` 가 WindowsApps 경로를 뱉음 → 스텁 의심.
2. **존재가 아니라 동작으로 판별.** exit code 도 못 믿으므로 출력값을 대조:
   ```bash
   if [ "$("$PYTHON_BIN" -c 'print(42)' 2>/dev/null | tr -d '\r\n')" != "42" ]; then
     PYTHON_BIN="python"
   fi
   ```
   `tr -d '\r\n'` 필수 — Windows CRLF 때문에 그냥 비교하면 진짜 python 도 FAIL 로 떨어진다.
3. 두 인터프리터 모두에 대조 실행해 PASS/FAIL 확인 후 SKILL.md 2곳 패치.
4. 실제 파일로 종단 스모크(추출 → chapters 2 detected, full_text.txt/metadata.json 생성 확인).

## 안 간 길
- **`python3` → `python` 로 단순 치환**: 버림. 스킬이 크로스 플랫폼(Copilot CLI/Amp/Linux)용이고, 리눅스엔 `python` 이 없는 배포판이 흔하다. 기본값은 `python3` 로 두고 **판별만 강화**하는 게 이식성 보존.
- **exit code 기반 가드(`$PYTHON_BIN -c pass; [ $? -eq 0 ]`)**: 버림. 스텁이 exit 0 → 못 걸러냄. 이 함정의 본체가 정확히 이것.
- **WindowsApps 경로 문자열 매칭으로 배제**: 버림. 경로 이름에 의존 = 취약. 동작 대조가 원인 무관하게 옳다.
- **MS Store 스텁을 시스템에서 제거**(설정 > 앱 실행 별칭 끄기): 안 함. 전역 부작용이고, 다른 PC/재설치 후 재발한다. 스킬 쪽 가드를 고치는 게 국소적.

## 결정 근거
- 이 함정은 **book-to-skill 고유가 아니다.** `python3` 를 기본으로 쓰는 모든 외부 스킬·스크립트가 이 Windows 박스에서 같은 방식으로 조용히 죽는다. 새 외부 스킬 클론 시 `grep -n python3` 로 먼저 훑을 것.
- 패치 대상이 vendored 클론이라 `git pull` 시 날아간다 — 업데이트 후 재적용 필요. (같은 재적용 패턴: [[2026-07-08-onedrive-claude-config-sharing]])
- 일반 원칙: 외부 도구의 "존재 확인" 가드는 **존재가 아니라 관측된 출력**으로 검증한다. exit code 는 스텁·래퍼·셸 리다이렉트에서 거짓말을 한다.

## 관련
- 설치 위치: `~/.claude/skills/book-to-skill/SKILL.md` (line ~154, ~539)
- 이 PC 실제 인터프리터: `C:\Python314\python.exe` — `python`, `py` 로 접근
