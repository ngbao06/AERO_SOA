from pathlib import Path

import yaml

from scripts import compare_contracts


class _FakeApp:
    def openapi(self):
        return {
            "paths": {
                "/api/v1/example": {
                    "get": {
                        "responses": {
                            "200": {
                                "content": {
                                    "application/json": {
                                        "schema": {"$ref": "#/components/schemas/AppEnvelope"}
                                    }
                                }
                            }
                        }
                    }
                }
            },
            "components": {
                "schemas": {
                    "AppEnvelope": {
                        "type": "object",
                        "required": ["success"],
                        "properties": {
                            "success": {"type": "boolean"},
                            "message": {"type": "string"},
                        },
                    }
                }
            },
        }


def test_compare_contracts_rejects_missing_required_response_fields(tmp_path: Path, monkeypatch):
    contract = {
        "paths": {
            "/example": {
                "get": {
                    "responses": {
                        "200": {
                            "content": {
                                "application/json": {
                                    "schema": {"$ref": "#/components/schemas/ContractEnvelope"}
                                }
                            }
                        }
                    }
                }
            }
        },
        "components": {
            "schemas": {
                "ContractEnvelope": {
                    "type": "object",
                    "required": ["success", "message"],
                    "properties": {
                        "success": {"type": "boolean"},
                        "message": {"type": "string"},
                    },
                }
            }
        },
    }
    contract_path = tmp_path / "contract.yaml"
    contract_path.write_text(yaml.safe_dump(contract), encoding="utf-8")
    monkeypatch.setattr(compare_contracts, "CONTRACTS", [("fake", str(contract_path), _FakeApp())])

    assert compare_contracts.compare() == 1


def test_compare_contracts_rejects_optional_app_field_required_by_request_contract(tmp_path: Path, monkeypatch):
    contract = {
        "paths": {
            "/example": {
                "post": {
                    "requestBody": {
                        "required": True,
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "required": ["code"],
                                    "properties": {"code": {"type": "string"}},
                                }
                            }
                        },
                    },
                    "responses": {"204": {"description": "Done"}},
                }
            }
        }
    }
    app = _FakeApp()
    app.openapi = lambda: {
        "paths": {
            "/api/v1/example": {
                "post": {
                    "requestBody": {
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {"code": {"type": "string"}},
                                }
                            }
                        }
                    },
                    "responses": {"204": {"description": "Done"}},
                }
            }
        }
    }
    contract_path = tmp_path / "contract.yaml"
    contract_path.write_text(yaml.safe_dump(contract), encoding="utf-8")
    monkeypatch.setattr(compare_contracts, "CONTRACTS", [("fake", str(contract_path), app)])

    assert compare_contracts.compare() == 1


def test_compare_contracts_rejects_optional_header_required_by_contract(tmp_path: Path, monkeypatch):
    contract = {
        "paths": {
            "/example": {
                "get": {
                    "parameters": [
                        {"name": "X-Internal-Service", "in": "header", "required": True, "schema": {"type": "string"}}
                    ],
                    "responses": {"204": {"description": "Done"}},
                }
            }
        }
    }
    app = _FakeApp()
    app.openapi = lambda: {
        "paths": {
            "/api/v1/example": {
                "get": {
                    "parameters": [
                        {"name": "X-Internal-Service", "in": "header", "required": False, "schema": {"type": "string"}}
                    ],
                    "responses": {"204": {"description": "Done"}},
                }
            }
        }
    }
    contract_path = tmp_path / "contract.yaml"
    contract_path.write_text(yaml.safe_dump(contract), encoding="utf-8")
    monkeypatch.setattr(compare_contracts, "CONTRACTS", [("fake", str(contract_path), app)])

    assert compare_contracts.compare() == 1
