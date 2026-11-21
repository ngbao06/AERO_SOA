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

const SENSITIVE_KEY_PATTERNS = [
  /pass(word)?/i,
  /secret/i,
  /token/i,
  /api[-_]?key/i,
  /auth(orization)?/i,
  /cred(ential)?/i,
  /private[-_]?key/i,
  /stack/i
];

/**
 * Sanitize & redact sensitive fields inside provider response (APIs.md line 2054)
 * @param {any} data
 */
export const redactSensitiveData = (data) => {
  if (data === null || data === undefined) return data;
  if (typeof data !== 'object') return data;

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveData(item));
  }

  const sanitized = {};
  for (const [key, value] of Object.entries(data)) {
    const isSensitive = SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
    if (isSensitive) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = redactSensitiveData(value);
    } else if (typeof value === 'string' && /^(bearer\s+|basic\s+)/i.test(value)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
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
    const rawResponse = log.provider_response || log.providerResponse;
    return {
      ...base,
      providerResponse: redactSensitiveData(rawResponse)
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
  const totalItems = Number(total);
  return {
    items: notifications.map(toNotificationLogResponse),
    page: Number(page),
    pageSize,
    totalItems,
    totalPages: totalItems > 0 ? Math.ceil(totalItems / pageSize) : 0
  };
};

export const toCampaignResponse = (campaign) => {
  if (!campaign) return null;
  return {
    campaignId: campaign.campaignId || campaign.campaign_id,
    template: campaign.template,
    channels: campaign.channels || ['EMAIL'],
    audience: campaign.audience || {},
    title: campaign.title || null,
    data: campaign.data || null,
    status: campaign.status,
    scheduledAt: campaign.scheduledAt || campaign.scheduled_at,
    delivery: campaign.delivery || null,
    createdAt: campaign.createdAt || campaign.created_at || null
  };
};

export const toCampaignListResponse = ({
  campaigns = [],
  total = 0,
  page = 1,
  limit = 20
}) => {
  const pageSize = Number(limit);
  const totalItems = Number(total);
  return {
    items: campaigns.map(toCampaignResponse),
    page: Number(page),
    pageSize,
    totalItems,
    totalPages: totalItems > 0 ? Math.ceil(totalItems / pageSize) : 0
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
