' ==============================================================================
' AntiGravity Quota Monitor - Silent Background Launcher
' ==============================================================================
' 功能: 后台静默启动 sync_worker.js 守护进程，完全隐藏黑色控制台窗口 (0% CPU 待机)
' 特性: 路径自适应 (FSO.GetParentFolderName)，支持 WMI 跨会话进程脱离
' ==============================================================================

Option Explicit
Dim FSO, ScriptDir, TargetScript, WshShell

Set FSO = CreateObject("Scripting.FileSystemObject")
ScriptDir = FSO.GetParentFolderName(WScript.ScriptFullName)
TargetScript = FSO.BuildPath(ScriptDir, "sync_worker.js")

Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "node """ & TargetScript & """ --loop", 0, False
