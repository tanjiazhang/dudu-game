' 断层前线服务器守护脚本：隐藏窗口启动，若已在运行则跳过
Option Explicit
Dim sh, http, alive
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "D:\work\fpsgame"
alive = False
On Error Resume Next
Set http = CreateObject("WinHttp.WinHttpRequest.5.1")
http.SetTimeouts 800, 800, 800, 800
http.Open "GET", "http://127.0.0.1:4173/health", False
http.Send
If Err.Number = 0 And http.Status = 200 Then
  If InStr(http.ResponseText, """ok"":true") > 0 Then alive = True
End If
Err.Clear
On Error GoTo 0
If Not alive Then
  sh.Run """C:\sources\programs\nodejs\node.exe"" server.mjs --lan", 0, False
End If
