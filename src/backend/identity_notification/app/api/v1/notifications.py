import uuid
from typing import List

from fastapi import APIRouter, Path, Query, status

from src.backend.identity_notification.app.schemas.notification import (
    CampaignCreatedData,
    CampaignQueuedData,
    CreateCampaignRequest,
    NotificationItem,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=ResponseEnvelope[List[NotificationItem]], operation_id="listMyNotifications")
async def list_notifications(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    return ResponseEnvelope.success_response(data=[])


@router.post(
    "/campaigns",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[CampaignCreatedData],
    operation_id="createNotificationCampaign",
)
async def create_campaign(req: CreateCampaignRequest):
    return ResponseEnvelope.success_response(
        data=CampaignCreatedData(
            campaignId=f"camp_{uuid.uuid4().hex[:8]}",
            status="SCHEDULED",
        )
    )


@router.post(
    "/campaigns/{campaignId}/send",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResponseEnvelope[CampaignQueuedData],
    operation_id="sendNotificationCampaign",
)
async def send_campaign(campaign_id: str = Path(..., alias="campaignId")):
    return ResponseEnvelope.success_response(
        data=CampaignQueuedData(
            campaignId=campaign_id,
            status="QUEUED",
            queuedCount=0,
        )
    )


@router.get(
    "/{notificationId}",
    response_model=ResponseEnvelope[NotificationItem],
    operation_id="getNotificationById",
)
async def get_notification_by_id(notification_id: str = Path(..., alias="notificationId")):
    raise AppException(
        code=ErrorCode.NOT_FOUND,
        message=f"Notification {notification_id} not found.",
        status_code=404,
    )
