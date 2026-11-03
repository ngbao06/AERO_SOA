import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PYTHON = sys.executable

SERVICES = [
    ("Identity & Notification", 8085, "src.backend.identity_notification.app.main:app"),
    ("Flight Catalog", 8081, "src.backend.flight_catalog.app.main:app"),
    ("Booking & Seat", 8082, "src.backend.booking_seat.app.main:app"),
    ("Payment Service", 8083, "src.backend.payment.app.main:app"),
    ("Loyalty & Voucher", 8084, "src.backend.loyalty_voucher.app.main:app"),
    ("Analytics & Reporting", 8086, "src.backend.analytics_reporting.app.main:app"),
    ("API Gateway", 8080, "src.gateway.api_gateway.app.main:app"),
]

def main():
    procs = []
    try:
        for name, port, app in SERVICES:
            print(f"Starting [{name}] on port {port}...")
            p = subprocess.Popen(
                [PYTHON, "-m", "uvicorn", app, "--host", "127.0.0.1", "--port", str(port)],
                cwd=str(ROOT),
            )
            procs.append(p)
        print("All 7 AERO_SOA microservices are running!")
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("Stopping microservices...")
        for p in procs:
            p.terminate()

if __name__ == "__main__":
    main()
