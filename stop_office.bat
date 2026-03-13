@echo off
REM Pixel Agent Office — 停止辦公室
REM 關閉所有 Electron 進程

taskkill /F /IM electron.exe >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo Pixel Agent Office 已停止
) else (
    echo Pixel Agent Office 未在運行
)
