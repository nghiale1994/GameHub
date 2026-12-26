@echo off
setlocal
cd /d "%~dp0"
title GameHub deploy
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not on PATH: https://nodejs.org
  pause
  exit /b 1
)
rem Git may be installed without being on PATH. Only this window is changed.
where git.exe >nul 2>nul || if exist "%LOCALAPPDATA%\Programs\Git\cmd\git.exe" set "PATH=%PATH%;%LOCALAPPDATA%\Programs\Git\cmd"
where git.exe >nul 2>nul || if exist "%ProgramFiles%\Git\cmd\git.exe" set "PATH=%PATH%;%ProgramFiles%\Git\cmd"
node scripts/deploy.mjs
set "RESULT=%ERRORLEVEL%"
echo.
pause
exit /b %RESULT%
