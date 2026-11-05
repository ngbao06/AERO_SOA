import asyncio
import base64
import html
import io
import logging
import smtplib
from datetime import datetime, timezone
from email.mime.text import MIMEText
from pathlib import Path
from typing import Any, Dict, Optional

import qrcode
from pymongo.errors import DuplicateKeyError

from src.backend.identity_notification.app.core.config import settings
from src.backend.shared.public_id import generate_event_id

logger = logging.getLogger(__name__)


def generate_qr_image(content: str) -> str:
    image = qrcode.make(content)
    output = io.BytesIO()
    image.save(output)
    encoded = base64.b64encode(output.getvalue()).decode("ascii")
    return f'<img class="qr-code" alt="Boarding QR code" src="data:image/png;base64,{encoded}">'


class EmailService:
    def __init__(self, smtp_host: Optional[str] = None, smtp_port: Optional[int] = None):
        self.smtp_host = smtp_host or settings.SMTP_HOST
        self.smtp_port = smtp_port or settings.SMTP_PORT
        self.template_dir = Path(__file__).resolve().parent.parent / "templates"

    def _render_eticket_html(self, context: Dict[str, Any]) -> str:
        template_file = self.template_dir / "e-ticket.html"
        if template_file.exists():
            html_content = template_file.read_text(encoding="utf-8")
        else:
            html_content = """
            <div class="ticket">
                <h2>AERO AIRLINES E-TICKET</h2>
                <p>PNR: {{ pnr }}</p>
                <p>Passenger: {{ passenger_name }}</p>
                <p>Flight: {{ flight_number }} ({{ origin }} - {{ destination }})</p>
                <p>Departure: {{ departure_time }}</p>
                <p>Seat: {{ seat_number }}</p>
                <div class="qr-code">{{ qr_code_svg }}</div>
            </div>
            """
        for key, value in context.items():
            rendered = str(value) if key == "qr_code" else html.escape(str(value))
            html_content = html_content.replace(f"{{{{ {key} }}}}", rendered)
            html_content = html_content.replace(f"{{{{ {key} | safe }}}}", rendered)
        return html_content

    def _send_message(self, message: MIMEText) -> None:
        with smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=5) as server:
            server.send_message(message)

    async def _update_log(
        self, mongo_db: Any, event_id: str, status: str, provider_response: Dict[str, Any]
    ) -> bool:
        try:
            await mongo_db.notification_logs.update_one(
                {"event_id": event_id, "channel": "EMAIL"},
                {"$set": {"status": status, "provider_response": provider_response}},
            )
            return True
        except Exception as exc:
            logger.error("Unable to update notification event %s: %s", event_id, exc)
            return False

    async def send_eticket_email(
        self,
        to_email: str,
        passenger_name: str,
        pnr: str,
        flight_number: str,
        origin: str,
        destination: str,
        departure_time: str,
        seat_number: str,
        event_id: Optional[str] = None,
        user_id: Optional[str] = None,
        mongo_db: Optional[Any] = None,
    ) -> bool:
        # Claim before delivery so concurrent retries cannot send twice.
        if mongo_db is not None:
            event_id = event_id or generate_event_id()
            try:
                await mongo_db.notification_logs.insert_one(
                    {
                        "event_id": event_id,
                        "user_id": user_id,
                        "channel": "EMAIL",
                        "template": "ETICKET",
                        "status": "RETRYING",
                        "provider_response": None,
                        "timestamp": datetime.now(timezone.utc),
                    }
                )
            except DuplicateKeyError:
                logger.info("Notification event %s was already claimed; skipping email.", event_id)
                return True
            except Exception as exc:
                logger.error("Unable to claim notification event %s: %s", event_id, exc)
                return False

        # 2. Generate QR code SVG and render HTML
        qr_content = (
            f"AERO|PNR:{pnr}|FLIGHT:{flight_number}|SEAT:{seat_number}|NAME:{passenger_name}"
        )
        qr_image = generate_qr_image(qr_content)

        context = {
            "pnr": pnr,
            "passenger_name": passenger_name,
            "flight_number": flight_number,
            "origin": origin,
            "destination": destination,
            "departure_time": departure_time,
            "seat_number": seat_number,
            "qr_code": qr_image,
        }
        html_body = self._render_eticket_html(context)

        # 3. Build Email Message
        msg = MIMEText(html_body, "html", "utf-8")
        msg["Subject"] = f"Your E-Ticket & Boarding Pass - PNR: {pnr}"
        msg["From"] = getattr(settings, "SMTP_FROM_EMAIL", "no-reply@aero.vn")
        msg["To"] = to_email

        # 4. Attempt SMTP Delivery with graceful failure handling
        try:
            await asyncio.to_thread(self._send_message, msg)
        except Exception as exc:
            logger.error(
                "SMTP delivery failed to %s:%s for recipient %s: %s",
                self.smtp_host,
                self.smtp_port,
                to_email,
                str(exc),
            )
            if mongo_db is not None:
                await self._update_log(mongo_db, event_id, "FAILED", {"error": str(exc)})
            return False

        logger.info("E-ticket email successfully sent to %s for PNR %s", to_email, pnr)
        if mongo_db is not None and not await self._update_log(
            mongo_db, event_id, "SENT", {"smtp": "250 Message accepted"}
        ):
            return False
        return True
