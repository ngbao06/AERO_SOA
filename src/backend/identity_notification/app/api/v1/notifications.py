from typing import List

from fastapi import APIRouter, Path, Query, status

from src.backend.identity_notification.app.schemas.notification import (
    CampaignCreatedData,
    CampaignQueuedData,
    CreateCampaignRequest,
    NotificationItem,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import NotImplementedException

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=ResponseEnvelope[List[NotificationItem]], operation_id="listMyNotifications")
async def list_notifications(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    raise NotImplementedException("MongoDB-backed notification listing is not implemented yet in Sprint 2.")


@router.post(
    "/campaigns",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[CampaignCreatedData],
    operation_id="createNotificationCampaign",
)
async def create_campaign(req: CreateCampaignRequest):
    raise NotImplementedException("Notification campaign creation is not implemented yet in Sprint 2.")


@router.post(
    "/campaigns/{campaignId}/send",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResponseEnvelope[CampaignQueuedData],
    operation_id="sendNotificationCampaign",
)
async def send_campaign(campaign_id: str = Path(..., alias="campaignId")):
    raise NotImplementedException("Notification campaign dispatch is not implemented yet in Sprint 2.")


@router.get(
    "/{notificationId}",
    response_model=ResponseEnvelope[NotificationItem],
    operation_id="getNotificationById",
)
async def get_notification_by_id(notification_id: str = Path(..., alias="notificationId")):
    raise NotImplementedException("Notification details lookup is not implemented yet in Sprint 2.")
