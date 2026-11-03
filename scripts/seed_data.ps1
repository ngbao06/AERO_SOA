# scripts/seed_data.ps1
# Seed development data into Docker containers (PostgreSQL & MongoDB)

Write-Host "Seeding data into AERO_SOA PostgreSQL databases..." -ForegroundColor Cyan

$postgresSeeds = @(
    "seed_01_identity.sql",
    "seed_02_flight.sql",
    "seed_03_booking.sql",
    "seed_04_loyalty.sql",
    "seed_05_payment.sql"
)

$seedDir = Join-Path $PSScriptRoot "..\infrastructure\seed-data"

foreach ($file in $postgresSeeds) {
    $filePath = Join-Path $seedDir $file
    if (Test-Path $filePath) {
        Write-Host "Executing PostgreSQL seed: $file..." -ForegroundColor Yellow
        Get-Content $filePath | docker exec -i aero-fastapi-postgres psql -U postgres -v ON_ERROR_STOP=1
    }
}

Write-Host "Seeding data into AERO_SOA MongoDB (analytics_db)..." -ForegroundColor Cyan
$mongoSeeds = @(
    "seed_06_mongo.js",
    "seed_07_analytics_charts.js"
)

foreach ($file in $mongoSeeds) {
    $filePath = Join-Path $seedDir $file
    if (Test-Path $filePath) {
        Write-Host "Executing MongoDB seed: $file..." -ForegroundColor Yellow
        Get-Content $filePath | docker exec -i aero-fastapi-mongodb mongosh -u admin -p mongo_dev_root_secret --authenticationDatabase admin reporting_mongo
    }
}

Write-Host "Database seeding completed successfully!" -ForegroundColor Green
