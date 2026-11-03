import yaml

CONTRACTS = [
    ("Identity", "shared/contracts/identity_contract.yaml"),
    ("Flight", "shared/contracts/flight_contract.yaml"),
    ("Booking", "shared/contracts/booking_contract.yaml"),
    ("Payment", "shared/contracts/payment_contract.yaml"),
    ("Loyalty", "shared/contracts/loyalty_contract.yaml"),
    ("Analytics", "shared/contracts/analytics_contract.yaml"),
]

for name, path in CONTRACTS:
    with open(path, "r", encoding="utf-8") as f:
        spec = yaml.safe_load(f)
    print(f"\n==================== {name.upper()} ====================")
    for p, item in sorted(spec.get("paths", {}).items()):
        for m, op in item.items():
            if m.lower() in ("get", "post", "put", "patch", "delete"):
                op_id = op.get("operationId", "")
                summary = op.get("summary", "")
                print(f"{m.upper():6} {p:42} {op_id:30} {summary}")
