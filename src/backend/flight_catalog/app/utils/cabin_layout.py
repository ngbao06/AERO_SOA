from typing import Any, Dict, Optional, Set

from src.backend.shared.exceptions.base import AppException, ErrorCode

VALID_CABIN_CLASSES: Set[str] = {"ECONOMY", "BUSINESS", "PREMIUM_ECONOMY", "FIRST"}


def _normalize_seat_code(seat_code: str) -> str:
    return seat_code.strip().upper()


def _get_lookup_keys(seat_code: str) -> list[str]:
    clean = _normalize_seat_code(seat_code)
    keys = [clean]
    digits = "".join(ch for ch in clean if ch.isdigit())
    letters = "".join(ch for ch in clean if ch.isalpha())
    if digits and letters:
        row_int = int(digits)
        canonical = f"{row_int}{letters}"
        padded = f"{row_int:02d}{letters}"
        if canonical not in keys:
            keys.append(canonical)
        if padded not in keys:
            keys.append(padded)
    return keys


def parse_cabin_layout(cabin_layout: Optional[Dict[str, Any]]) -> Dict[str, str]:
    """
    Parses aircraft cabin layout into a dictionary mapping each seat code to its cabin class.
    Supports both 'sections' format and 'rows' format.
    Raises CABIN_LAYOUT_INVALID (HTTP 400) on malformed or empty layouts.
    """
    if not cabin_layout or not isinstance(cabin_layout, dict):
        raise AppException(
            code=ErrorCode.CABIN_LAYOUT_INVALID,
            message="Aircraft cabin layout is missing or must be a JSON object.",
            status_code=400,
        )

    sections = cabin_layout.get("sections")
    rows = cabin_layout.get("rows")

    if not sections and not rows:
        raise AppException(
            code=ErrorCode.CABIN_LAYOUT_INVALID,
            message="Cabin layout must contain non-empty 'sections' or 'rows'.",
            status_code=400,
        )

    seat_map: Dict[str, str] = {}

    if sections is not None:
        if not isinstance(sections, list) or len(sections) == 0:
            raise AppException(
                code=ErrorCode.CABIN_LAYOUT_INVALID,
                message="Cabin layout 'sections' must be a non-empty array.",
                status_code=400,
            )
        for sec_idx, sec in enumerate(sections):
            if not isinstance(sec, dict):
                raise AppException(
                    code=ErrorCode.CABIN_LAYOUT_INVALID,
                    message=f"Section {sec_idx} must be an object.",
                    status_code=400,
                )
            raw_class = sec.get("cabinClass") or sec.get("class") or "ECONOMY"
            c_class = str(raw_class).strip().upper()
            if c_class not in VALID_CABIN_CLASSES:
                raise AppException(
                    code=ErrorCode.CABIN_LAYOUT_INVALID,
                    message=f"Invalid cabin class '{raw_class}' in section {sec_idx}.",
                    status_code=400,
                )
            norm_class = "BUSINESS" if c_class in ("BUSINESS", "FIRST") else "ECONOMY"

            s_rows = sec.get("rows")
            s_seats = sec.get("seatsPerRow") or sec.get("columns")

            if not s_rows or not isinstance(s_rows, list):
                raise AppException(
                    code=ErrorCode.CABIN_LAYOUT_INVALID,
                    message=f"Section {sec_idx} has empty or invalid 'rows'.",
                    status_code=400,
                )
            if not s_seats or not isinstance(s_seats, list):
                raise AppException(
                    code=ErrorCode.CABIN_LAYOUT_INVALID,
                    message=f"Section {sec_idx} has empty or invalid 'seatsPerRow'.",
                    status_code=400,
                )

            for r in s_rows:
                for col in s_seats:
                    sc = f"{r}{str(col).strip().upper()}"
                    for lk in _get_lookup_keys(sc):
                        if lk in seat_map:
                            raise AppException(
                                code=ErrorCode.CABIN_LAYOUT_INVALID,
                                message=f"Duplicate seat '{lk}' detected in cabin layout.",
                                status_code=400,
                            )
                        seat_map[lk] = norm_class

    if rows is not None:
        if not isinstance(rows, list) or len(rows) == 0:
            raise AppException(
                code=ErrorCode.CABIN_LAYOUT_INVALID,
                message="Cabin layout 'rows' must be a non-empty array.",
                status_code=400,
            )
        for r_idx, row_obj in enumerate(rows):
            if not isinstance(row_obj, dict):
                raise AppException(
                    code=ErrorCode.CABIN_LAYOUT_INVALID,
                    message=f"Row index {r_idx} must be an object.",
                    status_code=400,
                )
            row_num = row_obj.get("row") or row_obj.get("rowNumber")
            row_class = row_obj.get("cabinClass") or row_obj.get("class") or "ECONOMY"
            norm_row_class = (
                "BUSINESS" if str(row_class).strip().upper() in ("BUSINESS", "FIRST") else "ECONOMY"
            )

            seats = row_obj.get("seats")
            seats_per_row = row_obj.get("seatsPerRow") or row_obj.get("columns")

            if seats and isinstance(seats, list):
                for s in seats:
                    if isinstance(s, dict):
                        s_num = s.get("seatNumber") or s.get("number")
                        s_cls = s.get("cabinClass") or row_class
                        norm_s_cls = (
                            "BUSINESS"
                            if str(s_cls).strip().upper() in ("BUSINESS", "FIRST")
                            else "ECONOMY"
                        )
                        if s_num:
                            for lk in _get_lookup_keys(str(s_num)):
                                if lk in seat_map:
                                    raise AppException(
                                        code=ErrorCode.CABIN_LAYOUT_INVALID,
                                        message=f"Duplicate seat '{lk}' detected in cabin layout.",
                                        status_code=400,
                                    )
                                seat_map[lk] = norm_s_cls
                    elif isinstance(s, str):
                        for lk in _get_lookup_keys(s):
                            if lk in seat_map:
                                raise AppException(
                                    code=ErrorCode.CABIN_LAYOUT_INVALID,
                                    message=f"Duplicate seat '{lk}' detected in cabin layout.",
                                    status_code=400,
                                )
                            seat_map[lk] = norm_row_class
            elif row_num and seats_per_row and isinstance(seats_per_row, list):
                for col in seats_per_row:
                    sc = f"{row_num}{str(col).strip().upper()}"
                    for lk in _get_lookup_keys(sc):
                        if lk in seat_map:
                            raise AppException(
                                code=ErrorCode.CABIN_LAYOUT_INVALID,
                                message=f"Duplicate seat '{lk}' detected in cabin layout.",
                                status_code=400,
                            )
                        seat_map[lk] = norm_row_class

    if not seat_map:
        raise AppException(
            code=ErrorCode.CABIN_LAYOUT_INVALID,
            message="No valid seats could be derived from aircraft cabin layout.",
            status_code=400,
        )

    return seat_map


def validate_cabin_layout(
    cabin_layout: Optional[Dict[str, Any]], expected_total_seats: Optional[int] = None
) -> Dict[str, str]:
    """
    Validates aircraft cabin layout and verifies consistency with expected totalSeats.
    Raises CABIN_LAYOUT_INVALID (HTTP 400) if invalid or seat count mismatches.
    """
    seat_map = parse_cabin_layout(cabin_layout)

    unique_seats: Set[str] = set()
    for s in seat_map.keys():
        digits = "".join(ch for ch in s if ch.isdigit())
        letters = "".join(ch for ch in s if ch.isalpha())
        if digits and letters:
            unique_seats.add(f"{int(digits)}{letters}")
        else:
            unique_seats.add(s)

    actual_seat_count = len(unique_seats)

    if expected_total_seats is not None and expected_total_seats > 0:
        if actual_seat_count != expected_total_seats:
            raise AppException(
                code=ErrorCode.CABIN_LAYOUT_INVALID,
                message=(
                    f"Plane totalSeats ({expected_total_seats}) does not match the seat count "
                    f"configured in cabin_layout ({actual_seat_count})."
                ),
                status_code=400,
            )

    return seat_map
