# scripts/setup_venv.ps1
# Setup virtual environment and install dependencies for AERO_SOA Python Microservices

Write-Host "Setting up Python 3.14 virtual environment..." -ForegroundColor Cyan

if (-not (Test-Path ".venv")) {
    python -m venv .venv
    Write-Host "Created .venv directory." -ForegroundColor Green
} else {
    Write-Host ".venv already exists." -ForegroundColor Yellow
}

Write-Host "Installing dependencies from requirements.txt..." -ForegroundColor Cyan
& .\.venv\Scripts\pip.exe install -r requirements.txt

Write-Host "Generating JWT keys if needed..." -ForegroundColor Cyan
& powershell -ExecutionPolicy Bypass -File scripts/generate_keys.ps1

Write-Host "Setup complete! Activate the venv with: .\.venv\Scripts\Activate.ps1" -ForegroundColor Green
