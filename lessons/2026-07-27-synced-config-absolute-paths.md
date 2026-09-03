# 동기화되는 설정 파일에 절대경로를 저장하면 두 PC 중 한쪽이 조용히 깨진다

## 문제

moonlight-local의 `config.json`은 앱 폴더 안에 있고, 앱 폴더는 OneDrive에 있다. 즉 데스크탑과
노트북이 **같은 파일 하나**를 공유한다. 그 안에 이런 값이 들어 있었다:

```json
"obsidian_vault_path": "C:/Users/<desktop-user>/OneDrive/문서/Obsidian Vault",
"zotero_data_dir": "C:/Users/<desktop-user>\\Zotero"
```

`<desktop-user>`는 데스크탑 사용자명이다. 노트북 사용자명은 `<laptop-user>`. 저장한 PC에서는 맞고 다른 PC에서는
존재하지 않는 경로다. 설정 화면에서 고치면 이번엔 반대편이 깨진다 — **한 필드에 두 값을 넣을 수
없다는 게 문제의 본질**이다.

## 왜 안 보였나

이 노트북에는 `C:/Users/<desktop-user> → C:/Users/<desktop-user>` 정션이 걸려 있었다(2026-04-23 생성). 그래서
Obsidian 내보내기는 그냥 돌았다. 정션이 없는 새 PC에서만 터진다 — 즉 **환경이 버그를 가려주고
있었고, 감사에서 잡힌 건 우연히 Zotero 경로 쪽에 정션 대상 폴더가 없었기 때문**이다.

같은 감사에서 `C:/Users/<desktop-user>`를 재귀 탐색하다 명령이 타임아웃으로 죽었다. 정션을 따라가면
`C:/Users/<desktop-user>` 전체를 훑는다. **정션이 있는 트리에 `-Recurse`를 걸지 말 것.**

## 해결: 저장은 원본, 되짚기는 사용 시점

```python
def _rehome(p: str, home: Path = None) -> str:
    s = str(p or "").strip()
    if not s:
        return s
    raw = Path(s)
    if raw.is_dir():          # 이 PC에서 이미 열리면 손대지 않는다(정션 케이스가 여기)
        return s
    home = home or Path.home()
    try:
        tail = raw.relative_to(home.parent)      # <사용자명>\나머지
    except ValueError:
        return s                                  # C:\Users 밖이면 되짚을 근거가 없다
    if len(tail.parts) < 2:
        return s
    cand = home.joinpath(*tail.parts[1:])
    return str(cand) if cand.is_dir() else s      # 되짚은 자리에도 없으면 원래 값
```

핵심 세 가지:

1. **저장값은 절대 다시 쓰지 않는다.** 되짚은 값을 config에 되쓰면 이번엔 반대편 PC가 깨진다.
   `load_config()`가 아니라 사용처(내보내기·가져오기)에서만 부른다.
2. **없으면 원래 값을 돌려준다.** 오류 메시지가 사용자가 *설정한* 경로를 가리켜야 고칠 수 있다.
   되짚은 경로를 보여주면 "나는 저런 걸 넣은 적 없는데"가 된다.
3. **`home` 을 인자로 받는다.** `Path.home()`을 함수 안에서 직접 부르면 테스트가 실제 홈에
   의존한다. 기본값 주입 한 줄로 tempdir 6케이스가 전부 순수 단위테스트가 됐다.

## 곁가지: 검증 범위는 "이번에 바뀐 것"이어야 한다

같은 라우트에 별개 결함이 숨어 있었다. `PUT /api/config` 가 병합된 설정의 **모든** 경로 키를
검증해서, 볼트 경로만 바꾸려 해도 손대지 않은 낡은 Zotero 경로 때문에 400이 났다:

```
PUT {"obsidian_vault_path": ...} → 400 "경로가 존재하는 폴더가 아닙니다: C:/Users/<desktop-user>\Zotero"
```

사용자가 건드리지도 않은 필드 때문에 저장이 막히고, 에러 메시지는 엉뚱한 곳을 가리킨다.
`if key not in body: continue` 한 줄. **부분 갱신 라우트의 검증 루프는 요청 본문의 키를 돌아야
한다** — 병합 결과를 돌면 과거의 나쁜 값이 현재의 좋은 입력을 막는다.

## 같은 구조가 하네스 자체에도 있다 (2026-07-27 확인, 미조치)

`claude-shared/` 는 OneDrive로 두 PC가 공유하는데, **실행되는 파일 두 개**가 `<desktop-user>` 경로를
하드코딩하고 있다:

- `claude-shared/settings.json` — 훅 26개 전부 `C:/Users/<desktop-user>/...`
  (`pwsh-redirect`, `rule-guard`, `fablize-gate` 3종, `wip-status`, `transcript-mirror`,
  `cross-pc-guard` …)
- `claude-shared/statusline-badges.ps1:8-9` — ponytail·caveman 스테이터스라인 2개

노트북에서 도는 이유는 `C:/Users/<desktop-user> → C:/Users/<desktop-user>` 정션 하나뿐이다.
**정션을 지우면 훅 26개가 동시에 죽는다.** moonlight와 같은 결함이되 실패 시 앱이 아니라
하네스가 멈춘다.

무해한 축(손댈 것 없음): `transcripts/**`(기록물) · `plans/`·`lessons/`·`agents/_archive/`(산문,
경로를 설명만 함) · `active/DESKTOP-*.json`·`.migration-*-verified`(PC별 파일, 설계 의도).

**지금 고치지 않기로 한 이유**: 멀쩡히 돌고 있고, 훅 설정을 잘못 건드리면 세션이 시작조차
안 된다. 정션에 손댈 일이 생길 때 같이 처리한다 — `settings.json.bak-20260723-pre-fablize-gate`
백업 있음. 고칠 때는 절대경로 대신 `~`/`$CLAUDE_PROJECT_DIR` 확장.

## 재사용 룰

- 동기화(OneDrive/Dropbox/git)되는 설정에 **머신 고유 절대경로를 저장하지 말 것.** 불가피하면
  저장은 그대로 두고 읽는 쪽에서 되짚어라.
- 어떤 기능이 "왜 되지?" 싶게 돌면 정션·심링크·PATH 같은 **환경이 가려주고 있는지** 의심하라.
  가려진 버그는 새 환경에서만 터진다 — 즉 제일 나쁜 타이밍에 터진다.
- PATCH/부분 PUT의 검증 범위 = 요청에 담긴 키. 병합 결과 전체가 아니다.
- 정션이 있는 경로에 `Get-ChildItem -Recurse` 금지.

관련: [[2026-07-27-async-def-is-not-a-thread]](측정으로 확인한 뒤에 고치기),
`Projects/moonlight-local/app.py` `_rehome`, `tests/test_pure.py` `TestRehome`.

## 재발·조치 (2026-08-05, 노트북)

"미조치" 축의 마지막 실행 리터럴이던 **env 핀 3개**(`CLAUDE_PLUGIN_ROOT`·`NOTEBOOKLM_HOME`·
`OBSIDIAN_VAULT_PATH`)를 정리했다. 훅 26개는 그 사이 `$USERPROFILE`로 이미 수선돼 있었다
(훅 커맨드는 셸이 확장한다 — env 블록과 다른 계층).

교정 전 실측 2건:

1. **settings.json `env` 블록은 변수 확장을 안 한다.** `claude -p --settings` 프로브로
   `$USERPROFILE`·`%USERPROFILE%`·`${USERPROFILE}`·`~` 4문법 전부 리터럴 통과 확인
   (PLAIN 컨트롤 값은 정상 적용 — 죽은 프로브 아님). directory marketplace·statusLine과 동일.
   → 머신 중립화는 Public 정션 경유 외길.
2. **`CLAUDE_PLUGIN_ROOT` 핀은 값이 아니라 존재로 소비된다.** superpowers
   `hooks/session-start:41`이 `[ -n "${CLAUDE_PLUGIN_ROOT:-}" ]` 존재 검사로 하네스를 판별해
   Claude Code용 출력 포맷(`hookSpecificOutput`)을 고른다. 스킬 위치는 `dirname $0` 역산 —
   잘못된 경로가 핀돼 있어도 부트스트랩이 멀쩡했던 이유(2026-08-05 관측의 해명).
   값 교체는 안전, 제거만 금지(제거 시 else 분기 포맷으로 떨어지는데 Claude Code가 그걸
   읽는지 미검증).

조치: `Public/claude-shared/superpowers`(기존 정션 재사용) · `Public/notebooklm` ·
`Public/obsidian-vault`(신규 정션 2개, 노트북 생성·해석 확인 완료)로 교체.
백업 `settings.json.bak-20260805-envpins`. 데스크탑 반쪽은 `wip/desktop-public-junctions.md`.

이 건이 이 파일 룰의 재발 사례인 이유: <desktop-user> 리터럴 3개가 노트북에서 "되고 있었던" 건
`C:/Users/<desktop-user> → <laptop-user>` 정션(2026-04-23)이 가려줘서다 — moonlight 때와 같은 마스킹이
하네스 쪽에서 한 번 더 확인됐다.

**PS 프로필 3건도 같은 날 후속 조치**(동기화되는 OneDrive 프로필 — 같은 병의 세 번째 표본):
PS7 dot-source·ustrade-deploy 는 `$HOME` 치환(프로필은 스크립트라 실행 시 확장된다 — env 블록과
달리 가능), PS5.1 의 `NOTEBOOKLM_HOME=C:\notebooklm` 오버라이드는 조건부 rehome
(`C:\notebooklm` 있으면 유지, 없으면 `$HOME\notebooklm`) — 데스크탑 동작 불변, 노트북은
settings 핀과 수렴, 데스크탑이 `C:\notebooklm` 을 치우면 자동 수렴. 백업 3파일 `*.bak-20260805`.
검증: 새 pwsh 에서 `NOTEBOOKLM_HOME=C:/Users/<desktop-user>\notebooklm`, ustrade-deploy·notebooklm 함수
정의 확인(후자 = 새 dot-source 경로로 PS5.1 체인 로드 증명).

**후속 2 (같은 날): 무해축 정리 + 정션 은퇴.** 전수 스위프(설정·훅 내부·스케줄드 태스크·git/ssh·
Obsidian 앱 설정) 후 라이브 참조를 마저 치우고 **`C:/Users/<desktop-user> → <laptop-user>` 정션 자체를 제거**했다
(`rmdir` — `C:\Users` 직하 삭제는 관리자 필요, elevated 로 실행):

- 공유 settings.json: 원오프 allow 3건 삭제 · `Read(//c/Users/…/**)` 는 <laptop-user> 쌍 추가 ·
  `additionalDirectories` 에 <laptop-user> 3종 추가(<desktop-user> 3종은 데스크탑용 유지 — 노트북에선 dangling 무해).
- 로컬 settings.local.json 2파일: <desktop-user> 원오프 룰 10건 삭제.
- update-skills SKILL.md 4경로 `$HOME` 치환 · launch.json 1경로 <laptop-user> 치환 · .graphifyignore 주석.
- 기록물(transcripts·debug·plans·`.claude.json` projects 키·백업·`_archive`)은 그대로 —
  실행되지 않는 과거는 청소 대상이 아니다.

마스킹 층이 사라졌으므로 이후 어떤 <desktop-user> 리터럴 회귀도 노트북에서 **즉시 시끄럽게** 죽는다 —
"가려진 버그는 새 환경에서만 터진다" 항목이 이 머신에선 구조적으로 해소됐다.
잔존(불활성): PS5.1 의 `PYTHONPATH=C:\pylibs;...`·playwright 경로(노트북에 디렉터리 부재).
