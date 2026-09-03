' 2026-08-15: memory-bank 요약 백필 데몬의 콘솔 없는 런처.
' memory-bank-worker-invisible.vbs 와 같은 원리 — wscript 는 GUI 서브시스템이라
' 콘솔을 할당하지 않고, Shell.Run 창 스타일 0 이 node 를 숨긴 채 띄운다.
' Shell.Run 으로 뜬 node 는 호출자의 job object 밖이라 세션이 끝나도 살아남는다.
'
' 호출자는 이 프로세스가 끝날 때까지 기다려야 한다 (libuv KILL_ON_JOB_CLOSE).
' ASCII 전용 — wscript 는 .vbs 를 ANSI(CP949) 로 읽는다. 비ASCII 경로는
' ExpandEnvironmentStrings 로 런타임에 만든다.
Dim sh, fso, home, nodeExe, target
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
home = sh.ExpandEnvironmentStrings("%USERPROFILE%")
target = home & "\.claude\hooks\backfill-daemon.mjs"
If Not fso.FileExists(target) Then WScript.Quit 3
nodeExe = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
If Not fso.FileExists(nodeExe) Then nodeExe = "node"
sh.Run """" & nodeExe & """ """ & target & """", 0, False
