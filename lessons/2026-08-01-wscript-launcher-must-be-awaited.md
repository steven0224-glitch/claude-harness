# Windows: node 훅이 wscript 무창 런처를 쓸 땐 **wscript 종료를 기다려야** 한다 (spawnSync)

**날짜**: 2026-08-01 · **맥락**: memory-bank fact 추출 3주 두절 복구 (2026-07-08 팝업 수정의 부수 피해)

## 법칙

`node 훅 → wscript → node 워커` 토폴로지는 **된다**. 단, 훅이 wscript 를 **`spawnSync`(또는 `exit` 이벤트 await)로 기다려야** 한다.
`spawn` 후 곧바로 `process.exit()` 하면 워커가 **아예 안 뜬다**.

이유: libuv 는 `detached` 아닌 자식을 전부 자기 global job object 에 넣고, 그 job 은 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 다.
부모 node 가 죽으면 job 이 닫히며 **wscript 가 스크립트 엔진 부팅 중에 살해**된다 — `Shell.Run` 에 도달하지 못한다.
반면 `Shell.Run` 이 만든 손자 node 는 그 job 소속이 아니라(silent breakaway) **부모·조부모가 다 죽어도 완주**한다.
즉 취약한 건 손자가 아니라 **중간의 wscript** 였다.

## 실측 (probe: `C:\Users\Public\factprobe\`, 머신 로컬)

장수 부모(Claude Code 대역) → 훅 node → ... 구조로, 하네스 트리 kill 을 배제하려고 러너를 살려둔 채 폴링.
런처 VBS 가 `Shell.Run` **직전에** breadcrumb 파일을 써서 "wscript 가 실행됐는가"와 "워커가 살았는가"를 분리 측정.

| case | 훅이 하는 일 | wscript 가 Shell.Run 도달 | 워커(6초 후) |
|---|---|---|---|
| A1 | `spawn(wscript)` + 즉시 `exit` | **NO** | DIED |
| A2 | `spawnSync(wscript)` (344ms 대기) + `exit` | YES | **SURVIVED** |
| B | `spawn(node,{stdio:'ignore'}).unref()` + 즉시 `exit` | n/a | DIED |

A2 의 워커는 `SESSION_ID`/`CWD` env 도 정상 수신 — **env 는 node → wscript → Shell.Run 자식으로 상속된다**.
비용은 훅당 ~200-350ms(첫 wscript 는 엔진 콜드스타트 포함).

## 팝업 검증 (추측 아님)

`user32!EnumWindows` + `IsWindowVisible` 로 node/wscript/conhost/cmd 소유 가시 창을 8초간 31회 폴링 —
워커가 살아있던 6초 구간 내내 **신규 가시 창 0개**. (`C:\Users\Public\factprobe\window-check.ps1`)

## 2026-07-23 lesson 정정

`2026-07-23-node-hook-background-spawn-wscript.md` 의 "node→wscript→node 조차 트리 kill 로 손자까지 죽는다"는
**원인 귀속이 틀렸다**. 손자는 안 죽는다 — 기다리지 않은 wscript 가 죽은 것이고, `spawnSync` 로 해결된다.
같은 이유로 HARD rule `no-detached-spawn-js` 의 대안 ②(`detached 없이 stdio:'ignore'+unref`)는 **동작하지 않는다**(case B).

## 재사용 룰

훅이 백그라운드 작업을 넘길 때:
1. 훅이 stdin/stdout 을 안 쓰면 → `settings.json` 에서 **wscript 를 직접 배선**(제일 단순, 2026-07-23 결론 유지).
2. 훅이 stdin(session_id)이나 stdout(컨텍스트 주입)을 써야 하면 → 훅 본체는 `node` 로 배선하고,
   **훅 안에서 `spawnSync('wscript', ['//B','//Nologo', launcher.vbs, '<worker>'])`**. `wscript` 를 fire-and-forget 하지 말 것.
