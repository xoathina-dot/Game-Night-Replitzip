@echo off
cd /d "%~dp0"
title Game Night
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js ist nicht installiert. Bitte von https://nodejs.org die LTS-Version installieren und dann nochmal starten.
  pause
  exit /b
)
start "" http://localhost:3000
node server.js
pause
