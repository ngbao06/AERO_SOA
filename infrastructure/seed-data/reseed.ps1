#!/usr/bin/env pwsh
$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ">>> [AERO_SOA] Re-seeding PostgreSQL & MongoDB (+/- 15 days)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$postgresContainer = docker compose ps -q postgres-db
$mongoContainer = docker compose ps -q mongo-db

if (-not $postgresContainer -or -not $mongoContainer) {
    throw "postgres-db or mongo-db container is not running. Run 'docker compose up -d' first."
}

$sqlFiles = Get-ChildItem -Path "$PSScriptRoot\*.sql" | Sort-Object Name
foreach ($file in $sqlFiles) {
    Write-Host ">>> [PostgreSQL] Executing $($file.Name)..." -ForegroundColor Yellow
    Get-Content -Raw -Encoding UTF8 $file.FullName | docker exec -i $postgresContainer psql -v ON_ERROR_STOP=1 -U postgres
}

$mongoFiles = Get-ChildItem -Path "$PSScriptRoot\*.js" | Sort-Object Name
foreach ($file in $mongoFiles) {
    Write-Host ">>> [MongoDB] Executing $($file.Name)..." -ForegroundColor Yellow
    $mongoUser = if ($env:MONGO_ROOT_USER) { $env:MONGO_ROOT_USER } else { "admin" }
    $mongoPass = if ($env:MONGO_ROOT_PASSWORD) { $env:MONGO_ROOT_PASSWORD } else { "mongo_dev_root_secret" }
    Get-Content -Raw -Encoding UTF8 $file.FullName | docker exec -i $mongoContainer mongosh -u $mongoUser -p $mongoPass --authenticationDatabase admin --quiet
}

Write-Host ">>> [AERO_SOA] All PostgreSQL & MongoDB seed scripts executed successfully!" -ForegroundColor Green
