from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


class NotificationItemData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    notification_id: str = Field(..., alias="notificationId")
    user_id: str = Field(..., alias="userId")
    type: str = Field(..., example="BOOKING_CONFIRMATION")
    title: str
    body: str
    channel: str = Field(..., example="EMAIL")
    status: str = Field(..., example="SENT")
    metadata: Optional[Dict[str, Any]] = None
    created_at: str = Field(..., alias="createdAt")


class CampaignNotificationRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    title: str = Field(..., min_length=1)
    body: str = Field(..., min_length=1)
    target_role: Optional[str] = Field("CUSTOMER", alias="targetRole")
    channel: str = Field("EMAIL", example="EMAIL")
