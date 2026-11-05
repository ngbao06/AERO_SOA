from typing import Union
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Header, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from src.backend.identity_notification.app.core.config import settings
from src.backend.identity_notification.app.core.mongo import get_mongo_db
from src.backend.identity_notification.app.services.email_service import EmailService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode


def verify_internal_secret(
    x_internal_service: str = Header(..., alias="X-Internal-Service"),
    x_internal_secret: str = Header(..., alias="X-Internal-Secret"),
) -> None:
    if (
        not x_internal_service
        or not x_internal_secret
        or x_internal_secret != settings.INTERNAL_SERVICE_SECRET
    ):
        raise AppException(
            code=ErrorCode.FORBIDDEN,
            message="Forbidden: Missing or invalid internal service credentials.",
            status_code=403,
        )


router = APIRouter(
    prefix="/internal/notifications",
    tags=["Internal Notifications"],
    dependencies=[Depends(verify_internal_secret)],
)


class TicketNotificationRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    to_email: EmailStr = Field(..., alias="toEmail")
    passenger_name: str = Field(..., alias="passengerName")
    pnr: str
    flight_number: str = Field(..., alias="flightNumber")
    origin: str
    destination: str
    departure_time: str = Field(..., alias="departureTime")
    seat_number: str = Field(..., alias="seatNumber")
    event_id: Union[str, UUID] = Field(..., alias="eventId")
    user_id: int = Field(..., alias="userId", gt=0)

    @field_validator("event_id", mode="before")
    @classmethod
    def serialize_event_id(cls, v):
        return str(v)


class TicketNotificationResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    accepted: bool
    event_id: str = Field(..., alias="eventId")


@router.post(
    "/ticket",
    response_model=ResponseEnvelope[TicketNotificationResponse],
    status_code=status.HTTP_202_ACCEPTED,
    responses={
        403: {"model": ResponseEnvelope[None], "description": "Invalid internal credentials"},
        422: {"model": ResponseEnvelope[None], "description": "Invalid request"},
    },
)
async def send_ticket_notification_internal(
    req: TicketNotificationRequest,
    background_tasks: BackgroundTasks,
):
    email_service = EmailService()
    try:
        mongo_db = get_mongo_db()
    except Exception:
        mongo_db = None

    # shortcut: in-process delivery can be lost on shutdown, upgrade to the Sprint 5 RabbitMQ consumer.
    background_tasks.add_task(
        email_service.send_eticket_email,
        to_email=req.to_email,
        passenger_name=req.passenger_name,
        pnr=req.pnr,
        flight_number=req.flight_number,
        origin=req.origin,
        destination=req.destination,
        departure_time=req.departure_time,
        seat_number=req.seat_number,
        event_id=str(req.event_id),
        user_id=str(req.user_id),
        mongo_db=mongo_db,
    )
    return ResponseEnvelope.ok(
        data=TicketNotificationResponse(accepted=True, eventId=str(req.event_id)),
        message="E-ticket delivery queued.",
    )
