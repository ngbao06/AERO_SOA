# scripts/stop_all.ps1
# Stop all running Uvicorn processes on ports 8080-8086

Write-Host "Stopping all AERO_SOA microservice processes..." -ForegroundColor Cyan

$ports = 8080..8086

foreach ($port in $ports) {
    $conns = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
    if ($conns) {
        $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($pidToKill in $pids) {
            if ($pidToKill -gt 0) {
                try {
                    $proc = Get-Process -Id $pidToKill -ErrorAction SilentlyContinue
                    if ($proc) {
                        Write-Host "Terminating process $($proc.ProcessName) (PID: $pidToKill) on port $port..." -ForegroundColor Yellow
                        Stop-Process -Id $pidToKill -Force -ErrorAction SilentlyContinue
                    }
                } catch {
                    Write-Host "Could not stop PID $($pidToKill): $_" -ForegroundColor Red
                }
            }
        }
    }
}

# Also cleanup any lingering python uvicorn child processes
Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -match "uvicorn" -or $_.CommandLine -match "src\."
} | ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}

Write-Host "All microservices stopped." -ForegroundColor Green
