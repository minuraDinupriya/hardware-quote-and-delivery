# Start the local shop with Docker Desktop. Existing .env settings are preserved.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
Push-Location $project
try {
    if (-not (Test-Path -LiteralPath '.env')) {
        function New-LocalSecret {
            $bytes = New-Object byte[] 32
            $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
            try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
            return [System.BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
        }
        $settings = [IO.File]::ReadAllText((Join-Path $project '.env.example'))
        foreach ($name in 'DB_PASSWORD', 'STAFF_PASSWORD', 'QUOTE_LINK_SECRET') {
            $settings = [regex]::Replace($settings, "(?m)^$name=\s*$", "$name=$(New-LocalSecret)")
        }
        [IO.File]::WriteAllText((Join-Path $project '.env'), $settings)
        Write-Output 'Created local credentials in .env. Use STAFF_USER and STAFF_PASSWORD for the staff workspace.'
    }
    docker compose up --build -d
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose could not start the shop. Check Docker Desktop and retry.' }
    $binding = docker compose port app 8080
    if ($LASTEXITCODE -ne 0 -or -not $binding) { throw 'Could not find the local shop port.' }
    $shopUrl = "http://$($binding.Trim())"
    $ready = $false
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        try {
            $null = Invoke-RestMethod -Uri "$shopUrl/api/materials" -TimeoutSec 2
            $ready = $true
            break
        } catch { Start-Sleep -Seconds 2 }
    }
    if (-not $ready) { throw 'The app did not become ready. Run docker compose logs app to inspect startup.' }
    Write-Output "Wasantha Hardware is ready at $shopUrl/"
} finally { Pop-Location }
