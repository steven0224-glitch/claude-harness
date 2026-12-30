' POPUP FIX 2026-07-08: launch memory-bank sync with NO console window.
' Node's detached:true spawn creates a visible console on Windows even with
' windowsHide:true (proven on this machine). wscript is a GUI-subsystem exe,
' and Shell.Run with window style 0 creates the node console hidden.
' ASCII-only on purpose: wscript reads .vbs as ANSI(CP949); UTF-8 Korean
' literals would break, so the user path comes from %USERPROFILE% instead.
' Arguments are forwarded (memory-bank-refresh.cjs passes --skip-summaries).
Dim sh, home, args, i
Set sh = CreateObject("WScript.Shell")
home = sh.ExpandEnvironmentStrings("%USERPROFILE%")
args = ""
For i = 0 To WScript.Arguments.Count - 1
  args = args & " " & WScript.Arguments(i)
Next
sh.Run """C:\Program Files\nodejs\node.exe"" """ & home & "\.claude\hooks\memory-bank-sync-multi.mjs""" & args, 0, False
