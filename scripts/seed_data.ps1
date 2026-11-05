# scripts/seed_data.ps1
# Seed development data into Docker containers (PostgreSQL & MongoDB)
# Uses mounted container paths directly to prevent Windows console UTF-8 codepage truncation

Write-Host "Seeding data into AERO_SOA PostgreSQL databases..." -ForegroundColor Cyan

$postgresSeeds = @(
    "seed_01_identity.sql",
    "seed_02_flight.sql",
    "seed_03_booking.sql",
    "seed_04_loyalty.sql",
    "seed_05_payment.sql"
)

foreach ($file in $postgresSeeds) {
    Write-Host "Executing PostgreSQL seed: $file..." -ForegroundColor Yellow
    docker exec aero-fastapi-postgres psql -U postgres -v ON_ERROR_STOP=1 -f "/seed-data/$file"
}

Write-Host "Seeding data into AERO_SOA MongoDB..." -ForegroundColor Cyan

$mongoSeeds = @(
    "07_seed_mongo.js",
    "08_seed_analytics.js"
)

foreach ($file in $mongoSeeds) {
    Write-Host "Executing MongoDB seed: $file..." -ForegroundColor Yellow
    docker exec aero-fastapi-mongodb mongosh -u admin -p mongo_dev_root_secret --authenticationDatabase admin "/docker-entrypoint-initdb.d/$file"
}

Write-Host "Database seeding completed successfully!" -ForegroundColor Green
