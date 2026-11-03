# scripts/run_all.ps1
# Launch all 7 AERO_SOA FastAPI microservices on Windows

$pythonExe = Join-Path $PSScriptRoot "..\.venv\Scripts\python.exe"
if (-not (Test-Path $pythonExe)) {
    Write-Host "Virtual environment not found! Run scripts/setup_venv.ps1 first." -ForegroundColor Red
    exit 1
}

$services = @(
    @{ Name = "Identity & Notification"; Port = 8085; App = "src.backend.identity_notification.app.main:app" },
    @{ Name = "Flight Catalog";          Port = 8081; App = "src.backend.flight_catalog.app.main:app" },
    @{ Name = "Booking & Seat";           Port = 8082; App = "src.backend.booking_seat.app.main:app" },
    @{ Name = "Payment Service";          Port = 8083; App = "src.backend.payment.app.main:app" },
    @{ Name = "Loyalty & Voucher";        Port = 8084; App = "src.backend.loyalty_voucher.app.main:app" },
    @{ Name = "Analytics & Reporting";    Port = 8086; App = "src.backend.analytics_reporting.app.main:app" },
    @{ Name = "API Gateway";             Port = 8080; App = "src.gateway.api_gateway.app.main:app" }
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Starting all 7 AERO_SOA FastAPI Microservices (Windows) " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$rootPath = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

foreach ($svc in $services) {
    Write-Host "Starting [$($svc.Name)] on port $($svc.Port)..." -ForegroundColor Yellow
    $processArgs = "-m", "uvicorn", $svc.App, "--host", "127.0.0.1", "--port", "$($svc.Port)", "--reload"
    Start-Process -FilePath $pythonExe -ArgumentList $processArgs -WorkingDirectory $rootPath -WindowStyle Minimized
}

Start-Sleep -Seconds 3

Write-Host "All services started!" -ForegroundColor Green
Write-Host "API Gateway: http://127.0.0.1:8080" -ForegroundColor Green
Write-Host "Gateway Docs: http://127.0.0.1:8080/docs" -ForegroundColor Green
Write-Host "To stop all services, run: scripts/stop_all.ps1" -ForegroundColor Yellow
