@echo off
title Geoblueberry Traceability - LAN Mode (Georgian UI)
echo ============================================
echo   Geoblueberry Traceability - LAN MODE
echo   Georgian UI (Multiple computers on WiFi)
echo ============================================
echo.

:: Get WiFi IP specifically (avoids picking up VM/WSL virtual adapters)
for /f "tokens=2 delims=:" %%a in ('netsh interface ip show address "Wi-Fi" ^| findstr "IP Address"') do (
    set RAW_IP=%%a
)
:: Trim leading space from IP
for /f "tokens=1" %%b in ("%RAW_IP%") do set LAN_IP=%%b

echo Detected LAN IP: %LAN_IP%
echo.

:: Kill any existing servers on ports 3001 and 5000 (clean start)
echo Stopping any existing servers on ports 3001 and 5000...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3001 " ^| findstr LISTENING') do taskkill /PID %%p /F >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5000 " ^| findstr LISTENING') do taskkill /PID %%p /F >nul 2>&1
timeout /t 1 /nobreak >nul

:: Start Backend
echo [1/2] Starting Backend Server (port 5000)...
start "Backend - Port 5000" cmd /k "cd /d C:\Users\Zura\Desktop\Geoblueberry-traceability-pg\backend && py run.py"

timeout /t 3 /nobreak >nul

:: Start Frontend in LAN mode (npm run dev:lan passes --host 0.0.0.0 to Vite)
echo [2/2] Starting Frontend Server (port 3001, LAN mode)...
start "Frontend - Port 3001 [LAN]" cmd /k "cd /d C:\Users\Zura\Desktop\Geoblueberry-traceability-pg\frontend && npm run dev:lan"

timeout /t 5 /nobreak >nul

:: Open local browser
start http://localhost:3001

echo.
echo ============================================
echo   SERVERS ARE RUNNING
echo ============================================
echo.
echo   THIS COMPUTER:
echo     http://localhost:3001
echo.
echo   OTHER COMPUTERS ON WIFI:
echo     http://%LAN_IP%:3001
echo.
echo   Give this address to other users:
echo     http://%LAN_IP%:3001
echo.
echo ============================================
echo   FIREWALL NOTE:
echo   If other computers cannot connect, run
echo   OPEN_FIREWALL.bat as Administrator once.
echo ============================================
echo.
echo Close this window anytime.
echo To STOP servers, close the Backend and
echo Frontend windows.
echo.
pause
