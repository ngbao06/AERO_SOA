/**
 * DTO Response cho Notification Module
 * Tuân thủ cấu trúc MongoDB collection `notification_logs` tại Database_Design.md section 5.5
 */

/**
 * Format một record Notification Log trả về cho client
 * @param {Object} log - Document từ MongoDB notification_logs
 */
export const toNotificationLogResponse = (log) => {
  if (!log) return null;

  return {
    id: log._id ? log._id.toString() : log.id,
    userId: log.user_id || log.userId,
    channel: log.channel,
    template: log.template,
    status: log.status,
    timestamp: log.timestamp || log.createdAt
  };
};

/**
 * Format chi tiết Notification Log cho Owner / Admin
 * @param {Object} log
 */
export const toNotificationDetailResponse = (log) => {
  if (!log) return null;

  return {
    ...toNotificationLogResponse(log),
    providerResponse: log.provider_response || log.providerResponse || null
  };
};

/**
 * Format danh sách Notification Logs kèm phân trang
 * @param {Object} params
 * @param {Array<Object>} params.notifications
 * @param {number} params.total
 * @param {number} params.page
 * @param {number} params.limit
 */
export const toNotificationListResponse = ({
  notifications = [],
  total = 0,
  page = 1,
  limit = 20
}) => {
  return {
    notifications: notifications.map(toNotificationLogResponse),
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total: Number(total),
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};
