param([string]$DataDirectory, [int]$Port = 8081)
$ErrorActionPreference = 'Stop'

# A release bundles this script beside the jar. Developers can run it from scripts/.
$jar = Join-Path $PSScriptRoot 'WasanthaHardware-demo.jar'
if (-not (Test-Path -LiteralPath $jar)) {
    $jar = Join-Path $PSScriptRoot '../backend/target/hardware-0.1.0.jar'
}
if (-not (Test-Path -LiteralPath $jar)) {
    throw 'Build the web export and Maven local-demo profile, or use the extracted demo package.'
}
$jar = (Resolve-Path -LiteralPath $jar).Path
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($jar)
try {
    if (-not ($archive.Entries | Where-Object FullName -Like 'BOOT-INF/lib/h2-*.jar' | Select-Object -First 1)) {
        throw 'This is the PostgreSQL build. Use the extracted demo or build with the Maven local-demo profile.'
    }
} finally { $archive.Dispose() }
if (-not $DataDirectory) { $DataDirectory = Join-Path (Split-Path -Parent $jar) 'demo-data' }
if ($Port -lt 1 -or $Port -gt 65535) { throw 'Choose a port between 1 and 65535.' }

$candidates = @()
if ($env:JAVA_HOME) { $candidates += Join-Path $env:JAVA_HOME 'bin/java.exe' }
$pathJava = Get-Command java.exe -ErrorAction SilentlyContinue
if ($pathJava) { $candidates += $pathJava.Source }
foreach ($folder in @("$env:USERPROFILE/.jdks", "$env:ProgramFiles/Java", "$env:ProgramFiles/Eclipse Adoptium",
        "$env:ProgramFiles/Microsoft", "$env:ProgramFiles/Amazon Corretto")) {
    $candidates += Get-ChildItem -Path "$folder/*/bin/java.exe" -ErrorAction SilentlyContinue | ForEach-Object FullName
}
$java = $null
foreach ($candidate in ($candidates | Select-Object -Unique)) {
    if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { continue }
    $release = Join-Path (Split-Path -Parent (Split-Path -Parent $candidate)) 'release'
    if ((Test-Path -LiteralPath $release) -and ([IO.File]::ReadAllText($release) -match '(?m)^JAVA_VERSION="(\d+)')) {
        if ([int]$Matches[1] -ge 21) { $java = $candidate; break }
    }
}
if (-not $java) { throw 'Set JAVA_HOME to a Java 21 or newer installation and run this script again.' }

function New-DemoSecret {
    $bytes = New-Object byte[] 32
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($bytes) } finally { $random.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

$directory = [IO.Directory]::CreateDirectory($DataDirectory).FullName
$credentials = Join-Path $directory 'local-credentials.json'
if (-not (Test-Path -LiteralPath $credentials)) {
    $settings = [ordered]@{ staffPassword = (New-DemoSecret); databasePassword = (New-DemoSecret); signingKey = (New-DemoSecret) }
    $newFile = [IO.File]::Open($credentials, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes(($settings | ConvertTo-Json))
        $newFile.Write($bytes, 0, $bytes.Length)
    } finally { $newFile.Dispose() }
}
$settings = Get-Content -LiteralPath $credentials -Raw | ConvertFrom-Json
# Keep demo configuration scoped to this process and its Java child.
$arguments = '-jar "' + $jar + '"'
$process = New-Object Diagnostics.ProcessStartInfo
$process.FileName = $java
$process.Arguments = $arguments
$process.WorkingDirectory = $directory
$process.UseShellExecute = $false
$process.EnvironmentVariables['DATABASE_URL'] = 'jdbc:h2:file:./shop;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE'
$process.EnvironmentVariables['DB_USER'] = 'sa'
$process.EnvironmentVariables['DB_PASSWORD'] = $settings.databasePassword
$process.EnvironmentVariables['STAFF_USER'] = 'owner'
$process.EnvironmentVariables['STAFF_PASSWORD'] = $settings.staffPassword
$process.EnvironmentVariables['QUOTE_LINK_SECRET'] = $settings.signingKey
$process.EnvironmentVariables['SECURE_COOKIES'] = 'false'
$process.EnvironmentVariables['SERVER_ADDRESS'] = '127.0.0.1'
$process.EnvironmentVariables['SERVER_PORT'] = [string]$Port
Write-Output "Local demo address: http://127.0.0.1:$Port/"
Write-Output "Staff username: owner. Find staffPassword in $credentials"
Write-Output 'Use fictional orders. Close this process to stop the demo.'
$child = [Diagnostics.Process]::Start($process)
try { $child.WaitForExit(); exit $child.ExitCode }
finally { if (-not $child.HasExited) { $child.Kill() }; $child.Dispose() }
