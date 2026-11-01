# Standalone Kiosk build script for Tauri v2
$ErrorActionPreference = "Stop"

Write-Host "=== Building Standalone Kiosk App (Tauri v2) ===" -ForegroundColor Cyan

$cargoBin = "$env:USERPROFILE\.cargo\bin"
if (Test-Path $cargoBin) {
    $env:PATH = "$cargoBin;$env:PATH"
}

$keyPath = Join-Path $PSScriptRoot "..\src-tauri\kiosk.key"
if (Test-Path $keyPath) {
    Write-Host "[1/3] Loading OTA private key..." -ForegroundColor Green
    $env:TAURI_SIGNING_PRIVATE_KEY_PATH = (Resolve-Path $keyPath).Path
    $env:TAURI_SIGNING_PRIVATE_KEY = Get-Content $keyPath -Raw
} else {
    Write-Warning "OTA private key not found at $keyPath"
}

Write-Host "[2/3] Running npx tauri build..." -ForegroundColor Green
Set-Location (Join-Path $PSScriptRoot "..")
npx tauri build

Write-Host ""
Write-Host "[3/3] Build completed successfully!" -ForegroundColor Green
Write-Host "Artifacts location:" -ForegroundColor Yellow
Write-Host "  - Standalone EXE: src-tauri\target\release\kiosk-camp.exe" -ForegroundColor Cyan
Write-Host "  - Installers:     src-tauri\target\release\bundle\" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
