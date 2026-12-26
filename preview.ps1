# Run from a checkout of opora-v2. Only the loopback interface is exposed.
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $pythonPath = if (Test-Path -LiteralPath '../.venv/Scripts/python.exe') {
        (Resolve-Path -LiteralPath '../.venv/Scripts/python.exe').Path
    } elseif (Test-Path -LiteralPath '.venv/Scripts/python.exe') {
        (Resolve-Path -LiteralPath '.venv/Scripts/python.exe').Path
    } else { 'python' }
    if (Get-NetTCPConnection -LocalPort 8092 -State Listen -ErrorAction SilentlyContinue) {
        Write-Host 'Port 8092 is in use. Check http://127.0.0.1:8092/health'
        return
    }
    Push-Location -LiteralPath 'handoff'
    try {
        if (-not (Test-Path -LiteralPath 'node_modules/.bin/vite.cmd')) {
            npm.cmd ci --ignore-scripts --no-audit --no-fund
            if ($LASTEXITCODE) { throw 'npm ci failed' }
        }
        npm.cmd run build -- --outDir dist-v2
        if ($LASTEXITCODE) { throw 'Build failed' }
    } finally { Pop-Location }
    $previous = $env:OPORA_PREVIEW
    $env:OPORA_PREVIEW = '1'
    try {
        $params = @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8092', '--no-access-log')
        if ((Test-Path -LiteralPath '../Project/.env') -and -not (Test-Path -LiteralPath '.env')) {
            $params += @('--env-file', '../Project/.env')
        }
        & $pythonPath @params
    } finally { $env:OPORA_PREVIEW = $previous }
} finally { Pop-Location }
