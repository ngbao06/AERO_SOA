# scripts/start_infra.ps1
# Start Docker Infrastructure (PostgreSQL, MongoDB, Redis, RabbitMQ, Mailpit)

Write-Host "Starting AERO_SOA Infrastructure containers..." -ForegroundColor Cyan

docker compose -f infrastructure/docker-compose.yml up -d

Write-Host "Checking running infrastructure services..." -ForegroundColor Cyan
docker compose -f infrastructure/docker-compose.yml ps

Write-Host "Infrastructure started successfully!" -ForegroundColor Green
Write-Host "PostgreSQL:  localhost:5432"
Write-Host "MongoDB:     localhost:27017"
Write-Host "Redis:       localhost:6379"
Write-Host "RabbitMQ:    localhost:5672 (Management: http://localhost:15672 aero_admin/rabbit_dev_secret_123)"
Write-Host "Mailpit:     localhost:1025 (Web UI: http://localhost:8025)"
