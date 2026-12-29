@echo off
title English Hub: materiaal bijwerken
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Het programma Node is niet gevonden op deze computer.
  echo Vraag Claude om hulp.
  pause
  exit /b 1
)
node "hulp\materiaal-lijst.js" %*
if not errorlevel 1 node "hulp\inhoudscontrole.js" --kort
pause
