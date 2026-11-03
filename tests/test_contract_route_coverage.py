import os
import re
from typing import Dict, Set

import pytest
import yaml

from src.backend.analytics_reporting.app.main import app as analytics_app
from src.backend.booking_seat.app.main import app as booking_app
from src.backend.flight_catalog.app.main import app as flight_app
from src.backend.identity_notification.app.main import app as identity_app
from src.backend.loyalty_voucher.app.main import app as loyalty_app
from src.backend.payment.app.main import app as payment_app


def normalize_param_names(path: str) -> str:
    """Normalize {paramName} to generic placeholder {} for path matching."""
    return re.sub(r"\{[^}]+\}", "{}", path)


def get_contract_operations(yaml_path: str) -> Set[tuple[str, str, str]]:
    """
    Returns a set of (method, path, original_path) from OpenAPI YAML contract.
    Normalizes base path according to contract server URLs.
    """
    with open(yaml_path, "r", encoding="utf-8") as f:
        spec = yaml.safe_load(f)

    servers = spec.get("servers", [])
    default_base = ""
    if servers:
        url = servers[0].get("url", "")
        if "/api/v1" in url:
            default_base = "/api/v1"

    operations = set()
    for raw_path, path_item in spec.get("paths", {}).items():
        # Check path-level server override
        path_servers = path_item.get("servers", [])
        if path_servers:
            p_url = path_servers[0].get("url", "")
            if "/api/v1" in p_url:
                base = "/api/v1"
            else:
                base = ""
        else:
            base = default_base

        full_path = f"{base}{raw_path}" if base and not raw_path.startswith(base) else raw_path
        # Normalize double slashes
        full_path = full_path.replace("//", "/")

        for method in path_item.keys():
            if method.lower() in ["get", "post", "put", "patch", "delete", "options", "head"]:
                operations.add((method.upper(), normalize_param_names(full_path), full_path))

    return operations


def get_app_operations(fastapi_app) -> Dict[tuple[str, str], str]:
    """
    Returns a dict mapping (method, normalized_path) -> original_path from FastAPI openapi.
    """
    openapi = fastapi_app.openapi()
    operations = {}
    for raw_path, path_item in openapi.get("paths", {}).items():
        for method in path_item.keys():
            if method.lower() in ["get", "post", "put", "patch", "delete", "options", "head"]:
                norm = normalize_param_names(raw_path)
                operations[(method.upper(), norm)] = raw_path
    return operations


CONTRACT_APP_MAPPING = [
    ("shared/contracts/identity_contract.yaml", identity_app, "Identity & Notification"),
    ("shared/contracts/flight_contract.yaml", flight_app, "Flight Catalog"),
    ("shared/contracts/booking_contract.yaml", booking_app, "Booking & Seat"),
    ("shared/contracts/payment_contract.yaml", payment_app, "Payment"),
    ("shared/contracts/loyalty_contract.yaml", loyalty_app, "Loyalty & Voucher"),
    ("shared/contracts/analytics_contract.yaml", analytics_app, "Analytics & Reporting"),
]


@pytest.mark.parametrize("yaml_rel_path, app, service_name", CONTRACT_APP_MAPPING)
def test_contract_route_coverage(yaml_rel_path: str, app, service_name: str):
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    yaml_full_path = os.path.join(root_dir, yaml_rel_path)
    assert os.path.exists(yaml_full_path), f"Contract file not found: {yaml_full_path}"

    contract_ops = get_contract_operations(yaml_full_path)
    app_ops = get_app_operations(app)

    missing = []
    for method, norm_path, orig_path in sorted(contract_ops):
        if (method, norm_path) not in app_ops:
            missing.append(f"{method} {orig_path}")

    assert not missing, (
        f"{service_name} has {len(missing)} missing operations against {yaml_rel_path}:\n"
        + "\n".join(f"  - {m}" for m in missing)
    )
