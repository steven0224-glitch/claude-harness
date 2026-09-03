# Windows: node 훅의 "빠른 반환 + 살아남는 백그라운드 작업" = settings.json→wscript (node 내부 스폰 아님)

**날짜**: 2026-07-23 · **맥락**: transcript-mirror SessionEnd 를 detach 실행으로 전환 (audit C1)

## 법칙

node 훅이 **즉시 반환하면서 오래 걸리는 작업(미러 ~1.9초)을 백그라운드로 넘기고 싶으면**,
node 안에서 자식을 스폰하지 말고 **settings.json 에서 wscript 무창 래퍼를 직접 배선**하라.
장수 부모(Claude Code)가 wscript 를 직접 실행하고, VBS 의 `Shell.Run(node..., 0, False)` 가
node 워커를 **독립 프로세스로 무창 실행**한다. memory-bank-sync-invisible.vbs 로 프로덕션 검증됨.

## 왜 node 내부 스폰이 안 되는가 (실측)

1. `spawn(..., {detached:true})` = Windows 콘솔 팝업. windowsHide 로 못 숨김.
   → HARD rule `no-detached-spawn-js`, lesson 2026-07-08-windows-detached-spawn-console.
2. `spawn(..., {stdio:'ignore', windowsHide:true}).unref()` (룰이 제시한 옵션 ②, detached 없음)
   = **부모 node 가 종료하면 자식도 죽는다**. probe 실측: sentinel 파일 안 생김.
   `process.exit(0)` 이든 자연 배수든 결과 동일 → process.exit 경합이 아니라 job kill-on-close 정황.
3. ~~node→wscript→node 조차 **부모 node 가 즉시 종료하면** 트리 kill 로 손자까지 죽는다(테스트 하네스 기준).~~
   ⚠️ **2026-08-01 정정 — 원인 귀속이 틀렸다.** 죽는 건 손자가 아니라 **기다려주지 않은 중간의 wscript** 다
   (libuv global job = KILL_ON_JOB_CLOSE → 훅이 먼저 끝나면 wscript 가 `Shell.Run` 전에 살해).
   훅이 `spawnSync('wscript', ...)` 로 **기다리면 손자는 완주한다**(실측). 전문: `2026-08-01-wscript-launcher-must-be-awaited.md`.
   → 훅이 stdin/stdout 을 써야 해서 wscript 직접 배선이 불가능할 때 쓸 수 있는 경로가 있다는 뜻.
4. 유일하게 사는 토폴로지 = **장수 부모가 wscript 를 직접 launch**. wscript 는 Shell.Run 으로
   node 를 독립 실행하고 빠지므로, 훅 호출 프로세스가 사라져도 워커는 독립적으로 완주.

## 적용

- settings.json SessionEnd: `node transcript-mirror.cjs` → `wscript //B //Nologo transcript-mirror-invisible.vbs`
  (VBS 가 `node transcript-mirror.cjs -v` 무창 실행). cjs 는 원본 미러 로직 그대로(원복).
- 실측: 훅 벽시간 **1.9초 → 23ms**. 백그라운드 미러 완주 확인(probe copy). 팝업 없음.
- SessionStart 배선은 그대로(스로틀된 인라인 미러 — 이미 충분히 빠름). 2PC 검증(wip)은 SessionStart
  트리거라 영향 없음.

## 함정 (2026-07-08 lesson 과 동일)

- VBS 는 ANSI(CP949)로 읽힘 → **ASCII-only** 로 쓰고 사용자 경로는 `%USERPROFILE%` 런타임 확장.
- `.claude/settings.json`·`hooks/` 는 symlink→claude-shared. Edit/Write 는 실타깃 경로로
  (`OneDrive/.../claude-shared/{settings.json,hooks/}`).

## 재사용 룰

"훅이 오래 걸리는 일을 백그라운드로 넘겨야 한다" → **settings.json wscript 래퍼**. node 내부 detach 금지.
테스트 시 주의: pwsh/Bash 도구는 명령 종료 시 트리 kill 이라 훅 자식 생존을 충실히 재현 못 함 —
부모를 살려둔 채(Start-Sleep) 검증하거나, 프로덕션 증명(memory-bank)에 기댈 것.
