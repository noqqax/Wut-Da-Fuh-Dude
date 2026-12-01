@echo off
title Rekor Sunucusu
cd /d "%~dp0"

echo ===================================
echo   Rekor Sunucusu baslatiliyor...
echo ===================================
echo.

REM Once "python" dene, olmazsa "py" dene
python server.py 2>nul
if %errorlevel% neq 0 (
    py server.py
)

REM Sunucu kapandiginda pencere hemen kapanmasin
echo.
echo Sunucu durdu.
pause
