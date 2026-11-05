from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import ErrorCode, NotFoundException
from src.backend.shared.security.jwt_claims import TokenPayload, UserRole


def test_response_envelope_ok():
    envelope = ResponseEnvelope.ok(data={"hello": "world"}, request_id="req_test123")
    assert envelope.success is True
    assert envelope.data == {"hello": "world"}
    assert envelope.meta.request_id == "req_test123"
    assert envelope.meta.timestamp is not None


def test_response_envelope_fail():
    envelope = ResponseEnvelope.fail(
        code=ErrorCode.NOT_FOUND.value,
        message="Flight not found",
        request_id="req_test456",
    )
    assert envelope.success is False
    assert envelope.error is not None
    assert envelope.error.code == "NOT_FOUND"
    assert envelope.error.message == "Flight not found"
    assert envelope.meta.request_id == "req_test456"


def test_response_envelope_pagination():
    meta = PaginationMeta(page=1, limit=10, total=50, totalPages=5)
    envelope = ResponseEnvelope.ok(data=[1, 2, 3], pagination=meta)
    assert envelope.meta.pagination is not None
    assert envelope.meta.pagination.page == 1
    assert envelope.meta.pagination.total_pages == 5


def test_response_envelope_matches_required_contract_fields():
    schema = ResponseEnvelope[dict].model_json_schema()
    required = {"success", "message", "data", "error", "timestamp", "requestId"}

    assert required <= set(schema["required"])
    assert ResponseEnvelope.ok(data={}).request_id


def test_app_exceptions():
    exc = NotFoundException("Item missing")
    assert exc.status_code == 404
    assert exc.code == ErrorCode.NOT_FOUND.value
    assert exc.message == "Item missing"


def test_jwt_claims_payload():
    payload = TokenPayload(
        userId="usr_123",
        email="test@aero.com",
        role=UserRole.CUSTOMER,
        exp=1799999999,
    )
    assert payload.user_id == "usr_123"
    assert payload.role == UserRole.CUSTOMER
