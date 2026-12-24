@echo off
title MixTape v2 (DEMO / SANDBOX MODE) - No VPN or Cloud Required
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run_mixtape.ps1" -DemoMode
if %ERRORLEVEL% NEQ 0 pause
