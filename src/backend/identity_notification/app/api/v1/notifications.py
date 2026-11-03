from typing import List

from fastapi import APIRouter, Query, status

from src.backend.identity_notification.app.schemas.notification import (
    CampaignNotificationRequest,
    NotificationItemData,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=ResponseEnvelope[List[NotificationItemData]])
async def list_notifications(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    notifications = [
        NotificationItemData(
            notificationId="notif_sample_123",
            userId="usr_sample_123456",
            type="BOOKING_CONFIRMATION",
            title="Đặt vé thành công",
            body="Vé chuyến bay VN123 đã được xác nhận.",
            channel="EMAIL",
            status="SENT",
            createdAt="2026-09-10T08:30:00Z",
        )
    ]
    meta = PaginationMeta(page=page, limit=limit, total=1, totalPages=1)
    return ResponseEnvelope.ok(data=notifications, pagination=meta)


@router.post(
    "/campaign",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResponseEnvelope[dict],
)
async def send_campaign_notification(req: CampaignNotificationRequest):
    return ResponseEnvelope.ok(
        data={"message": "Notification campaign scheduled", "targetRole": req.target_role}
    )
