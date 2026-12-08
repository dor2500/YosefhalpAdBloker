# YosefhalpAdBloker Windows Installer
# Run in PowerShell as Administrator

$ErrorActionPreference = "Stop"

$Repo = "dor2500/YosefhalpAdBloker"
$InstallDir = "$env:ProgramFiles\YosefhalpAdBloker"
$ExePath = Join-Path $InstallDir "YosefhalpAdBloker.exe"

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  YosefhalpAdBloker Windows Installer" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

$LocalExe = Join-Path (Get-Location) "YosefhalpAdBloker.exe"
if (Test-Path $LocalExe) {
    Write-Host "[1/2] Copying local YosefhalpAdBloker.exe..."
    Copy-Item $LocalExe $ExePath -Force
} else {
    $DownloadUrl = "https://github.com/$Repo/releases/latest/download/YosefhalpAdBloker-windows-amd64.exe"
    Write-Host "[1/2] Downloading from $DownloadUrl..."
    Invoke-WebRequest -Uri $DownloadUrl -OutFile $ExePath
}

Write-Host "[2/2] Registering Windows Service..."
& $ExePath -s install

Write-Host ""
Write-Host "YosefhalpAdBloker installed! Open http://127.0.0.1:3000 in your browser." -ForegroundColor Green
