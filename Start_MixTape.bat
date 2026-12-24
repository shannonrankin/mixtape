@echo off
title MixTape v2 - Open Science Workflows ^& Cloud Bridge
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run_mixtape.ps1"
if %ERRORLEVEL% NEQ 0 pause
