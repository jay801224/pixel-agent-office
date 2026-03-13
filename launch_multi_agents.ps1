# ============================================================
#  launch_multi_agents.ps1
#  PowerShell version - launches multiple independent Claude Code
#  terminal sessions for Pixel Agent character detection.
#
#  Usage:
#    .\launch_multi_agents.ps1                 # default: 3 agents
#    .\launch_multi_agents.ps1 -NumAgents 5    # launch 5 agents
#    .\launch_multi_agents.ps1 -Interactive     # use claude (interactive) instead of --print
# ============================================================

param(
    [int]$NumAgents = 3,
    [switch]$Interactive,
    [string]$ProjectDir = "C:\AItest\reactpa"
)

# --- Task definitions ---
# Customize these tasks for your workflow. Tasks cycle if NumAgents > task count.
$Tasks = @(
    "Run web_html_crawler.py against staging.evostream.live with --env STAGING"
    "Run web_network_crawler.py against staging.evostream.live with --env STAGING --scan-type all"
    "Run web_quality_scanner.py against staging.evostream.live with --type all"
    "Run websocket_api_scan.py against staging.evostream.live"
    "Review the latest test report in all_currencies.html and summarize FAIL items"
    "Run pa_react_tc.py --dry-run and list all TC statuses"
    "Check git status and summarize pending changes"
    "Run verify_reports.py and report any failures"
)

# --- Validation ---
if (-not (Test-Path $ProjectDir)) {
    Write-Error "Project directory does not exist: $ProjectDir"
    Write-Error "Please update the -ProjectDir parameter."
    exit 1
}

$claudeCmd = Get-Command "claude" -ErrorAction SilentlyContinue
if (-not $claudeCmd) {
    Write-Error "claude CLI not found in PATH. Please install Claude Code first."
    exit 1
}

# --- Banner ---
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Pixel Agent Multi-Terminal Launcher (PowerShell)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Project directory : $ProjectDir"
Write-Host "  Agents to launch  : $NumAgents"
Write-Host "  Mode              : $(if ($Interactive) { 'Interactive (claude)' } else { 'Print (claude --print)' })"
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# --- Launch agents ---
for ($i = 1; $i -le $NumAgents; $i++) {
    $taskIndex = ($i - 1) % $Tasks.Count
    $task = $Tasks[$taskIndex]

    Write-Host "Launching Agent $i : $task" -ForegroundColor Green

    if ($Interactive) {
        # Interactive mode: opens claude in a new terminal for hands-on use
        $script = @"
Set-Location '$ProjectDir'
Write-Host ''
Write-Host '========================================' -ForegroundColor Yellow
Write-Host '  Agent $i - Interactive Claude Code' -ForegroundColor Yellow
Write-Host '  Suggested task: $task' -ForegroundColor Yellow
Write-Host '========================================' -ForegroundColor Yellow
Write-Host ''
Write-Host 'Starting Claude Code in interactive mode...' -ForegroundColor Cyan
Write-Host 'Type your commands or paste the suggested task above.' -ForegroundColor Cyan
Write-Host ''
claude
"@
    }
    else {
        # Print mode: runs task non-interactively
        $escapedTask = $task -replace "'", "''"
        $script = @"
Set-Location '$ProjectDir'
Write-Host ''
Write-Host '========================================' -ForegroundColor Yellow
Write-Host '  Agent $i - Claude Code (--print mode)' -ForegroundColor Yellow
Write-Host '  Task: $task' -ForegroundColor Yellow
Write-Host '========================================' -ForegroundColor Yellow
Write-Host ''
claude --print '$escapedTask'
Write-Host ''
Write-Host 'Agent $i completed.' -ForegroundColor Green
Read-Host 'Press Enter to close'
"@
    }

    # Encode the script block for passing to new PowerShell window
    $bytes = [System.Text.Encoding]::Unicode.GetBytes($script)
    $encoded = [Convert]::ToBase64String($bytes)

    Start-Process pwsh -ArgumentList "-NoExit", "-EncodedCommand", $encoded -WindowStyle Normal

    # Small delay between launches
    Start-Sleep -Seconds 2
}

Write-Host ""
Write-Host "All $NumAgents agents launched." -ForegroundColor Cyan
Write-Host "Each terminal window is an independent Claude Code session." -ForegroundColor Cyan
Write-Host "Pixel Agent will detect them as separate characters in the virtual office." -ForegroundColor Cyan
Write-Host ""
