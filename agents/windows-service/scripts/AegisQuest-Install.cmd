@echo off
setlocal
title AegisQuest All-in-One Windows Installer

:: Check for Administrator privileges; self-elevate via UAC if needed.
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo [AegisQuest] Requesting Administrator privileges...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b %errorlevel%
)

set "SCRIPT_DIR=%~dp0"
echo [AegisQuest] Launching All-in-One Windows Installer...
powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%install-windows-agent.ps1" %*
set "EXIT_CODE=%errorlevel%"
if %EXIT_CODE% neq 0 (
  echo [AegisQuest] Installer exited with code %EXIT_CODE%.
  pause
)
exit /b %EXIT_CODE%
