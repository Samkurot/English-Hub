@echo off
title English Hub: klassen (testomgeving)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Het programma Node is niet gevonden op deze computer.
  echo Vraag Claude om hulp.
  pause
  exit /b 1
)
node "server\start.js" %*
pause
