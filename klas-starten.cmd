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
if errorlevel 1 (
  pause
  exit /b 1
)
rem Acht seconden wachten, zodat je de laatste regel kunt lezen
ping -n 9 127.0.0.1 >nul
exit /b 0
