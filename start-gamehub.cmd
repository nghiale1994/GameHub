@echo off
setlocal
cd /d "%~dp0"
title GameHub Local Server
set "PORT=4173"
set "BASE_PATH="
echo.
echo GameHub - local Multiplayer lobby
echo Keep this window open while using GameHub.
echo Open http://127.0.0.1:4173/ when the server is ready.
echo Press Ctrl+C to stop the server. Rooms in memory will be lost.
echo.
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not on PATH.
  pause
  exit /b 1
)
node scripts/build.mjs
if errorlevel 1 (
  echo Build failed. See the error above.
  pause
  exit /b 1
)
node scripts/serve.mjs --rooms
set "RESULT=%ERRORLEVEL%"
echo.
echo GameHub server stopped. Exit code: %RESULT%
pause
exit /b %RESULT%
