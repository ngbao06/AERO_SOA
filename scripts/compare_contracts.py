import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import yaml

from src.backend.analytics_reporting.app.main import app as analytics_app
from src.backend.booking_seat.app.main import app as booking_app
from src.backend.flight_catalog.app.main import app as flight_app
from src.backend.identity_notification.app.main import app as identity_app
from src.backend.loyalty_voucher.app.main import app as loyalty_app
from src.backend.payment.app.main import app as payment_app

CONTRACTS = [
    ("identity", "shared/contracts/identity_contract.yaml", identity_app),
    ("flight", "shared/contracts/flight_contract.yaml", flight_app),
    ("booking", "shared/contracts/booking_contract.yaml", booking_app),
    ("payment", "shared/contracts/payment_contract.yaml", payment_app),
    ("loyalty", "shared/contracts/loyalty_contract.yaml", loyalty_app),
    ("analytics", "shared/contracts/analytics_contract.yaml", analytics_app),
]

def analyze():
    total_missing = 0
    for name, yaml_path, app in CONTRACTS:
        with open(yaml_path, "r", encoding="utf-8") as f:
            spec = yaml.safe_load(f)

        contract_ops = set()
        for path, path_item in spec.get("paths", {}).items():
            if not isinstance(path_item, dict):
                continue
            # OpenAPI paths are relative to servers url (/api/v1) unless already starting with /api or /internal
            norm_path = path
            if not norm_path.startswith("/api/v1") and not norm_path.startswith("/internal"):
                norm_path = "/api/v1" + norm_path

            for method in path_item.keys():
                if method.lower() in ("get", "post", "put", "patch", "delete", "options", "head"):
                    contract_ops.add((norm_path, method.upper()))

        app_openapi = app.openapi()
        app_ops = set()
        for path, path_item in app_openapi.get("paths", {}).items():
            for method in path_item.keys():
                if method.lower() in ("get", "post", "put", "patch", "delete", "options", "head"):
                    app_ops.add((path, method.upper()))

        missing = contract_ops - app_ops
        extra = app_ops - contract_ops
        print(f"\n=== {name.upper()} (Contract: {len(contract_ops)}, App: {len(app_ops)}, Missing: {len(missing)}) ===")
        if missing:
            total_missing += len(missing)
            for path, method in sorted(missing):
                print(f"  MISSING: {method} {path}")
        if extra:
            for path, method in sorted(extra):
                print(f"  EXTRA:   {method} {path}")

    print(f"\n>>> TOTAL MISSING OPERATIONS: {total_missing} <<<")

if __name__ == "__main__":
    analyze()
