@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [lolping] Node.js not found. Please install Node.js 22.12+ first.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [lolping] Installing npm dependencies...
  call npm.cmd install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

if not exist "native\hook-helper\build\hook-helper.exe" (
  echo [lolping] Building native input helper...
  call npm.cmd run build:helper
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

if not exist "out\main\index.js" (
  echo [lolping] Building app...
  call npm.cmd run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

echo [lolping] Starting lolping...
call npm.cmd run start
endlocal
