/**
 * DTO Response cho Notification Module
 * Tuân thủ APIs.md lines 2033-2106 và Database_Design.md section 5.5
 */

/**
 * Format một record Notification Log trả về cho client
 * @param {Object} log - Document từ MongoDB notification_logs
 */
export const toNotificationLogResponse = (log) => {
  if (!log) return null;

  return {
    id: log._id ? log._id.toString() : log.id,
    channel: log.channel,
    template: log.template,
    status: log.status,
    timestamp: log.timestamp || log.createdAt
  };
};

/**
 * Format chi tiết Notification Log cho Owner / Admin
 * providerResponse chỉ trả cho Admin và phải được redact (APIs.md line 2054)
 * @param {Object} log
 * @param {boolean} [isAdmin=false]
 */
export const toNotificationDetailResponse = (log, isAdmin = false) => {
  if (!log) return null;

  const base = toNotificationLogResponse(log);

  if (isAdmin && (log.provider_response || log.providerResponse)) {
    return {
      ...base,
      providerResponse: log.provider_response || log.providerResponse
    };
  }

  return base;
};

/**
 * Format danh sách Notification Logs kèm phân trang
 * @param {Object} params
 */
export const toNotificationListResponse = ({
  notifications = [],
  total = 0,
  page = 1,
  limit = 20
}) => {
  const pageSize = Number(limit);
  return {
    notifications: notifications.map(toNotificationLogResponse),
    pagination: {
      page: Number(page),
      limit: pageSize,
      total: Number(total),
      totalPages: Math.ceil(total / pageSize) || 1
    }
  };
};

/**
 * Format response tạo Campaign thành công (POST /api/v1/notifications/campaigns - 201)
 * Tuân thủ APIs.md line 2077
 * @param {Object} params
 */
export const toCreateCampaignResponse = ({ campaignId, status = 'SCHEDULED', scheduledAt }) => {
  return {
    campaignId,
    status,
    scheduledAt: scheduledAt || new Date().toISOString()
  };
};

/**
 * Format response đưa Campaign vào hàng đợi (POST /api/v1/notifications/campaigns/:campaignId/send - 202)
 * Tuân thủ APIs.md line 2096
 * @param {Object} params
 */
export const toSendCampaignResponse = ({ campaignId, status = 'QUEUED' }) => {
  return {
    campaignId,
    status
  };
};
