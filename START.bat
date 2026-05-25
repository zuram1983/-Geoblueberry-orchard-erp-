@echo off
title Geoblueberry Traceability System (Georgian UI)
echo ============================================
echo   Geoblueberry Traceability - Georgian UI
echo   (Shared PostgreSQL Database)
echo ============================================
echo.

:: Start Backend in a new window (shared with blueberry-traceability-pg)
echo Starting Backend Server...
start "Backend - Port 5000" cmd /k "cd /d C:\Users\Zura\Desktop\Geoblueberry-traceability-pg\backend && py run.py"

:: Wait a moment for backend to initialize
timeout /t 3 /nobreak >nul

:: Start Frontend in a new window
echo Starting Frontend Server...
start "Frontend - Port 3001" cmd /k "cd /d C:\Users\Zura\Desktop\Geoblueberry-traceability-pg\frontend && npm run dev"

:: Wait for frontend to start
timeout /t 5 /nobreak >nul

:: Open browser
echo Opening browser...
start http://localhost:3001

echo.
echo ============================================
echo   Both servers started!
echo   Backend:  http://localhost:5000
echo   Frontend: http://localhost:3001
echo ============================================
echo.
echo NOTE: On first run, check the Backend window
echo for the generated admin password.
echo.
echo Close this window anytime. To stop servers,
echo close the Backend and Frontend windows.
echo ============================================
pause
