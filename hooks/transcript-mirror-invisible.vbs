' transcript-mirror SessionEnd launcher -- run the mirror with NO console window.
' Wired in settings.json SessionEnd as: wscript //B //Nologo <this>.
' Why: the synchronous in-hook mirror (~1.9s, 7400+ files) got "Hook cancelled"
' under concurrent headless `claude -p` -> returncode != 0 (audit C1, 2026-07-23).
' This launcher returns immediately; the mirror runs detached in the background.
' Why wscript (not node detached:true): Node detached spawn pops a visible console
' on Windows and windowsHide can't hide it (lesson 2026-07-08). wscript is a
' GUI-subsystem exe, and Shell.Run with window style 0 launches node hidden.
' ASCII-only on purpose: wscript reads .vbs as ANSI(CP949); UTF-8 Korean literals
' would break, so the user path is expanded from %USERPROFILE% at runtime.
Dim sh, home
Set sh = CreateObject("WScript.Shell")
home = sh.ExpandEnvironmentStrings("%USERPROFILE%")
sh.Run """C:\Program Files\nodejs\node.exe"" """ & home & "\.claude\hooks\transcript-mirror\transcript-mirror.cjs"" -v", 0, False
