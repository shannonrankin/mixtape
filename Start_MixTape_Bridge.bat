@echo off
title MixTape v2 — Local Cloud & VPN Database Bridge (127.0.0.1:8765)
cd /d "%~dp0"

REM Prefer sibling annomate virtualenv (already includes psycopg & google-cloud-storage) if present
if exist "..\annomate\.venv\Scripts\python.exe" (
    echo Using sibling Annomate Python environment [..\annomate\.venv]...
    "..\annomate\.venv\Scripts\python.exe" bridge\mixtape_cloud_bridge.py
    goto :end
)

if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" bridge\mixtape_cloud_bridge.py
    goto :end
)

python bridge\mixtape_cloud_bridge.py

:end
pause
