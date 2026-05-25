@echo off
:: Must be run as Administrator
echo ============================================
echo   Opening Firewall for LAN Access
echo   Run this ONCE as Administrator
echo ============================================
echo.

:: Allow port 3000 (Frontend)
netsh advfirewall firewall add rule name="Blueberry Frontend (3000)" dir=in action=allow protocol=TCP localport=3000
echo [OK] Port 3000 (Frontend) opened

:: Allow port 5000 (Backend)
netsh advfirewall firewall add rule name="Blueberry Backend (5000)" dir=in action=allow protocol=TCP localport=5000
echo [OK] Port 5000 (Backend) opened

echo.
echo ============================================
echo   DONE. Other computers on WiFi can now
echo   connect to this machine.
echo ============================================
echo.
pause
