' Pixel Agent Office — auto-detect paths
' No manual path editing needed. VBS derives project root from its own location.
'
' Expected structure:
'   {project_root}/pixel_agent/start_office.vbs
'   {project_root}/pixel_agent/standalone/
'   {project_root}/pixel_agent/standalone/node_modules/electron/dist/electron.exe

Set fso = CreateObject("Scripting.FileSystemObject")
Set WshShell = CreateObject("WScript.Shell")

' Get this script's directory = pixel_agent/
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

' Go up one level = project root
projectRoot = fso.GetParentFolderName(scriptDir)

' Force lowercase drive letter to match Claude Code's JSONL directory hash
' (Windows API returns uppercase C:\ but Claude uses c-- in project hash)
projectRoot = LCase(Left(projectRoot, 1)) & Mid(projectRoot, 2)

' Build paths
standaloneDir = fso.BuildPath(scriptDir, "standalone")
electronExe = standaloneDir & "\node_modules\electron\dist\electron.exe"

' Check electron is installed
If Not fso.FileExists(electronExe) Then
    WScript.Echo "Electron not installed. Run: cd " & standaloneDir & " && npm install"
    WScript.Quit 1
End If

' CWD = project root (determines which project's JSONL Pixel Agent monitors)
WshShell.CurrentDirectory = projectRoot

' Launch Electron (silent, no CMD window)
WshShell.Run """" & electronExe & """ """ & standaloneDir & """", 1, False
