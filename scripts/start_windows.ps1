# Robot Statistics Lab - Windows launcher.
# Finds a regular Windows CPython (not MSYS/Cygwin), creates .venv when needed,
# installs requirements, then serves the workbench and opens the browser.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Get-PythonInfo {
    param(
        [Parameter(Mandatory = $true)][string]$Exe,
        [string[]]$Prefix = @()
    )
    try {
        $version = & $Exe @Prefix -c "import sys; print(str(sys.version_info[0]) + '.' + str(sys.version_info[1]))" 2>$null
        if ($LASTEXITCODE -ne 0 -or -not $version) { return $null }
        $platform = & $Exe @Prefix -c "import sysconfig; print(sysconfig.get_platform())" 2>$null
        if ($LASTEXITCODE -ne 0 -or -not $platform) { return $null }
        if ($platform -match 'mingw|msys|cygwin') { return $null }
        $parsed = [version]$version
        if ($parsed -lt [version]'3.10' -or $parsed -ge [version]'3.14') { return $null }
        return [pscustomobject]@{ Exe = $Exe; Prefix = @($Prefix); Version = $version }
    }
    catch {
        return $null
    }
}

function Find-BasePython {
    $launcher = Get-Command py -ErrorAction SilentlyContinue
    if ($launcher) {
        foreach ($version in @('3.13', '3.12', '3.11', '3.10', '3')) {
            $info = Get-PythonInfo -Exe $launcher.Source -Prefix @("-$version")
            if ($info) { return $info }
        }
    }
    foreach ($name in @('python', 'python3')) {
        foreach ($command in @(Get-Command $name -All -ErrorAction SilentlyContinue)) {
            if (-not $command.Source) { continue }
            if ($command.Source -match '\\WindowsApps\\') { continue }
            $info = Get-PythonInfo -Exe $command.Source
            if ($info) { return $info }
        }
    }
    return $null
}

$venvDir = Join-Path $root '.venv'
$venvPython = Join-Path $venvDir 'Scripts\python.exe'

if (-not (Test-Path $venvPython)) {
    if (Test-Path $venvDir) {
        Write-Host 'Removing an incompatible .venv folder (MSYS/Cygwin layout or incomplete) ...'
        Remove-Item -LiteralPath $venvDir -Recurse -Force
    }
    $base = Find-BasePython
    if (-not $base) {
        throw 'No usable CPython 3.10-3.13 found. Install it from https://www.python.org/downloads/ and enable "Add python.exe to PATH". MSYS2/Cygwin Python cannot install the numpy/scipy wheels this project needs.'
    }
    Write-Host ('Creating .venv with Python {0} ({1}) ...' -f $base.Version, $base.Exe)
    & $base.Exe @($base.Prefix) -m venv $venvDir
    if ($LASTEXITCODE -ne 0) { throw 'Failed to create .venv.' }
}

& $venvPython -c "import numpy, scipy, statsmodels, mistune" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Installing dependencies (first run only) ...'
    & $venvPython -m pip install --disable-pip-version-check -r (Join-Path $root 'requirements.txt')
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed. Check the network connection and try again.' }
}

Write-Host 'Starting Robot Statistics Lab at http://127.0.0.1:8765 ...'
& $venvPython (Join-Path $root 'server.py') --open
exit $LASTEXITCODE
