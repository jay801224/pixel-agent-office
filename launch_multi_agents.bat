@echo off
REM ============================================================
REM  launch_multi_agents.bat
REM  Launches multiple independent Claude Code terminal sessions.
REM  Each session becomes a separate "character" in Pixel Agent's
REM  virtual office (each creates its own JSONL in
REM  ~/.claude/projects/<hash>/).
REM
REM  Usage:
REM    launch_multi_agents.bat          (default: 3 agents)
REM    launch_multi_agents.bat 5        (launch 5 agents)
REM    launch_multi_agents.bat 2        (launch 2 agents)
REM ============================================================

setlocal enabledelayedexpansion

REM --- Configuration ---
set "PROJECT_DIR=C:\AItest\reactpa"
set "NUM_AGENTS=%~1"
if "%NUM_AGENTS%"=="" set "NUM_AGENTS=3"

REM --- Task definitions (add more as needed) ---
set "TASK_1=Run web_html_crawler.py against staging.evostream.live with --env STAGING"
set "TASK_2=Run web_network_crawler.py against staging.evostream.live with --env STAGING --scan-type all"
set "TASK_3=Run web_quality_scanner.py against staging.evostream.live with --type all"
set "TASK_4=Run websocket_api_scan.py against staging.evostream.live"
set "TASK_5=Review the latest test report in all_currencies.html and summarize FAIL items"
set "TASK_6=Run pa_react_tc.py --dry-run and list all TC statuses"
set "TASK_7=Check git status and summarize pending changes"
set "TASK_8=Run verify_reports.py and report any failures"
set "TOTAL_TASKS=8"

echo ============================================================
echo  Pixel Agent Multi-Terminal Launcher
echo ============================================================
echo  Project directory : %PROJECT_DIR%
echo  Agents to launch  : %NUM_AGENTS%
echo ============================================================
echo.

REM --- Validate project directory ---
if not exist "%PROJECT_DIR%" (
    echo ERROR: Project directory does not exist: %PROJECT_DIR%
    echo Please update PROJECT_DIR in this script.
    pause
    exit /b 1
)

REM --- Launch each agent in a new cmd window ---
for /L %%i in (1,1,%NUM_AGENTS%) do (
    REM Cycle through available tasks
    set /a "TASK_IDX=((%%i - 1) %% %TOTAL_TASKS%) + 1"

    REM Resolve the task string via intermediate variable
    call set "CURRENT_TASK=%%TASK_!TASK_IDX!%%"

    echo Launching Agent %%i: !CURRENT_TASK!

    start "Agent %%i - Claude Code" cmd /k "cd /d %PROJECT_DIR% && echo. && echo ======================================== && echo  Agent %%i starting Claude Code && echo  Task: !CURRENT_TASK! && echo ======================================== && echo. && claude --print "!CURRENT_TASK!""

    REM Small delay between launches to avoid port/lock conflicts
    timeout /t 2 /nobreak >nul
)

echo.
echo All %NUM_AGENTS% agents launched.
echo Each terminal window is an independent Claude Code session.
echo Pixel Agent will detect them as separate characters.
echo.
pause
