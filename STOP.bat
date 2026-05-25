@echo off
title Stopping Blueberry Traceability System
echo ============================================
echo   Stopping Blueberry Traceability System
echo ============================================
echo.

:: Kill Python (backend)
echo Stopping Backend...
taskkill /f /fi "WINDOWTITLE eq Backend - Port 5000" >nul 2>&1
taskkill /f /im python.exe /fi "WINDOWTITLE eq Backend*" >nul 2>&1

:: Kill Node (frontend)
echo Stopping Frontend...
taskkill /f /fi "WINDOWTITLE eq Frontend - Port 3000" >nul 2>&1

echo.
echo ============================================
echo   All servers stopped.
echo ============================================
pause
