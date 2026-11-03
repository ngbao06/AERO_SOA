from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class NotificationItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    channel: str = Field(..., example="EMAIL")
    template: str = Field(..., example="TICKET_ISSUED")
    status: str = Field(..., example="SENT")
    timestamp: str
    provider_response: Optional[Dict[str, Any]] = Field(None, alias="providerResponse")


class NotificationListData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    items: List[NotificationItem]
    page: int = 1
    page_size: int = Field(20, alias="pageSize")
    total_items: int = Field(..., alias="totalItems")
    total_pages: int = Field(..., alias="totalPages")


class CampaignAudience(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tiers: Optional[List[str]] = None
    roles: Optional[List[str]] = None
    user_ids: Optional[List[str]] = Field(None, alias="userIds")


class CreateCampaignRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    template: str = Field(..., example="SUMMER_PROMOTION")
    channels: Optional[List[str]] = Field(default=["EMAIL"])
    audience: Optional[CampaignAudience] = None
    scheduled_at: Optional[str] = Field(None, alias="scheduledAt")
    title: Optional[str] = None
    data: Optional[Dict[str, Any]] = None


class CampaignCreatedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    campaign_id: str = Field(..., alias="campaignId")
    status: str = Field(..., example="SCHEDULED")
    scheduled_at: Optional[str] = Field(None, alias="scheduledAt")


class CampaignQueuedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    campaign_id: str = Field(..., alias="campaignId")
    status: str = Field("QUEUED", example="QUEUED")
