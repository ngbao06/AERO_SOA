import logging
from typing import Any, Dict, Optional
import httpx

from src.backend.booking_seat.app.core.config import settings

logger = logging.getLogger(__name__)


class NotificationClient:
    def __init__(self, base_url: Optional[str] = None):
        self.base_url = (base_url or settings.IDENTITY_SERVICE_URL).rstrip("/")

    async def send_ticket_notification(
        self,
        to_email: str,
        passenger_name: str,
        pnr: str,
        flight_number: str,
        origin: str,
        destination: str,
        departure_time: str,
        seat_number: str,
        event_id: str,
        user_id: int,
    ) -> bool:
        url = f"{self.base_url}/internal/notifications/ticket"
        headers = {
            "X-Internal-Service": "booking_seat_service",
            "X-Internal-Secret": settings.INTERNAL_SERVICE_SECRET,
            "Content-Type": "application/json",
        }
        payload = {
            "toEmail": to_email,
            "passengerName": passenger_name,
            "pnr": pnr,
            "flightNumber": flight_number,
            "origin": origin,
            "destination": destination,
            "departureTime": departure_time,
            "seatNumber": seat_number,
            "eventId": event_id,
            "userId": user_id,
        }
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(url, json=payload, headers=headers)
                if resp.status_code in (200, 202):
                    logger.info("Successfully queued ticket email for PNR %s to %s", pnr, to_email)
                    return True
                logger.warning(
                    "Notification service returned %s when sending ticket email for PNR %s: %s",
                    resp.status_code,
                    pnr,
                    resp.text,
                )
        except Exception as exc:
            logger.warning("Failed to dispatch ticket notification for PNR %s: %s", pnr, exc)
        return False
