Set oShell = CreateObject("WScript.Shell")
Set oFSO = CreateObject("Scripting.FileSystemObject")

Dim base
base = "C:\Users\Zura\Desktop\Geoblueberry-traceability-pg"

' Kill existing servers on ports 3001 and 5000
oShell.Run "cmd /c for /f ""tokens=5"" %p in ('netstat -ano ^| findstr "":3001 "" ^| findstr LISTENING') do taskkill /PID %p /F", 0, True
oShell.Run "cmd /c for /f ""tokens=5"" %p in ('netstat -ano ^| findstr "":5000 "" ^| findstr LISTENING') do taskkill /PID %p /F", 0, True

WScript.Sleep 1000

' Start Backend (hidden window, log to file)
oShell.Run "cmd /c cd /d """ & base & "\backend"" && py run.py >> """ & base & "\logs\backend.log"" 2>&1", 0, False

WScript.Sleep 3000

' Start Frontend in LAN mode (hidden window, log to file)
oShell.Run "cmd /c cd /d """ & base & "\frontend"" && npm run dev:lan >> """ & base & "\logs\frontend.log"" 2>&1", 0, False

WScript.Sleep 5000

' Detect WiFi IP
Dim sIP
Dim oExec
Set oExec = oShell.Exec("cmd /c netsh interface ip show address ""Wi-Fi"" | findstr ""IP Address""")
Dim sOut
sOut = oExec.StdOut.ReadAll()
' Extract IP: line looks like "   IP Address:     192.168.0.5"
Dim parts
parts = Split(sOut, ":")
If UBound(parts) >= 1 Then
    sIP = Trim(parts(UBound(parts)))
End If

' Open local browser
oShell.Run "http://localhost:3001"

' Show LAN address in a small popup
If sIP <> "" Then
    MsgBox "Servers started!" & vbCrLf & vbCrLf & _
           "This computer:   http://localhost:3001" & vbCrLf & _
           "Other computers: http://" & sIP & ":3001", _
           vbInformation, "Geoblueberry Traceability - LAN"
Else
    MsgBox "Servers started!" & vbCrLf & vbCrLf & _
           "This computer: http://localhost:3001" & vbCrLf & _
           "(Could not detect WiFi IP — check Wi-Fi connection)", _
           vbExclamation, "Geoblueberry Traceability - LAN"
End If
