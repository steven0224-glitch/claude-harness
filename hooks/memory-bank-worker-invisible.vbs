' POPUP FIX 2026-08-01: generic no-console launcher for memory-bank background
' workers. Node's detached spawn makes a visible console on Windows even with
' windowsHide (lesson 2026-07-08 / HARD rule no-detached-spawn-js). wscript is a
' GUI-subsystem exe so it allocates no console at all, and Shell.Run with window
' style 0 starts the node worker with its console hidden. Same primitive as
' memory-bank-sync-invisible.vbs, which has run popup-free since 2026-07-08.
'
' Usage: wscript //B //Nologo memory-bank-worker-invisible.vbs <worker-file.js>
' The argument is a BARE FILENAME resolved under
'   %USERPROFILE%\.claude\plugins\memory-bank\scripts\
' Bare-name-only keeps the command line 100% ASCII (the profile path holds
' non-ASCII chars) and limits what this launcher can start.
'
' CALLERS MUST WAIT for this process to exit (spawnSync / await 'exit').
' libuv puts every non-detached child in a job with KILL_ON_JOB_CLOSE, so a hook
' that exits immediately kills wscript before it reaches Shell.Run (measured).
' The node worker started by Shell.Run is NOT in that job and does survive.
'
' ASCII-only on purpose: wscript reads .vbs as ANSI(CP949).
Dim sh, fso, home, nodeExe, target, arg
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
If WScript.Arguments.Count < 1 Then WScript.Quit 1
arg = WScript.Arguments(0)
If InStr(arg, "\") > 0 Or InStr(arg, "/") > 0 Or InStr(arg, "..") > 0 Then WScript.Quit 2
home = sh.ExpandEnvironmentStrings("%USERPROFILE%")
target = home & "\.claude\plugins\memory-bank\scripts\" & arg
If Not fso.FileExists(target) Then WScript.Quit 3
nodeExe = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
If Not fso.FileExists(nodeExe) Then nodeExe = "node"
sh.Run """" & nodeExe & """ """ & target & """", 0, False
