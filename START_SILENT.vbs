Set oShell = CreateObject("WScript.Shell")
Set oFSO = CreateObject("Scripting.FileSystemObject")

Dim base
base = "C:\Users\Zura\Desktop\Geoblueberry-traceability-pg"

' Ensure logs folder exists
If Not oFSO.FolderExists(base & "\logs") Then
    oFSO.CreateFolder(base & "\logs")
End If

' Kill existing servers on ports 3001 and 5000
oShell.Run "cmd /c for /f ""tokens=5"" %p in ('netstat -ano ^| findstr "":3001 "" ^| findstr LISTENING') do taskkill /PID %p /F", 0, True
oShell.Run "cmd /c for /f ""tokens=5"" %p in ('netstat -ano ^| findstr "":5000 "" ^| findstr LISTENING') do taskkill /PID %p /F", 0, True

WScript.Sleep 1000

' Start Backend (hidden window, log to file)
oShell.Run "cmd /c cd /d """ & base & "\backend"" && py run.py >> """ & base & "\logs\backend.log"" 2>&1", 0, False

WScript.Sleep 3000

' Start Frontend (hidden window, log to file)
oShell.Run "cmd /c cd /d """ & base & "\frontend"" && npm run dev >> """ & base & "\logs\frontend.log"" 2>&1", 0, False

WScript.Sleep 5000

' Open browser
oShell.Run "http://localhost:3001"
