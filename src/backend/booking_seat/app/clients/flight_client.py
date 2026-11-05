import logging
import time
from typing import Any, Dict, Optional

import httpx

from src.backend.booking_seat.app.core.config import settings
from src.backend.shared.exceptions.base import AppException, ErrorCode

logger = logging.getLogger(__name__)


class FlightCatalogClient:
    _shared_client: Optional[httpx.AsyncClient] = None

    def __init__(
        self,
        base_url: Optional[str] = None,
        http_client: Optional[httpx.AsyncClient] = None,
    ):
        self.base_url = (
            base_url
            or getattr(settings, "FLIGHT_CATALOG_SERVICE_URL", None)
            or getattr(settings, "FLIGHT_SERVICE_URL", "http://127.0.0.1:8081")
        )
        # If FLIGHT_SERVICE_URL was explicitly provided in environment, prefer it over default 127.0.0.1
        flight_env_url = getattr(settings, "FLIGHT_SERVICE_URL", None)
        if flight_env_url and flight_env_url != "http://127.0.0.1:8081":
            self.base_url = base_url or flight_env_url
        self.http_client = http_client

    @classmethod
    def shared_client(cls) -> httpx.AsyncClient:
        if cls._shared_client is None or cls._shared_client.is_closed:
            cls._shared_client = httpx.AsyncClient(timeout=3.0)
        return cls._shared_client

    @classmethod
    async def close_shared_client(cls) -> None:
        if cls._shared_client is not None and not cls._shared_client.is_closed:
            await cls._shared_client.aclose()
        cls._shared_client = None

    def _get_headers(self) -> Dict[str, str]:
        return {
            "X-Internal-Service": "booking-service",
            "X-Internal-Secret": getattr(settings, "INTERNAL_SERVICE_SECRET", ""),
        }

    async def verify_flight(self, flight_id: int) -> Dict[str, Any]:
        url = f"{self.base_url}/internal/flights/{flight_id}/verify"
        headers = self._get_headers()
        start_time = time.perf_counter()
        try:
            client = self.http_client or self.shared_client()
            resp = await client.get(url, headers=headers)
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            logger.info(
                "FlightCatalogClient.verify_flight url=%s status=%s latency=%.2fms",
                url,
                resp.status_code,
                latency_ms,
            )
            if resp.status_code == 200:
                return resp.json().get("data", {})
            if resp.status_code == 404:
                raise AppException(
                    code=ErrorCode.FLIGHT_NOT_FOUND,
                    message=f"Flight {flight_id} not found in catalog.",
                    status_code=404,
                )
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Flight Catalog Service returned error {resp.status_code}.",
                status_code=503,
            )
        except AppException:
            raise
        except httpx.TimeoutException as exc:
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            logger.warning(
                "FlightCatalogClient.verify_flight timeout after %.2fms url=%s",
                latency_ms,
                url,
            )
            raise AppException(
                code=ErrorCode.GATEWAY_TIMEOUT,
                message=f"Flight Catalog request timed out after 3.0s: {str(exc)}",
                status_code=504,
            ) from exc
        except httpx.ConnectError as exc:
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            logger.error(
                "FlightCatalogClient.verify_flight connection error after %.2fms url=%s error=%s",
                latency_ms,
                url,
                str(exc),
            )
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to connect to Flight Catalog Service: {str(exc)}",
                status_code=503,
            ) from exc
        except Exception as exc:
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            logger.error(
                "FlightCatalogClient.verify_flight unexpected error after %.2fms url=%s error=%s",
                latency_ms,
                url,
                str(exc),
            )
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to communicate with Flight Catalog Service: {str(exc)}",
                status_code=503,
            ) from exc

    async def get_seats_source(self, flight_id: int) -> Dict[str, Any]:
        url = f"{self.base_url}/internal/flights/{flight_id}/seats-source"
        headers = self._get_headers()
        start_time = time.perf_counter()
        try:
            client = self.http_client or self.shared_client()
            resp = await client.get(url, headers=headers)
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            logger.info(
                "FlightCatalogClient.get_seats_source url=%s status=%s latency=%.2fms",
                url,
                resp.status_code,
                latency_ms,
            )
            if resp.status_code == 200:
                return resp.json().get("data", {})
            if resp.status_code == 404:
                raise AppException(
                    code=ErrorCode.FLIGHT_NOT_FOUND,
                    message=f"Flight {flight_id} seats source not found.",
                    status_code=404,
                )
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Flight Catalog Service returned error {resp.status_code}.",
                status_code=503,
            )
        except AppException:
            raise
        except httpx.TimeoutException as exc:
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            logger.warning(
                "FlightCatalogClient.get_seats_source timeout after %.2fms url=%s",
                latency_ms,
                url,
            )
            raise AppException(
                code=ErrorCode.GATEWAY_TIMEOUT,
                message=f"Flight Catalog request timed out after 3.0s: {str(exc)}",
                status_code=504,
            ) from exc
        except httpx.ConnectError as exc:
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            logger.error(
                "FlightCatalogClient.get_seats_source connection error after %.2fms url=%s error=%s",
                latency_ms,
                url,
                str(exc),
            )
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to connect to Flight Catalog Service: {str(exc)}",
                status_code=503,
            ) from exc
        except Exception as exc:
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            logger.error(
                "FlightCatalogClient.get_seats_source unexpected error after %.2fms url=%s error=%s",
                latency_ms,
                url,
                str(exc),
            )
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to communicate with Flight Catalog Service: {str(exc)}",
                status_code=503,
            ) from exc
