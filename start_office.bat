@echo off
REM Pixel Agent Office — 自動偵測路徑啟動
REM 無需手動修改路徑

REM 取得本檔案所在目錄 (pixel_agent/)
set "SCRIPT_DIR=%~dp0"

REM 往上一層 = 專案根目錄
for %%I in ("%SCRIPT_DIR%..") do set "PROJECT_ROOT=%%~fI"

REM 組合路徑
set "STANDALONE_DIR=%SCRIPT_DIR%standalone"
set "ELECTRON_EXE=%STANDALONE_DIR%\node_modules\electron\dist\electron.exe"

REM 檢查 electron 是否已安裝
if not exist "%ELECTRON_EXE%" (
    echo [ERROR] Electron 未安裝！
    echo.
    echo 請執行：
    echo   cd "%STANDALONE_DIR%"
    echo   npm install
    echo.
    pause
    exit /b 1
)

echo Starting Pixel Agent Office...
echo CWD: %PROJECT_ROOT%
echo Electron: %ELECTRON_EXE%

cd /d "%PROJECT_ROOT%"
"%ELECTRON_EXE%" "%STANDALONE_DIR%"
pause
