' Pixel Agent Office — 停止辦公室（靜默模式）
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "taskkill /F /IM electron.exe", 0, True
