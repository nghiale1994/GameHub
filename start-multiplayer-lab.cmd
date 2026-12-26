@echo off
setlocal
cd /d "%~dp0"
title GameHub Multiplayer Lab
set "PORT=4174"
echo.
echo Signal Grid - original Multiplayer integration scenario.
echo This is NOT DOTW. This server is loopback only.
echo Keep this window open. Open http://127.0.0.1:4174/
echo Press Ctrl+C to stop. Rooms will be lost.
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not on PATH.
  pause
  exit /b 1
)
node scripts/build.mjs
if errorlevel 1 (
  echo Build failed.
  pause
  exit /b 1
)
node tests/scenario-server.mjs
set "RESULT=%ERRORLEVEL%"
echo Server stopped. Exit code: %RESULT%
pause
exit /b %RESULT%
