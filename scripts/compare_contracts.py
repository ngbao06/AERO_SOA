import os
import sys
from typing import Any, Dict, List, Optional, Set, Tuple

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


def resolve_schema(schema: Optional[Dict[str, Any]], root: Dict[str, Any]) -> Dict[str, Any]:
    if not isinstance(schema, dict):
        return {}
    if "$ref" in schema:
        ref_path = schema["$ref"].replace("#/", "").split("/")
        curr: Any = root
        for p in ref_path:
            if isinstance(curr, dict):
                curr = curr.get(p, {})
            else:
                curr = {}
        return resolve_schema(curr, root)
    if "allOf" in schema:
        merged_props: Dict[str, Any] = {}
        merged_req: List[str] = list(schema.get("required", []))
        for sub in schema["allOf"]:
            res = resolve_schema(sub, root)
            merged_props.update(res.get("properties", {}))
            merged_req.extend(res.get("required", []))
        res_dict = dict(schema)
        res_dict["properties"] = {**merged_props, **res_dict.get("properties", {})}
        res_dict["required"] = list(set(merged_req))
        return res_dict
    if "anyOf" in schema:
        for sub in schema["anyOf"]:
            if isinstance(sub, dict) and sub.get("type") != "null":
                return resolve_schema(sub, root)
    if "oneOf" in schema:
        for sub in schema["oneOf"]:
            if isinstance(sub, dict) and sub.get("type") != "null":
                return resolve_schema(sub, root)
    return schema


def extract_body_schema(op: Dict[str, Any], root: Dict[str, Any]) -> Tuple[bool, Dict[str, Any]]:
    req_body = op.get("requestBody")
    if not req_body or not isinstance(req_body, dict):
        return False, {}
    content = req_body.get("content", {})
    json_content = content.get("application/json", {})
    schema = json_content.get("schema", {})
    has_body = bool(json_content or schema)
    return has_body, resolve_schema(schema, root)


def extract_response_schema(response: Dict[str, Any], root: Dict[str, Any]) -> Dict[str, Any]:
    content = response.get("content", {}) if isinstance(response, dict) else {}
    schema = content.get("application/json", {}).get("schema", {})
    return resolve_schema(schema, root)


def compare_schemas(
    contract_schema: Dict[str, Any],
    app_schema: Dict[str, Any],
    contract_root: Dict[str, Any],
    app_root: Dict[str, Any],
    location: str,
    depth: int = 0,
) -> List[str]:
    if depth > 12:
        return []

    contract_schema = resolve_schema(contract_schema, contract_root)
    app_schema = resolve_schema(app_schema, app_root)
    discrepancies: List[str] = []

    contract_type = contract_schema.get("type")
    app_type = app_schema.get("type")
    if contract_type and app_type and contract_type != app_type:
        discrepancies.append(f"{location} type is {app_type}, expected {contract_type}")
        return discrepancies

    contract_props = contract_schema.get("properties", {})
    app_props = app_schema.get("properties", {})
    if contract_props:
        missing_props = set(contract_props) - set(app_props)
        if missing_props:
            discrepancies.append(f"{location} missing properties: {sorted(missing_props)}")

        contract_required = set(contract_schema.get("required", []))
        app_required = set(app_schema.get("required", []))
        missing_required = contract_required - app_required
        if missing_required:
            discrepancies.append(f"{location} does not require contract fields: {sorted(missing_required)}")

        unexpected_required = app_required - set(contract_props)
        if unexpected_required:
            discrepancies.append(f"{location} requires undocumented fields: {sorted(unexpected_required)}")

        for prop_name in set(contract_props) & set(app_props):
            discrepancies.extend(
                compare_schemas(
                    contract_props[prop_name],
                    app_props[prop_name],
                    contract_root,
                    app_root,
                    f"{location}.{prop_name}",
                    depth + 1,
                )
            )

    if contract_type == "array" and app_type == "array":
        discrepancies.extend(
            compare_schemas(
                contract_schema.get("items", {}),
                app_schema.get("items", {}),
                contract_root,
                app_root,
                f"{location}[]",
                depth + 1,
            )
        )

    contract_format = contract_schema.get("format")
    app_format = app_schema.get("format")
    if contract_format and app_format and contract_format != app_format:
        discrepancies.append(f"{location} format is {app_format}, expected {contract_format}")

    contract_enum = contract_schema.get("enum")
    app_enum = app_schema.get("enum")
    if contract_enum and app_enum and set(contract_enum) != set(app_enum):
        discrepancies.append(f"{location} enum is {app_enum}, expected {contract_enum}")

    return discrepancies


def compare():
    total_discrepancies = 0

    for name, yaml_path, app in CONTRACTS:
        with open(yaml_path, "r", encoding="utf-8") as f:
            spec = yaml.safe_load(f)

        app_openapi = app.openapi()
        app_paths = app_openapi.get("paths", {})

        print("\n=======================================================")
        print(f"=== CHECKING CONTRACT: {name.upper()} ({yaml_path}) ===")
        print("=======================================================")

        service_discrepancies = 0

        for path, path_item in spec.get("paths", {}).items():
            if not isinstance(path_item, dict):
                continue

            norm_path = path
            if not norm_path.startswith("/api/v1") and not norm_path.startswith("/internal"):
                norm_path = "/api/v1" + norm_path

            for method_name, contract_op in path_item.items():
                method = method_name.lower()
                if method not in ("get", "post", "put", "patch", "delete", "options", "head"):
                    continue

                op_id = f"{method.upper()} {norm_path}"

                # 1. Check operation existence
                if norm_path not in app_paths or method not in app_paths[norm_path]:
                    print(f"  [MISSING OPERATION] {op_id}")
                    service_discrepancies += 1
                    continue

                app_op = app_paths[norm_path][method]

                # 2. Check path & required header/query parameters
                contract_params = contract_op.get("parameters", [])
                app_params = app_op.get("parameters", [])

                contract_headers: Set[str] = set()
                contract_path_params: Set[str] = set()
                contract_req_queries: Set[str] = set()

                for p in contract_params:
                    p_in = p.get("in")
                    p_name = p.get("name")
                    if p_in == "header" and p.get("required", False):
                        contract_headers.add(p_name.lower())
                    elif p_in == "path":
                        contract_path_params.add(p_name)
                    elif p_in == "query" and p.get("required", False):
                        contract_req_queries.add(p_name)

                app_headers: Set[str] = set()
                app_path_params: Set[str] = set()
                app_queries: Set[str] = set()

                for p in app_params:
                    p_in = p.get("in")
                    p_name = p.get("name")
                    if p_in == "header" and p.get("required", False):
                        app_headers.add(p_name.lower())
                    elif p_in == "path":
                        app_path_params.add(p_name)
                    elif p_in == "query" and p.get("required", False):
                        app_queries.add(p_name)

                # Missing headers
                missing_headers = contract_headers - app_headers
                if missing_headers:
                    print(f"  [MISSING HEADER] {op_id} requires headers: {missing_headers}")
                    service_discrepancies += 1

                # Missing required query params
                missing_queries = contract_req_queries - app_queries
                if missing_queries:
                    print(f"  [MISSING QUERY PARAM] {op_id} requires query params: {missing_queries}")
                    service_discrepancies += 1

                # 3. Check request body schemas
                c_has_body, c_schema = extract_body_schema(contract_op, spec)
                a_has_body, a_schema = extract_body_schema(app_op, app_openapi)

                if c_has_body and not a_has_body:
                    print(f"  [MISSING REQUEST BODY] {op_id} expects request body in contract but app has none")
                    service_discrepancies += 1
                    continue

                if c_schema and a_schema:
                    schema_errors = compare_schemas(
                        c_schema,
                        a_schema,
                        spec,
                        app_openapi,
                        f"{op_id} request",
                    )
                    for error in schema_errors:
                        print(f"  [REQUEST SCHEMA] {error}")
                    service_discrepancies += len(schema_errors)

                # 4. Check documented response status codes and JSON schemas
                contract_responses = contract_op.get("responses", {})
                app_responses = app_op.get("responses", {})
                for status_code, contract_response in contract_responses.items():
                    app_response = app_responses.get(str(status_code))
                    if app_response is None:
                        print(f"  [MISSING RESPONSE] {op_id} does not document status {status_code}")
                        service_discrepancies += 1
                        continue

                    contract_response_schema = extract_response_schema(contract_response, spec)
                    if not contract_response_schema:
                        continue
                    app_response_schema = extract_response_schema(app_response, app_openapi)
                    if not app_response_schema:
                        print(f"  [MISSING RESPONSE SCHEMA] {op_id} status {status_code}")
                        service_discrepancies += 1
                        continue

                    response_errors = compare_schemas(
                        contract_response_schema,
                        app_response_schema,
                        spec,
                        app_openapi,
                        f"{op_id} response {status_code}",
                    )
                    for error in response_errors:
                        print(f"  [RESPONSE SCHEMA] {error}")
                    service_discrepancies += len(response_errors)

        if service_discrepancies == 0:
            print(f"  => PASS: 100% contract compliance for {name.upper()}")
        else:
            print(f"  => FAIL: {service_discrepancies} contract discrepancies for {name.upper()}")

        total_discrepancies += service_discrepancies

    print("\n=======================================================")
    if total_discrepancies == 0:
        print(">>> ALL CONTRACT CHECKS PASSED: 0 DISCREPANCIES <<<")
        print("=======================================================")
        return 0
    else:
        print(f">>> FAILED: TOTAL CONTRACT DISCREPANCIES: {total_discrepancies} <<<")
        print("=======================================================")
        return 1


if __name__ == "__main__":
    exit_code = compare()
    sys.exit(exit_code)
