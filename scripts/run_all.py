import os
import signal
import subprocess
import sys
import time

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
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    python_exe = sys.executable
    processes = []

    print("=" * 60)
    print(" Starting all 7 AERO_SOA FastAPI Microservices ")
    print("=" * 60)

    for name, port, app_path in SERVICES:
        cmd = [python_exe, "-m", "uvicorn", app_path, "--host", "127.0.0.1", "--port", str(port)]
        p = subprocess.Popen(cmd, cwd=root_dir)
        processes.append((name, p))
        print(f"-> [{name}] running on http://127.0.0.1:{port}")

    print("\nAll 7 microservices are live!")
    print("API Gateway entrypoint: http://127.0.0.1:8080")
    print("Interactive Swagger UI: http://127.0.0.1:8080/docs\n")

    def handle_sig(sig, frame):
        print("\nShutting down all services...")
        for _name, p in processes:
            p.terminate()
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_sig)
    signal.signal(signal.SIGTERM, handle_sig)

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        handle_sig(None, None)


if __name__ == "__main__":
    main()
